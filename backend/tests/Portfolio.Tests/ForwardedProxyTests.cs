using System.Net;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Portfolio.Api;

namespace Portfolio.Tests;

public sealed class ForwardedProxyTests
{
    [Fact]
    public void DisabledByDefault() => Assert.Null(ForwardedProxyConfiguration.Create([], []));

    [Theory]
    [InlineData("0.0.0.0")]
    [InlineData("::")]
    [InlineData("172.20.0.0/16")]
    [InlineData("*")]
    [InlineData("224.0.0.1")]
    public void BroadTrustRejected(string value) => Assert.Throws<InvalidOperationException>(() =>
        ForwardedProxyConfiguration.Create([value], ["api.example.invalid"]));

    [Fact]
    public void IncompleteSettingsRejected()
    {
        Assert.Throws<InvalidOperationException>(() => ForwardedProxyConfiguration.Create([], ["api.example.invalid"]));
        Assert.Throws<InvalidOperationException>(() => ForwardedProxyConfiguration.Create(["172.20.0.4"], []));
        Assert.Throws<InvalidOperationException>(() => ForwardedProxyConfiguration.Create(["172.20.0.4"], ["*.example.invalid"]));
    }

    [Theory]
    [InlineData("172.20.0.4", "api.example.invalid:55444", "203.0.113.9", "https", true)]
    [InlineData("172.20.0.5", "api.example.invalid:55444", "203.0.113.9", "https", false)]
    [InlineData("172.20.0.4", "evil.example.invalid", "203.0.113.9", "https", false)]
    [InlineData("172.20.0.4", "api.example.invalid:55444", "203.0.113.9", "", false)]
    public async Task OnlyExactPeerAndHostCanForward(string peer, string host, string client, string scheme, bool accepted)
    {
        var options = ForwardedProxyConfiguration.Create(["172.20.0.4"], ["api.example.invalid"])!;
        Assert.Empty(options.KnownIPNetworks);
        var context = new DefaultHttpContext();
        context.Connection.RemoteIpAddress = IPAddress.Parse(peer);
        context.Request.Scheme = "http";
        context.Request.Host = new HostString("internal");
        context.Request.Headers["X-Forwarded-For"] = client;
        context.Request.Headers["X-Forwarded-Host"] = host;
        if (scheme.Length > 0) context.Request.Headers["X-Forwarded-Proto"] = scheme;
        var middleware = new ForwardedHeadersMiddleware(_ => Task.CompletedTask, NullLoggerFactory.Instance, Options.Create(options));
        await middleware.Invoke(context);
        Assert.Equal(accepted ? "https" : "http", context.Request.Scheme);
        Assert.Equal(accepted ? client : peer, context.Connection.RemoteIpAddress!.ToString());
        Assert.Equal(accepted ? host : "internal", context.Request.Host.Value);
    }
}
