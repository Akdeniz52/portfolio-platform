using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using Portfolio.Application;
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
        var rehearsalInstance = Environment.GetEnvironmentVariable("PORTFOLIO_REHEARSAL_INSTANCE");
        if (rehearsalInstance is not null || settings.Port == 55432 || settings.Database == "portfolio_6c_disposable")
        {
            if (rehearsalInstance is null || !System.Text.RegularExpressions.Regex.IsMatch(rehearsalInstance, @"\A[a-f0-9]{64}\z") ||
                settings.Host != "127.0.0.1" || settings.Port != 55432 || settings.Database != "portfolio_6c_disposable" ||
                settings.Username != "rehearsal_user")
                throw new InvalidOperationException("Invalid rehearsal database connection.");
            settings.Pooling = false;
            await using var identity = new NpgsqlConnection(settings.ConnectionString);
            await identity.OpenAsync();
            await VerifyRehearsalAsync(identity, rehearsalInstance);
            // Create the disposable test database through this same verified connection.
            await CreateDatabaseAsync(identity);
            adminConnection = settings.ConnectionString;
        }
        else
        {
            settings.Database = "postgres";
            settings.Pooling = false;
            adminConnection = settings.ConnectionString;
            await using var admin = new NpgsqlConnection(adminConnection);
            await admin.OpenAsync();
            await CreateDatabaseAsync(admin);
        }
        settings.Database = databaseName;
        ConnectionString = settings.ConnectionString;
        await using var db = CreateContext();
        await db.Database.MigrateAsync();
    }

    private async Task CreateDatabaseAsync(NpgsqlConnection admin)
    {
        await using var create = new NpgsqlCommand($"CREATE DATABASE \"{databaseName}\"", admin);
        await create.ExecuteNonQueryAsync();
        ownsDatabase = true;
    }

    private static async Task VerifyRehearsalAsync(NpgsqlConnection connection, string rehearsalInstance)
    {
        await using var check = new NpgsqlCommand("""
            SELECT current_user = 'rehearsal_user' AND inet_server_addr() IS NOT NULL AND inet_server_port() = 5432
                AND shobj_description(oid, 'pg_database') =
                  ('phase-6c-01a-disposable:' || @instance || ':' || (SELECT system_identifier FROM pg_control_system()))
            FROM pg_database WHERE datname = 'portfolio_6c_disposable'
            """, connection);
        check.Parameters.AddWithValue("instance", rehearsalInstance);
        if (await check.ExecuteScalarAsync() is not true)
            throw new InvalidOperationException("PostgreSQL rehearsal identity did not match on the published connection.");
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
        if (Environment.GetEnvironmentVariable("PORTFOLIO_REHEARSAL_INSTANCE") is { } instance)
            await VerifyRehearsalAsync(admin, instance);
        await using var drop = new NpgsqlCommand($"DROP DATABASE \"{databaseName}\" WITH (FORCE)", admin);
        await drop.ExecuteNonQueryAsync();
        ownsDatabase = false;
    }
}

public sealed class PortfolioFactory(
    string connectionString,
    string environment = "Development",
    ITurnstileVerifier? turnstileVerifier = null) : WebApplicationFactory<Program>
{
    public const string ValidTurnstileToken = "valid-turnstile-token";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environment);
        builder.UseSetting("ConnectionStrings:DefaultConnection", connectionString);
        builder.UseSetting("AllowedOrigins:0", environment == "Production" ? "https://portfolio.example.invalid" : "http://localhost:3000");
        builder.UseSetting("AdminGateway:Key", new string('a', 64));
        builder.UseSetting("Turnstile:SecretKey", "test-turnstile-secret-key-not-used-in-prod-0123456789");
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<ITurnstileVerifier>();
            services.AddSingleton<ITurnstileVerifier>(turnstileVerifier ?? new StubTurnstileVerifier());
        });
    }
}

public sealed class StubTurnstileVerifier : ITurnstileVerifier
{
    public Task<TurnstileResult> VerifyAsync(string? token, CancellationToken cancellationToken) =>
        Task.FromResult<TurnstileResult>(token?.Trim() switch
        {
            null or "" => new(TurnstileStatus.Missing),
            PortfolioFactory.ValidTurnstileToken => new(TurnstileStatus.Valid),
            "expired-turnstile-token" => new(TurnstileStatus.ExpiredOrReused),
            "unavailable-turnstile-token" => new(TurnstileStatus.Unavailable),
            _ => new(TurnstileStatus.Invalid)
        });
}
