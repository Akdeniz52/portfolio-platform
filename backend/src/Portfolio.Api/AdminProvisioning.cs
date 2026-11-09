using Microsoft.AspNetCore.Identity;
using Portfolio.Infrastructure.Authentication;
using Portfolio.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Portfolio.Api;

public static class AdminProvisioning
{
    public static async Task RunAsync(IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        if (scope.ServiceProvider.GetRequiredService<IHostEnvironment>().IsProduction())
        {
            var connection = scope.ServiceProvider.GetRequiredService<PortfolioDbContext>().Database.GetDbConnection();
            var target = $"{connection.DataSource}/{connection.Database}";
            Console.WriteLine($"Production administrator target: {target}");
            Console.Write("Type the complete target above to confirm (no database writes yet): ");
            if (!string.Equals(Console.ReadLine(), target, StringComparison.Ordinal))
                throw new InvalidOperationException("Database confirmation did not match; no administrator was created.");
        }
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        Console.Write("Private administrator email: ");
        var email = Console.ReadLine()?.Trim() ?? "";
        Console.Write("Password (minimum 14 characters; input hidden): ");
        string password;
        if (Console.IsInputRedirected) password = Console.ReadLine() ?? "";
        else
        {
            var buffer = new System.Text.StringBuilder();
            while (true) { var key = Console.ReadKey(true); if (key.Key == ConsoleKey.Enter) break;
                if (key.Key == ConsoleKey.Backspace) { if (buffer.Length > 0) buffer.Length--; }
                else if (!char.IsControl(key.KeyChar) && buffer.Length < 128) buffer.Append(key.KeyChar); }
            password = buffer.ToString(); Console.WriteLine();
        }
        if (password.Length > 128 || !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email))
            throw new InvalidOperationException("Use a valid private email and a password of at most 128 characters.");
        if (await users.FindByEmailAsync(email) is not null) throw new InvalidOperationException("Account already exists; no credentials or roles were changed.");
        await using var transaction = await scope.ServiceProvider.GetRequiredService<PortfolioDbContext>().Database.BeginTransactionAsync();
        var user = new IdentityUser { UserName = email, Email = email, LockoutEnabled = true };
        var created = await users.CreateAsync(user, password);
        if (!created.Succeeded) throw new InvalidOperationException("Provisioning rejected: " + string.Join(", ", created.Errors.Select(e => e.Code)));
        if (!await roles.RoleExistsAsync(AdminSessionService.Role))
        {
            var role = await roles.CreateAsync(new IdentityRole(AdminSessionService.Role));
            if (!role.Succeeded) throw new InvalidOperationException("Administrator role could not be created.");
        }
        var assigned = await users.AddToRoleAsync(user, AdminSessionService.Role);
        if (!assigned.Succeeded) throw new InvalidOperationException("Role assignment failed; provisioning was rolled back.");
        await transaction.CommitAsync();
        Console.WriteLine("Administrator provisioned. Credentials were not printed. No public profile data changed.");
    }
}
