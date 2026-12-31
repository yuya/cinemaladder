/* 共有の文言（/2026best と /best で共用）：はじめに「#2026年映画ベスト10」、続けて順位と作品のハッシュタグを1行ずつ並べ、最後にリンクを置く。
   タグは data/insta-tags.json の公式タグを使い、ない作品は作品名から記号と空白を除いて作る（js/app.js の Instagram と同じ決まり）。
   共有ボタンを押してから読みに行くと、iPhone では共有の画面が開かなくなるので、先に読んでおく */
const TAGS = {};
fetch("/data/insta-tags.json").then((r) => (r.ok ? r.json() : {})).then((j) => { for (const [id, v] of Object.entries(j.tags || {})) TAGS[id] = v.tag; }).catch(() => {});
const tagOf = (m) => {
  const t = TAGS[m.id] || (m.title || "").normalize("NFC").replace(/[^\p{L}\p{N}_]/gu, "");
  return !t ? m.title || "" : "#" + (/^[\p{N}_]+$/u.test(t) ? "映画" + t : t); // 数字だけのタグは使えないので「映画」を付ける
};
/* title：書き換えたタイトル。あれば、それをはじめのハッシュタグにする */
const shareText = (list, url, year = 2026, title = "") => [title ? tagOf({ title }) : `#${year}年映画ベスト10`, ...list.slice(0, 10).map((m, i) => `${"①②③④⑤⑥⑦⑧⑨⑩"[i]} ${tagOf(m)}`), url].join("\n");
