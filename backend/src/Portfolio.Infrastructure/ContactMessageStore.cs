using Portfolio.Application;
using Portfolio.Domain;
using Portfolio.Infrastructure.Persistence;

namespace Portfolio.Infrastructure;

public sealed class ContactMessageStore(PortfolioDbContext db) : IContactMessageStore
{
    public async Task SaveAsync(ContactSubmission submission, CancellationToken cancellationToken)
    {
        db.ContactMessages.Add(new ContactMessage
        {
            Name = submission.Name, Email = submission.Email,
            Subject = submission.Subject, Message = submission.Message
        });
        await db.SaveChangesAsync(cancellationToken);
    }
}
