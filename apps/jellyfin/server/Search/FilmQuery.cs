using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Model.Entities;

namespace Lumiglot.Jellyfin.Search;

/// <summary>What to look for: the film's ids in IMDb or TMDB, or a title when it has none or the person wrote one.</summary>
public sealed record FilmQuery(string Language, string? Title, string? Imdb, string? Tmdb, int? Season, int? Episode)
{
    public static FilmQuery For(BaseItem item, string language, string? written)
    {
        var episode = item as Episode;
        var named = episode?.Series ?? item;
        var title = string.IsNullOrWhiteSpace(written) ? null : written.Trim();
        return new FilmQuery(
            language,
            title ?? episode?.SeriesName ?? item.Name,
            title is null ? named.GetProviderId(MetadataProvider.Imdb) : null,
            title is null ? named.GetProviderId(MetadataProvider.Tmdb) : null,
            episode?.ParentIndexNumber,
            episode?.IndexNumber);
    }

    /// <summary>The address part for OpenSubtitles, which redirects unless it is lower case and in alphabetical order.</summary>
    /// <returns>The query string.</returns>
    public string ToQueryString()
    {
        var isEpisode = Season is not null && Episode is not null;
        var values = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["ai_translated"] = "exclude",
            ["languages"] = Language,
        };
        if (isEpisode)
        {
            values["season_number"] = $"{Season}";
            values["episode_number"] = $"{Episode}";
        }

        if (Number(Imdb?.TrimStart('t')) is { } imdb)
        {
            values[isEpisode ? "parent_imdb_id" : "imdb_id"] = imdb;
        }
        else if (Number(Tmdb) is { } tmdb)
        {
            values[isEpisode ? "parent_tmdb_id" : "tmdb_id"] = tmdb;
        }
        else
        {
            values["query"] = (Title ?? string.Empty).ToLowerInvariant();
        }

        return string.Join('&', values.Select(v => $"{v.Key}={Uri.EscapeDataString(v.Value).Replace("%20", "+", StringComparison.Ordinal)}"));
    }

    private static string? Number(string? text) =>
        int.TryParse(text, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var number) && number > 0
            ? number.ToString(System.Globalization.CultureInfo.InvariantCulture)
            : null;
}

public sealed record Found(string Id, string Source, string Release, int? Downloads, bool HearingImpaired);
