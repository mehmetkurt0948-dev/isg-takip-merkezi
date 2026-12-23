# R22 — GÜVENLİK DENETİM RAPORU (Supabase)

**Tarih:** 25.11.2026
**Kapsam:** İSG Takip Merkezi — kimlik doğrulama, yetkilendirme, RLS, çok kiracılı izolasyon, API/anahtar güvenliği, veritabanı güvenliği.
**Mod:** Salt okunur denetim. **Hiçbir dosya, veritabanı nesnesi, politika veya kullanıcı kaydı değiştirilmedi.**
**Çıktı:** Yalnız bu rapor dosyası oluşturuldu.

---

## 0. YÖNETİCİ ÖZETİ VE DURMA KARARI

### 0.1 Ortam doğrulaması BAŞARISIZ — denetim koşullu yürütüldü

Görev talimatı §2/9 ve §3 son paragrafı gereği: *"TEST ortamının gerçekten TEST ortamı olduğu doğrulanamıyorsa işlemleri durdur."*

**Bu koşul oluştu.** Gerekçe:

| # | Bulgu | Kanıt |
|---|---|---|
| O-1 | Depoda **tek** bir Supabase proje kimliği yapılandırılmış ve bu kimlik **yayındaki sitenin** kimliğidir (canlı). | `assets/js/bulut-kimlik.js:32-40` (siteye gömülü tek yapılandırma), `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md:1258` ("canlı proje … bu görevde bağlantı kurulmadı") |
| O-2 | **TEST projesine ait hiçbir kimlik bilgisi yok**: ne `.env`, ne ortam değişkeni, ne bağlantı dizesi. | `Get-ChildItem Env:` → `SUPABASE*`/`PG*`/`DATABASE*` **0 adet**; proje kökünde `.env*` **0 dosya** |
| O-3 | İkinci bir proje ref'i yalnız **belge metninde** geçiyor (test projesi olduğu kullanıcı beyanına dayanıyor; ölçüm çıktısının kendisi proje kimliğini kanıtlamıyor). | `test/PG-ORTAM-ONKONTROL.sql:6,11`, `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md:1257` |
| O-4 | Elimdeki tek kimlik bilgisiyle yapılacak **her** canlı sorgu, tanımı gereği **PRODUCTION** üzerinde olurdu. | O-1 ile aynı; `bulut-kimlik.js:29-31` ("isg-takip" projesi, canlı) |

**Sonuç:** Canlı (ağ üzerinden) hiçbir test **yapılmadı**; yapılamaz. Buna karşılık denetimin **statik katmanı** (kaynak kod, migration SQL, mevcut ölçüm arşivi) tam olarak yürütüldü ve bulgular kanıtlarıyla aşağıda listelendi. Canlı doğrulama gerektiren maddeler **`ENGEL`** olarak işaretlendi — "PASS" sayılmadı.

### 0.2 Öne çıkan hüküm

Sistem bugün **sunucu tarafında kiracı (kurum) izolasyonu bulunmayan**, istemci-güvenli olmayan bir mimaride çalışıyor: tüm kurum/işyeri/personel/sağlık verisi **tek bir JSONB satırında**, **herkese açık `anon` anahtarıyla** okunabilir ve — canlı politikaya göre — **yazılabilir** durumda. R4 Auth/RLS modeli **repoda hazır ama uygulanmamış**. Kimlik doğrulama tamamen tarayıcıda ve **düz metin parola karşılaştırmasıyla** yapılıyor.

**En yüksek öncelikli 2 madde (CRITICAL):**
1. **B-01** — `anon` rolünün `isg_veri` üzerinde tam okuma/yazma yetkisi (çok kiracılı izolasyonun fiilen yokluğu).
2. **B-02** — Kimlik doğrulama/yetkilendirmenin tamamen istemci tarafında olması ve parolaların düz metin tutulması → **yetki yükseltme** ve **hesap devralma**.

---

## 1. DENETLENEN ORTAM

| Alan | Değer |
|---|---|
| Ortam | **Supabase TEST — DOĞRULANAMADI** (kimlik bilgisi yok) |
| Canlıya temas | **0 istek, 0 bağlantı, 0 sorgu** |
| Denetim yüzeyi | Depo kaynak kodu + `supabase/migrations/*.sql` + `test/` statik testler + 18.11.2026 tarihli ölçüm arşivi |
| Depo durumu | Dal `calisma/b3-guvenlik`, HEAD `5ec6fd0` (denetim öncesi ve sonrası **aynı**) |
| Değiştirilen dosya | **0** (yalnız bu rapor eklendi) |
| Çalıştırılan test | `npm test` → **exit 0** (ağ erişimi yok; tümü statik/jsdom) |

---

## 2. ORTAM DOĞRULAMA YÖNTEMİ

1. **Kimlik bilgisi envanteri (sır okunmadan):** proje ağacında `.env*`, `*.local`, `*.secret` dosyaları arandı → **0**; süreç ortam değişkenlerinde `SUPABASE|PG|DATABASE|POSTGRES` adları arandı → **0**.
2. **Yapılandırma noktaları:** `createClient|supabase.co|SUPABASE_URL` desenleri tüm `.js/.md/.json/.sql/.yml/.html` dosyalarında tarandı. Supabase'e **ağ erişimi yapan tek modül** `assets/js/bulut.js`; adres/anahtar `assets/js/bulut-kimlik.js` içindeki **gömülü** değerlerden geliyor (`bulut.js:26,602-628`).
3. **Proje kimliği sayımı:** `https://<ref>.supabase.co` deseni tüm depoda **1 benzersiz ref** döndürdü; bu ref `bulut-kimlik.js`'teki **canlı** yapılandırmadır.
4. **TEST/PROD ayrımı:** Kodda **ortam seçici yok** (bayrak, `import.meta.env`, yapılandırma profili, ayrı `kimlik` dosyası **yok**). `bulut-kimlik.js` tek dosya, tek değer kümesi.
5. **JWT rol iddiası (yalnız `role` alanı okundu, imza/anahtar yazdırılmadı):** `role = anon`, `exp` = 2036 → istemcideki anahtar **public anon**'dur, `service_role` değildir.
6. **Arşiv kanıtı:** `test/pg-sonuc-20261118-1235.csv` (SHA-256'sı D-2 raporunda kayıtlı) salt okunur incelendi. Bu dosya **`current_database = postgres`** gibi jenerik değerler taşır ve **kendi başına proje kimliğini kanıtlamaz** (`CSV` satır `99_YORUM_KURULUM… kural 4`).
7. **Karar:** (1)-(4) birlikte → **"bu makineden TEST ortamına erişim mümkün değil"**; (5) → erişilebilen tek kimlik **canlı**. Talimat gereği canlıya **temas edilmedi**.

> **Doğrulama için gereken (kullanıcı işlemi):** TEST projesinin `URL` + `anon` anahtarı **sohbete yazılmadan**, yerel bir dosyaya (ör. `test/.env.test`, `.gitignore`'a eklenmiş) veya makine ortam değişkenine konmalı. Ondan sonra §6'daki `ENGEL` maddeleri tek tek çalıştırılabilir.

---

## 3. İNCELENEN TABLOLAR

| Tablo | Kaynak (DDL) | Canlıda var mı? | Denetim notu |
|---|---|---|---|
| `public.isg_veri` | DDL **repoda yok**; resmî kurulum kaynağı `KURULUM-BULUT.md` §2 (elle) | **Doğrulanamadı** | Şema: `oda` (PK), `veri` (jsonb), `guncelleme` (timestamptz). **Tüm iş verisi (kurumlar, işyerleri, personel, sağlık, denetim) tek satırda.** İzolasyon birimi = "oda" dizesi. |
| `public.isg_oda` | `20261111_b3_p2_sema_onarim.sql:76-81` | **Uygulanmadı** (dosya başlığı: "UYGULANMADI") | Oda → kurum sicili. RLS açık + politika yok = istemciye kapalı (tasarım doğru). |
| `public.isg_uyelik` | `20261111:92-107` / `20261108` (eski) | **Uygulanmadı** | Oda + `kullanici_id` + `rol` + `kurum_id` + `aktif`. Yazma politikası **yok** → kullanıcı kendi rolünü yükseltemez (tasarım doğru). |
| `auth.users` | Supabase varsayılanı | Var (her projede) | Uygulama bu tabloyu **hiç kullanmıyor** (R4 Auth geçişi yapılmadı). |
| `public.isg_oda_sahip`, `public.isg_oda_uyelik` | `20261110_b3_anon_kapatma.sql` (ARŞİV) | Bilinmiyor | Uygulanmaması kararlaştırılmış; uygulanmışsa istemci erişimi `20261112:201-212` ile kapatılıyor. |
| Yerel: `localStorage` (`isgtakip.veri`, `isgtakip.saglik.kasa`, `isgtakip.oturum`) | `depo.js:1871-1957`, `yetki.js:9,157-169` | — | **Tarayıcıdaki asıl veri kümesi.** Sunucu doğrulaması yok; istemci her alanı yazabilir. |

**İlişkiler / bütünlük:** `isg_uyelik.kullanici_id → auth.users(id) ON DELETE CASCADE` (FK), `PRIMARY KEY (oda, kullanici_id)`, `CHECK rol IN (kanonik 5)`, `CHECK eposta` biçimi (`20261111:102-107`). `isg_veri` ile `isg_uyelik` arasında **FK yok** — bağ `isg_veri.oda` = `isg_uyelik.oda` **dize eşitliğine** dayanıyor (normalizasyon yok).

---

## 4. İNCELENEN RLS POLİTİKALARI

### 4.1 Repodaki hedef model (`20261112_b3_p3_rls_tek_model.sql`)

| Politika | Tablo | Komut | Rol | İfade | Değerlendirme |
|---|---|---|---|---|---|
| `isg_veri_uye_oku` | `isg_veri` | SELECT | authenticated | `isg_uye(oda)` | Doğru: kimlik yalnız `auth.uid()`, `aktif is true`, kurum eşleşmesi |
| `isg_veri_uye_ekle` | `isg_veri` | INSERT | authenticated | `WITH CHECK isg_uye_yazar(oda)` | Doğru: satırın **kendi** `oda` değeri denetleniyor |
| `isg_veri_uye_guncelle` | `isg_veri` | UPDATE | authenticated | `USING` + `WITH CHECK` `isg_uye_yazar(oda)` | Doğru: oda takası (satırı başka odaya taşıma) engelli |
| *(yok)* | `isg_veri` | DELETE | — | — | **Bilinçli varsayılan RED** + `REVOKE DELETE, TRUNCATE` (`:190`) |
| `isg_uyelik_kendi` | `isg_uyelik` | SELECT | authenticated | `kullanici_id = auth.uid()` | Doğru; yazma politikası yok |
| *(yok)* | `isg_oda` | — | — | — | RLS açık + politika yok = erişim yok |
| `isg_veri_anon` | `isg_veri` | **ALL** | **anon** | `using(true) with check(true)` | **DOKUNULMUYOR — bilinçli açık** (`:27,43-45,239-244`) |

Statik doğrulama: `test/sema_rls_test.js` (**71** iddia — 25.11.2026 düzeltmesi, bkz. §14 ERRATA **D-2**) — `for all` yok (F3), DELETE politikası yok (F4), DELETE izni geri alınmış (F5), `isg_veri_anon` düşürülmemiş (F10), anon tablo izinlerine dokunulmamış (F11), rol karşılaştırması ham metin değil (E8). `npm test` → **exit 0**.

### 4.2 Canlı durum (ölçülmedi)

| Soru | Cevap |
|---|---|
| `isg_veri` üzerinde `relrowsecurity` açık mı? | **ENGEL — bilinmiyor** |
| `isg_veri_anon` politikası gerçekten `using(true) with check(true)` mi? | **ENGEL** — iddia `bulut-kimlik.js:16-22` ve `20261112:27` yorumlarında; canlı ölçüm yok |
| `authenticated` rolüne tablo GRANT'ı verilmiş mi? | **ENGEL** |
| `isg_uyelik` / `isg_oda` tabloları var mı? | **ENGEL** — migration başlıkları "UYGULANMADI" diyor |

> **Tasarım açığı:** Hedef modelde bile **anon açığı kapatılmadığı sürece** RLS'in `authenticated` tarafı anlamsızdır: permissive politikalar OR ile birleştiği için `isg_veri_anon` tek başına tüm satırları açar (`20261112:239-244`).

---

## 5. İNCELENEN FONKSİYONLAR

| Fonksiyon | Kaynak | SECURITY DEFINER | `search_path` | EXECUTE | Değerlendirme |
|---|---|---|---|---|---|
| `public.isg_uye(text)` | `20261112:65-84` | **evet** | `''` (şema nitelikli adlar) | `authenticated`, `service_role`; `public`/`anon`'dan **REVOKE** (`:116-121`) | Doğru: parametre olarak kimlik/rol **almıyor**, yalnız `auth.uid()`; boolean döner (veri sızdırmaz); pasif üye ve kurum uyuşmazlığı → `false` (fail-closed) |
| `public.isg_uye_yazar(text)` | `20261112:95-111` | **evet** | `''` | aynı | Doğru: `isg_rol_yazar(isg_rol_kanonik(m.rol))` + `isg_uye()` tek karar noktası |
| `isg_rol_normalize / kanonik / yazar / taniyor(text)` | `20261109` | **hayır** | — | `authenticated`, `service_role`; **`anon` doğrudan yetkisi kaldırılıyor** (`20261113`) | Kanonik olmayan rol → `goruntuleyici` (fail-closed) |
| `auth.uid()` | Supabase | — | — | — | Uygulama kodunda **hiç çağrılmıyor**; istemci `supabase-js`/`rpc` kullanmıyor (`MIGRASYON-DURUM.md:73-74`) |

**Ölçüm arşivi (18.11.2026, kapsamı sınırlı):** `07_ETKIN_EXECUTE` → dört fonksiyonda `anon = false` **4/4**; `05_ACL_HAM` → doğrudan `anon` girdisi yok; `09_UYELIK_ANON` → üyelik grafiği boş. **Ancak** `08_PG_DEFAULT_ACL` → `anon_dogrudan_execute = true` (hem `postgres` hem `supabase_admin` tanımlayıcısı) → **yeni oluşturulacak her fonksiyon `anon` EXECUTE ile doğar** (B-07).

**Canlı doğrulama:** `ENGEL` — arşiv bugünkü durumu ve proje kimliğini kanıtlamaz (`D-2…:1245-1249,1257`).


---

## 6. GERÇEKLEŞTİRİLEN GÜVENLİK TESTLERİ

**Sütun açıklaması:** *Sonuç* = `PASS` (kanıtla doğrulandı, beklenen davranış) / `FAIL` (kanıtla doğrulandı, beklenen davranış **değil**) / `ENGEL` (canlı doğrulama gerekli, ortam yok — **PASS sayılmaz**).

### A. Ortam ve sır yönetimi

| No | Hedef | Rol | Beklenen | Gerçekleşen | Sonuç | Risk |
|---|---|---|---|---|---|---|
| T-01 | TEST/PROD ayrımı | — | Ayrı proje + ayrı kimlik bilgisi | Tek gömülü kimlik (canlı), ortam seçici yok | **FAIL** | HIGH |
| T-02 | TEST kimlik bilgisi varlığı | — | Env/dosya ile erişilebilir | `.env` 0, ortam değişkeni 0 | **FAIL** | HIGH |
| T-03 | `service_role` sızıntısı (istemci) | — | Bulunmamalı | `assets/js/*.js` + `index.html`: yalnız **1 yorum satırı** (`bulut-kimlik.js:23`), gerçek anahtar yok | **PASS** | — |
| T-04 | Gömülü anahtarın rolü | anon | `anon` olmalı | JWT `role = anon` | **PASS** | INFO |
| T-05 | Anahtarın repoda/yayında bulunması | anon | Supabase tasarımı gereği **publik** | `bulut-kimlik.js` ve yayın paketinde açık | **PASS (tasarım)** | INFO |
| T-06 | Canlıya temas | — | 0 | 0 istek / 0 bağlantı | **PASS** | — |

### B. Kimlik doğrulama (Authentication)

| No | Hedef | Rol | Beklenen | Gerçekleşen | Sonuç | Risk |
|---|---|---|---|---|---|---|
| T-07 | Parola saklama | tüm | Tek yönlü özet (bcrypt/argon2) | **Düz metin** alan (`depo.js:3062-3070`, `uygulama.js:3512`); karşılaştırma `!==` (`giris.js:56`) | **FAIL** | **CRITICAL** |
| T-08 | Kimlik doğrulama yeri | — | Sunucu (Supabase Auth) | Tamamen istemci; sunucu doğrulaması yok | **FAIL** | **CRITICAL** |
| T-09 | Oturum saklama | — | Sunucu oturumu / süreli token | `localStorage['isgtakip.oturum'] = {kullaniciId, giris}` (`yetki.js:198-207`) | **FAIL** | HIGH |
| T-10 | Oturum sonlandırma | — | Sunucuda geçersiz kılma | Yalnız yerel kayıt silinir (`yetki.js:209-220`); token iptali yok | **FAIL** | HIGH |
| T-11 | Oturum yaşlanması / yenileme | — | TTL + refresh | Süre sınırı **yok** | **FAIL** | MEDIUM |
| T-12 | Parola sıfırlama | — | Sunucu tarafı kod/e-posta | Özellik **kapalı** (fail-closed), kod üretilmiyor (`giris.js:156-174`) | **PASS** | — |
| T-13 | Kullanıcı numaralandırma | — | Genel hata metni | Tek metin: "E-posta veya şifre hatalı." (`giris.js:34-36`); hesap listesi gösterilmiyor | **PASS** | — |
| T-14 | Deneme sınırı / brute force | — | Kilit + gecikme | **Yok** (istemci döngüsü sınırsız) | **FAIL** | MEDIUM |
| T-15 | İlk kurulum devralma | — | Yalnız yerel kurulumda | Bulut yapılandırılmışsa reddediliyor (`giris.js:44-53,135-138`) | **PASS** | — |
| T-16 | Parola politikası tutarlılığı | — | Tek kural | `SIFRE_MIN_UZUNLUK = 8` (`varsayilan-veri.js:38`) **ama** yönetici formu `length < 4` (`uygulama.js:3457,3461`) ve `index.html:398` "En az 4 karakter" | **FAIL** | MEDIUM |

### C. Yetkilendirme (Authorization)

| No | Hedef | Rol | Beklenen | Gerçekleşen | Sonuç | Risk |
|---|---|---|---|---|---|---|
| T-17 | Rol kararının güvenilirliği | tüm | Sunucu kararı | Rol, **istemcinin okuduğu JSONB**'den türetiliyor (`yetki.js:175-196`); kullanıcı kendi kaydını değiştirebilir | **FAIL** | **CRITICAL** |
| T-18 | Sistem yöneticisi yetkileri | sistemYoneticisi | Sistem geneli | `tumIsyerleri: true`, `yonetir/onaylar` (`yetki.js:27-31`); **yalnız istemci** | **FAIL** (sunucu yok) | HIGH |
| T-19 | OSGB müdürü kurum sınırı | osgbMuduru | Yalnız kendi kurumu | `kurumKapsami: true`, `tumunuGorur → false` (`yetki.js:241-248`); istemcide doğru, sunucuda **karşılığı yok** | **FAIL** (sunucu yok) | HIGH |
| T-20 | Uzman (yetkili) kapsamı | yetkili | Yalnız atanmış işyerleri | `isyerleri` listesi + `tumIsyerleri` bayrağı (`yetki.js:250+`); istemci filtresi atlanabilir | **FAIL** (sunucu yok) | HIGH |
| T-21 | Görüntüleyici salt okunur | goruntuleyici | Yazamaz | `saltOkunur: true` + mutatör sarmalayıcı (`yetki.js:1802-1830`) | **PASS (istemci)** | INFO |
| T-22 | Kendi rolünü yükseltme | yetkili/goruntuleyici | Reddedilmeli | `isg_uyelik` yazma politikası yok (hedef) **ama** `isg_veri` blob'u yazılabildiği için dolaylı mümkün | **FAIL** | **CRITICAL** |
| T-23 | Arayüz kontrolünün sunucuda tekrarı | tüm | Sunucu da uygular | Sunucuda **alan düzeyi** kontrol yok; yalnız satır (oda) düzeyi planlanmış | **FAIL** | **CRITICAL** |


### D. RLS / çok kiracılı izolasyon

| No | Hedef | Rol | Beklenen | Gerçekleşen | Sonuç | Risk |
|---|---|---|---|---|---|---|
| T-24 | Bir OSGB başka OSGB'nin kaydını okuyabilir mi? | anon | Hayır | Tek `isg_veri` satırı + `anon` `for all using(true)` iddiası → **evet** | **FAIL** (statik) / **ENGEL** (canlı) | **CRITICAL** |
| T-25 | Yetkisiz işyeri kaydını görebilir mi? | authenticated | Hayır | Satır düzeyinde işyeri ayrımı **yok** (tüm veri tek JSONB) | **FAIL** | **CRITICAL** |
| T-26 | Bir uzman başka uzmanın kaydını değiştirebilir mi? | anon | Hayır | Tüm blob `PATCH` edilebilir (`bulut.js:1273-1278`) | **FAIL** | **CRITICAL** |
| T-27 | OSGB müdürü yalnız kendi kurumunu görür mü? | authenticated | Evet | Hedef `isg_uye()` doğru; **uygulanmadı** | **ENGEL** | HIGH |
| T-28 | Kullanıcı kendi rolünü/kurumunu değiştirebilir mi? | authenticated | Hayır | `isg_uyelik`'te yazma politikası yok (**PASS**), fakat rol bilgisi `isg_veri` içinde → değiştirilebilir | **FAIL** | **CRITICAL** |
| T-29 | İşyeri yöneticisi başka işyerlerine erişir mi? | yetkili/yonetici | Hayır | İstemci filtresi var, sunucu yok | **FAIL** | HIGH |
| T-30 | Tenant ID (oda) manipülasyonu | anon | Reddedilmeli | `?oda=eq.<herhangi>` ile her oda okunur/yazılır (`bulut.js:1273`) | **FAIL** | **CRITICAL** |
| T-31 | `isg_veri` DELETE | authenticated | Reddedilmeli | Politika yok + `REVOKE DELETE` (hedef) | **PASS (statik)** / **ENGEL** | MEDIUM |
| T-32 | Oda takası (satırı başka odaya taşıma) | authenticated | Reddedilmeli | `USING` + `WITH CHECK` aynı ifade (`20261112:166-170`) | **PASS (statik)** | — |
| T-33 | `isg_uyelik` yazma | authenticated | Reddedilmeli | Yazma politikası yok + `REVOKE INSERT/UPDATE/DELETE` (`20261111:222-226`) | **PASS (statik)** | — |
| T-34 | `isg_oda` istemci erişimi | authenticated | Kapalı | RLS açık, politika yok, `REVOKE ALL` (`20261111:230-231`) | **PASS (statik)** | — |
| T-35 | RLS'in canlıda etkinliği | — | Etkin | **ENGEL** — migration başlıkları "UYGULANMADI" | **ENGEL** | **CRITICAL** |

### E. API / gizli anahtar / veri sızıntısı

| No | Hedef | Rol | Beklenen | Gerçekleşen | Sonuç | Risk |
|---|---|---|---|---|---|---|
| T-36 | Service role anahtarı | — | İstemcide yok | Yok (T-03) | **PASS** | — |
| T-37 | Hassas verinin gereksiz gönderimi | anon | Yalnız gerekli alan | **Tüm veri kümesi tek satırda** `GET /rest/v1/isg_veri` ile iner | **FAIL** | **CRITICAL** |
| T-38 | Parolanın buluta gönderimi | anon | Gönderilmemeli | `sifreAktarimi: false` → gövdeden `sifre` **siliniyor** (`bulut.js:1004-1025`, `depo.js:3111-3136`) | **PASS** | — |
| T-39 | Hata mesajında sızıntı | — | Sabit metin | Sunucu `message/details/hint` alanları **okunmuyor** (`bulut.js:636-651`); H.8-C testleri PASS | **PASS** | — |
| T-40 | Sağlık verisinin gizliliği | — | Şifreli | **Sabit anahtarlı XOR** (`saglik-takip.js:37-45`); anahtar istemcide açık → gizlilik yok | **FAIL** | **CRITICAL** |
| T-41 | Denetim kaydı bütünlüğü | — | Değiştirilemez | `denetimEkle` (`depo.js:3256`) aynı blob'a yazıyor; silinebilir/değiştirilebilir | **FAIL** | HIGH |

### F. Veritabanı güvenliği

| No | Hedef | Rol | Beklenen | Gerçekleşen | Sonuç | Risk |
|---|---|---|---|---|---|---|
| T-42 | `SECURITY DEFINER` fonksiyonları | authenticated | Sabit `search_path`, dar EXECUTE | `search_path = ''` + `REVOKE` (`20261112:65-121`) | **PASS (statik)** | — |
| T-43 | `isg_rol_*` üzerinde `anon` EXECUTE | anon | `false` | 18.11.2026: **4/4 false**; bugün **ENGEL** | **PASS (arşiv)** / **ENGEL** | MEDIUM |
| T-44 | Varsayılan yetkiler | — | Yeni fonksiyon `anon`'a kapalı | `pg_default_acl`: `anon=X` (hem `postgres` hem `supabase_admin`) | **FAIL** | MEDIUM |
| T-45 | Açık bırakılmış tablo | anon | Yok | `isg_veri` (anon ALL) — bilinçli, kapatılmadı | **FAIL** | **CRITICAL** |
| T-46 | `isg_veri` DDL'inin repoda olmaması | — | Şema sürümlenmeli | DDL yalnız `KURULUM-BULUT.md` §2'de (elle); migration'larda yok | **FAIL** | MEDIUM |
| T-47 | Migration uygulama kanıtı | — | Uygulandı + kanıt | Dosya başlıkları "UYGULANMADI (HAZIRLIK)"; statik test bunu **zorunlu** tutuyor | **FAIL** | **CRITICAL** |

---

## 7. PASS / FAIL ÖZETİ

| Sonuç | Adet | Testler |
|---|---|---|
| **PASS** | 17 | T-03, T-04, T-05, T-06, T-12, T-13, T-15, T-21, T-31 (statik), T-32, T-33, T-34, T-36, T-38, T-39, T-42, T-43 (arşiv) |
| **FAIL** | 28 | T-01, T-02, T-07, T-08, T-09, T-10, T-11, T-14, T-16, T-17, T-18, T-19, T-20, T-22, T-23, T-24, T-25, T-26, T-28, T-29, T-30, T-37, T-40, T-41, T-44, T-45, T-46, T-47 |
| **ENGEL** (tamamen canlı) | 2 | T-27, T-35 |
| **KISMİ ENGEL** (statik yarısı ölçüldü) | 3 | T-24, T-31, T-43 |

**Toplam:** 47 test (17 PASS · 28 FAIL · 2 tam ENGEL · 3 kısmi). PASS'lerin bir kısmı "tasarım gereği" (T-04, T-05) veya "arşiv" (T-43) niteliğindedir; **hiçbiri canlı RLS davranışını kanıtlamaz.**

> **25.11.2026 düzeltmesi — bu satır geçersizdir.** Yetkili dağılım **15 PASS · 28 FAIL · 2 ENGEL · 2 ASKIDA = 47**'dir; "3 kısmi" **dördüncü kategori değil**, T-24/T-31/T-43 üzerine binen etikettir. Tam gerekçe: §14 ERRATA **D-5** ve **D-6** (kaynak: R22-A §7). Yukarıdaki tablo tarihsel kayıt olarak korunmuştur.

> **Önemli:** `ENGEL` maddeleri **PASS değildir**. TEST ortamına erişim sağlandığında EK-A'daki sorgularla kapatılmalıdır.

---

## 8. KRİTİK GÜVENLİK AÇIKLARI (CRITICAL)

### B-01 — `isg_veri` üzerinde `anon` tam okuma/yazma → çok kiracılı izolasyon fiilen yok

- **Kanıt:** `20261112:27` ("isg_veri_anon … for all, using(true) … DOKUNULMAZ"), `:43-45`, `:239-244`; `bulut-kimlik.js:16-22` (aynı açığın yayındaki sitede açık olduğu itirafı); istemci `anon` anahtarıyla doğrudan PostgREST'e yazıyor (`bulut.js:26,601-628,1273-1278`).
- **Etki:** Anahtarı ve oda kodunu bilen **herkes** tüm kurumların işyeri/personel/sağlık/denetim verisini okur, değiştirir veya siler. Kurum (tenant) ayrımı **sunucuda yok**; tek "izolasyon" tahmin edilemez oda kodudur — gizlilik değil, **güvenlik-by-obscurity**.
- **Neden kritik:** Kişisel veri + özel nitelikli sağlık verisi; ihbar/şikâyet ve iş kazası kayıtları; tek hamlede geri döndürülemez bütünlük kaybı.
- **Durum:** Kanıt **statik**; canlı politika metni `ENGEL` (T-24/T-45/T-35).

### B-02 — Kimlik doğrulama ve yetkilendirme tamamen istemci tarafında; parolalar düz metin

- **Kanıt:** `giris.js:38-58` (düz metin karşılaştırma), `depo.js:3062-3070` / `uygulama.js:3512` (düz metin yazma), `yetki.js:175-196` (rol, istemcinin okuduğu JSONB'den), `yetki.js:198-207` (oturum = `localStorage`'da `kullaniciId`).
- **Etki:** (a) Veriyi okuyabilen, `kullanicilar[]` dizisindeki **rol/isyerleri/tumIsyerleri** alanlarını değiştirip kendine yönetici yetkisi verebilir (T-22, T-28); (b) `localStorage`'daki `kullaniciId` değiştirilerek başka hesap taklit edilebilir; (c) parolalar cihazda düz metin durur, yedek/tarayıcı profiliyle sızar; (d) `sifreAktarimi` bir gün `true` yapılırsa **tüm parolalar** buluta düz metin gider.
- **Not:** `sifreAktarimi: false` (mevcut) parolanın **ağa** çıkmasını engelliyor (T-38 PASS) — bu, saklama ve yetki sorununu **çözmez**.

### B-03 — "Şifreli" sağlık verisi aslında sabit anahtarlı XOR

- **Kanıt:** `saglik-takip.js:37-45` (`SIFRE_ANAHTAR = 'isgtakip-saglik-2026'`, `xorCevir`), `:61-81`, `:83-101`; dosyanın kendi yorumu: *"gerçek güvenlik sınırı değildir"* (`:33-36`).
- **Etki:** Anahtar yayındaki JS'te açık; XOR + base64 = **kodlama**, şifreleme değil. Özel nitelikli kişisel veri (kan grubu, kronik hastalık, ilaç, engel durumu, çalışma yasağı) hem cihazda hem bulutta **fiilen açık**. B-01 ile birleşince anon anahtarı olan herkesin erişiminde.
- **KVKK notu:** Özel nitelikli veri için "şifreleme" iddiası mevzuat açısından **yanıltıcı** olur; raporda bu ifade kullanılmamalı.

> **25.11.2026 düzeltmesi (kapsam daraltması — §14 ERRATA D-1).** Yukarıdaki **"hem cihazda hem bulutta fiilen açık"** ve **"B-01 ile birleşince anon anahtarı olan herkesin erişiminde"** ifadeleri **geçersizdir**. Sağlık kayıtları mevcut bulut aktarımına **dahil edilmiyor**: `bulut.js:996-1002` gövde alan listesinde `saglikTakip` yoktur ve `:1018-1019` ayrıca `kopya.saglikTakip = []` ile zorla boşaltır. Veri yalnız `localStorage['isgtakip.saglik.kasa']` içinde tutulur (`depo.js:1882`, `:3276-3293`).
> **Doğrulanan kısım:** XOR mekanizması gerçektir (`saglik-takip.js:37-45`, `:61-81`) — sabit anahtar yayındaki JS'te açık, bu **kodlamadır, şifreleme değildir**.
> **Geçerli hüküm:** Risk **cihaz/at-rest** düzeyindedir (paylaşılan cihaz, tarayıcı profili, yedek, dışa aktarım). **Bulut üzerinde açık sağlık verisi iddiası geçerli değildir**; B-01 ile birleşmez. Cihazdaki veri güvenliği riski **devam eder** ve KVKK notu aynen yürürlüktedir. Bulgu **kapatılmamıştır**, yalnız kapsamı düzeltilmiştir.

### B-04 — RLS/Auth modeli canlıya uygulanmamış (koruma yalnız kâğıt üzerinde)

- **Kanıt:** `20261111:3-5`, `20261112:3-5`, `20261113:3` → hepsinin başlığı "**DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR.**"; `test/sema_rls_test.js` bu ibareyi **zorunlu** tutuyor; `MIGRASYON-DURUM.md:169-173` ("Gerçek PostgreSQL doğrulaması yapılmadı").
- **Etki:** `isg_uye()`/`isg_uye_yazar()` ve komut başına politikalar **hiçbir ortamda yürürlükte değil**. Bu raporda "PASS (statik)" işaretli RLS maddeleri **tasarımın** doğruluğunu gösterir, **yürürlüğü** değil.

---

## 9. YÜKSEK RİSKLİ BULGULAR (HIGH)

| No | Bulgu | Kanıt | Etki |
|---|---|---|---|
| B-05 | Oturum yönetimi yok: süre, yenileme, iptal, cihaz listesi | `yetki.js:198-220` | Çalınan `localStorage` kaydı süresiz geçerli; "çıkış" yalnız yerel |
| B-06 | Yetki kararı istemci filtresine bağlı (işyeri/kurum kapsamı) | `yetki.js:241-…` (`tumunuGorur`, `kapsamHesapla`) | Arayüz filtresi atlanınca (DevTools/doğrudan REST) kapsam sınırı kalkar |
| B-07 | Denetim kaydı (audit) istemci tarafında ve değiştirilebilir | `depo.js:3256` `denetimEkle`, aynı blob | Adli/uyum kanıtı olarak kullanılamaz; "kim ne yaptı" iddiası çürütülebilir |
| B-08 | TEST/PROD ayrımı ve ikinci ortam yok | `bulut-kimlik.js` tek yapılandırma; `MIGRASYON-DURUM.md:169` | Hiçbir değişiklik güvenli biçimde denenemez; her test = canlı riski |
| B-09 | `isg_veri` DDL'i sürümlenmemiş (elle kurulum) | `KURULUM-BULUT.md` §2; migration'larda yok | Şema yeniden üretilemez/denetlenemez; "canlıda ne var" sorusu cevapsız |
| B-10 | Tek satır + compare-and-swap yazma | `bulut.js:1263-1290` | Eşzamanlı yazmada tüm veri kümesi ezilebilir; satır düzeyi izolasyon imkânsız |

---

## 10. ORTA / DÜŞÜK / BİLGİ

| No | Risk | Bulgu | Kanıt | Öneri |
|---|---|---|---|---|
| B-11 | MEDIUM | `ALTER DEFAULT PRIVILEGES` düzeltilmedi → yeni fonksiyonlar `anon` EXECUTE ile doğuyor | CSV `08_PG_DEFAULT_ACL`; `MIGRASYON-DURUM.md:78-80` | `alter default privileges for role postgres in schema public revoke execute on functions from anon;` |
| B-12 | MEDIUM | Parola politikası tutarsız (4 vs 8) ve zayıf | `uygulama.js:3457,3461`; `index.html:398`; `varsayilan-veri.js:38` | Tek sabit (`SIFRE_MIN_UZUNLUK`) + eski placeholder'ları düzelt |
| B-13 | MEDIUM | Deneme sınırı / gecikme yok | `giris.js:356-385` | Sunucu tarafına taşınana kadar bile en az üstel gecikme + sayaç |
| B-14 | MEDIUM | `SIFRE_ANAHTAR` gibi "sır"ların kodda sabit olması (genel desen) | `saglik-takip.js:37` | Anahtar/kimlik bilgisi koda gömülmemeli |
| B-15 | LOW | Yayınlanan varsayılan veride gerçek kişisel e-posta | `varsayilan-veri.js:59` (`<KISISEL_EPOSTA_MASKELENDI>`) | Kurulum hesabında örnek/rol adresi kullan veya yapılandırılabilir yap |
| B-16 | LOW | `index.html` "En az 4 karakter" metni | `index.html:398` | "En az 8 karakter" |
| B-17 | LOW | Üçüncü taraf CDN'de SRI yok (XLSX) — **durum: YENİDEN DOĞRULAMA BEKLİYOR** (§14 D-4; bu oturumda test edilmedi) | R19/R21 raporları | Yerel barındırma veya `integrity` |
| B-18 | INFO | `anon` anahtarının publik olması | `bulut-kimlik.js:32-40` | Tasarım gereği; **gizli anahtar gibi davranılmamalı** |
| B-19 | INFO | Hata metinleri sızdırmıyor (H.8-C) | `bulut.js:636-651`; `npm test` PASS | Koru |
| B-20 | INFO | `_headers` CSP mevcut, çerçeve/nesne kapalı | `_headers`; `kontrol.js` PASS | Koru |
| B-21 | INFO | **Belge çelişkisi:** `MIGRASYON-DURUM.md:169-170` "Test Supabase projesi yok / gerçek PG doğrulaması yapılmadı" derken `:67` "test projesinde doğrulandı" diyor; migration başlıkları "UYGULANMADI" derken 18.11.2026 CSV'si dört `isg_rol_*` fonksiyonunun **var olduğunu** gösteriyor | `MIGRASYON-DURUM.md:67,169-170`; `H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md:427` | Hangi projeye ne uygulandığı **tek kaynakta** yazılmalı; çelişki kapatılmalı |



---

## 11. DÜZELTİLMESİ GEREKEN DOSYALAR (öncelik sırasıyla)

| # | Dosya | İlgili bulgu | Yapılacak (öneri — **bu görevde UYGULANMADI**) |
|---|---|---|---|
| 1 | `supabase/migrations/` (yeni dosya) | B-01, B-04 | `isg_veri_anon` politikasını **düşür** + `anon` tablo izinlerini geri al (anon kesimi) |
| 2 | `20261111…`, `20261112…`, `20261113…` | B-04 | Sırayla **TEST projesinde** uygula; "UYGULANMADI" ibaresini uygulama kanıtıyla güncelle |
| 3 | yeni `assets/js/auth.js` + `bulut.js` | B-02, B-05 | Supabase Auth (`signInWithPassword`, `onAuthStateChange`, `signOut`) — parola istemcide tutulmaz |
| 4 | `assets/js/giris.js` | B-02 | `kullaniciDogrula` yerine Auth çağrısı; yerel düz metin yolu kaldırılır |
| 5 | `assets/js/yetki.js` | B-02, B-06 | Rol/kapsam kaynağı `isg_uyelik` (sunucu) olur; `localStorage` yalnız UI ipucu |
| 6 | `assets/js/depo.js` | B-02, B-07 | `kullanici.sifre` alanı kaldırılır; `denetimEkle` sunucuya taşınır |
| 7 | `assets/js/saglik-takip.js` | B-03 | XOR kaldırılır; sunucu tarafı erişim + gerçek şifreleme (veya alan buluta hiç gitmez) |
| 8 | `assets/js/uygulama.js`, `index.html` | B-12, B-16 | Parola alt sınırı tek kaynaktan (8), metinler düzeltilir |
| 9 | `assets/js/varsayilan-veri.js` | B-15 | Gerçek e-posta yerine örnek adres |
| 10 | `KURULUM-BULUT.md` / `README.md` | B-08, B-09 | TEST/PROD ayrımı, `isg_veri` DDL'inin migration'a alınması |
| 11 | `supabase/migrations/` (yeni) | B-11 | `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE … FROM anon` |

---

## 12. ÖNERİLEN ÇÖZÜM PLANI

**Aşama 0 — Ortam ayrımı (yapılmadan hiçbir düzeltme test edilemez)**
1. TEST projesi: URL + `anon` anahtarı **yerel** dosyaya (`test/.env.test`, gitignore'lu). Değer sohbete/rapora yazılmaz.
2. Canlıya hiçbir SQL gönderilmez; tüm migration'lar önce TEST'te çalıştırılır.

**Aşama 1 — Anon kesimi (B-01) — tek başına en yüksek fayda**
3. TEST'te `isg_veri` üzerinde: `drop policy isg_veri_anon;` + `revoke all on table public.isg_veri from anon;`
4. Anon ile `GET`/`PATCH` denemesi → **401/403** beklenir (regresyon testi).
5. Uygulama anon ile yazmaya devam ediyorsa **kırılır** → Aşama 2 ile birlikte planlanmalı (geçiş penceresi kararı kullanıcıya ait).

**Aşama 2 — Auth geçişi (B-02, B-05)**
6. `isg_uyelik` gerçek `auth.users` satırlarıyla doldurulur (yalnız sentetik/test kullanıcı; gerçek kişisel veri **yok**).
7. İstemci Auth'a geçer; RLS `authenticated` yolu devreye girer; parola alanı silinir.
8. Doğrulama: giriş/çıkış/token yenileme/`signOut` sonrası erişim reddi.

**Aşama 3 — Tenant izolasyonu (B-06, B-10)**
9. `isg_oda` kayıtları doldurulur, `isg_uyelik.kurum_id` eşlenir; `isg_uye()` kurum sınırı test edilir.
10. Uzun vade: yazma yolu satır düzeyi CAS'tan çıkarılıp alan düzeyi API'ye (veya RPC) taşınır.

**Aşama 4 — Veri sınıflandırma (B-03)**
11. Sağlık alanları ya buluta hiç gitmez ya da istemcide **gerçek** şifreleme (anahtar kullanıcı parolasından türetilir, sunucuda saklanmaz).
12. KVKK: "şifreli" ifadesi kaldırılır, envanter güncellenir.

**Aşama 5 — Hijyen (B-11…B-16)**
13. `ALTER DEFAULT PRIVILEGES`; parola politikası; deneme sınırı; placeholder metinleri; SRI.

**Kabul kriteri (her aşama):** TEST'te PASS + canlıya uygulama **ayrı yazılı onay** + geri alma adımı yazılı.

---

## 13. PRODUCTION ORTAMINA DOKUNULMADIĞININ TEYİDİ

| İşlem | Adet |
|---|---|
| Supabase'e ağ bağlantısı (herhangi bir proje) | **0** |
| Canlı projeye sorgu / REST çağrısı | **0** |
| `psql` / `supabase` CLI / `db push` / migration çalıştırma | **0** |
| `GRANT` / `REVOKE` / `CREATE` / `ALTER` / `DROP` | **0** |
| Kullanıcı/üyelik/politika/fonksiyon değişikliği | **0** |
| Deployment / yayın | **0** |
| Git commit / push / dal değişikliği | **0** (dal `calisma/b3-guvenlik`, HEAD `5ec6fd0` sabit) |
| Değiştirilen mevcut dosya | **0** |
| Oluşturulan dosya | **1** (bu rapor) |
| Silinen dosya / veri | **0** |

**Ortam kimlikleri bu raporda yazılmadı** (URL, proje ref'i, anon/`service_role` anahtarı, JWT, bağlantı dizesi **yok**). Yalnız `role = anon` gibi türetilmiş, sır olmayan bir iddia ve dosya/satır referansları paylaşıldı.

**Kesin ifade:** Bu denetim sırasında **hiçbir Supabase projesine bağlanılmadı**. TEST ortamı doğrulanamadığı için canlıya yönelik tek bir doğrulama bile **kasten** yapılmadı; tüm canlı gerektiren maddeler `ENGEL` olarak bırakıldı.


---

## 14. ERRATA — DÜZELTME KAYDI

> **Düzeltme tarihi:** **25.11.2026**
> **Kaynak rapor:** `test/R22-A-DOGRULAMA-VE-DUZELTME-PLANI.md` — §3.1 (E-1…E-4), §4.3 (B-03), §6 (B-17), §7 (test dağılımı)
> **D-7 kaynağı (25.11.2026 eki):** `test/R22-K2-SQL-GUVENLIK-INCELEMESI.md` — §5 R6, §6.1–§6.3, §7.2–§7.6
> **Niteliği:** Bu bölüm **yalnız belge düzeltmesidir**. Kod, SQL, migration, `.env`, ortam veya veri **değiştirilmedi**; hiçbir Supabase projesine bağlanılmadı. **Bu bölüm hiçbir güvenlik açığını kapatmaz.**
> **Öncelik kuralı:** Bu bölüm ile gövde metni çelişirse **bu bölüm geçerlidir**. Gövde metni silinmemiş, tarihsel kayıt olarak korunmuştur; ilgili yerlere `§14 D-x` atıfları eklenmiştir.

### 14.1 Düzeltme listesi

| No | Konu | R22'deki (düzeltilen) ifade | Yürürlükteki doğru ifade | Kanıt (dosya/satır) | R22-A karşılığı |
|---|---|---|---|---|---|
| **D-1** | **B-03 kapsamı** | "hem cihazda **hem bulutta** fiilen açık"; "B-01 ile birleşince anon anahtarı olan herkesin erişiminde" (§8 B-03) | **XOR mekanizması doğrulanmıştır.** Ancak sağlık verisi mevcut bulut aktarımında **gönderilmiyor**; bu nedenle **"bulutta açık veri var" iddiası geçerli değildir**. Risk **cihazda saklanan veri** düzeyinde **devam eder** (paylaşılan cihaz, tarayıcı profili, yedek, dışa aktarım) | `bulut.js:996-1002` (`saglikTakip` gövde alanlarında yok), `:1018-1019` (`kopya.saglikTakip = []`); `depo.js:1882`, `:3276-3293`; `saglik-takip.js:37-45`, `:61-81` | **E-1** (§3.1), §4.3 |
| **D-2** | **Statik test sayısı** | `test/sema_rls_test.js` **(72 iddia)** (§4.1) | **71 PASS**, 0 FAIL, exit 0 — doğrulanmış sayı **71**'dir; "72" kullanılmamalıdır | `node test/sema_rls_test.js` → exit 0, `^PASS` satır sayımı = **71** | **E-2** (§3.1), §7.4 |
| **D-3** | **`MIGRASYON-DURUM.md:67`** | "Doğrulandı (test projesinde…)" ifadesinin **migration uygulandığını** gösterdiği izlenimi (B-21) | Bu başlık **yalnız ön kontrolleri** anlatır (V-2/V-3, Ö-2/Ö-3/Ö-5); **migration'ın uygulandığını kanıtlamaz**. Belge içi çelişki **yine gerçektir**: aynı dosya `:169` "Test Supabase projesi yok" der | `MIGRASYON-DURUM.md:67` (başlık + alt maddeler), `:169-173`; migration başlıkları `20261111:3-5`, `20261112:3-5`, `20261113:3` | **E-4** (§3.1), §6 B-21 |
| **D-4** | **B-17 (XLSX SRI)** | LOW bulgu, **PASS/FAIL** olarak sunulmuş | **Bu doğrulama oturumunda yeniden test EDİLMEMİŞTİR.** Durum: **"YENİDEN DOĞRULAMA BEKLİYOR"** — R19/R21 kanıtına dayanır, `index.html` script etiketleri satır satır denetlenmedi. "Kapalı" veya "PASS" sayılmamalıdır | R22-A §6 (B-17 satırı), §12 **K-8** | §6 B-17 |
| **D-5** | **Test dağılımı** | "17 PASS · 28 FAIL · 2 ENGEL · 3 kısmi" (§7) | **15 PASS · 28 FAIL · 2 ENGEL · 2 ASKIDA = 47** (muhafazakâr, yetkili sunum) | R22-A §7.3; T-31 ve T-43 PASS'ı **tasarım/arşiv** kanıtına dayanır, canlı yürürlük yoktur → askıya alınmıştır | **E-3** (§3.1), §7 |
| **D-6** | **"3 kısmi" etiketi** | Kısmi ENGEL'in **bağımsız kategori** gibi sunulması (§7 tablosu) | **"Kısmi" bağımsız kategori DEĞİLDİR.** T-24 **FAIL** kovasında, T-31 ve T-43 **PASS** kovasındadır; üzerlerine yalnızca *"canlı yarısı ölçülemedi"* **etiketi** biner. 17+28+2+3 = 50 sonucu bu yüzden **aritmetik hatadır**, test sayısı **47**'dir | `20261112:172-190` (T-31 tasarım kanıtı), 18.11.2026 arşivi 4/4 `anon=false` (T-43) | **E-3** (§3.1), §7.2 |
| **D-7** | **EK-A kapsam iddiası (A1–A12)** | "Aşağıdakiler… **Hepsi `SELECT`'tir**; yazma/DDL içermez" (EK-A **L414**) — ifade **A1–A12'nin tamamı** için kurulmuş | **A1–A6 salt okunur SQL'dir; A7–A12 salt okunur SQL DEĞİLDİR.** A7–A12 **HTTP `GET`/`POST`/`PATCH`/`DELETE`** denemeleridir (aynı EK-A **L453** bunu doğrular) ve **tanımları eksik olduğundan çalıştırılabilir sorgu kabul edilmemelidir.** Ayrıca A1–A6'nın kendisi de olduğu gibi güvenli değildir → düzeltilmiş salt okunur set **Q-A1–Q-A6** olarak `test/sql/r22-k2/` altında hazırlanmıştır | EK-A **L414** ⟷ **L453** (belge içi çelişki); `test/R22-K2-SQL-GUVENLIK-INCELEMESI.md` **§5 R6**, §4.8, §6.1–§6.3, §7.1–§7.6 | — (R22-A'da D-7 karşılığı yok; ilgili ayrı bulgu **D-K2-1**, R22-K2 §6.3) |

### 14.2 Test dağılımı — önce / sonra

| Sunum | PASS | FAIL | ENGEL | ASKIDA | Kısmi (etiket) | Toplam |
|---|---|---|---|---|---|---|
| **Önce (R22 §7, düzeltilen)** | 17 | 28 | 2 | – | 3 | 47 *(ama "17+28+2+3=50" gibi okunuyordu)* |
| **Sonra (yürürlükte)** | **15** | **28** | **2** | **2** | 3 *(T-24, T-31, T-43 — ayrı kategori değil)* | **47** |
| Fark | −2 | 0 | 0 | +2 | 0 | **0** |

**Farkın nedeni:** T-31 (statik tasarım kanıtı — `20261112:172-190`) ve T-43 (18.11.2026 arşivi) yalnız **tasarım/arşiv** kanıtına dayanır; canlı yürürlük ölçülmediği için PASS'tan **ASKIDA**'ya alınmıştır. T-24 **FAIL** kovasında kalmıştır. **Toplam her iki sunumda da 47'dir; hiçbir test iki kez sayılmamıştır.**

### 14.3 Değişmeyen hükümler (errata bunları etkilemez)

| Hüküm | Durum |
|---|---|
| **CRITICAL bulgu sayısı = 4** (B-01, B-02, B-03, B-04) | **Değişmedi.** D-1 yalnız B-03'ün **kapsamını** daralttı; bulgu **açık**. |
| B-01 — `anon` tam okuma/yazma | **Değişmedi**; canlı politika metni hâlâ `ENGEL`. |
| B-02 — istemci auth + düz metin parola | **Değişmedi.** |
| B-04 — RLS/Auth canlıya uygulanmadı | **Değişmedi.** |
| "ENGEL maddeleri PASS değildir" | **Değişmedi**; EK-A kontrolleri aynen geçerli. |
| KVKK uyarısı (özel nitelikli veri için "şifreleme" iddiası yanıltıcıdır) | **Değişmedi**; D-1 sonrası da yürürlükte. |
| §13 "PRODUCTION'a dokunulmadı" teyidi | **Değişmedi**; bu errata sırasında da hiçbir ortama erişilmedi. |

### 14.4 Bu errata ne yapmaz

1. **Hiçbir güvenlik açığını kapatmaz**; bulgu durumları (CRITICAL/HIGH/MEDIUM/LOW) **açık** kalır.
2. **Hiçbir düzeltme adımını yetkilendirmez**; uygulama için R22-A §9–§12'deki onay akışı ve **K-1…K-9** kararları gereklidir.
3. **R22-A raporunu değiştirmez**; tek yönlü referanstır (R22 → R22-A).
4. **Geçmiş kaydı silmez**; düzeltilen cümleler yerinde bırakılmış, atıflarla işaretlenmiştir.

### 14.5 D-7 ayrıntısı — EK-A L414: "A1–A12'nin hepsi `SELECT`'tir" iddiası

**Düzeltilen ifade (tarihsel kayıt — SİLİNMEDİ):** EK-A **L414**: *"Aşağıdakiler **yalnız** doğrulanmış TEST projesinde, SQL editöründe **tek tek** çalıştırılır. Hepsi `SELECT`'tir; yazma/DDL içermez."*

**Neden hatalıdır:** Bu cümle EK-A'daki **A1–A12 numaralandırmasının tamamı** için kurulmuştur. Oysa aynı EK-A'nın **L453** satırı A7–A12 için *"anon anahtarıyla `GET`/`POST`/`PATCH`/`DELETE` denemeleri"* der. Yani belge **kendi içinde çelişir**: bir yerde "hepsi SELECT", üç düzine satır sonra "POST/PATCH/DELETE". Ayrıca A7–A12 için **hiçbir endpoint, gövde, başlık veya beklenen HTTP kodu tanımı yoktur** — bunlar çalıştırılabilir sorgu değil, **senaryo taslağıdır**.

**Yürürlükteki doğru ifade:**

1. **A1–A6 salt okunur SQL sorgularıdır.** Ancak *olduğu gibi* güvenli değildirler; incelemede 6 sorgudan yalnızca **A2a/A2b** temiz güvenli bulunmuş, A1 yanıltıcı, A3/A4 yanlış negatif üreten, A5 kapsamı eksik, A6 kiracı kodunu sızdıran sorgu olarak işaretlenmiştir.
2. **A7–A12 salt okunur SQL sorgusu DEĞİLDİR.** HTTP `GET`/`POST`/`PATCH`/`DELETE` denemeleridir; veri yazma/silme kapasitesi taşır ve **yalnız TEST projesinde, ayrı onayla** yürütülebilir.
3. **A7–A12 tanımları eksik olduğundan çalıştırılabilir sorgu kabul edilmemelidir.** "A7–A12'yi çalıştırdım" ifadesi bu haliyle **tekrarlanabilir değildir**.
4. **Düzeltilmiş salt okunur set ayrı hazırlanmıştır:** `test/sql/r22-k2/Q-A1…Q-A6` (6 dosya). Dosyalar **hiçbir ortamda çalıştırılmamıştır**; her birinin başında bu uyarı yazılıdır.

**Kanıt (dosya / satır):**

| Kanıt | Yer | Ne gösterir |
|---|---|---|
| Çelişen cümle | `test/R22-GUVENLIK-DENETIM-RAPORU.md` **EK-A L414** | "Hepsi `SELECT`'tir" |
| Karşı cümle | `test/R22-GUVENLIK-DENETIM-RAPORU.md` **EK-A L453** | A7–A12 = `GET`/`POST`/`PATCH`/`DELETE` |
| Analiz | `test/R22-K2-SQL-GUVENLIK-INCELEMESI.md` **§5 R6** | L414 ⟷ L453 çelişkisinin tespiti |
| Sorgu bazlı hükümler | aynı rapor **§4.1–§4.8** | A1–A6 için tek tek salt-okunurluk/güvenlik kararı |
| A7–A12 kapsamı | aynı rapor **§6.1–§6.3** | A7–A12'nin SQL olmadığı, tanımların eksik olduğu |
| Düzeltilmiş sorgular | aynı rapor **§7.1–§7.6** | Q-A1′…Q-A6′ metinleri (dosyalara aktarıldı) |

**Bu düzeltmeyle yapılanlar:** (a) EK-A L414'ün altına **§14 D-7** atıf satırı eklendi (özgün cümle **değiştirilmedi**); (b) düzeltilmiş salt okunur sorgular `test/sql/r22-k2/` altında **6 ayrı dosya** olarak hazırlandı; (c) `test/pg-sonuc-*.csv` deseni `.gitignore`'a eklendi (K2-2).

**Bu düzeltmenin yapmadıkları:** Hiçbir SQL **çalıştırılmadı**; hiçbir Supabase projesine (TEST dâhil) **bağlanılmadı**; hiçbir `.env`/anahtar okunmadı; hiçbir migration/GRANT/REVOKE uygulanmadı; **hiçbir güvenlik açığı kapatılmadı** (B-01…B-04 açık kalır). A7–A12 planı **K2-5 gereği ertelenmiştir**; bu bölüm onlar için yeni bir plan **içermez**.

**§14 ERRATA sonu — R22 gövdesi ve EK-A/EK-B değişmeden yürürlüktedir (25.11.2026).**

---

## EK-A — TEST ortamı doğrulandıktan sonra çalıştırılacak salt okunur kontroller

> Aşağıdakiler **yalnız** doğrulanmış TEST projesinde, SQL editöründe **tek tek** çalıştırılır. Hepsi `SELECT`'tir; yazma/DDL içermez. Çıktı `test/pg-sonuc-<tarih>.csv` olarak arşivlenir (anahtar/parola yazılmaz).
> ⚠ **§14 D-7 düzeltmesi:** Yukarıdaki "Hepsi `SELECT`'tir" ifadesi **yalnız A1–A6 için** geçerlidir. **A7–A12 HTTP istekleridir** (`GET`/`POST`/`PATCH`/`DELETE`, bkz. aşağıdaki **"Canlı uygulama testleri (A7–A12…)"** satırı), SQL değildir ve tanımları eksik olduğundan **çalıştırılabilir sorgu sayılmaz**. Düzeltilmiş salt okunur set: `test/sql/r22-k2/Q-A1…Q-A6` (6 dosya).

```sql
-- A1) Doğru ortam mı? (proje adı/ref'i Studio başlığından teyit edilir)
select current_database(), current_user, now();

-- A2) RLS ve politikalar
select c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname in ('isg_veri','isg_oda','isg_uyelik');

select tablename, policyname, roles, cmd, qual, with_check
  from pg_policies
 where schemaname = 'public' and tablename in ('isg_veri','isg_oda','isg_uyelik')
 order by tablename, cmd, policyname;

-- A3) Tablo izinleri (anon/authenticated/service_role)
select table_name, grantee, privilege_type
  from information_schema.role_table_grants
 where table_schema='public' and table_name in ('isg_veri','isg_oda','isg_uyelik')
   and grantee in ('anon','authenticated','service_role')
 order by table_name, grantee, privilege_type;

-- A4) Fonksiyon güvenliği
select p.proname, p.prosecdef, p.proconfig, p.proacl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname='public' and p.proname like 'isg\_%' order by p.proname;

-- A5) Varsayılan yetkiler
select pg_get_userbyid(defaclrole) as tanimlayan,
       defaclnamespace::regnamespace as sema, defaclobjtype, defaclacl
  from pg_default_acl;

-- A6) Kiracı dağılımı (kişisel veri YAZDIRILMAZ — yalnız sayım)
select oda, count(*) from public.isg_veri group by oda order by oda;
```

**Canlı uygulama testleri (A7–A12, yalnız TEST):** anon anahtarıyla `GET`/`POST`/`PATCH`/`DELETE` denemeleri; `authenticated` kullanıcıyla (a) kendi odası, (b) başka oda, (c) kurum uyuşmazlığı, (d) pasif üye senaryoları; her biri için `HTTP 200/403` + dönen satır sayısı kaydedilir.
**Beklenen:** anon → 401/403; yabancı oda → 0 satır; pasif üye → 0 satır; DELETE → 403.

---

## EK-B — Bu denetimde çalıştırılan komutlar (yeniden üretilebilir)

| Amaç | Komut / sonuç |
|---|---|
| Test paketi | `npm test` → **exit 0** |
| Ortam değişkeni adları | `Get-ChildItem Env: \| ? Name -match 'SUPABASE\|^PG\|DATABASE\|POSTGRES'` → **0** |
| `.env` taraması | `Get-ChildItem -Recurse -Force -File \| ? Name -match '^\.env\|secret\|credential'` → proje kökünde **0** |
| Proje ref sayımı | `'https://([a-z0-9]{20})\.supabase\.co'` → **1 benzersiz** |
| `service_role` taraması | `'service_role'` → **1** (yalnız yorum satırı) |
| JWT iddiası | payload'dan yalnız `role` / `exp` okundu (anahtar yazdırılmadı) |

**Son söz:** Denetim **koşullu tamamlandı**: statik katman kapandı, canlı katman **ortam yokluğu nedeniyle bilinçli olarak açık bırakıldı**. TEST ortamı doğrulanmadan bu rapordaki hiçbir `ENGEL` maddesi "güvenli" sayılmamalıdır.

