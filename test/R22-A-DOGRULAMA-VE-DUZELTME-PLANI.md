# R22-A — R22 GÜVENLİK RAPORU DOĞRULAMA VE GÜVENLİ DÜZELTME YOL HARİTASI

**Proje:** İSG Takip Merkezi (statik istemci + Supabase PostgREST)
**Belge türü:** Bağımsız doğrulama (yalnız analiz) — **uygulama yapılmadı**
**Doğrulanan belge:** `test/R22-GUVENLIK-DENETIM-RAPORU.md` (413 satır)
**Dal / HEAD:** `calisma/b3-guvenlik` / `5ec6fd0` (değişmedi)
**Tarih:** 25.11.2026

> **Sır hijyeni:** Bu belgede Supabase URL'i, proje ref'i, anon/`service_role`
> anahtarı, JWT, bağlantı dizesi **ve oda kodu** yazılmamıştır. Kanıtlar yalnız
> `dosya:satır` referansı ve davranış tanımıyla verilir. Kişisel e-posta
> örnekleri maskelenmiştir.

---

## 1. GÖREV KAPSAMI

Bu görev **yalnızca analiz ve raporlama**dır. Yapılanlar:

- R22 raporunun tamamı okundu (satır 1–413).
- Dört CRITICAL bulgu (B-01…B-04) kaynak dosyalar üzerinden **yeniden** doğrulandı.
- Test sayıları (47 / 17 / 28 / 2 / 3) tek tek test kimliklerine ayrıştırılarak denetlendi.
- Mevcut mimari ile hedef mimari karşılaştırıldı; aşamalı düzeltme yol haritası çıkarıldı.

**Yapılmayanlar (kesin):** Supabase'e bağlanma, TEST/PROD sorgusu, HTTP isteği,
`.env.test` oluşturma/değiştirme, anahtar isteme/görüntüleme, SQL/migration
çalıştırma, GRANT/REVOKE/DDL/DML, kaynak dosya değişikliği, commit/push/deploy.

**Önceki kararlar korunmuştur:** TEST/PROD ayrımı, PRODUCTION'a erişmeme, H.12-A
SQL arşivine dokunmama, P4/Auth doğrulama sırasını atlamama, `ISG_OTOMATIK_PUSH=0`,
Cloudflare yayın paketi ve DNS/alan adı ayarlarına müdahale etmeme, yayın
dondurma kararı.

---

## 2. İNCELENEN DOSYALAR

| # | Dosya | Amaç |
|---|---|---|
| 1 | `test/R22-GUVENLIK-DENETIM-RAPORU.md` | Doğrulanan belge (tamamı) |
| 2 | `assets/js/bulut.js` | Ağ katmanı, gövde üretimi, koşullu yazma |
| 3 | `assets/js/bulut-kimlik.js` | Gömülü yapılandırma, güvenlik notları (değerler okunmadı/yazılmadı) |
| 4 | `assets/js/giris.js` | Kimlik doğrulama akışı, ilk kurulum, sıfırlama |
| 5 | `assets/js/yetki.js` | Oturum, rol/kapsam kararı, mutatör sarmalayıcıları |
| 6 | `assets/js/depo.js` | Yerel depo, birleştirme, parola yazımı, denetim izi, sağlık kasası |
| 7 | `assets/js/saglik-takip.js` | Sağlık alanları, XOR mekanizması |
| 8 | `assets/js/uygulama.js` | Kullanıcı formu parola kuralı |
| 9 | `assets/js/varsayilan-veri.js` | Parola alt sınırı sabiti, varsayılan hesaplar |
| 10 | `index.html` | Parola alanı placeholder'ı |
| 11 | `supabase/migrations/20261111_b3_p2_sema_onarim.sql` | `isg_oda`, `isg_uyelik` şeması |
| 12 | `supabase/migrations/20261112_b3_p3_rls_tek_model.sql` | Politikalar, `isg_uye*`, risk notları |
| 13 | `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql` | `anon` EXECUTE kesimi |
| 14 | `supabase/MIGRASYON-DURUM.md` | Uygulama/doğrulama durumu (§3, §7) |
| 15 | `test/sema_rls_test.js` | Statik RLS denetimi (çalıştırıldı) |
| 16 | `package.json` | Test komut zinciri |

**Ek doğrulama komutları (salt okunur, veritabanı yok):**
`node test/sema_rls_test.js` → **exit 0** (71 `PASS`, 0 `FAIL`),
`node tools/kontrol.js` → **exit 0**, `node tools/belge-test.js` → **exit 0**.

---

## 3. R22 RAPORUNUN DOĞRULANMASI (ÖZET)

| Bulgu | R22 iddiası | Bu doğrulamanın sonucu | Not |
|---|---|---|---|
| **B-01** | `isg_veri` üzerinde `anon` tam okuma/yazma | **DOĞRULANDI (statik)** — ancak ölçüm değil, **projenin kendi beyanı** | Canlı politika metni hâlâ `ENGEL` |
| **B-02** | Kimlik doğrulama tamamen istemci; parolalar düz metin | **DOĞRULANDI** | Rol kaynağı ifadesi bir cümle düzeltmesi istiyor |
| **B-03** | Sağlık verisi "şifreli" ama sabit anahtarlı XOR | **MEKANİZMA DOĞRULANDI / ETKİ KISMEN YANLIŞ** | "bulutta fiilen açık" iddiası **çürütüldü** |
| **B-04** | RLS/Auth migration canlıya uygulanmadı | **DOĞRULANDI (dosya başlıkları)** | Canlı karşılığı `ENGEL` |
| **B-21** | Belge çelişkisi | **DOĞRULANDI, ancak yorum düzeltilmeli** | `:67` uygulamayı değil, ön kontrolleri kastediyor |

### 3.1 R22'de düzeltilmesi gereken noktalar (errata)

| # | Yer | Sorun | Doğrusu |
|---|---|---|---|
| E-1 | R22 §8 **B-03** | "…hem cihazda **hem bulutta** fiilen açık" ve "B-01 ile birleşince anon anahtarı olan herkesin erişiminde" | Sağlık kayıtları **bulut gövdesine girmiyor**: `bulut.js:996-1002` alan listesinde `saglikTakip` yok, `:1018-1019` üstelik `kopya.saglikTakip = []` ile zorla boşaltılıyor. Veri yalnız `localStorage['isgtakip.saglik.kasa']` içinde (`depo.js:1882`, `:3276-3293`). B-03 **cihaz/at-rest** riskidir; B-01 ile **birleşmez** |
| E-2 | R22 §4.1 | "`test/sema_rls_test.js` (72 iddia)" | Ölçülen: **71** `PASS` satırı (`^PASS` sayımı), 0 `FAIL`, exit 0 |
| E-3 | R22 §7 | "Toplam 47" ile "17+28+2+3" toplamının 50 çıkması | Kısmi ENGEL bir **dördüncü kova değil**, T-24/T-31/T-43 üzerine binen **etiket**. Bkz. §7 |
| E-4 | R22 §10 B-21 | `MIGRASYON-DURUM.md:67` "uygulandı/doğrulandı" gibi okunuyor | `:67` başlığı **"Doğrulandı (test projesinde, kullanıcı tarafından)"** olup altındaki V-2/V-3, Ö-2, Ö-3, Ö-5 **ön kontrol** sonuçlarına aittir; migration'ın uygulandığını söylemez. Çelişki yine gerçektir: aynı belge `:169` "Test Supabase projesi yok" der |

> **Sonuç:** R22'nin **CRITICAL sayısı ve yönü doğrudur**. Düzeltme gerektiren tek
> maddi hata B-03'ün bulut iddiasıdır; bu, B-03'ün ciddiyetini azaltır ama
> ortadan kaldırmaz (özel nitelikli veri, gerçek şifreleme olmadan, paylaşılan
> cihazda ve tarayıcı profili/yedeğinde açık).

---

## 4. CRITICAL BULGULARIN KANITLARI

### 4.1 B-01 — `isg_veri` üzerinde `anon` rolüne tam okuma/yazma

| Alan | İçerik |
|---|---|
| **Dosya / satır** | `supabase/migrations/20261112_b3_p3_rls_tek_model.sql:27` (politika envanteri), `:43-45` (kapsam dışı kararı), `:193-194` ("`anon` rolüne BURADA DOKUNULMAZ"), `:239-244` (açık risk notu) |
| | `assets/js/bulut.js:26` (`TABLO = 'isg_veri'`), `:601-605` (`apikey` + `Authorization: Bearer <anon>`), `:628` (`/rest/v1/isg_veri…`), `:1271-1275` (`PATCH ?oda=eq.…` gövde `{veri, guncelleme}`) |
| | `assets/js/bulut-kimlik.js:16-21` (yayındaki sitede açığın açık olduğunun proje tarafından itirafı) |
| **Davranış** | İstemci, gömülü **anon** anahtarıyla doğrudan PostgREST'e yazıyor. `isg_veri` tek satırlık JSONB bloğu; tüm kurumlar/işyerleri/personel/denetim aynı satırda. Erişim yalnız oda kodunun (`?oda=eq.…`) bilinmesine bağlı. |
| **Güvenlik etkisi** | Oda kodunu bilen herkes tüm veri kümesini **okur, değiştirir, siler**. Sunucu tarafında kiracı (kurum) izolasyonu yok; gizlilik "güvenlik-by-obscurity" düzeyinde. |
| **Doğrulama durumu** | **Statik olarak doğrulandı; canlı ölçüm YOK.** R22'nin kanıt gösterdiği `using(true) with check(true)` metni bir **yorum satırıdır** (`:27`, `bulut-kimlik.js:18-19`), `pg_policies` çıktısı değildir. |
| **Yanlış yorumlanabilecek noktalar** | (a) Politika metni **ölçülmedi**; T-24/T-45/T-35 bu nedenle `ENGEL` bileşeni taşır. (b) Açığın *varlığı* bağımsız biçimde üç yerde proje tarafından yazılı kabul edilmiştir (`20261112:239-244`, `bulut-kimlik.js:16-21`, `MIGRASYON-DURUM.md:84-86`) → **yüksek olasılıklı**, fakat "kanıtlanmış" değil. (c) `isg_veri` DDL'i repoda yok (B-09), kolon/izin yapısı da doğrulanamaz. |

### 4.2 B-02 — İstemci tarafı kimlik doğrulama ve düz metin parola

| Alan | İçerik |
|---|---|
| **Dosya / satır** | `assets/js/giris.js:38-58` — `kullaniciDogrula`; karşılaştırma `String(kullanici.sifre) !== String(sifre)` (`:56`) |
| | `assets/js/depo.js:3062-3075` — `sifreGuncelle`: `kullanici.sifre = String(yeniSifre)` (`:3065`); `assets/js/uygulama.js:3452-3464` — alt sınır **4** |
| | `assets/js/yetki.js:9` (`OTURUM_ANAHTAR`), `:155-171` (`localStorage` okuma/yazma), `:175-196` (oturum nesnesi: `rol: rolCoz(kullanici.rol)`, `isyerleri`, `tumIsyerleri` **istemci kaydından**), `:198-207` (`{ kullaniciId, giris }`) |
| **Davranış** | Parola hiçbir zaman özetlenmiyor; düz metin olarak yerel depoda (`localStorage['isgtakip.veri'].kullanicilar[].sifre`) tutuluyor ve düz metin karşılaştırılıyor. Oturum = `localStorage`'da tek bir `kullaniciId`; imza, token, TTL yok. Rol/kapsam her istekte bu yerel kayıttan türetiliyor. |
| **Güvenlik etkisi** | (a) Yerel depoyu yazabilen (DevTools, XSS, ortak cihaz profili) kişi `kullanicilar[].rol` / `tumIsyerleri` / `isyerleri` alanlarını değiştirip **kendine sistem yöneticisi** yetkisi verir. (b) `kullaniciId` değiştirilerek başka hesap taklit edilir. (c) Parolalar yedek/tarayıcı profiliyle sızar; parola yeniden kullanımı varsa yatay yayılma. |
| **Doğrulama durumu** | **Doğrulandı** (kod yolu uçtan uca okunabilir, varsayım yok). |
| **Düzeltme gereken ifade** | R22 "rol, istemcinin okuduğu JSONB'den türetiliyor" diyor. Kesin hâli: rol **yerel depodaki kullanıcı kaydından** türetiliyor; bu kayıt bulut blob'undan gelen kayıtlarla **birleştirildiği** için (`depo.js:1812-1848`, kayıt bazlı damga seçimi) buluta yazabilen bir saldırgan, damgası daha yeni bir `kullanicilar[]` kaydı göndererek yerel rolü **dolaylı** olarak değiştirebilir. Etki aynı, mekanizma iki adımlı. |
| **PASS ile çelişki yok** | `sifreAktarimi: false` (`bulut-kimlik.js:56`) ve `bulut.js:1004-1029` gerçekten `sifre` alanını gövdeden **siliyor** → T-38 PASS geçerlidir. Bu, saklama ve yetki sorununu çözmez. |

### 4.3 B-03 — Sağlık verisinde sabit anahtarlı XOR (etkisi düzeltilmiş)

| Alan | İçerik |
|---|---|
| **Dosya / satır** | `assets/js/saglik-takip.js:33-36` (kendi yorumu: *"gerçek güvenlik sınırı değildir"*), `:37` (`SIFRE_ANAHTAR` sabiti), `:39-45` (`xorCevir`), `:61-65` (`sifrele` = `'sg2:'` + `btoa(xor(bayut(metin)))`), `:66-81` (`coz`, etiketsiz eski kayıt için ikinci çözme yolu), `:83-101` (alan bazlı uygulama), `:31` (gizli alan listesi: kan grubu, alerji, kronik hastalık, ilaç, engel durumu, çalışma yasağı, notlar) |
| **Depolama** | `depo.js:1882` (`localStorage['isgtakip.saglik.kasa']`), `:3276-3293` (`saglikTakipKaydet`), `:3329-3345` (erişim talepleri) |
| **Bulut** | `bulut.js:996-1002` — `GOVDE_ALANLARI` içinde `saglikTakip` **yok**; `:1018-1019` — `kopya.saglikTakip = []` (yorumu: *"Sağlık verisi paylaşılan gövdeye girmez"*) |
| **Davranış** | Sağlık alanları `xorCevir` + `btoa` ile "şifreleniyor"; anahtar yayınlanan JS dosyasının içinde sabit. Desen: `SIFRE_ISARETI + base64(metin XOR sabit)`. |
| **Güvenlik etkisi** | **Kodlama, şifreleme değil.** Anahtar herkese açık olduğundan gizlilik sağlamaz; yalnızca düz metin araması/DOM grep engellenir. Veri **cihazda** (localStorage) korumasız durumdadır: ortak bilgisayar, tarayıcı profili kopyası, cihaz yedeği, XSS. Özel nitelikli sağlık verisi olduğu için KVKK açısından "şifreli" denemez. |
| **Doğrulama durumu** | **Mekanizma doğrulandı. Etki ifadesi kısmen yanlış (E-1).** |
| **DÜZELTME** | R22 B-03'ün *"hem cihazda hem bulutta fiilen açık"* ve *"anon anahtarı olan herkesin erişiminde"* cümleleri **geçersizdir**: sağlık kayıtları paylaşılan gövdeye hiç girmiyor. Doğru risk: **at-rest / cihaz düzeyi**. Aynı kasada tutulan erişim talepleri ve çalışma kitapları da aynı korumasızlıkta; "yönetici onayı" kapısı istemcide olduğu için atlanabilir. |

### 4.4 B-04 — RLS/Auth modelinin canlıya uygulanmamış olması

| Alan | İçerik |
|---|---|
| **Dosya / satır** | `supabase/migrations/20261111_b3_p2_sema_onarim.sql:3-5`, `20261112_b3_p3_rls_tek_model.sql:3-5`, `20261113_b3_p3a_anon_yetki_kapatma.sql:3-4` → aynı ibare: **"DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR."** |
| | `supabase/MIGRASYON-DURUM.md:169-173` — *"Gerçek PostgreSQL doğrulaması yapılmadı. Test Supabase projesi yok."* |
| | `test/sema_rls_test.js` — bu ibarenin **korunmasını zorunlu** kılan statik iddia (ibare kaldırılırsa test kırmızıya döner) |
| **Davranış** | `isg_uye()`, `isg_uye_yazar()`, komut başına SELECT/INSERT/UPDATE politikaları, `REVOKE DELETE` ve `isg_uyelik`/`isg_oda` kısıtları **hiçbir ortamda yürürlükte değil**. |
| **Güvenlik etkisi** | Koruma yalnız kâğıt üzerinde. `authenticated` yolu fiilen yok; uygulama anon ile çalışmaya devam ettiği için hedef model devreye girse bile anon açığı (B-01) yetkiyi fiilen geniş bırakır. |
| **Doğrulama durumu** | **Doğrulandı (statik, dosya başlıkları).** Canlı durum: `ENGEL`. |
| **Yanlış yorumlanabilecek nokta** | `PASS (statik)` işaretli RLS maddeleri (T-31…T-34, T-42) **tasarımın** doğruluğunu gösterir, yürürlüğünü göstermez. Ayrıca çelişki vardır: `MIGRASYON-DURUM.md:67` ve 18.11.2026 CSV arşivi `isg_rol_*` fonksiyonlarının **bir projede var olduğunu** gösteriyor; yani "hiçbir şey uygulanmadı" ifadesi tüm migration'lar için değil, **P2/P3/P3-a** için geçerlidir. Hangi projede ne olduğu tek kaynakta yazılmalıdır (B-21). |

---

## 5. HIGH BULGULARIN DEĞERLENDİRMESİ

| No | Doğrulama | Kanıt (yeniden kontrol edildi) | Değerlendirme / nüans |
|---|---|---|---|
| **B-05** | **DOĞRULANDI** | `yetki.js:155-171` (okuma/yazma), `:198-207` (`{kullaniciId, giris}`), `:209-220` (yalnız yerel silme) | Oturumda TTL, yenileme, iptal, cihaz listesi yok; `giris` alanı yalnız yazılıyor, hiçbir yerde **denetlenmiyor** |
| **B-06** | **DOĞRULANDI (istemci)** | `yetki.js:241-248` (`tumunuGorur`), `:259-265` (`kapsamHesapla`) | Kapsam kararı tamamen istemcide; doğrudan REST çağrısı bu filtreden geçmez. Hedef modelde yalnız **satır (oda)** düzeyi RLS var, **işyeri/alan** düzeyi yok |
| **B-07** | **DOĞRULANDI** | `depo.js:3256-3266` (`veri.denetim.unshift`, `slice(0,400)`), `:3268-3270` (`denetimTemizle`); aynı blob buluta gidiyor (`bulut.js:1001`) | Denetim izi silinebilir, 400 kayıtta kırpılır, damgası istemci yazar → adli kanıt değeri yok |
| **B-08** | **DOĞRULANDI** | `bulut-kimlik.js:26-57` tek yapılandırma; `bulut.js`'te ortam seçici yok; `MIGRASYON-DURUM.md:169` | İkinci ortam yok → hiçbir düzeltme güvenli denenemez. **Yol haritasının 0. aşaması budur** |
| **B-09** | **DOĞRULANDI** | `supabase/migrations/*.sql` içinde `create table` yalnız: `20261108` (isg_uyelik), `20261110` (Model-1 ×2), `20261111` (isg_oda, isg_uyelik). **`isg_veri` DDL'i hiç yok** | Şema yeniden üretilemez; "canlıda ne var" cevapsız. `KURULUM-BULUT.md` §2 elle kurulum tek kaynak |
| **B-10** | **DOĞRULANDI** | `bulut.js:1260-1275` (CAS: `?oda=eq.&guncelleme=eq.`), `:35` (`CAKISMA_DENEME = 2`), `:1291-1300` (0 satır → çakışma) | Tek satır + tüm gövde yazımı: eşzamanlı yazımda **son yazan kazanır**; alan düzeyi birleştirme yalnız istemcide (`depo.js:1812-1848`). Deneme sınırı aşılırsa yerel veri kirli kalır |

**Ek HIGH notu (R22'de ayrı madde değil):** `depo.js:1848` birleştirmesi uzak kayıtları da kapsıyor ve `sifreKuraliUygula` yalnız `sifre` alanını temizliyor; `rol`, `kurumId`, `tumIsyerleri`, `isyerleri` alanları buluttan gelen kayıttan **aynen** alınabiliyor. B-02/B-06'nın somut saldırı yolu budur ve ayrı düzeltme maddesi hak eder (bkz. §9/A2).

---

## 6. MEDIUM / LOW BULGULAR

| No | R22 riski | Doğrulama | Kanıt / not |
|---|---|---|---|
| B-11 | MEDIUM | **DOĞRULANDI** | `pg_default_acl` bulgusu CSV arşivine dayanır; `MIGRASYON-DURUM.md:78-80` "değiştirilmedi" diyor. **Canlı ölçüm `ENGEL`** (arşiv proje kimliğini kanıtlamaz) |
| B-12 | MEDIUM | **DOĞRULANDI** | `uygulama.js:3457` ve `:3461` → `sifre.length < 4`; `index.html:398` → "En az 4 karakter"; `varsayilan-veri.js:38` → `SIFRE_MIN_UZUNLUK = 8`; `giris.js:86-89` sabiti okuyor. **Üç farklı kural aynı üründe** |
| B-13 | MEDIUM | **DOĞRULANDI** | `giris.js:38-58` yolunda sayaç/gecikme yok; istemci döngüsü sınırsız. Not: sunucu tarafı Auth'a geçilince bu madde **kendiliğinden** kapanır (Supabase tarafı oran sınırı) |
| B-14 | MEDIUM | **DOĞRULANDI** | `saglik-takip.js:37` sabit anahtar; desen gereği her gizli değer koda gömülmemeli |
| B-15 | LOW | **DOĞRULANDI** | `varsayilan-veri.js:59` varsayılan `u1` hesabında **gerçek kişisel e-posta** (burada maskelendi: `me…@gmail.com`). Yayın paketinde görünür |
| B-16 | LOW | **DOĞRULANDI** | `index.html:398` placeholder metni (B-12 ile aynı kök) |
| B-17 | LOW | **DOĞRULANMADI (bu görevde)** | XLSX CDN/SRI iddiası R19/R21 raporlarına dayanıyor; `index.html` script etiketleri bu görevde satır satır denetlenmedi → **kanıt tekrar üretilmedi** |
| B-18 | INFO | **DOĞRULANDI** | anon anahtarının publik olması tasarım gereği; gizli anahtar gibi davranılmamalı |
| B-19 | INFO | **DOĞRULANDI** | `bulut.js:636-652` sunucu `message/details/hint` alanlarını **okumuyor**, sabit metin üretiyor |
| B-20 | INFO | **DOĞRULANDI (dolaylı)** | `node tools/kontrol.js` → **exit 0** (CSP/`_headers` iddiaları bu pakette) |
| B-21 | INFO | **DOĞRULANDI, yorum düzeltildi (E-4)** | Çelişki gerçek: `MIGRASYON-DURUM.md:67` "Doğrulandı (test projesinde…)" ↔ `:169` "Test Supabase projesi yok". Ancak `:67` **uygulamayı** değil, V-2/V-3, Ö-2, Ö-3, Ö-5 **ön kontrollerini** kastediyor. Ayrıca üç migration başlığı "UYGULANMADI" derken `isg_rol_*` fonksiyonlarının varlığı raporlanmış → kapsam farkı |

**Not:** B-17 dışındaki tüm maddeler bu görevde bağımsız olarak yeniden doğrulandı. B-17 için "doğrulanmadı" demek, R22'yi yanlış saymak değil, **kanıtın bu oturumda yeniden üretilmediğini** kayda geçirmektir.

---

## 7. TEST SAYILARINDAKİ TUTARSIZLIK

### 7.1 Kovaların gerçek dağılımı

| Bölüm | Testler | Adet | PASS | FAIL | ENGEL | Kısmi |
|---|---|---|---|---|---|---|
| A. Ortam ve sır yönetimi | T-01…T-06 | 6 | 4 (T-03,04,05,06) | 2 (T-01,02) | – | – |
| B. Kimlik doğrulama | T-07…T-16 | 10 | 3 (T-12,13,15) | 7 (T-07,08,09,10,11,14,16) | – | – |
| C. Yetkilendirme | T-17…T-23 | 7 | 1 (T-21) | 6 (T-17,18,19,20,22,23) | – | – |
| D. RLS / çok kiracılılık | T-24…T-35 | 12 | 3 (T-32,33,34) | 5 (T-25,26,28,29,30) | 2 (T-27,35) | 2 (T-24, T-31) |
| E. API / sızıntı | T-36…T-41 | 6 | 3 (T-36,38,39) | 3 (T-37,40,41) | – | – |
| F. Veritabanı | T-42…T-47 | 6 | 1 (T-42) | 4 (T-44,45,46,47) | – | 1 (T-43) |

> **Okuma kuralı:** "Kısmi" sütunundaki test **başka bir satırda tekrar sayılmaz**; kendi bölümünde yalnız bir kez yer alır. T-24 FAIL tarafında, T-31 ve T-43 PASS tarafındadır. SATIR toplamları: A 6, B 10, C 7, D 12, E 6, F 6 → **47**.

**Doğru toplamlar:**

| Kova | Adet | Test kimlikleri |
|---|---|---|
| **PASS** | **17** | T-03, T-04, T-05, T-06, T-12, T-13, T-15, T-21, T-31, T-32, T-33, T-34, T-36, T-38, T-39, T-42, T-43 |
| **FAIL** | **28** | T-01, T-02, T-07, T-08, T-09, T-10, T-11, T-14, T-16, T-17, T-18, T-19, T-20, T-22, T-23, T-24, T-25, T-26, T-28, T-29, T-30, T-37, T-40, T-41, T-44, T-45, T-46, T-47 |
| **ENGEL (tam)** | **2** | T-27, T-35 |
| **KISMİ** | **3** | T-24, T-31, T-43 |

`6 + 10 + 7 + 12 + 6 + 6 = 47` ✔
`17 + 28 + 2 = 47` ✔ — **kısmi eklenince 50 çıkar, çünkü kısmi dördüncü kova değildir.**

### 7.2 Tutarsızlığın nedeni: kısmi = etiket, kova değil

- **T-24** → FAIL kovasında (`anon` erişimi statik olarak "evet" çıkarıldı). Canlı ölçüm yapılamadığı için ayrıca **kısmi** etiketi taşıyor.
- **T-31** → PASS kovasında (hedef tasarımda DELETE politikası yok + `REVOKE DELETE`, `20261112:172-190`). Canlı yürürlük ölçülemediği için **kısmi**.
- **T-43** → PASS kovasında (18.11.2026 arşivinde `anon = false` 4/4). Bugünkü durum ölçülemediği için **kısmi**.

Yani üç test **iki kez** sayılmıyor; **bir kovaya yazılıp üzerine "canlı yarısı eksik" etiketi** alıyor. R22'nin "Toplam: 47 (17 PASS · 28 FAIL · 2 tam ENGEL · 3 kısmi)" satırı bu nedenle aritmetik olarak **50 gibi okunur**; doğru okuma:

> **47 test = 17 PASS + 28 FAIL + 2 ENGEL**, bunlardan **3'ü** (T-24, T-31, T-43) **kısmi** etiketlidir.

### 7.3 Daha muhafazakâr (önerilen) sunum

T-31 ve T-43'ün PASS'ı **tasarım/arşiv** kanıtına dayanır; canlı yürürlük yoktur. Bu iki PASS geri çekilirse:

| Sunum | PASS | FAIL | ENGEL | Askıda | Toplam |
|---|---|---|---|---|---|
| R22 (§7) | 17 | 28 | 2 | (3 kısmi etiket) | **47** |
| Muhafazakâr (önerilen) | **15** | **28** | **2** | **2** (T-31, T-43) | **47** |

Fark yalnız sunumdadır; **test sayısı her iki okumada da 47** ve hiçbir test iki kez sayılmamıştır. Bu raporda bundan sonra muhafazakâr sunum (15/28/2/2) esas alınacaktır.

### 7.4 Sayıların kaynağı

Testler bir otomatik koşum çıktısı değil, **elle yürütülen statik denetim** maddeleridir; "PASS/FAIL" etiketleri bu belgedeki kanıt zincirine dayanır. Otomatik paketler ayrıdır ve yeşildir:
`node test/sema_rls_test.js` → exit 0 (71 PASS / 0 FAIL), `node tools/kontrol.js` → exit 0, `node tools/belge-test.js` → exit 0.
Bu paketler **RLS'in canlı davranışını değil**, SQL metninin ve belge tutarlılığının doğruluğunu denetler.

---

## 8. GÜVENLİK MİMARİSİ DEĞERLENDİRMESİ (MEVCUT ↔ HEDEF)

**Tek cümlelik teşhis:** Uygulama, "tarayıcı = güven sınırı" varsayımıyla kurulmuş; sunucu yalnızca bir **dosya dolabı** (tek JSONB satırı). Hedef mimari ise "sunucu = karar mercii" varsayımına dayanıyor ve bugün **yalnız SQL metni olarak** var.

### A. Supabase Auth

| Konu | Mevcut | Hedef | Fark |
|---|---|---|---|
| Gerçek kullanıcı kimlik doğrulaması | Yok; `giris.js:38-58` yerel liste | `auth.users` + `signInWithPassword` | Uygulama `auth.uid()`'i **hiç çağırmıyor** (`MIGRASYON-DURUM.md:73-74`) |
| Güvenli parola saklama | Düz metin (`depo.js:3065`) | Supabase bcrypt/argon2 (sunucuda) | Parola alanı istemciden **tamamen kalkmalı** |
| Oturum yönetimi | `localStorage` `{kullaniciId, giris}` | JWT (access + refresh), `onAuthStateChange` | İmza doğrulaması, süre, yenileme yok |
| Oturum iptali | Yalnız yerel silme (`yetki.js:209-220`) | `signOut({scope})` + sunucu iptali | Çalınan kayıt süresiz geçerli |
| Şifre sıfırlama | **Kapalı** (fail-closed, `giris.js:156-174`) | `resetPasswordForEmail` + sunucu token'ı | Mevcut tutum **doğru**; Auth ile açılabilir |

### B. RLS

| Konu | Mevcut | Hedef (`20261112`) | Değerlendirme |
|---|---|---|---|
| Kullanıcı bazlı erişim | Yok | `isg_uye(oda)` → `auth.uid()` + `aktif` + `kurum_id` | Tasarım doğru, yürürlükte değil |
| Kurum (OSGB) bazlı | Yok | `isg_uyelik.kurum_id = isg_oda.kurum_id` | Yalnız **oda** düzeyinde; aynı odadaki iki kurum ayrılmaz |
| İşyeri bazlı | Yok | **YOK** | Tüm veri tek JSONB; işyeri ayrımı yapısal olarak imkânsız |
| SELECT / INSERT / UPDATE | `anon` ALL (beyan) | Komut başına 3 politika | `for all` kaldırılmış; `WITH CHECK` doğru |
| DELETE | `anon` ALL | Politika yok + `REVOKE` | Varsayılan RED; **anon yolu bunu delemez** |

**Kritik tasarım notu:** PERMISSIVE politikalar OR ile birleştiği için `isg_veri_anon` durdukça `authenticated` politikaları **hiçbir şey kazandırmaz** (`20261112:17-24, 239-244`). Yani Auth geçişi **tek başına** yeterli değildir; anon kesimi **önkoşuldur**.

### C. Multi-tenant

| Konu | Mevcut | Hedef | Risk |
|---|---|---|---|
| OSGB izolasyonu | Oda kodu (ortak sır) | `kurum_id` eşleşmesi | Oda kodu sızarsa tüm kiracılar açık |
| İşyeri izolasyonu | İstemci filtresi (`yetki.js:259-265`) | **Planlanmamış** | DevTools ile atlanır |
| Uzman yetkileri | İstemci `isyerleri[]` | `isg_rol_yazar` + oda | Aynı odadaki tüm uzmanlar birbirinin kaydını yazar |
| Sistem yöneticisi | İstemci bayrağı (`yetki.js:27-31`) | `rol` sütunu (sunucu) | Bayrak istemcide yazılabilir |

### D. Sağlık verileri

| Konu | Mevcut | Hedef |
|---|---|---|
| Mekanizma | Sabit anahtarlı XOR + base64 (`saglik-takip.js:37-81`) | Gerçek AEAD (WebCrypto AES-GCM) **veya** alan hiç istemcide saklanmaz |
| Buluta aktarım | **Yok** (`bulut.js:1018-1019`) — bu iyi | Korunmalı; regresyon testiyle kilitlenmeli |
| Anahtar yönetimi | Koda gömülü sabit | Kullanıcı parolasından türetilmiş anahtar (PBKDF2/Argon2) veya sunucu KMS |
| Yetkili erişim | İstemci "yönetici onayı" akışı (`depo.js:3329-3345`) | Sunucu tarafı onay + `security definer` fonksiyon |
| Denetim izi | Aynı blob, silinebilir (`depo.js:3256-3270`) | Ayrı, yalnız ekleme (append-only) tablo |

**Not (E-1):** Sağlık verisinin buluta gitmemesi mevcut mimarinin **tek olumlu ayrımıdır** ve R22 bunu yanlış değerlendirmiştir. Yine de cihaz düzeyi koruma yoktur; "şifreli" ifadesi kullanılmamalıdır.

### E. Veri mimarisi

| Konu | Değerlendirme |
|---|---|
| Tek JSONB satırı | Tüm kiracılar aynı satırda → satır düzeyi RLS ile **işyeri/kurum** ayrımı yapılamaz; yalnız "hangi oda" ayrılabilir. Her yazma **tüm veri kümesini** taşır (trafik + gizlilik + eşzamanlılık) |
| İlişkisel geçiş gereksinimi | Gerçek çok kiracılılık için `kurum`, `isyeri`, `personel`, `kullanici/uyelik`, `denetim`, `saglik` tabloları ayrı olmalı; RLS her tabloda `kurum_id` üzerinden kurulmalı |
| Bütünlük | `isg_veri.oda` ↔ `isg_uyelik.oda` arasında **FK yok**, yalnız dize eşitliği (normalizasyon yok) |
| Eşzamanlı güncelleme | CAS (`guncelleme=eq.`) + istemci birleştirme; çakışmada 2 deneme, sonra "kirli" işaret. Alan düzeyi çakışma çözümü yok → **kayıp güncelleme** olasılığı gerçek |

---

## 9. DÜZELTME YOL HARİTASI

**İlkeler:**
1. **Tek seferde büyük değişim yok.** Her aşama tek başına yayınlanabilir ve geri alınabilir olmalı.
2. Her aşama **önce TEST projesinde** doğrulanır; PRODUCTION'a geçiş **ayrı yazılı onay** ile.
3. A1 (anon kesimi) ile A3 (Auth geçişi) arasında **uygulama çalışmaz**. Bu nedenle ikisi arasında bir **geçiş penceresi** tanımlanmalıdır (bkz. §12/K-1). Teknik olarak en güvenli sıra: **A2 → A3 → A1** (önce okuma yolunu Auth'a taşı, sonra anon'u kapat).
4. Hiçbir aşamada kullanıcı verisi silinmez; dönüşümler **kopya + geri alma betiği** ile yapılır.

### A0 — TEST ortamının kurulması (ÖNKOŞUL: her şey buna bağlı)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | Kullanıcının TEST projesi oluşturması; `URL` + `anon` anahtarını **sohbete yazmadan** `test/.env.test` (gitignore'lu) veya makine ortam değişkenine koyması |
| **Risk** | Yok (yalnız yeni proje). **Yanlış projeye yazma riski** → her oturum başında `select current_database(), current_user` + Studio'daki proje adı teyidi |
| **Etkilenecek dosyalar** | `.gitignore` (`.env.test`), `test/pg-ortam-onkontrol.sql` (mevcut), yeni `test/R22-EK-A-SONUCLARI.md` |
| **Kabul kriteri** | EK-A'daki A1–A6 sorguları TEST projesinde çalışır; çıktı CSV olarak arşivlenir; **T-24, T-31, T-35, T-43, T-27** maddeleri `ENGEL`den çıkar |

### A1 — Anon kesimi (B-01) — *en yüksek fayda, en yüksek kırılma riski*

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A0 + A2/A3'ün en az **okuma yolu** hazır olması. Tek başına uygulanırsa uygulama veri çekemez |
| **Adım** | 1) TEST'te `select` ile mevcut politikayı **ölç** (varsayımı doğrula) 2) `drop policy isg_veri_anon on public.isg_veri;` 3) `revoke all on table public.isg_veri from anon;` 4) anon ile `GET/PATCH` → 401/403 regresyon testi |
| **Risk** | **YÜKSEK:** yayındaki istemci anon ile yazıyor → tüm cihazlarda eşitleme durur (veri kaybı değil, eşitleme kesintisi; yerel veri korunur). Geri alma: politikayı ve izni **aynen** geri kurmak (metin A0'da kaydedilmiş olmalı) |
| **Etkilenecek dosyalar** | Yeni `supabase/migrations/<tarih>_r22_a1_anon_kesim.sql`; `bulut-kimlik.js` (yorum güncellemesi); `KURULUM-BULUT.md`; `MIGRASYON-DURUM.md` |
| **Kabul kriteri** | anon → 401/403; `pg_policies`'te `isg_veri_anon` **yok**; `information_schema.role_table_grants`'te `anon` satırı **yok**; uygulama `authenticated` ile tüm akışları geçiyor |

### A2 — Kimlik doğrulama mimarisinin yeniden tasarımı (B-02)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A0. A1'den **önce** yapılabilir (önerilen sıra) |
| **Adım** | 1) `assets/js/auth.js` (yeni): `signInWithPassword`, `onAuthStateChange`, `signOut`, `getSession` 2) `giris.js`: `kullaniciDogrula` yerine Auth çağrısı; `sifre` karşılaştırması **kaldırılır** 3) `depo.js`: `kullanici.sifre` alanı **silinir**, `sifreGuncelle` → `auth.updateUser` 4) İlk kurulum akışı **yalnız yerel** (bulut kapalı) kalır 5) `sifreAktarimi` bayrağı **kalıcı olarak kaldırılır** |
| **Risk** | Kullanıcıların parolaları Supabase'de **yeniden oluşturulmalı** (mevcut düz metinler taşınamaz). Geçiş planı: yönetici tarafından tek seferlik geçici parola + ilk girişte değiştirme zorunluluğu. **Veri kaybı yok**, ama operasyonel yük var |
| **Etkilenecek dosyalar** | `assets/js/auth.js` (yeni), `giris.js`, `yetki.js` (oturum kaynağı), `depo.js`, `index.html` (script sırası), `bulut.js` (Authorization başlığı: anon → kullanıcı JWT'si) |
| **Kabul kriteri** | `localStorage`'da `sifre` alanı **yok**; oturum `getSession()`'dan geliyor; `signOut` sonrası korumalı istek 401; `sifre` kelimesi istemci kodunda yalnız UI alanı olarak geçiyor |

### A3 — Kullanıcı ve rol modelinin sunucuya taşınması (B-02/B-06)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A2 + `isg_uyelik` tablosunun TEST'te kurulması (`20261111` P2) |
| **Adım** | 1) `20261111` TEST'te çalıştır 2) `isg_uyelik` satırları **sentetik** kullanıcılarla doldurulur 3) `yetki.js`: rol/kapsam `isg_uyelik`'ten (RPC/select) okunur; `localStorage` yalnız **UI ipucu** 4) Önbellek: rol değişiminde oturum tazelenir |
| **Risk** | Rol eşleme hataları → yanlış yetki (**fail-closed** tercih: tanınmayan rol `goruntuleyici`). `isg_rol_kanonik` eski `sistem`/`uzman` değerlerini tanımıyor → bu hesaplar **yetki kaybeder** (bilinçli, kullanıcı kararı gerekir) |
| **Etkilenecek dosyalar** | `yetki.js`, `depo.js` (kullanıcı kaydından rol alanının kaldırılması), `uygulama.js` (kullanıcı formu), `20261111` |
| **Kabul kriteri** | Yerel depoda `rol`/`tumIsyerleri` değiştirildiğinde yetki **değişmiyor**; yabancı odanın `isg_uyelik` satırı okunamıyor; pasif üye 0 satır görüyor |

### A4 — Kurum ve işyeri veri izolasyonu (B-06/B-10)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A3 (`isg_oda`, `isg_uyelik` dolu ve doğrulanmış) |
| **Adım** | 1) `isg_oda` kayıtları + `kurum_id` eşlemesi 2) `isg_uye()` kurum uyuşmazlığı testi 3) **Kısa vade:** tek satır modelinde kal, izolasyonu "oda başına ayrı satır"a indirge 4) **Orta vade:** alan düzeyi yazma yolu (RPC) — `veri` JSONB'sine yalnız izinli alt nesneleri yazan `security definer` fonksiyon |
| **Risk** | Mevcut tek satırda birden fazla kurum varsa **bölme (split)** gerekir; bu bir **veri taşıma**dır, geri dönüşü zordur. Önce tam yedek + kuru provada sayım (kayıt sayısı önce/sonra eşit olmalı) |
| **Etkilenecek dosyalar** | `20261111`, `20261112`, yeni RPC migration, `bulut.js` (oda parametresi), `depo.js` (kurum→oda eşleme) |
| **Kabul kriteri** | A kurumu kullanıcısı B kurumunun satırını **0 satır** görür; `insert` yabancı odaya 403; mevcut kayıt sayıları korunur (sayım raporu) |

### A5 — RLS politikalarının hazırlanması ve uygulanması (B-04)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A1 (anon kapalı) + A3 (`auth.uid()` gerçek) + A4 (`oda`/`kurum_id` tutarlı) |
| **Adım** | 1) `20261113` (anon EXECUTE kesimi) TEST'te 2) `20261112` TEST'te 3) `pg_policies` doğrulaması: 3 authenticated politika + **DELETE politikası yok** 4) `relrowsecurity` üç tabloda **true** 5) `authenticated` DELETE izni **boş küme** |
| **Risk** | Sıra bozulursa `isg_uye()` "fonksiyon yok" hatası verir; `language sql` gövdeleri **oluşturma anında** doğrulanır (`20261112:13-15`) → **P2 → P3 sırası zorunlu**. Migration'lar `begin/commit` içinde: hata hâlinde tam geri alma |
| **Etkilenecek dosyalar** | `20261111`, `20261112`, `20261113`, `MIGRASYON-DURUM.md` (başlıktaki "UYGULANMADI" ibaresi **kanıtla** güncellenir) |
| **Kabul kriteri** | `pg_policies` çıktısı beklenenle birebir; pasif üye 0 satır; oda takası 403; `sema_rls_test.js` yeşil kalır |

### A6 — Sağlık verilerinin güvenli hâle getirilmesi (B-03)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A2 (kullanıcı parolası/oturumu var) — anahtar türetmek için. "Buluta gitmeme" özelliği korunur |
| **Adım** | 1) `xorCevir` kaldırılır; `crypto.subtle` AES-GCM 2) Anahtar kullanıcı parolasından PBKDF2/Argon2 ile türetilir, **hiçbir yerde saklanmaz** 3) `sg2:` kayıtları için **tek seferlik** çöz-ve-yeniden-şifrele göçü (idempotent, `sg3:` etiketli) 4) "yönetici onayı" istemci kapısı **kaldırılır**; erişim sunucu kararına bağlanır 5) KVKK/belge metinlerinde "şifreli" ifadesi gerçek duruma göre düzeltilir |
| **Risk** | **En yüksek veri kaybı riski:** anahtar parolaya bağlanırsa parola sıfırlama **tüm sağlık kayıtlarını erişilemez** yapar. Zorunlu önlem: kurtarma anahtarı (kullanıcıya bir kez gösterilir) + göç öncesi tam yedek + çift kopya doğrulama (`çöz(şifrele(x)) === x`) |
| **Etkilenecek dosyalar** | `saglik-takip.js`, `depo.js` (kasa sürümü), `yetki.js` (erişim onayı), KVKK/envanter belgeleri |
| **Kabul kriteri** | Tüm gizli alanlar `sg3:` ile; `xorCevir`/`SIFRE_ANAHTAR` kodda **yok**; tarayıcı deposunda düz metin arama **0 sonuç**; bulut gövdesinde sağlık alanı **0**; parola sıfırlama sonrası kurtarma akışı test edilmiş |

### A7 — Denetim izi ve oturum güvenliği (B-05/B-07)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A2 + A5 (sunucu kimliği doğrulanmış) |
| **Adım** | 1) `denetim` için ayrı tablo (`id, oda, kullanici_id, tur, ozet, ts`) + **yalnız INSERT** politikası, UPDATE/DELETE **REVOKE** 2) İstemci `denetimEkle` → RPC 3) Oturum: `signOut({scope:'global'})`, yenileme, `exp` kontrolü, hareketsizlik zaman aşımı |
| **Risk** | Tablo büyür (saklama/arşiv politikası gerekir). Mevcut `veri.denetim` geçmişi **taşınmaz** → geçmişin adli değeri yok, bu açıkça belgelenmeli |
| **Etkilenecek dosyalar** | Yeni migration (denetim tablosu), `depo.js`, `yetki.js`, `index.html` (oturum uyarısı) |
| **Kabul kriteri** | `denetim` satırı istemciden **silinemez/değiştirilemez** (403); `signOut` sonrası eski JWT ile istek 401; 400 kayıt kırpma sınırı kalkmış |

### A8 — JSONB → ilişkisel dönüşüm (B-10, uzun vade)

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A3–A7 tamamlanmış olmalı |
| **Adım** | 1) Paralel şema (`kurum`, `isyeri`, `personel`, `kayit_*`) **boş** kurulur 2) Çift yazma (blob + tablo) 3) Doğrulama: sayım + alan bazlı karşılaştırma 4) Okuma yolu tabloya çevrilir 5) Blob **salt okunur** arşive alınır (silinmez) |
| **Risk** | En büyük proje; geri dönüş ancak blob korunduğu sürece mümkün. Blob silinirse **geri dönüş yok** → silme ayrı ve son onaylı adım |
| **Etkilenecek dosyalar** | Yeni migration seti, `bulut.js` (uç noktalar), `depo.js` (veri erişim katmanı), `assets/js/*` okuyucuları |
| **Kabul kriteri** | Blob'suz çalışan tam akış; kayıt sayıları birebir; RLS her tabloda `kurum_id` ile test edilmiş; eşzamanlı yazma testi (iki oturum) kayıp üretmiyor |

### A9 — TEST kabul testleri ve yayın öncesi güvenlik değerlendirmesi

| Alan | İçerik |
|---|---|
| **Bağımlılık** | A0–A7 (A8 opsiyonel/uzun vade) |
| **Adım** | 1) R22 EK-A'nın A1–A12'si tam koşum 2) Anon/auth matrisi: kendi oda / yabancı oda / kurum uyuşmazlığı / pasif üye / DELETE 3) Negatif testler: rol yükseltme, oda takası, `localStorage` tahrifatı 4) Yayın öncesi: sır taraması (JWT öneki, proje ref'i, `service_role`), CSP/SRI, bağımlılık taraması |
| **Risk** | Düşük (test ortamı). Asıl risk: **TEST'te PASS → PROD'da farklı** davranış; PROD'da aynı matris **tekrar** koşulmalı |
| **Etkilenecek dosyalar** | `test/` (yeni kabul testleri), `R22`/`R22-A` güncellemesi, `MIGRASYON-DURUM.md` |
| **Kabul kriteri** | Tüm CRITICAL/HIGH maddeler `PASS` veya yazılı kabul; hiçbir madde "bilinmiyor" değil; **PROD'a geçiş için ayrı yazılı onay** alınmış |

---

## 10. BAĞIMLILIKLAR VE RİSKLER

### 10.1 Aşama bağımlılık grafiği

```
A0 (TEST ortamı)
 ├─ A2 (Auth) ─┬─ A3 (rol sunucuda) ── A4 (kurum/işyeri) ── A5 (RLS uygula)
 │             │                                        └─ A7 (denetim + oturum)
 │             └─ A6 (sağlık şifreleme)
 └─ A1 (anon kesimi) ← A2 + A3 (en az okuma yolu)  [yoksa uygulama durur]
A8 (ilişkisel)  ← A3…A7
A9 (kabul)      ← A0…A7
```

**Kritik yol:** A0 → A2 → A3 → A1 → A5. A1'i erken uygulamak çalışan sistemi **durma**ya götürür.

### 10.2 Veri kaybı ve geri dönüş değerlendirmesi

| Aşama | Veri kaybı riski | Geri dönüş |
|---|---|---|
| A1 anon kesimi | **Yok** (yerel veri korunur); eşitleme durur | Politikayı/izni aynen geri kur → dakikalar |
| A2 Auth | Parolalar taşınamaz → kullanıcılar yeni parola belirler; iş verisi **korunur** | Eski istemci sürümü + yerel depo; geri alma kolay |
| A3 rol sunucuda | `sistem`/`uzman` satırları yetki kaybeder (fail-closed) | Rol eşlemesi elle düzeltilir |
| A4 kurum ayırma | **Orta** — yanlış eşleme kaydı yanlış kiracıya taşır | Tam yedek + sayım raporu; blob korunduğu için split geri alınabilir |
| A5 RLS | Yok | Migration `begin/commit`; politika düşürme betiği hazır |
| A6 sağlık | **YÜKSEK** — anahtar kaybı = kayıt kaybı | Kurtarma anahtarı + çift kopya + göç öncesi yedek; `sg2` kayıtları **silinmeden** `sg3` üretilir |
| A7 denetim | Geçmiş denetim taşınmaz | Blob'daki eski `denetim` **silinmez** |
| A8 ilişkisel | **Çok yüksek** (blob silinirse geri dönüş yok) | Blob salt okunur arşiv; silme ayrı onay |

### 10.3 Diğer riskler

| Risk | Etki | Önlem |
|---|---|---|
| TEST ortamı yokluğu sürerse | Hiçbir aşama doğrulanamaz; tüm `ENGEL` maddeleri açık kalır | A0 tek engel; kullanıcı kararı |
| Yanlış projede çalışma | PROD'da geri dönüşü zor değişiklik | Her oturumda `current_database()` + proje adı teyidi; ayrı sekme/renk kuralı |
| `ALTER DEFAULT PRIVILEGES` düzeltilmemesi | Yeni fonksiyonlar `anon` EXECUTE ile doğar | A5 ile birlikte tek satırlık düzeltme |
| Tek satır + CAS | Eşzamanlı yazımda kayıp güncelleme | A4/A8; kısa vadede yazma sıklığını azaltan UI |
| Belge çelişkisi (B-21) | Denetim izlenebilirliği kaybı | `MIGRASYON-DURUM.md` tek kaynak; her migration için "uygulandı + tarih + proje türü" alanı |
| Kapsam kayması | Yayın dondurma kararının ihlali | Bu belge **uygulama yetkisi vermez**; her aşama ayrı onay ister |

---

## 11. KABUL KRİTERLERİ

### 11.1 Raporun kendi kabulü (bu görev)

- [x] R22'nin tamamı okundu, B-01…B-04 bağımsız doğrulandı.
- [x] Her CRITICAL için dosya/satır + davranış + etki + doğrulama durumu verildi.
- [x] Kanıt bulunamayan iddia "doğrulanmadı" olarak işaretlendi (B-17; canlı maddeler `ENGEL`).
- [x] Test sayıları test kimliklerine ayrıştırıldı; 47/50 tutarsızlığı açıklandı.
- [x] Yeni dosya dışında **hiçbir dosya** değiştirilmedi; DB/commit/deploy yok.

### 11.2 Teknik kabul kriterleri (düzeltmeler için)

| # | Kriter | Ölçüm |
|---|---|---|
| K1 | anon ile `isg_veri` erişimi kapalı | `GET/PATCH/POST/DELETE` → 401/403 |
| K2 | Kiracı izolasyonu | Yabancı oda → **0 satır**; yazma → 403 |
| K3 | Rol sunucudan | `localStorage` tahrifatı yetkiyi değiştirmiyor |
| K4 | Parola istemcide yok | Depoda `sifre` alanı yok; ağda parola yok |
| K5 | Oturum iptali | `signOut` sonrası eski token 401 |
| K6 | Denetim değiştirilemez | İstemciden DELETE/UPDATE → 403 |
| K7 | Sağlık verisi | Depoda düz metin **0**; bulutta sağlık alanı **0** |
| K8 | RLS yürürlükte | `pg_policies` beklenen; `relrowsecurity = true` ×3 |
| K9 | Regresyon | `npm test` exit 0; EK-A matrisi tam PASS |
| K10 | Belge tutarlılığı | `MIGRASYON-DURUM.md` çelişkisi kapanmış (B-21) |

---

## 12. KULLANICI KARARI GEREKTİREN KONULAR

Aşağıdakilerin **hiçbiri** bu görevde uygulanmadı; her biri açık karar bekliyor.

| # | Karar | Neden gerekli | Seçenekler | Öneri |
|---|---|---|---|---|
| **K-1** | **Geçiş sırası ve kesinti penceresi** | anon kesimi ile Auth geçişi arasında uygulama çalışmaz | (a) A2→A3→A1 "sıfır kesinti" (uzun hazırlık) (b) A1 önce + kısa kesinti (hızlı risk azaltma) (c) paralel istemci sürümü | **(a)**; yayın dondurma sürerken hazırlanabilir |
| **K-2** | **TEST projesi** | Tüm `ENGEL` maddeleri buna bağlı | (a) Yeni ücretsiz proje (b) Mevcut boş proje | **(a)**; kimlik bilgisi **sohbete yazılmadan** `test/.env.test` |
| **K-3** | **Parola göçü** | Düz metin parolalar Auth'a taşınamaz | (a) Yönetici geçici parola üretir (b) Tüm kullanıcılar `resetPasswordForEmail` ile kendileri belirler | **(b)** — düz metin parolaların hiç okunmaması en temizi |
| **K-4** | **Eski rol değerleri** (`sistem`, `uzman`) | Kanonik sözlük bunları tanımıyor → `goruntuleyici`'ye düşer | (a) Toplu `goruntuleyici` (fail-closed) (b) Kullanıcı bazlı elle eşleme | **(b)** — yetki kaybı sürpriz olmamalı |
| **K-5** | **Sağlık verisi anahtar stratejisi** | Parola türevli anahtar, parola sıfırlamada veri kaybı riski taşır | (a) Parola türevli + kurtarma anahtarı (b) Alan hiç saklanmaz, yalnız sunucuda (c) Cihaz anahtarı (WebCrypto, dışa aktarılamaz) | **(c) + yedekli kurtarma**; KVKK için (b) en güvenli |
| **K-6** | **R22 errata uygulanacak mı?** | B-03 bulut iddiası maddi hata; §4.1 "72 iddia"; §7 toplam | (a) R22 yerinde düzeltilir (b) R22'ye "ERRATA" bölümü eklenir (c) Dokunulmaz, yalnız bu belge geçerli | **(b)** — denetim izi bozulmaz |
| **K-7** | **PROD'a uygulama zamanı** | Yayın dondurma kararı sürüyor | (a) TEST PASS sonrası hemen (b) Ayrı sürüm planıyla | **(b)**; her adım ayrı yazılı onay |
| **K-8** | **B-17 (XLSX SRI)** | Bu görevde yeniden doğrulanmadı | (a) R19/R21 kanıtı kabul (b) Yeniden denetle | **(b)** — küçük iş, kanıt tazelenir |
| **K-9** | **B-15 gerçek e-posta** | Yayın paketinde kişisel veri | (a) Örnek adresle değiştir (b) Kurulumda sor | **(a)** |

**Karar verilmeden yapılmayacaklar:** migration çalıştırma, politika düşürme, istemci kodu değişikliği, yayın paketi üretimi, PROD'a herhangi bir temas.

---

## EK — BU GÖREVDE YAPILANLAR / YAPILMAYANLAR

### Yapılanlar

| İşlem | Adet / Sonuç |
|---|---|
| Okunan dosya | 16 (bkz. §2) + 3 test koşumu |
| Çalıştırılan komut | `node test/sema_rls_test.js` (exit 0, 71 PASS), `node tools/kontrol.js` (exit 0), `node tools/belge-test.js` (exit 0) |
| Oluşturulan dosya | **1** — `test/R22-A-DOGRULAMA-VE-DUZELTME-PLANI.md` (bu belge) |
| Değiştirilen mevcut dosya | **0** (bu görevde). Not: çalışma ağacında **önceki oturumlardan kalan** değişiklikler vardır (`git status`'ta `M`/`??`); bunlara **dokunulmadı** |
| Silinen dosya / veri | **0** |

### Yapılmayanlar (teyit)

| İşlem | Adet |
|---|---|
| Supabase'e ağ bağlantısı (TEST veya PROD) | **0** |
| SQL / sorgu / `psql` / `supabase` CLI / `db push` | **0** |
| `GRANT` / `REVOKE` / `CREATE` / `ALTER` / `DROP` / `DML` | **0** |
| Migration çalıştırma | **0** |
| `.env.test` oluşturma/değiştirme | **0** |
| Anahtar/JWT/URL görüntüleme veya yazma | **0** (yalnız `role`/`exp` gibi türetilmiş bilgi önceki oturumda okunmuştu; bu belgede sır yok) |
| Deployment / yayın / DNS / Cloudflare değişikliği | **0** |
| Git commit / push / dal veya HEAD değişikliği | **0** (`calisma/b3-guvenlik`, `5ec6fd0`) |

### Kesin ifadeler

1. **R22'nin yönü ve CRITICAL sayısı doğrudur.** Dört CRITICAL bulgu da dosya kanıtıyla ayakta; hiçbiri "yanlış alarm" değildir.
2. **Tek maddi hata B-03'ün "bulutta da açık" iddiasıdır**; sağlık verisi bulut gövdesine girmiyor (`bulut.js:1018-1019`). Bu, bulguyu silmez, **kapsamını cihaz düzeyine** indirir.
3. **Test sayısı 47'dir**; 17/28/2 doğru kovalardır, "3 kısmi" bunların üzerine binen etikettir. Muhafazakâr okuma **15 PASS / 28 FAIL / 2 ENGEL / 2 askıda** = 47.
4. **B-01, B-02, B-04 canlı ölçümle değil, kod ve dosya başlıklarıyla** kanıtlanmıştır; canlı yürürlük TEST ortamı olmadan **bilinemez** ve bu belgede "güvenli" sayılmamıştır.
5. Bu belge **uygulama yetkisi vermez**. Düzeltme yol haritası, kullanıcı onayı alınmadan **başlatılmayacaktır**.

> **Son söz:** Denetim izi kapandı, doğrulama tamamlandı, hiçbir sisteme dokunulmadı.
> Sıradaki tek adım **K-2 (TEST ortamı)**; o olmadan hiçbir `ENGEL` maddesi kapanmaz.

