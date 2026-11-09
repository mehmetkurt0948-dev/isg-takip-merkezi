-- İSG Takip Merkezi — B3: paylaşılan kayıt (public.isg_veri) anon erişiminin kapatılması
--
-- DURUM: UYGULANMAMIŞTIR. Bu dosya yalnızca plandır; canlı Supabase projesine
--         bağlanılmadı, hiçbir DDL/RLS değişikliği çalıştırılmadı.
--
-- NEDEN GEREKLİ (B3 bulgusu):
--   Canlı ortamda `isg_veri` üzerinde şu politika oluşturulmuş durumda:
--       create policy "isg_veri_anon" on public.isg_veri
--         for all to anon using (true) with check (true);
--   Anon anahtarı istemci paketinde (bulut-kimlik.js) gömülü olduğu için
--   siteyi açan HERKES bu anahtarı okuyabilir; politika da tüm satırlara
--   koşulsuz okuma/yazma verdiği için paylaşılan JSONB gövdesini (kullanıcılar,
--   roller, işyerleri, kayıtlar) okuyup değiştirebilir.
--   2.29.0'da istemci tarafında yapılanlar bunu KAPATMAZ:
--       · yetki.korunmasiz kaldırıldı, istemci taraflı şifre sıfırlama kapatıldı,
--       · parola paylaşılan gövdeye yazılmıyor, giriş mesajları ifşa etmiyor.
--   Bunlar yalnızca "tarayıcı konsolundan tek satırla" istismarı engeller;
--   doğrudan REST çağrısı yapan bir saldırganı engellemez. Gerçek sınır burasıdır.
--
-- ÖN KOŞUL: R4 Supabase Auth geçişi (bkz. PLAN-R4-SUPABASE.md ve
--   20261108_r4_auth_rls.sql). Uygulama bu dosyadan sonra anon anahtarla
--   eşitleme YAPAMAZ; kimlik doğrulamalı istemci (authenticated rolü) gerekir.
--
-- SIRA:
--   1) Uygulama kodu Auth oturumu ile çalışacak şekilde yayınlanır.
--   2) Aşağıdaki blok okuma/yazmayı yalnız `authenticated` rolüne ve oda
--      sahipliğine bağlar.
--   3) Eski düz metin `sifre` alanları paylaşılan gövdeden temizlenir
--      (bkz. 4. blok) — yedek alındıktan sonra.
--
-- GERİ ALMA: 6. bloktaki not; politika yeniden yazılarak eski hâle dönülebilir.
--   Ancak eski hâle dönmek B3 açığını geri açar.

begin;

-- 1) Anon rolünün tablo üzerindeki doğrudan yetkileri kaldırılır.
revoke all on table public.isg_veri from anon;

-- 2) Eski geniş politikayı kaldır (varsa).
drop policy if exists "isg_veri_anon" on public.isg_veri;

-- 3) Sahiplik tablosu: hangi odanın hangi kimliğe ait olduğu.
--    (R4 Auth ile gelen auth.users.id referans alınır.)
create table if not exists public.isg_oda_sahip (
  oda text primary key,
  sahip uuid not null references auth.users (id) on delete cascade,
  olusturma timestamptz not null default now()
);

alter table public.isg_oda_sahip enable row level security;

drop policy if exists "isg_oda_sahip_okuma" on public.isg_oda_sahip;
create policy "isg_oda_sahip_okuma" on public.isg_oda_sahip
  for select to authenticated
  using (sahip = auth.uid());

-- 4) Üyelik tablosu (aşağıdaki politikaların ön koşulu; önce oluşturulur).
create table if not exists public.isg_oda_uyelik (
  oda text not null,
  kullanici uuid not null references auth.users (id) on delete cascade,
  yazar boolean not null default true,
  olusturma timestamptz not null default now(),
  primary key (oda, kullanici)
);

alter table public.isg_oda_uyelik enable row level security;

drop policy if exists "isg_oda_uyelik_kendi" on public.isg_oda_uyelik;
create policy "isg_oda_uyelik_kendi" on public.isg_oda_uyelik
  for select to authenticated
  using (kullanici = auth.uid());

-- 5) Veri tablosu politikaları: yalnız kimlik doğrulanmış ve o odaya atanmış
--    kullanıcı okur/yazar. Anon rolü için HİÇBİR politika tanımlanmaz; RLS
--    açıkken politika yokluğu = erişim yok.
drop policy if exists "isg_veri_uyelik_sec" on public.isg_veri;
create policy "isg_veri_uyelik_sec" on public.isg_veri
  for select to authenticated
  using (
    exists (
      select 1 from public.isg_oda_uyelik u
      where u.oda = isg_veri.oda and u.kullanici = auth.uid()
    )
  );

drop policy if exists "isg_veri_uyelik_yaz" on public.isg_veri;
create policy "isg_veri_uyelik_yaz" on public.isg_veri
  for insert to authenticated
  with check (
    exists (
      select 1 from public.isg_oda_uyelik u
      where u.oda = isg_veri.oda and u.kullanici = auth.uid() and u.yazar
    )
  );

drop policy if exists "isg_veri_uyelik_guncelle" on public.isg_veri;
create policy "isg_veri_uyelik_guncelle" on public.isg_veri
  for update to authenticated
  using (
    exists (
      select 1 from public.isg_oda_uyelik u
      where u.oda = isg_veri.oda and u.kullanici = auth.uid() and u.yazar
    )
  )
  with check (
    exists (
      select 1 from public.isg_oda_uyelik u
      where u.oda = isg_veri.oda and u.kullanici = auth.uid() and u.yazar
    )
  );

-- 6) Eski düz metin parolaların paylaşılan gövdeden temizlenmesi.
--    DİKKAT: Geri dönüşü yoktur. Önce yedek alın.
--    Bu adım R4 Auth geçişi tamamlandıktan SONRA çalıştırılmalıdır; aksi hâlde
--    kullanıcılar giriş yapamaz (parola yalnızca kendi cihazlarında kalır).
-- update public.isg_veri
--    set veri = jsonb_set(
--          veri,
--          '{kullanicilar}',
--          coalesce((
--            select jsonb_agg(k - 'sifre')
--              from jsonb_array_elements(veri -> 'kullanicilar') as k
--          ), '[]'::jsonb)
--        ),
--        guncelleme = now()
--  where veri ? 'kullanicilar';

commit;

-- DOĞRULAMA (uygulandıktan sonra):
--   select relrowsecurity from pg_class where relname = 'isg_veri';   -- true
--   select polname, roles, cmd from pg_policies where tablename = 'isg_veri';
--   -- anon rolü içeren politika KALMAMALI.
--
-- NOT: Bu betik uygulanmadan 2.29.0 istemcisiyle eşitleme yalnızca mevcut
--   (geniş) politika sayesinde çalışmaya devam eder; yani canlıdaki B3 açığı
--   sunucu tarafında HÂLÂ AÇIKTIR.
