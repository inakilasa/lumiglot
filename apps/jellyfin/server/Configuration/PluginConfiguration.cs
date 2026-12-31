using MediaBrowser.Model.Plugins;

namespace Lumiglot.Jellyfin.Configuration;

public sealed class PluginConfiguration : BasePluginConfiguration
{
    public static readonly string[] Levels = ["A1", "A2", "B1", "B2", "C1", "C2"];

    /// <summary>Gets or sets the language being learnt (two letters).</summary>
    public string StudyLanguage { get; set; } = "en";

    /// <summary>Gets or sets the learner's own language (two letters).</summary>
    public string NativeLanguage { get; set; } = "es";

    public string Level { get; set; } = "B1";

    /// <summary>
    /// Gets or sets a value indicating whether every film gets its tracks at night. Off by default:
    /// Jellyfin may turn an external track on by itself for other people of the house.
    /// </summary>
    public bool PrepareWholeLibrary { get; set; }

    /// <summary>Gets or sets a value indicating whether Jellyfin's web client loads the layer over the film.</summary>
    public bool ShowOverFilm { get; set; } = true;

    /// <summary>Gets a level the word engine accepts, whatever the stored file says.</summary>
    /// <returns>The CEFR level.</returns>
    public string SafeLevel() => Levels.Contains(Level) ? Level : "B1";
}
