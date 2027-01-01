using System.Text;

namespace Lumiglot.Jellyfin;

/// <summary>Files embedded in the assembly (scripts, page, word data).</summary>
internal static class Resources
{
    public static Stream? Open(string name) => typeof(Resources).Assembly.GetManifestResourceStream(name);

    public static bool Exists(string name) => typeof(Resources).Assembly.GetManifestResourceInfo(name) is not null;

    public static string ReadText(string name)
    {
        using var stream = Open(name) ?? throw new FileNotFoundException("Missing embedded resource", name);
        using var reader = new StreamReader(stream, Encoding.UTF8);
        return reader.ReadToEnd();
    }
}
