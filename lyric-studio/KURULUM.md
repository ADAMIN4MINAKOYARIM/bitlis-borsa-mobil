# Lyric Studio — Kurulum

Uygulama adresi: https://adamin4minakoyarim.github.io/bitlis-borsa-mobil/lyric-studio/

## 1. iPhone'da ana ekrana ekleme
1. Adresi **Safari**'de aç (Chrome'da olmaz).
2. Alttaki **Paylaş** düğmesine bas (ok çıkan kare).
3. Aşağı kaydır → **Ana Ekrana Ekle** → **Ekle**.
4. Artık ana ekrandaki **Lyric Studio** ikonundan aç. Bir kez açtıktan sonra internetsiz de açılır.

> Veriler telefonda, Safari'nin deposunda durur. Ara ara **⋯ → Yedeği indir** ile yedek al ve Dosyalar'a kaydet.

## 2. AI önerileri için Cloudflare Worker (ücretsiz)

API anahtarın uygulamanın içinde durmaz. Cloudflare'da küçük bir aracı kurarsın, anahtar orada gizli kalır.

### a) Anthropic API anahtarı
1. https://console.anthropic.com adresine gir, hesap aç.
2. **Billing** kısmından kredi yükle (en az 5 $). API ücretli; kafiye önerisi başına maliyet çok düşük.
3. **API Keys** → **Create Key** → çıkan anahtarı kopyala (`sk-ant-...`). Bu anahtarı kimseyle paylaşma, sohbete de yapıştırma.

### b) Worker'ı oluştur
1. https://dash.cloudflare.com adresinden ücretsiz hesap aç.
2. Sol menü → **Compute (Workers)** → **Workers & Pages** → **Create** → **Create Worker** (Hello World şablonu).
3. İsim ver (ör. `lyric-ai`) → **Deploy**.
4. **Edit code**'a bas. Soldaki dosyanın içindeki her şeyi sil.
5. Bu repodaki `lyric-studio/worker/claude-proxy.js` dosyasının içeriğini kopyalayıp yapıştır.
   (GitHub'da dosyayı aç → sağ üstteki **Copy raw file** düğmesi.)
6. Sağ üstten **Deploy**.

### c) Anahtarı gizli değişken olarak ekle
1. Worker sayfasına geri dön → **Settings** → **Variables and Secrets** → **Add**.
2. Type: **Secret**, Name: `ANTHROPIC_API_KEY`, Value: kopyaladığın `sk-ant-...` anahtarı → **Deploy**.

### d) Uygulamaya bağla
1. Worker sayfasında üstte adres yazar: `https://lyric-ai.KULLANICIADIN.workers.dev`. Kopyala.
2. Lyric Studio'da parça listesindeyken sağ üstteki **⋯** → **AI ayarı** → adresi yapıştır.
3. Bir kelimeye dokun → 🔍 → **AI ✦** sekmesi.

Worker sadece `https://adamin4minakoyarim.github.io` adresinden gelen istekleri kabul eder. Başka biri adresini bulsa bile anahtarını kullanamaz.

Model varsayılan olarak `claude-opus-5-5`. Daha ucuz ve hızlı istersen `claude-proxy.js` dosyasının başındaki `MODEL` satırını `"claude-haiku-5-5"` yap ve tekrar **Deploy** et.

## Kaynaklar
- Yerel kafiye motorunun kelime listesi: Vikisözlük (CC BY-SA), github.com/mertemin/turkish-word-list üzerinden.
- İngilizce kafiyeler: Datamuse API (internet gerekir).
