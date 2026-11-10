-- İSG Takip Merkezi — B3-3 P2: Model-2 şema onarımı (R4 v2)
--
-- DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR.
-- Hiçbir veritabanına bağlanılmadı; yalnız statik olarak denetlendi
-- (test/sema_rls_test.js).
--
-- KAPSAM (B3-3 / P2)
--   1) Model-2 tablolarını idempotent biçimde hazırlar: isg_oda, isg_uyelik.
--   2) 20261108 (R4 v1) DAHA ÖNCE UYGULANMIŞ OLSA BİLE eksik sütunları
--      (kurum_id, aktif, guncelleme, olusturan) güvenli biçimde tamamlar.
--      `create table if not exists` TEK BAŞINA YETMEZ: tablo varsa sütunlar
--      hiç oluşmaz ve `isg_uye(oda)` çalışma anında hata verir.
--   3) Eski rol CHECK kısıtını (('sistem','yonetici','uzman','goruntuleyici'))
--      kanonik sözlükle değiştirir.
--   4) Eski rol kodlarını ENVANTERLER; dönüşümü OTOMATİK YAPMAZ.
--   5) İndeks, izin (grant/revoke) ve RLS'i tek yerden kurar.
--
-- KAPSAM DIŞI (bilinçli)
--   · Erişim fonksiyonları (isg_uye / isg_uye_yazar) ve RLS politikaları:
--     20261112_b3_p3_rls_tek_model.sql (P3-b).
--   · Anon erişiminin kapatılması: B3-2 kararı gereği AYRI aşama
--     (20261110_b3_anon_kapatma.sql UYGULANMAZ; bkz. supabase/MIGRASYON-DURUM.md).
--   · Üyeliklerin gerçek kullanıcılarla eşleştirilmesi / veri taşıma: P5.
--
-- İKİ SENARYO (hangisinin gerçek olduğu VARSAYILMAZ)
--   G1: 20261108 uygulanmış. Tablo vardır, sütunlar eksik olabilir, rol CHECK
--       kısıtı eski sözlüktedir.  -> ALTER TABLE ... ADD COLUMN IF NOT EXISTS
--       ve kısıt onarımı devreye girer.
--   G2: Hiçbir R4 betiği uygulanmamış. -> CREATE TABLE IF NOT EXISTS tam şemayı
--       kurar; onarım blokları no-op olur.
--   İki senaryoda da betik İKİNCİ KEZ çalıştırılabilir olmalıdır.
--
-- GERİ ALMA
--   · Yeni tablo/sütunlar silinmez (veri kaybı riski yok: mevcut satırlar
--     korunur, hiçbir UPDATE/DELETE çalışmaz).
--   · Rol kısıtını geri almak için: isg_uyelik_rol_kanonik düşürülür ve
--     gerekirse eski kısıt yeniden eklenir (aşağıda §9 notu).
--   · Betik DDL'i tek işlem içindedir (BEGIN/COMMIT); hata hâlinde hiçbir
--     değişiklik kalmaz.

begin;

-- ======================= 0) ÖN KOŞULLAR ====================================
-- Supabase dışı bir PostgreSQL'de `auth.users` yoktur; sessizce yanlış şema
-- kurmak yerine açık hata verilir.
do $blok$
begin
  if to_regclass('auth.users') is null then
    raise exception 'auth.users bulunamadı: bu betik Supabase projesinde çalıştırılmalıdır.';
  end if;
end
$blok$;

-- Var olan isg_uyelik beklenen kimlik sütununu taşımıyorsa DUR.
-- (B3-2 §P2: "Gerçek şemada farklı isimler varsa mevcut tasarımı esas al" —
--  tanımadığımız bir şemayı tahminle onarmıyoruz.)
do $blok$
begin
  if to_regclass('public.isg_uyelik') is not null
     and not exists (
       select 1 from information_schema.columns
        where table_schema = 'public'
          and table_name = 'isg_uyelik'
          and column_name = 'kullanici_id'
     ) then
    raise exception 'public.isg_uyelik beklenen kullanici_id sütununu içermiyor; şema elle incelenmelidir (P2 durduruldu).';
  end if;
end
$blok$;

-- ======================= 1) ODA SİCİLİ (Model-2) ===========================
-- NEDEN VAR: kurum izolasyonu en az "bir oda = bir kurum" düzeyinde tutulmalı.
-- `isg_veri` şeması DEĞİŞTİRİLMEZ (geri dönüş riski düşük kalsın).
-- İstemciye KAPALIDIR: RLS açık + politika yok -> yalnız SECURITY DEFINER
-- fonksiyonlar ve service_role okur.
create table if not exists public.isg_oda (
  oda text primary key,
  kurum_id text,
  olusturma timestamptz not null default now(),
  kurum_degisim timestamptz
);

comment on table public.isg_oda is
  'Oda -> kurum sicili. İstemciye KAPALI (RLS açık, politika yok). Kurum eşleşmesi isg_uye() içinde denetlenir (20261112).';

-- ======================= 2) ÜYELİK TABLOSU (Model-2) =======================
-- `rol` dekoratif DEĞİLDİR: yazma politikası bu sütuna bakar (20261112).
-- `aktif`: koddaki `kullanici.aktif === false` semantiğinin sunucu karşılığı.
-- Pasif üye HİÇBİR satır okumaz/yazmaz.
-- NOT: Bu CREATE yalnız G2 (temiz kurulum) senaryosunda iş görür. Tablo zaten
-- varsa hiçbir sütun eklenmez -> §3 onarım bölümü devreye girer.
create table if not exists public.isg_uyelik (
  oda text not null,
  kullanici_id uuid not null references auth.users (id) on delete cascade,
  eposta text not null,
  rol text not null default 'goruntuleyici',
  kurum_id text,
  aktif boolean not null default true,
  olusturma timestamptz not null default now(),
  guncelleme timestamptz not null default now(),
  olusturan uuid,
  primary key (oda, kullanici_id),
  constraint isg_uyelik_rol_kanonik
    check (rol in ('sistemYoneticisi', 'yonetici', 'osgbMuduru', 'yetkili', 'goruntuleyici')),
  constraint isg_uyelik_eposta_bicim
    check (position('@' in eposta) > 1)
);

comment on table public.isg_uyelik is
  'Hangi Auth kullanıcısı hangi odaya hangi rolle erişebilir. RLS kararı buradan verilir. YAZMA POLİTİKASI YOKTUR: satır ekleme/düzenleme yalnız service_role veya panelden yapılır.';

-- ======================= 3) SÜTUN ONARIMI (G1) =============================
-- Sıra ve gerekçe:
--  · kurum_id   : NULL bırakılır. Tahminle doldurulmaz (B3-2 §P2).
--  · aktif      : VARSAYILAN VERİLMEDEN eklenir. Mevcut satırlar NULL kalır ve
--                 fonksiyonlar `aktif is true` aradığı için PASİF sayılır
--                 (fail-closed). Mevcut üyelikleri "aktif" varsaymak yetki
--                 genişletmesi olurdu.
--                 Eklendikten SONRA `set default true` uygulanır: yalnız
--                 GELECEKTEKİ insert'ler varsayılan aktif olur (G2 ile parite).
--  · guncelleme : NULL kalması sorun değil; yalnız denetim/operasyon alanıdır.
--  · olusturan  : NULL bırakılır (kim geriye dönük atanamaz).
alter table public.isg_uyelik add column if not exists kurum_id text;
alter table public.isg_uyelik add column if not exists aktif boolean;
alter table public.isg_uyelik add column if not exists guncelleme timestamptz;
alter table public.isg_uyelik add column if not exists olusturan uuid;

-- Yeni satırlar için varsayılan: aktif. (Mevcut NULL satırlar DEĞİŞMEZ.)
alter table public.isg_uyelik alter column aktif set default true;

-- Eposta sütunu çok eski bir denemede hiç oluşmamış olabilir; varsa no-op.
alter table public.isg_uyelik add column if not exists eposta text;

-- Sütun açıklamaları ONARIMDAN SONRA yazılır: G1 senaryosunda sütunlar bu
-- blokta oluştuğu için `comment on column` daha önce çalıştırılırsa hata verir.
comment on column public.isg_uyelik.rol is
  'isg_rol_kanonik() sözlüğündeki değerlerden biri olmalıdır. Yazma yetkisi süzgeci: isg_uye_yazar() (20261112).';
comment on column public.isg_uyelik.kurum_id is
  'Üyenin kurum başı. Oda sicilinde kurum_id DOLU ise eşitlik ZORUNLUDUR (isg_uye). Oda kurumu boşsa denetim devre dışıdır: tek odada çok kurum çalışan mevcut kurulumlar bozulmaz.';
comment on column public.isg_uyelik.aktif is
  'false ise üye hiçbir satır okumaz/yazmaz. NULL değeri de pasif sayılır (fail-closed); bkz. §3 aktif onarımı.';

-- ======================= 4) ROL CHECK KISITI ONARIMI =======================
-- SORUN (B3-2): 20261108 kısıtı ('sistem','yonetici','uzman','goruntuleyici')
-- kanonik sözlükle UYUŞMUYOR. Kanonik bir rol ('yetkili', 'sistemYoneticisi',
-- 'osgbMuduru') yazılamıyor; eski kodlar ise sessizce kabul ediliyordu.
--
-- Kısıt ADI sürüme göre değişebildiği için (inline CHECK otomatik ad alır)
-- ad TAHMİN EDİLMEZ: tanımında "rol" geçen CHECK kısıtları bulunup düşürülür.
do $blok$
declare ad text;
begin
  for ad in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.isg_uyelik'::regclass
       and c.contype = 'c'
       and c.conname <> 'isg_uyelik_rol_kanonik'
       and pg_get_constraintdef(c.oid) ilike '%rol%'
  loop
    execute format('alter table public.isg_uyelik drop constraint %I', ad);
    raise notice 'Eski rol kısıtı düşürüldü: %', ad;
  end loop;
end
$blok$;

-- Yeni kısıt NOT VALID eklenir:
--   · G2 (temiz kurulum): kısıt zaten VALID olarak vardır, bu blok no-op.
--   · G1 (20261108 uygulanmış): eski satırlarda 'sistem'/'uzman' OLABİLİR.
--     NOT VALID bu satırların SİLİNMESİNİ/DÖNÜŞTÜRÜLMESİNİ engellemez,
--     ama YENİ ve DEĞİŞTİRİLEN satırlarda kısıt uygulanır: kanonik olmayan
--     değer reddedilir.
--     DİKKAT (operasyonel): NOT VALID kısıt, güncellenen eski satırı da
--     denetler. 'sistem'/'uzman' taşıyan bir satırın başka bir alanı
--     güncellenirse CHECK ihlali alınır. Bu yüzden §8 envanteri çıkarılıp
--     §9 dönüşümü (daraltma) uygulanmalı, ardından VALIDATE edilmelidir.
do $blok$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.isg_uyelik'::regclass
       and conname = 'isg_uyelik_rol_kanonik'
  ) then
    alter table public.isg_uyelik
      add constraint isg_uyelik_rol_kanonik
      check (rol in ('sistemYoneticisi', 'yonetici', 'osgbMuduru', 'yetkili', 'goruntuleyici'))
      not valid;
  end if;
end
$blok$;

-- E-posta biçimi kısıtı: G1'de hiç yoksa eklenir; mevcut kirli satırlar
-- yüzünden betik düşmesin diye NOT VALID.
do $blok$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.isg_uyelik'::regclass
       and conname = 'isg_uyelik_eposta_bicim'
  ) then
    alter table public.isg_uyelik
      add constraint isg_uyelik_eposta_bicim
      check (position('@' in eposta) > 1)
      not valid;
  end if;
end
$blok$;

-- ======================= 5) İNDEKSLER ======================================
-- PK (oda, kullanici_id) sırası auth.uid() araması için TERS; her RLS kararı
-- tam taramaya düşmesin diye yardımcı indeksler.
create index if not exists isg_uyelik_kullanici_idx
  on public.isg_uyelik (kullanici_id);
create index if not exists isg_uyelik_oda_aktif_idx
  on public.isg_uyelik (oda, aktif);

-- ======================= 6) TABLO İZİNLERİ =================================
-- Üyelik tablosu: `anon` hiçbir şey yapamaz (RLS zaten kapalı; savunma
-- derinliği). `authenticated` YALNIZ okur — satır görünürlüğü RLS ile
-- daraltılır. Yazma yalnız service_role/panel: rol ve kapsam yükseltmesi için
-- istemci yolu kapalıdır.
revoke all on table public.isg_uyelik from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.isg_uyelik from authenticated;
grant select on table public.isg_uyelik to authenticated;
grant all on table public.isg_uyelik to service_role;

-- Oda sicili: istemciye tamamen kapalı. Kurum bilgisi yalnız definer
-- fonksiyonların içinden okunur.
revoke all on table public.isg_oda from anon, authenticated;
grant all on table public.isg_oda to service_role;

-- ======================= 7) RLS ============================================
alter table public.isg_uyelik enable row level security;
alter table public.isg_oda enable row level security;

-- Kullanıcı YALNIZ kendi üyelik satırını okur; başka üyeyi listeleyemez.
-- Yazma politikası bilinçli olarak YOKTUR: kullanıcı kendi rolünü/aktif
-- bayrağını/kurum kapsamını değiştiremez (kendi üyeliğini aktifleştiremez).
drop policy if exists "isg_uyelik_kendi" on public.isg_uyelik;
create policy "isg_uyelik_kendi" on public.isg_uyelik
  for select to authenticated
  using (kullanici_id = (select auth.uid()));

-- isg_oda için politika YOK: RLS açık + politika yok = erişim yok.

-- ======================= 8) ESKİ ROL ENVANTERİ =============================
-- Bu betik HİÇBİR veriyi dönüştürmez; yalnız aşağıdaki sorgularla envanter
-- çıkarılır. Sorgular YORUMDADIR (otomatik çalışmaz); operatör Supabase SQL
-- editöründe elle çalıştırır.
--
--   -- 8.1 Kanonik olmayan roller (tablo + frekans)
--   select rol, count(*) as adet
--     from public.isg_uyelik
--    where rol not in ('sistemYoneticisi', 'yonetici', 'osgbMuduru',
--                      'yetkili', 'goruntuleyici')
--    group by rol order by adet desc;
--
--   -- 8.2 Kısıt durumu (VALID mi?)
--   select conname, convalidated, pg_get_constraintdef(oid)
--     from pg_constraint
--    where conrelid = 'public.isg_uyelik'::regclass and contype = 'c';
--
--   -- 8.3 Aktif bayrağı dağılımı (NULL = onarım öncesi satırlar = pasif)
--   select aktif, count(*) from public.isg_uyelik group by aktif;
--
--   -- 8.4 Kurum eşleşmesi denetimi (uyuşmayan satırlar erişim ALMAZ)
--   select m.oda, m.kullanici_id, m.rol, m.kurum_id, o.kurum_id as oda_kurum
--     from public.isg_uyelik m
--     left join public.isg_oda o on o.oda = m.oda
--    where o.kurum_id is not null
--      and (m.kurum_id is null or m.kurum_id <> o.kurum_id);
--
-- ======================= 9) VERİ DÖNÜŞÜMÜ (KAPALI) =========================
-- B3-2 KARARI: eski rol kodlarına OTOMATİK yetki yükseltmesi YAPILMAZ.
-- `sistem` doğrudan `sistemYoneticisi` DEĞİLDİR; `uzman` da doğrudan `yetkili`
-- değildir. Aşağıdaki bloklar YORUMDADIR.
--
-- Çalışma zamanı güvenliği bu bloğa bağlı değildir: isg_rol_kanonik('sistem')
-- ve isg_rol_kanonik('uzman') 'goruntuleyici' döner (fail-closed).
--
-- 9.A DARALTMA — yetki artışı yok, önerilen varsayılan:
--     update public.isg_uyelik
--        set rol = 'goruntuleyici'
--      where rol not in ('sistemYoneticisi', 'yonetici', 'osgbMuduru',
--                        'yetkili', 'goruntuleyici');
--
-- 9.B YÜKSELTME — yalnız yazılı onay + kullanıcı bazlı inceleme:
--     update public.isg_uyelik set rol = 'sistemYoneticisi'
--      where rol = 'sistem' and kullanici_id = '<auth-kullanici-id>';
--     update public.isg_uyelik set rol = 'yetkili'
--      where rol = 'uzman'  and kullanici_id = '<auth-kullanici-id>';
--
-- 9.C Dönüşümden SONRA kısıtı doğrula:
--     alter table public.isg_uyelik validate constraint isg_uyelik_rol_kanonik;
--
-- 9.D Aktif bayrağını AÇMA (mevcut üyeleri toplu aktif yapmak yetki
--     genişletmesidir). Karar kullanıcı bazlı verilir:
--     update public.isg_uyelik set aktif = true
--      where kullanici_id = '<auth-kullanici-id>' and oda = '<oda>';

-- ======================= 10) DOĞRULAMA =====================================
-- Uygulandıktan SONRA Supabase SQL editöründe (hiçbiri otomatik çalışmaz):
--
--   -- 10.1 Sütunlar tam mı? (7 satır beklenir)
--   select column_name, data_type, is_nullable, column_default
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'isg_uyelik'
--    order by ordinal_position;
--
--   -- 10.2 RLS açık mı?
--   select relname, relrowsecurity from pg_class
--    where relname in ('isg_uyelik', 'isg_oda');
--
--   -- 10.3 Politikalar (isg_uyelik'te YALNIZ isg_uyelik_kendi olmalı)
--   select polname, cmd, roles from pg_policies
--    where schemaname = 'public' and tablename = 'isg_uyelik';
--
--   -- 10.4 Kanonik roller kısıttan geçiyor mu? (hepsi başarılı olmalı)
--   --      Not: aşağıdaki insert'ler deneme amaçlıdır; gerçek kullanıcı açmaz,
--   --      auth.users'ta karşılığı olmadığı için FK hatası verir. Kısıt
--   --      davranışını görmek için `begin; ... rollback;` içinde deneyin.
--   --   begin;
--   --   insert into public.isg_uyelik (oda, kullanici_id, eposta, rol, aktif)
--   --   values ('_deneme', gen_random_uuid(), 'a@b.c', 'yetkili', true);  -- OK
--   --   rollback;
--
--   -- 10.5 Geçersiz rol reddediliyor mu? (CHECK ihlali BEKLENİR)
--   --   begin;
--   --   insert into public.isg_uyelik (oda, kullanici_id, eposta, rol)
--   --   values ('_deneme', gen_random_uuid(), 'a@b.c', 'sistem');          -- HATA
--   --   rollback;

commit;

-- ARŞİV NOTU
--   20261110_b3_anon_kapatma.sql UYGULANMAZ ve bu betiğin parçası değildir.
--   O dosya Model-1 (isg_oda_sahip / isg_oda_uyelik) yaklaşımını kurar;
--   Model-2 ile karıştırılmamalıdır. Ayrıntı: supabase/MIGRASYON-DURUM.md.
