namespace Portfolio.Api;

public static class ProductionConfiguration
{
    public static void Validate(string[] origins, string? gateway)
    {
        if (gateway is not { Length: >= 64 } || string.IsNullOrWhiteSpace(gateway))
            throw new InvalidOperationException("Production requires AdminGateway__Key with at least 64 characters.");
        if (origins.Length == 0 || origins.Any(origin =>
            !Uri.TryCreate(origin, UriKind.Absolute, out var uri) || uri.Scheme != "https"
            || uri.IsLoopback || uri.Host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Production requires explicit non-loopback HTTPS AllowedOrigins.");
    }
}
