using System.Text;
using Lumiglot.Jellyfin.Film;

namespace Lumiglot.Jellyfin.Search;

/// <summary>Turns a subtitle file into text, with the same rule as the app: mark, UTF-8, then Windows-1252.</summary>
public static class SubtitleText
{
    private static readonly UTF8Encoding Strict = new(false, throwOnInvalidBytes: true);

    public static string Decode(byte[] bytes)
    {
        if (bytes is [0xff, 0xfe, ..])
        {
            return Encoding.Unicode.GetString(bytes.AsSpan(2));
        }

        if (bytes is [0xfe, 0xff, ..])
        {
            return Encoding.BigEndianUnicode.GetString(bytes.AsSpan(2));
        }

        try
        {
            return Strict.GetString(bytes is [0xef, 0xbb, 0xbf, ..] ? bytes.AsSpan(3) : bytes);
        }
        catch (DecoderFallbackException)
        {
            return CodePagesEncodingProvider.Instance.GetEncoding(1252)!.GetString(bytes);
        }
    }

    public static async Task<byte[]> ReadAsync(Stream stream, CancellationToken token)
    {
        using var kept = new MemoryStream();
        var buffer = new byte[81_920];
        int read;
        while ((read = await stream.ReadAsync(buffer, token).ConfigureAwait(false)) > 0)
        {
            if (kept.Length + read > SubtitlePicker.MaxCharacters)
            {
                throw new SearchProblem(SearchProblem.NotSubtitles);
            }

            kept.Write(buffer, 0, read);
        }

        return kept.ToArray();
    }
}
