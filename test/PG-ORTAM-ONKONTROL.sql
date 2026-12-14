-- İSG Takip Merkezi — B3-3 / GERÇEK PostgreSQL ÖN KONTROL BETİĞİ
-- DURUM: HAZIRLIK. Bu dosya HİÇBİR ORTAMDA ÇALIŞTIRILMAMIŞTIR.
--
-- AMAÇ
--   test/GERCEK-PG-TEST-PLANI.md §2'deki ön koşulların test Supabase projesinde
--   (Project Ref: ihvlgjdibgurtfmcxhbu) gerçekten sağlanıp sağlanmadığını
--   YALNIZ OKUYARAK tespit etmek. Migration çalıştırmaz, veri yazmaz,
--   hiçbir nesne tanımlamaz/değiştirmez.
--
-- KULLANIM
--   1) Supabase Studio → SQL Editor, proje: "isg takip test" (ihvlgjdibgurtfmcxhbu)
--   2) BÖLÜM 1–11 hatasız çalışır (boş projede de). ANCAK Supabase SQL Editor
--      yalnız SON sorgunun sonuç kümesini gösterir: bölümleri TEK TEK
--      çalıştırıp her çıktıyı kaydedin. Hepsini birden çalıştırmak hata
--      vermez, fakat BÖLÜM 1–10 çıktısı ekranda GÖRÜNMEZ.
--   3) BÖLÜM 12 (TAM SAYIM) ayrı çalıştırılır. 12.1 YALNIZ public.isg_veri'yi
--      sayar (P-2a: bu tablo başlangıçta VAR ve BOŞ olmalıdır). Diğer bloklar
--      yalnız ilgili tablo mevcutsa anlamlıdır; tablo yoksa 42P01 hatası verir
--      (bilinçli olarak yorumda tutuldu).
--   4) Sonuçlar test/pg-sonuc-<tarih>.txt dosyasına kopyalanır
--      (parola/JWT/anahtar YAZILMAZ).
--
-- CANLI PROJE YASAĞI
--   Bu betik liosxpgtdbtpharkirmt (canlı) projesinde ÇALIŞTIRILMAZ.
--
-- BEKLENEN BAŞLANGIÇ DURUMU (test projesi; şema genel olarak boş — isg_veri istisnası)
--   · public.isg_veri    : VAR — migration DIŞI, kullanıcı onaylı MANUEL kurulum
--                          (kaynak: KURULUM-BULUT.md:52-59; D-2-C-4-2 K-1/K-2)
--                          Beklenen: BOŞ (0 satır) + RLS AÇIK → P-2a
--   · public.isg_oda     : YOK (henüz migration uygulanmadı — 20261111 kurar)
--   · public.isg_uyelik  : YOK (henüz migration uygulanmadı — 20261108/20261111)
--   · auth.users                             : VAR (Supabase varsayılanı)
--   · public.* rol fonksiyonları              : YOK
--   · auth.users satır sayısı                 : 0 veya yalnız sentetik hesaplar
--   Bir sonraki adımda uygulanacak sıra:
--     20261109 → 20261111 → 20261112 (bkz. supabase/MIGRASYON-DURUM.md §2)
--
-- NOT: Bu dosyada yalnız SELECT vardır. Yazma/DDL/izin komutu BULUNMAZ.

-- ======================= BÖLÜM 1) SÜRÜM VE OTURUM ==========================
select current_database()                    as veritabani,
       current_user                          as bagli_kullanici,
       current_setting('server_version')     as sunucu_surumu,
       current_setting('server_version_num') as sunucu_surum_no,
       version()                             as tam_surum,
       now()                                 as sorgu_zamani;

-- ======================= BÖLÜM 2) ŞEMALAR ==================================
-- Beklenen: auth, extensions, graphql, graphql_public, information_schema,
--           pg_catalog, pg_toast, public, realtime, storage, vault
-- public DIŞINDA iş şeması varsa (ör. isg) burada görünür; migration'lar
-- yalnız public varsayar.
select n.nspname                     as sema,
       pg_get_userbyid(n.nspowner)   as sahip
  from pg_namespace n
 where n.nspname not like 'pg\_%'
   and n.nspname <> 'information_schema'
 order by n.nspname;

-- ======================= BÖLÜM 3) NESNE VARLIĞI ============================
-- mevcut = false ise ilgili migration'ın ön koşulu HENÜZ karşılanmamıştır.
--   public.isg_veri     : VAR — migration DIŞI manuel kurulum (kaynak:
--                         KURULUM-BULUT.md:52-59; D-2-C-4-2 K-1/K-2).
--                         20261112'nin zorunlu ön koşulu (politika bölümü bu
--                         tabloya dokunur). supabase/migrations/ içinde
--                         isg_veri CREATE TABLE'ı YOKTUR → tabloyu migration
--                         KURMAZ; manuel kurulmuş olması gerekir.
--                         Ayrı konu: PLAN-R4-SUPABASE.md'de §2.4 YOKTUR → o
--                         atıf GEÇERSİZdir ve manuel kurulum kararından
--                         BAĞIMSIZDIR (T-6).
--   public.isg_oda      : 20261111 kurar.
--   public.isg_uyelik   : 20261108 veya 20261111 kurar.
--   auth.users          : Supabase'de her zaman vardır; yoksa yanlış ortam.
--   isg_oda_sahip / _uyelik : Model-1 kalıntısı (20261110 uygulanmışsa var).
--
-- NOT (T-6): İki konu AYRIDIR, birbirine karıştırılmamalıdır:
--   (a) MANUEL KURULUM KARARI kayıtlıdır → KURULUM-BULUT.md:52-59
--       (create table if not exists + enable row level security) ve
--       D-2-C-4-2 K-1/K-2. supabase/migrations/ içinde CREATE TABLE yoktur →
--       kurulum migration dışıdır.
--   (b) PLAN-R4-SUPABASE.md'de §2.4 YOKTUR → o atıf GEÇERSİZdir.
--   Aşağıdaki SELECT'teki `beklenen` string sabiti P-2a ile uyumludur; gerçek
--   VAR/YOK değeri to_regclass() ile ÖLÇÜLÜR (sabit metin kanıt değildir).
select v.ad                                as nesne,
       to_regclass(v.ad)                   as regclass,
       (to_regclass(v.ad) is not null)     as mevcut,
       v.beklenen                          as beklenen
  from (values
          ('public.isg_veri',    'VAR (0 satır beklenir — P-2a)'),
          ('public.isg_oda',     'YOK'),
          ('public.isg_uyelik',  'YOK'),
          ('auth.users',         'VAR'),
          ('public.isg_oda_sahip',  'YOK'),
          ('public.isg_oda_uyelik', 'YOK')
       ) as v(ad, beklenen)
 order by v.ad;

-- ======================= BÖLÜM 4) KOLONLAR =================================
-- Beklenen (migration SONRASI, 20261111_b3_p2_sema_onarim.sql
--   1) ODA SİCİLİ (Model-2), 2) ÜYELİK TABLOSU (Model-2),
--   3) SÜTUN ONARIMI (G1)):
--   isg_veri   : oda text, veri jsonb, guncelleme timestamptz
--   isg_oda    : oda text, kurum_id text, olusturma timestamptz, kurum_degisim timestamptz
--   isg_uyelik : oda text, kullanici_id uuid, eposta text, rol text, kurum_id text,
--                aktif boolean, olusturma timestamptz, guncelleme timestamptz,
--                olusturan uuid
-- G1 senaryosunda (20261108 uygulanmış) kurum_id/aktif/guncelleme/olusturan
-- sütunları BAŞLANGIÇTA YOKTUR; bu ön kontrol o farkı görünür kılar.
select c.table_schema            as sema,
       c.table_name              as tablo,
       c.ordinal_position        as sira,
       c.column_name             as kolon,
       c.data_type               as veri_tipi,
       c.udt_name                as udt,
       c.is_nullable             as null_olabilir,
       c.column_default          as varsayilan
  from information_schema.columns c
 where (c.table_schema = 'public'
        and c.table_name in ('isg_veri', 'isg_oda', 'isg_uyelik'))
    or (c.table_schema = 'auth'
        and c.table_name = 'users'
        and c.column_name in ('id', 'email', 'created_at', 'email_confirmed_at'))
 order by c.table_schema, c.table_name, c.ordinal_position;

-- ======================= BÖLÜM 5) KISITLAR ================================
-- tur: c = CHECK, f = FOREIGN KEY, p = PRIMARY KEY, u = UNIQUE, x = EXCLUDE
-- dogrulanmis = false  →  kısıt NOT VALID (eski satırlar denetlenmemiş)
-- Beklenen (migration sonrası):
--   isg_veri   : PK (oda)
--   isg_oda    : PK (oda)
--   isg_uyelik : PK (oda, kullanici_id) + isg_uyelik_rol_kanonik (c) +
--                isg_uyelik_eposta_bicim (c) + kullanici_id → auth.users(id)
--                (f, ON DELETE CASCADE)
-- G1'de iki CHECK kısıtı NOT VALID (false) olur; G2'de tanım anında VALID olur.
select con.conrelid::regclass              as tablo,
       con.conname                         as kisit_adi,
       con.contype                         as tur,
       con.convalidated                    as dogrulanmis,
       pg_get_constraintdef(con.oid)       as tanim
  from pg_constraint con
 where con.conrelid in (
         to_regclass('public.isg_veri'),
         to_regclass('public.isg_oda'),
         to_regclass('public.isg_uyelik')
       )
 order by con.conrelid::regclass::text, con.contype, con.conname;

-- ======================= BÖLÜM 6) İNDEKSLER ================================
-- Beklenen (kaynak: 20261111_b3_p2_sema_onarim.sql 5) İNDEKSLER):
--                         isg_uyelik_kullanici_idx (kullanici_id),
--                         isg_uyelik_oda_aktif_idx (oda, aktif)
select i.schemaname   as sema,
       i.tablename    as tablo,
       i.indexname    as indeks,
       i.indexdef     as tanim
  from pg_indexes i
 where i.schemaname = 'public'
   and i.tablename in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by i.tablename, i.indexname;

-- ======================= BÖLÜM 7) RLS DURUMU ===============================
-- Beklenen:
--   isg_veri            : rls_acik = true BAŞLANGIÇTA DA (manuel kurulum
--                         KURULUM-BULUT.md:58 ile RLS açar) → P-2a.
--   isg_oda / isg_uyelik: rls_acik = true beklentisi MIGRATION SONRASI
--                         geçerlidir (20261111 / 20261112).
-- isg_oda'da politika YOKTUR (RLS açık + politika yok = erişim yok).
select cl.relname                        as tablo,
       cl.relrowsecurity                 as rls_acik,
       cl.relforcerowsecurity            as rls_zorunlu,
       cl.reltuples::bigint              as tahmini_satir,
       pg_get_userbyid(cl.relowner)      as sahip
  from pg_class cl
  join pg_namespace n on n.oid = cl.relnamespace
 where n.nspname = 'public'
   and cl.relname in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by cl.relname;

-- ======================= BÖLÜM 8) POLİTİKALAR ==============================
-- Beklenen (migration sonrası, PG2/PG3):
--   isg_veri   : isg_veri_uye_oku (SELECT, authenticated),
--                isg_veri_uye_ekle (INSERT, authenticated),
--                isg_veri_uye_guncelle (UPDATE, authenticated),
--                isg_veri_anon (ALL, anon)  ← BİLİNEN AÇIK, BİLİNÇLİ KARAR
--   isg_uyelik : isg_uyelik_kendi (SELECT, authenticated)
--   isg_oda    : politika YOK
-- Aşağıdaki adlar GÖRÜNMEMELİDİR (P3-b düşürmüş olmalı):
--   isg_veri_uye, isg_veri_uye_yaz, isg_veri_uye_select, isg_veri_uye_insert,
--   isg_veri_uye_update, isg_veri_uye_delete, isg_veri_uyelik_sec,
--   isg_veri_uyelik_yaz, isg_veri_uyelik_guncelle
select p.tablename     as tablo,
       p.policyname    as politika,
       p.permissive    as tur_birlesim,
       p.roles         as roller,
       p.cmd           as komut,
       p.qual          as kosul_using,
       p.with_check    as kosul_with_check
  from pg_policies p
 where p.schemaname = 'public'
   and p.tablename in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by p.tablename, p.cmd, p.policyname;

-- ======================= BÖLÜM 9) FONKSİYONLAR =============================
-- Beklenen (migration sonrası): 6 fonksiyon.
--   security_definer = true      : isg_uye, isg_uye_yazar
--   ayarlar içinde search_path   : altısında da boş şema sabitlenmiş olmalı
select pr.proname                                  as fonksiyon,
       pg_get_function_identity_arguments(pr.oid)  as argumanlar,
       pr.prosecdef                                as security_definer,
       case pr.provolatile
         when 'i' then 'immutable'
         when 's' then 'stable'
         when 'v' then 'volatile'
       end                                         as volatilite,
       coalesce(array_to_string(pr.proconfig, ', '), '(ayar yok)') as ayarlar,
       pg_get_userbyid(pr.proowner)                as sahip
  from pg_proc pr
  join pg_namespace n on n.oid = pr.pronamespace
 where n.nspname = 'public'
   and pr.proname in ('isg_uye', 'isg_uye_yazar',
                      'isg_rol_normalize', 'isg_rol_kanonik',
                      'isg_rol_yazar', 'isg_rol_taniyor')
 order by pr.proname;

-- ======================= BÖLÜM 10) TABLO İZİNLERİ ==========================
-- Kaynak (T-6): 20261112_b3_p3_rls_tek_model.sql 5) TABLO İZİNLERİ.
-- Beklenen (migration sonrası):
--   isg_veri   : authenticated → SELECT, INSERT, UPDATE (silme izni YOK)
--                service_role  → tümü
--                anon          → BİLİNEN AÇIK (anon kesimi ayrı aşama)
--   isg_uyelik : authenticated → yalnız SELECT
--   isg_oda    : yalnız service_role
select g.table_name     as tablo,
       g.grantee        as rol,
       g.privilege_type as izin
  from information_schema.role_table_grants g
 where g.table_schema = 'public'
   and g.table_name in ('isg_veri', 'isg_oda', 'isg_uyelik')
   and g.grantee in ('anon', 'authenticated', 'service_role')
 order by g.table_name, g.grantee, g.privilege_type;

-- ======================= BÖLÜM 11) YAKLAŞIK SAYIMLAR =======================
-- Bu bölüm tablo YOKKEN de hatasız döner (pg_stat_user_tables boş küme verir).
-- n_live_tup tahminîdir; ANALYZE görmemiş tabloda 0 görünebilir.
-- TAM sayım için BÖLÜM 12'yi ayrı çalıştırın.
select s.relname          as tablo,
       s.n_live_tup       as tahmini_canli_satir,
       s.n_tup_ins        as toplam_eklenen,
       s.n_tup_upd        as toplam_degisen,
       s.n_tup_del        as toplam_silinen,
       s.last_analyze     as son_analyze,
       s.last_autoanalyze as son_otomatik_analyze
  from pg_stat_user_tables s
 where s.schemaname = 'public'
   and s.relname in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by s.relname;

-- auth.users her zaman vardır; TAM sayım güvenlidir.
-- Gerçek e-posta listesi YAZDIRILMAZ (gizlilik); yalnız sentetik sayısı görünür.
select count(*)                                                 as auth_kullanici_sayisi,
       count(*) filter (where u.email like '%@test.local')      as sentetik_test_local,
       count(*) filter (where u.email_confirmed_at is not null) as eposta_dogrulanmis
  from auth.users u;

-- ======================= BÖLÜM 12) TAM SAYIM (AYRI ÇALIŞTIR) ===============
-- UYARI: 12.1 dışındaki bloklar yalnız ilgili tablo(lar) MEVCUTKEN çalıştırılmalıdır.
-- BÖLÜM 3'te mevcut = false ise o blokları ATLAYIN (tablo yoksa 42P01 hatası verir).
-- 12.1 yalnız public.isg_veri'yi sayar: P-2a gereği bu tablo başlangıçta VAR olmalıdır.
--
-- 12.1 Satır sayısı — YALNIZ public.isg_veri (P-2a: 0 satır beklenir)
--      Dönen tek değer satır SAYISIDIR; sağlık verisi içeriği seçilmez/gösterilmez.
select 'isg_veri' as tablo, count(*) as satir from public.isg_veri;
--
-- isg_oda ve isg_uyelik başlangıçta YOKTUR → sayımları yalnız migration
-- uygulandıktan sonra (tablolar mevcutken) açılmalıdır:
-- select 'isg_oda', count(*) from public.isg_oda
-- union all
-- select 'isg_uyelik', count(*) from public.isg_uyelik
-- order by tablo;
--
-- 12.2 Oda sicili (kurum eşleşmesi denetiminin girdisi)
-- select oda, kurum_id, olusturma, kurum_degisim
--   from public.isg_oda
--  order by oda
--  limit 50;
--
-- 12.3 Rol ve aktiflik dağılımı (kanonik olmayan roller burada görünür)
-- select rol, aktif, count(*) as adet
--   from public.isg_uyelik
--  group by rol, aktif
--  order by rol, aktif;
--
-- 12.4 Kanonik olmayan roller (kaynak: 20261111_b3_p2_sema_onarim.sql
--      8) ESKİ ROL ENVANTERİ → 8.1 "Kanonik olmayan roller (tablo + frekans)")
-- select rol, count(*) as adet
--   from public.isg_uyelik
--  where rol not in ('sistemYoneticisi', 'yonetici', 'osgbMuduru',
--                    'yetkili', 'goruntuleyici')
--  group by rol
--  order by adet desc;
--
-- 12.5 Oda bazlı veri satırları (isg_veri şeması: oda, veri, guncelleme)
-- select oda, count(*) as satir, max(guncelleme) as son_degisim
--   from public.isg_veri
--  group by oda
--  order by oda;
--
-- 12.6 Kurum uyuşmazlığı (erişim ALMAYAN satırlar; kaynak:
--      20261111_b3_p2_sema_onarim.sql 8) ESKİ ROL ENVANTERİ →
--      8.4 "Kurum eşleşmesi denetimi (uyuşmayan satırlar erişim ALMAZ)")
-- select m.oda, m.kullanici_id, m.rol, m.kurum_id, o.kurum_id as oda_kurum
--   from public.isg_uyelik m
--   left join public.isg_oda o on o.oda = m.oda
--  where o.kurum_id is not null
--    and (m.kurum_id is null or m.kurum_id <> o.kurum_id);

-- ======================= YORUM KILAVUZU ====================================
-- Çıktıyı yorumlarken bakılacak eşleşmeler:
--
--   BÖLÜM 3  auth.users mevcut değil     → YANLIŞ ORTAM, dur.
--   BÖLÜM 3  isg_veri yok                → NORMAL BAŞLANGIÇ DEĞİLDİR. Beklenen:
--                                          tablo VAR (migration dışı MANUEL
--                                          kurulum — KURULUM-BULUT.md:52-59;
--                                          D-2-C-4-2 K-1/K-2) + RLS AÇIK.
--                                          Yoksa P-2a SAĞLANMADI olarak
--                                          işaretlenir ve inceleme DURDURULUR;
--                                          20261112 politika bölümü hata verir.
--   BÖLÜM 4  isg_uyelik.kullanici_id yok → 20261111_b3_p2_sema_onarim.sql
--                                          0) ÖN KOŞULLAR koşulu sağlanmazsa
--                                          açık hata verir (P2 durur).
--   BÖLÜM 4  kurum_id/aktif yok          → G1 senaryosu (20261111 onarır).
--   BÖLÜM 5  dogrulanmis = false         → NOT VALID; PG8.4 beklentisiyle uyumlu.
--   BÖLÜM 5  f kısıtı (auth.users) yok   → FK bağımlılığı kurulmamış; PG8.1
--                                          "başarılı ekleme" beklentisi geçersiz.
--   BÖLÜM 7  isg_veri rls_acik = false   → P-2a SAĞLANMADI: manuel kurulum adımı
--                                          (KURULUM-BULUT.md:58) eksik → dur.
--   BÖLÜM 7  oda/üyelik rls_acik = false → 20261111/20261112 uygulanmamış.
--   BÖLÜM 8  isg_veri_anon yok           → PG9 "anon AÇIK" senaryosu KURULAMAZ.
--                                          Bu betik politika OLUŞTURMAZ/DEĞİŞTİRMEZ
--                                          (P-2c: mevcut durum yalnız kaydedilir);
--                                          PG9'un UPDATE yazma adımı ayrı yazılı
--                                          onay gerektirir (P-7 kapsamı DIŞINDA).
--   BÖLÜM 8  eski `for all` politikası var → PG3 FAIL; daraltma GÜVENİLİR DEĞİL.
--   BÖLÜM 10 authenticated'da silme izni → mevcut izin durumu KAYDEDİLİR (P-2c).
--                                          Bu bir BAŞLANGIÇ KAPISI DEĞİLDİR;
--                                          hedef davranış (authenticated'da
--                                          DELETE izni YOK) MIGRATION SONRASI
--                                          ayrıca doğrulanır (PG7).
--   BÖLÜM 11 auth_kullanici_sayisi = 0   → sentetik Auth kullanıcıları
--                                          oluşturulmamış (PLAN-R4-SUPABASE.md
--                                          §3 "Aşamalar" / "Aşama 0 — Envanter
--                                          ve bayraklama (yalnız okuma)").
--
-- BU BETİK HİÇBİR ŞEYİ DEĞİŞTİRMEZ: yalnız okur. Çıktısı bir sonraki
-- kontrollü adıma (migration uygulaması) giriş kapısıdır.
