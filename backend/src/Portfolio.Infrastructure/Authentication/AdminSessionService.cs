using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Infrastructure.Authentication;

public sealed record SessionGrant(string Token, DateTimeOffset ExpiresAt);
public sealed class AdminSessionService(PortfolioDbContext db, UserManager<IdentityUser> users, TimeProvider clock)
{
    public const string Role = "Administrator";
    public const string Scheme = "AdminSession";
    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    public static bool IsToken(string value) => value.Length == 64 && value.All(char.IsAsciiHexDigit);

    public async Task<SessionGrant> CreateAsync(IdentityUser user, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        await db.AdminSessions.Where(x => x.ExpiresAt <= now).ExecuteDeleteAsync(ct);
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var expiry = now.AddHours(8);
        db.AdminSessions.Add(new() { TokenHash = Hash(token), UserId = user.Id,
            SecurityStamp = user.SecurityStamp!, CreatedAt = now, ExpiresAt = expiry });
        await db.SaveChangesAsync(ct);
        return new(token, expiry);
    }

    public async Task<AdminSession?> ValidateAsync(string token, CancellationToken ct)
    {
        if (!IsToken(token)) return null;
        var hash = Hash(token);
        var session = await db.AdminSessions.AsNoTracking().Include(x => x.User)
            .SingleOrDefaultAsync(x => x.TokenHash == hash, ct);
        if (session is null || session.ExpiresAt <= clock.GetUtcNow()
            || session.SecurityStamp != session.User.SecurityStamp || await users.IsLockedOutAsync(session.User)) return null;
        return session;
    }

    public async Task RevokeAsync(string token, CancellationToken ct)
    {
        if (IsToken(token)) { var hash = Hash(token); await db.AdminSessions.Where(x => x.TokenHash == hash).ExecuteDeleteAsync(ct); }
    }
}
