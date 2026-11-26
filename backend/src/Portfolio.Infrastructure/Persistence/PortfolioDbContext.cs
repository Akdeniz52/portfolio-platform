using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Portfolio.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Portfolio.Infrastructure.Authentication;

namespace Portfolio.Infrastructure.Persistence;

public sealed class PortfolioDbContext(DbContextOptions<PortfolioDbContext> options) : IdentityDbContext<IdentityUser>(options)
{
    public DbSet<AdminSession> AdminSessions => Set<AdminSession>();
    public DbSet<Profile> Profiles => Set<Profile>();
    public DbSet<Experience> Experiences => Set<Experience>();
    public DbSet<Education> Education => Set<Education>();
    public DbSet<SkillCategory> SkillCategories => Set<SkillCategory>();
    public DbSet<Skill> Skills => Set<Skill>();
    public DbSet<ProjectCategory> ProjectCategories => Set<ProjectCategory>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<ProjectTechnology> ProjectTechnologies => Set<ProjectTechnology>();
    public DbSet<ProjectImage> ProjectImages => Set<ProjectImage>();
    public DbSet<SocialLink> SocialLinks => Set<SocialLink>();
    public DbSet<ContactMessage> ContactMessages => Set<ContactMessage>();
    public DbSet<SiteSetting> SiteSettings => Set<SiteSetting>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);
        var session = model.Entity<AdminSession>();
        session.HasKey(x => x.TokenHash);
        session.Property(x => x.TokenHash).HasMaxLength(64);
        session.Property(x => x.SecurityStamp).HasMaxLength(256);
        session.HasIndex(x => x.ExpiresAt);
        session.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        var profile = Content<Profile>(model, "Profiles");
        profile.ToTable(t => t.HasCheckConstraint("CK_Profiles_Singleton", "\"Id\" = '00000000-0000-0000-0000-000000000001'::uuid"));
        Text(profile, 150, nameof(Profile.FullName), nameof(Profile.TitleEn), nameof(Profile.TitleTr));
        Text(profile, 10000, nameof(Profile.BioEn), nameof(Profile.BioTr));
        Text(profile, 254, nameof(Profile.Email));
        Text(profile, 150, nameof(Profile.Location));
        Text(profile, 2048, nameof(Profile.AvatarUrl), nameof(Profile.ResumeUrl));

        var experience = Content<Experience>(model, "Experiences");
        Text(experience, 150, nameof(Experience.Company), nameof(Experience.PositionEn), nameof(Experience.PositionTr));
        Text(experience, 10000, nameof(Experience.DescriptionEn), nameof(Experience.DescriptionTr));
        experience.ToTable(t =>
        {
            t.HasCheckConstraint("CK_Experiences_Dates", "\"EndDate\" IS NULL OR \"EndDate\" >= \"StartDate\"");
            t.HasCheckConstraint("CK_Experiences_Current", "NOT \"IsCurrent\" OR \"EndDate\" IS NULL");
        });

        var education = Content<Education>(model, "Education");
        Text(education, 150, nameof(Domain.Education.Institution), nameof(Domain.Education.DegreeEn), nameof(Domain.Education.DegreeTr), nameof(Domain.Education.FieldOfStudyEn), nameof(Domain.Education.FieldOfStudyTr));
        Text(education, 5, nameof(Domain.Education.DatePrecision));
        education.Property(x => x.GPA).HasPrecision(3, 2);
        education.ToTable(t =>
        {
            t.HasCheckConstraint("CK_Education_GPA", "\"GPA\" IS NULL OR (\"GPA\" >= 0 AND \"GPA\" <= 4)");
            t.HasCheckConstraint("CK_Education_Dates", "\"EndDate\" IS NULL OR \"EndDate\" >= \"StartDate\"");
            t.HasCheckConstraint("CK_Education_DatePrecision", "\"DatePrecision\" IN ('year', 'month', 'day')");
        });

        var skillCategory = Content<SkillCategory>(model, "SkillCategories");
        Text(skillCategory, 100, nameof(SkillCategory.NameEn), nameof(SkillCategory.NameTr));
        skillCategory.HasIndex(x => x.NameEn).IsUnique();
        var skill = Content<Skill>(model, "Skills");
        Text(skill, 100, nameof(Skill.Name), nameof(Skill.Icon));
        skill.HasIndex(x => new { x.CategoryId, x.Name }).IsUnique();
        skill.HasOne(x => x.Category).WithMany(x => x.Skills).HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);

        var category = Content<ProjectCategory>(model, "ProjectCategories");
        Text(category, 100, nameof(ProjectCategory.NameEn), nameof(ProjectCategory.NameTr));
        Text(category, 120, nameof(ProjectCategory.Slug));
        category.HasIndex(x => x.Slug).IsUnique();
        category.ToTable(t => t.HasCheckConstraint("CK_ProjectCategories_Slug", "\"Slug\" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'"));

        var project = Content<Project>(model, "Projects");
        Text(project, 120, nameof(Project.Slug));
        Text(project, 150, nameof(Project.Title));
        Text(project, 500, nameof(Project.SummaryEn), nameof(Project.SummaryTr));
        Text(project, 20000, nameof(Project.DescriptionEn), nameof(Project.DescriptionTr), nameof(Project.GoalEn), nameof(Project.GoalTr), nameof(Project.ArchitectureEn), nameof(Project.ArchitectureTr), nameof(Project.ChallengesEn), nameof(Project.ChallengesTr), nameof(Project.SolutionsEn), nameof(Project.SolutionsTr));
        Text(project, 2048, nameof(Project.ImageUrl), nameof(Project.GithubUrl), nameof(Project.DemoUrl), nameof(Project.DemoVideoUrlEn), nameof(Project.DemoVideoUrlTr));
        project.HasIndex(x => x.Slug).IsUnique();
        project.HasIndex(x => new { x.IsPublished, x.IsFeatured, x.SortOrder });
        project.HasOne(x => x.Category).WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
        project.ToTable(t => t.HasCheckConstraint("CK_Projects_Slug", "\"Slug\" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'"));

        var technology = Root<ProjectTechnology>(model, "ProjectTechnologies");
        Text(technology, 100, nameof(ProjectTechnology.TechnologyName));
        technology.HasIndex(x => new { x.ProjectId, x.TechnologyName }).IsUnique();
        technology.HasOne(x => x.Project).WithMany(x => x.Technologies).HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.Cascade);
        var image = Root<ProjectImage>(model, "ProjectImages");
        Text(image, 2048, nameof(ProjectImage.Url));
        Text(image, 300, nameof(ProjectImage.AltEn), nameof(ProjectImage.AltTr));
        image.HasIndex(x => new { x.ProjectId, x.SortOrder });
        image.HasOne(x => x.Project).WithMany(x => x.Images).HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.Cascade);

        var social = Content<SocialLink>(model, "SocialLinks");
        Text(social, 50, nameof(SocialLink.Platform));
        Text(social, 2048, nameof(SocialLink.Url));
        social.HasIndex(x => x.Platform).IsUnique();
        var contact = Root<ContactMessage>(model, "ContactMessages");
        Text(contact, 100, nameof(ContactMessage.Name));
        Text(contact, 254, nameof(ContactMessage.Email));
        Text(contact, 200, nameof(ContactMessage.Subject));
        Text(contact, 5000, nameof(ContactMessage.Message));
        contact.HasIndex(x => new { x.IsRead, x.CreatedAt });
        contact.ToTable(t => t.HasCheckConstraint("CK_ContactMessages_NonBlank", "length(btrim(\"Name\")) >= 2 AND length(btrim(\"Subject\")) >= 3 AND length(btrim(\"Message\")) >= 10"));
        var setting = Root<SiteSetting>(model, "SiteSettings");
        Text(setting, 100, nameof(SiteSetting.Key));
        Text(setting, 10000, nameof(SiteSetting.Value));
        setting.HasIndex(x => x.Key).IsUnique();
    }

    private static EntityTypeBuilder<T> Root<T>(ModelBuilder model, string table) where T : Entity
    {
        var entity = model.Entity<T>();
        entity.HasBaseType((Type?)null);
        entity.ToTable(table);
        entity.HasKey(x => x.Id);
        entity.Property(x => x.Id).ValueGeneratedNever();
        entity.Property(x => x.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP");
        entity.Property(x => x.UpdatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP").IsConcurrencyToken();
        return entity;
    }

    private static EntityTypeBuilder<T> Content<T>(ModelBuilder model, string table) where T : PublishedEntity
    {
        var entity = Root<T>(model, table);
        entity.HasIndex(x => new { x.IsPublished, x.SortOrder });
        return entity;
    }

    private static void Text<T>(EntityTypeBuilder<T> entity, int max, params string[] names) where T : class
    {
        foreach (var name in names) entity.Property<string>(name).HasMaxLength(max);
    }

    private void StampChanges()
    {
        var current = DateTimeOffset.UtcNow;
        // PostgreSQL stores microseconds; return the exact stored concurrency version to clients.
        var now = new DateTimeOffset(current.Ticks - current.Ticks % 10, TimeSpan.Zero);
        foreach (var entry in ChangeTracker.Entries<Entity>())
        {
            if (entry.State == EntityState.Added) entry.Entity.CreatedAt = entry.Entity.UpdatedAt = now;
            if (entry.State == EntityState.Modified)
            {
                entry.Property(x => x.CreatedAt).IsModified = false;
                entry.Entity.UpdatedAt = now;
            }
        }
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess) { StampChanges(); return base.SaveChanges(acceptAllChangesOnSuccess); }
    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    { StampChanges(); return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken); }
}
