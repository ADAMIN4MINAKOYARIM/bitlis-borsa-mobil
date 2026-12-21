// Parça yönetimi: liste, aşama filtresi, JSON yedek.
const Tracks = (() => {
  const STAGES = ["Fikir", "Beat", "Söz", "Vokal", "Mix", "Master", "Yayın"];
  const GENRES = { drill: "Drill", rave: "Rave", hookrap: "Hook rap" };

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function blank() {
    return {
      id: uid(), name: "", genre: "drill", bpm: 140, stage: "Fikir",
      sections: [{ id: uid(), type: "Hook", text: "" }],
      createdAt: Date.now(), updatedAt: Date.now(),
    };
  }

  // Eski / eksik kayıtları tamamla (yedekten gelenler dahil)
  function normalize(t) {
    return {
      id: String(t.id || uid()),
      name: String(t.name || ""),
      genre: GENRES[t.genre] ? t.genre : "drill",
      bpm: Number(t.bpm) > 0 ? Math.round(Number(t.bpm)) : 140,
      stage: STAGES.includes(t.stage) ? t.stage : "Fikir",
      sections: Array.isArray(t.sections)
        ? t.sections.map((s) => ({ ...s, id: String(s.id || uid()), type: String(s.type || "Verse"), text: String(s.text || "") }))
        : [],
      beatId: t.beatId || null,
      createdAt: Number(t.createdAt) || Date.now(),
      updatedAt: Number(t.updatedAt) || Date.now(),
    };
  }

  function preview(t) {
    const line = t.sections.map((s) => s.text).join("\n").split("\n").find((l) => l.trim());
    return line ? line.trim() : "Boş";
  }

  function renderFilter(el, active, counts, onPick) {
    const chips = [["", "Tümü", counts.all], ...STAGES.map((s) => [s, s, counts[s] || 0])];
    el.innerHTML = chips.map(([v, label, n]) =>
      `<button class="chip${v === active ? " on" : ""}" data-v="${v}">${label}<span>${n}</span></button>`
    ).join("");
    el.onclick = (e) => { const b = e.target.closest(".chip"); if (b) onPick(b.dataset.v); };
  }

  function renderList(el, list, onOpen) {
    el.innerHTML = list.map((t) => {
      const idx = STAGES.indexOf(t.stage);
      return `<button class="track-card" data-id="${t.id}">
        <div class="tc-top">
          <span class="tc-name">${esc(t.name || "İsimsiz parça")}</span>
          <span class="tc-genre g-${t.genre}">${GENRES[t.genre]}</span>
        </div>
        <div class="tc-preview">${esc(preview(t))}</div>
        <div class="tc-bottom">
          <span class="tc-bpm">${t.bpm} BPM</span>
          <span class="tc-stage">${t.stage}</span>
        </div>
        <div class="tc-progress"><i style="width:${((idx + 1) / STAGES.length) * 100}%"></i></div>
      </button>`;
    }).join("");
    el.onclick = (e) => { const c = e.target.closest(".track-card"); if (c) onOpen(c.dataset.id); };
  }

  // Yedek: tüm parçalar tek JSON dosyası
  async function exportAll() {
    const tracks = await DB.all("tracks");
    const data = { app: "lyric-studio", version: 1, exportedAt: new Date().toISOString(), tracks };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const d = new Date();
    const name = `lyric-studio-yedek-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;
    const file = new File([blob], name, { type: "application/json" });
    // iPhone'da paylaş menüsü (Dosyalar'a kaydet) daha kullanışlı
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Lyric Studio yedeği" }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // Aynı kimlikli parça varsa yedektekiyle değiştirilir, diğerleri eklenir
  async function importFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); }
    catch { throw new Error("Dosya okunamadı, geçerli bir JSON değil."); }
    const list = Array.isArray(data) ? data : data.tracks;
    if (!Array.isArray(list)) throw new Error("Bu dosyada parça bulunamadı.");
    for (const t of list) await DB.put("tracks", normalize(t));
    return list.length;
  }

  return { STAGES, GENRES, blank, normalize, renderFilter, renderList, exportAll, importFile };
})();
