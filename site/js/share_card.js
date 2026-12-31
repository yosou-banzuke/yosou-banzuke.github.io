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
  // 12/23 夜 Gaku「デザインがどんどんダサくなってる。Xの投稿でトーンが固まりつつあるから寄せて」＝tools/x_cards/mount.html と同じ：
  //   黒地に斜めの薄い帯／見出しは赤い「//」＋太い斜体／数字は Anton の斜体／差し色は赤だけ（金は使わない）／下は固定の帯の画像
  const C = {
    bg: "#0a0a0c", red: "#e60012", redHot: "#ff1a2b", blue: "#1e6fd9",
    ink: "#f4f4f6", mute: "#a6a6b0", line: "#2a2a33", text: "#f4f4f6", muted: "#a6a6b0",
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
    const specs = [`900 64px ${JP}`, `italic 900 64px ${JP}`, `800 44px ${JP}`, `700 44px ${JP}`, `500 44px ${JP}`, `700 44px ${NUM}`, `600 44px ${NUM}`, `400 84px ${DISP}`, `italic 400 84px ${DISP}`];
    try { await Promise.all(specs.map(s => document.fonts.load(s, text))); await document.fonts.ready; } catch (e) { /* 読めなくても描く */ }
  }

  const font = (ctx, w, px, fam) => { ctx.font = `${w} ${px}px ${fam}`; };
  // 読ませる字の点検（pr/x_posts/X画像の規格.md：横1080pxの画像で44px＝スマホのタイムラインで約13pt。これ未満は読めない）。
  // 対象＝見出し・小見出し・的中率・何試合中何試合・順位。試合ごとの決着の字・ファン予想の％・注記（※）は「タップして見る細部」で対象外
  const READ_MIN = 44;
  let SMALL = [];
  const need = (px, what) => { if (px < READ_MIN) SMALL.push(`${what}：${Math.round(px)}px`); };
  const ifont = (ctx, w, px, fam) => { ctx.font = `italic ${w} ${px}px ${fam}`; };   // 斜体（Xの画像の見出し・数字）
  const SKEW = Math.tan(-6 * Math.PI / 180);   // mount.html の transform:skewX(-6deg)
  // 斜めに倒した字（左下を起点に倒す）
  function skewText(ctx, t, x, y) { ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, SKEW, 1, 0, 0); ctx.fillText(t, 0, 0); ctx.restore(); }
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
    if (o.hit) {   // 当たり＝黒いシールの外に赤い輪（Xの画像のトーン＝差し色は赤だけ・12/23 夜）
      ctx.shadowColor = "rgba(255,26,43,.65)"; ctx.shadowBlur = d * 0.3;
      shapePath(ctx, sh, cx, cy, d + 2 * (bw + sw) + d * 0.16); ctx.fillStyle = C.redHot; ctx.fill();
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
    ifont(ctx, 400, Math.round(h * 0.72), DISP); ctx.textBaseline = "middle";
    // 少ない側も必ず数字を出す＝字が入る幅だけは確保（12/31 Gaku）
    const need = p => ctx.measureText(p + "%").width + h * 0.4 + cut + 4;
    let wr = span * p1 / 100;
    if (p1 && p2) wr = Math.min(Math.max(wr, need(p1)), span - need(p2));
    const bx = x + wr + gap - cut;
    if (p1) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + wr, y); ctx.lineTo(x + wr - (p2 ? cut : 0), y + h); ctx.lineTo(x, y + h); ctx.closePath();
      ctx.fillStyle = "#b50d1a"; ctx.fill();
      { ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.textAlign = "left"; ctx.fillText(p1 + "%", x + h * 0.4, y + h / 2 + 1); }
    }
    if (p2) {
      const sx = p1 ? bx : x;
      ctx.beginPath(); ctx.moveTo(sx + (p1 ? cut : 0), y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(sx, y + h); ctx.closePath();
      ctx.fillStyle = "#1a4fa6"; ctx.fill();
      { ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.textAlign = "right"; ctx.fillText(p2 + "%", x + w - h * 0.4, y + h / 2 + 1); }
    }
    // 真ん中に薄く「ファン予想」（12/23 Gaku「ODDS ファン予想にしよう」）。字が入る太さの時だけ
    if (h >= 18) { font(ctx, 700, Math.round(h * 0.5), JP); ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.textAlign = "center"; ctx.fillText("ファン予想", x + w / 2, y + h / 2 + 1); }
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  // CSS の linear-gradient(角度, …) を canvas に（帯の位置は％のまま）
  function cssBands(ctx, deg, bands, x0, y0, w, h) {
    const a = deg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(w * dx) + Math.abs(h * dy);
    const cx = x0 + w / 2, cy = y0 + h / 2;
    const g = ctx.createLinearGradient(cx - dx * len / 2, cy - dy * len / 2, cx + dx * len / 2, cy + dy * len / 2);
    g.addColorStop(0, "rgba(255,255,255,0)");
    for (const [p0, p1, al] of bands) {
      g.addColorStop(p0 / 100, "rgba(255,255,255,0)"); g.addColorStop(p0 / 100, `rgba(255,255,255,${al})`);
      g.addColorStop(p1 / 100, `rgba(255,255,255,${al})`); g.addColorStop(p1 / 100, "rgba(255,255,255,0)");
    }
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(x0, y0, w, h);
  }
  function background(ctx) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    cssBands(ctx, 100, [[70, 74, .035], [77, 79, .035]], 0, 0, W, H);
    cssBands(ctx, 100, [[6, 9, .025]], 0, 0, W, H);
  }
  // 見出し＝赤い「//」＋太い斜体（mount.html の .hd h1）。parts＝[{t, c}]。幅に収まる大きさで描き、「//」の後ろの左端を返す
  function slashTitle(ctx, parts, x, y, max, min, maxW) {
    const all = parts.map(p => p.t).join("");
    let px = max;
    for (; px > min; px -= 2) { ifont(ctx, 900, px, JP); if (ctx.measureText("//").width * 0.88 + px * 0.2 + ctx.measureText(all).width + px * 0.3 <= maxW) break; }
    ifont(ctx, 900, px, JP);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const sw = ctx.measureText("/").width;
    ctx.fillStyle = C.red; skewText(ctx, "/", x, y); skewText(ctx, "/", x + sw * 0.76, y);   // letter-spacing:-.12em
    let cx = x + sw * 1.76 + px * 0.2;
    const after = cx;
    for (const p of parts) { ctx.fillStyle = p.c; skewText(ctx, p.t, cx, y); cx += ctx.measureText(p.t).width + (p.gap || 0) * px; }
    return { after, px };
  }

  // 1試合の高さ（バナー16:9＋丸のはみ出し＋ファン予想のバー）。丸・字・バーはバナーの幅に合わせて大きさが決まる
  // 答え合わせ（noBar）はファン予想のバーを出さない＝その分バナーを大きく（12/23 Gaku：答え合わせで出す%は自分の的中率だけ）
  const cellOf = (cw, noBar) => {
    const bh = cw * 9 / 16, d = clamp(cw * 0.2, 40, 128), bar = noBar ? 0 : clamp(cw * 0.075, 15, 44);
    const gap = noBar ? 4 : Math.max(6, d * 0.14);
    return { cw, bh, d, bar, gap, h: bh + d / 2 + gap + bar };
  };
  // 何列にするか：バナーが一番大きくなる列数（4:5 の中に全部入る範囲で）
  function grid(n, aw, ah, noBar, maxCols = 5) {
    let best = null;
    for (let cols = 1; cols <= maxCols; cols++) {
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
       compare: { list:[{ id, name, color, avatar, rate:"66.7" }] },  // 同じ大会のインフルエンサーの的中率（12/30 Gaku）。無し＝null
       ranks: [{ name, pos }],              // 答え合わせの順位：全体ランキングだけ（12/30 Gaku「グループは投稿画像にはいらない」）。pos=null はランク外
                                                   // 12/23 Gaku「YouTuberと並べなくていい。グループ内と、全体ランキングで何位か」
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
    const [band, ava, , ...rest] = await Promise.all([
      img("assets/x/footer_banner.png"), img(data.member.avatar), fonts(all + others.map(o => o.name).join("") + "の勝敗予想結果を予想答え合わせ全体ランキンググループ「」位人中規定数に届かず※/技もラウンドも的中試合" + ((data.compare && data.compare.list) || []).map(c => c.name).join("")),
      ...rows.map(r => img(r.banner)), ...others.map(o => img(o.avatar)),
    ]);
    const banners = rest.slice(0, rows.length), oImgs = rest.slice(rows.length);
    const RES = data.decided > 0;
    const ranks = RES && Array.isArray(data.ranks) ? data.ranks.filter(Boolean).slice(0, 1) : [];

    const cv = document.createElement("canvas");
    cv.width = W * S; cv.height = H * S;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";   // 公式の画像（1280px）を縮めて置く時に粗くならないように（12/30 Gaku「画質気になる」）
    ctx.scale(S, S);
    ctx.textBaseline = "alphabetic";
    background(ctx);

    // ---- 頭：「//ジョビン の勝敗予想」（名前は赤）＋小さく大会・日付・試合数（Xの画像の見出しと同じ・ロゴは下の帯にある） ----
    // 自分の丸の縁：試合前は赤（他のYouTuberの小さい丸と見分ける）。答え合わせでは赤は「当たり」の輪に使うので白に戻す
    const meM = { ...data.member, trim: data.member.trim || (others.length && !RES ? C.redHot : "") };
    // 大会名は番号まで（RIZIN.55／超RIZIN.6／RIZIN LANDMARK 16）。空白で切ると LANDMARK が「RIZIN」だけになる
    const evName = String(data.event.name || ""), evM = evName.match(/^.*?\d+/);
    const evHead = evM ? evM[0] : evName.split(" ")[0];
    SMALL = [];
    const T = slashTitle(ctx, [{ t: String(data.member.name || ""), c: C.redHot, gap: .14 }, { t: RES ? "の予想結果" : "の勝敗予想", c: C.ink }],
      PAD - 6, 112, 96, 56, W - PAD * 2);
    need(T.px, "見出し");
    // 小見出し：44px で入る言い方を選ぶ（12/23 Gaku「タップしないと全部見えないになってない？ルールも踏襲して」）。年→曜日→「を予想」の順に削る
    const dShort = String(data.event.date || "").replace(/^\d{4}\./, ""), dBare = dShort.replace(/（.*?）/, "");
    const subs = [`${evHead}　${dShort}　${data.count}試合を予想`, `${evHead}　${dBare}　${data.count}試合を予想`, `${evHead}　${dBare}　${data.count}試合`, `${evHead}　${data.count}試合`];
    const subW = W - PAD - T.after;
    font(ctx, 700, READ_MIN, JP);
    const sub = subs.find(t => ctx.measureText(t).width <= subW) || subs[subs.length - 1];
    const sb = fit(ctx, sub, 700, JP, READ_MIN, 36, subW);
    need(sb.px, "小見出し");
    font(ctx, 700, sb.px, JP); ctx.fillStyle = C.mute; ctx.textAlign = "left"; ctx.fillText(sb.text, T.after, 174);
    if (data.compare) await Promise.all(data.compare.list.map(async c => { c.img = await img(c.avatar); }));
    let top = RES ? scoreHead(ctx, data, ava, meM, ranks, 200) + 26 : 206;

    // ---- ピタリ🎯（12/30 Gaku「予想結果の画像にはピタリ🎯と目立つように。投稿して自慢できるように」） ----
    // 赤い帯＋当てた試合を大きく（4試合まで・それより多い分は下の並びに札つきで残る）。無い人には何も出さない
    const pitIdx = RES ? rows.map((r, i) => r.mark === "pit" ? i : -1).filter(i => i >= 0) : [];
    const heroIdx = pitIdx.slice(0, 4);
    if (heroIdx.length) top = pitariHead(ctx, pitIdx.length, top - 4) + 18;
    if (heroIdx.length) {
      const n = heroIdx.length, many = rows.length - n > 10;
      const hc = cellOf(n >= 4 ? 236 : n === 3 ? 316 : many ? 330 : 472, true), hg = 22;
      const single = n === 1, hx = single ? PAD : (W - (n * hc.cw + (n - 1) * hg)) / 2;
      heroIdx.forEach((ri, k) => {
        const r = rows[ri], x = hx + k * (hc.cw + hg);
        ctx.save(); ctx.shadowColor = "rgba(255,26,43,.75)"; ctx.shadowBlur = 26;
        rrect(ctx, x - 5, top - 5, hc.cw + 10, hc.bh + 10, 9); ctx.fillStyle = C.redHot; ctx.fill(); ctx.restore();
        drawFight(ctx, { ...r, hero: true }, banners[ri], x, top, hc, meM, ava, others, oImgs);
      });
      if (single) {   // 1試合だけの時は横に、勝った選手と当てた中身を大きく
        const r = rows[heroIdx[0]], tx = PAD + hc.cw + 40, tw = W - PAD - tx;
        const full = (r.names || [])[r.pick === "l" ? 0 : 1] || "";
        let nm = fit(ctx, full, 900, JP, 60, 40, tw);
        if (nm.text !== full && full.includes("・")) nm = fit(ctx, full.split("・").pop(), 900, JP, 60, 40, tw);   // 長い名前は途中で切らず、姓だけにする
        font(ctx, 900, nm.px, JP); ctx.fillStyle = C.ink; ctx.textAlign = "left"; ctx.fillText(nm.text, tx, top + hc.bh * 0.42);
        const hw = fit(ctx, (r.how || r.howShort || "").replace(/（.*?）/g, ""), 900, JP, 72, 44, tw);
        font(ctx, 900, hw.px, JP); ctx.fillStyle = C.redHot; ctx.fillText(hw.text, tx, top + hc.bh * 0.42 + hw.px * 1.3);
      }
      top += hc.h + 24;
    }

    // ---- 予想した試合だけ（公式VSバナー＋予想した側に丸＋ファン予想のバー） ----
    // 下の帯＝Xの画像と同じ固定の帯（tools/x_cards/footer_banner_fix.png をそのまま・12/23 Gaku「今後マジで変えないで」＝加工しない）
    const bandH = band ? W * band.height / band.width : 62, foot = H - bandH;
    let bottom = foot - 14;
    // 下から：出典（YouTuber 本人のカード）・凡例（他の予想者を載せた時）。出典を示せない予想は載せない＝運営の決まり
    // Xの画像の「※」の注記と同じ：右寄せ・薄い灰
    // 12/26 Gaku「下の米はいらない」＝画像には※の注記を書かない（出典は大会ページ・戦績ページに残る）
    for (const t0 of []) {
      if (!t0) continue;
      // 出典のチャンネルが多くて入らない時は「〇〇ほかN」の言い方に（チャンネル名そのものは縮めない）
      font(ctx, 500, 26, JP);
      const t = "※" + (t0 === data.source && data.sourceShort && ctx.measureText("※" + t0).width > W - PAD * 2 ? data.sourceShort : t0);
      const s = fit(ctx, t, 500, JP, 28, 22, W - PAD * 2);
      font(ctx, 500, s.px, JP); ctx.fillStyle = C.mute; ctx.textAlign = "right"; ctx.fillText(s.text, W - PAD, bottom - 2);
      ctx.textAlign = "left";
      bottom -= 40;
    }
    const GP = 18, aw = W - GP * 2, ah = bottom - top;   // 12/26 余白を詰めてバナーを一回り大きく
    const list = rows.map((r, i) => i).filter(i => !heroIdx.includes(i));   // 大きく出したピタリは並びから抜く
    const G = grid(Math.max(1, list.length), aw, ah, RES, heroIdx.length || data.compare ? 8 : 5), cell = cellOf(G.cw, RES);
    const spare = Math.max(0, ah - (G.nr * cell.h + G.gy * (G.nr - 1)));
    const gy = G.gy + (G.nr > 1 ? Math.min(60, spare / (G.nr + 1)) : 0);   // 上下に空きを溜めず、行の間に配る
    const gridH = G.nr * cell.h + gy * (G.nr - 1);
    const y0 = top + Math.max(0, (ah - gridH) / 2);
    list.forEach((src, i) => {
      const r = rows[src];
      const ri = Math.floor(i / G.cols), inRow = Math.min(G.cols, list.length - ri * G.cols), ci = i % G.cols;
      const rowW = inRow * G.cw + (inRow - 1) * G.gx;
      const x = GP + (aw - rowW) / 2 + ci * (G.cw + G.gx), y = y0 + ri * (cell.h + gy);
      drawFight(ctx, r, banners[src], x, y, cell, meM, ava, others, oImgs);
    });

    // ---- 一番下の帯（Gaku「一番下にはもちろんバナー」）＝Xの画像と同じ固定の帯 ----
    if (SMALL.length) console.warn("[ShareCard] タイムラインで読めない大きさの字（44px未満）:", SMALL.join("／"));
    cv.readCheck = SMALL.slice();
    if (band) ctx.drawImage(band, 0, foot, W, bandH);
    else {   // 帯の画像が読めない時だけ字で
      ctx.fillStyle = "#0a0a0c"; ctx.fillRect(0, foot, W, bandH);
      font(ctx, 900, 30, JP); ctx.fillStyle = C.ink; ctx.textAlign = "left"; ctx.fillText(`予想番付　${TAG}`, PAD, foot + bandH * 0.66);
      ifont(ctx, 900, 30, JP); ctx.textAlign = "right"; ctx.fillText(SITE, W - PAD, foot + bandH * 0.66); ctx.textAlign = "left";
    }
    return cv;
  }

  // ---- ピタリの帯：赤い斜めの面に「ピタリ🎯 2試合」＋右に何を当てたか。返り値＝帯の下端 ----
  function pitariHead(ctx, n, y) {
    const h = 92, x = PAD, w = W - PAD * 2, k = 22;
    ctx.save(); ctx.shadowColor = "rgba(255,26,43,.55)"; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - k, y + h); ctx.lineTo(x, y + h); ctx.closePath();
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, C.redHot); g.addColorStop(1, "#b50d1a");
    ctx.fillStyle = g; ctx.fill(); ctx.restore();
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = "#fff";
    let cx = x + 44; const base = y + 71;
    ifont(ctx, 900, 72, JP); skewText(ctx, "ピタリ", cx, base); cx += ctx.measureText("ピタリ").width + 8;
    font(ctx, 400, 66, JP); ctx.fillText("🎯", cx, base - 2); cx += ctx.measureText("🎯").width + 18;
    ifont(ctx, 400, 78, DISP); ctx.fillText(String(n), cx, base + 1); cx += ctx.measureText(String(n)).width + 8;
    font(ctx, 900, 44, JP); ctx.fillText("試合", cx, base - 3); cx += ctx.measureText("試合").width + 26;
    const t = fit(ctx, "技もラウンドも的中", 900, JP, 46, READ_MIN, x + w - 40 - cx);
    need(t.px, "ピタリの説明");
    font(ctx, 900, t.px, JP); ctx.textAlign = "right"; ctx.fillText(t.text, x + w - 40, base - 4); ctx.textAlign = "left";
    return y + h;
  }

  // ---- 答え合わせの頭：成績の札（Xの画像の .me の箱＝左に赤い縦線・暗い面）。返り値＝札の下端 ----
  // 12/23 Gaku「勝敗予想結果は美食会で作った感じのものがいい。何%だったのか」→「%は自分の的中率」
  // 順位は「YouTuberと並べなくていい。グループ内と、全体ランキングで何位か」（12/23）
  function scoreHead(ctx, data, ava, meM, ranks, y) {
    // 12/30 Gaku「インフルエンサーとの比較も入れて」＝data.compare（同じ大会の的中率）。段を足した分、全体の順位は的中率の右に上げて縦を空ける
    const cmp = data.compare && data.compare.list.length ? data.compare : null;
    const topRank = cmp && ranks.length ? ranks[0] : null;
    if (topRank) ranks = ranks.slice(1);
    const x = PAD, w = W - PAD * 2, h1 = 150, rh = 72, hr = h1 + (ranks.length ? 14 + rh * ranks.length + 8 : 0), h = hr + (cmp ? 116 : 0);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#17171c"); g.addColorStop(1, "#0f0f13");
    rrect(ctx, x, y, w, h, 6); ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = C.red; ctx.fillRect(x, y, 10, h);
    // 上の段：自分の丸＋的中率（Anton の斜体・赤・小数1桁＝サイトと同じ）＋右に何試合中何試合
    const AD = 112, acx = x + 30 + AD / 2, acy = y + h1 / 2;
    icon(ctx, ava, meM, acx, acy, AD);
    const rate = data.decided ? (data.hits / data.decided * 100).toFixed(1) : "0.0";
    const rx = acx + AD / 2 + 26;
    ifont(ctx, 400, 124, DISP); ctx.fillStyle = C.redHot; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillText(rate, rx, y + 128);
    const rw = ctx.measureText(rate).width;
    font(ctx, 900, 52, JP); ctx.fillText("%", rx + rw + 6, y + 128);
    const bx = rx + rw + 6 + ctx.measureText("%").width + 30, bw = x + w - 28 - bx;
    const l1 = fit(ctx, `${data.decided}試合中${data.hits}試合的中`, 900, JP, 48, 36, bw);
    need(l1.px, "何試合中何試合");
    font(ctx, 900, l1.px, JP); ctx.fillStyle = C.ink; ctx.fillText(l1.text, bx, y + (topRank ? 66 : 96));
    if (topRank) {
      let tx = bx; const by = y + 130;
      const put = (t, f, c, dy = 0) => { f(); ctx.fillStyle = c; ctx.fillText(t, tx, by + dy); tx += ctx.measureText(t).width; };
      put("全体ランキング", () => font(ctx, 700, READ_MIN, JP), C.ink); tx += 14;   // 「何人中」は出さない（12/30 Gaku）
      if (topRank.pos) {
        const c = topRank.pos === 1 ? C.redHot : C.ink;
        put(String(topRank.pos), () => ifont(ctx, 400, 70, DISP), c, 3); tx += 6;
        put("位", () => font(ctx, 900, READ_MIN, JP), c);
      } else put("ランク外", () => font(ctx, 900, READ_MIN, JP), C.mute);
    }
    // 下の段：順位を1行ずつ（左＝何の順位か／右＝Anton の数字＋位＋何人中）。数え方はサイトのランキングと同じ（picks.html が数えて渡す）
    if (ranks.length) {
      ctx.fillStyle = C.line; ctx.fillRect(x + 30, y + h1 + 6, w - 58, 2);
      ranks.forEach((r, i) => {
        const ry = y + h1 + 14 + i * rh, base = ry + rh / 2 + 16, R = x + w - 28;
        // 右から：何人中 → 位 → 数字（ランク外は字だけ）
        ctx.textAlign = "right";
        let lx = R;
        if (r.pos) {
          ctx.fillStyle = r.pos === 1 ? C.redHot : C.ink;
          font(ctx, 900, READ_MIN + 4, JP); ctx.fillText("位", lx, base);
          lx -= ctx.measureText("位").width + 6;
          ifont(ctx, 400, 76, DISP); ctx.fillText(String(r.pos), lx, base + 4);
          lx -= ctx.measureText(String(r.pos)).width + 26;
        } else {
          font(ctx, 900, READ_MIN, JP); ctx.fillStyle = C.mute; ctx.fillText("ランク外", lx, base);
          lx -= ctx.measureText("ランク外").width + 26;
        }
        // 何の順位か（グループ名は利用者が付けた名前＝長ければ縮める。見出しの点検の対象）
        ctx.textAlign = "left";
        const lb = fit(ctx, r.name || "", 700, JP, READ_MIN, 30, lx - (x + 34));
        need(lb.px, "順位の見出し");
        font(ctx, 700, lb.px, JP); ctx.fillStyle = C.ink; ctx.fillText(lb.text, x + 34, base);
      });
    }
    if (cmp) {
      const y0 = y + hr, n = cmp.list.length, AD2 = 74, cw = (w - 58) / 3;
      ctx.fillStyle = C.line; ctx.fillRect(x + 30, y0 + 4, w - 58, 2);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";   // 見出しは付けない（12/30 Gaku「YouTuberと比べると　いらない」）＝顔と、この大会の的中率だけ
      cmp.list.slice(0, 3).forEach((c, i) => {
        const cx0 = x + 34 + i * cw, acy = y0 + 61;
        icon(ctx, c.img || null, { id: c.id, name: c.name, color: c.color || "#4a4a55" }, cx0 + AD2 / 2 + 2, acy, AD2);
        const nx = cx0 + AD2 + 14, tw = cw - AD2 - 34;   // 名前と隣の顔の間を22px空ける
        const nm = fit(ctx, c.name, 700, JP, 32, 22, tw);
        font(ctx, 700, nm.px, JP); ctx.fillStyle = C.ink; ctx.fillText(nm.text, nx, acy - 10);
        ifont(ctx, 400, 54, DISP); ctx.fillText(c.rate, nx, acy + 42);
        const rw2 = ctx.measureText(c.rate).width;
        font(ctx, 900, 28, JP); ctx.fillText("%", nx + rw2 + 5, acy + 42);
      });
    }
    ctx.textAlign = "left";
    return y + h;
  }

  function drawFight(ctx, r, ban, x, y, c, m, ava, others = [], oImgs = []) {
    const { cw, bh, d, bar } = c, rad = Math.max(4, cw * 0.018);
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
      rrect(ctx, x + (cw - tw) / 2, y + (bh - th) / 2, tw, th, 4); ctx.fillStyle = "#1b1b22"; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = "#3a3a44"; ctx.stroke();
      ctx.fillStyle = "#e8e8ee"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.off, x + cw / 2, y + bh / 2 + 1);
    }
    ctx.restore();
    // 勝った側の札（WIN＋決着）＝上の隅
    if (r.win && !r.off) {
      const px = Math.round(clamp(cw * 0.07, 13, 44)), pad = px * 0.5, sx = r.win === "l" ? x + rad : x + cw - rad;
      ifont(ctx, 400, px * 1.1, DISP); const w1 = ctx.measureText("WIN").width;
      font(ctx, 900, px * 0.82, JP); const w2 = r.res ? ctx.measureText(r.res).width : 0;
      const tw = w1 + (w2 ? w2 + px * 0.4 : 0) + pad * 2, th = px * 1.6, tx = r.win === "l" ? sx : sx - tw, ty = y + rad;
      rrect(ctx, tx, ty, tw, th, 3); ctx.fillStyle = C.red; ctx.fill();
      ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ifont(ctx, 400, px * 1.1, DISP); ctx.fillText("WIN", tx + pad, ty + th / 2 + 1);
      if (w2) { font(ctx, 900, px * 0.82, JP); ctx.fillText(r.res, tx + pad + w1 + px * 0.4, ty + th / 2 + 1); }
      ctx.textBaseline = "alphabetic";
    }
    // 予想した側に丸（バナーの下端にまたがる）＋決着
    const inset = Math.max(8, cw * 0.04), L = r.pick === "l";
    const cx = L ? x + inset + d / 2 : x + cw - inset - d / 2, cy = y + bh;
    const crowd = (r.crowd || []).filter(q => others[q.k]);
    // 他の予想者の小さい丸：その選手の側に、外の角から内へ重ねて並べる（自分の側は自分の丸の内隣から）。入りきらない分は「+N」
    if (crowd.length) {
      // 12/26 Gaku「インフルエンサーのロゴの重なりが大きくて誰が誰だかわからない」＝重ねずに並べる（すき間は少しだけ）。入りきらない分は「+N」
      const di = clamp(d * 0.46, 14, 60), step = di * 1.08;   // 12/26 Gaku「インフルエンサーは丸を小さくする」＝小さくして重ねずに多く並べる
      for (const sd of ["l", "r"]) {
        const list = crowd.filter(q => q.side === sd);
        if (!list.length) continue;
        const dir = sd === "l" ? 1 : -1, mine = sd === r.pick;
        const edge = sd === "l" ? x + inset : x + cw - inset, seam = x + cw / 2 - dir * 4;
        const first = mine ? cx + dir * (d / 2 + di * 0.62) : edge + dir * di / 2;   // 自分の側は自分の丸の隣から（重ねない）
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
    if (r.mark === "pit") {   // ピタリ＝赤い札（勝敗に加えて決まり手とラウンドまで）
      // 大きく出した試合（hero）は当てた中身を、並びの中は「ピタリ🎯」を札に書く
      let pt = r.hero ? (r.how || r.howShort || "ピタリ🎯") : "ピタリ🎯";
      font(ctx, 900, lpx, JP);
      if (r.hero && ctx.measureText(pt).width + lpx * 0.9 > room && r.howShort) pt = r.howShort;
      const tw = ctx.measureText(pt).width + lpx * 0.9, th = lpx * 1.35;
      rrect(ctx, L ? ax : ax - tw, ly - th / 2, tw, th, 3); ctx.fillStyle = C.redHot; ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(pt, L ? ax + tw / 2 : ax - tw / 2, ly + 1);
    } else if (r.how) {
      let t = r.how;
      font(ctx, 900, lpx, JP);
      if (ctx.measureText(t).width > room && r.howShort) t = r.howShort;   // 技の名前が入らなければ「一本 2R」に（略さず、決着の言い方を変える）
      const f2 = fit(ctx, t, 900, JP, lpx, Math.max(12, lpx - 8), room);
      font(ctx, 900, f2.px, JP); ctx.fillStyle = r.mark === "miss" || r.off ? "#9a9aa2" : C.ink;
      ctx.fillText(f2.text, ax, ly + 1);
    }
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    // ファン予想のバー（答え合わせでは出さない）
    if (bar) { const o = r.odds || [0, 0]; oddsBar(ctx, x, y + bh + d / 2 + c.gap, cw, bar, o[0], o[1]); }
  }

  // 書き出し：JPEG（品質0.94）。PNG は写真が多いと3〜4MB・書き出しに1秒以上かかり、Xも結局JPEGに直す。
  // 2倍の大きさで書くので、字の縁はJPEGでも崩れない（12/23 実測：19試合で PNG 3.7MB／JPEG 0.8MB）
  function toBlob(cv, q = 0.97) {
    return new Promise(res => cv.toBlob(j => j ? res(j) : cv.toBlob(res, "image/png"), "image/jpeg", q));
  }

  window.ShareCard = { render, toBlob, W, H };
})();
