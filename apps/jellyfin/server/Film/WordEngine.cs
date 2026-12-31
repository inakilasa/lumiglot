using System.Text.Json;

namespace Lumiglot.Jellyfin.Film;

/// <summary>
/// Runs Lumiglot's own TypeScript (built into web/engine.js) in a JavaScript interpreter without
/// access to files, network or .NET, so hints are the same here and in the app.
/// </summary>
public sealed class WordEngine : IDisposable
{
    // Two, so that a word tapped on the phone does not wait behind a whole film.
    private readonly ScriptHost _films = new();
    private readonly ScriptHost _words = new();

    public Task<string> PrepareAsync(PrepareRequest request, CancellationToken token) =>
        _films.CallAsync("prepare", token, JsonSerializer.Serialize(request, JsonSerializerOptions.Web));

    public Task<string> LookupAsync(string line, int index, string study, string native, CancellationToken token) =>
        _words.CallAsync("lookup", token, line, index, study, native);

    public void Dispose()
    {
        _films.Dispose();
        _words.Dispose();
    }
}

public sealed record PrepareRequest(string Study, string? Native, string StudyLang, string NativeLang, string Level);
