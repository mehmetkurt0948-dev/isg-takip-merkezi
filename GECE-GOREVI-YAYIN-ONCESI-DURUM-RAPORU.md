# Gece görevi 2/2 — Yayın öncesi durum raporu

> **Tarih:** 25.11.2026 (gece oturumu) · **Ajan:** DeepSeek V4.1 Flash
> **Proje:** İSG Takip Merkezi · **Sürüm:** 2.29.0
> **Branch:** `calisma/b3-guvenlik` · **HEAD:** `5ec6fd0` (değiştirilmedi)
> **Kapsam:** yalnız salt okunur inceleme + geri alınabilir küçük dokümantasyon/test-açıklama düzeltmeleri.
>
> **Güvenlik beyanı:** Bu oturumda **Supabase/production bağlantısı kurulmadı**, **SQL çalıştırılmadı**, **DDL/DML/GRANT/REVOKE uygulanmadı**, **migration oluşturulmadı/uygulanmadı**, **RLS/Auth/tenant/rol mimarisi değiştirilmedi**, **commit/push/merge/deploy yapılmadı**, **dosya silinmedi**, **branch değiştirilmedi**, **`ISG_OTOMATIK_PUSH=0` kararı korundu** (bu oturumda hiçbir Git yazma işlemi ve hiçbir ortam değişkeni değişikliği yapılmadı).

---

## 0. Başlangıç envanteri (Aşama A — salt okunur)

| Ölçüm | Değer | Kanıt |
|---|---|---|
| Branch / HEAD | `calisma/b3-guvenlik` / `5ec6fd0` | `git branch`, `git log` |
| İzlenen değişiklik | **17 dosya** (kullanıcıya ait, korundu) | `git diff --stat` |
| İzlenmeyen giriş | **44** (`test/sql/` klasörü ve R/H raporları dâhil) | `git status --porcelain` |
| Test komutu | `npm test` (11 betik zinciri) | `package.json:11` |
| Test sonucu (öncesi) | **947 kontrol + 136 belge, 0 başarısız** (EXIT=0) | `npm test` |
| Lint/build | Yok — statik uygulama (`build` adımı yok) | `package.json`, README §6 |
| TODO/FIXME/HACK/BUG işaretleri | **0** (`node_modules` ve `yayin/` hariç tüm `*.js/*.html/*.md/*.yml`) | `Select-String` taraması |
| Kırık markdown bağlantısı | **0** (tüm `*.md` dosyalarında yerel `](…md|sql|js|json|yml|txt)` hedefleri) | bağlantı taraması |
| Kırık iç bağlantı (çapa) | **0** (README 4 çapa, `yayin/README.md` 3 çapa) | çapa taraması |
| Önceki kararlar | R22-K2.6 kabul · R22-K2.7 yalnız ön hazırlık · Q-A6 ertelendi · A7–A12 ertelendi · N7 ayrı görev · ham CSV arşivi yok · TEST/PRODUCTION ayrı | `test/sql/r22-k2/README.md`, `R22-K2.7-…PLANI.md` |

**Korunan kullanıcı değişiklikleri (dokunulmadı):** `.githooks/post-commit`, `.github/workflows/kontrol.yml`, `.gitignore`, `assets/js/bulut.js`, `index.html`, `supabase/MIGRASYON-DURUM.md`, `test/PG-ORTAM-ONKONTROL.sql`, `test/girisbuluttest.js`, `test/sema_rls_test.js`, `test/senkrontest.js`, `test/sifirlamaguvenlik_test.js`, `tools/demo-veri.js`, `tools/yayin-dogrula.js`, `tools/yayin-hazirla.js` ile `README.md` / `package.json` / `tools/kontrol.js` içindeki **kullanıcı satırları**. Bu üç dosyada yalnızca aşağıda listelenen **kendi satırlarım** eklendi; kullanıcı satırları aynen korundu.

---

## A. Yönetici özeti

| Ölçüm | Sayı |
|---|---|
| **Tamamlanan iş** | **4** (G-1, G-2, G-3, G-4 — hepsi doküman/test-açıklama) |
| Kısmen tamamlanan iş | 0 |
| Engellenen iş (kullanıcı onayı gerekli) | **5** (O-1 … O-5) |
| Yayını engelleyen kritik bulgu | **2** (P0-1, P0-2) |

**Tek cümle:** Uygulama kodu ve test durumu bu oturumda **yeşil ve bozulmadı** (`npm test` → 947 + 136 geçti, 0 başarısız); buna karşılık yayın öncesinde **iki P0** açıktır: (1) yayın ve test için **zorunlu dosyalar Git'te izlenmiyor** (temiz klonda CI kırmızı), (2) **canlı Supabase projesi, oda kodu ve anon anahtar istemciye gömülü** ve anon RLS erişimi hâlâ açık. İkisi de onay gerektirir; bu görevde **değiştirilmedi**.

---

## B. Tamamlanan işler

### G-1 — README "CDN yok" ifadesinin gerçek duruma uydurulması (P2 doküman)

| Alan | İçerik |
|---|---|
| **Dosya** | `README.md` (satır 7–18, giriş bloğu) |
| **Önceki durum** | "**Statik** uygulama: build yok, **CDN yok** — tarayıcıda çalışır." Bu ifade **yanlıştı**: `assets/js/saglik-calisma-kitabi.js:8` içinde `XLSX_CDN = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'` tanımlı ve satır 13'te `document.createElement('script')` ile **çalışma anında** yükleniyor. Yayın CSP'si bunu zaten beyan ediyor: `_headers` → `script-src 'self' https://cdn.jsdelivr.net`. |
| **Yapılan değişiklik** | Girişteki "build yok, CDN yok" ifadesi "**build adımı yok**" olarak düzeltildi; altına **"Tek dış bağımlılık"** notu eklendi: yalnız Sağlık Takibi çalışma kitabının **beş sekmeli Excel içe aktarımı** `cdn.jsdelivr.net`'ten yükler, bu yol **internet olmadan çalışmaz**, izin `_headers` CSP'sinde beyanlıdır, şablon indirme/dışa aktarma ve diğer ekranlar CDN'sizdir; ayrıntı §6.6'ya bağlandı. |
| **Gerekçe** | Kullanıcıya yanlış "tamamen çevrimdışı" izlenimi veriyordu; aynı varsayım `tools/kontrol.js` CDN kontrolünün yanlış yeşil vermesine zemin hazırlıyordu (bkz. G-3). |
| **Test** | `npm test` → EXIT=0, **947 + 136 geçti, 0 başarısız**; yeni `#66-…` çapası doğrulandı (README çapaları 4/4 geçerli). |
| **Kanıt** | `git diff README.md` (yalnız giriş bloğu; kullanıcının `npm run yayin` değişiklikleri korundu), `assets/js/saglik-calisma-kitabi.js:8,13`, `_headers` CSP. |
| **Geri dönüş** | 13 satırlık not bloğu silinir, satır 7 eski metne çevrilir (başka dosya etkilenmedi). |

### G-2 — `test/sql/r22-k2/README.md` içine R22-K2.7 referansının eklenmesi (P2 doküman)

| Alan | İçerik |
|---|---|
| **Dosya** | `test/sql/r22-k2/README.md` |
| **Önceki durum** | Dizin README'si R22-K2.4/K2.6'ya kadar günceldi; **`R22-K2.7` için 0 eşleşme** vardı. "İlgili belgeler" bölümü yalnız **2** belge listeliyordu; aynı klasördeki 56 KB'lık `R22-K2.7-TEST-MANUEL-UYGULAMA-PLANI.md` **hiçbir yerden bağlanmıyordu**. |
| **Yapılan değişiklik** | (1) Üst bilgiye **K2.7 güncelleme satırı** eklendi: belge **yalnız plandır**, SQL içermez, adımları uygulanmamıştır, `Q-A0…Q-A7` **tek satır değişmedi**, **Q-A6 ERTELENDİ** kalır, gerçek ölçüm için **ayrıca açık onay** gerekir. (2) "İlgili belgeler" listesine plan dosyası **bölüm haritasıyla** eklendi (§1.4, §5.1, §9, §11, §12.6). |
| **Gerekçe** | Eksik/ulaşılamaz referans; onay maddelerinin (§12.6) ve yürütme sırasının (§5.1) bulunabilirliği. Yeni karar üretilmedi, mevcut kararlar **aynen** aktarıldı. |
| **Test** | Markdown bağlantı taraması: kırık yerel bağlantı **0**; `npm test` yeşil (belge testleri 136/136). |
| **Kanıt** | Dosya izlenmiyor (`?? test/sql/`), bu yüzden `git diff` yok → `Select-String 'R22-K2\.7'` artık **2** satır (güncelleme notu + belge listesi). |
| **Geri dönüş** | Eklenen 1 not satırı + 1 liste satırı silinir. |

### G-3 — `tools/kontrol.js` CDN kontrolünün adının ve kapsamının dürüstleştirilmesi (P2 test açıklaması)

| Alan | İçerik |
|---|---|
| **Dosya** | `tools/kontrol.js` (satır 2365–2369) |
| **Önceki durum** | Kontrol adı **"Yayında dış CDN bağımlılığı yok"**; deseni yalnız `(?:src|href)="https?://…` **sabit HTML özniteliği** arıyordu. `s.src = XLSX_CDN` biçiminde **betikle enjekte edilen** CDN adresini yakalamıyordu → test **yanlış yeşil** veriyordu (dosya gerçekte jsdelivr'e bağımlı). |
| **Yapılan değişiklik** | **Davranış değişmedi** (aynı regex, aynı `every`, aynı sonuç). Kontrol adı **"Yayında sabit (src/href) dış CDN bağımlılığı yok"** yapıldı ve üstüne **4 satır açıklama** eklendi: dinamik enjeksiyonun bu desenle yakalanmadığı, tek bağımlılığın README "Tek dış bağımlılık" notunda ve R21/R22 **B-17** kaydında izlendiği. |
| **Gerekçe** | Testin ölçtüğü şey ile iddia ettiği şey arasındaki fark, yayın denetiminde yanlış güvene yol açıyor. Kontrolü "kırmızıya" çevirmek (dinamik CDN'i de yakalamak) **davranış/mimari** kararı olurdu → yapılmadı; yalnız ad + açıklama düzeltildi. |
| **Test** | `node tools/kontrol.js` → EXIT=0, **"OK Yayında sabit (src/href) dış CDN bağımlılığı yok"**, toplam **947 geçti / 0 başarısız**. `?v=` damga denetimi etkilenmedi (damgalar yalnız `assets/` altını hash'ler). |
| **Kanıt** | `tools/kontrol.js:2365-2369`; `npm run surum:denetle` → "Varlık sürümleri güncel". |
| **Geri dönüş** | 4 yorum satırı silinir, kontrol adı eski metne çevrilir. |

### G-4 — Yetim test betiği için npm script eklenmesi (tamamlandı, yalnız ekleme)

| Alan | İçerik |
|---|---|
| **Dosya** | `package.json` (satır 27) |
| **Önceki durum** | `test/bulutgiristest.js` depoda vardı ve **geçiyordu** (EXIT=0, `SONUC: PASS`) ama **hiçbir npm script'inde yoktu** → çalıştırılması unutulabilir bir testti. |
| **Yapılan değişiklik** | **Yalnız ekleme:** `"test:bulutgiris": "node test/bulutgiristest.js"`. Mevcut `test`, `test:b3`, `test:giris` vb. **hiçbiri değişmedi**; `npm test` zincirine **eklenmedi** (CI süresi/oynaklık riski alınmadı). |
| **Gerekçe** | Kapsamı açık, geri alınabilir, davranış değiştirmeyen eksik komut. |
| **Test** | `npm run test:bulutgiris` → EXIT=0, `SONUC: PASS`; `package.json` JSON olarak geçerli (`version=2.29.0`, Türkçe `description` bozulmadı); `npm test` → 947 + 136, 0 başarısız. |
| **Kanıt** | `package.json:27`; komut çıktısı: `PASS: gomulu bulut kimligi testte devre disi (otomatik esitleme kapali)` + `SONUC: PASS`. |
| **Geri dönüş** | Tek satır silinir. |

---

## C. Değiştirilen dosyalar

### C.1 Oluşturulan

| Dosya | Amaç | Boyut |
|---|---|---|
| `GECE-GOREVI-YAYIN-ONCESI-DURUM-RAPORU.md` | Bu rapor | yeni |
| `test/sql/r22-k2/R22-K2.7-TEST-MANUEL-UYGULAMA-PLANI.md` | **Önceki görevde** oluşturulmuştu; bu oturumda **değiştirilmedi** (804 satır / 56.293 bayt doğrulandı) | mevcut |

### C.2 Değiştirilen (yalnız bu oturumda)

| Dosya | Değişiklik | Boyut |
|---|---|---|
| `README.md` | Giriş: 1 satır düzeltme + 8 satır "Tek dış bağımlılık" notu | +13/−1 satır (dosyanın tamamı değil) |
| `test/sql/r22-k2/README.md` | 1 güncelleme notu satırı + 1 belge listesi satırı | +2 satır |
| `tools/kontrol.js` | 4 yorum satırı + 1 kontrol adı metni (davranış aynı) | +4/−1 satır |
| `package.json` | 1 yeni script (`test:bulutgiris`) | +1 satır |
| `GECE-GOREVI-YAYIN-ONCESI-DURUM-RAPORU.md` | Rapor içeriği | yeni |

### C.3 Silinen

**Hiçbir dosya silinmedi.** Silme ihtiyacı görülen dosyalar yalnızca **öneri** olarak §E/P2 ve §F'de listelendi (`test/d_dbg_kontrol.txt`, `test/d_rapor.txt`, `test/sonuc.txt`, `test/_run.log`, `test/kontrol-ilk.txt`, `test/Resimler.lnk`, kökteki `saglik-analiz.txt`, `saglik-yazim.txt`). Bu dosyalar kullanıcı verisi/tanık izi içerebileceği için **onaysız silinmedi**.

---

## D. Test sonuçları

### D.1 Çalıştırılan komutlar ve sonuçlar

| # | Komut | Sonuç | Not |
|---|---|---|---|
| 1 | `npm test` (değişiklik **öncesi** taban çizgisi) | **EXIT=0** · 1919 satır · **947 geçti / 0 başarısız** + **136 geçti / 0 başarısız** | 4 betik `SONUC: PASS` |
| 2 | `node tools/kontrol.js` (değişiklik **sonrası**) | **EXIT=0** · **947 geçti / 0 başarısız** | `OK Yayında sabit (src/href) dış CDN bağımlılığı yok` |
| 3 | `npm test` (değişiklik **sonrası**, iki kez) | **EXIT=0** · 1919 satır · **947 + 136 / 0 başarısız** | taban çizgisiyle **aynı** |
| 4 | `node test/bulutgiristest.js` / `npm run test:bulutgiris` | **EXIT=0** · `SONUC: PASS` | 15 satır, ağ çağrısı 0 |
| 5 | `npm run surum:denetle` (`tools/varlik-surum.js --denetle`) | **EXIT=0** | "Varlık sürümleri güncel (index.html, 404.html)" |
| 6 | Markdown bağlantı + çapa taraması (salt okunur betik) | **0 kırık bağlantı / 0 kırık çapa** | README 4 çapa, `yayin/README.md` 3 çapa |
| 7 | `git status` / `git diff --stat` / `git log` (salt okunur) | Beklenen | branch ve HEAD değişmedi |

### D.2 Başarısız testler

**Yok.** Bu oturumda hiçbir test kırmızıya dönmedi; taban çizgisi (947 + 136) ile sonuç (947 + 136) **birebir aynı**.

### D.3 Önceden var olan başarısızlıklar

**Yok (gözlenen).** Oturum başındaki ilk `npm test` de yeşildi; "önceden kırmızı olan test" kaydı bulunmadı.

### D.4 Çalıştırılmayan testler ve nedenleri

| Çalıştırılmayan | Neden |
|---|---|
| `npm run test:kullanici`, `test:saglik`, `test:onay`, `test:senaryo` | Yerel ve ağsızdır (jsdom + sahte `fetch`) ancak `npm test` zincirinde **değildir**; bu oturumda yalnız taban çizgisi + değişen alan doğrulandı, kapsam genişletilmedi (P1-3). |
| `npm run acil:canli`, `node tools/acil-tarih-canli.js` | **Canlı veri/Supabase** gerektirir → yasak. |
| `npm run yayin`, `npm run yayin:dogrula`, `npm run yayin:denetle` | `yayin/` paketi üretimi/dosya yazımı ve **ağ** gerektirir; ayrıca `tools/yayin-denetle.js` **izlenmiyor** (P0-1). |
| `test/PG-ORTAM-ONKONTROL.sql`, `test/sql/r22-k2/Q-A*.sql`, `test/GERCEK-PG-TEST-PLANI.md` senaryoları | **Veritabanı bağlantısı ve SQL çalıştırma** yasak (R22-K2.7 ölçümü ayrı onaya bağlı). |
| `.githooks/pre-push` zinciri | Push/commit yapılmadığı için tetiklenmedi; içeriği `npm test` ile aynıdır. |

### D.5 Test altyapısı güvenli mi?

**Evet (yerel testler için).** İncelenen testler `jsdom` + **sahte `fetch`** kullanır (`test/girisbuluttest.js:62`, `test/senkrontest.js`, `test/p7_senaryo_test.js`); `https://localhost/`, `https://ornek.supabase.co`, `https://test-sunucu.supabase.co` gibi **gerçek olmayan** adresler kullanılır. `test/bulutgiristest.js` ayrıca "test boyunca ag cagrisi yapilmadi [0]" kontrolü içerir. Bu nedenle testler çalıştırıldı; **canlı** doğrulama betikleri (`acil-tarih-canli`, `yayin-dogrula`) çalıştırılmadı.

---

## E. Açık teknik riskler

### P0 — Yayını engelleyen

**P0-1 · Yayın/test için zorunlu dosyalar Git'te izlenmiyor → temiz klonda CI kırmızı, yayın paketi üretilemez**

| Alan | İçerik |
|---|---|
| Kanıt | `git ls-files --error-unmatch` → **IZLENMIYOR**: `_headers`, `robots.txt`, `tools/yayin-denetle.js`, `tools/yedek-bundle.js`, `test/yayin_kalici_test.js`, `test/sql/` (10 dosya) |
| Bağlayan referanslar | `package.json:11` (`npm test` → `test/yayin_kalici_test.js`), `yayin:denetle` / `yedek` scriptleri, `.github/workflows/kontrol.yml:55` (`tools/yayin-denetle.js`), `tools/kontrol.js:2301,2307` (`robots.txt var`, `_headers var`), `tools/yayin-hazirla.js:60-61` |
| Mevcut durum | Yerelde **çalışıyor** (dosyalar çalışma ağacında); `git clone` sonrası **yok**. |
| Beklenen | Bu dosyalar sürüm kontrolünde olmalı; yoksa `npm test` "Cannot find module" / "FAIL robots.txt var" ile durur. |
| Teknik gerekçe | CI `actions/checkout` yalnız izlenen dosyaları getirir; `kontrol.js` kökte `_headers`/`robots.txt` arar (`pubKok = kok`, satır 2294). |
| Risk | **Yüksek** — yayın hattı tümüyle kırılır; R22-K2.7 belgesi de kayıp riskinde (`test/sql/` izlenmiyor) |
| Etkilenen modül | Yayın hattı + CI + dokümantasyon |
| Önerilen çözüm | İzlenen dosyaları `git add` + **tek commit** (`ISG_OTOMATIK_PUSH=0`) → onay **O-1**. Kod değişikliği **yok**. |
| Doğrulama | Temiz klonda `npm test`, ardından `npm run yayin && npm run yayin:denetle` |

**P0-2 · Canlı Supabase projesi, oda kodu ve anon anahtar istemciye gömülü; anon RLS erişimi açık**

| Alan | İçerik |
|---|---|
| Kanıt | `assets/js/bulut-kimlik.js:34` → `url: 'https://<CANLI_PROJE_REF>.supabase.co'`; `:37` → anon JWT (değeri bu raporda **maskelendi**); `:40` → `oda: '<ORTAK_ODA_KODU_MASKELENDI>'`; `sifreAktarimi: false` (B3 koruması **aktif**, iyi) |
| Beyan | Aynı dosyanın yorumu (~17-22): canlı veritabanındaki politika hâlâ **anon rolüne tam okuma/yazma** veriyor; "gerçek sınır R4 Auth + RLS" |
| Mevcut durum | Anon anahtar Supabase tasarımı gereği **herkese açıktır** — sorun anahtar değil, **RLS'in anon'a tam erişim vermesi** ve **oda kodunun ortak sır** olması. |
| Beklenen | R4 Auth + RLS (anon kapalı), ayrı TEST/PROD proje ref'i, oda kodu istemciden/repodan çıkarılmış |
| Risk | **Yüksek** — personel + **sağlık verisi**; oda kodunu bilen herkes okuyup değiştirebilir |
| Etkilenen modül | Kimlik/oturum, RLS, çok kiracılı izolasyon, sağlık verisi |
| Önerilen çözüm | Bu görevde **dokunulmadı**; ayrı görev (R4 + B3 migration + anahtar rotasyonu) → onay **O-2** |
| Doğrulama | TEST'te anon anahtarla `select`/`insert` **reddedilmeli** (R22-K2 / H-9 paketleri) |

### P1 — Yayın öncesi düzeltilmesi gereken

| # | Bulgu | Kanıt | Etki | Öneri |
|---|---|---|---|---|
| P1-1 | `20261113_b3_p3a_anon_yetki_kapatma.sql` **izlenmiyor ve uygulanmamış** | `git status` (`??`), `supabase/MIGRASYON-DURUM.md` §1–§2 | `anon` rolü `isg_rol_*` fonksiyonlarını **doğrudan** çalıştırabilir | O-1 kapsamında izle; **uygulama** ayrı onay (O-3) |
| P1-2 | XLSX CDN'den **SRI olmadan** yükleniyor; çevrimdışı kırılgan | `assets/js/saglik-calisma-kitabi.js:8,13`; R21-CF-01:223; R22 **B-17** | Tedarik zinciri riski + çevrimdışı özellik kaybı | Yerel paketleme veya `integrity` (O-4) |
| P1-3 | `npm test` zinciri **11 betik**; `test:kullanici`, `test:saglik`, `test:onay`, `test:senaryo`, `test:giris` CI'da **çalışmıyor** | `package.json:11` | Regresyon sessizce geçebilir | Ayrı "uzun/gece" iş akışı (onay) |
| P1-4 | `_headers` izlenmediği için CI'da **güvenlik başlığı denetimi hiç çalışmıyor** | P0-1 ile aynı kök; `tools/kontrol.js:2307-2320` | Yayın başlıkları denetimsiz | P0-1 çözümüyle kapanır |

### P2 — Küçük kullanılabilirlik/dokümantasyon

| # | Bulgu | Durum |
|---|---|---|
| P2-1 | CDN kontrolü dinamik enjeksiyonu ölçmüyor | **Ad + açıklama düzeltildi (G-3)**; davranış bilinçli değiştirilmedi |
| P2-2 | `test/` altında **30+ rapor**, merkezi indeks yok | Öneri: `test/README.md` indeksi (bu oturumda kapsam dışı) |
| P2-3 | Geçici çıktılar: `test/d_dbg_kontrol.txt`, `test/d_rapor.txt`, `test/sonuc.txt`, `test/_run.log`, `test/kontrol-ilk.txt` | **Silinmedi** (O-5) |
| P2-4 | `test/Resimler.lnk` (Windows kısayolu) izlenmiyor | Depoya girmemeli; `.gitignore` önerisi |
| P2-5 | `yayin/` klasörü mevcut → `npm run yayin` güvenlik gereği durur (çıkış 1) | Davranış **doğru** ve README §6.1'de belgeli; yayın öncesi elle müdahale gerekir |
| P2-6 | Kökte kişisel veri içerebilen `saglik-analiz.txt`, `saglik-yazim.txt` (gitignore'lu) | **Silinmedi** (O-5) |

### P3 — Yayın sonrası

- `xlsx` dosyasını depoya alıp CDN'i tamamen kaldırmak (CSP daraltması da mümkün olur).
- `bulut-kimlik.js` yerine **boş şablon + ayarlar ekranı** (R4 sonrası).
- Rapor indeksi/durum tablosunun betikle üretilmesi.
- Script ↔ dosya eşleşmesi denetimi (G-4'teki gibi yetim testlerin otomatik yakalanması).

---

## F. Kullanıcı onayı gereken işler

| # | İş | Gerekli karar | Önerilen sonraki adım |
|---|---|---|---|
| **O-1** | **Zorunlu dosyaların Git'e alınması** (`_headers`, `robots.txt`, `tools/yayin-denetle.js`, `tools/yedek-bundle.js`, `test/yayin_kalici_test.js`, `test/sql/` 10 dosya, R/H raporları) | Commit/push izni (P0-1) | `ISG_OTOMATIK_PUSH=0` ile **tek commit**, ardından `npm test` + `npm run yayin` + `npm run yayin:denetle` |
| **O-2** | **R4 Auth + RLS** (anon tam erişimin kapatılması, proje/oda ayrımı, anon anahtar rotasyonu) | Güvenlik mimarisi değişikliği (P0-2) | Ayrı görev: migration taslağı → TEST'te doğrulama → PROD; bu görevde **başlanmadı** |
| **O-3** | **`20261113_b3_p3a_anon_yetki_kapatma.sql` uygulaması** | DDL/GRANT (P1-1) | TEST'te `MIGRASYON-DURUM.md` §2 sırasıyla; sonuç Q-A4 ile ölçülür |
| **O-4** | **XLSX bağımlılığı**: yerel paketleme veya SRI | Tedarik zinciri (P1-2) | Yerel dosya tercih edilir; CSP `script-src` daraltılır |
| **O-5** | **Geçici/kişisel dosyaların silinmesi** (P2-3, P2-6) | Dosya silme | Önce içerik gözden geçirilir, sonra kullanıcı siler; ajan **silmedi** |
| **O-6** | **R22-K2.7 gerçek TEST ölçümü** (11 birim, §5.1 sırası) | §12.6 onay maddelerinin **birebir** yazılı teyidi | Onay sonrası TEST Studio'da tek `SELECT`; B-05/B-08 ayrı rapor turunda |

---

## G. Yayın hazırlık durumu

| Başlık | Durum | Kanıt / gerekçe |
|---|---|---|
| **Güvenlik** | **ENGELLENDİ** | P0-2 (anon RLS açık, oda kodu = ortak sır) ve P1-1 (anon EXECUTE migration uygulanmamış). Ölçüm yapılmadı → TAMAMLANDI denemez. |
| **Auth ve oturum** | **KISMEN TAMAMLANDI** | B3 korumaları kodda: `sifreAktarimi:false`, genel hata mesajı; `sifirlamaguvenlik`/`girisbulut`/`bulutgiris` testleri yeşil. R4 Auth geçişi **yok**. |
| **RLS** | **BEKLİYOR** | `Q-A2/Q-A3/Q-A7` ölçümü **yapılmadı** (DB yasak). `test/sema_rls_test.js` yeşil ama bu **canlı** kanıt değildir. |
| **Çok kiracılı veri izolasyonu** | **KISMEN TAMAMLANDI** | `sema_rls`, `senkron`, `rolparite`, `yetkirol` testleri yeşil; canlı politika kanıtı yok (Q-A2 bekliyor). |
| **Sağlık verisi güvenliği** | **KISMEN TAMAMLANDI** | Cihazda şifreli saklama + görüntüleme/yazma izni ayrımı kodda ve testlerde var; **canlı depolama** RLS'e bağlı olduğundan P0-2 ile risk altında. |
| **Mevcut modüller** | **TAMAMLANDI** | 11 ekran; `npm test` 947 kontrol yeşil; bu oturumda kod davranışı değişmedi. |
| **Testler** | **KISMEN TAMAMLANDI** | 947 + 136 yeşil; ancak 5 yerel test zincirde değil (P1-3) ve izlenmeyen dosyalar nedeniyle **temiz klonda kırmızı** (P0-1). |
| **Dokümantasyon** | **KISMEN TAMAMLANDI** | 0 kırık bağlantı/çapa; R22-K2.7 referansı (G-2) ve CDN ifadesi (G-1) düzeltildi; merkezi rapor indeksi yok (P2-2). |
| **DNS/Cloudflare/SSL** | **BEKLİYOR** | Bu oturumda **hiçbir** DNS/Cloudflare/SSL ayarı incelenmedi veya değiştirilmedi; `_headers`/`robots.txt` izlenmiyor (P0-1). |
| **Yedekleme ve geri dönüş** | **KISMEN TAMAMLANDI** | `tools/yedek-bundle.js` var ama **izlenmiyor** (P0-1) ve bu oturumda **çalıştırılmadı** (dosya yazımı). Geri dönüş planı R18/R20'de belgeli. |
| **Production hazırlığı** | **ENGELLENDİ** | P0-1 + P0-2 açık; R22-K2.7 TEST ölçümü onay bekliyor (O-6). |

---

## H. Sabah önerisi (ilk 5 iş, önem sırasına göre)

1. **O-1 — Zorunlu dosyaları commit et** (`ISG_OTOMATIK_PUSH=0`): P0-1'i kapatır, CI'yı yeşile döndürür, R22-K2.7 belgesini kayıptan korur. Kod değişikliği yok.
2. **O-2 — R4 Auth + RLS kararını ver** (P0-2): anon tam erişim + oda kodu ortak sır; sağlık verisi nedeniyle yayının **asıl** kapısı.
3. **O-6 — R22-K2.7 için §12.6 onay maddelerini birebir yaz** ve TEST ölçüm turunu başlat (11 birim, §5.1 sırası, tek `SELECT`).
4. **O-3 — `20261113` migration'ını TEST'te uygula** (anon EXECUTE kapatma) ve Q-A4 BÖLÜM 2 ile doğrula.
5. **P1-3 / O-4 — Test kapsamı + XLSX bağımlılığı**: uzun testler için ayrı iş akışı ve `xlsx` yerelleştirme/SRI kararı.

---

## Son güvenlik kontrolü (madde 9)

| Kontrol | Sonuç |
|---|---|
| Git durumu salt okunur kontrol edildi | ✅ `git status`, `git diff --stat`, `git log` yalnız okuma |
| Başlangıçtaki kullanıcı değişiklikleri korundu | ✅ 17 izlenen dosyanın kullanıcı satırları aynen duruyor; yalnız 4 dosyada kendi eklemelerim var (§C.2) |
| Onaysız dosya değişikliği | ✅ **Yok** — değişiklikler doküman/test-açıklama/script ekleme; veri, güvenlik, mimari dosyası **değişmedi** |
| Supabase/Production bağlantısı | ✅ **Kurulmadı** (`fetch`/`createClient`/CLI çağrısı yok) |
| SQL çalıştırıldı mı? | ✅ **Hayır** (`psql`, `supabase`, Studio, `Q-A*.sql` çalıştırılmadı) |
| Migration | ✅ **Yapılmadı** (dosya oluşturulmadı/düzenlenmedi/uygulanmadı) |
| Commit / push / merge / deploy | ✅ **Yapılmadı** (HEAD hâlâ `5ec6fd0`) |
| `ISG_OTOMATIK_PUSH=0` | ✅ **Korundu** — değer değiştirilmedi, hiçbir ortam değişkeni yazılmadı; politika `.githooks/post-commit` ve README'de olduğu gibi bırakıldı |
| Dosya silme | ✅ **Yapılmadı** (§C.3) |
| Branch değişikliği | ✅ **Yapılmadı** (`calisma/b3-guvenlik`) |

---

## Ek — Doğrulama komutları (tekrar üretilebilir)

```powershell
# Taban çizgisi / son doğrulama (yerel, ağsız)
npm test                        # 947 + 136 geçti, 0 başarısız
node tools/kontrol.js           # 947 geçti, 0 başarısız
npm run test:bulutgiris         # SONUC: PASS
npm run surum:denetle           # Varlık sürümleri güncel

# Envanter (salt okunur)
git status --porcelain=v1
git diff --stat
git ls-files --error-unmatch _headers robots.txt tools/yayin-denetle.js test/yayin_kalici_test.js
```

> Bu raporun hiçbir bölümü yeni bir güvenlik kararı **vermez**; yalnız mevcut kanıtı, yapılan geri alınabilir düzeltmeleri ve onay bekleyen işleri kayda geçirir.






