using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Lumiglot.Jellyfin.Search;
using MediaBrowser.Controller.Entities;
using Microsoft.Extensions.Logging;

namespace Lumiglot.Jellyfin.Film;

/// <summary>Assigns subtitles to a film: one of its own tracks, or a file kept next to this plugin's data.</summary>
public sealed class SubtitleKeeper(FilmSources sources, FilmChoices choices, WordEngine engine, ILogger<SubtitleKeeper> log)
{
    /// <summary>Uses a track of the film, none, or (null) the best by language.</summary>
    /// <returns>A task.</returns>
    public Task ChooseAsync(BaseItem item, string role, SourceChoice? source) => choices.ChangeAsync(
        item.Id,
        // The film's own tracks are on time; what was adjusted belonged to the other subtitles.
        choice => choice.With(role, source) with { OffsetMs = role == Roles.Study ? 0 : choice.OffsetMs });

    /// <summary>Keeps a subtitle text for a film and uses it, moved to the film's times when they can be told.</summary>
    /// <returns>A task.</returns>
    public async Task KeepAsync(BaseItem item, string role, string name, string text, CancellationToken token)
    {
        var compared = role == Roles.Study ? await ReferenceAsync(item, token).ConfigureAwait(false) : null;
        var found = JsonSerializer.Deserialize<Inspection>(
            await engine.InspectAsync(text, compared, token).ConfigureAwait(false), JsonSerializerOptions.Web);
        if (found is not { Lines: > 0 })
        {
            throw new SearchProblem(SearchProblem.NotSubtitles);
        }

        Directory.CreateDirectory(FilmChoices.Folder);
        await AtomicFile.WriteAsync(FilmSources.FileFor(item.Id, role), text).ConfigureAwait(false);
        var key = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..16];
        var source = new SourceChoice(SourceChoice.File, key, name);
        await choices.ChangeAsync(
            item.Id,
            choice => choice.With(role, source) with { OffsetMs = role == Roles.Study ? found.OffsetMs : choice.OffsetMs }).ConfigureAwait(false);
    }

    /// <summary>The film's own track, only to tell the times: a broken one must not stop the new file.</summary>
    private async Task<string?> ReferenceAsync(BaseItem item, CancellationToken token)
    {
        try
        {
            return sources.Reference(item) is { } track ? await track.ReadAsync(token).ConfigureAwait(false) : null;
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            log.LogWarning(error, "Lumiglot could not read the film's own subtitles to compare times");
            return null;
        }
    }

    private sealed record Inspection(int Lines, int OffsetMs);
}
