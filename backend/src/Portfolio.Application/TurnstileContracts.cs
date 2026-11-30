namespace Portfolio.Application;

public enum TurnstileStatus
{
    Valid,
    Missing,
    Invalid,
    ExpiredOrReused,
    Unavailable
}

public sealed record TurnstileResult(TurnstileStatus Status);

public sealed class TurnstileUnavailableException() : Exception("Turnstile verification service is unavailable.");

public interface ITurnstileVerifier
{
    Task<TurnstileResult> VerifyAsync(string? token, CancellationToken cancellationToken);
}
