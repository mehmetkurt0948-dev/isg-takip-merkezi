-- FAZ-3.5 / B-1 — başlık, "Canlı uygulama kaydı" ile tutarlı hâle getirildi;
-- `04` sonradan çalıştırılırsa bu dosyanın TEKRAR uygulanması gerektiği yazıldı.
-- UYGULANDI: 20.12.2026 canlıya uygulandı; 21.12.2026 katalog sorgusu ile
-- doğrulandı (canlı pilot Supabase projesi, `information_schema` denetimi).
-- Yalnızca pilot proje içindir; başka bir veritabanında çalıştırmadan önce
-- bağımsız inceleme ve kullanıcı onayı gerekir. `04` bu dosyadan SONRA
-- çalıştırılırsa bu dosya TEKRAR uygulanmalıdır (04, `isg_denetim_yazabilir`
-- fonksiyonunu eski gevşek gövdesiyle geri yazar).
--
-- İSG Takip Merkezi — P0-B.5 / 07: `isg_denetim_yazabilir` YAZMA kapsamının
-- sıkılaştırılması (FAZ-1b · OpenCode bulgusu O-2)
--
-- SORUN (04 §1.14): `public.isg_denetim_yazabilir(p_user, p_isyeri)` yalnız
-- `p_user is not null` koşulunu arıyordu; `p_isyeri is null` ise TRUE, doluysa
-- `isg_isyeri` tablosunda böyle bir işyeri OLMASA ve kullanıcı o işyerinin
-- OSGB'sinde ÜYE OLMASA bile TRUE dönüyordu. Sonuç: `isg_denetim_iz_insert`
-- politikası (`with check (kullanici_id = auth.uid() and
-- isg_denetim_yazabilir(auth.uid(), isyeri_id))`, 04 §6) herhangi bir oturumlu
-- kullanıcının HERHANGİ bir işyeri için denetim izi satırı eklemesine izin
-- veriyordu: pasif üyelik, rol kısıtı ve OSGB/işyeri bağı yoktu (append-only
-- izin bütünlüğü bozulur; yanıltıcı iz yazılabilirdi).
--
-- DÜZELTME: yazma kapsamı, okuma yardımcısı `isg_denetim_gorebilir`
-- (04 §1.13) ile AYNI kurala bağlanır:
--   · `p_user` için AKTİF (`aktif = true`) bir `isg_uyelik` satırı olmalıdır,
--   · iz kaydı bir işyerine bağlıysa (`p_isyeri is not null`): üyenin rolü
--     ('sistemYoneticisi', 'osgbMuduru', 'yonetici') olmalı ve işyeri
--     kullanıcının OSGB'sine ait olmalıdır (`iy.osgb_id = u.osgb_id`),
--   · iz kaydı işyeri bağlantısız ise (`p_isyeri is null`): yalnız
--     'sistemYoneticisi'.
-- Bu koşullar 04 §1.13'teki `isg_denetim_gorebilir` gövdesiyle BİREBİR aynıdır
-- (rol listesi ve OSGB bağı dâhil); tek fark işlev adıdır. Amaç: yazma kapsamı
-- = okuma kapsamı.
-- Böylece `yetkili`, `goruntuleyici`, `isgUzmani`, `dsp` gibi roller, pasif
-- üyeler ve hiç üyeliği olmayan hesaplar denetim izine YAZAMAZ (fail-closed).
-- Yazma kapsamı okuma kapsamından GENİŞ OLAMAZ: `isg_denetim_iz_select`
-- zaten yalnız bu kümeye satır gösterir; kapsam dışına yazılan bir iz satırı
-- kimse tarafından okunamaz ve yalnız gürültü/yanlış iz üretirdi.
--
-- NEDEN AYRI DOSYA: `01`–`05` dosyaları canlı DB'de çalıştırılmıştır ve
-- DEĞİŞTİRİLMEZ (04 yeniden çalıştırılsa eski gevşek gövdeyi geri yazardı).
-- Bu dosya idempotenttir (`create or replace function`); imza
-- (`(uuid, uuid) returns boolean`), `language sql`, `stable`,
-- `SECURITY DEFINER` ve `search_path` AYNEN korunur. 04 §8.1 (4b) kapanış
-- kapısı politikaların hâlâ `isg_denetim_yazabilir` çağırdığını, §8.1 (3)
-- fonksiyon yetkilerini denetlemeye devam eder; politika ADI ve tablo
-- değişmediği için 04 ve 05 sorguları olduğu gibi geçerlidir.
--
-- SINIRLAR (bilinçli):
--   · RLS politikası, tablo ve sütun DEĞİŞMEZ; `04`/`05` yeniden
--     çalıştırılmaz, yeni sütun eklenmez.
--   · Okuma kapsamı (`isg_denetim_gorebilir`) bu dosyanın konusu DEĞİLDİR.
--   · Hesap düzeyi (`isyeri_id is null`) iz kayıtları yalnız
--     `sistemYoneticisi` tarafından yazılabilir/okunabilir. Başka roller için
--     hesap düzeyi iz gerekiyorsa bu, sunucu taraflı yazım (Edge Function /
--     `service_role`) ile ayrı bir karar olarak ele alınmalıdır.
--   · İstemci (`assets/js` → `bulut.js` `pilotDenetimIzYaz`) bu tabloya artık
--     YAZAR (FAZ-3.2): işyeri ekleme/düzenlemede `isg_denetim_iz` kaydı oluşur;
--     yazma yalnız `Bearer <access_token>` ile ve bu dosyadaki kapsam kuralına
--     (aktif üyelik + rol + OSGB bağı) uyarak yapılır.
--
-- Kapanış kapısı (fail-closed): fonksiyon beklenen imzayla yoksa, SECURITY
-- DEFINER değilse, `search_path` sabitlenmemişse, gövdesinde aktif üyelik/rol
-- allowlist denetimi yoksa, `authenticated` EXECUTE taşımıyorsa, `PUBLIC` ya
-- da `anon` EXECUTE taşıyorsa veya `isg_denetim_iz_insert` politikası bu
-- yardımcıyı çağırmıyorsa `raise exception` (42501) atılır ve transaction'ın
-- tamamı geri alınır.

begin;

-- =============== 1) YARDIMCI FONKSİYON (sıkılaştırılmış, idempotent) =======
create or replace function public.isg_denetim_yazabilir(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1 from public.isg_uyelik u
     where u.user_id = p_user and u.aktif = true
       and (
         (p_isyeri is null and u.rol = 'sistemYoneticisi')
         or (
           p_isyeri is not null
           and u.rol in ('sistemYoneticisi', 'osgbMuduru', 'yonetici')
           and exists (
             select 1 from public.isg_isyeri iy
              where iy.id = p_isyeri and iy.osgb_id = u.osgb_id
           )
         )
       )
  );
$$;

comment on function public.isg_denetim_yazabilir(uuid, uuid) is
  'P0-B.5/O-2 (07): isg_denetim_iz INSERT kapsamı — aktif üyelik + rol allowlist (sistemYoneticisi, osgbMuduru, yonetici) + kendi OSGB işyeri bağı; işyeri bağlantısız (isyeri_id null) kayıt yalnız sistemYoneticisi. Okuma kapsamı isg_denetim_gorebilir ile aynıdır; yetkili/goruntuleyici/isgUzmani/dsp yazamaz.';

-- =============== 2) YETKİLER (04 §6 döngüsüyle aynı sonuç) =================
-- `create or replace` mevcut ACL'i korur; yine de açıkça yazılır: yalnız
-- `authenticated` çalıştırır, `PUBLIC` ve `anon` çalıştıramaz.
revoke all on function public.isg_denetim_yazabilir(uuid, uuid) from public, anon;
grant execute on function public.isg_denetim_yazabilir(uuid, uuid) to authenticated;

-- =============== 3) KAPANIŞ DOĞRULAMASI (fail-closed) ====================
do $kapi$
declare
  fn    oid := to_regprocedure('public.isg_denetim_yazabilir(uuid, uuid)');
  govde text;
begin
  if fn is null then
    raise exception 'P0-B.5/O-2/07 BAŞARISIZ: public.isg_denetim_yazabilir(uuid, uuid) bulunamadı'
      using
        errcode = '42501',
        hint    = 'Önce 01→05 sırası uygulanmış olmalıdır; fonksiyon 04 §1.14 ile kurulur.';
  end if;

  select p.prosrc into govde from pg_proc p where p.oid = fn;

  if not (select p.prosecdef from pg_proc p where p.oid = fn)
     or pg_get_function_result(fn) <> 'boolean'
     or not exists (
       select 1
         from pg_proc p, unnest(coalesce(p.proconfig, array[]::text[])) c
        where p.oid = fn and c like 'search_path=%'
     ) then
    raise exception 'P0-B.5/O-2/07 BAŞARISIZ: isg_denetim_yazabilir imza/SECURITY DEFINER/search_path beklentisi karşılanmadı'
      using
        errcode = '42501',
        hint    = 'Fonksiyon `returns boolean`, `security definer` ve sabit `search_path` ile yeniden oluşturulmalıdır.';
  end if;

  -- Gövde kanıtı: eski gevşek koşul (yalnız `p_user is not null`) geri gelirse
  -- kapı kapanır; aktif üyelik ve rol allowlist denetimi gövdede aranır.
  if coalesce(govde, '') not like '%aktif = true%'
     or govde not like '%sistemYoneticisi%' then
    raise exception 'P0-B.5/O-2/07 BAŞARISIZ: gövdede aktif üyelik / rol allowlist denetimi yok (gevşek yazma kapsamı geri gelmiş olabilir)'
      using errcode = '42501';
  end if;

  if not has_function_privilege('authenticated', fn, 'execute') then
    raise exception 'P0-B.5/O-2/07 BAŞARISIZ: authenticated için EXECUTE yok; INSERT politikası değerlendirilemez'
      using errcode = '42501';
  end if;

  if exists (
       select 1
         from pg_proc p,
              aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.oid = fn
          and a.grantee = 0
          and a.privilege_type = 'EXECUTE'
     )
     or has_function_privilege('anon', fn, 'execute') then
    raise exception 'P0-B.5/O-2/07 BAŞARISIZ: PUBLIC veya anon EXECUTE yetkisi açık'
      using
        errcode = '42501',
        hint    = 'Yetki `revoke all ... from public, anon` ve `grant execute ... to authenticated` ile daraltılmalıdır.';
  end if;

  if not exists (
    select 1
      from pg_policies pp
     where pp.schemaname = 'public'
       and pp.tablename = 'isg_denetim_iz'
       and pp.policyname = 'isg_denetim_iz_insert'
       and coalesce(pp.with_check, '') like '%isg_denetim_yazabilir%'
  ) then
    raise exception 'P0-B.5/O-2/07 BAŞARISIZ: isg_denetim_iz_insert politikası isg_denetim_yazabilir çağırmıyor'
      using errcode = '42501';
  end if;

  raise notice 'P0-B.5/O-2/07 DOĞRULANDI: isg_denetim_yazabilir aktif üyelik + rol allowlist + OSGB işyeri bağı ile sınırlı (fail-closed).';
end
$kapi$;

commit;
