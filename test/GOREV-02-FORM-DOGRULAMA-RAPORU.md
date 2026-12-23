# GÖREV 02 — Form Doğrulama Salt Okunur Denetim Raporu

> Kapsam: kayıt / düzenleme / silme formlarında zorunlu alan denetimi, boş–hatalı–aşırı
> uzun veri, tarih ve sayı biçimleri, çift tıklamayla mükerrer kayıt, hata mesajlarının
> gösterimi ve başarısız kayıtta veri korunumu.
> Yöntem: uygulama dosyaları **değiştirilmedi**; `index.html` + `assets/js/*.js`
> jsdom içinde üretim sırasıyla yüklendi ve formlar gerçek `submit` olayı ile
> gönderildi. Yetkilendirme katmanına dokunulmadı (ölçümler yönetici oturumuyla,
> yazma engelinin doğrulama sonuçlarını maskelememesi için).
> Tarih: 2026-12-02 · Mod: salt okunur denetim (bulgu raporu)

---

## 1. Yöntem ve kanıt araçları

| Araç | Yol | Ne ölçüyor |
|---|---|---|
| Ana koşum | `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev02-denetim.js` | 19 formun `novalidate`/`required`/`aria-*` durumu; personel, eğitim, işyeri, kullanıcı formlarında boş/hatalı/aşırı uzun değer; tarih–sayı aralıkları; çift gönderim; hata sonrası veri korunumu ve odak; dosya/plan/tespit/kaza/risk ekibi/ekip üyesi formları; acil plan tarih denetimi; sağlık kaydı model doğrulaması; depo katmanı uzunluk sınırı |
| Ek koşum | `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev02-ek-denetim.js` | Diyalog **açıkken** hatalı kayıt davranışı, boş sayı alanı, aynı sicil, toplu yükleme mükerrer denetimi (karşılaştırma), işyeri ataması boş kullanıcı, e-posta normalizasyonu, acil plan UI engeli, geçmiş geçerlilik tarihi, risk ekibi upsert, bayat hata metni |
| Çıktılar | `…\isg-gorev02-denetim.json`, `…\isg-gorev02-ek-denetim.json` | Ham ölçüm kanıtı (her satır `S*` / `E*` koduyla) |

Fikstür: 1 kurum (`kurum-A`), 1 işyeri (`isyeri-A` A Tesisi, `tehlikeli`, ana),
1 personel (`p-1`), sistem yöneticisi hesabı (`tumIsyerleri: true`).

Ortak yardımcı: `formVerisi()` (`uygulama.js:49-53`) tüm değerleri
`String(...).trim()` ile toplar; yalnız boşluktan oluşan girdiler "boş" sayılır
(S2.1 ile doğrulandı).

---

## 2. Bulgu özeti

| ID | Önem | Bulgu | Durum |
|---|---|---|---|
| **B-01** | **P1 — Doğrulama boşluğu** | **Kullanıcı formunda ad-soyad zorunluluğu ve e-posta biçim denetimi yok.** Alan boş, e-posta `gecersiz-adres` iken hesap kaydediliyor (S5.1). HTML'de `required` + `type="email"` var ama **19/19 form `novalidate`** olduğu için tarayıcı doğrulaması hiç çalışmıyor; JS'te de kontrol yok; depo katmanı yalnız boş e-postayı reddediyor (`depo.js:3065-3066`). | Doğrulandı |
| **B-02** | **P1 — Mükerrer kayıt** | **Tekillik denetimi ve gönderim kilidi yok.** Personel ve işyeri formu iki kez gönderilince **2 kayıt** oluşuyor (S6.1, S6.3). Aynı **TC** (S2.4: 2 kayıt), aynı **sicil** (E3: 2 kayıt), aynı **işyeri adı** (S4.5: 2 kayıt) engellenmiyor. Toplu personel yüklemesi aynı TC'yi "mükerrer" sayıp atlıyor (E4) — aynı veri için iki farklı kural. | Doğrulandı |
| **B-03** | **P2 — Sayı aralığı** | Eğitim `sureSaat` **-5** ve **9999** kabul ediliyor (S3.1, S3.2; HTML `min=0 max=200` etkisiz). İşyeri `calisanSayisi` **999999999** ve **12.5** olarak kaydediliyor (S4.3, S4.4); yalnız negatif değer `Math.max(0, …)` ile 0'a kırpılıyor (S4.2). Plan `yil` **1800** kabul ediliyor (S8.3). | Doğrulandı |
| **B-04** | **P2 — Tarih tutarlılığı** | Tarih mantığı denetimi **yalnız acil durum planında** var. Personel: ileri tarihli `iseBaslama` (2099) ve `iseBaslama > kidemTarihi` kabul (S2.5). Eğitim: 2099 tarihli kayıt → geçerlilik **2101-01-01** hesaplanıyor (S3.1). Kaza tarihi **2099** kabul (S9.2). Tespit termini **1999** kabul (S8.5). `ISG.tarihGecerliMi()` (`depo.js:706`) yalnız acil planda çağrılıyor. | Doğrulandı |
| **B-05** | **P2 — TC kimlik no** | Doğrulama yalnız "11 hane" sayımı: sağlama algoritması yok, `0` ile başlayan numara kabul, tekillik yok (`uygulama.js:3982-3985`). `12345678901` kaydedildi (S2.3). Toplu yükleme daha sıkı (11 hane + `0` ile başlayamaz, `personel-toplu.js:312`). | Doğrulandı |
| **B-06** | **P3 — Serbest metin biçimi** | Telefon biçimi doğrulanmıyor: `telefon="abc"` kaydedildi (S2.5). Toplu yüklemede `telefonTemiz()` var (`personel-toplu.js:109`). `index.html` genelinde `pattern` özniteliği hiç kullanılmıyor (0 adet). | Doğrulandı |
| **B-07** | **P3 — Sessiz boş kayıt** | **Risk değerlendirmesi ekibi** tamamen boş formla kaydedilebiliyor; uyarı kutusu gizli kalıyor, yalnız "kaydedildi" bildirimi çıkıyor (S10.1). Aynı işyerine ikinci kayıt açılmıyor (upsert, E9) — mükerrer değil ama içeriksiz kayıt. | Doğrulandı |
| **B-08** | **P3 — Hata erişilebilirliği** | 19 uyarı kutusu `role="alert"` (iyi), ancak alan düzeyinde işaretleme yok: `aria-invalid` = **0**, `aria-describedby` = **0** (S1.3). Hata sonrası odak hatalı alana taşınmıyor (`document.activeElement` = `BODY`, S7.2). Çok satırlı acil uyarısında **hata ve uyarı numaralandırması karışıyor** (E7). | Doğrulandı |
| **B-09** | **P3 — Uzunluk sınırı** | `maxlength` 47 alanda yalnız tarayıcı girdi sınırı; **model katmanında sınır yok**: 300 karakterli ad formdan (S2.6), 5000 karakterli ad doğrudan `depo.personelKaydet` ile (S13) aynen saklandı. İçe aktarma/bulut yoluyla sınırsız metin girebilir. | Doğrulandı |
| **B-10** | **Bilgi** | Başarılı kayıttan sonra **eski hata metni DOM'da görünür** kalıyor (`hidden=false`, S2.3, E10). Diyalog her açılışta temizlediği için kullanıcıya yansımıyor; `aria-live` olmadığından ekran okuyucu riski düşük. | Doğrulandı |

Zorunlu alan denetimi, hata sonrası veri korunumu ve acil plan tarih denetiminde
**regresyon bulunmadı** (bkz. §4).

---

## 3. Bulgu ayrıntıları

### B-01 — Kullanıcı formunda zorunlu alan ve e-posta biçimi denetlenmiyor

`assets/js/uygulama.js:3547-3576` (özet)

```js
function kullaniciKaydetIsle(form) {
  var data = formVerisi(form);
  var sifre = String(form.elements.sifre.value || '');
  var mevcut = data.id ? (D.al().kullanicilar || []).filter(...)[0] : null;

  if (!mevcut && (!sifre || sifre.length < 4)) { uyariGoster(...); return; }
  if (mevcut && sifre && sifre.length < 4)     { uyariGoster(...); return; }
  // adSoyad  -> hic denetlenmiyor
  // eposta   -> yalniz tekillik denetleniyor (3579-3585), bicim denetlenmiyor
```

Kanıt (S5.1):

```
kayitArtti: 1
adSoyad: ""
eposta: "gecersiz-adres"
uyari: { gizli: true, metin: "" }        <- kullaniciya hicbir uyari gosterilmedi
```

Zincirin üç halkası da boş:

1. **HTML:** `index.html:382` `required maxlength="80"`, `index.html:386`
   `type="email" required` — ama aynı form `novalidate` (index.html:372) ve
   ölçümde **19/19 form `novalidate`** (S1.1). `required`, `type=email`, `min`,
   `max` bu yüzden etkisiz; yalnız `maxlength` yazarken uygulanıyor.
2. **UI katmanı:** `kullaniciKaydetIsle` içinde ad-soyad boş kontrolü ve e-posta
   biçim kontrolü yok.
3. **Depo katmanı:** `depo.js:3063-3066` yalnız `eposta` boşluğunu reddediyor;
   biçim/uzunluk denetimi yok.

**Etki:** adı olmayan hesaplar oluşuyor; ikinci hesapta tekillik uyarısı
`Bu e-posta adresi "" hesabında kullanılıyor.` biçiminde boş ada düşüyor (S5.3).
Giriş e-posta ile yapıldığı için (`giris.js:38-39`, `depo.js:3065`) biçimsiz
adres "kullanıcı adı" hâline geliyor; `girisYapan` / `kullaniciAd` alanlarında
kimliksiz kayıt birikir.

### B-02 — Çift gönderim ve tekillik denetimi yok

`assets/js/uygulama.js:3901-3916`

```js
function formuBagla(formId, isleyici) {
  var form = el(formId);
  if (!form) { return; }
  form.addEventListener('submit', function (olay) {
    olay.preventDefault();
    try { isleyici(form); } catch (hata) { ... B.bildir('Kayıt yapılamadı: ...'); }
  });
}
```

Gönderim sırasında düğme pasifleştirilmiyor, form üzerinde "gönderiliyor"
işareti tutulmuyor, ikinci `submit` olayı engellenmiyor. `depo.js:2029-2044`
(`kaydetListede`) yalnız **id** üzerinden upsert yapar; `id` boş olduğunda her
çağrı **yeni kimlik** üretir (`ISG.yeniId(onek)`).

| Ölçüm | Sonuç |
|---|---|
| S6.1 personel formu 2× submit | `kayitArtti: 2`, aynı ad-soyad 2 kayıt (farklı `id`) |
| S6.2 ilk submit sonrası diyalog | kapandı (`open` yok) — ikinci submit yine de işlendi |
| S6.3 işyeri formu 2× submit | `kayitArtti: 2` |
| S6.4 kullanıcı formu 2× submit | `kayitArtti: 1` (e-posta çakışması kurtardı) |
| S2.4 aynı TC ile 2. personel | 2 kayıt, `ayniTcSayisi: 2` |
| E3 aynı sicil ile 2. personel | 2 kayıt, `ayniSicilSayisi: 2` |
| S4.5 aynı adlı 2. işyeri | 2 kayıt |
| E4 toplu yükleme (aynı TC) | 1 `hazir`, 1 `mukerrer` — **atlıyor** |

**Etki:** mükerrer personel kaydı eğitim/sağlık/kaza bağlarını böler, çalışan
sayısı ve acil ekip oranlarını şişirir; aynı adlı işyeri iki ayrı kapsam gibi
görünür. Toplu yükleme ile tek kayıt formu arasındaki kural farkı, kullanıcıyı
"form mükerrer kontrolü yapıyor" beklentisine sokar.

Not: yavaş cihazlarda gerçek çift tıklama aynı sonucu verir; ölçüm, olayın iki
kez işlenmesinin engellenmediğini gösterir (fiziksel fare testi yapılmadı).

### B-03 — Sayı aralıkları ve tamsayı beklentisi denetlenmiyor

`assets/js/uygulama.js:3950-3956` (işyeri), `4011-4017` (eğitim), `4159-4173` (plan)

```js
var calisan = Number(veriForm.calisanSayisi);
... calisanSayisi: isNaN(calisan) ? 0 : Math.max(0, calisan),   // ust sinir yok, tamsayi yok
... sureSaat: Number(veriForm.sureSaat) || 0,                    // negatif deger gecer
... yil: Number(veriForm.yil) || 0,                              // aralik yok
```

| Ölçüm | Girdi | Kaydedilen |
|---|---|---|
| S3.1 | `sureSaat = -5` | `-5` (ve `gecerlilik: 2101-01-01`) |
| S3.2 | `sureSaat = 9999` | `9999` (HTML `max=200`) |
| S4.2 | `calisanSayisi = -5` | `0` (kırpılıyor, uyarı yok) |
| S4.3 | `calisanSayisi = 12.5` | `12.5` |
| S4.4 | `calisanSayisi = 999999999` | `999999999` (HTML `max=100000`) |
| S8.3 | `yil = 1800` | `1800` |
| E2 | `sureSaat` boş | `0` (sessizce sıfır) |

**Etki:** eğitim süresi toplamları, kişi başı eğitim saati raporları ve acil
ekip oranları (çalışan sayısı) hatalı hesaplanır; kesirli çalışan sayısı
`ISG.tamsayiOku` ile okunduğu yerde `Math.floor` ile sessizce düşer, yani
girilen değer ile raporlanan değer farklı olur.

### B-04 — Tarih tutarlılığı yalnız acil durum planında denetleniyor

Acil plan formu, projedeki **tek tam tarih denetimi** örneğidir ve doğru
kurulmuştur: model (`depo.js:974-1035`) takvim geçerliliği, ileri tarih ve sıra
tutarlılığını denetler; UI (`uygulama.js:1505-1538, 4261-4289`) aynı sonucu
alan altındaki şeritlere yazar, kaydı engeller ve odağı hatalı tarihe taşır.

```
S11.1  hazirlanma=2026-02-31 → gecerli:false
       "Hazırlanma tarihi geçerli bir tarih değil («2026-02-31»)…"
S11.2  hazirlanma=2099-01-01 → gecerli:false
       "…bugünden (2026-12-02) ileri bir tarih olamaz…"
S11.3  iki tarih de boş      → gecerli:false
E7     UI üzerinden ileri tarih → kayıt yok, diyalog açık, #acilUyari dolu
```

Aynı kurallar diğer formlarda **yok**:

| Form | Alan | Ölçüm |
|---|---|---|
| Personel | `iseBaslama`, `kidemTarihi` | `2099-12-31` ve `iseBaslama > kidemTarihi` kabul (S2.5) |
| Eğitim | `tarih` | `2099-01-01` kabul, geçerlilik `2101-01-01` hesaplandı (S3.1) |
| Kaza | `tarih`, `istirahat*` | `2099-01-01` kabul (S9.2); yalnız bitiş<başlangıç engelleniyor (S9.1) |
| Tespit | `termin` | `1999-01-01` kabul (S8.5) |
| Ekip üyesi | `gecerlilik` | `2015-01-01` kabul, uyarı yok (E8) |
| Dosya | `yenileme`, `kontrolTarihi` | hiçbir denetim yok (`uygulama.js:4024-4048`) |

`ISG.tarihGecerliMi()` (`depo.js:706-714`) ve `ISG.bugunIso()` (`depo.js:697-702`)
projede mevcut ve doğru çalışıyor; ancak acil plan dışında çağrılmıyor.
`<input type="date">` (index.html'de 16 alan) biçimi korur, **mantığı korumaz**.

**Etki:** ters kayıtlı işe başlama/kıdem tarihleri, 2101'de dolan eğitim
sertifikaları, gelecekte olmuş "iş kazası" ve geçmiş terminli açık DÖF'ler
raporlara girer; hatırlatma ve gecikme hesapları yanlış çalışır.

### B-05 — TC kimlik no yalnız hane sayısıyla denetleniyor

`assets/js/uygulama.js:3982-3985`

```js
if (veriForm.tc && veriForm.tc.replace(/\D/g, '').length !== 11) {
  uyariGoster('personelUyari', 'TC kimlik no 11 haneli olmalı.');
  return;
}
```

- Sağlama (checksum) algoritması yok: `12345678901` kaydedildi (S2.3).
- `0` ile başlayan numara kabul; toplu yükleme bunu reddediyor (`personel-toplu.js:312`).
- Tekillik denetimi yok (S2.4) — aynı TC iki personele yazılabiliyor.
- Depo katmanı hiçbir denetim yapmıyor (`depo.js:2233-2239` yalnız `sicil`'i metne çeviriyor).

### B-06 — Serbest metin alanlarında biçim denetimi yok

`index.html` genelinde `pattern` özniteliği **hiç kullanılmıyor** (0 adet);
`type="tel"` alanı yalnız klavye ipucu veriyor. `telefon="abc"` kaydedildi
(S2.5). Toplu yükleme `telefonTemiz()` (`personel-toplu.js:109`) ile
normalizasyon yapıyor ve okunamayan numarayı uyarıyla boşaltıyor — tek kayıt
formunda böyle bir normalizasyon yok.

### B-07 — Risk değerlendirmesi ekibi boş kaydedilebiliyor

`assets/js/uygulama.js:4203-4224` hiçbir zorunlu alan denetimi yapmıyor
(`sonDegerlendirme` boş → `enGecYenileme` boş). Ölçüm (S10.1):

```
kayitArtti: 1
uyariGizli: true
sonBildirim: "Risk değerlendirmesi ekibi kaydedildi. Kayıt kimliği: re-isyeri-A."
```

Aynı işyeri için ikinci kayıt oluşmuyor (upsert, E9) — yani mükerrer değil ama
"tarihsiz/kişisiz" bir kayıt sessizce oluşuyor. Acil plan bu durumu onay
sorusuyla bildirirken (`uygulama.js:4280-4287`) risk ekibi hiç uyarmıyor.

### B-08 — Hata mesajlarının gösterimi: görünür ama alanla ilişkisiz

Olumlu taraf: hata kutuları `role="alert"` (19 kutu), `.form-uyari` kırmızı
şerit olarak biçimlenmiş ve satır sonlarını koruyor (`style.css:949-960`,
`white-space: pre-line`) — acil planın numaralı listesi okunabiliyor.

Eksikler:

- **Alan düzeyinde işaretleme yok:** `aria-invalid="true"` ve
  `aria-describedby` hiçbir alanda kullanılmıyor (S1.3 = 0/0). Ekran okuyucu
  kullanıcısı hangi alanın hatalı olduğunu duymuyor.
- **Odak taşınmıyor:** hata sonrası `document.activeElement` = `BODY` (S7.2).
  Acil plan dışında hiçbir form `hataliAlan.focus()` çağırmıyor.
- **Metin birleşimi:** acil planda bloklayan hata ile uyarılar tek metinde
  birleşiyor ve numaralandırma yeniden başlıyor:

```
Plan kaydedilmedi:
Hazırlanma tarihi bugünden (2026-12-02) ileri bir tarih olamaz…
1. Son yenileme girilmedi; en geç yenileme tarihi ilk hazırlanma tarihine…
2. Son tatbikat tarihi boş…
```

- **Beklenmeyen istisna hataları yalnız bildirim (toast) ile veriliyor**
  (`uygulama.js:3908-3914`). `.bildirimler` `z-index: 80` ile sabit konumda
  (`style.css:1211-1219`) ama `dialog.showModal()` üst katmanda (top layer)
  açıldığı için modal açıkken bildirim diyaloğun/backdrop'un altında kalabilir.
  Bu davranış jsdom'da görsel olarak doğrulanamadı; statik CSS/API
  değerlendirmesidir (bkz. §6).

### B-09 — Uzunluk sınırı yalnız tarayıcı girdisinde

`maxlength` 47 alanda tanımlı; ancak:

- Form doğrulaması devre dışı olduğu için yapıştırma/geliştirici araçlarıyla
  aşılabiliyor; değer model katmanında kırpılmıyor: 300 karakter ad (S2.6) ve
  doğrudan depo çağrısıyla 5000 karakter ad (S13) aynen saklandı.
- İçe aktarma (`iceAktar`), bulut birleşimi ve toplu yükleme yolları hiçbir
  uzunluk sınırı uygulamıyor.
- Aynı sınıf sorun: `egitim.tur`, `dosya.madde` gibi alanlarda da model
  normalizasyonu yok.

### B-10 — Bayat hata metni (bilgi)

Başarılı kayıttan sonra önceki hata metni `hidden=false` olarak DOM'da kalıyor
(S2.3, E10: `{"gizli":false,"metin":"Personel seçilmeli."}`). Diyalog açılış
fonksiyonları kutuyu temizlediği için (`uygulama.js:505, 546, 558, 614, 643,
818, 838, 1134, 1174, 1302, 1462, 1482, 1706, 3543`) kullanıcıya yansımıyor;
yine de her diyalog açılışında temizliğin unutulmaması kırılgan bir bağımlılık.

---

## 4. Doğrulanan iyi davranışlar (regresyon yok)

| # | Davranış | Kanıt |
|---|---|---|
| 1 | **Zorunlu alan denetimi tutarlı çalışıyor** (form başına JS kontrolü): personel `adSoyad`/`isyeriId`, eğitim `personelId`/`tarih`, işyeri `ad`, dosya `madde`/`isyeriId`, plan `faaliyet`, tespit `tespit`/`isyeriId`, kaza `tarih`/`isyeriId`/`aciklama`, ekip üyesi `ad`, kullanıcı `sifre`/işyeri ataması | S2.1, S2.2, S3.3, S4.1, S8.1, S8.2, S8.4, S9.1, S10.2, E5 |
| 2 | **Yalnız boşluktan oluşan girdi "boş" sayılıyor** (`formVerisi` → `trim()`) | S2.1 (`adSoyad: "   "` → "Adı soyadı zorunlu.") |
| 3 | **Başarısız kayıtta diyalog açık kalıyor ve girilen değerler korunuyor** — kullanıcı veriyi yeniden yazmıyor | S7.1 (`adSoyad/sicil/meslek` korundu, `diyalogAcik: true`), E1 (`egitmen` korundu) |
| 4 | **Hata mesajları anlaşılır ve Türkçe**, kutu `role="alert"` ile duyuruluyor | S2.1, S3.3, S8.1, S9.1 + S1.4 (19 kutu) |
| 5 | **E-posta tekilliği** hem UI hem depo katmanında; çift gönderim ikinci isteği engelliyor, büyük/küçük harf normalize ediliyor | S5.3, S6.4, E6 (`BUYUK@TEST.LOCAL` → `buyuk@test.local`), `depo.js:3093-3101` |
| 6 | **Şifre alt sınırı** (4 karakter) yeni ve düzenleme yolunda ayrı ayrı kontrol ediliyor; boş şifreli hesap yazılmıyor | S5.2, `uygulama.js:3552-3613` |
| 7 | **Uzman sınıfı kuralı**: `yetkili` rolü sınıfsız kaydedilemiyor + kayıt sonrası **geri okuma** ile sınıfın gerçekten yazıldığı doğrulanıyor | `uygulama.js:3621-3636` (kaynak) |
| 8 | **Kaza istirahat tarihi sırası** engelleniyor | S9.1 ("İstirahat bitiş tarihi başlangıçtan önce olamaz.") |
| 9 | **Acil plan tarih denetimi eksiksiz**: takvim geçerliliği, ileri tarih, zorunlu tarih, sıra tutarlılığı; model ve UI aynı kaynağı okuyor, hata satırları alan altında ve numaralı | S11.1–S11.4, E7, `depo.js:974-1035` + `uygulama.js:1505-1538` |
| 10 | **Sağlık kaydı model doğrulaması**: zorunlu alanlar + tarih biçimi + işyeri kapsamı + yetki, yazma öncesi tek kapıdan (`saglik-takip.js:104-143`) | S12 (`İşyeri belirlenemedi.`), `saglik-takip.js:138-139` |
| 11 | **Risk ekibi / acil plan ekip kaydı upsert** — aynı işyeri için mükerrer kayıt üretmiyor | E9 (`kayitArtti: 0`) |
| 12 | **Kısmi güncelleme veri kaybını önlüyor**: dosya/plan/işyeri kaydında formdan gelmeyen alanlar korunuyor | `depo.js:2177-2192, 2339-2360, 2568-2581` |
| 13 | **`saglik-form` tek istisna**: `novalidate` yok → tarayıcı doğrulaması etkin, ayrıca model doğrulaması var | S1.1 (index'teki 19 formun tamamı `novalidate`; sağlık formu `sayfalar.js:615` ile üretiliyor) |

---

## 5. Öneriler (uygulanmadı — karar için)

> Bu bölüm GÖREV 02 kapsamı dışındadır; hiçbir kaynak dosya değiştirilmedi.

| # | Öneri | Hedef |
|---|---|---|
| Ö-1 | `kullaniciKaydetIsle` başına `adSoyad` zorunluluğu ve e-posta biçim denetimi ekle (basit `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` ya da `form.elements.eposta.validity.valid`). Depo katmanına da aynı kuralı koy (tek kaynak). | B-01 |
| Ö-2 | `formuBagla` içine **gönderim kilidi**: `form.dataset.gonderiliyor` + submit düğmesini `disabled`; `finally` ile aç. Uzun süren kayıtta "Kaydediliyor…" metni. | B-02 |
| Ö-3 | Tekillik denetimini tek kaynağa taşı: `personel-toplu.js` içindeki `kisiIndeks` kuralları (önce TC, sonra sicil, sonra ad) `depo.js` içinde ortak fonksiyon olsun; `personelKaydet` ve `isyeriKaydet` bunu kullansın (uyarı + onay ile "yine de ekle" seçeneği). | B-02, B-05 |
| Ö-4 | Sayı alanlarına `min`/`max` + JS aralık denetimi ve `Number.isInteger`: `sureSaat 0–200`, `calisanSayisi 0–100000` tamsayı, `yil 2000–2100`. | B-03 |
| Ö-5 | `depo.js` içine ortak `ISG.tarihDenetle(alan, { ileriYasak, oncekiAlan, etiket })` yardımcısı ekle; `ISG.tarihGecerliMi` + `bugunIso` üzerine kurup personel/eğitim/kaza/tespit/ekip üyesi/dosya formlarına uygula. Metin biçimini acil plandaki gibi alan altında göster. | B-04 |
| Ö-6 | TC için sağlama algoritması + `0` ile başlamama kuralı; `personel-toplu.js` ile ortak fonksiyon (tek kaynak). | B-05 |
| Ö-7 | Telefon normalizasyonunu (`telefonTemiz`) tek kayıt formuna da uygula; okunamayan değeri sessizce kabul etme, uyar. | B-06 |
| Ö-8 | Risk ekibi formuna en az bir tarih zorunluluğu veya acil plandaki gibi `onayIste` ile "boş kayıt" onayı ekle. | B-07 |
| Ö-9 | `uyariGoster(kutuId, mesaj, alanId)` imzası: `aria-invalid`, `aria-describedby` ve `focus()` tek yerden. Acil plandaki `hataliTarihAlani` yaklaşımını genelleştir. Acil uyarısında hata ve uyarıları ayrı bloklarda göster. | B-08 |
| Ö-10 | Depo katmanında alan normalizasyonu (kırpma) — özellikle `iceAktar`, bulut birleşimi ve toplu yükleme yolları için. `personel.adSoyad`, `dosya.madde`, `egitim.tur` ile başla. | B-09 |
| Ö-11 | Diyalog açılışında uyarı temizliğini merkezileştir (`diyalogAc` içinde kapsayıcıdaki `.form-uyari` kutularını temizle) — bayat metin riski kalmasın. | B-10 |
| Ö-12 | Beklenmeyen istisna hatalarını modal içinde göster: `formuBagla` catch bloğunda önce formun kendi uyarı kutusuna yaz, `B.bildir` yalnız ek bilgi olsun. | B-08 |

---

## 6. Kapsam, sınırlar ve yapılmayanlar

- **Yetkilendirme değiştirilmedi.** Ölçümler yönetici oturumunda yapıldı; yazma
  engelinin (yetki.js sarmalayıcıları) doğrulama bulgularını maskelemesini
  önlemek için bilinçli tercih. Yetki davranışı GÖREV 01 raporunda ayrıca
  değerlendirildi.
- **Hiçbir uygulama dosyası değiştirilmedi.** Yalnız `index.html` ve
  `assets/js/*.js` okundu/çalıştırıldı; harness dosyaları `%TEMP%` altında.
- **Görsel/tarayıcı doğrulaması yapılmadı.** jsdom kullanıldı; `dialog` top
  layer, CSS katmanlama ve gerçek fare çift tıklaması fiziksel olarak test
  edilmedi (B-08'deki toast katmanı ve B-02'deki çift tıklama bu nedenle
  "statik/ölçüm" olarak işaretlendi).
- **Excel/CSV toplu yükleme akışları** yalnız mükerrer denetimi açısından
  karşılaştırma amacıyla ölçüldü (E4); kendi doğrulama matrisleri bu görevin
  dışında.
- **Silme formları:** silme işlemleri form değil onay diyaloğu
  (`onayIste`, `uygulama.js:80-86`) ile yürüyor; doğrulama açısından
  değerlendirilecek alan yok, yetki/onay davranışı GÖREV 01 kapsamında.

---

## 7. Ölçüm dizini (ham kanıt eşlemesi)

| Kod | Ölçüm | Sonuç özeti |
|---|---|---|
| S1.1 | 19 form / `novalidate` | 19/19 `novalidate` |
| S1.2 | `required` içeren formlar | 13 form |
| S1.3 | `aria-invalid` / `aria-describedby` | 0 / 0 |
| S1.4 | `role="alert"` uyarı kutusu | 19 |
| S2.1–S2.2 | boş ad / eksik TC | engellendi |
| S2.3–S2.4 | geçersiz TC / aynı TC | kabul / mükerrer |
| S2.5–S2.6 | telefon=abc + ileri tarih / 300 karakter | kabul / 300 |
| S3.1–S3.3 | süre -5 ve 9999 / zorunlu alan | kabul / engellendi |
| S4.1–S4.5 | ad boş / -5, 12.5, 1e9 / aynı ad | engellendi / 0, 12.5, 1e9 / mükerrer |
| S5.1–S5.3 | boş ad + biçimsiz e-posta / şifre 3 / aynı e-posta | kabul / engellendi / engellendi |
| S6.1–S6.4 | çift gönderim (personel, işyeri, kullanıcı) | 2 / 2 / 1 |
| S7.1–S7.2 | hata sonrası korunum ve odak | korundu / `BODY` |
| S8.1–S8.5 | dosya, plan, tespit zorunlu alan + yıl 1800 + geçmiş termin | engellendi / 1800 / kabul |
| S9.1–S9.2 | kaza tarih sırası / ileri tarih | engellendi / kabul |
| S10.1–S10.2 | boş risk ekibi / ekip üyesi ad | kabul / engellendi |
| S11.1–S11.4 | `acilPlanTarihKontrol` | 3 engel + 1 geçerli |
| S12 | sağlık model doğrulaması | hata metni döndü |
| S13 | depo uzunluk sınırı | 5000 |
| E1–E2 | diyalog açıkken hata / boş süre | açık + korundu / 0 |
| E3–E4 | aynı sicil / toplu mükerrer | 2 / 1 mükerrer |
| E5–E6 | atamasız kullanıcı / e-posta normalizasyonu | engellendi / küçük harf |
| E7–E10 | acil UI engeli, geçmiş geçerlilik, risk upsert, bayat metin | engellendi / kabul / upsert / bayat |

---

## 8. Sonuç

Doğrulama mimarisi **iki katmanlı ve tutarsız**: zorunlu alanlar form
işleyicilerinde elle kontrol ediliyor (iyi çalışıyor), ancak **biçim/aralık/
tekillik kuralları** yalnız bazı ekranlarda (acil plan tarihleri, kullanıcı
e-postası, sağlık kaydı) var. HTML doğrulaması tüm diyalog formlarında
`novalidate` ile kapatıldığı için `required`, `type="email"`, `min`, `max`
öznitelikleri **dekoratif** durumda; gerçek koruma yalnız elle yazılan JS
kontrollerinde.

En yüksek etki: **B-01** (adsız/biçimsiz kullanıcı hesabı) ve **B-02**
(mükerrer personel/işyeri kaydı, çift gönderim). Bunlar yetki katmanını
etkilemez (yazma denetimleri ayrı ve çalışıyor) ama rapor/istatistik
bütünlüğünü ve denetim izini doğrudan bozar. Öneriler §5'te sıralanmıştır;
uygulanması ayrı bir görev (GÖREV 02-FIX) olarak ele alınmalıdır.





