using System.Net.Mime;
using Lumiglot.Jellyfin.Film;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>A film's lines, translations and words. Only for films this user may see.</summary>
public sealed class FilmsController(FilmAccess access, FilmPreparer preparer, TrackWriter writer, WordEngine engine) : LumiglotControllerBase
{
    [HttpGet("Films/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Film([FromRoute] Guid id, CancellationToken token)
    {
        if (access.Find(id, UserId) is not { } item)
        {
            return NotFound();
        }

        var json = await preparer.GetAsync(item, token).ConfigureAwait(false);
        return json is null
            ? StatusCode(StatusCodes.Status409Conflict, "no-subtitles")
            : Content(json, MediaTypeNames.Application.Json);
    }

    /// <summary>Adds the learner tracks to the film's own subtitle menu, for TVs without the layer.</summary>
    [HttpPost("Films/{id:guid}/Tracks")]
    public async Task<ActionResult<TracksDto>> AddTracks([FromRoute] Guid id, CancellationToken token)
    {
        if (access.Find(id, UserId) is not { } item)
        {
            return NotFound();
        }

        if (!access.MayManage(UserId))
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        await writer.AddAsync(item, token).ConfigureAwait(false);
        var streams = item.GetMediaStreams();
        return new TracksDto(
            TrackWriter.IndexOf(streams, TrackWriter.OriginalKind),
            TrackWriter.IndexOf(streams, TrackWriter.DualKind),
            TrackWriter.IndexOf(streams, TrackWriter.WordsKind),
            [.. streams.Where(s => s.Type == MediaStreamType.Audio).Select(s => s.Index).Order()]);
    }

    [HttpPost("Lookup")]
    public async Task<IActionResult> Lookup([FromBody] LookupRequest request, CancellationToken token)
    {
        var settings = Plugin.Settings;
        var json = await engine.LookupAsync(request.Line, request.Index, settings.SafeStudyLanguage(), settings.SafeNativeLanguage(), token).ConfigureAwait(false);
        return Content(json, MediaTypeNames.Application.Json);
    }
}
