// サイト全体を受け持つ Cloudflare Worker（設定は直下の wrangler.jsonc）
//   /api/…  … TMDB の中継（worker/worker.js。/api/search・/api/movie・/api/trending）
//   /       … 共有リンク（?f=）の題名・ポスターを HTML に書き込む（worker/page.js）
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
