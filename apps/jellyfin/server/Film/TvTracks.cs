using System.Globalization;
using System.Text.RegularExpressions;

namespace Lumiglot.Jellyfin.Film;

/// <summary>The subtitle files for the TV; null for the kinds a film cannot have.</summary>
public sealed partial record TvTracks(string? OriginalSrt, string? DualSrt, string? WordsSrt, string? DualAss = null, string? WordsAss = null)
{
    private const string SrtTime = @"hh\:mm\:ss\,fff";
    private const string AssTime = @"h\:mm\:ss\.ff";

    public static readonly TvTracks Nothing = new(null, null, null);

    public TvTracks Shift(int offsetMs) => offsetMs == 0
        ? this
        : new TvTracks(Shift(OriginalSrt, offsetMs), Shift(DualSrt, offsetMs), Shift(WordsSrt, offsetMs), ShiftAss(DualAss, offsetMs), ShiftAss(WordsAss, offsetMs));

    private static string? Shift(string? srt, int offsetMs) => srt is null
        ? null
        : TimeLine().Replace(srt, line => $"{Move(line.Groups[1].Value, offsetMs)} --> {Move(line.Groups[2].Value, offsetMs)}");

    private static string? ShiftAss(string? ass, int offsetMs) => ass is null
        ? null
        : AssTimes().Replace(ass, line => $"Dialogue: 0,{Move(line.Groups[1].Value, offsetMs, AssTime)},{Move(line.Groups[2].Value, offsetMs, AssTime)},");

    private static string Move(string time, int offsetMs, string format = SrtTime)
    {
        var moved = TimeSpan.ParseExact(time, format, CultureInfo.InvariantCulture) + TimeSpan.FromMilliseconds(offsetMs);
        return (moved < TimeSpan.Zero ? TimeSpan.Zero : moved).ToString(format, CultureInfo.InvariantCulture);
    }

    // Only whole lines: the text of a subtitle stays as it is.
    [GeneratedRegex(@"^([01]\d:[0-5]\d:[0-5]\d,\d{3}) --> ([01]\d:[0-5]\d:[0-5]\d,\d{3})(?=\r?$)", RegexOptions.Multiline)]
    private static partial Regex TimeLine();

    [GeneratedRegex(@"^Dialogue: 0,(\d:[0-5]\d:[0-5]\d\.\d{2}),(\d:[0-5]\d:[0-5]\d\.\d{2}),", RegexOptions.Multiline)]
    private static partial Regex AssTimes();
}
