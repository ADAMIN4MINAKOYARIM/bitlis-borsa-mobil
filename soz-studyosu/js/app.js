// Uygulamayı başlatır: parça listesi ve editör arasında geçiş.
(() => {
  const $ = (id) => document.getElementById(id);
  const listView = $("listView"), editorView = $("editorView");
  let track = null, filter = localStorage.getItem("soz.filter") || "";

  // ---------- LİSTE ----------
  async function showList() {
    await flush();
    track = null;
    editorView.hidden = true; listView.hidden = false;
    const all = (await DB.all("tracks")).map(Tracks.normalize).sort((a, b) => b.updatedAt - a.updatedAt);
    const counts = { all: all.length };
    all.forEach((t) => { counts[t.stage] = (counts[t.stage] || 0) + 1; });
    const shown = filter ? all.filter((t) => t.stage === filter) : all;
    Tracks.renderFilter($("stageFilter"), filter, counts, (v) => {
      filter = v; localStorage.setItem("soz.filter", v); showList();
    });
    Tracks.renderList($("trackList"), shown, (id) => { location.hash = "#/t/" + id; });
    $("listEmpty").hidden = shown.length > 0;
    $("listEmpty").textContent = all.length ? "Bu aşamada parça yok." : "Henüz parça yok. Alttaki + Yeni parça ile başla.";
  }

  $("newTrackBtn").addEventListener("click", async () => {
    const t = Tracks.blank();
    if (filter) t.stage = filter;
    await DB.put("tracks", t);
    location.hash = "#/t/" + t.id;
    setTimeout(() => $("trackName").focus(), 300);
  });

  $("menuBtn").addEventListener("click", () => { $("backupMenu").hidden = !$("backupMenu").hidden; });
  $("exportBtn").addEventListener("click", async () => {
    $("backupMenu").hidden = true;
    await Tracks.exportAll();
  });
  $("importInput").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    $("backupMenu").hidden = true;
    if (!f) return;
    if (!confirm("Yedekteki parçalar eklenecek. Aynı parça varsa yedekteki sürümle değiştirilecek. Devam?")) return;
    try { const n = await Tracks.importFile(f); alert(`${n} parça geri yüklendi.`); showList(); }
    catch (err) { alert(err.message); }
  });

  // ---------- EDİTÖR ----------
  const saveEl = $("saveState");
  let timer = null;

  async function save() {
    if (!track) return;
    track.updatedAt = Date.now();
    await DB.put("tracks", track);
    saveEl.textContent = "Kaydedildi";
  }
  function changed() {
    $("emptyHint").hidden = track.sections.length > 0;
    saveEl.textContent = "…";
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; save(); }, 600);
  }
  // Bekleyen kaydı hemen yaz (sayfadan çıkarken)
  async function flush() {
    if (timer) { clearTimeout(timer); timer = null; await save(); }
  }

  async function showEditor(id) {
    await flush();
    const raw = await DB.get("tracks", id);
    if (!raw) { location.hash = "#/"; return; }
    track = Tracks.normalize(raw);
    listView.hidden = true; editorView.hidden = false;
    $("trackMenu").hidden = true; $("addMenu").hidden = true;
    saveEl.textContent = "";
    $("trackName").value = track.name;
    $("genreSel").value = track.genre;
    $("bpmInput").value = track.bpm;
    $("stageSel").value = track.stage;
    Editor.mount($("sections"), $("sectionTpl"), track, changed);
    $("emptyHint").hidden = track.sections.length > 0;
    window.scrollTo(0, 0);
  }

  $("stageSel").innerHTML = Tracks.STAGES.map((s) => `<option>${s}</option>`).join("");
  $("trackName").addEventListener("input", (e) => { track.name = e.target.value; changed(); });
  $("genreSel").addEventListener("change", (e) => { track.genre = e.target.value; changed(); });
  $("stageSel").addEventListener("change", (e) => { track.stage = e.target.value; changed(); });
  $("bpmInput").addEventListener("input", (e) => {
    const v = parseInt(e.target.value, 10);
    if (v >= 40 && v <= 250) { track.bpm = v; changed(); }
  });

  $("backBtn").addEventListener("click", () => {
    if (history.length > 1 && location.hash.startsWith("#/t/")) history.back();
    else location.hash = "#/";
  });
  $("trackMenuBtn").addEventListener("click", () => { $("trackMenu").hidden = !$("trackMenu").hidden; });
  $("deleteTrackBtn").addEventListener("click", async () => {
    if (!confirm(`"${track.name || "İsimsiz parça"}" silinsin mi? Bu geri alınamaz.`)) return;
    clearTimeout(timer); timer = null;
    await DB.del("tracks", track.id);
    track = null;
    location.hash = "#/";
  });

  const menu = $("addMenu");
  $("addBtn").addEventListener("click", () => { menu.hidden = !menu.hidden; });
  menu.addEventListener("click", (e) => {
    const t = e.target.closest("button")?.dataset.type;
    if (!t) return;
    menu.hidden = true;
    Editor.add(t);
  });

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => track && Editor.rerenderAll(), 150); });
  // Uygulama arka plana geçince bekleyen kaydı yaz
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  // ---------- YÖNLENDİRME ----------
  function route() {
    const m = location.hash.match(/^#\/t\/(.+)$/);
    if (m) showEditor(decodeURIComponent(m[1])); else showList();
  }
  window.addEventListener("hashchange", route);
  route();

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();
