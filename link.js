/* 共有リンクの短い文字列（/best?t=…。/2026best と /best で共用）。
   頭の1文字が年（2020年を0として62種類の文字で表す。2026年は「6」、2036年は「G」。2081年まで）、
   残りは作品の通し番号（data/year-年-no.json での位置。1本10ビット）を順位の順に並べて詰めたもの。
   通し番号は年ごとに別の表で、一度決めたら変えない（新しい作品は後ろに足すだけ）。変えると、前に送ったリンクが別の作品になる。
   表にない作品が入っているときと、1024本目からは、短くせずに ?y=年&f=番号-番号… の長い形にする */
const Link = (() => {
  const A = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", B = 10n, MAX = 10;
  const enc = (ids, table, year) => {
    const ix = ids.map((id) => table.indexOf(id)), y = A[year - 2020];
    if (!y || !ix.length || ix.length > MAX || ix.some((i) => i < 0 || i > 1023)) return "";
    let n = 1n, s = ""; // 頭に1を置いておくと、本数も0番の作品もそのまま戻せる
    for (const i of ix) n = (n << B) | BigInt(i);
    for (; n; n /= 62n) s = A[Number(n % 62n)] + s;
    return y + s;
  };
  const dec = (t) => {
    if (!/^[0-9A-Za-z]{2,19}$/.test(t || "")) return null;
    let n = 0n; const ix = [];
    for (const c of t.slice(1)) n = n * 62n + BigInt(A.indexOf(c));
    for (; n > 1n; n >>= B) ix.unshift(Number(n & 1023n));
    return n === 1n && ix.length && ix.length <= MAX ? { year: 2020 + A.indexOf(t[0]), ix } : null;
  };
  /* 書き換えたタイトル（&n=…）。サーバーには保存せず、文字そのものを短い記号にして詰める。
     0＋7ビット：ひらがな・数字・よく使う記号　10＋7ビット：カタカナ・英字　110＋12ビット：常用の漢字（EUC-JP の16〜47区）　111＋21ビット：そのほか。
     この並び（K0・K1）と区切り方は変えない（変えると、前に送ったリンクのタイトルが別の文字になる） */
  const rg = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i)).join(""), K0 = [...rg(0x3041, 0x3096) + "0123456789 ー、。・！？!?「」『』（）()&-〜～：／/%★♪…#"].slice(0, 128), K1 = [...rg(0x30a1, 0x30fa) + "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijkl"].slice(0, 128);
  let KJ; const kanji = () => { if (KJ) return KJ; const b = new Uint8Array(32 * 94 * 2); for (let i = 0; i < 32 * 94; i++) { b[i * 2] = 0xb0 + (i / 94 | 0); b[i * 2 + 1] = 0xa1 + i % 94; } const d = new TextDecoder("euc-jp"); return KJ = Array.from({ length: 32 * 94 }, (_, i) => d.decode(b.subarray(i * 2, i * 2 + 2))); };
  const encN = (t) => { let n = 1n, s = ""; const put = (v, b) => { n = (n << BigInt(b)) | BigInt(v); }; for (const c of t) { let i = K0.indexOf(c); if (i >= 0) { put(i, 8); continue; } if ((i = K1.indexOf(c)) >= 0) { put(256 + i, 9); continue; } if ((i = kanji().indexOf(c)) >= 0) put((6 << 12) + i, 15); else put(7 * 2 ** 21 + c.codePointAt(0), 24); } for (; n; n /= 62n) s = A[Number(n % 62n)] + s; return s; };
  const decN = (s) => { if (!/^[0-9A-Za-z]{2,200}$/.test(s || "")) return ""; let n = 0n, o = "", p = 1; for (const c of s) n = n * 62n + BigInt(A.indexOf(c)); const b = n.toString(2), g = (k) => { const v = b.slice(p, p + k); p += k; return v.length === k ? parseInt(v, 2) : -1; };
    while (p < b.length) { const c = g(1) === 0 ? K0[g(7)] : g(1) === 0 ? K1[g(7)] : g(1) === 0 ? kanji()[g(12)] : ((v) => (v >= 32 && v < 0x110000 && !(v >= 0xd800 && v < 0xe000) ? String.fromCodePoint(v) : ""))(g(21)); if (!c || c === "\ufffd") return ""; o += c; } return o; };
  const url = (ids, table, year, title) => { const t = enc(ids, table || [], +year); return `${location.origin}/best?` + (t ? "t=" + t : `y=${year}&f=${ids.join("-")}`) + (title ? "&n=" + encN(title) : ""); };
  return { enc, dec, url, encN, decN };
})();
