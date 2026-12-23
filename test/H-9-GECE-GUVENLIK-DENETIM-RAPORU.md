# İSG TAKİP MERKEZİ — H.9 GECE GÜVENLİK DENETİM RAPORU

**Görev kodu:** H9-NIGHT-AUDIT-01
**Proje:** İSG Takip Merkezi (`isg-takip-merkezi`, sürüm 2.29.0)
**Denetim türü:** Salt okunur kapsamlı güvenlik denetimi (kod/DB değişikliği yok)
**Denetim tarihi:** 20.11.2026 (yerel)
**Rapor dosyası:** `test/H-9-GECE-GUVENLIK-DENETIM-RAPORU.md` (bu denetimde oluşturulan TEK dosya)
**Görev durumu:** **KISMEN TAMAMLANDI** — kod/migration/test kanıtı tam; canlı Supabase durumu ve uygulanmış migration durumu **ölçülmedi** (bkz. §18, §18.1)

---

## 0. Yöntem, sınırlar ve kanıt sınıfları

Bu denetimde **hiçbir dosya değiştirilmedi**, hiçbir betik/test/SQL çalıştırılmadı, Supabase'e bağlanılmadı, ağ isteği gönderilmedi. Kullanılan tek yazma işlemi bu rapor dosyasının oluşturulmasıdır.

| Sınıf | Anlamı | Bu raporda |
| --- | --- | --- |
| **[Ö]** | Kullanıcının sağladığı gerçek SQL/sistem çıktısıyla ölçülmüş | **Yok** — bu oturumda canlı DB çıktısı sağlanmadı |
| **[D]** | Kaynak dosyada doğrudan bulunan kanıt (dosya:satır) | Ağırlıklı |
| **[Ç]** | Mevcut kanıtlardan çıkarılan sonuç | Var (açıkça işaretli) |
| **[H]** | Doğrulanmamış hipotez | Var (az sayıda) |
| **[E]** | Eksik kanıt | §18.1'de listeli |

**Kritik yöntem notu:** Bu raporda "canlı veritabanında şu politika vardır" biçiminde hiçbir **[Ö]** iddia yoktur. Migration dosyasının var olması uygulandığını göstermez; dosya başlıkları da kendilerini "UYGULANMADI (HAZIRLIK)" olarak işaretlemektedir [D].

---

## 1. Yönetici özeti — en önemli 10 bulgu

| # | Bulgu | Seviye | Kanıt |
| --- | --- | --- | --- |
| 1 | **Sunucu tarafı kimlik doğrulama yok.** İstemci hiçbir yerde Supabase Auth kullanmıyor; her istek `apikey: <anon>` + `Authorization: Bearer <anon>` ile gidiyor. RLS kararı **kullanıcıya göre değil, anon rolüne göre** verilir. | **P0** | [D] `assets/js/bulut.js:602-603`; `auth/v1`, `access_token`, `signInWithPassword`, `onAuthStateChange`, `createClient`, `.rpc(` → **0** gerçek eşleşme |
| 2 | **Anon erişim politikası kapatılmamış.** `isg_veri` üzerindeki `isg_veri_anon` (anon, ALL, `using(true) with check(true)`) hiçbir uygulanmış migration ile kaldırılmıyor; 20261112 ve 20261113 açıkça "B3 açığı bu betikten sonra da açıktır" diyor. | **P0** | [D] `20261112:239-244`, `20261113:158-160`, `20261110:7-13`; [Ç] istemci hâlâ anon rolüyle yazıyor |
| 3 | **Yayın paketi kaynaktan eski.** Yayındaki `giris.js` hâlâ `korunmasiz('sifreGuncelle')`, `kodGonder`, `sifreSifirla` ve **6 karakter** şifre asgarisi içeriyor; yayındaki `varsayilan-veri.js` varsayılan yönetici şifresini taşıyor. | **P0** | [D] `yayin/assets/js/giris.js:186,188`, `yayin/assets/js/bulut.js:398`, `yayin/assets/js/varsayilan-veri.js:32` |
| 4 | **Parola düz metin.** Kaynakta `sifreAktarimi: false` ile paylaşılan gövdeye yazımı durdurulmuş; ancak parola **yine düz metin** olarak `localStorage`'daki kullanıcı kaydında tutuluyor ve düz metin eşitliğiyle karşılaştırılıyor. | **P0** | [D] `depo.js:3065`, `giris.js:56`, `bulut-kimlik.js:56` |
| 5 | **Yayın ağacı sürüm kontrolünde değil** (`.gitignore:9`), 28 dosya izlenmiyor → yedek/geri alma ve "canlıda hangi sürüm var" sorusu cevapsız. | **P1** | [D] `.gitignore:9`; `git ls-files yayin` = **0**; `git check-ignore` = `.gitignore:9:yayin/` |
| 6 | **HEAD'deki yayın betiği yıkıcı:** `fs.rmSync(hedef, {recursive:true, force:true})`. Fail-closed düzeltme yalnız **commit edilmemiş çalışma ağacında**. | **P1** | [D] `git show HEAD:tools/yayin-hazirla.js:38`; `tools/yayin-hazirla.js:22-29` |
| 7 | **Yetki ve onay motoru tamamen istemci tarafında.** Supabase Edge Function yok; A/B/C sınıfı onay eşikleri sunucuda uygulanmıyor. | **P1** | [D] `yetki.js:1024-1066`; `supabase/` altında yalnız `migrations/` |
| 8 | **Tenant izolasyonu yalnız "oda" düzeyinde.** Tüm kurum/işyeri/personel/kullanıcı verisi **tek JSONB satırında**; satır içinde çalışan/kurum ayrımı yok. | **P1** | [D] `20261112:145`, `bulut.js:996-1002` |
| 9 | **Denetim izi istemci verisidir.** `denetim` dizisi `localStorage`'da, 400 kayıtla sınırlı ve **paylaşılan gövdeye dahil**; yazan herkes değiştirebilir. | **P2** | [D] `depo.js:3256-3272`, `bulut.js:1001` |
| 10 | **KVKK: yayında gerçek kişisel veri var.** Statik `index.html`'de site sahibinin gerçek ad-soyadı, varsayılan hesapta gerçek e-posta, README'de gerçek e-posta + yerel Windows kullanıcı yolu. | **P2** | [D] `index.html:131`, `varsayilan-veri.js:59`, `yayin/README.md:57,758` |

**Tek cümlelik hüküm:** Uygulama **statik bir istemci** olarak yazılmış, güvenlik sınırını istemciye koymuş; sunucu tarafındaki gerçek sınır (Auth + RLS) **tasarlanmış ama uygulanmamış** görünüyor. Bu hâliyle canlıda **P0 düzeyinde veri ifşası / yetkisiz yazma ihtimali** yüksektir; kesinleşmesi **yalnız canlı DB çıktısıyla** mümkündür.

---

## 2. Başlangıç durumu (denetim başında kaydedildi)

### 2.1 Git

| Alan | Değer |
| --- | --- |
| Aktif dal | `calisma/b3-guvenlik` |
| HEAD | `5ec6fd099338487f6689f8241d8e096eb10fb078` (`5ec6fd0`) — "B3 P2 P3 ve PostgreSQL test hazirligi" |
| Önceki commit | `a85964e` — "B3 hesap devralma yollari kapatildi, rol yetkileri siklastirildi (2.29.0)" |
| `main`, `origin/main`, `calisma/p2-kapsam` | `99ed617` (2.28.0) — **`main` bu daldan geride** |
| Staged | **Boş** |
| Unstaged (12) | `README.md`, `assets/js/bulut.js`, `index.html`, `package.json`, `supabase/MIGRASYON-DURUM.md`, `test/PG-ORTAM-ONKONTROL.sql`, `test/girisbuluttest.js`, `test/sema_rls_test.js`, `test/senkrontest.js`, `test/sifirlamaguvenlik_test.js`, `tools/kontrol.js`, `tools/yayin-hazirla.js` |
| Untracked (7) | `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql`, `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md`, `test/H-9-K6-A0-YAYIN-SENKRONIZASYON-INCELEMESI.md`, `test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md`, `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md`, `test/Resimler.lnk`, `test/pg-sonuc-20261118-1235.csv` |

**Unstaged fark istatistiği:** 12 dosya, **+2064 / −143**. En büyükleri: `bulut.js` (+1059), `senkrontest.js` (+801), `tools/kontrol.js` (87 satır değişim), `sema_rls_test.js` (+57), `MIGRASYON-DURUM.md` (+53), `PG-ORTAM-ONKONTROL.sql` (44 satır değişim), `yayin-hazirla.js` (24 satır değişim).

**Değerlendirme [Ç]:** 2.29.0 güvenlik çalışmasının tamamı **commit edilmemiş**; dal yalnız yerelde, `main`/`origin` 2.28.0 seviyesinde. "Başka klonda/CI'da güvenli sürüm çalışır" varsayımı geçersizdir. Bu, R6'nın (yıkıcı `rmSync`) etkisini büyüten **operasyonel bütünlük** riskidir.

### 2.2 Envanter

| Alan | Durum |
| --- | --- |
| Kaynak | `index.html`, `404.html`, `manifest.webmanifest`, `assets/js/*.js`, `assets/css/*`, `tools/*`, `test/*` |
| Yayın | `yayin/` — **28 dosya**, `.gitignore:9` ile dışlanmış, izlenmiyor |
| Migration | `supabase/migrations/` — **6 dosya** |
| Edge Function / sunucu kodu | **Yok** |
| Test | **15** `.js` test dosyası + 3 SQL/plan + 5 rapor/çıktı dosyası |

**Migration envanteri [D]:**

| Dosya | Boyut | Kendi başlığındaki durum |
| --- | --- | --- |
| `20261108_r4_auth_rls.sql` | 3563 B | "UYGULANMADI … ÇALIŞTIRILMAMIŞTIR" |
| `20261109_r4_v2_rol_parite.sql` | 13397 B | "UYGULANMADI (HAZIRLIK)" |
| `20261110_b3_anon_kapatma.sql` | 5872 B | "UYGULANMAMIŞTIR"; 20261109:47 → "UYGULANMAZ (arşiv)" |
| `20261111_b3_p2_sema_onarim.sql` | 16687 B | "UYGULANMADI (HAZIRLIK)" |
| `20261112_b3_p3_rls_tek_model.sql` | 13538 B | "UYGULANMADI (HAZIRLIK)" |
| `20261113_b3_p3a_anon_yetki_kapatma.sql` | 8889 B | "UYGULANMADI (HAZIRLIK)" — **untracked** |

### 2.3 Öncel raporlar

| Rapor | Durum |
| --- | --- |
| `test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md` | **Var** (görevde istenen dosya) |
| `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md` | Var |
| `test/H-9-K6-A0-YAYIN-SENKRONIZASYON-INCELEMESI.md` | Var |
| `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` | Var |
| H.8 rapor dosyaları | Ayrı dosya bulunamadı **[E]**; H.8 bulguları kod yorumlarında izleniyor (`bulut.js:160` "H.8-B", `bulut.js:216-233` "H.8-C") |

Önceki raporlar bağımsız doğrulanmış gerçek sayılmadı; bu rapordaki sayılar yeniden üretildi veya kaynak satırla desteklendi.

---

## 3. Supabase Auth analizi (Alt Görev B)

### 3.1 Desen taraması [D]

`assets/js/*.js` + `index.html` üzerinde aranan desenler ve sonuç:

| Desen | Sonuç | Not |
| --- | --- | --- |
| `auth/v1` | **0** | GoTrue uç noktası çağrılmıyor |
| `access_token` / `refresh_token` | **0** | Belirteç okunmuyor/yazılmıyor |
| `getSession` / `setSession` / `refreshSession` | **0** | Oturum API'si yok |
| `signInWithPassword` / `signUp` / `signOut` / `onAuthStateChange` | **0** | Auth SDK yok |
| `auth.uid` | **0** | İstemci varsayımı yok |
| `supabase-js` / `createClient` | **0** | SDK hiç yüklenmiyor |
| `.rpc(` | **0** | RPC çağrısı yok |
| `apikey` / `Authorization` / `Bearer` | **2 gerçek kod** | `bulut.js:602-603` (diğer eşleşmeler yorum) |

Eşleşmelerin tamamı ya yorum (`bulut.js:218`, `bulut.js:638`) ya plan/rapor metnidir; **çalışan auth kodu yoktur**.

### 3.2 Alt görev B sorularının yanıtları

| # | Soru | Yanıt | Kanıt |
| --- | --- | --- | --- |
| 1 | Gerçek Supabase Auth akışı var mı? | **Yok** | Yukarıdaki tablo [D] |
| 2 | Giriş yerel mi, sunucu doğrulamalı mı? | **Tamamen yerel**: `localStorage`'daki kullanıcı listesinde düz metin karşılaştırma | `giris.js:38-57` (özellikle `:56`), `yetki.js:155-196` |
| 3 | `Authorization` başlığı hangi fonksiyonda? | `istek(yol, secenekler)` | `bulut.js:598-605` |
| 4 | Gerçek kullanıcı access token'ı aktarılıyor mu? | **Hayır**; taşınan değer yalnız siteye gömülü **anon** anahtarı | `bulut.js:602-603`, `bulut-kimlik.js:37` |
| 5 | Anon key her istekte Bearer mı? | **Evet** | Aynı satırlar |
| 6 | Yerel oturum değişince API yetkisi değişir mi? | **Sunucuda değişmez** (rol hep `anon`). Yalnız istemci **yazma kapısı** istek üretmeyi engeller | `bulut.js:341-356` (`yazmaEngeli`), `:300-326` |
| 7 | Çıkışta sunucu tarafı oturum iptali var mı? | **Yok**; yalnız `localStorage` silinir + yerel denetim kaydı | `yetki.js:209-220` |
| 8 | Token yenileme var mı? | **Yok** (token yok) | [D] |
| 9 | `auth.uid()` kullanan RLS ile çalışır mı? | **Çalışmaz** [Ç]: istekler `anon` rolünde gider, `auth.uid()` NULL döner → `isg_uye()`/`isg_uye_yazar()` false; `to authenticated` politikaları hiç eşleşmez | `20261108:61-64`, `20261112:65-121`, `bulut.js:602-603` |

### 3.3 Sonuç ve kritik sıralama riski

- Bugünkü mimari: **"anon anahtarı = tüm yetki"**. Kimlik, istemcinin kendi `localStorage` kaydıdır; sunucu bunu görmez.
- **Dağıtım sırası tuzağı [Ç]:** `20261112` uygulanır ama istemci Auth'a geçmezse, `authenticated` politikaları anon isteklerle eşleşmez → **uygulama tamamen okunamaz hâle gelir**. `20261108` de aynı riski taşır ("1 ve 2 tamamlanmadan 3 çalıştırılırsa mevcut istemciler veriye erişemez", `20261108:11-13`).
- Buna karşılık **anon politikası kaldırılmadan** Auth'a geçilirse, eski istemciler (yayındaki sürüm) çalışmaya devam eder → **iki istemci kuşağı birlikte** yaşar (bkz. §15/G-12).

---

## 4. Parola ve oturum güvenliği (Alt Görev C)

### 4.1 Yaşam döngüsü [D]

| Aşama | Uygulama | Kanıt |
| --- | --- | --- |
| Hesap oluşturma | `depo.js` kullanıcı kaydı; şifre alanı düz metin | `depo.js:3044-3053` |
| Parola belirleme/değiştirme | `ISG.depo.sifreGuncelle(eposta, yeniSifre)` → `kullanici.sifre = String(yeniSifre)` | `depo.js:3062-3075` |
| Yetki sarmalayıcı | Oturum yoksa ret; başkasının şifresi yalnız sistem geneli yönetici | `yetki.js:1814-1838` |
| Parola doğrulama | Düz metin karşılaştırma `String(kullanici.sifre) !== String(sifre)` | `giris.js:56` |
| Parola aktarımı | `sifreAktarimi:false` → gövdeden `sifre` alanı çıkarılır; gelen `sifre` silinir | `bulut.js:1020-1028`, `depo.js:3111-3136` |
| Parola sıfırlama | **İstemcide kapatıldı** (`sifirlamaKapali:true`); kod üretimi/DOM/localStorage yok | `giris.js:475-481` |
| Yerel saklama | Tüm veri + `sifre` alanı `localStorage` JSON'unda | `depo.js:1881-1882` (ana veri), `:3256` (denetim) |
| Oturum oluşturma | `{kullaniciId, giris}` → `localStorage['isgtakip.oturum']` | `yetki.js:9, 198-207` |
| Oturum kapatma | Anahtar silinir; sunucu iptali yok | `yetki.js:209-220` |
| Yetki değişikliği | `oturum()` her çağrıda kullanıcıyı depodan yeniden okur; `aktif:false` oturumu düşürür | `yetki.js:175-196` |

### 4.2 Risk değerlendirmesi (10 madde)

| # | Risk | Durum | Kanıt / açıklama |
| --- | --- | --- | --- |
| 1 | Düz metin parola saklama | **Doğrulandı** | `depo.js:3065`; parola `localStorage`'da okunabilir |
| 2 | Düz metin karşılaştırma | **Doğrulandı** | `giris.js:56` |
| 3 | Parolanın ortak gövdeye yazılması | **Kaynakta kapatıldı**, yayında **açık** | `bulut.js:1020-1028` (kaynak) vs `yayin` paketinde `sifreAktarimi` yok → `A0:458-461` [D] |
| 4 | Parolanın başka kullanıcılara aktarılması | **Dolaylı var**: gövde tüm cihazlara iner; `sifre` alanı kaynakta silinse de **eski pakette** iner | `depo.js:3129`, `girisbuluttest.js:6-7` |
| 5 | DevTools ile parola/rol değiştirme | **Mümkün (yerel)** — `localStorage` yazılabilir; sunucu tarafı sınır yok | [Ç] `yetki.js:155-171` |
| 6 | Yerel oturum taklidi | **Mümkün**: imzasız `{kullaniciId}`; geçerli kullanıcı kimliği bilinirse oturum açılır | [D] `yetki.js:198-201`; [Ç] |
| 7 | Kullanıcı numaralandırma | **Kaynakta azaltıldı**: tek genel hata metni | `giris.js:34-36, 54-56` |
| 8 | Sıfırlama API'sinin yetkisiz kullanımı | **Kaynakta kapalı**, yayında **açık** (`kodGonder`/`sifreSifirla`) | `giris.js:475-481` vs `yayin/assets/js/giris.js:458-463` |
| 9 | Parola değiştirme yetki kontrolü | **İstemcide var** (oturum + kendi hesabı / sistem yöneticisi); sunucuda yok | `yetki.js:1819-1837` |
| 10 | Uzunluk/karmaşıklık kuralı | Kaynak **8** (`SIFRE_MIN_UZUNLUK`), yayın **6**; karmaşıklık kuralı yok | `varsayilan-veri.js:38`, `giris.js:86-89` vs `yayin/assets/js/giris.js:186` |

**Not:** Parola değerleri bu rapora yazılmadı; yalnız mekanizma ve satır kanıtı verildi.

---

## 5. Kaynak–yayın fark analizi (Alt Görev A · karşılaştırma)

### 5.1 Ölçüm [D]

`yayin/` altındaki 28 dosyanın her biri kökteki karşılığıyla **SHA-256** ile karşılaştırıldı:

| Sonuç | Sayı |
| --- | --- |
| Aynı (hash eşit) | **10** |
| Farklı | **18** |
| Kaynakta karşılığı yok | **0** |

**Farklı dosyalar:** `404.html`, `assets/css/style.css`, `assets/js/bicim.js`, `bulut-kimlik.js`, `bulut.js`, `depo.js`, `giris.js`, `plan-toplu.js`, `saglik-calisma-kitabi.js`, `saglik-takip.js`, `sayfalar-kayit.js`, `sayfalar-rapor.js`, `sayfalar.js`, `uygulama.js`, `varsayilan-veri.js`, `yetki.js`, `index.html`, `README.md`.

**Yorum [Ç]:** Fark "birkaç dosya" değil, **bütün uygulama sürümü** düzeyindedir (18/28). Yayın paketi 2.28.0 öncesi/B3 öncesi bir kuşağı temsil ediyor.

### 5.2 Satır sayıları [D]

| Dosya | Kaynak | Yayın | Yorum |
| --- | --- | --- | --- |
| `bulut.js` | 1913 | 824 | Kaynakta yazma kapısı, güvenli hata, CAS, damga yoklaması var; yayında yok |
| `yetki.js` | 1984 | 646 | Yayında kapsam/onay motorunun büyük kısmı ve `korunmasiz` kaldırma yok |
| `giris.js` | 485 | **638** | Yayın **daha uzun**: kaldırılmış sıfırlama akışı (kod üretimi, DOM, localStorage) hâlâ içinde |
| `varsayilan-veri.js` | 232 | 204 | Yayında varsayılan yönetici şifresi duruyor |
| `bulut-kimlik.js` | 59 | 44 | Yayında `sifreAktarimi` bayrağı yok |

### 5.3 Güvenlikle ilgili doğrulanmış farklar

| Konu | Kaynak | Yayın | Sınıf |
| --- | --- | --- | --- |
| Yazma kapısı (oturum yoksa yazma yok) | **Var** (`bulut.js:341-356`, `:300-326`) | **Yok** (0 eşleşme) | [D] |
| 401/403 ayrımı ve `sunucuReddi` hatırlama | **Var** (`bulut.js:182-214`, `:322`) | **Yok** | [D] |
| POST ilk yazma | `return=representation`; `resolution=merge-duplicates` **bilinçli yok** (`bulut.js:1129-1142`) | `prefer: 'resolution=merge-duplicates,return=minimal'` (`:398`) → körlemesine upsert | [D] |
| `sifreAktarimi` okuması | 3 eşleşme (`bulut.js:1004-1010`) | **0** → parola paylaşılan gövdeye yazılır | [D] |
| `korunmasiz('sifreGuncelle')` | **Kaldırıldı** (`yetki.js:1489-1493`) | **Var** (`yayin/assets/js/giris.js:188`) | [D] |
| `kodGonder` / `sifreSifirla` | **0 kod** (`giris.js:475-481`) | **Var** (`yayin/assets/js/giris.js:458-463` vb.) | [D] |
| Şifre asgarisi | `SIFRE_MIN_UZUNLUK = 8` (`varsayilan-veri.js:38`) | sabit **6** (`yayin/assets/js/giris.js:186`) | [D] |
| Varsayılan yönetici şifresi | `sifre: ''` + `ilkKurulum:true` (`varsayilan-veri.js:59-61`) | **Sabit varsayılan parola** tanımlı (`yayin/assets/js/varsayilan-veri.js:32`; değer bu rapora yazılmadı) | [D] |
| `index.html` betik sürüm damgaları | `bulut-kimlik.js?v=711254ae`, `bulut.js?v=0930a089` (`index.html:1228-1229`) | `?v=c22d436d`, `?v=ca99ce81` (`yayin/index.html:1188-1189`) | [D] |

### 5.4 Sonuç

**Kaynak ve yayın iki farklı güvenlik seviyesidir.** Kaynak, B3 düzeltmelerini içeriyor (kısmen commit edilmemiş); yayın paketi bu düzeltmelerin **hiçbirini** içermiyor ve canlıda parola sıfırlama/upsert/6 karakter gibi eski davranışları taşıyor.

---

## 6. Yayın senkronizasyon betiği güvenlik incelemesi (Alt Görev A)

İncelenen iki sürüm:

- **HEAD (`5ec6fd0`)**: `git show HEAD:tools/yayin-hazirla.js`
- **Çalışma ağacı**: `tools/yayin-hazirla.js` (commit edilmemiş, +24 satır)

### 6.1 Alt görev A sorularının yanıtları

| # | Soru | HEAD sürümü | Çalışma ağacı |
| --- | --- | --- | --- |
| 1 | Hangi kaynak dosyaları okuyor? | `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `README.md` + `assets/` dizini | Aynı |
| 2 | Nereye aktarıyor? | `yayin/` (kökte) | Aynı |
| 3 | Neyin üzerine yazıyor? | **Her şeyin** — önce `rmSync` | **Hiçbirinin**: hedef varsa durur |
| 4 | Kaynakta olmayan yayın dosyalarını siliyor mu? | **Evet** (tüm klasörü siler) | **Hayır** |
| 5 | Korumalı dosyalar nasıl belirleniyor? | Belirlenmiyor (denylist yok) | Yalnız "hedef klasör var mı" kapısı |
| 6 | Gizli dosya taşınma riski | **Var**: `assets/` **filtresiz** kopyalanıyor (`copyFileSync`, `:47-53`) → `assets/` içine konan `.env`/anahtar/pem aynen yayına gider | **Devam ediyor** |
| 7 | Yarıda kesilirse | Klasör silinmiş + kısmi kopya → **canlı paket bozuk** | Kısmi `yayin/` oluşur; hedef artık var olduğu için tekrar çalıştırma **durur** (elle temizlik gerekir) |
| 8 | Yedek/geri alma | **Yok** | **Yok** (hedef zaten yoksa oluşturur) |
| 9 | Uzak sunucu bağlantısı | **Yok** (yalnız `fs`) | **Yok** |
| 10 | İdempotent mi? | "Her çalıştırmada aynı sonuç" ama **yıkıcı** | **Değil**: ikinci çalıştırma hata verir |
| 11 | Hangi güvenlik dosyaları farklı? | §5.3 tablosu | Aynı |
| 12 | Önce hangi doğrulamalar? | §7 ön koşulları | §7 |

### 6.2 Kanıt

```
HEAD:  38: fs.rmSync(hedef, { recursive: true, force: true });
       39: fs.mkdirSync(hedef, { recursive: true });

Ağaç:  22: if (fs.existsSync(hedef)) { ... console.error('HATA: ... zaten var; üretim durduruldu.');
       25: 'Hiçbir dosya silinmedi, değiştirilmedi veya üzerine yazılmadı.'
       28: process.exit(1);
       38: const dizinler = ['assets'];   // filtresiz
```

### 6.3 Karar

**KOŞULLU GÜVENLİ** — yalnız **çalışma ağacındaki** sürüm için ve şu koşullarla:

| Koşul | Gerekçe |
| --- | --- |
| **K1** Fail-closed sürüm commit edilmeli ve "hedef varsa çalışmaz" testi eklenmeli | HEAD hâlâ yıkıcı; test yok (0 referans) |
| **K2** `yayin/` önce yeniden adlandırılarak yedeklenmeli | Betik hedef varsa durur; yedek = geri dönüş |
| **K3** `assets/` kopyası için denylist/allowlist | Filtresiz kopya gizli dosya sızdırabilir |
| **K4** Yayın öncesi kişisel veri temizliği | §10 |
| **K5** Üretim sonrası `yayin:dogrula` + 28 dosya / 0 fark doğrulaması | Betik kendi çıktısını doğrulamıyor |

**Karar gerekçesi:** Betik ağ üzerinden hiçbir şey yapmıyor, yalnız kopyalıyor; ama **geri alma yok** ve **hedef izlenmiyor**. Bu nedenle "GÜVENLİ" değil, "KOŞULLU GÜVENLİ".

---

## 7. RLS ve tenant izolasyonu (Alt Görev D)

### 7.1 Tasarım (migration metnine göre, **uygulanmış olduğu varsayılmadan**) [D]

| Nesne | Tanım | Erişim |
| --- | --- | --- |
| `public.isg_veri` | `oda`, `veri jsonb`, `guncelleme` — **tek satır = bir odanın tüm verisi** (`20261112:145`) | 20261112 sonrası: `SELECT/INSERT/UPDATE` yalnız `authenticated` + üyelik; `DELETE` politika yok + izin geri alınmış (`:189-190`) |
| `public.isg_uyelik` | `oda`, `kullanici_id → auth.users`, `eposta`, `rol`, `kurum_id`, `aktif` (`20261111:92-107`) | RLS açık; yalnız `isg_uyelik_kendi` SELECT (`:241`); **yazma politikası yok** → yalnız `service_role`/panel |
| `public.isg_oda` | `oda`, `kurum_id` (`20261111:76-81`) | RLS açık, **politika yok**, `anon`+`authenticated`'tan `revoke all` (`:230-231`) |
| `public.isg_uye(oda)` | `security definer`, `search_path=''`; `auth.uid()` + `aktif is true` + kurum eşleşmesi (`20261112:65-84`) | `authenticated`,`service_role` |
| `public.isg_uye_yazar(oda)` | Ek olarak `isg_rol_yazar(isg_rol_kanonik(rol))` (`:95-111`) | `authenticated`,`service_role` |
| `isg_rol_*` (4 fonksiyon) | Normalize/kanonik/yazar/tanıyor (`20261109:62-181`) | `authenticated`,`service_role`; `anon` 20261113 ile kapatılır (henüz uygulanmadı) |
| `isg_veri_anon` | anon, ALL, `using(true) with check(true)` | **Kaldırılmıyor** — 20261112:239-244, 20261113:158-160 |

### 7.2 Soruların yanıtları

| # | Soru | Yanıt |
| --- | --- | --- |
| 1 | Bir oda kaydı kaç kullanıcı/veri kapsar? | **O odadaki her şey**: kurumlar, işyerleri, kullanıcılar, personel, eğitim, risk, olay, dosya, talep, denetim — tek JSONB satırı (`bulut.js:996-1002`) |
| 2 | RLS hangi izolasyonu sağlıyor? | Yalnız **satır = oda** düzeyinde üyelik izolasyonu; satır içine inmez |
| 3 | Aynı JSONB içinde farklı çalışanların verisi ayrılabiliyor mu? | **Hayır**. Sunucu tek blok görür; ayrım yalnız istemci `yetki.js` kapsam filtresindedir [D]/[Ç] |
| 4 | Oda kodunu bilen anon neye ulaşır? | **Tüm satırlara** (yalnız o odaya değil): `isg_veri_anon` `using(true)` olduğundan `?oda=eq.X` filtresi istemci tercihidir, sunucu zorlamaz; oda kodu **gerekmez** [Ç] |
| 5 | Anon policy tüm oda verisini okuma/yazma ihtimali | **Var** — politika etkinse `SELECT/INSERT/UPDATE/DELETE` tüm satırlarda serbest [D] |
| 6 | `auth.uid()` politikaları mevcut istemciyle çalışır mı? | **Hayır** (anon istek, `auth.uid()` NULL) → §3.2/9 |
| 7 | Kullanıcı-kurum eşleşmesi nerede? | Sunucu tasarımı: `isg_uye` içinde `m.kurum_id = o.kurum_id` (`20261112:79-82`). İstemci: `yetki.js` `kapsam()` / `yonetimKapsami()` [D] |
| 8 | Tenant izolasyonu yalnız istemcide mi? | **Bugün evet** [Ç]: DB tarafı tasarlanmış, uygulanmamış; istemci anon rolüyle konuşuyor. Canlı durum **[E]** (SQL çıktısı yok) |

### 7.3 Sağlık verisi istisnası

Sağlık kayıtları **paylaşılan gövdeye hiç girmiyor**: ayrı `localStorage` anahtarı `isgtakip.saglik.kasa` (`depo.js:1882`, `:3285`) ve gövde üretiminde `kopya.saglikTakip = []` (`bulut.js:1019`).
**Ancak** bu bir **cihaz-yerel** ayrımdır; sunucu tarafı erişim kontrolü yoktur, veri cihazda düz metindir. Ayrıntı §10.

---

## 8. Migration incelemesi (Alt Görev D · dosya bazlı)

> Ortak uyarı: **Hiçbiri uygulanmış kabul edilmedi.** Aşağıdaki "etki" alanları *betik çalıştırılırsa* ne olacağını anlatır.

### 8.1 `20261108_r4_auth_rls.sql` (3563 B)

| Alan | Değer |
| --- | --- |
| Amaç | R4 Auth + RLS geçişinin ilk taslağı |
| Tablolar | `isg_uyelik` (oluşturur), `isg_veri` |
| Fonksiyonlar | `isg_uye(text)` (`:40-51`) |
| RLS | `isg_uyelik` açılır (`:30`) |
| Policy | `isg_uyelik_kendi` (SELECT, `kullanici_id=auth.uid()`); `isg_veri_uye` (ALL, `isg_uye(oda)`) |
| anon | **Dokunmaz**; `isg_veri_anon` kaldırma satırı **yorumda** (`:68`) |
| authenticated | Yalnız `isg_uye` execute (`:54`) |
| service_role | Açık grant yok |
| Geri dönüş | Policy yeniden yazılır; veri kaybı yok |
| Bağımlılık | `auth.users`; 20261109/11/12 ile **çelişir** (20261112 eski politikaları düşürür) |
| Risk | Tek başına uygulanırsa anon istemci **veriye erişemez** (`:11-13`) |

### 8.2 `20261109_r4_v2_rol_parite.sql` (13397 B)

| Alan | Değer |
| --- | --- |
| Amaç | Tek rol sözlüğü + istemci `yetki.js` ile normalizasyon paritesi |
| Tablolar | **Yok** (bilinçli: tabloya bağımlı değil) |
| Fonksiyonlar | `isg_rol_normalize` (`:62`), `isg_rol_kanonik` (`:98`), `isg_rol_yazar` (`:139`), `isg_rol_taniyor` (`:155`) — hepsi `search_path=''` |
| RLS / policy | **Yok** (20261112'ye taşındı) |
| anon | `revoke ... from public` (`:174-177`) — **`anon`'un doğrudan ACL'i kalır** (20261113'ün konusu) |
| authenticated | `grant execute` 4 fonksiyon (`:178-181`) |
| service_role | `grant execute` (`:178-181`) |
| Geri dönüş | `drop function`; veri etkisi yok |
| Bağımlılık | Yok; 20261112/13'ün ön koşulu |
| Risk | Eski `sistem`/`uzman` **yetki kazanmaz** (fail-closed, `:189-199`); veri dönüşümü kapalı |

### 8.3 `20261110_b3_anon_kapatma.sql` (5872 B) — **arşiv, uygulanmayacak**

| Alan | Değer |
| --- | --- |
| Amaç | Model-1: anon'u tamamen kapatmak |
| Tablolar | `isg_oda_sahip`, `isg_oda_uyelik` **oluşturur** |
| anon | `revoke all on isg_veri from anon` (`:37`), `drop policy isg_veri_anon` (`:40`) |
| authenticated | SELECT/INSERT/UPDATE üyelik politikaları (`:76-110`) |
| Geri dönüş | Politika yeniden yazılır; **anon açığı geri açılır** (`:31-32`) |
| Bağımlılık | R4 Auth istemci geçişi (`:20-22`) |
| Karar | `20261109:47`, `20261111:22`, `20261112:35-37` → **UYGULANMAZ (Model-1 arşiv)**; 20261112 §6 bu tabloların izinlerini kapatır (`:201-212`) |

### 8.4 `20261111_b3_p2_sema_onarim.sql` (16687 B)

| Alan | Değer |
| --- | --- |
| Amaç | Model-2 şeması: `isg_oda` + `isg_uyelik` (idempotent onarım, iki senaryo G1/G2) |
| Tablolar | `isg_oda` (`:76`), `isg_uyelik` (`:92`); sütun onarımı `kurum_id`, `aktif`, `guncelleme`, `olusturan` (`:123-129`) |
| Kısıtlar | `isg_uyelik_rol_kanonik` (`:103-104`), `isg_uyelik_eposta_bicim` (`:105-107`) |
| RLS | İkisi de açık (`:234-235`) |
| Policy | Yalnız `isg_uyelik_kendi` (`:241`) |
| anon | `revoke all on isg_uyelik` (`:222`), `revoke all on isg_oda` (`:230`) |
| authenticated | `grant select on isg_uyelik` (`:225`); `isg_oda`'ya **erişim yok** |
| service_role | `grant all` ikisinde (`:226`, `:231`) |
| Geri dönüş | Tablo/sütun silinmez, satırlar korunur; `aktif` **NULL = pasif** (fail-closed, `:115-118`) |
| Bağımlılık | `auth.users`; 20261112'den **önce** zorunlu |
| Risk | `aktif` NULL satırlar erişim kaybeder → geçişte kullanıcılar kilitlenebilir; kullanıcı bazlı `update` gerekir (`:297-300`) |

### 8.5 `20261112_b3_p3_rls_tek_model.sql` (13538 B)

| Alan | Değer |
| --- | --- |
| Amaç | Tek Model-2 RLS modeli: erişim fonksiyonları + komut başına politikalar |
| Tablolar | `isg_veri`, `isg_uyelik` (dokunmaz), Model-1 tabloları (izinleri kapatır) |
| Fonksiyonlar | `isg_uye` (`:65`), `isg_uye_yazar` (`:95`) |
| RLS | Değiştirmez (açık olduğu varsayımı) |
| Policy | `isg_veri_uye_oku` (SELECT, `:149`), `_ekle` (INSERT, `:157`), `_guncelle` (UPDATE, `:167`); **DELETE yok** |
| Eski policy | 10 adet isimle düşürülür (`:130-139`) |
| anon | **Dokunulmaz** (`:193-194`) → `isg_veri_anon` kalır |
| authenticated | `grant select, insert, update`; `revoke delete, truncate` (`:189-190`); fonksiyon execute (`:120-121`) |
| service_role | `grant all on isg_veri` (`:191`) |
| Geri dönüş | Eski politikalar yeniden yazılmalı; permissive OR nedeniyle **yetki genişletme** riski |
| Bağımlılık | 20261109 + 20261111 **zorunlu** (`:7-15`) |
| Risk | Anon açığı açık kalır (`:239-244`); DELETE bilinçli kapalı (`:172-185`) |

### 8.6 `20261113_b3_p3a_anon_yetki_kapatma.sql` (8889 B, **untracked**)

| Alan | Değer |
| --- | --- |
| Amaç | `anon`'un 4 `isg_rol_*` fonksiyonundaki **doğrudan EXECUTE** yetkisini kaldırmak |
| Tablolar | Yok |
| Fonksiyonlar | `isg_rol_normalize`, `isg_rol_kanonik`, `isg_rol_yazar`, `isg_rol_taniyor` (`:59-62`) |
| RLS / policy | Dokunmaz |
| anon | `revoke all ... from anon` (4 fonksiyon) |
| authenticated / service_role | Açıkça yeniden grant (korunur) |
| Doğrulama | `DO` bloğu `has_function_privilege('anon', …)`; kaldıysa **exception** (fail-loud, `:83-112`) |
| Geri dönüş | `grant execute ... to anon` (istenmeyen) |
| Bağımlılık | 20261109 uygulanmış olmalı; fonksiyon yoksa hata (bilinçli) |
| Kapsam dışı | `ALTER DEFAULT PRIVILEGES` değiştirilmez → **yeni** fonksiyonlar yine `anon=X` alır (`:36-39`, `:148-152`) |

### 8.7 Migration hükümleri

| Değerlendirme | Sonuç |
| --- | --- |
| Uygulama sırası | `09 → 11 → 12 → 13` (10 arşiv) [D] |
| Yıkıcı DDL | Yok (tablo/sütun silme yok; 20261112 yalnız policy düşürür) |
| Veri kaybı riski | Düşük; **erişim kaybı** riski yüksek (`aktif` NULL, `authenticated` geçişi) |
| Anon açığını kapatan betik | **Hiçbiri** (yalnız 20261110, o da arşiv) → B′-B kesimi **yazılmamış** [E] |
| Geri dönüş | Politikalar yeniden yazılabilir; **20261111 sonrası `aktif` doldurulmuşsa** geri alma yetki genişletir |

---

## 9. Rol ve yetki mimarisi (Alt Görev F)

### 9.1 Rol tanımları [D]

| Rol | Anahtar bayraklar | Kapsam | Yazma |
| --- | --- | --- | --- |
| Yönetici | `dogrudanYazar:true`, `onaylar:true`, `yonetir:true`, `tumIsyerleri:false` | Açık atamalar | Doğrudan |
| Sistem Yöneticisi | + `sistem:true`, `tumIsyerleri:true` | Sistem geneli | Doğrudan |
| OSGB Müdürü | `kurumKapsami:true`, `saltOkunur:true` | Kendi kurumu | **Yok** |
| Yetkili (İSG uzmanı) | `dogrudanYazar:false` | Atandığı işyerleri | Onay modeline göre talep/doğrudan |
| Görüntüleyici | `saltOkunur:true` | Atandığı işyerleri | **Yok** |

Kaynak: `yetki.js:11-54`. Normalizasyon/eşleme: `yetki.js:56-138` (Türkçe I katlaması, fail-closed `:140-147`).

**A/B/C sınıfı:** Uzman sınıfı eşikleri ve "tek uzman / onaylı" modları istemci `onayDurumu`/`onayModeli` içinde uygulanır (`yetki.js:1024-1066`); test kapsamı `test/yetkikapsam.js:9` ("uzman sınıfı eşikleri ve tek uzman kuralı") ile korunuyor. **Sunucuda karşılığı yok** [D]/[Ç].

### 9.2 Soruların yanıtları

| # | Soru | Yanıt |
| --- | --- | --- |
| 1 | Kullanıcı kendi rolünü değiştirebilir mi? | **Arayüz/sarmalayıcı üzerinden hayır**: `ADMIN_KORUMA` + `yonetir` + kapsam (`yetki.js:1770-1799`), kendine "tüm işyerleri" veremez (`yetkikapsam.js:10-11`). **Yerelde evet** [Ç]: `localStorage` yazılabilir; sunucu doğrulaması yok |
| 2 | Başka kurumun verisine erişebilir mi? | İstemci kapsam filtresi engeller; **sunucu engellemez** (anon) → §7.2/8 |
| 3 | A/B/C onay kuralları sunucuda uygulanıyor mu? | **Hayır** — onay motoru tamamen istemcide; DB'de onay tablosu/fonksiyonu yok |
| 4 | OSGB Müdürü / Sistem Yöneticisi ayrımı güvenli mi? | **Tasarımda evet**: ayrı roller, OSGB `saltOkunur`, sistem `tumIsyerleri`. **Uygulama sınırı istemci** olduğu için tek başına güvenli değil [Ç] |
| 5 | İstemci rol kontrolü tek başına güvenlik sınırı mı? | **Bugün evet** — ve bu yetersizdir; asıl sınır `authenticated` RLS'tir (uygulanmamış) |
| 6 | Yetki kaldırılınca eski oturum/istekler? | `oturum()` her çağrıda `aktif:false` görürse oturumu düşürür (`yetki.js:175-196`). **Ancak** buluta giden istek zaten anon olduğu için "yetkisiz kullanıcı" sunucuda ayrıca engellenmez [Ç] |

---

## 10. KVKK ve hassas veri teknik riskleri (Alt Görev H)

> Hukuki uygunluk hükmü **verilmedi**; yalnız teknik konum ve erişim kontrolü değerlendirildi.

### 10.1 Veri kategorileri ve konum [D]

| Kategori | Alan örnekleri | Konum | Buluta gider? |
| --- | --- | --- | --- |
| Personel kimlik | ad-soyad, sicil, işyeri | `personel[]` (ana JSON) | **Evet** (`bulut.js:998`) |
| Sağlık gözetimi | muayene tarihi, doktor, sonuç, çalışma sesi | `isgtakip.saglik.kasa` (`depo.js:1882`) | **Hayır** (`bulut.js:1019`) |
| Eğitim | eğitim kayıtları | `egitimler[]` | Evet |
| Risk değerlendirmesi | riskler, risk ekipleri | `riskler[]`, `riskEkipleri[]` | Evet |
| Saha tespitleri | DÖF/tespit | `tespitler[]` | Evet |
| İş kazası | olaylar | `olaylar[]` | Evet |
| Kullanıcı hesapları | e-posta, rol, (eski) `sifre` | `kullanicilar[]` | Evet (kaynakta `sifre` çıkarılır) |
| Kurum/işyeri | kurum, işyeri, adres | `kurumlar[]`, `isyerleri[]` | Evet |
| Denetim izi | kim/ne/zaman | `denetim[]` | Evet |

### 10.2 Soruların yanıtları

| # | Soru | Yanıt |
| --- | --- | --- |
| 1 | Sağlık verisi genel JSONB ile aynı erişim sınırında mı? | **Sunucuda hiç yok** → aynı sınırda değil. **Cihazda** aynı origin/`localStorage`; DevTools ile okunabilir [D] |
| 2 | Sağlık için ayrı erişim kontrolü var mı? | **İstemcide var**: `saglikGoruntule` / `saglikYazarMi` / `saglikIzin` (`yetki.js:1077-1116`); **sunucuda yok** |
| 3 | Görev gereği erişim ile gereksiz erişim ayrıştırıldı mı? | Kısmen: işyeri kapsamı + sağlık izni ayrı; ancak personel/eğitim/olay aynı blokta ve oda üyesine açık |
| 4 | Verilerin tamamı tenant izolasyonuna tabi mi? | Buluta giden veri **oda** düzeyinde; sağlık hiç buluta gitmiyor (izolasyon yerine **yokluk**) |
| 5 | Silme / dışa aktarma / erişim kaydı var mı? | Silme ve Excel çıktısı var (`saglikIzin` `disaAktar`); erişim kaydı **istemci denetim dizisi**, değiştirilebilir |
| 6 | Audit log hassas veri içerme riski | **Var**: `ozet` serbest metin; sağlık reddi kaydı "kim, hangi işyeri" yazıyor (`yetki.js:1120-1130`) |

### 10.3 Teknik bulgu → hukuki inceleme ayrımı

**Teknik (bu raporun hükmü):**

- Sağlık verisi cihazda **düz metin**; cihaz erişimi olan herkes okuyabilir.
- Yayındaki pakette **gerçek kişisel veri** var: statik `index.html:131` gerçek ad-soyad, `varsayilan-veri.js:59` gerçek e-posta, `yayin/README.md:57,758` gerçek e-posta + yerel kullanıcı yolu [D]. (Değerler bu rapora yazılmadı.)
- Yayındaki pakette **varsayılan yönetici parolası** tanımlı (`yayin/assets/js/varsayilan-veri.js:32`) → hesap devralma.
- Kişisel veri **oda üyesi herkese** açık (RLS oda düzeyi); "görev gereği erişim" ayrımı sunucuda yok.

**Hukuki inceleme gerektiren (teknik rapor hüküm vermez):**

- Veri işleme hukuki sebebi, aydınlatma, saklama süresi, imha politikası.
- Sağlık verisinin "özel nitelikli" statüsüne uygun ek güvenlik tedbirleri (şifreleme, erişim logu, ayrı yetki).
- Yurt dışına aktarım (Supabase bölgesi: `eu-north-1`, `bulut-kimlik.js:30`) ve veri işleyen sözleşmesi.

---

## 11. Audit log ve olay izleme (Alt Görev I)

### 11.1 Mekanizma [D]

| Öğe | Uygulama | Kanıt |
| --- | --- | --- |
| Kayıt ekleme | `ISG.depo.denetimEkle(kayit)` → `veri.denetim.unshift(...)` | `depo.js:3256-3266` |
| Sınır | **400 kayıt** (eskiler atılır) | `depo.js:3263` |
| Temizleme | `ISG.depo.denetimTemizle()` → `veri.denetim = []` | `depo.js:3268-3272` |
| Konum | Ana veri JSON'u (`localStorage`) + **bulut gövdesi** (`'denetim'`) | `depo.js:1881`, `bulut.js:1001` |
| Kapsam | Giriş/çıkış, yönetim işlemleri, sağlık reddi, onay kararları | `yetki.js:202-205`, `:1120-1130`, `:1474-1486` |
| Okuma | `denetimListe()`; sınırlı yönetici yalnız kendi işlemleri | `yetki.js:1428-1440` |
| Sunucu tarafı | **Yok** (Edge Function yok, DB trigger yok) | [D] `supabase/` envanteri |

### 11.2 Soruların yanıtları

| # | Soru | Yanıt |
| --- | --- | --- |
| 1 | Audit log mevcut mu? | **Var**, ama istemci tarafında |
| 2 | İstemciden değiştirilebilir mi? | **Evet**: `denetimTemizle()` ve doğrudan `localStorage`/bulut PATCH |
| 3 | Sunucuda güvenilir kayıt var mı? | **Yok** |
| 4 | Kullanıcı/kurum/zaman/işlem kaydediliyor mu? | Kullanıcı + zaman + `tur/islem/ozet` var; **kurum** alanı standart değil (bazı kayıtlarda `isyeriId`) |
| 5 | Hassas veri loglanması engelleniyor mu? | **Kısmen**: parola/token yazılmıyor; ancak `ozet` serbest metin ve sağlık/işyeri bilgisi taşıyabiliyor |
| 6 | Loglar tenant bazında ayrılıyor mu? | **Hayır**: tek `denetim` dizisi, tüm odanın kayıtları bir arada |
| 7 | Yetkisiz kullanıcı logları değiştirebilir mi? | **Evet** (oda yazma yetkisi olan / anon politika açıkken herkes) |

### 11.3 Öneriler (uygulanmadı)

- Sunucu tarafı **append-only** tablo: `isg_denetim(id, oda, kullanici_id, islem, hedef, zaman, ozet)`; `INSERT` yalnız `authenticated`, `UPDATE/DELETE` **revoke**.
- Kolon düzeyi kısıt: parola/token/TCKN benzeri alanlar için `CHECK`/maskeleme.
- RLS reddi ve 401/403 olayları Supabase loglarından ayrıca izlenmeli (istemci logu güvenilmez).

---

## 12. Test kapsamı analizi (Alt Görev J)

**Hiçbir test çalıştırılmadı** (görev yasağı). Aşağıdaki "durum" yalnız **kapsam** beyanıdır; başarı kanıtı değildir.

| # | Senaryo | Durum | Kanıt / dosya |
| --- | --- | --- | --- |
| 1 | Oturumsuz yazma | **Test var** | `sifirlamaguvenlik_test.js:2`, `p7_senaryo_test.js:172-176`, `bulut.js:341-356` |
| 2 | Yetkisiz kullanıcı yazma | **Test var** | `yetkikapsam.js` (OSGB salt okunur), `senkrontest.js` |
| 3 | Rol değiştirme girişimi | **Kısmen** | `yetkikapsam.js:10-12` (kendine tüm işyerleri veremez); rol yükseltme denemesi ayrı test değil |
| 4 | Başka tenant verisine erişim | **Kısmen** | Kapsam/işyeri testi var; **çok odalı** senaryo yok (tek oda varsayımı) |
| 5 | Anon erişim | **Kısmen** | `sema_rls_test.js` yalnız **statik metin** denetler (`:10-14`); gerçek anon isteği yok |
| 6 | Auth token olmadan RLS | **Test yok** | Auth istemcide yok |
| 7 | Süresi dolmuş token | **Test yok** | Token yok |
| 8 | Yetkisi iptal edilmiş oturum | **Kısmen** | `yetki.js:175-196` `aktif:false`; test 11 (`sifirlamaguvenlik`) imzasız oturum odaklı |
| 9 | Parola sıfırlama yetkisiz çağrı | **Test var** | `sifirlamaguvenlik_test.js:6-10`, `girisbuluttest.js:14-15` |
| 10 | API üzerinden doğrudan yazma | **Kısmen** | Sahte Supabase ile (`senkrontest`, `girisbuluttest`); **gerçek** Supabase'e karşı yok |
| 11 | Çakışan eşzamanlı kayıt | **Test var** | `senkrontest.js:5-7` (CAS, sıfır satır → birleştir) |
| 12 | 401/403 hata mesajları | **Kısmen** | `bulut.js:205-214`; `senkrontest` içinde sınırlı |
| 13 | Sunucu hata ayrıntısı sızması | **Kısmen** | `bulut.js:216-247` fail-closed maskeleme; ayrı regresyon testi yok |
| 14 | Sağlık verisi erişim sınırları | **Test var** | `yetkikapsam.js:8`, `sagliktest.js`, `sagliktoplutest.js` |
| 15 | Yayın dosyalarının kaynakla eşleşmesi | **Kısmen** | `tools/yayin-dogrula.js` aracı var (`npm run yayin:dogrula`); `npm test` zincirinde **değil** |

**Kapsam boşlukları [Ç]:** Çok-odalı izolasyon, gerçek Supabase üzerinde RLS davranışı, `auth.uid()` akışı, 401/403 ve RLS reddinin **canlı** doğrulanması, yayın↔kaynak otomatik testi. Bu maddeler yalnız canlı test projesi + SQL çıktısıyla kapanır.

---

## 13. P0–P3 güvenlik risk matrisi (Alt Görev K)

> "Doğrulanmış" = dosyada doğrudan kanıt [D]. Canlı DB davranışı **hiçbir maddede** doğrulanmış sayılmadı [E].

| No | P | Bulgu | Kanıt | İstismar koşulu | Mevcut koruma | Eksik koruma | Öneri | Onay |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **R1** | **P0** | Sunucu tarafı kimlik yok; tüm istekler anon | `bulut.js:602-603`; auth desenleri 0 | Siteyi açan herkes isteği kendi tarayıcısından atar | İstemci yazma kapısı (`bulut.js:341`) | Sunucu kimliği; token | Auth geçişi (§15) | **Gerekli** |
| **R2** | **P0** | `isg_veri_anon` politikası kaldırılmıyor | `20261112:239-244`, `20261113:158-160` | Anon anahtarı + REST çağrısı | Hiçbiri (politika açıksa) | Anon kesimi (B′-B) | Önce ölç (S-2), sonra kes | **Gerekli** |
| **R3** | **P0** | Yayın paketi eski: `korunmasiz`, `kodGonder`, 6 karakter, `merge-duplicates`, sabit varsayılan parola | `yayin/…/giris.js:186,188`, `bulut.js:398`, `varsayilan-veri.js:32` | Canlı siteye gelen herkes | Kaynakta düzeltildi (yayında değil) | Yayın senkronu | K1-K5 + yayın (§16/1) | **Gerekli** |
| **R4** | **P0** | Parola düz metin; eski bulut kopyası | `depo.js:3065`, `giris.js:56` | Cihaza/`localStorage`'a erişim; eski bulut gövdesi | `sifreAktarimi:false` (kaynak) | Hash/Auth, veri temizliği | Auth + `sifre` temizliği | **Gerekli** |
| **R5** | **P1** | HEAD'deki `yayin-hazirla.js` `rmSync` yıkıcı; testi yok | `HEAD:38`; 0 test referansı | Betiği başka klonda/CI'da çalıştırmak | Çalışma ağacı fail-closed (commit dışı) | Commit + test | K1 | **Gerekli** |
| **R6** | **P1** | `yayin/` izlenmiyor; yedek/rollback yok | `.gitignore:9`; `git ls-files yayin`=0 | Betik hatası / yanlış kopya | Elle yeniden adlandırma alışkanlığı | Sürüm/rollback | K2 + `yayin-yedek-*` | **Gerekli** |
| **R7** | **P1** | Rol/onay/kapsam yalnız istemcide | `yetki.js:1024-1066`, `:1770-1799` | İstemci devre dışı bırakma / doğrudan REST | UI + sarmalayıcı | Sunucu policy | Auth + RLS + onay tablosu | **Gerekli** |
| **R8** | **P1** | Tek JSONB satırı; kişi/kurum izolasyonu yok | `20261112:145`, `bulut.js:996-1002` | Oda üyesi tüm veriyi okur | Oda düzeyi RLS (uygulanmamış) | Satır/alan düzeyi izolasyon | Veri modeli ayrıştırma | **Gerekli** |
| **R9** | **P2** | Denetim izi istemcide, 400 kayıt, paylaşılan gövdede | `depo.js:3256-3272`, `bulut.js:1001` | Yazan kullanıcı logu siler/değiştirir | Yok | Append-only sunucu logu | `isg_denetim` tablosu | Gerekli (tasarım) |
| **R10** | **P2** | Yayında gerçek kişisel veri + varsayılan yönetici | `index.html:131`, `varsayilan-veri.js:59`, `yayin/README.md:57,758` | Siteyi açan herkes | Yok | Veri minimizasyonu | K4/K3 | **Gerekli** |
| **R11** | **P2** | Sağlık verisi cihazda düz metin, sunucu kontrolü yok | `depo.js:1882,3285`, `bulut.js:1019` | Cihaz erişimi | İstemci `saglikIzin` | Şifreleme / sunucu kasası | Sağlık kasası tasarımı | Gerekli (tasarım) |
| **R12** | **P2** | 2.29.0 çalışması commit edilmemiş; migration untracked | §2.1, §2.2 | Başka klon/CI eski kodu çalıştırır | Yok | Sürüm disiplini | Commit + etiket | **Gerekli** |
| **R13** | **P2** | Test kapsamı: anon/auth/çok oda/canlı RLS yok | §12 | Regresyon | Statik testler | Canlı test | Test projesi | Gerekli |
| **R14** | **P3** | `assets/` filtresiz kopya → gizli dosya sızma ihtimali | `yayin-hazirla.js:38,43-53` | `assets/` içine `.env`/anahtar konması | Yok | Denylist | K3 | Önerilir |
| **R15** | **P3** | `ALTER DEFAULT PRIVILEGES` düzeltilmedi → yeni fonksiyonlar `anon=X` alır | `20261113:36-39,148-152` | Yeni fonksiyon + anon çağrı | Mevcut 4 fonksiyon kapatılacak | Varsayılan ACL | Ayrı migration | Önerilir |

### 13.1 Kanıt sınıfı dağılımı

| Sınıf | Riskler |
| --- | --- |
| [D] doğrudan dosya kanıtı | R1, R3, R4, R5, R6, R7, R8, R9, R10, R11, R12, R14, R15 |
| [Ç] çıkarım | R2'nin **canlıda etkin** olduğu, R13'ün pratik etkisi |
| [H] hipotez | Yayın paketinin gerçekten canlıya servis edildiği (Pages kaynağı belirsiz — §18.1/E1) |
| [E] eksik | Canlı `pg_policies`, `pg_class.relrowsecurity`, `information_schema.role_table_grants`, `auth.users` sayısı |

---

## 14. S-2, S-3 ve S-5 salt okunur SQL taslakları (Alt Görev E)

> **Bu bölümdeki sorgular hazırlanmıştır, ÇALIŞTIRILMAMIŞTIR.**
> Hepsi **yalnızca `SELECT`** içerir. **DDL, DML, `GRANT`, `REVOKE`, `CREATE`, `ALTER`, `DROP` yoktur.**
> Hiçbiri Supabase'e gönderilmedi; bu raporda "ölçüldü" anlamına gelmez ([E]).

### 14.1 S-2 — `isg_veri` politikaları (anon politikasının gerçek tanımı)

**Yanıtladığı soru:** `isg_veri_anon` canlıda var mı; rolü, komutu, `USING`/`WITH CHECK` koşulu nedir?

```sql
-- S-2 (salt okunur)
select schemaname,
       tablename,
       policyname,
       permissive,
       roles,
       cmd,
       qual        as using_kosulu,
       with_check  as with_check_kosulu
  from pg_policies
 where schemaname = 'public'
   and tablename  = 'isg_veri'
 order by policyname;
```

**Beklenen (tasarım):** 20261112 uygulanmışsa `isg_veri_anon` (anon, ALL, `true`) + 3 `authenticated` politika; **anon politikası kaldırılmışsa** hiç anon satırı olmamalı.
**Karar kuralı:** `roles` içinde `anon` **varsa** R2 doğrulanmış olur (P0). Yoksa R2 kapanmış sayılır.

### 14.2 S-3 — Tablo ACL ve RLS durumu

**Yanıtladığı soru:** `isg_veri`, `isg_uyelik`, `isg_oda` üzerinde RLS açık mı; `anon`/`authenticated` hangi tablo izinlerine sahip?

```sql
-- S-3a (salt okunur): RLS açık mı?
select n.nspname as sema,
       c.relname as tablo,
       c.relrowsecurity as rls_acik,
       c.relforcerowsecurity as rls_zorunlu
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('isg_veri', 'isg_uyelik', 'isg_oda')
 order by c.relname;
```

```sql
-- S-3b (salt okunur): tablo izinleri
select table_schema,
       table_name,
       grantee,
       string_agg(privilege_type, ', ' order by privilege_type) as izinler
  from information_schema.role_table_grants
 where table_schema = 'public'
   and table_name in ('isg_veri', 'isg_uyelik', 'isg_oda')
   and grantee in ('anon', 'authenticated', 'service_role')
 group by table_schema, table_name, grantee
 order by table_name, grantee;
```

**Beklenen:** `isg_veri` için `anon` satırı **olmamalı**; `authenticated`: `SELECT, INSERT, UPDATE` (DELETE yok); `isg_oda` yalnız `service_role`.
**Not:** Bu sorgu **yetki devralmasını** (rol üyeliği) ölçmez; yalnız doğrudan grant'ı gösterir.

### 14.3 S-5 — Fonksiyon EXECUTE yetkileri

**Yanıtladığı soru:** `isg_rol_*`, `isg_uye`, `isg_uye_yazar` fonksiyonlarını `anon` çalıştırabiliyor mu?

```sql
-- S-5a (salt okunur): etkin yetki
select p.proname as fonksiyon,
       pg_get_function_identity_arguments(p.oid) as argumanlar,
       has_function_privilege('anon',          p.oid, 'EXECUTE') as anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
       has_function_privilege('service_role',  p.oid, 'EXECUTE') as service_role
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('isg_rol_normalize', 'isg_rol_kanonik',
                     'isg_rol_yazar', 'isg_rol_taniyor',
                     'isg_uye', 'isg_uye_yazar')
 order by p.proname;
```

```sql
-- S-5b (salt okunur): ham ACL (anon= girdisi kalıyor mu?)
select p.proname as fonksiyon,
       p.proacl::text as acl
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('isg_rol_normalize', 'isg_rol_kanonik',
                     'isg_rol_yazar', 'isg_rol_taniyor',
                     'isg_uye', 'isg_uye_yazar')
 order by p.proname;
```

**Beklenen (20261113 sonrası):** `anon = false` (4/4 `isg_rol_*`); `authenticated`/`service_role` = true; `proacl` içinde `anon=` **bulunmamalı**.

### 14.4 Sorgu güvenlik beyanı

| Kontrol | Sonuç |
| --- | --- |
| Yalnız `SELECT` | **Evet** |
| DDL (`CREATE/ALTER/DROP`) | **Yok** |
| DML (`INSERT/UPDATE/DELETE`) | **Yok** |
| `GRANT` / `REVOKE` | **Yok** |
| Fonksiyon çağrısı / `DO` bloğu | **Yok** |
| Veri değiştiren yan etki | **Yok** (katalog okuma) |

---

## 15. Supabase Auth geçiş seçenekleri (Alt Görev G)

> Bu bölüm **yöntem seçmez**; teknik seçenekleri ve risklerini karşılaştırır.

### 15.1 Mevcut hesap yapısı [D]

- Kullanıcılar `veri.kullanicilar[]` içinde: `id` (yerel, `u1`, `u2`…), `eposta`, `rol`, `aktif`, `isyerleri`, `kurumId`, `sifre` (düz metin), `ilkKurulum`, `sonGiris`.
- Kimlik anahtarı **yerel `id`**; `auth.users.id` (UUID) ile eşleme **yok** (`isg_uyelik.kullanici_id` UUID bekliyor → `20261111:94`).
- Varsayılan yönetici: `u1`, gerçek e-posta, `sifre:''`, `ilkKurulum:true` (`varsayilan-veri.js:57-63`).

### 15.2 Parola geçişi — seçenekler

| Seçenek | Nasıl | Artı | Eksi / risk |
| --- | --- | --- | --- |
| **A. İlk girişte parola belirleme** | Auth kullanıcıları parolasız/rastgele oluşturulur; ilk girişte "parola belirle" akışı (e-posta doğrulamalı) | Düz metin taşınmaz; en temiz | Tüm kullanıcılar bir kez akış yaşar; e-posta altyapısı gerekir; kurtarma planı şart |
| **B. Yönetici geçici parola üretir** | Panelden tek kullanımlık geçici parola; ilk girişte değiştirme zorunlu | E-posta gerekmez | Geçici parola iletimi (kanal güvenliği); destek yükü |
| **C. Düz metni Auth'a "taşıma"** | Mevcut `sifre` değerleriyle `signUp`/admin API | Kullanıcı fark etmez | **Önerilmez**: düz metin parola sunucuya taşınır, `sifre` alanı daha uzun süre yaşar; parola politikası (8 karakter) geriye dönük ihlal edilir |
| **D. Toplu sıfırlama bağlantısı** | Her kullanıcıya reset linki | Basit | E-posta teslimi + süre yönetimi; tıklamayan kullanıcı kilitlenir |

**Ortak zorunluluk:** `kullanicilar[].sifre` alanı Auth geçişi tamamlandıktan sonra **hem yerelden hem paylaşılan gövdeden silinmeli** (`20261110:112-126` yorumdaki blok). Bu işlem **geri dönüşsüzdür**; önce yedek şart.

### 15.3 Etki analizi (15 madde)

| # | Konu | Etki / risk |
| --- | --- | --- |
| 1 | Hesap yapısı | Yerel `id` → `auth.users.id` eşlemesi gerekir (`kullanici_id uuid`); eşleme tablosu olmadan üyelik kurulamaz |
| 2 | Eski parola kayıtları | Düz metin; hash yok → doğrudan "doğrulanmış" geçiş mümkün değil (§15.2) |
| 3 | Güvenli geçiş yöntemi | A veya B; C önerilmez |
| 4 | İlk girişte yenileme | Zorunlu `updateUser` akışı; istemcide yeni ekran/durum gerekir |
| 5 | UID eşleştirme | `isg_uyelik(oda, kullanici_id, eposta, rol)`; **eposta** ile eşleme yapılacaksa mükerrer adres riski (`isg_uyelik_eposta_bicim` yalnız biçim denetler) |
| 6 | Kurum/tenant koruması | `kurum_id` alanı geçişte **doldurulmamalı** (tahmin = yetki genişletme); kullanıcı bazlı onay |
| 7 | RLS değişiklikleri | `20261112` politikaları Auth'suz çalışmaz; istemci Auth'a geçmeden uygulanmamalı |
| 8 | Token yenileme | `supabase-js` veya elle `/auth/v1/token?grant_type=refresh_token`; istemciye yeni bağımlılık |
| 9 | Oturum sonlandırma | `signOut` + sunucu `refresh_tokens` iptali; bugünkü `localStorage` silme yeterli değil |
| 10 | Çoklu cihaz | Auth oturumu cihaz başına; `isg_veri` CAS (`bulut.js:1271-1276`) korunmalı |
| 11 | Yetki değişikliği | `isg_uyelik.rol/aktif` değişimi sunucuda anında etkili; istemci önbelleği (`oturum()`) yenilenmeli |
| 12 | Eski+yeni istemci birlikte | Anon politika kaldırılmadan eski istemci çalışır → **iki kuşak**; kaldırılırsa eski istemci **tamamen durur** |
| 13 | Geri dönüş planı | Policy'leri geri yaz + istemciyi eski sürüme döndür; fakat `sifre` silindiyse **kullanıcı girişi kurtarılamaz** → yedek zorunlu |
| 14 | Veri kaybı ihtimali | JSONB tek satır: yanlış `oda`/üyelik eşlemesi tüm odayı erişilemez yapabilir |
| 15 | Giriş yapamayan kullanıcı | Destek akışı: yönetici geçici parola / reset linki; "kendi kendine kurtarma" istemcide **olmamalı** |

### 15.4 Karar için gereken ölçümler [E]

1. `auth.users` mevcut mu, kaç kullanıcı var?
2. `isg_veri` kaç satır/oda?
3. Canlı `isg_veri_anon` tanımı (S-2).
4. E-posta gönderim altyapısı var mı (SMTP/Supabase Auth e-posta)?
5. Kullanıcı sayısı ve iletişim bilgisi güncelliği (geçiş akışı için).

---

## 16. Önerilen uygulama yol haritası (Alt Görev L)

> **Bu bir uygulama talimatı değil, öneridir.** Her aşama kullanıcı onayı ister; hiçbiri bu denetimde yapılmadı.

| # | Aşama ve yapılacak iş (ön koşul) | Etkilenecek dosyalar | DB etkisi | Geri alma | Kabul kriteri | Onay |
| --- | --- | --- | --- | --- | --- | --- |
| **1** | **Yayın ağacı güvenliği.** K1: fail-closed betiği commit + "hedef varsa çalışmaz" testi. K2: `yayin/` → `yayin-yedek-YYYYMMDD-HHmm`. | `tools/yayin-hazirla.js`, `test/*` (yeni test), `.gitignore` (yorum) | Yok | Yedek klasörü geri adlandır | Betik hedef varken **exit 1**; test PASS; yedek mevcut | **Evet** |
| **2** | **S-2 anon policy ölçümü.** §14.1 sorgusunu canlıda çalıştır, çıktıyı rapora ekle. | `test/` rapor | Yok (SELECT) | — | `pg_policies` çıktısı [Ö] olarak kayıtlı; anon satırı var/yok kesin | **Evet** |
| **3** | **S-3 tablo ACL/RLS ölçümü.** §14.2. | rapor | Yok | — | `relrowsecurity` + grant listesi [Ö] | **Evet** |
| **4** | **S-5 fonksiyon ACL ölçümü.** §14.3. | rapor | Yok | — | 6 fonksiyon × 3 rol matrisi [Ö] | **Evet** |
| **5** | **Auth geçiş mimarisi.** Yöntem seçimi (A/B), UID eşleme tablosu, token yenileme, `signOut`. | `bulut.js`, `giris.js`, `yetki.js`, yeni `auth.js` | `isg_uyelik` doldurulur (service_role/panel) | İstemci eski sürüme; policy geri | Test projesinde giriş/çıkış/refresh çalışıyor | **Evet** |
| **6** | **Kullanıcı/parola geçiş planı.** Yedek + `sifre` alanı temizliği + kurtarma akışı. | `depo.js`, `varsayilan-veri.js`, `20261110` (yorum bloğu) | `veri->kullanicilar` alanından `sifre` silinir (geri dönüşsüz) | Yedekten geri yükleme | `sifre` alanı yok; tüm kullanıcılar giriş yapabildi | **Evet** |
| **7** | **Tenant izolasyonunu güçlendirme.** `isg_uyelik` gerçek satırlar + `kurum_id` kullanıcı bazlı onay. | `20261111/12`, `MIGRASYON-DURUM.md` | Üyelik satırları oluşur | `aktif=false` ile erişim kapatma | Kullanıcı yalnız kendi odasını okuyor (test projesi) | **Evet** |
| **8** | **Sağlık verisi erişim ayrımı.** Şifreli kasa veya sunucu kasası + erişim logu. | `depo.js`, `yetki.js`, yeni migration | Yeni tablo (öneri) | Kasa yedeği | Sağlık verisi yetkisiz okunamıyor; erişim kaydı tutuluyor | **Evet** |
| **9** | **Audit log güvenliği.** Append-only `isg_denetim` + `UPDATE/DELETE` revoke. | Yeni migration, `depo.js`, `yetki.js` | Yeni tablo | Tabloyu bırakma (veri kaybı yok) | Log istemciden silinemiyor; RLS reddi kayıtlı | **Evet** |
| **10** | **Test ortamı doğrulaması.** Test projesinde migration sırası `09→11→12→13`, geri alma tatbikatı. | `test/PG-ORTAM-ONKONTROL.sql`, `GERCEK-PG-TEST-PLANI.md` | Test DB | Test projesini silme | Tüm adımlar PASS; geri alma çalışıyor | **Evet** |
| **11** | **İki cihaz senkron testi.** CAS/409, damga yoklaması, eşzamanlı yazma. | `test/senkrontest.js` | Test DB | — | Kayıp güncelleme yok; 401/403 ayrı mesaj | **Evet** |
| **12** | **Kullanıcı kabulü (UAT).** Gerçek kullanıcı grubuyla giriş/rol/onay/sağlık akışları. | — | — | — | Yazılı kabul | **Evet** |
| **13** | **Canlı için ayrı karar.** Anon kesimi (B′-B) + yayın + izleme. | `20261110` (yeni kesim betiği), `yayin/` | Anon policy drop | Policy geri yazma | Anon anahtarla yazma **403/boş**; uygulama çalışıyor | **Evet** |

### 16.1 Aşamalar arası bağımlılık

```
1 ─┐
2 ─┼─► 5 ─► 6 ─┐
3 ─┤          ├─► 7 ─► 13
4 ─┘          │
        10 ─► 11 ─► 12 ─┘
8, 9 ─────────┘ (7'den sonra)
```

**Kritik sıra:** 2-4 (ölçüm) → 5 (Auth) → 7 (üyelik) → 13 (anon kesimi). **13, 5 ve 7 tamamlanmadan çalıştırılırsa uygulama erişilemez olur.**

---

## 17. Kullanıcıdan beklenen kararlar

| # | Karar | Seçenekler | Bu raporun önerisi |
| --- | --- | --- | --- |
| D1 | Yayın betiği düzeltmesi commit edilsin mi? | Evet / Hayır | **Evet** (K1) |
| D2 | `yayin/` yedeklenip yeniden üretilsin mi? | Evet (yedek adı) / Hayır | **Evet** (K2) |
| D3 | Yayın paketinden kişisel veri temizlensin mi? | README'yi çıkar / veriyi temizle / olduğu gibi | **Temizle** (K4) |
| D4 | Sayfa kaynağı `main`(root) mı, `yayin/` mi? | main / yayin / emin değilim | **Önce ölç** (S-2/E1) |
| D5 | Anon politika ölçümü için S-2/S-3/S-5 çalıştırılsın mı? | Evet / Hayır | **Evet** |
| D6 | Auth geçiş yöntemi | A / B / D / henüz değil | **A veya B**; C önerilmez |
| D7 | Sağlık verisi sunucuya taşınsın mı? | Evet / Hayır (cihazda kalsın) | Karar sizin; taşınırsa ayrı RLS şart |
| D8 | `isg_denetim` sunucu tablosu bu fazda mı? | Evet / Sonra | **Sonra** (Auth sonrası) |

---

## 18. Tamamlanan ve tamamlanamayan görevler

| Alt görev | Durum | Not |
| --- | --- | --- |
| Başlangıç durumu (§4) | **Tamam** | Git, envanter, raporlar kaydedildi |
| A — Yayın betiği | **Tamam** | 12 soru yanıtlandı; karar: KOŞULLU GÜVENLİ |
| B — Supabase Auth | **Tamam** | Auth yok; 9 soru yanıtlandı |
| C — Parola/oturum | **Tamam** | 10 risk değerlendirildi |
| D — RLS/tenant | **Tamam (statik)** | Canlı ölçüm yok → [E] |
| E — S-2/S-3/S-5 SQL | **Tamam (metin)** | Çalıştırılmadı (yasak) |
| F — Rol/yetki | **Tamam** | 6 soru yanıtlandı |
| G — Auth etki analizi | **Tamam** | 15 madde + 4 seçenek |
| H — KVKK | **Tamam (teknik)** | Hukuki hüküm verilmedi |
| I — Audit log | **Tamam** | 7 soru yanıtlandı |
| J — Test kapsamı | **Tamam (statik)** | Testler çalıştırılmadı |
| K — Risk matrisi | **Tamam** | R1–R15 |
| L — Yol haritası | **Tamam** | 13 aşama |

**Tamamlanamayanlar:**

- Canlı Supabase durumu (policy/ACL/RLS) — **kullanıcı SQL çıktısı gerekli**.
- Migration'ların uygulanıp uygulanmadığı — dosya başlıkları "uygulanmadı" diyor, doğrulanamadı.
- GitHub Pages kaynağının `yayin/` olup olmadığı — **kanıt yok** (§18.1/E1).
- Testlerin fiilî sonucu — çalıştırma yasağı.
- H.8 rapor dosyaları — bulunamadı.

### 18.1 Kanıt boşlukları (E1–E5)

| No | Eksik kanıt | Neden önemli | Nasıl kapanır |
| --- | --- | --- | --- |
| **E1** | `yayin/` klasörünün **canlıda servis edildiği** kanıtlanmadı | Tüm P0 yayın bulguları bu varsayıma dayanır | GitHub Pages → Settings → Source ekran görüntüsü **veya** canlı URL'de `assets/js/giris.js` içinde `korunmasiz` araması |
| **E2** | Canlı `pg_policies` / `pg_class` / grant çıktısı | R2'nin gerçekten açık olduğu | §14 S-2/S-3/S-5 çıktısı |
| **E3** | Migration'ların uygulanma durumu | Hangi korumanın etkin olduğu | `supabase_migrations.schema_migrations` (SELECT) veya nesne varlık kontrolü |
| **E4** | `auth.users` / `auth.refresh_tokens` sayısı | Auth geçişinin başlangıç noktası | SELECT sayım |
| **E5** | Testlerin fiilî sonucu | "Test var" ≠ "test geçiyor" | `npm test` (ayrı onaylı görev) |

> Not: E1 doğrulanmadan yayınla ilgili P0 bulgular "**yüksek ihtimal**" olarak okunmalıdır; E2 doğrulanmadan RLS bulguları "**tasarım düzeyinde**"dir.

---

## 19. Değişiklik kontrolü

| Kontrol | Başlangıç | Bitiş | Sonuç |
| --- | --- | --- | --- |
| Dal | `calisma/b3-guvenlik` | `calisma/b3-guvenlik` | Değişmedi |
| HEAD | `5ec6fd0` | `5ec6fd0` | Değişmedi |
| Staged | Boş | Boş | Değişmedi |
| Unstaged | 12 dosya | 12 dosya | Değişmedi |
| Untracked | 7 | **8** (+ bu rapor) | **Yalnız beklenen dosya** |
| Kaynak kod (`assets/js`, `index.html`) | — | — | **Değişmedi** |
| Yayın (`yayin/`) | 28 dosya | 28 dosya | **Değişmedi** |
| Migration'lar | 6 dosya | 6 dosya | **Değişmedi** |
| SQL çalıştırma | — | — | **Yok** |
| Supabase bağlantısı | — | — | **Yok** |
| Git yazma (commit/push/checkout) | — | — | **Yok** |
| Test çalıştırma | — | — | **Yok** |
| `node tools/yayin-hazirla.js` | — | — | **Çalıştırılmadı** |
| `node tools/varlik-surum.js` | — | — | **Çalıştırılmadı** |

**Gizli bilgi kontrolü:** Raporda JWT/anon anahtar değeri, parola, token, gerçek e-posta/ad-soyad veya oda kodu **yazılmadı**; yalnız dosya:satır referansı verildi.

---

## 20. Sonuç ve bir sonraki görev

### 20.1 Hüküm

| Alan | Hüküm |
| --- | --- |
| Yayın senkronizasyon betiği (çalışma ağacı) | **KOŞULLU GÜVENLİ** (K1–K5) |
| Yayın senkronizasyon betiği (HEAD) | **GÜVENLİ DEĞİL** (yıkıcı `rmSync`) |
| Supabase Auth mimarisi | **GÜVENLİ DEĞİL** (Auth yok, anon yetki) |
| Parola/oturum güvenliği | **GÜVENLİ DEĞİL** (düz metin, imzasız oturum) |
| RLS / tenant izolasyonu | **KANIT YETERSİZ** (canlı ölçüm yok) + tasarım düzeyinde P1 boşluk (tek JSONB, anon açık) |
| Migration tasarımı | **KOŞULLU GÜVENLİ** (sıra doğru; anon kesimi eksik) |
| Audit log | **GÜVENLİ DEĞİL** (istemci, değiştirilebilir) |
| KVKK teknik konum | **YÜKSEK RİSK** (yayında kişisel veri, düz metin sağlık, varsayılan hesap) |

### 20.2 İlk üç eylem (bu sırayla)

1. **Ölç:** S-2/S-3/S-5 sorgularını canlıda çalıştır, çıktıyı bu rapora [Ö] olarak ekle (D5).
2. **Kilitle:** K1 (fail-closed betiği commit + test) ve K2 (`yayin/` yedeği) — yayın paketini bozmadan.
3. **Temizle:** K3/K4 — yayın paketinden kişisel veri ve eski parola davranışı.

### 20.3 Bir sonraki görev önerisi

**H9-AUTH-P0-01 (ayrı onaylı, uygulama görevi):**

- K1 + K2 + K3 + K4 uygula, `npm test` ve `npm run yayin:dogrula` ile doğrula.
- S-2/S-3/S-5 çıktısını `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md` içine işle.
- Auth geçiş tasarımını (yöntem A/B) ayrı bir plan dosyasında somutlaştır.

**Bu rapordan sonra yapılmaması gerekenler:** anon politika drop, `20261112` uygulama, `yayin-hazirla` çalıştırma, `sifre` alanı temizliği — hepsi **ayrı onay** ve **yedek** gerektirir.

---

**Rapor sonu.**

