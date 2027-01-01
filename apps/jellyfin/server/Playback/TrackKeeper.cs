using System.Collections.Concurrent;
using Lumiglot.Jellyfin.Film;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Session;
using MediaBrowser.Model.Session;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Lumiglot.Jellyfin.Playback;

/// <summary>
/// Makes a TV without the layer show the chosen mode. Some apps (Android TV, Fire TV) pick the
/// subtitles of a film by themselves, whatever they were asked for when it was opened: here they are
/// told again, until they report the right ones. After that the TV's own remote has the last word.
/// </summary>
public sealed class TrackKeeper(ISessionManager sessions, ViewStates views, ScreenModes modes, ILogger<TrackKeeper> logger) : IHostedService
{
    private readonly ConcurrentDictionary<string, TrackWatch> _watches = new();

    public Task StartAsync(CancellationToken cancellationToken)
    {
        sessions.PlaybackStart += OnStart;
        sessions.PlaybackProgress += OnProgress;
        sessions.PlaybackStopped += OnStopped;
        sessions.SessionEnded += OnEnded;
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        sessions.PlaybackStart -= OnStart;
        sessions.PlaybackProgress -= OnProgress;
        sessions.PlaybackStopped -= OnStopped;
        sessions.SessionEnded -= OnEnded;
        return Task.CompletedTask;
    }

    /// <summary>Somebody chose a mode on their phone: now and for the next films on this screen.</summary>
    public void Choose(SessionInfo session, ScreenMode mode)
    {
        if (views.HadLayer(session.Id))
        {
            return;
        }

        // "Nothing" is for this film: the next one may have subtitles the person wants.
        modes.Set(session.UserId, session.Id, mode.Mode == ViewState.Off ? null : mode);
        var watch = new TrackWatch(FilmOf(session), mode, chosen: true);
        _watches[session.Id] = watch;
        Follow(session, watch);
    }

    private static Guid FilmOf(SessionInfo session) => session.NowPlayingItem?.Id ?? Guid.Empty;

    private static string? ModeOf(SessionInfo session, int shown) => shown < 0 ? null : ViewState.Modes.FirstOrDefault(
        mode => mode != ViewState.Off && IndexOf(session, mode) == shown);

    private static int? IndexOf(SessionInfo session, string mode) =>
        mode == ViewState.Off ? -1 : TrackWriter.IndexOf(session.NowPlayingItem?.MediaStreams, mode);

    private TrackWatch Started(SessionInfo session) =>
        new(FilmOf(session), modes.Get(session.UserId, session.Id), chosen: false);

    private void OnStart(object? sender, PlaybackProgressEventArgs e)
    {
        if (e.Session is not { } session || views.HadLayer(session.Id))
        {
            return;
        }

        if (!_watches.TryGetValue(session.Id, out var before) || !before.GoesOn(FilmOf(session)))
        {
            _watches[session.Id] = Started(session);
        }
    }

    private void OnProgress(object? sender, PlaybackProgressEventArgs e)
    {
        // "Automated" ones are the server's own guesses, not the player's word.
        if (e.IsAutomated || e.Session is not { } session || views.HadLayer(session.Id))
        {
            return;
        }

        var watch = _watches.GetOrAdd(session.Id, _ => Started(session));
        if (watch.Film != FilmOf(session))
        {
            watch = _watches[session.Id] = Started(session);
        }

        Follow(session, watch);
    }

    private void OnStopped(object? sender, PlaybackStopEventArgs e)
    {
        if (e.Session is { } session && _watches.TryGetValue(session.Id, out var watch))
        {
            watch.Heard();
        }
    }

    private void OnEnded(object? sender, SessionEventArgs e)
    {
        if (e.SessionInfo is { } session)
        {
            _watches.TryRemove(session.Id, out _);
        }
    }

    private void Follow(SessionInfo session, TrackWatch watch)
    {
        if (watch.Wanted is not { } wanted)
        {
            return;
        }

        var shown = session.PlayState?.SubtitleStreamIndex ?? -1;
        var ours = ModeOf(session, shown);
        switch (watch.Look(shown, IndexOf(session, wanted.Mode), mayChange: !wanted.OnlyOurs || ours is not null))
        {
            case TrackStep.Order:
                _ = OrderAsync(session.Id, IndexOf(session, wanted.Mode) ?? -1);
                break;
            case TrackStep.ChosenOnTv when ours is not null && IsCurrent(session, watch):
                modes.Set(session.UserId, session.Id, wanted with { Mode = ours });
                break;
            case TrackStep.TurnedOffOnTv when IsCurrent(session, watch):
                modes.Set(session.UserId, session.Id, null);
                break;
        }
    }

    /// <summary>A report may still be at work on the film before, or on a choice that has changed.</summary>
    private bool IsCurrent(SessionInfo session, TrackWatch watch) =>
        _watches.TryGetValue(session.Id, out var current) && ReferenceEquals(current, watch);

    private async Task OrderAsync(string session, int index)
    {
        var order = new GeneralCommand(new Dictionary<string, string> { ["Index"] = index.ToString(System.Globalization.CultureInfo.InvariantCulture) })
        {
            Name = GeneralCommandType.SetSubtitleStreamIndex,
        };
        try
        {
            await sessions.SendGeneralCommand(null, session, order, CancellationToken.None).ConfigureAwait(false);
        }
#pragma warning disable CA1031 // The TV may have gone; the film goes on without us.
        catch (Exception e)
#pragma warning restore CA1031
        {
            logger.LogDebug(e, "A screen did not take the order to change its subtitles");
        }
    }
}
