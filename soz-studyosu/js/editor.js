// Söz editörü: bölüm blokları, hece sayacı, sürükleyerek sıralama.
const Editor = (() => {
  const TYPES = ["Intro", "Hook", "Verse", "Bridge", "Outro"];
  let root, tpl, track, onChange;

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function mount(container, template, t, changed) {
    root = container; tpl = template; track = t; onChange = changed;
    root.innerHTML = "";
    track.sections.forEach((s) => root.appendChild(build(s)));
  }

  function build(sec) {
    const el = tpl.content.firstElementChild.cloneNode(true);
    el.dataset.id = sec.id;
    const sel = el.querySelector(".section-type");
    const ta = el.querySelector(".lyrics");
    sel.value = TYPES.includes(sec.type) ? sec.type : "Verse";
    ta.value = sec.text || "";

    sel.addEventListener("change", () => { sec.type = sel.value; onChange(); });
    ta.addEventListener("input", () => { sec.text = ta.value; render(el, sec); onChange(); });
    el.querySelector(".section-del").addEventListener("click", () => {
      if (sec.text.trim() && !confirm(`${sec.type} bölümü silinsin mi?`)) return;
      track.sections = track.sections.filter((s) => s !== sec);
      el.remove(); onChange();
    });
    setupDrag(el, el.querySelector(".drag-handle"));
    // Genişlik değişince satır kaymaları yeniden hesaplansın
    requestAnimationFrame(() => render(el, sec));
    return el;
  }

  // Arka plan katmanını ve hece sayılarını çizer
  function render(el, sec) {
    const ta = el.querySelector(".lyrics");
    const bd = el.querySelector(".backdrop");
    const lines = ta.value.split("\n");
    const counts = lines.map(Syllable.count);
    const off = Syllable.outliers(counts);
    bd.innerHTML = lines.map((ln, i) =>
      `<div class="row${off[i] ? " off" : ""}">${ln ? esc(ln) : "\u200b"}${counts[i] ? `<span class="syl">${counts[i]}</span>` : ""}</div>`
    ).join("");
    ta.style.height = "auto";
    ta.style.height = ta.scrollHeight + "px";
    const filled = lines.filter((l) => l.trim()).length;
    const total = counts.reduce((a, b) => a + b, 0);
    el.querySelector(".section-stats").textContent = filled ? `${filled} satır · ${total} hece` : "";
  }

  function rerenderAll() {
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

  // Dokunmatik uyumlu sürükle-bırak (iPhone'da HTML5 sürükleme çalışmadığı için elle)
  function setupDrag(el, handle) {
    let startY = 0, dy = 0;

    // Bölüm DOM'da yer değiştirince "pointer capture" kayboluyor;
    // bu yüzden hareketi tüm pencereden dinliyoruz.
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

  return { mount, add, rerenderAll };
})();
