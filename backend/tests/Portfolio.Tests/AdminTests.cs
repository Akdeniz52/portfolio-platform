using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Portfolio.Application;
using Portfolio.Domain;
using Portfolio.Infrastructure.Authentication;

namespace Portfolio.Tests;

public sealed class AdminTests(DatabaseFixture database) : IClassFixture<DatabaseFixture>, IAsyncLifetime
{
    private PortfolioFactory factory = null!;
    private HttpClient client = null!;
    private const string Email = "phase4-admin@example.invalid";
    private const string Password = "OnlyForDisposableTests!482";
    public async Task InitializeAsync()
    {
        await database.ResetAsync(); factory = new(database.ConnectionString); client = factory.CreateClient();
        await using var scope = factory.Services.CreateAsyncScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        Assert.True((await roles.CreateAsync(new(AdminSessionService.Role))).Succeeded);
        var user = new IdentityUser { Email = Email, UserName = Email, LockoutEnabled = true };
        Assert.True((await users.CreateAsync(user, Password)).Succeeded);
        Assert.True((await users.AddToRoleAsync(user, AdminSessionService.Role)).Succeeded);
    }
    public async Task DisposeAsync() { client.Dispose(); await factory.DisposeAsync(); }
    private async Task<HttpResponseMessage> Login(string password = Password, string email = Email, bool gateway = true)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/admin/session") { Content = JsonContent.Create(new { email, password }) };
        if (gateway) request.Headers.Add("X-Admin-Gateway", new string('a', 64));
        return await client.SendAsync(request);
    }
    private async Task<string> Authorize()
    {
        using var response = await Login(); Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var grant = (await response.Content.ReadFromJsonAsync<SessionGrant>())!;
        client.DefaultRequestHeaders.Authorization = new("Bearer", grant.Token); return grant.Token;
    }
    private static async Task<JsonObject> Json(HttpResponseMessage response, HttpStatusCode status = HttpStatusCode.OK)
    { Assert.Equal(status, response.StatusCode); return (await response.Content.ReadFromJsonAsync<JsonObject>())!; }
    private async Task<JsonObject> Create(string resource, object data) => await Json(await client.PostAsJsonAsync("/api/admin/" + resource, new { data }), HttpStatusCode.Created);
    private async Task<JsonObject> Update(string resource, JsonObject entry) => await Json(await client.PutAsJsonAsync("/api/admin/" + resource + "/" + entry["id"]!.GetValue<string>(), new { data = entry["data"], expectedUpdatedAt = entry["updatedAt"] }));
    private Task<HttpResponseMessage> Delete(string resource, JsonObject entry) => client.DeleteAsync("/api/admin/" + resource + "/" + entry["id"]!.GetValue<string>() + "?version=" + Uri.EscapeDataString(entry["updatedAt"]!.GetValue<string>()));
    private async Task<Guid> Category(bool skill = false)
    { await using var db = database.CreateContext(); return skill ? await db.SkillCategories.Select(x => x.Id).FirstAsync() : await db.ProjectCategories.Select(x => x.Id).FirstAsync(); }
    private async Task<ProjectInput> Project() => new() { Title = "Disposable project", Slug = "phase-four-disposable", SummaryEn = "English summary", SummaryTr = "Türkçe özet", DescriptionEn = "A test description", DescriptionTr = "Test açıklaması", CategoryId = await Category(), Technologies = ["C#", "PostgreSQL"], Images = [new() { Url = "/images/test.png", AltEn = "Test", AltTr = "Test" }] };

    [Fact] public async Task LoginStoresOnlyHashedSessionAndHashedPassword()
    {
        var token = await Authorize(); await using var db = database.CreateContext();
        var session = await db.AdminSessions.SingleAsync(); Assert.NotEqual(token, session.TokenHash); Assert.Equal(AdminSessionService.Hash(token), session.TokenHash);
        Assert.InRange(session.ExpiresAt - session.CreatedAt, TimeSpan.FromHours(7.99), TimeSpan.FromHours(8.01));
        Assert.NotEqual(Password, (await db.Users.SingleAsync()).PasswordHash);
        var current = await client.GetAsync("/api/admin/session"); Assert.Equal(HttpStatusCode.OK, current.StatusCode);
        Assert.True(current.Headers.CacheControl!.NoStore); Assert.DoesNotContain(Email, await current.Content.ReadAsStringAsync());
    }
    [Theory][InlineData("wrong-password", Email)][InlineData(Password,"unknown@example.invalid")]
    public async Task InvalidCredentialsAreGeneric(string password,string email)
    { var response=await Login(password,email);Assert.Equal(HttpStatusCode.Unauthorized,response.StatusCode);Assert.DoesNotContain(email,await response.Content.ReadAsStringAsync()); }
    [Fact] public async Task BrowserDirectLoginCannotRetrieveSessionToken()
    { Assert.Equal(HttpStatusCode.Forbidden,(await Login(gateway:false)).StatusCode);await using var db=database.CreateContext();Assert.Empty(await db.AdminSessions.ToListAsync()); }
    [Fact] public async Task FiveFailuresLockAccountAndLaterValidPasswordDoesNotBypassLockout()
    { for(var i=0;i<5;i++)Assert.Equal(HttpStatusCode.Unauthorized,(await Login("wrong")).StatusCode);Assert.Equal(HttpStatusCode.Unauthorized,(await Login()).StatusCode);await using var db=database.CreateContext();Assert.True((await db.Users.SingleAsync()).LockoutEnd>DateTimeOffset.UtcNow); }
    [Fact] public async Task LoginRateLimitRejectsExcessAttempts()
    { for(var i=0;i<15;i++)await Login(email:"absent@example.invalid");Assert.Equal(HttpStatusCode.TooManyRequests,(await Login()).StatusCode); }
    [Theory][InlineData("GET","dashboard")][InlineData("GET","projects")][InlineData("POST","projects")][InlineData("PUT","profile")][InlineData("GET","contact-messages")][InlineData("PUT","settings")][InlineData("DELETE","projects/11111111-1111-1111-1111-111111111111")][InlineData("PATCH","contact-messages/11111111-1111-1111-1111-111111111111")]
    public async Task AnonymousDirectBackendAccessIsDenied(string method,string path)
    { using var request=new HttpRequestMessage(new(method),"/api/admin/"+path){Content=JsonContent.Create(new{})};var result=await client.SendAsync(request);Assert.Equal(HttpStatusCode.Unauthorized,result.StatusCode);Assert.True(result.Headers.CacheControl!.NoStore); }
    [Theory][InlineData("forged")][InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    public async Task ForgedSessionsAreRejected(string token)
    { client.DefaultRequestHeaders.Authorization=new("Bearer",token);Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/dashboard")).StatusCode); }
    [Fact] public async Task ExpiredSessionIsRejected()
    { await Authorize();await using var db=database.CreateContext();await db.AdminSessions.ExecuteUpdateAsync(s=>s.SetProperty(x=>x.ExpiresAt,DateTimeOffset.UtcNow.AddMinutes(-1)));Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/dashboard")).StatusCode); }
    [Fact] public async Task ChangedSecurityStampRevokesExistingSession()
    { await Authorize();await using var scope=factory.Services.CreateAsyncScope();var users=scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();await users.UpdateSecurityStampAsync((await users.FindByEmailAsync(Email))!);Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/dashboard")).StatusCode); }
    [Fact] public async Task NonAdministratorCannotReadOrWriteEvenWithAValidSession()
    {
        await Authorize();await using var scope=factory.Services.CreateAsyncScope();var users=scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();await users.RemoveFromRoleAsync((await users.FindByEmailAsync(Email))!,AdminSessionService.Role);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.GetAsync("/api/admin/contact-messages")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await client.PostAsJsonAsync("/api/admin/projects",new{data=await Project()})).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,(await Login()).StatusCode);
    }
    [Fact] public async Task LogoutRevokesReplayAndNewLoginReplacesOldSession()
    {
        var previous=await Authorize();var next=await Authorize();Assert.NotEqual(previous,next);
        client.DefaultRequestHeaders.Authorization=new("Bearer",previous);Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/session")).StatusCode);
        client.DefaultRequestHeaders.Authorization=new("Bearer",next);Assert.Equal(HttpStatusCode.NoContent,(await client.DeleteAsync("/api/admin/session")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/session")).StatusCode);
    }
    [Fact] public async Task SessionSurvivesApiHostRestart()
    {
        var token=await Authorize();await using var restarted=new PortfolioFactory(database.ConnectionString);using var other=restarted.CreateClient();other.DefaultRequestHeaders.Authorization=new("Bearer",token);Assert.Equal(HttpStatusCode.OK,(await other.GetAsync("/api/admin/dashboard")).StatusCode);
    }
    [Theory]
    [InlineData("anonymous")][InlineData("non-admin")][InlineData("expired")][InlineData("revoked")]
    public async Task EveryAdminOperationRejectsUnauthorizedSessions(string state)
    {
        if (state != "anonymous") await Authorize();
        if (state == "non-admin")
        {
            await using var scope = factory.Services.CreateAsyncScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
            Assert.True((await users.RemoveFromRoleAsync((await users.FindByEmailAsync(Email))!, AdminSessionService.Role)).Succeeded);
        }
        if (state == "expired")
        {
            await using var db = database.CreateContext();
            await db.AdminSessions.ExecuteUpdateAsync(s => s.SetProperty(x => x.ExpiresAt, DateTimeOffset.UtcNow.AddMinutes(-1)));
        }
        if (state == "revoked") Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync("/api/admin/session")).StatusCode);
        var id = "00000000-0000-0000-0000-000000000001";
        var routes = new List<(string Method, string Path)>();
        foreach (var resource in new[] { "projects", "project-categories", "experiences", "education", "skills", "skill-categories", "social-links" })
            routes.AddRange([("GET", resource), ("GET", $"{resource}/{id}"), ("POST", resource), ("PUT", $"{resource}/{id}"), ("DELETE", $"{resource}/{id}")]);
        routes.AddRange([("GET", "dashboard"), ("GET", "profile"), ("PUT", "profile"), ("GET", "settings"), ("PUT", "settings"),
            ("GET", "contact-messages"), ("GET", $"contact-messages/{id}"), ("PATCH", $"contact-messages/{id}"), ("DELETE", $"contact-messages/{id}"),
            ("GET", "session"), ("DELETE", "session")]);
        Assert.Equal(46, routes.Count);
        foreach (var (method, path) in routes)
        {
            using var request = new HttpRequestMessage(new(method), "/api/admin/" + path);
            if (method != "GET") request.Content = JsonContent.Create(new { });
            using var response = await client.SendAsync(request);
            Assert.True(response.StatusCode == (state == "non-admin" ? HttpStatusCode.Forbidden : HttpStatusCode.Unauthorized), $"{state}: {method} {path}: {(int)response.StatusCode}");
            Assert.Contains("no-store", response.Headers.CacheControl!.ToString());
            Assert.DoesNotContain(Email, await response.Content.ReadAsStringAsync());
        }
    }
    [Fact] public async Task LogoutRevokesOnlyTheIntendedIndependentSession()
    {
        var first = await Authorize();
        client.DefaultRequestHeaders.Authorization = null;
        var second = await Authorize();
        Assert.NotEqual(first, second);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync("/api/admin/session")).StatusCode);
        client.DefaultRequestHeaders.Authorization = new("Bearer", first);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/admin/session")).StatusCode);
        client.DefaultRequestHeaders.Authorization = new("Bearer", second);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/session")).StatusCode);
    }
    [Fact] public async Task HostileContactTextRemainsPrivateDataAndDoesNotExecuteSql()
    {
        const string payload = "<img src=x onerror=alert(1)> ' OR 1=1; --";
        var receipt = await client.PostAsJsonAsync("/api/contact", new ContactRequest("Security fixture", "fixture@example.invalid", "Injection regression", payload, null, PortfolioFactory.ValidTurnstileToken));
        Assert.Equal(HttpStatusCode.Created, receipt.StatusCode);
        Assert.DoesNotContain("fixture@example.invalid", await receipt.Content.ReadAsStringAsync());
        await using var db = database.CreateContext();
        Assert.Equal(payload, (await db.ContactMessages.SingleAsync()).Message);
        Assert.Equal(3, await db.Projects.CountAsync());
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/contact-messages")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/projects?category=" + Uri.EscapeDataString("' OR 1=1 --"))).StatusCode);
    }
    [Fact] public async Task ProjectLifecyclePersistsAndEnforcesPublicationIncludingChildren()
    {
        await Authorize();var entry=await Create("projects",await Project());var id=Guid.Parse(entry["id"]!.GetValue<string>());
        using var anonymous=factory.CreateClient();Assert.Equal(HttpStatusCode.NotFound,(await anonymous.GetAsync("/api/projects/phase-four-disposable")).StatusCode);
        entry["data"]!["isPublished"]=true;entry=await Update("projects",entry);
        var visible=await anonymous.GetFromJsonAsync<ProjectDetailDto>("/api/projects/phase-four-disposable");Assert.Single(visible!.Images);Assert.Contains("PostgreSQL",visible.Overview.Technologies);
        entry["data"]!["title"]="Edited title";entry["data"]!["technologies"]=new JsonArray("TypeScript");entry=await Update("projects",entry);
        Assert.Equal("Edited title",(await anonymous.GetFromJsonAsync<ProjectDetailDto>("/api/projects/phase-four-disposable"))!.Overview.Title);
        entry["data"]!["isPublished"]=false;entry=await Update("projects",entry);Assert.Equal(HttpStatusCode.NotFound,(await anonymous.GetAsync("/api/projects/phase-four-disposable")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await Delete("projects",entry)).StatusCode);await using var db=database.CreateContext();Assert.False(await db.Projects.AnyAsync(x=>x.Id==id));Assert.False(await db.ProjectTechnologies.AnyAsync(x=>x.ProjectId==id));Assert.False(await db.ProjectImages.AnyAsync(x=>x.ProjectId==id));Assert.Equal(3,await db.Projects.CountAsync());
    }
    [Fact] public async Task ProjectDemoVideoUrlsRoundTripThroughAdminAndPublicApi()
    {
        const string enVideo = "/media/projects/documind/video/documind-demo-final-en.mp4";
        const string trVideo = "/media/projects/documind/video/documind-demo-final-tr.mp4";
        await Authorize();
        var input = await Project();
        input.Slug = "phase-two-video-disposable";
        input.DemoVideoUrlEn = enVideo;
        input.DemoVideoUrlTr = trVideo;
        var entry = await Create("projects", input);
        Assert.Equal(enVideo, entry["data"]!["demoVideoUrlEn"]!.GetValue<string>());
        Assert.Equal(trVideo, entry["data"]!["demoVideoUrlTr"]!.GetValue<string>());

        using var anonymous = factory.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync("/api/projects/phase-two-video-disposable?lang=en")).StatusCode);

        entry["data"]!["isPublished"] = true;
        entry = await Update("projects", entry);
        Assert.Equal(enVideo, (await anonymous.GetFromJsonAsync<ProjectDetailDto>("/api/projects/phase-two-video-disposable?lang=en"))!.DemoVideoUrl);
        Assert.Equal(trVideo, (await anonymous.GetFromJsonAsync<ProjectDetailDto>("/api/projects/phase-two-video-disposable?lang=tr"))!.DemoVideoUrl);

        entry["data"]!["demoVideoUrlTr"] = "";
        entry = await Update("projects", entry);
        Assert.Equal(enVideo, (await anonymous.GetFromJsonAsync<ProjectDetailDto>("/api/projects/phase-two-video-disposable?lang=tr"))!.DemoVideoUrl);

        Assert.Equal(HttpStatusCode.NoContent, (await Delete("projects", entry)).StatusCode);
    }
    [Fact] public async Task DuplicateSlugAndStaleVersionDoNotOverwriteData()
    {
        await Authorize();var input=await Project();var entry=await Create("projects",input);Assert.Equal(HttpStatusCode.Conflict,(await client.PostAsJsonAsync("/api/admin/projects",new{data=input})).StatusCode);
        var stale=entry.DeepClone().AsObject();entry["data"]!["title"]="Saved version";entry=await Update("projects",entry);
        Assert.Equal(HttpStatusCode.Conflict,(await client.PutAsJsonAsync("/api/admin/projects/"+stale["id"]!.GetValue<string>(),new{data=stale["data"],expectedUpdatedAt=stale["updatedAt"]})).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await Delete("projects",stale)).StatusCode);
        Assert.Equal("Saved version",(await Json(await client.GetAsync("/api/admin/projects/"+entry["id"]!.GetValue<string>())))["label"]!.GetValue<string>());
    }
    [Theory][InlineData("experiences")][InlineData("education")][InlineData("skills")][InlineData("skill-categories")][InlineData("project-categories")][InlineData("social-links")]
    public async Task ContentCrudPersistsAndDeletesOnlySelectedRecord(string resource)
    {
        await Authorize();
        // The schema permits one link per platform. Remove only seeded fixture data in this disposable DB.
        if (resource == "social-links") { await using var fixture = database.CreateContext(); await fixture.SocialLinks.Where(x => x.Platform == "LinkedIn").ExecuteDeleteAsync(); }
        object input=resource switch {
            "experiences"=>new ExperienceInput{Company="Test company",PositionEn="Engineer",PositionTr="Mühendis",DescriptionEn="Test work",DescriptionTr="Test işi",StartDate=new(2020,1,1)},
            "education"=>new EducationInput{Institution="Test school",DegreeEn="Degree",DegreeTr="Derece",FieldOfStudyEn="Computing",FieldOfStudyTr="Bilgisayar",StartDate=new(2020,1,1)},
            "skills"=>new SkillInput{Name="Test skill",CategoryId=await Category(true)},
            "skill-categories"=>new CategoryInput{NameEn="Test category",NameTr="Test kategorisi"},
            "project-categories"=>new ProjectCategoryInput{NameEn="Test category",NameTr="Test kategorisi",Slug="test-category"},
            _=>new SocialInput{Platform="LinkedIn",Url="https://www.linkedin.com/in/test-profile/"}
        };
        var before=await client.GetFromJsonAsync<PageResult<AdminEntry>>("/api/admin/"+resource);var entry=await Create(resource,input);
        entry["data"]!["sortOrder"]=72;entry=await Update(resource,entry);
        Assert.Equal(72,(await Json(await client.GetAsync("/api/admin/"+resource+"/"+entry["id"]!.GetValue<string>())))["data"]!["sortOrder"]!.GetValue<int>());
        Assert.Equal(HttpStatusCode.NoContent,(await Delete(resource,entry)).StatusCode);Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync("/api/admin/"+resource+"/"+entry["id"]!.GetValue<string>())).StatusCode);
        Assert.Equal(before!.TotalCount,(await client.GetFromJsonAsync<PageResult<AdminEntry>>("/api/admin/"+resource))!.TotalCount);
    }
    [Fact] public async Task ReferencedCategoryDeletionIsRejectedWithoutRemovingChildren()
    { await Authorize();var category=await Json(await client.GetAsync("/api/admin/project-categories/"+await Category()));Assert.Equal(HttpStatusCode.Conflict,(await Delete("project-categories",category)).StatusCode);await using var db=database.CreateContext();Assert.Equal(3,await db.Projects.CountAsync()); }
    [Theory][InlineData("title","")][InlineData("slug","Bad Slug")][InlineData("imageUrl","javascript:alert(1)")][InlineData("demoUrl","http://unsafe.test")][InlineData("githubUrl","mailto:private@example.invalid")][InlineData("demoVideoUrlEn","https://external.invalid/demo.mp4")][InlineData("demoVideoUrlTr","/media/projects/../escape.mp4")][InlineData("demoVideoUrlEn","/media/projects/recomind/video/demo.webm")][InlineData("demoVideoUrlTr","javascript:alert(1)")][InlineData("summaryEn","private@example.invalid")][InlineData("summaryTr","+90 555 555 55 55")][InlineData("title","wa.me/905555555555")]
    public async Task UnsafeOrInvalidProjectInputsAreRejected(string field,string value)
    { await Authorize();var data=JsonSerializer.SerializeToNode(await Project(),AdminValidation.Json)!;data[field]=value;Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/projects",new{data})).StatusCode);await using var db=database.CreateContext();Assert.Equal(3,await db.Projects.CountAsync()); }
    [Fact] public async Task IncorrectDtosBoundsAndUnknownFieldsAreRejected()
    { await Authorize();var data=JsonSerializer.SerializeToNode(await Project(),AdminValidation.Json)!;data["sortOrder"]=-1;data["role"]="Administrator";Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/projects",new{data})).StatusCode);Assert.Equal(HttpStatusCode.BadRequest,(await client.GetAsync("/api/admin/projects?pageSize=1000")).StatusCode); }
    [Fact] public async Task InvalidDatesAndUnverifiedGpaAreRejected()
    {
        await Authorize();var experience=new ExperienceInput{Company="Test",PositionEn="Test",PositionTr="Test",DescriptionEn="Test",DescriptionTr="Test",StartDate=new(2024,1,1),EndDate=new(2020,1,1)};
        Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/experiences",new{data=experience})).StatusCode);
        experience.EndDate=new(2025,1,1);experience.IsCurrent=true;Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/experiences",new{data=experience})).StatusCode);
        var education=new EducationInput{Institution="Test",DegreeEn="Test",DegreeTr="Test",FieldOfStudyEn="Test",FieldOfStudyTr="Test",StartDate=new(2020,1,1),GPA=3.5m};Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/education",new{data=education})).StatusCode);
        education.GpaVerified=true;await Create("education",education);
    }
    [Theory][InlineData("Email","https://example.invalid")][InlineData("LinkedIn","https://evil.invalid/in/test")][InlineData("GitHub","https://github.com@evil.invalid/test")][InlineData("GitHub","https://github.com/test?email=private@example.invalid")]
    public async Task SocialLinksCannotBecomeUnapprovedContactChannels(string platform,string url)
    {await Authorize();Assert.Equal(HttpStatusCode.BadRequest,(await client.PostAsJsonAsync("/api/admin/social-links",new{data=new SocialInput{Platform=platform,Url=url}})).StatusCode);}
    [Fact] public async Task ProfileEditingDoesNotExposeIdentityAndRequiresFileReview()
    {
        await Authorize();var entry=await Json(await client.GetAsync("/api/admin/profile"));var data=entry["data"]!;Assert.Null(data["email"]);data["titleEn"]="Updated professional title";
        var saved=await Json(await client.PutAsJsonAsync("/api/admin/profile",new{data,expectedUpdatedAt=entry["updatedAt"]}));
        data=saved["data"]!;data["resumeUrl"]="/review-required.pdf";Assert.Equal(HttpStatusCode.BadRequest,(await client.PutAsJsonAsync("/api/admin/profile",new{data,expectedUpdatedAt=saved["updatedAt"]})).StatusCode);
        data["assetsReviewed"]=true;await Json(await client.PutAsJsonAsync("/api/admin/profile",new{data,expectedUpdatedAt=saved["updatedAt"]}));
        var body=await client.GetStringAsync("/api/profile");Assert.Contains("Updated professional title",body);Assert.DoesNotContain(Email,body);Assert.DoesNotContain("\"email\"",body);await using var db=database.CreateContext();Assert.Equal("",(await db.Profiles.SingleAsync()).Email);
    }
    [Fact] public async Task ProfileMassAssignmentCannotRestorePrivateFields()
    {await Authorize();var entry=await Json(await client.GetAsync("/api/admin/profile"));entry["data"]!["email"]="private@example.invalid";Assert.Equal(HttpStatusCode.BadRequest,(await client.PutAsJsonAsync("/api/admin/profile",new{data=entry["data"],expectedUpdatedAt=entry["updatedAt"]})).StatusCode);}
    [Fact] public async Task SettingsAreBoundedAndPublicProjectionOmitsPrivateKeys()
    {
        await Authorize();Assert.Equal(HttpStatusCode.NoContent,(await client.PutAsJsonAsync("/api/admin/settings",new SettingsInput{SiteTitleEn="Test portfolio",SiteDescriptionTr="Test açıklaması"})).StatusCode);
        Assert.Contains("Test portfolio",await client.GetStringAsync("/api/public-settings"));await using var db=database.CreateContext();db.SiteSettings.Add(new(){Key="PrivateAuthenticationSecret",Value="never-public"});await db.SaveChangesAsync();
        Assert.DoesNotContain("never-public",await client.GetStringAsync("/api/public-settings"));Assert.Equal(HttpStatusCode.BadRequest,(await client.PutAsJsonAsync("/api/admin/settings",new{primaryEmail="private@example.invalid"})).StatusCode);
    }
    [Fact] public async Task InboxPaginationReadUnreadDeleteAndPublicPrivacyWork()
    {
        using var anonymous=factory.CreateClient();var submit=await anonymous.PostAsJsonAsync("/api/contact",new ContactRequest("Test visitor","visitor@example.invalid","Test subject","A disposable Phase Four test message.",null,PortfolioFactory.ValidTurnstileToken));Assert.Equal(HttpStatusCode.Created,submit.StatusCode);
        Assert.DoesNotContain("visitor@example.invalid",await submit.Content.ReadAsStringAsync());await Authorize();var page=await client.GetFromJsonAsync<PageResult<AdminMessage>>("/api/admin/contact-messages?pageSize=1&isRead=false");var message=Assert.Single(page!.Items);Assert.Equal("visitor@example.invalid",message.Email);
        Assert.Equal(HttpStatusCode.NoContent,(await client.PatchAsJsonAsync("/api/admin/contact-messages/"+message.Id,new{isRead=true})).StatusCode);Assert.Empty((await client.GetFromJsonAsync<PageResult<AdminMessage>>("/api/admin/contact-messages?isRead=false"))!.Items);
        await client.PatchAsJsonAsync("/api/admin/contact-messages/"+message.Id,new{isRead=false});Assert.Single((await client.GetFromJsonAsync<PageResult<AdminMessage>>("/api/admin/contact-messages?isRead=false"))!.Items);
        Assert.Equal(HttpStatusCode.NoContent,(await client.DeleteAsync("/api/admin/contact-messages/"+message.Id)).StatusCode);await using var db=database.CreateContext();Assert.Empty(await db.ContactMessages.ToListAsync());
        Assert.Equal(HttpStatusCode.Unauthorized,(await anonymous.GetAsync("/api/admin/contact-messages")).StatusCode);Assert.Equal(HttpStatusCode.NotFound,(await anonymous.GetAsync("/api/contact-messages")).StatusCode);
    }
    [Fact] public async Task DashboardReportsRealDatabaseCounts()
    {await Authorize();var data=await Json(await client.GetAsync("/api/admin/dashboard"));Assert.Equal(3,data["totalProjects"]!.GetValue<int>());Assert.Equal(2,data["publishedProjects"]!.GetValue<int>());Assert.Equal(1,data["draftProjects"]!.GetValue<int>());Assert.Equal(28,data["totalSkills"]!.GetValue<int>());Assert.Equal(0,data["totalMessages"]!.GetValue<int>());}
    [Theory][InlineData("/api/register")][InlineData("/api/admin/register")][InlineData("/api/admin/users")][InlineData("/api/admin/messages")]
    public async Task NoRegistrationOrIdentityLookupExists(string path)
    {Assert.Equal(HttpStatusCode.NotFound,(await client.GetAsync(path)).StatusCode);}
}
