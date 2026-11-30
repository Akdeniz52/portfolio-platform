using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Portfolio.Application;
using Portfolio.Domain;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Tests;

public sealed class PublicApiTests(DatabaseFixture database) : IClassFixture<DatabaseFixture>, IAsyncLifetime
{
    private PortfolioFactory factory = null!;
    private HttpClient client = null!;
    private static readonly ContactRequest Valid = new(
        " Jane Doe ",
        "jane@example.com",
        "Project enquiry",
        "I would like to discuss a software project.",
        null,
        PortfolioFactory.ValidTurnstileToken);

    public async Task InitializeAsync()
    {
        await database.ResetAsync();
        factory = new(database.ConnectionString);
        client = factory.CreateClient();
    }
    public async Task DisposeAsync() { client.Dispose(); await factory.DisposeAsync(); }

    [Theory]
    [InlineData("/api/profile")]
    [InlineData("/api/experiences")]
    [InlineData("/api/education")]
    [InlineData("/api/skills")]
    [InlineData("/api/projects")]
    [InlineData("/api/projects/recomind")]
    [InlineData("/api/social-links")]
    public async Task PublicEndpointsReturnRealContent(string path)
    {
        var response = await client.GetAsync(path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("application/json", response.Content.Headers.ContentType!.MediaType!);
        Assert.NotEmpty(await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task ProfileAndProjectTranslationsAndMissingLinksAreAccurate()
    {
        var en = await client.GetFromJsonAsync<ProfileDto>("/api/profile");
        var tr = await client.GetFromJsonAsync<ProfileDto>("/api/profile?lang=tr");
        Assert.Equal("Abdullah Akdeniz", en!.FullName);
        Assert.NotEqual(en.Title, tr!.Title);
        Assert.Null(en.ResumeUrl);
        var project = await client.GetFromJsonAsync<ProjectDetailDto>("/api/projects/recomind?lang=tr");
        Assert.Contains("kişiselleştirilmiş", project!.Description);
        Assert.Null(project.Overview.GithubUrl);
        Assert.Null(project.Overview.DemoUrl);
        Assert.Empty(project.Images);
        Assert.Contains("Flutter", project.Overview.Technologies);
    }

    [Fact]
    public async Task ProjectDemoVideoUrlsLocalizeFallbackAndStayOutOfSummaryAndHiddenProjects()
    {
        const string enVideo = "/media/projects/recomind/video/recomind-demo-final-en.mp4";
        const string trVideo = "/media/projects/recomind/video/recomind-demo-final-tr.mp4";
        await using (var db = database.CreateContext())
        {
            var recomind = await db.Projects.SingleAsync(x => x.Slug == "recomind");
            recomind.DemoVideoUrlEn = enVideo;
            recomind.DemoVideoUrlTr = trVideo;
            await db.SaveChangesAsync();
        }

        var enDetail = await client.GetFromJsonAsync<ProjectDetailDto>("/api/projects/recomind?lang=en");
        var trDetail = await client.GetFromJsonAsync<ProjectDetailDto>("/api/projects/recomind?lang=tr");
        Assert.Equal(enVideo, enDetail!.DemoVideoUrl);
        Assert.Equal(trVideo, trDetail!.DemoVideoUrl);

        var listRaw = await client.GetStringAsync("/api/projects?lang=en");
        Assert.DoesNotContain("demoVideoUrl", listRaw, StringComparison.OrdinalIgnoreCase);

        await using (var db = database.CreateContext())
        {
            var recomind = await db.Projects.SingleAsync(x => x.Slug == "recomind");
            recomind.DemoVideoUrlTr = null;
            await db.SaveChangesAsync();
        }
        Assert.Equal(enVideo, (await client.GetFromJsonAsync<ProjectDetailDto>("/api/projects/recomind?lang=tr"))!.DemoVideoUrl);

        await using (var db = database.CreateContext())
        {
            var recomind = await db.Projects.SingleAsync(x => x.Slug == "recomind");
            recomind.DemoVideoUrlEn = "";
            recomind.DemoVideoUrlTr = trVideo;
            await db.SaveChangesAsync();
        }
        Assert.Equal(trVideo, (await client.GetFromJsonAsync<ProjectDetailDto>("/api/projects/recomind?lang=en"))!.DemoVideoUrl);

        await using (var db = database.CreateContext())
        {
            var recomind = await db.Projects.SingleAsync(x => x.Slug == "recomind");
            recomind.IsPublished = false;
            await db.SaveChangesAsync();
        }
        var hiddenEn = await client.GetAsync("/api/projects/recomind?lang=en");
        var hiddenTr = await client.GetAsync("/api/projects/recomind?lang=tr");
        Assert.Equal(HttpStatusCode.NotFound, hiddenEn.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, hiddenTr.StatusCode);
        Assert.DoesNotContain(trVideo, await hiddenTr.Content.ReadAsStringAsync());

        await using (var db = database.CreateContext())
        {
            var recomind = await db.Projects.Include(x => x.Category).SingleAsync(x => x.Slug == "recomind");
            recomind.IsPublished = true;
            recomind.Category.IsPublished = false;
            await db.SaveChangesAsync();
        }
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/projects/recomind?lang=tr")).StatusCode);
    }

    [Fact]
    public async Task UnknownEmploymentEndDateDoesNotMeanCurrentlyEmployed()
    {
        await using var db = database.CreateContext();
        var id = Guid.Parse("00000000-0000-0000-0000-000000000012");
        var experience = await db.Experiences.SingleAsync(x => x.Id == id);
        experience.EndDate = null;
        experience.IsCurrent = false;
        await db.SaveChangesAsync();
        var items = await client.GetFromJsonAsync<List<ExperienceDto>>("/api/experiences");
        var university = Assert.Single(items!, x => x.Id == id);
        Assert.False(university.IsCurrent);
        Assert.Null(university.EndDate);
        Assert.Equal("month", university.DatePrecision);
        var education = Assert.Single((await client.GetFromJsonAsync<List<EducationDto>>("/api/education"))!);
        Assert.Equal("year", education.DatePrecision);
    }

    [Fact]
    public async Task ProjectPagingFilteringAndDraftProtectionWork()
    {
        var page = await client.GetFromJsonAsync<PageResult<ProjectSummaryDto>>("/api/projects?page=2&pageSize=1");
        Assert.Equal(2, page!.TotalCount);
        Assert.Equal("blog-application", Assert.Single(page.Items).Slug);
        var featured = await client.GetFromJsonAsync<PageResult<ProjectSummaryDto>>("/api/projects?featured=true");
        Assert.Equal("recomind", Assert.Single(featured!.Items).Slug);
        var category = await client.GetFromJsonAsync<PageResult<ProjectSummaryDto>>("/api/projects?category=full-stack");
        Assert.Equal("blog-application", Assert.Single(category!.Items).Slug);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/projects/personal-portfolio-platform")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/projects/unknown-project")).StatusCode);
    }

    [Fact]
    public async Task HiddenParentsAndChildrenNeverAppearInPublicResponses()
    {
        await using var db = database.CreateContext();
        (await db.ProjectCategories.SingleAsync(x => x.Slug == "recommendation")).IsPublished = false;
        (await db.SkillCategories.SingleAsync(x => x.NameEn == "Backend")).IsPublished = false;
        (await db.Skills.SingleAsync(x => x.Name == "HTML")).IsPublished = false;
        (await db.Experiences.FirstAsync()).IsPublished = false;
        (await db.Education.SingleAsync()).IsPublished = false;
        (await db.SocialLinks.FirstAsync()).IsPublished = false;
        (await db.Profiles.SingleAsync()).IsPublished = false;
        await db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/projects/recomind")).StatusCode);
        var projects = await client.GetFromJsonAsync<PageResult<ProjectSummaryDto>>("/api/projects");
        Assert.Single(projects!.Items);
        var skills = await client.GetFromJsonAsync<List<SkillCategoryDto>>("/api/skills");
        Assert.DoesNotContain(skills!, x => x.Name == "Backend");
        Assert.DoesNotContain(skills!.SelectMany(x => x.Skills), x => x.Name == "HTML");
        Assert.Equal(2, (await client.GetFromJsonAsync<List<ExperienceDto>>("/api/experiences"))!.Count);
        Assert.Empty((await client.GetFromJsonAsync<List<EducationDto>>("/api/education"))!);
        Assert.Single((await client.GetFromJsonAsync<List<SocialLinkDto>>("/api/social-links"))!);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/profile")).StatusCode);
    }

    [Theory]
    [InlineData("/api/projects?page=0")]
    [InlineData("/api/projects?pageSize=51")]
    [InlineData("/api/projects?page=not-an-integer")]
    [InlineData("/api/projects?featured=invalid")]
    [InlineData("/api/projects?category=INVALID")]
    [InlineData("/api/profile?lang=de")]
    public async Task InvalidQueriesReturnProblemDetails(string path)
    {
        var response = await client.GetAsync(path);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(400, body.RootElement.GetProperty("status").GetInt32());
        Assert.True(body.RootElement.TryGetProperty("errors", out _));
    }

    [Fact]
    public async Task ContactReturnsCreatedOnlyAfterPersistenceAndStoresPlainText()
    {
        var message = Valid with { Message = "A plain text message containing <script>alert('x')</script>." };
        var response = await client.PostAsJsonAsync("/api/contact?lang=tr", message);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Null(response.Headers.Location);
        await using var db = database.CreateContext();
        var stored = await db.ContactMessages.SingleAsync();
        Assert.Equal("Jane Doe", stored.Name);
        Assert.Equal(message.Message, stored.Message);
        Assert.False(stored.IsRead);
        Assert.Equal(TimeSpan.Zero, stored.CreatedAt.Offset);
        Assert.True(stored.CreatedAt > DateTimeOffset.UtcNow.AddMinutes(-1));
        Assert.Contains("kaydedildi", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task InvalidContactAndHoneypotAreNotPersisted()
    {
        foreach (var request in new[] { Valid with { Email = "invalid" }, Valid with { Message = "short" }, Valid with { Website = "spam" } })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/contact", request)).StatusCode);
        await using var db = database.CreateContext();
        Assert.Empty(await db.ContactMessages.ToListAsync());
    }

    [Theory]
    [InlineData("null")]
    [InlineData("{")]
    [InlineData("{\"name\":17}")]
    public async Task MalformedContactJsonReturnsSafeBadRequest(string body)
    {
        var response = await client.PostAsync("/api/contact", new StringContent(body, Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.DoesNotContain("System.Text.Json", await response.Content.ReadAsStringAsync());
        await using var db = database.CreateContext();
        Assert.Empty(await db.ContactMessages.ToListAsync());
    }

    [Fact]
    public async Task RateLimitCannotBeBypassedBySpoofedForwardedHeader()
    {
        for (var index = 0; index < 5; index++)
            Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/contact", Valid)).StatusCode);
        client.DefaultRequestHeaders.Add("X-Forwarded-For", "192.0.2.44");
        var blocked = await client.PostAsJsonAsync("/api/contact", Valid);
        Assert.Equal(HttpStatusCode.TooManyRequests, blocked.StatusCode);
        Assert.NotNull(blocked.Headers.RetryAfter);
        await using var db = database.CreateContext();
        Assert.Equal(5, await db.ContactMessages.CountAsync());
    }

    [Fact]
    public async Task CorsAllowsContactPreflightOnlyForConfiguredOrigin()
    {
        using var allowed = new HttpRequestMessage(HttpMethod.Options, "/api/contact");
        allowed.Headers.Add("Origin", "http://localhost:3000");
        allowed.Headers.Add("Access-Control-Request-Method", "POST");
        allowed.Headers.Add("Access-Control-Request-Headers", "content-type");
        var response = await client.SendAsync(allowed);
        Assert.Equal("http://localhost:3000", Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        using var denied = new HttpRequestMessage(HttpMethod.Options, "/api/contact");
        denied.Headers.Add("Origin", "https://untrusted.invalid");
        denied.Headers.Add("Access-Control-Request-Method", "POST");
        Assert.False((await client.SendAsync(denied)).Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task PrivateDataAndUnsafeContentWritesHaveNoPublicRoute()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/contact-messages")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/site-settings")).StatusCode);
        // Phase 4 adds this route, but anonymous callers still cannot retrieve any content.
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/projects")).StatusCode);
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await client.PostAsJsonAsync("/api/projects", new { title = "unauthorized" })).StatusCode);
    }

    [Fact]
    public async Task DatabaseOutageReturns503WithoutConnectionDetailsOrFalseSuccess()
    {
        // A temporary non-listening loopback port avoids changing the actual test cluster.
        var listener = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, 0);
        listener.Start();
        var port = ((System.Net.IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        var settings = new NpgsqlConnectionStringBuilder(database.ConnectionString) { Port = port, Timeout = 1 };
        await using var broken = new PortfolioFactory(settings.ConnectionString);
        using var offlineClient = broken.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await offlineClient.GetAsync("/health")).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await offlineClient.GetAsync("/health/ready")).StatusCode);
        foreach (var response in new[] { await offlineClient.GetAsync("/api/projects"), await offlineClient.PostAsJsonAsync("/api/contact", Valid) })
        {
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            Assert.True(response.Headers.TryGetValues("X-Content-Type-Options", out var mimeHeaders));
            Assert.Equal("nosniff", Assert.Single(mimeHeaders));
            var body = await response.Content.ReadAsStringAsync();
            Assert.DoesNotContain(settings.Password!, body);
            Assert.DoesNotContain("Npgsql", body);
            Assert.DoesNotContain("SELECT", body);
        }
        await using var db = database.CreateContext();
        Assert.Empty(await db.ContactMessages.ToListAsync());
    }

    [Fact]
    public async Task OpenApiContainsPublicContractsAndIsHiddenOutsideDevelopment()
    {
        var schema = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json");
        var paths = schema.GetProperty("paths");
        Assert.True(paths.TryGetProperty("/api/contact", out _));
        Assert.True(paths.TryGetProperty("/api/projects/{slug}", out _));
        await using var production = new PortfolioFactory(database.ConnectionString, "Production");
        using var productionClient = production.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await productionClient.GetAsync("/openapi/v1.json")).StatusCode);
    }
}
