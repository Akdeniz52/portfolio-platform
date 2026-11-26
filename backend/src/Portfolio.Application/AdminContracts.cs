using System.ComponentModel.DataAnnotations;
using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Portfolio.Application;

public class PublishedInput
{
    public bool IsPublished { get; set; }
    [Range(0, 100000)] public int SortOrder { get; set; }
}
public sealed class ProjectInput : PublishedInput
{
    [Required, MaxLength(150)] public string Title { get; set; } = "";
    [Required, MaxLength(120)] public string Slug { get; set; } = "";
    [Required, MaxLength(500)] public string SummaryEn { get; set; } = "";
    [Required, MaxLength(500)] public string SummaryTr { get; set; } = "";
    [Required, MaxLength(20000)] public string DescriptionEn { get; set; } = "";
    [Required, MaxLength(20000)] public string DescriptionTr { get; set; } = "";
    [MaxLength(20000)] public string? GoalEn { get; set; }
    [MaxLength(20000)] public string? GoalTr { get; set; }
    [MaxLength(20000)] public string? ArchitectureEn { get; set; }
    [MaxLength(20000)] public string? ArchitectureTr { get; set; }
    [MaxLength(20000)] public string? ChallengesEn { get; set; }
    [MaxLength(20000)] public string? ChallengesTr { get; set; }
    [MaxLength(20000)] public string? SolutionsEn { get; set; }
    [MaxLength(20000)] public string? SolutionsTr { get; set; }
    [SafePublicUrl] public string? ImageUrl { get; set; }
    [SafePublicUrl] public string? GithubUrl { get; set; }
    [SafePublicUrl] public string? DemoUrl { get; set; }
    [SafeVideoPath] public string? DemoVideoUrlEn { get; set; }
    [SafeVideoPath] public string? DemoVideoUrlTr { get; set; }
    public bool IsFeatured { get; set; }
    public Guid CategoryId { get; set; }
    [Required, MaxLength(40)] public string[] Technologies { get; set; } = [];
    [Required, MaxLength(20)] public ProjectImageInput[] Images { get; set; } = [];
}
public sealed class ProjectImageInput
{
    [Required, SafePublicUrl] public string Url { get; set; } = "";
    [Required, MaxLength(300)] public string AltEn { get; set; } = "";
    [Required, MaxLength(300)] public string AltTr { get; set; } = "";
    [Range(0, 100000)] public int SortOrder { get; set; }
}
public sealed class ExperienceInput : PublishedInput
{
    [Required, MaxLength(150)] public string Company { get; set; } = "";
    [Required, MaxLength(150)] public string PositionEn { get; set; } = "";
    [Required, MaxLength(150)] public string PositionTr { get; set; } = "";
    [Required, MaxLength(10000)] public string DescriptionEn { get; set; } = "";
    [Required, MaxLength(10000)] public string DescriptionTr { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public bool IsCurrent { get; set; }
    [Required, MaxLength(40)] public string[] Technologies { get; set; } = [];
}
public sealed class EducationInput : PublishedInput
{
    [Required, MaxLength(150)] public string Institution { get; set; } = "";
    [Required, MaxLength(150)] public string DegreeEn { get; set; } = "";
    [Required, MaxLength(150)] public string DegreeTr { get; set; } = "";
    [Required, MaxLength(150)] public string FieldOfStudyEn { get; set; } = "";
    [Required, MaxLength(150)] public string FieldOfStudyTr { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    [Required, RegularExpression("year|month|day")] public string DatePrecision { get; set; } = "year";
    [Range(0, 4)] public decimal? GPA { get; set; }
    public bool GpaVerified { get; set; }
}
public class CategoryInput : PublishedInput
{
    [Required, MaxLength(100)] public string NameEn { get; set; } = "";
    [Required, MaxLength(100)] public string NameTr { get; set; } = "";
}
public sealed class ProjectCategoryInput : CategoryInput
{
    [Required, MaxLength(120)] public string Slug { get; set; } = "";
}
public sealed class SkillInput : PublishedInput
{
    [Required, MaxLength(100)] public string Name { get; set; } = "";
    [MaxLength(100)] public string? Icon { get; set; }
    public Guid CategoryId { get; set; }
}
public sealed class ProfileInput : PublishedInput
{
    [Required, MaxLength(150)] public string FullName { get; set; } = "";
    [Required, MaxLength(150)] public string TitleEn { get; set; } = "";
    [Required, MaxLength(150)] public string TitleTr { get; set; } = "";
    [Required, MaxLength(10000)] public string BioEn { get; set; } = "";
    [Required, MaxLength(10000)] public string BioTr { get; set; } = "";
    [MaxLength(150)] public string? Location { get; set; }
    [SafePublicUrl] public string? AvatarUrl { get; set; }
    [SafePublicUrl] public string? ResumeUrl { get; set; }
    public bool AssetsReviewed { get; set; }
}
public sealed class SocialInput : PublishedInput
{
    [Required, RegularExpression("LinkedIn|GitHub")] public string Platform { get; set; } = "";
    [Required, SafePublicUrl] public string Url { get; set; } = "";
}
public sealed class SettingsInput
{
    [MaxLength(150)] public string SiteTitleEn { get; set; } = "";
    [MaxLength(150)] public string SiteTitleTr { get; set; } = "";
    [MaxLength(500)] public string SiteDescriptionEn { get; set; } = "";
    [MaxLength(500)] public string SiteDescriptionTr { get; set; } = "";
}
public sealed record AdminEntry(Guid Id, string Label, object Data, DateTimeOffset UpdatedAt);
public sealed record AdminMessage(Guid Id, string Name, string Email, string Subject, string Message, bool IsRead, DateTimeOffset CreatedAt);
public sealed record AdminWrite(JsonElement Data, DateTimeOffset? ExpectedUpdatedAt);
public sealed record MessageState(bool IsRead);

public sealed class SafePublicUrlAttribute : ValidationAttribute
{
    public override bool IsValid(object? value)
    {
        if (value is null || value is "") return true;
        if (value is not string url || url.Length > 2048 || url.Any(char.IsControl) || url.Contains('\\')) return false;
        if (url.StartsWith('/') && !url.StartsWith("//") && !url.Contains("..") && !url.Contains('?') && !url.Contains('#')) return true;
        return Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == "https" && uri.UserInfo.Length == 0;
    }
}

public sealed class SafeVideoPathAttribute : ValidationAttribute
{
    public override bool IsValid(object? value)
    {
        if (value is null || value is "") return true;
        if (value is not string url || url.Length > 2048 || url.Any(char.IsControl)
            || url.Contains('\\') || url.Contains("..", StringComparison.Ordinal))
            return false;
        return Regex.IsMatch(url, @"\A/media/projects/(?:[a-z0-9][a-z0-9._-]*/)*[a-z0-9][a-z0-9._-]*\.mp4\z",
            RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));
    }
}

public static class AdminValidation
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow };
    public static T Parse<T>(JsonElement json) where T : new()
    {
        T input;
        try { input = json.Deserialize<T>(Json) ?? throw new JsonException(); }
        catch (JsonException) { throw new RequestValidationException(new() { ["request"] = ["Invalid fields or values."] }); }
        var errors = new Dictionary<string, string[]>();
        ValidateObject(input!, "", errors);
        switch (input)
        {
            case ProjectInput p:
                if (!PublicQueryValidation.IsSlug(p.Slug)) errors["slug"] = ["Use a lowercase hyphenated slug."];
                if (p.CategoryId == Guid.Empty) errors["categoryId"] = ["Select a category."];
                break;
            case ProjectCategoryInput c when !PublicQueryValidation.IsSlug(c.Slug): errors["slug"] = ["Invalid slug."]; break;
            case SkillInput s when s.CategoryId == Guid.Empty: errors["categoryId"] = ["Select a category."]; break;
            case ExperienceInput e:
                Dates(e.StartDate, e.EndDate, errors);
                if (e.IsCurrent && e.EndDate is not null) errors["endDate"] = ["A current position cannot have an end date."];
                break;
            case EducationInput e:
                Dates(e.StartDate, e.EndDate, errors);
                if (e.GPA is not null && !e.GpaVerified) errors["gpaVerified"] = ["Confirm the GPA or clear it."];
                break;
            case SocialInput s when !PublicSocialLinks.IsAllowed(s.Platform, s.Url): errors["url"] = ["Only approved LinkedIn/GitHub profile URLs are allowed."]; break;
        }
        if (errors.Count > 0) throw new RequestValidationException(errors);
        return input;
    }
    private static void Dates(DateOnly start, DateOnly? end, Dictionary<string, string[]> errors)
    {
        if (start.Year is < 1900 or > 2200 || end?.Year is < 1900 or > 2200 || end < start) errors["startDate"] = ["Use valid dates in chronological order."];
    }
    private static void ValidateObject(object input, string prefix, Dictionary<string, string[]> errors)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(input, new ValidationContext(input), results, true);
        foreach (var result in results) foreach (var member in result.MemberNames.DefaultIfEmpty("request"))
            errors[prefix + JsonNamingPolicy.CamelCase.ConvertName(member)] = ["Required, too long, or invalid value."];
        foreach (var property in input.GetType().GetProperties())
        {
            var name = prefix + JsonNamingPolicy.CamelCase.ConvertName(property.Name);
            if (property.GetValue(input) is string value)
            {
                var trimmed = value.Trim(); property.SetValue(input, trimmed);
                if (ContainsContact(trimmed) || trimmed.Any(c => char.IsControl(c) && c is not ('\n' or '\r' or '\t')))
                    errors[name] = ["Public content must not contain private contact details or control characters."];
            }
            else if (property.GetValue(input) is string[] strings)
            {
                if (strings.Any(x => string.IsNullOrWhiteSpace(x) || x.Length > 100 || ContainsContact(x)) || strings.Distinct(StringComparer.OrdinalIgnoreCase).Count() != strings.Length)
                    errors[name] = ["Use unique non-empty tags, up to 100 characters each."];
                else property.SetValue(input, strings.Select(x => x.Trim()).ToArray());
            }
            else if (property.GetValue(input) is ProjectImageInput[] images)
                foreach (var (image, index) in images.Select((x, i) => (x, i)))
                    if (image is null) errors[name] = ["Invalid image."]; else ValidateObject(image, name + "." + index + ".", errors);
        }
    }
    public static bool ContainsContact(string value)
    {
        var decoded = Uri.UnescapeDataString(value);
        return Regex.IsMatch(decoded, @"[\w.+-]+@[\w.-]+\.[a-z]{2,}|mailto:|tel:|wa\.me/|whatsapp|\+\d[\d ().-]{7,}\d|\b0[1-9]\d{8,10}\b", RegexOptions.IgnoreCase, TimeSpan.FromMilliseconds(100));
    }
}
