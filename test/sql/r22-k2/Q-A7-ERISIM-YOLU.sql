-- ============================================================================
-- R22-K2 · Q-A7 — ŞEMA VE KOLON ERİŞİM YOLU (N4: USAGE + kolon ACL)
-- Kaynak: R22-K2.3 teknik analizi §3 · Karar: K2-7 = A (ayrı dosya)
-- Tamamlayıcı: Q-A3 (tablo ACL). Q-A7, Q-A3'ün YERİNE GEÇMEZ; onunla
--              BİRLİKTE okunur. Q-A3 değiştirilmemiştir.
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı
-- doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- NASIL ÇALIŞTIRILIR (ZORUNLU)
--   BÖLÜM A ve BÖLÜM B **ayrı ayrı** çalıştırılmalıdır. Studio yalnız son
--   sonucu gösterdiği için tek seferde çalıştırılırsa BÖLÜM A kanıtı kaybolur
--   (Q-A3:9–18 ile aynı disiplin). Önce BÖLÜM A, sonra BÖLÜM B.
--
-- NEDEN BU DOSYA VAR (Q-A3'ün kapatamadığı iki boşluk)
--   1) ŞEMA USAGE: Bir istemci public şemasına erişemiyorsa (USAGE yok)
--      tablo GRANT'ı olsa bile nesneye ULAŞAMAZ ("permission denied for
--      schema public"). Q-A3 tablo ACL'ini ölçer, şema ACL'ini ÖLÇMEZ.
--      => Q-A3'te etkin=true görmek tek başına "erişim var" demek DEĞİLDİR.
--   2) KOLON ACL: Tablo düzeyinde yetki verilmemiş olsa da kolon düzeyinde
--      GRANT bulunabilir (pg_attribute.attacl). Bu durumda Q-A3 BÖLÜM 2'de
--      etkin=false görünür ama erişim vardır => YANLIŞ NEGATİF.
--
-- KATMANLAR (birbirine karıştırılmamalıdır)
--   şema USAGE  ->  tablo ACL (Q-A3)  ->  kolon ACL (BÖLÜM B)  ->  RLS (Q-A2)
--   Bu dosya RLS ÖLÇMEZ ve RLS hakkında hüküm vermez.
--
-- OKUMA KURALI
--   · `public_*` kolonları = ACL KAYNAĞI (grantee = 0), yani "PUBLIC'e
--     yazılmış grant var mı". Tek başına kimin gerçekten eriştiğini söylemez.
--   · `*_etkin` kolonları = GERÇEK ROL (anon / authenticated) için
--     has_*_privilege sonucu; üyelik zinciri ve PUBLIC devralması burada
--     çözülür.
--   · İkisi ÇELİŞİYORSA kaynak ile etkin yetki farklı soruları yanıtlıyor
--     demektir; karar iki kolon birlikte okunarak verilir.
--
-- YANLIŞ POZİTİF / YANLIŞ NEGATİF UYARILARI
--   · YP: `usage_etkin = true` "tablo erişimi var" DEĞİLDİR (tablo ACL'i ve
--     RLS ayrı katmanlardır).
--   · YP: BÖLÜM B'de `kolon_yetkisi_etkin = true` "kolon düzeyinde GRANT var"
--     demek DEĞİLDİR; tablo düzeyindeki GRANT da bu sonucu üretir. Kolon
--     GRANT'ı olup olmadığı yalnız `kolon_acl_ham` / `kolon_public_yetkiler`
--     kolonlarından okunur.
--   · YN: Yalnız tablo ACL'ine bakmak (Q-A3 tek başına) kolon GRANT'ını
--     kaçırır; bu dosya o boşluğu kapatır.
--   · YN: Roller yoksa `*_etkin` kolonları NULL döner (hata değil). Rol
--     varlığı Q-A0'da ölçülür; NULL = "ölçülemedi", "yetki yok" değildir.
--
-- GÜVENLİK
--   Yalnız SELECT (pg_namespace / pg_attribute / pg_class katalogları ve
--   yetki meta verisi). Yazma/DDL/GRANT/REVOKE yok. Tablo VERİSİ okunmaz;
--   personel, sağlık veya işyeri verisi döndürülmez. Fonksiyon çağrılmaz,
--   dinamik SQL yok.
-- ============================================================================


-- ============================================================================
-- BÖLÜM A — public ŞEMASI: HAM ACL KAYNAĞI + ETKİN USAGE / CREATE
-- ============================================================================
-- · acldefault('n', nspowner) ŞEMA için geçerlidir ve yalnız nspacl NULL
--   iken kaynağı çözmek için kullanılır (PostgreSQL varsayılanı: şema sahibi
--   USAGE+CREATE, PUBLIC USAGE).
-- · Ham ACL metni ayrı kolonda tutulur; "yetki var/yok" hükmü ham metinden
--   DEĞİL, aşağıdaki kolonlardan okunur.
-- · create_etkin = true, public şemasında nesne oluşturma yetkisidir. Tek
--   başına "açık" hükmü DEĞİLDİR; istenmeyen bir yetki olduğu için RİSK
--   GÖSTERGESİ olarak ayrıca sunulur (T-31 ailesi).
-- ============================================================================

select r.rol                                                   as rol,
       n.nspname                                               as sema,
       pg_get_userbyid(n.nspowner)                             as sema_sahibi,
       case when n.nspacl is null
            then '(NULL — varsayılan ACL: sahip USAGE+CREATE, PUBLIC USAGE)'
            else n.nspacl::text end                            as acl_ham,
       exists (select 1
                 from aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) x
                where x.grantee = 0
                  and x.privilege_type = 'USAGE')              as public_usage,
       exists (select 1
                 from aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) x
                where x.grantee = 0
                  and x.privilege_type = 'CREATE')             as public_create,
       has_schema_privilege(to_regrole(r.rol), n.oid, 'USAGE')   as usage_etkin,
       has_schema_privilege(to_regrole(r.rol), n.oid, 'CREATE')  as create_etkin
  from pg_namespace n
  cross join (values ('anon'), ('authenticated')) r(rol)
 where n.nspname = 'public'
 order by 1;


-- ============================================================================
-- BÖLÜM B — ONAYLI ÜÇ TABLO: HAM KOLON ACL + ETKİN KOLON YETKİSİ
-- ============================================================================
-- · Kapsam YALNIZ: public.isg_veri, public.isg_oda, public.isg_uyelik.
-- · `attacl` HAM gösterilir. attacl IS NULL = "bu kolonda kolon düzeyinde
--   ayrı GRANT kaydı YOK" demektir; "kolonda hiç yetki yok" DEĞİLDİR.
-- · attacl için acldefault() KULLANILMAZ: kolonların gömülü varsayılan ACL'i
--   yoktur; acldefault('r', ...) uygulanırsa VAR OLMAYAN kolon grant'ları
--   üretilir (ağır yanlış pozitif). Bu yüzden aclexplode doğrudan attacl
--   üzerinde çalıştırılır; attacl NULL ise sıfır satır döner.
-- · relkind süzgeci (r/p/v/m/f) yalnız has_table_privilege'ın tablo olmayan
--   nesnelerde hata üretmesini engeller. Bu süzgeç VARLIK ÖLÇMEZ; üç adın
--   varlığı Q-A0'dadır, bu yüzden BÖLÜM B'nin boş dönmesi "nesne yok"
--   kanıtı sayılmaz.
-- · SESSİZ YANLIŞ NEGATİF UYARISI (Q-A0 ile BİRLİKTE okunur): Q-A0 sonucu
--   "VAR" olabilir, ancak nesne türü yukarıdaki relkind kümesinde değilse
--   (ör. 'S' sequence, 'c' composite, 'i' index) BÖLÜM B HİÇ satır
--   döndürmeyebilir. Bu durumda BÖLÜM B'nin boş dönmesi "yetki yok" veya
--   "kolon yok" anlamına GELMEZ.
--   => Q-A0 = VAR + BÖLÜM B BOŞ kombinasyonu **ENGEL / NESNE TÜRÜ
--      DOĞRULANMALI** olarak kaydedilir. Nesne türü doğrulanmadan bu
--      sonuçtan güvenlik hükmü ÇIKARILMAZ.
-- · Yetki matrisi SELECT / INSERT / UPDATE için kurulur (kolon düzeyinde
--   verilebilen yetkiler). DELETE / TRUNCATE kolon düzeyinde verilemez.
-- · BİLİNÇLİ KAPSAM SINIRI — REFERENCES: PostgreSQL'de kolon düzeyinde
--   REFERENCES yetkisi de tanımlanabilir (GRANT REFERENCES (kolon) ...).
--   Bu yetki MEVCUT matrisin kapsamı DIŞINDADIR; bu dosyada ÖLÇÜLMEZ.
--   REFERENCES, SELECT/INSERT/UPDATE gibi doğrudan veri okuma veya yazma
--   yetkisiyle AYNI ANLAMDA yorumlanmamalıdır (FK ile üçüncü taraf veri
--   ilişkisi kurabilme sınıfıdır). Bu eksiklik bilinçli kapsam sınırıdır.
-- · attnum > 0 ve NOT attisdropped: yalnız gerçek kolonlar (sistem
--   kolonları ve düşürülmüş kolonlar hariç).
-- · `tablo_yetkisi_etkin` kolonu, `kolon_yetkisi_etkin` true iken bunun
--   KAYNAĞINI ayırt etmek içindir: tablo düzeyi true ise kolon sonucu tablo
--   GRANT'ından gelir; tablo düzeyi false + kolon true ise o zaman gerçekten
--   kolon düzeyinde GRANT vardır.
-- · `kolon_public_yetkiler` NULL BELİRSİZLİĞİ: NULL iki farklı durumu
--   temsil eder ve TEK BAŞINA bunları birbirinden AYIRT EDEMEZ:
--     (a) attacl IS NULL  => kolon düzeyinde ayrı ACL kaydı YOKTUR,
--     (b) attacl DOLU ama PUBLIC (grantee = 0) girdisi YOKTUR => PUBLIC için
--         ayrı bir kolon ACL kaydı bulunmamaktadır.
--   => Ayrım için `kolon_acl_ham` alanıyla BİRLİKTE okunmalıdır.
--   => NULL sonucu otomatik olarak "PUBLIC erişimi VAR" veya "PUBLIC erişimi
--      YOK" biçiminde YORUMLANMAZ.
-- ============================================================================

select c.relname                                                   as tablo,
       c.relkind                                                   as nesne_turu,
       a.attnum                                                    as sira,
       a.attname                                                   as kolon,
       r.rol                                                       as rol,
       y.yetki                                                     as yetki,
       case when a.attacl is null
            then '(NULL — kolon düzeyinde ayrı GRANT yok)'
            else a.attacl::text end                                as kolon_acl_ham,
       (select string_agg(distinct x.privilege_type, ',' order by x.privilege_type)
          from aclexplode(a.attacl) x
         where x.grantee = 0)                                      as kolon_public_yetkiler,
       has_table_privilege(to_regrole(r.rol), c.oid, y.yetki)      as tablo_yetkisi_etkin,
       has_column_privilege(to_regrole(r.rol), c.oid, a.attnum, y.yetki) as kolon_yetkisi_etkin
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid
  cross join (values ('anon'), ('authenticated')) r(rol)
  cross join (values ('SELECT'), ('INSERT'), ('UPDATE')) y(yetki)
 where n.nspname = 'public'
   and c.relname in ('isg_veri', 'isg_oda', 'isg_uyelik')
   and c.relkind in ('r', 'p', 'v', 'm', 'f')
   and a.attnum > 0
   and not a.attisdropped
 order by 1, 2, 3, 4, 5, 6;
