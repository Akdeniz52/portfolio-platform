namespace Portfolio.Tests;

public sealed class ExperienceSeedContentTests
{
    public static IEnumerable<object[]> ApprovedDescriptions()
    {
        yield return new object[] { 10, "Worked on the installation, configuration, and operation of enterprise software services running on Windows Server and Linux environments. Investigated application logs, service health, and SQL queries to help diagnose and resolve authentication, connectivity, and data-processing issues. Gained hands-on experience with technologies such as IIS, HAProxy, and Oracle while working with application environments and service communication. Developed practical troubleshooting skills focused on service reliability and system operations.", "Windows Server ve Linux ortamlarında çalışan kurumsal yazılım servislerinin kurulumu, yapılandırılması ve işletim süreçlerinde görev aldım. Uygulama loglarını, servis durumlarını ve SQL sorgularını inceleyerek kimlik doğrulama, bağlantı ve veri işleme sorunlarının analizine ve çözümüne katkıda bulundum. IIS, HAProxy ve Oracle gibi teknolojilerle çalışarak uygulamaların çalışma ortamlarını ve servisler arası iletişimi deneyimledim. Teknik sorunların giderilmesi, servis sürekliliğinin sağlanması ve sistemlerin güvenilir çalışması üzerine pratik deneyim kazandım." };
        yield return new object[] { 11, "Contributed to web interface development and improvements using HTML, CSS, and JavaScript. Participated in frontend–backend integration activities, gaining practical experience with how application components interact. Also worked on technical tasks involving PostgreSQL database backups and batch-script automation, gaining exposure to different stages of software development and maintenance.", "HTML, CSS ve JavaScript kullanarak web arayüzlerinin geliştirilmesine ve mevcut kullanıcı arayüzlerinin iyileştirilmesine katkıda bulundum. Frontend ve backend arasındaki entegrasyon süreçlerinde görev alarak uygulama bileşenlerinin birlikte çalışmasına yönelik deneyim kazandım. Ayrıca PostgreSQL veritabanı yedekleme işlemleri ve batch script otomasyonları gibi teknik çalışmalara katılarak yazılım geliştirme ve bakım süreçlerinin farklı aşamalarını deneyimledim." };
        yield return new object[] { 12, "Contributed to software development and institutional IT support activities within Mersin University's Information Technology Department. Participated in investigating, analyzing, and resolving technical issues affecting internal systems. Gained practical experience with institutional applications, operational workflows, and technical support processes addressing real user needs.", "Mersin Üniversitesi Bilgi İşlem biriminde yazılım geliştirme ve kurumsal BT destek çalışmalarına katkıda bulundum. Kurum içi sistemlerde karşılaşılan teknik sorunların incelenmesi, analiz edilmesi ve çözülmesi süreçlerinde görev aldım. Üniversitenin bilişim altyapısında kullanılan uygulamaların işleyişini ve gerçek kullanıcı ihtiyaçlarına yönelik teknik destek süreçlerini deneyimledim." };
    }

    [Theory]
    [MemberData(nameof(ApprovedDescriptions))]
    public void InsertOnlySeedContainsExactApprovedDescriptions(int id, string english, string turkish)
    {
        // Inspect the seed source without connecting to a database or executing seeding.
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, "backend/src/Portfolio.Infrastructure/Persistence/PortfolioSeeder.cs")))
            directory = directory.Parent;
        Assert.NotNull(directory);
        var source = File.ReadAllText(Path.Combine(directory.FullName, "backend/src/Portfolio.Infrastructure/Persistence/PortfolioSeeder.cs"));
        var start = source.IndexOf($"Id = Id({id}),", StringComparison.Ordinal);
        Assert.True(start >= 0);
        var end = source.IndexOf("\n    }", start, StringComparison.Ordinal);
        var entry = source[start..end];
        Assert.Contains("DescriptionEn = \"" + english + "\"", entry);
        Assert.Contains("DescriptionTr = \"" + turkish + "\"", entry);
    }
}
