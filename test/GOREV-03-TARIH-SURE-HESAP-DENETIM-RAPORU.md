# GÖREV 03 — Tarih ve Süre Hesapları Salt Okunur Denetim Raporu

> Kapsam: ISO tarih üretimi/tüketimi, gün–yıl farkı, ay bazlı personel sayımı, eğitim ve
> belge geçerliliği, acil durum/risk planı yenileme vadeleri, plan takip tarihleri
> (gecikti / bugün / yaklaşan), iş kazası kayıp gün, Excel tarih dönüşümü ve aylık rapor
> anahtarları.
> Yöntem: uygulama dosyaları **değiştirilmedi**; `index.html:1224-1241` sırası izlenerek
> `assets/js/*.js` jsdom içine yüklendi (`bicim.js` → `varsayilan-veri.js` → `depo.js`;
> sayfadaki sırada `depo.js` `bicim.js`'ten önce gelir, fark yok çünkü `ISG.*` çağrı anında
> çözülüyor), yardımcı fonksiyonlar doğrudan çağrıldı.
> Saat dilimi `TZ=Europe/Istanbul` (UTC+03:00, DST yok) sabitlendi.
> Tarih: 2026-12-02 · Mod: salt okunur denetim (bulgu raporu, kod değişikliği yok)

---

## 1. Yöntem ve kanıt

| Araç | Ne ölçüyor |
|---|---|
| jsdom koşumu (`bicim.js` → `varsayilan-veri.js` → `depo.js`) | `yilEkle`, `gunFarki`, `tarihFarki`, `kazaKayipGun`, `kidemYil`, `ayAktifPersonel`, `egitimGecerlilik`, `planVade`, `tarihGecerliMi`, `bugunIso` |
| jsdom koşumu (`excel.js` tek başına) | `ISG.excel.tariheCevir` (metin, noktalı, eğik çizgili ve seri numara girdileri) |
| Statik izleme (`Select-String`) | `toISOString`, `setDate`/`setMonth`/`setFullYear`, `new Date(` çağrı yerleri; `tarihGecerliMi` kullanım haritası; `test/` içinde tarih yardımcılarına ait assert var mı |
| Ölçüm anı | Makine saati `2026-12-02T…+03:00` → rapordaki "bugün" **2026-12-02** |

Fikstür (koşum içinde üretildi, diske yazılmadı): `2026-02-28`, `2026-03-01`,
`2026-02-31` (geçersiz), `2026-04-30`, `2026-05-01` işe başlama tarihli personel;
`2024-02-29` ve `2026-02-31` tarihli eğitimler; `2026-12-xx` takip tarihli planlar.

---

## 2. Tarih yardımcılarının haritası

| Fonksiyon | Yer | Girdi doğrulaması | Takvim taşması | Notlar |
|---|---|---|---|---|
| `yilEkle(iso, yil)` | `varsayilan-veri.js:22-32` | yalnız "parça var mı" | **kırpılır** (`Math.min(gün, ayGünü)`) | Öğlen 12:00 çapası; 29 Şubat → 28 Şubat (doğru) |
| `tarihGecerliMi(iso)` | `depo.js:706-714` | **tam**: biçim + gerçek takvim | reddeder | Yalnız acil planda kullanılıyor (`depo.js:565, 856, 983`) |
| `tarihFarki(a, b)` | `depo.js:204-211` | yalnız regex | **sessizce normalize** | `Date.UTC` ile saf gün aritmetiği (saat dilimi güvenli) |
| `kazaKayipGun(kaza)` | `depo.js:214-220` | yok | yukarıdan miras | Tek gün → 1; ters aralık → 0 |
| `ayAktifPersonel(p, 'YYYY-MM')` | `depo.js:223-235` | ay anahtarı regex | `ay + '-31'` hilesi | Çıkış tarihi kavramı yok |
| `kidemYil(baş, tarih)` | `depo.js:246-253` | yalnız regex | ay-gün **sözlük** karşılaştırması | 29 Şubat'ta bir yıl eksik |
| `gunFarki(iso)` | `depo.js:393-401` | **yok** (`split` uzunluğu) | **sessizce normalize** | `planVade`, `egitimDurumu` buradan beslenir |
| `egitimGecerlilik(tur, sınıf, tarih)` | `depo.js:371-380` | yok | `yilEkle`'ye devreder | Bilinmeyen türde sessiz 2 yıl |
| `bugunIso()` | `bicim.js:33-38`, `depo.js:697-703` | — | — | Yerel saatten üretir (doğru) |
| `excel.tariheCevir` | `excel.js:520-535` | yalnız biçim | **sessizce normalize** | 1904 tarih sistemi desteği yok |

---

## 3. Bulgu özeti

| ID | Önem | Bulgu | Durum |
|---|---|---|---|
| **T-01** | **P1 — Ortak kök** | **Takvim dışı tarihler (`2026-02-31`, `2026-13-05`) sistemin her yerinde kabul ediliyor ve sessizce başka güne normalize ediliyor.** Doğru doğrulayıcı (`ISG.tarihGecerliMi`, `depo.js:706`) var ama **yalnız acil durum planı** yolunda çağrılıyor (`depo.js:565, 856, 983`). `gunFarki('2026-13-05')` → **+34 gün**; `gunFarki('2026-02-31')` → 2026-03-03'e kayar; `kidemYil`, `tarihFarki`, `yilEkle` aynı şekilde taşır. | Doğrulandı |
| **T-02** | **P1 — Veri girişi** | **Excel içe aktarma takvimi doğrulamıyor:** `tariheCevir('31.02.2026')` → `'2026-02-31'`, `tariheCevir('29.02.2025')` → `'2025-02-29'`. Sağlık (`saglik-takip.js:111`) ve toplu personel (`personel-toplu.js:129-139`) yalnız **biçim** denetliyor; geçersiz tarih depoya yazılıyor. 1904 tarih sistemli dosyalarda tüm tarihler ~4 yıl kayar (kodda `1904` hiç geçmiyor). | Doğrulandı |
| **T-03** | **P1 — Gün kayması** | **`toISOString().slice(0,10)` ile yerel gün üretimi:** `depo.js:2615` (plan tamamlanma tarihi) ve `depo.js:2742` (tespit doğrulama tarihi). TR 00:00–02:59 arasında işaretlenen kayıt **bir önceki güne** yazılır. Ölçüm: `TZ=Europe/Istanbul` altında `new Date('2026-01-05T00:30').toISOString().slice(0,10)` → **`2026-01-04`**. | Doğrulandı |
| **T-04** | P2 — Sınır denetimi | `gunFarki` girdiyi hiç doğrulamıyor (`depo.js:393-396`): biçim denetimi yok, taşma sessiz. Boş/`abc` → `null` (iyi), fakat `2026-13-05` bir tarih gibi işleniyor. `planVade` bu yüzden hatalı "geçti/kaldı" üretiyor. | Doğrulandı |
| **T-05** | P3 — Kıdem | `kidemYil` ay-gün karşılaştırmasını metin olarak yapıyor (`depo.js:251`): **2024-02-29 işe başlayan personel 2025-02-28 tarihli kazada 0 yıl** (beklenen 1). Etki yalnız 29 Şubat başlangıçlılarda ve bir günlük sınırla dar. | Doğrulandı |
| **T-06** | P2 — Aylık sayım | `ayAktifPersonel` (`depo.js:223-235`) `ay + '-31'` hilesiyle çalışıyor, **çıkış tarihi yok**: ayrılan personel geçmiş aylardan da tamamen düşüyor; işe başladığı ay tam ay sayılıyor; `2026-02-31` gibi geçersiz başlama tarihleri de sayılıyor. Aylık çalışma saati = kişi × 176 (`sayfalar-rapor.js:1755-1756`) doğrudan bu sayıya bağlı. | Doğrulandı |
| **T-07** | P2 — Kayıp gün | `kazaKayipGun` (`depo.js:214-220`): ters aralıkta (`bitiş < başlangıç`) **sessizce 0** döner, elle girilen `kayipGun` yok sayılır; "+1 dahil" kuralı kod dışında belgelenmemiş; gelecekteki istirahat tarihleri kabul edilir. | Doğrulandı |
| **T-08** | P2 — Sağlık | Sağlık kaydı tarihi yalnız `^\d{4}-\d{2}-\d{2}$` ile denetleniyor (`saglik-takip.js:104-115`): takvim dışı ve **ileri tarih** kabul. "Son muayene" seçimi sözlük sırasıyla (`sayfalar.js:737-750`) → 2027 tarihli kayıt bugünkü muayene gibi "son" olur. Tarih alanlarında `min`/`max` yok: `index.html`'de 16 `type="date"`, 0 sınır; üretici `sayfalar.js:593` de eklemiyor. | Doğrulandı |
| **T-09** | P2 — Plan vadesi | Toplu plan içe aktarma kaydı `takipTarihi: ''`, `gun: 0` ile üretiliyor (`plan-toplu.js:446-448`): Excel'den gelen planlar hiçbir zaman **gecikti / bugün / yaklaşan** olmuyor, panel ve sayaçlarda "Tarihsiz" kalıyor. | Doğrulandı |
| **T-10** | P3 — Onarım | `yilEkle` geçersiz tarihi **onarıyor**: `yilEkle('2026-02-31',1)` → `2027-02-28`, `yilEkle('2026-13-05',2)` → `2029-01-05`. `egitimTuru` bilinmeyen türde sessiz 2 yıl varsayıyor (`depo.js:367-369`). | Doğrulandı |
| **T-11** | P3 — Test boşluğu | `test/*.js` içinde `yilEkle`, `gunFarki`, `tarihFarki`, `kazaKayipGun`, `kidemYil`, `ayAktifPersonel`, `tariheCevir` için **tek bir assert yok**; tarih doğrulaması yalnız `tools/acil-tarih-dogrula.js` ile acil plan için koşuyor (`npm run test:acil`). | Doğrulandı |
| **T-12** | Bilgi | Tam zaman damgaları (`olusturma`, `guncelleme`, `sonGiris` …) `toISOString()` ile yazılıyor (`depo.js:1457, 1925, 2592, 3104, 3124, 3244`) — gün kesilmediği için kayma yok; ancak bu alanlardan **yerel gün** türetilirse T-03 ile aynı hata oluşur. `sayfalar.js:970` tam damgayı `slice(0,10)` ile gösterdiği için 00:00–02:59 arası yüklemeler "dün" görünür. | Bilgi |

---

## 4. Bulgu ayrıntıları

### T-01 — Takvim dışı tarihler her yerde kabul ediliyor (ortak kök)

`assets/js/depo.js:393-401`

```js
ISG.gunFarki = function (tarihIso) {
  if (!tarihIso) { return null; }
  var parca = String(tarihIso).split('-');
  if (parca.length !== 3) { return null; }          // 'abc' yakalanır, '2026-13-05' YAKALANMAZ
  var hedef = new Date(Number(parca[0]), Number(parca[1]) - 1, Number(parca[2]), 12, 0, 0, 0);
  var bugun = new Date();                            // yerel saat
  bugun.setHours(12, 0, 0, 0);
  return Math.round((hedef - bugun) / 86400000);
};
```

`Date` yapıcısı taşan değerleri **sessizce ileri sarar** (`31 Şubat` → `3 Mart`,
`13. ay` → sonraki yılın Ocak ayı). Ölçümler (`bugün = 2026-12-02`):

| Çağrı | Beklenen | Ölçülen sonuç |
|---|---|---|
| `gunFarki('2026-02-31')` | geçersiz → `null`/hata | **-274** → `planVade` "274 gün geçti" |
| `gunFarki('2026-13-05')` | geçersiz → `null`/hata | **+34** → "34 gün kaldı" (2027-01-05'e kaydı) |
| `tarihFarki('2026-02-31','2026-03-05')` | geçersiz | **2** (3 Mart'tan sayıldı) |
| `tarihGecerliMi('2026-02-31')` | `false` | `false` ✅ |

Doğru doğrulayıcı **zaten var** (`assets/js/depo.js:706-714`, öğlen çapası + alan
karşılaştırması ile gerçek takvim denetimi) ama yalnız üç yerde çağrılıyor:

| Çağrı yeri | Kapsam |
|---|---|
| `depo.js:565` (`acilPlanOzeti`) | acil plan tarih alanları okunurken `gecerli` işareti |
| `depo.js:856` (`uyeBelgeDurumu`) | ekip üyesi belge tarihi adayları süzülürken |
| `depo.js:983` (`acilPlanDogrula`) | kayıt öncesi hata üretimi |

Aynı denetim **yok olan** yollar: kaza (`istirahatBaslangic/Bitis`, `tarih`), eğitim
(`tarih`, `gecerlilik`), plan (`takipTarihi`, `tamamlanmaTarihi`), tespit
(`termin`, `dogrulama`), personel (`iseBaslama`, `kidemTarihi`), sağlık (`tarih`),
toplu personel ve Excel içe aktarma. Form girdileri `<input type="date">` olduğu için
takvim dışı değer tarayıcıda girilemez (ileri tarih engeli yok, bkz. T-08); risk
**içe aktarma, bulut birleşimi ve programatik yazma** yollarından gelir (Görev-02 B-04 ile
aynı kök).

### T-02 — Excel/içe aktarma tarihleri takvim denetiminden geçmiyor

`assets/js/excel.js:520-535` (yalnız biçim eşlemesi, `Date` ile takvim doğrulaması yok):

```js
var nokta = /^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/.exec(metin);
if (nokta) { return nokta[3] + '-' + ikiHane(nokta[2]) + '-' + ikiHane(nokta[1]); }
```

Ölçümler:

| Girdi | Dönen | Sorun |
|---|---|---|
| `'31.02.2026'` | `'2026-02-31'` | Takvimde yok; depoya aynen yazılır (T-01'i tetikler) |
| `'29.02.2025'` | `'2025-02-29'` | Artık yıl değil (2024/2028 olmalı) |
| `'5/1/2026'` | `'2026-01-05'` | `gün/ay` varsayımı; ABD biçimli dosyada **1 Mayıs** iken 5 Ocak olur, sessiz hata |
| `'13/05/2026'` | `'2026-05-13'` | Doğru (ay > 12 olduğu için sıra çakışmıyor) |
| `'46000'` (seri) | `'2025-12-09'` | Doğru (1899-12-30 epoch, UTC ile okunuyor) |
| `'19999'`, `'80001'` | `''` | `20000 < s < 80000` penceresi dışı sessizce boş (≈1954-10 öncesi / 2119-01 sonrası) |

Ayrıca **1904 tarih sistemi** (Mac Excel) desteği yok: dosyada `1904` hiç geçmiyor;
böyle bir dosyada tüm tarihler ~4 yıl 1 gün kayar ve hiçbir uyarı çıkmaz.
`personel-toplu.js:129-139` ve `saglik-toplu.js:164-176` de yalnız `^\d{4}-\d{2}-\d{2}$`
biçim denetimi yapıyor; `2026-02-31` bu testi **geçer**.

### T-03 — `toISOString()` ile üretilen "bugün" TR'de bir gün geri

`assets/js/depo.js:2615`

```js
plan.tamamlanmaTarihi = yeni === 'tamamlandi' ? new Date().toISOString().slice(0, 10) : null;
```

`assets/js/depo.js:2742`

```js
if (durum === 'kapali') { tespit.dogrulama = new Date().toISOString().slice(0, 10); }
```

`toISOString()` **UTC**'dir; TR (UTC+03:00) gece 00:00–02:59 arasında UTC hâlâ önceki
gündür. Ölçüm (`TZ=Europe/Istanbul`):

| Yerel an | `getDate()` ile gün | `toISOString().slice(0,10)` |
|---|---|---|
| `2026-01-05T00:30` | `2026-01-05` | **`2026-01-04`** ❌ |
| `2026-01-05T02:59` | `2026-01-05` | **`2026-01-04`** ❌ |
| `2026-01-05T03:00` | `2026-01-05` | `2026-01-05` ✅ |
| `2026-01-05T12:00` | `2026-01-05` | `2026-01-05` ✅ |

Etki: gece yarısından sonra "Tamamlandı" işaretlenen plan **dünkü** tarihi alır; aynı
gün "Bugün yapılmalı" gösterilen faaliyet bir sonraki açılışta "1 gün geçti" görünür,
aylık tamamlanma sayıları ve tespit kapanış raporları bir gün kayar. Doğru desen
kodun başka yerinde mevcut: `ISG.bugunIso()` (`depo.js:697-703`, `bicim.js:33-38`)
yerel alanları okuyor.

### T-04 — `gunFarki` biçim denetimi ve taşma koruması yok

`planVade` (`depo.js:489-496`) → `planDurumu` (`depo.js:503-512`) → panel sayaçları,
filtreler ve satır rengi **tek** `gunFarki` sonucuna bağlı. Girdi doğrulanmadığı için
geçersiz `takipTarihi` (Excel'den gelen `2026-02-31`, buluttan birleşen bozuk kayıt)
"274 gün geçti" gibi **makul görünen ama uydurma** bir vade üretir; kullanıcı bunu
düzeltmek için hiçbir uyarı görmez. `gunFarki('2026-1-5')` → `-331` (tek haneli ay/gün
kabul ediliyor; depo biçimi `YYYY-AA-GG` olduğu için bu da sessiz tutarsızlık).
Karşılaştırma: acil plan tarafı `tarihGecerliMi` + "bugünden ileri olamaz" + "yenileme <
hazırlanma olamaz" kurallarını `depo.js:980-994` içinde uyguluyor; plan tarafında
bunun karşılığı yok.

### T-05 — `kidemYil` 29 Şubat'ta bir yıl eksik sayıyor (dar etki)

`assets/js/depo.js:246-253`

```js
var yil = Number(bit.slice(0, 4)) - Number(bas.slice(0, 4));
if (bit.slice(5, 10) < bas.slice(5, 10)) { yil -= 1; }   // '02-28' < '02-29' → 1 yıl düşer
```

| Çağrı | Ölçülen | Değerlendirme |
|---|---|---|
| `kidemYil('2024-02-29','2025-02-28')` | **0** | Bir gün farkla "0–1 yıl" grubuna düşer |
| `kidemYil('2024-02-29','2026-03-01')` | 2 | Doğru |
| `kidemYil('2024-02-29','2026-02-28')` | 1 | Sınırda; 2 yıl – 1 gün = 1 (savunulabilir) |

Etki yalnız 29 Şubat'ta işe başlayan personel ve tam 28 Şubat tarihli kaza ile sınırlı;
kaza istatistiğindeki "0–1 yıl" yoğunluğunu bir kişi için bir gün boyunca şişirir.
Metin karşılaştırması ayrıca T-01'deki geçersiz tarihleri de sessizce kabul eder.

### T-06 — `ayAktifPersonel` çıkış tarihini bilmiyor, `-31` hilesi kullanıyor

`assets/js/depo.js:223-235`

```js
var aySonu = ay + '-31';                              // şubat/nisan için de '-31'
if (!kisi || kisi.durum === 'pasif') { return; }      // çıkış TARİHİ yok: geçmiş aylar da düşer
var bas = String(kisi.iseBaslama || '').slice(0, 10);
if (bas && bas > aySonu) { return; }
```

Fikstür: a `2026-02-28`, b `2026-03-01`, c `2026-02-31` (geçersiz), d `2026-05-01`,
e `2025-01-01` + `durum: 'pasif'`.

| Ay | Ölçülen | Beklenen | Not |
|---|---|---|---|
| `2026-01` | 0 | 0 | ✅ |
| `2026-02` | **2** | 1 | c geçersiz (`'2026-02-31' > '2026-02-31'` yanlış → süzülmüyor), b ise `03-01 > 02-31` doğru → süzülüyor |
| `2026-03` | 3 | 3 | ✅ |
| `2026-04` | 3 | 3 | ✅ |
| `2026-05` | **4** | 3 | c geçersiz olduğu hâlde sayıldı; d ayın 1'inde başladığı hâlde tam ay sayıldı |
| `2026-13` | **4** | 0 / hata | Ay anahtarı `^\d{4}-\d{2}$` testini geçiyor, "13. ay" kabul |

Beklenen sütunu iki kurala göre okunmalı: geçersiz tarihli kayıt (c) **hiç** sayılmaz,
işe başlama ayı ise **kısmi** sayılır (d).

Asıl kırılma **işe başlama ayı**: `2026-05-01` başlayan kişi Mayıs ayının tamamında
çalışmış gibi sayılıyor (ay içi gün oranı yok). `sayfalar-rapor.js:1755-1756` aylık
çalışma saatini `kişiSayisi * ISG.AYLIK_KISI_SAATI` (176, `depo.js:193`) ile hesapladığı
için bu tek kişi, tek ay için 176 saatlik fazla maruziyet demek. Çıkış tarihi alanı
olmadığı için `durum: 'pasif'` olan personel **geçmiş aylardan da** tamamen silinir —
geçmiş ay raporu sonradan yanlışlanır.

### T-07 — `kazaKayipGun` ters aralıkta ve elle girilen değerde sessiz

`assets/js/depo.js:214-220`

```js
var fark = ISG.tarihFarki(kaza.istirahatBaslangic, kaza.istirahatBitis);
if (fark !== null) { return Math.max(0, fark + 1); }   // +1: her iki gün dahil
return Math.max(0, Number(kaza.kayipGun) || 0);
```

| Girdi | Ölçülen | Değerlendirme |
|---|---|---|
| `2026-05-04` – `2026-05-04` | 1 | ✅ tek gün 1 |
| `2026-05-01` – `2026-05-03` | 3 | ✅ her iki uç dahil |
| `2026-05-10` – `2026-05-04` (ters) | **0** | Sessiz sıfır; kullanıcı hatası raporlanmıyor |
| `2026-02-31` – `2026-03-02` (geçersiz) | **0** | Takvim dışı tarih `tarihFarki`'ta taşıyor (31 Şubat → 3 Mart), sonuç negatife düşüp 0'a kırpılıyor (T-01 ile birleşik) |
| ters aralık + `kayipGun: 7` | **0** | Elle girilen 7 yok sayılıyor (iki alan da doluysa aralık kazanıyor) |
| `siddet: 'olum'` | 6000 | Sabit (`ISG.OLUM_KAYIP_GUN`) ✅ belgelenmiş |

`+1` (dahil etme) kuralı yalnız bu satırda; CSV/rapor açıklamalarında geçmiyor, SGK
bildiriminde "gün" tanımı farklıysa iki taraf bir gün ayrışır. Ayrıca istirahat
tarihleri için "gelecekte olamaz" veya "kaza tarihinden önce olamaz" denetimi yok.

### T-08 — Sağlık takibi: geçersiz ve ileri tarih kabul, "son muayene" sözlük sırasına emanet

`assets/js/saglik-takip.js:104-115`

```js
if (kayit.tarih && !/^\d{4}-\d{2}-\d{2}$/.test(String(kayit.tarih))) {
  hatalar.push('Tarih formatı YYYY-AA-GG olmalıdır.');
}
```

Yalnız **biçim**. `2026-02-31` bu testi geçer; `2099-05-05` da geçer (bugünden ileri
tarih kuralı yok). Toplu yükleme aynı açığı `saglik-toplu.js:164-176` → `tariheCevir`
üzerinden taşır. Form tarafında `index.html`'deki **16 tarih alanının hiçbirinde** `min`/`max`
özniteliği yok (ölçüm: 16 `type="date"`, 0 `min|max`); ayrıca alanları üreten ortak
şablon `sayfalar.js:593` ve rapor aralığı alanları `sayfalar-rapor.js:82-84` de
sınır özniteliği eklemiyor. Yani tarayıcı takvimi de bugünü sınırlamıyor.

"Son muayene" seçimi `assets/js/sayfalar.js:737-750`:

```js
zengin.sort(function (a, b) {
  return String(b.k.tarih || '').localeCompare(String(a.k.tarih || '')) || a.ad.localeCompare(b.ad, 'tr');
});
...
kayitlarKisi[kisiId].sort(function (a, b) { return String(b.tarih || '').localeCompare(String(a.tarih || '')); });
```

`sayfalar.js:761` rozet/durum bilgisini doğrudan `kayitlar[0]` üzerinden üretiyor
(`durum: kayitlar.length ? saglikOzet(kayitlar[0]) : { ad: 'MUAYENE YOK' }`). Sıralama
"saf metin" olduğu için `2027-06-01` tarihli bir kayıt (yanlışlıkla ileri tarih
girilmiş ya da Excel'den kaymış) **her zaman** en üste çıkar ve bugünkü muayene gibi
gösterilir; ölçüm: `['2026-02-28','2026-02-31','2027-06-01']` → seçilen `2027-06-01`.
Aynı kişinin geçmiş muayeneleri, "sevk/çalışma yasağı" geçmişi ve işyeri "Muayene yok"
sayacı bu seçime bağlı olduğu için tek bir bozuk satır, kişinin tüm sağlık durumunu
maskeleyebiliyor.

### T-09 — Toplu plan içe aktarma tarihsiz kayıt üretiyor

`assets/js/plan-toplu.js:446-448`

```js
ay: aylar.length ? aylar[0] : 0,
gun: 0,
durum: 'yapilacak',
takipTarihi: '',
```

`planVade` boş `takipTarihi` için `{ id: 'tarihsiz', ad: 'Takip tarihi belirlenmedi' }`
döner (`depo.js:491`) ve `planDurumu` gecikme kuralını uygulayamaz. Sonuç: Excel'den
aktarılan tüm faaliyetler panelde ve "gecikti/bugün/yaklaşan" sayaçlarında görünmez;
kullanıcı her satırı elle açıp tarih vermedikçe iş **hiç takip edilmez**. Yıl/ay
bilgisi (`yil`, `aylar[0]`) kayıtta olduğu hâlde takip tarihine dönüştürülmüyor —
"ay seçildi ama gün yok" durumu sessizce "tarihsiz" sayılıyor.

### T-10 — `yilEkle` geçersiz tarihi onarıyor, bilinmeyen eğitim türü sessiz 2 yıl

`assets/js/varsayilan-veri.js:22-32`, `assets/js/depo.js:367-380`

| Çağrı | Ölçülen | Değerlendirme |
|---|---|---|
| `yilEkle('2024-02-29', 1)` | `2025-02-28` | ✅ artık yıl kırpması doğru |
| `yilEkle('2026-12-31', 1)` | `2027-12-31` | ✅ yıl sonu taşması yok |
| `yilEkle('2026-02-31', 1)` | **`2027-02-28`** | Geçersiz girdi sessizce onarıldı (hata yok) |
| `yilEkle('2026-13-05', 2)` | **`2029-01-05`** | "13. ay" → 2028'in Ocak ayı kabul edildi; hedef yıl 2028 iken sonuç 2029 |
| `egitimGecerlilik('yok','tehlikeli','2026-01-10')` | `2028-01-10` | Tanımsız türde sessiz 2 yıl |
| `egitimGecerlilik('temel','az','2024-02-29')` | `2027-02-28` | ✅ 29 Şubat kırpması doğru |

`yilEkle`'nin artık yıl davranışı **doğru**; sorun yalnız girdi geçersizken "en yakın
geçerli güne kırpma" davranışının hata yerine sonuç üretmesi.

### T-11 — Test kapsamı yok

`test/*.js` (22 dosya) içinde `yilEkle`, `gunFarki`, `tarihFarki`, `kazaKayipGun`,
`kidemYil`, `ayAktifPersonel`, `tariheCevir` için **hiç** eşleşme yok (`Select-String`
sonucu boş). Tarih doğrulaması yalnız `tools/acil-tarih-dogrula.js` içinde ve yalnız
acil durum planı için koşuyor (`npm run test:acil`, ayrıca ana `npm test` zincirinde
`--sessiz` ile); o araç "takvimde olmayan tarih",
"ileri tarih", "ters sıra" ve "29 Şubat + yıl" senaryolarını **zaten** içeriyor —
yani doğru desen ve test dili mevcut, kapsamı dar.

### T-12 — Zaman damgaları (bilgi)

`toISOString()` ile yazılan tam damgalar (`depo.js` içinde 20 çağrı; örn. `1457, 1925,
2592, 3244, 3480`) gün kesilmediği için kaymaz ve UTC saklamak doğrudur. İki tuzak var: (a) bu damgalardan
**yerel gün** türetmek — `sayfalar.js:970` yükleme tarihini `String(...).slice(0, 10)`
ile gösteriyor, 00:00–02:59 arası yüklemeler "dün" görünür; (b) gün üretmek için
`new Date().toISOString().slice(0, 10)` kullanmak (T-03). Kural: "gün" gerekiyorsa
`ISG.bugunIso()` (`depo.js:697-703`, yerel alanlardan), "an" gerekiyorsa `toISOString()`.

---

## 5. Doğru çalışan noktalar (regresyon yok)

Bu başlıklar denetlendi ve **tasarlandığı gibi** çalışıyor; düzeltmelerde bozulmamalı:

| Alan | Kanıt | Durum |
|---|---|---|
| Gün farkı hesabı | `gunFarki` öğlen 12:00 çapası, `tarihFarki` sabit `Date.UTC` | Yaz saati (DST)/saat dilimi geçişlerinde gün kayması yok ✅ |
| Artık yıl kırpması | `yilEkle('2024-02-29',1)` → `2025-02-28` | ✅ |
| Yıl sonu taşması | `yilEkle('2026-12-31',1)` → `2027-12-31` | ✅ |
| Kayıp gün dahil etme | `2026-05-01`–`2026-05-03` → 3 | ✅ (dahil etme kuralı sabit) |
| Ölümlü kaza | `OLUM_KAYIP_GUN = 6000` tek noktada | ✅ |
| Excel seri numarası | `46000` → `2025-12-09` (UTC okuma) | ✅ epoch 1899-12-30 doğru |
| Acil plan tarih zinciri | `tarihGecerliMi` + ileri tarih + ters sıra + "sonraki yenileme" | ✅ referans uygulama |
| Sağlık toplu yükleme | yıl bloklu başlıklar, `tarih` zorunlu, okunamayan satır mesajlı | ✅ (takvim denetimi hariç) |
| Takvim doğrulayıcının kendisi | `tarihGecerliMi('2026-02-31')` → `false` | ✅ kullanılabilir hazır |
| Yerel "bugün" üreticisi | `ISG.bugunIso()` | ✅ hazır |
| Metin tarih sıralaması | `YYYY-AA-GG` sözlük sırası = kronolojik | ✅ biçim garanti edilirse doğru |
| Zaman damgaları | tam ISO, UTC | ✅ an bilgisi kayıpsız |

§4'teki bulguların hiçbiri bu davranışların **bozulması** değil; hepsi eksik girdi
denetimi veya tek noktada yanlış yöntem seçimi kaynaklı.

---

## 6. Öneriler (öncelik sırası)

### P1 — Tek tarih doğrulama kapısı (T-01, T-04, T-08, T-09)

1. `ISG.tarihGecerliMi` (`depo.js:706`) **tek** doğrulayıcı olsun; `gunFarki`,
   `tarihFarki`, `kidemYil`, `yilEkle`, `planVade` gibi tüketiciler geçersiz girdide
   `null` döndürsün (sessiz taşıma yok).
2. Kayıt yollarına (personel, eğitim, kaza, tespit, plan, sağlık, acil) ortak
   `tarihAlanlariniDogrula(kayit, alanlar)` yardımcısı eklensin:
   biçim → takvim → alan ilişkisi (`bitis >= baslangic`) → gelecek kısıtı (varsa).
3. Toplu yükleme (`personel-toplu.js`, `saglik-toplu.js`, plan/Excel aktarımı) satır
   bazında aynı kapıdan geçsin; geçmeyen satır **atlanmaz**, `hata` mesajıyla raporlanır.
4. `plan-toplu.js:446-448` (T-09) `yil` + `aylar[0]` bilgisinden `takipTarihi` üretsin
   (ayın ilk iş günü) ya da önizlemede "takip tarihi zorunlu" alanı olarak işaretlensin;
   `takipTarihi: ''` + `gun: 0` ile sessiz "tarihsiz" kayıt üretilmesin.

### P2 — "Bugün" kaynağını tekilleştir (T-03, T-12)

5. `depo.js:2615` ve `depo.js:2742` → `ISG.bugunIso()`.
6. `sayfalar.js:970` gibi tam damgadan gün gösteren yerlerde UTC yerine yerel gün
   üretilsin (`bicim.js`'e `ISG.zamanGunu(iso)` eklenebilir).
7. `npm run test:tarih` gibi bir kural testi: `toISOString().slice(0,10)` desenini
   `assets/js` altında arayıp yeni ihlalleri kırmızıya çevirsin.

### P2 — Excel/içe aktarma güvenliği (T-02)

8. `excel.tariheCevir` sonucu `tarihGecerliMi` ile doğrulansın; geçmezse `''` değil
   "geçersiz" işareti dönsün ki satır raporu anlamlı olsun.
9. `gün/ay` belirsizliği (`5/1/2026`) için kural netleşsin: ya yalnız `GG.AA.YYYY`
   kabul edilip `AA/GG/YYYY` reddedilsin, ya işyeri ayarı/locale eklensin.
10. `1904` tarih sistemi kontrolü: dosya özelliklerinden okunabildiği yerde offset
    uygulanmalı, okunamıyorsa içe aktarma sonunda "tarihler 4 yıl kaymış olabilir"
    uyarısı üretilmeli.

### P3 — Sayaç ve rapor semantiği (T-05, T-06, T-07, T-10)

11. `ayAktifPersonel` ayın **gerçek** son gününü hesaplasın (`new Date(yil, ay, 0)`),
    işe başlama/çıkış tarihine göre **gün oranı** döndürsün; personelde `cikisTarihi`
    alanı açılsın, `durum: 'pasif'` geçmiş ayları silmesin.
12. `kidemYil` ay-gün karşılaştırması yerine "son başlangıç yıl dönümü" hesabı
    kullansın; 29 Şubat doğumlular için kırpma kuralı belgelensin (28 Şubat).
13. `kazaKayipGun` ters aralıkta `null` döndürsün ve form `bitis >= baslangic`
    kuralını uygulasın; `kayipGun` ile aralık çeliştiğinde hangisinin kazandığı
    arayüzde yazsın.
14. `yilEkle` geçersiz girdide `''` döndürsün (onarmasın); `egitimTuru` bilinmeyen
    türde sessiz `2` yıl yerine "süre tanımsız" işareti üretsin (`depo.js:367-369`).

### P3 — Kapsam (T-11)

15. `test/` altına `tarih.test.js` eklenip §7'deki fikstürler doğrudan testlere
    taşınsın; `tools/acil-tarih-dogrula.js` içindeki kanıtlanmış senaryolar tüm
    modüller için genelleştirilsin.

---

## 7. Ek: yöntem, komutlar ve fikstürler

### 7.1 Ortam

| Bileşen | Değer |
|---|---|
| Node | `>= 22.22.2` (`package.json` → `engines`) |
| DOM | `jsdom ^30.1.3` (devDependency, `runScripts: 'outside-only'`) |
| Saat dilimi | `TZ=Europe/Istanbul` (UTC+03:00, sabit — 2016'dan beri DST yok) |
| Modül yükleme | `<script>` sırası: `bicim.js` → `varsayilan-veri.js` → `depo.js` (+ test edilen modül) |
| Referans "bugün" | `2026-12-02` |
| Kod değişikliği | **Yok** — denetim salt okuma |

### 7.2 Kullanılan harness

```powershell
$env:TZ='Europe/Istanbul'
node -e "const {JSDOM}=require('jsdom');const fs=require('fs');
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost/',runScripts:'outside-only'});
const w=dom.window;
['bicim.js','varsayilan-veri.js','depo.js'].forEach(f=>w.eval(fs.readFileSync('assets/js/'+f,'utf8')));
const I=w.ISG;
console.log(I.gunFarki('2026-02-31'));"
```

`excel.js` için aynı kalıp `['excel.js']` ile; `ISG.excel.tariheCevir` çağrılır.
`saat dilimi kanıtı` için `new Date('2026-01-05T00:30')` üzerinden `getDate()` ile
`toISOString().slice(0,10)` karşılaştırıldı.

### 7.3 Fikstürler

**Tarih yardımcıları**

| Girdi | Beklenen | Ölçülen | Bulgu |
|---|---|---|---|
| `tarihGecerliMi('2026-02-31')` | `false` | `false` | ✅ |
| `tarihGecerliMi('2024-02-29')` | `true` | `true` | ✅ |
| `gunFarki('2026-02-31')` | `null` | `-274` | T-01/T-04 |
| `gunFarki('2026-13-05')` | `null` | `34` | T-01/T-04 |
| `gunFarki('2026-1-5')` | `null` | `-331` | T-04 |
| `tarihFarki('2026-02-31','2026-03-05')` | `null` | `2` | T-01 |
| `yilEkle('2024-02-29',1)` | `2025-02-28` | `2025-02-28` | ✅ |
| `yilEkle('2026-02-31',1)` | hata | `2027-02-28` | T-10 |
| `yilEkle('2026-13-05',2)` | hata | `2029-01-05` | T-10 |
| `kidemYil('2024-02-29','2025-02-28')` | `1` | `0` | T-05 |
| `kidemYil('2024-02-29','2026-03-01')` | `2` | `2` | ✅ |

**Kaza / kayıp gün** (`bas`/`bit` = `kaza.istirahatBaslangic` / `kaza.istirahatBitis`)

| Girdi | Ölçülen | Bulgu |
|---|---|---|
| `{bas:'2026-05-04', bit:'2026-05-04'}` | `1` | ✅ |
| `{bas:'2026-05-01', bit:'2026-05-03'}` | `3` | ✅ |
| `{bas:'2026-05-10', bit:'2026-05-04'}` | `0` | T-07 |
| `{bas:'2026-02-31', bit:'2026-03-02'}` | `0` | T-07 + T-01 (taşma → 0) |
| `{…ters, kayipGun: 7}` | `0` | T-07 |
| `{siddet:'olum'}` | `6000` | ✅ |

**Aylık aktif personel** (`a 2026-02-28`, `b 2026-03-01`, `c 2026-02-31`, `d 2026-05-01`,
`e 2025-01-01/pasif`)

| Ay | Ölçülen | Beklenen\* | Bulgu |
|---|---|---|---|
| `2026-01` | `0` | `0` | ✅ |
| `2026-02` | `2` | `1` | T-06 + T-01 |
| `2026-03` | `3` | `3` | ✅ |
| `2026-04` | `3` | `3` | ✅ |
| `2026-05` | `4` | `3` | T-06 (c geçersiz sayıldı, d kısmi ay) |
| `2026-13` | `4` | hata | T-06 |

\* Beklenen değerler geçerli veri varsayımıyla: `c` geçersiz tarih olduğu için hiç
sayılmamalı; `d` 1 Mayıs'ta başladığı için "tam ay" değil "kısmi" sayılmalı.

**Excel tarih çevrimi** (`ISG.excel.tariheCevir`)

| Girdi | Çıktı | Bulgu |
|---|---|---|
| `'2026-1-5'` | `'2026-01-05'` | ✅ sıfır dolgu |
| `'13/05/2026'` | `'2026-05-13'` | ✅ |
| `'5/1/2026'` | `'2026-01-05'` | T-02 (belirsiz sıra) |
| `'31.02.2026'` | `'2026-02-31'` | T-02 → T-01 |
| `'29.02.2025'` | `'2025-02-29'` | T-02 |
| `46000` (sayı) | `'2025-12-09'` | ✅ |
| `'19999'` / `'80001'` | `''` | T-02 (sessiz boş) |
| `'abc'` / `''` | `''` | ✅ |

**Saat dilimi (T-03)**

| Yerel an | `getDate()` | `toISOString().slice(0,10)` |
|---|---|---|
| `2026-01-05T00:30` | `2026-01-05` | `2026-01-04` |
| `2026-01-05T02:59` | `2026-01-05` | `2026-01-04` |
| `2026-01-05T03:00` | `2026-01-05` | `2026-01-05` |
| `2026-01-05T12:00` | `2026-01-05` | `2026-01-05` |

### 7.4 Kullanılan arama/ölçüm komutları

```powershell
# test kapsamı: tarih yardımcıları testlerde geçiyor mu?  → 0 eşleşme
Select-String -Path test\*.js -Pattern 'gunFarki|tarihFarki|kazaKayipGun|kidemYil|ayAktifPersonel|yilEkle|tariheCevir|bugunIso'

# acil plan doğrulayıcısı bu yardımcıları kullanıyor mu?  → 5 eşleşme (referans desen)
Select-String -Path tools\acil-tarih-dogrula.js -Pattern 'gunFarki|tarihFarki|kazaKayipGun|kidemYil|ayAktifPersonel|yilEkle|tariheCevir|bugunIso|tarihGecerliMi'

# tarih alanlarında min/max var mı?  → 16 type="date", 0 min|max
(Select-String -Path index.html -Pattern 'type=.date' -AllMatches).Matches.Count
(Select-String -Path index.html -Pattern ' type=.date.[^>]*(min|max)=' -AllMatches).Matches.Count

# toISOString().slice(0,10) kullanımları
Select-String -Path assets\js\*.js -Pattern 'toISOString\(\)\.slice\(0, ?10\)'
```

### 7.5 Sınırlar (kapsam dışı)

- Tarayıcı davranışı (Chrome/Safari/Firefox `<input type="date">` farkları) test edilmedi;
  yalnız jsdom + Node ile hesap katmanı ölçüldü.
- Gerçek kullanıcı verisi (Supabase) okunmadı; bulut birleştirme (`senkron`) davranışı
  yalnız kod okumasıyla değerlendirildi.
- SGK/e‑Bildirge "iş günü" tanımı ile `kazaKayipGun` takvim günü kuralı karşılaştırması
  mevzuat incelemesi gerektirir; burada yalnız kod tutarlılığı denetlendi.
- Yaz saati geçişi Türkiye'de 2016'dan beri olmadığı için DST senaryosu yalnız kod
  mantığı düzeyinde (öğlen çapası) değerlendirildi.

### 7.6 Bulgu → dosya indeksi

| Bulgu | Birincil konum |
|---|---|
| T-01 | `assets/js/depo.js:393-401`, `:204-211`, `assets/js/excel.js:523-526` |
| T-02 | `assets/js/excel.js:520-535`, `assets/js/saglik-toplu.js:164-176`, `assets/js/personel-toplu.js:129-139` |
| T-03 | `assets/js/depo.js:2615`, `:2742` |
| T-04 | `assets/js/depo.js:489-512` |
| T-05 | `assets/js/depo.js:246-253` |
| T-06 | `assets/js/depo.js:193`, `:223-235`, `assets/js/sayfalar-rapor.js:1755-1756` |
| T-07 | `assets/js/depo.js:214-220` |
| T-08 | `assets/js/saglik-takip.js:104-115`, `assets/js/sayfalar.js:737-761` |
| T-09 | `assets/js/plan-toplu.js:446-448` |
| T-10 | `assets/js/varsayilan-veri.js:22-32`, `assets/js/depo.js:367-380` |
| T-11 | `test/*.js` (22 dosya), `tools/acil-tarih-dogrula.js` |
| T-12 | `assets/js/depo.js:697-703`, `assets/js/sayfalar.js:970` |

---

*Rapor sonu — Görev 03, salt okuma denetimi. Kod değişikliği yapılmadı.*
