using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Portfolio.Application;
using Portfolio.Domain;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Infrastructure;

public sealed class AdminNotFoundException : Exception;
public sealed class AdminConflictException : Exception;

public sealed class AdminContentService(PortfolioDbContext db)
{
    // Only properties declared on these purpose-built input DTOs can be copied. Entities are never serialized.
    private static void CopyAllowed(object source, object target, Type contract)
    {
        foreach (var field in contract.GetProperties(BindingFlags.Instance | BindingFlags.Public))
        {
            var from = source.GetType().GetProperty(field.Name);
            var to = target.GetType().GetProperty(field.Name);
            if (from is not null && to?.CanWrite == true && to.PropertyType.IsAssignableFrom(from.PropertyType))
                to.SetValue(target, from.GetValue(source));
        }
    }
    private static T Dto<T>(object entity) where T : new() { var result = new T(); CopyAllowed(entity, result!, typeof(T)); return result; }
    private static AdminEntry Entry(PublishedEntity entity)
    {
        object data = entity switch
        {
            Project project => ProjectData(project), Experience e => Dto<ExperienceInput>(e), Education e => Dto<EducationInput>(e),
            Skill s => Dto<SkillInput>(s), SkillCategory c => Dto<CategoryInput>(c), ProjectCategory c => Dto<ProjectCategoryInput>(c),
            Profile p => Dto<ProfileInput>(p), SocialLink s => Dto<SocialInput>(s), _ => throw new AdminNotFoundException()
        };
        var label = entity switch { Project p => p.Title, Experience e => e.Company, Education e => e.Institution,
            Skill s => s.Name, SkillCategory c => c.NameEn, ProjectCategory c => c.NameEn, Profile p => p.FullName, SocialLink s => s.Platform, _ => "" };
        return new(entity.Id, label, data, entity.UpdatedAt);
    }
    private static ProjectInput ProjectData(Project project)
    {
        var result = Dto<ProjectInput>(project);
        result.Technologies = project.Technologies.OrderBy(x => x.SortOrder).Select(x => x.TechnologyName).ToArray();
        result.Images = project.Images.OrderBy(x => x.SortOrder).Select(Dto<ProjectImageInput>).ToArray();
        return result;
    }
    private IQueryable<Project> Projects() => db.Projects.Include(x => x.Technologies).Include(x => x.Images).AsSplitQuery();

    public async Task<object> Dashboard(CancellationToken ct) => new {
        totalProjects = await db.Projects.CountAsync(ct), publishedProjects = await db.Projects.CountAsync(x => x.IsPublished && x.Category.IsPublished, ct),
        draftProjects = await db.Projects.CountAsync(x => !x.IsPublished, ct), totalSkills = await db.Skills.CountAsync(ct),
        totalExperiences = await db.Experiences.CountAsync(ct), totalMessages = await db.ContactMessages.CountAsync(ct), unreadMessages = await db.ContactMessages.CountAsync(x => !x.IsRead, ct)
    };
    public async Task<PageResult<AdminEntry>> List(string resource, int page, int pageSize, CancellationToken ct)
    {
        PublicQueryValidation.Projects(new(page, pageSize), ContentLanguage.En);
        return resource switch {
            "projects" => await List(Projects(), page, pageSize, ct), "experiences" => await List(db.Experiences, page, pageSize, ct),
            "education" => await List(db.Education, page, pageSize, ct), "skills" => await List(db.Skills, page, pageSize, ct),
            "skill-categories" => await List(db.SkillCategories, page, pageSize, ct), "project-categories" => await List(db.ProjectCategories, page, pageSize, ct),
            "social-links" => await List(db.SocialLinks, page, pageSize, ct), _ => throw new AdminNotFoundException()
        };
    }
    private static async Task<PageResult<AdminEntry>> List<T>(IQueryable<T> query, int page, int pageSize, CancellationToken ct) where T : PublishedEntity
    {
        var count = await query.CountAsync(ct);
        var items = await query.AsNoTracking().OrderBy(x => x.SortOrder).ThenBy(x => x.Id).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new(items.Select(x => Entry(x)).ToList(), page, pageSize, count);
    }
    private async Task<PublishedEntity?> Find(string resource, Guid id, CancellationToken ct) => resource switch {
        "projects" => await Projects().SingleOrDefaultAsync(x => x.Id == id, ct), "experiences" => await db.Experiences.FindAsync([id], ct),
        "education" => await db.Education.FindAsync([id], ct), "skills" => await db.Skills.FindAsync([id], ct),
        "skill-categories" => await db.SkillCategories.FindAsync([id], ct), "project-categories" => await db.ProjectCategories.FindAsync([id], ct),
        "profile" => await db.Profiles.SingleOrDefaultAsync(ct), "social-links" => await db.SocialLinks.FindAsync([id], ct), _ => null
    };
    public async Task<AdminEntry> Get(string resource, Guid id, CancellationToken ct) => Entry(await Find(resource, id, ct) ?? throw new AdminNotFoundException());

    public async Task<AdminEntry> Save(string resource, Guid? id, AdminWrite request, CancellationToken ct)
    {
        object input = resource switch {
            "projects" => AdminValidation.Parse<ProjectInput>(request.Data), "experiences" => AdminValidation.Parse<ExperienceInput>(request.Data),
            "education" => AdminValidation.Parse<EducationInput>(request.Data), "skills" => AdminValidation.Parse<SkillInput>(request.Data),
            "skill-categories" => AdminValidation.Parse<CategoryInput>(request.Data), "project-categories" => AdminValidation.Parse<ProjectCategoryInput>(request.Data),
            "profile" => AdminValidation.Parse<ProfileInput>(request.Data), "social-links" => AdminValidation.Parse<SocialInput>(request.Data), _ => throw new AdminNotFoundException()
        };
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        PublishedEntity entity;
        if (id is not null)
        {
            entity = await Find(resource, id.Value, ct) ?? throw new AdminNotFoundException();
            if (request.ExpectedUpdatedAt is null || request.ExpectedUpdatedAt != entity.UpdatedAt) throw new AdminConflictException();
        }
        else entity = resource switch { "projects" => new Project(), "experiences" => new Experience(), "education" => new Education(),
            "skills" => new Skill(), "skill-categories" => new SkillCategory(), "project-categories" => new ProjectCategory(), "social-links" => new SocialLink(), _ => throw new AdminNotFoundException() };
        if (input is ProfileInput profile && entity is Profile previous &&
            (profile.ResumeUrl != previous.ResumeUrl || profile.AvatarUrl != previous.AvatarUrl) &&
            (!profile.AssetsReviewed && (!string.IsNullOrEmpty(profile.ResumeUrl) || !string.IsNullOrEmpty(profile.AvatarUrl))))
            throw new RequestValidationException(new() { ["assetsReviewed"] = ["Review the actual supplied file for private contact information before publication."] });
        if (input is ProjectInput p && !await db.ProjectCategories.AnyAsync(x => x.Id == p.CategoryId, ct)
            || input is SkillInput s && !await db.SkillCategories.AnyAsync(x => x.Id == s.CategoryId, ct))
            throw new RequestValidationException(new() { ["categoryId"] = ["Category does not exist."] });
        CopyAllowed(input, entity, input.GetType());
        if (id is null) db.Add(entity);
        if (entity is Project project && input is ProjectInput projectInput)
        {
            db.RemoveRange(project.Technologies); db.RemoveRange(project.Images);
            project.Technologies.Clear(); project.Images.Clear();
            // Delete old unique child positions before replacements, within the same transaction.
            await db.SaveChangesAsync(ct);
            project.Technologies = projectInput.Technologies.Select((name, index) => new ProjectTechnology { ProjectId = project.Id, TechnologyName = name, SortOrder = index }).ToList();
            project.Images = projectInput.Images.Select(image => new ProjectImage { ProjectId = project.Id, Url = image.Url, AltEn = image.AltEn, AltTr = image.AltTr, SortOrder = image.SortOrder }).ToList();
            db.AddRange(project.Technologies); db.AddRange(project.Images);
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Entry(entity);
    }
    public async Task Delete(string resource, Guid id, DateTimeOffset expected, CancellationToken ct)
    {
        if (resource == "profile") throw new AdminNotFoundException();
        var entity = await Find(resource, id, ct) ?? throw new AdminNotFoundException();
        if (entity.UpdatedAt != expected) throw new AdminConflictException();
        db.Remove(entity); await db.SaveChangesAsync(ct);
    }
    public async Task<PageResult<AdminMessage>> Messages(int page, int pageSize, bool? isRead, CancellationToken ct)
    {
        PublicQueryValidation.Projects(new(page, pageSize), ContentLanguage.En);
        var query = db.ContactMessages.AsNoTracking().Where(x => isRead == null || x.IsRead == isRead);
        return new(await query.OrderByDescending(x => x.CreatedAt).ThenBy(x => x.Id).Skip((page - 1) * pageSize).Take(pageSize)
            .Select(x => new AdminMessage(x.Id, x.Name, x.Email, x.Subject, x.Message, x.IsRead, x.CreatedAt)).ToListAsync(ct), page, pageSize, await query.CountAsync(ct));
    }
    public async Task<AdminMessage> Message(Guid id, CancellationToken ct) =>
        await db.ContactMessages.AsNoTracking().Where(x => x.Id == id).Select(x => new AdminMessage(x.Id, x.Name, x.Email, x.Subject, x.Message, x.IsRead, x.CreatedAt)).SingleOrDefaultAsync(ct)
        ?? throw new AdminNotFoundException();
    public async Task MarkMessage(Guid id, bool isRead, CancellationToken ct)
    {
        var item = await db.ContactMessages.FindAsync([id], ct) ?? throw new AdminNotFoundException();
        item.IsRead = isRead; await db.SaveChangesAsync(ct);
    }
    public async Task DeleteMessage(Guid id, CancellationToken ct)
    {
        var item = await db.ContactMessages.FindAsync([id], ct) ?? throw new AdminNotFoundException();
        db.ContactMessages.Remove(item); await db.SaveChangesAsync(ct);
    }
    private static readonly string[] SettingKeys = ["SiteTitleEn", "SiteTitleTr", "SiteDescriptionEn", "SiteDescriptionTr"];
    public async Task<SettingsInput> Settings(CancellationToken ct)
    {
        var settings = await db.SiteSettings.AsNoTracking().Where(x => SettingKeys.Contains(x.Key)).ToDictionaryAsync(x => x.Key, x => x.Value, ct);
        var result = new SettingsInput();
        foreach (var key in SettingKeys) typeof(SettingsInput).GetProperty(key)!.SetValue(result, settings.GetValueOrDefault(key, ""));
        return result;
    }
    public async Task SaveSettings(System.Text.Json.JsonElement json, CancellationToken ct)
    {
        var input = AdminValidation.Parse<SettingsInput>(json);
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        foreach (var key in SettingKeys)
        {
            var setting = await db.SiteSettings.SingleOrDefaultAsync(x => x.Key == key, ct);
            if (setting is null) { setting = new SiteSetting { Key = key }; db.SiteSettings.Add(setting); }
            setting.Value = (string?)typeof(SettingsInput).GetProperty(key)!.GetValue(input) ?? "";
        }
        await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct);
    }
}
