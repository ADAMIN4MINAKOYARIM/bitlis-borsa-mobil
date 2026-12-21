// Lyric Studio — Claude kafiye önerisi aracısı (Cloudflare Worker)
//
// API anahtarı burada YAZILI DEĞİL. Cloudflare panelinde "ANTHROPIC_API_KEY" adlı
// gizli değişken (Secret) olarak eklenir. Uygulama sadece bu Worker'ın adresini bilir.
//
// İsteğe bağlı değişken: ALLOWED_ORIGIN (varsayılan: https://adamin4minakoyarim.github.io)
// Sadece bu adresten gelen istekler kabul edilir, başkası senin anahtarını kullanamaz.

const MODEL = "claude-opus-5-5"; // Daha ucuz/hızlı istersen: "claude-haiku-5-5"

const SCHEMA = {
  type: "object",
  properties: {
    rhymes: { type: "array", items: { type: "string" }, description: "Kafiyeli tek kelimeler" },
    lineEndings: { type: "array", items: { type: "string" }, description: "Aynı hece sayısında alternatif satır sonları (2-5 kelimelik parçalar)" },
    internal: { type: "array", items: { type: "string" }, description: "İç kafiye fikirleri: satır içine yerleşebilecek kelime/ikililer" },
  },
  required: ["rhymes", "lineEndings", "internal"],
  additionalProperties: false,
};

const GENRE_NOTE = {
  drill: "Tür: drill. Sert, karanlık, sokak dili; vurgulu, kısa ve kesik heceler; 140 BPM civarı triplet akışa uygun.",
  rave: "Tür: rave. Enerjik, tekrar edilebilir, dans pistine uygun; kısa ve akılda kalan kelimeler, uzayabilen ünlüler.",
  hookrap: "Tür: hook rap. Melodik, akılda kalan, nakarata uygun; ünlüsü bol, söylemesi kolay kelimeler.",
};

const SYSTEM = `Sen bir rap söz yazarına kafiye önerisi veren yardımcısın. Sözleri o yazıyor; sen ona yazmaz, sadece malzeme verirsin.
Kurallar:
- Tam bir satır ya da dize YAZMA. Sadece kelime, kısa kelime grubu (en fazla 5 kelime) ve satır sonu önerisi ver.
- Türkçe kelimelerde Türkçe ses uyumuna göre kafiye bul: son hecenin ünlüsü ve ünsüzleri, zengin kafiye (sondan birden fazla ses) öncelikli. Çekimli hâller serbest (bitiririm → indiririm, getiririm).
- İstenirse İngilizce kafiye de ver; diller arası ses benzerliği (Türkçe kelimeye İngilizce kafiye ya da tersi) uygunsa ekle.
- Gerçek ve doğal kelimeler kullan, uydurma kelime yazma.
- "lineEndings" öğeleri, yazarın satırındaki kafiyeli kelimenin yerine geçebilecek ve satırın hece sayısını korumaya yakın satır sonlarıdır.
- Her listede 6-12 öğe ver.`;

function cors(origin, allowed) {
  return {
    "Access-Control-Allow-Origin": origin === allowed ? origin : allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
}

export default {
  async fetch(request, env) {
    const allowed = env.ALLOWED_ORIGIN || "https://adamin4minakoyarim.github.io";
    const origin = request.headers.get("Origin") || "";
    const h = cors(origin, allowed);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    if (request.method !== "POST") return json({ error: "Sadece POST" }, 405, h);
    if (origin !== allowed) return json({ error: "Bu adresten istek kabul edilmiyor" }, 403, h);
    if (!env.ANTHROPIC_API_KEY) return json({ error: "Worker'da ANTHROPIC_API_KEY tanımlı değil" }, 500, h);

    let input;
    try { input = await request.json(); } catch { return json({ error: "Geçersiz istek" }, 400, h); }
    const word = String(input.word || "").slice(0, 60).trim();
    if (!word) return json({ error: "Kelime boş" }, 400, h);
    const line = String(input.line || "").slice(0, 300);
    const context = String(input.context || "").slice(0, 1500);
    const syllables = Number(input.syllables) || null;
    const lang = input.lang === "en" ? "en" : input.lang === "mix" ? "mix" : "tr";

    const langNote = lang === "en" ? "Öneriler İngilizce olsun." : lang === "mix" ? "Türkçe ve İngilizce karışık öneriler ver (diller arası ses benzerliği dahil)." : "Öneriler Türkçe olsun; uygun düşen birkaç İngilizce kafiyeyi de ekleyebilirsin.";

    const prompt = [
      GENRE_NOTE[input.genre] || GENRE_NOTE.drill,
      langNote,
      `Kafiyesi aranan kelime: "${word}"`,
      line && `Kelimenin geçtiği satır: "${line}"${syllables ? ` (${syllables} hece)` : ""}`,
      context && `Bölümün geri kalanı (bağlam, sadece fikir için):\n${context}`,
    ].filter(Boolean).join("\n\n");

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4000,
        system: SYSTEM,
        messages: [{ role: "user", content: prompt }],
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
        fallbacks: "default",
      }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      const msg = data?.error?.message || `Claude API hatası (${res.status})`;
      return json({ error: msg }, 502, h);
    }
    if (data.stop_reason === "refusal") return json({ error: "Bu istek için öneri verilemedi" }, 200, h);

    const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    try {
      const out = JSON.parse(text);
      return json({ rhymes: out.rhymes || [], lineEndings: out.lineEndings || [], internal: out.internal || [] }, 200, h);
    } catch {
      return json({ error: "Cevap okunamadı" }, 502, h);
    }
  },
};
