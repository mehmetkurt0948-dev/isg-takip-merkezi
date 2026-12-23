# GECE GÖREVİ 3/3 — ÇALIŞMA GÜNLÜĞÜ (İŞ KAYDI)

| Alan | Değer |
|---|---|
| Proje | İSG Takip Merkezi (`isg-siteleri/isg-takip-merkezi`) |
| Aşama | P0 — Güvenlik ve Veri Mimarisi / yayın hazırlığı |
| Görev | Gece Görevi 3/3 — paralelleştirilebilir işler, mikro görevler |
| Ajan | DeepSeek V4.1 Flash |
| Tarih | 2026-11-25 |
| Dal / HEAD | `calisma/b3-guvenlik` / `5ec6fd0` — **değişmedi** |
| Mod | Salt okunur tarama + izinli düşük riskli düzeltmeler |
| Yasaklar (uyuldu) | Supabase bağlantısı, SQL/DDL/DML/GRANT/REVOKE, migration, Auth/RLS, tenant izolasyonu, production yapılandırması, API sözleşmesi, git add/commit/push/merge/checkout, deploy, dosya silme, kullanıcı verisi, gizli anahtar okuma |
| Önceki raporlar | `GECE-GOREVI-YAYIN-ONCESI-DURUM-RAPORU.md` (2/2) korundu; O-1…O-6 kararları devralındı |

---

## 1. Görev tablosu (özet)

| Görev ID | Öncelik | Dosyalar | İşlem | Risk | Durum |
|---|---|---|---|---|---|
| **GG3-01** | P0 | `assets/js/bulut.js` (incelendi, **değiştirilmedi**) | `baglan/cek/gonder` zincirinde sonsuz döngü kök nedeninin kanıtlanması | — | **ONAY BEKLİYOR** |
| **GG3-02** | P1 | `test/P7-TEST-PLANI.md` §4 | S15/S16 sonuçlarının "PASS" → "DOĞRULANMADI" düzeltmesi + güncel durum notu | Düşük | **Tamamlandı** |
| **GG3-03** | P1 | `test/P7-TEST-PLANI.md` §5 | P7 betiği için zaman aşımı uyarısı + örnek komutlar | Düşük | **Tamamlandı** |
| **GG3-04** | P1 | `test/P7-TEST-PLANI.md` §7 | "`npm test` zincirine ekleme" önerisine **EKLEMEYİN** ön koşulu | Düşük | **Tamamlandı** |
| **GG3-05** | P3 | `.gitignore` | `*.lnk` deseni (kişisel kısayol `test/Resimler.lnk` depoya girmesin) | Düşük | **Tamamlandı** |
| **GG3-06** | P2 | — (yalnız ölçüm) | `npm test` zinciri dışındaki 8 test betiğinin durum ölçümü | — | **Tamamlandı** |
| **GG3-07** | P3 | `test/p7_senaryo_test.js` (değiştirilmedi) | Sahte PostgREST `select` projeksiyonunu uygulamıyor (test altyapısı sadakati) | Düşük | **ONAY BEKLİYOR** |
| **GG3-08** | P1 | `package.json` (değiştirilmedi) | `test:senaryo`'nun ana zincire eklenmesi | Orta | **ENGELLENDİ** (GG3-01) |
| GG3-09 | P1 | — | Devralınan O-1…O-6 onay maddeleri | — | **ONAY BEKLİYOR** |

**Toplam 9 görev:** 4 tamamlandı · 1 engellendi · 2 onay bekliyor (yeni) · 1 onay bekliyor (devralınan) · 1 ölçüm/rapor.
**Değiştirilen dosya:** 3 (`test/P7-TEST-PLANI.md`, `.gitignore`, bu iki rapor). **Ürün kodu (`assets/js/*`) değiştirilmedi.**

---

## 2. Görev ayrıntıları

### GG3-01 — P0: `bulut.js` bulut eşitlemesinde sonsuz döngü (kilitlenme)

**Dosya:** `assets/js/bulut.js` (satır 755–764, 1045–1127, 1234–1367, 1451, 1475, 1522)
**Mevcut davranış (kanıtlandı):** Yerel kayıtları buluttaki sürümden yeni olan bir cihaz **var olan** bir odaya bağlandığında
`cek → tamCek → gonder → ilkYuklemeYap → boslukKaniti → cek` zinciri sonsuz tekrarlanır.
Zincir tamamen zaten çözülmüş promise'lardan oluştuğu için **mikro görev açlığı** doğar: zamanlayıcılar hiç çalışmaz,
`baglan()`/`cek()` promise'ları **hiç sonuçlanmaz**, CPU tek çekirdekte **%100** kalır ve
`GET …?select=veri,guncelleme` + `GET …?select=oda&limit=1` istekleri **sınırsız** tekrarlanır.

**Kök neden (satır satır):**
1. `tamCek()` satır 1451'de uzak damgayı (`uzak`) okur.
2. Birleştirme `yerelFazla` dönerse satır 1522 `gonder(!sessiz)` çağırır; ancak **`durum.sonUzakZaman` hiç atanmamıştır**
   (damga yalnızca `uzakFazla` / `!yerelFazla` dallarında — satır 1463 ve 1508 — benimsenir).
3. `gonder()` satır 1254: `if (!durum.sonUzakZaman) return ilkYuklemeYap(...)` → koşullu PATCH (CAS) yoluna hiç girilemez.
4. `ilkYuklemeYap()` satır 1085: `boslukKaniti()` satırı görünür olduğu için `satirVar: true` → "boşluk kanıtlanmadı";
   satır 1090 `kanitBasarisiz = true`, satır 1095 `sonUzakZaman = ''`, satır 1097 `cek(sessiz)`.
5. `tamCek()` sağlıklı satırı okuyunca satır 1475'te **`kanitBasarisiz = false`** yapar → 4. adımdaki fren sıfırlanır → 2. adıma dönülür.

**Beklenen davranış:** Bağlantı en fazla birkaç turda sonlanmalı; `yerelFazla` varsa CAS ile yazılmalı (ya da tek denemede
"yazma yapılmadı" sonucu dönmeli). Hiçbir koşulda promise sonuçsuz kalmamalı, istek üretimi sınırsız olmamalı.

**Kanıt (yeniden üretilebilir):**
- `node test/p7_senaryo_test.js` → 45 sn sonra hâlâ çalışıyor; son çıktı satırı `--- C) S15: eşzamanlı yazma ---`.
- Süreç CPU'su: `TotalProcessorTime` 21.72 sn → 31.78 sn (10 sn'de ≈10 sn CPU = tek çekirdek %100).
- `Promise.race([baglan(), setTimeout(8000)])` içindeki **zaman aşımı hiç tetiklenmedi** → olay döngüsü bloke.
- Repo dışı enstrümanlı kopyada çağrı izi 6 tur aynı: `cek, tamCek, gonder, ilkYuklemeYap, boslukKaniti`.
- İstek günlüğü: `GET ?oda=eq.test-oda&select=veri,guncelleme` ve `GET ?oda=eq.test-oda&select=oda&limit=1` dönüşümlü, 12+ kez.

**Kapsam / risk:** Ürün kodu + yazma ön koşulu (P0-2 onay akışı) semantiği → **YÜKSEK**; bu nedenle **uygulanmadı**.
**Öneri (onay sonrası):**
- **A (kök çözüm, önerilen):** `tamCek()` içinde `yerelFazla` dalından önce `durum.sonUzakZaman = uzak;` benimse (satır ~1499).
  `gonder()` CAS ile yazar, döngü oluşmaz. Yan etki: damga benimsendiği için çakışma tespiti tamamen CAS'a devredilir — S15/S16 ile doğrulanmalı.
- **B (fren):** `kanitBasarisiz` sıfırlamasını (1475) yalnız **başarılı CAS yazmasından sonra** yap; `ilkYuklemeYap`'ta kanıt denemesi sayacı ekle.
- **Önerilmez:** döngüye `setTimeout(0)` eklemek — belirtiyi gizler, kökü çözmez.

**Test yöntemi (uygulama sonrası):** `node test/p7_senaryo_test.js` (S15 C1–C6, S16 D1–D5) + yeni birim testi:
"`yerelFazla` + satır var" durumunda `baglan()` 2 sn içinde sonuçlanmalı ve istek sayısı sabit kalmalı.

---

### GG3-02 — P1: `test/P7-TEST-PLANI.md` §4 sonuç tablosunun düzeltilmesi

- **Önce:** `S15` ve `S16` satırları **PASS** olarak kayıtlıydı; bugünkü kodla bu sonuç **yeniden üretilemiyor** (GG3-01).
- **Sonra:** Tablodan önce "GÜNCEL DURUM (2026-11-25) — S15'te KİLİTLENME" notu; `S15`/`S16` durumu **DOĞRULANMADI**
  (tarihsel kayıt parantez içinde korundu). S4/S6 sonuçları geçerli kaldı.
- **Kapsam:** yalnız Markdown metni. **Risk:** düşük. **Geri dönüş:** `git checkout -- test/P7-TEST-PLANI.md`.
- **Test:** `git diff -- test/P7-TEST-PLANI.md` + `node tools/belge-test.js`.

### GG3-03 — P1: §5 çalıştırma bölümüne zaman aşımı uyarısı

- **Önce:** `node test/p7_senaryo_test.js` komutu, kilitleneceği belirtilmeden öneriliyordu (terminal/CI süresiz asılı kalır).
- **Sonra:** "UYARI (2026-11-25)" bloğu + PowerShell (`Start-Process`/`Start-Sleep`/`Kill`) ve `timeout 60` örnekleri.
- **Kanıt:** PowerShell örneği bu görevde birebir çalıştırıldı (45 sn sonra süreç zorla bitirildi, çıktı korundu).

### GG3-04 — P1: §7 "zincire ekleme" önerisine ön koşul

- **Önce:** §7, onay verilirse `test` zincirine `&& node test/p7_senaryo_test.js` eklenmesini öneriyordu.
- **Sonra:** "**EKLEMEYİN**" ön koşulu: kilitlenme çözülmeden eklenirse `npm test` hiç bitmez; GitHub Actions işi
  varsayılan 360 dk zaman aşımına kadar boş yere koşar (`Testler ve sürüm damgası` kırmızıya döner).
- **Not:** `package.json` bu görevde **değiştirilmedi**; GG3-08 engelli olarak kayıtlı.

### GG3-05 — P3: `.gitignore` → `*.lnk`

- **Önce:** `test/Resimler.lnk` (kişisel "Resimler" kısayolu) **untracked** ve ignore edilmiyordu; yanlışlıkla commit edilebilirdi.
- **Sonra:** `.gitignore` sonuna açıklamalı `*.lnk` deseni. Dosya **silinmedi**, yalnız izleme dışına alındı.
- **Test:** `git check-ignore -v test/Resimler.lnk` → `.gitignore:53:*.lnk   test/Resimler.lnk`. **Geri dönüş:** satırı kaldır.

### GG3-06 — P2: zincir dışı test betiklerinin ölçümü (kod değişikliği yok)

`npm test` yalnız 11 betik çalıştırıyor; kalan betiklerin bugünkü durumu ölçüldü (hepsi yerel, ağ yok):

| Betik | npm script | EXIT | PASS | FAIL | Not |
|---|---|---|---|---|---|
| `test/kullanicitest.js` | `test:kullanici` | 0 | 47 | 0 | zincir dışı |
| `test/sagliktest.js` | `test:saglik` | 0 | 99 | 0 | zincir dışı |
| `test/sagliktoplutest.js` | `test:saglik` | 0 | 48 | 0 | zincir dışı |
| `test/onaytest.js` | `test:onay` | 0 | 46 | 0 | zincir dışı |
| `test/onayui_test.js` | `test:onay` | 0 | 50 | 0 | zincir dışı |
| `test/girisbuluttest.js` | `test:giris`, `test:b3` | 0 | 33 | 0 | zincir dışı |
| `test/bulutgiristest.js` | `test:bulutgiris` | 0 | 14 | 0 | zincir dışı |
| `test/p7_senaryo_test.js` | `test:senaryo` | — | — | — | **KİLİTLENDİ** (GG3-01) |

**Sonuç:** 7 betik / **337 PASS / 0 FAIL**; 1 betik kilitleniyor. Zincir dışı betiklerin tamamı yeşil — **P7 hariç**.

### GG3-07 — P3: sahte PostgREST `select` projeksiyonunu uygulamıyor (onay bekliyor)

`test/p7_senaryo_test.js` içindeki sahte sunucu, `GET …?select=oda&limit=1` isteğine de `[{veri, guncelleme}]`
döndürüyor; gerçek PostgREST yalnız `[{oda}]` döndürür. `satirVar` sonucu değişmediği için GG3-01'in kök nedeni bu
değildir; ancak sahte sunucu sözleşmeye tam uymuyor. **Test altyapısı** olduğu için uygulanmadı (davranış değişikliği
S15/S16 sonuçlarını etkileyebilir) — onaya bırakıldı.

### GG3-08 — P1: `test:senaryo`'nun ana zincire eklenmesi — ENGELLENDİ

`package.json:20` zaten `test:senaryo` tanımlı; ana `test` zincirine (satır 11) eklenmesi **GG3-01 çözülene kadar engellendi**.
Zincire eklenirse `npm test` ve CI işi hiç bitmez (mikro görev açlığı, zamanlayıcı yok).

### GG3-09 — P1: devralınan O-1…O-6 maddeleri

Önceki raporun §F bölümündeki 6 onay maddesi **aynen** geçerlidir; bu görevde hiçbirine dokunulmadı
(özellikle O-1 zorunlu dosyaların commit'i, O-2 Auth+RLS, O-3 `20261113_b3_p3a_anon_yetki_kapatma.sql` TEST uygulaması).


---

## 3. Doğrulama (son kontrol — salt okunur)

| Kontrol | Komut | Sonuç |
|---|---|---|
| Dal / HEAD değişmedi | `git log --oneline -1` / `git branch --show-current` | `5ec6fd0` / `calisma/b3-guvenlik` ✔ |
| Yalnız izinli dosyalar değişti | `git status --porcelain` | `M .gitignore`, `M test/P7-TEST-PLANI.md`, `?? GECE-GOREVI-IS-KAYDI.md`, `?? GECE-GOREVI-VERIMLILIK-RAPORU.md` |
| Kullanıcının 17 değişikliği korundu | `git status` | `assets/js/bulut.js`, `index.html`, `tools/*` vb. **dokunulmadı** |
| Dosya silinmedi | `git status` | `D` kaydı yok |
| `test/Resimler.lnk` artık ignore | `git check-ignore -v test/Resimler.lnk` | `.gitignore:53:*.lnk` ✔ |
| Ana test zinciri | `npm test` | **EXIT=0**, 0 başarısız (belge testi 136/136) |
| Kontrol listesi | `node tools/kontrol.js` | **947 geçti, 0 başarısız**, EXIT=0 |
| Varlık sürüm damgası | `node tools/varlik-surum.js --denetle` | OK (değişiklik öncesiyle aynı) |
| Supabase / PostgreSQL bağlantısı | — | **Yok**; hiçbir SQL/migration/GRANT/RLS işlemi çalıştırılmadı |
| Git yazma | — | `add`/`commit`/`push`/`merge`/`checkout` **çalıştırılmadı** |
| Gizli anahtar okuma | — | Yok (önceki rapordaki maskeleme korundu) |
| Önceki raporlar | — | `GECE-GOREVI-YAYIN-ONCESI-DURUM-RAPORU.md` **değiştirilmedi** |

## 4. Yapılmayanlar (bilinçli)

- **Ürün kodu düzeltmesi (GG3-01):** yüksek risk + yazma ön koşulu (P0-2 onay akışı) semantiği → onay gerekir.
- **`package.json` / `npm test` zinciri (GG3-08):** GG3-01'e bağımlı → engellendi.
- **Test altyapısı düzeltmesi (GG3-07):** S15/S16 sonuçlarını etkileyebilir → onaya bırakıldı.
- **Silme / taşıma / temizlik:** yasak (O-5 kapsamında onay bekliyor).
- **SQL / migration / RLS / Auth / tenant izolasyonu:** yasak.

---

*Bu günlük, `GECE-GOREVI-VERIMLILIK-RAPORU.md` ile birlikte okunmalıdır. Tüm kanıtlar yerel ve yeniden üretilebilirdir;
hiçbir adımda canlı sistemle etkileşime girilmemiştir.*

