#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
force=()
if [[ "${1:-}" == "--force" ]]; then
  force=(--force)
elif (($#)); then
  echo "Usage: submission-assets/video/generate-video.sh [--force]" >&2
  exit 2
fi

submission-assets/video/generate-audio.sh
uv run --script submission-assets/video/record_product_scenes.py "${force[@]}"
uv run --script submission-assets/video/video_tools.py "${force[@]}"

printf '\nFinal video: %s\n' "$ROOT/submission-assets/video/final/tabnotes-build-week.mp4"
