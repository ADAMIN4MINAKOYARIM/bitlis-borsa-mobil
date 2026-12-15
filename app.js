// Bitlis Borsa ortak arayüz: Opera paneli ve telefon sayfası aynı kodu kullanır.
// "B" (backend) her ortamda farklıdır: backend-opera.js ya da backend-github.js.
const $ = (id) => document.getElementById(id);
const CUR = { TRY: "₺", USD: "$", EUR: "€" };
const state = { alarms: [], prices: {}, last: 0, cmd: null };

function money(v, cur) {
  if (v == null || isNaN(v)) return "—";
  const d = v >= 1000 ? 2 : v >= 1 ? 2 : 6;
  const s = Number(v).toLocaleString("tr-TR", { minimumFractionDigits: v >= 1 ? 2 : 2, maximumFractionDigits: d });
  return s + " " + (CUR[cur] || cur || "");
}
function clock(t) { return new Date(t * 1000).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }); }
function toast(text) {
  const t = $("toast"); t.textContent = text; t.classList.add("show");
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 2600);
}
function priceOf(a) { return state.prices[a.id] ?? a.price; }

const TV_ICON = '<svg class="tv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';

function render() {
  const list = state.alarms.slice();
  $("count").textContent = list.length ? list.length + " alarm · grafiğe dokun" : "";
  const box = $("alarms");
  if (!list.length) {
    box.innerHTML = '<div class="empty">Henüz alarm yok.<br>Yukarıya <b>"bitcoin 40 bin altına"</b> gibi yaz ya da söyle.</div>';
    return;
  }
  const dist = (a) => (priceOf(a) ? Math.abs(a.target - priceOf(a)) / priceOf(a) : 9);
  list.sort((a, b) => (b.triggered ? 1 : 0) - (a.triggered ? 1 : 0) || dist(a) - dist(b));
  const old = new Map([...box.querySelectorAll(".alarm")].map((el) => [el.dataset.id, el]));
  box.textContent = "";
  list.forEach((a, i) => {
    const p = priceOf(a);
    const up = a.direction === "above";
    const el = document.createElement("div");
    el.className = "alarm" + (a.triggered ? " fired" : "") + (!a.direction || a.direction === "auto" ? " pending" : "");
    el.dataset.id = a.id;
    el.dataset.price = p ?? "";
    if (!old.size) el.style.animationDelay = i * 0.04 + "s"; else el.style.animation = "none";
    el.title = "TradingView'de grafiği aç";
    el.innerHTML = `
      <div><div class="sym"></div><div class="name"></div></div>
      <div><div class="price"></div><div class="target"></div></div>
      <div class="bar"><i></i></div>
      <div class="meta"><span class="state"></span></div>`;
    const sym = el.querySelector(".sym");
    sym.textContent = a.symbol;
    const tag = document.createElement("small");
    tag.textContent = { BIST: "BIST", CRYPTO: "KRİPTO", US: "ABD" }[a.market] || "…";
    sym.append(tag);
    sym.insertAdjacentHTML("beforeend", TV_ICON);
    el.querySelector(".name").textContent = a.name || (a.error ? "" : "bilgiler alınıyor…");
    const pe = el.querySelector(".price");
    pe.textContent = money(p, a.currency);
    const prev = old.get(a.id)?.dataset.price;
    if (prev && p && Number(prev) !== p) pe.classList.add(p > Number(prev) ? "flash-up" : "flash-down");
    const te = el.querySelector(".target");
    const arrow = up ? '<span class="up">▲</span>' : a.direction === "below" ? '<span class="down">▼</span>' : "◆";
    te.innerHTML = arrow + " hedef <b></b>";
    te.querySelector("b").textContent = money(a.target, a.currency);
    const pct = p ? ((a.target - p) / p) * 100 : null;
    const progress = a.triggered ? 100 : pct == null ? 0 : Math.max(4, 100 - Math.min(100, Math.abs(pct) * 8));
    requestAnimationFrame(() => (el.querySelector(".bar i").style.width = progress + "%"));
    const st = el.querySelector(".state");
    if (a.error) st.innerHTML = '<span class="err"></span>', (st.firstChild.textContent = a.error);
    else if (a.triggered) st.innerHTML = '<span class="badge">✓ Tetiklendi</span> ' + clock(a.triggered) + (a.by === "bulut" ? " · bulut" : "");
    else if (pct == null || !a.direction || a.direction === "auto") st.textContent = "Bilgisayar ya da bulut tamamlayacak…";
    else st.textContent = (up ? "Yükselmesine " : "Düşmesine ") + "%" + Math.abs(pct).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " kaldı";
    const meta = el.querySelector(".meta");
    if (a.triggered) meta.append(button("Yeniden kur", () => act(B.rearm(a.id), "Yeniden kuruldu")));
    const del = button("Sil", () => act(B.remove(a.id), a.symbol + " silindi"));
    del.className = "del";
    meta.append(del);
    el.addEventListener("click", (e) => { if (!e.target.closest("button")) B.openChart(KOMUT.chartUrl(a)); });
    box.appendChild(el);
  });
}
function button(text, fn) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = (e) => { e.stopPropagation(); fn(); };
  return b;
}
function setAlarms(list) {
  if (!list) return;
  state.alarms = list;
  for (const a of list) if (a.price != null && !(a.id in state.prices)) state.prices[a.id] = a.price;
  for (const a of list) if (a.price != null && a.checked && a.checked * 1000 > (state.priceTime?.[a.id] || 0)) state.prices[a.id] = a.price;
  state.last = Math.max(state.last, ...list.map((a) => a.checked || 0));
  status();
  render();
}
function status() {
  const fresh = state.last && Date.now() / 1000 - state.last < 900;
  $("live-dot").classList.toggle("stale", !fresh);
  $("status").textContent = state.last ? (fresh ? "Canlı · " : "Son fiyat · ") + clock(state.last) : "Fiyat alarmı";
}
async function act(promise, okText) {
  try { setAlarms(await promise); if (okText) toast(okText); }
  catch (e) { toast(e.message || String(e)); }
}

// Kripto fiyatlarını Binance'ten saniyeler içinde güncelle (görüntü için; bildirim kararı Yahoo fiyatıyla verilir)
state.priceTime = {};
async function cryptoTick() {
  const cs = state.alarms.filter((a) => a.market === "CRYPTO" && !a.triggered);
  await Promise.all(cs.map(async (a) => {
    try {
      const r = await fetch("https://api.binance.com/api/v3/ticker/price?symbol=" + a.symbol + "USDT");
      if (!r.ok) return;
      const v = Number((await r.json()).price);
      if (v > 0) { state.prices[a.id] = v; state.priceTime[a.id] = Date.now(); }
    } catch {}
  }));
  if (cs.length) { state.last = Math.max(state.last, Date.now() / 1000); status(); render(); }
}

// Komut çubuğu
function preview() {
  const text = $("cmd").value.trim();
  const pv = $("preview");
  state.cmd = text ? KOMUT.parse(text) : null;
  pv.className = "preview";
  if (!state.cmd) { pv.textContent = "Örnek: bitcoin 40 bin altına · thyao 350 üstüne · aapl 250"; return; }
  if (state.cmd.error) { pv.textContent = state.cmd.error; return; }
  const c = state.cmd;
  pv.innerHTML = "→ <b></b>";
  pv.querySelector("b").textContent = KOMUT.describe(c, (v) => v.toLocaleString("tr-TR"));
  clearTimeout(preview.h);
  if (!c.del) preview.h = setTimeout(async () => {
    const q = await B.quote(c.symbol, c.market).catch(() => null);
    if (state.cmd !== c) return;
    if (q) pv.append(" · şu an " + money(q.price, q.currency) + (q.name ? " · " + q.name : ""));
    else if (B.canResolve) pv.append(" · bulunamadı");
  }, 450);
}
async function submit() {
  preview();
  const c = state.cmd;
  if (!c) return $("cmd").focus();
  if (c.error) return toast(c.error);
  $("send").disabled = true;
  try {
    if (c.del) {
      const ids = state.alarms.filter((a) => a.symbol === c.symbol).map((a) => a.id);
      if (!ids.length) throw new Error(c.symbol + " için alarm yok.");
      let res; for (const id of ids) res = await B.remove(id);
      setAlarms(res); toast(c.symbol + " alarmı silindi");
    } else {
      setAlarms(await B.add(c));
      toast("Alarm kuruldu: " + KOMUT.describe(c, (v) => v.toLocaleString("tr-TR")));
    }
    $("cmd").value = ""; preview();
  } catch (e) {
    $("preview").className = "preview err"; $("preview").textContent = e.message || String(e);
  }
  $("send").disabled = false;
}
let rec = null;
function mic() {
  if (rec) { rec.stop(); return; }
  const base = $("cmd").value;
  rec = KOMUT.listen((text, final) => {
    $("cmd").value = text; preview();
    if (final) { rec.stop(); setTimeout(submit, 600); }
  }, (st, err) => {
    $("mic").classList.toggle("on", st === "start");
    if (st === "error") {
      rec = null; $("mic").classList.remove("on");
      if (err !== "no-speech" && err !== "aborted") toast(B.voiceHint);
      $("cmd").focus();
    }
    if (st === "end") { rec = null; $("mic").classList.remove("on"); }
  });
  if (!rec) { toast(B.voiceHint); $("cmd").value = base; $("cmd").focus(); }
}

async function start() {
  $("cmd").addEventListener("input", preview);
  $("cmd").addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  $("send").onclick = submit;
  $("mic").onclick = mic;
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $("cmd").value = b.textContent; preview(); $("cmd").focus();
  });
  $("refresh").onclick = async () => {
    $("refresh").classList.add("spin");
    await act(B.refresh());
    $("refresh").classList.remove("spin");
  };
  preview();
  const ok = await B.init();
  if (!ok) return;
  setAlarms(await B.list().catch((e) => (toast(e.message), [])));
  const live = async () => { try { setAlarms(await B.live()); } catch (e) { console.warn(e); } };
  live();
  setInterval(live, B.liveEvery || 30000);
  cryptoTick(); setInterval(cryptoTick, 10000);
  setInterval(status, 30000);
}
document.addEventListener("DOMContentLoaded", start);
