# Dinamik ve Merkezî Yetkilendirme — Düzeltme ve Test Raporu (2.30.0)

| Alan | Değer |
|---|---|
| Proje | İSG Takip Merkezi (`isg-siteleri/isg-takip-merkezi`) |
| Görev | Tüm uzmanlar için genel ve dinamik yetkilendirme düzeltmesi |
| Tarih | 2026-11-25 |
| Kapsam | `assets/js/yetki.js`, `assets/js/depo.js`, `assets/js/uygulama.js`, `assets/js/sayfalar-rapor.js`, `test/dinamik_yetki_test.js`, `package.json`, `README.md` |
| Kapsam dışı (uyuldu) | Supabase/Neon bağlantısı, SQL/DDL/DML/GRANT/RLS/migration, canlı veri, git commit/push, yayın |
| Gerçek kullanıcı verisi | Kullanılmadı (tamamen sentetik fikstür) |
| Kişiye özel istisna | **Yok**; sabit kullanıcı adı/ID/koşul yazılmadı |

## 1. Kök neden ve kanıtı

Gözlenen örnekler (yeniden yetkilendirilen uzmanlar) yalnızca belirtiydi; hata
tüm uzmanları etkileyen **üç ayrı merkezî kusurdan** kaynaklanıyordu:

### K-1 — "İlk kayıt kazanır" tekilleştirme pasif kaydı öne geçiriyordu

`depo.js` (eski 1558–1574, `veriTamamla`) ve eski `kurumIciAtamalar`, aynı
`kullaniciId` için ikinci satırı **koşulsuz atıyordu** (`if (gorulen[id]) return;`
→ aktiflik kontrolünden ÖNCE). `yetki.js:isyeriAtamaBilgisi` de aynı sırayı
uyguluyordu.

Kanıt: bulut birleşimi / içe aktarma / iki cihazın eşzamanlı yazımı aynı hesap
için `[pasif eski, aktif yeni]` ürettiğinde **pasif kayıt** listeye giriyor,
aktif kayıt düşüyordu. Sonuç: uzman işyeri kartında işaretli görünse bile
`onayDurumu` "uzman yok" hesaplıyor, `yazmaModu` `eksik` dönüyor ve talep hiç
onaylanamıyordu. Görev tanımındaki "eski pasif kayıt yeni aktif kaydın önüne
geçmemelidir" maddesi tam olarak bunu hedefliyordu.

### K-2 — Doğrudan yazma kısayolu yetkisiz uzmana açıktı

`yetki.js:yazmaModu` içinde:

```js
if (durum.onaylayanIdler.indexOf(String(o.kullaniciId)) >= 0) { return 'dogrudan'; }
if (durum.mod === 'tekUzman') { return 'dogrudan'; }   // ← kısayol
```

İkinci satır, işyerinde **tek uzman** varsa oturum sahibini kontrol etmeden
doğrudan yazma veriyordu. Veri kapsamında olan ama o işyerine **görevlendirilmemiş**
(hatta sınıfı eşiği karşılamayan) her `yetkili`, tek uzmanlı işyerine doğrudan
yazabiliyordu. Bu, "uygun olmayan uzmanlar yazamamalıdır" kabul ölçütünün
ihlalidir.

### K-3 — Kurum sınırı veri kapsamında uygulanmıyordu

`kapsamHesapla` yalnız `isyeriVar(id)` kontrolü yapıyordu. Kullanıcı kaydında
kalan **başka OSGB'ye ait işyeri kimliği** (içe aktarma, bulut birleşimi, kurum
değişikliği artığı) okuma ve yazma üretiyordu. `kurumUyusur` yalnız görevlendirme
çözümlemesinde kullanılıyordu.

### Ek kusurlar

- `uzmanNitelikli` yalnız role bakıyordu: **sınıfsız `yetkili`** "uzman"
  sayılıyor, ataması sessizce etkisiz kalıyordu.
- Onaylayan kimlikleri bazen metin bazen sayı dönüyordu; `indexOf` sessizce
  başarısız olabiliyordu (özellikle içe aktarılmış veride).
- Yönetici onay yetkisi ve kuyruk görünürlüğü veri kapsamıyla sınırlı değildi.

## 2. Merkezî yetki mekanizmasında yapılan değişiklikler

| # | Dosya / satır | Değişiklik |
|---|---|---|
| 1 | `depo.js:2107` `gorevlendirmeBirlestir` | Görevlendirme tekilleştirmesinin TEK kaynağı. Aktif kayıt pasifi ezer; iki aktifte son atama; kazanan boşsa diğer kayıttaki `gorevSinifi`/`baslangic` korunur. |
| 2 | `depo.js:1903` | Fonksiyon `ISG.depo.gorevlendirmeBirlestir` olarak yayımlandı (yetki motoru + form aynı kaynağı kullanır). |
| 3 | `depo.js:2137` `kurumIciAtamalar` | Kurum süzgeci korunur, tekilleştirme tek kaynağa devredilir. |
| 4 | `depo.js:1565` `veriTamamla` | Satır içi "ilk kayıt kazanır" bloğu kaldırıldı; normalizasyon `kurumIciAtamalar` üzerinden. |
| 5 | `yetki.js:836` `atamaListesi` | Ham listeyi `depo.gorevlendirmeBirlestir` ile çözer (motor da aktif lehine karar verir). |
| 6 | `yetki.js:864` `isyeriAtamaBilgisi` | Yerel tekilleştirme kaldırıldı; hesap kimliği `kullaniciBulEsnek` ile metin/sayı farkı gözetilmeden çözülür. |
| 7 | `yetki.js:804` `uzmanNitelikli` | Tek normalizasyon: `rolCoz` + `uzmanSinifiKodu`. `yetkili` **ve** `yonetici` için geçerli A/B/C şartı; diğer roller uzman değil. |
| 8 | `yetki.js:1158` `yazmaModu` | `durum.mod === 'tekUzman'` kısayolu **kaldırıldı**; doğrudan yazma yalnız fiilî onay yetkilisi listesine açık. |
| 9 | `yetki.js:1005` `onayDurumu` | Görevlendirilmiş ama veri kapsamı dışındaki uzman için `atama-kapsam` uyarısı; `onaylayanIdler` daima metin. |
| 10 | `yetki.js:259` `kapsamHesapla` | Açık işyeri ataması da `kurumUyusur` süzgecinden geçer (kurum dışı bayat kayıt erişim üretmez). |
| 11 | `yetki.js:1108` `izin`, `yetki.js:1190` `onayYetkisi`, `yetki.js:1433` `talepler` | Yönetici onayı ve kuyruk görünürlüğü veri kapsamıyla sınırlandı. |
| 12 | `yetki.js:773` `kullaniciIdEsit` | Kendi talebini onaylama engeli ve tüm kimlik karşılaştırmaları metin-normalize. |
| 13 | `uygulama.js:478` | İşyeri formu kaydı da aynı birleştirme fonksiyonundan geçer (yinelenen satır yazılmaz). |
| 14 | `sayfalar-rapor.js:945,950,1294` | Onaylayan kimlik karşılaştırmaları `String` normalize. |
| 15 | `package.json:11,23` | `test:dinamik` eklendi; `test/dinamik_yetki_test.js` ana `npm test` zincirine girdi. |
| 16 | `README.md` | Yetki modeli bölümü + 2.30.0 değişiklik kaydı. |

**Tek karar noktaları (değişmedi, güçlendirildi):** `uzmanNitelikli`,
`isyeriAtamaBilgisi`, `onayDurumu`, `onaylayanIdler`, `yazmaModu`, `onayYetkisi`,
`izin`, `isyeriUzmanGorunumu`. Ekranlar kendi yetki kuralını üretmez; gerçek
yazma fonksiyonları `YAZMA_ISLEMLERI` sarmalayıcısından geçer.

## 3. Yeniden yetkilendirme senaryolarının sonuçları

| Senaryo | Önce (kusur) | Sonra (doğrulanan) |
|---|---|---|
| Atama kaldırıldı (`aktif:false`), sonra yeniden atandı; kayıtta `[pasif eski, aktif yeni]` | Pasif kayıt kazanıyor → "uzman yok", talep onaylanamıyor | Aktif kayıt kazanır → `tekUzman`, onaylayan uzman, doğrudan yazma |
| Sıra ters: `[aktif yeni, pasif eski]` | Tesadüfen doğru | Aktif kazanır (sıradan bağımsız) |
| İki aktif kayıt (iki cihaz) | İlki kazanıyordu | Son atama kazanır |
| Yalnız pasif kayıtlar | Atama "yok" sayılıyor, geçmiş kayboluyordu | Tek pasif kayıt korunur (`aktif:false`, `pasifAtama:1`), uyarı üretmez |
| Pasif atama | Yetki vermiyordu ama tekilleştirme riski vardı | Yetki vermez; `uzman-yok`, yazma `eksik`, veri değişmez |
| Ataması kaldırılmış uzman (oturum açıkken) | Aynı oturumda eski yetki sürebiliyordu | Aynı oturumda anında biter (`eksik`) |
| Yeniden yetkilendirilen uzmanın tarih/görev sınıfı | Görünümde eski (pasif) kayıt görünüyordu | Görünüm AKTİF kaydın `baslangic`/`gorevSinifi` değerini gösterir |
| Sınıfsız `yetkili` ataması | "Uzman" sayılıyor, hiçbir sınıfta onaylayan olamıyordu | Uzman değil → `rol-uygun-degil` geçersiz atama uyarısı (fail-closed) |
| Sınıfsız `yonetici` ataması | Uzman sayılmıyordu | Aynı (rol tek başına uzmanlık vermez) |

## 4. Uzman / rol / tehlike sınıfı test matrisi

| Rol · sınıf | Çok tehlikeli (A) | Tehlikeli (A/B) | Az tehlikeli (A/B/C) |
|---|---|---|---|
| `yetkili` A | doğrudan | doğrudan | doğrudan |
| `yetkili` B | **eksik** | doğrudan | doğrudan |
| `yetkili` C | talep | talep | doğrudan |
| `yetkili` sınıfsız | uzman değil (geçersiz atama) | uzman değil | uzman değil |
| `yonetici` A | uzman + doğrudan | doğrudan | doğrudan |
| `yonetici` B | **eksik** (sınıf eşiği) | doğrudan | doğrudan |
| `yonetici` sınıfsız | uzman değil; yönetici yazma yetkisi kapsamla sınırlı | aynı | aynı |
| OSGB Müdürü | salt okunur | salt okunur | salt okunur |
| Görüntüleyici | red | red | red |
| Sistem Yöneticisi | doğrudan (sistem geneli) | doğrudan | doğrudan |

Atama durumları: yeni atanan, aktif, pasif, kaldırılmış, yeniden yetkili, çok
işyerli, başka OSGB'ye atanmış, aynı işyerinde birden çok uzman, ataması
güncellenen işyeri — hepsi `test/dinamik_yetki_test.js` içinde koşulur.

## 5. Gerçek yazma fonksiyonu testleri

Her senaryoda `yazmaModu()` sonucu ile **gerçek depo yazımı** karşılaştırılır
(`personelKaydet`; belge ekleme/silme mevcut P0-A testinde; onay akışı
`talepOnayla`):

- Doğrudan yazma: kayıt oluşur, talep sayısı değişmez.
- `talep`: kayıt oluşmaz, kuyrukta 1 yeni talep, veri değişmez.
- `eksik`: kayıt oluşmaz, talep `yetkiDurumu:'eksik'` ile kuyruğa girer.
- Yetkisiz/kapsam dışı: hata mesajı, veri ve talep sayısı değişmez.
- Kendi talebini onaylama: talep `bekliyor` kalır, veri yazılmaz.

## 6. Onay kuyruğu testleri

- Doğru onaylayan (sınıf eşiğini karşılayan görevlendirilmiş uzman) onaylar.
- Eşiği karşılamayan / görevlendirilmemiş uzman onaylayamaz.
- Kendi talebini onaylama engeli (yönetici dahil) korunur.
- Sınırlı yönetici kapsam dışı talebi ne görür ne onaylar; sistem geneli yetkili
  tüm kuyruğu görür.
- "Yetki eksik" kuyruğu ve mevcut CAS/uyarı sözleşmesi korunur.


## 7. Doğrulama sayıları (bu oturumda çalıştırıldı)

| Komut | Sonuç |
|---|---|
| `node test/dinamik_yetki_test.js` | **109 / 109 PASS**, 0 FAIL, EXIT=0 |
| `node test/p0a_yetki_test.js` | EXIT=0 (tüm P0-A senaryoları) |
| `node test/yetkikapsam.js` | TÜM YETKİ KAPSAMI TESTLERİ GEÇTİ, EXIT=0 |
| `node test/yetkirol_test.js` | EXIT=0 |
| `node test/uzmanatama_ui_test.js` | 66 / 66 PASS, EXIT=0 |
| `node test/onaytest.js` | 11 senaryo, 0 başarısız, EXIT=0 |
| `node test/onayui_test.js` | 50 kontrol, 0 başarısız, EXIT=0 |
| `node test/p0b_guvenlik_test.js` | TÜM KONTROLLER PASS, EXIT=0 |
| `node tools/kontrol.js` | EXIT=0 |
| `npm test` (tam zincir) | **EXIT=0** |
| `node tools/varlik-surum.js --denetle` | Varlık sürümleri güncel |

## 8. Kalan riskler ve kapsam dışı

1. **Veri kapsamı ile görevlendirme ayrı alanlardır (A′ sözleşmesi).**
   Görevlendirme veri erişimi vermez. Ataması olup `isyerleri` listesinde o
   işyeri bulunmayan uzman doğrudan yazamaz; `onayDurumu` bunu `atama-kapsam`
   uyarısıyla görünür kılar. Kalıcı çözüm, yöneticinin kullanıcı kartından
   işyeri erişimini de vermesidir. Bu bir ürün kararıdır; erişim otomatik
   genişletilmedi (izolasyon gevşetilmedi).
2. **Sınıfsız `yetkili` hesaplar** artık uzman sayılmaz. Canlı veride bu
   hesapların `uzmanSinifi` alanı doldurulmalıdır; aksi hâlde atamaları
   "geçersiz atama" uyarısı üretir (veri kaybı yok, yetki büyümez).
3. **İstemci tarafı yetki.** Supabase/RLS/Auth kapsam dışıdır; bu düzeltme
   istemci + depo katmanındadır. P0-B migration'ları uygulanmadı; sunucu
   tarafı zorunluluk ayrı iş kalemidir.
4. **Bulut birleşimi.** `gorevlendirmeBirlestir` yinelenen satırları yetki
   hesabında ve kayıtta tekilleştirir; bulut birleştirme politikasının kendisi
   (`depo.birlestir`) değiştirilmedi.
5. **Roller.** Sistem Yöneticisi ve OSGB Müdürü davranışı bilinçli olarak
   korundu; yönetici rolü hâlâ kendi kapsamındaki işyerlerinde doğrudan yazar
   (P0-A sözleşmesi).

## 9. Değiştirilen dosyalar

| Dosya | Tür |
|---|---|
| `assets/js/depo.js` | Görevlendirme birleştirme + `veriTamamla`/`kurumIciAtamalar` tek kaynak |
| `assets/js/yetki.js` | Merkezî yetki motoru (tanıma, atama, yazma, onay, kapsam) |
| `assets/js/uygulama.js` | İşyeri formu görevlendirme normalizasyonu |
| `assets/js/sayfalar-rapor.js` | Onaylayan kimlik karşılaştırmaları |
| `test/dinamik_yetki_test.js` | **Yeni** — 109 kontrollük regresyon matrisi |
| `test/DINAMIK-YETKI-RAPORU.md` | **Yeni** — bu rapor |
| `package.json` | `test:dinamik` + ana zincir |
| `README.md` | Yetki modeli + 2.30.0 değişiklik kaydı |
| `index.html`, `404.html` | Yalnız `?v=` varlık damgaları (`npm run surum`) |

**Yapılmayanlar (bilinçli):** SQL/migration/RLS/GRANT, Supabase/Neon bağlantısı,
canlı veri değişikliği, git add/commit/push, yayın, gerçek kullanıcı kaydı
değişikliği.

