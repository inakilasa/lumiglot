using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MediaBrowser.Controller.Entities;

namespace Lumiglot.Jellyfin.Film;

/// <summary>Works out a film's lines, translations and hard words once, and keeps the result on disk.</summary>
public sealed class FilmPreparer(FilmSources sources, FilmChoices choices, WordEngine engine)
{
    private static readonly TimeSpan FailureRest = TimeSpan.FromSeconds(30);
    private readonly ConcurrentDictionary<string, Lazy<Task<string>>> _running = new();

    private static string Folder => Path.Combine(
        Plugin.Instance?.DataFolder ?? throw new InvalidOperationException("Plugin not loaded"), "films");

    /// <summary>Gets the film as JSON text (see src/engine/prepare.ts), or null without subtitles to study.</summary>
    /// <returns>The JSON text.</returns>
    public async Task<string?> GetAsync(BaseItem item, CancellationToken token)
    {
        var study = sources.Resolve(item, Roles.Study);
        if (study is null)
        {
            return null;
        }

        var native = sources.Resolve(item, Roles.Native);
        var file = Path.Combine(Folder, $"{item.Id:N}-{Fingerprint(study, native)}.json");
        if (File.Exists(file))
        {
            return await File.ReadAllTextAsync(file, token).ConfigureAwait(false);
        }

        // The TV and the phone ask at once: both wait for one piece of work, which no caller cancels.
        var work = _running.GetOrAdd(file, _ => new Lazy<Task<string>>(() => RunAsync(item, study, native, file)));
        return await work.Value.WaitAsync(token).ConfigureAwait(false);
    }

    /// <summary>Gets the subtitle files made for the TV, at the time the lines are said.</summary>
    /// <returns>The files; null for the kinds this film cannot have.</returns>
    public async Task<TvTracks> GetTracksAsync(BaseItem item, CancellationToken token)
    {
        var json = await GetAsync(item, token).ConfigureAwait(false);
        var tracks = json is null ? null : JsonSerializer.Deserialize<TvTracks>(json, JsonSerializerOptions.Web);
        return tracks is null ? TvTracks.Nothing : tracks.Shift(choices.Get(item.Id).OffsetMs);
    }

    private static string Fingerprint(FilmSource study, FilmSource? native)
    {
        var settings = Plugin.Settings;
        var parts = string.Join(
            '\n',
            typeof(FilmPreparer).Assembly.GetName().Version,
            settings.SafeStudyLanguage(),
            settings.SafeNativeLanguage(),
            settings.SafeLevel(),
            study.Identity,
            native?.Identity ?? "-");
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(parts)))[..16];
    }

    private async Task<string> RunAsync(BaseItem item, FilmSource study, FilmSource? native, string file)
    {
        try
        {
            var json = await MakeAsync(item, study, native, file).ConfigureAwait(false);
            _running.TryRemove(file, out _);
            return json;
        }
        catch
        {
            // A subtitle that cannot be prepared answers at once for a while instead of being tried on every request.
            _ = Task.Delay(FailureRest).ContinueWith(_ => _running.TryRemove(file, out Lazy<Task<string>>? _), TaskScheduler.Default);
            throw;
        }
    }

    private async Task<string> MakeAsync(BaseItem item, FilmSource study, FilmSource? native, string file)
    {
        var settings = Plugin.Settings;
        var token = CancellationToken.None;
        var request = new PrepareRequest(
            await study.ReadAsync(token).ConfigureAwait(false),
            native is null ? null : await native.ReadAsync(token).ConfigureAwait(false),
            settings.SafeStudyLanguage(),
            settings.SafeNativeLanguage(),
            settings.SafeLevel());
        var json = await engine.PrepareAsync(request, token).ConfigureAwait(false);
        Directory.CreateDirectory(Folder);
        foreach (var old in Directory.EnumerateFiles(Folder, $"{item.Id:N}-*.json"))
        {
            File.Delete(old);
        }

        await AtomicFile.WriteAsync(file, json).ConfigureAwait(false);
        return json;
    }
}

