using System.Net.Mime;
using Lumiglot.Jellyfin.Film;
using Lumiglot.Jellyfin.Search;
using MediaBrowser.Controller.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>Which subtitles a film uses: its own tracks, found ones or a file from the phone.</summary>
[Route("Lumiglot/Films/{id:guid}/Subtitles")]
public sealed class SubtitlesController(
    FilmAccess access, FilmSources sources, FilmChoices choices, SubtitleKeeper keeper, SubtitleSearch search, SubtitlePicker picker, WordEngine engine)
    : LumiglotControllerBase
{
    [HttpGet]
    public async Task<ActionResult<SubtitlesDto>> List([FromRoute] Guid id)
    {
        if (access.Find(id, UserId) is not { } film)
        {
            return NotFound();
        }

        var account = await Accounts.GetAsync(UserId).ConfigureAwait(false);
        return new SubtitlesDto(
            [.. SubtitlePicker.List(film).Select(TrackDto.From)],
            Describe(film, Roles.Study),
            Describe(film, Roles.Native),
            Roles.Language(Roles.Study),
            Roles.Language(Roles.Native),
            choices.Get(id).OffsetMs,
            access.MayManage(UserId),
            account is not null,
            account?.Token is not null,
            search.ServerCanSearch(film));
    }

    /// <summary>A few lines of one track, to tell its language when nobody wrote it down.</summary>
    [HttpGet("{key}/Sample")]
    public async Task<IActionResult> Sample([FromRoute] Guid id, [FromRoute] string key, CancellationToken token)
    {
        if (access.Find(id, UserId) is not { } film
            || SubtitlePicker.List(film).FirstOrDefault(t => t.Key == key) is not { Stream.IsTextSubtitleStream: true } track)
        {
            return NotFound();
        }

        var text = await picker.ReadAsync(film, track.Stream, token).ConfigureAwait(false);
        return Content(await engine.SampleAsync(text, token).ConfigureAwait(false), MediaTypeNames.Application.Json);
    }

    [HttpPost("Choice")]
    public Task<IActionResult> Choose([FromRoute] Guid id, [FromBody] ChoiceRequest request) => ChangeAsync(id, request.Role, async film =>
    {
        var source = request.Kind switch
        {
            SourceChoice.Track when SubtitlePicker.List(film).Any(t => t.Key == request.Key && t.Stream.IsTextSubtitleStream) =>
                new SourceChoice(SourceChoice.Track, request.Key!, string.Empty),
            SourceChoice.None when request.Role == Roles.Native => new SourceChoice(SourceChoice.None, string.Empty, string.Empty),
            "auto" => null,
            _ => throw new BadHttpRequestException("Unknown subtitles"),
        };
        await keeper.ChooseAsync(film, request.Role, source).ConfigureAwait(false);
    });

    [HttpPost("File")]
    [RequestSizeLimit(8 * 1024 * 1024)]
    public Task<IActionResult> Keep([FromRoute] Guid id, [FromBody] FileRequest request, CancellationToken token) =>
        ChangeAsync(id, request.Role, film => keeper.KeepAsync(film, request.Role, request.Name, request.Text, token));

    [HttpGet("Search")]
    public async Task<ActionResult<IReadOnlyList<Found>>> Search([FromRoute] Guid id, [FromQuery] string role, [FromQuery] string? title, CancellationToken token)
    {
        if (access.Find(id, UserId) is not { } film)
        {
            return NotFound();
        }

        // It spends the quota of the subtitle plugins the administrator set up.
        if (!access.MayManage(UserId))
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        if (!Roles.IsValid(role) || title?.Length > 200)
        {
            return BadRequest();
        }

        try
        {
            return Ok(await search.SearchAsync(film, role, title, UserId, token).ConfigureAwait(false));
        }
        catch (SearchProblem problem)
        {
            return StatusCode(StatusCodes.Status409Conflict, problem.Code);
        }
    }

    [HttpPost("Download")]
    public Task<IActionResult> Download([FromRoute] Guid id, [FromBody] DownloadRequest request, CancellationToken token) =>
        ChangeAsync(id, request.Role, async film =>
        {
            var text = await search.DownloadAsync(request.Id, UserId, token).ConfigureAwait(false);
            await keeper.KeepAsync(film, request.Role, request.Name, text, token).ConfigureAwait(false);
        });

    [HttpPost("Offset")]
    public Task<IActionResult> Offset([FromRoute] Guid id, [FromBody] OffsetRequest request) =>
        ChangeAsync(id, Roles.Study, film => choices.ChangeAsync(film.Id, choice => choice with { OffsetMs = request.OffsetMs }));

    private async Task<IActionResult> ChangeAsync(Guid id, string role, Func<Video, Task> change)
    {
        if (access.Find(id, UserId) is not { } film)
        {
            return NotFound();
        }

        if (!access.MayManage(UserId))
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        if (!Roles.IsValid(role))
        {
            return BadRequest();
        }

        try
        {
            await change(film).ConfigureAwait(false);
            return NoContent();
        }
        catch (SearchProblem problem)
        {
            return StatusCode(StatusCodes.Status409Conflict, problem.Code);
        }
        catch (BadHttpRequestException)
        {
            return BadRequest();
        }
    }

    private SourceDto? Describe(BaseItem film, string role)
    {
        var chosen = choices.Get(film.Id).For(role);
        var source = sources.Resolve(film, role);
        return source is null ? null : new SourceDto(source.Choice.Kind, source.Choice.Key, source.Choice.Name, source.Choice.Key != chosen?.Key);
    }
}
