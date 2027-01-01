using System.Globalization;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Model.Entities;

namespace Lumiglot.Jellyfin.Film;

/// <summary>Finds the text behind each of a film's two roles: what was chosen for it, or the best by language.</summary>
public sealed class FilmSources(SubtitlePicker picker, FilmChoices choices)
{
    /// <summary>Gets the subtitles for a role.</summary>
    /// <returns>The source, or null when the film has none for it.</returns>
    public FilmSource? Resolve(BaseItem item, string role)
    {
        var choice = choices.Get(item.Id).For(role);
        if (choice?.Kind == SourceChoice.None)
        {
            return null;
        }

        if (choice?.Kind == SourceChoice.File && File.Exists(FileFor(item.Id, role)))
        {
            var file = FileFor(item.Id, role);
            return new FilmSource(choice, $"kept|{choice.Key}", token => File.ReadAllTextAsync(file, token));
        }

        // A track that is gone (the file was deleted) leaves the choice to the language again.
        var chosen = choice?.Kind == SourceChoice.Track
            ? SubtitlePicker.List(item).FirstOrDefault(t => t.Key == choice.Key && t.Stream.IsTextSubtitleStream)
            : null;
        return (chosen ?? picker.Pick(item, Roles.Language(role))) is { } track ? FromTrack(item, track) : null;
    }

    /// <summary>Gets a track of the film to compare times with, or null. The times of a film's own track are right.</summary>
    /// <returns>The source.</returns>
    public FilmSource? Reference(BaseItem item)
    {
        var track = picker.Pick(item, Roles.Language(Roles.Study))
            ?? picker.Pick(item, Roles.Language(Roles.Native))
            ?? SubtitlePicker.List(item).FirstOrDefault(t => t.Stream.IsTextSubtitleStream && !t.Stream.IsForced);
        return track is null ? null : FromTrack(item, track);
    }

    public FilmSource FromTrack(BaseItem item, FilmTrack track) => new(
        new SourceChoice(SourceChoice.Track, track.Key, string.Empty),
        Describe(item, track),
        token => picker.ReadAsync(item, track.Stream, token));

    /// <summary>Where a downloaded or uploaded file is kept.</summary>
    /// <returns>The path.</returns>
    public static string FileFor(Guid film, string role) => Path.Combine(FilmChoices.Folder, $"{film:N}.{role}.srt");

    private static string Describe(BaseItem item, FilmTrack track)
    {
        var file = track.Stream is { IsExternal: true, Path: { } path } ? path : item.Path;
        var changed = File.Exists(file) ? File.GetLastWriteTimeUtc(file).Ticks : 0;
        return string.Create(CultureInfo.InvariantCulture, $"{file}|{changed}|{track.Key}");
    }
}

/// <summary>Identity changes when the text does.</summary>
public sealed record FilmSource(SourceChoice Choice, string Identity, Func<CancellationToken, Task<string>> ReadAsync);
