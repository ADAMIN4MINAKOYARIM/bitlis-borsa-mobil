// Kafiye paneli: alttan açılan sayfa, 4 sekme (Yerel · AZRhymes · English · AI).
const Finder = (() => {
  let el, ctx = null, tab = "local", onPick;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const cache = new Map();

  function init(root, pick) {
    el = root; onPick = pick;
    el.querySelector(".fp-close").addEventListener("click", close);
    el.querySelector(".fp-backdrop").addEventListener("click", close);
    el.querySelector(".fp-tabs").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-tab]"); if (b) show(b.dataset.tab);
    });
    el.querySelector(".fp-body").addEventListener("click", (e) => {
      const c = e.target.closest(".fp-chip"); if (c) { onPick(c.dataset.w); flash(c); }
      const r = e.target.closest("[data-retry]"); if (r) { cache.delete(r.dataset.retry); show(tab); }
    });
  }

  function flash(c) { c.classList.add("picked"); setTimeout(() => c.classList.remove("picked"), 500); }

  // c: { word, line, context, genre, syllables }
  async function open(c) {
    ctx = c;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("open"));
    el.querySelector(".fp-word").textContent = c.word;
    const startTab = (await LocalRhymes.looksEnglish(c.word)) ? "en" : "local";
    show(startTab);
  }
  function close() {
    el.classList.remove("open");
    setTimeout(() => { el.hidden = true; }, 200);
  }
  const isOpen = () => !el.hidden;

  function chips(list) {
    return `<div class="fp-chips">${list.map((w) => `<button class="fp-chip" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div>`;
  }
  function group(title, list, note) {
    if (!list.length) return "";
    return `<h4>${title}${note ? ` <small>${note}</small>` : ""}</h4>${chips(list)}`;
  }
  const loading = () => `<p class="fp-msg">Aranıyor…</p>`;
  const errBox = (msg, key) => `<p class="fp-msg err">${esc(msg)}</p>${key ? `<button class="fp-link" data-retry="${esc(key)}">Tekrar dene</button>` : ""}`;

  async function show(t) {
    tab = t;
    el.querySelectorAll(".fp-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    const body = el.querySelector(".fp-body");
    const word = ctx.word;
    body.scrollTop = 0;

    if (t === "local") {
      body.innerHTML = loading();
      const r = await LocalRhymes.find(word);
      if (tab !== "local" || ctx.word !== word) return;
      const html = group("Zengin kafiye", r.zengin, "sondan birçok ses aynı") + group("Tam kafiye", r.tam, "son hece aynı") + group("Yarım kafiye", r.yarim, "ünlüler benzer");
      body.innerHTML = html || `<p class="fp-msg">Bu kelime için yerel listede kafiye bulamadım. AI sekmesini dene.</p>`;
      body.innerHTML += `<p class="fp-foot">Kelime listesi: Vikisözlük (CC BY-SA). İnternetsiz çalışır.</p>`;
      return;
    }

    if (t === "az") {
      const enc = encodeURIComponent(word);
      body.innerHTML = `
        <p class="fp-msg">AZRhymes'ın resmi bir API'sini bulamadım, sonuçları uygulamaya çekmiyorum. Kelime kopyalanır, site açılır, arama kutusuna yapıştırman yeterli.</p>
        <a class="fp-ext" data-copy="${esc(word)}" href="https://tr.azrhymes.com/" target="_blank" rel="noopener">AZRhymes Türkçe'de aç ↗</a>
        <a class="fp-ext" data-copy="${esc(word)}" href="https://www.azrhymes.com/" target="_blank" rel="noopener">AZRhymes English'te aç ↗</a>
        <a class="fp-ext" href="https://www.rhymezone.com/r/rhyme.cgi?Word=${enc}&typeofrhyme=perfect" target="_blank" rel="noopener">RhymeZone'da aç ↗ <small>(İngilizce)</small></a>`;
      body.querySelectorAll("[data-copy]").forEach((a) => a.addEventListener("click", () => {
        navigator.clipboard?.writeText(a.dataset.copy).catch(() => {});
      }));
      return;
    }

    if (t === "en") {
      const key = "en:" + word.toLowerCase();
      if (!navigator.onLine) { body.innerHTML = errBox("İngilizce kafiyeler internet ister. Şu an çevrimdışısın."); return; }
      body.innerHTML = loading();
      try {
        if (!cache.has(key)) {
          const q = encodeURIComponent(word.toLowerCase());
          const [p, n] = await Promise.all([
            fetch(`https://api.datamuse.com/words?rel_rhy=${q}&max=80`).then((r) => r.json()),
            fetch(`https://api.datamuse.com/words?rel_nry=${q}&max=50`).then((r) => r.json()),
          ]);
          cache.set(key, { perfect: p.map((x) => x.word), near: n.map((x) => x.word) });
        }
        if (tab !== "en" || ctx.word !== word) return;
        const r = cache.get(key);
        body.innerHTML = (group("Perfect rhymes", r.perfect) + group("Near rhymes", r.near)) || `<p class="fp-msg">İngilizce kafiye bulunamadı. Kelime Türkçe olabilir, AI sekmesinde "karışık" dene.</p>`;
        body.innerHTML += `<p class="fp-foot">Kaynak: Datamuse API</p>`;
      } catch { if (tab === "en") body.innerHTML = errBox("Datamuse'a ulaşılamadı.", key); }
      return;
    }

    if (t === "ai") {
      const url = localStorage.getItem("soz.workerUrl");
      if (!url) {
        body.innerHTML = `<p class="fp-msg">AI önerileri için önce Worker adresini gir: Parça listesinde sağ üstteki ⋯ → <b>AI ayarı</b>.</p>`;
        return;
      }
      const langSel = `<div class="fp-seg">${[["tr", "Türkçe"], ["mix", "Karışık"], ["en", "English"]].map(([v, l]) => `<button data-lang="${v}" class="${(localStorage.getItem("soz.aiLang") || "tr") === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
      const lang = localStorage.getItem("soz.aiLang") || "tr";
      const key = `ai:${lang}:${ctx.genre}:${word}:${ctx.line}`;
      body.innerHTML = langSel + loading();
      body.querySelector(".fp-seg").onclick = (e) => { const b = e.target.closest("[data-lang]"); if (b) { localStorage.setItem("soz.aiLang", b.dataset.lang); show("ai"); } };
      if (!navigator.onLine) { body.innerHTML = langSel + errBox("AI internet ister. Şu an çevrimdışısın."); body.querySelector(".fp-seg").onclick = null; return; }
      try {
        if (!cache.has(key)) {
          const r = await fetch(url, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ word, line: ctx.line, context: ctx.context, genre: ctx.genre, syllables: ctx.syllables, lang }),
          });
          const d = await r.json();
          if (d.error) throw new Error(d.error);
          cache.set(key, d);
        }
        if (tab !== "ai" || ctx.word !== word) return;
        const d = cache.get(key);
        body.innerHTML = langSel + group("Kafiyeli kelimeler", d.rhymes) + group("Satır sonu alternatifleri", d.lineEndings, ctx.syllables ? `satırın ${ctx.syllables} hece` : "") + group("İç kafiye fikirleri", d.internal);
        body.innerHTML += `<p class="fp-foot">Öneriler Claude'dan. Dokununca imlecin olduğu yere eklenir.</p>`;
        body.querySelector(".fp-seg").onclick = (e) => { const b = e.target.closest("[data-lang]"); if (b) { localStorage.setItem("soz.aiLang", b.dataset.lang); show("ai"); } };
      } catch (err) {
        if (tab === "ai") { body.innerHTML = langSel + errBox(err.message || "AI'ya ulaşılamadı.", key); body.querySelector(".fp-seg").onclick = (e) => { const b = e.target.closest("[data-lang]"); if (b) { localStorage.setItem("soz.aiLang", b.dataset.lang); show("ai"); } }; }
      }
    }
  }

  return { init, open, close, isOpen };
})();
