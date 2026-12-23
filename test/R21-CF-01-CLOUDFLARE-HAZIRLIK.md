# R21-CF-01 — Cloudflare Pages Kontrollü Canlı Yayın Hazırlığı

Tarih: 25.11.2026 · Kapsam: R21 §9'de kalan **platform tarafı** işlerin öncesinde
teknik hazırlık, paket üretimi, güvenlik denetimi ve canlı yayın provası.
Mod: **inceleme + salt okunur doğrulama** (uygulama kodu değiştirilmedi).

Bu oturumda **yapılmayanlar** (bilinçli sınırlar): git commit, git push, branch
değiştirme/birleştirme, Cloudflare projesi oluşturma, canlıya yükleme, GitHub
Pages'i kapatma, Supabase/RLS/veri değişikliği, uygulama iş mantığı değişikliği.

Kanıt etiketleri: **[D]** dosya içeriği · **[Ç]** çalıştırılan komut çıktısı ·
**[Ö]** ölçüm · **[E]** doğrulanamadı/eksik.

---

## 1. Başlangıç branch ve çalışma ağacı durumu

| Öğe | Değer |
|---|---|
| Branch | `calisma/b3-guvenlik` **[Ç]** |
| HEAD | `5ec6fd0 guvenlik: B3 P2 P3 ve PostgreSQL test hazirligi` **[Ç]** |
| `origin/main` ile fark | **0 geride / 2 ileride** (`git rev-list --left-right --count origin/main...HEAD` → `0  2`) **[Ç]** |
| Değiştirilmiş dosya | **17** **[Ç]** |
| İzlenmeyen dosya | **23** **[Ç]** |

Değiştirilmiş: `.githooks/post-commit`, `.github/workflows/kontrol.yml`,
`.gitignore`, `README.md`, `assets/js/bulut.js`, `index.html`, `package.json`,
`supabase/MIGRASYON-DURUM.md`, `test/PG-ORTAM-ONKONTROL.sql`,
`test/girisbuluttest.js`, `test/sema_rls_test.js`, `test/senkrontest.js`,
`test/sifirlamaguvenlik_test.js`, `tools/demo-veri.js`, `tools/kontrol.js`,
`tools/yayin-dogrula.js`, `tools/yayin-hazirla.js`.

İzlenmeyen (öne çıkanlar): `_headers`, `robots.txt`, `tools/yayin-denetle.js`,
`tools/yedek-bundle.js`, `test/yayin_kalici_test.js`, `test/R16…R21` raporları,
`supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql`,
`test/pg-sonuc-20261118-1235.csv`, `test/Resimler.lnk`.

> **Karar gerektiren nokta (yayın öncesi):** Talimat gereği branch
> değiştirilmedi; yayın paketi bu hâliyle **`calisma/b3-guvenlik` çalışma
> ağacından** üretildi. Paket, `main`'e birleşmemiş 2 commit'i ve 17
> değiştirilmiş dosyayı içeriyor. `main`'den yayın yapılacaksa önce birleştirme
> yapılmalı (bu görevin kapsamı dışı); bu daldan yayın yapılacaksa bu bilinçli
> kabul edilmeli. **[Ö]**

---

## 2. İncelenen dosyalar

| Dosya | Bulgu |
|---|---|
| `package.json` | sürüm **2.29.0**; `yayin` → `tools/yayin-hazirla.js`, `yayin:denetle`, `yayin:dogrula`, `surum:denetle` komutları var **[D]** |
| `wrangler.toml` / `.jsonc` / `.json` | **Yok** (test edildi: üçü de yok) **[Ç]** |
| `.wrangler/` | Depoda yok; **üst klasörde** `..\.wrangler\cache` var (19.10.2026) — başka projeden kalma, bu projeyle ilgisiz **[Ç]** |
| `tools/yayin-hazirla.js` | Kaynak = depo kökü; hedef = `yayin/` varsayılan, `--hedef <yol>` ile değiştirilebilir; **var olan hedefe hiç dokunmaz** (çıkış 1), `--force` yok; üretim sonunda otomatik denetim çağırır **[D]** |
| Kopyalananlar | `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `_headers`, `robots.txt` + `assets/` (özyinelemeli) **[D]** |
| Tarihli klasör adlandırma | **Otomatik değil**: araç tarih eklemez; R21 §2'deki `..\yayin-YYYYMMDD` adlandırması **elle** verilen `--hedef` kuralıdır **[D]** |
| `tools/yayin-denetle.js` | Zorunlu dosya, yasak üst düzey ad, sır deseni, JWT rolü, `_headers`/`robots.txt` içeriği ve `index.html` varlık referansı denetimleri **[D]** |
| `_headers` | 7 kural; CSP + `nosniff`, `DENY`, `no-referrer`, `Permissions-Policy`, `X-Robots-Tag`; HTML giriş noktaları `no-cache`, `/assets/*` 1 yıl `immutable` **[D]** |
| `robots.txt` | `User-agent: *` + `Disallow: /` **[D]** |
| `.gitignore` | `yayin/` var; **`yayin-*` deseni yok** **[D]** |
| `README.md` | §6.1 paket listesi **eski** (içinde `README.md` görünüyor, `_headers`/`robots.txt` yok); §7 hâlâ **yalnızca GitHub Pages** yayınını anlatıyor **[D]** |
| `.github/workflows/kontrol.yml` | `test` → `yayin-paketi` → `canli`; **Cloudflare'e dağıtım adımı yok** (bilinçli: Direct Upload manuel) **[D]** |
| `tools/demo-veri.js` | R21 §8.1 düzeltmesi yerinde: yerel `yilEkle` kopyası yok, `ISG.yilEkle` kullanılıyor **[D]** |

Mevcut yayın mimarisi **uygun bulundu**; değiştirilmedi.

---

## 3. Yayın paketinin içeriği

Üretim komutu (depo dışına, depo kökünü kirletmeden):

```powershell
node tools/yayin-hazirla.js --hedef ..\yayin-20261125-cf01
```

Çıktı: `Yayın paketi hazır: ..\yayin-20261125-cf01/  (29 dosya, 1426.8 KB)`,
ardından otomatik denetim `SONUC: GECTI — paket yayına uygun.` **[Ç]**

Tam yol (yüklenecek klasör):
`C:\Users\<KULLANICI>\.cline\data\workspaces\chat\isg-siteleri\yayin-20261125-cf01`

Üst düzey içerik **[Ç]**:

```text
.nojekyll   404.html   _headers   assets/   index.html
manifest.webmanifest   robots.txt
```

`assets/` altında `css/` (1), `img/` (4), `js/` (18) — toplam **29 dosya** **[Ö]**:

| Yol | KB |
|---|---|
| `index.html` | 61.7 |
| `404.html` | 1.3 |
| `_headers` | 1.3 |
| `robots.txt` | 0.2 |
| `manifest.webmanifest` | 0.9 |
| `.nojekyll` | 0.1 |
| `assets/css/style.css` | 64.2 |
| `assets/img/favicon.svg` | 0.6 |
| `assets/img/apple-touch-icon.png` | 9.3 |
| `assets/img/ikon-192.png` | 11.6 |
| `assets/img/ikon-512.png` | 42.1 |
| `assets/js/*.js` (18 dosya) | 3.3 – 319.8 (toplam ≈ 1,2 MB) |

Notlar:

- **`favicon.svg` kökte değil**, `assets/img/favicon.svg` altında; `index.html`
  satır 14 göreli olarak bağlıyor (`href="assets/img/favicon.svg"`). Paket
  içinde mevcut, denetçi de `index.html` referanslarını doğruluyor. **[D]**
- `_headers`, `robots.txt`, `index.html`, `404.html`, `.nojekyll` için
  **kaynak ↔ paket SHA-256 karşılaştırması**: beşi de **aynı** (`ayni=True`). **[Ç]**
- Paket **depo dışında** (`isg-siteleri\yayin-20261125-cf01`), yani çalışma
  ağacına/`git status`'a girmedi. **[Ç]**

---

## 4. Güvenlik denetimi

### 4.1 Paket denetimi (otomatik)

`node tools/yayin-denetle.js ..\yayin-20261125-cf01` (üretimden **bağımsız**
ikinci çalıştırma) **[Ç]**:

```text
Paket: ...\isg-siteleri\yayin-20261125-cf01
Dosya: 29 / 1426.8 KB
  bilgi: public anon anahtarı (kabul): assets/js/bulut-kimlik.js
SONUC: GECTI — paket yayına uygun (parola/sır, yasak dosya, başlık eksiği yok).
AUDIT_EXIT=0
```

- **0 hata, 0 uyarı**, 1 bilgi (public `anon` anahtarı — meşru, koruma RLS'te). **[Ç]**
- Pakette **yasak yol yok**: `.git`, `.github`, `.githooks`, `tools/`, `test/`,
  `supabase/`, `node_modules/`, `package.json`, `README.md`, `KURULUM-*`,
  eski `yayin/` klasörü. **[Ç]**
- Sır desenleri: düz metin parola ataması, `sb_secret_*`, özel anahtar bloğu,
  parolalı `postgres://` adresi, yerel Windows/kullanıcı yolu → **eşleşme yok**. **[Ç]**
- JWT taraması: pakette tek JWT var, `role=anon` (bilgi). `service_role` /
  `authenticated` **yok**. **[Ç]**
- `.env` / gizli yapılandırma: depoda ve pakette **yok** (özyinelemeli arama). **[Ç]**

### 4.2 Zorunlu dosyalar

| Dosya | Pakette | Not |
|---|---|---|
| `index.html` | ✅ | 200, 62 438 bayt |
| `404.html` | ✅ | 200, 1 313 bayt |
| `.nojekyll` | ✅ | 0.1 KB |
| `favicon.svg` | ✅ | `assets/img/favicon.svg` |
| `robots.txt` | ✅ | `User-agent: *` / `Disallow: /` |
| `_headers` | ✅ | 7 kural |

### 4.3 `_headers` başlık denetimi

| Başlık | Değer | Durum |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | ✅ |
| `X-Frame-Options` | `DENY` | ✅ |
| `Referrer-Policy` | `no-referrer` | ✅ |
| `Permissions-Policy` | 8 özellik kapalı (accelerometer, camera, geolocation, gyroscope, magnetometer, microphone, payment, usb) | ✅ |
| `Content-Security-Policy` | aşağıda §4.4 | ✅ |
| `X-Robots-Tag` | `noindex, nofollow, noarchive` | ✅ |

Ek olarak: `Cache-Control: no-cache` (/, /index.html, /404.html,
/manifest.webmanifest) ve `public, max-age=31536000, immutable` (`/assets/*`). **[D]**

Söz dizimi Cloudflare belgeleriyle uyumlu: `/*` + girintili `Ad: Değer`
satırları, `#` yorum satırları destekli; kural limiti **100**, satır limiti
**2 000 karakter** — bizde **7 kural**, en uzun satır (CSP) **343 karakter**,
yani limitlerin çok altında. **[Ç]** Ayrıca `_headers` **Pages Functions
yanıtlarına uygulanmaz**; projede `functions/` veya `_worker.js` yok, bu yüzden
kısıt bizim için geçerli değil. **[D]**

### 4.4 CSP değerlendirmesi (uygulamayı bozmadan)

```text
default-src 'self'; script-src 'self' https://cdn.jsdelivr.net;
style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co;
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
upgrade-insecure-requests
```

`script-src` **gevşetilmemiş**: `'unsafe-inline'` ve `*` **yok** — uygulama için
de sakıncasız, çünkü **[Ç]**:

- `index.html`'de **18 `<script>`**, hepsi `src=` ile harici; **satır içi script 0**.
- `404.html`'de script yok.
- Satır içi olay özniteliği (`onclick=` vb.) **0**.
- `eval(` / `new Function(` **0**.
- `iframe` / `new Worker` / `window.open(` **0**.

`https://cdn.jsdelivr.net` izni **gerekli**: `assets/js/saglik-calisma-kitabi.js`
satır 8/13 XLSX'i (`xlsx@0.18.5`) bu adresten `createElement('script')` ile
dinamik yüklüyor. **[D]**

`style-src 'unsafe-inline'` **gerekli**: `index.html`'de 3 satır içi `style="…"`
özniteliği ve `assets/js/sayfalar-rapor.js` üretilen HTML'de `style="…"`
kullanıyor; ayrıca `el.style`/`setAttribute('style')` **hiç** kullanılmıyor. **[Ç]**

`connect-src` yalnızca kendi kaynağı ve Supabase'i (`https` + `wss`) kapsıyor;
paketteki harici adresler bununla sınırlı: Supabase proje adresi (anahtar
`bulut-kimlik.js` içinde), `cdn.jsdelivr.net`, bir `mevzuat.gov.tr` bağlantısı
(`target="_blank" rel="noopener noreferrer"`, gezinme CSP ile engellenmez) ve
şema ad alanı dizeleri (`w3.org`, `schemas.openxmlformats.org`). **[Ç]**

### 4.5 Yayın paketine girmemesi gerekenler — bu pakette

Doğrulandı (§4.1): `.env`/gizli yapılandırma, `.git` geçmişi, `node_modules`,
`test/` + `tools/` + `supabase/` (geliştirme dosyaları), geçici raporlar
(`test/*.md`), eski `yayin/` klasörü, özel anahtarlar/API tokenları → **hiçbiri
pakette yok**. **[Ç]**

### 4.6 İncelemede görülen, düzeltilmemiş riskler

1. **Bayat `yayin/` klasörü hâlâ diskte** (5.11.2026 15:12, 28 dosya,
   1231 KB). İçinde `assets/js/varsayilan-veri.js:32` satırında
   `sifre: '<ESKI_VARSAYILAN_PAROLA>'` **düz metin parolası** ve kökte `README.md` var. **[Ç]**
   Bu klasör **yüklenmemeli**; bu oturumda **silinmedi/taşınmadı** (talimat:
   kullanıcı kararı). Yeni paket ayrı klasöre üretildiği için karışma riski yok.
2. **XLSX CDN'den SRI olmadan** yükleniyor (`xlsx@0.18.5`, bütünlük özeti yok).
   CSP bu adrese izin verdiği için tedarik zinciri riski CSP ile kapatılmaz.
   Öneri: `integrity` + `crossorigin` eklemek ya da dosyayı `assets/` altına
   almak (iş mantığına dokunmadan yapılabilir; **onay bekliyor**). **[D]**
3. **Demo/varsayılan veri kişisel veri taşıyor**: `assets/js/varsayilan-veri.js`
   `ISG.YONETICI_HESAP()` içinde gerçek e-posta adresi
   (`<KISISEL_EPOSTA_MASKELENDI>`) var; **parola alanı boş** (`sifre: ''`), yani
   gömülü parola yok. Site Access + `noindex` arkasında olacağı için kabul
   edilebilir; yine de yayın paketinde kişisel veri bulunduğu bilinmeli. **[D]**
4. **Supabase `anon` anahtarı pakete gömülü** (`assets/js/bulut-kimlik.js`,
   proje URL'i ile birlikte). Anahtarın kendisi sır değil; ancak
   `20261110_b3_anon_kapatma.sql` **uygulanmadığı** sürece RLS tek koruma
   katmanıdır (R19/R20 notları). Bu görevde **veritabanına dokunulmadı**. **[D]**
5. **`yayin-*` deseni `.gitignore`'da yok**: depo kökünde `--hedef yayin-20261125`
   kullanılırsa klasör izlenmeyen dosya olarak görünür
   (`git check-ignore yayin-20261125` → çıktı yok). Bu oturumda paket depo
   **dışına** üretildiği için risk gerçekleşmedi. **[Ç]**

---

## 5. Çalıştırılan testler

Hiçbir uygulama dosyası değiştirilmediği hâlde, yayın kararının dayanağı olsun
diye tüm zincir baştan koşturuldu. **[Ç]**

| Komut | Sonuç | Çıkış |
|---|---|---|
| `npm test` (tam zincir) | tüm betikler geçti | **0** |
| `node tools/kontrol.js` | **947 geçti, 0 başarısız** | 0 |
| `node tools/belge-test.js` | **28 geçti, 0 başarısız** | 0 |
| `node tools/varlik-surum.js --denetle` | `Varlık sürümleri güncel (index.html, 404.html).` | 0 |
| `node test/yayin_kalici_test.js` (npm test içinde) | 24 / 24 PASS | 0 |
| `node tools/yayin-hazirla.js --hedef …` | paket + otomatik denetim geçti | 0 |
| `node tools/yayin-denetle.js …` (bağımsız) | GECTI — 29 dosya / 1426.8 KB | 0 |

R21 §7 kanıtıyla karşılaştırma: `kontrol 947/0`, `belge 28/0`,
`varlik-surum --denetle güncel`, `yayin_kalici_test 24/24` — **birebir aynı**,
yani R21'den bu yana **regresyon yok**. **[Ç]**

### 5.1 Paket duman testi (yeni, geçici araç)

Paketin **kendi kendine yeterli** olduğunu doğrulamak için `%TEMP%` altında
geçici bir Node statik sunucusuyla paket servis edildi (repoya **girmedi**,
iş bitiminde silindi). Sonuç **[Ç]**:

```text
PASS: /                      → 200 (text/html; 62438 bayt)
PASS: /404.html              → 200
PASS: /robots.txt            → 200 (187 bayt)
PASS: /manifest.webmanifest  → 200
PASS: /assets/css/style.css  → 200
PASS: /assets/js/uygulama.js → 200
PASS: /assets/js/depo.js     → 200
PASS: /assets/js/giris.js    → 200
PASS: /assets/js/yetki.js    → 200
PASS: /assets/img/favicon.svg→ 200
PASS: /yok-boyle-sayfa       → 404 (404.html gövdesi)
Paket dosyası servis edildi: 29/29
SONUC: GECTI
```

Bu, "statik JS/CSS dosyaları yükleniyor" ve "404 çalışıyor" maddelerinin
**yerel** kanıtıdır; canlı (Cloudflare) kanıtı değildir — bkz. §8.

---

## 6. Yapılan değişiklikler

| Tür | Sonuç |
|---|---|
| Depo içi dosya değişikliği | **Yok** (uygulama kodu, araçlar, testler, README, `.gitignore` **değiştirilmedi**) |
| Yeni depo dosyası | Yalnızca bu rapor: `test/R21-CF-01-CLOUDFLARE-HAZIRLIK.md` |
| Depo dışı üretim | `isg-siteleri\yayin-20261125-cf01\` (29 dosya, 1426.8 KB) |
| Geçici araç | `%TEMP%\cf01-duman.js` — oluşturuldu, çalıştırıldı, **silindi** |
| Git işlemi | **Yok** (commit/push/branch/merge/stash yok) |
| Cloudflare / Supabase | **Hiçbir işlem yapılmadı** (hesap, proje, politika, veri) |

Mevcut çalışma ağacı (17 değişiklik + 23 izlenmeyen dosya) **olduğu gibi
korundu**; üzerine yazılan dosya olmadı, `yayin-hazirla` hedef-var kontrolü
sayesinde eski `yayin/` klasörüne de dokunulmadı. **[Ç]**

---

## 7. Cloudflare panelinde kullanıcı tarafından yapılması gerekenler

> Bu adımlar **bu oturumda yapılmadı**. Token/parola/API anahtarı istenmedi,
> rapora yazılmadı. Sıra önemlidir: **GitHub Pages en sona kadar kapatılmaz**.

### 7.1 Proje oluşturma (Direct Upload)

| Alan | Öneri |
|---|---|
| Ürün | **Workers & Pages → Create → Pages → Upload assets** (Direct Upload) |
| Proje adı | `isg-takip-merkezi` → `isg-takip-merkezi.pages.dev` |
| Üretim dalı | `main` (Direct Upload'da yalnızca etiket; otomatik dağıtım yok) |
| Yüklenecek klasör | `C:\Users\<KULLANICI>\.cline\data\workspaces\chat\isg-siteleri\yayin-20261125-cf01` |

Adımlar:

1. Sürükle-bırak yaparken **klasörün kendisini değil, içindekileri** seçin;
   aksi hâlde site `/<klasör-adı>/index.html` altına düşer ve göreli yollar
   kırılır.
2. `.nojekyll` gizli bir dosyadır; yükleme listesinde görünmüyorsa
   **23 varlık + 6 kök dosya = 29** sayısını doğrulayın (bkz. §3).
3. "Direct Upload" seçildikten sonra **Git entegrasyonuna geri dönülemez**
   (R20/R21 notu) — bilinçli tercih.
4. Alternatif (CLI): `wrangler` bu makinede **kurulu değil**
   (`node_modules/wrangler` yok, global komut yok). Kullanmak isterseniz
   `npx wrangler pages deploy "<paket klasörü>" --project-name isg-takip-merkezi`
   çalıştırılır; `npx` paketi **indirir** ve tarayıcıdan giriş ister — ağ
   erişimi/onay gerektiği için bu oturumda yapılmadı. **[Ç]**

### 7.2 Yayın sonrası hızlı doğrulama (sizin çalıştıracağınız komutlar)

```powershell
curl.exe -I https://isg-takip-merkezi.pages.dev/
curl.exe -s https://isg-takip-merkezi.pages.dev/robots.txt
curl.exe -sI https://isg-takip-merkezi.pages.dev/assets/js/uygulama.js
curl.exe -sI https://isg-takip-merkezi.pages.dev/yok-boyle-sayfa
```

Beklenen: `HTTP/2 200`, `content-security-policy`, `x-content-type-options:
nosniff`, `x-frame-options: DENY`, `referrer-policy: no-referrer`,
`permissions-policy: …`, `x-robots-tag: noindex…`; `assets/*` için
`cache-control: public, max-age=31536000, immutable`; olmayan yolda **404**.

### 7.3 Access politikası (zorunlu)

1. Zero Trust → **Access → Applications → Add an application → Self-hosted**.
2. Uygulama adı: `İSG Takip Merkezi`; alan adı: `isg-takip-merkezi.pages.dev`
   (+ özel alan adı kullanılacaksa o da).
3. Politika: `Allow` + e-posta listesi (veya kurumsal SSO). **Herkese açık
   bırakılmamalı**: uygulama istemci tarafında çalışıyor ve Supabase `anon`
   anahtarı pakette gömülü.
4. Access arkasındaki adresi otomatik doğrulama **açamaz**; `yayin:dogrula`
   bu durumda çıkış kodu **3** verir (beklenen davranış).

### 7.4 Depo değişkeni

GitHub → Settings → Secrets and variables → Actions → **Variables** →
`ISG_CANLI_ADRES = https://isg-takip-merkezi.pages.dev/`.
Tanımlanmazsa CI'daki `canli` işi **sessizce atlanır** (kırmızı olmaz).

### 7.5 GitHub Pages'i kapatma (en son)

Cloudflare adresi §7.2'de doğrulandıktan **ve** Access ile giriş yapılabildiği
görüldükten sonra: Settings → Pages → **Unpublish** (veya Source = None).
Bu görevde **kapatılmadı**.

---

## 8. Henüz doğrulanamayan konular

Canlı adres/erişim bilgisi olmadığı için aşağıdakiler **doğrulanmadı** ve bu
raporda "tamam" sayılmıyor **[E]**:

1. Ana sayfanın canlıda **HTTP 200** dönmesi ve HTTPS sertifikası (§5.1 yalnızca
   yerel statik sunucu kanıtıdır).
2. `_headers` kurallarının Cloudflare tarafından **gerçekten uygulanması**
   (`curl -I` çıktısında `content-security-policy` vb. başlıkların görünmesi).
3. Access'in açık olup olmadığı, Access arkasındaki sayfanın tarayıcıda
   açılması; `yayin:dogrula` çıktısının **0 mı 3 mü** olacağı.
4. `404.html`'in canlıda 404 **durum koduyla** sunulması (statik sunucu prova
   edildi, Cloudflare davranışı değil).
5. Tarayıcıda **CSP ihlali olmadığının** doğrulanması (DevTools → Console).
   Statik analiz temiz (§4.4), ancak gerçek tarayıcı koşusu yapılmadı; özellikle
   `style-src 'unsafe-inline'` ve `cdn.jsdelivr.net` yolları ilk yüklemede
   izlenmeli.
6. **Giriş / yetkilendirme akışlarının** canlıda bozulmadığının doğrulanması:
   `npm test` içindeki `sifirlamaguvenlik_test.js`, `yetkikapsam.js`,
   `yetkirol_test.js`, `sema_rls_test.js` **yerel** olarak geçiyor; canlı
   Supabase'e karşı giriş denemesi yapılmadı (veri/DB değişikliği yasak olduğu
   için bilinçli olarak yapılmadı).
7. Cloudflare'in önizleme (preview) adreslerinin Access kapsamına alınıp
   alınmadığı — preview dağıtımları ayrı adres üretir, politika ona da
   uygulanmalı.
8. GitHub Pages'in kapatılması sonrası erişim boşluğu doğmayacağı.

Ayrıca **belge tutarsızlığı** (düzeltilmedi): `README.md` §6.1 `yayin/` içinde
`README.md` olduğunu yazıyor (artık kopyalanmıyor) ve `_headers`/`robots.txt`'ten
söz etmiyor; §7 ise yayını yalnızca GitHub Pages üzerinden anlatıyor. **[D]**

---

## 9. Sonraki aşama önerisi

Öncelik sırasıyla (hepsi **onay bekliyor**, bu oturumda yapılmadı):

1. **Cloudflare Pages projesini açın** (§7.1–7.3) ve canlı adresi bana verin;
   §7.2'deki `curl -I` kontrollerini ve tarayıcı konsolunu birlikte
   değerlendirelim. Bu yapılmadan GitHub Pages **kapatılmamalı**.
2. **Yayının kaynağı netleşsin**: paket şu an `calisma/b3-guvenlik` çalışma
   ağacından üretildi. `main`'den yayın isteniyorsa önce birleştirme gerekir;
   aksi hâlde commit'lenmemiş B3 değişiklikleri canlıya çıkar (§1).
3. **README belge düzeltmesi** (küçük, tek dosya): §6.1 paket listesine
   `_headers` + `robots.txt` eklemek, `README.md` satırını çıkarmak; §7'yi
   "GitHub Pages (eski) / Cloudflare Pages (yeni)" olarak ayırmak.
4. **`.gitignore`'a `yayin-*/`** eklemek: depo kökünde üretilen tarihli paket
   yanlışlıkla commit'lenmesin (§4.6-5).
5. **Bayat `yayin/` klasörünü** arşivlemek veya silmek (§4.6-1: içinde düz
   metin `sifre: '<ESKI_VARSAYILAN_PAROLA>'` var). Karar sizin; araçlar bu klasöre dokunmuyor.
6. **XLSX tedarik zinciri**: `xlsx.full.min.js`'i `assets/` altına almak veya
   `integrity`/`crossorigin` ile sabitlemek (§4.6-2). CSP'yi gevşetmeden
   yapılabilir.
7. **Access Service Token desteği**: `tools/yayin-dogrula.js`'e
   `CF-Access-Client-Id` / `CF-Access-Client-Secret` başlıklarını eklemek;
   böylece CI'daki `canli` işi Access arkasında da **gerçekten** doğrulama
   yapar (şu an çıkış 3 = uyarı).
8. (İsteğe bağlı) CI'a **Cloudflare dağıtım işi** eklemek: `wrangler pages
   deploy` + API token'ı GitHub **secret** olarak. Bu, yayın mimarisini
   değiştirdiği için ayrı onay ister.
9. `supabase/migrations/20261110_b3_anon_kapatma.sql` / `20261113_b3_p3a_*`
   uygulanması: `anon` anahtarı pakette gömülü olduğu için RLS'in sıkılaşması
   yayın güvenliğinin **asıl** katmanıdır (bu görevin kapsamı dışı).

---

## Sonuç

**HAZIR — Cloudflare panelinde kullanıcı işlemi bekleniyor.**

- Teknik hazırlık tamam: paket üretildi (`isg-siteleri\yayin-20261125-cf01`,
  29 dosya / 1426.8 KB), bağımsız denetim **0 hata / 0 uyarı**, zorunlu
  dosyaların tamamı içinde, sır/yasak dosya yok, `_headers` + `robots.txt`
  kaynakla birebir.
- Testler yeşil: `npm test` çıkış **0**; `kontrol 947/0`, `belge 28/0`,
  `yayin_kalici_test 24/24`, `varlik-surum --denetle` güncel — R21 kanıtıyla
  aynı, regresyon yok.
- **Canlı yayın yapılmadı, doğrulanmadı** (§8). Bu nedenle durum
  "DOĞRULANDI" değildir ve olarak raporlanmayacaktır.
- Yayın öncesi **tek karar**: paketin hangi daldan/çalışma ağacından çıkacağı
  (§1). Bu netleşmeden yükleme yapılmamalı.



