// Serbest komut çözücü: "bitcoin 40 bin altına inince", "thyao 350 üstüne çıkınca", "aapl 250 dolar", "eth sil"
// -> { symbol, target, direction: "above"|"below"|"auto", market: "CRYPTO"|"BIST"|"US"|"AUTO", del }
const KOMUT = (() => {
  const CRYPTO_NAMES = { bitcoin: "BTC", btc: "BTC", ethereum: "ETH", etheryum: "ETH", ether: "ETH", eth: "ETH", solana: "SOL",
    ripple: "XRP", dogecoin: "DOGE", doge: "DOGE", cardano: "ADA", litecoin: "LTC", polkadot: "DOT", shiba: "SHIB", pepe: "PEPE",
    toncoin: "TON", chainlink: "LINK", binance: "BNB", tron: "TRX", avalanche: "AVAX" };
  const STOCK_NAMES = { aselsan: ["ASELS", "BIST"], thy: ["THYAO", "BIST"], garanti: ["GARAN", "BIST"], akbank: ["AKBNK", "BIST"],
    koç: ["KCHOL", "BIST"], şişecam: ["SISE", "BIST"], tüpraş: ["TUPRS", "BIST"], bim: ["BIMAS", "BIST"], ereğli: ["EREGL", "BIST"],
    turkcell: ["TCELL", "BIST"], ford: ["FROTO", "BIST"], pegasus: ["PGSUS", "BIST"], yapıkredi: ["YKBNK", "BIST"],
    apple: ["AAPL", "US"], tesla: ["TSLA", "US"], nvidia: ["NVDA", "US"], microsoft: ["MSFT", "US"], amazon: ["AMZN", "US"],
    google: ["GOOGL", "US"], meta: ["META", "US"], netflix: ["NFLX", "US"], amd: ["AMD", "US"] };
  const CRYPTO = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "AVAX", "TRX", "LTC", "DOT", "SHIB", "PEPE", "TON", "LINK", "BNB",
    "USDT", "MATIC", "POL", "NEAR", "APT", "ARB", "OP", "SUI", "ATOM", "FET", "RNDR", "INJ", "WIF", "BONK"]);
  const ONES = { sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9 };
  const TENS = { on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90 };
  const BELOW = /^(alt|düş|in|geril|aşağı|kır)/;
  const ABOVE = /^(üst|üzer|çık|geç|yüksel|aş|yukarı|kır?ar)/;
  const FILLER = /^(alarm|kur|hedef|fiyat|fiyatı|olunca|olursa|gelince|gelirse|bana|haber|ver|bildir|bildirim|yolla|eğer|ise|seviye|seviyesi|ve|da|de|için|lütfen|kurar|mısın|misin|olsun|bir|tane)$/;

  function num(token) {
    // "40", "40.000", "40,5", "1.234,56", "40k"
    let t = token.replace(/[₺$]/g, "");
    let mult = 1;
    if (/^\d+([.,]\d+)?k$/.test(t)) { mult = 1000; t = t.slice(0, -1); }
    if (!/^\d[\d.,]*$/.test(t)) return null;
    if (t.includes(",") && t.includes(".")) t = t.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    else t = t.replace(",", ".");
    const v = Number(t);
    return isNaN(v) ? null : v * mult;
  }

  function parse(text) {
    const words = (text || "").toLocaleLowerCase("tr-TR")
      .replace(/['’]\p{L}*/gu, "")                 // btc'yi -> btc
      .replace(/(\d)\s*(bin|milyon)\b/g, "$1 $2")
      .split(/[\s!?;:]+/).filter(Boolean);
    let symbol = null, market = "AUTO", direction = "auto", del = false;
    let total = 0, group = 0, hasNum = false;
    for (let w of words) {
      w = w.replace(/[.,]$/, "");
      if (!w) continue;
      const n = num(w);
      if (n !== null) { group += n; hasNum = true; continue; }
      if (w in ONES) { group += ONES[w]; hasNum = true; continue; }
      if (w in TENS) { group += TENS[w]; hasNum = true; continue; }
      if (w === "yüz") { group = (group || 1) * 100; hasNum = true; continue; }
      if (w === "bin") { total += (group || 1) * 1000; group = 0; hasNum = true; continue; }
      if (w === "milyon") { total += (group || 1) * 1e6; group = 0; hasNum = true; continue; }
      if (/^(sil|kaldır|iptal)/.test(w)) { del = true; continue; }
      if (/^(dolar|usd)/.test(w)) { if (market === "AUTO") market = "USD"; continue; }
      if (/^(tl|lira|₺)$/.test(w) || w === "türk") { market = "BIST"; continue; }
      if (/^(coin|kripto)/.test(w)) { market = "CRYPTO"; continue; }
      if (BELOW.test(w)) { direction = "below"; continue; }
      if (ABOVE.test(w)) { direction = "above"; continue; }
      if (FILLER.test(w) || w.length > 12) continue;
      if (!symbol) {
        if (CRYPTO_NAMES[w]) { symbol = CRYPTO_NAMES[w]; market = "CRYPTO"; }
        else if (STOCK_NAMES[w]) { [symbol, market] = STOCK_NAMES[w]; }
        else if (/^[a-zçğıöşü0-9.\-]{1,10}$/.test(w)) symbol = w.toLocaleUpperCase("en-US").replace("İ", "I");
      }
    }
    const target = hasNum ? total + group : null;
    if (symbol && CRYPTO.has(symbol)) market = "CRYPTO";
    if (market === "USD") market = "AUTO";       // dolar: ABD hissesi ya da kripto, sunucu karar verir
    if (!symbol) return { error: "Sembolü anlayamadım. Örnek: \"bitcoin 40 bin altına\"" };
    if (del) return { symbol, del: true };
    if (!(target > 0)) return { error: `${symbol} için hedef fiyatı anlayamadım. Örnek: "${symbol.toLowerCase()} 40 bin"` };
    return { symbol, target, direction, market };
  }

  // Tarayıcının ses tanıması (Chrome/Android'de çalışır; yoksa null döner)
  function listen(onText, onState) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const r = new SR();
    r.lang = "tr-TR"; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(" "), e.results[e.results.length - 1].isFinal);
    r.onerror = (e) => onState("error", e.error);
    r.onend = () => onState("end");
    r.start(); onState("start");
    return r;
  }

  function describe(c, money) {
    if (c.error) return c.error;
    if (c.del) return `${c.symbol} alarmları silinecek`;
    const dir = c.direction === "below" ? "altına inince" : c.direction === "above" ? "üstüne çıkınca" : "seviyesine gelince";
    return `${c.symbol} ${money ? money(c.target) : c.target} ${dir}`;
  }

  // TradingView grafik adresi
  function chartUrl(a) {
    const s = (a.symbol || "").toUpperCase();
    const tv = a.market === "BIST" ? "BIST:" + s : a.market === "CRYPTO" ? "BINANCE:" + s + "USDT" : s;
    return "https://www.tradingview.com/chart/?symbol=" + encodeURIComponent(tv);
  }

  return { parse, listen, describe, chartUrl };
})();
