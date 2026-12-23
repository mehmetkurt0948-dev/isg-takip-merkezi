-- TASLAK: UYGULANMADI. Yalnızca yeni boş pilot Supabase projesi içindir. Gerçek veritabanında çalıştırmadan önce bağımsız inceleme ve kullanıcı onayı gerekir.
--
-- İSG Takip Merkezi — P0-B.5 / 02: çekirdek tablolar (OSGB, işyeri, üyelik,
-- işyeri görevlendirmesi)
--
-- K-4 (OSGB/işyeri veri izolasyonu) ÜÇ AYRI KOŞUL olarak modellenir:
--   (1) isg_uyelik: kullanıcının OSGB üyeliği (aktif)
--   (2) isg_uyelik_isyeri.erisim_izni: işyerine AÇIK veri erişimi
--   (3) isg_uyelik_isyeri.aktif_gorevlendirme + tarih aralığı: AKTİF GÖREVLENDİRME
-- Üçü ayrı sütunlardır; biri eksikse erişim yoktur (bkz. 04: isg_erisim_var).
--
-- KAPSAM DIŞI: personel, eğitim, dosya, risk gibi uygulama kayıtları bu
-- taslağın konusu değildir (personel tablosu ayrı aşamada eklenir).

begin;

-- ======================= 1) OSGB KİRACILARI ================================
create table if not exists public.isg_osgb (
  id         uuid primary key default gen_random_uuid(),
  ad         text not null check (length(btrim(ad)) between 2 and 200),
  aktif      boolean not null default true,
  olusturma  timestamptz not null default now()
);

comment on table public.isg_osgb is
  'OSGB kiracıları. Pilot kapsamında genellikle tek satır bulunur; veri izolasyonu OSGB üzerinden kurulur.';

-- ======================= 2) İŞYERİ =========================================
create table if not exists public.isg_isyeri (
  id             uuid primary key default gen_random_uuid(),
  osgb_id        uuid not null references public.isg_osgb(id) on delete restrict,
  ad             text not null check (length(btrim(ad)) between 2 and 200),
  tehlike_sinifi text not null check (tehlike_sinifi in ('az', 'tehlikeli', 'cok_tehlikeli')),
  aktif          boolean not null default true,
  olusturma      timestamptz not null default now(),
  unique (osgb_id, ad)
);

create index if not exists isg_isyeri_osgb_idx on public.isg_isyeri (osgb_id);
create index if not exists isg_isyeri_tehlike_idx on public.isg_isyeri (tehlike_sinifi);

comment on column public.isg_isyeri.tehlike_sinifi is
  'K-01=C uzman sınıfı eşiği bu sütuna göre hesaplanır: A→az/tehlikeli/cok_tehlikeli, B→az/tehlikeli, C→az.';

-- ======================= 3) KULLANICI ÜYELİĞİ ==============================
-- user_id = auth.users.id. Supabase Auth kullanıcısı silinirse üyelik de düşer.
create table if not exists public.isg_uyelik (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  osgb_id       uuid not null references public.isg_osgb(id) on delete restrict,
  rol           text not null check (rol in (
                  'sistemYoneticisi', 'osgbMuduru', 'yonetici', 'yetkili', 'goruntuleyici')),
  nitelik       text check (nitelik is null or nitelik in ('isgUzmani', 'isyeriHekimi', 'dsp')),
  uzman_sinifi  text check (uzman_sinifi is null or uzman_sinifi in ('A', 'B', 'C')),
  belge_bitis   date,
  aktif         boolean not null default true,
  olusturma     timestamptz not null default now(),
  unique (user_id, osgb_id),
  -- Uzman sınıfı yalnız İSG uzmanı için anlamlıdır; başka nitelikte sınıf tutulmaz.
  constraint isg_uyelik_sinif_nitelik check (uzman_sinifi is null or nitelik = 'isgUzmani'),
  -- P0-B.5: belge bitiş tarihi yalnız belge gerektiren nitelikte (hekim/DSP) tutulur.
  constraint isg_uyelik_belge_nitelik check (
    belge_bitis is null or nitelik in ('isyeriHekimi', 'dsp')
  )
);

create index if not exists isg_uyelik_user_idx on public.isg_uyelik (user_id);
create index if not exists isg_uyelik_osgb_idx on public.isg_uyelik (osgb_id);

comment on column public.isg_uyelik.belge_bitis is
  'Hekim/DSP belge bitiş tarihi (YYYY-MM-DD). NULL = süresiz belge (uygulamadaki hekimBelgesiGecerliMi ile uyumlu).';

-- ======================= 4) İŞYERİ ERİŞİMİ + GÖREVLENDİRME =================
-- K-4'ün (2) açık işyeri erişimi ve (3) aktif görevlendirme koşulları AYRI
-- sütunlardır: görevlendirme veri erişimi VERMEZ, erişim izni de
-- görevlendirme SAYILMAZ. İkisi birden ancak açıkça true ise erişim vardır.
create table if not exists public.isg_uyelik_isyeri (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users(id) on delete cascade,
  isyeri_id            uuid not null references public.isg_isyeri(id) on delete cascade,
  erisim_izni          boolean not null default false,
  aktif_gorevlendirme  boolean not null default false,
  baslangic_tarihi     date,
  bitis_tarihi         date,
  olusturma            timestamptz not null default now(),
  unique (user_id, isyeri_id),
  constraint isg_uyelik_isyeri_tarih
    check (bitis_tarihi is null or baslangic_tarihi is null or bitis_tarihi >= baslangic_tarihi)
);

create index if not exists isg_uyelik_isyeri_user_idx on public.isg_uyelik_isyeri (user_id);
create index if not exists isg_uyelik_isyeri_isyeri_idx on public.isg_uyelik_isyeri (isyeri_id);

comment on table public.isg_uyelik_isyeri is
  'Kullanıcı–işyeri ilişkisi. K-4: veri erişimi için erisim_izni=true, aktif görevlendirme için aktif_gorevlendirme=true ve tarih aralığı gerekir.';

-- ======================= 5) YETKİ YÜKSELTME VE K-4 KİLİTLERİ (TRIGGER) =====
-- P0-B.5 düzeltmesi: RLS (04) tek başına yetki yükseltmesini kapatmaz.
-- İki veri bütünlüğü kilidi trigger olarak kurulur. İkisi de SECURITY DEFINER
-- (iç sorgular FORCE RLS'e takılmasın) ve sabit `search_path` taşır.
--
-- Muafiyet: auth.uid() BOŞ olan oturumlar (panel/service_role, SQL editörü,
-- bakım işleri). Uç kullanıcı oturumu her zaman JWT taşır; auth.uid() boşsa
-- RLS de zaten yazmaya izin vermez. Trigger fonksiyonlarına authenticated
-- EXECUTE yetkisi VERİLMEZ (aşağıda revoke); trigger ateşi bu yetkiye bağlı
-- değildir.
--
-- Etkin kural (RLS ∩ trigger):
--   · Üyelik ve işyeri erişimi yazımı YALNIZ aynı OSGB'nin AKTİF
--     `sistemYoneticisi` hesabına açıktır (osgbMuduru üyelik yazamaz).
--   · Hiçbir kullanıcı KENDİ üyelik/erişim satırını yazamaz (fail-closed).
--   · Üyelik satırında user_id / osgb_id UPDATE ile değiştirilemez.
--   · İşyeri erişimi yalnız hedef kullanıcının o OSGB'de aktif üyeliği varsa
--     verilebilir (K-4 ön koşulu; başka OSGB'nin işyerine erişim verilemez).
create or replace function public.isg_uyelik_yetki_korumasi()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $fn$
declare
  cagiran     uuid;
  hedef_osgb  uuid;
  hedef_user  uuid;
  cagiran_rol text;
begin
  cagiran := (select auth.uid());
  if cagiran is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    hedef_osgb := old.osgb_id;
    hedef_user := old.user_id;
  else
    hedef_osgb := new.osgb_id;
    hedef_user := new.user_id;
  end if;

  if tg_op = 'UPDATE' then
    if old.osgb_id is distinct from new.osgb_id then
      raise exception 'P0-B.5/02 BAŞARISIZ: üyelik OSGB''si (osgb_id) değiştirilemez'
        using errcode = '42501';
    end if;
    if old.user_id is distinct from new.user_id then
      raise exception 'P0-B.5/02 BAŞARISIZ: üyelik kullanıcısı (user_id) değiştirilemez'
        using errcode = '42501';
    end if;
  end if;

  if hedef_user = cagiran then
    raise exception 'P0-B.5/02 BAŞARISIZ: kullanıcı kendi üyelik satırını % yapamaz', tg_op
      using
        errcode = '42501',
        hint    = 'Üyelik değişikliği aynı OSGB''nin başka bir sistem yöneticisi veya panel (service_role) üzerinden yapılır.';
  end if;

  select m.rol into cagiran_rol
    from public.isg_uyelik m
   where m.user_id = cagiran
     and m.osgb_id = hedef_osgb
     and m.aktif is true
   limit 1;

  if coalesce(cagiran_rol, '') <> 'sistemYoneticisi' then
    raise exception
      'P0-B.5/02 BAŞARISIZ: isg_uyelik % için aynı OSGB''de aktif sistemYoneticisi gerekir', tg_op
      using
        errcode = '42501',
        hint    = 'osgbMuduru ve diğer roller üyelik yazamaz; yükseltme denemesi reddedilir.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$fn$;

revoke all on function public.isg_uyelik_yetki_korumasi() from public, anon, authenticated;

comment on function public.isg_uyelik_yetki_korumasi() is
  'P0-B.5: isg_uyelik üzerinde INSERT/UPDATE/DELETE kilidi. JWT''siz oturum (service_role/SQL editörü) muaftır; kullanıcı kendi satırını yazamaz; aynı OSGB''nin aktif sistemYoneticisi gerekir.';

drop trigger if exists isg_uyelik_yetki_kilit on public.isg_uyelik;
create trigger isg_uyelik_yetki_kilit
  before insert or update or delete on public.isg_uyelik
  for each row execute function public.isg_uyelik_yetki_korumasi();

create or replace function public.isg_uyelik_isyeri_korumasi()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $fn$
declare
  cagiran      uuid;
  hedef_user   uuid;
  hedef_isyeri uuid;
  hedef_osgb   uuid;
  cagiran_rol  text;
  hedef_rol    text;
begin
  cagiran := (select auth.uid());
  if cagiran is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    hedef_user   := old.user_id;
    hedef_isyeri := old.isyeri_id;
  else
    hedef_user   := new.user_id;
    hedef_isyeri := new.isyeri_id;
  end if;

  if hedef_user = cagiran then
    raise exception
      'P0-B.5/02 BAŞARISIZ: kullanıcı kendi işyeri erişim/görevlendirme satırını % yapamaz', tg_op
      using
        errcode = '42501',
        hint    = 'K-4: erişim izni ve görevlendirme kullanıcının kendisi tarafından yazılamaz.';
  end if;

  select iy.osgb_id into hedef_osgb
    from public.isg_isyeri iy
   where iy.id = hedef_isyeri
   limit 1;

  if hedef_osgb is null then
    raise exception 'P0-B.5/02 BAŞARISIZ: işyeri bulunamadı (%)', hedef_isyeri
      using errcode = '42501';
  end if;

  select m.rol into cagiran_rol
    from public.isg_uyelik m
   where m.user_id = cagiran
     and m.osgb_id = hedef_osgb
     and m.aktif is true
   limit 1;

  if coalesce(cagiran_rol, '') <> 'sistemYoneticisi' then
    raise exception
      'P0-B.5/02 BAŞARISIZ: isg_uyelik_isyeri % için işyerinin OSGB''sinde aktif sistemYoneticisi gerekir', tg_op
      using
        errcode = '42501',
        hint    = 'Başka OSGB''nin işyerine erişim verilemez; osgbMuduru işyeri erişimi yazamaz.';
  end if;

  -- K-4 ön koşulu: hedef kullanıcının bu OSGB'de aktif üyeliği olmalıdır.
  if tg_op <> 'DELETE' then
    select m.rol into hedef_rol
      from public.isg_uyelik m
     where m.user_id = hedef_user
       and m.osgb_id = hedef_osgb
       and m.aktif is true
     limit 1;

    if hedef_rol is null then
      raise exception
        'P0-B.5/02 BAŞARISIZ: hedef kullanıcının işyerinin OSGB''sinde aktif üyeliği yok'
        using
          errcode = '42501',
          hint    = 'Önce isg_uyelik satırı oluşturun; erişim/görevlendirme üyelikten bağımsız verilemez.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$fn$;

revoke all on function public.isg_uyelik_isyeri_korumasi() from public, anon, authenticated;

comment on function public.isg_uyelik_isyeri_korumasi() is
  'P0-B.5: isg_uyelik_isyeri üzerinde INSERT/UPDATE/DELETE kilidi. JWT''siz oturum muaftır; kullanıcı kendi satırını yazamaz; işyerinin OSGB''sinde aktif sistemYoneticisi ve hedef kullanıcının o OSGB''de aktif üyeliği gerekir.';

drop trigger if exists isg_uyelik_isyeri_kilit on public.isg_uyelik_isyeri;
create trigger isg_uyelik_isyeri_kilit
  before insert or update or delete on public.isg_uyelik_isyeri
  for each row execute function public.isg_uyelik_isyeri_korumasi();

-- ======================= 6) KAPANIŞ DOĞRULAMASI (fail-closed) ==============
-- Kurulum kanıtlanmadan commit'e ulaşılmaz: eksik trigger veya CHECK kısıtı
-- varsa exception atılır ve transaction'ın tamamı geri alınır.
do $kapi$
declare
  eksik text;
begin
  select string_agg(i.tg, ', ') into eksik
    from (values ('isg_uyelik_yetki_kilit'), ('isg_uyelik_isyeri_kilit')) i(tg)
   where not exists (
     select 1
       from pg_trigger t
      where t.tgname = i.tg
        and not t.tgisinternal
   );

  if eksik is not null then
    raise exception 'P0-B.5/02 BAŞARISIZ: kilit trigger''ları kurulamadı -> %', eksik
      using errcode = '42501';
  end if;

  -- Tablo ÖNCEDEN vardıysa `create table if not exists` yeni CHECK'i eklemez.
  select string_agg(c.ad, ', ') into eksik
    from (values ('isg_uyelik_belge_nitelik'),
                 ('isg_uyelik_sinif_nitelik'),
                 ('isg_uyelik_isyeri_tarih')) c(ad)
   where not exists (
     select 1
       from pg_constraint k
      where k.conname = c.ad
   );

  if eksik is not null then
    raise exception 'P0-B.5/02 BAŞARISIZ: beklenen CHECK kısıtları yok -> %', eksik
      using
        errcode = '42501',
        hint    = 'Tablo önceden oluşturulmuş olabilir. Boş projede 02 dosyasını baştan uygulayın; mevcut tabloya elle ALTER TABLE ... ADD CONSTRAINT ekleyin.';
  end if;

  raise notice 'P0-B.5/02 DOĞRULANDI: kilit trigger''ları ve CHECK kısıtları yerinde.';
end
$kapi$;

commit;
