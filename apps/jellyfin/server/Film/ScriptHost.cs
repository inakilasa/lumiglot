using Jint;
using Jint.Runtime;

namespace Lumiglot.Jellyfin.Film;

/// <summary>
/// One JavaScript engine; the word data of a language is loaded when a film needs it. One call at a time; it leaves memory after some
/// minutes without use.
/// </summary>
internal sealed class ScriptHost : IDisposable
{
    private static readonly TimeSpan IdleLimit = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan CallLimit = TimeSpan.FromMinutes(2);
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Timer _idle;
    private readonly HashSet<string> _languages = [];
    private Engine? _engine;

    public ScriptHost() => _idle = new Timer(_ => Unload());

    /// <summary>Calls one function; <paramref name="language"/> is the one whose words it needs, if any.</summary>
    /// <returns>The text it gives back.</returns>
    public async Task<string> CallAsync(string function, string? language, CancellationToken token, params object[] arguments)
    {
        await _gate.WaitAsync(token).ConfigureAwait(false);
        try
        {
            // Interpreting a whole film takes seconds: off the request's thread.
            return await Task.Run(() => Invoke(Ready(language), function, arguments), token).ConfigureAwait(false);
        }
        catch (JintException)
        {
            // A script stopped halfway may leave the engine in an odd state: the next call gets a new one.
            DropEngine();
            throw;
        }
        catch (TimeoutException)
        {
            DropEngine();
            throw;
        }
        finally
        {
            _idle.Change(IdleLimit, Timeout.InfiniteTimeSpan);
            _gate.Release();
        }
    }

    public void Dispose()
    {
        _idle.Dispose();
        _engine?.Dispose();
        _gate.Dispose();
    }

    private Engine Ready(string? language)
    {
        var engine = _engine ??= Create();
        if (language is not null && Resources.Exists($"data/frequency-{language}.txt") && !_languages.Contains(language))
        {
            var lemmas = $"data/lemmas-{language}.txt";
            Invoke(
                engine,
                "load",
                language,
                Resources.ReadText($"data/frequency-{language}.txt"),
                Resources.Exists(lemmas) ? Resources.ReadText(lemmas) : string.Empty,
                Resources.ReadText($"data/dictionary-{language}-es.json"));
            _languages.Add(language);
        }

        return engine;
    }

    private static Engine Create()
    {
        var engine = new Engine(options => options.TimeoutInterval(CallLimit).LimitRecursion(2_000));
        engine.Execute(Resources.ReadText("web/engine.js"), "engine.js");
        return engine;
    }

    private static string Invoke(Engine engine, string function, params object[] arguments)
    {
        var result = engine.Invoke(engine.GetValue("lumiglotEngine").Get(function), arguments);
        return result.IsString() ? result.AsString() : string.Empty;
    }

    private void Unload()
    {
        if (!_gate.Wait(0))
        {
            return;
        }

        DropEngine();
        _gate.Release();
    }

    private void DropEngine()
    {
        _engine?.Dispose();
        _engine = null;
        _languages.Clear();
    }
}

