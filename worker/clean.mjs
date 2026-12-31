// 成人向けの作品（AV・グラビアなどの映像商品・ピンク映画・成人映画）を見分ける。
// TMDB の include_adult=false は、TMDB 側で「成人向け」の印が付いたものしか外さず、印のない作品が多く残るため。
// 検索（worker/worker.js）と、一覧を作る scripts/*.mjs で共用する。trailadder の scripts/clean.mjs も同じ中身にそろえる。
// 評価の多い作品（劇場公開された一般の映画）は、題材が性でも外さない。

const nf = s => (s || "").normalize("NFKC");
// はっきりした言葉：題名を完全に打っても出さない
const HARD = /巨乳|爆乳|美乳|乳首|潮吹|中出し|ハメ撮|生ハメ|イキまく|イキ続|イカせ|フェラチオ|フェラ(?![ァ-ヶー])|手コキ|オナニー|ONANIE|淫|いんらん|輪姦|痴漢|痴女|陵辱|凌辱|肉奴隷|性奴|奴隷妻|乱交|ノーパン|ノーブラ|ワイセツ|猥褻|悦縛|媚薬|寝取|団地妻|素人ナンパ|デリヘル|ポルノ(?!グラフ)|トルコ嬢|ザーメン|アナル(?![ァ-ヶー])|発情|性欲|エッチな|処女監禁|強姦|強奸/i;
// ふつうの映画の題名にもある言葉：評価がごく少ない日本の作品だけ外す（題名を完全に打ったときは出す）
const SOFT = /人妻|女高生|若妻|熟女|(?<![ァ-ヶー])レズ(?![ァ-ヶー])|レイプ|緊縛|セックス|SEX(?!Y)|(?<![ァ-ヶー])エロス?(?![ァ-ヶー])|官能|快楽|情欲|欲情|肉欲|絶頂|昇天|女体|風俗嬢|ソープ嬢|テレクラ|パンスト|パンティ|看護婦寮|百合族|くいこむ|食い込み/i;
// AV の品番（「MIUM-510…」「SSIS123」など）で始まる題名
const CODE = /^\s*[\[【(]?[A-Z]{2,6}-?(?!(?:19|20)\d\d(?!\d))\d{3,5}(?![\d.])/;

// 検索結果や一覧の1件（題名・評価数だけ）で分かるもの。"hard"＝いつも外す、"soft"＝題名を完全に打ったときだけ出す、""＝問題なし
export function lewdTitle(m) {
  const v = m.vote_count || 0, t = nf(m.title) + "\n" + nf(m.original_title);
  if (m.adult) return "hard";
  if (v < 60 && HARD.test(t)) return "hard";
  if (v < 10 && m.original_language === "ja" && CODE.test(nf(m.title))) return "hard";
  if (v < 10 && m.original_language === "ja" && SOFT.test(t)) return "soft";
  return "";
}

const KEY = /^(pink film|pinku eiga|roman porno|softcore|hardcore|japanese adult video.*|adult video|av idol|gravure.*|porn.*|hentai)$/i;
const MAKER = /^(Shintoho Pictures|Okura Pictures|OP Pictures|Xces Film|Shishi Production|Tantan-Sha.*|Pink Pineapple|Million Film|CineMagic|Production Taka|MOODYZ|V&R Planning|Caress Communications|S1 NO\.? ?1 STYLE|SOD Create|Soft On Demand|Hon ?Naka|Attackers|IDEA POCKET|E-BODY|FALENO|kawaii\*?|OPPAI|WANZ FACTORY)$/i;
// グラビアアイドルのイメージビデオ：ジャンルがなく評価もほとんどない作品のうち、紹介文に「イメージ映像」「グラビア」などとあるもの、
// または、出演者が女性1人だけでスタッフの登録がない1時間以上のもの
const gravure = d => !(d.genres || []).length && (d.vote_count || 0) < 5 &&
  (/イメージ(映像|ビデオ|DVD)|グラビア|グラドル/.test(d.overview || "") ||
   ((d.credits?.cast || []).length === 1 && d.credits.cast[0].gender === 1 && !(d.credits.crew || []).length && (d.runtime || 0) >= 60));
// 作品の詳しい情報（/movie/番号 に INFO を付けて取ったもの）で分かるもの
export function lewdInfo(d) {
  const v = d.vote_count || 0, ja = d.original_language === "ja", y = +(d.release_date || "").slice(0, 4) || 0;
  if (d.adult) return "hard";
  if (v >= INFO_LIMIT) return "";
  const keys = (d.keywords?.keywords || []).map(k => k.name), firms = (d.production_companies || []).map(c => c.name);
  if (keys.some(k => KEY.test(k)) || (ja && firms.some(f => MAKER.test(f)))) return "hard";
  if (gravure(d)) return "hard";
  const r18 = (d.release_dates?.results || []).some(r => r.iso_3166_1 === "JP" && r.release_dates.some(x => /18/.test(x.certification || "")));
  if (ja && r18 && v < 10 && (d.runtime || 0) <= 90) return "hard";
  // 1971〜1988年の日活は、ほとんどが成人映画（日活ロマンポルノ）。一般映画もあるので、題名を完全に打ったときは出す
  if (ja && v < 30 && y >= 1971 && y <= 1988 && firms.some(f => /^Nikkatsu/i.test(f))) return "soft";
  return "";
}
export const INFO = "keywords,release_dates,credits";   // 詳しい情報を取るときの append_to_response
export const INFO_LIMIT = 100;   // 評価がこれ以上ある作品は、詳しい情報を見に行かない
