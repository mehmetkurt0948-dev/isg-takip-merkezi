-- FAZ-3.5 / B-1 — başlık, "Canlı uygulama kaydı" ile tutarlı hâle getirildi.
-- UYGULANDI: 20.12.2026 canlıya uygulandı; 21.12.2026 katalog sorgusu ile
-- doğrulandı (canlı pilot Supabase projesi, `information_schema` denetimi).
-- Yalnızca pilot proje içindir; başka bir veritabanında çalıştırmadan önce
-- bağımsız inceleme ve kullanıcı onayı gerekir. Dosya idempotenttir.
--
-- İSG Takip Merkezi — P0-B.5 / 06: `isg_denetim_iz.modul` ve `isg_denetim_iz.tur`
-- sütunları (FAZ-1 · onaylı karar #2)
--
-- NEDEN AYRI DOSYA: `01`–`05` dosyaları canlı DB'de çalıştırılmıştır ve
-- DEĞİŞTİRİLMEZ. Bu ek idempotenttir: iki kez çalıştırılabilir, mevcut
-- satırları bozmaz (`add column if not exists`, varsayılan NULL).
--
-- İstemci tarafında denetim kaydı `tur` alanını (yetki.js oturum/denetim
-- kayıtları), onay talebi kaydı ise `modul` alanını (yetki.js `SAYFA_ESLEME`)
-- taşır. `03` dosyasındaki P0-B.5 notu bu iki sütunun bilinçli olarak
-- eklenmediğini söylüyordu; onaylı karar #2 ile bu not bu dosyayla kapatılır.
--
-- SINIRLAR (bilinçli):
--   · Sütunlar NULLABLE'dir: `03` ile oluşmuş mevcut satırlarda değer yoktur,
--     geriye dönük doldurma yapılmaz (uydurma değer yazılmaz).
--   · CHECK kısıtı (uzunluk/desen) bu dosyanın kapsamında DEĞİLDİR; eklenmesi
--     ayrı bir karardır. `islem` sütunundaki desen/uzunluk denetimi (03 §3)
--     değişmeden yürürlükte kalır.
--   · Ham PII ve sağlık içeriği kuralı (YE-108/YE-109) `ozet`/`islem` için
--     olduğu gibi geçerlidir; yeni sütunlara ham kimlik/sağlık verisi yazılmaz.
--   · `01` §4.1/§4.2 varsayılan yetki temizliği yeni sütunları etkilemez:
--     tablo düzeyi ayrıcalıklar sütunları kapsar, `anon`/`PUBLIC` erişimi
--     zaten kapalıdır.
--
-- Kapanış kapısı (fail-closed): iki sütun `information_schema.columns`
-- üzerinde `public.isg_denetim_iz` tablosunda ve `text` tipinde bulunmazsa
-- `raise exception` (42501) atılır ve transaction'ın tamamı geri alınır.

begin;

-- ======================= 1) SÜTUNLAR (idempotent) =========================
alter table public.isg_denetim_iz add column if not exists modul text;
alter table public.isg_denetim_iz add column if not exists tur text;

comment on column public.isg_denetim_iz.modul is
  'İsteğe bağlı modül adı (ör. panel, personel, saglik). Ham PII ve sağlık içeriği yazılmaz; NULL = belirtilmedi.';

comment on column public.isg_denetim_iz.tur is
  'İsteğe bağlı işlem türü (ör. giris, cikis, sifre, onay). Ham PII ve sağlık içeriği yazılmaz; NULL = belirtilmedi.';

-- ======================= 2) KAPANIŞ DOĞRULAMASI (fail-closed) =============
-- Sütun YOKSA ya da tipi `text` DEĞİLSE kurulum kanıtlanmaz: commit'e ulaşılmaz.
do $kapi$
declare
  eksik text;
begin
  select string_agg(beklenen.ad, ', ') into eksik
    from (values ('modul'), ('tur')) beklenen(ad)
   where not exists (
     select 1
       from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = 'isg_denetim_iz'
        and c.column_name = beklenen.ad
        and c.data_type = 'text'
   );

  if eksik is not null then
    raise exception 'P0-B.5/06 BAŞARISIZ: isg_denetim_iz üzerinde eksik/yanlış tipte sütun -> %', eksik
      using
        errcode = '42501',
        hint    = 'isg_denetim_iz tablosu 03 dosyasıyla oluşturulmuş olmalıdır; önce 01→05 sırası uygulanır.';
  end if;

  raise notice 'P0-B.5/06 DOĞRULANDI: isg_denetim_iz.modul ve isg_denetim_iz.tur sütunları yerinde (text, nullable).';
end
$kapi$;

commit;
