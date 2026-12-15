#!/usr/bin/env python3
"""「どっちが勝つ？」画像（vs.html）用の予想の割合を数える → odds.js（window.XODDS）。

数え方はサイトの大会ページの得票率バー（event.html の voteBar）と同じ：その試合に入っている予想を全部数え、
美食会の3人（app.js の window.BISHOKU）だけ外す（一般の人には見せない＝api.js の hideGroup）。
YouTuber・選手の取り込み分も、一般の人の分も入る。サイトで見える割合と画像の割合が一致する。
12/15 Gaku「人数いらない。ODDSがあればいい」→「パーセントでいい。バーのデザインはサイトのものを踏襲」

使い方: python3 build_odds.py cho6_
出力: window.XODDS = { fight_id: { total: N, by: { fighter_id: 人数 }, who: [{ id, name, pick }] } }
  who（ava＝サイトの顔画像のパス）は動画で予想を公開している人（m_yt_*＝サイトで細い輪が付く人）だけ。一般の人の名前は画像に出さない（割合には入る）
"""
import json, os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(HERE, "..", "..", "site")
prefix = sys.argv[1] if len(sys.argv) > 1 else "cho6_"
cfg = open(os.path.join(SITE, "js", "config.js"), encoding="utf-8").read()
URL = re.search(r"https://[a-z0-9]+\.supabase\.co", cfg).group(0)
KEY = re.search(r"sb_publishable_[A-Za-z0-9_-]+", cfg).group(0)
app = open(os.path.join(SITE, "js", "app.js"), encoding="utf-8").read()
BISHOKU = re.findall(r'"([^"]+)"', re.search(r"window\.BISHOKU\s*=\s*\[([^\]]*)\]", app).group(1))


def rest(path):
    req = urllib.request.Request(f"{URL}/rest/v1/{path}", headers={"apikey": KEY, "Authorization": "Bearer " + KEY})
    return json.load(urllib.request.urlopen(req, timeout=30))


preds = rest(f"predictions?select=member_id,fight_id,winner_id,updated_at&fight_id=like.{prefix}*&order=updated_at.asc")
names = {m["id"]: m["name"] for m in rest("members?select=id,name")}
# 顔はサイトと同じもの（site/data/avatars.json → site/assets/predictors/）。file:// の画像からは fetch できないのでここで埋める
AV = json.load(open(os.path.join(SITE, "data", "avatars.json"), encoding="utf-8"))
odds = {}
for p in preds:
    if p.get("winner_id") and p["member_id"] not in BISHOKU:
        o = odds.setdefault(p["fight_id"], {"total": 0, "by": {}, "who": []})
        o["total"] += 1
        o["by"][p["winner_id"]] = o["by"].get(p["winner_id"], 0) + 1
        if p["member_id"].startswith("m_yt_"):
            o["who"].append({"id": p["member_id"], "name": names.get(p["member_id"], p["member_id"]),
                             "pick": p["winner_id"], "ava": AV.get(p["member_id"])})

with open(os.path.join(HERE, "odds.js"), "w", encoding="utf-8") as fp:
    fp.write("window.XODDS=" + json.dumps(odds, ensure_ascii=False) + ";\n")
print(f"odds: {len(odds)}試合（予想 {sum(o['total'] for o in odds.values())}件・美食会を除く）")
for k in sorted(odds, key=lambda x: int(x.rsplit('_', 1)[-1]) if x.rsplit('_', 1)[-1].isdigit() else 0):
    print(" ", k, odds[k]["total"], odds[k]["by"])
