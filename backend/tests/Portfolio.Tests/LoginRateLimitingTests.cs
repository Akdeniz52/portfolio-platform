using System.Net;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Portfolio.Api;

namespace Portfolio.Tests;

// Real framework limiters and HTTP middleware, without a database/password handler.
public sealed class LoginRateLimitingTests : IAsyncLifetime
{
    private WebApplication app = null!;
    private HttpClient client = null!;
    private readonly string gateway = new('a', 64);
    private int reached;
    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Configuration["AdminGateway:Key"] = gateway;
        builder.Services.AddSingleton<LoginRateLimiting>();
        builder.Services.AddRateLimiter(options =>
        {
            options.OnRejected = async (context, ct) =>
            {
                context.HttpContext.Response.StatusCode = 429;
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
                    context.HttpContext.Response.Headers.RetryAfter = Math.Ceiling(retry.TotalSeconds).ToString();
                await context.HttpContext.Response.CompleteAsync();
            };
        });
        builder.Services.AddOptions<Microsoft.AspNetCore.RateLimiting.RateLimiterOptions>()
            .Configure<LoginRateLimiting>((options, login) => options.GlobalLimiter = login.Limiter);
        app = builder.Build();
        app.UseRouting();app.UseRateLimiter();app.Use(LoginRateLimiting.ValidateAsync);
        app.MapPost("/login", () => { Interlocked.Increment(ref reached); return Results.Ok(); })
            .WithMetadata(new LoginRateLimitedAttribute());
        app.MapGet("/other", () => Results.Ok());
        await app.StartAsync();client = app.GetTestClient();
    }
    public async Task DisposeAsync() { client.Dispose();await app.DisposeAsync(); }
    private async Task<HttpResponseMessage> Post(string? attribution = null, string? key = "valid")
    {
        using var request = new HttpRequestMessage(HttpMethod.Post,"/login");
        if(key is not null) request.Headers.Add("X-Admin-Gateway",key == "valid" ? gateway : key);
        if(attribution is not null) request.Headers.TryAddWithoutValidation(LoginRateLimiting.AttributionHeader,attribution);
        return await client.SendAsync(request);
    }
    private static string Identity(int value) => "v1:" + value.ToString("x64");
    private async Task Expect(int count, string? identity, HttpStatusCode status, string? key = "valid")
    { for(var i=0;i<count;i++) { using var r=await Post(identity,key);Assert.Equal(status,r.StatusCode); } }

    [Fact] public async Task AttributedClientsHaveIndependentFifteenPermitBudgets()
    {
        await Expect(15,Identity(1),HttpStatusCode.OK);
        using var blocked=await Post(Identity(1));Assert.Equal(HttpStatusCode.TooManyRequests,blocked.StatusCode);Assert.NotNull(blocked.Headers.RetryAfter);
        await Expect(1,Identity(2),HttpStatusCode.OK);
    }
    [Fact] public async Task UnknownIsFixedAndSeparateFromAttributedClients()
    { await Expect(15,null,HttpStatusCode.OK);await Expect(1,null,HttpStatusCode.TooManyRequests);await Expect(1,Identity(1),HttpStatusCode.OK); }
    [Theory]
    [InlineData("v1:abc")][InlineData("v2:0000000000000000000000000000000000000000000000000000000000000000")]
    [InlineData("v1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("v1:000000000000000000000000000000000000000000000000000000000000000g")]
    [InlineData("v1:0000000000000000000000000000000000000000000000000000000000000000, v1:1")]
    public async Task MalformedAttributionCannotReachHandler(string value)
    { await Expect(1,value,HttpStatusCode.BadRequest);Assert.Equal(0,reached); }
    [Fact] public async Task PresentEmptyHeaderIsMalformedWhenTransportPreservesIt()
    {
        var context=new DefaultHttpContext { RequestServices=app.Services };
        context.SetEndpoint(new Endpoint(_=>Task.CompletedTask,new EndpointMetadataCollection(new LoginRateLimitedAttribute()),"test"));
        context.Request.Headers["X-Admin-Gateway"]=gateway;
        context.Request.Headers[LoginRateLimiting.AttributionHeader]="";
        using var lease=app.Services.GetRequiredService<LoginRateLimiting>().Limiter.AttemptAcquire(context);
        Assert.True(lease.IsAcquired);
        await LoginRateLimiting.ValidateAsync(context,_=>throw new Exception("Malformed attribution reached handler"));
        Assert.Equal(400,context.Response.StatusCode);
    }
    [Fact] public async Task RepeatedAttributionHeadersRejected()
    {
        using var r=new HttpRequestMessage(HttpMethod.Post,"/login");r.Headers.Add("X-Admin-Gateway",gateway);
        r.Headers.Add(LoginRateLimiting.AttributionHeader,new[]{Identity(1),Identity(2)});
        using var response=await client.SendAsync(r);Assert.Equal(HttpStatusCode.BadRequest,response.StatusCode);Assert.Equal(0,reached);
    }
    [Fact] public async Task InvalidGatewaysCannotChoosePartitionsOrConsumeValidAggregate()
    {
        for(var i=0;i<15;i++) await Expect(1,Identity(i),HttpStatusCode.Forbidden,i%2==0?null:"invalid");
        await Expect(1,Identity(100),HttpStatusCode.TooManyRequests,"invalid");Assert.Equal(0,reached);
        for(var i=0;i<4;i++) await Expect(15,Identity(i),HttpStatusCode.OK);
        await Expect(1,Identity(9),HttpStatusCode.TooManyRequests);
    }
    [Fact] public async Task ClientRejectionsDoNotSpendAggregateAndSixtyTotalIsEnforced()
    {
        await Expect(15,Identity(1),HttpStatusCode.OK);await Expect(20,Identity(1),HttpStatusCode.TooManyRequests);
        for(var i=2;i<=4;i++)await Expect(15,Identity(i),HttpStatusCode.OK);
        await Expect(1,Identity(5),HttpStatusCode.TooManyRequests);Assert.Equal(60,reached);
        Assert.Equal(HttpStatusCode.OK,(await client.GetAsync("/other")).StatusCode);
    }
    [Fact] public async Task ConcurrentSingleClientNeverExceedsFifteen()
    {
        var results=await Task.WhenAll(Enumerable.Range(0,40).Select(_=>Post(Identity(1))));
        Assert.Equal(15,results.Count(r=>r.StatusCode==HttpStatusCode.OK));Assert.Equal(25,results.Count(r=>r.StatusCode==HttpStatusCode.TooManyRequests));
        foreach(var r in results)r.Dispose();Assert.Equal(15,reached);
    }
    [Fact] public async Task ConcurrentClientsNeverExceedSixtyAggregate()
    {
        var results=await Task.WhenAll(Enumerable.Range(0,100).Select(i=>Post(Identity(i))));
        Assert.Equal(60,results.Count(r=>r.StatusCode==HttpStatusCode.OK));Assert.Equal(40,results.Count(r=>r.StatusCode==HttpStatusCode.TooManyRequests));
        foreach(var r in results)r.Dispose();Assert.Equal(60,reached);
    }
    [Fact] public async Task RealMinuteWindowReplenishesClientAndAggregate()
    {
        for(var i=1;i<=4;i++) await Expect(15,Identity(i),HttpStatusCode.OK);
        await Expect(1,Identity(1),HttpStatusCode.TooManyRequests);await Expect(1,Identity(5),HttpStatusCode.TooManyRequests);
        await Task.Delay(TimeSpan.FromSeconds(61));
        await Expect(15,Identity(1),HttpStatusCode.OK);
        for(var i=2;i<=4;i++)await Expect(15,Identity(i),HttpStatusCode.OK);
        await Expect(1,Identity(5),HttpStatusCode.TooManyRequests);
    }
}
