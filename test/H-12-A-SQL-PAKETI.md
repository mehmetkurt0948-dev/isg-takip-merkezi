# H.12-A SQL PAKETİ — MEVCUT SORGULARIN KONTROLLÜ ARŞİVİ

> **DURUM: ÇALIŞTIRILMADI — BAĞIMSIZ KABUL BEKLİYOR**
>
> Bu dosya bir **arşiv**tir. İçindeki SQL metinleri başka dosyalardan **birebir**
> kopyalanmıştır; hiçbiri düzeltilmemiş, birleştirilmemiş, yeniden yazılmamış ve
> **çalıştırılmamıştır**. Hiçbir Supabase/PostgreSQL bağlantısı kurulmamıştır.
> SQL metninin burada bulunması, o sorgunun çalıştırıldığı veya doğrulandığı
> anlamına **gelmez**. Hiçbir bloğa "çalıştırılabilir onaylı" statüsü verilmemiştir.

---

## 1. Belge kimliği ve sürüm

| Alan | Değer |
|---|---|
| Belge adı | H.12-A SQL Paketi — Mevcut Sorguların Kontrollü Arşivi |
| Görev kimliği | **H.12-A-R5** |
| Sürüm | **1.0** |
| Tarih | 23.11.2026 |
| Önceki adım | **H.12-A-R4** (statik denetim raporu; hüküm: KOŞULLU RET) |
| Belge türü | Arşiv (salt metin) — üretim SQL'i değildir, migration değildir |
| Kapsam | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` + `test/PG-ORTAM-ONKONTROL.sql` kaynaklı **mevcut** SQL blokları |
| Arşivlenen blok sayısı | **23** (D-2: 11 · PG-ORTAM: 12) |
| Durum | **ÇALIŞTIRILMADI** · bağımsız kabul bekliyor |
| Kodlama | UTF-8, BOM yok |
| Bağlı açık işler | R3/R4 kapsamındaki `B-1`, `B-2`, `K8.3`, `K9` metinleri **repoda yok** (§7) |

**Sürüm geçmişi**

| Sürüm | Tarih | Değişiklik |
|---|---|---|
| 1.0 | 23.11.2026 | İlk arşiv. Yalnız kaynakta metni doğrulanan 23 blok aktarıldı. Yeni SQL üretilmedi. |

---

## 2. Amaç ve kapsam

**Amaç:** H.12-A-R4 raporunda kaynak metni bulunduğu doğrulanan mevcut SQL
sorgularını, kaynak dosya ve satır aralıklarıyla birlikte tek bir denetlenebilir
dosyada toplamak. Amaç yeni sorgu üretmek değil, var olan metni **değiştirmeden**
kalıcılaştırmaktır.

**Kapsam içi**

- `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` içindeki 11 SQL bloğu:
  T-1a, T-1b, §5.1, T-2a, T-2b, T-3a, T-3b, T-4a, T-4b/1, T-4b/2, T-5.
- `test/PG-ORTAM-ONKONTROL.sql` içindeki **Bölüm 1–11** arasındaki 12 canlı
  `select` ifadesi.
- Bu blokların kaynakta belgelenmiş amaç, bağımlılık, sıfır satır / NULL
  yorumlama sınırı ve bilinen risk bilgileri.

**Kapsam dışı (bilinçli)**

- R3/R4 raporlarında **üretilmiş fakat kaynak dosyada bulunmayan** sorgular:
  `Q0`, `K1`–`K12`, `E1`–`E6`, `B-1`, `B-2`, `K8.3`, `K9` → **arşive eklenmedi,
  yeniden üretilmedi**.
- `PG-ORTAM-ONKONTROL.sql` Bölüm **12.1–12.6** yorum satırlarındaki sorgular →
  çalıştırılabilir blok olarak **aktarılmadı** (§7'de kayıt olarak listelendi).
- R4'te kapsam dışı sayılan diğer belgelerdeki SQL'ler
  (`GERCEK-PG-TEST-PLANI.md`, `H-9-…`, `PLAN-R4-SUPABASE.md` vb.).
- `E4.1` / `E4.2` için **ayrı SQL üretimi** (E4.1 T-1a, E4.2 kısmen T-2b ile
  temsil edilir; iki metin de **olduğu gibi** korundu).
- SQL çalıştırma, veritabanı bağlantısı, migration tasarımı/uygulaması.

---

## 3. Kullanıcı onayı ve işlem sınırı

**Onaylanan tek işlem:** `test/H-12-A-SQL-PAKETI.md` dosyasının oluşturulması ve
kaynak metni gerçekten mevcut olan SQL bloklarının bu dosyaya aktarılması.

**Yapılan:** 1 dosya oluşturuldu (bu dosya). Kaynak dosyalar **değiştirilmedi**.

**Yapılmayanlar (kesin sınır):**

| Yasak işlem | Bu görevde |
|---|---|
| Mevcut kaynak dosyaları değiştirme | **0** |
| SQL metinlerini düzeltme / yeniden yazma / birleştirme / optimize etme | **0** |
| Eksik sorgu üretme veya PostgreSQL bilgisiyle tamamlama | **0** |
| SQL çalıştırma | **0** |
| Supabase / PostgreSQL bağlantısı | **0** |
| Veritabanında işlem | **0** |
| Migration oluşturma veya uygulama | **0** |
| Başka dosya oluşturma / değiştirme / silme | **0** |
| Git / commit / push / merge / branch / deploy | **0** |
| Build / npm / test komutu | **0** |

---

## 4. SQL bloklarının envanteri

**Toplam: 23 blok** — D-2 kaynaklı 11, PG-ORTAM kaynaklı 12.
Satır aralıkları **kaynak dosyanın 23.11.2026 tarihli hâline** göredir; dosya
değişirse kayar (§8 / R-14).

### 4.1 `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` (1.294 satır)

| # | Kimlik | Blok | SQL çiti | SQL gövdesi | İlk token | Statü |
|---|---|---|---|---|---|---|
| 1 | B-D2-01 | §4 T-1a — tablo düzeyi ACL + etkin yetki | L137–199 | L138–198 | `with` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 2 | B-D2-02 | §5 T-1b — sütun düzeyi ACL | L223–247 | L224–246 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 3 | B-D2-03 | §5.1 üyelik zinciri (birinci seviye) | L262–269 | L263–268 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 4 | B-D2-04 | §6 T-2a — fonksiyon ACL + etkin EXECUTE | L305–360 | L306–359 | `with` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 5 | B-D2-05 | §7 T-2b — `pg_default_acl` (yalnız fonksiyon) | L395–411 | L396–410 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 6 | B-D2-06 | §8 T-3a — sütun envanteri (`pg_attribute`) | L469–494 | L470–493 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 7 | B-D2-07 | §9 T-3b — düşürülmüş sütun sayımı | L519–535 | L520–534 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 8 | B-D2-08 | §10 T-4a — `auth.users` erişim kapısı | L578–618 | L579–617 | `with` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 9 | B-D2-09 | §11 T-4b/1 — yalnız toplam sayım | L651–655 | L652–654 | `--` (yorum) + `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · KOŞULLU · ÇALIŞTIRILMADI |
| 10 | B-D2-10 | §11 T-4b/2 — koşullu sayım | L657–663 | L658–662 | `--` (yorum) + `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · KOŞULLU · ÇALIŞTIRILMADI |
| 11 | B-D2-11 | §12 T-5 — nesne varlığı (`to_regclass`) | L710–741 | L711–740 | `with` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |

> Blok 1, 4, 8 ve 11 kaynakta `with` ile başlar; hepsi tek bir `select` ifadesine
> bağlanır ve tek ifade içerir. Blok 11'deki **ikinci noktalı virgül** ifade
> ayırıcı değildir: `'DDL repoda yok; elle kurulum karari yazili degil'` **dize
> sabitinin içindedir** (kaynak §19.1, satır 983–986).

### 4.2 `test/PG-ORTAM-ONKONTROL.sql` (324 satır)

| # | Kimlik | Bölüm | SQL satırları | İlk token | Statü |
|---|---|---|---|---|---|
| 1 | B-PG-01 | BÖLÜM 1 — sürüm ve oturum | L35–40 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 2 | B-PG-02 | BÖLÜM 2 — şemalar | L47–52 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 3 | B-PG-03 | BÖLÜM 3 — nesne varlığı | L70–82 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 4 | B-PG-04 | BÖLÜM 4 — kolonlar | L95–109 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 5 | B-PG-05 | BÖLÜM 5 — kısıtlar | L121–132 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 6 | B-PG-06 | BÖLÜM 6 — indeksler | L138–145 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 7 | B-PG-07 | BÖLÜM 7 — RLS durumu | L150–159 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 8 | B-PG-08 | BÖLÜM 8 — politikalar | L173–183 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 9 | B-PG-09 | BÖLÜM 9 — fonksiyonlar | L189–205 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 10 | B-PG-10 | BÖLÜM 10 — tablo izinleri | L215–222 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 11 | B-PG-11 | BÖLÜM 11 — yaklaşık sayımlar | L228–238 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |
| 12 | B-PG-12 | BÖLÜM 11 — `auth.users` sayımı | L242–245 | `select` | KAYNAKTA MEVCUT — ARŞİVLENDİ · ÇALIŞTIRILMADI |

> Bölüm başlık/yorum satırları (ör. L34, L42–46, L54–69, L84–94, L111–120,
> L134–137, L147–149, L161–172, L185–188, L207–214, L224–227, L240–241) SQL
> ifadesi **değildir**; arşive metin olarak alınmadı. Yalnız §6'da risk/bağlam
> notu olarak referans verildi.

---

## 5. D-2 kaynaklı SQL blokları (11 blok)

**Kaynak dosya:** `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md`
**Kaynak başlığı:** "TASLAK — ONAYLANMADI — ÇALIŞTIRILMADI" (satır 1)
**Aktarım kuralı:** SQL çitlerinin içeriği **karakter karakter** alındı. Kaynak
metne müdahale edilmedi; kaynakta var olan yazım (ASCII dize sabitleri, küçük
harf SQL, girinti) **korundu**.

---

### 5.1 B-D2-01 — §4 T-1a: tablo düzeyi ACL ve etkin yetki

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-01` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L137–199** (SQL çiti dâhil) · SQL gövdesi **L138–198** |
| **Kaynak başlık** | `## 4. T-1a — Tablo düzeyi ACL ve etkin yetki` (L101) |
| **Belgelenmiş amaç** | Hedef tablolar için *ACL kaynağını* (`relacl` / `acldefault`) ve *etkin yetkiyi* (`has_table_privilege`) **ayrı kolonlarda** göstermek; `PUBLIC` (grantee = OID 0) girdisini görünür kılmak; rol yoksa `NULL` üretmek (L103–105). |
| **Gerekli nesneler / bağımlılıklar** | `pg_class`, `pg_namespace`, `pg_roles`, `pg_auth_members`, `aclexplode()`, `acldefault()`, `has_table_privilege()`, `pg_get_userbyid()`. Hedef nesneler: `public.isg_veri`, `public.isg_oda`, `public.isg_uyelik`, `public.isg_oda_sahip`, `public.isg_oda_uyelik`, `auth.users`. Katalog okuma yetkisi yeterlidir; veri okumaz (L107–108). |
| **Sıfır satır / NULL sınırı** | Kaynak L115–124: `acl_ontanimli = true` → `relacl` NULL, yalnız sahip varsayılanı geçerli. `acl_dokumu IS NULL` → `aclexplode` boş = "kayıt yok"; **"yetki yok" değildir**. `etkin_* IS NULL` **ve** `rol_var = false` → **rol yok**, `false` diye okunmamalı. Boş sonuç kümesi **güvenli erişim kanıtı değildir**; önce T-5 ile nesnenin varlığı doğrulanmalıdır. |
| **Bilinen teknik riskler** | `has_table_privilege` **RLS'i hesaba katmaz** (N-4). Süper kullanıcı oturumunda `etkin_*` daima `true` (L128). `dogrudan_uyelik` yalnız **doğrudan** üyeliktir; dolaylı zinciri kanıtlamaz (L131–132). `privilege_type` kümesi sürüme bağlı (PG17'de `MAINTAIN`) (L130). Sütun düzeyi yetkiler bu blokta **görünmez** → B-D2-02 ayrı değerlendirilir (R-6). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
with hedef as (
  select c.oid              as nesne_oid,
         n.nspname          as sema,
         c.relname          as nesne,
         c.relkind          as relkind,
         c.relowner         as sahip_oid,
         c.relacl           as relacl,
         (c.relacl is null) as acl_ontanimli
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'auth')
     and c.relkind in ('r', 'p', 'v', 'm', 'f')
     and c.relname in ('isg_veri', 'isg_oda', 'isg_uyelik',
                       'isg_oda_sahip', 'isg_oda_uyelik', 'users')
),
rol as (
  select v.ad as ad,
         (select r.oid from pg_roles r where r.rolname = v.ad) as rol_oid
    from (values ('anon'), ('authenticated'), ('service_role')) as v(ad)
)
select h.sema,
       h.nesne,
       h.relkind,
       case h.relkind
            when 'r' then 'tablo'
            when 'p' then 'partitioned tablo'
            when 'v' then 'view'
            when 'm' then 'materialized view'
            when 'f' then 'foreign table'
       end                                        as tur,
       pg_get_userbyid(h.sahip_oid)               as sahip,
       h.acl_ontanimli                            as acl_ontanimli,
       h.relacl::text                             as ham_relacl,
       ro.ad                                      as olculen_rol,
       (ro.rol_oid is not null)                   as rol_var,
       case when ro.rol_oid is null then null
            else has_table_privilege(ro.rol_oid, h.nesne_oid, 'SELECT') end as etkin_select,
       case when ro.rol_oid is null then null
            else has_table_privilege(ro.rol_oid, h.nesne_oid, 'INSERT') end as etkin_insert,
       case when ro.rol_oid is null then null
            else has_table_privilege(ro.rol_oid, h.nesne_oid, 'UPDATE') end as etkin_update,
       case when ro.rol_oid is null then null
            else has_table_privilege(ro.rol_oid, h.nesne_oid, 'DELETE') end as etkin_delete,
       case when ro.rol_oid is null then null
            else (select bool_or(x.grantee = ro.rol_oid)
                    from aclexplode(coalesce(h.relacl, acldefault('r', h.sahip_oid))) x
                   where x.privilege_type = 'SELECT') end   as dogrudan_select_girdisi,
       (select bool_or(x.grantee = 0)
          from aclexplode(coalesce(h.relacl, acldefault('r', h.sahip_oid))) x
         where x.privilege_type = 'SELECT')             as public_select_girdisi,
       (select count(*) from pg_auth_members m where m.member = ro.rol_oid) as dogrudan_uyelik,
       (select string_agg(
                 case when x.grantee = 0 then 'PUBLIC'
                      else pg_get_userbyid(x.grantee) end
                 || '=' || x.privilege_type
                 || case when x.is_grantable then '*' else '' end,
                 ', ' order by x.privilege_type, x.grantee)
          from aclexplode(coalesce(h.relacl, acldefault('r', h.sahip_oid))) x) as acl_dokumu
  from hedef h
 cross join rol ro
 order by h.sema, h.nesne, ro.ad;
```

> **Kaynak notu (B-18, L201–204):** `isg_veri` üzerinde `anon` yetkisinin bulunması
> **bilinen açık** tasarım durumudur; sorgu bunu FAIL veya "temiz" olarak
> sınıflandırmaz, yalnız ölçer. Boş `acl_dokumu` güvenli erişim kanıtı sayılmaz.

---

### 5.2 B-D2-02 — §5 T-1b: sütun düzeyi ACL envanteri

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-02` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L223–247** (SQL çiti dâhil) · SQL gövdesi **L224–246** |
| **Kaynak başlık** | `## 5. T-1b — Sütun düzeyi ACL envanteri (ayrı ifade)` (L206) |
| **Belgelenmiş amaç** | `attacl` girdilerini tablo düzeyi ACL'den **bağımsız** göstermek (L208). |
| **Gerekli nesneler / bağımlılıklar** | `pg_attribute`, `pg_class`, `pg_namespace`, `aclexplode()`, `pg_get_userbyid()`. T-1a ile **birleştirilmez**; iki çıktı toplanmaz (L210). |
| **Sıfır satır / NULL sınırı** | Kaynak L214–215: boş küme → sütun düzeyinde **hiç** açık yetki yok; bu **"erişim yok" değildir** (tablo düzeyi yetki ayrı katmandır). `a.attacl is not null` filtresi bilinçli istisnadır (kaynak §19.4 K-1). |
| **Bilinen teknik riskler** | Sütun düzeyi `SELECT(kolon)` verilmiş role `has_table_privilege(..., 'SELECT')` **false** döner → T-1a ile tek "etkin yetki" hükmünde **birleştirilemez** (L217–219). `attacl` NULL olan sütunlar **listelenmez**; çıktı tam sütun envanteri değildir. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select n.nspname      as sema,
       c.relname      as nesne,
       a.attnum       as sira,
       a.attname      as kolon,
       a.attacl::text as ham_attacl,
       (select string_agg(
                 case when x.grantee = 0 then 'PUBLIC'
                      else pg_get_userbyid(x.grantee) end
                 || '=' || x.privilege_type
                 || case when x.is_grantable then '*' else '' end,
                 ', ' order by x.privilege_type, x.grantee)
          from aclexplode(a.attacl) x) as kolon_acl_dokumu
  from pg_attribute a
  join pg_class c     on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
 where a.attacl is not null
   and a.attnum > 0
   and not a.attisdropped
   and c.relkind in ('r', 'p', 'v', 'm', 'f')
   and ( (n.nspname = 'public' and c.relname in ('isg_veri', 'isg_oda', 'isg_uyelik',
                                                 'isg_oda_sahip', 'isg_oda_uyelik'))
         or (n.nspname = 'auth' and c.relname = 'users') )
 order by 1, 2, 3;
```

---

### 5.3 B-D2-03 — §5.1: üyelik zinciri (birinci seviye)

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-03` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L262–269** (SQL çiti dâhil) · SQL gövdesi **L263–268** |
| **Kaynak başlık** | `## 5.1 Üyelik zinciri (T-1a'yı tamamlayan ayrı ifade)` (L249) |
| **Belgelenmiş amaç** | `dogrudan_uyelik` yalnız doğrudan üyelikleri sayar; `has_table_privilege` **mirası içerir**, `aclexplode` **içermez**. Farkı görünür kılmak (L251–253). |
| **Gerekli nesneler / bağımlılıklar** | `pg_auth_members`, `pg_roles`, `regrole` tip dönüşümü. Yalnız `anon` üyeliği sorgulanır (L260). |
| **Sıfır satır / NULL sınırı** | Boş küme → `anon` rolü **hiçbir role üye değil** (en azından birinci seviyede). Bu, "yetki yok" hükmü **değildir**; yalnız miras kanalının kapalı olduğunu gösterir. `anon` rolü yoksa alt sorgu NULL döner ve sonuç **boş küme** olur — "üyelik yok" ile ayırt edilemez (kaynak §13 Durum 4). |
| **Bilinen teknik riskler** | **Yalnız birinci seviye** üyelik; çok seviyeli zincir için `with recursive` gerekir (kapsam dışı, L255–258). `inherit_option` / `set_option` kolonları **PG16+** olduğu için kullanılmadı → PG15'te de çalışır, ancak PG16+ semantiği ölçülmez. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select m.member::regrole::text as uye_rol,
       m.roleid::regrole::text as ust_rol,
       m.admin_option          as admin_option
  from pg_auth_members m
 where m.member = (select r.oid from pg_roles r where r.rolname = 'anon')
 order by 2;
```

---

### 5.4 B-D2-04 — §6 T-2a: fonksiyon düzeyi ACL, overload ayrımı, etkin EXECUTE

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-04` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L305–360** (SQL çiti dâhil) · SQL gövdesi **L306–359** |
| **Kaynak başlık** | `## 6. T-2a — Fonksiyon düzeyi ACL, overload ayrımı ve etkin EXECUTE` (L271) |
| **Belgelenmiş amaç** | `proacl`'i **ham metin** olarak göstermek, overload'ları `pg_get_function_identity_arguments()` ile ayrıştırmak, PUBLIC (OID 0) varsayılan EXECUTE'ını doğrudan `anon` girdisinden **ayırmak** (L273–275). |
| **Gerekli nesneler / bağımlılıklar** | `pg_proc`, `pg_namespace`, `pg_roles`, `pg_auth_members`, `aclexplode()`, `acldefault('f', owner)`, `has_function_privilege()`, `pg_get_function_identity_arguments()`. Hedef adlar **repodaki altı fonksiyondan** alınmıştır: `isg_uye`, `isg_uye_yazar`, `isg_rol_normalize`, `isg_rol_kanonik`, `isg_rol_yazar`, `isg_rol_taniyor` (L302–303). Fonksiyon yoksa satır gelmez, hata vermez (L277–278). |
| **Sıfır satır / NULL sınırı** | Kaynak L285–293: `acl_ontanimli = true` → `proacl` NULL → `acldefault('f', owner)` geçerli: sahip + **PUBLIC** EXECUTE; yani `public_execute_girdisi = true` **beklenen** durumdur, tek başına "sızıntı" değildir, ama `anon`'un EXECUTE edebilmesi için **yeterlidir**. `acl_dokumu IS NULL` → kayıt yok. `etkin_execute IS NULL` + `rol_var = false` → **rol yok**, `false` değildir. `dogrudan_execute_girdisi = false` **ama** `etkin_execute = true` → yetki PUBLIC veya **üyelik zinciri** üzerinden gelir; ikisi ayrı raporlanmalıdır. |
| **Bilinen teknik riskler** | `has_function_privilege` yalnız **EXECUTE** sorar; `SECURITY DEFINER` gövdesinin ne yaptığını **kanıtlamaz** (L296–297). `acldefault('f', owner)` PUBLIC EXECUTE'ı **daima** içerir → "PUBLIC girdisi var" hükmü tek başına anomali değildir (L298–299). `pg_default_acl` bu bloğun **kapsamı dışındadır** → B-D2-05 (L300). `prokind = 'f'` filtresi prosedür/aggregate/window fonksiyonlarını **dışlar** (kaynak §19.4 K-2). **Sütun/tablo** varsayılan ACL'leri kapsam dışı (R-7). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
with hedef as (
  select p.oid                                          as fonk_oid,
         n.nspname                                      as sema,
         p.proname                                      as ad,
         pg_get_function_identity_arguments(p.oid)      as argumanlar,
         p.prokind                                      as prokind,
         p.prosecdef                                    as security_definer,
         p.proowner                                     as sahip_oid,
         p.proacl                                       as proacl,
         (p.proacl is null)                             as acl_ontanimli
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prokind = 'f'
     and p.proname in ('isg_uye', 'isg_uye_yazar',
                       'isg_rol_normalize', 'isg_rol_kanonik',
                       'isg_rol_yazar', 'isg_rol_taniyor')
),
rol as (
  select v.ad as ad,
         (select r.oid from pg_roles r where r.rolname = v.ad) as rol_oid
    from (values ('anon'), ('authenticated'), ('service_role')) as v(ad)
)
select h.sema,
       h.ad,
       h.argumanlar,
       count(*) over (partition by h.ad)                  as ayni_ad_fonksiyon,
       h.prokind,
       h.security_definer,
       pg_get_userbyid(h.sahip_oid)                       as sahip,
       h.acl_ontanimli,
       h.proacl::text                                     as ham_proacl,
       ro.ad                                              as olculen_rol,
       (ro.rol_oid is not null)                           as rol_var,
       case when ro.rol_oid is null then null
            else has_function_privilege(ro.rol_oid, h.fonk_oid, 'EXECUTE') end as etkin_execute,
       case when ro.rol_oid is null then null
            else (select bool_or(x.grantee = ro.rol_oid)
                    from aclexplode(coalesce(h.proacl, acldefault('f', h.sahip_oid))) x
                   where x.privilege_type = 'EXECUTE') end as dogrudan_execute_girdisi,
       (select bool_or(x.grantee = 0)
          from aclexplode(coalesce(h.proacl, acldefault('f', h.sahip_oid))) x
         where x.privilege_type = 'EXECUTE')               as public_execute_girdisi,
       (select count(*) from pg_auth_members m where m.member = ro.rol_oid) as dogrudan_uyelik,
       (select string_agg(
                 case when x.grantee = 0 then 'PUBLIC'
                      else pg_get_userbyid(x.grantee) end
                 || '=' || x.privilege_type
                 || case when x.is_grantable then '*' else '' end,
                 ', ' order by x.privilege_type, x.grantee)
          from aclexplode(coalesce(h.proacl, acldefault('f', h.sahip_oid))) x) as acl_dokumu
  from hedef h
 cross join rol ro
 order by h.ad, h.argumanlar, ro.ad;
```

---

### 5.5 B-D2-05 — §7 T-2b: `pg_default_acl` (yalnız fonksiyon varsayılanları)

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-05` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L395–411** (SQL çiti dâhil) · SQL gövdesi **L396–410** |
| **Kaynak başlık** | `## 7. T-2b — pg_default_acl (yalnız fonksiyon varsayılanları)` (L362) |
| **Belgelenmiş amaç** | Yeni oluşturulacak fonksiyonlara **otomatik** verilen EXECUTE'ın kaynağını göstermek; `20261113` satır 10'daki "pg_default_acl: postgres / public / function" iddiasını **ölçmek** (L364–366). |
| **Gerekli nesneler / bağımlılıklar** | `pg_default_acl`, `pg_namespace`, `aclexplode()`, `pg_get_userbyid()`. `left join lateral` kullanılır. Katalog okuma yeterlidir. |
| **Sıfır satır / NULL sınırı** | Kaynak L374–383: boş küme → varsayılan ACL kaydı yok; PostgreSQL **gömülü** varsayılanı geçerli (yeni fonksiyona PUBLIC EXECUTE) → "temiz" anlamına **gelmez**. `sema = '(TÜM ŞEMALAR)'` → `defaclnamespace = 0`, tüm şemalar için geçerli. `yetkili IS NULL` → `aclexplode` satır üretmedi; `left join lateral` nedeniyle tek satır NULL'larla gelir. `defaclrole` gösterilmeden tablo yorumlanamaz. |
| **Bilinen teknik riskler** | `pg_default_acl` yalnız **gelecekteki** nesneleri etkiler; mevcut ACL'i **değiştirmez** → mevcut durum için B-D2-04 zorunludur (L386–387). `defaclobjtype = 'f'` filtresi **tablo ve sequence varsayılanlarını bilinçli olarak dışlar** (L388–391) → tablo/sequence varsayılan ACL'leri **hiçbir blokta ölçülmüyor** (R-7). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select pg_get_userbyid(d.defaclrole)                       as tanimlayan_rol,
       case when d.defaclnamespace = 0 then '(TÜM ŞEMALAR)'
            else n.nspname end                             as sema,
       d.defaclobjtype                                     as nesne_turu,
       case when a.grantee = 0 then 'PUBLIC'
            else pg_get_userbyid(a.grantee) end            as yetkili,
       a.privilege_type                                    as izin,
       a.is_grantable                                      as devredilebilir,
       d.defaclacl::text                                   as ham_defaclacl
  from pg_default_acl d
  left join pg_namespace n on n.oid = d.defaclnamespace
  left join lateral aclexplode(d.defaclacl) a on true
 where d.defaclobjtype = 'f'
   and (d.defaclnamespace = 0 or n.nspname = 'public')
 order by 1, 2, 4, 5;
```

---

### 5.6 B-D2-06 — §8 T-3a: sütun envanteri (`pg_attribute` tabanlı)

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-06` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L469–494** (SQL çiti dâhil) · SQL gövdesi **L470–493** |
| **Kaynak başlık** | `## 8. T-3a — Sütun envanteri (pg_attribute tabanlı)` (L433) |
| **Belgelenmiş amaç** | `information_schema.columns`'ın **yetki kapılı** davranışını aşmak: o görünüm yalnız oturum rolünün erişebildiği tabloların sütunlarını gösterir; yetki yoksa sütunlar **sessizce kaybolur** ve "şema eksik" gibi yanlış okunur. `pg_attribute` böyle bir filtre uygulamaz (L435–438). |
| **Gerekli nesneler / bağımlılıklar** | `pg_attribute`, `pg_class`, `pg_namespace`, `pg_type`, `pg_attrdef` (`left join`), `format_type()`, `pg_get_expr()`. Kapsam **altı** nesneyle sınırlıdır (L465). Sütun değeri okumaz, yalnız meta veri döner (L440–441). |
| **Sıfır satır / NULL sınırı** | Kaynak L446–454: `varsayilan IS NULL` → sütunun **varsayılanı yok**; `left join pg_attrdef` sayesinde satır **kaybolmaz**. `relkind = 'p'` (partitioned ebeveyn) sütunları **vardır** ama veri tutmaz; çocuk partition'lar aynı sütunları **tekrar** listeler → **çift sayım** riski. `kolon_acl IS NULL` → sütun düzeyi açık yetki yok (tablo düzeyinden bağımsız). |
| **Bilinen teknik riskler** | `auth.users` sütun kümesi **Supabase sürümüne bağlıdır**; sabit "beklenen sütun listesi" oluşturulmadı ve oluşturulmamalıdır (L457–459). `auth` satırları rapora **yapıştırılmamalı** (L460–462). View sütunlarının `atttypid`'i görünüm tanımına göredir, `pg_attrdef` genelde boştur (L463–464). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select n.nspname                                as sema,
       c.relname                                as nesne,
       c.relkind                                as relkind,
       a.attnum                                 as sira,
       a.attname                                as kolon,
       format_type(a.atttypid, a.atttypmod)     as veri_tipi,
       a.attnotnull                             as not_null,
       pg_get_expr(ad.adbin, ad.adrelid)        as varsayilan,
       a.attidentity                            as identity,
       a.attgenerated                           as generated,
       a.attacl::text                           as kolon_acl
  from pg_attribute a
  join pg_class c     on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_type t      on t.oid = a.atttypid
  left join pg_attrdef ad on ad.adrelid = a.attrelid
                         and ad.adnum   = a.attnum
 where a.attnum > 0
   and not a.attisdropped
   and c.relkind in ('r', 'p', 'v', 'm', 'f')
   and ( (n.nspname = 'public' and c.relname in ('isg_veri', 'isg_oda', 'isg_uyelik',
                                                 'isg_oda_sahip', 'isg_oda_uyelik'))
         or (n.nspname = 'auth' and c.relname = 'users') )
 order by n.nspname, c.relname, a.attnum;
```

> Kaynak notu (L496–498): `pg_type t` join'i `format_type` ile tutarlı tip çözümü
> için bırakılmıştır; `t.typname` bilinçli olarak seçilmemiştir. Join'in
> kaldırılması sorguyu bozmaz.

---

### 5.7 B-D2-07 — §9 T-3b: düşürülmüş sütun sayımı

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-07` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L519–535** (SQL çiti dâhil) · SQL gövdesi **L520–534** |
| **Kaynak başlık** | `## 9. T-3b — Düşürülmüş sütun sayımı` (L500) |
| **Belgelenmiş amaç** | `attisdropped = true` sütunları **ayrı** saymak. Düşürülmüş sütunlar `pg_attribute`'da kalır (`attnum > 0`), bu yüzden T-3a'da **görünmez** ama sayımlarda karışıklık yaratır; `information_schema` bunları **hiç** göstermez (L502–504). |
| **Gerekli nesneler / bağımlılıklar** | `pg_attribute`, `pg_class`, `pg_namespace`. T-3a ile aynı kapsam, **ayrı ifade** (L506). |
| **Sıfır satır / NULL sınırı** | Kaynak L510–511: nesne yoksa satır gelmez. `dusurulmus_sutun = 0` → hiç düşürme yapılmamış (temiz şema geçmişi). |
| **Bilinen teknik riskler** | Düşürülmüş sütunun **adı** PostgreSQL'de boşaltılır (`attname` = `........pg.dropped.N........`); ad üzerinden geçmiş **okunamaz** — bilinçli PG davranışıdır (L513–515). `a.attnum > 0` filtresi nedeniyle sistem sütunları sayılmaz. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select n.nspname                                              as sema,
       c.relname                                              as nesne,
       count(*) filter (where a.attnum > 0 and not a.attisdropped) as canli_sutun,
       count(*) filter (where a.attisdropped)                  as dusurulmus_sutun,
       max(a.attnum)                                           as max_attnum
  from pg_attribute a
  join pg_class c     on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('r', 'p', 'v', 'm', 'f')
   and a.attnum > 0
   and ( (n.nspname = 'public' and c.relname in ('isg_veri', 'isg_oda', 'isg_uyelik',
                                                 'isg_oda_sahip', 'isg_oda_uyelik'))
         or (n.nspname = 'auth' and c.relname = 'users') )
 group by n.nspname, c.relname
 order by 1, 2;
```

---

### 5.8 B-D2-08 — §10 T-4a: `auth.users` erişim kapısı (ölçüm, sayım değil)

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-08` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L578–618** (SQL çiti dâhil) · SQL gövdesi **L579–617** |
| **Kaynak başlık** | `## 10. T-4a — auth.users erişim kapısı (ölçüm, sayım değil)` (L537) |
| **Belgelenmiş amaç** | Sayım yapmadan **önce** nesnenin varlığını, oturum rolünü, süper kullanıcı/BYPASSRLS durumunu ve SELECT yetkisini ölçmek; böylece yetkisiz `count(*)` hatası (`42501`) **gizlenmez**, önceden **görülür** (L539–541). |
| **Gerekli nesneler / bağımlılıklar** | `to_regclass('auth.users')`, `pg_class`, `pg_roles`, `has_table_privilege()`, `pg_get_userbyid()`. **Veri okumaz**, yalnız `reltuples` **tahminini** gösterir (L543–544). |
| **Sıfır satır / NULL sınırı** | Kaynak L551–564: `nesne_var = false` → nesne yok; bu **"0 kullanıcı" değildir**. `etkin_select_oturum IS NULL` → nesne yok, yetki hükmü verilemez. `etkin_select_oturum = false` → **yetki yok**, T-4b blokları **çalıştırılmamalı**. `anon_var = false` → **rol yok**, `false` değildir. `tahmini_satir = -1` → **istatistik hiç toplanmamış**, "boş tablo" değildir. `tahmini_satir = 0` → istatistik var ve 0 satır **görünüyor**; sayımla doğrulanmadan "sıfır kullanıcı" denmez. |
| **Bilinen teknik riskler** | **`postgres` oturum rolü gerçek istemci rolü değildir**: süper kullanıcı oturumunda `etkin_select_oturum` **daima true**'dur ve RLS **hiç** uygulanmaz; istemci erişimini **kanıtlamaz** (N-4) (L567–570). `reltuples` ANALYZE/VACUUM sonrası güncellenir; taze kurulumda `-1` (L571). `auth.users` Supabase iç nesnesidir, sütun kümesi sürüme bağlıdır (L572). Blok RLS politikası durumunu **ölçmez** (L573). Karar tablosu kaynak §10.1 (L620–628). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
with hedef as (
  select to_regclass('auth.users') as nesne_oid
),
nesne as (
  select c.oid, c.relkind, c.relowner, c.reltuples
    from pg_class c
   where c.oid = (select nesne_oid from hedef)
),
rol as (
  select (select r.oid from pg_roles r where r.rolname = 'anon')          as anon_oid,
         (select r.oid from pg_roles r where r.rolname = 'authenticated') as authenticated_oid
)
select (select nesne_oid from hedef) is not null                    as nesne_var,
       (select relkind from nesne)                                  as relkind,
       (select pg_get_userbyid(relowner) from nesne)                as sahip,
       current_user                                                 as oturum_rolu,
       session_user                                                 as oturum_kullanici,
       (select r.rolsuper     from pg_roles r where r.rolname = current_user) as oturum_superuser,
       (select r.rolbypassrls from pg_roles r where r.rolname = current_user) as oturum_bypassrls,
       case when (select nesne_oid from hedef) is null then null
            else has_table_privilege((select nesne_oid from hedef), 'SELECT') end
                                                                    as etkin_select_oturum,
       ((select anon_oid from rol) is not null)                     as anon_var,
       case when (select anon_oid from rol) is null then null
            when (select nesne_oid from hedef) is null then null
            else has_table_privilege((select anon_oid from rol),
                                     (select nesne_oid from hedef), 'SELECT') end
                                                                    as anon_etkin_select,
       ((select authenticated_oid from rol) is not null)            as authenticated_var,
       case when (select authenticated_oid from rol) is null then null
            when (select nesne_oid from hedef) is null then null
            else has_table_privilege((select authenticated_oid from rol),
                                     (select nesne_oid from hedef), 'SELECT') end
                                                                    as authenticated_etkin_select,
       (select reltuples::bigint from nesne)                        as tahmini_satir,
       case when (select reltuples::bigint from nesne) is null then 'nesne yok (tahmin uretilemez)'
            when (select reltuples::bigint from nesne) = -1 then 'istatistik yok (tahmin uretilmemis)'
            when (select reltuples::bigint from nesne) =  0 then 'istatistik var, 0 gorunuyor'
            else 'istatistik var' end                               as reltuples_durumu;
```

---

### 5.9 B-D2-09 — §11 T-4b/1: yalnız toplam sayım

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-09` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L651–655** (SQL çiti dâhil) · SQL gövdesi **L652–654** (L652 yorum satırı) |
| **Kaynak başlık** | `## 11. T-4b — Ayrı çalıştırılacak sayım (otomatik değil)` (L630) |
| **Belgelenmiş amaç** | PII içermeyen **toplam** sayı; e-posta adresi, UUID, kimlik **okunmaz** (L632). |
| **Gerekli nesneler / bağımlılıklar** | `auth.users`. **ZORUNLU ön koşul:** kaynak §10.1 tablosunda "T-4b çalışır" satırının sağlanmış olması (L634). Yetkisiz çalıştırma `42501` verir; bu **hata**, "kullanıcı yok" **değildir** (L635). |
| **Sıfır satır / NULL sınırı** | Kaynak L639–640: `toplam_kullanici = 0` → **gerçekten** sıfır satır (yalnız bu sorgu bunu kanıtlar). Sorgu hata verirse sonuç **yoktur** — 0 ile karıştırılmaz. |
| **Bilinen teknik riskler** | `count(*)` RLS'e tabidir; `authenticated` ile çalıştırılırsa **gördüğü** satırları sayar, tümünü değil (L643–644). Çalıştırma **elle**, ayrı, kullanıcı kararıyla; bu görevde **çalıştırılmadı** (L648–649). Blok **KOŞULLU**'dur. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `KOŞULLU` · `ÇALIŞTIRILMADI` |

```sql
-- T-4b/1 — yalnız toplam (sütun adı varsayımı içermez)
select count(*) as toplam_kullanici
  from auth.users;
```

---

### 5.10 B-D2-10 — §11 T-4b/2: koşullu sayım

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-10` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L657–663** (SQL çiti dâhil) · SQL gövdesi **L658–662** (L658–659 yorum satırı) |
| **Kaynak başlık** | `## 11. T-4b — Ayrı çalıştırılacak sayım (otomatik değil)` (L630) |
| **Belgelenmiş amaç** | Toplam kullanıcı + `email_confirmed_at` dolu olanların sayısı; PII okunmaz (L632, L637). |
| **Gerekli nesneler / bağımlılıklar** | `auth.users`, `auth.users.email_confirmed_at`. **İki ön koşul:** (1) §10.1 "T-4b çalışır" satırı; (2) `email_confirmed_at` sütununun **T-3a ile doğrulanmış** olması (L645–646). |
| **Sıfır satır / NULL sınırı** | `eposta_dogrulanmis = 0` → hiç doğrulanmış e-posta yok **veya** satır görünmüyor (RLS) — ikisi bu sorgudan ayırt **edilemez**. Sorgu hata verirse sonuç yoktur (L639–640). |
| **Bilinen teknik riskler** | Sütun yoksa `42703` (undefined column) alınır; doğrulanmadan çalıştırılmamalı (L645–646). Kaynak §19.4 K-5: iki bloğun **ayrı** tutulması bilinçlidir — tek blokta birleştirmek doğrulanmamış sütun varsayımı olurdu. Bu blok **KOŞULLU**'dur. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `KOŞULLU` · `ÇALIŞTIRILMADI` |

```sql
-- T-4b/2 — KOŞULLU: yalnız T-3a çıktısı email_confirmed_at sütununu
--           doğruladıysa çalıştırılır. Aksi hâlde 42703 hatası verir.
select count(*)                                                 as toplam_kullanici,
       count(*) filter (where u.email_confirmed_at is not null) as eposta_dogrulanmis
  from auth.users u;
```

---

### 5.11 B-D2-11 — §12 T-5: nesne varlığı (`to_regclass` tabanlı, `beklenti_tutuyor`)

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-D2-11` |
| **Kaynak dosya** | `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` |
| **Kaynak satır aralığı** | **L710–741** (SQL çiti dâhil) · SQL gövdesi **L711–740** |
| **Kaynak başlık** | `## 12. T-5 — Nesne varlığı (to_regclass tabanlı, beklenti_tutuyor)` (L665) |
| **Belgelenmiş amaç** | Beklenen nesnelerin **varlığını** ölçmek; varlığı **yetki** veya **migration tamamlanması** ile karıştırmamak (L667–668). |
| **Gerekli nesneler / bağımlılıklar** | `to_regclass()`, `pg_class`, `pg_get_userbyid()`. Hedefler: `public.isg_oda`, `public.isg_uyelik`, `public.isg_oda_sahip`, `public.isg_oda_uyelik`, `auth.users`, `public.isg_veri`. Veri okumaz (L670). |
| **Sıfır satır / NULL sınırı** | Kaynak L686–691: `mevcut = false` → nesne **yok**; bu "erişim yok" **değildir** (`to_regclass` yetki kontrolü yapmaz). `beklenti_tutuyor IS NULL` → `beklenen = 'BELIRSIZ'`; **hüküm verilmez** (bilinmeyen beklenen değer tahmin edilmedi). `sahip IS NULL` **ve** `mevcut = false` → nesne yok, sahip yok. |
| **Bilinen teknik riskler** | **Varlık kanıtı ≠ migration tamamlanma kanıtı** (L694–706). `supabase_migrations.schema_migrations` kaydı elle/SQL Editor uygulamalarında **bulunmayabilir**; yokluğu uygulanmadığının kanıtı değildir (L701–704). **Kaynak metin çelişkisi (R-5):** SQL içindeki `'DDL repoda yok; elle kurulum karari yazili degil'` sabiti (L717) ile `KURULUM-BULUT.md` §2'de (L52–58) bulunan CREATE TABLE ve D-2 §14'ün "resmî manuel kurulum kaynağı" kaydı **çelişir**. Çelişki **giderilmedi**; kaynak metin **değiştirilmedi** (kaynak §19.4 K-3). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
with hedef(ad, beklenen, kaynak) as (
  values ('public.isg_oda',       'VAR',      '20261111 bol.1 ODA SICILI (satir 76) + bol.5 INDEKSLER'),
         ('public.isg_uyelik',    'VAR',      '20261111 bol.2 UYELIK TABLOSU (satir 86) + bol.3 SUTUN ONARIMI'),
         ('public.isg_oda_sahip', 'VAR',      '20261110 bol.3 sahiplik tablosu (satir 44)'),
         ('public.isg_oda_uyelik','VAR',      '20261110 bol.4 uyelik tablosu (satir 58)'),
         ('auth.users',           'VAR',      'Supabase Auth cekirdek nesnesi'),
         ('public.isg_veri',      'BELIRSIZ', 'DDL repoda yok; elle kurulum karari yazili degil')
)
select h.ad                                              as nesne,
       h.beklenen                                        as beklenen,
       h.kaynak                                          as kaynak,
       (to_regclass(h.ad) is not null)                   as mevcut,
       c.relkind                                         as relkind,
       case c.relkind
            when 'r' then 'tablo'
            when 'p' then 'partitioned tablo'
            when 'v' then 'view'
            when 'm' then 'materialized view'
            when 'f' then 'foreign table'
            else null
       end                                               as tur,
       pg_get_userbyid(c.relowner)                       as sahip,
       case h.beklenen
            when 'VAR' then (to_regclass(h.ad) is not null)
            when 'YOK' then (to_regclass(h.ad) is null)
            else null
       end                                               as beklenti_tutuyor
  from hedef h
  left join pg_class c on c.oid = to_regclass(h.ad)
 order by 1;
```

> **Çelişki kaydı (R-5, giderilmedi):** Kaynak §14 (L800–812, L1133) ve
> `KURULUM-BULUT.md` L52–58, `isg_veri` DDL'inin **proje belgelerinde** bulunduğunu
> ve resmî manuel kurulum kaynağı sayıldığını kaydeder. Bu bloktaki `'DDL repoda
> yok…'` dize sabiti ise **eski** durumu yansıtır. Sabit **değiştirilmedi**;
> iki ifade **uzlaştırılmış gibi gösterilmemelidir**.

---

## 6. PG-ORTAM kaynaklı SQL blokları (12 sorgu)

**Kaynak dosya:** `test/PG-ORTAM-ONKONTROL.sql` (324 satır)
**Kaynak başlığı:** "İSG Takip Merkezi — B3-3 / GERÇEK PostgreSQL ÖN KONTROL BETİĞİ"
**Kaynak durum beyanı (L2):** dosya hiçbir ortamda çalıştırılmamıştır.
**Kapsam:** Bölüm **1–11** içindeki 12 canlı `select` ifadesi. Bölüm **12**
(12.1–12.6) **yorum satırıdır** ve çalıştırılabilir blok olarak **alınmadı** (§7).
**Kaynak kullanım notu (L10–19):** Supabase SQL Editor yalnız **son** sorgunun
sonuç kümesini gösterir; bölümler **tek tek** çalıştırılıp her çıktı kaydedilmelidir.
Hepsini birden çalıştırmak hata vermez, fakat Bölüm 1–10 çıktısı **görünmez**.
**Canlı proje yasağı (L21–22):** betik `<CANLI_PROJE_REF>` (canlı) projesinde
**çalıştırılmaz**.
**Yazma/DDL beyanı (L32):** dosyada yalnız `select` vardır; yazma/DDL/izin komutu
**bulunmaz**. Bu beyan **statik okumayla** doğrulanmıştır; **çalıştırmayla**
doğrulanmamıştır.

---

### 6.1 B-PG-01 — BÖLÜM 1: sürüm ve oturum

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-01` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L35–40** (bölüm yorumu L34) |
| **Kaynak bölüm** | `BÖLÜM 1) SÜRÜM VE OTURUM` |
| **Belgelenmiş amaç** | Ortamın kimliğini ve sunucu sürümünü kaydetmek; sonraki bölümlerin yorumu sürüme bağlı olduğu için (A-8) sürüm çapası sağlamak. Ayrıca canlı/test proje ayrımının **bağlam** kaydı (kaynak L10–22). |
| **Gerekli nesneler / bağımlılıklar** | `current_database()`, `current_user`, `current_setting()`, `version()`, `now()`. Nesne bağımlılığı **yok**; yetki gerektirmez (L12–13: boş projede de çalışır). |
| **Sıfır satır / NULL sınırı** | **Tek satır** döner; boş küme beklenmez. `current_user`/`session_user` `postgres` görünüyorsa bu **istemci rolü kanıtı değildir** (bkz. §8 / R-10). `now()` **sorgu anını** verir, kanıtın geçerlilik aralığını sınırlar. |
| **Bilinen teknik riskler** | Süper kullanıcı oturumunda alınan çıktı `anon`/`authenticated` erişimini **kanıtlamaz**. `current_database = postgres` değeri Supabase **Reference ID** kanıtı değildir. Sunucu sürümü (ör. 17.11) yalnız bu satırdan okunur; kaynakta sabitlenmemiştir. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select current_database()                    as veritabani,
       current_user                          as bagli_kullanici,
       current_setting('server_version')     as sunucu_surumu,
       current_setting('server_version_num') as sunucu_surum_no,
       version()                             as tam_surum,
       now()                                 as sorgu_zamani;
```

---

### 6.2 B-PG-02 — BÖLÜM 2: şemalar

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-02` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L47–52** (bölüm yorumu L42–46) |
| **Kaynak bölüm** | `BÖLÜM 2) ŞEMALAR` |
| **Belgelenmiş amaç** | Beklenen şema kümesini (`auth, extensions, graphql, graphql_public, information_schema, pg_catalog, pg_toast, public, realtime, storage, vault`) doğrulamak; `public` dışında iş şeması varsa görünür kılmak — migration'lar **yalnız `public`** varsayar (L43–46). |
| **Gerekli nesneler / bağımlılıklar** | `pg_namespace`, `pg_get_userbyid()`. Yetki gerektirmez. |
| **Sıfır satır / NULL sınırı** | Boş küme **beklenmez** (`public` her zaman vardır). `sahip` NULL görünmesi olağan değildir; görülürse katalog okuma kısıtı araştırılmalıdır. |
| **Bilinen teknik riskler** | `nspname not like 'pg\_%'` filtresi `pg_catalog`/`pg_toast` şemalarını **dışlar**; yani çıktı "tüm şemalar" listesi **değildir**. `information_schema` ayrıca dışlanır. Şema varlığı, o şemadaki **yetkileri** kanıtlamaz. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select n.nspname                     as sema,
       pg_get_userbyid(n.nspowner)   as sahip
  from pg_namespace n
 where n.nspname not like 'pg\_%'
   and n.nspname <> 'information_schema'
 order by n.nspname;
```

---

### 6.3 B-PG-03 — BÖLÜM 3: nesne varlığı

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-03` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L70–82** (bölüm yorumu L54–69) |
| **Kaynak bölüm** | `BÖLÜM 3) NESNE VARLIĞI` |
| **Belgelenmiş amaç** | Altı nesnenin varlığını `to_regclass` ile ölçmek. `mevcut = false` ise ilgili migration'ın ön koşulu **henüz karşılanmamıştır** (L55–64). `auth.users` yoksa **yanlış ortam** (L63). |
| **Gerekli nesneler / bağımlılıklar** | `to_regclass()`. Hedefler: `public.isg_veri`, `public.isg_oda`, `public.isg_uyelik`, `auth.users`, `public.isg_oda_sahip`, `public.isg_oda_uyelik`. Yetki gerektirmez; `to_regclass` **yetki kontrolü yapmaz**. |
| **Sıfır satır / NULL sınırı** | `regclass` NULL + `mevcut = false` → nesne **yok**. Bu, "erişim yok" **değildir**. `isg_veri` satırındaki `beklenen` sabiti `'YOK (elle kurulum — belge kararı bekliyor)'` **bilinçli olarak** böyle bırakılmıştır (L66–69): kurulum **kanıtlanmadı**, DDL migration'larda yok. |
| **Bilinen teknik riskler** | **R-5 çelişkisi:** `isg_veri` için "elle kurulum kararı belgede yok" ifadesi, `KURULUM-BULUT.md` §2 (L52–58) ve D-2 §14 K-1 kaydıyla **çelişir**; string sabiti bu görevde **değiştirilmedi**. Ayrıca `PLAN-R4-SUPABASE.md` §2.4 atfı **geçersizdir** (L57–58, L66). Varlık kanıtı ≠ migration tamamlanma kanıtı. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select v.ad                                as nesne,
       to_regclass(v.ad)                   as regclass,
       (to_regclass(v.ad) is not null)     as mevcut,
       v.beklenen                          as beklenen
  from (values
          ('public.isg_veri',    'YOK (elle kurulum — belge kararı bekliyor)'),
          ('public.isg_oda',     'YOK'),
          ('public.isg_uyelik',  'YOK'),
          ('auth.users',         'VAR'),
          ('public.isg_oda_sahip',  'YOK'),
          ('public.isg_oda_uyelik', 'YOK')
       ) as v(ad, beklenen)
 order by v.ad;
```

---

### 6.4 B-PG-04 — BÖLÜM 4: kolonlar

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-04` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L95–109** (bölüm yorumu L84–94) |
| **Kaynak bölüm** | `BÖLÜM 4) KOLONLAR` |
| **Belgelenmiş amaç** | Üç `public` tablosunun ve `auth.users`'ın dört kolonunun (`id, email, created_at, email_confirmed_at`) tip/varsayılan envanterini almak; G1 senaryosunda (yalnız `20261108` uygulanmış) eksik `kurum_id/aktif/guncelleme/olusturan` sütunlarını **görünür** kılmak (L85–94). |
| **Gerekli nesneler / bağımlılıklar** | `information_schema.columns`. Kapsam: `public.isg_veri`, `public.isg_oda`, `public.isg_uyelik`, `auth.users` (dört kolon). Tablo yoksa o tablo için satır gelmez. |
| **Sıfır satır / NULL sınırı** | `column_default` NULL → **varsayılan yok**. `is_nullable = 'YES'` metindir, boolean değildir. **Boş sonuç**, "tablo var ama sütun yok" ile "tablo hiç yok" arasında **ayırt etmez** (B-PG-03 ile çapraz okunmalı). |
| **Bilinen teknik riskler** | **`information_schema.columns` yetki kapılıdır** (D-2 §8, L435–438): oturum rolünün erişemediği tabloların sütunları **sessizce kaybolur** → "şema eksik" gibi **yanlış** okunur. Bu blok `pg_attribute` tabanlı B-D2-06'nın yerini **tutmaz** (R-6/R-9). `auth.users` sütun kümesi Supabase sürümüne bağlıdır. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select c.table_schema            as sema,
       c.table_name              as tablo,
       c.ordinal_position        as sira,
       c.column_name             as kolon,
       c.data_type               as veri_tipi,
       c.udt_name                as udt,
       c.is_nullable             as null_olabilir,
       c.column_default          as varsayilan
  from information_schema.columns c
 where (c.table_schema = 'public'
        and c.table_name in ('isg_veri', 'isg_oda', 'isg_uyelik'))
    or (c.table_schema = 'auth'
        and c.table_name = 'users'
        and c.column_name in ('id', 'email', 'created_at', 'email_confirmed_at'))
 order by c.table_schema, c.table_name, c.ordinal_position;
```

---

### 6.5 B-PG-05 — BÖLÜM 5: kısıtlar

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-05` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L121–132** (bölüm yorumu L111–120) |
| **Kaynak bölüm** | `BÖLÜM 5) KISITLAR` |
| **Belgelenmiş amaç** | Üç tablonun PK/CHECK/FK kısıtlarını ve `convalidated` durumunu listelemek. `tur`: `c` = CHECK, `f` = FOREIGN KEY, `p` = PRIMARY KEY, `u` = UNIQUE, `x` = EXCLUDE. `dogrulanmis = false` → kısıt **NOT VALID** (eski satırlar denetlenmemiş) (L112–120). |
| **Gerekli nesneler / bağımlılıklar** | `pg_constraint`, `to_regclass()`, `pg_get_constraintdef()`. `conrelid in (to_regclass(...))` — nesne yoksa `NULL` ile eşleşmez, satır gelmez. |
| **Sıfır satır / NULL sınırı** | Boş küme → **hiç kısıt bulunamadı veya tablolar yok**. İkisi bu sorgudan ayırt **edilemez**; B-PG-03 ile birlikte okunmalıdır. `dogrulanmis = false` "kısıt yok" **değildir**; NOT VALID demektir. |
| **Bilinen teknik riskler** | FK'nın `auth.users(id)` üzerinde ve `ON DELETE CASCADE` olduğu bilgisi **yorumda beklenen** olarak yazılmıştır (L117–119); sorgu bunu **doğrulamaz**, yalnız tanım metnini döner. `contype` seti sürüme göre değişebilir. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select con.conrelid::regclass              as tablo,
       con.conname                         as kisit_adi,
       con.contype                         as tur,
       con.convalidated                    as dogrulanmis,
       pg_get_constraintdef(con.oid)       as tanim
  from pg_constraint con
 where con.conrelid in (
         to_regclass('public.isg_veri'),
         to_regclass('public.isg_oda'),
         to_regclass('public.isg_uyelik')
       )
 order by con.conrelid::regclass::text, con.contype, con.conname;
```

---

### 6.6 B-PG-06 — BÖLÜM 6: indeksler

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-06` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L138–145** (bölüm yorumu L134–137) |
| **Kaynak bölüm** | `BÖLÜM 6) İNDEKSLER` |
| **Belgelenmiş amaç** | `20261111_b3_p2_sema_onarim.sql` 5) İNDEKSLER bölümünün ürettiği iki indeksin varlığını doğrulamak: `isg_uyelik_kullanici_idx (kullanici_id)`, `isg_uyelik_oda_aktif_idx (oda, aktif)` (L135–137). |
| **Gerekli nesneler / bağımlılıklar** | `pg_indexes` görünümü. Kapsam: `public` şemasındaki üç tablo. |
| **Sıfır satır / NULL sınırı** | Boş küme → **indeks yok veya tablo yok** (ayırt edilemez; B-PG-03 gerekir). PK/UNIQUE kısıtlarının ürettiği indeksler de listede görünür; bunlar **ayrı DDL** değildir. |
| **Bilinen teknik riskler** | `pg_indexes` yalnız **indeks tanımını** verir; indeksin **kullanıldığını** veya performans etkisini kanıtlamaz. `indexdef` metni sürüme göre biçim değiştirebilir (karşılaştırma **birebir metin** üzerinden yapılmamalıdır). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select i.schemaname   as sema,
       i.tablename    as tablo,
       i.indexname    as indeks,
       i.indexdef     as tanim
  from pg_indexes i
 where i.schemaname = 'public'
   and i.tablename in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by i.tablename, i.indexname;
```

---

### 6.7 B-PG-07 — BÖLÜM 7: RLS durumu

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-07` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L150–159** (bölüm yorumu L147–149) |
| **Kaynak bölüm** | `BÖLÜM 7) RLS DURUMU` |
| **Belgelenmiş amaç** | Üç tabloda `relrowsecurity` (RLS açık mı), `relforcerowsecurity` (sahip için de zorunlu mu) ve sahip bilgisini almak. Beklenen: üç tabloda da `rls_acik = true`; `isg_oda`'da politika **yoktur** (RLS açık + politika yok = erişim yok) (L148–149). |
| **Gerekli nesneler / bağımlılıklar** | `pg_class`, `pg_namespace`, `pg_get_userbyid()`. Kapsam: `public` şemasındaki üç tablo. |
| **Sıfır satır / NULL sınırı** | Boş küme → **tablolar yok**. `rls_acik = false` → RLS **kapalı** (migration uygulanmamış). `rls_zorunlu = false` → kural sahip rolü için **uygulanmaz**; bu bir açık yetki değildir ama sahip oturumunda RLS atlanır. |
| **Bilinen teknik riskler** | **RLS açık olması erişimin kapalı olduğunu kanıtlamaz**; `pg_policies` (B-PG-08) ve `relacl` (B-D2-01) birlikte okunmalıdır. `reltuples::bigint` bir **tahmindir** (ANALYZE görmemiş tabloda `-1`), satır sayısı kanıtı değildir. Bu blok **istemci bağlamında** RLS davranışını ölçmez (N-4). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select cl.relname                        as tablo,
       cl.relrowsecurity                 as rls_acik,
       cl.relforcerowsecurity            as rls_zorunlu,
       cl.reltuples::bigint              as tahmini_satir,
       pg_get_userbyid(cl.relowner)      as sahip
  from pg_class cl
  join pg_namespace n on n.oid = cl.relnamespace
 where n.nspname = 'public'
   and cl.relname in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by cl.relname;
```

---

### 6.8 B-PG-08 — BÖLÜM 8: politikalar

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-08` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L173–183** (bölüm yorumu L161–172) |
| **Kaynak bölüm** | `BÖLÜM 8) POLİTİKALAR` |
| **Belgelenmiş amaç** | Üç tablonun politikalarını (`permissive`, `roles`, `cmd`, `qual`, `with_check`) listelemek. Beklenen (PG2/PG3 sonrası): `isg_veri` → `isg_veri_uye_oku`, `isg_veri_uye_ekle`, `isg_veri_uye_guncelle` (authenticated) + `isg_veri_anon` (ALL, anon — **bilinen açık, bilinçli karar**); `isg_uyelik` → `isg_uyelik_kendi`; `isg_oda` → **politika yok**. Eski P3-b adları **görünmemelidir** (L162–172). |
| **Gerekli nesneler / bağımlılıklar** | `pg_policies` görünümü. Kapsam: `public` şemasındaki üç tablo. |
| **Sıfır satır / NULL sınırı** | Boş küme → **politika yok veya tablo yok**. RLS açık + politika yok = **erişim yok** (varsayılan red) — ancak bu hüküm yalnız **tablonun var olduğu** doğrulandıktan sonra verilebilir. `qual`/`with_check` NULL → ilgili komut için koşul **tanımlanmamış** (permissive politikada `true` gibi davranır) — bu **açık** olabilir. |
| **Bilinen teknik riskler** | `pg_policies` yalnız **tanımı** gösterir; politikanın **istemci bağlamında** beklendiği gibi davrandığını kanıtlamaz (N-4). `roles = {public}` görünümü, politikanın **tüm rollere** uygulandığı anlamına gelir — `anon` dahil (R-4). Politika adlarının **yokluğu** "daraltma yapıldı" kanıtı değildir; tablo/şema yanlışsa da yok görünür. |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select p.tablename     as tablo,
       p.policyname    as politika,
       p.permissive    as tur_birlesim,
       p.roles         as roller,
       p.cmd           as komut,
       p.qual          as kosul_using,
       p.with_check    as kosul_with_check
  from pg_policies p
 where p.schemaname = 'public'
   and p.tablename in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by p.tablename, p.cmd, p.policyname;
```

---

### 6.9 B-PG-09 — BÖLÜM 9: fonksiyonlar

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-09` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L189–205** (bölüm yorumu L185–188) |
| **Kaynak bölüm** | `BÖLÜM 9) FONKSİYONLAR` |
| **Belgelenmiş amaç** | Altı fonksiyonun varlığını, argümanlarını, `SECURITY DEFINER` durumunu, volatilitesini ve `proconfig` (ayarlar) içeriğini listelemek. Beklenen: 6 fonksiyon; `security_definer = true` → `isg_uye`, `isg_uye_yazar`; altısında da `search_path` **boş şema sabitlenmiş** olmalı (L186–188). |
| **Gerekli nesneler / bağımlılıklar** | `pg_proc`, `pg_namespace`, `pg_get_function_identity_arguments()`, `pg_get_userbyid()`. Hedef adlar: `isg_uye`, `isg_uye_yazar`, `isg_rol_normalize`, `isg_rol_kanonik`, `isg_rol_yazar`, `isg_rol_taniyor`. |
| **Sıfır satır / NULL sınırı** | Boş küme → **fonksiyonlar yok** (migration uygulanmamış). `ayarlar = '(ayar yok)'` → `proconfig` NULL; `search_path` **sabitlenmemiş** olabilir — bu bir **güvenlik açığı göstergesidir**, "temiz" değildir. `security_definer = false` → çağıranın yetkisiyle çalışır. |
| **Bilinen teknik riskler** | Blok yalnız **imza/meta** verisi döner; fonksiyon **gövdesini** veya davranışını kanıtlamaz. `search_path` sabitlemesi `proconfig` içinde görünmüyorsa **kanıtlanmamış** sayılır. `EXECUTE` **yetkileri** bu blokta ölçülmez → B-D2-04 / B-D2-05. Fonksiyon gövdesindeki `auth.uid()` davranışı istemci bağlamı gerektirir (N-4). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select pr.proname                                  as fonksiyon,
       pg_get_function_identity_arguments(pr.oid)  as argumanlar,
       pr.prosecdef                                as security_definer,
       case pr.provolatile
         when 'i' then 'immutable'
         when 's' then 'stable'
         when 'v' then 'volatile'
       end                                         as volatilite,
       coalesce(array_to_string(pr.proconfig, ', '), '(ayar yok)') as ayarlar,
       pg_get_userbyid(pr.proowner)                as sahip
  from pg_proc pr
  join pg_namespace n on n.oid = pr.pronamespace
 where n.nspname = 'public'
   and pr.proname in ('isg_uye', 'isg_uye_yazar',
                      'isg_rol_normalize', 'isg_rol_kanonik',
                      'isg_rol_yazar', 'isg_rol_taniyor')
 order by pr.proname;
```

---

### 6.10 B-PG-10 — BÖLÜM 10: tablo izinleri

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-10` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L215–222** (bölüm yorumu L207–214) |
| **Kaynak bölüm** | `BÖLÜM 10) TABLO İZİNLERİ` |
| **Belgelenmiş amaç** | `20261112_b3_p3_rls_tek_model.sql` 5) TABLO İZİNLERİ sonucunu üç rol için listelemek. Beklenen: `isg_veri` → authenticated `SELECT, INSERT, UPDATE` (silme izni **YOK**), service_role tümü, anon **bilinen açık**; `isg_uyelik` → authenticated yalnız `SELECT`; `isg_oda` → yalnız `service_role` (L208–214). |
| **Gerekli nesneler / bağımlılıklar** | `information_schema.role_table_grants` görünümü. Kapsam: `public` şemasındaki üç tablo; `grantee in ('anon','authenticated','service_role')`. |
| **Sıfır satır / NULL sınırı** | `anon` satırının **yokluğu** "anon yetkisi yok" **değildir** — PUBLIC (`grantee = 0`) üzerinden gelen yetki bu görünümde **görünmez**. Boş küme → hiç yetki yok **veya** tüm yetkiler PUBLIC üzerinden **veya** tablolar yok: üçü **ayırt edilemez**. |
| **Bilinen teknik riskler** | **KRİTİK (R-2):** `information_schema.role_table_grants` yalnız **açıkça rol adına** verilmiş yetkileri gösterir; **PUBLIC yetkilerini görmez**. Bu nedenle "anon hiçbir yetkiye sahip değil" hükmü **bu bloktan çıkarılamaz**. Ayrıca görünüm **sütun düzeyi** yetkileri göstermez, `service_role`'ün `BYPASSRLS` özelliğini yansıtmaz ve `relacl` ham içeriğini vermez. Doğru ölçüm için `relacl` + `acldefault` + `aclexplode` gerekir → B-D2-01 (R-3). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select g.table_name     as tablo,
       g.grantee        as rol,
       g.privilege_type as izin
  from information_schema.role_table_grants g
 where g.table_schema = 'public'
   and g.table_name in ('isg_veri', 'isg_oda', 'isg_uyelik')
   and g.grantee in ('anon', 'authenticated', 'service_role')
 order by g.table_name, g.grantee, g.privilege_type;
```

> **Zorunlu uyarı (R-2):** Bu blok tek başına `anon` erişiminin kapalı olduğunu
> **kanıtlayamaz**. PUBLIC yetkileri görünmez; `anon` satırının yokluğu
> "yetki kaldırıldı" diye **okunmamalıdır**.

---

### 6.11 B-PG-11 — BÖLÜM 11: yaklaşık sayımlar

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-11` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L228–238** (bölüm yorumu L224–227) |
| **Kaynak bölüm** | `BÖLÜM 11) YAKLAŞIK SAYIMLAR` |
| **Belgelenmiş amaç** | Üç tablonun istatistik tabanlı **yaklaşık** satır sayılarını ve DML sayaçlarını almak. Bu bölüm tablo **yokken de** hatasız döner (`pg_stat_user_tables` boş küme verir) (L225). |
| **Gerekli nesneler / bağımlılıklar** | `pg_stat_user_tables`. Kapsam: `public` şemasındaki üç tablo. Veri **okumaz**; istatistik okur. |
| **Sıfır satır / NULL sınırı** | `n_live_tup = 0` → **"boş tablo" değildir**; `ANALYZE` görmemiş tabloda da 0/yanlış görünebilir (L226). `last_analyze` NULL → hiç analiz edilmemiş. **Boş sonuç** → istatistik kaydı yok (tablo yok veya hiç aktivite yok). `n_live_tup` bir **tahmindir**, kesin sayı değildir. |
| **Bilinen teknik riskler** | **Sıfır satır / boş tablo, güvenlik uyumu kanıtı değildir** (R-8). `n_tup_ins/upd/del` **kümülatif** sayaçlardır; istatistik sıfırlanabilir. TAM sayım için kaynak Bölüm 12 gerekir — o bloklar **yorum satırıdır** ve bu arşive **çalıştırılabilir blok olarak alınmadı** (§7). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select s.relname          as tablo,
       s.n_live_tup       as tahmini_canli_satir,
       s.n_tup_ins        as toplam_eklenen,
       s.n_tup_upd        as toplam_degisen,
       s.n_tup_del        as toplam_silinen,
       s.last_analyze     as son_analyze,
       s.last_autoanalyze as son_otomatik_analyze
  from pg_stat_user_tables s
 where s.schemaname = 'public'
   and s.relname in ('isg_veri', 'isg_oda', 'isg_uyelik')
 order by s.relname;
```

---

### 6.12 B-PG-12 — BÖLÜM 11 (devam): `auth.users` sayımı

| Alan | Değer |
|---|---|
| **Blok kimliği** | `B-PG-12` |
| **Kaynak dosya** | `test/PG-ORTAM-ONKONTROL.sql` |
| **Kaynak satır aralığı** | **L242–245** (bölüm yorumu L240–241) |
| **Kaynak bölüm** | `BÖLÜM 11) YAKLAŞIK SAYIMLAR` (ikinci ifade) |
| **Belgelenmiş amaç** | `auth.users` her zaman var olduğu için **TAM** sayım güvenlidir; yalnız sentetik hesap sayısı görünür, gerçek e-posta listesi **yazdırılmaz** (gizlilik) (L240–241). |
| **Gerekli nesneler / bağımlılıklar** | `auth.users` (`email`, `email_confirmed_at` sütunları). **`count(*)` yetki gerektirir**; yetkisiz rolde `42501` alınır. RLS'e tabidir. |
| **Sıfır satır / NULL sınırı** | `auth_kullanici_sayisi = 0` → **sentetik Auth kullanıcıları oluşturulmamış** (kaynak YORUM KILAVUZU L318–321) **veya** satırlar RLS nedeniyle görünmüyor — ikisi bu sorgudan ayırt **edilemez**. `sentetik_test_local = 0` → `<SENTETIK_TEST_EPOSTA>` deseninde hesap yok (desen **sentetik** kullanım içindir). |
| **Bilinen teknik riskler** | **2026-11-18 CSV'si `postgres` süper kullanıcı oturumunda alınmıştır ve `anon`/`authenticated` istemci erişimini doğrulayan kanıt değildir** (R-10). Süper kullanıcı/`BYPASSRLS` oturumunda sayı **tüm** satırları kapsar; `authenticated` oturumunda yalnız **görünen** satırları sayar (D-2 §11, L643–644). `email` LIKE deseni vaka duyarlıdır. Sütun yoksa `42703`. Bu blok **PII yazdırmaz** ama sayıyı **güvenlik kanıtı** olarak kullanmak yanlıştır (R-8). |
| **Statü** | `KAYNAKTA MEVCUT — ARŞİVLENDİ` · `ÇALIŞTIRILMADI` |

```sql
select count(*)                                                 as auth_kullanici_sayisi,
       count(*) filter (where u.email like '<SENTETIK_TEST_EPOSTA>')      as sentetik_test_local,
       count(*) filter (where u.email_confirmed_at is not null) as eposta_dogrulanmis
  from auth.users u;
```

---

## 7. Eksik ve arşiv dışı sorgular

### 7.1 Kaynak metni repoda bulunmayan sorgular (arşive eklenmedi)

Aşağıdaki kimlikler R3/R4 raporlarında **ad** olarak geçmektedir; ancak repo
içinde (614 dosya tarandı) **kalıcı SQL metinleri yoktur**. Bu arşivde bunlar
için **metin üretilmedi** (görev §4 yasağı).

| Kimlik | Ne için gerekliydi | Arşiv durumu | Neden eklenmedi |
|---|---|---|---|
| `Q0` | Ön kontrol / başlangıç sorgusu | **YOK** | Kaynak dosyada metin bulunamadı |
| `K1`–`K12` | K-block denetim sorguları | **YOK** | Kaynak dosyada metin bulunamadı |
| `E1`–`E6` | Envanter sorguları | **YOK** | Kaynak dosyada metin bulunamadı |
| `B-1` | **İmza kapısı** (fonksiyon imza doğrulaması) | **YOK — AÇIK** | Kalıcı SQL metni yok; tahmin edilerek yazılmadı |
| `B-2` | **Kalibrasyon** sorgusu | **YOK — AÇIK** | Kalıcı SQL metni yok; tahmin edilerek yazılmadı |
| `K8.3` | Alt denetim sorgusu | **YOK — AÇIK** | Kalıcı SQL metni yok |
| `K9` | Denetim sorgusu | **YOK — AÇIK** | Kalıcı SQL metni yok |

**Sonuç:** R3 kapanış tablosundaki 4 madde (`B-1`, `B-2`, `K8.3`, `K9`)
**açık kalır**. Bu arşiv onları kapatmaz; yalnız mevcut olanı belgeler.

### 7.2 Bölüm 12 (12.1–12.6) — yorum satırındaki sorgular

`test/PG-ORTAM-ONKONTROL.sql` Bölüm 12'sinde altı sorgu **yorum satırı** olarak
durur. Bunlar **çalıştırılabilir blok olarak arşive alınmadı**; yalnız kayıt
olarak listelenir.

| # | Satır aralığı | İçerik (kaynak başlığı) | Arşiv durumu |
|---|---|---|---|
| 12.1 | L252–257 | Satır sayıları (`isg_veri`, `isg_oda`, `isg_uyelik` birleşik sayım) | Yorum satırı — **aktarılmadı** |
| 12.2 | L260–263 | Oda sicili (kurum eşleşmesi denetiminin girdisi), `limit 50` | Yorum satırı — **aktarılmadı** |
| 12.3 | L266–269 | Rol ve aktiflik dağılımı | Yorum satırı — **aktarılmadı** |
| 12.4 | L273–278 | Kanonik olmayan roller (kaynak: `20261111` 8.1) | Yorum satırı — **aktarılmadı** |
| 12.5 | L281–284 | Oda bazlı veri satırları | Yorum satırı — **aktarılmadı** |
| 12.6 | L289–293 | Kurum uyuşmazlığı (erişim **ALMAYAN** satırlar; kaynak: `20261111` 8.4) | Yorum satırı — **aktarılmadı** |

**Kaynak uyarısı (L248–249):** bu bloklar yalnız ilgili tablo(lar) **mevcutsa**
çalıştırılmalıdır; Bölüm 3'te `mevcut = false` ise bu bölüm **atlanmalıdır**
(tablo yoksa hata verir).

### 7.3 `E4.1` / `E4.2` eşlemesi — ayrı SQL üretilmedi

| Kimlik | Arşivdeki karşılığı | Sınır |
|---|---|---|
| `E4.1` | **T-1a (B-D2-01)** sütunlarından **türetilebilir** | Türetim **belgede** yapılır; ayrı SQL **üretilmedi**. `has_table_privilege` + `public_select_girdisi` + `acl_dokumu` kolonları yeterli girdiyi sağlar; ancak **RLS** ve **sütun düzeyi** yetki bu blokta yoktur. |
| `E4.2` | **Yalnız fonksiyon tarafı:** T-2b (B-D2-05) | **Tablo ve sequence varsayılan ACL'leri kapsam dışıdır** (`defaclobjtype = 'f'` filtresi). Bu nedenle E4.2 **tam kapsanmış sayılmaz** (R-7). |

### 7.4 Kapsam dışı belgeler

R4'te kapsam dışı sayılan belgelerdeki SQL'ler bu arşive **eklenmedi**:
`test/GERCEK-PG-TEST-PLANI.md`, `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md`,
`test/H-9-K6-A2…`, `test/H-9-GECE…`, `PLAN-R4-SUPABASE.md`,
`KURULUM-SAGLIK-TAKIP.md`, `supabase/MIGRASYON-DURUM.md`,
`supabase/migrations/*.sql`.

---

## 8. Bilinen teknik riskler

Aşağıdaki riskler **arşivleme sırasında tespit edilmiştir**; hiçbiri giderilmemiştir
(kaynak metin değiştirme yasağı). Riskler, bloğun **tek başına** hangi hükmü
veremeyeceğini belirtir.

| No | Risk | Etkilenen bloklar | Önem | Durum |
|---|---|---|---|---|
| **R-2** | `information_schema.role_table_grants` **PUBLIC yetkilerini görmez** → "anon hiçbir yetkiye sahip değil" hükmü bu bloktan **çıkarılamaz** | B-PG-10 | **KRİTİK** | **AÇIK** — düzeltme ayrı görev |
| **R-3** | `PG-ORTAM-ONKONTROL.sql` hiçbir bölümünde `relacl`, `acldefault`, `pg_default_acl`, `pg_auth_members`, `rolsuper`, `rolbypassrls` **birlikte** sorgulanmıyor; ACL kaynağı görünmüyor | B-PG-01…B-PG-12 | **KRİTİK** | **AÇIK** — `relacl` + `acldefault` + `aclexplode` gerekir (B-D2-01 bunu kısmen sağlar) |
| **R-5** | **Kaynak içi çelişki:** T-5/Bölüm 3'teki `'DDL repoda yok…'` sabiti, `KURULUM-BULUT.md` L52–58 ve D-2 §14 K-1 kaydıyla çelişir | B-D2-11, B-PG-03 | Yüksek | **AÇIK** — giderilmiş gibi gösterilmemeli |
| **R-10** | `postgres` **süper kullanıcı** oturumunda alınan 2026-11-18 CSV çıktısı, `anon`/`authenticated` istemci erişimini ve RLS davranışını doğrulayan **kanıt değildir** | B-PG-01, B-PG-07, B-PG-12, B-D2-08 | **KRİTİK** | **AÇIK** — rol hedefli oturum gerekir |
| R-4 | `pg_policies.roles = {public}` görünümü, politikanın **anon dahil tüm rollere** uygulandığı anlamına gelir | B-PG-08 | Yüksek | AÇIK — yorum riski |
| R-6 | Sütun düzeyinde verilen `SELECT(kolon)` yetkisi `has_table_privilege(...,'SELECT')` ile **false** döner; T-1a ile T-1b **birleştirilemez** | B-D2-01, B-D2-02 | Yüksek | AÇIK — iki çıktı ayrı okunmalı |
| R-7 | `pg_default_acl` bloğu **yalnız fonksiyon** varsayılanlarını ölçer; **tablo ve sequence** varsayılan ACL'leri hiçbir blokta yok (E4.2 tam kapsanmaz) | B-D2-05 | Yüksek | AÇIK |
| R-8 | **Boş tablo / sıfır ihlal / boş sonuç güvenlik uyumu kanıtı değildir.** Sayılar ve boş kümeler tek başına PASS üretmez | Tüm bloklar (özellikle B-PG-11, B-PG-12, B-D2-09/10) | **KRİTİK** | AÇIK — yorum kuralı |
| R-9 | `information_schema.columns` **yetki kapılıdır**; erişilemeyen tablonun sütunları **sessizce kaybolur** → "şema eksik" gibi yanlış okunur | B-PG-04 | Yüksek | AÇIK — `pg_attribute` (B-D2-06) gerekir |
| R-11 | `has_table_privilege` / `has_function_privilege` **RLS'i hesaba katmaz**; satır görünürlüğü kanıtlanmaz (N-4) | B-D2-01, B-D2-04, B-D2-08 | Yüksek | AÇIK — ayrı görev |
| R-12 | `B-1` (imza kapısı), `B-2` (kalibrasyon), `K8.3`, `K9` için **kalıcı SQL metni yok** | §7.1 | Yüksek | **AÇIK** — arşiv kapatmaz |
| R-13 | Sorgular **PG sürümüne duyarlıdır**: `aclexplode`, `attacl`, `prokind`, `defaclnamespace = 0`, `inherit_option/set_option` (PG16+), `MAINTAIN` (PG17). Hedef sürüm yazılı değil (A-8) | B-D2-01…B-D2-07 | Orta | AÇIK |
| R-14 | **Satır numaraları hareketli çapadır**; kaynak dosya değişirse §4 envanteri kayar | Tüm bloklar | Orta | Bilinçli kabul — bölüm + başlık esas alınmalı |
| R-15 | SQL bloklarında ASCII dışı karakterler **yalnız `--` yorumlarında ve dize sabitlerinde** var (ör. `'(TÜM ŞEMALAR)'`, `'YOK (elle kurulum — …)'`). İstemci kodlaması UTF-8 olmalıdır | B-D2-05, B-D2-09, B-D2-10, B-PG-03 | Orta | Bilinçli — metin korunmuştur |
| R-16 | Bloklar **tek dosyada** toplandığı için yanlış bloğun seçilip çalıştırılması riski var; ayrıca B-D2-11'de noktalı virgül **dize sabiti içinde** geçer, naif ifade ayırıcı yanlış böler | Tüm bloklar, B-D2-11 | Orta | Bilinçli — bölüm/başlık ayrımı korunmuştur |
| R-17 | Sorguların **sözdizimsel geçerliliği** ve **imza çözümü** (ör. `has_table_privilege(oid, oid, text)`) doğrulanmamıştır; statik okuma sözdizimi kanıtı **değildir** | Tüm bloklar | Yüksek | AÇIK — yalnız çalıştırmayla doğrulanabilir |

**Engelleyici risk özeti:** R-2, R-3, R-8, R-10 ve R-17 giderilmeden bu
arşivdeki bloklardan **hiçbir sonuç** güvenlik hükmü (PASS/FAIL) üretmek için
kullanılamaz.

---

## 9. Çalıştırma ve kabul durumu

### 9.1 Çalıştırma durumu

| Küme | Blok sayısı | Çalıştırılan | Bağlantı | Sonuç kaydı |
|---|---|---|---|---|
| D-2 kaynaklı (B-D2-01…B-D2-11) | 11 | **0** | **0** | **YOK** |
| PG-ORTAM kaynaklı (B-PG-01…B-PG-12) | 12 | **0** | **0** | **YOK** |
| **Toplam** | **23** | **0** | **0** | **YOK** |

**Her blok için ortak statü:** `ÇALIŞTIRILMADI`. Bu dosyada hiçbir blok
`KISMEN DOĞRULANMIŞ` veya `DOĞRULANAMADI` **olarak işaretlenmedi**; çünkü
hiçbiri çalıştırılmadı ve hiçbiri için bu görevde ölçüm alınmadı. B-D2-09 ve
B-D2-10 ayrıca `KOŞULLU`'dur (ön koşulları sağlanmadan çalıştırılamaz).

**Kanıt olarak kullanılamayacak mevcut çıktı:** `test/pg-sonuc-20261118-1235.csv`
→ `postgres` süper kullanıcı oturumunda alınmıştır; `anon`/`authenticated`
istemci erişimi ve RLS davranışı için **kanıt değildir** (R-10).

### 9.2 Çalıştırma ön koşulları (yetki verilirse uygulanacak sıra)

1. Kullanıcı, **hangi proje** (test: `<TEST_PROJE_REF>`) ve **hangi rol**
   oturumunda çalıştırılacağını yazılı olarak belirler. Canlı proje
   (`<CANLI_PROJE_REF>`) **hariçtir** (kaynak L21–22).
2. **B-PG-01** (sürüm/oturum) → sürüm çapası alınır (R-13).
3. **B-PG-03** (nesne varlığı) → hangi tabloların var olduğu saptanır; olmayan
   tabloya bağlı bloklar **atlanır**.
4. **B-PG-02, B-PG-04 … B-PG-11** → **tek tek** çalıştırılır (SQL Editor yalnız
   son sonucu gösterir, kaynak L12–15).
5. **B-PG-12 / B-D2-09 / B-D2-10** → yalnız yetki kapısı (B-D2-08) uygun
   sonuç verdikten sonra; `42501` hatası "kullanıcı yok" sayılmaz.
6. **B-D2-01 … B-D2-08, B-D2-11** → katalog envanteri; rol hedefli oturumda
   yeniden ölçülür (R-3, R-10).
7. Kaynak Bölüm **12** (12.1–12.6) → bu arşivde **yok**; gerekirse ayrı onayla
   ve tablolar mevcutsa çalıştırılır.

### 9.3 Kabul kriterleri kontrolü

| # | Kriter | Durum | Kanıt |
|---|---|---|---|
| 1 | Yalnız hedef arşiv dosyası oluşturuldu | **SAĞLANDI** | §10 işlem kaydı |
| 2 | Kaynak SQL metinleri birebir korundu | **SAĞLANDI** | §10.2 doğrulama çıktısı |
| 3 | Kaynak dosya ve satır aralıkları belirtildi | **SAĞLANDI** | §4 envanteri + her blok künyesi |
| 4 | Eksik sorgular üretilmedi | **SAĞLANDI** | §7.1 |
| 5 | Bilinen riskler ve sınırlamalar eklendi | **SAĞLANDI** | §8 (R-2…R-17) |
| 6 | Hiçbir SQL çalıştırılmadı | **SAĞLANDI** | 0 çalıştırma |
| 7 | Supabase/PostgreSQL bağlantısı kurulmadı | **SAĞLANDI** | 0 bağlantı |
| 8 | Git veya yayın işlemi yapılmadı | **SAĞLANDI** | 0 Git işlemi |

### 9.4 Nihai durum

- **Arşiv oluşturuldu** ve bu dosya ile teslim edildi.
- **H.12-A aşaması tamamlanmış sayılmaz.** Arşivin varlığı, sorguların
  çalıştırıldığı, doğrulandığı veya güvenlik hükmü ürettiği anlamına **gelmez**.
- Nihai kabul **ayrı bir adımda** yapılacaktır (kullanıcı kararı).
- Açık maddeler: **`B-1`, `B-2`, `K8.3`, `K9`** (SQL metni yok) + R-2, R-3,
  R-8, R-10, R-17 (engelleyici riskler).

---

## 10. Değişiklik ve işlem kayıtları

### 10.1 İşlem sayacı

| İşlem | Sayı | Ayrıntı |
|---|---|---|
| Oluşturulan dosya | **1** | `test/H-12-A-SQL-PAKETI.md` (bu dosya) |
| Değiştirilen dosya | **0** | `D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md`, `PG-ORTAM-ONKONTROL.sql` dâhil hiçbiri değiştirilmedi |
| Silinen / yeniden adlandırılan dosya | **0** | — |
| Çalıştırılan SQL | **0** | — |
| Kurulan DB bağlantısı | **0** | Supabase/PostgreSQL teması yok |
| Migration oluşturma/uygulama | **0** | — |
| Git / commit / push / merge / branch / deploy | **0** | — |
| Build / npm / test komutu | **0** | — |
| Yayın (`yayin/`) dokunuşu | **0** | — |

### 10.2 Kaynak SQL ile arşiv SQL arasında birebirlik doğrulaması

**Yöntem:** Yalnız **dosya okuma** + metin karşılaştırma (PowerShell,
`[IO.File]::ReadAllLines` / `ReadAllText`). Her kaynak bloğun satır aralığı
kaynak dosyadan çıkarıldı, satır sonları normalize edildi (CRLF → LF) ve arşiv
metni içinde **birebir** arandı. **SQL çalıştırılmadı, DB'ye bağlanılmadı.**

| Kaynak | Blok | Aralık | Arşivde eşleşme |
|---|---|---|---|
| D-2 | B-D2-01 … B-D2-11 | L138–198, L224–246, L263–268, L306–359, L396–410, L470–493, L520–534, L579–617, L652–654, L658–662, L711–740 | **11/11 → her biri 1 kez** |
| PG-ORTAM | B-PG-01 … B-PG-12 | L35–40, L47–52, L70–82, L95–109, L121–132, L138–145, L150–159, L173–183, L189–205, L215–222, L228–238, L242–245 | **12/12 → her biri 1 kez** |

**Yapısal kontrol:**

| Ölçüm | Beklenen | Bulunan | Sonuç |
|---|---|---|---|
| Açılış SQL çiti (üç ters tırnak + `sql`) | 23 | **23** | ✓ |
| Kapanış çiti | 23 | **23** | ✓ |
| Birebir eşleşen blok | 23 | **23** | ✓ |
| Eşleşmeyen / fazladan blok | 0 | **0** | ✓ |

**Yorum:** 23 SQL bloğunun tamamı kaynakla **karakter düzeyinde** aynıdır.
Hiçbir blokta düzeltme, birleştirme, optimizasyon veya yeniden yazım yoktur.
Bu doğrulama **metin** doğrulamasıdır; sorguların **sözdizimsel geçerliliği**
veya **çalışma doğruluğu** kanıtı **değildir** (R-17).

### 10.3 Bu görevde yapılan okumalar (salt okuma)

| Dosya | Amaç | Değişti mi |
|---|---|---|
| `test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md` (1.294 satır) | 11 SQL bloğunun ve künye bilgilerinin birebir çıkarılması | **Hayır** |
| `test/PG-ORTAM-ONKONTROL.sql` (324 satır) | Bölüm 1–11'deki 12 canlı `select` ifadesinin ve bölüm yorumlarının çıkarılması | **Hayır** |
| `test/H-12-A-SQL-PAKETI.md` | Hedef dosya: varlık kontrolü → **yoktu**; oluşturuldu ve doğrulandı | **Oluşturuldu** |

### 10.4 Sonraki adımlar (bu görevin dışında)

1. **Ayrı görev:** `PG-ORTAM §10` yerine `relacl` + `acldefault` + `aclexplode`
   tabanlı ölçüm (R-2, R-3) — **yeni SQL üretimi gerektirir, ayrı onay ister**.
2. **Ayrı görev:** `B-1`, `B-2`, `K8.3`, `K9` için kalıcı SQL metinlerinin
   yazılması/onaylanması (R-12).
3. **Ayrı görev/karar:** `pg-sonuc-20261118-1235.csv` çıktısının **rol hedefli
   kanıt olmadığının** kayda geçirilmesi (R-10) ve rol hedefli oturumda yeniden
   ölçüm.
4. **Ayrı karar:** H.12-A nihai kabulü. Bu dosya kabul edilmeden aşama
   **kapatılmaz**.

---

**Belge sonu.** Bu dosyadaki hiçbir ifade bir Supabase/PostgreSQL projesine
karşı doğrulanmamıştır. Hiçbir sorgu çalıştırılmamıştır.
