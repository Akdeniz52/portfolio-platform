using System.Data.Common;
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Tests;

// Uses the real application pipeline and disposable PostgreSQL, counting only
// session SELECTs. No credentials, SQL text or records are emitted.
public sealed class LoginPreAuthenticationTests(DatabaseFixture database) : IClassFixture<DatabaseFixture>
{
    private sealed class Reads : DbCommandInterceptor
    {
        public int Count;
        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData data, InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            if (command.CommandText.Contains("FROM \"AdminSessions\"", StringComparison.Ordinal))
                Interlocked.Increment(ref Count);
            return ValueTask.FromResult(result);
        }
    }

    [Fact]
    public async Task RejectedLoginCannotPerformSessionDatabaseWork()
    {
        var reads = new Reads();
        await using var original = new PortfolioFactory(database.ConnectionString);
        await using var factory = original.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddDbContext<PortfolioDbContext>(options => options.AddInterceptors(reads))));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", new string('f', 64));
        // Positive control proves the interceptor observes real authentication SQL.
        using var current = await client.GetAsync("/api/admin/session");
        Assert.Equal(HttpStatusCode.Unauthorized, current.StatusCode);
        Assert.Equal(1, reads.Count);
        reads.Count = 0;
        for (var i = 0; i < 16; i++)
        {
            using var rejected = await client.PostAsJsonAsync("/api/admin/session", new { });
            Assert.Equal(i < 15 ? HttpStatusCode.Forbidden : HttpStatusCode.TooManyRequests, rejected.StatusCode);
        }
        Assert.Equal(0, reads.Count);
        client.DefaultRequestHeaders.Add("X-Admin-Gateway", new string('a', 64));
        client.DefaultRequestHeaders.Add("X-Admin-Client", "malformed");
        using var malformed = await client.PostAsJsonAsync("/api/admin/session", new { });
        Assert.Equal(HttpStatusCode.BadRequest, malformed.StatusCode);
        Assert.Equal(0, reads.Count);
        client.DefaultRequestHeaders.Remove("X-Admin-Client");
        for (var i = 0; i < 15; i++)
        {
            using var accepted = await client.PostAsJsonAsync("/api/admin/session", new { });
            Assert.Equal(HttpStatusCode.BadRequest, accepted.StatusCode);
        }
        Assert.Equal(15, reads.Count); // Admitted login still authenticates old sessions normally.
        using var limited = await client.PostAsJsonAsync("/api/admin/session", new { });
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        Assert.Equal(15, reads.Count);
    }
}
