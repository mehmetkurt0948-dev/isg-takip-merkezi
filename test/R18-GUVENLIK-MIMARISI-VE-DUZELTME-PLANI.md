# R18 — İSG Takip Merkezi: Güvenlik Mimarisi, Kod Denetimi ve Düzeltme Planı

| Alan | Değer |
|---|---|
| Görev | R18 — kod inceleme ve planlama (uygulama değil) |
| Önceki çalışma | R17 — Birleşik Güvenlik, Yayın ve Cloudflare Hazırlık Raporu |
| İnceleme tarihi | 23.11.2026 |
| Kapsam | Supabase RLS mimarisi, istemci kimlik doğrulama akışı, parola/oturum güvenliği, PII envanteri, Git/otomatik yayın güvenliği, test kapsamı |
| Durum | **KISMEN TAMAMLANDI** (canlı DB ölçümü yapılmadı, bağlantı kurulmadı) |
| Yapılan değişiklik | **Yalnız bu rapor dosyası.** Site dosyası 0, migration 0, commit/push 0, SQL 0, deploy 0. |
| Git anında | HEAD `5ec6fd0`, dal `calisma/b3-guvenlik`, `origin/main` `99ed617` **[Ö]** |

> **Kanıt etiketleri:** [D] dosya kanıtı · [Ö] gerçek ölçüm (salt okunur Git/FS komutu) · [Ç] mantıksal çıkarım · [H] hipotez · [E] eksik kanıt.
> Dosya kanıtı ile canlı veritabanı ölçümü hiçbir yerde birleştirilmemiştir. **Bu raporda tek bir canlı DB ölçümü yoktur**; R17'nin aktardığı 18.11.2026 CSV'si de bu görevde yeniden üretilmemiştir.

---

## 1. Yönetici özeti

### 1.1 Tek paragraf

Sistem üç ayrı güvenlik katmanını **tek katman sanarak** çalışıyor: (a) tarayıcıda düz metin parola karşılaştırması, (b) `localStorage`'daki imzasız oturum kaydı, (c) Supabase'de `anon` rolüne `for all using(true)` veren tek RLS politikası. (a) ve (b) bir *kullanıcı deneyimi* kapısıdır; **güvenlik sınırı değildir** — çünkü sunucuya giden istekte kimlik yoktur, yalnızca herkese açık `anon` anahtarı vardır. (c) ise fiilen "herkes her şeyi okuyabilir/yazabilir" demektir. Depodaki dört migration bu politikaya **bilinçli olarak dokunmuyor**; dolayısıyla "migration'ları uyguladık, güvenlik kapandı" varsayımı yanlıştır.

İkinci kritik bulgu **yayın ile denetlenen kodun aynı olmamasıdır**: incelenen güvenlik yamalarının **2.064 satırı commit edilmemiş** durumdadır ve canlı GitHub Pages sürümü `main` = `99ed617` düzeyindedir. O sürümde istemci, **yerel veri kümesinin tamamını** (kullanıcı kayıtlarındaki düz metin parolalar dâhil) paylaşılan tek satıra yazmaktadır **[D]**. Yani "düzeltildi" denilen parola sızıntısı, canlıda hâlâ açıktır.

Üçüncü bulgu: `yayin/` klasörü **git tarafından izlenmiyor** (`git ls-files yayin` = 0) **[Ö]**, ancak içinde **çalıştırılabilir düz metin varsayılan kimlik bilgileri** ve eski parola bloğu vardır **[D]**; README §7.2 ise kullanıcıya "`yayin/` içindekileri GitHub'a yükleyin" demektedir. Yani paket bugün yayınlanmıyor, fakat **yayınlanma talimatı** mevcut.

### 1.2 Durum tablosu (zorunlu)

| Boyut | Ölçüm | Etiket |
|---|---|---|
| Güncel kaynak kod doğrudan incelendi mi? | Evet — 6 migration, 7 istemci dosyası, 3 hook, 3 araç, 1 workflow, 21 izlenen test | [D][Ö] |
| Her önemli bulgu satır kanıtına dayanıyor mu? | Evet (her bulguda dosya:satır) | [D] |
| `isg_veri_anon` etkisi doğru açıklandı mı? | Evet — §3.4, §4.3 | [D] |
| Auth ile RLS ayrıldı mı? | Evet — §5.3, §5.4 | [D] |
| PII gerçek değerler olmadan raporlandı mı? | Evet — tüm değerler maskeli (§7.0) | [D] |
| Otomatik push ↔ Pages ilişkisi açıklandı mı? | Evet — §8.2 | [D][Ç] |
| Uygulama sırası bağımlılıklara göre mi? | Evet — §11 (F3 önce, F4 sonra) | [Ç] |
| Eksik kanıtlar listelendi mi? | Evet — §13.4 | [E] |
| Canlı DB ölçümü yapıldı mı? | **Hayır** (görev sınırı) | [E] |

### 1.3 En önemli beş sonuç

| # | Sonuç | Kanıt |
|---|---|---|
| 1 | Gerçek zincir (`20261109→11→12→13`) uygulansa bile `isg_veri_anon` **ayakta kalır**; anon tam okuma/yazma sürer. | `20261112:27`, `:193-194`; `20261113:158-160` **[D]** |
| 2 | Canlı (`main`) istemci veri kümesinin **tamamını** paylaşılan satıra yazar; parola ayıklama yoktur. | `origin/main:assets/js/bulut.js` `gonder()` → `var govde = ISG.depo.al();` **[D]** |
| 3 | Denetlenen güvenlik yamaları commit edilmemiş: 12 dosya / **+2.064 satır** çalışma ağacında. | `git diff --stat HEAD` **[Ö]** |
| 4 | Yerel `yayin/` paketinde düz metin varsayılan kimlik bilgisi + eski ikinci hesap bloğu var; README bu paketi yüklemeyi söylüyor. | `yayin/assets/js/varsayilan-veri.js:32`; `yayin/assets/js/depo.js:763-770` **[D]** |
| 5 | Supabase Auth istemcide **hiç yok**: `auth/v1`, `signInWithPassword`, `supabase-js` araması 0 sonuç. | `assets/js` taraması **[Ö]** |

---

## 2. İncelenen dosyalar

### 2.1 Doğrudan okunan (satır satır)

| Grup | Dosya | Not |
|---|---|---|
| Migration | `supabase/migrations/20261108_r4_auth_rls.sql` (80 satır) | R4 v1 taslağı; **zincirin dışında** |
| Migration | `supabase/migrations/20261109_r4_v2_rol_parite.sql` (252) | rol sözlüğü |
| Migration | `supabase/migrations/20261110_b3_anon_kapatma.sql` (137) | **arşiv** |
| Migration | `supabase/migrations/20261111_b3_p2_sema_onarim.sql` (339) | şema/izin/RLS |
| Migration | `supabase/migrations/20261112_b3_p3_rls_tek_model.sql` (246) | politika seti |
| Migration | `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql` (161) | fonksiyon ACL |
| Belge | `supabase/MIGRASYON-DURUM.md` (180) | sıra/durum |
| Belge | `PLAN-R4-SUPABASE.md` (§Aşama 3, rollback) | anon kaldırma planı |
| İstemci | `assets/js/giris.js` (484) | parola doğrulama, ilk kurulum, sıfırlama |
| İstemci | `assets/js/yetki.js` (1-220) | oturum, rol çözümü |
| İstemci | `assets/js/depo.js` (1560-1700, 3090-3200) | parola kuralı, hesap üretimi |
| İstemci | `assets/js/bulut.js` (1-1019; 1132-1275 arama ile) | HTTP, yazma kapısı, gövde |
| İstemci | `assets/js/bulut-kimlik.js` (58) | gömülü anahtar/oda |
| İstemci | `assets/js/varsayilan-veri.js` (30-70) | yönetici hesabı |
| Sayfa | `index.html` (1226-1230) | script yükleme sırası |
| Araç | `tools/yayin-hazirla.js` (70) | paket üretimi |
| Araç | `tools/yayin-dogrula.js` (162) | canlı doğrulama |
| Araç | `tools/personel-aktar.js`, `plan-aktar.js`, `saglik-aktar.js` | anon ile doğrudan PATCH |
| Araç | `tools/kontrol.js` (2365-2395) | kanca/paket denetimleri |
| Hook | `.githooks/post-commit` (44), `pre-push` (28), `pre-commit` (44) | otomatik push |
| CI | `.github/workflows/kontrol.yml` (34) | main push → test + canlı doğrulama |
| Yapı | `package.json`, `.gitignore` | betikler, izleme dışı |
| Test | `test/sema_rls_test.js` (317; L75-76, L266-267) | "UYGULANMADI" beklentisi |

### 2.2 Yalnız ölçüm/envanter için bakılanlar (salt okunur)

`git rev-parse`, `git rev-list --left-right --count`, `git diff --stat HEAD`, `git status --short`, `git ls-files`, `git show origin/main:<dosya>` **[Ö]**; `test/` altındaki 21 izlenen dosyanın ad listesi; `yedek-*/` ve `yayin/` için izleme durumu.

### 2.3 Bilinçli olarak **erişilmeyen**

- Canlı Supabase veritabanı (`pg_policies`, `role_table_grants`, `pg_default_acl`) — **bağlantı kurulmadı** [E].
- GitHub deposu ayarları (Pages kaynağı: dal/klasör) — **API'ye gidilmedi** [E].
- Cloudflare hesabı, Access politikaları — **bağlanılmadı** [E].
- R16/R17 raporlarının tamamı — yalnız çelişki kontrolü için ilgili satırlar [D].

### 2.4 Rapor hijyeni

- Bu dosyada **hiçbir gerçek parola, e-posta, JWT veya oda kodu** yazılmamıştır; hepsi `[MASKELİ]` ya da yapısal tarifle verilmiştir (§7.0).
- Dosya/klasör adları ve satır numaraları gerçektir; değerler değildir.

---

## 3. Supabase RLS mimarisi

### 3.1 Tablo ve sütun gerçekleri

| Tablo | Nerede tanımlı | İçerik | İstemciye açık mı? |
|---|---|---|---|
| `public.isg_veri` | Depoda **yok**; canlı panelde oluşturulmuş (bkz. `20261110:7-9` yorumu) | `oda` (PK), `veri` (jsonb), `guncelleme` | **Evet** — anon politikası nedeniyle tam |
| `public.isg_uyelik` | `20261108:17-25`, onarım `20261111:92-107` | `oda, kullanici_id, eposta, rol, kurum_id, aktif, ...` | Yalnız kendi satırı (`authenticated`) |
| `public.isg_oda` | `20261111:76-81` | `oda, kurum_id` | **Hayır** (RLS açık + politika yok) |
| `public.isg_oda_sahip`, `isg_oda_uyelik` | `20261110:44-64` (arşiv) | Model-1 | Erişim `20261112:201-212` ile kapatılır (varsa) |

`isg_veri`'nin şeması hiçbir migration'da **değiştirilmez**; `20261112:145` bunu açıkça yazar ("isg_veri şeması DEĞİŞMEZ").

### 3.2 Politika envanteri (depodaki tek doğru liste)

`20261112:26-40` envanteri, adın nereden geldiğini tahmin etmeden verir:

| Politika | Kaynak | `20261112` sonrası durum |
|---|---|---|
| `isg_veri_anon` | **canlı ortam** (depoda oluşturucu yok) | **DOKUNULMAZ — kapsam dışı** (`:27`, `:44-45`, `:193-194`) |
| `isg_veri_uye` | `20261108:61-64` (KESİM bloğu) | DÜŞÜRÜLÜR (`:130`) |
| `isg_veri_uye_oku` / `_yaz` | `20261109` eski hâli (dosyada artık yok) | DÜŞÜRÜLÜR (`:131-132`) |
| `isg_veri_uye_select/insert/update/delete` | v2 dalı | DÜŞÜRÜLÜR (`:133-136`) |
| `isg_veri_uyelik_sec/yaz/guncelle` | `20261110` (Model-1) | DÜŞÜRÜLÜR (`:137-139`) |
| `isg_veri_uye_oku` (yeni) | `20261112:148-151` | **OLUŞTURULUR** (`authenticated`, SELECT) |
| `isg_veri_uye_ekle` | `:156-159` | **OLUŞTURULUR** (`authenticated`, INSERT) |
| `isg_veri_uye_guncelle` | `:166-170` | **OLUŞTURULUR** (`authenticated`, UPDATE) |
| DELETE | — | **POLİTİKA YOK** = varsayılan RED (`:172-185`) |

### 3.3 `anon` rolünün `isg_veri` üzerindeki yetkileri

Üç ayrı katman birbirine karıştırılmamalıdır:

| Katman | Durum | Kanıt |
|---|---|---|
| **RLS politikası** | `isg_veri_anon` = `for all to anon using(true) with check(true)` → SELECT/INSERT/UPDATE/DELETE **hepsi** | `20261110:8-9` (canlı tanımın alıntısı), `20261112:27` **[D]** (canlı doğrulama **yok** [E]) |
| **Tablo GRANT** | Depodaki hiçbir betik `anon`'a `isg_veri` üzerinde grant/revoke **uygulamaz** (yalnız arşiv `20261110:37` `revoke all` içerir, uygulanmıyor) | `20261112:193-194` **[D]** |
| **RLS açık mı** | `20261112:142` `enable row level security` — RLS zaten açık olduğu için no-op | **[D]** |

> **Sonuç [Ç]:** `anon` rolü `isg_veri` üzerinde **pratikte tam CRUD** yetkisine sahiptir. Tablo GRANT'ı geri alınmış olsa bile `isg_veri_anon` politikası tek başına `for all` verdiği için PostgREST üzerinden okuma/yazma sürer (RLS, GRANT'ın *üstüne* eklenen bir süzgeçtir; GRANT yoksa erişim olmaz, ama GRANT varsa politika belirler).

### 3.4 `isg_veri_anon`'un oluşturulması ve kaldırılması — kesin cevap

| Soru | Cevap | Kanıt |
|---|---|---|
| Nerede **oluşturuldu**? | **Depoda hiçbir yerde oluşturulmuyor.** Canlı projede panelden/elle oluşturulmuş; `20261110:7-9` bunu "canlı ortamda ... oluşturulmuş durumda" diye aktarır. `PLAN-R4-SUPABASE.md` yalnız **geri alma** (rollback) bloğunda yeniden oluşturur (`:76-79`). | [D] |
| Hangi dosya **kaldırır**? | Yalnız **arşiv** `20261110_b3_anon_kapatma.sql:40` (`drop policy if exists`). Bu dosya **uygulanmıyor** (`MIGRASYON-DURUM.md:16, 108-122`). `20261108:68`'deki drop **yorum satırıdır** (`-- drop policy ...`). | [D] |
| Gerçek zincirin etkisi? | `20261109` → yalnız fonksiyon ACL. `20261111` → yalnız `isg_uyelik`/`isg_oda`. `20261112` → yalnız `authenticated` politikaları; anon'a **dokunmaz**. `20261113` → yalnız 4 fonksiyon. **Hiçbiri anon politikasını düşürmez.** | [D] |
| `authenticated` politikaları anon'u daraltır mı? | **Hayır.** RLS politikaları **rol bazlı**dır: `to authenticated` politikası `anon` rolüne uygulanmaz. PERMISSIVE politikalar *aynı rol* için OR ile birleşir; farklı roller birbirini etkilemez. Yani `anon` için tek geçerli politika `isg_veri_anon`'dur ve o `true`'dur. | [D][Ç] |

> **Kritik ayrım [D]:** `20261112`'nin "tek model" iddiası **yalnız `authenticated` yolu** için geçerlidir. Anon yolu için model hâlâ "tek satır, tek politika, koşulsuz erişim"dir.

### 3.5 Fonksiyon yetkileri (`pg_default_acl`)

| Bulgu | Kanıt |
|---|---|
| `20261109:174-177` yalnız `from public` ile geri alır; `anon`'un **doğrudan** grant'ını kaldırmaz. | [D] |
| Kök neden: `postgres / public / function` varsayılan ACL'de `anon=X` → her yeni fonksiyon `anon` için doğrudan EXECUTE alır. | `20261113:6-20` **[D]**; canlı ölçüm **R17 CSV'sine** dayanır, bu görevde tekrarlanmadı [E] |
| `20261113` dört fonksiyonu kapatır + `authenticated`/`service_role` grant'ını açıkça yeniden verir + aynı transaction içinde `has_function_privilege` ile **fail-closed** doğrular. | `:59-112` **[D]** |
| `ALTER DEFAULT PRIVILEGES` **değiştirilmez** → bundan sonraki fonksiyonlar yine `anon` yetkili doğar. | `:36-39`, `:148-152` **[D]** |
| `20261112`'nin `isg_uye`/`isg_uye_yazar` fonksiyonları `public` **ve** `anon`'dan `revoke` edilir (iki satır ayrı ayrı). | `:116-119` **[D]** |

> Not: `20261112:116-119` `from public` **ve** `from anon` yazar; `20261109` ise yalnız `from public`. Aradaki bu tutarsızlık, P3-a bulgusunun kaynağıdır ve `20261113`'te kapatılmıştır.

### 3.6 Uygulamanın kullandığı rol ve Auth durumu

| Soru | Cevap | Kanıt |
|---|---|---|
| İstek hangi rolle gidiyor? | **`anon`**. `apikey` + `Authorization: Bearer <anon anahtar>`; JWT `role=anon` taşır. | `bulut.js:601-605` **[D]** |
| Supabase Auth kullanılıyor mu? | **Hayır.** `auth/v1`, `signInWithPassword`, `supabase-js`, `createClient` aramaları **0 sonuç**. | `assets/js` taraması **[Ö]** |
| Oturum nerede tutuluyor? | `localStorage['isgtakip.oturum']` = `{kullaniciId, giris}` — **imzasız**, şifrelemesiz. | `yetki.js:9, 155-171, 198-207` **[D]** |
| Sunucu bu oturumu biliyor mu? | **Hayır.** Oturum yalnız tarayıcıda; HTTP isteğine hiçbir kimlik eklenmiyor. | `bulut.js:601-605` **[D]** |
| Rol nereden okunuyor? | `veri.kullanicilar[].rol` → `rolCoz()` → `ROLLER` tanımı; tamamı **istemcide**. | `yetki.js:140-149, 188` **[D]** |
| Yazma kapısı nerede? | İstemcide: `yazmaDurumu()`/`yazmaEngeli()`; oturum yoksa/salt okunursa istek **hiç üretilmez**. | `bulut.js:290-356` **[D]** |

### 3.7 Mimari soru — kesin cevap

> **Soru:** Mevcut istemci anon anahtarıyla `isg_veri`'ye erişiyorsa, `isg_veri_anon` kaldırıldığında uygulama hangi kimlik doğrulama ve yetkilendirme mekanizmasıyla çalışacak?

**Cevap (yalnız kod + migration kanıtıyla): Hiçbiriyle çalışmayacaktır.**

1. İstemcide Supabase Auth **yok** (§3.6) → istek `authenticated` rolüne yükselemez.
2. `isg_veri_anon` düşerse `anon` rolü için **hiçbir politika kalmaz** → RLS açık + politika yok = **RED** (`20261111:245` bunu `isg_oda` için açıkça yazar: "RLS açık + politika yok = erişim yok"; `20261112:172-185` DELETE için aynı ilkeyi kullanır).
3. Sonuç: PostgREST `200 []` **veya** `401/403` döner. Uygulama **çökmez** ama:
   - `200 []` → `boslukKaniti()` "boş" sanır → **ilk yükleme onayı** akışı tetiklenir; kullanıcı onaylarsa POST dener → RLS reddi → 401/403 → `sunucuReddi` işaretlenir (`bulut.js:755-764`, `:322-326`, `:544-566`).
   - `401/403` → `yazmaEngeli()` devreye girer; durum "Bulut salt okunur · sunucu yazmayı reddetti" olur; yerel veri korunur (`:341-356`, `:449-463`).
4. Yani uygulama **yerel-öncelikli** moda düşer: veri yalnız cihazda kalır, cihazlar arası eşitleme **durur**. Bu, mevcut tasarımda bilinçli bir geri çekilme yoludur (`bulut.js:6-14`, `:466-510`).

> **Bu neden "güvenli geçiş" değildir:** eşitlemenin durması bir *kesinti*dir, güvenlik kazanımı değil. `PLAN-R4-SUPABASE.md:68-70` da aynı sırayı şart koşar: "istemci Auth'a geçmeden anon politikası kaldırılırsa tüm cihazlar veriye erişemez."
> **Ve daha kötüsü:** `isg_veri_anon`'u **tek başına** düşürmek, `anon` rolünün **tablo GRANT**'ını bırakır; ileride aynı politikayı geri açan herhangi bir işlem (rollback, panelde elle deneme) açığı **anında** geri getirir. Bu yüzden kapatma **politika + GRANT + fonksiyon ACL** olarak birlikte yapılmalıdır.

### 3.8 Anon politikası kaldırılırsa işlevsel etkiler

| Akış | Bugün | Politika kaldırılırsa | Kanıt |
|---|---|---|---|
| Açılışta indirme | `GET /isg_veri?oda=eq...` → veri | Boş/ret → yerel veri kullanılır | `bulut.js:730-739` **[D]** |
| Değişiklik gönderme | `PATCH`/`POST` → 200 | 401/403 → "salt okunur" durumu, istek tekrar denenmez | `:1132-1150`, `:322-326` **[D]** |
| Yeni cihazda giriş | Hesap listesi buluttan gelir | Liste gelmez → "hesap bu cihazda tanımlı değil" | `giris.js:290-354` **[D]** |
| Çok cihazlı kullanım | Çalışır | **Durur** | [Ç] |
| Parola aktarımı | Kapalı (working tree) / **açık** (main) | Konu dışı (eşitleme yok) | §6 **[D]** |
| Yerel çalışma | Çalışır | Çalışır | `bulut.js:6-8` **[D]** |

### 3.9 Güvenli geçiş için ön koşullar (bağımlılık sırası)

1. **P-1** — Supabase Auth istemci entegrasyonu (giriş, token yenileme, `Authorization: Bearer <access_token>`), anon anahtar yalnız `apikey` başlığında kalır.
2. **P-2** — `isg_uyelik` satırlarının **gerçek** `auth.users.id` ile eşlenmesi (bugün hiç yok; `20261111:101-102` `kullanici_id uuid references auth.users`).
3. **P-3** — `20261111` + `20261112` uygulanmış olması (politikaların `authenticated` tarafı hazır).
4. **P-4** — İstemcinin `401` davranışının kabul testi (kullanıcıya "yeniden giriş" doğru anlatılıyor mu).
5. **P-5** — Geri dönüş planı: `CREATE POLICY isg_veri_anon ... ` tek satırlık rollback (ama açığı geri açar — yalnız kesinti anında, süreli).

### 3.10 Ölçülmesi gereken canlı TEST veritabanı kanıtları

Ayrıntılı SQL §13'te. Özet: `pg_policies` (anon politikası gerçekten var mı, `cmd`/`qual` ne), `pg_class.relrowsecurity`, `information_schema.role_table_grants` (anon'un tablo GRANT'ları), `pg_default_acl`, `pg_proc.proacl`, ve **anon anahtarıyla tek satırlık `GET`** (canlı istismar kanıtı — **yalnız test projesinde**).

---

## 4. Migration etki matrisi

### 4.1 Dosya × etki

| Dosya | Uygulanır mı? | Degiştirdiği nesneler | `anon` erişimine etkisi | `authenticated` etkisi | Geri alınabilirlik |
|---|---|---|---|---|---|
| `20261108_r4_auth_rls.sql` | **Hayır** (tek başına). Yalnız `20261111` ile geçmiş olarak. | `isg_uyelik` (create), `isg_uye()` (v1), `isg_veri_uye` (KESİM) | **Yok** (drop yorumda, `:68`) | v1 politikası (`for all`) | `drop policy`/`drop table` |
| `20261109_r4_v2_rol_parite.sql` | **Evet — 1. sıra** | 4 fonksiyon (`isg_rol_normalize/kanonik/yazar/taniyor`) | **Dolaylı sızıntı**: `from public` yeterli değil → `anon` doğrudan grant'ı kalır (`20261113` bunu kapatır) | EXECUTE grant | `drop function` |
| `20261111_b3_p2_sema_onarim.sql` | **Evet — 2. sıra** | `isg_oda`, `isg_uyelik` + sütun/kısıt/index; RLS; grant/revoke | `isg_uyelik`'ten `revoke all` (**etkili**, `:222`); `isg_veri`'ye dokunmaz | `select` on `isg_uyelik` | DDL geri alınabilir; veri kaybı yok |
| `20261112_b3_p3_rls_tek_model.sql` | **Evet — 3. sıra** | `isg_uye`, `isg_uye_yazar`, 10 eski politika drop, 3 yeni politika, tablo grant'ları | **Sıfır** (bilinçli: `:27, :44-45, :193-194`) | select/insert/update + DELETE red | `drop policy` + `drop function` |
| `20261113_b3_p3a_anon_yetki_kapatma.sql` | **Evet — 4. sıra** | 4 fonksiyonda `anon` EXECUTE iptali; `authenticated`/`service_role` yeniden grant | **Fonksiyon düzeyinde kapatır**; tablo/RLS'e dokunmaz (`:158-160`) | Değişmez (korunur) | `grant execute ... to anon` |
| `20261110_b3_anon_kapatma.sql` | **Hayır — arşiv** | Model-1 tabloları + `revoke all on isg_veri from anon` + `drop policy isg_veri_anon` | **Kapatırdı** (`:37, :40`) — ama uygulanmıyor | Model-1 politikaları | — (uygulanmadığı için yok) |

### 4.2 Zincirin toplu sonucu (dört dosya da uygulansa)

| Nesne | Son durum | Kaynak |
|---|---|---|
| `isg_veri` politikaları | `isg_veri_anon` (**anon, ALL, true**) + `isg_veri_uye_oku/ekle/guncelle` (**authenticated**) | `20261112:148-170` + `:27` |
| `isg_veri` üzerinde `anon` | **Politika: tam. GRANT: dokunulmamış.** → tam CRUD | `:193-194` **[D]** |
| `isg_veri` üzerinde `authenticated` | `select, insert, update`; `delete, truncate` **revoke** | `:189-190` |
| `isg_veri` üzerinde `service_role` | `grant all` | `:191` |
| 4 `isg_rol_*` fonksiyonu | `anon` **yok**, `authenticated`+`service_role` var | `20261113:59-71` |
| `isg_uye`/`isg_uye_yazar` | `public`/`anon` **yok** | `20261112:116-121` |
| `pg_default_acl` | **Değişmedi** — yeni fonksiyonlar yine `anon=X` doğar | `20261113:36-39` |
| `isg_oda`, `isg_uyelik` | RLS açık; `isg_oda` politika yok; `isg_uyelik` yalnız kendi satırı | `20261111:233-245` |

> **Tek cümlelik hüküm [D][Ç]:** Dört migration'ın tamamı uygulansa bile **anon anahtarına sahip herhangi biri paylaşılan JSONB gövdesini okuyabilir ve değiştirebilir.** Bu, zincirin bilinçli bir sınırıdır, gözden kaçmış bir hata değildir — ama **kabul edilebilir bir sınır da değildir** (P0-1).

### 4.3 "Uygulandı" iddiası ile depo durumu çelişkisi

| Kanıt | İfade |
|---|---|
| `20261109:3`, `20261111:3`, `20261112:3` **[D]** | "DURUM: UYGULANMADI (HAZIRLIK) … ÇALIŞTIRILMAMIŞTIR" |
| `20261113:3` **[D]** | "DURUM: UYGULANMADI (HAZIRLIK)" |
| `test/sema_rls_test.js:75-76` **[D]** | Üç betiğin de `UYGULANMADI` taşımasını **şart koşar** |
| `test/sema_rls_test.js:266-267` **[D]** | `20261113` için `UYGULANMADI` **ve** `HAZIRLIK` şartı |
| `MIGRASYON-DURUM.md:14-19` **[D]** | `20261108` "tek başına uygulanmamalı"; `20261110` "HAYIR" |

**Sonuç [Ç]:** Depoda "uygulandı" diyen hiçbir kanıt yoktur; **tam tersine**, üç test bu ifadeleri korumak için yazılmıştır. Bir migration uygulandığında başlığı güncellenirse **`npm test` kırılır** → `pre-push` push'u durdurur. Bu, "testi yeşil tutmak için belgeyi yalan söyletme" riskidir (P2-3).

---

## 5. İstemci kimlik doğrulama akışı

### 5.1 Parola doğrulama (yerel)

```
[Kullanıcı] --eposta, sifre--> girisGonder()            giris.js:356-385
   |
   +--> D.kullaniciEpostaBul(eposta)   (localStorage'daki veri.kullanicilar)
   |       yok                                   -> GENEL_KIMLIK_HATASI  (:34)
   +--> kullanici.aktif === false                -> aynı genel hata       (:42)
   +--> ilkKurulumMu(kullanici)                  -> ilk kurulum formu     (:47-53)
   |       (bulut yapılandırılmışsa doğrudan hata — hesap devralma kapalı)
   +--> String(kullanici.sifre) !== String(sifre) -> aynı genel hata      (:56)
   +--> Y.oturumAc(kullanici)                    -> localStorage oturum   (yetki.js:198-207)
```

**Kanıt [D]:** Karşılaştırma **düz metin** eşitliğidir (`giris.js:56`); hash/KDF yok.

### 5.2 Oturum (yerel, imzasız)

| Adım | Kod | Özellik |
|---|---|---|
| Oturum aç | `yetki.js:198-207` | `{kullaniciId, giris: ISO}` → `localStorage['isgtakip.oturum']` |
| Oturum doğrula | `yetki.js:175-196` | `kullaniciBul(id)` + `aktif !== false`; **parola yeniden sorulmaz** |
| Rol türet | `yetki.js:188` | `rolCoz(kullanici.rol)` — tanınmayan → `goruntuleyici` (fail-closed) |
| Kapat | `yetki.js:209-220` | kayıt silinir, denetim yazılır |
| Süre | — | **Yok.** Oturum süresi/rotasyonu/yenileme kavramı yok. |

> **Kritik [D][Ç]:** Oturum kaydı **yalnız `kullaniciId`** taşır. `localStorage`'a yazma yetkisi olan herkes (XSS, cihaz erişimi, uzantı) `kullaniciId`'yi yönetici hesabının kimliğine çevirip **sayfayı yenilediğinde tam yetkili oturum** açar. Bu, "yerel parola doğrulaması"nın neden güvenlik sınırı olmadığının somut kanıtıdır.

### 5.3 Dört katmanın ayrımı (birbirinin yerine geçmez)

| Katman | Nerede | Ne kanıtlar | Ne **kanıtlamaz** | Kanıt |
|---|---|---|---|---|
| **L1 — Yerel parola doğrulaması** | `giris.js:38-58` | "Bu cihazdaki kayıtta bu parola yazılı" | Kullanıcının kim olduğunu; sunucuya hiçbir şey söylemez | [D] |
| **L2 — Uygulama oturumu** | `yetki.js:198-207` | "Bu tarayıcıda `kullaniciId` seçili" | Kimlik bütünlüğünü; imza yok | [D] |
| **L3 — Sunucu tarafı kimlik doğrulaması** | **YOK** | — | — | `auth/v1` araması 0 **[Ö]** |
| **L4 — Veritabanı RLS yetkilendirmesi** | `20261112` | `authenticated` rolü için oda/üyelik süzgeci | `anon` rolü için **hiçbir şey** (`for all true`) | [D] |

> Bugün fiilen çalışan zincir **L1 → L2 → (boşluk) → anon RLS**'tir. L3 tamamen eksiktir; L4 yalnız `authenticated` için anlamlıdır ve o rol hiç kullanılmamaktadır.

### 5.4 Bulut açıkken yeni cihazda ilk açılış

| Adım | Davranış | Kanıt |
|---|---|---|
| 1 | Açılışta senkron → tüm oda gövdesi indirilir | `bulut.js:730-739` |
| 2 | Girişte hesap yerelde yoksa bulut **bir kez** çekilir (20 sn bekleme kapısı) | `giris.js:298-321` |
| 3 | Bulut boş görünürse **ilk yükleme onayı** diyaloğu; varsayılan "Vazgeç" | `bulut.js:816-938` |
| 4 | Onay verilirse yerel veri POST edilir; onay veri imzasına bağlı, 10 dk geçerli, tek kullanımlık | `bulut.js:75, 784-814` |
| 5 | RLS satırı gizliyorsa `200 []` "boş" sanılabilir → sayım başlığı ile erken kontrol; **kanıt değil** | `bulut.js:741-764` |

> **Önemli [D]:** `bulut.js:695-701` ve `:745-754` açıkça yazar ki `count=exact` **RLS'ten etkilenir**; "yıldız/0" yanıtı "oda boş" demek değildir. İyi bir tasarım kararıdır; ancak anon politikası `true` olduğu sürece bu incelik **saldırgan için yoktur** — o her satırı görür.

### 5.5 Buluttan gelen kullanıcı nesnesinde parola

| Durum | Davranış | Kanıt |
|---|---|---|
| `sifreAktarimi` kapalı (varsayılan) | Gelen `sifre` **silinir**, cihazdaki kayıtlı parola korunur, `ilkKurulum` yeniden türetilir | `depo.js:3111-3138` **[D]** |
| `sifreAktarimi: true` | Gelen parola **kabul edilir** (düz metin), `delete` yapılmaz | `depo.js:3129` **[D]** |
| Gönderimde | `sifre` anahtarı çıkarılır **yalnız** kapalıysa | `bulut.js:1020-1027` **[D]** |

> Bu koruma **working tree'de** vardır. `origin/main` sürümünde `GOVDE_ALANLARI` / `sifreAktarilirMi` / `sifreKuraliUygula` **yoktur** (`main` üzerinde `GOVDE_ALANLARI` araması 0) **[Ö]** → canlıda parola hem **gönderilir** hem **kabul edilir**.

---

## 6. Parola ve oturum güvenliği

### 6.1 Parola nerede oluşturuluyor / saklanıyor / doğrulanıyor?

| Soru | Cevap | Kanıt |
|---|---|---|
| **Oluşturma** | (a) İlk kurulum: `giris.js:128-154` → `D.ilkSifreBelirle` → `depo.js:3149-3172`; (b) yönetici tarafından Kullanıcılar ekranından (`kullaniciKaydet`); (c) varsayılan hesap: `varsayilan-veri.js:57-63` (**boş parola**) | [D] |
| **Saklama** | `localStorage` içindeki `veri.kullanicilar[].sifre` = **düz metin** | `depo.js:3164` **[D]** |
| **Doğrulama** | Düz metin `!==` karşılaştırması, istemcide | `giris.js:56` **[D]** |
| **Aktarım** | `main`: tüm gövde PATCH (parola dâhil). `working tree`: kapalı | §5.5 **[D][Ö]** |
| **Hash / tuz / KDF** | **Yok** | [D] |
| **Deneme sınırı** | **Yok** (2.29.0'da kaldırıldı) | `giris.js:156-174` **[D]** |
| **Parola sıfırlama** | **Kapalı** — sunucu tarafı olmadan güvenli olmadığı yazılı | `giris.js:156-174, 480-481` **[D]** |
| **Parola değiştirme (oturum içi)** | `depo.sifreGuncelle`; 2.29.0'da `yetki.korunmasiz` kaçış yolu kaldırıldı | `giris.js:122-127` **[D]** |
| **Politika** | Yalnız **uzunluk** (8), tek kaynak | `varsayilan-veri.js:38` **[D]** |
| **`sonGiris` / denetim** | Yerel `denetim[]` dizisine yazılır (ve buluta gönderilir) | `yetki.js:202-205` **[D]** |

### 6.2 Yönetici / varsayılan hesap davranışı

| Konu | Durum | Kanıt |
|---|---|---|
| Tek kurulum hesabı | `id:'u1'`, gerçek ad-soyad, gerçek e-posta, **`sifre:''`**, `ilkKurulum:true` | `varsayilan-veri.js:57-63` **[D]** |
| Kapsam | `isyerleri: []`; `tumIsyerleri` yok → yönetici kendi kapsamını atar | `:60-61` **[D]** |
| Bulut açıkken ilk şifre | **Reddedilir** → hesap devralma yolu kapalı | `depo.js:3150-3153`, `giris.js:135-138` **[D]** |
| Bulut kapalıyken ilk şifre | Serbest (tek cihaz kurulumu); **güvenlik sınırı değil** | `depo.js:3140-3148` **[D]** |
| Eski ikinci hesap | Kaynaktan kaldırılmış; yalnız **yorumda** e-posta/parola izi | `depo.js:1630-1639` **[D]** |
| `kullaniciSil` | Yerel silme; buluta **yayılmaz** (senkron mezar taşı yok) | `depo.js:3174-3181` **[D]** |

### 6.3 Supabase Auth'a geçiş için mevcut kod bağımlılıkları

| Bağımlılık | Neden engel | Dosya |
|---|---|---|
| Parola alanı veri modelinde | Auth'ta parola `auth.users`'ta; `veri.kullanicilar[].sifre` kaldırılmalı → göç gerekir | `depo.js:3164`, `varsayilan-veri.js:59` |
| `kullanici.id` yerel (`u1`, `k2`…) | `isg_uyelik.kullanici_id` **uuid** → eşleme tablosu şart | `20261111:94` |
| Oturum `kullaniciId` ile | Token tabanlı oturuma geçiş; `yetki.oturum()` **imzası korunmalı** (bulut.js buna bağlı) | `yetki.js:175-196`, `bulut.js:184-188` |
| `aktif` bayrağı | Auth'ta yok; `isg_uyelik.aktif` ile **ikili doğruluk** riski | `20261111:98`, `giris.js:42` |
| İlk kurulum akışı | Auth'ta "davet" modeli gerekir | `giris.js:98-154` |
| Sıfırlama | Auth e-posta akışıyla yeniden yazılmalı | `giris.js:156-174` |
| Rol sözlüğü | Kanonik sözlük **hazır** (istemci + SQL paritesi) — bu bir **avantaj** | `yetki.js:56-149`, `20261109` |

### 6.4 Parola güvenliği — dürüst değerlendirme

- Bugünkü model **kimlik doğrulama değil, erişim engeli**dir: aynı cihazı kullanan ikinci kişiye karşı işe yarar; ağdan gelen bir saldırgana karşı **hiçbir** şey yapmaz (çünkü REST çağrısı oturum sormaz).
- `localStorage`'daki düz metin parola, cihaza/XSS'e karşı savunmasızdır. Bunu "parola güvenliği" olarak sunmak yanıltıcıdır.
- Parola sıfırlamanın **kapatılmış** olması doğru karardır; sahte güvenlik üretmektense özelliği kapatmak dürüsttür (`giris.js:156-167`).

---

## 7. PII ve hassas veri envanteri

### 7.0 Maskeleme sözleşmesi

Bu bölümde **hiçbir gerçek değer** yazılmaz. Kullanılan gösterimler:

| Gösterim | Anlamı |
|---|---|
| `[MASKELİ-E-POSTA]` | gerçek e-posta adresi |
| `[MASKELİ-PAROLA]` | gerçek parola değeri (uzunluk/karmaşıklık dahil yazılmaz) |
| `[MASKELİ-ANAHTAR]` | Supabase `anon` JWT'si (tasarımı gereği kamuya açık, yine de kopyalanmaz) |
| `[MASKELİ-ODA]` | ortak oda kodu (ortak sır sayılıyor) |
| `[MASKELİ-PROJE-REF]` | Supabase proje kimliği (`*.supabase.co` alt alanı) |
| `C:\Users\<kullanıcı>\…` | yerel dosya yolu |

### 7.1 Envanter

| # | Konum | Veri türü | Canlı yayına etkisi | Git geçmişi görünürlüğü | Temizleme | Öneri |
|---|---|---|---|---|---|---|
| **C-1** | `README.md:1040` | Yerel geliştirici yolu (`C:\Users\…`) | **Canlıda var** — README depo kökünde, Pages tarafından servis edilir **[D]** | Evet (izlenen dosya, geçmişte mevcut) | Gerekli | Yol yerine `cd <proje-klasörü>` |
| **C-2** | `README.md:2248` | Gerçek kişisel e-posta (sürüm notu) | **Canlıda var** **[D]** | Evet | Gerekli | `[MASKELİ-E-POSTA]` veya "yönetici hesabı" |
| **C-3** | `README.md:138` | Ad-soyad (gerçek kişi) | **Canlıda var** **[D]** | Evet | Gerekli | "Kurulum hesabı" gibi rolsüz ifade |
| **C-4** | `assets/js/varsayilan-veri.js:59` | Gerçek e-posta + gerçek ad-soyad + boş parola | **Canlıda var** (JS paketinde) **[D]** | Evet | Gerekli | Genel amaçlı kimlik (`yonetici@kurulum.local`) — **davranış değişmez**, ilk kurulum akışı aynı kalır |
| **C-5** | `assets/js/depo.js:1632-1637` | **Yorumda** gerçek e-posta + 4 haneli parola düz metni | **Canlıda var** (JS yorumu paket içinde) **[D]** | Evet | Gerekli | Yorumdan değerleri sil, "eski bir demo hesabı kaldırıldı" de |
| **C-6** | `assets/js/bulut-kimlik.js:34, 37, 40` | Supabase URL + `anon` JWT + oda kodu | **Canlıda var** — tasarım gereği; anahtar kamuya açık **[D]** | Evet | **Silinemez** (uygulama çalışmaz) | Anahtar zaten public; risk oda kodunun "ortak sır" sayılması (**P2-4**) |
| **C-7** | `yayin/assets/js/varsayilan-veri.js:32` | **Düz metin varsayılan parola** (eski paket) | **Bugün canlı değil** — `yayin/` izlenmiyor **[Ö]**; ama README §7.2 bu paketi yüklemeyi söylüyor **[D]** | **Hayır** (`.gitignore:yayin/`) | Gerekli (paket elden geçmeli) | Paket **imha edilmeli**, yenisi PII temizliğinden sonra üretilmeli |
| **C-8** | `yayin/assets/js/depo.js:763-770` | **Çalıştırılabilir** ikinci hesap: gerçek e-posta + 4 haneli parola + `rol:'yetkili'` | Aynı (C-7) | Hayır | Gerekli | Aynı — paket imha |
| **C-9** | `yedek-personel/`, `yedek-plan/`, `yedek-saglik/` (yerel JSON) | Gerçek personel/plan/sağlık verisi + düz metin parolalar | **Hayır** — izlenmiyor (`.gitignore`), `git ls-files` = 0 **[Ö]** | Hayır | Önerilir (cihazda) | Depo dışında, şifreli ortamda tut; gereksiz yedekleri sil |
| **C-10** | `saglik-analiz.txt`, `saglik-yazim.txt` (kök) | Sağlık verisi türevi | **Hayır** — izlenmiyor **[D]** | Hayır | Önerilir | Kök dizinden çıkar |

### 7.2 R17 ile çelişki / düzeltme

| R17 ifadesi | Bu görevin bulgusu | Fark |
|---|---|---|
| "`depo.js` içindeki tarihsel parola **yorumu**" | Doğru — `depo.js:1632-1637` **yorum**; değerler koddan kaldırılmış **[D]** | ✔ |
| README'de PII | Doğru, **3** konum: `:138`, `:1040`, `:2248` **[D]** | R17 2 konum saymıştı → **eksik** |
| "Yayın paketindeki eski parola riski" | Doğru **ve daha ağır**: `yayin/` içinde (a) varsayılan parola, (b) **çalıştırılabilir** ikinci hesap bloğu **[D]** | R17 yalnız (a)'yı saymıştı |
| `yayin/` durumu | **Git tarafından izlenmiyor** (`ls-files` = 0) → bugün yayınlanmıyor **[Ö]** | R17 "bayat paket" demişti; "izlenmiyor" ayrımı yoktu |

### 7.3 Canlı yayın ve Git geçmişi — dürüst tablo

- **C-1…C-5 canlıdadır.** Pages depo kökünü servis ediyorsa (`package.json:6` homepage + kökte `index.html` **[D]**) README ve `assets/js/*.js` doğrudan indirilebilir. Sayfa kaynağı **doğrulanmadı** [E].
- **C-2/C-4 zaten Git geçmişindedir.** Geçmişi yeniden yazmak (filter-repo/BFG) tüm SHA'ları değiştirir, açık PR'ları ve klonları bozar; **tek başına yeterli değildir** çünkü veri hâlâ çalışma ağacındadır ve GitHub'ın fork/cache kopyaları kalır.
- **Bu yüzden öneri:** "geçmişten sil" yerine **"artık sır değil kabul et + değeri kaldır + gerçek parolaları değiştir"**. Gerçek parola hiçbir zaman depoda olmadı (yalnız 4 haneli demo parolaları vardı).

---

## 8. Git ve otomatik yayın güvenliği

### 8.1 Ölçülen durum (salt okunur)

| Öğe | Değer | Etiket |
|---|---|---|
| Aktif dal | `calisma/b3-guvenlik` | **[Ö]** |
| `core.hooksPath` | `.githooks` | **[Ö]** |
| `core.autocrlf` | `true` | **[Ö]** |
| `HEAD` | `5ec6fd0` — "guvenlik: B3 P2 P3 ve PostgreSQL test hazirligi" (10.11.2026) | **[Ö]** |
| `origin/main` = yerel `main` | `99ed617` — "belge: 2.28.0 surum notlari…" | **[Ö]** |
| `origin/main...HEAD` | **0 geride / 2 ileri** | **[Ö]** |
| `origin/main..HEAD` dosya farkı | **27 dosya** | **[Ö]** |
| `git diff --stat HEAD` | **12 dosya, +2.064 / −143 satır** (commit edilmemiş) | **[Ö]** |
| `git status` | 12 değişik + 14 izlenmeyen | **[Ö]** |

**Commit edilmemiş 12 dosya [Ö]:** `README.md`, `assets/js/bulut.js` (+1059), `index.html`, `package.json`, `supabase/MIGRASYON-DURUM.md` (+53), `test/PG-ORTAM-ONKONTROL.sql`, `test/girisbuluttest.js`, `test/sema_rls_test.js` (+57), `test/senkrontest.js` (+801), `test/sifirlamaguvenlik_test.js`, `tools/kontrol.js` (+87), `tools/yayin-hazirla.js`.

> **R17 ile çelişki [Ö]:** R17 "Git'e dokunulmadı; `git status`'ta yalnız R17 raporu görünür" diyordu. **Gerçek:** 12 dosya değişik, 14 dosya izlenmeyen. Bu, R17'nin en maddi hatasıdır; "denetlenen kod = commit'lenmiş kod" varsayımı bu yüzden geçersizdir.

### 8.2 Otomatik push ↔ GitHub Pages ilişkisi

`post-commit` (`.githooks/post-commit`):

| Satır | Davranış |
|---|---|
| `:9-12` | `ISG_OTOMATIK_PUSH=0` ise atlanır (tek kaçış yolu) |
| `:15-19` | Ayrık HEAD ise atlanır |
| `:21-24` | `origin` yoksa atlanır |
| `:27-29` | `git push origin "HEAD:refs/heads/$dal"` → **commit'in bulunduğu dalı** push eder |
| `:31-35` | Başarısızsa **uyarı basar, `exit 0`** → commit yerelde kalır, kullanıcı fark etmeyebilir |

`pre-push` (`.githooks/pre-push`):

| Satır | Davranış |
|---|---|
| `:9-13` | `ISG_TEST_ATLA=1` → **tüm kapı atlanır** |
| `:15-19` | `node tools/varlik-surum.js --denetle` → damga uyuşmazlığında push durur |
| `:21-26` | `npm test` (11 komut) kırmızıysa push durur |

**Zincir [D][Ç]:**

```
git commit  ──post-commit──►  git push origin <mevcut dal>
                                   │
                                   ├─ pre-push: varlik-surum --denetle
                                   ├─ pre-push: npm test
                                   └─ push başarılı
                                          │
                                          ├─ dal = main  ──► GitHub Pages YAYIN + CI (kontrol.yml:4-5)
                                          └─ dal ≠ main  ──► yalnız uzak dal; YAYIN YOK
```

| Soru | Cevap | Etiket |
|---|---|---|
| Her commit otomatik push yapıyor mu? | **Evet** (yalnız `ISG_OTOMATIK_PUSH=0` değilse) | [D] |
| Hangi dal push ediliyor? | **O anki dal** (`HEAD:refs/heads/$dal`) — `main`'e zorlama yok | [D] |
| `main` commit'i Pages yayınına yol açıyor mu? | **Evet** — Pages kaynağı `main` ise. CI yalnız `main` push'unda çalışır (`kontrol.yml:3-5`) → **dolaylı kanıt** [Ç]; ayar doğrulanmadı [E] | [Ç][E] |
| Çalışma dalındaki commit'in yayın etkisi? | **Yok** (bu dal `calisma/b3-guvenlik`) | [D][Ç] |
| Pre-push testleri hangi koşulda çalışıyor? | Normal push'ta **her zaman**; `ISG_TEST_ATLA=1` ile atlanır | [D] |
| Yayın hazırlama mevcut `yayin/`'e nasıl davranıyor? | **Hiç dokunmuyor** — varsa hata verip `exit 1` | `yayin-hazirla.js:22-29` **[D]** |
| Yanlış/eski dosya yayını nasıl önlenir? | **Bugün önlenmiyor.** Paketleyici `assets/` dizinini **filtresiz** kopyalar, `README.md`'yi pakete koyar, hassas veri taraması yapmaz | `:31-38, 61-66` **[D]** |

### 8.3 `tools/yayin-hazirla.js` — ayrıntılı davranış

| Özellik | Durum | Satır |
|---|---|---|
| Hedef varsa durur, silmez/üzerine yazmaz | ✔ iyi | `:20-29` |
| Zorla silme seçeneği yok | ✔ iyi | `:10-11` |
| Kopyalanan kök dosyalar | `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, **`README.md`** | `:31-37` |
| Kopyalanan dizin | **`assets` tamamı** (filtre yok) | `:38, 64-66` |
| Kaynak yoksa | **Sessizce atlar**, yine "hazır" der | `:62, 65, 69` |
| Hassas veri taraması | **Yok** | — |
| Manifest/checksum | **Yok** | — |
| `--hedef` (farklı çıktı klasörü) | **Yok** | — |

> **Sonuç [D][Ç]:** `assets/` içine düşen her şey (`.bak`, dışa aktarılmış JSON, `_*.png`, `.env`) **uyarısız** pakete gider. `.gitignore` burada korumaz, çünkü kopyalama Git üzerinden değil **dosya sistemi** üzerinden yapılır.

### 8.4 `tools/yayin-dogrula.js`

| Özellik | Durum |
|---|---|
| Ne yapar | Canlı `index.html` + her JS/CSS'i indirir, **SHA-1 (CRLF→LF normalize)** ile yerelle karşılaştırır (`:73-107`) |
| Uyuşmazlıkta | `exit 1` (`:142-151`) |
| `?v=` damgası uyuşmazlığı | Ayrı hata sınıfı (`:86-88`) |
| Sınırı | **Yalnızca `main`'in servis ettiği içeriği** doğrular; **hangi commit'in** yayınlandığını söylemez [Ç] |

### 8.5 Yanlış/eski dosya yayınını önleme — öneri (uygulanmadı)

1. Paketleyiciye **beyaz liste** (yalnız `index.html`, `404.html`, `manifest.webmanifest`, `.nojekyll`, `assets/js/*.js`, `assets/css/*.css`, `assets/img/*`) ve **README hariç** kural.
2. `--hedef <klasör>` parametresi (mevcut `yayin/`'i elle taşıma zorunluluğunu kaldırmadan, farklı ada üretim).
3. Üretim sonrası **hassas desen taraması** (e-posta, 4+ haneli parola ataması, `sifre:` anahtarı, `C:\Users\`, üç parçalı base64url JWT deseni).
4. `yayin/manifest.json`: dosya listesi + SHA-256 + kaynak commit SHA.
5. `_headers` / `_redirects` üretimi (Cloudflare pilotu için, §12.6).

---

## 9. Test kapsamı

> **Bu görevde hiçbir test çalıştırılmadı** (görev sınırı). Aşağıdaki tablo **statik okumaya** dayanır: dosya adları, `package.json` zinciri ve test dosyalarının başlıkları/yorumları.

### 9.1 Mevcut zincir

`npm test` = `kontrol.js` → `belge-test.js` → `acil-tarih-dogrula.js` → `yetkikapsam.js` → `uzmanatama_ui_test.js` → `sifirlamaguvenlik_test.js` → `yetkirol_test.js` → `rolparite_test.js` → `sema_rls_test.js` → `senkrontest.js` (`package.json:11`) **[D]**

**Ayrıca var ama zincirde değil:** `girisbuluttest.js`, `bulutgiristest.js`, `kullanicitest.js`, `onaytest.js`, `onayui_test.js`, `sagliktest.js`, `sagliktoplutest.js`, `p7_senaryo_test.js` **[D]** (`test:` betikleri).

### 9.2 Konu × kapsam matrisi

| # | Konu | Kapsanıyor mu? | Nerede / neden | Etiket |
|---|---|---|---|---|
| 1 | **Oturumsuz yazma** | **Kısmen** | `senkrontest.js` "R-1: oturum yoksa yazma isteği oluşmaz" senaryoları (+801 satır eklenmiş, commit edilmemiş) — **istemci kapısı** test edilir, sunucu değil | [D] |
| 2 | **Yetkisiz kullanıcı** | Kısmen | `yetkikapsam.js`, `yetkirol_test.js` — istemci rol/kapsam kararları | [D] |
| 3 | **Rol yükseltme** | Kısmen | `rolparite_test.js` (istemci↔SQL parite), `yetkirol_test.js`; **sunucu tarafı rol yükseltme denemesi yok** | [D] |
| 4 | **Parola aktarımı** | **Kısmen** | `sifirlamaguvenlik_test.js`, `senkrontest.js`; `sema_rls_test.js` parola alanı denetlemez | [D] |
| 5 | **Yeni cihaz girişi** | **Evet (birim)** | `girisbuluttest.js` — bulut yarışı/bekleme kapısı | [D] |
| 6 | **İlk kurulum** | Evet (birim) | `girisbuluttest.js`, `sifirlamaguvenlik_test.js` | [D] |
| 7 | **Anon erişim** | **HAYIR — kritik boşluk** | `sema_rls_test.js` yalnız *"anon açığının AÇIK olması"* durumunu **statik olarak** doğrular (`:14`); **anon'un gerçekten erişemediğini** test eden hiçbir test yok | [D] |
| 8 | **RLS politika bütünlüğü** | **Statik evet, davranışsal hayır** | `sema_rls_test.js` (~50 kontrol), `p7_senaryo_test.js` §E; gerçek PG yok (`MIGRASYON-DURUM.md:169-173`) | [D] |
| 9 | **Varsayılan fonksiyon yetkileri** | **Statik evet** | `sema_rls_test.js` `20261113` varlığını denetler; `pg_default_acl` **ölçülmez** | [D] |
| 10 | **Yayın paketi hassas veri taraması** | **HAYIR** | `tools/` içinde böyle bir betik yok; `kontrol.js`'te PII/token araması 0 sonuç **[Ö]** | [D][Ö] |
| 11 | **Otomatik push riski** | **HAYIR** | `kontrol.js:2373-2374` yalnız "`post-commit` `git push` içeriyor mu" diye **varlığını** doğrular — *riski* değil | [D] |
| 12 | **Cloudflare Access testleri** | **HAYIR** | Depoda Cloudflare'e dair hiçbir dosya/test yok (`_headers`, `_redirects`, `wrangler.toml` = yok) **[Ö]** | [Ö] |

### 9.3 Kanıtlanmış dokümantasyon boşluğu

`test/P7-TEST-PLANI.md` gerçek PostgreSQL senaryo betiği olarak **`test/rls-r4-v2.js`**'e atıf yapar (S1–S12). **Bu dosya depoda yok** (`Test-Path` = False) **[Ö]**. Yani "canlı RLS senaryoları" planı, dosyası olmayan bir betiğe dayanıyor.

### 9.4 Önerilen yeni testler (uygulanmadı — öneri)

| # | Öneri | Tür | Kabul kriteri |
|---|---|---|---|
| **T-1** | `test/anon_erisim_test.js` | Statik + (opsiyonel) canlı | `20261112`/`20261113` metinlerinde `isg_veri_anon`'u **düşüren** hiçbir ifade olmadığını **açıkça** raporlar; "anon açık" durumunu **başarısızlık** olarak işaretler (bugünkü test tersini yapıyor) |
| **T-2** | `test/govde_sizinti_test.js` | Birim | `gonderiGovdesi()` içinde `sifre` anahtarı **hiçbir koşulda** yok; `saglikTakip` daima `[]`; `sifreAktarimi:true` iken bile varsayılan testte yok |
| **T-3** | `test/canli_parite_test.js` | Entegrasyon (ağ) | `origin/main` blob'u ile çalışma ağacı `bulut.js` **aynı** değilse uyarı; "denetlenen kod = yayınlanan kod" iddiası otomatik çürütülür |
| **T-4** | `test/paket_hassas_test.js` | Statik | `yayin/` üretildikten sonra e-posta/JWT/`C:\\Users\\`/`sifre:` desenleri **0**; ihlalde `exit 1` |
| **T-5** | `test/paket_manifest_test.js` | Statik | `yayin/manifest.json` içindeki her dosya beyaz listede; liste dışı dosya varsa hata |
| **T-6** | `test/hook_riski_test.js` | Statik | `post-commit` `$dal` push ediyorsa **ve** `main` ise uyarı; `ISG_TEST_ATLA` dokümante; `exit 0` ile sessiz başarısızlık **fail** sayılır |
| **T-7** | `test/migration_durum_test.js` | Statik | Migration başlığı ile `MIGRASYON-DURUM.md` ve `sema_rls_test.js` beklentisi **tek kaynaktan** okunur; üçü çelişirse hata (P2-3'ü yapısal olarak çözer) |
| **T-8** | `test/rls-r4-v2.js` (eksik dosya) | Gerçek PG (elle) | S1–S12: anon `SELECT/INSERT/UPDATE/DELETE` **reddedilmeli**, `authenticated` üye **kendi odasında** başarılı, yabancı oda **red** |
| **T-9** | `test/auth_gecis_test.js` | Birim | `yetki.oturum()` imzası korunurken token moduna geçiş; 401 → "yeniden giriş" metni; 403 → "yazma yetkisi yok" metni |
| **T-10** | `test/access_politika_test.js` | Statik | `_headers` içinde `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy` (en az `default-src 'self'`) ve `Permissions-Policy` var |

> **Not [Ç]:** T-1 ve T-4 olmadan, "güvenlik kapandı" iddiasını **hiçbir otomatik kontrol** doğrulamaz. Bugünkü test seti, açığın **var olduğunu** belgeleyen statik kontroller içeriyor; bu doğru bir dürüstlüktür ama **regresyon koruması sağlamaz**.

---

## 10. P0–P3 risk tablosu

> Öncelik tanımı: **P0** = bugün canlıda istismar edilebilir / veri bütünlüğü veya gizliliği ihlal edilmiş sayılmalı; **P1** = yayın veya geçiş sürecinde kritik; **P2** = yapısal/zincirsel zayıflık; **P3** = hijyen.

### 10.1 P0 — derhal

| ID | Risk | Kanıt | Etki | Olasılık |
|---|---|---|---|---|
| **P0-1** | `anon` rolü `isg_veri` üzerinde **tam CRUD** (`for all using(true)`) | `20261110:8-9`, `20261112:27, :193-194` **[D]**; canlı doğrulama [E] | Tüm oda verisi okunur/değiştirilir/silinir; **düz metin parolalar dâhil** | **Yüksek** (anahtar sitede gömülü) |
| **P0-2** | **Canlı (`main`) istemci tüm veri kümesini paylaşılan satıra yazar** — `sifre` ayıklaması yok | `origin/main:assets/js/bulut.js` `gonder()` → `var govde = ISG.depo.al();` **[D][Ö]** | Kullanıcı parolaları ağda ve DB'de düz metin; P0-1 ile birleşince **herkes okur** | **Yüksek** |
| **P0-3** | Denetlenen güvenlik yamaları **commit edilmemiş** (12 dosya / +2.064 satır); canlı `main` = `99ed617` | `git diff --stat HEAD`, `git rev-parse` **[Ö]** | "Düzeltildi" sanılan her şey canlıda **yok**; denetim raporu yanlış güven verir | **Kesin** (ölçüldü) |
| **P0-4** | Yerel `yayin/` paketinde **çalıştırılabilir düz metin kimlik bilgileri**; README bu paketi yüklemeyi söylüyor | `yayin/assets/js/varsayilan-veri.js:32`; `yayin/assets/js/depo.js:763-770` **[D]**; `README.md:1064-1071` **[D]** | Paket bir kez yüklenirse **bilinen yönetici parolası** yayınlanır | Orta (disiplin) |
| **P0-5** | Sağlık verisi, **istemciye gömülü sabit anahtarlı XOR** ile "şifrelenip" paylaşılan satıra yazılıyor | `saglik-takip.js:37-38, 61-70`; `tools/saglik-aktar.js:492-496` **[D]** | Sağlık verisi = özel nitelikli kişisel veri; anon okuyabilir + anahtar kodda → **fiilen düz metin** | **Yüksek** |

> **P0-5 gerekçesi [D][Ç]:** `SIFRE_ANAHTAR` sabiti istemci paketindedir; XOR + `btoa` bir şifreleme değil, kodlamadır. `bulut.js:1018-1019` ana gövdede `saglikTakip`'i boşaltır, **ama** `saglik-aktar.js` ayrı bir araç olarak aynı satıra `veri` PATCH'i yapar. Yani "sağlık verisi paylaşılan gövdeye girmez" iddiası **yalnız ana istemci yolu** için doğrudur, araç yolu için **yanlıştır**.

### 10.2 P1 — yayın/geçiş kritik

| ID | Risk | Kanıt | Etki |
|---|---|---|---|
| **P1-1** | Parolalar **düz metin** saklanır ve doğrulanır; hash/KDF yok, deneme sınırı yok | `depo.js:3164`, `giris.js:56` **[D]** | Cihaz/XSS/yedek sızıntısında tüm parolalar açık |
| **P1-2** | Eski araçlar (`personel-aktar`, `plan-aktar`, `saglik-aktar`) **anon anahtarıyla doğrudan PATCH** yapar; istemci kapıları (oturum/rol) devre dışı | `personel-aktar.js:539-542`, `plan-aktar.js:513-516`, `saglik-aktar.js:492-496` **[D]** | "Yetkisiz yazma yok" iddiası yalnız UI için geçerli; CLI ile her şey yazılır |
| **P1-3** | `post-commit` **otomatik push**; başarısızlıkta `exit 0` → sessiz | `.githooks/post-commit:27-35` **[D]** | `main`'de commit = anında yayın; hata fark edilmez |
| **P1-4** | Cloudflare pilotu için **`_headers`/CSP yok** | `Test-Path _headers` = False **[Ö]** | Access arkasında olsa bile XSS/clickjacking yüzeyi açık |
| **P1-5** | PII izlenen dosyalarda (`README.md:138/1040/2248`, `varsayilan-veri.js:59`) | **[D]** | KVKK açısından kamuya açık kişisel veri; Git geçmişinden silinemez |
| **P1-6** | README, **yayın paketine** kopyalanıyor | `yayin-hazirla.js:36` **[D]** | PII temizlenmeden paket üretilirse PII paketlenir |

### 10.3 P2 — yapısal

| ID | Risk | Kanıt | Etki |
|---|---|---|---|
| **P2-1** | `pg_default_acl` `anon=X` → **yeni her fonksiyon** anon yetkili doğar | `20261113:36-39, 148-152` **[D]** | Sızıntı tekrar eder; `20261113` yalnız bugünkü 4 fonksiyonu kapatır |
| **P2-2** | Paketleyici `assets/` tamamını **filtresiz** kopyalar; kaynak yoksa sessiz atlar | `yayin-hazirla.js:38, 62, 65` **[D]** | Yanlış/eski dosya yayına gider |
| **P2-3** | Test, migration başlığındaki **"UYGULANMADI"** ifadesini şart koşuyor | `sema_rls_test.js:75-76, 266-267` **[D]** | Belge güncellenince test kırılır → belge gerçeğe uydurulamaz |
| **P2-4** | Oda kodu "ortak sır" olarak kullanılıyor; anon anahtar herkese açık | `bulut-kimlik.js:24, 40` **[D]** | Oda kodunu bilen herkes (P0-1 ile) tüm veriyi alır; kod URL'de/loglarda görünür |
| **P2-5** | Oturum yalnız `kullaniciId` taşır, imzasız; süre yok | `yetki.js:198-207` **[D]** | Tek `localStorage` yazımı = tam yetki |
| **P2-6** | Tek satır + tek JSONB → **eşzamanlı yazmada son yazan kazanır** (iyimser kilitleme var ama tüm gövde) | `bulut.js:1271-1275` **[D]** | Veri kaybı (güvenlik değil, bütünlük) |

### 10.4 P3 — hijyen

| ID | Risk | Kanıt |
|---|---|---|
| **P3-1** | `MIGRASYON-DURUM.md` §2.1 commit edilmemiş; "uygulandı/uygulanmadı" ikiliği belirsiz | `git status` **[Ö]** |
| **P3-2** | `test/Resimler.lnk` izlenmeyen Windows kısayolu (yanlışlıkla commit'lenebilir) | `git status` **[Ö]** |
| **P3-3** | `test/rls-r4-v2.js` planlanmış ama **yok** | `Test-Path` = False **[Ö]** |
| **P3-4** | `yedek-*/` ve `saglik-*.txt` kökte duruyor (izlenmiyor ama cihazda) | `.gitignore` **[D]** |
| **P3-5** | `kontrol.js` 3.795 satır tek dosya — bakım riski | **[Ö]** |

### 10.5 R17 devralınan risklerin durumu

| R17 riski | Bu görevde | Not |
|---|---|---|
| P0-A `anon for all` | **AÇIK** | Aynı sonuç; kanıt güçlendirildi (`:193-194`) |
| P0-B otomatik push | **AÇIK** | §8.2 |
| P0-C PII | **AÇIK** | §7; **2 konum eklendi** (C-3, C-8) |
| P0-D yayın paketi | **AÇIK** | §7 C-7/C-8; "izlenmiyor" ayrımı eklendi |
| P0-E canlı ölçüm yok | **AÇIK** | [E] |
| — | **YENİ: P0-2** | Canlı istemci parolayı gönderiyor — R17 bunu "kaynak kodda düzeltildi" diye kapatmıştı; **canlı için yanlış** |
| — | **YENİ: P0-5** | Sağlık verisi XOR + araç yolu |

---

## 11. Önerilen uygulama sırası

### 11.1 Sıra ve gerekçe (tek bakışta)

```
F0  Çalışma ağacı disiplini (commit sınırı)          ← her şeyin önkoşulu
 │
F1  PII temizliği                                     ← otomatik push yayına götürür, önce bu
 │
F2  Yayın hattı güvenlik kapısı (paket + tarama)      ← PII'siz paket üretilebilsin
 │
F3  Supabase Auth mimarisi (istemci + token)          ← "geçiş mimarisi ÖNCE"
 │
F5  RLS / tenant izolasyonu (politikaların gözden geçirilmesi)
 │
F4  Anon erişiminin güvenli kapatılması               ← YALNIZ F3 canlıda çalıştıktan sonra
 │
F6  Yeni cihaz ve parola yönetimi (Auth üzerine)
 │
F7  Cloudflare Pages + Access pilotu                  ← `_headers` F2'den gelir
```

### 11.2 Yasak sıra (açıkça)

> ❌ **Önce `isg_veri_anon`'u düşür, sonra Auth geliştir.** Bu sıra:
> 1. tüm cihazlarda eşitlemeyi **keser** (§3.7-3.8),
> 2. kullanıcıları "veri kayboldu" paniğine sokar → **yerel veriyi sıfırlama** riski (P2-6 ile birleşince gerçek veri kaybı),
> 3. açığı kapatmaz, çünkü `anon` **tablo GRANT**'ı kalır (§3.3) — geri açan her işlem açığı anında geri getirir.
>
> ✔ **Doğru sıra:** önce **kimlik doğrulamalı istemci** (F3), sonra **politika** (F5), en son **anon kesimi** (F4). `PLAN-R4-SUPABASE.md:68-70` de bunu söyler.

### 11.3 İş paketleri

| # | Amaç | Ön koşul | Değişecek dosyalar | DB etkisi | Risk | Test | Geri dönüş | Onay |
|---|---|---|---|---|---|---|---|---|
| **F0** | Denetlenen kod ile yayınlanan kodun aynı olduğunu garanti et; commit'leri anlamlı gruplara ayır | Yok | (yalnız Git; dosya içeriği değişmez) | Yok | Yanlış gruplama → bisect zorluğu | `npm test` yeşil | `git reset --soft` | **O-1** |
| **F1** | C-1…C-5, C-7, C-8 PII temizliği; `yayin/` imhası | F0 (temiz taban) | `README.md`, `varsayilan-veri.js`, `depo.js` (yorum), `yayin/` (elle imha) | Yok | İlk kurulum akışının bozulması (C-4 kimliği değişirse) | `npm test` + elle giriş | `git revert` | **O-2** |
| **F2** | Paketleyiciye beyaz liste + `--hedef` + manifest + hassas tarama; `_headers` üretimi | F1 | `tools/yayin-hazirla.js`, yeni `tools/paket-denetle.js`, `_headers` | Yok | Paket eksik dosya → site bozuk | T-4, T-5, T-10 | Betiği eski sürüme al | **O-3** |
| **F3** | Supabase Auth: `signInWithPassword`, token saklama, `Authorization` başlığı, `yetki.oturum()` imzasını koruma | F0 | `giris.js`, `yetki.js`, `bulut.js`, `bulut-kimlik.js` (anon anahtar yalnız `apikey`), `index.html` | `isg_uyelik` satırları (gerçek uuid) | **Yüksek** — giriş tamamen değişir | T-9 + elle senaryo | Anon moda dönüş (tek bayrak) | **O-4, O-5** |
| **F5** | RLS politikalarının Auth ile uyumu: `isg_uye`/`isg_uye_yazar` gerçek veriyle doğrulama, tenant sınırı | F3 (token) + `20261111`/`20261112` uygulanmış | `20261112` (gerekirse düzeltme), yeni migration | Politika/izin | Yanlış `aktif`/`kurum_id` → **herkes kilitlenir** | T-8 (gerçek PG) | `drop policy` + eski politika | **O-6** |
| **F4** | Anon kesimi: `drop policy isg_veri_anon` + `revoke all on isg_veri from anon` **tek transaction** | F3 **canlıda** + F5 doğrulanmış + geri dönüş penceresi | Yeni migration `2026xxxx_b4_anon_kesim.sql` | **Kritik** | Eşitleme durur (geri dönüş 1 satır) | Anon GET → `[]`/401; auth GET → veri | `create policy` geri aç | **O-7** |
| **F6** | Yeni cihaz + parola yönetimi: davet, sıfırlama, MFA (opsiyonel) | F3 | `giris.js`, `depo.js`, `varsayilan-veri.js` | `auth.users` | Kullanıcı kilidi | T-9 + elle | Auth panelinden sıfırlama | **O-8** |
| **F7** | Cloudflare Pages + Access pilotu | F2 (`_headers`), F4 sonrası tercih edilir | `_headers`, `_redirects`, yeni workflow | Yok | Pilot yanlış yapılandırma → site erişilemez | T-10 + elle | Pages projesini sil, GitHub Pages açık kalır | **O-9, O-10** |

### 11.4 F3 öncesi zorunlu karar (mimari)

Auth'a geçerken **üç seçenek** var; seçim yapılmadan F3 başlamamalıdır:

| Seçenek | Açıklama | Artı | Eksi |
|---|---|---|---|
| **S-A** | Supabase Auth + `isg_uyelik` (mevcut Model-2) | Migration'lar hazır | Kullanıcı göçü gerekir |
| **S-B** | Supabase Auth + e-posta = oda anahtarı (tek oda) | Basit | Çok kiracılı yapıya uymaz |
| **S-C** | Auth yok; **anon politika `select`-only** yapılıp yazma JWT'ye bırakılır | Küçük adım | "Salt okunur anon" hâlâ **tüm veriyi** açar (parolalar dâhil) → **kabul edilemez** |

> **Öneri:** S-A. S-C **reddedilmelidir**, çünkü P0-1'in etkisini "okuma"ya indirger ama veri zaten parola içeriyor.

---

## 12. Dosya bazlı düzeltme planı

> Hiçbiri bu görevde uygulanmadı. "Satır" sütunu **mevcut** satır numarasıdır; düzeltme sonrası kayabilir.

### 12.1 F1 — PII temizliği

| Dosya | Satır | Değişiklik | Risk | Test | Onay |
|---|---|---|---|---|---|
| `README.md` | `1040` | `cd C:\Users\…` → `cd <proje-klasörü>` | Yok | `belge-test.js` | O-2 |
| `README.md` | `2248` | Gerçek e-posta → "yönetici hesabı" | Sürüm notu anlamı korunmalı | `belge-test.js` | O-2 |
| `README.md` | `138` | Ad-soyad → "Kurulum hesabı" | README tablosu tutarlı kalmalı | `belge-test.js` | O-2 |
| `README.md` | `562-590`, `1064-1071` | `yayin/` yükleme talimatı **kaldırılmalı** veya "yalnız F2 sonrası" notu | Kullanıcı akışı değişir | `belge-test.js` | O-2 |
| `assets/js/varsayilan-veri.js` | `57-63` | Gerçek kimlik → genel kimlik (`yonetici@kurulum.local`), `sifre:''` korunur | **İlk kurulum akışı aynı kalır**; `yetkikapsam.js` `id:'u1'` bekliyor → **id değişmemeli** | `yetkikapsam.js`, `yetkirol_test.js` | O-2 |
| `assets/js/depo.js` | `1632-1637` | Yorumdan e-posta ve parola değerlerini sil | Yok (yorum) | `npm test` | O-2 |
| `yayin/` | tümü | **İmha** (elle, depo dışına taşı/arşivle) | Geri dönüş yok → önce arşiv | — | O-2 |

> **Dikkat [D]:** `test/yetkikapsam.js:397-398` ve `test/yetkirol_test.js:62` `ISG.YONETICI_HESAP()[0]` üzerinden `id:'u1'` ve `tumIsyerleri` bekliyor. Kimlik metni değişebilir; **`id` değişemez**.

### 12.2 F2 — yayın hattı kapısı

| Dosya | Satır | Değişiklik | Risk | Test | Onay |
|---|---|---|---|---|---|
| `tools/yayin-hazirla.js` | `31-38` | Beyaz liste: README **çıkar**, `assets` yerine `assets/js`, `assets/css`, `assets/img` | Eksik dosya → site bozuk | T-5 | O-3 |
| `tools/yayin-hazirla.js` | `18` | `--hedef <klasör>` desteği (varsayılan `yayin/`) | Mevcut fail-closed davranışı korunmalı | `npm run yayin` elle | O-3 |
| `tools/yayin-hazirla.js` | `62, 65` | Kaynak yoksa **hata** (sessiz atlama yok) | Katılaşma | T-5 | O-3 |
| **yeni** `tools/paket-denetle.js` | — | E-posta / JWT / `C:\Users\` / `sifre:` / 4+ hane parola deseni taraması; ihlalde `exit 1` | Yanlış pozitif → paket bloklanır | T-4 | O-3 |
| **yeni** `yayin/manifest.json` (üretilen) | — | Dosya + SHA-256 + kaynak commit | — | T-5 | O-3 |
| **yeni** `_headers` | — | CSP (`default-src 'self'`), `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` | CSP yanlışsa site bozulur → **report-only ile başla** | T-10 | O-3, O-10 |
| **yeni** `_redirects` | — | `404` yönlendirmesi | — | elle | O-10 |

### 12.3 F3 — Auth (istenci)

| Dosya | Satır | Değişiklik | Risk | Test | Onay |
|---|---|---|---|---|---|
| `assets/js/bulut-kimlik.js` | `32-57` | `anon` anahtar yalnız `apikey`; Auth için ayrı yapılandırma (URL aynı) | Anahtar public kalır (tasarım) | T-9 | O-4 |
| `assets/js/bulut.js` | `601-605` | `Authorization` başlığı: token varsa **token**, yoksa **anon** (geçiş modu) | Yanlış başlık → 401 | T-9 | O-4 |
| `assets/js/bulut.js` | `593-684` | 401'de **token yenileme** denemesi (tek kez), sonra "yeniden giriş" | Sonsuz döngü riski | T-9 | O-4 |
| `assets/js/yetki.js` | `175-207` | `oturum()` **imzası korunur**; içine `accessToken` alanı eklenir (opsiyonel, geriye uyumlu) | `bulut.js:184-188` buna bağlı | `senkrontest.js` | O-4 |
| `assets/js/giris.js` | `38-58` | Yerel parola karşılaştırması → `signInWithPassword`; yerel yol **fallback** olarak korunur (bulut kapalı kurulum) | **En yüksek riskli değişiklik** | T-9 + elle | O-5 |
| `index.html` | `1226-1231` | Script sırası: Auth istemcisi `bulut.js`'ten **önce** | Sıra hatası → `undefined` | `kontrol.js:2667-2674` | O-4 |

### 12.4 F5/F4 — RLS ve anon kesimi

| Dosya | Satır | Değişiklik | Risk | Test | Onay |
|---|---|---|---|---|---|
| **yeni** `supabase/migrations/<tarih>_b4_anon_kesim.sql` | — | `begin; revoke all on table public.isg_veri from anon; drop policy if exists "isg_veri_anon" on public.isg_veri; -- doğrulama: pg_policies'te anon yoksa devam; commit;` | **Kesinti** | T-8 | O-7 |
| **yeni** `supabase/migrations/<tarih>_b4_default_acl.sql` | — | `alter default privileges for role postgres in schema public revoke execute on functions from anon;` | Gelecekteki fonksiyonlar | T-8 | O-6 |
| `test/sema_rls_test.js` | `75-76, 266-267` | "UYGULANMADI" beklentisi **tek kaynaktan** okunur (T-7) | Test kırılması | `npm test` | O-6 |

### 12.5 Diğer

| Dosya | Satır | Değişiklik | Onay |
|---|---|---|---|
| `assets/js/saglik-takip.js` | `37-38` | Sabit `SIFRE_ANAHTAR` kaldırılmalı; gerçek şifreleme Auth/oturum anahtarına bağlanmalı (veya sağlık verisi buluta **hiç** gitmemeli) | O-2b |
| `tools/saglik-aktar.js` | `492-496` | Paylaşılan satıra sağlık verisi yazımı **kaldırılmalı** veya `service_role` + açık onayla sınırlanmalı | O-2b |
| `tools/personel-aktar.js`, `plan-aktar.js` | `539-542`, `513-516` | Anon PATCH yerine Auth token zorunlu | O-4 |
| `.githooks/post-commit` | `31-35` | Push başarısızsa `exit 1` (sessiz başarısızlık yerine görünür hata) | O-1 |
| `test/Resimler.lnk` | — | Sil veya `.gitignore`'a ekle | O-1 |

---

## 13. SQL ölçüm gereksinimleri

### 13.1 Kurallar

- Hepsi **salt okunur** `SELECT`'tir; `CREATE`/`ALTER`/`DROP`/`INSERT`/`UPDATE` **yoktur**.
- **Üretim projesinde değil**, ayrı/boş bir **test projesinde** çalıştırılmalıdır — aksi hâlde çıktı gerçek kiracı verisinin şema adlarını taşır.
- Çıktı `test/pg-sonuc-<tarih>.csv` olarak kaydedilir; rapora **değer** değil **özet** yazılır.
- Sonuç, "uygulandı/uygulanmadı" iddialarının **tek nesnel ölçüsü** olur.

### 13.2 S-1 … S-7 (kullanıcı tarafından çalıştırılacak)

```sql
-- S-1: isg_veri politikaları — anon var mı, hangi komut, hangi koşul?
select polname, cmd, roles, qual, with_check
  from pg_policies
 where schemaname = 'public' and tablename = 'isg_veri'
 order by polname;
-- Beklenen (güvenli): yalnız isg_veri_uye_oku/ekle/guncelle, roles = {authenticated}
-- Riskli: roles içinde {anon} ve cmd = 'ALL'

-- S-2: RLS gerçekten açık mı?
select c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('isg_veri', 'isg_uyelik', 'isg_oda')
 order by c.relname;

-- S-3: anon rolünün TABLO yetkileri (politikadan BAĞIMSIZ katman)
select table_name, privilege_type, is_grantable
  from information_schema.role_table_grants
 where table_schema = 'public'
   and grantee = 'anon'
   and table_name in ('isg_veri', 'isg_uyelik', 'isg_oda')
 order by table_name, privilege_type;

-- S-4: DELETE/TRUNCATE yetkisi var mı? (boş küme beklenir)
select grantee, privilege_type
  from information_schema.role_table_grants
 where table_schema = 'public' and table_name = 'isg_veri'
   and grantee in ('authenticated', 'anon')
   and privilege_type in ('DELETE', 'TRUNCATE');

-- S-5: fonksiyon EXECUTE yetkileri (pg_default_acl sızıntısı)
select p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE')          as anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
       has_function_privilege('service_role', p.oid, 'EXECUTE')  as service_role
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like 'isg_%'
 order by p.proname;
-- 20261113 sonrası beklenen: isg_rol_* için anon = false (4/4)

-- S-6: varsayılan yetkiler (kök neden) — DEĞİŞTİRMEZ, yalnız okur
select pg_get_userbyid(d.defaclrole) as rol,
       n.nspname as sema,
       d.defaclobjtype as nesne_turu,
       d.defaclacl::text as acl
  from pg_default_acl d
  left join pg_namespace n on n.oid = d.defaclnamespace
 where d.defaclobjtype = 'f';

-- S-7: isg_uyelik gerçek durumu (Auth'a geçiş planı için)
select oda, count(*) as uye,
       count(*) filter (where aktif is true)    as aktif,
       count(*) filter (where aktif is null)    as belirsiz,
       count(*) filter (where kurum_id is null) as kurumsuz
  from public.isg_uyelik
 group by oda
 order by oda;
-- NOT: kişisel veri (e-posta) SEÇMEZ; yalnız sayım döner.
```

### 13.3 Yorumlanma kuralları

| S-1 / S-3 sonucu | Anlam | Sonraki adım |
|---|---|---|
| `anon` politikası **var**, `cmd=ALL`, `qual=true` | **P0-1 doğrulandı** | F3 → F5 → F4 |
| `anon` politikası var, `cmd=SELECT` | Yazma kapalı olabilir ama **okuma hâlâ açık** | F1/F3 hızlandırılmalı |
| `anon` politikası **yok** | R17'nin temel varsayımı **yanlış** | Rapor düzeltilmeli; P0-1 kapanır |
| S-3'te `anon` **grant yok** + S-1'de politika **var** | Politika etkisiz → erişim yok | **P0-1 kapanır** — S-3 bu yüzden şart |

### 13.4 Kapatılamayan kanıt boşlukları (bu görevde)

| # | Eksik kanıt | Neden kapanmadı | Nasıl kapanır |
|---|---|---|---|
| E-1 | Canlı `pg_policies` içeriği | Bağlantı yasak | S-1…S-2 |
| E-2 | `anon` tablo GRANT'ları | Aynı | S-3…S-4 |
| E-3 | `pg_default_acl` güncel hâli | Aynı | S-6 |
| E-4 | GitHub Pages kaynağı (main/root mu, `/docs` mu) | API'ye gidilmedi | Depo ayarları ekran görüntüsü |
| E-5 | `pages.dev` + Access davranışı | Cloudflare'e bağlanılmadı | F7 pilotu |
| E-6 | Gerçek veri hacmi (kaç oda, kaç üye) | Bağlantı yasak | S-7 |
| E-7 | `yayin/`'in şu an canlıya etkisi | Pages kaynağı bilinmiyor | E-4 ile birlikte |

---

## 14. Kullanıcı onay kapıları

> Hiçbir kapı bu görevde açılmadı. Her kapı **yazılı onay** ister; sözlü/örtük onay sayılmaz.

| # | Kapı | Kapsam | Ön koşul | Açılmazsa |
|---|---|---|---|---|
| **O-1** | **Çalışma ağacı commit'i** | 12 dosya + `20261113` + raporlar; `post-commit` **kapatılarak** (`ISG_OTOMATIK_PUSH=0`) | `npm test` yeşil | F1 başlamaz |
| **O-2** | **PII temizliği (F1)** | `README.md`, `varsayilan-veri.js`, `depo.js` yorumu, `yayin/` imhası | O-1 | Canlıda PII kalır |
| **O-2b** | **Sağlık verisi (P0-5)** | `saglik-takip.js` anahtarı, `saglik-aktar.js` yazımı | O-1 | Özel nitelikli veri açık kalır |
| **O-3** | **Yayın hattı (F2)** | `yayin-hazirla.js`, `paket-denetle.js`, `_headers` | O-2 | Paket PII taşır |
| **O-4** | **Auth istemci iskeleti (F3-a)** | `bulut.js` başlık/token, `yetki.js` alanı, script sırası | O-1 | — |
| **O-5** | **Auth giriş akışı (F3-b)** | `giris.js` `signInWithPassword` | O-4 + test hesabı | Geçiş yapılamaz |
| **O-6** | **RLS/Auth uyumu (F5)** | Migration uygulama + `sema_rls_test.js` güncellemesi | O-5 + S-1…S-7 | — |
| **O-7** | **Anon kesimi (F4)** | `drop policy` + `revoke`, tek transaction | O-5 **canlıda** + O-6 | Açık kalır (bilinçli) |
| **O-8** | **Parola yönetimi (F6)** | Davet, sıfırlama, (varsa) MFA | O-5 | — |
| **O-9** | **Cloudflare Pages projesi (F7-a)** | Proje oluşturma, ilk deploy | O-3 | — |
| **O-10** | **Cloudflare Access (F7-b)** | Politika, kullanıcı listesi, özel alan adı | O-9 + K-1/K-2 | Pilot açılmaz |

### 14.1 Karar bekleyenler (uygulama değil, karar)

| # | Karar | Seçenekler | Etki |
|---|---|---|---|
| **K-1** | Özel alan adı kullanılacak mı? | (a) `*.pages.dev` (b) özel alan adı | Access politikası ve çerez alanı değişir |
| **K-2** | Access kullanıcı listesi | (a) e-posta allowlist (b) Google/IdP (c) herkese açık + parola | Pilot kapsamı |
| **K-3** | Auth mimarisi | S-A / S-B (S-C **red**) | F3 tasarımı |
| **K-4** | Sağlık verisi buluta gidecek mi? | (a) hiç gitmez (b) gerçek şifreleme ile gider | P0-5 çözümü |
| **K-5** | GitHub Pages ne zaman kapanacak? | (a) pilot sonrası (b) hemen | Geri dönüş yolu |

### 14.2 Bu görevde açılan kapı

**Hiçbiri.** R18 yalnız okuma ve raporlama yaptı.

### 14.3 Yasak işlemlerin denetimi (özkontrol)

| İşlem | Yapıldı mı? |
|---|---|
| Site dosyası değişikliği | **0** |
| Migration oluşturma/değiştirme | **0** |
| `README`/`depo.js` düzeltmesi | **0** |
| SQL çalıştırma / Supabase bağlantısı | **0** |
| Git commit / push / merge / checkout / branch | **0** |
| Hook çalıştırma/değiştirme | **0** |
| GitHub / Cloudflare ayarı | **0** |
| `yayin/` değişikliği veya yeniden üretimi | **0** |
| Deploy / yayın | **0** |
| Test çalıştırma | **0** (yalnız statik okuma) |
| Rapor dışı dosya oluşturma | **0** |

---

## 15. Nihai karar ve sıradaki görev

### 15.1 Nihai karar

> **Sistem bugün "güvenli" değildir; fakat "kontrolsüz" de değildir.** Açık bilinen, belgelenmiş ve sınırları çizilmiş durumdadır: `anon` tam erişim (P0-1), canlı istemcinin parola göndermesi (P0-2), commit edilmemiş yamalar (P0-3), yerel pakette düz metin kimlik (P0-4) ve XOR'lu sağlık verisi (P0-5).
>
> **En önemli tek cümle:** *"Kodda düzeltilmiş" ile "canlıda düzeltilmiş" aynı şey değildir; bugün ikincisi doğru değildir.*
>
> **Görev durumu: KISMEN TAMAMLANDI.** Kod ve Git incelemesi tamamlandı; canlı veritabanı, Pages kaynağı ve Cloudflare durumu **ölçülmedi** (görev sınırı + erişim yok). Bu yüzden "kesin kapanmıştır" denemez.

### 15.2 Gece görevi için önerilen sıradaki görev

**Görev adı:** `R19 — F1 PII Temizliği ve F2 Yayın Kapısı (uygulama)`

**Kapsam (yalnız bunlar):**

1. **F1:** §12.1 tablosundaki 6 dosya satırı + `yayin/` imhası. `varsayilan-veri.js`'te **yalnız kimlik metni** değişir; `id:'u1'`, `sifre:''`, `ilkKurulum:true` **korunur**.
2. **F2:** `tools/yayin-hazirla.js` beyaz liste + `--hedef` + kaynak yoksa hata; yeni `tools/paket-denetle.js`; `_headers` (CSP **report-only** başlangıç).
3. **Testler:** T-4, T-5, T-10 yazılır ve `npm test` zincirine eklenir.
4. **Commit:** `ISG_OTOMATIK_PUSH=0 git commit …` ile **otomatik push kapatılarak**; ardından `npm test` + `npm run yayin:dogrula` (ağ varsa) **elle**.

**Kesinlikle yapılmayacaklar (R19'da):**

- `isg_veri_anon` politikasına **dokunmak** (F4, O-7 olmadan yasak).
- Auth kodu yazmak (F3, O-4/O-5 olmadan yasak).
- `main`'e merge veya `main`'e push (Pages yayını tetikler).
- Migration uygulamak, SQL çalıştırmak.
- Cloudflare/GitHub ayarı değiştirmek.

**Kabul kriterleri (R19):**

| # | Kriter |
|---|---|
| A-1 | `git grep` ile `README.md`/`depo.js`/`varsayilan-veri.js` içinde e-posta ve `C:\Users\` **0** eşleşme |
| A-2 | `npm test` **yeşil** (yeni testler dâhil) |
| A-3 | `tools/paket-denetle.js`, kasten konmuş sahte e-posta/parola ile **`exit 1`** verir (negatif test) |
| A-4 | `npm run yayin -- --hedef yayin-test` çalışır, `yayin/`'e **dokunmaz** |
| A-5 | `_headers` dosyası vardır ve `default-src 'self'` içerir |
| A-6 | `git status`'ta `main` dalı **değişmemiş**; `origin/main` SHA'sı **aynı** |

### 15.3 Bu raporun sınırları

- Hiçbir canlı ölçüm yok (§13.4).
- R16/R17'nin sayısal iddiaları **yeniden üretilmedi**; yalnız çelişkiler işaretlendi.
- `README.md` 2.255+ satırdır; PII taraması **desen tabanlı** yapıldı, satır satır okunmadı → başka PII olabilir [E].
- `tools/kontrol.js` (3.795 satır) tam okunmadı; yalnız kanca/paket bölümü incelendi [E].

### 15.4 Kullanıcıya sorulacak tek soru

> **R19'a F1 (PII) + F2 (yayın kapısı) ile mi başlayalım, yoksa önce S-1…S-7 SQL ölçümünü mü çalıştırıp P0-1'i kesinleştirelim?**

Öneri: **SQL önce.** Çünkü S-1/S-3 sonucu "anon gerçekten açık mı" sorusunu kesinleştirir; P0-1 kapanırsa R19'un kapsamı daralır, kapanmazsa F3'ün önceliği tartışmasız olur.

---

*R18 — 23.11.2026 · Bu rapor salt okunur inceleme ürünüdür; hiçbir sistem durumu değiştirilmemiştir.*

