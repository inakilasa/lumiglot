using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace Lumiglot.Jellyfin.Playback;

/// <summary>The mode last chosen for each person's TV, kept for the next film in one small file.</summary>
public sealed class ScreenModes(ILogger<ScreenModes> logger)
{
    private const int MostScreens = 50;
    private readonly Lock _gate = new();
    private readonly Lazy<ConcurrentDictionary<string, ScreenMode>> _modes = new(Read);

    private static string Location => Path.Combine(
        Plugin.Instance?.DataFolder ?? throw new InvalidOperationException("Plugin not loaded"), "screens.json");

    public ScreenMode? Get(Guid user, string screen) => _modes.Value.GetValueOrDefault($"{user:N}{screen}");

    /// <summary>Keeps a mode, or forgets it when there is none.</summary>
    public void Set(Guid user, string screen, ScreenMode? mode)
    {
        lock (_gate)
        {
            if (Get(user, screen) == mode)
            {
                return;
            }

            Put($"{user:N}", screen, mode);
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

    private void Put(string user, string screen, ScreenMode? mode)
    {
        var modes = _modes.Value;
        if (mode is null)
        {
            modes.TryRemove(user + screen, out _);
            return;
        }

        var mine = modes.Keys.Where(key => key.StartsWith(user, StringComparison.Ordinal)).ToList();
        if (mine.Count >= MostScreens && !modes.ContainsKey(user + screen))
        {
            mine.ForEach(key => modes.TryRemove(key, out _));
        }

        modes[user + screen] = mode;
    }

    private static ConcurrentDictionary<string, ScreenMode> Read()
    {
        try
        {
            var kept = File.Exists(Location)
                ? JsonSerializer.Deserialize<Dictionary<string, ScreenMode?>>(File.ReadAllText(Location), JsonSerializerOptions.Web)
                : null;
            return new(from entry in kept ?? []
                       where entry.Value is { Mode: not ViewState.Off } mode && ViewState.Modes.Contains(mode.Mode)
                       select KeyValuePair.Create(entry.Key, entry.Value!));
        }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException)
        {
            return new();
        }
    }
}

/// <summary>Mode: off (never kept), original, dual or words. OnlyOurs: never turn subtitles on, only change ours for others of ours.</summary>
public sealed record ScreenMode(string Mode, bool OnlyOurs);
