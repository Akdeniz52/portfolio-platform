using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Portfolio.Application;
using Portfolio.Domain;

namespace Portfolio.Tests;

public sealed class PrivacyTests(DatabaseFixture database) : IClassFixture<DatabaseFixture>, IAsyncLifetime
{
    private PortfolioFactory factory = null!;
    private HttpClient client = null!;
    public async Task InitializeAsync()
    {
        await database.ResetAsync();
        factory = new(database.ConnectionString);
        client = factory.CreateClient();
    }
    public async Task DisposeAsync() { client.Dispose(); await factory.DisposeAsync(); }

    [Theory]
    [InlineData("en", "")]
    [InlineData("tr", "")]
    [InlineData("en", "private-owner@example.test")]
    [InlineData("tr", "private-owner@example.test")]
    public async Task ProfileContractNeverSerializesPrivateStorage(string language, string privateEmail)
    {
        await using var db = database.CreateContext();
        (await db.Profiles.SingleAsync()).Email = privateEmail;
        await db.SaveChangesAsync();
        var response = await client.GetAsync($"/api/profile?lang={language}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(new[] { "avatarUrl", "bio", "fullName", "id", "location", "resumeUrl", "title" },
            json.EnumerateObject().Select(x => x.Name).Order().ToArray());
        Assert.False(json.GetRawText().Contains("private-owner@", StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData("en")]
    [InlineData("tr")]
    public async Task AllPublicContentExcludesContactValuesAndUnsafeSocialRecords(string language)
    {
        await using var db = database.CreateContext();
        (await db.Profiles.SingleAsync()).Email = "private-owner@example.test";
        foreach (var (platform, url) in new[] {
            ("Email", "mailto:private-owner@example.test"), ("Phone", "tel:+12025550123"),
            ("linkedin", "https://www.linkedin.com.evil.test/in/example"),
            (" LinkedIn", "https://private-owner%40example.test@www.linkedin.com/in/example"),
            ("LinkedIn ", "https://www.linkedin.com/in/example?email=private-owner@example.test"),
            ("github", "https://github.com/example#private-owner@example.test"),
            ("WhatsApp", "https://wa.me/12025550123") })
            db.SocialLinks.Add(new SocialLink { Platform = platform, Url = url, IsPublished = true });
        await db.SaveChangesAsync();
        foreach (var path in new[] { "profile", "social-links", "experiences", "education", "skills", "projects", "projects/recomind", "projects/blog-application" })
        {
            var response = await client.GetAsync($"/api/{path}?lang={language}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var text = await response.Content.ReadAsStringAsync();
            Assert.False(Regex.IsMatch(text, @"[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}|mailto:|tel:|\+12025550123", RegexOptions.IgnoreCase), "Public contact information leaked.");
        }
        var links = await client.GetFromJsonAsync<List<SocialLinkDto>>("/api/social-links");
        Assert.Equal(2, links!.Count);
        Assert.All(links, link => Assert.True(PublicSocialLinks.IsAllowed(link.Platform, link.Url)));
        db.SocialLinks.RemoveRange(db.SocialLinks);
        await db.SaveChangesAsync();
        Assert.Empty((await client.GetFromJsonAsync<List<SocialLinkDto>>("/api/social-links"))!);
    }

    [Fact]
    public async Task InboxAndSenderRemainPrivateAfterSuccessfulSubmission()
    {
        var request = new ContactRequest("Privacy Test", "sender@example.test", "Private enquiry", "Private message body for persistence verification.", null, PortfolioFactory.ValidTurnstileToken);
        var response = await client.PostAsJsonAsync("/api/contact", request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var receipt = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(new[] { "message" }, receipt.EnumerateObject().Select(x => x.Name).ToArray());
        Assert.False(receipt.GetRawText().Contains(request.Email!, StringComparison.Ordinal));
        Assert.False(receipt.GetRawText().Contains(request.Message!, StringComparison.Ordinal));
        await using var db = database.CreateContext();
        var stored = await db.ContactMessages.SingleAsync();
        Assert.Equal(request.Email, stored.Email);
        Assert.Equal(request.Message, stored.Message);
        foreach (var path in new[] { "/api/contact", "/api/contact-messages", $"/api/contact-messages/{stored.Id}", "/api/admin/messages", "/api/admin/users" })
        {
            var read = await client.GetAsync(path);
            Assert.True(read.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed);
            var text = await read.Content.ReadAsStringAsync();
            Assert.False(text.Contains(request.Email!, StringComparison.Ordinal));
            Assert.False(text.Contains(request.Message!, StringComparison.Ordinal));
        }
    }

    [Theory]
    [InlineData("LinkedIn", "https://www.linkedin.com/in/example/", true)]
    [InlineData("GitHub", "https://github.com/example", true)]
    [InlineData("LinkedIn", "http://www.linkedin.com/in/example", false)]
    [InlineData("LinkedIn", "https://www.linkedin.com/in/example%40example.test", false)]
    [InlineData("LinkedIn", "https://www.linkedin.com:8443/in/example", false)]
    public void OnlySafeProfessionalProfileLinksArePublic(string platform, string url, bool allowed) =>
        Assert.Equal(allowed, PublicSocialLinks.IsAllowed(platform, url));
}
