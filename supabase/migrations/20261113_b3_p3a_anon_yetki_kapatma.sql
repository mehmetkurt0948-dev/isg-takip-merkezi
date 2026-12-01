-- İSG Takip Merkezi — B3-3 P3-a düzeltme: `anon` fonksiyon EXECUTE yetkisinin kapatılması
--
-- DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR.
-- Hiçbir veritabanına bağlanılmadı; yalnız statik olarak denetlenmiştir.
--
-- ÇÖZDÜĞÜ BULGU (G2 / P3-a — anon EXECUTE sızıntısı)
--   `20261109_r4_v2_rol_parite.sql` §3 yetki bloğu yalnızca PUBLIC'ten geri alıyor:
--       revoke all on function public.isg_rol_normalize(text) from public;   (satır 174)
--   Ancak Supabase'de `postgres` rolü adına tanımlı VARSAYILAN YETKİLER
--   (pg_default_acl: postgres / public / function) her yeni fonksiyona `anon`
--   için DOĞRUDAN `anon=X` yazıyor. `from public` bu satırı KALDIRMAZ; çünkü
--   `anon` artık yetkiyi PUBLIC üzerinden değil, KENDİ adına tutuyor.
--
--   Doğrulama (kullanıcı tarafından test projesinde çalıştırıldı):
--     V-2 : dört `isg_rol_*` fonksiyonunda anon = true
--     V-3 : ACL kayıtlarında doğrudan `anon=X/postgres` girdisi
--     Ö-2 : üyelik grafiği temiz (anon, yetkili bir role doğrudan/dolaylı bağlı DEĞİL)
--           -> yani `revoke ... from anon` KESİN etkilidir, sessiz başarısızlık yok
--     Ö-3 : `postgres / public / function` varsayılan ACL'de `anon=X` (EXECUTE)
--           -> kök neden DOĞRULANDI
--     Ö-5 : depodaki 195 dosya tarandı; istemci bu dört fonksiyonu RPC ile
--           ÇAĞIRMIYOR (supabase-js/createClient/rpc/rest-v1-rpc yüzeyi YOK).
--           Fonksiyonlar yalnız 20261112 §politika gövdesinde (sunucu tarafı)
--           kullanılıyor -> istemci kırılma riski yok.
--
-- ÖN KOŞUL
--   20261109_r4_v2_rol_parite.sql UYGULANMIŞ olmalı (dört fonksiyon mevcut).
--   Fonksiyon yoksa `has_function_privilege` çağrısı hata verir; bu bilinçlidir
--   (fail-loud): yanlış sırada uygulama sessizce geçmemelidir.
--
-- KAPSAM
--   · Yalnız `anon` rolünün DÖRT fonksiyon üzerindeki DOĞRUDAN EXECUTE yetkisi.
--   · `authenticated` ve `service_role` yetkileri AÇIKÇA yeniden verilir (korunur).
--
-- KAPSAM DIŞI (bilinçli — bu dosyada YAPILMAZ)
--   · `ALTER DEFAULT PRIVILEGES`: varsayılan yetki kaydı DEĞİŞTİRİLMEZ. Yani
--     BUNDAN SONRA oluşturulacak fonksiyonlara `anon` yine otomatik EXECUTE
--     alacaktır. Bu, ayrı bir aşamanın (varsayılan yetki daraltma) konusudur ve
--     bu dosyanın kapsamına ALINMAMIŞTIR.
--   · Fonksiyon gövdeleri, parametreler, dönüş türleri, `volatility`,
--     `security definer` ve `search_path` ayarları: DOKUNULMAZ.
--   · Tablo/indeks/RLS politikası/rol üyeliği: DOKUNULMAZ.
--   · `PUBLIC` yetkisi YENİDEN VERİLMEZ.
--   · `DROP FUNCTION` / `CREATE OR REPLACE FUNCTION` KULLANILMAZ.
--
-- İDEMPOTENTLİK NOTU (ikinci çalıştırma)
--   PostgreSQL, verilmemiş bir yetkiyi geri alırken HATA vermez; şu UYARIYI verir:
--       WARNING:  no privileges could be revoked for "isg_rol_normalize"
--   (veya `... for role "anon"` biçiminde). Bu bir uyarıdır, betiği durdurmaz.
--   `GRANT ... TO authenticated, service_role` zaten verilmişse sessizce no-op olur.
--   `DO` kontrolü ikinci çalıştırmada da `false` görüp başarıyla biter.
--   Yani bu dosya tekrar tekrar güvenle çalıştırılabilir.

begin;

-- ======================= 1) `anon` EXECUTE YETKİSİNİ KALDIR =================
-- `revoke all` bilinçlidir: ileride fonksiyona başka bir yetki eklenirse de
-- `anon` tarafı temiz kalsın. Şu an bu fonksiyonlarda tek yetki EXECUTE'tır.
revoke all on function public.isg_rol_normalize(text) from anon;
revoke all on function public.isg_rol_kanonik(text)   from anon;
revoke all on function public.isg_rol_yazar(text)     from anon;
revoke all on function public.isg_rol_taniyor(text)   from anon;

-- ======================= 2) GEREKLİ ROLLERİN YETKİSİNİ KORU =================
-- Bu satırlar 20261109 ile aynı hedef kümeyi AÇIKÇA yineler; böylece dosya tek
-- başına okunduğunda "kim çalıştırabilir" sorusu yorumsuz yanıtlanır.
-- `public` / `anon` bu listede YOKTUR.
grant execute on function public.isg_rol_normalize(text) to authenticated, service_role;
grant execute on function public.isg_rol_kanonik(text)   to authenticated, service_role;
grant execute on function public.isg_rol_yazar(text)     to authenticated, service_role;
grant execute on function public.isg_rol_taniyor(text)   to authenticated, service_role;

-- ======================= 3) KAPANIN KANITI (fail-closed kapı) ===============
-- Amaç: "revoke çalıştı" varsayımıyla devam etmemek. Dört fonksiyonun HER BİRİ
-- için `anon` yetkisi yeniden SORULUR. `revoke` herhangi bir nedenle etkisiz
-- kaldıysa exception atılır ve `commit`e ULAŞILMAZ -> açık transaction'ın
-- TAMAMI geri alınır.
--
-- DİKKAT: `has_function_privilege` yetkinin DOĞRUDAN mı yoksa PUBLIC/dolaylı
-- yolla mı geldiğini AYIRT ETMEZ. Bu bilinçlidir: sorumuz "anon bu fonksiyonu
-- çalıştırabilir mi?" sorusudur. PUBLIC yolu 20261109'da kapatıldığı için bu
-- kontrol pratikte yalnız doğrudan grant'ı ölçer.
do $$
declare
  hedefler constant text[] := array[
    'public.isg_rol_normalize(text)',
    'public.isg_rol_kanonik(text)',
    'public.isg_rol_yazar(text)',
    'public.isg_rol_taniyor(text)'
  ];
  hedef text;
  kalan text[] := '{}';
begin
  foreach hedef in array hedefler loop
    if has_function_privilege('anon', hedef, 'EXECUTE') then
      kalan := kalan || hedef;
    end if;
  end loop;

  if array_length(kalan, 1) is not null then
    raise exception
      'P3-a düzeltmesi BAŞARISIZ: anon hâlâ şu fonksiyon(lar)ı çalıştırabiliyor -> %',
      array_to_string(kalan, ', ')
      using
        errcode = '42501',
        hint    = 'Bu betik transaction''ı geri alır. anon yetkisinin kaynağını bulun (pg_auth_members / pg_default_acl / elle verilmiş grant) ve düzeltmeyi yeniden tasarlayın.';
  end if;

  raise notice
    'P3-a düzeltmesi DOĞRULANDI: 4/4 fonksiyonda anon EXECUTE yetkisi YOK; authenticated + service_role korunuyor.';
end
$$;

commit;

-- ======================= 4) UYGULAMA SONRASI DOĞRULAMA =====================
-- Aşağıdaki sorgular YORUMDADIR (bu dosya çalıştırıldığında işlemez);
-- uygulama sonrası ayrı bir oturumda elle çalıştırılır.
--
--   -- 4.1 anon hâlâ çalıştırabiliyor mu? Beklenen: anon sütunu 4/4 false.
--   select p.proname as fonksiyon,
--          has_function_privilege('anon', p.oid, 'EXECUTE')          as anon,
--          has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
--          has_function_privilege('service_role', p.oid, 'EXECUTE')  as service_role
--     from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('isg_rol_normalize', 'isg_rol_kanonik',
--                        'isg_rol_yazar', 'isg_rol_taniyor')
--    order by p.proname;
--   -- Beklenen: anon = false (4/4), authenticated = true, service_role = true.
--
--   -- 4.2 Ham ACL: `anon=` girdisi KALMAMALI; `authenticated=` ve
--   --     `service_role=` girdileri KALMALI.
--   select p.proname as fonksiyon, p.proacl::text as acl
--     from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('isg_rol_normalize', 'isg_rol_kanonik',
--                        'isg_rol_yazar', 'isg_rol_taniyor')
--    order by p.proname;
--
--   -- 4.3 Regresyon: politika gövdesi bozulmadı mı?
--   select polname, cmd, qual from pg_policies
--    where schemaname = 'public' and tablename = 'isg_veri'
--    order by polname;
--
-- ======================= 5) AÇIK RİSK (bilinçli, kapsam dışı) ==============
--   1) `ALTER DEFAULT PRIVILEGES` DEĞİŞTİRİLMEDİ. Bu betikten sonra
--      `public` şemasında oluşturulacak her YENİ fonksiyona `anon` yine
--      otomatik EXECUTE alacaktır (pg_default_acl). Kalıcı çözüm ayrı
--      aşamadır; bu dosya YALNIZ mevcut dört fonksiyonu kapatır.
--   2) Depo dışı bir tüketici (mobil uygulama, harici entegrasyon) `anon`
--      anahtarıyla bu fonksiyonları çağırıyorsa o akış kırılır. Ö-5 taraması
--      depo içinde böyle bir çağrı BULMADI; depo dışı tüketici kanıtlanamaz.
--      İsteğe bağlı doğrulama: Supabase Logs -> API üzerinden son 7 günde
--      `/rpc/isg_rol_` isteği olup olmadığına bakılabilir (bu dosyanın işi değildir).
--   3) `isg_veri_anon` RLS politikası ve `anon` rolünün TABLO izinleri
--      DEĞİŞTİRİLMEDİ: B3 açığı bu betikten sonra da açıktır. Bu dosya
--      yalnızca fonksiyon EXECUTE sızıntısını kapatır.

