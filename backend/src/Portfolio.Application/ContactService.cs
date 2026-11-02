using System.ComponentModel.DataAnnotations;
using System.Net.Mail;

namespace Portfolio.Application;

public sealed record ContactRequest(string? Name, string? Email, string? Subject, string? Message, string? Website = null);
public sealed record ContactSubmission(string Name, string Email, string Subject, string Message);

public sealed class ContactService(IContactMessageStore store)
{
    public async Task SubmitAsync(ContactRequest request, ContentLanguage language, CancellationToken cancellationToken)
    {
        var submission = Validate(request, language);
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
            errors["website"] = [tr ? "Gönderim kabul edilmedi." : "Submission was not accepted."];
        if (errors.Count > 0) throw new RequestValidationException(errors);
        return new(name, email, subject, message);
    }
}
