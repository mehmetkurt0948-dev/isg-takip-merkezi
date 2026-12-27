-- TASLAK: UYGULANMADI. 01→04 sonrası Supabase SQL Editor’de yalnız doğrulama amaçlı çalıştırılır.
--
-- P0-B.5b — DOĞRULAMA SORGULARI (salt okunur)
-- =============================================================================
-- AMAÇ      : `supabase/pilot/01..04` paketi BOŞ bir Supabase projesine
--             uygulandıktan SONRA "gerçekten istendiği gibi kuruldu mu?"
--             sorusunu yanıtlar. Kurulum YAPMAZ, yetki DEĞİŞTİRMEZ, satır
--             YAZMAZ; yalnız katalog okur.
-- DURUM     : TASLAK — UYGULANMADI. Bu dosya hiçbir veritabanında
--             çalıştırılmadı; bu turda DB/Supabase bağlantısı kurulmadı.
-- KULLANIM  : 01 → 02 → 03 → 04 sırayla uygulandıktan sonra Supabase SQL
--             Editor'de TEK SEFERDE çalıştırılır. En alttaki 7. bölüm 9 satırlık
--             özet tabloyu döndürür: kod | kontrol | sonuc (PASS/FAIL) | detay.
-- GÜVENLİK  : Betiğin tamamı `begin transaction read only;` içinde koşar ve
--             `rollback;` ile biter. Read-only transaction yazma komutlarını
--             PostgreSQL'in kendisinde engeller; `rollback` ikinci güvencedir.
--             Geçici tablo oluşturulmaz, ayar/nesne/satır bırakılmaz.
-- VERİ      : Yalnız katalog görünümleri okunur (pg_class, pg_namespace,
--             pg_proc, pg_trigger, pg_default_acl, pg_roles,
--             information_schema.role_table_grants). HİÇBİR tablo satırı
--             okunmaz → sağlık verisi, kişisel veri, anahtar veya proje kimliği
--             betikte ve çıktıda yer almaz.
-- ÖN KOŞUL  : `anon`, `authenticated` ve `postgres` rolleri Supabase tarafından
--             sağlanır. Roller yoksa `has_*_privilege` çağrıları hata verir;
--             bu durumda 01..04 de uygulanamaz.
-- =============================================================================
-- KAPSAM (görev maddeleri = özet tablo kodları; P0-B.5c ile 6 → 9 kontrol):
--   (a) 7 beklenen tablonun varlığı + tamamında relrowsecurity = true VE
--       relforcerowsecurity = true                          → bölüm 1 ve 7
--   (b) anon ve PUBLIC'in public şema/tablo/sequence/function yetkilerinin 0
--       olması (has_schema_privilege, role_table_grants) + `postgres` rolüne
--       ait `pg_default_acl` kayıtlarında PUBLIC/anon/authenticated 0
--       (01 §4.3 kapsamıyla birebir hizalı; §2.5a)          → bölüm 2 ve 7
--   (c) 5 kilit trigger fonksiyonunun TAMAMINDA istemci (anon/PUBLIC/
--       authenticated) EXECUTE yok + isg_denetim_iz_degismez prosecdef = false
--       (INVOKER) (01..04 §8.1(3) kapsamıyla hizalı)        → bölüm 3 ve 7
--   (d) eski isg_uyelik_korumasi_tetik / isg_uyelik_korumasi() artığı YOK
--                                                           → bölüm 4 ve 7
--   (e) 5 kilit trigger'ının tamamı etkin                   → bölüm 5 ve 7
--   (f) isg_k03_yasak, isg_erisim_var, isg_hekim_yazabilir,
--       isg_uzman_yazabilir, isg_saglik_karar_verebilir: varlık + sabit
--       search_path                                         → bölüm 6 ve 7
--   (g) authenticated: isg_* tablolarında RLS DIŞI yetkiler (TRUNCATE /
--       REFERENCES / TRIGGER) kapalı (04 §8.1(1a-2))         → bölüm 6 ve 7
--   (h) authenticated: sequence yetkileri beklenen küme — yalnız
--       isg_denetim_iz_id_seq için USAGE+SELECT, UPDATE yok, diğer
--       sequence'lerde hiç yetki yok (04:398, 01:49)         → bölüm 6 ve 7
--   (i) 5 yardımcı RLS fonksiyonunda authenticated EXECUTE **VAR** olmalı
--       (04:410-423 grant döngüsü; eksikse RLS çağrı zinciri "permission
--       denied" ile fail-closed kırılır)                     → bölüm 6 ve 7
--   Özet: her kontrol için PASS/FAIL üreten özet satırı      → bölüm 7
-- =============================================================================
-- ÖNEMLİ AD EŞLEMESİ (görev metni ↔ gerçek paket):
--   Görev metni (e) maddesinde `isg_uyelik_kilit` adını kullanır. 02 dosyasında
--   bu adla bir trigger YOKTUR; `isg_uyelik` tablosundaki kilit trigger'ının
--   gerçek adı `isg_uyelik_yetki_kilit`'tir (02:188-190). Eski
--   `isg_uyelik_korumasi_tetik` ise 04:661'de düşürülmüştür. Bu dosya (e)
--   kontrolünü GERÇEK adla yapar; eski trigger'ın yokluğunu (d) kontrolünde
--   arar. Ad uyuşmazlığı bu notla açıkça kayda geçer.
--
-- BEKLENEN ÇIKTI (özet tablo, 01..04 doğru uygulandıysa 9 satır PASS):
--   a | 7 beklenen tablo ...               | PASS | ihlal yok
--   b | anon ve PUBLIC: ...                | PASS | ihlal yok
--   c | 5 kilit trigger fonksiyonu ...     | PASS | ihlal yok
--   d | eski isg_uyelik_korumasi_tetik ... | PASS | ihlal yok
--   e | kilit trigger'ları (5) etkin ...   | PASS | ihlal yok
--   f | isg_k03_yasak, isg_erisim_var ...  | PASS | ihlal yok
--   g | authenticated: TRUNCATE/REF ...    | PASS | ihlal yok
--   h | authenticated: sequence yetkileri  | PASS | ihlal yok
--   i | 5 yardımcı fonksiyonda auth EXEC  | PASS | ihlal yok
--
-- SINIR (bilinçli): Bu betik yalnız KATALOG durumunu doğrular. `auth.uid()`
--   taşıyan gerçek JWT ile RLS davranış testi (K-01=C / K-02=A / K-03=A / K-4
--   senaryoları) bu dosyanın kapsamı DIŞINDADIR; o kanıt ancak gerçek bir
--   PostgreSQL/Supabase oturumunda üretilebilir (bkz. P0-B.5b-KAPANIS.md, A-10).
--
-- NOT: 01..04 dosyalarındaki kapanış kapıları `raise exception` ile FAIL-CLOSED
--   davranır (hatalı kurulumu geri alır). Bu betik kurulum YAPMADIĞI için
--   `raise exception` kullanmaz; 9 kontrolün tamamını tek geçişte raporlar ve
--   FAIL satırlarının ayrıntısını `detay` sütununda listeler.
--
-- P0-B.5d (42809 düzeltmesi — 20.12.2026): `has_sequence_privilege` /
--   `has_table_privilege` çağrıları `pg_class` taramasıyla AYNI sorgu
--   düzeyinde ve `relkind` süzgeciyle aynı WHERE içindeydi. PostgreSQL WHERE
--   koşullarının değerlendirme sırasını GARANTİ ETMEZ; fonksiyon süzgeçten
--   önce bir tablo/index/view OID'siyle çağrılınca
--   `42809: ... is not a sequence` (canlı pilotta görülen hata:
--   `auth.saml_providers_pkey`) üretir. Çözüm: `public` şemasındaki tablo ve
--   sequence satırları `as materialized` CTE'lerde ÖNCE süzülür
--   (`tablo_public`, `seq_public`); ayrıcalık fonksiyonları yalnız bu CTE
--   çıktısı üzerinde koşar → fonksiyonun göreceği her satır GERÇEK bir
--   tablo/sequence'dir. CTE geçici nesne DEĞİLDİR (katalog okumasıdır);
--   `begin transaction read only` içinde serbesttir, `rollback` sonrası iz
--   bırakmaz. Sorgu çıktı şekli ve 9 satırlık özet DEĞİŞMEDİ.
-- =============================================================================

begin transaction read only;

-- ======================= 1) (a) 7 TABLO + RLS AÇIK + FORCE RLS ==============
-- Beklenen: 7 satır; rls_acik = true, rls_zorunlu = true.
select c.relname              as tablo,
       c.relrowsecurity       as rls_acik,
       c.relforcerowsecurity  as rls_zorunlu
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relkind = 'r'
   and c.relname in ('isg_osgb', 'isg_isyeri', 'isg_uyelik', 'isg_uyelik_isyeri',
                     'isg_saglik', 'isg_saglik_erisim_talep', 'isg_denetim_iz')
 order by c.relname;

-- ======================= 2) (b) anon / PUBLIC YETKİLERİ =====================

-- 2.1 Şema düzeyi. Beklenen: anon_usage = false, anon_create = false.
select n.nspname                                     as sema,
       has_schema_privilege('anon', n.oid, 'USAGE')  as anon_usage,
       has_schema_privilege('anon', n.oid, 'CREATE') as anon_create
  from pg_namespace n
 where n.nspname = 'public';

-- 2.2 Şema ACL'inde PUBLIC (grantee = 0) girdisi. Beklenen: 0 satır.
select a.grantee                                                                   as grantee_oid,
       case when a.grantee = 0::oid then 'PUBLIC' else pg_get_userbyid(a.grantee) end   as grantee,
       a.privilege_type                                                            as yetki
  from pg_namespace n
  cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
 where n.nspname = 'public'
   and a.grantee = 0::oid;

-- 2.3 information_schema.role_table_grants. Beklenen: 0 satır.
select g.grantee, g.table_name, g.privilege_type
  from information_schema.role_table_grants g
 where g.table_schema = 'public'
   and g.grantee in ('anon', 'PUBLIC')
 order by g.table_name, g.privilege_type;

-- 2.4 public şemasındaki sequence ve fonksiyonlarda anon/PUBLIC yetkisi.
--     Beklenen: 0 satır (01:39-45 `revoke all on all ... from anon/public`).
select v.nesne_turu, v.nesne, v.grantee, v.yetki
  from (
    select 'sequence' as nesne_turu,
           c.relname  as nesne,
           case when a.grantee = 0::oid then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
           a.privilege_type as yetki
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(coalesce(c.relacl, acldefault('s', c.relowner))) a
     where n.nspname = 'public'
       and c.relkind = 'S'
       and a.grantee in (0::oid, (select r.oid from pg_roles r where r.rolname = 'anon'))
    union all
    select 'fonksiyon',
           p.proname,
           case when a.grantee = 0::oid then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
           a.privilege_type
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where n.nspname = 'public'
       and a.grantee in (0::oid, (select r.oid from pg_roles r where r.rolname = 'anon'))
  ) v
 order by v.nesne_turu, v.nesne, v.yetki;

-- 2.5a pg_default_acl — `postgres` rolü (01 §4.3 ile BİREBİR hizalı).
--      P0-B.5c (B-1/B-1b): 01 §4.3 artık YALNIZ `rolname = 'postgres'` satırlarını
--      EXCEPTION ile denetler; bu sorgu da aynı kapsamı ölçer ve aynı üç grantee'yi
--      arar: PUBLIC (0), `anon`, `authenticated`. `authenticated` de dâhil
--      çünkü varsayılan grant TRUNCATE/REFERENCES/TRIGGER taşıyabilir (RLS dışı).
--      Önceki sürüm (05:139-140) "kayıtlar yalnız postgres sahibi" varsayıyordu;
--      bu varsayım canlı pilotta YANLIŞTI (platform rolü `supabase_admin` de
--      kendi satırlarını taşır) → sorgu rol bağımsızdı ve 01 geçerken burada
--      FAIL üretebiliyordu. Beklenen: 0 satır.
select pg_get_userbyid(d.defaclrole)  as olusturan_rol,
       d.defaclobjtype                as nesne_turu,  -- r=tablo, S=sequence, f=fonksiyon, T=tip, n=şema
       case when a.grantee = 0::oid then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       a.privilege_type               as yetki
  from pg_default_acl d
  join pg_namespace n on n.oid = d.defaclnamespace
  join pg_roles r on r.oid = d.defaclrole
  cross join lateral aclexplode(d.defaclacl) a
 where n.nspname = 'public'
   and r.rolname = 'postgres'
   and (a.grantee = 0::oid
     or a.grantee in (select ro.oid from pg_roles ro
                       where ro.rolname in ('anon', 'authenticated')))
 order by 1, 2, 4;

-- 2.5b BİLGİLENDİRİCİ — `postgres` DIŞI platform rolleri (ör. `supabase_admin`).
--      P0-B.5c (B-1): 01 §3 blokları `for role postgres` ile çalışır; platform
--      rolünün varsayılan ayrıcalık satırları 01 tarafından DEĞİŞTİRİLEMEZ ve
--      01 §4.3b bunları yalnız `raise notice` ile bildirir. Bu sorgunun satır
--      döndürmesi kurulum hatası DEĞİLDİR ve özet tablodaki (b) kodunu
--      ETKİLEMEZ; yalnız görünürlük içindir. Beklenen: 0 veya daha fazla satır
--      (bilgi amaçlı).
select pg_get_userbyid(d.defaclrole)  as olusturan_rol,
       d.defaclobjtype                as nesne_turu,
       case when a.grantee = 0::oid then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       a.privilege_type               as yetki
  from pg_default_acl d
  join pg_namespace n on n.oid = d.defaclnamespace
  join pg_roles r on r.oid = d.defaclrole
  cross join lateral aclexplode(d.defaclacl) a
 where n.nspname = 'public'
   and r.rolname <> 'postgres'
   and (a.grantee = 0::oid
     or a.grantee in (select ro.oid from pg_roles ro
                       where ro.rolname in ('anon', 'authenticated')))
 order by 1, 2, 4;

-- ======================= 3) (c) KİLİT TRİGGER FONKSİYONLARI ================
-- P0-B.5c (B-2): kontrol artık YALNIZ `isg_denetim_iz_degismez` değil, paketteki
-- 5 kilit trigger fonksiyonunun TAMAMIDIR (04:745-758 §8.1(3) aynı kümeyi
-- `prorettype = 'trigger'` ile denetler):
--   isg_uyelik_yetki_korumasi  (02:115) · isg_uyelik_isyeri_korumasi (02:193)
--   isg_denetim_iz_degismez    (03:122) · isg_saglik_satir_korumasi  (03:150)
--   isg_saglik_talep_korumasi  (03:213)
-- Beklenen: 5 satır; hepsinde trigger_fonksiyonu = true, auth_execute = false,
-- anon_execute = false, public_execute = false; `isg_denetim_iz_degismez` için
-- ek olarak security_definer = false (SECURITY INVOKER, 03:125).
-- NOT: `has_function_privilege(..., 'public', ...)` geçersizdir ('public' rol
-- değil pseudo-rol). PUBLIC EXECUTE, ACL'de grantee = 0 aranarak ölçülür.
select p.proname                                                    as fonksiyon,
       p.prosecdef                                                  as security_definer,
       p.proconfig                                                  as ayarlar,
       (p.prorettype = 'trigger'::regtype)                          as trigger_fonksiyonu,
       has_function_privilege('authenticated', p.oid, 'EXECUTE')    as auth_execute,
       has_function_privilege('anon', p.oid, 'EXECUTE')             as anon_execute,
       coalesce((select bool_or(a.grantee = 0::oid)
                   from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a),
                false)                                              as public_execute
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('isg_uyelik_yetki_korumasi', 'isg_uyelik_isyeri_korumasi',
                     'isg_denetim_iz_degismez', 'isg_saglik_satir_korumasi',
                     'isg_saglik_talep_korumasi')
 order by p.proname;

-- ======================= 4) (d) ESKİ KORUMA ARTIKLARI =======================
-- `isg_uyelik_korumasi_tetik` / `isg_uyelik_korumasi()` 04:661-662'de düşürülür.
-- Beklenen: 0 satır.
select 'trigger' as tur, t.tgname as ad
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and not t.tgisinternal
   and t.tgname = 'isg_uyelik_korumasi_tetik'
union all
select 'fonksiyon', p.proname
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname = 'isg_uyelik_korumasi';

-- ======================= 5) (e) KİLİT TRIGGER'LARI ETKİN ====================
-- Gerçek adlar (görev metnindeki `isg_uyelik_kilit` yerine 02:188-190):
--   isg_uyelik_yetki_kilit   → isg_uyelik              (02:189)
--   isg_uyelik_isyeri_kilit  → isg_uyelik_isyeri       (02:287)
--   isg_denetim_iz_kilit     → isg_denetim_iz          (03:140)
--   isg_saglik_satir_kilit   → isg_saglik              (03:205)
--   isg_saglik_talep_kilit   → isg_saglik_erisim_talep (03:291)
-- tgenabled: 'O' = etkin (origin), 'D' = devre dışı, 'R' = replica, 'A' = always.
-- Beklenen: 5 satır, hepsinde durum = 'O'.
select t.tgname                    as trigger_adi,
       c.relname                   as tablo,
       t.tgenabled                 as durum,
       pg_get_triggerdef(t.oid)    as tanim
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and not t.tgisinternal
   and t.tgname in ('isg_uyelik_yetki_kilit', 'isg_uyelik_isyeri_kilit',
                    'isg_denetim_iz_kilit', 'isg_saglik_satir_kilit',
                    'isg_saglik_talep_kilit')
 order by t.tgname;

-- ================ 6) (f)(g)(h)(i) YARDIMCI FONKSİYON + AUTH YETKİ ==========
-- (f) Beklenen: 5 satır; her birinde `ayarlar` içinde `search_path=public, pg_temp`
--   (04:50, 04:83, 04:104, 04:148, 04:236). Diğer yardımcılarda
--   `pg_catalog, public, pg_temp` de kullanılır; kontrol ikisini de kabul eder.
--   `proconfig` NULL ise şema kaçırma yolu açık demektir → FAIL.
-- (i) P0-B.5c (B-4): `auth_execute` sütunu `authenticated` için EXECUTE
--   yetkisinin VAR olduğunu gösterir (04:410-423 grant döngüsü). Bu yetki
--   eksikse politikaların yardımcı çağrıları "permission denied" ile kırılır;
--   katalog sessizce FAIL üretmezse RLS çalışma zamanında çöker.
-- (g)/(h) authenticated'ın RLS DIŞI yetkileri özet tabloda ölçülür; buradaki
--   üçüncü sorgu yalnız görünürlük sağlar (bkz. 6.1).
select p.proname                                            as fonksiyon,
       p.prosecdef                                          as security_definer,
       p.proconfig                                          as ayarlar,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_execute,
       pg_get_function_identity_arguments(p.oid)            as argumanlar
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('isg_k03_yasak', 'isg_erisim_var', 'isg_hekim_yazabilir',
                     'isg_uzman_yazabilir', 'isg_saglik_karar_verebilir')
 order by p.proname;

-- 6.1 (g) authenticated — RLS DIŞI tablo yetkileri (görünürlük).
--     Beklenen: 7 satır; truncate_yetkisi = references_yetkisi = trigger_yetkisi
--     = false (04 §8.1(1a-2); TRUNCATE RLS'e TABİ DEĞİLDİR).
--     P0-B.5d: satırlar önce `materialized` CTE'de süzülür (42809 notu için
--     bkz. dosya başlığı) → `has_table_privilege` yalnız GERÇEK tablolara uygulanır.
with tablo_public as materialized (
  select cl.oid, cl.relname
    from pg_class cl
    join pg_namespace n on n.oid = cl.relnamespace
   where n.nspname = 'public'
     and cl.relkind = 'r'
     and cl.relname in ('isg_osgb', 'isg_isyeri', 'isg_uyelik', 'isg_uyelik_isyeri',
                        'isg_saglik', 'isg_saglik_erisim_talep', 'isg_denetim_iz')
)
select c.relname                                                  as tablo,
       has_table_privilege('authenticated', c.oid, 'TRUNCATE')   as truncate_yetkisi,
       has_table_privilege('authenticated', c.oid, 'REFERENCES') as references_yetkisi,
       has_table_privilege('authenticated', c.oid, 'TRIGGER')    as trigger_yetkisi
  from tablo_public c
 order by c.relname;

-- 6.2 (h) authenticated — sequence yetkileri (görünürlük).
--     Beklenen: 1 satır (isg_denetim_iz_id_seq: identity kolonu, 03:79) →
--     usage = true, select = true, update = false (04:398 yalnız USAGE+SELECT).
--     P0-B.5d: satırlar önce `materialized` CTE'de süzülür → `has_sequence_privilege`
--     yalnız GERÇEK sequence'lere uygulanır (42809 koruması).
with seq_public as materialized (
  select cl.oid, cl.relname
    from pg_class cl
    join pg_namespace n on n.oid = cl.relnamespace
   where n.nspname = 'public'
     and cl.relkind = 'S'
)
select c.relname                                                   as sequence_adi,
       has_sequence_privilege('authenticated', c.oid, 'USAGE')    as usage_yetkisi,
       has_sequence_privilege('authenticated', c.oid, 'SELECT')   as select_yetkisi,
       has_sequence_privilege('authenticated', c.oid, 'UPDATE')   as update_yetkisi
  from seq_public c
 order by c.relname;

-- ======================= 7) (g) PASS / FAIL ÖZET TABLOSU ====================
-- (g) tek geçişte 9 kontrol: kod | kontrol | sonuc | detay.
-- Mantık: her kontrol için "ihlal" satırı üretilir. Bir kod için ihlal satırı
-- YOKSA sonuc = PASS; varsa FAIL ve `detay` ihlalleri listeler. 9 kontrolün
-- tanımı `kontroller` CTE'sinde sabittir → hiçbir kontrol sessizce atlanamaz.
-- Kodlar: a..f (P0-B.5b) + g,h,i (P0-B.5c: B-3 ve B-4 kapanışı).
with
-- P0-B.5d (42809 düzeltmesi): `public` şemasındaki tablo ve sequence satırları
-- burada ÖNCE süzülür. `as materialized` bir optimizasyon çitidir: CTE tamamen
-- hesaplanıp tuplestore'a alınır, dış sorgunun koşulları içeri itilemez. Böylece
-- aşağıdaki `has_sequence_privilege` / `has_table_privilege` çağrıları HER ZAMAN
-- doğru relkind'a sahip bir satırla çalışır; koşul sırası değişse bile 42809
-- ("is not a sequence" / "is not a table") oluşamaz. Yalnız kolon listesi
-- genişletilir; satır kümesi §6.1/§6.2 ve eski sorgularla birebir aynıdır.
tablo_public as materialized (
  select cl.oid, cl.relname, cl.relowner, cl.relacl, cl.relkind
    from pg_class cl
    join pg_namespace n on n.oid = cl.relnamespace
   where n.nspname = 'public'
     and cl.relkind = 'r'
),
seq_public as materialized (
  select cl.oid, cl.relname, cl.relowner, cl.relacl, cl.relkind
    from pg_class cl
    join pg_namespace n on n.oid = cl.relnamespace
   where n.nspname = 'public'
     and cl.relkind = 'S'
),
kontroller(kod, kontrol) as (
  values ('a', '7 beklenen tablo var; hepsinde RLS açık + FORCE RLS'),
         ('b', 'anon ve PUBLIC yetkisi 0 + postgres varsayılan ayrıcalıkları temiz'),
         ('c', '5 kilit trigger fonksiyonu: anon/PUBLIC/authenticated EXECUTE yok; degismez INVOKER'),
         ('d', 'eski isg_uyelik_korumasi_tetik / isg_uyelik_korumasi() artığı yok'),
         ('e', '5 kilit trigger''ı var, etkin ve doğru tabloda'),
         ('f', '5 yardımcı fonksiyon var; sabit search_path (public)'),
         ('g', 'authenticated: isg_* tablolarda TRUNCATE/REFERENCES/TRIGGER yok'),
         ('h', 'authenticated: sequence yetkileri beklenen küme (yalnız denetim_iz_id_seq USAGE+SELECT)'),
         ('i', '5 yardımcı RLS fonksiyonunda authenticated EXECUTE VAR (RLS zinciri kopuk değil)')
),
ihlaller(kod, detay) as (
  -- (a) tablo yok / RLS kapalı / FORCE RLS kapalı
  select 'a',
         b.ad || case when c.oid is null                then ' (tablo yok)'
                      when not c.relrowsecurity         then ' (RLS kapalı)'
                      else                                   ' (FORCE RLS kapalı)' end
    from (values ('isg_osgb'), ('isg_isyeri'), ('isg_uyelik'), ('isg_uyelik_isyeri'),
                 ('isg_saglik'), ('isg_saglik_erisim_talep'), ('isg_denetim_iz')) as b(ad)
    left join lateral (
      select cl.oid, cl.relrowsecurity, cl.relforcerowsecurity
        from pg_class cl
        join pg_namespace n on n.oid = cl.relnamespace
       where n.nspname = 'public' and cl.relkind = 'r' and cl.relname = b.ad
       limit 1
    ) c on true
   where c.oid is null or not c.relrowsecurity or not c.relforcerowsecurity

  union all
  -- (b) anon/PUBLIC yetkisi: şema, tablo, sequence, fonksiyon, varsayılan ACL
  select 'b', v.detay
    from (
      select 'şema public: anon USAGE' as detay
       where has_schema_privilege('anon', 'public', 'USAGE')
      union all
      select 'şema public: anon CREATE'
       where has_schema_privilege('anon', 'public', 'CREATE')
      union all
      select 'şema public: PUBLIC ' || a.privilege_type
        from pg_namespace n
        cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
       where n.nspname = 'public' and a.grantee = 0::oid
      union all
      select cl.relname || ': anon ' || concat_ws(',',
               case when has_table_privilege('anon', cl.oid, 'SELECT')     then 'SELECT' end,
               case when has_table_privilege('anon', cl.oid, 'INSERT')     then 'INSERT' end,
               case when has_table_privilege('anon', cl.oid, 'UPDATE')     then 'UPDATE' end,
               case when has_table_privilege('anon', cl.oid, 'DELETE')     then 'DELETE' end,
               case when has_table_privilege('anon', cl.oid, 'TRUNCATE')   then 'TRUNCATE' end,
               case when has_table_privilege('anon', cl.oid, 'REFERENCES') then 'REFERENCES' end,
               case when has_table_privilege('anon', cl.oid, 'TRIGGER')    then 'TRIGGER' end)
        from tablo_public cl
       where (has_table_privilege('anon', cl.oid, 'SELECT')
           or has_table_privilege('anon', cl.oid, 'INSERT')
           or has_table_privilege('anon', cl.oid, 'UPDATE')
           or has_table_privilege('anon', cl.oid, 'DELETE')
           or has_table_privilege('anon', cl.oid, 'TRUNCATE')
           or has_table_privilege('anon', cl.oid, 'REFERENCES')
           or has_table_privilege('anon', cl.oid, 'TRIGGER'))
      union all
      select cl.relname || ': PUBLIC ' || a.privilege_type
        from tablo_public cl
        cross join lateral aclexplode(coalesce(cl.relacl, acldefault('r', cl.relowner))) a
       where a.grantee = 0::oid
      union all
      select cl.relname || ': anon ' || concat_ws(',',
               case when has_sequence_privilege('anon', cl.oid, 'USAGE')  then 'USAGE' end,
               case when has_sequence_privilege('anon', cl.oid, 'SELECT') then 'SELECT' end,
               case when has_sequence_privilege('anon', cl.oid, 'UPDATE') then 'UPDATE' end)
        from seq_public cl
       where (has_sequence_privilege('anon', cl.oid, 'USAGE')
           or has_sequence_privilege('anon', cl.oid, 'SELECT')
           or has_sequence_privilege('anon', cl.oid, 'UPDATE'))
      union all
      select cl.relname || ': PUBLIC ' || a.privilege_type
        from seq_public cl
        cross join lateral aclexplode(coalesce(cl.relacl, acldefault('s', cl.relowner))) a
       where a.grantee = 0::oid
      union all
      select p.proname || ': anon EXECUTE'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')
      union all
      select p.proname || ': PUBLIC ' || a.privilege_type
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       where n.nspname = 'public' and a.grantee = 0::oid
      union all
      -- P0-B.5c (B-1/B-1b): yalnız `postgres` rolünün varsayılan ayrıcalıkları
      -- FAIL üretebilir — 01 §4.3 kapsamıyla BİREBİR aynı. Platform rolleri
      -- (ör. `supabase_admin`) 2.5b'de bilgilendirici raporlanır, FAIL ETKİLEMEZ.
      -- Önceki sürüm rol bağımsızdı (01 geçerken burada yanlış FAIL üretiyordu)
      -- ve `authenticated` kolunu hiç aramıyordu (B-1b).
      select 'pg_default_acl (postgres): ' || d.defaclobjtype::text || ' → '
             || case when a.grantee = 0::oid then 'PUBLIC' else pg_get_userbyid(a.grantee) end
             || ' ' || a.privilege_type
        from pg_default_acl d
        join pg_namespace n on n.oid = d.defaclnamespace
        join pg_roles r on r.oid = d.defaclrole
        cross join lateral aclexplode(d.defaclacl) a
       where n.nspname = 'public'
         and r.rolname = 'postgres'
         and (a.grantee = 0::oid
           or a.grantee in (select ro.oid from pg_roles ro
                             where ro.rolname in ('anon', 'authenticated')))
    ) v

  union all
  -- (c) P0-B.5c (B-2): 5 kilit trigger fonksiyonunun TAMAMI denetlenir (önceden
  --     yalnız `isg_denetim_iz_degismez` ölçülüyordu; diğer 4'ü 04 §8.1(3)'e
  --     bırakılmıştı → 05 tek başına çalıştırıldığında görünmüyorlardı).
  --     Beklenen: 5 fonksiyon mevcut; hiçbirinde authenticated / anon / PUBLIC
  --     EXECUTE yok; `isg_denetim_iz_degismez` SECURITY INVOKER (03:125).
  --     PUBLIC EXECUTE ACL'de grantee = 0 aranarak ölçülür
  --     (`has_function_privilege(..., 'public', ...)` geçersizdir).
  select 'c', v.detay
    from (
      select b.ad || ' (fonksiyon yok)' as detay
        from (values ('isg_uyelik_yetki_korumasi'), ('isg_uyelik_isyeri_korumasi'),
                     ('isg_denetim_iz_degismez'), ('isg_saglik_satir_korumasi'),
                     ('isg_saglik_talep_korumasi')) as b(ad)
       where not exists (
         select 1 from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = b.ad)
      union all
      select p.proname || ': SECURITY DEFINER (prosecdef=true)'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'isg_denetim_iz_degismez' and p.prosecdef
      union all
      select p.proname || ': authenticated EXECUTE'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('isg_uyelik_yetki_korumasi', 'isg_uyelik_isyeri_korumasi',
                           'isg_denetim_iz_degismez', 'isg_saglik_satir_korumasi',
                           'isg_saglik_talep_korumasi')
         and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      union all
      select p.proname || ': anon EXECUTE'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('isg_uyelik_yetki_korumasi', 'isg_uyelik_isyeri_korumasi',
                           'isg_denetim_iz_degismez', 'isg_saglik_satir_korumasi',
                           'isg_saglik_talep_korumasi')
         and has_function_privilege('anon', p.oid, 'EXECUTE')
      union all
      select p.proname || ': PUBLIC EXECUTE (grantee 0)'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       where n.nspname = 'public'
         and p.proname in ('isg_uyelik_yetki_korumasi', 'isg_uyelik_isyeri_korumasi',
                           'isg_denetim_iz_degismez', 'isg_saglik_satir_korumasi',
                           'isg_saglik_talep_korumasi')
         and a.grantee = 0::oid
    ) v

  union all
  -- (d) eski koruma trigger'ı / fonksiyonu artığı
  select 'd', v.detay
    from (
      select 'trigger isg_uyelik_korumasi_tetik hâlâ var' as detay
        from pg_trigger t
        join pg_class cl on cl.oid = t.tgrelid
        join pg_namespace n on n.oid = cl.relnamespace
       where n.nspname = 'public'
         and not t.tgisinternal
         and t.tgname = 'isg_uyelik_korumasi_tetik'
      union all
      select 'fonksiyon public.isg_uyelik_korumasi() hâlâ var'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'isg_uyelik_korumasi'
    ) v

  union all
  -- (e) 5 kilit trigger'ı: var mı, etkin mi (tgenabled <> 'D'), doğru tabloda mı
  select 'e', v.detay
    from (
      select b.ad || case when g.tgname is null   then ' (trigger yok)'
                          when g.tgenabled = 'D'  then ' (devre dışı: tgenabled=D)'
                          else                         ' (yanlış tablo: ' || g.tablo || ')' end as detay
        from (values ('isg_uyelik_yetki_kilit',  'isg_uyelik'),
                     ('isg_uyelik_isyeri_kilit', 'isg_uyelik_isyeri'),
                     ('isg_denetim_iz_kilit',    'isg_denetim_iz'),
                     ('isg_saglik_satir_kilit',  'isg_saglik'),
                     ('isg_saglik_talep_kilit',  'isg_saglik_erisim_talep')) as b(ad, tablo)
        left join lateral (
          select t.tgname, t.tgenabled, cl.relname as tablo
            from pg_trigger t
            join pg_class cl on cl.oid = t.tgrelid
            join pg_namespace n on n.oid = cl.relnamespace
           where n.nspname = 'public' and not t.tgisinternal and t.tgname = b.ad
           limit 1
        ) g on true
       where g.tgname is null or g.tgenabled = 'D' or g.tablo <> b.tablo
    ) v

  union all
  -- (f) 5 yardımcı fonksiyon: varlık + proconfig içinde sabit `search_path`
  --     (04:50, 04:83, 04:104, 04:148, 04:236 → `search_path=public, pg_temp`;
  --      diğer yardımcılardaki `pg_catalog, public, pg_temp` biçimi de kabul)
  select 'f', v.detay
    from (
      select b.ad || ' (fonksiyon yok)' as detay
        from (values ('isg_k03_yasak'), ('isg_erisim_var'), ('isg_hekim_yazabilir'),
                     ('isg_uzman_yazabilir'), ('isg_saglik_karar_verebilir')) as b(ad)
       where not exists (
         select 1 from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = b.ad)
      union all
      select p.proname || ' (search_path sabit değil: '
             || coalesce(array_to_string(p.proconfig, ' | '), 'proconfig NULL') || ')'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('isg_k03_yasak', 'isg_erisim_var', 'isg_hekim_yazabilir',
                           'isg_uzman_yazabilir', 'isg_saglik_karar_verebilir')
         and not exists (
           select 1 from unnest(coalesce(p.proconfig, array[]::text[])) x
            where x like 'search_path=%' and x like '%public%')
    ) v

  union all
  -- (g) P0-B.5c (B-3): authenticated hiçbir isg_* tablosunda TRUNCATE /
  --     REFERENCES / TRIGGER taşımamalı (04 §8.1(1a-2) aynı üçlü). Bu yetkiler
  --     RLS DIŞIDIR: TRUNCATE satır trigger'larını ve politikaları atlar.
  select 'g', cl.relname || ': authenticated ' || concat_ws(',',
           case when has_table_privilege('authenticated', cl.oid, 'TRUNCATE')   then 'TRUNCATE'   end,
           case when has_table_privilege('authenticated', cl.oid, 'REFERENCES') then 'REFERENCES' end,
           case when has_table_privilege('authenticated', cl.oid, 'TRIGGER')    then 'TRIGGER'    end)
    from tablo_public cl
   where cl.relname like 'isg\_%'
     and (has_table_privilege('authenticated', cl.oid, 'TRUNCATE')
       or has_table_privilege('authenticated', cl.oid, 'REFERENCES')
       or has_table_privilege('authenticated', cl.oid, 'TRIGGER'))

  union all
  -- (h) P0-B.5c (B-3): authenticated sequence yetkileri beklenen küme olmalı.
  --     04:398 yalnız `isg_denetim_iz_id_seq` için USAGE+SELECT verir; 01:49
  --     tüm sequence yetkilerini authenticated'dan geri alır. UPDATE hiçbir
  --     sequence'te yok; başka sequence'e yetki sızması da ihlaldir.
  select 'h', v.detay
    from (
      select cl.relname || ': authenticated UPDATE (sequence)' as detay
        from seq_public cl
       where has_sequence_privilege('authenticated', cl.oid, 'UPDATE')
      union all
      select cl.relname || ': authenticated ' || concat_ws(',',
               case when has_sequence_privilege('authenticated', cl.oid, 'USAGE')  then 'USAGE'  end,
               case when has_sequence_privilege('authenticated', cl.oid, 'SELECT') then 'SELECT' end)
        from seq_public cl
       where cl.relname <> 'isg_denetim_iz_id_seq'
         and (has_sequence_privilege('authenticated', cl.oid, 'USAGE')
           or has_sequence_privilege('authenticated', cl.oid, 'SELECT'))
      union all
      select 'public.isg_denetim_iz_id_seq: authenticated USAGE/SELECT yok'
        from seq_public cl
       where cl.relname = 'isg_denetim_iz_id_seq'
         and (not has_sequence_privilege('authenticated', cl.oid, 'USAGE')
           or not has_sequence_privilege('authenticated', cl.oid, 'SELECT'))
    ) v

  union all
  -- (i) P0-B.5c (B-4): 5 yardımcı RLS fonksiyonunda authenticated EXECUTE
  --     yetkisi VAR olmalı (04:410-423 grant döngüsü). Bu yetki düşerse
  --     politikaların `public.isg_*()` çağrıları "permission denied" ile
  --     kırılır; yani sessiz bir RLS arızasıdır ve katalogda FAIL üretmelidir.
  select 'i', v.detay
    from (
      select b.ad || ' (fonksiyon yok)' as detay
        from (values ('isg_k03_yasak'), ('isg_erisim_var'), ('isg_hekim_yazabilir'),
                     ('isg_uzman_yazabilir'), ('isg_saglik_karar_verebilir')) as b(ad)
       where not exists (
         select 1 from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = b.ad)
      union all
      select p.proname || ': authenticated EXECUTE YOK'
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('isg_k03_yasak', 'isg_erisim_var', 'isg_hekim_yazabilir',
                           'isg_uzman_yazabilir', 'isg_saglik_karar_verebilir')
         and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ) v
)
select k.kod                                                     as kod,
       k.kontrol                                                 as kontrol,
       case when count(i.detay) = 0 then 'PASS' else 'FAIL' end as sonuc,
       coalesce(string_agg(i.detay, '; ' order by i.detay), 'ihlal yok') as detay
  from kontroller k
  left join ihlaller i on i.kod = k.kod
 group by k.kod, k.kontrol
 order by k.kod;

rollback;

-- =============================================================================
-- BİTTİ. `rollback` sonrası: kilit kalmadı, geçici nesne yok, veri değişmedi.
-- FAIL satırı varsa `detay` sütunundaki ihlal, ilgili 01..04 bölümüne karşılık
-- okunur: (a)(b) → 01 + 02/03/04 sonu (varsayılan ayrıcalık: 01 §4.3 / 01:58-70);
-- (c) → 02:115, 02:193, 03:122-126, 03:150, 03:213 (trigger fonksiyonları) +
-- 04:745-758 §8.1(3); (d) → 04:661-662;
-- (e) → 02:189, 02:287, 03:140, 03:205, 03:291; (f) → 04:45/78/99/143/230;
-- (g) → 04:701-716 §8.1(1a-2); (h) → 04:398 + 01:49; (i) → 04:410-423.
-- =============================================================================





-- =============================================================================
-- EK — `10_uygulama_modulleri_taslak.sql` SONRASI EK DOĞRULAMA (opsiyonel)
-- =============================================================================
-- YUKARIDAKİ 01→04 PAKETİNİN 7 TABLOLUK SABİTİ DEĞİŞTİRİLMEDİ (bölüm 1: 7 tablo,
-- 9 satırlık özet aynen korunur). `10` uygulandıysa aşağıdaki sorgular ayrı bir
-- salt okunur transaction içinde çalıştırılır; alternatif olarak `10` §7 kapanış
-- kapısı ve `10` §8.6 kontrol notları kullanılır (bkz. 10 §8.1).
--
-- Kapsam: isg_personel, isg_dosya_kontrol, isg_calisma_plani, isg_sablon.
-- Beklenen: 4 tablo RLS açık + zorunlu; 16 politika; anon yetkisi 0;
--           isg_modul_gorebilir (K-14) OSGB eşleşmeli; isg_sablon_yazabilir
--           (K-15) aktif üyelik kapılı; isg_sablon.satir_surum (K-16) YOK.
begin transaction read only;

with yeni_tablolar(ad) as (
  values ('isg_personel'), ('isg_dosya_kontrol'),
         ('isg_calisma_plani'), ('isg_sablon')
)
select 'ek-1' as kod, t.ad as tablo, c.relrowsecurity as rls_acik,
       c.relforcerowsecurity as rls_zorunlu
  from yeni_tablolar t
  join pg_class c on c.relname = t.ad and c.relkind = 'r'
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
 order by t.ad;

select 'ek-2' as kod, tablename, policyname, cmd
  from pg_policies
 where schemaname = 'public'
   and tablename in ('isg_personel','isg_dosya_kontrol',
                     'isg_calisma_plani','isg_sablon')
 order by tablename, policyname;
-- Beklenen: 16 satır (4 tablo × 4 komut, `for all` yok).

select 'ek-3' as kod, p.proname,
       p.prosrc like '%iy.osgb_id = u.osgb_id%' as osgb_eslesme_var,
       p.prosrc like '%isg_isyeri_yoneticisi%' as eski_yardimci_cagrisi,
       p.prosrc like '%isg_uyelik_aktif%'       as aktif_uyelik_kapisi
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('isg_modul_gorebilir','isg_modul_yazabilir','isg_sablon_yazabilir')
 order by p.proname;
-- Beklenen (K-14/K-15): isg_modul_gorebilir → osgb_eslesme_var=true,
--   eski_yardimci_cagrisi=false; isg_modul_yazabilir → osgb_eslesme_var=true;
--   isg_sablon_yazabilir → aktif_uyelik_kapisi=true.

select 'ek-4' as kod, count(*) as satir_surum_sutunu
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'isg_sablon'
   and column_name = 'satir_surum';
-- Beklenen (K-16): 0.

rollback;

-- K-14 / K-15 / K-20 GERÇEK DB TEST SENARYOLARI (test projesi; bu ortamda
-- PostgreSQL/Supabase CLI olmadığı için ÇALIŞTIRILMADI):
--   K-14: osgb-A'nin sistemYoneticisi osgb-B'nin işyerindeki isg_personel /
--         isg_dosya_kontrol / isg_calisma_plani satırlarını SELECT → 0 satır.
--   K-14: aynı kullanıcı kendi OSGB'sindeki işyerinin satırlarını görür;
--         osgbMuduru kendi OSGB'sini görür; yazma başka OSGB'de RED.
--   K-15: aktif üyeliği olmayan authenticated hesap isg_sablon INSERT/UPDATE/
--         DELETE → 42501 / 0 satır; genel şablonu SELECT → 0 satır.
--   K-15: aktif üyeliği olan sistemYoneticisi genel şablon yazar/okur.
--   K-20: DELETE ?id=eq.<uuid>&satir_surum=eq.<eski> → 0 satır (silinmez);
--         doğru sürümle → 1 satır; istemci 0 satırda sunucu satırını okuyup
--         yerel depoya geri yazar. `guncelleme=lt.<T>` kullanılmaz.
-- =============================================================================
