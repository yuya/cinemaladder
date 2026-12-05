// サイト全体を受け持つ Cloudflare Worker（設定は直下の wrangler.jsonc）
//   /api/…  … TMDB の中継（worker/worker.js。/api/search・/api/movie・/api/trending）
//   /       … 共有リンク（?f=）の題名・ポスターを HTML に書き込む（worker/page.js）
//   /og/…   … 共有リンクのプレビュー用のポスター（TMDB の画像を取ってきて、自分のドメインから返す）
//   ほか    … 静的ファイル（index.html・data/・icons/ など。wrangler.jsonc の assets）
// 静的ファイルは Worker より先に返るので、ここに来るのは wrangler.jsonc の run_worker_first に書いたパスだけ
import api from "./worker.js";
import { sharePage } from "./page.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const u = new URL(url);
      u.pathname = url.pathname.slice(4) || "/";
      return api.fetch(new Request(u, request), env, ctx);
    }

    // /og/<TMDB のポスターのファイル名>.jpg … X などのリンクのプレビューは、別ドメインの画像を取れないことがあるため
    if (url.pathname.startsWith("/og/")) {
      const file = url.pathname.slice(3);
      if (!/^\/[\w-]+\.(jpg|png)$/.test(file)) return new Response("Not found", { status: 404 });
      const r = await fetch("https://image.tmdb.org/t/p/w500" + file, { cf: { cacheTtl: 86400 * 30, cacheEverything: true } }).catch(() => null);
      if (!r?.ok) return new Response("Not found", { status: 404 });
      return new Response(r.body, {
        headers: { "content-type": r.headers.get("content-type") || "image/jpeg", "cache-control": "public, max-age=2592000" },
      });
    }

    if (url.pathname === "/" && (request.method === "GET" || request.method === "HEAD"))
      return sharePage({
        request,
        env,
        next: () => env.ASSETS.fetch(request),
        movie: (id) => api.fetch(new Request(`${url.origin}/movie?id=${id}`), env, ctx),
      });

    return env.ASSETS.fetch(request);
  },
};
