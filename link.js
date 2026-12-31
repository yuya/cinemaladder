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
  const url = (ids, table, year) => { const t = enc(ids, table || [], +year); return `${location.origin}/best?` + (t ? "t=" + t : `y=${year}&f=${ids.join("-")}`); };
  return { enc, dec, url };
})();
