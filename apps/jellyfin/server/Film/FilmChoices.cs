using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Lumiglot.Jellyfin.Film;

/// <summary>Which subtitles the house chose for each film, one small file per film.</summary>
public sealed class FilmChoices
{
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly ConcurrentDictionary<Guid, FilmChoice> _read = new();

    public static string Folder => Path.Combine(
        Plugin.Instance?.DataFolder ?? throw new InvalidOperationException("Plugin not loaded"), "subtitles");

    public FilmChoice Get(Guid film) => _read.GetOrAdd(film, Read);

    public async Task<FilmChoice> ChangeAsync(Guid film, Func<FilmChoice, FilmChoice> change)
    {
        await _gate.WaitAsync().ConfigureAwait(false);
        try
        {
            var current = Get(film);
            var next = change(current);
            if (next != current)
            {
                Directory.CreateDirectory(Folder);
                await AtomicFile.WriteAsync(FileFor(film), JsonSerializer.Serialize(next, JsonSerializerOptions.Web)).ConfigureAwait(false);
                _read[film] = next;
            }

            return next;
        }
        finally
        {
            _gate.Release();
        }
    }

    private static string FileFor(Guid film) => Path.Combine(Folder, $"{film:N}.json");

    private static FilmChoice Read(Guid film)
    {
        var file = FileFor(film);
        try
        {
            return File.Exists(file)
                ? JsonSerializer.Deserialize<FilmChoice>(File.ReadAllText(file), JsonSerializerOptions.Web) ?? FilmChoice.Automatic
                : FilmChoice.Automatic;
        }
        catch (JsonException)
        {
            return FilmChoice.Automatic;
        }
    }
}

/// <summary>
/// The subtitles of a film. Null source: picked by language. Offset: how much later than written the
/// lines are said. Written: the state the tracks for the TV were last made from.
/// </summary>
public sealed record FilmChoice(SourceChoice? Study, SourceChoice? Native, int OffsetMs, string Written)
{
    public const int MaxOffsetMs = 600_000;
    public static readonly FilmChoice Automatic = new(null, null, 0, "|0");

    /// <summary>Gets a short text that changes when other subtitles are chosen.</summary>
    /// <returns>The text; empty when nobody has chosen.</returns>
    public string Edition()
    {
        if (Study is null && Native is null)
        {
            return string.Empty;
        }

        var text = $"{Study?.Kind} {Study?.Key}\n{Native?.Kind} {Native?.Key}";
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..12];
    }

    /// <summary>Gets what the tracks for the TV depend on. The number goes up when they are written in another way.</summary>
    /// <returns>The text to compare with <see cref="Written"/>.</returns>
    public string State() => string.Create(CultureInfo.InvariantCulture, $"{Edition()}|{OffsetMs}{(Plugin.Settings.StyledTracks ? "|colour 2" : "|plain 2")}");

    public SourceChoice? For(string role) => role == Roles.Study ? Study : Native;

    public FilmChoice With(string role, SourceChoice? source) =>
        role == Roles.Study ? this with { Study = source } : this with { Native = source };
}

/// <summary>Kind: track (one of the film's own), file (kept by this plugin) or none.</summary>
public sealed record SourceChoice(string Kind, string Key, string Name)
{
    public const string Track = "track";
    public const string File = "file";
    public const string None = "none";
}

public static class Roles
{
    public const string Study = "study";
    public const string Native = "native";

    public static bool IsValid(string? role) => role is Study or Native;

    public static string Language(string role) =>
        role == Study ? Plugin.Settings.SafeStudyLanguage() : Plugin.Settings.SafeNativeLanguage();
}
