using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using Portfolio.Domain;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Tests;

public sealed class PersistenceTests(DatabaseFixture database) : IClassFixture<DatabaseFixture>, IAsyncLifetime
{
    public Task InitializeAsync() => database.ResetAsync();
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task MigrationsAreRepeatableAndMatchCurrentModel()
    {
        await using var db = database.CreateContext();
        await db.Database.MigrateAsync();
        Assert.Equal(
            [
                "20261013162248_InitialPortfolio",
                "20261101183223_AddAdministratorIdentity",
                "20261126182858_AddProjectDemoVideos"
            ],
            (await db.Database.GetAppliedMigrationsAsync()).ToArray());
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
        Assert.False(db.Database.HasPendingModelChanges());
    }

    [Fact]
    public async Task SeedIsIdempotentAndPreservesOwnerEdits()
    {
        await using var db = database.CreateContext();
        var profile = await db.Profiles.SingleAsync();
        profile.TitleEn = "Owner-edited title";
        var project = await db.Projects.SingleAsync(x => x.Slug == "recomind");
        project.SummaryEn = "Owner-edited summary";
        await db.SaveChangesAsync();
        await new PortfolioSeeder(db).SeedAsync(default);
        await new PortfolioSeeder(db).SeedAsync(default);
        db.ChangeTracker.Clear();
        Assert.Equal("Owner-edited title", (await db.Profiles.SingleAsync()).TitleEn);
        Assert.Equal("Owner-edited summary", (await db.Projects.SingleAsync(x => x.Slug == "recomind")).SummaryEn);
        Assert.Equal(3, await db.Projects.CountAsync());
        Assert.Equal(17, await db.ProjectTechnologies.CountAsync());
        Assert.Equal(28, await db.Skills.CountAsync());
    }

    [Fact]
    public async Task UniqueSlugAndForeignKeyConstraintsAreEnforcedByPostgres()
    {
        await using var db = database.CreateContext();
        db.Projects.Add(new Project { Slug = "recomind", CategoryId = PortfolioSeeder.Id(90) });
        var duplicate = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.Equal(PostgresErrorCodes.UniqueViolation, Assert.IsType<PostgresException>(duplicate.InnerException).SqlState);
        db.ChangeTracker.Clear();
        db.Skills.Add(new Skill { Name = "Orphan", CategoryId = Guid.NewGuid() });
        var orphan = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.Equal(PostgresErrorCodes.ForeignKeyViolation, Assert.IsType<PostgresException>(orphan.InnerException).SqlState);
    }

    [Fact]
    public async Task GpaAndEmploymentDateConstraintsAreEnforced()
    {
        await using var db = database.CreateContext();
        (await db.Education.SingleAsync()).GPA = 4.01m;
        var invalidGpa = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.Equal(PostgresErrorCodes.CheckViolation, Assert.IsType<PostgresException>(invalidGpa.InnerException).SqlState);
        db.ChangeTracker.Clear();
        var experience = await db.Experiences.FirstAsync(x => x.EndDate != null);
        experience.IsCurrent = true;
        var invalidDate = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.Equal(PostgresErrorCodes.CheckViolation, Assert.IsType<PostgresException>(invalidDate.InnerException).SqlState);
    }

    [Fact]
    public async Task RemovingCategoryIsRestrictedAndProjectChildrenCascade()
    {
        await using var db = database.CreateContext();
        db.ProjectCategories.Remove(await db.ProjectCategories.SingleAsync(x => x.Slug == "recommendation"));
        var restricted = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.Equal(PostgresErrorCodes.ForeignKeyViolation, Assert.IsType<PostgresException>(restricted.InnerException).SqlState);
        db.ChangeTracker.Clear();
        var project = await db.Projects.SingleAsync(x => x.Slug == "recomind");
        db.ProjectImages.Add(new ProjectImage { ProjectId = project.Id, Url = "/test-only.png", AltEn = "Test fixture", AltTr = "Test verisi" });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        db.Projects.Remove(await db.Projects.SingleAsync(x => x.Id == project.Id));
        await db.SaveChangesAsync();
        Assert.False(await db.ProjectImages.AnyAsync(x => x.ProjectId == project.Id));
        Assert.False(await db.ProjectTechnologies.AnyAsync(x => x.ProjectId == project.Id));
    }

    [Fact]
    public async Task UpdatesPreserveCreationTimestampAndUseUtc()
    {
        await using var db = database.CreateContext();
        var profile = await db.Profiles.SingleAsync();
        var created = profile.CreatedAt;
        profile.TitleEn = "Edited";
        profile.CreatedAt = DateTimeOffset.UtcNow.AddYears(-1);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var reloaded = await db.Profiles.SingleAsync();
        Assert.Equal(created, reloaded.CreatedAt);
        Assert.True(reloaded.UpdatedAt >= created);
        Assert.Equal(TimeSpan.Zero, reloaded.UpdatedAt.Offset);
    }

    [Fact]
    public async Task MigrationCanRollbackAndReapplyOnDisposableDatabase()
    {
        await using var db = database.CreateContext();
        await db.GetService<IMigrator>().MigrateAsync("0");
        Assert.Empty(await db.Database.GetAppliedMigrationsAsync());
        await db.Database.MigrateAsync();
        Assert.Empty(await db.Profiles.ToListAsync()); // Migrations do not automatically seed.
        await new PortfolioSeeder(db).SeedAsync(default);
        Assert.Single(await db.Profiles.ToListAsync());
    }
}
