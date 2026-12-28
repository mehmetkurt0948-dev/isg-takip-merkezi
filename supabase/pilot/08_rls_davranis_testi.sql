-- TASLAK: UYGULANMADI. Yalnızca yeni boş pilot Supabase projesi içindir. Gerçek veritabanında çalıştırmadan önce bağımsız inceleme ve kullanıcı onayı gerekir.
--
-- İSG Takip Merkezi — P0-B.5 / 08: RLS DAVRANIŞ TESTİ
-- (rol + JWT claim taklidiyle tek geçişte PASS/FAIL raporu)
--
-- AMAÇ
--   `01`–`04` (+ ek `06`/`07`) ile kurulan RLS politikalarının ve SECURITY
--   DEFINER yardımcılarının GERÇEK davranışını, istemci rolünü (`authenticated`)
--   ve Supabase JWT claim'ini (`request.jwt.claims`) taklit ederek tek
--   çalıştırmada ölçmek. `05_dogrulama_sorgulari.sql` yalnız KATALOG doğrulaması
--   yapar ve davranış (JWT/RLS) testlerini açıkça başka bir dosyaya bırakır; bu
--   dosya o boşluğu kapatır (N-4 → D-2-C.4.3 devri, bkz.
--   test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md).
--
-- DURUM
--   TASLAK — UYGULANMADI. Yeni ve EK bir dosyadır; `01`–`07` dosyalarına
--   DOKUNULMAMIŞTIR. Bu dosya `01`–`07`'yi yeniden çalıştırmaz, şema kurmaz,
--   politika/yardımcı gövdesi, GRANT veya RLS bayrağı değiştirmez.
--   Supabase SQL editöründe (pilot proje: ihvlgjdibgurtfmcxhbu) dosyanın TAMAMI
--   bir kez, yukarıdan aşağıya çalıştırılır. Dosya `begin;` ile başlar ve
--   `rollback;` ile biter: hiçbir satır ve hiçbir nesne kalmaz.
--
-- GÜVENLİK
--   · Gerçek verisi olan bir projede ÇALIŞTIRILMAMALIDIR: test kullanıcıları
--     `auth.users` içine eklenir (rollback ile silinir) ve test OSGB / işyeri /
--     üyelik / sağlık / talep / denetim izi satırları gerçek tablolara yazılır.
--   · Dosya YETKİ MODELİNİ DEĞİŞTİRMEZ. Yalnız ölçüm için `public.isg_08_kontrol`
--     adlı geçici bir raporlama yardımcısı oluşturulur ve dosya sonunda DROP
--     edilir (transaction içinde olduğu için `rollback` zaten siler).
--   · `raise exception` YALNIZ ön koşul bozukken atılır (fail-closed): ön koşul
--     sağlanmazsa sonraki tüm beklentiler yanlış olacağı için durmak gerekir.
--     Tek tek kontroller exception ATMaz; PASS/FAIL olarak raporlanır, böylece
--     tek çalıştırmada tablonun tamamı görülür (kapı değil, ölçüm).
--
-- VERİ
--   Tüm fixture satırları `rollback;` ile geri alınır. Test kullanıcılarının
--   kimlikleri çalışma anında `gen_random_uuid()` ile üretilir; e-postaları
--   `isg08.<ad>@example.test` biçimindedir (gerçek kullanıcıyla
--   çakışmaz, dışarıya veri taşımaz). Sağlık/denetim izi fixture'larında
--   11 haneli T.C. kimlik no benzeri dizi KULLANILMAZ (CHECK reddeder); bu
--   kuralın kendisi §6.8'de ayrıca test edilir.
--
-- ÖN KOŞUL
--   · Pilot proje: ihvlgjdibgurtfmcxhbu (boş/test proje).
--   · `01` → `02` → `03` → `04` sırası uygulanmış olmalıdır; ek olarak `06`
--     ve `07` uygulanmış olmalıdır. `07` olmadan `isg_denetim_yazabilir` eski
--     gevşek gövdesiyle kalır (`isyeri_id is null` dalı her aktif üyeye açık)
--     ve §8 beklentileri yanlış olur; §0.3 bunu fail-closed durdurur.
--   · Oturum `postgres` ile açılmış olmalıdır. `postgres` Supabase'te
--     `rolbypassrls` taşıdığı için FORCE RLS'e rağmen muaftır; bu yüzden dosya
--     `set local role authenticated` + `request.jwt.claims` ile istemciyi
--     taklit eder. SECURITY DEFINER yardımcılar FORCE RLS altında tanımlayanın
--     (postgres) BYPASSRLS'i ile okur (04 §1.3–1.5 notları).
--   · Yerel `psql` yoktur: dosya STATİK inceleme ile yazılmıştır. Çalıştırma ve
--     PASS/FAIL sonuçları pilot projede kullanıcı tarafından üretilmelidir.
--
-- KAPSAM (ölçülen kararlar)
--   K-03=A : sistemYoneticisi / osgbMuduru sağlık akışında her zaman FALSE.
--   K-02=A : hekim olmayan yönetici sağlık YAZAMAZ (okuyabilir).
--   K-01=C : uzman sınıfı ↔ tehlike sınıfı eşiği (A: hepsi, B: az/tehlikeli, C: az).
--   K-4    : OSGB izolasyonu + erişim izni + aktif görevlendirme (+ tarih aralığı).
--   07     : denetim izi YAZMA kapsamı = OKUMA kapsamı; işyeri bağlantısız
--            (`isyeri_id is null`) iz yalnız sistemYoneticisi.
--
-- SINIRLAR (bilinçli)
--   · `isg_saglik_erisim_talep` için DELETE testi YOKTUR: `authenticated`
--     rolüne DELETE yetkisi verilmemiştir (04 §2) ve DELETE politikası yoktur.
--     Bu, §7.14'te yetki reddi olarak (42501) ölçülür.
--   · `isg_denetim_iz` UPDATE/DELETE istemci rolünde yetki/RLS düzeyinde reddedilir;
--     asıl append-only trigger kanıtı sahip oturumunda (§8.18) ölçülür.
--   · JWT'siz oturum (auth.uid() null) tüm 02/03 trigger'larında muaftır; bu
--     yüzden kilitler hem istemci rolüyle hem de sahipte claim verilerek ölçülür.
--   · Testler tek bir transaction içinde sıralı çalışır; bir senaryonun eklediği
--     satır sonraki sayım beklentilerini etkiler. Bu yüzden her beklenti kendi
--     bloğunun başında fixture'dan hesaplanmıştır (yorumlarda belirtilmiştir).

begin;

-- =============== 0) RAPORLAMA YARDIMCISI + SAYAÇLAR ========================
-- Sayaçlar transaction-local GUC'lerde tutulur (`set_config(..., true)`):
-- `rollback` ile birlikte kaybolur, oturumda iz bırakmaz.
select set_config('isg08.pass', '0', true),
       set_config('isg08.fail', '0', true);

-- PASS/FAIL satırlarını tek yerden yazan geçici yardımcı. SECURITY INVOKER'dır
-- (yetki sınırını genişletmez); `authenticated` çağırabilsin diye EXECUTE
-- açıkça verilir, `public`/`anon` kapalıdır. Dosya sonunda DROP edilir.
create or replace function public.isg_08_kontrol(
  p_kod text, p_ad text, p_beklenen boolean, p_gercek boolean)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $k$
begin
  if p_gercek is not distinct from p_beklenen then
    perform set_config('isg08.pass',
      (coalesce(current_setting('isg08.pass', true), '0')::int + 1)::text, true);
    raise notice 'PASS % · %', p_kod, p_ad;
  else
    perform set_config('isg08.fail',
      (coalesce(current_setting('isg08.fail', true), '0')::int + 1)::text, true);
    raise notice 'FAIL % · % (beklenen=%, gelen=%)', p_kod, p_ad, p_beklenen, p_gercek;
  end if;
end
$k$;

revoke all on function public.isg_08_kontrol(text, text, boolean, boolean) from public, anon;
grant execute on function public.isg_08_kontrol(text, text, boolean, boolean) to authenticated;

-- =============== 0.2) ÖN KOŞUL: NESNE VARLIĞI (fail-closed) ================
-- Eksik tablo/yardımcı varsa testler anlamsız FAIL üretir; bu yüzden durulur.
do $kapi$
declare
  v_eksik text;
begin
  select string_agg(i.t, ', ') into v_eksik
    from (values ('isg_osgb'), ('isg_isyeri'), ('isg_uyelik'), ('isg_uyelik_isyeri'),
                 ('isg_saglik'), ('isg_saglik_erisim_talep'), ('isg_denetim_iz')) i(t)
   where not exists (
     select 1
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = i.t
        and c.relrowsecurity and c.relforcerowsecurity);
  if v_eksik is not null then
    raise exception 'P0-B.5/08 ÖN KOŞUL BAŞARISIZ: RLS/FORCE RLS eksik tablo -> %', v_eksik
      using errcode = '42501', hint = 'Önce 01→02→03→04 sırası uygulanmalıdır.';
  end if;

  select string_agg(i.f, ', ') into v_eksik
    from (values ('isg_k03_yasak'), ('isg_kapsamda'), ('isg_erisim_var'),
                 ('isg_hekim_yazabilir'), ('isg_uzman_sinif_uygun'), ('isg_uzman_yazabilir'),
                 ('isg_saglik_erisim_onayli'), ('isg_saglik_okuyabilir'), ('isg_saglik_yazabilir'),
                 ('isg_saglik_silebilir'), ('isg_saglik_karar_verebilir'), ('isg_sistem_yoneticisi'),
                 ('isg_osgb_yoneticisi'), ('isg_isyeri_yoneticisi'), ('isg_denetim_gorebilir'),
                 ('isg_denetim_yazabilir'), ('isg_osgb_sistem_yoneticisi'),
                 ('isg_isyeri_sistem_yoneticisi')) i(f)
   where not exists (
     select 1
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = i.f);
  if v_eksik is not null then
    raise exception 'P0-B.5/08 ÖN KOŞUL BAŞARISIZ: eksik yardımcı fonksiyon -> %', v_eksik
      using errcode = '42501', hint = 'Önce 04_rls_politikalari.sql uygulanmalıdır.';
  end if;
end
$kapi$;

-- =============== 0.3) ÖN KOŞUL: 07 UYGULANMIŞ OLMALI (fail-closed) =========
-- `04` hâlindeki `isg_denetim_yazabilir`, `isyeri_id is null` dalını `p_user is
-- not null` koşuluyla HER aktif üyeye açıyordu. 07 bu gövdeyi
-- `isg_denetim_gorebilir` ile eşitledi (yazma kapsamı = okuma kapsamı; işyeri
-- bağlantısız iz yalnız sistemYoneticisi). Yoklama, var olmayan bir kullanıcı
-- uuid'si ile o dalı sorar: 07 uygulanmamışsa TRUE döner ve §8 beklentileri
-- yanlış olur, bu yüzden burada durulur.
do $kapi07$
begin
  if public.isg_denetim_yazabilir(gen_random_uuid(), null) then
    raise exception 'P0-B.5/08 ÖN KOŞUL BAŞARISIZ: 07_denetim_iz_yazma_kapsami.sql uygulanmamış görünüyor'
      using errcode = '42501',
            hint = 'isg_denetim_yazabilir(işyeri_id is null) hâlâ herkese TRUE; önce 07 uygulanmalıdır.';
  end if;
end
$kapi07$;

-- =============== 0.4) FIXTURE OKUMA YARDIMCILARI ===========================
-- Fixture kimlikleri transaction-local GUC'lerde `isg08.<ad>` olarak tutulur.
-- GUC'ler `authenticated` rolüne geçildikten sonra da okunabildiği için geçici
-- tablo + GRANT ihtiyacı doğmaz (geçici tablo FORCE RLS'li senaryolarda okuma
-- takılmasına da yol açabilirdi).
create or replace function public.isg_08_fx(p_ad text)
returns uuid
language sql
stable
security invoker
set search_path = pg_catalog, pg_temp
as $k$
  select current_setting('isg08.' || p_ad)::uuid;
$k$;
revoke all on function public.isg_08_fx(text) from public, anon;
grant execute on function public.isg_08_fx(text) to authenticated;

-- Test kullanıcısı: auth.users satırı varsa onu döndürür, yoksa asgari
-- sütunlarla oluşturur. Yalnız sahip (postgres) çağırır; istemci rollerine
-- EXECUTE verilmez (auth şemasına yazma yetkisi istemciye açılmaz).
create or replace function public.isg_08_kullanici(p_email text)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $k$
declare
  v_id uuid;
begin
  select u.id into v_id from auth.users u where u.email = p_email limit 1;
  if v_id is not null then
    return v_id;
  end if;
  begin
    insert into auth.users (id, aud, role, email, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values (gen_random_uuid(), 'authenticated', 'authenticated', p_email, now(),
            '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now())
    returning id into v_id;
  exception when others then
    select u.id into v_id from auth.users u where u.email = p_email limit 1;
    if v_id is null then
      raise exception 'P0-B.5/08 FIXTURE BAŞARISIZ: auth.users satırı yok ve oluşturulamadı (%) -> %',
        p_email, sqlerrm
        using errcode = '42501';
    end if;
  end;
  return v_id;
end
$k$;
revoke all on function public.isg_08_kullanici(text) from public, anon, authenticated;

-- =============== 1) FIXTURE (sahip oturumu; rollback ile tümü silinir) =====
-- Notlar:
--   · Fixture'lar JWT'siz (auth.uid() null) yazılır: 02/03 trigger'ları bu
--     oturumda muaftır (bkz. ilgili fonksiyon yorumları). Bu sayede "hatalı"
--     erişim izni satırları da (çapraz OSGB, pasif üyelik) kurulabilir; RLS'in
--     bunları yine de reddettiği ayrıca ölçülür (K-4).
--   · E-postalar `@example.test` alan adındadır; gerçek adres değildir.
--   · Adlar benzersizdir: isg_isyeri unique(osgb_id, ad), isg_uyelik
--     unique(user_id, osgb_id), isg_uyelik_isyeri unique(user_id, isyeri_id).
do $fx$
declare
  v_osgb_a uuid; v_osgb_b uuid;
  v_a_az uuid; v_a_teh uuid; v_a_ct uuid; v_b_az uuid;
  v_sa uuid; v_md uuid; v_yon uuid; v_gor uuid; v_yet uuid;
  v_hek uuid; v_heks uuid; v_dsp uuid; v_uzc uuid; v_uza uuid; v_uzb uuid;
  v_pas uuid; v_gelecek uuid; v_gecmis uuid;
  v_b_sa uuid; v_b_yon uuid; v_b_hek uuid;
  v_t1 uuid; v_t2 uuid; v_t3 uuid;
  v_h1 uuid; v_h2 uuid; v_h3 uuid; v_h4 uuid;
  v_d1 bigint; v_d2 bigint; v_d3 bigint;
begin
  -- Önceki bloktan claim kalmasın: fixture'lar JWT'siz yazılmalı.
  perform set_config('request.jwt.claims', '', true);

  -- 1.1 OSGB kiracıları (K-4 izolasyon sınırı)
  insert into public.isg_osgb (ad) values ('08 Test OSGB A') returning id into v_osgb_a;
  insert into public.isg_osgb (ad) values ('08 Test OSGB B') returning id into v_osgb_b;

  -- 1.2 İşyerleri: A'da üç tehlike sınıfı (K-01=C matrisi), B'de bir işyeri
  insert into public.isg_isyeri (osgb_id, ad, tehlike_sinifi)
    values (v_osgb_a, '08/A Az Tehlikeli', 'az') returning id into v_a_az;
  insert into public.isg_isyeri (osgb_id, ad, tehlike_sinifi)
    values (v_osgb_a, '08/A Tehlikeli', 'tehlikeli') returning id into v_a_teh;
  insert into public.isg_isyeri (osgb_id, ad, tehlike_sinifi)
    values (v_osgb_a, '08/A Cok Tehlikeli', 'cok_tehlikeli') returning id into v_a_ct;
  insert into public.isg_isyeri (osgb_id, ad, tehlike_sinifi)
    values (v_osgb_b, '08/B Az', 'az') returning id into v_b_az;

  -- 1.3 Kullanıcılar (auth.users)
  v_sa      := public.isg_08_kullanici('isg08.sa@example.test');
  v_md      := public.isg_08_kullanici('isg08.md@example.test');
  v_yon     := public.isg_08_kullanici('isg08.yon@example.test');
  v_gor     := public.isg_08_kullanici('isg08.gor@example.test');
  v_yet     := public.isg_08_kullanici('isg08.yet@example.test');
  v_hek     := public.isg_08_kullanici('isg08.hek@example.test');
  v_heks    := public.isg_08_kullanici('isg08.heks@example.test');
  v_dsp     := public.isg_08_kullanici('isg08.dsp@example.test');
  v_uzc     := public.isg_08_kullanici('isg08.uzc@example.test');
  v_uza     := public.isg_08_kullanici('isg08.uza@example.test');
  v_uzb     := public.isg_08_kullanici('isg08.uzb@example.test');
  v_pas     := public.isg_08_kullanici('isg08.pas@example.test');
  v_gelecek := public.isg_08_kullanici('isg08.gelecek@example.test');
  v_gecmis  := public.isg_08_kullanici('isg08.gecmis@example.test');
  v_b_sa    := public.isg_08_kullanici('isg08.bsa@example.test');
  v_b_yon   := public.isg_08_kullanici('isg08.byon@example.test');
  v_b_hek   := public.isg_08_kullanici('isg08.bhek@example.test');

  -- 1.4 Üyelikler (isg_uyelik). OSGB A: her rol + her nitelik + pasif üyelik.
  --     u_pas = AKTİF OLMAYAN sistemYoneticisi: hiçbir yardımcıda eşleşmez.
  insert into public.isg_uyelik (user_id, osgb_id, rol, nitelik, uzman_sinifi, belge_bitis, aktif)
  values
    (v_sa,      v_osgb_a, 'sistemYoneticisi', null,           null, null, true),
    (v_md,      v_osgb_a, 'osgbMuduru',       null,           null, null, true),
    (v_yon,     v_osgb_a, 'yonetici',         null,           null, null, true),
    (v_gor,     v_osgb_a, 'goruntuleyici',    null,           null, null, true),
    (v_yet,     v_osgb_a, 'yetkili',          null,           null, null, true),
    (v_hek,     v_osgb_a, 'yetkili',          'isyeriHekimi', null, null, true),
    (v_heks,    v_osgb_a, 'yetkili',          'isyeriHekimi', null, current_date - 30, true),
    (v_dsp,     v_osgb_a, 'yetkili',          'dsp',          null, null, true),
    (v_uzc,     v_osgb_a, 'yetkili',          'isgUzmani',    'C',  null, true),
    (v_uza,     v_osgb_a, 'yetkili',          'isgUzmani',    'A',  null, true),
    (v_uzb,     v_osgb_a, 'yetkili',          'isgUzmani',    'B',  null, true),
    (v_gelecek, v_osgb_a, 'yetkili',          null,           null, null, true),
    (v_gecmis,  v_osgb_a, 'yetkili',          null,           null, null, true),
    (v_pas,     v_osgb_a, 'sistemYoneticisi', null,           null, null, false),
    -- OSGB B (çapraz kiracı kontrolleri)
    (v_b_sa,    v_osgb_b, 'sistemYoneticisi', null,           null, null, true),
    (v_b_yon,   v_osgb_b, 'yonetici',         null,           null, null, true),
    (v_b_hek,   v_osgb_b, 'yetkili',          'isyeriHekimi', null, null, true);

  -- 1.5 İşyeri erişimi + görevlendirme (ayrı sütunlar; K-4).
  insert into public.isg_uyelik_isyeri
    (user_id, isyeri_id, erisim_izni, aktif_gorevlendirme, baslangic_tarihi, bitis_tarihi)
  values
    -- Kapsam içi, tam erişim
    (v_yon,  v_a_az,  true, true,  null, null),
    (v_gor,  v_a_az,  true, true,  null, null),
    (v_yet,  v_a_az,  true, true,  null, null),
    (v_hek,  v_a_az,  true, true,  null, null),
    (v_heks, v_a_az,  true, true,  null, null),
    (v_dsp,  v_a_az,  true, true,  null, null),
    -- Uzman sınıfı matrisi (K-01=C): A/B/C sınıfları üç tehlike sınıfında
    (v_uzc,  v_a_az,  true, true,  null, null),
    (v_uzc,  v_a_teh, true, true,  null, null),
    (v_uzc,  v_a_ct,  true, true,  null, null),
    (v_uza,  v_a_az,  true, true,  null, null),
    (v_uza,  v_a_teh, true, true,  null, null),
    (v_uza,  v_a_ct,  true, true,  null, null),
    (v_uzb,  v_a_az,  true, true,  null, null),
    (v_uzb,  v_a_teh, true, true,  null, null),
    (v_uzb,  v_a_ct,  true, true,  null, null),
    -- İzin var, görevlendirme yok (kapsamda=true / erisim_var=false ayrımı)
    (v_yon,  v_a_teh, true, false, null, null),
    (v_hek,  v_a_teh, true, false, null, null),
    -- Tarih aralığı dışı: biri henüz başlamamış, ikisi süresi dolmuş
    (v_gelecek, v_a_az, true, true, current_date + 1,  null),
    (v_gecmis,  v_a_az, true, true, current_date - 30, current_date - 1),
    (v_yon,     v_a_ct, true, true, current_date - 30, current_date - 1),
    -- "Hatalı" izin satırları: çapraz OSGB ve pasif üyelik. RLS bunları yine
    -- reddetmelidir; satırın varlığı tek başına erişim doğurmaz (K-4).
    (v_b_hek, v_a_az, true, true, null, null),
    (v_pas,   v_a_az, true, true, null, null),
    (v_uzb,   v_b_az, true, true, null, null),
    -- OSGB B içi meşru erişim (izolasyonun "hiç erişim yok" olmadığının kanıtı)
    (v_b_yon, v_b_az, true, true, null, null);

  -- 1.6 Sağlık erişim talepleri (YE-104): bekleyen / onaylı / reddedilmiş.
  --     Onaylı talep = D-S-P niteliğindeki kullanıcıya okuma hakkı veren kayıt;
  --     bekleyen ve reddedilen talep okuma doğurmaz.
  insert into public.isg_saglik_erisim_talep
    (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce)
  values (v_a_az, v_yet, 'yetkili', '08 fixture: bekleyen talep')
  returning id into v_t1;

  insert into public.isg_saglik_erisim_talep
    (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce,
     durum, karar_veren_user_id, karar_tarihi, karar_notu)
  values (v_a_az, v_dsp, 'yetkili', '08 fixture: onayli talep',
          'onaylandi', v_hek, now(), '08 fixture onay')
  returning id into v_t2;

  insert into public.isg_saglik_erisim_talep
    (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce,
     durum, karar_veren_user_id, karar_tarihi, karar_notu)
  values (v_a_az, v_gor, 'goruntuleyici', '08 fixture: reddedilen talep',
          'reddedildi', v_hek, now(), '08 fixture ret')
  returning id into v_t3;

  -- 1.6b Sağlık kayıtları. `olusturan_user_id` NOT NULL'dır ve varsayılanı
  --      auth.uid()'dir; sahip oturumunda auth.uid() NULL olduğu için burada
  --      AÇIKÇA verilir. h1/h2 aynı işyerinde (a_az), farklı oluşturana aittir:
  --      böylece "kaydı görmek" ile "kaydı yazmak" ayrı ölçülebilir.
  --      h3 = erişim izni olup görevlendirmesi olmayan işyeri (K-4),
  --      h4 = B kiracısı (çapraz OSGB izolasyonu).
  insert into public.isg_saglik
    (isyeri_id, personel_id, personel_etiket, muayene_tarihi, icerik, olusturan_user_id)
  values (v_a_az, 'P-08-001', '08 fixture hekim kaydi', current_date - 10,
          '{"not":"08 fixture"}'::jsonb, v_hek) returning id into v_h1;

  insert into public.isg_saglik
    (isyeri_id, personel_id, personel_etiket, muayene_tarihi, icerik, olusturan_user_id)
  values (v_a_az, 'P-08-002', '08 fixture yetkili kaydi', current_date - 12,
          '{"not":"08 fixture"}'::jsonb, v_yet) returning id into v_h2;

  insert into public.isg_saglik
    (isyeri_id, personel_id, personel_etiket, muayene_tarihi, icerik, olusturan_user_id)
  values (v_a_teh, 'P-08-003', '08 fixture gorevlendirmesiz isyeri', current_date - 14,
          '{"not":"08 fixture"}'::jsonb, v_hek) returning id into v_h3;

  insert into public.isg_saglik
    (isyeri_id, personel_id, personel_etiket, muayene_tarihi, icerik, olusturan_user_id)
  values (v_b_az, 'P-08-004', '08 fixture B kiracisi', current_date - 16,
          '{"not":"08 fixture"}'::jsonb, v_b_hek) returning id into v_h4;

  -- 1.6c Denetim izi satırları (07 kapsam testleri): a_az / b_az / işyeri
  --      bağlantısız (isyeri_id null). `islem` deseni 03'teki CHECK'e uyar.
  insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
  values (v_yon, 'isg08.test.isyeri', v_a_az, '08 fixture A isyeri izi')
  returning id into v_d1;

  insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
  values (v_b_yon, 'isg08.test.isyeri', v_b_az, '08 fixture B isyeri izi')
  returning id into v_d2;

  insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
  values (v_sa, 'isg08.test.hesap', null, '08 fixture hesap duzeyi iz')
  returning id into v_d3;

  -- 1.7 Kimlikler transaction-local GUC'lere yazılır (bkz. 0.4).
  perform set_config(k, v, true)
    from (values
      ('isg08.osgb_a',   v_osgb_a::text),
      ('isg08.osgb_b',   v_osgb_b::text),
      ('isg08.a_az',     v_a_az::text),
      ('isg08.a_teh',    v_a_teh::text),
      ('isg08.a_ct',     v_a_ct::text),
      ('isg08.b_az',     v_b_az::text),
      ('isg08.u_sa',     v_sa::text),
      ('isg08.u_md',     v_md::text),
      ('isg08.u_yon',    v_yon::text),
      ('isg08.u_gor',    v_gor::text),
      ('isg08.u_yet',    v_yet::text),
      ('isg08.u_hek',    v_hek::text),
      ('isg08.u_heks',   v_heks::text),
      ('isg08.u_dsp',    v_dsp::text),
      ('isg08.u_uzc',    v_uzc::text),
      ('isg08.u_uza',    v_uza::text),
      ('isg08.u_uzb',    v_uzb::text),
      ('isg08.u_pas',    v_pas::text),
      ('isg08.u_gelecek', v_gelecek::text),
      ('isg08.u_gecmis', v_gecmis::text),
      ('isg08.u_b_sa',   v_b_sa::text),
      ('isg08.u_b_yon',  v_b_yon::text),
      ('isg08.u_b_hek',  v_b_hek::text),
      ('isg08.t_bekliyor', v_t1::text),
      ('isg08.t_onay',   v_t2::text),
      ('isg08.t_red',    v_t3::text),
      ('isg08.h1',       v_h1::text),
      ('isg08.h2',       v_h2::text),
      ('isg08.h3',       v_h3::text),
      ('isg08.h4',       v_h4::text),
      ('isg08.d1',       v_d1::text),
      ('isg08.d2',       v_d2::text),
      ('isg08.d3',       v_d3::text)
    ) t(k, v);

  raise notice '08 §1 fixture kuruldu: 2 OSGB, 4 isyeri, 17 kullanici, 17 uyelik, 24 isyeri erisimi, 3 talep, 4 saglik, 3 denetim izi';
end
$fx$;

-- =============== 2) KARAR YARDIMCILARI (sahip oturumu) ====================
-- Bu bölüm RLS'i değil, RLS'in dayandığı SECURITY DEFINER karar
-- yardımcılarının mantığını ölçer. §3'ten itibaren aynı kararlar istemci
-- rolüyle (`authenticated` + JWT) canlı sorguda doğrulanır.
-- K-4 ayrımı: `isg_kapsamda` = üyelik + erişim_izni; `isg_erisim_var` = bu
-- ikisine EK olarak aktif görevlendirme + tarih aralığı.
do $s2$
declare
  v_yon uuid := public.isg_08_fx('u_yon');
  v_hek uuid := public.isg_08_fx('u_hek');
  v_gor uuid := public.isg_08_fx('u_gor');
  v_pas uuid := public.isg_08_fx('u_pas');
  v_gelecek uuid := public.isg_08_fx('u_gelecek');
  v_gecmis uuid := public.isg_08_fx('u_gecmis');
  v_uzb uuid := public.isg_08_fx('u_uzb');
  v_b_hek uuid := public.isg_08_fx('u_b_hek');
  v_sa uuid := public.isg_08_fx('u_sa');
  v_md uuid := public.isg_08_fx('u_md');
  v_b_sa uuid := public.isg_08_fx('u_b_sa');
  v_yok uuid := gen_random_uuid();
  v_a_az uuid := public.isg_08_fx('a_az');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_a_ct uuid := public.isg_08_fx('a_ct');
  v_b_az uuid := public.isg_08_fx('b_az');
  v_osgb_b uuid := public.isg_08_fx('osgb_b');
begin
  -- 2.1–2.16 K-4: kapsam (izin) ile erişim (görevlendirme + tarih) ayrımı
  perform public.isg_08_kontrol('2.1', 'isg_kapsamda(yonetici, a_az) = TRUE',
    true, public.isg_kapsamda(v_yon, v_a_az));
  perform public.isg_08_kontrol('2.2', 'isg_erisim_var(yonetici, a_az) = TRUE',
    true, public.isg_erisim_var(v_yon, v_a_az));
  perform public.isg_08_kontrol('2.3', 'isg_kapsamda(yonetici, a_teh) = TRUE (izin var)',
    true, public.isg_kapsamda(v_yon, v_a_teh));
  perform public.isg_08_kontrol('2.4', 'isg_erisim_var(yonetici, a_teh) = FALSE (gorevlendirme yok)',
    false, public.isg_erisim_var(v_yon, v_a_teh));
  perform public.isg_08_kontrol('2.5', 'isg_kapsamda(yonetici, a_ct) = TRUE (tarih kapsami disi ama izin var)',
    true, public.isg_kapsamda(v_yon, v_a_ct));
  perform public.isg_08_kontrol('2.6', 'isg_erisim_var(yonetici, a_ct) = FALSE (bitis tarihi gecmis)',
    false, public.isg_erisim_var(v_yon, v_a_ct));
  perform public.isg_08_kontrol('2.7', 'isg_kapsamda(gelecek, a_az) = TRUE',
    true, public.isg_kapsamda(v_gelecek, v_a_az));
  perform public.isg_08_kontrol('2.8', 'isg_erisim_var(gelecek, a_az) = FALSE (baslangic gelecekte)',
    false, public.isg_erisim_var(v_gelecek, v_a_az));
  perform public.isg_08_kontrol('2.9', 'isg_kapsamda(gecmis, a_az) = TRUE',
    true, public.isg_kapsamda(v_gecmis, v_a_az));
  perform public.isg_08_kontrol('2.10', 'isg_erisim_var(gecmis, a_az) = FALSE (bitis gecmis)',
    false, public.isg_erisim_var(v_gecmis, v_a_az));
  perform public.isg_08_kontrol('2.11', 'isg_kapsamda(pasif uyelik, a_az) = FALSE',
    false, public.isg_kapsamda(v_pas, v_a_az));
  perform public.isg_08_kontrol('2.12', 'isg_erisim_var(pasif uyelik, a_az) = FALSE',
    false, public.isg_erisim_var(v_pas, v_a_az));
  perform public.isg_08_kontrol('2.13', 'isg_erisim_var(B hekimi, a_az) = FALSE (capraz OSGB)',
    false, public.isg_erisim_var(v_b_hek, v_a_az));
  perform public.isg_08_kontrol('2.14', 'isg_kapsamda(B hekimi, a_az) = FALSE (capraz OSGB)',
    false, public.isg_kapsamda(v_b_hek, v_a_az));
  perform public.isg_08_kontrol('2.15', 'isg_erisim_var(uzman B, b_az) = FALSE (satir var, uyelik A OSGB)',
    false, public.isg_erisim_var(v_uzb, v_b_az));
  perform public.isg_08_kontrol('2.16', 'isg_erisim_var(uzman B, a_az) = TRUE (kendi OSGB meşru erişim)',
    true, public.isg_erisim_var(v_uzb, v_a_az));
end
$s2$;

-- 2.17–2.43: hekim görevlendirmesi, K-03, yönetim yardımcıları ve 07 denetim
-- kapsamı (yazma kapsamı = okuma kapsamı).
do $s2b$
declare
  v_sa uuid := public.isg_08_fx('u_sa');
  v_md uuid := public.isg_08_fx('u_md');
  v_yon uuid := public.isg_08_fx('u_yon');
  v_yet uuid := public.isg_08_fx('u_yet');
  v_gor uuid := public.isg_08_fx('u_gor');
  v_hek uuid := public.isg_08_fx('u_hek');
  v_uzk uuid := public.isg_08_fx('u_uza');
  v_pas uuid := public.isg_08_fx('u_pas');
  v_b_sa uuid := public.isg_08_fx('u_b_sa');
  v_b_yon uuid := public.isg_08_fx('u_b_yon');
  v_yok uuid := gen_random_uuid();
  v_a_az uuid := public.isg_08_fx('a_az');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_b_az uuid := public.isg_08_fx('b_az');
  v_osgb_b uuid := public.isg_08_fx('osgb_b');
begin
  perform public.isg_08_kontrol('2.17', 'isg_kapsamda(hekim, a_teh) = TRUE (izin var)',
    true, public.isg_kapsamda(v_hek, v_a_teh));
  perform public.isg_08_kontrol('2.18', 'isg_erisim_var(hekim, a_teh) = FALSE (gorevlendirme yok)',
    false, public.isg_erisim_var(v_hek, v_a_teh));
  perform public.isg_08_kontrol('2.19', 'isg_kapsamda(goruntuleyici, a_az) = TRUE',
    true, public.isg_kapsamda(v_gor, v_a_az));
  perform public.isg_08_kontrol('2.20', 'isg_erisim_var(goruntuleyici, a_az) = TRUE',
    true, public.isg_erisim_var(v_gor, v_a_az));
  perform public.isg_08_kontrol('2.21', 'isg_kapsamda(bilinmeyen kullanici, a_az) = FALSE',
    false, public.isg_kapsamda(v_yok, v_a_az));
  perform public.isg_08_kontrol('2.22', 'isg_erisim_var(bilinmeyen kullanici, a_az) = FALSE',
    false, public.isg_erisim_var(v_yok, v_a_az));
  perform public.isg_08_kontrol('2.23', 'K-03: isg_k03_yasak(sistemYoneticisi) = TRUE',
    true, public.isg_k03_yasak(v_sa));
  perform public.isg_08_kontrol('2.24', 'K-03: isg_k03_yasak(osgbMuduru) = TRUE',
    true, public.isg_k03_yasak(v_md));
  perform public.isg_08_kontrol('2.25', 'K-03: isg_k03_yasak(yonetici) = FALSE',
    false, public.isg_k03_yasak(v_yon));
  perform public.isg_08_kontrol('2.26', 'K-03: isg_k03_yasak(pasif sistemYoneticisi) = FALSE',
    false, public.isg_k03_yasak(v_pas));
  perform public.isg_08_kontrol('2.27', 'isg_sistem_yoneticisi(pasif) = FALSE',
    false, public.isg_sistem_yoneticisi(v_pas));
  perform public.isg_08_kontrol('2.28', 'isg_sistem_yoneticisi(aktif) = TRUE',
    true, public.isg_sistem_yoneticisi(v_sa));
  perform public.isg_08_kontrol('2.29', 'isg_osgb_yoneticisi(osgbMuduru, B) = FALSE (baska OSGB)',
    false, public.isg_osgb_yoneticisi(v_md, v_osgb_b));
  perform public.isg_08_kontrol('2.30', 'isg_osgb_yoneticisi(sistemYoneticisi, B) = TRUE (OSGB bagimsiz)',
    true, public.isg_osgb_yoneticisi(v_sa, v_osgb_b));
  perform public.isg_08_kontrol('2.31', 'isg_osgb_sistem_yoneticisi(sa, osgb_b) = FALSE (OSGB bagli)',
    false, public.isg_osgb_sistem_yoneticisi(v_sa, v_osgb_b));
  perform public.isg_08_kontrol('2.32', 'isg_isyeri_sistem_yoneticisi(B sa, a_az) = FALSE (capraz OSGB)',
    false, public.isg_isyeri_sistem_yoneticisi(v_b_sa, v_a_az));
  perform public.isg_08_kontrol('2.33', 'isg_isyeri_yoneticisi(osgbMuduru, a_az) = TRUE',
    true, public.isg_isyeri_yoneticisi(v_md, v_a_az));
  perform public.isg_08_kontrol('2.34', 'isg_isyeri_yoneticisi(yonetici, a_az) = FALSE (osgbMuduru degil)',
    false, public.isg_isyeri_yoneticisi(v_yon, v_a_az));
  perform public.isg_08_kontrol('2.35', '07: isg_denetim_gorebilir(sa, NULL) = TRUE',
    true, public.isg_denetim_gorebilir(v_sa, null));
  perform public.isg_08_kontrol('2.36', '07: isg_denetim_gorebilir(osgbMuduru, NULL) = FALSE',
    false, public.isg_denetim_gorebilir(v_md, null));
  perform public.isg_08_kontrol('2.37', '07: isg_denetim_gorebilir(yonetici, a_az) = TRUE',
    true, public.isg_denetim_gorebilir(v_yon, v_a_az));
  perform public.isg_08_kontrol('2.38', '07: isg_denetim_gorebilir(yonetici, b_az) = FALSE (capraz OSGB)',
    false, public.isg_denetim_gorebilir(v_yon, v_b_az));
  perform public.isg_08_kontrol('2.39', '07: isg_denetim_yazabilir(yonetici, b_az) = FALSE',
    false, public.isg_denetim_yazabilir(v_yon, v_b_az));
  perform public.isg_08_kontrol('2.40', '07: isg_denetim_yazabilir(yetkili, a_az) = FALSE (rol allowlist)',
    false, public.isg_denetim_yazabilir(v_yet, v_a_az));
  perform public.isg_08_kontrol('2.41', '07: isg_denetim_yazabilir(isgUzmani, a_az) = FALSE',
    false, public.isg_denetim_yazabilir(v_uzk, v_a_az));
  perform public.isg_08_kontrol('2.42', '07: isg_denetim_yazabilir(pasif uyelik, a_az) = FALSE',
    false, public.isg_denetim_yazabilir(v_pas, v_a_az));
  perform public.isg_08_kontrol('2.43', '07: isg_denetim_gorebilir(B yoneticisi, a_az) = FALSE',
    false, public.isg_denetim_gorebilir(v_b_yon, v_a_az));
end
$s2b$;

-- ============ 3) CANLI RLS: KİMLİK TAKLİDİ İLE OKUMA TESTLERİ ==============
-- `authenticated` rolüne geçilir ve `request.jwt.claims` her senaryoda
-- değiştirilir. Bu, PostgREST'in ürettiği oturumun aynısıdır: RLS
-- politikaları `auth.uid()` üzerinden gerçek istemci gibi çalışır.
-- Sayımlar yalnızca 08 fixture kimlikleriyle sınırlanır; pilot projede başka
-- satır olsa bile sonuç değişmez.
do $s3$
declare
  v_osgb_a uuid := public.isg_08_fx('osgb_a');
  v_osgb_b uuid := public.isg_08_fx('osgb_b');
  v_a_az uuid := public.isg_08_fx('a_az');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_a_ct uuid := public.isg_08_fx('a_ct');
  v_b_az uuid := public.isg_08_fx('b_az');
  v_g int;
  r record;
begin
  execute 'set local role authenticated';

  -- 3.1–3.6 isg_osgb görünürlüğü (isg_osgb_select)
  for r in select * from (values
      ('3.1', 'isg_osgb: sistemYoneticisi tum OSGB',        'u_sa',    2),
      ('3.2', 'isg_osgb: osgbMuduru yalniz kendi OSGB',     'u_md',    1),
      ('3.3', 'isg_osgb: yonetici yalniz kendi OSGB',       'u_yon',   1),
      ('3.4', 'isg_osgb: pasif uyelik hic OSGB gormez',     'u_pas',   0),
      ('3.5', 'isg_osgb: B yoneticisi yalniz B OSGB',       'u_b_yon', 1),
      ('3.6', 'isg_osgb: B sistemYoneticisi tum OSGB',      'u_b_sa',  2)
    ) t(kod, ad, fxad, beklenen) loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', public.isg_08_fx(r.fxad)::text,
                        'role', 'authenticated')::text, true);
    select count(*) into v_g from public.isg_osgb
     where id in (v_osgb_a, v_osgb_b);
    perform public.isg_08_kontrol(r.kod,
      r.ad || ' [beklenen=' || r.beklenen || ', gelen=' || v_g || ']',
      r.beklenen = v_g, true);
  end loop;

  -- 3.7–3.19 isg_isyeri görünürlüğü (isg_isyeri_select = kapsamda OR
  -- osgb yoneticisi OR sistem yoneticisi). Dikkat: isg_isyeri_select
  -- `isg_kapsamda` kullanır, `isg_erisim_var` DEĞİL; bu yüzden görevlendirmesi
  -- olmayan ama erişim izni olan işyeri listede görünür.
  for r in select * from (values
      ('3.7',  'isg_isyeri: yonetici (izin var, gorev yok) 3 isyeri', 'u_yon',     3),
      ('3.8',  'isg_isyeri: goruntuleyici 1 isyeri',                  'u_gor',     1),
      ('3.9',  'isg_isyeri: yetkili 1 isyeri',                        'u_yet',     1),
      ('3.10', 'isg_isyeri: isg hekimi 2 isyeri',                     'u_hek',     2),
      ('3.11', 'isg_isyeri: hekim sefi 1 isyeri',                     'u_heks',    1),
      ('3.12', 'isg_isyeri: dis hekim 1 isyeri',                      'u_dsp',     1),
      ('3.13', 'isg_isyeri: C sinifi uzman 3 isyeri',                 'u_uzc',     3),
      ('3.14', 'isg_isyeri: A sinifi uzman 3 isyeri',                 'u_uza',     3),
      ('3.15', 'isg_isyeri: B sinifi uzman 3 isyeri (B satiri dahil degil)', 'u_uzb', 3),
      ('3.16', 'isg_isyeri: gelecekte baslayan gorevlendirme 1',      'u_gelecek', 1),
      ('3.17', 'isg_isyeri: gecmis gorevlendirme 1 (izin var)',       'u_gecmis',  1),
      ('3.18', 'isg_isyeri: pasif uyelik 0 isyeri',                   'u_pas',     0),
      ('3.19', 'isg_isyeri: capraz OSGB erisim satiri 0 isyeri',      'u_b_hek',   0)
    ) t(kod, ad, fxad, beklenen) loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', public.isg_08_fx(r.fxad)::text,
                        'role', 'authenticated')::text, true);
    select count(*) into v_g from public.isg_isyeri
     where id in (v_a_az, v_a_teh, v_a_ct, v_b_az);
    perform public.isg_08_kontrol(r.kod,
      r.ad || ' [beklenen=' || r.beklenen || ', gelen=' || v_g || ']',
      r.beklenen = v_g, true);
  end loop;

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s3$;

-- ============ 4) CANLI RLS: ÇEKİRDEK YAZMA SINIRLARI ======================
-- Yazma denemeleri `authenticated` rolüyle yapılır. Beklenen sonuç ya
-- "0 satır" (USING / politika satırı elemez) ya da SQLSTATE 42501'dir
-- (WITH CHECK reddi veya 02 kilit trigger'ı). §3 sayaçları bu bloktan ÖNCE
-- alındığı için burada eklenen/silinen satırlar onları etkilemez; eklenen her
-- satır aynı blokta temizlenir.
do $s4$
declare
  v_sa   uuid := public.isg_08_fx('u_sa');
  v_md   uuid := public.isg_08_fx('u_md');
  v_yon  uuid := public.isg_08_fx('u_yon');
  v_b_yon uuid := public.isg_08_fx('u_b_yon');
  v_osgb_a uuid := public.isg_08_fx('osgb_a');
  v_a_az uuid := public.isg_08_fx('a_az');
  v_iy   uuid;
  v_g    int;
  v_hata text;
begin
  execute 'set local role authenticated';

  -- 4.1–4.7 isg_isyeri yazma: INSERT/UPDATE = OSGB'nin aktif osgbMuduru ya da
  --        sistemYoneticisi; DELETE yalnız sistemYoneticisi (04 §1.10).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_isyeri (osgb_id, ad, tehlike_sinifi)
    values (v_osgb_a, '08/A yonetici denemesi', 'az');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('4.1',
    'isg_isyeri INSERT yonetici (osgbMuduru degil) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  insert into public.isg_isyeri (osgb_id, ad, tehlike_sinifi)
  values (v_osgb_a, '08/A mudur isyeri', 'tehlikeli')
  returning id into v_iy;
  perform public.isg_08_kontrol('4.2',
    'isg_isyeri INSERT osgbMuduru (kendi OSGB) -> satir olustu',
    true, v_iy is not null);

  update public.isg_isyeri set ad = '08/A mudur isyeri (guncel)' where id = v_iy;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.3',
    'isg_isyeri UPDATE osgbMuduru kendi isyeri -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  delete from public.isg_isyeri where id = v_iy;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.4',
    'isg_isyeri DELETE osgbMuduru (yalniz sistemYoneticisi) -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  delete from public.isg_isyeri where id = v_iy;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.5',
    'isg_isyeri DELETE sistemYoneticisi (temizlik) -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_yon::text, 'role', 'authenticated')::text, true);
  update public.isg_isyeri set ad = '08/A ele gecirme' where id = v_a_az;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.6',
    'isg_isyeri UPDATE B yoneticisi A isyeri (capraz OSGB) -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);
  delete from public.isg_isyeri where id = v_a_az;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.7',
    'isg_isyeri DELETE yonetici -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s4$;

-- 4.8–4.21 üyelik yazma: yalnız hedef OSGB'nin aktif sistemYoneticisi yazar ve
-- ASLA kendi satırına (04 §7.3/§7.4 + 02 kilit trigger'ları). osgbMuduru'nun
-- üyelik yazamaması P0-B.5 yükseltme korumasının canlı kanıtıdır.
do $s4b$
declare
  v_sa   uuid := public.isg_08_fx('u_sa');
  v_md   uuid := public.isg_08_fx('u_md');
  v_yon  uuid := public.isg_08_fx('u_yon');
  v_gor  uuid := public.isg_08_fx('u_gor');
  v_yet  uuid := public.isg_08_fx('u_yet');
  v_bhek uuid := public.isg_08_fx('u_b_hek');
  v_b_yon uuid := public.isg_08_fx('u_b_yon');
  v_osgb_a uuid := public.isg_08_fx('osgb_a');
  v_g    int;
  v_hata text;
begin
  execute 'set local role authenticated';

  -- 4.8–4.11 isg_uyelik INSERT
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_uyelik (user_id, osgb_id, rol)
    values (v_sa, v_osgb_a, 'sistemYoneticisi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('4.8',
    'isg_uyelik INSERT kendi satiri (sistemYoneticisi) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  insert into public.isg_uyelik (user_id, osgb_id, rol)
  values (v_bhek, v_osgb_a, 'goruntuleyici');
  perform public.isg_08_kontrol('4.9',
    'isg_uyelik INSERT sistemYoneticisi -> BASKA kullanici (ayni OSGB) -> satir olustu',
    true, (select count(*) from public.isg_uyelik
            where user_id = v_bhek and osgb_id = v_osgb_a) = 1);

  delete from public.isg_uyelik where user_id = v_bhek and osgb_id = v_osgb_a;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.10',
    'isg_uyelik DELETE sistemYoneticisi (temizlik) -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_uyelik (user_id, osgb_id, rol)
    values (v_yet, v_osgb_a, 'sistemYoneticisi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('4.11',
    'isg_uyelik INSERT osgbMuduru (yukseltme denemesi) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 4.12–4.16 isg_uyelik UPDATE / DELETE
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);
  update public.isg_uyelik set rol = 'sistemYoneticisi'
   where user_id = v_yon and osgb_id = v_osgb_a;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.12',
    'isg_uyelik UPDATE kendi satirini yukseltme (kullanici) -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  update public.isg_uyelik set rol = 'goruntuleyici'
   where user_id = v_yon and osgb_id = v_osgb_a;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.13',
    'isg_uyelik UPDATE osgbMuduru -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  update public.isg_uyelik set rol = 'osgbMuduru'
   where user_id = v_md and osgb_id = v_osgb_a;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.14',
    'isg_uyelik UPDATE sistemYoneticisi (ayni deger) -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  v_hata := 'yok';
  begin
    update public.isg_uyelik set user_id = v_gor
     where user_id = v_md and osgb_id = v_osgb_a;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('4.15',
    'isg_uyelik UPDATE user_id degistirme (sistemYoneticisi bile) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_yon::text, 'role', 'authenticated')::text, true);
  delete from public.isg_uyelik where user_id = v_gor and osgb_id = v_osgb_a;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.16',
    'isg_uyelik DELETE B yoneticisi A uyeligi (capraz OSGB) -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s4b$;

-- 4.17–4.21 isg_uyelik_isyeri yazma: tek "for all" politikası (04 §7.4) +
-- 02 `isg_uyelik_isyeri_kilit` trigger'ı. osgbMuduru yazamaz; sistemYoneticisi
-- kendi satırına yazamaz; hedef kullanıcının o OSGB'de aktif üyeliği şarttır.
do $s4c$
declare
  v_sa   uuid := public.isg_08_fx('u_sa');
  v_md   uuid := public.isg_08_fx('u_md');
  v_gor  uuid := public.isg_08_fx('u_gor');
  v_yet  uuid := public.isg_08_fx('u_yet');
  v_b_yon uuid := public.isg_08_fx('u_b_yon');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_a_ct uuid := public.isg_08_fx('a_ct');
  v_g    int;
  v_hata text;
begin
  execute 'set local role authenticated';

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_uyelik_isyeri (user_id, isyeri_id, erisim_izni)
    values (v_yet, v_a_teh, true);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('4.17',
    'isg_uyelik_isyeri INSERT osgbMuduru -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_uyelik_isyeri (user_id, isyeri_id, erisim_izni)
    values (v_sa, v_a_teh, true);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('4.18',
    'isg_uyelik_isyeri INSERT kendi satiri (sistemYoneticisi) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  insert into public.isg_uyelik_isyeri (user_id, isyeri_id, erisim_izni, aktif_gorevlendirme)
  values (v_gor, v_a_teh, false, false);
  perform public.isg_08_kontrol('4.19',
    'isg_uyelik_isyeri INSERT sistemYoneticisi -> baska kullanici -> satir olustu',
    true, (select count(*) from public.isg_uyelik_isyeri
            where user_id = v_gor and isyeri_id = v_a_teh) = 1);

  delete from public.isg_uyelik_isyeri where user_id = v_gor and isyeri_id = v_a_teh;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('4.20',
    'isg_uyelik_isyeri DELETE sistemYoneticisi (temizlik) -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_yon::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_uyelik_isyeri (user_id, isyeri_id, erisim_izni)
    values (v_gor, v_a_ct, true);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('4.21',
    'isg_uyelik_isyeri INSERT B yoneticisi A isyeri (capraz OSGB) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s4c$;

-- ============ 5) CANLI RLS: OSGB KİRACI KAYDI =============================
-- `isg_osgb_yazma` "for all" + `isg_sistem_yoneticisi` (04 §7.1): OSGB
-- kaydını yalnız AKTİF sistemYoneticisi üyeliği olan kullanıcı yazar. Bu
-- yardımcı OSGB'ye bağlı değildir (global), bu yüzden asıl daraltma 02'deki
-- yabancı anahtar + RLS select politikasıyla gelir.
do $s5$
declare
  v_sa   uuid := public.isg_08_fx('u_sa');
  v_md   uuid := public.isg_08_fx('u_md');
  v_yon  uuid := public.isg_08_fx('u_yon');
  v_b_yon uuid := public.isg_08_fx('u_b_yon');
  v_osgb_a uuid := public.isg_08_fx('osgb_a');
  v_osgb_c uuid;
  v_g    int;
  v_hata text;
begin
  execute 'set local role authenticated';

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_osgb (ad) values ('08/C mudur denemesi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('5.1',
    'isg_osgb INSERT osgbMuduru -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  update public.isg_osgb set ad = '08/A ele gecirme' where id = v_osgb_a;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('5.2',
    'isg_osgb UPDATE osgbMuduru -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_osgb (ad) values ('08/C yonetici denemesi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('5.3',
    'isg_osgb INSERT yonetici -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_yon::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_osgb (ad) values ('08/C B yoneticisi denemesi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('5.4',
    'isg_osgb INSERT B yoneticisi (sistemYoneticisi degil) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  insert into public.isg_osgb (ad) values ('08/C gecici OSGB')
  returning id into v_osgb_c;
  perform public.isg_08_kontrol('5.5',
    'isg_osgb INSERT sistemYoneticisi -> satir olustu',
    true, v_osgb_c is not null);

  update public.isg_osgb set ad = '08/C gecici OSGB (guncel)' where id = v_osgb_c;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('5.6',
    'isg_osgb UPDATE sistemYoneticisi -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  delete from public.isg_osgb where id = v_osgb_c;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('5.7',
    'isg_osgb DELETE sistemYoneticisi (temizlik) -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  -- 5.8–5.9 isg_osgb SELECT: md yalnız kendi OSGB'sini görür (çapraz kiracı
  --        izolasyonu tek satırlık kiracı sayımıyla kanıtlanır).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('5.8',
    'isg_osgb SELECT osgbMuduru yalniz kendi OSGB (1 satir)',
    true, (select count(*) from public.isg_osgb) = 1);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('5.9',
    'isg_osgb SELECT sistemYoneticisi tum OSGB (2 satir)',
    true, (select count(*) from public.isg_osgb) = 2);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s5$;

-- ============ 6) CANLI RLS: SAĞLIK KAYDI YAZMA (INSERT) ===================
-- `isg_saglik_insert` (04 §4): `isg_saglik_yazabilir(...)` VE
-- `olusturan_user_id = auth.uid()`. `isg_saglik_yazabilir` = k03 yasak değil VE
-- (hekim [K-02=A, geçerli belge] VEYA uzman [K-01=C, sınıf↔tehlike eşiği]); her
-- iki dal da `isg_erisim_var` (OSGB üyeliği + erişim_izni + aktif görevlendirme
-- + tarih aralığı) üzerinden karar verir.
-- NOT: 03'teki `isg_saglik_satir_kilit` BEFORE INSERT trigger'ı
-- `olusturan_user_id <> auth.uid()` durumunu RLS'ten ÖNCE 42501 ile keser;
-- 6.11 bu nedenle "iki katman AYNI sonucu veriyor" kanıtıdır.
do $s6$
declare
  v_sa   uuid := public.isg_08_fx('u_sa');
  v_md   uuid := public.isg_08_fx('u_md');
  v_yon  uuid := public.isg_08_fx('u_yon');
  v_gor  uuid := public.isg_08_fx('u_gor');
  v_yet  uuid := public.isg_08_fx('u_yet');
  v_hek  uuid := public.isg_08_fx('u_hek');
  v_heks uuid := public.isg_08_fx('u_heks');
  v_dsp  uuid := public.isg_08_fx('u_dsp');
  v_uza  uuid := public.isg_08_fx('u_uza');
  v_uzb  uuid := public.isg_08_fx('u_uzb');
  v_uzc  uuid := public.isg_08_fx('u_uzc');
  v_b_hek uuid := public.isg_08_fx('u_b_hek');
  v_a_az  uuid := public.isg_08_fx('a_az');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_a_ct  uuid := public.isg_08_fx('a_ct');
  v_yeni1 uuid;
  v_yeni2 uuid;
  v_yeni3 uuid;
  v_yeni4 uuid;
  v_hata  text;
begin
  execute 'set local role authenticated';

  -- 6.1–6.2 K-03=A: sistemYoneticisi ve osgbMuduru sağlık verisine YAZAMAZ.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-101', v_md);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.1',
    'isg_saglik INSERT osgbMuduru (K-03=A) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-102', v_sa);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.2',
    'isg_saglik INSERT sistemYoneticisi (K-03=A) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 6.3–6.6 Hekim/uzman olmayan kapsam içi kullanıcılar (K-02=A).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-103', v_yon);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.3',
    'isg_saglik INSERT niteliksiz yonetici -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_dsp::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-104', v_dsp);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.4',
    'isg_saglik INSERT dsp (onayli talep yazma hakki VERMEZ) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_gor::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-105', v_gor);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.5',
    'isg_saglik INSERT goruntuleyici -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_heks::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-106', v_heks);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.6',
    'isg_saglik INSERT belgesi suresi dolmus hekim -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s6$;

-- --- 6b) K-4 kapsam reddi, K-01=C sınıf matrisi, kimlik ve T.C. kuralı -----
do $s6b$
declare
  v_yet  uuid := public.isg_08_fx('u_yet');
  v_hek  uuid := public.isg_08_fx('u_hek');
  v_uza  uuid := public.isg_08_fx('u_uza');
  v_uzb  uuid := public.isg_08_fx('u_uzb');
  v_uzc  uuid := public.isg_08_fx('u_uzc');
  v_b_hek uuid := public.isg_08_fx('u_b_hek');
  v_a_az  uuid := public.isg_08_fx('a_az');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_a_ct  uuid := public.isg_08_fx('a_ct');
  v_yeni1 uuid;
  v_yeni2 uuid;
  v_yeni3 uuid;
  v_yeni4 uuid;
  v_hata  text;
  v_kimlik text;
begin
  execute 'set local role authenticated';

  -- 6.7–6.8 K-4: hekim niteliği olsa bile erişim/görevlendirme yoksa yazamaz.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_hek::text, 'role', 'authenticated')::text, true);

  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_teh, 'P-08-107', v_hek);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.7',
    'isg_saglik INSERT hekim, erisim izni var ama aktif gorevlendirme yok -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_ct, 'P-08-108', v_hek);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.8',
    'isg_saglik INSERT hekim, hic erisim satiri olmayan isyeri -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 6.9 Çapraz OSGB: B hekimi A işyerine yazamaz (izin satırı olsa bile).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_hek::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-109', v_b_hek);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.9',
    'isg_saglik INSERT B hekimi -> A isyeri -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 6.10–6.11 K-01=C: C sınıfı yalnız 'az', B sınıfı 'az'/'tehlikeli'.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uzc::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_ct, 'P-08-110', v_uzc);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.10',
    'isg_saglik INSERT C sinifi uzman -> cok tehlikeli isyeri -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uzb::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_ct, 'P-08-111', v_uzb);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.11',
    'isg_saglik INSERT B sinifi uzman -> cok tehlikeli isyeri -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s6b$;

-- --- 6c) Olumlu INSERT'ler, kimlik alanı, sunucu yazımı ve T.C. kuralı ------
do $s6c$
declare
  v_yet  uuid := public.isg_08_fx('u_yet');
  v_hek  uuid := public.isg_08_fx('u_hek');
  v_uza  uuid := public.isg_08_fx('u_uza');
  v_uzb  uuid := public.isg_08_fx('u_uzb');
  v_a_az  uuid := public.isg_08_fx('a_az');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_a_ct  uuid := public.isg_08_fx('a_ct');
  v_yeni1 uuid;
  v_yeni2 uuid;
  v_yeni3 uuid;
  v_yeni4 uuid;
  v_hata  text;
begin
  execute 'set local role authenticated';

  -- 6.12 Başkası adına kayıt açma (olusturan_user_id sabit kuralı).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_hek::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, olusturan_user_id)
    values (v_a_az, 'P-08-112', v_yet);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.12',
    'isg_saglik INSERT olusturan_user_id <> auth.uid() -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 6.13 Hekim kendi adına kayıt açar; varsayılan auth.uid() sunucuda dolar.
  insert into public.isg_saglik (isyeri_id, personel_id, personel_etiket)
  values (v_a_az, 'P-08-113', '08 canli hekim kaydi')
  returning id into v_yeni1;
  perform public.isg_08_kontrol('6.13',
    'isg_saglik INSERT hekim (varsayilan olusturan) -> satir olustu',
    true, v_yeni1 is not null);

  perform public.isg_08_kontrol('6.14',
    'isg_saglik INSERT: olusturan_user_id=auth.uid(), guncelleyen_user_id NULL',
    true, (select olusturan_user_id = v_hek and guncelleyen_user_id is null
             from public.isg_saglik where id = v_yeni1));

  -- 6.15 İstemcinin gönderdiği zaman/güncelleyen alanları sunucu ezer.
  insert into public.isg_saglik
    (isyeri_id, personel_id, olusturan_user_id, guncelleyen_user_id, olusturma, guncelleme)
  values (v_a_az, 'P-08-114', v_hek, v_yet,
          '2000-01-01 00:00:00+00'::timestamptz, '2000-01-01 00:00:00+00'::timestamptz)
  returning id into v_yeni1;
  perform public.isg_08_kontrol('6.15',
    'isg_saglik INSERT: istemci olusturma/guncelleme/guncelleyen degerleri sunucu tarafindan ezildi',
    true, (select guncelleyen_user_id is null
                  and olusturma > now() - interval '1 minute'
                  and guncelleme > now() - interval '1 minute'
             from public.isg_saglik where id = v_yeni1));

  -- 6.16 T.C. kimlik no benzeri 11 hane: CHECK reddi (23514), RLS değil.
  v_hata := 'yok';
  begin
    insert into public.isg_saglik (isyeri_id, personel_id, icerik)
    values (v_a_az, 'P-08-115', '{"tc":"12345678901"}'::jsonb);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.16',
    'isg_saglik INSERT icerikte 11 haneli T.C. deseni -> 23514 [sqlstate=' || v_hata || ']',
    '23514' = v_hata, true);

  -- 6.17–6.19 K-01=C olumlu eşikler: A→cok tehlikeli, B→tehlikeli, A→az.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uza::text, 'role', 'authenticated')::text, true);
  insert into public.isg_saglik (isyeri_id, personel_id, personel_etiket)
  values (v_a_az, 'P-08-116', '08 canli A sinifi uzman (az)')
  returning id into v_yeni2;
  perform public.isg_08_kontrol('6.17',
    'isg_saglik INSERT A sinifi uzman -> az isyeri -> satir olustu',
    true, v_yeni2 is not null);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uzb::text, 'role', 'authenticated')::text, true);
  insert into public.isg_saglik (isyeri_id, personel_id, personel_etiket)
  values (v_a_teh, 'P-08-117', '08 canli B sinifi uzman (tehlikeli)')
  returning id into v_yeni3;
  perform public.isg_08_kontrol('6.18',
    'isg_saglik INSERT B sinifi uzman -> tehlikeli isyeri -> satir olustu',
    true, v_yeni3 is not null);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uza::text, 'role', 'authenticated')::text, true);
  insert into public.isg_saglik (isyeri_id, personel_id, personel_etiket)
  values (v_a_ct, 'P-08-118', '08 canli A sinifi uzman (cok tehlikeli)')
  returning id into v_yeni4;
  perform public.isg_08_kontrol('6.19',
    'isg_saglik INSERT A sinifi uzman -> cok tehlikeli isyeri -> satir olustu',
    true, v_yeni4 is not null);

  -- Canlı test satırları 6d'ye aktarılır (6d UPDATE/DELETE senaryoları).
  perform set_config('isg08.y2', v_yeni2::text, true);
  perform set_config('isg08.y3', v_yeni3::text, true);
  perform set_config('isg08.y4', v_yeni4::text, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s6c$;

-- --- 6d) Sağlık kaydı UPDATE / DELETE sınırları ---------------------------
-- `isg_saglik_update` USING+WITH CHECK = `isg_saglik_yazabilir`;
-- `isg_saglik_delete` USING = `isg_saglik_silebilir` (yalnız geçerli belgeli
-- işyeri hekimi). Silme yetkisi ekleme/düzenleme yetkisinden DARDIR: uzman
-- ekleyip düzenleyebilir ama silemez.
do $s6d$
declare
  v_yon  uuid := public.isg_08_fx('u_yon');
  v_hek  uuid := public.isg_08_fx('u_hek');
  v_heks uuid := public.isg_08_fx('u_heks');
  v_uza  uuid := public.isg_08_fx('u_uza');
  v_uzc  uuid := public.isg_08_fx('u_uzc');
  v_b_hek uuid := public.isg_08_fx('u_b_hek');
  v_a_teh uuid := public.isg_08_fx('a_teh');
  v_h1 uuid := public.isg_08_fx('h1');
  v_h2 uuid := public.isg_08_fx('h2');
  v_h3 uuid := public.isg_08_fx('h3');
  v_h4 uuid := public.isg_08_fx('h4');
  v_y2 uuid := current_setting('isg08.y2')::uuid;
  v_g  int;
  v_hata text;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_hek::text, 'role', 'authenticated')::text, true);

  -- 6.20 Hekim, başka kullanıcının (yetkili) açtığı kaydı düzenleyebilir:
  --      yazma kararı kayıt sahibine değil, İŞYERİ KAPSAMINA bağlıdır.
  update public.isg_saglik set icerik = '{"not":"08 hekim duzenledi"}'::jsonb
   where id = v_h2;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.20',
    'isg_saglik UPDATE hekim, baskasinin actigi kayit (kapsam ici) -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  perform public.isg_08_kontrol('6.21',
    'isg_saglik UPDATE: guncelleyen_user_id sunucu tarafindan cagiran olarak yazildi',
    true, (select guncelleyen_user_id = v_hek from public.isg_saglik where id = v_h2));

  -- 6.22–6.23 Sabit kimlik alanları (03 trigger 42501).
  v_hata := 'yok';
  begin
    update public.isg_saglik set olusturan_user_id = v_hek where id = v_h2;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.22',
    'isg_saglik UPDATE olusturan_user_id degisimi -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  v_hata := 'yok';
  begin
    update public.isg_saglik set isyeri_id = v_a_teh where id = v_h2;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('6.23',
    'isg_saglik UPDATE isyeri_id (kayit tasima) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 6.24 Niteliksiz yonetici ve belgesi süresi dolmuş hekim düzenleyemez.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);
  update public.isg_saglik set icerik = '{"not":"08 yonetici denemesi"}'::jsonb
   where id = v_h1;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.24',
    'isg_saglik UPDATE niteliksiz yonetici -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_heks::text, 'role', 'authenticated')::text, true);
  update public.isg_saglik set icerik = '{"not":"08 suresi dolmus hekim"}'::jsonb
   where id = v_h1;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.25',
    'isg_saglik UPDATE belgesi suresi dolmus hekim -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  -- 6.26–6.27 K-01=C canlı eşik: C sınıfı tehlikeli işyerinde düzenleyemez,
  --      az tehlikeli işyerinde düzenleyebilir.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uzc::text, 'role', 'authenticated')::text, true);
  update public.isg_saglik set icerik = '{"not":"08 C sinifi tehlikeli"}'::jsonb
   where id = v_h3;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.26',
    'isg_saglik UPDATE C sinifi uzman, tehlikeli isyeri (K-01=C) -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  update public.isg_saglik set icerik = '{"not":"08 C sinifi az"}'::jsonb
   where id = v_h1;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.27',
    'isg_saglik UPDATE C sinifi uzman, az tehlikeli isyeri -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  perform public.isg_08_kontrol('6.28',
    'isg_saglik UPDATE: uzman duzenlemesinde guncelleyen_user_id = uzman',
    true, (select guncelleyen_user_id = v_uzc from public.isg_saglik where id = v_h1));

  -- 6.29 Uzman KENDİ açtığı kaydı silemez (silme yalnız hekimde).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uza::text, 'role', 'authenticated')::text, true);
  delete from public.isg_saglik where id = v_y2;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.29',
    'isg_saglik DELETE uzman kendi kaydi -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  -- 6.30 Belgesi süresi dolmuş hekim silemez.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_heks::text, 'role', 'authenticated')::text, true);
  delete from public.isg_saglik where id = v_h1;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.30',
    'isg_saglik DELETE belgesi suresi dolmus hekim -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  -- 6.31–6.32 Çapraz kiracı: B hekimi A kaydını ne düzenler ne siler.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_hek::text, 'role', 'authenticated')::text, true);
  update public.isg_saglik set icerik = '{"not":"08 B hekimi"}'::jsonb where id = v_h1;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.31',
    'isg_saglik UPDATE B hekimi -> A kaydi -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  delete from public.isg_saglik where id = v_h1;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.32',
    'isg_saglik DELETE B hekimi -> A kaydi -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  -- 6.33 A hekimi B kiracısının kaydına dokunamaz (görevlendirme de yok).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_hek::text, 'role', 'authenticated')::text, true);
  update public.isg_saglik set icerik = '{"not":"08 A hekimi"}'::jsonb where id = v_h4;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.33',
    'isg_saglik UPDATE A hekimi -> B kaydi -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  delete from public.isg_saglik where id = v_h4;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.34',
    'isg_saglik DELETE A hekimi -> B kaydi -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  -- 6.35 Hekim, uzmanın açtığı kapsam içi kaydı silebilir (silme yetkisi
  --      kayıt sahibine değil, hekim niteliği + işyeri kapsamına bağlıdır).
  delete from public.isg_saglik where id = v_y2;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.35',
    'isg_saglik DELETE hekim -> uzmanin kaydi (kapsam ici) -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  -- 6.36 K-03=A: osgbMuduru/sistemYoneticisi hiçbir sağlık satırını silemez.
  perform set_config('request.jwt.claims',
    json_build_object('sub', public.isg_08_fx('u_md')::text, 'role', 'authenticated')::text, true);
  delete from public.isg_saglik where id = v_h1;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('6.36', 'isg_saglik DELETE osgbMuduru (K-03=A) -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s6d$;

-- ============ 7) CANLI RLS: SAĞLIK ERİŞİM TALEBİ (YE-104) =================
-- Talep bir İZ KAYDIDIR: yalnız eklenir, karara bağlanır, silinmez.
-- `isg_saglik_talep_insert` (04 §5): talep_eden = auth.uid() VE durum='bekliyor'
-- VE karar alanları NULL VE k03 değil VE `isg_kapsamda` (üyelik + erişim_izni).
-- `isg_saglik_talep_karar` (04 §5): yalnız `durum='bekliyor'` satırları
-- güncellenebilir; karar veren `isg_saglik_karar_verebilir` (hekim + kendi
-- talebi olamaz) olmalı ve UPDATE sonrası satır karara bağlanmış olmalıdır.
do $s7$
declare
  v_sa   uuid := public.isg_08_fx('u_sa');
  v_md   uuid := public.isg_08_fx('u_md');
  v_yet  uuid := public.isg_08_fx('u_yet');
  v_gor  uuid := public.isg_08_fx('u_gor');
  v_hek  uuid := public.isg_08_fx('u_hek');
  v_uza  uuid := public.isg_08_fx('u_uza');
  v_b_yon uuid := public.isg_08_fx('u_b_yon');
  v_a_az uuid := public.isg_08_fx('a_az');
  v_t4   uuid;
  v_t5   uuid;
  v_onceki timestamptz;
  v_hata text;
  v_g    int;
begin
  execute 'set local role authenticated';

  -- 7.1 Kapsam içi kullanıcı kendi talebini açar (mutlu yol).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yet::text, 'role', 'authenticated')::text, true);
  insert into public.isg_saglik_erisim_talep
    (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce)
  values (v_a_az, v_yet, 'yetkili', '08 canli: bekleyen talep')
  returning id into v_t4;
  perform public.isg_08_kontrol('7.1',
    'talep INSERT kapsam ici kullanici, kendi adina -> satir olustu',
    true, v_t4 is not null);

  -- 7.2 Başkası adına talep açma (trigger + politika aynı sonucu verir).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uza::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce)
    values (v_a_az, v_yet, 'isgUzmani', '08 canli: baskasi adina');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.2',
    'talep INSERT talep_eden_user_id <> auth.uid() -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 7.3 Talep ancak 'bekliyor' olarak açılabilir (ön karar yazılamaz).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yet::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce, durum)
    values (v_a_az, v_yet, 'yetkili', '08 canli: hazir onayli', 'onaylandi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.3',
    'talep INSERT durum <> bekliyor -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 7.4 Karar alanları dolu talep açma: RLS (`karar_veren_user_id is null` ve
  --     `karar_tarihi is null`) ya da 03 CHECK kısıtı reddeder. Hangi katmanın
  --     önce değerlendirildiği PG sürümüne bağlı olduğundan beklenti
  --     "reddedildi + sqlstate 42501 veya 23514" biçimindedir.
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce,
       karar_veren_user_id, karar_tarihi)
    values (v_a_az, v_yet, 'yetkili', '08 canli: karar alanli',
            v_hek, now());
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.4',
    'talep INSERT karar alanlari dolu -> red [sqlstate=' || v_hata || ']',
    v_hata in ('42501', '23514'), true);

  -- 7.5–7.6 K-03=A: sistemYoneticisi / osgbMuduru talep dahi açamaz; kendi
  --     adlarına bile (isg_k03_yasak insert politikasını kapatır).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce)
    values (v_a_az, v_sa, 'sistemYoneticisi', '08 canli: sa talebi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.5',
    'talep INSERT sistemYoneticisi (K-03=A) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce)
    values (v_a_az, v_md, 'osgbMuduru', '08 canli: md talebi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.6',
    'talep INSERT osgbMuduru (K-03=A) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 7.7 K-4: başka OSGB kullanıcısı A işyerine talep açamaz
  --     (`isg_kapsamda(auth.uid(), isyeri_id)` insert politikasında).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_yon::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce)
    values (v_a_az, v_b_yon, 'yonetici', '08 canli: capraz OSGB talebi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.7',
    'talep INSERT B OSGB kullanicisi -> A isyeri -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 7.8 `olusturma` sunucu tarafından yazılır; istemcinin verdiği geçmiş tarih
  --     trigger tarafından `now()` ile ezilir (03 talep trigger'ı).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yet::text, 'role', 'authenticated')::text, true);
  v_onceki := now();
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce, olusturma)
    values (v_a_az, v_yet, 'yetkili', '08 canli: eski tarih denemesi',
            '2000-01-01 00:00:00+00'::timestamptz);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.8',
    'talep INSERT olusturma istemci degeri sunucu tarafindan ezildi [sqlstate=' || v_hata || ']',
    'yok' = v_hata and exists (
      select 1 from public.isg_saglik_erisim_talep t
       where t.talep_eden_user_id = v_yet
         and t.gerekce = '08 canli: eski tarih denemesi'
         and t.olusturma > v_onceki - interval '1 minute'), true);

  -- 7.9 Hekimin kendi talebi: karar veremeyeceği bir satır (7.10 için).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_hek::text, 'role', 'authenticated')::text, true);
  insert into public.isg_saglik_erisim_talep
    (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce)
  values (v_a_az, v_hek, 'isyeriHekimi', '08 canli: hekimin kendi talebi')
  returning id into v_t5;
  perform public.isg_08_kontrol('7.9',
    'talep INSERT hekim kendi talebini acabilir -> satir olustu',
    true, v_t5 is not null);

  -- 7.10 Kendi talebini karara bağlama denemesi: `isg_saglik_talep_karar`
  --      USING koşulu `isg_saglik_karar_verebilir` (karar veren <> talep eden)
  --      sağlanmadığı için satır UPDATE'e hiç girmez -> 0 satır, hata yok.
  update public.isg_saglik_erisim_talep
     set durum = 'onaylandi', karar_veren_user_id = v_hek, karar_tarihi = now()
   where id = v_t5;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('7.10',
    'talep UPDATE hekim KENDI talebini onaylayamaz -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  -- 7.11 Mutlu yol: geçerli belgeli hekim, kapsamındaki işyerinin bekleyen
  --      talebini onaylar (karar_veren = auth.uid() ve karar_tarihi dolu).
  update public.isg_saglik_erisim_talep
     set durum = 'onaylandi', karar_veren_user_id = v_hek,
         karar_tarihi = now(), karar_notu = '08 canli: onay'
   where id = v_t4;
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('7.11',
    'talep UPDATE hekim baskasinin bekleyen talebini onaylar -> 1 satir [gelen=' || v_g || ']',
    1 = v_g and exists (
      select 1 from public.isg_saglik_erisim_talep t
       where t.id = v_t4 and t.durum = 'onaylandi'
         and t.karar_veren_user_id = v_hek and t.karar_tarihi is not null), true);

  -- 7.12 Karara bağlanmış talep donar: USING `durum = 'bekliyor'` artık
  --      sağlanmaz -> 0 satır (trigger da ayrıca 42501 verir; §7.16 sahip
  --      oturumunda trigger'ı tek başına kanıtlar).
  v_hata := 'yok';
  begin
    update public.isg_saglik_erisim_talep
       set karar_notu = '08 canli: sonradan duzenleme'
     where id = v_t4;
    get diagnostics v_g = row_count;
  exception when others then v_hata := sqlstate; v_g := -1; end;
  perform public.isg_08_kontrol('7.12',
    'talep UPDATE karara baglanmis talep -> 0 satir/hata yok [gelen=' || v_g
      || ', sqlstate=' || v_hata || ']',
    'yok' = v_hata and 0 = v_g, true);

  -- 7.13 Sabit alan: `isyeri_id` değiştirilemez (03 talep trigger'ı 42501).
  v_hata := 'yok';
  begin
    update public.isg_saglik_erisim_talep
       set isyeri_id = public.isg_08_fx('b_az')
     where id = public.isg_08_fx('t_bekliyor');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.13',
    'talep UPDATE isyeri_id degistirme -> 42501 [sqlstate=' || v_hata || ']',
    v_hata = '42501', true);

  -- 7.14 DELETE yetkisi yoktur (04 §2 grant listesi) ve DELETE politikası
  --      yoktur; istemci rolünde sonuç yetki reddidir (42501), 0 satır değil.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yet::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    delete from public.isg_saglik_erisim_talep where id = v_t4;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.14',
    'talep DELETE istemci rolu -> 42501 yetki reddi [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 7.15 K-03=A: osgbMuduru bekleyen talebi bile güncelleyemez
  --      (`isg_saglik_talep_karar` USING → `isg_k03_yasak`).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  update public.isg_saglik_erisim_talep
     set durum = 'reddedildi', karar_veren_user_id = v_md, karar_tarihi = now()
   where id = public.isg_08_fx('t_bekliyor');
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('7.15',
    'talep UPDATE osgbMuduru (K-03=A) -> 0 satir [gelen=' || v_g || ']',
    0 = v_g, true);

  -- 7.16–7.19 SAHİP OTURUMU (RLS bypass): politika devre dışıyken yalnız
  --      03 trigger ve CHECK kısıtları kalır. Kanıt bu katmanlara aittir.
  reset role;

  -- 7.16 Donmuş talep: karara bağlanmış satır trigger tarafından reddedilir.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_hek::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    update public.isg_saglik_erisim_talep
       set karar_notu = '08 canli: trigger kaniti'
     where id = public.isg_08_fx('t_onay');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.16',
    'talep trigger: karara baglanmis talep degistirilemez -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 7.17 Talep trigger'ı: talep_eden_user_id sabittir.
  v_hata := 'yok';
  begin
    update public.isg_saglik_erisim_talep
       set talep_eden_user_id = public.isg_08_fx('u_gor')
     where id = public.isg_08_fx('t_bekliyor');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.17',
    'talep trigger: talep_eden_user_id degistirilemez -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 7.18 CHECK `isg_saglik_talep_kendi_karari`: karar veren = talep eden olamaz.
  perform set_config('request.jwt.claims', '', true);
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce,
       durum, karar_veren_user_id, karar_tarihi)
    values (v_a_az, v_hek, 'isyeriHekimi', '08 canli: kendi karari CHECK',
            'onaylandi', v_hek, now());
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.18',
    'CHECK isg_saglik_talep_kendi_karari -> 23514 [sqlstate=' || v_hata || ']',
    '23514' = v_hata, true);

  -- 7.19 CHECK `isg_saglik_talep_karar_tutarli`: karar alanları durumla tutarlı.
  v_hata := 'yok';
  begin
    insert into public.isg_saglik_erisim_talep
      (isyeri_id, talep_eden_user_id, talep_eden_rol, gerekce,
       durum, karar_veren_user_id)
    values (v_a_az, v_yet, 'yetkili', '08 canli: tutarsiz karar',
            'onaylandi', v_hek);
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('7.19',
    'CHECK isg_saglik_talep_karar_tutarli -> 23514 [sqlstate=' || v_hata || ']',
    '23514' = v_hata, true);

  -- 7.20 Görünürlük: talep sahibi kendi taleplerini (t_bekliyor, t4=onaylandi
  --      ve 7.8 satırı) görür; başkasının t2/t3 satırlarını GÖRMEZ. Beklenen
  --      sayı sahip oturumunda aynı sorguyla canlı hesaplanır (7.8'in başarılı
  --      ya da başarısız olmasından bağımsız kalır).
  select count(*) into v_g from public.isg_saglik_erisim_talep t
   where t.talep_eden_user_id = v_yet;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yet::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('7.20',
    'talep SELECT talep sahibi yalniz kendi satirlarini gorur [beklenen=' || v_g || ']',
    v_g = (select count(*) from public.isg_saglik_erisim_talep), true);

  -- 7.21 Hekim: `isg_saglik_talep_select` ikinci dalı (`isg_hekim_yazabilir`)
  --      gereği kapsamındaki işyerinin TÜM taleplerini görür. Beklenen sayı
  --      sahip oturumunda canlı hesaplanır; sorgu işyerine daraltıldığı için
  --      pilot projedeki başka satırlardan etkilenmez.
  reset role;
  select count(*) into v_g from public.isg_saglik_erisim_talep t
   where t.isyeri_id = v_a_az;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_hek::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('7.21',
    'talep SELECT hekim kapsamindaki isyerinin tum taleplerini gorur [beklenen=' || v_g || ']',
    v_g = (select count(*) from public.isg_saglik_erisim_talep t
            where t.isyeri_id = v_a_az), true);

  -- 7.22 goruntuleyici: hekim DEĞİLDİR; yalnız KENDİ talebini (reddedilmiş
  --      olsa bile) görür, başkasının talebi görünmez.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_gor::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('7.22',
    'talep SELECT goruntuleyici yalniz kendi talebini gorur',
    exists (select 1 from public.isg_saglik_erisim_talep t
             where t.talep_eden_user_id = v_gor)
    and 0 = (select count(*) from public.isg_saglik_erisim_talep t
              where t.talep_eden_user_id is distinct from v_gor), true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s7$;

-- ============ 8) CANLI RLS: DENETİM İZİ (APPEND-ONLY · 07) ================
-- 07 sonrası YAZMA kapsamı (`isg_denetim_yazabilir`) OKUMA kapsamıyla
-- (`isg_denetim_gorebilir`) birebir aynıdır: aktif üyelik + rol allowlist
-- ('sistemYoneticisi', 'osgbMuduru', 'yonetici') + kendi OSGB işyeri bağı;
-- işyeri bağlantısız (`isyeri_id is null`) iz yalnız 'sistemYoneticisi'.
-- `isg_denetim_iz_insert` ayrıca `kullanici_id = auth.uid()` ister.
-- istemci rolünde UPDATE/DELETE yetkisi YOKTUR (04 §2); append-only trigger'ın
-- tek başına kanıtı sahip oturumunda (§8.18–8.19) ölçülür.
do $s8$
declare
  v_yon   uuid := public.isg_08_fx('u_yon');
  v_md    uuid := public.isg_08_fx('u_md');
  v_sa    uuid := public.isg_08_fx('u_sa');
  v_yet   uuid := public.isg_08_fx('u_yet');
  v_gor   uuid := public.isg_08_fx('u_gor');
  v_dsp   uuid := public.isg_08_fx('u_dsp');
  v_uza   uuid := public.isg_08_fx('u_uza');
  v_pas   uuid := public.isg_08_fx('u_pas');
  v_b_yon uuid := public.isg_08_fx('u_b_yon');
  v_a_az  uuid := public.isg_08_fx('a_az');
  v_b_az  uuid := public.isg_08_fx('b_az');
  -- Denetim izi kimlikleri `bigint`'tir; `isg_08_fx` yalnız uuid döndürdüğü
  -- için GUC doğrudan okunur (`authenticated` rolleri de okuyabilir).
  v_d1    bigint := current_setting('isg08.d1')::bigint;
  v_yid   bigint;
  v_g     int;
  v_hata  text;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);

  -- 8.1 Mutlu yol: OSGB yöneticisi kendi OSGB'sinin işyerine kendi adına iz
  --     yazar (aktif üyelik + rol allowlist + OSGB bağı + kullanici_id = uid).
  insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
  values (v_yon, 'isg08.canli.yonetici', v_a_az, '08 canli: yonetici izi')
  returning id into v_yid;
  perform public.isg_08_kontrol('8.1',
    'denetim izi INSERT yonetici kendi OSGB isyeri -> satir olustu',
    true, v_yid is not null);

  -- 8.2 K-4: çapraz OSGB işyerine iz yazılamaz (07 sıkılaştırması).
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_yon, 'isg08.canli.capraz', v_b_az, '08 canli: capraz OSGB izi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.2',
    'denetim izi INSERT yonetici -> B OSGB isyeri -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 8.3 Başkası adına iz yazılamaz (`kullanici_id = auth.uid()`).
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_sa, 'isg08.canli.baskasi', v_a_az, '08 canli: baskasi adina iz');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.3',
    'denetim izi INSERT kullanici_id <> auth.uid() -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 8.4 İşyeri bağlantısız (`isyeri_id is null`) iz yalnız sistemYoneticisi.
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_yon, 'isg08.canli.hesap', null, '08 canli: hesap duzeyi iz');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.4',
    'denetim izi INSERT yonetici, isyeri_id null -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 8.5–8.9 Rol allowlist dışı roller iz YAZAMAZ (07: fail-closed). Hepsi
  --     kapsam içi a_az üzerinde denenir: reddin tek nedeni rol olsun.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yet::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_yet, 'isg08.canli.yetkili', v_a_az, '08 canli: yetkili izi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.5',
    'denetim izi INSERT yetkili (rol allowlist disi) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_gor::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_gor, 'isg08.canli.goruntuleyici', v_a_az, '08 canli: goruntuleyici izi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.6',
    'denetim izi INSERT goruntuleyici -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uza::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_uza, 'isg08.canli.uzman', v_a_az, '08 canli: uzman izi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.7',
    'denetim izi INSERT isgUzmani -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_dsp::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_dsp, 'isg08.canli.dsp', v_a_az, '08 canli: dsp izi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.8',
    'denetim izi INSERT dsp -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 8.9 Pasif üyelik (`aktif = false`) — rolü sistemYoneticisi olsa bile yazamaz.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_pas::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_pas, 'isg08.canli.pasif', v_a_az, '08 canli: pasif uyelik izi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.9',
    'denetim izi INSERT pasif uyelik (sistemYoneticisi) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 8.10 Mutlu yol (B kiracısı): kendi OSGB'sinde yazma serbest (izolasyon
  --      "hiç erişim yok" değildir).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_b_yon::text, 'role', 'authenticated')::text, true);
  insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
  values (v_b_yon, 'isg08.canli.b', v_b_az, '08 canli: B kiracisi izi');
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('8.10',
    'denetim izi INSERT B yoneticisi kendi isyeri -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  -- 8.11 Mutlu yol (hesap düzeyi): `isyeri_id is null` iz yalnız sistemYoneticisi.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
  values (v_sa, 'isg08.canli.hesap', null, '08 canli: sistemYoneticisi hesap izi');
  get diagnostics v_g = row_count;
  perform public.isg_08_kontrol('8.11',
    'denetim izi INSERT sistemYoneticisi, isyeri_id null -> 1 satir [gelen=' || v_g || ']',
    1 = v_g, true);

  -- 8.12 osgbMuduru hesap düzeyi iz yazamaz (yalnız sistemYoneticisi).
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_md, 'isg08.canli.hesap.md', null, '08 canli: mudur hesap izi');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.12',
    'denetim izi INSERT osgbMuduru, isyeri_id null -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 8.13–8.15 İçerik sözleşmesi: RLS'i GEÇEN satırda yalnız CHECK kalır.
  --     yon + a_az + kendi adına yazım kapsam içidir; hata 23514 olmalıdır.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);

  -- 8.13 `islem` deseni: rakamla başlayamaz, boşluk/`!` içeremez (P0-B.5).
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_yon, '08 gecersiz!', v_a_az, '08 canli: gecersiz islem');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.13',
    'denetim izi CHECK islem deseni (08 gecersiz!) -> 23514 [sqlstate=' || v_hata || ']',
    '23514' = v_hata, true);

  -- 8.14 Ham PII: 11 haneli T.C. kimlik no deseni özette tutulamaz.
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_yon, 'isg08.canli.pii', v_a_az, '08 canli: TC 12345678901 kayit');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.14',
    'denetim izi CHECK isg_denetim_ozet_pii_yok -> 23514 [sqlstate=' || v_hata || ']',
    '23514' = v_hata, true);

  -- 8.15 `islem` uzunluğu 64 karakteri geçemez.
  v_hata := 'yok';
  begin
    insert into public.isg_denetim_iz (kullanici_id, islem, isyeri_id, ozet)
    values (v_yon, repeat('a', 71), v_a_az, '08 canli: uzun islem');
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.15',
    'denetim izi CHECK islem uzunlugu (>64) -> 23514 [sqlstate=' || v_hata || ']',
    '23514' = v_hata, true);

  -- 8.16–8.17 Append-only, istemci rolünde YETKİ düzeyinde kesilir: 04 §2
  --        yalnız SELECT/INSERT grant eder; UPDATE/DELETE 42501 verir
  --        (politika 0 satır döndürmez, izin hatası oluşur).
  v_hata := 'yok';
  begin
    update public.isg_denetim_iz set ozet = '08 canli: degistirme denemesi'
     where id = v_d1;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.16',
    'denetim izi UPDATE (authenticated, grant yok) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  v_hata := 'yok';
  begin
    delete from public.isg_denetim_iz where id = v_d1;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.17',
    'denetim izi DELETE (authenticated, grant yok) -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s8$;

-- ---- 8b) SAHİP OTURUMU: APPEND-ONLY TRIGGER'IN TEK BAŞINA KANITI ---------
-- RLS bypass edilir ve grant kısıtı yoktur; satırı koruyan tek katman
-- `isg_denetim_iz_degismez` trigger'ıdır (03 §3). İstemci rolünde aynı işlemler
-- 42501 ile yetki düzeyinde (§8.16–8.17) reddedildiğinden bu blok trigger'ın
-- bağımsız kanıtıdır: politika/grants gevşese bile iz değiştirilemez.
do $s8b$
declare
  v_yon  uuid := public.isg_08_fx('u_yon');
  v_d1   bigint := current_setting('isg08.d1')::bigint;
  v_hata text;
begin
  -- Claim'ler dolu tutulur (gerçekçi oturum); trigger auth.uid()'a bakmaz.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);

  -- 8.18 UPDATE (sahip): trigger 42501 atar.
  v_hata := 'yok';
  begin
    update public.isg_denetim_iz set ozet = '08 canli: sahip degistirmesi'
     where id = v_d1;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.18',
    'denetim izi UPDATE (sahip oturumu) trigger -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  -- 8.19 DELETE (sahip): trigger 42501 atar.
  v_hata := 'yok';
  begin
    delete from public.isg_denetim_iz where id = v_d1;
  exception when others then v_hata := sqlstate; end;
  perform public.isg_08_kontrol('8.19',
    'denetim izi DELETE (sahip oturumu) trigger -> 42501 [sqlstate=' || v_hata || ']',
    '42501' = v_hata, true);

  perform set_config('request.jwt.claims', '', true);
end
$s8b$;

-- ---- 8c) OKUMA KAPSAMI = YAZMA KAPSAMI (07'nin amacı) --------------------
-- Beklenen sayılar sahip oturumunda canlı hesaplanır: §8.1/8.10/8.11
-- satırlarının eklenip eklenmemesinden bağımsız kalır.
do $s8c$
declare
  v_yon uuid := public.isg_08_fx('u_yon');
  v_md  uuid := public.isg_08_fx('u_md');
  v_sa  uuid := public.isg_08_fx('u_sa');
  v_yet uuid := public.isg_08_fx('u_yet');
  v_a_az uuid := public.isg_08_fx('a_az');
  v_d1  bigint := current_setting('isg08.d1')::bigint;
  v_d2  bigint := current_setting('isg08.d2')::bigint;
  v_d3  bigint := current_setting('isg08.d3')::bigint;
  v_gy int; v_gs int;
begin
  select count(*) into v_gy from public.isg_denetim_iz t where t.isyeri_id = v_a_az;
  select count(*) into v_gs from public.isg_denetim_iz t
   where t.isyeri_id = v_a_az or t.isyeri_id is null;

  execute 'set local role authenticated';

  -- 8.20 yonetici: yalnız kendi OSGB'sinin işyerlerine bağlı izler.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yon::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('8.20',
    'denetim izi SELECT yonetici yalniz kendi OSGB isyerleri [beklenen=' || v_gy || ']',
    v_gy = (select count(*) from public.isg_denetim_iz)
    and 0 = (select count(*) from public.isg_denetim_iz t
              where t.isyeri_id is distinct from v_a_az), true);

  -- 8.21 sistemYoneticisi: kendi OSGB işyerleri + hesap düzeyi (null) izler;
  --      B kiracısının izini GÖRMEZ.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_sa::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('8.21',
    'denetim izi SELECT sistemYoneticisi kendi OSGB + hesap duzeyi [beklenen=' || v_gs || ']',
    v_gs = (select count(*) from public.isg_denetim_iz)
    and exists (select 1 from public.isg_denetim_iz t where t.id = v_d3)
    and not exists (select 1 from public.isg_denetim_iz t where t.id = v_d2), true);

  -- 8.22 osgbMuduru: kendi OSGB işyerleri görünür, hesap düzeyi iz görünmez.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_md::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('8.22',
    'denetim izi SELECT osgbMuduru hesap duzeyi izi gormez [beklenen=' || v_gy || ']',
    v_gy = (select count(*) from public.isg_denetim_iz)
    and exists (select 1 from public.isg_denetim_iz t where t.id = v_d1)
    and not exists (select 1 from public.isg_denetim_iz t where t.id = v_d3), true);

  -- 8.23 yetkili (allowlist dışı): hiçbir iz satırı görünmez.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_yet::text, 'role', 'authenticated')::text, true);
  perform public.isg_08_kontrol('8.23',
    'denetim izi SELECT yetkili -> 0 satir',
    0 = (select count(*) from public.isg_denetim_iz), true);

  perform set_config('request.jwt.claims', '', true);
  reset role;
end
$s8c$;

-- =============== 9) KAPANIŞ: ÖZET + TEMİZLİK + ROLLBACK ====================
-- Sayaçlar transaction-local GUC'lerdedir; §8c sonunda `reset role` ile sahip
-- oturumuna dönüldüğü için burada okunabilir. Özet yalnız BİLDİRİM üretir:
-- dosya bir kapı değil ölçümdür (§0 notu), FAIL satırları yukarıda tek tek
-- raporlanmıştır.
do $s9$
declare
  v_pass int := coalesce(current_setting('isg08.pass', true), '0')::int;
  v_fail int := coalesce(current_setting('isg08.fail', true), '0')::int;
begin
  raise notice '08 ÖZET · PASS=% · FAIL=% · TOPLAM=%', v_pass, v_fail, v_pass + v_fail;
  if v_fail = 0 then
    raise notice '08 SONUÇ: tüm beklentiler tuttu (PASS % / FAIL 0).', v_pass;
  else
    raise notice '08 SONUÇ: % FAIL var; yukarıdaki FAIL satırlarının beklenen/gelen değerlerini inceleyin.', v_fail;
  end if;
end
$s9$;

-- Geçici yardımcılar açıkça silinir (`rollback` zaten geri alır; DROP, editör
-- çıktısında niyetin görünmesi ve kopyala-yapıştır tekrarında kalıntı
-- kalmaması içindir).
drop function if exists public.isg_08_fx(text);
drop function if exists public.isg_08_kullanici(text);
drop function if exists public.isg_08_kontrol(text, text, boolean, boolean);

rollback;

