// Lyric Studio: parça listesi, editör, beat, kafiye paneli arasındaki bağlantılar.
(() => {
  const $ = (id) => document.getElementById(id);
  const listView = $("listView"), editorView = $("editorView");
  let track = null, filter = localStorage.getItem("soz.filter") || "";
  let cur = null; // imlecin olduğu satır

  // ---------- LİSTE ----------
  async function showList() {
    await flush();
    track = null; cur = null;
    Player.load(null);
    Finder.close();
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
  $("exportBtn").addEventListener("click", async () => { $("backupMenu").hidden = true; await Tracks.exportAll(); });
  $("importInput").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    $("backupMenu").hidden = true;
    if (!f) return;
    if (!confirm("Yedekteki parçalar eklenecek. Aynı parça varsa yedekteki sürümle değiştirilecek. Devam?")) return;
    try { const n = await Tracks.importFile(f); alert(`${n} parça geri yüklendi.`); showList(); }
    catch (err) { alert(err.message); }
  });
  $("aiSettingsBtn").addEventListener("click", () => {
    $("backupMenu").hidden = true;
    const now = localStorage.getItem("soz.workerUrl") || "";
    const v = prompt("Cloudflare Worker adresini yapıştır (https://… ile başlar). Silmek için boş bırak.", now);
    if (v === null) return;
    const t = v.trim();
    if (t && !/^https:\/\/\S+$/.test(t)) { alert("Adres https:// ile başlamalı."); return; }
    if (t) localStorage.setItem("soz.workerUrl", t); else localStorage.removeItem("soz.workerUrl");
    alert(t ? "AI ayarı kaydedildi." : "AI ayarı silindi.");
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
    if (!track) return;
    $("emptyHint").hidden = track.sections.length > 0;
    saveEl.textContent = "…";
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; save(); }, 600);
  }
  async function flush() { if (timer) { clearTimeout(timer); timer = null; await save(); } }

  async function showEditor(id) {
    await flush();
    const raw = await DB.get("tracks", id);
    if (!raw) { location.hash = "#/"; return; }
    track = Tracks.normalize(raw);
    cur = null;
    listView.hidden = true; editorView.hidden = false;
    $("trackMenu").hidden = true; $("addMenu").hidden = true; $("lineTools").hidden = true;
    saveEl.textContent = "";
    $("trackName").value = track.name;
    $("genreSel").value = track.genre;
    $("bpmInput").value = track.bpm;
    $("stageSel").value = track.stage;
    $("rhymeToggle").classList.toggle("on", Editor.rhymesOn);
    Editor.mount($("sections"), $("sectionTpl"), track, changed, onCaret);
    $("emptyHint").hidden = track.sections.length > 0;
    await loadBeat();
    window.scrollTo(0, 0);
    LocalRhymes.load(); // kelime listesini arka planda hazırla
  }

  $("stageSel").innerHTML = Tracks.STAGES.map((s) => `<option>${s}</option>`).join("");
  $("trackName").addEventListener("input", (e) => { track.name = e.target.value; changed(); });
  $("genreSel").addEventListener("change", (e) => { track.genre = e.target.value; changed(); });
  $("stageSel").addEventListener("change", (e) => { track.stage = e.target.value; changed(); });
  $("bpmInput").addEventListener("input", (e) => {
    const v = parseInt(e.target.value, 10);
    if (v >= 40 && v <= 250) { track.bpm = v; changed(); Editor.rerenderAll(); }
  });
  $("rhymeToggle").addEventListener("click", () => {
    Editor.setRhymes(!Editor.rhymesOn);
    $("rhymeToggle").classList.toggle("on", Editor.rhymesOn);
  });

  $("backBtn").addEventListener("click", () => {
    if (history.length > 1 && location.hash.startsWith("#/t/")) history.back();
    else location.hash = "#/";
  });
  $("trackMenuBtn").addEventListener("click", () => { $("trackMenu").hidden = !$("trackMenu").hidden; });
  $("deleteTrackBtn").addEventListener("click", async () => {
    if (!confirm(`"${track.name || "İsimsiz parça"}" silinsin mi? Bu geri alınamaz.`)) return;
    clearTimeout(timer); timer = null;
    if (track.beatId) await DB.del("beats", track.beatId);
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

  // ---------- BEAT ----------
  async function loadBeat() {
    const beat = await Player.load(track.beatId);
    if (track.beatId && !beat) { track.beatId = null; changed(); }
    $("player").hidden = !beat;
    $("beatQuick").hidden = !!beat;
    $("removeBeatBtn").hidden = !beat;
    updateLineTools();
  }
  async function onBeatFile(e) {
    const f = e.target.files[0];
    e.target.value = "";
    $("trackMenu").hidden = true;
    if (!f || !track) return;
    if (f.size > 80 * 1024 * 1024) { alert("Dosya çok büyük (en fazla 80 MB)."); return; }
    try {
      const old = track.beatId;
      track.beatId = await Player.save(f);
      if (old) await DB.del("beats", old);
      if (track.stage === "Fikir") { track.stage = "Beat"; $("stageSel").value = "Beat"; }
      changed(); await flush();
      await loadBeat();
    } catch (err) {
      alert("Beat kaydedilemedi. Telefonda yer kalmamış olabilir.");
    }
  }
  $("beatInput").addEventListener("change", onBeatFile);
  $("beatInput2").addEventListener("change", onBeatFile);
  $("removeBeatBtn").addEventListener("click", async () => {
    $("trackMenu").hidden = true;
    if (!track.beatId || !confirm("Beat bu parçadan kaldırılsın mı?")) return;
    await DB.del("beats", track.beatId);
    track.beatId = null; changed();
    await loadBeat();
  });
  Player.init($("player"), () => {});

  // ---------- SATIR ARAÇLARI ----------
  function onCaret(info) {
    const prev = cur;
    cur = info;
    // Zaman işareti olan bir satıra dokununca beat oradan başlasın
    const lineChanged = !prev || prev.sec !== info.sec || prev.lineIndex !== info.lineIndex;
    if (info.tapped && lineChanged && Player.loaded) {
      const t = Editor.meta(info.sec, info.line).t;
      if (t != null) Player.playFrom(t);
    }
    // Bir kelime seçilince (uzun bas / çift dokun) kafiye paneli direkt açılır
    if (info.selectedWord && info.word) openFinder();
    updateLineTools();
  }

  function updateLineTools() {
    const lt = $("lineTools");
    if (!cur || !track || !cur.line.trim()) { lt.hidden = true; return; }
    lt.hidden = false;
    const m = Editor.meta(cur.sec, cur.line);
    const bars = m.bars == null ? 1 : m.bars;
    $("ltBars").textContent = `${String(bars).replace(".", ",")} bar`;
    $("ltWord").querySelector("span").textContent = cur.word || "kelime seç";
    $("ltWord").disabled = !cur.word;
    $("ltMark").hidden = !Player.loaded;
    const j = $("ltJump");
    j.hidden = !(Player.loaded && m.t != null);
    if (m.t != null) j.textContent = `▶ ${Player.fmt(m.t)}`;
  }

  // Butonlara basınca klavye kapanmasın (kafiye butonu hariç)
  ["ltBarMinus", "ltBarPlus", "ltMark", "ltJump"].forEach((id) =>
    $(id).addEventListener("pointerdown", (e) => e.preventDefault()));

  const BAR_STEPS = [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8];
  function stepBars(dir) {
    if (!cur) return;
    const now = Editor.barsOf(cur.sec, cur.line);
    let i = BAR_STEPS.findIndex((b) => b >= now);
    if (i < 0) i = BAR_STEPS.length - 1;
    if (BAR_STEPS[i] !== now && dir < 0) i++;
    const next = BAR_STEPS[Math.max(0, Math.min(BAR_STEPS.length - 1, i + dir))];
    Editor.updateLine(cur.sec, cur.line, { bars: next === 1 ? null : next });
    updateLineTools();
  }
  $("ltBarMinus").addEventListener("click", () => stepBars(-1));
  $("ltBarPlus").addEventListener("click", () => stepBars(1));
  $("ltMark").addEventListener("click", () => {
    if (!cur || !Player.loaded) return;
    Editor.updateLine(cur.sec, cur.line, { t: Math.round(Player.time * 100) / 100 });
    updateLineTools();
    $("ltMark").classList.add("done"); setTimeout(() => $("ltMark").classList.remove("done"), 600);
  });
  $("ltJump").addEventListener("click", () => {
    const t = cur && Editor.meta(cur.sec, cur.line).t;
    if (t != null) Player.playFrom(t);
  });

  // ---------- KAFİYE PANELİ ----------
  function openFinder() {
    if (!cur || !cur.word) return;
    const lines = cur.sec.text.split("\n");
    Finder.open({
      word: cur.word,
      line: cur.line,
      syllables: Syllable.count(cur.line),
      context: lines.filter((_, i) => i !== cur.lineIndex).join("\n"),
      genre: track.genre,
    });
    cur.ta.blur();
  }
  $("ltWord").addEventListener("click", openFinder);

  // Öneriye dokununca: imlecin olduğu kelimenin hemen arkasına ekle
  Finder.init($("finder"), (word) => {
    if (!cur) return;
    const ta = cur.ta;
    let pos = cur.pos;
    const before = ta.value.slice(0, pos);
    const lineStart = before.lastIndexOf("\n") + 1;
    let lineEnd = ta.value.indexOf("\n", pos); if (lineEnd < 0) lineEnd = ta.value.length;
    const tok = Rhyme.wordAt(ta.value.slice(lineStart, lineEnd), pos - lineStart);
    if (tok) pos = lineStart + tok.e;
    const np = Editor.insertAt(ta, pos, word);
    cur.pos = np;
    ta.setSelectionRange(np, np);
  });

  // ---------- KLAVYE ----------
  // iPhone'da klavye açılınca alt çubuk klavyenin üstüne çıksın
  const bars = document.querySelectorAll(".bottombar");
  function placeBars() {
    const vv = window.visualViewport;
    if (!vv) return;
    const off = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.body.classList.toggle("kb", off > 80);
    bars.forEach((b) => { b.style.transform = off > 80 ? `translateY(${-off}px)` : ""; });
  }
  window.visualViewport?.addEventListener("resize", placeBars);
  window.visualViewport?.addEventListener("scroll", placeBars);

  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => track && Editor.rerenderAll(), 150); });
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
