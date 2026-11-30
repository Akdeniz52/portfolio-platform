using System.Threading.RateLimiting;

namespace Portfolio.Api;

[AttributeUsage(AttributeTargets.Method)]
public sealed class ContactRateLimitedAttribute : Attribute;

// Chained per-client + aggregate rate limiter for POST /api/contact.
// Never trusts raw X-Forwarded-For; accepts X-Contact-Client only after verified X-Admin-Gateway.
public sealed class ContactRateLimiting : IDisposable
{
    public const string AttributionHeader = "X-Contact-Client";
    private static readonly object TargetKey = new();
    private sealed record Target(string Key, int? Error);
    private readonly PartitionedRateLimiter<HttpContext> clients;
    private readonly PartitionedRateLimiter<HttpContext> aggregate;
    public PartitionedRateLimiter<HttpContext> Limiter { get; }

    public ContactRateLimiting(IConfiguration configuration)
    {
        Target? Select(HttpContext context)
        {
            if (context.GetEndpoint()?.Metadata.GetMetadata<ContactRateLimitedAttribute>() is null) return null;
            if (context.Items.TryGetValue(TargetKey, out var cached)) return (Target)cached!;
            Target target;
            // Only honor client attribution when the BFF gateway key verifies cleanly.
            if (AdminGateway.Allowed(context.Request, configuration)
                && context.Request.Headers.TryGetValue(AttributionHeader, out var values))
            {
                var value = values.Count == 1 ? values[0] : null;
                var valid = value is { Length: 67 } && value.StartsWith("v1:", StringComparison.Ordinal) &&
                    value.AsSpan(3).IndexOfAnyExcept("0123456789abcdef") < 0;
                target = valid ? new("bff:" + value, null) : new("malformed", 400);
            }
            else
            {
                // Direct calls or unverified ingress never trust X-Forwarded-For or X-Contact-Client.
                var remoteIp = context.Connection.RemoteIpAddress?.ToString();
                target = new(string.IsNullOrEmpty(remoteIp) ? "direct:unknown" : "direct:" + remoteIp, null);
            }
            context.Items[TargetKey] = target;
            return target;
        }

        static RateLimitPartition<string> Window(string key, int permits) =>
            RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permits,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });

        clients = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            Select(context) is { } target ? Window(target.Key, 5) : RateLimitPartition.GetNoLimiter("other"));
        aggregate = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            Select(context) is { Error: null } ? Window("contact-total", 30) : RateLimitPartition.GetNoLimiter("other"));
        Limiter = PartitionedRateLimiter.CreateChained(clients, aggregate);
    }

    public static async Task ValidateAsync(HttpContext context, RequestDelegate next)
    {
        if (context.Items.TryGetValue(TargetKey, out var value) && value is Target { Error: { } error })
        {
            await Results.Problem(statusCode: error, title: "Invalid request").ExecuteAsync(context);
            return;
        }
        await next(context);
    }

    public void Dispose()
    {
        Limiter.Dispose();
        clients.Dispose();
        aggregate.Dispose();
    }
}
