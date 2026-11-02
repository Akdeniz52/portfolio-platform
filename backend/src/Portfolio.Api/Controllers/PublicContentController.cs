using Microsoft.AspNetCore.Mvc;
using Portfolio.Application;

namespace Portfolio.Api.Controllers;

[ApiController]
[Route("api")]
public sealed class PublicContentController(IPortfolioReader reader) : ControllerBase
{
    [HttpGet("profile")]
    [ProducesResponseType<ProfileDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProfileDto>> Profile(CancellationToken ct, [FromQuery] string lang = "en")
    {
        var language = PublicQueryValidation.Language(lang);
        var profile = await reader.GetProfileAsync(language, ct);
        return profile is null ? Missing(language) : Ok(profile);
    }

    [HttpGet("experiences")]
    public async Task<ActionResult<IReadOnlyList<ExperienceDto>>> Experiences(CancellationToken ct, [FromQuery] string lang = "en") =>
        Ok(await reader.GetExperiencesAsync(PublicQueryValidation.Language(lang), ct));

    [HttpGet("education")]
    public async Task<ActionResult<IReadOnlyList<EducationDto>>> Education(CancellationToken ct, [FromQuery] string lang = "en") =>
        Ok(await reader.GetEducationAsync(PublicQueryValidation.Language(lang), ct));

    [HttpGet("skills")]
    public async Task<ActionResult<IReadOnlyList<SkillCategoryDto>>> Skills(CancellationToken ct, [FromQuery] string lang = "en") =>
        Ok(await reader.GetSkillsAsync(PublicQueryValidation.Language(lang), ct));

    [HttpGet("projects")]
    public async Task<ActionResult<PageResult<ProjectSummaryDto>>> Projects(CancellationToken ct,
        [FromQuery] string lang = "en", [FromQuery] int page = 1, [FromQuery] int pageSize = 12,
        [FromQuery] bool? featured = null, [FromQuery] string? category = null) =>
        Ok(await reader.GetProjectsAsync(PublicQueryValidation.Language(lang), new(page, pageSize, featured, category), ct));

    [HttpGet("projects/{slug}")]
    [ProducesResponseType<ProjectDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProjectDetailDto>> Project(string slug, CancellationToken ct, [FromQuery] string lang = "en")
    {
        var language = PublicQueryValidation.Language(lang);
        var project = await reader.GetProjectAsync(language, slug, ct);
        return project is null ? Missing(language) : Ok(project);
    }

    [HttpGet("social-links")]
    public async Task<ActionResult<IReadOnlyList<SocialLinkDto>>> SocialLinks(CancellationToken ct, [FromQuery] string lang = "en")
    {
        _ = PublicQueryValidation.Language(lang);
        return Ok(await reader.GetSocialLinksAsync(ct));
    }

    private ObjectResult Missing(ContentLanguage language) => Problem(statusCode: 404,
        title: language == ContentLanguage.Tr ? "İçerik bulunamadı." : "Content not found.");
}
