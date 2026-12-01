-- İSG Takip Merkezi — P0-B/c: YETKİ KAYNAĞI TEKLİĞİ (istemci-güvenen yetkilendirmenin kapatılması)
--
-- DURUM: HAZIRLIK — BUGÜN UYGULANAMAZ. Dosyanın §1 kapısı, ön koşullar
-- sağlanmazsa betiği kendisi durdurur (fail-loud). Canlı projede ÇALIŞTIRILMADI.
--
-- ÇÖZDÜĞÜ BULGU (P0-B-3 — istemci-güvenen yetkilendirme)
--   20261112 "TEK YETKİ KAYNAĞI: public.isg_uyelik.rol" ilkesini RLS'te kurdu.
--   ANCAK uygulama hâlâ yetkiyi `public.isg_veri.veri->'kullanicilar'[]`
--   dizisindeki alanlardan okuyor:
--       rol, aktif, kurumId, isyerleri, tumIsyerleri
--   ve bu dizi, yazma yetkisi olan HER oturum tarafından değiştirilebiliyor
--   (20261112: UPDATE ... using isg_uye_yazar(oda)). Yani:
--       · "yazabilen" bir kullanıcı (ör. 'yetkili'), JSONB'de kendi rolünü
--         'sistemYoneticisi' yapıp başka cihazlara da yönetici olarak
--         görünebilir (kalıcı dikey yetki yükseltmesi),
--       · kendi `aktif` bayrağını açabilir, `kurumId`/`isyerleri` kapsamını
--         genişletebilir (yatay yetki genişlemesi).
--   Bu, RLS'in "tek kaynak" kararını istemci gövdesi üzerinden atlatır.
--   P0-B'de bu boşluk TAMAMEN kapatılamaz; çünkü kapatmak için kullanıcı
--   kimliğinin `auth.users` ile eşlenmesi ve yetkinin yalnız `isg_uyelik`ten
--   okunması gerekir (L5 / R4 Auth geçişi). Bu dosya o geçişten sonra
--   uygulanacak DB tarafı kilittir.
--
-- ======================= 0) ÖN KOŞULLAR (hepsi zorunlu) ===================
--   0.1 20261112 UYGULANMIŞ (isg_uye / isg_uye_yazar var, isg_veri RLS açık).
--   0.2 `public.isg_uyelik` DOLU: her uygulama kullanıcısı için `kullanici_id`
--       = `auth.users.id` olacak şekilde bir üyelik satırı var ve `rol` doğru.
--   0.3 `veri->'kullanicilar'[].id` değerleri `auth.users.id` (uuid) ile
--       BİREBİR eşleşiyor. Eşleşmiyorsa trigger hiçbir yazımı geçirmez
--       (uygulama tamamen yazamaz hâle gelir).
--   0.4 İstemci, kullanıcı listesini `isg_uyelik` ile aynı değerlerle yazıyor
--       (rol/aktif/kurumId/isyerleri). Aksi hâlde meşru yazımlar reddedilir.
--   0.5 Bakım penceresi + geri alma provası yapılmış olmalı (§4).
--   NOT: 0.2-0.4 sağlanmadan bu dosya uygulanırsa kullanıcı/rol yönetimi
--   TAMAMEN durur. Bu yüzden §1 kapısı dosyanın kendisini durdurur.
--
-- KAPSAM
--   · `isg_veri` üzerine BEFORE UPDATE trigger: yetki alanları (rol, aktif,
--     kurumId, isyerleri, tumIsyerleri) değişiyorsa
--       (a) çağıran `isg_uye_yazar(oda)` olmalı,
--       (b) yazılan değer `isg_uyelik`teki değerle AYNI olmalı.
--   · service_role / postgres muaf (panel ve bakım işleri).
--
-- KAPSAM DIŞI
--   · Okuma yolu (istemci hâlâ JSONB'deki rolü okuyor) DEĞİŞMEZ: bu dosya
--     veriyi doğrular, istemcinin nereden okuduğunu değiştirmez. Tek kaynak
--     okuması istemci kod değişikliğidir (rapor §9 K-1).
--   · Parola alanları: 20261115'in konusu.
--   · Yeni tablo/kolon eklenmez; `isg_veri` şeması DEĞİŞMEZ.
--
-- İDEMPOTENTLİK
--   · `create or replace function` + `drop trigger if exists` + `create trigger`
--     tekrar çalıştırmada güvenlidir.

begin;

-- ======================= 1) UYGULANABİLİRLİK KAPISI =======================
-- Bu blok başarısız olursa trigger OLUŞTURULMAZ; betik "uygulanamaz" diyerek
-- biter. Amaç: veri modeli hazır değilken uygulamayı kilitlememek.
do $hazir$
declare
  aktif_uyelik int;
  toplam_uyelik int;
  kullanici int;
  eslesmeyen int;
  eksik_uyelik int;
begin
  if to_regclass('public.isg_uyelik') is null then
    raise exception 'P0-B/c UYGULANAMAZ: public.isg_uyelik yok (20261111 uygulanmamış)'
      using errcode = '42P01';
  end if;

  select count(*), count(*) filter (where aktif is true)
    into toplam_uyelik, aktif_uyelik
    from public.isg_uyelik;

  if toplam_uyelik = 0 or aktif_uyelik = 0 then
    raise exception
      'P0-B/c UYGULANAMAZ: isg_uyelik boş (toplam=%, aktif=%). Önce üyelik satırlarını doldurun.',
      toplam_uyelik, aktif_uyelik
      using
        errcode = '42501',
        hint    = 'R4/L5 Auth geçişi tamamlanmadan bu betiği uygulamayın.';
  end if;

  select count(*) into kullanici
    from public.isg_veri v,
         jsonb_array_elements(
           case when jsonb_typeof(v.veri->'kullanicilar') = 'array'
                then v.veri->'kullanicilar' else '[]'::jsonb end) k;

  select count(*) into eslesmeyen
    from public.isg_veri v,
         jsonb_array_elements(
           case when jsonb_typeof(v.veri->'kullanicilar') = 'array'
                then v.veri->'kullanicilar' else '[]'::jsonb end) k
   where not exists (
           select 1 from public.isg_uyelik m
            where m.kullanici_id::text = (k->>'id')
              and m.oda = v.oda
         );

  if kullanici > 0 and eslesmeyen > 0 then
    raise exception
      'P0-B/c UYGULANAMAZ: % kullanıcının isg_uyelik eşleşmesi yok (toplam kullanıcı=%)',
      eslesmeyen, kullanici
      using
        errcode = '42501',
        hint    = 'kullanicilar[].id değerleri auth.users.id ile eşlenmeli ve her biri için isg_uyelik satırı olmalı.';
  end if;

  -- Aynı kullanıcı için birden fazla üyelik satırı varsa "tek kaynak" belirsizdir.
  select count(*) into eksik_uyelik
    from (
      select m.kullanici_id, m.oda
        from public.isg_uyelik m
       group by m.kullanici_id, m.oda
      having count(*) > 1
    ) q;
  if eksik_uyelik > 0 then
    raise exception 'P0-B/c UYGULANAMAZ: % (kullanıcı, oda) için mükerrer üyelik var',
      eksik_uyelik using errcode = '21000';
  end if;

  raise notice 'P0-B/c HAZIRLIK KONTROLÜ GEÇTİ: üyelik=%, aktif=%, kullanıcı=%',
    toplam_uyelik, aktif_uyelik, kullanici;
end
$hazir$;


-- ======================= 2) TRIGGER (tek kaynak kilidi) ====================
-- Kural özeti:
--   · `rol` ve `aktif` değişiyorsa  -> değer `isg_uyelik` ile AYNI olmalı.
--   · `kurumId`, `isyerleri`, `tumIsyerleri` değişiyorsa -> yalnız yazabilen
--     rol (isg_uye_yazar) değiştirebilir. (Bunların isg_uyelik karşılığı
--     sürümden sürüme değişebildiği için değer eşitliği ZORLANMAZ.)
--   · Yeni kullanıcı ekleme bu trigger'la KAPALIDIR: kullanıcılar önce
--     isg_uyelik'te (panel/service_role) oluşturulur.
--   · service_role / postgres / supabase_admin muaf.
create or replace function public.isg_p0b_yetki_kaynak_korumasi()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $fn$
declare
  kimlik_alanlari constant text[] := array['rol', 'aktif'];
  kapsam_alanlari constant text[] := array['kurumId', 'isyerleri', 'tumIsyerleri'];
  yeni_kayit jsonb;
  eski_kayit jsonb;
  alan text;
  kimlik_degisti boolean;
  kapsam_degisti boolean;
  hedef_rol text;
  hedef_aktif boolean;
  yeni_rol text;
  yeni_aktif_metin text;
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;

  if jsonb_typeof(new.veri->'kullanicilar') is distinct from 'array' then
    return new;  -- kullanıcı listesi yok/değişmiyor: bu trigger'ın konusu değil
  end if;

  if (select auth.uid()) is null then
    raise exception 'P0-B/c: oturum kimliği yok; kullanıcı yetki alanları yazılamaz'
      using errcode = '42501';
  end if;

  -- İkinci kat: RLS zaten isg_uye_yazar istiyor; burada niyeti açıkça reddediyoruz.
  if not public.isg_uye_yazar(new.oda) then
    raise exception 'P0-B/c: % odasında yazma yetkisi yok', new.oda
      using errcode = '42501';
  end if;

  for yeni_kayit in
    select value from jsonb_array_elements(new.veri->'kullanicilar')
  loop
    select e into eski_kayit
      from jsonb_array_elements(
             case when jsonb_typeof(old.veri->'kullanicilar') = 'array'
                  then old.veri->'kullanicilar' else '[]'::jsonb end) e
     where e->>'id' = (yeni_kayit->>'id')
     limit 1;

    if eski_kayit is null then
      raise exception
        'P0-B/c: yeni kullanıcı ekleme kapalı (id=%). Önce isg_uyelik satırını oluşturun.',
        coalesce(yeni_kayit->>'id', '(id yok)')
        using errcode = '42501';
    end if;

    kimlik_degisti := false;
    foreach alan in array kimlik_alanlari loop
      if coalesce(eski_kayit -> alan, 'null'::jsonb)
         is distinct from coalesce(yeni_kayit -> alan, 'null'::jsonb) then
        kimlik_degisti := true;
      end if;
    end loop;

    kapsam_degisti := false;
    foreach alan in array kapsam_alanlari loop
      if coalesce(eski_kayit -> alan, 'null'::jsonb)
         is distinct from coalesce(yeni_kayit -> alan, 'null'::jsonb) then
        kapsam_degisti := true;
      end if;
    end loop;

    -- Kapsam değişimi buraya kadar geldiyse çağıran zaten isg_uye_yazar.
    -- Kimlik (rol/aktif) değişiminde değer EŞİTLİĞİ ayrıca aranır.
    continue when not kimlik_degisti;

    select m.rol, m.aktif
      into hedef_rol, hedef_aktif
      from public.isg_uyelik m
     where m.kullanici_id::text = (yeni_kayit->>'id')
       and m.oda = new.oda
     limit 1;

    if hedef_rol is null then
      raise exception 'P0-B/c: (kullanıcı=%, oda=%) için isg_uyelik satırı yok',
        coalesce(yeni_kayit->>'id', '(id yok)'), new.oda
        using errcode = '42501';
    end if;

    yeni_rol := lower(btrim(coalesce(yeni_kayit->>'rol', '')));
    if yeni_rol <> lower(btrim(hedef_rol)) then
      raise exception
        'P0-B/c: rol isg_uyelik ile uyuşmuyor (yazılan=%, kaynak=%)',
        yeni_rol, hedef_rol
        using
          errcode = '42501',
          hint    = 'Rol değişikliği isg_uyelik üzerinden (panel) yapılmalıdır; JSONB rol alanı yalnız yansıdır.';
    end if;

    yeni_aktif_metin := lower(btrim(coalesce(yeni_kayit->>'aktif', 'true')));
    if yeni_aktif_metin not in ('true', 'false') then
      raise exception 'P0-B/c: aktif alanı boolean metni olmalı (gelen=%)', yeni_aktif_metin
        using errcode = '22P02';
    end if;

    if (yeni_aktif_metin = 'true') is distinct from coalesce(hedef_aktif, true) then
      raise exception
        'P0-B/c: aktif bayrağı isg_uyelik ile uyuşmuyor (yazılan=%, kaynak=%)',
        yeni_aktif_metin, coalesce(hedef_aktif, true)
        using errcode = '42501';
    end if;

    -- kapsam_degisti burada bilinçli olarak kullanılmaz; yukarıdaki
    -- isg_uye_yazar süzgeci kapsam genişletmesini zaten yetkiye bağlar.
  end loop;

  return new;
end
$fn$;

comment on function public.isg_p0b_yetki_kaynak_korumasi() is
  'P0-B/c: isg_veri.veri->kullanicilar icindeki yetki alanlarini isg_uyelik ile hizalar; istemci govdesinden yetki yukseltmesini engeller. service_role muaftir.';

revoke all on function public.isg_p0b_yetki_kaynak_korumasi() from public, anon, authenticated;

drop trigger if exists isg_veri_p0b_yetki_kaynak on public.isg_veri;
create trigger isg_veri_p0b_yetki_kaynak
  before update on public.isg_veri
  for each row
  execute function public.isg_p0b_yetki_kaynak_korumasi();


commit;

-- ======================= 3) UYGULAMA ÖNCESİ ENVANTER (yorum) ==============
-- Trigger'ı kurmadan ÖNCE hangi kullanıcıların JSONB rolü `isg_uyelik`ten
-- FARKLI? Fark varsa trigger meşru yazımları da reddeder; önce hizalayın.
--
--   select v.oda,
--          k->>'id'                as kullanici_id,
--          k->>'rol'               as jsonb_rol,
--          m.rol                   as uyelik_rol,
--          k->>'aktif'             as jsonb_aktif,
--          m.aktif                 as uyelik_aktif
--     from public.isg_veri v,
--          jsonb_array_elements(v.veri->'kullanicilar') k
--     left join public.isg_uyelik m
--            on m.kullanici_id::text = (k->>'id')
--           and m.oda = v.oda
--    where m.kullanici_id is null
--       or lower(btrim(coalesce(k->>'rol', ''))) <> lower(btrim(coalesce(m.rol, '')))
--       or coalesce((k->>'aktif')::boolean, true) is distinct from coalesce(m.aktif, true);
--
-- Hizalama (KARAR: yetki kaynağı `isg_uyelik`tir; JSONB yansıya çekilir).
-- Bu bir VERİ DÜZELTMESİDİR; ayrı onay ve yedek gerektirir. Betik içinde
-- OTOMATİK ÇALIŞMAZ.
--
--   -- update public.isg_veri v
--   --    set veri = jsonb_set(v.veri, '{kullanicilar}', (
--   --          select jsonb_agg(
--   --                   case when m.rol is null then e
--   --                        else e || jsonb_build_object('rol', m.rol, 'aktif', m.aktif)
--   --                   end order by ord)
--   --            from jsonb_array_elements(v.veri->'kullanicilar') with ordinality t(e, ord)
--   --            left join public.isg_uyelik m
--   --                   on m.kullanici_id::text = (e->>'id') and m.oda = v.oda))
--   --  where v.oda = '<ODA>';
--
-- ======================= 4) DOĞRULAMA TESTLERİ =============================
--   -- 4.1 Trigger kurulu mu? (beklenen: isg_veri_p0b_yetki_kaynak)
--   select tgname, tgenabled
--     from pg_trigger
--    where tgrelid = 'public.isg_veri'::regclass and not tgisinternal;
--
--   -- 4.2 NEGATİF TEST (yetki yükseltme reddedilmeli). Supabase SQL
--   --     editöründe `service_role` ile çalıştığınız için muafiyet devreye
--   --     girer; test için authenticated rolünü taklit edin:
--   --       set local role authenticated;
--   --       select set_config('request.jwt.claims',
--   --              json_build_object('sub','<kullanici_uuid>','role','authenticated')::text, true);
--   --       update public.isg_veri
--   --          set veri = jsonb_set(veri, '{kullanicilar,0,rol}', '"sistemYoneticisi"')
--   --        where oda = '<ODA>';   -- BEKLENEN: exception 42501
--   --       reset role;
--
--   -- 4.3 POZİTİF TEST (meşru, kaynakla aynı yazım geçmeli):
--   --     aynı kullanıcı için `isg_uyelik.rol` değerini yazın; BEKLENEN: UPDATE 1.
--
--   -- 4.4 Yeni kullanıcı ekleme reddi (beklenen: exception 42501)
--
--   -- 4.5 P0-A regresyonu: yazabilen rol (yetkili) normal personel/dosya
--   --     kaydını yazmaya devam edebilmeli; salt-okur rol yazamamalı.
--   --     npm run test:p0a ve test/p0a_yetki_test.js sonuçları değişmemeli.
--
-- ======================= 5) GERİ ALMA (rollback) ==========================
--   drop trigger if exists isg_veri_p0b_yetki_kaynak on public.isg_veri;
--   drop function if exists public.isg_p0b_yetki_kaynak_korumasi();
--
-- Geri alma veri DEĞİŞTİRMEZ; yalnız kilidi kaldırır (P0-B-3 açığı geri gelir).
--
-- ======================= 6) KALAN BOŞLUK (bu dosya kapatmaz) ==============
--   1) OKUMA YOLU: istemci hâlâ `veri.kullanicilar[].rol` alanını okuyor
--      (assets/js/yetki.js / uygulama.js). Trigger yazmayı doğrular, okumayı
--      yönlendirmez. Tek kaynak okuması için istemci `isg_uyelik`/oturum
--      beyanına geçmelidir (R4/L5).
--   2) `isg_veri` INSERT yolu kapsam dışıdır: satırı ilk oluşturan çağrı
--      service_role değilse kullanıcı listesi doğrulanmadan yazılabilir.
--      Kurulum prosedürü satırı panelden (service_role) oluşturmalıdır.
--   3) `kurumId` / `isyerleri` / `tumIsyerleri` değer eşitliği ZORLANMAZ
--      (isg_uyelik'te birebir karşılığı sürümden sürüme değişebilir); yalnız
--      "yazabilen rol" süzgeci vardır. Yatay genişleme bu yüzden tam kapalı
--      değildir -> rapor §9 K-1.

