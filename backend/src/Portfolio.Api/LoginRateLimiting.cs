using System.Threading.RateLimiting;

namespace Portfolio.Api;

[AttributeUsage(AttributeTargets.Method)]
public sealed class LoginRateLimitedAttribute : Attribute;

// Singleton ownership is important: all clients share one aggregate budget.
public sealed class LoginRateLimiting : IDisposable
{
    public const string AttributionHeader = "X-Admin-Client";
    private static readonly object TargetKey = new();
    private sealed record Target(string Key, int? Error);
    private readonly PartitionedRateLimiter<HttpContext> clients;
    private readonly PartitionedRateLimiter<HttpContext> aggregate;
    public PartitionedRateLimiter<HttpContext> Limiter { get; }

    public LoginRateLimiting(IConfiguration configuration)
    {
        Target? Select(HttpContext context)
        {
            if (context.GetEndpoint()?.Metadata.GetMetadata<LoginRateLimitedAttribute>() is null) return null;
            if (context.Items.TryGetValue(TargetKey, out var cached)) return (Target)cached!;
            Target target;
            // Never parse or partition by supplied attribution until gateway verification succeeds.
            if (!AdminGateway.Allowed(context.Request, configuration)) target = new("rejected", 403);
            else if (!context.Request.Headers.TryGetValue(AttributionHeader, out var values)) target = new("unknown", null);
            else
            {
                var value = values.Count == 1 ? values[0] : null;
                var valid = value is { Length: 67 } && value.StartsWith("v1:", StringComparison.Ordinal) &&
                    value.AsSpan(3).IndexOfAnyExcept("0123456789abcdef") < 0;
                target = valid ? new("client:" + value, null) : new("malformed", 400);
            }
            context.Items[TargetKey] = target;
            return target;
        }
        static RateLimitPartition<string> Window(string key, int permits) =>
            RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
            { PermitLimit = permits, Window = TimeSpan.FromMinutes(1), QueueLimit = 0, AutoReplenishment = true });
        clients = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            Select(context) is { } target ? Window(target.Key, 15) : RateLimitPartition.GetNoLimiter("other"));
        aggregate = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            Select(context) is { Error: null } ? Window("login-total", 60) : RateLimitPartition.GetNoLimiter("other"));
        // Fixed-window leases are not refunded. A client denial must occur before total acquisition.
        Limiter = PartitionedRateLimiter.CreateChained(clients, aggregate);
    }

    // Called after UseRateLimiter, before model binding/password work. Controller gateway check stays too.
    public static async Task ValidateAsync(HttpContext context, RequestDelegate next)
    {
        if (context.Items.TryGetValue(TargetKey, out var value) && value is Target { Error: { } error })
        {
            await Results.Problem(statusCode: error, title: error == 400 ? "Invalid request" : "Forbidden").ExecuteAsync(context);
            return;
        }
        await next(context);
    }

    public void Dispose()
    {
        Limiter.Dispose(); // Chained limiter does not own the inner limiters.
        clients.Dispose();
        aggregate.Dispose();
    }
}
