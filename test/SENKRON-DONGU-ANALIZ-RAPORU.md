# Senkronizasyon Döngüsü — Kök Neden Analizi ve Düzeltme Raporu

| Alan | Değer |
|---|---|
| Proje | İSG Takip Merkezi (`isg-siteleri/isg-takip-merkezi`) |
| Görev | Gece Görevi 3 — senkronizasyon döngüsü kök neden analizi ve düzeltme |
| Tarih | 2026-11-27 |
| Sürüm | 2.30.0 (sürüm numarası artırılmadı; değişiklik yayınlanmadı) |
| Kapsam | `assets/js/bulut.js` (tek koruma dalı), `test/senkrontest.js` (2 yeni senaryo), `index.html` (`?v=` damgası), `README.md` |
| Kapsam dışı (dokunulmadı) | Supabase/Neon, SQL, migration, RLS/Auth, Git commit/push, yayın, canlı veri, P0-A yetkilendirme dosyaları (`depo.js`, `yetki.js`, `uygulama.js`, `sayfalar-rapor.js`), dört belgelenmiş birleştirme açığı |
| Sonuç | **DÖNGÜ DÜZELTİLDİ VE TEST EDİLDİ** |

---

## 1. Senkronizasyon hangi olaylarla tetikleniyor?

`assets/js/bulut.js` içindeki tek çağrı zinciri `cek → tamCek → (gerekirse) gonder`
şeklindedir. Tetikleyiciler:

| # | Tetikleyici | Yer | Not |
|---|---|---|---|
| 1 | Açılış | `uygulama.js → erkenBulutBaslat()` + `bulutBagla()` → `baslat()` | `baslat()` yinelenmeye dayanıklı: `bagla()` `baglandi` bayrağıyla tek kez bağlanır, `zamanlayiciKur()` önce `clearInterval` yapar |
| 2 | Yoklama | `zamanlayiciKur()` → `setInterval` | `document.hidden`, `istekSuruyor`, `hazirMi()` kapıları; ardışık hatada katlanan geri çekilme (`atlamaHedefi`, `MAKS_ATLAMA = 4`) |
| 3 | Yerel değişiklik | `depo.abone(degisiklik)` | `uygulaniyor` bayrağı buluttan gelen yazmanın geri beslemesini keser; otomatik modda `GONDERME_GECIKMESI` kadar debounce |
| 4 | Gönderim sonrası | `sonrakiCekmeyiPlanla()` | Tek seferlik `setTimeout`; `cekmeSonrasiZamanlayici` varsa yeniden kurulmaz |
| 5 | Bağlantı geri geldi | `addEventListener('online')` → `asama('hazir')` + `cek(true)` | Geri çekilmeyi sıfırlar |
| 6 | Bağlantı kesildi | `addEventListener('offline')` | Yalnız durum/bildirim; istek üretmez |
| 7 | Sekme görünür oldu | `addEventListener('visibilitychange')` | `cek(true)` (otomatik modda) |
| 8 | Elle eşitleme | `senkronla(elle)` → `boslugaBekle()` → `cek(false)` (+ gerekirse `gonder`) | Süren isteğin bitmesini bekler |

**Tekrarı engelleyen mevcut korumalar:** tek dinleyici (`baglandi`), tek eşzamanlı
istek (`istekSuruyor`), geri besleme kilidi (`uygulaniyor`), tek zamanlayıcı
(`clearInterval`/`clearTimeout`), damga karşılaştırması (`sonUzakZaman`),
boşluk kanıtı freni (`kanitBasarisiz`), çakışma deneme sınırı (`CAKISMA_DENEME`),
CAS (koşullu `PATCH` + 0 satır sözleşmesi), yazma kapıları (`yazmaEngeli`,
ilk yükleme onayı + sayım kanıtı).

---

## 2. Bulunan döngü (kanıtlı)

### 2.1 Belirti
Var olan bir odaya bağlı cihazda, buluttaki satır **görünür** ama `guncelleme`
damgası **okunamıyor** (boş/NULL) ve yerelde buluta yazılacak fazladan kayıt
varsa şu zincir kendini besler:

```
cek → tamCek → gonder → ilkYuklemeYap → boslukKaniti → cek → …
```

Sonuç: `cek()`/`baglan()`/`senkronla()` promise'ları **hiç sonuçlanmaz**,
`GET ?select=veri,guncelleme` ve `GET ?select=oda&limit=1` istekleri sınırsız
tekrarlanır, arayüz "eşitleniyor" durumunda kalır. (Bu, `test/P7-TEST-PLANI.md`
§4'teki S15 kilitlenmesinin kardeşi; ilk biçimi S-01 düzeltmesiyle kapanmıştı.)

### 2.2 Kök neden (adım adım)
1. `tamCek()` satırı okur, `uzak = String(satir.guncelleme || '')` → **boş**.
2. `depo.birlestir()` `yerelFazla = true` döner.
3. `tamCek()` içindeki damga benimseme dalı
   (`if (sonuc.yerelFazla && uzak && !durum.sonUzakZaman)`) çalışmaz:
   `uzak` boş olduğu için damga **benimsenemez**.
4. `gonder()` damga kapısı (`if (!durum.sonUzakZaman) return ilkYuklemeYap(...)`)
   → CAS yoluna hiç girilemez.
5. `ilkYuklemeYap()` → `boslukKaniti()` satırı **görür** (`satirVar: true`) →
   `kanitBasarisiz = true`, `sonUzakZaman = ''`, `cek(sessiz)`.
6. `tamCek()` sağlıklı kaydı okuyunca `kanitBasarisiz = false` yapar
   → 5. adımdaki fren sıfırlanır → 3. adıma dönülür. Döngü başa sarar.

Teknik olarak döngü gerçek HTTP istekleri içerdiği için olay döngüsünü kilitlemez;
ama zincir dışarıdan hiçbir olay olmadan kendi kendini sonsuza kadar besler ve
çağıran promise asla çözülmez (mikro görev değil, **istek döngüsü**).

### 2.3 Kanıt
`test/senkrontest.js` içindeki S-02 senaryosu aynı koşulu kurar
(görünür satır + boş damga + yerel fazlalık) ve döngüyü `donguKesici = 6` ile
sınırlar. Düzeltme **geçici olarak kaldırıldığında**:

```
FAIL: S-02: en fazla BIR tam govde GET yapildi (7)
FAIL: S-02: onay/kanit turu baslamadi (sayim: 6)
FAIL: S-02: durum "bozuk_kayit" olarak siniflandi: ag_hatasi
```

Yani tek promise içinde 6 tam gövde + 6 sayım isteği üretildi; fren olmasaydı
sınırsız sürecekti. Düzeltmeyle aynı senaryo: **1 tam gövde GET, 0 sayım,
0 POST/PATCH**.

---

## 3. Düzeltme (en küçük güvenli değişiklik)

`assets/js/bulut.js` — `tamCek()` içinde, birleşim sonrası yazma kararı:

```js
if (sonuc.yerelFazla) {
  if (!uzak) {                       // damga okunamıyor → CAS kurulamaz
    cekimAyarla('bozuk_kayit',
      'Ortak kayıttaki kaydın damgası okunamadı; hiçbir veri yazılmadı.');
    return false;                    // döngü burada biter, yazma yok
  }
  return gonder(!sessiz);
}
```

Neden güvenli:
- **Yazma kapısı atlanmıyor:** damgasız satırda yazma zaten yasak (P0-2); düzeltme
  bu yasağı *daha erken* uygular, `POST/PATCH` hiç üretilmez.
- **CAS zayıflamıyor:** damga okunabildiğinde davranış aynı (koşullu `PATCH`).
- **Veri kaybı yok:** yerel veri korunur; uzak veri ezilmez (hiç yazma yok).
- **Sözleşme tutarlı:** okunamayan kayıt için zaten `bozuk_kayit` sınıfı var
  (satır 1456 dalı); kullanıcıya görünen mesaj aynı ailede.
- **Mevcut dört birleştirme açığına dokunulmadı** (T13–T16, T20 sınırları aynen).

---

## 4. Değiştirilen dosyalar

| Dosya | Değişiklik |
|---|---|
| `assets/js/bulut.js` | `tamCek()` damgasız + yerel fazlalık dalında yazma yerine `bozuk_kayit` (döngü kesici) |
| `test/senkrontest.js` | **S-02** (döngü regresyonu, 7 kontrol) ve **R-2** (çevrimdışı → `online` olayıyla devam, 8 kontrol) senaryoları |
| `index.html` | `?v=` içerik damgası `bulut.js: fb668ab7 → 6583db77` (`node tools/varlik-surum.js` ile otomatik) |
| `README.md` | 2.30.0 bölümüne "Senkron döngüsü kapatıldı (S-02)" maddesi |
| `test/SENKRON-DONGU-ANALIZ-RAPORU.md` | Bu rapor |

`assets/js/depo.js`, `yetki.js`, `uygulama.js`, `sayfalar-rapor.js` (P0-A) ve
`test/t1t20_senkron_test.js` **değiştirilmedi**.

---

## 5. Önce / sonra test sonuçları

| Test | Önce (düzeltme öncesi kod) | Sonra |
|---|---|---|
| `node test/senkrontest.js` | 275 PASS / 0 FAIL | **290 PASS / 0 FAIL**, EXIT=0 |
| `node test/t1t20_senkron_test.js` | 48 PASS / 0 FAIL | **48 PASS / 0 FAIL**, EXIT=0 |
| `node tools/kontrol.js` | 952 geçti / 0 başarısız | **952 geçti / 0 başarısız** |
| `node test/yayin_kalici_test.js` | PASS | **PASS**, EXIT=0 |
| `node test/p7_senaryo_test.js` (60 sn zaman aşımı) | Kilitlenme yok; 3 FAIL (C5, D4×2 — statik beklenti) | **Kilitlenme yok; aynı 3 FAIL** (kapsam dışı, aşağıda) |
| `npm test` | zincir sonuna kadar koşuyordu | **zincir sonuna kadar koştu**, son adım `yayin_kalici_test` PASS |

Yeni kontrol sayısı: +15 (S-02: 7, R-2: 8).

**P7'deki 3 FAIL:** `C5` (409 yerine 0-satır sözleşmesi — belgelenmiş sınır) ve
`D4` (koşullu yazma/koşulsuz POST metninin kaynakta aranması) — `bulut.js`
yeniden yazıldığı için statik metin beklentileri eskidi. Bu görevde
değiştirilmedi; P7 ana zincirde değil.

---

## 6. T1–T20 regresyon sonucu

`test/t1t20_senkron_test.js`: **48/48 PASS**. Dört belgelenmiş açık
(bulut tarafı mükerrer kimlik T13, kimliksiz yerel kaydın düşmesi T14,
alan/ayar düzeyi birleşme yokluğu T15/T16, budama sonrası silme bilgisinin
kaybolması T20) beklendiği gibi `(açık)` olarak sabit kaldı; bu görevde
değiştirilmedi.

---

## 7. Döngü olmayan gözlemler (bilinçli değiştirilmedi)

1. **`online` dinleyicisi `durum.ayar.otomatik` denetlemiyor.** Elle eşitleme
   modunda da tek bir yoklama yapılır (`visibilitychange` ve yoklama denetliyor).
   Döngü değil; talimat gereği değiştirilmedi.
2. **Açılışta `baslat()` iki kez** (`erkenBulutBaslat` + `bulutBagla`). İkinci tur
   `istekSuruyor` kapısına takılır; zararsız, dinleyici/zamanlayıcı çoğalmaz.
3. **Dinleyici tekrarı yok:** `bagla()` `baglandi` ile korunuyor; `durdur()`
   yalnız zamanlayıcıları temizliyor, dinleyicileri yeniden eklemiyor.
4. **Sürekli dış çakışma:** başka bir cihaz her turda yazarsa CAS 0-satır →
   çek-birleştir-yaz zinciri dış yazmaya bağlı olarak uzayabilir (kendi kendini
   beslemez; iç çağrıda deneme sayacı sıfırlandığı için "livelock" riski
   teoriktir). Bu görevde değiştirilmedi.
5. **`abone()` tekilleştirme yapmıyor**; `bulutBagla()` tek kez çağrıldığı için
   bugün çoğalma yok.

---

## 8. Kalan riskler

- **Bozuk damgalı satır kalıcıdır.** Düzeltme döngüyü keser ama sunucudaki satır
  damgasız kaldığı sürece her yoklama turunda tek bir `GET` yapılır ve
  `bozuk_kayit` uyarısı görünür (sınırlı, döngü değil). Kalıcı çözüm sunucu
  tarafında damganın onarılmasıdır (kapsam dışı).
- **P7 statik beklentileri (C5, D4×2) hâlâ kırmızı.** P7 ana zincirde değil;
  düzeltilmesi ayrı bir test-bakım işidir. `test/P7-TEST-PLANI.md` §4'teki
  "S15'te KİLİTLENME" notu artık **tarihsel**tir (S-01 + S-02 düzeltmeleri).
- **Yayın paketi yenilenmedi.** `yayin/` ve `yayin-20261125-cf01/` eski
  kopyalardır; yayın adımı `npm run yayin` ile ayrıca yapılmalıdır.
- **Commit/push yapılmadı** (talimat gereği). Değişiklikler çalışma ağacındadır.
- Sunucu tarafı zorlama (RLS/Auth/migration) bu görevin kapsamı dışındadır.

