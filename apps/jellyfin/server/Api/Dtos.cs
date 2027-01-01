using System.ComponentModel.DataAnnotations;
using Lumiglot.Jellyfin.Film;

namespace Lumiglot.Jellyfin.Api;

/// <summary>One screen that is playing something for this user.</summary>
public sealed record ScreenDto(
    string Id,
    string DeviceId,
    string Device,
    string App,
    Guid ItemId,
    string Title,
    string Lang,
    long PositionMs,
    long DurationMs,
    bool Paused,
    bool CanSeek,
    bool CanControl,
    bool HasLayer,
    string? Mode,
    string? Word,
    string? Meaning,
    int? Subtitle,
    int? OriginalTrack,
    int? DualTrack,
    int? WordsTrack,
    bool TracksReady,
    string Edition,
    int OffsetMs,
    int? AudioPlace,
    bool Painting);

public sealed record TracksDto(int? Original, int? Dual, int? Words, IReadOnlyList<int> Audio);

public sealed record ViewRequest(
    [Required, StringLength(10)] string Mode,
    [StringLength(200)] string? Word,
    [StringLength(400)] string? Meaning,
    bool Follow = false);

public sealed record LookupRequest([Required, StringLength(1_000)] string Line, [Range(0, 1_000)] int Index);

public sealed record KnownRequest([Required, StringLength(200)] string Key, bool Known);

public sealed record SaveRequest(
    [Required, StringLength(500, MinimumLength = 1)] string Text,
    [StringLength(400)] string? Meaning,
    [Required(AllowEmptyStrings = true), StringLength(2_000)] string Sentence,
    [Required(AllowEmptyStrings = true), StringLength(300)] string Title,
    [Range(0, 172_800_000)] long TimestampMs);

public sealed record TrackDto(string Key, string? Language, string? Title, string? Codec, bool External, bool Forced, bool HearingImpaired, bool Readable)
{
    public static TrackDto From(FilmTrack track)
    {
        var (key, s) = track;
        return new TrackDto(key, s.Language, s.Title, s.Codec, s.IsExternal, s.IsForced, s.IsHearingImpaired, s.IsTextSubtitleStream);
    }
}

/// <summary>Automatic: nobody chose it; it is the best by language.</summary>
public sealed record SourceDto(string Kind, string Key, string Name, bool Automatic);

public sealed record SubtitlesDto(
    IReadOnlyList<TrackDto> Tracks,
    SourceDto? Study,
    SourceDto? Native,
    string StudyLang,
    string NativeLang,
    int OffsetMs,
    bool CanManage,
    bool HasKey,
    bool SignedIn,
    bool ServerSearch);

public sealed record ChoiceRequest([Required] string Role, [Required, StringLength(10)] string Kind, [StringLength(40)] string? Key);

public sealed record FileRequest(
    [Required] string Role,
    [Required, StringLength(255, MinimumLength = 1)] string Name,
    [Required, StringLength(SubtitlePicker.MaxCharacters)] string Text);

public sealed record DownloadRequest(
    [Required] string Role,
    [Required, StringLength(300)] string Id,
    [Required(AllowEmptyStrings = true), StringLength(255)] string Name);

public sealed record OffsetRequest([Range(-FilmChoice.MaxOffsetMs, FilmChoice.MaxOffsetMs)] int OffsetMs);
