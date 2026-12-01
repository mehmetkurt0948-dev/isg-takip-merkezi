# P7 — Birleştirilmiş Test Planı (B3-3)

**Durum:** HAZIRLIK. Hiçbir test canlı ortamda, canlı veritabanında veya canlı
Supabase projesinde çalıştırılmadı. Bu belge **test dokümantasyonudur**; kod ve
migration dosyaları P7 kapsamında değiştirilmedi.

**Kapsam:** U-7 (rol sözlüğü paritesi), U-15 (salt okunur yazma kapısı),
P2 (`20261111_b3_p2_sema_onarim.sql`), P3-a (`20261109_r4_v2_rol_parite.sql`),
P3-b (`20261112_b3_p3_rls_tek_model.sql`) ve P7 senaryoları S4/S6/S15/S16.

---

## 1. Test türleri — kesin ayrım

| Tür | Ne kanıtlar | Ne KANITLAMAZ |
|---|---|---|
| **STATİK** | Dosyada belirli bir ifadenin/eksikliğin bulunduğunu (SQL metni, istemci metni) | Kısıtın satırı gerçekten reddettiğini, RLS'in gerçekten engellediğini |
| **BIRIM (jsdom)** | İstemci fonksiyonunun verilen girdiye verdiği yanıtı | Sunucunun aynı kararı verdiğini |
| **MOCK** | İstemcinin tanımlı API sözleşmesine (conditional PATCH, 0 satır, 403, 409) verdiği tepkiyi | Gerçek PostgREST/PostgreSQL davranışını |
| **GERÇEK PG** | Kısıt, RLS, `auth.uid()`, politika birleşimi, izin (grant) davranışını | — (yalnız ayrı test projesinde) |

> **Kural:** STATİK bir kontrol PASS olsa bile "RLS doğrulandı" DENMEZ.
> Gerçek doğrulama için `test/GERCEK-PG-TEST-PLANI.md`.

**Bugünkü durum:** GERÇEK PG testi = **0 adet çalıştırıldı** (test Supabase
projesi yok, canlı projeye bağlanılmıyor).

---

## 2. Mevcut test envanteri

| Dosya | Tür | Kapsam | Ölçek |
|---|---|---|---|
| `test/sema_rls_test.js` | STATİK | P2 + P3-a + P3-b metin denetimi (A–H bölümleri) | 50 kontrol |
| `test/rolparite_test.js` | BIRIM + MOCK + STATİK | U-7 istemci/SQL paritesi, U-15 yazma kapısı, 403 döngüsü | ~60 kontrol |
| `test/rls-r4-v2.js` | GERÇEK PG (senaryo betiği) | S1–S12 canlı RLS senaryoları — **yalnız test projesinde elle** | 12 senaryo, ortam yoksa `BEKLİYOR` |
| `test/sifirlamaguvenlik_test.js` | BIRIM (jsdom) | B3'ün 14 davranışı (u1, sıfırlama kapalı, oturum, depo kapıları) | 14 başlık |
| `test/yetkirol_test.js`, `test/yetkikapsam.js` | BIRIM | Rol/kapsam matrisi | — |
| `test/p7_senaryo_test.js` | BIRIM + MOCK + STATİK | **S4, S6, S15, S16** + P2/P3 kapsam matrisi + plan belge denetimi | bu belge §4 |

`test/rls-r4-v2.js` **R4 v2 hazırlık dalında** (`calisma/r4-v2-hazirlik`) durur;
bu dalda (`calisma/b3-guvenlik`) yoktur. Bu yüzden buraya KOPYALANMADI —
senaryoları §3'teki haritayla izlenir.

---

## 3. Birleştirme haritası (tekrar eden iddialar)

| İddia | `sema_rls_test.js` | `rolparite_test.js` | `rls-r4-v2.js` | `p7_senaryo_test.js` |
|---|---|---|---|---|
| Eski `for all`/anon politikaları kalkmadan daralma olmaz | F3, F12 | — | S1, S2 | E6 |
| `isg_uyelik` yazma yolu kapalı | B14, B15, B16 | — | S5 | E7 |
| Pasif üye (`aktif != true`) erişemez | E3 | — | S7 | E8 |
| Kurum/oda izolasyonu | E4 | — | S3 | E8 |
| Yazabilen roller = istemcide `saltOkunur` olmayanlar | G2 | B / §U-15 | S4, S8 | E4 |
| DELETE varsayılan RED | F4, F5 | G3 | S9 | E7 |
| Anon erişimi hâlâ AÇIK | F10, F11 | — | S2 | E9 (SINIR) |
| U-7 rol normalizasyonu | D1–D7 | A, B | — | E4 |
| Migration iki kez çalıştırılabilir | B1, B9, B10 | — | — | E1, E2 |
| `aktif` NULL = pasif | B3, B4, B5 | — | — | E3 |

**Karar:** Hiçbir kontrol silinmedi veya zayıflatılmadı. `p7_senaryo_test.js`
yalnız **eksik** başlıkları ekler (idempotency sayımı, grant matrisi, dinamik
politika-adı karşılaştırması, S4/S6/S15/S16).

**Numaralandırma çakışması (dikkat):** `rls-r4-v2.js` içinde `S4` =
"görüntüleyici yazma", `S6` = "kapsam alanı sahteleme". Bu belgedeki
**S4/S6/S15/S16** P7 isterinden gelir (u1 devralma, localStorage, eşzamanlı
yazma, bayat sürüm). İki numaralandırma karıştırılmamalıdır.

---

## 4. P7 senaryoları — sonuç özeti

Ayrıntı ve kontrol adları: `node test/p7_senaryo_test.js` çıktısı.

> **GÜNCEL DURUM (2026-11-25, Gece Görevi 3/3) — S15'te KİLİTLENME.**
> Aşağıdaki tablo, `assets/js/bulut.js` üzerindeki son değişikliklerden ÖNCE
> alınmış tarihsel sonuçları gösterir ve bugünkü kodla **YENİDEN
> ÜRETİLEMEMEKTEDİR**. Güncel çalıştırmada betik
> `--- C) S15: eşzamanlı yazma ---` başlığından sonra hiçbir satır yazmadan
> kilitlenir: `bulut.js` içinde
> `cek → tamCek → gonder → ilkYuklemeYap → boslukKaniti → cek` zinciri sonsuz
> döngüye girer. Döngü tamamen çözülmüş (already-resolved) promise'lardan
> oluştuğu için **mikro görev açlığı** oluşur: `setTimeout`/`setInterval`
> hiç çalışmaz, CPU tek çekirdekte %100 kalır, `baglan()`/`cek()` promise'ları
> asla sonuçlanmaz ve `GET ...?select=veri,guncelleme` ile
> `GET ...?select=oda&limit=1` istekleri sürekli tekrarlanır.
> Bu bir ÜRÜN kusurudur (test kusuru değil); kök neden, kanıt ve öneri:
> `GECE-GOREVI-VERIMLILIK-RAPORU.md` §11 / **P0-1** (iş kaydı: GG3-01).
> Bu nedenle **S15 ve S16 satırları "DOĞRULANMADI" sayılmalıdır**; S4/S6
> sonuçları (A/B bölümleri) kilitlenmeden önce tamamlandığı için geçerlidir.

| Senaryo | Tür | Beklenen | Durum |
|---|---|---|---|
| **S4** — u1 hesap devralma | BIRIM + STATİK | u1 üzerinden yetkisiz yönetici oturumu kurulamaz | **PASS** (A1–A9) |
| **S6** — localStorage sahteleme | BIRIM + STATİK | istemci verisi gerçek kimlik doğrulama yerine geçmez | **PASS** (B1–B4, B6) + **BILINEN ACIK** (B5) |
| **S15** — eşzamanlı yazma | MOCK + BIRIM | ikinci (bayat) yazma reddedilir, ilk kayıt ezilmez | **DOĞRULANMADI** — çalıştırma S15'te kilitleniyor (bkz. yukarıdaki güncel durum notu); tarihsel kayıt: PASS (C1–C4, C6) + **SINIR** (409 değil 0-satır sözleşmesi) |
| **S16** — bayat sürümle geri alma | MOCK + BIRIM + STATİK | bayat sürüm reddedilir, yeni kayıt ezilmez | **DOĞRULANMADI** — S15 kilitlenmesi nedeniyle bu bölüme hiç ulaşılamıyor; tarihsel kayıt: PASS (D1–D4) + **BILINEN ACIK** (D5) |

---

## 5. Çalıştırma

```powershell
# Ana zincir (U-7/U-15 + sema + mevcut testler)
npm test

# Tek tek
npm run test:parite          # test/rolparite_test.js     (BIRIM+MOCK+STATİK)
npm run test:sema            # test/sema_rls_test.js      (STATİK)
node test/p7_senaryo_test.js # S4/S6/S15/S16 + kapsam matrisi (BIRIM+MOCK+STATİK)
```

> **UYARI (2026-11-25):** S15 kilitlenmesi giderilene kadar yukarıdaki son
> komutu **zaman aşımı altında** çalıştırın; aksi hâlde terminal süresiz asılı
> kalır ve CPU tek çekirdekte %100'de durur. Örnekler:
>
> ```powershell
> # PowerShell (45 sn sonra zorla bitir)
> $p = Start-Process node -ArgumentList 'test/p7_senaryo_test.js' -PassThru -NoNewWindow
> Start-Sleep -Seconds 45; if (-not $p.HasExited) { $p.Kill() }
> ```
>
> ```bash
> # Git Bash / WSL / CI
> timeout 60 node test/p7_senaryo_test.js; echo "cikis=$?"
> ```

Gerçek PostgreSQL doğrulaması YALNIZ ayrı test projesinde, `test/GERCEK-PG-TEST-PLANI.md`
adımlarıyla elle yapılır. Bu dalda çalıştırılabilir bir PG betiği YOKTUR
(`rls-r4-v2.js` r4-v2 dalında).

---

## 6. Bilinen açıklar / SINIR (PASS sayılmaz)

1. **S6/B5 — imzasız istemci oturumu.** `localStorage['isgtakip.oturum']`
   içine var olan AKTİF bir hesabın kimliği yazılırsa istemci o hesap gibi
   davranır. İstemcide çözülemez; gerçek sınır P4 Auth + sunucu tarafı RLS.
2. **S15 — HTTP 409 karşılanmıyor.** Mevcut sözleşme koşullu PATCH'in 0 satır
   dönmesidir. 409/ETag sözleşmesi tasarım önerisidir (P4/P5).
3. **S16/D5 — sunucu tarafı sürüm denetimi yok.** İstemci
   `guncelleme=eq.` koşulunu göndermezse bayat gövde kabul edilir.
4. **ANON ERİŞİMİ HÂLÂ AÇIK.** `isg_veri_anon` politikası yerinde;
   `20261110_b3_anon_kapatma.sql` karar gereği UYGULANMAZ. Anon anahtarını
   bilen biri oda satırını okuyup yazabilir. P2/P3 bunu KAPATMAZ.
5. **G1 `aktif = NULL`.** Onarım öncesi üyelikler NULL kalır = **pasif**.
   P5 üyelik eşleştirmesi + kullanıcı bazlı `aktif` kararı yapılmadan
   **P6 kesimi çalıştırılmamalıdır** (tüm cihazlar kilitlenir).
6. **Eski `sistem` / `uzman` kodları** otomatik yükseltilmez (fail-closed:
   görüntüleyici). Kullanıcı bazlı yazılı karar gerekir.

---

## 7. `package.json` zincirine ekleme önerisi (UYGULANMADI)

P7 kapsamında `package.json` değiştirilmedi. Onay verilirse tek satır:

```json
"test:senaryo": "node test/p7_senaryo_test.js"
```

ve `test` zincirinin sonuna ` && node test/p7_senaryo_test.js` eklenir.

> **ÖN KOŞUL (2026-11-25) — EKLEMEYİN.** S15 kilitlenmesi (§4) giderilmeden bu
> satır ana zincire **eklenmemelidir**. Kilitlenme mikro görev açlığı olduğu
> için `npm test` hiç bitmez; GitHub Actions işi varsayılan zaman aşımına
> (360 dk) kadar boş yere koşar ve `Testler ve sürüm damgası` adımı kırmızıya
> döner. Sıra: önce `bulut.js` döngüsü kapatılır, sonra betik zaman aşımı
> altında yeşil olduğu **kanıtlanır**, ancak ondan sonra zincire eklenir.

---

## 8. Gerçek PostgreSQL neden hâlâ gerekli?

Statik ve mock testler şu soruları **cevaplayamaz**:

- `check (rol in (...))` kısıtı `'sistem'` değerini gerçekten reddediyor mu?
  `NOT VALID` iken güncellenen eski satır gerçekten ihlal üretiyor mu?
- `isg_uye()` `aktif is true` ile pasif üyeyi gerçekten engelliyor mu?
- `auth.uid()` RLS politika değerlendirmesinde beklenen değeri döndürüyor mu?
- PERMISSIVE politikalar OR ile birleşiyor mu (eski `for all` kaldı mı)?
- `authenticated` rolü DELETE'te gerçekten 403/0 satır alıyor mu?
- Migration **ikinci kez** gerçekten hatasız çalışıyor mu?

Bu maddelerin senaryo / ön koşul / sentetik kullanıcı / temizleme adımları:
**`test/GERCEK-PG-TEST-PLANI.md`**.

