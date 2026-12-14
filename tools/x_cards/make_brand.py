#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Xのヘッダー（1500x500）とサイトの共有カード（OGP 1200x630）を、ロゴ原本から作る。
12/14 Gaku「無料かけなしだけに止めよう。サイトも。」＝添え書きは「無料・賭けなし」だけ（広告なしは言わない）。
ロゴ原本＝Projects/RIZIN/logo/yosou_banzuke_logo_trim.png（公開リポジトリの外）。
使い方: python3 make_brand.py <ロゴ原本> <出力ディレクトリ>
"""
import sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

LOGO, OUT = sys.argv[1], sys.argv[2]
FONT_B = "/System/Library/Fonts/ヒラギノ角ゴシック W8.ttc"
FONT_M = "/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc"
BG = (11, 11, 14, 255); RED = (230, 0, 18, 255); INK = (246, 246, 248, 255); MUTE = (170, 170, 182, 255)
TAG = "熱狂は、予想から。"
SUB = "格闘技の勝敗予想｜無料・賭けなし"

logo = Image.open(LOGO).convert("RGBA")

def base(w, h, cx, cy, rx, ry):
    c = Image.new("RGBA", (w, h), BG)
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(120, 0, 12, 150))
    return Image.alpha_composite(c, glow.filter(ImageFilter.GaussianBlur(min(rx, ry) * 0.55)))

def put_logo(c, cx, top, width):
    s = width / logo.size[0]
    lg = logo.resize((round(logo.size[0] * s), round(logo.size[1] * s)), Image.LANCZOS)
    c.alpha_composite(lg, (round(cx - lg.size[0] / 2), top))
    return top + lg.size[1]

def text_c(c, cx, y, s, font, size, fill):
    f = ImageFont.truetype(font, size); d = ImageDraw.Draw(c)
    w = d.textlength(s, font=f); d.text((cx - w / 2, y), s, font=f, fill=fill)

# OGP 1200x630（中央寄せ・下に赤い帯）
o = base(1200, 630, 600, 300, 520, 300)
y = put_logo(o, 600, 150, 860)
text_c(o, 600, y + 38, TAG, FONT_B, 46, INK)
text_c(o, 600, y + 112, SUB, FONT_M, 26, MUTE)
ImageDraw.Draw(o).rectangle([0, 618, 1200, 630], fill=RED)
o.convert("RGB").save(os.path.join(OUT, "ogp.png"))

# X ヘッダー 1500x500（左下にアイコンが重なる・スマホは上下が切れる＝中央〜右の帯に寄せる）
hd = base(1500, 500, 900, 230, 620, 260)
cx = 930
y = put_logo(hd, cx, 120, 760)
text_c(hd, cx, y + 30, TAG, FONT_B, 42, INK)
text_c(hd, cx, y + 96, "無料・賭けなし", FONT_M, 26, MUTE)
ImageDraw.Draw(hd).rectangle([0, 490, 1500, 500], fill=RED)
hd.convert("RGB").save(os.path.join(OUT, "header.png"))
print("ok")
