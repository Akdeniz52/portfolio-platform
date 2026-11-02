using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Portfolio.Infrastructure.Authentication;

namespace Portfolio.Api;

public sealed class AdminAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger,
    UrlEncoder encoder, AdminSessionService sessions, UserManager<IdentityUser> users)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.Ordinal)) return AuthenticateResult.NoResult();
        var session = await sessions.ValidateAsync(header[7..], Context.RequestAborted);
        if (session is null) return AuthenticateResult.Fail("Invalid session.");
        var claims = new List<Claim> { new(ClaimTypes.NameIdentifier, session.UserId),
            new("expires", session.ExpiresAt.ToString("O")) };
        if (await users.IsInRoleAsync(session.User, AdminSessionService.Role)) claims.Add(new(ClaimTypes.Role, AdminSessionService.Role));
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity(claims, Scheme.Name)), Scheme.Name));
    }
}

public static class AdminGateway
{
    public static bool Allowed(HttpRequest request, IConfiguration configuration)
    {
        var expected = configuration["AdminGateway:Key"];
        var supplied = request.Headers["X-Admin-Gateway"].ToString();
        return expected is { Length: >= 64 } && supplied.Length == expected.Length &&
            CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(supplied));
    }
}
