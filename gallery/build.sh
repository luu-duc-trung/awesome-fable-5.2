#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/thumb
cp gallery/{index.html,app.js,style.css} dist/
cp data/works.json dist/
cp -r assets dist/
for file in assets/gifs/*.gif; do
  name="${file##*/}"
  if [[ ! -f "dist/thumb/${name%.gif}.webp" || "$file" -nt "dist/thumb/${name%.gif}.webp" ]]; then
    convert "${file}[0]" -resize '480x320>' -quality 83 "dist/thumb/${name%.gif}.webp"
  fi
done
