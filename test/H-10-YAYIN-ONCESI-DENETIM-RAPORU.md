# H.10 — YAYIN ÖNCESİ KAPSAMLI GÜVENLİK, VERİ BÜTÜNLÜĞÜ VE KALİTE DENETİMİ

- **Tarih:** 2026-11-21
- **Kapsam:** `isg-takip-merkezi` çalışma ağacı, kaynak kod, `yayin/` paketi,
  `supabase/migrations/`, test altyapısı ve önceki H.9 raporları.
- **Yöntem:** Yalnızca salt okunur inceleme + yerel test çalıştırma.
  Supabase'e **bağlanılmadı**, **SQL çalıştırılmadı**, migration uygulanmadı,
  Git yazma işlemi (commit/push/merge/branch) yapılmadı, `yayin/` üzerine
  yazılmadı, dosya silinmedi.
- **Gizlilik:** Rapora hiçbir gerçek parola değeri, e-posta listesi, JWT veya
  API anahtarı yazılmadı. Parola bulguları yalnızca **sayısal/konumsal** olarak
  (dosya:satır) raporlanır; satır içeriği tekrarlanmaz.

> **Kanıt sınıfı ayrımı (tüm rapor boyunca geçerlidir):**
> `[D]` = dosya kanıtı (statik, bu turda okundu),
> `[T]` = test kanıtı (bu turda çalıştırıldı),
> `[E]` = canlı ortam kanıtı — **bu turda hiçbir `[E]` üretilmedi.**

---

## A. GENEL SONUÇ

**KISMEN TAMAMLANDI**

| Alan | Durum |
| --- | --- |
| Statik kod/güvenlik denetimi (Aşama 1–2) | TAMAMLANDI `[D]` |
| Test altyapısı ve çalıştırma (Aşama 3, 5) | TAMAMLANDI `[T]` |
| Yayın paketi denetimi (Aşama 4) | TAMAMLANDI `[D]` |
| Güvenli düzeltmeler (Aşama 6) | TAMAMLANDI — **değişiklik gerekmedi** (gerekçe §D) |
| Kullanıcı kararı gerektiren konular (Aşama 7) | BEKLİYOR (§G) |
| Canlı RLS/auth/veri ölçümü | **ENGELLENDİ** — açık onay yok, hiçbir `[E]` yok |

Sınırlama: Bu rapor **dosya kanıtına** dayanır. Dosyada RLS politikasının
varlığı, canlı veritabanında o politikanın **etkin olduğunu kanıtlamaz**.

---

## B. BAŞLANGIÇ DURUMU

| Öğe | Değer | Kanıt |
| --- | --- | --- |
| Aktif branch | `calisma/b3-guvenlik` | `git rev-parse` |
| HEAD | `5ec6fd0` — "guvenlik: B3 P2 P3 ve PostgreSQL test hazirligi" | `git log -1` |
| `main` ile fark | `main...HEAD` = `0 2` → HEAD **2 commit ileride**, `main` bu düzeltmeleri **içermiyor** | `git rev-list --left-right --count` |
| Staged | 0 dosya | `git diff --cached` |
| Unstaged (değiştirilmiş) | 12 dosya | `git diff --name-only` |
| İzlenmeyen | 10 dosya (H.9 raporları + 1 migration + P7 csv + lnk) | `git ls-files --others` |
| `yayin/` | 28 dosya, 1.260.493 B, **Git'te izlenen dosya: 0** | `git ls-files yayin`, `Get-ChildItem` |
| `package.json` sürümü | `2.29.0` | `package.json:3` |
| Migration dosyaları | 6 adet (`20261108`…`20261113`) + `MIGRASYON-DURUM.md` | dizin listesi |

**Değiştirilmiş (unstaged) dosyalar:**
`README.md`, `assets/js/bulut.js`, `index.html`, `package.json`,
`supabase/MIGRASYON-DURUM.md`, `test/PG-ORTAM-ONKONTROL.sql`,
`test/girisbuluttest.js`, `test/sema_rls_test.js`, `test/senkrontest.js`,
`test/sifirlamaguvenlik_test.js`, `tools/kontrol.js`, `tools/yayin-hazirla.js`

**İzlenmeyen dosyalar:**
`supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql`,
`test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md`,
`test/H-9-GECE-GUVENLIK-DENETIM-RAPORU.md`,
`test/H-9-K6-A0-YAYIN-SENKRONIZASYON-INCELEMESI.md`,
`test/H-9-K6-A1-YAYIN-MARUZIYET-VE-SENKRONIZASYON-PLANI.md`,
`test/H-9-K6-A2-HESAP-PAROLA-GUVENLIK-DENETIMI.md`,
`test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md`,
`test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md`,
`test/Resimler.lnk`, `test/pg-sonuc-20261118-1235.csv`

**Önceki raporlar:** Beşi de mevcut (H-9 envanter, A0, A1, A2, gece denetimi;
ek olarak K6 kimlik modeli). Hiçbiri eksik değil. Bu turda sonuçları güncel
dosya durumu gibi **devralınmadı**; aşağıdaki bulgular mevcut ağaçtan
yeniden doğrulandı.

---

## C. TAMAMLANAN İŞLER (dosya:satır kanıtı)

### C.1 Kaynak kodda (HEAD) kapanmış kontroller `[D]`

| # | Kontrol | Kanıt | Durum |
| --- | --- | --- | --- |
| C1 | Sabit yönetici parolası kaldırılmış | `assets/js/varsayilan-veri.js:38` `SIFRE_MIN_UZUNLUK = 8`; `:43-45` "ŞİFRE YOKTUR (2.28.0 — R0): burada eskiden düz metin 4 haneli sabit parola yazıyordu" (değer maskelendi) | KAPALI |
| C2 | Asgari parola uzunluğu 8, tek kaynak | `assets/js/varsayilan-veri.js:36-38` | KAPALI |
| C3 | Kullanıcı numaralandırma (enumeration) kapatılmış | `assets/js/giris.js:34` `GENEL_KIMLIK_HATASI = 'E-posta veya şifre hatalı.'`; `:40,42,56` aynı metin (hesap yok / pasif / yanlış parola) | KAPALI |
| C4 | İlk şifre belirleme yalnız bulut kapalı kurulumda | `assets/js/giris.js:47-53` (`bulutYapilandirilmis()` ise genel hata) | KAPALI |
| C5 | `yetki.korunmasiz` kaçış yolu kaldırılmış | `assets/js/yetki.js:1489-1490` "B3 (2.29.0): `korunmasiz` kaldırıldı."; `assets/js/depo.js:3059`, `assets/js/giris.js:123`, `assets/js/yetki.js:1806` yalnız **yorum** satırı | KAPALI |
| C6 | Gönderim gövdesi açık alan listesine bağlanmış | `assets/js/bulut.js:996-1002` `GOVDE_ALANLARI`; `:1013-1027` `gonderiGovdesi()` beyaz liste | KAPALI |
| C7 | `sifre` alanı varsayılan olarak gönderilmiyor | `assets/js/bulut.js:1004-1010` `sifreAktarilirMi()`; `:1020-1026` `sifre` anahtarı çıkarılıyor | KAPALI |
| C8 | Gelen gövdedeki `sifre` yerel değeri ezemiyor | `assets/js/depo.js:3111-3138` `sifreKuraliUygula()` (`delete kisi.sifre`, yerel parola korunuyor) | KAPALI |
| C9 | Sağlık verisi paylaşılan gövdeye girmiyor | `assets/js/bulut.js:1029-1030` `kopya.saglikTakip = []` | KAPALI |
| C10 | Yeni cihazda hesap bulunamaması (bulut yarışı) giderilmiş | `assets/js/giris.js:290-321` `hesaplariBuluttanCek()` + `boslugaBekle`; `:333-354` `hesabiBulutlaAra()` | KAPALI |

### C.2 `yayin/` paketi — kaynakla uyumsuz ve riskli `[D]`

`yayin/` **eski** kodu taşıyor: yukarıdaki C1–C10 kontrollerinin hiçbiri
paket içinde yok.

| # | Bulgu | Kanıt (`yayin/…`) | Risk |
| --- | --- | --- | --- |
| Y1 | Sabit yönetici hesabı + **düz metin 4 haneli parola** | `assets/js/varsayilan-veri.js:32` (`sifre: <4 haneli sabit değer — maskelendi>`, `id: 'u1'`) | P0 |
| Y2 | Otomatik eklenen ikinci hesap (`u2`), düz metin 4 haneli parola | `assets/js/depo.js:760-771` (`veri.kullanicilar.push({ id: 'u2', … sifre: <4 haneli sabit değer — maskelendi> … })`) | P0 |
| Y3 | Kullanıcı numaralandırma: kayıtlı e-posta listesi hata mesajında | `assets/js/giris.js:30-42` (`kayitliEpostaIpucu()` → "Kayıtlı hesaplar: …") | P0 |
| Y4 | Tüm veri nesnesi (kullanıcı kayıtları dâhil) buluta gönderiliyor | `assets/js/bulut.js:372` `var govde = ISG.depo.al();` → `:387` `body: { veri: govde, … }`, `:397` `body: [{ oda, veri: govde, … }]` | P0 |
| Y5 | `yetki.korunmasiz` kaçış yolu mevcut | `assets/js/yetki.js:545`, `:642`; çağrı `assets/js/giris.js:188` | P0 |
| Y6 | İstemci tarafı parola sıfırlama akışı açık | `yayin/assets/js/giris.js` sıfırlama sekmesi (kaynakta B3 ile kapatıldı: `test/girisbuluttest.js`) | P1 |
| Y7 | Paket sürümü belirsiz (içerik 2.28.0 öncesi davranış) | `yayin/index.html` + yukarıdaki satırlar | P1 |

> **Not:** `yayin/` **Git'te izlenmiyor** (`git ls-files yayin` = 0). Yani
> paketin hangi commit'ten üretildiği sürüm kontrolüyle **kanıtlanamaz**;
> yalnızca içerik karşılaştırmasıyla "eski" olduğu gösterilebilir.

### C.3 Yayın betiği `tools/yayin-hazirla.js` `[D]`

| Kontrol | Sonuç | Kanıt |
| --- | --- | --- |
| Yıkıcı silme (`rmSync`/`rm -rf`) | **YOK** | Dosyada `rmSync`, `rmdir`, `unlink` çağrısı yok |
| Var olan `yayin/` üzerine yazma | **ENGELLİ (fail-closed)** | `if (fs.existsSync(hedef)) { … process.exit(1); }` — kopyalamadan **önce** |
| Zorla silme seçeneği (`--force`) | Yok (bilinçli) | Dosya başlığı yorumu |
| Kopyalanan kapsam | `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `README.md` + `assets/` | `dosyalar`/`dizinler` dizileri |
| Gizli anahtar/token dışlama | `assets/` tümü kopyalanıyor → `assets/js/bulut-kimlik.js` **pakete giriyor** | `dizinler = ['assets']` |
| Yedek/geri dönüş | Betikte yok; elle taşıma/adlandırma bekleniyor | Başlık yorumu |

G2.10-D/D-1 geçmişindeki yıkıcı `rmSync` davranışı **mevcut kodda yok**;
bu bulgu kapanmış sayılır `[D]`.

---

## D. YAPILAN DEĞİŞİKLİKLER

| Tür | Adet |
| --- | --- |
| Değiştirilen dosya | **0** |
| Oluşturulan dosya | **1** (`test/H-10-YAYIN-ONCESI-DENETIM-RAPORU.md`, bu rapor) |
| Silinen dosya | **0** |

**Neden kod değişikliği yapılmadı:**

1. Bu turda incelenen tüm güvenli düzeltmeler (C1–C10) **zaten HEAD'de**
   uygulanmış durumda; aynı işi tekrar etmek değişiklik gürültüsü üretirdi.
2. Kalan P0 bulgularının tamamı `yayin/` paketinde. Bu klasöre yazmak görev
   sınırları (§3.2, §7) gereği **yasak**; çözüm "paketi yeniden üretmek"
   olup yayın üretimi ayrı onay gerektirir.
3. Kalan diğer bulgular (RLS politikası, `anon` yetkisi, Auth geçişi, JSONB
   temizliği) **veritabanı/mimari kararı** gerektirir → §G'de bekliyor.

---

## E. TEST SONUÇLARI

Komutlar tek tek çalıştırıldı (PowerShell, `NO_COLOR=1`); çıkış kodları
`$LASTEXITCODE` ile okundu `[T]`.

| # | Komut | EXIT | Sonuç |
| --- | --- | --- | --- |
| 1 | `node tools/kontrol.js` | 0 | **943 geçti, 0 başarısız** |
| 2 | `node test/sifirlamaguvenlik_test.js` | 0 | PASS |
| 3 | `node test/yetkirol_test.js` | 0 | PASS |
| 4 | `node test/rolparite_test.js` | 0 | PASS |
| 5 | `node test/sema_rls_test.js` | 0 | TÜM TESTLER GEÇTİ |
| 6 | `node test/senkrontest.js` | 0 | PASS (`hata:1` senaryosu beklenen hata yolu) |
| 7 | `node test/yetkikapsam.js` | 0 | TÜM YETKİ KAPSAMI TESTLERİ GEÇTİ |
| 8 | `node test/uzmanatama_ui_test.js` | 0 | 66/66 geçti |
| 9 | `node test/girisbuluttest.js` | 0 | PASS (sıfırlama kapalı, `korunmasiz` yok) |
| 10 | `node tools/belge-test.js` | 0 | 28 geçti, 0 başarısız |
| 11 | `node tools/acil-tarih-dogrula.js --sessiz` | 0 | 136 geçti, 0 başarısız |

Notlar:

- `npm test` tek satırda birleşik çalıştırıldığında çıktı yakalanamadı
  (konsol kodlaması/ANSI); bu yüzden bileşenler **ayrı ayrı** çalıştırıldı.
  `npm test` zincirindeki **tüm** bileşenler koşuldu (9 + 2 = 11 komut),
  hepsi EXIT=0. **Çalıştırılamayan test yok.**
- `test/girisbuluttest.js`, `test/senkrontest.js`, `test/sema_rls_test.js`,
  `test/sifirlamaguvenlik_test.js`, `tools/kontrol.js` çalışma ağacında
  **değiştirilmiş** durumda (kullanıcı değişiklikleri korundu; geri alınmadı).
- Hiçbir test "PASS göstermek için" gevşetilmedi, silinmedi veya devre dışı
  bırakılmadı.
- Gerçek Supabase bağlantısı gerektiren testler (PG senaryoları,
  `test/PG-ORTAM-ONKONTROL.sql`, `test/pg-sonuc-20261118-1235.csv`) **kasıtlı
  olarak çalıştırılmadı**.

---

## F. AÇIK GÜVENLİK RİSKLERİ

### P0 — Yayın engelleyici

| ID | Risk | Kanıt | Durum |
| --- | --- | --- | --- |
| P0-1 | Yayın paketinde **sabit, düz metin yönetici parolası** (`u1`) | `yayin/assets/js/varsayilan-veri.js:32` | AÇIK |
| P0-2 | Yayın paketinde **otomatik eklenen düz metin parolalı `u2` hesabı** | `yayin/assets/js/depo.js:760-771` | AÇIK |
| P0-3 | Yayın paketinde **kullanıcı numaralandırma** (kayıtlı e-posta listesi ifşası) | `yayin/assets/js/giris.js:30-42` | AÇIK |
| P0-4 | Yayın paketi **tüm veri nesnesini** (kullanıcı `sifre` alanları dâhil) buluta gönderiyor | `yayin/assets/js/bulut.js:372,387,397` | AÇIK |
| P0-5 | Yayın paketinde **`yetki.korunmasiz('sifreGuncelle')`** kaçış yolu | `yayin/assets/js/yetki.js:545,642` + `giris.js:188` | AÇIK |
| P0-6 | **Yayınlanan sürüm ile düzeltilmiş kaynak ayrışmış**: düzeltmeler `main`'de değil, unpushed branch'te | `main...HEAD = 0 2`, HEAD `5ec6fd0` | AÇIK |

> P0-1…P0-5'in **canlı sitede etkin olduğu** bu turda doğrulanmadı `[E yok]`.
> Kanıt, "yayın kaynağı `yayin/` ise" koşuluna bağlıdır. Yayın kaynağı
> belirsizliği §G/K-1'in konusudur.

### P1 — Yayın öncesi kapatılması gereken

| ID | Risk | Kanıt |
| --- | --- | --- |
| P1-1 | Parolalar hâlâ istemci deposunda **düz metin** tutuluyor (kaynakta da) | `assets/js/depo.js:3062-3070`, `:3127-3132` |
| P1-2 | Kimlik doğrulama **Supabase Auth değil**; istemci `anon` anahtarıyla yazıyor | `yayin/assets/js/bulut.js:255-259` (`Authorization: Bearer <anon anahtar>`), `assets/js/bulut.js` aynı desen |
| P1-3 | `isg_veri_anon` politikasının **canlı** durumu ölçülmedi | `20261112_b3_p3_rls_tek_model.sql:221-240` (yalnız dosya/yorum), `20261110_b3_anon_kapatma.sql` arşiv | 
| P1-4 | JSONB içindeki mevcut `sifre` kayıtları temizlenmedi | `S-3`/`S-4` ölçümü yapılmadı (`[E yok]`) |
| P1-5 | Sunucu tarafı yetki/onay motoru yok; A/B/C sınıfı onay kuralları yalnız istemcide | `assets/js/yetki.js`, migration'larda onay tablosu yok |

### P2 — Orta

| ID | Risk |
| --- | --- |
| P2-1 | `S-5` çıktısındaki `qual`/`with_check` **politika ifadesini** düz metin döndürür; paylaşılırsa iç tasarım sızar |
| P2-2 | `S-7` sorgusu `isg_uyelik`/`isg_oda` tablolarına atıfta bulunur; bu tabloların canlıda **varlığı kanıtsız**. Tablo yoksa sorgu hata verir veya satır dönmez → "sonuç yok" **RLS kapalı demek değildir** |
| P2-3 | `assets/js/bulut-kimlik.js` yayın paketine giriyor; anahtar istemcide zorunlu olarak görünür (anon anahtarı tasarım gereği) |
| P2-4 | Sağlık verisi ayrı kasada tutulsa da aynı tarayıcı deposunda; özel nitelikli kişisel veri için ek şifreleme yok |

### P3 — Düşük / dokümantasyon

| ID | Risk |
| --- | --- |
| P3-1 | `yayin/` Git'te izlenmiyor → paket sürümü/geri dönüş izlenemez |
| P3-2 | Yayın paketi için otomatik yedek/geri dönüş betiği yok (yalnız elle taşıma talimatı) |

---

## G. KULLANICI KARARLARI (K-1 … K-8)

| ID | Konu | Mevcut durum / kanıt | Risk | Alternatifler | Öneri | Kullanıcıdan beklenen |
| --- | --- | --- | --- | --- | --- | --- |
| K-1 | **Yayın kaynağı ve dondurma** | `yayin/` eski kod, Git'te izlenmiyor | Düzeltmeler canlıya hiç ulaşmamış olabilir | (a) `yayin/` kaynağı olarak kabul et; (b) kaynağı dondur, `main`'i düzelt; (c) paketi yeniden üret | (b) → sonra (c) | Yayın kaynağının ne olduğunu ve düzeltmelerin ne zaman yayınlanacağını onayla |
| K-2 | **Supabase Auth'a geçiş** | Auth yok; istemci anon anahtarıyla yazıyor | Parola/oturum güvencesi yok | Geçiş (E) vs mevcut modeli sertleştirme (A/D) | Auth (E) uzun vadede tek doğru yol | Mimari karar + zaman planı |
| K-3 | **Eski hesapların aktarımı** | Parolalar düz metin JSONB'de | Aktarım sırasında veri kaybı | Toplu sıfırlama / davet bağlantısı / ilk girişte yükseltme | İlk girişte yükseltme + yöneticiye toplu davet | Yöntem seçimi |
| K-4 | **`isg_veri_anon` politikası** | Dosya kanıtı var, canlı ölçüm yok | Anon anahtarıyla tam yazma | Kaldır / daralt / bırak | Önce S-5/S-6/S-7 ölçümü, sonra kaldırma | Ölçüm izni + karar |
| K-5 | **RLS migration uygulaması** | 6 dosya, sıra belgeli; hiçbiri uygulanmadı (kanıt yok) | Yanlış sıra = kırılma | Uygula / ertele | Sıra: `20261109` → `20261111` → `20261112` → `20261113` | Uygulama izni + bakım penceresi |
| K-6 | **JSONB `sifre` temizliği** | S-3/S-4 ölçülmedi | Parola ifşası | Temizle / bırak | Ölçüm → yedek → temizlik (S-0 adımı) | Temizlik izni |
| K-7 | **Yazma kilidi / tek yazar modeli** | İstemci fail-closed, sunucu garantisi yok | Aynı anda çok yazar | Sunucu tarafı kilit | S-1/K-7 yazma durdurma adımı | Uygulama onayı |
| K-8 | **Yayına geçiş ve geri dönüş planı** | Yok | Geri dönüş yapılamaz | Elle yedek / sürümlü klasör | `yayin-YYYYMMDD` arşivleme + geri alma adımları | Plan onayı |

---

## H. YAYIN ÖNCESİ KABUL TABLOSU

| # | Madde | Durum | Kanıt / gerekçe |
| --- | --- | --- | --- |
| 1 | Başlangıç durumu belgelendi | TAMAMLANDI | §B |
| 2 | Kaynak kodda sabit parola yok | TAMAMLANDI | C1, C2 |
| 3 | Kaynak kodda enumeration kapalı | TAMAMLANDI | C3 |
| 4 | Kaynak kodda `korunmasiz` yok | TAMAMLANDI | C5 |
| 5 | Kaynak kodda `sifre` gönderimi varsayılan kapalı | TAMAMLANDI | C6, C7, C8 |
| 6 | Yayın paketinde sabit parola yok | **BEKLİYOR** | P0-1, P0-2 |
| 7 | Yayın paketinde enumeration kapalı | **BEKLİYOR** | P0-3 |
| 8 | Yayın paketinde `sifre` buluta gitmiyor | **BEKLİYOR** | P0-4 |
| 9 | Yayın paketinde `korunmasiz` yok | **BEKLİYOR** | P0-5 |
| 10 | Düzeltmeler `main`'e alındı | **BEKLİYOR** | P0-6 |
| 11 | Yerel test paketi geçiyor | TAMAMLANDI | §E, 11/11 EXIT=0 (943 + 66 + 28 + 136 + diğerleri) |
| 12 | `belge-test` / `acil-tarih-dogrula` koşuldu | TAMAMLANDI | §E satır 10–11 (28/0 ve 136/0) |
| 13 | Gizli anahtar/token taraması | KISMEN TAMAMLANDI | Kod içinde sabit JWT/API anahtarı **görülmedi**; `bulut-kimlik.js` ayrı incelenmeli |
| 14 | `yayin-hazirla.js` yıkıcı değil | TAMAMLANDI | C.3 |
| 15 | Yayın yedek/geri dönüş planı | BEKLİYOR | K-8 |
| 16 | RLS politikaları canlıda doğrulandı | **DOĞRULANAMADI** | `[E yok]`; S-5/S-6/S-7 |
| 17 | `isg_veri` içinde `sifre` var mı | **DOĞRULANAMADI** | `[E yok]`; S-3/S-4 |
| 18 | Supabase Auth kullanılıyor | **ENGELLENDİ** | P1-2, K-2 |
| 19 | Sunucu tarafı onay motoru | **ENGELLENDİ** | P1-5 |
| 20 | Sağlık verisi ek koruma | KISMEN TAMAMLANDI | C9 (buluta gitmiyor); depolama şifrelemesi yok |

---

## I. SON GÜVENLİK DEĞERLENDİRMESİ

**Mevcut kanıtlarla yayın yapılması GÜVENLİ DEĞİLDİR.**

Gerekçe:

1. **Yayın paketi (`yayin/`)** sabit ve bilinen parolalarla çalışan iki hesap
   (`u1` + `u2`), kullanıcı listesi ifşa eden hata mesajı, tüm veri nesnesini
   (parola alanları dâhil) buluta gönderen senkronizasyon ve oturumsuz parola
   yazma kaçış yolu içeriyor. Bu dört zincir tek başına P0'dır (P0-1…P0-5).
2. **Düzeltmeler yayın hattında değil.** HEAD (`5ec6fd0`) bu zincirleri
   kapatıyor ve 943+ yerel kontrol geçiyor; ancak HEAD `main`'in 2 commit
   ilerisinde ve **push edilmemiş**. Ayrıca `yayin/` paketi bu kodu içermiyor.
   Yani "kaynak iyi" bilgisi yayın güvenliği anlamına **gelmiyor**.
3. **Veritabanı tarafı ölçülmedi.** `isg_veri_anon` politikasının canlı
   durumu, `isg_veri` içindeki `sifre` sayısı ve tablo izinleri hiçbir `[E]`
   kanıtıyla doğrulanmadı. Auth olmadığı için RLS tek savunma hattıdır ve bu
   hat ölçülmemiştir.

Buna karşılık **kaynak kod (HEAD) yayınlandığı takdirde** P0-1…P0-5 kapanır;
kalan riskler P1 seviyesine iner (düz metin yerel parola, Auth yokluğu,
ölçülmemiş RLS). Bu nedenle doğru sıra: **önce yayın kaynağını dondur →
S-0 ölçümü → HEAD'i yayınla → RLS/Auth kararları**.

---

## J. SONRAKİ AŞAMA

**Kullanıcının vermesi gereken ilk karar: K-1 — yayın kaynağı ne olacak?**
(`yayin/` mi, `main`/HEAD mi; canlı site hangisinden besleniyor; düzeltmeler
ne zaman yayınlanacak.)

**Önerilen sıradaki görev (onay sonrası, tek tek):**

1. **S-0** — Ölçüm/azaltma adımı (SQL değil): yayın dondurma + yedek.
2. **S-3 / S-4 / S-2** — parola alanı sayımları (salt okunur, yalnız sayısal çıktı).
3. **S-5 / S-6 / S-7** — RLS ve izin envanteri.
4. Yayın paketinin yeniden üretimi + `main`'e alma + geri dönüş planı (K-8).
5. Auth geçiş mimarisi (K-2, K-3) ve sunucu tarafı onay motoru (P1-5).

---

# EK GÖREV — S-2 … S-7 VERİTABANI ÖLÇÜM HAZIRLIĞI VE KANIT YÖNETİMİ

## EK-1. Kaynak ve kapsam

- **Kaynak:** `test/H-9-K6-A2-HESAP-PAROLA-GUVENLIK-DENETIMI.md` §10.
- **Kapsam:** S-2, S-3, S-4, S-5, S-6, S-7 sorgularının ölçüm planına
  alınması ve sonuçların yorum kuralları.
- **Değişmez kural:** Sorguların **orijinal metinleri değiştirilmez**. Bu
  bölümde SQL metni yeniden yazılmamış; yalnızca amaç, beklenen sütunlar,
  yorum kuralları ve kanıt yönetimi tanımlanmıştır.
- **Durum:** Bu bölüm bir **hazırlık** planıdır. Sorgular **çalıştırılmadı**;
  hiçbir sonuç üretilmedi. `[E]` kanıtı sayısı: **0**.

## EK-2. Ölçüm ön koşulları (hepsi sağlanmadan çalıştırılmaz)

| # | Ön koşul | Gerekçe |
| --- | --- | --- |
| 1 | Kullanıcıdan **yazılı onay** ("salt okunur ölçüm yapılabilir") | Görev §3.2: Supabase bağlantısı ve SQL yasak |
| 2 | Oturum **salt okunur** açılır (`set default_transaction_read_only = on`) | Yanlışlıkla DML/DDL'i engeller |
| 3 | Sorgular **tek tek**, kendi transaction'ında çalıştırılır; `commit` yerine `rollback` | Kalıcı etki bırakmaz |
| 4 | Çıktı **sayısal/şema düzeyinde** kalır; hücre değerleri (parola, e-posta, ad) paylaşılmaz | KVKK + görev §3.2 |
| 5 | Sonuç dosyası `test/olcum/S-n-YYYYMMDD-HHMM.csv` olarak kaydedilir | Kanıt izlenebilirliği |
| 6 | Ölçüm anı (UTC), proje adı, ölçen kişi ve sorgu sürümü kaydedilir | Tekrarlanabilirlik |
| 7 | Hata çıktısı (varsa) **tam metniyle** saklanır; "sonuç yok" ile "hata" ayrılır | Sessiz yanlış yorumu önler |

## EK-3. Ölçüm planı tablosu

| Sorgu | Amaç | Öncelik | Beklenen sütunlar (şema düzeyi) |
| --- | --- | --- | --- |
| **S-2** | `isg_veri` satır sayısı + `kullanicilar` JSONB alanının tip dağılımı | Ön kontrol | `satir_sayisi`, `kullanicilar` tip sınıfı (array / object / null / diğer) |
| **S-3** | Hesap ve parola alanı sayımları | Kritik | `sifre_alanli_hesap`, `dolu_sifre` (yalnız sayı) |
| **S-4** | Dört haneli parola, kısa parola, sabit hesap profili | Kritik | `dort_haneli_sayisal`, `cok_kisa`, `ilk_kurulum_true`, `yetkili_rol`, `u2_kimlik` |
| **S-5** | `isg_veri` RLS politikaları | Kritik | `policyname`, `cmd`, `roles`, `qual`, `with_check` |
| **S-6** | `isg_veri` tablo izinleri | Kritik | `grantee`, `privilege_type` |
| **S-7** | İlgili tablolarda RLS bayrakları | Kritik | `relname`, `relrowsecurity`, `relforcerowsecurity` |

## EK-4. Yorum kuralları (zorunlu)

### S-2

- `satir_sayisi = 0` → **yalnızca** "ölçüm anında `isg_veri` tablosunda satır
  yok" diye yorumlanır.
- Bu sonuç **tek başına** başka bir yerde (başka tablo, başka şema, yerel
  tarayıcı deposu, eski yedek) veri veya parola bulunmadığını **kanıtlamaz**.
- `kullanicilar` alanının **array / object dağılımı ayrı** değerlendirilir:
  - `array` → beklenen model (kullanıcı listesi).
  - `object` → beklenmeyen biçim; hangi satırlarda olduğu **sayı** olarak not
    edilir, içerik okunmaz.
  - `null`/eksik → "hesap listesi bu satırda yok" demektir; "hesap yok"
    demek **değildir**.
- `satir_sayisi > 1` ise çok odalı/çok kayıtlı yapı var demektir; tek satır
  varsayımıyla yorum yapılmaz.

### S-3

- `dolu_sifre > 0` → **parola maruziyeti bulgusu KRİTİK** kabul edilir ve
  P0 olarak raporlanır.
- `sifre_alanli_hesap` ile `dolu_sifre` **farkı açıkça yazılır**:
  - `sifre_alanli_hesap` = `sifre` anahtarı **bulunan** hesap sayısı
    (değeri boş olsa da sayılır).
  - `dolu_sifre` = `sifre` anahtarı bulunan **ve değeri boş olmayan** hesap
    sayısı.
  - Fark = "anahtar var, değer boş" hesaplar (ilk kurulum bekleyenler).
    Bu hesaplar parola ifşası **değildir**, ama şema kirliliğidir.
- Gerçek parola değerleri **hiçbir aşamada** görüntülenmez, kopyalanmaz,
  rapora yazılmaz, ekran görüntüsüne alınmaz. Sonuç **yalnız sayı** olarak
  işlenir.

### S-4

Beş değer **ayrı ayrı** değerlendirilir; tek bir "temiz/kirli" hükmüne
birleştirilmez:

| Sütun | Anlamı | Yorum |
| --- | --- | --- |
| `dort_haneli_sayisal` | 4 haneli ve tamamen sayısal parolalar | > 0 → P0 (kaba kuvvetle saniyeler içinde kırılır) |
| `cok_kisa` | Asgari uzunluğun (8) altındaki parolalar | > 0 → P0/P1 (politika ihlali) |
| `ilk_kurulum_true` | Henüz parola belirlenmemiş hesaplar | > 0 → P1 (hesap devralma yolu; bulut açıksa kritik) |
| `yetkili_rol` | Yönetici/uzman gibi geniş yetkili hesaplar | Zayıf parolalı yetkili hesap varsa önem **yükselir** |
| `u2_kimlik` | Sabit kimlikli (`u2`) hesabın varlığı | > 0 → `yayin/assets/js/depo.js:760-771` tohumunun buluta sızdığının kanıtı → P0 |

- `u2_kimlik > 0` sonucu, **sabit kimlikli hesabın canlı veride var olduğu**
  şeklinde incelenir: bu hesap yayın paketinde otomatik üretildiği için
  varlığı, eski paketin en az bir kez buluta yazdığını gösterir.
- `u2_kimlik = 0` ise bu, "sabit hesap hiç oluşmadı" **demek değildir**;
  yalnızca "ölçüm anında yok" demektir (silinmiş veya hiç senkronlanmamış
  olabilir). Yerel tarayıcı deposu bu sorgunun kapsamı **dışındadır**.

### S-5

- Çıktıdaki `qual` / `with_check` sütunları **politika ifadesinin tam
  metnini** döndürür. Bu metin iç tasarımı (kolon adları, rol adları,
  koşullar) açığa çıkarır.
- Paylaşım kuralı: bu iki sütun **paylaşılan kanıttan çıkarılır**; yalnız
  "ifade var / yok / `true`" biçiminde sınıflandırılır.
- `cmd = 'ALL'` ve `roles` içinde `anon` bulunan bir politika → anon
  anahtarıyla **tam erişim** ihtimali → P0 adayı (S-6 ile birlikte
  değerlendirilir; tek başına yeterli değildir).
- Politika **hiç dönmezse** "RLS yok" değil, "politika tanımsız" diye
  yorumlanır: RLS açık + politika yok = **varsayılan red** (güvenli taraf).

### S-6

- `grantee` + `privilege_type` birlikte okunur; **`anon` satırı** ayrı
  işaretlenir.
- `anon` için `INSERT`/`UPDATE`/`DELETE` görülmesi → P0 adayı.
- Yalnız `SELECT` görmek yazma izni **değildir**; ama okuma ifşası olarak
  P1'dir.
- `authenticated` için `DELETE` görülmesi migration hedefiyle çelişir
  (`20261112` DELETE'i varsayılan redde bırakır) → uygulanmamış migration
  kanıtı sayılır.

### S-7

- `relrowsecurity = true` → RLS **açık**; `false` → **kapalı** (P0).
- `relforcerowsecurity` ayrıca not edilir (tablo sahibi de politikaya tabi mi).
- **Kritik uyarı:** `isg_uyelik` / `isg_oda` tablolarının canlıda **varlığı
  kanıtlı değildir** (`20261111` uygulanmamış olabilir). Bu tablolar yoksa:
  - sorgu hata verirse → "hata" olarak kaydedilir, **bulgu değildir**;
  - satır dönmezse → "tablo yok" **veya** "RLS bilgisi yok" anlamına gelir;
  - Her iki durumda da **"RLS kapalı" sonucu çıkarılmaz**; "doğrulanamadı"
    yazılır.

## EK-5. Sonuç kayıt şablonu

Her sorgu için aşağıdaki blok doldurulur (çalıştırma onayı sonrası):

```
Sorgu        : S-n
Calistirma   : YYYY-MM-DD HH:MM UTC
Ortam        : <proje adi> (canli | test)
Salt okunur  : evet (default_transaction_read_only=on) / rollback
EXIT / hata  : <yok | tam hata metni>
Olcum        : <sayisal degerler>
Yorum        : <EK-4 kurallarina gore>
Bulgu sinifi : P0 | P1 | P2 | P3 | bulgu yok | dogrulanamadi
Kanit dosyasi: test/olcum/S-n-YYYYMMDD-HHMM.csv
Maskeleme    : qual/with_check cikarildi mi? (S-5) - evet/hayir
```

## EK-6. Bu görev kapsamında yapılmayanlar

- Hiçbir SQL çalıştırılmadı, hiçbir Supabase bağlantısı kurulmadı.
- Sorgu metinleri değiştirilmedi, yeniden yazılmadı.
- Hiçbir gerçek parola/e-posta/ad değeri görüntülenmedi veya rapora yazılmadı.
- Ölçüm sonucu **uydurulmadı**; ilgili tüm maddeler "DOĞRULANAMADI" olarak
  işaretlendi.

## EK-7. EK GÖREV DURUMU

| Sorgu | Planlandı | Çalıştırıldı | Sonuç |
| --- | --- | --- | --- |
| S-2 | EVET | HAYIR | BEKLİYOR (onay) |
| S-3 | EVET | HAYIR | BEKLİYOR (onay) |
| S-4 | EVET | HAYIR | BEKLİYOR (onay) |
| S-5 | EVET | HAYIR | BEKLİYOR (onay) |
| S-6 | EVET | HAYIR | BEKLİYOR (onay) |
| S-7 | EVET | HAYIR | BEKLİYOR (onay) |

**Sonuç:** Ölçüm hazırlığı tamamlandı; yürütme için kullanıcı onayı bekleniyor.
