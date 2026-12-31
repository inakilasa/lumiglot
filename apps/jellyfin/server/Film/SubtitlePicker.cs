using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Globalization;

namespace Lumiglot.Jellyfin.Film;

/// <summary>Chooses and reads the subtitles a film already has in the two languages.</summary>
public sealed class SubtitlePicker(ILocalizationManager languages, ISubtitleEncoder encoder)
{
    private const int MaxCharacters = 2 * 1024 * 1024;

    /// <summary>Best text track in a language: a file next to the film first, full dialogue before hearing-impaired.</summary>
    /// <returns>The track, or null when the film has none.</returns>
    public MediaStream? Pick(BaseItem item, string language)
    {
        var tracks = item.GetMediaStreams()
            .Where(s => s.Type == MediaStreamType.Subtitle && s.IsTextSubtitleStream && !s.IsForced && !TrackWriter.IsOurs(s.Path))
            .ToList();
        return tracks
            .Where(s => IsLanguage(s.Language, language))
            .OrderBy(s => s.IsHearingImpaired)
            .ThenByDescending(s => s.IsExternal)
            .ThenBy(s => s.Index)
            .FirstOrDefault();
    }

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
