using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace Lumiglot.Jellyfin.Playback;

/// <summary>The mode last chosen for each person's TV, kept for the next film in one small file.</summary>
public sealed class ScreenModes(ILogger<ScreenModes> logger)
{
    private const int MostScreens = 500;
    private readonly Lock _gate = new();
    private readonly Lazy<ConcurrentDictionary<string, ScreenMode>> _modes = new(Read);

    private static string Location => Path.Combine(
        Plugin.Instance?.DataFolder ?? throw new InvalidOperationException("Plugin not loaded"), "screens.json");

    public ScreenMode? Get(string screen) => _modes.Value.GetValueOrDefault(screen);

    public void Set(string screen, ScreenMode mode)
    {
        lock (_gate)
        {
            if (Get(screen) == mode)
            {
                return;
            }

            if (_modes.Value.Count >= MostScreens)
            {
                _modes.Value.Clear();
            }

            _modes.Value[screen] = mode;
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(Location)!);
                AtomicFile.Write(Location, JsonSerializer.Serialize(_modes.Value, JsonSerializerOptions.Web));
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // It still holds until the server stops.
                logger.LogWarning(e, "Lumiglot could not keep the mode of a screen");
            }
        }
    }

    private static ConcurrentDictionary<string, ScreenMode> Read()
    {
        try
        {
            return File.Exists(Location)
                ? JsonSerializer.Deserialize<ConcurrentDictionary<string, ScreenMode>>(File.ReadAllText(Location), JsonSerializerOptions.Web) ?? new()
                : new();
        }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException)
        {
            return new();
        }
    }
}

/// <summary>Mode: off, original, dual or words. OnlyOurs: never turn subtitles on, only change ours for others of ours.</summary>
public sealed record ScreenMode(string Mode, bool OnlyOurs);
