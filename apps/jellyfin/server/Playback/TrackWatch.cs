namespace Lumiglot.Jellyfin.Playback;

public enum TrackStep
{
    /// <summary>Nothing to do.</summary>
    Wait,

    /// <summary>Tell the TV which subtitles to show.</summary>
    Order,

    /// <summary>The TV had obeyed and now shows others: they were chosen with its own remote.</summary>
    ChosenOnTv,

    /// <summary>The TV had obeyed and its subtitles were turned off there.</summary>
    TurnedOffOnTv,
}

/// <summary>One film on one TV, from its start or from the last choice, until the TV shows what was chosen.</summary>
public sealed class TrackWatch(Guid film, ScreenMode? wanted, bool chosen)
{
    /// <summary>A player that has just opened the film may not know its subtitles yet.</summary>
    private const long ReadyMs = 2_000;

    /// <summary>The TV needs time to change them and to say so (Android TV: every three seconds).</summary>
    private const long AnswerMs = 4_500;
    private const int MostOrders = 4;
    private const long GiveUpMs = 60_000;

    /// <summary>After a choice the phone may open the film again: that start is a new one.</summary>
    private const long ReopenMs = 20_000;

    /// <summary>Some apps stop and start the film by themselves to change a track; a person takes longer.</summary>
    private const long SwitchMs = 2_500;

    /// <summary>A player that is changing or closing may say "none" for a moment.</summary>
    private const long SurelyOffMs = 10_000;

    private readonly Lock _gate = new();
    private readonly long _since = Environment.TickCount64;
    private long _heard = Environment.TickCount64;
    private long _orderedAt;
    private long? _offSince;
    private int _orders;
    private State _state = State.Waiting;

    private enum State
    {
        Waiting,
        Obeyed,
        LeftAlone,
    }

    public Guid Film => film;

    /// <summary>Gets what was chosen when this film started; null when nothing was.</summary>
    public ScreenMode? Wanted => wanted;

    /// <summary>The player is there.</summary>
    public void Heard() => Volatile.Write(ref _heard, Environment.TickCount64);

    /// <summary>Whether a start of this film is the player changing a track. What it shows then is its own affair.</summary>
    /// <returns>True to keep this watch.</returns>
    public bool GoesOn(Guid started)
    {
        lock (_gate)
        {
            var now = Environment.TickCount64;
            var goesOn = started == film && _state != State.Waiting && now - Volatile.Read(ref _heard) < SwitchMs
                && !(chosen && now - _since < ReopenMs);
            if (goesOn)
            {
                _state = State.LeftAlone;
            }

            return goesOn;
        }
    }

    /// <summary>The TV says what it shows.</summary>
    /// <param name="shown">The index of its subtitles; -1 when there are none.</param>
    /// <param name="target">The index it should be; null when the film has no such track.</param>
    /// <param name="mayChange">Whether what it shows now may be changed.</param>
    /// <returns>What to do.</returns>
    public TrackStep Look(int shown, int? target, bool mayChange)
    {
        lock (_gate)
        {
            Heard();
            return _state switch
            {
                State.Obeyed => After(shown, target),
                State.LeftAlone => TrackStep.Wait,
                _ => Before(shown, target, mayChange),
            };
        }
    }

    private TrackStep Before(int shown, int? target, bool mayChange)
    {
        var now = Environment.TickCount64;
        // Right after an order the server may still hold what the TV said before it.
        var sure = _orders > 0 ? now - _orderedAt >= ReadyMs : !chosen;
        if (shown == target && sure)
        {
            _state = State.Obeyed;
            return TrackStep.Wait;
        }

        if (now - _since > GiveUpMs || (_orders >= MostOrders && now - _orderedAt >= AnswerMs))
        {
            _state = State.LeftAlone;
            return TrackStep.Wait;
        }

        var ready = chosen || now - _since >= ReadyMs;
        if (target is null || !mayChange || !ready || (shown == target && _orders > 0) || _orders >= MostOrders || (_orders > 0 && now - _orderedAt < AnswerMs))
        {
            return TrackStep.Wait;
        }

        _orders++;
        _orderedAt = now;
        return TrackStep.Order;
    }

    private TrackStep After(int shown, int? target)
    {
        if (shown >= 0 || target < 0)
        {
            _offSince = null;
            return shown >= 0 ? TrackStep.ChosenOnTv : TrackStep.Wait;
        }

        var now = Environment.TickCount64;
        _offSince ??= now;
        return now - _offSince > SurelyOffMs ? TrackStep.TurnedOffOnTv : TrackStep.Wait;
    }
}
