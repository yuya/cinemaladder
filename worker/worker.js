// Cinemaladder 用 TMDB 中継（Cloudflare Workers）
// 目的: TMDB のトークンをブラウザやアプリに置かず、サーバー側だけに持たせる。
// 使い方:
//   1. サイトと同じ Worker（cinemaladder）の /api/… として動く（worker/index.js が /api を外して渡す）。公開は Workers Builds
//   2. TMDB_TOKEN（API Read Access Token）・DEEPL_API_KEY は Cloudflare の Secret（.github/workflows/secrets.yml で入れられる）
//   3. 画面からは同じサイトの /api/… を呼ぶので、ふつうは CORS は要らない。手元（http://localhost:8000）で
//      ページだけを開いて確かめるときに本番の API を呼べるよう、下の ALLOWED_ORIGINS で許可している

import { lewdTitle, lewdInfo, INFO, INFO_LIMIT } from "./clean.mjs";
import { YEAR_NOT } from "./year-not.mjs";

const ALLOWED_ORIGINS = ["https://cinemaladder.com", "https://www.cinemaladder.com", "http://localhost:8000"];
const isAllowed = o => ALLOWED_ORIGINS.includes(o);

// 部首の文字（「⼆」康煕部首、「⻯」CJK部首補助など）を普通の漢字に直す。index.html の fixRad と同じ
// ジャンル名は TMDB の日本語訳を使わず、番号から決める（TMDB の訳は History が「履歴」になるなど不自然なものがあるため）
const GENRE_JA = { 28: "アクション", 12: "アドベンチャー", 16: "アニメーション", 35: "コメディ", 80: "犯罪", 99: "ドキュメンタリー", 18: "ドラマ", 10751: "ファミリー", 14: "ファンタジー", 36: "歴史", 27: "ホラー", 10402: "音楽", 9648: "ミステリー", 10749: "ロマンス", 878: "サイエンスフィクション", 10770: "テレビ映画", 53: "スリラー", 10752: "戦争", 37: "西部劇" };
const RAD = { "⻁": "虎", "⻄": "西", "⻆": "角", "⻑": "長", "⻘": "青", "⻝": "食", "⻣": "骨", "⻤": "鬼", "⻨": "麦", "⻩": "黄", "⻫": "斉", "⻭": "歯", "⻯": "竜", "⻲": "亀" };
const fixRad = s => (s || "").replace(/[\u2F00-\u2FD5]/g, c => c.normalize("NFKC")).replace(/[\u2E80-\u2EFF]/g, c => RAD[c] || c.normalize("NFKC"));

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get("Origin") || "";
    const allow = isAllowed(origin) ? origin : ALLOWED_ORIGINS[0];
    const cors = { "Access-Control-Allow-Origin": allow, "Vary": "Origin" };

    const url = new URL(req.url);
    const tmdb = path => fetch("https://api.themoviedb.org/3" + path, {
      headers: { Authorization: "Bearer " + env.TMDB_TOKEN, accept: "application/json" },
      cf: { cacheTtl: 3600, cacheEverything: true },
    }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

    // 日本で上映中＋公開予定の作品を人気順に上位10本
    if (url.pathname === "/trending") {
      try {
        const q = "?language=ja-JP&region=JP&page=";
        // 日本語タイトルが未登録だと原題（タミル語など）が返るので、日本語・英数字以外を含むタイトルは除外（─ ★ ♪ → などの記号は日本語の題名にも使われるので許す）
        const readable = t => !!t && !/[^\u0000-\u024F\u2000-\u206F\u2100-\u27BF\u2E80-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(t);
        const pages = await Promise.all([tmdb("/movie/now_playing" + q + 1), tmdb("/movie/now_playing" + q + 2), tmdb("/movie/upcoming" + q + 1)]);
        const map = new Map();
        pages.flatMap(p => p.results || []).filter(m => readable(m.title) && !lewdTitle(m)).forEach(m => map.set(m.id, {
          id: m.id, title: m.title, original: m.original_title, date: m.release_date, poster: m.poster_path, pop: m.popularity,
        }));
        const top = [...map.values()].sort((a, b) => b.pop - a.pop).slice(0, 10);
        return json(top, { ...cors, "Cache-Control": "public, max-age=3600" });
      } catch (e) {
        return json({ error: String(e.message) }, cors, 502);
      }
    }

    // 作品の詳しい情報（あらすじ・公開日・上映時間・ジャンル・監督・出演など）。作品番号で1本ずつ返す
    if (url.pathname === "/movie") {
      const id = url.searchParams.get("id") || "";
      if (!/^\d{1,9}$/.test(id)) return json({ error: "bad id" }, cors, 400);
      try {
        const m = await tmdb(`/movie/${id}?language=ja-JP&append_to_response=credits,release_dates,external_ids,videos&include_video_language=ja,en,null`);
        let overview = (m.overview || "").trim(), overviewLang = "ja";
        if (!overview) {   // 日本語のあらすじが未登録なら英語で補う
          const en = await tmdb(`/movie/${id}?language=en-US`).catch(() => null);
          if (en?.overview) { overview = en.overview.trim(); overviewLang = "en"; }
        }
        if (overviewLang === "en") {   // 英語しかなければ機械翻訳する（できなければ英語のまま）
          const ja = await translate(env, ctx, id, overview);
          if (ja) { overview = ja; overviewLang = "mt"; }
        }
        // 日本の劇場公開日（種類3）を優先し、なければ日本の最初の公開日、最後に全体の公開日
        const jp = (m.release_dates?.results || []).find(r => r.iso_3166_1 === "JP")?.release_dates || [];
        const jpDate = (jp.find(d => d.type === 3) || jp[0])?.release_date?.slice(0, 10) || "";
        const crew = m.credits?.crew || [];
        const out = {
          id: m.id, title: fixRad(m.title), original: m.original_title, poster: m.poster_path,
          date: m.release_date || "", jpDate, runtime: m.runtime || 0, tagline: m.tagline || "",
          overview, overviewLang,
          genres: (m.genres || []).map(g => GENRE_JA[g.id] || g.name),
          countries: (m.production_countries || []).map(c => c.iso_3166_1),
          directors: crew.filter(c => c.job === "Director").map(c => c.name).slice(0, 3),
          homepage: /^https?:\/\//.test(m.homepage || "") ? m.homepage : "",   // 公式サイト（TMDB に登録があるものだけ）
          x: /^\w{1,15}$/.test(m.external_ids?.twitter_id || "") ? m.external_ids.twitter_id : "",   // 公式 X のアカウント名
          trailer: pickTrailer(m),   // 予告編（YouTube の動画 ID。なければ空）
          cast: (m.credits?.cast || []).slice(0, 6).map(c => c.name),
        };
        return json(out, { ...cors, "Cache-Control": "public, max-age=86400" });   // 作品情報はめったに変わらないので1日
      } catch (e) {
        return json({ error: String(e.message) }, cors, e.message === "404" ? 404 : 502);
      }
    }

    if (url.pathname !== "/search") return new Response("Not found", { status: 404, headers: cors });

    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    if (!q) return json([], cors);

    // &year=2026 を付けると、その年に日本で初めて劇場公開された作品だけを返す（ベスト10を選ぶページ用。旧作の再上映は出さない）
    const year = /^20\d\d$/.test(url.searchParams.get("year") || "") ? url.searchParams.get("year") : "";
    const api = "https://api.themoviedb.org/3/search/movie?query=" + encodeURIComponent(q) +
      "&language=ja-JP&region=JP&include_adult=false&page=1" + (year ? "&year=" + year : "");
    const r = await fetch(api, {
      headers: { Authorization: "Bearer " + env.TMDB_TOKEN, accept: "application/json" },
      cf: { cacheTtl: 3600, cacheEverything: true }, // 同じ検索語は1時間キャッシュして TMDB への負荷を減らす
    });
    if (!r.ok) return json({ error: r.status }, cors, 502);

    const j = await r.json();
    // 古い表記で登録されている作品も拾う（「エヴァンゲリオン」で「ヱヴァンゲリヲン新劇場版」も出す）。
    // 入力に表記ゆれのある言葉が入っていたら、書き換えた言葉でも検索して足す
    const alt = ALIASES.reduce((s, [a, b]) => s.replace(a, b), q);
    if (alt !== q) {
      const r2 = await fetch(api.replace("query=" + encodeURIComponent(q), "query=" + encodeURIComponent(alt)), {
        headers: { Authorization: "Bearer " + env.TMDB_TOKEN, accept: "application/json" },
        cf: { cacheTtl: 3600, cacheEverything: true },
      }).catch(() => null);
      if (r2?.ok) {
        const seen = new Set((j.results || []).map(m => m.id));
        for (const m of (await r2.json()).results || []) if (!seen.has(m.id)) (j.results ||= []).push(m);
      }
    }
    // 並べ替えはブラウザ側で行う（有名さ＝評価数と人気度も返す）ので、多めの20件まで返す
    // ジャンルが1つも付いておらず評価もほとんどない作品（グラビアなどの映像商品が多い）は外す。
    // ただし公開前後の新作は、まだジャンルや評価が付いていないことがあるので残す（半年前より後の公開日）
    const since = new Date(Date.now() - 183 * 864e5).toISOString().slice(0, 10);
    // 劇場作品の候補を埋めないよう、次の作品は外す。ただし作品名（または原題）を完全に打ったときは出す（記号・空白・全角半角の違いは無視）
    //   ・ジャンルに「テレビ映画」（10770）が付いた作品（テレビのドキュメンタリー番組など）
    //   ・ジャンルが「音楽」（10402）だけで、評価が50件未満の作品（コンサートの映像商品など。評価の多い劇場公開のライブ映画は残す）
    const n = s => (s || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
    const exact = m => n(m.title) === n(q) || n(m.original_title) === n(q) || n(m.title) === n(alt);
    const notFilm = m => {
      const g = m.genre_ids || [];
      return g.includes(10770) || (g.length === 1 && g[0] === 10402 && (m.vote_count || 0) < 50);
    };
    const list = (j.results || [])
      .filter(m => (m.genre_ids || []).length || (m.vote_count || 0) >= 5 || (m.release_date || "") >= since)
      .filter(m => !notFilm(m) || exact(m))
      .slice(0, 20);
    // 成人向けの作品（AV・グラビア・ピンク映画など）を外す。TMDB で印の付いていないものが多いので、題名の言葉と、
    // 評価の少ない作品は登録内容（分類の言葉・制作会社・年齢区分）も見る（worker/clean.mjs）
    const named = m => exact(m) && n(q).length >= 5;   // 「人妻」のような短い言葉は、題名を打ったとはみなさない
    const jpDate = d => (d.release_dates?.results || []).find(r => r.iso_3166_1 === "JP")?.release_dates
      ?.filter(x => (x.type === 2 || x.type === 3) && !/festival|映画祭/i.test(x.note || "")).map(x => (x.release_date || "").slice(0, 10)).sort()[0] || "";
    const drop = async m => {
      if (year && YEAR_NOT.has(m.id)) return true;
      const a = lewdTitle(m);
      if (a === "hard" || (a && !named(m))) return true;
      if (!year && (m.vote_count || 0) >= INFO_LIMIT) return false;
      const d = await fetch(`https://api.themoviedb.org/3/movie/${m.id}?language=ja-JP&append_to_response=${INFO}`, {
        headers: { Authorization: "Bearer " + env.TMDB_TOKEN, accept: "application/json" },
        cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 86400 * 7, "300-599": 0 } },
      }).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!d) return !!year || (m.vote_count || 0) < 10;   // 確かめられなかったときは、評価のごく少ない作品を出さない
      if (year) {
        const at = jpDate(d);
        if (!at.startsWith(year)) return true;
        m.release_date = at;
      }
      const b = lewdInfo(d);
      return b === "hard" || (!!b && !named(m));
    };
    const bad = await Promise.all(list.map(drop));
    const out = list.filter((m, i) => !bad[i]).map(m => ({
      id: m.id, title: fixRad(m.title), original: m.original_title, date: m.release_date, poster: m.poster_path,
      votes: m.vote_count || 0, pop: Math.round((m.popularity || 0) * 10) / 10,
    }));
    return json(out, { ...cors, "Cache-Control": "public, max-age=3600" });
  },
};

// 予告編を1本選ぶ。並べ方は trailadder の scripts/fetch-films.mjs と同じ
// （予告編・ティザー → 日本語、原語か英語 → 予告編が先 → 公式 → 新しい順）。予告編・ティザーがなければ出さない
function pickTrailer(m) {
  const lr = v => v.iso_639_1 === "ja" ? 0 : (v.iso_639_1 === m.original_language || v.iso_639_1 === "en") ? 1 : 2;
  const tr = v => v.type === "Trailer" ? 0 : 1;
  const at = v => v.published_at || "";
  const [v] = (m.videos?.results || [])
    .filter(v => v.site === "YouTube" && /^[\w-]{6,20}$/.test(v.key || "") && (v.type === "Trailer" || v.type === "Teaser"))
    .sort((a, b) => lr(a) - lr(b) || tr(a) - tr(b) || (b.official ? 1 : 0) - (a.official ? 1 : 0) || (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0));
  return v ? v.key : "";
}

// 検索の表記ゆれ：[入力に含まれる言葉, TMDB での表記]
const ALIASES = [
  [/エヴァンゲリオン/g, "ヱヴァンゲリヲン"],
];

/* 英語のあらすじを日本語に機械翻訳する。
   1. DeepL（訳がいちばん自然。DEEPL_API_KEY は GitHub の Secret から worker.yml が渡す）
   2. 使えないときは Cloudflare Workers AI
   同じ作品で何度も翻訳しないよう、結果は30日間キャッシュに置く。英語の文や翻訳サービスが変わったら作り直す */
async function translate(env, ctx, id, text) {
  if (!text || (!env.DEEPL_API_KEY && !env.AI)) return "";
  const key = new Request(`https://cache.cinemaladder.internal/mt/${id}?h=${hash(text)}&by=${env.DEEPL_API_KEY ? "deepl" : "ai"}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit.text();
  let ja = "";
  if (env.DEEPL_API_KEY) {
    try {
      // 無料版のキーは末尾が「:fx」で、送り先が違う
      const host = env.DEEPL_API_KEY.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
      const r = await fetch(`https://${host}/v2/translate`, {
        method: "POST",
        headers: { Authorization: "DeepL-Auth-Key " + env.DEEPL_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ text: [text], source_lang: "EN", target_lang: "JA" }),
      });
      if (r.ok) ja = ((await r.json())?.translations?.[0]?.text || "").trim();
    } catch (e) {}
  }
  if (!looksJapanese(ja, text) && env.AI) try {   // 2. Workers AI：文章として自然に訳せる言語モデル
    const r = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [
        { role: "system", content: "You translate English movie synopses into natural Japanese for a Japanese movie website. Output only the Japanese translation, with no notes. Write character names in katakana. Do not add anything that is not in the original." },
        { role: "user", content: text },
      ],
      max_tokens: 1024,
    });
    ja = (r?.response || "").trim();
  } catch (e) {}
  if (!looksJapanese(ja, text) && env.AI) {   // 3. それもだめなら翻訳専用のモデル
    ja = "";
    try {
      const r = await env.AI.run("@cf/meta/m2m100-1.2b", { text, source_lang: "english", target_lang: "japanese" });
      ja = (r?.translated_text || "").trim();
    } catch (e) {}
  }
  if (!looksJapanese(ja, text)) return "";
  ctx.waitUntil(cache.put(key, new Response(ja, { headers: { "Cache-Control": "public, max-age=2592000" } })));
  return ja;
}
// 訳文らしいか：かなを含み、元の文と比べて極端に短すぎたり長すぎたりしない
const looksJapanese = (ja, en) => !!ja && /[\u3040-\u30ff]/.test(ja) && ja.length > en.length * 0.15 && ja.length < en.length * 2;
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.codePointAt(0)) | 0; return (h >>> 0).toString(36); };

function json(body, headers, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}
