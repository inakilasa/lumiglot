using System.Text.Json;
using Jint;
using Jint.Runtime;

namespace Lumiglot.Jellyfin.Film;

/// <summary>
/// Runs Lumiglot's own TypeScript (built into web/engine.js) in a JavaScript interpreter without
/// access to files, network or .NET, so hints are the same here and in the app. One call at a time;
/// the engine and its dictionary leave memory after some minutes without use.
/// </summary>
public sealed class WordEngine : IDisposable
{
    private static readonly TimeSpan IdleLimit = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan CallLimit = TimeSpan.FromMinutes(2);
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Timer _idle;
    private Engine? _engine;

    public WordEngine() => _idle = new Timer(_ => Unload());

    public Task<string> PrepareAsync(PrepareRequest request, CancellationToken token) =>
        CallAsync("prepare", token, JsonSerializer.Serialize(request, JsonSerializerOptions.Web));

    public Task<string> LookupAsync(string line, int index, string study, string native, CancellationToken token) =>
        CallAsync("lookup", token, line, index, study, native);

    public void Dispose()
    {
        _idle.Dispose();
        _engine?.Dispose();
        _gate.Dispose();
    }

    private static Engine Load()
    {
        var engine = new Engine(options => options.TimeoutInterval(CallLimit).LimitRecursion(2_000));
        engine.Execute(Resources.ReadText("web/engine.js"), "engine.js");
        Invoke(engine, "load", Resources.ReadText("data/frequency-en.txt"), Resources.ReadText("data/dictionary-en-es.json"));
        return engine;
    }

    private static string Invoke(Engine engine, string function, params object[] arguments)
    {
        var result = engine.Invoke(engine.GetValue("lumiglotEngine").Get(function), arguments);
        return result.IsString() ? result.AsString() : string.Empty;
    }

    private async Task<string> CallAsync(string function, CancellationToken token, params object[] arguments)
    {
        await _gate.WaitAsync(token).ConfigureAwait(false);
        try
        {
            // Interpreting a whole film takes seconds: off the request's thread.
            return await Task.Run(() => Invoke(_engine ??= Load(), function, arguments), token).ConfigureAwait(false);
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
    }
}

public sealed record PrepareRequest(string Study, string? Native, string StudyLang, string NativeLang, string Level);
