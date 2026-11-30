using Portfolio.Application;

namespace Portfolio.Tests;

public sealed class ContactValidationTests
{
    private static readonly ContactRequest Valid = new(
        "Jane Doe",
        "jane@example.com",
        "Project enquiry",
        "I would like to discuss a software project.",
        null,
        PortfolioFactory.ValidTurnstileToken);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData("J")]
    [InlineData("Jane\0Doe")]
    public void InvalidNamesAreRejected(string? name) =>
        Assert.Contains("name", Assert.Throws<RequestValidationException>(() => ContactService.Validate(Valid with { Name = name }, ContentLanguage.En)).Errors);

    [Theory]
    [InlineData("invalid")]
    [InlineData("a@@example.com")]
    [InlineData("Jane <jane@example.com>")]
    [InlineData("a@example.com\r\nBcc: b@example.com")]
    public void InvalidEmailsAreRejected(string email) =>
        Assert.Contains("email", Assert.Throws<RequestValidationException>(() => ContactService.Validate(Valid with { Email = email }, ContentLanguage.En)).Errors);

    [Fact]
    public void LengthsAndHoneypotAreEnforcedWithoutLeakingHoneypotFieldName()
    {
        var request = Valid with { Name = new('x', 101), Email = new('x', 255), Subject = new('x', 201), Message = new('x', 5001), Website = "https://spam.invalid" };
        var error = Assert.Throws<RequestValidationException>(() => ContactService.Validate(request, ContentLanguage.Tr));
        Assert.Equal(5, error.Errors.Count);
        Assert.Contains("karakter", error.Errors["name"][0]);
        Assert.Contains("request", error.Errors.Keys);
        Assert.DoesNotContain("website", error.Errors.Keys, StringComparer.OrdinalIgnoreCase);
    }

    [Fact]
    public void WhitespaceIsTrimmedAndMultilineMessagesArePreserved()
    {
        var result = ContactService.Validate(Valid with { Name = " Jane Doe ", Message = " First line.\nSecond line. " }, ContentLanguage.En);
        Assert.Equal("Jane Doe", result.Name);
        Assert.Equal("First line.\nSecond line.", result.Message);
    }

    [Fact]
    public async Task InvalidSubmissionDoesNotCallStore()
    {
        var store = new RecordingStore();
        await Assert.ThrowsAsync<RequestValidationException>(() => new ContactService(store, new StubTurnstileVerifier()).SubmitAsync(Valid with { Message = "short" }, ContentLanguage.En, default));
        Assert.False(store.Called);
    }

    [Fact]
    public async Task StorageFailureIsNotReportedAsSuccess()
    {
        await Assert.ThrowsAsync<IOException>(() => new ContactService(new FailingStore(), new StubTurnstileVerifier()).SubmitAsync(Valid, ContentLanguage.En, default));
    }

    [Theory]
    [InlineData(0, 12)]
    [InlineData(10001, 12)]
    [InlineData(1, 0)]
    [InlineData(1, 51)]
    public void InvalidPagingIsRejected(int page, int size) =>
        Assert.Throws<RequestValidationException>(() => PublicQueryValidation.Projects(new(page, size), ContentLanguage.En));

    private sealed class RecordingStore : IContactMessageStore
    {
        public bool Called { get; private set; }
        public Task SaveAsync(ContactSubmission submission, CancellationToken cancellationToken) { Called = true; return Task.CompletedTask; }
    }
    private sealed class FailingStore : IContactMessageStore
    {
        public Task SaveAsync(ContactSubmission submission, CancellationToken cancellationToken) => throw new IOException("storage failure");
    }
}
