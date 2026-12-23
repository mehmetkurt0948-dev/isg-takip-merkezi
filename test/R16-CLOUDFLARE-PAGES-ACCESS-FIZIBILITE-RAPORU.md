# R16 — Cloudflare Pages (Direct Upload) + Cloudflare Access Fizibilite Raporu

Tarih: 23.11.2026 · Kapsam: `isg-takip-merkezi` statik sitesinin GitHub Pages'ten
Cloudflare Pages (Direct Upload) üzerine taşınması ve erişimin Cloudflare Access ile
sınırlandırılması · Mod: **salt okunur** (site kodu, `yayin/`, git geçmişi ve canlı
platformlar değiştirilmedi; yalnızca bu rapor dosyası oluşturuldu).

Kanıt etiketleri: **[D]** dosya içeriği · **[Ö]** ölçüm/sayım · **[Ç]** çalıştırılan komut
çıktısı (canlı HTTP, git, hash) · **[H]** harici doküman · **[E]** doğrulanamadı/eksik.

---

## 1. Yönetici özeti

1. Site teknik olarak Cloudflare Pages Direct Upload'a **uygun**: saf statik, 28 dosya,
   1.231 KB, tüm yollar göreli, özel `404.html` mevcut, Node motoru (>=22.22.2) Wrangler
   ile uyumlu. **[Ö][D]**
2. **Ama bugünkü `yayin/` klasörü yüklenemez.** 28 dosyanın **18'i** kaynak ağacından
   farklı (SHA-256 ile ölçüldü); paket düzeltmelerden *önce* üretilmiş. En kritik fark
   `assets/js/varsayilan-veri.js`: pakette **varsayılan yönetici şifresi `<ESKI_VARSAYILAN_PAROLA>`** duruyor
   (`sifre: '<ESKI_VARSAYILAN_PAROLA>'`, satır 32), kaynakta kaldırılmış (`sifre: ''`). Bu paket olduğu gibi
   yüklenirse **çalışan bir varsayılan şifre yeni adrese taşınır.** **[Ç][D]**
3. **Canlı site temiz:** yayındaki 7 kritik dosyanın tamamı `origin/main` ile bit-bit aynı
   (git blob SHA-1 karşılaştırması); canlı `varsayilan-veri.js` (13.036 B) `sifre: ''`
   içeriyor, yani **canlıda varsayılan şifre yok**. Buna karşılık yerel dal
   (`calisma/b3-guvenlik`) `origin/main`'in **2 commit ilerisinde** ve 7 dosyanın 5'inde
   farklı — bu düzeltmeler **henüz yayınlanmadı**. **[Ç]**
4. Yayındaki `README.md` (156.169 bayt) **herkese açık** ve site sahibinin e-posta adresi
   (`@gmail.com`), GitHub kullanıcı adı ve **`C:\Users\<KULLANICI>\...` yerel yolunu** içeriyor;
   `yayin-hazirla.js` bu dosyayı **bilinçli olarak pakete kopyalıyor** (satır 36),
   dolayısıyla Cloudflare Pages'e de taşınır. **[Ç][D]**
5. Bugün **hiçbir güvenlik başlığı yok**: repoda `_headers`, `_redirects`, `_routes.json`,
   `_worker.js`, `wrangler.toml` **bulunmuyor** (canlıda `_headers` → 404). **[Ç]**
6. **En büyük risk veri katmanında.** Projenin kendi `bulut-kimlik.js` yorumu, canlı
   veritabanı politikasının **anon rolüne tam okuma/yazma** verdiğini ve
   `20261110_b3_anon_kapatma.sql`'in **UYGULANMADIĞINI** yazıyor. Ancak bu dosya
   `supabase/MIGRASYON-DURUM.md`'de **ARŞİV** ilan edilmiş (Model-1, Model-2 ile çakışır)
   ve yerine **`20261109 → 20261111 → 20261112 → 20261113`** zinciri tanımlanmış. Depo içi
   ölçüm (H-9 §3.3) dört `isg_rol_*` fonksiyonunda `anon = false` görüyor, yani fonksiyon
   yetkisi **kapanmış görünüyor**; buna karşılık migration dosyaları "uygulanmadı" diyor ve
   `pg_default_acl`'de yeni fonksiyonlara `anon=X` yazılmaya devam ediyor. **Fiilî tablo/RLS
   durumu bu oturumda ölçülmedi → [E]**; SQL ile doğrulanmalı. Access yalnızca HTML kabuğunu
   korur; Supabase `anon` anahtarı ve oda kodu istemcide herkese açıktır. Gerçek sınır
   **RLS**'tir. Access = "katman", "çözüm" değil. **[D][Ö][E]**
7. `*.pages.dev` alan adının Access uygulaması olarak kabul edilip edilmediği bu oturumda
   **doğrulanamadı [E]**; kesin yol için **özel alan adı + Access** önerilir. Bu, proje
   sahibinin alan adı/DNS kararına bağlıdır.
8. Karar: **"Koşullu GO"** — F1–F3 (bayat paket temizliği + README/PII + RLS + `_headers`
   + güvenlik kapısı) tamamlanmadan yükleme yapılmamalı.

---

## 2. Kapsam, yöntem ve salt-okunurluk kanıtı

| İşlem | Sonuç |
|---|---|
| Repoda oluşturulan/değiştirilen dosya | Yalnızca bu rapor (`test/R16-...md`) |
| `yayin/` içeriği | Hiç dokunulmadı (hash'ler okundu) **[Ç]** |
| Git | `commit`/`push`/`branch` yok; sadece `status`, `log`, `show`, `rev-list` okundu **[Ç]** |
| Platform | GitHub Pages ayarları değiştirilmedi; Cloudflare hesabında işlem yapılmadı |
| Ağ | Yalnızca `GET`/`HEAD` (canlı site, GitHub API) |

Git durumu (bilgi amaçlı, değiştirilmedi): `origin/main...HEAD` = **0 geride / 2 ileride**,
çalışma ağacında **12 değişik** dosya + **13 izlenmeyen** dosya (bu rapor ile birlikte). **[Ç]**

> **Boyut tutarlılığı kanıtı:** canlı `README.md` HTTP yanıtı **156.169 B** = `git cat-file -s
> origin/main:README.md` **156.169 B** → GitHub Pages servisi `origin/main`'in birebir aynısı.
> Yerel `HEAD` 159.969 B, çalışma ağacı 163.510 B, `yayin/` kopyası 100.708 B: üç ayrı sürüm. **[Ç]**

---

## 3. Mevcut yayın modeli (ölçülen)

- Yayın adresi `package.json > homepage`: `https://<GITHUB_KULLANICI>.github.io/isg-takip-merkezi/` **[D]**
- GitHub Pages **depo kökünü** servis ediyor; canlı içerik **`origin/main` ile birebir aynı**
  (git blob SHA-1 ile 7/7 dosyada eşleşti). Yerel dal `calisma/b3-guvenlik` ise
  `origin/main`'in 2 commit ilerisinde ve şu dosyalarda farklı: `index.html`,
  `README.md`, `package.json`, `bulut-kimlik.js`, `giris.js`. Bu farklar **yayında değil**. **[Ç]**
- Aynı olanlar (bu iki dosyada canlı = `origin/main` = çalışma ağacı): `assets/js/varsayilan-veri.js`, `404.html`. **[Ç]**
- **Çalışma ağacı kirli:** `git status` bu 2 commit'in üzerine **12 dosyada commit edilmemiş
  değişiklik** gösteriyor (`README.md`, `index.html`, `assets/js/bulut.js`, `package.json`,
  `tools/kontrol.js`, `tools/yayin-hazirla.js`, 5 test dosyası, `test/PG-ORTAM-ONKONTROL.sql`,
  `supabase/MIGRASYON-DURUM.md`)
  + `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql` izlenmiyor. Yani doğru
  yayınlanacak hâl **ne `origin/main` ne de çalışma ağacı**; önce commit + birleştirme
  gerekir. **[Ç]**
- `"<ORTAK_ODA_KODU_MASKELENDI>"` gizemi çözüldü: bu bir URL tabanı değil, `bulut-kimlik.js` içindeki
  **oda kodu** (`<ORTAK_ODA_KODU_MASKELENDI>`). Tek geçerli taban `homepage` alanıdır. **[D][Ç]**

### 3.1 Canlı maruziyet matrisi (HEAD yanıtları) **[Ç]**

| Yol | Durum | İçerik türü | Boyut | Not |
|---|---|---|---|---|
| `/` | 200 | text/html | 61.905 B | uygulama |
| `/README.md` | 200 | text/markdown | 156.169 B | **PII + kurulum/şifre anlatımı** |
| `/package.json` | 200 | application/json | 1.745 B | devDependencies, script'ler |
| `/.nojekyll` | 200 | octet-stream | 91 B | zararsız |
| `/404.html` | 200 | text/html | 1.305 B | özel 404 çalışıyor |
| `/manifest.webmanifest` | 200 | manifest+json | 937 B | geçerli, 4 ikon |
| `/assets/js/varsayilan-veri.js` | 200 | javascript | 13.036 B | **`sifre: ''`** (varsayılan şifre yok), yönetici e-postası veri içinde |
| `/assets/js/bulut-kimlik.js` | 200 | javascript | 2.284 B | Supabase URL + **anon** JWT + oda kodu |
| `/assets/js/giris.js` | 200 | javascript | 31.790 B | oturum katmanı |
| `/test/`, `/supabase/`, `/tools/` | **404** | — | — | dizinler yayında değil |
| `/.github/workflows/kontrol.yml` | **404** | — | — | yayında değil |
| `/_headers` | **404** | — | — | güvenlik başlığı yok |

> Sonuç: GitHub Pages `test/`, `supabase/`, `tools/`, `.github/` dizinlerini **yayınlamıyor**
> (404); asıl maruziyet **`README.md` (PII) + `package.json`** ve istemciye gömülü
> **anon anahtarı/oda kodu**. JS dosyaları canlıda günceldir (`origin/main` ile aynı).

---

## 4. Yayın paketi: 28 dosyalık izin listesi (`yayin/`) **[Ö][Ç]**

Toplam **28 dosya / 1.260.493 bayt (≈1.231 KB)**. "Durum" = kaynak ağacıyla SHA-256 karşılaştırması.

| # | Dosya | Durum | Not |
|---|---|---|---|
| 1 | `index.html` | **FARKLI** | v-damgaları eski |
| 2 | `404.html` | **FARKLI** | v-damgası eski |
| 3 | `manifest.webmanifest` | aynı | — |
| 4 | `.nojekyll` | aynı | CF'de gereksiz, zararsız |
| 5 | `README.md` | **FARKLI** | **pakete girmemeli**: 100.708 B (kök çalışma ağacı 163.510 B; `HEAD` 159.969 B; canlı/`origin/main` 156.169 B), PII içeriyor |
| 6 | `assets/css/style.css` | **FARKLI** | — |
| 7 | `assets/js/varsayilan-veri.js` | **FARKLI** | **`sifre:'<ESKI_VARSAYILAN_PAROLA>'` + yönetici e-postası** |
| 8 | `assets/js/bulut-kimlik.js` | **FARKLI** | oda kodu/anahtar güncel değil |
| 9 | `assets/js/bulut.js` | **FARKLI** | — |
| 10 | `assets/js/depo.js` | **FARKLI** | — |
| 11 | `assets/js/giris.js` | **FARKLI** | — |
| 12 | `assets/js/uygulama.js` | **FARKLI** | — |
| 13 | `assets/js/yetki.js` | **FARKLI** | — |
| 14 | `assets/js/sayfalar.js` | **FARKLI** | — |
| 15 | `assets/js/sayfalar-kayit.js` | **FARKLI** | — |
| 16 | `assets/js/sayfalar-rapor.js` | **FARKLI** | — |
| 17 | `assets/js/bicim.js` | **FARKLI** | — |
| 18 | `assets/js/plan-toplu.js` | **FARKLI** | — |
| 19 | `assets/js/saglik-takip.js` | **FARKLI** | — |
| 20 | `assets/js/saglik-calisma-kitabi.js` | **FARKLI** | — |
| 21–28 | 8 dosya: `assets/img/ikon-192.png`, `ikon-512.png`, `favicon.svg`, `apple-touch-icon.png`, `assets/js/excel.js`, `kontrol-listeleri.js`, `personel-toplu.js`, `saglik-toplu.js` | aynı | görseller ve yardımcı betikler değişmemiş |

**Sonuç: 18 farklı / 10 aynı / 0 eksik.** (Aynı olan 10 = `manifest.webmanifest`, `.nojekyll` + bu 8 dosya.)
Paket, güvenlik düzeltmelerinden önce üretilmiş bir **anlık görüntüdür**;
"yeniden üretilmeden yüklenemez". **[Ç]**

---

## 5. `tools/yayin-hazirla.js` değerlendirmesi **[D]**

- İzin listesi sabit: `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`,
  **`README.md`** + `assets/` dizini (satır 31–38).
- Var olan `yayin/` klasöründe **hiçbir şeyi silmez/ezmez**; varsa `exit 1` (G2.10-D / D-1 kuralı).
  Bu tasarım güvenli, ancak **otomatik yeniden üretimi engelliyor**: klasör elle
  taşınmadan yeni paket üretilemiyor → Direct Upload için "temiz, tekrarlanabilir build" yok.
- Çıktı hedefi sabit (`yayin/`); `--hedef <dizin>` parametresi yok → CI'da artefakt
  klasörüne üretim yapılamıyor.
- `README.md` kopyalanması **kaldırılmalı** (satır 36) veya `README-YAYIN.md` gibi
  temizlenmiş bir sürüm kullanılmalı.
- `tools/yayin-dogrula.js` **URL tabanını `homepage`'den** okuyor ve `index.html` içindeki
  `?v=` damgaları + SHA-1 (8 karakter) ile canlı/yerel karşılaştırması yapıyor. **[D]**
  → Cloudflare Pages'e geçişte bu betik **tek satır ayarla** (homepage) çalışmaya devam eder;
    ancak **Access arkasındaki siteye 401 döneceği için** ya Access servis token'ı ya da
    `--atla` bayrağı gerekir. Bugün bu durum ele alınmamış. **[E]**

---

## 6. Eksik olan yayın güvenlik kapısı

- `tools/yayin-guvenlik-kapisi.js` **yok** (`tools/` 16 dosya: kontrol, belge-test, acil,
  demo-veri, personel/plan/saglik-aktar, ikon, liste, envanter, varlik-surum, yayin-hazirla,
  yayin-dogrula, hooks-kur…). **[Ç]**
- Bu kapı, Direct Upload öncesi şunları **derleme hatası** yapmalı:
  1. `yayin/` içinde `README.md`, `*.md`, `.git*`, `package*.json`, `test/`, `supabase/`, `tools/` **olmamalı**
  2. `sifre:\s*'\d+'`, `service_role`, JWT içinde `"role":"service_role"` **bulunmamalı**
  3. `@gmail.com`, `C:\Users\`, kullanıcı adı gibi PII desenleri **bulunmamalı**
  4. `index.html`'deki her `?v=` damgası `tools/varlik-surum.js --denetle` ile uyumlu olmalı
  5. `_headers` mevcut ve `Content-Security-Policy`, `X-Content-Type-Options`,
     `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` içermeli
- Kapı olmadan Direct Upload, "elle unutulan dosya" riskini **her sürümde** tekrarlar.

---

## 7. Cloudflare Pages Direct Upload — teknik fizibilite

| Ölçüt | Gereksinim | Mevcut | Sonuç |
|---|---|---|---|
| Dosya sayısı | ≤ 20.000 **[H]** | 28 **[Ö]** | ✔ |
| Dosya boyutu | ≤ 25 MiB/dosya **[H]** | en büyük dosya 327.431 B ≈ 320 KB (`kontrol-listeleri.js`) **[Ö]** | ✔ |
| Toplam boyut | pratikte sınırsız | 1.231 KB **[Ö]** | ✔ |
| Build gereksinimi | yok (Direct Upload) | statik, derleme yok | ✔ |
| Sunucu tarafı kod | yok (`_worker.js` gerekmez) | yok | ✔ |
| Göreli yollar | taşınabilirlik | `href/src` göreli, `base` yok, `github.io` referansı yok **[Ç]** | ✔ |
| Özel 404 | kökte `404.html` | var (1.305 B, `noindex`, göreli varlık) **[D]** | ✔ |
| manifest `start_url`/`scope` | mutlak yol tuzağı | `"./index.html"`, `"./"` **[D]** | ✔ |
| PWA ikonları | 192/512/maskable | dördü de tanımlı + `apple-touch-icon` linki **[D]** | ✔ |
| Service worker | çevrimdışı (opsiyonel) | **yok** → kurulabilir ama çevrimdışı çalışmaz **[Ç]** | ⚠ bilgi |
| Node sürümü | Wrangler Node 20+ | `>=22.22.2`, CI 24 **[D]** | ✔ |
| Ortam değişkeni/sır | gerekmez | sır istemciye gömülü (ayrı konu) | ✔/⚠ |
| CSP uyumu | satır içi script yok | 18 `<script src>`, satır içi `<script>` yok, `eval`/`new Function` yok, 3 satır içi `style=` **[Ç]** | ✔ (`'unsafe-inline'` yalnız `style-src`) |
| Dış kaynak | minimal | yalnızca `w3.org` (SVG ad alanı) + yorumdaki `xxxx.supabase.co` **[Ç]** | ✔ |

**Komut taslağı (uygulanmadı):**

```
npm run yayin                       # önce mevcut yayin/ taşınmalı (script aksi hâlde durur)
npx wrangler pages deploy yayin --project-name isg-takip-merkezi
```

### 7.1 Geçişte kırılacak noktalar

1. **URL değişimi**: `<proje>.pages.dev` (veya özel alan adı) → `homepage` alanı, README
   bağlantıları, yer imleri, yazdırılan belgelerdeki adresler. PWA `start_url` göreli
   olduğu için etkilenmez.
2. **`yayin-dogrula.js`**: `homepage` güncellenmezse eski GitHub Pages'i doğrulamaya devam eder.
3. **CI**: mevcut `kontrol.yml` yalnızca test + *GitHub Pages* canlı doğrulaması yapıyor;
   **deploy adımı yok**. Direct Upload için ya elle yükleme ya da
   `wrangler pages deploy` adımı + `CLOUDFLARE_API_TOKEN` sırrı gerekir.
4. **`.nojekyll`** işlevsiz kalır (zararsız, silinebilir).
5. **`_headers` yokluğu**: CF'de önbellek/başlık varsayılanları GitHub Pages'ten farklı
   olacak; `?v=` damgaları sayesinde önbellek riski düşük ama **HSTS/CSP yok**.
6. **Önizleme dağıtımları**: her yükleme yeni bir `<hash>.<proje>.pages.dev` üretir →
   Access politikası önizlemeleri kapsamazsa **eski sürümler herkese açık kalır**.

---

## 8. Cloudflare Access — fizibilite ve sınırlar

### 8.1 Neyi korur, neyi korumaz **[D][Ö]**

| Korunur | Korunmaz |
|---|---|
| HTML/JS/CSS kabuğuna erişim (Access arkasında kimlik doğrulama) | Supabase `anon` JWT (istemcide, herkese açık; `"role":"anon"`, `ref: <CANLI_PROJE_REF>`, `exp` ~2036) **[Ö]** |
| Arama motoru ve rastgele ziyaretçi | Oda kodu (`<ORTAK_ODA_KODU_MASKELENDI>`) — **ortak sır, istemcide düz metin** **[D]** |
| Önizleme URL'lerinin gizliliği (politika tanımlıysa) | Uygulama içi kimlik doğrulama: `giris.js` şifreyi **düz metin** karşılaştırıyor, kullanıcı listesi istemcide **[D]** |
| — | RLS izin verirse doğrudan `https://<CANLI_PROJE_REF>.supabase.co/rest/v1/isg_veri` çağrısı **[D: proje dosyası "hâlâ anon'a tam okuma/yazma" diyor] [E: canlı politika ölçülmedi]** |

> Kritik: Access + istemci tarafı şifre = **iki katman ama tek gerçek sınır RLS**.
> `assets/js/bulut-kimlik.js` başlık yorumu (satır 18–25) canlı politikada
> `for all to anon using (true) with check (true)` bulunduğunu ve
> `20261110_b3_anon_kapatma.sql`'in **"UYGULANMAMIŞTIR"** olduğunu söylüyor. **Bu yorum
> bayat:** söz konusu dosya arşivlenmiş, yerine `20261109 → 20261111 → 20261112 → 20261113`
> zinciri gelmiş (`MIGRASYON-DURUM.md`). Depoda bu konu için **6 migration** var
> (`20261108_r4_auth_rls` … `20261113_b3_p3a_anon_yetki_kapatma`); `20261112` on adımlı
> politika setiyle `for all` politikasını **düşürüyor**.
> **Çelişki:** H-9 §3.3 ölçümü fonksiyon düzeyinde `anon = false` (kapalı) gösteriyor, dosya
> başlıkları ise "uygulanmadı" diyor. Veritabanına bağlanılmadığı için **tablo/RLS durumu bu
> oturumda doğrulanmadı**; `supabase_migrations.schema_migrations` + `pg_policies` sorgusuyla
> kapatılmalı (F2). **[D][Ö][E]**

### 8.2 `*.pages.dev` ve Access **[E]**

- `pages.dev` kullanıcı bölgesinde (zone) değildir; Access uygulamaları normalde **bölge
  içindeki** ana bilgisayar adlarına bağlanır. Cloudflare'in Pages için sunduğu
  "Access policy" akışının bugünkü davranışı bu oturumda **doğrulanamadı** (doküman
  getirme boş döndü).
- **Kesin çözüm (önerilen):** Cloudflare'de barındırılan bir **özel alan adı**
  (`isg.<domain>`), Pages'e *custom domain* olarak bağlanır, Access uygulaması bu
  alan adına tanımlanır. Böylece `pages.dev` varsayılan adı **kapatılabilir** veya
  ayrı politika ile sınırlandırılabilir.
- Özel alan adı yoksa alternatifler: (a) `*.pages.dev` + Access'i dene (belirsiz **[E]**),
  (b) Access'i atlayıp yalnızca uygulama içi kimlik + RLS ile yetin (önerilmez),
  (c) küçük bir Worker proxy arkasına al (ek karmaşıklık, Direct Upload avantajını azaltır).

### 8.3 Pilot önerisi (uygulanmadı)

| Adım | İş | Risk |
|---|---|---|
| P1 | `isg-takip-merkezi-test` adında **ayrı** Pages projesi; paket tazelendikten sonra yükle | düşük |
| P2 | Özel alan adı + Access politikası: yalnızca 2–3 e-posta (sahip + test kullanıcısı) | düşük |
| P3 | Önizleme (`*.<proje>.pages.dev`) ve üretim için **aynı** politika; varsayılan `pages.dev` adını kapat | orta (**[E]** davranış) |
| P4 | `yayin:dogrula` betiğini Access'e uyarla (servis token'ı veya `CF-Access-Client-Id/Secret`) | düşük |
| P5 | 1 hafta paralel yayın: GitHub Pages açık kalsın, CF yalnızca davetli kullanıcılara | düşük |
| P6 | Kesme: `homepage` güncelle, GitHub Pages'i arşivle (silme değil) | orta |

---

## 9. R15 bulgularının R16 doğrulaması

| # | R15 iddiası | R16 durumu | Kanıt |
|---|---|---|---|
| 1 | Varsayılan şifre `<ESKI_VARSAYILAN_PAROLA>` yayında | **YANLIŞ (canlı için)** — canlı `varsayilan-veri.js` 13.036 B ve `sifre: ''`; canlı = `origin/main` (git blob SHA-1). **Doğrusu: `<ESKI_VARSAYILAN_PAROLA>` yalnızca bayat `yayin/` paketinde** (migration riski) | [Ç][D] |
| 2 | README'de sahip PII'si | **DOĞRULANDI, hatta daha geniş**: canlı README 156.169 B; 1× `@gmail.com`, 1× GitHub kullanıcı adı, **1× `C:\Users\<KULLANICI>\...` yerel yolu**. `service_role`/`eyJ` **yok** (temiz) | [Ç] |
| 3 | README pakete giriyor | **DOĞRULANDI** (`yayin-hazirla.js` satır 36) | [D] |
| 4 | `test/`, `supabase/`, `tools/`, `package.json` yayında | **GÜNCELLENMELİ**: dizinler 404; **`package.json` ve `README.md` 200** | [Ç] |
| 5 | İkon/favicon eksik | **YANLIŞ**: 192/512/maskable/svg + `apple-touch-icon` + manifest linki tam | [D] |
| 6 | Service worker yok | **DOĞRULANDI** (`serviceWorker`/`caches.` sayısı 0) → çevrimdışı yok | [Ç] |
| 7 | `pages.dev` Access belirsizliği | **HÂLÂ BELİRSİZ [E]** | — |
| 8 | İki rakip Pages tabanı (`<ORTAK_ODA_KODU_MASKELENDI>` vs `<GITHUB_KULLANICI>`) | **ÇÖZÜLDÜ**: `<ORTAK_ODA_KODU_MASKELENDI>` bir oda kodu; tek taban `homepage` | [D][Ç] |
| 9 | `yayin/` kaynakla eşit | **YANLIŞ**: 18/28 farklı (bayat paket) | [Ç] |
| 10 | Güvenlik kapısı var | **YANLIŞ**: `tools/yayin-guvenlik-kapisi.js` yok; `_headers`/`_redirects` yok | [Ç] |
| 11 | Canlı GitHub Pages = yayınlanan sürüm mü? | **DOĞRULANDI**: 7/7 kritik dosyada canlı = `origin/main` (git blob SHA-1). Yerel dal 2 commit ileride, yani **düzeltmeler henüz yayınlanmadı** | [Ç] |

---

## 10. Risk tablosu

| ID | Risk | Olasılık | Etki | Öncelik | Azaltım |
|---|---|---|---|---|---|
| R1 | Bayat `yayin/` paketinin olduğu gibi yüklenmesi → `<ESKI_VARSAYILAN_PAROLA>` şifresi ve eski kodun yeni adrese taşınması | **Yüksek** | Kritik | **P0** | Paketi yeniden üret; güvenlik kapısını zorunlu kıl |
| R2 | Yayın hattı kayması: canlı = `origin/main`, ama dal 2 commit ileride **ve çalışma ağacında 12 dosya commit edilmemiş**; `yayin/` paketi daha da eski | **Kesin (mevcut)** | Yüksek | **P0** | Değişiklikleri commit et → `origin/main`'e birleştir → dağıt; paketi yeniden üret; tek kaynak = `origin/main` |
| R3 | `README.md`'nin (PII + kurulum + şifre anlatımı) yayında ve pakette olması | **Kesin** | Yüksek | **P0** | İzin listesinden çıkar; README'yi temizle; yayından kaldır |
| R4 | `_headers` yokluğu → CSP/HSTS/`X-Content-Type-Options` yok | Yüksek | Orta | **P1** | CF `_headers` ekle (10.1) |
| R5 | Access yalnızca kabuğu korur; canlı Supabase tablo/RLS durumu **doğrulanmadı** (`bulut-kimlik.js` "anon'a tam okuma/yazma" diyor, H-9 ölçümü fonksiyon yetkisini kapalı gösteriyor) | **Orta (belirsiz)** | Kritik | **P0** | `pg_policies` + `schema_migrations` ile ölç; eksikse `20261109→11→12→13` zincirini uygula; R4 Auth zorunlu |
| R6 | Önizleme dağıtımları politika dışı kalıp herkese açık olması | Orta | Yüksek | **P1** | `*.<proje>.pages.dev` için ayrı Access uygulaması |
| R7 | `pages.dev` Access desteğinin belirsizliği | Orta | Orta | **P2** | Özel alan adı ile kesinleştir |
| R8 | `yayin:dogrula` Access arkasında 401 alıp CI'ı kırar | Yüksek | Orta | **P2** | Servis token'ı / `--atla` |
| R9 | Dağıtımın CI'da olmaması → "elle unutulan yükleme" | Orta | Orta | **P2** | `wrangler pages deploy` adımı + token sırrı |
| R10 | PWA çevrimdışı beklentisi (SW yok) | Düşük | Düşük | **P3** | Beklentiyi dokümante et veya SW ekle |
| R11 | Oda kodunun istemcide ortak sır olması | Orta | Orta | **P3** | RLS + oda kodunu rotasyona açık tut |

### 10.1 Önerilen `_headers` taslağı (uygulanmadı)

```
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://<CANLI_PROJE_REF>.supabase.co; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

> `style-src 'unsafe-inline'` gerekli: `index.html` içinde 3 satır içi `style=` var **[Ç]**;
> JS'in `innerHTML` ile ürettiği işaretlemede satır içi stil kullanılıyorsa bu da kapsanır.
> `connect-src` yalnızca gerçek Supabase projesine açılmalı (`xxxx.supabase.co` yalnızca
> yorumdur, istek üretmez).

---

## 11. Kullanıcı kararları (engelleyici)

| # | Karar | Neden gerekli |
|---|---|---|
| K1 | Özel alan adı var mı, Cloudflare'de mi barındırılıyor? | Access'in `pages.dev` belirsizliğini kapatır |
| K2 | Access ile kimler girecek (e-posta listesi / Google / Microsoft)? | Politika ve pilot kapsamı |
| K3 | GitHub Pages ne olacak: paralel, arşiv, kapat? | R2/R3 sızıntısının süresi buna bağlı |
| K4 | `README.md` yayın paketinde kalacak mı? (öneri: **hayır**) | P0 |
| K5 | Yönetici hesabı (`u1`, e-posta + `sifre: ''`) korunacak mı; ilk girişte şifre belirleme akışı zorunlu mu? | `<ESKI_VARSAYILAN_PAROLA>` riski paket kaynaklı; hesap politikası netleşmeli |
| K6 | Direct Upload elle mi, CI ile mi? | Token/sır ve süreç tasarımı |
| K7 | `yayin-hazirla.js`'e `--hedef` + `README` çıkarma değişikliği onaylanıyor mu? | Tekrarlanabilir build şartı |

---

## 12. Yol haritası (F0–F6) — güncellenmiş

| Faz | İçerik | Çıktı | Durum |
|---|---|---|---|
| **F0** | Kanıt toplama (bu rapor) | R16 | ✔ tamam |
| **F1** | **P0 temizliği**: `README.md` izin listesinden çıkar + canlı README'yi yayından kaldır; bayat `yayin/` arşivle; `calisma/b3-guvenlik`'i `origin/main`'e birleştirip yeniden dağıt; `pg_policies`/`schema_migrations` ile RLS'i ölç, eksikse `20261109→11→12→13` zincirini uygula | yama + doğrulama | ⏳ sıradaki |
| **F2** | Paket yenileme: `yayin/` arşivle → `--hedef` desteği → yeni paket → SHA-256 parite %100 | taze `yayin/` | bekliyor |
| **F3** | `tools/yayin-guvenlik-kapisi.js` + `_headers` + `yayin:dogrula` uyarlaması | kapı + başlıklar | bekliyor |
| **F4** | Cloudflare Pages **test** projesi (Direct Upload) + özel alan adı + Access pilotu (2–3 kullanıcı) | pilot URL | K1/K2'ye bağlı |
| **F5** | Önizleme politikaları, `pages.dev` kapatma, CI dağıtımı | üretim benzeri akış | bekliyor |
| **F6** | Kesme + GitHub Pages arşivi + R17 kapanış raporu | yeni yayın modeli | bekliyor |

**Sıradaki görev önerisi:** **F1** — P0 yaması (README/PII kaldırma, bayat `yayin/`
arşivleme, `origin/main`'e birleştirme, RLS'in SQL ile ölçülüp eksikse uygulanması) ve
canlıya yansıtma; bu yapılmadan Cloudflare'e geçiş riskleri taşır.

---

## 13. Sonuç

- **Fizibilite: EVET.** Site, Cloudflare Pages Direct Upload için teknik engel içermiyor
  (28 dosya / 1,2 MB, göreli yollar, geçerli manifest, özel 404, satır içi script yok).
- **Access: KOŞULLU.** `pages.dev` belirsizliği ve Access'in veri katmanını korumaması
  nedeniyle **özel alan adı + RLS** olmadan güvenlik iddiası kurulamaz.
- **Engelleyici bulgu (düzeltilmiş):** Yayındaki site **temiz** (canlı = `origin/main`,
  varsayılan şifre yok), ancak **yerel dal 2 commit ileride ve yayınlanmamış**; `yayin/`
  paketi ise daha da eski ve **çalışan `<ESKI_VARSAYILAN_PAROLA>` şifresi** içeriyor. Ayrıca canlı `README.md`
  sahip PII'si yayınlıyor ve Supabase tablo/RLS durumu **ölçülmedi** (belge ile ölçüm
  çelişiyor). **F1–F3 tamamlanmadan yükleme yapılmamalı.**
- Bu rapor **kanıta dayalıdır**: satırların tamamı [D]/[Ö]/[Ç] etiketli ölçümlere dayanır;
  yalnızca `pages.dev` Access davranışı ve RLS'in *veritabanındaki fiilî* durumu **[E]**
  olarak işaretlenmiş ve K1/F1'e bağlanmıştır.

---

### Durum bloğu

| Alan | Değer |
|---|---|
| Mod | Salt okunur inceleme + tek rapor dosyası |
| Değişen site dosyası | 0 |
| Git mutasyonu | 0 (commit/push/branch yok) |
| Platform mutasyonu | 0 (GitHub Pages ve Cloudflare ayarlarına dokunulmadı) |
| Kanıt durumu | Dolu: canlı HTTP matrisi (10 yol + 7 dosya indirmesi), 28 dosyalık SHA-256 parite tablosu, 7/7 git blob SHA-1 karşılaştırması, JWT çözümü (`role: anon`), `git rev-list` (0 geride / 2 ileride) |
| Açık kalan doğrulama | `*.pages.dev` + Access davranışı **[E]**; Supabase tablo/RLS fiilî durumu **[E]** (dosya başlıkları "uygulanmadı", H-9 fonksiyon ölçümü "anon kapalı" diyor → çelişki) |
| Önerilen sonraki adım | F1 — P0 temizliği (README/PII, bayat paket, `origin/main` birleştirme, RLS ölçümü/uygulaması) |
| Rapor sürümü | v2 — canlı ölçümlerle düzeltilmiş (v1'deki "canlıda `<ESKI_VARSAYILAN_PAROLA>`" iddiası geçersiz) |

