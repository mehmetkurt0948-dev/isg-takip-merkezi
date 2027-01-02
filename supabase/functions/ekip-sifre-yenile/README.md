# `ekip-sifre-yenile` Edge Function (FAZ-4.5)

OSGB Müdürü (veya Sistem Yöneticisi) **kendi OSGB'sindeki** mevcut bir ekip
üyesinin parolasını yönetici olarak yeniler. İki mod vardır:

- `mod = 'sifirlama_epostasi'` — hedefe **tek kullanımlık** şifre-belirleme
  bağlantısı gönderilir (`resetPasswordForEmail`, `redirectTo` = `EKIP_SITE_URL`).
  Bağlantı `#access_token=…&type=recovery` ile siteye döner; istemci bu hash'i
  zaten işler (`assets/js/giris.js`).
- `mod = 'gecici_sifre'` — yöneticinin verdiği geçici parola (10–72 karakter,
  boşluksuz, kontrol karakteri yok) hedefe yazılır ve
  `user_metadata.sifre_degistir = true` konur; **e-posta gönderilmez** (Supabase
  ücretsiz SMTP saatlik sınırı). Hedef ilk girişte “yeni şifre belirleme”
  ekranını görür ve parola güncellenince işaret `false` yapılır.

Hedef üye `ekip-uye-listele` yanıtındaki `user_id` ile adreslenir; `user_id`
yalnız istemci **belleğinde** tutulur (DOM'a metin olarak basılmaz,
`localStorage`'a yazılmaz).

Dosyalar:

- `index.ts` — HTTP handler (`POST` + `OPTIONS`), JWT/rol kapısı, hedef üye
  okuması, mod yolu (e-posta / geçici şifre), geri almalı yazma zinciri ve
  denetim izi (`isg_denetim_iz`: `modul='ekip'`, `tur='uye_sifre_yenile'`).
- `dogrulama.ts` — saf doğrulama/karar katmanı (sıfır import, ağ yok).
  Aynı dosya Node testinde tip soyma ile çalıştırılır
  (`test/p45_ekip_sifre_yenile_test.js`): test edilen kural = canlıdaki kural.

## Ortam değişkenleri

| Ad | Kaynak | Zorunlu |
|---|---|---|
| `SUPABASE_URL` | Supabase otomatik sağlar | evet |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase otomatik sağlar | evet |
| `EKIP_SITE_URL` | `npx supabase secrets set` | hayır (varsayılan `https://isgtakipmerkezi.com.tr/`) |

`EKIP_SITE_URL` yalnız `sifirlama_epostasi` modunda kullanılır: şifre-belirleme
bağlantısının döneceği adrestir (`redirectTo`). Yalnız `https://` değerleri
kabul edilir; boş veya biçimi uymayan değerde varsayılan adres kullanılır. Adres
Supabase panelinde **Authentication → URL Configuration → Redirect URLs**
listesinde kayıtlı olmalıdır, aksi hâlde Supabase bağlantıyı siteye
yönlendirmez.

```bash
npx supabase secrets set EKIP_SITE_URL="https://isgtakipmerkezi.com.tr/" --project-ref ihvlgjdibgurtfmcxhbu
```

## Canlıya alma (tek satır)

```bash
npx supabase functions deploy ekip-sifre-yenile --project-ref ihvlgjdibgurtfmcxhbu
```

Ön koşul: `npx supabase login` (veya `SUPABASE_ACCESS_TOKEN`) ve pilot projede
`supabase/pilot/01`–`08` şemasının uygulanmış olması. Uç yayında değilse istemci
**404** görür; `#ekip` ekranı “Şifre yenile” düğmesini gizler.

## Davranış özeti

- `Authorization: Bearer <jwt>` yoksa/geçersizse **401**.
- Çağıranın `isg_uyelik` satırı `aktif = true` ve rolü
  `osgbMuduru | sistemYoneticisi` değilse **403**.
- `osgb_id` **asla** gövdeden güvenilerek alınmaz: `osgbMuduru` için hedef
  OSGB daima çağıranın kendi `isg_uyelik.osgb_id` değeridir ve gövdedeki
  `osgb_id` okunmaz; `sistemYoneticisi` için gövdedeki uuid `isg_osgb` içinde
  **aktif** olarak doğrulanır.
- Hedef üye `(user_id = hedef_user_id, osgb_id = hedef OSGB)` ile aranır;
  satır yoksa **404** `uye_yok` — başka OSGB'nin üyesi bu uçtan hiç
  görünmez/sıfırlanamaz (OSGB veri izolasyonu).
- Gövde **beyaz liste** ile okunur (`hedef_user_id`, `osgb_id`, `mod`,
  `gecici_sifre`). Bilinmeyen alan (ör. `eposta`, `rol`, `nitelik`, `token`) →
  **400** `gecersiz_istek`. `mod` iki değerden biri olmalıdır
  (`gecersiz_mod`); mod ↔ alan uyumu zorunludur: `sifirlama_epostasi` modunda
  `gecici_sifre` gönderilirse istek **400** `gecersiz_istek` ile reddedilir,
  `gecici_sifre` modunda parola yoksa **400** `gecersiz_sifre` döner.
- Yönetim rolündeki (`sistemYoneticisi`, `osgbMuduru`) satırın parolası bu
  uçtan yenilenemez → **403** `hedef_kilitli`; çağıranın kendi kaydı → **403**
  `kendi_kayit`. Bu uç bir yetki yükseltme aracı değildir.
- `gecici_sifre` 10–72 karakter olmalı, boşluk ve kontrol karakteri
  içermemelidir; değer **kırpılmaz** (kırpma parolayı değiştirirdi).
- Yazma zinciri (`gecici_sifre`): auth `user_metadata` (`sifre_degistir = true`,
  mevcut anahtarlar korunur) → auth parola → `isg_denetim_iz`. Meta verisi
  düşerse hiçbir şey değişmemiştir; parola düşerse meta verisi **geri alınır**
  ve **502** `kayit_yapilamadi` döner.
- `sifirlama_epostasi` yolunda e-posta gönderilemezse **502**
  `eposta_gonderilemedi`.
- Denetim izi PII taşımaz: yalnız mod etiketi
  (ör. `Ekip üyesi parolası yenilendi: mod=geçici şifre`). Parola, e-posta,
  `user_id` ve token denetim izine, loga ve yanıta **hiçbir yolda** yazılmaz.
  Denetim izi yazılamazsa **502** `kayit_yapilamadi` döner; gönderilen e-posta
  ve yazılan geçici parola geri alınamaz (geçici parolada hedef ilk girişte
  yeni parola belirlemek zorundadır).
- Yanıt yalnız mod etiketi ve durum bayrağı taşır:
  `{ tamam: true, mod: 'sifirlama_epostasi', eposta_gonderildi: true }` veya
  `{ tamam: true, mod: 'gecici_sifre', sifre_degistir_zorunlu: true }`.
  Parola, e-posta, token ve `user_id` **dönmez**.
- Hata yanıtları sabit kodlu, sızıntısız Türkçe mesajlardır; sunucu hata
  gövdesi (`message`/`hint`/`details`) ve SQL ayrıntısı çağırana taşınmaz.
- CORS: joker `*` yok; yalnız `https://isgtakipmerkezi.com.tr` ve
  `http://localhost[:port]` / `http://127.0.0.1[:port]`. Yanıt
  `Cache-Control: no-store`.

## Bilinen sınırlar

- `gecici_sifre` yolu Supabase Auth parola güncellemesini kullanır; eski parola
  bilinmediği için bu adım **geri alınamaz**. Geri alma yalnız kullanıcı meta
  verisinde mümkündür.
- Supabase ücretsiz SMTP’de saatlik e-posta sınırı vardır; sınır aşılırsa
  `eposta_gonderilemedi` döner. Sık ihtiyaçta `gecici_sifre` modu tercih edilir.
- Bu uç üyeliğin `aktif` alanına ve rolüne **dokunmaz**; parola yenilemek pasif
  bir üyeye erişim kazandırmaz (erişim kapısı `isg_uyelik.aktif` üzerinden RLS
  ve oturum kapısında ayrıca kapalıdır).
