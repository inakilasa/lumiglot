using System.Security.Claims;
using Jellyfin.Extensions.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>Shared by the signed-in parts: who is asking.</summary>
[ApiController]
[Authorize]
[Route("Lumiglot")]
[Produces(JsonDefaults.CamelCaseMediaType)]
public abstract class LumiglotControllerBase : ControllerBase
{
    /// <summary>Gets the signed-in user; empty for an API key, which belongs to nobody.</summary>
    protected Guid UserId => Guid.TryParse(User.FindFirstValue("Jellyfin-UserId"), out var id) ? id : Guid.Empty;

    protected string DeviceId => User.FindFirstValue("Jellyfin-DeviceId") ?? string.Empty;
}
