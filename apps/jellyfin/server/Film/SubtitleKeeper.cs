using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Lumiglot.Jellyfin.Search;
using MediaBrowser.Controller.Entities;

namespace Lumiglot.Jellyfin.Film;

/// <summary>Assigns subtitles to a film: one of its own tracks, or a file kept next to this plugin's data.</summary>
public sealed class SubtitleKeeper(FilmSources sources, FilmChoices choices, WordEngine engine)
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
        var reference = role == Roles.Study ? sources.Reference(item) : null;
        var compared = reference is null ? null : await reference.ReadAsync(token).ConfigureAwait(false);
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

    private sealed record Inspection(int Lines, int OffsetMs);
}
