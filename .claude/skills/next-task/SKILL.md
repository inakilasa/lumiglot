---
name: next-task
description: Autonomous loop step. Picks the next unchecked task from docs/ROADMAP.md, implements it on its own branch with tests, verifies, gets review, opens a PR and updates PROGRESS.md. Use when asked to "continue", "next task" or run the roadmap.
---
# Next task procedure

1. Read `PROGRESS.md`. If "Blockers" is not empty, stop and report them.
2. Open `docs/ROADMAP.md`, find the first `- [ ]` task whose dependencies are `[x]`. Read only that milestone section.
3. If the task is marked `HUMAN`, write in PROGRESS.md what the human must do and stop.
4. `git switch main && git switch -c m<N>/<task-id>-<slug>`.
5. Plan: if the task touches >3 files or a public interface, write a 5–10 line plan first (plan mode). Check library APIs with Context7. Use the `researcher` subagent for anything external.
6. Implement in small steps. Tests first for pure logic. Respect CLAUDE.md rules.
7. Run `pnpm verify`. Fix until green. If 2 attempts at the same failure don't work, record it as a blocker and stop (don't spiral).
8. Delegate review: `code-reviewer` always; `security-auditor` if the task touches network, storage, parsing, LLM, extension or CI. Apply fixes, re-run verify.
9. Tick the task `- [x]` in ROADMAP.md. Commit (conventional commit, reference task id). `gh pr create` with the PR template filled (what, why, how tested, screenshots if UI).
10. Overwrite PROGRESS.md: next task, 3–5 bullets of what changed, notes for the next session.
11. If this was the last task of the milestone, add the line `- MILESTONE_DONE: M<N>` under "Blockers" so a human reviews before continuing. Stop.

Never: push to main, merge PRs, add secrets, skip tests to go green, widen scope beyond the task.
