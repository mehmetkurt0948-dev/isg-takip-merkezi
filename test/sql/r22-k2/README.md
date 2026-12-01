# R22-K2 · Q-A0…Q-A7 — Düzeltilmiş salt okunur denetim sorguları

> **Bu sorguların hiçbiri çalıştırılmamıştır.** Kullanıcı tarafından incelenip **TEST** ortamı doğrulandıktan sonra Supabase Studio üzerinden **manuel** çalıştırılabilir.
> **PRODUCTION kapsam dışıdır.** Bu klasördeki dosyalar Supabase'e bağlanmaz, `.env` okumaz, migration/GRANT/REVOKE içermez.
> Hazırlık: **25.11.2026** · Görev: **R22-K2.1** · Kararlar: **K2-1, K2-2, K2-3** (K2-4/K2-5 aynen korunur)
> Güncelleme: **25.11.2026 · R22-K2.2** — onaylanan dört iyileştirme uygulandı: **N1** (Q-A3 bölüm ayrımı uyarısı), **N2** (Q-A2 koşullu/doğru yorumlar), **N3** (Q-A2 `permissive` alanı), **N6** (Q-A6 ön kontrol + `postgres` RLS uyarısı). **Bu güncellemede de hiçbir sorgu çalıştırılmadı.**
> Güncelleme: **25.11.2026 · R22-K2.4** — K2-7/K2-8/K2-9/K2-10 kararları uygulandı: **Q-A0** (nesne ön kontrolü) ve **Q-A7** (şema + kolon erişim yolu) eklendi, **Q-A4'e BÖLÜM 2** (tüm `public` fonksiyonları) eklendi, çalıştırma sırası belgelendi. **Q-A6 değiştirilmedi ve ERTELENDİ (K2-11).** Bu güncellemede de **hiçbir SQL çalıştırılmadı, hiçbir veritabanına bağlanılmadı**; dosyalar **statik hazırlık** aşamasındadır.
> Güncelleme: **25.11.2026 · R22-K2.6** — YALNIZ **yorum/açıklama** düzeltmeleri (SQL işlevsel kodu **değişmedi**): **B-01** (Q-A0 `to_regclass` nesne türü belirsizliği), **B-02** (Q-A0 VAR + Q-A7 BÖLÜM B boş = **ENGEL**), **B-03** (Q-A4 BÖLÜM 1/2 rol çözümleme farkı), **B-04** (kolon düzeyi `REFERENCES` bilinçli kapsam dışı), **B-06** (`kolon_public_yetkiler` NULL belirsizliği). B-05/B-07/B-08 ve **N7 bu görevde düzeltilmedi**; **Q-A6 ERTELENDİ** kalır. Hiçbir SQL çalıştırılmadı, hiçbir DB bağlantısı kurulmadı.

> Güncelleme: **25.11.2026 · R22-K2.7** — yalnız **belge**: TEST ortamındaki manuel ölçüm turu için `R22-K2.7-TEST-MANUEL-UYGULAMA-PLANI.md` eklendi. Bu dosya bir **uygulama planıdır** (SQL içermez, sorgu çalıştırmaz, bağlantı kurmaz); hiçbir adımı bu görevde uygulanmamıştır. `Q-A0…Q-A7` dosyalarında **tek satır değişmedi**, **Q-A6 ERTELENDİ** kalır (K2-6/K2-11) ve gerçek TEST ölçümü için **ayrıca açık onay** gerekir.

## Dosyalar

| Dosya | EK-A kaynağı | Ne ölçer | Salt okunur |
|---|---|---|---|
| `Q-A0-NESNE-ONKONTROL.sql` | — (**K2-9** ön kontrol) | **Yalnız VARLIK:** 3 tablo (`isg_veri`, `isg_oda`, `isg_uyelik`) + 3 rol (`anon`, `authenticated`, `service_role`) katalogda var mı? Eksik nesne ≠ eksik rol. **Yetki/RLS hükmü VERMEZ** | ✅ SELECT |
| `Q-A1-ORTAM-DOGRULAMA.sql` | A1 | Oturum bağlamı (db/rol/sürüm/zaman) — **ortam kanıtı DEĞİLDİR** | ✅ SELECT |
| `Q-A2-KATALOG-RLS-POLITIKA.sql` | A2 | `relrowsecurity` / `relforcerowsecurity` + `pg_policies` envanteri (**`permissive` = PERMISSIVE/RESTRICTIVE dâhil**) | ✅ SELECT |
| `Q-A3-TABLO-YETKILERI.sql` | A3 | Ham ACL (`aclexplode`) **PUBLIC dâhil** + etkin yetki matrisi | ✅ SELECT |
| `Q-A4-FONKSIYON-YETKILERI.sql` | A4 | **BÖLÜM 1:** overload kimliği, `proacl` NULL → varsayılan PUBLIC EXECUTE, `anon_exec`. **BÖLÜM 2 (K2-8):** `public` şemasındaki **tüm** fonksiyonlar (`isg_%` / `diger` kapsamı, sahip, `prosecdef`, `proconfig`, **eklenti bayrağı**; gövde **okunmaz**). İki bölüm **ayrı ayrı** çalıştırılır | ✅ SELECT |
| `Q-A5-VARSAYILAN-YETKILER.sql` | A5 | `pg_default_acl`, `aclexplode` ile çözümlenmiş (kapsam genişletilmedi) | ✅ SELECT |
| `Q-A6-KIRACI-SAYIM.sql` | A6 | **Yalnız aggregate sayı/bayt** — kiracı kodu yazdırmaz; **BÖLÜM 0 ön kontrol + BÖLÜM 1 sayım** | ✅ SELECT (aggregate) · ⏸ **ERTELENDİ** |
| `Q-A7-ERISIM-YOLU.sql` | — (**K2-7**, N4) | **BÖLÜM A:** `public` şeması `nspacl` + şema sahibi + PUBLIC kaynağı + etkin `USAGE`/`CREATE` (**risk göstergesi**). **BÖLÜM B:** yalnız 3 onaylı tablonun `attacl` ham kaynağı (**`acldefault` KULLANILMAZ**) + `has_column_privilege` matrisi. **İki bölüm ayrı ayrı çalıştırılır**; Q-A3'ün tamamlayıcısıdır | ✅ SELECT |

## Statik güvenlik kontrolü (25.11.2026, çalıştırma yok)

| Kontrol | Q-A1 | Q-A2 | Q-A3 | Q-A4 | Q-A5 | Q-A6 |
|---|---|---|---|---|---|---|
| INSERT / UPDATE / DELETE | yok | yok | yok | yok | yok | yok |
| CREATE / ALTER / DROP | yok | yok | yok | yok | yok | yok |
| GRANT / REVOKE | yok | yok | yok | yok | yok | yok |
| Yan etkili fonksiyon (`nextval`, `set_config`, `pg_terminate_backend`, `dblink`, `lo_import`, `call`, `do $$`) | yok | yok | yok | yok | yok | yok |
| Kullanılan fonksiyonlar | `current_database`, `current_user`, `session_user`, `current_setting`, `now` | `pg_class`, `pg_namespace`, `pg_policies` (+ `permissive` kolonu) | `aclexplode`, `acldefault`, `pg_get_userbyid`, `has_table_privilege`, `to_regclass`, `pg_roles` (+ rol varlığı) | `aclexplode`, `acldefault`, `pg_get_function_identity_arguments`, `has_function_privilege` | `aclexplode`, `regrole`, `regnamespace`, `pg_get_userbyid` | `count`, `count(distinct)`, `btrim`, `pg_column_size`, `to_regclass`, `format_type` (+ `pg_attribute` görünümü) |
| Hassas veri çıktısı | yok | yok (yalnız politika tanım metni) | yok (yalnız yetki meta verisi) | yok | yok | **yok** (oda kodu/kişisel alan yazdırılmaz) |
| Çalıştırma öncesi özel durum | Proje ref'i Studio'dan **görsel** teyit edilmeli | Bölüm 1 ve 2 **ayrı ayrı** çalıştırılmalı (Studio yalnız son sonucu gösterir); `relrowsecurity=false` **tek başına** "anon erişimi açık" **değildir** — Q-A3 ile birlikte okunur | `has_table_privilege` RLS'i hesaba katmaz; **Bölüm 1 ve Bölüm 2 ayrı ayrı** çalıştırılmalı — Bölüm 1 kaybolursa PUBLIC kanıtı yok olur (yanlış negatif) | Fonksiyon gövdesi/search_path **kanıtlanmaz** | Yalnız **gelecekteki** nesneleri kapsar | **BÖLÜM 0 (ön kontrol) → BÖLÜM 1 (sayım)** ayrı ayrı; `postgres` rolü RLS'i **atlar**; ham CSV **üretilmez/arşivlenmez** (K2-4); ⏸ **ERTELENDİ** |

## Değişmeyen kararlar

- **K2-4:** Q-A6 için ham CSV **oluşturulmaz/arşivlenmez**; ODA kodları hiçbir rapora/dosyaya yazılmaz.
- **K2-5:** **A7–A12 ertelenmiştir.** Bu klasörde HTTP endpoint, istek gövdesi, `POST`/`PATCH`/`DELETE` senaryosu **yoktur**.
- **K2-2:** `test/pg-sonuc-*.csv` deseni `.gitignore` ile korunur.
- **K2-6 (R22-K2.2):** **Q-A6 ERTELENMİŞTİR.** BÖLÜM 0 ön kontrolünün eklenmesi çalıştırma izni **değildir**; kullanıcıdan **ayrıca açık onay alınmadan** Q-A6 (BÖLÜM 1 dâhil) **çalıştırılmaz**. Q-A6 içindeki MD5 parmak izi bloğu **yorum satırında kapalı** kalır.

## Çalıştırma sırası (K2-10 = A — onaylanmış)

Sorgular **bu sırayla** çalıştırılır. Sıra keyfî değildir: ön koşulları (ortam kanıtı, nesne/rol varlığı) önce ölçer; böylece sonraki sorguların **boş sonucu** yanlış yorumlanmaz.

1. `Q-A1-ORTAM-DOGRULAMA.sql` — ortam doğrulama (db/rol/sürüm/zaman) — **her şeyden önce**
2. `Q-A0-NESNE-ONKONTROL.sql` — nesne ön kontrolü (**3 tablo + 3 rol varlığı**)
3. `Q-A2-KATALOG-RLS-POLITIKA.sql` — katalog ve RLS politikaları (Bölüm 1 / Bölüm 2 **ayrı**)
4. `Q-A3-TABLO-YETKILERI.sql` — tablo yetkileri (Bölüm 1 / Bölüm 2 **ayrı**)
5. `Q-A7-ERISIM-YOLU.sql` — şema ve kolon yetkileri (**BÖLÜM A** sonra **BÖLÜM B**, ayrı ayrı)
6. `Q-A4-FONKSIYON-YETKILERI.sql` — fonksiyon yetkileri (**BÖLÜM 1** sonra **BÖLÜM 2**, ayrı ayrı)
7. `Q-A5-VARSAYILAN-YETKILER.sql` — varsayılan yetkiler

> **Q-A6 (`Q-A6-KIRACI-SAYIM.sql`) bu sıranın DIŞINDADIR ve ERTELENMİŞTİR (K2-6, K2-11).** Bu görevde değiştirilmemiş, çalıştırılmamış ve çalıştırma onayı verilmemiştir.

**Çalıştırma kuralları**

- Her sorgu (ve her `BÖLÜM`) **ayrı ayrı** çalıştırılır. Studio yalnız **son** sonucu gösterdiği için tek seferde çalıştırma, önceki bölümün kanıtını **kaybettirir**.
- Sonuç, kullanıcı tarafından **manuel** olarak kaydedilir.
- **Ham CSV arşivi oluşturulmaz/arşivlenmez** (K2-4). ODA kodları hiçbir rapora/dosyaya yazılmaz.
- Sorgular **henüz çalıştırılmamıştır**; dosyalar **statik hazırlık** aşamasındadır ve çalıştırma için **ayrıca açık onay** gerekir.

## Katman ayrımı (hangi dosya neyi ölçer)

| Katman | Ölçen dosya | Sınırı |
|---|---|---|
| Nesne/rol **varlığı** | `Q-A0` | Varlık ≠ yetki. "VAR" satırı erişim kanıtı değildir. `to_regclass` nesne **türünü** ayırt etmez (view/sequence/index/composite için de dolu döner) → **"VAR" = "bu adla bir ilişki çözümlendi", "tablo var" DEĞİL**. **Q-A0 + Q-A7 BÖLÜM B birlikte okunur**; `VAR` + BÖLÜM B boş = **ENGEL** |
| **RLS** / politikalar | `Q-A2` | `relrowsecurity=false` tek başına "anon erişimi açık" değildir |
| **Tablo** yetkileri | `Q-A3` | Şema `USAGE`'ı ve kolon GRANT'ını **ölçmez** |
| **Şema `USAGE`/`CREATE`** + **kolon** yetkileri | `Q-A7` | RLS ölçmez; `has_column_privilege` tablo GRANT'ından da `true` döner. Kolon düzeyi **`REFERENCES`** yetkisi **bilinçli kapsam dışıdır**; `kolon_public_yetkiler` NULL ise iki durum (attacl yok / PUBLIC girdisi yok) **tek başına ayırt edilemez** → `kolon_acl_ham` ile birlikte okunur |
| **Fonksiyon** yetkileri | `Q-A4` (BÖLÜM 1 + 2) | Gövde/`search_path` güvenliği kanıtlanmaz. **Rol yokluğu davranışı iki bölümde farklıdır:** BÖLÜM 1 rol adını **metinle** verir (rol yoksa hata **verebilir**), BÖLÜM 2 `to_regrole` kullanır (rol yoksa NULL). **Q-A0'da rol yoksa Q-A4 çalıştırılmaz** |
| **Varsayılan** yetkiler | `Q-A5` | Yalnız **gelecekteki** nesneleri kapsar |

## R22-K2.6 — okuma kuralları (yalnız açıklama; SQL değişmedi)

Bu bölüm, R22-K2.5 statik incelemesindeki **B-01, B-02, B-03, B-04, B-06** bulgularının metinsel karşılığıdır. **Hiçbir sorgunun işlevsel kodu değiştirilmemiştir.**

### Q-A0 nesne türü belirsizliği (B-01)

`Q-A0` içindeki `to_regclass` **yalnız adın çözümlenip çözümlenmediğini** kontrol eder; **nesne türünü ayırt etmez**. View, sequence, index veya composite relation için de **dolu** sonuç döner. Bu yüzden Q-A0'daki **`VAR` kesin olarak "tablo var" demek değildir**; "bu adla bir ilişki/nesne çözümlendi" biçiminde yorumlanır. Q-A0 tek başına **nesne türü, RLS veya erişim yetkisi** hakkında hüküm vermez.

### Q-A0 VAR + Q-A7 BÖLÜM B boş = ENGEL (B-02)

`Q-A7` BÖLÜM B, `relkind` süzgeci (`r/p/v/m/f`) kullanır. Nesne türü bu kümede değilse (ör. sequence, composite, index) **BÖLÜM B hiç satır döndürmez**. Bu durumda:

- BÖLÜM B'nin boş dönmesi **"yetki yok" veya "kolon yok" anlamına GELMEZ**.
- **`Q-A0` = `VAR` + `Q-A7` BÖLÜM B boş** kombinasyonu **ENGEL / NESNE TÜRÜ DOĞRULANMALI** olarak kaydedilir.
- Nesne türü doğrulanmadan bu sonuçtan **güvenlik hükmü çıkarılmaz**.
- **Q-A0 ve Q-A7 BÖLÜM B her zaman birlikte yorumlanır.**

### Q-A0 rol ön kontrolü ve Q-A4 sırası (B-03)

`Q-A4`'ün iki bölümü rol yokluğunda **farklı** davranır:

| Bölüm | Rol çözümleme | Rol yoksa |
|---|---|---|
| BÖLÜM 1 | `has_function_privilege('anon', …)` — rol adı **metniyle** | **hata verebilir** |
| BÖLÜM 2 | `to_regrole('anon')` — OID çözümlemesi | `*_exec` kolonları **NULL** (hata değil) |

Bu nedenle **Q-A0 önce çalıştırılır**: rol varlığı Q-A0'da ölçülür. **Q-A0'da ilgili rol (`anon` / `authenticated`) yoksa Q-A4 çalıştırılmadan DURULUR** ve eksik rol durumu kullanıcıya **bildirilir**; aksi hâlde BÖLÜM 1'in hatası ile BÖLÜM 2'nin NULL'ı birbirine karıştırılır.

### Kapsam sınırları (B-04, B-06)

- **`REFERENCES`** yetkisi PostgreSQL'de **kolon düzeyinde** de tanımlanabilir; `Q-A7` BÖLÜM B matrisi yalnız **SELECT / INSERT / UPDATE** ölçer. Bu **bilinçli kapsam sınırıdır** ve `REFERENCES` doğrudan veri okuma/yazma yetkisiyle aynı anlamda yorumlanmaz. (`DELETE` / `TRUNCATE` kolon düzeyinde verilemez.)
- **`kolon_public_yetkiler` NULL** sonucu **iki** durumu temsil eder ve tek başına ayırt edemez: (a) `attacl IS NULL` → kolon düzeyinde ayrı ACL kaydı yok; (b) `attacl` dolu ama PUBLIC (`grantee = 0`) girdisi yok. Ayrım için **`kolon_acl_ham`** ile birlikte okunur; NULL, otomatik olarak "PUBLIC erişimi var/yok" diye **yorumlanmaz**.

> Bu bölüm **çalıştırma sırasını değiştirmez**: `Q-A1 → Q-A0 → Q-A2 → Q-A3 → Q-A7 → Q-A4 → Q-A5`. `Q-A7` BÖLÜM A/B ve `Q-A4` BÖLÜM 1/2 **ayrı ayrı** çalıştırılır. **Q-A6 ERTELENMİŞTİR.** **Ham CSV arşivi oluşturulmaz** (K2-4).

## R22-K2.4 statik güvenlik kontrolü (yeni/değişen dosyalar, çalıştırma yok)

| Kontrol | `Q-A0` | `Q-A7` BÖLÜM A | `Q-A7` BÖLÜM B | `Q-A4` BÖLÜM 2 |
|---|---|---|---|---|
| INSERT / UPDATE / DELETE | yok | yok | yok | yok |
| CREATE / ALTER / DROP | yok | yok | yok | yok |
| GRANT / REVOKE | yok | yok | yok | yok |
| Yan etkili fonksiyon (`nextval`, `set_config`, `pg_terminate_backend`, `dblink`, `lo_import`, `call`, `do $$`) | yok | yok | yok | yok |
| Dinamik SQL (`execute`/`format` ile DDL-DML) | yok | yok | yok | yok |
| Fonksiyon **çağırma** | yok | yalnız `has_schema_privilege` (yetki denetimi) | yalnız `has_table_privilege` / `has_column_privilege` (yetki denetimi) | yalnız `has_function_privilege` (yetki denetimi) |
| Kullanılan katalog/fonksiyonlar | `to_regclass`, `pg_roles` | `pg_namespace`, `aclexplode`, `acldefault('n', …)`, `pg_get_userbyid`, `to_regrole`, `has_schema_privilege` | `pg_class`, `pg_namespace`, `pg_attribute`, `aclexplode` (**`acldefault` yok**), `string_agg`, `to_regrole`, `has_table_privilege`, `has_column_privilege` | `pg_proc`, `pg_namespace`, `pg_depend`, `aclexplode`, `acldefault('f', …)`, `pg_get_userbyid`, `pg_get_function_identity_arguments`, `to_regrole`, `has_function_privilege` |
| Tablo **verisi** çıktısı | yok | yok | yok (yalnız kolon adı/meta veri) | yok (gövde/`prosrc` **okunmaz**) |
| Çalıştırma öncesi özel durum | `pg_roles` rol yoksa satır döndürmez → `LEFT JOIN` + "YOK" durumu. `to_regclass` **nesne türü bilgisi vermez**; "VAR" + `Q-A7` BÖLÜM B boş = **ENGEL** | `nspacl` NULL = platform varsayılanı; `acldefault('n', …)` yalnız **kaynağı** çözer | `attacl` NULL = **kolon GRANT'ı yok** (varsayılan ACL **değil**); `has_column_privilege=true` kolon GRANT'ı **kanıtı değildir** | `isg_%` dışı fonksiyonlar da `proacl NULL` → varsayılan PUBLIC EXECUTE; eklenti fonksiyonları **işaretlenir, silinmez**; **Q-A0'da rol yoksa bu dosya çalıştırılmaz** |

## R22-K2.4 kararları

- **K2-7 = A:** N4 için **ayrı `Q-A7` dosyası** (BÖLÜM A şema `USAGE` = yüksek, BÖLÜM B `attacl` = orta öncelik).
- **K2-8 = A:** N5 için **Q-A4'e BÖLÜM 2** (tüm `public` fonksiyonları; BÖLÜM 1'in süperseti).
- **K2-9 = A:** `Q-A0` **yalnız** 3 tablo + 3 rol kontrol eder; kapsam genişletilmez.
- **K2-10 = A:** Yukarıdaki çalıştırma sırası geçerlidir.
- **K2-11:** **Q-A6 ERTELENMİŞTİR** (değiştirilmedi, çalıştırılmadı, onay verilmedi).

## İlgili belgeler

- `test/R22-GUVENLIK-DENETIM-RAPORU.md` — EK-A (özgün A1–A12) ve **§14 D-7** errata
- `test/R22-K2-SQL-GUVENLIK-INCELEMESI.md` — §4.1–§4.8 sorgu hükümleri, §5 R1–R6, §6 A7–A12 kapsamı, §7 düzeltilmiş metinler
- `test/sql/r22-k2/R22-K2.7-TEST-MANUEL-UYGULAMA-PLANI.md` — **R22-K2.7** TEST manuel uygulama planı: §1.4 korunan kararlar, §5.1 çalıştırma sırası, §9 hüküm kuralları (`42704` / NULL ayrımı), §11 sonuç kayıt şablonu, §12.6 onay maddeleri. **SQL içermez; hiçbir sorgu çalıştırmaz**
