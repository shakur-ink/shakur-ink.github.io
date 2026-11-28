#!/usr/bin/env bash
# Re-encodes Higgsfield clips for smooth scroll scrubbing (dense keyframes, no audio, fast start).
# Usage: npm run film -- path/to/film_desktop.mp4 [path/to/film_mobile.mp4]
set -euo pipefail
cd "$(dirname "$0")/.."
out=public/media
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "Usage: npm run film -- desktop.mp4 [mobile.mp4]" >&2
  exit 1
fi
command -v ffmpeg >/dev/null || { echo "ffmpeg is required." >&2; exit 1; }
for input in "$@"; do
  [ -f "$input" ] || { echo "Input not found: $input" >&2; exit 1; }
done
enc() { ffmpeg -loglevel error -y -i "$1" -an -vf "scale=$3:-2,fps=30" -c:v libx264 -preset slow -crf "$4" -pix_fmt yuv420p -g 6 -keyint_min 6 -sc_threshold 0 -movflags +faststart "$out/$2"; echo "→ $out/$2 ($(du -h "$out/$2" | cut -f1))"; }
enc "$1" film.mp4 1280 26
if [ -n "${2:-}" ]; then enc "$2" film-mobile.mp4 720 27; fi
