using System.Globalization;
using System.Text.RegularExpressions;

namespace Lumiglot.Jellyfin.Film;

/// <summary>The subtitle files for the TV; null for the kinds a film cannot have.</summary>
public sealed partial record TvTracks(string? OriginalSrt, string? DualSrt, string? WordsSrt)
{
    public static readonly TvTracks Nothing = new(null, null, null);

    public TvTracks Shift(int offsetMs) => offsetMs == 0
        ? this
        : new TvTracks(Shift(OriginalSrt, offsetMs), Shift(DualSrt, offsetMs), Shift(WordsSrt, offsetMs));

    private static string? Shift(string? srt, int offsetMs) => srt is null
        ? null
        : TimeLine().Replace(srt, line => $"{Move(line.Groups[1].Value, offsetMs)} --> {Move(line.Groups[2].Value, offsetMs)}");

    private static string Move(string time, int offsetMs)
    {
        var moved = TimeSpan.ParseExact(time, @"hh\:mm\:ss\,fff", CultureInfo.InvariantCulture) + TimeSpan.FromMilliseconds(offsetMs);
        return (moved < TimeSpan.Zero ? TimeSpan.Zero : moved).ToString(@"hh\:mm\:ss\,fff", CultureInfo.InvariantCulture);
    }

    // Only whole lines: the text of a subtitle stays as it is.
    [GeneratedRegex(@"^([01]\d:[0-5]\d:[0-5]\d,\d{3}) --> ([01]\d:[0-5]\d:[0-5]\d,\d{3})(?=\r?$)", RegexOptions.Multiline)]
    private static partial Regex TimeLine();
}
