using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Portfolio.Api;
using Portfolio.Application;

namespace Portfolio.Tests;

public sealed class ContactSecurityHardeningTests(DatabaseFixture database) : IClassFixture<DatabaseFixture>, IAsyncLifetime
{
    private static readonly ContactRequest Valid = new(
        "Jane Doe",
        "jane@example.com",
        "Security review",
        "Testing contact form Turnstile and rate limiting.",
        null,
        PortfolioFactory.ValidTurnstileToken);

    private PortfolioFactory factory = null!;
    private HttpClient client = null!;

    public async Task InitializeAsync()
    {
        await database.ResetAsync();
        factory = new(database.ConnectionString);
        client = factory.CreateClient();
    }

    public async Task DisposeAsync()
    {
        client.Dispose();
        await factory.DisposeAsync();
    }

    [Fact]
    public async Task DirectBackendRequestWithoutTurnstileTokenIsRejectedAndNotPersisted()
    {
        var en = await client.PostAsJsonAsync("/api/contact?lang=en", Valid with { TurnstileToken = null });
        var tr = await client.PostAsJsonAsync("/api/contact?lang=tr", Valid with { TurnstileToken = "   " });

        Assert.Equal(HttpStatusCode.BadRequest, en.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tr.StatusCode);
        Assert.Contains("security verification", await en.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        Assert.Contains("güvenlik doğrulamasını", await tr.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);

        await using var db = database.CreateContext();
        Assert.Empty(await db.ContactMessages.ToListAsync());
    }

    [Fact]
    public async Task InvalidAndExpiredTurnstileTokensAreRejectedInEnAndTrWithoutSaving()
    {
        var invalidEn = await client.PostAsJsonAsync("/api/contact?lang=en", Valid with { TurnstileToken = "bad-token" });
        var expiredEn = await client.PostAsJsonAsync("/api/contact?lang=en", Valid with { TurnstileToken = "expired-turnstile-token" });
        var expiredTr = await client.PostAsJsonAsync("/api/contact?lang=tr", Valid with { TurnstileToken = "expired-turnstile-token" });

        Assert.Equal(HttpStatusCode.BadRequest, invalidEn.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, expiredEn.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, expiredTr.StatusCode);
        Assert.Contains("expired or was already used", await expiredEn.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        Assert.Contains("süresi doldu", await expiredTr.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);

        await using var db = database.CreateContext();
        Assert.Empty(await db.ContactMessages.ToListAsync());
    }

    [Fact]
    public async Task CloudflareUnavailableFailsClosedWith503AndDoesNotPersist()
    {
        var en = await client.PostAsJsonAsync("/api/contact?lang=en", Valid with { TurnstileToken = "unavailable-turnstile-token" });
        var tr = await client.PostAsJsonAsync("/api/contact?lang=tr", Valid with { TurnstileToken = "unavailable-turnstile-token" });

        Assert.Equal(HttpStatusCode.ServiceUnavailable, en.StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, tr.StatusCode);
        Assert.Contains("temporarily unavailable", await en.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        Assert.Contains("geçici olarak kullanılamıyor", await tr.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);

        await using var db = database.CreateContext();
        Assert.Empty(await db.ContactMessages.ToListAsync());
    }

    [Fact]
    public async Task HoneypotRejectsWithoutRevealingWebsiteFieldNameEvenWithValidToken()
    {
        var response = await client.PostAsJsonAsync("/api/contact?lang=en", Valid with { Website = "https://bot.invalid" });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("website", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("honeypot", body, StringComparison.OrdinalIgnoreCase);

        await using var db = database.CreateContext();
        Assert.Empty(await db.ContactMessages.ToListAsync());
    }

    [Fact]
    public async Task SpoofedContactAttributionWithoutGatewayKeyCannotBypassRateLimit()
    {
        for (var i = 0; i < 5; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/contact")
            {
                Content = JsonContent.Create(Valid)
            };
            req.Headers.Add(ContactRateLimiting.AttributionHeader, $"v1:{i:x64}");
            Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(req)).StatusCode);
        }

        using var sixth = new HttpRequestMessage(HttpMethod.Post, "/api/contact")
        {
            Content = JsonContent.Create(Valid)
        };
        sixth.Headers.Add(ContactRateLimiting.AttributionHeader, $"v1:{99:x64}");
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.SendAsync(sixth)).StatusCode);
    }

    [Fact]
    public async Task VerifiedBffAttributionIsolatesVisitorsAndRejectsMalformedHeader()
    {
        var gatewayKey = new string('a', 64);
        var visitorA = "v1:" + new string('1', 64);
        var visitorB = "v1:" + new string('2', 64);

        for (var i = 0; i < 5; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/contact") { Content = JsonContent.Create(Valid) };
            req.Headers.Add("X-Admin-Gateway", gatewayKey);
            req.Headers.Add(ContactRateLimiting.AttributionHeader, visitorA);
            Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(req)).StatusCode);
        }

        // Visitor A is now rate limited
        using var blockedA = new HttpRequestMessage(HttpMethod.Post, "/api/contact") { Content = JsonContent.Create(Valid) };
        blockedA.Headers.Add("X-Admin-Gateway", gatewayKey);
        blockedA.Headers.Add(ContactRateLimiting.AttributionHeader, visitorA);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.SendAsync(blockedA)).StatusCode);

        // Visitor B has an independent per-visitor budget
        using var allowedB = new HttpRequestMessage(HttpMethod.Post, "/api/contact") { Content = JsonContent.Create(Valid) };
        allowedB.Headers.Add("X-Admin-Gateway", gatewayKey);
        allowedB.Headers.Add(ContactRateLimiting.AttributionHeader, visitorB);
        Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(allowedB)).StatusCode);

        // Malformed attribution from verified gateway returns 400 before controller execution
        using var malformed = new HttpRequestMessage(HttpMethod.Post, "/api/contact") { Content = JsonContent.Create(Valid) };
        malformed.Headers.Add("X-Admin-Gateway", gatewayKey);
        malformed.Headers.Add(ContactRateLimiting.AttributionHeader, "not-valid");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(malformed)).StatusCode);
    }

    [Fact]
    public async Task CloudflareTurnstileVerifierParsesResponsesEnforcesHostnameAndFailsClosed()
    {
        var verifier = BuildVerifier(
            new TurnstileOptions
            {
                SecretKey = "real-shape-secret-01234567890123456789",
                AllowedHostnames = ["portfolio.example.invalid"],
                EnforceHostname = true
            },
            _ => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"success":true,"hostname":"portfolio.example.invalid"}""", Encoding.UTF8, "application/json")
            });
        Assert.Equal(TurnstileStatus.Valid, (await verifier.VerifyAsync("token-ok", default)).Status);

        // Hostname mismatch rejected
        var wrongHost = BuildVerifier(
            new TurnstileOptions
            {
                SecretKey = "real-shape-secret-01234567890123456789",
                AllowedHostnames = ["portfolio.example.invalid"],
                EnforceHostname = true
            },
            _ => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"success":true,"hostname":"attacker.invalid"}""", Encoding.UTF8, "application/json")
            });
        Assert.Equal(TurnstileStatus.Invalid, (await wrongHost.VerifyAsync("token-wrong-host", default)).Status);

        // Expired / reused token
        var expired = BuildVerifier(
            new TurnstileOptions { SecretKey = "real-shape-secret-01234567890123456789" },
            _ => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"success":false,"error-codes":["timeout-or-duplicate"]}""", Encoding.UTF8, "application/json")
            });
        Assert.Equal(TurnstileStatus.ExpiredOrReused, (await expired.VerifyAsync("token-reused", default)).Status);

        // Invalid token
        var invalid = BuildVerifier(
            new TurnstileOptions { SecretKey = "real-shape-secret-01234567890123456789" },
            _ => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"success":false,"error-codes":["invalid-input-response"]}""", Encoding.UTF8, "application/json")
            });
        Assert.Equal(TurnstileStatus.Invalid, (await invalid.VerifyAsync("token-bad", default)).Status);

        // Cloudflare 500, timeout, network error, missing secret -> all fail closed (Unavailable)
        var http500 = BuildVerifier(
            new TurnstileOptions { SecretKey = "real-shape-secret-01234567890123456789" },
            _ => new HttpResponseMessage(HttpStatusCode.InternalServerError));
        Assert.Equal(TurnstileStatus.Unavailable, (await http500.VerifyAsync("token-500", default)).Status);

        var timeout = BuildVerifier(
            new TurnstileOptions { SecretKey = "real-shape-secret-01234567890123456789" },
            _ => throw new TaskCanceledException("Simulated HTTP client timeout"));
        Assert.Equal(TurnstileStatus.Unavailable, (await timeout.VerifyAsync("token-timeout", default)).Status);

        var network = BuildVerifier(
            new TurnstileOptions { SecretKey = "real-shape-secret-01234567890123456789" },
            _ => throw new HttpRequestException("Simulated DNS failure"));
        Assert.Equal(TurnstileStatus.Unavailable, (await network.VerifyAsync("token-net", default)).Status);

        var unconfigured = BuildVerifier(
            new TurnstileOptions { SecretKey = null },
            _ => throw new InvalidOperationException("Must not call HTTP when secret is missing"));
        Assert.Equal(TurnstileStatus.Unavailable, (await unconfigured.VerifyAsync("token-no-secret", default)).Status);

        // Missing or overlong tokens short-circuit without HTTP call
        var noCall = BuildVerifier(
            new TurnstileOptions { SecretKey = "real-shape-secret-01234567890123456789" },
            _ => throw new InvalidOperationException("Must not call HTTP for empty or overlong tokens"));
        Assert.Equal(TurnstileStatus.Missing, (await noCall.VerifyAsync("   ", default)).Status);
        Assert.Equal(TurnstileStatus.Invalid, (await noCall.VerifyAsync(new string('t', 2049), default)).Status);
    }

    private static CloudflareTurnstileVerifier BuildVerifier(TurnstileOptions options, Func<HttpRequestMessage, HttpResponseMessage> responder)
    {
        var factory = new SingleClientFactory(new HttpClient(new DelegateHandler(responder)));
        return new CloudflareTurnstileVerifier(factory, options, NullLogger<CloudflareTurnstileVerifier>.Instance);
    }

    private sealed class SingleClientFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    private sealed class DelegateHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(responder(request));
    }
}
