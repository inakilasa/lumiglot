using System.Net.Mime;
using Jellyfin.Data;
using Jellyfin.Database.Implementations.Enums;
using Lumiglot.Jellyfin.Film;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>A film's lines, translations and words. Only for films this user may see.</summary>
public sealed class FilmsController(ILibraryManager library, FilmPreparer preparer, TrackWriter writer, WordEngine engine, IUserManager users) : LumiglotControllerBase
{
    [HttpGet("Films/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Film([FromRoute] Guid id, CancellationToken token)
    {
        if (Find(id) is not { } item)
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
        if (Find(id) is not { } item)
        {
            return NotFound();
        }

        // Everybody in the house sees the new tracks: only people who may manage subtitles add them.
        if (users.GetUserById(UserId) is not { } user
            || !(user.HasPermission(PermissionKind.IsAdministrator) || user.HasPermission(PermissionKind.EnableSubtitleManagement)))
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        await writer.AddAsync(item, token).ConfigureAwait(false);
        var streams = item.GetMediaStreams();
        return new TracksDto(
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

    private BaseItem? Find(Guid id)
    {
        var user = UserId;
        return user == Guid.Empty ? null : library.GetItemById<Video>(id, user);
    }
}
