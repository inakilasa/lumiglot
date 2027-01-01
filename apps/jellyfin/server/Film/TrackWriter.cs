using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Providers;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.IO;

namespace Lumiglot.Jellyfin.Film;

/// <summary>
/// Adds the learner tracks to a film's subtitle menu. The files go to Jellyfin's own metadata
/// folder of the film, where it also looks for subtitles: the media folder is never touched.
/// </summary>
public sealed class TrackWriter(FilmPreparer preparer, FilmChoices choices, IFileSystem files)
{
    public const string OriginalKind = "original";
    public const string DualKind = "dual";
    public const string WordsKind = "words";
    private const string Mark = ".Lumiglot ";
    private readonly SemaphoreSlim _gate = new(1, 1);

    public static bool IsOurs(string? path) =>
        path is not null && Path.GetFileName(path).Contains(Mark, StringComparison.Ordinal);

    /// <summary>Finds one of our tracks among a film's streams.</summary>
    /// <returns>The stream index, or null.</returns>
    public static int? IndexOf(IEnumerable<MediaStream>? streams, string kind) =>
        streams?.FirstOrDefault(s => s.Type == MediaStreamType.Subtitle && s.IsExternal
            && s.Title is not null && s.Title.Contains(Title(kind), StringComparison.Ordinal))?.Index;

    /// <summary>Writes the tracks and has Jellyfin read them.</summary>
    /// <returns>Whether the film has at least one of our tracks now.</returns>
    public async Task<bool> AddAsync(BaseItem item, CancellationToken token)
    {
        if (item is not Video video || !video.IsFileProtocol)
        {
            return false;
        }

        var state = choices.Get(item.Id).State();
        var tracks = await preparer.GetTracksAsync(item, token).ConfigureAwait(false);
        await _gate.WaitAsync(token).ConfigureAwait(false);
        try
        {
            var changed = await PutAllAsync(video, tracks).ConfigureAwait(false);
            if (changed || !IsKnown(video, tracks))
            {
                await RefreshAsync(video, token).ConfigureAwait(false);
            }

            await choices.ChangeAsync(item.Id, choice => choice with { Written = state }).ConfigureAwait(false);
            return tracks.OriginalSrt is not null;
        }
        finally
        {
            _gate.Release();
        }
    }

    /// <summary>Takes our tracks away from a film.</summary>
    /// <returns>Whether there was something to remove.</returns>
    public async Task<bool> RemoveAsync(BaseItem item, CancellationToken token)
    {
        if (item is not Video video)
        {
            return false;
        }

        var changed = await PutAllAsync(video, TvTracks.Nothing).ConfigureAwait(false);
        if (changed)
        {
            await RefreshAsync(video, token).ConfigureAwait(false);
        }

        return changed;
    }

    private static string Title(string kind) => kind switch
    {
        OriginalKind => "Lumiglot original",
        DualKind => "Lumiglot 2 idiomas",
        _ => "Lumiglot palabras",
    };

    private static async Task<bool> PutAllAsync(Video video, TvTracks tracks)
    {
        var changed = await PutAsync(video, OriginalKind, tracks.OriginalSrt).ConfigureAwait(false);
        var styled = Plugin.Settings.StyledTracks;
        changed |= await PutAsync(video, DualKind, styled ? tracks.DualAss : tracks.DualSrt, styled).ConfigureAwait(false);
        return await PutAsync(video, WordsKind, styled ? tracks.WordsAss : tracks.WordsSrt, styled).ConfigureAwait(false) || changed;
    }

    private static bool IsKnown(Video video, TvTracks tracks)
    {
        var streams = video.GetMediaStreams();
        return (tracks.OriginalSrt is null || IndexOf(streams, OriginalKind) is not null)
            && (tracks.DualSrt is null || IndexOf(streams, DualKind) is not null)
            && (tracks.WordsSrt is null || IndexOf(streams, WordsKind) is not null);
    }

    private static string FileFor(Video video, string kind, bool styled) => Path.Combine(
        video.GetInternalMetadataPath(),
        $"{video.FileNameWithoutExtension}.{Title(kind)}.{Plugin.Settings.SafeStudyLanguage()}.{(styled ? "ass" : "srt")}");

    private static async Task<bool> PutAsync(Video video, string kind, string? text, bool styled = false)
    {
        var file = FileFor(video, kind, styled);
        var folder = video.GetInternalMetadataPath();
        var stale = Directory.Exists(folder)
            ? Directory.EnumerateFiles(folder).Where(f => f.Contains($".{Title(kind)}.", StringComparison.Ordinal) && (text is null || f != file)).ToList()
            : [];
        stale.ForEach(File.Delete);
        if (text is null || (File.Exists(file) && await File.ReadAllTextAsync(file).ConfigureAwait(false) == text))
        {
            return stale.Count > 0;
        }

        Directory.CreateDirectory(folder);
        await AtomicFile.WriteAsync(file, text).ConfigureAwait(false);
        return true;
    }

    private Task RefreshAsync(Video video, CancellationToken token) =>
        video.RefreshMetadata(
            new MetadataRefreshOptions(new DirectoryService(files)) { MetadataRefreshMode = MetadataRefreshMode.Default },
            token);
}
