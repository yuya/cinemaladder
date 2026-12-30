// サジェスト用の作品名一覧を TMDB から作り、data/titles.json に書き出す。
// 訪問者がトークンなしで候補を出せるように、GitHub Actions から毎日実行する。
// 人気順・評価数順に、邦画と全体からそれぞれ集めて重複を除く。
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

const base = "language=ja-JP&include_adult=false&include_video=false";
const lists = [
  // [パス, ページ数] 上にあるものほど候補で優先される
  ["/movie/now_playing?language=ja-JP&region=JP", 3],
  ["/movie/upcoming?language=ja-JP&region=JP", 3],
  [`/discover/movie?${base}&with_original_language=ja&sort_by=popularity.desc`, 50],
  [`/discover/movie?${base}&sort_by=popularity.desc&vote_count.gte=50`, 50],
  [`/discover/movie?${base}&with_original_language=ja&sort_by=vote_count.desc`, 30],
  [`/discover/movie?${base}&sort_by=vote_count.desc`, 50],
];
const jobs = lists.flatMap(([p, n], li) => Array.from({ length: n }, (_, i) => ({ li, page: i + 1, url: `${p}&page=${i + 1}` })));

// 同時に8件ずつ取得
const results = new Array(jobs.length);
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < jobs.length) {
    const k = next++;
    try { results[k] = (await get(jobs[k].url)).results || []; }
    catch (e) { console.warn(e.message); results[k] = []; }
  }
}));

const map = new Map(), bare = [];
for (const list of results) for (const m of list) {
  if (map.has(m.id) || !readable(m.title) || untranslated(m)) continue;
  // ジャンルが1つも付いておらず評価もほとんどない作品（グラビアなどの映像商品が多い）は、映画の候補に出さない。
  // ただし公開前後の新作は、まだジャンルや評価が付いていないことがあるので残す（半年前より後の公開日）
  const recent = (m.release_date || "") >= new Date(Date.now() - 183 * 864e5).toISOString().slice(0, 10);
  if (!(m.genre_ids || []).length && (m.vote_count || 0) < 5 && !recent) continue;
  // ジャンルに「テレビ映画」（10770）が付いた作品（テレビのドキュメンタリー番組など）と、
  // ジャンルが「音楽」（10402）だけで評価が50件未満の作品（コンサートの映像商品など）も外す。
  // 作品名を完全に打ったときは、中継（worker）の検索から出る
  const g = m.genre_ids || [];
  if (g.includes(10770) || (g.length === 1 && g[0] === 10402 && (m.vote_count || 0) < 50)) continue;
  // 原題（タイトルと同じなら空）、評価数、人気度。後ろの2つは候補を「有名な順」に並べるために使う
  const orig = m.original_title && m.original_title !== m.title && readable(m.original_title) ? m.original_title : "";
  // 公開日は年月日まで入れる（公開まもない作品を候補の上に寄せるため。画面には年だけ出す）
  const row = [m.id, m.title, m.release_date || "", m.poster_path || "", orig, m.vote_count || 0, Math.round((m.popularity || 0) * 10) / 10];
  map.set(m.id, row);
  if (!g.length && (m.vote_count || 0) < 5) bare.push(m.id);
}
// ジャンルも評価もない新作は、詳しい登録内容を見てイメージビデオを外す
for (const id of bare) {
  if (!map.has(id)) continue;
  const info = await get(`/movie/${id}?language=ja-JP&append_to_response=credits`).catch(() => null);
  if (info && gravure(info)) { console.log("外した作品：" + map.get(id)[1]); map.delete(id); }
}
const items = [...map.values()];
if (items.length < 500) throw new Error(`取得できた作品が少なすぎるため更新を中止しました（${items.length}件）`);

await mkdir("data", { recursive: true });
// 1行1作品にして、差分を見やすくする
const body = "{\"updated\":" + JSON.stringify(new Date().toISOString()) +
  ",\"fields\":[\"id\",\"title\",\"date\",\"poster\",\"original\",\"votes\",\"pop\"],\"items\":[\n" + items.map(r => JSON.stringify(r)).join(",\n") + "\n]}\n";
await writeFile("data/titles.json", body);
console.log(`${items.length} 作品 / ${(Buffer.byteLength(body) / 1024).toFixed(0)} KB`);
