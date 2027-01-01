/* 画像に載せる作品名の組み方（/2026best のプレビューと、/best の画像で共用）。
   書体は Compl JP の Medium だけ。字の大きさはレイアウトごとに固定し、長くても縮めない。
   幅いっぱいまで入れて折り返し、2行まで。入らない分は「…」。言葉の切れ目を探すような調整はしない
   （行頭に「ー」「・」「っ」や閉じかっこ、行末に開きかっこを置かないことだけ守る） */
const Titles = (() => {
  const c = document.createElement("canvas").getContext("2d"), TF = (f) => `500 ${f}px "Compl JP","Hiragino Sans",sans-serif`, NF = (f) => JP ? TF(f) : `600 ${f}px "Oswald","Compl JP",sans-serif`, RF = (f) => JP ? TF(f) : `700 ${f}px "Oswald","Compl JP","Hiragino Sans",sans-serif`;
  /* お試し（stg だけ・一時的）：順位の数字を、すべて日本語の書体にする。本番の住所では、いつも Oswald */
  const TRY = !/^(www\.)?cinemaladder\.com$/.test(location.hostname), KEY = "cl_try_num_jp"; let JP = false; try { JP = TRY && localStorage.getItem(KEY) === "1"; } catch (e) {}
  const HEAD = /^[ー〜～・、。，．：；！？:;,.!?）)」』】〉》］\]…々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ／/☆★♪]/, TAIL = /[（(「『【〈《［\[]$/;
  function wrap(t, w, f) {
    c.font = TF(f); const W = (s) => c.measureText(s).width; t = (t || "").replace(/[\s\u3000]+/g, " ").trim();
    if (W(t) <= w) return [t];
    const u = t.match(/[A-Za-z0-9À-ɏ'’&.]+|./gu); let n = 0, a = "";
    while (n < u.length && W(a + u[n]) <= w) a += u[n++];
    if (!n) return [cut(t, w, W)];
    let k = n; while (k > 1 && (HEAD.test(u[k]) || TAIL.test(u[k - 1]))) k--;
    if (k > 1 || n === 1) n = k;
    const b = u.slice(n).join("").trim(); return [u.slice(0, n).join("").trim(), W(b) <= w ? b : cut(b, w, W)];
  }
  const cut = (s, w, W) => { const a = [...s]; while (a.length && W(a.join("") + "…") > w) a.pop(); return a.join("").replace(/[\s・：:／（(「『]+$/, "") + "…"; };
  /* 順位の数字の幅と、作品名までのすき間 */
  const num = (i, f) => { c.font = NF(f); return c.measureText(String(i + 1)).width + f * 0.45; };
  /* 「1位を大きく」の1位：和文は基準線より下まで字がある（漢字で約 .077）ので、大きな数字を少し下げて下端をそろえる。
     作品名の横に並ぶ小さい数字（at）は、作品名と下端をそろえてから、画像の LIFT px だけ上げる */
  const DROP = 0.065, LIFT = 1;
  /* 行の中央 y にそろえるとき（リスト・3枚＋全部）の、作品名の1行目と、順位の数字のベースライン。.38 と .405 は、字の中心の高さ */
  const midT = (y, f, n) => y + f * 0.38 - (n - 1) * f * 1.3 / 2, midN = (y, s) => y + s * (JP ? 0.38 : 0.405);
  /* 書き換えたタイトルの組み方。HB：置き場所（v:90度回す　x:左端、v のときは右端　y:上端　len:字の並ぶ向きの長さ　th:行の重なる向きの幅　max:いちばん大きい字　n:行数の上限　z:ロゴの大きさの元）。
     1行から n 行までを試し、いちばん大きく出せる分け方を選ぶ。言葉の途中では、なるべく分けない */
  const HB = { tall: { grid: { v: 1, x: 1036, y: 40, len: 776, th: 150, max: 70.4, n: 2, z: 70.4 }, only: { x: 60, y: 1096, len: 960, th: 126, max: 92, n: 2 }, three: { x: 24, y: 1290, len: 860, th: 49, max: 42, n: 1 }, big: { v: 1, x: 1020, y: 646, len: 268, th: 120, max: 43.5, n: 4, z: 43.5 }, list: { x: 60, y: 37, len: 700, th: 84, max: 60, n: 2 } },
    wide: { grid: { v: 1, x: 1184, y: 20, len: 435, th: 64, max: 36, n: 2 }, only: { x: 48, y: 570, len: 925, th: 51, max: 44, n: 1 }, three: { v: 1, x: 1180, y: 22, len: 435, th: 54, max: 36, n: 2 }, big: { v: 1, x: 1152, y: 44, len: 205, th: 88, max: 33.3, n: 4, z: 33.3 }, list: { x: 48, y: 26, len: 850, th: 51, max: 44, n: 1 } } }, HF = (f) => `800 ${f}px "LINE Seed JP","Hiragino Sans",sans-serif`, HL = 1.15;
  const seg = (() => { try { return new Intl.Segmenter("ja", { granularity: "word" }); } catch { return null; } })();
  /* 言葉のまとまり：ひらがなと、行頭に置けない字は前へ、開きかっこと数字は後ろへ。漢字・カタカナに続く数字は前へもつなぐ（ベスト10、傑作10選） */
  const words = (t) => { const o = []; for (const x of seg ? [...seg.segment(t)].map((s) => s.segment) : t.match(/[A-Za-z0-9'’&.]+|./gu) || []) { const p = o.at(-1); if (p && (/^[ぁ-ゖ\s]+/.test(x) || HEAD.test(x) || TAIL.test(p) || /[0-9０-９]$/.test(p) || (/^[0-9０-９]/.test(x) && /[ァ-ヶー一-龠々]$/.test(p)))) o[o.length - 1] += x; else o.push(x); } return o; };
  const split = (u, n, W) => { let best = null; const go = (i, k, a, m) => { if (best && m >= best.m) return; if (k === 1) { const s = u.slice(i).join("").trim(), w = Math.max(m, W(s)); if (s && (!best || w < best.m)) best = { m: w, l: [...a, s] }; return; } for (let j = i + 1; j <= u.length - k + 1; j++) { const s = u.slice(i, j).join("").trim(); go(j, k - 1, [...a, s], Math.max(m, W(s))); } }; if (u.length >= n) go(0, n, [], 0); return best; };
  function head(t, r, k) {
    const b = HB[r][k]; c.font = HF(100); const W = (s) => c.measureText(s).width, ch = (t.match(/[A-Za-z0-9'’&.]+|./gu) || []).reduce((o, x) => { if (o.length && (HEAD.test(x) || TAIL.test(o.at(-1)))) o[o.length - 1] += x; else o.push(x); return o; }, []); let q = null;
    for (const [u, gain] of [[words(t), 1.08], [ch, 1.8]]) for (let n = 1; n <= b.n; n++) { const s = split(u, n, W); if (!s) continue; const f = Math.min(b.max, b.len / s.m * 100, b.th / n / HL); if (!q || f > q.f * (q.f < 16 ? 1.08 : gain)) q = { f, l: s.l }; }
    const d = q.l.length * q.f * HL; return { ...b, ...q, d, y: b.v ? b.y : b.y + (b.th - d) / 2 }; }
  /* 長さは全角で数える（半角は0.5）。LIM までなら、どのレイアウトでも画像の作品名（14px）より小さくならない（34 まで確かめて、2文字分の余裕をとった） */
  const NAME = "cl_best_title", LIM = 32, wid = (t) => [...t].reduce((n, c) => n + (/[\x20-\u024f\uff61-\uff9f]/.test(c) ? 0.5 : 1), 0), fit = (t) => { let n = 0; return [...t].filter((c) => n <= LIM && (n += wid(c)) <= LIM).join(""); }, clean = (t) => fit((t || "").replace(/[\s\u3000]+/g, " ").trim()).trim();
  return { head, HF, HL, NAME, LIM, wid, fit, clean, get DROP() { return JP ? 0 : DROP; }, get LIFT() { return JP ? 0 : LIFT; }, midT, midN, wrap, num, TF, NF, RF, TRY, get JP() { return JP; }, set JP(v) { JP = TRY && v; try { localStorage.setItem(KEY, JP ? "1" : "0"); } catch (e) {} }, LH: 1.3 };
})();
