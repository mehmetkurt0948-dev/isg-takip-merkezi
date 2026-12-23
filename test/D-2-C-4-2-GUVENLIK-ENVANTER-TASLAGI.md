# TASLAK — ONAYLANMADI — ÇALIŞTIRILMADI

> Bu dosya **üretim SQL'i değildir**. Hiçbir ifade çalıştırılmamıştır, hiçbir
> veritabanına bağlanılmamıştır. Tüm bloklar **yalnız SELECT / WITH** tabanlı
> salt-okunur ifadelerdir. Uygulama, çalıştırma, commit ve yayın kararı kullanıcıya aittir.

**Görev:** D-2-C.4.2 — Güvenlik Envanteri SQL Düzeltme Taslakları
**Proje:** İSG Takip Merkezi (`isg-takip-merkezi`)
**Taslak hazırlık tarihi:** 17.11.2026 (yerel saat 21:27, UTC+3)
**Dal:** `calisma/b3-guvenlik`
**Durum:** Taslak · onaylanmadı · çalıştırılmadı

---

## 1. Amaç ve kapsam

`test/PG-ORTAM-ONKONTROL.sql` içindeki güvenlik envanteri sorgularının (T-1…T-5)
teknik olarak denetlenebilir, tek tek çalıştırılabilir düzeltme taslaklarını
üretmek; T-6 doküman atıflarını düzeltme önerisi olarak tablolamak.

**Kapsam içi:** T-1a, T-1b, T-2a, T-2b, T-3a, T-3b, T-4a, T-4b, T-5 + T-5 yorum
tablosu + T-6 atıf tablosu.

**Kapsam dışı (bilinçli):**
- N-4 — RLS'in istemci bağlamında kanıtlanması. `set local role`,
  `request.jwt.claims`, `BEGIN/ROLLBACK` gerektirir → **D-2-C.4.3**.
- N-8 — Git ve migration uygulama kanıtı → ayrı görev.
- Ana dosyaya uygulama, migration, yayın, commit.

**Kesin sınır:** Bu görevde hiçbir SQL çalıştırılmadı, hiçbir Supabase
bağlantısı kurulmadı, hiçbir Git komutu (add/commit/push/checkout/reset/stash)
çalıştırılmadı, `npm`/build/test çalıştırılmadı, `yayin/` klasörüne dokunulmadı.

---

## 2. Güvenlik sınırları

| Kural | Bu taslakta uygulanışı |
|---|---|
| Yalnız okuma | Tüm bloklar `select` / `with … select`. `insert`, `update`, `delete`, `create`, `alter`, `drop`, `grant`, `revoke` **yok**. |
| Bağlantı yok | Taslak yalnız metin. Hiçbir blok bu görevde çalıştırılmadı. |
| Tek dosya | Yalnız bu dosya oluşturuldu. Ana SQL dosyası **değiştirilmedi**. |
| PII yok | Hiçbir blok sütun **değeri** (e-posta, UUID, parola özeti, kullanıcı verisi) okumaz veya yazdırmaz. T-4b yalnız `count(*)` üretir. |
| Sır yok | Bu dosyada anahtar, parola, bağlantı dizesi, proje URL'si yoktur. |

**Tekrar uyarı:** Bloklar çalıştırıldığında `has_*_privilege` çağrıları katalog
okur; veri okumaz. Ancak T-4b `count(*)` **yetki gerektirir** ve yetkisiz rolde
`42501` hatası verir — bu yüzden T-4a'dan **ayrı** çalıştırılır.

---

## 3. Kaynak dosyalar ve sürüm bilgileri

Salt okunur incelenen kaynaklar (satır sayıları denetim tarihindeki hâle göredir):

| # | Dosya | Satır | Rol |
|---|---|---|---|
| 1 | `test/PG-ORTAM-ONKONTROL.sql` | 300 | Düzeltilen betik (BÖLÜM 3/4/10/11 + YORUM KILAVUZU) |
| 2 | `test/GERCEK-PG-TEST-PLANI.md` | — | Test aşama tanımları (PG1…PG8) |
| 3 | `supabase/MIGRASYON-DURUM.md` | — | Migration durum kaydı (**değiştirilmedi**) |
| 4 | `PLAN-R4-SUPABASE.md` | 119 | Başlıklar: §1 (6), §2 Hedef (18), §3 Aşamalar (27), Aşama 0 (29), Aşama 1 (45), Aşama 2 (55), Aşama 3 (66), §4 (73), §5 (86), §6 (100), §7 (113) |
| 5 | `20261109_r4_v2_rol_parite.sql` | — | Dört `isg_rol_*` fonksiyonu (62, 98, 139, 155) + yetki blokları (174-181) |
| 6 | `20261110_b3_anon_kapatma.sql` | 137 | `isg_oda_sahip` (44), `isg_oda_uyelik` (58); `begin … commit` (34, 128) |
| 7 | `20261111_b3_p2_sema_onarim.sql` | — | §0 "ÖN KOŞULLAR" (43), §3 "SÜTUN ONARIMI (G1)" (112), §5 "İNDEKSLER" (209), §6 "TABLO İZİNLERİ" (217), §8 "ESKİ ROL ENVANTERİ" (247) → 8.1 "Kanonik olmayan roller" (252), 8.4 "Kurum eşleşmesi denetimi" (267), §10 "DOĞRULAMA" (302) |
| 8 | `20261112_b3_p3_rls_tek_model.sql` | — | §1 ERİŞİM FONKSİYONLARI (51), §2 (123), §3 (144), §5 TABLO İZİNLERİ (187), §7 (214) |
| 9 | `20261113_b3_p3a_anon_yetki_kapatma.sql` | — | 4. UYGULAMA SONRASI DOĞRULAMA (116), 4.1 (120-134), 4.2 (135) |

**Bağlam kaynakları:** D-2-C.4 ve D-2-C.4.1 raporları **proje klasöründe yoktur**.
Bu taslakta onların metni alıntılanmamış; yalnız konuşma bağlamındaki T-1…T-6
yönlendirmeleri esas alınmıştır. Var olmayan bir içerik varmış gibi gösterilmemiştir.

### 3.1 Kaynak farkları — A-1 düzeltildi (K-4), `isg_veri` kaynağı belgelendi (K-1/K-2)

> **K-4 (kullanıcı kararı, 18.11.2026):** A-1 artık "iki kaynak arasında çelişki"
> olarak **tanımlanmaz**. Doğru tanım: **DDL niyeti ile test veritabanında
> raporlanan katalog gözlemi arasındaki fark**; olası kök neden PostgreSQL
> varsayılan fonksiyon ACL'inde (`pg_default_acl` — `postgres / public / function`)
> doğrudan `anon` yetkisidir. Bu tanım, `anon` EXECUTE yetkilerinin bugün **kapalı
> olduğu** anlamına **gelmez**.

| Konu | Kaynak A | Kaynak B | Durum |
|---|---|---|---|
| `anon` fonksiyon EXECUTE (A-1) | `20261109_r4_v2_rol_parite.sql` L174-181: dört `isg_rol_*` fonksiyonunda `revoke all … from public`; ardından yalnız `grant execute … to authenticated, service_role`. **`anon` adı geçmez**; bu blok `anon`'a doğrudan verilmiş bir yetkinin kaldırıldığını **tek başına kanıtlamaz** | `20261113_b3_p3a_anon_yetki_kapatma.sql` L9-12: `pg_default_acl` varsayılanının her yeni fonksiyona **doğrudan `anon=X`** yazdığı, `from public`'in bu satırı kaldırmadığı açıklanıyor. L14-20: V-2/V-3/Ö-2/Ö-3/Ö-5 gözlem **aktarımı**. L59-62: doğrudan `revoke … from anon` önerisi | **ÇELİŞKİ DEĞİL (K-4).** Statik DDL niyeti ile raporlanan katalog gözlemi **farklı kanıt sınıflarıdır** ve **aynı anda doğru olabilir**. Güncel katalog kanıtı yok → A-1 **açık** kalır |
| `isg_veri` beklenen durumu (A-2) | `KURULUM-BULUT.md` §2 "Tabloyu oluşturma" (L52-58): `create table if not exists public.isg_veri (…);` + `alter table … enable row level security;` → **resmî manuel kurulum kaynağı (K-1)** | `test/GERCEK-PG-TEST-PLANI.md` §2 (L41-42) test şeması; `PLAN-R4-SUPABASE.md` §1 (L8-9) şema tarifi; `yayin/assets/js/bulut.js` L744-756 tarihsel CREATE TABLE + `isg_veri_anon` policy; `supabase/migrations/` içinde **CREATE TABLE yok** | **K-1/K-2 ile kaynak belgelendi.** Kurulum **migration dışı manuel** yürütülmüştür. Gerçek varlık/şema/ACL/RLS kanıtı **yok**; T-5 SQL'indeki `beklenen` sabiti bu görevde **değiştirilmedi** (§12, §19.4 K-3) |
| `PLAN §2.4` atfı | `PG-ORTAM-ONKONTROL.sql` BÖLÜM 3'ün **eski** metni: "PLAN §2.4 ile elle kurulacak" | `PLAN-R4-SUPABASE.md` başlıkları: §1, §2 Hedef, §3 Aşamalar, §4, §5, §6, §7 — **§2.4 yok** | **GEÇERSİZ ATIF** (D-2-C.4.3'te düzeltildi). Yerine `KURULUM-BULUT.md` §2 → **K-1** |
| Migration'ın uygulandığına dair kanıt | `20261113` dosyası **untracked** (`??`); `20261108`, `20261109`, `20261111`, `20261112`, `20261113` başlıkları "DURUM: UYGULANMADI (HAZIRLIK)" der | `MIGRASYON-DURUM.md` **modified** (commit edilmemiş) | Dosya varlığı ≠ uygulanmış olma. N-8 / A-6 **açık** |

**A-1 kanıt katmanları (K-4 gereği ayrı tutulur, birbirine karıştırılmaz):**

| # | Katman | Bugünkü durum |
|---|---|---|
| 1 | **Statik migration içeriği** | **DOĞRULANDI** — `20261109` L174-181 yalnız `PUBLIC`'ten geri alıyor; `20261113` L59-62 `anon`'dan doğrudan geri alıyor |
| 2 | **Önceki test çalıştırmasında raporlanan** gözlem | **İKİNCİ EL (aktarım)** — `20261113` L14-20'de aktarılan V-2/V-3/Ö-2/Ö-3/Ö-5. Bu değerler **birinci el** kanıt sayılmaz; 18.11.2026'da alınan CSV (§20.2) onların yerini alır ama onları **doğrulamaz** |
| 3 | **Bugünkü gerçek** veritabanı durumu | **18.11.2026 ANLIK GÖRÜNTÜSÜ VAR (§20.2)** — `test/pg-sonuc-20261118-1235.csv`, `now() = 2026-11-18 09:35:17.1025+00`. **Tek anlık görüntü**; "bugünkü" değil. Bu görevde bağlantı kurulmadı |
| 4 | **Migration'ın uygulandığına** dair kanıt | **YOK** — `20261113` untracked + "UYGULANMADI" beyanı; `supabase_migrations.schema_migrations` tek başına yeterli değildir (elle uygulama) |

**K-1 / K-2 / K-3 kayıtları:** §14 "`isg_veri` DDL kaynakları (düzeltilmiş kayıt — K-1/K-2)" başlığı altındaki **K-1**, **K-2**, **K-3** blokları.

---

## 4. T-1a — Tablo düzeyi ACL ve etkin yetki

**Amaç:** Hedef tablolar için *ACL kaynağını* (relacl / varsayılan) ve *etkin
yetkiyi* (`has_table_privilege`) **ayrı kolonlarda** göstermek; `PUBLIC`
(grantee = OID 0) girdisini görünür kılmak; rol yoksa `NULL` üretmek.

**Ön koşul:** Katalog okuma yetkisi (herhangi bir bağlantı yeterlidir).
Veri okumaz. Hedef tablo yoksa o satır hiç gelmez (T-5 ile çapraz okunmalı).

**Beklenen kolonlar:** `sema, nesne, relkind, tur, sahip, acl_ontanimli,
ham_relacl, olculen_rol, rol_var, etkin_select, etkin_insert, etkin_update,
etkin_delete, dogrudan_select_girdisi, public_select_girdisi, dogrudan_uyelik,
acl_dokumu`.

**Boş/NULL anlamı:**
- `acl_ontanimli = true` → `relacl` NULL; tablo **hiç** açık yetki almamış,
  yalnız sahip varsayılanı (`acldefault('r', owner)`) geçerli.
- `acl_dokumu IS NULL` → `aclexplode` boş döndü = "kayıt yok". **"Yetki yok" demek değildir.**
- `etkin_* IS NULL` **ve** `rol_var = false` → **rol yok**; hüküm verilemez,
  `false` diye okunmamalı.
- `public_select_girdisi = true` → `anon` satırda görünmese bile PUBLIC
  üzerinden okuyabilir.
- Boş sonuç kümesi **güvenli erişim kanıtı değildir**; önce T-5 ile nesnenin
  var olduğu doğrulanmalı.

**Bilinen sınırlamalar:**
- `has_table_privilege` RLS'i **hesaba katmaz** — satır görünürlüğünü kanıtlamaz (N-4).
- Süper kullanıcı oturumunda `etkin_*` daima `true`.
- Sahip rolü her zaman tam yetkilidir; bu bir açık yetki girdisi değildir.
- `privilege_type` kümesi sürüme bağlıdır (PG17'de `MAINTAIN` de görünür).
- `dogrudan_uyelik` yalnız **doğrudan** üyelik sayısıdır; **dolaylı (zincir)
  üyelikleri kanıtlamaz** → §4.3.

**Çalıştırma uyarısı:** Salt okuma. Tek başına çalıştırılabilir. Çıktı yetkinin
*iddiası* değil *göstergesidir*; §4.3 + T-5 ile birlikte okunmalı.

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

**B-18 notu (bilinçli açık karar):** `isg_veri` üzerinde `anon` yetkisinin
bulunması **tasarımın bilinen açık durumudur** — bu sorgu onu **FAIL olarak
sınıflandırmaz**, "temiz" olarak da sınıflandırmaz; yalnız **ölçer ve raporlar**.
Boş `acl_dokumu` çıktısı güvenli erişim kanıtı sayılmaz.

## 5. T-1b — Sütun düzeyi ACL envanteri (ayrı ifade)

**Amaç:** `attacl` girdilerini tablo düzeyi ACL'den **bağımsız** göstermek.

**Ön koşul:** T-1a ile **birleştirilmez**. İki çıktı toplanmaz.

**Beklenen kolonlar:** `sema, nesne, sira, kolon, ham_attacl, kolon_acl_dokumu`.

**Boş/NULL anlamı:** Boş küme → sütun düzeyinde **hiç** açık yetki yok.
Bu, "erişim yok" değildir (tablo düzeyi yetki ayrı katmandır).

**Bilinen sınırlamalar:** Sütun düzeyi `SELECT(kolon)` verilmiş bir role
`has_table_privilege(..., 'SELECT')` **false** döner. Bu yüzden T-1a ile T-1b
tek bir "etkin yetki" hükmünde **birleştirilmez**.

**Çalıştırma uyarısı:** Salt okuma; tek başına çalıştırılabilir.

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

## 5.1 Üyelik zinciri (T-1a'yı tamamlayan ayrı ifade)

`dogrudan_uyelik` yalnız **doğrudan** üyelikleri sayar. Yetki mirası dolaylı
üyeliklerle de gelir: `has_table_privilege` **mirası içerir**, `aclexplode`
**içermez**. Fark bu sorguda görünür.

**Sınırlama:** Yalnız **birinci seviye** üyelik. Çok seviyeli zincir için
`with recursive` gerekir; bu taslakta kapsam dışı. Ayrıca `inherit_option` /
`set_option` kolonları **PG16+**'dır ve PG15'te hata verir → bu taslakta
kullanılmadı.

**Çalıştırma uyarısı:** Salt okuma; yalnız `anon` üyeliği.

```sql
select m.member::regrole::text as uye_rol,
       m.roleid::regrole::text as ust_rol,
       m.admin_option          as admin_option
  from pg_auth_members m
 where m.member = (select r.oid from pg_roles r where r.rolname = 'anon')
 order by 2;
```

## 6. T-2a — Fonksiyon düzeyi ACL, overload ayrımı ve etkin EXECUTE

**Amaç:** `proacl`'i **ham metin** olarak göstermek, overload'ları
`pg_get_function_identity_arguments()` ile ayrıştırmak, PUBLIC (OID 0)
varsayılan EXECUTE'ını doğrudan `anon` girdisinden **ayırmak**.

**Ön koşul:** Fonksiyon yoksa satır gelmez (hata değil). `20261109` uygulanmamışsa
dört `isg_rol_*` fonksiyonu için **boş** sonuç beklenir.

**Beklenen kolonlar:** `sema, ad, argumanlar, ayni_ad_fonksiyon, prokind,
security_definer, sahip, acl_ontanimli, ham_proacl, olculen_rol, rol_var,
etkin_execute, dogrudan_execute_girdisi, public_execute_girdisi, dogrudan_uyelik,
acl_dokumu`.

**Boş/NULL anlamı:**
- `acl_ontanimli = true` → `proacl` NULL → **`acldefault('f', owner)`** geçerli:
  sahip + **PUBLIC** EXECUTE. Yani `public_execute_girdisi = true` **beklenen**
  durumdur; tek başına "sızıntı" değildir, **varsayılandır** — ama `anon`'un
  EXECUTE edebilmesi için **yeterlidir**.
- `acl_dokumu IS NULL` → kayıt yok (bkz. üstteki varsayılan).
- `etkin_execute IS NULL` + `rol_var = false` → **rol yok**; `false` değildir.
- `dogrudan_execute_girdisi = false` **ama** `etkin_execute = true` → yetki
  PUBLIC veya **üyelik zinciri** üzerinden geliyor; ikisi ayrı raporlanmalı.

**Bilinen sınırlamalar:**
- `has_function_privilege` yalnız **EXECUTE** sorar; `SECURITY DEFINER`
  gövdesinin ne yaptığını **kanıtlamaz**.
- `acldefault('f', owner)` PUBLIC EXECUTE'ı **daima** içerir (PostgreSQL
  varsayılanı). Yani "PUBLIC girdisi var" hükmü tek başına anomali değildir.
- `pg_default_acl` bu sorgunun kapsamı **dışındadır** → §7 (T-2b).

**Çalıştırma uyarısı:** Salt okuma; tek başına çalıştırılabilir. Hedef fonksiyon
adları **repodaki altı fonksiyondan** alınmıştır; tahmin edilmemiştir.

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

## 7. T-2b — `pg_default_acl` (yalnız fonksiyon varsayılanları)

**Amaç:** Yeni oluşturulacak fonksiyonlara **otomatik** verilen EXECUTE'ın
kaynağını göstermek. `20261113` satır 10 bunu "pg_default_acl: postgres /
public / function" olarak tarif ediyor; bu sorgu o iddiayı **ölçer**.

**Ön koşul:** Katalog okuma. Kayıt yoksa (boş küme) → özelleştirilmiş fonksiyon
varsayılanı **tanımlı değil** demektir.

**Beklenen kolonlar:** `tanimlayan_rol, sema, nesne_turu, yetkili, izin,
devredilebilir, ham_defaclacl`.

**Boş/NULL anlamı:**
- Boş küme → varsayılan ACL kaydı yok; PostgreSQL **gömülü** varsayılanı geçerli
  (yeni fonksiyona PUBLIC EXECUTE). Yani "temiz" anlamına **gelmez**.
- `sema = '(TÜM ŞEMALAR)'` → `defaclnamespace = 0`; bu, **tüm şemalar** için
  geçerli olduğu anlamına gelir (yalnız bugünkü şemalar değil, ileride
  oluşturulacaklar dâhil).
- `yetkili IS NULL` → `aclexplode` satır üretmedi (ACL boş); `left join lateral`
  nedeniyle tek satır NULL'larla gelir.
- **`defaclrole` gösterilmeden** bu tablo yorumlanamaz: aynı şema için farklı
  tanımlayıcı rollerin farklı varsayılanları olabilir.

**Bilinen sınırlamalar:**
- `pg_default_acl` yalnız **gelecekteki** nesneleri etkiler; mevcut fonksiyonların
  ACL'ini **değiştirmez** → mevcut durum için T-2a zorunludur.
- `defaclobjtype` PG'de tek baytlık `"char"` tipidir; `'f'` = function,
  `'r'` = table, `'S'` = sequence, `'T'` = type, `'n'` = schema.
- Bu sorgu `20261113`'ün kapsamadığı **tablo** varsayılanlarını **bilinçli olarak
  dışlar** (`defaclobjtype = 'f'`).

**Çalıştırma uyarısı:** Salt okuma; tek başına çalıştırılabilir.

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

### 7.1 B-19 için ayrı ayrı gerekli kanıtlar

`20261113`'ün "anon fonksiyon EXECUTE kapatıldı" iddiası **tek bir sorguyla**
kapanmaz. Aşağıdaki **beş** kanıt ayrı ayrı toplanmalıdır; biri eksikse
**B-19 kapalı sayılmaz**:

| # | Kanıt | Kaynak sorgu | Durum (D-2-C.5-C, §20.2) |
|---|---|---|---|
| 1 | Uygulama **öncesi** ve **sonrası** ACL anlık görüntüsü (dört fonksiyon) | T-2a, iki farklı zamanda | **EKSİK** — tek anlık görüntü var (`09:35:17 UTC`); "önce" görüntüsü yok |
| 2 | `proacl` içinde **doğrudan** `anon` girdisi bulunmaması | T-2a `dogrudan_execute_girdisi = false` | **DOĞRULANDI** — `05_ACL_HAM` (12 satır) yalnız `postgres`/`authenticated`/`service_role` |
| 3 | `has_function_privilege('anon', …, 'EXECUTE') = false` | T-2a `etkin_execute = false` | **DOĞRULANDI** — `07_ETKIN_EXECUTE` 4/4 `false` |
| 4 | `pg_auth_members` üzerinden `anon`'un yetki **mirası almaması** | §5.1 + §4.3 | **DOĞRULANDI** — `09_UYELIK_ANON` `kayit_sayisi = 0` |
| 5 | İlgili migration'ın **gerçekten uygulandığına** dair kanıt | N-8 → ayrı görev | **EKSİK** — N-8 / A-6 **açık** |

**Kritik ayrım:** (2) sağlanıp (3) sağlanmıyorsa yetki PUBLIC veya zincir
üzerinden geliyordur. (2) ve (3) birlikte sağlanıp (5) yoksa "şu an temiz" denir,
"kapatıldı" **denmez**. 18.11.2026 ölçümünde (2), (3) ve (4) birlikte sağlanmıştır;
(1) ve (5) eksik olduğu için hüküm **"ölçüldüğü anda kapalı"**dır, **"kapatıldı"**
değildir (§20.2.4).

## 8. T-3a — Sütun envanteri (`pg_attribute` tabanlı)

**Amaç:** `information_schema.columns`'ın **yetki kapılı** davranışını
aşmak: o görünüm yalnız oturum rolünün erişebildiği tabloların sütunlarını
gösterir; yetki yoksa sütunlar **sessizce kaybolur** ve "şema eksik" gibi
yanlış okunur. `pg_attribute` böyle bir filtre uygulamaz.

**Ön koşul:** Katalog okuma. **Sütun değeri okumaz** — yalnız ad/tip/varsayılan
ifadesi gibi **meta veri** döner.

**Beklenen kolonlar:** `sema, nesne, relkind, sira, kolon, veri_tipi,
not_null, varsayilan, identity, generated, kolon_acl`.

**Boş/NULL anlamı:**
- `varsayilan IS NULL` → sütunun **varsayılanı yok**. `left join pg_attrdef`
  kullanıldığı için bu satır **kaybolmaz** (inner join kullanılsaydı kaybolurdu).
- `relkind = 'p'` → partitioned tablo (ebeveyn). Ebeveynin sütunları **vardır**
  ama **veri tutmaz**; çocuk partition'lar aynı sütunları **tekrar** listeler.
  Bu yüzden **partition ebeveyn/çocuk çift sayımı** olur: toplam sütun sayısı
  tablo sayısıyla çarpılabilir. Sayım yapılacaksa `relkind = 'p'` satırları
  **hariç** tutulmalı veya iki grup ayrı raporlanmalı.
- `kolon_acl IS NULL` → sütun düzeyi açık yetki yok (tablo düzeyinden bağımsız).

**Bilinen sınırlamalar:**
- **`auth.users` sütun kümesi Supabase sürümüne bağlıdır.** Sabit bir "beklenen
  sütun listesi" **oluşturulmadı** ve oluşturulmamalıdır; sürüm yükseltmesinde
  sessizce yanlış FAIL üretir.
- Çıktı **yalnız sütun adı/tipi** içerir; **hiçbir** e-posta, UUID veya kullanıcı
  verisi okunmaz. Yine de `auth` satırları **rapora yapıştırılmamalı**; yalnız
  sapma teşhisi için kullanılmalı.
- View (`relkind='v'`) sütunlarının `atttypid`'i görünüm tanımına göredir;
  `pg_attrdef` genelde boştur.
- Kapsam **altı** nesneyle sınırlıdır (repoda doğrulanmış adlar).

**Çalıştırma uyarısı:** Salt okuma; tek başına çalıştırılabilir.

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

> Not: `pg_type t` join'i `format_type` ile tutarlı bir tip çözümü için
> bırakılmıştır; `t.typname` **bilinçli olarak seçilmemiştir** (gereksiz katalog
> ayrıntısı sızdırmamak için). Kaldırılması da sorguyu bozmaz.

## 9. T-3b — Düşürülmüş sütun sayımı

**Amaç:** `attisdropped = true` sütunları **ayrı** saymak. Düşürülmüş sütunlar
`pg_attribute`'da kalır (`attnum > 0`), bu yüzden T-3a'da **görünmez** ama
sayımlarda karışıklık yaratır. `information_schema` bunları **hiç** göstermez.

**Ön koşul:** T-3a ile aynı kapsam, ayrı ifade.

**Beklenen kolonlar:** `sema, nesne, canli_sutun, dusurulmus_sutun, max_attnum`.

**Boş/NULL anlamı:** Nesne yoksa satır gelmez. `dusurulmus_sutun = 0` → hiç
düşürme yapılmamış (temiz şema geçmişi).

**Bilinen sınırlamalar:** Düşürülmüş sütunun **adı** PostgreSQL'de boşaltılır
(`attname` = `........pg.dropped.N........`); ad üzerinden geçmiş **okunamaz**.
Bu bilinçli bir PG davranışıdır — sütun adı sızıntısını engeller.

**Çalıştırma uyarısı:** Salt okuma; tek başına çalıştırılabilir.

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

## 10. T-4a — `auth.users` erişim kapısı (ölçüm, sayım değil)

**Amaç:** Sayım yapmadan **önce** nesnenin varlığını, oturum rolünü, süper
kullanıcı/BYPASSRLS durumunu ve SELECT yetkisini ölçmek. Böylece yetkisiz
`count(*)` hatası (`42501`) **gizlenmez**, önceden **görülür**.

**Ön koşul:** Katalog okuma. **Veri okumaz**, yalnız `reltuples` **tahminini**
gösterir.

**Beklenen kolonlar:** `nesne_var, relkind, sahip, oturum_rolu, oturum_kullanici,
oturum_superuser, oturum_bypassrls, etkin_select_oturum, anon_var,
anon_etkin_select, authenticated_var, authenticated_etkin_select,
tahmini_satir, reltuples_durumu`.

**Boş/NULL anlamı:**
- `nesne_var = false` → **nesne yok**. Bu, "0 kullanıcı" **değildir**.
- `etkin_select_oturum IS NULL` → nesne yok; yetki hükmü verilemez.
- `etkin_select_oturum = false` → **yetki yok**; T-4b **çalıştırılmamalı**.
- `anon_etkin_select IS NULL` **ve** `anon_var = false` → **rol yok**; `false` değildir.
- `tahmini_satir = -1` → **istatistik hiç toplanmamış** (tablo taranmamış);
  "boş tablo" **değildir**. `reltuples` bir **tahmindir**, kesin sayı değildir.
- `tahmini_satir = 0` → istatistik var ve 0 satır **görünüyor**; yine de T-4b
  ile doğrulanmadan "sıfır kullanıcı" denmez.
- `tahmini_satir IS NULL` + `reltuples_durumu = 'nesne yok …'` → `auth.users`
  yok; sayı **üretilemez** (0 değildir).
- `anon_etkin_select` / `authenticated_etkin_select` **OID tabanlı** hesaplanır:
  rol adı metin olarak `has_table_privilege`'a verilmez, `pg_roles.oid` verilir.
  Böylece rol adı çözümlemesi (search_path/`pg_temp` etkisi) devre dışı kalır.

**Bilinen sınırlamalar:**
- **`postgres` oturum rolü gerçek istemci rolü değildir.** SQL Editor varsayılan
  olarak `postgres` (süper kullanıcı) ile bağlanır; bu oturumda `etkin_select_oturum`
  **daima true**'dur ve RLS **hiç** uygulanmaz. Bu, istemcinin erişebildiğini
  **kanıtlamaz** (N-4).
- `reltuples` `ANALYZE`/`VACUUM` sonrası güncellenir; taze kurulumda `-1`.
- `auth.users` bir Supabase iç nesnesidir; sütun kümesi sürüme bağlıdır.
- Bu sorgu **RLS politikası** durumunu ölçmez; `pg_policies` ayrı iştir (N-4).

**Çalıştırma uyarısı:** Salt okuma. **Tek başına** çalıştırılabilir. Çıktı
"kapı açık mı" sorusunu yanıtlar; T-4b'yi **otomatik tetiklemez**.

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

### 10.1 T-4a sonucuna göre karar tablosu

| T-4a çıktısı | Anlam | Sonraki adım |
|---|---|---|
| `nesne_var = false` | `auth.users` yok (Auth kurulmamış) | T-4b **çalıştırılmaz**; ortam hatası |
| `etkin_select_oturum = false` | oturum rolü okuyamıyor | T-4b **çalıştırılmaz**; yetki hatası |
| `etkin_select_oturum = true`, `oturum_rolu = postgres` | yalnız süper kullanıcı okuyabiliyor | T-4b çalışır ama **istemci kanıtı sayılmaz** |
| `etkin_select_oturum = true`, `authenticated_etkin_select = true` | istemci rolü de okuyabiliyor | T-4b çalışır; **RLS ayrı** (N-4) |
| `nesne_var = true`, `tahmini_satir = -1` | istatistik yok | T-4b gerekli; "0" hükmü **verilemez** |

## 11. T-4b — Ayrı çalıştırılacak sayım (otomatik değil)

**Amaç:** PII içermeyen **toplam** sayı. E-posta adresi, UUID, kimlik **okunmaz**.

**Ön koşul (ZORUNLU):** §10.1 tablosunda "T-4b çalışır" satırı sağlanmış olmalı.
Yetkisiz çalıştırma `42501` verir; bu **hata**, "kullanıcı yok" **değildir**.

**Beklenen kolonlar:** `toplam_kullanici` (+ koşullu: `eposta_dogrulanmis`).

**Boş/NULL anlamı:** `toplam_kullanici = 0` → **gerçekten** sıfır satır (yalnız bu
sorgu bunu kanıtlar). Sorgu hata verirse sonuç **yoktur** — 0 ile karıştırılmaz.

**Bilinen sınırlamalar:**
- `count(*)` RLS'e tabidir; `authenticated` ile çalıştırılırsa **gördüğü**
  satırları sayar, tümünü değil.
- İkinci blok `email_confirmed_at` sütununa bağlıdır; **sütun varlığı önce T-3a
  ile doğrulanmalıdır**. Doğrulanmadan çalıştırılırsa `42703` (undefined column) alınır.

**Çalıştırma uyarısı:** **Elle**, ayrı, kullanıcı kararıyla. Bu görevde
**çalıştırılmadı**.

```sql
-- T-4b/1 — yalnız toplam (sütun adı varsayımı içermez)
select count(*) as toplam_kullanici
  from auth.users;
```

```sql
-- T-4b/2 — KOŞULLU: yalnız T-3a çıktısı email_confirmed_at sütununu
--           doğruladıysa çalıştırılır. Aksi hâlde 42703 hatası verir.
select count(*)                                                 as toplam_kullanici,
       count(*) filter (where u.email_confirmed_at is not null) as eposta_dogrulanmis
  from auth.users u;
```

## 12. T-5 — Nesne varlığı (`to_regclass` tabanlı, `beklenti_tutuyor`)

**Amaç:** Beklenen nesnelerin **varlığını** ölçmek; varlığı **yetki** veya
**migration tamamlanması** ile karıştırmamak.

**Ön koşul:** Katalog okuma. Veri okumaz.

**Beklenen kolonlar:** `nesne, beklenen, kaynak, mevcut, relkind, tur, sahip,
beklenti_tutuyor`.

**`beklenen` değerleri ve kaynağı (yalnız doğrulanmış doküman kararları):**

| Nesne | `beklenen` | Dayanak |
|---|---|---|
| `public.isg_oda` | `VAR` | `20261111_b3_p2_sema_onarim.sql` §1 "ODA SİCİLİ (Model-2)" (oluşturma, satır 76) + §5 "İNDEKSLER" (satır 209) |
| `public.isg_uyelik` | `VAR` | `20261111_b3_p2_sema_onarim.sql` §2 "ÜYELİK TABLOSU (Model-2)" (satır 86) + §3 "SÜTUN ONARIMI (G1)" (satır 112) |
| `public.isg_oda_sahip` | `VAR` | `20261110_b3_anon_kapatma.sql` §3 "Sahiplik tablosu" (satır 44) |
| `public.isg_oda_uyelik` | `VAR` | `20261110_b3_anon_kapatma.sql` §4 "Üyelik tablosu" (satır 58) |
| `auth.users` | `VAR` | Supabase Auth çekirdek nesnesi |
| `public.isg_veri` | **`BELIRSIZ`** | **D-2-C.5-A (K-1/K-2) ile düzeltildi:** DDL **proje belgelerinde vardır** — resmî manuel kurulum kaynağı `KURULUM-BULUT.md` §2 "Tabloyu oluşturma" (L52-58); ayrıca `test/GERCEK-PG-TEST-PLANI.md` §2/4 ve `PLAN-R4-SUPABASE.md` §1 şemayı tarif eder; `yayin/assets/js/bulut.js` L744-756 tarihsel metin. **Yalnız `supabase/migrations/` altında CREATE TABLE yoktur** (bilinçli, §14 K-2). Katalog kanıtı olmadığı için `beklenen` **`BELIRSIZ` bırakıldı** (SQL sabiti bu görevde değiştirilmedi; §19.4 K-3) |

**Boş/NULL anlamı:**
- `mevcut = false` → nesne **yok**. Bu "erişim yok" **değildir** (`to_regclass`
  yetki kontrolü yapmaz).
- `beklenti_tutuyor IS NULL` → `beklenen = 'BELIRSIZ'`; **hüküm verilmez**.
  (Bilinmeyen beklenen değer **tahmin edilmedi**.)
- `sahip IS NULL` **ve** `mevcut = false` → nesne yok; sahip yok.

**Bilinen sınırlamalar:**
- **Varlık kanıtı ≠ migration tamamlanma kanıtı.** `isg_oda_sahip` ve
  `isg_oda_uyelik`'in varlığı, `20261110`'un **tamamen** uygulandığının kesin
  kanıtı **değildir**. Ancak `20261110` `begin` (satır 34) … `commit` (satır 128)
  ile **tek işlem** hâlinde yazılmıştır: blok 3 veya 4'te hata alınırsa tüm
  işlem geri alınır ve tablolar **oluşmaz**. Yine de araya giren bir kısmi
  çalıştırma (blok blok seçip çalıştırma) bu çıkarımı **bozar** → kanıt olarak
  tek başına **yeterli sayılmaz**.
- **`supabase_migrations.schema_migrations` kaydı, SQL Editor ile elle yapılan
  uygulamalarda bulunmayabilir.** Bu tablo yalnız CLI/`supabase db push` ile
  uygulanan migration'ları izler. Kaydın **yokluğu**, uygulanmadığının kanıtı
  değildir; kaydın **varlığı** da elle müdahaleyi dışlamaz.
- Varlık kanıtı, migration tamamlanma kanıtı ve yetki kapanma kanıtı **ayrı
  tutulur** (N-8 → ayrı görev).

**Çalıştırma uyarısı:** Salt okuma; tek başına çalıştırılabilir.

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

## 13. T-5 dört durumlu yorum tablosu

Aşağıdaki tablo **zorunludur**: T-5/T-1/T-2/T-4 çıktıları bu dört durumdan
**birine** yerleştirilmeden yorumlanamaz. Durumlar birbirine karıştırılmaz.

| # | Durum | Ölçüt | Yorum | Yasak çıkarım |
|---|---|---|---|---|
| 1 | **Nesne mevcut + yetki var** | `mevcut = true` **ve** ilgili `etkin_* = true` | Erişim fiilen açık; politika/RLS kararı **ayrı** değerlendirilir | "Güvenli" |
| 2 | **Nesne mevcut + yetki yok** | `mevcut = true` **ve** ilgili `etkin_* = false` | Yetki yok; **RLS nedeniyle erişim yok** ile aynı şey değildir | "Nesne yok" / "tablo silinmiş" |
| 3 | **Nesne mevcut değil** | `mevcut = false` (`to_regclass` NULL) | Nesne hiç yok: migration uygulanmamış veya ad yanlış | "Yetki yok" / "0 satır" |
| 4 | **Sorgu hatası / kanıt yetersiz** | Sorgu hata döndü, `NULL` sonuç, `rol_var = false`, `beklenen = BELIRSIZ` | **Kanıt yok**; hüküm verilmez, ölçüm tekrarlanır | "PASS" / "temiz" / "sorun yok" |

**Kural:** Durum 4 hükmü **asla** 1 veya 2'ye katlanmaz. `NULL`, `false`
**değildir**; boş sonuç, "yetki yok" **değildir**.

| Nesne | Varlık kanıtı | Yetki kanıtı | Migration kanıtı | Bilinen durum |
|---|---|---|---|---|
| `public.isg_veri` | T-5 (`BELIRSIZ`) | T-1a (B-18: `anon` **bilinçli açık**) | **YOK** (migration'larda CREATE TABLE yok; kaynak §14 K-1) | Durum 4 + B-18 açık kararı |
| `public.isg_oda` | T-5 | T-1a | `20261111` | Durum 4 (kanıt eksik) |
| `public.isg_uyelik` | T-5 | T-1a | `20261111` | Durum 4 (kanıt eksik) |
| `public.isg_oda_sahip` | T-5 | T-1a | `20261110` (kısmi) | Durum 4 (kanıt eksik) |
| `public.isg_oda_uyelik` | T-5 | T-1a | `20261110` (kısmi) | Durum 4 (kanıt eksik) |
| `auth.users` | T-5 / T-4a | T-4a | Supabase | Durum 4 (N-4 olmadan PASS yok) |
| 6 fonksiyon (`isg_uye`, `isg_uye_yazar`, 4× `isg_rol_*`) | T-2a | T-2a | `20261109` / `20261112` / `20261113` | Durum 4 (B-19 kanıt 5 eksik) |

> **Not:** "Durum 4" burada **başarısızlık** değil, **henüz kanıtlanmamış**
> demektir. D-2-C.4.3 (RLS/istemci bağlamı) ve N-8 (Git/migration kanıtı)
> tamamlanmadan hiçbir satır 1 veya 2'ye taşınamaz.

## 14. T-6 — Doküman atıf düzeltme tablosu

**Kural (yeni, zorunlu):** Atıf biçimi **`dosya adı + §numara + başlık metni`**.
- Çıplak `§5` **yasaktır**: `20261111` §5 = İNDEKSLER, `20261112` §5 = TABLO
  İZİNLERİ, `20261111` §6 da TABLO İZİNLERİ → aynı numara farklı, aynı başlık
  farklı numara taşır.
- Satır numarası **yalnız** "denetim tarihindeki kanıt konumu" olarak yazılır;
  hareketli çapa olarak kullanılmaz.

| Mevcut atıf | Sorun | Önerilen düzeltme |
|---|---|---|
| `PLAN §2.4` | **GEÇERSİZ.** `PLAN-R4-SUPABASE.md` başlıkları: §1, §2 Hedef, §3 Aşamalar (§29/45/55/66), §4, §5, §6, §7. **§2.4 yok.** | Atıf **kaldırılır**. Yerine: `KURULUM-BULUT.md` §2 "Tabloyu oluşturma" → **resmî manuel kurulum kaynağı (K-1)**. `isg_veri` CREATE TABLE tanımı **proje belgelerinde vardır**, **hiçbir migration dosyasında yoktur**. |
| `PLAN §3` | Eksik: dosya adı ve alt başlık yok; §3 "Aşamalar" içinde 4 alt aşama var. | `PLAN-R4-SUPABASE.md` §3 "Aşamalar" → envanter adımı için tam biçim: `PLAN-R4-SUPABASE.md` §3 / "Aşama 0 — Envanter ve bayraklama (yalnız okuma)". |
| `20261111 §0` | **Geçerli**, ama dosya adı eksik. | `20261111_b3_p2_sema_onarim.sql` §0 "ÖN KOŞULLAR" (denetim tarihinde satır 43). |
| `20261111 §8.1` | **Geçerli**; başlık metni eksik. | `20261111_b3_p2_sema_onarim.sql` §8 "ESKİ ROL ENVANTERİ" → 8.1 "Kanonik olmayan roller (tablo + frekans)" (satır 252). |
| `20261111 §8.4` | **Geçerli**; başlık metni eksik. | `20261111_b3_p2_sema_onarim.sql` §8 → 8.4 "Kurum eşleşmesi denetimi (uyuşmayan satırlar erişim ALMAZ)" (satır 267). |
| `20261112 §5` | **Geçerli ama tehlikeli**: çıplak `§5` iki dosyada iki farklı bölüm. | `20261112_b3_p3_rls_tek_model.sql` §5 "TABLO İZİNLERİ" (satır 187). Karışmaması için `20261111_b3_p2_sema_onarim.sql` §5 "İNDEKSLER" (satır 209) ile **birlikte anılmamalı**. |

**Doğrulanan diğer çapalar (bilgi, başlıklarıyla):**
- `20261111_b3_p2_sema_onarim.sql`: §1 "ODA SİCİLİ (Model-2)" (71), §2 "ÜYELİK TABLOSU (Model-2)" (86), §3 "SÜTUN ONARIMI (G1)" (112), §5 "İNDEKSLER" (209), §6 "TABLO İZİNLERİ" (217), §7 "RLS" (233), §8 "ESKİ ROL ENVANTERİ" (247), §10 "DOĞRULAMA" (302)
- `20261112_b3_p3_rls_tek_model.sql`: §1 "ERİŞİM FONKSİYONLARI" (51), §2 "ESKİ POLİTİKALARIN TEMİZLİĞİ" (123), §3 "POLİTİKALAR (KOMUT BAŞINA)" (144), §4 "DELETE — VARSAYILAN RED" (172), §5 "TABLO İZİNLERİ" (187), §6 "MODEL-1 KALINTILARININ ETKİSİZLEŞTİRİLMESİ" (196), §7 "DOĞRULAMA VE AÇIK RİSK" (214)
- `20261113_b3_p3a_anon_yetki_kapatma.sql`: §1 "`anon` EXECUTE YETKİSİNİ KALDIR" (56), §3 "KAPANIN KANITI (fail-closed kapı)" (73), §4 "UYGULAMA SONRASI DOĞRULAMA" (116), §5 "AÇIK RİSK" (148)

**Başlık biçimi uyarısı:** Bu üç dosyada bölümler `-- ===== N) BAŞLIK =====`
biçiminde; **`§N` işareti dosyada yoktur**, numaralandırma `N)` iledir. Tabloda
`§N` yalnız okunabilirlik için kullanıldı; ana dosyaya işlenirken `N)` biçimi
korunmalıdır (`20261110` ise `-- 3)` / `-- 4)` düz yorum satırı kullanır).

**`isg_veri` DDL kaynakları (düzeltilmiş kayıt — K-1/K-2):**

Önceki sürümde bu tablonun `create table` tanımının "repoda hiçbir dosyada
olmadığı" yazıyordu. **Bu ifade yanlıştı.** Doğrusu: tanım **proje belgelerinde
vardır**, `supabase/migrations/` altındaki **hiçbir migration dosyasında yoktur**.

| Kaynak | Yer | İçerik | Nitelik |
|---|---|---|---|
| `KURULUM-BULUT.md` | §2 "Tabloyu oluşturma" (L52-58) | `create table if not exists public.isg_veri (oda text primary key, veri jsonb not null, guncelleme timestamptz not null default now());` + `alter table public.isg_veri enable row level security;` | **Resmî manuel kurulum kaynağı (K-1)** |
| `test/GERCEK-PG-TEST-PLANI.md` | §2 "Ön koşullar" (L41-42) | Test tablosunun şeması: `oda text primary key, veri jsonb, guncelleme timestamptz` | Test planı karşılığı (K-2) |
| `PLAN-R4-SUPABASE.md` | §1 "Bugünkü durum" (L8-9) | Şema tarifi: `oda` birincil anahtar, `veri jsonb`, `guncelleme timestamptz` | Plan tarifi (DDL değil) |
| `yayin/assets/js/bulut.js` | L744-756 | Tarihsel CREATE TABLE + `isg_veri_anon` policy (`for all to anon using (true) with check (true)`) | **Tarihsel**; 2.29.0 (B3) ile istemciden kaldırıldı |
| `supabase/migrations/20261109…20261113` | — | `isg_veri` için **CREATE TABLE yok**; yalnız *kullanım* (`20261110`: `revoke all on table public.isg_veri from anon` + `isg_veri_anon` policy'sinin düşürülmesi; `20261112`: üyelik tabanlı policy/grant; `20261111`: yalnız yorum — "`isg_veri` şeması DEĞİŞTİRİLMEZ", L73) | **Bilinçli** olarak belgelenmiş durum (K-2) |

**K-1 — resmî kurulum kaynağı kararı (kullanıcı onayı, 18.11.2026):**

`KURULUM-BULUT.md` §2 "Tabloyu oluşturma", `public.isg_veri` için **resmî manuel
kurulum kaynağı** kabul edilmiştir. Kapsamı: (1) CREATE TABLE tanımı, (2)
başlangıç şeması, (3) RLS etkinleştirme talimatı, (4) manuel kurulumun
**migration dışında** yürütüldüğünün belgelenmesi.

`KURULUM-BULUT.md` §2 (L48-59) kurulumu **SQL Editor → New query → elle
çalıştırma** olarak tarif eder; bu adım `supabase/migrations/` akışının
**dışındadır**. Bu nedenle bu tablo için "migration uygulandı" kanıtı (A-6)
**hiçbir zaman** oluşmayacaktır; kurulum kanıtı yalnız **katalogdan** alınabilir.

**K-1 aşağıdakileri KANITLAMAZ:**

| # | Kanıtlanmayan husus |
|---|---|
| 1 | Tablonun bugün **test** projesinde mevcut olduğu |
| 2 | Tablonun bugün **canlı** projede mevcut olduğu |
| 3 | Sütunların bugün belgeyle **aynı** olduğu |
| 4 | RLS'in bugün **etkin** olduğu |
| 5 | Herhangi bir **policy**'nin bugün mevcut olduğu |
| 6 | `anon` erişiminin bugün **açık veya kapalı** olduğu |
| 7 | Önceki kurulumun **hangi proje ve tarihte** kesin olarak uygulandığı |

**K-2 — manuel kurulum karar kaydı:** Kurulum türü **migration dışı manuel
kurulumdur**. Resmî kaynak `KURULUM-BULUT.md` §2 "Tabloyu oluşturma"; test
karşılığı `test/GERCEK-PG-TEST-PLANI.md` §2 "Ön koşullar" / §4. Migration
dosyalarında CREATE TABLE bulunmaması **bilinçli** olarak belgelenmiştir. Gerçek
kurulum kanıtı ayrıca **test veritabanının kataloğundan** alınacaktır (A-2 / A-3).

**K-3 — yeni migration kararı ertelendi (kullanıcı onayı, 18.11.2026):** Yeni
`isg_veri` migration'ı bu aşamada **oluşturulmayacaktır**. Mevcut manuel kurulum
kaynağı kabul edilmiştir. Test veritabanının gerçek şema ve izin durumu
doğrulanmadan migration **tasarımı veya uygulaması** yapılmayacaktır. Bu karar;
migration oluşturma **izni değildir**, mevcut migration dosyalarını veya sırasını
**değiştirmez**, migration uygulama ya da Git commit kararı **değildir**.

**RLS/policy belge çelişkisi (K-1/K-2 ile ÇÖZÜLMEDİ):** `KURULUM-BULUT.md`
L14-15 "tablo `public.isg_veri` + **RLS politikası çalışıyor**" derken, aynı
dosyanın L61-65'i "RLS açıktır ama **politika yoktur**" diyor. İki ifade aynı
dosyada bağdaşmaz. Bu görevde dosya **değiştirilmedi**; hangi ifadenin tarihsel
olarak doğru olduğuna **karar verilmedi**; policy varlığı **varsayılmadı**;
`anon` erişiminin açık veya kapalı olduğu **çıkarılmadı**. Durum, test
projesinin katalog çıktısıyla (T-1a + `pg_policies` + `pg_class.relrowsecurity`)
doğrulanmalıdır → **A-3 açık**.

## 15. B-18 / B-19 kanıt koşulları

### 15.1 B-18 — `isg_veri` üzerinde `anon` erişimi

| Konu | Durum | Gerekçe |
|---|---|---|
| Sınıflandırma | **Bilinçli açık karar** (ne FAIL, ne temiz) | `20261110` dosyası düzeltmeyi **planlar**, `20261113` satır 158-160 bunun **kapsam dışı** olduğunu açıkça yazar. |
| Ölçüm | T-1a (`anon` satırı) + T-1b (sütun ACL) | Ölçüm var; **karar** yok. |
| Kapanış koşulu | Kullanıcı kararı + `20261110`ün uygulanması + uygulama sonrası T-1a kanıtı | Bu görevde **sağlanmadı**. |

**Yasak:** Boş ACL çıktısını "güvenli erişim kanıtı" saymak; `anon` satırının
yokluğunu "yetki kaldırıldı" diye okumak (rol yoksa satır da yoktur → §13 Durum 4).

### 15.2 B-19 — `anon` fonksiyon EXECUTE kapanışı

Kanıt koşulları §7.1'de tanımlandı. Ek olarak:

| # | Eksik olan | Bu taslak (D-2-C.4.2) sağlayabilir mi? | Durum (D-2-C.5-C, §20.2) |
|---|---|---|---|
| 1 | Önce/sonra anlık görüntü | **Hayır** — sorgu çalıştırma yasak | **EKSİK** — yalnız tek anlık görüntü (`09:35:17 UTC`) |
| 2 | `proacl`'de doğrudan `anon` yok | **Hayır** — çalıştırma yasak | **SAĞLANDI** — `05_ACL_HAM` dört fonksiyonda `anon` girdisi yok |
| 3 | `has_function_privilege = false` | **Hayır** — çalıştırma yasak | **SAĞLANDI** — `07_ETKIN_EXECUTE` anon `false` (4/4) |
| 4 | `pg_auth_members` mirası yok | **Hayır** — çalıştırma yasak | **SAĞLANDI** — `09_UYELIK_ANON` `kayit_sayisi = 0` |
| 5 | Migration uygulandı kanıtı | **Hayır** — N-8 ayrı görev | **EKSİK** — N-8 açık |

**Sonuç:** B-19 bu görevde **kapatılamaz** ve **kapatılmış sayılmadı**. Taslak
yalnız **ölçüm araçlarını** hazırlar. Ayrıca §3.1'deki `20261109` ↔ `20261113`
çelişkisi çözülmeden B-19 için **tek bir tutarlı anlatı** kurulamaz.

**D-2-C.5-C güncellemesi (18.11.2026):** (2), (3) ve (4) artık **gerçek çıktıyla**
sağlanmıştır; ancak (1) ve (5) eksik olduğu için B-19 **hâlâ kapalı sayılmaz**
(§20.2.4). A-4 **açık** kalır.

## 16. N-1 … N-8 durum tablosu

| No | Bulgu | Durum (bu görev sonunda) | Kapanış koşulu |
|---|---|---|---|
| N-1 | `isg_veri` ACL'i B-18 kapsamında ölçülmüyor | **AÇIK** — T-1a/T-1b taslağı hazır | Ölçüm çalıştırılmalı (kullanıcı) |
| N-2 | `role_table_grants` PUBLIC'i gizler | **TASLAKTA GİDERİLDİ** — `aclexplode` + `grantee = 0` | — |
| N-3 | `information_schema.columns` yetki kapılı | **TASLAKTA GİDERİLDİ** — `pg_attribute` | — |
| N-4 | RLS istemci bağlamında kanıtlanmıyor (`set local role` yok) | **AÇIK — kapsam dışı** | **D-2-C.4.3** |
| N-5 | `isg_veri` DDL'i **migration'larda** yok (proje belgelerinde var); manuel kurulum kararı yazılı değildi | **KISMEN KAPANDI (K-1/K-2)** — resmî manuel kurulum kaynağı `KURULUM-BULUT.md` §2 olarak belgelendi. **Gerçek şema/ACL/RLS kanıtı AÇIK** | Test projesi katalog kanıtı (A-2 / A-3) |
| N-6 | `auth.users` sayımı yetki kapısız çalıştırılıyordu | **TASLAKTA GİDERİLDİ** — T-4a/T-4b ayrımı | — |
| N-7 | `§5` çakışması (20261111 İNDEKSLER ↔ 20261112 TABLO İZİNLERİ) | **TASLAKTA KURALANDI** — §14 | Ana dosyaya uygulanması (kullanıcı) |
| N-8 | `20261113` untracked; `MIGRASYON-DURUM.md` modified | **AÇIK — kapsam dışı** | **Ayrı Git/kanıt görevi** |

**N-5 ayrıntısı (K-1/K-2 ile karara bağlandı, kanıt açık):** `isg_veri` için üç
seçenek vardı: (a) DDL repoya eklenir, (b) "elle kurulum" kararı bir belgeye
yazılır, (c) tablo kullanımdan kaldırılır. **Kullanıcı (b)'yi seçti** ve kaynağı
`KURULUM-BULUT.md` §2 "Tabloyu oluşturma" olarak sabitledi (K-1); manuel kurulum
türü ve gerçek kanıtın katalogdan alınacağı kayda geçti (K-2). Yeni migration
oluşturma seçeneği (a) **ertelendi** (K-3). Bu kararlar tablonun bugün var
olduğunu, RLS'in etkin olduğunu veya policy bulunduğunu **kanıtlamaz**; ayrıntı
ve kanıtlanmayan hususlar listesi §14 "K-1" altındadır. `KURULUM-BULUT.md`
L14-15 ↔ L61-65 RLS/policy çelişkisi **açık kalır** (§14 son paragraf).

**N-8 ayrıntısı:** `20261113` **untracked** (`??`), `MIGRASYON-DURUM.md`
**modified** (commit edilmemiş). Bu görevde `git add`, commit, `MIGRASYON-DURUM.md`
düzenlemesi **yapılmadı**; çalışma ağacına **dokunulmadı**.

## 17. D-2-C.4.3 için açık konular (RLS / istemci bağlamı)

Bu görevde **kapsam dışı** tutuldu; hiçbir RLS adımı T-1…T-5 bloklarına
**karıştırılmadı**.

| # | Açık konu | Neden ayrı görev |
|---|---|---|
| 1 | `pg_policies` envanteri (`polname, roles, cmd, qual, with_check`) | Politika metni okuma ayrı bir analiz gerektirir |
| 2 | `relrowsecurity` / `relforcerowsecurity` durumu | Envanter değil, **yapılandırma** kanıtı |
| 3 | `set local role …` ile istemci rolü taklidi | **Oturum durumu değiştirir**; salt-okuma envanterine karışamaz |
| 4 | `request.jwt.claims` ile `auth.uid()` simülasyonu | İstemci bağlamı; `BEGIN/ROLLBACK` zorunlu |
| 5 | PG2/PG3/PG7 senaryolarının istemci bağlamında doğrulanması | **Bu yapılmadan kesin PASS verilemez** |
| 6 | `isg_veri` üzerinde `anon` REST çağrısı kanıtı | Ağ çağrısı bu görevde yasak |

**Kural:** PG2/PG3/PG7 için bu taslaktan **PASS üretilmedi** ve üretilmeyecek.
T-1/T-2/T-4'ün `etkin_*` kolonları **yalnız yetki** ölçer, **satır görünürlüğü**
ölçmez.

## 18. D-2-C.5'e geçiş koşulları

D-2-C.5 (uygulama/karar aşaması) aşağıdakilerin **tümü** sağlanmadan başlamaz:

| # | Koşul | Durum |
|---|---|---|
| 1 | Bu taslağın kullanıcı tarafından **onaylanması** | **BEKLİYOR** |
| 2 | N-1 kapanışı: B-18 için `anon` + `isg_veri` ölçümü alınmış olması | **AÇIK** |
| 3 | N-4 çözümü: RLS istemci bağlamında kanıtlanmış (D-2-C.4.3) | **AÇIK** |
| 4 | N-8: `20261113` + `MIGRASYON-DURUM.md` commit edilmiş (ayrı görev) | **AÇIK** |
| 5 | N-5: `isg_veri` "elle kurulum" kararı yazılı hâle gelmiş | **KISMEN** — belge kararı verildi (K-1/K-2, §14); gerçek şema/ACL/RLS kanıtı **AÇIK** (A-2) |
| 6 | A-1 (`20261109` DDL niyeti ↔ `20261113` katalog gözlemi) için kullanıcı kararı | **KARAR VERİLDİ (K-4)** — "çelişki" tanımı kaldırıldı (§3.1); güncel katalog kanıtı **KISMEN ALINDI** (§20.2); önce/sonra ve migration kanıtı **AÇIK** (A-1/A-4) |
| 7 | T-6 atıf biçiminin (§14) ana dosyaya uygulanmış olması | **UYGULANDI** (D-2-C.4.3; ayrıntı §20 A-7) |

**Not:** (1) sağlanmadan hiçbir blok canlıya uygulanmaz. (3) sağlanmadan hiçbir
RLS hükmü verilmez. (4) sağlanmadan hiçbir migration "uygulandı" sayılmaz.

## 19. İkinci geçiş — statik denetim sonuçları

**Denetim tarihi:** 17.11.2026 (ikinci geçiş)
**Yöntem:** Yalnız dosya okuma + yerel metin taraması. **Hiçbir SQL çalıştırılmadı**,
hiçbir veritabanına bağlanılmadı, `psql`/`supabase` çağrılmadı, `npm` çalıştırılmadı.
Bu bölümdeki hiçbir satır "sorgu doğru çalışıyor" **kanıtı değildir**; yalnız
*statik* tutarlılık denetimidir.

### 19.1 Blok envanteri (tarama çıktısı)

Tarama: ` ```sql ` ile başlayan bloklar sırayla çıkarıldı; her blok için
parantez dengesi, noktalı virgül sayısı, `select *` kullanımı ve ilk token
kontrol edildi.

| Blok | Bölüm | İlk token | Parantez (aç/kapa) | `;` | `select *` |
|---|---|---|---|---|---|
| 1 | §4 T-1a | `with` | 36/36 | 1 | yok |
| 2 | §5 T-1b | `select` | 9/9 | 1 | yok |
| 3 | §5.1 üyelik | `select` | 1/1 | 1 | yok |
| 4 | §6 T-2a | `with` | 34/34 | 1 | yok |
| 5 | §7 T-2b | `select` | 5/5 | 1 | yok |
| 6 | §8 T-3a | `select` | 7/7 | 1 | yok |
| 7 | §9 T-3b | `select` | 10/10 | 1 | yok |
| 8 | §10 T-4a | `with` | 36/36 | 1 | yok |
| 9 | §11 T-4b/1 | `--` (yorum) | 2/2 | 1 | yok |
| 10 | §11 T-4b/2 | `--` (yorum) | 3/3 | 1 | yok |
| 11 | §12 T-5 | `with` | 20/20 | 2 | yok |

**Sonuç:** 11 blok, hepsi `select`/`with … select` tabanlı. Blok 11'deki **ikinci
noktalı virgül ifade ayırıcı değildir**: `'DDL repoda yok; elle kurulum karari
yazili degil'` **string sabitinin içindedir**. Yani hiçbir blokta birden fazla
ifade yoktur.

**Kod/kod-dışı ayrımı:** SQL blokları içinde **ifade metni saf ASCII**'dir.
Blok 5, 9 ve 10'da görülen ASCII dışı karakterler **yalnız `--` yorum
satırlarındaki Türkçe harflerdir** (ör. "koşullu"). Bunlar dize sabiti değildir,
derleyiciyi etkilemez; ancak istemci kodlaması UTF-8 olmalıdır.

**Dosya kodlaması (statik kontrol):** UTF-8, **BOM yok**, satır sonu CRLF;
dosya, son içerik satırından sonra tek satır sonuyla biter (artık boş satır yok).
**Çift kodlama izi yoktur**; `U+FFFD` (kayıp karakter) sayısı **0**.

### 19.2 Anahtar kelime taraması (DDL/DML)

`insert|update|delete|create|alter|drop|grant|revoke|truncate|copy|call|do $$`
deseni tüm bloklarda arandı. **Tek eşleşmeler** `'UPDATE'` ve `'DELETE'`
**string sabitleridir** — `has_table_privilege(..., 'UPDATE')` ve
`(..., 'DELETE')` yetki adları (T-1a). Bunlar DML **değildir**; hiçbir satır
yazmaz veya silmez. Başka eşleşme yoktur.

Doğrulama kuralı: bir anahtar kelime **yalnız tek tırnak içinde** geçiyorsa
ifade değildir. Bu kural bu dosyada iki kez uygulandı (T-1a, T-5).

### 19.3 İkinci geçişte bulunan ve düzeltilen kusurlar

| # | Kusur | Etki | Düzeltme |
|---|---|---|---|
| S-1 | `string_agg(... order by x.privilege_type)` üç yerde (T-1a, T-1b, T-2a) yalnız yetki adına göre sıralıyordu | Aynı yetki birden çok grantee'de varsa `acl_dokumu` metni **deterministik değil** → iki çalıştırma farklı metin üretebilir | `order by x.privilege_type, x.grantee` yapıldı |
| S-2 | T-4a'da `has_table_privilege('anon', …)` ve `('authenticated', …)` **rol adı metniyle** çağrılıyordu | Ad çözümlemesi `search_path`/`pg_temp` etkisine açık; ayrıca `(name, oid, text)` ile `(text, text, text)` arasında çözüm belirsizliği riski | `pg_roles.oid` **alt sorgusuyla** OID tabanlı çağrıya geçildi (`(oid, oid, text)` imzası) |
| S-3 | T-4a'da `authenticated_var` **iki kez** seçiliyordu (kopyala-yapıştır artığı) | Yinelenen kolon adı → istemcide/`view` tanımında çakışma | Tek tanıma indirildi, `rol` CTE'si eklendi |
| S-4 | T-4a'da `reltuples` NULL (nesne yok) durumu `CASE`'te **karşılanmıyordu** | `nesne yok` iken `reltuples_durumu` NULL dönüyordu; "0" ile karışma riski | `is null → 'nesne yok (tahmin uretilemez)'` dalı eklendi |
| S-5 | T-4a `nesne` CTE'sinde kullanılmayan `c.relpages` seçiliyordu | Gereksiz katalog ayrıntısı | Kaldırıldı |
| S-6 | T-5 `kaynak` metni `isg_oda` için `20261111 §2` diyordu | `20261111` §2 = "ÜYELİK TABLOSU"; `isg_oda` **§1 "ODA SİCİLİ" (satır 76)** içinde oluşturulur → **yanlış bölüm atfı** | §1 + §5 olarak düzeltildi; T-5 dört satırın tamamı başlık + satır çapasıyla yeniden yazıldı; SQL string'lerinde `§` yerine ASCII `bol.N` kullanıldı |

**Not:** S-1…S-6 **çalıştırma ile doğrulanmadı**. Bunlar statik okuma
bulgusudur; canlı davranış `D-2-C.4.3`'te ölçülmelidir.

### 19.4 Bilinçli olarak düzeltilmeyen noktalar

| # | Nokta | Neden dokunulmadı |
|---|---|---|
| K-1 | T-1b `where a.attacl is not null` | Bu bir **envanter**: yalnız *var olan* sütun ACL'lerini listeler. Boş küme "sütun yetkisi yok" demektir, "erişim yok" değil — §5 metninde yazılı. Filtre kaldırılırsa tüm sütunlar için yüzlerce NULL satır gelir, okunabilirlik düşer |
| K-2 | T-2a `p.prokind = 'f'` | Prosedür/aggregate/window fonksiyonları **kapsam dışı**; repoda doğrulanmış altı fonksiyonun hepsi `f`. Genişletme `D-2-C.4.3` açık konusu (§17) |
| K-3 | T-5 `beklenen = 'BELIRSIZ'` | DDL artık **proje belgelerinde** (`KURULUM-BULUT.md` §2, K-1) bulunduğu belgelendi; ancak **katalog kanıtı yoktur** (tablo/RLS/policy durumu ölçülmedi). `VAR` yazmak doğrulanmamış bir iddia olurdu → **SQL sabiti bilinçli olarak `BELIRSIZ` bırakıldı**; A-2 katalog kanıtı gelince güncellenecektir (K-3 = yeni migration ertelendi, §14) |
| K-4 | §5.1 yalnız birinci seviye üyelik | `with recursive` + `inherit_option`/`set_option` **PG16+** bağımlılığı getirir; hedef sürüm doğrulanmadı. Sınırlama metinde yazılı |
| K-5 | T-4b iki ayrı blok | `email_confirmed_at` sütun varlığı **kanıtlanmadı**; tek blokta birleştirmek doğrulanmamış sütun varsayımı olurdu (`42703` riski) |
| K-6 | Line numarası verme | Satır numaraları **denetim tarihine** bağlıdır; ana dosya değişince kayar. Bu yüzden T-6'da **bölüm + başlık** esas alındı, satır no yalnız çapa olarak verildi (§14) |

### 19.5 Denetlenemeyen (kanıtlanamayan) noktalar

Aşağıdakiler bu ortamda **doğrulanamaz**; taslakta iddia edilmemiştir:

| # | Nokta | Neden denetlenemedi |
|---|---|---|
| D-1 | Sorguların PostgreSQL'de **sözdizimsel** geçerliliği | Hiçbir DB bağlantısı kurulmadı; `psql`/`PGHOST` yok. Parantez dengesi ve token taraması **sözdizimi kanıtı değildir** |
| D-2 | `has_table_privilege` / `has_function_privilege` **imza çözümü** | Sunucu sürümü doğrulanmadı; `(oid, oid, text)` imzasının varlığı PG sürümüne bağlı kabul edildi (PG 9.0+ için geçerli olduğu **varsayıldı**, ölçülmedi) |
| D-3 | `to_regclass('public.isg_oda')` çıktısı | Nesnelerin gerçekten var olduğu **kanıtlanmadı**; repodaki DDL metni ≠ uygulanmış şema (N-8) |
| D-4 | `auth.users` sütun kümesi | Supabase sürümüne bağlı; repo içinde tanım yok |
| D-5 | `relkind`/`reltuples` gerçek değerleri | Katalog okuması yapılmadı |
| D-6 | `pg_default_acl` kaydının varlığı | `20261113` satır 10'daki iddia **yalnız doküman iddiası**; T-2b onu ölçer, bu taslak **doğrulamaz** |

**Yorum:** D-1 ve D-2 nedeniyle bu dosya "test edilmiş SQL" olarak
**etiketlenemez**. Etiketi: *statik olarak gözden geçirilmiş taslak*.

### 19.6 Taramaların yeniden üretilmesi (salt okuma)

Aşağıdaki komutlar **yalnız okur**; hiçbiri dosyayı değiştirmez, DB'ye gitmez.
PowerShell (Windows), depo kökünde çalıştırılır:

```powershell
# .NET API'leri PowerShell'in geçerli dizinini izlemeyebilir → mutlak yol kullan
$p = (Resolve-Path 'test\D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md').Path
$t = [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8)   # BOM'suz okuma
# 1) bölüm başlıkları
($t -split "`r`n") | Select-String '^## ' | ForEach-Object { "$($_.LineNumber): $($_.Line)" }
# 2) blok envanteri + parantez/noktalı virgül/select *
$in=$false; $n=0; $cur=''
foreach($l in ($t -split "`r`n")){
  if($l -match '^```sql'){ $in=$true; $n++; $cur=''; continue }
  if($in -and $l -match '^```\s*$'){ $in=$false
    "{0}: par {1}/{2} ; {3}" -f $n,([regex]::Matches($cur,'\(')).Count,
      ([regex]::Matches($cur,'\)')).Count,([regex]::Matches($cur,';')).Count; continue }
  if($in){ $cur += $l + "`n" } }
# 3) DDL/DML anahtar kelime taraması — TÜM dosya (metin dâhil)
foreach($k in @('(?i)\binsert\s+into\b','(?i)\bdelete\s+from\b','(?i)\bupdate\s+\w+\s+set\b',
                '(?i)\bgrant\s+\w','(?i)\brevoke\s+\w','(?i)\btruncate\b','(?i)\bselect\s+\*')){
  "$k => $((([regex]::Matches($t,$k))).Count)" }
# 4) aynı tarama YALNIZ sql blokları içinde (asıl ölçüm bu)
$in=$false; $buf=''
foreach($l in ($t -split "`r`n")){
  if($l -match '^```sql'){ $in=$true; continue }
  if($in -and $l -match '^```\s*$'){ $in=$false; continue }
  if($in){ $buf += $l + "`n" } }
foreach($k in @('(?i)\binsert\s+into\b','(?i)\bdelete\s+from\b','(?i)\bupdate\s+\w+\s+set\b',
                '(?i)\bgrant\s+\w','(?i)\brevoke\s+\w','(?i)\btruncate\b','(?i)\bselect\s+\*',
                '(?i)\bdrop\s+table\b','(?i)\balter\s+table\b','(?i)\bcreate\s+(table|function|index)\b')){
  "BLOK $k => $((([regex]::Matches($buf,$k))).Count)" }
```

**Beklenen çıktı (17.11.2026):**

- 22 `##` başlığı (1…21 + `## 5.1`).
- 11 blok; **her blokta parantez dengesi eşit** (1:36/36, 2:9/9, 3:1/1, 4:34/34,
  5:5/5, 6:7/7, 7:10/10, 8:36/36, 9:2/2, 10:3/3, 11:20/20); `;` her blokta 1,
  **blok 11'de 2** (ikincisi dize sabiti içinde).
- **Adım 4 (asıl ölçüm): 10 desenin tamamı `0`.** Yani SQL bloklarında hiçbir
  DDL/DML anahtar kelimesi ve hiçbir `select *` yoktur.
- Adım 3 (tüm dosya) sıfır **dönmez**: bu bölümün kendi desen listesi ve örnek
  komutu da taranan metnin içindedir. Sayılar bu yüzden **kendine referanslıdır**
  (her düzenlemede değişir) ve burada **sabit değer olarak yazılmaz**; ölçüt
  adım 4'tür.

> **Uyarı:** `Get-Content`/`Set-Content` bu dosyada **kullanılmamalıdır**;
> Windows PowerShell 5.1 varsayılan kodlaması (CP1254) Türkçe karakterleri
> bozar. Okuma/yazma daima `[IO.File]::ReadAllText/WriteAllText` +
> `UTF8Encoding($false)` ile yapılmalıdır. Bu uyarı, bu oturumda bir kez
> yaşanan kodlama kaymasını önlemek için yazılmıştır (**`U+FFFD` = 0**, çift
> kodlama izi yok — kayma tam olarak geri alındı).

---

## 20. Kullanıcı kararı bekleyen açık maddeler

Aşağıdaki maddeler **kapatılmadı**; hiçbiri bu taslakta varsayımla
doldurulmadı.

| # | Açık madde | Neden kapatılamadı | Gereken karar / kanıt | Bağlı bölüm |
|---|---|---|---|---|
| A-1 | `anon` fonksiyon EXECUTE — **DDL niyeti ↔ katalog gözlemi farkı** (K-4 ile yeniden tanımlandı; "çelişki" hükmü **kaldırıldı**) | `20261109` L174-181 yalnız `PUBLIC`'ten yetki geri alıp `authenticated, service_role`'e veriyor (`anon` adı geçmiyor); `20261113` L9-12 kök nedeni `pg_default_acl`'in yeni fonksiyona doğrudan `anon=X` yazması olarak açıklıyor, L14-20 önceki test gözlemlerini (V-2/V-3/Ö-2/Ö-3/Ö-5) **aktarıyor**. **İki kaynak aynı anda doğru olabilir**; ham test çıktıları repoda yoktu — 18.11.2026 CSV çıktısı alındı (§20.2), ancak bu çıktı **proje kimliğini** (Reference ID) kanıtlamaz | **18.11.2026: KISMEN ALINDI (§20.2).** T-2a (`proacl`, etkin EXECUTE), T-2b (`pg_default_acl`) ve `pg_auth_members` (`09_UYELIK_ANON`) **aynı** çıktıda geldi; (1) önce/sonra ve (5) migration uygulama kanıtı **eksik**. A-1 **kapatılmadı** — "yetki kapatıldı" denmez, "ölçüldüğü anda kapalı" denir | §3.1, §6, §7.1, §20.2 |
| A-2 | `isg_veri` beklenen durumu — **KISMEN KAPANDI (K-1/K-2)** | Önceki "DDL repoda hiçbir dosyada yok" ifadesi **yanlıştı**: DDL `KURULUM-BULUT.md` §2'de (L52-58) var; `test/GERCEK-PG-TEST-PLANI.md` §2/4 ve `PLAN-R4-SUPABASE.md` §1 şemayı tarif ediyor; `yayin/assets/js/bulut.js` L744-756 tarihsel metin. **Migration dosyalarında yok.** `PLAN §2.4` atfı geçersiz | Karar verildi: resmî manuel kurulum kaynağı `KURULUM-BULUT.md` §2. **Kalan kanıt:** test projesinde tablo varlığı, sütunlar, `relacl`/`attacl`, `relrowsecurity`, `pg_policies`. K-3 gereği yeni migration **ertelendi** | §3.1, §12, §14 |
| A-3 | B-18 (`anon` + `isg_veri`) | Ölçüm sorgusu **yasak** (bu görevde çalıştırma yok); N-8 ayrı görev | `anon` → `isg_veri` SELECT ölçümü **ayrı onaylı** bir oturumda alınmalı | §15, §16 |
| A-4 | B-19 (`anon` fonksiyon EXECUTE kapatıldı) | Tek sorguyla kapanmaz; **beş ayrı kanıt** gerekiyor (§7.1). (5) N-8'e bağlı | Beş kanıtın tamamı toplanmadan "kapandı" **denmez** | §7.1, §15 |
| A-5 | N-4 (RLS istemci bağlamı) | `set local role` + `request.jwt.claims` + `BEGIN/ROLLBACK` gerekir → D-2-C.4.3 | Ayrı görev planlanmalı; **bu taslakta yer almaz** | §1, §17 |
| A-6 | N-8 (migration uygulama kanıtı) | `20261113` untracked (`??`), `MIGRASYON-DURUM.md` modified; Git işlemi bu görevde **yasak** | Commit/PR kararı kullanıcıya ait; sonra `supabase_migrations.schema_migrations` **tek başına yeterli değildir** (elle uygulama) | §3.1, §12, §16 |
| A-7 | T-6 atıflarının ana dosyaya uygulanması | **UYGULANDI** (D-2-C.4.3): (1) T-6 kaynak atıfları `PG-ORTAM-ONKONTROL.sql` içine aktarıldı; (2) `PLAN §2.4` geçersiz atfı yorumlarda düzeltildi; (3) L75 string sabiti kullanıcı onayıyla `YOK (elle kurulum — belge kararı bekliyor)` olarak güncellendi; (4) çalıştırılabilir SQL ifadelerinin değişmediği statik diff kontrolüyle doğrulandı; (5) SQL veya veritabanı işlemi yapılmadı | A-7'nin kapanması `isg_veri` kurulumunun tamamlandığı **anlamına gelmez**; DDL yalnız **proje belgelerinde** (K-1: `KURULUM-BULUT.md` §2), migration'larda **yok**; gerçek kurulum durumu **belirsizdir** (bkz. A-2, §18/5) | §14, §18/7 |
| A-8 | PG sürümü | Ne `PLAN-R4-SUPABASE.md` ne migration'larda sürüm sabitlemesi doğrulandı; `aclexplode`, `attacl`, `prokind`, `defaclnamespace = 0` semantiği sürüme duyarlı | Hedef sürüm yazılı hâle gelmeli (ör. `select version()` ayrı onaylı oturumda) | §5.1, §6, §7 |

**Karar kuralı:** A-1 … A-8'den herhangi biri "kapandı" sayılmadan D-2-C.5
başlamaz (§18). Bu tablo, §18 tablosunun **gerekçeli** hâlidir.

### 20.1 Verilen kararlar — D-2-C.5-A (18.11.2026)

Bu görevde **yalnız dokümantasyon** kararları verildi; hiçbir ölçüm, migration
veya Git işlemi yapılmadı.

| Karar | Konu | Sonuç | Belgelendiği yer | Ne **kanıtlamaz / ne değildir** |
|---|---|---|---|---|
| **K-4** | A-1 tanımı | "İki kaynak çelişiyor, aynı anda doğru olamaz" hükmü **kaldırıldı**. Yeni tanım: **DDL niyeti ile test veritabanında raporlanan katalog gözlemi arasındaki fark**; olası kök neden `pg_default_acl`'de doğrudan `anon` yetkisi | §3.1 (K-4 notu + kanıt katmanları tablosu), §20/A-1 | Güncel `anon` EXECUTE durumunu; migration'ın uygulandığını; yetkinin kapalı olduğunu |
| **K-1** | `isg_veri` kurulum kaynağı | `KURULUM-BULUT.md` §2 "Tabloyu oluşturma" **resmî manuel kurulum kaynağı** kabul edildi (CREATE TABLE + başlangıç şeması + RLS etkinleştirme + migration dışı yürütme) | §14 "K-1" (kapsam + 7 maddelik "kanıtlamaz" listesi), §16/N-5, §20/A-2 | Tablonun, sütunların, RLS'in veya policy'nin bugün var olduğunu |
| **K-2** | Manuel kurulum kaydı | Kurulum türü **migration dışı manuel kurulum** olarak kalıcı kayda geçti; test karşılığı `test/GERCEK-PG-TEST-PLANI.md` §2/4; migration'larda CREATE TABLE bulunmaması **bilinçli**; gerçek kanıt katalogdan alınacak | §14 "K-2", §16/N-5 | Kurulumun hangi proje ve tarihte yapıldığını |
| **K-3** | Yeni migration | **ERTELENDİ** — test veritabanının gerçek şema ve izin durumu doğrulanmadan `isg_veri` migration'ı tasarlanmayacak/uygulanmayacak | §14 "K-3", §20/A-2 | Migration oluşturma izni **değildir**; dosya/sıra değişikliği, migration uygulama veya Git commit kararı **değildir** |

**Not:** K-1/K-2, `KURULUM-BULUT.md` L14-15 ↔ L61-65 RLS/policy çelişkisini
**çözmez**; o çelişki A-3 katalog kanıtı gelene kadar **açıktır** (§14 son paragraf).

**Numaralandırma uyarısı:** Buradaki **K-1 … K-4** *kullanıcı kararlarıdır* (D-2-C.5-A).
§19.4'teki **K-1 … K-6** ise *bilinçli olarak düzeltilmeyen noktalar*dır; iki küme
**birbirinden bağımsızdır** ve aynı harf/numara rastlantısal olarak çakışır
(ör. bu görevin K-3'ü = migration'ın ertelenmesi; §19.4'ün K-3'ü = T-5 `beklenen`
değeri). Metin içinde hangi kümenin kastedildiği bağlamdan okunmalıdır.

### 20.2 A-1 kanıt arşivi — D-2-C.5-C (18.11.2026)

> **Bu bölüm bir ölçüm kaydıdır, kapanış hükmü değildir.** A-1 **kapatılmadı**.
> Bulgular **tek bir anlık görüntüye** dayanır; §7.1'deki beş kanıttan yalnız
> (2), (3) ve (4) sağlanmıştır. (1) önce/sonra karşılaştırması ve (5) migration
> uygulama kanıtı **EKSİK**tir.

#### 20.2.1 Kanıt dosyası künyesi

| Alan | Değer |
|---|---|
| Dosya | `test/pg-sonuc-20261118-1235.csv` |
| SHA-256 | `A255EBB36585B2C582AF349D476A8BBCE630623A6CAA0898E584F3AC73DD4927` |
| Boyut / satır | 9.023 bayt · **114** satır = 1 başlık + **113** veri satırı |
| Başlık | `sira,bolum,nesne,alan,deger` |
| Bölüm dağılımı | `01_ORTAM` 7 · `02_ROLLER` 6 · `03_FONKSIYON` 40 · `04_DURUM` 8 · `05_ACL_HAM` 12 · `06_ACL_VARSAYILAN` 8 · `07_ETKIN_EXECUTE` 12 · `08_PG_DEFAULT_ACL` 13 · `09_UYELIK_ANON` 2 · `99_YORUM_KURALLARI` 5 → **113** ✓ |
| Sunucu sürümü | **PostgreSQL 17.11** (`server_version_num = 170011`, `aarch64-unknown-linux-gnu`) |
| Sorgu zamanı (`now()`) | `2026-11-18 09:35:17.1025+00` (UTC) — dosya adındaki `1235` TR saatidir |
| Kodlama | UTF-8, **BOM yok**, CRLF, `U+FFFD` **0** |
| Nitelik denetimi | `WITH RECURSIVE` / `UNION ALL` / `ORDER BY` / `::text` izi **0**, yorum satırı **0** → **gerçek sorgu sonucu**, sorgu metni değil |
| Sır taraması | `eyJ` · `sb_secret` · `postgresql://` → **0 eşleşme** |

**Arşiv notu (tutarsızlık kaydı):** Görevin ilk iki turunda `test/pg-sonuc-20261118-1235.txt`
adlı dosya beklenmişti; o dosya **hiç oluşturulmadı**. Kanıt 18.11.2026 12:53'te
(dosya sistemi zamanı) **CSV** olarak alındı ve bu bölüm **yalnız** ona dayanır.
Proje kökünde bulunan `test/testpg-sonuc-20261118-1235.txt` adlı dosya **sorgu
metni** içerir, **sonuç içermez** ve **A-1 kanıtı olarak kullanılmamıştır**.

**Tek anlık görüntü uyarısı:** Dosya **tek** bir çalıştırmanın çıktısıdır; içinde
**önce/sonra** karşılaştırması **yoktur** ve migration öncesi/sonrası ACL durumunu
**ayırt etmez**.

#### 20.2.2 Dört fonksiyon — kimlik ve ACL

Kaynak bölümler: `03_FONKSIYON` (40 satır), `04_DURUM`, `05_ACL_HAM` (12 satır),
`07_ETKIN_EXECUTE` (12 satır).

| Fonksiyon (`public`) | Argüman | OID | Overload | Sahip | `prosecdef` | `proacl` NULL | Doğrudan `anon` girdisi | Doğrudan `PUBLIC` girdisi | Etkin `anon` | Etkin `authenticated` | Etkin `service_role` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `isg_rol_normalize` | `girdi text` | **17663** | 1 | postgres | false | false | **yok** | **yok** | **false** | true | true |
| `isg_rol_kanonik` | `girdi text` | **17664** | 1 | postgres | false | false | **yok** | **yok** | **false** | true | true |
| `isg_rol_yazar` | `kanonik_rol text` | **17665** | 1 | postgres | false | false | **yok** | **yok** | **false** | true | true |
| `isg_rol_taniyor` | `girdi text` | **17666** | 1 | postgres | false | false | **yok** | **yok** | **false** | true | true |

- **Fonksiyon mevcut:** `04_DURUM` dört fonksiyon için `BULUNDU` (4/4).
- **Tek overload:** `overload_sayisi = 1` (4/4).
- **Ham ACL (`proacl_ham`) — dördü aynı:**
  `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`
  → `anon` ve `PUBLIC` (`grantee = 0`) girdisi **yok**.
- **`06_ACL_VARSAYILAN` (bilgi amaçlı):** `{=X/postgres,postgres=X/postgres}`.
  Bu, `acldefault('f', owner)` ile **üretilecek** varsayılandır; `proacl` NULL
  olmadığı için (`proacl_null_mu = false`) **etkin değildir**. Yani dört
  fonksiyonda PUBLIC EXECUTE **uygulanmıyor**.
- **OID tutarlılığı:** Ön kontrol özetinde son iki OID `—` görünmüştü; neden
  ekran çıktısının ilk 20 satırla kesilmesiydi. CSV'de **dört OID de mevcuttur**
  (17663–17666, bitişik aralık). Tahmin **kullanılmadı**.

**Okuma:** Dört fonksiyonda `anon` için EXECUTE **kapalı**; `authenticated` ve
`service_role` için **açık**. `anon` ne doğrudan `proacl` girdisiyle, ne PUBLIC
üzerinden, ne de üyelik zinciriyle yetki almıyor.

#### 20.2.3 `pg_default_acl` — iki kayıt (`08_PG_DEFAULT_ACL`, `kayit_sayisi = 2`)

| # | Tanımlayan rol | Şema | Nesne türü | `anon` **doğrudan** EXECUTE | Ham `defaclacl` |
|---|---|---|---|---|---|
| 1 | **postgres** | public | `f` (function) | **true** | `{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}` |
| 2 | **supabase_admin** | public | `f` (function) | **true** | `{postgres=X/supabase_admin,anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}` |

**Bu iki kayıt, mevcut dört fonksiyonun ACL sonucundan FARKLIDIR — karıştırılmamalıdır:**

| Konu | Mevcut dört fonksiyon (§20.2.2) | `pg_default_acl` (§20.2.3) |
|---|---|---|
| Kapsam | Bugün var olan 4 fonksiyon | **Gelecekte** oluşturulacak fonksiyonlar |
| Kanıt alanı | `pg_proc.proacl` (açıkça atanmış, `proacl_null_mu = false`) | `pg_default_acl.defaclacl` |
| `anon` EXECUTE | **false** (etkin) | **true** (doğrudan `anon=X`) |
| `PUBLIC` | Yok | Yok (PUBLIC değil, **doğrudan `anon`**) |
| Şema sınırı | `public` | `defaclnamespace = public` (tüm şemalar **değil**) |
| Nesne sınırı | `prokind = 'f'` | `defaclobjtype = 'f'` (tablo/sequence/type **kapsam dışı**) |

- Bu bulgu, §3.1'deki **K-4** tanımını **doğrular**: kök neden, `pg_default_acl`
  üzerinden gelen **doğrudan** `anon` yetkisidir.
- Buna karşın **mevcut dört fonksiyonun `anon` EXECUTE yetkisinin kapalı olduğu
  gerçeği değişmez**; iki bulgu ayrı kayıtlardır.
- **Gelecek riski:** `postgres` veya `supabase_admin` rolüyle `public` şemasında
  oluşturulacak **her yeni fonksiyon**, `anon` EXECUTE yetkisiyle **doğar** ve
  `revoke all … from public` bu satırı **kaldırmaz** (satır PUBLIC değil `anon`
  üzerinedir). Bu risk **yalnız yeni fonksiyonlar** içindir.
- **Yapılmayan:** Düzeltme yönü (**`ALTER DEFAULT PRIVILEGES`**) bu görevde
  **tasarlanmadı, yazılmadı, uygulanmadı**; SQL metni üretilmedi. Karar ve ayrı
  görev gerekir (§10 yasakları).

#### 20.2.4 A-1 kanıt durumu (bu görev sonunda)

| Kanıt | Durum | Dayanak (CSV bölümü) |
|---|---|---|
| Dört fonksiyonun kimliği ve varlığı | **DOĞRULANDI** | `04_DURUM` = BULUNDU (4/4), `03_FONKSIYON` OID 17663–17666 |
| Doğrudan `anon` ACL girdisinin bulunmaması | **DOĞRULANDI** | `05_ACL_HAM` (12 satır): yalnız postgres / authenticated / service_role |
| Etkin `anon` EXECUTE = false | **DOĞRULANDI** | `07_ETKIN_EXECUTE`: 4/4 `false` |
| `anon` rol üyelik grafiği | **DOĞRULANDI** | `09_UYELIK_ANON`: `kayit_sayisi = 0` |
| Önce/sonra ACL karşılaştırması | **EKSİK** | Tek anlık görüntü (`09:35:17 UTC`); "önce" yok |
| Migration uygulama kanıtı | **EKSİK** | N-8 / A-6 **açık** |

**Hüküm:** A-1 **kapatılmadı.** "Yetki kapatıldı" **denmez**; "ölçüldüğü anda
kapalı görünüyor" denir. (2)+(3)+(4) sağlanmış, (1)+(5) eksiktir → §7.1 kritik
ayrımı gereği bu bir **anlık durum** kaydıdır, **kapanış** değildir.

#### 20.2.5 Kapsam ve kimlik sınırları

| Sınır | Açıklama |
|---|---|
| Proje kimliği | CSV'de `current_database = postgres`, `current_user = postgres`, `session_user = postgres`. Bu değerler **Supabase Reference ID kanıtlamaz**; CSV'nin kendi `99_YORUM_KURALLARI` satırları da bunu yazar |
| Test projesi | **`<TEST_PROJE_REF>`** — kullanıcı tarafından **daha önce teyit edilmiştir**; bu bir **bağlam** bilgisidir, CSV'nin kanıtladığı bir olgu değildir |
| Canlı proje | **`<CANLI_PROJE_REF>`** — bu görevde **bağlantı kurulmadı**, temas **0** |
| Ölçülmeyenler | RLS istemci bağlamı (N-4), `isg_veri` ACL'i (B-18 / N-1), tablo/sequence varsayılan ACL'leri, `anon` REST çağrısı |
| Ölçüm niteliği | `has_function_privilege` yalnız **yetki** ölçer; fonksiyon gövdesinin ne yaptığını (SECURITY DEFINER davranışı) veya **satır görünürlüğünü** kanıtlamaz |
| Zaman sınırı | Bulgular `2026-11-18 09:35:17 UTC` anına aittir; sonraki değişiklikleri **kapsamaz** |

---

## 21. Taslak durumu (özet)

| Alan | Değer |
|---|---|
| Üretilen blok sayısı | 11 (T-1a, T-1b, §5.1, T-2a, T-2b, T-3a, T-3b, T-4a, T-4b/1, T-4b/2, T-5) |
| Doküman tablosu | 2 (T-6 atıf düzeltmeleri §14, T-5 dört durum §13) |
| Çalıştırılan SQL | **0** |
| Kurulan DB bağlantısı | **0** |
| Değiştirilen mevcut dosya | **0** (`PG-ORTAM-ONKONTROL.sql` dâhil) |
| Oluşturulan dosya | 1 (bu taslak) |
| Git işlemi | **0** |
| İkinci geçiş bulgusu | 6 düzeltme (S-1…S-6), 6 bilinçli istisna (K-1…K-6), 6 denetlenemez nokta (D-1…D-6) |
| Kodlama denetimi | UTF-8, **BOM yok**, CRLF, `U+FFFD` 0, çift kodlama izi yok (D-2-C.5-C yazımından sonra **yeniden doğrulandı**) |
| Açık madde | 8 (A-1…A-8) — hiçbiri varsayımla kapatılmadı |
| **A-1 kanıt arşivi (D-2-C.5-C)** | 1 dosya — `test/pg-sonuc-20261118-1235.csv`, SHA-256 `A255EBB3…3DD4927`, 114 satır (113 veri), PostgreSQL 17.11, `now() = 2026-11-18 09:35:17.1025+00` (§20.2) |
| **A-1 durumu** | **KISMEN DOĞRULANDI** — (2) doğrudan `anon` girdisi yok, (3) etkin `anon` EXECUTE=false, (4) `anon` üyelik yok **SAĞLANDI**; (1) önce/sonra ve (5) migration uygulama **EKSİK**. **A-1 kapatılmadı** |
| **D-2-C.5-C'de çalıştırılan SQL** | **0** — yalnız CSV **salt okunur** okundu; bağlantı, GRANT/REVOKE, migration, Git işlemi **0** |
| **D-2-C.5-C'de değiştirilen dosya** | **1** — yalnız bu dosya. `test/pg-sonuc-20261118-1235.csv` (SHA-256 değişmedi) ve `test/PG-ORTAM-ONKONTROL.sql` **değiştirilmedi** |
| **Hüküm** | **Taslak hazır; kullanıcı denetimine sunulabilir. Uygulanabilir/çalıştırılabilir değildir.** |

**Son uyarı:** Bu dosyadaki hiçbir ifade bir Supabase projesine karşı
doğrulanmamıştır. `has_*_privilege` çıktıları bir **gösterge**dir, yetki
iddiasının kanıtı değildir; RLS ve istemci bağlamı (N-4) **hiç** ölçülmemiştir.

**D-2-C.5-C sonrası bu uyarının kapsamı:** Tek istisna **§20.2**'de arşivlenen
18.11.2026 tarihli CSV çıktısıdır; o çıktı **birinci eldir** ancak (i) hangi
Supabase projesine ait olduğunu **kendi başına kanıtlamaz** (Reference ID yok),
(ii) **tek anlık görüntüdür** ve (iii) yalnız `public` şemasındaki dört fonksiyon
ile `pg_default_acl` fonksiyon varsayılanlarını kapsar. Bu dosyadaki diğer tüm
ifadeler için yukarıdaki uyarı **aynen geçerlidir**.
