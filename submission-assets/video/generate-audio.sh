#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VIDEO_DIR="$ROOT/submission-assets/video"
AUDIO_DIR="$VIDEO_DIR/audio"
INPUT_DIR="$VIDEO_DIR/tts-input"
MODEL="gemini-2.5-flash-preview-tts"
FORCE=0

usage() {
  cat <<'EOF'
Usage: submission-assets/video/generate-audio.sh [--force]

Generates only missing scene MP3s with podcast.py and Gemini TTS, measures each
scene, and stitches submission-assets/video/audio/narration.mp3.

Delete one scene MP3 to regenerate only that scene, or use --force for all.
Set PODCAST_PY to override podcast.py discovery.
EOF
}

while (($#)); do
  case "$1" in
    --force) FORCE=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

find_podcast() {
  if [[ -n "${PODCAST_PY:-}" && -f "$PODCAST_PY" ]]; then
    printf '%s\n' "$PODCAST_PY"
    return
  fi
  local candidate
  for candidate in \
    "$HOME/code/podcast.py" \
    "$HOME/code/scripts/podcast.py" \
    /home/sanand/code/podcast.py \
    /home/sanand/code/scripts/podcast.py; do
    if [[ -f "$candidate" ]]; then
      printf '%s\n' "$candidate"
      return
    fi
  done
  echo "Cannot find podcast.py. Set PODCAST_PY=/path/to/podcast.py" >&2
  exit 1
}

PODCAST="$(find_podcast)"
# python-dotenv will not replace an environment variable that exists but is empty.
# Unset only that broken inherited state so podcast.py can load its own .env.
if [[ -z "${GEMINI_API_KEY:-}" ]]; then
  unset GEMINI_API_KEY
fi
mkdir -p "$AUDIO_DIR" "$INPUT_DIR"
uv run --script "$VIDEO_DIR/scene_tools.py" render

if ((FORCE)); then
  rm -f "$AUDIO_DIR"/[0-9][0-9]-*.mp3 "$AUDIO_DIR/narration.mp3"
fi

mapfile -t inputs < <(find "$INPUT_DIR" -maxdepth 1 -type f -name '[0-9][0-9]-*.md' | sort)
if ((${#inputs[@]} == 0)); then
  echo "No narrated scene inputs found" >&2
  exit 1
fi

for input in "${inputs[@]}"; do
  stem="$(basename "${input%.md}")"
  output="$AUDIO_DIR/$stem.mp3"
  if [[ -s "$output" ]]; then
    echo "skip $stem.mp3"
    continue
  fi
  echo "generate $stem.mp3"
  (
    cd "$(dirname "$PODCAST")"
    uv run --script "$PODCAST" \
      "$input" \
      --output "$output" \
      --model "$MODEL" \
      --parallel 1
  )
 done

uv run --script "$VIDEO_DIR/scene_tools.py" measure

narration="$AUDIO_DIR/narration.mp3"
rebuild=0
if [[ ! -s "$narration" || "$AUDIO_DIR/concat.txt" -nt "$narration" ]]; then
  rebuild=1
else
  for input in "${inputs[@]}"; do
    scene="$AUDIO_DIR/$(basename "${input%.md}").mp3"
    if [[ "$scene" -nt "$narration" ]]; then
      rebuild=1
      break
    fi
  done
fi

if ((rebuild)); then
  echo "stitch narration.mp3"
  ffmpeg -hide_banner -v error -y \
    -f concat -safe 0 -i "$AUDIO_DIR/concat.txt" \
    -c:a libmp3lame -b:a 16k -ac 1 -ar 22050 \
    "$narration"
else
  echo "skip narration.mp3"
fi

ffprobe -v error -show_entries format=duration \
  -of default=noprint_wrappers=1:nokey=1 "$narration" \
  | awk '{printf "total narration: %.2f seconds\n", $1}'
