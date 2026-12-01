-- ============================================================================
-- R22-K2 · Q-A3 — TABLO YETKİLERİ (PUBLIC DÂHİL, EKSİKSİZ)
-- Kaynak: test/R22-GUVENLIK-DENETIM-RAPORU.md EK-A (A3)
-- İnceleme: test/R22-K2-SQL-GUVENLIK-INCELEMESI.md §4.4, §7.3, §5 R2
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- KULLANIM (ZORUNLU — 25.11.2026 · R22-K2.2/N1)
--   Bu dosyada İKİ BAĞIMSIZ SELECT vardır. Supabase SQL Editor yalnız SON
--   sonucu gösterir; bu yüzden BÖLÜM 1 ve BÖLÜM 2 TEK TEK çalıştırılır ve
--   her çıktı AYRI AYRI kaydedilir (ekran görüntüsü/not; ham CSV arşivi YOK).
--   · BÖLÜM 1 (ham ACL, PUBLIC dâhil): PUBLIC satırlarının TEK kanıtıdır.
--     Bu çıktı kaybolursa "PUBLIC'e yetki yok" YANLIŞ NEGATİFİ doğar (§5 R2).
--   · BÖLÜM 2 (etkin yetki matrisi): BÖLÜM 1'den BAĞIMSIZ bir sonuç üretir;
--     onu tekrar etmez, TAMAMLAR. Tek başına da çalışır ve hata vermez, ancak
--     bir yetkinin KAYNAĞINI (PUBLIC mi, rol mü, varsayılan mı) göstermez;
--     kaynak için BÖLÜM 1 şarttır.
--   · İkisi tek seferde çalıştırılırsa ekranda yalnız BÖLÜM 2 kalır.
--
-- NEDEN ESKİ SORGU YETMİYOR (A3'ün kusuru)
--   EK-A'daki information_schema.role_table_grants:
--     1) PUBLIC'e verilmiş yetkileri (grantee = PUBLIC) LİSTELER Mİ? Listeler,
--        ancak yalnız "etkin roller" için satır üretir; grantee filtresi
--        ('anon','authenticated','service_role') PUBLIC satırlarını ELER.
--     2) Sahiplik/ACL ayrımını göstermez; ham ACL kaynağı görünmez.
--   => "Boş sonuç = yetki yok" çıkarımı YANLIŞ NEGATİF üretebilir.
--
-- BU DOSYADAKİ YAKLAŞIM
--   BÖLÜM 1: Ham ACL (relacl, yoksa acldefault) aclexplode() ile çözülür;
--            grantee = 0 satırı PUBLIC olarak AYRICA işaretlenir.
--   BÖLÜM 2: Etkin yetki matrisi (rol üyeliği + PUBLIC devralma dâhil).
--
-- OKUMA KURALI
--   · public_grant = true ve izin = INSERT/UPDATE/DELETE -> kritik (B-01 ailesi)
--   · public_grant = true ve izin = SELECT            -> T-24 için doğrudan risk
--   · BÖLÜM 2'de etkin = true, yetkinin KAYNAĞINI BÖLÜM 1'de mutlaka arayın.
--
-- SINIRLAR (dürüstçe)
--   · has_table_privilege RLS'i HESABA KATMAZ: etkin = true "satır görür"
--     anlamına GELMEZ (H-12-A · B-D2-01).
--   · Tablo yoksa BÖLÜM 1 boş döner; BÖLÜM 2 o tabloyu hiç listelemez
--     (42P01 hatası almamak için to_regclass() ile süzülür).
--   · 'anon'/'authenticated'/'service_role' rolleri yoksa BÖLÜM 2 o rolü atlar.
--
-- GÜVENLİK
--   Yalnız SELECT (katalog). Yazma/DDL/GRANT/REVOKE yok. Yan etkili fonksiyon yok.
--   Kişisel/kiracı verisi yazdırmaz (yalnız yetki meta verisi).
-- ============================================================================

-- ============== BÖLÜM 1) HAM ACL DÖKÜMÜ — PUBLIC DÂHİL =====================
-- >>> BÖLÜM 1 — TEK BAŞINA çalıştırın ve çıktıyı AYRI kaydedin (bkz. KULLANIM).
-- acldefault('r', relowner): relacl NULL ise (yani hiç GRANT/REVOKE
-- çalıştırılmamışsa) PostgreSQL'in varsayılan ACL'ini üretir.
select c.relname                                  as tablo,
       case when x.grantee = 0 then 'PUBLIC'
            else pg_get_userbyid(x.grantee) end   as yetkili,
       (x.grantee = 0)                            as public_grant,
       x.privilege_type                           as izin,
       x.is_grantable                             as devredilebilir,
       case when c.relacl is null then 'ACL yok (varsayılan)'
            else 'açık ACL' end                   as acl_kaynagi
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x
 where n.nspname = 'public'
   and c.relkind in ('r', 'p', 'v', 'm', 'f')
   and c.relname in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by 1, 2, 4;

-- ============== BÖLÜM 2) ETKİN YETKİ MATRİSİ ==============================
-- >>> BÖLÜM 2 — BÖLÜM 1'den BAĞIMSIZ; onu tekrar etmez, TAMAMLAR.
--     Tek başına çalıştırılabilir; yine de yetkinin KAYNAĞI için BÖLÜM 1 gerekir.
-- Yalnız var olan tablolar ve var olan roller için satır üretir.
with t(tablo) as (
  select v
    from (values ('public.isg_veri'),
                 ('public.isg_oda'),
                 ('public.isg_uyelik')) as v(v)
   where to_regclass(v) is not null
), r(rol) as (
  select v
    from (values ('anon'), ('authenticated'), ('service_role')) as v(v)
   where exists (select 1 from pg_roles pr where pr.rolname = v)
), p(priv) as (
  select v
    from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) as v(v)
)
select t.tablo                as tablo,
       r.rol                  as rol,
       p.priv                 as izin,
       has_table_privilege(r.rol::name, t.tablo, p.priv) as etkin
  from t
 cross join r
 cross join p
 order by 1, 2, 3;
