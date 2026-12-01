-- İSG Takip Merkezi — P0-B/b: Paylaşılan kayıttaki DÜZ METİN PAROLALARIN TEMİZLENMESİ
--
-- DURUM: UYGULANMADI (HAZIRLIK). Canlı projede ÇALIŞTIRILMAMIŞTIR.
-- Yalnız statik denetim yapıldı (test/p0b_guvenlik_test.js).
--
-- ÇÖZDÜĞÜ BULGU (P0-B-2 — paylaşılan JSONB gövdesinde düz metin parola)
--   `public.isg_veri.veri` tek satırlık JSONB gövdedir ve içinde
--   `kullanicilar[]` dizisi taşınır. `sifreAktarimi: true` iken yazılmış
--   sürümlerde her kullanıcı nesnesinde düz metin `sifre` alanı bulunur.
--   31.10.2026 itibarıyla `assets/js/bulut-kimlik.js` içinde
--   `sifreAktarimi: false`'tır; yani YENİ parola yazılmıyor
--   (assets/js/depo.js:3117 `sifreKuraliUygula`, gelen `sifre` alanını siler).
--   ANCAK bu bayrak geçmişte açık kaldığı sürece yazılmış ESKİ kayıtlar
--   gövdede durmaya devam eder ve okuma yetkisi olan herkes (anon kapalı
--   değilse anahtarı bilen herkes) bu parolaları görür.
--
--   Kanıt (depo içi):
--     · assets/js/depo.js:3117-3144  sifreKuraliUygula / sifreAktarimiAcik
--     · assets/js/bulut.js:994-1009  gönderim öncesi parola süzgeci
--     · assets/js/bulut-kimlik.js:56  sifreAktarimi: false
--     · assets/js/depo.js:1953        iceAktar() yolunda sifreKuraliUygula
--
-- ======================= 0) ÖN KOŞULLAR (hepsi zorunlu) ===================
--   0.1 `bulut-kimlik.js` içinde `sifreAktarimi: false` OLMALI. true ise bu
--       betik girişleri kırar: parola silinir, kullanıcı bir daha giriş
--       yapamaz (yerel cihazda parolası yoksa).
--   0.2 20261114 (anon kapatma) uygulanmış olmalı VEYA en geç onunla aynı
--       bakım penceresinde uygulanmalı. Aksi hâlde temizlik sırasında gövde
--       hâlâ anon'a açıktır (temizlik yine değerli ama açık kalma süresi uzar).
--   0.3 Yedek alınabilir olmalı: betik `isg_p0b` şemasında TAM satır kopyası
--       oluşturur. Disk/şema yetkisi yoksa betik baştan durur (fail-closed).
--
-- KAPSAM
--   · `isg_veri` satırlarının TAMAMI (`veri` JSONB) `isg_p0b` şemasına yedeklenir.
--   · `veri->'kullanicilar'` dizisindeki HER nesneden yalnız `sifre` anahtarı
--     çıkarılır. Diğer alanlar (ad, eposta, rol, aktif, id, isyerleri ...)
--     AYNEN korunur.
--   · `sifreDegisim` alanı SİLİNMEZ: parola değildir, denetim bilgisidir.
--   · Başka tablo/alan değişmez; `veri` dışındaki kolonlar (varsa) dokunulmaz.
--
-- KAPSAM DIŞI (bilinçli)
--   · Cihazdaki localStorage kopyası (`isg-takip-v*`) bu betiğin konusu
--     değildir; orada parola düz metin durur. Kalıcı çözüm PBKDF2/Argon2
--     türevidir ve kod değişikliği gerektirir (bkz. rapor §9 K-2).
--   · `auth.users` (Supabase Auth) parolaları zaten hash'li saklanır; bu
--     betik onlara dokunmaz.
--   · Parola SIFIRLAMA yapılmaz, kullanıcı SİLİNMEZ, hesap kapatılmaz.
--     Yalnız paylaşılan gövdedeki kopya kaldırılır.
--
-- YIKICI MIDIR? Geri alınabilir.
--   · `update` öncesi tam satır yedeği alınır (isg_p0b.isg_veri_p0b_yedek_*).
--   · Tek transaction: kapı başarısızsa update de yedek de geri alınır.
--   · Yedek tablosu 90 gün sonra elle düşürülür (bkz. §6).
--
-- İDEMPOTENTLİK
--   · İkinci çalıştırmada `jsonb_agg` aynı diziyi üretir; UPDATE 0 satır
--     etkiler (`where veri ? ...` benzeri süzgeç yok, ama gövde aynı kalır).
--   · Yedek tablosu `if not exists` olduğu için veri kaybı olmaz; ikinci
--     çalıştırma mevcut yedeği EZMEZ.

begin;

-- ======================= 1) YEDEK (geri alınabilirlik) ====================
-- Şema `public` DIŞINDADIR: PostgREST `public` şemasını yayınlar; yedek
-- tablosu `public`te olsaydı `anon`/`authenticated` için YENİ bir veri yüzeyi
-- olurdu (Supabase varsayılan yetkileri yeni tablolara izin verebilir).
create schema if not exists isg_p0b;

revoke all on schema isg_p0b from anon, authenticated;
grant usage on schema isg_p0b to service_role;

-- Tam satır kopyası. Ad sabittir (tarih damgası YOK) ki tekrar çalıştırmada
-- yeni tablo üretilmesin ve yedek "hangi yedek?" sorusu doğurmasın.
create table if not exists isg_p0b.isg_veri_p0b_yedek_20261114 as
  select * from public.isg_veri;

revoke all on table isg_p0b.isg_veri_p0b_yedek_20261114 from anon, authenticated;
grant all on table isg_p0b.isg_veri_p0b_yedek_20261114 to service_role;

-- Yedek de parola TAŞIMAZ: kopya alındıktan hemen sonra aynı transaction
-- içinde `sifre` alanları yedekten de çıkarılır. Böylece "temizlik" işlemi
-- ikinci bir düz metin parola deposu yaratmaz.
update isg_p0b.isg_veri_p0b_yedek_20261114 y
   set veri = jsonb_set(y.veri, '{kullanicilar}',
         (select coalesce(jsonb_agg(e - 'sifre'), '[]'::jsonb)
            from jsonb_array_elements(y.veri->'kullanicilar') e), false)
 where jsonb_typeof(y.veri->'kullanicilar') = 'array'
   and exists (select 1 from jsonb_array_elements(y.veri->'kullanicilar') e
                where e ? 'sifre');

-- ======================= 2) ÖLÇ, TEMİZLE, RAPORLA ========================
do $temizle$
declare
  satir_once int;
  kullanici_once int;
  etkilenen bigint;
  satir_sonra int;
  kullanici_sonra int;
begin
  -- 2.1 Ölçüm: kaç satırda kaç parola var? (Rapora bu sayı yazılır.)
  select count(*),
         coalesce(sum(jsonb_array_length(v.veri->'kullanicilar')), 0)
    into satir_once, kullanici_once
    from public.isg_veri v
   where jsonb_typeof(v.veri->'kullanicilar') = 'array'
     and exists (select 1 from jsonb_array_elements(v.veri->'kullanicilar') e
                  where e ? 'sifre');

  raise notice 'P0-B/b ÖLÇÜM: sifre taşıyan satır = %, bu satırlardaki kullanıcı = %',
    satir_once, kullanici_once;

  if satir_once = 0 then
    raise notice 'P0-B/b: temizlenecek düz metin parola YOK; betik veri değiştirmeden biter.';
    return;
  end if;

  -- 2.2 Temizlik: yalnız `sifre` anahtarı düşer, diğer tüm alanlar korunur.
  update public.isg_veri v
     set veri = jsonb_set(
           v.veri,
           '{kullanicilar}',
           (select coalesce(jsonb_agg(e - 'sifre'), '[]'::jsonb)
              from jsonb_array_elements(v.veri->'kullanicilar') e),
           false)
   where jsonb_typeof(v.veri->'kullanicilar') = 'array'
     and exists (select 1 from jsonb_array_elements(v.veri->'kullanicilar') e
                  where e ? 'sifre');

  get diagnostics etkilenen = row_count;
  raise notice 'P0-B/b: temizlenen satır = %', etkilenen;

  -- 2.3 Bütünlük: kullanıcı SAYISI değişmemeli (alan silinir, kişi silinmez).
  select count(*),
         coalesce(sum(jsonb_array_length(v.veri->'kullanicilar')), 0)
    into satir_sonra, kullanici_sonra
    from public.isg_veri v
   where jsonb_typeof(v.veri->'kullanicilar') = 'array';

  if kullanici_sonra < kullanici_once then
    raise exception
      'P0-B/b BAŞARISIZ: kullanıcı sayısı düştü (% -> %); işlem geri alındı',
      kullanici_once, kullanici_sonra
      using errcode = '22000';
  end if;

  raise notice 'P0-B/b: kullanıcı sayısı korundu (% -> %)', kullanici_once, kullanici_sonra;
end
$temizle$;


-- ======================= 3) DOĞRULAMA KAPISI ==============================
do $kapi$
declare
  kalan int;
  bilinmeyen int;
begin
  -- 3.1 Canlı gövdede kullanıcı parolası kaldı mı? (beklenen: 0)
  select count(*) into kalan
    from public.isg_veri v
   where jsonb_typeof(v.veri->'kullanicilar') = 'array'
     and exists (select 1 from jsonb_array_elements(v.veri->'kullanicilar') e
                  where e ? 'sifre');
  if kalan > 0 then
    raise exception 'P0-B/b BAŞARISIZ: % canlı satırda hâlâ `sifre` var', kalan
      using errcode = '22000', hint = 'UPDATE süzgeci eşleşmedi; elle inceleyin.';
  end if;

  -- 3.2 Yedek kopya da parola taşımamalı. (Yedek bir "ikinci sızıntı" olmasın.)
  select count(*) into kalan
    from isg_p0b.isg_veri_p0b_yedek_20261114 y
   where jsonb_typeof(y.veri->'kullanicilar') = 'array'
     and exists (select 1 from jsonb_array_elements(y.veri->'kullanicilar') e
                  where e ? 'sifre');
  if kalan > 0 then
    raise exception 'P0-B/b BAŞARISIZ: yedek tabloda % satırda `sifre` var', kalan
      using errcode = '22000';
  end if;

  -- 3.3 `kullanicilar` DIŞINDA kalan `sifre` anahtarları: OTOMATİK SİLİNMEZ
  --     (bilinmeyen alanı silmek veri kaybıdır). Operatöre bildirilir.
  select count(*) into bilinmeyen
    from public.isg_veri v
   where jsonb_path_exists(v.veri, '$.**.sifre');
  if bilinmeyen > 0 then
    raise warning
      'P0-B/b UYARI: % satırda `kullanicilar` dışında `sifre` anahtarı var; elle inceleyin (betik dokunmadı).',
      bilinmeyen;
  end if;

  raise notice 'P0-B/b DOĞRULANDI: canlı ve yedek gövdede kullanıcı parolası yok.';
end
$kapi$;

commit;

-- ======================= 4) UYGULAMA SONRASI KONTROL (yorum) ==============
--   -- 4.1 Parola kalmadı mı? (beklenen: 0)
--   select count(*) from public.isg_veri v
--    where jsonb_typeof(v.veri->'kullanicilar') = 'array'
--      and exists (select 1 from jsonb_array_elements(v.veri->'kullanicilar') e
--                   where e ? 'sifre');
--
--   -- 4.2 Kullanıcı listesi bozulmadı mı? (beklenen: aynı kişi sayısı)
--   select jsonb_array_length(veri->'kullanicilar') as kisi,
--          veri->'kullanicilar'->0 as ilk_kullanici
--     from public.isg_veri;
--
--   -- 4.3 Anon bu yedeğe erişemiyor mu? (beklenen: 0 / false)
--   select has_table_privilege('anon',
--            'isg_p0b.isg_veri_p0b_yedek_20261114', 'SELECT');
--
--   -- 4.4 Gövde boyutu düştü mü? (bilgi)
--   select pg_column_size(veri) as bayt from public.isg_veri;
--
-- ======================= 5) GERİ ALMA (rollback) ==========================
-- DİKKAT: yedek, parolalar ÇIKARILARAK alındığı için geri yükleme parolaları
-- GERİ GETİRMEZ. Bu bilinçlidir; amaç düz metin parolayı yok etmektir.
-- Yedek yalnızca "yanlışlıkla başka bir alan bozuldu" senaryosu içindir.
-- Aşağıdaki ifade PK kolonuna bağlıdır; kolon adını şemadan doğrulayın
-- (isg_veri tek satırlık oda tablosudur; `oda` süzgeci güvenli varsayımdır).
--
--   update public.isg_veri v
--      set veri = y.veri
--     from isg_p0b.isg_veri_p0b_yedek_20261114 y
--    where v.oda = y.oda;
--
-- Tüm betiği geri alma (veri + yedek şeması):
--
--   drop schema if exists isg_p0b cascade;
--
-- ======================= 6) YEDEK ÖMRÜ VE TEMİZLİK ========================
--   1) Yedek tablosu 90 GÜN tutulur, sonra düşürülür:
--        drop table if exists isg_p0b.isg_veri_p0b_yedek_20261114;
--        drop schema if exists isg_p0b;   -- başka nesne yoksa
--   2) Yedek `public` dışında olduğu ve anon/authenticated yetkisi kaldırıldığı
--      için PostgREST yüzeyinde GÖRÜNMEZ. Yine de Supabase panelinden
--      `isg_p0b` şemasının "Exposed schemas" listesinde OLMADIĞI doğrulanmalı.
--   3) Yedekte `sifre` yoktur; ancak kişisel veri (ad, e-posta) vardır.
--      Erişim yalnız service_role'dadır; panel erişimi olan herkes görebilir.

