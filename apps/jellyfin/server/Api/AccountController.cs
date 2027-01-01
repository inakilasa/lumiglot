using System.ComponentModel.DataAnnotations;
using Lumiglot.Jellyfin.Search;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>This person's OpenSubtitles key. It goes in and never comes out.</summary>
[Route("Lumiglot/Account")]
public sealed class AccountController(OpenSubtitles site) : LumiglotControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Set([FromBody] AccountRequest request, CancellationToken token)
    {
        if (UserId == Guid.Empty)
        {
            return NotFound();
        }

        var old = await Accounts.GetAsync(UserId).ConfigureAwait(false);
        var key = string.IsNullOrEmpty(request.Key) ? old?.ApiKey : request.Key;
        try
        {
            if (key is null)
            {
                throw new SearchProblem(SearchProblem.MissingKey);
            }

            var session = string.IsNullOrEmpty(request.Name) || string.IsNullOrEmpty(request.Password)
                ? (key == old?.ApiKey ? old.Token : null)
                : await site.SignInAsync(key, request.Name, request.Password, token).ConfigureAwait(false);
            await Accounts.SetAsync(UserId, new Account(key, session)).ConfigureAwait(false);
            return NoContent();
        }
        catch (SearchProblem problem)
        {
            return StatusCode(StatusCodes.Status409Conflict, problem.Code);
        }
    }

    [HttpPost("Forget")]
    public async Task<IActionResult> Forget()
    {
        if (UserId == Guid.Empty)
        {
            return NotFound();
        }

        await Accounts.SetAsync(UserId, null).ConfigureAwait(false);
        return NoContent();
    }
}

public sealed record AccountRequest(
    [RegularExpression("^[A-Za-z0-9_-]{8,128}$")] string? Key,
    [StringLength(200)] string? Name,
    [StringLength(200)] string? Password);
