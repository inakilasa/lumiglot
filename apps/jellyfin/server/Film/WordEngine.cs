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
        _films.CallAsync("prepare", request.StudyLang, token, JsonSerializer.Serialize(request, JsonSerializerOptions.Web));

    public Task<string> LookupAsync(string line, int index, string study, string native, CancellationToken token) =>
        _words.CallAsync("lookup", study, token, line, index, study, native);

    /// <summary>A few lines of a subtitle text, to recognise it.</summary>
    /// <returns>A JSON list of lines.</returns>
    public Task<string> SampleAsync(string text, CancellationToken token) => _words.CallAsync("sample", null, token, text);

    /// <summary>Checks that a text is a subtitle file and compares its times with a track of the film.</summary>
    /// <returns>JSON: the number of lines and the offset.</returns>
    public Task<string> InspectAsync(string text, string? reference, CancellationToken token) =>
        _words.CallAsync("inspect", null, token, text, reference ?? string.Empty);

    public void Dispose()
    {
        _films.Dispose();
        _words.Dispose();
    }
}

public sealed record PrepareRequest(string Study, string? Native, string StudyLang, string NativeLang, string Level);
