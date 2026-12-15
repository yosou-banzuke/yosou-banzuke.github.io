#!/bin/bash
# 独自ドメインへの切り替え（12/15 用意）。使い方：bash tools/switch_domain.sh yosoubanzuke.com
# サイト内の「yosou-banzuke.github.io」を新ドメインに置き換えるだけ。GitHub側の設定（Pages の custom domain）は別。
set -e
D="$1"; [ -n "$D" ] || { echo "ドメインを渡してください"; exit 1; }
cd "$(dirname "$0")/.."
grep -rl "yosou-banzuke.github.io" site tools/x_cards | while read -r f; do sed -i '' "s/yosou-banzuke\.github\.io/$D/g" "$f"; echo "置換: $f"; done
grep -rn "yosou-banzuke.github.io" site tools/x_cards && { echo "残りあり"; exit 1; } || echo "残り0"
