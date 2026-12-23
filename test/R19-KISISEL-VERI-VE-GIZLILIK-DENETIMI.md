# R19 — Kişisel Veriler ve Veri Güvenliği Denetimi

| Alan | Değer |
|---|---|
| Proje | İSG Takip Merkezi (`isg-siteleri/isg-takip-merkezi`) |
| Görev | R19 — kişisel veri envanteri, hassas veri akışları, gizlilik riskleri |
| Ajan | DeepSeek V4.1 Flash |
| Tarih | 23.11.2026 |
| Çalışma dalı / HEAD | `calisma/b3-guvenlik` / `5ec6fd0` |
| Canlı yayın kaynağı (referans) | `origin/main` / `99ed617` |
| Görev tipi | **Salt okunur inceleme ve raporlama** — uygulama kodu değiştirilmedi |
| Rapor dosyası | `test/R19-KISISEL-VERI-VE-GIZLILIK-DENETIMI.md` |
| Durum | **KISMEN TAMAMLANDI** (bkz. §16; eksikler §14) |

Bu rapor yalnızca **kod ve depo durumu** üzerinden kanıt üretir. Canlı Supabase satırının
bugünkü içeriği, canlı yayındaki HTTP paketi ve tarayıcı diskindeki gerçek kullanıcı verisi
**ölçülmemiştir**; bu üç alan §13 ve §14'te açıkça "eksik kanıt" olarak işaretlenmiştir.

> **Maskeleme sözleşmesi.** Bu raporda hiçbir gerçek parola, JWT, oda kodu, e-posta adresi,
> T.C. kimlik numarası, telefon numarası veya kişi adı **yazılmamıştır**. Kod kanıtlarında
> değerler `<maskelendi>` ile değiştirilmiştir. Satır numarası, dosya adı ve alan adı
> verilmiştir; değer verilmemiştir.

---

## §0 Yönetici özeti

### §0.1 Bulgu sayıları

| Risk | Adet | Bulgu kimlikleri |
|---|---|---|
| **P0** | 6 | V-01, V-02, V-03, V-04, V-05, V-06 |
| **P1** | 9 | V-07 … V-15 |
| **P2** | 6 | V-16 … V-21 |
| **P3** | 3 | V-22 … V-24 |
| Toplam | 24 | — |

### §0.2 Sekiz sorunun tek satırlık cevabı

| # | Soru | Kısa cevap | En kritik kanıt |
|---|---|---|---|
| 1 | Hangi kişisel veri nerede, hangi mekanizmayla? | Personel (ad, TCKN, telefon, cinsiyet, sicil), kullanıcı (ad, e-posta, **düz metin parola**), sağlık ve belgeler; tarayıcıda `localStorage`, sunucuda tek JSONB satırı | `depo.js:6,1936`; §3 |
| 2 | Sağlık verisi buluta/başka kullanıcıya gidiyor mu? | Tarayıcı istemcisinde **hayır** (ayrı kasa + gövdeden çıkarma); **CLI aracıyla evet**; aynı cihazdaki her hesap için **dolaylı evet** | `depo.js:1932,1949`; `tools/saglik-aktar.js:493-497` |
| 3 | Parola hangi aşamalarda okunuyor/saklanıyor/aktarılıyor? | Düz metin üretilir, düz metin saklanır, düz metin karşılaştırılır; **canlı sürümde düz metin buluta gönderilir** | `giris.js:56`; `depo.js:3065,3164`; `origin/main:bulut.js:372,387` |
| 4 | Yetkisi olmayan işyerinin verisine erişilebilir mi? | Arayüzde hayır (kapsam süzgeci); **istemci belleğinde ve ağ trafiğinde evet** | `yetki.js:487-529`; `bulut.js:731,1369` |
| 5 | OSGB Müdürü / İSG Uzmanı / Sistem Yöneticisi ayrımı doğru mu? | Rol modeli doğru kurulmuş; **ihracat ve sağlık görüntüleme uçlarında ayrım delinmiş** | `yetki.js:11-54,1077-1116`; `uygulama.js:4311-4325` |
| 6 | Geliştirici araçlarıyla hassas veriye erişim? | **Evet**: `localStorage`, global `ISG.depo.al()`, ağ sekmesindeki tam gövde | `depo.js:1911`; `bulut.js:387,397` |
| 7 | Eski yayın dosyalarında/yedeklerde hassas veri? | **Evet**: `yayin/` eski paket, Git geçmişi, `yedek-*` klasörleri, `out-*.xlsx` | §5 V-01/V-04; §6 V-12 |
| 8 | Silme/yetki kaldırma sonrası eski kopya kalıyor mu? | **Evet**: dondurulmuş sağlık kimliği, yerel yedekler, Git geçmişi, tarayıcı kopyaları | `depo.js:2058-2076,2215-2239`; §6 V-12 |

### §0.3 En kritik üç madde

1. **V-02 — Canlı sürüm tüm veri kümesini paylaşılan kayda yazıyor.** `origin/main`
   dalındaki bulut istemcisi gövdeyi `ISG.depo.al()` ile üretiyor; bu nesne kullanıcı
   kayıtlarını **düz metin `sifre` alanıyla** taşıyor. Çalışma ağacındaki `GOVDE_ALANLARI`
   koruması canlıya **hiç gitmemiş**.
2. **V-03 — O satır `anon` rolüne açık.** Depodaki migration yorumları canlı politikayı
   `for all to anon using (true)` olarak kaydediyor; kapatma betiği `UYGULANMAMIŞTIR`.
   Sonuç: ağ anahtarını bilen herkes tüm personel, kullanıcı ve parola verisini okuyabilir.
3. **V-01/V-06 — Yayın paketi eski ve kirli.** `yayin/` altındaki kopya, düz metin yönetici
   parolası ve giriş ekranında **hesap envanteri** içeren eski sürümdür; `README.md` §7.2
   bu klasörün olduğu gibi yüklenmesini söylüyor. `npm run yayin` mevcut klasörü
   ezmediği için (`yayin-hazirla.js:22-29`) paket **kendiliğinden güncellenmiyor**.

---

## §1 Kanıt ve maskeleme sözleşmesi

### §1.1 Kanıt sınıfları

| Etiket | Anlam | Bu raporda kullanımı |
|---|---|---|
| **[D]** | Doğrudan dosya kanıtı | Okunan kaynak satırı; satır numarası verilir |
| **[Ö]** | Ölçülmüş gerçek çıktı | `git show`, `git log -S`, dosya sayımı, regex sayımı |
| **[Ç]** | Çıkarım | Kanıttan türetilen, ölçülmemiş sonuç |
| **[H]** | Hipotez | Doğrulanması için ölçüm gerekir |
| **[E]** | Eksik kanıt | Bu görevde üretilemeyen kanıt |

### §1.2 Maskeleme kuralları

- Parola, JWT/anon anahtar, oda kodu, e-posta, TCKN, telefon, kişi adı → `<maskelendi>`.
- Kod alıntısında yalnızca **alan adı, fonksiyon adı ve satır numarası** korunur.
- Sayısal ölçümler (dosya boyutu, satır sayısı, commit sayısı) değer sızdırmadığı için açık yazılır.
- `README.md` gibi belgelerdeki kişisel veri iddiası **satır numarasıyla** kanıtlanır, içerik yazılmaz.

### §1.3 Bu raporda yapılmayanlar

- Hiçbir dosya silinmedi, taşınmadı, yeniden adlandırılmadı.
- Hiçbir uygulama kaynağı değiştirilmedi (yalnızca bu rapor dosyası oluşturuldu).
- SQL çalıştırılmadı, Supabase'e bağlanılmadı, veri okunmadı/yazılmadı.
- Git `commit`, `push`, `merge`, `checkout`, `reset` yok; dal değişmedi.
- GitHub, Cloudflare veya yayın ayarlarına dokunulmadı.
- Gerçek kullanıcı verisi rapora kopyalanmadı.

---

## §2 İncelenen dosyalar

### §2.1 Uygulama modülleri (`assets/js/`)

| Dosya | Bayt | Denetimdeki rolü |
|---|---|---|
| `depo.js` | 161.419 | Yerel depo, kaydet/yükle, sağlık kasası, denetim izi, silme |
| `bulut.js` | 80.594 | Supabase gönderim/çekim, gövde üretimi, koşullu yazma |
| `yetki.js` | 91.559 | Oturum, roller, kapsam, sağlık izinleri, denetim yazımı |
| `giris.js` | 21.832 | Parola doğrulama, ilk kurulum, kapalı sıfırlama |
| `uygulama.js` | 205.269 | Arayüz, XLSX/CSV ihracat, belge indirme, hata yakalama |
| `sayfalar.js` | 69.776 | Personel listesi/ihracat düğmeleri, TC gösterimi |
| `sayfalar-rapor.js` | 129.858 | Rapor ekranları, CSV sütunları |
| `saglik-takip.js` | 12.051 | Sağlık alanları, XOR şifreleme, erişim denetimi |
| `saglik-toplu.js` | 19.640 | Sağlık XLSX içe/dışa aktarma |
| `saglik-calisma-kitabi.js` | 5.981 | Sağlık çalışma kitabı (şifreli kasa kaydı) |
| `personel-toplu.js` | 21.380 | Personel sütun şeması (TCKN, telefon), XLSX |
| `plan-toplu.js` | 27.802 | Plan XLSX ihracatı |
| `excel.js` | 22.115 | XLSX üretimi, `Blob` indirme |
| `varsayilan-veri.js` | 13.267 | Boş veri, kurulum hesabı, şifre asgarisi |
| `bulut-kimlik.js` | 3.331 | Gömülü Supabase adresi, anon anahtar, oda kodu |
| `bicim.js` | 7.731 | Biçimlendirme/bildirim |
| `kontrol-listeleri.js` | 327.431 | Kontrol listesi kataloğu (kişisel veri yok) |
| `sayfalar-kayit.js` | 42.142 | Kayıt ekranları |

### §2.2 Araçlar (`tools/`)

| Dosya | Bayt | Denetimdeki rolü |
|---|---|---|
| `saglik-aktar.js` | 24.224 | Sağlık XLSX → depo/bulut yazımı, yedek, rapor |
| `personel-aktar.js` | 31.256 | Personel XLSX → depo/bulut yazımı, yedek |
| `plan-aktar.js` | 31.412 | Plan XLSX → depo/bulut yazımı, yedek |
| `yayin-hazirla.js` | 2.648 | `yayin/` paketi üretimi (beyaz liste) |
| `yayin-dogrula.js` | 6.101 | Canlı sürüm doğrulaması |
| `kontrol.js` | 242.001 | Duman testleri (parola/gövde senaryoları) |
| `demo-veri.js` | 38.989 | Yalnız testlerde yüklenen fixture |

### §2.3 Yayın kopyası, migration, kanca ve test

| Yol | Durum | Not |
|---|---|---|
| `yayin/assets/js/*` (24 dosya) | **izlenmiyor** (`.gitignore:9`) | Eski sürüm kopyası; §5 V-01/V-06 |
| `yayin/assets/js/bulut-kimlik.js` | izlenmiyor | Gömülü kimlik; `sifreAktarimi` bayrağı **yok** |
| `supabase/migrations/20261108…20261113*.sql` (6 dosya) | 1 tanesi izlenmiyor | RLS/politika kanıtı; §5 V-03 |
| `.githooks/post-commit`, `pre-push` | izleniyor | Otomatik push + test kapısı |
| `.github/workflows/kontrol.yml` | izleniyor | `main` push → test + canlı doğrulama |
| `test/girisbuluttest.js` | izleniyor | Sahte PostgREST; gövde yakalama |
| `test/sifirlamaguvenlik_test.js` | izleniyor | "Gövdede düz metin parola yok" testi (13) |
| `test/sagliktest.js`, `test/sagliktoplutest.js` | izleniyor | Sağlık şifreleme/ihracat |
| `test/senkrontest.js` | izleniyor | Birleştirme, mezar taşı, çakışma |
| `test/yetkikapsam.js` | izleniyor | Kapsam sınırları, içe aktarma reddi |
| `README.md` (163.510 B) | izleniyor | §6 V-13 (kişisel e-posta) + yayına kopyalanıyor |
| `.gitignore` | izleniyor | `yayin/`, `yedek-*`, `out-*`, `saglik-*.txt` |

### §2.4 Ölçülen depo durumu **[Ö]**

| Ölçüm | Sonuç |
|---|---|
| `git diff --stat HEAD` | 12 dosya, +2.064 / −143 satır (izlenen, **commit edilmemiş**) |
| `git log -S` parola deseni (`varsayilan-veri.js`) | **2 commit** |
| `git log -S` kişisel e-posta | **19 commit** |
| `yayin/` | 26 dosya, ~1,13 MB |
| `yedek-personel/`, `yedek-saglik/`, `yedek-plan/` | 3 + 1 + 2 dosya, ~3,7 MB |
| `out-aski1-hazir.xlsx` | ~1,06 MB, `sheet1.xml` ~1,06 MB |

---

## §3 Kişisel veri envanteri

### §3.1 Tarayıcı depolama (istemci tarafı) **[D]**

`sessionStorage` ve `indexedDB` proje kodunda **kullanılmıyor**; tüm kalıcı veri
`localStorage` üzerindedir (ölçüm: `assets/js` içinde `sessionStorage`/`indexedDB` eşleşmesi 0).

| Anahtar | Sabit / satır | İçerik | Veri sınıfı | Şifreleme |
|---|---|---|---|---|
| `isgtakip.v4` | `depo.js:6`, yazma `:1936`, `:1957` | Tüm işletme verisi: `personel`, `kullanicilar`, `denetim`, `dosyalar`, `belgeler`, … | Kimlik + iletişim + **parola** + nitelikli (belge) | **Yok** (düz JSON) |
| `isgtakip.saglik.kasa` | `depo.js:1882`, yazma `:3285-3407` | Sağlık kayıtları, erişim talepleri, çalışma kitabı | **Özel nitelikli** sağlık | Sabit anahtarlı XOR + `btoa` |
| `isgtakip.oturum` | `yetki.js:9`, `:157-171` | `kullaniciId` + `giris` zaman damgası | Kimlik (asgari) | Yok (düşük risk) |
| `isgtakip.bulut`, `.durum`, `.kapali` | `bulut.js:21-25`, `:112-128` | Supabase adresi, **anon anahtar**, oda kodu, damgalar | Erişim sırrı | Yok |
| `isgtakip.menu` | `uygulama.js:390`, `:4609` | Menü açık/kapalı | Tercih | Yok |

**Veri alanları.**

- Personel: `sicil, adSoyad, tc, meslek, departman, grupKodu, sube, iseBaslama, kidemTarihi,
  telefon, cinsiyet, durum` — `personel-toplu.js:19-79`; ekran `sayfalar.js:374`.
- Kullanıcı: `id, adSoyad, eposta, sifre, rol, gorev, isyerleri, aktif, sonGiris` —
  `varsayilan-veri.js:57-63`; yazma `depo.js:3027-3054`.
- Sağlık: `kanGrubu, alerji, kronikHastalik, ilac, engelDurumu, sonMuayene, sevkEdilen,
  calismaYasagi, izinsizlik, notlar, girisYapan` — `saglik-takip.js:12-31`.
- Belge: `belge.icerik` (base64 veri adresi), `belge.ad` — `uygulama.js:998-1030`.

### §3.2 Sunucu tarafı (Supabase JSONB) **[D]**

Tek tablo `public.isg_veri`, tek satır (`oda`), tüm veri `veri` (jsonb) sütununda.

| Gövde alanı | Durum (çalışma ağacı) | Durum (`origin/main` = canlı) |
|---|---|---|
| `isyerleri`, `personel`, `egitimler`, `riskler`, `olaylar`, `planlar`, `tespitler` | Beyaz listede (`bulut.js:996-1002`) | **Tüm nesne** (`origin/main:bulut.js:372`) |
| `kullanicilar` | `sifre` alanı çıkarılır (`bulut.js:1020-1029`) | **`sifre` dâhil tam kayıt** |
| `saglikTakip` | Zorla boşaltılır (`bulut.js:1019`) | Tüm nesne; eski kayıtlarda sağlık satırı bulunabilir |
| `denetim` | Beyaz listede (`bulut.js:1001`) | Dâhil (hedef ad + e-posta, §6 V-11) |
| `dosyalar`, `belgeler` | Beyaz listede | Dâhil (base64 içerik) |

### §3.3 Dışa aktarım ve yedek kanalları **[D]**

| Kanal | Satır | İçerik | Maskeleme | Denetim izi |
|---|---|---|---|---|
| Personel XLSX/CSV | `uygulama.js:1685-1698` | `sicil, adSoyad, **tc**, meslek, …, **telefon**, cinsiyet` | **Yok** | **Yok** |
| Sağlık XLSX | `uygulama.js:4311-4325`, `saglik-toplu.js:388-429` | Çözülmüş sağlık alanları | Yok (amaç gereği) | **Yok** |
| JSON yedeği (API) | `depo.js:2013-2015` | `depo.gorunum()` — global yetkide tam veri | Yok | Yok |
| CLI yedeği | `tools/saglik-aktar.js:128-133`, `personel-aktar.js:163-168` | Tam satır JSON | Yok | — |
| Belge indirme | `uygulama.js:998-1030` | base64 içerik → Blob | Yok | Yok |

---

## §4 Hassas veri akışları (kodla ilişkilendirilmiş)

### F1 — Giriş ve parola doğrulama

1. Kullanıcı formu gönderir (`giris.js:343, 367`).
2. `kullaniciDogrula()` hesabı **e-posta ile** bulur (`giris.js:38-40`).
3. Parola **düz metin eşitlikle** karşılaştırılır: `String(kullanici.sifre) !== String(sifre)`
   (`giris.js:56`).
4. Oturum kaydı yalnız `kullaniciId` + zaman yazar (`yetki.js:198-207`).
5. Denetim izine "Oturum açıldı" düşer (`yetki.js:202-205`).
6. Parola hiçbir noktada özetlenmez (hash/KDF yok) — tasarım sınırı (§8 V-22).

### F2 — Yerel kalıcılaştırma

1. Her kayıt işlemi `depo.kaydet()` çağırır (`depo.js:1927`).
2. `saglikTakip` ana veriden zorla boşaltılır (`depo.js:1932`).
3. Değişiklik damgası + mezar taşı üretilir (`depo.js:1717-1747`).
4. **Tüm nesne** `isgtakip.v4` içine düz JSON yazılır (`depo.js:1936`).
5. Kotâ dolarsa yalnız bellekte kalır, `kalici=false` (`depo.js:1938-1940`).

> Sonuç: parola ve TCKN dâhil tüm veri **tarayıcı diskinde şifresiz** durur.

### F3 — Buluta gönderim (iki farklı gerçek)

| Adım | Çalışma ağacı (düzeltilmiş) | `origin/main` (canlı) |
|---|---|---|
| Gövde üretimi | `gonderiGovdesi()` — beyaz liste (`bulut.js:1012-1031`) | `var govde = ISG.depo.al()` (`origin/main:bulut.js:372`) |
| Parola | `sifre` alanı çıkarılır (`:1020-1029`) | **Düz metin dâhil** |
| Sağlık | `kopya.saglikTakip = []` (`:1019`) | Ayrı kasa gövdeye girmez; `saglikTakip` anahtarı boşaltılmış hâlde gider, eski satırlarda dolu kalabilir |
| Yazma | Koşullu `PATCH` + `POST` (`bulut.js:1271-1275, 1140-1141`) | `PATCH` `:387`, `POST` `:397` |
| Yetki kapısı | `yazmaEngeli()` + boşluk kanıtı (`:1052, 1077-1118`) | Yok |

### F4 — Buluttan çekim

1. Tam çekimde `select=veri,guncelleme` (`bulut.js:731`), tam satır indirilir (`bulut.js:1369+`).
2. `depo.yukle()` birleşik veriyi yerleştirir (`depo.js:1946-1964`).
3. **Kapsam süzgeci uygulanmaz**: indirilen veri tüm işyerlerini içerir.
4. Arayüz `yetki.gorunum()` ile süzer (`uygulama.js:47`); bellek ve `localStorage` süzülmez.

### F5 — Sağlık verisi

1. Kayıt `saglikTakip.kaydet()` → izin + kapsam denetimi (`saglik-takip.js:118-143`).
2. Gizli alanlar `sifrele()` ile XOR+base64 (`saglik-takip.js:61-91`).
3. Ayrı kasaya yazılır (`depo.js:3285-3407`); ana veriye girmez.
4. Listelemede `kaydiCoze()` ile çözülür, izin yoksa hata/talep (`saglik-takip.js:160-187`).
5. **İstisna:** CLI `tools/saglik-aktar.js --bulut --yaz` kayıtları (şifreli de olsa) paylaşılan
   satıra `PATCH` eder (`:404, 493-497`). Anahtar istemci kodunda sabittir (`saglik-takip.js:37`).

### F6 — Raporlama / dışa aktarma

1. Personel XLSX: `veri().personel` kapsam süzgeçli, ancak **TCKN maskesiz** (`uygulama.js:1685-1698`).
   Ekranda maskeleme var (`depo.js:1083-1091`), ihracatta yok.
2. Sağlık XLSX: `saglikTakip.listele()` ile çözülmüş veri (`uygulama.js:4315`), ek izin yok.
3. CSV raporları: personel adı/alan adları (`sayfalar-rapor.js:2011-2017`).
4. Hiçbir ihracat denetim izine yazılmaz (kanıt: `denetimEkle` çağrısı yok — `[Ç]` tam tarama).

### F7 — Silme ve yetki kaldırma

| İşlem | Kod | Kalan iz |
|---|---|---|
| Personel sil | `depo.js:2215-2224` | Sağlık kaydında `personelAd`, `personelSicil` **dondurulur** (`:2058-2076`) |
| Personel listesi temizle | `depo.js:2226-2240` | Aynı dondurma |
| Kullanıcı sil | `depo.js:3174-3180` | Denetim kayıtları, `ayarlar.kullanici`, önceki JSON yedekleri |
| Sağlık kaydı sil | `depo.js:3293` | Yalnız kasa dizisinden çıkar; dışa aktarılmış dosyalar kalır |
| Veri sıfırla | `depo.js:1993-2009` | Hesaplar korunur; mezar taşları korunur |
| Yetki kaldırma | `yetki.js:177-182` (pasif hesap) | Tarayıcıdaki eski `isgtakip.v4` kopyası silinmez |

---

## §5 P0 bulgular

### §5.0 P0 özet tablosu

| No | Başlık | Ana kanıt | Etki |
|---|---|---|---|
| V-01 | Yayın paketinde düz metin yönetici parolası ve gerçek kişisel e-posta | `yayin/assets/js/varsayilan-veri.js:32` | Bilinen kimlikle tam yönetici erişimi |
| V-02 | Canlı bulut istemcisi tüm veri kümesini (parolalar dâhil) paylaşılan kayda yazıyor | `origin/main:assets/js/bulut.js:372,387,397` | Tüm parola + PII tek satırda |
| V-03 | Paylaşılan satır `anon` rolüne açık | `supabase/migrations/20261112…:27,129`; `20261110…:40` | Kimliksiz tam okuma/yazma |
| V-04 | Git geçmişinde parola ve kişisel e-posta kalıcı | `git log -S` → 2 ve 19 commit | Kamuya açık depoda geri döndürülemez ifşa |
| V-05 | Canlı giriş ekranı hesap envanterini listeliyor | `origin/main:assets/js/giris.js:30-37,42` | Kullanıcı numaralandırma + PII ifşası |
| V-06 | Yayın kopyası eski giriş akışını taşıyor (hesap listesi + zayıf hata mesajları) | `yayin/assets/js/giris.js:30-44` | Aynı risk, yayın paketinde |

### V-01 — Yayın paketinde düz metin yönetici parolası ve gerçek kişisel e-posta

| Alan | Değer |
|---|---|
| **Risk** | P0 |
| **Dosya:satır** | `yayin/assets/js/varsayilan-veri.js:30-35`, özellikle `:32` |
| **Kanıt sınıfı** | [D] |
| **Doğrudan kanıt** | `ISG.YONETICI_HESAP = function () { return [{ id: 'u1', adSoyad: '<gerçek ad — maskelendi>', eposta: '<gerçek kişisel e-posta — maskelendi>', sifre: '<4 haneli düz metin parola — maskelendi>', … }]; };` |
| **Gerçekleşme koşulu** | `yayin/` klasörünün olduğu gibi yayına yüklenmesi (`yayin/README.md:785` bunu söyler) ve sitenin açılması. `npm run yayin` mevcut klasörü ezmediği için (`yayin-hazirla.js:22-29`) bu eski paket **yerinde kalır**. |
| **Etkilenen kullanıcı ve veri** | Tüm site kullanıcıları; yönetici hesabı, parola, gerçek ad ve kişisel e-posta |
| **Önerilen düzeltme** | (a) `yayin/` paketi **yayınlanmadan önce imha edilip** güncel kaynaktan yeniden üretilmeli; (b) `varsayilan-veri.js` içinde kişisel ad/e-posta yerine `<kurulum@example.invalid>` gibi nötr değer kullanılmalı; (c) yayın öncesi paket denetimi (parola/PII deseni) kapı hâline getirilmeli; (d) sızan parola **tüm kurulumlarda** geçersiz sayılmalı (ilk kurulum zorunluluğu zaten var, ama eski cihazlarda kayıtlı parola yaşıyor). |
| **Bağımlılık** | D2 (yayın kapısı) bu bulgunun tekrarını engeller; D1 (PII temizliği) kaynak tarafını kapatır |
| **Test yöntemi** | T-1: `yayin/` ağacında `sifre` alanı ve e-posta deseni taraması; T-2: `npm run yayin` sonrası üretilen pakette aynı tarama |

### V-02 — Canlı bulut istemcisi tüm veri kümesini paylaşılan kayda yazıyor

| Alan | Değer |
|---|---|
| **Risk** | P0 |
| **Dosya:satır** | `origin/main:assets/js/bulut.js:372` (gövde), `:387` (`PATCH`), `:397` (`POST`) |
| **Kanıt sınıfı** | [Ö] — `git show origin/main:assets/js/bulut.js` çıktısı |
| **Doğrudan kanıt** | `372: var govde = ISG.depo.al();` / `387: body: { veri: govde, guncelleme: zaman },` / `397: body: [{ oda: durum.ayar.oda, veri: govde, guncelleme: zaman }],` |
| **Gerçekleşme koşulu** | Herhangi bir kullanıcı oturum açıp bir kayıt değiştirdiğinde otomatik eşitleme (`otomatik: true`, `bulut-kimlik.js:43`) çalışır. **Ön koşul yok**: `origin/main:bulut.js` içinde `yazmaEngeli`, `boslukKaniti`, `gonderiGovdesi` **hiç yok** (ölçüm: 0 eşleşme), `sifre` sözcüğü de 0 kez geçer — yani parola ayıklama kodu yok. |
| **Etkilenen kullanıcı ve veri** | Tüm kullanıcılar; ad, e-posta, **düz metin parola**, personel TCKN/telefon, denetim izi, belgeler |
| **Önerilen düzeltme** | Çalışma ağacındaki `GOVDE_ALANLARI` + `sifreAktarilimi` yaklaşımı **canlıya alınmalı** (commit + push), ardından sızan parolalar zorunlu değiştirilmeli. Kalıcı çözüm: parola alanının veri modelinden tamamen çıkarılması (D5). |
| **Bağımlılık** | D5 (parola modeli) öncesinde D3 (canlıya alma) yapılmalı; V-03 kapatılmadan yazma trafiği güvenli sayılmaz |
| **Test yöntemi** | T-3: `test/sifirlamaguvenlik_test.js` 13. senaryo `origin/main` üzerinde çalıştırılmalı; T-4: sahte PostgREST gövdesinde `"sifre"` alt dizesi aranmalı |

### V-03 — Paylaşılan satır `anon` rolüne açık (RLS)

| Alan | Değer |
|---|---|
| **Risk** | P0 |
| **Dosya:satır** | `supabase/migrations/20261112_b3_p3_rls_tek_model.sql:27,129,240`; `supabase/migrations/20261110_b3_anon_kapatma.sql:40`; `supabase/migrations/20261108_r4_auth_rls.sql:68` |
| **Kanıt sınıfı** | [D] + [Ç] |
| **Doğrudan kanıt** | `-- isg_veri_anon  canlı ortam (anon, for all, using(true))  -> DOKUNULMAZ (kapsam dışı)` (`20261112…:27`); `-- DOKUNULMAYAN: isg_veri_anon (anon erişimi kapatma AYRI aşama — B3-2 kararı).` (`:129`); `drop policy if exists "isg_veri_anon" on public.isg_veri;` (`20261110…:40`) |
| **Gerçekleşme koşulu** | `20261110` ve `20261113` betiklerinin canlıda **uygulanmamış** olması (depo başlıkları `UYGULANMAMIŞTIR` diyor) + anon anahtarının yayın paketinde gömülü olması (`bulut-kimlik.js:34-40`, `yayin/…:29-35`) |
| **Etkilenen kullanıcı ve veri** | Tüm kurulumlar; personel, kullanıcı, parola, sağlık (varsa), belgeler |
| **Önerilen düzeltme** | `20261113_b3_p3a_anon_yetki_kapatma.sql` uygulanmalı; `anon` için tablo GRANT'ları ve `isg_veri_anon` politikası kaldırılmalı; varsayılan yetkiler (`alter default privileges`) `anon` lehine olmaktan çıkarılmalı. İstemci `anon` yerine kullanıcı JWT'si ile yazmalı (R4 Auth). |
| **Bağımlılık** | D6 (RLS/R4) — D5'ten bağımsız yürüyebilir; V-02 düzeltmesi olmadan RLS kapatmak yazmayı büsbütün kırar |
| **Test yöntemi** | T-5: anon anahtarıyla `GET /rest/v1/isg_veri?select=oda&limit=1` → beklenen **boş/401**; `pg_policies` sorgusu (S-1); `has_table_privilege('anon','public.isg_veri','SELECT')` (S-2) |

### V-04 — Git geçmişinde parola ve kişisel e-posta kalıcı

| Alan | Değer |
|---|---|
| **Risk** | P0 |
| **Dosya:satır** | `assets/js/varsayilan-veri.js` geçmiş sürümleri; `README.md:2248` |
| **Kanıt sınıfı** | [Ö] |
| **Doğrudan kanıt** | `git log -S "sifre: '<maskelendi>'" -- assets/js/varsayilan-veri.js` → **2 commit**; `git log -S "<kişisel e-posta>"` → **19 commit**. Bugünkü `origin/main` sürümünde parola boş (`sifre: ''`), yani **düzeltme yalnızca son sürümde**; geçmiş erişilebilir. |
| **Gerçekleşme koşulu** | Deponun kamuya açık olması (paket `homepage` alanı bir GitHub Pages adresi gösteriyor) ve herhangi birinin `git log`/`git show` ile geçmişi okuması |
| **Etkilenen kullanıcı ve veri** | Yönetici parolası, gerçek ad + kişisel e-posta; kurulum yapmış tüm cihazlar |
| **Önerilen düzeltme** | (a) Sızan parola ve adres **artık sır değildir** kabul edilip kimlik rotasyonu yapılmalı; (b) yeni repoya geçiş veya geçmiş yeniden yazımı **yalnız** tüm klonlar/push'lar kontrol altındaysa anlamlıdır — önce (a) yapılmalı; (c) `README.md:2248` kişisel adres `example.invalid` ile değiştirilmeli; (d) yayın öncesi PII taraması eklenmeli. |
| **Bağımlılık** | D1 (PII temizliği) → D2 (yayın kapısı) → sonra geçmiş kararı (D9) |
| **Test yöntemi** | T-6: `git log -S` ile parola/e-posta desen sayımı 0 olmalı (yeni repoda); T-7: `README.md` ve `assets/**` üzerinde e-posta/telefon/TCKN regex taraması |

### V-05 — Canlı giriş ekranı hesap envanterini listeliyor

| Alan | Değer |
|---|---|
| **Risk** | P0 |
| **Dosya:satır** | `origin/main:assets/js/giris.js:30-37` (liste), `:42-44` (farklı hata metinleri) |
| **Kanıt sınıfı** | [Ö] |
| **Doğrudan kanıt** | `30: function kayitliEpostaIpucu() {` … `37: return 'Bu e-posta ile kayıtlı kullanıcı bulunamadı. Kayıtlı hesaplar: ' + liste.join(', ') + '.';`; `42: if (!kullanici) { throw new Error(kayitliEpostaIpucu()); }`; `44:` parola, boş string varsayılanıyla **düz metin** karşılaştırılır ve ayrı bir "Şifre hatalı, yeniden deneyin." metni döner |
| **Gerçekleşme koşulu** | Giriş ekranına herhangi bir e-posta yazılması; yayındaki paket bu sürümü içeriyorsa **oturum gerekmez** |
| **Etkilenen kullanıcı ve veri** | Tüm personel ve yönetici hesaplarının **e-posta adresleri**; ayrıca hesap var/yok, aktif/pasif, parola doğru/yanlış ayrımı |
| **Önerilen düzeltme** | Çalışma ağacındaki `GENEL_KIMLIK_HATASI` yaklaşımı canlıya alınmalı (`giris.js:28-57`); tek genel mesaj, hesap durumu ve parola doğruluğu ayrımı kaldırılmalı. |
| **Bağımlılık** | D3 (canlıya alma) — tek dosya düzeltmesi; D2 ile birlikte yayınlanmalı |
| **Test yöntemi** | T-8: giriş ekranı hata metinleri farklı girdiler için **birebir aynı** olmalı; `test/girisbuluttest.js` benzeri bir birim testi; T-9: `grep -c "Kayıtlı hesaplar"` → 0 |

### V-06 — Yayın kopyası eski giriş akışını taşıyor

| Alan | Değer |
|---|---|
| **Risk** | P0 |
| **Dosya:satır** | `yayin/assets/js/giris.js:28-44`; ilgili `yayin/assets/js/varsayilan-veri.js:32` |
| **Kanıt sınıfı** | [D] |
| **Doğrudan kanıt** | `30: function kayitliEpostaIpucu() {` … `37: return 'Bu e-posta ile kayıtlı kullanıcı bulunamadı. Kayıtlı hesaplar: ' + liste.join(', ') + '.';`; `43: if (kullanici.aktif === false) { throw new Error('Bu kullanıcı pasif durumda, yöneticinizle görüşün.'); }` |
| **Gerçekleşme koşulu** | `yayin/` paketinin yüklenmesi — `yayin/README.md:785` bunu açıkça tarif ediyor; `npm run yayin` mevcut klasörü ezmiyor |
| **Etkilenen kullanıcı ve veri** | Yayın paketini kullanan tüm kurulumlar; kullanıcı e-postaları, hesap durumu |
| **Önerilen düzeltme** | V-01 ile birlikte: `yayin/` imha + güncel kaynaktan üretim; üretim sonrası otomatik PII/parola taraması (`tools/paket-denetle.js`) ve `--hedef` ile boş klasöre üretim |
| **Bağımlılık** | D2 (yayın kapısı) — V-01 ile aynı iş kalemi |
| **Test yöntemi** | T-2: üretilen pakette `Kayıtlı hesaplar`, `sifre:` ve e-posta deseni taraması; T-9 |

---

## §6 P1 bulgular

### §6.0 P1 özet tablosu

| No | Başlık | Ana kanıt |
|---|---|---|
| V-07 | Personel ihracatında TCKN ve telefon maskesiz | `uygulama.js:1685-1698` |
| V-08 | Sağlık ihracatında ek izin ve denetim yok | `uygulama.js:4311-4325`; `yetki.js:1103-1116` |
| V-09 | Sağlık "şifreleme"si sabit anahtarlı XOR | `saglik-takip.js:37-81` |
| V-10 | Tüm veri kümesi her istemciye indiriliyor | `bulut.js:731,1369`; `uygulama.js:47` |
| V-11 | Denetim izi hedef e-posta/adı taşıyor ve buluta gidiyor | `yetki.js:1474-1487`; `bulut.js:1001` |
| V-12 | Yerel yedekler ve geçici çıktılar PII ile dolu | `.gitignore:19-27`; `tools/*-aktar.js` |
| V-13 | `README.md` içinde gerçek kişisel e-posta + yayına kopyalanıyor | `README.md:2248`; `yayin-hazirla.js:31-37` |
| V-14 | Sağlık verisi CLI ile paylaşılan satıra yazılabiliyor | `tools/saglik-aktar.js:493-497` |
| V-15 | Silme sonrası sağlık kaydında kimlik donduruluyor | `depo.js:2058-2076` |

### V-07 — Personel ihracatında TCKN ve telefon maskesiz

- **Risk:** P1
- **Dosya:satır:** `uygulama.js:1685-1698`; ekran maskelemesi `depo.js:1077-1091`; sütun şeması `personel-toplu.js:19-79`
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `return [kisi.sicil, kisi.adSoyad, kisi.tc, kisi.meslek, …, kisi.telefon, kisi.cinsiyet, …];` — `tc` **ham** aktarılır. Ekranda ise `ISG.tcGoster(tc)`, yönetici olmayan için `tcMaskele()` uygular (`depo.js:1083-1091`).
- **Gerçekleşme koşulu:** Personel sayfasında "Güncel listeyi XLSX indir" (`sayfalar.js:391` → `uygulama.js:3014-3015`)
- **Etkilenen kullanıcı ve veri:** Kapsamdaki tüm personel; TCKN, telefon, cinsiyet, ad-soyad
- **Önerilen düzeltme:** İhracatta varsayılan maskeleme (`tcMaskele`), tam TCKN için ayrı yetki + gerekçe; her ihracat `denetimEkle` ile izlenmeli
- **Bağımlılık:** D4 (ihracat denetimi) — D1'den bağımsız
- **Test yöntemi:** T-10: üretilen XLSX hücrelerinde 11 haneli TCKN deseni **olmamalı** (yetkisiz rol); denetim kaydı sayısı +1

### V-08 — Sağlık ihracatında ek izin ve denetim yok

- **Risk:** P1
- **Dosya:satır:** `uygulama.js:4311-4325`; izin tanımı `yetki.js:1103-1116`; liste izni `saglik-takip.js:160-171`
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `var liste = ISG.saglikTakip.listele(UI.kapsam || '', '');` … `ISG.saglikToplu.disaAktar(...)` — `yetki.saglikIzin('disaAktar')` **sorgulanmıyor**. İzin nesnesinde `disaAktar` yalnız `saglikYazarMi()` true ise açılıyor (`yetki.js:1107-1112`), ama çağrılmadığı için **yalnız görüntüleme izni olan** onaylı kullanıcı da tüm sağlık alanlarını (kan grubu, kronik hastalık, ilaç, sevk, çalışma yasağı) XLSX'e aktarabiliyor.
- **Gerçekleşme koşulu:** `saglikYetkiliMi` ile onaylanmış salt-okunur hesap (ör. OSGB Müdürü / Görüntüleyici) sağlık sayfasında "Excel'e aktar"
- **Ek kanıt (test boşluğu):** `test/yetkikapsam.js:199` bu iznin OSGB Müdürü için `false` olduğunu **doğruluyor**. Eksik olan, iznin ihracat ucunda **sorgulanması**: test izin nesnesini koruyor, uç noktayı korumuyor.
- **Etkilenen kullanıcı ve veri:** Özel nitelikli sağlık verisi; onay veren yöneticinin "sadece görüntüleme" niyeti aşılır
- **Önerilen düzeltme:** `saglikIzin('disaAktar')` kapısı eklenmeli; her ihracat denetim iznine yazılmalı; dosyaya gizlilik uyarısı
- **Bağımlılık:** D4 — V-07 ile aynı kapı
- **Test yöntemi:** T-11: salt-okunur onaylı hesap için `saglikExcel()` **hata** vermeli; `saglikIzin('disaAktar')` false dönmeli; denetim kaydı oluşmalı

### V-09 — Sağlık "şifreleme"si sabit anahtarlı XOR

- **Risk:** P1
- **Dosya:satır:** `saglik-takip.js:33-81` (anahtar `:37`, `sifrele/coz :61-81`); çalışma kitabı `saglik-calisma-kitabi.js:70-92`
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `var SIFRE_ANAHTAR = '<sabit metin — maskelendi>';` … `return SIFRE_ISARETI + btoa(xorCevir(bayut(String(metin)), SIFRE_ANAHTAR));` — anahtar istemci paketinde açıktır; işlem yalnızca okuyanı yavaşlatır.
- **Gerçekleşme koşulu:** Tarayıcı diskine, yedek dosyasına veya dışa aktarılmış JSON'a erişen kişi; anahtar `assets/js/saglik-takip.js` içinde okunabilir
- **Etkilenen kullanıcı ve veri:** Tüm sağlık kayıtları (kan grubu, kronik hastalık, ilaç, engel, sevk, notlar)
- **Önerilen düzeltme:** (a) Kısa vadede arayüz/doküman "şifreleme" yerine "gizleme" demeli; (b) gerçek çözüm: paroladan türetilen anahtar (PBKDF2/Argon2) + AES-GCM ya da sağlık verisinin tarayıcıda hiç kalıcılaşmaması; (c) anahtar rotasyonu ve eski kayıtların yeniden şifrelenmesi
- **Bağımlılık:** D5 (kimlik/parola modeli)
- **Test yöntemi:** T-12: `sagliktest.js` genişletilmeli — depo ham metninde alan değeri bulunmamalı **ve** anahtar dosyada sabit olmamalı; yeni şema çözme testi

### V-10 — Tüm veri kümesi her istemciye indiriliyor

- **Risk:** P1
- **Dosya:satır:** `bulut.js:731` (`select=veri,guncelleme`), `bulut.js:1369+` (`tamCek`), `depo.js:1946-1964` (`yukle`), `uygulama.js:47` (`veri()` süzgeci)
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `return '?oda=eq.' + encodeURIComponent(durum.ayar.oda) + '&select=veri,guncelleme';` — satırın **tamamı** indirilir; kapsam süzgeci yalnız görünüm katmanındadır (`yetki.js:487-529`).
- **Gerçekleşme koşulu:** Herhangi bir kullanıcı oturumu; DevTools → Application → Local Storage veya konsolda `ISG.depo.al()`
- **Etkilenen kullanıcı ve veri:** Yetkisi olmayan işyerlerinin personel/TCKN/telefon/olay kayıtları
- **Önerilen düzeltme:** Sunucu tarafı satır/alan düzeyi yetki (R4 Auth + RLS + ayrı tablolar) veya en azından istemciye **kapsam süzgeçli** veri indirmek; `depo.al()` yerine süzgeçli erişim API'si
- **Bağımlılık:** D6 (RLS/R4) — mimari; D3'ten sonra
- **Test yöntemi:** T-13: iki işyeri + iki kullanıcı senaryosu; kullanıcı B'nin `localStorage` içinde işyeri A personeli **bulunmamalı**

### V-11 — Denetim izi hedef e-posta/adı taşıyor ve buluta gidiyor

- **Risk:** P1
- **Dosya:satır:** `yetki.js:1474-1487`; bulut gövdesi `bulut.js:1001`; saklama `depo.js:3256-3266`
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `kayit.hedefEposta = hedef.eposta || '';` … `kayit.ozet = etiket + ': ' + (hedef.adSoyad || '-') + ' (' + (hedef.eposta || '-') + ')';`
- **Gerçekleşme koşulu:** Her yönetim yazması (kullanıcı kaydet/sil, şifre değiştir vb.) — denetim kaydı hem `isgtakip.v4` içine hem paylaşılan JSONB'ye gider
- **Etkilenen kullanıcı ve veri:** Yönetici ve personel adları + e-posta adresleri; işlem geçmişi
- **Önerilen düzeltme:** Denetim kaydında kimlik olarak **`kullaniciId`** tutulmalı, ad/e-posta görünüm katmanında çözülmeli; buluta giden denetim alanı maskelenmeli veya hariç tutulmalı
- **Bağımlılık:** D4 (denetim) — D1 ile birlikte
- **Test yöntemi:** T-14: `denetimEkle` çıktısında `@` ve `hedefEposta` alanı bulunmamalı; bulut gövdesinde denetim maskeleme testi

### V-12 — Yerel yedekler ve geçici çıktılar PII ile dolu

- **Risk:** P1
- **Dosya:satır:** `.gitignore:18-27` (bilinçli olarak dışlanmış); `tools/personel-aktar.js:163-168`; `tools/saglik-aktar.js:128-133`; `tools/plan-aktar.js:160-165`
- **Kanıt sınıfı:** [Ö] + [D]
- **Doğrudan kanıt:** Ölçüm — `yedek-personel/`: 3 dosya / 705.537 B; `yedek-saglik/`: 1 dosya / 1.029.103 B; `yedek-plan/`: 2 dosya / 1.955.188 B; `out-aski1-hazir.xlsx`: ~1,06 MB (tek sayfa); `saglik-yazim.txt`: ~1.164 satırlık sağlık listesi raporu. Kod: `fs.writeFileSync(yol, JSON.stringify(satir, null, 2), 'utf8');`
- **Gerçekleşme koşulu:** CLI araçlarının `--bulut`/`--yerel` ile çalıştırılması; dosyalar diskte kalıcı
- **Etkilenen kullanıcı ve veri:** Personel (TCKN/telefon), sağlık, plan; gerçek çalışan listeleri
- **Önerilen düzeltme:** Yedeklerde alan maskeleme + tamamlayıcı şifreleme; saklama süresi ve otomatik imha; `--yedek` klasörünün depo dışında ve erişim kontrollü olması; mümkünse yedek hiç yazılmaması (bulut anlık görüntüsü yeterli)
- **Bağımlılık:** D7 (yerel veri hijyeni)
- **Test yöntemi:** T-15: yedek dosyasında 11 haneli TCKN ve telefon deseni bulunmamalı; dosya izinleri kontrolü

### V-13 — `README.md` içinde gerçek kişisel e-posta + yayına kopyalanıyor

- **Risk:** P1
- **Dosya:satır:** `README.md:2248`; yayın beyaz listesi `tools/yayin-hazirla.js:31-37`
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `README.md:2248` satırında geçiş notu olarak **gerçek kişisel e-posta adresi** yer alıyor (değer maskelendi). `yayin-hazirla.js` beyaz listesinde `'README.md'` var (`:36`), yani 163 KB'lik belge **olduğu gibi yayına** kopyalanıyor.
- **Gerçekleşme koşulu:** README'nin yayına yüklenmesi; depo kamuya açıksa doğrudan Git üzerinden okunması
- **Etkilenen kullanıcı ve veri:** Kişisel e-posta adresi; ayrıca README'deki iç güvenlik notları (saldırı yüzeyi tarifi)
- **Önerilen düzeltme:** Adres `example.invalid` ile değiştirilmeli; README yayın paketine **alınmamalı** (kullanıcı dokümanı ayrı dosyada tutulmalı)
- **Bağımlılık:** D1 + D2
- **Test yöntemi:** T-7: `README.md` ve `yayin/README.md` üzerinde e-posta regex taraması → 0

### V-14 — Sağlık verisi CLI ile paylaşılan satıra yazılabiliyor

- **Risk:** P1
- **Dosya:satır:** `tools/saglik-aktar.js:404` (şifreleme), `:493-497` (`PATCH`), `:438-441` (konsol/rapor örneği), `:46` (rapor dosyası)
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `kayit[alan] = (ISG.saglikGizliAlanlar.indexOf(alan) > -1 && deger) ? ISG.saglikTakip.sifrele(deger) : deger;` … `return bulutIste('?oda=eq.' + …, { method: 'PATCH', body: { veri: gonderilecek, … } });`; ayrıca `yaz('ÖRNEK KAYIT       : ' + (ornekKisi.adSoyad || '?') + … + ' · sonuç: "' + String(ornekDuz.sonMuayene …).slice(0, 40) + '" …)` — **çözülmüş** örnek, konsola ve rapor dosyasına yazılır.
- **Gerçekleşme koşulu:** `node tools/saglik-aktar.js <xlsx> --bulut --yaz`
- **Etkilenen kullanıcı ve veri:** Sağlık kayıtları (sabit anahtarla "şifreli"), personel adı + muayene sonucu terminalde/rapor dosyasında
- **Önerilen düzeltme:** Sağlık verisi paylaşılan satıra **hiç yazılmamalı** (ayrı tablo + RLS + gerçek şifreleme olmadan); en azından `--bulut` sağlık için kapatılmalı; log/rapor çıktısından kişi verisi çıkarılmalı
- **Bağımlılık:** D6 (RLS) + D5 (anahtar modeli)
- **Test yöntemi:** T-16: `--bulut --yaz` sağlık için reddedilmeli; rapor dosyasında ad/sonuç bulunmamalı

### V-15 — Silme sonrası sağlık kaydında kimlik donduruluyor

- **Risk:** P1
- **Dosya:satır:** `depo.js:2058-2076` (`saglikEtiketDondur`), `:2215-2224` (`personelSil`), `:2226-2240` (`personelTemizle`); arayüz bilgisi `uygulama.js:3001-3011`
- **Kanıt sınıfı:** [D]
- **Doğrudan kanıt:** `/* Muayene kayıtları (saglikTakip) personel ya da işyeri silindiğinde SİLİNMEZ: geçmiş işyeri muayenesi bulguları mevzuat gereği saklanır. */` — kişinin adı/sicili kayda yazılır (`saglikEtiketSinla` `:2068-2075`).
- **Gerçekleşme koşulu:** Personel silme/temizleme; ardından sağlık listesi veya dışa aktarım
- **Etkilenen kullanıcı ve veri:** İşten ayrılan çalışanın ad-soyad, sicil ve sağlık bulguları
- **Önerilen düzeltme:** Mevzuat gereği saklama **korunmalı**, ancak: (a) saklama süresi ve hukuki dayanak yazılı olmalı; (b) süre sonunda otomatik anonimleştirme; (c) "silinmiş personel" kaydına erişim yalnız işyeri hekimi/yönetici ile sınırlı olmalı; (d) ilgili kişi talebinde anonimleştirme prosedürü
- **Bağımlılık:** D8 (saklama politikası)
- **Test yöntemi:** T-17: personel silindikten sonra (politika uygulandığında) sağlık kaydında ad/sicil maskeli veya anonim olmalı; saklama süresi alanı bulunmalı

---

## §7 P2 bulgular

### V-16 — Denetim izi hem sınırlı hem silinebilir

- **Risk:** P2
- **Dosya:satır:** `depo.js:3256-3266` (400 kayıt sınırı), `:3268-3272` (`denetimTemizle`)
- **Kanıt sınıfı:** [D]
- **Kanıt:** `if (veri.denetim.length > 400) { veri.denetim = veri.denetim.slice(0, 400); }` ve `veri.denetim = [];` — iz hem kırpılır hem tek çağrıyla silinir; silme de denetlenmez.
- **Gerçekleşme koşulu:** 400'den fazla işlem veya yetkili bir hesabın temizleme çağrısı
- **Etki:** Hesap verebilirlik kaybı; kötüye kullanımda iz kalmaz
- **Düzeltme:** Denetim kaydı append-only olmalı (ayrı tablo, silme/UPDATE politikası yok); kırpma yerine arşivleme; temizleme yalnız saklama süresiyle ve kendi kaydını üreterek
- **Bağımlılık:** D4
- **Test:** T-14b: `denetimTemizle()` reddedilmeli veya denetim kaydı üretmeli; 401. kayıtta kırpma olmamalı

### V-17 — Oturum süresi yok

- **Risk:** P2
- **Dosya:satır:** `yetki.js:155-173` (`oturumOku`), `:198-207` (`oturumAc`)
- **Kanıt sınıfı:** [D]
- **Kanıt:** Kayıt yalnız `{ kullaniciId, giris }`; `oturumOku()` zaman aşımı denetlemez, `giris` alanı hiç okunmaz.
- **Gerçekleşme koşulu:** Paylaşılan/ortak cihazda tarayıcının açık bırakılması
- **Etki:** Fiziksel erişimi olan kişi önceki kullanıcının yetkileriyle çalışabilir
- **Düzeltme:** Boşta kalma süresi (ör. 30 dk) + mutlak süre; süre aşımında `oturumYaz(null)`; kritik işlemlerde yeniden doğrulama
- **Bağımlılık:** D5
- **Test:** T-18: sahte `giris` zamanı ile `oturum()` null dönmeli

### V-18 — Tüm veri tarayıcı diskinde düz metin; cihazdaki her hesap görür

- **Risk:** P2
- **Dosya:satır:** `depo.js:1936` (`isgtakip.v4`), `depo.js:1911` (`al: function () { return depoDurumu.veri; }`)
- **Kanıt sınıfı:** [D]
- **Kanıt:** Tek anahtar, tek nesne; oturumdan bağımsız. `ISG.depo.al()` global olarak erişilebilir.
- **Gerçekleşme koşulu:** Aynı tarayıcı profilinde ikinci kullanıcı (ör. görüntüleyici) veya cihaza fiziksel/uzaktan erişim
- **Etki:** Kapsam dışı işyerleri, TCKN, telefon, parola
- **Düzeltme:** Kullanıcı bazlı şifreli kasa (parola türevli anahtar) veya oturum kapanışında hassas alanların temizlenmesi; ortak cihaz uyarısı
- **Bağımlılık:** D5 + D7
- **Test:** T-19: iki hesap arasında geçişte `localStorage` hassas alanları önceki hesaba ait olmamalı

### V-19 — Belgeler veri kümesinin içinde (base64) taşınıyor

- **Risk:** P2
- **Dosya:satır:** `uygulama.js:998-1030` (indirme/gösterme), `bulut.js:999` (`belgeler` beyaz listede), `depo.js:1936`
- **Kanıt sınıfı:** [D]
- **Kanıt:** `new global.Blob([baytlar], { type: tur })` ve `belge.icerik` alanı doğrudan veri nesnesinde.
- **Gerçekleşme koşulu:** Belge yüklenmesi (ör. sağlık raporu, kimlik fotokopisi)
- **Etki:** Nitelikli kişisel veri; JSONB boyutu ve kopya sayısı artar
- **Düzeltme:** Belgeler ayrı nesne deposunda (Supabase Storage) + imzalı URL + RLS; veri kümesinde yalnız referans
- **Bağımlılık:** D6
- **Test:** T-20: `isg_veri.veri` gövdesinde base64 içerik bulunmamalı

### V-20 — Form hataları konsola nesne olarak yazılıyor

- **Risk:** P2
- **Dosya:satır:** `uygulama.js:3755-3756`, `:3795-3796`, `:4492`
- **Kanıt sınıfı:** [D]
- **Kanıt:** `global.console.error('[form:' + formId + ']', hata);` — hata nesnesi serbestçe yazılır. Bazı hata metinleri e-posta içerir (`depo.js:3040-3041`).
- **Gerçekleşme koşulu:** Form doğrulama hatası; kullanıcı DevTools açıksa
- **Etki:** Düşük düzeyde PII (e-posta) konsol geçmişinde
- **Düzeltme:** Konsola yalnız hata kodu; kullanıcıya genel mesaj
- **Bağımlılık:** D1
- **Test:** T-21: konsol çıktısında `@` bulunmamalı

### V-21 — `disariAktar()` global yetkide parolaları döndürüyor

- **Risk:** P2
- **Dosya:satır:** `depo.js:2013-2015`; `yetki.js:493` (`tumunuGorur` → `return veri;`)
- **Kanıt sınıfı:** [D]
- **Kanıt:** `disariAktar: function () { return JSON.stringify(depo.gorunum(), null, 2); }` — `gorunum()` global yetkide **ham veriyi** döndürür; `kullanicilar[].sifre` dâhil.
- **Gerçekleşme koşulu:** Konsoldan `ISG.depo.disaAktar()` veya bir araç bu API'yi kullanırsa
- **Etki:** Dışa aktarılan JSON'da düz metin parola (V-12 ile birleşince diskte kalıcı)
- **Düzeltme:** `disariAktar` her zaman hassas alanları çıkarmalı; ayrı "tam yedek" yolu yetki + gerekçe + şifreleme istemeli
- **Bağımlılık:** D1 + D7
- **Test:** T-22: `disariAktar()` çıktısında `"sifre"` bulunmamalı

---

## §8 P3 bulgular

### V-22 — Parola modeli: özet yok, asgari uzunluk 8, kilitleme yok

- **Risk:** P3 (kabul edilmiş tasarım sınırı, kayıt altına alınmalı)
- **Dosya:satır:** `giris.js:56` (düz karşılaştırma), `varsayilan-veri.js:38` (`SIFRE_MIN_UZUNLUK = 8`), `depo.js:3062-3075`
- **Kanıt sınıfı:** [D]
- **Kanıt:** `if (String(kullanici.sifre || '') !== String(sifre || '')) { throw kimlikHatasi(); }`
- **Etki:** Veri sızıntısı hâlinde tüm parolalar anında kullanılabilir; çevrimdışı kırma gerekmez
- **Düzeltme:** Sunucu tarafı kimlik (Supabase Auth) + parola özeti; istemcide parola hiç saklanmamalı; deneme sınırı
- **Bağımlılık:** D5 (mimari)
- **Test:** T-23: veri modelinde `sifre` alanı bulunmamalı (Auth'a geçildikten sonra)

### V-23 — Arayüz tercihi `localStorage`'da

- **Risk:** P3
- **Dosya:satır:** `uygulama.js:390`, `:4609`
- **Kanıt sınıfı:** [D]
- **Kanıt:** `global.localStorage.setItem('isgtakip.menu', acik ? 'acik' : 'kapali');`
- **Etki:** Kişisel veri yok; yalnız cihaz tercihi
- **Düzeltme:** Gerek yok; belgelemek yeterli
- **Bağımlılık:** —
- **Test:** —

### V-24 — `isgtakip.bulut` içinde anon anahtar ve oda kodu

- **Risk:** P3 (anon anahtar tasarım gereği herkese açık; oda kodu ortak sır)
- **Dosya:satır:** `bulut.js:21-25`, `:112-128`; kaynak `bulut-kimlik.js:32-40`
- **Kanıt sınıfı:** [D]
- **Kanıt:** `global.localStorage.setItem(anahtar, JSON.stringify(deger));` — `url`, `anahtar`, `oda` düz metin
- **Etki:** Cihaza erişen kişi oda kodunu öğrenir; V-03 kapatılmadıkça doğrudan veri erişimi
- **Düzeltme:** Oda kodunu sır olarak kullanmayı bırakmak (RLS + Auth); cihazda saklamak zorunluysa en azından kullanıcı bazlı erişim
- **Bağımlılık:** D6
- **Test:** T-5 ile birlikte değerlendirilir

---

## §9 Sekiz sorunun ayrıntılı cevabı

### Q1 — Hangi kişisel veriler hangi dosyalarda ve hangi mekanizmalarla saklanıyor?

**Cevap.** Üç katman vardır: (1) tarayıcı `localStorage`, (2) tek Supabase JSONB satırı,
(3) disk üzerindeki yedek/çıktı dosyaları. Ayrıntılı envanter §3'te; özet:

| Veri türü | Nerede | Mekanizma | Kanıt |
|---|---|---|---|
| Personel kimliği (ad, TCKN, telefon, cinsiyet, sicil) | `isgtakip.v4` + JSONB `personel` | Düz JSON / JSONB | `personel-toplu.js:19-79`; `bulut.js:998` |
| Kullanıcı hesabı (ad, e-posta, **parola**) | `isgtakip.v4` + JSONB `kullanicilar` | Düz JSON; canlıda **parola dâhil** | `depo.js:3027-3054`; `origin/main:bulut.js:372` |
| Sağlık (kan grubu, kronik, ilaç, sevk, yasak) | `isgtakip.saglik.kasa`; CLI ile JSONB | Sabit anahtarlı XOR + base64 | `saglik-takip.js:37-91`; `tools/saglik-aktar.js:493` |
| Belgeler (base64) | `isgtakip.v4` + JSONB `belgeler` | Düz JSON | `uygulama.js:998-1030` |
| İşlem izi (kim, kime, ne) | `isgtakip.v4` + JSONB `denetim` | Düz JSON | `yetki.js:1474-1487` |
| Oturum | `isgtakip.oturum` | `kullaniciId` + zaman | `yetki.js:9,157-171` |
| Erişim sırrı (URL, anon anahtar, oda) | `isgtakip.bulut` + `bulut-kimlik.js` | Düz metin | `bulut.js:21-25`; `bulut-kimlik.js:32-40` |

**Güven düzeyi:** Yüksek [D]. **Sınır:** Canlı satırın **bugünkü** içeriği ölçülmedi (E-1).

### Q2 — Sağlık verileri buluta veya başka kullanıcılara aktarılıyor mu?

**Cevap — dört ayrı kanal, dördü de farklı sonuç veriyor.**

| Kanal | Aktarılıyor mu? | Kanıt | Sınıf |
|---|---|---|---|
| Tarayıcı → Supabase (çalışma ağacı) | **Hayır** | `kopya.saglikTakip = []` (`bulut.js:1019`); `depo.js:1932,1949` | [D] |
| Tarayıcı → Supabase (`origin/main` canlı) | **Doğrudan hayır**, ama `saglikTakip` anahtarı gövdede gider; eski satırlarda dolu olabilir | `origin/main:bulut.js:372`; `depo.js` kasa kullanımı (9 eşleşme) | [Ö] + [Ç] |
| CLI → Supabase | **Evet** | `tools/saglik-aktar.js:404,493-497` | [D] |
| Aynı cihazdaki başka kullanıcı | **Dolaylı evet** | `isgtakip.saglik.kasa` tek anahtar; anahtar istemcide (`saglik-takip.js:37`) | [D] |
| XLSX dışa aktarımı | **Evet** (bilinçli) | `uygulama.js:4315-4320` | [D] |

**Sonuç:** "Sağlık verisi buluta hiç gitmez" ifadesi **yalnız tarayıcı istemcisi** için doğrudur;
CLI aracı, dışa aktarım ve ortak cihaz bu ifadeyi çürütür. Ayrıca "şifreli" etiketi yanıltıcıdır (V-09).

### Q3 — Kullanıcı parolaları hangi aşamalarda okunuyor, saklanıyor veya aktarılıyor?

| Aşama | Ne oluyor | Kanıt |
|---|---|---|
| Hesap oluşturma | Yönetici parolayı **düz metin** yazar | `depo.js:3027-3054` (alan doğrudan `kayit` içinde) |
| İlk kurulum | Parola düz metin atanır, `sifreDegisim` damgalanır | `depo.js:3149-3172`; `giris.js:128-154` |
| Değiştirme | Düz metin üzerine yazılır | `depo.js:3062-3075` |
| Saklama | `isgtakip.v4` içinde düz metin | `depo.js:1936` |
| Doğrulama | Düz metin eşitlik | `giris.js:56` |
| Bulut (çalışma ağacı) | Alan **çıkarılır**; gelen parola güvenilmez | `bulut.js:1020-1029`; `depo.js:3105-3137` |
| Bulut (canlı `origin/main`) | **Tüm kayıt, parola dâhil, PATCH/POST edilir** | `origin/main:bulut.js:372,387,397` |
| Dışa aktarım | Global yetkide `disariAktar` parolayı içerir | `depo.js:2013-2015`; `yetki.js:493` |
| Yedek | CLI tam satırı diske yazar | `tools/personel-aktar.js:163-168` |
| Denetim izi | Parola **yazılmaz** (iyi) | `yetki.js:1474-1487` |

**Güven düzeyi:** Yüksek [D]/[Ö].

### Q4 — Kullanıcı yetkisi olmayan bir işyerinin verisine erişebilir mi?

**Cevap: Arayüzde hayır, veriye fiilen evet.** Beş yol ayrı ayrı değerlendirildi:

| Yol | Sonuç | Kanıt | Sınıf |
|---|---|---|---|
| Ekran/rapor görünümü | **Engelli** — `kapsamliVeri` işyeri süzgeci uygular | `yetki.js:487-560`; `uygulama.js:47` | [D] |
| Yazma işlemleri | **Engelli** — sarmalayıcı kapsam denetler | `yetki.js:1840-1860`; `yetki.js:285-288` | [D] |
| İçe aktarma (`iceAktar`) | **Engelli** — kapsam dışı kayıt reddedilir | `yetki.js` (`iceAktarDenetle`), test `test/yetkikapsam.js:500-502` | [D]/[Ö] |
| İstemci belleği / `localStorage` | **Açık** — tam veri kümesi indirilir | `bulut.js:731`; `depo.js:1911,1936` | [D] |
| Sunucu (anon anahtar) | **Açık** (V-03) | `20261112…:27`; `bulut-kimlik.js:34-40` | [D]/[Ç] |

**Yorum.** Yetkilendirme **görünüm katmanında doğru** kurgulanmış; ancak gizlilik
**istemci tarafında uygulanamaz**. Tam veri kümesi cihaza indiği için "yetkisiz işyeri verisi"
teknik olarak erişilebilir durumdadır. Gerçek sınır sunucuda olmalıdır (D6).

### Q5 — OSGB Müdürü, İSG Uzmanı ve Sistem Yöneticisi için veri görünürlüğü doğru ayrılmış mı?

**Cevap: Rol tanımları doğru, uygulama uçlarında iki delik var.**

- Tanımlar: `yetki.js:11-54`. OSGB Müdürü `kurumKapsami + saltOkunur`; Yetkili (İSG uzmanı)
  atandığı işyerleri; Sistem Yöneticisi `tumIsyerleri`.
- Kapsam hesabı: `kapsamHesapla` (`yetki.js:259-279`) — kurum kapsamı, atama, sistem ayrımı doğru.
- Sağlık: `saglikGoruntule` (`yetki.js:1085-1094`) — yönetim rolü tek başına yetmez; atama + onay aranır.
- **Delik 1:** Sağlık **dışa aktarımında** `saglikIzin('disaAktar')` sorgulanmıyor → salt-okunur onaylı
  hesap tüm sağlık verisini XLSX'e alabilir (V-08).
- **Delik 2:** Personel XLSX'inde TCKN maskelenmiyor → OSGB Müdürü (kurumu için meşru) ve
  Görüntüleyici (görmemeli) aynı ham veriyi alır (V-07).
- Ayrıca tüm roller veri kümesinin tamamını cihazda taşır (V-10) — rol ayrımı **görünümde** kalır.

Ayrıntılı matris §10.

### Q6 — Tarayıcı geliştirici araçları üzerinden hassas verilere erişim mümkün mü?

**Evet.** Beş kanıt:

1. `localStorage['isgtakip.v4']` → personel TCKN/telefon, kullanıcı parolaları, denetim izi (`depo.js:1936`).
2. `localStorage['isgtakip.saglik.kasa']` → sağlık alanları; anahtar kodda olduğu için çözülebilir (`saglik-takip.js:37`).
3. Konsolda `ISG.depo.al()` → tüm nesne (`depo.js:1911`); `ISG.depo.disaAktar()` → JSON (`:2013`).
4. Network sekmesi → `PATCH`/`POST` gövdesinde tüm veri (canlıda parola dâhil) (`origin/main:bulut.js:387,397`).
5. `localStorage['isgtakip.bulut']` → URL + anon anahtar + oda kodu; istek **elle tekrarlanabilir** (`bulut.js:21-25`).

**Not:** Bu, "yetkisiz kişi" senaryosunun en kısa yoludur; oturum açmış **her** kullanıcı için geçerlidir.

### Q7 — Eski yayın dosyalarında veya yedeklerde hassas veri kalmış mı?

**Evet — altı ayrı yerde.** Hepsi `.gitignore` ile depo dışında tutulmuş, ancak **diskte duruyor**
ve `yayin/` için README yükleme talimatı veriyor.

| Yer | Ölçüm [Ö] | İçerik | Risk |
|---|---|---|---|
| `yayin/assets/js/varsayilan-veri.js:32` | 11.506 B dosya | Düz metin yönetici parolası + gerçek ad/e-posta | P0 (V-01) |
| `yayin/assets/js/giris.js:30-44` | 26.392 B dosya | Hesap envanteri, ayrıştırıcı hata metinleri | P0 (V-06) |
| `yayin/assets/js/bulut.js:372` | 29.426 B dosya | Tam veri kümesini yazan eski istemci | P0 (V-02 ile aynı sınıf) |
| Git geçmişi (`varsayilan-veri.js`, `README.md`) | 2 + 19 commit | Parola ve kişisel e-posta kalıcı | P0 (V-04) |
| `yedek-personel/`, `yedek-saglik/`, `yedek-plan/` | 3 + 1 + 2 dosya, ~3,7 MB | Tam veri satırı JSON (TCKN/telefon/sağlık) | P1 (V-12) |
| `out-aski1-hazir.xlsx`, `saglik-yazim.txt`, `saglik-analiz.txt`, `test-baseline.txt` | ~1,06 MB + ~1.164 satır | Gerçek çalışan listesi / sağlık raporu | P1 (V-12) |

Ek ölçüm: `test/pg-sonuc-20261118-1235.csv` 114 satır, e-posta deseni **0** — bu dosyada kişisel
veri izi bulunmadı. `test/Resimler.lnk` 806 B'lik bir kısayol; içerik denetlenmedi (E-4).

> `yayin/` klasörü **depoya girmiyor** (`.gitignore:9`), yani Git üzerinden sızmıyor;
> risk, klasörün **olduğu gibi hosting'e yüklenmesidir** (`yayin/README.md:785`).

### Q8 — Verilerin silinmesi veya kullanıcı yetkisinin kaldırılması sonrasında eski kopyalar kalıyor mu?

**Evet — altı kalıntı türü.**

| Silme işlemi | Kalıntı | Kanıt | Değerlendirme |
|---|---|---|---|
| Personel silme | Sağlık kaydında **ad + sicil dondurulur** | `depo.js:2058-2076,2215-2224` | Mevzuat gereği; saklama süresi tanımsız (V-15) |
| Kullanıcı silme | `denetim` kayıtları (ad + e-posta), `ayarlar.kullanici` | `yetki.js:1474-1487`; `depo.js:3174-3180` | Denetim izi kalmalı, ama PII taşımamalı (V-11) |
| Sağlık kaydı silme | Yalnız kasa dizisinden çıkar; **dışa aktarılmış XLSX/JSON** kalır | `depo.js:3293`; `uygulama.js:4311-4325` | İhracat envanteri yok (V-08) |
| Bulut satırı | Mezar taşı yalnız **zaman damgası** tutar (iyi), ancak eski sürüm yedeği sunucuda kalabilir | `depo.js:1717-1747`, `MEZAR_OMRU_GUN = 120` (`:1331`) | 120 gün sonra budanır; sunucu yedeği ölçülmedi (E-1) |
| Yetki kaldırma / pasifleştirme | Tarayıcıdaki `isgtakip.v4` kopyası **silinmez**; oturum kaydı yalnız `aktif===false` ile düşer | `yetki.js:177-182`; `depo.js:1936` | Ortak cihazda veri kalır (V-18) |
| Yedek dosyaları | `yedek-*` klasörleri ve `out-*` çıktıları süresiz | `.gitignore:18-27` | Saklama/imha yok (V-12) |
| Git geçmişi | Silinen kayıtlar önceki commit'lerde | V-04 | Geri döndürülemez (parola için P0) |

---

## §10 Rol × veri görünürlüğü matrisi

Kanıt: `yetki.js:11-54` (roller), `:259-279` (kapsam), `:487-560` (görünüm),
`:1077-1116` (sağlık), `uygulama.js:1685-1698` (personel ihracatı).

| Veri / işlem | Sistem Yöneticisi | Yönetici | OSGB Müdürü | İSG Uzmanı (Yetkili) | Görüntüleyici |
|---|---|---|---|---|---|
| İşyeri kapsamı | Tümü | Atandığı | Kendi kurumu | Atandığı | Atandığı |
| Personel listesi | Tümü | Kapsamı | Kurumu (salt okunur) | Kapsamı | Kapsamı (salt okunur) |
| Personel TCKN ekranda | Ham (`tcGoster`) | Ham | **Maskeli** | **Maskeli** | **Maskeli** |
| Personel XLSX | Ham TCKN | Ham TCKN | **Ham TCKN** | **Ham TCKN** | **Ham TCKN** (V-07) |
| Kullanıcı listesi | Tümü | Kapsamı | Kurumu (şifresiz özet) | Yalnız kendisi | Yalnız kendisi |
| Sağlık görüntüleme | Var (≥1 işyeri) | Kapsamı varsa | Yalnız onaylıysa | Yalnız onaylıysa | Yalnız onaylıysa |
| Sağlık yazma/silme | Var | Var | **Yok** | **Yok** | **Yok** |
| Sağlık XLSX | Var | Var | **Onaysız da var** (V-08) | **Onaysız da var** (V-08) | **Onaysız da var** (V-08) |
| Denetim izi | Tümü | Kapsamı | Kurumu | Kendi işlemleri | Kendi işlemleri |
| Onay kuyruğu kararı | Var | Var | **Yok** | **Yok** | **Yok** |
| Tüm veri kümesi (bellek) | Var | Var | Var | Var | Var (V-10) |

**Değerlendirme.**

- Rol **tanımı** ile **fiilî erişim** çoğu satırda tutarlı; iki satır (personel XLSX, sağlık XLSX)
  tanımla çelişiyor.
- OSGB Müdürü'nün "mesleki kayıtlara dokunmaz" kuralı yazma uçlarında korunuyor; **okuma ihracatı**
  bu kuralın dışında kalmış.
- Görüntüleyici için "kesinlikle salt okunur" doğru; ancak **ham TCKN'li dosya indirebiliyor** —
  salt okunurluk ile gizlilik aynı şey değildir.
- Tüm rollerin cihazında tam veri kümesi bulunması, rol ayrımını **kozmetik** hâle getiriyor.

---

## §11 Önerilen düzeltme planı (bağımlılık sırasına göre)

> Bu bölüm **plândır**; R19 kapsamında hiçbir adım uygulanmadı.

| Sıra | İş kalemi | Kapattığı bulgular | Bağımlılık | Kabul testi |
|---|---|---|---|---|
| **D0** | **Acil müdahale (kod dışı):** yayını geçici kapat veya erişimi kısıtla; yönetici parolasını ve oda kodunu değiştir; anon anahtarı döndür | V-01, V-02, V-03, V-04 | — | Anon anahtarla satır okunamıyor; eski parola ile giriş yapılamıyor |
| **D1** | Kaynak PII temizliği: `varsayilan-veri.js` nötr ad/e-posta; `README.md:2248`; tüm kişisel adreslerin `example.invalid`'e çevrilmesi | V-04, V-13 | — | T-7 → 0 eşleşme |
| **D2** | Yayın kapısı: `yayin/` imhası + `--hedef` ile boş klasöre üretim; beyaz listeden `README.md` çıkarılması; `tools/paket-denetle.js` (parola/PII/anahtar deseni) | V-01, V-06, V-13 | D1 | T-1, T-2 → 0 bulgu; paket üretimi mevcut klasöre yazmıyor |
| **D3** | Güvenli istemcinin canlıya alınması: `GOVDE_ALANLARI`, `sifreAktarimi`, `yazmaEngeli`, genel kimlik hatası; `ISG_OTOMATIK_PUSH=0` ile kontrollü commit + doğrulama | V-02, V-05 | D2 | T-3, T-4, T-8, T-9 |
| **D4** | İhracat ve denetim kapısı: TCKN maskeleme, `saglikIzin('disaAktar')`, her ihracat için denetim kaydı, denetimde PII yerine kimlik | V-07, V-08, V-11 | D3 | T-10, T-11, T-14 |
| **D5** | Kimlik/parola modeli: Supabase Auth, parolanın veri modelinden çıkarılması, oturum süresi, sağlık için parola türevli gerçek şifreleme | V-09, V-17, V-22 | D6 (Auth altyapısı) | T-12, T-18, T-23 |
| **D6** | Sunucu tarafı yetki: `anon` kapatma (`20261113`), `ALTER DEFAULT PRIVILEGES` düzeltmesi, ayrı tablolar (personel/sağlık/denetim/belge), Storage + imzalı URL | V-03, V-10, V-14, V-19, V-24 | — (D3 ile paralel yürüyebilir) | T-5, T-13, T-16, T-20; S-1, S-2 |
| **D7** | Yerel veri hijyeni: yedeklerde maskeleme/şifreleme + saklama süresi; `disariAktar` hassas alan çıkarma; ortak cihaz temizliği | V-12, V-18, V-21 | D1, D5 | T-15, T-19, T-22 |
| **D8** | Saklama ve imha politikası: sağlık saklama süresi + hukuki dayanak, süre sonunda anonimleştirme, ilgili kişi talebi prosedürü | V-15 | D5 | T-17 |
| **D9** | Geçmiş kararı: sızan kimlik rotasyonu sonrası yeni depo veya geçmiş yeniden yazımı; kamuya açık klonların denetimi | V-04 | D0, D1 | T-6 |
| **D10** | Yönetişim: KVKK aydınlatma metni, veri işleyen sözleşmesi (Supabase), veri envanteri ve saklama tablosunun bu raporla eşleştirilmesi | Tümü | D1-D9 | Doküman incelemesi |

### §11.1 Sıra gerekçesi

1. **D0** kod beklemez; sızan kimlik ve açık RLS **şimdi** risk üretiyor.
2. **D1 → D2 → D3** zinciri, aynı hatanın tekrar yayınlanmasını engeller: önce kaynak temiz,
   sonra paket kapısı, sonra canlı.
3. **D4** hızlı kazanç: iki ihracat ucu ve denetim, mimari değişiklik gerektirmez.
4. **D6**, **D5**'ten önce yürüyebilir; ancak D5 (Auth) tamamlanmadan istemci parola taşımayı
   bırakamaz. D6 olmadan D5 tek başına yazmayı kırar.
5. **D7-D10** politika ve hijyen katmanı; teknik düzeltmeler oturmadan anlamlı olmaz.

---

## §12 Test yöntemleri

Mevcut altyapı kullanılabilir: `tools/kontrol.js` (jsdom duman testleri), `test/girisbuluttest.js`
(sahte PostgREST, gövde yakalama `durum.gonderiler`), `test/sifirlamaguvenlik_test.js` (13. senaryo:
gövdede düz metin parola yok), `test/sagliktest.js`, `test/senkrontest.js`, `test/yetkikapsam.js`.

| Kod | Test | Tür | Nereye eklenir |
|---|---|---|---|
| T-1 | `yayin/` ağacında `sifre:` alanı, e-posta ve JWT deseni taraması | Statik | `tools/paket-denetle.js` (yeni) |
| T-2 | Üretilen yeni pakette aynı tarama + `Kayıtlı hesaplar` dizesi yok | Statik | `tools/yayin-hazirla.js` sonrası |
| T-3 | Bulut gövdesinde `"sifre"` alt dizesi yok | Birim | `test/sifirlamaguvenlik_test.js` (13) genişletme |
| T-4 | Gövde yalnız beyaz listedeki üst düzey alanları içerir | Birim | `test/girisbuluttest.js` |
| T-5 | Anon anahtarla satır okuma/yazma reddedilir | Entegrasyon (canlı) | §13 S-1/S-2 + curl |
| T-6 | `git log -S` ile parola/e-posta deseni 0 | Statik | CI adımı |
| T-7 | `README.md`, `assets/**` e-posta/telefon/TCKN taraması | Statik | `tools/paket-denetle.js` |
| T-8 | Giriş hataları tüm girdilerde birebir aynı metin | Birim | `test/girisbuluttest.js` |
| T-9 | `grep -c "Kayıtlı hesaplar"` → 0 | Statik | CI |
| T-10 | Personel XLSX'te ham TCKN yok (yetkisiz rol) | Birim | `tools/kontrol.js` |
| T-11 | Salt-okunur onaylı hesap sağlık XLSX alamaz | Birim | `test/sagliktest.js` |
| T-12 | Sağlık kasasında düz metin alan değeri yok + anahtar sabit değil | Birim | `test/sagliktest.js` |
| T-13 | Kullanıcı B'nin deposunda işyeri A personeli yok | Entegrasyon | `test/yetkikapsam.js` |
| T-14 | Denetim kaydında `@`/`hedefEposta` yok | Birim | `test/yetkirol_test.js` |
| T-14b | `denetimTemizle` reddedilir veya iz bırakır | Birim | `test/yetkirol_test.js` |
| T-15 | Yedek dosyasında TCKN/telefon deseni yok | Statik | `tools/paket-denetle.js` |
| T-16 | `saglik-aktar --bulut --yaz` reddedilir; raporda kişi verisi yok | CLI | `tools/kontrol.js` |
| T-17 | Personel silindikten sonra sağlık kimliği maskeli/anonim | Birim | `test/sagliktest.js` |
| T-18 | Süresi geçmiş oturum reddedilir | Birim | `test/yetkirol_test.js` |
| T-19 | Hesap değişiminde hassas alanlar taşınmaz | Birim | `test/kullanicitest.js` |
| T-20 | `isg_veri.veri` içinde base64 belge yok | Entegrasyon | §13 S-3 |
| T-21 | Konsol çıktısında `@` yok | Birim | `tools/kontrol.js` |
| T-22 | `disariAktar()` çıktısında `"sifre"` yok | Birim | `tools/kontrol.js` |
| T-23 | Veri modelinde `sifre` alanı yok (Auth sonrası) | Birim | `test/kullanici*` |

**Not (test boşluğu haritası):**

- **T-10:** maskeleme birim testi **var** (`tools/kontrol.js:3009-3011`), ancak **XLSX çıktısı** testi yok.
- **T-11:** izin testi **var** (`test/yetkikapsam.js:199`), ancak **ihracat ucunun** izni sorguladığı test yok — bulgu tam olarak bu boşlukta oluştu.
- **T-14, T-14b, T-21, T-22:** mevcut test bulunamadı (tarama: `tools/kontrol.js` + `test/*.js`).
- **T-3, T-4:** mevcut testlerin genişletilmesiyle karşılanır (`test/sifirlamaguvenlik_test.js:265-310`, `test/girisbuluttest.js`).

---

## §13 Ölçüm gereksinimleri (salt okunur SQL)

Bu raporun **kapatamadığı** üç soru için canlı ölçüm gerekir. Aşağıdaki sorgular **yalnız okuma**
yapar; R19 kapsamında **çalıştırılmadı**.

### S-1 — Canlı politikalar

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'isg_veri'
order by policyname;
```

**Beklenen (düzeltme sonrası):** yalnız `authenticated` rolleri; `anon` satırı **yok**.

### S-2 — Tablo yetkileri

```sql
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'isg_veri'
order by grantee, privilege_type;
```

**Beklenen:** `anon` için hiçbir satır; `authenticated` için `SELECT, INSERT, UPDATE`;
`service_role` ayrı.

### S-3 — Satır içeriği (PII izi, değer yazdırmadan)

```sql
select
  oda is not null                                as satir_var,
  jsonb_typeof(veri)                             as veri_tipi,
  (veri ? 'kullanicilar')                        as kullanicilar_var,
  (veri -> 'kullanicilar' -> 0 ? 'sifre')         as sifre_alani_var,
  (veri ? 'saglikTakip')                         as saglik_anahtari_var,
  jsonb_array_length(coalesce(veri -> 'saglikTakip', '[]'::jsonb)) as saglik_satir_sayisi,
  jsonb_array_length(coalesce(veri -> 'personel', '[]'::jsonb))    as personel_sayisi,
  jsonb_array_length(coalesce(veri -> 'denetim', '[]'::jsonb))     as denetim_sayisi,
  length(veri::text)                             as govde_bayt
from public.isg_veri
where oda = :'oda';
```

**Yorum:** `sifre_alani_var = true` ise V-02 fiilen gerçekleşmiş demektir. `saglik_satir_sayisi > 0`
ise V-14 gerçekleşmiş demektir. Sorgu **hiçbir kişisel değer döndürmez**.

### S-4 — Varsayılan yetkiler

```sql
select defaclrole::regrole as rol, defaclnamespace::regnamespace as sema,
       defaclobjtype as nesne, defaclacl as yetkiler
from pg_default_acl;
```

**Beklenen:** `anon` lehine `X` (EXECUTE) girişi **yok**.

### §13.1 Yerel ölçüm (SQL gerekmez)

```powershell
# Değer yazdırmadan yalnız sayım
Select-String -Path 'yayin\assets\js\*.js' -Pattern 'sifre\s*:' | Measure-Object
```

---

## §14 Eksik kanıt ve rapor sınırları

| Kod | Eksik kanıt | Neden üretilemedi | Nasıl kapatılır |
|---|---|---|---|
| **E-1** | Canlı `isg_veri` satırının bugünkü içeriği (parola alanı var mı, sağlık satırı var mı) | Görev SQL çalıştırmayı ve Supabase'e bağlanmayı yasaklıyor | §13 S-3 (salt okunur) |
| **E-2** | Canlı yayındaki **gerçek** JS paketinin sürümü | Yayın URL'si ve hosting erişimi bu görevin kapsamı dışında; ağ isteği yapılmadı | Tarayıcıda kaynak görüntüle + `origin/main` ile karşılaştır |
| **E-3** | Bir kullanıcı cihazındaki gerçek `localStorage` içeriği | Gerçek kullanıcı verisi okumak yasak | Kullanıcı kendi cihazında §13.1 sayımını çalıştırır |
| **E-4** | `test/Resimler.lnk`, `yedek-*` ve `out-*.xlsx` **içeriği** | Kişisel veri okumamak için yalnız boyut/sayım alındı | Sahada yetkili kişi tarafından, rapora değer yazmadan doğrulanır |
| **E-5** | Cloudflare/Access ve hosting yapılandırması | R16 kapsamı; bu görevde değiştirilmesi/incelenmesi yasak | R16 raporu ile birlikte değerlendirilir |
| **E-6** | KVKK saklama süreleri ve hukuki dayanaklar | Hukuki değerlendirme; teknik denetim kapsamı dışı | Hukuk/KVKK uzmanı + D10 |
| **E-7** | `origin/main` dışındaki uzak dalların içeriği | Yalnız `origin/main` referans alındı | `git branch -r` envanteri + dal bazlı tarama |

**Rapor sınırı:** Bu belge bir **uygunluk belgesi değildir**; kod ve depo kanıtına dayalı
bir risk envanteridir. Düzeltmelerin uygulanması ve canlı doğrulaması ayrı görevlerdir.

---

## §15 Yasak işlemler öz denetimi

| Yasak | Durum | Kanıt |
|---|---|---|
| Uygulama kaynak kodunu değiştirme | **Uyuldu** | Yalnız bu rapor dosyası oluşturuldu; `git status` 12 değişik izlenen dosya **R19 öncesiyle aynı** |
| Dosya silme/taşıma | **Uyuldu** | Hiçbir `Remove-Item`/`Move-Item` çalıştırılmadı |
| SQL çalıştırma / migration uygulama | **Uyuldu** | Yalnız `Select-String`/`Get-Content`; DB bağlantısı yok |
| Supabase'e bağlanma / veri değiştirme | **Uyuldu** | Ağ isteği yapılmadı |
| Git commit/push/merge/branch değiştirme | **Uyuldu** | `HEAD 5ec6fd0`, dal `calisma/b3-guvenlik` — değişmedi |
| GitHub/Cloudflare/yayın ayarları | **Uyuldu** | Hiçbir ayar çağrısı yok |
| Gerçek kullanıcı verisini rapora kopyalama | **Uyuldu** | Tüm değerler `<maskelendi>`; §1.2 sözleşmesi |
| Parola/token/API anahtarı yazma | **Uyuldu** | Parola, JWT ve oda kodu **hiç yazılmadı**; yalnız alan adı ve satır numarası |

**Doğrulama taraması (rapor üzerinde):** bilinen eski yönetici parolası, JWT başlık öneki,
kişisel e-posta alan adları, proje adresi ve oda kodu parçaları ile gerçek ad-soyad desenleri
için tarama yapıldı; **0 gerçek değer** bulundu (yalnız `https://xxxx.supabase.co` yer tutucusu
ve `<maskelendi>` etiketleri var).

---

## §16 Karar

### §16.1 Durum: **KISMEN TAMAMLANDI**

Gerekçe: raporun kendisi tamamlandı ve tamamlanma kriterlerinin tamamı karşılandı; ancak
**canlı durumun üç ölçümü** (E-1, E-2, E-3) görev yasakları nedeniyle yapılamadı. Bu üç ölçüm
olmadan "canlıda hangi veri duruyor" sorusu **kesin** cevaplanamaz; bu nedenle **TAMAMLANDI**
denemez.

### §16.2 Tamamlanma kriterleri kontrolü

| Kriter | Durum | Yer |
|---|---|---|
| İncelenen dosyalar listelendi | **Karşılandı** | §2 (18 modül + 7 araç + 6 migration + 11 test + yayın kopyası) |
| Hassas veri akışları kaynak kodla ilişkilendirildi | **Karşılandı** | §4 (F1-F7), §9 (Q1-Q8) |
| Kanıtsız iddia kesin bulgu olarak sunulmadı | **Karşılandı** | Her bulguda kanıt sınıfı; §14 eksik kanıt tablosu |
| P0 ve P1 riskleri ayrıca özetlendi | **Karşılandı** | §0.1, §5.0, §6.0 |
| Her düzeltme için uygulama sırası belirtildi | **Karşılandı** | §11 (D0-D10 + gerekçe) |
| R18 tamamlanmış varsayılmadı | **Karşılandı** | R18 bağımsız doğrulandı; `origin/main` ölçümü R18'in "kaynakta düzeltildi" ifadesini **canlı için geçersiz** kıldı (§5 V-02) |

### §16.3 Bu rapordan çıkan tek cümlelik sonuç

> Kişisel veriler doğru **sınıflandırılmış** ve arayüzde doğru **süzülmüş**, ancak
> (a) canlı istemci tüm veri kümesini parolalarla birlikte paylaşılan kayda yazıyor,
> (b) o kayıt `anon` rolüne açık, (c) yayın paketi ve Git geçmişi eski sırları taşıyor —
> bu üçü kapatılmadan "kişisel veri güvenliği sağlandı" denemez.

### §16.4 Kullanıcıya soru

Bu raporun ardından hangi yol izlensin?

1. **Ölçüm önce (önerilen):** §13 S-1…S-4 salt okunur sorguları çalıştırılsın; canlıda parola
   ve sağlık verisinin gerçekten durup durmadığı **ölçülerek** doğrulansın (E-1 kapanır).
2. **Acil müdahale önce:** D0 adımları (yayını kısıtlama, parola/oda kodu/anon anahtar rotasyonu)
   hemen uygulansın; ölçüm sonraya kalsın.
3. **Kod düzeltmesi:** D1-D4 kapsamı ayrı bir görev (R20) olarak açılsın; bu raporda kalınsın.

**Varsayılan önerim:** 1 → 2 → 3 sırası. Ölçüm, hangi verinin gerçekten sızdığını gösterir;
böylece rotasyon ve temizlik **kanıta dayalı** yapılır.

---

*R19 raporu burada biter. Üretim tarihi: 23.11.2026. Salt okunur denetim; hiçbir uygulama
dosyası değiştirilmedi.*

