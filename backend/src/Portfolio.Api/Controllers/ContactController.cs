using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Portfolio.Application;

namespace Portfolio.Api.Controllers;

[ApiController]
[Route("api/contact")]
public sealed class ContactController(ContactService service) : ControllerBase
{
    [HttpPost]
    [EnableRateLimiting("contact")]
    [RequestSizeLimit(32768)]
    [ProducesResponseType<ContactReceipt>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<ContactReceipt>> Submit([FromBody] ContactRequest request,
        CancellationToken ct, [FromQuery] string lang = "en")
    {
        var language = PublicQueryValidation.Language(lang);
        await service.SubmitAsync(request, language, ct);
        // No Location header: messages deliberately have no public GET endpoint.
        return StatusCode(StatusCodes.Status201Created, new ContactReceipt(language == ContentLanguage.Tr
            ? "Mesajınız kaydedildi." : "Your message has been saved."));
    }
}

public sealed record ContactReceipt(string Message);
