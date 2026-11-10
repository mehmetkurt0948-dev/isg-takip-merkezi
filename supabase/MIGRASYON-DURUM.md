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
| `calisma/r4-v2-hazirlik` dalındaki `20261109_r4_v2_auth_rls.sql` | Bu dalda **yok**. Aynı işi (Model-2 şeması + politikalar) yapar ama farklı bölünmüşlükte; `isg_rol_normalize` semantiği farklıdır. | Bu dala **alınmamalı**; alınırsa P2/P3 ile çakışır (bkz. §5). |

## 2. Uygulama sırası

Tek doğru sıra (dosya adı sırasıyla aynıdır, ancak bağımlılık nedeniyle
açıkça yazılmıştır):

1. `20261109_r4_v2_rol_parite.sql` — saf fonksiyonlar, hiçbir tabloya bağlı değil.
2. `20261111_b3_p2_sema_onarim.sql` — tablo/sütun/kısıt/izin.
3. `20261112_b3_p3_rls_tek_model.sql` — erişim fonksiyonları + politikalar.

Sıra **bozulamaz**: `20261112` içindeki `isg_uye()` gövdesi `isg_uyelik.aktif`
ve `kurum_id` sütunlarına atıfta bulunur. `language sql` gövdeleri PostgreSQL
tarafından **oluşturma anında** doğrulanır; sütunlar yoksa betik hata verir
(sessizce zayıf bir politikaya düşmez — bu tercih edilen davranıştır).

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
