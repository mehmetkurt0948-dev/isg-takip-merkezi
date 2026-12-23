# H.9-K6-A2 — KRİTİK HESAP, OTOMATİK YETKİLİ KULLANICI VE PAROLA GÜVENLİĞİ DENETİMİ

**Proje:** İSG Takip Merkezi (`isg-takip-merkezi`)
**Görev kodu:** H9-K6-A2
**Görev türü:** Salt okunur güvenlik incelemesi (P0)
**Rapor dosyası:** `test/H-9-K6-A2-HESAP-PAROLA-GUVENLIK-DENETIMI.md`
**Durum:** TAMAMLANDI (canlı sistem durumu maddeleri hariç — bkz. §13)

---

## 0. Yöntem, sınırlar ve kanıt sınıfları

**Yapılanlar (yalnız okuma):** `git rev-parse` / `git show main:…` / `git diff --name-only` /
`git ls-files` / `git check-ignore`, dosya okuma, desen arama (`Select-String`, kod arama).

**Yapılmayanlar (0 adet):** kaynak/yayın/migration değişikliği, dosya oluşturma-silme-kopyalama
(rapor hariç), hesap/parola işlemi, giriş denemesi, oturum işlemi, HTTP/API isteği, Supabase
bağlantısı, CLI, SQL çalıştırma, GRANT/REVOKE/DDL/DML, git commit/push/merge/checkout/reset,
deploy, `yayin-hazirla.js`, test çalıştırma.

**Kanıt sınıfları:** `[Ö]` kullanıcı/sistem çıktısıyla ölçülen · `[D]` dosyada doğrudan bulunan ·
`[Ç]` kanıttan çıkarılan · `[H]` doğrulanmamış hipotez · `[E]` eksik kanıt.

**Maskeleme ilkesi:** Bu raporda hiçbir gerçek parola, e-posta, anon anahtar veya oda kodu tam
olarak yazılmaz. Değerler `<ESKI_VARSAYILAN_PAROLA>`, `<KISISEL_EPOSTA_MASKELENDI>`, `(anon JWT — maskelendi)`,
`<ORTAK_ODA_KODU_MASKELENDI>****-****-*******` biçiminde maskelenmiştir. Tam değerler dosyalarda durur; rapor bunları
**çoğaltmaz**. Satır numarası + maskeli değer, kanıt için yeterlidir.

**Önemli ayrım:** Bir alanın kodda bulunması, gerçek veritabanında da bulunduğunu **kanıtlamaz**.
Canlı DB içeriği bu görevde ölçülmemiştir; bu yüzden "canlıda parola var" ifadesi her yerde
`[Ç]`/`[E]` olarak işaretlenmiştir.

---

## 1. Yönetici özeti

### 1.1 Hüküm

> **Canlı (yayındaki) sürüm, hesap ve parola güvenliği açısından P0 düzeyinde açıktır.**
> Üç bağımsız zincir birleşerek **kimlik doğrulamasız hesap devralma** ve **paylaşılan kayıtta
> düz metin parola** sonucunu üretiyor:
>
> 1. Yayındaki istemci, bilinen sabit parolalı **iki** hesabı her boş cihazda otomatik üretiyor
>    (`yayin/assets/js/depo.js:765-771`, `yayin/assets/js/varsayilan-veri.js:32`).
> 2. Yayındaki istemci, **kayıtlı e-postaları giriş ekranında listeliyor** ve **parola sıfırlamayı
>    istemci tarafında** yapıyor; sıfırlama, yetki sarmalayıcısını `korunmasiz('sifreGuncelle')`
>    ile atlıyor (`yayin/assets/js/giris.js:30-38, 184-198`, `yayin/assets/js/yetki.js:545-549`).
> 3. Yayındaki ve `main`'deki bulut istemcisi **tüm veri nesnesini** (`ISG.depo.al()`) koşulsuz
>    gönderiyor; `sifre` alanı gövdeden **ayıklanmıyor** (`yayin/assets/js/bulut.js:372-397`,
>    `main:assets/js/bulut.js:372-397`). Paylaşılan `isg_veri.veri` JSONB'si `anon` rolüne
>    `for all … using (true)` politikasıyla açık olduğu için bu parolalar **anahtarı bilen herkese**
>    okunabilir hâle gelir (`[Ç]`, politika metni `[D]`).
>
> **Kaynak (HEAD, 2.29.0) bu üç zinciri büyük ölçüde kapatmıştır**, ancak **yayınlanmamıştır**:
> `yayin/` ağacı 05.11.2026 tarihli eski pakettir ve **git dışıdır** (0 izlenen dosya).
> Yani düzeltmeler repoda var, **canlıda yok**.

### 1.2 Bulgu özeti

| # | Bulgu | Yer | Sınıf | Seviye |
|---|---|---|---|---|
| F-01 | Sabit parolalı otomatik **yetkili** hesap (ad + e-posta + 4 haneli düz metin parola) her boş cihazda üretiliyor | `yayin/assets/js/depo.js:765-771` | [D] | **P0** |
| F-02 | Yönetici hesabı sabit **4 haneli düz metin** parolayla doğuyor | `yayin/assets/js/varsayilan-veri.js:32` | [D] | **P0** |
| F-03 | Kullanıcı numaralandırma: giriş hatası **kayıtlı e-postaları listeliyor** | `yayin/assets/js/giris.js:28-38` | [D] | **P0** |
| F-04 | İstemci taraflı parola sıfırlama + `korunmasiz('sifreGuncelle')` → **oturumsuz parola yazma** | `yayin/assets/js/giris.js:184-198`, `yayin/assets/js/yetki.js:545-549, 642` | [D] | **P0** |
| F-05 | Bulut gövdesi tüm veriyi gönderiyor; `sifre` **ayıklanmıyor** (yayın + `main`) | `yayin/assets/js/bulut.js:372,387,397`; `main:assets/js/bulut.js:372` | [D] | **P0** |
| F-06 | Paylaşılan JSONB `anon` rolüne tam okuma/yazma açık; kapatma migration'ı **uygulanmamış** | `yayin/assets/js/bulut.js:744-756`; `supabase/migrations/20261110_b3_anon_kapatma.sql:40` | [D]+[Ç] | **P0** |
| F-07 | HEAD'de hesap devralma zinciri kapatılmış ama **yayınlanmamış** (`main`'e 2 commit uzak) | §2 git durumu | [Ö] | **P0** |
| F-08 | Eski kimlik bilgisi **yorum satırında** duruyor (e-posta + 4 haneli parola) | `assets/js/depo.js:1633-1637`; `main:assets/js/depo.js:1630-1634` | [D] | **P1** |
| F-09 | Oturum imzasız: `localStorage['isgtakip.oturum'] = {kullaniciId, giris}` | `assets/js/yetki.js:155-207` | [D] | **P1** |
| F-10 | Parola yerelde **düz metin** saklanıyor ve **düz metin** karşılaştırılıyor | `assets/js/depo.js:3065, 3164`; `assets/js/giris.js:56` | [D] | **P1** |
| F-11 | 2.29.0 yayınlanırsa **yeni cihazda hiçbir hesap giriş yapamaz** (parola buluta gitmiyor, cihazda yok) | `assets/js/depo.js:3105-3137`; `assets/js/giris.js:47-53` | [Ç] | **P1** |
| F-12 | Oda kodu + anon anahtar yayınlanan istemcide gömülü; oda kodu **döndürülemez ortak sır** | `assets/js/bulut-kimlik.js:32-56` | [D] | **P2** |

### 1.3 Tek cümlelik sonuç

Parola güvenliği **kaynakta kabul edilebilir bir geçiş durumuna** yaklaşmış, **canlıda ise
kimlik doğrulaması fiilen yoktur**; bu nedenle yayın senkronizasyonu ve parola politikası
**kullanıcı kararları verilmeden onaylanamaz**.

---

## 2. Başlangıç Git durumu

`[Ö]` — görev başında ve sonunda aynı komutlarla ölçüldü.

| Ölçüm | Değer |
|---|---|
| Aktif branch | `calisma/b3-guvenlik` |
| HEAD | `5ec6fd099338487f6689f8241d8e096eb10fb078` |
| `main` | `99ed617` |
| `main..HEAD` | **2 commit ileri**, 0 geri |
| Staged | 0 dosya |
| Unstaged | 12 dosya (`README.md`, `assets/js/bulut.js`, `index.html`, `package.json`, `supabase/MIGRASYON-DURUM.md`, `test/*` ×6, `tools/kontrol.js`, `tools/yayin-hazirla.js`) |
| Untracked | 9 girdi (5 H-9 raporu + `20261113_…sql` + `D-2-C-4-2-…md` + `Resimler.lnk` + `pg-sonuc-…csv`) |
| `yayin/` izlenen dosya | **0** (`.gitignore:9: yayin/`) |
| `yayin/` envanteri | 28 dosya / 1.260.493 B |
| Bu görevden önce hedef rapor | **yok** (üzerine yazma riski yoktu) |

Önceki H.9 raporlarının **dördü de** mevcut ve okundu (yalnız bağlam için; iddiaları
bağımsız doğrulanmadıkça kabul edilmedi):

- `test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md` — var (26.114 B)
- `test/H-9-K6-A0-YAYIN-SENKRONIZASYON-INCELEMESI.md` — var (36.909 B)
- `test/H-9-GECE-GUVENLIK-DENETIM-RAPORU.md` — var (63.775 B)
- `test/H-9-K6-A1-YAYIN-MARUZIYET-VE-SENKRONIZASYON-PLANI.md` — var (47.906 B)

> `yayin/` git dışı olduğu için **tek kopya**dır: bu dizinde yapılacak bir `rmSync` ya da yanlış
> düzenleme geri alınamaz. Bu görevde `yayin/` altında **hiçbir** işlem yapılmadı.

---

## 3. Otomatik yetkili hesap mekanizması (Alt Görev A)

### 3.1 Kanıt — yayın ağacı (canlı istemci)

`[D]` `yayin/assets/js/depo.js:759-772`:

```js
759 |     var kullaniciVar = (veri.kullanicilar || []).length > 0;
760 |     if (!kullaniciVar && typeof ISG.YONETICI_HESAP === 'function') {
763 |       veri.kullanicilar = ISG.YONETICI_HESAP();
764 |
765 |       /* <KISI_ADI_MASKELENDI> EKLE: <KISISEL_EPOSTA_MASKELENDI> hesabı her cihazda yerel olarak
766 |       olsun, bulut senkronizasyonu kapalıysa bile giriş yapılabilsin. */
767 |       veri.kullanicilar.push({
768 |         id: 'u2', adSoyad: '<KISI_ADI_MASKELENDI>', eposta: '<KISISEL_EPOSTA_MASKELENDI>',
769 |         sifre: '<ESKI_VARSAYILAN_PAROLA>', rol: 'yetkili', gorev: 'İSG Güvenliği Uzmanı',
770 |         isyerleri: [], aktif: true, sonGiris: ''
771 |       });
772 |     }
```

`[D]` `yayin/assets/js/varsayilan-veri.js:30-35` — yönetici hesabı da sabit parolalı doğuyor:

```js
30 |   ISG.YONETICI_HESAP = function () {
31 |     return [{
32 |       id: 'u1', adSoyad: '<KISI_ADI_MASKELENDI>', eposta: '<KISISEL_EPOSTA_MASKELENDI>', sifre: '<ESKI_VARSAYILAN_PAROLA>',
33 |       rol: 'yonetici', gorev: 'İSG yöneticisi', isyerleri: [], aktif: true, sonGiris: ''
34 |     }];
```

### 3.2 Kanıt — kaynak (HEAD, 2.29.0)

`[D]` `assets/js/depo.js:1630-1639`: `<KISI_ADI_MASKELENDI> EKLE` bloğu **yoktur**; yalnız yönetici hesabı eklenir.
`[D]` `assets/js/varsayilan-veri.js:57-63`: `sifre: ''`, `ilkKurulum: true` — parola yoktur.
`[D]` `assets/js/depo.js:1950-1953, 3105-3137`: paylaşılan kayıttan gelen `sifre` **silinir**
(`sifreAktarimi` kapalıyken).
`[D]` `main:assets/js/depo.js:1627-1636`: tohum hesap kaldırılmış, **ancak yorumda eski kimlik
bilgisi duruyor** (bkz. F-08).

### 3.3 On iki sorunun cevabı

| # | Soru | Cevap | Kanıt |
|---|---|---|---|
| 1 | Hangi fonksiyon içinde oluşturuluyor? | `veriTamamla()` (göç/normalizasyon fonksiyonu) içinde, `kullanicilar` boşsa | `yayin/assets/js/depo.js:759-772` [D] |
| 2 | Hangi koşulda çalışıyor? | `veri.kullanicilar.length === 0` **ve** `ISG.YONETICI_HESAP` tanımlı | aynı yer [D] |
| 3 | Yalnızca boş yerel depoda mı? | Evet: `veriTamamla` yalnız `kullanicilar` boşken tohumlar. Bulut verisi çekilmiş ve kullanıcı içeriyorsa **çalışmaz** | [D] |
| 4 | Her yeni cihazda yeniden oluşturulabiliyor mu? | **Evet.** Her yeni tarayıcı/profil (temiz `localStorage`) — ve bulut kapalıysa her cihaz — hesabı yeniden üretir | [Ç] |
| 5 | İlk çalıştırmada kullanıcıya bildirim? | **Hayır.** Hiçbir uyarı/bildirim yok; hesap sessizce listeye eklenir | [D] (blokta UI çağrısı yok) |
| 6 | Hangi role atanıyor? | `rol: 'yetkili'` (yönetici değil; **işyeri ataması boş**) | `:769` [D] |
| 7 | Yetki kontrolü nerede? | `ISG.yetki` sarmalayıcıları (`YAZMA_ISLEMLERI`, `ADMIN_KORUMA`) yazma yolunda; **girişte** parola karşılaştırması `giris.js` | `yayin/assets/js/yetki.js:551-560`, `yayin/assets/js/giris.js:40-46` [D] |
| 8 | Başka kullanıcıların verisine erişebilir mi? | `isyerleri: []` olduğu için işyeri kapsamı **yok**; ancak yönetici iki ekran (Kullanıcılar, ayarlar) dışında veri ekranlarında "atama yok" uyarısı alır. Kapsam atanırsa tam yetkili olur. **Bulut ortaksa tüm oda verisi istemciye iner** → kapsam yalnız istemci filtresidir | [Ç] |
| 9 | Bulut senkronizasyonuna dahil mi? | **Evet.** `kullanicilar` gövde alanları arasında; yayın istemcisi tüm nesneyi gönderir → **parolasıyla birlikte** | `yayin/assets/js/bulut.js:372-397` [D] |
| 10 | Silinse bile tekrar oluşturulur mu? | **Evet** — liste tamamen boşalırsa (ör. `sifirla`, tüm kullanıcıların silinmesi, yeni cihaz) tohum yeniden eklenir. Tek bir kullanıcı kalsa bile `u2` **geri gelmez** (koşul liste boşluğu) | [D]+[Ç] |
| 11 | Kaynak/yayın davranış farkı? | **Kritik fark var:** kaynakta tohum yok, parola boş + `ilkKurulum`; yayında sabit parolalı iki hesap | §8 tablo [D] |
| 12 | Testlerde kapsanmış mı? | **Hayır.** Ne tohum hesap ne de "yeniden oluşturma" senaryosu test edilir; testler kaynak ağacına koşar (tohum yok) | §14 [D] |

### 3.4 Teorik davranış ile gerçek DB durumu

- **Teorik (kanıtlı):** Yayındaki istemci, boş depoda `u1` (yönetici, sabit parola) + `u2` (yetkili,
  sabit parola) üretir ve ikisini de paylaşılan kayda **parolasıyla** yazar.
- **Gerçek DB:** Bu satırların canlıda bulunup bulunmadığı **ölçülmedi** `[E]`. Ancak yayındaki
  istemci bugüne kadar en az bir kez buluta yazdıysa, bu iki hesabın `sifre` alanıyla birlikte
  `isg_veri.veri` içinde durma ihtimali yüksektir `[Ç]`. Ölçüm için §10/S-1…S-4.

---

## 4. Parola yaşam döngüsü (Alt Görev B)

Sütunlar: **fonksiyon / dosya:satır / veri kaynağı → hedef / biçim / yetki / buluta aktarım**.

| # | Aşama | Fonksiyon · dosya:satır | Kaynak → hedef | Biçim | Yetki kontrolü | Buluta aktarım |
|---|---|---|---|---|---|---|
| 1 | İlk parola oluşturma (yayın) | doğrudan `varsayilan-veri.js:32` literal | kod → `kullanicilar[]` | düz metin, 4 hane | yok | **Evet** (yayın bulut.js) |
| 2 | Varsayılan parola atama (kaynak) | `ISG.YONETICI_HESAP` `varsayilan-veri.js:57-63` | kod → `kullanicilar[]` | **boş** + `ilkKurulum:true` | yok | Hayır (`sifre:''`) |
| 3 | Parola saklama | `depo.kaydet` `depo.js:1930-1943`; `depo.yukle` `:1946-1964` | bellek → `localStorage['isgtakip.v4']` | **düz metin JSON** | yok (cihaz sahibi) | dolaylı: aynı nesne gönderilir |
| 4 | Parola okuma | `kullaniciEpostaBul` `depo.js:3018-3025` | `localStorage` → bellek | düz metin | yok | — |
| 5 | Parola karşılaştırma | `kullaniciDogrula` `giris.js:38-58` (kaynak) / `yayin/giris.js:40-46` | form → `kullanici.sifre` | **düz metin `!==`** | yok (kimlik kanıtı yok) | — |
| 6 | Parola değiştirme | `depo.sifreGuncelle` `depo.js:3062-3075`; sarmalayıcı `yetki.js:1814-1838` | form → `kullanici.sifre` | düz metin | **var**: oturum + kendi şifresi / sistem geneli yönetici (`yetki.js:1819-1833`) | Hayır (kaynak) / **Evet** (yayın) |
| 7 | Parola sıfırlama | kaynak: **kapalı** `giris.js:156-174, 480`; yayın: `kodGonder/kodDogrula/sifreSifirla` `yayin/giris.js:138-198` | yayın: `localStorage['isgtakip.sifirlama']` | 6 hane düz metin kod | **yok** — `Y.korunmasiz('sifreGuncelle')` `yayin/giris.js:188` | Evet (sonraki yazma) |
| 8 | Parola aktarımı (bulut) | `gonderiGovdesi` `bulut.js:1012-1031`; `gonder` `:1261`; `ilkYaz` `:1141` | `ISG.depo.al()` → HTTPS gövde | düz metin (kaynak: ayıklanır) | `yazmaEngeli()` (yalnız yazma hakları) | **kaynak: hayır; `main`/yayın: evet** |
| 9 | Bulut senkronizasyonu (okuma) | `yukle` `depo.js:1946-1964` → `sifreKuraliUygula` `:3111-3137` | uzak JSON → yerel | düz metin; gelen `sifre` **silinir** | yok | — |
| 10 | Yedekleme / dışa aktarma | `iceAktar` `depo.js:2016+` (yalnız içe); **dışa aktarma yok** | — | — | oturum + `ADMIN_KORUMA` | — |
| 11 | Kullanıcı silme | `depo.kullaniciSil` `depo.js:3174-3181` | `kullanicilar[]` | — | `ADMIN_KORUMA` (`yetki.js`) | Hayır (silme yayılmaz) |
| 12 | Oturum kapatma | `yetki.oturumKapat` `yetki.js:209-218`; `giris.cikis` `giris.js:77-80` | `localStorage['isgtakip.oturum']` silinir | `{kullaniciId, giris}` | — | — |

### 4.1 Ayrıntılı kanıtlar

**Saklama (3).** `[D]` `depo.js:1936`: `localStorage.setItem(ANAHTAR, JSON.stringify(depoDurumu.veri))`.
`kullanicilar[]` içindeki `sifre` alanı olduğu gibi serileşir. Anahtar: `isgtakip.v4`
(`depo.js:6`). `localStorage` **şifrelenmez**; aynı tarayıcı profilini kullanan her süreç/kişi
okuyabilir.

**Karşılaştırma (5).** `[D]` `giris.js:56`:
`if (String(kullanici.sifre || '') !== String(sifre || '')) { throw kimlikHatasi(); }`
Sabit zamanlı karşılaştırma yok, hash yok; **saldırganın elinde kullanıcı listesi varsa** doğrulama
tamamen istemcide ve atlatılabilir (bkz. F-09: oturum imzasız).

**Değiştirme (6).** Kaynakta iki kapı vardır: (a) `yetki.js:1819-1837` sarmalayıcısı,
(b) `depo.ilkSifreBelirle` `depo.js:3149-3172` yalnız bulut **kapalıyken** çalışır
(`ISG.bulutYapilandirilmis()` → hata). Bu ikinci yol oturumsuzdur ama dar kapsamlıdır ve
paylaşılan kayıt yapılandırılmışsa **kendini reddeder** — doğru tasarım `[D]`.

**Sıfırlama (7).** Yayında kod istemcide üretilir (`yayin/giris.js:97-104`), `localStorage`'a yazılır
(`:90-95`), aynı istemcide doğrulanır (`:162-182`) ve posta tanımlı değilse **kod ekrana basılır**
(`postaTanimli()` false → `sonuc.neden='tanimsiz'`, arayüz kodu gösterir). Yani "doğrulama"nın
saldırgan tarafından yazılabilir olması dışında engel yoktur. Kaynak bu akışı **tamamen kaldırmıştır**
`[D]` `giris.js:156-174`.

**Aktarım (8).** Kaynak iki ayrı kapı kullanır: gövde **açık alan listesi** (`GOVDE_ALANLARI`,
`bulut.js:996-1002`) + kullanıcı kayıtlarında `sifre` **filtresi** (`:1020-1029`). Filtre yalnız
`sifreAktarilirMi()` false iken uygulanır; `true` yapılırsa düz metin parola **bilerek** gönderilir
(`bulut-kimlik.js:48-56` yorumu bunu açıkça yazar).

**Okuma (9).** `[D]` `depo.js:3129`: `if (!aktarim) { delete kisi.sifre; }` — paylaşılan kayıttan
gelen parola **hiçbir zaman güvenilmez**; cihazda kayıtlı parola varsa geri konur (`:3130-3133`) ki
kullanıcı kilitlenmesin. Bu davranış yalnız **kaynakta** vardır.

**Yedek/dışa aktarma (10).** `[D]` Uygulamada tam veri **dışa aktarma** işlevi yok; yalnız
`iceAktar` var. Bu, `yayin/` için tek kopya riskini (bkz. §2) artırır; parola açısından ise
"yedek dosyasında parola" riski **şu an yok** `[D]` — ancak bir yedek özelliği eklenirse
`sifre` alanı varsayılan olarak dışa aktarılacaktır `[H]`.

**Kullanıcı silme (11).** `[D]` `kullaniciSil` yalnız yerel listeden siler; `senkron.silinen`
mezar taşı **yazmaz** → diğer cihaz/bulut kaydı hesabı geri getirebilir `[Ç]`. Parola sızıntısı
açısından: silinen hesabın parolası bulut gövdesinde kalıyorsa **hâlâ okunabilir**.

**Oturum kapatma (12).** `[D]` Yalnız `localStorage` kaydı silinir; sunucuda oturum/kod yok (Auth
yok). Kopyalanmış bir `isgtakip.oturum` değeri çıkıştan sonra da geçerlidir `[Ç]`.

---

## 5. Yerel depolama ve parola güvenliği

| Depo anahtarı | İçerik | Parola var mı? | Kanıt |
|---|---|---|---|
| `isgtakip.v4` | Tüm iş verisi + `kullanicilar[]` | **Evet**: her hesapta `sifre` (düz metin) | `depo.js:6, 1936` [D] |
| `isgtakip.v3`, `isgtakip.v2` | Eski sürümler (okunup taşınır) | **Evet**, taşınana kadar durur | `depo.js:7` [D] |
| `isgtakip.oturum` | `{kullaniciId, giris}` | Hayır (ama **imzasız kimlik kanıtı**) | `yetki.js:9, 155-207` [D] |
| `isgtakip.sifirlama` | Sıfırlama kodu + e-posta + son geçerlilik | **Evet**, 6 haneli kod | yalnız yayın: `yayin/giris.js:76-95` [D] |
| `isgtakip.saglik.kasa` | Şifreli sağlık gövdesi (`sg2:`) | Hayır (ayrı kasa) | `depo.js:3383-3386` [D] |

**Değerlendirme:**

1. `localStorage` tarayıcı profilinde **düz metin** durur; disk şifrelemesi yoktur. Aynı makinedeki
   başka bir kullanıcı/uzantı okuyabilir `[D]`.
2. `isgtakip.v4` aynı zamanda **bulut gövdesinin kaynağıdır** (`gonderiGovdesi` → `ISG.depo.al()`),
   yani "yerelde düz metin" ile "bulutta düz metin" aynı kök nedene bağlıdır.
3. `sifreAktarimi:false` yalnız **buluta yazmayı** engeller; **yerel düz metin saklamayı
   engellemez**. Bu, görev tanımındaki 5. iddiayı **doğrular** `[D]`.
4. Oturum kaydı **kullanıcı kimliğinden** ibarettir; rol/kapsam her çağrıda `kullanicilar[]`
   kaydından **istemcide** yeniden hesaplanır (`yetki.js:175-196`). Dolayısıyla `localStorage`
   düzenleyebilen biri (a) rolünü yükseltebilir, (b) başka kullanıcının kimliğiyle oturum açabilir.
   Bu, istemci mimarisinin **kabul edilmiş sınırıdır** ve yalnız sunucu tarafı Auth+RLS ile kapanır
   `[D]+[Ç]`. Testler bu açığı "bilinen açık" olarak belgeler
   (`test/p7_senaryo_test.js:238-250`).
5. Sağlık verisi ayrı kasada ve `saglikTakip: []` olarak gövdeye yazılır (`bulut.js:1018-1019`) —
   **parola ile aynı kaderi paylaşmaz**, bu doğru tasarımdır `[D]`.

---

## 6. Buluta parola aktarım analizi (Alt Görev C)

### 6.1 Kaynak (HEAD) — iki kapılı savunma

`[D]` `assets/js/bulut.js:990-1031`:

```js
 996 |   var GOVDE_ALANLARI = [
 997 |     'surum', 'olusturma', 'ayarlar',
 998 |     'kurumlar', 'isyerleri', 'kullanicilar', 'personel',
 999 |     'egitimler', 'riskler', 'olaylar', 'dosyalar', 'belgeler',
1000 |     'planlar', 'tespitler', 'riskEkipleri', 'acilPlanlar', 'mevzuat',
1001 |     'talepler', 'denetim', 'senkron'
1002 |   ];
1012 |   function gonderiGovdesi() {
1013 |     var veri = ISG.depo.al() || {};
1014 |     var kopya = {};
1015 |     GOVDE_ALANLARI.forEach(function (alan) {
1016 |       if (veri[alan] !== undefined) { kopya[alan] = veri[alan]; }
1017 |     });
1019 |     kopya.saglikTakip = [];
1020 |     if (Array.isArray(kopya.kullanicilar) && !sifreAktarilirMi()) {
1021 |       kopya.kullanicilar = kopya.kullanicilar.map(function (kisi) {
1024 |         Object.keys(kisi).forEach(function (alan) {
1025 |           if (alan !== 'sifre') { temiz[alan] = kisi[alan]; }
1026 |         });
```

Kullanım yerleri: `gonder()` → `:1261` (`PATCH` gövdesi `{veri: govde}`), `ilkYaz()` → `:1141`
(`POST` gövdesi `[{oda, veri: gonderiGovdesi()}]`). **İki yazma yolu da aynı fonksiyondan geçer**,
üçüncü bir yazma yolu yoktur `[D]`.

### 6.2 `main` ve yayın — tek kapı bile yok

`[D]` `main:assets/js/bulut.js:372`: `var govde = ISG.depo.al();`
`[D]` `:387`: `body: { veri: govde, guncelleme: zaman }` (PATCH)
`[D]` `:397`: `body: [{ oda: durum.ayar.oda, veri: govde, guncelleme: zaman }]` (POST, upsert)
`[D]` `yayin/assets/js/bulut.js` **birebir aynı** (372/387/397) — dosya 823 satır, kaynak 1912.

Yani `main` ve canlı istemcide `GOVDE_ALANLARI`, `gonderiGovdesi`, `sifreAktarilirMi` **yoktur**;
`veri.kullanicilar[].sifre` olduğu gibi HTTPS gövdesine girer.

### 6.3 Dokuz sorunun cevabı

| # | Soru | Cevap | Kanıt |
|---|---|---|---|
| 1 | Kullanıcı verileri hangi nesneden alınıyor? | `ISG.depo.al()` (tüm veri) — kaynakta açık alan listesiyle kopyalanır, `main`/yayında **doğrudan** | `bulut.js:1013` / `main:bulut.js:372` [D] |
| 2 | Parola alanları gönderimden önce ayıklanıyor mu? | **Kaynak: evet** (`:1020-1029`). **`main`/yayın: hayır** | [D] |
| 3 | Ayıklama yalnız `sifreAktarimi`'ye mi bağlı? | Evet; bayrak `false` (varsayılan) iken ayıklanır. `true` yapılırsa düz metin gönderilir | `bulut-kimlik.js:48-56` [D] |
| 4 | Ayar kapalı olsa bile başka aktarım yolu var mı? | **Kaynakta yok** (tek gövde üreticisi). **`main`/yayında ayar hiç okunmaz** → yol zaten açık | [D] |
| 5 | Kullanıcı parolası ortak JSONB'ye yazılabilir mi? | **Kaynakta:** yalnız bilinçli `sifreAktarimi:true` ile. **`main`/yayında: her zaman** | [D] |
| 6 | Parola değişikliği bulut verisini etkiler mi? | `sifreGuncelle` → `depo.kaydet` → `degisiklikNo` artar → sonraki `gonder()` yeni gövdeyi yazar. Yani **evet**, bir sonraki eşitlemede buluta gider (yayın/`main`) | `yetki.js:1819-1837`, `bulut.js:1261` [D]+[Ç] |
| 7 | Kaynak ve yayın davranışı aynı mı? | **Hayır.** Kaynak: 2 kapı; yayın: 0 kapı | §8 [D] |
| 8 | `main` dalındaki davranış? | Tüm nesne gönderilir; `sifre` ayıklanmaz | `main:bulut.js:372` [D] |
| 9 | HEAD ile `main` arasında fark? | **Var**: HEAD 2 kapı ekler (`GOVDE_ALANLARI` + filtre) ve `depo.sifreKuraliUygula` ile gelen parolayı siler. `main` bunların hiçbirini içermez | [D] |

> **Sonuç:** "`sifreAktarimi:false` yalnızca yazmayı kapatıyor, okumayı değil" iddiası
> **kaynak için yanlıştır** (okuma da temizlenir: `depo.js:3129`), **`main`/yayın için ise
> eksik kalır**: oralarda bayrak hiç okunmadığı için hem yazma hem okuma açıktır `[D]`.

---

## 7. Parola içerebilecek veri yapıları envanteri (Alt Görev D)

| Veri yapısı | Kaynak dosya | Hedef | Koruma | Aktarım | Kanıt |
|---|---|---|---|---|---|
| `kullanicilar[]` (genel) | `assets/js/depo.js:1584-1592`, model `README.md §5` | yerel + bulut | **düz metin** `sifre` | Kaynak: koşullu (filtre) · `main`/yayın: **evet** | `depo.js:1591`, `bulut.js:1020-1029` |
| `ISG.YONETICI_HESAP()` (kaynak) | `assets/js/varsayilan-veri.js:57-63` | yerel (boş depo) | `sifre: ''` + `ilkKurulum:true` | Hayır (boş) | [D] |
| `ISG.YONETICI_HESAP()` (yayın) | `yayin/assets/js/varsayilan-veri.js:30-35` | yerel → bulut | **düz metin, 4 hane** | **Evet** | [D] |
| Otomatik `yetkili` hesap (`u2`) | `yayin/assets/js/depo.js:767-771` | yerel → bulut | **düz metin, 4 hane** | **Evet** | [D] |
| `isg_veri.veri.kullanicilar` (JSONB) | kurulum: `KURULUM-BULUT.md:52-58`; yayın betiği `yayin/assets/js/bulut.js:744-756` | Supabase | **yok** (anon tam erişim) `[Ç]` | — | [D]+[E] |
| `isg_veri.veri` diğer alanları (`personel`, `kurumlar`, …) | `bulut.js:996-1002` | bulut | parola alanı **yok** | — | [D] |
| `localStorage['isgtakip.v4']` | `depo.js:6` | cihaz diski | **düz metin** | dolaylı | [D] |
| `localStorage['isgtakip.oturum']` | `yetki.js:9` | cihaz diski | **imzasız** | — | [D] |
| `localStorage['isgtakip.sifirlama']` | `yayin/assets/js/giris.js:76` | cihaz diski | düz metin kod | — | [D] |
| Test/demo verisi | `tools/demo-veri.js`, `test/*.js` | yalnız test | sentetik (`'2468'`, `'cihaz-parolasi-1'` vb.) | Hayır | [D] |
| Yedek/dışa aktarma yapısı | **yok** (`iceAktar` yalnız içe) | — | — | — | [D] |
| `main` yorumu (kimlik bilgisi) | `main:assets/js/depo.js:1630-1634` | kaynak kod (git) | **düz metin** | git geçmişi | [D] |
| HEAD yorumu (kimlik bilgisi) | `assets/js/depo.js:1633-1637` | kaynak kod (git) | **düz metin** | git geçmişi | [D] |

> **Envanter ≠ veritabanı kanıtı.** Yukarıdaki tüm satırlar **kod/dosya** kanıtıdır. Hangi
> alanların **gerçek** `isg_veri` satırında bulunduğu §10 sorgularıyla ölçülmelidir `[E]`.

---

## 8. Kaynak / yayın / `main` / HEAD karşılaştırması

| Özellik | Yayın (`yayin/`) | `main` (`99ed617`) | HEAD (`5ec6fd0`, 2.29.0) |
|---|---|---|---|
| `depo.js` satır | 2.254 | 3.096 | 3.474 |
| `bulut.js` satır | 823 | 730 | 1.912 |
| `giris.js` satır | 637 | — | 484 |
| Otomatik `u2` yetkili hesap | **VAR** `:765-771` | yok | **yok** |
| Yönetici sabit parolası | **VAR** `'<ESKI_VARSAYILAN_PAROLA>'` `varsayilan-veri.js:32` | boş + `ilkKurulum` | boş + `ilkKurulum` |
| Kullanıcı numaralandırma | **VAR** `giris.js:30-38` | **VAR** `main:giris.js:30, 42, 611` | genel hata `giris.js:34` |
| İstemci taraflı sıfırlama | **VAR** `giris.js:138-198` | **VAR** `main:giris.js:213+` | yok `giris.js:156-174` |
| `korunmasiz()` kaçış yolu | **VAR** `yetki.js:545-549, 642` | **VAR** `main:yetki.js:1436, 1878` | yok (`yetki.js:1489-1497`) |
| `sifreGuncelle` yetki sarmalayıcısı | **YOK** | **VAR** ama `korunmasiz` ile atlanabiliyor | **VAR** `yetki.js:1814-1838` |
| Bulut gövdesi | tüm nesne `:372` | tüm nesne `:372` | **açık alan listesi + filtre** `:996-1031` |
| Gelen `sifre` temizliği | yok | yok | **VAR** `depo.js:3129` |
| Yorumda kimlik bilgisi | **VAR** `depo.js:765-766` | **VAR** `depo.js:1630-1634` | **VAR** `depo.js:1633-1637` |
| `sifreAktarimi` bayrağı | **YOK** (43 satırlık `bulut-kimlik.js`) | **YOK** | **VAR** (`:56`, `false`) |
| İlk kurulum akışı (`ilkKurulum`) | yok | **VAR** `main:giris.js:82-132` | **VAR** |

**Yorum:** Üç ağaç üç farklı güvenlik seviyesidir:

| Ağaç | Durum | Parola güvenliği |
|---|---|---|
| `yayin/` (05.11.2026) | **canlı olduğu varsayılan paket**, git dışı | **Yok** |
| `main` (`99ed617`) | tohum hesap kaldırılmış, diğer zincirler **açık** | **Yok** |
| HEAD (`5ec6fd0`, 2.29.0) | tüm zincirler kapalı, **2 commit ileri ve yayınlanmamış** | **Geçiş düzeyinde kabul edilebilir** |

Bu üç durumun aynı anda var olması "hangi sürüm canlıda?" sorusunu kritik hâle getirir:
`yayin/` bugün yayınlanırsa **P0 açıklar canlıya çıkar**; HEAD yayınlanırsa açıklar kapanır ama
`main`'e/`main` üzerinden Pages'e gitmedikçe **hiçbir şey değişmez** `[Ç]`.

---

## 9. P0–P3 risk matrisi (Alt Görev E)

| # | Risk | Seviye | Kanıt | İstismar koşulu | Etki | Mevcut koruma | Eksik koruma | Ek kanıt |
|---|---|---|---|---|---|---|---|---|
| R-01 | Düz metin parola saklama | **P1** | [D] | Cihaza/tarayıcı profiline erişim | Tüm hesapların parolası okunur | Yok | Hash/KDF, OS kasası | Cihaz erişim modeli (D-karar) |
| R-02 | Düz metin parola karşılaştırma | **P1** | [D] | İstemci kodunu değiştirme (devtools) | Doğrulama atlanır | Yok | Sunucu tarafı doğrulama | Auth sonrası yeniden ölçüm |
| R-03 | Sabit varsayılan parola | **P0** | [D] | Adresi bilmek yeterli | Yönetici/yetkili olarak giriş | Yok | İlk kurulum zorunluluğu | Canlıda hesap var mı (S-1) |
| R-04 | Otomatik yetkili hesap | **P0** | [D] | Her boş cihaz + bilinen parola | Yetkili kimliğiyle işlem | `isyerleri: []` (kapsam boş) | Tohumun kaldırılması | Canlıda `u2` var mı (S-2) |
| R-05 | Kullanıcı numaralandırma | **P0** | [D] | Giriş ekranına erişim | **Tüm e-posta listesi** ifşa olur; R-06 ile birleşir | Yok | Genel hata metni | — |
| R-06 | Yetkisiz parola sıfırlama | **P0** | [D] | Adres bilmek + tarayıcı | **Hesap devralma** (parola değiştirme) | Yok (`korunmasiz` atlıyor) | Sunucu tarafı kod/akış | Canlı sürüm ölçümü (A1/K4) |
| R-07 | Yetkisiz parola değiştirme | **P0** | [D] | `ISG.yetki.korunmasiz('sifreGuncelle')` konsoldan | **Hesap devralma** | Kaynakta sarmalayıcı var | Yayında sarmalayıcı yok | — |
| R-08 | İstemci tarafında rol yükseltme | **P1** | [D]+[Ç] | `localStorage['isgtakip.v4']` düzenleme | Yönetici rolü, tüm işyerleri | Yok | Sunucu RLS + imzalı token | Auth sonrası yeniden ölçüm |
| R-09 | Paylaşılan JSONB içinde parola | **P0** | [D]+[Ç] | Anon anahtar (yayında gömülü) + oda kodu | Tüm parolalar okunur/yazılır | Kaynakta filtre | RLS + `sifre` alanının kaldırılması | Canlı JSONB sayımı (S-3/S-4) |
| R-10 | Kaynak/yayın sürüm farkı | **P0** | [Ö]+[D] | Yayının eski paket olması | Düzeltmeler canlıda geçersiz | — | Yayın senkronizasyonu | Pages kaynağı (A1/K4) |
| R-11 | Eski parolanın yorumda tutulması | **P1** | [D] | Repo/Pages erişimi | Bilinen kimlik bilgisi (geçmişte aktif) | Hesap artık tohumlanmıyor | Yorumun silinmesi + geçmiş temizliği | Git geçmişi taraması |
| R-12 | Yerel depolama manipülasyonu | **P1** | [D] | Cihaz erişimi | Kapsam/rol/oturum değiştirme | Yok (Auth yok) | Auth + sunucu kararı | — |
| R-13 | Oturum taklidi | **P1** | [D] | `isgtakip.oturum` kopyalama | Başka kullanıcı olarak işlem | Aktif/pasif kontrolü | İmzalı token + süre | — |

### 9.1 Riskin varlığı ≠ gerçek verinin maruz kalması

- **R-01, R-02, R-12, R-13** istemci mimarisinin **yapısal** sonucudur; cihaz erişimi olmadan
  tetiklenemez. Gerçek kişisel veri maruziyeti için **cihaz erişimi** gerekir `[Ç]`.
- **R-03, R-04, R-05, R-06, R-07, R-09** ise **ağ üzerinden** tetiklenebilir: siteyi açan herkes
  yayın istemcisini çalıştırır. Bu nedenle **gerçek kullanıcı verisi riski yüksektir** — ancak
  hangi hesapların gerçekten var olduğu **DB ölçümü olmadan bilinmez** `[E]`.
- **R-08** yalnız cihaz erişimi + bulut yazma hakkı ile veri bütünlüğünü etkiler.
- **R-11** parolanın **hâlâ geçerli olup olmamasına** bağlıdır: tohum hesap kaldırıldığı için
  yeni cihazlarda hesap yok; **eski cihazlarda hesap hâlâ duruyor olabilir** `[H]`.

> **P0 sayısı: 6** (R-03, R-04, R-05, R-06, R-07, R-09) + yayın farkı (R-10).
> Bunların **tamamı canlı istemcide** tetiklenebilir; R-01/R-02/R-12/R-13 cihaz erişimi
> gerektiren P1 sınıfıdır.

---

## 10. Veritabanı için salt okunur SQL taslakları (Alt Görev F)

**Şema bilgisi (kanıtlı, tahmin değil):** `public.isg_veri (oda text primary key, veri jsonb
not null, guncelleme timestamptz not null default now())`, `alter table … enable row level
security;` — kaynak: `KURULUM-BULUT.md:52-58` ve yayın istemcisinin kurulum betiği
`yayin/assets/js/bulut.js:744-756` `[D]`.

**Kurallar:** Aşağıdaki **tüm** sorgular `SELECT`'tir; hiçbiri veri değiştirmez
(`INSERT/UPDATE/DELETE/DDL/GRANT/REVOKE` yoktur). Hiçbiri **parola değeri, e-posta, ad veya
personel satırı döndürmez** — yalnız sayım / var-yok / uzunluk dağılımı. Sorgular bu görevde
**çalıştırılmadı**.

### S-1 — `isg_veri` kolon yapısı

*Soru: Tablo beklenen şemada mı? JSONB kolonunun adı `veri` mi?*

```sql
select ordinal_position, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'isg_veri'
order by ordinal_position;
```

### S-2 — Satır / oda sayısı ve JSONB tipleri

*Soru: Kaç oda kaydı var? `kullanicilar` gerçekten dizi mi?*

```sql
select
  count(*)                                                              as satir_sayisi,
  count(*) filter (where jsonb_typeof(veri->'kullanicilar') = 'array')  as kullanici_dizisi_olan,
  count(*) filter (where jsonb_typeof(veri->'kullanicilar') = 'object') as kullanici_nesne_olan
from public.isg_veri;
```

### S-3 — Parola alanı sayımı (değer göstermez)

*Soru: `kullanicilar[].sifre` alanı kaç hesapta var ve kaçı dolu?*

```sql
select
  count(distinct v.oda) as oda_sayisi,
  count(k.kisi)         as hesap_sayisi,
  count(k.kisi) filter (where k.kisi ? 'sifre') as sifre_alanli_hesap,
  count(k.kisi) filter (where nullif(btrim(k.kisi->>'sifre'), '') is not null) as dolu_sifre
from public.isg_veri v
left join lateral jsonb_array_elements(
  case when jsonb_typeof(v.veri->'kullanicilar') = 'array'
       then v.veri->'kullanicilar' else '[]'::jsonb end
) as k(kisi) on true;
```

### S-4 — Sabit/zayıf parola profili (değer göstermez)

*Soru: 4 haneli sayısal parola (yayın tohumlarının profili) kaç hesapta?* `ilkKurulum` bayrağı
kaç hesapta true?

```sql
select
  count(k.kisi) filter (where k.kisi->>'sifre' ~ '^[0-9]{4}$')  as dort_haneli_sayisal,
  count(k.kisi) filter (where length(k.kisi->>'sifre') between 1 and 3) as cok_kisa,
  count(k.kisi) filter (where k.kisi->>'ilkKurulum' = 'true')   as ilk_kurulum_true,
  count(k.kisi) filter (where k.kisi->>'rol' = 'yetkili')       as yetkili_rol,
  count(k.kisi) filter (where k.kisi->>'id' = 'u2')             as u2_kimlik
from public.isg_veri v
left join lateral jsonb_array_elements(
  case when jsonb_typeof(v.veri->'kullanicilar') = 'array'
       then v.veri->'kullanicilar' else '[]'::jsonb end
) as k(kisi) on true;
```

> `u2_kimlik > 0` ise **otomatik yetkili hesap paylaşılan kayda yazılmıştır** (F-01 doğrulanır).
> `dort_haneli_sayisal > 0` ise **sabit parola profili canlıdadır** (F-02/F-01).

### S-5 — RLS politikaları

*Soru: `isg_veri` üzerinde hangi politikalar var? `isg_veri_anon` hâlâ duruyor mu (F-06)?*

```sql
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'isg_veri'
order by policyname;
```

> Beklenen (B3 hedefi): `isg_veri_anon` **yok**, yerine `isg_veri_uye_oku/ekle/guncelle`
> (authenticated). `isg_veri_anon` satırı görünüyorsa **canlıda anon açığı vardır**.

### S-6 — Tablo izinleri (GRANT envanteri)

*Soru: `anon` rolü tabloda hangi fiillere sahip?*

```sql
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'isg_veri'
order by grantee, privilege_type;
```

### S-7 — RLS açık mı?

*Soru: Satır düzeyi güvenlik gerçekten etkin mi?*

```sql
select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('isg_veri', 'isg_uyelik', 'isg_oda');
```

### S-8 — `isg_rol_*` fonksiyonlarında `anon` EXECUTE

*Soru: `20261113_b3_p3a…` betiğinin kapattığı fonksiyon yetkisi gerçekten kapalı mı?*

```sql
select p.proname, r.rolname as grantee, a.privilege_type
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
join pg_roles r on r.oid = a.grantee
where n.nspname = 'public'
  and p.proname like 'isg_rol\_%'
  and r.rolname in ('anon', 'authenticated', 'public')
order by p.proname, r.rolname;
```

### 10.1 Sonuç yorumu kuralları

| Gözlem | Yorum | Öncelik |
|---|---|---|
| S-2 `satir_sayisi = 0` | Bulut hiç kullanılmamış → parola sızıntısı **yok** (kod riski durur) | — |
| S-3 `dolu_sifre > 0` | **Düz metin parola paylaşılan kayıtta** → R-09 gerçekleşmiş | **P0** |
| S-4 `u2_kimlik > 0` | Otomatik yetkili hesap canlıda | **P0** |
| S-5'te `isg_veri_anon` | Anon tam erişim açık | **P0** |
| S-6'da `anon` + `SELECT/INSERT/UPDATE` | Politika kaldırılsa bile tablo izni açık | **P0** |
| S-7 `relrowsecurity = false` | RLS hiç etkin değil | **P0** |

> **Kesin hüküm yalnız kullanıcı bu sorguları çalıştırdıktan sonra verilebilir.** Bu görevde
> hiçbir SQL çalıştırılmadı; yukarıdaki tüm "canlıda vardır" ifadeleri `[Ç]`/`[E]` sınıfındadır.

---

## 11. Supabase Auth parola geçiş seçenekleri (Alt Görev G)

**Ortak gerçek:** Bugün istemcide `supabase.auth` **hiç kullanılmıyor** (`[D]`: yalnız
`supabase/migrations/*.sql` ve `PLAN-R4-SUPABASE.md` içinde geçiyor; istemci kodunda
`signInWithPassword`, `/auth/v1`, `auth.uid()` çağrısı **yok**). Yani A–E seçeneklerinin tümü
**yeni istemci + yeni sunucu bileşeni** gerektirir.

### A. Kullanıcıların ilk girişte yeni parola belirlemesi

| Boyut | Değerlendirme |
|---|---|
| Güvenlik avantajı | Eski düz metin parola **hiç taşınmaz**; her kullanıcı kendi parolasını belirler |
| Veri kaybı riski | **Düşük** (hesap kimliği korunur, parola yeniden belirlenir) |
| Kullanıcı deneyimi | Orta: her kullanıcı bir kez "parola belirle" adımı görür |
| Uygulama karmaşıklığı | Düşük–orta: mevcut `ilkKurulum` akışı genişletilir |
| Gerekli sunucu bileşenleri | Supabase Auth (e-posta doğrulama veya yönetici daveti), `auth.uid()` RLS |
| Geri dönüş | Auth kapatılır, yerel `sifre` alanı **okunur yedek** kalır (plan: `PLAN-R4-SUPABASE.md:63`) |

### B. Güvenli parola sıfırlama akışı

| Boyut | Değerlendirme |
|---|---|
| Güvenlik avantajı | Yüksek: kod **sunucuda** üretilir/doğrulanır (bugünkü istemci akışının tersi) |
| Veri kaybı riski | Düşük (yalnız parola yenilenir) |
| Kullanıcı deneyimi | Tanıdık ("şifremi unuttum"), posta gecikmesi |
| Uygulama karmaşıklığı | Orta: `resetPasswordForEmail` + dönüş oturumu |
| Gerekli sunucu bileşenleri | Supabase Auth + e-posta şablonu + yönlendirme URL'i (Pages) |
| Geri dönüş | Akış kapatılır; hesaplar etkilenmez |

### C. Eski hesap kimliklerinin Auth UID ile eşleştirilmesi

| Boyut | Değerlendirme |
|---|---|
| Güvenlik avantajı | Yüksek: veri sahipliği `auth.uid()` üzerinden **sunucuda** doğrulanır |
| Veri kaybı riski | **Orta**: eşleştirme tablosu (`isg_uyelik`/`isg_oda_uyelik`) yanlış doldurulursa kullanıcı verisini kaybeder |
| Kullanıcı deneyimi | İyi (kullanıcı farkı görmez) |
| Uygulama karmaşıklığı | **Yüksek**: e-posta→UID eşleme, mükerrer adres, silinmiş hesap senaryoları |
| Gerekli sunucu bileşenleri | Auth + `isg_uyelik` + RLS + (gerekirse) Edge Function |
| Geri dönüş | Eşleme tablosu silinir; eski `kullanicilar[]` kimlikleri **korunur** |

### D. Eski parolaların hiçbir şekilde taşınmaması

| Boyut | Değerlendirme |
|---|---|
| Güvenlik avantajı | **En yüksek**: düz metin parola hiçbir sisteme geçmez |
| Veri kaybı riski | Parola kaybı **yok** (kullanıcı yenisini belirler); yalnız tekrar giriş yükü |
| Kullanıcı deneyimi | Orta–kötü: herkes bir kez parola belirler |
| Uygulama karmaşıklığı | Düşük |
| Gerekli sunucu bileşenleri | Auth (davet/sıfırlama) |
| Geri dönüş | Yerel `sifre` alanı salt okunur yedek olarak tutulur |

### E. Eski parola alanlarının bulut verisinden kaldırılması

| Boyut | Değerlendirme |
|---|---|
| Güvenlik avantajı | **Zorunlu tamamlayıcı**: F-05/F-06/R-09'u kapatır (A–D'nin hiçbiri bunu tek başına yapmaz) |
| Veri kaybı riski | **Sıfır** (yalnız istemci alanı kaldırılır; hesap/veri korunur) |
| Kullanıcı deneyimi | Etkisiz (görünmez) |
| Uygulama karmaşıklığı | Düşük (HEAD'de `gonderiGovdesi` zaten var) |
| Gerekli sunucu bileşenleri | Yok (istemci) + **tek seferlik temizleme** için sunucu tarafı betik (ayrı onay) |
| Geri dönüş | Alan yeniden eklenebilir; ancak **eski değerler geri gelmez** → önce yedek |

> **Önerilmeyen:** Eski düz metin parolaları `admin.createUser({password})` ile Auth'a taşımak.
> Parola zaten sızmış olabilir; ayrıca düz metni sunucuya **yeni bir kez daha** göndermek
> saldırı yüzeyini büyütür. Bu raporda **önerilmez** `[Ç]`.

> **Tek yöntem seçilmedi.** Karar §15/K-6'ya bırakılmıştır. Asgari güvenli kombinasyon
> **E + (A veya D)** olarak görünüyor; C yalnız çok kiracılı/OSGB kapsamı gerekiyorsa gerekli.

---

## 12. Acil risk azaltma planı (Alt Görev H)

**Kod değiştirmeden**, önerilen sıra. Her adım bağımsız geri alınabilir olacak şekilde seçildi.

> **Etiket notu:** Bu bölümdeki `S-0…S-8` **müdahale adımlarıdır**; §10'daki `S-1…S-8`
> **SQL taslaklarıdır**. İki numaralandırma bağımsızdır (karıştırmayın).

### S-0. Önce kanıt (bugün, maliyetsiz)

1. §10/S-2…S-4 sorgularını **Supabase SQL editöründe** çalıştır (salt okunur).
2. §10/S-5…S-7 ile RLS/izin durumunu kaydet.
3. Sonucu bu raporun eki olarak sakla. **Hiçbir değer paylaşılmasın, yalnız sayımlar.**

> Bu adım, sonraki tüm kararların önkoşuludur: `dolu_sifre = 0` ise aciliyet düşer;
> `> 0` ise aşağıdaki sıra **hemen** uygulanır.

### S-1. Bulut yazmasını durdur (en hızlı kesme)

Yayın istemcisinin buluta yazması, kimlik bilgisi sızıntısının **büyüme** yoludur.

- **Seçenek 1 (önerilen, kod değişmez):** Yayındaki cihazlarda "Bağlantıyı kes" ayarını kullan
  (`bulut-kimlik.js` değerleri dolu olduğu için otomatik bağlanır; ayar cihaz bazlıdır).
- **Seçenek 2 (sunucu, geri alınabilir):** `anon` rolünün `isg_veri` üzerindeki `INSERT/UPDATE`
  iznini geçici olarak kaldır. **Dikkat:** Yayındaki tüm istemciler yazamaz hâle gelir; okuma
  sürerse veri kaybı olmaz. Geri alma: izni yeniden vermek. **Kullanıcı onayı gerekir (K-7).**
- **Seçenek 3 (en sert):** `isg_veri` tablosunu salt okunur yap. Aynı uyarı geçerlidir.

### S-2. Sabit parolaları değiştir (hesap bazlı, kod değişmez)

- `u1` (yönetici) ve varsa `u2` (yetkili) hesaplarının parolasını **elle**, güçlü ve tekil bir
  değerle değiştir.
- **Kim yapar:** Yalnız hesap sahibi/yetkili yönetici, kendi cihazında, arayüzden.
- **Ajan yapmaz.** Bu görevde hiçbir hesap/parola işlemi yapılmadı.
- `u2` hesabı **gerçekten gerekli değilse** önce pasife alınmalı (`aktif: false`), sonra silinmeli.
  Silme tek başına yetmez: bulut kaydı geri getirebilir (§4.11) — önce buluttan temizlenmeli.

### S-3. Yorum satırlarındaki eski kimlik bilgisini temizle

- `assets/js/depo.js:1633-1637` ve `main:assets/js/depo.js:1630-1634` yorumlarından e-posta ve
  parola ifadesi **çıkarılmalı**; yorum "eski bir ikinci hesap kaldırıldı" biçiminde kalabilir.
- **Yalnız dosyayı düzeltmek yetmez:** değer git geçmişinde durur. Geçmişi yeniden yazmak
  (`filter-repo`) tüm ekip için yıkıcıdır → **K-8** kararı gerekir. Alternatif: değeri **geçersiz
  kıl** (S-2) ve geçmişi "artık sır değil" kabul et.
- **Önce** S-2 (parolayı değiştir), **sonra** yorumu temizle: aksi hâlde geçmişteki değer hâlâ
  geçerli olur.

### S-4. Ortak JSONB'den parola alanlarını kaldır

- **İstemci tarafı (kod):** HEAD'deki `gonderiGovdesi` filtresi (`bulut.js:1020-1029`) yeterlidir;
  yayına bu sürüm çıktığında yeni yazmalar temiz olur.
- **Mevcut satır (veri):** tek seferlik, **onaylı** bir `UPDATE` gerekir
  (`veri->'kullanicilar'` içindeki `sifre` anahtarlarını silmek). Bu görevde **üretilmedi**;
  ayrı bir görev + yedek + geri dönüş planı ister. **K-3** kararına bağlıdır.
- **Sıra kritik:** önce yedek (oda satırının tam kopyası, güvenli yerde), sonra temizlik.

### S-5. Mevcut kullanıcıların erişimini koru

- Hiçbir adımda `kullanicilar[]` kayıtları **toplu silinmemeli**.
- Parola değişiklikleri **tek tek**, hesap sahibinin bilgisiyle yapılmalı.
- Yeni cihazda giriş sorunu (F-11) için: parolalar cihazda tutulduğundan, kullanıcı sayısı
  arttıkça her cihazda ayrı parola belirleme gerekir → **Auth'a kadar çok cihazlı giriş
  sürdürülemez**. Bu bir **ürün kararıdır** (K-6).

### S-6. Oda kodu / erişim sırları

- Oda kodu yayın istemcisinde **gömülüdür** ve anon anahtarla birlikte herkese açıktır → **ortak
  sır değildir** `[D]`. Bu yüzden "oda kodunu yenile" tek başına güvenlik sağlamaz; yalnız yeni
  bir veri kümesine geçiş sağlar.
- **Öneri:** oda kodu rotasyonu **ancak** RLS sıkılaştırmasıyla birlikte anlamlıdır. Aksi hâlde
  eski oda koduyla eski veri okunmaya devam eder.
- Rotasyon gerekli mi? **K-4** (RLS kesimi) ile birlikte değerlendirilmeli.

### S-7. Hangi işlemler kullanıcı onayı gerektirir?

| İşlem | Onay | Gerekçe |
|---|---|---|
| SQL sayım sorguları (S-0) | Hayır (salt okunur, veri döndürmez) | Ölçüm |
| Bağlantıyı kes (cihaz) | **Evet** (cihaz sahibi) | Eşitleme durur |
| `anon` yazma iznini kaldırma | **Evet (K-7)** | Tüm cihazlar etkilenir |
| Parola değiştirme | **Evet** (hesap sahibi) | Erişim |
| JSONB `sifre` temizliği | **Evet (K-3)** + yedek | Geri dönüşü zor |
| Git geçmişi yeniden yazımı | **Evet (K-8)** | Yıkıcı |
| Yayın (2.29.0) | **Evet (K-5)** | Canlı davranış değişir |

### S-8. Önerilen sıra (özet)

```
S-0 ölçüm  →  S-2 parola değiştir  →  S-1 yazmayı durdur  →  S-3 yorum temizliği
           →  S-4 JSONB temizliği (yedek + onay)  →  RLS kesimi (K-4)
           →  2.29.0 yayını (K-5)  →  Auth geçişi (K-6)
```

> **Toplu işlem uyarısı:** `kullanicilar[]` dizisini sıfırlayan, `sifirla` çağıran veya tüm
> hesapları yeniden oluşturan **hiçbir** işlem önerilmez: kullanıcı erişimi kaybı riski taşır.

---

## 13. Eksik kanıtlar

| # | Eksik | Neden | Nasıl kapatılır |
|---|---|---|---|
| E-1 | Canlı `isg_veri` içeriği (parola alanı var mı) | SQL çalıştırma yasak | §10/S-2…S-4 |
| E-2 | `isg_veri_anon` politikasının canlıda varlığı | DB kataloğu okunmadı | §10/S-5 |
| E-3 | `anon` rolünün tablo izinleri | aynı | §10/S-6 |
| E-4 | RLS'in gerçekten etkin olması | aynı | §10/S-7 |
| E-5 | Canlı sitenin hangi paketi servis ettiği (Pages kaynağı, sürüm 2.28.0 mı) | HTTP isteği yasak | Kullanıcı: Pages ayarı + site kaynağı |
| E-6 | `yayin/` paketinin canlı ile birebir aynı olup olmadığı | Yayın git dışı; canlı çekilmedi | Manifest / `yayin:dogrula` (A1/K4) |
| E-7 | Gerçek hesapların sayısı/rolleri | Kişisel veri; ölçülmedi | §10/S-4 (`yetkili_rol`, `u2_kimlik`) |
| E-8 | `u2` hesabının eski cihazlarda hâlâ geçerli olup olmadığı | Cihaz erişimi yok | Kullanıcı: cihazlarda Kullanıcılar ekranı |
| E-9 | Git geçmişinde başka kimlik bilgisi var mı | Geçmiş taraması yapılmadı (salt okuma) | `git log -S` ile ayrı görev |
| E-10 | Supabase Auth projesinin durumu (kullanıcı var mı) | Bağlantı yasak | Supabase paneli (salt okuma) |
| E-11 | `yayin/` yedeğinin nerede olduğu | Depo içinde yedek yok | K-2 (depo dışı yedek) |

---

## 14. Test kapsamı (Alt Görev I)

Testler **çalıştırılmadı**; yalnız dosya içeriği incelendi. "Test var" ≠ "test geçiyor".

| # | Senaryo | Kapsam | Kanıt |
|---|---|---|---|
| 1 | Otomatik yetkili hesap oluşturma | **YOK** | `<KISI_ADI_MASKELENDI>` yalnız `yayin/`'da; testler kaynağa koşar |
| 2 | Boş yerel depoda varsayılan hesap | **VAR** | `p7_senaryo_test.js:94-108` (`u1`, sabit parola yok) |
| 3 | Aynı hesabın yeniden oluşturulması | **YOK** | — |
| 4 | Parolanın yerel depoya yazılması | **KISMİ** | `girisbuluttest.js:228-234` (cihaz parolası korunur) |
| 5 | Parolanın buluta aktarılmaması | **VAR** | `girisbuluttest.js:186-189, 290-318` (`govdedeParolaVar`) |
| 6 | Parola alanının JSONB'den ayıklanması | **KISMİ** (gövde) | `senkrontest.js:989-990` yalnız `gonderiGovdesi()` sırasını doğrular |
| 7 | Yetkisiz parola değiştirme | **VAR** | `sifirlamaguvenlik_test.js:102-103, 113`; `yetkikapsam.js:865-892` |
| 8 | Yetkisiz parola sıfırlama | **VAR** | `sifirlamaguvenlik_test.js:141` (API kapalı) |
| 9 | Yetki yükseltme | **VAR** | `sifirlamaguvenlik_test.js:232-263`, `yetkirol_test.js` |
| 10 | Kullanıcı çıkışından sonra erişim | **KISMİ** | `yetkikapsam.js` oturum yok denetimi |
| 11 | Oturum taklidi | **BİLİNEN AÇIK olarak belgeli** | `p7_senaryo_test.js:238-250` (B5) |
| 12 | Supabase Auth oturumuyla giriş | **YOK** | Auth istemcide yok |
| 13 | Süresi dolmuş token | **YOK** | Token yok |
| 14 | Eski hesabın Auth UID ile eşleştirilmesi | **YOK** | Auth yok |
| 15 | Parola geçişinde veri kaybı | **YOK** | Geçiş yok |

**Sonuç:** Kaynak ağacının B3 düzeltmeleri **test edilmiş**; ancak **yayın ağacındaki** tohum
hesap, kullanıcı numaralandırma ve `korunmasiz` yolunu kapsayan **tek bir test yoktur** — çünkü
testler o dosyalara hiç bakmaz. `yayin/` için ayrı bir duman testi gerekir (§13/E-6).

---

## 15. Kullanıcı kararları

Bu raporda **hiçbir düzeltme uygulanmadı**. Aşağıdaki kararlar sizin onayınızı bekler.

| # | Karar | Seçenekler | Öneri | Etki |
|---|---|---|---|---|
| **K-1** | 2.29.0'ı `main`'e taşıyıp yayınlamak | (a) hemen, (b) S-0 ölçümünden sonra, (c) Auth ile birlikte | **(b)** | Açıkları kapatır; F-11 nedeniyle çok cihazlı giriş sınırlanır |
| **K-2** | Depo dışı yedek + manifest | (a) al, (b) alma | **(a)** | `yayin/` tek kopya riski |
| **K-3** | JSONB'deki `sifre` alanlarının temizlenmesi | (a) temizle (yedekli), (b) bırak | **(a)** | Geri dönüşü zor; onay şart |
| **K-4** | `anon` erişiminin kapatılması / oda kodu rotasyonu | (a) RLS kesimi, (b) ertele | **(a)**, Auth'tan hemen önce | Tüm istemciler etkilenir |
| **K-5** | 2.29.0 yayını sonrası doğrulama (28/28 + hash) | (a) yap, (b) yapma | **(a)** | Yayının gerçekten güncellendiğini kanıtlar |
| **K-6** | Auth geçiş yöntemi | A / B / C / D / E kombinasyonları (§11) | **E + (A veya D)** | Mimari karar |
| **K-7** | `anon` yazma izninin geçici kaldırılması | (a) evet (acil), (b) hayır | S-0 `dolu_sifre>0` ise **(a)** | Kısa süreli yazma kesintisi |
| **K-8** | Git geçmişinin temizlenmesi | (a) `filter-repo`, (b) dokunma + parolayı geçersiz kıl | **(b)** | (a) yıkıcı ve ekip koordinasyonu ister |

**Karar verilmeden yapılmayacaklar:** parola değiştirme, JSONB temizliği, RLS kesimi, yayın,
git geçmişi yeniden yazımı, hesap silme.

---

## 16. Sonuç ve sonraki aşama

### 16.1 Görev sonucu

**KISMEN TAMAMLANDI.**

- Otomatik yetkili hesap, parola saklama, parola aktarımı ve Auth geçişi için **yeterli dosya
  kanıtı** toplandı (§3–§8).
- **Canlı veritabanı** ve **canlı site sürümü** doğrulanamadı; bu maddeler kural gereği `[E]`
  olarak açık bırakıldı (§13).
- Hiçbir uygulama/DB değişikliği yapılmadı; yalnız bu rapor dosyası oluşturuldu.

### 16.2 Hüküm (özet)

1. **Canlı istemci P0 düzeyinde açıktır**: sabit parolalı iki hesap (F-01/F-02), kullanıcı
   numaralandırma (F-03), oturumsuz parola yazma (F-04) ve paylaşılan kayda düz metin parola
   gönderimi (F-05) birlikte **hesap devralma** zinciri kurar.
2. **Kaynak (2.29.0) bu zinciri kapatmıştır** ve testlerle kısmen güvence altına alınmıştır — ama
   **yayınlanmamıştır** ve `main`'e 2 commit uzaktır (F-07).
3. **2.29.0 tek başına yayınlanırsa** güvenlik açıkları kapanır, buna karşılık **yeni cihazlarda
   giriş imkânsız** hâle gelir (F-11) — Auth (R4) olmadan çok cihazlı kullanım sürdürülemez.
4. **Karar sizindir:** K-1…K-8. Ajan hiçbir düzeltmeyi kendiliğinden uygulamadı.

### 16.3 Sonraki aşama (öneri)

1. **S-0** ölçümü (§10/S-2…S-7) → sonucu bu rapora ekleyin.
2. Sonuca göre **S-2** (parola değiştir) ve gerekiyorsa **S-1/K-7** (yazmayı durdur).
3. **K-1/K-2** kararlarıyla 2.29.0'ı `main`'e taşıyın + depo dışı yedeği alın.
4. **K-4** RLS kesimi; ardından **K-6** Auth geçişi.
5. Yayın sonrası **K-5** doğrulaması (28/28 dosya + manifest hash).

---

## 17. Son kontrol — başlangıç/bitiş Git karşılaştırması

| Koşul | Beklenen | Ölçülen |
|---|---|---|
| Kaynak kod değişikliği | 0 | **0** `[Ö]` |
| Yayın dosyası değişikliği | 0 | **0** (28 dosya / 1.260.493 B değişmedi) `[Ö]` |
| Migration değişikliği | 0 | **0** `[Ö]` |
| Git yazma işlemi (commit/push/… ) | 0 | **0** `[Ö]` |
| Supabase bağlantısı / SQL / migration | 0 | **0** `[Ö]` |
| Test çalıştırma | 0 | **0** `[Ö]` |
| API isteği | 0 | **0** `[Ö]` |
| Hesap veya parola işlemi | 0 | **0** `[Ö]` |
| Yayın işlemi | 0 | **0** `[Ö]` |
| Yeni dosya | **yalnız bu rapor** | **1** (`test/H-9-K6-A2-HESAP-PAROLA-GUVENLIK-DENETIMI.md`) `[Ö]` |

| Git ölçümü | Başlangıç | Bitiş |
|---|---|---|
| Branch | `calisma/b3-guvenlik` | `calisma/b3-guvenlik` |
| HEAD | `5ec6fd0` | `5ec6fd0` |
| `main..HEAD` | 2 / 0 | 2 / 0 |
| Staged | 0 | 0 |
| Unstaged | 12 | 12 |
| Untracked | 9 | **10** (yalnız bu rapor) |

> Untracked sayısının 9 → 10 olması **beklenen** ve **izin verilen** tek değişikliktir.

### 17.1 Kapanış ilkesi

> **Önce kullanıcı hesaplarını ve mevcut verileri koru; sonra güvenlik düzeltmesini tasarla.**
> Bu raporda önerilen hiçbir adım `kullanicilar[]` kayıtlarını toplu silmez, parola sıfırlamaz
> veya erişimi kesmez; her adım geri alınabilir ya da en az bir yedekle öncelenmiştir.

---

*Rapor sonu — H.9-K6-A2. Bu görevde yalnız bu dosya oluşturuldu; kaynak, yayın, migration ve
veritabanı üzerinde hiçbir işlem yapılmadı.*
