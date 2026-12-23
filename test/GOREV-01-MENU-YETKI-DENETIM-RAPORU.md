# GÖREV 01 — Menü / Yönlendirme / Yetki Salt Okunur Denetim Raporu

> Kapsam: menü görünürlüğü, sayfa yönlendirme (hash), yetki kontrolü, mobil menü,
> aktif menü durumu ve **oturum içi rol değişimi** davranışı.
> Yöntem: uygulama dosyaları **değiştirilmedi**; tarayıcı ortamı jsdom ile
> kuruldu, `index.html` ve `assets/js/*.js` yalnızca okunarak çalıştırıldı.
> Tarih: 2026-12-01 · Mod: salt okunur denetim (bulgu raporu)

---

## 1. Yöntem ve kanıt araçları

| Araç | Yol | Ne ölçüyor |
|---|---|---|
| Ana koşum | `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev01-denetim.js` | 16 sayfa × 5 rol: menü görünürlüğü, sayfa render'ı, "Erişim yok" durumu, yabancı kurum sızıntısı, aktif menü/aria, sayfa eylemleri; mobil çekmece (aç/kapat/Esc/menü tıklaması), menü katlama kalıcılığı, yazma koruması, bilinmeyen adres davranışı |
| Ek koşum | `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev01-ek-denetim.js` | Yazma matrisi (viewer / OSGB müdürü / yetkili × `personelKaydet` / `egitimKaydet` / `dosyaKaydet` / `planKaydet` / kapsam dışı işyeri), görüntüleyici UI denetimi (`.salt-okunur`, `#isyerleri` yazma düğmeleri, diyalog açılışı), **canlı rol düşürme** davranışı |
| Çıktılar | `…\isg-gorev01-denetim.json` (31 KB), `…\isg-gorev01-konsol.txt` (17 KB), `…\isg-gorev01-ek-denetim.json` (2,3 KB) | Ham kanıt |

Fikstür: 2 kurum (`kurum-A` Denetim OSGB, `kurum-B` Yabanci OSGB), 2 işyeri
(`isyeri-A` A Tesisi, `isyeri-B` B Tesisi (yabanci)), 8 kullanıcı (sistem
yöneticisi, sınırlı yönetici, yabancı yönetici, yetkili, görüntüleyici, OSGB
müdürü, yabancı kurum yetkilisi, ikinci sistem yöneticisi).

---

## 2. Bulgu özeti

| ID | Önem | Bulgu | Durum |
|---|---|---|---|
| **B-01** | **P1 — Yetkisiz sayfa erişimi** | `ciz()` sayfa yetkisini yalnızca "ataması olmayan hesap" durumunda uyguluyor. Ataması olan bir görüntüleyici/OSGB müdürü `#ekip`, `#sistem`, `#onaylar`, `#kurum`, `#isyerleri` adreslerini doğrudan yazınca sayfa render ediliyor. | Doğrulandı |
| **B-02** | **P1 — Kurumlar arası kullanıcı dizini sızıntısı** | B-01 üzerinden `#ekip` açıldığında `yonetimVerisi()` "yönetme yetkisi yok" kolunda **tüm kurumların** kullanıcılarını döndürüyor; ad-soyad, e-posta, rol, işyeri kapsamı, son giriş bilgisi görüntüleniyor (`disKullanici=true`). | Doğrulandı |
| **B-03** | **P2 — Rol düşürülünce menü bayatlıyor** | Kullanıcı kendi rolünü `goruntuleyici` yapınca `oturum()` anında yeni rolü döndürüyor (yazmalar bloklanıyor) ama `rolArayuzu()` yalnızca `girisSonrasi()` içinde çağrıldığı için menü 16 öğeyle açık kalıyor; yardımcı olarak `#ekip` de açık kalıyor. Sayfa yenilenince/çıkış-girişte düzeliyor. | Doğrulandı |
| **B-04** | **P2 — Salt okunur görünümde yazma düğmeleri** | `body.salt-okunur` sınıfı ekleniyor (`uygulama.js:250`) fakat `style.css` içinde bu sınıfa ait **hiçbir kural yok**. Görüntüleyicide `#isyerleri` ekranında `isyeri-yeni`, `isyeri-duzenle`, `isyeri-sil`, `kurum-duzenle`, `kurum-sil`, `dosya-yeni` düğmeleri görünüyor ve diyalog açılıyor; engel yalnızca `depo` katmanında. | Doğrulandı |
| **B-05** | **P3 — Gizli menüde `aria-current`** | Yetkisi olmayan sayfaya doğrudan gidildiğinde gizli `.menu-oge` öğesine `aktif` sınıfı ve `aria-current="page"` yazılıyor (görünmez menüde işaret). | Doğrulandı |
| **B-06** | **P3 — `yetkili` rolü `#kurum` panosunu açabiliyor** | Menüde gizli (`sayfaIzinli('kurum')=false`) ama doğrudan adresle render ediliyor; veri `gorunum()` ile kapsam süzgecinden geçtiği için kurum dışı sızıntı **yok**. B-01'in yan etkisi. | Doğrulandı |
| **B-07** | **Bilgi** | `#onaylar` sayfası görüntüleyicide de render ediliyor; sayfa "onaylayabilir" değilse kendi taleplerini gösteriyor (`veri()` = `gorunum()` kapsamlı). Veri sızıntısı yok, metin amaca uygun. | Doğrulandı |

Yazma koruması, mobil menü, aktif durum ve bilinmeyen adres davranışında
**regresyon bulunmadı** (bkz. §5).

---

## 3. Bulgu ayrıntıları

### B-01 — `ciz()` sayfa iznini koşullu uyguluyor (kök neden)

`assets/js/uygulama.js:315`

```js
var engel = atamaEngeli() && !(bilgi && sayfaIzinli(sayfa, bilgi.rol));
...
gorunum.innerHTML = engel ? atamasizEkrani(...) : ISG.sayfalar[sayfa](hesap);
```

`sayfaIzinli()` (`uygulama.js:188-197`) menü, yönlendirme ve `onayRozeti()` için
doğru kuralları tanımlıyor:

```js
if (YONETICI_SAYFALARI[sayfa] && !rol.yonetir) { return false; }   // isyerleri, ekip, sistem
if (sayfa === 'onaylar' && !(rol.onaylar || rol.id === 'yetkili')) { return false; }
if (sayfa === 'kurum' && !(rol.yonetir || rol.kurumKapsami)) { return false; }
if (atamaEngeli() && !ATAMASIZ_SAYFALAR[sayfa]) { return false; }
```

Ancak `ciz()` bu kararı **yalnızca `atamaEngeli()` doğruysa** dikkate alıyor.
`atamaEngeli()` = "oturum sahibinin işyeri ataması yok". Ataması olan bir
görüntüleyicide `atamaEngeli()` `false` olduğu için `engel` daima `false` oluyor
ve **sayfa izni hiç sorulmuyor**.

Kanıt (ana koşum konsolu, `izleyici@denetim.local`, rol `goruntuleyici`,
`isyeri-A` atamalı):

```
MENU: … isyerleri=gizli … ekip=gizli sistem=gizli onaylar=gizli kurum=gizli …
ekip[h1=Kullanıcılar ve yetkiler|erisimYok=false|disKullanici=true|disIsyeri=true|aktif=ekip/ekip]
sistem[h1=Sistem yönetimi|erisimYok=true|…]
onaylar[h1=Onay kuyruğu|erisimYok=false|…]
kurum[h1=Denetim OSGB|erisimYok=false|…]
```

Aynı tablo `yetkili` ve `osgbMuduru` için de geçerli: menü doğru gizliyor,
doğrudan adres sayfayı açıyor.

Ek olarak `rolArayuzu()` (`uygulama.js:255-258`) yetkisiz adresi `#panel`'e
**yalnızca giriş anında** geri alıyor; `hashchange` dinleyicisi
(`uygulama.js:4634`) sadece `ciz()` çağırıyor, dolayısıyla adres çubuğundan
gelen her değişiklik bu korumayı atlıyor.

**Etki:** yetkisiz sayfa render'ı; menüde görünmeyen yönetim ekranlarının
(özellikle `#ekip`) içeriğine erişim.

### B-02 — `#ekip` üzerinden kurumlar arası kullanıcı dizini

`assets/js/yetki.js:388-399`

```js
function yonetimVerisi() {
  var y = yonetimKapsami();
  if (!y.yonetir) {
    /* Yönetim yetkisi olmayan hesap yönetim listelerini görmez (#ekip menüsü
       ve doğrudan adres zaten kapalıdır). Okuma amaçlı çağrıda kullanıcı
       listesi eskisi gibi tam döner; yazma yetkisi yoktur. */
    return { yonetir: false, tum: false, kurumlar: [], isyerleri: [], talepler: [],
             kullanicilar: (veri.kullanicilar || []).slice() };
  }
  ...
}
```

Yorumun dayanağı olan "**doğrudan adres zaten kapalıdır**" varsayımı B-01
nedeniyle geçersiz. `SAYFALAR.ekip` (`sayfalar-rapor.js:617-665`) bu listeyi
satır satır basıyor: `adSoyad`, `eposta`, rol rozeti, kapsam metni, kurum adı,
uzman sınıfı, son giriş. Düğmeler `yonetici` bayrağına bağlı olduğu için
**yazma** yok, ancak **okuma** tüm kiracıları kapsıyor.

Koşum kanıtı: `disKullanici=true` (yabancı kurum kullanıcıları
`Yabanci Kurum Kisisi`, `Yabanci Yonetici` metin olarak sayfada),
`disIsyeri=true`.

**Etki:** KVKK/kişisel veri açısından anlamlıdır — bir OSGB'nin görüntüleyici
hesabı, başka OSGB'lerin kullanıcı adlarını, e-postalarını ve yetki kapsamlarını
görebiliyor (kimlik avı hedeflemesi için doğrudan kullanılabilir bilgi).

### B-03 — Oturum içi rol değişiminde menü bayatlıyor

Ek koşum çıktısı (`rolDegisimi`):

```
kayitBasarili: true
oturumRolSonra: "goruntuleyici"
menuSonra: panel=GORUNUR isyerleri=GORUNUR personel=GORUNUR … ekip=GORUNUR sistem=GORUNUR onaylar=GORUNUR kurum=GORUNUR mevzuat=GORUNUR
sistemSayfasi: { h1: "Sistem yönetimi", erisimYok: true }
yenidenGirisSonrasiRol: "goruntuleyici"
yenidenGirisSonrasiMenu: … isyerleri=gizli … ekip=gizli sistem=gizli onaylar=gizli kurum=gizli …
```

Neden: `oturum()` (`yetki.js:175-196`) her çağrıda kullanıcı kaydını yeniden
okuyor, bu yüzden **yazma engelleri anında** devreye giriyor (doğrulandı: rol
düşürüldükten sonra `depo` yazmaları reddediyor). Fakat menüyü kuran
`rolArayuzu()` yalnızca `girisSonrasi()` (`uygulama.js:4718`) içinde çağrılıyor;
`kullaniciKaydet` sonrası yalnızca `ciz()` çalışıyor. Sonuç: menü hâlâ tüm
yönetim bağlantılarını gösteriyor ve B-01 sayesinde bu bağlantılar **çalışıyor**.

Kombine etki: yönetici kendini görüntüleyiciye düşürdükten sonra aynı sekmede
`#ekip`'e tıklayarak (B-02) tüm kullanıcı dizinini görmeye devam edebiliyor;
sayfa yenilenince kayboluyor.

### B-04 — `.salt-okunur` sınıfı işlevsiz

`uygulama.js:250` sınıfı ekliyor:

```js
document.body.classList.toggle('salt-okunur', !!(bilgi && bilgi.rol.id === 'goruntuleyici'));
```

`assets/css/style.css` içinde `salt-okunur` için **hiçbir seçici yok**
(`Select-String` sonucu boş). Ek koşum: `saltOkunurSinifi=true`,
`cssKuraliVar=false`, `isyeriDugmesiVar=true`, `dialogOnce=false` →
`dialogSonra="isyeriDiyalog"`, `tikHatasi=null`.

Yani görüntüleyici "Yeni işyeri" diyaloğunu açıp formu doldurabiliyor; kayıt
anında `depo` reddediyor ("Görüntüleyici hesabıyla kayıt değiştirilemez.").
İşlevsel güvenlik açığı değil, **kullanılabilirlik/algı** sorunu.

### B-05 — Gizli menü öğesinde aktif işaret

`ciz()` (`uygulama.js:325-330`) tüm `.menu-oge[data-sayfa]` düğmelerini gezip
`aktif` + `aria-current` yazıyor; `hidden` olup olmadığını kontrol etmiyor.
Ekran okuyucu/DevTools tarafında "aktif sayfa" bilgisi görünmeyen bir öğede
kalıyor. Ayrıca kırıntı (`#kirintiSayfa`) ve `document.title` yetkisiz sayfanın
adını taşıyor.

### B-06 — `yetkili` rolünde `#kurum` panosu

`SAYFALAR.kurum` (`sayfalar-rapor.js:1309-1318`) veriyi `veri()` =
`ISG.yetki.gorunum()` üzerinden aldığı için kiracı süzgeci çalışıyor: koşumda
`disIsyeri=false`, `disKullanici=false`. Dolayısıyla B-01'in bu sayfadaki
etkisi yalnızca "hakkı olmayan ekranı görmek" düzeyinde; veri sızıntısı yok.

### B-07 — `#onaylar` görüntüleyicide

`sayfaIzinli('onaylar')` görüntüleyicide `false`, menü öğesi gizli (koşumda
`onaylar=gizli`), ancak doğrudan adres sayfayı açıyor. `SAYFALAR.onaylar`
`veri()` (kapsamlı) kullandığı için görüntüleyici yalnızca kendi kapsamındaki
talepleri görüyor; `onaylayabilir` false olduğu için onay/ret düğmeleri
basılmıyor. Davranış metni de bu duruma uygun ("Gönderdiğiniz değişiklik
taleplerinin durumu…"). Bilgi amaçlı kayıt.

---

## 4. Neden olmadığı doğrulanan senaryolar (yanlış pozitif temizliği)

| Hipotez | Sonuç | Kanıt |
|---|---|---|
| `depo.*Kaydet` rol düzeyi yazma koruması yok, görüntüleyici yazabilir | **Yok** — koruma var | Ek koşum `yazma.goruntuleyici`: `personelKaydet/egitimKaydet/dosyaKaydet/planKaydet` → `RED:Görüntüleyici hesabıyla kayıt değiştirilemez.` |
| OSGB müdürü salt okunur olmasına rağmen yazabilir | **Yok** | `yazma.osgbMuduru`: tümü `RED:Salt okunur hesap kayıt değiştiremez.` |
| Yetkili, kapsamı dışındaki işyerine yazabilir | **Yok** | `kapsamDisiPersonel`: `RED:Bu işyeri yetki kapsamınızda değil.` |
| `isyeriKaydet`/`kurumSil`/`kullaniciSil` yönetici dışına açık | **Yok** | Ana koşum `yazma korumasi`: görüntüleyici ve yetkili için `RED:Bu işlem yalnızca yöneticilere açıktır.` |
| Bilinmeyen adres boş ekran bırakır | **Yok** | `#boyle-bir-sayfa-yok` → `panel` render ediliyor (`h1=Genel bakış`) |

**Not:** `yetkili` rolü için `isyeriKaydet`/`kurumKaydet` izni `false` görünüyor;
yazma reddi mesajı "yalnızca yöneticilere açıktır" — beklenen davranış.

---

## 5. Geçen kontroller (regresyon tabanı)

**Menü görünürlüğü — tüm roller doğru** (ana koşum):

- `yetkili`: `isyerleri/ekip/sistem/kurum` gizli, `onaylar` görünür ✔
- `goruntuleyici`: `isyerleri/ekip/sistem/onaylar/kurum` gizli ✔
- `osgbMuduru` (atamasız, kurum kapsamlı): `isyerleri/ekip/sistem/onaylar` gizli, `kurum` görünür ✔
- sınırlı `yonetici`: 16 öğenin tamamı görünür ✔
- kurulum/sistem yöneticisi: 16 öğenin tamamı görünür ✔

**Aktif menü durumu:** 16 sayfa × 5 rol, her sayfada
`aktif=<sayfa>/<sayfa>` ve `aria-current="page"` tek öğede — tutarlı ✔

**Mobil menü** (ana koşum `mobil`):

| Adım | Sonuç |
|---|---|
| `#menuAc` tıkla | `kenar.acik=true`, `perde.hidden=false`, `aria-expanded="true"` ✔ |
| Perdeye tıkla | `acik=false`, `perde.hidden=true`, `aria-expanded="false"` ✔ |
| `Escape` | `acik=false` ✔ |
| Menü öğesine tıkla | çekmece kapanıyor, `perde` gizli, `hash=#personel` ✔ |
| `#menuKatla` ×2 | `menu-kapali` sınıfı ve `localStorage("isgtakip.menu")` `kapali`↔`acik` senkron; düğme metni "Menüyü göster"/"Menüyü gizle" ✔ |

**Atamasız hesap koruması:** `atamaEngeli()` doğru olduğunda `ciz()` veri
ekranları yerine "İşyeri ataması gerekli" ekranını basıyor; `isyerleri/ekip/
sistem` açık kalıyor (kendi kendini kilitlemeyi önleyen tasarım) ✔

**`#sistem` sayfası:** rolü olmayan hesapta kendi içinde "Erişim yok" bloğu
basıyor (`erisimYok=true`) — B-01'in tek istisnası ✔

**Menü öğesi görünürlüğü kaynağı:** `rolArayuzu()` (giriş anı) ve
`onayRozeti()` (`onaylar`, `kurum`) menü kararlarını doğru veren tek yerler;
sorun bu kararların `ciz()` içinde tekrar uygulanmaması ✔/✘ (bkz. B-01)

---

## 6. Öneri (uygulanmadı — bu görev salt okunur)

1. **B-01 (asıl düzeltme):** `uygulama.js:315` içindeki koşulu ayırın; sayfa
   izni her zaman uygulanmalı, atama engeli ayrıca eklenmeli:
   ```js
   var izinVar = !!(bilgi && sayfaIzinli(sayfa, bilgi.rol));
   var engel = !izinVar || (atamaEngeli() && !ATAMASIZ_SAYFALAR[sayfa]);
   ```
   Yetkisiz durumda `atamasizEkrani()` yerine "Erişim yok" bloğu +
   `#panel` yönlendirmesi basılmalı (atama uyarısı yanıltıcı olur).
2. **B-01 ek:** `hashchange` dinleyicisi `rolArayuzu()` çağırmalı veya `ciz()`
   yetkisiz adresi `#panel`'e normalize etmeli.
3. **B-02:** `yonetimVerisi()`'nin `!y.yonetir` kolu `kullanicilar: []`
   döndürmeli; kullanıcı listesi yalnızca yönetim ekranlarında gerekir.
   Yorumdaki "doğrudan adres zaten kapalıdır" varsayımı koddan kaldırılmalı.
4. **B-03:** `kullaniciKaydet` sonrası (veya `ciz()` başında) `rolArayuzu()`
   yeniden çalıştırılmalı.
5. **B-04:** `style.css`'e `body.salt-okunur` için yazma eylemlerini gizleyen/
   pasifleştiren kural eklenmeli ya da düğmeler üretim aşamasında role göre
   basılmamalı (`sayfalar-*.js` içindeki `yonetici`/`yazabilir` bayrak deseni).
6. **B-05:** `ciz()` aktif sınıf atarken `dugme.hidden` olan öğeleri atlamalı.

---

## 7. Ekler

- Ana koşum betiği: `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev01-denetim.js`
- Ana koşum JSON: `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev01-denetim.json` (31 KB)
- Konsol çıktısı: `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev01-konsol.txt` (17 KB)
- Ek koşum betiği: `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev01-ek-denetim.js`
- Ek koşum JSON: `C:\Users\MEHMET\AppData\Local\Temp\isg-gorev01-ek-denetim.json`

Uygulama kaynak dosyalarında değişiklik **yapılmadı**; `git status` yalnızca
daha önceki rapor dosyalarını ve bu raporu "untracked" olarak listeler.

