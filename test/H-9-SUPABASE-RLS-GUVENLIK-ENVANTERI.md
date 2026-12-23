# H.9 — Supabase / RLS güvenlik envanteri (SALT OKUMA)

**Durum:** RAPOR — hiçbir dosya değiştirilmedi, hiçbir veritabanına bağlanılmadı,
hiçbir SQL çalıştırılmadı.
**Kapsam:** `supabase/migrations/*.sql`, RLS politika seti, tablo/sütun/fonksiyon
ACL'i, RPC yüzeyi, kiracı (oda/kurum) izolasyonu ve istemci tarafı yetki kodunun
sunucu modeliyle uyumu.
**Kanıt anlık görüntüsü:** 20.11.2026, çalışma ağacı `5ec6fd0` üzerinde
(bkz. §14 — ağaç temiz DEĞİL, ayrıntı ve gerekçe orada).

## Kanıt sınıfları

| Kod | Anlam |
| --- | --- |
| **[D]** | Dosya kanıtı — depodaki metinden doğrudan okundu (satır numarası verilir). |
| **[Ö]** | Ölçüm kanıtı — `test/pg-sonuc-20261118-1235.csv` (gerçek PostgreSQL 17.11 çıktısı) satırına dayanır. |
| **[Ç]** | Çıkarım — [D]/[Ö] üzerinden mantıksal sonuç; doğrudan ölçülmedi. |
| **[H]** | Hipotez — doğrulanması için canlı sorgu gerekir. |
| **[E]** | Kanıt yok — ne dosyada ne ölçümde karşılığı var; §12'de kapatma yolu tanımlı. |

> **Ölçümün sınırı (CSV'nin kendi uyarısı, [Ö] satır 110-114):** "NULL veya boş
> sonuç yetki yok anlamına gelmez", "bu çıktı tek başına yetki kapatıldı kanıtı
> değildir". Ölçüm yalnız **dört `isg_rol_*` fonksiyonunu**, `pg_default_acl`
> kayıtlarını ve rol/üyelik grafiğini kapsıyor. **Tablo ACL'i, `pg_policies` ve
> `isg_uyelik` içeriği ölçülmedi.** Bu raporda tablo/politika maddeleri bu yüzden
> ağırlıklı olarak [D]/[Ç]'dir.

---

## 1. Amaç, kapsam ve sınırlar

Bu envanter, "sunucu gerçekten kimi neye sokuyor?" sorusunu **yetki modeli**
düzeyinde yanıtlar: hangi tablo, hangi rol, hangi komut, hangi satır.

Kapsam içi:

1. Migration zincirinin ve uygulama sırasının envanteri (§3).
2. Tablo/şema envanteri ve her tablonun RLS durumu (§4, §5).
3. Tablo, sütun ve fonksiyon ACL matrisi (§6).
4. Fonksiyon/RPC yüzeyi ve `SECURITY DEFINER` sınırları (§7).
5. Kiracı izolasyonu: `oda` ve `kurum_id` eksenleri (§8).
6. Dosyada tanımlı model ile ölçülen durumun karşılaştırılması (§9).
7. İstemci tarafı yetki kodunun sunucu modeliyle uyumu ve anahtar sızıntısı (§10).
8. Risk kaydı P0–P3 (§11), kanıt boşlukları ve salt okuma doğrulama planı (§12),
   karar maddeleri (§13).

Kapsam dışı (bilinçli):

- Veri içeriği denetimi (kişisel veri envanteri, KVKK eşlemesi).
- Supabase proje ayarları (Auth sağlayıcıları, e-posta doğrulama, JWT süresi,
  yedekleme, log/audit ayarları) — panelde ölçülmedi, [E].
- `service_role` anahtarının operasyonel saklanma biçimi — depoda anahtar yok [D],
  panelde nasıl tutulduğu [E].
- Performans (RLS plan maliyeti) — yalnız indeks varlığı not edilir.

**Yöntem sınırı:** Bu görevde hiçbir veritabanı bağlantısı kurulmadı; tüm
"ölçüm" iddiaları 18.11.2026 tarihli tek CSV dosyasına dayanır. Yeni bir ölçüm
gerekirse §12'deki salt okuma sorguları operatör tarafından çalıştırılmalıdır.

---

## 2. Kanıt tabanı

### 2.1 Birincil kaynaklar (migration dosyaları)

| Dosya | Satır | Rolü |
| --- | --- | --- |
| `supabase/migrations/20261108_r4_auth_rls.sql` | 80 | R4 v1 taslağı: `isg_uyelik` + `isg_uye()` + `isg_veri_uye` `for all` politikası. Başlığında **"UYGULANMADI"** yazar [D:3-5]. |
| `supabase/migrations/20261109_r4_v2_rol_parite.sql` | 181 | Rol sözlüğü: `isg_rol_normalize/kanonik/yazar/taniyor` + EXECUTE yetkileri. Tabloya bağımlı değil. |
| `supabase/migrations/20261110_b3_anon_kapatma.sql` | 128 | **ARŞİV** — Model-1 (`isg_oda_sahip`, `isg_oda_uyelik`) + anon politikasının düşürülmesi. Uygulanmaz [D: MIGRASYON-DURUM.md:16]. |
| `supabase/migrations/20261111_b3_p2_sema_onarim.sql` | 334 | P2: `isg_oda`, `isg_uyelik` sütun/kısıt onarımı, indeksler, tablo izinleri, RLS. |
| `supabase/migrations/20261112_b3_p3_rls_tek_model.sql` | 246 | P3-b: `isg_uye`/`isg_uye_yazar` (definer), eski politikaların düşürülmesi, tek RLS modeli, DELETE varsayılan red. |
| `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql` | 114 | P3-a düzeltmesi: dört `isg_rol_*` fonksiyonunda `anon` **doğrudan** EXECUTE yetkisinin kaldırılması. Başlığında **"UYGULANMADI (HAZIRLIK)"** yazar [D:3-4]. |

### 2.2 İkincil kaynaklar

| Kaynak | Kullanımı |
| --- | --- |
| `supabase/MIGRASYON-DURUM.md` | Dosya durumu, uygulama sırası (§2), G2 bulgusu (§2.1), eski rol envanteri (§6), doğrulanmamış maddeler (§7). |
| `test/pg-sonuc-20261118-1235.csv` | [Ö] ölçüm: ortam, roller, 4 fonksiyonun ACL'i, etkin EXECUTE, `pg_default_acl`, üyelik grafiği. |
| `assets/js/yetki.js` (1983 satır) | İstemci rol modeli `ROLLER`, `rolCoz()`, `izin()` — sunucu modelinin türetildiği kaynak. |
| `assets/js/bulut.js` (1912 satır) | Yazma kapısı `yazmaDurumu()`, 401/403 ele alışı, "bulut boş" erken kontrolü. |
| `assets/js/bulut-kimlik.js` (58 satır) | **Canlı proje URL'i + anon anahtar** (bkz. §10.3). |
| `yayin/assets/js/bulut-kimlik.js` (43 satır) | Yayınlanan (dağıtılan) kopya — aynı URL + anon JWT. |
| `test/sema_rls_test.js` (317 satır) | Statik denetim: bu raporda **doğrulama aracı** olarak çalıştırıldı (§14.3). |
| `test/rolparite_test.js` (445 satır) | İstemci/sunucu rol paritesi ve yazma kapısı davranışı. |

### 2.3 Ölçüm dosyasının kapsadığı / kapsamadığı

| Bölüm | Kapsam | Bu rapordaki karşılığı |
| --- | --- | --- |
| `01_ORTAM` | `postgres` / `17.11` / `postgres` [Ö:2-8] | Ortam doğrulaması; **proje Reference ID kanıtlamaz** [Ö:113]. |
| `02_ROLLER` | anon/authenticated/service_role var [Ö:9-14] | §6.3 |
| `03_FONKSIYON` | 4 `isg_rol_*`: oid, sahip, `prosecdef=false`, `proacl_ham` [Ö:15-54] | §6.2, §9 |
| `05_ACL_HAM` / `06_ACL_VARSAYILAN` | grantee listeleri [Ö:63-82] | §6.2 |
| `07_ETKIN_EXECUTE` | anon=false, authenticated=true, service_role=true [Ö:83-94] | §9.1 |
| `08_PG_DEFAULT_ACL` | 2 kayıt, ikisinde de `anon=X` [Ö:95-107] | §11 P2-1 |
| `09_UYELIK_ANON` | 0 satır + uyarı [Ö:108-109] | §8.4 |
| **YOK** | `isg_veri`/`isg_uyelik`/`isg_oda` tablo ACL'i, `pg_policies`, `isg_uye`/`isg_uye_yazar` ACL'i, `auth.users` erişimi | **[E]** — §12 |

---

## 3. Migration zinciri ve uygulama sırası

### 3.1 Model evrimi

```
20261108 (v1 taslak)      : isg_uyelik + isg_uye() + isg_veri_uye "for all"
        │                   (rol CHECK: sistem/yonetici/uzman/goruntuleyici)
        │                   -> "for all" + tek politika = komut ayrımı YOK
        ▼
20261109 (P3-a sözlük)    : isg_rol_normalize / kanonik / yazar / taniyor
        │                   fail-closed kanonikleştirme; PUBLIC'ten revoke
        ▼
20261111 (P2 şema onarım) : isg_oda (kurum sicili) + isg_uyelik onarımı
        │                   + kanonik CHECK (NOT VALID) + indeksler
        │                   + tablo izinleri + isg_uyelik RLS
        ▼
20261112 (P3-b tek model) : isg_uye / isg_uye_yazar (SECURITY DEFINER)
        │                   + eski politikaların düşürülmesi
        │                   + SELECT/INSERT/UPDATE komut başına politika
        │                   + DELETE varsayılan RED
        │                   + anon'a DOKUNMAZ  <- kritik
        ▼
20261113 (P3-a düzeltme)  : dört isg_rol_* fonksiyonunda anon EXECUTE kapatma
                            (tablo/RLS'e dokunmaz)
```

Zincirin okunuşu: yetki **önce daraltılmadı, önce modellendi**. Anon kesimi
(`isg_veri_anon` politikasının düşürülmesi) bilinçli olarak zincirin **dışında**
bırakılmıştır [D: 20261112:129,193-194].

### 3.2 Tek doğru uygulama sırası [D: MIGRASYON-DURUM.md:22-40]

1. `20261109` — bağımsız fonksiyonlar.
2. `20261111` — tablo/sütun/kısıt/izin.
3. `20261112` — `isg_uye()` gövdesi `isg_uyelik.aktif` ve `kurum_id`'ye atıf yapar;
   `language sql` gövdeleri **oluşturma anında** doğrulandığı için bu sıra bozulamaz.
4. `20261113` — `20261109`'un fonksiyonlarını hedefler; yoksa `has_function_privilege`
   hata verir (fail-loud).

`20261110` **uygulanmaz** (Model-1 ile Model-2 çakışır).

### 3.3 Uygulanmışlık durumu — çelişki (P1-1)

| Kanıt | İfade |
| --- | --- |
| [D] `20261108:3` | "DURUM: UYGULANMADI … canlı projede ÇALIŞTIRILMAMIŞTIR" |
| [D] `20261113:3` | "DURUM: UYGULANMADI (HAZIRLIK) … ÇALIŞTIRILMAMIŞTIR" |
| [D] `20261109:44-47` | "UYGULAMA SIRASI: 20261109 → 20261111 → 20261112; 20261110 UYGULANMAZ" |
| [D] `test/sema_rls_test.js` I1 | `20261113` betiğinin **"UYGULANMADI (HAZIRLIK)"** durumunu taşımasını **şart koşar** (test PASS) |
| [Ö] 07_ETKIN_EXECUTE | Dört fonksiyonda `anon = false` — **yani anon kapanışı canlıda ETKİN** |

Sonuç [Ç]: Ölçüm, `20261113`'ün (ya da eşdeğer bir revoke'un) **uygulandığını**
gösteriyor; dosya başlığı ve statik test ise "uygulanmadı" diyor. Bu bir
**dokümantasyon/kod/veritabanı uyuşmazlığıdır**; güvenlik açığı değil ama denetim
izini bozar: sonraki operatör "uygulanmadı" sanıp tekrar uygular (zararsız,
idempotent) ya da kanıtsız bir sonraki adıma geçer.

**Kapanış:** §12/S-1 sorgusu + `supabase_migrations.schema_migrations` kaydı.
Bu kapanana kadar hangi betiğin canlıda olduğu **[E]**'dir. Ölçümün kendisi de
"migration uygulama kanıtı ayrıdır" diyor [Ö:114].

### 3.4 Çakışan tanımlar (aynı politika adı, iki model)

| Politika adı | Tanımlandığı yer | Durum |
| --- | --- | --- |
| `isg_uyelik_kendi` | `20261108:34-37` (using `auth.uid()`) ve `20261111:240-243` (using `(select auth.uid())`) | `20261111` `drop … if exists` + yeniden yaratır → **tek tanım** kalır [D] |
| `isg_veri_uye` | `20261108:60-64` (`for all`, using+with check) | `20261112:130` düşürür [D] |
| `isg_veri_uyelik_sec/yaz/guncelle` | `20261110:76-97` (arşiv) | `20261112:137-139` düşürür (bilinmeyen geçmişe karşı) [D] |
| `isg_veri_uye_oku/ekle/guncelle` | `20261112:148-170` | **yürürlükteki tek set** [D] |
| `isg_veri_anon` | Depoda **DDL'i yok**; yalnız anılır (`20261112:129`, `20261110:40`) | **Durum [E]** — düşürüldüğüne dair uygulanabilir hiçbir betik yok |

`isg_veri_anon`: `20261110` (arşiv) düşürüyor, `20261112` **bilinçli olarak
dokunmuyor**. Yani bu politika canlıda **hâlâ var olabilir** ve depoda onu
düşüren **uygulanabilir** hiçbir betik yok. Bu, raporun en ağır maddesinin
(§11 P0-1) dayanağıdır. Ölçüm de aynı yönde: `20261112:193-194` "Mevcut anon
politikası ve izinleri olduğu gibi kalır" der.

---

## 4. Tablo ve şema envanteri

| Tablo | Kaynak | Sütunlar | RLS | İstemci erişimi (tasarım) |
| --- | --- | --- | --- | --- |
| `public.isg_veri` | Depoda `create table` **yok**; şema `20261112:145` yorumunda sabit: `oda, veri (jsonb), guncelleme` | 3 | Açık [D: `20261112:142`] | `authenticated`: SELECT/INSERT/UPDATE, DELETE yok; **`anon`: politikaya/izne bağlı → P0-1** |
| `public.isg_uyelik` | `20261108:17-25`; onarım `20261111:92-107` | `oda`, `kullanici_id uuid → auth.users`, `eposta`, `rol`, `kurum_id`, `aktif`, `olusturma`, `guncelleme`, `olusturan`; PK `(oda, kullanici_id)` | Açık [D: `20261111:234`] | `authenticated`: yalnız SELECT (kendi satırı). Yazma politikası **yok** |
| `public.isg_oda` | `20261111:76-81` | `oda` (PK), `kurum_id`, `olusturma`, `kurum_degisim` | Açık + **politika yok** = istemciye kapalı [D: `20261111:235`] | Hiçbiri; yalnız definer fonksiyon + `service_role` |
| `public.isg_oda_sahip` | Yalnız `20261110:44-56` (arşiv) | Model-1 | Varsa açık | Varsa `20261112:204` ACL'i kapatır |
| `public.isg_oda_uyelik` | Yalnız `20261110:58-75` (arşiv) | Model-1 | Varsa açık | Varsa `20261112:208` ACL'i kapatır |

Notlar:

- `isg_veri` **tek satırlık JSONB blok** modelidir: bir satır = bir oda. Bu yüzden
  "satır düzeyi güvenlik" pratikte **oda düzeyi** izolasyondur; satır içi
  (işyeri/personel) ayrımı **uygulama katmanındadır** (`yetki.js`), sunucuda
  değildir [Ç]. §10.2'deki en önemli model sınırı budur.
- `isg_uyelik.olusturan uuid` sütununun **FK'si yok** [D: `20261111:126`] — yalnız
  denetim alanı; kimlik bütünlüğü sunucuda garanti edilmez [Ç, P3].
- `20261111` indeksleri: `isg_uyelik_kullanici_idx (kullanici_id)` ve
  `isg_uyelik_oda_aktif_idx (oda, aktif)` [D:212-215] — PK sırası `auth.uid()`
  aramasına ters; RLS kararlarının tam taramaya düşmesini engeller.

---

## 5. RLS durumu — tablo bazında

### 5.1 `public.isg_veri`

| # | Politika | Komut | Rol | İfade | Kanıt |
| --- | --- | --- | --- | --- | --- |
| V-1 | `isg_veri_anon` | tümü (varsayım: `using(true) with check(true)`) | `anon` | **bilinmiyor** | [E]; varlığı `20261112:129` ve `193-194`'te "dokunulmayan / olduğu gibi kalır" olarak anılır |
| V-2 | `isg_veri_uye_oku` | SELECT | `authenticated` | `public.isg_uye(oda)` | [D:148-151] |
| V-3 | `isg_veri_uye_ekle` | INSERT | `authenticated` | `with check (public.isg_uye_yazar(oda))` | [D:156-159] |
| V-4 | `isg_veri_uye_guncelle` | UPDATE | `authenticated` | `using (isg_uye_yazar(oda)) with check (isg_uye_yazar(oda))` | [D:166-170] |
| — | (DELETE) | DELETE | — | **politika yok** | [D:172-185] |

Değerlendirme:

- Komut ayrımı doğru kurulmuş: `for all` kalmamış. `20261112:130-139` on adı
  düşürür; statik test F12 "10 ad" ile bunu doğruluyor (PASS, §14.3).
- UPDATE'te `with check` **zorunlu** ve mevcut [D:170]. Onsuz üye, kendi odasındaki
  satırı başka bir odanın kimliğine taşıyabilirdi (oda takası). Statik test F14
  bunu denetliyor (PASS).
- DELETE iki katmanlı red: politika yok **ve** `revoke delete, truncate` [D:190].
- **Kritik:** V-1'in gerçek içeriği bilinmiyor. `anon` için permissive bir
  `using(true)` politikası varsa, `authenticated` kısıtlarının **hiçbiri** anon
  yolunu bağlamaz (politikalar role-scoped; `anon` ≠ `authenticated`). Yani P0-1
  "authenticated modeli delik" değil, "**ikinci bir kapı**" riskidir.
- `20261112:193-194` bu kapının **bilerek** açık bırakıldığını yazıyor: anon kesimi
  ayrı aşama (B3-2 kararı). Ayrı aşama **henüz depoda yok** → risk devredilmiş,
  kapatılmamıştır.

### 5.2 `public.isg_uyelik`

| # | Politika | Komut | Rol | İfade |
| --- | --- | --- | --- | --- |
| U-1 | `isg_uyelik_kendi` | SELECT | `authenticated` | `kullanici_id = (select auth.uid())` [D:240-243] |
| — | (INSERT/UPDATE/DELETE) | — | — | **politika yok** [D:237-239] |

- Yazma politikasının **bilinçli yokluğu** doğru karar: kullanıcı kendi rolünü,
  `aktif` bayrağını veya `kurum_id`'sini yükseltemez [D:237-239]. Tablo izni de
  ikinci katman: yalnız `select` (`20261111:222-226`: `revoke all from anon`,
  `revoke insert, update, delete, truncate, references, trigger from authenticated`,
  `grant select to authenticated`).
- `aktif` filtresi bu politikada yok; pasif üye kendi satırını yine okur. Zararsız
  (yalnız kendi meta verisi) ve bilinçli: odaya erişim kararı `isg_uye()` içinde
  `aktif is true` ile verilir [D: `20261112:78`]. İki farklı "üyelik" tanımı
  kasıtlıdır: *kendi satırını görmek* ≠ *odaya üye olmak*.

### 5.3 `public.isg_oda`

- RLS açık, **politika yok** → `authenticated`/`anon` için satır dönmez
  [D: `20261111:235`].
- ACL ikinci katman: `revoke all … from anon, authenticated`, `grant all …
  to service_role` [D: `20261111:230-231`].
- Kurum bilgisi yalnız `SECURITY DEFINER` fonksiyonların içinden okunur
  [D: `20261111:228-229`]. **Doğru tasarım**: kurum sicilini istemciye açmak,
  kiracı sınırını istemciye bırakmak olurdu.

### 5.4 Model-1 kalıntıları

`20261112:196-210`, `isg_oda_sahip` / `isg_oda_uyelik` **varsa** `anon` ve
`authenticated` üzerindeki tüm izinleri kapatır; tabloyu silmez, içeriğe dokunmaz
[D:199-200]. Tablo yoksa `to_regclass` ile no-op. Doğru "bilinmeyen geçmiş"
savunması; ancak **RLS politikaları kalır** (yalnız ACL kapanır) → tablo
`service_role` ile hâlâ okunabilir. Risk düşük [Ç, P3]: istemci yolu kapalı.

---

## 6. ACL matrisi

### 6.1 Tablo düzeyi (dosya kanıtı)

| Tablo | `anon` | `authenticated` | `service_role` | Kanıt |
| --- | --- | --- | --- | --- |
| `isg_veri` | **[E]** — `20261112:193-194` "olduğu gibi kalır" | SELECT, INSERT, UPDATE; DELETE/TRUNCATE **yok** | ALL | [D: `20261112:189-191`] |
| `isg_uyelik` | yok (`revoke all`) | yalnız SELECT | ALL | [D: `20261111:222-226`] |
| `isg_oda` | yok | yok | ALL | [D: `20261111:230-231`] |
| `isg_oda_sahip` / `isg_oda_uyelik` (varsa) | yok | yok | ALL | [D: `20261112:203-209`] |
| `auth.users` | — | — | — | Supabase'in kendi şeması; depoda grant yok [D], ölçüm [E] |

Sütun düzeyi grant **hiçbir yerde kullanılmıyor** [D]; bu bilinçlidir: sütun ACL'i
`select *` davranışını değiştirmez, yanlış güven verir. `isg_uyelik` için
`authenticated` tüm sütunları okur — ama yalnız **kendi satırını** (U-1), bu yüzden
`rol`/`kurum_id` görünürlüğü kabul edilebilir [Ç].

### 6.2 Fonksiyon düzeyi — ölçülen ([Ö])

| Fonksiyon | Sahip | `prosecdef` | `overload` | `proacl` (ham) | anon | authenticated | service_role |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `isg_rol_kanonik(text)` | postgres | false | 1 | `postgres=X, authenticated=X, service_role=X` | **false** [Ö:83] | true [Ö:84] | true [Ö:85] |
| `isg_rol_normalize(text)` | postgres | false | 1 | aynı [Ö:29] | **false** [Ö:86] | true | true |
| `isg_rol_taniyor(text)` | postgres | false | 1 | aynı [Ö:39] | **false** [Ö:89] | true | true |
| `isg_rol_yazar(text)` | postgres | false | 1 | aynı [Ö:49] | **false** [Ö:92] | true | true |
| `isg_uye(text)` | (yok) | true [D:69] | — | **[E]** | **[E]** | [D:120] | [D:120] |
| `isg_uye_yazar(text)` | (yok) | true [D:99] | — | **[E]** | **[E]** | [D:121] | [D:121] |

Ölçüm yorumu:

- `proacl` içinde **`=X` (PUBLIC) girdisi yok** → dünya çapında EXECUTE kapalı.
  `20261109:174-177` bunu `from public` ile sağladı.
- `06_ACL_VARSAYILAN` bölümü "PUBLIC EXECUTE" gösteriyor [Ö:75-82]; bu
  **`acldefault` çıktısıdır, etkin yetki değildir** [Ç]. Fonksiyonlar için
  PostgreSQL varsayılanı `{=X,postgres=X}`'tir; `proacl`'de `=X` yoksa PUBLIC
  yetkisi **yoktur**. Bu bölüm yanlış okunursa "PUBLIC hâlâ açık" sanılır —
  raporlarda bu ayrımın açıkça yazılması gerekir.
- `anon` için `false` olması **iki** adımın sonucudur: PUBLIC'ten revoke
  (`20261109`) **ve** anon'un kendi girdisinin revoke'u (`20261113`). Yalnız
  birincisi olsaydı `anon` yine `true` görünürdü (pg_default_acl `anon=X` yazdığı
  için) — `20261113:6-20` bunu tam olarak bu şekilde açıklıyor.

### 6.3 Rol ve üyelik grafiği ([Ö])

| Ölçüm | Sonuç |
| --- | --- |
| `anon`, `authenticated`, `service_role` rolleri var mı | var [Ö:9-14] |
| `anon`'un yetkili bir role doğrudan/dolaylı üyeliği | **0 satır** [Ö:108] |
| Uyarı | "Boş sonuç yetki yok demek değildir; her rol için ayrı doğrulanmalı" [Ö:109] |

`anon` üyelik zinciri temiz olduğu için `revoke … from anon` **etkilidir**
(sessiz başarısızlık yok) [Ç; dosya da bunu Ö-2 olarak kaydediyor, `20261113:17-18`].

### 6.4 Ölçülmeyen ACL alanları [E]

`isg_veri`, `isg_uyelik`, `isg_oda` tablo ACL'leri; `isg_uye`/`isg_uye_yazar`
fonksiyon ACL'leri; `auth.users` erişimi; varsa Model-1 tabloları. §12/S-2…S-5
bunları kapatır.

---

## 7. Fonksiyon / RPC yüzeyi

| # | Fonksiyon | Nitelik | Gövde özeti | Çağıran | Risk değerlendirmesi |
| --- | --- | --- | --- | --- | --- |
| F-1 | `isg_rol_normalize(text)` [D:`20261109:62-96`] | `immutable`, `search_path=''`, invoker | Türkçe/büyük-küçük harf normalizasyonu, eşanlamlı sözlüğü (`sistem`→`sistemYoneticisi` vb.) | authenticated, service_role | Saf fonksiyon; veri okumaz. Düşük. |
| F-2 | `isg_rol_kanonik(text)` [D:98-137] | aynı | Bilinmeyen/eski değeri **`goruntuleyici`**'ye düşürür (fail-closed) | aynı | Fail-closed yönü doğru; yanlış yöne düşürme riski yok [Ç]. |
| F-3 | `isg_rol_yazar(text)` [D:139-153] | aynı | `yonetici/systemYoneticisi/yetkili` → true | aynı | Sunucu yazma sözlüğü. Tek doğru kaynak. |
| F-4 | `isg_rol_taniyor(text)` [D:155-172] | aynı | Girdi kanonik sözlükte mi | aynı | — |
| F-5 | `isg_uye(text)` [D:`20261112:65-84`] | **`security definer`**, `stable`, `search_path=''` | `exists` — `isg_uyelik` ⋈ `isg_oda`, `kullanici_id = auth.uid()`, `aktif is true`, kurum eşleşmesi | authenticated, service_role | Yalnız **boolean** döner → veri sızdırmaz [D:62-63]. RLS'i atlar ama kimlik parametre değil, `auth.uid()`'dir. **Doğru.** |
| F-6 | `isg_uye_yazar(text)` [D:95-111] | aynı | `isg_rol_yazar(isg_rol_kanonik(rol))` **ve** `isg_uye(oda)` | aynı | Tek karar noktası; okuma yazmadan geniş [D:114]. **Doğru.** |

Definer fonksiyonların üç koridoru da kapatılmış [D]: `search_path=''` + şema
nitelikli adlar, parametre olarak kimlik almama, `public`/`anon`'dan EXECUTE
revoke. Bu, "definer fonksiyon = arka kapı" tuzağının doğru şekilde
kapatıldığı ender örneklerden biridir [Ç].

**İstemci RPC kullanmıyor:** `20261113:21-24` 195 dosyalık taramada
`supabase-js` / `createClient` / `.rpc(` / `/rest/v1/rpc` **hiç bulunmadığını**
kaydediyor. Yani bu altı fonksiyon yalnız **politika gövdesinden** çağrılır →
`anon` kapatılmasının istemci kırılma riski yok [D]. Bu iddia bu raporda
**yeniden doğrulanmadı** (grep tekrarı yapılmadı) → [Ç], §12/S-6 ile kapatılabilir.

---

## 8. Kiracı (tenant) izolasyonu

### 8.1 İzolasyonun tek anahtarı: `oda`

| Katman | Anahtar | Kanıt |
| --- | --- | --- |
| RLS koşulu | `isg_uye(oda)` → `isg_uyelik.oda = hedef_oda` | [D: `20261112:65-84`] |
| Veri satırı | `isg_veri` her `oda` için **tek satır**, gövde tek JSONB bloğu | [D: `20261111` sütun onarımı] |
| Kurum (OSGB) | `isg_oda.kurum_id` + `isg_uyelik.kurum_id` eşleşmesi | [D: `20261112:79-82`] |

İzolasyon **satır düzeyinde `oda` düzeyindedir**. Bir odanın içindeki işyerleri,
kişiler, risk kayıtları ayrı satırlar değil aynı JSONB'nin alanlarıdır → veritabanı
"bu odadaki şu işyerini gösterme" diyemez [Ç]. Bu, mimari bir sınırdır; aşağıdaki
P2-2 bunun sonucudur.

### 8.2 Kurum sınırı ve `NULL` semantiği

`isg_uye` içindeki koşul:

```sql
and ( o.kurum_id is null
      or (m.kurum_id is not null and m.kurum_id = o.kurum_id) )
```

- `isg_oda.kurum_id` **NULL** ise kurum denetimi **tamamen devre dışı** kalır;
  üyelik satırı tek başına yeter [D:79-82].
- `LEFT JOIN` kullanıldığı için **`isg_oda`'da karşılığı olmayan** bir `oda`
  değeri de `o.kurum_id is null` dalına düşer → yazım hatası içeren bir üyelik
  satırı, o oda koduyla veri oluştuğu anda **geçerli** olur [Ç].

Bu bilinçli bir tercih (tek kiracılı kurulumlarda `kurum_id` boş bırakılır,
`20261111:139`), ama sonucu şudur: **kurum izolasyonu "opt-in"dir**, varsayılan
olarak açık değildir. OSGB çok kiracılı modda kullanılacaksa `kurum_id`'nin
`NOT NULL` olması gerekir — bu bir ürün/şema kararıdır (§13/K-3).

### 8.3 `isg_uyelik`'e yazma yok → kendini üye yapma kapalı

`authenticated` yalnız SELECT alır [D:222-226]; INSERT/UPDATE/DELETE yok. Yani bir
kullanıcı **kendi üyelik satırını ekleyemez**, rolünü `yonetici`ye çeviremez.
Üyelik açma yalnız `service_role` (panel/SQL) ile yapılır → yetki yükseltmenin
tek yolu operatör hatasıdır [Ç]. Bu, RLS'in en kritik ayağıdır ve doğrudur.

Buna karşılık: `isg_uyelik` üzerinde **RLS politikası** var mı, yoksa yalnız ACL
mi? [E] — tablo ACL'i SELECT'i kısıtlıyor ama satır kısıtı RLS'e bağlı. U-1
politikası olduğu dosyada yazılı [D], canlıda varlığı **ölçülmedi** → §12/S-3.
Politika yoksa `authenticated` **tüm üyelik satırlarını** okuyabilir (kim kimdir,
hangi odada, hangi rolde) — veri sızdırmaz ama kiracı envanterini açık eder (P2-3).

### 8.4 Kiracı anahtarı olarak `oda` kodu

- Yayındaki istemcide `oda` kodu **düz metin** olarak gömülü:
  `yayin/assets/js/bulut-kimlik.js:35` [D].
- Kod, kiracıyı **tek başına** belirleyen değerdir ve "ortak sır" olarak
  belgelenmiş (`bulut.js:2`, `bulut-kimlik.js:19-20`) [D].
- Değer, insan tarafından okunabilir bir ifade (marka/kişi adı bileşimi) →
  tahmin edilebilirlik yüksektir [Ç].

Kiracı ayrımı bir **sır** değil, bir **anahtar** olmalıdır (yüksek entropili,
değiştirilebilir, denetlenebilir). Mevcut tasarımda: kodu bilen + `anon` anahtarı
olan herkes o odanın tamamını okur (P0-1 açıkken) veya geçerli bir üyelik elde
ederse okur. Bu, §11/P1-2 ve P0-1'in ortak zeminidir.

---

## 9. Dosya (iddia) ↔ ölçüm (gerçek) karşılaştırması

| # | Konu | Dosya ne diyor | Ölçüm ne diyor | Durum |
| --- | --- | --- | --- | --- |
| K-1 | `isg_rol_*` fonksiyonları var mı | `20261109` oluşturur | 4/4 **BULUNDU**, `overload=1`, `prokind=f` | uyumlu [Ö:55-62] |
| K-2 | `anon` EXECUTE | `20261109`'un `from public`'i yetmez → `20261113` gerekli | `anon=false` (4/4) | uyumlu; ama **hangi dosya** sağladı belirsiz (K-4) |
| K-3 | PUBLIC EXECUTE | `20261109:174-177` `from public` | `proacl`'de `=X` **yok** | uyumlu [Ö:19,29,39,49] |
| K-4 | `20261112` / `20261113` uygulandı mı | Her iki dosyanın başlığı: **"DURUM: UYGULANMADI (HAZIRLIK). Bu dosya canlı projede ÇALIŞTIRILMAMIŞTIR."** [`20261112:3`, `20261113:3`]; statik test bunu **zorunlu** tutuyor [`sema_rls_test.js:75-76`, `:266-267`] | `20261113`'ün tek etkisi olan `anon=false` **gerçekleşmiş**; `MIGRASYON-DURUM.md:67-72` düzeltme öncesi durumu "test projesinde doğrulandı" diye kaydediyor | **ÇELİŞKİ (P1-1)** |
| K-5 | `20261109`'un `normalize` semantiği | Arama anahtarı döndürür; kanonik rol `kanonik()`'te | İkisi de mevcut, imzalar tek | uyumlu [Ö:15-54] |
| K-6 | Varsayılan ACL | `MIGRASYON-DURUM.md:78-80`: `ALTER DEFAULT PRIVILEGES` **değiştirilmedi** | `pg_default_acl` hâlâ `anon=X` (2 kayıt: `postgres`, `supabase_admin`) | uyumlu, **risk açık** [Ö:96,102] |
| K-7 | Gerçek PostgreSQL doğrulaması | `MIGRASYON-DURUM.md:169`: "**yapılmadı**" | 18.11.2026 tarihli CSV ölçümü **var** | doküman **eskimiş** (P2-4) |
| K-8 | İstemci RPC kullanmıyor | `20261113:21-24`, `MIGRASYON-DURUM.md:73-74` | bu raporda yeniden taranmadı | [E] → §12/S-6 |

K-4'ün iki olası okuması ve ikisinin de sonucu:

1. **Ölçüm projesi = test projesi.** `20261113` orada çalıştırıldı, depodaki başlık
   bilinçli olarak `UYGULANMADI` bırakıldı (statik test bunu istiyor). Sonuç:
   **canlı/prod durumu hâlâ bilinmiyor** → prod'da `anon=true` olabilir.
2. **Ölçüm projesi = canlı.** O zaman başlıklar **yanlış**; "uygulanmadı" diyen bir
   dosya aslında uygulanmış. Sonuç: migration defteri güvenilmez; aynı betiğin
   yeniden çalıştırılması veya sıranın bozulması denetlenemez.

Her iki durumda da yapılacak şey aynıdır: **`supabase_migrations.schema_migrations`
kaydı ile `pg_policies`/`pg_proc` anlık görüntüsünü almak** (§12/S-1…S-3) ve
`MIGRASYON-DURUM.md`'yi ölçümle hizalamak. Bu rapor hangisinin doğru olduğunu
**iddia etmez** [E].

Ölçümün **kanıtladığı** tek şey dar ve nettir: ölçümün alındığı projede, o anda,
dört `isg_rol_*` fonksiyonunda `anon` EXECUTE **yoktur** ve PUBLIC girdisi
kaldırılmıştır. Ölçümün **kanıtlamadığı**: bunun hangi migration'a ait olduğu,
`isg_uye`/`isg_uye_yazar`'ın varlığı, `isg_veri` politikasının ne olduğu.

---

## 10. İstemci tarafı yetki ve anahtar maruziyeti

### 10.1 `yetki.js` — arayüz yetkisi (güvenlik sınırı değil)

`assets/js/yetki.js:27-52` beş rol tanımlar; `osgbMuduru` (`:35`) ve
`goruntuleyici` (`:52`) `saltOkunur: true` taşır. Bu bayraklar **yalnız arayüzü**
kısıtlar; tarayıcı konsolundan atlanabilir [Ç]. Sunucu tarafındaki karşılığı
`isg_rol_yazar()`tir ve **iki sözlük ayrı ayrı** tutulur (`20261109:139-153` vs
`yetki.js`). Parite statik testle korunuyor (`test/rolparite_test.js`) ama bu bir
**metin** karşılaştırmasıdır, davranış testi değildir [D].

### 10.2 `bulut.js` — istek başlıkları

`assets/js/bulut.js:602-603` her istekte `apikey` + `Authorization: Bearer <anahtar>`
gönderir; anahtar `bulut-kimlik.js`'ten gelir. Yani **tüm okuma/yazma istemci
anahtarıyla** yapılır; oturum (access token) yükseltmesi yoksa istekler `anon`
rolüyle gider [Ç]. `bulut.js:1806-1824` bu riski **kullanıcıya** uyarı metni olarak
yazıyor ("eski sürüm `for all to anon using (true)` oluşturuyordu; `20261110`
**uygulanmamıştır, yalnızca plandır**").

### 10.3 Anahtarın durumu — asıl bulgu anahtar değil, zincir

`yayin/assets/js/bulut-kimlik.js:29-35` [D]:

- `url`: gerçek proje adresi (gömülü),
- `anahtar`: **gerçek `anon` JWT** (payload'ında `"role":"anon"`), gömülü,
- `oda`: insan tarafından okunabilir, düz metin kiracı kodu (değer bu raporda
  **yazılmadı**; §12/S-7'de maskelenerek doğrulanır).

`anon` anahtarının istemcide bulunması **Supabase tasarımı gereği normaldir**
(`bulut-kimlik.js:16-20` bunu doğru anlatıyor); tek başına açık değildir. Açık olan
**kombinasyondur**: herkese açık `anon` anahtarı + repoda yayınlanmış `oda` kodu +
`isg_veri` üzerinde hâlâ ayakta olabilecek `anon` politikası (P0-1) = **o odanın
tüm İSG verisinin kimlik doğrulaması olmadan okunması**. P0-1 kapalıysa zincir
kırılır ve `anon` anahtarı zararsız kalır.

Ek notlar:

- Anahtar **repoda commit'li**; `anon` olduğu için rotasyon zorunlu değil, ancak
  "public anahtar" ilkesi **RLS'in eksiksiz olmasına** bağlıdır — bu yüzden P0-1
  kritikse kritiktir [Ç].
- `service_role` anahtarı repoda **yok** (yalnız `anon`); `bulut-kimlik.js:18-19`
  bunu açıkça yasaklıyor ve dosyada böyle bir anahtar bulunmadı [D].
- `oda` kodu istemcide olduğu için "gizli" değildir; gizlilik varsayımı üzerine
  kurulmuş bir kiracı ayrımı **savunulamaz** (P1-2).
- **Kimlik doğrulama tarafı:** `bulut-kimlik.js` yalnız anahtar taşır; Supabase Auth
  oturumu (access token) üretilmiyor → uygulama fiilen **anon modunda** çalışıyor
  olabilir. Bu, `isg_uye()`'nin `auth.uid()` üzerine kurulu tüm modelinin
  **devrede olmadığı** anlamına gelir [H] — §12/S-4 ile doğrulanmalı. Doğrulanana
  kadar bu, raporun **en yüksek belirsizlikli** maddesidir.

---

## 11. Risk kaydı (P0–P3)

Sıralama: **P0** = doğrulanmadan yayında bırakılmamalı, **P1** = yüksek / karar
gerektirir, **P2** = orta / planlı düzeltme, **P3** = düşük / hijyen.
"Durum" kolonu bu raporun **kanıt** sınıfını gösterir, düzeltmenin yapıldığını değil.

### 11.1 P0

#### P0-1 — `isg_veri` üzerinde `anon` politikası hâlâ ayakta olabilir

| | |
| --- | --- |
| **Kanıt** | [D] `20261110` (arşiv) politikayı düşürür; `20261112:193-194` anon politikasına **"olduğu gibi kalır"** diyerek dokunmaz; [D] `bulut.js:1806-1811` eski kurulum betiğinin `for all to anon using (true) with check (true)` oluşturduğunu ve `20261110`'un **uygulanmadığını** yazar; [E] repoda `isg_veri_anon`'u düşüren **hiçbir** betik yok |
| **Etki** | `anon` anahtarı herkese açık olduğundan, `oda` kodunu bilen herkes o odanın **tüm İSG verisini okur**; politika `for all` ise **yazar/siler** de. KVKK açısından özel nitelikli veri (sağlık, kaza) ihlali. |
| **Olasılık** | Yüksek — kapatma betiği hiç yazılmamış |
| **Durum** | **[E] doğrulanmadı**: `pg_policies` ölçümü yok. `20261112` uygulanmış olsa bile bu politika **kalır** — yani P2/P3 tamamlanmış olsa dahi açık kalır. |
| **Düzeltme** | Önce §12/S-2 ile ölç. Politika varsa: `drop policy if exists isg_veri_anon on public.isg_veri;` içeren yeni, numaralı bir migration + aynı transaction'da `pg_policies` doğrulaması. Ardından `authenticated` politikalarının hâlâ yerinde olduğunu doğrula. |
| **Sahip / karar** | §13/K-1 (uygulama onayı kullanıcıda) |

**Neden P0:** Diğer tüm maddeler "kötü niyetli üye" senaryosunu gerektirir; bu
madde **üye olmayan** birini kapsar ve tek bir `drop policy` ile kapanır. Etki/çaba
oranı en yüksek maddedir.

### 11.2 P1

#### P1-1 — Uygulanmışlık durumu çelişkili (migration defteri güvenilmez)

| | |
| --- | --- |
| **Kanıt** | [D] `20261112:3` ve `20261113:3` "**UYGULANMADI … ÇALIŞTIRILMAMIŞTIR**"; statik test bunu zorunlu tutuyor (`sema_rls_test.js:75-76`, `:266-267`). [Ö] ise `anon=false`, `proacl`'de `=X` yok → `20261113`'ün etkisi **gerçekleşmiş**. §9/K-4. |
| **Etki** | (a) Prod'da `anon=true` olabilir; (b) ya da başlıklar yanlış → aynı betik yeniden çalıştırılır, sıra denetlenemez; (c) denetim/ISO 27001 izlenebilirliği kırılır. |
| **Olasılık** | Belirsizlik **hâlihazırda** mevcut |
| **Durum** | [E] — `supabase_migrations.schema_migrations` okunmadı |
| **Düzeltme** | §12/S-1 + S-2 ölçümü; sonucu `MIGRASYON-DURUM.md`'ye **tarih + kanıt** ile işle; başlıkları gerçek duruma göre güncelle (statik testin `UYGULANMADI` beklentisi de birlikte güncellenmeli, aksi hâlde test kırılır). |

#### P1-2 — Kiracı ayrımı "ortak sır" olarak `oda` koduna bağlı

| | |
| --- | --- |
| **Kanıt** | [D] `yayin/assets/js/bulut-kimlik.js:35` (düz metin), `bulut-kimlik.js:19-20` ("oda kodu ortak sırdır"), `bulut.js:2`; §8.4 |
| **Etki** | Kod, yayınlanan istemcide herkese açık → gizlilik varsayımı çürük. Kod tahmin edilebilir bir ifade; rotasyon yok; kod değişince cihazlar sessizce **başka kiracıya** geçer (P3-2). |
| **Olasılık** | Yüksek (kod zaten kamuya açık) |
| **Durum** | [D] doğrulandı; etki P0-1'e bağlı |
| **Düzeltme** | Kiracıyı `oda` metninden türetmek yerine üyelik + `kurum_id` ile bağla (§8.2); `oda`'yı yüksek entropili bir kimlik olarak üret; rotasyon prosedürü yaz. |

#### P1-3 — Oda içi en az yetki yok: görüntüleyici tüm JSONB'yi okur

| | |
| --- | --- |
| **Kanıt** | [Ç] §8.1 — `isg_veri` tek satır/tek JSONB; RLS yalnız `oda` düzeyinde. `goruntuleyici`/`osgbMuduru` `saltOkunur` yalnız arayüzde (`yetki.js:35,52`). |
| **Etki** | Sağlık raporu, kaza kaydı, ücret/kişisel veri içeren alanlar **tüm oda üyelerine** açık. KVKK "görevle bağlılık" ilkesi karşılanmaz. |
| **Olasılık** | Kesin (tasarım gereği) |
| **Durum** | [Ç] — mimari; ölçümle değişmez |
| **Düzeltme** | Veriyi satırlara ayırmadan çözüm yok. Kısa vade: hassas alanları **ayrı tablo** (RLS'li) veya `service_role` arkasındaki görünümde tutmak. Uzun vade: normalizasyon. Karar §13/K-4. |

---

### 11.3 P2

#### P2-1 — Yeni fonksiyonlar otomatik olarak `anon` yetkili doğar

| | |
| --- | --- |
| **Kanıt** | [Ö] `pg_default_acl` iki kayıt: `postgres` ve `supabase_admin`, ikisinde de `anon=X` [Ö:96,102]; [D] `MIGRASYON-DURUM.md:78-80` bunu **bilinçli kapsam dışı** bırakıyor |
| **Etki** | Her yeni `create function` `anon` tarafından çağrılabilir → `20261113`'teki sızıntının **tekrarı**; `security definer` bir fonksiyon eklenirse doğrudan veri sızıntısı |
| **Düzeltme** | `alter default privileges for role postgres in schema public revoke execute on functions from anon;` (+ `supabase_admin` için aynısı, o rolün sahipliğinde çalıştırılarak). Repo'da migration olarak izlenmeli. |

#### P2-2 — `isg_uyelik` RLS politikasının canlıda varlığı doğrulanmadı

| | |
| --- | --- |
| **Kanıt** | [D] U-1 politikası `20261111`'de tanımlı; [E] `relrowsecurity`/`pg_policies` ölçümü yok (§8.3) |
| **Etki** | Politika yoksa `authenticated` tüm üyelik satırlarını okur: kullanıcı adları, oda kodları, roller → kiracı envanteri + hedef seçimi için keşif kolaylığı |
| **Düzeltme** | §12/S-3 ölçümü; yok ise `20261111`'in ilgili bölümü uygulanır |

#### P2-3 — `bulut.js` `PATCH` ile tüm bloğu ezer (yarış koşulu / sessiz veri kaybı)

| | |
| --- | --- |
| **Kanıt** | [D] `bulut.js:1273-1275` (`method: 'PATCH'`, `Prefer: return=representation`); satır `oda` başına tek |
| **Etki** | İki cihaz aynı anda yazarsa son yazan kazanır; tüm oda verisi tek istekle değiştirilebilir. Güvenlik değil **bütünlük** riski; ayrıca "her yazabilen her şeyi silebilir" (DELETE kapalı olsa da). |
| **Düzeltme** | `guncelleme` sütunu üzerinden iyimser kilitleme (`?guncelleme=eq.<eski>`), veya yazma yolunu RPC'ye taşıyıp alan bazlı birleştirme. |

#### P2-4 — Dokümantasyon ölçümle çelişiyor / eskimiş

| | |
| --- | --- |
| **Kanıt** | [D] `MIGRASYON-DURUM.md:169` "Gerçek PostgreSQL doğrulaması **yapılmadı**" — oysa 18.11.2026 tarihli ölçüm var; `:67-72` düzeltme öncesi durumu "doğrulandı" diye listeliyor |
| **Etki** | Yeni geliştirici/denetçi yanlış duruma göre karar verir (P1-1'in kök nedeni) |
| **Düzeltme** | Her ölçüm için "tarih + proje + komut" bloğu; durum tablosuna "son doğrulama" kolonu |

### 11.4 P3

| # | Bulgu | Kanıt | Not |
| --- | --- | --- | --- |
| P3-1 | `anon` JWT repoda commit'li | [D] `yayin/assets/js/bulut-kimlik.js:32` | Tasarım gereği public; rotasyon zorunlu değil. Yalnız RLS eksikse anlamlı (P0-1). |
| P3-2 | `oda` kodu değişimi = sessiz kiracı değişimi | [D] `bulut-kimlik.js:26` | Veri kaybı gibi görünür; migrasyon/prosedür yok. |
| P3-3 | `authenticated` DELETE/TRUNCATE kapalı ama UPDATE açık | [D] `20261112:189-191` | Silme, blok ezme ile dolaylı mümkün (P2-3). İş kararı §13/K-2. |
| P3-4 | Rol sözlüğü iki yerde (JS + SQL) | [D] `yetki.js:27-52` ↔ `20261109:139-153` | Parite testi metin düzeyinde; davranış testi yok. |
| P3-5 | `isg_rol_*` fonksiyonları `authenticated`'a açık | [Ö:84,87,90,93] | Zararsız (saf fonksiyon); yine de gereksiz yüzey. |

### 11.5 Özet

| Öncelik | Adet | Maddeler |
| --- | --- | --- |
| **P0** | 1 | P0-1 |
| **P1** | 3 | P1-1, P1-2, P1-3 |
| **P2** | 4 | P2-1…P2-4 |
| **P3** | 5 | P3-1…P3-5 |

**Tek cümlelik sonuç:** Sunucu tarafındaki *yeni* model (`isg_uye`/`isg_uye_yazar`,
tek politika seti, definer sertleştirmesi) **doğru tasarlanmış**; risk, bu modelin
**uygulanmış olduğunun kanıtlanmamış** olmasından ve **eski `anon` politikasının
kapatılmamış** olmasından geliyor.

---

## 12. Kanıt boşlukları ve kapatma planı (salt okunur)

Aşağıdaki adımlar **hiçbir şeyi değiştirmez**; yalnız `select` çalıştırır veya
depoyu okur. Her ölçümün çıktısı `test/pg-sonuc-<tarih>.csv` olarak kaydedilmeli ve
§9 tablosu bu ölçümle güncellenmelidir. **S-1, S-2, S-3 ve S-5 aynı oturumda,
tek seferde alınmalıdır** (aynı anahtar üzerinden farklı zamanlarda alınan
ölçümler yine birbiriyle çelişir).

### S-1 — Uygulanmış migration defteri (P1-1'in tek kesin kanıtı)

```sql
select version, name, statements is not null as sql_kayitli, inserted_at
from supabase_migrations.schema_migrations
order by version;
```

Beklenen: `20261108` … `20261113` sırasıyla. `20261112`/`20261113` **yoksa** →
depo başlıkları doğru, prod'da yeni model **devrede değil** (P0-1 daha da kritik).

### S-2 — Canlı politika envanteri (P0-1'i doğrudan yanıtlar)

```sql
select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

Karar kuralı: `tablename='isg_veri' and 'anon' = any(roles)` satırı **varsa P0-1
doğrulanmıştır** (açık). Yoksa P0-1 kapanır ve §11'de P0 bulgusu kalmaz.

### S-3 — Tablo düzeyi RLS bayrağı ve `authenticated` yetkileri

```sql
select c.relname as tablo, c.relrowsecurity as rls_acik,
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

`isg_uyelik` için `rls_acik=false` çıkarsa P2-2 doğrulanmış olur.

### S-4 — Uygulama gerçekten kimlik doğruluyor mu? (raporun en yüksek belirsizliği)

Tek sorgu + bir panel kontrolü:

```sql
-- Supabase Auth tarafında hiç kullanıcı/oturum var mı?
select (select count(*) from auth.users)                    as kullanici,
       (select count(*) from auth.refresh_tokens
         where revoked is false)                            as gecerli_oturum;
```

Sonuç `kullanici = 0` ise `auth.uid()` hiçbir zaman dolu olamaz → tüm
`isg_uye()` modeli **ölü koddur** ve uygulama fiilen `anon`'dur. Bu durumda
P0-1'in önemi artar: veriye erişen tek rol `anon`'dur. Kullanıcı varsa ama
uygulama oturum açmıyorsa aynı sonuç geçerlidir; ayırt etmek için Supabase
**Logs Explorer**'da `edge_logs` üzerinden `path like '/rest/v1/isg_veri%'`
filtresiyle gelen isteklerin `Authorization` başlığının `anon` JWT mi yoksa
kullanıcı access token'ı mı olduğuna bakılmalıdır (panel işlemi, yine salt
okunur; başlığın kendisi loglanmazsa `request.sb.auth_user_id` alanı boş/null
olması da `anon` göstergesidir).

### S-5 — Fonksiyon ACL anlık görüntüsü (K-2/K-3'ün tekrarı, tek komut)

```sql
select p.proname as fonksiyon,
       pg_get_function_identity_arguments(p.oid) as argumanlar,
       p.prosecdef as security_definer,
       coalesce(p.proacl::text, '(varsayılan)') as acl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_calistirabilir,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_calistirabilir
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like 'isg\_%'
order by 1;
```

`has_function_privilege` **etkin** yetkiyi verir; `proacl` metnindeki
`=X/...` girdisiyle karıştırılmamalıdır (§6.2'deki not).

### S-6 — İstemci RPC kullanımı (K-8) — depo tarafı, salt okunur

```powershell
git -C <repo> grep -n -E "\.rpc\(|/rest/v1/rpc|createClient|supabase-js"
```

Boş çıktı → §7'deki "istemci RPC kullanmıyor" iddiası doğrulanır; `anon` EXECUTE
kapatmasının istemciyi kırma riski yoktur.

### S-7 — İstemci kimlik dosyasının maskeli doğrulaması (sır yazdırmaz)

```powershell
$s = Get-Content -Raw -Encoding UTF8 '<repo>\yayin\assets\js\bulut-kimlik.js'
[regex]::Matches($s, 'eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+') | ForEach-Object {
  $p = $_.Value.Split('.')[1]; $p = $p.Replace('-','+').Replace('_','/')
  while ($p.Length % 4) { $p += '=' }
  $j = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p)) | ConvertFrom-Json
  "jwt_role=$($j.role)  proje_ref=$($j.ref)  iss=$($j.iss)"
}
```

Amaç: dosyadaki anahtarın `anon` olduğunu ve `service_role` **olmadığını**
doğrulamak. Anahtarın kendisi hiçbir zaman ekrana basılmaz.

### 12.1 Boşluk → madde eşlemesi

| Boşluk [E] | Kapatan adım | Etkilediği maddeler |
| --- | --- | --- |
| `isg_veri_anon` var mı | S-2 | **P0-1** |
| Migration defteri | S-1 | P1-1, P2-4 |
| Tablo ACL / RLS bayrağı | S-3 | P2-2 |
| Auth oturumu üretiliyor mu | S-4 | §10.3, P0-1 ağırlığı |
| Fonksiyon etkin yetkisi | S-5 | §6.2, P2-1 |
| İstemci RPC | S-6 | §7, K-8 |
| Anahtar türü | S-7 | P3-1 |

---

## 13. Karar noktaları (kullanıcıya ait)

Bu rapor **karar üretmez**; aşağıdaki başlıklarda teknik olarak savunulabilir
seçenekleri ve her birinin sonucunu listeler.

| # | Karar | Seçenek A | Seçenek B | Öneri |
| --- | --- | --- | --- | --- |
| K-1 | `isg_veri_anon` kapatma | Yeni migration `20261114_drop_isg_veri_anon.sql` (idempotent `if exists`) | Mevcut `20261110`'u "canlıya uygulanabilir" hâle getirip başlığını düzeltmek | A — arşiv dosyası arşiv kalmalı, uygulama izi tek yerde olmalı |
| K-2 | Yazma modeli | Tek JSONB satırı + `authenticated` UPDATE (mevcut) | Normalleştirilmiş tablolar + satır bazlı RLS | Kısa vade A + P2-3 iyimser kilitleme; orta vade B |
| K-3 | `kurum_id` zorunluluğu | `NOT NULL` (çok kiracılı OSGB varsayımı) | `NULL` serbest (tek kiracı) | Ürün kararı; çok kiracılı kullanım **kesinleşirse** A zorunlu (§8.2) |
| K-4 | Oda içi hassas veri | Ayrı tablo/alan + ayrı politika | Mevcut hâl (tüm oda verisi tek satır) | KVKK "görevle bağlılık" gereği A; en azından sağlık/kaza alanları ayrılmalı |
| K-5 | `oda` kiracı anahtarı | Yüksek entropili kimlik + rotasyon + istemci dışından yapılandırma | İnsan okunur kod (mevcut) | A — B'nin "gizli" varsayımı savunulamaz (P1-2) |
| K-6 | Kimlik doğrulama | Supabase Auth oturumu (mevcut RLS modeli buna göre yazılmış) | Paylaşılan `anon` anahtarı + kimliksiz erişim | A ya da açıkça "tek kullanıcı, RLS yok" modeli; **ikisinin karışımı** mevcut çelişkinin kaynağı (§10.3) |

K-6 karara bağlanmadan `20261112`'nin uygulanması anlamsızdır: politikalar
`auth.uid()` okur, ama uygulama oturum açmıyor olabilir → politikalar **hiçbir
satır döndürmez** ve uygulama "veri kayboldu" gibi davranır. Bu yüzden S-4
ölçümü, kod değişikliğinden **önce** yapılmalıdır.

---

## 14. Bu raporun doğrulama durumu

- Kaynak: yalnız depo dosyaları + `test/pg-sonuc-20261118-1235.csv`. **Veritabanına
  bağlanılmadı, SQL çalıştırılmadı, hiçbir dosya değiştirilmedi** (bu rapor hariç).
- Rapordaki her iddia [D]/[Ö]/[Ç]/[H]/[E] sınıflarından biriyle işaretlendi;
  sınıfsız iddia yok.
- Satır numaraları raporun yazıldığı **commit** için geçerlidir (`5ec6fd0`, dal
  `calisma/b3-guvenlik`); dosyalar değişirse yeniden doğrulanmalıdır.
- **Ağaç temiz değil** (`git status --short`, 20.11.2026): `M README.md`,
  `M assets/js/bulut.js`, `M index.html`, `M package.json`, `M supabase/MIGRASYON-DURUM.md`,
  `M test/PG-ORTAM-ONKONTROL.sql`, `M test/girisbuluttest.js`, `M test/sema_rls_test.js`,
  `M test/senkrontest.js`, `M test/sifirlamaguvenlik_test.js`, `M tools/kontrol.js`,
  `M tools/yayin-hazirla.js`; izlenmeyen: `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql`,
  `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md`, `test/pg-sonuc-20261118-1235.csv`,
  `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md` (bu rapor). Bu değişikliklerin hiçbiri
  bu rapor kapsamında yapılmadı; satır numaraları **çalışma ağacındaki** hâle göredir.
- Bu raporu üretirken yalnızca okuma amaçlı `Get-Content` / `Select-String` /
  `git status` kullanıldı; yazılan tek dosya budur. Hiçbir migration, JS, test veya
  yapılandırma dosyası değiştirilmedi.
- §12'deki yedi adım uygulandığında P0-1, P1-1 ve P2-2 **kanıta bağlanır**;
  P1-2/P1-3/P2-1 ise ölçümle değil **kararla** (K-3…K-6) kapanır.

---





