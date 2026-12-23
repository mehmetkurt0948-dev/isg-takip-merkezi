-- TASLAK: UYGULANMADI. Yalnızca yeni boş pilot Supabase projesi içindir. Gerçek veritabanında çalıştırmadan önce bağımsız inceleme ve kullanıcı onayı gerekir.
--
-- İSG Takip Merkezi — P0-B.5 / 01: anon kapatma ve varsayılan ayrıcalıklar
-- (YE-105 / YE-107 kök önlemi)
--
-- AMAÇ
--   Yeni ve BOŞ pilot Supabase projesinde `anon` rolünün public şemadaki
--   tablo / sequence / fonksiyon erişimini kapatmak ve BUNDAN SONRA
--   oluşturulacak nesnelere de `anon` ile `PUBLIC`e otomatik yetki
--   verilmemesini sağlamak (ALTER DEFAULT PRIVILEGES).
--
-- NEDEN KÖK ÖNLEM
--   Eski projede `anon` rolü paylaşılan JSONB tablosunda tam okuma/yazma
--   yetkisine sahipti (P0-B-1). Yalnız `revoke` yapmak yetmez: Supabase'in
--   varsayılan ayrıcalıkları yeni tablolara `anon` yetkisi verebildiği için
--   bir sonraki migration aynı açığı sessizce geri açardı.
--
-- UYGULAMA SIRASI: 01 → 02 → 03 → 04. Bu dosya İLK çalıştırılır.
--
-- KAPSAM DIŞI
--   · Tablo/veri SİLİNMEZ (drop table / truncate YOKTUR).
--   · `authenticated` rollerinin yetkileri ve RLS politikaları bu dosyanın
--     konusu DEĞİLDİR (bkz. 04_rls_politikalari.sql).
--   · `service_role` Supabase tarafından yönetilir; burada dokunulmaz.
--   · `auth` ve `storage` şemalarına DOKUNULMAZ (Supabase'in kendi şemasıdır).

begin;

-- ======================= 1) SCHEMA KULLANIMI ===============================
-- P0-B.5 düzeltmesi: yalnız `from anon` yetmiyordu. Şema yetkisi PUBLIC'e de
-- verilebilir (grantee = 0) ve o durumda anon, hiçbir tablo GRANT'ı olmadan
-- örtük olarak USAGE/CREATE kazanır. Bu yüzden PUBLIC'ten de geri alınır;
-- kullanan rollerin yetkisi (authenticated) aşağıda AÇIKÇA yeniden verilir.
revoke usage on schema public from public;
revoke create on schema public from public;
revoke usage on schema public from anon;

-- ======================= 2) MEVCUT NESNELER (boş proje) ===================
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

revoke all on all tables    in schema public from public;
revoke all on all sequences in schema public from public;
revoke all on all functions in schema public from public;

-- `authenticated` tablo/fonksiyon yetkileri 02/03/04 içinde AÇIKÇA verilir.
revoke all on all tables    in schema public from authenticated;
revoke all on all sequences in schema public from authenticated;
revoke all on all functions in schema public from authenticated;

grant usage on schema public to authenticated;

-- ======================= 3) VARSAYILAN AYRICALIKLAR ========================
-- Supabase tabloları `postgres` rolüyle oluşturulur; hedef rol açıkça yazılır.
-- `ALTER DEFAULT PRIVILEGES` yalnız BUNDAN SONRA oluşturulacak nesneleri
-- etkiler; mevcut nesnelere dokunmaz.
alter default privileges for role postgres in schema public
  revoke all on tables    from anon;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon;
alter default privileges for role postgres in schema public
  revoke all on functions from anon;

alter default privileges for role postgres in schema public
  revoke all on tables    from public;
alter default privileges for role postgres in schema public
  revoke all on sequences from public;
alter default privileges for role postgres in schema public
  revoke all on functions from public;

-- Bundan sonra oluşturulan tablolara `authenticated` da otomatik yetki ALMAZ:
-- her tablonun yetkisi bilinçli olarak tek tek verilir (02/03/04).
alter default privileges for role postgres in schema public
  revoke all on tables    from authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from authenticated;

-- ======================= 4) KAPANIŞ KANITI (fail-closed) ===================
-- Varsayımla devam edilmez: kalan yetki olup olmadığı SORGULANIR. Tek bir
-- anon tablo yetkisi bile kalmışsa exception atılır ve commit'e ulaşılmaz
-- (transaction'ın TAMAMI geri alınır).
do $kapi$
declare
  tablo text;
  yetki text;
  kalan text[] := '{}';
  varsayilan_istemci int;
  varsayilan_platform int;
  public_sema int;
begin
  -- 4.1 public şemadaki tüm tablolarda anon yetkisi kalmamalı
  for tablo in
    select quote_ident(schemaname) || '.' || quote_ident(tablename)
      from pg_tables
     where schemaname = 'public'
  loop
    -- TRUNCATE RLS'e tabi değildir ve satır trigger'larını atlar; REFERENCES ve
    -- TRIGGER da istemciye verilmemelidir. Bu yüzden denetim listesi yalnız
    -- DML değil, TÜM tablo yetkilerini kapsar.
    foreach yetki in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege('anon', tablo, yetki) then
        kalan := kalan || (tablo || ':' || yetki);
      end if;
    end loop;
  end loop;

  if array_length(kalan, 1) is not null then
    raise exception
      'P0-B.5/01 BAŞARISIZ: anon hâlâ şu tablo yetkilerine sahip -> %',
      array_to_string(kalan, ', ')
      using
        errcode = '42501',
        hint    = 'PUBLIC üzerinden dolaylı yetki veya elle verilmiş GRANT olabilir. Düzeltmeden devam etmeyin.';
  end if;

  -- 4.2 anon public şemasını kullanamamalı
  if has_schema_privilege('anon', 'public', 'USAGE') then
    raise exception
      'P0-B.5/01 BAŞARISIZ: anon public şemasında USAGE yetkisine sahip'
      using errcode = '42501';
  end if;

  -- 4.2b PUBLIC (grantee = 0) public şemasında USAGE/CREATE taşımamalı.
  -- `has_schema_privilege('public', ...)` rol adı olarak kullanılamaz; ACL
  -- doğrudan aclexplode ile okunur.
  select count(*) into public_sema
    from pg_namespace n
   where n.nspname = 'public'
     and exists (
       select 1
         from aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
        where a.grantee = 0
          and a.privilege_type in ('USAGE', 'CREATE')
     );

  if public_sema > 0 then
    raise exception
      'P0-B.5/01 BAŞARISIZ: PUBLIC public şemasında USAGE veya CREATE yetkisi taşıyor'
      using
        errcode = '42501',
        hint    = 'BEGIN bloğu içinde çalıştırın: SQL dilindeki `revoke ... from public` dış bir GRANT ile geri gelmiş olabilir.';
  end if;

  -- 4.3 varsayılan ayrıcalıklarda istemci rolleri (anon/authenticated) lehine
  --     kayıt kalmamalı. `authenticated` da denetlenir: varsayılan grant
  --     TRUNCATE/REFERENCES/TRIGGER taşıyabilir ve bu yetkiler RLS dışıdır.
  --
  --     P0-B.5b eşitleme: denetim YALNIZ `postgres` rolünü kapsar. Bu dosyanın
  --     §3 blokları `for role postgres` ile çalışır; `postgres` dışındaki
  --     (platform rolü `supabase_admin` gibi) kayıtlar bu dosyanın
  --     değiştirebileceği kapsamda değildir. Canlı pilotta bu rollerin kendi
  --     varsayılan ayrıcalık satırları bulunduğu için EXCEPTION ile kurulum
  --     durdurulmaz; yalnız bilgilendirici NOTICE üretilir.
  select count(*) into varsayilan_istemci
    from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace
    join pg_roles r on r.oid = d.defaclrole
   where n.nspname = 'public'
     and r.rolname = 'postgres'
     and d.defaclacl::text ~ '(^|[ ,{])"?(anon|authenticated)"?=';

  if varsayilan_istemci > 0 then
    raise exception
      'P0-B.5/01 BAŞARISIZ: % varsayılan ayrıcalık kaydı (postgres) hâlâ anon/authenticated içeriyor',
      varsayilan_istemci
      using
        errcode = '42501',
        hint    = 'ALTER DEFAULT PRIVILEGES for role postgres bloklarının §3''teki gibi çalıştığını doğrulayın.';
  end if;

  -- 4.3b postgres dışı (platform) rollerin varsayılan ayrıcalıkları yalnız
  --      raporlanır; kurulumu durdurmaz, yetki de değiştirilmez.
  select count(*) into varsayilan_platform
    from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace
    join pg_roles r on r.oid = d.defaclrole
   where n.nspname = 'public'
     and r.rolname <> 'postgres'
     and d.defaclacl::text ~ '(^|[ ,{])"?(anon|authenticated)"?=';

  if varsayilan_platform > 0 then
    raise notice
      'P0-B.5/01 BİLGİ: % varsayılan ayrıcalık kaydı postgres dışı platform rolüne ait ve anon/authenticated içeriyor; kapsam dışı, değiştirilmedi.',
      varsayilan_platform;
  end if;

  raise notice 'P0-B.5/01 DOĞRULANDI: anon public şemasında yetkisiz, varsayılan ayrıcalıklar temiz.';
end
$kapi$;

commit;

-- ======================= 5) GERİ ALMA (rollback) ==========================
-- Bu dosya yalnız YETKİ değiştirir; veri değiştirmez. Geri alma (önerilmez):
--   grant usage on schema public to anon;
--   alter default privileges for role postgres in schema public grant all on tables to anon;
-- DİKKAT: geri alma anon açığını bilerek yeniden açar.

-- ======================= 6) DOĞRULAMA SORGULARI (elle, ayrı oturum) ========
--   -- Beklenen: 0 satır
--   select grantee, table_name, privilege_type
--     from information_schema.role_table_grants
--    where table_schema = 'public' and grantee = 'anon';
--
--   -- Beklenen: 0 satır (§4.3 ile aynı desen: anon VE authenticated, YALNIZ postgres)
--   select *
--     from pg_default_acl d
--     join pg_namespace n on n.oid = d.defaclnamespace
--     join pg_roles r on r.oid = d.defaclrole
--    where n.nspname = 'public'
--      and r.rolname = 'postgres'
--      and d.defaclacl::text ~ '(^|[ ,{])"?(anon|authenticated)"?=';
--
--   -- Bilgilendirici (kapsam dışı): postgres dışı platform rolü satırları
--   -- (ör. supabase_admin). Bunlar §4.3b'de NOTICE ile raporlanır; beklenen
--   -- sonuç 0 satır DEĞİLDİR ve kurulumu durdurmaz.
--   select r.rolname, d.defaclacl
--     from pg_default_acl d
--     join pg_namespace n on n.oid = d.defaclnamespace
--     join pg_roles r on r.oid = d.defaclrole
--    where n.nspname = 'public'
--      and r.rolname <> 'postgres'
--      and d.defaclacl::text ~ '(^|[ ,{])"?(anon|authenticated)"?=';

