# Gerçek PostgreSQL Doğrulama Planı — B3-3 / P2 + P3

**DURUM: HAZIRLIK. BU PLAN HİÇBİR ORTAMDA ÇALIŞTIRILMADI.**
Bu belge yalnızca prosedür tanımıdır. Test Supabase projesi oluşturulmadı,
bağlantı bilgisi istenmedi, canlı projeye bağlanılmadı, hiçbir SQL çalıştırılmadı.

> **CANLI PROJE YASAĞI.** Betikler `liosxpgtdbtpharkirmt` projesinde ve
> `mehmetkurt0948-dev.github.io` yayınında ÇALIŞTIRILMAZ. Gerçek doğrulama
> yalnız **ayrı, boş, sentetik** bir Supabase test projesinde yapılır.

Neden gerekli: `test/sema_rls_test.js` ve `test/p7_senaryo_test.js` STATİK /
MOCK / BIRIM testleridir. Kısıtın satırı gerçekten reddettiğini, `isg_uye()`'nin
pasif üyeyi gerçekten engellediğini, PERMISSIVE politikaların OR ile birleşip
birleşmediğini ve `auth.uid()`'in politika içinde ne döndürdüğünü **kanıtlamaz**.

---

## 1. Güvenli test ortamı gereksinimleri

| Gereksinim | Değer / kural |
|---|---|
| Proje | **Ayrı** Supabase projesi (canlı değil), boş veritabanı |
| Bölge | Canlıdan farklı olması tercih edilir; zorunlu değil |
| Anahtarlar | Yalnız `anon public` + `service_role` (yalnız kurulum adımında, koda yazılmaz) |
| Gerçek veri | **YOK.** Yalnız sentetik: `@test.local` adresler, uydurma oda kodları |
| Gerçek kullanıcı | **YOK.** `auth.users` içine yalnız sentetik hesaplar eklenir |
| Yedek | Test projesi silinebilir; canlıdan kopya veri taşınmaz |
| Kayıt | Her adımın çıktısı `test/pg-sonuc-<tarih>.txt` dosyasına kopyalanır |

Yasaklar: canlı proje kimliği, gerçek e-posta, gerçek parola, gerçek personel
verisi, `service_role` anahtarının istemci paketine yazılması.

---

## 2. Ön koşullar (sıra zorunlu)

1. Boş test projesi; `auth.users` mevcut (Supabase varsayılanı).
2. Supabase Studio → SQL Editor erişimi.
3. Sentetik Auth kullanıcıları oluşturulur (Authentication → Users veya
   `auth.users` insert script'i). Kimlikler KAYDEDİLİR.
4. `isg_veri` tablosu canlıdaki şemayla aynı biçimde oluşturulur:
   `oda text primary key, veri jsonb, guncelleme timestamptz`.
5. **G1 senaryosu** için: `20261108_r4_auth_rls.sql` HAZIRLIK bölümü uygulanmış
   sayılır (eski rol CHECK'i ve eski politikalar mevcut).
6. **G2 senaryosu** için: hiçbir R4 betiği uygulanmamış temiz proje.

> `20261110_b3_anon_kapatma.sql` **UYGULANMAZ** (karar: ayrı aşama, Model-1).

---

## 3. Sentetik kullanıcı ve üyelik matrisi

| Takma ad | E-posta | Oda | `isg_uyelik.rol` | `aktif` | `kurum_id` |
|---|---|---|---|---|---|
| `U_A_YON` | a.yonetici@test.local | `oda-a` | `yonetici` | `true` | `kurum-A` |
| `U_A_YET` | a.yetkili@test.local | `oda-a` | `yetkili` | `true` | `kurum-A` |
| `U_A_GOR` | a.goruntuleyici@test.local | `oda-a` | `goruntuleyici` | `true` | `kurum-A` |
| `U_A_PASIF` | a.pasif@test.local | `oda-a` | `yonetici` | `false` | `kurum-A` |
| `U_A_NULL` | a.null@test.local | `oda-a` | `yetkili` | `NULL` | `kurum-A` |
| `U_A_LEGACY` | a.legacy@test.local | `oda-a` | `sistem` (eski kod) | `true` | `kurum-A` |
| `U_B_YON` | b.yonetici@test.local | `oda-b` | `yonetici` | `true` | `kurum-B` |
| `U_C_YON` | c.yonetici@test.local | `oda-a` | `yonetici` | `true` | `kurum-C` (uyuşmaz) |

`isg_oda` sicili: `oda-a → kurum-A`, `oda-b → kurum-B`, `oda-a` kurumu dolu
olduğu için `U_C_YON` **kurum uyuşmazlığı** vakasıdır.
Ek vaka: `oda-nokurum → kurum_id = NULL` (kurum denetimi devre dışı).

---

## 4. Doğrulama senaryoları (beklenen sonuçlarla)

Her senaryo `begin; ... rollback;` içinde çalıştırılır (yazma denemeleri kalıcı
olmaz). Kimlik taklidi Supabase SQL Editor'de şöyle yapılır:

```sql
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<U_A_YET uuid>","role":"authenticated"}';
  select public.isg_uye('oda-a');       -- beklenen: true
rollback;
```

### PG1 — Migration İKİ KEZ uygulanır (idempotency, G1 ve G2)

Sıra: `20261109` → `20261111` → `20261112`. Birinci tur bittikten sonra AYNI
üç dosya **tekrar** çalıştırılır.

**Beklenen:** İkinci turda `ERROR` yok; yalnız `NOTICE` (eski kısıt düşürüldü
vb.). `create table/index if not exists`, `add column if not exists`,
`drop policy if exists` ve `pg_constraint` yoklamaları hata üretmez.
**Başarısızsa:** idempotency iddiası ÇÖKER — P2 düzeltilmeden ilerlenmez.

### PG2 — `pg_policies` envanteri

```sql
select tablename, polname, cmd, roles, qual, with_check
  from pg_policies
 where schemaname = 'public'
   and tablename in ('isg_veri','isg_uyelik','isg_oda')
 order by tablename, polname;
```

| tablename | polname | cmd | roles |
|---|---|---|---|
| isg_veri | `isg_veri_uye_oku` | SELECT | {authenticated} |
| isg_veri | `isg_veri_uye_ekle` | INSERT | {authenticated} |
| isg_veri | `isg_veri_uye_guncelle` | UPDATE | {authenticated} |
| isg_veri | `isg_veri_anon` | ALL | {anon} (**BİLİNEN AÇIK — kalır**) |
| isg_uyelik | `isg_uyelik_kendi` | SELECT | {authenticated} |
| isg_oda | — | — | politika YOK (erişim yok) |

`isg_veri` üzerinde DELETE politikası **0 satır** olmalı.

### PG3 — Eski FOR ALL politikası KALMADI mı (permissive OR)

```sql
select polname, cmd from pg_policies
 where schemaname='public' and tablename='isg_veri' and cmd='ALL';
```
**Beklenen:** yalnız `isg_veri_anon`. `isg_veri_uye`, `isg_veri_uye_select`,
`isg_veri_uye_insert`, `isg_veri_uye_update`, `isg_veri_uye_delete`,
`isg_veri_uyelik_sec|yaz|guncelle` adları **hiç görünmemeli**. Görünüyorsa
P3-b eksik uygulanmıştır ve daraltma GÜVENİLİR DEĞİLDİR.

### PG4 — `auth.uid()` davranışı

```sql
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<U_A_YET uuid>","role":"authenticated"}';
  select auth.uid();                         -- beklenen: <U_A_YET uuid>
  select public.isg_uye('oda-a');            -- beklenen: true
  select public.isg_uye('oda-b');            -- beklenen: false
  select public.isg_uye_yazar('oda-a');      -- beklenen: true
rollback;
```
`U_A_GOR` ile: `isg_uye('oda-a') = true`, **`isg_uye_yazar('oda-a') = false`**.
`U_A_PASIF` ile: **ikisi de false**.

### PG5 — Pasif üyelik RLS reddi (`aktif` false ve NULL)

```sql
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<U_A_PASIF uuid>","role":"authenticated"}';
  select count(*) from public.isg_veri where oda='oda-a';         -- beklenen: 0
  update public.isg_veri set guncelleme=now() where oda='oda-a';  -- beklenen: UPDATE 0
rollback;
```
`U_A_NULL` için **aynı beklenen (0 satır)**: `aktif IS TRUE` NULL'u eler
(G1 fail-closed kararı). Bu satırlar P5 kararı verilmeden "aktif" sayılmamalıdır.

### PG6 — Kurum ve oda izolasyonu

```sql
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<U_A_YON uuid>","role":"authenticated"}';
  select count(*) from public.isg_veri where oda='oda-b';   -- beklenen: 0
rollback;
```
- `U_B_YON` → `oda-a` okuma: **0 satır**.
- `U_C_YON` (üyelik `kurum-C`, oda `kurum-A`) → `isg_uye('oda-a')`: **false**.
- `oda-nokurum` (kurum NULL) üyesi → **true** (denetim devre dışı; belgelenmiş davranış).

### PG7 — SELECT / INSERT / UPDATE / DELETE ayrımı

| İşlem | Rol / vaka | Beklenen |
|---|---|---|
| SELECT kendi odası | `U_A_YET` | satır döner |
| SELECT yabancı oda | `U_A_YET` | 0 satır |
| INSERT kendi odası | `U_A_YET` | başarılı |
| INSERT `oda='oda-b'` satırı | `U_A_YET` | `new row violates row-level security policy` |
| UPDATE kendi odası | `U_A_YET` | 1 satır |
| UPDATE satırın `oda`'sını `oda-b`'ye taşıma | `U_A_YET` | **RLS ihlali** (`with check`) |
| UPDATE (görüntüleyici) | `U_A_GOR` | 0 satır |
| **DELETE** | `U_A_YON` | **`permission denied for table isg_veri`** |
| `isg_uyelik` INSERT/UPDATE | `U_A_YON` | **`permission denied`** |
| `isg_uyelik` SELECT | `U_A_YET` | yalnız KENDİ satırı |
| `isg_oda` SELECT | `U_A_YON` | **`permission denied`** |
| `isg_uye('oda-a')` | `anon` | **`permission denied for function`** |

### PG8 — CHECK kısıtının gerçek davranışı

```sql
-- 8.1 Kanonik değer kabul edilir
begin;
  insert into public.isg_uyelik (oda, kullanici_id, eposta, rol, aktif)
  values ('oda-a', '<yeni uuid>', 'yeni@test.local', 'yetkili', true);
rollback;

-- 8.2 Eski kod REDDEDİLİR  → beklenen: 23514 check violation
begin;
  insert into public.isg_uyelik (oda, kullanici_id, eposta, rol)
  values ('oda-a', '<yeni uuid>', 'yeni@test.local', 'sistem');
rollback;

-- 8.3 NOT VALID + eski satır: başka alanı güncellemek → beklenen: 23514
begin;
  update public.isg_uyelik set eposta = 'x@test.local'
   where kullanici_id = '<U_A_LEGACY uuid>';
rollback;

-- 8.4 Kısıt durumu
select conname, convalidated from pg_constraint
 where conrelid = 'public.isg_uyelik'::regclass and contype = 'c';
-- beklenen: isg_uyelik_rol_kanonik | false
--           isg_uyelik_eposta_bicim | false
```
8.3 **yetki genişletmesi değil**, bilinen operasyonel tuzaktır: dönüşüm (§9.A)
yapılmadan bu satırlar güncellenemez.

### PG9 — Anon erişiminin HÂLÂ AÇIK olduğunun kanıtı

```sql
set role anon;
select count(*) from public.isg_veri;              -- beklenen: > 0  (AÇIK)
update public.isg_veri set guncelleme = now();     -- beklenen: başarılı (AÇIK)
reset role;
```
Bu bir hata değil, **bilinçli karardır** (anon kesimi ayrı aşama). Raporda
"ANON ERİŞİMİ AÇIK" olarak yazılır; PASS sayılmaz.

### PG10 — Gerçek PG'de karşılığı OLMAYAN (istemci sözleşmesi) maddeler

| Madde | Nerede doğrulanır | PG'de beklenen |
|---|---|---|
| Eşzamanlı yazma (S15) | `test/p7_senaryo_test.js` (MOCK) | Koşullu PATCH 0 satır döner; 409 ÜRETİLMEZ |
| Bayat sürüm (S16) | aynı dosya (MOCK) | DB düzeyinde optimistic-lock YOK; koşul istemcide |
| localStorage sahteleme (S6) | aynı dosya (BIRIM) | PG'de karşılığı yok; sınır P4 Auth |
| u1 devralma (S4) | `sifirlamaguvenlik_test.js` + aynı dosya | PG'de karşılığı yok (istemci kimlik akışı) |

---

## 5. Temizleme prosedürü

1. Tüm senaryolar `begin; … rollback;` içinde çalıştırıldığı için veri kalıcı
   olmaz; yine de doğrula:
   `select count(*) from public.isg_uyelik where oda like 'oda-%';`
2. Kalıcı olan tek şey migration DDL'idir. Test projesi silinecekse ek adım
   gerekmez.
3. Sentetik Auth kullanıcıları silinir (Authentication → Users) **veya** proje
   tamamen silinir.
4. `isg_veri` içine senaryo sırasında yazıldıysa (PG9 gibi), satırlar
   `delete` yerine `rollback` ile geri alınır; canlıya hiçbir veri taşınmaz.
5. Test çıktısı dosyası (`test/pg-sonuc-<tarih>.txt`) saklanır; içinde parola,
   JWT veya `service_role` anahtarı BULUNMAZ.

---

## 6. Rapor şablonu (gerçek PG turu sonunda doldurulacak)

```
Proje: <test-proje-adı>   Bölge: <bölge>   Tarih: <tarih>
Uygulanan dosyalar: 20261109, 20261111, 20261112
Tur 1: PASS/FAIL   Tur 2 (tekrar): PASS/FAIL
PG1 idempotency            : PASS / FAIL  (hata metni: ...)
PG2 pg_policies envanteri  : PASS / FAIL  (fazla/eksik politika: ...)
PG3 for all kalmadı mı     : PASS / FAIL
PG4 auth.uid()             : PASS / FAIL
PG5 pasif/NULL üyelik      : PASS / FAIL
PG6 kurum + oda izolasyonu : PASS / FAIL
PG7 CRUD matrisi / DELETE  : PASS / FAIL
PG8 CHECK davranışı        : PASS / FAIL  (VALIDATE durumu: ...)
PG9 anon AÇIK kanıtı       : KAYIT (beklenen açık — PASS/FAIL değil)
Temizleme                  : tamam / eksik
```

---

## 7. Canlıya geçiş kapısı (bu planın sonucu)

Gerçek PG turu BAŞARISIZ ise **P5/P6 kesimine geçilmez**. Ayrıca:
- `aktif = NULL` satırların kullanıcı bazlı kararı (P5) tamamlanmadan P6 yok.
- Anon kesimi ayrı ve yazılı onaylı bir aşamadır.
- Bu plan Supabase projesi oluşturma veya bağlantı bilgisi isteme yetkisi
  VERMEZ; test ortamı ancak kullanıcı onayıyla dışarıda hazırlanır.


