# H-9 / K-6 — Gerçek Kimlik Doğrulama Modeli: Kanıt Raporu

**Konu:** İSG Takip Merkezi istemcisinin Supabase'e hangi kimlikle bağlandığının
salt okunur denetimle tespiti ve **K-6** kararının (Seçenek A / Seçenek B)
gerekçelendirilmesi.

**Tarih:** 20.11.2026 · **Depo:** `isg-siteleri/isg-takip-merkezi` · **HEAD:** `5ec6fd0`
**Yöntem:** Yalnızca okuma + arama. Hiçbir kaynak dosya değiştirilmedi.

---

## A. Yönetici özeti (tek paragraf)

İstemci **Supabase Auth kullanmıyor**. Tarayıcıdan çıkan her istek, siteye gömülü
**anon public** anahtarıyla (`role: anon`) ve `Authorization: Bearer <anon key>`
başlığıyla gidiyor; kullanıcıya ait bir erişim belirteci (access token) hiçbir yerde
üretilmiyor, saklanmıyor ve gönderilmiyor. "Oturum" dediğimiz şey `localStorage`'daki
`isgtakip.oturum` kaydında tutulan `{kullaniciId, giris}` ikilisinden ibaret **yerel bir
bayrak**; parola ise paylaşılan JSONB içindeki düz metinle karşılaştırılıyor
(`giris.js:56`). Dolayısıyla `bulut.js` içindeki yazma kapısı (`bulut.js:290-340`)
gerçek bir yetki denetimi değil, **yalnızca arayüz disiplini**dir: DevTools'tan
`ISG.yetki.oturumAc({id:'x'})` çağıran ya da doğrudan `fetch` atan herkes yazabilir.
Sunucu tarafında ise `isg_uyelik`, `isg_uye(oda)`, `isg_uye_yazar(oda)` fonksiyonları
**`auth.uid()`** üzerine kurulu (H.9 §7, F-5/F-6). `anon` isteğinde `auth.uid()` NULL
olduğu için bu fonksiyonlar `false` döner ve `grant execute … to authenticated`
gereği `anon` zaten çağıramaz (H.9 §6.2). Yani **istemci modeli ile sunucu modeli
birbirini tutmuyor**; sistem bugün yalnızca `isg_veri_anon` politikasının canlıda açık
olması sayesinde çalışıyor (H.9 §5.1, V-1: içerik **bilinmiyor**). Bu, K-6'nın
"Seçenek A = anon ile devam" seçeneğinin teknik olarak *mümkün* ama güvenlik açısından
*savunulamaz* olduğu anlamına gelir.

**Ek P0 bulgu (yayın ağacı):** `yayin/assets/js/` altındaki istemci, kaynağın çok gerisinde
kalmış durumda. Yayındaki `bulut.js` 823 satır (kaynak 1912) ve `sifreAktarimi` bayrağını
**hiç okumuyor**; yayındaki `giris.js` 637 satır (kaynak 484) ve B3'te kaldırılan istemci
taraflı parola sıfırlama API'sini (`kodGonder`/`kodDogrula`/`sifreSifirla`), ekranda
gösterilen sıfırlama kodunu ve `Y.korunmasiz('sifreGuncelle')` kaçış yolunu hâlâ içeriyor
(ayrıntı: §G). Yani canlı site bugün **kaynaktan daha zayıf**; K-6 kararından bağımsız
olarak yayın ağacının senkronize edilmesi gerekir.

---

## B. Kapsam ve yöntem

### B.1 İncelenen dosyalar

| Dosya | Satır | SHA-256 (ilk 16) | Rol |
| --- | --- | --- | --- |
| `assets/js/bulut.js` | 1912 | `56EDE933918CBDCD` | Kaynak (geliştirme) bulut katmanı |
| `yayin/assets/js/bulut.js` | 823 | `8E1CE3A92CDF141C` | **Yayındaki** (eski) bulut katmanı |
| `assets/js/bulut-kimlik.js` | 58 | `6C426F347E12CC7A` | Gömülü Supabase kimliği |
| `yayin/assets/js/bulut-kimlik.js` | 43 | `170CAEF0843F4481` | Yayındaki gömülü kimlik |
| `assets/js/yetki.js` | 1983 | — | Yerel oturum/rol katmanı |
| `assets/js/giris.js` | 484 | — | Giriş akışı (güncel, B3) |
| `yayin/assets/js/giris.js` | 637 | — | Yayındaki (eski) giriş akışı |
| `index.html` / `yayin/index.html` | — | — | Betik yükleme sırası |
| `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md` | — | — | Sunucu tarafı envanter (çapraz doğrulama) |

Betik sırası (kaynak `index.html:1228-1240`, yayın `yayin/index.html:1188-1200`):
`bulut-kimlik.js` → `bulut.js` → `yetki.js` → … → `giris.js`.
`bulut.js` `ISG.yetki`'ye yalnızca **çalışma anında** eriştiği için bu sıra kırılmıyor.

### B.2 Yapılan taramalar ve sonuçları (yeniden üretilebilir)

`assets/js/*.js`, `yayin/assets/js/*.js`, `index.html`, `yayin/index.html` üzerinde
büyük/küçük harfe duyarsız arama:

| Desen | Eşleşme | Yorum |
| --- | --- | --- |
| `auth/v1` | **0** | GoTrue uç noktası hiç çağrılmıyor |
| `access_token` | **0** | Erişim belirteci hiç okunmuyor/yazılmıyor |
| `refresh_token` | **0** | Yenileme akışı yok |
| `auth.uid` | **0** | İstemci `auth.uid()` varsayımını hiç konuşmuyor |
| `supabase-js` / `createClient` | **0** | SDK hiç yüklenmiyor (CDN dâhil) |
| `.rpc(` | **0** | RPC yüzeyi istemciden **hiç** kullanılmıyor |
| `isg_uye` / `isg_uyelik` | **0 kod** (1 yorum) | Üyelik tabloları/fonksiyonları istemcide çağrılmıyor; tek geçiş `assets/js/bulut.js:163` **yorum** satırı |
| `setSession` / `signInWith*` / `onAuthStateChange` | **0** | Auth API'si hiç kullanılmıyor |
| `Authorization` | **2** (kaynak 603, yayın 257) | İkisi de **anon anahtarını** taşıyor |

> Sonuç: K-8'in "istemci yalnız `/rest/v1/isg_veri` konuşur" bulgusu **doğrulandı**;
> Auth ve RPC yüzeyi istemci tarafında **tamamen yok**.

---

## C. Kimlik bilgisinin kaynağı: siteye gömülü **anon** anahtarı

### C.1 Gömülü kimlik

`assets/js/bulut-kimlik.js`:

| Satır | İçerik (maskeli) | Not |
| --- | --- | --- |
| 34 | `url: 'https://<CANLI_PROJE_REF>.supabase.co'` | Proje adresi |
| 37 | `anahtar: 'eyJhbGciOi…gttM'` | **anon public** JWT |
| 40 | `oda: '<ORTAK_ODA_KODU_MASKELENDI>'` | Ortak oda kodu = fiilî tek sır |
| 43 | `otomatik: true` | Açılışta otomatik eşitleme |
| 46 | `aralik: 20` | Yoklama aralığı (sn) |
| 56 | `sifreAktarimi: false` | Düz metin parola paylaşımı kapalı (B3) |

Dosyanın kendi yorumu da bunu doğruluyor:

- `bulut-kimlik.js:16-25`: "'anon public' anahtar Supabase tasarımı gereği herkese
  açıktır … canlı veritabanındaki politika hâlâ anon rolüne tam okuma/yazma veriyor
  (`for all to anon using (true) with check (true)`) … gerçek sınır **R4 Auth + RLS**'tir
  (`supabase/migrations/20261110_b3_anon_kapatma.sql`, **UYGULANMAMIŞTIR**)."
- `bulut-kimlik.js:48-56`: `sifreAktarimi` "yalnızca **R4 Auth geçişine kadar**" bir
  uyumluluk bayrağıdır.

### C.2 Anahtarın rolü ölçüldü

Anahtarın JWT yükü çözüldüğünde (yalnızca talepler, anahtar yazdırılmadan):

```
role = anon
ref  = <CANLI_PROJE_REF>
iss  = supabase
exp  = 2109015243  ->  2036-10-30
```

Yani istemcinin elindeki belirteç **hiçbir kullanıcıya ait değildir** ve 2036'ya kadar
geçerlidir. `service_role` **kullanılmıyor** (doğru), ancak `anon` rolü de sunucuda
"kimliği doğrulanmamış yabancı" demektir.

### C.3 Anahtarın çalışma anındaki tek kaynağı

`durum.ayar.anahtar` yalnızca **üç** yerden atanır ve üçü de anon anahtarıdır:

| Satır | Kaynak | Açıklama |
| --- | --- | --- |
| `bulut.js:389` (`kimlikUygula`, gövde 385-393) | `ISG_KIMLIK` (gömülü) | Yerel ayar yoksa ve kullanıcı bağlantıyı kesmediyse |
| `bulut.js:1675` (`ayarYaz`, gövde 1671-1682) | Bağlan formu / `girdi.anahtar` | Kullanıcının yapıştırdığı anahtar (yine anon) |
| `bulut.js:1837` (açılış, gövde 1832-1843) | `localStorage['isgtakip.bulut']` | Önceki oturumdan kalan ayar |

Bunların hiçbirinde kullanıcıya özel bir belirteç üretilmiyor; `kimlikOku()` de
(`bulut.js:362-376`) yalnız `url`/`anahtar`/`oda` alanlarını doğruluyor.

---

## D. İstek başlığı: tek üretim noktası ve içeriği

### D.1 Kaynak sürüm (`assets/js/bulut.js:601-605`)

```js
var basliklar = {
  apikey: durum.ayar.anahtar,
  Authorization: 'Bearer ' + durum.ayar.anahtar,
  Accept: 'application/json'
};
```

- `Authorization` başlığı **anon anahtarının kendisi**. `supabase.auth.getSession()`
  benzeri bir çağrı, `session.access_token` okuması veya koşullu başlık seçimi **yok**.
- `istek()` (593-628) tüm HTTP trafiğinin **tek** kapısıdır; `fetch` çağrısı 628'de
  `durum.ayar.url + '/rest/v1/' + TABLO + yol` adresine gider (`TABLO = 'isg_veri'`,
  `bulut.js:26`). Yani başka bir yoldan (ör. Auth) istek atan ikinci bir kapı yok.
- `Prefer` yalnız `secenek.prefer` ile ekleniyor (`616`). Yazma çağrıları:
  - `bulut.js:1271-1276`: `PATCH ?oda=eq.…&guncelleme=eq.…&select=guncelleme`,
    `prefer: 'return=representation'` (koşullu yazma / CAS),
  - `bulut.js:1139-1143`: `POST` + `prefer: 'return=representation'` (ilk yazma),
  - `bulut.js:755-759`: `Prefer: count=exact` (boşluk kanıtı).
- Gövdede kimlik alanı yok: `{ oda, veri, guncelleme }` (`bulut.js:1141`). Sunucu
  "kim yazdı" bilgisini yalnız `auth.uid()`'ten alabilir; gövdeden alamaz.

### D.2 Yayın sürümü (`yayin/assets/js/bulut.js:255-258`)

Birebir aynı desen:

```js
apikey: durum.ayar.anahtar,
Authorization: 'Bearer ' + durum.ayar.anahtar,
```

Yani **iki sürümde de** kullanıcı belirteci yok. Sürüm farkı başlıkta değil, yazma
kapısında (bkz. §G).

### D.3 Sonuç

`apikey` + `Authorization: Bearer <anon>` ikilisi Supabase'in **anon istemci**
sözleşmesidir; doğru kullanımı RLS'in `anon` rolünü kısıtlamasına bağlıdır. Bu projede
ise `anon` rolü kısıtlanmadığı için bu başlık fiilen "tam yetkili istemci" başlığıdır.

---

## E. "Oturum" modeli: yerel bayrak ≠ kimlik doğrulama

### E.1 Parola denetimi istemcide ve düz metin

`assets/js/giris.js`:

| Satır | Kod (özet) | Anlam |
| --- | --- | --- |
| 38 | `function kullaniciDogrula(eposta, sifre)` | Giriş doğrulamasının tamamı istemcide |
| 56 | `if (String(kullanici.sifre \|\| '') !== String(sifre \|\| '')) { throw kimlikHatasi(); }` | **Düz metin** karşılaştırma; hash/KDF yok |
| 70 | `Y.oturumAc(kullanici)` | Başarılıysa yerel oturum açılır |
| 95 | `String(kullanici.sifre \|\| '') === ''` | İlk kurulum tespiti de düz metne bakıyor |
| 122-127 | `B3` notu: `korunmasiz('sifreGuncelle')` kaçış yolu kaldırıldı | İlk şifre belirleme artık `depo.ilkSifreBelirle` üzerinden |
| 476-479 | `Eskiden açık olan kodGonder, kodDogrula, sifreSifirla…` | API yüzeyinden de kaldırılmış |

`kullanici.sifre` alanı paylaşılan JSONB'den geliyor olabilir; `bulut-kimlik.js:56`
(`sifreAktarimi: false`) yalnızca **yazmayı** kapatıyor, okumayı değil. Yani eski
kayıtlarda parola hâlâ bulut satırında durabilir ve `giris.js:56` onu kullanır.
Bu, K-6'dan bağımsız ama aynı kök nedene (sunucu kimliği yok) bağlı **P0** bir bulgudur.

> **Yayın ağacında bu madde daha ağır:** `yayin/assets/js/giris.js` kaynağın B3 öncesi
> hâlidir — sıfırlama kodu istemcide üretilip `localStorage`'a yazılıyor ve posta
> gönderilemediğinde **ekranda gösteriliyor** (`136-160`), `kodDogrula` (`162-182`) ve
> `sifreSifirla` (`184-198`, 6 karakter sınırı) dışarıya açık (`628-634`), şifre
> `Y.korunmasiz('sifreGuncelle')` ile yetki sarmalayıcısı atlanarak yazılıyor (`188`).
> Ayrıca `kullaniciDogrula` (`40-45`) kayıtlı e-posta adreslerini listeliyor ve "şifre
> hatalı" ile "kullanıcı yok" ayrı metinlerle dönüyor → kullanıcı numaralandırma.
> Kaynakta bunların hepsi kapatıldı (`giris.js:34-56` genel hata metni).

### E.2 Oturum kaydı: iki alanlı yerel nesne

`assets/js/yetki.js`:

| Satır | Kod (özet) | Anlam |
| --- | --- | --- |
| 9 | `var OTURUM_ANAHTAR = 'isgtakip.oturum';` | `localStorage` anahtarı |
| 175-196 | `oturum()` → `D.kullaniciBul(oturumKaydi.kullaniciId)` | Oturum, **yerel kullanıcı listesinden** yeniden kuruluyor |
| 184 | `kullaniciId: kullanici.id` | Kimlik = yerel kayıt kimliği (UUID değil, uygulama kimliği) |
| 200 | `oturumKaydi = { kullaniciId: kullanici.id, giris: new Date().toISOString() }` | Sunucu imzası, süre, rol talebi **yok** |
| 203-205 | `D.denetimEkle({ tur:'giris', … })` | Denetim kaydı da istemci üretimi |

Kritik noktalar:

1. **Sunucu bu kaydı bilmiyor.** `isgtakip.oturum` hiçbir isteğe eklenmiyor
   (`Authorization` yalnız anon anahtarı, §D).
2. **Süre/iptal sunucuda yok.** Oturum "geçerliliği" yalnız `D.kullaniciBul()` ve
   `aktif !== false` kontrolüne bağlı (`yetki.js:178`); tarayıcı depolamasını
   düzenleyen kullanıcı bunu aşar.
3. **Rol istemciden.** `yazmaDurumu()` (`bulut.js:290-327`) rolü yerel oturumdan
   okuyup "salt okunur" kararı veriyor. Bu, kullanıcıyı yanlışlıkla 403 döngüsüne
   sokmamak için **iyi bir UX önlemi**, fakat **güvenlik sınırı değil**.

### E.3 Yazma kapısının gerçek değeri

`bulut.js:160-181` yorumu "tarayıcıda **imzalı** oturum olmadan buluta veri iten bir yol
kalmaz" diyor. Kanıt bunu **çürütüyor**: ortada imzalı bir oturum yok; imzasız yerel bir
nesne var. Kapı şunları engelliyor:

- normal kullanıcının oturum kapatıp yazmasını (UX doğruluğu),
- salt okunur rolün gereksiz PATCH üretmesini (`bulut.js:309-320`),
- 401/403 sonrası tekrar deneme fırtınasını (`bulut.js:322-324`).

Kapının **engellemediği** şey: `ISG.yetki.oturumAc({id:'…'})` çağrısı veya doğrudan
`fetch('…/rest/v1/isg_veri', {method:'PATCH', headers:{apikey, Authorization:'Bearer <anon>'}, …})`.
İkincisi için tarayıcı konsolu yeterli; anon anahtar zaten sayfada.

---

## F. Sunucu tarafı beklentisiyle çapraz doğrulama (H.9)

### F.1 Uyumsuzluk matrisi

| Katman | İstemcinin yaptığı | Sunucunun beklediği (H.9) | Sonuç |
| --- | --- | --- | --- |
| Kimlik | `anon` JWT (§C) | `authenticated` + `auth.uid()` (§7, F-5/F-6) | `auth.uid()` = NULL → `isg_uye()` false |
| Yazma yetkisi | Yerel `yetki.oturum()` + rol (§E) | `isg_uye_yazar(oda)` RLS'i (§5.1 V-3/V-4) | Sunucu istemci kararını **görmüyor** |
| Üyelik | Hiç okumuyor (0 eşleşme) | `isg_uyelik` yalnız `kullanici_id = auth.uid()` (§5.2 U-1) | İstemci rolü yerel kayıttan alıyor |
| RPC | Hiç çağırmıyor (0 eşleşme) | `isg_uye`/`isg_uye_yazar` `authenticated`'a grant'li (§6.2) | Fonksiyonlar **ölü yatırım** |
| Tablo erişimi | `/rest/v1/isg_veri` doğrudan | `grant` + RLS | Bugün yalnız V-1 (`isg_veri_anon`) sayesinde çalışıyor |

### F.2 Sunucu tarafındaki iki ayrı kapı

- **`isg_veri_anon` (V-1):** H.9 §5.1'e göre varlığı biliniyor, **içeriği bilinmiyor**;
  `20261112:193-194` "bilerek açık bırakıldı" diyor. İstemci bugün bu kapıdan geçiyor.
- **`isg_veri_uye_*` (V-2/V-3/V-4):** `authenticated` için doğru kurulmuş; ancak
  istemci hiç `authenticated` olmadığı için **pratikte kullanılmıyor**.

H.9 §6.2/§6.3 ölçümleri `anon`'un fonksiyon EXECUTE yetkisinin **kapalı** olduğunu
(`false`), `anon` rolünün yetkili bir role üyeliğinin **0 satır** olduğunu gösteriyor.
Yani "anon anahtarıyla RPC çağırıp `auth.uid()`'siz çalıştırma" yolu da kapalı.
Geriye tek çalışan yol kalıyor: **V-1 anon tablo politikası**.

### F.3 Sonuç: model tek cümlede

> Sunucu "kimliği doğrulanmış üye" modeline göre kurulmuş; istemci ise "anon + yerel
> oturum" modeliyle çalışıyor. İkisini bugün birleştiren tek şey, kapatılması gereken
> `isg_veri_anon` politikasıdır.

---

## G. Sürüm sapması: kaynak ≠ yayın

| Ölçüm | `assets/js/bulut.js` | `yayin/assets/js/bulut.js` |
| --- | --- | --- |
| Satır sayısı | **1912** | **823** |
| SHA-256 (ilk 16) | `56EDE933918CBDCD` | `8E1CE3A92CDF141C` |
| `Authorization: Bearer <anon>` | 603 | 257 |
| `yazmaDurumu` / `yazmaEngeli` | **var** (290-340, 1138) | **yok** (0 eşleşme) |
| `sunucuReddi` (401/403 hatırlama) | **var** (182-214, 322) | **yok** (0 eşleşme) |
| Koşullu yazma (CAS, PATCH) | var (1271-1276) | var (384-392) |
| İlk yazma (POST) | `resolution=merge-duplicates` **yok** (1130) → 409 çakışma korunur | `resolution=merge-duplicates` **var** (398) → körlemesine upsert |
| `sifreAktarimi` okuması | **3** eşleşme (`bulut.js`) | **0** eşleşme → düz metin parola paylaşılan gövdeye yazılır |
| `sifreAktarimi` bayrağı | var (`bulut-kimlik.js:56`) | **yok** (43 satırlık dosya) |
| `giris.js` satır sayısı | 484 | 637 |
| İstemci taraflı parola sıfırlama | **yok** (`giris.js:476-479`) | **var** (`kodGonder` 138-160, `kodDogrula` 162-182, `sifreSifirla` 184-198; API 628-634) |
| Kullanıcı numaralandırma koruması | var (tek genel hata, `giris.js:34-56`) | **yok** (kayıtlı e-postalar listelenir, ayrı metinler: `giris.js:30-45`) |
| `korunmasiz('sifreGuncelle')` kaçış yolu | kaldırıldı | **var** (`yayin/assets/js/giris.js:188`) |
| Şifre asgari uzunluğu | 8 (`giris.js:86-89`) | 6 (`yayin/assets/js/giris.js:186`) |
| `index.html` sürüm damgası | `bulut.js?v=0930a089` | `bulut.js?v=ca99ce81` |

Sonuçlar:

1. **Başlık modeli iki sürümde aynı**: ikisi de anon. K-6 bulgusu yayın için de geçerli.
2. **Yazma kapısı yalnız kaynakta var.** Yayındaki sürüm, yerel oturum/rol denetimi
   olmadan doğrudan PATCH/POST atıyor. Yani canlı site, kaynaktaki "R-1/F-2" korumasına
   sahip değil. Bu, K-6 kararını beklemeden **yayın senkronizasyonu** gerektiriyor
   (`tools/yayin-hazirla.js` ile üretilmeli).
3. **Yayındaki yazma protokolü daha zayıf:** kaynak POST'ta bilinçli olarak
   `resolution=merge-duplicates` kullanmıyor (1130: yarışan yazmada 409 alınıp
   körlemesine ezme engelleniyor); yayın sürümü bu bayrağı kullanıyor (398). Yani canlı
   sitede, K-6'dan bağımsız bir **veri ezilmesi (lost update)** riski de var.
4. `yayin/bulut-kimlik.js` B3 güvenlik notunu ve `sifreAktarimi` bayrağını içermiyor;
   yayındaki `bulut.js` bayrağı hiç okumadığı için (§G tablo) canlı istemci **düz metin
   parolaları paylaşılan kayda yazma** davranışına sahip. Kaynakta bu varsayılan kapalı
   (`bulut-kimlik.js:56`).
5. `yayin/assets/js/giris.js` B3 öncesi sürümdür: ekranda gösterilen sıfırlama kodu,
   dışarıya açık `kodGonder`/`sifreSifirla` API'si, `korunmasiz` kaçış yolu ve kullanıcı
   numaralandırması canlıda hâlâ mevcut (§E.1 uyarısı).
6. Yayın `index.html` sırası doğru (`bulut-kimlik` → `bulut` → `yetki` → `giris`); ancak
   `bulut.js` `yetki.js`'ten **önce** yükleniyor. `ISG.yetki` yalnız çalışma anında
   okunduğu için kırılma yok (kaynakta da aynı sıra).

> **Not:** Bu bölüm "kaynak = yayın" varsayımının **yanlış** olduğunu kanıtlar. K-6
> uygulanırken iki ağacın birlikte güncellenmesi zorunludur; aksi hâlde düzeltme canlıya
> hiç ulaşmaz.

---

## H. K-6 karar tablosu

### H.1 Seçenekler

**Seçenek A — Anon anahtarı + yerel oturum ile devam (mevcut mimari)**

- İstemci değişikliği: **yok** (yalnız yayın senkronizasyonu).
- Sunucu değişikliği: `isg_veri_anon` politikasının **açık kalması**; `anon`'a
  SELECT/INSERT/UPDATE izninin sürdürülmesi.
- Çalışma koşulu: oda kodunu (`<ORTAK_ODA_KODU_MASKELENDI>`) bilen herkes tam okuma/yazma.

**Seçenek B — Supabase Auth'a geçiş (GoTrue oturumu + `authenticated` rolü)**

- İstemci: `/auth/v1/token?grant_type=password` (veya supabase-js) ile oturum aç;
  `access_token`'ı bellekte, `refresh_token`'ı güvenli depoda tut; `istek()` başlığında
  `Authorization: Bearer <access_token>`, `apikey` **anon olarak kalır**.
- Sunucu: `20261112_b3_p3_rls_tek_model.sql` (P3-b: fonksiyonlar + politikalar) ve
  `20261113_b3_p3a_anon_yetki_kapatma.sql` (P3-a: `anon` EXECUTE kapatma) betiklerini
  uygula, `isg_veri_anon`'u düşür, `isg_uyelik` kayıtlarını `auth.users` kimlikleriyle eşle.

### H.2 Karşılaştırma

| Kriter | A: anon + yerel oturum | B: Supabase Auth |
| --- | --- | --- |
| Sunucu kimlik doğrulaması | **Yok** | Var (`auth.uid()`) |
| RLS gerçekten uygulanır mı | Hayır (anon kapısı açık) | Evet (V-2/V-3/V-4 devreye girer) |
| "Kim yazdı" kanıtı | İstemci üretimi, silinebilir | Sunucu tarafı `auth.uid()` |
| Yetki yükseltme (rol değiştirme) | `localStorage` düzenlemesi yeterli | `isg_uyelik`'te yazma politikası yok → mümkün değil |
| Oda kodunu bilen yabancı | Okur **ve yazar** | Odaya üye değilse hiçbir satır görmez |
| Parola güvenliği | Düz metin, istemcide karşılaştırma | GoTrue (bcrypt), sunucuda doğrulama |
| Çevrimdışı kullanım | Aynen korunur | Korunur; yazma için geçerli token gerekir |
| İstemci değişikliği | 0 satır (yalnız yayın senkronizasyonu, §G) | `istek()`, `oturumAl()`, `yazmaDurumu()`, `giris.js`, 401/403 akışı |
| Sunucu değişikliği | 0 (mevcut risk sürer) | 3 migration + kullanıcı göçü |
| Geri alma | — | `isg_veri_anon` düşürülmeden önce tam geri dönüş mümkün |
| Kalan risk | **Yüksek / kabul edilemez** | Geçiş dönemi: orta → hedef: düşük |
| Teknik borç | Büyür (`isg_uye*`, `isg_uyelik` ölü) | Azalır |

### H.3 Karar ve gerekçe

**K-6 = Seçenek B**, iki aşamalı ve geri alınabilir sırayla:

**B1 — Sunucu hazırlığı (istemci hâlâ anon; risk değişmez, ama ölçülür)**

0. **Yayın ağacını senkronize et** (`node tools/yayin-hazirla.js`, §G). Bu adım K-6'dan
   bağımsızdır ve canlıdaki üç ayrı riski kapatır: yazma kapısının yokluğu, POST'ta
   `resolution=merge-duplicates` ile körlemesine ezme ve düz metin parola/sıfırlama API'si.
1. `isg_veri_anon` politikasının canlı tanımını **oku** (H.9 §12/S-2): `pg_policies`
   çıktısı alınmadan hiçbir şey düşürülmez.
2. `20261112_b3_p3_rls_tek_model.sql` (P3-b) + `20261113_b3_p3a_anon_yetki_kapatma.sql`
   (P3-a) betiklerini uygula. H.9 §6.2, `anon = false` ölçümünün bu betiklerin **canlıya
   uygulanmadığını** gösterdiğini kaydediyor (dosyalar UYGULANMADI damgalı;
   `test/sema_rls_test.js:75-76`).
3. Kullanıcı göçü: parola hash'i olmadığı için **davet/sıfırlama** akışı zorunlu
   (§E.1; `giris.js`'te kod gönderme kaldırılmış).
4. Ölçüm: `isg_uyelik.kullanici_id` ↔ `auth.users.id` eşleşme oranı.

**B2 — İstemci geçişi (tek kapıda)**

5. `bulut.js` `istek()`: `Authorization` **yalnız** `accessToken` taşısın; token yoksa
   yazma kapalı kalsın (okuma için anon'a düşmek, kapatılacak politikaya bağımlı olduğu
   için tercih edilmez).
6. `giris.js`: `kullaniciDogrula` yerine Auth çağrısı; `yetki.oturumAc` yerel kaydı yalnız
   **önbellek** olarak tutsun, kimlik kaynağı olmasın.
7. 401 → `refreshSession`, 403 → `isg_uye_yazar` sonucu; `sunucuReddi` mantığı korunur.
8. Ancak bundan sonra `isg_veri_anon` **düşürülür** ve `anon` tablo izinleri revoke edilir.

**Neden A değil:** A, güvenlik adına yapılmış tüm sunucu yatırımını (`isg_uyelik`,
`isg_uye`, `isg_uye_yazar`, V-2…V-4, `20261109`–`20261113` betikleri) etkisiz bırakır ve
tek sır olarak **herkese açık bir oda kodu** bırakır. İş güvenliği kayıtları kişisel veri
içerdiğinden bu, KVKK açısından da savunulamaz. A'nın tek meşru kullanımı, B tamamlanana
kadar **yazmanın kapatıldığı** (salt okunur yayın) geçici konumdur.

### H.4 Karar öncesi kapatılması gereken ölçüm boşlukları (H.9 §12)

| # | Boşluk | Neden K-6 için kritik |
| --- | --- | --- |
| S-2 | `isg_veri_anon` politika ifadesi okunmadı | A'nın "bugün çalışıyor" kanıtı bu; içerik bilinmeden kapatma riski ölçülemez |
| S-3 | `isg_veri`/`isg_uyelik`/`isg_oda` tablo ACL'leri ölçülmedi | `authenticated`'ın gerçekten yazabildiği doğrulanmalı |
| S-4 | `isg_uye`/`isg_uye_yazar` fonksiyon ACL'leri ölçülmedi | B2'de RPC'ye geçilirse gerekli |
| S-5 | `auth.users` erişimi ve kullanıcı göçü ölçülmedi | B1.3 planının girdisi |

### H.5 Değişiklik kontrolü (bu denetim)

| Ölçüm | Sonuç |
| --- | --- |
| Kaynak dosya düzenlemesi | **0** |
| Kaynak dosya silme | **0** |
| Yeni dosya | **1** — bu rapor (`test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md`) |
| `git status --porcelain` (denetim sonrası) | 18 satır: **12 ` M`** (denetim öncesinden gelen değişiklikler) + **6 `??`** (5 önceden var olan untracked + bu rapor); bu denetimde kaynak kodu değişmedi |

Değişik dosyalar (denetimden önce de aynıydı): `README.md`, `assets/js/bulut.js`,
`index.html`, `package.json`, `supabase/MIGRASYON-DURUM.md`,
`test/PG-ORTAM-ONKONTROL.sql`, `test/girisbuluttest.js`, `test/sema_rls_test.js`,
`test/senkrontest.js`, `test/sifirlamaguvenlik_test.js`, `tools/kontrol.js`,
`tools/yayin-hazirla.js`.
Untracked: `supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql`,
`test/D-2-C-4-2-GUVENLIK-ENVANTER-TASLAGI.md`, `test/H-9-SUPABASE-RLS-GUVENLIK-ENVANTERI.md`,
`test/Resimler.lnk`, `test/pg-sonuc-20261118-1235.csv`, `test/H-9-K6-KIMLIK-MODELI-KANIT-RAPORU.md`.

---

## Ek: Yeniden üretim komutları

```powershell
# 1) Auth izleri (0 beklenir; `isg_uye` yalnız bulut.js:163 yorumunda geçer)
foreach ($p in @('auth/v1','access_token','refresh_token','auth\.uid','supabase-js',
                 'createClient','\.rpc\(','isg_uye','isg_uyelik','setSession',
                 'signInWith','onAuthStateChange')) {
  "$p -> " + (Select-String -Path assets\js\*.js,yayin\assets\js\*.js,index.html,yayin\index.html -Pattern $p -AllMatches).Matches.Count
}

# 2) Tek Authorization noktası
Select-String -Path assets\js\bulut.js,yayin\assets\js\bulut.js -Pattern 'Authorization'

# 3) Oturum deposu
Select-String -Path assets\js\yetki.js -Pattern 'isgtakip\.oturum|kullaniciId: kullanici\.id'

# 4) Sürüm sapması
Get-FileHash assets\js\bulut.js,yayin\assets\js\bulut.js -Algorithm SHA256
(Get-Content assets\js\giris.js).Count; (Get-Content yayin\assets\js\giris.js).Count

# 5) Yayında B3 öncesi parola davranışı
Select-String -Path assets\js\bulut.js,yayin\assets\js\bulut.js -Pattern 'sifreAktarimi'
Select-String -Path yayin\assets\js\giris.js -Pattern 'kodGonder|sifreSifirla|korunmasiz'

# 6) Değişiklik kontrolü (bu denetimde tek fark: bu rapor)
git status --porcelain
```

