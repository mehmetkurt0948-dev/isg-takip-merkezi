# T1–T20 kayıt bazlı eşitleme sözleşmesi — test raporu

**Sürüm:** 2.30.0 · **Test dosyası:** `test/t1t20_senkron_test.js` ·
**Çalıştırma:** `node test/t1t20_senkron_test.js` (veya `npm run test:t1t20`)

## 1. Amaç

Uygulamanın iki cihaz arasında veri eşitleme kararını veren tek yer
`ISG.depo.birlestir(yerel, uzak)` fonksiyonudur. Bu test dosyası o sözleşmeyi
kayıt kayıt sabitler: hangi kayıt kazanır, silme bilgisi (mezar taşı) nasıl
uygulanır, `yerelFazla` / `uzakFazla` bayrakları ne zaman yanar, ayarlar hangi
kurala göre taşınır, mezar taşı ne zaman budanır.

Test ağ erişimini takar (`fetch` reddeder) ve yalnız yerel birleştirme
mantığını ölçer; bu yüzden Supabase/Tablet senaryolarından bağımsız, hızlı ve
deterministiktir. Sayfa `index.html` ile aynı script sırasıyla JSDOM içinde
yüklenir, böylece test gerçek üretim yükleme sırasını da doğrular.

## 2. Ölçülen sözleşme (kaynak: `assets/js/depo.js`)

| Kural | Kaynak |
| --- | --- |
| Kayıt seçimi: damgası yeni olan kazanır; damgalar eşitse **bulut kopyası** kazanır | `kayitSec` / `birlestir` |
| Silme: `senkron.silinen[kod]` mezar taşı, damgası kayıttan yeni değilse kaydı düşürür | `birlestir` |
| Bayraklar: birleşim özeti buluttan farklıysa `yerelFazla`, yerelden farklıysa `uzakFazla` | `birlestir` sonu |
| Ayarlar tek nesne olarak "en son değişen taraf" kuralıyla taşınır (alan düzeyi birleşme yok) | `senkronBirlestir` |
| Mezar taşı ömrü `MEZAR_OMRU_GUN = 120`; budama **yalnız `kaydet()`** sırasında | `depo.js:1331`, `mezarTaslariniBudat` |
| Birleşimde eşitlenen listeler `ESITLEME_ANAHTARLARI` (`saglikTakip` hariç) | `depo.js:1325` |

## 3. Kapsam ve sonuç

| # | Senaryo | Beklenen | Sonuç |
| --- | --- | --- | --- |
| T1 | İlk eşitleme: bulut boş, yerelde tek kayıt | Kayıt korunur, `yerelFazla=true` | PASS |
| T2 | Yeni cihaz: yerel boş, bulutta tek kayıt | Kayıt cihaza iner, `uzakFazla=true` | PASS |
| T3 | İki tarafta farklı çevrimdışı eklemeler | İki kayıt da birleşimde, iki bayrak true | PASS |
| T3b | Kalıcılık: `kaydet()` → localStorage → damga | Yazım bildirilir, kayıt damga alır | PASS |
| T4 | Aynı kimlik, bulut daha yeni | Bulut kopyası kazanır | PASS |
| T5 | Aynı kimlik, yerel daha yeni | Yerel kopya kazanır | PASS |
| T6 | Aynı kimlik, damgalar eşit | Bulut kopyası birebir kazanır | PASS |
| T7 | Bulutta silme (mezar taşı) | Yerel kayıt düşer, cihaz bulutla eşitlenir | PASS |
| T8 | Yerelde silme | Mezar taşı buluta yazılacak yenilik olur | PASS |
| T9 | Silinen kaydın daha yeni damgayla yeniden oluşturulması | Kayıt dirilir (yeni damga mezar taşını ezer) | PASS |
| T10 | Eşit damgada silme | Silme kazanır | PASS |
| T11 | Aynı kimlik, iki cihazda farklı içerik | Kopya çoğalmaz, tek kayıt kalır | PASS |
| T12 | Aynı işyerine iki cihazın eklediği farklı personel | İki kayıt da korunur | PASS |
| T13 | Mükerrer kimlik (bozuk veri) | Yerel tarafta tekilleşir; **bulut tarafı olduğu gibi taşınır** (açık) | PASS |
| T14 | Kimliksiz kayıt | **Yerel kimliksiz kopya düşer**, bulut kopyası korunur (açık) | PASS |
| T15 | Alan düzeyi birleşme | Yok: kayıt bütün olarak kazanır, diğer alanlar ezilir (açık) | PASS |
| T16 | Ayar çakışması | En yeni ayar bloğu bütün olarak kazanır | PASS |
| T17 | Ayar damgası eşit | Bulut ayarı kazanır | PASS |
| T18 | Eşit veri | İki bayrak da `false` (idempotent) | PASS |
| T19 | Yalnız mezar taşı farkı | Silme senkronlanır, ikinci tur sessizleşir | PASS |
| T20 | Mezar taşı ömrü | 121 gün budanır, 119 gün kalır; birleşim yaşa bakmaz | PASS |

**Sonuç: 48 PASS, 0 FAIL, EXIT=0.**

## 4. Bilinen açıklar (test içinde sabitlendi, düzeltilmedi)

1. **Bulut tarafında mükerrer kimlik birleştirilmiyor** (T13): yerel liste
   tekilleştirilirken `uzak` tarafındaki çift kayıt olduğu gibi sonuca taşınır.
   Bozuk veri buluta bir kez yazıldıysa cihazlar arasında çoğalmaya devam eder.
2. **Kimliksiz kayıt yerelde düşürülüyor** (T14): `id` taşımayan kayıt
   eşleşme anahtarı üretemediği için birleşimde kaybolur; kullanıcı verisi
   sessizce kaybolabilir.
3. **Alan düzeyi birleşme yok** (T15): iki cihaz aynı kaydın farklı alanlarını
   düzenlerse kayıt bütün olarak kazanır, diğer cihazın alan değişikliği ezilir.
   Aynı durum ayar nesnesi için de geçerlidir (T16).
4. **Budama sonrası silme bilgisi kaybolur** (T20 sınır testi): mezar taşı 120
   günü geçince yalnız `kaydet()` sırasında budanır; birleşim yaşa bakmadığı için
   budanmamış eski bir mezar taşı silmeyi sürdürür, budandıktan sonra ise silme
   bilgisi tamamen düşer. Bundan sonra eski kaydı elinde tutan bir cihaz/yedek
   kaydı yeniden yazarsa bulut bunu geçerli değişiklik olarak kabul eder —
   yani silinen kayıt geri gelebilir. Test bu sınırı sabitler, "doğru davranış"
   iddiasında bulunmaz.

## 5. Zincir durumu

| Komut | Sonuç |
| --- | --- |
| `node test/senkrontest.js` | 275 PASS, 0 FAIL, EXIT=0 |
| `node test/dinamik_yetki_test.js` | 109/109 PASS, EXIT=0 |
| `node test/t1t20_senkron_test.js` | 48 PASS, 0 FAIL, EXIT=0 |
| `npm test` (tam zincir) | EXIT=0 |
| `node tools/varlik-surum.js --denetle` | Varlık sürümleri güncel, EXIT=0 |

Yeni test, `npm test` zincirinde `senkrontest.js`'ten hemen sonra koşar; global
depoyu kullanan T3b/T20 davranış kontrolleri dosyanın sonundadır.

## 6. Sürüm hizalaması

`package.json` sürümü `2.29.0` → **`2.30.0`** yükseltildi. Böylece
`test/DINAMIK-YETKI-RAPORU.md` içinde beyan edilen 2.30.0 sürümü ile paket
sürümü aynı hâle geldi (`varlik-surum --denetle` temiz).
