// 指定した年に日本で劇場公開された作品を TMDB から集め、data/year-<年>.json に書き出す（「今年のベスト10」の作品を流す画面用。モック）。
// 使い方：node scripts/fetch-year.mjs 2026
import { writeFile, mkdir } from "node:fs/promises";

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
// グラビアアイドルのイメージビデオは、TMDB に「日本で劇場公開」の作品として登録されていることがあり、成人向けの印も付いていないので、上の条件を通ってしまう。
// ジャンルがなく評価もほとんどない作品のうち、紹介文に「イメージ映像」「グラビア」などとあるもの、
// または、出演者が女性1人だけでスタッフの登録がない1時間以上のものは外す（trailadder と同じ判定）
const gravure = d => !(d.genres || []).length && (d.vote_count || 0) < 5 &&
  (/イメージ(映像|ビデオ|DVD)|グラビア|グラドル/.test(d.overview || "") ||
   ((d.credits?.cast || []).length === 1 && d.credits.cast[0].gender === 1 && !(d.credits.crew || []).length && (d.runtime || 0) >= 60));

// ベスト10で流すのは「映画館で公開された映画」だけにする。外す理由を返す（残すなら空文字）
const why = m => {
  const g = (m.genres || []).map(x => x.id), v = m.vote_count || 0, kw = (m.keywords?.keywords || []).map(k => k.name).join(","), co = (m.production_companies || []).map(c => c.name).join(",");
  const pop = m.popularity || 0, known = v >= 10;   // 評価が集まっている作品は、登録の抜けがあっても残す
  const jp = (m.release_dates?.results || []).find(r => r.iso_3166_1 === "JP")?.release_dates || [], th = jp.filter(r => r.type === 2 || r.type === 3);
  if (gravure(m)) return "イメージビデオ";
  if (/^舞台|舞台[\s「『]|ミュージカル\s?[「『]|THE STAGE|Rule the Stage|Action Stage|STAGE[『\s]|MUSICAL$|シネマ歌舞伎|歌舞伎|劇団「|宝塚/i.test(m.title) || /takarazuka|stage play|stage musical/i.test(kw + co) || th.some(r => /歌舞伎/.test(r.note || ""))) return "舞台";
  // 検索の候補（worker.js・fetch-titles.mjs）と同じ条件：テレビ映画と、評価の少ない「音楽」だけの作品（コンサートの収録など）
  // ただし劇場公開のドラマの映画版にも「テレビ映画」が付くことがあるので、注目されているものは残す
  if (g.includes(10770) && !known && pop < 2.5) return "テレビ映画";
  if (g.length === 1 && g[0] === 10402 && v < 50) return "コンサート";
  if (!known && /\b(LIVE|TOUR|CONCERT|FANMEETING)\b|ライブビューイング|LIVE VIEWING/i.test(m.title)) return "コンサート";
  if (m.runtime > 0 && m.runtime < 40 && !known) return "短編";
  if (th.length && th.every(r => /festival|映画祭/i.test(r.note || "")) && !known) return "映画祭だけ";
  // 同じ作品がローマ字や英語の題名で二重に登録されているもの
  if (m.original_language === "ja" && !known && /^[\x20-\x7e]+$/.test(m.title) && /[\u3040-\u30ff\u3400-\u9fff]/.test(m.original_title || "")) return "題名が日本語でない";
  // trailadder と同じ条件：YouTube に予告編がない。全国公開の邦画でも TMDB に予告編がないことがあるので、少しでも見られている作品は残す
  if (!known && pop < 1 && !(m.videos?.results || []).some(x => x.site === "YouTube" && x.key)) return "予告編なし";
  return "";
};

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

// 2. 作品ごとに日本の公開日を確かめる（一覧の日付は国によって違うことがあるため）。劇場公開（3）を優先し、なければ限定公開（2）
const list = [...found.values()];
const items = [], dropped = [];   // dropped：外した作品と理由
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < list.length) {
    const m = list[next++];
    try {
      const d = await get(`/movie/${m.id}?language=ja-JP&append_to_response=release_dates,credits,keywords,videos&include_video_language=ja,en,null`);
      const no = why(d);
      if (no) { dropped.push({ no, title: m.title, v: m.vote_count || 0, p: Math.round(m.popularity * 10) / 10 }); continue; }
      const jp = (d.release_dates?.results || []).find(r => r.iso_3166_1 === "JP")?.release_dates || [];
      const date = ((jp.find(d => d.type === 3) || jp.find(d => d.type === 2))?.release_date || "").slice(0, 10);
      if (date && date >= from && date <= to) {
        items.push({ id: m.id, title: m.title, date, poster: m.poster_path, back: m.backdrop_path, score: Math.log1p(m.vote_count || 0) + 1.5 * Math.log1p(m.popularity || 0) });
      }
    } catch (e) { console.warn(m.title, e.message); }
  }
}));
const out = items;
out.sort((a, b) => a.date.localeCompare(b.date) || b.score - a.score);
if (out.length < 30) throw new Error(`取得できた作品が少なすぎます（${out.length}本）`);
await mkdir("data", { recursive: true });
await writeFile(`data/year-${YEAR}.json`, "[\n" + out.map(({ score, ...m }) => JSON.stringify({ ...m, s: Math.round(score * 10) / 10 })).join(",\n") + "\n]\n");
const per = {};
for (const m of out) per[m.date.slice(0, 7)] = (per[m.date.slice(0, 7)] || 0) + 1;
for (const no of new Set(dropped.map(m => m.no))) { const a = dropped.filter(m => m.no === no); console.log(`外した作品［${no}］${a.length}本：` + a.map(m => `${m.title}(${m.p})`).join("／")); }
console.log(`${YEAR}年：${out.length}本`, per);
