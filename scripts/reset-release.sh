#!/usr/bin/env bash
set -euo pipefail

# Deletes an existing GitHub release and its tag so the release workflow can
# recreate both from scratch. Without this, re-running the workflow would leave
# stale assets and an old tag pointing at an earlier commit.
#
#   GH_TOKEN=... bash scripts/reset-release.sh WindowsOS-v1.0.0
#
# Requires: gh (authenticated through GH_TOKEN), git, and a checkout with an
# origin remote. Exits 0 when there is nothing to delete.

tag="${1:-}"
if [ -z "$tag" ]; then
  echo "Usage: bash scripts/reset-release.sh <tag>" >&2
  exit 1
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "gh CLI not found; it is preinstalled on GitHub-hosted runners" >&2
  exit 1
fi

if gh release view "$tag" >/dev/null 2>&1; then
  echo "Deleting existing release and tag: $tag"
  gh release delete "$tag" --yes --cleanup-tag
elif git ls-remote --exit-code --tags origin "refs/tags/$tag" >/dev/null 2>&1; then
  echo "Deleting leftover tag without a release: $tag"
  git push origin ":refs/tags/$tag"
else
  echo "No existing release or tag for $tag"
fi
