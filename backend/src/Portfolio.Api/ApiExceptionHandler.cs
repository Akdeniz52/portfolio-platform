using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Portfolio.Application;
using Portfolio.Infrastructure;

namespace Portfolio.Api;

public sealed class ApiExceptionHandler(IProblemDetailsService problems, ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var tr = context.Request.Query["lang"] == "tr";
        ProblemDetails detail;
        if (exception is RequestValidationException validation)
            detail = new ValidationProblemDetails(validation.Errors) { Status = 400, Title = tr ? "İstek doğrulanamadı." : "Request validation failed." };
        else if (exception is TurnstileUnavailableException)
            detail = new ProblemDetails { Status = 503, Title = tr ? "Güvenlik doğrulama servisi geçici olarak kullanılamıyor." : "Security verification service is temporarily unavailable." };
        else if (exception is AdminNotFoundException)
            detail = new ProblemDetails { Status = 404, Title = tr ? "Kayıt bulunamadı." : "Record not found." };
        else if (exception is AdminConflictException or DbUpdateConcurrencyException)
            detail = new ProblemDetails { Status = 409, Title = tr ? "Kayıt değişti. Yenileyip tekrar deneyin." : "Record changed. Reload before saving." };
        else if (exception is DbUpdateException { InnerException: PostgresException { SqlState: "23505" or "23503" or "23514" } })
            detail = new ProblemDetails { Status = 409, Title = tr ? "Benzersizlik veya ilişki kuralı ihlal edildi." : "A unique value or related-record constraint prevents this change." };
        else if (exception is BadHttpRequestException badRequest)
            detail = new ProblemDetails { Status = badRequest.StatusCode, Title = tr ? "HTTP isteği kabul edilmedi." : "HTTP request was not accepted." };
        else
        {
            var cause = exception;
            // EF's execution strategy wraps transient driver failures in InvalidOperationException.
            while (cause is InvalidOperationException or DbUpdateException && cause.InnerException is not null)
                cause = cause.InnerException;
            var unavailable = cause is TimeoutException || cause is NpgsqlException and not PostgresException
                || cause is PostgresException postgres && (postgres.IsTransient || postgres.SqlState == PostgresErrorCodes.UndefinedTable);
            detail = new ProblemDetails
            {
                Status = unavailable ? 503 : 500,
                Title = unavailable ? (tr ? "Hizmet geçici olarak kullanılamıyor." : "Service temporarily unavailable.")
                    : (tr ? "Beklenmeyen bir hata oluştu." : "An unexpected error occurred.")
            };
            // Only diagnostic classification is logged; never request bodies or driver/SQL exception details.
            logger.LogError("API failure {ErrorType}; trace {TraceId}", exception.GetType().Name, context.TraceIdentifier);
        }
        context.Response.StatusCode = detail.Status!.Value;
        context.Response.Headers.CacheControl = "no-store";
        detail.Extensions["traceId"] = context.TraceIdentifier;
        return await problems.TryWriteAsync(new ProblemDetailsContext { HttpContext = context, ProblemDetails = detail });
    }
}
