# GECE GÖREVİ 3/3 — VERİMLİLİK RAPORU

| Alan | Değer |
|---|---|
| Proje | İSG Takip Merkezi (`isg-siteleri/isg-takip-merkezi`) |
| Aşama | P0 — Güvenlik ve Veri Mimarisi / yayın hazırlığı |
| Görev | Gece Görevi 3/3 — paralelleştirilebilir işler, mikro görevler, hızlandırma |
| Ajan | DeepSeek V4.1 Flash |
| Tarih | 2026-11-25 |
| Dal / HEAD | `calisma/b3-guvenlik` / `5ec6fd0` — **değişmedi** |
| Önceki rapor | `GECE-GOREVI-YAYIN-ONCESI-DURUM-RAPORU.md` (2/2) — korundu, içeriği değiştirilmedi |
| İş kaydı | `GECE-GOREVI-IS-KAYDI.md` (ayrıntılı günlük) |
| Kısıtlar | DB/SQL/migration/Auth/RLS/tenant/production/API sözleşmesi/git yazma/deploy/dosya silme **YOK** — hepsine uyuldu |

> **Tek cümlelik özet:** Bu gece 4 güvenli düzeltme yapıldı; ayrıca **yayın öncesi kritik bir ürün kusuru**
> (`assets/js/bulut.js` bulut eşitlemesinde sonsuz döngü / uygulama kilidi) kanıtla ortaya çıkarıldı ve
> onaya bırakıldı. Ürün kodu değiştirilmedi; ana test zinciri yeşil (EXIT=0).

---

## 1. Toplam bulunan görev sayısı

| Kaynak | Sayı |
|---|---|
| Bu görevde bulunan yeni görevler (GG3-01 … GG3-08) | **8** |
| Bu görevde ölçüm/rapor olarak yürütülen iş (GG3-06) | 1 (yukarıdaki 8'in içinde) |
| Devralınan onay maddeleri (O-1 … O-6, önceki rapor §F) | **6** |
| **Toplam takip edilen iş kalemi** | **14** |

## 2. Tamamlanan görev sayısı — **4**

| ID | İş | Dosya |
|---|---|---|
| GG3-02 | P7 plan §4: S15/S16 "PASS" → "DOĞRULANMADI" + güncel durum notu | `test/P7-TEST-PLANI.md` |
| GG3-03 | P7 plan §5: zaman aşımı uyarısı + örnek komutlar | `test/P7-TEST-PLANI.md` |
| GG3-04 | P7 plan §7: "zincire EKLEMEYİN" ön koşulu | `test/P7-TEST-PLANI.md` |
| GG3-05 | `.gitignore` → `*.lnk` (kişisel kısayol depoya girmesin) | `.gitignore` |

## 3. Kısmen tamamlanan görev sayısı — **0**

Kısmi bırakılan iş yok; her görev ya tamamlandı ya da bilinçli olarak onaya/engele taşındı.

## 4. Kullanıcı onayı bekleyen görev sayısı — **3 başlık (9 alt madde)**

| ID | İş | Neden onay gerekiyor |
|---|---|---|
| **GG3-01** | `bulut.js` sonsuz döngüsünün kapatılması (**P0**) | Ürün kodu + yazma ön koşulu (P0-2 onay akışı) semantiği; veri bütünlüğünü etkiler |
| **GG3-07** | P7 sahte sunucusunun `select` projeksiyonuna uyması | Test altyapısı davranışı; S15/S16 sonuçlarını değiştirebilir |
| **GG3-09** | Devralınan O-1 … O-6 (6 madde) | Commit/RLS/Auth/migration/TEST ölçümü/onay gerektiren işler |

## 5. Engellenen görev sayısı — **1**

| ID | İş | Engel |
|---|---|---|
| **GG3-08** | `test:senaryo`'nun `npm test` ana zincirine eklenmesi | **GG3-01** çözülmeden eklenirse `npm test` ve CI işi hiç bitmez (mikro görev açlığı; zamanlayıcı çalışmaz) |

---

## 6. Değiştirilen dosyalar

| Dosya | Tür | Satır | Geri dönüş |
|---|---|---|---|
| `test/P7-TEST-PLANI.md` | Doküman (test planı) | §4 tablo öncesi not + 2 tablo satırı; §5 uyarı bloğu; §7 ön koşul bloğu | `git checkout -- test/P7-TEST-PLANI.md` |
| `.gitignore` | Yapılandırma | +3 satır (`# Windows kisayollari…`, `# Ornek…`, `*.lnk`) | Son 3 satırı sil |
| `GECE-GOREVI-IS-KAYDI.md` | **Yeni** doküman | Çalışma günlüğü (görev tablosu + kanıt) | Dosyayı sil (kullanıcı kararı) |
| `GECE-GOREVI-VERIMLILIK-RAPORU.md` | **Yeni** doküman | Bu rapor | Dosyayı sil (kullanıcı kararı) |

**Değişmeyenler (kasıtlı):** `assets/js/*` (ürün kodu), `index.html`, `package.json`, `tools/*`, `supabase/*`,
`test/*.js`, kullanıcının 17 yerel değişikliği, `ISG_OTOMATIK_PUSH=0` tercihi, önceki 2/2 raporu. **Hiçbir dosya silinmedi.**

## 7. Her değişiklik için önceki / yeni durum

| # | Önceki durum | Yeni durum | Doğrulama |
|---|---|---|---|
| 1 | `test/P7-TEST-PLANI.md` §4: `S15` ve `S16` **PASS** olarak kayıtlı (bugünkü kodla üretilemiyor) | Tablo öncesi "GÜNCEL DURUM (2026-11-25) — S15'te KİLİTLENME" notu; `S15`/`S16` = **DOĞRULANMADI**, tarihsel PASS parantez içinde korundu | `node tools/belge-test.js` → 136/136 geçti |
| 2 | §5: `node test/p7_senaryo_test.js` komutu uyarısız öneriliyordu (terminal süresiz asılı kalıyordu) | "UYARI (2026-11-25)" + PowerShell ve `timeout 60` örnekleri | Örnek PowerShell komutu birebir çalıştırıldı (45 sn → `Kill`) |
| 3 | §7: onay verilirse `test` zincirine `&& node test/p7_senaryo_test.js` eklenmesi öneriliyordu | "**ÖN KOŞUL — EKLEMEYİN**" bloğu: kilitlenme çözülmeden eklenirse CI 360 dk zaman aşımına kadar asılı kalır | Markdown denetimi; `package.json` değişmedi |
| 4 | `test/Resimler.lnk` untracked ve ignore edilmiyordu (yanlışlıkla commit riski) | `.gitignore:53` → `*.lnk`; dosya **silinmedi**, yalnız izleme dışı | `git check-ignore -v test/Resimler.lnk` → `.gitignore:53:*.lnk` |


---

## 8. Test sonuçları

### 8.1 Ana zincir (değişiklik sonrası, 2026-11-25)

| Komut | Sonuç |
|---|---|
| `npm test` | **EXIT=0**, 0 başarısız (`FAIL` satırı yok) |
| `node tools/kontrol.js` | **947 geçti, 0 başarısız**, EXIT=0 |
| `node tools/belge-test.js` | **136 geçti, 0 başarısız** |
| `node tools/varlik-surum.js --denetle` | OK — "Varlık sürümleri güncel (index.html, 404.html)" |
| `npm run test:bulutgiris` | PASS (14/14) |

> Not: Bu değişiklikler doküman + `.gitignore` olduğu için sayılar **taban çizgisiyle birebir aynıdır**; regresyon yok.

### 8.2 Zincir dışı betikler (bu gece ölçüldü — 7/8 yeşil)

| Betik | EXIT | PASS | FAIL |
|---|---|---|---|
| `test/kullanicitest.js` | 0 | 47 | 0 |
| `test/sagliktest.js` | 0 | 99 | 0 |
| `test/sagliktoplutest.js` | 0 | 48 | 0 |
| `test/onaytest.js` | 0 | 46 | 0 |
| `test/onayui_test.js` | 0 | 50 | 0 |
| `test/girisbuluttest.js` | 0 | 33 | 0 |
| `test/bulutgiristest.js` | 0 | 14 | 0 |
| `test/p7_senaryo_test.js` | — | — | — **KİLİTLENDİ (S15)** |

Toplam: **337 PASS / 0 FAIL** (P7 hariç).

### 8.3 P7 kilitlenmesinin kanıtı

| Ölçüm | Sonuç |
|---|---|
| Çalışma süresi | 45 sn sonra hâlâ çalışıyor; son çıktı `--- C) S15: eşzamanlı yazma ---` |
| CPU | `TotalProcessorTime` 21.72 sn → 31.78 sn (10 sn'de ≈10 sn CPU ≈ tek çekirdek %100) |
| 8 sn'lik `setTimeout` yarışı | **Hiç tetiklenmedi** → olay döngüsü bloke (mikro görev açlığı) |
| Çağrı izi (enstrümanlı kopya, repo dışı) | `cek → tamCek → gonder → ilkYuklemeYap → boslukKaniti` ×6 tur, sonra kesildi |
| Ağ trafiği | `GET ?select=veri,guncelleme` ↔ `GET ?select=oda&limit=1` dönüşümlü, 12+ istek, sınırsız |

**Yorum:** Bu bir test kusuru değil, **ürün kusurudur**; ayrıntı §11/P0-1.

---

## 9. Kalan bağımsız işler (izinli, düşük riskli — sıradaki gece yapılabilir)

| # | İş | Dosya | Süre | Not |
|---|---|---|---|---|
| B1 | `test:senaryo` **dışındaki** 7 yeşil betiğin `npm test` zincirine eklenmesi | `package.json` | 10 dk | Hepsi yeşil; yalnız süre maliyeti |
| B2 | `tools/kontrol.js` çıktısına özet satırı ("Sonuç: N geçti, M başarısız") | `tools/kontrol.js` | 15 dk | `belge-test.js` ile tutarlılık |
| B3 | P7 sahte sunucusunun `select` projeksiyonuna uyması (GG3-07) | `test/p7_senaryo_test.js` | 20 dk | S15/S16'yı etkileyebilir → önce onay |
| B4 | README'de "hangi test hangi riski kapatır" tablosunun tamamlanması | `README.md` | 20 dk | Doküman |
| B5 | `test/` altındaki geçmiş rapor dosyaları için `test/RAPORLAR-DIZINI.md` indeksi | yeni doküman | 20 dk | Arama kolaylığı |
| B6 | Erişilebilirlik taraması (odak sırası, `aria-*`, kontrast) — yalnız bulgu | `index.html` (okuma) | 30 dk | Değişiklik ayrı onay |

> **Not (görev kuralı §7):** Bu liste "görev sayısını artırmak" için değil, gerçek bulgu olduğu için verildi;
> hiçbiri bu gece uygulanmadı.

## 10. Birbirine bağlı / sıralı yürütülmesi gereken işler

```
(1) GG3-01  bulut.js sonsuz döngü düzeltmesi            <- ONAY (P0, urun kodu)
      |
      +-(2) S15/S16 senaryolarinin yeniden kosulmasi     <- (1) olmadan mumkun degil
      |       |
      |       +-(3) test:senaryo'nun npm test'e eklenmesi (GG3-08)  <- (2) yesil olmadan yapilmamali
      |
      +-(4) yeni birim testi: "yerelFazla + satir var -> baglan() <=2 sn'de biter"

O-1 commit (zorunlu dosyalar, ISG_OTOMATIK_PUSH=0) --+-- O-2 R4 Auth+RLS karari
                                                     +-- O-3 20261113 migration (TEST)
                                                           +-- O-6 R22-K2.7 §12.6 onayi + TEST olcum turu
```

**Kural:** (1) → (2) → (3) zinciri **tek yönlüdür**; ters sırada yapılırsa CI kırmızıya döner veya kilitlenir.
O-2 (Auth+RLS) ile O-3 (anon kapatma) birbirine bağımlıdır; birlikte planlanmalıdır.

---

## 11. Riskler (P0 / P1 / P2 / P3)

### P0-1 — `bulut.js`: bulut eşitlemesinde sonsuz döngü → uygulama kilidi (YENİ, kritik)

**Etki:** Ortak kaydı (Supabase odası) olan bir kurulumda, **yerel kayıtları buluttan yeni olan cihaz** var olan odaya
bağlandığında arayüz donar: CPU %100, sekmeyi kapatmadan kurtulunamaz, eşitleme hiçbir zaman tamamlanmaz ve
sınırsız GET isteği üretilir (pil/veri/kota). Bu durum **ilk bağlanma, yeniden bağlanma ve açılış (`baslat()`)**
yollarında oluşabilir.

**Tetikleyici koşullar (hepsi bir arada):** (a) uzak satır var, (b) yerel veri var, (c) birleştirme `yerelFazla` döner,
(d) `durum.sonUzakZaman` boş (yeni bağlantı / `ayarYaz({sifirla:true})`).

**Kök neden:** `bulut.js:1522` `gonder()` çağırıyor; ama `bulut.js:1451`'de okunan uzak damga `durum.sonUzakZaman`'a
atanmıyor → `bulut.js:1254` `ilkYuklemeYap()`'a düşüyor → `bulut.js:1085-1097` "satır var, boşluk kanıtlanmadı" →
`cek()` → `tamCek()`, `bulut.js:1475`'te `kanitBasarisiz = false` yapıp freni sıfırlıyor → döngü.

**Neden mikro görev açlığı?** Döngüdeki tüm promise'lar senkron çözülüyor; hiçbir adım makro görev (`setTimeout`)
beklemiyor. Bu yüzden zamanlayıcılar, istek süreleri ve testlerin zaman aşımı yarışları **hiç çalışmaz**.

**Öneri:** `tamCek()` içinde `yerelFazla` dalından önce `durum.sonUzakZaman = uzak;` (satır ~1499) → CAS yolu açılır.
Kalıcı fren alternatifi: `kanitBasarisiz` sıfırlamasını yalnız başarılı CAS yazmasından sonra yap + kanıt denemesi sayacı.
**Onay olmadan uygulanmadı** (ürün kodu + yazma ön koşulu).

### P0-2 — Devralınan: kritik dosyalar untracked → temiz klonda CI kırmızı

Önceki raporun P0-1'i aynen geçerli (`_headers`, `robots.txt`, `tools/yayin-denetle.js`, `tools/yedek-bundle.js`,
`test/yayin_kalici_test.js`, `test/sql/`). Karar: **O-1** — bu görevde yapılmadı.

### P0-3 — Devralınan: canlı Supabase kimliği + anon RLS açık

`assets/js/bulut-kimlik.js` içinde canlı URL/anon JWT ve oda kodu (ortak sır) gömülü; anon RLS hâlâ tam okuma/yazma.
Karar: **O-2 / O-3** — dokunulmadı. **P0-1 ile birleşince risk büyür:** anon yazma açıkken eşitleme kilidi,
kullanıcıyı "veri gitti" sanıp yeniden yüklemeye itebilir.

### P1-1 — P7 senaryo testi çalıştırılamıyor (S15/S16 doğrulanamıyor)

`test:senaryo` betiği kilitleniyor → eşzamanlı yazma ve bayat sürüm senaryoları **kanıtsız**. Doküman bunu artık
"DOĞRULANMADI" olarak söylüyor (GG3-02). Karar: **GG3-01** çözümüne bağlı.

### P1-2 — Devralınan: `20261113_b3_p3a_anon_yetki_kapatma.sql` untracked ve uygulanmamış (O-3)

### P1-3 — Devralınan: `npm test` ~16 betiğin 11'ini kapsıyor

Bu gece 7 betiğin yeşil olduğu **ölçüldü** (337 PASS); kapsam genişletmesi B1 olarak önerildi.

### P1-4 — Devralınan: `_headers` izlenmiyor → güvenlik başlıkları denetimi CI'da hiç çalışmıyor

### P2-1 — Sahte PostgREST `select` projeksiyonuna uymuyor (GG3-07)

Test altyapısı sadakati; `satirVar` sonucunu değiştirmediği için P0-1'in nedeni değil, ama yanıltıcı olabilir.

### P2-2 — `tools/kontrol.js` özet satırı yazmıyor

"947 geçti" bilgisi yalnız son satırda; `belge-test.js` biçimiyle tutarsız (B2).

### P3-1 — Kişisel/geçici dosyalar (devralınan O-5)

`test/Resimler.lnk` artık ignore edildi (GG3-05). Diğer geçici dosyaların **silinmesi** hâlâ onay bekliyor.

### P3-2 — `test/` altında 20+ geçmiş rapor

Arama/indeks zorluğu; B5 önerisi.


---

## 12. Yayın aşamasına etkisi

| Alan | Durum | Yorum |
|---|---|---|
| Yayın paketi üretimi (`npm run yayin`) | **Etkilenmedi** | Ürün dosyaları değişmedi; paket içeriği aynı |
| CI test kapısı (`npm test`) | **Yeşil** (EXIT=0) | Doküman/`.gitignore` değişiklikleri testleri etkilemez |
| **Bulut eşitlemesi (P0-1)** | **YAYINA ENGEL** | Ortak kayıt kullanan her kurulumda donma riski; düzeltilmeden yayınlanmamalı |
| Anon RLS / gömülü kimlik (P0-3) | **YAYINA ENGEL** (devralınan) | O-2/O-3 kararı olmadan yayın güvenli değil |
| Temiz klon / CI bütünlüğü (P0-2) | **YAYINA ENGEL** (devralınan) | O-1 commit'i yapılmadan CI kırmızı |
| Test kanıtı (S15/S16) | **Kısmi** | Düzeltme sonrası yeniden koşulmalı |
| Dokümantasyon doğruluğu | **İyileşti** | P7 planı artık gerçek durumu söylüyor (yanlış "PASS" yok) |

**Sonuç:** Bu geceki düzeltmeler yayın kalitesini artırdı ama **yayın kararını değiştirmez**:
P0-1 (yeni) + P0-2/P0-3 (devralınan) kapanmadan yayın **önerilmez**.

---

## 13. Sabah ilk yapılması gereken beş işlem

| # | İşlem | Süre | Neden ilk |
|---|---|---|---|
| **1** | **P0-1 kararı:** `bulut.js` döngü düzeltmesi için A/B seçeneğinden birini onayla (A önerilir) | 5 dk | Yayına engel; fark edilmeden yayınlanma riski |
| **2** | **O-1:** zorunlu untracked dosyaları `ISG_OTOMATIK_PUSH=0` ile commit et (temiz klon CI'ı düzelir) | 15 dk | CI bütünlüğü; P0-1 testleri buna dayanıyor |
| **3** | P0-1 düzeltmesini uygula ve S15/S16'yı **zaman aşımı altında** yeniden koş | 45 dk | Düzeltmenin kanıtı; ancak ondan sonra `test:senaryo` zincire eklenebilir |
| **4** | **O-6:** R22-K2.7 §12.6 yazılı onayı + TEST ölçüm turu planını netleştir | 20 dk | Yayın kanıt zincirinin eksik halkası |
| **5** | **O-2/O-3:** R4 Auth+RLS ve `20261113` anon-kapatma migration'ı için TEST ortamı kararı | 20 dk | P0-3; anon yazma açıkken P0-1 etkisi büyür |

> Sabah önceliği: **1 → 2 → 3** (ürün + CI), sonra **4 → 5** (güvenlik mimarisi kararları).

---

## Ek — Yeniden üretilebilir komutlar (bu rapordaki tüm sayılar)

```powershell
cd isg-siteleri/isg-takip-merkezi

# Ana zincir
npm test                                    # EXIT=0 bekleniyor
node tools/kontrol.js                       # "Sonuç: 947 geçti, 0 başarısız"
node tools/belge-test.js                    # "Sonuç: 136 geçti, 0 başarısız"
node tools/varlik-surum.js --denetle        # "Varlık sürümleri güncel"

# Zincir dışı betikler (hepsi EXIT=0)
node test/kullanicitest.js;    node test/sagliktest.js;   node test/sagliktoplutest.js
node test/onaytest.js;         node test/onayui_test.js;  node test/girisbuluttest.js
node test/bulutgiristest.js

# P0-1 kanıtı: KİLİTLENİR — zaman aşımı altında çalıştırın
$p = Start-Process node -ArgumentList 'test/p7_senaryo_test.js' -PassThru -NoNewWindow
Start-Sleep -Seconds 45; if (-not $p.HasExited) { $p.Kill() }   # 45 sn sonra hâlâ çalışıyor

# Ignore ve durum doğrulaması
git check-ignore -v test/Resimler.lnk       # .gitignore:53:*.lnk
git --no-pager log --oneline -1             # 5ec6fd0 (değişmedi)
git --no-pager status --porcelain=v1        # yalnız izinli dosyalar
```

---

## Ek — Bu görevde yapılmayanlar (özet)

- Ürün kodu (`assets/js/*`), `package.json`, `tools/*`, `supabase/*`, `test/*.js` **değiştirilmedi**.
- Supabase/PG bağlantısı, SQL/DDL/DML/GRANT/REVOKE, migration, Auth/RLS/tenant değişikliği **yapılmadı**.
- Git yazma (`add/commit/push/merge/checkout`), deploy, dosya silme **yapılmadı**.
- Önceki iki gece görevinin raporları **korundu**; O-1…O-6 kararları **devralındı**.

*Rapor sonu — 2026-11-25, Gece Görevi 3/3.*

