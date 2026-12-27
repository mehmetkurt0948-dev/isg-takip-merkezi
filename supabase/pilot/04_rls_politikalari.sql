-- TASLAK: UYGULANMADI. Yalnızca yeni boş pilot Supabase projesi içindir. Gerçek veritabanında çalıştırmadan önce bağımsız inceleme ve kullanıcı onayı gerekir.
--
-- FAZ-3.5 / B-1 — DİKKAT: 07'den önce çalıştırılırsa 07 tekrar uygulanmalıdır. Bu dosya (§1.14)
-- `public.isg_denetim_yazabilir(p_user, p_isyeri)` fonksiyonunu eski (gevşek)
-- gövdesiyle yeniden tanımlar; yazma kapsamını sıkılaştıran gövde yalnız
-- `07_denetim_iz_yazma_kapsami.sql` dosyasındadır. `01`–`07` sırası korunur:
-- 04 burada yeniden çalıştırıldıysa hemen ardından `07` de çalıştırılmalıdır.
--
-- İSG Takip Merkezi — P0-B.5 / 04: RLS politikaları ve yardımcı fonksiyonlar
--
-- KARARLAR (uygulama koduyla aynı sıra):
--   K-03 = A  sistemYoneticisi ve osgbMuduru isg_saglik üzerinde HER EYLEMDE
--             FALSE (onaylı erişim talebi de açmaz) → isg_k03_yasak()
--   K-02 = A  hekim OLMAYAN yonetici isg_saglik yazamaz/silemez; okuma kapsamla
--             sınırlıdır → isg_hekim_yazabilir()
--   K-01 = C  isgUzmani yalnız ekle/duzenle, yalnız sınıf↔tehlike uyumu +
--             açık erişim + aktif görevlendirme ile → isg_uzman_yazabilir()
--   K-4       OSGB üyeliği + erisim_izni + aktif_gorevlendirme (+ tarih aralığı)
--   DSP       yazma/silme/karar FALSE (ayrı onay olmadan fail-closed)
--   YE-104    erişim kararı yalnız geçerli belgeli, kapsam içi işyeri hekimi;
--             talep_eden_user_id <> karar_veren_user_id
--
-- GÜVENLİK NOTU: Tüm yardımcılar SECURITY DEFINER + sabit `search_path`.
-- Amaç: RLS politikaları kendi tablolarını okuyunca sonsuz özyinelemeye
-- düşmesin ve arama yolu ele geçirilemesin. `pg_catalog` search_path'te
-- açıkça yazılmasa da PostgreSQL tarafından örtük olarak EN BAŞTA aranır;
-- yeni yardımcılar bu yüzden `pg_catalog, public, pg_temp` kullanır.
--
-- P0-B.5 SERTLEŞTİRMELERİ (bu dosyada):
--   1. `isg_k03_yasak` artık hekim/uzman yazma yardımcılarının İÇİNDE de
--      çağrılır (tek karar noktası; politika unutulsa bile K-03=A kapanır).
--   2. `isg_denetim_gorebilir`: işyeri bağlantısı olmayan (isyeri_id is null)
--      iz kayıtlarını yalnız `sistemYoneticisi` görür.
--   3. Yardımcı EXECUTE grant döngüsü trigger fonksiyonlarını (rettype
--      `trigger`) DIŞARIDA bırakır; `isg_denetim_iz_degismez` ARTIK
--      SECURITY INVOKER'dır (03) ve authenticated EXECUTE yetkisi verilmez.
--   4. `isg_denetim_iz` INSERT kapsamı: `kullanici_id = auth.uid()` yanında
--      işyeri ya kullanıcının aktif üyeliği olan OSGB'ye ait olmalı ya da
--      boş olmalıdır.
--   5. `isg_uyelik` / `isg_uyelik_isyeri` politikaları 02'deki trigger
--      kilidiyle AYNI kurala hizalandı: yazma yalnız aynı OSGB'nin aktif
--      `sistemYoneticisi` hesabında ve ASLA kullanıcının kendi satırında.
--   6. Bölüm 8'deki eski `isg_uyelik_korumasi()` trigger'ı (osgbMuduru'ya
--      izin veriyordu) KALDIRILIR; yerini 02'deki kilitler alır.

begin;

-- ======================= 1) YARDIMCI FONKSİYONLAR ==========================

-- 1.1 K-03=A: bu kullanıcı sağlık verisinden KESİNLİKLE dışlanmış mı?
create or replace function public.isg_k03_yasak(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.isg_uyelik u
     where u.user_id = p_user and u.aktif = true
       and u.rol in ('sistemYoneticisi', 'osgbMuduru')
  );
$$;

-- 1.2 K-4 koşullarından (1)+(2): aynı OSGB üyeliği + açık işyeri erişimi
create or replace function public.isg_kapsamda(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.isg_uyelik u
      join public.isg_isyeri iy on iy.id = p_isyeri and iy.osgb_id = u.osgb_id and iy.aktif = true
      join public.isg_uyelik_isyeri ui on ui.user_id = u.user_id and ui.isyeri_id = p_isyeri
     where u.user_id = p_user and u.aktif = true
       and ui.erisim_izni = true
  );
$$;

-- 1.3 K-4'ün üç koşulu birden: + aktif görevlendirme ve tarih aralığı
create or replace function public.isg_erisim_var(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.isg_uyelik u
      join public.isg_isyeri iy on iy.id = p_isyeri and iy.osgb_id = u.osgb_id and iy.aktif = true
      join public.isg_uyelik_isyeri ui on ui.user_id = u.user_id and ui.isyeri_id = p_isyeri
     where u.user_id = p_user and u.aktif = true
       and ui.erisim_izni = true
       and ui.aktif_gorevlendirme = true
       and (ui.baslangic_tarihi is null or ui.baslangic_tarihi <= current_date)
       and (ui.bitis_tarihi is null or ui.bitis_tarihi >= current_date)
  );
$$;

-- 1.4 K-02=A: geçerli belgeli işyeri hekimi (belge_bitis null = süresiz)
create or replace function public.isg_hekim_yazabilir(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- P0-B.5: K-03=A bu yardımcının İÇİNDE de uygulanır. Böylece bu fonksiyona
  -- dayanan her politika (talep select, talep karar, sağlık yazma/silme)
  -- sistemYoneticisi/osgbMuduru için koşulsuz FALSE döner.
  -- P0-B.5 (K-4): veri erişimi `isg_erisim_var` ile ÜÇ koşulun tamamına bağlıdır
  -- (OSGB üyeliği + erişim_izni + aktif görevlendirme). Önceden yalnız
  -- `isg_kapsamda` çağrılıyordu; aktif görevlendirmesi olmayan hekim yazabiliyordu.
  -- Hekim niteliği de AYNI OSGB'de aranır: başka OSGB'deki hekimlik bu işyerine
  -- yazma hakkı vermez (K-4 kurum izolasyonu).
  select not public.isg_k03_yasak(p_user)
     and public.isg_erisim_var(p_user, p_isyeri)
     and exists (
       select 1
         from public.isg_uyelik u
         join public.isg_isyeri iy on iy.osgb_id = u.osgb_id and iy.id = p_isyeri
        where u.user_id = p_user and u.aktif = true
          and u.nitelik = 'isyeriHekimi'
          and (u.belge_bitis is null or u.belge_bitis >= current_date)
     );
$$;

-- 1.5 K-01=C: uzman sınıfı ↔ tehlike sınıfı eşiği
create or replace function public.isg_uzman_sinif_uygun(p_sinif text, p_tehlike text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_sinif is null or p_tehlike is null then false
    when p_sinif = 'A' then p_tehlike in ('az', 'tehlikeli', 'cok_tehlikeli')
    when p_sinif = 'B' then p_tehlike in ('az', 'tehlikeli')
    when p_sinif = 'C' then p_tehlike = 'az'
    else false
  end;
$$;

-- 1.6 K-01=C: isgUzmani yazma (ekle/duzenle) uygunluğu
create or replace function public.isg_uzman_yazabilir(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- P0-B.5: K-03=A burada da uygulanır (tek karar noktası).
  select not public.isg_k03_yasak(p_user)
     and exists (
       select 1
         from public.isg_uyelik u
         join public.isg_isyeri iy on iy.id = p_isyeri and iy.osgb_id = u.osgb_id and iy.aktif = true
        where u.user_id = p_user and u.aktif = true
          and u.nitelik = 'isgUzmani'
          and public.isg_uzman_sinif_uygun(u.uzman_sinifi, iy.tehlike_sinifi)
     ) and public.isg_erisim_var(p_user, p_isyeri);
$$;

-- 1.7 YE-104: kullanıcının o işyeri için ONAYLI sağlık erişim talebi var mı?
create or replace function public.isg_saglik_erisim_onayli(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.isg_saglik_erisim_talep t
     where t.talep_eden_user_id = p_user
       and t.isyeri_id = p_isyeri
       and t.durum = 'onaylandi'
  );
$$;

-- 1.8 Sağlık kaydı OKUMA kararı (K-03 önce gelir)
create or replace function public.isg_saglik_okuyabilir(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- P0-B.5 (K-4): okuma da `isg_erisim_var` (üç koşul) üzerinden karar verilir;
  -- "onaylı erişim talebi" tek başına görevlendirme eksikliğini kapatmaz.
  -- rol/nitelik dalı AYNI OSGB üyeliğini arar (çapraz-OSGB okuma kapanır).
  select not public.isg_k03_yasak(p_user)
     and public.isg_erisim_var(p_user, p_isyeri)
     and (
       exists (
         select 1
           from public.isg_uyelik u
           join public.isg_isyeri iy on iy.osgb_id = u.osgb_id and iy.id = p_isyeri
          where u.user_id = p_user and u.aktif = true
            and (u.rol = 'yonetici' or u.nitelik in ('isyeriHekimi', 'isgUzmani'))
       )
       or public.isg_saglik_erisim_onayli(p_user, p_isyeri)
     );
$$;

-- 1.9 Sağlık kaydı YAZMA kararı: K-03 yasak değilse hekim (K-02=A) ya da
--     uzman (K-01=C, yalnız ekle/duzenle). DSP ve niteliksiz yonetici FALSE.
create or replace function public.isg_saglik_yazabilir(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select not public.isg_k03_yasak(p_user)
     and (public.isg_hekim_yazabilir(p_user, p_isyeri)
          or public.isg_uzman_yazabilir(p_user, p_isyeri));
$$;

-- 1.10 Sağlık kaydı SİLME kararı: yalnız geçerli belgeli işyeri hekimi
create or replace function public.isg_saglik_silebilir(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select not public.isg_k03_yasak(p_user)
     and public.isg_hekim_yazabilir(p_user, p_isyeri);
$$;

-- 1.11 YE-104: erişim talebi KARARI (kendi talebini onaylama yasağı dahil)
create or replace function public.isg_saglik_karar_verebilir(
  p_karar_veren uuid, p_talep_eden uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_karar_veren is not null
     and p_talep_eden is not null
     and p_karar_veren <> p_talep_eden
     -- K-03=A: zincir isg_hekim_yazabilir → isg_k03_yasak üzerinden zaten
     -- kapalıdır; burada AÇIKÇA yazılması (4d) kapanış kapısının bu yardımcıyı
     -- da tek tek doğrulamasını sağlar (tek karar noktası, iki katman).
     and not public.isg_k03_yasak(p_karar_veren)
     and public.isg_hekim_yazabilir(p_karar_veren, p_isyeri);
$$;

-- 1.12 Yönetim yardımcıları (K-4 kapsamında rol yönetimi)
create or replace function public.isg_sistem_yoneticisi(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.isg_uyelik u
     where u.user_id = p_user and u.aktif = true and u.rol = 'sistemYoneticisi'
  );
$$;

create or replace function public.isg_osgb_yoneticisi(p_user uuid, p_osgb uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.isg_uyelik u
     where u.user_id = p_user and u.aktif = true
       and u.rol in ('sistemYoneticisi', 'osgbMuduru')
       and (u.rol = 'sistemYoneticisi' or u.osgb_id = p_osgb)
  );
$$;

create or replace function public.isg_isyeri_yoneticisi(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.isg_isyeri iy
     where iy.id = p_isyeri
       and public.isg_osgb_yoneticisi(p_user, iy.osgb_id)
  );
$$;

-- 1.13 Denetim izi okuma: aynı OSGB'nin yönetim rolleri (K-2 notu: sağlık
--      içeriği zaten bu tabloda yoktur; ham PII CHECK ile reddedilir)
--      P0-B.5: işyeri bağlantısı OLMAYAN (isyeri_id is null) iz kayıtları
--      OSGB/hesap düzeyi kayıtlardır (ör. üyelik yönetimi) ve pilot şemada
--      `isg_denetim_iz` üzerinde OSGB sütunu yoktur; bu yüzden bunları yalnız
--      `sistemYoneticisi` görür. osgbMuduru/yonetici yalnız kendi OSGB'sinin
--      işyerlerine bağlı iz kayıtlarını görür.
create or replace function public.isg_denetim_gorebilir(p_user uuid, p_isyeri uuid)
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

-- 1.14 Denetim izi YAZMA kapsamı (P0-B.5): kullanıcı yalnız kendi adına ve
--      yalnız aktif üyesi olduğu OSGB'nin işyeri için (ya da işyeri bağlantısı
--      olmayan hesap düzeyi kayıt için) iz yazabilir. RLS içinde alt sorgu
--      yerine bu SECURITY DEFINER yardımcı kullanılır: `isg_isyeri` FORCE RLS
--      altında olduğundan politika içi alt sorgu, erişim izni olmayan meşru
--      kullanıcıyı (ör. goruntuleyici) yanlışlıkla engellerdi.
create or replace function public.isg_denetim_yazabilir(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select p_user is not null
     and (
       p_isyeri is null
       or exists (
         select 1
           from public.isg_uyelik u
           join public.isg_isyeri iy on iy.id = p_isyeri and iy.osgb_id = u.osgb_id
          where u.user_id = p_user and u.aktif = true
       )
     );
$$;

-- 1.15 OSGB'ye bağlı sistem yöneticisi (P0-B.5). `isg_sistem_yoneticisi`
--      OSGB'den bağımsızdır; üyelik/işyeri erişimi yazımında hedef OSGB'de
--      aktif sistemYoneticisi aranır (02'deki trigger kilidiyle aynı kural).
create or replace function public.isg_osgb_sistem_yoneticisi(p_user uuid, p_osgb uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1 from public.isg_uyelik u
     where u.user_id = p_user
       and u.aktif = true
       and u.rol = 'sistemYoneticisi'
       and u.osgb_id = p_osgb
  );
$$;

create or replace function public.isg_isyeri_sistem_yoneticisi(p_user uuid, p_isyeri uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1
      from public.isg_isyeri iy
      join public.isg_uyelik u
        on u.osgb_id = iy.osgb_id
       and u.user_id = p_user
       and u.aktif = true
       and u.rol = 'sistemYoneticisi'
     where iy.id = p_isyeri
  );
$$;

-- ======================= 2) YETKİLER (anon/PUBLIC kapalı) =================
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on all functions in schema public from public;

grant select, insert, update, delete on public.isg_osgb to authenticated;
grant select, insert, update, delete on public.isg_isyeri to authenticated;
grant select, insert, update, delete on public.isg_uyelik to authenticated;
grant select, insert, update, delete on public.isg_uyelik_isyeri to authenticated;
grant select, insert, update, delete on public.isg_saglik to authenticated;
grant select, insert, update on public.isg_saglik_erisim_talep to authenticated;
grant select, insert on public.isg_denetim_iz to authenticated;
grant usage, select on sequence public.isg_denetim_iz_id_seq to authenticated;

-- Yardımcı fonksiyonlar yalnız authenticated tarafından çalıştırılabilir.
-- P0-B.5: TRIGGER fonksiyonları (dönüş tipi `trigger`) döngü DIŞINDADIR.
-- Trigger ateşi çağıranın EXECUTE yetkisine bağlı değildir; bu fonksiyonlara
-- authenticated EXECUTE vermek gereksiz yetki sınırı genişlemesi olurdu.
-- `isg_denetim_iz_degismez` 03'te SECURITY INVOKER yapıldı ve bu döngü onu
-- artık YENİDEN yetkilendirmez.
do $yetki$
declare
  f record;
begin
  for f in
    -- İmza her zaman şema nitelikli kurulur: `search_path` beklenenden farklı
    -- olsa bile revoke/grant yanlış fonksiyona gitmez.
    select 'public.' || p.proname || '(' ||
           pg_get_function_identity_arguments(p.oid) || ')' as imza
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname like 'isg\_%'
       and p.prorettype <> 'trigger'::regtype
  loop
    execute 'revoke all on function ' || f.imza || ' from public, anon';
    execute 'grant execute on function ' || f.imza || ' to authenticated';
  end loop;
end
$yetki$;

-- Açık güvence: trigger fonksiyonları hiçbir istemci rolüne açık değildir
-- (döngü dışı bırakılsa bile önceki bir çalıştırmadan kalıntı olmasın).
revoke all on function public.isg_denetim_iz_degismez() from public, anon, authenticated;
revoke all on function public.isg_saglik_satir_korumasi() from public, anon, authenticated;
revoke all on function public.isg_saglik_talep_korumasi() from public, anon, authenticated;
revoke all on function public.isg_uyelik_yetki_korumasi() from public, anon, authenticated;
revoke all on function public.isg_uyelik_isyeri_korumasi() from public, anon, authenticated;

-- ======================= 3) RLS AÇ + ZORLA (tüm tablolar) ==================
alter table public.isg_osgb                  enable row level security;
alter table public.isg_isyeri                enable row level security;
alter table public.isg_uyelik                enable row level security;
alter table public.isg_uyelik_isyeri         enable row level security;
alter table public.isg_saglik                enable row level security;
alter table public.isg_saglik_erisim_talep   enable row level security;
alter table public.isg_denetim_iz            enable row level security;

-- FORCE: tablo sahibi (postgres) dahil herkes politikaya tabidir; yalnız
-- BYPASSRLS/service_role muafiyeti kalır (Supabase yönetimi için gereklidir).
alter table public.isg_osgb                  force row level security;
alter table public.isg_isyeri                force row level security;
alter table public.isg_uyelik                force row level security;
alter table public.isg_uyelik_isyeri         force row level security;
alter table public.isg_saglik                force row level security;
alter table public.isg_saglik_erisim_talep   force row level security;
alter table public.isg_denetim_iz            force row level security;

-- ======================= 4) isg_saglik POLİTİKALARI ========================
drop policy if exists isg_saglik_select on public.isg_saglik;
create policy isg_saglik_select on public.isg_saglik
  for select to authenticated
  using (public.isg_saglik_okuyabilir(auth.uid(), isyeri_id));

drop policy if exists isg_saglik_insert on public.isg_saglik;
create policy isg_saglik_insert on public.isg_saglik
  for insert to authenticated
  with check (
    public.isg_saglik_yazabilir(auth.uid(), isyeri_id)
    and olusturan_user_id = auth.uid()
  );

drop policy if exists isg_saglik_update on public.isg_saglik;
create policy isg_saglik_update on public.isg_saglik
  for update to authenticated
  using (public.isg_saglik_yazabilir(auth.uid(), isyeri_id))
  with check (public.isg_saglik_yazabilir(auth.uid(), isyeri_id));

drop policy if exists isg_saglik_delete on public.isg_saglik;
create policy isg_saglik_delete on public.isg_saglik
  for delete to authenticated
  using (public.isg_saglik_silebilir(auth.uid(), isyeri_id));

-- ======================= 5) SAĞLIK ERİŞİM TALEBİ POLİTİKALARI ==============
drop policy if exists isg_saglik_talep_select on public.isg_saglik_erisim_talep;
create policy isg_saglik_talep_select on public.isg_saglik_erisim_talep
  for select to authenticated
  using (
    -- P0-B.5: K-03=A hiçbir sağlık akışında istisna tanımaz. sistemYoneticisi
    -- ve osgbMuduru KENDİ taleplerini bile göremez (talep_eden_user_id =
    -- auth.uid() dalı da yasakla kapanır).
    not public.isg_k03_yasak(auth.uid())
    and (
      talep_eden_user_id = auth.uid()
      or public.isg_hekim_yazabilir(auth.uid(), isyeri_id)
    )
  );

drop policy if exists isg_saglik_talep_insert on public.isg_saglik_erisim_talep;
create policy isg_saglik_talep_insert on public.isg_saglik_erisim_talep
  for insert to authenticated
  with check (
    talep_eden_user_id = auth.uid()
    and durum = 'bekliyor'
    and karar_veren_user_id is null
    and karar_tarihi is null
    and not public.isg_k03_yasak(auth.uid())
    and public.isg_kapsamda(auth.uid(), isyeri_id)
  );

drop policy if exists isg_saglik_talep_karar on public.isg_saglik_erisim_talep;
create policy isg_saglik_talep_karar on public.isg_saglik_erisim_talep
  for update to authenticated
  using (
    -- P0-B.5: K-03=A açıkça yazılır (isg_saglik_karar_verebilir →
    -- isg_hekim_yazabilir → isg_k03_yasak zinciri zaten kapatır; bu ikinci katman).
    not public.isg_k03_yasak(auth.uid())
    and durum = 'bekliyor'
    and public.isg_saglik_karar_verebilir(auth.uid(), talep_eden_user_id, isyeri_id)
  )
  with check (
    not public.isg_k03_yasak(auth.uid())
    and durum in ('onaylandi', 'reddedildi')
    and karar_veren_user_id = auth.uid()
    and karar_tarihi is not null
    and public.isg_saglik_karar_verebilir(auth.uid(), talep_eden_user_id, isyeri_id)
  );

-- DELETE politikası YOKTUR: erişim talepleri iz kaydı olarak kalır.

-- ======================= 6) DENETİM İZİ POLİTİKALARI =======================
drop policy if exists isg_denetim_iz_select on public.isg_denetim_iz;
create policy isg_denetim_iz_select on public.isg_denetim_iz
  for select to authenticated
  using (public.isg_denetim_gorebilir(auth.uid(), isyeri_id));

drop policy if exists isg_denetim_iz_insert on public.isg_denetim_iz;
create policy isg_denetim_iz_insert on public.isg_denetim_iz
  for insert to authenticated
  with check (
    -- P0-B.5: yalnız kendi adına + yalnız kapsamındaki işyeri (ya da işyeri
    -- bağlantısı olmayan hesap düzeyi kayıt). Önceden yalnız kullanici_id
    -- denetleniyordu; herhangi bir kullanıcı BAŞKA OSGB'nin işyerine iz
    -- yazabiliyordu. `islem`/`ozet` biçim ve uzunluk kuralları 03'teki CHECK
    -- kısıtlarındadır (enum değil: uzunluk + karakter deseni + PII yasağı).
    kullanici_id = auth.uid()
    and public.isg_denetim_yazabilir(auth.uid(), isyeri_id)
  );

-- UPDATE/DELETE politikası YOKTUR; ayrıca 03'teki trigger da reddeder.

-- ======================= 7) ÇEKİRDEK TABLO POLİTİKALARI ====================
-- 7.1 isg_osgb: kullanıcı yalnız üyesi olduğu OSGB'yi görür; yazma sistem
--     yöneticisinde.
drop policy if exists isg_osgb_select on public.isg_osgb;
create policy isg_osgb_select on public.isg_osgb
  for select to authenticated
  using (
    exists (
      select 1 from public.isg_uyelik u
       where u.user_id = auth.uid() and u.aktif = true
         -- NİTELİK (kapsam) ŞARTI: `isg_uyelik`'te bugün `id` sütunu YOKTUR;
         -- çıplak `id` dışarıya, `isg_osgb.id`'ye çözülür. İleride `isg_uyelik.id`
         -- eklenirse aynı ifade sessizce `u.id = ...` karşılaştırmasına dönerdi;
         -- bu yüzden sütun açıkça nitelendi (davranış bugün aynı kalır).
         and u.osgb_id = isg_osgb.id
    )
    or public.isg_sistem_yoneticisi(auth.uid())
  );

drop policy if exists isg_osgb_yazma on public.isg_osgb;
create policy isg_osgb_yazma on public.isg_osgb
  for all to authenticated
  using (public.isg_sistem_yoneticisi(auth.uid()))
  with check (public.isg_sistem_yoneticisi(auth.uid()));

-- 7.2 isg_isyeri: K-4 — kapsam içindeki işyeri ya da OSGB yöneticisi görür.
drop policy if exists isg_isyeri_select on public.isg_isyeri;
create policy isg_isyeri_select on public.isg_isyeri
  for select to authenticated
  using (
    public.isg_kapsamda(auth.uid(), id)
    or public.isg_osgb_yoneticisi(auth.uid(), osgb_id)
  );

drop policy if exists isg_isyeri_insert on public.isg_isyeri;
create policy isg_isyeri_insert on public.isg_isyeri
  for insert to authenticated
  with check (public.isg_osgb_yoneticisi(auth.uid(), osgb_id));

drop policy if exists isg_isyeri_update on public.isg_isyeri;
create policy isg_isyeri_update on public.isg_isyeri
  for update to authenticated
  using (public.isg_osgb_yoneticisi(auth.uid(), osgb_id))
  with check (public.isg_osgb_yoneticisi(auth.uid(), osgb_id));

drop policy if exists isg_isyeri_delete on public.isg_isyeri;
create policy isg_isyeri_delete on public.isg_isyeri
  for delete to authenticated
  using (public.isg_sistem_yoneticisi(auth.uid()));

-- 7.3 isg_uyelik: kullanıcı kendi satırını görür; yazma OSGB yöneticisinde.
drop policy if exists isg_uyelik_select on public.isg_uyelik;
create policy isg_uyelik_select on public.isg_uyelik
  for select to authenticated
  using (user_id = auth.uid() or public.isg_osgb_yoneticisi(auth.uid(), osgb_id));

-- P0-B.5: üyelik yazımı 02'deki `isg_uyelik_yetki_kilit` trigger'ıyla AYNI
-- kurala hizalandı: hedef OSGB'de aktif `sistemYoneticisi` ve ASLA kullanıcının
-- kendi satırı (osgbMuduru üyelik yazamaz; RLS tek başına bunu kapatmıyordu).
drop policy if exists isg_uyelik_insert on public.isg_uyelik;
create policy isg_uyelik_insert on public.isg_uyelik
  for insert to authenticated
  with check (
    public.isg_osgb_sistem_yoneticisi(auth.uid(), osgb_id)
    and user_id <> auth.uid()
  );

drop policy if exists isg_uyelik_update on public.isg_uyelik;
create policy isg_uyelik_update on public.isg_uyelik
  for update to authenticated
  using (
    public.isg_osgb_sistem_yoneticisi(auth.uid(), osgb_id)
    and user_id <> auth.uid()
  )
  with check (
    public.isg_osgb_sistem_yoneticisi(auth.uid(), osgb_id)
    and user_id <> auth.uid()
  );

drop policy if exists isg_uyelik_delete on public.isg_uyelik;
create policy isg_uyelik_delete on public.isg_uyelik
  for delete to authenticated
  using (
    public.isg_osgb_sistem_yoneticisi(auth.uid(), osgb_id)
    and user_id <> auth.uid()
  );

-- 7.4 isg_uyelik_isyeri: kullanıcı kendi satırlarını görür; yazma işyeri
--     yöneticisinde.
drop policy if exists isg_uyelik_isyeri_select on public.isg_uyelik_isyeri;
create policy isg_uyelik_isyeri_select on public.isg_uyelik_isyeri
  for select to authenticated
  using (user_id = auth.uid() or public.isg_isyeri_yoneticisi(auth.uid(), isyeri_id));

-- P0-B.5: yazma politikası 02'deki `isg_uyelik_isyeri_kilit` trigger'ıyla aynı
-- kurala hizalandı: işyerinin OSGB'sinde aktif `sistemYoneticisi` VE hedef
-- satır kullanıcının kendisi değil. (Önceden `isg_isyeri_yoneticisi` çağrılıyordu;
-- bu yardımcı osgbMuduru'yu da kapsar ve kendi satırına yazmayı engellemiyordu.)
drop policy if exists isg_uyelik_isyeri_yazma on public.isg_uyelik_isyeri;
create policy isg_uyelik_isyeri_yazma on public.isg_uyelik_isyeri
  for all to authenticated
  using (
    public.isg_isyeri_sistem_yoneticisi(auth.uid(), isyeri_id)
    and user_id <> auth.uid()
  )
  with check (
    public.isg_isyeri_sistem_yoneticisi(auth.uid(), isyeri_id)
    and user_id <> auth.uid()
  );

-- ======================= 8) ÜYELİK YÜKSELTME KORUMASI ======================
-- P0-B.5: Bu bölümdeki eski `isg_uyelik_korumasi()` trigger'ı KALDIRILDI.
-- Gerekçe: osgbMuduru'nun rol/nitelik değiştirmesine izin veriyordu ve yalnız
-- UPDATE'i kapsıyordu (INSERT ile sistemYoneticisi üyeliği oluşturma serbestti).
-- Yerini 02_cekirdek_tablolar.sql bölüm 5'teki iki kilit alır:
--   · `isg_uyelik_yetki_kilit` → `isg_uyelik_yetki_korumasi()`
--   · `isg_uyelik_isyeri_kilit` → `isg_uyelik_isyeri_korumasi()`
-- İkisi de INSERT/UPDATE/DELETE kapsar, hedef OSGB'de aktif sistemYoneticisi
-- ister, kendi satırını yazmayı ve osgb_id/user_id değişimini reddeder.
drop trigger if exists isg_uyelik_korumasi_tetik on public.isg_uyelik;
drop function if exists public.isg_uyelik_korumasi();

-- ======================= 8.1) KAPANIŞ DOĞRULAMASI (fail-closed) ============
-- Kurulum kanıtlanmadan commit'e ulaşılmaz. Dört sınıf denetim yapılır:
-- (1) istemci tablo/fonksiyon erişimi — (1a) anon hiçbir yetkiye sahip değil
--     (TRUNCATE/REFERENCES/TRIGGER dâhil), (1a-2) authenticated yalnız DML
--     yetkilerine sahip, (1b) isg_* fonksiyonlarında PUBLIC EXECUTE yok;
-- (2) RLS açık + zorunlu, (3) trigger fonksiyonlarına istemci EXECUTE yetkisi
-- verilmemiş olması, (4) kritik politikaların beklenen yardımcıyı gerçekten
-- çağırması (4b: 13 politika, konuma duyarlı), kilit trigger'larının yerinde
-- olması (4c) ve K-03 karar zincirinin kopuk olmaması (4d). Herhangi biri
-- eksikse exception atılır ve transaction geri alınır (`42501` =
-- insufficient_privilege).
do $kapi$
declare
  eksik text;
begin
  -- (1a) anon hiçbir isg_* tablosunu okuyamaz/yazamaz. TRUNCATE/REFERENCES/
  --      TRIGGER da denetlenir: TRUNCATE RLS'e TABİ DEĞİLDİR ve satır
  --      trigger'larını atlar; ekleme-yalnız (append-only) garantiyi yalnız
  --      bu yetkilerin YOKLUĞU korur.
  select string_agg(c.relname, ', ' order by c.relname) into eksik
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and c.relname like 'isg\_%'
     and (has_table_privilege('anon', c.oid, 'SELECT')
       or has_table_privilege('anon', c.oid, 'INSERT')
       or has_table_privilege('anon', c.oid, 'UPDATE')
       or has_table_privilege('anon', c.oid, 'DELETE')
       or has_table_privilege('anon', c.oid, 'TRUNCATE')
       or has_table_privilege('anon', c.oid, 'REFERENCES')
       or has_table_privilege('anon', c.oid, 'TRIGGER'));
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: anon tablo erişimi açık -> %', eksik
      using errcode = '42501';
  end if;

  -- (1a-2) authenticated hiçbir isg_* tablosunda TRUNCATE/REFERENCES/TRIGGER
  --        yetkisine sahip olmamalı. Bu yetkiler §2'de hiç verilmez; denetim
  --        Supabase varsayılan grant'lerinden sızma olursa kurulumu durdurur.
  select string_agg(c.relname, ', ' order by c.relname) into eksik
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and c.relname like 'isg\_%'
     and (has_table_privilege('authenticated', c.oid, 'TRUNCATE')
       or has_table_privilege('authenticated', c.oid, 'REFERENCES')
       or has_table_privilege('authenticated', c.oid, 'TRIGGER'));
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: authenticated için TRUNCATE/REFERENCES/TRIGGER açık -> %', eksik
      using errcode = '42501';
  end if;

  -- (1b) isg_* fonksiyonlarında PUBLIC (grantee 0) EXECUTE yetkisi yok
  select string_agg(distinct p.proname, ', ' order by p.proname) into eksik
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(
      coalesce(p.proacl, acldefault('f', p.proowner))) a
   where n.nspname = 'public'
     and p.proname like 'isg\_%'
     and a.grantee = 0;
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: PUBLIC EXECUTE yetkisi kaldırılmadı -> %', eksik
      using errcode = '42501';
  end if;

  -- (2) tüm isg_* tablolarında RLS açık ve zorunlu (FORCE)
  select string_agg(c.relname, ', ' order by c.relname) into eksik
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and c.relname like 'isg\_%'
     and (not c.relrowsecurity or not c.relforcerowsecurity);
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: RLS açık/zorunlu değil -> %', eksik
      using errcode = '42501';
  end if;

  -- (3) trigger fonksiyonlarına (rettype = trigger) authenticated EXECUTE yok.
  --     Bu, `isg_denetim_iz_degismez`i de kapsar: 03'te SECURITY INVOKER
  --     yapıldı ve 04'ün grant döngüsü onu artık atlıyor.
  select string_agg(p.proname, ', ' order by p.proname) into eksik
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname like 'isg\_%'
     and p.prorettype = 'trigger'::regtype
     and has_function_privilege('authenticated', p.oid, 'EXECUTE');
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: trigger fonksiyonuna authenticated EXECUTE verilmiş -> %', eksik
      using errcode = '42501';
  end if;

  -- (4a) isg_denetim_iz_degismez SECURITY DEFINER olmamalı (03 ile uyum)
  if exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'isg_denetim_iz_degismez'
       and p.prosecdef
  ) then
    raise exception 'P0-B.5/04 BAŞARISIZ: isg_denetim_iz_degismez hâlâ SECURITY DEFINER'
      using errcode = '42501';
  end if;

  -- (4b) kritik politikalar beklenen yardımcıyı gerçekten çağırmalı.
  -- `yerde`: 'qual' → USING ifadesinde, 'with_check' → WITH CHECK ifadesinde,
  -- 'ikisi' → her ikisinde aranır. DİKKAT: yalnız INSERT politikasının `qual`
  -- sütunu NULL'dur (pg_policies); yardımcı yalnız `with_check`'te görünür.
  -- Önceki sürüm her satırda `qual` arıyordu ve isg_*_insert politikalarında
  -- kurulumu haksız yere geri alıyordu (yanlış-negatif kapanış).
  with beklenen(tab, pol, iz, yerde) as (
    values
      ('isg_saglik_erisim_talep', 'isg_saglik_talep_select', 'isg_k03_yasak', 'qual'),
      ('isg_saglik_erisim_talep', 'isg_saglik_talep_insert', 'isg_k03_yasak', 'with_check'),
      ('isg_saglik_erisim_talep', 'isg_saglik_talep_karar',  'isg_k03_yasak', 'ikisi'),
      ('isg_saglik',              'isg_saglik_select',       'isg_saglik_okuyabilir', 'qual'),
      ('isg_saglik',              'isg_saglik_insert',       'isg_saglik_yazabilir', 'with_check'),
      ('isg_saglik',              'isg_saglik_update',       'isg_saglik_yazabilir', 'ikisi'),
      ('isg_saglik',              'isg_saglik_delete',       'isg_saglik_silebilir', 'qual'),
      ('isg_denetim_iz',          'isg_denetim_iz_select',   'isg_denetim_gorebilir', 'qual'),
      ('isg_denetim_iz',          'isg_denetim_iz_insert',   'isg_denetim_yazabilir', 'with_check'),
      ('isg_uyelik',              'isg_uyelik_insert',       'isg_osgb_sistem_yoneticisi', 'with_check'),
      ('isg_uyelik',              'isg_uyelik_update',       'isg_osgb_sistem_yoneticisi', 'ikisi'),
      ('isg_uyelik',              'isg_uyelik_delete',       'isg_osgb_sistem_yoneticisi', 'qual'),
      ('isg_uyelik_isyeri',       'isg_uyelik_isyeri_yazma', 'isg_isyeri_sistem_yoneticisi', 'ikisi')
  )
  select string_agg(b.pol, ', ' order by b.pol) into eksik
    from beklenen b
   where not exists (
     select 1
       from pg_policies pp
      where pp.schemaname = 'public'
        and pp.tablename = b.tab
        and pp.policyname = b.pol
        and (b.yerde = 'with_check'
             or coalesce(pp.qual, '') like '%' || b.iz || '%')
        and (b.yerde = 'qual'
             or coalesce(pp.with_check, '') like '%' || b.iz || '%')
   );
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: politika beklenen yardımcıyı çağırmıyor -> %', eksik
      using errcode = '42501';
  end if;

  -- (4c) kilit trigger'ları yerinde (02 + 03) ve eski osgbMuduru trigger'ı yok
  with trgler(ad, olmali) as (
    values
      ('isg_uyelik_yetki_kilit', true),
      ('isg_uyelik_isyeri_kilit', true),
      ('isg_denetim_iz_kilit', true),
      ('isg_saglik_satir_kilit', true),
      ('isg_saglik_talep_kilit', true),
      ('isg_uyelik_korumasi_tetik', false)
  )
  select string_agg(t.ad, ', ' order by t.ad) into eksik
    from trgler t
   where (select exists (
            select 1
              from pg_trigger g
              join pg_class c on c.oid = g.tgrelid
              join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public'
               and not g.tgisinternal
               and g.tgname = t.ad
          )) <> t.olmali;
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: trigger durumu beklenenden farklı -> %', eksik
      using errcode = '42501';
  end if;

  -- (4d) K-03=A karar zinciri: sağlık kararlarını veren HER yardımcının
  -- gövdesi `isg_k03_yasak` çağırmalı. Politika listesi (4b) yalnız dıştaki
  -- çağrıyı doğrular; burada çağrının İÇERİDE kaldığı doğrulanır. Böylece
  -- ileride bir yardımcıdan k03 kontrolü sessizce silinirse kurulum durur.
  -- Desen `public.isg_k03_yasak(` biçimindedir (çağrı gövdesi); çıplak ad
  -- yeterli DEĞİLDİR, çünkü yorumda geçen "isg_k03_yasak" kelimesi kapıyı
  -- haksız yere geçirirdi. Kalan risk: gövdeye yazılan bir YORUM satırı da
  -- bu deseni içerebilir; bu yüzden çağrı biçimini değiştiren her düzenleme
  -- bu desenle birlikte güncellenmelidir.
  select string_agg(z.proname, ', ' order by z.proname) into eksik
    from (values
      ('isg_hekim_yazabilir'),
      ('isg_uzman_yazabilir'),
      ('isg_saglik_okuyabilir'),
      ('isg_saglik_yazabilir'),
      ('isg_saglik_silebilir'),
      ('isg_saglik_karar_verebilir')
    ) as z(proname)
   where not exists (
     select 1
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname = z.proname
        and p.pronargs > 0
        and p.prosrc like '%public.isg_k03_yasak(%'
   );
  if eksik is not null then
    raise exception 'P0-B.5/04 BAŞARISIZ: K-03 karar zinciri kopuk (yardımcı isg_k03_yasak çağırmıyor) -> %', eksik
      using errcode = '42501';
  end if;

  raise notice 'P0-B.5/04 KAPANIŞ: anon kapalı, RLS zorunlu, trigger yetkileri kapalı, kritik politikalar yerinde';
end
$kapi$;

commit;

-- ======================= 9) NOTLAR VE ELLE DOĞRULAMA ======================
-- 9.1 SECURITY DEFINER yardımcıları `public.isg_*` fonksiyonlarıdır ve FORCE
--     RLS altında tabloları okuyabilmek için tanımlayan rolün (Supabase'de
--     migration rolü `postgres`) BYPASSRLS yeteneğine dayanır. Test projesinde
--     ilk doğrulanacak şey budur (madde 2/3): yardımcılar beklenen sonucu
--     döndürmezse erişim FAIL-CLOSED olur (veri sızmaz, işlev durur).
-- 9.2 İlk OSGB yöneticisi/Sistem Yöneticisi üyeliği SQL editöründen (postgres /
--     service_role) elle eklenir; uygulama kullanıcısı kendini yönetici yapamaz.
-- 9.3 `isg_denetim_iz` ve `isg_saglik_erisim_talep` için DELETE politikası
--     yoktur; iz kayıtları uygulama tarafından silinemez.
--
--   -- Beklenen: 7 tabloda rls_enabled = true, rls_forced = true
--   select relname, relrowsecurity, relforcerowsecurity
--     from pg_class
--    where relnamespace = 'public'::regnamespace
--      and relname like 'isg\_%' and relkind = 'r';
--
--   -- Beklenen: isg_saglik üzerinde 4 politika (select/insert/update/delete)
--   select policyname, cmd, roles
--     from pg_policies
--    where schemaname = 'public' and tablename = 'isg_saglik'
--    order by policyname;
--
--   -- Beklenen: anon için 0 satır
--   select grantee, table_name, privilege_type
--     from information_schema.role_table_grants
--    where table_schema = 'public' and grantee = 'anon';
--
--   -- Beklenen: helper fonksiyonlarda anon/PUBLIC EXECUTE yok
--   select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec
--     from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public' and p.proname like 'isg\_%';
--
--   -- P0-B.5: trigger fonksiyonlarına authenticated EXECUTE verilmemiş olmalı
--   -- (isg_denetim_iz_degismez dahil). Beklenen: 0 satır.
--   select p.proname, p.prosecdef,
--          has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
--     from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname like 'isg\_%'
--      and p.prorettype = 'trigger'::regtype
--      and has_function_privilege('authenticated', p.oid, 'EXECUTE');
--
--   -- P0-B.5: kilit trigger'ları (02 + 03) yerinde olmalı. Beklenen: 5 satır
--   -- (isg_uyelik_yetki_kilit, isg_uyelik_isyeri_kilit, isg_denetim_iz_kilit,
--   --  isg_saglik_satir_kilit, isg_saglik_talep_kilit).
--   select c.relname, t.tgname
--     from pg_trigger t
--     join pg_class c on c.oid = t.tgrelid
--    where c.relnamespace = 'public'::regnamespace
--      and not t.tgisinternal
--    order by c.relname, t.tgname;




