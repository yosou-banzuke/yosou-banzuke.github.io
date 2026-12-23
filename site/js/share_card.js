// 予想カードの画像＝Xにそのまま貼る1枚（2026-12-23）。
// Gaku 12/23「自分の予想をペライチでまとめて…Xにそのまま投稿できる…サイズもバッチリ…一番下にはもちろんバナー…
//   自分が予想したカードだけがまとまって…シェアによって広まる」。
// 規格は pr/x_posts/X画像の規格.md：縦4:5（1080×1350）＝スマホでもPCでも切られず大きく出る・2倍で書き出し・
//   読ませる文字は44px以上（長い名前だけ、名の部分に縮めてもはみ出す時に限り40pxまで）。
// 顔は選手の写真（highlight_url＝サイト内の assets/fighters/）。外の写真（RIZINのCDN）は canvas を汚して書き出せなくなるので使わない。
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
    const specs = [`900 64px ${JP}`, `700 44px ${JP}`, `400 44px ${JP}`, `700 44px ${NUM}`, `400 84px ${DISP}`];
    try { await Promise.all(specs.map(s => document.fonts.load(s, text))); await document.fonts.ready; } catch (e) { /* 読めなくても描く */ }
  }

  const font = (ctx, w, px, fam) => { ctx.font = `${w} ${px}px ${fam}`; };
  // 幅に収まる字の大きさ（max→min）。min でも入らなければ末尾を「…」で切る
  function fit(ctx, text, w, fam, max, min, maxW) {
    for (let px = max; px >= min; px -= 2) { font(ctx, w, px, fam); if (ctx.measureText(text).width <= maxW) return { text, px }; }
    font(ctx, w, min, fam);
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return { text: t + "…", px: min };
  }
  // 選手名は略さない（どれが姓かは名前ごとに違う＝機械で縮めると固有名詞を間違える。ヤマザト・エンゾ・マサミ→「マサミ」になっていた）。
  // まず1行で44px以上（40pxまで）。入らなければ「・」・“愛称”の後ろ・漢字とカタカナの境目で2行に分け、段に入る大きさで出す
  function splitPoints(name) {
    const pts = [], openQ = name.search(/[“"]/);
    for (let i = 1; i < name.length; i++) {
      const a = name[i - 1], b = name[i];
      if (a === "・") pts.push(i);
      else if (/[”"]/.test(a) && openQ >= 0 && openQ < i - 1) pts.push(i);
      else if (/[\u4E00-\u9FFF々]/.test(a) && /[\u30A1-\u30FA]/.test(b)) pts.push(i);
      else if (/[\u30A1-\u30FA]/.test(a) && /[\u4E00-\u9FFF々]/.test(b)) pts.push(i);
    }
    return pts;
  }
  function fitName(ctx, name, max, maxW, hBudget) {
    // 1行で入る一番大きい字。40px以上ならそれで決まり。40px未満なら2行に分けた時と比べて、字が大きくなる方を使う
    let one = 0;
    for (let px = Math.min(max, Math.floor(hBudget / 1.08)); px >= 26; px--) { font(ctx, 900, px, JP); if (ctx.measureText(name).width <= maxW) { one = px; break; } }
    if (one >= 40) return { lines: [name], px: one };
    const top = Math.min(max, Math.floor(hBudget / 2 / 1.08));
    let best = null;
    for (const p of splitPoints(name)) {
      const l1 = name.slice(0, p), l2 = name.slice(p);
      for (let px = top; px >= 26; px--) {
        font(ctx, 900, px, JP);
        if (Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) <= maxW) { if (!best || px > best.px) best = { lines: [l1, l2], px }; break; }
      }
    }
    if (best && best.px > one) return best;
    if (one) return { lines: [name], px: one };
    const sm = fit(ctx, name, 900, JP, 40, 26, maxW);
    return { lines: [sm.text], px: sm.px };
  }

  // 顔を丸く切り抜く。公式の立ち姿の写真は顔が上から約3割の所＝そこを中心に、幅の56%の正方形を切る
  function face(ctx, im, cx, cy, d, ring, dim) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = "#1b1b23"; ctx.fill();
    if (im) {
      ctx.clip();
      const side = im.width * 0.56, sx = (im.width - side) / 2, sy = Math.max(0, im.height * 0.29 - side / 2);
      if (dim) { ctx.globalAlpha = 0.5; try { ctx.filter = "grayscale(1)"; } catch (e) {} }
      ctx.drawImage(im, sx, sy, side, side, cx - d / 2, cy - d / 2, d, d);
    }
    ctx.restore();
    if (ring) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.lineWidth = Math.max(3, d * 0.06); ctx.strokeStyle = ring; ctx.stroke(); ctx.restore(); }
  }
  function avatar(ctx, im, m, cx, cy, d) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(m.color || "") ? m.color : "#e60012"; ctx.fill();
    if (im) {
      ctx.clip();
      const s = Math.min(im.width, im.height);
      ctx.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, cx - d / 2, cy - d / 2, d, d);
    } else {
      font(ctx, 900, d * 0.46, JP); ctx.fillStyle = window.isLightColor && window.isLightColor(m.color || "#e60012") ? "#0a0a0d" : "#fff";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(m.name || "?").trim().slice(0, 1), cx, cy + d * 0.02);
    }
    ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, d / 2 + 4, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,.14)"; ctx.stroke(); ctx.restore();
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // 当たり外れの札（試合が終わってから）：ピタリ＝金・○＝緑・✕＝暗い赤
  function mark(ctx, kind, cx, cy, d) {
    if (!kind || kind === "cxl") return;
    const bg = kind === "pit" ? C.goldHot : kind === "hit" ? "#1f8a3e" : "#3a0e14";
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#08080b"; ctx.stroke();
    font(ctx, 900, d * 0.6, JP); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = kind === "pit" ? "#141009" : kind === "hit" ? "#fff" : "#ff6b75";
    ctx.fillText(kind === "pit" ? "◎" : kind === "hit" ? "○" : "✕", cx, cy + d * 0.03);
    ctx.restore();
  }

  function background(ctx) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    let g = ctx.createRadialGradient(W, 0, 0, W, 0, W * 1.1);
    g.addColorStop(0, "rgba(230,0,18,.26)"); g.addColorStop(.55, "rgba(230,0,18,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(0, H * 0.82, 0, 0, H * 0.82, W * 0.8);
    g.addColorStop(0, "rgba(212,175,55,.09)"); g.addColorStop(1, "rgba(212,175,55,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // サイトのカードと同じ斜めの細線
    ctx.save(); ctx.strokeStyle = "rgba(255,255,255,.022)"; ctx.lineWidth = 2;
    for (let x = -H; x < W + H; x += 46) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H * 0.47, H); ctx.stroke(); }
    ctx.restore();
  }
  function gradBar(ctx, y, h) {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, C.red); g.addColorStop(.4, C.redHot); g.addColorStop(1, C.gold);
    ctx.fillStyle = g; ctx.fillRect(0, y, W, h);
  }

  /* data = {
       event: { name, date },             // date は表示用の文字（2026.12.31（木））
       member: { id, name, color, avatar },// avatar は画像のURL（無ければ頭文字）
       count, decided, hits, pitari,       // count＝予想した試合数。decided＞0 なら答え合わせの形
       source,                             // 出典の一行（YouTuber の予想だけ）。無ければ null
       rows: [{ side: "red"|"blue", winner: { name, photo }, opp: { name, photo }, how, mark: null|"hit"|"miss"|"pit"|"cxl" }],
     } */
  async function render(data, opt = {}) {
    const S = opt.scale || 2;   // 見本（TOPの小さい絵）は1倍で軽く
    const rows = data.rows || [];
    const all = [data.event.name, data.event.date, data.member.name, TAG, SITE, "あなたも予想しよう勝敗予想試合中的中ピタリvs出典…○✕◎・",
      data.source || "", ...rows.flatMap(r => [r.winner.name, r.opp.name, r.how || ""])].join("");
    const [logo, ava, ...faces] = await Promise.all([
      img("assets/logo/yosou_banzuke_hi.png"), img(data.member.avatar), fonts(all).then(() => null),
      ...rows.flatMap(r => [img(r.winner.photo), img(r.opp.photo)]),
    ]).then(a => [a[0], a[1], ...a.slice(3)]);

    const cv = document.createElement("canvas");
    cv.width = W * S; cv.height = H * S;
    const ctx = cv.getContext("2d");
    ctx.scale(S, S);
    ctx.textBaseline = "alphabetic";
    background(ctx);

    // ---- 頭：ロゴ・日付・大会名・予想した人 ----
    if (logo) ctx.drawImage(logo, PAD, 44, 60 * logo.width / logo.height, 60);
    font(ctx, 700, 44, NUM); ctx.fillStyle = C.muted; ctx.textAlign = "right"; ctx.fillText(data.event.date || "", W - PAD, 94);
    ctx.textAlign = "left";
    const ev = String(data.event.name || ""), sp = ev.indexOf(" ");
    const evHead = sp > 0 ? ev.slice(0, sp) : ev, evRest = sp > 0 ? ev.slice(sp + 1) : "";
    const eh = fit(ctx, evHead, 400, DISP, 84, 56, W - PAD * 2);
    font(ctx, 400, eh.px, DISP); ctx.fillStyle = C.text; ctx.fillText(eh.text, PAD, 196);
    const ehW = ctx.measureText(eh.text).width;
    if (evRest) {   // 副題は同じ行に44px以上で入る時だけ（入らなければ出さない＝大会は頭の名前で分かる）
      font(ctx, 700, 44, JP);
      const room = W - PAD - (PAD + ehW + 22);
      if (ctx.measureText(evRest).width <= room) { ctx.fillStyle = "#c9c9d2"; ctx.fillText(evRest, PAD + ehW + 22, 194); }
    }
    const AD = 116, ay = 222;
    avatar(ctx, ava, data.member, PAD + AD / 2, ay + AD / 2, AD);
    const nx = PAD + AD + 28;
    const nm = fit(ctx, String(data.member.name || ""), 900, JP, 68, 48, W - PAD - nx);
    font(ctx, 900, nm.px, JP); ctx.fillStyle = "#fff"; ctx.fillText(nm.text, nx, ay + 62);
    const sub = data.decided
      ? `勝敗予想 ${data.decided}試合中${data.hits}試合的中${data.pitari ? `・ピタリ${data.pitari}` : ""}`
      : `勝敗予想 ${data.count}試合`;
    const sb = fit(ctx, sub, 700, JP, 46, 44, W - PAD - nx);
    font(ctx, 700, sb.px, JP); ctx.fillStyle = C.goldHot; ctx.fillText(sb.text, nx, ay + 114);
    gradBar(ctx, 360, 6);

    // ---- 予想した試合だけ ----
    const top = 386, foot = 1152;
    let bottom = foot - 18;
    if (data.source) {   // YouTuber の予想は出典を画像の中にも（出典を示せない予想は載せない＝運営の決まり）
      const s = fit(ctx, data.source, 400, JP, 40, 30, W - PAD * 2);
      font(ctx, 400, s.px, JP); ctx.fillStyle = "#a4a4b0"; ctx.fillText(s.text, PAD, bottom - 6);
      bottom -= 58;
    }
    const n = rows.length, cols = n <= 6 ? 1 : n <= 20 ? 2 : 3, gap = 24;
    const nr = Math.max(1, Math.ceil(n / cols));
    const colW = (W - PAD * 2 - gap * (cols - 1)) / cols;
    // 予想が少ない時（1〜3試合）は段を大きく。段の塊は上下の真ん中に置く（1試合だけで下が大きく空かないように）
    const big = cols === 1 && n <= 3;
    const rowH = Math.min(big ? 210 : cols === 1 ? 128 : 150, (bottom - top) / nr);
    const d = Math.min(rowH - (cols === 1 ? 22 : 14), big ? 168 : cols === 1 ? 104 : 96), d2 = Math.round(d * 0.5);
    const y0 = top + Math.max(0, ((bottom - top) - rowH * nr) / 2);
    rows.forEach((r, i) => {
      // 2列以上は列ごとに上から下へ（左の列＝メインから、右の列へ続く）。左右交互だと目が行き来して読みにくい
      const c = cols === 1 ? 0 : Math.floor(i / nr), ri = cols === 1 ? i : i % nr;
      const x = PAD + c * (colW + gap), y = y0 + ri * rowH, cy = y + rowH / 2;
      ctx.save();
      if (r.mark === "cxl" || r.mark === "miss") ctx.globalAlpha = r.mark === "cxl" ? 0.35 : 0.62;
      const ring = r.side === "red" ? C.redHot : C.blueHot;
      // 負けると予想した側の顔を小さく沈めて右下に重ねる＝誰と誰の試合かを、字を足さずに見せる
      face(ctx, faces[i * 2 + 1], x + d * 0.92, cy + d * 0.26, d2, "#08080b", true);
      face(ctx, faces[i * 2], x + d / 2, cy, d, ring, false);
      ctx.restore();
      mark(ctx, r.mark, x + d * 0.12, y + (rowH - d) / 2 + d * 0.12, Math.max(40, d * 0.42));
      ctx.save();
      if (r.mark === "cxl" || r.mark === "miss") ctx.globalAlpha = r.mark === "cxl" ? 0.35 : 0.62;
      const tx = x + d * 0.92 + d2 / 2 + 18, tw = x + colW - tx;
      // 2段目＝決着（金）＋1列の時は「vs 相手」。段の高さが足りる時だけ
      const how = r.mark === "cxl" ? "中止" : (r.how || "");
      const opp = cols === 1 ? `vs ${r.opp.name || ""}` : "";
      const sub = rowH >= (cols === 1 ? 108 : 112) && (how || opp);
      const nf = fitName(ctx, r.winner.name || "", big ? 76 : cols === 1 ? 64 : 52, tw, rowH - 12 - (sub ? 50 : 0));
      const subPx = sub ? (nf.lines.length > 1 ? 38 : 44) : 0;
      const lh = nf.px * 1.08, blockH = nf.lines.length * lh + (sub ? subPx * 1.2 : 0);
      let yy = cy - blockH / 2;
      ctx.textBaseline = "middle";
      font(ctx, 900, nf.px, JP); ctx.fillStyle = "#fff";
      nf.lines.forEach(t => { ctx.fillText(t, tx, yy + lh / 2 + 1); yy += lh; });
      if (sub) {
        const ly = yy + subPx * 0.6;
        font(ctx, 700, subPx, JP);
        let lx = tx;
        if (how) { ctx.fillStyle = r.mark === "cxl" ? "#ff6b6b" : C.goldHot; ctx.fillText(how, lx, ly); lx += ctx.measureText(how).width + 22; }
        if (opp && lx < x + colW - 80) {
          const o = fit(ctx, opp, 400, JP, subPx, Math.min(subPx, 40), x + colW - lx);
          font(ctx, 400, o.px, JP); ctx.fillStyle = C.muted; ctx.fillText(o.text, lx, ly);
        }
      }
      ctx.textBaseline = "alphabetic";
      ctx.restore();
      const last = cols === 1 ? i === n - 1 : (ri === nr - 1 || i === n - 1);
      if (!last) { ctx.fillStyle = C.line; ctx.fillRect(x, y + rowH - 1, colW, 2); }   // 段の区切りの細線
    });

    // ---- 一番下のバナー（Gaku「一番下にはもちろんバナー」） ----
    const by = foot;
    ctx.fillStyle = "#0f0f14"; ctx.fillRect(0, by, W, H - by);
    const g = ctx.createRadialGradient(W * 0.85, H, 0, W * 0.85, H, 520);
    g.addColorStop(0, "rgba(230,0,18,.28)"); g.addColorStop(1, "rgba(230,0,18,0)");
    ctx.fillStyle = g; ctx.fillRect(0, by, W, H - by);
    gradBar(ctx, by, 8);
    if (logo) ctx.drawImage(logo, PAD, by + 40, 66 * logo.width / logo.height, 66);
    font(ctx, 900, 46, JP); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(TAG, PAD, by + 166);
    // 右：あなたも予想しよう（赤い札）＋サイトの名前
    font(ctx, 900, 44, JP);
    const cta = "あなたも予想しよう", cw = ctx.measureText(cta).width + 56, cx0 = W - PAD - cw;
    rrect(ctx, cx0, by + 36, cw, 76, 38); ctx.fillStyle = C.red; ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(cta, cx0 + cw / 2, by + 90);
    font(ctx, 700, 48, NUM); ctx.fillStyle = C.goldHot; ctx.textAlign = "right"; ctx.fillText(SITE, W - PAD, by + 168);
    ctx.textAlign = "left";
    return cv;
  }

  // 書き出し：JPEG（品質0.94）。PNG は写真が多いと3〜4MB・書き出しに1秒以上かかり、Xも結局JPEGに直す。
  // 2倍の大きさで書くので、字の縁はJPEGでも崩れない（12/23 実測：19試合で PNG 3.7MB／JPEG 0.8MB）
  function toBlob(cv, q = 0.94) {
    return new Promise(res => cv.toBlob(j => j ? res(j) : cv.toBlob(res, "image/png"), "image/jpeg", q));
  }

  window.ShareCard = { render, toBlob, W, H };
})();
