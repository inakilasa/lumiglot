using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>The phone page and its files. Public like Jellyfin's own web client: they hold no data.</summary>
[ApiController]
[AllowAnonymous]
[Route("Lumiglot")]
public sealed class PageController : ControllerBase
{
    private const string Policy =
        "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

    private static readonly Dictionary<string, string> Types = new()
    {
        ["overlay.js"] = "text/javascript; charset=utf-8",
        ["remote.js"] = "text/javascript; charset=utf-8",
        ["remote.css"] = "text/css; charset=utf-8",
        ["lumiglot.woff2"] = "font/woff2",
        ["icon.png"] = "image/png",
    };

    [HttpGet]
    public IActionResult Page()
    {
        // Its files have relative addresses, so the page needs the final slash.
        if (Request.Path.Value?.EndsWith('/') != true)
        {
            return Redirect($"{Request.PathBase}{Request.Path}/");
        }

        Response.Headers.ContentSecurityPolicy = Policy;
        Response.Headers.CacheControl = "no-cache";
        return File(Resources.Open("web/remote.html")!, "text/html; charset=utf-8");
    }

    [HttpGet("assets/{name}")]
    public IActionResult Asset([FromRoute] string name)
    {
        if (!Types.TryGetValue(name, out var type) || Resources.Open($"web/{name}") is not { } file)
        {
            return NotFound();
        }

        Response.Headers.XContentTypeOptions = "nosniff";
        Response.Headers.CacheControl = Request.Query.ContainsKey("v") ? "public, max-age=31536000, immutable" : "no-cache";
        return File(file, type);
    }
}
