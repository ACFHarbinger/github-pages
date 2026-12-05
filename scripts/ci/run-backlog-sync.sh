#!/bin/sh
# Sync the roadmap board only when a ProjectV2 id is configured.
# An empty PROJECT_ID used to be passed as a bare `--project-id` flag, and
# argparse exited 2 with "expected one argument".
set -eu
if [ -z "${PROJECT_ID:-}" ]; then
  echo "PROJECT_ID is unset; skipping backlog sync."
  exit 0
fi
if [ -z "${REPO_OWNER:-}" ] || [ -z "${REPO_NAME:-}" ]; then
  echo "REPO_OWNER and REPO_NAME are required when PROJECT_ID is set." >&2
  exit 2
fi
exec uv run --project git python -m git.scripts.sync_backlog \
  --repo-owner "$REPO_OWNER" \
  --repo-name "$REPO_NAME" \
  --project-id "$PROJECT_ID" \
  "$@"
