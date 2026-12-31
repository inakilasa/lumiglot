using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Tasks;
using Microsoft.Extensions.Logging;

namespace Lumiglot.Jellyfin.Film;

/// <summary>
/// At night: adds the learner tracks to the whole library when the owner asked for it, and takes
/// them away again when that is turned off.
/// </summary>
public sealed class PrepareLibraryTask(ILibraryManager library, TrackWriter writer, ILogger<PrepareLibraryTask> logger) : IScheduledTask
{
    /// <summary>Gets the file that says the whole library has our tracks.</summary>
    private static string Marker => Path.Combine(
        Plugin.Instance?.DataFolder ?? throw new InvalidOperationException("Plugin not loaded"), "whole-library");

    public string Name => "Lumiglot: subtítulos para aprender / learner subtitles";

    public string Key => "LumiglotPrepareLibrary";

    public string Description => "Adds Lumiglot's subtitle tracks to every film and episode, or removes them, as set in the plugin.";

    public string Category => "Lumiglot";

    public IEnumerable<TaskTriggerInfo> GetDefaultTriggers() =>
        [new TaskTriggerInfo { Type = TaskTriggerInfoType.DailyTrigger, TimeOfDayTicks = TimeSpan.FromHours(4).Ticks }];

    public async Task ExecuteAsync(IProgress<double> progress, CancellationToken cancellationToken)
    {
        var add = Plugin.Settings.PrepareWholeLibrary;
        if (!add && !File.Exists(Marker))
        {
            // Never turned on: tracks somebody added to one film from the phone stay.
            return;
        }

        if (add)
        {
            // Before starting: a run stopped halfway can be undone too.
            Remember(added: true);
        }

        var ids = library.GetItemIds(new InternalItemsQuery
        {
            IncludeItemTypes = [BaseItemKind.Movie, BaseItemKind.Episode],
            IsVirtualItem = false,
            Recursive = true,
        });
        for (var i = 0; i < ids.Count; i++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            await RunOneAsync(ids[i], add, cancellationToken).ConfigureAwait(false);
            progress.Report(100.0 * (i + 1) / ids.Count);
        }

        if (!add)
        {
            Remember(added: false);
        }
    }

    private static void Remember(bool added)
    {
        if (!added)
        {
            File.Delete(Marker);
            return;
        }

        Directory.CreateDirectory(Path.GetDirectoryName(Marker)!);
        File.WriteAllText(Marker, string.Empty);
    }

    private async Task RunOneAsync(Guid id, bool add, CancellationToken token)
    {
        if (library.GetItemById(id) is not { } item)
        {
            return;
        }

        try
        {
            await (add ? writer.AddAsync(item, token) : writer.RemoveAsync(item, token)).ConfigureAwait(false);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            // One broken file must not stop the rest of the library.
            logger.LogWarning(error, "Lumiglot could not prepare {Id}", id);
        }
    }
}
