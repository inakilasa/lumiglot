using Lumiglot.Jellyfin.Words;
using Microsoft.AspNetCore.Mvc;

namespace Lumiglot.Jellyfin.Api;

/// <summary>The signed-in user's own words.</summary>
public sealed class WordsController(SavedWords words) : LumiglotControllerBase
{
    [HttpGet("Words")]
    public Task<ActionResult<WordList>> All() => ForMeAsync(words.GetAsync);

    [HttpPost("Words")]
    public Task<ActionResult<WordList>> Save([FromBody] SaveRequest request) => ForMeAsync(user => words.SaveAsync(
        user,
        SavedWord.Create(
            Plugin.Settings.SafeStudyLanguage(),
            request.Text,
            request.Meaning ?? string.Empty,
            request.Sentence,
            request.Title,
            request.TimestampMs)));

    [HttpDelete("Words/{id}")]
    public Task<ActionResult<WordList>> Remove([FromRoute] string id) => ForMeAsync(user => words.RemoveAsync(user, id));

    [HttpPost("Known")]
    public Task<ActionResult<WordList>> Known([FromBody] KnownRequest request) =>
        ForMeAsync(user => words.SetKnownAsync(user, request.Key.Trim(), request.Known));

    private async Task<ActionResult<WordList>> ForMeAsync(Func<Guid, Task<WordList>> action) =>
        UserId == Guid.Empty ? Forbid() : await action(UserId).ConfigureAwait(false);
}
