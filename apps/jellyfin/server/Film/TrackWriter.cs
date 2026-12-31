using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Providers;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.IO;

namespace Lumiglot.Jellyfin.Film;

/// <summary>
/// Adds the two learner tracks to a film's subtitle menu. The files go to Jellyfin's own metadata
/// folder of the film, where it also looks for subtitles: the media folder is never touched.
/// </summary>
public sealed class TrackWriter(FilmPreparer preparer, IFileSystem files)
{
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

        var tracks = await preparer.GetTracksAsync(item, token).ConfigureAwait(false);
        await _gate.WaitAsync(token).ConfigureAwait(false);
        try
        {
            var changed = await PutAsync(video, DualKind, tracks.DualSrt).ConfigureAwait(false);
            changed |= await PutAsync(video, WordsKind, tracks.WordsSrt).ConfigureAwait(false);
            if (changed || !IsKnown(video, tracks))
            {
                await RefreshAsync(video, token).ConfigureAwait(false);
            }

            return tracks.DualSrt is not null || tracks.WordsSrt is not null;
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

        var changed = await PutAsync(video, DualKind, null).ConfigureAwait(false);
        changed |= await PutAsync(video, WordsKind, null).ConfigureAwait(false);
        if (changed)
        {
            await RefreshAsync(video, token).ConfigureAwait(false);
        }

        return changed;
    }

    private static string Title(string kind) => kind == DualKind ? "Lumiglot 2 idiomas" : "Lumiglot palabras";

    private static bool IsKnown(Video video, TvTracks tracks)
    {
        var streams = video.GetMediaStreams();
        return (tracks.DualSrt is null || IndexOf(streams, DualKind) is not null)
            && (tracks.WordsSrt is null || IndexOf(streams, WordsKind) is not null);
    }

    private static string FileFor(Video video, string kind) => Path.Combine(
        video.GetInternalMetadataPath(),
        $"{video.FileNameWithoutExtension}.{Title(kind)}.{Plugin.Settings.SafeStudyLanguage()}.srt");

    private static async Task<bool> PutAsync(Video video, string kind, string? text)
    {
        var file = FileFor(video, kind);
        var folder = video.GetInternalMetadataPath();
        var stale = Directory.Exists(folder)
            ? Directory.EnumerateFiles(folder, "*.srt").Where(f => f.Contains($".{Title(kind)}.", StringComparison.Ordinal) && (text is null || f != file)).ToList()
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
