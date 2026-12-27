# `ekip-uye-ekle` Edge Function (FAZ-4.1 / FAZ-4.1b)

OSGB Müdürü (veya Sistem Yöneticisi) **kendi OSGB'si ve kendi işyerleri** içinde
gerçek giriş hesabı olan bir ekip üyesi ekler:

| Üye tipi | `rol` | `nitelik` | Ek alan |
|---|---|---|---|
| İşyeri Yetkilisi | `yonetici` | `null` | — |
| İSG Uzmanı | `yetkili` | `isgUzmani` | `uzman_sinifi` ∈ `A\|B\|C` (zorunlu) |
| İşyeri Hekimi | `yetkili` | `isyeriHekimi` | `belge_bitis` (opsiyonel, `YYYY-MM-DD`) |
| DSP | `yetkili` | `dsp` | `belge_bitis` (opsiyonel, `YYYY-MM-DD`) |
| Görüntüleyici | `goruntuleyici` | `null` | — |

Dosyalar:

- `index.ts` — HTTP handler + JWT/rol doğrulaması + `service_role` yazımı +
  geri alma (rollback) + denetim izi (`isg_denetim_iz`: `modul='ekip'`,
  `tur='uye_ekle'`).
- `dogrulama.ts` — saf doğrulama/karar kuralları (sıfır import, ağ yok).
  Aynı dosya Node testinde tip soyma ile çalıştırılır
  (`test/p41_ekip_uye_ekle_test.js`): test edilen kural = canlıdaki kural.

## Ortam değişkenleri

| Ad | Kaynak | Zorunlu |
|---|---|---|
| `SUPABASE_URL` | Supabase otomatik sağlar | evet |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase otomatik sağlar | evet |
| `EKIP_SITE_URL` | elle: `supabase secrets set EKIP_SITE_URL=...` | hayır (varsayılan `https://isgtakipmerkezi.com.tr/`) |

`EKIP_SITE_URL`, şifre belirleme bağlantısının döneceği adrestir ve Supabase
Auth → **URL Configuration → Redirect URLs** listesinde kayıtlı olmalıdır.

## Canlıya alma (tek satır)

```bash
npx supabase functions deploy ekip-uye-ekle --project-ref ihvlgjdibgurtfmcxhbu
```

Ön koşul: `npx supabase login` (veya `SUPABASE_ACCESS_TOKEN`) ve pilot projede
`supabase/pilot/01`–`07` şemasının uygulanmış olması. `06`/`07` uygulanmışsa
`isg_denetim_iz.modul` / `.tur` sütunları hazırdır.

## Davranış özeti

- `Authorization: Bearer <jwt>` yoksa/geçersizse **401**.
- Çağıranın `isg_uyelik` satırı `aktif = true` ve rolü
  `osgbMuduru | sistemYoneticisi` değilse **403**.
- `osgb_id` **asla** gövdeden güvenilerek alınmaz: `osgbMuduru` için hedef
  OSGB daima çağıranın kendi `isg_uyelik.osgb_id` değeridir; `sistemYoneticisi`
  için gövdedeki uuid `isg_osgb` içinde **aktif** olarak doğrulanır.
- `isyeri_ids` listesinin tamamı `isg_isyeri` tablosunda
  `osgb_id = hedef` ve `aktif = true` olmalıdır; tek bir yabancı/bulunamayan
  işyeri tüm isteği **403** ile reddeder.
- Kullanıcı **parolasız** oluşturulur; `resetPasswordForEmail` ile tek
  kullanımlık şifre belirleme bağlantısı gönderilir (`#access_token=…&type=recovery`
  → istemci `giris.js` "Yeni şifre" formunu açar). Parola üretilmez, istenmez,
  yanıtta dönmez.
- **FAZ-4.1b — opsiyonel geçici şifre:** gövdede `gecici_sifre` verilirse
  (10–72 karakter, boşluksuz, kontrol karakteri yok; değilse **400
  `gecersiz_sifre`**) hesap bu parolayla, e-postası onaylı olarak açılır ve
  **davet e-postası hiç gönderilmez** (Supabase ücretsiz SMTP saatlik sınırına
  takılmamak için). `user_metadata.sifre_degistir = true` işaretlenir; istemci
  ilk girişte "İlk giriş: lütfen yeni şifrenizi belirleyin" ekranını açar ve
  `PUT /auth/v1/user` ile şifreyi güncellerken işareti `false` yapar. Yanıt
  `davet: true|false` döndürür; **parola değeri yanıta, denetim izine
  (`isg_denetim_iz.ozet` yalnız "geçici şifre" etiketi alır), loglara ve hata
  mesajlarına hiçbir yolda yazılmaz.**
- Herhangi bir adım düşerse o ana kadar yazılanlar geri alınır (atamalar →
  üyelik → auth kullanıcısı) ve sabit, sızıntısız Türkçe hata dönülür.
- CORS: joker `*` yok; yalnız `https://isgtakipmerkezi.com.tr` ve
  `http://localhost[:port]` / `http://127.0.0.1[:port]`.

Ayrıntılı kararlar ve risk listesi: kök dizindeki
`FAZ-4.1-OSGB-EKIP-YONETIMI-KAPANIS.md`.
