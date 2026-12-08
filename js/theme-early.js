/* 表示（自動／ライト／ダーク）。選んだものを読み込みの最初に当て、一瞬だけ違う色が見えないようにする */
try {
  const t = JSON.parse(localStorage.getItem("cl_theme"));
  if (t === "light" || t === "dark") {
    document.documentElement.dataset.theme = t;
    for (const m of document.querySelectorAll('meta[name="theme-color"]'))
      m.content = t === "dark" ? "#111115" : "#FFFFFF";
  }
} catch (e) {}
/* X（旧 Twitter）の iPhone アプリの内蔵ブラウザは、ページの上端がすでに時計の表示の下にあるのに、
   上の余白（safe-area-inset-top）として時計の表示の高さを返し、ヘッダーの上が空きすぎる。
   X のときだけ上の余白を 0 にする（css/base.css の --sat）。最初の描画の前に当てるため、ここに置く。
   参考：https://fuji-maki.me/articles/x-inapp-safe-area */
if (/Twitter for iPhone\//.test(navigator.userAgent)) document.documentElement.classList.add("xapp");
