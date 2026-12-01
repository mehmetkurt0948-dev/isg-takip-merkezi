-- ============================================================================
-- R22-K2 · Q-A2 — RLS BAYRAKLARI VE POLİTİKA ENVANTERİ (KATALOG SORULARI)
-- Kaynak: test/R22-GUVENLIK-DENETIM-RAPORU.md EK-A (A2)
-- İnceleme: test/R22-K2-SQL-GUVENLIK-INCELEMESI.md §4.2, §4.3
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- AMAÇ
--   Üç iş tablosunda (isg_veri, isg_oda, isg_uyelik) satır düzeyi güvenliğin
--   (RLS) AÇIK olup olmadığını ve tanımlı politikaların metnini görmek.
--   Amaç R22 testlerinden T-34/T-35'in statik yarısını ölçmektir.
--
-- KULLANIM
--   Supabase SQL Editor yalnız SON sonucu gösterir. BÖLÜM 1 ve BÖLÜM 2'yi
--   TEK TEK çalıştırıp her çıktıyı ayrı kaydedin.
--   Tablo yoksa BÖLÜM 1 boş döner; BÖLÜM 2 de boş döner (hata vermez).
--
-- OKUMA KURALI (25.11.2026 · R22-K2.2/N2 — koşullu; tek satırdan hüküm çıkarmayın)
--   BÖLÜM 1: relrowsecurity = true  -> RLS AÇIK (politikalar süzgeç uygular)
--             relrowsecurity = false -> RLS KAPALI.
--               BU TEK BAŞINA "anon erişimi açık" DEMEK DEĞİLDİR.
--               RLS kapalıyken erişim TABLO YETKİLERİNE bağlıdır:
--                 · yetki YOK   -> anon yine okuyamaz/yazamaz (erişim kapalı),
--                 · yetki VAR   -> satırların TAMAMI görünür (RLS süzgeci yok).
--               Hüküm ancak Q-A3 (tablo yetkileri) ile BİRLİKTE verilir.
--               Görev ayrımı: Q-A2 = RLS bayrakları/politika envanteri,
--                             Q-A3 = tablo yetkileri (RLS'i hesaba KATMAZ).
--             relforcerowsecurity = false -> tablo sahibi ve `postgres`
--               (BYPASSRLS/sahip) RLS'i ATLAR; Studio oturumu bu sorgular için
--               normalde `postgres`'tir. Yani bu dosya satır görünürlüğünü
--               ÖLÇMEZ, yalnız yapılandırmayı listeler.
--             Satır hiç yoksa tablo mevcut değildir ("güvenli" sayılmaz).
--   BÖLÜM 2: anon rolüne bir politika BULUNMASI tek başına "açık" veya "FAIL"
--             demek DEĞİLDİR (yanlış pozitif üretir). Birlikte okunması gerekenler:
--               (a) using_kosulu      — satırları kim görür (qual),
--               (b) with_check_kosulu — hangi satırlar yazılabilir,
--               (c) komut             — SELECT/INSERT/UPDATE/DELETE/ALL,
--               (d) politika_turu     — PERMISSIVE mi RESTRICTIVE mi,
--               (e) tablo yetkileri   — Q-A3 (yetki yoksa politika işlemez).
--             · anon + SELECT + dar `qual` + tablo SELECT yetkisi -> yalnız o
--               satırlar görünür; "açık" değil, KISITLI erişimdir.
--             · anon politikası var ama anon'un tablo yetkisi yok -> erişim YOK.
--             · politika YOK + RLS AÇIK -> varsayılan REDDET; istemci için tablo
--               erişilemez (tablo yetkisi yine Q-A3'te doğrulanmalı).
--
-- GÜVENLİK
--   Yalnız SELECT (katalog görünümleri). Yazma/DDL/GRANT yok.
--   Yan etkili fonksiyon yok. Kişisel veri yazdırmaz (yalnız tanım metni).
-- ============================================================================

-- ================== BÖLÜM 1) RLS BAYRAKLARI ================================
-- Beklenen: her üç tablo için relrowsecurity = true
select c.relname              as tablo,
       c.relrowsecurity       as rls_acik,
       c.relforcerowsecurity  as rls_zorunlu
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relkind in ('r', 'p')
   and c.relname in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by c.relname;

-- ================== BÖLÜM 2) POLİTİKA ENVANTERİ ============================
-- qual        : SELECT/UPDATE/DELETE için USING koşulu
-- with_check  : INSERT/UPDATE için WITH CHECK koşulu
-- NULL with_check + UPDATE politikası -> satır taşıma (oda takası) riski (T-32)
--
-- politika_turu (25.11.2026 · R22-K2.2/N3)
--   Kaynak: `pg_policies.permissive` — PostgreSQL sistem görünümünde METİN türünde
--   ('PERMISSIVE' | 'RESTRICTIVE'); altındaki katalog alanı `pg_policy.polpermissive`
--   (boolean, PG 10+). Doğrulandı: PG 15–19 dokümanlarında alan adı ve türü aynıdır.
--   · PERMISSIVE  : aynı tablo+komut için politikalar OR'lanır -> izin BİRLEŞİMİ.
--   · RESTRICTIVE : aynı tablo+komut için politikalar AND'lenir -> ek KISIT.
--                   İlgili komut için hiç PERMISSIVE politika yoksa RESTRICTIVE
--                   tek başına erişim AÇMAZ (varsayılan reddet sürer).
--   Bu alan yalnız raporlama amaçlıdır; politika DAVRANIŞINI değiştirmez.
select tablename    as tablo,
       policyname   as politika,
       permissive   as politika_turu,
       roles        as roller,
       cmd          as komut,
       qual         as using_kosulu,
       with_check   as with_check_kosulu
  from pg_policies
 where schemaname = 'public'
   and tablename in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by tablename, cmd, policyname;
