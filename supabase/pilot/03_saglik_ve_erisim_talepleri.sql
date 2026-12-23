-- TASLAK: UYGULANMADI. Yalnızca yeni boş pilot Supabase projesi içindir. Gerçek veritabanında çalıştırmadan önce bağımsız inceleme ve kullanıcı onayı gerekir.
--
-- İSG Takip Merkezi — P0-B.5 / 03: sağlık kayıtları, sağlık erişim talepleri
-- ve denetim izi
--
-- YE-103  Sağlık verisi genel işyeri JSONB tablosuna KARIŞMAZ; ayrı tablodadır.
--         İstemcideki sabit XOR (sg2:) yerine Supabase/TLS + sunucu RLS +
--         yetki ayrımı kullanılır. Uygulama katmanı şifreleme (ör. AES-GCM)
--         ileride `icerik` alanı üzerine eklenebilir; şema buna engel değildir.
-- YE-104  `localStorage` sağlık erişim onayı yerine sunucu taraflı talep/karar
--         tablosu. Kendi talebini onaylama engeli hem CHECK hem RLS'tedir.
-- P0-B.3  Ham T.C. kimlik no, anne adı, kişisel adres ve sağlık içeriği
--         denetim izine YAZILMAZ; denetim özeti yalnız maskeli bilgi taşır.

begin;

-- ======================= 1) SAĞLIK KAYITLARI (AYRI TABLO) ==================
create table if not exists public.isg_saglik (
  id                  uuid primary key default gen_random_uuid(),
  isyeri_id           uuid not null references public.isg_isyeri(id) on delete restrict,
  personel_id         text not null check (length(btrim(personel_id)) > 0),
  personel_etiket     text not null default '' check (length(personel_etiket) <= 200),
  muayene_tarihi      date,
  icerik              jsonb not null default '{}'::jsonb,
  olusturan_user_id   uuid not null default auth.uid(),
  guncelleyen_user_id uuid,
  olusturma           timestamptz not null default now(),
  guncelleme          timestamptz not null default now(),
  -- Kişisel veri minimizasyonu: sağlık satırında T.C. kimlik no tutulmaz.
  constraint isg_saglik_tc_yok check (
    coalesce(icerik::text, '') !~ '(^|[^0-9])[1-9][0-9]{10}([^0-9]|$)'
  )
);

create index if not exists isg_saglik_isyeri_idx on public.isg_saglik (isyeri_id);
create index if not exists isg_saglik_personel_idx on public.isg_saglik (personel_id);
create index if not exists isg_saglik_tarih_idx on public.isg_saglik (muayene_tarihi);

comment on table public.isg_saglik is
  'Özel nitelikli sağlık verileri — genel işyeri tablosundan AYRI. Erişim yalnız RLS ile: K-03=A (sistemYoneticisi/osgbMuduru her zaman FALSE), K-02=A (hekim olmayan yonetici yazamaz), K-01=C (isgUzmani yalnız ekle/duzenle).';
comment on column public.isg_saglik.personel_id is
  'Pilot şemasında personel kaydının uygulama içi kimliği (metin). Personel tablosu ayrı aşamada eklenir; bu sütun o zaman FK ye çevrilebilir.';
comment on column public.isg_saglik.icerik is
  'Sağlık kaydı gövdesi. 11 haneli T.C. kimlik no benzeri dizi CHECK ile reddedilir; ileride uygulama katmanı şifreleme eklenebilir.';

-- ======================= 2) SAĞLIK ERİŞİM TALEPLERİ (YE-104) ================
create table if not exists public.isg_saglik_erisim_talep (
  id                  uuid primary key default gen_random_uuid(),
  isyeri_id           uuid not null references public.isg_isyeri(id) on delete cascade,
  talep_eden_user_id  uuid not null references auth.users(id) on delete cascade,
  talep_eden_rol      text not null default '' check (length(talep_eden_rol) <= 40),
  gerekce             text not null default '' check (length(gerekce) <= 500),
  durum               text not null default 'bekliyor'
                      check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  karar_veren_user_id uuid references auth.users(id),
  karar_tarihi        timestamptz,
  karar_notu          text not null default '' check (length(karar_notu) <= 500),
  olusturma           timestamptz not null default now(),
  -- Kendi talebini onaylama/reddetme yasağı (uygulamadaki kuralın sunucu karşılığı)
  constraint isg_saglik_talep_kendi_karari check (
    karar_veren_user_id is null or karar_veren_user_id <> talep_eden_user_id
  ),
  -- Karar alanları durumla tutarlı olmalı
  constraint isg_saglik_talep_karar_tutarli check (
    (durum = 'bekliyor' and karar_veren_user_id is null and karar_tarihi is null)
    or (durum <> 'bekliyor' and karar_veren_user_id is not null and karar_tarihi is not null)
  )
);

create index if not exists isg_saglik_talep_isyeri_idx on public.isg_saglik_erisim_talep (isyeri_id);
create index if not exists isg_saglik_talep_eden_idx on public.isg_saglik_erisim_talep (talep_eden_user_id);
create index if not exists isg_saglik_talep_durum_idx on public.isg_saglik_erisim_talep (durum);

comment on table public.isg_saglik_erisim_talep is
  'YE-104: localStorage sağlık erişim onayının sunucu taraflı karşılığı. Kararı yalnız geçerli belgeli, kapsam içi işyeri hekimi verir ve talep_eden_user_id <> karar_veren_user_id olmalıdır.';

-- ======================= 3) DENETİM İZİ (APPEND-ONLY) =====================
create table if not exists public.isg_denetim_iz (
  id           bigint generated always as identity primary key,
  zaman        timestamptz not null default now(),
  kullanici_id uuid,
  -- P0-B.5: `islem` serbest metindir ama sınırsız değildir. Sabit enum DEĞİL
  -- (işlem adları uygulamayla birlikte büyür); uzunluk + karakter deseni
  -- denetlenir. Ad alanı ayırıcı olarak `.` ve `:` kullanılabilir
  -- (ör. `saglik.erisim.talep`, `personel:ekle`).
  islem        text not null check (
                 length(btrim(islem)) between 1 and 64
                 and islem ~ '^[A-Za-z][A-Za-z0-9_.:/-]*$'
               ),
  isyeri_id    uuid,
  ozet         text not null default '' check (length(ozet) <= 500),
  -- Ham PII (T.C. kimlik no / anne adı / adres) ve sağlık içeriği TUTULMAZ.
  constraint isg_denetim_ozet_pii_yok check (
    ozet !~ '(^|[^0-9])[1-9][0-9]{10}([^0-9]|$)'
  )
);

create index if not exists isg_denetim_iz_zaman_idx on public.isg_denetim_iz (zaman desc);
create index if not exists isg_denetim_iz_isyeri_idx on public.isg_denetim_iz (isyeri_id);

comment on table public.isg_denetim_iz is
  'Append-only denetim izi. Ham T.C. kimlik no, anne adı, adres ve sağlık içeriği yazılmaz; yalnız maskeli özet ve işlem bilgisi tutulur. UPDATE/DELETE trigger ile engellenir.';

-- P0-B.5 NOT (modul/tur): istemci tarafında denetim kaydı `tur` alanını taşır
-- (yetki.js:1682, giris.js:148), onay talebi kaydı ise `modul` alanını
-- (yetki.js:1669). Bu pilot şemada `isg_denetim_iz` üzerinde ayrı `modul` /
-- `tur` sütunları BİLİNÇLİ OLARAK YOKTUR ve bu dosyada kullanılmaz: modül adı
-- `islem` ad alanının ilk parçası (ör.
-- `saglik.erisim.talep`), işlem türü son parçasıdır; karakter kümesi ve uzunluk
-- CHECK'i (yukarıdaki `islem`) bu iki alanın taşıyacağı değerleri de kapsar.
-- Bulut senkronizasyonu bağlanmadan önce bu eşlemenin uygulanması ya da iki
-- sütunun eklenmesi AYRI bir şema kararıdır (00_README_TASLAK.md "Açık kararlar").
-- Gerekçe: onaysız yeni sütun eklemek, denetim izinin dışa aktarımını ve RLS
-- dışı okuma yüzeylerini genişletir; ekleme gerekiyorsa CHECK'leriyle birlikte
-- ve ayrı bir inceleme ile yapılır.

-- Append-only koruması: RLS'e ek olarak trigger da UPDATE/DELETE reddeder.
-- P0-B.5 düzeltmesi: bu fonksiyon SECURITY DEFINER idi. Yaptığı tek iş
-- `raise exception` olduğundan yetki sınırını genişletmesi gereksizdir;
-- SECURITY INVOKER'a çevrildi ve 04'teki EXECUTE grant döngüsünden hariç
-- tutuldu (trigger fonksiyonları zaten çağıranın EXECUTE yetkisiyle ateşlenmez).
create or replace function public.isg_denetim_iz_degismez()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  raise exception 'isg_denetim_iz yalnız ekleme yapılabilir (append-only); % reddedildi', tg_op
    using errcode = '42501';
end
$$;

revoke all on function public.isg_denetim_iz_degismez() from public, anon, authenticated;

comment on function public.isg_denetim_iz_degismez() is
  'P0-B.5: isg_denetim_iz üzerinde UPDATE/DELETE reddi. SECURITY INVOKER; authenticated EXECUTE yetkisi verilmez.';

drop trigger if exists isg_denetim_iz_kilit on public.isg_denetim_iz;
create trigger isg_denetim_iz_kilit
  before update or delete on public.isg_denetim_iz
  for each row execute function public.isg_denetim_iz_degismez();

-- ======================= 4) SAĞLIK KAYDI DEĞİŞMEZLİĞİ (TRIGGER) ============
-- P0-B.5 düzeltmesi: RLS yalnız "kim yazabilir" sorusunu yanıtlar; "neyi
-- değiştirebilir" sorusunun sunucu karşılığı yoktu. K-01=C ve K-02=A
-- gereği kaydın kimliği (işyeri, personel, oluşturan, oluşturma zamanı)
-- sonradan kaydırılamaz; güncelleyen/zaman alanlarını sunucu yazar.
-- Muafiyet: auth.uid() boş oturumlar (service_role / SQL editörü / bakım).
create or replace function public.isg_saglik_satir_korumasi()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $fn$
declare
  cagiran uuid;
begin
  cagiran := (select auth.uid());
  if cagiran is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.olusturan_user_id is distinct from cagiran then
      raise exception 'P0-B.5/03 BAŞARISIZ: olusturan_user_id çağıran kullanıcı olmalıdır'
        using errcode = '42501';
    end if;
    new.guncelleyen_user_id := null;
    new.olusturma := now();
    new.guncelleme := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.isyeri_id is distinct from old.isyeri_id
       or new.personel_id is distinct from old.personel_id
       or new.olusturan_user_id is distinct from old.olusturan_user_id
       or new.olusturma is distinct from old.olusturma then
      raise exception
        'P0-B.5/03 BAŞARISIZ: sağlık kaydının isyeri_id/personel_id/olusturan_user_id/olusturma alanları değiştirilemez'
        using
          errcode = '42501',
          hint    = 'Kayıt başka işyerine/personele taşınamaz; yanlış kayıt için yeni kayıt açıp eskisini hekim siler.';
    end if;
    new.guncelleyen_user_id := cagiran;
    new.guncelleme := now();
    return new;
  end if;

  -- DELETE: RLS (isg_saglik_silebilir) zaten yalnız kapsam içi hekime açıktır.
  return old;
end
$fn$;

revoke all on function public.isg_saglik_satir_korumasi() from public, anon, authenticated;

comment on function public.isg_saglik_satir_korumasi() is
  'P0-B.5: isg_saglik satırında kimlik alanları sabit; olusturan/guncelleyen/zaman alanlarını sunucu yazar. JWT''siz oturum muaftır.';

drop trigger if exists isg_saglik_satir_kilit on public.isg_saglik;
create trigger isg_saglik_satir_kilit
  before insert or update or delete on public.isg_saglik
  for each row execute function public.isg_saglik_satir_korumasi();

-- ======================= 5) ERİŞİM TALEBİ DEĞİŞMEZLİĞİ (TRIGGER) ===========
-- YE-104 düzeltmesi: talep açan kimliği ve işyeri sonradan değiştirilemez;
-- karara bağlanmış talep DONAR (yeniden yazılamaz, silinemez). Karar alanını
-- yalnız kararı veren (çağıran) kullanıcı yazabilir; zamanı sunucu atar.
create or replace function public.isg_saglik_talep_korumasi()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $fn$
declare
  cagiran uuid;
begin
  cagiran := (select auth.uid());
  if cagiran is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.talep_eden_user_id is distinct from cagiran then
      raise exception 'P0-B.5/03 BAŞARISIZ: talep_eden_user_id çağıran kullanıcı olmalıdır'
        using errcode = '42501';
    end if;
    if new.durum <> 'bekliyor' then
      raise exception 'P0-B.5/03 BAŞARISIZ: yeni talep yalnız bekliyor durumunda açılabilir'
        using errcode = '42501';
    end if;
    new.olusturma := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.isyeri_id is distinct from old.isyeri_id
       or new.talep_eden_user_id is distinct from old.talep_eden_user_id
       or new.olusturma is distinct from old.olusturma then
      raise exception
        'P0-B.5/03 BAŞARISIZ: talep kaydında isyeri_id/talep_eden_user_id/olusturma değiştirilemez'
        using errcode = '42501';
    end if;

    -- Karara bağlanmış talep donar (denetim kaydı niteliğindedir).
    if old.durum <> 'bekliyor' then
      raise exception 'P0-B.5/03 BAŞARISIZ: karara bağlanmış talep (%) değiştirilemez', old.durum
        using
          errcode = '42501',
          hint    = 'YE-104: onay/red kararı denetim kaydıdır; düzeltme için yeni talep açılır.';
    end if;

    if new.durum <> 'bekliyor' then
      if new.karar_veren_user_id is distinct from cagiran then
        raise exception 'P0-B.5/03 BAŞARISIZ: karar_veren_user_id çağıran kullanıcı olmalıdır'
          using errcode = '42501';
      end if;
      if new.karar_tarihi is null then
        new.karar_tarihi := now();
      end if;
    else
      new.karar_veren_user_id := null;
      new.karar_tarihi := null;
      new.karar_notu := coalesce(new.karar_notu, '');
    end if;
    return new;
  end if;

  -- DELETE: karara bağlanmış talep silinemez.
  if old.durum <> 'bekliyor' then
    raise exception 'P0-B.5/03 BAŞARISIZ: karara bağlanmış talep (%) silinemez', old.durum
      using errcode = '42501';
  end if;
  return old;
end
$fn$;

revoke all on function public.isg_saglik_talep_korumasi() from public, anon, authenticated;

comment on function public.isg_saglik_talep_korumasi() is
  'P0-B.5/YE-104: isg_saglik_erisim_talep içinde talep sahibi/işyeri sabit, karara bağlanmış talep donmuş; kararı yalnız karar veren (çağıran) yazar. JWT''siz oturum muaftır.';

drop trigger if exists isg_saglik_talep_kilit on public.isg_saglik_erisim_talep;
create trigger isg_saglik_talep_kilit
  before insert or update or delete on public.isg_saglik_erisim_talep
  for each row execute function public.isg_saglik_talep_korumasi();

-- ======================= 6) KAPANIŞ DOĞRULAMASI (fail-closed) ==============
do $kapi$
declare
  eksik text;
begin
  select string_agg(i.tg, ', ') into eksik
    from (values ('isg_denetim_iz_kilit'),
                 ('isg_saglik_satir_kilit'),
                 ('isg_saglik_talep_kilit')) i(tg)
   where not exists (
     select 1
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and t.tgname = i.tg
        and not t.tgisinternal
   );

  if eksik is not null then
    raise exception 'P0-B.5/03 BAŞARISIZ: değişmezlik trigger''ları kurulamadı -> %', eksik
      using errcode = '42501';
  end if;

  -- `isg_denetim_iz_degismez` SECURITY DEFINER kalmamalı (yetki sınırı genişlemesin).
  if exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'isg_denetim_iz_degismez'
       and p.prosecdef
  ) then
    raise exception 'P0-B.5/03 BAŞARISIZ: isg_denetim_iz_degismez hâlâ SECURITY DEFINER'
      using errcode = '42501';
  end if;

  raise notice 'P0-B.5/03 DOĞRULANDI: değişmezlik trigger''ları yerinde, denetim izi kilidi INVOKER.';
end
$kapi$;

commit;
