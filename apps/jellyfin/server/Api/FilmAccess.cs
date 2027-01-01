using Jellyfin.Data;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;

namespace Lumiglot.Jellyfin.Api;

/// <summary>What a user may see and change.</summary>
public sealed class FilmAccess(ILibraryManager library, IUserManager users)
{
    /// <summary>Gets a film this user may see.</summary>
    /// <returns>The film, or null.</returns>
    public Video? Find(Guid film, Guid user) => user == Guid.Empty ? null : library.GetItemById<Video>(film, user);

    /// <summary>Everybody in the house shares a film's subtitles: only people who may manage them change them.</summary>
    /// <returns>Whether this user may.</returns>
    public bool MayManage(Guid user) => users.GetUserById(user) is { } found
        && (found.HasPermission(PermissionKind.IsAdministrator) || found.HasPermission(PermissionKind.EnableSubtitleManagement));
}
