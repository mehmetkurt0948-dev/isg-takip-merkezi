-- ============================================================================
-- R22-K2 · Q-A0 — NESNE ÖN KONTROLÜ (YALNIZ VARLIK KONTROLÜ)
-- Kaynak: test/R22-K2-SQL-GUVENLIK-INCELEMESI.md §7.1 (Q-A0 taslağı)
--         + R22-K2.3 teknik analizi §5 · Karar: K2-9 = A (3 tablo + 3 rol)
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı
-- doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- BU SORGU NE YAPAR
--   · Yalnız VARLIK ölçer: 3 tablo ve 3 rol katalogda bulunuyor mu?
--       tablolar : public.isg_veri, public.isg_oda, public.isg_uyelik
--       roller   : anon, authenticated, service_role
--   · Nesne yoksa HATA ÜRETMEZ; to_regclass NULL döner ve "YOK" durum satırı
--     üretilir (42P01 yerine okunabilir kanıt).
--   · to_regclass YALNIZ adın çözümlenip çözümlenmediğini kontrol eder; nesne
--     TÜRÜNÜ tek başına AYIRT ETMEZ. View, sequence, index veya composite
--     relation gibi nesneler için de dolu (çözümlenmiş) sonuç dönebilir.
--     => Bu dosyadaki "VAR" KESİN OLARAK "tablo var" anlamına GELMEZ;
--        "bu adla bir ilişki/nesne çözümlendi" biçiminde yorumlanır.
--     => Nesne türü, RLS veya erişim yetkisi hakkında bu satır tek başına
--        HÜKÜM VERMEZ (nesne türü doğrulaması bu dosyanın kapsamı dışındadır).
--   · Eksik NESNE ile eksik ROL `tur` kolonuyla birbirinden ayrılır
--     (TABLO / ROL).
--
-- BU SORGU NE YAPMAZ (yanlış okuma uyarısı)
--   · "VAR" satırı YETKİ, RLS veya erişim kanıtı DEĞİLDİR. Yalnız nesnenin
--     katalogda bulunduğunu söyler. Yetki katmanı Q-A3 + Q-A7, RLS ve
--     politikalar Q-A2 ile ölçülür.
--   · "YOK" satırı "veri yok" demek değildir; ad/şema yanlış yazılmışsa da
--     aynı satır oluşur. Bu sorgunun amacı, Q-A2/Q-A3/Q-A4 boş sonucunun
--     hangi anlama geldiğini ayırmaktır:
--       (a) nesne gerçekten yok,
--       (b) nesne var ama yetki yok,
--       (c) nesne var, yapılandırma (RLS/politika/ACL) eksik.
--   · Rol kontrolü pg_roles üzerindendir. Rol yoksa satır dönmez; bu yüzden
--     pg_roles LEFT JOIN ile bağlanır ve "YOK" durumu açıkça yazılır.
--   · Has/is_* yetki fonksiyonları BİLİNÇLİ OLARAK kullanılmaz: bu dosya
--     varlık kapısıdır, yetki matrisi değildir (yalnız Q-A6 BÖLÜM 0'ın
--     sütun/tür derinliği de Q-A0'ın kapsamı dışındadır; Q-A6 dokunulmaz).
--
-- GÜVENLİK
--   Yalnız SELECT (katalog). Yazma/DDL/GRANT/REVOKE yok. Tablo verisi okumaz,
--   fonksiyon çağırmaz, dinamik SQL yok, yan etkili fonksiyon yok.
-- ============================================================================

with hedef_tablo(ad) as (
    values ('public.isg_veri'),
           ('public.isg_oda'),
           ('public.isg_uyelik')
),
hedef_rol(ad) as (
    values ('anon'),
           ('authenticated'),
           ('service_role')
)
select x.tur,
       x.nesne,
       x.mevcut,
       x.durum
  from (
        select 1                        as sira,
               'TABLO'                  as tur,
               t.ad                     as nesne,
               (v.oid is not null)      as mevcut,
               case when v.oid is null
                    then 'YOK — nesne katalogda bulunamadı (ad/şema hatalı veya hiç oluşturulmamış)'
                    else 'VAR — nesne katalogda bulundu (yetki/RLS hakkında HÜKÜM VERMEZ)'
               end                      as durum
          from hedef_tablo t
          cross join lateral (select to_regclass(t.ad) as oid) v

        union all

        select 2                        as sira,
               'ROL'                    as tur,
               r.ad                     as nesne,
               (pr.rolname is not null) as mevcut,
               case when pr.rolname is null
                    then 'YOK — rol katalogda bulunamadı'
                    else 'VAR — rol katalogda bulundu (yetki hakkında HÜKÜM VERMEZ)'
               end                      as durum
          from hedef_rol r
          left join pg_roles pr on pr.rolname = r.ad
       ) x
 order by x.sira, x.nesne;
