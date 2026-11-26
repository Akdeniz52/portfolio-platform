using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Portfolio.Application;
using Portfolio.Domain;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Infrastructure;

public sealed class PortfolioReader(PortfolioDbContext db) : IPortfolioReader
{
    // Reuse immutable mappers only; never cache entities or request-scoped DbContexts.
    private static readonly Lazy<Func<Project, ProjectSummaryDto>> EnglishSummary = new(() => Summary(ContentLanguage.En).Compile());
    private static readonly Lazy<Func<Project, ProjectSummaryDto>> TurkishSummary = new(() => Summary(ContentLanguage.Tr).Compile());
    public Task<ProfileDto?> GetProfileAsync(ContentLanguage language, CancellationToken ct) =>
        db.Profiles.AsNoTracking().Where(x => x.IsPublished).Select(x => new ProfileDto(x.Id, x.FullName,
            language == ContentLanguage.Tr ? x.TitleTr : x.TitleEn, language == ContentLanguage.Tr ? x.BioTr : x.BioEn,
            x.Location, x.AvatarUrl, x.ResumeUrl)).SingleOrDefaultAsync(ct);

    public async Task<IReadOnlyList<ExperienceDto>> GetExperiencesAsync(ContentLanguage language, CancellationToken ct) =>
        await db.Experiences.AsNoTracking().Where(x => x.IsPublished).OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => new ExperienceDto(x.Id, x.Company, language == ContentLanguage.Tr ? x.PositionTr : x.PositionEn,
                language == ContentLanguage.Tr ? x.DescriptionTr : x.DescriptionEn, x.StartDate, x.EndDate, x.IsCurrent, "month", x.Technologies)).ToListAsync(ct);

    public async Task<IReadOnlyList<EducationDto>> GetEducationAsync(ContentLanguage language, CancellationToken ct) =>
        await db.Education.AsNoTracking().Where(x => x.IsPublished).OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => new EducationDto(x.Id, x.Institution, language == ContentLanguage.Tr ? x.DegreeTr : x.DegreeEn,
                language == ContentLanguage.Tr ? x.FieldOfStudyTr : x.FieldOfStudyEn, x.StartDate, x.EndDate, x.DatePrecision, x.GPA)).ToListAsync(ct);

    public async Task<IReadOnlyList<SkillCategoryDto>> GetSkillsAsync(ContentLanguage language, CancellationToken ct) =>
        await db.SkillCategories.AsNoTracking().Where(x => x.IsPublished && x.Skills.Any(s => s.IsPublished))
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => new SkillCategoryDto(x.Id, language == ContentLanguage.Tr ? x.NameTr : x.NameEn,
                x.Skills.Where(s => s.IsPublished).OrderBy(s => s.SortOrder).ThenBy(s => s.Id)
                    .Select(s => new SkillDto(s.Id, s.Name, s.Icon)).ToList())).ToListAsync(ct);

    public async Task<PageResult<ProjectSummaryDto>> GetProjectsAsync(ContentLanguage language, ProjectQuery query, CancellationToken ct)
    {
        PublicQueryValidation.Projects(query, language);
        var projects = VisibleProjects();
        if (query.Featured is not null) projects = projects.Where(x => x.IsFeatured == query.Featured);
        if (query.Category is not null) projects = projects.Where(x => x.Category.Slug == query.Category);
        var count = await projects.CountAsync(ct);
        var items = await projects.OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).Select(Summary(language)).ToListAsync(ct);
        return new(items, query.Page, query.PageSize, count);
    }

    public async Task<ProjectDetailDto?> GetProjectAsync(ContentLanguage language, string slug, CancellationToken ct)
    {
        if (!PublicQueryValidation.IsSlug(slug)) return null;
        var project = await VisibleProjects().Include(x => x.Category).Include(x => x.Technologies).Include(x => x.Images)
            .AsSplitQuery().SingleOrDefaultAsync(x => x.Slug == slug, ct);
        if (project is null) return null;
        var tr = language == ContentLanguage.Tr;
        static string? NonEmpty(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;
        var demoVideoUrl = tr
            ? NonEmpty(project.DemoVideoUrlTr) ?? NonEmpty(project.DemoVideoUrlEn)
            : NonEmpty(project.DemoVideoUrlEn) ?? NonEmpty(project.DemoVideoUrlTr);
        return new((tr ? TurkishSummary : EnglishSummary).Value(project), tr ? project.DescriptionTr : project.DescriptionEn,
            tr ? project.GoalTr : project.GoalEn, tr ? project.ArchitectureTr : project.ArchitectureEn,
            tr ? project.ChallengesTr : project.ChallengesEn, tr ? project.SolutionsTr : project.SolutionsEn,
            project.Images.OrderBy(x => x.SortOrder).ThenBy(x => x.Id).Select(x => new ProjectImageDto(x.Url, tr ? x.AltTr : x.AltEn)).ToList(),
            demoVideoUrl);
    }

    public async Task<IReadOnlyList<SocialLinkDto>> GetSocialLinksAsync(CancellationToken ct)
    {
        var links = await db.SocialLinks.AsNoTracking().Where(x => x.IsPublished)
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .Select(x => new SocialLinkDto(x.Id, x.Platform, x.Url)).ToListAsync(ct);
        // Public channels are deliberately limited. No mail, phone or arbitrary contact URLs.
        return links.Where(x => PublicSocialLinks.IsAllowed(x.Platform, x.Url)).ToList();
    }

    private IQueryable<Project> VisibleProjects() => db.Projects.AsNoTracking().Where(x => x.IsPublished && x.Category.IsPublished);

    private static Expression<Func<Project, ProjectSummaryDto>> Summary(ContentLanguage language) => x => new(
        x.Id, x.Slug, x.Title, language == ContentLanguage.Tr ? x.SummaryTr : x.SummaryEn,
        x.ImageUrl, x.GithubUrl, x.DemoUrl, x.IsFeatured,
        new ProjectCategoryDto(x.Category.Slug, language == ContentLanguage.Tr ? x.Category.NameTr : x.Category.NameEn),
        x.Technologies.OrderBy(t => t.SortOrder).ThenBy(t => t.Id).Select(t => t.TechnologyName).ToList());
}
