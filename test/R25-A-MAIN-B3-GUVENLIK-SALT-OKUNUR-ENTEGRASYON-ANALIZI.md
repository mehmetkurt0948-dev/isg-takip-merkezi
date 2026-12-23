# R25-A — `main` ↔ `calisma/b3-guvenlik` Salt Okunur Entegrasyon Analizi

Tarih: 01.12.2026 · Kapsam: `calisma/b3-guvenlik` dalının (HEAD `c23eb90`) `main`
ailesine entegre edilebilirliği — dalların gerçek topolojisi, dosya düzeyi fark,
çakışma analizi, anlamsal (metin dışı) riskler ve entegrasyon öncesi test kanıtı ·
Mod: **salt okunur** (hiçbir merge, commit, push, dal/tag değişikliği, kanca veya
yapılandırma düzenlemesi, migration uygulaması, yayın paketi üretimi veya deploy
yapılmadı; çalışma ağacındaki izlenen dosyalarda **0** değişiklik, **0** stash ile
doğrulandı. Yalnızca bu rapor dosyası oluşturuldu.)

Kanıt etiketleri (R16/R17/R19/R20 ile aynı sözleşme): **[D]** dosya içeriği ·
**[Ö]** ölçüm/sayım · **[Ç]** çalıştırılan komut çıktısı · **[H]** harici doküman ·
**[E]** doğrulanamadı / eksik.

---

## §0 Yönetici özeti

1. **Entegrasyon "temiz fast-forward" DEĞİL.** Rapordan önceki ölçüm
   `main...calisma/b3-guvenlik` = **0 / 3** idi ve bu "çakışma yok, ff" sonucunu
   veriyordu. Ancak o ölçüm **bayat yerel `main`** içindi. Yerel `main`
   (`99ed617`) ile gerçek hedef `origin/main` (`85e5123`) **aynı değil**;
   `origin/main`, yerel `main`'in **2 commit ilerisinde**. Gerçek hedefe göre
   `origin/main...calisma/b3-guvenlik` = **2 / 3** → dallar **ayrışmış**. **[Ç]**

2. **Gerçek hedefte 6 dosyada içerik çakışması var.** Çalışma ağacına
   dokunmadan `git merge-tree --write-tree` ile yapılan deneme **16 çakışma
   bloğu** üretti: `assets/js/yetki.js` (3), `test/yetkikapsam.js` (4),
   `tools/kontrol.js` (3), `assets/js/uygulama.js` (2),
   `assets/js/sayfalar-rapor.js` (2), `index.html` (2). `README.md` otomatik
   birleşti. **[Ç][Ö]**

3. **Çakışmalar metin değil, model çakışmasıdır.** Asıl fark tek bir noktada
   toplanıyor: **yazma modu / onay modeli kararının sırası**. `origin/main`,
   "ASKİ 1" düzeltmesini `yazanIdler` kontrolünü `onayModeli()` kontrolünden
   **önce** çalıştırarak yapmış (açık `rol` modelinde de yetkili uzman doğrudan
   yazar). B3 dalı aynı düzeltmeyi **ters sırayla** yapmış (`onayModeli() !==
   'isyeri'` → her yazım talebe döner). İkisi aynı fonksiyonun aynı satırında
   **birbirini dışlayan** davranış üretir. **[D]**

4. **İki tarafın testleri birbirini yalanlıyor.** `origin/main`'in yeni dosyası
   `test/aski1_yazma_test.js` (557 satır) "rol uyum modelinde de yetkili uzman
   doğrudan yazar" diye iddia ediyor; B3'ün yeni dosyası `test/aski1_yetki_test.js`
   (77 PASS) ve `test/yetkikapsam.js` içindeki 19j maddesi `rol` modelinde
   yazımın talebe döndüğünü doğruluyor. Birleştirme sonrası **iki dosya da
   depoda kalır** — biri diğerini mutlaka kırar. **[D][Ç]**

5. **`index.html` çakışması mekaniktir.** İki blok yalnız `?v=` damgalarından
   oluşuyor; `npm run surum` (`tools/varlik-surum.js`) ile yeniden üretilir ve
   ardından `npm run surum:denetle` yeşil olmalıdır. B3 HEAD'de bu denetim
   **geçiyor** ("Varlık sürümleri güncel (index.html, 404.html)", çıkış 0). **[Ç]**

6. **B3 dalı kendi başına yeşil.** 22 test betiğinin tamamı `exit=0`,
   toplam **1895 PASS / 0 FAIL**; ayrıca `tools/kontrol.js` 959/0,
   `tools/belge-test.js` 28/0, `tools/acil-tarih-dogrula.js` 136/0. **[Ç][Ö]**

7. **`npm test` zinciri 6 betiği kapsamıyor.** B3'ün `package.json` test
   zincirinde 19 betik var; `test/onaytest.js`, `test/onayui_test.js`,
   `test/sagliktest.js`, `test/sagliktoplutest.js`, `test/girisbuluttest.js`,
   `test/bulutgiristest.js` zincirde **yok** (ayrı npm scriptleri mevcut).
   Bu betikler bu raporda elle çalıştırıldı ve geçti; ancak CI `npm test`
   çalıştırdığı için bu 6 betik **CI'da hiç koşmuyor**. **[D][Ö]**

8. **Merge ≠ deploy.** B3 dalı 8 yeni Supabase migration dosyası getiriyor;
   bunların 4'ü uygulanabilir, 1'i **arşiv (uygulanmayacak)**, 3'ü
   **HAZIRLIK — UYGULANMADI** olarak işaretli. Migration'lar git birleştirmesiyle
   **çalışmaz**; `supabase/MIGRASYON-DURUM.md` sırasına göre **elle** ve yalnız
   yazılı onayla uygulanır. Ayrıca gerçek PostgreSQL doğrulaması hiç yapılmadı
   (test projesi yok). **[D]**

9. **Karar:** B3 dalı `main`'e **doğrudan merge edilmemelidir**. Doğru sıra:
   (a) `origin/main`'i yerel `main`'e çek → (b) ayrı bir entegrasyon dalında
   birleştir → (c) **§6'daki model kararını ver** (tek doğru cevap: B3'ünki,
   çünkü `origin/main`'in sürümü `rol` modelinde doğrudan yazmaya izin vererek
   yetkiyi **genişletir**) → (d) `test/aski1_yazma_test.js`'i ya B3 semantiğine
   göre yeniden yaz ya da kaldır → (e) `index.html` damgalarını yeniden üret →
   (f) `npm test` + `npm run surum:denetle` + `npm run yayin` +
   `npm run yayin:denetle` yeşil olmadan yayına çıkma.

---

## §1 Kanıt sözleşmesi ve yöntem

- Analiz **hiçbir dalı değiştirmedi**: çalışma `calisma/b3-guvenlik` üzerinde,
  `git status --porcelain --untracked-files=no` çıktısı **0 satır**, `stash list`
  **0 satır**, HEAD `c23eb90` (analiz öncesi ve sonrası aynı). **[Ç]**
- Çakışma analizi `git merge-tree --write-tree --name-only origin/main
  calisma/b3-guvenlik` ile yapıldı. Bu komut **geçici bir ağaç nesnesi** yazar
  (`ede7e3d…`), indeks/çalışma ağacına veya dal işaretçilerine **dokunmaz**.
  Bu yüzden "gerçek birleştirme denemesi" sayılabilir ama salt okunur sınırı aşmaz. **[Ç]**
- Testler `node <betik>` ile tek tek çalıştırıldı; her betiğin çıkış kodu ve
  `PASS`/`FAIL` satır sayısı ayrı ayrı kaydedildi (§7).
- Ölçümler Windows PowerShell 5.1 + Node (proje `engines.node: >=22.22.2`) +
  git 2.56.0.windows.3 üzerinde alındı. Konsol kod sayfası kaynaklı Türkçe
  karakter bozulmaları raporlanan **sayıları** etkilemez. **[Ç]**
- Yalnızca **izlenen** dosyalar denetlendi; `git status`'ta görünen 26 adet
  izlenmeyen `test/*.md` + `GECE-GOREVI-*` raporu bu analizin kapsamı dışındadır
  (bkz. §15).

---

## §2 Dal topolojisi — entegrasyonun gerçek hedefi

| Ölçüm | Sonuç | Yorum |
| --- | --- | --- |
| `rev-list --left-right --count main...calisma/b3-guvenlik` | **0 / 3** | Yerel `main`'e göre ff. **Yanıltıcı.** **[Ç]** |
| `rev-list --left-right --count origin/main...calisma/b3-guvenlik` | **2 / 3** | **Gerçek hedefe göre ayrışmış.** **[Ç]** |
| `merge-base main calisma/b3-guvenlik` | `99ed617` | Ortak ata. **[Ç]** |
| `merge-base origin/main calisma/b3-guvenlik` | `99ed617` | Aynı ortak ata. **[Ç]** |
| `main` → `origin/main` | `main`, `origin/main`'in **atası** (`--is-ancestor` = 0) | Yerel `main` yalnız **geride**. **[Ç]** |
| `origin/main` → `calisma/b3-guvenlik` | ata **değil** (`--is-ancestor` = 1) | Fast-forward **imkânsız**. **[Ç]** |

**Sonuç:** `calisma/b3-guvenlik` **yalnız yerel `main`'e** fast-forward edilebilir.
Gerçek hedef `origin/main` olduğu için entegrasyon **üç yollu birleştirme**
gerektirir ve §5'te gösterildiği gibi **çakışmalıdır**.

Yerel `main` = `99ed617` "belge: 2.28.0 surum notlari ve R4 Supabase Auth/RLS
gecis plani" · `origin/main` = `85e5123`. Bu fark, R20 raporunun §0/3'te
kaydettiği "`origin/main` = yerel `main` = `99ed617`" tespitinin **artık geçersiz
olduğunu** gösterir: `origin/main` o tarihten sonra iki kez ilerlemiştir. **[Ç]**

### §2.1 Commit listeleri

B3 tarafı (`origin/main..calisma/b3-guvenlik`): **[Ç]**

| Commit | Başlık |
| --- | --- |
| `a85964e` | guvenlik: B3 hesap devralma yollari kapatildi, rol yetkileri siklastirildi (2.29.0) |
| `5ec6fd0` | guvenlik: B3 P2 P3 ve PostgreSQL test hazirligi |
| `c23eb90` | guvenlik: B3 P0-A P0-B yetki ve kalite paketi (HEAD · `origin/calisma/b3-guvenlik` · `prova/25-c`) |

Hedef tarafı (`calisma/b3-guvenlik..origin/main`) — **B3'te olmayan 2 commit**: **[Ç]**

| Commit | Başlık |
| --- | --- |
| `8689450` | fix(yetki): isyeri modelinde uzman yazma yetkisini onaydan ayir |
| `85e5123` | fix(aski1): uzman dogrudan yazma modelini ve regresyon testlerini duzelt (`origin/main` · `origin/HEAD`) |

> **Kritik:** `85e5123` ve `8689450` **tam olarak §6'daki model kararını**
> değiştiriyor. Yani ayrışma tesadüfi değil: iki taraf **aynı davranışı** farklı
> yönde düzeltmiş. Bu, dosya bazlı "kim daha yeni" mantığıyla çözülemez.

---

## §3 B3 tarafının içeriği (ortak ataya göre)

`99ed617..calisma/b3-guvenlik` = **67 dosya, +14.548 / −1.041**. Bu, `main` ile
olan farkla **aynıdır** (ortak ata tek). Dağılım: **[Ç][Ö]**

| Alan | Dosya | Not |
| --- | --- | --- |
| `assets/js/` | 8 | `bulut.js`, `bulut-kimlik.js`, `giris.js`, `depo.js`, `yetki.js`, `uygulama.js`, `sayfalar.js`, `sayfalar-rapor.js` |
| `supabase/` | 9 | `MIGRASYON-DURUM.md` + 8 migration (`20261109`…`20261116`) |
| `test/` (kök) | 18 JS + 4 belge/SQL | 12 yeni betik, 6 güncellenen betik, `GERCEK-PG-TEST-PLANI.md`, `P0B-GUVENLIK-VE-TEST-HAZIRLIK-RAPORU.md`, `P7-TEST-PLANI.md`, `PG-ORTAM-ONKONTROL.sql` |
| `test/sql/r22-k2/` | 10 | 8 denetim sorgusu + uygulama planı + README |
| `tools/` | 9 | `yayin-denetle.js`, `yedek-bundle.js` yeni; `kontrol.js` (+), `yayin-hazirla.js` (onarıldı) vd. |
| kök / CI / kanca | 7 | `index.html`, `package.json` (2.28.0 → **2.30.1**), `README.md`, `KURULUM-BULUT.md`, `.gitignore`, `.github/workflows/kontrol.yml`, `.githooks/post-commit` |
| yeni kök dosya | 2 | `_headers`, `robots.txt` |

B3'ün **niyeti** üç başlıkta okunabilir: (a) hesap devralma / oturum yollarının
kapatılması, (b) rol yetkilerinin sıkılaştırılması + `isyeri` onay modelinin
varsayılan olması, (c) yayın ve test zincirinin (`yayin/` üretimi, sürüm damgası,
kalıcılık testi) sertleştirilmesi. **[D]**

---

## §4 `origin/main` tarafının içeriği

`99ed617..origin/main` = **9 dosya, +733 / −59**. **[Ç]**

| Dosya | Değişim | İçerik |
| --- | --- | --- |
| `test/aski1_yazma_test.js` | **+557 (yeni)** | "ASKİ 1" regresyon testi: doğrudan yazma yetkisi |
| `tools/kontrol.js` | +75/−? | ASKİ 1 statik denetimleri |
| `assets/js/yetki.js` | +59/−? | **yazma modu karar sırası** (§6) |
| `README.md` | +36/−? | belge |
| `assets/js/uygulama.js` | +26/−? | yazma yolu |
| `test/yetkikapsam.js` | +21/−? | 19j maddesi |
| `index.html` | +8/−? | `?v=` damgaları |
| `assets/js/varsayilan-veri.js` | +6/−? | varsayılan veri |
| `assets/js/sayfalar-rapor.js` | +4/−? | metin |

**Kesişim:** 7 dosya iki tarafta da değişmiş → `README.md`,
`assets/js/sayfalar-rapor.js`, `assets/js/uygulama.js`, `assets/js/yetki.js`,
`index.html`, `test/yetkikapsam.js`, `tools/kontrol.js`. **[Ç]**

---

## §5 Çakışma analizi (`merge-tree`, çalışma ağacına dokunmadan)

`git merge-tree --write-tree --name-only origin/main calisma/b3-guvenlik`
çıktısı: geçici ağaç `ede7e3d…`, **6 çakışan dosya**, toplam **16 çakışma bloğu**.
`README.md` **otomatik birleşti** (çakışma yok). **[Ç][Ö]**

| Dosya | Çakışma bloğu | Sınıf | Çözüm yolu |
| --- | --- | --- | --- |
| `assets/js/yetki.js` | **3** | **Anlamsal** | Karar gerekir (§6) |
| `test/yetkikapsam.js` | **4** | **Anlamsal** | §6 kararına bağlı |
| `tools/kontrol.js` | **3** | **Anlamsal** | §6 kararına bağlı |
| `assets/js/uygulama.js` | **2** | Metin + sıra | §6 kararına bağlı |
| `assets/js/sayfalar-rapor.js` | **2** | **Metin** | Elle birleştir |
| `index.html` | **2** | **Mekanik** | `npm run surum` |
| **Toplam** | **16** | | |

### §5.1 Sınıflandırma

- **Mekanik (1 dosya / 2 blok):** `index.html`. Her iki blok yalnızca
  `?v=` sürüm damgalarından oluşuyor. İçerik kararı yoktur; doğru çözüm
  birleştirme sonrası `npm run surum` çalıştırıp damgaları yeniden üretmektir
  (`tools/varlik-surum.js`, `--denetle` modu CI'da bunu zorunlu kılar).
  B3 HEAD'de denetim **geçiyor**; birleştirme sonrası **tekrar** çalıştırılmalıdır. **[D][Ç]**

- **Metin (1 dosya / 2 blok):** `assets/js/sayfalar-rapor.js`. Davranış farkı
  üretmeyen ifade/başlık değişiklikleri; iki tarafın niyeti korunarak elle
  birleştirilebilir. `README.md` **çakışmadı** (otomatik birleşti, §5.2). **[D]**

- **Anlamsal (4 dosya / 12 blok):** `yetki.js` (3), `test/yetkikapsam.js` (4),
  `tools/kontrol.js` (3), `assets/js/uygulama.js` (2). Aynı karar noktasının
  **iki farklı sözleşmesi** var. Bu bloklar "daha yeni olanı al" yöntemiyle
  çözülürse **testler kırmızıya döner** — hangi taraf seçilirse seçilsin diğer
  tarafın testi düşer (§6.4).

**Blok sayıları nasıl doğrulandı:** `git merge-tree` yalnız "CONFLICT" satırı
yazdığı için sayım için **izole bir geçici klon** kullanıldı
(`%TEMP%\r25klon`): `origin/main` (`85e5123`) ve `calisma/b3-guvenlik`
(`c23eb90`) ayrı dallar olarak fetch edildi, `git merge --no-commit` çalıştırıldı
ve her çakışan dosyada `^<<<<<<<` satırları sayıldı. Sonuç:
`sayfalar-rapor 2 + uygulama 2 + yetki 3 + index 2 + yetkikapsam 4 + kontrol 3`
= **16**. Asıl çalışma ağacı, dallar ve HEAD **etkilenmedi**; klon silindi. **[Ç]**


### §5.2 `README.md` neden otomatik birleşti

İki taraf README'de farklı bölümlere dokunmuş (`origin/main`: 36 satır,
B3: sürüm notları 2.29.0/2.30.0 + yayın/güvenlik bölümleri). Satır aralıkları
kesişmediği için üç yollu birleştirme temiz sonuç verdi. Yine de **içerik
doğruluğu** ayrı bir konudur: `origin/main`'in "uzman doğrudan yazar" anlatımı
ile B3'ün "onay modeli" anlatımı birleşmiş metinde **yan yana** kalabilir; §6
kararından sonra README'nin ilgili bölümü elle okunmalıdır. **[D][E]**

---

## §6 Anlamsal çekirdek — yazma modu kararının iki sözleşmesi

Çakışan 16 bloğun **hepsi** tek bir fonksiyona bağlanıyor: `yetki.js`
→ `yazmaModu(isyeriId)`. İki taraf aynı fonksiyonu **üç noktada** farklı
yazmış. Aşağıdaki alıntılar dal içeriklerinden birebir alınmıştır. **[D]**

### §6.1 `origin/main` sürümü (`assets/js/yetki.js:993–1014`)

```js
function yazmaModu(isyeriId) {
  var o = oturum();
  if (!o) { return 'red'; }
  var rol = rolTanimi(o.rol);
  if (rol.yonetir) { return 'dogrudan'; }                              // (1) ÖNCE kısayol
  if (rol.saltOkunur || rol.id === 'goruntuleyici') { return 'red'; }
  if (isyeriId && kapsam().indexOf(isyeriId) < 0) { return 'kapsam-disi'; }  // (2) SONRA kapsam
  var durum = onayDurumu(isyeriId);
  /* ASKİ 1 düzeltmesi: doğrudan yazma kararı `yazanIdler` listesinden verilir
     ve onay modeli yapılandırmasından ÖNCE gelir. ... */
  if (durum.yazanIdler.indexOf(String(o.kullaniciId)) >= 0) { return 'dogrudan'; }  // (3) yazan önce
  if (onayModeli() !== 'isyeri') { return 'talep'; }                   // (4) model sonra
  if (durum.onaylayanlar.length) { return 'talep'; }
  return 'eksik';
}
```

### §6.2 B3 sürümü (`assets/js/yetki.js:1215–1247`)

```js
function yazmaModu(isyeriId) {
  var o = oturum();
  if (!o) { return 'red'; }
  var rol = rolTanimi(o.rol);
  /* 2.30.1 / P0-A Görev 2: SIRA ÖNEMLİ — kapsam kontrolü rol kısayolundan
     ÖNCE gelir. ... */
  if (rol.saltOkunur || rol.id === 'goruntuleyici') { return 'red'; }
  if (isyeriId && !kapsam().some(function (id) { return kullaniciIdEsit(id, isyeriId); })) {
    return 'kapsam-disi'; }                                            // (2) ÖNCE kapsam
  if (rol.yonetir) { return 'dogrudan'; }                              // (1) SONRA kısayol
  var durum = onayDurumu(isyeriId);
  /* Bilinçli geri dönüş: `rol` modelinde bütün yazımlar talebe dönüşür. */
  if (onayModeli() !== 'isyeri') { return 'talep'; }                   // (4) model ÖNCE
  if (durum.yazanIdler.indexOf(String(o.kullaniciId)) >= 0) { return 'dogrudan'; }  // (3) yazan SONRA
  if (durum.onaylayanlar.length) { return 'talep'; }
  return 'eksik';
}
```


### §6.3 Üç fark ve sonuçları

| # | Fark | `origin/main` | B3 | Etki |
| --- | --- | --- | --- | --- |
| **A** | **Kapsam vs. yönetici kısayolu sırası** | `rol.yonetir` **önce** → kapsam dışı işyeri için bile `'dogrudan'` | kapsam **önce** → `'kapsam-disi'` | **`origin/main`'de hâlâ hata var.** Yönetici kapsamı dışındaki işyeri için arayüzde "doğrudan kaydedilecek" görür; gerçek yazma kapsam denetiminde reddedilir → **yanıltıcı sonuç**. B3 bunu düzeltiyor. |
| **B** | **`yazanIdler` vs. `onayModeli()` sırası** | `yazanIdler` **önce** → açık `rol` modelinde eşiği karşılayan uzman **yine doğrudan yazar** | `onayModeli()` **önce** → `rol` modelinde yönetici hariç **herkes talebe döner** | **Birbirini dışlayan sözleşme.** Aynı girdi, iki farklı çıktı. Karar gerektirir (§6.5). |
| **C** | **`onaylayanIdler` tip normalizasyonu** | `onaylayanlar.map(u => u.id)` → **ham tip**, `o.kullaniciId` ile `===` | `String(u.id)` + `String(o.kullaniciId)` + `kullaniciIdEsit()` | Sayısal `id` ile metin `kullaniciId` karşılaştırıldığında `origin/main`'de `indexOf` **−1** döner → onaylayıcı kendini **onaylayıcı olarak göremez**. B3 fail-safe. |

Ek olarak B3'te `onayYetkisi()` iki ek koruma taşıyor: `rol.onaylar` için
**veri kapsamı** denetimi (`yetki.js:1263–1266`) ve `onaylayanIdler.length === 0`
iken erken `false` (`:1268`). `origin/main` bunun yerine `durum.mod !== 'onayli'`
kapısını kullanıyor (`:1028`) — B3 bu kapıyı **kaldırmış** görünüyor. Tek uzmanlı
işyerinde onayın tıkanmaması için bilinçli olduğu yorumda yazıyor (`:1252–1254`);
ancak **`mod !== 'onayli'` iken onay verilebilmesi** yetki genişlemesi sayılabilir.
Bu madde **ayrı karar gerektirir** ve bu raporda bağımsız doğrulanmadı. **[D][E]**

> `kullaniciIdEsit()` **yalnız B3'te** tanımlıdır (`origin/main`'de 0 eşleşme). **[Ç]**
> Bu yüzden `yetki.js` bloklarını **karışık** çözmek (B3'ün kapsam satırını alıp
> `origin/main`'in yardımcı fonksiyonlarını korumak) **`ReferenceError`** üretir.
> Dosya **bütün olarak** tek taraftan alınmalı, sonra elle düzeltilmelidir.

### §6.4 Testlerin çelişkisi (kanıt)

| Kaynak | Satır | İddia |
| --- | --- | --- |
| B3 `test/yetkikapsam.js` | **319** | `yazmaModu('isyeri-1') === 'talep'` — "rol modeli (bilinçli geri dönüş) yazımı onaya gönderiyor" |
| B3 `test/yetkikapsam.js` | 314 / 324 | `yazmaModu('isyeri-1') === 'dogrudan'` (yalnız `isyeri` modelinde) |
| `origin/main` `test/aski1_yazma_test.js` | **437** | `karar(U_A, 's-az') === 'dogrudan'` — "rol modelinde yetkili A uzmanı doğrudan yazar" |
| `origin/main` `test/aski1_yazma_test.js` | 444–446 | "rol modelinde az tehlikelide yetkili C uzmanı doğrudan yazdı" (`yazildi === true && talepOlustu === false`) |

İki iddia **aynı girdi** için **zıt** sonuç bekliyor. Sonuç:

- `yetki.js` için `--theirs` (`origin/main`) seçilirse → **`test/yetkikapsam.js:319` düşer**.
- B3 seçilirse → **`test/aski1_yazma_test.js:437,444` düşer**.

Üstelik `test/aski1_yazma_test.js` **yalnız `origin/main`'de**, `test/aski1_yetki_test.js`
**yalnız B3'te** var; birleştirme sonrası **ikisi de depoda kalır**. B3'ün
`package.json` test zinciri kazanır (o dosyaya yalnız B3 dokundu) ve
`aski1_yazma_test.js`'i **içermez** → çelişki `npm test`'te **görünmez**, ta ki
biri dosyayı elle çalıştırana kadar. Bu, "yeşil CI" ile "doğru davranış"
arasında **sessiz bir ayrışma** yaratır. **[D][Ç]**

### §6.5 Önerilen karar (gerekçeli)

**B3'ün sürümü temel alınmalıdır**, çünkü:

1. **Yetki daraltır, genişletmez.** `rol` modelinde doğrudan yazmaya izin vermek
   (`origin/main`) yetkiyi büyütür; onaya düşürmek (B3) daraltır.
2. **Gerçek bir hatayı düzeltir (§6.3-A).** `origin/main`'in `rol.yonetir` satırı
   B3'ün üzerine **alınmamalıdır**; sıra B3'teki gibi (kapsam → rol) kalmalıdır.
3. **`onaylayanIdler` tip uyumu (§6.3-C)** sayısal/metin kimlik karışıklığına karşı
   fail-safe davranıyor.

`origin/main`'den alınması gereken tek şey `test/aski1_yazma_test.js`'in
**kapsamıdır** (gerçek yazma zinciri + `uygulama.js` plan kaydı denetimi değerli).
İçeriği B3 semantiğine göre **yeniden yazılmalı** (437/444 beklentisi `'dogrudan'`
→ `'talep'`) ya da dosya kaldırılmalıdır. **Çelişen bir testi depoda bırakmak,
hiç test olmamasından daha kötüdür.**


---

## §7 Test kanıtı — B3 HEAD (`c23eb90`) üzerinde

Ölçüm: her betik ayrı ayrı `node` ile çalıştırıldı, `chcp 65001` ile kod sayfası
düzeltildi, `PASS`/`FAIL` satırları regex ile sayıldı. **22/22 betik `exit=0`.**
**(Doğrulanan betik, `exit`, PASS, FAIL)** **[Ç][Ö]**

| # | Betik | exit | PASS | FAIL |
| --- | --- | --- | --- | --- |
| 1 | `test/yetkikapsam.js` | 0 | 216 | 0 |
| 2 | `test/uzmanatama_ui_test.js` | 0 | 66 | 0 |
| 3 | `test/dinamik_yetki_test.js` | 0 | 109 | 0 |
| 4 | `test/sifirlamaguvenlik_test.js` | 0 | 48 | 0 |
| 5 | `test/yetkirol_test.js` | 0 | 55 | 0 |
| 6 | `test/p0a_yetki_test.js` | 0 | 74 | 0 |
| 7 | `test/p0a_uzman_matris_test.js` | 0 | 267 | 0 |
| 8 | `test/aski1_yetki_test.js` | 0 | 77 | 0 |
| 9 | `test/rolparite_test.js` | 0 | 67 | 0 |
| 10 | `test/sema_rls_test.js` | 0 | 71 | 0 |
| 11 | `test/p0b_guvenlik_test.js` | 0 | 47 | 0 |
| 12 | `test/kullanicitest.js` | 0 | 51 | 0 |
| 13 | `test/senkrontest.js` | 0 | 290 | 0 |
| 14 | `test/t1t20_senkron_test.js` | 0 | 48 | 0 |
| 15 | `test/p7_senaryo_test.js` | 0 | 95 | 0 |
| 16 | `test/yayin_kalici_test.js` | 0 | 24 | 0 |
| 17 | `test/onaytest.js` | 0 | 46 | 0 |
| 18 | `test/onayui_test.js` | 0 | 50 | 0 |
| 19 | `test/sagliktest.js` | 0 | 99 | 0 |
| 20 | `test/sagliktoplutest.js` | 0 | 48 | 0 |
| 21 | `test/girisbuluttest.js` | 0 | 33 | 0 |
| 22 | `test/bulutgiristest.js` | 0 | 14 | 0 |
| | **Toplam** | **22×0** | **1895** | **0** |

Ek araçlar (test zincirinin parçası): **[Ç]**

| Araç | Sonuç |
| --- | --- |
| `node tools/kontrol.js` | 959 PASS / 0 FAIL |
| `node tools/belge-test.js` | 28 PASS / 0 FAIL |
| `node tools/acil-tarih-dogrula.js` | 136 PASS / 0 FAIL |
| `node tools/varlik-surum.js --denetle` | "Varlık sürümleri güncel (index.html, 404.html)" · exit 0 |

**Yorum:** B3 dalı **kendi başına yeşil**. Bu, entegrasyonun "acaba B3 zaten
bozuk mu" sorusunu kapatır. Ancak §6.4'teki çelişki nedeniyle **birleştirme
sonrası yeşil olacağı garanti değildir** — `npm test` yeşil görünse bile
`test/aski1_yazma_test.js` zincirde olmadığı için çelişki **maskelenir**.

> Not: 1 numaralı betikte 216 PASS, önceki turda "216" olarak da doğrulandı;
> sayımlar iki bağımsız çalıştırmada **aynı** çıktı. `exit=0` kodu, betiğin
> `process.exitCode` ile FAIL sayısını dışarı bildirdiğini de doğrular.

---

## §8 Sürüm damgası ve `index.html`

- B3 HEAD'de `npm run surum:denetle` → **geçti**, exit 0. **[Ç]**
- `origin/main` `index.html`'de 8 satır değiştirmiş; B3 de `index.html`'e dokunmuş
  (`package.json` 2.28.0 → 2.30.1 sürüm notları vb.). Çakışan 2 blok **yalnız**
  `?v=<hash>` damgaları. **[D]**
- **Kural:** Birleştirme bittikten sonra **mutlaka** `npm run surum` çalıştırılır,
  sonra `npm run surum:denetle` **yeşil olana kadar** elle damga düzeltilmez.
  Damgaları elle birleştirmek (her iki tarafın hash'ini "birleştirmek")
  **yanlış** olur; tek doğru kaynak `tools/varlik-surum.js`'tir.
- `404.html` bu raporda ayrıca denetlenmedi; `--denetle` çıktısı onu da kapsıyor. **[D]**

---

## §9 CI, kanca ve yayın zinciri

| Öğe | B3 | `origin/main` | Entegrasyon etkisi |
| --- | --- | --- | --- |
| `.github/workflows/kontrol.yml` | Yeni: `pull_request` tetikleyicisi, `permissions: contents: read`, `concurrency`, `yayin-paketi` işi, `canli` işi `needs` + `vars.ISG_CANLI_ADRES` | Eski (push:main) | Çakışma yok → **B3 kazanır**. CI artık PR'da da koşar. **[D]** |
| `.githooks/post-commit` | `main` üzerinde otomatik push **kapalı**; push hatası `exit 1` | Eski (otomatik push) | Çakışma yok → **B3 kazanır**. R20'nin "commit = anında yayın" riski azalır. **[D]** |
| `.gitignore` | `yayin-*/`, `*.bundle`, `test/pg-sonuc-*.csv`, `*.lnk` | Değişmemiş | B3 kazanır. Yedek/paket çıktıları artık izlenmez. **[D]** |
| `package.json` | 2.30.1, 19 betikli `test`, `surum`, `yayin`, `yayin:denetle`, `test:p0b`, `test:parite`, `test:sema` vb. | 2.28.0, 5 betikli `test` | Çakışma yok → **B3 kazanır**. **[D]** |
| `_headers`, `robots.txt` | Yeni | Yok | B3 kazanır. Cloudflare/statik sunucu için hazırlık. **[D]** |

**Uyarı:** `post-commit`'in otomatik push'u kapatması, entegrasyonun kendisini
**etkilemez**; ama birleştirme sonrası `main`'e yapılan commit'lerin **elle
push** gerektirdiğini ekibe hatırlatmak gerekir. **[D]**

**`npm test` kapsam boşluğu (G25-A-4):** 22 betiğin **6'sı** zincirde değil:
`onaytest`, `onayui_test`, `sagliktest`, `sagliktoplutest`, `girisbuluttest`,
`bulutgiristest`. Ayrı npm scriptleri var (`test:onay`, `test:saglik`,
`test:bulutgiris` vd.) ama **CI `npm test` çalıştırdığı için bunlar CI'da hiç
koşmuyor**. Entegrasyon fırsatı: zincir 19 → 25 betiğe çıkarılmalı. **[D][Ö]**


---

## §10 `bulut.js` / veri katmanı ve sürüm damgası etkisi

- `assets/js/bulut.js`'e **yalnız B3 dokundu**; `origin/main` bu dosyayı
  değiştirmedi (`git diff --name-only 99ed617..origin/main -- assets/js/bulut.js`
  → boş). Çakışma **yapısal olarak imkânsız**; birleştirmede B3 sürümü aynen
  kalır. **[Ç][D]**
- `yetki.js`'in `YAZMA_ISLEMLERI` sarmalayıcısı **tüm** yazma yollarını tek
  karar noktasından (`yazmaModu`) geçirir. Bu nedenle §6'daki karar **yalnız
  `yetki.js`'i değil**, `uygulama.js`, `sayfalar-rapor.js`, `index.html`
  formlarının **tamamını** etkiler: çakışan 16 bloğun 6 farklı dosyaya dağılmış
  olmasının nedeni budur. **[Ç][D]**
- `index.html`'deki `?v=` damgaları **içerik hash'inden** üretilir
  (`tools/varlik-surum.js`). `yetki.js` birleştirildiğinde hash **değişir**;
  dolayısıyla `index.html`/`404.html` damgaları **zorunlu olarak** yenilenir.
  Bu, §8'deki "önce `npm run surum`, sonra `surum:denetle`" kuralının nedenidir. **[D][Ç]**

---

## §11 Supabase migration durumu (birleştirme ≠ uygulama)

B3, `supabase/migrations/` altına **8 yeni dosya** ekliyor. `supabase/MIGRASYON-DURUM.md`
her birinin durumunu yazıyor. **Git birleştirmesi bu dosyaları depoya alır;
veritabanına UYGULAMAZ.** Uygulama **elle** ve **sırayla** yapılır. **[D][Ç]**

| Dosya | Durum | Not |
| --- | --- | --- |
| `20261109_r4_v2_rol_parite.sql` | **Uygulanabilir — 1. sıra** | Saf fonksiyonlar (`isg_rol_normalize/kanonik/yazar/taniyor`), tabloya bağımlı değil |
| `20261111_b3_p2_sema_onarim.sql` | **Uygulanabilir — 2. sıra** | `isg_oda` + `isg_uyelik` şeması, sütun/CHECK onarımı, RLS |
| `20261112_b3_p3_rls_tek_model.sql` | **Uygulanabilir — 3. sıra** | `isg_uye`/`isg_uye_yazar` + tek RLS seti; **`isg_uyelik.aktif`'e bağlı, sıra bozulamaz** |
| `20261113_b3_p3a_anon_yetki_kapatma.sql` | **Uygulanabilir — 4. sıra** | Dört `isg_rol_*` fonksiyonunda `anon` EXECUTE sızıntısını kapatır |
| `20261110_b3_anon_kapatma.sql` | **ARŞİV — UYGULANMAZ** | Model-1 (`isg_oda_sahip`/`isg_oda_uyelik`) kurar, Model-2 ile çakışır |
| `20261114_p0b_a_anon_kapatma.sql` | **HAZIRLIK — UYGULANMADI** | `anon` rolünü `isg_veri`/`isg_uyelik`/`isg_oda` üzerinden arındırır |
| `20261115_p0b_b_duz_metin_sifre_temizleme.sql` | **HAZIRLIK — UYGULANMADI** | `veri.kullanicilar[].sifre` alanını çıkarır; `isg_p0b` şemasında yedek alır |
| `20261116_p0b_c_yetki_kaynak_tekligi.sql` | **HAZIRLIK — BUGÜN UYGULANAMAZ** | `isg_veri` BEFORE UPDATE trigger; `isg_uyelik` dolmadan kendini durdurur |

**Kritik ayrım:** B3 uygulama kodu (`yetki.js`) `isg_rol_*` fonksiyonlarını
**istemci tarafında** taklit ediyor olabilir; ama gerçek Postgres tarafında
`20261109–20261113` uygulanmadan sema/RLS değişmez. Bu yüzden "kod birleşti" ≠
"güvenlik açığı kapandı". **[Ç]**

**Doğrulanmayan:** Bu raporda **gerçek bir PostgreSQL'e karşı hiçbir migration
çalıştırılmadı**, RLS politikalarının etkisi ölçülmedi. `sema_rls_test.js` (71 PASS)
muhtemelen **statik metin/desen** denetimi yapıyor, canlı DB doğrulaması değil. **[E]**

`calisma/r4-v2-hazirlik` dalındaki `20261109_r4_v2_auth_rls.sql` bu dala
**alınmamalı** (aynı işi farklı bölünmüşlükte yapar, P2/P3 ile çakışır). **[D]**

---

## §12 Risk matrisi

| # | Risk | Olasılık | Etki | Azaltım |
| --- | --- | --- | --- | --- |
| R1 | `yetki.js` yanlış taraftan çözülür → **kapsam dışı yönetici `'dogrudan'`** hatası geri gelir (§6.3-A) | Yüksek (blok sayısı 3, sıra farkı gözden kaçar) | **Yüksek** — yanıltıcı arayüz + reddedilen yazma | Kapsam satırının `rol.yonetir`'den **önce** olduğunu bir test iddiasına bağla |
| R2 | `rol` modelinde **yetki genişlemesi** (`origin/main` semantiği kazanır) | Orta | **Yüksek** — güvenlik regresyonu | §6.5 kararı: B3 semantiği; `aski1_yazma_test.js` yeniden yazılmalı |
| R3 | `kullaniciIdEsit` + `origin/main` yardımcıları karışır → **`ReferenceError`** | Orta | Yüksek — tüm yazma yolları kırılır | `yetki.js`'i **bütün olarak** tek taraftan al, sonra elle düzelt (§6.3 notu) |
| R4 | Çelişen test depoda kalır, `npm test` yeşil → **sahte güven** | **Yüksek** | Yüksek | §6.5: testi yeniden yaz veya kaldır; zincire `aski1_yazma_test.js`'i ekle |
| R5 | Migration'lar "birleşti" sanılıp **uygulanmış** sayılır | Orta | **Yüksek** — açık açık kalır | §11 tablosu; `MIGRASYON-DURUM.md` tek kaynak |
| R6 | Sürüm damgaları elle birleştirilir → **`surum:denetle` kırmızı** | Yüksek | Düşük | `npm run surum` (§8) |
| R7 | 6 betik CI'da koşmuyor (§9) | Yüksek | Orta | Zinciri 19 → 25'e çıkar |
| R8 | `post-commit` main push'unu kapatmış → **yayın unutulur** | Orta | Orta | `git push origin main` elle; `yayin:denetle` ile doğrula |


---

## §13 Önerilen entegrasyon sırası (uygulama planı, bu raporda YAPILMADI)

Amaç: `origin/main` ile `calisma/b3-guvenlik`'i **kayıpsız** birleştirmek ve
§6'daki anlamsal kararı **bilinçli** vermek. Sıra bağlayıcıdır. **[Ö]**

| Adım | Komut / eylem | Kapı (gate) |
| --- | --- | --- |
| 0 | `git fetch origin --prune` | `origin/main` = `85e5123` doğrula |
| 1 | Entegrasyon dalı: `git switch -c entegrasyon/main-b3 origin/main` (veya B3'ten) | Temiz çalışma ağacı |
| 2 | `git merge calisma/b3-guvenlik` → çakışmalar §5 tablosundaki 6 dosya | `git status` = 6 `UU`, 16 blok |
| 3 | `index.html` → `git checkout --ours` **tercih edilmez**; önce `--theirs`, sonra `npm run surum` | `surum:denetle` yeşil |
| 4 | `sayfalar-rapor.js`, `README.md` → metin birleştirme (iki tarafın da eklemeleri korunur) | Gözle okuma |
| 5 | `uygulama.js`, `tools/kontrol.js` → B3 tabanı + `origin/main`'in yeni kontrol satırları elle taşınır | `node tools/kontrol.js` = 0 FAIL |
| 6 | **`yetki.js` → B3 sürümü bütün olarak** (§6.5); `origin/main` katkısı yok | — |
| 7 | **`test/yetkikapsam.js` → B3 sürümü** (319. satır `'talep'` korunur) | Bu dosya yeşil |
| 8 | **`test/aski1_yazma_test.js`** → 437/444 beklentileri `'talep'`e çevrilerek yeniden yaz **veya** dosyayı kaldır | Elle `node test/aski1_yazma_test.js` = 0 FAIL |
| 9 | `package.json` → B3 (2.30.1, 19 betik) + zincire 6 eksik betiği ekle (§9) | `npm test` = 25 betik |
| 10 | `npm run surum` → `git add -A` | `surum:denetle` yeşil |
| 11 | Tam doğrulama | `npm test` + `test:onay` + `test:saglik` + `test:giris` + `test:bulutgiris` + `surum:denetle` |
| 12 | Birleştirmeyi commit'le (mesajda §6 kararı gerekçelenir) | `post-commit` main'de push **yapmaz** → elle `git push` |
| 13 | Yayın | `npm run yayin` → `npm run yayin:denetle` |
| 14 | Migration'lar | §11 sırasıyla **elle**; `MIGRASYON-DURUM.md` güncelle |

**Adım 8 kritik:** Testi yeniden yazmak, çelişkiyi **görünür** kılar. Kaldırmak
ise sessizleştirir; ikisi de kabul edilebilir, ama **dokunmadan bırakmak kabul
edilemez** (R4).

---

## §14 Doğrulanmayanlar ve varsayımlar

| # | Konu | Durum |
| --- | --- | --- |
| 1 | Gerçek PostgreSQL üzerinde migration/RLS davranışı | **Doğrulanmadı** — hiçbir SQL çalıştırılmadı. **[E]** |
| 2 | `sema_rls_test.js`'in canlı DB'ye mi yoksa statik metne mi baktığı | **Doğrulanmadı** (71 PASS yalnız "yeşil" der). **[E]** |
| 3 | `onayYetkisi`'nde `mod !== 'onayli'` kapısının kaldırılmasının (§6.3 notu) yetki genişlemesi olup olmadığı | **Karar gerekiyor**; iş kuralı sahibi onaylamalı. **[E]** |
| 4 | `origin/main`'in `rol.yonetir` sıra hatasının (R1) üretimde fiilen tetiklenip tetiklenmediği | **Doğrulanmadı** — hangi yöneticilerin kapsamı dışı işyeri denediği bilinmiyor. **[E]** |
| 5 | Supabase `vars.ISG_CANLI_ADRES` / Access arkasındaki canlı adres | **Doğrulanmadı** — CI'da tanımlı olup olmadığı bu repodan görülemez. **[E]** |
| 6 | Cloudflare Pages yapılandırmasının `_headers`/`robots.txt` ile uyumu | **Doğrulanmadı** — panel erişimi gerekir. **[E]** |
| 7 | `README.md` otomatik birleşen içeriğin **anlamsal** tutarlılığı | **Doğrulanmadı** — §6 kararından sonra elle okunmalı. **[E]** |
| 8 | `origin/main`'in 2 commit'inin (`8689450`, `85e5123`) arkasındaki iş kararı | **Varsayım**: bilinçli model seçimi. Commit mesajları bunu destekliyor ama onay belgesi görülmedi. **[E]** |

Gösterim: **[Ç]** = komutla doğrulandı, **[D]** = depo içeriğinden okundu,
**[Ö]** = öneri/yorum, **[E]** = doğrulanmadı/varsayım.


---

## §15 Kapsam dışı ve izlenmeyen dosyalar

Entegrasyon analizi **kod ve sözleşme** düzeyinde tutuldu. Aşağıdakiler
**kapsam dışıdır** ve birleştirme kararını etkilemez: **[D][Ö]**

- `git status --porcelain --untracked-files=normal` → **26 izlenmeyen dosya**.
  Bunların tamamı **rapor/analiz belgeleridir** (`test/R16…R25-*.md`,
  `GECE-GOREVI-*.md`, `test/H-9-*.md`, `test/D-2-*.md` vb.) — hiçbiri
  uygulama kodu, test betiği veya migration değil. Bu belgeler **B3 dalında
  izlenmiyor**; birleştirme onları **etkilemez**, `git clean` ile silinmemelidir.
- `yayin-*/`, `*.bundle`, `test/pg-sonuc-*.csv`, `*.lnk` → B3 `.gitignore`'a
  ekledi; yedek/paket çıktıları artık izlenmiyor (§9).
- `calisma/r4-v2-hazirlik` dalı → bu kapsamın **dışında**; §11'deki uyarı dışında
  incelenmedi.
- Canlı ortam (Supabase / Cloudflare) → §14/4–6.
- Kod düzeyinde **hiçbir dosya değiştirilmedi**; bu görev salt okunur.

---

## Kapanış — salt okunur kanıtı

Bu görevin **tek yazma işlemi** bu rapor dosyasıdır. Ölçüm: **[Ç]**

| Kontrol | Komut | Sonuç |
| --- | --- | --- |
| Takip edilen dosya değişikliği | `git status --porcelain --untracked-files=no` | **0 satır** |
| Stash | `git stash list` | **0 kayıt** |
| HEAD | `git rev-parse HEAD` | `c23eb901…` (**değişmedi**) |
| İzlenmeyen dosya | `git status --porcelain --untracked-files=normal` | 26 (tamamı rapor) |
| Dal | `calisma/b3-guvenlik` | **değişmedi** |
| Merge / commit / push | — | **Yapılmadı** |
| Checkout / reset / branch | — | **Yapılmadı** |

**Üretilen tek artefakt:** `test/R25-A-MAIN-B3-GUVENLIK-SALT-OKUNUR-ENTEGRASYON-ANALIZI.md`

## Tutarlılık özeti (tek bakışta)

| Olgu | Değer | Bölüm |
| --- | --- | --- |
| Gerçek hedef dal | `origin/main` = **`85e5123`** (yerel `main` = `99ed617` **bayat**) | §2 |
| Ayrışma | `origin/main...B3` = **2 / 3** → **fast-forward DEĞİL** | §2 |
| Çakışan dosya | **6** | §5 |
| Çakışan blok | **16** | §5 |
| Otomatik birleşen | `README.md`, `bulut.js`, `package.json`, `.github/`, `.githooks/`, `.gitignore` | §3/§4/§9 |
| Anlamsal çakışma | `yetki.js`, `test/yetkikapsam.js`, `tools/kontrol.js`, `uygulama.js` | §5 |
| Mekanik çakışma | `index.html` (damga) | §8 |
| Testler (B3 HEAD) | **22 betik / 1895 PASS / 0 FAIL / hepsi exit=0** | §7 |
| CI kapsamı | `npm test` = **19** betik; **6** betik dışarıda | §9 |
| Migration | **8** dosya: 4 uygulanabilir, 1 arşiv, 3 hazırlık | §11 |
| Kritik karar | `rol` modeli: B3 = `'talep'` vs `origin/main` = `'dogrudan'` | §6 |
| Tavsiye | **Doğrudan merge YOK**; entegrasyon dalı + B3 semantiği + test onarımı | §13 |

*Rapor sonu.*

