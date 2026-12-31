using System.ComponentModel.DataAnnotations;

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
    int? DualTrack,
    int? WordsTrack,
    int? AudioPlace);

public sealed record TracksDto(int? Dual, int? Words, IReadOnlyList<int> Audio);

public sealed record ViewRequest(
    [Required, StringLength(10)] string Mode,
    [StringLength(200)] string? Word,
    [StringLength(400)] string? Meaning);

public sealed record LookupRequest([Required, StringLength(1_000)] string Line, [Range(0, 1_000)] int Index);

public sealed record KnownRequest([Required, StringLength(200)] string Key, bool Known);

public sealed record SaveRequest(
    [Required, StringLength(500, MinimumLength = 1)] string Text,
    [StringLength(400)] string? Meaning,
    [Required(AllowEmptyStrings = true), StringLength(2_000)] string Sentence,
    [Required(AllowEmptyStrings = true), StringLength(300)] string Title,
    [Range(0, 172_800_000)] long TimestampMs);
