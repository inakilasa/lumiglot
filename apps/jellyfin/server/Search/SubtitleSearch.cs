using System.Globalization;
using Lumiglot.Jellyfin.Film;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Subtitles;
using MediaBrowser.Model.Globalization;

namespace Lumiglot.Jellyfin.Search;

/// <summary>
/// Looks for subtitles in two places: OpenSubtitles with the person's own key, and the subtitle
/// plugins the server already has.
/// </summary>
public sealed class SubtitleSearch(OpenSubtitles site, ISubtitleManager server, ILocalizationManager languages)
{
    private const string FromSite = "site:";
    private const string FromServer = "server:";
    private const int MaxResults = 40;

    public bool ServerCanSearch(BaseItem item) => server.GetSupportedProviders(item).Length > 0;

    public async Task<IReadOnlyList<Found>> SearchAsync(Video film, string role, string? title, Guid user, CancellationToken token)
    {
        var language = Roles.Language(role);
        var account = await Accounts.GetAsync(user).ConfigureAwait(false);
        var hasServer = ServerCanSearch(film);
        if (account is null && !hasServer)
        {
            throw new SearchProblem(SearchProblem.MissingKey);
        }

        // The server's plugins only know how to look for the film itself, not for another title.
        var fromServer = hasServer && string.IsNullOrWhiteSpace(title)
            ? await SearchServerAsync(film, language, token).ConfigureAwait(false)
            : [];
        IReadOnlyList<Found> fromSite = [];
        if (account is not null)
        {
            try
            {
                fromSite = await AskSiteAsync(user, account, a => site.SearchAsync(FilmQuery.For(film, language, title), a, token)).ConfigureAwait(false);
            }
            catch (SearchProblem) when (fromServer.Count > 0)
            {
                // One of the two places answered: that is enough to choose from.
            }
        }

        return
        [
            .. fromSite.Select(f => f with { Id = FromSite + f.Id })
                .Concat(fromServer.Select(f => f with { Id = FromServer + f.Id }))
                .OrderBy(f => f.HearingImpaired)
                .ThenByDescending(f => f.Downloads ?? 0)
                .Take(MaxResults),
        ];
    }

    /// <summary>Gets the text of a search result.</summary>
    /// <returns>The subtitle text.</returns>
    public async Task<string> DownloadAsync(string id, Guid user, CancellationToken token)
    {
        if (id.StartsWith(FromServer, StringComparison.Ordinal))
        {
            return await DownloadServerAsync(id[FromServer.Length..], token).ConfigureAwait(false);
        }

        if (!id.StartsWith(FromSite, StringComparison.Ordinal)
            || !long.TryParse(id[FromSite.Length..], NumberStyles.None, CultureInfo.InvariantCulture, out var file))
        {
            throw new SearchProblem(SearchProblem.NotSubtitles);
        }

        var account = await Accounts.GetAsync(user).ConfigureAwait(false) ?? throw new SearchProblem(SearchProblem.MissingKey);
        return SubtitleText.Decode(await AskSiteAsync(user, account, a => site.DownloadAsync(file, a, token)).ConfigureAwait(false));
    }

    private static async Task<T> AskSiteAsync<T>(Guid user, Account account, Func<Account, Task<T>> ask)
    {
        try
        {
            return await ask(account).ConfigureAwait(false);
        }
        catch (SearchProblem problem) when (problem.Code == SearchProblem.BadKey && account.Token is not null)
        {
            // Sessions last a day. Without one the key still searches and gives a few downloads.
            var keyOnly = account with { Token = null };
            await Accounts.SetAsync(user, keyOnly).ConfigureAwait(false);
            return await ask(keyOnly).ConfigureAwait(false);
        }
    }

    private async Task<IReadOnlyList<Found>> SearchServerAsync(Video film, string language, CancellationToken token)
    {
        var code = languages.FindLanguageInfo(language)?.ThreeLetterISOLanguageName ?? language;
        var results = await server.SearchSubtitles(film, code, null, false, token).ConfigureAwait(false);
        return
        [
            .. results.Select(r => new Found(r.Id, r.ProviderName ?? "Jellyfin", r.Name ?? string.Empty, r.DownloadCount, r.HearingImpaired ?? false)),
        ];
    }

    private async Task<string> DownloadServerAsync(string id, CancellationToken token)
    {
        try
        {
            var answer = await server.GetRemoteSubtitles(id, token).ConfigureAwait(false);
            await using (answer.Stream.ConfigureAwait(false))
            {
                return SubtitleText.Decode(await SubtitleText.ReadAsync(answer.Stream, token).ConfigureAwait(false));
            }
        }
        catch (Exception error) when (error is not (OperationCanceledException or SearchProblem))
        {
            // Each provider has its own exceptions.
            throw new SearchProblem(SearchProblem.Unreachable);
        }
    }
}
