namespace Lumiglot.Jellyfin.Playback;

public enum TrackStep
{
    /// <summary>Nothing to do.</summary>
    Wait,

    /// <summary>Tell the TV which subtitles to show.</summary>
    Order,

    /// <summary>The TV had settled and now shows others: they were chosen with its own remote.</summary>
    ChosenOnTv,
}

/// <summary>One film on one TV, from its start or from the last choice, until the TV shows what was chosen.</summary>
public sealed class TrackWatch(Guid film, bool chosen)
{
    /// <summary>A player that has just opened the film may not know its subtitles yet.</summary>
    private const long ReadyMs = 2_000;

    /// <summary>The TV needs time to change them and to say so (Android TV: every three seconds).</summary>
    private const long AnswerMs = 4_500;
    private const int MostOrders = 4;
    private const long GiveUpMs = 60_000;

    /// <summary>Some apps stop and start the film by themselves to change a track.</summary>
    private const long SameFilmMs = 6_000;

    private readonly Lock _gate = new();
    private readonly long _since = Environment.TickCount64;
    private long _heard = Environment.TickCount64;
    private long _orderedAt;
    private int _orders;
    private int? _first;
    private bool _settled;

    public Guid Film => film;

    /// <summary>The player is there.</summary>
    public void Heard() => Volatile.Write(ref _heard, Environment.TickCount64);

    /// <summary>Whether a start of this film is the same viewing, and not one that was asked for.</summary>
    /// <returns>True to keep this watch.</returns>
    public bool GoesOn(Guid started)
    {
        var now = Environment.TickCount64;
        return started == film && !(chosen && now - _since < GiveUpMs) && now - Volatile.Read(ref _heard) < SameFilmMs;
    }

    /// <summary>The TV says what it shows.</summary>
    /// <param name="shown">The index of its subtitles; -1 when there are none.</param>
    /// <param name="wanted">The index it should be; null when the film has no such track.</param>
    /// <param name="mayChange">Whether what it shows now may be changed.</param>
    /// <returns>What to do.</returns>
    public TrackStep Look(int shown, int? wanted, bool mayChange)
    {
        lock (_gate)
        {
            Heard();
            if (_settled)
            {
                return TrackStep.ChosenOnTv;
            }

            var now = Environment.TickCount64;
            _first ??= shown;
            var byHand = shown >= 0 && shown != _first && shown != wanted && _orders > 0;
            if (shown == wanted || byHand || _orders >= MostOrders || now - _since > GiveUpMs)
            {
                _settled = true;
                return byHand ? TrackStep.ChosenOnTv : TrackStep.Wait;
            }

            var ready = chosen || now - _since >= ReadyMs;
            if (wanted is null || !mayChange || !ready || (_orders > 0 && now - _orderedAt < AnswerMs))
            {
                return TrackStep.Wait;
            }

            _orders++;
            _orderedAt = now;
            return TrackStep.Order;
        }
    }
}
