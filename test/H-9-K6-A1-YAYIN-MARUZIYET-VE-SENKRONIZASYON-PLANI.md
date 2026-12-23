# H.9-K6-A1 — Canlı Yayın Kaynağı, Hassas Veri Maruziyeti ve Güvenli Senkronizasyon Ön Denetimi

| Alan | Değer |
|---|---|
| Görev kimliği | **H9-K6-A1** |
| Kapsam | R1 · R2 · R3 · R9/E1 · K1–K5 |
| Mod | **Salt okunur denetim** (dosya değişikliği, betik çalıştırma, deploy, Supabase, SQL, API yok) |
| Depo | `isg-siteleri/isg-takip-merkezi` |
| Dal / HEAD | `calisma/b3-guvenlik` / `5ec6fd0` |
| Rapor dosyası | `test/H-9-K6-A1-YAYIN-MARUZIYET-VE-SENKRONIZASYON-PLANI.md` (bu dosya; önceden **yoktu**) |
| Tarih | 21.11.2026 |

## Kanıt sınıfları

| Sınıf | Anlamı |
|---|---|
| **[D]** | Doğrudan kanıt: dosya/satır okundu, Git çıktısı alındı, hash hesaplandı |
| **[Ç]** | Çıkarım: kanıtlardan türetildi, tek başına ölçülmedi |
| **[E]** | Eksik kanıt: canlı ortam/DB/GitHub ayarı gerektiriyor, bu görevde **doğrulanmadı** |
| **[V]** | Varsayım: doğrulanmadı, karar verilirken dikkate alınmalı |

Hassas değerler (e-posta, parola, oda kodu, anahtar) bu raporda **açık yazılmadı**; yalnızca dosya, satır, veri türü ve maruziyet değerlendirmesi kaydedildi.

## Yürütme kaydı (yalnızca okuma)

| # | İşlem | Sonuç |
|---|---|---|
| 1 | `git rev-parse`, `git status --porcelain` | Dal/HEAD ve başlangıç durumu alındı [D] |
| 2 | `git show HEAD:tools/yayin-hazirla.js` + `git diff` | HEAD ↔ çalışma ağacı karşılaştırması [D] |
| 3 | `git ls-files yayin`, `git check-ignore -v` | İzleme durumu [D] |
| 4 | `Get-ChildItem yayin -Recurse` (sayı/boyut/zaman) | Envanter [D] |
| 5 | SHA-256 manifest (28 dosya, Node `crypto`) | `13e6886b…d68e` [D] |
| 6 | `git cat-file`/`rev-list` ile blob hash karşılaştırması | `yayin/`'in hangi commit'e denk geldiği [D] |
| 7 | `git show main:…`, `git log -S` ile geçmiş taraması | Sürüm/geçmiş analizi [D] |
| 8 | Maskeleme betikleriyle satır okuma | Hassas değerler yazdırılmadan doğrulandı [D] |
| 9 | `git merge-base --is-ancestor`, `git rev-list --count` | Dal ilişkisi [D] |

**Çalıştırılmayanlar:** `tools/yayin-hazirla.js`, `tools/yayin-dogrula.js`, `npm test`, hiçbir yayın/dağıtım betiği, hiçbir Supabase bağlantısı, hiçbir HTTP isteği, hiçbir Git yazma işlemi. **Dosya kopyalama/taşıma/silme yapılmadı.**

## §0. Yönetici özeti

**Hüküm: yayın senkronizasyonuna bu hâliyle GÜVENLİ ONAY VERİLEMEZ.** Üç bağımsız engel var: (1) yıkıcı betik sürümü hâlâ HEAD'de, (2) yayın ağacı yedeksiz ve Git dışında, (3) yayın ağacı **eski ve bilinen kimlik bilgisi içeren** bir sürüm.

| # | Bulgu | Önem | Kanıt |
|---|---|---|---|
| 1 | **HEAD'deki betik yıkıcı:** `fs.rmSync(hedef,{recursive:true,force:true})` → mevcut `yayin/` tek komutla yok edilir. | **P0** | [D] `git show HEAD:tools/yayin-hazirla.js:38` |
| 2 | **Koruma yalnız çalışma ağacında:** HEAD, `main` ve tüm uzak dallarda fail-closed sürüm **yok** (`git log --all -S` boş, stash boş). | **P1** | [D] §1 |
| 3 | **`yayin/` Git dışı ve yedeksiz:** 28 dosya, 0 izlenen, `.gitignore:9`, hiçbir yedek kopya yok. | **P1** | [D] §2 |
| 4 | **Yayın ağacı eski sürüm:** 20/28 dosya `d0e919b` (05.11.2026) ile birebir; 8 dosya farklı. İçinde **iki bilinen parola** var. | **P0** | [D] §3.2, §3.5–§3.6 |
| 5 | **Yayın ağacında sabit arka plan hesabı:** `yayin/assets/js/depo.js:767-771` → gerçek ad + e-posta + 4 haneli parola + `yetkili` rolü, **her boş cihazda otomatik** eklenir. | **P0** | [D] §3.6 |
| 6 | **Canlı sürüm (main/2.28.0) düz metin parolayı buluta yazıyor:** `bulut.js`'te `sifre` temizliği yok, `giris.js`'te istemci taraflı sıfırlama akışı açık. | **P0** | [D] §3.10 |
| 7 | **Canlı site kaynağı depo kökü, `yayin/` değil:** Pages `main` / `(root)`; `yayin-dogrula.js` canlıyı **kök ile** karşılaştırır; CI'da deploy adımı yok. | **P1** | [D-doc] §4 |
| 8 | **Güvenlik çalışması canlıya çıkmamış:** dal `main`'in 2 commit önünde ve **uzağa gönderilmemiş** → canlı = 2.28.0. | **P0** | [D] §4.3 |
| 9 | **Kişisel veriler yayında:** gerçek ad-soyad + e-posta (JS + giriş ekranı placeholder'ı + README), yerel Windows kullanıcı adı içeren yol. | **P1** | [D] §3.1–§3.4 |
| 10 | **Ortak sır yayında:** Supabase URL + anon anahtar + **oda kodu** JS içinde; oda kodu tek erişim sırrı. | **P1** | [D] §3.7 |

**En kritik tek cümle:** bu depoda "yayını senkronize et" işlemi, güvenlik açısından **iki yönlü** bir risk taşır — yıkıcı betik mevcut paketi silebilir, mevcut paket ise yayına alınırsa **bilinen parolalı yönetici/uzman hesaplarını** yayınlar.

## §1. R1 — HEAD ve çalışma ağacı karşılaştırması

### 1.1 İki sürümün kimliği

| Özellik | Git HEAD sürümü | Çalışma ağacı sürümü |
|---|---|---|
| Blob / dosya | `7395e17` (`git show HEAD:…`) | `tools/yayin-hazirla.js` (izlenmeyen değişiklik) |
| Satır | **42** | **70** |
| Boyut | **1.472 B** | **2.648 B** |
| Son commit | `a541316` (2.2.0) — betik o tarihten beri değişmedi | commit **edilmemiş** [D] |
| Yıkıcı çağrı | **1** (`fs.rmSync`) | **0** (`fs.rm/unlink/rmdir` = 0) |
| Fail-closed kapı | **yok** | var (satır 22–29) |

### 1.2 İşlem bazlı karşılaştırma

| İşlem | HEAD | Çalışma ağacı | Not |
|---|---|---|---|
| `fs.rmSync` | **var** — satır 38: `fs.rmSync(hedef, { recursive: true, force: true })` | **yok** (yalnız 10. satırdaki yorumda "--force" kelimesi geçer) | Yıkıcı davranış tamamen kaldırılmış [D] |
| `mkdirSync` | satır 39 (`hedef` kökü) + 24/32 (özyinelemeli) | satır **59** (`hedef` kökü) + 46/50 (özyinelemeli) | Aynı işlev; çağrı sırası değişti [D] |
| `copyFileSync` | satır 33 | satır **51** | Tek kopyalama noktası; davranış aynı [D] |
| `renameSync` | yok | yok | Betik hiçbir zaman taşımıyor [D] |
| Dosya üzerine yazma | **Evet** — `rmSync` sonrası hedef boş olduğundan "ezme" görünmez; ama klasör **tamamen silinip yeniden yazılır** | **Hayır** — hedef varsa hiç başlamaz | Asıl fark burada [D] |
| Hedef klasör kontrolü | **yok** | satır **22**: `if (fs.existsSync(hedef))` | Kopyalamadan **önce** [D] |
| Hata durumunda durdurma | yok (hata fırlatırsa süreç durur ama klasör zaten silinmiştir) | satır **28**: `process.exit(1)` — **hiçbir yazma yapılmadan** | Fail-closed [D] |
| Yedekleme | **yok** | **yok** | İkisinde de yedek alınmıyor [D] |
| Zorlama seçeneği | yok | **bilinçli olarak yok** (satır 10–11 yorumu) | `process.argv` hiç okunmuyor [D] |

### 1.3 Soruların yanıtları

**S1 — HEAD sürümünde yayın klasörünü silen kod var mı?**
**Evet [D].** `git show HEAD:tools/yayin-hazirla.js` satır 38: `fs.rmSync(hedef, { recursive: true, force: true });`. `hedef` = `path.join(kok,'yayin')` (satır 18), `kok` = depo kökü (satır 17). Yani depo kökündeki `yayin/` klasörü, içeriğiyle birlikte **koşulsuz** silinir.

**S2 — Çalışma ağacındaki koruma tam olarak hangi satırlarda?**
[D] Üç nokta:
- **Satır 20–29** — kapı: `if (fs.existsSync(hedef))` → `console.error(...)` + `process.exit(1)`. Yorum (satır 20–21) kapının "silme, oluşturma veya kopyalamadan **ÖNCE**" çalıştığını açıkça yazıyor.
- **Satır 56–58** — kaldırılan `rmSync` yerine bırakılan gerekçe yorumu; ardından satır 59 `fs.mkdirSync(hedef,{recursive:true})`.
- **Satır 6–11** — dosya başlığında yazılı politika: klasör varsa hiçbir dosyaya dokunulmaz, elle taşıma gerekir, `--force` yoktur.

Kapı `dosyalar`/`dizinler` tanımlarından ve tüm kopyalama döngülerinden **önce** olduğu için, erken çıkışta dosya sistemi üzerinde **tek bir yazma işlemi bile** gerçekleşmez [D].

**S3 — Koruma değişikliği neden henüz commit edilmemiş?**
[Ç] Depo durumu bunu bir *taslak/deneysel çalışma* olarak gösteriyor:
- `tools/yayin-hazirla.js` **12 değişmiş dosyadan biri**; staged alanı boş.
- Koruma, hiçbir dalda ve hiçbir stash'te yok: `git log --all -S"uretim durduruldu"` **boş**, `git stash list` **boş** [D].
- Dosyanın son commit'i `a541316` (2.2.0) → koruma, 2.29.0 güvenlik çalışmasının **commit edilmemiş kuyruğunda** kalmış [D].
- Dal `main`'in 2 commit önünde ama **uzağa gönderilmemiş** (§4.3) → koruma hiçbir ortamda etkin değil.

Neden commit edilmediği sorusunun kesin yanıtı yalnızca geliştirici kaydındadır; **kanıtlanabilir olan**, korumanın bilinçli olarak README §6.1/§7.2 metinleriyle birlikte (aynı commit edilmemiş kümede) yazıldığıdır [D] — yani yarım kalmış bir "betik + belge" çifti.

**S4 — Koruma kodu başka bir dosyadan veya testten destekleniyor mu?**
**Hayır [D].**
- `test/` ve `tools/` altında `yayin-hazirla` için **tek bir test yok**: arama yalnız `package.json:31`, `README.md:356`, `tools/kontrol.js` içindeki *CI metin* kontrolü ve rapor dosyalarını buluyor.
- `tools/kontrol.js` yayınla ilgili yalnız (a) `index.html`'in referans verdiği dosyalarda CDN/mutlak yol araması, (b) CI iş akışında `yayin-dogrula.js --bekle` metni kontrolü yapıyor — **betiğin kendisini çalıştırmıyor**.
- Yani koruma **tek dosyada, tek yerde, testsiz** duruyor; bir `git checkout` veya `git restore` ile sessizce kaybolabilir.

**S5 — HEAD sürümü çalıştırılırsa mevcut `yayin/` içeriği kaybolabilir mi?**
**Evet, kesin olarak kaybolur [D] — ve bu klasör Git dışı olduğu için geri alınamaz [D].**
Senaryo: `npm run yayin` (= `node tools/yayin-hazirla.js`) → satır 38 `rmSync` **28 dosyayı** (1.260.493 B, bugünkü manifest `13e6886b…d68e`) siler → aynı çalıştırmada kaynak ağaçtan yeniden kopyalar. Kaynak ağaç `yayin/`'den **farklı** olduğu için (18/28 dosya farklı, §3.2) sonuç, **eski paketin birebir kopyası değil** yeni bir paket olur: eski sürüm hiçbir yerde kalmaz. Üstelik kopyalama sırasında kesinti olursa **yarım paket** kalır ve eski paket artık yoktur.

### 1.4 R1 hükmü

| Kriter | Durum |
|---|---|
| Tehlikeli kod HEAD'de mi? | **Evet** [D] |
| Düzeltme commit edilmiş mi? | **Hayır** [D] |
| Düzeltme test edilmiş mi? | **Hayır** — test yok, çalıştırma yok [D] |
| Bugün `npm run yayin` güvenli mi? | **HAYIR** (çalışma ağacında güvenli, ama politika commit edilmediği için her an kaybolabilir ve başka bir klonda yıkıcıdır) |

## §2. R2 — Yayın ağacının yedeklenmesi ve geri dönüş

### 2.1 Mevcut durum ölçümü [D]

| Ölçüm | Değer |
|---|---|
| Dosya sayısı | **28** |
| Toplam boyut | **1.260.493 B** (~1.231 KB) |
| Üst düzey girdiler | `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `README.md`, `assets/` |
| En eski / en yeni değişiklik | **2026-10-28 08:48** / **2026-11-05 14:58** |
| Git'te izlenen dosya | **0** (`git ls-files yayin` boş) |
| Dışlama kuralı | `.gitignore:9` → `yayin/` (`git check-ignore -v` doğruladı) |
| Manifest (SHA-256, 28 dosya) | `13e6886bc8073c062de4d0dc5d8f0d69bba6bc34a98cd14bc7c922789f42d68e` |
| Mevcut yedek kopyası | **YOK** |

Manifest üretim kuralı: her dosya için `sha256␠␠göreli/yol` satırı (`yayin` kökü dâhil, ayırıcı `/`), satırlar **artan** sırada sıralanır, `\n` ile birleştirilir (sonunda satır sonu yok) ve birleşimin SHA-256'sı alınır. Herhangi bir dosya değişirse değer değişir. **Not:** bu manifest *bu raporda* yalnızca kayıt olarak yer alır; hiçbir yedek dosyası oluşturulmadı.

### 2.2 Soruların yanıtları

**S1 — Git tarafından izleniyor mu?** **Hayır [D].** 28 dosyanın hiçbiri izlenmiyor; `git ls-files yayin` = 0. Sonuç: `git checkout`, `git clean -xdf`, `git reset --hard`, dal değiştirme veya yeni klon → `yayin/` **yok olur** ve Git geçmişinde iz kalmaz.

**S2 — `.gitignore` tarafından dışlanıyor mu?** **Evet [D].** `.gitignore:9` deseni `yayin/`; `git check-ignore -v yayin/index.html` → `.gitignore:9:yayin/`. Bu bilinçli bir tercih (README §6.1: "`yayin/` sürüm denetimine alınmaz"), ancak **yedekleme ihtiyacını ortadan kaldırmıyor** — sürüm denetimi ile yedekleme farklı ihtiyaçlardır.

**S3 — Başka bir yedek kopyası var mı?** **Yok [D].** Depo içinde `yayin-yedek*` gibi ikinci bir klasör yok; `isg-siteleri/` üstünde yalnız `_guvenlik-yedek/` var ki içeriği 05.11.2026 tarihli **metin/pat dosyalarıdır**, `yayin/` kopyası değildir (8 dosya: `canli-dogrula-canli.txt`, `git-durum-oncesi.txt`, `izlenmeyen-degisiklikler.patch`, test çıktıları, `canli-davranis-testi.js`). Dolayısıyla `yayin/` için **tek kopya** vardır.

**S4 — Dosyaların son değişiklik zamanları biliniyor mu?** Kayıt altında [D]. Aralık **2026-10-28 08:48 – 2026-11-05 14:58**; bu, paketin 05.11.2026'da üretildiğini ve o tarihten sonra **hiç güncellenmediğini** gösterir.

**S5 — İçerik hash'leri alınmış mı?** Daha önce alınmamıştı; **bu denetimde alındı** ve tek manifest değeri §2.1'de kayıtlı [D]. Dosya bazlı 28 SHA-256 satır satır listelenmedi; manifest değeri geri dönüş doğrulaması için yeterlidir.

**S6 — Güvenli geri dönüş için hangi yöntemler kullanılabilir?** (Öneri — **uygulanmadı**)

| Yöntem | Artı | Eksi |
|---|---|---|
| **A. Yeniden adlandırma** (`yayin` → `yayin-yedek-20261121-<saat>`) | Tek adım, aynı diskte **atomik**, kopyalama yok, geri dönüş tek adım | Yeni ad `.gitignore` kuralına uymaz (§2.3 risk 1) |
| **B. Depo dışına kopyalama** (`…\_guvenlik-yedek\yayin-20261121\`) | Depo işlemlerinden etkilenmez | Kesintide yarım yedek; disk maliyeti |
| **C. Arşiv** (ZIP + yanına manifest) | Tek dosya, taşınabilir, hash ile doğrulanabilir | Arşiv bütünlüğü ayrıca doğrulanmalı |
| **D. Git'e kontrollü alma** (ayrı dal, istisna ile) | Sürüm geçmişi + uzak yedek | **Önerilmez:** içinde bilinen parolalar var (§3) → sır Git geçmişine girer |

En düşük riskli kombinasyon: **B (depo dışı kopya) + C (manifest)**; ardından **A** ile çalışma klasörünü devre dışı bırakma.

**S7 — Klasör yeniden adlandırılacaksa hangi riskler var?**

| # | Risk | Açıklama / azaltım |
|---|---|---|
| 1 | **Yanlışlıkla commit** | `yayin-yedek-…` adı `.gitignore`'daki `yayin/` kuralına **uymaz**. README §7.1 hâlâ `git add .` öneriyor → yedek klasörü (bilinen parolalarla) depoya girebilir. Azaltım: `.gitignore`'a `yayin-yedek*/` eklenmesi (ayrı onay) veya `git add .` yerine açık dosya listesi |
| 2 | **Dosya kilidi** | Windows'ta klasör açık Gezgin/antivirüs/Node tutamacı altındaysa `Move-Item` başarısız olur; yarım durum oluşmaz, işlem durur. Azaltım: önce salt-okunur/tutamak kontrolü |
| 3 | **Yol uzunluğu** | Yeni ad + derin `assets/` yolu 260 karakteri aşarsa taşıma hataları çıkar. Azaltım: kısa ad (`yayin-y1`) |
| 4 | **OneDrive/bulut eşitleme** | `C:\Users\…` altındaki klasör eşitleniyorsa taşıma sırasında kilit/senkron çakışması olabilir |
| 5 | **Betiğin davranışı** | Fail-closed kapı yalnız **`yayin`** adını kontrol eder (`path.join(kok,'yayin')`); yedek farklı ad taşıdığı için üretim **engellenmez** — istenen davranış, ama "yedek varken ikinci paket üretme" koruması yoktur [D] |
| 6 | **Yedek sanılıp yayına alınması** | Eski paket, elle yükleme (Yol B) sırasında yanlışlıkla seçilebilir → **bilinen parolalar yayına gider** (§3.5) |

**S8 — İşlem sırasında kesinti olursa hangi dosyalar kaybolabilir?**
- **Yeniden adlandırma (A):** aynı birim içinde dizin taşıma **atomiktir**; kesinti ya "eski ad" ya "yeni ad" durumunda kalır, dosya kaybı beklenmez [Ç]. Birimler arası taşıma ise kopyala+sil olur → yarım kopya riski.
- **Kopyalama (B/C):** kesintide hedefte **eksik dosya kümesi** oluşur; kaynak bozulmaz ama "yedek var" sanılır. Azaltım: kopya sonunda **manifest karşılaştırması** (28/28 + hash) zorunlu.
- **HEAD betiğiyle üretim:** kesintide **hem eski paket silinmiş hem yeni paket yarım** olur — en kötü senaryo (§1.3 S5).

### 2.3 R2 hükmü

| Kriter | Durum |
|---|---|
| Yedek var mı? | **YOK** [D] |
| Geri dönüş mümkün mü? | **HAYIR** — Git dışı + tek kopya [D] |
| Bütünlük ölçütü var mı? | Bu raporla **evet** (manifest) [D] |
| R2 kapanış koşulu | Depo dışı kopya + manifest doğrulaması + `.gitignore` istisnası kararı (**K2**) |

## §3. R3 — Hassas veri maruziyeti (yeniden doğrulama)

Tüm değerler maskelenerek doğrulandı; aşağıda yalnızca **tür + konum + değerlendirme** var.

### 3.1 Doğrulanan dört bulgu

| # | Bulgu (H.9/K6-A0) | Doğrulama | Durum |
|---|---|---|---|
| F1 | `README.md:1040` yerel Windows yolu | [D] Satır aynen duruyor: `cd C:\Users\<KULLANICI>\...\isg-takip-merkezi`. **Kullanıcı adı** açıkta. Ayrıca `yayin/README.md:758` aynı yolu taşıyor. | **Doğrulandı** |
| F2 | `README.md:2248` e-posta adresi | [D] Değişiklik günlüğü satırı: "Yönetici hesabı `<EPOSTA>` → `<EPOSTA>`". Kök `README.md`'de toplam **4** eşleşme, `yayin/README.md`'de **5** eşleşme. | **Doğrulandı** |
| F3 | `assets/js/varsayilan-veri.js:59` e-posta | [D] `adSoyad: '<AD SOYAD>'`, `eposta: '<EPOSTA>'`, **`sifre: ''`**, `ilkKurulum: true`. 2.28.0 (R0) ile parola kaldırılmış; **kimlik bilgisi (ad + e-posta) kalmış**. | **Doğrulandı (kısmen giderilmiş)** |
| F4 | `yayin/assets/js/varsayilan-veri.js:32` parola benzeri değer | [D] `sifre: '<4 HANELİ>'` — **düz metin**, `ilkKurulum` alanı **yok**. Bu dosya `d0e919b` (05.11.2026) blob'u ile birebir aynı. | **Doğrulandı** |

### 3.2 Yayın ağacının sürüm kimliği (yeni kanıt) [D]

| Karşılaştırma | Sonuç |
|---|---|
| `yayin/` ↔ commit `d0e919b` (05.11.2026) | **20/28 dosya birebir aynı**, 8 dosya farklı (`404.html`, `assets/css/style.css`, `assets/js/bicim.js`, `depo.js`, `plan-toplu.js`, `sayfalar-kayit.js`, `uygulama.js`, `index.html`) |
| `yayin/` ↔ bugünkü kök | **10/28 aynı, 18/28 farklı**, 0 eksik |
| `yayin/index.html` içindeki `varsayilan-veri.js?v=` damgası | `239b83b7` |
| Bugünkü kök `varsayilan-veri.js` damgası | `e2eb6760` |
| `239b83b7` hangi sürüme ait? | **`d0e919b`** (05.11.2026) — yani `yayin/` o günkü sürümün kopyası |

Sonuç: `yayin/` **güncel bir paket değil**, 05.11.2026 sürümünün (kısmen güncellenmiş) kopyasıdır. İçindeki güvenlik davranışı 2.28.0/2.29.0 düzeltmelerini **içermez**.

### 3.3 F1 — Yerel Windows yolu gerçek kişisel bilgi mi?

**Evet [D].** Yol, `C:\Users\<KULLANICI ADI>` biçiminde **Windows hesap adını** (kişi adı) içeriyor. Etkisi:
- Kimlik ifşası: ad + makine düzeni (düşük-orta şiddet),
- Saldırgan için hedefleme bilgisi (kullanıcı adı ↔ e-posta eşleşmesi F2 ile birleşir),
- Profesyonel görünüm açısından da kusur (kurumsal belgede kişisel makine yolu).

Maruziyet: `README.md` GitHub Pages'te **düz metin** olarak servis edilir (`.nojekyll` var; Markdown işlenmez, ham dosya sunulur) → yol **canlıda erişilebilir** [Ç].

### 3.4 F2/F3 — E-posta gerçek kişisel veri mi, örnek mi?

**Gerçek kişisel veri [D].** Gerekçeler:
1. Aynı e-posta, **yönetici hesabının gerçek giriş kimliği** olarak kullanılıyor (`giris.js` ile `kullaniciEpostaBul` üzerinden oturum açılıyor) — örnek/`ornek.com` değil.
2. Kişi adı + soyadı gerçek (`adSoyad` alanı), e-posta da aynı kişiye ait.
3. Aynı e-posta **giriş ekranı placeholder'ında** kullanılıyor: `index.html:386` ve `assets/js/giris.js:195` → sadece kaynakta değil, **arayüzde herkese görünür** [D].
4. README değişiklik günlüğünde 4–5 kez tekrar ediyor [D].

Değerlendirme: **KVKK açısından kimlik verisi**; yayında olması "hukuki dayanak" gerektirir. Örnek veri değildir, bu nedenle "zararsız" kabul edilemez.

### 3.5 F4 — 4 haneli değer gerçek bir hesabın parolası mı?

**Evet — o paket yüklendiği her cihazda çalışan bir yönetici parolasıdır [D].** Zincir:

| Adım | Kanıt |
|---|---|
| 1. Hesap tohumlanıyor | `yayin/assets/js/varsayilan-veri.js:30-35` → `ISG.YONETICI_HESAP()` gerçek ad + gerçek e-posta + **düz metin parola** döndürür |
| 2. Boş depoda otomatik ekleniyor | `yayin/assets/js/depo.js:759-763` → `kullanicilar` boşsa `ISG.YONETICI_HESAP()` yazılır ("örnek hesaplar değil, yalnızca gerçek yönetici hesabı") |
| 3. Girişte düz metin karşılaştırma | `yayin/assets/js/giris.js:44` → `String(kullanici.sifre) !== String(sifre)` → eşitse oturum açılır |
| 4. "İlk kurulum" kapısı **yok** | Bu sürümde `ilkKurulum` alanı ve `ilkKurulumMu()` kontrolü yok → hesap doğrudan kullanılabilir |

Yani: paket yayına alınırsa, siteyi açan **herkes** yönetici e-postasını (arayüzde placeholder olarak da görünür) ve 4 haneli parolayı JS'ten okuyup **yönetici olarak giriş yapabilir**. Bu "demo parola" değil, **bilinen kimlik bilgisi (known credential)** durumudur — P0.

**S4 (görev sorusu) — Bu değer uygulama girişinde gerçekten kullanılıyor mu?** **Evet [D]** — adım 3'teki karşılaştırma doğrudan bu alanı okur; arada hash/doğrulama katmanı yoktur.

**S5 — Varsayılan kullanıcı otomatik oluşturuluyor mu?** **Evet [D]** — adım 2. `depo.js` göç kodu her boş depoda çalıştığı için, kullanıcı hesabı sildiğinde **yeniden oluşur**.

### 3.6 Yayın ağacında ikinci sabit hesap — yeni P0 bulgu [D]

`yayin/assets/js/depo.js:765-771` (05.11.2026 sürümü) yönetici hesabının **yanına** ikinci bir hesap ekliyor:

| Alan | Değer (maskeli) |
|---|---|
| `id` | `u2` |
| `adSoyad` | gerçek ad-soyad (kişi) |
| `eposta` | gerçek e-posta |
| `sifre` | **düz metin, 4 haneli** |
| `rol` | **`yetkili`** (saha yetkilisi — operasyonel yetki) |
| `aktif` | `true` |

Kod yorumu bunu "her cihazda yerel olarak olsun, bulut senkronizasyonu kapalıysa bile giriş yapılabilsin" diye gerekçelendiriyor — yani **kasıtlı bir arka kapı**. Güncel kaynakta blok **kaldırılmış** (2.28.0 / `0cadcdc`), ancak:
- **`yayin/` hâlâ taşıyor** [D],
- güncel kaynakta geriye **yorum** kalmış: `assets/js/depo.js:1634` — bu yorumda **hem e-posta hem 4 haneli parola düz metin** duruyor [D].

`depo.js:1634` yorumu **canlı kökte** olduğu için bugün yayında **hesap yok ama eski kimlik bilgisi çifti açık metin** olarak okunabilir. Bu, parolanın başka yerlerde (eski cihazlar, bulut kaydı) hâlâ geçerli olma ihtimaliyle birleşince **koşullu P0** risk üretir.

### 3.7 S6 — Yayınlanan JavaScript üzerinden kimlik/parola elde edilebilir mi?

| Veri türü | Kök (canlı) | `yayin/` (eski) |
|---|---|---|
| Yönetici adı + e-postası | **Var** [D] (`varsayilan-veri.js:59`, arayüz placeholder'ı) | **Var** [D] |
| Yönetici parolası | **Yok** (`sifre: ''`) | **Var** — 4 haneli düz metin [D] |
| İkinci hesap (yetkili) parolası | **Yok** — hesap yok | **Var** — düz metin, otomatik eklenir [D] |
| Eski parola izi | **Var** — `depo.js:1634` yorumu [D] | **Var** — canlı kod [D] |
| Supabase URL + anon anahtar + **oda kodu** | **Var** [D] (`bulut-kimlik.js:34,37,40`) | **Var** [D] |
| Gerçek sağlık verisi | Yok (yalnız kod/şema) | Yok |
| `service_role` / `sb_secret_` anahtarı | **Yok** — yalnız uyarı yorumları [D] | **Yok** [D] |

Ek not: `bulut-kimlik.js` içindeki **anon anahtar** Supabase tasarımı gereği kamusaldır; ancak **oda kodu** ortak sırdır ve aynı dosyada açıkta olduğu için, RLS `anon` rolüne yazma izni verdiği sürece **anahtarı + kodu okuyan herkes** paylaşılan kaydı okuyup değiştirebilir (H.9 ana bulgusu; burada yalnız **maruziyet envanteri** açısından kayda geçirildi).

### 3.8 S7 — Bu dosyalar gerçekten canlı web kökünden sunuluyor mu?

| Dosya | Sunuluyor mu? | Kanıt |
|---|---|---|
| `index.html`, `404.html`, `manifest.webmanifest`, `assets/**`, `README.md` (kök) | **Evet [Ç→D-doc]** | Pages kaynağı `main` / `(root)` (README §7.3); `yayin-dogrula.js` canlıyı **kök** ile karşılaştırır; CI bu doğrulamayı çalıştırır |
| `yayin/**` | **Doğrudan sunulmuyor [Ç]** — yalnız elle yükleme (Yol B) senaryosunda | `yayin/` Git dışı; Pages kökü depo kökü |

**Kritik ayrım:** canlı kökte `sifre: ''` vardır (parola yok), ama **ad + e-posta + oda kodu + eski parola yorumu** vardır. `yayin/` yayına alınırsa **parolalar da** yayına girer. Canlı içeriğin birebir doğrulanması HTTP isteği gerektirir → **[E]** (§4.6).

### 3.9 S8 — Gerçek bir hesap parolası olma ihtimali varsa hangi önlemler gerekir?

| # | Önlem | Gerekçe |
|---|---|---|
| 1 | **Yayın paketini yayına alma** (K3 tamamlanana kadar) | Paket iki bilinen parola taşıyor (§3.5, §3.6) |
| 2 | **Parola alanını kaynaktan tamamen kaldırma** (yalnız `''` bırakma) + yorumdaki kimlik bilgisini silme | `depo.js:1634` çifti hâlâ açık ediyor |
| 3 | **Eski cihazlarda parola sıfırlama** | Yerel `localStorage` düz metin parolayı korur; 4 haneli değer geçerli kalabilir |
| 4 | **Bulut kaydının denetimi** | `main`'deki `bulut.js` parolayı **gönderiyor** (§3.10) → paylaşılan JSONB'de düz metin parola olabilir **[E]** |
| 5 | **Oda kodunun yenilenmesi** | Kod + anon anahtar kamusal → RLS düzeltilene kadar yazma erişimi |
| 6 | **Kullanıcıya ayrı müdahale kararı sunulması** | Bu rapor kapsamı dışında işlem gerektirir (görev §5) |

### 3.10 Canlı sürümde (main/2.28.0) düz metin parola akışı — P0 [D]

| Kanıt | Bulgu |
|---|---|
| `main:assets/js/bulut.js` içinde `sifre` ayıklayan kod **yok** (`alan !== 'sifre'` eşleşmesi = 0); gövde `ISG.depo.al()` çıktısından üretiliyor | Kullanıcı kayıtları **parola alanıyla birlikte** paylaşılan JSONB'ye yazılır |
| `yayin/assets/js/bulut.js:372` (`var govde = ISG.depo.al();`) aynı davranışı doğrular | Eski pakette de aynı |
| Güncel çalışma ağacı `assets/js/bulut.js:1020-1025` + `bulut-kimlik.js:56` (`sifreAktarimi: false`) | Düzeltme **yalnız 2.29.0 dalında** |
| `main:assets/js/giris.js:128,263` → `Y.korunmasiz('sifreGuncelle')`; `:213 kodGonder`, `:259 sifreSifirla` | Canlıda istemci taraflı parola sıfırlama akışı **açık** |
| `main:assets/js/bulut.js:398` → `resolution=merge-duplicates` | Yazma çakışmasında **körlemesine ezme** |

Sonuç: canlı site (kök `main` ise) **parolaları buluta yazıyor** ve istemci taraflı sıfırlama sunuyor. Paylaşılan kayıtta hangi parolaların bulunduğu **ölçülmedi [E]** — bu, K3/K4 kapanmadan yayın kararı verilmesini engelleyen ikinci P0'dır.

## §4. R9/E1 — Gerçek yayın kaynağının doğrulanması

### 4.1 İncelenen yapılandırma dosyaları

| Dosya | İçerik / bulgu | Kanıt |
|---|---|---|
| `package.json` | `homepage` = `https://<kullanıcı>.github.io/isg-takip-merkezi/`; `yayin` → `tools/yayin-hazirla.js`, `yayin:dogrula` → `tools/yayin-dogrula.js` | [D] `package.json:6,31,35` |
| `.github/workflows/kontrol.yml` | 2 iş: `test` (damga denetimi + `npm test`), `canli` (`node tools/yayin-dogrula.js --bekle 300`). **Deploy/upload adımı YOK** (`actions/deploy-pages` yok, `permissions: pages` yok) | [D] `kontrol.yml:1-34` |
| `README.md` §7.3 | "Source: **Deploy from a branch** — Branch: **`main` / (root)**" | [D] `README.md:1077-1083` |
| `README.md` §7.1 | `git add` + `commit` → `post-commit` kancası `origin/main`'e **otomatik push** | [D] `README.md:1048-1051` |
| `README.md` §7.2 (Yol B) | `yayin/` içeriğini **elle** GitHub'a yükleme | [D] `README.md:1062-1075` |
| `README.md` §6.1 / §6.3 | `npm run yayin` yalnız **yeni paket** için; klasör varsa durur | [D] `README.md:558-572, 682-686` |
| `tools/yayin-dogrula.js` | `kok = path.resolve(__dirname,'..')`; canlı `index.html`'i indirir, **kök** dosyalarının SHA-1 ön ekini karşılaştırır; `yayin/` referans edilmez | [D] `yayin-dogrula.js:16,38-57,73-107` |
| `tools/yayin-hazirla.js` | `yayin/` üretir; yayına alma yapmaz | [D] §1 |
| Vercel yapılandırması | `vercel.json` / `.vercel` **yok** | [D] dosya sistemi |
| `docs/` klasörü | **yok** | [D] dosya sistemi |
| Pages yardımcı dosyaları | Kökte `404.html`, `.nojekyll`, `manifest.webmanifest` **var** (branch-root yayınıyla tutarlı) | [D] |

### 4.2 Soruların yanıtları

**S1 — Hangi branch üzerinden yayınlanıyor?** Belgelere göre **`main`** [D-doc] (`README.md:1082`). Gerçek GitHub ayarı bu görevde **görüntülenmedi** → [E].

**S2 — Yayın kaynağı depo kökü mü, `/docs` mu?** **Depo kökü (`/(root)`)** [D-doc]. `docs/` yok; `404.html` + `.nojekyll` kökte; `yayin-dogrula.js` kökü esas alıyor.

**S3 — Workflow hangi klasörü deploy ediyor?** **Hiçbirini [D].** `kontrol.yml` yalnız test + canlı doğrulama yapıyor; `upload-pages-artifact`/`deploy-pages` yok. Yani CI **yayınlamıyor**; yayınlama GitHub'ın "branch → Pages" mekanizmasıyla **push üzerinden** oluyor.

**S4 — Vercel farklı bir kök kullanıyor mu?** **Vercel yapılandırması yok [D].** Ne `vercel.json`, ne `.vercel/`, ne README'de talimat var. İkinci bir yayın kaynağı **kanıtlanmadı**; varsa [E].

**S5 — `yayin/` gerçekten yayın akışında kullanılıyor mu?** **Yol A'da hayır; yalnız Yol B'de [D-doc].** `yayin/` Git dışı olduğu için `main` push'uyla yayına **girmez**; yalnızca kullanıcı içeriği elle yüklerse kullanılır. Paketin üretildiğine dair iz var (mtime 05.11.2026) ama **yüklenip yüklenmediği** kanıtlanamaz [E].

**S6 — `yayin-dogrula.js` hangi klasörü karşılaştırıyor?** **Depo kökünü** [D] (`kok = ..`; `varliklar('index.html')` kökteki dosyayı okur; her varlık `path.resolve(kok, yol)`). `yayin/` ile **hiç** karşılaştırma yapmaz — "yayın paketi doğru mu" sorusunu **yanıtlamaz**.

**S7 — Kaynak ile canlı arasında hangi dosyalar farklı?** Canlıya istek atılmadı → tam liste **[E]**. İki dolaylı ölçüm:

| Ölçüm | Sonuç |
|---|---|
| `yayin/` ↔ kök | 10 aynı / **18 farklı** / 0 eksik (§3.2) |
| Kayıtlı eski canlı doğrulama (`_guvenlik-yedek/canli-dogrula-canli.txt`, v2.19.0, 05.11.2026) | Canlı, `varsayilan-veri.js` için **`v=239b83b7`** sunuyordu = `d0e919b` (05.11.2026) sürümü [D] |

05.11.2026'da canlı içerik, kök `main`'in o günkü hâliyle **uyumluydu** (Yol A ile tutarlı). Bu kayıt `yayin/`'in yüklendiğini **kanıtlamaz** — aynı damga `yayin/` içinde de var.

**S8 — Hangi farklılıklar canlıyı etkiler?** `yayin/` yayına alınırsa davranışı değiştiren dosyalar:

| Dosya | Etki |
|---|---|
| `assets/js/varsayilan-veri.js` | Yönetici **parolası geri gelir** (bilinen kimlik bilgisi) |
| `assets/js/depo.js` | **İkinci sabit hesap** (yetkili) geri gelir; ilk kurulum/göç mantığı eski |
| `assets/js/giris.js` | Düz metin karşılaştırma, "Şifre hatalı" ayrımı (hesap numaralandırma), istemci taraflı sıfırlama |
| `assets/js/bulut.js` | `merge-duplicates` ile körlemesine ezme; parola ayıklama yok |
| `assets/js/bulut-kimlik.js` | `sifreAktarimi` kapısı **yok** → parola paylaşılan gövdeye gider |
| `assets/js/yetki.js` | Yetki/rol kurallarının eski sürümü |
| `index.html` | Eski `?v=` damgaları + eski placeholder'lar |
| `uygulama.js`, `sayfalar*.js`, `saglik-*.js`, `bicim.js`, `plan-toplu.js`, `style.css`, `404.html`, `README.md` | İşlevsel/görsel geri gitme; güvenlik açısından nötr ama **sürüm tutarsızlığı** |

### 4.3 Neden "yayını senkronize et" canlıyı düzeltmez? [D]

Kanıtlanan zincir:
1. Canlı = kök `main` (§4.2 S2).
2. Güvenlik düzeltmeleri `calisma/b3-guvenlik` dalında, **`main`'in 2 commit önünde** (`a85964e`, `5ec6fd0`) [D].
3. Bu dal **uzağa gönderilmemiş**: `origin/calisma/b3-guvenlik` **yok** (`fatal: ambiguous argument`) [D]; `main` = `origin/main` = `origin/HEAD` = `99ed617` [D].
4. `post-commit` kancası yalnız commit'te push eder → **commit edilmemiş 12 değişiklik** hiçbir yere gitmiyor [D-doc].
5. `npm run yayin` yalnız yerel `yayin/` üretir; **yayına alma yapmaz** [D].

Sonuç: (a) `yayin/` güncellense bile canlı **değişmez**; (b) canlıyı düzeltmenin yolu **commit + push**'tur; (c) mevcut `yayin/` paketi yayına alınırsa canlı **güvenlik açısından geriye gider**.

### 4.4 E1 boşluğu (kabul edilen eksik kanıt)

| # | Eksik | Nasıl kapanır |
|---|---|---|
| E1-a | GitHub Pages ayarının gerçekten `main`/`(root)` olduğu | GitHub → Settings → Pages ekran görüntüsü (kullanıcı) |
| E1-b | Canlının bugün hangi sürümü sunduğu | `npm run yayin:dogrula` (HTTP GET; **yazma yapmaz**) — onay gerektirir |
| E1-c | `yayin/` içeriğinin daha önce elle yüklenip yüklenmediği | Uzak depoda `yayin/` blob'larıyla eşleşen dosya var mı taraması |
| E1-d | Paylaşılan Supabase kaydında düz metin parola bulunup bulunmadığı | SQL/panel incelemesi — **ayrı görev**, bu raporda yasak |

## §5. Hassas içerik için yayın envanteri

Değerler maskeli; "Maruziyet" sütunu değerin **canlıya çıkma** durumunu anlatır.

| # | Dosya:satır | Veri türü | Maruziyet | Değerlendirme |
|---|---|---|---|---|
| 1 | `README.md:1040`, `yayin/README.md:758` | Yerel Windows yolu (kullanıcı adı) | **Canlı kökte** (ham `.md` sunulur) | Kişisel tanımlayıcı; K3 |
| 2 | `README.md` (4 satır; biri `:2248`) | E-posta (gerçek kişi) | **Canlı kökte** | KVKK kimlik verisi; K3 |
| 3 | `yayin/README.md` (5 satır) | E-posta (gerçek kişi) | Yalnız Yol B'de | K3 |
| 4 | `assets/js/varsayilan-veri.js:59` | Ad-soyad + e-posta (yönetici kimliği) | **Canlı kökte** | Kimlik ifşası; parola **yok** |
| 5 | `index.html:386`, `assets/js/giris.js:195` | E-posta (arayüz placeholder) | **Canlı kökte** | Her ziyaretçiye görünür |
| 6 | `yayin/assets/js/varsayilan-veri.js:32` | **Varsayılan parola (düz metin)** | Yalnız Yol B'de | **P0** — bilinen kimlik bilgisi |
| 7 | `yayin/assets/js/depo.js:765-771` | Sabit hesap: ad + e-posta + **parola** + `yetkili` rol | Yalnız Yol B'de | **P0** — kasıtlı arka kapı |
| 8 | `assets/js/depo.js:1634` | Yorumda e-posta + eski parola | **Canlı kökte** | Eski kimlik bilgisi ifşası; P1 |
| 9 | `assets/js/bulut-kimlik.js:34,37,40` | Supabase URL + anon anahtar + **oda kodu** | **Canlı kökte** | Anon anahtar kamusal; **oda kodu ortak sır** → P1 |
| 10 | `assets/js/bulut-kimlik.js:56` | `sifreAktarimi: false` | **Canlı kökte** | Koruyucu (düzeltme) |
| 11 | `yayin/assets/js/bulut-kimlik.js` | `sifreAktarimi` **yok** | Yalnız Yol B'de | Parola paylaşımı **açık** |
| 12 | `index.html:1224-1240` + `assets/js/**` | `?v=` damgaları (içerik özeti) | **Canlı kökte** | Sır değil |
| 13 | `manifest.webmanifest`, `assets/img/*` | Uygulama meta/simge | **Canlı kökte** | Sır değil |
| 14 | `assets/js/saglik-*.js` | Sağlık **şeması** (kod) | **Canlı kökte** | Veri değil; şema ifşası düşük |
| 15 | `tools/demo-veri.js` | Demo/tanıtım verisi üreticisi | **Yayında değil** (`tools/` pakete girmez) | Düşük |
| 16 | `supabase/migrations/**`, `test/**` | SQL/test dosyaları | **Yayında değil** | Düşük (depo public ise ayrı konu) |
| 17 | `_guvenlik-yedek/**` | Test çıktıları, patch | **Yayında değil** (depo dışı) | Düşük |

**Tarama sonucu [D]:** `service_role` ve `sb_secret_` için yalnız **uyarı yorumları** bulundu (anahtar değeri yok). `eyJ` ile başlayan tek gerçek JWT, `bulut-kimlik.js` içindeki **anon** anahtardır. Yayın ağacında ve kökte **gerçek sağlık verisi**, müşteri listesi, TCKN vb. **bulunmadı**.

## §6. Güvenli senkronizasyon tasarımı (yalnız tasarım — uygulanmadı)

Amaç: yayın paketi üretimini **tekrar çalıştırılabilir**, **geri alınabilir** ve **sır sızdırmaz** hâle getirmek; hiçbir adımda mevcut `yayin/` yok edilmemeli.

### 6.1 Gereksinim → tasarım karşılığı

| # | Gereksinim | Tasarım |
|---|---|---|
| G1 | Yıkıcı `rmSync` olmamalı | `fs.rm*` **hiç kullanılmaz**; silme yetkisi betikte yoktur (bugünkü çalışma ağacı doğru yönde) |
| G2 | Var olan yayın ağacı otomatik silinmemeli | Betik yalnız `yayin-gecici-<zaman>/` üretir; `yayin/` varsa **hiç başlamaz** (bugünkü kapı korunur) |
| G3 | Yeni çıktı ayrı geçici dizinde hazırlanmalı | `yayin-gecici-YYYYMMDD-HHmmss/` → tüm kopyalama buraya; hata/kesinti hâlinde `yayin/` **hiç etkilenmez** |
| G4 | Dosya listesi açık whitelist | Bugünkü `dosyalar[]` + `dizinler[]` korunur; **ek olarak** her hedef yol `path.relative` ile kök altında mı diye doğrulanır (dizin kaçışı engellenir). `.git`, `node_modules`, `test`, `tools`, `supabase`, `*.lnk`, `*.csv` **asla** kopyalanmaz |
| G5 | Hassas veri kontrolü | Kopyalama **sonrası** üretilen ağaçta desen taraması: `eyJ…`, boş olmayan `sifre:` değeri, `C:\Users\`, e-posta, `service_role`, `sb_secret_`, 11 haneli TCKN benzeri dizi. **Eşleşme varsa paket "HATALI" işaretlenir ve yayın onayı istenmez** |
| G6 | Dosya sayısı + hash karşılaştırması | Manifest üretimi (yol + SHA-256) + beklenen sayı (bugün **28**); kök↔paket karşılaştırmasında **0 fark** beklenir. `yayin-dogrula.js` ise **canlı ↔ kök** doğrulaması için ayrı kalır |
| G7 | Önceki paket geri alınabilir | Devir teslim **iki adımlı ve atomik**: `yayin/` → `arsiv/yayin-<zaman>/` (rename), `yayin-gecici-…/` → `yayin/` (rename). Arada hata olursa eski paket **bozulmadan** arşivde durur |
| G8 | Yarıda kesilmede mevcut yayın korunur | Kesinti noktaları: (i) geçici dizin hazırlığı → `yayin/` dokunulmamış; (ii) arşiv rename sonrası → `arsiv/` içinde tam paket var; (iii) yeni paket rename sırasında → NTFS atomik |
| G9 | Kullanıcı onayı olmadan yayınlama yok | Betik **hiçbir koşulda** push/deploy/HTTP yapmaz. Yayına alma ayrı, elle, onaylı adımdır; `--onayla` benzeri bayrak bile eklenmemeli |
| G10 | Sır taşımama | `README.md` bilinçli olarak pakete girer (README §7.2) → README'deki kişisel veriler temizlenmeden paket üretilmemeli (G5 bunu yakalar) |

### 6.2 Önerilen çıktı sözleşmesi

```
yayin-gecici-<zaman>/   → üretim (geçici)
arsiv/yayin-<zaman>/    → önceki paket (geri dönüş)
yayin/                  → yayına hazır paket (yalnız atomik rename ile oluşur)
```

Konsol çıktısı en az: `dosya sayısı`, `toplam bayt`, `manifest SHA-256`, `hassas desen bulgu sayısı`, `kök↔paket fark sayısı`, `arşiv yolu`.

### 6.3 Tasarımın mevcut durumla farkı

| Konu | Bugünkü çalışma ağacı | Önerilen |
|---|---|---|
| Geçici dizin | yok (doğrudan `yayin/`) | var |
| Arşiv / geri dönüş | yok | var (`arsiv/`) |
| Hassas veri taraması | yok | var (fail-closed) |
| Manifest / hash raporu | yok | var |
| Whitelist kaçış kontrolü | kısmi (yalnız liste) | tam (`path.relative` + yasak dizinler) |
| Onay kapısı | yok (betik zaten yayınlamıyor) | korunur, genişletilir |

### 6.4 Uygulama sırası (ayrı onaylarla)

| Adım | İçerik | Ön koşul |
|---|---|---|
| 1 | K1: mevcut fail-closed korumanın commit edilmesi + regresyon testi (`test/yayin_hazirla_test.js`: hedef varsa `exit 1` ve **hiç dosya değişmemesi**) | Kullanıcı onayı |
| 2 | K2: `yayin/` depo dışı yedek + manifest | K1 |
| 3 | K3: hassas veri temizliği (kaynak + README + yayın ağacı) | K2 |
| 4 | G3–G8 tasarımının koda dönüşmesi (geçici dizin, arşiv, tarama, manifest) | K3 |
| 5 | K4: yayın kaynağının canlı doğrulaması (`yayin:dogrula` + Pages ayarı kanıtı) | Kullanıcı onayı |
| 6 | K5: üretim sonrası doğrulama (28/28 + hash + canlı damga) | 1–5 |

## §7. Kabul ve karar tablosu

### 7.1 Bulgu bazlı sonuçlar

| Kimlik | Kanıt | Durum | Risk | Eksik | Önerilen işlem | Onay |
|---|---|---|---|---|---|---|
| **R1** — HEAD'de yıkıcı işlem | [D] HEAD:38 `fs.rmSync`; çalışma ağacında yok; hiçbir dalda düzeltme yok | **AÇIK** | Mevcut `yayin/` tek komutla yok edilir; Git dışı olduğu için geri dönüş yok | — | K1'i uygula (commit + test) | **Gerekli** |
| **R2** — Yedekleme/geri dönüş | [D] 28 dosya, 0 izlenen, yedek yok, manifest alındı | **AÇIK** | Kayıpta paket yeniden üretilemez (kaynak değişmiş) | Yedek konumu tercihi | K2: depo dışı kopya + manifest doğrulaması | **Gerekli** |
| **R3** — Hassas veri maruziyeti | [D] §3.1–§3.10 | **AÇIK (P0 dâhil)** | Bilinen parolalar, yönetici kimliği, oda kodu, eski parola yorumu | DB'de parola var mı [E] | K3: temizlik + oda kodu rotasyonu + eski cihaz parola sıfırlama | **Gerekli (acil)** |
| **R9/E1** — Gerçek yayın kaynağı | [D-doc] Pages `main`/`(root)`; CI'da deploy yok; `yayin-dogrula` kökü karşılaştırıyor | **KISMEN KAPALI** | `yayin/`'i "canlı" sanıp yanlış müdahale; canlının sürümü bilinmiyor | E1-a/b/c/d | K4: `yayin:dogrula` + Pages ekran görüntüsü | **Gerekli** |

### 7.2 Karar maddeleri (K1–K5)

| Kimlik | Açıklama | Kanıt | Durum | Risk | Eksik | Öneri | Onay |
|---|---|---|---|---|---|---|---|
| **K1** | Fail-closed korumanın **kalıcı** hâle gelmesi | [D] `tools/yayin-hazirla.js:20-29` (yalnız çalışma ağacında); test yok; `git log --all -S` boş | **BEKLİYOR** | Koruma sessizce kaybolur; başka klonda yıkıcı sürüm çalışır | Test + commit/push kararı | (a) mevcut dosyayı commit et, (b) `test/yayin_hazirla_test.js` ekle (hedef varsa `exit 1` + **hash/mtime değişmemesi**), (c) `npm test` zincirine bağla | **Gerekli** |
| **K2** | `yayin/` ağacının yedeklenmesi | [D] §2 | **BEKLİYOR** | Tek kopya; kayıp geri döndürülemez | Yedek konumu | Depo dışına kopya + manifest (`13e6886b…d68e`) + hash doğrulaması | **Gerekli** |
| **K3** | Hassas içeriğin temizlenmesi | [D] §3, §5 | **BEKLİYOR** | P0: bilinen parolalar, arka kapı hesabı, oda kodu | Kapsam kararı; eski cihaz/DB müdahalesi | Parola alanlarını **tamamen** kaldır; `depo.js:1634` yorumunu temizle; README'deki yol/e-postayı maskele; `yayin/` paketini **yayına alma**; oda kodu rotasyonu | **Gerekli** |
| **K4** | Yayın kaynağının doğrulanması | [D-doc] §4 | **KISMEN** | Yanlış kaynağa müdahale; "yayınladım" yanılsaması | Pages ayarı + canlı sürüm | `npm run yayin:dogrula` (salt okuma) + Settings→Pages ekran görüntüsü; sonucu kayda geçir | **Gerekli** |
| **K5** | Üretim sonrası doğrulama | [D] araç var (`yayin-dogrula.js`), `npm test` zincirinde **değil** | **BEKLİYOR** | Sessiz bayat yayın | — | Üretim sonrası 28/28 dosya + hash + `?v=` damga eşleşmesi + `yayin:dogrula` çıkış kodu 0 | **Gerekli** |

### 7.3 Karar özeti

| Soru | Yanıt |
|---|---|
| Yayın senkronizasyonuna onay verilebilir mi? | **HAYIR** |
| Hangi koşullar sağlanırsa verilebilir? | K1 + K2 + K3 tamamlanmış, K4 ile kaynak doğrulanmış, K5 ile üretim sonrası fark **0** |
| Hangi işlem **asla** bu raporla yapılmaz? | `yayin/`'in silinmesi, HEAD betiğinin çalıştırılması, paketin yayına alınması, commit/push, DB/SQL işlemi |

## §8. Son kontrol — başlangıç/bitiş Git durumu

| Ölçüt | Başlangıç | Bitiş | Fark |
|---|---|---|---|
| Dal / HEAD | `calisma/b3-guvenlik` / `5ec6fd0` | aynı | **0** |
| Staged dosya | 0 | 0 | **0** |
| Unstaged (izlenen) | 12 | 12 | **0** |
| İzlenmeyen dosya | 8 | **9** | **+1 → yalnız bu rapor** |
| Kaynak dosya değişikliği | — | — | **0** |
| Yayın (`yayin/`) değişikliği | 28 dosya / `13e6886b…d68e` | aynı 28 dosya | **0** |
| Migration değişikliği | — | — | **0** |
| Git yazma işlemi (commit/push/merge/checkout/stash) | — | — | **0** |
| Supabase bağlantısı | — | — | **0** |
| SQL çalıştırma | — | — | **0** |
| API/HTTP isteği | — | — | **0** |
| Yayın/paket üretimi, deploy | — | — | **0** |
| Dosya kopyalama/taşınma/silme | — | — | **0** |

İzlenmeyen 8 dosya (başlangıç): `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql`, `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md`, `test/H-9-GECE-GUVENLIK-DENETIM-RAPORU.md`, `test/H-9-K6-A0-YAYIN-SENKRONIZASYON-INCELEMESI.md`, `test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md`, `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md`, `test/Resimler.lnk`, `test/pg-sonuc-20261118-1235.csv`. Bitişte bunlara **yalnız bu rapor** eklendi.

## §9. Sonuç

### 9.1 Durum: **TAMAMLANDI** (canlı doğrulama kalemleri [E] olarak açık)

- R1, R2, R3, R9/E1 incelendi; her soru yanıtlandı.
- Hassas değerler **raporda açık yazılmadı**; yalnız konum/tür/değerlendirme kaydedildi.
- Tek izinli dosya oluşturuldu; başka hiçbir değişiklik yapılmadı.
- Canlı site/DB/GitHub ayarı doğrulanmadı → E1-a…d.

### 9.2 Yayın senkronizasyonu için hüküm

> **GÜVENLİ ONAY VERİLEMEZ.**
>
> Üç bağımsız neden:
> 1. **Yıkıcı sürüm hâlâ HEAD'de** (K1 yok): `npm run yayin` bir klonda mevcut paketi yok eder.
> 2. **Yedek ve geri dönüş yok** (K2 yok): kayıp kalıcıdır.
> 3. **Paket, yayına alınması güvenlik gerilemesi olan eski bir sürüm** (K3 yok): iki bilinen parola + otomatik `yetkili` hesabı + parola paylaşımı taşır.
>
> Ek olarak: **canlıyı düzeltmek `yayin/` senkronizasyonuyla mümkün değildir** — canlı kaynak depo köküdür (K4) ve 2.29.0 güvenlik çalışması **commit edilip push edilmediği** için canlıda görünmemektedir.

### 9.3 Onay verildiğinde izlenecek sıra (öneri)

1. **K1** — korumayı commit et + regresyon testi → `npm test`.
2. **K2** — `yayin/` depo dışı yedek + manifest doğrulaması.
3. **K3** — kaynak/README/`yayin/` temizliği; oda kodu rotasyonu; eski cihaz parola sıfırlama kararı.
4. **K4** — `npm run yayin:dogrula` + Pages ayarı kanıtı; sonuç rapora işlenir.
5. **G3–G8** — güvenli üretim tasarımının koda dönüşmesi (ayrı görev).
6. **K5** — üretim sonrası 28/28 + hash + canlı damga doğrulaması.

Bu adımların hiçbiri bu raporda **uygulanmadı**; her biri ayrı onay gerektirir.

### 9.4 Kullanıcıdan beklenen kararlar

| # | Karar | Seçenekler |
|---|---|---|
| D1 | K1 (korumanın commit edilmesi) | Onayla / ertele |
| D2 | K2 yedek yöntemi | Depo dışı kopya / arşiv / ikisi |
| D3 | K3 kapsamı | Yalnız JS / JS + README / tüm depo |
| D4 | Oda kodu rotasyonu | Şimdi / RLS düzeltmesinden sonra |
| D5 | Eski cihaz parola sıfırlama | Zorunlu / kullanıcıya bırak |
| D6 | K4 canlı doğrulama (`yayin:dogrula`) | Onayla / reddet |
| D7 | 2.29.0 dalının push edilmesi (canlıyı düzeltmenin tek yolu) | Onayla / ertele |
| D8 | `yayin/` paketinin geleceği | Arşivle / yayına al (önerilmez) / sil (önerilmez) |

### 9.5 Bu raporun sınırları

- Canlı siteye **istek atılmadı**; "canlıda şu sürüm var" ifadeleri belge + kayıtlı eski doğrulama kanıtına dayanır.
- Supabase'e **bağlanılmadı**; DB'de düz metin parola bulunduğu **iddia edilmedi**, yalnız kod yolunun bunu mümkün kıldığı gösterildi.
- Hiçbir düzeltme uygulanmadı; tasarım ve karar tabloları **öneridir**.










