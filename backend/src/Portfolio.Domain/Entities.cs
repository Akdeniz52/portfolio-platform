namespace Portfolio.Domain;

public abstract class Entity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public abstract class PublishedEntity : Entity
{
    public bool IsPublished { get; set; }
    public int SortOrder { get; set; }
}

public sealed class Profile : PublishedEntity
{
    public string FullName { get; set; } = "";
    public string TitleEn { get; set; } = "";
    public string TitleTr { get; set; } = "";
    public string BioEn { get; set; } = "";
    public string BioTr { get; set; } = "";
    // Legacy storage only; deliberately excluded from public DTOs. Keep empty.
    // Retained to avoid a destructive schema migration; unrelated to future admin identity.
    public string Email { get; set; } = "";
    public string? Location { get; set; }
    public string? AvatarUrl { get; set; }
    public string? ResumeUrl { get; set; }
}

public sealed class Experience : PublishedEntity
{
    public string Company { get; set; } = "";
    public string PositionEn { get; set; } = "";
    public string PositionTr { get; set; } = "";
    public string DescriptionEn { get; set; } = "";
    public string DescriptionTr { get; set; } = "";
    // Month precision: the first day represents the supplied month, not a verified day.
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public bool IsCurrent { get; set; }
    public string[] Technologies { get; set; } = [];
}

public sealed class Education : PublishedEntity
{
    public string Institution { get; set; } = "";
    public string DegreeEn { get; set; } = "";
    public string DegreeTr { get; set; } = "";
    public string FieldOfStudyEn { get; set; } = "";
    public string FieldOfStudyTr { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public string DatePrecision { get; set; } = "year";
    public decimal? GPA { get; set; }
}

public sealed class SkillCategory : PublishedEntity
{
    public string NameEn { get; set; } = "";
    public string NameTr { get; set; } = "";
    public List<Skill> Skills { get; set; } = [];
}

public sealed class Skill : PublishedEntity
{
    public string Name { get; set; } = "";
    public Guid CategoryId { get; set; }
    public SkillCategory Category { get; set; } = null!;
    public string? Icon { get; set; }
}

public sealed class ProjectCategory : PublishedEntity
{
    public string Slug { get; set; } = "";
    public string NameEn { get; set; } = "";
    public string NameTr { get; set; } = "";
}

public sealed class Project : PublishedEntity
{
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string SummaryEn { get; set; } = "";
    public string SummaryTr { get; set; } = "";
    public string DescriptionEn { get; set; } = "";
    public string DescriptionTr { get; set; } = "";
    public string? GoalEn { get; set; }
    public string? GoalTr { get; set; }
    public string? ArchitectureEn { get; set; }
    public string? ArchitectureTr { get; set; }
    public string? ChallengesEn { get; set; }
    public string? ChallengesTr { get; set; }
    public string? SolutionsEn { get; set; }
    public string? SolutionsTr { get; set; }
    public string? ImageUrl { get; set; }
    public string? GithubUrl { get; set; }
    public string? DemoUrl { get; set; }
    public string? DemoVideoUrlEn { get; set; }
    public string? DemoVideoUrlTr { get; set; }
    public bool IsFeatured { get; set; }
    public Guid CategoryId { get; set; }
    public ProjectCategory Category { get; set; } = null!;
    public List<ProjectTechnology> Technologies { get; set; } = [];
    public List<ProjectImage> Images { get; set; } = [];
}

public sealed class ProjectTechnology : Entity
{
    public Guid ProjectId { get; set; }
    public Project Project { get; set; } = null!;
    public string TechnologyName { get; set; } = "";
    public int SortOrder { get; set; }
}

public sealed class ProjectImage : Entity
{
    public Guid ProjectId { get; set; }
    public Project Project { get; set; } = null!;
    public string Url { get; set; } = "";
    public string AltEn { get; set; } = "";
    public string AltTr { get; set; } = "";
    public int SortOrder { get; set; }
}

public sealed class SocialLink : PublishedEntity
{
    public string Platform { get; set; } = "";
    public string Url { get; set; } = "";
}

public sealed class ContactMessage : Entity
{
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    public string Subject { get; set; } = "";
    public string Message { get; set; } = "";
    public bool IsRead { get; set; }
}

public sealed class SiteSetting : Entity
{
    public string Key { get; set; } = "";
    public string Value { get; set; } = "";
}
