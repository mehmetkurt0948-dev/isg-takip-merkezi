-- ============================================================================
-- R22-K2 · Q-A6 — KİRACI DAĞILIMI (KOD YAZDIRMADAN, YALNIZ SAYIM)
-- Kaynak: test/R22-GUVENLIK-DENETIM-RAPORU.md EK-A (A6)
-- İnceleme: test/R22-K2-SQL-GUVENLIK-INCELEMESI.md §4.7, §7.6, §5 R5
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- GİZLİLİK RİSKİ — NEDEN EK-A A6 DEĞİŞTİRİLDİ
--   EK-A A6:  select oda, count(*) from public.isg_veri group by oda ...
--   Bu sorgu kiracı izolasyonunun TEK SIRRI olan `oda` kodlarını DÜZ METİN
--   olarak ekrana yazar. Ekran görüntüsü, pano (clipboard), CSV arşivi veya
--   repoya kopyalama yoluyla kiracı kodu SIZAR. "Yalnız sayım" denmesine rağmen
--   çıktı kiracı kimliğini içerir.
--
-- BU DOSYADAKİ SORGUNUN ÇIKTISI
--   Yalnız AGGREGATE SAYI ve BAYT toplamı üretir:
--     satir_sayisi, benzersiz_oda, gecersiz_oda, toplam_bayt
--   Hiçbir `oda` değeri, hiçbir kişisel alan, hiçbir metin döndürülmez.
--   => Çıktı paylaşılsa/arşivlense bile kiracı kimliği açığa çıkmaz.
--
-- K2-4 KARARI (uygulanmıştır)
--   · Ham CSV OLUŞTURULMAZ, arşivlenmez; ODA kodları hiçbir dosyaya yazılmaz.
--   · Bu dosya yalnız anonim özet üretir; çıktı `test/pg-sonuc-*.csv`
--     arşivine de yazılmamalıdır (bu desen .gitignore ile korunur).
--
-- OKUMA KURALI
--   · benzersiz_oda = 0  -> tablo boş (izolasyon ölçülemez, "güvenli" DEĞİL)
--   · benzersiz_oda = 1  -> tek kiracı; çok kiracılı izolasyon bu veriyle TEST EDİLEMEZ
--   · gecersiz_oda > 0   -> NULL/boş oda kodu var (politika davranışı belirsiz)
--
-- ÇALIŞTIRMA DURUMU (25.11.2026 · R22-K2.2/N6)
--   ERTELENDİ — Kullanıcı Q-A6'nın çalıştırılmasını ERTELEMİŞTİR. Bu dosyaya
--   ön kontrol eklenmesi çalıştırma izni ANLAMINA GELMEZ. Yalnız kullanıcı
--   açıkça onayladığında ve Studio başlığındaki proje adı/ref'i GÖRSEL olarak
--   teyit edildikten sonra çalıştırılır.
--
-- SINIRLAR
--   · Çalışma sırası ZORUNLUDUR: BÖLÜM 0 (ön kontrol) -> BÖLÜM 1 (sayım).
--     Ayrı ayrı çalıştırılır; ön kontrol 'EVET' değilse BÖLÜM 1 ÇALIŞTIRILMAZ
--     (`42703`/`42883` tipi hatalarla karşılaşmamak için).
--   · `btrim(oda)` metin türü bekler. `oda` metin değilse (ör. uuid, jsonb,
--     integer) sayım HATA verir; tür BÖLÜM 0'da `veri_tipi`/`uygun` ile ölçülür.
--   · Bu dosya GERÇEK İŞ VERİSİNİ okur. Yanlış projede çalıştırılırsa PROD
--     taranır (çıktı yalnız sayı olsa bile). Ortam güvencesi SQL'den DEĞİL,
--     Studio başlığının görsel teyidinden gelir.
--   · Supabase SQL Editor `postgres` rolüyle çalışır. `postgres` tablo sahibi/
--     BYPASSRLS olduğu için RLS bu oturumda ATLANIR (relforcerowsecurity=false
--     iken). Bu nedenle aşağıdaki sayılar NORMAL KULLANICILARIN GÖREBİLDİĞİ
--     satır sayısı olarak YORUMLANAMAZ; istemcinin (anon/authenticated) gördüğü
--     küme genellikle DAHA KÜÇÜKTÜR.
--   · Bu sorgu RLS DAVRANIŞINI veya KİRACI (TENANT) İZOLASYONUNU KANITLAMAZ;
--     yalnız depodaki satırların dağılımını ölçer. Satır görünürlüğü A7–A12
--     (canlı test) kapsamındadır ve ERTELENMİŞTİR.
--
-- GÜVENLİK
--   Yalnız SELECT + aggregate. Yazma/DDL/GRANT yok. Yan etkili fonksiyon yok.
--   Kişisel veri ve kiracı kodu YAZDIRMAZ.
-- ============================================================================

-- ============== BÖLÜM 0) ÖN KONTROL — ÖNCE TEK BAŞINA BUNU ÇALIŞTIRIN =====
-- (25.11.2026 · R22-K2.2/N6 — salt okunur, hata vermez, hiçbir şey yazmaz)
-- Amaç: `public.isg_veri` tablosunun ve `veri` / `oda` sütunlarının varlığını
--       ve `oda` türünün `btrim()` için uygun olup olmadığını ölçmek.
-- Kural: `uygun` = 'EVET' DEĞİL ise BÖLÜM 1 (sayım) ÇALIŞTIRILMAZ.
--        (Tablo yoksa 42P01, sütun yoksa 42703, tür uygun değilse 42883 alınırdı.)
-- Not  : to_regclass() nesne yoksa NULL döner; pg_attribute/format_type yalnız
--        katalog okur. Kullanıcı tanımlı hiçbir fonksiyon çağrılmaz.
with v as (
  select to_regclass('public.isg_veri') as oid
)
select 'tablo: public.isg_veri'   as kontrol,
       (v.oid is not null)        as mevcut,
       null::text                 as veri_tipi,
       case when v.oid is null then 'HAYIR (tablo yok)'
            else 'EVET' end       as uygun
  from v
union all
select 'sütun: oda',
       (a.attname is not null),
       format_type(a.atttypid, a.atttypmod),
       case when a.attname is null then 'HAYIR (sütun yok)'
            when a.atttypid in ('text'::regtype, 'varchar'::regtype,
                                'bpchar'::regtype, '"char"'::regtype)
              then 'EVET (metin; btrim uygun)'
            else 'HAYIR (metin değil; btrim hata verir)' end
  from v
  left join pg_attribute a
         on a.attrelid = v.oid
        and a.attname  = 'oda'
        and a.attnum   > 0
        and not a.attisdropped
union all
select 'sütun: veri',
       (a.attname is not null),
       format_type(a.atttypid, a.atttypmod),
       case when a.attname is null then 'HAYIR (sütun yok)'
            else 'EVET' end
  from v
  left join pg_attribute a
         on a.attrelid = v.oid
        and a.attname  = 'veri'
        and a.attnum   > 0
        and not a.attisdropped
 order by 1;

-- ============== BÖLÜM 1) SAYIM — YALNIZ BÖLÜM 0 'EVET' İSE =================
-- >>> BÖLÜM 1 — BÖLÜM 0'dan AYRI çalıştırılır (Studio yalnız son sonucu gösterir).
-- Çıktı kolonları: satir_sayisi, benzersiz_oda, gecersiz_oda, toplam_bayt.
-- Hiçbir `oda` değeri / kullanıcı bilgisi / iş verisi DÖNDÜRÜLMEZ.
select count(*)                                              as satir_sayisi,
       count(distinct oda)                                   as benzersiz_oda,
       count(*) filter (where oda is null or btrim(oda) = '') as gecersiz_oda,
       sum(pg_column_size(veri))                             as toplam_bayt
  from public.isg_veri;

-- ============================================================================
-- İSTEĞE BAĞLI MASKELİ ÖZET — VARSAYILAN OLARAK KAPALIDIR
-- ----------------------------------------------------------------------------
-- Aşağıdaki blok yorum satırındadır; kazara çalışmaz ve kazara kopyalanmaz.
-- Yalnız (a) birden fazla kiracı VARSA ve (b) kiracı bazında satır dağılımı
-- GERÇEKTEN gerekliyse açılır. Tam `oda` değeri yine YAZDIRILMAZ; md5'in ilk
-- 8 karakteri (geri döndürülemez parmak izi) yazdırılır.
--
-- UYARI: `oda` kısa/tahmin edilebilir ise (ör. 3-4 karakter) md5 parmak izi
--        sözlük saldırısıyla ÇÖZÜLEBİLİR. Bu nedenle varsayılan DEĞİLDİR.
--
--   select left(md5(oda), 8) as oda_parmak_izi, count(*) as satir
--     from public.isg_veri
--    group by 1
--    order by 1;
-- ============================================================================
