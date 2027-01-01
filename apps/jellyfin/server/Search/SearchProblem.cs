namespace Lumiglot.Jellyfin.Search;

/// <summary>A search or download that could not be done, with a short code the phone explains.</summary>
public sealed class SearchProblem(string code) : Exception(code)
{
    public const string MissingKey = "missing-key";
    public const string BadKey = "bad-key";
    public const string BadLogin = "bad-login";
    public const string Quota = "quota";
    public const string Busy = "busy";
    public const string Unreachable = "unreachable";
    public const string NotSubtitles = "not-subtitles";

    public string Code { get; } = code;
}
