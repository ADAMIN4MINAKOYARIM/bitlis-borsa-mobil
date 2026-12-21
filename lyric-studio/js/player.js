// Beat oynatıcı: dosya cihazda (IndexedDB) saklanır. Oynat/durdur, loop aralığı, satır zaman işaretleri.
const Player = (() => {
  const audio = new Audio();
  audio.preload = "auto";
  let el, url = null, loopA = null, loopB = null, loopOn = false, raf = 0, onState = () => {};

  const fmt = (t) => !isFinite(t) ? "0:00" : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

  function init(root, stateCb) {
    el = root; onState = stateCb || onState;
    const $ = (s) => el.querySelector(s);
    $(".pl-play").addEventListener("click", toggle);
    $(".pl-seek").addEventListener("input", (e) => { audio.currentTime = (e.target.value / 1000) * (audio.duration || 0); paint(); });
    $(".pl-a").addEventListener("click", () => { loopA = audio.currentTime; if (loopB != null && loopB <= loopA) loopB = null; loopOn = loopB != null; paint(); });
    $(".pl-b").addEventListener("click", () => { loopB = audio.currentTime; if (loopA == null || loopA >= loopB) loopA = 0; loopOn = true; paint(); });
    $(".pl-loop").addEventListener("click", () => {
      if (loopA == null && loopB == null) return;
      if (loopOn) { loopOn = false; loopA = loopB = null; } else loopOn = true;
      paint();
    });
    audio.addEventListener("loadedmetadata", paint);
    audio.addEventListener("play", () => { tick(); paint(); });
    audio.addEventListener("pause", () => { cancelAnimationFrame(raf); paint(); });
    audio.addEventListener("ended", paint);
  }

  function tick() {
    if (loopOn && loopB != null && audio.currentTime >= loopB) audio.currentTime = loopA || 0;
    paint();
    raf = requestAnimationFrame(tick);
  }

  function paint() {
    if (!el) return;
    const d = audio.duration || 0, t = audio.currentTime;
    el.querySelector(".pl-play").textContent = audio.paused ? "▶" : "❚❚";
    el.querySelector(".pl-time").textContent = `${fmt(t)} / ${fmt(d)}`;
    const seek = el.querySelector(".pl-seek");
    if (document.activeElement !== seek) seek.value = d ? Math.round((t / d) * 1000) : 0;
    el.querySelector(".pl-a").classList.toggle("on", loopA != null && loopOn);
    el.querySelector(".pl-b").classList.toggle("on", loopB != null && loopOn);
    el.querySelector(".pl-loop").classList.toggle("on", loopOn);
    el.querySelector(".pl-loop").textContent = loopOn ? `⟲ ${fmt(loopA || 0)}–${fmt(loopB)}` : "⟲ Loop";
    const range = el.querySelector(".pl-range");
    if (loopOn && d) { range.hidden = false; range.style.left = `${((loopA || 0) / d) * 100}%`; range.style.width = `${((loopB - (loopA || 0)) / d) * 100}%`; }
    else range.hidden = true;
    onState();
  }

  function toggle() { if (!url) return; audio.paused ? audio.play().catch(() => {}) : audio.pause(); }

  // Parçanın beat'ini yükle (yoksa boşalt)
  async function load(beatId) {
    audio.pause();
    if (url) { URL.revokeObjectURL(url); url = null; }
    loopA = loopB = null; loopOn = false;
    audio.removeAttribute("src");
    if (!beatId) { paint(); return null; }
    const beat = await DB.get("beats", beatId);
    if (!beat) { paint(); return null; }
    url = URL.createObjectURL(beat.blob);
    audio.src = url;
    audio.load();
    paint();
    return beat;
  }

  async function save(file) {
    const id = uid();
    await DB.put("beats", { id, name: file.name, type: file.type, blob: file, addedAt: Date.now() });
    return id;
  }

  function playFrom(t) {
    if (!url) return;
    audio.currentTime = t;
    audio.play().catch(() => {});
  }

  return {
    init, load, save, playFrom, toggle,
    get loaded() { return !!url; },
    get time() { return audio.currentTime; },
    get playing() { return !audio.paused; },
    fmt,
  };
})();
