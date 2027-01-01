using System.Security.Cryptography;
using System.Text;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Globalization;

namespace Lumiglot.Jellyfin.Film;

/// <summary>Lists, chooses and reads the subtitles a film already has.</summary>
public sealed class SubtitlePicker(ILocalizationManager languages, ISubtitleEncoder encoder)
{
    public const int MaxCharacters = 2 * 1024 * 1024;

    /// <summary>The film's own subtitle tracks, without the ones this plugin made.</summary>
    /// <returns>The tracks in Jellyfin's order.</returns>
    public static IReadOnlyList<FilmTrack> List(BaseItem item)
    {
        var tracks = item.GetMediaStreams()
            .Where(s => s.Type == MediaStreamType.Subtitle && !TrackWriter.IsOurs(s.Path))
            .OrderBy(s => s.Index)
            .ToList();
        var inside = tracks.Where(s => !s.IsExternal).ToList();
        return [.. tracks.Select(s => new FilmTrack(KeyOf(s, inside.IndexOf(s)), s))];
    }

    /// <summary>Best text track in a language: a file next to the film first, full dialogue before hearing-impaired.</summary>
    /// <returns>The track, or null when the film has none.</returns>
    public FilmTrack? Pick(BaseItem item, string language) => List(item)
        .Where(t => t.Stream.IsTextSubtitleStream && !t.Stream.IsForced && IsLanguage(t.Stream.Language, language))
        .OrderBy(t => t.Stream.IsHearingImpaired)
        .ThenByDescending(t => t.Stream.IsExternal)
        .ThenBy(t => t.Stream.Index)
        .FirstOrDefault();

    public async Task<string> ReadAsync(BaseItem item, MediaStream track, CancellationToken token)
    {
        var id = item.Id.ToString("N");
        var stream = await encoder.GetSubtitles(item, id, track.Index, "srt", 0, 0, true, token).ConfigureAwait(false);
        await using (stream.ConfigureAwait(false))
        {
            using var reader = new StreamReader(stream);
            var buffer = new char[MaxCharacters];
            var length = await reader.ReadBlockAsync(buffer, token).ConfigureAwait(false);
            return new string(buffer, 0, length);
        }
    }

    /// <summary>A name for the track that stays when Jellyfin renumbers the film's streams.</summary>
    private static string KeyOf(MediaStream track, int placeInside)
    {
        var text = track.IsExternal ? $"file|{track.Path}" : $"inside|{placeInside}|{track.Codec}|{track.Language}|{track.Title}";
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..16];
    }

    private bool IsLanguage(string? tag, string language)
    {
        if (string.IsNullOrEmpty(tag))
        {
            return false;
        }

        var wanted = languages.FindLanguageInfo(language);
        var found = languages.FindLanguageInfo(tag);
        return wanted is not null && found is not null
            && string.Equals(wanted.TwoLetterISOLanguageName, found.TwoLetterISOLanguageName, StringComparison.OrdinalIgnoreCase);
    }
}

public sealed record FilmTrack(string Key, MediaStream Stream);
