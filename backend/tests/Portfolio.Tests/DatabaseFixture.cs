using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Portfolio.Infrastructure.Persistence;

[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace Portfolio.Tests;

public sealed class DatabaseFixture : IAsyncLifetime
{
    private readonly string databaseName = $"portfolio_tests_{Guid.NewGuid():N}";
    private string adminConnection = "";
    private bool ownsDatabase;
    public string ConnectionString { get; private set; } = "";

    public async Task InitializeAsync()
    {
        var input = Environment.GetEnvironmentVariable("PORTFOLIO_TEST_POSTGRES")
            ?? throw new InvalidOperationException("Set PORTFOLIO_TEST_POSTGRES or run scripts/Test-Backend.ps1. Real local PostgreSQL is required.");
        var settings = new NpgsqlConnectionStringBuilder(input);
        if (settings.Host is not ("127.0.0.1" or "localhost" or "::1"))
            throw new InvalidOperationException("Integration tests may create databases only on a loopback PostgreSQL server.");
        settings.Database = "postgres";
        settings.Pooling = false;
        adminConnection = settings.ConnectionString;
        await using var admin = new NpgsqlConnection(adminConnection);
        await admin.OpenAsync();
        await using var create = new NpgsqlCommand($"CREATE DATABASE \"{databaseName}\"", admin);
        await create.ExecuteNonQueryAsync();
        ownsDatabase = true;
        settings.Database = databaseName;
        ConnectionString = settings.ConnectionString;
        await using var db = CreateContext();
        await db.Database.MigrateAsync();
    }

    public PortfolioDbContext CreateContext() => new(new DbContextOptionsBuilder<PortfolioDbContext>()
        .UseNpgsql(ConnectionString).Options);

    public async Task ResetAsync()
    {
        await using var db = CreateContext();
        await db.Database.ExecuteSqlRawAsync("""
            TRUNCATE TABLE "Profiles", "Experiences", "Education", "Skills", "SkillCategories",
            "Projects", "ProjectCategories", "ProjectTechnologies", "ProjectImages", "SocialLinks",
            "ContactMessages", "SiteSettings", "AspNetUsers", "AspNetRoles", "AdminSessions" CASCADE
            """);
        await new PortfolioSeeder(db).SeedAsync(CancellationToken.None);
    }

    public async Task DisposeAsync()
    {
        if (!ownsDatabase) return;
        // Only the random database successfully created by this fixture can be removed.
        await using var admin = new NpgsqlConnection(adminConnection);
        await admin.OpenAsync();
        await using var drop = new NpgsqlCommand($"DROP DATABASE \"{databaseName}\" WITH (FORCE)", admin);
        await drop.ExecuteNonQueryAsync();
        ownsDatabase = false;
    }
}

public sealed class PortfolioFactory(string connectionString, string environment = "Development") : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environment);
        builder.UseSetting("ConnectionStrings:DefaultConnection", connectionString);
        builder.UseSetting("AllowedOrigins:0", environment == "Production" ? "https://portfolio.example.invalid" : "http://localhost:3000");
        builder.UseSetting("AdminGateway:Key", new string('a', 64));
    }
}
