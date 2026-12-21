// Uygulamayı başlatır. 1. aşama: tek parça + editör.
(async () => {
  const $ = (id) => document.getElementById(id);
  const sectionsEl = $("sections");
  const nameEl = $("trackName");
  const saveEl = $("saveState");
  const hint = $("emptyHint");

  // İlk açılışta örnek bir parça oluştur
  let tracks = await DB.all("tracks");
  let track = tracks.sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (!track) {
    track = {
      id: uid(), name: "Yeni parça", genre: "drill", bpm: 140, stage: "Fikir",
      sections: [{ id: uid(), type: "Hook", text: "" }],
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    await DB.put("tracks", track);
  }

  // Otomatik kayıt: yazmayı bıraktıktan 0,6 sn sonra
  let timer;
  function changed() {
    hint.hidden = track.sections.length > 0;
    saveEl.textContent = "…";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      track.updatedAt = Date.now();
      await DB.put("tracks", track);
      saveEl.textContent = "Kaydedildi";
    }, 600);
  }

  nameEl.value = track.name;
  nameEl.addEventListener("input", () => { track.name = nameEl.value; changed(); });

  Editor.mount(sectionsEl, $("sectionTpl"), track, changed);
  hint.hidden = track.sections.length > 0;

  // Bölüm ekleme menüsü
  const menu = $("addMenu");
  $("addBtn").addEventListener("click", () => { menu.hidden = !menu.hidden; });
  menu.addEventListener("click", (e) => {
    const t = e.target.closest("button")?.dataset.type;
    if (!t) return;
    menu.hidden = true;
    Editor.add(t);
  });

  // Ekran dönünce / boyut değişince satır hizalarını yenile
  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(Editor.rerenderAll, 150); });

  // Çevrimdışı çalışma
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();
