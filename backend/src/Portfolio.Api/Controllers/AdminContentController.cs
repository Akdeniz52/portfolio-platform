using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Portfolio.Application;
using Portfolio.Infrastructure;

namespace Portfolio.Api.Controllers;

[ApiController, Route("api/admin"), Authorize(Policy = "Administrator")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[RequestSizeLimit(262144)]
public sealed class AdminContentController(AdminContentService service) : ControllerBase
{
    private const string Resources = "{resource:regex(^(projects|experiences|education|skills|skill-categories|project-categories|social-links)$)}";
    [HttpGet("dashboard")] public async Task<IActionResult> Dashboard(CancellationToken ct) => Ok(await service.Dashboard(ct));
    [HttpGet(Resources)] public async Task<IActionResult> List(string resource, CancellationToken ct, [FromQuery] int page = 1, [FromQuery] int pageSize = 25) => Ok(await service.List(resource, page, pageSize, ct));
    [HttpGet(Resources + "/{id:guid}")] public async Task<IActionResult> Get(string resource, Guid id, CancellationToken ct) => Ok(await service.Get(resource, id, ct));
    [HttpPost(Resources)] public async Task<IActionResult> Create(string resource, AdminWrite input, CancellationToken ct) => StatusCode(201, await service.Save(resource, null, input, ct));
    [HttpPut(Resources + "/{id:guid}")] public async Task<IActionResult> Update(string resource, Guid id, AdminWrite input, CancellationToken ct) => Ok(await service.Save(resource, id, input, ct));
    [HttpDelete(Resources + "/{id:guid}")] public async Task<IActionResult> Delete(string resource, Guid id, [FromQuery] DateTimeOffset version, CancellationToken ct) { await service.Delete(resource, id, version, ct); return NoContent(); }
    [HttpGet("profile")] public async Task<IActionResult> Profile(CancellationToken ct) => Ok(await service.Get("profile", Guid.Empty, ct));
    [HttpPut("profile")] public async Task<IActionResult> Profile(AdminWrite input, CancellationToken ct) => Ok(await service.Save("profile", Guid.Empty, input, ct));
    [HttpGet("contact-messages")] public async Task<IActionResult> Messages(CancellationToken ct, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, [FromQuery] bool? isRead = null) => Ok(await service.Messages(page, pageSize, isRead, ct));
    [HttpGet("contact-messages/{id:guid}")] public async Task<IActionResult> Message(Guid id, CancellationToken ct) => Ok(await service.Message(id, ct));
    [HttpPatch("contact-messages/{id:guid}")] public async Task<IActionResult> Mark(Guid id, MessageState state, CancellationToken ct) { await service.MarkMessage(id, state.IsRead, ct); return NoContent(); }
    [HttpDelete("contact-messages/{id:guid}")] public async Task<IActionResult> DeleteMessage(Guid id, CancellationToken ct) { await service.DeleteMessage(id, ct); return NoContent(); }
    [HttpGet("settings")] public async Task<IActionResult> Settings(CancellationToken ct) => Ok(await service.Settings(ct));
    [HttpPut("settings")] public async Task<IActionResult> Settings(System.Text.Json.JsonElement input, CancellationToken ct) { await service.SaveSettings(input, ct); return NoContent(); }
}
