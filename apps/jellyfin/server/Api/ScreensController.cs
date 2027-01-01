using Lumiglot.Jellyfin.Film;
using Lumiglot.Jellyfin.Playback;
using MediaBrowser.Controller.Session;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Session;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>What this user is watching, where it is, and what is drawn over it. Only their own screens.</summary>
public sealed class ScreensController(ISessionManager sessions, PlaybackClock clock, ViewStates views, FilmChoices choices, TrackKeeper keeper) : LumiglotControllerBase
{
    [HttpGet("Screens")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<IEnumerable<ScreenDto>> Screens([FromQuery] bool layer)
    {
        var mine = Mine().ToList();
        if (layer)
        {
            mine = [.. mine.Where(s => s.DeviceId == DeviceId)];
            mine.ForEach(s => views.LayerSeen(s.Id));
        }

        return Ok(mine.Select(Describe));
    }

    [HttpPost("Screens/{id}/View")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public IActionResult View([FromRoute] string id, [FromBody] ViewRequest request)
    {
        if (!ViewState.Modes.Contains(request.Mode))
        {
            return BadRequest();
        }

        if (Mine().FirstOrDefault(s => s.Id == id) is not { } session)
        {
            return NotFound();
        }

        // The app only follows a screen: it never turns on subtitles that are off there.
        if (request.Follow && views.HadLayer(id) && (views.Get(id)?.Mode ?? ViewState.Off) == ViewState.Off)
        {
            return NoContent();
        }

        if (request.Word is null)
        {
            keeper.Choose(session, new ScreenMode(request.Mode, request.Follow));
        }

        views.Set(id, new ViewState(request.Mode, request.Word, request.Meaning));
        return NoContent();
    }

    private static string TitleOf(BaseItemDto item)
    {
        if (string.IsNullOrEmpty(item.SeriesName))
        {
            return item.Name ?? string.Empty;
        }

        var number = item is { ParentIndexNumber: { } season, IndexNumber: { } episode } ? $" · {season}x{episode:00}" : string.Empty;
        return $"{item.SeriesName}{number} · {item.Name}";
    }

    /// <summary>Which audio is on (first, second…): its index changes when tracks are added to the film.</summary>
    private static int? AudioPlace(BaseItemDto item, int? index)
    {
        var place = item.MediaStreams?.Where(s => s.Type == MediaStreamType.Audio).Select(s => s.Index).Order().ToList().IndexOf(index ?? -1) ?? -1;
        return place < 0 ? null : place;
    }

    private IEnumerable<SessionInfo> Mine()
    {
        var user = UserId;
        return user == Guid.Empty
            ? []
            : sessions.Sessions.Where(s => s.UserId == user && s.NowPlayingItem?.MediaType == global::Jellyfin.Data.Enums.MediaType.Video);
    }

    private ScreenDto Describe(SessionInfo session)
    {
        var item = session.NowPlayingItem;
        var view = views.Get(session.Id);
        // Another version of the film (4K, director's cut) is another item with its own subtitles.
        var itemId = Guid.TryParse(session.PlayState?.MediaSourceId, out var source) ? source : item.Id;
        var choice = choices.Get(itemId);
        return new ScreenDto(
            session.Id,
            session.DeviceId,
            session.DeviceName,
            session.Client,
            itemId,
            TitleOf(item),
            Plugin.Settings.SafeStudyLanguage(),
            clock.PositionMs(session),
            (item.RunTimeTicks ?? 0) / TimeSpan.TicksPerMillisecond,
            session.PlayState?.IsPaused ?? false,
            session.PlayState?.CanSeek ?? false,
            session.SupportsMediaControl,
            views.HasLayer(session.Id),
            view?.Mode,
            view?.Word,
            view?.Meaning,
            session.PlayState?.SubtitleStreamIndex,
            TrackWriter.IndexOf(item.MediaStreams, TrackWriter.OriginalKind),
            TrackWriter.IndexOf(item.MediaStreams, TrackWriter.DualKind),
            TrackWriter.IndexOf(item.MediaStreams, TrackWriter.WordsKind),
            choice.Written == choice.State(),
            choice.Edition(),
            choice.OffsetMs,
            AudioPlace(item, session.PlayState?.AudioStreamIndex),
            session.TranscodingInfo is { IsVideoDirect: false } work && work.TranscodeReasons.HasFlag(TranscodeReason.SubtitleCodecNotSupported));
    }
}
