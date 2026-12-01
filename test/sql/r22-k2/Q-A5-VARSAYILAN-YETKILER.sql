-- ============================================================================
-- R22-K2 · Q-A5 — VARSAYILAN YETKİLER (pg_default_acl, kod çözümlü)
-- Kaynak: test/R22-GUVENLIK-DENETIM-RAPORU.md EK-A (A5)
-- İnceleme: test/R22-K2-SQL-GUVENLIK-INCELEMESI.md §4.6, §7.5, §5 R4
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- AMAÇ
--   ALTER DEFAULT PRIVILEGES ile tanımlanmış varsayılan yetkileri görmek.
--   R22 testi T-44'ün ("varsayılan yetkiler") statik yarısını ölçer.
--   Kapsam BİLİNÇLİ OLARAK DAR TUTULMUŞTUR: EK-A A5'in kapsamı korunur,
--   ek katalog görünümü/kolon eklenmez (gereksiz genişletme yapılmaz).
--
-- ÖNEMLİ KAPSAM SINIRI (A5'in kusuru — bu sorgu kapatmaz)
--   pg_default_acl YALNIZ GELECEKTE oluşturulacak nesneleri etkiler.
--   MEVCUT tablo/fonksiyonların yetkileri burada GÖRÜNMEZ.
--   => Boş sonuç "mevcut nesneler güvenli" demek DEĞİLDİR.
--      Mevcut nesneler için Q-A3 ve Q-A4'e bakılır.
--
-- NE OKUNMALI
--   · defaclnamespace = 0       -> kural VERİTABANI GENELİNDE (tüm şemalar)
--   · yetkili = anon/authenticated satırı  -> yeni nesneler istemciye açılır
--   · defaclobjtype: r=tablo, S=sequence, f=fonksiyon, T=tip, n=şema, L=large object
--   · Ham defaclacl ('anon=arwdDxt/...') operatör tarafından YANLIŞ okunur;
--     bu yüzden aclexplode() ile satır satır çözümlenmiştir.
--   · left join lateral sayesinde ACL'i boş dizi ({}) olan kayıt da görünür
--     (yetkili = NULL) -> "kayıt var, izin yok" ayırt edilebilir.
--
-- GÜVENLİK
--   Yalnız SELECT (katalog). Yazma/DDL/GRANT/REVOKE yok. Yan etkili fonksiyon yok.
--   Kişisel/kiracı verisi yazdırmaz.
-- ============================================================================

select d.defaclrole::regrole                               as tanimlayan,
       case when d.defaclnamespace = 0
            then '(TÜM ŞEMALAR)'
            else d.defaclnamespace::regnamespace::text end as sema,
       case d.defaclobjtype
            when 'r' then 'tablo'
            when 'S' then 'sequence'
            when 'f' then 'fonksiyon'
            when 'T' then 'tip'
            when 'n' then 'şema'
            when 'L' then 'large object'
            else d.defaclobjtype::text end                as nesne_turu,
       case when a.grantee = 0 then 'PUBLIC'
            else pg_get_userbyid(a.grantee) end            as yetkili,
       a.privilege_type                                   as izin,
       a.is_grantable                                     as devredilebilir
  from pg_default_acl d
  left join lateral aclexplode(d.defaclacl) a on true
 order by 1, 2, 3, 4, 5;
