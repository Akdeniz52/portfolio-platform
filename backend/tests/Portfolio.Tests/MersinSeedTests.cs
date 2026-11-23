using Microsoft.EntityFrameworkCore;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Tests;

public sealed class MersinSeedTests
{
    [Fact]
    public void ConfirmedEducationYearPreservesIdentityAndDatePrecision()
    {
        var entry = PortfolioSeeder.CreateMersinEducation();
        Assert.Equal(Guid.Parse("00000000-0000-0000-0000-000000000020"), entry.Id);
        Assert.Equal("Mersin University", entry.Institution);
        Assert.Equal("Computer Engineering", entry.FieldOfStudyEn);
        Assert.Equal("Bilgisayar Mühendisliği", entry.FieldOfStudyTr);
        Assert.Equal(new DateOnly(2021, 1, 1), entry.StartDate);
        Assert.Equal(new DateOnly(2026, 1, 1), entry.EndDate);
        Assert.Equal("year", entry.DatePrecision);
        Assert.Equal("Undergraduate studies", entry.DegreeEn);
        Assert.Equal("Lisans eğitimi", entry.DegreeTr);
        Assert.Equal(3.54m, entry.GPA);
        Assert.True(entry.IsPublished);
    }

    [Fact]
    public void ConfirmedContentKeepsStableIdentityAndMonthDates()
    {
        var entry = PortfolioSeeder.CreateMersinExperience();
        Assert.Equal(Guid.Parse("00000000-0000-0000-0000-000000000012"), entry.Id);
        Assert.Equal("Mersin University — Information Technology Department", entry.Company);
        Assert.Equal(new DateOnly(2025, 11, 1), entry.StartDate);
        Assert.Equal(new DateOnly(2026, 6, 1), entry.EndDate);
        Assert.False(entry.IsCurrent);
        Assert.True(entry.IsPublished);
        Assert.Equal(1, entry.SortOrder);
        Assert.Equal("Software Developer", entry.PositionEn);
        Assert.Equal("Yazılım Geliştirici", entry.PositionTr);
        Assert.NotSame(entry, PortfolioSeeder.CreateMersinExperience());
        Assert.Equal(entry.Id, PortfolioSeeder.CreateMersinExperience().Id);
    }

    [Fact]
    public void UsesOwnerApprovedDescriptionsWithoutObsoleteDateNotes()
    {
        var entry = PortfolioSeeder.CreateMersinExperience();
        Assert.Equal("Contributed to software development and institutional IT support activities within Mersin University's Information Technology Department. Participated in investigating, analyzing, and resolving technical issues affecting internal systems. Gained practical experience with institutional applications, operational workflows, and technical support processes addressing real user needs.", entry.DescriptionEn);
        Assert.Equal("Mersin Üniversitesi Bilgi İşlem biriminde yazılım geliştirme ve kurumsal BT destek çalışmalarına katkıda bulundum. Kurum içi sistemlerde karşılaşılan teknik sorunların incelenmesi, analiz edilmesi ve çözülmesi süreçlerinde görev aldım. Üniversitenin bilişim altyapısında kullanılan uygulamaların işleyişini ve gerçek kullanıcı ihtiyaçlarına yönelik teknik destek süreçlerini deneyimledim.", entry.DescriptionTr);
    }

    [Fact]
    public void ContentChangeRequiresNoModelMigration()
    {
        // Metadata comparison only; no connection, schema operation or migration.
        using var db = new PortfolioDbContext(new DbContextOptionsBuilder<PortfolioDbContext>()
            .UseNpgsql("Host=127.0.0.1;Port=1;Database=unreachable_metadata_only;Username=metadata_only").Options);
        Assert.False(db.Database.HasPendingModelChanges());
    }
}
