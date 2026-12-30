const UA = { "User-Agent": "cinemaladder-research/1.0 (https://cinemaladder.com)" };
const j = await fetch("https://ja.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "parse", page: "2026年の日本公開映画", prop: "wikitext|sections|revid", format: "json", formatversion: 2, redirects: 1 }), { headers: UA }).then(r => r.json());
console.log("SEC", JSON.stringify(j.parse.sections.map(s => s.line)), j.parse.revid);
const b = Buffer.from(j.parse.wikitext).toString("base64"); for (let i = 0; i < b.length; i += 4000) console.log("B64" + b.slice(i, i + 4000));
