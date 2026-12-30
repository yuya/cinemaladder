"""TOP10 の画面と画像に使う和文フォントを作る（fonts/compl-*.woff2 と fonts/compl.css）。

元は Compl Sans JP Condensed（https://github.com/kawaokaakiraka/compl-sans-jp-condensed、SIL OFL 1.1）。
・フォントに入っている詰め情報（palt）を字幅そのものに焼き込む。Canvas は CSS の font-feature-settings を受け付けないため、
  画面でも画像でも同じように「・」「：」「（」などの前後が詰まるようにする
・よく使う文字（かな・英数・記号・2026年の作品名）と、ほかの漢字に分け、必要な分だけ読み込ませる
使い方: python3 scripts/build-font.py <ComplSansJP-Condensed-*.ttf のあるフォルダ>
"""
import glob, json, os, sys
from fontTools.ttLib import TTFont
from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "fonts")


def bake_palt(f):
    gpos, adj = f["GPOS"].table, {}
    ix = {i for r in gpos.FeatureList.FeatureRecord if r.FeatureTag == "palt" for i in r.Feature.LookupListIndex}
    for i in ix:
        for st in gpos.LookupList.Lookup[i].SubTable:
            st = getattr(st, "ExtSubTable", st)
            for k, g in enumerate(st.Coverage.glyphs):
                v = st.Value if st.Format == 1 else st.Value[k]
                adj[g] = (getattr(v, "XPlacement", 0) or 0, getattr(v, "XAdvance", 0) or 0)
    glyf, hmtx = f["glyf"], f["hmtx"]
    for name in f.getGlyphOrder():
        g, dx = glyf[name], adj.get(name, (0, 0))[0]
        if g.isComposite():  # 部品も動くので、その分を差し引く
            for c in g.components:
                if hasattr(c, "x"):
                    c.x += dx - adj.get(c.glyphName, (0, 0))[0]
        elif dx and g.numberOfContours > 0:
            g.coordinates.translate((dx, 0))
    for name, (dx, da) in adj.items():
        w, _ = hmtx.metrics[name]
        glyf[name].recalcBounds(glyf)
        hmtx.metrics[name] = (w + da, getattr(glyf[name], "xMin", 0) or 0)


def ranges(cs):
    out, cs = [], sorted(cs)
    a = b = cs[0]
    for c in cs[1:] + [None]:
        if c is not None and c == b + 1:
            b = c
            continue
        out.append(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}")
        a = b = c
    return ",".join(out)


def main(src):
    text = "".join(open(os.path.join(ROOT, p), encoding="utf8").read() for p in ("flow.html", "best.html"))
    text += "".join(m["title"] for m in json.load(open(os.path.join(ROOT, "data/year-2026.json"), encoding="utf8")))
    common = {ord(c) for c in text if ord(c) > 32} | {32, 0x3000} | set(range(0x21, 0x7F)) | set(range(0xA0, 0x180)) | set(range(0x2010, 0x2040)) | set(range(0x3000, 0x3100)) | set(range(0xFF01, 0xFFE0))
    sjis = set()
    for c in range(0x80, 0x10000):
        try:
            if len(chr(c).encode("cp932")) == 2:
                sjis.add(c)
        except UnicodeEncodeError:
            pass
    for p in glob.glob(os.path.join(OUT, "compl-*.woff2")):
        os.remove(p)
    css = ["/* scripts/build-font.py が作る。Compl Sans JP Condensed（SIL OFL 1.1、fonts/OFL.txt）に字詰めを焼き込んだもの */"]
    for wt, name in ((400, "Regular"), (700, "Bold")):
        path = os.path.join(src, f"ComplSansJP-Condensed-{name}.ttf")
        have = set(TTFont(path).getBestCmap())
        rest = sorted((sjis - common) & have)
        n = 300
        parts = [common & have] + [set(rest[i:i + n]) for i in range(0, len(rest), n)]
        base = TTFont(path)
        bake_palt(base)
        tmp = "/tmp/compl-baked.ttf"
        base.save(tmp)
        for i, cs in enumerate(parts):
            o = subset.Options(flavor="woff2", layout_features=["kern", "ccmp", "locl", "mark"], hinting=False, name_IDs=["*"], notdef_outline=True)
            f = subset.load_font(tmp, o)
            s = subset.Subsetter(o)
            s.populate(unicodes=cs)
            s.subset(f)
            fn = f"compl-{wt}-{i:02}.woff2"
            subset.save_font(f, os.path.join(OUT, fn), o)
            w = "400" if wt == 400 else "700 900"
            css.append(f'@font-face{{font-family:"Compl JP";font-weight:{w};font-display:swap;src:url(/fonts/{fn}) format("woff2");unicode-range:{ranges(cs)}}}')
    open(os.path.join(OUT, "compl.css"), "w").write("\n".join(css) + "\n")


main(sys.argv[1])
