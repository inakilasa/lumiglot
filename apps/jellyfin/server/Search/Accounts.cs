using System.Text.Json;

namespace Lumiglot.Jellyfin.Search;

/// <summary>
/// Each person's own OpenSubtitles key and session, one file per user on this server. They go to
/// OpenSubtitles only and are never sent back to a browser.
/// </summary>
public static class Accounts
{
    private static string Folder => Path.Combine(
        Plugin.Instance?.DataFolder ?? throw new InvalidOperationException("Plugin not loaded"), "accounts");

    public static async Task<Account?> GetAsync(Guid user)
    {
        var file = FileFor(user);
        try
        {
            return File.Exists(file)
                ? JsonSerializer.Deserialize<Account>(await File.ReadAllTextAsync(file).ConfigureAwait(false), JsonSerializerOptions.Web)
                : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static async Task SetAsync(Guid user, Account? account)
    {
        var file = FileFor(user);
        if (account is null)
        {
            if (File.Exists(file))
            {
                File.Delete(file);
            }

            return;
        }

        if (OperatingSystem.IsWindows())
        {
            Directory.CreateDirectory(Folder);
        }
        else
        {
            // Nobody but the server's own user reads the keys.
            Directory.CreateDirectory(Folder, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
            File.SetUnixFileMode(Folder, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        }

        await AtomicFile.WriteAsync(file, JsonSerializer.Serialize(account, JsonSerializerOptions.Web)).ConfigureAwait(false);
    }

    private static string FileFor(Guid user) => Path.Combine(Folder, $"{user:N}.json");
}

public sealed record Account(string ApiKey, string? Token);
