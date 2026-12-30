// 調査用（一時的）
import { readFile } from "node:fs/promises";
const H = { headers: { Authorization: "Bearer " + process.env.TMDB_TOKEN } };
const get = async p => { for (let i = 0; i < 4; i++) { const r = await fetch("https://api.themoviedb.org/3" + p, H); if (r.ok) return r.json(); await new Promise(s => setTimeout(s, 1500)); } return {}; };
const g = m => [m.id, m.title, m.original_title, (m.release_date || "").slice(0, 4), m.original_language, m.poster_path ? "P" : "-", m.popularity.toFixed(1)].join(" ; ");
for (const l of (await readFile("scripts/probe.txt", "utf8")).trim().split("\n")) {
  const [t, q, y] = l.split("|"), r = (await get("/search/movie?language=ja-JP&include_adult=false&query=" + encodeURIComponent(q))).results || [];
  const c = r.filter(m => { const d = +(m.release_date || "").slice(0, 4); return Math.abs(d - +y) <= 2 && (y !== "2026" || m.original_language === "ja" || !d); });
  console.log("PRB" + t + " <" + q + "> " + (c.slice(0, 4).map(g).join(" || ") || "なし"));
}
for (const id of [1094403, 1189735, 18910, 1515899, 1153111, 1667198, 40406, 1481600, 1423984, 1849720, 1167307, 1805742, 1263904, 1618403, 969050, 1109086, 1398359, 1043905, 858485, 1193128, 1245728, 1222479, 1508564, 1663937, 1064028, 1408170, 1659696, 1659702, 1827927, 1885599, 1796523, 1887085, 1887119]) { const m = await get(`/movie/${id}?language=ja-JP`); console.log("PRB#" + g(m)); }
