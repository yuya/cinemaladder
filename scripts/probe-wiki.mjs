// 調査用（一時的）：Wikipedia（日本語版）と Wikidata で、2026年の公開作品をどこまで確かめられるか
import { readFile } from "node:fs/promises";
const UA = { "User-Agent": "cinemaladder-research/1.0 (https://cinemaladder.com)" };
const slp = t => new Promise(r => setTimeout(r, t));
const wp = async q => { await slp(300); const r = await fetch("https://ja.wikipedia.org/w/api.php?format=json&formatversion=2&" + new URLSearchParams(q), { headers: UA }); if (!r.ok) throw new Error("wp " + r.status); return r.json(); };
for (const s of ["2026年の映画", "2026年の日本公開映画", "2026年 日本公開 映画 一覧", "2025年の日本公開映画", "日本公開映画 一覧 2025年"]) {
  const j = await wp({ action: "query", list: "search", srsearch: s, srlimit: 8 }); console.log("検索", s, "→", j.query.search.map(x => `${x.title}(${x.size})`).join(" / "));
}
for (const p of ["2026年の映画", "2025年の映画", "日本公開映画の一覧"]) { const j = await wp({ action: "query", titles: p, prop: "info", redirects: 1 }); console.log("ページ", p, JSON.stringify(j.query.pages[0])); }
for (const c of ["2026年の映画", "2025年の映画"]) { let n = 0, cont = {}, ex = []; do { const j = await wp({ action: "query", list: "categorymembers", cmtitle: "Category:" + c, cmlimit: 500, cmtype: "page", ...cont }); n += j.query.categorymembers.length; ex.push(...j.query.categorymembers.map(x => x.title)); cont = j.continue; } while (cont); console.log("カテゴリ", c, n, ex.slice(0, 15).join(" / ")); }
// 549本それぞれに Wikidata の番号があるか、日本語版の記事があるか
const all = JSON.parse(await readFile("data/year-2026.json", "utf8")), H = { headers: { Authorization: "Bearer " + process.env.TMDB_TOKEN } }, wd = new Map();
for (let i = 0; i < all.length; i += 10) await Promise.all(all.slice(i, i + 10).map(async m => { const j = await fetch(`https://api.themoviedb.org/3/movie/${m.id}/external_ids`, H).then(r => r.json()).catch(() => ({})); if (j.wikidata_id) wd.set(m.id, j.wikidata_id); }));
const by = new Map(); // TMDB 番号 → Wikidata（P4947）
const sparql = async q => { await slp(1500); const r = await fetch("https://query.wikidata.org/sparql?format=json", { method: "POST", headers: { ...UA, "content-type": "application/x-www-form-urlencoded", accept: "application/sparql-results+json" }, body: new URLSearchParams({ query: q }) }); if (!r.ok) { console.log("sparql", r.status); return []; } return (await r.json()).results.bindings; };
for (let i = 0; i < all.length; i += 150) for (const b of await sparql(`SELECT ?t ?i ?a WHERE { VALUES ?t { ${all.slice(i, i + 150).map(m => `"${m.id}"`).join(" ")} } ?i wdt:P4947 ?t. OPTIONAL { ?a schema:about ?i; schema:isPartOf <https://ja.wikipedia.org/> } }`)) by.set(+b.t.value, { i: b.i.value.split("/").pop(), ja: !!b.a || by.get(+b.t.value)?.ja });
// 記事が題名で見つかるか
const art = new Set(); for (let i = 0; i < all.length; i += 50) { const j = await wp({ action: "query", titles: all.slice(i, i + 50).map(m => m.title.replace(/[|#<>\[\]{}]/g, "")).join("|"), redirects: 1 }); const ok = new Set(j.query.pages.filter(p => !p.missing && !p.invalid).map(p => p.title)); const map = Object.fromEntries([...(j.query.normalized || []), ...(j.query.redirects || [])].map(x => [x.from, x.to])); for (const m of all.slice(i, i + 50)) { let t = m.title; for (let k = 0; k < 3 && map[t]; k++) t = map[t]; if (ok.has(t)) art.add(m.id); } }
const hit = all.filter(m => by.get(m.id)?.ja || art.has(m.id)), miss = all.filter(m => !hit.includes(m));
console.log("全", all.length, "Wikidataあり", all.filter(m => by.has(m.id) || wd.has(m.id)).length, "日本語版に記事", hit.length);
console.log("記事なし・話題度の高い順", miss.sort((a, b) => b.s - a.s).slice(0, 120).map(m => `${m.title}(${m.s})`).join(" / "));
console.log("記事あり・話題度の低い順", hit.sort((a, b) => a.s - b.s).slice(0, 60).map(m => `${m.title}(${m.s})`).join(" / "));
