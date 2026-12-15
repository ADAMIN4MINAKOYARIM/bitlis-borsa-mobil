// Telefon sayfası için arka uç: alarmlar gizli GitHub deposundaki alarms.json'da durur.
// Hisse fiyatları bilgisayarın/bulutun yayınladığı gizli ntfy kanalından, kripto fiyatları Binance'ten okunur.
// Anahtar (token) yalnızca bu telefonun tarayıcısında saklanır.
document.body.classList.remove("popup");
document.body.classList.add("mobile");
const store = {
  get token() { return localStorage.getItem("bb_token") || ""; },
  get repo() { return localStorage.getItem("bb_repo") || ""; },
  get hb() { return localStorage.getItem("bb_hb") || ""; },
};
(function readHash() {   // ilk açılışta bağlantıdaki #r=...&h=... bilgilerini sakla, adresten sil
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("r")) localStorage.setItem("bb_repo", h.get("r"));
  if (h.get("h")) localStorage.setItem("bb_hb", h.get("h"));
  if (location.hash) history.replaceState(null, "", location.pathname);
})();

const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
const b64enc = (s) => { const b = new TextEncoder().encode(s); let x = ""; for (const c of b) x += String.fromCharCode(c); return btoa(x); };
let sha = null, raw = [];

async function gh(method, body) {
  const r = await fetch(`https://api.github.com/repos/${store.repo}/contents/alarms.json`, {
    method, cache: "no-store",
    headers: { Authorization: "Bearer " + store.token, Accept: "application/vnd.github+json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body && JSON.stringify(body),
  });
  if (r.status === 401) throw new Error("GitHub anahtarı geçersiz ya da süresi dolmuş.");
  if (r.status === 404) throw new Error("Depo bulunamadı ya da anahtarın bu depoya izni yok.");
  if (r.status === 409 || r.status === 422) { const e = new Error("çakışma"); e.conflict = true; throw e; }
  if (!r.ok) throw new Error("GitHub hatası: " + r.status);
  return r.json();
}
async function fetchAll() {
  const j = await gh("GET");
  sha = j.sha;
  raw = JSON.parse(b64dec(j.content) || "[]");
  return raw;
}
const visible = () => raw.filter((a) => !a.deleted);

// Bilgisayar/bulut fiyat yayını: { yahooSembol: fiyat }
let broadcastPrices = {}, broadcastTime = 0;
async function fetchBroadcast() {
  if (!store.hb) return;
  try {
    const t = await (await fetch(`https://ntfy.sh/${store.hb}/json?poll=1&since=6h`, { cache: "no-store" })).text();
    for (const line of t.split("\n").filter(Boolean)) {
      const m = JSON.parse(line);
      if (m.event !== "message") continue;
      try { const d = JSON.parse(m.message); if (d.t >= broadcastTime) { broadcastTime = d.t; Object.assign(broadcastPrices, d.p); } } catch {}
    }
  } catch {}
}
function withPrices() {
  return visible().map((a) => {
    const p = broadcastPrices[a.yahoo];
    return p != null && broadcastTime > (a.checked || 0) ? { ...a, price: p, checked: broadcastTime } : a;
  });
}
// Değişikliği uygula ve kaydet; biri araya girdiyse (PC/bulut) tazeleyip tekrar dene
async function change(fn, message) {
  for (let i = 0; i < 4; i++) {
    await fetchAll();
    fn(raw);
    try {
      const j = await gh("PUT", { message: "Telefon: " + message, sha, content: b64enc(JSON.stringify(raw, null, 1)) });
      sha = j.content.sha;
      return withPrices();
    } catch (e) { if (!e.conflict) throw e; }
  }
  throw new Error("Kaydedilemedi, tekrar dene.");
}
async function cryptoPrice(sym) {
  try { const r = await fetch("https://api.binance.com/api/v3/ticker/price?symbol=" + sym + "USDT"); if (r.ok) return Number((await r.json()).price); } catch {}
  return null;
}

const B = {
  canResolve: false,
  liveEvery: 45000,
  voiceHint: "Ses tanıma bu tarayıcıda yok: klavyedeki mikrofon tuşuyla söyleyebilirsin.",
  async init() {
    $("settings").hidden = false;
    $("logout").onclick = () => { if (confirm("Bu telefondaki GitHub anahtarı silinsin mi?")) { localStorage.removeItem("bb_token"); location.reload(); } };
    if (store.token && store.repo) {
      try { await fetchAll(); $("conn").textContent = "bağlı"; return true; }
      catch (e) { toast(e.message); }
    }
    setup();
    return false;
  },
  async list() { await fetchBroadcast(); return withPrices(); },
  async live() { await Promise.all([fetchAll(), fetchBroadcast()]); return withPrices(); },
  refresh() { return this.live(); },
  async add(c) {
    let price = null, currency = "", market = c.market;
    if (market === "CRYPTO") { price = await cryptoPrice(c.symbol); currency = "USD"; }
    else {
      const known = visible().find((a) => a.symbol === c.symbol && a.yahoo);
      if (known) { market = known.market; price = broadcastPrices[known.yahoo] ?? known.price; currency = known.currency; }
    }
    const direction = c.direction !== "auto" ? c.direction : price ? (c.target >= price ? "above" : "below") : "auto";
    const a = {
      id: Math.random().toString(16).slice(2, 12), symbol: c.symbol, market, target: c.target, direction, rev: 0,
      created: Math.floor(Date.now() / 1000), triggered: null, by: "telefon",
      ...(market === "CRYPTO" ? { yahoo: c.symbol + "-USD", currency: "USD", price, checked: price ? Math.floor(Date.now() / 1000) : undefined } : {}),
      ...(price && market !== "CRYPTO" ? { price, currency } : {}),
    };
    return change((list) => list.push(a), `${c.symbol} ${c.target}`);
  },
  remove(id) {
    return change((list) => { const a = list.find((x) => x.id === id); if (a) { a.deleted = Math.floor(Date.now() / 1000); a.rev = (a.rev || 0) + 1; } }, "sil");
  },
  rearm(id) {
    return change((list) => {
      const a = list.find((x) => x.id === id);
      if (a) { a.triggered = null; delete a.by; a.rev = (a.rev || 0) + 1; a.direction = a.target >= (a.price || 0) ? "above" : "below"; }
    }, "yeniden kur");
  },
  async quote(symbol, market) {
    if (market === "CRYPTO") { const p = await cryptoPrice(symbol); return p ? { price: p, currency: "USD", name: symbol + " / USD" } : null; }
    const a = visible().find((x) => x.symbol === symbol);
    return a && a.price ? { price: broadcastPrices[a.yahoo] ?? a.price, currency: a.currency, name: a.name } : null;
  },
  openChart(url) { window.open(url, "_blank", "noopener"); },
};

function setup() {
  $("setup").hidden = false;
  $("main").hidden = true;
  $("track").hidden = true;
  const repo = store.repo || "";
  $("reponame").textContent = repo.split("/")[1] || "bitlis-borsa-bulut";
  $("repobox").hidden = !!repo;
  $("tokenlink").href = "https://github.com/settings/personal-access-tokens/new?name=Bitlis%20Borsa%20telefon&description=Bitlis%20Borsa%20telefon%20sayfasi&expires_in=none&contents=write";
  $("connect").onclick = async () => {
    const t = $("token").value.trim(), r = repo || $("repo").value.trim();
    if (!t || !r.includes("/")) { $("setupnote").textContent = "Anahtarı (ve depoyu) yaz."; return; }
    localStorage.setItem("bb_token", t); localStorage.setItem("bb_repo", r);
    $("setupnote").textContent = "Bağlanıyor…";
    try { await fetchAll(); location.reload(); }
    catch (e) { localStorage.removeItem("bb_token"); $("setupnote").textContent = e.message; }
  };
}
