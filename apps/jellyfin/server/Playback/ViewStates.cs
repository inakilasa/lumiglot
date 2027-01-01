using System.Collections.Concurrent;

namespace Lumiglot.Jellyfin.Playback;

/// <summary>What each screen shows over its film. The phone changes it; the layer on the screen follows it.</summary>
public sealed class ViewStates
{
    private const long SeenMs = 8_000;
    private readonly ConcurrentDictionary<string, ViewState> _views = new();
    private readonly ConcurrentDictionary<string, long> _layers = new();

    /// <summary>What was chosen for a screen, or null when nobody has.</summary>
    /// <returns>The view.</returns>
    public ViewState? Get(string session) => _views.GetValueOrDefault(session);

    public void Set(string session, ViewState view) => _views[session] = view;

    /// <summary>The layer over the film says it is there.</summary>
    public void LayerSeen(string session) => _layers[session] = Environment.TickCount64;

    public bool HasLayer(string session) =>
        _layers.TryGetValue(session, out var at) && Environment.TickCount64 - at < SeenMs;

    /// <summary>A browser that drew the layer once, even if it has been quiet since.</summary>
    /// <returns>Whether the layer was seen.</returns>
    public bool HadLayer(string session) => _layers.ContainsKey(session);

    public void Forget(string? session)
    {
        if (session is not null)
        {
            _views.TryRemove(session, out _);
            _layers.TryRemove(session, out _);
        }
    }
}

/// <summary>Mode: off, original, dual or words. Word and meaning: what the phone is showing on the big screen.</summary>
public sealed record ViewState(string Mode, string? Word, string? Meaning)
{
    public const string Off = "off";
    public static readonly string[] Modes = [Off, "original", "dual", "words"];
}
