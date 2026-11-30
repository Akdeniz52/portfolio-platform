using System.Text.RegularExpressions;

namespace Portfolio.Api;

public static class ProductionConfiguration
{
    private static readonly Regex DummyTurnstileSecret = new(@"\A[123]x0{20,40}[A-Z]{2}\z", RegexOptions.CultureInvariant);

    public static void Validate(string[] origins, string? gateway, string? turnstileSecret)
    {
        if (gateway is not { Length: >= 64 } || string.IsNullOrWhiteSpace(gateway))
            throw new InvalidOperationException("Production requires AdminGateway__Key with at least 64 characters.");
        if (string.IsNullOrWhiteSpace(turnstileSecret)
            || turnstileSecret.Trim() != turnstileSecret
            || turnstileSecret.Length < 20
            || DummyTurnstileSecret.IsMatch(turnstileSecret)
            || turnstileSecret.Contains("REPLACE", StringComparison.OrdinalIgnoreCase)
            || turnstileSecret.Contains("YOUR-", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Production requires a real non-placeholder Turnstile__SecretKey.");
        if (origins.Length == 0 || origins.Any(origin =>
            !Uri.TryCreate(origin, UriKind.Absolute, out var uri) || uri.Scheme != "https"
            || uri.IsLoopback || uri.Host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Production requires explicit non-loopback HTTPS AllowedOrigins.");
    }
}
