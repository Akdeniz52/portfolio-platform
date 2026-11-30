using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Portfolio.Application;

namespace Portfolio.Api;

public sealed class TurnstileOptions
{
    public const string DefaultVerifyUrl = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
    public string? SecretKey { get; set; }
    public string VerifyUrl { get; set; } = DefaultVerifyUrl;
    public string[] AllowedHostnames { get; set; } = [];
    public bool EnforceHostname { get; set; }
}

public sealed class CloudflareTurnstileVerifier(
    IHttpClientFactory httpClientFactory,
    TurnstileOptions options,
    ILogger<CloudflareTurnstileVerifier> logger) : ITurnstileVerifier
{
    private const int MaxTokenLength = 2048;

    public async Task<TurnstileResult> VerifyAsync(string? token, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(token))
            return new(TurnstileStatus.Missing);

        var trimmed = token.Trim();
        if (trimmed.Length > MaxTokenLength || trimmed.Any(char.IsControl))
            return new(TurnstileStatus.Invalid);

        if (string.IsNullOrWhiteSpace(options.SecretKey))
        {
            logger.LogError("Turnstile verification failed closed because Turnstile:SecretKey is not configured.");
            return new(TurnstileStatus.Unavailable);
        }

        try
        {
            var client = httpClientFactory.CreateClient("turnstile");
            using var content = new FormUrlEncodedContent(
            [
                new KeyValuePair<string, string>("secret", options.SecretKey),
                new KeyValuePair<string, string>("response", trimmed)
            ]);
            using var response = await client.PostAsync(options.VerifyUrl, content, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Turnstile siteverify returned HTTP {StatusCode}.", (int)response.StatusCode);
                return new(TurnstileStatus.Unavailable);
            }

            var payload = await response.Content.ReadFromJsonAsync<SiteverifyResponse>(cancellationToken: cancellationToken);
            if (payload is null)
            {
                logger.LogWarning("Turnstile siteverify returned an empty payload.");
                return new(TurnstileStatus.Unavailable);
            }

            if (!payload.Success)
            {
                var codes = payload.ErrorCodes ?? [];
                if (codes.Contains("missing-input-secret", StringComparer.Ordinal)
                    || codes.Contains("invalid-input-secret", StringComparer.Ordinal)
                    || codes.Contains("internal-error", StringComparer.Ordinal))
                {
                    logger.LogError("Turnstile siteverify failed due to secret or service error ({ErrorCount} code(s)).", codes.Length);
                    return new(TurnstileStatus.Unavailable);
                }
                if (codes.Contains("timeout-or-duplicate", StringComparer.Ordinal))
                    return new(TurnstileStatus.ExpiredOrReused);
                if (codes.Contains("missing-input-response", StringComparer.Ordinal))
                    return new(TurnstileStatus.Missing);
                return new(TurnstileStatus.Invalid);
            }

            if (options.EnforceHostname && options.AllowedHostnames.Length > 0)
            {
                var hostname = payload.Hostname?.Trim();
                if (string.IsNullOrEmpty(hostname)
                    || !options.AllowedHostnames.Any(h => string.Equals(h, hostname, StringComparison.OrdinalIgnoreCase)))
                {
                    logger.LogWarning("Turnstile token hostname did not match allowed production origins.");
                    return new(TurnstileStatus.Invalid);
                }
            }

            return new(TurnstileStatus.Valid);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException)
        {
            logger.LogWarning("Turnstile siteverify request failed ({ErrorType}).", ex.GetType().Name);
            return new(TurnstileStatus.Unavailable);
        }
    }

    private sealed class SiteverifyResponse
    {
        [JsonPropertyName("success")]
        public bool Success { get; set; }

        [JsonPropertyName("hostname")]
        public string? Hostname { get; set; }

        [JsonPropertyName("error-codes")]
        public string[]? ErrorCodes { get; set; }
    }
}
