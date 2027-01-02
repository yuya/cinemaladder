# Cinemaladder

映画の評判を、はしごする。

作品名を1回入れるだけで、国内の映画レビューサイト・ムビチケ・SNS・配信サービスの検索結果へ飛べるリンク集。

## 構成
- `index.html` / `about.html` / `privacy.html` … 公開用の HTML。**自動で作るファイルなので直接編集しない**（下の「サイトの直し方」）。CSS と JS は縮めて中に埋め込んである（通信を増やさず表示を速くするため）
- `src/*.html` … 各ページの骨組み（HTML だけ）。`<style data-css="…">` と `<script data-js="…">` の場所に CSS・JS が入る
- `css/base.css` … 全ページ共通の変数（色・フォント・横幅 `--maxw`・左右の余白）とダーク表示。`css/top.css` … トップ用。`css/pages.css` … 運営者情報・プライバシーポリシー用
- `js/app.js` … トップの本体（検索・リンク・話題作など。アフィリエイトの設定 `AFF` も先頭にある）。`js/theme.js`・`js/theme-early.js` … 表示の色の切り替え（全ページ）。`js/ads.js` … AdSense の遅延読み込み。`js/hashist.js`・`js/pages.js` … 小さな補助
- `scripts/build.mjs` … `src/`・`css/`・`js/` から公開用の HTML を作る（esbuild で縮める）。`maps/` … 縮めたコードと元のファイルの対応表（ソースマップ）。開発者ツールを開くと、元のファイル名・行番号・コメントで見られる
- `data/insta-tags.json` … Instagram の公式ハッシュタグの表（TMDB の作品番号 → タグ。# なし。出典と確認日も残す）。Muse が公式サイト・公式X などから週1回集めて更新する。`npm run build` で js/app.js に埋め込まれる（タグに # や空白・記号があるとビルドが止まる）。表にない作品は作品名から記号を除いたタグを使う
- `package.json` … ビルドに使う道具（esbuild）の版を固定する
- `about.html` / `privacy.html` … 運営者情報とプライバシーポリシー（外部送信の公表を含む）。アクセス解析・広告・アフィリエイトを入れたら privacy.html の表と説明を更新する。公開URLは /about・/privacy（Cloudflare Pages が .html を省いた URL で配信し、.html 付きは自動で転送する）
- `wrangler.jsonc` / `.assetsignore` … Cloudflare Workers の設定。直下のファイルを静的ファイルとして配信し（外すものは `.assetsignore`）、`/` と `/api/*` だけ Worker を通す
- `worker/index.js` … Worker の入口。`/api/…` は `worker/worker.js`、`/` は `worker/page.js` に渡す
- `worker/worker.js` … TMDB の中継（`/api/search`・`/api/movie`・`/api/trending`）
- `worker/page.js` … `/?f=TMDBの番号` で開かれたとき（以前の `/?q=作品名` も）、HTML の題名・説明文・正規URL・画像を作品のものに書き換えて返す（共有リンクのプレビュー用）
- `data/trending.json` … 話題作TOP10。GitHub Actions が毎日自動更新（手で編集しない）
- `data/releases.json` … 日本の公開日が今日の1か月前〜2か月後の作品（trailadder と同じ範囲）。「いま話題の映画」の「公開日順」タブで使う。`scripts/fetch-releases.mjs` で Actions が毎日更新
- `data/releases-archive.json` … これまで「公開日順」に載せたすべての作品の題名・原題・公開日・ポスター（1作品1行、TMDB の番号順）。共有リンク（`?f=TMDBの番号`）を、範囲から外れたあとも開けるようにする。毎日の更新で足していき、消さない。stg を main に取り込んだあと、作品数が減っていないか確かめる
- `data/titles.json` … 検索ボックスのサジェスト用の作品一覧（数千本）。Actions が毎日自動更新
- `scripts/fetch-trending.mjs` / `scripts/fetch-titles.mjs` … 上の2つの JSON を作るスクリプト
- `scripts/fetch-icons.mjs` … ファビコンを取得するスクリプト（サイトを増やしたらここにも追加）
- `.github/workflows/trending.yml` … 毎日 6:17（日本時間）に上のスクリプトを実行し、stg と main の両方を更新。定期実行は既定ブランチの設定しか動かないため、このファイルは main にも置く
- `icons/` … 各サイトのファビコンの元画像。Actions が足りない分だけ取得し、`scripts/inline-icons.py` が css/top.css に埋め込み、`npm run build` で index.html に入る（通信回数を減らすため。表示には icons/ を直接使わない）
- `brand/icon.svg` … サイトのアイコンの元絵。`node scripts/build-brand.mjs` で favicon.svg / favicon.ico / apple-touch-icon.png / brand/*.png を書き出す
- `robots.txt` / `sitemap.xml` / `llms.txt` … 検索エンジンと AI 向けの案内（llms.txt はサイトの説明と作品ページの URL の形）
- `manifest.webmanifest` … ホーム画面に追加したときの名前・アイコン・色

## サイトの直し方
1. 元のファイルだけを直す（直下の index.html などは毎回作り直されるので、直接直しても消える）
   - 文言・ページの構造 → `src/*.html`
   - 見た目 → `css/`（全ページに効くものは `css/base.css`）
   - 動き → `js/`
2. 反映のしかたはどちらでもよい
   - GitHub の画面で直して `stg` にコミット → Actions（公開用の HTML を作る）が自動で HTML を作り直してコミットする。1〜2分で stg に出る
   - 手元なら、初回だけ `npm install`、そのあと `npm run build` を実行し、元のファイルと作られたファイル（index.html など・maps/）を一緒にコミットする
3. `npm run check` で、公開用の HTML が最新か確かめられる

Sass などのプリプロセッサは使っていない。変数（`var(--maxw)`）や入れ子はいまのブラウザがそのまま理解する。使う道具は縮めるための esbuild だけ。

## ベスト10のページ（/2026best・/best）
2026年の映画から10本を選び、1枚の画像とリンクにするページ。**`src/` の対象外で、直下のファイルを直接直す**（`npm run build` では作られない）。
- `2026best.html` … 選ぶ（カバーフローとダイヤル）・並べ替え・プレビュー・保存と共有。保存の板と、保存のあとの「シェアする」は同じ動き（スマホは画像と文言とリンク、送る画面のないパソコンはコピー）。プレビューの動きは `mv()` が transform だけで作る（場所や文字の大きさを transition させると重い）。選んだ作品は端末の中（ローカルストレージ `cl_best_2026`）だけに残る
- `_redirects` … 前の住所 `/flow` を `/2026best` へ移す（最初の半日だけ `/flow` で公開していた）
- 作品の一覧に足したいもの（Wikipedia の「○年の日本公開映画」にない限定公開など）は `scripts/year-more.json`（日付は先行上映ではなく全国公開の日）、外したいもの（劇場公開ではなかった作品。検索からも外れる）は `worker/year-not.mjs` に書き、Actions の「今年公開の作品一覧を作る」を実行する
- X のアプリ内ブラウザ（`.xapp`）では上の余白を0にする。高さ620px以下では、ダイヤルと点の表を小さくしてカバーに回す
- TMDB の表記は1行（`brand/tmdb-line.svg` と短い英語）。決められた英語の全文は `/about` に載せているので、そちらは消さない
- `best.html` … 共有リンク `/best?t=短い文字列`（タイトルを変えたときは `&n=` も付く）（前の形の `/best?y=2026&f=番号-番号…` も）を開いたときの一覧。`2026best.html` が `#make` を付けて中で開くと、保存する画像を Canvas で描く。どちらでもなければ `/2026best` へ移る
- `dial.js` … 手回し映写機のダイヤル（`Dial`）と、真ん中のレンズ（`Lens`）。軽く回るよう WebGL で描く。`dial-2d.js` は WebGL が使えない端末だけで読む予備（重い）。見た目を変えるときは両方直す。汚れの模様 `brand/dial-wear.webp` は `scripts/dial-wear.html` で焼いた絵
- `titles.js` … 画像に載せる作品名の折り返しと位置（プレビューと画像で共用）。プレビューの数字と作品名は、8倍で組んで1/8に縮める（小さい字のままだと、ブラウザの丸めで画像と位置がずれる）。生成画像のギャラリーと3枚＋全部は、数字だけの微調整（位置 1px・大きさ 0.5px）が `best.html` にある。書き換えたタイトルの組み方（`head`。置き場所は `HB`、全角で32文字まで、半角は0.5）も。タイトルは端末の中（`cl_best_title`）に残し、共有リンクには `&n=` に縮めて入れる（`link.js` の `encN`。サーバーには保存しない。文字の並びと区切り方は変えない）。`tags.js` … 共有の文言とハッシュタグハッシュタグは企画（1個）＋上位3本の最大4個で、4位から下は # なし（多いと自動投稿のように見えるため）。
- `link.js`・`data/year-2026-no.json` … 共有リンクの短い文字列と、そのための作品の通し番号の表。**表の並びは変えない・消さない**（変えると、前に送ったリンクが別の作品になる）。`fetch-year.mjs` が新しい作品を後ろに足す。来年は `year-2027-no.json` が別にできる
- `data/year-2026.json` … 選べる作品（Wikipedia の一覧と TMDB を突き合わせたもの。CC BY-SA 4.0）。`scripts/fetch-year.mjs`（Actions の「今年公開の作品一覧を作る」を手動で実行）で作る。Wikipedia から補った作品の番号は `scripts/year-ids.json`
- `fonts/` … 画像の作品名の書体 Compl Sans JP Condensed Medium（SIL OFL 1.1）。`scripts/build-font.py` で作る
- `brand/og-best10.jpg`・`.webp` … 共有用の画像とトップのカード。`scripts/og-best10.html` を Chrome で開いて 1200×630 で撮る
- ポスターは TMDB から直接読む。読めないときだけ `/og/…`（Worker）を使う
- トップのカード（`js/app.js` の `best`）は 12/1〜1/15 だけ出る。来年は `2026best.html`・`best.html`・`js/app.js` の「2026」と作品一覧を作り直す

## ブランチと公開先（Cloudflare Workers）
- 公開は Cloudflare の Workers Builds が行う（GitHub に push されるたびに動く。Actions のコミットでも動く）。Worker の名前は `cinemaladder`
- `main` … 本番。https://cinemaladder.com で公開（https://cinemaladder.twilightwind.workers.dev でも同じものが見られる）
- `stg` … 確認用。https://stg-cinemaladder.twilightwind.workers.dev で公開し、Cloudflare Access で自分だけが見られるようにする
- 修正はまず `stg` に入れ、確認できたら `main` に取り込む（`git merge -X theirs stg`。data/ の衝突は stg 側を採用）
- `_headers` … 静的ファイルのキャッシュ設定
- Secret（`TMDB_TOKEN`・`DEEPL_API_KEY`）は、本番と確認用で別々に持つ。変えたときは Actions の「Worker に Secret を入れる」（`.github/workflows/secrets.yml`）を手動で実行すると両方に入る
- 確認用 URL の設定は `wrangler.jsonc` の `previews`（本番の設定を引き継がないので、本番に足した割り当ては previews にも書く）

## TMDB
話題作TOP10は、リポジトリの Secret `TMDB_TOKEN` を使って Actions が取得するので、訪問者はトークン不要。

サジェストは同じ Worker の `/api/search`（`worker/worker.js`）経由で TMDB の検索を使う。中継が応答しないときは `data/titles.json` から候補を出す。トークンはブラウザに一切置かない。

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Workers への移行（2026年12月5日に完了）

以前は Cloudflare Pages（ページ配信と `functions/index.js`）と Worker `cinemaladder-api`（TMDB の中継）に分かれていた。1つの Worker `cinemaladder` にまとめ、Pages のプロジェクトと `cinemaladder-api` は削除した（Pages はデプロイが多くて画面から消せなかったので、Actions の「古い Pages のプロジェクトを消す」（`.github/workflows/delete-pages.yml`）で消した）。
