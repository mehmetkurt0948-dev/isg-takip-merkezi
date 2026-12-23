# R20 — Git Kancaları, `yayin/` Zinciri ve Cloudflare Geçiş Denetimi

Tarih: 23.11.2026 · Kapsam: `isg-takip-merkezi` deposunun commit/push/yayın zinciri,
`yayin/` paketi, GitHub Pages yayınının gerçek yüzeyi ve Cloudflare Pages + Access'e
geçiş/geri dönüş planı · Mod: **salt okunur** (hiçbir commit, push, dal değişikliği,
kanca düzenlemesi, `yayin-hazirla.js` çalıştırması, deploy veya platform bağlantısı
yapılmadı; yalnızca bu rapor dosyası oluşturuldu).

Kanıt etiketleri: **[D]** dosya içeriği · **[Ö]** ölçüm/sayım · **[Ç]** çalıştırılan
komut çıktısı (git, canlı HTTP) · **[H]** harici doküman · **[E]** doğrulanamadı/eksik.

---

## §0 Yönetici özeti

1. **Yayınlanan şey `yayin/` paketi değil, depo kökünün tamamı.** Canlı sitede
   `KURULUM-BULUT.md` (5.813 B), `tools/yayin-hazirla.js` (1.472 B),
   `test/kontrol-ilk.txt` (2.349 B) ve `package.json` **HTTP 200** dönüyor. GitHub Pages
   `main / (root)` dal yayını olarak çalışıyor (README:1079–1083); dolayısıyla `assets/`,
   `test/`, `supabase/`, `tools/` ve tüm Markdown belgeleri **herkese açık**. **[Ç]**

2. **Canlı sürüm temiz ve tek bir commit'e sabit:** yayındaki `assets/js/bulut.js`
   28.603 B, yani `origin/main` blob boyutuyla birebir aynı; canlı
   `assets/js/varsayilan-veri.js` içinde `sifre: ''` var, `<ESKI_VARSAYILAN_PAROLA>` yok.
   `origin/main` = yerel `main` = `99ed617` (09.11.2026). **[Ç]**

3. **B3 güvenlik düzeltmeleri yayında değil ve yalnızca bu makinede.** Yerel dal
   `calisma/b3-guvenlik`, HEAD `5ec6fd0`, `origin/main`'in **2 commit ilerisinde**;
   üstelik uzakta `origin/calisma/b3-guvenlik` **hiç yok** (uzakta yalnızca
   `origin/main` ve `origin/calisma/p2-kapsam`). Ayrıca 12 dosya commit'lenmemiş
   değişiklik, 16 dosya izlenmeyen olarak duruyor. Yani `post-commit`'in otomatik push
   vaadi **bu dalda gerçekleşmemiş** ve kanca bunu yalnızca `stderr`'a uyarı olarak
   yazıp `exit 0` ile geçmiştir (`.githooks/post-commit`:30–32). **[Ç][D]**

4. **`main` üzerinde commit = anında yayın, testler yayından *sonra*.** `post-commit`
   commit'i doğrudan `origin/<dal>`'a gönderiyor (satır 27); GitHub Pages `main`'e push
   anında yayınlıyor; `.github/workflows/kontrol.yml` ise yalnızca `push: branches:[main]`
   ile **sonradan** çalışıyor ve içinde deploy adımı yok (satır 3–6, 24–34). Bugün bu risk
   yalnızca "çalışma dalı `main` değil" tesadüfüyle sınırlı. **[D][Ç]**

5. **`yayin/` paketi bayat ve tehlikeli:** 28 dosya / 1.260.493 B; bunların **18'i**
   kaynak ağacından SHA-256 ile farklı. En kritik fark
   `yayin/assets/js/varsayilan-veri.js:32` → `sifre: '<ESKI_VARSAYILAN_PAROLA>'`, kaynakta ise
   `assets/js/varsayilan-veri.js:59` → `sifre: ''`. Bu klasör olduğu gibi herhangi bir
   statik sunucuya yüklenirse **çalışan varsayılan yönetici şifresi yeni adrese taşınır**. **[Ö][D]**

6. **Paket üretim aracının iki farklı sürümü var.** Yerel çalışma ağacındaki
   `tools/yayin-hazirla.js` hedef klasör varsa hiç dokunmadan duruyor (satır 22–29),
   ama **yayındaki** kopya hâlâ `fs.rmSync(hedef, { recursive: true, force: true })`
   içeren eski sürüm. Yani "silmeyen" güvenlik kuralı yayınlanmamış; o kodu çalıştıran
   herkes `yayin/`'i silip yeniden üretir. **[Ç][D]**

7. **Doğrulama aracı GitHub Pages'e sabit.** `tools/yayin-dogrula.js:24` adresi
   `package.json` içindeki `homepage` alanından alıyor (`package.json:6` →
   `https://<GITHUB_KULLANICI>.github.io/isg-takip-merkezi/`). Cloudflare'e geçildikten
   sonra bu araç **eski siteyi** doğrulamaya devam eder ve yeşil görünür; CI'deki
   `canli` işi (kontrol.yml:33–34) bu yüzden yanlış güven verir. **[D]**

8. **Cloudflare için önerilen yol Direct Upload'dur.** Git entegrasyonu seçilirse
   "daha sonra Direct Upload'a geçilemez" (Cloudflare known issues, birebir):
   *"If you deploy using the Git integration, you cannot switch to Direct Upload later."*
   Ayrıca Git entegrasyonu, bugünkü "her commit yayınlanır" davranışını platform
   düzeyinde kalıcılaştırır. **[H]**

9. **Access tek başına yeterli değil ve `pages.dev`'i varsayılan olarak korumuyor.**
   Proje ayarlarındaki *Enable access policy* yalnızca önizleme dağıtımlarını korur:
   *"Note that this will only protect your preview deployments … and not your
   `*.pages.dev` domain or custom domain."* `pages.dev` için Access uygulamasında
   alt alan adındaki `*`'ın silinmesi gerekir. Dahası Access, Supabase RLS'inin ve
   uygulama içi yetkilendirmenin yerine geçmez: yayındaki `bulut.js` hâlâ
   `for all to anon using (true) with check (true)` politikasını taşıyor, yani
   anon anahtar + oda kodu bilen biri Access'i tamamen atlayarak REST uç noktasından
   veri okuyabilir. **[H][D]**

10. **Güvenli sıra:** (a) yerel B3 işini kaybetmeden bir dala alıp uzağa yedekle →
    (b) `yayin/`'i kilitle ve onarılmış araçla yeniden üret → (c) yayın yüzeyini
    daralt → (d) Cloudflare Direct Upload'a **onarılmış** paketi yükle →
    (e) `pages.dev` + önizleme Access'ini kur ve doğrula → (f) kabul kriterleri
    geçince GitHub Pages'i kapat. Geri dönüş her adımda tek komutla mümkündür çünkü
    GitHub Pages kapatılana kadar canlı ve `main` ile aynıdır (§8).

---

## §1 Kanıt sözleşmesi ve yöntem

### §1.1 Etiketler
R16/R17/R19 ile aynı sözleşme kullanıldı (§0'daki tanımlar). Bu raporda **[E]** ile
işaretlenen her madde, depo içinden veya genel ağdan doğrulanamayan, yalnızca platform
panosundan görülebilecek bilgidir; varsayım olarak kullanılmadı.

### §1.2 Bu oturumda çalıştırılan salt okunur komutlar **[Ç]**
`git rev-parse --abbrev-ref HEAD`, `git log -1`, `git rev-list --left-right --count
HEAD...origin/main`, `git rev-list --count main...origin/main`, `git branch -r`,
`git config --get core.hooksPath`, `git ls-files .githooks`, `git ls-files yayin`,
`git ls-files --error-unmatch package-lock.json`, `git status --porcelain=v1 -uall`,
`git cat-file -s origin/main:assets/js/bulut.js`, `git cat-file -s HEAD:assets/js/bulut.js`,
`Get-FileHash -Algorithm SHA256` (kaynak ↔ `yayin/`), `Select-String` (satır numaralı
kanıt), `Get-ChildItem -Recurse -File` (paket sayımı) ve canlı siteden `GET`
(`/KURULUM-BULUT.md`, `/tools/yayin-hazirla.js`, `/test/kontrol-ilk.txt`,
`/assets/js/bulut.js`).

### §1.3 Bu raporda yapılmayanlar
Commit/push/tag/dal işlemi, `core.hooksPath` değişikliği, kanca düzenlemesi,
`npm run yayin` / `npm test` çalıştırması, dosya taşıma/silme, Cloudflare, GitHub veya
Supabase panosunda **hiçbir** işlem, DNS değişikliği, deploy. Hiçbir gizli anahtar
okunmadı/yazılmadı; raporda anahtar, token veya parola değeri yok.

---

## §2 Bugünkü Git ve yayın mimarisi

### §2.1 Depo ve dal durumu **[Ç]**

| Ölçüm | Değer |
|---|---|
| Etkin dal | `calisma/b3-guvenlik` |
| HEAD | `5ec6fd0` — "guvenlik: B3 P2 P3 ve PostgreSQL test hazirligi" (10.11.2026) |
| `origin/main` | `99ed617` — "belge: 2.28.0 surum notlari ve R4 Supabase Auth/RLS gecis plani" (09.11.2026) |
| Yerel `main` | `99ed617` (origin/main ile **eşit**: 0 ileri / 0 geri) |
| `HEAD...origin/main` | **2 ileri / 0 geri** |
| Uzak dallar | `origin/main`, `origin/calisma/p2-kapsam` — **`calisma/b3-guvenlik` yok** |
| `core.hooksPath` | `.githooks` |
| Takip edilen kancalar | `.githooks/pre-commit`, `.githooks/pre-push`, `.githooks/post-commit` |
| `package-lock.json` | var (26.610 B), takipte → `npm ci` çalışabilir |
| `package.json` sürümü | `2.29.0` (yerel) — canlıdaki `2.28.0` ile uyumsuz |

**Sonuç:** yayınlanan sürüm `2.28.0`; B3 kapsamındaki tüm sertleştirmeler (giriş
akışı, `bulut.js` +266 satır, `yetki.js` +140 satır, yeni migration'lar, yeni testler)
**hiç yayınlanmamış** ve **uzak yedeği de yok**.

### §2.2 Kancaların fiili davranışı

| Kanca | Yaptığı | Satır | Atlatma yolu |
|---|---|---|---|
| `pre-commit` | `tools/varlik-surum.js` ile `?v=` damgalarını içerik özetine eşitler, değişen sayfaları `git add` eder; commit'lenecek `.js` dosyalarında `node --check`; `<<<<<<<` çakışma denetimi | 11–14, 16–21, 24–29, 32–37 | Kanca kurulu değilse hiç çalışmaz; `git commit --no-verify` |
| `pre-push` | `varlik-surum.js --denetle` + `npm test` (çıktı gizli; başarısızsa push durur) | 14–17, 19–23 | `ISG_TEST_ATLA=1 git push` (9–12), `git push --no-verify` |
| `post-commit` | `git push origin HEAD:refs/heads/<dal>`; ayrık HEAD, `origin` yokluğu ve `ISG_OTOMATIK_PUSH=0` durumlarında atlar; **push hatasında yalnızca uyarı + `exit 0`** | 10–13, 15–19, 21–24, 26–29, 30–32 | `ISG_OTOMATIK_PUSH=0 git commit` |

Kurulum `tools/hooks-kur.js:45` (`git config core.hooksPath .githooks`) ile yapılıyor ve
`package.json:36` (`prepare`) sayesinde `npm install` sırasında kendiliğinden çalışıyor.
Bu, kancaların **istemci tarafında** olduğu gerçeğini değiştirmiyor: kancalar depoya
işlenmiş olsa da (`git ls-files` ile doğrulandı) her klonda `core.hooksPath`
ayarlanmadan etkisizdir ve sunucu tarafında zorlanamaz. **[D][Ç]**

### §2.3 Yayın zinciri (bugünkü gerçek akış)

```
git add . && git commit -m ...            (main dalında)
   └─ pre-commit: ?v= damgaları + sözdizimi + çakışma
   └─ post-commit: git push origin HEAD:refs/heads/main
        └─ GitHub Pages (Deploy from a branch: main / root)  → ANINDA YAYIN
        └─ GitHub Actions kontrol.yml (push: main)           → testler SONRADAN
             └─ job canli: node tools/yayin-dogrula.js --bekle 300
```

Belgelenen kullanım da bu: README:1048–1051 → *"Sonraki tüm değişikliklerde yalnızca
`git add` + `git commit` yeterlidir … Elle `git push` ve elle numara artırma gerekmez."*
**[D]**

### §2.4 `yayin/` paketi zinciri

- Üretim: `npm run yayin` → `tools/yayin-hazirla.js` → `yayin/` (kopyalananlar:
  `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `README.md`, `assets/`). **[D]** (satır 31–38)
- `yayin/` **depoya girmiyor**: `.gitignore:9`. **[D]** — yani paket her makinede
  yerel bir yan üründür, sürümlenmez, tazeliği garanti değildir.
- Depoda `yayin/`'i üreten veya yükleyen bir CI adımı **yok**; `kontrol.yml` yalnızca test
  ve canlı doğrulama yapıyor. **[D]**
- İki farklı araç sürümü var: yerel (guard'lı, satır 22–29) ve yayındaki
  (guard'sız, `fs.rmSync`). **[Ç]**

### §2.5 GitHub Pages yapılandırması **[D][Ç]**

- Kaynak: `Deploy from a branch`, `main` / `(root)` (README:1079–1083).
- Kökte `.nojekyll` (91 B) var → Jekyll işlemesi kapalı, yani **depodaki her dosya**
  olduğu gibi servis edilir.
- Kökte ve `yayin/` içinde `CNAME` yok → özel alan adı kullanılmıyor; adres
  `https://<GITHUB_KULLANICI>.github.io/isg-takip-merkezi/`.
- Canlı `package.json` servis ediliyor ve `2.28.0` diyor → yayın = `origin/main`.
- Canlı `assets/js/bulut.js` 28.603 B = `origin/main:assets/js/bulut.js` 28.603 B
  (yerel HEAD 38.415 B) → yayın ile yerel çalışma arasındaki fark ölçüldü.
- `_headers`, `_redirects`, `_routes.json`, `wrangler.toml` **yok** → CSP, HSTS,
  `X-Content-Type-Options` gibi başlıklar bugün hiç gönderilmiyor. **[Ç]**

---

## §3 Otomatik push ve yayın tetikleme riskleri

### F1 — `post-commit` sessiz başarısızlık (P1)
Kanca push hatasını yakalıyor, `stderr`'a yazıyor ve `exit 0` ile çıkıyor
(`.githooks/post-commit`:30–32). Sonuç: commit atıldı sanılır, uzakta karşılığı yoktur.
Bu oturumun kanıtı bunun **gerçekleşmiş** olduğunu gösteriyor: `5ec6fd0` ve `a85964e`
commit'leri yerelde, `origin/calisma/b3-guvenlik` uzakta **yok**, `HEAD` 2 commit ileri.
Aynı dalda 12 dosya da commit'lenmemiş durumda.
*Etki:* tek makine arızası = B3 işinin tamamının kaybı; ayrıca "push edildi" sanılıp
GitHub Pages/CI'ın güncel olduğu varsayımı.
*Önlem (bu rapor kapsamı dışında, öneri):* push hatasında `exit 1`; `git status -sb`
sonrası `## …[ahead N]` denetimi; günlük `git bundle`/uzak dal yedeği.

### F2 — `main`'e commit = geri alınamaz yayın (P1)
`post-commit` dal adını koruyarak push ediyor (satır 27). `main` üzerinde çalışılırsa her
commit anında `https://<GITHUB_KULLANICI>.github.io/isg-takip-merkezi/` adresine çıkar.
Geri alma yolu yalnızca yeni bir commit (veya `git revert` + tekrar push) — yani hatalı
sürüm, düzeltme yayınlanana kadar **canlıda kalır**.
*Kanıt:* README:1048–1051 bu akışı standart yöntem olarak anlatıyor; Pages `main/(root)`. **[D]**

### F3 — Yayın, testlerden önce gerçekleşiyor (P1)
`kontrol.yml` `push: branches: [main]` ile tetikleniyor ve yalnızca `test` + `canli`
işlerini içeriyor; **deploy adımı yok** (satır 1–6, 19–22, 24–34). Yayın GitHub Pages'in
kendi mekanizmasıyla, push anında oluyor; `npm test` ve `yayin-dogrula.js` sonradan
koşuyor. Kırmızı bir CI, yayını **durdurmuyor**; yalnızca haber veriyor.
*Önlem önerisi:* yayını `workflow_run`/`needs: test` ile kapılı hale getirmek veya
Cloudflare Direct Upload'a yalnızca yeşil testten sonra elle/otomatik yüklemek (§7).

### F4 — Kancalar sunucu tarafında zorlanamıyor (P2)
`core.hooksPath` yerel bir yapılandırmadır; `git commit --no-verify`,
`git push --no-verify`, `ISG_TEST_ATLA=1`, `ISG_OTOMATIK_PUSH=0` ile tüm zincir atlanır
(`pre-push`:9–12, `post-commit`:21–24). Depo ayarlarında dal koruması / zorunlu durum
denetimi olup olmadığı **panodan** görülür: **[E]**. Bugünkü CI tek iş akışı olduğundan,
korumasız bir `main`'e doğrudan push hem yayını hem test atlamayı mümkün kılar.
*Ayrıca:* `pre-push` testleri `npm test`'in tamamıdır; jsdom tabanlı UI testleri
yavaşsa geliştirici `ISG_TEST_ATLA=1` alışkanlığı edinebilir → kültürel risk.

### F5 — Doğrulama yanlış hedefi kontrol ediyor (P2, geçiş sonrası P1)
`tools/yayin-dogrula.js:24` hedefi `package.json:6` `homepage` alanından okuyor; betik
`index.html`, `bulut.js`, `yayin-hazirla.js`, `kontrol-ilk.txt` gibi dosyaları bu adresten
çekip yerelle karşılaştırıyor (satır 73–106). `homepage` güncellenmezse Cloudflare'e
geçiş sonrası araç **GitHub Pages'i** doğrular ve "canlı sürüm yerelle aynı" der; iki site
farklı içerik taşısa bile CI yeşil kalır.

### F6 — Sürüm numarası tek kaynaktan gelmiyor (P2)
Yerel `package.json` 2.29.0, canlı 2.28.0, yayındaki `README.md` 156.169 B (R16) —
yani `?v=` damgaları içerikten türetiliyor ama **ürün sürümü** elle artırılıyor. Kancalar
`?v=` eşitliğini garanti eder, sürüm notları ile kodun uyumunu garanti etmez.

---

## §4 Yayın paketindeki hassas veri riskleri

### §4.1 Ölçülen paket **[Ö]**
`yayin/` = **28 dosya, 1.260.493 B** (≈1.231 KB). Dağılım **[Ö]**: kök 5 dosya
(`index.html`, `404.html`, `README.md`, `manifest.webmanifest`, `.nojekyll`),
`assets/css/style.css` (1), `assets/img/*` (4: `favicon.svg`, `apple-touch-icon.png`,
`ikon-192.png`, `ikon-512.png`), `assets/js/*.js` (18). `tools/`, `test/`, `supabase/`,
`package.json`, `KURULUM-BULUT.md` **pakette yok** — yani paket, bugünkü kök yayınından
belirgin biçimde dar. Sorun paketin kendisinde değil, **bayatlığında** ve bugün **hiç
kullanılmıyor** olmasında.

### F7 — Varsayılan yönetici şifresi pakette duruyor (yükleme hâlinde P0)
- `yayin/assets/js/varsayilan-veri.js:32` → `sifre: '<ESKI_VARSAYILAN_PAROLA>'` **[D]**
- `assets/js/varsayilan-veri.js:59` → `sifre: ''` **[D]**

Kaynak düzeltilmiş, paket düzeltilmemiş. Paketin herhangi bir statik sunucuya (Cloudflare
Direct Upload, S3, Netlify, GitHub'a elle yükleme) çıkması, "kullanıcı adı + <ESKI_VARSAYILAN_PAROLA>" ile
giriş yapılabilen bir yönetici hesabını yeni adrese taşır: R19'da kapatılan P0'ın
**yeniden açılması** demektir.

### F8 — 18 dosyalık içerik sapması (P1)
SHA-256 karşılaştırmasında farklı çıkan dosyalar **[Ö]**:
`404.html`, `index.html`, `README.md`, `assets/css/style.css`, `assets/js/bicim.js`,
`bulut-kimlik.js`, `bulut.js`, `depo.js`, `giris.js`, `plan-toplu.js`,
`saglik-calisma-kitabi.js`, `saglik-takip.js`, `sayfalar-kayit.js`, `sayfalar-rapor.js`,
`sayfalar.js`, `uygulama.js`, `varsayilan-veri.js`, `yetki.js`.
Bu liste `bulut.js` ve `yetki.js` gibi **yetkilendirme yüzeyini** taşıyan modülleri
içeriyor: paket, B3 sertleştirmelerinden önceki davranışı temsil ediyor. Ayrıca hiçbir
dosya "kaynağı yok" (YOK-KAYNAK) çıkmadı; yani paket **fazla** değil, **eski**.

### F9 — `README.md` bilinçli olarak pakete giriyor (P2)
`tools/yayin-hazirla.js:36` listesinde `README.md` var; README ise kurulum bölümünde
yerel mutlak yolu
(`C:\Users\<KULLANICI>\.cline\data\workspaces\chat\isg-siteleri\isg-takip-merkezi`,
README:1040) ve kişisel GitHub kullanıcı adını içeriyor. Bu, R16'daki "yayında README
var" bulgusunun kaza değil **araç listesinin sonucu** olduğunu gösteriyor. Cloudflare'e
geçerken bu satırın bilinçli korunup korunmayacağı bir karar maddesidir (§7 Adım 2).

### F10 — Kök yayını paketten çok daha geniş (bugün aktif, P0/P1)
Bugün yayınlanan şey `yayin/` değil, depo kökü. Canlı doğrulanan örnekler **[Ç]**:
`/KURULUM-BULUT.md` (5.813 B — Supabase kurulum anlatımı), `/tools/yayin-hazirla.js`
(1.472 B), `/test/kontrol-ilk.txt` (2.349 B), `/package.json` (bağımlılık ve script
envanteri). `supabase/migrations/*.sql` ve `test/*.js` aynı kökte olduğundan aynı yolla
erişilebilir; tek tek listelemek yerine **kural** olarak yazıyorum: `.nojekyll` nedeniyle
depodaki **her izlenen dosya** yayınlanır. Bu, R19'un "test/ ve belgeler yayında"
bulgusunun kök nedenidir ve Cloudflare'e geçiş bunu **otomatik düzeltmez**: Git
entegrasyonu seçilirse aynı davranış birebir kopyalanır. Direct Upload seçilirse yayın
yüzeyi `yayin/`'in içeriğine iner — asıl kazanç budur.

---

## §5 Kaynak ↔ `yayin/` sapması: neden ve sonuç

| Boyut | Kaynak ağacı | `yayin/` | Sonuç |
|---|---|---|---|
| Dosya sayısı | 104 izlenen dosya | 28 | Paket dar ama bayat |
| Sürüm | `2.29.0` (`package.json:6`) | Pakette sürüm damgası yok | Sürüm notları pakete yansımıyor |
| `varsayilan-veri.js` | `sifre: ''` (satır 59) | `sifre: '<ESKI_VARSAYILAN_PAROLA>'` (satır 32) | **P0** (yüklenirse) |
| `yetki.js` | 1.983 satır (B3 sonrası) | 645 satır | Yetkisiz erişim davranışı geri gelir |
| Üretim aracı | guard'lı (22–29) | guard'sız (`fs.rmSync`) | Paket üretimi veri kaybı riski taşır |

**Kök neden:** `yayin/` sürümlenmiyor (`.gitignore:9`) ve CI'da yeniden üretilmiyor;
paket yalnızca birinin elle `npm run yayin` çalıştırdığı anda tazelenir. B3 dalında
`yayin/` yeniden üretilmediği için 10.11.2026'dan kalma içerik duruyor. Ayrıca yerel
guard, mevcut klasör varken üretimi **kasıtlı olarak** engellediği için (`yayin-hazirla.js`:22–29)
tazeleme için önce elle taşıma gerekiyor — yani "bayat paket" durumu kendi kendini
besliyor.

**Karar:** Cloudflare'e **`yayin/` yüklenmemeli**; önce paket sıfırdan, guard'lı araçla,
B3 sonrası ağaçtan üretilip §9'daki kriterlerle doğrulanmalı.

---

## §6 Cloudflare seçenekleri

### §6.1 İki yükleme modeli (ve geri dönüşü olmayan fark)

| | **A — Direct Upload** | **B — Git entegrasyonu** |
|---|---|---|
| Kaynak | `yayin/` klasörü (wrangler / panodan yükleme) | GitHub deposu + build komutu |
| Yayın yüzeyi | Yalnızca yüklenen dosyalar (28 dosya) | Depo kökü (bugünkü 104 izlenen dosya) — `.nojekyll` rolü yok, build çıktısı neyse o |
| Otomatik yayın | Yok; yükleme bilinçli | Var; üretim dalına her push yayınlar |
| Mevcut kancalarla etkileşim | Nötr (auto-push yayına dönüşmez) | **Risk artar**: `post-commit` → push → anında canlı |
| Geri alınabilirlik | Dağıtım geçmişinden tek tıkla rollback | Aynı, artı `git revert` |
| Sonradan model değişimi | → B'ye geçilebilir | **→ A'ya geçilemez** |

Cloudflare dokümanı, Git entegrasyonunun tek yönlü kapı olduğunu açıkça yazıyor **[H]**:
> "If you deploy using the Git integration, you cannot switch to Direct Upload later."

**Öneri: A.** Gerekçe: (i) yayın yüzeyi `yayin/` ile sınırlanır (F10'un doğrudan çözümü),
(ii) "commit = yayın" bağı kopar, F2/F3 riskleri platformdan silinir, (iii) `yayin/`
zaten üretim çıktısı olarak tasarlanmış (`tools/yayin-hazirla.js`), (iv) paket doğrulanmadan
yükleme yapılmaz → F7 için ikinci bir kapı.

### §6.2 Access'in gerçekten koruduğu şey (birebir doküman) **[H]**

- Proje ayarı (*Settings → General → Enable access policy*) **yalnızca önizlemeleri** korur:
  > "Note that this will only protect your preview deployments (for example,
  > `373f31e2.user-example.pages.dev` and every other randomly generated preview link)
  > and not your `*.pages.dev` domain or custom domain."
- Önizleme adresleri **varsayılan olarak herkese açıktır**:
  > "By default, these deployment URLs are public. Enabling the access policy will
  > restrict viewing project deployments to your Cloudflare account."
- Yani "Access'i açtım, site kapandı" varsayımı **yanlıştır**: `proje.pages.dev` ve
  `*.proje.pages.dev` önizlemeleri ayrı ayrı ele alınmalıdır.

### §6.3 `*.pages.dev`'i Access arkasına alma (doküman adımları) **[H]**
1. Workers & Pages → proje → **Settings → Enable access policy**.
2. Oluşan önizleme politikasında **Manage** → Access → Applications → proje → **Configure**.
3. **Public hostname → Subdomain alanındaki `*` işaretini sil** ve kaydet
   (ad çakışması hatasında uygulama adını değiştirin).
4. Bu noktada `*.pages.dev` Access arkasındadır; **önizlemeleri yeniden korumak için**
   proje → Settings → General → *Enable access policy*'yi tekrar seçin.
5. İki politikanın (biri `proje.pages.dev`, biri `*.proje.pages.dev`) oluştuğunu doğrulayın.

Bu adımların atlanması hâlinde en sık görülen durum: **üretim `pages.dev` açık kalır**,
yalnızca önizlemeler korunur. Denetimde bu, "Access var" sanılan ama herkese açık bir site
demektir.

### §6.4 Access'in **çözmediği** şeyler (kritik)
1. **Supabase RLS yerine geçmez.** Access yalnızca HTML/JS teslimini korur; `supabase.co`
   uç noktası ayrı bir alan adıdır ve Access kapsamı dışındadır. Yayındaki `bulut.js`
   `for all to anon using (true) with check (true)` politikasıyla çalıştığı sürece anon
   anahtar + oda kodu bilen biri tarayıcı dışından tüm tabloları okuyabilir. **[D]**
2. **Uygulama içi yetkilendirmenin yerine geçmez.** Access kimliği (ör. e-posta OTP)
   uygulamaya taşınmaz; `giris.js`/`yetki.js` rolleri değişmez.
3. **Statik varlıklar için önbellek/CDN davranışını değiştirmez**; Access yalnızca
   kimlik doğrulama katmanıdır, veri sızıntısını engellemez.
4. **Arama motoru indeksini geri almaz**: GitHub Pages bugün indekslenmiş olabilir;
   taşıma sonrası eski adresin kapatılması ve `robots.txt`/`X-Robots-Tag` gerekir.
5. **Ücretsiz plan sınırı**: Zero Trust Access ücretsiz katmanda kullanıcı sayısı
   sınırlıdır (50 kullanıcı) — tek kullanıcılı kurulum için yeterli, çok kullanıcılı
   saha ekibi için plan gerekir. **[H]**

### §6.5 Başlıklar ve yönlendirmeler
Cloudflare Pages `_headers` ve `_redirects` dosyalarını destekler; bugün depoda yok.
Geçişte en az şunlar önerilir (paket içine, sır içermeyen):
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
`Permissions-Policy` (kamera/mikrofon hariç), `Content-Security-Policy` (Supabase
alan adına `connect-src` izniyle), önizleme/`pages.dev` için `X-Robots-Tag: noindex`.
`404.html` Cloudflare Pages'te de desteklenir; `_redirects` ile `/index.html → /`
normalleştirmesi yapılabilir. **[H]**

### §6.6 Özel alan adı + Access sırası (tuzak) **[H]**
Cloudflare known issues, Access politikası etkin bir alan adına özel alan adı
eklenemediğini belirtir: *"It is currently not possible to add a custom domain with a
Cloudflare Access policy already enabled on that domain."* Dolayısıyla sıra:
**önce özel alan adını ekle → sonra o alan adı için Access uygulamasını oluştur.**
Ters sıra, alan adı ekleme adımını kilitler. Ayrıca Access arkasındaki özel alan adında
sertifika doğrulaması için `/.well-known/acme-challenge/*` yolunun Access'ten muaf
tutulması gerekir. Bugün `CNAME` olmadığı için bu adımlar **opsiyonel**; özel alan adı
kullanılmayacaksa atlanır.

---

## §7 Güvenli geçiş sırası (öneri — bu denetimde uygulanmadı)

Her adımda **durma noktası** var: doğrulama geçmezse sonraki adıma geçilmez.

### Adım 0 — Yerel işi güvenceye al (yayın etkisi yok)
`calisma/b3-guvenlik` dalındaki 2 commit + 12 değişiklik + 16 izlenmeyen dosya bugün
**tek kopya**. Önce bunlar commit'lenip dala işlenir, sonra dal **uzağa** gönderilir
(`git push -u origin calisma/b3-guvenlik`) — bu dal `main` olmadığı için GitHub Pages'i
tetiklemez. Ek sigorta: `git bundle create ../isg-b3-<tarih>.bundle --all`.
**Doğrulama:** `git status -sb` temiz; `git branch -r` çıktısında dal görünüyor;
`origin/main` hâlâ `99ed617`.
**Durma:** push reddedilirse (kimlik/ağ) önce bunu çöz — F1 tekrar etmesin.

### Adım 1 — `yayin/`'i kilitle
`yayin/` → `yayin-eski-20261123/` olarak **yeniden adlandırılır** (silinmez). Amaç: F7
paketinin yanlışlıkla yüklenmesini imkânsız kılmak ve yeni üretime yer açmak.
**Doğrulama:** `yayin/` yok; `yayin-eski-…/` 28 dosya.
**Durma:** eski klasördeki `sifre: '<ESKI_VARSAYILAN_PAROLA>'` kaydı bir yere kopyalanmaz/commit'lenmez.

### Adım 2 — Paketi onarılmış araçla yeniden üret
Önce `tools/yayin-hazirla.js`'in guard'lı sürümünün **gerçekten** kullanıldığı doğrulanır
(yayındaki eski kopya `fs.rmSync` içeriyor — §2.4). Sonra `npm run yayin`.
`README.md`'nin pakete girip girmeyeceği bu adımda kararlaştırılır (§4 F9); kişisel yol
ve kullanıcı adı temizlenmeden yayına çıkmamalı.
**Doğrulama (§9.1'in 1–5 maddeleri):** 28 dosya; `yayin/assets/js/varsayilan-veri.js`
içinde `sifre: ''`; `Select-String -Pattern "<ESKI_VARSAYILAN_PAROLA>|eyJ|service_role" yayin/` → 0 eşleşme;
`tools/`, `test/`, `supabase/`, `package.json`, `KURULUM-BULUT.md` pakette **yok**.
**Durma:** herhangi bir eşleşme → üretim tekrarlanır, yükleme yapılmaz.

### Adım 3 — `?v=` damgaları ve sürüm
`npm run surum:denetle` temiz olmalı; `package.json` sürümü ile yayınlanan sürüm bilgisi
aynı olmalı; sürüm notları güncellenmeli.
**Doğrulama:** `node tools/varlik-surum.js --denetle` çıkış kodu 0.

### Adım 4 — Cloudflare projesi (Direct Upload) + önizleme
Workers & Pages → Create → Pages → **Upload assets**; proje adı `isg-takip-merkezi`;
`yayin/` içeriği yüklenir. Üretim `pages.dev` adresi **henüz duyurulmaz**.
**Doğrulama:** önizleme adresinde giriş ekranı ve menüdeki tüm sayfalar (index.html'de 16
`data-sayfa` girişi; 3'ü role bağlı `hidden`), konsolda 404/CSP hatası yok;
`index.html` içindeki `?v=` değerleri yüklenen dosyalarla uyumlu.
**Durma:** Supabase bağlantısı doğrulanmadan (veya yanlış projeye bağlıysa) ilerlenmez.

### Adım 5 — `yayin-dogrula`'yı yeni adrese yönlendir
`package.json:6` `homepage` geçici olarak Cloudflare adresine alınır **veya** doğrulama
aracına `--adres` seçeneği eklenir. Aksi hâlde doğrulama eski siteyi kontrol eder (F5).
CI'daki `canli` işi ancak bu değişiklikten sonra anlamlı olur.
**Doğrulama:** `node tools/yayin-dogrula.js` → "canlı sürüm yerelle aynı" **ve** çıktıda
Cloudflare ana bilgisayar adı görünüyor.

### Adım 6 — Access: önce `pages.dev`, sonra önizlemeler
§6.3 adımları birebir uygulanır. Sıra önemli: `*` silinir → kaydet → *Enable access
policy* yeniden seçilir → iki politika doğrulanır.
**Doğrulama:** gizli pencerede `https://<proje>.pages.dev/` → Access oturum açma sayfasına
yönlenir (302); rastgele bir önizleme URL'si de yönlenir; Access oturumu açıldıktan sonra
uygulama normal çalışır.
**Durma:** `pages.dev` kimlik doğrulaması istemiyorsa Adım 7'ye **geçilmez**.

### Adım 7 — Veri/yetki katmanının ayrıca doğrulanması
Access'e güvenip RLS denetimi atlanmaz: Supabase'de `anon` rolüyle `select` denemesi
**reddedilmeli** (R4 migration'ları uygulanmışsa); uygulama içi rol testleri
(`test/yetkirol_test.js`, `test/rolparite_test.js`, `test/sema_rls_test.js`) yeşil olmalı.
**Durma:** `anon` ile okuma başarılıysa yayın genişletilmez (§6.4-1).

### Adım 8 — Duyuru ve eski adresin kapatılması
Kullanıcıya yeni adres bildirilir; `localStorage` alan adına bağlı olduğu için (README:1101)
eski adresteki veriler kendiliğinden taşınmaz — kullanıcıya dışa/içe aktarma yolu gösterilir.
En az 1–2 hafta paralel yayın önerilir.
**Doğrulama:** yeni adreste gerçek kullanıcı akışı (giriş, personel ekleme, rapor).

### Adım 9 — GitHub Pages'i kapat
Settings → Pages → **Unpublish** (README:1107–1108). Depo public kalacaksa kod yine
görünür; bu ayrı bir karardır (depoyu private yapmak ücretsiz planda Pages'i de kapatır).
**Doğrulama:** eski `github.io` adresi 404; Cloudflare adresi çalışıyor; `yayin-dogrula`
Cloudflare'i işaret ediyor.

### Adım 10 — Kalıcılaştırma
`_headers` eklenmesi, `robots.txt`, CI'da "test yeşilse yükle" kapısı, `post-commit`'in
`main`'de otomatik push yapmaması (veya hata ile durması), yedek/`bundle` alışkanlığı.
Bunlar R21 kapsamına bırakılabilir.

---

## §8 Geri dönüş (rollback) planı

### §8.1 Tetikleyiciler
| Tetikleyici | Eşik | Karar |
|---|---|---|
| `pages.dev` erişilemiyor / Access kilitleniyor | 15 dk içinde açılmıyor | Access politikası devre dışı bırakılır (Adım 6 geri) |
| Uygulama hatası (giriş, veri) | Tek kullanıcı bile giremiyor | Önceki Cloudflare dağıtımına rollback |
| Güvenlik bulgusu (pakette sır/şifre) | Herhangi biri | Dağıtım **silinir**, GitHub Pages'e dönülür |
| Supabase RLS açığı | `anon` ile okuma başarılı | Yayın durdurulur (§6.4-1) |

### §8.2 Adımlar (en hızlıdan en kapsamlıya)
1. **Cloudflare dağıtım rollback:** Workers & Pages → proje → Deployments → önceki
   dağıtım → *Rollback*. Süre: saniyeler; veri etkilenmez.
2. **Access'i gevşet:** Settings → Access policy'yi kapat (site herkese açık olur —
   yalnızca erişilebilirlik acilse ve kısa süreli).
3. **GitHub Pages zaten canlı:** Adım 9 yapılmadıysa
   `https://<GITHUB_KULLANICI>.github.io/isg-takip-merkezi/` kesintisiz olarak
   `main` = `99ed617` sürümünü sunmaya devam eder; kullanıcıya eski adres duyurulur.
   **Bu nedenle Adım 9, §9'un tamamı geçene kadar asla yapılmamalı.**
4. **Özel alan adı kullanıldıysa:** DNS kaydı Pages'e geri alınır (`CNAME` →
   `<kullanici>.github.io`); TTL düşük tutulur (300 s). Access uygulaması silinir
   (aksi hâlde alan adı yeniden eklenemez — §6.6).
5. **Kod geri alma:** Cloudflare'e özgü `homepage`/`_headers` değişiklikleri `git revert`
   ile alınır. `post-commit` bu değişikliği `main`'e otomatik göndereceği için işlem
   sırasında `ISG_OTOMATIK_PUSH=0` kullanılmalı, push elle ve testler yeşilken yapılmalı.
6. **Paket geri alma:** `yayin-eski-20261123/` **kullanılmaz** (F7). Gerçek geri dönüş
   noktası `origin/main` ağacıdır; paket gerekiyorsa oradan yeniden üretilir.

### §8.3 Veri
- `localStorage` alan adına bağlı → adres değişiminde kullanıcı verisi "kaybolmuş" görünür
  ama tarayıcıda durur; dışa/içe aktarma ile taşınır (README:1101).
- Supabase verisi adresten bağımsızdır: Cloudflare'e geçiş veya geri dönüş **DB'yi
  etkilemez**. Yine de geçiş öncesi Supabase yedeği (`pg_dump` / pano yedeği) alınmalı.
- Geri dönüş sırasında **şema değişikliği yapılmaz**; R4 migration'ları uygulandıysa geri
  alma planı ayrı bir belge (R4) gerektirir.

---

## §9 Kabul kriterleri

### §9.1 Zorunlu (hepsi geçmeden Adım 8–9 yapılmaz)

| # | Kriter | Ölçüm |
|---|---|---|
| 1 | Paket temiz | `yayin/` içinde `sifre: '<ESKI_VARSAYILAN_PAROLA>'`, `eyJ`, `service_role`, gerçek parola/token yok (§9.2) |
| 2 | Paket dar | `tools/`, `test/`, `supabase/`, `package.json`, `KURULUM-BULUT.md` ve (karar verilirse) `README.md` pakette yok |
| 3 | Paket güncel | 18 "FARKLI" dosyanın tümü kaynakla aynı SHA-256 (yalnızca beklenen `?v=` farkı kabul) |
| 4 | Paket boyutu | 28 dosya / ~1,2 MB aralığında; beklenmeyen dosya eklenmemiş |
| 5 | Kişisel bilgi | `README.md` pakette kalacaksa yerel yol (`C:\Users\...`), kişisel e-posta/kullanıcı adı temizlenmiş |
| 6 | `pages.dev` korumalı | Gizli pencerede 302 → Access; önizleme URL'si de 302 |
| 7 | Yayın yüzeyi | `/test/...`, `/supabase/...`, `/tools/...` → 404 |
| 8 | Uygulama çalışıyor | Giriş, menüdeki tüm sayfalar (16 giriş), personel ekleme, rapor, 404 sayfası; konsolda kırmızı hata yok |
| 9 | Doğrulama doğru hedefte | `yayin-dogrula` Cloudflare adresini kontrol ediyor ve yeşil |
| 10 | RLS/Auth | `anon` ile yetkisiz okuma reddediliyor; rol testleri yeşil (Adım 7) |
| 11 | Geri dönüş hazır | GitHub Pages hâlâ canlı (Adım 9'a kadar) ve `main` = `99ed617` |
| 12 | Yerel iş güvende | Dal uzakta; `git status` temiz; `git bundle` alınmış |

### §9.2 Kanıt komutları (salt okunur / doğrulama)
```powershell
# 1) pakette sır/şifre taraması
Select-String -Path (Get-ChildItem -LiteralPath yayin -Recurse -File).FullName `
  -Pattern "<ESKI_VARSAYILAN_PAROLA>|eyJ|service_role|sifre:\s*'[^']+'"
# 2) pakette istenmeyen dizinler
Test-Path yayin\tools; Test-Path yayin\test; Test-Path yayin\supabase; Test-Path yayin\package.json
# 3) kaynak <-> paket hash karşılaştırması (§4 F8 tablosu yeniden üretilir)
# 4) canlı hedef
node tools/yayin-dogrula.js
# 5) Access kontrolü (kimlik doğrulamasız)
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}`n" https://<proje>.pages.dev/
```

---

## §10 Risk tablosu

| ID | Risk | Önem | Olasılık | Kanıt | Önlem |
|---|---|---|---|---|---|
| F7 | `yayin/` içinde `sifre: '<ESKI_VARSAYILAN_PAROLA>'` → yüklenirse çalışan varsayılan admin şifresi | **P0** | Yüksek (paket hazır görünüyor) | **[D]** `yayin/assets/js/varsayilan-veri.js:32` | Paketi kilitle + yeniden üret (§9.1-1) |
| F10 | Kök yayını: `test/`, `tools/`, `supabase/`, belgeler herkese açık | **P0/P1** | Kesin (bugün aktif) | **[Ç]** KURULUM-BULUT.md, tools/yayin-hazirla.js, test/kontrol-ilk.txt → 200 | Direct Upload + dar paket; istenmeyen yollar 404 |
| F1 | `post-commit` push hatasını yutuyor; B3 işi uzakta yok | **P1** | Gerçekleşmiş | **[Ç]** HEAD 2 ileri, `origin/calisma/b3-guvenlik` yok | Dalı uzağa gönder + bundle; kancada `exit 1` |
| F2 | `main`'e commit = anında, geri alınamaz yayın | **P1** | Orta | **[D]** `.githooks/post-commit:27`, README:1048–1051 | `main`'de `ISG_OTOMATIK_PUSH=0`; Direct Upload |
| F3 | Yayın testlerden önce; kırmızı CI yayını durdurmuyor | **P1** | Kesin (tasarım) | **[D]** kontrol.yml:1–6, 24–34 | Yayını test kapısına bağla (Adım 10) |
| F8 | `yayin/` 18 dosyada B3 öncesi davranış (yetki modülleri dahil) | **P1** | Yüksek (yüklenirse) | **[Ö]** SHA-256 fark listesi | Yeniden üretim + hash doğrulaması (§9.1-3) |
| F5 | `yayin-dogrula` eski GitHub Pages'i doğruluyor | **P2** (geçiş sonrası P1) | Kesin | **[D]** yayin-dogrula.js:24, package.json:6 | `homepage`/`--adres` güncelle (Adım 5) |
| F6 | Sürüm/araç tutarsızlığı (yayındaki araç `fs.rmSync`'li) | **P2** | Orta | **[Ç]** canlı tools/yayin-hazirla.js 1.472 B | Araçları yayından kaldır; tek kaynak |
| F4 | Kancalar `--no-verify`/env ile atlanabilir; sunucu tarafı zorlama **[E]** | **P2** | Orta | **[D]** pre-push:9–12, post-commit:21–24 | Dal koruması + zorunlu CI |
| F9 | `README.md` pakette, kişisel yol/kullanıcı adı | **P2** | Kesin (tasarım) | **[D]** yayin-hazirla.js:36, README:1040 | Temizle veya paketten çıkar |
| C1 | Access'in `pages.dev`'i korumadığı sanılır | **P2** | Orta | **[H]** Cloudflare known issues | §6.3 adımları + 302 doğrulaması |
| C2 | Access'in RLS yerine geçtiği sanılır | **P1** | Orta | **[D]** `bulut.js` `to anon using(true)` | Adım 7 ayrı doğrulama |
| C3 | Git entegrasyonu seçilip Direct Upload'a dönülememesi | **P2** | Düşük | **[H]** "cannot switch to Direct Upload later" | Direct Upload seç |
| G1 | Yedek yokluğu (tek makine) | **P2** | Orta | **[Ç]** 2 commit + 12 değişiklik yalnızca yerelde | Adım 0 |

---

## §11 Doğrulanamayanlar ve açık sorular **[E]**

1. GitHub deposunda **dal koruması / zorunlu durum denetimi** var mı? (Pano gerekiyor.)
   F4'ün gerçek ağırlığı buna bağlı.
2. GitHub Pages ayarının panodaki güncel hâli (`main` / root) — README ve canlı davranış
   bunu destekliyor; pano doğrulaması yapılmadı.
3. Canlı sitenin arama motoru indeks durumu (R16'da `robots.txt` yok; bugünkü durum
   doğrulanmadı).
4. Cloudflare hesabında mevcut Pages projesi/zone var mı; Zero Trust daha önce etkinleşti mi?
   Yoksa hesap açılışı ve alan adı maliyeti plana eklenmeli.
5. Supabase'de R4 migration'ları uygulandı mı? Adım 7'nin sonucu buna bağlı.
6. Sürüm notları ile `2.29.0` uyumu (R16 kapsamı) bu oturumda yeniden okunmadı.
7. Önizleme dağıtımlarının dışarıdan erişilebilirliği **canlı Cloudflare projesi olmadan**
   test edilemez; doküman ifadesi (§6.2) esas alındı.

---

## §12 Kapanış

- **Denetim salt okunur kaldı:** hiçbir commit/push/dal işlemi, kanca değişikliği,
  `yayin-hazirla.js` çalıştırması, deploy, DNS veya platform işlemi yapılmadı. Tek yazma
  işlemi bu rapor dosyasıdır (`test/R20-GIT-YAYIN-CLOUDFLARE-GECIS-DENETIMI.md`).
- **En acil üç iş:** (1) B3 dalını uzağa yedekle (F1), (2) `yayin/`'i kilitle ve onarılmış
  araçla yeniden üret (F7/F8), (3) yayın yüzeyini `yayin/` ile sınırlayan Direct Upload
  modeline geç (F10).
- **Cloudflare geçişi tek başına güvenlik sağlamaz:** Access, `pages.dev`'i ancak §6.3
  adımları uygulanırsa korur ve Supabase RLS'inin yerine **geçmez**.

**Durum: TAMAMLANDI** (kanıt toplama + rapor). §7'deki uygulama adımları bu rapor kapsamı
dışındadır ve ayrı bir onay gerektirir.
