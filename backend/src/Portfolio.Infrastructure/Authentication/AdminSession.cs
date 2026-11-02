using Microsoft.AspNetCore.Identity;

namespace Portfolio.Infrastructure.Authentication;

public sealed class AdminSession
{
    public string TokenHash { get; set; } = "";
    public string UserId { get; set; } = "";
    public IdentityUser User { get; set; } = null!;
    public string SecurityStamp { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }
}
