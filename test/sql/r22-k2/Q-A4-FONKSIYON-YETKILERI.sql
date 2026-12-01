-- ============================================================================
-- R22-K2 · Q-A4 — FONKSİYON GÜVENLİĞİ (OVERLOAD + PUBLIC EXECUTE)
-- Kaynak: test/R22-GUVENLIK-DENETIM-RAPORU.md EK-A (A4)
-- İnceleme: test/R22-K2-SQL-GUVENLIK-INCELEMESI.md §4.5, §7.4, §5 R3
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- NEDEN ESKİ SORGU YANILTICI (A4'ün kusuru)
--   1) proacl IS NULL  !=  "yetki yok".
--      PostgreSQL'de bir fonksiyon oluşturulduğunda ACL'i NULL'dır ve bu,
--      VARSAYILAN olarak PUBLIC'e EXECUTE yetkisi VERİLDİĞİ anlamına gelir
--      (pg_default_acl'te aksi tanımlanmadıkça).
--      => "proacl boş" satırı "kimse çağıramaz" diye okunursa YANLIŞ GÜVENLİK
--         kanıtı üretir.
--   2) proname tek başına BENZERSİZ DEĞİLDİR: aynı adlı overload'lar tek satır
--      gibi görünür; kimlik argümanları ayrı gösterilmelidir.
--
-- BU DOSYADAKİ YAKLAŞIM
--   · ACL kaynağı: proacl NULL ise acldefault('f', proowner) ile çözülür.
--   · PUBLIC kaynağı ayrı `public_exec` kolonunda AÇIKÇA ölçülür.
--   · anon/auth etkin yetkisi has_function_privilege ile ölçülür.
--
-- OKUMA KURALI (karar bu üç kolondan verilir)
--   anon_exec = true  -> anonim istemci fonksiyonu çağırabilir (kritik)
--   public_exec = true ve security_definer = true -> yetki yükseltme riski (T-42)
--   acl kolonu yalnız KAYNAĞI gösterir, tek başına karar dayanağı değildir.
--
-- SINIRLAR
--   · Yalnız public şemasındaki 'isg\_%' adlı fonksiyonlar taranır (kapsam korunur).
--   · security definer fonksiyonun gövdesi ve search_path güvenliği bu sorguyla
--     KANITLANMAZ; `ayarlar` kolonu yalnız proconfig değerini gösterir.
--   · ROL ÇÖZÜMLEME (BÖLÜM 1): has_function_privilege('anon', ...) biçiminde
--     ROL ADI METNİYLE çağrılır. İlgili rol mevcut DEĞİLSE bu kullanım HATA
--     VEREBİLİR; BÖLÜM 2'nin davranışından farklıdır (aşağıya bkz.). Rol
--     varlığı Q-A0'da ölçülür.
--
-- GÜVENLİK
--   Yalnız SELECT (katalog). Yazma/DDL/GRANT/REVOKE yok. Fonksiyon ÇAĞIRMAZ.
--   (has_function_privilege yalnız yetki denetler, gövdeyi çalıştırmaz.)
-- ============================================================================

select p.proname                                          as fonksiyon,
       pg_get_function_identity_arguments(p.oid)          as argumanlar,
       p.prosecdef                                        as security_definer,
       p.proconfig                                        as ayarlar,
       case when p.proacl is null
            then '(VARSAYILAN: PUBLIC EXECUTE)'
            else p.proacl::text end                       as acl,
       has_function_privilege('anon',          p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
       exists (select 1
                 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where a.grantee = 0
                  and a.privilege_type = 'EXECUTE')       as public_exec
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname like 'isg\_%'
 order by 1, 2;


-- ============================================================================
-- BÖLÜM 2 (R22-K2.4 · K2-8 = A) — public ŞEMASINDAKİ TÜM FONKSİYONLAR
-- ============================================================================
-- BÖLÜM 1 yalnız 'isg\_%' adlı fonksiyonları tarar (kapsam bilinçli olarak
-- dardı). BÖLÜM 2 bu sınırı GENİŞLETİR: public şemasındaki tüm fonksiyonlar.
-- BÖLÜM 1 KALDIRILMAZ/DEĞİŞTİRİLMEZ; BÖLÜM 2 onun süpersetidir.
-- İki bölüm AYRI AYRI çalıştırılmalıdır (Studio yalnız son sonucu gösterir).
--
-- NEDEN GEREKLİ
--   · proacl IS NULL kuralı yalnız 'isg\_%' için ölçülüyordu. Kapsam dışı bir
--     fonksiyon da proacl NULL (=> varsayılan PUBLIC EXECUTE) + SECURITY
--     DEFINER + sabitlenmemiş search_path ise T-42 sınıfı yetki yükseltme
--     yolu açabilir ve hiçbir sorguda GÖRÜNMÜYORDU.
--
-- OKUMA KURALI (risk İŞARETLERİ birlikte değerlendirilir)
--   · security_definer = true TEK BAŞINA açık değildir.
--   · public_exec = true TEK BAŞINA her durumda açık değildir.
--   · ayarlar (proconfig) NULL olması TEK BAŞINA kesin açık hükmü değildir.
--   · Birlikte: security_definer + public_exec + ayarlar NULL => öncelikli
--     inceleme işareti.
--   · anon_exec = true => anonim istemci fonksiyonu çağırabilir (en yüksek
--     risk sınıfı).
--   · kapsam = 'isg_%' satırları BÖLÜM 1 ile aynı sonucu verir (çift okuma).
--
-- EKLENTİ / SİSTEM FONKSİYONLARI
--   · Eklentiye ait fonksiyonlar SONUÇTAN SİLİNMEZ; `eklenti` bayrağıyla
--     işaretlenir (pg_depend.deptype = 'e'). Silmek yanlış negatif üretir.
--   · Eklenti sahipliği, fonksiyon sahipliği ve EXECUTE yetkisi AYRI
--     kavramlardır; `sahip` kolonu pg_proc.proowner'dan okunur.
--   · Sistem tarafından yönetilen fonksiyonlar otomatik "güvenli" veya
--     "güvensiz" sayılmaz; yalnız `sahip` / `eklenti` ile görünür kılınır.
--
-- SINIRLAR
--   · Fonksiyon GÖVDESİ okunmaz (prosrc / pg_get_functiondef YOK).
--   · Fonksiyon ÇAĞRILMAZ; has_function_privilege yalnız yetki denetler.
--   · Katalog verisinin ötesinde işlevsel etki iddiası üretilmez.
--   · ROL ÇÖZÜMLEME FARKI (BÖLÜM 1 ↔ BÖLÜM 2): BÖLÜM 1 rol adını METİN olarak
--     verir (has_function_privilege('anon', ...)) ve rol yoksa HATA VEREBİLİR.
--     BÖLÜM 2 ise rolü `to_regrole('anon')` ile çözer; rol bulunamazsa
--     to_regrole NULL döner ve `*_exec` kolonları NULL olur (hata DEĞİL).
--     => İki bölümün rol yokluğu davranışı AYNI DEĞİLDİR; sonuçlar bu bilinçle
--        karşılaştırılır. Bu bölümde (BÖLÜM 2) rol yoksa sonuç HATA değil,
--        NULL'dur.
--   · NULL = "ölçülemedi", "yetki yok" DEĞİLDİR; rol varlığı Q-A0'da ölçülür.
--     Q-A0'da ilgili rol YOKSA Q-A4 çalıştırılmadan DURULUR ve eksik rol
--     durumu kullanıcıya BİLDİRİLİR.
--
-- GÜVENLİK
--   Yalnız SELECT (katalog). Yazma/DDL/GRANT/REVOKE yok, dinamik SQL yok.
-- ============================================================================

select n.nspname                                                as sema,
       p.proname                                                as fonksiyon,
       pg_get_function_identity_arguments(p.oid)                as argumanlar,
       p.oid                                                    as fonksiyon_oid,
       case when p.proname like 'isg\_%'
            then 'isg_%' else 'diger' end                       as kapsam,
       pg_get_userbyid(p.proowner)                              as sahip,
       p.prosecdef                                              as security_definer,
       case when p.proacl is null
            then '(VARSAYILAN: PUBLIC EXECUTE)'
            else p.proacl::text end                             as acl,
       exists (select 1
                 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where a.grantee = 0
                  and a.privilege_type = 'EXECUTE')             as public_exec,
       has_function_privilege(to_regrole('anon'),          p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege(to_regrole('authenticated'), p.oid, 'EXECUTE') as auth_exec,
       p.proconfig                                              as ayarlar,
       exists (select 1
                 from pg_depend d
                where d.classid = 'pg_proc'::regclass
                  and d.objid   = p.oid
                  and d.deptype = 'e')                          as eklenti
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
 order by 1, 2, 3;
