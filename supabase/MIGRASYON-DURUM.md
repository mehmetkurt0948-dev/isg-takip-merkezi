# Supabase migration durumu ve uygulama sırası

Bu dosya **kod içermez**; hangi betiğin uygulanacağını, hangisinin arşivde
kaldığını ve hangi sırayla çalıştırılacağını tek yerden belgeler. B3-3 (P2/P3)
kapsamında eklendi.

> Hiçbir betik bu depoda otomatik çalıştırılmaz. `supabase db push` /
> `migration up` bu belgeye göre **elle** yapılır ve yalnız yazılı onayla.

## 1. Dosya durumu

| Dosya | Durum | Uygulanır mı? |
| --- | --- | --- |
| `20261108_r4_auth_rls.sql` | R4 v1 taslağı. Eski rol sözlüğü (`sistem`,`yonetici`,`uzman`,`goruntuleyici`) ve `for all` politikası içerir. | Yalnız `20261111` ile birlikte, tek seferlik geçmiş olarak. Tek başına uygulanmamalı. |
| `20261109_r4_v2_rol_parite.sql` | **P3-a**: rol sözlüğü + `isg_rol_normalize/kanonik/yazar/taniyor`. Tabloya bağımlı değil. | Evet — ilk sırada. |
| `20261110_b3_anon_kapatma.sql` | **ARŞİV**. Model-1 (`isg_oda_sahip`, `isg_oda_uyelik`) kurar; Model-2 ile çakışır. | **HAYIR.** |
| `20261111_b3_p2_sema_onarim.sql` | **P2**: `isg_oda` + `isg_uyelik` şeması, sütun onarımı, rol CHECK onarımı, izinler, RLS. | Evet — ikinci sırada. |
| `20261112_b3_p3_rls_tek_model.sql` | **P3-b**: `isg_uye`/`isg_uye_yazar` + tek RLS politikası seti + DELETE varsayılan red. | Evet — üçüncü sırada. |
| `20261113_b3_p3a_anon_yetki_kapatma.sql` | **P3-a düzeltme**: dört `isg_rol_*` fonksiyonunda `anon` rolünün **doğrudan** EXECUTE yetkisini kaldırır (varsayılan ACL sızıntısı). Tabloya/RLS'e dokunmaz. | Evet — üçüncüden **sonra**, dördüncü sırada. |
| `20261114_p0b_a_anon_kapatma.sql` | **P0-B/a** (HAZIRLIK — UYGULANMADI): `isg_veri_anon` politikasını düşürür, `anon` rolünü `isg_veri`/`isg_uyelik`/`isg_oda` üzerinden arındırır; doğrulama kapısı ihlalde exception atar. `authenticated` izinlerine DOKUNMAZ. | Ancak R4 Auth istemci geçişi tamamlandıktan **sonra** (bkz. §2.2). |
| `20261115_p0b_b_duz_metin_sifre_temizleme.sql` | **P0-B/b** (HAZIRLIK — UYGULANMADI): `veri.kullanicilar[].sifre` alanını canlıdan ve yedekten çıkarır; `isg_p0b` şemasında (public dışı, istemciye kapalı) yedek alır. Tablo/satır silmez. | `sifreAktarimi: false` doğrulandıktan **sonra** (§2.2). |
| `20261116_p0b_c_yetki_kaynak_tekligi.sql` | **P0-B/c** (HAZIRLIK — BUGÜN UYGULANAMAZ): `isg_veri` üzerinde BEFORE UPDATE trigger; JSONB `rol`/`aktif` değişimini `isg_uyelik` ile hizalar, yeni kullanıcı eklemeyi kapatır. Üyelik verisi hazır değilse kendini durdurur. | Ancak L5/R4 Auth geçişi ve `isg_uyelik` doldurulduktan sonra (§2.2). |
| `calisma/r4-v2-hazirlik` dalındaki `20261109_r4_v2_auth_rls.sql` | Bu dalda **yok**. Aynı işi (Model-2 şeması + politikalar) yapar ama farklı bölünmüşlükte; `isg_rol_normalize` semantiği farklıdır. | Bu dala **alınmamalı**; alınırsa P2/P3 ile çakışır (bkz. §5). |

## 2. Uygulama sırası

Tek doğru sıra (dosya adı sırasıyla aynıdır, ancak bağımlılık nedeniyle
açıkça yazılmıştır):

1. `20261109_r4_v2_rol_parite.sql` — saf fonksiyonlar, hiçbir tabloya bağlı değil.
2. `20261111_b3_p2_sema_onarim.sql` — tablo/sütun/kısıt/izin.
3. `20261112_b3_p3_rls_tek_model.sql` — erişim fonksiyonları + politikalar.
4. `20261113_b3_p3a_anon_yetki_kapatma.sql` — dört `isg_rol_*` fonksiyonunda
   `anon` EXECUTE yetkisinin kapatılması. **1. adımın üzerine** çalışır
   (fonksiyonlar yoksa `has_function_privilege` hata verir → fail-loud).

Sıra **bozulamaz**: `20261112` içindeki `isg_uye()` gövdesi `isg_uyelik.aktif`
ve `kurum_id` sütunlarına atıfta bulunur. `language sql` gövdeleri PostgreSQL
tarafından **oluşturma anında** doğrulanır; sütunlar yoksa betik hata verir
(sessizce zayıf bir politikaya düşmez — bu tercih edilen davranıştır).
`20261113` sıralaması ise `20261112`den bağımsızdır (yalnız `20261109`
fonksiyonlarını hedefler); yine de "önce model, sonra yetki daraltma" okunabilirliği
için sonda tutulur.

## 2.1 P3-a düzeltmesi — `anon` fonksiyon EXECUTE yetkisi

**Bulgu (G2):** `20261109_r4_v2_rol_parite.sql` §3 yalnız `PUBLIC`ten geri alıyor:

```sql
revoke all on function public.isg_rol_normalize(text) from public;
```

Supabase'de `postgres` rolü adına tanımlı **varsayılan yetkiler**
(`pg_default_acl`: `postgres / public / function`) her yeni fonksiyona `anon`
için **doğrudan** `anon=X` yazar. `from public` bu satırı kaldırmaz; `anon`
yetkiyi artık `PUBLIC` üzerinden değil **kendi adına** tutar. Sonuç: dört
`isg_rol_*` fonksiyonu `anon` anahtarıyla çalıştırılabilir durumda kalır.

**Düzeltme dosyası:** `20261113_b3_p3a_anon_yetki_kapatma.sql`

- Yalnız dört fonksiyonun `anon` üzerindeki **doğrudan** yetkisini `revoke all`
  ile kaldırır; `authenticated` + `service_role` yetkileri **açıkça** yeniden
  verilir (korunur), `PUBLIC`e yetki **verilmez**.
- Kapandığının kanıtı aynı transaction içinde `has_function_privilege('anon', …)`
  ile 4/4 sorulur; yetki kalmışsa `raise exception` → `commit`e ulaşılmaz,
  transaction'ın tamamı geri alınır (fail-closed).
- Fonksiyon gövdesi/parametre/dönüş türü/`security definer`/`search_path`,
  tablo, indeks, RLS politikası ve rol üyeliği **değiştirilmez**.

**Doğrulandı (test projesinde, kullanıcı tarafından):**

- V-2/V-3: dört fonksiyonda `anon = true`, ACL'de doğrudan `anon=X/postgres`.
- Ö-2: üyelik grafiği temiz → `revoke … from anon` **etkilidir**, sessiz
  başarısızlık yok.
- Ö-3: kök neden `postgres / public / function` varsayılan ACL'de `anon=X`.
- Ö-5: depodaki 195 dosyada `supabase-js` / `createClient` / `rpc` çağrısı yok;
  istemci bu dört fonksiyonu RPC ile çağırmıyor → istemci kırılma riski yok.

**Bilinçli kapsam dışı (açık risk):**

1. `ALTER DEFAULT PRIVILEGES` **değiştirilmedi**: bundan sonra oluşturulacak
   fonksiyonlara `anon` yine otomatik EXECUTE alacaktır. Kalıcı çözüm ayrı
   aşamadır.
2. Depo dışı bir tüketici (mobil uygulama vb.) `anon` anahtarıyla bu
   fonksiyonları çağırıyorsa o akış kırılır; depo içinde böyle bir çağrı yok.
   Doğrulama Supabase Logs → `/rpc/isg_rol_` isteklerine bakılarak yapılabilir.
3. `isg_veri_anon` politikası ve `anon` rolünün **tablo** izinleri
   değiştirilmedi: B3 tablo açığı bu betikten sonra da açıktır. Bu dosya
   yalnız fonksiyon EXECUTE sızıntısını kapatır.

## 2.2 P0-B kesimi — sıra ve ön koşullar (HAZIRLIK, UYGULANMADI)

P0-B üç betiği **bugün uygulanamaz**; sıraya ancak ön koşulları sağlandığında
girer. Hiçbiri `authenticated` politikalarını değiştirmez (P0-A davranışı korunur).

1. `20261114_p0b_a_anon_kapatma.sql`
   - Ön koşul: uygulamanın Supabase istemcisi **Auth oturumu** ile çalışıyor
     olmalı (R4 istemci geçişi). Aksi hâlde `anon` anahtarıyla yapılan bulut
     eşitleme **durur** (fail-closed). Karar kullanıcıya aittir.
2. `20261115_p0b_b_duz_metin_sifre_temizleme.sql`
   - Ön koşul: `sifreAktarimi: false` (parola artık buluta yazılmıyor) ve
     yerel parola yolunun tek yol olduğu doğrulanmış olmalı.
3. `20261116_p0b_c_yetki_kaynak_tekligi.sql`
   - Ön koşul: `isg_uyelik` dolu, `kullanicilar[].id` = `auth.users.id` eşleşmiş,
     JSONB rol/aktif değerleri `isg_uyelik` ile hizalı. Sağlanmazsa betik
     kendini durdurur (`UYGULANAMAZ`), uygulama kilitlenmez.

Planlanan sıra: `… → 20261113 → (R4 istemci geçişi) → 20261114 → 20261115
→ 20261116`. `20261116` en sona kalır çünkü veri modeli hazırlığına bağlıdır.

Statik test: `npm run test:p0b` (`test/p0b_guvenlik_test.js`). Ayrıntı ve
kalan riskler: `test/P0B-GUVENLIK-VE-TEST-HAZIRLIK-RAPORU.md`.

## 3. İki senaryo (hangisinin gerçek olduğu VARSAYILMAZ)

### Senaryo G1 — `20261108` daha önce uygulanmış
- Tablo vardır; `kurum_id`, `aktif`, `guncelleme`, `olusturan` sütunları **yoktur**.
- Rol CHECK kısıtı eski sözlüktedir; `yetkili`/`sistemYoneticisi`/`osgbMuduru`
  yazılamaz, `sistem`/`uzman` yazılabilir.
- `20261111` devreye girer: `alter table ... add column if not exists`,
  eski rol kısıtını düşürüp `isg_uyelik_rol_kanonik` kısıtını **NOT VALID**
  olarak ekler.
- Mevcut satırlar `aktif = NULL` kalır → **pasif** sayılır (fail-closed).
  Bu bilinçlidir: mevcut üyeleri toplu "aktif" yapmak yetki genişletmesi olur.
  Karar kullanıcı bazlı verilir (`20261111` §9.D).

### Senaryo G2 — Hiçbir R4 betiği uygulanmamış
- `20261111` `create table if not exists` ile tam şemayı kurar (kısıt VALID).
- Onarım blokları no-op olur.

Her iki senaryoda da betikler **ikinci kez** çalıştırılabilir olmalıdır; bu
`test/sema_rls_test.js` içinde statik olarak denetlenir.

## 4. `20261110_b3_anon_kapatma.sql` neden uygulanmıyor

- Model-1 tabloları (`isg_oda_sahip`, `isg_oda_uyelik`) oluşturur; Model-2
  (`isg_oda`, `isg_uyelik`) ile **iki ayrı yetki modeli** doğar.
- Tek başına uygulanamaz: `isg_veri` üzerinde `enable row level security`
  çağrısı yok, `authenticated` rolüne tablo izni vermiyor.
- İçindeki `isg_veri_uyelik_sec/yaz/guncelle` politikaları `isg_veri_anon`
  politikasını kaldırmadığı için permissive OR birleşimi anon açığını açık
  bırakır (dosya kendi `revoke` adımını içerse bile diğer politikalar kalır).

Karar: dosya **yerinde bırakılır** (silinmez, taşınmaz, yeniden
adlandırılmaz — CLI onu uygulanabilir migration sanmasın diye adı ve konumu
korunur) ve uygulanmaması bu belgeyle kayda geçirilir. `20261112` §6, dosya
bilinmeyen bir geçmişte uygulanmışsa Model-1 tablolarının **istemci erişimini
kapatır** (tabloları silmez).

## 5. R4 v2 dalı ile ilişki

`calisma/r4-v2-hazirlik` dalındaki `20261109_r4_v2_auth_rls.sql`:

- Aynı tabloları ve aynı politika adlarının bir kısmını üretir
  (`isg_veri_uye_select/insert/update/delete`). `20261112` bu adları
  **düşürür**, dolayısıyla iki dosya aynı veritabanında çakışır.
- `isg_rol_normalize()` fonksiyonunu **farklı semantikle** tanımlar
  (kanonik rol döndürür). Bu dalda `isg_rol_normalize()` **arama anahtarı**
  döndürür; kanonik rol `isg_rol_kanonik()` fonksiyonundadır. Aynı imza, iki
  farklı sözleşme → ikisi birlikte uygulanmamalıdır.
- Bu nedenle v2 dosyası bu dala alınacaksa, P2/P3 ile **birleştirilerek**
  (fonksiyon/politika bölümleri çıkarılarak) alınmalıdır.

## 6. Eski rol envanteri (P2 §4.3)

Kod tabanında `sistem` / `uzman` **rol** olarak geçmiyor:

| Yer | Alan | Değer | Değerlendirme |
| --- | --- | --- | --- |
| `supabase/migrations/20261108_r4_auth_rls.sql:22` | `isg_uyelik.rol` CHECK | `'sistem','yonetici','uzman','goruntuleyici'` | **Tek gerçek kaynak.** `20261111` bu kısıtı kanonik sözlükle değiştirir. |
| `assets/js/depo.js:345`, `depo.js:356` | `ISG.RISK_ROLLERI`, `ISG.ACIL_ROLLERI` içindeki `id: 'uzman'` | görev/risk grubu kimliği | **Rol değil.** Acil durum ve risk ekipleri listesi; `isg_uyelik.rol` ile ilgisi yok. |
| `assets/js/yetki.js` `ROLLER` / `ROL_ESLEME` | uygulama rolleri | `sistemYoneticisi, yonetici, osgbMuduru, yetkili, goruntuleyici` | Kanonik sözlük. `sistem`/`uzman` **bilinçli olarak eşlenmez**. |

Sonuçlar:

- İstemci hiçbir yerde `rol: 'sistem'` veya `rol: 'uzman'` **yazmıyor**
  (`kullaniciKaydet` çağrıları kanonik kimlik veya Türkçe ad kullanıyor).
- Dolayısıyla eski kodlar yalnızca `isg_uyelik` tablosuna **elle/panelden**
  girilmiş satırlarda bulunabilir. Bu satırların gerçek sayısı yalnız canlı
  veritabanında `20261111` §8.1 sorgusuyla öğrenilebilir (bu görevde
  bağlanılmadı).
- Yetki yükseltme riski: `sistem → sistemYoneticisi` ve `uzman → yetkili`
  eşlemeleri yetki **büyütür**. Bu yüzden `isg_rol_kanonik()` bu iki değeri
  tanımaz ve `goruntuleyici` döndürür (fail-closed). Dönüşüm yalnız açık
  onayla, kullanıcı bazlı yapılır (`20261111` §9.B).
- Karar gerektiren dönüşümler: (a) `sistem` taşıyan satırların hangi kullanıcı
  olduğu, (b) `uzman` satırlarının `yetkili` mi `goruntuleyici` mi olacağı,
  (c) `aktif = NULL` kalan satırların hangilerinin açılacağı.

## 7. Doğrulama ve test

- Statik denetim: `npm run test:sema` (`test/sema_rls_test.js`). PostgreSQL
  gerektirmez; SQL metnini ve politikaları denetler.
- P0-B statik denetimi: `npm run test:p0b` (`test/p0b_guvenlik_test.js`) —
  anon kapatma, düz metin parola temizliği ve yetki kaynak tekliği betiklerini
  "tehlikeli ifade yok / beklenen koruma var" ekseninde denetler.
- Rol paritesi: `npm run test:parite` (`test/rolparite_test.js`) — U-7/U-15.
- **Gerçek PostgreSQL doğrulaması yapılmadı.** Test Supabase projesi yok.
  Aşağıdakiler ancak canlıya yakın bir projede doğrulanabilir:
  CHECK kısıtının gerçekten reddettiği, RLS'in pasif üyeyi engellediği,
  `for all` politikası kalmadığı, `authenticated`ın DELETE yapamadığı.
  Bu maddeler raporda "doğrulanmadı" olarak işaretlenmiştir.

## 8. Açık kararlar (B3-2 → B3-3 devri)

1. Anon erişiminin salt okunur yapılması/kapatılması: ayrı aşama (B′/B).
2. `aktif = NULL` kalan üyelerin açılması: kullanıcı bazlı operasyon kararı.
3. Eski rol kodlarının dönüşüm yönü: daraltma (önerilen) veya onaylı yükseltme.
4. DELETE politikasının açılıp açılmayacağı: şu an **kapalı**; iş kararı bekliyor.
