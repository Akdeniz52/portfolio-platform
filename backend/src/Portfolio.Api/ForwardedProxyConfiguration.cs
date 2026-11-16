using System.Net;
using Microsoft.AspNetCore.HttpOverrides;

namespace Portfolio.Api;

public static class ForwardedProxyConfiguration
{
    // Disabled unless an operator explicitly supplies both exact peer IPs and public hosts.
    public static ForwardedHeadersOptions? Create(string[] proxies, string[] hosts)
    {
        if (proxies.Length == 0 && hosts.Length == 0) return null;
        if (proxies.Length == 0 || hosts.Length == 0)
            throw new InvalidOperationException("ForwardedProxy requires exact KnownProxies and AllowedHosts.");
        var options = new ForwardedHeadersOptions
        {
            ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost,
            ForwardLimit = 1,
            RequireHeaderSymmetry = true
        };
        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();
        foreach (var value in proxies)
        {
            if (!IPAddress.TryParse(value, out var ip) || ip.ToString() != value ||
                ip.Equals(IPAddress.Any) || ip.Equals(IPAddress.IPv6Any) || ip.IsIPv6Multicast ||
                (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork && ip.GetAddressBytes()[0] >= 224))
                throw new InvalidOperationException("ForwardedProxy KnownProxies must be exact unicast IP addresses.");
            options.KnownProxies.Add(ip);
        }
        foreach (var host in hosts)
        {
            if (Uri.CheckHostName(host) != UriHostNameType.Dns || host.Contains('*') || host.EndsWith('.'))
                throw new InvalidOperationException("ForwardedProxy AllowedHosts must be exact DNS hostnames.");
            options.AllowedHosts.Add(host);
        }
        return options;
    }
}
