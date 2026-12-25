# P0-B.5 — Yeni BOŞ Supabase Projesi İçin Şema ve RLS Taslakları

> **DURUM: PİLOT PROJEDE UYGULANDI (`01`→`07`).**
> `01`–`05` canlı pilot Supabase projesinde (`ihvlgjdibgurtfmcxhbu`) daha önce
> uygulanmıştı; `06_denetim_iz_modul_tur.sql` ve `07_denetim_iz_yazma_kapsami.sql`
> aynı projede **20.12.2026**'da çalıştırıldı ve doğrulama **9/9 PASS** döndü
> (bkz. "Canlı uygulama kaydı"). Bu nedenle `01`–`07` dosyaları **DEĞİŞTİRİLMEZ**;
> düzeltme gerekirse yeni numaralı ek dosya (`08_*.sql`) eklenir.
> PROD projesine (`liosxpgtdbtpharkirmt`), eski GitHub Pages yayınına ve eski
> `supabase/migrations/*` geçmişine bu paketle dokunulmadı. `01`–`05`
> dosyalarının başındaki "TASLAK" ifadeleri ilk yazılış sözleşmesini anlatır;
> `06` ve `07` başlıkları ise uygulama tarihiyle birlikte "UYGULANDI" der;
> uygulama kaydı bu bölümdedir.

## Amaç ve kapsam

Hedef: `isgtakipmerkezi.com.tr` için açılacak **yepyeni, BOŞ** Supabase
projesinin çekirdek şeması, ayrı sağlık tabloları ve RLS politikaları.

**Eski veri taşıması YOKTUR.** Aşağıdakiler bilinçli olarak kapsam dışıdır:

- `sg2:` şifreli gövde migrasyonu (eski `localStorage` kasası taşınmaz),
- `20261115` eski düz metin parola temizliği (yeni projede parola sütunu yoktur),
- mevcut `supabase/migrations/*` dosyaları (DOKUNULMADI; eski projenin
  geçmişidir ve bu taslakların parçası değildir),
- mevcut `assets/js/bulut-kimlik.js` canlı bağlantısı (GitHub Pages dondurulmuş
  kalır; pilot çıktısı `tools/cf-sablon/bulut-kimlik.js` şablonundan üretilir).

## Dosyalar ve uygulama sırası

| Sıra | Dosya | Ne yapar |
|---|---|---|
| 1 | `01_anon_kapatma_ve_varsayilanlar.sql` | `anon` rolünün tablo/sequence/fonksiyon erişimini kapatır; `ALTER DEFAULT PRIVILEGES` ile sonradan oluşturulacak nesnelere de `anon`/`PUBLIC` yetkisi verilmesini engeller (YE-105 / YE-107 kök önlemi) |
| 2 | `02_cekirdek_tablolar.sql` | `isg_osgb`, `isg_isyeri`, `isg_uyelik`, `isg_uyelik_isyeri` (K-4'ün üç koşulu) |
| 3 | `03_saglik_ve_erisim_talepleri.sql` | `isg_saglik` (ayrı tablo, YE-103), `isg_saglik_erisim_talep` (YE-104), `isg_denetim_iz` (append-only) |
| 4 | `04_rls_politikalari.sql` | Tüm tablolarda `ENABLE` + `FORCE ROW LEVEL SECURITY`, `SECURITY DEFINER` yardımcılar ve K-01=C / K-02=A / K-03=A / K-4 politikaları |
| 5 | `05_dogrulama_sorgulari.sql` | **Salt okunur** doğrulama sorguları: kurulumu denetler, yetki değiştirmez, satır yazmaz (`begin transaction read only; ... rollback;`) |
| 6 | `06_denetim_iz_modul_tur.sql` | `isg_denetim_iz.modul` / `isg_denetim_iz.tur` sütunlarını ekler (`text`, NULLABLE, backfill yok; onaylı karar #2). CHECK kısıtı bilinçli olarak **yoktur** → "Kabul edilen riskler" R-2 |
| 7 | `07_denetim_iz_yazma_kapsami.sql` | `isg_denetim_yazabilir` **yazma** kapsamını okuma kapsamıyla eşitler: aktif üyelik + rol allowlist (`sistemYoneticisi`/`osgbMuduru`/`yonetici`) + kendi OSGB işyeri bağı (FAZ-1b · bulgu **O-2**) |

Her dosya kendi transaction'ı (`begin; ... commit;`) içindedir ve
idempotenttir (`if not exists`, `drop policy if exists`, `create or replace`).
`06` ve `07` **ek** dosyalardır: `01`–`05` canlı DB'de çalıştırıldığı için
değiştirilmez; düzeltme gerektiğinde yeni numaralı dosya eklenir (`04`
yeniden çalıştırılırsa `07`'nin sıkılaştırması geri alınır, `07` tekrar
uygulanmalıdır).
Yine de **önce boş bir test projesinde** denenmeden gerçek pilot projeye
uygulanmamalıdır. (Uygulandı — bkz. aşağıdaki "Canlı uygulama kaydı".)

**Taslaklar (uygulanmadı):** `08_rls_davranis_testi.sql` (RLS davranış testi
taslağı) ve `09_denetim_iz_check.sql` (aşağıdaki "Açık kararlar" **#3** / R-2
için CHECK kısıtı taslağı) pilot projeye **uygulanmamıştır**; ikisi de SQL
Editor'de salt okunur/deneme amaçlı çalıştırılacak taslaklardır.
`09` numarası bu dosyaya ayrıldığı için `HAZIR-SABLON-GIZLILIK-PLANI.md` §7.3'te
önerilen `09_sablon_ozel.sql` dosyası onaylanırsa **10** numarasını almalıdır.
`09_denetim_iz_check.sql` onaylanıp uygulandığında R-2 kapanır ve "Kabul edilen
riskler" tablosundaki R-2 satırı "KAPANDI" olarak güncellenmelidir.

## Canlı uygulama kaydı (pilot proje)

| Tarih | Proje | Uygulanan dosyalar | Sonuç |
|---|---|---|---|
| 20.12.2026 | `ihvlgjdibgurtfmcxhbu` (pilot/test, `eu-west-3`) | `06_denetim_iz_modul_tur.sql` + `07_denetim_iz_yazma_kapsami.sql` (`01`–`05` önceden uygulanmıştı) | **9/9 PASS** — `05_dogrulama_sorgulari.sql` 9 kontrolün tamamı PASS; iki dosyanın kapanış kapısı `raise exception` atmadı |

- **Kayıt kaynağı:** kullanıcı beyanı (FAZ-3.1 · 20.12.2026). Bu oturumda SQL
  Editor çıktısı yeniden üretilmedi; DB/Supabase bağlantısı kurulmadı. Kanıt
  olarak SQL Editor çıktısındaki `raise notice 'P0-B.5/06 DOĞRULANDI …'`,
  `'P0-B.5/O-2/07 DOĞRULANDI …'` satırları ve `05` sonucu (9 satır PASS)
  saklanmalıdır.
- **Yürürlükteki durum:** `isg_denetim_iz.modul` / `tur` sütunları `text`,
  NULLABLE (CHECK yok — R-2); denetim izi yazma kapsamı `07` ile okuma
  kapsamına eşitlendi (aktif üyelik + rol allowlist + kendi OSGB işyeri bağı).
- **Geri alma sınırı:** `04` yeniden çalıştırılırsa `07`'nin sıkılaştırması geri
  alınır; `07` tekrar uygulanmalıdır. `06` idempotenttir (`add column if not
  exists`), mevcut satırları bozmaz.
- **İstemci tarafı (FAZ-3.1 · OpenCode B-2/B-3):** `modul`/`tur` sütunlarında
  CHECK olmadığı için sınır istemcide uygulanır: `assets/js/bulut.js`
  `pilotDenetimIzKaydi` bu iki alanı kırpar, 64 karaktere indirger, kontrol
  karakterlerini reddeder ve `^[A-Za-z][A-Za-z0-9_.:/-]*$` desenine bağlar
  (yalnız dize kabul edilir; geçersiz değer alanı NULL bırakır, kaydı reddetmez);
  çağıranın gönderdiği `zaman` gövdeye hiç girmez (sunucu `default now()`).

## Karar eşlemesi

| Karar / bulgu | Bu taslaklarda karşılığı |
|---|---|
| **K-03 = A** | `isg_saglik` üzerinde `sistemYoneticisi` ve `osgbMuduru` için SELECT/INSERT/UPDATE/DELETE **her zaman FALSE** (`isg_k03_yasak` fonksiyonu tüm politikalarda `and not` ile öne alınır) |
| **K-02 = A** | Hekim **olmayan** `yonetici` için `isg_saglik` INSERT/UPDATE/DELETE FALSE; yalnız `nitelik='isyeriHekimi'` + geçerli belge (`belge_bitis is null or belge_bitis >= current_date`) + K-4 kapsamı olan hesap yazar/siler |
| **K-01 = C** | `isgUzmani` yalnız `isg_uzman_sinif_uygun(uzman_sinifi, tehlike_sinifi)` (A→az/tehlikeli/çok tehlikeli, B→az/tehlikeli, C→az) **ve** açık işyeri erişimi **ve** aktif görevlendirme varken `INSERT`/`UPDATE` yapabilir; `DELETE`/karar/dışa aktarma yapamaz |
| **K-4 (OSGB/işyeri izolasyonu)** | `isg_erisim_var(user, isyeri)` üç koşulun TAMAMINI arar: (1) aynı `osgb_id` ile aktif OSGB üyeliği, (2) `erisim_izni = true`, (3) `aktif_gorevlendirme = true` + tarih aralığı |
| **DSP** | `nitelik='dsp'` için `isg_saglik` INSERT/UPDATE/DELETE ve `isg_saglik_erisim_talep` kararı FALSE (ayrı kullanıcı onayı olmadan fail-closed) |
| **YE-103** | Sağlık verisi genel işyeri JSONB tablosuna karışmaz; `isg_saglik` ayrı tablodadır. Sabit XOR yerine Supabase/TLS + sunucu RLS kullanılır; uygulama katmanı şifreleme (AES-GCM vb.) ileride eklenebilir — tablo `icerik jsonb` alanı bunu engellemez |
| **YE-104** | `localStorage` sağlık erişim onayı yerine sunucu taraflı `isg_saglik_erisim_talep`; kendi talebini onaylamama hem CHECK hem RLS ile korunur |
| **YE-105 / YE-107** | `anon` rolü ve `PUBLIC` için tüm tablo/sequence/fonksiyon yetkileri geri alınır + `ALTER DEFAULT PRIVILEGES` |
| **YE-108 / YE-109** | `isg_denetim_iz` ham TC/anne adı/adres ve sağlık içeriği taşımaz; CHECK kısıtı 11 haneli kimlik numarası benzeri dizileri özet alanında reddeder |
| **FAZ-1 · karar #1 / #2** | Bilinçli olarak kapatılmayan iki karar "Kabul edilen riskler" bölümünde **R-1** (`osgbMuduru` dolaylı yetki yükseltmesi) ve **R-2** (`modul`/`tur` CHECK kısıtı yok) olarak kayıtlıdır; `modul`/`tur` sütunlarını `06`, denetim izi yazma kapsamını `07` uygular |

## Çalıştırma rolü, `service_role` ve `TRUNCATE` sınırı

- **Çalıştırma rolü `postgres` olmalıdır.** `01` içindeki `alter default privileges
  for role postgres in schema public ...` ifadeleri yalnız `postgres` rolünün
  **oluşturacağı** nesnelere uygulanır. Supabase SQL Editor ve `supabase db push`
  migration'ları `postgres` rolüyle çalışır; başka bir rolle (ör. `supabase_admin`
  veya elle açılmış bir rol) çalıştırılırsa bundan sonra oluşturulacak tablolar
  için varsayılan yetki temizliği devreye girmez. `01` §4.3 kapanış kapısı
  (P0-B.5b eşitlemesi) `pg_default_acl` kayıtlarını **rol bazında** denetler:
  `postgres` rolüne ait bir kayıt `anon`/`authenticated` içeriyorsa `raise
  exception` atılır; `postgres` dışı platform rollerine (ör. `supabase_admin`)
  ait kayıtlar yalnız `raise notice` (§4.3b) ile raporlanır ve değiştirilmez.
  Bu yüzden yanlış rolle çalıştırma §4.3'te `postgres` satırı adına kanıt
  üretmez. Uygulama öncesi `select current_user;` çıktısı `postgres` olmalı ve
  raporda belirtilmelidir.
- **`service_role` bu paketin konusu DEĞİLDİR ve bilinçli olarak dokunulmaz.**
  Supabase'te `service_role` `BYPASSRLS` taşır: RLS politikalarını ve `FORCE ROW
  LEVEL SECURITY` kapsamını atlar. Yeni tablolara Supabase'in varsayılan
  ayrıcalıkları üzerinden `service_role` erişimi korunur (01 bu rolü revoke
  etmez) — Supabase yönetim işlevleri buna dayanır. Sonuç: `service_role`
  anahtarı istemciye **asla** verilmez (bkz. kontrol listesi madde 10);
  yalnız sunucu tarafında (Edge Function vb.) tutulur. Bu anahtarın sızması
  tüm RLS garantisini kaldırır ve bu paketle çözülemez bir olaydır.
- **`TRUNCATE` RLS'e tabi DEĞİLDİR ve satır trigger'larını atlar.** Ekleme-yalnız
  (`isg_denetim_iz`) ve değişmezlik (`isg_saglik*`) garantileri yalnızca
  `TRUNCATE`/`REFERENCES`/`TRIGGER` yetkilerinin istemci rollerinde
  **bulunmamasıyla** korunur. `01` §4.1 kapanış kapısı `anon` için bu üç yetkiyi
  de denetler; `04` §8.1 (1a) `anon`, (1a-2) `authenticated` için aynı denetimi
  tekrarlar. `postgres` (tablo sahibi) ve `service_role` için `TRUNCATE` kapalı
  değildir; bu, veritabanı yöneticisinin bakım yetkisidir ve kabul edilen
  sınırdır (kötüye kullanımı denetim izi dışında bir DBA olayıdır).

## Manuel kabul kontrol listesi (pilot öncesi)

1. [ ] Yeni ve BOŞ Supabase projesi açıldı (eski projeyle hiçbir bağlantısı yok).
2. [ ] `01`→`04` sırasıyla önce **geçici test projesinde** çalıştırıldı; hata yok.
    - [ ] Çalıştırmadan önce `select current_user;` → `postgres` (bkz. "Çalıştırma
          rolü, `service_role` ve `TRUNCATE` sınırı").
    - [ ] Dört dosyanın da sonunda `raise notice 'P0-B.5/0N DOĞRULANDI/KAPANIŞ ...'`
          satırı görüldü; `raise exception` alınmadı.
    - [ ] Ek dosyalar da aynı sırayla uygulandı: `06` → `07` (`05` yalnız
          doğrulama içindir, kurulum yapmaz). `raise notice 'P0-B.5/06 ...'` ve
          `'P0-B.5/O-2/07 DOĞRULANDI ...'` satırları görüldü.
    - [ ] `isg_denetim_iz` üzerinde `authenticated` ile `truncate` **reddedildi**
          (`permission denied for table isg_denetim_iz`).

3. [ ] Test projesinde: `anon` anahtarıyla `select * from public.isg_saglik;`
       **0 satır** veya `permission denied` döndürüyor.
4. [ ] Test projesinde: `sistemYoneticisi` ve `osgbMuduru` üyeliğiyle
       `isg_saglik` SELECT **0 satır** (K-03=A).
5. [ ] Test projesinde: niteliksiz `yonetici` üyeliğiyle `isg_saglik` INSERT
       reddediliyor (K-02=A).
6. [ ] Test projesinde: `isgUzmani` A sınıfı → `cok_tehlikeli` işyerinde
       INSERT/UPDATE izinli; `C` sınıfı → `tehlikeli` işyerinde reddediliyor (K-01=C).
7. [ ] Test projesinde: başka OSGB'nin işyerine erişim reddediliyor (K-4).
8. [ ] Test projesinde: `isg_denetim_iz` üzerinde UPDATE/DELETE trigger ile
       reddediliyor (append-only).
9. [ ] Kullanıcı kendi `isg_uyelik` satırında `rol`/`nitelik`/`uzman_sinifi`/
       `belge_bitis` alanını değiştirmeye çalışınca trigger reddediyor.
10. [ ] Gerçek pilot projede uygulama YALNIZ kullanıcı onayıyla ve
        `tools/yayin-hazirla.js --profil cloudflare` çıktısıyla yapıldı;
        `tools/cf-sablon/bulut-kimlik.js` içine gerçek URL + publishable anahtar
        + oda kodu yazıldı (`service_role` ASLA yazılmaz).
11. [ ] Cloudflare Access kuralları yalnız pilot ekibe açıldı; `X-Robots-Tag:
        noindex` başlığı canlıda doğrulandı.
12. [ ] HSTS `max-age=300` canlıda görüldü; `preload` YOK. Pilot test sonrası
        `max-age` kademeli artırılacak.
13. [ ] Test projesinde (`07` sonrası): `yetkili` / `goruntuleyici` / `isgUzmani`
        / `dsp` üyeliğiyle `isg_denetim_iz` INSERT **reddediliyor** (bulgu **O-2**);
        `osgbMuduru` yalnız kendi OSGB'sinin işyerine yazabiliyor, başka OSGB'nin
        işyerine yazma denemesi reddediliyor; `isyeri_id is null` kaydı yalnız
        `sistemYoneticisi` yazabiliyor.

## Kapanış kapıları (fail-closed)

Her dosya `commit`'e ulaşmadan önce kendi kanıt bloğunu çalıştırır; tek bir
eksikte `raise exception` (`42501`) atılır ve transaction'ın tamamı geri alınır.

| Dosya | Kapı | Ne kanıtlar |
|---|---|---|
| `01` | §4.1 | `public` şemasındaki **tüm** tablolarda `anon` için `SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER` yok |
| `01` | §4.2 / §4.2b | `anon` ve `PUBLIC` `public` şemasında `USAGE`/`CREATE` taşımaz |
| `01` | §4.3 / §4.3b | `postgres` rolüne ait `public` şeması varsayılan ayrıcalık kayıtlarında `anon`/`authenticated` kalmadı (`EXCEPTION`); `postgres` dışı platform rolü kayıtları yalnız `NOTICE` ile raporlanır |
| `02` | kapanış | kilit trigger'ları ve CHECK kısıtları yerinde |
| `03` | kapanış | değişmezlik trigger'ları yerinde, `isg_denetim_iz_degismez` INVOKER |
| `04` | §8.1 (1a)/(1a-2)/(1b) | `anon` hiçbir `isg_*` tablosunda yetkisiz (üç RLS-dışı yetki dâhil), `authenticated` yalnız DML, `isg_*` fonksiyonlarında `PUBLIC` EXECUTE yok |
| `04` | §8.1 (2)/(3) | tüm `isg_*` tablolarında RLS `ENABLE` + `FORCE`; trigger fonksiyonlarına istemci EXECUTE yok |
| `04` | §8.1 (4a) | `isg_denetim_iz_degismez` `SECURITY DEFINER` değil |
| `04` | §8.1 (4b) | 13 kritik politika beklenen yardımcıyı **doğru konumda** (`using` / `with check`) çağırıyor |
| `04` | §8.1 (4c) | iki kilit trigger'ı yerinde, eski `osgbMuduru` trigger'ı yok |
| `04` | §8.1 (4d) | K-03 karar zinciri kopuk değil: 6 sağlık yardımcısının gövdesi `isg_k03_yasak` çağırıyor |
| `06` | kapanış | `public.isg_denetim_iz` üzerinde `modul` ve `tur` sütunları `text` tipinde (NULLABLE) var; eksik/yanlış tipte sütunda `42501` |
| `07` | kapanış | `isg_denetim_yazabilir(uuid, uuid)` beklenen imzada, `SECURITY DEFINER`, sabit `search_path`; gövdesinde `aktif = true` + rol allowlist kanıtı var; EXECUTE yalnız `authenticated` (`PUBLIC`/`anon` kapalı); `isg_denetim_iz_insert` politikası bu yardımcıyı `with check` içinde çağırıyor |

## Bilinen sınırlar / açık notlar

- Bu dosyaların sözdizimi ve politika tutarlılığı ilk yazılışta yalnız gözden
  geçirme düzeyindeydi; `01`–`07` **canlı pilot projesinde** (`ihvlgjdibgurtfmcxhbu`)
  çalıştırıldı (`06`/`07`: 20.12.2026, **9/9 PASS**) — bkz. "Canlı uygulama kaydı".
  Bu oturumda DB bağlantısı kurulmadı; kayıt kullanıcı beyanına dayanır.
- `isg_saglik.personel_id` metin tipindedir: personel tablosu bu paketin
  kapsamında değildir (P0-B.5 kapsamı: OSGB/işyeri/üyelik + sağlık + erişim +
  denetim izi). Personel tablosu ayrı bir aşamada eklenmelidir.
- `isg_denetim_iz` yalnız ekleme yapılabilen bir izdir; silme/temizleme
  bilinçli olarak kapalıdır (saklama süresi politikası ayrı kararla belirlenir).
- Sağlık içeriğinin uygulama katmanında uçtan uca şifrelenmesi (YE-103 notu)
  bu taslakta YOKTUR; TLS + RLS + yetki ayrımı sağlanmıştır.
- Uygulama istemcisi bu şemaya **kısmen** bağlanmıştır: FAZ-2 ile
  `ISG.bulut.pilot` (`assets/js/bulut.js`) 7 pilot tabloya Bearer
  `<access_token>` ile ilk okuma/yazma köprüsünü sağlar; yerel depo ↔ pilot
  tablo eşlemesi FAZ-3 işidir. Eski GitHub Pages yayını (eski tek satırlık JSONB
  `isg_veri` modeli) değişmedi; pilot modda o yol kapalıdır.
- `isg_denetim_iz` üzerinde `modul` / `tur` sütunları **`03`'te bilinçli olarak
  yoktu** (bkz. `03` P0-B.5 notu: modül/işlem türü `islem` ad alanının
  parçalarıdır). **Onaylı karar #2** ile `06_denetim_iz_modul_tur.sql` bu iki
  sütunu ekler (`text`, NULLABLE, backfill yok). `03` dosyası canlı DB'de
  çalıştırıldığı için DEĞİŞTİRİLMEDİ; o notu güncelleyen kayıt `06` dosyası ve
  bu satırdır. Sütunlarda uzunluk/desen CHECK kısıtı **yoktur** → bilinçli kabul
  edilen risk, bkz. aşağıdaki "Kabul edilen riskler" **R-2**.

## Kabul edilen riskler (kayıtlı)

Bu maddeler **bilinçli olarak kapatılmamıştır**; karar kaydı buradadır ve
gelecekteki bir turda ayrı onayla değiştirilebilir.

| # | Risk | Karar / kayıt | Sınırlayıcı önlem |
|---|---|---|---|
| R-1 | **`osgbMuduru` dolaylı ayrıcalık yükseltmesi**: `osgbMuduru` kendi `isg_uyelik` satırını yazamaz (02 §5 kilit trigger'ları hedef OSGB'de **aktif `sistemYoneticisi`** ister), ancak OSGB'de tek yönetici varsa ya da `sistemYoneticisi` hesabı ele geçirilirse dolaylı yolla (yönetici hesabı üzerinden atama) nitelik kazanabilir. RLS ve trigger'lar `rol`/`nitelik` alanının **güvenilir** olduğunu varsayar. | **KABUL EDİLDİ** — FAZ-1 · onaylı **karar #1** (`FAZ-1-AUTH-KAPANIS.md` §1). Alternatif (nitelik atamasını yalnız `sistemYoneticisi`e bırakmak) ayrı ürün kararıdır ve **UYGULANMADI**. | 02 §5 kilit trigger'ları + `isg_uyelik` RLS yürürlükte: `osgbMuduru` kendi satırını yazamaz; değişiklik yalnız aynı OSGB'nin aktif `sistemYoneticisi` hesabı üzerinden yapılabilir. |
| R-2 | **`isg_denetim_iz.modul` / `tur` sütunlarında CHECK kısıtı yoktur**: `06` sütunları `text` olarak ekler; uzunluk/desen kısıtı eklenmediği için bu iki alana sınırsız uzunlukta serbest metin yazılabilir (yanlış sınıflandırma, dışa aktarımda gürültü, PII riski uygulama katmanına kayar). | **KABUL EDİLDİ** — FAZ-1 · onaylı **karar #2**'nin bilinçli sınırı; kayıt bu satırdır (`FAZ-1-AUTH-KAPANIS.md` §2). CHECK eklemek ayrı bir şema kararıdır (FAZ-1b · bulgu **D-2** kaydı). | `islem` sütunundaki uzunluk + karakter deseni + 11 haneli kimlik numarası benzeri dizileri reddeden CHECK'ler (03 §3) değişmeden yürürlükte; `ozet`/`islem` için ham PII ve sağlık içeriği yasağı (YE-108/YE-109) geçerli; yazma kapsamı `07` ile daraltıldı (`yetkili`/`goruntuleyici`/`isgUzmani`/`dsp` iz yazamaz) ve `modul`/`tur` sütunları `anon`/`PUBLIC` erişimine kapalıdır. FAZ-3.1'den (OpenCode **B-2**) sonra istemci de sınır koyar: `assets/js/bulut.js` `pilotDenetimIzKaydi` bu iki alanı kırpar, 64 karaktere indirger, kontrol karakterlerini (`U+0000–U+001F`, `U+007F`) reddeder ve `^[A-Za-z][A-Za-z0-9_.:/-]*$` desenine bağlar; uymayan değer hiç yazılmaz (NULL kalır). Bu **istemci** sınırıdır, şema kısıtı değildir — R-2 şema açısından açık kalır. |

## Açık kararlar (kullanıcı onayı bekleyen)

1. **Personel tablosu**: `isg_saglik.personel_id` metin tipindedir; `isg_personel`
   tablosu ve dış anahtar bu paketin kapsamında değildir.
2. **`service_role` kullanımı**: bu taslaklar `service_role` yetkilerine
   dokunmaz; sunucu tarafı işlev ihtiyacı doğarsa ayrı bir inceleme gerekir.
3. **`isg_denetim_iz.modul` / `tur` için CHECK kısıtı** (R-2): eklenmesi istenirse
   `08_*.sql` gibi yeni bir ek dosyayla, uzunluk + karakter deseni + ham PII
   yasağı gözetilerek ve mevcut NULL satırlarla uyumlu biçimde yapılmalıdır.
   Bu karar açıkken sınır istemcide uygulanır (FAZ-3.1 · OpenCode **B-2**):
   trim + en çok 64 karakter + kontrol karakteri reddi + `^[A-Za-z][A-Za-z0-9_.:/-]*$`
   deseni; `zaman` alanı istemci beyaz listesinde yoktur, sunucu `default now()`
   kullanır (OpenCode **B-3**). Bu karar için hazırlanan taslak
   `09_denetim_iz_check.sql`'dir (**uygulanmadı**; numara kayması için bkz.
   "Dosyalar ve uygulama sırası" → Taslaklar).
4. **Hesap düzeyi (`isyeri_id is null`) iz kaydı**: `07` sonrası bu kayıtları
   yalnız `sistemYoneticisi` yazabilir/okuyabilir. Başka roller için gerekiyorsa
   sunucu taraflı yazım (Edge Function / `service_role`) ayrı karardır.

