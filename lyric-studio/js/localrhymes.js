// Yerel kafiye motoru (internetsiz). Kelime listesi: data/kelimeler.txt (Vikisözlük, CC BY-SA).
// Listede çoğunlukla kök/sözlük hâlleri var; rap'te çekimli kelimeler kullanıldığı için
// yazılan kelimenin ekini bulup aynı sesle biten diğer köklere de takıyoruz
// (bitir+irim → indir+irim, getir+irim).
const LocalRhymes = (() => {
  let words = null, wordSet = null, verbRoots = null, loading = null;

  function load() {
    if (loading) return loading;
    loading = fetch("data/kelimeler.txt").then((r) => r.text()).then((txt) => {
      words = [...new Set(txt.split("\n").filter(Boolean).map(Rhyme.norm))];
      wordSet = new Set(words);
      verbRoots = new Set();
      for (const w of words) if (/m[ae]k$/.test(w) && w.length > 4) verbRoots.add(w.slice(0, -3));
    });
    return loading;
  }

  const N = Rhyme.norm;
  const syl = (w) => Rhyme.vowels(w).length;
  const lastV = (w) => { const i = Rhyme.lastVowelIdx(w); return i < 0 ? "" : w[i]; };

  // Kelimeyi kök + ek olarak böl (en uzun bilinen kök)
  function splits(w) {
    const out = [];
    for (let k = w.length - 1; k >= 2; k--) {
      const stem = w.slice(0, k), suf = w.slice(k);
      if (suf.length > 7) break;
      const isVerb = verbRoots.has(stem), isNoun = wordSet.has(stem);
      // Sadece en uzun kök: kısa köklerden ("bit") saçma kelimeler üretmesin
      if (stem.length >= 3 && (isVerb || isNoun)) { out.push({ stem, suf, isVerb, isNoun }); break; }
    }
    return out;
  }

  // Aynı sesle biten köklere aynı eki ekleyerek yeni adaylar üret
  function generate(w) {
    const gen = new Set();
    for (const { stem, suf, isVerb, isNoun } of splits(w)) {
      const end2 = stem.slice(-2), lv = lastV(stem);
      const pools = [];
      if (isVerb) pools.push(verbRoots);
      if (isNoun && suf.length) pools.push(words);
      for (const pool of pools) {
        for (const r of pool) {
          if (r === stem || r.length < 2 || r.slice(-2) !== end2 || lastV(r) !== lv) continue;
          gen.add(r + suf);
          if (gen.size > 1500) return gen;
        }
      }
    }
    return gen;
  }

  async function find(input) {
    await load();
    const w = N(input);
    if (!w || Rhyme.lastVowelIdx(w) < 0) return { zengin: [], tam: [], yarim: [] };
    const kl = Rhyme.key(w).length;
    const wv = Rhyme.vowels(w), ws = syl(w);
    const pool = new Set([...words, ...verbRoots, ...generate(w)]);
    const zengin = [], tam = [], yarim = [];
    for (const c of pool) {
      if (c === w || c.length < 2) continue;
      const cs = Rhyme.commonSuffix(w, c);
      if (cs >= c.length || cs >= w.length) continue; // biri diğerinin sonu (gelir / ezgelir) — atla
      const item = { w: c, cs, d: Math.abs(syl(c) - ws) };
      if (cs >= kl + 2) zengin.push(item);
      else if (cs >= kl) tam.push(item);
      else if (wv.length >= 2 && item.d <= 2 && Rhyme.vowels(c).slice(-2) === wv.slice(-2) && cs >= 1) yarim.push(item);
      else if (wv.length === 1 && lastV(c) === lastV(w) && cs >= 1 && syl(c) === 1) yarim.push(item);
    }
    const cap = kl + 4;
    const sortFn = (a, b) => Math.min(b.cs, cap) - Math.min(a.cs, cap) || a.d - b.d || a.w.length - b.w.length || a.w.localeCompare(b.w, "tr");
    const pick = (arr, n) => arr.sort(sortFn).slice(0, n).map((x) => x.w);
    return { zengin: pick(zengin, 80), tam: pick(tam, 80), yarim: pick(yarim, 60) };
  }

  // Kelime büyük ihtimalle İngilizce mi?
  async function looksEnglish(input) {
    await load();
    const w = N(input);
    if (/[çğıöşü]/.test(w)) return false;
    if (wordSet.has(w) || splits(w).length) return false;
    return /[wxq]|th|ee|oo|ck|sh|ght|ph/.test(w) || /(ing|ed|ly|tion|y)$/.test(w);
  }

  return { load, find, looksEnglish };
})();
