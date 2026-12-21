// Söz editörü: bölüm blokları, hece sayacı, kafiye renkleri, bar sayacı, sürükle-bırak.
const Editor = (() => {
  const TYPES = ["Intro", "Hook", "Verse", "Bridge", "Outro"];
  let root, tpl, track, onChange, onCaret;
  let showRhymes = localStorage.getItem("soz.rhymes") !== "0";

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lineKey = (s) => s.trim();

  // Satır bilgisi (bar sayısı, zaman işareti) satırın metnine bağlı saklanır
  function meta(sec, line) { return (sec.lineMeta && sec.lineMeta[lineKey(line)]) || {}; }
  function setMeta(sec, line, patch) {
    const k = lineKey(line);
    if (!k) return;
    sec.lineMeta = sec.lineMeta || {};
    const m = { ...(sec.lineMeta[k] || {}), ...patch };
    Object.keys(m).forEach((x) => m[x] == null && delete m[x]);
    if (Object.keys(m).length) sec.lineMeta[k] = m; else delete sec.lineMeta[k];
  }
  // Bir satır düzenlenince bar / zaman bilgisi yeni metne taşınsın.
  // Satır sayısı aynıysa değişen satırlar sırayla eşlenir; bir satır eklenip silindiyse
  // değişmeyen satırlar zaten aynı metinle bulunur.
  function carryMeta(sec, oldText, newText) {
    if (!sec.lineMeta) return;
    const a = oldText.split("\n"), b = newText.split("\n");
    if (a.length !== b.length) return;
    for (let i = 0; i < a.length; i++) {
      const ka = lineKey(a[i]), kb = lineKey(b[i]);
      if (ka === kb || !ka || !kb || !sec.lineMeta[ka] || sec.lineMeta[kb]) continue;
      sec.lineMeta[kb] = sec.lineMeta[ka];
      if (!b.some((l) => lineKey(l) === ka)) delete sec.lineMeta[ka];
    }
  }
  function barsOf(sec, line) { const b = meta(sec, line).bars; return b == null ? 1 : b; }

  function sectionBars(sec) {
    return (sec.text || "").split("\n").filter((l) => l.trim()).reduce((a, l) => a + barsOf(sec, l), 0);
  }
  const secPerBar = () => (4 * 60) / (track.bpm || 140);
  const fmtSec = (s) => s < 60 ? `${s.toFixed(1).replace(".", ",")} sn` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const fmtBars = (b) => String(Math.round(b * 100) / 100).replace(".", ",");

  function mount(container, template, t, changed, caret) {
    root = container; tpl = template; track = t; onChange = changed; onCaret = caret;
    root.innerHTML = "";
    track.sections.forEach((s) => root.appendChild(build(s)));
    updateTotals();
  }

  function build(sec) {
    const el = tpl.content.firstElementChild.cloneNode(true);
    el.dataset.id = sec.id;
    const sel = el.querySelector(".section-type");
    const ta = el.querySelector(".lyrics");
    sel.value = TYPES.includes(sec.type) ? sec.type : "Verse";
    ta.value = sec.text || "";

    sel.addEventListener("change", () => { sec.type = sel.value; onChange(); });
    ta.addEventListener("input", () => {
      carryMeta(sec, sec.text || "", ta.value);
      sec.text = ta.value; render(el, sec); onChange(); caretMoved(el, sec, false);
    });
    // Dokunma / imleç hareketi: hangi satır ve kelimede olduğunu bildir
    ta.addEventListener("click", () => caretMoved(el, sec, true));
    ta.addEventListener("keyup", (e) => { if (e.key.startsWith("Arrow")) caretMoved(el, sec, false); });
    ta.addEventListener("focus", () => caretMoved(el, sec, false));
    ta.addEventListener("select", () => caretMoved(el, sec, false));
    el.querySelector(".section-del").addEventListener("click", () => {
      if (sec.text.trim() && !confirm(`${sec.type} bölümü silinsin mi?`)) return;
      track.sections = track.sections.filter((s) => s !== sec);
      el.remove(); onChange(); updateTotals();
    });
    setupDrag(el, el.querySelector(".drag-handle"));
    requestAnimationFrame(() => render(el, sec));
    return el;
  }

  function caretInfo(ta) {
    const pos = ta.selectionStart, end = ta.selectionEnd;
    const before = ta.value.slice(0, pos);
    const lineIndex = before.split("\n").length - 1;
    const lineStart = before.lastIndexOf("\n") + 1;
    let lineEnd = ta.value.indexOf("\n", pos); if (lineEnd < 0) lineEnd = ta.value.length;
    const line = ta.value.slice(lineStart, lineEnd);
    const selected = end > pos ? ta.value.slice(pos, end).trim() : "";
    const tok = Rhyme.wordAt(line, pos - lineStart);
    return { pos, lineIndex, lineStart, line, word: selected && !/\s/.test(selected) ? selected : tok ? tok.w : "", selectedWord: !!selected && !/\s/.test(selected) };
  }

  function caretMoved(el, sec, tapped) {
    const ta = el.querySelector(".lyrics");
    if (document.activeElement !== ta) return;
    onCaret && onCaret({ sec, el, ta, tapped, ...caretInfo(ta) });
  }

  // Arka plan katmanı: kafiye renkleri, hece sayısı, bar, zaman işareti
  function render(el, sec) {
    const ta = el.querySelector(".lyrics");
    const bd = el.querySelector(".backdrop");
    const lines = ta.value.split("\n");
    const counts = lines.map(Syllable.count);
    const off = Syllable.outliers(counts);
    const marks = showRhymes ? Rhyme.analyze(lines) : lines.map(() => []);
    bd.innerHTML = lines.map((ln, i) => {
      let html = "", p = 0;
      for (const m of marks[i]) {
        html += esc(ln.slice(p, m.s)) + `<span class="rh c${m.color}${m.end ? " end" : ""}">${esc(ln.slice(m.s, m.e))}</span>`;
        p = m.e;
      }
      html += esc(ln.slice(p));
      const md = ln.trim() ? meta(sec, ln) : {};
      const side = counts[i]
        ? `<span class="syl">${counts[i]}${md.bars != null && md.bars !== 1 ? `<em>×${fmtBars(md.bars)}</em>` : ""}${md.t != null ? `<b class="tm">●</b>` : ""}</span>` : "";
      return `<div class="row${off[i] ? " off" : ""}">${html || "\u200b"}${side}</div>`;
    }).join("");
    ta.style.height = "auto";
    ta.style.height = ta.scrollHeight + "px";
    const filled = lines.filter((l) => l.trim()).length;
    const bars = sectionBars(sec);
    el.querySelector(".section-stats").textContent = filled ? `${fmtBars(bars)} bar · ${fmtSec(bars * secPerBar())}` : "";
    updateTotals();
  }

  function updateTotals() {
    const el = document.getElementById("totals");
    if (!el || !track) return;
    const bars = track.sections.reduce((a, s) => a + sectionBars(s), 0);
    el.textContent = bars ? `Toplam ${fmtBars(bars)} bar · ${fmtSec(bars * secPerBar())}` : "";
  }

  function rerenderAll() {
    if (!root) return;
    root.querySelectorAll(".section").forEach((el) => {
      const sec = track.sections.find((s) => s.id === el.dataset.id);
      if (sec) render(el, sec);
    });
  }

  function add(type) {
    const sec = { id: uid(), type, text: "" };
    track.sections.push(sec);
    const el = build(sec);
    root.appendChild(el);
    onChange();
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => el.querySelector(".lyrics").focus(), 250);
  }

  function setRhymes(on) { showRhymes = on; localStorage.setItem("soz.rhymes", on ? "1" : "0"); rerenderAll(); }

  // Bir satırın bar sayısını / zaman işaretini değiştir
  function updateLine(sec, line, patch) {
    setMeta(sec, line, patch);
    const el = root.querySelector(`.section[data-id="${sec.id}"]`);
    if (el) render(el, sec);
    onChange();
  }

  // İmlecin olduğu yere metin ekle
  function insertAt(ta, pos, text) {
    const v = ta.value;
    const needSpaceBefore = pos > 0 && !/\s/.test(v[pos - 1]);
    const needSpaceAfter = pos < v.length && !/\s/.test(v[pos]);
    const ins = (needSpaceBefore ? " " : "") + text + (needSpaceAfter ? " " : "");
    ta.value = v.slice(0, pos) + ins + v.slice(pos);
    const np = pos + ins.length;
    ta.dispatchEvent(new Event("input"));
    return np;
  }

  function setupDrag(el, handle) {
    let startY = 0, dy = 0;
    // Bölüm DOM'da yer değiştirince "pointer capture" kayboluyor; hareketi pencereden dinliyoruz.
    const move = (e) => {
      e.preventDefault();
      dy = e.clientY - startY;
      const prev = el.previousElementSibling, next = el.nextElementSibling;
      if (dy < 0 && prev && dy < -prev.offsetHeight / 2) {
        root.insertBefore(el, prev);
        startY -= prev.offsetHeight + 12; dy = e.clientY - startY;
      } else if (dy > 0 && next && dy > next.offsetHeight / 2) {
        root.insertBefore(next, el);
        startY += next.offsetHeight + 12; dy = e.clientY - startY;
      }
      el.style.transform = `translateY(${dy}px)`;
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      el.classList.remove("dragging");
      el.style.transform = "";
      const order = [...root.children].map((c) => c.dataset.id);
      track.sections.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      onChange();
    };
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      startY = e.clientY; dy = 0;
      el.classList.add("dragging");
      document.activeElement?.blur();
      window.addEventListener("pointermove", move, { passive: false });
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    });
  }

  return { mount, add, rerenderAll, setRhymes, get rhymesOn() { return showRhymes; }, meta, barsOf, updateLine, insertAt, updateTotals };
})();
