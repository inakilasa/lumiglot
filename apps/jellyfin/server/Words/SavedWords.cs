using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Lumiglot.Jellyfin.Words;

/// <summary>Each person's saved and known words, one file per user on this server.</summary>
public sealed class SavedWords
{
    public const int MaxWords = 5_000;
    private readonly SemaphoreSlim _gate = new(1, 1);

    public Task<WordList> GetAsync(Guid user) => ChangeAsync(user, list => list);

    public Task<WordList> SaveAsync(Guid user, SavedWord word) => ChangeAsync(user, list =>
    {
        var others = list.Saved.Where(w => w.Id != word.Id).ToList();
        return others.Count >= MaxWords ? list : list with { Saved = [.. others, word] };
    });

    public Task<WordList> RemoveAsync(Guid user, string id) =>
        ChangeAsync(user, list => list with { Saved = [.. list.Saved.Where(w => w.Id != id)] });

    public Task<WordList> SetKnownAsync(Guid user, string key, bool known) => ChangeAsync(user, list =>
    {
        var others = list.Known.Where(k => k != key).ToList();
        return list with { Known = known && others.Count < MaxWords ? [.. others, key] : others };
    });

    private static string FileFor(Guid user) => Path.Combine(
        Plugin.Instance?.DataFolder ?? throw new InvalidOperationException("Plugin not loaded"), "words", $"{user:N}.json");

    private async Task<WordList> ChangeAsync(Guid user, Func<WordList, WordList> change)
    {
        await _gate.WaitAsync().ConfigureAwait(false);
        try
        {
            var file = FileFor(user);
            var current = File.Exists(file)
                ? JsonSerializer.Deserialize<WordList>(await File.ReadAllTextAsync(file).ConfigureAwait(false), JsonSerializerOptions.Web) ?? WordList.Empty
                : WordList.Empty;
            var next = change(current);
            if (!ReferenceEquals(next, current))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(file)!);
                await AtomicFile.WriteAsync(file, JsonSerializer.Serialize(next, JsonSerializerOptions.Web)).ConfigureAwait(false);
            }

            return next;
        }
        finally
        {
            _gate.Release();
        }
    }
}

public sealed record WordList(IReadOnlyList<SavedWord> Saved, IReadOnlyList<string> Known)
{
    public static readonly WordList Empty = new([], []);
}

public sealed partial record SavedWord(string Id, string Lang, string Text, string Meaning, string Sentence, string Title, long TimestampMs, long CreatedAt)
{
    /// <summary>
    /// Makes a record with the id the app would give it (packages/core/src/saved-item.ts), so a word
    /// saved here and there is one word after importing.
    /// </summary>
    /// <returns>The record.</returns>
    public static SavedWord Create(string lang, string text, string meaning, string sentence, string title, long timestampMs)
    {
        var (word, line, film) = (Collapse(text), Collapse(sentence), Collapse(title));
        var kind = word.Contains(' ', StringComparison.Ordinal) ? "phrase" : "word";
        var fingerprint = string.Join('\n', lang, kind, word.ToLowerInvariant(), line, film);
        var id = $"{lang}:{Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(fingerprint)))}";
        return new SavedWord(id, lang, word, meaning, line, film, timestampMs, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    }

    private static string Collapse(string value) => Spaces().Replace(value, " ").Trim();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
