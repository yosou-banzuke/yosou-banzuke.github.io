// 予想カードの画像＝Xにそのまま貼る1枚（2026-12-23）。
// Gaku 12/23「自分の予想をペライチでまとめて…Xにそのまま投稿できる…サイズもバッチリ…一番下にはもちろんバナー…
//   自分が予想したカードだけがまとまって…シェアによって広まる」。
// 規格は pr/x_posts/X画像の規格.md：縦4:5（1080×1350）＝スマホでもPCでも切られず大きく出る・2倍で書き出し・
//   読ませる文字は44px以上（長い名前だけ、名の部分に縮めてもはみ出す時に限り40pxまで）。
// 12/23 夜 作り直し（Gaku「予想カードは僕の認識と全然間違ってる。やりたかったのはこれ」＝美食会まとめの画像）：
//   試合ごとに公式のVSバナーを並べ、予想した側にその人の丸を下端にまたがせて決着を添え、下にファン予想のバー。
//   描き方は js/bishoku_summary.js（美食会まとめ・大会ページ）と同じ見た目を canvas で。予想しなかった側の半分は少し沈める＝一目でどっちか分かる。
// バナーはサイト内の assets/<大会>/fight_NN.jpg（同じドメイン）。外の画像（RIZINのCDN）は canvas を汚して書き出せなくなるので使わない。
// 使い方：await ShareCard.render(data) → canvas。data の形は render の頭のコメント。
(function () {
  const W = 1080, H = 1350, PAD = 56;   // 倍率は render の opt.scale（既定2倍）
  const C = {
    bg: "#08080b", red: "#e60012", redHot: "#ff2436", blue: "#1e6fd9", blueHot: "#3d8bff",
    gold: "#d4af37", goldHot: "#f0cd5a", text: "#f4f4f6", muted: "#92929e", line: "rgba(255,255,255,.08)", ok: "#2ba84a",
  };
  const JP = '"Noto Sans JP", sans-serif', NUM = '"Oswald", "Noto Sans JP", sans-serif', DISP = '"Anton", "Noto Sans JP", sans-serif';
  const TAG = "熱狂は、予想から。";   // タグラインは一字も変えない
  const SITE = "yosoubanzuke.com";

  const cache = {};
  function img(src) {
    if (!src) return Promise.resolve(null);
    if (cache[src]) return cache[src];
    return (cache[src] = new Promise(res => {
      const im = new Image();
      // 別のドメインの画像（一般の人が上げたアイコン＝Supabase）は CORS 付きで読む。読めなければ頭文字に回す
      if (/^https?:/i.test(src) && !src.startsWith(location.origin)) im.crossOrigin = "anonymous";
      im.onload = () => res(im); im.onerror = () => res(null);
      im.src = src;
    }));
  }
  // Google Fonts は文字ごとの小分けで届く＝描く文字を渡して先に読み込ませる（渡さないと四角や代わりの字体で描かれる）
  async function fonts(text) {
    const specs = [`900 64px ${JP}`, `800 44px ${JP}`, `700 44px ${JP}`, `400 44px ${JP}`, `700 44px ${NUM}`, `600 44px ${NUM}`, `400 84px ${DISP}`];
    try { await Promise.all(specs.map(s => document.fonts.load(s, text))); await document.fonts.ready; } catch (e) { /* 読めなくても描く */ }
  }

  const font = (ctx, w, px, fam) => { ctx.font = `${w} ${px}px ${fam}`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // 幅に収まる字の大きさ（max→min）。min でも入らなければ末尾を「…」で切る
  function fit(ctx, text, w, fam, max, min, maxW) {
    for (let px = max; px >= min; px -= 1) { font(ctx, w, px, fam); if (ctx.measureText(text).width <= maxW) return { text, px }; }
    font(ctx, w, min, fam);
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return { text: t + "…", px: min };
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---- 予想した人の丸（美食会まとめの .ic と同じ：白い縁＋外に黒い縁＝どの絵の上でも輪郭が切れるシール） ----
  // 形は人ごと（抜き太郎＝四角・ハメ太郎＝三角＝demo-data.js の members[].shape）。三角は bishoku_summary.js の --tri と同じ点
  const TRI = [37.3,9.0,39.9,6.5,43.0,4.6,46.4,3.4,50.0,3.0,53.6,3.4,57.0,4.6,60.1,6.5,62.7,9.0,68.4,16.2,73.7,23.6,78.8,31.2,83.5,39.0,87.9,47.0,91.9,55.1,95.6,63.5,99.0,71.9,99.9,75.4,100.0,79.1,99.3,82.6,97.9,85.9,95.7,88.8,93.0,91.2,89.8,92.9,86.3,93.9,77.3,95.3,68.2,96.2,59.1,96.8,50.0,97.0,40.9,96.8,31.8,96.2,22.7,95.3,13.7,93.9,10.2,92.9,7.0,91.2,4.3,88.8,2.1,85.9,0.7,82.6,0.0,79.1,0.1,75.4,1.0,71.9,4.4,63.5,8.1,55.1,12.1,47.0,16.5,39.0,21.2,31.2,26.3,23.6,31.6,16.2];
  function shapePath(ctx, shape, cx, cy, d) {
    const x = cx - d / 2, y = cy - d / 2;
    if (shape === "square") { rrect(ctx, x, y, d, d, d * 0.12); return; }
    if (shape === "triangle") {
      ctx.beginPath();
      for (let i = 0; i < TRI.length; i += 2) { const px = x + TRI[i] / 100 * d, py = y + TRI[i + 1] / 100 * d; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); return;
    }
    ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.closePath();
  }
  function icon(ctx, im, m, cx, cy, d, o = {}) {
    const bw = Math.max(3, d * 0.07), sw = Math.max(3, d * 0.055), sh = m.shape;
    ctx.save();
    if (o.hit) {   // 当たり＝黒いシールの外に金の輪（美食会まとめと同じ）
      ctx.shadowColor = "rgba(255,211,77,.6)"; ctx.shadowBlur = d * 0.3;
      shapePath(ctx, sh, cx, cy, d + 2 * (bw + sw) + d * 0.16); ctx.fillStyle = "#ffd34d"; ctx.fill();
      ctx.shadowBlur = 0;
    } else { ctx.shadowColor = "rgba(0,0,0,.75)"; ctx.shadowBlur = d * 0.18; ctx.shadowOffsetY = d * 0.04; }
    shapePath(ctx, sh, cx, cy, d + 2 * (bw + sw)); ctx.fillStyle = "#08080a"; ctx.fill();
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    shapePath(ctx, sh, cx, cy, d + 2 * bw); ctx.fillStyle = m.trim || "#f4f1ea"; ctx.fill();
    shapePath(ctx, sh, cx, cy, d); ctx.clip();
    const c = /^#[0-9a-f]{6}$/i.test(m.color || "") ? m.color : "#e60012";
    if (im) {
      const s = Math.min(im.width, im.height);
      ctx.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, cx - d / 2, cy - d / 2, d, d);
    } else {
      // 左上に光・縁に影の球（美食会まとめの塗りと同じ考え方）
      const g = ctx.createRadialGradient(cx - d * 0.18, cy - d * 0.24, 0, cx, cy, d * 0.62);
      g.addColorStop(0, mix(c, "#ffffff", .42)); g.addColorStop(.46, c); g.addColorStop(1, mix(c, "#000000", .48));
      ctx.fillStyle = g; ctx.fillRect(cx - d / 2, cy - d / 2, d, d);
      font(ctx, 900, d * (sh === "triangle" ? 0.42 : 0.5), JP);
      ctx.fillStyle = window.isLightColor && window.isLightColor(c) ? "#1a1408" : "#fff";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(m.name || "?").trim().slice(0, 1), cx, cy + d * (sh === "triangle" ? 0.12 : 0.03));
    }
    if (o.miss) { ctx.fillStyle = "rgba(10,10,12,.38)"; ctx.fillRect(cx - d / 2, cy - d / 2, d, d); }
    ctx.restore();
    if (o.miss) {   // 外れ＝誰の丸かは分かるまま、右肩に ✕ の札（Gaku 11/8）
      const bx = cx + d * 0.38, by = cy - d * 0.36, bd = d * 0.46;
      ctx.save(); ctx.beginPath(); ctx.arc(bx, by, bd / 2, 0, Math.PI * 2); ctx.fillStyle = "#16161b"; ctx.fill();
      ctx.lineWidth = Math.max(2, d * 0.04); ctx.strokeStyle = "#f4f4f6"; ctx.stroke();
      font(ctx, 900, bd * 0.62, JP); ctx.fillStyle = "#ff4a5a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("✕", bx, by + bd * 0.03); ctx.restore();
    }
  }
  function mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }

  // ---- ファン予想のバー（サイトの .vb・美食会まとめの .odds と同じ形：赤＝バナーの左・青＝右、境目は斜めの切れ込み） ----
  function oddsBar(ctx, x, y, w, h, a, b) {
    const n = (a || 0) + (b || 0);
    if (!n) { ctx.fillStyle = "#1a1a20"; ctx.fillRect(x, y, w, h); return; }
    const p1 = Math.round(a / n * 100), p2 = 100 - p1, cut = h * 0.62, gap = Math.max(3, h * 0.2);
    const span = p1 && p2 ? w - gap + cut : w;
    const wr = span * p1 / 100, wb = span - wr, bx = x + wr + gap - cut;
    font(ctx, 600, Math.round(h * 0.66), NUM); ctx.textBaseline = "middle";
    if (p1) {
      const g = ctx.createLinearGradient(x, 0, x + wr, 0);
      g.addColorStop(0, "#2b0609"); g.addColorStop(.55, "#7d0d16"); g.addColorStop(1, "#c4111f");
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + wr, y); ctx.lineTo(x + wr - (p2 ? cut : 0), y + h); ctx.lineTo(x, y + h); ctx.closePath();
      ctx.fillStyle = g; ctx.fill();
      if (p1 >= 15) { ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.textAlign = "left"; ctx.fillText(p1 + "%", x + h * 0.4, y + h / 2 + 1); }
    }
    if (p2) {
      const sx = p1 ? bx : x, g = ctx.createLinearGradient(sx + wb, 0, sx, 0);
      g.addColorStop(0, "#061328"); g.addColorStop(.55, "#123a74"); g.addColorStop(1, "#1f5fbf");
      ctx.beginPath(); ctx.moveTo(sx + (p1 ? cut : 0), y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(sx, y + h); ctx.closePath();
      ctx.fillStyle = g; ctx.fill();
      if (p2 >= 15) { ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.textAlign = "right"; ctx.fillText(p2 + "%", x + w - h * 0.4, y + h / 2 + 1); }
    }
    // 真ん中に薄く「ファン予想」（12/23 Gaku「ODDS ファン予想にしよう」）。字が入る太さの時だけ
    if (h >= 18) { font(ctx, 700, Math.round(h * 0.5), JP); ctx.fillStyle = "rgba(255,255,255,.34)"; ctx.textAlign = "center"; ctx.fillText("ファン予想", x + w / 2, y + h / 2 + 1); }
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  function background(ctx) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    let g = ctx.createRadialGradient(W, 0, 0, W, 0, W * 1.1);
    g.addColorStop(0, "rgba(230,0,18,.24)"); g.addColorStop(.55, "rgba(230,0,18,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.strokeStyle = "rgba(255,255,255,.022)"; ctx.lineWidth = 2;   // サイトのカードと同じ斜めの細線
    for (let x = -H; x < W + H; x += 46) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H * 0.47, H); ctx.stroke(); }
    ctx.restore();
  }
  function gradBar(ctx, y, h) {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, C.red); g.addColorStop(.4, C.redHot); g.addColorStop(1, C.gold);
    ctx.fillStyle = g; ctx.fillRect(0, y, W, h);
  }

  // 1試合の高さ（バナー16:9＋丸のはみ出し＋ファン予想のバー）。丸・字・バーはバナーの幅に合わせて大きさが決まる
  // 答え合わせ（noBar）はファン予想のバーを出さない＝その分バナーを大きく（12/23 Gaku：答え合わせで出す%は自分の的中率だけ）
  const cellOf = (cw, noBar) => {
    const bh = cw * 9 / 16, d = clamp(cw * 0.2, 40, 128), bar = noBar ? 0 : clamp(cw * 0.075, 15, 44);
    const gap = noBar ? 4 : Math.max(6, d * 0.14);
    return { cw, bh, d, bar, gap, h: bh + d / 2 + gap + bar };
  };
  // 何列にするか：バナーが一番大きくなる列数（4:5 の中に全部入る範囲で）
  function grid(n, aw, ah, noBar) {
    let best = null;
    for (let cols = 1; cols <= 5; cols++) {
      const nr = Math.ceil(n / cols), gx = cols > 3 ? 14 : 22, gy = cols > 3 ? 14 : 24;
      let cw = Math.floor((aw - gx * (cols - 1)) / cols);
      while (cw > 60 && nr * cellOf(cw, noBar).h + gy * (nr - 1) > ah) cw -= 2;
      if (!best || cw > best.cw + 1) best = { cols, nr, gx, gy, cw };
      if (cols >= n) break;
    }
    return best;
  }

  /* data = {
       event: { name, date },                      // date は表示用の文字（2026.12.31（木））
       member: { id, name, color, avatar, shape, trim },  // avatar は画像のURL（無ければ頭文字）。shape＝square|triangle（美食会）
       count, decided, hits, pitari,               // count＝予想した試合数。decided＞0 なら答え合わせの形
       source,                                     // 出典の一行（YouTuber の予想だけ）。無ければ null
       others: [{ id, name, color, avatar }],      // 一緒に載せる他の予想者（YouTuber・インフルエンサー）。無し＝[]（12/23 Gaku「他のインフルエンサーとかを含めた予想結果に」）
       legend,                                     // others を載せる時の凡例の一行
       rank: { pos, total, top:[{ name, color, avatar, shape, trim, hits, decided, pos, me }] } | null,
                                                   // 答え合わせで並べる上位3人（others を載せた時だけ・12/23 Gaku「自分＋上位3人」）
       rows: [{ banner, names:[左,右], pick:"l"|"r", how, howShort, odds:[左の人数,右の人数],
                win:"l"|"r"|null, res:"KO 1R", off:"中止"|"対象外"|null, mark:null|"hit"|"miss"|"pit",
                crowd:[{ k: others の番号, side:"l"|"r" }] }],
     }  ※rows は試合の並び（メインから）。左＝fighter1（公式バナーの左・バーの赤） */
  async function render(data, opt = {}) {
    const S = opt.scale || 2;   // 見本（TOPの小さい絵）は1倍で軽く
    const rows = data.rows || [];
    const all = [data.event.name, data.event.date, data.member.name, TAG, SITE, "あなたも予想しよう勝敗予想試合中的中ピタリ出典…✕%0123456789ファン予想WIN中止対象外判定一本KOvs",
      data.source || "", ...rows.flatMap(r => [...(r.names || []), r.how || "", r.howShort || "", r.res || ""])].join("");
    const others = data.others || [];
    const [logo, ava, , ...rest] = await Promise.all([
      img("assets/logo/yosou_banzuke_hi.png"), img(data.member.avatar), fonts(all + others.map(o => o.name).join("")),
      ...rows.map(r => img(r.banner)), ...others.map(o => img(o.avatar)),
    ]);
    const banners = rest.slice(0, rows.length), oImgs = rest.slice(rows.length);
    const RES = data.decided > 0;
    const rank = RES && data.rank && data.rank.top && data.rank.top.length ? data.rank : null;
    const topImgs = rank ? await Promise.all(rank.top.map(t => img(t.me ? data.member.avatar : t.avatar))) : [];

    const cv = document.createElement("canvas");
    cv.width = W * S; cv.height = H * S;
    const ctx = cv.getContext("2d");
    ctx.scale(S, S);
    ctx.textBaseline = "alphabetic";
    background(ctx);

    // ---- 頭：ロゴ・日付／予想した人・「超RIZIN.6 勝敗予想 N試合」 ----
    if (logo) ctx.drawImage(logo, PAD, 34, 54 * logo.width / logo.height, 54);
    font(ctx, 700, 44, NUM); ctx.fillStyle = C.muted; ctx.textAlign = "right"; ctx.fillText(data.event.date || "", W - PAD, 80);
    ctx.textAlign = "left";
    const meM = { ...data.member, trim: data.member.trim || (others.length ? C.redHot : "") };   // 縁の色＝バナーの上の自分の丸と同じ
    // 大会名は番号まで（RIZIN.55／超RIZIN.6／RIZIN LANDMARK 16）。空白で切ると LANDMARK が「RIZIN」だけになる
    const evName = String(data.event.name || ""), evM = evName.match(/^.*?\d+/);
    const evHead = evM ? evM[0] : evName.split(" ")[0];
    let top;
    if (!RES) {
      const AD = 104, ay = 112;
      icon(ctx, ava, meM, PAD + AD / 2, ay + AD / 2, AD);
      const nx = PAD + AD + 30;
      const nm = fit(ctx, String(data.member.name || ""), 900, JP, 62, 46, W - PAD - nx);
      font(ctx, 900, nm.px, JP); ctx.fillStyle = "#fff"; ctx.fillText(nm.text, nx, ay + 50);
      const sb = fit(ctx, `${evHead} 勝敗予想 ${data.count}試合`, 700, JP, 46, 40, W - PAD - nx);
      font(ctx, 700, sb.px, JP); ctx.fillStyle = C.goldHot; ctx.fillText(sb.text, nx, ay + 102);
      gradBar(ctx, 240, 6);
      top = 268;
    } else top = scoreHead(ctx, data, ava, meM, evHead, rank, topImgs) + 22;

    // ---- 予想した試合だけ（公式VSバナー＋予想した側に丸＋ファン予想のバー） ----
    const foot = 1196;
    let bottom = foot - 18;
    // 下から：出典（YouTuber 本人のカード）・凡例（他の予想者を載せた時）。出典を示せない予想は載せない＝運営の決まり
    for (const [t0, col] of [[data.source, "#a4a4b0"], [others.length ? data.legend : "", "#c9c9d2"]]) {
      if (!t0) continue;
      // 出典のチャンネルが多くて入らない時は「〇〇ほかN」の言い方に（チャンネル名そのものは縮めない）
      font(ctx, 500, 26, JP);
      const t = t0 === data.source && data.sourceShort && ctx.measureText(t0).width > W - PAD * 2 ? data.sourceShort : t0;
      const s = fit(ctx, t, 500, JP, 32, 24, W - PAD * 2);
      font(ctx, 500, s.px, JP); ctx.fillStyle = col; ctx.fillText(s.text, PAD, bottom - 4);
      bottom -= 46;
    }
    const GP = 32, aw = W - GP * 2, ah = bottom - top;
    const G = grid(rows.length, aw, ah, RES), cell = cellOf(G.cw, RES);
    const spare = Math.max(0, ah - (G.nr * cell.h + G.gy * (G.nr - 1)));
    const gy = G.gy + (G.nr > 1 ? Math.min(30, spare / (G.nr + 1)) : 0);
    const gridH = G.nr * cell.h + gy * (G.nr - 1);
    const y0 = top + Math.max(0, (ah - gridH) / 2);
    rows.forEach((r, i) => {
      const ri = Math.floor(i / G.cols), inRow = Math.min(G.cols, rows.length - ri * G.cols), ci = i % G.cols;
      const rowW = inRow * G.cw + (inRow - 1) * G.gx;
      const x = GP + (aw - rowW) / 2 + ci * (G.cw + G.gx), y = y0 + ri * (cell.h + gy);
      drawFight(ctx, r, banners[i], x, y, cell, { ...data.member, trim: data.member.trim || (others.length ? C.redHot : "") }, ava, others, oImgs);
    });

    // ---- 一番下のバナー（Gaku「一番下にはもちろんバナー」） ----
    const by = foot;
    ctx.fillStyle = "#0f0f14"; ctx.fillRect(0, by, W, H - by);
    const g = ctx.createRadialGradient(W * 0.85, H, 0, W * 0.85, H, 520);
    g.addColorStop(0, "rgba(230,0,18,.28)"); g.addColorStop(1, "rgba(230,0,18,0)");
    ctx.fillStyle = g; ctx.fillRect(0, by, W, H - by);
    gradBar(ctx, by, 6);
    if (logo) ctx.drawImage(logo, PAD, by + 28, 58 * logo.width / logo.height, 58);
    font(ctx, 900, 44, JP); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(TAG, PAD, by + 130);
    font(ctx, 900, 44, JP);
    const cta = "あなたも予想しよう", cw = ctx.measureText(cta).width + 56, cx0 = W - PAD - cw;
    rrect(ctx, cx0, by + 24, cw, 72, 36); ctx.fillStyle = C.red; ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(cta, cx0 + cw / 2, by + 76);
    font(ctx, 700, 46, NUM); ctx.fillStyle = C.goldHot; ctx.textAlign = "right"; ctx.fillText(SITE, W - PAD, by + 130);
    ctx.textAlign = "left";
    return cv;
  }

  // ---- 答え合わせの頭：成績の札（美食会の答え合わせの .score と同じ作り）＋上位3人。返り値＝頭の下端 ----
  // 12/23 Gaku「試合結果、勝敗予想結果は美食会で作った感じのものがいい。何%だったのか」→「自分＋上位3人」「%は自分の的中率」
  function scoreHead(ctx, data, ava, meM, evHead, rank, topImgs) {
    const x = PAD, w = W - PAD * 2, y = 104, h = 214;
    // 札：金の縁・金から暗くなる地（美食会の .sc.top）
    const g = ctx.createLinearGradient(x, y, x + w * 0.7, y + h);
    g.addColorStop(0, "#2a2210"); g.addColorStop(.7, "#15151b");
    rrect(ctx, x, y, w, h, 22); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#8a6d22"; ctx.stroke();
    const AD = 124, acx = x + 30 + AD / 2, acy = y + h / 2;
    icon(ctx, ava, meM, acx, acy, AD);
    // 右：的中率を大きく
    const rate = data.decided ? Math.round(data.hits / data.decided * 100) : 0;
    font(ctx, 700, 168, NUM); const rw = ctx.measureText(String(rate)).width;
    font(ctx, 700, 84, NUM); const pw = ctx.measureText("%").width;
    const rx = x + w - 30;
    ctx.textAlign = "right"; ctx.fillStyle = C.goldHot;
    ctx.fillText("%", rx, y + 168);
    font(ctx, 700, 168, NUM); ctx.fillText(String(rate), rx - pw - 4, y + 168);
    font(ctx, 700, 36, JP); ctx.fillStyle = "#c9c9d2"; ctx.textAlign = "center"; ctx.fillText("的中率", rx - (rw + pw + 4) / 2, y + 204);
    // 左：名前・大会・何試合中何試合
    const nx = acx + AD / 2 + 26, nw = rx - rw - pw - 34 - nx;
    ctx.textAlign = "left";
    const nm = fit(ctx, String(data.member.name || ""), 900, JP, 58, 36, nw);
    font(ctx, 900, nm.px, JP); ctx.fillStyle = "#fff"; ctx.fillText(nm.text, nx, y + 72);
    const l2 = fit(ctx, `${evHead} 勝敗予想`, 700, JP, 40, 28, nw);
    font(ctx, 700, l2.px, JP); ctx.fillStyle = "#a4a4b0"; ctx.fillText(l2.text, nx, y + 124);
    const l3 = fit(ctx, `${data.decided}試合中${data.hits}試合的中${data.pitari ? `・ピタリ${data.pitari}` : ""}`, 900, JP, 44, 28, nw);
    font(ctx, 900, l3.px, JP); ctx.fillStyle = "#fff"; ctx.fillText(l3.text, nx, y + 180);
    let by = y + h;
    if (rank) {
      // 上位3人（一番に王冠）。順位は的中率→的中数（サイトのランキングと同じ）。数字は「何試合中何試合」（%は自分だけ）
      const ty = by + 14;
      font(ctx, 700, 40, JP); ctx.fillStyle = "#c9c9d2"; ctx.textAlign = "left";
      // 規定数（結果の出た試合の半分）に届かなかった時は順位を出さない＝サイトのランキングと同じ「ランク外」
      const lead = rank.pos ? `YouTuberと並べると ${rank.total}人中` : `YouTuberと並べると　ランク外（予想した試合が規定数に届かず）`;
      if (rank.pos) ctx.fillText(lead, x + 4, ty + 44);
      else { const f0 = fit(ctx, lead, 700, JP, 40, 28, w - 8); font(ctx, 700, f0.px, JP); ctx.fillText(f0.text, x + 4, ty + 44); }
      if (rank.pos) {
        const lw = ctx.measureText(lead).width;
        font(ctx, 700, 60, NUM); ctx.fillStyle = C.goldHot; ctx.fillText(String(rank.pos), x + 4 + lw + 12, ty + 48);
        const nw2 = ctx.measureText(String(rank.pos)).width;
        font(ctx, 900, 40, JP); ctx.fillText("位", x + 4 + lw + 12 + nw2 + 6, ty + 44);
      }
      const cy0 = ty + 64, chH = 92, gap = 14, cw = (w - gap * 2) / 3;
      rank.top.forEach((t, i) => {
        const cx = x + i * (cw + gap);
        rrect(ctx, cx, cy0, cw, chH, 16);
        ctx.fillStyle = (t.pos || i + 1) === 1 ? "#231d0e" : "#15151b"; ctx.fill();
        ctx.lineWidth = t.me ? 4 : 2; ctx.strokeStyle = t.me ? C.redHot : (t.pos || i + 1) === 1 ? "#8a6d22" : "#2e2e38"; ctx.stroke();
        const id = 62, icx = cx + 18 + id / 2, icy = cy0 + chH / 2;
        icon(ctx, topImgs[i], t.me ? meM : t, icx, icy, id);
        // 順位の札（1位は王冠＝美食会の答え合わせと同じ）
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        if ((t.pos || i + 1) === 1) { font(ctx, 400, 28, JP); ctx.fillText("👑", icx - id * 0.42, cy0 + 14); }
        else { ctx.beginPath(); ctx.arc(icx - id * 0.42, cy0 + 16, 15, 0, Math.PI * 2); ctx.fillStyle = "#2a2a32"; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = "#08080a"; ctx.stroke();
          ctx.fillStyle = "#fff"; font(ctx, 700, 22, NUM); ctx.fillText(String(t.pos || i + 1), icx - id * 0.42, cy0 + 17); }
        ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
        const tx = icx + id / 2 + 14, tw = cx + cw - 12 - tx;
        const n2 = fit(ctx, t.name, 900, JP, 34, 22, tw);
        font(ctx, 900, n2.px, JP); ctx.fillStyle = "#fff"; ctx.fillText(n2.text, tx, cy0 + 40);
        font(ctx, 700, 36, NUM); ctx.fillStyle = C.goldHot; ctx.fillText(`${t.hits}/${t.decided}`, tx, cy0 + 80);
        const fw = ctx.measureText(`${t.hits}/${t.decided}`).width;
        font(ctx, 700, 26, JP); ctx.fillStyle = "#a4a4b0"; ctx.fillText("試合的中", tx + fw + 6, cy0 + 79);
      });
      by = cy0 + chH;
    }
    gradBar(ctx, by + 16, 6);
    return by + 22;
  }

  function drawFight(ctx, r, ban, x, y, c, m, ava, others = [], oImgs = []) {
    const { cw, bh, d, bar } = c, rad = Math.max(6, cw * 0.03);
    // バナー（無ければ2人の名前の札＝美食会まとめの .banner.nb と同じ）
    ctx.save(); rrect(ctx, x, y, cw, bh, rad); ctx.clip();
    if (ban) ctx.drawImage(ban, x, y, cw, bh);
    else {
      const g = ctx.createLinearGradient(x, y, x + cw * 0.4, y + bh); g.addColorStop(0, "#26262e"); g.addColorStop(1, "#141418");
      ctx.fillStyle = g; ctx.fillRect(x, y, cw, bh);
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#ececf2";
      [0, 1].forEach(k => { const t = fit(ctx, (r.names || [])[k] || "", 800, JP, Math.round(cw * 0.075), 12, cw * 0.44);
        font(ctx, 800, t.px, JP); ctx.fillText(t.text, x + cw * (k ? 0.75 : 0.25), y + bh * 0.45); });
      font(ctx, 600, Math.round(cw * 0.05), NUM); ctx.fillStyle = "#8a8a96"; ctx.fillText("vs", x + cw / 2, y + bh * 0.45);
    }
    // 下端の影＝丸が乗る帯を絵から一段下げる
    const sg = ctx.createLinearGradient(0, y + bh * 0.62, 0, y + bh);
    sg.addColorStop(0, "rgba(0,0,0,0)"); sg.addColorStop(1, "rgba(0,0,0,.5)");
    ctx.fillStyle = sg; ctx.fillRect(x, y + bh * 0.62, cw, bh * 0.38);
    // 沈める半分：結果が出たら負けた側（美食会まとめの .lose）、出る前は予想しなかった側＝どっちを選んだかが一目で分かる
    const dimSide = r.off ? null : r.win ? (r.win === "l" ? "r" : "l") : r.pick === "l" ? "r" : "l";
    if (dimSide) { ctx.fillStyle = r.win ? "rgba(6,6,8,.58)" : "rgba(6,6,8,.5)"; ctx.fillRect(dimSide === "l" ? x : x + cw / 2, y, cw / 2, bh); }
    if (r.off) {   // 中止・対象外＝全体を沈めて真ん中に札
      ctx.fillStyle = "rgba(6,6,8,.6)"; ctx.fillRect(x, y, cw, bh);
      font(ctx, 900, Math.round(clamp(cw * 0.075, 14, 52)), JP);
      const tw = ctx.measureText(r.off).width + cw * 0.08, th = clamp(cw * 0.11, 22, 72);
      rrect(ctx, x + (cw - tw) / 2, y + (bh - th) / 2, tw, th, th / 2); ctx.fillStyle = "#2a2a32"; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = "#55555f"; ctx.stroke();
      ctx.fillStyle = "#e8e8ee"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.off, x + cw / 2, y + bh / 2 + 1);
    }
    ctx.restore();
    // 勝った側の札（WIN＋決着）＝上の隅
    if (r.win && !r.off) {
      const px = Math.round(clamp(cw * 0.07, 13, 44)), pad = px * 0.5, sx = r.win === "l" ? x + rad : x + cw - rad;
      font(ctx, 400, px * 1.1, DISP); const w1 = ctx.measureText("WIN").width;
      font(ctx, 900, px * 0.82, JP); const w2 = r.res ? ctx.measureText(r.res).width : 0;
      const tw = w1 + (w2 ? w2 + px * 0.4 : 0) + pad * 2, th = px * 1.6, tx = r.win === "l" ? sx : sx - tw, ty = y + rad;
      rrect(ctx, tx, ty, tw, th, px * 0.3); ctx.fillStyle = C.red; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = "#08080a"; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      font(ctx, 400, px * 1.1, DISP); ctx.fillText("WIN", tx + pad, ty + th / 2 + 1);
      if (w2) { font(ctx, 900, px * 0.82, JP); ctx.fillText(r.res, tx + pad + w1 + px * 0.4, ty + th / 2 + 1); }
      ctx.textBaseline = "alphabetic";
    }
    // 予想した側に丸（バナーの下端にまたがる）＋決着
    const inset = Math.max(8, cw * 0.04), L = r.pick === "l";
    const cx = L ? x + inset + d / 2 : x + cw - inset - d / 2, cy = y + bh;
    const crowd = (r.crowd || []).filter(q => others[q.k]);
    // 他の予想者の小さい丸：その選手の側に、外の角から内へ重ねて並べる（自分の側は自分の丸の内隣から）。入りきらない分は「+N」
    if (crowd.length) {
      const di = clamp(d * 0.74, 20, 90), step = di * 0.6;
      for (const sd of ["l", "r"]) {
        const list = crowd.filter(q => q.side === sd);
        if (!list.length) continue;
        const dir = sd === "l" ? 1 : -1, mine = sd === r.pick;
        const edge = sd === "l" ? x + inset : x + cw - inset, seam = x + cw / 2 - dir * 4;
        const first = mine ? cx + dir * (d / 2 + di * 0.28) : edge + dir * di / 2;   // 自分の側は自分の丸の後ろに少し潜らせて詰める
        let k = 0; while (dir * (seam - (first + dir * step * k)) >= di / 2) k++;
        const show = list.length > k ? Math.max(0, k - 1) : list.length;
        const items = list.slice(0, show).map((q, j) => ({ q, j }));
        if (list.length > show && k > 0) items.push({ more: list.length - show, j: show });
        // 自分の丸に近いもの（先頭）が上に来るよう、奥から描く。「+N」は数字が隠れないよう一番上（最後）に
        for (const it of [...items.filter(t => !t.more).reverse(), ...items.filter(t => t.more)]) {
          const ox = first + dir * step * it.j;
          ctx.save(); if (r.off) ctx.globalAlpha = 0.45; else if (r.win && r.win !== sd) ctx.globalAlpha = 0.6;
          if (it.more) {
            ctx.beginPath(); ctx.arc(ox, cy, di / 2 + Math.max(2, di * 0.06), 0, Math.PI * 2); ctx.fillStyle = "#08080a"; ctx.fill();
            ctx.beginPath(); ctx.arc(ox, cy, di / 2, 0, Math.PI * 2); ctx.fillStyle = "#2a2a32"; ctx.fill();
            font(ctx, 800, di * (it.more >= 10 ? 0.4 : 0.46), NUM); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText("+" + it.more, ox, cy + 1);
          } else icon(ctx, oImgs[it.q.k], others[it.q.k], ox, cy, di);
          ctx.restore();
        }
      }
    }
    ctx.save(); if (r.off) ctx.globalAlpha = 0.45;
    icon(ctx, ava, m, cx, cy, d, { hit: r.mark === "hit" || r.mark === "pit", miss: r.mark === "miss" });
    ctx.restore();
    // 決着の字：他の予想者がいない時は丸の内隣（バナーの下）、いる時は自分の丸の真上（バナーの中・影の帯の上）
    const up = crowd.length > 0;
    const lpx = Math.round(clamp(d * 0.4, 13, 50));
    const lx = up ? cx : L ? cx + d / 2 + d * 0.16 : cx - d / 2 - d * 0.16, ly = up ? cy - d / 2 - lpx * 0.72 : cy + d * 0.27;
    const room = up ? cw * 0.62 : cw / 2 + (cw / 2 - inset - d - d * 0.16) - d * 0.1;
    ctx.textBaseline = "middle"; ctx.textAlign = up ? (L ? "left" : "right") : L ? "left" : "right";
    const ax = up ? (L ? x + inset : x + cw - inset) : lx;   // 上に置く時は丸の外側の端に揃える
    if (up) { ctx.shadowColor = "rgba(0,0,0,.9)"; ctx.shadowBlur = lpx * 0.35; }
    if (r.mark === "pit") {   // ピタリ＝金の札（勝敗に加えて決まり手とラウンドまで）
      font(ctx, 900, lpx, JP); const tw = ctx.measureText("ピタリ").width + lpx * 0.9, th = lpx * 1.35;
      rrect(ctx, L ? ax : ax - tw, ly - th / 2, tw, th, th / 2); ctx.fillStyle = "#ffd34d"; ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = "#1a1408"; ctx.textAlign = "center"; ctx.fillText("ピタリ", L ? ax + tw / 2 : ax - tw / 2, ly + 1);
    } else if (r.how) {
      let t = r.how;
      font(ctx, 900, lpx, JP);
      if (ctx.measureText(t).width > room && r.howShort) t = r.howShort;   // 技の名前が入らなければ「一本 2R」に（略さず、決着の言い方を変える）
      const f2 = fit(ctx, t, 900, JP, lpx, Math.max(12, lpx - 8), room);
      font(ctx, 900, f2.px, JP); ctx.fillStyle = r.mark === "miss" || r.off ? "#9a9aa2" : C.goldHot;
      ctx.fillText(f2.text, ax, ly + 1);
    }
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    // ファン予想のバー（答え合わせでは出さない）
    if (bar) { const o = r.odds || [0, 0]; oddsBar(ctx, x, y + bh + d / 2 + c.gap, cw, bar, o[0], o[1]); }
  }

  // 書き出し：JPEG（品質0.94）。PNG は写真が多いと3〜4MB・書き出しに1秒以上かかり、Xも結局JPEGに直す。
  // 2倍の大きさで書くので、字の縁はJPEGでも崩れない（12/23 実測：19試合で PNG 3.7MB／JPEG 0.8MB）
  function toBlob(cv, q = 0.94) {
    return new Promise(res => cv.toBlob(j => j ? res(j) : cv.toBlob(res, "image/png"), "image/jpeg", q));
  }

  window.ShareCard = { render, toBlob, W, H };
})();
