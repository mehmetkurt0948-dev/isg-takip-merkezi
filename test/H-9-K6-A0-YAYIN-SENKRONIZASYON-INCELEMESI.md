# H.9-K6-A0 — `tools/yayin-hazirla.js` Salt Okunur Güvenlik İncelemesi

> **Kapsam:** `node tools/yayin-hazirla.js` çalıştırılmadan **önce** betiğin tüm okuma /
> yazma / silme etkilerinin ve güvenlik risklerinin belirlenmesi.
> **Kip:** Salt okunur. Bu inceleme sırasında **hiçbir betik çalıştırılmadı**, **hiçbir
> proje dosyası değiştirilmedi**, **git yazma işlemi** ve **Supabase bağlantısı** yapılmadı.
> Tek yazma işlemi bu rapor dosyasının oluşturulmasıdır.
> **Tarih:** 20.11.2026 · **Depo:** `isg-takip-merkezi` · **Dal:** `calisma/b3-guvenlik`
> **Sonuç:** **KOŞULLU GÜVENLİ** (bkz. §5 — 5 koşul sağlanmadan çalıştırılmamalı).

## Kanıt sınıfları

| Etiket | Anlamı |
|---|---|
| **[D]** | Dosyada doğrudan bulunan kanıt (yol + satır) |
| **[Ç]** | Doğrudan kanıttan çıkarılan sonuç |
| **[H]** | Doğrulanmamış hipotez |
| **[E]** | Eksik kanıt / kanıt yetersiz |

## Yürütme kaydı (yalnızca okuma)

| # | İşlem | Tür |
|---|---|---|
| 1 | `Get-Content tools\yayin-hazirla.js` (70 satır, tamamı) | okuma |
| 2 | `Get-ChildItem -Recurse assets`, `yayin` | okuma (dizin listesi) |
| 3 | `Get-FileHash -Algorithm SHA256`, `(Get-Content).Count` | okuma (özet/satır sayısı) |
| 4 | `Select-String` (desen taramaları) | okuma |
| 5 | `git --no-pager status --porcelain`, `git --no-pager diff`, `git --no-pager log` | git **okuma** |
| 6 | SHA-1 içerik özeti hesabı (`?v=` damga doğrulaması) | okuma (hesap) |

Çalıştırılmayanlar: `node tools/yayin-hazirla.js`, `npm run yayin`, `npm test`,
`node tools/*.js`, `git add/commit/push`, Supabase/SQL.

---

## §0. Yönetici özeti

1. **Betik, çalışma ağacındaki hâliyle yıkıcı değildir.** Yalnızca `fs` + `path` kullanır;
   `unlink`, `rmSync`, `rename`, `child_process`, `fetch`/`http` **yoktur**. Tek yazma
   çağrıları `fs.mkdirSync` + `fs.copyFileSync`'tir (`tools/yayin-hazirla.js:46,50,51,59`). **[D]**
2. **`yayin/` zaten var olduğu için betik bugün çalıştırılırsa hiçbir şey yapmaz:**
   satır 22-29 hedef klasör varsa `process.exit(1)` ile durur. **[D]**
   → H.9 planındaki "adım 0: `node tools/yayin-hazirla.js` ile yayın ağacını senkronize et"
   adımı **olduğu gibi uygulanamaz**; önce mevcut `yayin/` klasörünün elle taşınması /
   yeniden adlandırılması gerekir. **[Ç]**
3. **KRİTİK: Güvenlik koruması commit edilmemiş.** `git diff tools/yayin-hazirla.js`,
   `HEAD` sürümünde `fs.rmSync(hedef, { recursive: true, force: true })` satırının
   bulunduğunu, çalışma ağacında bunun yerine "hedef varsa dur" korumasının eklendiğini
   gösterir. Yani **depodaki (commit'li) sürüm `yayin/` klasörünü yedeksiz ve geri
   dönüşsüz olarak tamamen siler**. Başka bir makinede, CI'da, `git checkout`/`git stash`
   sonrası veya temiz bir klonda çalıştırılan sürüm yıkıcıdır. **[D]**
4. **Hiçbir yedekleme / geri alma mekanizması yoktur.** `yayin/` `.gitignore` içindedir
   (`.gitignore`, "Yerel yayın paketi" bloğu) ve `git ls-files yayin` → **0**; dolayısıyla
   silinen paket git'ten kurtarılamaz. Depoda tek `yayin` klasörü var, `yayin-yedek*`
   kopyası yok. **[D]**
5. **Yayın paketi kişisel veri içerir.** Betik `README.md`'yi ve `assets/` ağacının
   tamamını **filtresiz** kopyalar; `assets/js/varsayilan-veri.js:59` gerçek yönetici
   e-postasını (`<KISISEL_EPOSTA_MASKELENDI>`) ve boş parolayı, mevcut `yayin/` sürümü
   `sifre: '<ESKI_VARSAYILAN_PAROLA>'` varsayılan parolasını (`yayin/assets/js/varsayilan-veri.js:32`),
   `README.md:1040/2248` ise yerel `C:\Users\<KULLANICI>\...` yolunu ve aynı e-postayı taşır.
   Yeniden üretilen paket bunları aynen yayına taşır. **[D]**
6. **Betik uzak sunucuya hiçbir şey göndermez**; sadece yerel dosya kopyalar. Yayına alma
   ayrı ve elle bir adımdır (GitHub Pages `main`/(root) veya tarayıcıdan dosya yükleme). **[D]**
7. **`yayin/` ağacının canlı sitenin kaynağı olduğu doğrulanmadı.** `package.json`
   `homepage` → `https://<GITHUB_KULLANICI>.github.io/isg-takip-merkezi/`; README §7.3 →
   Pages kaynağı `main` / `(root)`; `tools/yayin-dogrula.js:16,38-44,51` canlıyı **depo
   köküyle** karşılaştırır. `yayin/` ise git dışıdır ve yalnızca "Yol B" (tarayıcıdan
   yükleme) senaryosunda kullanılır. Bu nedenle "senkronizasyon canlıdaki zayıf sürümü
   düzeltir" varsayımı **kanıtlanmamıştır**. **[E]**

---

## §1. Betiğin çalışma mantığı

`tools/yayin-hazirla.js` (70 satır, tamamı okundu):

| Satır | Davranış | Kanıt |
|---|---|---|
| 14-15 | Yalnızca `fs` ve `path` modülleri yüklenir; başka bağımlılık yok | **[D]** |
| 17-18 | `kok = <depo kökü>`, `hedef = <depo>/yayin` (`__dirname`'e göre → cwd'den bağımsız) | **[D]** |
| 22-29 | `yayin/` varsa: stderr'e 4 satır açıklama + `process.exit(1)`; **hiçbir dosyaya dokunmaz** | **[D]** |
| 31-37 | Kopyalanacak kök dosyalar: `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `README.md` | **[D]** |
| 38 | Kopyalanacak dizin: `assets` (tek eleman) | **[D]** |
| 43-54 | `kopyala()`: `statSync` ile tip bakılır; dizinse `mkdirSync(recursive)` + `readdirSync` ile **tamamen yinelemeli**; dosyaysa `mkdirSync(dirname)` + `copyFileSync`; `adet`/`bayt` sayaçları | **[D]** |
| 59 | `mkdirSync(hedef, {recursive:true})` | **[D]** |
| 61-66 | Var olan kök dosyalar ve `assets` için `kopyala()`; **var olmayan girdi sessizce atlanır** (`existsSync` kontrolü) | **[D]** |
| 68-70 | Özet: `N dosya, X KB` ve hedefin birinci seviye girdileri | **[D]** |

**Bulunmayan yetenekler (yoklama ile doğrulandı):** silme (`unlink/rmSync/rmdir`),
taşıma (`rename`), dışlama listesi (`.gitignore`, `node_modules`, `*.map`, `*.bak`,
`.env` vb.), boyut/özet doğrulaması, `--dry-run`, `--force`, yedek alma, atomik
"geçici dizine yaz + taşı", uzak hedef, sürüm damgası üretimi (`tools/varlik-surum.js`
çağrılmaz), test çalıştırma. **[D]**

**Kritik fark (HEAD ↔ çalışma ağacı):** `git diff tools/yayin-hazirla.js`

```diff
-   fs.rmSync(hedef, { recursive: true, force: true });      // HEAD (commit'li) sürüm
+   /* ... yayin/ yokken gelinir ... */
    fs.mkdirSync(hedef, { recursive: true });
```

- **Commit'li sürüm:** hedefi **önce tamamen siler**, sonra yeniden yazar. Bu yüzden
  bugünkü `yayin/` içinde whitelist'te olmayan her dosya (örn. `CNAME`, elle eklenmiş bir
  yapılandırma) **kalıcı olarak kaybolur**. **[D]/[Ç]**
- **Çalışma ağacı sürümü:** fail-closed (hedef varsa hiç başlamaz). **[D]**
- Koruma davranışını doğrulayan **hiçbir test yok**: `test/*.js`, `tools/*.js`,
  `.githooks/*`, `.github/workflows/*.yml` içinde `yayin-hazirla` referansı **0**. **[D]**

---

## §2. Dosya etkileri

### 2.1 Okunan kaynaklar

| Kaynak | İçerik | Adet |
|---|---|---|
| `<kök>/index.html` | uygulama kabuğu (1248 satır) | 1 |
| `<kök>/404.html` | 404 sayfası (30 satır) | 1 |
| `<kök>/manifest.webmanifest` | PWA manifesti | 1 |
| `<kök>/.nojekyll` | 91 bayt, tek yorum satırı | 1 |
| `<kök>/README.md` | ürün dokümanı (2350 satır) | 1 |
| `<kök>/assets/**` | `css` (1), `img` (4), `js` (18) | 23 |
| **Toplam** | | **28** |

`.gitignore` **okunmaz**; `assets` altındaki **her** dosya koşulsuz kopyalanır. **[D]**

### 2.2 Oluşturulan / üzerine yazılan / silinen (senaryo bazlı)

| Senaryo | Oluşturulan | Üzerine yazılan | Silinen |
|---|---|---|---|
| **A — `yayin/` yok, çalışma ağacı sürümü** (önerilen) | **28 dosya** + 5 dizin (`yayin`, `assets`, `css`, `img`, `js`) | **0** | **0** |
| **B — `yayin/` var, çalışma ağacı sürümü** (bugünkü durum) | 0 | 0 | 0 — sadece `exit 1` |
| **C — `yayin/` var, HEAD (commit'li) sürüm** | 28 dosya | 28 dosya (silme + yeniden yazma) | **mevcut `yayin/` ağacının tamamı (28 dosya + whitelist dışı her şey)** |

Sayısal karşılaştırma — mevcut `yayin/`: **28 dosya / 1.260.493 bayt**;
kaynaktan üretilecek paket: **28 dosya / 1.623.035 bayt**
(5 kök dosya 229.030 B + `assets` 1.394.005 B). Dosya sayısı aynı, içerik %29 daha büyük. **[D]**

### 2.3 Eşleştirme (mapping) kuralları

- Eşleştirme **sabit whitelist** ile yapılır (satır 31-38). "Kaynakta var → yayına git"
  kuralı **yalnızca** bu 5 dosya + `assets` ağacı için geçerlidir; kökteki diğer her şey
  (ör. `package.json`, `KURULUM-BULUT.md`, `supabase/`, `test/`, `tools/`, `*.xlsx`,
  `SAGLIK_TAKIBI_*.md`, `saglik-analiz.txt`) **hiç kopyalanmaz**. **[D]**
- Kaynakta bulunmayan whitelist girdisi sessizce atlanır (satır 62, 65) → **eksik dosya
  uyarısı yoktur**; örn. `.nojekyll` silinirse paket `.nojekyll`'siz üretilir ve komut
  yine "başarılı" görünür. **[D]/[Ç]**
- Parola/oturum dosyaları için **özel kural yoktur**: `assets/js/giris.js`,
  `assets/js/yetki.js`, `assets/js/bulut.js`, `assets/js/bulut-kimlik.js` sıradan varlık
  gibi bayt bayt kopyalanır. `localStorage` oturumu (`isgtakip.oturum`) dosya değildir;
  kopyalanacak bir oturum/çerez deposu yoktur. **[D]**
- Kopyalama `fs.copyFileSync` ile **bayt düzeyinde** yapılır: satır sonu (CRLF), BOM ve
  kodlama **dönüştürülmez** (bkz. §10.3'teki BOM notu). **[D]**

### 2.4 Gizli dosya / sır taşıma analizi

| Varlık | Yayına taşınır mı? | Değerlendirme |
|---|---|---|
| `.env`, `.env.*`, `*.pem`, `*.key`, `*.p12`, `*.pfx` | **Hayır** — whitelist'te yok; depoda da **0 adet** (tam ağaç taraması) | temiz **[D]** |
| `service_role` / `sb_secret_` anahtarı | **Hayır** — yalnızca yorum metni (`assets/js/bulut-kimlik.js:23`, `yayin/assets/js/bulut-kimlik.js:18`); `tools/kontrol.js:2686-2687` test eder | temiz **[D]** |
| JWT (`eyJ…`) | **Evet, tasarım gereği** — yalnızca `bulut-kimlik.js` (kaynak 37 / yayın 32); `anon` rolü | kabul edilebilir **[D]** |
| Oda kodu (`<ORTAK_ODA_KODU_MASKELENDI>`) | **Evet** — `bulut-kimlik.js:40`; **tek erişim sırrı** | **yüksek risk** **[D]** |
| `.nojekyll` | Evet (açıkça listeli) | zararsız **[D]** |
| `.gitignore`, `.gitattributes`, `.githooks/`, `.github/` | Hayır | temiz **[D]** |
| `tools/*-aktar.js` (Supabase'e kişisel veri yazan betikler) | **Hayır** — `tools/` whitelist dışı | temiz **[D]** |
| `yedek-personel/`, `yedek-saglik/`, `saglik-analiz.txt` (kişisel veri) | Hayır (whitelist dışı + `.gitignore`) | temiz **[D]** |
| **`README.md`** | **Evet** | **kişisel veri sızıntısı** **[D]** |
| **`assets/js/varsayilan-veri.js`** | **Evet** | **kişisel veri + varsayılan parola** **[D]** |

**Somut sızıntılar (yeniden üretimde aynen yayına gider):**

| Konum | İçerik | Sınıf |
|---|---|---|
| `README.md:1040` | `cd C:\Users\<KULLANICI>\.cline\data\workspaces\chat\isg-siteleri\isg-takip-merkezi` | yerel yol / kişisel bilgi **[D]** |
| `README.md:2248` | `… → <KISISEL_EPOSTA_MASKELENDI>` (kalın vurgulu) | kişisel e-posta **[D]** |
| `README.md:138` | `<KISI_ADI_MASKELENDI> | Yönetici` | ad-soyad **[D]** |
| `assets/js/varsayilan-veri.js:59` | `eposta: '<KISISEL_EPOSTA_MASKELENDI>', sifre: ''` | kişisel e-posta + **boş parola** **[D]** |
| `index.html:131`, `assets/js/uygulama.js:291` | `<KISI_ADI_MASKELENDI>` (varsayılan görünen ad) | ad-soyad **[D]** |
| **mevcut** `yayin/README.md:57, 758, 1426` | aynı e-posta + aynı yerel yol | **hâlihazırda paket içinde** **[D]** |
| **mevcut** `yayin/assets/js/varsayilan-veri.js:32` | `eposta: '<KISISEL_EPOSTA_MASKELENDI>', sifre: '<ESKI_VARSAYILAN_PAROLA>'` | **yayındaki varsayılan yönetici parolası** **[D]** |

> Not: `sifre: '<ESKI_VARSAYILAN_PAROLA>'` **yalnızca eski yayın paketinde** vardır; kaynak sürümde boş
> dizedir (`giris.js:95` bu durumu "parola tanımsız" akışına bağlar). Yani senkronizasyon
> bu tek kalemi **iyileştirir**, ancak e-posta/ad-soyad/yol sızıntısını **sürdürür**. **[D]**

---

## §3. Koruma ve geri alma mekanizmaları

| Mekanizma | Durum | Kanıt |
|---|---|---|
| Hedef varsa durma (fail-closed) | **Var — ancak commit edilmemiş** | `tools/yayin-hazirla.js:22-29` (çalışma ağacı) **[D]** |
| `--force` / zorla silme seçeneği | **Bilinçli olarak yok** (yorumda belirtilmiş) | satır 9-11 **[D]** |
| Yedek klasörü üretme | **Yok** | kodda yedek adımı yok **[D]** |
| Geri alma (rollback) | **Yok** — yalnızca README'de "eski klasörü yeniden adlandırın, silmeyin" tavsiyesi | `README.md:565-572` **[D]** |
| Git ile kurtarma | **Mümkün değil** — `yayin/` ignore'lu, `git ls-files yayin` = 0 | `.gitignore`, git çıktısı **[D]** |
| Atomiklik (geçici dizin + taşıma) | **Yok** — doğrudan hedefe yazar | satır 59-66 **[D]** |
| Kopya sonrası doğrulama (adet/özet) | **Yok** — `adet`/`bayt` yalnızca ekrana yazılır | satır 68-70 **[D]** |
| Var olan `yayin/` içeriğini koruma | Çalışma ağacı: **evet** (hiç başlamaz) / HEAD: **hayır** (rmSync) | §1 **[D]** |

**Sonuç:** Tek koruma "çalışmama"dır. "Yanlış çalışma"ya karşı ağ yoktur; yedek
kullanıcı disiplinine bırakılmıştır. **[Ç]**

---

## §4. Güvenlik riskleri

| ID | Risk | Olasılık | Etki | Kanıt |
|---|---|---|---|---|
| **R1** | **Commit'li sürüm `yayin/` ağacını yedeksiz siler** (rmSync). Koruma yalnızca yerel, commit edilmemiş çalışma ağacında; başka klon/CI/`git stash` sonrası veri kaybı. | Orta | Yüksek | `git diff` (§1) **[D]** |
| **R2** | **Yedek/rollback yok + git dışı** → yanlış paket üretilirse eski pakete dönüş imkânsız. | Orta | Yüksek | `.gitignore`, tek `yayin` klasörü **[D]** |
| **R3** | **Kişisel veri yayına taşınıyor:** gerçek yönetici e-postası + ad-soyad + yerel dosya yolu (`README.md`, `varsayilan-veri.js`). Paket kamuya açık statik sunucuya yükleniyor. | **Yüksek** | Orta-Yüksek | §2.4 **[D]** |
| **R4** | **Yayındaki varsayılan yönetici parolası `<ESKI_VARSAYILAN_PAROLA>`** (eski paket). Senkronizasyon düzeltir; canlı bu paketten servis ediliyorsa açık sürer. | Yüksek (mevcut) | Yüksek | `yayin/assets/js/varsayilan-veri.js:32` **[D]** |
| **R5** | **Filtresiz dizin kopyası:** `assets/` içine düşen her dosya (`_*.png`, `*.bak`, `*.map`, dışa aktarılmış veri, `.env`) uyarısız yayına gider; `.gitignore` burada korumaz. | Düşük-Orta | Orta-Yüksek | satır 38, 43-54 **[D]** |
| **R6** | **Sessiz eksik dosya:** whitelist girdisi kaynakta yoksa atlanır, komut yine "Yayın paketi hazır" der. | Düşük | Orta | satır 62, 65, 69 **[D]** |
| **R7** | **Kirli çalışma ağacı doğrudan paketlenir:** 11 değişik + 6 izlenmeyen dosya (§10.4). Paket hiçbir commit'e karşılık gelmez (denetlenebilirlik kaybı). | **Yüksek** | Orta | git çıktısı **[D]** |
| **R8** | **Yarıda kesilme:** eksik ama geçerli görünen ağaç kalır; sonraki çalıştırma durur → kullanıcı elle silmeye zorlanır (yedeksiz silme riski). | Düşük | Orta | satır 22-29, 59-66 **[D]** |
| **R9** | **`yayin/` gerçekten canlı kaynak mı?** Senkronizasyon canlıyı hiç etkilemeyebilir; "düzeltildi" yanılgısı. | Orta | Orta | §0.7 **[E]** |
| **R10** | Paketlenen kod **işlev kaybı** içerir: `kodGonder`/`sifreSifirla` kaldırılmış, `sifreAktarimi:false` → çok cihazlı parola girişi çalışmaz. | — | Orta | `assets/js/giris.js:476` (yalnız yorum), `assets/js/bulut-kimlik.js:56` **[D]** |

**Betiğin yapmadıkları (iyi haberler):** ağ erişimi yok, uzak yayınlama yok, kabuk çağrısı
yok, ortam değişkeni okuma yok, whitelist dışına çıkma yok (yollar sabit adlarla
birleştirilir); `assets` altında sembolik bağ / reparse point **0** ölçüldü → bağlantı
üzerinden depo dışına sızma yok. **[D]**

---

## §5. Yayın senkronizasyonu güvenli mi? — **KOŞULLU GÜVENLİ**

**Gerekçe.** Betiğin **çalışma ağacındaki** hâli, "yerel dosya hazırlığı" tanımına uyar:
ağ yok, silme yok, hedef varsa duruyor, whitelist sabit, kopyalama bayt düzeyinde. Bu
hâliyle çalıştırılması **teknik olarak güvenli** kabul edilebilir. Buna karşılık aşağıdaki
**beş koşuldan biri bile sağlanmazsa sonuç GÜVENLİ DEĞİL / KANIT YETERSİZ olur**:

| # | Koşul | Neden |
|---|---|---|
| **K1** | **`tools/yayin-hazirla.js` düzeltmesi commit edilmeli** | Aksi hâlde depodaki/başka klondaki sürüm `rmSync` ile `yayin/`'i yok eder → R1 |
| **K2** | **Mevcut `yayin/` önce yedeklenmeli** (`yayin-yedek-YYYYMMDD-HHmm` olarak yeniden adlandırma) | Git dışı olduğu için başka kurtarma yolu yok → R2 |
| **K3** | **Kişisel veri temizliği** (`README.md`'deki e-posta/yerel yol, `varsayilan-veri.js`'teki gerçek e-posta) paketlemeden **önce** giderilmeli | Aksi hâlde kamuya açık pakete kişisel veri gider → R3 (KVKK) |
| **K4** | **Paket içeriği ile canlı ortam ilişkisi doğrulanmalı** (Pages kaynağı `main`/(root) mı, `yayin/` mi?) | Aksi hâlde senkronizasyon canlıyı etkilemez, açık kapanmış sanılır → R9 |
| **K5** | **`npm test` yeşil + `node tools/varlik-surum.js --denetle` temiz olmalı**; üretim sonrası 28 dosya ve 0 fark doğrulanmalı | Kirli ağaç / eksik dosya sessizce paketlenir → R6, R7 |

**Koşulsuz kabul edilebilir hüküm:** "Betik **kendisi** veri silmez, ağa çıkmaz, mevcut
paketi ezmez." — çalışma ağacı sürümü için **doğrudur [D]**.
**Koşulsuz kabul edilemez hüküm:** "Senkronizasyonu çalıştırmak güvenli ve yeterlidir."
— çünkü R1/R2/R3/R9 açıktır.

---

## §6. Çalıştırmadan önce gereken ön koşullar

1. **Kod düzeltmesinin commit'lenmesi (K1).** `tools/yayin-hazirla.js` şu anda ` M`
   (modifiye, commit edilmemiş). Bu dosya commit edilmeden paket üretilirse, aynı paketi
   başka bir makinede üretmek isteyen kişi **yıkıcı** sürümü çalıştırır.
2. **Yeşil test:** `npm test` (`tools/kontrol.js`, `belge-test`, `sema_rls_test`,
   `senkrontest` dâhil) → `package.json:10`.
3. **Damga denetimi:** `node tools/varlik-surum.js --denetle` → **şu anda 19/19 damga
   uyumlu** (§10.3). Uyumsuz olsaydı paket eski `?v=` ile üretilir, tarayıcı önbelleği
   eski dosyayı servis ederdi.
4. **Temiz/bilinçli çalışma ağacı (K5):** bugün 11 değişik + 6 izlenmeyen dosya var
   (§10.4). Paketin hangi sürüme karşılık geldiğini bilmek için ya commit edin ya da
   "bilinçli olarak commit edilmemiş çalışma ağacını paketliyorum" kararını yazılı verin.
5. **Kişisel veri temizliği (K3):** `README.md:1040,2248`, `assets/js/varsayilan-veri.js:59`,
   `index.html:131`, `assets/js/uygulama.js:291` gözden geçirilmeli.
6. **Yedek (K2):** `yayin/` aynı diskte **yeniden adlandırılmalı** (kopyalama değil,
   taşıma → yer kaplamaz, geri dönüşü tek adım, atomik).
7. **Disk ve kilit:** `yayin/` içinde açık dosya (editör/antivirüs) olmamalı; hedef
   hacimde ~1,6 MB boş yer (önemsiz, ancak EPERM/EACCES hatası yarıda kesilme üretir → R8).
8. **Yayın kaynağı netleşmeli (K4):** GitHub Pages ayarı `main`/(root) mu, yoksa `yayin/`
   içeriğinin elle yüklenmesi mi? Aksi hâlde "yayın düzeltildi" iddiası kanıtsız kalır.

---

## §7. Önerilen güvenli çalıştırma yöntemi (bu raporda **çalıştırılmadı**)

```powershell
# 0) Depo kökünde olduğunuzu doğrulayın
cd C:\Users\<KULLANICI>\.cline\data\workspaces\chat\isg-siteleri\isg-takip-merkezi

# 1) KORUMAYI COMMIT EDİN (yıkıcı HEAD sürümünü devre dışı bırakır)
git status --porcelain tools/yayin-hazirla.js   # ' M' görülmeli
git add tools/yayin-hazirla.js
git commit -m "guvenlik: yayin-hazirla mevcut yayin/ klasorunu silmesin (fail-closed)"

# 2) YEDEK: silme değil, yeniden adlandırma (geri dönüş tek adım)
Rename-Item -LiteralPath .\yayin -NewName ('yayin-yedek-' + (Get-Date -Format 'yyyyMMdd-HHmm'))

# 3) Ön kontroller (yazma yok)
node tools/varlik-surum.js --denetle
npm test

# 4) Paketi üret (bu noktada yayin/ yoktur; betik 28 dosya kopyalar)
node tools/yayin-hazirla.js
#    Beklenen: "Yayın paketi hazır: yayin/  (28 dosya, ~1585.0 KB)"

# 5) ÜRETİM SONRASI DOĞRULAMA (fark 0 olmalı)
(Get-ChildItem -Recurse -File .\yayin | Measure-Object).Count        # 28
git --no-pager diff --no-index --stat -- assets yayin/assets         # çıktı boş olmalı

# 6) Yayına alma AYRI ve elle bir adımdır; sonrasında canlı doğrulama:
npm run yayin:dogrula
```

**Geri alma:** `Remove-Item -Recurse yayin` + `Rename-Item yayin-yedek-<zaman> yayin`
(yedek, canlı doğrulaması geçene kadar **silinmez**).

**Betik iyileştirme önerileri (ayrı görev):** (a) korumayı commit edip testle sabitlemek,
(b) `assets` kopyasında `.env` / `*.map` / `*.bak` / `_*` desenlerini dışlayan denylist,
(c) `--dry-run` ve `--hedef <dizin>` seçenekleri, (d) kopya sonunda "beklenen 28 dosya"
doğrulaması, (e) `README.md`'yi paketten çıkarmak (kişisel veri taşıyor).

---

## §8. Değiştirilen / oluşturulan / silinen dosya sayısı

| Ölçüm | Bu incelemede | Önerilen çalıştırmada (Senaryo A) | Commit'li sürümle (Senaryo C) |
|---|---|---|---|
| Okunan dosya (betik) | 70 satır / 1 dosya | 28 kaynak dosya (+ dizinler) | 28 |
| **Oluşturulan** | **1** (yalnızca bu rapor) | **28 dosya + 5 dizin** | 28 dosya |
| **Değiştirilen / üzerine yazılan** | **0** | **0** | **28** (tümü) |
| **Silinen** | **0** | **0** | **28 + whitelist dışı her dosya** |

Toplam bayt: mevcut paket **1.260.493 B** → yeni paket **1.623.035 B** (+362.542 B, +%28,8).
Üretilecek paketteki 23 varlığın **16'sı** mevcut yayın paketinden **farklı**, **7'si aynı**
(§10.2). **[D]**

---

## §9. İnceleme sorularının yanıtları

**1. Betik hangi kaynak klasörleri okuyor?**
Depo kökü (`kok = resolve(__dirname,'..')`, satır 17) ve `kok/assets` (satır 38, yinelemeli).
Kökten yalnızca 5 tekil dosya. Başka hiçbir dizin (`test/`, `supabase/`, `tools/`,
`node_modules/`) okunmaz. **[D]**

**2. Hangi dosyaları `yayin/` altına kopyalıyor?**
`index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `README.md` (satır 31-37) ve
`assets/` ağacının **tamamı** (satır 38, 64-66) — bugün 23 dosya: `css/style.css`,
`img/{apple-touch-icon.png,favicon.svg,ikon-192.png,ikon-512.png}`,
`js/{bicim,bulut-kimlik,bulut,depo,excel,giris,kontrol-listeleri,personel-toplu,plan-toplu,
saglik-calisma-kitabi,saglik-takip,saglik-toplu,sayfalar-kayit,sayfalar-rapor,sayfalar,
uygulama,varsayilan-veri,yetki}.js`. Toplam **28 dosya**. **[D]**

**3. Hangi dosyaların üzerine yazıyor?**
Çalışma ağacı sürümünde **hiçbirinin** (hedef varsa hiç başlamaz). Commit'li sürümde
`rmSync` sonrası **28 dosyanın tamamının** üzerine yazar (mantıken "sil + yeniden oluştur"). **[D]**

**4. Kaynakta bulunmayan yayın dosyalarını siliyor mu?**
Çalışma ağacı sürümü: **hayır** (hiç dokunmaz). Commit'li sürüm: **evet** — `yayin/`
ağacının tamamını siler; kaynakta karşılığı olmayan dosyalar (örn. elle eklenmiş `CNAME`)
geri gelmez. **[D]**

**5. `yayin/` içindeki korumalı dosyaları muhafaza ediyor mu?**
Tanımlı bir "korumalı dosya" kavramı **yok**. Uygulamadaki tek koruma, hedef klasör varsa
hiç çalışmamaktır; bu sayede mevcut ağacın tamamı (korumalı olup olmadığına bakılmaksızın)
korunur. **[D]**

**6. Gizli dosyalar, `.env`, API anahtarları, JWT veya kullanıcı verileri yayın ağacına
taşınabilir mi?**
- `.env`/anahtar dosyaları: depoda yok, whitelist'te yok → **taşınmaz** **[D]**
- JWT: yalnızca `bulut-kimlik.js` içindeki **anon** anahtar → **taşınır (tasarım gereği)** **[D]**
- `service_role`/`sb_secret_`: **taşınmaz** (yalnızca yorum metni) **[D]**
- **Kullanıcı/kişisel veri: EVET** — `README.md` (e-posta, ad-soyad, yerel yol) ve
  `assets/js/varsayilan-veri.js` (gerçek e-posta; eski pakette ayrıca `sifre:'<ESKI_VARSAYILAN_PAROLA>'`) **[D]**
- **Rastgele gizli dosya riski:** `assets/` altına düşen her dosya filtresiz kopyalanır
  (denylist yok) → bugün temiz, yarın garanti değil **[D]/[Ç]**

**7. Parola, oturum ve kimlik doğrulama dosyalarının eşleştirmesi nasıl yapılıyor?**
Özel bir eşleştirme yok; sıradan varlık olarak kopyalanırlar:
`assets/js/giris.js` (parola doğrulama), `assets/js/yetki.js` (rol/oturum),
`assets/js/bulut.js` (bulut yazma/okuma), `assets/js/bulut-kimlik.js` (URL + anon anahtar +
oda kodu + `sifreAktarimi` bayrağı). Oturum bir **dosya değildir**
(`localStorage['isgtakip.oturum']`, `yetki.js:200`) → kopyalanacak oturum durumu yoktur. **[D]**

**8. Kaynak ve yayın dosyaları arasında hangi farklılıklar oluşabilir?**
Somut ölçüm (§10.2): 23 varlığın **16'sı farklı**, 7'si aynı; 5 kök dosyadan `index.html`,
`404.html` (yalnız CSS damgası), `README.md` farklı; `manifest.webmanifest` ve `.nojekyll`
aynı. En büyük sapmalar: `bulut.js` 1912→823 satır, `yetki.js` 1983→645, `sayfalar-rapor.js`
2143→1150, `giris.js` 484→637 (yayın **daha uzun** ama daha zayıf: `korunmasiz('sifreGuncelle')`
satır 188, açık `kodGonder` satır 458/463). **[D]**

**9. İşlem yarıda kesilirse yayın ağacı tutarsız kalabilir mi?**
**Evet.** Geçici dizin + atomik taşıma yok (satır 59-66). Kesinti sonrası `yayin/` içinde
**eksik** (28'den az dosyalı) ama dışarıdan geçerli görünen bir ağaç kalır; betik sayaç
özetini yalnızca sonda yazdığı için "kaç dosya kopyalandı" bilgisi kaybolur. Ek olarak
sonraki çalıştırma "klasör var" diyerek durur → elle silme zorunluluğu doğar. **[D]/[Ç]**

**10. Geri alma veya yedekten dönme mekanizması var mı?**
**Yok.** Kodda yedek alma/geri yükleme adımı bulunmuyor; `yayin/` git dışında olduğu için
git ile de kurtarılamıyor. Tek yol, çalıştırmadan **önce** elle alınan yeniden adlandırma
kopyasıdır (README §6.1'de tavsiye ediliyor ama otomatik değil). **[D]**

**11. İşlem sadece yerel dosya hazırlığı mı, yoksa uzak sunucuya yayınlama da yapabiliyor mu?**
**Yalnızca yerel.** `require` listesinde `fs` ve `path` dışında modül yok (satır 14-15);
`fetch`, `http(s)`, `child_process`, `net` **yok**; `deploy`, `upload`, `git` çağrısı **yok**. **[D]**

**12. Betiğin tekrar çalıştırılması güvenli ve idempotent mi?**
**Güvenli (fail-closed) ama idempotent değil.** İkinci çalıştırma `exit 1` ile durur
(satır 22-29); hiçbir şeyi bozmaz, ancak "aynı girdi → aynı sonuç" otomasyonu kurulamaz.
Commit'li sürüm ise **idempotent görünür ama yıkıcıdır**: her çalıştırmada paketi silip
yeniden üretir; whitelist dışı dosyalar her seferinde kaybolur. **[D]**

---

## §10. Kanıt eki

### 10.1 Dosya bazlı karşılaştırma (SHA-256 ilk 8 karakter · satır sayısı)

`assets/` (23 dosya):

| Dosya | Kaynak | Yayın | Satır (kaynak/yayın) | Durum |
|---|---|---|---|---|
| `assets/css/style.css` | `00F0608C` | `9068631F` | 1653 / 1574 | **FARKLI** |
| `assets/img/apple-touch-icon.png` | `9C84913C` | `9C84913C` | — | aynı |
| `assets/img/favicon.svg` | `44D0BF70` | `44D0BF70` | 12 / 12 | aynı |
| `assets/img/ikon-192.png` | `1A749BE1` | `1A749BE1` | — | aynı |
| `assets/img/ikon-512.png` | `159D15AC` | `159D15AC` | — | aynı |
| `assets/js/bicim.js` | `453B3E9F` | `02B78F29` | 199 / 197 | **FARKLI** |
| `assets/js/bulut-kimlik.js` | `6C426F34` | `170CAEF0` | 58 / 43 | **FARKLI** |
| `assets/js/bulut.js` | `56EDE933` | `8E1CE3A9` | **1912 / 823** | **FARKLI** |
| `assets/js/depo.js` | `5E8A623D` | `7F2805C0` | 3474 / 2254 | **FARKLI** |
| `assets/js/excel.js` | `BE4DF99F` | `BE4DF99F` | 546 / 546 | aynı |
| `assets/js/giris.js` | `A70B3D5A` | `5F9A92E2` | **484 / 637** | **FARKLI** |
| `assets/js/kontrol-listeleri.js` | `9CDC2573` | `9CDC2573` | 2834 / 2834 | aynı |
| `assets/js/personel-toplu.js` | `AE6AF061` | `AE6AF061` | 502 / 502 | aynı |
| `assets/js/plan-toplu.js` | `D44CCE42` | `8794B57F` | 644 / 644 | **FARKLI** |
| `assets/js/saglik-calisma-kitabi.js` | `1F1558B0` | `E07EB652` | 115 / 52 | **FARKLI** |
| `assets/js/saglik-takip.js` | `3F812352` | `4042212E` | 258 / 212 | **FARKLI** |
| `assets/js/saglik-toplu.js` | `11C10D15` | `11C10D15` | 450 / 450 | aynı |
| `assets/js/sayfalar-kayit.js` | `DFCD5FD4` | `A2137594` | 668 / 651 | **FARKLI** |
| `assets/js/sayfalar-rapor.js` | `FA843944` | `D2FBA9DF` | **2143 / 1150** | **FARKLI** |
| `assets/js/sayfalar.js` | `F8502268` | `6F6C3A2C` | 1077 / 883 | **FARKLI** |
| `assets/js/uygulama.js` | `90506508` | `A655C78D` | 4672 / 4053 | **FARKLI** |
| `assets/js/varsayilan-veri.js` | `9FCCF9C3` | `DEFFDE51` | 231 / 203 | **FARKLI** |
| `assets/js/yetki.js` | `8083EE5F` | `9214D1FC` | **1983 / 645** | **FARKLI** |

Kök dosyalar (5):

| Dosya | Kaynak | Yayın | Satır | Durum |
|---|---|---|---|---|
| `index.html` | `A3365B31` | `F79DA7FD` | 1248 / 1208 | **FARKLI** |
| `404.html` | `EE0D6790` | `55AE54C4` | 30 / 30 | **FARKLI** — yalnız `style.css?v=` damgası (`f675405d` → `dc480766`) |
| `manifest.webmanifest` | `A55534D4` | `A55534D4` | — | aynı |
| `.nojekyll` | `3F1D2777` | `3F1D2777` | — | aynı |
| `README.md` | `6B55C009` | `59387FB4` | 2350 / 1528 | **FARKLI** |

**Özet:** 23 varlıktan **16 farklı / 7 aynı**; 5 kök dosyadan **3 farklı / 2 aynı**. **[D]**

### 10.2 Güvenlik noktalarının kaynak ↔ yayın durumu

| Kontrol noktası | Kaynak (`assets/js/`) | Yayın (`yayin/assets/js/`) | Kanıt |
|---|---|---|---|
| `Authorization` başlığı | 2 (tanım `bulut.js:603`, kullanım 257) | 2 (tanım `bulut.js:257`) | **[D]** |
| `sifreAktarimi` | **9** eşleşme: bayrak `bulut-kimlik.js:56`, okuma `bulut.js:994/1006/1009`, `depo.js:3097-3113` | **0** eşleşme → bayrak yok, düz metin parola paylaşılan gövdeye yazılır | **[D]** |
| `sifreGuncelle` | 7 (`depo.js:3062`, `giris.js:123`, `yetki.js:610/1490/1802/1810/1815`) | 2 (`depo.js:2066`, `giris.js:188`) | **[D]** |
| `korunmasiz(...)` | 5 (`depo.js:3059`, `giris.js:123`, `yetki.js:1489/1490/1810`) | 3 (`giris.js:188` → `korunmasiz('sifreGuncelle')`, `yetki.js:545/642`) | **[D]** |
| `kodGonder` / `sifreSifirla` | **0 kod** (yalnızca `giris.js:476` yorumu: kaldırıldı) | **4 + 4** kod (`giris.js:138/458/463/628`, `184/193/531/630`) → **canlıda açık** | **[D]** |
| Şifre asgarisi | `giris.js:139` `minSifre()` | `giris.js:186` sabit **6** karakter | **[D]** |
| POST yazma | `bulut.js:1130` yorumu: `resolution=merge-duplicates` **bilinçli yok** (409 ile çakışma korunuyor) | `bulut.js:398` `prefer: 'resolution=merge-duplicates,return=minimal'` → **körlemesine upsert** | **[D]** |
| Yönetici varsayılanı | `varsayilan-veri.js:59` `sifre: ''` | `varsayilan-veri.js:32` `sifre: '<ESKI_VARSAYILAN_PAROLA>'` | **[D]** |
| `index.html` betik listesi | 18 `<script>` + 1 CSS | 18 `<script>` (aynı sıra) + 1 CSS | **[D]** |

### 10.3 `?v=` damga doğrulaması — **19/19 uyumlu**

`tools/varlik-surum.js:24-31` ile aynı algoritma (utf8 oku → `\r\n`→`\n` → SHA-1 → ilk 8
karakter) uygulanarak `index.html` içindeki 19 JS/CSS referansı yeniden hesaplandı:

```
TOPLAM=19  UYUMSUZ=0
```

**Yöntem notu (önemli):** `varsayilan-veri.js`, `yetki.js`, `sayfalar.js` dosyaları **UTF-8
BOM** ile başlar. .NET `ReadAllText` BOM'u **siler**, Node `readFileSync('utf8')` **korur**;
BOM'u silen bir elle hesaplama bu üç dosyada **yanlışlıkla "eski damga"** verir. Doğru
karşılaştırma `[IO.File]::ReadAllBytes` + `Encoding.UTF8.GetString` ile yapılmalıdır. **[D]**

### 10.4 Çalışma ağacı durumu (`git status --porcelain`, 18 kayıt — bu rapor hariç)

```
 M README.md
 M assets/js/bulut.js
 M index.html
 M package.json
 M supabase/MIGRASYON-DURUM.md
 M test/PG-ORTAM-ONKONTROL.sql
 M test/girisbuluttest.js
 M test/sema_rls_test.js
 M test/senkrontest.js
 M test/sifirlamaguvenlik_test.js
 M tools/kontrol.js
 M tools/yayin-hazirla.js          <-- incelenen betik (koruma commit edilmemiş)
?? supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql
?? test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md
?? test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md
?? test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md
?? test/Resimler.lnk
?? test/pg-sonuc-20261118-1235.csv
```

Ek: `git ls-files yayin` → **0**; `.gitignore` → `yayin/`; `git branch -a` → yerel dallar
`calisma/b3-guvenlik` (aktif), `calisma/p2-kapsam`, `calisma/r4-v2-hazirlik`; `.github/workflows/kontrol.yml`
→ Pages **doğrulaması** yapar (yayınlama adımı yok, `--bekle 300`). **[D]**

> İnceleme sonrası 19. kayıt bu raporun kendisidir:
> `?? test/H-9-K6-A0-YAYIN-SENKRONIZASYON-INCELEMESI.md`. Başka hiçbir dosya değişmedi. **[D]**

---

## §11. Kanıt boşlukları ve H.9 raporuyla çelişki

| # | Konu | Durum |
|---|---|---|
| **E1** | **`yayin/` gerçekten canlı sitenin kaynağı mı?** `package.json.homepage` + README §7.3 Pages kaynağını `main`/(root) gösteriyor; `tools/yayin-dogrula.js` canlıyı **depo köküyle** karşılaştırıyor. `yayin/` git dışı. İki açıklama mümkün: (a) canlı = depo kökü (o zaman `yayin/` yalnızca arşiv/alternatif host paketi), (b) canlı = `yayin/` içeriğinin elle yüklenmiş hâli. **Karar:** doğrulanmadan hiçbiri kabul edilmemeli. Doğrulama yolu (onay gerektirir, salt okuma): `npm run yayin:dogrula` (HTTP GET; yazma yapmaz) veya GitHub Pages ayarının ekran görüntüsü. **[E]** |
| **E2** | H.9-K6 raporu, "canlı yayın ağacı" olarak `yayin/` dosyalarını esas alıyor (`yayin/assets/js/bulut.js` 823 satır vb.). Bu inceleme o **dosyaların varlığını ve içeriğini doğruladı [D]**, ancak bunların **canlı olduğunu doğrulayamadı [E]**. Bu nedenle H.9 §G adım 0 ("yayın ağacını senkronize et, canlıdaki üç riski kapatır") ifadesi **kanıtlanmamış bir nedensellik** içeriyor. **[E]** |
| **E3** | `isg_veri_anon` politikası / Supabase tarafı bu incelemenin kapsamı dışında; hiçbir bağlantı kurulmadı. **[E]** |
| **E4** | Canlı sitenin gerçekten hangi `README.md`'yi servis ettiği (kişisel veri sızıntısının canlıda olup olmadığı) doğrulanmadı; **paket içinde olduğu kesin [D]**. **[E]** |
| **E5** | `yayin/` ağacının ne zaman, hangi commit'ten üretildiği bilinmiyor (git dışı, üretim kaydı yok). Yeniden üretilebilirlik yok. **[E]** |

---

## §12. Sonuç

### 12.1 Hüküm

> **KOŞULLU GÜVENLİ.**
> `tools/yayin-hazirla.js`'in **çalışma ağacındaki** sürümü yalnızca yerel dosya kopyalar,
> ağa çıkmaz, mevcut `yayin/` klasörünü ezmez veya silmez. Ancak (1) bu koruma **commit
> edilmemiş** (HEAD sürümü `rmSync` ile yıkıcı), (2) yedek/geri alma yok, (3) paket kişisel
> veri (gerçek e-posta, ad-soyad, yerel yol; eski pakette `sifre:'<ESKI_VARSAYILAN_PAROLA>'`) taşıyor ve
> (4) `yayin/`'in canlı kaynak olduğu kanıtlanmadı. Bu dört nokta kapatılmadan çalıştırma
> **önerilmez**.

### 12.2 Kabul kriteri kontrolü

| Kriter | Durum |
|---|---|
| Hiçbir betik çalıştırılmamış olmalı | **Sağlandı** — `node`/`npm` hiç çağrılmadı |
| Hiçbir dosya değiştirilmemiş olmalı | **Sağlandı** — yalnızca bu rapor oluşturuldu (`test/H-9-K6-A0-...md`); kaynak, `yayin/`, `tools/` değişmedi |
| Git veya Supabase işlemi yapılmamış olmalı | **Sağlandı** — yalnızca `git status/diff/log/branch/ls-files` **okuma**; Supabase bağlantısı yok |
| Betiğin tüm yazma ve silme etkileri anlaşılmış olmalı | **Sağlandı** — §2.2 (3 senaryo), §8 (sayılar), §10.1 (28 dosya) |
| Belirsizlik varsa güvenli kabul verilmemeli | **Uygulandı** — §11/E1-E5 açıkça **KOŞULLU** statüsüne yol açtı |

### 12.3 İlk üç eylem (öneri sırası)

1. `tools/yayin-hazirla.js` korumasını **commit et** + (tercihen) `test/` altına "hedef varsa
   çalışmaz" testini ekle → R1 kapanır.
2. `yayin/`'i `yayin-yedek-<zaman>` olarak yeniden adlandır → R2 kapanır.
3. `README.md` ve `varsayilan-veri.js`'teki kişisel veriyi temizle (veya `README.md`'yi
   paketten çıkar) → R3 kapanır.

Sonra: `node tools/varlik-surum.js --denetle` → `npm test` → `node tools/yayin-hazirla.js`
→ 28 dosya / 0 fark doğrulaması → (yayına alma ayrı ve elle) → `npm run yayin:dogrula`.

---

*Bu rapor salt okunur bir incelemenin çıktısıdır; hiçbir betik çalıştırılmamış, hiçbir kaynak
veya yayın dosyası değiştirilmemiş, git yazma işlemi ve Supabase bağlantısı yapılmamıştır.*
