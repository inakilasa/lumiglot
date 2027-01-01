namespace Lumiglot.Jellyfin;

internal static class AtomicFile
{
    /// <summary>Writes the whole file or nothing: a reader never sees half of it.</summary>
    /// <returns>A task.</returns>
    public static async Task WriteAsync(string path, string text)
    {
        var temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        await File.WriteAllTextAsync(temporary, text).ConfigureAwait(false);
        File.Move(temporary, path, overwrite: true);
    }

    /// <summary>The same, for the few small files written while something waits.</summary>
    public static void Write(string path, string text)
    {
        var temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        File.WriteAllText(temporary, text);
        File.Move(temporary, path, overwrite: true);
    }
}
