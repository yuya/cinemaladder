/* 共有の文言（/2026best と /best で共用）：はじめに「#2026年映画ベスト10」、続けて順位と作品を1行ずつ並べ、最後にリンクを置く。
   タグは data/insta-tags.json の公式タグを使い、ない作品は作品名から記号と空白を除いて作る（js/app.js の Instagram と同じ決まり）。
   共有ボタンを押してから読みに行くと、iPhone では共有の画面が開かなくなるので、先に読んでおく */
const TAGS = {};
fetch("/data/insta-tags.json").then((r) => (r.ok ? r.json() : {})).then((j) => { for (const [id, v] of Object.entries(j.tags || {})) TAGS[id] = v.tag; }).catch(() => {});
const tagOf = (m) => {
  const t = TAGS[m.id] || (m.title || "").normalize("NFC").replace(/[^\p{L}\p{N}_]/gu, "");
  return !t ? m.title || "" : "#" + (/^[\p{N}_]+$/u.test(t) ? "映画" + t : t); // 数字だけのタグは使えないので「映画」を付ける
};
/* ハッシュタグは、企画（1個）＋上位3本の、最大4個まで（多いと自動投稿のように見えるため）。4位から下と、同じタグになる2本目は、タグの文字から # だけを外す（正式な題名にすると長くなり、X の文字数を超えやすい）。
   title：書き換えたタイトル。あれば、それをはじめのハッシュタグにする */
const shareText = (list, url, year = 2026, title = "") => {
  const first = title ? tagOf({ title }) : `#${year}年映画ベスト10`, used = new Set([first]);
  const name = (m, i) => { const t = tagOf(m); if (i < 3 && !used.has(t)) { used.add(t); return t; } return tagOf(m).replace(/[#＃]/g, ""); };
  return [first, ...list.slice(0, 10).map((m, i) => (["🥇", "🥈", "🥉"][i] || "④⑤⑥⑦⑧⑨⑩"[i - 3] + " ") + name(m, i)), url].join("\n");
};
