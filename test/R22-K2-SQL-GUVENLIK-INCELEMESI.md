# R22-K2 — TEST SUPABASE SORGULARININ GÜVENLİK İNCELEMESİ

> **Belge türü:** İnceleme raporu (salt okunur değerlendirme). **Hiçbir SQL çalıştırılmadı**, hiçbir ortama bağlanılmadı.

## 0. Belge kimliği ve tek paragraflık sonuç

| Alan | Değer |
|---|---|
| **Belge** | `test/R22-K2-SQL-GUVENLIK-INCELEMESI.md` |
| **Tarih** | 25.11.2026 |
| **İncelenen kaynak** | `test/R22-GUVENLIK-DENETIM-RAPORU.md` → **EK-A, L412–454** (A1–A12) |
| **Yardımcı kaynaklar** | `test/R22-A-DOGRULAMA-VE-DUZELTME-PLANI.md` (§9/A0, §11 K1–K10), `test/H-12-A-SQL-PAKETI.md` (B-D2-01, B-D2-05, R-10), `test/PG-ORTAM-ONKONTROL.sql`, `test/pg-sonuc-20261118-1235.csv` |
| **Kapsam** | A1–A6 (SQL blokları) + A7–A12 (canlı REST testleri) = **12 madde** |
| **Çalıştırma durumu** | **0 sorgu çalıştırıldı · 0 bağlantı · 0 kimlik bilgisi** |
| **Değiştirilen dosya** | **0** (yalnız bu rapor eklendi) |

**Sonuç üç cümlede:**

1. **A1–A6 salt okunurdur** — altısı da yalnız `SELECT`'tir; `INSERT/UPDATE/DELETE/DDL/GRANT/REVOKE` **içermez**, yan etkili fonksiyon (`nextval`, `set_config`, `pg_terminate_backend`, `lo_import` vb.) **çağırmaz**. Ancak **A1, A3 ve A4** "güvenli ama yanıltıcı"dır: sonuçları yanlış okunursa **sahte güvenlik kanıtı** üretir (bkz. §5 R1–R3).
2. **A7–A12 salt okunur DEĞİLDİR** — `POST / PATCH / DELETE` fiilleri içerir; ayrıca EK-A'da **somut olarak tanımlanmamıştır** (URL/gövde/başlık yok). Bu görevde çalıştırılamaz; ayrı onay ve ayrı plan gerektirir (bkz. §4, §5 R5–R6).
3. **EK-A'nın kendi başlığı ve L414'teki "Hepsi `SELECT`'tir" ifadesi A7–A12 için maddi olarak yanlıştır**; ayrıca **A1 ortam kanıtı olarak yetersizdir** (`current_database()` Supabase'de her projede `postgres`'tir). TEST/PROD ayrımı **yalnızca kullanıcının Studio üzerindeki görsel teyidi** ile kurulabilir — bu raporda hiçbir proje kimliği yazılmamıştır.

> **Kritik uyarı:** Bu rapor **hiçbir güvenlik açığını kapatmaz**. R22'nin CRITICAL bulguları (B-01…B-04) **açık** kalmaya devam eder. Burada yalnız **ölçüm aracının** güvenilirliği değerlendirilmiştir.

---

## 1. Amaç, kapsam ve sınırlar

### 1.1 Amaç
R22 EK-A'daki A1–A12 maddelerini, kullanıcının **Supabase Studio → SQL Editor** üzerinde **elle ve tek tek** çalıştırabileceği hâle getirmek; her madde için "gerçekten salt okunur mu?" sorusunu **kanıtla** yanıtlamak; yanıltıcı olanları ayırmak ve düzeltilmiş metinleri önermek.

### 1.2 Bu görevin yapmadıkları (ortam sınırları — ihlal **0**)

| Yasak | Durum |
|---|---|
| Supabase'e bağlantı | **Yapılmadı** |
| TEST veya PROD'a istek | **Yapılmadı** |
| `.env.test` oluşturma | **Yapılmadı** |
| API anahtarı isteme/okuma | **Yapılmadı** |
| SQL çalıştırma | **Yapılmadı** |
| Migration uygulama | **Yapılmadı** |
| `GRANT/REVOKE/DDL/DML` | **Yapılmadı** |
| Dosya silme / mevcut rapor değiştirme | **Yapılmadı** (yalnız bu dosya **oluşturuldu**) |
| Git / commit / push / deploy | **Yapılmadı** |

### 1.3 Ortam güvenliği ilkesi
- **Proje kimliği tahmin edilmez.** Bu belgede proje ref'i, URL, anahtar **yoktur** (önceki raporların "0 sır" disiplini korunmuştur).
- **PRODUCTION'a hiçbir erişim yoktur**; A7–A12'de olduğu gibi yazma fiilleri içeren hiçbir adım PROD'da **düşünülmez bile**.
- TEST kimliği **kullanıcı tarafından** Studio başlığından/URL'sinden teyit edilir; Cline bu teyidi **yapmaz ve doğrulamaz**.

---

## 2. Yöntem ve kanıt tabanı

Her madde **metin düzeyinde** (parse + katalog semantiği) incelendi. "Salt okunur" iddiası **üç ayrı kanıt türüyle** sınandı:

| # | Kanıt türü | Ne için kullanıldı |
|---|---|---|
| **K-A** | **Sözdizimsel**: sorgu metninde `INSERT/UPDATE/DELETE/MERGE/TRUNCATE/CREATE/ALTER/DROP/GRANT/REVOKE/COMMENT/COPY/CALL/DO/SET` anahtar sözcüğü araması | Yazma/DDL iddiasının doğrudan testi |
| **K-B** | **Fonksiyon envanteri**: `pg_proc`/`pg_catalog` içindeki **yan etkili** fonksiyonların (volatile + yazma yapan) çağrılıp çağrılmadığı | "Görünmez yan etki" riski |
| **K-C** | **PostgreSQL belgelenmiş davranışı**: katalog görünümlerinin **filtreleme** ve **NULL/0 yorumu** kuralları | Yanıltıcı okuma riski |

### 2.1 Kullanılan belge referansları (K-C)

| Kaynak | Doğrulanan ifade |
|---|---|
| PostgreSQL dok. **35.37 `role_table_grants`** | Görünüm yalnız **"grantor veya grantee'si o an etkin rol olan"** ayrıcalıkları gösterir; **`PUBLIC`'e verilmiş erişimi olan tabloları atlar**. → A3'ün **eksik** sonuç üretme mekanizması. |
| PostgreSQL dok. **52.17 `pg_default_acl`** | Katalog **yeni oluşturulacak** nesnelere atanacak başlangıç ayrıcalıklarını tutar; `defaclnamespace = 0` = **"global"** girdi; *"başka bir katalogda ACL `null` ise bu, **gömülü varsayılan** ayrıcalıkları temsil eder — `pg_default_acl`'de o an ne olduğu değil"*. → A4'teki `proacl IS NULL` tuzağı ve A5'in yalnız **gelecek** nesneleri ölçmesi. |
| PostgreSQL dok. **8.19 OID tipleri** | `reg*` takma tiplerinin çıktı routine'i **sembolik ad** üretir; geçersiz/0 OID'in görüntülenmesi **anlamlı bir şema adı değildir**. → A5'te `::regnamespace` yerine `CASE` önerisi. |
| `test/H-12-A-SQL-PAKETI.md` **B-D2-01** | `has_table_privilege` **RLS'i hesaba katmaz**; süper kullanıcı oturumunda daima `true`; **boş sonuç kümesi güvenli erişim kanıtı değildir**; `aclexplode` + `acldefault` zorunlu. |
| `test/H-12-A-SQL-PAKETI.md` **B-D2-05** | `pg_default_acl` boş küme → **gömülü varsayılan** geçerli (yeni fonksiyona `PUBLIC EXECUTE`) → **"temiz" anlamına gelmez**. |
| `test/H-12-A-SQL-PAKETI.md` **R-10 / §9.1** | Arşiv çıktısı `postgres` **süper kullanıcı** oturumunda alınmıştır → `anon`/`authenticated` istemci erişimi ve RLS davranışı için **kanıt değildir**. |
| `test/PG-ORTAM-ONKONTROL.sql` **L12–15** | Supabase SQL Editor **yalnız son sorgunun** sonuç kümesini gösterir → bloklar **tek tek** çalıştırılmalıdır. |

### 2.2 Arşiv çıktısının bu incelemedeki yeri
`test/pg-sonuc-20261118-1235.csv` (114 satır, **git'te izlenmiyor** — `git status` = `??`) yalnız **iki** noktada kanıt olarak kullanıldı:

- **A5 için beklenen çıktı**: `pg_default_acl`'de **2 satır** — `tanimlayan = postgres` ve `tanimlayan = supabase_admin`, her ikisi `sema = public`, `obje = f`, ham ACL `{...,anon=X/postgres}` / `{...,anon=X/supabase_admin}` → **`anon` EXECUTE**. (T-44'ün FAIL gerekçesiyle tutarlı.)
- **A4 için beklenen fonksiyon kümesi**: `public.isg_rol_kanonik`, `isg_rol_normalize`, `isg_rol_taniyor`, `isg_rol_yazar` → **4 satır**.

> **Kanıt olarak kullanılmayan:** aynı CSV'de `isg_veri`/`oda` satırı **yoktur** (tarama: `isg_oda` ve `oda` deseni → **0 eşleşme**). Yani A6'nın ürettiği türden kiracı kodu bu arşive **girmemiştir**; ancak bunu engelleyen bir kural da **yoktur** (bkz. §5 R4).

---

## 3. Özet karar matrisi (A1–A12)

| Madde | Tür | Salt okunur? | Kanıt düzeyi | Ortam riski | Karar |
|---|---|---|---|---|---|
| **A1** | SQL `SELECT` | **Evet** | K-A ✔ K-B ✔ K-C ✔ | **Ortam kanıtı olarak YETERSİZ** | ⚠️ **Koşullu kullan** (+ Studio teyidi zorunlu) |
| **A2a** | SQL `SELECT` (`pg_class`) | **Evet** | K-A ✔ K-B ✔ K-C ✔ | Düşük | ✅ **Güvenli** |
| **A2b** | SQL `SELECT` (`pg_policies`) | **Evet** | K-A ✔ K-B ✔ K-C ✔ | Düşük | ✅ **Güvenli** |
| **A3** | SQL `SELECT` (`role_table_grants`) | **Evet** | K-A ✔ K-B ✔ **K-C ✘** | **Yanlış negatif** (PUBLIC/grantor filtresi) | ❌ **Düzeltilmeli** |
| **A4** | SQL `SELECT` (`pg_proc` + `has_function_privilege`) | **Evet** | K-A ✔ K-B ✔ **K-C ✘** | **Yanlış okuma** (`proacl IS NULL`) | ⚠️ **Koşullu kullan** / düzeltilmeli |
| **A5** | SQL `SELECT` (`pg_default_acl`) | **Evet** | K-A ✔ K-B ✔ K-C ◐ | Düşük (yalnız **gelecek** nesneler) | ⚠️ **Koşullu kullan** (kod çözümü eklenmeli) |
| **A6** | SQL `SELECT` (`public.isg_veri`) | **Evet** (ama **veri okur**) | K-A ✔ K-B ✔ K-C ✔ | **Kiracı kodlarını açığa çıkarır** | ❌ **Düzeltilmeli** |
| **A7** | REST `GET/POST/PATCH/DELETE` | **HAYIR** | K-A ✘ | **Yüksek** (yıkıcı olabilir) | ⛔ **Bu görevde çalıştırılamaz** |
| **A8** | REST `DELETE` senaryosu | **HAYIR** | K-A ✘ | **Yüksek** | ⛔ **Bu görevde çalıştırılamaz** |
| **A9** | REST `GET` (auth matrisi) | Kısmen (`GET` evet) | Belirsiz (tanımsız) | Orta | ⛔ **Tanımsız — spec gerekli** |
| **A10** | REST `PATCH` (oda takası) | **HAYIR** | K-A ✘ | **Yüksek** | ⛔ **Bu görevde çalıştırılamaz** |
| **A11** | REST `GET` (pasif üye) | Kısmen (`GET` evet) | Belirsiz (tanımsız) | Orta | ⛔ **Tanımsız — spec gerekli** |
| **A12** | REST çoklu | **HAYIR** | K-A ✘ | **Yüksek** | ⛔ **Bu görevde çalıştırılamaz** |

**Sayım:** Salt okunur **6/12** (A1–A6) · Salt okunur **değil** **4/12** (A7, A8, A10, A12) · **Tanımsız** **2/12** (A9, A11) · **Hiçbir sorun olmadan güvenli** **2/12** (A2a, A2b).

> **Şart:** "Sorgunun gerçekten salt okunur olduğu kesinleştirilemiyorsa güvenli olarak işaretlenmeyecektir." → A9 ve A11 kesinleştirilemediği için **güvenli sayılmadı**; A3 ve A6 **kanıtla** yanıltıcı bulunduğu için **düzeltilmeli** sayıldı.

---

## 4. Sorgu bazlı inceleme

> **Adlandırma notu:** Bu bölümde EK-A maddeleri **`Q-A1` … `Q-A6`** olarak anılır. Nedeni: `R22-A` yol haritasında **`A1`, `A2`, `A3`** aynı zamanda **uygulama aşamalarının** adıdır ve **`A2` = "kimlik doğrulama mimarisinin yeniden tasarımı"**, **`A1` = "anon kesimi + `DROP POLICY`"**. "A2'yi çalıştır" cümlesi bu yüzden **yıkıcı** bir işlemle karışabilir (bkz. §5 R7).

### 4.1 Q-A1 — "Doğru ortam mı?"

```sql
select current_database(), current_user, now();
```

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | Doğru (TEST) projede olduğunu teyit etmek |
| **2. Okuduğu nesneler** | Sistem kataloğu yok; `current_database()`, `current_user` (oturum değişkenleri), `now()` |
| **3. `SELECT` dışı işlem** | **Yok** — tek ifade, `SELECT` |
| **4. Fonksiyon / yan etki** | `current_database()` **stable**, `now()` **stable**, `current_user` **değişken**; hiçbiri yazmaz |
| **5. DDL/DML/GRANT/REVOKE** | **Yok** |
| **6. TEST riski** | **Yanıltıcı güven.** Supabase'de veritabanı adı **her projede `postgres`**, oturum rolü **her projede `postgres`**'tir → çıktı **TEST ile PROD'u ayırt etmez**. Bu sorgu "doğru ortam" kanıtı olarak kullanılırsa **yanlış projede yıkıcı işlem** riski doğar. |
| **7. Beklenen çıktı** | `postgres · postgres · <UTC zaman>` — **her iki ortamda aynı** |
| **8. Doğruladığı R22 testi** | **Hiçbirini tek başına kapatmaz.** T-35 ve T-47'ye *bağlam* sağlar; R22 §2'de zaten "`current_database = postgres` jenerik değerdir, proje kimliğini kanıtlamaz" denmiştir (L57) |
| **Karar** | ⚠️ **Koşullu** — yalnız Studio başlığındaki proje adı/ref'i **görsel olarak** teyit edildikten sonra "oturum bağlamı" olarak çalıştırılır; **ortam kanıtı sayılmaz** |

### 4.2 Q-A2a — RLS bayrakları

```sql
select c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname in ('isg_veri','isg_oda','isg_uyelik');
```

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | Üç tabloda RLS'in **açık** ve **zorlayıcı** olup olmadığını ölçmek |
| **2. Okuduğu nesneler** | `pg_class`, `pg_namespace` (katalog) |
| **3. `SELECT` dışı işlem** | **Yok** |
| **4. Fonksiyon / yan etki** | **Yok** (join + filtre) |
| **5. DDL/DML/GRANT/REVOKE** | **Yok** |
| **6. TEST riski** | **Yok.** Oturum rolünden **bağımsız**, nesnel katalog gerçeği. Tek sınır: **tablo yoksa satır gelmez** → boş küme "RLS kapalı" **değil**, "nesne yok" da olabilir (Q-A0 ile ayrılmalı) |
| **7. Beklenen çıktı** | Hedef modelde **3 satır**: `isg_veri/t/…`, `isg_oda/t/…`, `isg_uyelik/t/…`. Migration'lar uygulanmadıysa **1 satır** (`isg_veri`) veya **0 satır** |
| **8. Doğruladığı R22 testi** | **T-35** (canlı RLS yürürlüğü), **T-45** (açık bırakılmış tablo), **T-24/T-31** için ön koşul |
| **Karar** | ✅ **Güvenli** — düzeltme gerekmez (yalnız Q-A0 ile birlikte yorumlanmalı) |

### 4.3 Q-A2b — Politikalar

```sql
select tablename, policyname, roles, cmd, qual, with_check
  from pg_policies
 where schemaname = 'public' and tablename in ('isg_veri','isg_oda','isg_uyelik')
 order by tablename, cmd, policyname;
```

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | Politikaların **adı, rolü, komutu ve ifadesini** görmek; `isg_veri_anon / ALL / anon / true` iddiasını ölçmek |
| **2. Okuduğu nesneler** | `pg_policies` (PG 9.5+ sistem görünümü; `pg_policy` + `pg_class` + `pg_roles` üzerine kurulu) |
| **3. `SELECT` dışı işlem** | **Yok** |
| **4. Fonksiyon / yan etki** | **Yok** (görünüm içindeki ifade çözümlemesi yalnız okuma) |
| **5. DDL/DML/GRANT/REVOKE** | **Yok** |
| **6. TEST riski** | **Yok** — katalog görünümü, oturum rolünden bağımsız. Sınır: **boş küme = "politika yok" değil**, "RLS hiç kurulmamış" veya "tablolar yok" da olabilir |
| **7. Beklenen çıktı** | **En az 1 satır:** `isg_veri · isg_veri_anon · {anon} · ALL · true · true`. Hedef model uygulanmışsa ek olarak `isg_veri_uye_oku/_ekle/_guncelle` (authenticated) ve `isg_uyelik_kendi` → toplam **5 satır**. `isg_oda` için **0 satır** beklenir (RLS açık + politika yok = tasarım) |
| **8. Doğruladığı R22 testi** | **T-24, T-30, T-31, T-32, T-33, T-34** (politika varlığı/yokluğu), **T-28** (yazma politikası yok), **T-35** |
| **Karar** | ✅ **Güvenli** — düzeltme gerekmez |

### 4.4 Q-A3 — Tablo izinleri (`anon/authenticated/service_role`)

```sql
select table_name, grantee, privilege_type
  from information_schema.role_table_grants
 where table_schema='public' and table_name in ('isg_veri','isg_oda','isg_uyelik')
   and grantee in ('anon','authenticated','service_role')
 order by table_name, grantee, privilege_type;
```

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | Üç role verilmiş tablo ayrıcalıklarını listelemek |
| **2. Okuduğu nesneler** | `information_schema.role_table_grants` → `table_privileges` → `pg_class`, `pg_authid`, `aclexplode` |
| **3. `SELECT` dışı işlem** | **Yok** |
| **4. Fonksiyon / yan etki** | **Yok** |
| **5. DDL/DML/GRANT/REVOKE** | **Yok** |
| **6. TEST riski** | **Salt okunur ama GÜVENİLİR DEĞİL — yanlış negatif üretir.** PG dok. 35.37: görünüm yalnız **grantor/grantee'si o an etkin rol olan** ayrıcalıkları gösterir ve **`PUBLIC`'e verilmiş erişimi olan tabloları atlar**. Studio oturumu `postgres`'tir; **`supabase_admin`'in verdiği** izinler ve **`PUBLIC`'e verilen** izinler bu listede **görünmeyebilir**. `anon`, `PUBLIC` ayrıcalığını **miras aldığı** için `GRANT ... TO PUBLIC` durumunda tablo anon'a **açık** olduğu hâlde sorgu **"temiz"** görünür; ayrıca `grantee` filtresi `PUBLIC` satırını **hiç istemez**. |
| **7. Beklenen çıktı** | `isg_veri · anon · SELECT/INSERT/UPDATE/DELETE` → **4 satır** (mevcut hedef-dışı durum) · `authenticated` ve `service_role` için migration durumuna göre **0–8 satır** |
| **8. Doğruladığı R22 testi** | **T-24** (anon ALL), **T-26** (PATCH), **T-45** (açık tablo), **T-33/T-34** (yazma kapalı), **T-31** (DELETE yok) |
| **Karar** | ❌ **Düzeltilmeli** — `pg_class.relacl` + `aclexplode()` + `acldefault()` + `has_table_privilege()` bileşimine geçirilmeli (bkz. §7 Q-A3′) |

### 4.5 Q-A4 — Fonksiyon güvenliği

```sql
select p.proname, p.prosecdef, p.proconfig, p.proacl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname='public' and p.proname like 'isg\_%' order by p.proname;
```

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | `isg_*` fonksiyonlarının `SECURITY DEFINER` olup olmadığını, `search_path` sabitlemesini ve `anon`/`authenticated` EXECUTE durumunu ölçmek |
| **2. Okuduğu nesneler** | `pg_proc`, `pg_namespace` (katalog) |
| **3. `SELECT` dışı işlem** | **Yok** |
| **4. Fonksiyon / yan etki** | `has_function_privilege()` = **ayrıcalık denetimi**, yazmaz; `proacl` okuması yan etkisiz. **Fonksiyonların kendisi ÇAĞRILMAZ** |
| **5. DDL/DML/GRANT/REVOKE** | **Yok** |
| **6. TEST riski** | **Salt okunur; ancak `proacl` kolonu yanlış okunmaya açıktır.** PG dok. 52.17: bir katalogda ACL **`NULL`** ise bu **gömülü varsayılan** demektir; fonksiyonlar için gömülü varsayılan **`PUBLIC`'e EXECUTE**'tır. Yani `proacl = NULL` satırı **"yetki yok" DEĞİL, "herkese açık"** demektir. Doğru cevabı yalnız `has_function_privilege` kolonları verir. İkinci sınır: **overload** ayrımı yok (`proname` tek başına benzersiz değil) |
| **7. Beklenen çıktı** | **4 satır** (`isg_rol_kanonik`, `isg_rol_normalize`, `isg_rol_taniyor`, `isg_rol_yazar`). Hedef: `prosecdef = true`, `proconfig = {search_path=""}`, `anon_exec = false` (T-43 arşivi: **4/4 false**), `auth_exec = true` |
| **8. Doğruladığı R22 testi** | **T-42** (`SECURITY DEFINER` + sabit `search_path`), **T-43** (`anon` EXECUTE = false), **T-44** (dolaylı) |
| **Karar** | ⚠️ **Koşullu** — çalıştırılabilir; **yalnız `anon_exec`/`auth_exec` kolonları karar için kullanılmalıdır**. Overload ayrımı ve `PUBLIC` kaynağı için §7 Q-A4′ önerilir |

### 4.6 Q-A5 — Varsayılan yetkiler

```sql
select pg_get_userbyid(defaclrole) as tanimlayan,
       defaclnamespace::regnamespace as sema, defaclobjtype, defaclacl
  from pg_default_acl;
```

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | Yeni oluşturulacak nesnelere **otomatik** verilecek ayrıcalıkları görmek (T-44: yeni fonksiyon `anon`'a kapalı mı?) |
| **2. Okuduğu nesneler** | `pg_default_acl` (+ `regnamespace` çıktı dönüşümü için `pg_namespace`) |
| **3. `SELECT` dışı işlem** | **Yok** |
| **4. Fonksiyon / yan etki** | `pg_get_userbyid()` yalnız ad çözer; **yan etki yok** |
| **5. DDL/DML/GRANT/REVOKE** | **Yok** |
| **6. TEST riski** | **Salt okunur, düşük risk.** İki yorum sınırı: (a) katalog yalnız **gelecekteki** nesneleri etkiler — **mevcut** fonksiyonların durumunu göstermez; (b) `defaclacl` **ham `aclitem[]`** olarak gelir (`{postgres=X/postgres,anon=X/postgres}`) → `X` = EXECUTE; kod çözülmezse **operatör hatası** riski. Ayrıca `defaclnamespace = 0` (global girdi) `::regnamespace` ile **okunaksız** görünür; `CASE` yeğlenir |
| **7. Beklenen çıktı** | **2 satır** — `postgres` ve `supabase_admin`, `sema = public`, `obje = f`, her ikisinde **`anon=X`** (18.11.2026 arşiviyle aynı) → T-44 **FAIL** teyidi |
| **8. Doğruladığı R22 testi** | **T-44** (varsayılan yetkiler), **T-45** ile birlikte "yeni nesne de açık doğar" tezi |
| **Karar** | ⚠️ **Koşullu** — çalıştırılabilir; ham dizi yerine §7 Q-A5′ (kod çözümlü) kullanılması önerilir |

### 4.7 Q-A6 — Kiracı dağılımı

```sql
select oda, count(*) from public.isg_veri group by oda order by oda;
```

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | Kaç kiracı (oda) olduğunu ve satır dağılımını görmek; tek-satır blob modelini doğrulamak |
| **2. Okuduğu nesneler** | **`public.isg_veri` — iş verisi tablosu** (katalog değil) |
| **3. `SELECT` dışı işlem** | **Yok** — `SELECT … GROUP BY` |
| **4. Fonksiyon / yan etki** | `count(*)` **aggregate**, yan etkisiz |
| **5. DDL/DML/GRANT/REVOKE** | **Yok** |
| **6. TEST riski** | **Salt okunur ama VERİ AÇIĞA ÇIKARIR.** `oda` = **kiracı izolasyonunun tek sırrı** (B-01: tahmin edilemez oda kodu). Sorgu bu kodları **düz metin** olarak ekrana, ekran görüntüsüne ve EK-A'nın istediği `test/pg-sonuc-<tarih>.csv` arşivine yazar. `.gitignore`'da bu desen için kural **yoktur** (yalnız `_*.csv` vardır) → arşiv **tek `git add` ile repoya** girebilir. İkinci risk: **tablo yoksa `42P01` hatası** (migration uygulanmadıysa). Üçüncü: `count(*)` tüm blob'u tarar (küçük ölçekte sorun değil) |
| **7. Beklenen çıktı** | R22 §3'e göre **1 satır** (`<oda> · 1`). **0 satır** → "sızıntı yok" **değil**, "tablo boş" demektir |
| **8. Doğruladığı R22 testi** | **T-30** (kiracı manipülasyonu), **T-37** (tüm veri tek satırda), **T-24** (dolaylı) |
| **Karar** | ❌ **Düzeltilmeli** — kiracı kodu yazdırmayan sürüm (§7 Q-A6′) kullanılmalı; **çıktı CSV'ye/ekran görüntüsüne alınmamalı** |

---

## 5. Riskli sorgular ve maddeler

| # | Madde | Risk sınıfı | Somut sonuç |
|---|---|---|---|
| **R1** | **Q-A1** | **Yanlış güven** | `current_database()/current_user` her Supabase projesinde aynıdır → "TEST'teyim" sanılıp **PROD'da** `DROP POLICY` çalıştırılabilir |
| **R2** | **Q-A3** | **Yanlış negatif** | `PUBLIC`'e verilmiş veya `supabase_admin`'in verdiği izinler görünmez → **açık tablo "temiz"** raporlanır |
| **R3** | **Q-A4** | **Yanlış okuma** | `proacl = NULL` → "yetki yok" sanılır; gerçekte **`PUBLIC` EXECUTE** (gömülü varsayılan) |
| **R4** | **Q-A6** | **Veri sızıntısı (denetim aracının kendisi)** | Kiracı kodları ekrana/CSV'ye/repoya yazılır → **anon'un tek erişim sırrı** yayılır |
| **R5** | **A7–A12** | **Yıkıcı işlem** | `PATCH`/`DELETE` içerir; blob modelinde **tek satırın tamamı** hedeflenir → geri dönüş yok |
| **R6** | **EK-A L414 beyanı** | **Belge hatası** | "Hepsi `SELECT`'tir; yazma/DDL içermez" ifadesi A7–A12 için **yanlış**; başlık A1–A12'nin tamamını kapsıyor |
| **R7** | **"A2" ad çakışması** | **Operatör hatası** | EK-A'da A2 = katalog sorgusu; R22-A'da A2 = **kimlik mimarisi yeniden tasarımı**. Karışırsa **istenmeyen büyük değişiklik** başlar |

### 5.1 R6 — belge hatasının tam metni

> EK-A başlığı (L412): *"TEST ortamı doğrulandıktan sonra çalıştırılacak **salt okunur** kontroller"*
> L414: *"Aşağıdakiler yalnız doğrulanmış TEST projesinde … çalıştırılır. **Hepsi `SELECT`'tir; yazma/DDL içermez.**"*
> L453: *"**Canlı uygulama testleri (A7–A12, yalnız TEST):** anon anahtarıyla **`GET`/`POST`/`PATCH`/`DELETE`** denemeleri…"*

L414'teki "hepsi" ifadesi ile L453'teki `POST/PATCH/DELETE` **aynı başlığın altında** çelişir. Okuyucu L414'e güvenip A7–A12'yi "salt okunur" sayarsa **veri kaybı** riski doğar.

### 5.2 R4 — arşiv kuralının eksik ayağı

EK-A L414: *"Çıktı `test/pg-sonuc-<tarih>.csv` olarak arşivlenir (anahtar/parola yazılmaz)."*
→ Kural **anahtar/parola** için var, **kiracı kodu** için **yok**. Üstelik `.gitignore` yalnız `_*.csv` desenini kapsıyor; `pg-sonuc-*.csv` **ignore edilmiyor**. Bugünkü arşiv (`pg-sonuc-20261118-1235.csv`) **şans eseri** kiracı kodu içermiyor (tarama: 0 eşleşme) ve git'te **izlenmiyor** (`??`) — yani **henüz sızıntı yok**, ama **koruma da yok**.

---

## 6. A7–A12 — canlı uygulama testleri (SQL değil)

EK-A L453–454 bu altı maddeyi **tek paragrafta** tarif eder; **somut istek tanımı yoktur** (yol, başlık, gövde, beklenen gövde, kullanıcı/oda). Bu hâliyle **birebir çalıştırılamaz** ve **yeniden üretilemez**.

### 6.1 Ortak değerlendirme

| Alan | Değerlendirme |
|---|---|
| **1. Amaç** | RLS + izin modelinin **canlı** davranışını ölçmek (katalog değil, gerçek `anon`/`authenticated` isteği) |
| **2. Okuduğu nesneler** | `public.isg_veri`, `isg_oda`, `isg_uyelik` — **PostgREST** üzerinden |
| **3. `SELECT` dışı işlem** | **VAR** — `POST` (INSERT), `PATCH` (UPDATE), `DELETE` (DELETE) |
| **4. Fonksiyon / yan etki** | Tetikleyiciler ve `guncelleme` alanı **çalışır**; blob modelinde **tek satırın tamamı** etkilenir |
| **5. DDL/DML/GRANT/REVOKE** | **DML var** (PostgREST üzerinden). DDL yok — ama DML yeterince yıkıcı |
| **6. TEST riski** | **YÜKSEK.** `isg_veri`'de **tek satır** tüm iş verisini taşır; yanlış `PATCH`/`DELETE` **geri dönüşsüz** kayıp demektir. Ayrıca **`anon` anahtarı** ve **proje adresi** gerekir → bu görevin sınırlarını (anahtar isteme / `.env.test` oluşturma) **doğrudan ihlal eder**. PROD'da çalıştırılması **kabul edilemez** |
| **7. Beklenen çıktı** | EK-A L454 özeti: anon → **401/403**; yabancı oda → **0 satır**; pasif üye → **0 satır**; `DELETE` → **403** |
| **8. Doğruladığı R22 testi** | A7 → T-24, T-30, T-37 · A8 → T-31 · A9 → T-25, T-27, T-29 · A10 → T-28, T-32 · A11 → T-27 · A12 → T-33, T-34 · tümü → **T-35** |
| **Karar** | ⛔ **Bu görevde çalıştırılmaz.** Ayrı onay + ayrı plan + **sentetik veri** + **yedek/geri alma** adımı zorunlu |

### 6.2 A9 ve A11 — neden "güvenli" sayılmadı
Her ikisi de `GET` ağırlıklı görünse de EK-A'da **fiil listesi verilmemiştir**; "senaryo" ifadesi `PATCH` içerebilir. **Kesinleştirilemediği için** bu raporda **güvenli işaretlenmedi** (görev şartı: *"gerçekten salt okunur olduğu kesinleştirilemiyorsa güvenli olarak işaretleme"*).

### 6.3 A7–A12 için ön koşullar (onay verilirse)
1. **Yalnız TEST** projesi; Studio başlığından **görsel** teyit + ayrı **yazılı onay**.
2. **Sentetik veri**: en az 2 oda, 2 kullanıcı (biri pasif), kurum uyuşmazlığı senaryosu.
3. **Geri alma**: tablo dökümü (`--data-only`) **önceden** alınır; `DELETE`/`PATCH` sonrası karşılaştırılır.
4. **Kimlik bilgisi** sohbete **yazılmaz**; yerel `.env.test` (gitignore'lu) veya makine ortam değişkeni.
5. **Sıra**: önce yıkıcı olmayan `GET` matrisi (A9, A11) → `POST` (A7) → en son `PATCH` (A10) ve `DELETE` (A8/A12).
6. Her istek için **fiil + yol + gövde + HTTP kodu + dönen satır sayısı** kaydedilir; **kiracı kodu maskelenir**.




---

## 7. Düzeltilmesi gereken sorgular (öneri)

> **Durum:** Aşağıdaki metinler **öneridir**; **hiçbiri çalıştırılmadı**, hiçbiri repodaki bir `.sql` dosyasına yazılmadı. Çalıştırma kararı kullanıcıya aittir.

### 7.1 Q-A0 — YENİ: nesne varlığı ön kontrolü (A1–A6'dan **önce**)

**Neden:** A2a/A2b/A3/Q-A6 **boş sonuç** döndürdüğünde "yok" ile "güvenli" ayırt edilemiyor. Bu blok, `to_regclass()` ile **hata vermeden** varlığı ölçer.

```sql
select 'public.isg_veri'      as nesne, to_regclass('public.isg_veri')      is not null as var
union all select 'public.isg_oda',        to_regclass('public.isg_oda')        is not null
union all select 'public.isg_uyelik',     to_regclass('public.isg_uyelik')     is not null
union all select 'public.isg_oda_sahip',  to_regclass('public.isg_oda_sahip')  is not null
union all select 'public.isg_oda_uyelik', to_regclass('public.isg_oda_uyelik') is not null
union all select 'auth.users',            to_regclass('auth.users')            is not null
order by 1;
```

**Salt okunur gerekçesi:** `to_regclass()` **immutable**, nesne yoksa `NULL` döner, **hata atmaz**, hiçbir şey yazmaz.

### 7.2 Q-A1′ — ortam teyidi (A1'in **yerine** değil, **yanına**)

**Neden:** Q-A1 ortamı kanıtlamıyor. Aşağıdaki blok **daha fazla bağlam** verir ama **yine tek başına yetmez**; asıl kontrol **Studio başlığındaki proje adı/ref'inin görsel teyidi**dir.

```sql
select current_database()                  as veritabani,
       current_user                        as oturum_rolu,
       session_user                        as baglanti_rolu,
       current_setting('server_version')   as sunucu_surumu,
       now()                               as sorgu_zamani;
```

> **Okuma kuralı:** `veritabani` ve `oturum_rolu` **her iki ortamda da aynı** çıkacaktır. Farklı çıkması **beklenmez**; aynı çıkması **TEST kanıtı değildir**.

### 7.3 Q-A3′ — tablo izinleri (`PUBLIC` dâhil, eksiksiz)

**Neden:** `role_table_grants` `PUBLIC` satırlarını atlar ve yalnız etkin rolleri gösterir (PG dok. 35.37). Aşağıdaki blok **ham ACL'i** (`relacl`, yoksa `acldefault`) `aclexplode()` ile çözer; `PUBLIC` ayrıca işaretlenir.

```sql
-- (1) Ham ACL dökümü — PUBLIC dâhil
select c.relname                                          as tablo,
       case when x.grantee = 0 then 'PUBLIC'
            else pg_get_userbyid(x.grantee) end            as yetkili,
       (x.grantee = 0)                                    as public_grant,
       x.privilege_type                                   as izin,
       x.is_grantable                                     as devredilebilir
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x
 where n.nspname = 'public'
   and c.relkind in ('r','p','v','m','f')
   and c.relname in ('isg_veri','isg_oda','isg_uyelik')
 order by 1, 2, 4;

-- (2) Etkin yetki matrisi (üyelik zinciri dâhil)
select r.rol as rol, p.priv as izin,
       has_table_privilege(r.rol, 'public.isg_veri', p.priv) as etkin_isg_veri,
       has_table_privilege(r.rol, 'public.isg_uyelik', p.priv) as etkin_isg_uyelik
  from (values ('anon'), ('authenticated'), ('service_role')) as r(rol)
 cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) as p(priv)
 order by 1, 2;
```

**Sınırlar (dürüstçe):**
- `has_table_privilege` **RLS'i hesaba katmaz** → "etkin = true" **satır görür** anlamına gelmez (`H-12-A` B-D2-01).
- (2) numaralı blok **`isg_veri`/`isg_uyelik` yoksa `42P01`** verir → **Q-A0 sonucu `true` olan tablolar için** çalıştırılmalıdır.
- Rol adları (`anon`, `authenticated`, `service_role`) Supabase'de **varsayılan olarak vardır**; yoksa blok hata verir (beklenmeyen durum).

### 7.4 Q-A4′ — fonksiyonlar (overload + `PUBLIC` kaynağı ayrık)

**Neden:** `proname` tek başına benzersiz değil; `proacl = NULL` ise `PUBLIC EXECUTE` var demektir.

```sql
select p.proname                                        as fonksiyon,
       pg_get_function_identity_arguments(p.oid)        as argumanlar,
       p.prosecdef                                      as security_definer,
       p.proconfig                                      as ayarlar,
       case when p.proacl is null
            then '(VARSAYILAN: PUBLIC EXECUTE)'
            else p.proacl::text end                     as acl,
       has_function_privilege('anon',          p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
       exists (select 1
                 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where a.grantee = 0 and a.privilege_type = 'EXECUTE')    as public_exec
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname like 'isg\_%'
 order by 1, 2;
```

> **Okuma kuralı:** Karar **`anon_exec` / `auth_exec` / `public_exec`** kolonlarından verilir; `acl` kolonu yalnız **kaynağı** gösterir.

### 7.5 Q-A5′ — varsayılan yetkiler (kod çözümlü)

**Neden:** Ham `aclitem[]` (`anon=X`) operatör tarafından yanlış okunuyor; `defaclnamespace = 0` ise `::regnamespace` ile anlamsız görünüyor.

```sql
select d.defaclrole::regrole                             as tanimlayan,
       case when d.defaclnamespace = 0
            then '(TÜM ŞEMALAR)'
            else d.defaclnamespace::regnamespace::text end as sema,
       case d.defaclobjtype
            when 'r' then 'tablo'  when 'S' then 'sequence'
            when 'f' then 'fonksiyon' when 'T' then 'tip'
            when 'n' then 'şema'   when 'L' then 'large object'
            else d.defaclobjtype::text end                as nesne_turu,
       case when a.grantee = 0 then 'PUBLIC'
            else pg_get_userbyid(a.grantee) end            as yetkili,
       a.privilege_type                                   as izin,
       a.is_grantable                                     as devredilebilir
  from pg_default_acl d
  left join lateral aclexplode(d.defaclacl) a on true
 order by 1, 2, 3, 4, 5;
```

> `left join lateral` sayesinde ACL'i **boş dizi** (`{}`) olan girdi de **tek satır** olarak görünür (`yetkili = NULL`) → "kayıt var, izin yok" ayırt edilebilir.

### 7.6 Q-A6′ — kiracı dağılımı (kod yazdırmadan)

**Neden:** Q-A6, kiracı izolasyonunun **tek sırrı** olan `oda` kodlarını düz metin yazıyor.

```sql
-- Sayım: kiracı kodu YAZDIRILMAZ
select count(*)                                                     as satir_sayisi,
       count(distinct oda)                                          as benzersiz_oda,
       count(*) filter (where oda is null or btrim(oda) = '')        as gecersiz_oda,
       sum(pg_column_size(veri))                                     as toplam_bayt
  from public.isg_veri;
```

**Alternatif (yalnız oda sayısı > 1 ise ve gerçekten gerekliyse)** — geri döndürülemez parmak izi:

```sql
select left(md5(oda), 8) as oda_parmak_izi, count(*) as satir
  from public.isg_veri
 group by 1
 order by 1;
```

> **Uyarı:** Kısa/tahmin edilebilir `oda` değerlerinde `md5` **sözlük saldırısıyla** çözülebilir. Tek kiracı varsa bu blok **hiç çalıştırılmamalıdır**; Q-A6′ (sayım) yeterlidir.

---

## 8. Kullanıcının manuel çalıştırması gereken sorgular (sıra)

**Ön koşul (Cline yapmaz, kullanıcı yapar):** Supabase Studio'da **TEST** projesini aç → **başlıktaki proje adı/ref'i görsel olarak teyit et** → SQL Editor.

| Sıra | Adım | Sorgu | Not |
|---|---|---|---|
| **0** | **Ortam teyidi** | *(SQL değil)* Studio başlığı + URL | **Zorunlu.** Q-A1 tek başına yetmez |
| **1** | Oturum bağlamı | **Q-A1′** | Yalnız kayıt amaçlı |
| **2** | Nesne varlığı | **Q-A0** | `false` olan tabloya bağlı adımlar **atlanır** |
| **3** | RLS bayrakları | **Q-A2a** | `true` beklenir |
| **4** | Politikalar | **Q-A2b** | `isg_veri_anon` görünmeli |
| **5** | Tablo izinleri | **Q-A3′** | `PUBLIC` kolonu **boş olmamalı** |
| **6** | Fonksiyonlar | **Q-A4′** | `anon_exec = false` beklenir |
| **7** | Varsayılan yetkiler | **Q-A5′** | `anon` satırı **görünürse** T-44 FAIL |
| **8** | Kiracı sayımı | **Q-A6′** | **Yalnız sayım**; kod/CSV yok |
| **—** | **A7–A12** | ⛔ **çalıştırılmaz** | Ayrı onay + ayrı plan (§6.3) |

**Kurallar:**
- **Tek tek** çalıştır: SQL Editor **yalnız son sonucu** gösterir (`PG-ORTAM-ONKONTROL.sql` L12–15).
- Her adımın çıktısını **kopyala**; **anahtar/parola/kiracı kodu yazma**.
- Arşiv dosyası adı: `test/pg-sonuc-<tarih>.csv` → **commit edilmemeli** (`.gitignore`'a `test/pg-sonuc-*.csv` eklenmesi **önerilir**; bu görevde **yapılmadı**).
- Beklenmeyen sonuç (ör. `isg_uyelik` yok) → **dur**, sonraki adıma geçme, R22 §6'daki `ENGEL` maddesini **açık** bırak.

---

## 9. R22 test eşleştirmesi

| R22 testi | Konu | Hangi EK-A maddesi ölçer | A1–A6 ile kapanır mı? |
|---|---|---|---|
| **T-24** | anon başka OSGB'yi okur mu | Q-A2b (`isg_veri_anon`), Q-A3′ (`anon` yetkileri), Q-A6′ (satır sayısı) | **Evet** (statik; canlı yarısı A7'ye bağlı) |
| **T-25** | Yetkisiz işyeri kaydı | **yok** (satır düzeyi ayrım yok) | **Hayır** — A9 gerekir |
| **T-26** | Başka uzmanın kaydını değiştirme | Q-A3′ (`anon` UPDATE), A7 | Kısmen |
| **T-27** | Müdür yalnız kendi kurumunu görür | **yok** | **Hayır** — A9/A11 gerekir |
| **T-28** | Kendi rolünü değiştirme | Q-A2b (`isg_uyelik` yazma politikası yok), Q-A3′ | **Evet** (statik) |
| **T-29** | İşyeri yöneticisi yatay erişim | **yok** | **Hayır** — A9 gerekir |
| **T-30** | `oda` manipülasyonu | Q-A2b, Q-A3′, Q-A6′, A7 | Kısmen |
| **T-31** | `isg_veri` DELETE | Q-A2b (DELETE politikası yok), Q-A3′ (`anon` DELETE izni) | **Evet** (statik; A8 canlı yarı) |
| **T-32** | Oda takası | Q-A2b (`USING`+`WITH CHECK`), A10 | Kısmen |
| **T-33** | `isg_uyelik` yazma | Q-A2b, Q-A3′ | **Evet** (statik) |
| **T-34** | `isg_oda` istemci erişimi | Q-A2a/Q-A2b (RLS açık, politika yok), Q-A3′ | **Evet** (statik) |
| **T-35** | RLS'in canlıda etkinliği | **Q-A2a** (asıl), Q-A2b | **Evet** — `relrowsecurity = true` **canlı** kanıttır |
| **T-37** | Tüm veri tek satırda | Q-A6′ (`satir_sayisi`, `toplam_bayt`), A7 | Kısmen |
| **T-42** | `SECURITY DEFINER` fonksiyonlar | Q-A4′ (`security_definer`, `ayarlar`) | **Evet** |
| **T-43** | `anon` EXECUTE | Q-A4′ (`anon_exec`, `public_exec`) | **Evet** |
| **T-44** | Varsayılan yetkiler | **Q-A5′** (asıl) | **Evet** |
| **T-45** | Açık bırakılmış tablo | Q-A2b + Q-A3′ + Q-A6′ | **Evet** |
| **T-46** | `isg_veri` DDL'inin repoda olmaması | **yok** (repo işi) | **Hayır** — DB sorusu değil |
| **T-47** | Migration uygulama kanıtı | **Q-A0** (nesne varlığı) | **Kısmen** — varlık kanıtı, sürüm kanıtı değil |

**Özet:** A1–A6 (+ Q-A0), R22'nin **ENGEL** kümesinden **T-24, T-31, T-35, T-42, T-43, T-44, T-45** maddelerini **statik/canlı** olarak kapatabilir. **T-25, T-27, T-29** **kapanmaz** — bunlar yalnız **A9/A11** (kimlik matrisi) ile ölçülebilir.

> **Yeni bulgu — D-K2-1:** `R22-A` §9/A0 kabul kriteri *"**T-24, T-31, T-35, T-43, T-27** maddeleri `ENGEL`den çıkar"* diyor. Ancak T-27 *"OSGB müdürü yalnız kendi kurumunu görür mü?"* sorusudur ve **`authenticated` istemci isteği** gerektirir; A1–A6'nın hiçbiri bunu ölçmez. Kriter **fazla iddialıdır**; T-27 için A9/A11 **zorunludur**.

---

## 10. Kabul kriterleri (bu inceleme raporu için)

| # | Kriter | Ölçüm | Durum |
|---|---|---|---|
| **KK-1** | 12 maddenin tamamı değerlendirildi | §3 matrisi = 12 satır | ✅ |
| **KK-2** | Her madde için 8 alan dolduruldu | §4 (6 madde) + §6 (6 madde) | ✅ |
| **KK-3** | "Salt okunur" iddiası **kanıtla** sınandı | §2 (K-A/K-B/K-C) + PG doküman referansları | ✅ |
| **KK-4** | Kesinleşmeyen madde güvenli işaretlenmedi | A9, A11 → "güvenli DEĞİL / tanımsız" | ✅ |
| **KK-5** | Riskli maddeler ayrı listelendi | §5 (R1–R7) | ✅ |
| **KK-6** | Düzeltilmesi gerekenler **çalıştırılabilir** SQL olarak verildi | §7 (Q-A0, Q-A1′, Q-A3′, Q-A4′, Q-A5′, Q-A6′) | ✅ |
| **KK-7** | Manuel çalıştırma sırası verildi | §8 tablosu | ✅ |
| **KK-8** | R22 test eşleştirmesi tamamlandı | §9 (19 test) | ✅ |
| **KK-9** | **Hiçbir SQL çalıştırılmadı**, hiçbir ortama bağlanılmadı | 0 komut / 0 bağlantı | ✅ |
| **KK-10** | **Başka dosya değişmedi** | Yalnız bu dosya oluşturuldu | ✅ |
| **KK-11** | Proje kimliği/anahtar **yazılmadı** | Belgede ref/URL/anahtar → 0 | ✅ |

---

## 11. Bu görevin sınırları ve açık kalan işler

### 11.1 Yapılanlar
- 12 maddenin tamamı **salt okunurluk** açısından sınıflandırıldı.
- **3 kanıt türü** (sözdizimi, fonksiyon envanteri, PG belgelenmiş davranışı) uygulandı.
- **7 risk** (R1–R7) ve **6 düzeltilmiş sorgu** (Q-A0, Q-A1′, Q-A3′, Q-A4′, Q-A5′, Q-A6′) üretildi.
- R22 test eşleştirmesi yapıldı; **1 yeni bulgu** (D-K2-1) kaydedildi.

### 11.2 Yapılmayanlar / açık kalanlar

| # | Açık iş | Neden yapılmadı |
|---|---|---|
| 1 | Hiçbir sorgu **çalıştırılmadı** | Görev sınırı: SQL çalıştırma yasak |
| 2 | `.env.test` / kimlik bilgisi | Görev sınırı |
| 3 | Düzeltilmiş sorguların **repoya** yazılması (ör. `test/R22-K2-SORGULAR.sql`) | Görev: *yalnız inceleme raporu* |
| 4 | **R22 / R22-A içinde düzeltme** (R6 belge hatası, D-K2-1) | Mevcut raporlar **değiştirilmedi**; karar kullanıcıya bırakıldı |
| 5 | `.gitignore`'a `test/pg-sonuc-*.csv` eklenmesi | Altyapı değişikliği; ayrı onay gerekir |
| 6 | A7–A12 **spec**'inin yazılması (yol/gövde/beklenen) | Yazma fiilleri içerir; ayrı plan |
| 7 | Canlı **doğrulama** (T-24, T-31, T-35, T-43, T-45) | Ortam yok |

### 11.3 Açıkça söylenmesi gereken

> **Sorguların tamamı "güvenli" olarak doğrulanamadı.**
> A1–A6 **salt okunurdur** (yazma/DDL yok) — bu **kesindir**. Ancak **A3 ve A4 güvenilir ölçüm aracı değildir** (yanlış negatif / yanlış okuma), **A6 kiracı sırrını açığa çıkarır**, **A1 ortam kanıtı değildir** ve **A7–A12 salt okunur değildir**. Bu nedenle EK-A, **olduğu gibi** "güvenle çalıştırılabilir salt okunur paket" sayılamaz; **§7'deki düzeltmelerle** sayılabilir.

---

## 12. Kullanıcı kararı bekleyen sorular

| # | Soru | Seçenekler | Öneri |
|---|---|---|---|
| **K2-1** | Düzeltilmiş sorgular ayrı bir `.sql` dosyasına yazılsın mı? | (a) Yalnız bu rapor (b) `test/R22-K2-SORGULAR.sql` | **(b)** — kopyala-yapıştır hatasını azaltır |
| **K2-2** | `.gitignore`'a `test/pg-sonuc-*.csv` eklensin mi? | (a) Evet (b) Hayır | **(a)** — kiracı kodu sızma yolunu kapatır |
| **K2-3** | R22 EK-A L414 cümlesi düzeltilsin mi? | (a) ERRATA (§14'e D-7) (b) Dokunulmasın | **(a)** — denetim izi bozulmadan |
| **K2-4** | Q-A6 çıktısı arşivlensin mi? | (a) Hiç arşivlenmesin (b) Yalnız sayım kolonları | **(b)** |
| **K2-5** | A7–A12 için ayrı plan yazılsın mı? | (a) Şimdi (b) TEST projesi hazır olunca | **(b)** |

---

**Son söz:** Bu belge bir **araç denetimidir**, güvenlik düzeltmesi değildir. R22'nin **CRITICAL** bulguları (B-01…B-04) **açık** kalmaya devam eder; hiçbir `ENGEL` maddesi bu raporla **kapanmış sayılmaz**.

