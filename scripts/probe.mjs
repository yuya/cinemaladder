// 調査用（一時的）：見つからなかった作品を、いろいろな題名で探す
import { readFile } from "node:fs/promises";
const H = { headers: { Authorization: "Bearer " + process.env.TMDB_TOKEN } }, UA = { headers: { "User-Agent": "cinemaladder/1.0 (https://cinemaladder.com)" } };
const get = async p => { for (let i = 0; i < 4; i++) { const r = await fetch("https://api.themoviedb.org/3" + p, H); if (r.ok) return r.json(); await new Promise(s => setTimeout(s, 1500)); } return {}; };
const norm = t => (t || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]|ー/gu, "");
const L = JSON.parse(await readFile("scripts/probe.json", "utf8"));
const wd = {}; // 記事 → Wikidata → TMDB
for (let i = 0; i < L.length; i += 50) { const j = await (await fetch("https://ja.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", titles: L.slice(i, i + 50).map(x => x.link).filter(Boolean).join("|"), prop: "pageprops", ppprop: "wikibase_item", redirects: "1", format: "json", formatversion: "2" }), UA)).json(); for (const p of j.query.pages) if (p.pageprops) wd[p.title] = p.pageprops.wikibase_item; }
for (const x of L) {
  if (wd[x.link]) { const e = await (await fetch(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${wd[x.link]}&property=P4947&format=json`, UA)).json(); const v = e.claims?.P4947?.[0]?.mainsnak?.datavalue?.value; if (v) x.wd = +v; }
  const t = x.t.replace(/[‒–—―-]+\s*|[~～〜≪≫＜＞『』「」]/g, " ").replace(/\s+/g, " ").trim(), qs = new Set([x.t, t, t.replace(/^(映画|劇場版)\s*/, "")]);
  for (const p of x.t.split(/[\/／~～〜≪≫『』「」:：]|\s+/)) if (norm(p).length >= 3) qs.add(p.trim());
  const c = new Map();
  for (const q of qs) for (const lang of ["ja-JP", "en-US"]) for (const m of ((await get(`/search/movie?language=${lang}&include_adult=false&query=${encodeURIComponent(q)}`)).results || []).slice(0, q === x.t || q === t ? 8 : 5)) if (!c.has(m.id)) c.set(m.id, m);
  const n = norm(x.t), out = [];
  for (const id of [...(x.wd ? [x.wd] : []), ...[...c.keys()].slice(0, 25)]) {
    const d = await get(`/movie/${id}?language=ja-JP&append_to_response=alternative_titles,release_dates,translations`); if (!d.id) continue;
    const alts = [d.title, d.original_title, ...(d.alternative_titles?.titles || []).filter(a => a.iso_3166_1 === "JP").map(a => a.title), ...(d.translations?.translations || []).filter(a => a.iso_639_1 === "ja").map(a => a.data.title)].filter(Boolean);
    const jp = (d.release_dates?.results || []).find(r => r.iso_3166_1 === "JP")?.release_dates.map(r => r.type + ":" + r.release_date.slice(0, 10)) || [];
    const eq = alts.some(a => norm(a) === n), part = alts.some(a => { const b = norm(a); return b.length >= 3 && (b.includes(n) || n.includes(b)); }), near = jp.some(s => Math.abs(new Date(s.slice(2)) - new Date(x.date)) < 15 * 864e5);
    const s = (id === x.wd ? 8 : 0) + (eq ? 6 : part ? 2 : 0) + (near ? 4 : 0);
    if (s >= 2) out.push([s, id, d.title, d.original_title, (d.release_date || "").slice(0, 4), d.poster_path ? "P" : "-", jp.join(","), d.production_countries?.map(k => k.iso_3166_1).join()]);
  }
  out.sort((a, b) => b[0] - a[0]); console.log("PRB" + JSON.stringify([x.t, x.date, x.c, x.wd || 0, out.slice(0, 4)]));
}
