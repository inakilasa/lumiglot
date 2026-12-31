using Lumiglot.Jellyfin.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Lumiglot.Jellyfin;

/// <summary>Lumiglot inside Jellyfin: learner subtitles for any TV, and the phone as its remote.</summary>
public sealed class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths paths, IXmlSerializer serializer)
        : base(paths, serializer) => Instance = this;

    public static Plugin? Instance { get; private set; }

    /// <summary>Gets the current settings (the defaults before the server has loaded the plugin).</summary>
    public static PluginConfiguration Settings => Instance?.Configuration ?? new PluginConfiguration();

    public override string Name => "Lumiglot";

    public override Guid Id => Guid.Parse("6d1f0c3a-52f4-4d0e-9a43-0f7b8f2c61aa");

    public override string Description =>
        "Learn languages with your own films: two-language subtitles, hard words explained, and your phone as the remote.";

    /// <summary>Gets the folder for prepared films and saved words.</summary>
    public string DataFolder => Path.Combine(ApplicationPaths.DataPath, "lumiglot");

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new PluginPageInfo { Name = Name, EmbeddedResourcePath = "config.html" },
    ];
}
