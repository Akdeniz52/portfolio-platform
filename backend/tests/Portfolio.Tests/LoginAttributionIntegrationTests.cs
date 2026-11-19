using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using Portfolio.Infrastructure.Authentication;
using Portfolio.Api;

namespace Portfolio.Tests;

// Real PostgreSQL through the existing disposable DatabaseFixture and real application pipeline.
public sealed class LoginAttributionIntegrationTests(DatabaseFixture database) : IClassFixture<DatabaseFixture>
{
    [Fact]
    public async Task AttributedLoginStillRequiresCredentialsAndAdministratorRole()
    {
        await database.ResetAsync();
        await using var factory=new PortfolioFactory(database.ConnectionString);
        using var client=factory.CreateClient();
        await using var scope=factory.Services.CreateAsyncScope();
        var users=scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
        var roles=scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        var email="attribution@example.invalid";
        var password="Aa9!"+Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24));
        var user=new IdentityUser { Email=email,UserName=email,LockoutEnabled=true };
        Assert.True((await users.CreateAsync(user,password)).Succeeded);
        client.DefaultRequestHeaders.Add("X-Admin-Gateway",new string('a',64));
        client.DefaultRequestHeaders.Add(LoginRateLimiting.AttributionHeader,"v1:"+new string('b',64));
        using var denied=await client.PostAsJsonAsync("/api/admin/session",new{email,password});
        Assert.Equal(HttpStatusCode.Unauthorized,denied.StatusCode);
        Assert.True((await roles.CreateAsync(new(AdminSessionService.Role))).Succeeded);
        Assert.True((await users.AddToRoleAsync(user,AdminSessionService.Role)).Succeeded);
        using var accepted=await client.PostAsJsonAsync("/api/admin/session",new{email,password});
        Assert.Equal(HttpStatusCode.OK,accepted.StatusCode);
        var grant=(await accepted.Content.ReadFromJsonAsync<SessionGrant>())!;
        client.DefaultRequestHeaders.Authorization=new("Bearer",grant.Token);
        Assert.Equal(HttpStatusCode.OK,(await client.GetAsync("/api/admin/session")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await client.DeleteAsync("/api/admin/session")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/session")).StatusCode);
        await using var db=database.CreateContext();Assert.Empty(await db.AdminSessions.ToListAsync());
    }
    [Fact]
    public async Task GatewayAndAttributionAreEnforcedBeforeBindingAndNeverCreateSessions()
    {
        await database.ResetAsync();
        await using var factory = new PortfolioFactory(database.ConnectionString);
        using var client = factory.CreateClient();
        async Task<HttpStatusCode> Post(string? gateway, string? identity)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post,"/api/admin/session") { Content=JsonContent.Create(new{}) };
            if(gateway is not null)request.Headers.Add("X-Admin-Gateway",gateway);
            if(identity is not null)request.Headers.Add(LoginRateLimiting.AttributionHeader,identity);
            using var response=await client.SendAsync(request);
            Assert.True(response.Headers.CacheControl!.NoStore);
            Assert.Equal("nosniff",response.Headers.GetValues("X-Content-Type-Options").Single());
            return response.StatusCode;
        }
        for(var i=0;i<15;i++)Assert.Equal(HttpStatusCode.Forbidden,await Post(i%2==0?null:"wrong","v1:"+i.ToString("x64")));
        Assert.Equal(HttpStatusCode.TooManyRequests,await Post(null,"arbitrary"));
        var key=new string('a',64);
        Assert.Equal(HttpStatusCode.BadRequest,await Post(key,"malformed"));
        for(var i=0;i<15;i++)Assert.Equal(HttpStatusCode.BadRequest,await Post(key,null));
        Assert.Equal(HttpStatusCode.TooManyRequests,await Post(key,null));
        Assert.Equal(HttpStatusCode.BadRequest,await Post(key,"v1:"+new string('b',64)));
        Assert.Equal(HttpStatusCode.Unauthorized,(await client.GetAsync("/api/admin/contact-messages")).StatusCode);
        await using var db=database.CreateContext();Assert.Empty(await db.AdminSessions.ToListAsync());
    }
}
