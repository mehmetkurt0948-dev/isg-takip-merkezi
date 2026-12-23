# R17 — İSG Takip Merkezi Birleşik Güvenlik, Yayın ve Cloudflare Pilot Hazırlık Raporu

Tarih: 23.11.2026 · Kapsam: `isg-takip-merkezi` deposunun kaynak/git uzlaştırması, PII ve yayın paketi güvenliği, Supabase RLS migration zinciri ve Cloudflare Pages (Direct Upload) + Access pilotu · Mod: **salt okunur** (tek istisna bu rapor dosyasıdır).

Kanıt etiketleri: **[D]** dosya içeriğinde doğrudan görülen · **[Ö]** komut/sayım/hash ile ölçülen · **[Ç]** kanıtlardan çıkarım · **[H]** doğrulanmamış hipotez · **[E]** eksik kanıt.

> **Bu raporun tamamlanmış olması, güvenlik risklerinin giderildiği anlamına gelmez.** Rapor yalnız durum tespiti ve planlama yapar; hiçbir düzeltme uygulanmamıştır.

---

## 1. Yönetici özeti

1. **Canlı site `origin/main`'in birebir aynısıdır — artık boyut değil, içerik kanıtıyla.** Canlı `README.md` (HTTP 200) indirildi: **156.169 B**, git blob hash'i **`81fccb02de11…`** = `origin/main:README.md` blob hash'i. Git blob SHA-1 içerik adresli olduğundan bu *içerik eşitliği* kanıtıdır; R16 yalnız boyut eşitliğine dayanıyordu. **[Ö]**
2. **R16'nın 12 iddiasından 10'u doğrulandı, 2'si kısmen doğrulandı; buna karşılık rapordaki en az 2 ifade maddi olarak yanlıştır.** En ağır hata: R16 §8.1 "`20261112` … `for all` politikasını **düşürüyor**" diyor. Dosya tersini söylüyor: `20261112:27` → `isg_veri_anon (anon, for all, using(true)) -> DOKUNULMAZ (kapsam dışı)`. Yani **tasarım gereği `anon` tam okuma/yazma politikası yerinde bırakılmıştır.** R16'nın buna bağlı "`bulut-kimlik.js` yorumu bayat" değerlendirmesi de yanlıştır: yorumun **dosya referansı** bayat, **güvenlik iddiası doğrudur**. **[D]**
3. **Supabase durumu kısmen ölçülmüş; R16 bunu atlamış.** Çalışma ağacındaki `test/pg-sonuc-20261118-1235.csv` (114 satır, 9.023 B, PG **17.11**, 18.11.2026 09:35 UTC) dört `isg_rol_*` fonksiyonunda `anon = false`, `authenticated = true` gösteriyor; **ama** iki `pg_default_acl` kaydı (postgres + supabase_admin) yeni fonksiyonlara `anon=X` yazmaya devam ediyor. CSV kendi içinde "bu çıktı tek başına yetki kapatıldı kanıtı değildir" diyor. `pg_policies` ve `schema_migrations` **hâlâ ölçülmedi → [E]**. **[Ö][D]**
4. **En ağır P0 veri katmanındadır ve paket temizliğiyle kapanmaz.** Depoda `isg_veri_anon` politikasını düşüren **uygulanabilir hiçbir betik yok**: `20261110` (arşiv) düşürüyor, `20261112` dokunmuyor, `20261113` yalnız fonksiyon EXECUTE kapatıyor. Zincirin tamamı uygulansa bile tablo açığı **açık kalır** (`MIGRASYON-DURUM.md` §2.1 kapsam dışı #3; H-9 P0-1). Cloudflare Access bu açığı **hiç** kapatmaz. **[D][Ç]**
5. **Yayın paketi (`yayin/`) yüklenemez: 28 dosyanın 18'i kaynaktan farklı** (ham SHA-256 ile yeniden ölçüldü; R16 sayısı doğru). Pakette **sayısal şifre** iki yerde: `varsayilan-veri.js:32` ve `depo.js:769` (`sifre` alanı). Kaynakta ikinci alan yok, ancak `depo.js:1634` **yorum satırında** başka bir düz metin kimlik bilgisi (e-posta + şifre) hâlâ duruyor ve bu **güncel kaynakta da paketlenecektir**. **[Ö][D]**
6. **Yayın hattı R16'nın anlattığından daha otomatik.** `core.hooksPath = .githooks`. `post-commit` **her commit'i otomatik `origin/<dal>`'a push eder** (`ISG_OTOMATIK_PUSH=0` ile kapatılabilir); `pre-push` `npm test` + varlık damgası denetimi çalıştırır (`ISG_TEST_ATLA=1` ile atlanabilir). Yani `main` üzerinde atılan her commit, testler yeşilse **otomatik GitHub Pages yayınına** dönüşür. R16 kancaları hiç incelememişti. **[D]**
7. **Kirli ağaç 4 ayrı sürüm üretiyor:** `origin/main` (canlı), `HEAD` (+2 commit), çalışma ağacı (12 değişik + 13 izlenmeyen), `yayin/` (18/28 bayat). **Hiçbiri "doğru sürüm" değildir.** `origin/main..HEAD` farkı R16'nın dediği gibi 5 değil, **9 site/belge dosyası** (+18 test/migration = 27 dosya). **[Ö]**
8. **Yöntem uyarısı:** `core.autocrlf = true`. Çalışma ağacı bayt boyutları CRLF nedeniyle şişmiştir (README 163.510 B). Kaynak kıyası yalnız **git blob SHA** veya **ham SHA-256** ile yapılmalıdır; bayt sayısıyla yapılamaz. R16'nın "üç ayrı sürüm" sonucu doğru, **gerekçesi yanlış**. **[Ö]**
9. **Cloudflare pilotu ayrı proje olarak kurulabilir; GitHub Pages açık kalır.** Pilot "başarılı" sayılmadan kesme yapılmamalı. Access'in `*.pages.dev` üzerinde çalışıp çalışmadığı bu oturumda da **doğrulanamadı [E]**; kesin yol özel alan adı + Access'tir.
10. **Karar: KOŞULLU GO (pilot için), GO değil (yayın için).** Sıra: kaynak uzlaştırma → PII → allowlist/güvenlik kapısı → RLS ölçümü → RLS düzeltme kararı → paket üretimi → pilot → Access → uçtan uca test → kullanıcı kabulü → kesme. **[Ç]**

---

## 2. R16 nihai denetimi (§5 ALT GÖREV 1)

Denetlenen dosya: `test/R16-CLOUDFLARE-PAGES-ACCESS-FIZIBILITE-RAPORU.md` (389 satır / 27.242 B). **Değiştirilmedi.**

### 2.1 On iki iddianın bağımsız doğrulaması

| # | R16 iddiası (satır) | Bağımsız ölçüm | Sonuç |
|---|---|---|---|
| 1 | `origin/main:README.md` = 156.169 B (L66-68) | `git cat-file -s` = **156169** | **DOĞRU** |
| 2 | Canlı HTTP README = 156.169 B (L66-67) | HTTP 200, `Length` = **156169**, blob = `81fccb02de11…` | **DOĞRU + içerik kanıtı** |
| 3 | `HEAD` README = 159.969 B (L68) | `git cat-file -s HEAD:README.md` = **159969** | **DOĞRU** |
| 4 | Çalışma ağacı README = 163.510 B (L68) | Dosya boyutu = **163510** (CRLF dahil) | **DOĞRU sayı, geçersiz kıyas** |
| 5 | `yayin/README.md` = 100.708 B (L123) | = **100708** | **DOĞRU** |
| 6 | `yayin/…/varsayilan-veri.js` `sifre:<sayısal>` (L20-21) | Satır **32**: `sifre: '<sayısal>'` | **DOĞRU** |
| 7 | Kaynak `varsayilan-veri.js` `sifre:''` (L21) | Satır **59**: `sifre: ''` | **DOĞRU** |
| 8 | `yayin-hazirla.js` README allowlist'te (L30,36) | Satır **36** `'README.md'` | **DOĞRU** |
| 9 | En büyük dosya `kontrol-listeleri.js` 327.431 B (L187) | **327431** B; wt/HEAD/main/`yayin` dördünde de aynı blob `71b00e2aed` | **DOĞRU** |
| 10 | Dış kaynak yalnız `w3.org` + yorumdaki `xxxx.supabase.co` (L199) | `index.html`'de tam **2** URL: `w3.org/2000/svg`, `https://xxxx.supabase.co` | **DOĞRU** |
| 11 | Tablo bütünlüğü / kolon tutarlılığı (L92-141 vb.) | Kolon sayıları görsel olarak tutarlı; ancak L139'daki "21–28" satırı 8 dosyayı tek hücrede birleştiriyor → satır bazlı makine doğrulaması yapılamaz | **KISMEN** |
| 12 | RLS belge/ölçüm çelişkisi (L39-43, L244-247) | Çelişki gerçek; **ancak** 18.11 CSV'si mevcutken kullanılmamış ve `20261112` yorumu yanlış | **KISMEN / maddi hata** |

### 2.2 R16'daki yanlış, eksik veya çelişkili ifadeler

| Satır | Sorun | Doğrusu / kanıt |
|---|---|---|
| **23-27** | "yayındaki **7 kritik dosyanın tamamı** `origin/main` ile bit-bit aynı" — dosya listesi verilmemiş | Bu oturumda yalnız `README.md` için **içerik** kanıtı üretildi (blob `81fccb02de11…`). Diğer 6 dosya için R16 ölçümü **yeniden üretilemedi [E]**. |
| **26-27, 77-78** | "şu dosyalarda farklı: `index.html`, `README.md`, `package.json`, `bulut-kimlik.js`, `giris.js`" (**5 dosya**) | `git diff --name-status origin/main HEAD` = **9 site/belge dosyası**: bunlara ek `KURULUM-BULUT.md`, `assets/js/bulut.js`, `assets/js/depo.js`, `assets/js/yetki.js`. **Eksik sayım.** |
| **66-68** | "Boyut tutarlılığı kanıtı" — 163.510 B ile 159.969 B'yi *içerik* farkı gibi sunuyor | `core.autocrlf=true`. Kanonik blob'lar: wt `622722976f` ≠ HEAD `f483ae419e` ≠ main `81fccb02de`. Sonuç (3 sürüm) doğru, **yöntem yanlış**; SHA-256/blob hash verilmemiş. |
| **96** | `/package.json` 200, **1.745 B** | `origin/main:package.json` = **1745** ✔; ancak çalışma ağacı 2.229 B, `HEAD` 2.158 B — raporda bu üçlü ayrım yok. |
| **123** | `yayin/README.md` PII içeriyor | Doğru **ama eksik**: `yayin/README.md`'de **2** `@gmail.com` + 1 `C:\Users\`; canlı sürümde 1 + 1. Bayat paket PII açısından **daha kötü**. |
| **199** | "`18 <script src>`, satır içi `<script>` yok, 3 satır içi `style=`" | Doğrulandı: **18 / 0 / 3** **[Ö]** ✔ |
| **242-243** | "`20261112` on adımlı politika setiyle `for all` politikasını **düşürüyor**" | **YANLIŞ.** `20261112:27` → `isg_veri_anon … DOKUNULMAZ (kapsam dışı)`; `20261112:193-194` → "mevcut anon politikası ve izinleri olduğu gibi kalır". Yalnız **üye** `for all` politikaları (`isg_veri_uye*`) düşürülür. |
| **239-240** | "`bulut-kimlik.js` yorumu **bayat**" | **Yarı yanlış.** Yorumun atıf yaptığı *dosya* (20261110) arşiv → bayat; yorumun *iddiası* (anon tam okuma/yazma, `for all`) **doğru ve tasarım gereği sürüyor**. "Bayat" nitelemesi okuyucuyu yanlış yönlendirir. |
| **39-43, 244-247, 302, 386** | "RLS bu oturumda ölçülmedi [E]" | **Eksik.** 18.11.2026 tarihli `test/pg-sonuc-20261118-1235.csv` çalışma ağacındaydı: dört fonksiyonda `anon=false` **[Ö]**, `pg_default_acl`'de `anon=X` **[Ö]**. R16 kullanmadı. `pg_policies`/`schema_migrations` yokluğu ise doğru **[E]**. |
| **33, 105, 168-170, 289** | "`_headers`/`_redirects`/`_routes.json`/`_worker.js`/`wrangler.toml` yok; `tools/` 16 dosya; güvenlik kapısı yok" | Doğrulandı: 5 dosya da yok, `tools/` **16** dosya, `yayin-guvenlik-kapisi.js` yok **[Ö]** ✔ |
| **Tümü** | **Git kancaları hiç incelenmemiş** | `core.hooksPath=.githooks`; `post-commit` → otomatik push; `pre-push` → `npm test`. Yayın hattı analizinde **büyük boşluk**. |
| **385** | "Kanıt durumu: canlı HTTP matrisi (10 yol + 7 dosya indirmesi)…" | Bu matris bu oturumda **yeniden üretilmedi**; yalnız `README.md` doğrulandı. Diğer satırlar **[E]**. |

### 2.3 R16'nın doğru ve değerli kalan bulguları

- 28 dosya / 1.260.493 B / **18 farklı / 10 aynı / 0 eksik** → ham SHA-256 ile **birebir doğrulandı**. **[Ö]**
- `varsayilan-veri.js` üç kaynakta da aynı blob (`a81e2cea49`) → canlıda `sifre: ''` **kesin**. **[Ö]**
- `index.html`: dış bağımlılık yok, satır içi script yok; `manifest.webmanifest` `start_url: "./index.html"`, `scope: "./"`; `404.html` `noindex` + göreli varlıklar. **[Ö]**
- "Gerçek sınır RLS'tir, Access değildir" tezi **doğrudur** ve bu raporun da temelidir.

---

## 3. Git ve kaynak uzlaştırma (§6 ALT GÖREV 2)

### 3.1 Ölçülen git durumu

| Öğe | Değer | Etiket |
|---|---|---|
| Aktif dal | `calisma/b3-guvenlik` | [Ö] |
| HEAD | `5ec6fd0` · 2026-11-10 09:13 +0300 · "guvenlik: B3 P2 P3 ve PostgreSQL test hazirligi" | [Ö] |
| `origin/main` | `99ed617` · 2026-11-09 02:32 +0300 · "belge: 2.28.0 surum notlari ve R4 Supabase Auth/RLS gecis plani" | [Ö] |
| Geride / ileride | `git rev-list --left-right --count origin/main...HEAD` = **0 / 2** | [Ö] |
| `origin/main..HEAD` farkı | **27 dosya** (9 site/belge + 18 test/migration) | [Ö] |
| Çalışma ağacı | **12 değişik + 13 izlenmeyen + 0 staged** (toplam 25) | [Ö] |
| İzlenen dosya sayısı | **104** | [Ö] |
| `core.autocrlf` | **true** (blob'lar LF, çalışma ağacı CRLF) | [Ö] |
| `.gitattributes` | yalnız `.githooks/*`, `.gitattributes` için `text eol=lf` | [D] |
| `core.hooksPath` | **`.githooks`** (`.git/hooks` değil) | [Ö] |
| `post-commit` | **otomatik `git push origin HEAD:refs/heads/<dal>`**; `ISG_OTOMATIK_PUSH=0` ile kapanır | [D] |
| `pre-commit` | `tools/varlik-surum.js` + `?v=` damga güncelleme + `node --check` + çakışma işareti denetimi | [D] |
| `pre-push` | `node tools/varlik-surum.js --denetle` + **`npm test`**; `ISG_TEST_ATLA=1` ile atlanır | [D] |

> **Yayın hattının gerçek akışı [D][Ç]:** `main` üzerinde `git commit` → `post-commit` otomatik push → `pre-push` testleri → `origin/main` güncellenir → GitHub Pages **depo kökünü** servis ettiği için site otomatik yayınlanır → `.github/workflows/kontrol.yml` (`on: push: branches: [main]`) test + `yayin-dogrula.js --bekle 300` çalıştırır. **Deploy adımı yoktur** çünkü deploy GitHub Pages'in kendi mekanizmasıdır.
> Bu, `calisma/b3-guvenlik` dalının neden canlıya yansımadığını açıklar: kanca `origin/calisma/b3-guvenlik`'e push eder, `main`'e değil. **[Ç]**

### 3.2 Dört kaynağın karşılaştırması

Kıyas yöntemi: `origin/main` ↔ `HEAD` = git blob SHA (geçerli); çalışma ağacı ↔ `yayin/` = ham SHA-256 (geçerli); çalışma ağacı ↔ git nesneleri = `git hash-object` (normalize, geçerli). **Bayt sayısı karşılaştırması kullanılmadı** (`core.autocrlf`).

| Kaynak | Durum | Dosya | README | `varsayilan-veri.js` `sifre` | `kontrol-listeleri.js` | Yayın riski |
|---|---|---|---|---|---|---|
| **`origin/main`** | `99ed617` (09.11) — **canlı** | 104 izlenen | **156.169 B** · blob `81fccb02de` | `sifre: ''` · blob `a81e2cea49` | 327.431 B · blob `71b00e2aed` | README **PII yayında**; kod güncel değil (5 ay önceki güvenlik düzeltmeleri yok) |
| **`HEAD`** | `5ec6fd0` (10.11) — `origin/main`+2 | 104 izlenen | **159.969 B** · blob `f483ae419e` | `sifre: ''` · `a81e2cea49` | 327.431 B · `71b00e2aed` | README **hâlâ PII**; düzeltmeler commit'li ama **yayınlanmamış** |
| **Çalışma ağacı** | `HEAD` + 12 değişik + 13 izlenmeyen | 104 + 13 | **163.510 B** ham · blob `622722976f` | `sifre: ''` · `a81e2cea49` | 327.431 B (değişmemiş) | **Kirli**; commit edilmemiş test/araç değişiklikleri; README daha da büyümüş |
| **`yayin/`** | Üretim anı bilinmiyor · **Git dışı** (`.gitignore:9`) | **28** dosya / 1.260.493 B | **100.708 B** · SHA-256 `59387FB4…` | **`sifre: '<sayısal>'` (satır 32)** | 327.431 B · SHA-256 `9CDC2573…` | **En riskli**: bayat kod + iki sayısal şifre + daha fazla PII |

**Alan bazlı fark özeti [Ö]:**

- `assets/js/varsayilan-veri.js`: wt = HEAD = main (tek sürüm). `yayin/` sürümü **eski** (11.506 B vs 13.267 B).
- `giris.js`, `bulut-kimlik.js`, `depo.js`, `yetki.js`: wt = HEAD ≠ main (2 commit'lik düzeltmeler burada).
- `bulut.js`, `index.html`, `README.md`: **üç ayrı sürüm** (wt ≠ HEAD ≠ main).
- `uygulama.js`, `kontrol-listeleri.js`, `sayfalar.js`, `excel.js`, `bicim.js`, `style.css`, `404.html`, `manifest.webmanifest`, `.nojekyll`: **üçü de aynı**.
- `yayin/` ↔ çalışma ağacı: **10 aynı / 18 farklı**. Farklı olanlardan `404.html` (1.335 B) ve `plan-toplu.js` (27.802 B) **boyutu aynı, içeriği farklı** → *boyut eşitliği içerik eşitliği kanıtlamaz* ilkesinin somut örneği. **[Ö]**

### 3.3 Değerlendirme

- **Hiçbir kaynak "doğru sürüm" olarak kabul edilemez.** `origin/main` güvenlik düzeltmelerinden yoksun; `HEAD` README PII'sini taşıyor; çalışma ağacı commit edilmemiş iş içeriyor; `yayin/` hem bayat hem şifreli.
- **Önerilen birleştirme sırası (uygulanmadı, yalnız öneri):**
  1. `yayin/` **depo dışına** arşivle (silme yok) — geri dönüş noktası.
  2. Çalışma ağacındaki 12 değişik dosyayı konu bazlı commit'le (README PII ayrı commit).
  3. `origin/main` → `calisma/b3-guvenlik` yönünde **rebase değil merge** (geçmiş korunur); çakışma beklentisi: `index.html`, `package.json`, `README.md` (3 dosya, hepsi wt≠HEAD≠main).
  4. `calisma/b3-guvenlik` → `main` fast-forward merge; **`post-commit` kancası nedeniyle push otomatik olur** → GitHub Pages anında güncellenir. Bu yüzden merge'den **önce** README PII temizliği ve paket hazırlığı tamamlanmalı.
- **Çakışma riski [Ç]:** `supabase/MIGRASYON-DURUM.md` yalnız bu dalda (A); `20261109/11/12` yalnız bu dalda (A) → çakışma yok. `README.md` her iki tarafta değişmiş → **elle** birleştirme gerekir.

---

## 4. Yayın paketi dosya envanteri (§7 ALT GÖREV 3)

Toplam **28 dosya / 1.260.493 B ≈ 1.231 KB**. `assets/` altında **23** dosya; kökten gelen **5** dosya. `index.html`'deki **18 `<script src>`** sayısı, `assets/js/` altındaki **18** dosyayla birebir eşleşiyor ve hepsi referanslı **[Ö]**.

> **"27 dosyalık eski liste" bulunamadı [E].** `test/*.md` dahil tüm depo `*.md`/`*.txt` dosyalarında "27 dosya" ifadesi **yoktur** (§11'deki "§3 Aşamalar (27)" bir başlık numarasıdır, liste değil). En yakın tarihsel envanterler `H-9-K6-A1` (28 dosya @ `d0e919b`) ve R16 §4'tür. Bu nedenle karşılaştırma **28 dosyalık güncel envanter** üzerinden yapılmıştır; 27'lik liste iddiası doğrulanamaz.

### 4.1 Sınıflandırma

| # | Dosya | Boyut (kaynak) | Sınıf | Gerekçe |
|---|---|---|---|---|
| 1 | `index.html` | 63.157 | **Zorunlu** | Uygulama kabuğu |
| 2 | `404.html` | 1.335 | **Zorunlu** | CF Pages özel 404 (`noindex`, göreli varlıklar) |
| 3 | `manifest.webmanifest` | 937 | **Zorunlu** | PWA; `start_url "./index.html"`, `scope "./"` |
| 4 | `assets/css/style.css` | 65.763 | **Zorunlu** | Tek stil dosyası |
| 5-8 | `assets/img/ikon-192.png`, `ikon-512.png`, `favicon.svg`, `apple-touch-icon.png` | 11.849 / 43.081 / 571 / 9.563 | **Zorunlu** | Manifest + `404.html` + `apple-touch-icon` referansları |
| 9-26 | `assets/js/` 18 dosya: `bicim`, `bulut-kimlik`, `bulut`, `depo`, `excel`, `giris`, `kontrol-listeleri`, `personel-toplu`, `plan-toplu`, `saglik-calisma-kitabi`, `saglik-takip`, `saglik-toplu`, `sayfalar-kayit`, `sayfalar-rapor`, `sayfalar`, `uygulama`, `varsayilan-veri`, `yetki` | 327.431 (en büyük) | **Zorunlu** | 18/18 `index.html`'de referanslı **[Ö]** |
| 27 | `.nojekyll` | 91 | **Yayın dışı** | GitHub Pages'e özgü; Cloudflare'de işlevsiz (zararsız) |
| 28 | `README.md` | 163.510 | **Yayın dışı** | **PII + kurulum/şifre anlatımı**; kullanıcı kararı #4 ile yayın kapsamı dışı |

**Belirsiz sınıfında dosya yok.** `yayin/` içinde `*.md` (README hariç), `package*.json`, `.git*`, `test/`, `supabase/`, `tools/` **yoktur** — allowlist zaten bunları kopyalamıyor **[Ö]**. Ancak `.gitignore` dışında **kural tabanlı** bir engel de yok: allowlist'e yarın `README.md` gibi bir dosya eklenirse kapı bunu yakalamaz (bkz. §6).

### 4.2 Paket ↔ kaynak uyumu

| Ölçüt | Sonuç |
|---|---|
| Dosya sayısı | 28 ↔ 28 ✔ |
| İçerik paritesi | **10 aynı / 18 farklı** ✘ |
| Eksik dosya | 0 ✔ |
| Beklenmeyen dosya | 0 ✔ (paket yalnız allowlist içeriği) |
| Gizli dosya | yalnız `.nojekyll` ✔ |
| Toplam boyut | 1.260.493 B (kaynaktan üretilecek paket ≈ 1.623.035 B — H-9-K6-A0) **[D]** |

**Sonuç:** paket **yapısal olarak temiz**, **içerik olarak bayat**. Yüklenebilir tek hâli, kaynaktan **yeniden üretilmiş** ve README'siz sürümüdür.

---

## 5. PII ve hassas veri riskleri (§7 ALT GÖREV 3)

> Aşağıda hiçbir parola, token veya kişisel veri **değeri** yazılmamıştır; yalnız konum ve tür belirtilmiştir.

| # | Bulgu | Konum | Yayın durumu | Önem |
|---|---|---|---|---|
| P1 | Sahip e-posta adresi (`@gmail.com`) | `README.md` | **Canlıda 200** (`/README.md`), `yayin/`'de 2 kez | **P0** |
| P2 | Yerel Windows yolu (`C:\Users\…`) | `README.md` | **Canlıda**, `yayin/`'de | P0 |
| P3 | GitHub kullanıcı adı + depo adı | `README.md`, `package.json>homepage` | Canlıda | P1 |
| P4 | **Sayısal şifre (varsayılan yönetici)** | `yayin/assets/js/varsayilan-veri.js:32` | Yalnız bayat pakette | **P0** |
| P5 | **İkinci sayısal şifre (alan)** | `yayin/assets/js/depo.js:769` | Yalnız bayat pakette | **P0** |
| P6 | **Yorumda düz metin kimlik bilgisi (e-posta + şifre)** | `assets/js/depo.js:1632-1637` | **Güncel kaynakta ve canlıda** (yorum yayına gider) | **P1** |
| P7 | Varsayılan yönetici kimliği (`u1`, ad-soyad, e-posta, `sifre: ''`) | `assets/js/varsayilan-veri.js:59` | **Canlıda** (üç kaynakta aynı blob) | P2 |
| P8 | Supabase `anon` JWT | `assets/js/bulut-kimlik.js:37` | **Canlıda** — tasarım gereği herkese açık | P2 (bilgi) |
| P9 | Oda kodu (ortak sır, düz metin) | `assets/js/bulut-kimlik.js:40` | **Canlıda** | P1 |
| P10 | Supabase proje ref + URL | `bulut-kimlik.js:34` | Canlıda | P3 |

**Doğrulama notları [Ö]:**

- `service_role` **anahtarı yoktur**; `bulut-kimlik.js` içindeki `service_role` eşleşmesi yalnız "ASLA yazmayın" **uyarı metnidir** (yanlış pozitif).
- `index.html:1165`'teki `eyJ…` eşleşmesi bir **placeholder** (`placeholder="eyJhbGciOi..."`), gerçek token değil (yanlış pozitif).
- Canlı `README.md`'de `eyJ` ve `service_role` **0**; JWT sızıntısı yok. **[Ö]**
- `yayin/README.md` canlı sürümden **daha fazla** PII içeriyor (2 e-posta) → bayat paket PII açısından da daha riskli. **[Ö]**

### 5.1 Yönetici hesabı — üç ayrı işlem

Kullanıcı kararı #4/#5 uyarınca bu raporda **uygulama kararı verilmez**; yalnız risk ayrıştırılır:

| İşlem | Kilitlenme riski | Not |
|---|---|---|
| **Kimlik değişikliği** (`u1` → başka id) | **Yüksek** | Yerel depoda `kullanicilar` dizisi id ile eşleşir; id değişirse eski kayıtlar "sahipsiz" kalır ve oturum düşer. Bulut tarafında `isg_uyelik.kullanici_id` `auth.uid()`'e bağlıdır; yerel id ile **ilişkisi yoktur**. |
| **Parola değişikliği** | Orta | `sifre: ''` → "ilk kurulum bekliyor" demektir (`depo.js:1588-1591`); parola belirlenince bayrak düşer. Toplu parola değişikliği tüm cihazlarda yeniden giriş gerektirir. |
| **Kullanıcı eşleştirme** (yerel kullanıcı ↔ `auth.users`) | **Yüksek** | Eşleştirme bugün **hiç yapılmıyor**; `auth.uid()` boşsa `isg_uye()` daima `false` döner (H-9 S-4). Eşleştirme olmadan RLS modeli **ölü koddur**. |

**Öneri (karar değil):** üç işlem ayrı ayrı, geri alınabilir adımlarla ve **önce kimlik sabit tutularak** yapılmalıdır.

---

## 6. Yayın hazırlama aracı değerlendirmesi

İncelenen: `tools/yayin-hazirla.js` (70 satır, 2.648 B — **çalışma ağacında değişik**), `tools/yayin-dogrula.js`, `tools/varlik-surum.js`, `package.json` script'leri.

| # | Özellik | Mevcut durum | Değerlendirme |
|---|---|---|---|
| 1 | Allowlist | Satır 31-37: `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, **`README.md`**; satır 38: `['assets']` (özyinelemeli) | **README satır 36'da** — kullanıcı kararı #4 ile çelişiyor |
| 2 | Hedef klasör | Sabit `yayin/`; `--hedef` **yok** | CI artefakt üretimi imkânsız |
| 3 | Mevcut klasör koruması | Satır 22-29: varsa `exit 1`, hiçbir dosyaya dokunmaz | **Güvenli ama tekrarlanabilirliği engelliyor** |
| 4 | Silme/ezme | Yok (`--force` bilinçli olarak yok) | İyi; ancak otomatik yeniden üretim için elle taşıma şart |
| 5 | Üretim sonrası doğrulama | Yok — betik yalnız "N dosya, X KB" yazar | **En büyük boşluk**: kendi çıktısını doğrulamıyor |
| 6 | Hash/manifest | Yok | Paket ↔ kaynak paritesi ölçülemez |
| 7 | Hassas veri taraması | Yok | Sayısal `sifre` gibi değerler sessizce paketlenir |
| 8 | Yasak dosya/tür engeli | Yok (yalnız "olumlu" allowlist) | Allowlist'e eklenen her dosya **otomatik** yayına girer |
| 9 | `--dry-run` | Yok | Önizleme yapılamıyor |
| 10 | Doğrulama betiği (`yayin-dogrula.js`) | `homepage` tabanlı; `?v=` damgası + SHA-1 (8 karakter) karşılaştırması | Access arkasında **401 alır**; servis token'ı / `--atla` yok **[E]** |

**Kapı için asgari gereksinimler (oluşturulmadı, yalnız şartname):**

1. Allowlist **açık ve README'siz**; `*.md`, `.git*`, `package*.json`, `test/`, `supabase/`, `tools/` için **negatif** kontrol.
2. Hassas desen taraması: sayısal `sifre` alanı, `service_role` **değeri**, JWT `"role":"service_role"`, `@gmail.com`, `C:\Users\`.
3. Her dosya için SHA-256 manifest + üretim sonrası **kaynak ↔ paket** karşılaştırması (**0 fark** zorunlu).
4. `?v=` damga denetimi (`varlik-surum.js --denetle`) ve `_headers` varlığı.
5. `_headers` içinde CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
6. **Negatif testler:** README eklenmiş paket, gizli dosya, sayısal şifre, eksik dosya → hepsi **fail** etmeli.

---

## 7. RLS migration zinciri (§8 ALT GÖREV 4)

### 7.1 Dosya envanteri ve durum

| Dosya | Boyut | Satır | Belgedeki statü | Uygulanır mı? |
|---|---|---|---|---|
| `20261108_r4_auth_rls.sql` | 3.563 | 80 | v1 taslak; başlıkta "UYGULANMADI" **[D:3]** | Yalnız `20261111` ile birlikte, tek seferlik geçmiş |
| `20261109_r4_v2_rol_parite.sql` | 13.397 | 252 | P3-a rol sözlüğü + 4 `isg_rol_*` fonksiyonu | **1. sırada** |
| `20261110_b3_anon_kapatma.sql` | 5.872 | 137 | **ARŞİV** — Model-1 (`isg_oda_sahip`, `isg_oda_uyelik`) kurar | **HAYIR** (`MIGRASYON-DURUM.md` §1, §4) |
| `20261111_b3_p2_sema_onarim.sql` | 16.687 | 339 | P2 şema onarımı + `isg_oda`/`isg_uyelik` + izinler + RLS | **2. sırada** |
| `20261112_b3_p3_rls_tek_model.sql` | 13.538 | 246 | P3-b tek model + komut başına politikalar | **3. sırada** |
| `20261113_b3_p3a_anon_yetki_kapatma.sql` | 8.889 | 161 | **YENİ (izlenmiyor)**; başlıkta "UYGULANMADI (HAZIRLIK)" **[D:3]** | **4. sırada** |

**Gerçek zincir `20261109 → 20261111 → 20261112 → 20261113`** — doğrulandı **[D]** (`MIGRASYON-DURUM.md:27-32`, `H-9 §3.2`). `20261110` **arşivdir**; dosya adı/konumu bilinçli olarak korunmuştur (`MIGRASYON-DURUM.md:118-122`).

### 7.2 Zincirin hedeflediği davranış

| Adım | Ne yapar | Neye **dokunmaz** |
|---|---|---|
| `20261109` | 4 `isg_rol_*` fonksiyonu; `PUBLIC`'ten `revoke` | Tablolar, RLS |
| `20261111` | `isg_oda`, `isg_uyelik` şeması; sütun/kısıt onarımı; `isg_uyelik` RLS | `isg_veri` politikaları |
| `20261112` | `isg_uye()`/`isg_uye_yazar()` (SECURITY DEFINER), üye `for all` politikalarının **düşürülmesi**, SELECT/INSERT/UPDATE komut başına politikalar, DELETE **red** | **`isg_veri_anon` politikası — "DOKUNULMAZ (kapsam dışı)" [D:27]** |
| `20261113` | 4 fonksiyonda `anon` **doğrudan** EXECUTE iptali + `authenticated`/`service_role` yeniden grant | Tablo, RLS, `ALTER DEFAULT PRIVILEGES` |

> **Kritik ayrım [D]:** Zincirin tamamı uygulansa bile `isg_veri_anon` (`for all to anon using(true) with check(true)`) **ayakta kalır**; `20261112:193-194` bunu açıkça yazar. Depoda bu politikayı düşüren **uygulanabilir hiçbir betik yoktur** (yalnız arşiv `20261110`). R16'nın kaçırdığı en ağır bulgu budur.

### 7.3 Ölçülmüş durum (18.11.2026 CSV)

| Ölçüm | Sonuç | Kanıt |
|---|---|---|
| Ortam | PostgreSQL **17.11**, `current_user=postgres`, `current_database=postgres` | CSV:2-8 **[Ö]** |
| Roller | `anon`, `authenticated`, `service_role` var | CSV:9-14 **[Ö]** |
| 4 fonksiyonda **etkin** `anon` EXECUTE | **false** (4/4) | CSV:83-94 **[Ö]** |
| `authenticated` / `service_role` EXECUTE | **true** | CSV:84-94 **[Ö]** |
| `proacl` (ham) | `postgres`, `authenticated`, `service_role` — **`=X` (PUBLIC) yok** | CSV:19,29,39,49 **[Ö]** |
| `pg_default_acl` | **2 kayıt** (postgres + supabase_admin), **ikisinde de `anon=X`** | CSV:95-107 **[Ö]** |
| `anon` üyelik grafiği | 0 satır (+ "boş grafik yetkisiz demek değildir" uyarısı) | CSV:108-109 **[Ö]** |
| `pg_policies` | **YOK** | **[E]** |
| `schema_migrations` | **YOK** | **[E]** |
| Tablo düzeyi RLS/ACL (`isg_veri`, `isg_uyelik`, `isg_oda`) | **YOK** | **[E]** |
| `isg_uye` / `isg_uye_yazar` ACL | **YOK** | **[E]** |

> CSV'nin kendi kuralı **[D:110-114]**: "Bu çıktı tek başına yetki kapatıldı kanıtı değildir. Migration uygulama kanıtı ayrıdır." → `anon=false` **etkin yetkiyi** kanıtlar; **hangi migration'ın** uygulandığını kanıtlamaz.

### 7.4 Belge ↔ ölçüm çelişkisi

| Kanıt | İfade |
|---|---|
| `20261113:3` **[D]** | "DURUM: UYGULANMADI (HAZIRLIK) … ÇALIŞTIRILMAMIŞTIR" |
| `20261112:3` **[D]** | "UYGULANMADI … ÇALIŞTIRILMAMIŞTIR" |
| `test/sema_rls_test.js` **[D]** | `20261113`'ün **"UYGULANMADI (HAZIRLIK)"** taşımasını **şart koşar** (test bu yüzden yeşil) |
| CSV `07_ETKIN_EXECUTE` **[Ö]** | 4/4 `anon=false` → **`20261113`'ün etkisi gerçekleşmiş** |
| `MIGRASYON-DURUM.md:67-74` **[D]** | "Doğrulandı: V-2/V-3 dört fonksiyonda `anon = true` …" → **düzeltme ÖNCESİ** ölçüm |

**Sonuç [Ç]:** CSV'deki `anon=false`, `20261113`'ün (veya eşdeğer bir `revoke`'un) **uygulandığını** gösterir; dosya başlıkları ve statik test aksini söyler. Bu bir **denetim izi çelişkisidir (P1)**, güvenlik açığı değildir — ancak hangi betiğin canlıda olduğu `schema_migrations` okunmadan **[E]** kalır.

> **Kanıt bütünlüğü uyarısı [D]:** `MIGRASYON-DURUM.md` §2.1 ("Doğrulandı") **commit edilmemiştir** (`git diff`: +53 satır). Yani bu iddia yalnız çalışma ağacında yaşar; `HEAD`'de yoktur.

### 7.5 `pg_default_acl` bulgusu

`20261109` yalnız `from public` ile iptal ediyor; Supabase'de `postgres` **ve** `supabase_admin` adına tanımlı varsayılan yetkiler her yeni fonksiyona **doğrudan `anon=X`** yazıyor (CSV:101,107). Sonuç:

- `20261113` **mevcut** 4 fonksiyonu kapatır,
- **yeni** oluşturulacak her fonksiyon `anon` EXECUTE ile doğar (`ALTER DEFAULT PRIVILEGES` değiştirilmedi — `20261113:36-39`),
- **kalıcı çözüm** ayrı aşamadır: `alter default privileges for role postgres in schema public revoke execute on functions from anon;` (+ `supabase_admin` için ayrı değerlendirme).

---

## 8. RLS salt okunur SQL taslakları

> **Aşağıdaki altı sorgu yalnız `SELECT`'tir; hiçbiri çalıştırılmadı, hiçbir veritabanına bağlanılmadı.** Hepsi tek oturumda, sırayla çalıştırılmalı ve çıktı `test/pg-sonuc-<tarih>.csv` olarak kaydedilmelidir.

### S-1 — Uygulanmış migration defteri

```sql
select version, name, inserted_at
from supabase_migrations.schema_migrations
order by version;
```

- **Ne kanıtlar:** hangi migration'ın **gerçekten** uygulandığını (P1 çelişkisinin tek kesin kanıtı).
- **Beklenen:** `20261109`, `20261111`, `20261112`, `20261113` (ve varsa `20261108`/`20261110`).
- **Riskli sonuç:** `20261112`/`20261113` **yok** → anon fonksiyon kapanışı başka bir yolla olmuş; zincir **yarım**; RLS modeli devrede değil.

### S-2 — Canlı politika envanteri (P0-1'i doğrudan yanıtlar)

```sql
select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

- **Ne kanıtlar:** `isg_veri_anon` politikasının var olup olmadığını.
- **Beklenen (güvenli):** `isg_veri` üzerinde yalnız `isg_veri_uye_oku/ekle/guncelle` (roles = `{authenticated}`).
- **Riskli sonuç:** `tablename='isg_veri'` ve `roles` içinde `anon` → **P0-1 doğrulanmış**; `cmd='ALL'` ise yazma/silme de açık.

### S-3 — Tablo düzeyi RLS bayrağı ve `authenticated` yetkileri

```sql
select c.relname as tablo,
       c.relrowsecurity as rls_acik,
       c.relforcerowsecurity as rls_zorunlu,
       coalesce(string_agg(distinct g.privilege_type, ', '), '-') as authenticated_yetki
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join information_schema.role_table_grants g
       on g.table_schema = 'public' and g.table_name = c.relname
      and g.grantee = 'authenticated'
where n.nspname = 'public'
  and c.relname in ('isg_veri', 'isg_uyelik', 'isg_oda')
group by 1, 2, 3
order by 1;
```

- **Ne kanıtlar:** RLS'in açık/zorunlu olup olmadığını ve `authenticated`'ın tablo yetkilerini.
- **Beklenen:** üç tabloda `rls_acik = true`; `isg_veri` için `SELECT, INSERT, UPDATE` (**DELETE yok**).
- **Riskli sonuç:** `rls_acik = false` → politika var olsa bile **etkisiz**; `authenticated_yetki` içinde `DELETE` → `20261112`'nin DELETE reddi uygulanmamış.

### S-4 — Fonksiyonların `anon` EXECUTE yetkisi

```sql
select p.proname as fonksiyon,
       pg_get_function_identity_arguments(p.oid) as argumanlar,
       p.prosecdef as security_definer,
       coalesce(p.proacl::text, '(varsayilan)') as acl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_calistirabilir,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_calistirabilir
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'isg\_%'
order by 1;
```

- **Ne kanıtlar:** `has_function_privilege` **etkin** yetkiyi verir; `proacl` metnindeki `=X/…` ile karıştırılmamalıdır.
- **Beklenen:** 6 fonksiyonda `anon_calistirabilir = false`, `auth = true`.
- **Riskli sonuç:** herhangi birinde `anon = true` → `20261113` o fonksiyonu kapsamamış.

### S-5 — Varsayılan yetkiler

```sql
select pg_get_userbyid(d.defaclrole) as tanimlayan,
       n.nspname as sema,
       d.defaclobjtype as obje_turu,
       d.defaclacl::text as acl
from pg_default_acl d
left join pg_namespace n on n.oid = d.defaclnamespace
where n.nspname = 'public' or d.defaclnamespace = 0
order by 1, 2, 3;
```

- **Ne kanıtlar:** yeni fonksiyonların `anon` EXECUTE ile doğup doğmayacağını.
- **Beklenen (hedef):** `anon=X` **yok**.
- **Riskli sonuç:** `anon=X` (CSV'de **var**) → her yeni fonksiyon otomatik `anon` yetkili doğar; sürekli sızıntı.

### S-6 — Sahiplik, şema ve `anon` üyeliği

```sql
select 'tablo' as tur, c.relname as ad, pg_get_userbyid(c.relowner) as sahip
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('isg_veri','isg_uyelik','isg_oda','isg_oda_sahip','isg_oda_uyelik')
union all
select 'fonksiyon', p.proname, pg_get_userbyid(p.proowner)
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'isg\_%'
union all
select 'anon_uyelik', r.rolname, g.rolname
from pg_auth_members m
join pg_roles r on r.oid = m.member
join pg_roles g on g.oid = m.roleid
where r.rolname = 'anon';
```

- **Ne kanıtlar:** beklenmeyen sahip değişikliğini, Model-1 kalıntı tablolarını ve `anon`'un yetkili bir role **dolaylı** üyeliğini (`revoke`'un sessizce etkisiz kalması).
- **Beklenen:** tüm sahipler `postgres`; Model-1 tabloları **yok** veya erişimi kapalı; `anon_uyelik` **0 satır**.
- **Riskli sonuç:** `anon` → başka rol üyeliği (revoke etkisiz) veya `isg_oda_sahip`/`isg_oda_uyelik` tablolarının var olması (arşiv migration bir noktada uygulanmış).

> **Not [D]:** Hiçbir sorgu geçici tablo, `set role`, `create`, `grant` veya yazma içermez. S-2'deki `qual`/`with_check` sütunları `pg_policies` görünümünde mevcuttur (PG 17).

---

## 9. Cloudflare Access pilot mimarisi (§9 ALT GÖREV 5)

### 9.1 R15/R16 → mevcut dosya yapısı karşılaştırması

| R15/R16 varsayımı | Bugünkü ölçüm | Durum |
|---|---|---|
| "Saf statik, 28 dosya" | 28 dosya / 1.260.493 B; build yok; göreli yollar | **Geçerli** **[Ö]** |
| "`_headers`/`_redirects`/`_routes.json`/`_worker.js`/`wrangler.toml` yok" | Beşi de yok | **Geçerli** **[Ö]** |
| "Yükleme elle `npx wrangler pages deploy yayin`" | Doğru; `yayin-hazirla.js` `--hedef` desteklemediği için CI'da temiz build imkânsız | **Geçerli, kısıt sürüyor** |
| "CI'da deploy yok" | `kontrol.yml` yalnız test + `yayin-dogrula.js --bekle 300` | **Geçerli** **[D]** |
| "`workflow_dispatch` var" | `on: push(branches:[main]) + workflow_dispatch` | **Geçerli** **[D]** |

### 9.2 Önerilen pilot mimarisi (uygulanmadı)

```
[yerel/CI]  kaynak ağacı (temiz, commit'li)
     │  ① allowlist + güvenlik kapısı (README'siz, PII taraması, hash manifest)
     ▼
  <artefakt dizini>  (yayin/ DEĞİL — ayrı çıktı; --hedef desteği gerekir)
     │  ② npx wrangler pages deploy <artefakt> --project-name isg-takip-merkezi-test
     ▼
  Cloudflare Pages ── preview : <hash>.<proje>.pages.dev
                   ├─ alias   : <dal>.<proje>.pages.dev
                   └─ production: <proje>.pages.dev  (+ özel alan adı)
     │  ③ Cloudflare Access: hostname kapsamı (production + tüm preview wildcard)
     ▼
  Yetkili kullanıcı → uygulama → Supabase (anon JWT) → RLS   ← gerçek sınır
```

**Direct Upload ilkeleri [Ç]:**

1. **Yüklenen dizin kaynak ağacı olmamalı**; yalnız kapıdan geçmiş artefakt yüklenmeli. Aksi hâlde `test/`, `supabase/`, `tools/`, `README.md` **doğrudan** yayına girer — GitHub Pages bunları 404 yapıyordu, statik barındırmada böyle bir filtre **yoktur**.
2. **`workflow_dispatch` iş akışı**, `npm test` + `varlik-surum --denetle` + kapı yeşil olmadan `wrangler` çalıştırmamalı. Sırlar: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. **Bu rapor kapsamında oluşturulmadı.**
3. **Production ve preview ayrı ortam** olmalı; pilot projesi (`*-test`) canlıdan bağımsız olmalı (kullanıcı kararı #2).

### 9.3 `*.pages.dev` + Access belirsizliği

| Konu | Bugünkü bilgi | Etiket |
|---|---|---|
| `pages.dev` Access uygulaması olarak eklenebilir mi? | **Doğrulanamadı.** Access uygulamaları normalde **bölge (zone) içindeki** hostname'lere bağlanır; `pages.dev` kullanıcı bölgesinde değildir. | **[E]** |
| Preview hostname'leri aynı politikaya girer mi? | Wildcard (`*.<proje>.pages.dev`) tanımlanmazsa **girmez** → eski sürümler herkese açık kalır | **[H]** |
| Branch alias (`<dal>.<proje>.pages.dev`) | Ayrı hostname → ayrı politika gerekir | **[H]** |

**Kesin yol (öneri):** Cloudflare'de barındırılan **özel alan adı** (`isg.<domain>`) → Pages *custom domain*; Access uygulaması bu hostname'e tanımlanır; varsayılan `pages.dev` adı **kapatılır** veya ayrı ve daha dar politikaya bağlanır.

### 9.4 Access neyi korur, neyi korumaz

| Korunur | Korunmaz |
|---|---|
| HTML/JS/CSS kabuğu (Access arkasında kimlik doğrulama) | Supabase `anon` JWT — istemcide, **herkese açık** **[D]** |
| Arama motorları ve rastgele ziyaretçiler | Oda kodu (ortak sır, istemcide düz metin) **[D]** |
| Preview URL gizliliği (politika tanımlıysa) | Uygulama içi kimlik doğrulama (`giris.js` şifreyi **istemcide** karşılaştırır) **[D]** |
| Doğrudan asset erişimi (aynı hostname ise) | **`https://<ref>.supabase.co/rest/v1/isg_veri` doğrudan çağrısı** — RLS izin verirse **[D][Ç]** |

> **Üç katman karıştırılmamalıdır:** Access = *kabuğa erişim kapısı*; uygulama içi Auth = *arayüz oturumu* (güvenlik sınırı değil); **RLS = gerçek veri sınırı**. Access + istemci şifresi, RLS açıkken **hiçbir** koruma sağlamaz.

---

## 10. Pilot test ve kabul kriterleri (§9 ALT GÖREV 5)

### 10.1 Test matrisi

| # | Test | Yöntem | Beklenen | Başarısızlık işareti |
|---|---|---|---|---|
| T1 | Yetkisiz **production** erişimi | Gizli pencerede `curl -I https://<host>/` | `302` → `*.cloudflareaccess.com` (veya `403`) | `200` → **pilot başarısız** |
| T2 | Yetkisiz **preview** erişimi | `curl -I https://<hash>.<proje>.pages.dev/` | `302` / `403` | `200` → preview politikası yok |
| T3 | Yetkisiz **branch alias** erişimi | `curl -I https://<dal>.<proje>.pages.dev/` | `302` / `403` | `200` → alias politikası yok |
| T4 | Yetkili **production** erişimi | Access ile giriş yapmış tarayıcı | `200`, uygulama açılır | Giriş döngüsü / `403` |
| T5 | Yetkili **doğrudan JS** erişimi | Oturum çereziyle `curl -I .../assets/js/uygulama.js` | `200` + `application/javascript` | `302` → Access JS'i de kesiyor (uygulama kırılır) |
| T6 | Yetkisiz **doğrudan JS/CSS** erişimi | Çerezsiz `curl -I .../assets/js/varsayilan-veri.js` | `302` / `403` | `200` → **kaynak sızıntısı** |
| T7 | Bilinmeyen URL | `curl -I https://<host>/olmayan-yol` | `404` + özel `404.html` gövdesi | `200` (SPA fallback) veya ham CF 404 |
| T8 | **Eski/yanlış dosya pakette yok** | `curl -I .../README.md`, `.../package.json`, `.../test/`, `.../supabase/` | **hepsi `404`** (veya Access `302`); asla `200` | herhangi biri `200` → **P0** |
| T9 | Sayısal şifre pakette yok | `curl -s .../assets/js/varsayilan-veri.js` + `grep -E "sifre *: *'[0-9]+'"` | **eşleşme yok** | eşleşme → **P0** |
| T10 | `_headers` uygulanıyor | `curl -I https://<host>/` | `content-security-policy`, `x-content-type-options: nosniff`, `strict-transport-security` | başlık yok |
| T11 | PWA/manifest | `curl -s .../manifest.webmanifest` | geçerli JSON, `start_url` göreli | 404 / mutlak URL |
| T12 | Access → uygulama akışı | Yetkili kullanıcı ile giriş + kayıt okuma | Kayıtlar gelir | RLS `401/403` → RLS modeli bozuk |

### 10.2 Kabul kriterleri (pilot "başarılı" sayılması için hepsi zorunlu)

1. **T1, T2, T3, T6, T8** → yetkisiz hiçbir yoldan `200` alınamıyor.
2. **T4, T5, T11** → yetkili kullanıcı uygulamayı **tam** kullanabiliyor (JS/CSS kesilmiyor).
3. **T9** → paket hiçbir sayısal şifre içermiyor.
4. **T8** → `README.md`, `package.json`, `test/`, `supabase/`, `tools/` yayında **yok**.
5. **T10** → güvenlik başlıkları mevcut.
6. **Paket paritesi:** üretilen pakette 27 dosya (README'siz) ve **kaynakla 0 fark**.
7. **RLS ayrı kapı:** S-1/S-2/S-3 ölçümleri alınmış ve `isg_veri` üzerinde `anon` politikası **yok** (veya kullanıcı yazılı olarak riski kabul etmiş).
8. **Paralel yayın:** en az 1 hafta GitHub Pages **açık** kalır; geri dönüş yolu test edilir.
9. **Kullanıcı yazılı kabulü** alınmadan GitHub Pages kapatılmaz (karar #3).

---

## 11. P0–P3 risk tablosu

| ID | Risk | Kanıt | Olasılık | Etki | Öncelik | Azaltım |
|---|---|---|---|---|---|---|
| **P0-A** | `isg_veri_anon` (`for all to anon`) politikası ayakta; `oda` kodunu bilen herkes tüm İSG verisini **okur/yazar/siler** | `20261112:27,193-194`; depoda düşüren betik yok; `bulut-kimlik.js:18-22` | Yüksek | **Kritik** (KVKK: sağlık/kaza verisi) | **P0** | S-2 ile ölç → yeni numaralı migration (`drop policy if exists isg_veri_anon on public.isg_veri;`) → aynı transaction'da doğrula |
| **P0-B** | Canlı `README.md` PII yayınlıyor (e-posta, yerel yol, GitHub kullanıcı adı) | HTTP 200 · 156.169 B · blob `81fccb02de` | **Kesin** | Yüksek | **P0** | Allowlist'ten çıkar + repodan temizle + `origin/main`'e yayınla (GitHub Pages otomatik güncellenir) |
| **P0-C** | Bayat `yayin/` olduğu gibi yüklenirse **iki sayısal şifre** ve eski kod yeni adrese taşınır | `yayin/…varsayilan-veri.js:32`, `yayin/…depo.js:769`; 18/28 farklı | Yüksek | **Kritik** | **P0** | Paketi **hiç yükleme**; depo dışına arşivle; kapı + yeniden üretim |
| **P0-D** | Yayın hattı kayması: canlı=`origin/main` (09.11), dal +2 commit, ağaçta 12 değişik; **`post-commit` otomatik push** main'e yayınlar | `post-commit:27`; `rev-list 0/2`; 12+13 | **Kesin** | Yüksek | **P0** | Commit → merge → tek kaynak `origin/main`; merge öncesi PII temizliği |
| **P0-E** | Hangi migration'ın uygulandığı bilinmiyor; `anon=false` ölçümü var ama defter yok | CSV:83-94 vs `20261113:3` | **Belirsiz (mevcut)** | Yüksek | **P0** | S-1 (`schema_migrations`) + S-2 (`pg_policies`) tek oturumda |
| **P1-A** | `depo.js:1632-1637` **yorumunda** düz metin e-posta + şifre; güncel kaynakta ve **canlıda** | [D] | **Kesin** | Orta-Yüksek | **P1** | Değeri kaldır, "kaldırıldı" notu bırak; commit + yayın |
| **P1-B** | `_headers` yok → CSP/HSTS/`nosniff` yok | 5 dosya da yok **[Ö]** | Yüksek | Orta | **P1** | `_headers` ekle (§12 İP-3) |
| **P1-C** | `yayin/` Git dışı ve yedeksiz → kayıpta yeniden üretilemez | `.gitignore:9`, `git ls-files yayin`=0 | Orta | Orta | **P1** | Depo dışı arşiv + SHA-256 manifest |
| **P1-D** | Allowlist'te `README.md` (araç seviyesinde); kapı yok | `yayin-hazirla.js:36` | **Kesin** | Orta | **P1** | Satırı kaldır + negatif test |
| **P1-E** | Oda kodu ortak sır, istemcide düz metin; rotasyon yok | `bulut-kimlik.js:40` | Yüksek | Orta | **P1** | RLS + yüksek entropili kod + rotasyon prosedürü |
| **P1-F** | Preview/branch alias politikası tanımlanmazsa eski sürümler açık kalır | `[H]` — Access davranışı **[E]** | Orta | Yüksek | **P1** | Wildcard Access uygulaması + T2/T3 testleri |
| **P1-G** | Belge/ölçüm çelişkisi (denetim izi): dosya "uygulanmadı", ölçüm "kapalı" | `20261113:3` vs CSV | **Kesin** | Orta | **P1** | S-1 sonucunu `MIGRASYON-DURUM.md`'ye tarih+kanıtla işle; statik testi birlikte güncelle |
| **P2-A** | `pg_default_acl` iki kayıtta `anon=X` → her yeni fonksiyon otomatik anon yetkili | CSV:95-107 | **Kesin** | Orta | **P2** | `alter default privileges … revoke execute on functions from anon` (ayrı aşama) |
| **P2-B** | `*.pages.dev` + Access desteği doğrulanamadı | `[E]` | Orta | Orta | **P2** | Özel alan adı (K1) |
| **P2-C** | `yayin:dogrula` Access arkasında 401 alır → CI kırılır | `[E]` | Yüksek | Orta | **P2** | Servis token'ı / `--atla` |
| **P2-D** | Deploy CI'da değil → "elle unutulan yükleme" | `kontrol.yml` | Orta | Orta | **P2** | `wrangler pages deploy` + sırlar |
| **P2-E** | Yerel kullanıcı ↔ `auth.users` eşleştirmesi yok → `isg_uye()` daima `false` | H-9 S-4 | Yüksek | Yüksek | **P2** | Eşleştirme planı (kimlik sabit tutularak) |
| **P3-A** | `.nojekyll` CF'de işlevsiz | [D] | — | Düşük | **P3** | Kaldır veya bırak (zararsız) |
| **P3-B** | Service worker yok → çevrimdışı çalışmaz | [Ö] | — | Düşük | **P3** | Beklentiyi dokümante et |
| **P3-C** | README 4 farklı sürüm (156.169 / 159.969 / 163.510 / 100.708) | [Ö] | — | Düşük | **P3** | Tek kaynak kuralı + `README` temizliği |

---

## 12. Güncellenmiş F0–F6 yol haritası

**Faz eşlemesi:** **F0** = bu rapor (tamam) · **F1** = İP-1…İP-3 (temizlik + araç) · **F2** = İP-4…İP-5 (RLS) · **F3** = İP-6 (paket) · **F4** = İP-7…İP-9 (pilot) · **F5** = İP-10…İP-11 (kabul + kesme) · **F6** = İP-12 (izleme).

### İP-1 — Kaynak ve Git uzlaştırması

- **Amaç:** Tek doğru kaynak (`origin/main`) yaratmak; kirli ağacı ve 4 sürüm karmaşasını bitirmek.
- **Ön koşul:** İP-2'deki README kararı (PII) alınmış olması — aksi hâlde PII `main`'e girer ve otomatik yayınlanır.
- **İncelenecek:** `git status`, `origin/main..HEAD` (27 dosya), `README.md`, `package.json`, `index.html` çakışmaları.
- **Yapılabilecek:** Konu bazlı commit; `origin/main` → dal **merge**; dal → `main` merge; `ISG_OTOMATIK_PUSH=0` ile kontrollü commit.
- **Yasak:** `reset --hard`, `clean -xdf` (`yayin/` yok olur), `--force` push, hook devre dışı bırakıp test atlamak.
- **Risk:** Merge öncesi PII temizlenmezse **otomatik yayın** PII'yi canlıya taşır; `yayin/` `clean` ile silinebilir.
- **Kabul:** `git status` temiz; `origin/main` = `HEAD`; canlı site yeni blob'u servis ediyor (`yayin:dogrula` 0).
- **Onay:** **Zorunlu** (commit/merge/push ayrı kapı).
- **Bağımlılık:** İP-2 (PII kararı).

### İP-2 — PII temizleme

- **Amaç:** P0-B, P1-A, P3-C'yi kapatmak.
- **Ön koşul:** Kullanıcı kararı #4 (README yayın dışı) — **alınmış**.
- **İncelenecek:** `README.md` (4 sürüm), `depo.js:1632-1637`, `yayin/README.md`.
- **Yapılabilecek:** README'den e-posta/yerel yol/kullanıcı adını çıkarmak; yorumdaki kimlik bilgisini silmek; README'yi allowlist'ten çıkarmak.
- **Yasak:** PII değerlerini rapora/commit mesajına yazmak; geçmişi `filter-branch` ile yeniden yazmak (kapsam dışı, ayrı onay).
- **Risk:** Git **geçmişinde** PII kalır (silme yalnız yeni sürümü temizler) — geçmiş yeniden yazımı ayrı karar.
- **Kabul:** Canlı `README.md` → `404`; `depo.js`'te kimlik bilgisi deseni 0; T9 negatif testi geçer.
- **Onay:** **Zorunlu**.
- **Bağımlılık:** Yok.

### İP-3 — Yayın allowlist ve güvenlik kapısı

- **Amaç:** P1-B, P1-D, P0-C'yi yapısal olarak kapatmak.
- **Ön koşul:** İP-2 (README allowlist'ten çıkmış).
- **İncelenecek:** `tools/yayin-hazirla.js`, `tools/varlik-surum.js`, `package.json` script'leri.
- **Yapılabilecek:** `--hedef`, `--dry-run`, README'siz allowlist, SHA-256 manifest, hassas desen taraması, `_headers`, negatif testler.
- **Yasak:** Mevcut `yayin/`'yi silmek/ezmek; kapıyı `npm test` dışında bırakmak.
- **Risk:** Kapı çok katı olursa meşru dosya engellenir; çok gevşek olursa P0 tekrarlar.
- **Kabul:** 6 negatif testin tamamı **fail** ediyor; temiz üretim **0 fark**; `?v=` damgaları uyumlu.
- **Onay:** **Zorunlu** (kaynak kod değişikliği).
- **Bağımlılık:** İP-2.

### İP-4 — RLS ölçümü (salt okunur)

- **Amaç:** P0-E ve P1-G'yi kapatmak; P0-A'nın varlığını **ölçmek**.
- **Ön koşul:** Kullanıcının Supabase SQL Editor erişimi; tek oturum.
- **İncelenecek:** Bu raporun S-1…S-6 sorguları.
- **Yapılabilecek:** `SELECT` çalıştırmak; çıktıyı `test/pg-sonuc-<tarih>.csv` olarak kaydetmek.
- **Yasak:** `DDL`/`DML`/`GRANT`/`REVOKE`, `set role`, geçici tablo.
- **Risk:** Yanlış projede çalıştırma (Reference ID kanıtı ayrı alınmalı); `qual`/`with_check` yanlış okunması.
- **Kabul:** 6 sorgu çıktısı tek dosyada; `isg_veri_anon` var/yok **kesin** yanıtlanmış.
- **Onay:** **Zorunlu** (Supabase erişimi).
- **Bağımlılık:** Yok (İP-1'den bağımsız çalıştırılabilir).

### İP-5 — RLS düzeltme kararı ve migration

- **Amaç:** P0-A'yı (anon `for all` politikası) kapatmak; P2-A için yol belirlemek.
- **Ön koşul:** İP-4 tamamlanmış ve `isg_veri_anon`'un **var olduğu** ölçülmüş olmalı.
- **İncelenecek:** `20261112` (dokunmaz), `20261110` (arşiv), `MIGRASYON-DURUM.md` §8.
- **Yapılabilecek:** Yeni numaralı migration taslağı (`20261114_drop_isg_veri_anon.sql`, idempotent `if exists`); aynı transaction'da `pg_policies` doğrulaması; `alter default privileges` ayrı dosya.
- **Yasak:** Arşiv `20261110`'u "uygulanabilir" hâle getirmek; tabloyu silmek; `authenticated` politikalarını düşürmek.
- **Risk:** `authenticated` politikaları yanlışlıkla etkilenirse uygulama **tüm yazmayı** kaybeder; geri alma planı şart.
- **Kabul:** Uygulama sonrası `isg_veri` üzerinde `anon` yok, `authenticated` SELECT/INSERT/UPDATE çalışıyor; T12 geçer.
- **Onay:** **Zorunlu** (DDL — en yüksek riskli kapı).
- **Bağımlılık:** İP-4.

### İP-6 — Yayın paketi yeniden üretimi

- **Amaç:** 18/28 bayat paketi, temiz ve doğrulanmış bir paketle değiştirmek.
- **Ön koşul:** İP-1 (temiz ağaç), İP-2 (README çıkmış), İP-3 (kapı hazır).
- **İncelenecek:** `yayin/` manifest, `index.html` `?v=` damgaları, `assets/` envanteri.
- **Yapılabilecek:** Mevcut `yayin/`'yi depo dışına **taşımak** (silmeden); `--hedef` ile yeni artefakt üretmek; SHA-256 manifest almak.
- **Yasak:** Mevcut paketi silmek/ezmek; kaynak ağacını doğrudan yüklemek.
- **Risk:** Kopyalama kesintisi → yarım paket (önceki paket artık yok) — bu yüzden önce **arşiv**.
- **Kabul:** 27 dosya (README'siz), kaynakla **0 fark**, manifest eşleşiyor, kapı yeşil.
- **Onay:** **Zorunlu**.
- **Bağımlılık:** İP-1, İP-2, İP-3.

### İP-7 — Cloudflare pilot projesi (Direct Upload)

- **Amaç:** GitHub Pages'ten bağımsız `*-test` projesi kurmak.
- **Ön koşul:** İP-6 paketi hazır; kullanıcının Cloudflare hesabı ve onayı.
- **İncelenecek:** `wrangler` sürümü, Node sürümü (>=22.22.2), paket boyutu (1,2 MB).
- **Yapılabilecek:** Proje oluşturma; **yalnız** artefakt dizinini yükleme; preview URL üretme.
- **Yasak:** Mevcut `yayin/` dizinini yüklemek; canlı GitHub Pages'e dokunmak; sırları repoya yazmak.
- **Risk:** Yanlış dizin yüklenirse `test/`/`supabase/` yayına girer (**geri dönüş: yeni deployment + eskiyi silme**); `pages.dev` herkese açık olabilir.
- **Kabul:** Deployment başarılı; T8/T9 ön kontrolleri **temiz** (README/package.json/test → 404).
- **Onay:** **Zorunlu** (Cloudflare hesap işlemi).
- **Bağımlılık:** İP-6.

### İP-8 — Access yapılandırması

- **Amaç:** P1-F'yi kapatmak; kabuk erişimini sınırlamak.
- **Ön koşul:** İP-7 projesi; K1 (özel alan adı) ve K2 (kullanıcı listesi) kararları.
- **İncelenecek:** Hostname kapsamı (production + wildcard preview), politika kuralları.
- **Yapılabilecek:** Access uygulaması + politika (2-3 e-posta); özel alan adı bağlama; `pages.dev`'i kapatma/sınırlama.
- **Yasak:** Access'i "RLS yerine" sunmak; tüm hostname'leri politikasız bırakmak.
- **Risk:** Preview wildcard unutulursa eski sürümler açık; Access JS/CSS'i keserse uygulama kırılır (T5).
- **Kabul:** T1, T2, T3 engelleniyor; T4, T5, T6 beklendiği gibi.
- **Onay:** **Zorunlu**.
- **Bağımlılık:** İP-7.

### İP-9 — Uçtan uca testler

- **Amaç:** §10 matrisinin tamamını kanıtla kapatmak.
- **Ön koşul:** İP-7 + İP-8 (ve ideal olarak İP-5).
- **İncelenecek:** T1-T12 çıktıları, tarayıcı konsolu, Supabase Logs (`/rest/v1/isg_veri` istekleri).
- **Yapılabilecek:** Testleri çalıştırmak, sonuç tablosu doldurmak.
- **Yasak:** Test için veri silmek/yazmak (canlı veri); Test sonuçlarını olduğundan farklı raporlamak.
- **Risk:** RLS açıkken T12 "başarılı" görünüp veri sızdırabilir → T12 mutlaka **anon** anahtarıyla ayrıca denenmeli.
- **Kabul:** 12 testin tamamı beklenen sonucu veriyor; hiçbirinde beklenmeyen `200` yok.
- **Onay:** Gerekmez (salt okunur testler), **ancak** sonuç raporu kullanıcıya sunulur.
- **Bağımlılık:** İP-7, İP-8, İP-5.

### İP-10 — Kullanıcı kabulü

- **Amaç:** Kesme kararının yazılı dayanağını oluşturmak (karar #3).
- **Ön koşul:** İP-9 tamam.
- **İncelenecek:** Test sonuçları, risk tablosu, açık [E] maddeleri.
- **Yapılabilecek:** Kabul formu/özeti hazırlamak; kullanıcıdan **yazılı** onay almak.
- **Yasak:** Onay olmadan İP-11'i başlatmak.
- **Risk:** "Sessiz kabul" (yanıt gelmemesi) — yazılı onay yoksa **kesme yok**.
- **Kabul:** Yazılı onay + geri dönüş planı onayı.
- **Onay:** **Zorunlu (ürün sahibi)**.
- **Bağımlılık:** İP-9.

### İP-11 — GitHub Pages kapatma

- **Amaç:** Tek yayın kaynağına geçmek.
- **Ön koşul:** İP-10 yazılı onayı; en az 1 hafta paralel yayın (karar #1).
- **İncelenecek:** `package.json>homepage`, `README` bağlantıları, `tools/yayin-dogrula.js` hedefi.
- **Yapılabilecek:** GitHub Pages'i **arşivle** (silme değil); `homepage` alanını yeni adrese çevirmek.
- **Yasak:** Depoyu silmek; geçmişi temizlemek; Cloudflare pilotu doğrulanmadan kapatmak.
- **Risk:** Geri dönüş ihtiyacı doğarsa Pages yeniden açılabilir (arşiv bu yüzden korunur).
- **Kabul:** Eski URL ya yönlendiriyor ya da kontrollü 404; yeni URL tüm testleri geçiyor.
- **Onay:** **Zorunlu**.
- **Bağımlılık:** İP-10.

### İP-12 — Geçiş sonrası izleme

- **Amaç:** Sessiz bozulmayı erken yakalamak.
- **Ön koşul:** İP-11.
- **İncelenecek:** Access logları, Supabase Logs (`/rpc/isg_rol_`, `/rest/v1/isg_veri`), hata oranı.
- **Yapılabilecek:** Haftalık kontrol listesi; `anon` isteklerinin izlenmesi; `pg_default_acl` periyodik denetimi.
- **Yasak:** Loglarda kişisel veri toplamak/saklamak.
- **Risk:** Yeni fonksiyon eklendiğinde `anon` sızıntısı sessizce geri gelir (P2-A).
- **Kabul:** 2 hafta boyunca beklenmeyen `anon` erişimi yok.
- **Onay:** Gerekmez.
- **Bağımlılık:** İP-11.

---

## 13. Kullanıcı onayı gerektiren işlemler (ayrı kapılar)

| # | Kapı | Kapsam | Neden ayrı |
|---|---|---|---|
| **O-1** | **Git commit** | 12 değişik + 13 izlenmeyen dosyanın commit'lenmesi | Geri alınabilir ama geçmişe kalıcı yazar |
| **O-2** | **Git merge** | `origin/main` ↔ `calisma/b3-guvenlik` | Çakışma çözümü insan kararı |
| **O-3** | **Git push** | `origin/main` güncellemesi | **`post-commit` kancası nedeniyle otomatik**; yayını tetikler |
| **O-4** | **Cloudflare proje oluşturma** | `isg-takip-merkezi-test` | Hesap/ücret/kota etkisi |
| **O-5** | **Cloudflare deploy** | `wrangler pages deploy` | Yanlış dizin = kaynak sızıntısı |
| **O-6** | **Access ayarı** | Hostname, politika, kullanıcı listesi | Kimlerin erişeceği ürün kararı |
| **O-7** | **GitHub Secrets** | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Sır yönetimi |
| **O-8** | **Supabase DDL** | `drop policy`, `alter default privileges` | Geri dönüşü zor, veri erişimini kesebilir |
| **O-9** | **Supabase ölçüm (SELECT)** | S-1…S-6 | Veri görme yetkisi; yine de onay |
| **O-10** | **GitHub Pages kapatma/arşivleme** | Yayın modeli değişimi | Karar #1/#3 |
| **O-11** | **README/PII kararı** | README'nin akıbeti | Karar #4 (alınmış) — uygulaması ayrı |
| **O-12** | **`yayin/` taşıma/arşivleme** | Geri dönüş noktası | Dosya taşıma; geri alınabilir olmalı |

> **Hiçbir kapı bu raporda açılmamıştır.** Tümü "öneri" düzeyindedir.

---

## 14. Tamamlanan ve tamamlanamayan işler

### 14.1 Alt görev bazlı iç kontrol

| Alt görev | Bulunan kanıt | Eksik kanıt | Çelişki | Risk |
|---|---|---|---|---|
| **1. R16 denetimi** | 12/12 iddia bağımsız ölçüldü; canlı README **içerik** kanıtı üretildi; 11 satır düzeltmesi | R16'nın canlı HTTP matrisinin diğer 9 satırı yeniden üretilemedi | `20261112` yorumu (§2.2) | R16'ya dayanan kararlar **gözden geçirilmeli** |
| **2. Git uzlaştırma** | Branch/HEAD/main, rev-list, 12+13, 104 izlenen, hooks, 4 kaynak matrisi, 18/28 parite | `post-commit`'in geçmişte kaç kez çalıştığı (log yok) | R16 "5 dosya" ↔ gerçek "9 dosya" | Otomatik push + kirli ağaç |
| **3. PII / paket** | 10 PII bulgusu, 28 dosya sınıflandırması, hassas desen taraması, 2 yanlış pozitif ayıklandı | "27 dosyalık liste" **depoda yok [E]** | `yayin/README` canlıdan **daha çok** PII | Düz metin kimlik bilgisi kaynakta |
| **4. RLS** | 6 migration envanteri, zincir, CSV ölçümü (anon=false, default ACL anon=X), 6 SELECT taslağı | `pg_policies`, `schema_migrations`, tablo ACL **[E]** | "UYGULANMADI" ↔ `anon=false` | P0-A açık kalabilir |
| **5. Cloudflare** | R15→bugün karşılaştırma, mimari, 12 test + 9 kabul kriteri | `pages.dev`+Access davranışı **[E]** | — | Preview/alias politikası |
| **6. Yol haritası** | 12 iş paketi × 9 alan, 12 onay kapısı, F0-F6 eşlemesi | Süre tahmini (kullanıcı vermedi) | — | Onay sırası karışırsa PII yayına gider |

### 14.2 Tamamlananlar

- R16'nın 12 iddiasının tamamı bağımsız olarak **yeniden ölçüldü**; **12 satır** düzeltme/eksik listelendi.
- **Canlı README içerik kanıtı** üretildi (boyut değil, git blob + SHA-256).
- Git durumu, kancalar ve 4 kaynağın karşılaştırma matrisi çıkarıldı.
- 28 dosyalık paket envanteri sınıflandırıldı; 18/28 fark ham SHA-256 ile doğrulandı.
- PII/hassas desen taraması yapıldı; yanlış pozitifler ayıklandı (**değer yazılmadı**).
- Migration zinciri, arşiv dosyası ve `pg_default_acl` sızıntısı belgelendi.
- 6 salt-okunur SQL taslağı (beklenen + riskli sonuçlarıyla) hazırlandı.
- Cloudflare pilot mimarisi, 12 test ve 9 kabul kriteri tanımlandı.
- 12 iş paketi + 12 onay kapısı içeren yol haritası üretildi.

### 14.3 Tamamlanamayanlar / engellenenler

| # | İş | Neden | Kapatma yolu |
|---|---|---|---|
| 1 | `pg_policies` ölçümü | Supabase bağlantısı yasak | İP-4 / S-2 (kullanıcı çalıştırır) |
| 2 | `schema_migrations` ölçümü | Aynı | İP-4 / S-1 |
| 3 | Tablo düzeyi RLS/ACL | Aynı | İP-4 / S-3 |
| 4 | `pages.dev` + Access davranışı | Cloudflare hesabı yasak; doküman getirme boş döndü | İP-8 / T1-T3 |
| 5 | R16'nın canlı HTTP matrisinin yeniden üretimi | Yalnız `README.md` doğrulandı (diğer yollar denenmedi) | Ayrı salt-okunur HTTP turu |
| 6 | "27 dosyalık eski liste" karşılaştırması | Böyle bir liste **depoda yok [E]** | Liste sağlanırsa karşılaştırılır |
| 7 | `post-commit` kancasının geçmiş davranışı | Kanca logu tutulmuyor | `git reflog` incelemesi (ayrı görev) |

---

## 15. Sonraki göreve öneri

1. **R18 / İP-4 (en yüksek getiri, en düşük risk):** Kullanıcı Supabase SQL Editor'de **S-1…S-6**'yı tek oturumda çalıştırır ve çıktıyı `test/pg-sonuc-<tarih>.csv` olarak verir. Bu, P0-A ve P0-E'yi **kesin** kapatır ve İP-5'in ön koşulunu sağlar.
2. **Paralel olarak İP-2 (PII):** README temizliği + `depo.js:1632-1637` yorumunun arındırılması. Bu, İP-1'in ön koşuludur ve `post-commit` otomatik yayını nedeniyle **önce** yapılmalıdır.
3. **Sonra İP-3 (kapı):** `--hedef`, README'siz allowlist, manifest, hassas desen, `_headers`; 6 negatif test.
4. **İP-1 (git uzlaştırma)** ancak 2 ve 3'ten sonra: aksi hâlde PII otomatik olarak canlıya gider.
5. **İP-6 → İP-7 → İP-8:** paket → pilot → Access. Her adım ayrı onay kapısı.
6. **K-1/K-2 kararları** (özel alan adı, Access kullanıcı listesi) İP-7'den **önce** netleşmeli.
7. **Belge hijyeni:** `MIGRASYON-DURUM.md` §2.1 (commit edilmemiş 53 satır) ve `20261113` başlığı, S-1 sonucuna göre güncellenmeli; `sema_rls_test.js`'in "UYGULANMADI" beklentisi **birlikte** değiştirilmeli (aksi hâlde test kırılır).

---

### Durum bloğu

| Alan | Değer |
|---|---|
| **Oluşturulan dosya** | Yalnızca `test/R17-BIRLESIK-GUVENLIK-YAYIN-CLOUDFLARE-HAZIRLIK-RAPORU.md` |
| **Değiştirilen site dosyası** | **0** |
| **Silinen dosya** | **0** |
| **Değiştirilen yayın dosyası** | **0** (`yayin/` 28 dosya / 1.260.493 B — yalnız okundu) |
| **Git commit / push / merge** | **0 / 0 / 0** (yalnız `status`, `log`, `diff`, `rev-list`, `cat-file`, `hash-object`, `check-ignore`) |
| **GitHub ayar değişikliği** | **0** |
| **Cloudflare işlemi** | **0** |
| **Supabase işlemi** | **0** |
| **SQL çalıştırma** | **0** (6 taslak hazırlandı, çalıştırılmadı) |
| **Deploy** | **0** |
| **GitHub Pages** | **Açık bırakıldı** |
| **Okunan canlı kaynak** | `https://mehmetkurt0948-dev.github.io/isg-takip-merkezi/README.md` — **yalnız HTTP GET** (salt okunur) |
| **Geçici dosya** | `%TEMP%` altında 1 indirme (proje dışı); proje ağacına yazılmadı |

**Görev statüsü: KISMEN TAMAMLANDI**

- **TAMAMLANDI olan:** 6 alt görevin analiz kısmı, 15 bölümün tamamı, R16 denetimi, git uzlaştırma, PII envanteri, RLS zinciri + SQL taslakları, pilot mimarisi, test/kabul kriterleri, yol haritası, onay kapıları.
- **KISMEN olan yanı:** 7 madde **kullanıcı eylemine veya platform erişimine** bağlı olduğu için kapatılamadı (§14.3). Bunlar raporun eksiği değil, **görev sınırlarının** (salt okunur, bağlantı yasağı) doğal sonucudur.
- **ENGELLENMEDİ:** Hiçbir alt görev beklenmedik bir durum nedeniyle durdurulmadı.

> **Son uyarı:** Bu raporun tamamlanmış olması, **P0-A / P0-B / P0-C / P0-D / P0-E** risklerinin giderildiği anlamına **gelmez**. Beş P0 da **açıktır**. Özellikle **P0-A (anon `for all` politikası)** yalnızca Supabase'de bir `drop policy` ile kapanabilir ve Cloudflare Access bunu **hiçbir şekilde** etkilemez.














