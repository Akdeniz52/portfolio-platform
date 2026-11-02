namespace Portfolio.Application;

public static class PublicSocialLinks
{
    public static bool IsAllowed(string platform, string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps
            || uri.UserInfo.Length != 0 || !uri.IsDefaultPort || uri.Query.Length != 0 || uri.Fragment.Length != 0)
            return false;
        var host = uri.IdnHost.ToLowerInvariant();
        // Permit only profile paths, not messaging/share URLs carrying contact information.
        var path = uri.AbsolutePath.TrimEnd('/');
        return platform.Trim().ToLowerInvariant() switch
        {
            "linkedin" when host is "linkedin.com" or "www.linkedin.com" =>
                System.Text.RegularExpressions.Regex.IsMatch(path, "^/in/[a-zA-Z0-9_-]+$"),
            "github" when host is "github.com" or "www.github.com" =>
                System.Text.RegularExpressions.Regex.IsMatch(path, "^/[a-zA-Z0-9_-]+$"),
            _ => false
        };
    }
}
