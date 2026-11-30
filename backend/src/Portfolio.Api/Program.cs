using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Npgsql;
using Portfolio.Infrastructure;
using Portfolio.Api;
using Portfolio.Application;
using Portfolio.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Authentication;
using Portfolio.Infrastructure.Authentication;

var seedRequested = args.Contains("--seed", StringComparer.Ordinal);
var provisionRequested = args.Contains("--provision-admin", StringComparer.Ordinal);
var builder = WebApplication.CreateBuilder(args.Where(arg => arg is not ("--seed" or "--provision-admin")).ToArray());
if (builder.Configuration.GetValue<bool>("FORWARDEDHEADERS_ENABLED"))
    throw new InvalidOperationException("Automatic forwarded-header trust is not supported; configure ForwardedProxy explicitly.");
var forwardedProxy = ForwardedProxyConfiguration.Create(
    builder.Configuration.GetSection("ForwardedProxy:KnownProxies").Get<string[]>() ?? [],
    builder.Configuration.GetSection("ForwardedProxy:AllowedHosts").Get<string[]>() ?? []);

var portValue = Environment.GetEnvironmentVariable("PORT");
if (portValue is not null)
{
    if (!int.TryParse(portValue, out var port) || port is < 1 or > 65535)
        throw new InvalidOperationException("PORT must be an integer between 1 and 65535.");
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}

builder.Logging.ClearProviders();
builder.Logging.AddJsonConsole();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddControllers().ConfigureApiBehaviorOptions(options =>
{
    options.InvalidModelStateResponseFactory = context => new BadRequestObjectResult(new ValidationProblemDetails(
        new Dictionary<string, string[]> { ["request"] = [context.HttpContext.Request.Query["lang"] == "tr"
            ? "İstek gövdesi veya sorgu parametreleri geçersiz." : "The request body or query parameters are invalid."] })
        { Status = 400, Title = "Invalid request" });
});
builder.Services.AddOpenApi();

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("Set ConnectionStrings__DefaultConnection before starting the API.");

// A single shared pool; schema creation and migrations are intentionally not run at startup.
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connectionString));
builder.Services.AddDbContext<PortfolioDbContext>((services, options) => options.UseNpgsql(services.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddScoped<IPortfolioReader, PortfolioReader>();
builder.Services.AddScoped<IContactMessageStore, ContactMessageStore>();
builder.Services.AddHttpClient("turnstile", client =>
{
    client.Timeout = TimeSpan.FromSeconds(5);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<ITurnstileVerifier, CloudflareTurnstileVerifier>();
builder.Services.AddScoped<ContactService>();
builder.Services.AddScoped<PortfolioSeeder>();
builder.Services.AddScoped<AdminContentService>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddIdentityCore<IdentityUser>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.Password.RequiredLength = 14;
    options.Password.RequiredUniqueChars = 6;
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
}).AddRoles<IdentityRole>().AddEntityFrameworkStores<PortfolioDbContext>().AddSignInManager();
builder.Services.AddScoped<AdminSessionService>();
builder.Services.AddAuthentication(AdminSessionService.Scheme)
    .AddScheme<AuthenticationSchemeOptions, AdminAuthentication>(AdminSessionService.Scheme, _ => { });
builder.Services.AddAuthorization(options => options.AddPolicy("Administrator", policy => policy.RequireAuthenticatedUser().RequireRole(AdminSessionService.Role)));
builder.Services.AddHealthChecks().AddCheck<PostgresHealthCheck>("postgres", tags: ["ready"]);
builder.Services.AddSingleton<LoginRateLimiting>();
builder.Services.AddSingleton<ContactRateLimiting>();
builder.Services.AddRateLimiter(options =>
{
    options.OnRejected = async (context, ct) =>
    {
        context.HttpContext.Response.StatusCode = 429;
        context.HttpContext.Response.Headers.CacheControl = "no-store";
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
            context.HttpContext.Response.Headers.RetryAfter = Math.Ceiling(retry.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture);
        await Results.Problem(statusCode: 429, title: context.HttpContext.Request.Query["lang"] == "tr"
            ? "Çok fazla istek gönderildi. Lütfen daha sonra tekrar deneyin." : "Too many requests. Please try again later.").ExecuteAsync(context.HttpContext);
    };
});

var origins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? [];
if (origins.Any(origin => !Uri.TryCreate(origin, UriKind.Absolute, out var uri)
    || uri.Scheme is not ("http" or "https") || uri.AbsolutePath != "/"
    || uri.Query.Length > 0 || uri.Fragment.Length > 0 || uri.UserInfo.Length > 0
    || origin.Contains('*') || origin.EndsWith('/')))
    throw new InvalidOperationException("AllowedOrigins must contain explicit HTTP(S) origins without trailing slashes.");

var turnstileSecret = builder.Configuration["Turnstile:SecretKey"];
if (builder.Environment.IsProduction())
    ProductionConfiguration.Validate(origins, builder.Configuration["AdminGateway:Key"], turnstileSecret);

var configuredHost = builder.Configuration["Turnstile:ExpectedHostname"]?.Trim();
var allowedTurnstileHosts = !string.IsNullOrEmpty(configuredHost)
    ? [configuredHost]
    : origins.Select(o => new Uri(o).Host).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
builder.Services.AddSingleton(new TurnstileOptions
{
    SecretKey = turnstileSecret,
    VerifyUrl = builder.Configuration["Turnstile:VerifyUrl"] is { Length: > 0 } verifyUrl
        ? verifyUrl : TurnstileOptions.DefaultVerifyUrl,
    AllowedHostnames = allowedTurnstileHosts,
    EnforceHostname = builder.Environment.IsProduction() || !string.IsNullOrEmpty(configuredHost)
});

builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
{
    if (origins.Length > 0)
        policy.WithOrigins(origins).WithMethods("GET", "POST").WithHeaders("Content-Type");
}));

builder.Services.AddOptions<Microsoft.AspNetCore.RateLimiting.RateLimiterOptions>()
    .Configure<LoginRateLimiting, ContactRateLimiting>((options, login, contact) =>
        options.GlobalLimiter = PartitionedRateLimiter.CreateChained(login.Limiter, contact.Limiter));
var app = builder.Build();
if (app.Environment.IsProduction() && forwardedProxy is null)
{
    app.Logger.LogWarning(
        "ForwardedProxy is disabled in Production: direct client IPs are not derived from X-Forwarded-For. " +
        "Per-visitor contact rate limiting relies on verified BFF attribution (X-Admin-Gateway + X-Contact-Client); " +
        "direct requests fall back to peer connection IP plus the aggregate limit.");
}
if (provisionRequested) { await AdminProvisioning.RunAsync(app.Services); return; }
if (seedRequested)
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<PortfolioSeeder>().SeedAsync(CancellationToken.None);
    return;
}
if (forwardedProxy is not null) app.UseForwardedHeaders(forwardedProxy);
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseRouting();
app.Use(async (context, next) =>
{
    // Exception handling clears response headers; apply this at send time as well.
    context.Response.OnStarting(() =>
    {
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        if (context.Request.Path.StartsWithSegments("/api/projects"))
            context.Response.Headers.CacheControl = "private, no-store";
        return Task.CompletedTask;
    });
    if (context.Request.Path.StartsWithSegments("/api/admin"))
    {
        context.Response.Headers.CacheControl = "private, no-store";
        context.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
    }
    await next();
});
app.UseCors();
// These policies use verified gateway/IP metadata, not User. Reject login
// abuse before bearer authentication can issue an unbounded session DB query.
app.UseRateLimiter();
app.Use(LoginRateLimiting.ValidateAsync);
app.Use(ContactRateLimiting.ValidateAsync);
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapGet("/api/public-settings", async (AdminContentService service, CancellationToken ct) => Results.Ok(await service.Settings(ct)));
if (app.Environment.IsDevelopment()) app.MapOpenApi();

app.MapGet("/health", () => Results.Ok(new { status = "healthy" }))
    .WithName("Liveness");

app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
    ResponseWriter = async (context, report) =>
    {
        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new
        {
            status = report.Status == Microsoft.Extensions.Diagnostics.HealthChecks.HealthStatus.Healthy
                ? "ready" : "unavailable"
        }, context.RequestAborted);
    }
});

app.Run();

public partial class Program;
