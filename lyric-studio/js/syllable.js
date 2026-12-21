// Hece sayacı. Türkçede her ünlü bir hecedir.
const Syllable = (() => {
  const VOWELS = /[aeıioöuüâîûAEIİOÖUÜÂÎÛ]/g;

  function count(line) {
    const m = line.match(VOWELS);
    return m ? m.length : 0;
  }

  // Bölüm içinde diğerlerinden belirgin farklı satırları bulur.
  // Ortancadan 4 heceden ve yüzde 40'tan fazla uzak olan satır "farklı" sayılır.
  function outliers(counts) {
    const vals = counts.filter((c) => c > 0);
    if (vals.length < 3) return counts.map(() => false);
    const s = [...vals].sort((a, b) => a - b);
    const mid = s.length >> 1;
    const median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
    const limit = Math.max(4, median * 0.4);
    return counts.map((c) => c > 0 && Math.abs(c - median) > limit);
  }

  return { count, outliers };
})();
