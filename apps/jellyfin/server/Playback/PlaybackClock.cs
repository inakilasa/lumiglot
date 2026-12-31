using System.Collections.Concurrent;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Session;
using Microsoft.Extensions.Hosting;

namespace Lumiglot.Jellyfin.Playback;

/// <summary>
/// Where each film is right now. A player reports its position every few seconds; between reports
/// the time that has passed is added, so the phone can follow line by line.
/// </summary>
public sealed class PlaybackClock(ISessionManager sessions, ViewStates views) : IHostedService
{
    private readonly ConcurrentDictionary<string, Report> _reports = new();

    public Task StartAsync(CancellationToken cancellationToken)
    {
        sessions.PlaybackStart += OnProgress;
        sessions.PlaybackProgress += OnProgress;
        sessions.PlaybackStopped += OnStopped;
        sessions.SessionEnded += OnEnded;
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        sessions.PlaybackStart -= OnProgress;
        sessions.PlaybackProgress -= OnProgress;
        sessions.PlaybackStopped -= OnStopped;
        sessions.SessionEnded -= OnEnded;
        return Task.CompletedTask;
    }

    public long PositionMs(SessionInfo session)
    {
        if (!_reports.TryGetValue(session.Id, out var report))
        {
            return (session.PlayState?.PositionTicks ?? 0) / TimeSpan.TicksPerMillisecond;
        }

        var passed = report.Paused ? 0 : Environment.TickCount64 - report.At;
        var end = (session.NowPlayingItem?.RunTimeTicks ?? long.MaxValue) / TimeSpan.TicksPerMillisecond;
        return Math.Min(report.PositionMs + passed, end);
    }

    private void OnProgress(object? sender, PlaybackProgressEventArgs e)
    {
        // "Automated" ones are the server's own guesses, not the player's word.
        if (e.IsAutomated || e.Session is null || e.PlaybackPositionTicks is not { } ticks)
        {
            return;
        }

        _reports[e.Session.Id] = new Report(ticks / TimeSpan.TicksPerMillisecond, Environment.TickCount64, e.IsPaused);
    }

    private void OnStopped(object? sender, PlaybackStopEventArgs e) => Forget(e.Session?.Id);

    private void OnEnded(object? sender, SessionEventArgs e)
    {
        Forget(e.SessionInfo?.Id);
        views.Forget(e.SessionInfo?.Id);
    }

    private void Forget(string? id)
    {
        if (id is not null)
        {
            _reports.TryRemove(id, out _);
        }
    }

    private sealed record Report(long PositionMs, long At, bool Paused);
}
