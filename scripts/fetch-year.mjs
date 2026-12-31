// 指定した年に日本で商業公開された映画を集め（Wikipedia の一覧と TMDB を突き合わせる）、data/year-<年>.json に書き出す（「今年のベスト10」の作品を流す画面用）。
// 使い方：node scripts/fetch-year.mjs 2026
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { lewdTitle, lewdInfo, INFO } from "../worker/clean.mjs";

const TOKEN = process.env.TMDB_TOKEN;
if (!TOKEN) { console.error("TMDB_TOKEN が設定されていません"); process.exit(1); }

const get = async (path, tries = 3) => {
  for (let i = 0; ; i++) {
    const r = await fetch("https://api.themoviedb.org/3" + path, {
      headers: { Authorization: "Bearer " + TOKEN, accept: "application/json" },
    });
    if (r.ok) return r.json();
    if (i + 1 >= tries || (r.status !== 429 && r.status < 500)) throw new Error(`${path} → HTTP ${r.status}`);
    await new Promise(res => setTimeout(res, 1000 * (i + 1)));
  }
};
// 日本語タイトルが未登録だと原題（タミル語など）が返るので、日本語・英数字以外を含むタイトルは除外（─ ★ ♪ → などの記号は日本語の題名にも使われるので許す）
const readable = t => !!t && !/[^\u0000-\u024F\u2000-\u206F\u2100-\u27BF\u2E80-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(t);
// 日本語の題名が TMDB にまだない作品は、日本語の欄に原題がそのまま入る。中国語の原題は漢字だけなので readable を通ってしまう。
// 「原語が日本語でない・題名が原題と同じ・かなを含まない」うえで、日本語でふつう使わない漢字（JIS 第1水準にない字）を含むものは、
// 日本語の題名がないとみなす（例：台湾映画「那張照片裡的我們」の「們」）。「風林火山」のように日本でも原題のまま公開される作品は残る
const JIS1 = (() => {
  const d = new TextDecoder("shift_jis"), s = new Set();
  for (let a = 0x88; a <= 0x98; a++) for (let b = 0x40; b <= 0xfc; b++) {
    if (b === 0x7f || ((a << 8) | b) < 0x889f || ((a << 8) | b) > 0x9872) continue;
    const c = d.decode(new Uint8Array([a, b]));
    if (c.length === 1 && c !== "\ufffd") s.add(c);
  }
  return s;
})();
const untranslated = m => !!m && m.original_language !== "ja" && m.title === m.original_title && !/[\u3040-\u30FF]/.test(m.title || "") &&
  [...(m.title || "")].some(c => /\p{Script=Han}/u.test(c) && !JIS1.has(c));

const YEAR = /^\d{4}$/.test(process.argv[2] || "") ? process.argv[2] : String(new Date(Date.now() + 9 * 3600e3).getUTCFullYear());
const from = `${YEAR}-01-01`, to = [`${YEAR}-12-31`, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)].sort()[0];

// 1. 日本で劇場公開（限定公開を含む）される作品を集める。公開日順（data/releases.json）と同じ条件。
// 1年分を一度に頼むと件数の上限（500ページ）や順位の入れ替わりで漏れやすいので、1か月ずつ最後のページまで取る
const results = [];
for (let mo = 1; mo <= 12; mo++) {
  const p = `${YEAR}-${String(mo).padStart(2, "0")}`, last = new Date(Date.UTC(+YEAR, mo, 0)).getUTCDate();
  if (`${p}-01` > to) break;
  const base = `/discover/movie?language=ja-JP&region=JP&with_release_type=2|3&release_date.gte=${p}-01&release_date.lte=${p}-${last}&sort_by=popularity.desc&include_adult=false`;
  const first = await get(base + "&page=1");
  results.push(...first.results);
  for (let i = 2; i <= Math.min(first.total_pages || 1, 500); i++) results.push(...(await get(base + "&page=" + i)).results);
}
const found = new Map();
for (const m of results) {
  if (found.has(m.id) || !readable(m.title) || untranslated(m) || /^untitled$/i.test(m.title.trim())) continue;   // 題名未定の仮登録は外す
  // ジャンルもポスターもない作品（グラビアなどの映像商品が多い）は外す
  if (!(m.genre_ids || []).length && !m.poster_path) continue;
  found.set(m.id, m);
}

// 2. Wikipedia 日本語版の「○年の日本公開映画」（商業公開された映画の一覧。CC BY-SA 4.0）と突き合わせ、載っている作品だけを残す。
//    TMDB には、舞台・コンサート・イメージビデオ・映画祭だけの短編なども「劇場公開」で登録されているため。使うのは題名と公開日だけ
const PAGE = `${YEAR}年の日本公開映画`;
const wj = await (await fetch("https://ja.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "parse", page: PAGE, prop: "wikitext", format: "json", formatversion: "2", redirects: "1" }), { headers: { "User-Agent": "cinemaladder/1.0 (https://cinemaladder.com)" } })).json();
const wt = (wj.parse?.wikitext || "").split("== 脚注 ==")[0].replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "");
const wiki = [];
let wm = 0, wd = 0;
for (const l of wt.split("\n")) {
  let x;
  if ((x = l.match(/^=== *(\d+)月/))) wm = +x[1];
  else if ((x = l.match(/^\* *(\d+)日/))) wd = +x[1];
  else if (wm && wd && (x = l.match(/^\*\*+ *(.+)/))) {
    const t = x[1].replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").split(/[(（]\s*\{\{/)[0].replace(/\{\{.*?\}\}|'{2,}|<[^>]+>/g, "").trim();
    if (t) wiki.push({ t, date: `${YEAR}-${String(wm).padStart(2, "0")}-${String(wd).padStart(2, "0")}` });
  }
}
const due = wiki.filter(w => w.date <= to);
if (due.length < 100) throw new Error(`Wikipedia の一覧を読めませんでした（${due.length}本）`);

const SMALL = { ァ: "ア", ィ: "イ", ゥ: "ウ", ェ: "エ", ォ: "オ", ッ: "ツ", ャ: "ヤ", ュ: "ユ", ョ: "ヨ", ヮ: "ワ" };
const norm = t => (t || "").normalize("NFKC").toLowerCase().replace(/[ァィゥェォッャュョヮ]/g, c => SMALL[c]).replace(/[^\p{L}\p{N}]|ー/gu, "");
const digits = t => (t.match(/\d+/g) || []).join();
const dice = (a, b) => { const g = s => Array.from({ length: s.length - 1 }, (_, i) => s.slice(i, i + 2)), A = g(a), B = g(b); let n = 0; for (const x of A) { const k = B.indexOf(x); if (k >= 0) { n++; B.splice(k, 1); } } return 2 * n / (a.length + b.length - 2 || 1); };
const gap = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
// 題名が同じ → 片方がもう片方を含む → よく似ている、の順に当てる。後の2つは公開日が10日以内のものだけ
const pool = [...found.values()].map(m => ({ m, n: norm(m.title) })), used = new Set();
const tests = [(w, c) => w.n === c.n,
  (w, c) => gap(w.date, c.m.release_date || "2000") <= 10 && Math.min(w.n.length, c.n.length) >= 3 && (w.n.includes(c.n) || c.n.includes(w.n)),
  (w, c) => gap(w.date, c.m.release_date || "2000") <= 10 && digits(w.n) === digits(c.n) && dice(w.n, c.n) >= .7];
for (const w of due) w.n = norm(w.t);
// 外国映画は TMDB に日本語の題名がないことが多い。原題を調べて確かめた番号の表を先に使う（題名は Wikipedia のものを出す）。
// 同じ題名の別の作品に当たってしまうものもここで正す（null は TMDB に見つからない作品）
const IDS = JSON.parse(await readFile("scripts/year-ids.json", "utf8"));
// Wikipedia の一覧に載っていないが、日本の劇場で公開された作品（配信前の限定公開など）を足す表。あとから Wikipedia に載ったら二重にしない
for (const { id, title, date } of JSON.parse(await readFile("scripts/year-more.json", "utf8"))) {
  if (!date.startsWith(YEAR) || date > to) continue;
  const n = norm(title), w = due.find(w => w.n === n);
  IDS[w ? w.t : title] = id;
  if (!w) due.push({ t: title, date, n });
}
for (const w of due.filter(w => IDS[w.t])) {
  const m = await get(`/movie/${IDS[w.t]}?language=ja-JP&append_to_response=credits`).catch(() => null);
  console.log(`表から：${w.t} → ${m?.original_title} / ${(m?.credits?.crew || []).filter(c => c.job === "Director").map(c => c.name).join("・")} / ${m?.release_date} ${used.has(m?.id) ? "（重複）" : ""}`);
  if (m && !used.has(m.id)) { w.m = m; w.ja = true; used.add(m.id); }
}
for (const ok of tests) for (const w of due) {
  if (w.m || w.t in IDS) continue;
  const c = pool.filter(c => !used.has(c.m.id) && ok(w, c)).sort((a, b) => gap(w.date, a.m.release_date || "2000") - gap(w.date, b.m.release_date || "2000"))[0];
  if (c) { w.m = c.m; used.add(c.m.id); }
}
// 3. TMDB に日本の公開日がない作品は、題名で探して補う。成人映画は補わない
const PINK = /どすけべ|人妻|淫|快楽|裸婦|痴情|愛欲|しゃぶ|ヌード(?!ル)|無防備/;
const added = [], lost = [];
for (const w of due.filter(w => !w.m && !(w.t in IDS) && !PINK.test(w.t))) {
  const r = (await get("/search/movie?language=ja-JP&region=JP&include_adult=false&query=" + encodeURIComponent(w.t.replace(/[~～〜≪≫＜＞]/g, " "))).catch(() => ({}))).results || [];
  const c = r.filter(m => !used.has(m.id) && m.poster_path && readable(m.title) && (norm(m.title) === w.n || norm(m.original_title) === w.n) && !(m.release_date > to));
  // 同じ題名がいくつもあるときは、ここ3年の作品を優先する（古い同名作との取り違えを防ぐ）
  const near = c.filter(m => +(m.release_date || "").slice(0, 4) >= +YEAR - 3), hit = near.sort((a, b) => b.popularity - a.popularity)[0] || (c.length === 1 ? c[0] : null);
  if (hit) { w.m = hit; used.add(hit.id); added.push(`${hit.title}(${(hit.release_date || "").slice(0, 4)})`); } else lost.push(w.t);
}
// 4. 旧作の再上映（日本で2年以上前に劇場公開されたもの）は外す。日本で初めて公開される古い作品は残す
const again = [], WD = due.filter(w => w.m && w.m.poster_path && !PINK.test(w.t));
let wi = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (wi < WD.length) {
    const w = WD[wi++], d = await get(`/movie/${w.m.id}?language=ja-JP&append_to_response=${INFO}`).catch(() => null);
    if (d && (lewdTitle(d) || lewdInfo(d))) { w.old = true; console.log("外した作品：" + w.t); continue; }
    const jp = (d?.release_dates?.results || []).find(r => r.iso_3166_1 === "JP")?.release_dates || [];
    if (jp.some(r => (r.type === 2 || r.type === 3) && !/festival|映画祭/i.test(r.note || "") && +r.release_date.slice(0, 4) <= +YEAR - 2)) { w.old = true; again.push(w.t); }
  }
}));
console.log("旧作の再上映：" + again.join("／"));
const JP = /[\u3040-\u30ff\u3400-\u9fff]/;
const out = WD.filter(w => !w.old).map(({ m, date, t, ja }) => ({ id: m.id, title: ja || (!JP.test(m.title) && JP.test(t)) ? t : m.title, date, poster: m.poster_path, back: m.backdrop_path, score: Math.log1p(m.vote_count || 0) + 1.5 * Math.log1p(m.popularity || 0) }));
console.log(`Wikipedia ${due.length}本 → 一致 ${out.length}本`);
console.log(`補った作品 ${added.length}本：` + added.join("／"));
console.log(`TMDB で見つからない作品 ${lost.length}本：` + lost.join("／"));
console.log("Wikipedia にないので外した作品：" + pool.filter(c => !used.has(c.m.id)).sort((a, b) => b.m.popularity - a.m.popularity).slice(0, 60).map(c => c.m.title).join("／"));
{ const rest = pool.filter(c => !used.has(c.m.id)), rows = []; let k = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (k < rest.length) { const { m } = rest[k++], d = await get(`/movie/${m.id}?language=ja-JP&append_to_response=${INFO}`).catch(() => null);
    const jp = (d?.release_dates?.results || []).find(r => r.iso_3166_1 === "JP")?.release_dates || [], th = jp.filter(r => r.type === 2 || r.type === 3).map(r => ({ d: r.release_date.slice(0, 10), t: r.type, n: r.note || "" })).sort((a, b) => a.d.localeCompare(b.d));
    rows.push({ id: m.id, title: m.title, orig: m.original_title, lang: m.original_language, first: d?.release_date || "", jp: th, pop: m.popularity, votes: m.vote_count, genres: (d?.genres || []).map(g => g.name), run: d?.runtime || 0, poster: !!m.poster_path, lewd: !!(d && (lewdTitle(d) || lewdInfo(d))), ok: !!d }); } }));
  for (const r of rows) console.log("ROW " + JSON.stringify(r)); console.log("ROWS " + rows.length + " " + rest.length); }
if (0) {
out.sort((a, b) => a.date.localeCompare(b.date) || b.score - a.score);
if (out.length < 30) throw new Error(`取得できた作品が少なすぎます（${out.length}本）`);
await mkdir("data", { recursive: true });
await writeFile(`data/year-${YEAR}.json`, "[\n" + out.map(({ score, ...m }) => JSON.stringify({ ...m, s: Math.round(score * 10) / 10 })).join(",\n") + "\n]\n");
// 共有リンク用の通し番号の表（link.js）。前からある番号は絶対に動かさず、新しい作品だけを後ろに足す。一覧から外れた作品も残す
const NO = `data/year-${YEAR}-no.json`, no = JSON.parse(await readFile(NO, "utf8").catch(() => "[]")), had = new Set(no);
await writeFile(NO, JSON.stringify([...no, ...out.map(m => m.id).filter(id => !had.has(id))]) + "\n");
const per = {};
for (const m of out) per[m.date.slice(0, 7)] = (per[m.date.slice(0, 7)] || 0) + 1;
console.log(`${YEAR}年：${out.length}本`, per);
}
