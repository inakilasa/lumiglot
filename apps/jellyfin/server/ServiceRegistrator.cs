using Lumiglot.Jellyfin.Film;
using Lumiglot.Jellyfin.Playback;
using Lumiglot.Jellyfin.Web;
using Lumiglot.Jellyfin.Words;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Lumiglot.Jellyfin;

public sealed class ServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection services, IServerApplicationHost applicationHost)
    {
        services.AddSingleton<WordEngine>();
        services.AddSingleton<SubtitlePicker>();
        services.AddSingleton<FilmPreparer>();
        services.AddSingleton<TrackWriter>();
        services.AddSingleton<ViewStates>();
        services.AddSingleton<SavedWords>();
        services.AddSingleton<PlaybackClock>();
        services.AddHostedService(provider => provider.GetRequiredService<PlaybackClock>());
        services.AddSingleton<IStartupFilter, OverlayStartupFilter>();
    }
}
