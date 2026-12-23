# R21 — Yayın Kalıcılaştırma: Güvenlik Başlıkları, Robots, Paket Kapısı ve Yedek

Tarih: 25.11.2026 · Kapsam: R20 §7 Adım 10'un kapatılması — Cloudflare Pages
yayınının **kalıcı** hâle getirilmesi (yanıt başlıkları, indeksleme yasağı,
denetimli paket üretimi, CI kapısı, canlı doğrulama, git yedeği).
Mod: **uygulama** (dosya oluşturma/düzenleme + yerel komut çalıştırma).
Cloudflare projesi oluşturulmadı, canlıya yükleme yapılmadı, commit/push atılmadı.

Kanıt etiketleri: **[D]** dosya içeriği · **[Ç]** çalıştırılan komut çıktısı ·
**[Ö]** ölçüm · **[E]** doğrulanamadı/eksik.

---

## §0 Yönetici özeti

1. Yayına giden içerik artık **tanımlı ve dar**: `tools/yayin-hazirla.js` yalnızca
   `index.html`, `404.html`, `manifest.webmanifest`, `assets/` ve kök yayın
   dosyalarını kopyalar; `README`, `KURULUM-*`, `tools/`, `test/`, `supabase/`,
   `package.json`, `.github/` pakete **girmez** (R20 §4 F9/F10). **[D]**

2. Paket üretimi **kendi kendini denetler**: üretim biter bitmez
   `tools/yayin-denetle.js` çalışır; düz metin parola, `role != anon` JWT,
   `service_role` anahtarı, özel anahtar, yerel kullanıcı yolu, yasak dosya
   veya eksik güvenlik dosyası varsa çıkış kodu **1** olur ve paketin
   yüklenmemesi gerektiği bildirilir. **[D]**

3. `_headers` ve `robots.txt` yayın paketinin **zorunlu** parçasıdır: dosya
   yoksa denetim reddeder. `_headers` tüm yanıtlara CSP (`default-src 'self'`,
   `object-src 'none'`, `frame-ancestors 'none'`), `nosniff`, `DENY`,
   `no-referrer`, kısıtlı `Permissions-Policy` ve `X-Robots-Tag: noindex`
   ekler; HTML giriş noktaları `no-cache`, `assets/*` bir yıl `immutable`. **[D]**

4. CI artık **test → paket → (koşullu) canlı** zinciri: testler kırmızıysa
   paket üretilmez, paket denetimi kırmızıysa artefakt yayınlanmaz. Artefakt
   `include-hidden-files: true` ile alınır; aksi hâlde `.nojekyll` sessizce
   düşerdi. **[D]**

5. `post-commit` kancası `main` üzerinde **artık otomatik push yapmaz**
   (`ISG_MAIN_OTOMATIK_PUSH=1` verilmedikçe) ve push hatasını yutmaz
   (`exit 1`). Böylece "commit = anında yayın, testler sonra" durumu kapanır. **[D]**

6. Canlı doğrulama Cloudflare'e duyarlı: `--adres` / `ISG_CANLI_ADRES` ile
   adres geçersiz kılınabilir, Access koruması ayrı çıkış koduyla (**3**)
   bildirilir; CI bu kodu uyarıya çevirir, sürüm uyuşmazlığı (**1**) yeşile
   dönmez. **[D]**

7. Tek dosyalık **git yedeği** alınabilir: `npm run yedek` → tüm dallar,
   etiketler ve uzak izleri tek `.bundle` dosyasında; araç `git bundle verify`
   ile doğrulamadan başarı bildirmez, var olan dosyanın üzerine yazmaz. **[Ç]**

8. Regresyon paketi `test/yayin_kalici_test.js` (24 doğrulama) `npm test`
   zincirine bağlandı; yazım sırasında **gerçek bir hata** yakalandı
   (bkz. §8). **[Ç]**

---

## §1 Eklenen/değişen dosyalar

| Dosya | Durum | İş |
|---|---|---|
| `_headers` | yeni | Cloudflare Pages güvenlik başlıkları + önbellek kuralları |
| `robots.txt` | yeni | `User-agent: *` / `Disallow: /` |
| `tools/yayin-denetle.js` | yeni | Paket denetçisi; `denetle`, `jwtRolu` dışa açık |
| `tools/yayin-hazirla.js` | güncellendi | `_headers`/`robots.txt`/`.nojekyll` kopyalama, `--hedef`, üretim sonu denetim |
| `tools/yayin-dogrula.js` | güncellendi | `--adres`, `ISG_CANLI_ADRES`, Access ayrımı (çıkış 3) |
| `tools/yedek-bundle.js` | yeni | `git bundle create --all` + `--dogrula`, varsayılan `../isg-yedek/` |
| `tools/demo-veri.js` | güncellendi | `yilEkle` yerel kopyası kaldırıldı; fixture artık `ISG.yilEkle` kuralını kullanır (29 Şubat → 28 Şubat) |
| `tools/kontrol.js` | güncellendi | §19 kök yayın dosyaları: `robots.txt` (botlara kapalı) + `_headers` (zorunlu başlıklar, `script-src` gevşetilmemiş); eğitim geçerliliği hatası kayıt bazında raporlanır |
| `.githooks/post-commit` | güncellendi | `main`'de otomatik push kapalı, push hatası `exit 1` |
| `.github/workflows/kontrol.yml` | güncellendi | `test` → `yayin-paketi` → `canli`, PR tetiği, `permissions`, `concurrency` |
| `test/yayin_kalici_test.js` | yeni | R21 regresyon paketi (24 doğrulama) |
| `package.json` | güncellendi | `yayin:denetle`, `yedek`; `test` zincirine yeni test |
| `.gitignore` | güncellendi | `*.bundle` (tam geçmiş taşır, depoya girmez) |
| `test/R21-YAYIN-KALICILASTIRMA-DENETIMI.md` | yeni | bu rapor |

---

## §2 Paket kapısı: üret → denetle

```powershell
npm run yayin                       # yayin/ klasörüne üretir (varsa dokunmaz)
node tools/yayin-hazirla.js --hedef ..\yayin-20261125
npm run yayin:denetle               # yayin/ klasörünü denetler
node tools/yayin-denetle.js ..\yayin-20261125
```

- Hedef klasör varsa üretim **hiçbir dosyaya dokunmadan** çıkış 1 verir;
  `--force` bilinçli olarak yoktur (G2.10-D / D-1). **[D]**
- Hedef depo kökü veya kökü kapsayan bir üst klasörse reddedilir. **[D]**
- Denetim çıktısı `bilgiler` + `hatalar` olarak ayrılır; public **anon**
  anahtar bilgi sayılır, `service_role`/`authenticated` hata sayılır. **[D]**

---

## §3 CI zinciri

`.github/workflows/kontrol.yml` **[D]**:

1. `test` — checkout → `setup-node 24` → `npm ci` →
   `varlik-surum.js --denetle` → `npm test`.
2. `yayin-paketi` — `needs: test`; `yayin-hazirla.js --hedef "$RUNNER_TEMP/yayin"`,
   ardından **bağımsız** `yayin-denetle.js`, ardından artefakt
   (`if-no-files-found: error`, `include-hidden-files: true`, 14 gün).
3. `canli` — `needs: yayin-paketi`, `if:` PR değil **ve** `vars.ISG_CANLI_ADRES`
   tanımlı; `yayin-dogrula.js --bekle 300`; çıkış 3 → `::warning::` + `exit 0`,
   çıkış 1/2 işi kırmızıya çevirir.

Ek olarak `permissions: contents: read` ve
`concurrency: test-ve-yayin-${{ github.ref }}` + `cancel-in-progress: true`
eklendi; aynı dalda üst üste push'lar eski çalıştırmaları iptal eder. **[D]**

---

## §4 Kanca koruması

`.githooks/post-commit` **[D]**:

- Dal `main` **değilse** eskisi gibi `origin/<dal>`'a push dener (çalışma dalı akışı).
- Dal `main` ise push **yalnızca** `ISG_MAIN_OTOMATIK_PUSH=1` ise yapılır;
  aksi hâlde "testler koşmadan yayına çıkma" uyarısı yazılır.
- Push başarısızsa artık `exit 1`; kanca hatası sessizce yutulmaz.

---

## §5 Canlı doğrulama ve Access

```powershell
npm run yayin:dogrula -- --adres https://isg.example.com/
$env:ISG_CANLI_ADRES='https://isg.example.com/'; npm run yayin:dogrula
npm run yayin:dogrula -- --bekle 300
```

Çıkış kodları **[D]**: `0` canlı = yerel · `1` sürüm uyuşmazlığı (bayat deploy) ·
`2` adres/ağ hatası · `3` Access kimlik doğrulaması gerekli.

`3` ayrı tutuldu çünkü Access arkasındaki adres istemci tarafından açılamaz;
bunu "içerik farklı" diye raporlamak yanlış panik üretir. **[D]**

---

## §6 Yedek: tek dosyalık git geçmişi

```powershell
npm run yedek                                        # ../isg-yedek/isg-yedek-<tarih>.bundle
node tools/yedek-bundle.js --hedef D:\yedek\isg.bundle
node tools/yedek-bundle.js --dogrula D:\yedek\isg.bundle
```

- `git bundle create <dosya> --all` çalışır: **tüm dallar, etiketler, uzak izleri**
  tek dosyada. **[Ç]**
- Hedef dosya varsa üzerine yazmaz (çıkış 1). **[Ç]**
- Oluşturduktan sonra `git bundle verify` çalıştırır; doğrulama geçmezse
  başarı bildirmez. **[Ç]**
- Geri dönüş: boş bir klasörde `git clone <dosya> isg-takip-merkezi`. **[D]**

Bu, R20 §6.3'teki "depoyu klonlayarak geri dön" adımını **disksiz** hâle getirir;
`.git` klasörü bozulsa bile geçmiş kurtarılabilir.

---

## §7 Doğrulama kanıtı

`node --check` tüm araçlar + test dosyası: **geçti** (`CHECKS_OK`). **[Ç]**

`node test/yayin_kalici_test.js` → **24/24 PASS, çıkış 0** **[Ç]**:

```
PASS: _headers: CSP default-src self
PASS: _headers: frame-ancestors/object-src none
PASS: _headers: temel güvenlik başlıkları tam
PASS: robots.txt: tüm botlara kapalı
PASS: yayin-hazirla --hedef: çıkış 0
PASS: yayin-hazirla: otomatik denetim geçti
PASS: paket: README/package.json yok
PASS: paket: tools/test/supabase/.github yok
PASS: paket: _headers + robots.txt + .nojekyll var
PASS: denetle: temiz paket geçti [0 hata]
PASS: denetle: public anon anahtarı kabul edildi
PASS: denetle: bozuk paket reddedildi
PASS: denetle: düz metin parola yakalandı
PASS: denetle: service_role JWT yakalandı
PASS: jwtRolu: rol çözümlendi [service_role]
PASS: denetle: eksik _headers reddedildi
PASS: denetle: pakette test/ dizini reddedildi
PASS: yayin-hazirla: var olan hedefte çıkış 1
PASS: yayin-hazirla: var olan klasöre dokunmadı
PASS: post-commit: main dalı koruması var
PASS: post-commit: push hatası sessizce yutulmuyor
PASS: CI: test → paket + gizli dosyalı artefakt
PASS: CI: canlı doğrulama paket sonrası ve adres tanımlıysa
PASS: yayin-dogrula: adres geçersiz kılma + Access ayrımı
```

`node tools/yedek-bundle.js --hedef %TEMP%\isg-bundle-test.bundle` **[Ç]**:
817 nesne, **1,03 MB**, **13 ref** (4 dal + etiketler + uzak izleri),
`The bundle records a complete history.`, `SONUC: GECTI`.
Aynı dosyaya ikinci çağrı: `HATA: ... zaten var; üzerine yazılmadı.` → çıkış 1.
Geçici dosya test sonrası silindi.

Tam zincir `npm test` (25.11.2026): **çıkış 0** — `tools/kontrol.js` **947 / 0**,
`tools/belge-test.js` **28 / 0**, `acil-tarih-dogrula.js --sessiz` ve zincirdeki
diğer test betikleri geçti; `test/yayin_kalici_test.js` **24 / 24**. **[Ç]**

`node tools/varlik-surum.js --denetle` → `Varlık sürümleri güncel (index.html,
404.html)`. **[Ç]**

---

## §8 Yol boyunca bulunan gerçek hata

İlk denetimde **her public anon anahtarı hatalı reddediliyordu**:
`anon dışı JWT (role=(çözülemedi))`. Nedeni: `JWT_DESENI.exec(metin)` bir
**dizi** döndürür (`[tamEslesme, ...gruplar]`); kod bu diziyi doğrudan
`jwtRolu()`'ya veriyordu, `jeton.split('.')` dizi üzerinde olmadığı için
`TypeError` fırlıyor ve rol "(çözülemedi)" görünüyordu. `jeton.length === 1`
olması hatanın izidir. **[Ç]**

Düzeltme: `const jeton = eslesme[0];`. Bu hata, R21 regresyon testinin
"public anon anahtarı kabul edildi" doğrulaması sayesinde ortaya çıktı;
düzeltilmeden yayınlansaydı **her temiz paket kırmızı görünecek**, ekip
denetimi devre dışı bırakmaya itilecekti (alisılmış hata etkisi).

### §8.1 Tarihe bağlı kırılan doğrulama (29 Şubat)

25.11.2026 çalıştırmasında `tools/kontrol.js` şu satırla kırmızıya döndü:
`e02/ilkYardim/iy1: 2027-03-01 ≠ 2027-02-28` ("Eğitim geçerliliği işyeri
sınıfına uygun"). Sebep uygulamada değil **fixture'daydı**: `tools/demo-veri.js`
kendi `yilEkle` kopyasını taşıyordu ve `new Date(2024 + 3, 1, 29)` JavaScript'te
**1 Mart 2027**'ye taşıyordu; tek kaynak kural (`ISG.yilEkle`,
`assets/js/varsayilan-veri.js`) ise 29 Şubat'ı hedef yılda 28 Şubat'a çeker.
Demo eğitim tarihi 29 Şubat'a denk gelen günlerde test kırılıyor, diğer
günlerde yeşil kalıyordu — **tarihe bağlı yalancı regresyon**.

Düzeltme: fixture artık `ISG.yilEkle`'yi çağırır (yüklenmemişse aynı sınırlama
kuralını uygulayan yerel yedek devreye girer), yani "tek kaynak" kuralı test
verisine de geçti. Ayrıca `kontrol.js` uyuşmayan ilk üç kaydı
(`id/tur/isyeriId: kayıtlı ≠ hesaplanan`) yazdırır; benzer kırılma tek bakışta
teşhis edilir, tüm listeyi elle kovalamak gerekmez. **[Ç]**

---

## §9 Kalan elle adımlar (bu oturumda yapılmadı)

1. **Cloudflare Pages projesi** (Direct Upload): `npm run yayin` ile paket üret,
   panelden klasörü yükle. Git entegrasyonu seçilirse sonradan Direct Upload'a
   geçilemediği için R20 önerisi Direct Upload'dır. **[H]**
2. `_headers` ve `robots.txt`'in **gerçekten yüklendiğini** panelde `Headers`
   sekmesinden doğrula; `curl -I` çıktısında `content-security-policy` görünmeli. **[E]**
3. Access politikası (e-posta/SSO), ardından depo değişkeni
   `ISG_CANLI_ADRES` (Settings → Variables). Tanımlanmazsa CI'daki `canli`
   işi atlanır — kırmızı olmaz, yani **sessiz atlama** bilinçli tercihtir. **[D]**
4. GitHub Pages yayınını kapat (Settings → Pages → None). Kapatılmadan önce
   Cloudflare adresi bir kez canlı doğrulanmalı; aksi hâlde erişim boşluğu doğar.
5. Bayat `yayin/` klasörü (R20 §0-5: içinde `sifre: '<ESKI_VARSAYILAN_PAROLA>'`) hâlâ diskte.
   `.gitignore`'da olduğu için depoya girmiyor; **üzerine yazılmadığı** için
   elle incelenip silinmeli ya da arşivlenmeli. **[D]**
6. `calisma/b3-guvenlik` dalındaki 2 commit ve 12 dosyalık commit'lenmemiş
   değişiklik hâlâ birleştirilmedi; R21 bunları **kapsamaz**.

---

## §10 Sınırlar ve dikkat noktaları

- **`_headers` ve `robots.txt` yalnızca Cloudflare Pages'te etkilidir.**
  GitHub Pages bunları yok sayar; o yüzden bu dosyaların varlığı "site artık
  korumalı" demek değildir. Etki, Cloudflare yayını başladığı anda doğar. **[H]**
- **Denetçi statiktir, sır taraması yapmaz.** Desen tabanlıdır: yeni bir sır
  biçimi (ör. farklı önekli API anahtarı) eklenirse kural da eklenmelidir.
  Gerçek sır sızmasını engelleyen asıl katman Supabase RLS'dir.
- **Anon anahtar meşru kabul edilir.** Bu bir "sır" değil, tarayıcıya giden
  public anahtardır; koruma RLS ile sağlanır. Denetçi yalnızca `service_role`
  gibi yetkili anahtarları hata sayar.
- **Access arkasındaki adres CI'dan doğrulanamaz.** Bu yüzden `canli` işinin
  yeşil olması "yayın doğrulandı" anlamına gelmeyebilir; çıktıda
  `::warning::` satırı bunu açıkça söyler. Kalıcı çözüm: Access politikasında
  Service Token tanımlayıp `CF-Access-Client-Id/Secret` desteğini betiğe eklemek
  (henüz yok).
- **Bundle dosyası tam geçmiş taşır.** Geçmişte bir sır commit'lendiyse bundle
  da onu taşır; bu yüzden `*.bundle` depoya girmez ve paylaşılmamalıdır.
- **Paket `yayin/` klasörüne üretildiğinde üzerine yazmaz**, yani her yeni
  sürüm için farklı bir hedef (tarihli klasör) gerekir; bu bilinçli bir
  "kazara silme yok" tercihidir, sürüm çoğaltma maliyeti kabul edilmiştir.

---

## §11 Sonuç

R20 §7 Adım 10 (Cloudflare kalıcılaştırma) **araç ve kapı düzeyinde kapandı**:
yayın paketi denetimli üretiliyor, denetimden geçmeyen paket yüklenemiyor,
CI test→paket→canlı zincirini zorluyor, `main`'e commit artık otomatik yayın
demiyor, canlı doğrulama Cloudflare/Access farkındalıklı ve geçmiş tek dosyada
yedeklenebiliyor. Kalan iş **platform tarafındaki elle adımlar** (§9) ve
R20'de listelenen dal/commit birleştirmeleridir.
