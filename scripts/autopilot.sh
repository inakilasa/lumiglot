#!/usr/bin/env bash
# Runs the roadmap task by task in headless mode, one fresh session per task (fresh context = fewer tokens, better results).
# Stops at milestone end or on blockers for human review.
# Run it in a separate git worktree or a devcontainer, never in your main checkout.
# Check flags with `claude --help` for your installed version.
set -euo pipefail
MAX_TASKS="${1:-5}"

for i in $(seq 1 "$MAX_TASKS"); do
  BLOCKERS="$(sed -n '/^## Blockers/,/^## Decisions/p' PROGRESS.md | grep '^- ' | grep -v '^- —$' || true)"
  if [ -n "$BLOCKERS" ]; then
    echo "$BLOCKERS"
    echo "Stopped: blockers or milestone review pending in PROGRESS.md"; exit 0
  fi
  echo "=== Task run $i/$MAX_TASKS ==="
  claude -p "Run the next-task skill." \
    --model sonnet \
    --permission-mode acceptEdits \
    --max-turns 80 \
    --output-format text | tail -n 20
done
