using System.Text.Json;
using Portfolio.Application;
using Portfolio.Domain;

namespace Portfolio.Tests;

public sealed class ProjectVideoValidationTests
{
    private static readonly SafeVideoPathAttribute Validator = new();

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("/media/projects/recomind/video/recomind-demo-final-en.mp4")]
    [InlineData("/media/projects/recomind/video/recomind-demo-final-tr.mp4")]
    [InlineData("/media/projects/documind/video/documind-demo-final-en.mp4")]
    [InlineData("/media/projects/documind/video/documind-demo-final-tr.mp4")]
    public void SafeVideoPathAcceptsSameOriginProjectMp4AndEmpty(string? path)
    {
        Assert.True(Validator.IsValid(path));
    }

    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("https://ext.example/video.mp4")]
    [InlineData("http://ext.example/video.mp4")]
    [InlineData("//evil.example/video.mp4")]
    [InlineData("/media/projects/../video.mp4")]
    [InlineData("/media/projects/./video.mp4")]
    [InlineData("/media/projects/recomind/video/demo.webm")]
    [InlineData("/media/projects/recomind/video/demo.mp4?x=1")]
    [InlineData("/media/projects/recomind/video/demo.mp4#t=5")]
    [InlineData("\\media\\projects\\demo.mp4")]
    [InlineData("/media/projects//demo.mp4")]
    [InlineData("/media/projects/demo.mp4\n")]
    [InlineData("/media/other/demo.mp4")]
    [InlineData("/media/projects/Demo.MP4")]
    public void SafeVideoPathRejectsUnsafeOrExternalValues(string path)
    {
        Assert.False(Validator.IsValid(path));
    }

    [Fact]
    public void SafeVideoPathRejectsOverlongPath()
    {
        var tooLong = "/media/projects/" + new string('a', 2040) + ".mp4";
        Assert.False(Validator.IsValid(tooLong));
    }

    [Fact]
    public void AdminValidationParsesValidVideoPathsAndRejectsExternalVideoPaths()
    {
        var validJson = JsonSerializer.SerializeToElement(new
        {
            title = "RecoMind",
            slug = "recomind",
            summaryEn = "Summary EN",
            summaryTr = "Özet TR",
            descriptionEn = "Description EN",
            descriptionTr = "Açıklama TR",
            categoryId = Guid.NewGuid(),
            technologies = new[] { "Python" },
            images = Array.Empty<object>(),
            demoVideoUrlEn = "/media/projects/recomind/video/recomind-demo-final-en.mp4",
            demoVideoUrlTr = "/media/projects/recomind/video/recomind-demo-final-tr.mp4",
            isPublished = true,
            sortOrder = 0
        });
        var parsed = AdminValidation.Parse<ProjectInput>(validJson);
        Assert.Equal("/media/projects/recomind/video/recomind-demo-final-en.mp4", parsed.DemoVideoUrlEn);
        Assert.Equal("/media/projects/recomind/video/recomind-demo-final-tr.mp4", parsed.DemoVideoUrlTr);

        var invalidJson = JsonSerializer.SerializeToElement(new
        {
            title = "RecoMind",
            slug = "recomind",
            summaryEn = "Summary EN",
            summaryTr = "Özet TR",
            descriptionEn = "Description EN",
            descriptionTr = "Açıklama TR",
            categoryId = Guid.NewGuid(),
            technologies = new[] { "Python" },
            images = Array.Empty<object>(),
            demoVideoUrlEn = "https://cdn.example/recomind.mp4",
            demoVideoUrlTr = "/media/projects/../secret.mp4",
            isPublished = true,
            sortOrder = 0
        });
        var ex = Assert.Throws<RequestValidationException>(() => AdminValidation.Parse<ProjectInput>(invalidJson));
        Assert.Contains("demoVideoUrlEn", ex.Errors.Keys);
        Assert.Contains("demoVideoUrlTr", ex.Errors.Keys);
    }

    [Fact]
    public void SummaryDtoRemainsUnchangedAndDetailDtoIncludesDemoVideoUrl()
    {
        Assert.Null(typeof(ProjectSummaryDto).GetProperty("DemoVideoUrl"));
        Assert.NotNull(typeof(ProjectDetailDto).GetProperty(nameof(ProjectDetailDto.DemoVideoUrl)));
        Assert.NotNull(typeof(Project).GetProperty(nameof(Project.DemoVideoUrlEn)));
        Assert.NotNull(typeof(Project).GetProperty(nameof(Project.DemoVideoUrlTr)));
    }
}
