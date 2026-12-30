/* 画像に載せる作品名の組み方（/flow のプレビューと、/best の画像で共用）。
   書体は Compl JP の Medium だけ。字の大きさはレイアウトごとに固定し、長くても縮めない。
   幅いっぱいまで入れて折り返し、2行まで。入らない分は「…」。言葉の切れ目を探すような調整はしない
   （行頭に「ー」「・」「っ」や閉じかっこ、行末に開きかっこを置かないことだけ守る） */
const Titles = (() => {
  const c = document.createElement("canvas").getContext("2d"), TF = (f) => `500 ${f}px "Compl JP","Hiragino Sans",sans-serif`, NF = (f) => `600 ${f}px "Oswald","Compl JP",sans-serif`;
  const HEAD = /^[ー〜～・、。，．：；！？:;,.!?）)」』】〉》］\]…々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ／/☆★♪]/, TAIL = /[（(「『【〈《［\[]$/;
  function wrap(t, w, f) {
    c.font = TF(f); const W = (s) => c.measureText(s).width; t = (t || "").replace(/[\s\u3000]+/g, " ").trim();
    if (W(t) <= w) return [t];
    const u = t.match(/[A-Za-z0-9À-ɏ'’&.]+|./gu); let n = 0, a = "";
    while (n < u.length && W(a + u[n]) <= w) a += u[n++];
    if (!n) return [cut(t, w, W)];
    let k = n; while (k > 1 && (HEAD.test(u[k]) || TAIL.test(u[k - 1]))) k--;
    if (k > 1 || n === 1) n = k;
    const b = u.slice(n).join("").trim(); return [u.slice(0, n).join("").trim(), W(b) <= w ? b : cut(b, w, W)];
  }
  const cut = (s, w, W) => { const a = [...s]; while (a.length && W(a.join("") + "…") > w) a.pop(); return a.join("").replace(/[\s・：:／（(「『]+$/, "") + "…"; };
  /* 順位の数字の幅と、作品名までのすき間 */
  const num = (i, f) => { c.font = NF(f); return c.measureText(String(i + 1)).width + f * 0.45; };
  /* 和文は基準線より下まで字がある（漢字で約 .077、かなで約 .03）のに、数字は基準線ちょうどで終わるので、数字を少し下げて見た目の下端をそろえる。
     1行目に合わせるだけなので、2行になっても変わらない */
  const DROP = 0.065;
  return { DROP, wrap, num, TF, NF, LH: 1.3 };
})();
