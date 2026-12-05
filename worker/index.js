// サイト全体を受け持つ Cloudflare Worker（Pages から移すためのもの。設定は直下の wrangler.jsonc）
//   /api/…  … TMDB の中継（worker/worker.js。これまでの cinemaladder-api と同じ中身）
//   /       … 共有リンク（?f=）の題名・ポスターを HTML に書き込む（functions/index.js。Pages Functions と同じファイル）
//   ほか    … 静的ファイル（index.html・data/・icons/ など。wrangler.jsonc の assets）
// 静的ファイルは Worker より先に返るので、ここに来るのは wrangler.jsonc の run_worker_first に書いたパスだけ
import api from "./worker.js";
import { onRequestGet as page } from "../functions/index.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const u = new URL(url);
      u.pathname = url.pathname.slice(4) || "/";
      return api.fetch(new Request(u, request), env, ctx);
    }

    if (url.pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
      const res = await page({
        request,
        env,
        waitUntil: (p) => ctx.waitUntil(p),
        next: () => env.ASSETS.fetch(request),
        movie: (id) => api.fetch(new Request(`${url.origin}/movie?id=${id}`), env, ctx),
      });
      if (!(res.headers.get("content-type") || "").includes("text/html")) return res;
      // 画面側（js/app.js）に、同じサイトの /api を使うよう伝える
      return new HTMLRewriter()
        .on("head", { element(e) { e.append('<meta name="cl-api" content="/api">', { html: true }); } })
        .transform(res);
    }

    return env.ASSETS.fetch(request);
  },
};
