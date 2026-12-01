# P0-B — Güvenlik açığı kapatma: hazırlık ve test raporu

**Tarih:** 2026-11-25 · **Sürüm:** 2.29.0 · **Kapsam:** P0-B (3 açık)
**Durum: HAZIRLIK TAMAMLANDI — HİÇBİR SQL UYGULANMADI.**
Bu görevde canlı (PROD) veya test veritabanına **hiçbir** bağlantı kurulmadı,
hiçbir migration çalıştırılmadı, commit/push yapılmadı.

---

## 1. Yönetici özeti

P0-B üç kritik açığı hedefler. Üçü için de **elle uygulanacak** SQL betiği
yazıldı, statik testle denetlendi ve geri alma yolu belgelendi. Betikler
bilinçli olarak *fail-closed* ve *fail-loud*: ön koşullar sağlanmazsa ya
hiçbir şey yapmaz ya da açık hata verip durur.

| # | Açık | Şiddet | Bu görevde | Kapanış koşulu |
|---|---|---|---|---|
| P0-B-1 | `anon` rolü `isg_veri` üzerinde tam okuma/yazma (politika + GRANT) | Kritik | Betik hazır (20261114) | R4 istemci geçişi + betik |
| P0-B-2 | Kullanıcı kayıtlarında düz metin `sifre`, paylaşılan JSONB'de buluta gidiyor | Kritik | Betik hazır (20261115) | `sifreAktarimi:false` + betik |
| P0-B-3 | Yetki, istemci gövdesindeki `kullanicilar[].rol` alanından türetiliyor | Yüksek | Betik hazır **ama bugün uygulanamaz** (20261116) | L5/R4 Auth + `isg_uyelik` dolumu |

**En önemli sonuç:** P0-B-3 bu görevle *kod olarak* kapatılamaz; veri modeli
(üyelik ↔ auth kimliği) hazır olmadan uygulanırsa kullanıcı yönetimi tamamen
durur. Bu yüzden 20261116 bir kapı (gate) içerir ve hazır değilse kendini
durdurur. Açık, aşağıda §9'da **go-live engeli** olarak işaretlenmiştir.

---

## 2. Bulgular (kanıtlarıyla)

### P0-B-1 — `anon` tam erişim
- `isg_veri_anon` politikası `to anon using (true) with check (true)` biçiminde;
  siteyi açan herkes, istemcideki herkese açık `anon` anahtarıyla tabloyu
  okuyup **yazabiliyor**.
- `anon` rolüne tablo üzerinde doğrudan GRANT'lar da verilmiş; politika
  düşürülse bile GRANT tek başına RLS'i atlatmaz ama `20261110` arşivindeki
  Model-1 betiğiyle birlikte yeniden açılma riski taşır.
- `20261113` yalnız **fonksiyon** EXECUTE yetkisini kapatıyordu; tablo
  politikası ve GRANT'lar açık kaldı.
- İlgili kanıt: `assets/js/bulut.js:1820-1838` (uygulama, `for all to anon`
  politikasının tehlikesini kullanıcıya bildiriyor ve R4 geçişini istiyor).

### P0-B-2 — Düz metin parola
- `giris.js:56` parolayı **düz metin** karşılaştırıyor:
  `String(kullanici.sifre || '') !== String(sifre || '')`.
- Aynı `sifre` alanı kullanıcı nesnesinin parçası olarak `veri.kullanicilar[]`
  içinde tutuluyor ve `bulut.js:998-1025` bu diziyi buluta gönderiyor.
- `bulut.js:1004-1009` bir kapı var: `sifreAktarimi === true` ise gönderilir.
  Yani koruma **varsayılan kapalı** ama (a) tek bir yapılandırma satırıyla
  açılabiliyor, (b) buluta **daha önce yazılmış** kayıtlardaki parolalar
  silinmiyor. Asıl sızıntı (b) maddesidir.
- Parola alanı PBKDF2/bcrypt gibi bir KDF'den geçmiyor; hash yok, tuz yok.

### P0-B-3 — İstemci-güvenen yetkilendirme
- `20261112` RLS'i "tek yetki kaynağı `isg_uyelik.rol`" ilkesine bağladı, ancak
  uygulama yetkiyi `veri.kullanicilar[]` dizisinden okuyor
  (`yetki.js:388,396,408,520-558,1538-1541`).
- `20261112`'nin UPDATE politikası `isg_uye_yazar(oda)`: "yazabilen" her rol
  (ör. `yetkili`) JSONB'deki **kendi** `rol` alanını `sistemYoneticisi`
  yapabilir. Sonraki eşitlemede bu değer tüm cihazlara yayılır → kalıcı dikey
  yetki yükseltmesi.
- Aynı yolla `aktif`, `kurumId`, `isyerleri`, `tumIsyerleri` alanları da
  genişletilebilir (yatay yetki yükseltmesi).
- `isg_uyelik` tablosu bu değerleri **doğrulamıyor**: iki kaynak birbirinden
  bağımsız yazılabiliyor.

---

## 3. Üretilen dosyalar

| Dosya | Tür | Satır | Uygulandı mı? |
|---|---|---|---|
| `supabase/migrations/20261114_p0b_a_anon_kapatma.sql` | Migration (elle) | 219 | **HAYIR** |
| `supabase/migrations/20261115_p0b_b_duz_metin_sifre_temizleme.sql` | Migration (elle) | 240 | **HAYIR** |
| `supabase/migrations/20261116_p0b_c_yetki_kaynak_tekligi.sql` | Migration (elle, kapılı) | 351 | **HAYIR** |
| `test/p0b_guvenlik_test.js` | Statik test (yeni) | 174 | `npm run test:p0b` → PASS |
| `supabase/MIGRASYON-DURUM.md` | Belge (§1 tablo, §2.2, §7) | güncellendi | — |
| `package.json` | `test:p0b` eklendi, `test` zincirine girdi | güncellendi | — |
| Bu rapor | Belge | — | — |

Üç SQL dosyası da tek transaction (`begin;` … `commit;`), idempotent
(`if not exists` / `create or replace` / `drop trigger if exists`) ve
`drop table` / `truncate` / `delete from` **içermez**.

---

## 4. Önce / sonra (hedef durum)

| Konu | ÖNCE (bugün) | SONRA (betikler uygulanınca) |
|---|---|---|
| `anon` → `isg_veri` | SELECT/INSERT/UPDATE/DELETE + `for all` politikası | Hiçbir yetki yok; politika yok (default deny) |
| `anon` → `isg_uyelik`, `isg_oda` | GRANT'lı (tabloya bağlı olarak) | `revoke all` |
| `anon` → `isg_rol_*` fonksiyonları | 20261113 ile kapalı | Yeniden doğrulanır (kapı) |
| `authenticated` | Model-2 politikaları (isg_uye / isg_uye_yazar) | **DEĞİŞMEZ** |
| DELETE | Kapalı (20261112) | **DEĞİŞMEZ** |
| `veri.kullanicilar[].sifre` | Canlıda düz metin (geçmişten kalan) | Canlıdan ve yedekten **silinmiş** |
| Parola doğrulama | Yerel düz metin (`giris.js:56`) | **DEĞİŞMEZ** (bu görevin kapsamı dışı; K-2) |
| JSONB `rol` değişimi | Serbest (yazabilen her rol) | `isg_uyelik.rol` ile eşit olmalı |
| JSONB üzerinden yeni kullanıcı | Serbest | Reddedilir (42501) |
| Yeni kullanıcı kaynağı | JSONB dizisi | `isg_uyelik` (panel) |

---

## 5. Uygulama sırası ve ön koşullar

Sıra (belgeye işlendi: `MIGRASYON-DURUM.md` §2.2):

```
20261109 → 20261111 → 20261112 → 20261113
   → [R4 Auth İSTEMCİ geçişi tamam] → 20261114
   → [sifreAktarimi:false doğrula]  → 20261115
   → [isg_uyelik dolu + id eşleşmiş] → 20261116
```

| Betik | Zorunlu ön koşul | Sağlanmazsa |
|---|---|---|
| 20261114 | İstemci Supabase'e **Auth oturumuyla** bağlanıyor (anon anahtarıyla değil) | Bulut eşitleme durur (fail-closed); veri kaybı olmaz, çevrimdışı çalışma sürer |
| 20261115 | `bulut-kimlik.js` içinde `sifreAktarimi: false`; yerel parola yolu tek yol | Temizlik kalıcı olmaz: bir sonraki eşitleme parolayı geri yazar |
| 20261116 | `isg_uyelik` dolu + `kullanicilar[].id` = `auth.users.id` + rol/aktif hizalı | Betik `UYGULANAMAZ` diyerek durur (kilitlenme yok) |

20261114'ün kritik yan etkisi **açıkça** raporlanmalıdır: bugün uygulama
`anon` anahtarıyla çalışıyorsa, betik sonrası bulut tamamen susar. Bu bir hata
değil, tasarım gereğidir; ancak kullanıcı onayı olmadan uygulanmamalıdır.

---

## 6. Geri alma (rollback)

| Betik | Geri alma | Veri etkisi |
|---|---|---|
| 20261114 | A dosyasının §5 bloğu: politikayı `to anon using(true) with check(true)` ile yeniden kur + `grant all on table ... to anon` | Yok |
| 20261115 | Parola alanları **geri getirilemez** (bilinçli). Yedek `isg_p0b.isg_veri_p0b_yedek_20261114` de parolasızdır. | Parola alanı kalıcı olarak yok |
| 20261116 | `drop trigger` + `drop function` | Yok |

Not: 20261115 geri alınamaz çünkü düz metin parolayı geri yazmak güvenlik
açığını yeniden kurar. Kullanıcılar parolasını sıfırlar (mevcut akış:
`giris.js` ilk kurulum ekranı).

---

## 7. Test yöntemi

### 7.1 Bu görevde çalıştırılan (statik — DB yok)

```
npm run test:p0b     # test/p0b_guvenlik_test.js
npm test             # tüm zincir (P0-A dahil)
```

**Sonuç (2026-11-25):** `test:p0b` → `TÜM KONTROLLER PASS`;
`npm test` → çıkış 0, FAIL/HATA sayısı **0** (2100 satır çıktı tarandı).
`test/p0a_yetki_test.js` tek başına da çalıştırıldı: çıkış 0.

Statik test 6 grupta 47 kontrol yapar:
- **A** dosya/transaction bütünlüğü, **B** anon kapatma, **C** parola temizliği,
- **D** yetki kaynak tekliği, **E** P0-A regresyon koruması, **F** belge/rapor.

Sınırı açıktır: metin denetler, PostgreSQL davranışını **kanıtlamaz**.

### 7.2 TEST projesinde yapılması gerekenler (onay sonrası)

1. Boş bir Supabase **test** projesi aç (PROD'a dokunma).
2. `20261109 → 20261113` sırasını uygula, ardından `20261114`'ü uygula.
3. `anon` ile REST çağrısı: `GET /rest/v1/isg_veri?select=oda`
   → **beklenen: 401/403 veya boş küme** (200 + veri = FAIL).
4. `anon` ile `POST /rest/v1/isg_veri` → **beklenen: 401/403**.
5. `authenticated` (test kullanıcısı) ile SELECT/UPDATE → **beklenen: 200**
   (P0-A davranışı korundu mu?).
6. `authenticated` + `yetkili` rolüyle DELETE → **beklenen: 0 satır** (kapalı).
7. `20261115`'i uygula; `select count(*) from public.isg_veri where veri::text like '%"sifre"%'`
   → **beklenen: 0**.
8. Yedek tabloda da `sifre` olmadığını doğrula; `anon`/`authenticated` ile
   `isg_p0b` şemasına erişim → **beklenen: red**.
9. `20261116`'yı uygula. Üyelik boşsa **beklenen: `UYGULANAMAZ` hatası** ve
   trigger'ın **oluşmaması**.
10. Üyeliği doldur, tekrar uygula; `pg_trigger`'da
    `isg_veri_p0b_yetki_kaynak` görünmeli.
11. `authenticated` + `yetkili` olarak kendi `rol` alanını değiştir →
    **beklenen: `42501`**.
12. Aynı kullanıcı `isg_uyelik.rol` ile aynı değeri yazsın → **beklenen: başarılı**.
13. Geri alma provası: trigger'ı düşür, davranışın eski hâle döndüğünü gör.

Bu adımlar **bu görevde yapılmadı** (yetki/ortam yok).


---

## 8. TEST ortamı durumu ve PROD sınırı

| Soru | Yanıt |
|---|---|
| TEST Supabase projesi var mı? | **Yok / doğrulanmadı.** Depoda `supabase/config.toml`, `.env`, proje referansı bulunamadı. |
| PROD proje referansı biliniyor mu? | Bu görevde **kullanılmadı**, hiçbir bağlantı kurulmadı. |
| Bu görevde DB'ye yazıldı mı? | **Hayır.** `supabase db push`, `migration up`, SQL editörü — hiçbiri kullanılmadı. |
| Test için gereken | Boş test projesi + `service_role` (yalnız yerel, repoya yazılmaz) + test kullanıcısı |
| Test verisi | Sentetik: 1 oda, 3 kullanıcı (`sistemYoneticisi`, `yetkili`, `goruntuleyici`), 1 `isg_veri` satırı |

Proje referansının TEST mi PROD mu olduğu **asla varsayılmamalıdır**: canlıya
bağlı bir `service_role` anahtarıyla çalıştırmak geri alınamaz sonuç doğurur.
Uygulamadan önce `select current_database(), current_setting('request.jwt.claims', true)`
veya panelde proje adı **görsel olarak** doğrulanmalı, ekran görüntüsü kayda
geçirilmelidir.

---

## 9. Kullanıcı onayı gerektiren işler ve go-live engelleri

### Onay gerektiren (uygulama) işleri
1. **R4 Auth istemci geçişi**: `anon` anahtarı yerine Auth oturumu. Bu
   yapılmadan 20261114 uygulanırsa bulut eşitleme durur. Karar + zamanlama
   kullanıcıya aittir.
2. **20261114 uygulaması** ve `anon` tüketicilerinin envanteri (varsa dış
   entegrasyon/panel kırılır).
3. **20261115 uygulaması**: geri alınamaz parola silme. Öncesinde yedek ve
   bilgilendirme gerekir.
4. **20261116**: `isg_uyelik` doldurma + JSONB hizalama (veri düzeltmesi,
   ayrı onay) + uygulama.
5. `ALTER DEFAULT PRIVILEGES` düzeltmesi (K-3) ayrı bir migration olarak
   onaylanmalı.

### Go-live engelleri (bu görevden sonra da AÇIK)
- **E-1 (Kritik):** P0-B-3 kapanmadan (20261116) yetki yükseltmesi mümkündür.
  Şu an "yazabilen" bir kullanıcı JSONB'de kendini yönetici yapabilir.
- **E-2 (Kritik):** Bulutta düz metin parola duruyor. Temizlik (20261115)
  uygulanana kadar sızma riski sürer.
- **E-3 (Kritik):** `anon` tam erişim açık (20261114 uygulanmadı).
- **E-4 (Yüksek):** Parola KDF'siz karşılaştırılıyor (K-2); Auth'a geçiş
  tamamlanana kadar yerel depoda düz metin kalır.
- **E-5 (Orta):** `ALTER DEFAULT PRIVILEGES` (K-3) yeni tablolarda anon
  GRANT'ı üretebilir.

### Kalan riskler / kapsam dışı
| Kod | Risk | Durum |
|---|---|---|
| K-1 | Okuma yolu hâlâ JSONB `rol` | 20261116 yazmayı kilitler, **okumayı değiştirmez** |
| K-2 | Parola hash'lenmiyor (KDF yok) | Bu görev kapsamı dışı; Auth/`pgcrypto` işi |
| K-3 | `ALTER DEFAULT PRIVILEGES` anon GRANT'ı | Belgelendi, düzeltme ayrı migration |
| K-4 | `isg_veri` INSERT yolu trigger kapsamı dışı | Kurulum `service_role` ile yapılmalı |
| K-5 | `kurumId`/`isyerleri` değer eşitliği zorlanmıyor | Yatay genişleme tam kapalı değil |
| K-6 | Dış `anon` tüketicileri | Envanter çıkarılmadan uygulanmamalı |

---

## 10. Değişmeyenler (P0-A regresyon güvencesi)

- `isg_uye(text)` ve `isg_uye_yazar(text)` **tanımları** hiçbir betikte
  değiştirilmiyor (statik test E1).
- `isg_veri_uye_select/insert/update/delete` politikaları düşürülmüyor (E2).
- `authenticated` lehine/aleyhine hiçbir GRANT/REVOKE yok (B8).
- RLS hiçbir yerde kapatılmıyor (E4).
- DELETE kapalı kalıyor.
- Şema değişmiyor: `create table`/`alter table` yok (D8, C8).
- Veri silme yok: `drop table` / `truncate` / `delete from` yok (B9, C8).

P0-A testi (`test/p0a_yetki_test.js`) bu görevde **değiştirilmedi** ve
`npm test` zincirinde aynı yerde çalışmaya devam ediyor.

---

## Ek — Doğrulama komutları

```powershell
# yalnız statik test
npm run test:p0b

# tüm zincir (P0-A dahil)
npm test

# belirli bir betiğin tehlikeli ifade taraması (boş çıkmalı)
Select-String -Path supabase/migrations/2026111[456]_*.sql `
  -Pattern '^\s*(drop table|truncate|delete from)' -CaseSensitive:$false
```

Rapor sonu.

