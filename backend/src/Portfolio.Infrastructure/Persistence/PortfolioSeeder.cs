using Microsoft.EntityFrameworkCore;
using Portfolio.Domain;

namespace Portfolio.Infrastructure.Persistence;

/// <summary>Explicit, insert-only initial content sourced from the owner's specification.</summary>
public sealed class PortfolioSeeder(PortfolioDbContext db)
{
    public static Guid Id(int value) => Guid.Parse($"00000000-0000-0000-0000-{value:D12}");

    public static Experience CreateMersinExperience() => new()
    {
        Id = Id(12), Company = "Mersin University — Information Technology Department", PositionEn = "Software Developer", PositionTr = "Yazılım Geliştirici",
        StartDate = new(2025, 11, 1), EndDate = new(2026, 6, 1), IsCurrent = false, SortOrder = 1, IsPublished = true,
        DescriptionEn = "Contributed to software development and institutional IT support activities within Mersin University's Information Technology Department. Participated in investigating, analyzing, and resolving technical issues affecting internal systems. Gained practical experience with institutional applications, operational workflows, and technical support processes addressing real user needs.",
        DescriptionTr = "Mersin Üniversitesi Bilgi İşlem biriminde yazılım geliştirme ve kurumsal BT destek çalışmalarına katkıda bulundum. Kurum içi sistemlerde karşılaşılan teknik sorunların incelenmesi, analiz edilmesi ve çözülmesi süreçlerinde görev aldım. Üniversitenin bilişim altyapısında kullanılan uygulamaların işleyişini ve gerçek kullanıcı ihtiyaçlarına yönelik teknik destek süreçlerini deneyimledim."
    };

    public static Education CreateMersinEducation() => new()
    {
        Id = Id(20), Institution = "Mersin University", DegreeEn = "Undergraduate studies", DegreeTr = "Lisans eğitimi",
        FieldOfStudyEn = "Computer Engineering", FieldOfStudyTr = "Bilgisayar Mühendisliği",
        // Year-precision storage: retain the existing month/day placeholders, not enrollment/graduation dates.
        StartDate = new(2021, 1, 1), EndDate = new(2026, 1, 1), DatePrecision = "year", GPA = 3.54m, IsPublished = true
    };

    public async Task SeedAsync(CancellationToken ct)
    {
        // No migrations here. A missing schema fails rather than silently changing it.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(72540102)", ct);

        await Add(new Profile
        {
            Id = Id(1), FullName = "Abdullah Akdeniz", IsPublished = true,
            TitleEn = "Computer Engineer & Software Developer", TitleTr = "Bilgisayar Mühendisi ve Yazılım Geliştirici",
            Email = "", // Personal contact details are never seeded into the public profile.
            BioEn = "I studied Computer Engineering at Mersin University. I focus on backend development, relational databases and practical troubleshooting. My internship and university support experience includes enterprise applications, Windows and Linux environments, SQL and frontend/backend integration. I enjoy building reliable software and improving my technical knowledge through hands-on work.",
            BioTr = "Mersin Üniversitesinde Bilgisayar Mühendisliği eğitimi aldım. Backend geliştirme, ilişkisel veritabanları ve teknik sorunların çözümü üzerine çalışıyorum. Stajlarımda ve üniversitedeki destek görevimde kurumsal uygulamalar, Windows ve Linux ortamları, SQL ve frontend/backend entegrasyonu konularında deneyim kazandım. Güvenilir yazılımlar geliştirmeye ve uygulama yaparak teknik bilgimi ilerletmeye önem veriyorum."
        });
        await Add(new Experience
        {
            Id = Id(10), Company = "P.I. Works", PositionEn = "Software Support Intern", PositionTr = "Yazılım Destek Stajyeri",
            StartDate = new(2026, 7, 1), EndDate = new(2026, 9, 1), SortOrder = 0, IsPublished = true,
            Technologies = ["Windows", "Linux", "Oracle SQL", "ETL"],
            DescriptionEn = "Worked on the installation, configuration, and operation of enterprise software services running on Windows Server and Linux environments. Investigated application logs, service health, and SQL queries to help diagnose and resolve authentication, connectivity, and data-processing issues. Gained hands-on experience with technologies such as IIS, HAProxy, and Oracle while working with application environments and service communication. Developed practical troubleshooting skills focused on service reliability and system operations.",
            DescriptionTr = "Windows Server ve Linux ortamlarında çalışan kurumsal yazılım servislerinin kurulumu, yapılandırılması ve işletim süreçlerinde görev aldım. Uygulama loglarını, servis durumlarını ve SQL sorgularını inceleyerek kimlik doğrulama, bağlantı ve veri işleme sorunlarının analizine ve çözümüne katkıda bulundum. IIS, HAProxy ve Oracle gibi teknolojilerle çalışarak uygulamaların çalışma ortamlarını ve servisler arası iletişimi deneyimledim. Teknik sorunların giderilmesi, servis sürekliliğinin sağlanması ve sistemlerin güvenilir çalışması üzerine pratik deneyim kazandım."
        });
        await Add(new Experience
        {
            Id = Id(11), Company = "Creamobile", PositionEn = "Software Development Intern", PositionTr = "Yazılım Geliştirme Stajyeri",
            StartDate = new(2025, 7, 1), EndDate = new(2025, 9, 1), SortOrder = 2, IsPublished = true,
            Technologies = ["HTML", "CSS", "JavaScript", "PostgreSQL", "Batch"],
            DescriptionEn = "Contributed to web interface development and improvements using HTML, CSS, and JavaScript. Participated in frontend–backend integration activities, gaining practical experience with how application components interact. Also worked on technical tasks involving PostgreSQL database backups and batch-script automation, gaining exposure to different stages of software development and maintenance.",
            DescriptionTr = "HTML, CSS ve JavaScript kullanarak web arayüzlerinin geliştirilmesine ve mevcut kullanıcı arayüzlerinin iyileştirilmesine katkıda bulundum. Frontend ve backend arasındaki entegrasyon süreçlerinde görev alarak uygulama bileşenlerinin birlikte çalışmasına yönelik deneyim kazandım. Ayrıca PostgreSQL veritabanı yedekleme işlemleri ve batch script otomasyonları gibi teknik çalışmalara katılarak yazılım geliştirme ve bakım süreçlerinin farklı aşamalarını deneyimledim."
        });
        await Add(CreateMersinExperience());
        await Add(CreateMersinEducation());

        var categories = new (int Id, string En, string Tr, string[] Skills)[]
        {
            (30, "Backend", "Backend", ["C#", "ASP.NET Core", "REST APIs", "Python", "Entity Framework Core"]),
            (31, "Frontend", "Frontend", ["HTML", "CSS", "JavaScript", "TypeScript", "Next.js"]),
            (32, "Databases", "Veritabanları", ["PostgreSQL", "Oracle SQL", "SQL", "Relational database design"]),
            (33, "Tools and Systems", "Araçlar ve Sistemler", ["Git", "GitHub", "Linux", "Windows", "Troubleshooting", "Application configuration", "Service management"]),
            (34, "Engineering Concepts", "Mühendislik Kavramları", ["Object-Oriented Programming", "Data Structures", "Algorithms", "Networking", "Operating Systems", "Database Design", "Software Architecture"])
        };
        var skillId = 40;
        foreach (var (id, en, tr, skills) in categories)
        {
            await Add(new SkillCategory { Id = Id(id), NameEn = en, NameTr = tr, SortOrder = id - 30, IsPublished = true });
            for (var index = 0; index < skills.Length; index++)
                await Add(new Skill { Id = Id(skillId++), Name = skills[index], CategoryId = Id(id), SortOrder = index, IsPublished = true });
        }
        await Add(new ProjectCategory { Id = Id(90), Slug = "recommendation", NameEn = "Recommendation applications", NameTr = "Öneri uygulamaları", IsPublished = true });
        await Add(new ProjectCategory { Id = Id(91), Slug = "full-stack", NameEn = "Full-stack applications", NameTr = "Full-stack uygulamalar", IsPublished = true, SortOrder = 1 });
        await AddProject(new Project
        {
            Id = Id(100), Slug = "recomind", Title = "RecoMind", CategoryId = Id(90), IsPublished = true, IsFeatured = true,
            SummaryEn = "A personalized recommendation application combining an embedding-based model with a custom recommendation algorithm.",
            SummaryTr = "Embedding tabanlı bir modeli özel bir öneri algoritmasıyla birleştiren kişiselleştirilmiş öneri uygulaması.",
            DescriptionEn = "RecoMind integrates an embedding-based model and a custom algorithm to provide personalized recommendations. The project involves recommendation concepts, backend API development, model integration and frontend/backend interaction.",
            DescriptionTr = "RecoMind, kişiselleştirilmiş öneriler sunmak için embedding tabanlı bir modeli özel bir algoritmayla bir araya getirir. Projede öneri sistemleri, backend API geliştirme, model entegrasyonu ve frontend/backend iletişimi üzerine çalışılmıştır."
        }, ["Django REST Framework", "Python", "Flutter", "HTML", "CSS", "JavaScript"]);
        await AddProject(new Project
        {
            Id = Id(101), Slug = "blog-application", Title = "Blog Application", CategoryId = Id(91), IsPublished = true, SortOrder = 1,
            SummaryEn = "A full-stack blog application demonstrating REST API development and frontend/backend integration.",
            SummaryTr = "REST API geliştirme ve frontend/backend entegrasyonunu gösteren full-stack blog uygulaması.",
            DescriptionEn = "A blog application built with ASP.NET Core Web API and a frontend using HTML, CSS and JavaScript. It demonstrates backend architecture, REST API development and frontend integration.",
            DescriptionTr = "ASP.NET Core Web API ile geliştirilen backend ve HTML, CSS, JavaScript kullanan frontend katmanlarından oluşan bir blog uygulamasıdır. Backend mimarisi, REST API geliştirme ve frontend entegrasyonunu gösterir."
        }, ["ASP.NET Core Web API", "C#", "HTML", "CSS", "JavaScript"]);
        await AddProject(new Project
        {
            Id = Id(102), Slug = "personal-portfolio-platform", Title = "Personal Portfolio Platform", CategoryId = Id(91), IsPublished = false, SortOrder = 2,
            SummaryEn = "A portfolio platform under development using Next.js, ASP.NET Core 10 and PostgreSQL.",
            SummaryTr = "Next.js, ASP.NET Core 10 ve PostgreSQL ile geliştirilmekte olan portfolyo platformu.",
            DescriptionEn = "Implemented foundation and public backend: layered API, EF Core migrations, bilingual database content and persisted contact messages. The public portfolio interface and secure administration are planned for later phases. Local Docker configuration is prepared but container runtime verification is pending.",
            DescriptionTr = "Altyapı ve public backend tamamlandı: katmanlı API, EF Core migration'ları, iki dilli veritabanı içeriği ve iletişim mesajlarının kaydedilmesi. Portfolyo arayüzü ve güvenli yönetim özellikleri sonraki fazlarda geliştirilecek. Yerel Docker yapılandırması hazır; konteyner çalışma testleri henüz yapılmadı."
        }, ["Next.js", "TypeScript", "ASP.NET Core 10", "C#", "PostgreSQL", "Entity Framework Core"]);
        await Add(new SocialLink { Id = Id(200), Platform = "GitHub", Url = "https://github.com/Akdeniz52", IsPublished = true });
        await Add(new SocialLink { Id = Id(201), Platform = "LinkedIn", Url = "https://www.linkedin.com/in/abdullah-akdeniz52", IsPublished = true, SortOrder = 1 });

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        async Task Add<T>(T entity) where T : Entity
        {
            if (await db.Set<T>().FindAsync([entity.Id], ct) is null) db.Add(entity);
        }

        async Task AddProject(Project project, string[] technologies)
        {
            if (await db.Projects.FindAsync([project.Id], ct) is not null) return;
            project.Technologies = technologies.Select((name, index) => new ProjectTechnology
                { ProjectId = project.Id, TechnologyName = name, SortOrder = index }).ToList();
            db.Projects.Add(project);
        }
    }
}
