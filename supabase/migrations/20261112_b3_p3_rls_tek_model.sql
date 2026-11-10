-- İSG Takip Merkezi — B3-3 P3-b: TEK Model-2 RLS mimarisi
--
-- DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR.
-- Hiçbir veritabanına bağlanılmadı; statik olarak test/sema_rls_test.js ile
-- denetlenir.
--
-- ÖN KOŞUL (sıra zorunlu)
--   1) 20261109_r4_v2_rol_parite.sql       — rol sözlüğü (isg_rol_kanonik,
--                                            isg_rol_yazar)
--   2) 20261111_b3_p2_sema_onarim.sql      — isg_oda + isg_uyelik şeması
--                                            (aktif, kurum_id sütunları)
--   3) bu dosya                            — erişim fonksiyonları + politikalar
--   Bu dosya, P2 çalıştırılmadan UYGULANMAZ: `isg_uye()` gövdesi
--   `isg_uyelik.aktif` ve `kurum_id` sütunlarına atıfta bulunur ve PostgreSQL
--   `language sql` gövdelerini OLUŞTURMA anında doğrular.
--
-- NEDEN TEK DOSYA (B3-2 bulgusu)
--   PostgreSQL'de PERMISSIVE politikalar OR ile birleşir. "Yeni ve güvenli
--   politikalar ekle, eskileri bırak" yaklaşımı yetkiyi GENİŞLETİR: eski
--   `for all using (isg_uye(oda))` politikası yeni dar politikayı etkisiz kılar
--   ve anon politikası tüm satırları açık bırakır. Bu yüzden:
--     · eski politikalar ADLARIYLA ve TEK TEK düşürülür (aşağıdaki envanter),
--     · yeni politikalar komut başına (SELECT/INSERT/UPDATE) tanımlanır,
--     · DELETE için politika OLUŞTURULMAZ (varsayılan: RED).
--
-- POLİTİKA ENVANTERİ (ad nereden geliyor — tahmin yok)
--   isg_veri_anon              canlı ortam (anon, for all, using(true))  -> DOKUNULMAZ (kapsam dışı)
--   isg_veri_uye               20261108_r4_auth_rls.sql §KESİM           -> DÜŞÜRÜLÜR
--   isg_veri_uye_oku           20261109_r4_v2_rol_parite.sql (eski hâli) -> DÜŞÜRÜLÜR
--   isg_veri_uye_yaz           20261109_r4_v2_rol_parite.sql (eski hâli) -> DÜŞÜRÜLÜR
--   isg_veri_uye_select        20261109_r4_v2_auth_rls.sql (v2 dalı)     -> DÜŞÜRÜLÜR
--   isg_veri_uye_insert        20261109_r4_v2_auth_rls.sql (v2 dalı)     -> DÜŞÜRÜLÜR
--   isg_veri_uye_update        20261109_r4_v2_auth_rls.sql (v2 dalı)     -> DÜŞÜRÜLÜR
--   isg_veri_uye_delete        20261109_r4_v2_auth_rls.sql (v2 dalı)     -> DÜŞÜRÜLÜR
--   isg_veri_uyelik_sec        20261110_b3_anon_kapatma.sql (Model-1)    -> DÜŞÜRÜLÜR (yalnız uygulanmışsa var)
--   isg_veri_uyelik_yaz        20261110_b3_anon_kapatma.sql (Model-1)    -> DÜŞÜRÜLÜR (yalnız uygulanmışsa var)
--   isg_veri_uyelik_guncelle   20261110_b3_anon_kapatma.sql (Model-1)    -> DÜŞÜRÜLÜR (yalnız uygulanmışsa var)
--   isg_uyelik_kendi           20261111 (P2)                             -> KORUNUR
--   isg_oda_sahip_okuma        Model-1 tablosu politikası                -> KAPSAM DIŞI (tablo erişimi kapatılır)
--   isg_oda_uyelik_kendi       Model-1 tablosu politikası                -> KAPSAM DIŞI (tablo erişimi kapatılır)
--
-- KAPSAM DIŞI (B3-2 kararları)
--   · Anon erişiminin kapatılması/salt okunur yapılması: AYRI aşama. Bu dosya
--     `isg_veri_anon` politikasına ve `anon` rolünün tablo izinlerine DOKUNMAZ.
--     Yani B3 açığı bu betikten sonra da AÇIK kalır (bkz. §7 risk notu).
--   · Yetki kaydı/denetim (audit) ve `sonGiris` sunucu yazma yolu: R5.
--   · İstemci Auth geçişi (K-1/K-2/K-3, Y-3): P4.

begin;

-- ======================= 1) ERİŞİM FONKSİYONLARI ==========================
-- TEK YETKİ KAYNAĞI: `public.isg_uyelik.rol`.
-- İstemcinin gönderdiği rol/aktif/kurumId/isyerleri/tumIsyerleri alanları
-- SUNUCUDA yetki kaynağı DEĞİLDİR; burada hiçbir fonksiyon parametre olarak
-- kimlik ya da rol ALMAZ. Kimlik yalnız `auth.uid()`ten okunur.
--
-- SECURITY DEFINER GEREKÇESİ ve SINIRI
--   · Gerekçe: RLS politikası satır başına çağrılır; üyelik sorgusu her satırda
--     yeniden yetkilendirilmesin diye tek, sabit ve denetlenebilir karar noktası
--     istenir. Anon rolü de (kesim öncesi) hata değil `false` almalıdır.
--   · Sınır: definer fonksiyon tablo sahibi olarak çalışır ve RLS'i ATLAR.
--     Bu yüzden: search_path = '' (tüm adlar şema nitelikli), kimlik PARAMETRE
--     DEĞİL, yalnız boolean döner (veri sızdırmaz), execute yetkisi
--     public/anon'dan geri alınır.
create or replace function public.isg_uye(hedef_oda text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.isg_uyelik m
      left join public.isg_oda o on o.oda = m.oda
     where m.oda = hedef_oda
       and m.kullanici_id = (select auth.uid())
       and m.aktif is true                         -- pasif üye erişemez
       and (                                        -- kurum sınırı (K4)
             o.kurum_id is null
             or (m.kurum_id is not null and m.kurum_id = o.kurum_id)
           )
  );
$$;

comment on function public.isg_uye(text) is
  'Oturumlu kullanıcı bu odayı okuyabilir mi? aktif IS TRUE ve (oda kurumu doluysa) kurum eşleşmesi şarttır. Kimlik yalnız auth.uid() üzerinden okunur.';

-- Yazma AYRI bir karardır. Yazabilen roller istemci modelinden türetilmiştir
-- (assets/js/yetki.js ROLLER: saltOkunur bayrağı olmayan roller):
--   yonetici / sistemYoneticisi / yetkili -> yazar
--   osgbMuduru / goruntuleyici            -> YAZAMAZ (sunucu da reddeder)
-- Rol karşılaştırması HAM metinle DEĞİL, `isg_rol_kanonik()` üzerinden yapılır:
-- eski/bilinmeyen yazımlar fail-closed olarak görüntüleyiciye düşer.
create or replace function public.isg_uye_yazar(hedef_oda text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.isg_uyelik m
     where m.oda = hedef_oda
       and m.kullanici_id = (select auth.uid())
       and m.aktif is true
       and public.isg_rol_yazar(public.isg_rol_kanonik(m.rol))
       and public.isg_uye(hedef_oda)   -- tek karar noktası: aktiflik + kurum
  );
$$;

comment on function public.isg_uye_yazar(text) is
  'Yazma (INSERT/UPDATE) yetkisi: aktif üyelik + yazabilen rol + isg_uye koşulları. Okuma için isg_uye(); okuma yazmadan GENİŞTİR.';

revoke all on function public.isg_uye(text) from public;
revoke all on function public.isg_uye(text) from anon;
revoke all on function public.isg_uye_yazar(text) from public;
revoke all on function public.isg_uye_yazar(text) from anon;
grant execute on function public.isg_uye(text) to authenticated, service_role;
grant execute on function public.isg_uye_yazar(text) to authenticated, service_role;

-- ======================= 2) ESKİ POLİTİKALARIN TEMİZLİĞİ ===================
-- Permissive politikalar OR ile birleştiği için eski politikalar KALDIRILMADAN
-- yeni politika eklemek yetkiyi daraltmaz. Adlar yukarıdaki envanterden
-- gelir; tahmin edilmiş ad YOKTUR. Var olmayan politika için `drop policy if
-- exists` sessiz no-op'tur.
--
-- DOKUNULMAYAN: isg_veri_anon (anon erişimi kapatma AYRI aşama — B3-2 kararı).
drop policy if exists "isg_veri_uye"              on public.isg_veri;
drop policy if exists "isg_veri_uye_oku"          on public.isg_veri;
drop policy if exists "isg_veri_uye_yaz"          on public.isg_veri;
drop policy if exists "isg_veri_uye_select"       on public.isg_veri;
drop policy if exists "isg_veri_uye_insert"       on public.isg_veri;
drop policy if exists "isg_veri_uye_update"       on public.isg_veri;
drop policy if exists "isg_veri_uye_delete"       on public.isg_veri;
drop policy if exists "isg_veri_uyelik_sec"       on public.isg_veri;
drop policy if exists "isg_veri_uyelik_yaz"       on public.isg_veri;
drop policy if exists "isg_veri_uyelik_guncelle"  on public.isg_veri;

-- RLS'in açık olduğunu garanti et (v1 bunu varsayıyordu).
alter table public.isg_veri enable row level security;

-- ======================= 3) POLİTİKALAR (KOMUT BAŞINA) =====================
-- isg_veri şeması DEĞİŞMEZ: oda, veri (jsonb), guncelleme.

-- 3.a SELECT — üye olunan oda okunur. Pasif üye ve kurum uyuşmazlığı okumaz.
drop policy if exists "isg_veri_uye_oku" on public.isg_veri;
create policy "isg_veri_uye_oku" on public.isg_veri
  for select to authenticated
  using (public.isg_uye(oda));

-- 3.b INSERT — yeni satır YALNIZ yazma yetkili üyenin odasına.
-- `with check` satırın KENDİ `oda` değerini denetler: başka odanın satırı
-- eklenemez (eski `for all` bu ayrımı `using` içinde bulanıklaştırıyordu).
drop policy if exists "isg_veri_uye_ekle" on public.isg_veri;
create policy "isg_veri_uye_ekle" on public.isg_veri
  for insert to authenticated
  with check (public.isg_uye_yazar(oda));

-- 3.c UPDATE — `using` + `with check` BİRLİKTE:
--   using      : dokunulan satır erişilebilir bir odada mı?
--   with check : yazılan YENİ satır da erişilebilir bir odada mı?
-- İkincisi olmadan üye, kendi odasındaki satırı BAŞKA bir odanın kimliğine
-- taşıyabilirdi (oda takası / oda ele geçirme).
drop policy if exists "isg_veri_uye_guncelle" on public.isg_veri;
create policy "isg_veri_uye_guncelle" on public.isg_veri
  for update to authenticated
  using (public.isg_uye_yazar(oda))
  with check (public.isg_uye_yazar(oda));

-- ======================= 4) DELETE — VARSAYILAN RED =========================
-- B3-2 kararı: DELETE ayrı ve AÇIK tanımlanır. İş kurallarından "hangi rol
-- silebilir" sorusu net biçimde çıkarılamadığı için varsayılan RED'dir.
--   · isg_veri tek satırlık JSONB bloğudur; istemci hiçbir yerde DELETE
--     kullanmaz (assets/js içinde DELETE isteği yok). Silme ihtiyacı
--     doğduğunda aşağıdaki blok AÇIK kararla açılır.
--   · Politika yokluğu tek başına yeterli değildir; tablo izni de geri alınır
--     (savunma derinliği, §5).
--
-- AÇMA (yalnız yazılı onayla; şu an KAPALI):
--   create policy "isg_veri_uye_sil" on public.isg_veri
--     for delete to authenticated
--     using (public.isg_uye_yazar(oda));
--   grant delete on table public.isg_veri to authenticated;

-- ======================= 5) TABLO İZİNLERİ =================================
-- DELETE izni AÇIKÇA geri alınır: politika yokluğu + izin yokluğu = iki katman.
grant select, insert, update on table public.isg_veri to authenticated;
revoke delete, truncate on table public.isg_veri from authenticated;
grant all on table public.isg_veri to service_role;

-- `anon` rolüne BURADA DOKUNULMAZ (B3-2 kararı: anon kesimi ayrı aşama).
-- Mevcut anon politikası ve izinleri olduğu gibi kalır.

-- ======================= 6) MODEL-1 KALINTILARININ ETKİSİZLEŞTİRİLMESİ =====
-- 20261110_b3_anon_kapatma.sql (Model-1: isg_oda_sahip / isg_oda_uyelik)
-- UYGULANMAZ. Ancak bilinmeyen bir geçmişte uygulanmış olabilir; o durumda bu
-- tablolar istemciye açık kalmasın diye izinleri kapatılır. Tablo SİLİNMEZ ve
-- içeriği DEĞİŞTİRİLMEZ; yalnız erişim kapatılır. Tablo yoksa no-op.
do $blok$
begin
  if to_regclass('public.isg_oda_sahip') is not null then
    execute 'revoke all on table public.isg_oda_sahip from anon, authenticated';
    raise notice 'Model-1 tablosu isg_oda_sahip bulundu: istemci erişimi kapatıldı (tablo korunuyor).';
  end if;
  if to_regclass('public.isg_oda_uyelik') is not null then
    execute 'revoke all on table public.isg_oda_uyelik from anon, authenticated';
    raise notice 'Model-1 tablosu isg_oda_uyelik bulundu: istemci erişimi kapatıldı (tablo korunuyor).';
  end if;
end
$blok$;

-- ======================= 7) DOĞRULAMA VE AÇIK RİSK =========================
-- Uygulandıktan SONRA Supabase SQL editöründe (hiçbiri otomatik çalışmaz):
--
--   -- 7.1 isg_veri politikaları: 3 authenticated + 1 anon beklenir
--   select polname, cmd, roles, qual, with_check from pg_policies
--    where schemaname = 'public' and tablename = 'isg_veri'
--    order by polname;
--   -- Beklenen: isg_veri_anon (anon, ALL, qual=true),
--   --           isg_veri_uye_oku (SELECT), isg_veri_uye_ekle (INSERT),
--   --           isg_veri_uye_guncelle (UPDATE). DELETE politikası OLMAMALI.
--
--   -- 7.2 `for all` politikası KALMAMALI (yalnız anon politikası hariç)
--   select polname, cmd from pg_policies
--    where schemaname = 'public' and tablename = 'isg_veri' and cmd = 'ALL';
--   -- Beklenen: yalnız isg_veri_anon.
--
--   -- 7.3 RLS açık mı?
--   select relname, relrowsecurity from pg_class
--    where relname in ('isg_veri', 'isg_uyelik', 'isg_oda');
--
--   -- 7.4 authenticated'ın DELETE izni yok mu? (bos küme beklenir)
--   select grantee, privilege_type from information_schema.role_table_grants
--    where table_schema = 'public' and table_name = 'isg_veri'
--      and grantee = 'authenticated' and privilege_type = 'DELETE';
--
-- AÇIK RİSK (bilinçli, kapsam dışı)
--   `isg_veri_anon` politikası yerinde kaldığı için anon anahtarıyla REST
--   çağrısı yapan bir saldırgan HÂLÂ tüm satırları okuyup yazabilir. Bu betik
--   yalnız `authenticated` yolunu güvenli hâle getirir. B3 açığının kapanması
--   B′-B kesim adımına (anon salt okunur -> tam kapatma) bağlıdır ve B3-2
--   kararıyla AYRI aşamaya bırakılmıştır.

commit;
