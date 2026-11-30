using System.ComponentModel.DataAnnotations;
using System.Net.Mail;

namespace Portfolio.Application;

public sealed record ContactRequest(
    string? Name,
    string? Email,
    string? Subject,
    string? Message,
    string? Website = null,
    string? TurnstileToken = null);
public sealed record ContactSubmission(string Name, string Email, string Subject, string Message);

public sealed class ContactService(IContactMessageStore store, ITurnstileVerifier turnstile)
{
    public async Task SubmitAsync(ContactRequest request, ContentLanguage language, CancellationToken cancellationToken)
    {
        var submission = Validate(request, language);
        var tr = language == ContentLanguage.Tr;
        if (string.IsNullOrWhiteSpace(request.TurnstileToken))
            throw new RequestValidationException(new()
            {
                ["turnstile"] = [tr
                    ? "Göndermeden önce güvenlik doğrulamasını tamamlayın."
                    : "Please complete the security verification before sending."]
            });

        var verification = await turnstile.VerifyAsync(request.TurnstileToken, cancellationToken);
        switch (verification.Status)
        {
            case TurnstileStatus.Valid:
                break;
            case TurnstileStatus.Missing:
                throw new RequestValidationException(new()
                {
                    ["turnstile"] = [tr
                        ? "Göndermeden önce güvenlik doğrulamasını tamamlayın."
                        : "Please complete the security verification before sending."]
                });
            case TurnstileStatus.ExpiredOrReused:
                throw new RequestValidationException(new()
                {
                    ["turnstile"] = [tr
                        ? "Güvenlik doğrulamasının süresi doldu veya daha önce kullanıldı. Lütfen yeniden doğrulayın."
                        : "Security verification expired or was already used. Please verify again."]
                });
            case TurnstileStatus.Invalid:
                throw new RequestValidationException(new()
                {
                    ["turnstile"] = [tr
                        ? "Güvenlik doğrulaması başarısız oldu. Lütfen tekrar deneyin."
                        : "Security verification failed. Please try again."]
                });
            case TurnstileStatus.Unavailable:
            default:
                throw new TurnstileUnavailableException();
        }

        await store.SaveAsync(submission, cancellationToken);
    }

    public static ContactSubmission Validate(ContactRequest request, ContentLanguage language)
    {
        var errors = new Dictionary<string, string[]>();
        var tr = language == ContentLanguage.Tr;
        string Field(string? input, string name, int min, int max, bool multiline = false)
        {
            var value = input?.Trim() ?? "";
            if (value.Length < min || value.Length > max || value.Any(c => char.IsControl(c) && !(multiline && c is '\n' or '\r' or '\t')))
                errors[name] = [tr ? $"Bu alan {min}–{max} karakter olmalı ve geçersiz kontrol karakteri içermemelidir." : $"This field must contain {min}–{max} characters and no invalid control characters."];
            return value;
        }
        var name = Field(request.Name, "name", 2, 100);
        var email = Field(request.Email, "email", 3, 254);
        var subject = Field(request.Subject, "subject", 3, 200);
        var message = Field(request.Message, "message", 10, 5000, true);
        if (!new EmailAddressAttribute().IsValid(email) || !MailAddress.TryCreate(email, out var address) || address.Address != email)
            errors["email"] = [tr ? "Geçerli bir e-posta adresi girin." : "Enter a valid email address."];
        if (!string.IsNullOrEmpty(request.Website))
            // Reject honeypot submissions without revealing the honeypot field name to bots.
            errors["request"] = [tr ? "Gönderim kabul edilmedi. Lütfen alanları kontrol edip tekrar deneyin." : "Your message could not be accepted. Please check the fields and try again."];
        if (errors.Count > 0) throw new RequestValidationException(errors);
        return new(name, email, subject, message);
    }
}
