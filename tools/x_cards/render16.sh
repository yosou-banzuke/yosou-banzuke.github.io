#!/bin/bash
# 横長（1280x720＝RIZIN公式の対戦カードと同じ）のX画像を headless Chrome で書き出す。先に build_data.py で data.js を作る。
# 使い方: bash render16.sh <出力ディレクトリ> <名前...>
#   top3 / all / all@<member_id>（その人を目立たせる） / v_<member_id> / howto1〜howto4
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="$1"; shift
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$OUT"
for id in "$@"; do
  case "$id" in
    top3) Q="mode=top3" ;;
    all) Q="mode=all" ;;
    all@*) Q="mode=all&hl=${id#all@}" ;;
    v_*) Q="mode=one&id=${id#v_}" ;;
    howto*) Q="mode=howto&s=${id#howto}" ;;
    *) echo "不明: $id" >&2; continue ;;
  esac
  f="${id//@/_}"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --window-size=1280,720 --force-device-scale-factor=2 --virtual-time-budget=6000 \
    --screenshot="$OUT/$f.png" "file://$DIR/card16.html?$Q" >/dev/null 2>&1
  echo "$OUT/$f.png"
done
