using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;

namespace Lumiglot.Jellyfin.Web;

/// <summary>
/// Adds one script tag to the start page of Jellyfin's web client as it is served. No file of
/// Jellyfin is changed: removing the plugin leaves everything as it was.
/// </summary>
public sealed class OverlayStartupFilter : IStartupFilter
{
    private static readonly string Tag =
        $"<script defer src=\"../Lumiglot/assets/overlay.js?v={typeof(Plugin).Assembly.GetName().Version}\"></script>";

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use(AddTagAsync);
        next(app);
    };

    private static bool IsStartPage(HttpRequest request) =>
        HttpMethods.IsGet(request.Method)
        && request.Path.Value is { } path
        && (path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase) || path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase));

    private static async Task AddTagAsync(HttpContext context, RequestDelegate next)
    {
        if (!Plugin.Settings.ShowOverFilm || !IsStartPage(context.Request))
        {
            await next(context).ConfigureAwait(false);
            return;
        }

        // Plain and whole: a compressed, partial or "not changed" answer could not be edited.
        context.Request.Headers.Remove("Accept-Encoding");
        context.Request.Headers.Remove("If-None-Match");
        context.Request.Headers.Remove("If-Modified-Since");
        context.Request.Headers.Remove("Range");
        var body = context.Response.Body;
        using var buffer = new MemoryStream();
        context.Response.Body = buffer;
        try
        {
            await next(context).ConfigureAwait(false);
        }
        finally
        {
            context.Response.Body = body;
        }

        await SendAsync(context, buffer).ConfigureAwait(false);
    }

    private static async Task SendAsync(HttpContext context, MemoryStream buffer)
    {
        var bytes = buffer.ToArray();
        var isHtml = context.Response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) == true;
        if (isHtml && context.Response.StatusCode == StatusCodes.Status200OK)
        {
            var html = Encoding.UTF8.GetString(bytes);
            var end = html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
            if (end >= 0)
            {
                bytes = Encoding.UTF8.GetBytes(html.Insert(end, Tag));
                context.Response.Headers.Remove("ETag");
                context.Response.Headers.Remove("Last-Modified");
                context.Response.Headers.CacheControl = "no-cache";
                context.Response.ContentLength = bytes.Length;
            }
        }

        if (bytes.Length > 0)
        {
            await context.Response.Body.WriteAsync(bytes).ConfigureAwait(false);
        }
    }
}
