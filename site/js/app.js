// 共通UI・スコア計算。
(function () {
  const MEMBER_KEY = "rizin_portal_member";

  // ---------- 公開・シェア ----------
  // スクショが拡散しても辿り着けるよう、カード内に必ずURLを出す（2026-08-31の監査で
  // 「全ページにURLが無く、流入経路がゼロ」だったのを潰すための共通定数）。
  window.SITE_URL = "yosoubanzuke.com";
  window.SITE_URL_FULL = "https://yosoubanzuke.com/";

  // Xへの投稿はWeb Intent（無料・API不要）。画像は添付できないのでスクショ前提。
  window.shareOnX = function (text, url) {
    const u = "https://twitter.com/intent/tweet?text=" +
      encodeURIComponent(text) + "&url=" + encodeURIComponent(url || window.SITE_URL_FULL);
    window.open(u, "_blank", "noopener");
  };
  window.shareButton = function (text, url, label) {
    return `<button class="x-share" onclick='shareOnX(${JSON.stringify(text)},${JSON.stringify(url || "")})'>
      <span class="x-logo">𝕏</span> ${label || "ポストする"}</button>`;
  };

  // ---------- メンバーセッション ----------
  window.getMemberId = () => localStorage.getItem(MEMBER_KEY);
  window.setMemberId = (id) => localStorage.setItem(MEMBER_KEY, id);
  window.clearMemberId = () => localStorage.removeItem(MEMBER_KEY);
  // 旧URL（2026-11-24 まで）からの転送で、前のブラウザで選んでいた名前を引き継ぐ。
  // 転送ページが #me=<member_id> を付けてくる。すでに名前があるブラウザでは上書きしない。
  // 美食会の鍵（#bishoku=…）や #join はそのまま残す。
  (() => {
    const m = /[#&]me=([a-z0-9_]+)/i.exec(location.hash);
    if (!m) return;
    try { if (!getMemberId()) setMemberId(m[1]); } catch (e) { /* 保存できなくても表示は止めない */ }
    const rest = location.hash.replace(/[#&]me=[a-z0-9_]+/i, "").replace(/^&/, "#").replace(/^#$/, "");
    history.replaceState(null, "", location.pathname + location.search + rest);
  })();

  // ---------- スコアリング（ルールの正本・2段に簡素化 2026-08-05） ----------
  // 二段梯子：的中（勝者）→ ピタリ（勝者＋決まり手まで一致）。勝者を外したら不成立。
  // 決まり手＝具体的な決定打（右フック／リアネイキドチョーク等）を1つ。
  //   ・KO/一本決着 → 予想の決定打(technique)とラウンドが結果と一致でピタリ
  //   ・判定決着 → ピタリなし（Gaku確定 2026-11-08「判定はピタリの概念から外そう」）
  // ラウンド・あらます（旧3段目）は廃止。ドロー・無効試合は集計から除外。
  window.kimarite = function (method, technique) {
    // 採点用の「決まり手」キー。判定は"DEC"、それ以外は具体的な決定打(technique)。
    if (method === "DEC") return "DEC";
    return technique || null;  // KO/一本で技を指定していなければ決まり手なし＝的中止まり
  };
  // scope: "event"＝その大会の的中率／"career"＝通算。event_only の試合は event でだけ数える。
  window.scoreFight = function (pred, fight, opts) {
    const scope = (opts && opts.scope) || "event";
    if (fight.cancelled) {  // 中止・延期は集計対象外（勝者を外しても不成立にならない）
      return { counted: false, winnerHit: false, pitari: false };
    }
    if (fight.no_score) {  // 体重超過など＝試合はやるが予想対象外（採点しない）
      return { counted: false, winnerHit: false, pitari: false };
    }
    // キックルール等＝MMAではないので通算の的中率は汚さない。大会内の勝敗率にだけ入れる（Gaku確定）。
    if (fight.event_only && scope === "career") {
      return { counted: false, winnerHit: false, pitari: false };
    }
    if (!fight.winner_id || !fight.result_method) return null; // 結果未確定
    if (fight.result_method === "DRAW" || fight.result_method === "NC") {
      return { counted: false, winnerHit: false, pitari: false };
    }
    const winnerHit = pred.winner_id === fight.winner_id;
    let pitari = false;
    if (winnerHit && fight.result_method !== "DEC") {   // 判定決着はピタリの対象外（2026-11-08）
      const pk = window.kimarite(pred.method, pred.technique);
      const rk = window.kimarite(fight.result_method, fight.result_technique);
      const kimOk = !!(pk && rk && pk === rk);       // 決まり手（決定打）一致
      const roundOk = !!(pred.round && fight.result_round && Number(pred.round) === Number(fight.result_round));
      pitari = kimOk && roundOk;                       // ピタリ＝決まり手＋ラウンド
    }
    return { counted: true, winnerHit, pitari };
  };

  // メンバー×確定試合からランキング行を作る
  window.computeLeaderboard = function (members, fights, predictions, opts) {
    const scope = (opts && opts.scope) || "event";
    const fightById = Object.fromEntries(fights.map(f => [f.id, f]));
    const baseIds = window.rankBase(fights, scope);
    const rows = members.map(m => {
      const row = { member: m, answered: 0, decided: 0, base: 0, hits: 0, pitari: 0 };
      for (const p of predictions.filter(p => p.member_id === m.id)) {
        const f = fightById[p.fight_id];
        if (!f || f.cancelled || f.no_score) continue;  // 中止・体重超過（予想対象外）はカウントしない
        if (f.event_only && scope === "career") continue;  // キック等は通算に入れない
        row.answered += 1;
        const s = window.scoreFight(p, f, { scope });
        if (!s || !s.counted) continue;
        row.decided += 1;
        if (baseIds.has(f.id)) row.base += 1;
        if (s.winnerHit) row.hits += 1;
        if (s.pitari) row.pitari += 1;
      }
      // DBの外の成績（サイト開設前の予想動画の遡り採点）を数字だけ足す。ピタリは持たない
      const x = opts && opts.extra && opts.extra[m.id];
      if (x) { row.answered += x.answered; row.decided += x.decided; row.hits += x.hits; }
      if (scope === "career") row.base = row.decided;   // 通算は数えた試合の全部で規定数をみる
      row.rate = row.decided ? row.hits / row.decided : null;
      return row;
    });
    // 勝敗だけで並べる（Gaku確定・2026-11-07「ピタリを外そう。勝敗だけでランキングを並べたい」）。
    // 旧ポイント制（的中1点＋ピタリ+2点・2026-09-11）は廃止。ピタリは別タブで見る。
    // 大会でも通算でも的中率で並べる（通算＝11/7「パーセンテージで並べ替えて」／大会＝11/9「丸山先生上すぎない？」）。
    // 1大会を当てた数で並べていた頃は、全試合を予想した人が予想した量で上に来ていた（RIZIN.55：丸山先生6/12＝50%が、5/9＝56%の2人より上）。
    // 少ない予想で率が跳ねる人（1試合で1的中＝100%）は、規定数（rankMin）に届いた人の後ろに回す＝ランク外。
    // 美食会の3人は規定数に関わらず載せ、率のとおりの位置に置く（Gaku指示・2026-11-07「丸山先生は必ず入れて」）
    const min = window.rankMin(fights, scope);
    rows.forEach(r => { r.qualified = r.base >= min || window.ALWAYS_RANKED.includes(r.member.id); });
    const byRate = (a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.hits - a.hits;
    rows.sort((a, b) =>
      (b.qualified - a.qualified) || byRate(a, b) ||
      String(a.member.name).localeCompare(String(b.member.name), "ja"));
    return rows;
  };
  // ランクインに要る確定数＝集計範囲で結果の出た試合の半分（切り上げ）。直近（1大会）と大会ページはこの決まり
  // （Gaku 11/9「少ないのにランキング上に行かれても。10試合以上？20試合？いい塩梅へ」）。
  // 固定の数（旧 CAREER_MIN＝8）だと、大会が増えるほど少数の予想で上に来やすくなる。半分なら大会が増えても釣り合う。
  // RIZIN.54〜55 の通算＝36試合→18試合から（2大会だけのストラッサー起一 11/17 は届かない）。大会中は入力した分で数える
  // 通算だけは固定の20試合（12/15 通算を全部の結果にした＝範囲が人ごとに違い「範囲の半分」が決められないため）。
  // 20＝遡り採点を掲載する基準（20試合以上）と同じ数。11/9 の Gaku「10試合？20試合？」の20
  window.CAREER_MIN = 20;
  window.rankMin = function (fights, scope) {
    if (scope === "career") return window.CAREER_MIN;
    return Math.max(1, Math.ceil(window.rankBase(fights, scope).size / 2));
  };
  // 規定数をみる試合＝結果の出た本戦（Gaku 12/30「本戦何戦以上の予想でランキングに載せる？」→「6試合で」＝大晦日は本戦12試合の半分）。
  // 前座は予想しない人が多いので、載る条件からは外す。的中率には今までどおり前座も入る。
  // 前座しか結果が出ていない間は前座の数でみる。12/30より前の大会は当時の決まり（前座も数える）のまま
  const BASE_ALL = ["ev_lm15", "ev_lm16", "ev_lm17", "ev_cho5", "ev_r54"];
  window.rankBase = function (fights, scope) {
    const done = fights.filter(f => { const s = window.scoreFight({}, f, { scope }); return s && s.counted; });
    const main = done.filter(f => f.segment !== "opening" || BASE_ALL.includes(f.event_id));
    return new Set((main.length ? main : done).map(f => f.id));
  };
  // 的中率を「参考値」として小さく扱う基準。確定した予想がこれ未満なら母数が薄い。
  window.RATE_MIN = 4;
  // 美食会の3人は母数に関わらず通算でもランクインさせる（Gaku指示・2026-11-07「丸山先生も入れてあげて」）。
  // 基準は外部の予想者が少数的中で居座るのを防ぐためのもので、仲間をはじくためのものではない。
  // 美食会の3人。予想を書ける条件（LINEの固定リンクで開いたブラウザ）も同じ3人＝SQLの owns_member() と揃える
  window.BISHOKU = ["m_hame", "m_nuki", "m_maruyama"];
  // ---------- 通算＝全部の結果（Gaku確定・2026-12-15「勝敗予想の結果は全て通算にしよう」） ----------
  // 通算＝このサイトの全大会（結果の出た試合）＋サイト開設前の予想動画の遡り採点（data/career/<id>.json）。
  // 戦績ページ（predictor.html）・Xのランキング画像（tools/x_cards/build_data.py）と同じ数え方＝どこで見ても同じ数字。
  // 旧：RANK_FROM＝"ev_r54"（11/8「条件揃えよう」＝RIZIN.54から・遡りは戦績ページだけ）→ 12/15 廃止。
  // 遡りのうち、その人がサイトで予想を数えられている大会（portal_event）の分はサイトの予想を正として足さない（二重に数えない）
  window.loadRetro = async function () {
    try {
      const r = await fetch("data/career/index.json", { cache: "no-cache" });
      const ids = r.ok ? await r.json() : [];
      const list = await Promise.all(ids.map(id =>
        fetch(`data/career/${encodeURIComponent(id)}.json`, { cache: "no-cache" }).then(x => x.ok ? x.json() : null).catch(() => null)));
      return list.filter(Boolean);
    } catch (e) { return []; }
  };
  // 遡りの予想のうち、通算に足すもの。サイトの大会（portal_event）の分は1試合ずつ（portal_fight）サイトの試合に対応させ、
  //  ・その試合にサイトの予想がある → サイトの予想を正として足さない（二重に数えない）
  //  ・サイトに無い試合／サイトで数えない試合（中止・体重超過・キック・無効）→ 足さない（サイトの数え方に揃える）
  //  ・それ以外 → 足す（コラボ回などでサイトが取りこぼした試合を埋める）
  // 旧：サイトにその大会の予想が1件でもあれば、遡りを大会まるごと捨てていた（2026-12-23 修正）
  window.retroKeep = function (picks, liveFights, fById) {
    return (picks || []).filter(x => {
      if (!x.portal_event) return true;
      if (!x.portal_fight || liveFights.has(x.portal_fight)) return false;
      const f = fById[x.portal_fight]; if (!f) return false;
      const s = window.scoreFight({ winner_id: f.winner_id }, f, { scope: "career" });
      return !!(s && s.counted);
    });
  };
  // computeLeaderboard の opts.extra に渡す形（member_id → { answered, decided, hits }）。ピタリは遡りに無い
  window.retroExtra = function (retro, fights, predictions) {
    const fById = Object.fromEntries(fights.map(f => [f.id, f]));
    const liveF = {};
    for (const p of predictions) {
      const f = fById[p.fight_id]; if (!f) continue;
      const s = window.scoreFight(p, f, { scope: "career" });
      if (s && s.counted) (liveF[p.member_id] ||= new Set()).add(f.id);
    }
    const out = {};
    for (const C of retro || []) {
      const ps = window.retroKeep(C.picks, liveF[C.member_id] || new Set(), fById);
      if (ps.length) out[C.member_id] = { answered: ps.length, decided: ps.length, hits: ps.filter(x => x.hit).length };
    }
    return out;
  };
  // ランキングにだけ出さない予想者。予想は大会ページと戦績ページにそのまま残す（Gaku指示・2026-11-07）
  //  - 鶴屋怜：「鶴屋はずそう」＝9試合7的中で通算1位に来たため
  //  - 斎藤裕：「勝敗予想しない方針に変わったように見受けられるなら抜く。不公平じゃん？」
  //    RIZIN.54までは「勝敗予想」、超RIZIN.5から「展開予想」。RIZIN.55（nkdSWqhsDYs）は注目カードだけで勝者を言わない（「五分五分」）
  //  - 久保優太：「久保はずそう」＝自分の勝敗予想はLANDMARK 15（2026-07）が最後で、以降は直前解説だけ
  // ★ランキングに載せる予想者（YouTuber・格闘家）は名簿で決める（Gaku 12/23「ランキングに載せる人と、各試合の勝敗に載せる人は分けて。
  // 裏で計測していいけど、ランキングに載せると情報量が多すぎる」）。名簿に無い動画の予想者は、ランキング（ランク外の一覧も）と
  // グループの候補に出さない。予想そのものは各試合の下（みんなの予想・割合）に残る。登録した一般の人と美食会はこれまでどおり。
  // 名簿＝Gakuが選んだ11人（12/23 ジョビン向け素材と同じ顔ぶれ）＋金原正徳（12/23「ランキングに組み込まないと」）＋伊澤星花（12/23）。北方・細川・久保優太・斎藤裕は載せない／格闘キャストは「また今度」（取り込みは済み・裏で計測・12/23）
  window.RANKED_YT = new Set([
    "m_yt_922c02ef", "m_yt_mmavoyagegi", "m_yt_b91a384d", "m_yt_ogichannel", "m_yt_yusukeyachi", "m_yt_shintaroishiwatari",
    "m_yt_kyomaakimoto", "m_yt_kawajiri", "m_yt_shinyaaoki", "m_yt_kyojihoriguchi", "m_yt_inoue_yusaku", "m_yt_kaneharamasanorinoki", "m_yt_seikaizawacoro",
  ]);
  // 予想ページ（大会ページの「みんなの予想」と割合）にだけ出す人。ランキング・予想カードの画像には出さない
  // （12/31 Gaku「ランキングには加えなくていいけど、インフルエンサーの予想他に取れてるのあったら、予想ページにのみ公開」「数が欲しいのと、比較対象が欲しい」）
  window.EVENT_ONLY_YT = new Set(["m_yt_ihara_ryotaro", "m_yt_king_reina", "m_yt_murata_shoichi", "m_yt_takagi_ryo", "m_yt_shinryu_makoto", "m_yt_matsushima_koyomi"]);
  // 以前の「ランキングにだけ出さない人」の一覧と同じ使い方（RANK_HIDDEN.includes(id)）で、名簿の外の動画予想者を外す
  window.RANK_HIDDEN = { includes: (id) => /^m_yt_/.test(String(id || "")) && !window.RANKED_YT.has(id) };
  // 美食会は特別グループ。一般の人の画面には出さない（Gaku 11/11「表からは美食会の要素を消して。一般客の動線に美食会がいないか」
  // 「一般ランキングにはハメ太郎はいてもいい」）。美食会の名前を選んでいるブラウザ＝3人が見ている時だけ、常時掲載・上に固定・予想まとめを出す。
  // 一般の人には規定数どおり＝実力でランクインした時だけ載る
  window.isBishokuViewer = () => window.BISHOKU.includes(getMemberId() || "");
  Object.defineProperty(window, "ALWAYS_RANKED", { configurable: true, get: () => window.isBishokuViewer() ? window.BISHOKU : [] });
  // 美食会は予想0件の範囲でも必ず載せる（Gaku指示・2026-11-07「丸山先生は必ず入れて」）。qualified は computeLeaderboard が付ける
  window.isRanked = function (row) {
    return !!row.qualified || !!(row.member && window.ALWAYS_RANKED.includes(row.member.id));
  };

  // ---------- 自分で選ぶランキング（グループ・2026-11-09） ----------
  // 12/31 Gaku「フォロー機能いらない」＝画面からフォローを全部外した（端末に残っている follow の値は消さずに持っておくだけ）
  // Gaku 11/9「ランキングを載せられる人を自分で選べる仕組み。フォローの仕組み。自分だけのランキング他作れる。
  // 友達でもインフルエンサーでも…全く関係のないランキングも作る。初めは総合」。
  // ・最初に開くのは今までどおり総合（全員）。自分で作った顔ぶれは選んだ時だけ
  // ・グループ＝選んだ人だけ（自分を入れなくてよい）
  // ・保存はこの端末（localStorage）。顔ぶれはリンク（ranking.html?l=名前&m=id,id）にも入れるので、
  //   LINEで送ればどの端末でも同じ順位表が開き、Safariが7日でデータを消してもリンクから戻せる。
  //   名前に紐づけたDB保存は後回し（要SQL）
  // ・順位の決まり（rankMin・美食会は常に掲載・ランク外）は総合と同じ。ランキングに出さない人（RANK_HIDDEN）は選ぶ候補にも出さない
  const RL_KEY = "yb_rank_lists_v1";
  const idOk = (x) => typeof x === "string" && /^m_[A-Za-z0-9_]{1,40}$/.test(x);
  const uniq = (a) => [...new Set(a)];
  window.RankLists = {
    MAX: 100,
    load() {
      let d = null;
      try { d = JSON.parse(localStorage.getItem(RL_KEY) || "null"); } catch (e) { d = null; }
      d = d && typeof d === "object" ? d : {};
      return {
        follow: Array.isArray(d.follow) ? uniq(d.follow.filter(idOk)) : [],
        lists: Array.isArray(d.lists) ? d.lists.filter(l => l && typeof l.id === "string" && /^l[a-z0-9]{1,16}$/.test(l.id))
          .map(l => ({ id: l.id, name: window.RankLists.cleanName(l.name), m: uniq((l.m || []).filter(idOk)) })) : [],
      };
    },
    save(d) { try { localStorage.setItem(RL_KEY, JSON.stringify(d)); return true; } catch (e) { return false; } },
    cleanName(s) { return String(s || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 20) || "マイグループ"; },
    // 新規は id を作って返す。保存できなければ null
    saveList(list) {
      const d = this.load();
      const l = { id: list.id || "l" + Date.now().toString(36), name: this.cleanName(list.name), m: uniq((list.m || []).filter(idOk)).slice(0, this.MAX) };
      const i = d.lists.findIndex(x => x.id === l.id);
      if (i >= 0) d.lists[i] = l; else d.lists.push(l);
      return this.save(d) ? l.id : null;
    },
    removeList(id) { const d = this.load(); d.lists = d.lists.filter(x => x.id !== id); return this.save(d); },
    // 共有リンク（?l=名前&m=id,id）。ranking.html からの相対
    link(name, ids, extra) {
      const u = new URL("ranking.html", location.href);
      u.search = "";
      if (extra) for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
      u.searchParams.set("l", this.cleanName(name));
      u.searchParams.set("m", ids.filter(idOk).join(","));
      return u.toString().replace(/%2C/g, ",");
    },
    fromQuery() {
      const p = new URLSearchParams(location.search);
      const m = uniq((p.get("m") || "").split(",").filter(idOk)).slice(0, this.MAX);
      return m.length ? { name: this.cleanName(p.get("l")), m } : null;
    },
  };
  // 画面下に一言だけ出す（リンクをコピーした等）
  window.flashMsg = function (text) {
    let el = document.getElementById("flash-msg");
    if (!el) { el = document.createElement("div"); el.id = "flash-msg"; el.className = "flash-msg"; document.body.appendChild(el); }
    el.textContent = text;
    el.classList.add("on");
    clearTimeout(window._flashT);
    window._flashT = setTimeout(() => el.classList.remove("on"), 2200);
  };
  // リンクを送る：スマホは共有シート（LINE等）、無ければコピー
  window.sendLink = async function (url, title) {
    try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(url); window.flashMsg("リンクをコピーしました"); }
    catch (e) { window.prompt("このリンクを送ってください", url); }
  };

  // ---------- 順位表（ranking.html・event.html の「この大会の成績」・TOPの「いまの番付」で共用） ----------
  // Gaku 11/8「1−5、6−10位で上部2列／11−15、16−20位で下部2列」＝2列・塊ごとに縦に流す。11/9 大会ページも同じ形に
  // 同じ成績は同じ順位（1,1,3…）
  window.rankOf = function (list, i, same) {
    let j = i;
    while (j > 0 && same(list[j - 1], list[i])) j--;
    return j + 1;
  };
  // 的中率が競ったら小数点まで出す（Gaku指示・2026-11-07「せったときは小数点まで」）。
  // 隣り合う行が同じ整数の%に丸まるのに率は違う、という並びだけ、違いが見える桁（最大2桁）まで出す
  // 12/23 Gaku：ランキングの的中率は全員「小数1桁」にそろえる（.0 も書く＝桁がそろって見やすい・画像と同じ表記）。
  // 1桁で同じに見えるのに率が違う並びだけ、2桁まで出す
  window.rateLabels = function (rows) {
    const pct = r => r.rate === null ? null : (r.rate * 100).toFixed(1);
    const out = rows.map(r => r.rate === null ? window.fmtRate(r.rate) : `${(r.rate * 100).toFixed(1)}%`);
    for (let i = 0; i < rows.length; ) {
      let j = i + 1;
      while (j < rows.length && pct(rows[i]) !== null && pct(rows[j]) === pct(rows[i])) j++;
      const grp = rows.slice(i, j);
      const n = new Set(grp.map(r => r.rate)).size;
      if (n > 1) {
        let d = 2;
        while (d < 2 && new Set(grp.map(r => (r.rate * 100).toFixed(d))).size < n) d++;
        grp.forEach((r, k) => { out[i + k] = `${(r.rate * 100).toFixed(d)}%`; });
      }
      i = j;
    }
    return out;
  };
  // 1/1 Gaku「パーセントの方を目立たせたいし、なんかデザインが微妙」→ OK済みのXの順位画像と同じ並びにした：
  // 的中率をいちばん大きい斜めの数字に、的中数は小さく。3位までは1段に1人で大きく、4位からは2列（塊は5段ずつ・縦に流す）。
  // 同じ順位の人を大きい行と小さい行に分けない（3位までが6人以上なら、大きい行は1つ上の順位まで）。
  // tail＝最後に足す1マス（TOPの「あなた」の席）
  window.rankGrid = function (rows, tail = "") {
    if (!rows.length) return `<div class="rk-empty">まだ結果の出た予想がありません</div>`;
    const same = (a, b) => a.hits === b.hits && a.decided === b.decided;
    const rl = window.rateLabels(rows);
    const rk = rows.map((r, i) => r.rate === null ? null : window.rankOf(rows, i, same));
    let big = 0;
    for (const k of [1, 2, 3]) { const n = rk.filter(x => x !== null && x <= k).length; if (n <= 5) big = n; }
    const cell = (r, i) => `<div class="rk-cell${i < big ? " big" : ""}${rk[i] === 1 ? " top" : ""}">
            <b class="lb-rank">${rk[i] ?? "—"}</b>${window.avatarHTML(r.member, "lb-ava")}
            <a class="lb-name" href="predictor.html?id=${esc(r.member.id)}">${esc(r.member.name)}</a>
            <span class="lb-of">${i < big ? `${r.decided}試合中${r.hits}` : `${r.hits}/${r.decided}`}</span>
            <b class="lb-rate${r.decided < window.RATE_MIN ? " thin" : ""}">${rl[i].replace("%", "<small>%</small>")}</b>
          </div>`;
    const all = rows.map(cell), rest = all.slice(big);
    if (tail) rest.push(tail);
    const blocks = [];
    for (let i = 0; i < rest.length; i += 10) {
      const c = rest.slice(i, i + 10);
      blocks.push(`<div class="rk-blk" style="grid-template-rows:repeat(${Math.ceil(c.length / 2)},auto)">${c.join("")}</div>`);
    }
    return `<div class="rk-grid">${big ? `<div class="rk-bigs">${all.slice(0, big).join("")}</div>` : ""}${blocks.join("")}</div>`;
  };
  // ランク外（規定数に届かない人）も2列に詰める
  window.unrankedGrid = function (rows, min, label) {
    if (!rows.length) return "";
    // ランクインに近い順（あと何試合が少ない順）。率の順だと1試合1的中の人が先頭に来て、あと1試合の人が埋もれる
    const near = [...rows].sort((a, b) => b.base - a.base || (b.rate ?? -1) - (a.rate ?? -1) ||
      String(a.member.name).localeCompare(String(b.member.name), "ja"));
    return `<div class="rk-unranked">
        <div class="rk-un-ttl">ランク外（${esc(label)}${min}試合からランクイン）</div>
        <div class="rk-un-grid">${near.map(r => `<div class="rk-un-cell"><span class="nm">${esc(r.member.name)}</span>
          <span class="rk-un-n">${r.hits}/${r.decided}<b>あと${min - r.base}</b></span></div>`).join("")}</div>
      </div>`;
  };
  // 長い名前は欄に収まるまで字を小さくする（…で切らない・最小10px）。大きい行と小さい行で元の字の大きさが違うので、そこから下げる
  // 幅は小数まで測る（scrollWidth は整数に丸まるので、1px未満のはみ出しを見落として「…」で切れた・1/1）
  window.fitText = function (sel, root) {
    const w = a => a.getBoundingClientRect().width;
    const run = () => {
      const els = [...(root || document).querySelectorAll(sel)];
      els.forEach(a => { a.style.fontSize = ""; });
      const one = els.filter(a => getComputedStyle(a).whiteSpace === "nowrap");
      const room = one.map(w);
      one.forEach(a => { a.style.width = "max-content"; });
      const need = one.map(w);
      one.forEach((a, i) => {
        a.style.width = "";
        if (!room[i] || need[i] <= room[i]) return;
        const px = Math.floor(parseFloat(getComputedStyle(a).fontSize) * (room[i] - .5) / need[i] * 2) / 2;
        a.style.fontSize = `${Math.max(10, px)}px`;
      });
    };
    run();
    document.fonts.ready.then(run);
  };
  window.fitRankNames = (root) => window.fitText(".rk-cell .lb-name", root);

  // ---------- 共通ヘッダー ----------
  // 右上の自分の名前の札＝自分の色だけを渡す（質感は CSS の .member-chip。字はいつも白・寮の縁は使わない＝11/8 作り直し）
  const chipPaint = (m) => {
    const c = /^#[0-9a-f]{6}$/i.test(m?.color || "") ? m.color : "#555555";
    return `" style="--c:${c}`;
  };
  // ---------- 名前の決まり（新規登録と名前の変更で共通・12/31 index.html から移した） ----------
  // 名前のかぶり・なりすましを弾く（Gaku 11/10「名前のかぶりは使用されてますみたいな感じに」）。
  // 比べるのは「見た目が同じ名前」：全角半角・大文字小文字・空白・中黒の違いは同じ名前とみなす。
  // DB側にも同じ決まりがある（supabase/migrations/2026-11-10_member_name_unique.sql）。ここは先回りして知らせるため
  window.nameKey = (s) => String(s || "").normalize("NFKC").replace(/[\s・]/g, "").toLowerCase();
  // 字数制限（Gaku 11/10）：全角1・半角0.5で数えて8まで。スマホ幅のランキングの名前欄に切れずに収まる長さ
  const nameWidth = (s) => { const t = String(s || ""); return t.length - (t.match(/[ -~\uFF61-\uFF9F]/g) || []).length / 2; };
  window.nameProblem = function (name, taken) {
    if (!name) return "ニックネームを入れてください";
    if (nameWidth(name) > 8) return "名前は全角8文字（半角16文字）までです";
    if (/予想番付|運営|管理人|公式/.test(name.normalize("NFKC"))) return "「予想番付」「運営」「管理人」「公式」を含む名前は使えません";
    if (taken && taken.has(window.nameKey(name))) return "この名前は使われています。別の名前にしてください";
    return "";
  };

  window.renderHeader = async function (active) {
    // 名前を選び直したら（index.html はページ遷移せずに再描画する）その名前で確かめ直す
    const claimKey = getMemberId() || "";
    if (window._claimedFor !== claimKey) { window._claimedFor = claimKey; window.CLAIM_PROMISE = window.claimMyMember(); }
    setTimeout(() => window.showNoticeIfAny && window.showNoticeIfAny(), 400);
    window.renderFooter();
    const el = document.getElementById("app-header");
    if (!el) return;
    let memberName = "", me = null;
    const mid = getMemberId();
    if (mid) {
      const members = await DB.listMembers();
      const m = members.find(x => x.id === mid);
      if (m) { memberName = m.name; me = m; } else clearMemberId();
    }
    const link = (href, label, key) =>
      `<a href="${href}" class="nav-link${active === key ? " active" : ""}">${label}</a>`;
    el.innerHTML = `
      <div class="header-inner${memberName ? "" : " guest"}">
        <a class="brand" href="index.html"><img src="assets/logo/yosou_banzuke.png" alt="予想番付" width="360" height="82"></a>
        <nav>
          ${link("index.html", "大会", "home")}
          ${link("ranking.html", "ランキング", "ranking")}
          ${link("fighter.html", "選手", "fighter")}
        </nav>
        <div class="header-right">
          ${window.IS_DEMO ? '<span class="demo-badge">デモ</span>' : ""}
          ${memberName
            // 名前の札＝自分のページへ（Gaku 11/18「ログインした人は自分の名前…自分のプロフィールも簡単に見れる」）。切替・ログアウトは自分のページの中へ
            ? `<a class="member-chip${chipPaint(me)}" href="predictor.html?id=${encodeURIComponent(mid)}" title="自分のページ">${esc(memberName)}</a>`
            // まだ名前の無い人＝ログインと新規登録（Gaku 11/18「右上にログインと新規登録ボタン」）。新規登録は TOP の名前の欄へ
            : `<a class="hdr-btn ghost" href="index.html#login">ログイン</a><a class="hdr-btn" href="index.html#join">新規登録</a>`}
        </div>
      </div>`;
  };

  // ---------- いちばん下の案内（12/9 公開：利用規約・プライバシー・お問い合わせ／12/15 Gaku「スクショなども自由とサイト内どこかに」） ----------
  // 全ページ共通。管理画面には出さない
  window.renderFooter = function () {
    if (document.getElementById("site-foot") || /admin\.html$/.test(location.pathname)) return;
    const f = document.createElement("footer");
    f.id = "site-foot"; f.className = "site-foot";
    f.innerHTML = `<nav><a href="philosophy.html">予想番付について</a><a href="terms.html">利用規約</a><a href="privacy.html">プライバシー</a><a href="contact.html">お問い合わせ</a></nav>
      <p class="sf-free">スクショ・画像・数字は、動画・サムネ・SNS投稿などに自由に使ってください。連絡はいりません（<a href="terms.html#free">くわしく</a>）。</p>
      <p>非公式のファンサイトです。RIZIN FIGHTING FEDERATION・選手・所属先とは関係ありません。</p>
      <p class="sf-c">© 予想番付 運営</p>`;
    document.body.appendChild(f);
  };

  // ---------- 小道具 ----------
  window.esc = (s) => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  window.qp = (k) => new URLSearchParams(location.search).get(k);
  // 大会名を「主題｜副題」に分ける＝番号の後ろの空白で切る（超RIZIN.6 師走の尾張名古屋下剋上祭り → 超RIZIN.6｜師走の…）。
  // 主題だけ大きく、副題は小さく添える（Gaku 11/8「超RIZIN.6だけ大きくてサブタイトルは小さく」）。番号の無い名前は切らない
  window.evParts = (name) => { const m = /^(.*?\d+)\s+(.+)$/.exec(name || ""); return m ? [m[1], m[2]] : [name || "", ""]; };
  // 大会の系統（Gaku 11/8）：ナンバーシリーズ＝赤／LANDMARK＝緑／超RIZIN＝金。大会カードの煙と大会名の差し色に使う。
  // 名前で分ける＝id は当てにしない（RIZIN.55 の id は ev_lm17）
  window.evSeries = (name) => /超RIZIN/.test(name || "") ? "cho" : /LANDMARK/i.test(name || "") ? "lm" : "num";
  // 大会名に系統の差し色（Gaku 11/8「ナンバー部分は赤、LANDMARKの文字は緑、超の文字は金」）。番号を赤くするのはナンバーシリーズだけ
  window.evNameHTML = (name) => {
    const s = esc(name), k = evSeries(name);
    if (k === "cho") return s.replace("超", `<span class="evn cho">超</span>`);
    if (k === "lm") return s.replace(/LANDMARK/i, (w) => `<span class="evn lm">${w}</span>`);
    return s.replace(/(\d+)(?!.*\d)/, `<span class="evn num">$1</span>`);
  };
  // 選手名は「・」の所でだけ折り返す（「ラジャブアリ・シェ｜イドゥラエフ」と語の途中で割れた・Gaku指摘11/7）。
  // .fnm が仮名・漢字の途中での改行を止め、<wbr> が「・」の後ろにだけ改行の候補を置く。1語が欄より長い時だけ最後の手段で割る
  // 「・」の無い名前（松尾クリスチャンアキラ）は漢字とカタカナの境目を候補にする＝姓と名の間で折れる
  window.fnm = (s) => `<span class="fnm">${esc(s).split("・").join("・<wbr>")
    .replace(/([\u4E00-\u9FFF々])(?=[\u30A1-\u30FA])|([\u30A1-\u30FA])(?=[\u4E00-\u9FFF々])/g, "$1$2<wbr>")}</span>`;

  // 外部予想者のチャンネルロゴ（tools/fetch_avatars.py が data/avatars.json と assets/predictors/ を作る）。
  // ロゴの無い人（美食会・ゲスト出演）は色付きの丸に頭文字。各ページは描画前に AVATARS_READY を待つ
  window.AVATARS = {};
  window.AVATARS_READY = fetch("data/avatars.json", { cache: "no-cache" })
    .then(r => r.ok ? r.json() : {}).then(a => { window.AVATARS = a; }).catch(() => {});
  // 動画で予想を公開している予想者（is_curated・m_yt_*）には ava-pub を付けて、アイコンの外に細い輪を出す（Gaku 11/17）。
  // 呼び出し側が {id,name,color} だけ渡すページ（predictor.html）もあるので、id の接頭辞でも判定する
  window.isPublicPredictor = (m) => !!(m && (m.is_curated || String(m.id || "").startsWith("m_yt_")));
  // 一般の人が自分のページで上げたアイコン（12/23）＝members.avatar_url。DBの制約と同じく、avatars の公開URL以外は使わない
  const AVATAR_BASE = `${(window.PORTAL_CONFIG || {}).SUPABASE_URL}/storage/v1/object/public/avatars/`;
  window.ownAvatarURL = (m) => m && typeof m.avatar_url === "string" && m.avatar_url.startsWith(AVATAR_BASE) ? m.avatar_url : null;
  window.avatarHTML = (m, cls = "ava") => {
    if (window.isPublicPredictor(m)) cls += " ava-pub";
    const src = m && (window.AVATARS[m.id] || window.ownAvatarURL(m));
    if (src) return `<img class="${cls} ava-img" src="${esc(src)}" alt="" loading="lazy">`;
    const ini = String(m?.name || "?").trim().slice(0, 1);
    const c = /^#[0-9a-f]{6}$/i.test(m?.color || "") ? m.color : "#555555";
    const t = memberSeed(m?.id).trim, shp = { square: " sq", triangle: " tri" }[memberSeed(m?.id).shape] || "";
    return `<span class="${cls} mav${isLightColor(c) ? " lt" : ""}${t ? " trim" : ""}${shp}" style="--c:${c}${t ? `;--t:${t}` : ""}"><i>${esc(ini)}</i></span>`;
  };
  // 縁と字の色（美食会3人＝寮の配色：ハメ＝深紅×金・抜き＝深緑×銀・丸山＝琥珀×黄〔11/8「Eで丸アイコンのふきを他の文字同様何色かでふんわり囲もう」・塗りの黄は字が沈むので琥珀へ、黄は縁へ〕）と形（抜き太郎＝正方形・Gaku指定11/7／ハメ太郎＝三角形・11/8）。
  // 正本は demo-data.js の members[].trim / shape
  window.memberSeed = (id) => ((window.DEMO_SEED && window.DEMO_SEED.members) || []).find(x => x.id === id) || {};
  // 塗りが明るい（金など）なら黒字。相対輝度 > .4（bishoku_summary.js の light と同じ判定）
  window.isLightColor = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)
    .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0) > .4;
  window.fmtDate = (d) => {
    if (!d) return "";
    const dt = new Date(d + (d.length === 10 ? "T00:00:00" : ""));
    return `${dt.getFullYear()}.${dt.getMonth() + 1}.${dt.getDate()}（${"日月火水木金土"[dt.getDay()]}）`;
  };
  window.fmtRate = (r) => r === null || r === undefined ? "—" : `${Math.round(r * 100)}%`;

  // 契約体重（kg表記）→ RIZIN階級名。カードの weight_class は "61.0kg" のような数値で入る。
  const WEIGHT_CLASSES = [
    { kg: 49, name: "女子スーパーアトム級" },
    { kg: 52, name: "女子フライ級" },
    { kg: 57, name: "フライ級" },
    { kg: 61, name: "バンタム級" },
    { kg: 66, name: "フェザー級" },
    { kg: 71, name: "ライト級" },
    { kg: 77, name: "ウェルター級" },
    { kg: 84, name: "ミドル級" },
    { kg: 93, name: "ライトヘビー級" },
    { kg: 120, name: "ヘビー級" },
  ];
  // 表示順は軽い順ではなく「男子 → 女子 → 契約体重」（Gaku方針・2026-07-20）
  window.WEIGHT_ORDER = [
    "フライ級", "バンタム級", "フェザー級", "ライト級",
    "ウェルター級", "ミドル級", "ライトヘビー級", "ヘビー級",
    "女子スーパーアトム級", "女子フライ級",
    "契約体重", "階級未設定",
  ];
  window.weightClassName = (wc) => {
    if (!wc) return "階級未設定";
    const kg = parseFloat(String(wc));
    if (isNaN(kg)) return "階級未設定";
    const hit = WEIGHT_CLASSES.find(w => w.kg === kg);
    // 規定階級に一致しない数値＝キャッチウェイト（契約体重）
    return hit ? hit.name : "契約体重";
  };
  // RIZINの現王者だけを頂点に置く。五輪メダルや他団体の過去王座は対象外。
  window.isChampion = (f) => !!f.belt && /RIZIN/.test(f.belt) && /王者|王座/.test(f.belt);
  // 王者はこのポータルの大会に出ていないことがあり、試合から階級を引けない。
  // その場合は belt の「RIZINフェザー級王者」から階級名を取る（列を増やさずに済む）。
  window.weightFromBelt = (f) => {
    const m = /RIZIN\s*(女子)?\s*([ぁ-んァ-ヶ一-龠ー]+?級)/.exec(f.belt || "");
    if (!m) return "";
    const name = (m[1] || "") + m[2];
    return WEIGHT_ORDER.includes(name) ? name : "";
  };

  // 年齢は生年月日から毎回計算する。数値を直書きすると誕生日を跨いだ瞬間に嘘になるため。
  window.ageText = (birth) => {
    if (!birth) return "";
    const b = new Date(birth + (birth.length === 10 ? "T00:00:00" : ""));
    if (isNaN(b)) return "";
    const now = new Date();
    let age = now.getFullYear() - b.getFullYear();
    const beforeBirthday =
      now.getMonth() < b.getMonth() ||
      (now.getMonth() === b.getMonth() && now.getDate() < b.getDate());
    if (beforeBirthday) age--;
    return `${age}歳（${b.getFullYear()}.${b.getMonth() + 1}.${b.getDate()}）`;
  };

  // 大会の状態：before_open（受付開始前。受付はカード発表から＝ふだんは open_at を入れない・12/31 Gaku）→ open（受付中）→ locked（締切・結果待ち）→ finished（結果発表済み）
  // no_deadline=true の大会は締切なし。常に受付中（オープンブック：みんなの予想も常時公開）
  window.eventPhase = (ev) => {
    if (ev.status === "finished") return "finished";
    if (ev.no_deadline) return "open";
    const now = new Date();
    if (new Date(ev.lock_at) <= now) return "locked";
    if (ev.open_at && new Date(ev.open_at) > now) return "before_open";
    return "open";
  };
  window.isLocked = (ev) => eventPhase(ev) === "locked" || eventPhase(ev) === "finished";
  // オープンブック＝受付中でも全員の予想を公開する（締切なし大会）
  window.isOpenBook = (ev) => !!ev.no_deadline && ev.status !== "finished";
  window.PHASE_LABEL = {
    before_open: "まもなく予想開始",
    open: "予想受付中",
    locked: "締切済み・試合待ち",
    finished: "結果発表",
  };

  // 大会当日までの日数（当日は0）
  window.daysToEvent = (ev) => {
    if (!ev.event_date) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const d = new Date(ev.event_date + "T00:00:00");
    return Math.round((d - today) / 86400000);
  };

  // カウントダウンタイマー。elに「1日と 05:12:44」形式で毎秒描画する
  window.startCountdown = function (el, targetIso, onExpire) {
    function tick() {
      const ms = new Date(targetIso) - new Date();
      if (ms <= 0) {
        el.textContent = "00:00:00";
        clearInterval(el._cd);
        if (onExpire) onExpire();
        return;
      }
      const d = Math.floor(ms / 86400000);
      const h = String(Math.floor((ms % 86400000) / 3600000)).padStart(2, "0");
      const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0");
      const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
      el.innerHTML = (d > 0 ? `${d}<small>日</small> ` : "") + `${h}:${m}:${s}`;
    }
    clearInterval(el._cd);
    tick();
    el._cd = setInterval(tick, 1000);
  };
  // 日付は「11.8」を大きく、年と曜日を小さく上に（大会タブのカードと大会ページの見出しで共用）
  window.dateBlock = (d) => {
    if (!d) return "";
    const dt = new Date(d + "T00:00:00");
    return `<div class="edate"><small>${dt.getFullYear()} ${["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][dt.getDay()]}</small><b>${dt.getMonth() + 1}.${dt.getDate()}</b></div>`;
  };
  // 予想した数＝試合数ぶんの目盛り。入れた分だけ赤く埋まる。全部入れたら「✓ 予想」（大会タブと大会ページの帯で共用）
  window.progBlock = (n, total) => !total ? "" : `
          <div class="eprog${n >= total ? " full" : ""}">
            <span class="ep-k">予想</span>
            <span class="ep-bar">${Array.from({ length: total }, (_, i) => `<i${i < n ? ` class="on"` : ""}></i>`).join("")}</span>
            <span class="ep-n"><b>${Math.min(n, total)}</b>/${total}</span>
          </div>`;
  // 出身地(origin)→国旗絵文字。部分一致で引く。ダゲスタン等はロシア国旗。
  const FLAGS = [
    ["日本", "🇯🇵"], ["韓国", "🇰🇷"], ["中国", "🇨🇳"], ["ブラジル", "🇧🇷"],
    ["キルギス", "🇰🇬"], ["カザフ", "🇰🇿"], ["ウズベキ", "🇺🇿"], ["アゼルバイジャン", "🇦🇿"],
    ["ダゲスタン", "🇷🇺"], ["ロシア", "🇷🇺"], ["アメリカ", "🇺🇸"], ["タジキスタン", "🇹🇯"],
    ["チェコ", "🇨🇿"], ["アンゴラ", "🇦🇴"], ["ジョージア", "🇬🇪"], ["アルメニア", "🇦🇲"],
    ["モンゴル", "🇲🇳"], ["タイ", "🇹🇭"], ["フィリピン", "🇵🇭"], ["オーストラリア", "🇦🇺"],
    ["イギリス", "🇬🇧"], ["フランス", "🇫🇷"], ["カナダ", "🇨🇦"], ["ニュージーランド", "🇳🇿"],
  ];
  window.flagOf = (origin) => {
    if (!origin) return "";
    for (const [k, f] of FLAGS) if (origin.includes(k)) return f;
    return "";
  };

  // 大会の途中は、開いたままのページにも新しい結果を届ける（12/31 Gaku「答え合わせ更新されてない」＝開き直すまで古いままだった）。
  // 1分ごと＋画面に戻ってきた時に結果だけを軽く読み、変わっていたら onChange。見ていない間は読まない
  window.watchResults = function (ev, fights, onChange) {
    if (!ev || !DB.listResults || eventPhase(ev) !== "locked" || window._watching) return;
    window._watching = true;
    const sig = (fs) => fs.map(f => [f.id, f.winner_id, f.result_method, f.result_round, f.result_technique, !!f.no_score, !!f.cancelled].join()).sort().join("|");
    let last = sig(fights), busy = false, at = Date.now();
    const look = async () => {
      if (document.hidden || busy) return;
      busy = true; at = Date.now();
      try { const s = sig(await DB.listResults(ev.id)); if (s !== last) { DB.forget?.(); if ((await onChange()) !== false) last = s; } }
      catch (e) { console.warn("結果の更新を確かめられませんでした", e); }
      finally { busy = false; }
    };
    setInterval(look, 60000);
    const back = () => { if (Date.now() - at > 5000) look(); };
    document.addEventListener("visibilitychange", back); window.addEventListener("pageshow", back);
  };
  // いま締切後で結果待ちの大会（ランキング・トップなど、大会を指定しないページ用）
  window.watchLiveEvent = async function (events, onChange) {
    if (!DB.listResults) return;   // 接続できない時の退避モード
    try {
      const ev = (events || await DB.listEvents()).find(e => eventPhase(e) === "locked");
      if (ev) window.watchResults(ev, await DB.listResults(ev.id), onChange);
    } catch (e) { console.warn("結果の見張りを始められませんでした", e); }
  };
  // 書きかけの入力が無い時だけ読み直す
  window.reloadIfIdle = () => {
    if ([...document.querySelectorAll("input,textarea")].some(i => i.type !== "hidden" && i.value && i.value !== i.defaultValue)) return false;
    location.reload();
  };

  window.fighterMap = (fighters) => Object.fromEntries(fighters.map(f => [f.id, f]));

  // 未選択ならプレイヤー選択（index）へ戻す
  // ページの読み込みが例外で止まると #main が空のままになり、利用者には「真っ黒な画面」
  // としか見えない（2026-08-31のSupabase消失で実際に起きた）。落ちたことを必ず画面に出す。
  function showFatal(err) {
    const main = document.getElementById("main");
    if (!main || main.innerHTML.trim()) return;   // 既に描けているなら触らない
    const msg = String((err && (err.message || err.reason?.message || err.reason)) || err || "不明なエラー");
    main.innerHTML =
      '<div style="margin:24px auto;max-width:640px;background:#1a1016;border:1px solid #7a1520;' +
      'border-radius:12px;padding:18px 20px;color:#ffd9dd;line-height:1.7">' +
      '<div style="font-weight:800;font-size:15px;margin-bottom:6px">⚠️ ページを表示できませんでした</div>' +
      '<div style="font-size:13px;color:#e8c9cd">読み込み中にエラーが起きました。時間をおいて再読み込みしてください。</div>' +
      '<div style="margin-top:10px;font-size:11px;color:#a98b90;word-break:break-all">' + esc(msg) + '</div>' +
      '</div>';
  }
  window.addEventListener("unhandledrejection", (e) => { console.error("[fatal]", e.reason); showFatal(e); });
  window.addEventListener("error", (e) => { console.error("[fatal]", e.error || e.message); showFatal(e.error || e.message); });

  // ---------- 予想を書けるブラウザか（2026-11-07 作り直し） ----------
  // 美食会の3人：LINEに貼った固定リンク（index.html#bishoku=鍵）で開いたブラウザなら書ける。
  //   LINE内ブラウザとSafariが別扱い・iPhoneの7日消去・機種変更があっても、同じリンクから開けば戻る。
  // ゲスト（自分で名前を作った人）：作ったブラウザで書ける（members.owner_uid）。
  // 書けない時は黙って失敗させず、開いた瞬間に赤い帯で知らせる。
  const keyMatch = /[#&]bishoku=([A-Za-z0-9]+)/.exec(location.hash);
  if (keyMatch) history.replaceState(null, "", location.pathname + location.search);   // 鍵をURLバーに残さない
  window.JOIN_PROMISE = (async () => {
    if (!keyMatch || !window.DB || typeof DB.joinBishoku !== "function") return null;
    try { return await DB.joinBishoku(keyMatch[1].toLowerCase()); }
    catch (e) { console.warn("[auth] join_bishoku 失敗:", e); return "error"; }
  })();

  // ---------- Xの画面から戻った時（12/31） ----------
  // 出発前に sessionStorage に「link／login」を置く。URLに付いた結果は js/api.js が X_BACK に写してある
  window.goX = async function (mode, returnTo) {
    try { sessionStorage.setItem("yb_x", mode); } catch (e) { /* 覚えられなくても進む */ }
    try { await (mode === "login" ? DB.loginWithX(returnTo) : DB.linkX(returnTo)); }
    catch (e) { try { sessionStorage.removeItem("yb_x"); } catch (_) { /* 何もしない */ } throw e; }
  };
  // 返り値：null（Xから戻ったのではない）／{ ok, mode, msg }
  window.finishX = async function () {
    let mode = null;
    try { mode = sessionStorage.getItem("yb_x"); sessionStorage.removeItem("yb_x"); } catch (e) { /* 何もしない */ }
    if (!mode || !window.DB || !DB.refreshLogin) return null;
    const err = /error_code=([a-z_]+)/.exec(window.X_BACK) || /[#&?]error=([a-z_]+)/.exec(window.X_BACK);
    if (err) return { ok: false, mode, msg: err[1] === "identity_already_exists"
      ? "このXは、もう別の名前につながっています。その名前で続けるときは、トップの「Xで入る」を押してください。"
      : err[1] === "access_denied" ? "Xとつなぐのをやめました。" : "Xとつなげませんでした。時間をおいてもう一度試してください。" };
    try {
      if (mode === "link") await DB.refreshLogin();
      const st = await DB.loginState();
      if (!st.x) return { ok: false, mode, msg: "Xとつなげませんでした。もう一度試してください。" };
      if (mode === "login") {
        const me = (await DB.listMembers({ includeHidden: true })).find(m => m.owner_uid === st.uid && !m.is_curated);
        if (!me) return { ok: false, mode, msg: "このXにつながった名前は、まだありません。上で名前を決めると始められます。" };
        setMemberId(me.id);
      }
      return { ok: true, mode, msg: "" };
    } catch (e) { console.error("[x]", e); return { ok: false, mode, msg: "Xとつなげませんでした。時間をおいてもう一度試してください。" }; }
  };

  window.claimMyMember = async function () {
    try {
      const joined = await window.JOIN_PROMISE;
      const mid = getMemberId();
      if (!mid || !window.DB || typeof DB.isBishokuDevice !== "function") return;
      // 名前を選んでいる人＝参加者。見るだけの人と違い、ここでIDを用意する（12/9 見るだけではIDを作らない）
      const uid = await (window.ensureAuth ? window.ensureAuth() : window.AUTH_READY);
      if (!uid) return;
      const me = (await DB.listMembers()).find(m => m.id === mid);
      if (!me || me.is_curated) return;
      if (window.BISHOKU.includes(mid)) {
        if (joined === true || await DB.isBishokuDevice().catch(() => false)) return;
        if (me.owner_uid === uid) return;   // 以前からこのブラウザに紐づいている
        window.MEMBER_LOCKED = me.name;
        installLockedBanner(me.name, joined === false ? "リンクの鍵が古いようです。LINEの最新のリンクから開いてください" : "");
        return;
      }
      if (me.owner_uid && me.owner_uid !== uid) {
        window.MEMBER_LOCKED = me.name;
        installLockedBanner(me.name, "");
      }
    } catch (e) { /* 表示を止めない */ }
  };
  function installLockedBanner(name, extra) {
    const isFriend = window.BISHOKU.includes(getMemberId());
    const put = () => {
      if (document.getElementById("locked-banner")) return;
      const d = document.createElement("div");
      d.id = "locked-banner";
      d.style.cssText = "position:sticky;top:0;z-index:9999;background:#7a1520;color:#ffd9dd;" +
        "padding:10px 14px;font-size:13px;line-height:1.6;border-bottom:2px solid #c9a84a;text-align:center";
      d.innerHTML = "⚠️ <b>このブラウザからは「" + esc(name) + "」の予想を保存できません。</b><br>" +
        (isFriend
          ? "<b>美食会のLINEに貼ってあるリンク</b>から開き直してください（そのまま予想できます）。"
          // パスワードを決めた人は別のブラウザからでも入れる（11/18 ログイン）
          : 'この名前を作った端末・ブラウザで開くか、パスワードを決めてあれば<a href="index.html#login" style="color:#fff;font-weight:800;text-decoration:underline">ログイン</a>し直してください。') +
        (extra ? '<div style="margin-top:4px;font-weight:800;color:#ffe08a">' + esc(extra) + "</div>" : "");
      document.body.prepend(d);
    };
    if (document.body) put(); else document.addEventListener("DOMContentLoaded", put);
  }
  // 保存失敗の英語エラー（RLS等）を、利用者に分かる日本語にする
  window.saveErrorText = function (e) {
    const s = String((e && (e.code + " " + e.message)) || e || "");
    if (/42501|row-level security/i.test(s)) {
      if (window.MEMBER_LOCKED)
        return window.BISHOKU.includes(getMemberId())
          ? "保存できませんでした：美食会のLINEのリンクから開き直してください"
          : "保存できませんでした：この名前を作った端末・ブラウザで開くか、ログインし直してください";
      return "保存できませんでした（締切後か、名前の紐づけが済んでいません）。再読み込みしてもう一度試してください";
    }
    return (e && e.message) || "保存できなかった";
  };

  // ---------- お詫びのお知らせ（2026-09-10・超RIZIN.5） ----------
  // システム不具合で予想の登録・変更ができない時間帯が生じたため、
  // 該当メンバーに一度だけお詫びを表示する。✕で閉じられ、閉じたら二度と出ない。
  const NOTICE_ID = "cho5_apology_2026_09_10";
  const NOTICE_TARGETS = ["m_maruyama", "m_hame", "m_nuki"];   // 美食会メンバー3人
  const NOTICE = {
    title: "予想の登録・変更ができず、申し訳ありませんでした",
    body: "超RIZIN.5の予想受付期間中、こちらのシステム不具合により" +
          "<b>予想の登録や変更ができない状態</b>が発生しました。" +
          "原因はすべてサイト側の設定ミスで、みなさんの操作には何の問題もありません。" +
          "楽しみにしていただいていたのに、参加の機会を損なってしまい心からお詫びいたします。<br><br>" +
          "これまでに入力いただいた予想は、すべてそのまま残っています。" +
          "端末をまたいでも引き継げる仕組みに作り直しますので、" +
          "次の大会からは確実に入れる状態にしてお迎えします。"
  };
  // 2026-11-07 掲出終了：新しいブラウザ（LINE内など）では毎回出て、保存できない時の赤い帯を覆い隠していた
  const NOTICE_UNTIL = Date.parse("2026-10-01T00:00:00+09:00");
  window.showNoticeIfAny = function () {
    try {
      if (Date.now() > NOTICE_UNTIL) return;
      const mid = getMemberId();
      if (!mid || NOTICE_TARGETS.indexOf(mid) < 0) return;
      const key = NOTICE_ID + ":" + mid;
      if (localStorage.getItem(key)) return;          // 「今後表示しない」を選んだ人には出さない
      if (document.getElementById("apology-modal")) return;
      const w = document.createElement("div");
      w.id = "apology-modal";
      w.innerHTML =
        '<div class="ap-back"></div>' +
        '<div class="ap-box" role="dialog" aria-modal="true">' +
          '<button class="ap-x" aria-label="閉じる">✕</button>' +
          '<div class="ap-ttl">' + NOTICE.title + '</div>' +
          '<div class="ap-body">' + NOTICE.body + '</div>' +
          '<label class="ap-never"><input type="checkbox" id="ap-never-cb">今後このお知らせを表示しない</label>' +
          '<button class="ap-ok">閉じる</button>' +
        '</div>';
      document.body.appendChild(w);
      const close = () => {
        try {
          const cb = document.getElementById("ap-never-cb");
          if (cb && cb.checked) localStorage.setItem(key, "1");   // 選んだ時だけ二度と出さない
        } catch (e) {}
        w.remove();
      };
      w.querySelector(".ap-x").onclick = close;
      w.querySelector(".ap-ok").onclick = close;
      w.querySelector(".ap-back").onclick = close;
    } catch (e) { /* お知らせで画面を壊さない */ }
  };

  window.requireMember = function () {
    if (!getMemberId()) { location.href = "index.html"; return false; }
    return true;
  };
})();
