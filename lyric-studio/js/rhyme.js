// Kafiye çekirdeği: ses anahtarı, satır içi/sonu kafiye renklendirme.
const Rhyme = (() => {
  const VOW = "aeıioöuü";
  const isV = (c) => VOW.includes(c);
  const WORD_RE = /[A-Za-zÇçĞğİıÖöŞşÜüÂâÎîÛû'’]+/g;
  const STOP = new Set(("ve veya ile bu şu o bir ben sen biz siz onlar de da ki mi mı mu mü ne çok için gibi daha en her hiç ama yani diye kadar sonra önce bana sana ona beni seni onu the a an and or to of in on is it you me my i").split(" "));

  function lower(s) { return s.replace(/I/g, "ı").replace(/İ/g, "i").toLowerCase(); }
  // Karşılaştırma için sade hâl: küçük harf, kesme işareti yok, şapkalar düz
  function norm(w) {
    return lower(w).replace(/['’]/g, "").replace(/â/g, "a").replace(/î/g, "i").replace(/û/g, "u");
  }
  function vowels(w) { return [...w].filter(isV).join(""); }
  function lastVowelIdx(w) { for (let i = w.length - 1; i >= 0; i--) if (isV(w[i])) return i; return -1; }

  // Kafiye anahtarı: son ünlüden sona kadar. Ünlüyle bitiyorsa önceki ünsüz de eklenir (para → "ra").
  function key(w) {
    const n = norm(w), i = lastVowelIdx(n);
    if (i < 0) return n;
    let k = n.slice(i);
    if (k.length === 1 && i > 0) k = n.slice(i - 1);
    return k;
  }
  function commonSuffix(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[a.length - 1 - i] === b[b.length - 1 - i]) i++;
    return i;
  }

  function tokens(line) {
    const out = [];
    let m; WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(line))) out.push({ w: m[0], s: m.index, e: m.index + m[0].length });
    return out;
  }

  // Bölümdeki kelimeleri gruplayıp renk numarası verir.
  // Dönen: her satır için [{s, e, color, end}]
  function analyze(lines) {
    const toks = lines.map(tokens);
    const groups = new Map(); // anahtar -> [{li, ti}]
    toks.forEach((arr, li) => arr.forEach((t, ti) => {
      const n = norm(t.w);
      const isEnd = ti === arr.length - 1;
      if (!isEnd && (n.length < 3 || STOP.has(n))) return;
      if (lastVowelIdx(n) < 0) return;
      const k = key(n);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ li, ti, isEnd, n });
    }));
    let color = 0;
    const marks = lines.map(() => []);
    for (const [, g] of groups) {
      // Aynı kelimenin tekrarı kafiye sayılmaz; en az 2 farklı kelime olmalı
      if (new Set(g.map((x) => x.n)).size < 2) continue;
      // Satır sonlarında yoksa sadece iç kafiye: aynı ya da komşu satırlarda olmalı
      const hasEnd = g.filter((x) => x.isEnd).length >= 2;
      if (!hasEnd) {
        const lis = g.map((x) => x.li).sort((a, b) => a - b);
        let close = false;
        for (let i = 1; i < lis.length; i++) if (lis[i] - lis[i - 1] <= 1) close = true;
        if (!close) continue;
      }
      const c = color++ % 8;
      g.forEach((x) => { const t = toks[x.li][x.ti]; marks[x.li].push({ s: t.s, e: t.e, color: c, end: x.isEnd && hasEnd }); });
    }
    marks.forEach((m) => m.sort((a, b) => a.s - b.s));
    return marks;
  }

  function wordAt(line, pos) {
    for (const t of tokens(line)) if (pos >= t.s && pos <= t.e) return t;
    return null;
  }

  return { lower, norm, key, vowels, lastVowelIdx, commonSuffix, tokens, analyze, wordAt, isV };
})();
