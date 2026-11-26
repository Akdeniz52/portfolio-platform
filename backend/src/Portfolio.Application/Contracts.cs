namespace Portfolio.Application;

public enum ContentLanguage { En, Tr }

public sealed record ProfileDto(Guid Id, string FullName, string Title, string Bio,
    string? Location, string? AvatarUrl, string? ResumeUrl);
public sealed record ExperienceDto(Guid Id, string Company, string Position, string Description,
    DateOnly StartDate, DateOnly? EndDate, bool IsCurrent, string DatePrecision, string[] Technologies);
public sealed record EducationDto(Guid Id, string Institution, string Degree, string FieldOfStudy,
    DateOnly StartDate, DateOnly? EndDate, string DatePrecision, decimal? GPA);
public sealed record SkillDto(Guid Id, string Name, string? Icon);
public sealed record SkillCategoryDto(Guid Id, string Name, IReadOnlyList<SkillDto> Skills);
public sealed record ProjectCategoryDto(string Slug, string Name);
public sealed record ProjectImageDto(string Url, string Alt);
public sealed record ProjectSummaryDto(Guid Id, string Slug, string Title, string Summary,
    string? ImageUrl, string? GithubUrl, string? DemoUrl, bool IsFeatured,
    ProjectCategoryDto Category, IReadOnlyList<string> Technologies);
public sealed record ProjectDetailDto(ProjectSummaryDto Overview, string Description,
    string? Goal, string? Architecture, string? Challenges, string? Solutions,
    IReadOnlyList<ProjectImageDto> Images, string? DemoVideoUrl = null);
public sealed record SocialLinkDto(Guid Id, string Platform, string Url);
public sealed record PageResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount);
public sealed record ProjectQuery(int Page = 1, int PageSize = 12, bool? Featured = null, string? Category = null);

public interface IPortfolioReader
{
    Task<ProfileDto?> GetProfileAsync(ContentLanguage language, CancellationToken cancellationToken);
    Task<IReadOnlyList<ExperienceDto>> GetExperiencesAsync(ContentLanguage language, CancellationToken cancellationToken);
    Task<IReadOnlyList<EducationDto>> GetEducationAsync(ContentLanguage language, CancellationToken cancellationToken);
    Task<IReadOnlyList<SkillCategoryDto>> GetSkillsAsync(ContentLanguage language, CancellationToken cancellationToken);
    Task<PageResult<ProjectSummaryDto>> GetProjectsAsync(ContentLanguage language, ProjectQuery query, CancellationToken cancellationToken);
    Task<ProjectDetailDto?> GetProjectAsync(ContentLanguage language, string slug, CancellationToken cancellationToken);
    Task<IReadOnlyList<SocialLinkDto>> GetSocialLinksAsync(CancellationToken cancellationToken);
}

public interface IContactMessageStore
{
    Task SaveAsync(ContactSubmission submission, CancellationToken cancellationToken);
}

public sealed class RequestValidationException(Dictionary<string, string[]> errors) : Exception("Request validation failed.")
{
    public Dictionary<string, string[]> Errors { get; } = errors;
}

public static class PublicQueryValidation
{
    public static ContentLanguage Language(string? value) => value switch
    {
        null or "en" => ContentLanguage.En,
        "tr" => ContentLanguage.Tr,
        _ => throw new RequestValidationException(new() { ["lang"] = ["Supported languages: en, tr."] })
    };

    public static void Projects(ProjectQuery query, ContentLanguage language)
    {
        var errors = new Dictionary<string, string[]>();
        if (query.Page is < 1 or > 10000) errors["page"] = [language == ContentLanguage.Tr ? "Sayfa 1–10000 arasında olmalıdır." : "Page must be between 1 and 10000."];
        if (query.PageSize is < 1 or > 50) errors["pageSize"] = [language == ContentLanguage.Tr ? "Sayfa boyutu 1–50 arasında olmalıdır." : "Page size must be between 1 and 50."];
        if (query.Category is not null && !IsSlug(query.Category)) errors["category"] = [language == ContentLanguage.Tr ? "Geçersiz kategori." : "Invalid category slug."];
        if (errors.Count > 0) throw new RequestValidationException(errors);
    }

    public static bool IsSlug(string value) => value.Length is > 0 and <= 120
        && System.Text.RegularExpressions.Regex.IsMatch(value, "^[a-z0-9]+(-[a-z0-9]+)*$",
            System.Text.RegularExpressions.RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));
}
