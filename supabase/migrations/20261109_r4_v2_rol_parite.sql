-- İSG Takip Merkezi — R4 v2 / B3-3 P3-a: rol sözlüğü ve rol karar fonksiyonları
--
-- DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR.
-- Test Supabase projesi bulunmadığı için PostgreSQL üzerinde doğrulanmamıştır;
-- uygulama kararı PLAN-R4-SUPABASE.md ve supabase/MIGRASYON-DURUM.md sürecine
-- bağlıdır.
--
-- B3-2 DENETİMİNDEN GELEN DÜZELTMELER (bu dosyada yapılanlar)
--   D1) Bu betik artık TABLOYA BAĞIMLI DEĞİLDİR. Önceki hâlinde `isg_uye` ve
--       `isg_uye_yazar` burada tanımlanıyordu; o fonksiyonlar `isg_uyelik.aktif`
--       ve `kurum_id` sütunlarına atıfta bulunur. PostgreSQL, `language sql`
--       gövdelerini OLUŞTURMA anında doğrular; sütunlar eklenmeden bu betik
--       çalıştırılırsa "column m.aktif does not exist" hatası alınır.
--       Çözüm: erişim fonksiyonları sıralaması doğru olan P3-b betiğine
--       (20261112_b3_p3_rls_tek_model.sql) taşındı. Bu dosyada yalnız HİÇBİR
--       tabloya bağlı olmayan saf rol fonksiyonları kalır.
--   D2) RLS politikaları bu dosyadan çıkarıldı. Tek politika kaynağı
--       20261112_b3_p3_rls_tek_model.sql olur (permissive politikaların OR
--       ile birleşmesini önlemek için).
--   D3) Tüm fonksiyonlara `set search_path = ''` eklendi; gövdelerdeki tüm
--       yerleşik çağrılar pg_catalog'da olduğu için davranış değişmez
--       (definer fonksiyonlarda şema kaçırma yolu kapanır).
--   D4) `isg_rol_taniyor()` eklendi: taşınmış kayıtların envanterini çıkarmak
--       için "bu yazım tanınıyor mu" sorusunu tek yerden yanıtlar.
--   D5) Eski rol kodları (`sistem`, `uzman`) BİLİNÇLİ OLARAK eşlenmez:
--       ikisi de 'goruntuleyici'ye düşer (fail-closed). Yetki yükseltmesi
--       yalnız açık ve incelenmiş bir veri dönüşümüyle yapılabilir (4. bölüm).
--
-- ÇÖZDÜĞÜ BULGULAR
--   U-7  Aynı rol kaydı istemcide ve sunucuda FARKLI yetkiye çözülüyordu.
--        İstemci `toLocaleLowerCase('tr-TR')` kullanıyordu; Türkçe yerel
--        ayarda ASCII "I" noktasız "ı"ya düşer:
--            'YONETICI' -> 'yonetıcı'   (eşleme tablosunda YOK)
--        Rol sessizce görüntüleyiciye iniyordu. Sunucu ise `lower()` ile
--        'yonetici' bulup yönetici yetkisi veriyordu. Ayrıca iki tarafın rol
--        SÖZLÜĞÜ farklıydı: sunucu ('sistem','yonetici','uzman',
--        'goruntuleyici'), istemci ('sistemYoneticisi','yonetici',
--        'osgbMuduru','yetkili','goruntuleyici').
--   U-15 Yazma yetkisi tek bir "for all" politikasından geliyordu; salt okunur
--        roller sunucuda da yazabiliyordu. Yazma kapısı bu dosyadaki
--        `isg_rol_yazar()` üzerinden kurulur; politikalar 20261112'dedir.
--
-- UYGULAMA SIRASI (bkz. supabase/MIGRASYON-DURUM.md)
--   1) supabase/migrations/20261109_r4_v2_rol_parite.sql   (bu dosya — sözlük)
--   2) supabase/migrations/20261111_b3_p2_sema_onarim.sql   (P2 — şema onarımı)
--   3) supabase/migrations/20261112_b3_p3_rls_tek_model.sql (P3-b — kapı + RLS)
--   20261110_b3_anon_kapatma.sql UYGULANMAZ (arşiv; bkz. MIGRASYON-DURUM.md).

-- ======================= 1) KANONİK NORMALİZASYON ==========================
-- İstemci `kucult()` (assets/js/yetki.js) ile AYNI sözleşme. Sıra önemlidir:
--   a) Türkçe harfler doğrudan küçük ASCII karşılığına katlanır
--      (İ, I, ı, i -> i; Ş/ş -> s; Ğ/ğ -> g; Ç/ç -> c; Ö/ö -> o; Ü/ü -> u)
--      translate() kaynak ve hedef dizeleri KARAKTER KARAKTER eşler; iki dize
--      de tam 14 karakterdir (test/rolparite_test.js bunu doğrular).
--   b) birleşik nokta (U+0307 = chr(775)) silinir  ('İ' ayrışmış gelirse)
--   c) lower() kalan ASCII büyük harfleri indirir
--   d) boşluk dizileri tek boşluğa iner, baş/son boşluk atılır
--
-- NOT: Bu fonksiyon KANONİK ROL DEĞİL, ARAMA ANAHTARI döndürür. Kanonik role
-- çevirme işi `isg_rol_kanonik()` içindedir. İkisinin ayrılması bilinçlidir;
-- arama anahtarı veri envanteri ve dönüşüm sorgularında da kullanılır.
create or replace function public.isg_rol_normalize(girdi text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
           regexp_replace(
             lower(
               replace(
                 translate(coalesce(girdi, ''), 'İIıiŞşĞğÇçÖöÜü', 'iiiissggccoouu'),
                 chr(775), ''
               )
             ),
             '\s+', ' ', 'g'
           )
         );
$$;

comment on function public.isg_rol_normalize(text) is
  'Rol metnini kanonik ARAMA ANAHTARINA indirger (assets/js/yetki.js kucult() ile birebir aynı). Kanonik rol için isg_rol_kanonik() kullanılır (U-7).';

-- ======================= 2) KANONİK ROL SÖZLÜĞÜ ===========================
-- Dönen değerler istemcinin rol KİMLİKLERİDİR (yetki.js ROLLER anahtarları).
-- Böylece sunucu ve istemci TEK sözlüğü paylaşır. CASE anahtarları
-- `isg_rol_normalize()` çıktısıdır; JS tarafındaki ROL_ESLEME anahtarlarıyla
-- aynı kümedir.
--
-- FAIL-CLOSED: tanınmayan değer 'goruntuleyici' döner. Bu davranış istemci
-- `rolCoz()` ile aynıdır; hiçbir koşulda yetki büyütülmez.
--
-- NOT (bilinçli): `20261108` betiğinin check kısıtındaki kısa kodlar
-- ('sistem', 'uzman') BURADA EŞLENMEZ. İki taraf da onları tanımaz ve
-- görüntüleyiciye düşürür (parite). Eski satırların dönüşümü, aşağıdaki
-- "4) VERİ DÖNÜŞÜMÜ" bölümünde AÇIK ve İNCELENECEK biçimde yapılır; çalışma
-- zamanı fonksiyonu sessizce yetki büyütmez.
create or replace function public.isg_rol_kanonik(girdi text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case public.isg_rol_normalize(girdi)
    -- yönetici
    when 'yonetici'            then 'yonetici'
    when 'kurum sahibi'        then 'yonetici'
    when 'kurum yoneticisi'    then 'yonetici'
    when 'admin'               then 'yonetici'
    -- sistem yöneticisi
    when 'sistemyoneticisi'    then 'sistemYoneticisi'
    when 'sistem yoneticisi'   then 'sistemYoneticisi'
    when 'sistem yonetici'     then 'sistemYoneticisi'
    when 'sysadmin'            then 'sistemYoneticisi'
    when 'superadmin'          then 'sistemYoneticisi'
    when 'system admin'        then 'sistemYoneticisi'
    -- osgb müdürü (salt okunur)
    when 'osgbmuduru'          then 'osgbMuduru'
    when 'osgb muduru'         then 'osgbMuduru'
    when 'osgb mudur'          then 'osgbMuduru'
    -- yetkili
    when 'yetkili'             then 'yetkili'
    when 'isg uzmani'          then 'yetkili'
    when 'is guvenligi uzmani' then 'yetkili'
    -- görüntüleyici (salt okunur)
    when 'goruntuleyici'       then 'goruntuleyici'
    when 'izleyici'            then 'goruntuleyici'
    when 'viewer'              then 'goruntuleyici'
    else 'goruntuleyici'
  end;
$$;

comment on function public.isg_rol_kanonik(text) is
  'Rol metnini istemci rol kimliğine çevirir (assets/js/yetki.js rolCoz ile aynı). Tanınmayan rol görüntüleyiciye düşer (U-7, fail-closed).';

-- Yetki kümeleri TEK yerde: istemci `ROLLER` tanımıyla aynı ayrım.
--   YAZAR    : yonetici, sistemYoneticisi, yetkili
--   SALT OKUR: goruntuleyici, osgbMuduru
create or replace function public.isg_rol_yazar(kanonik_rol text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(kanonik_rol in ('sistemYoneticisi', 'yonetici', 'yetkili'), false);
$$;

comment on function public.isg_rol_yazar(text) is
  'Kanonik rol yazabilir mi? Görüntüleyici ve OSGB müdürü salt okunurdur (U-15).';

-- ======================= 3) ROL TANIMA (ENVANTER) =========================
-- `isg_rol_kanonik()` fail-closed olduğu için "tanınmayan yazım" ile
-- "görüntüleyici" aynı sonucu verir; envanterde bu ikisini ayırmak gerekir.
-- Bu fonksiyon yalnız TANINAN yazımlar için true döner (kanonik değer döndürmez).
create or replace function public.isg_rol_taniyor(girdi text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select public.isg_rol_normalize(girdi) in (
    'yonetici', 'kurum sahibi', 'kurum yoneticisi', 'admin',
    'sistemyoneticisi', 'sistem yoneticisi', 'sistem yonetici',
    'sysadmin', 'superadmin', 'system admin',
    'osgbmuduru', 'osgb muduru', 'osgb mudur',
    'yetkili', 'isg uzmani', 'is guvenligi uzmani',
    'goruntuleyici', 'izleyici', 'viewer'
  );
$$;

comment on function public.isg_rol_taniyor(text) is
  'Bu rol yazımı kanonik sözlükte tanınıyor mu? Taşınmış kayıt envanteri için (P2 §4.3). Tanınmayan değer false döner.';

revoke all on function public.isg_rol_normalize(text) from public;
revoke all on function public.isg_rol_kanonik(text) from public;
revoke all on function public.isg_rol_yazar(text) from public;
revoke all on function public.isg_rol_taniyor(text) from public;
grant execute on function public.isg_rol_normalize(text) to authenticated, service_role;
grant execute on function public.isg_rol_kanonik(text) to authenticated, service_role;
grant execute on function public.isg_rol_yazar(text) to authenticated, service_role;
grant execute on function public.isg_rol_taniyor(text) to authenticated, service_role;

-- NOT: `isg_uye()` ve `isg_uye_yazar()` BURADA TANIMLANMAZ (D1).
--   Her ikisi de 20261112_b3_p3_rls_tek_model.sql içindedir; şema onarımı
--   (20261111) tamamlanmadan o betik çalıştırılmamalıdır.
--   Bu dosya hiçbir tabloya bağlı olmadığı için tablo şeması hangi durumda
--   olursa olsun güvenle çalıştırılabilir.

-- ======================= 4) VERİ DÖNÜŞÜMÜ (KAPALI) =========================
-- DİKKAT: Aşağıdaki blok YORUMDADIR ve varsayılan olarak ÇALIŞMAZ.
--   · Eski `sistem` -> `sistemYoneticisi` eşlemesi YETKİ BÜYÜTÜR.
--   · Eski `uzman`  -> `yetkili` eşlemesi YETKİ BÜYÜTÜR.
--   B3-2 kararı: eski rol kodlarına OTOMATİK yetki yükseltmesi YAPILMAZ.
--   Önce envanter çıkarılır (P2 §4.3), sonra eşleme AÇIKÇA onaylanır.
--
-- Çalışma zamanı güvenliği bu bloğa bağlı DEĞİLDİR: `isg_rol_kanonik('sistem')`
-- ve `isg_rol_kanonik('uzman')` zaten 'goruntuleyici' döner (fail-closed).
-- Yani blok çalıştırılmadığı sürece bu satırlar yetki KAZANMAZ; yalnızca
-- görüntüleyici gibi davranırlar.
--
-- A) DARALTMA (yetki artışı yok — önerilen varsayılan):
--    update public.isg_uyelik
--       set rol = 'goruntuleyici'
--     where public.isg_rol_normalize(rol) in ('sistem', 'uzman');
--
-- B) YÜKSELTME (yalnızca yazılı onay ve kullanıcı bazlı inceleme ile):
--    update public.isg_uyelik
--       set rol = 'sistemYoneticisi'
--     where public.isg_rol_normalize(rol) = 'sistem'
--       and kullanici_id = '<incelenen-auth-kullanici-id>';
--    update public.isg_uyelik
--       set rol = 'yetkili'
--     where public.isg_rol_normalize(rol) = 'uzman'
--       and kullanici_id = '<incelenen-auth-kullanici-id>';
--
-- Dönüşümden SONRA kısıt doğrulanır (20261111 içinde NOT VALID eklenmiştir):
--    alter table public.isg_uyelik validate constraint isg_uyelik_rol_kanonik;

-- ======================= 5) DOĞRULAMA ======================================
-- Uygulandıktan sonra Supabase SQL editöründe (hiçbiri otomatik çalışmaz):
--
--   -- 1) Normalizasyon (beklenen: tüm satırlar true)
--   select public.isg_rol_normalize('YONETICI')        = 'yonetici',
--          public.isg_rol_normalize('  ISG   UZMANI ') = 'isg uzmani',
--          public.isg_rol_normalize('GÖRÜNTÜLEYİCİ')   = 'goruntuleyici',
--          public.isg_rol_normalize('İSG UZMANI')      = 'isg uzmani',
--          public.isg_rol_normalize('osgb müdürü')     = 'osgb muduru';
--
--   -- 2) Kanonik sözlük (istemci rolCoz ile aynı)
--   select public.isg_rol_kanonik('YONETICI')         = 'yonetici',
--          public.isg_rol_kanonik('SİSTEM YÖNETİCİSİ') = 'sistemYoneticisi',
--          public.isg_rol_kanonik('İSG UZMANI')        = 'yetkili',
--          public.isg_rol_kanonik('OSGB MÜDÜRÜ')       = 'osgbMuduru',
--          public.isg_rol_kanonik('GORUNTULEYICI')     = 'goruntuleyici',
--          public.isg_rol_kanonik('bilinmeyen-rol')    = 'goruntuleyici';
--
--   -- 3) Yazma kapısı (salt okunur roller false dönmeli)
--   select public.isg_rol_yazar('goruntuleyici')   = false,
--          public.isg_rol_yazar('osgbMuduru')      = false,
--          public.isg_rol_yazar('yetkili')         = true,
--          public.isg_rol_yazar('yonetici')        = true,
--          public.isg_rol_yazar('sistemYoneticisi')= true;
--
--   -- 4) Eski kodlar yetki KAZANMAMALI (fail-closed kanıtı)
--   select public.isg_rol_kanonik('sistem') = 'goruntuleyici',
--          public.isg_rol_kanonik('uzman')  = 'goruntuleyici',
--          public.isg_rol_taniyor('sistem') = false,
--          public.isg_rol_taniyor('uzman')  = false;
--
--   -- 5) Envanter (P2 §4.3): tanınmayan yazımlar
--   select rol, count(*) from public.isg_uyelik
--    where not public.isg_rol_taniyor(rol) group by rol;
