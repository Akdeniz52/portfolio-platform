using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Portfolio.Infrastructure.Authentication;

namespace Portfolio.Api.Controllers;

public sealed record AdminLoginRequest([Required, EmailAddress, MaxLength(254)] string Email,
    [Required, MinLength(1), MaxLength(128)] string Password);

[ApiController, Route("api/admin/session"), ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminSessionController(UserManager<IdentityUser> users, SignInManager<IdentityUser> signIn,
    AdminSessionService sessions, IConfiguration config) : ControllerBase
{
    // The secret prevents browser-direct login/token retrieval; only the BFF may exchange credentials.
    [HttpPost, AllowAnonymous, EnableRateLimiting("admin-login"), RequestSizeLimit(4096)]
    public async Task<IActionResult> Login(AdminLoginRequest input, CancellationToken ct)
    {
        if (!AdminGateway.Allowed(Request, config)) return StatusCode(403);
        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is null)
        {
            // Match password-work cost without creating an account or storing the supplied password.
            _ = new PasswordHasher<IdentityUser>().HashPassword(new IdentityUser(), input.Password);
            return Unauthorized();
        }
        var check = await signIn.CheckPasswordSignInAsync(user, input.Password, lockoutOnFailure: true);
        if (!check.Succeeded || !await users.IsInRoleAsync(user, AdminSessionService.Role)) return Unauthorized();
        // Replacing a BFF cookie revokes that previous session before issuing a new one.
        if (Request.Headers.Authorization.ToString() is var old && old.StartsWith("Bearer ", StringComparison.Ordinal))
            await sessions.RevokeAsync(old[7..], ct);
        return Ok(await sessions.CreateAsync(user, ct));
    }

    [HttpGet, Authorize(Policy = "Administrator")]
    public IActionResult Current() => Ok(new { role = AdminSessionService.Role, expiresAt = User.FindFirstValue("expires") });

    [HttpDelete, Authorize(Policy = "Administrator")]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        await sessions.RevokeAsync(Request.Headers.Authorization.ToString()[7..], ct);
        return NoContent();
    }
}
