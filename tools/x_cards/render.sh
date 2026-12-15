#!/bin/bash
# X投稿用画像を headless Chrome で書き出す。先に build_data.py で data.js を作っておく。
# 使い方: bash render.sh <出力ディレクトリ> <fight_id...>   （"rank" を渡すとランキング画像）
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="$1"; shift
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$OUT"
for id in "$@"; do
  SCALE=1
  if [ "$id" = "top" ] || [ "$id" = "top3" ]; then n=${id#top}; Q="mode=top&n=${n:-3}"; SIZE="1080,1350"; SCALE=2   # 縦長TOP3（規格で3人まで・12/15）
  elif [ "${id#v_}" != "$id" ]; then Q="mode=one2&id=${id#v_}"; SIZE="1080,1350"; SCALE=2                          # 縦長の1人分（v_m_yt_xxx）
  elif [ "$id" = "rank" ]; then Q="mode=rank"; SIZE="1200,675"
  elif [ "${id#m_}" != "$id" ]; then Q="mode=one&id=$id"; SIZE="1200,675"   # 予想者1人の通算（12/15）
  else Q="f=$id"; SIZE="1200,855"; fi
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --window-size=$SIZE --force-device-scale-factor=$SCALE --virtual-time-budget=6000 \
    --screenshot="$OUT/$id.png" "file://$DIR/card.html?$Q" >/dev/null 2>&1
  echo "$OUT/$id.png"
done
