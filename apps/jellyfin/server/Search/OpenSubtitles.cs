using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Lumiglot.Jellyfin.Search;

/// <summary>
/// OpenSubtitles with the person's own key, the same calls as the app (packages/providers). The key
/// goes to its API only, never to the addresses the files come from.
/// </summary>
public sealed class OpenSubtitles : IDisposable
{
    private const string Api = "https://api.opensubtitles.com/api/v1/";
    private const int MaxBytes = 2 * 1024 * 1024;
    private const int MaxHops = 3;
    private static readonly string[] FileHosts = [".opensubtitles.com", ".opensubtitles.org"];
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };
    private readonly HttpClient _http = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        Timeout = TimeSpan.FromSeconds(20),
        MaxResponseContentBufferSize = MaxBytes,
    };

    public async Task<IReadOnlyList<Found>> SearchAsync(FilmQuery query, Account account, CancellationToken token)
    {
        var answer = await AskAsync<SearchAnswer>(HttpMethod.Get, $"subtitles?{query.ToQueryString()}", null, account, token).ConfigureAwait(false);
        return
        [
            .. from item in answer.Data ?? []
               let file = item.Attributes?.Files?.FirstOrDefault()
               where file?.FileId > 0
               select new Found($"{file.FileId}", "OpenSubtitles", Short(item.Attributes!.Release), item.Attributes.DownloadCount, item.Attributes.HearingImpaired ?? false),
        ];
    }

    public async Task<byte[]> DownloadAsync(long file, Account account, CancellationToken token)
    {
        var answer = await AskAsync<DownloadAnswer>(HttpMethod.Post, "download", new { FileId = file }, account, token).ConfigureAwait(false);
        var address = answer.Link;
        for (var hop = 0; hop < MaxHops; hop++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, FileAddress(address));
            using var response = await SendAsync(request, token).ConfigureAwait(false);
            if ((int)response.StatusCode is >= 300 and < 400 && response.Headers.Location is { } next)
            {
                address = new Uri(request.RequestUri!, next).AbsoluteUri;
                continue;
            }

            Check(response);
            return await response.Content.ReadAsByteArrayAsync(token).ConfigureAwait(false);
        }

        throw new SearchProblem(SearchProblem.Unreachable);
    }

    /// <summary>Opens a session, which gives the person their own daily downloads.</summary>
    /// <returns>The session's token.</returns>
    public async Task<string> SignInAsync(string key, string name, string password, CancellationToken token)
    {
        var body = new { Username = name, Password = password };
        try
        {
            var answer = await AskAsync<SignInAnswer>(HttpMethod.Post, "login", body, new Account(key, null), token).ConfigureAwait(false);
            return IsHeaderSafe(answer.Token) ? answer.Token! : throw new SearchProblem(SearchProblem.BadLogin);
        }
        catch (SearchProblem problem) when (problem.Code == SearchProblem.BadKey)
        {
            throw new SearchProblem(SearchProblem.BadLogin);
        }
    }

    public void Dispose() => _http.Dispose();

    private static bool IsHeaderSafe(string? value) => value is { Length: > 0 and <= 4096 } && value.All(c => c is > ' ' and < '\u007f');

    private static string Short(string? text) => text is { Length: > 200 } ? text[..200] : text ?? string.Empty;

    private static Uri FileAddress(string? address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri)
            && uri.Scheme == Uri.UriSchemeHttps && uri.IsDefaultPort && uri.UserInfo.Length == 0
            && FileHosts.Any(h => uri.Host.EndsWith(h, StringComparison.OrdinalIgnoreCase))
                ? uri
                : throw new SearchProblem(SearchProblem.Unreachable);

    private static void Check(HttpResponseMessage response)
    {
        if (!response.IsSuccessStatusCode)
        {
            throw new SearchProblem(response.StatusCode switch
            {
                HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => SearchProblem.BadKey,
                HttpStatusCode.NotAcceptable => SearchProblem.Quota,
                HttpStatusCode.TooManyRequests => SearchProblem.Busy,
                _ => SearchProblem.Unreachable,
            });
        }
    }

    private async Task<T> AskAsync<T>(HttpMethod method, string path, object? body, Account account, CancellationToken token)
    {
        using var request = new HttpRequestMessage(method, Api + path);
        request.Headers.Add("Api-Key", account.ApiKey);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        if (account.Token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", account.Token);
        }

        if (body is not null)
        {
            request.Content = JsonContent.Create(body, options: Json);
        }

        using var response = await SendAsync(request, token).ConfigureAwait(false);
        Check(response);
        try
        {
            return await response.Content.ReadFromJsonAsync<T>(Json, token).ConfigureAwait(false)
                ?? throw new SearchProblem(SearchProblem.Unreachable);
        }
        catch (JsonException)
        {
            throw new SearchProblem(SearchProblem.Unreachable);
        }
    }

    private async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        request.Headers.UserAgent.ParseAdd("Lumiglot/0.2");
        try
        {
            return await _http.SendAsync(request, token).ConfigureAwait(false);
        }
        catch (Exception error) when (error is HttpRequestException || (error is OperationCanceledException && !token.IsCancellationRequested))
        {
            throw new SearchProblem(SearchProblem.Unreachable);
        }
    }

    private sealed record SearchAnswer(IReadOnlyList<SearchItem>? Data);

    private sealed record SearchItem(Attributes? Attributes);

    private sealed record Attributes(string? Release, int? DownloadCount, bool? HearingImpaired, IReadOnlyList<SubtitleFile>? Files);

    private sealed record SubtitleFile([property: JsonPropertyName("file_id")] long FileId);

    private sealed record DownloadAnswer(string? Link);

    private sealed record SignInAnswer(string? Token);
}
