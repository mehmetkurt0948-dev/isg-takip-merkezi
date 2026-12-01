-- İSG Takip Merkezi — P0-B/a: `anon` rolünün paylaşılan kayda erişiminin KAPATILMASI
--
-- DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR.
-- Hiçbir veritabanına bağlanılmadı; yalnız statik olarak denetlenmiştir
-- (test/p0b_guvenlik_test.js). Uygulama YAZILI ONAY ve §0'daki ön koşullarla yapılır.
--
-- ÇÖZDÜĞÜ BULGU (P0-B-1 — anon tam okuma/yazma)
--   Canlı projede `public.isg_veri` üzerinde şu politika bulunuyor:
--       create policy "isg_veri_anon" on public.isg_veri
--         for all to anon using (true) with check (true);
--   Anon anahtarı istemci paketinde gömülüdür (assets/js/bulut-kimlik.js).
--   Sonuç: anahtarı ele geçiren HERKES tüm İSG kayıtlarını okuyabilir,
--   değiştirebilir ve silebilir. RLS "herkese açık" olduğu için bu bir
--   yetkilendirme açığıdır; anahtarın gizlenmesi çözüm değildir.
--
--   Önceki iki dosya bu açığı BİLİNÇLİ olarak kapsam dışı bıraktı:
--     · 20261112 §KAPSAM DIŞI  -> "anon kesimi ayrı aşama (B′/B)"
--     · 20261113 §5.3          -> "isg_veri_anon ve anon tablo izinleri DEĞİŞMEDİ"
--   Bu dosya o ayrı aşamanın (B) uygulanabilir hâlidir.
--
-- ======================= 0) ÖN KOŞULLAR (hepsi zorunlu) ===================
--   0.1 20261109 + 20261111 + 20261112 UYGULANMIŞ olmalı. Aksi hâlde
--       `authenticated` için güvenli politika yoktur; anon kapatılınca
--       HİÇBİR istemci okuyamaz (veri erişimi sıfırlanır; veri silinmez).
--   0.2 R4 Auth istemci geçişi TAMAMLANMIŞ olmalı: istemci artık `anon`
--       anahtarıyla değil, oturumlu (authenticated JWT) çağrı yapıyor.
--       GEÇİŞ TAMAMLANMADAN BU DOSYA UYGULANIRSA:
--         · bulut eşitleme (okuma + yazma) DURUR,
--         · uygulama yerel-only moda düşer (veri cihazda kalır, silinmez),
--         · çok cihazlı senkron çalışmaz.
--       Bu "bozulma" bilinçli bir fail-closed tercihidir; sessiz yetki
--       açığından iyidir. Yine de iş sürekliliği için 0.2'yi atlamayın.
--   0.3 `public.isg_uyelik` içinde en az bir AKTİF üyelik satırı olmalı; yoksa
--       authenticated kullanıcı da `isg_uye()` false alır ve veri görünmez.
--       Kontrol: §4.1 sorgusu (uygulama öncesi, ayrı oturumda).
--   0.4 `bulut-kimlik.js` içinde `sifreAktarimi: false` olmalı (şu an false).
--
-- KAPSAM
--   · `anon` rolünün `public.isg_veri` üzerindeki TÜM tablo yetkileri geri alınır.
--   · `isg_veri` üzerindeki anon politikası (`isg_veri_anon`) ADIYLA düşürülür.
--   · `isg_uyelik` / `isg_oda` / Model-1 kalıntı tabloları için `anon` yetkisi
--     idempotent olarak yeniden kapatılır (20261111 zaten kapatmıştı).
--   · `20261113`'ün kapattığı dört `isg_rol_*` fonksiyonu burada YENİDEN
--     DOĞRULANIR (kapatılmaz; zaten kapalı).
--
-- KAPSAM DIŞI (bilinçli)
--   · `authenticated`a verilen SELECT/INSERT/UPDATE izinleri ve politikalar
--     (20261112) DEĞİŞTİRİLMEZ. DELETE kapalı kalır.
--   · `ALTER DEFAULT PRIVILEGES` DEĞİŞTİRİLMEZ: bundan sonra oluşturulacak
--     TABLOLARA `anon` yine otomatik yetki alabilir. Kalıcı çözüm ayrı aşama.
--   · Tablo/veri SİLİNMEZ, taşınmaz. `drop table` / `truncate` YOKTUR.
--   · Yetki kaynağı (istemci JSONB'sindeki rol alanı) bu dosyanın konusu
--     DEĞİLDİR: bkz. 20261116.
--
-- İDEMPOTENTLİK
--   · `drop policy if exists` ve `revoke all` tekrar çalıştırmada no-op'tur.
--     PostgreSQL verilmemiş yetkiyi geri alırken yalnız WARNING üretir.
--   · `DO` kapısı ikinci çalıştırmada da "kalan yetki yok" görüp başarıyla biter.

begin;

-- ======================= 1) ANON POLİTİKASINI DÜŞÜR =======================
-- Politika adı 20261110_b3_anon_kapatma.sql başlığında ve B3 envanterinde
-- aynen geçer ("isg_veri_anon"). Var olmayan politika için no-op.
drop policy if exists "isg_veri_anon" on public.isg_veri;

-- ======================= 2) ANON TABLO YETKİLERİNİ KALDIR =================
-- `revoke all` bilinçlidir: SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/
-- TRIGGER yetkilerinin tamamı kapanır. Yeni yetki eklenirse de anon dışarıda kalır.
revoke all on table public.isg_veri from anon;

-- Savunma derinliği: 20261111/20261112 bu tabloları zaten kapatmıştı; tekrar
-- edilmesi zararsız, dosya tek başına okunduğunda resim tamamlanır.
revoke all on table public.isg_uyelik from anon;
revoke all on table public.isg_oda from anon;

-- Model-1 kalıntıları (uygulanmadı; bilinmeyen geçmişte var olabilir).
do $model1$
begin
  if to_regclass('public.isg_oda_sahip') is not null then
    execute 'revoke all on table public.isg_oda_sahip from anon';
  end if;
  if to_regclass('public.isg_oda_uyelik') is not null then
    execute 'revoke all on table public.isg_oda_uyelik from anon';
  end if;
end
$model1$;


-- ======================= 3) KAPANIN KANITI (fail-closed) ==================
-- Varsayımla devam etmiyoruz: her hedef için anon yetkisi YENİDEN SORULUR.
-- `has_table_privilege` DOĞRUDAN ve PUBLIC/dolaylı yolu AYIRT ETMEZ; sorumuz
-- "anon bu tabloyu kullanabilir mi?" olduğu için bu bilinçlidir.
-- Tek bir yetki bile kalmışsa exception atılır -> commit'e ULAŞILMAZ ->
-- açık transaction'ın TAMAMI geri alınır.
do $kapi$
declare
  tablolar constant text[] := array[
    'public.isg_veri',
    'public.isg_uyelik',
    'public.isg_oda'
  ];
  yetkiler constant text[] := array['SELECT', 'INSERT', 'UPDATE', 'DELETE'];
  t text;
  y text;
  kalan text[] := '{}';
  anon_politika int;
begin
  foreach t in array tablolar loop
    foreach y in array yetkiler loop
      if has_table_privilege('anon', t, y) then
        kalan := kalan || (t || ':' || y);
      end if;
    end loop;
  end loop;

  if array_length(kalan, 1) is not null then
    raise exception
      'P0-B/a BAŞARISIZ: anon hâlâ şu tablo yetkilerine sahip -> %',
      array_to_string(kalan, ', ')
      using
        errcode = '42501',
        hint    = 'Kaynağı bulun: elle verilmiş GRANT, PUBLIC üzerinden dolaylı yetki veya bir başka politika. Düzeltmeden bu betiği uygulamayın.';
  end if;

  -- RLS politikalarında `anon` (veya PUBLIC) hedefi KALMAMALI. Yetki kapalı
  -- olsa bile politika kalırsa ileride verilecek bir GRANT açığı geri açar.
  select count(*) into anon_politika
    from pg_policies
   where schemaname = 'public'
     and tablename in ('isg_veri', 'isg_uyelik', 'isg_oda')
     and ('anon' = any(roles) or roles = '{public}');

  if anon_politika > 0 then
    raise exception
      'P0-B/a BAŞARISIZ: % politikada hâlâ anon/PUBLIC hedefi var',
      anon_politika
      using
        errcode = '42501',
        hint    = 'pg_policies sorgusuyla adları listeleyin ve yalnız BİLİNEN adları düşürün (tahminle drop policy yazmayın).';
  end if;

  -- 20261113 kapanışı korunuyor mu? (Bu dosya onu yeniden açmamalı.)
  if has_function_privilege('anon', 'public.isg_rol_normalize(text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.isg_rol_kanonik(text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.isg_rol_yazar(text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.isg_rol_taniyor(text)', 'EXECUTE') then
    raise exception
      'P0-B/a BAŞARISIZ: anon isg_rol_* fonksiyonlarından birini çalıştırabiliyor'
      using
        errcode = '42501',
        hint    = '20261113_b3_p3a_anon_yetki_kapatma.sql uygulanmamış olabilir. Önce onu uygulayın.';
  end if;

  raise notice
    'P0-B/a DOĞRULANDI: anon; isg_veri/isg_uyelik/isg_oda üzerinde yetkisiz, anon politikası yok, isg_rol_* kapalı.';
end
$kapi$;

commit;

-- ======================= 4) UYGULAMA ÖNCESİ/SONRASI KONTROL ===============
-- Aşağıdaki sorgular YORUMDADIR; ayrı oturumda elle çalıştırılır.
--
--   -- 4.1 (ÖN KOŞUL 0.3) Aktif üyelik var mı? Beklenen: sayı >= 1.
--   select count(*) filter (where aktif is true) as aktif_uyelik,
--          count(*)                          as toplam_uyelik
--     from public.isg_uyelik;
--
--   -- 4.2 Anon yetkileri (beklenen: 0 satır)
--   select grantee, privilege_type
--     from information_schema.role_table_grants
--    where table_schema = 'public'
--      and table_name in ('isg_veri', 'isg_uyelik', 'isg_oda')
--      and grantee = 'anon';
--
--   -- 4.3 Anon/PUBLIC hedefli politika (beklenen: 0 satır)
--   select tablename, policyname, roles, cmd
--     from pg_policies
--    where schemaname = 'public'
--      and ('anon' = any(roles) or roles = '{public}');
--
--   -- 4.4 Authenticated yolu bozulmadı mı? (beklenen: DELETE yok)
--   select policyname, cmd, roles, qual is not null as has_qual,
--          with_check is not null as has_check
--     from pg_policies
--    where schemaname = 'public' and tablename = 'isg_veri'
--    order by policyname;
--
--   -- 4.5 Authenticated tablo izinleri (beklenen: SELECT/INSERT/UPDATE var,
--   --     DELETE yok)
--   select privilege_type
--     from information_schema.role_table_grants
--    where table_schema = 'public' and table_name = 'isg_veri'
--      and grantee = 'authenticated'
--    order by privilege_type;
--
-- ======================= 5) GERİ ALMA (rollback) ==========================
-- Bu dosya yalnız YETKİ ve POLİTİKA değiştirir; veri değiştirmez.
-- Geri alma: aşağıdaki iki satır eski (AÇIK) durumu geri getirir.
-- DİKKAT: geri alma, B3 açığını bilerek yeniden açar.
--
--   grant all on table public.isg_veri to anon;
--   create policy "isg_veri_anon" on public.isg_veri
--     for all to anon using (true) with check (true);
--
-- ======================= 6) AÇIK RİSK (bilinçli, kapsam dışı) =============
--   1) `ALTER DEFAULT PRIVILEGES` değiştirilmedi. Bu betikten sonra `public`
--      şemasında oluşturulacak her YENİ TABLOYA `anon` yine otomatik yetki
--      alabilir (pg_default_acl: postgres/public/table). Kalıcı çözüm ayrı
--      aşamadır ve mevcut tabloları etkilemez.
--   2) Depo dışı bir tüketici (mobil uygulama, harici entegrasyon) anon
--      anahtarıyla bu tabloyu okuyup yazıyorsa o akış kırılır. Depo içindeki
--      tek tüketici assets/js/bulut.js'tir ve R4 Auth geçişiyle beslenmelidir.
--      Doğrulama: Supabase Logs -> son 7 gün REST isteklerinde `apikey` rolü.
--   3) İstemci JSONB'sindeki `kullanicilar[].rol` alanı hâlâ yetki girdisidir
--      (yetkili bir oturum kendi rolünü yükseltebilir). Bu dosya onu KAPATMAZ;
--      bkz. 20261116.

