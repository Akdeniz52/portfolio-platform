using Portfolio.Api;
using Npgsql;

namespace Portfolio.Tests;

public sealed class ProductionConfigurationTests
{
    private const string ValidTurnstileSecret = "0x4AAAAAAA_real_shape_production_turnstile_secret_value";

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("short")]
    public void MissingOrShortGatewayFailsClosed(string? gateway) =>
        Assert.Throws<InvalidOperationException>(() => ProductionConfiguration.Validate(["https://portfolio.example.invalid"], gateway, ValidTurnstileSecret));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("short")]
    [InlineData("1x0000000000000000000000000000000AA")]
    [InlineData("2x0000000000000000000000000000000AA")]
    [InlineData("3x0000000000000000000000000000000AA")]
    [InlineData("REPLACE_WITH_TURNSTILE_SECRET")]
    [InlineData("YOUR-TURNSTILE-SECRET-KEY")]
    [InlineData(" 0x4AAAAAAA_real_shape_production_turnstile_secret_value ")]
    public void MissingPlaceholderOrDummyTurnstileSecretFailsClosed(string? secret) =>
        Assert.Throws<InvalidOperationException>(() => ProductionConfiguration.Validate(["https://portfolio.example.invalid"], new string('a', 64), secret));

    [Theory]
    [InlineData("http://portfolio.example.invalid")]
    [InlineData("http://localhost:3000")]
    [InlineData("https://localhost")]
    [InlineData("https://127.0.0.1")]
    [InlineData("https://[::1]")]
    [InlineData("https://preview.localhost")]
    public void InsecureProductionOriginsAreRejected(string origin) =>
        Assert.Throws<InvalidOperationException>(() => ProductionConfiguration.Validate([origin], new string('a', 64), ValidTurnstileSecret));

    [Fact]
    public void EmptyOriginsAreRejected() => Assert.Throws<InvalidOperationException>(() => ProductionConfiguration.Validate([], new string('a', 64), ValidTurnstileSecret));

    [Fact]
    public void HttpsOriginGatewayAndTurnstileSecretAreAccepted() => ProductionConfiguration.Validate(["https://portfolio.example.invalid"], new string('a', 64), ValidTurnstileSecret);

    [Fact]
    public void NeonTemplateUsesSupportedSecureConnectionOptions()
    {
        // Parse the committed template itself: no network connection or credentials.
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "deploy", "render", ".env.example"))) root = root.Parent;
        Assert.NotNull(root);
        var line = File.ReadLines(Path.Combine(root.FullName, "deploy", "render", ".env.example"))
            .Single(x => x.StartsWith("ConnectionStrings__DefaultConnection=", StringComparison.Ordinal));
        var settings = new NpgsqlConnectionStringBuilder(line[(line.IndexOf('=') + 1)..]);
        Assert.Equal(SslMode.VerifyFull, settings.SslMode);
        Assert.Equal(ChannelBinding.Require, settings.ChannelBinding);
        Assert.Equal(10, settings.MaxPoolSize);
        Assert.Equal(0, settings.MinPoolSize);
        Assert.True(settings.Pooling);
        Assert.Equal(15, settings.Timeout);
        Assert.Equal(30, settings.CommandTimeout);
    }
}
