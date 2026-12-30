# `ekip-uye-listele` Edge Function (FAZ-4.3)

OSGB Müdürü (veya Sistem Yöneticisi) **kendi OSGB'sinin** ekip listesini okur:
ad soyad, e-posta, aktif/pasif durum, rol/nitelik/sınıf, belge bitişi, erişim
verilen işyeri sayısı + adları, etkin görevlendirme sayısı ve ilk/son giriş
tarihleri. Bir sonraki fazda (`#ekip` düzenleme/pasife alma) aynı satırlardaki
`user_id` güncelleme anahtarı olarak kullanılacaktır.

Dosyalar:

- `index.ts` — HTTP handler (`POST` + `OPTIONS`), JWT/rol kapısı, `service_role`
  okumaları, `auth.users` sayfalama, denetim izi (`isg_denetim_iz`:
  `modul='ekip'`, `tur='uye_listele'`).
- `dogrulama.ts` — saf doğrulama/karar katmanı (sıfır import, ağ yok).
  Aynı dosya Node testinde tip soyma ile çalıştırılır
  (`test/p42_ekip_uye_listele_test.js`): test edilen kural = canlıdaki kural.

## Ortam değişkenleri

| Ad | Kaynak | Zorunlu |
|---|---|---|
| `SUPABASE_URL` | Supabase otomatik sağlar | evet |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase otomatik sağlar | evet |

Ek secret gerekmez (`ekip-uye-ekle`'deki `EKIP_SITE_URL` bu fonksiyonda
kullanılmaz).

## Canlıya alma (tek satır)

```bash
npx supabase functions deploy ekip-uye-listele --project-ref ihvlgjdibgurtfmcxhbu
```

Ön koşul: `npx supabase login` (veya `SUPABASE_ACCESS_TOKEN`) ve pilot projede
`supabase/pilot/01`–`07` şemasının uygulanmış olması. Uç yayında değilse
istemci **404** görür ve `#ekip` ekranı ham tablo okumasına (güvenli geri
düşüş) döner; ad soyad/e-posta/giriş bilgisi o modda boş kalır ve ekranda bilgi
notu görünür.

## Davranış özeti

- `Authorization: Bearer <jwt>` yoksa/geçersizse **401**.
- Çağıranın `isg_uyelik` satırı `aktif = true` ve rolü
  `osgbMuduru | sistemYoneticisi` değilse **403**.
- `osgb_id` **asla** gövdeden güvenilerek alınmaz: `osgbMuduru` için hedef
  OSGB daima çağıranın kendi `isg_uyelik.osgb_id` değeridir ve gövdedeki
  `osgb_id` okunmaz (`osgbMuduru` istemcisi gövdeyi boş gönderir);
  `sistemYoneticisi` için gövdedeki uuid `isg_osgb` içinde **aktif** olarak
  doğrulanır.
- Liste yalnız hedef OSGB'nin üyelerini içerir: `isg_uyelik` ve `isg_isyeri`
  sorguları `osgb_id = hedef` (işyeri ayrıca `aktif = true`) süzgeciyle okunur,
  `isg_uyelik_isyeri` yalnız hedef üyelerin `user_id` listesiyle okunur.
  Saf katman aynı süzgeçleri ikinci kez uygular (başka OSGB'nin üyesi, işyeri
  adı veya ataması sonuca girmez).
- Kişi bilgisi `auth.users` üzerinden **beyaz listeden** çözülür: `email`,
  `user_metadata.ad_soyad`, `created_at` (ilk giriş), `last_sign_in_at`
  (son giriş). Parola özeti, token, oturum bilgisi, `identities` veya başka
  auth alanı yanıta **hiç** girmez.
- `user_id` yanıtta döner (Faz 4 güncelleme anahtarı); istemci onu DOM'a metin
  olarak basmaz ve `localStorage`'a yazmaz.
- Pasif üyeler listeden düşmez ("Pasif" rozetiyle görünür). K-4: veri erişimi
  (`erisim_izni`) ve aktif görevlendirme (`aktif_gorevlendirme`) ayrı
  sütunlardır; "etkin görevlendirme" yalnız iki bayrağı da `true` olan ve tarih
  aralığı bugünü kapsayan satırları sayar.
- Sınırlar: tek yanıtta en çok **200 üye** (`uye_cok` → 409, liste kırpılmaz),
  üye başına en çok **4 işyeri adı** (tam sayı `isyeri_sayisi`), en çok 2000
  atama satırı, 1000 işyeri. `auth.users` listesi 500'lük sayfalarla okunur ve
  tüm üyeler bulunduğunda erken çıkar (en çok 8 sayfa).
- Denetim izi PII taşımaz: yalnız üye sayısı (`Ekip listesi görüntülendi ·
  üye=N`). İz yazılamazsa liste dönmez (**502**, fail-closed).
- Hata yanıtları sabit kodlu, sızıntısız Türkçe mesajlardır; sunucu hata
  gövdesi (`message`/`hint`/`details`) ve SQL ayrıntısı çağırana taşınmaz.
- CORS: joker `*` yok; yalnız `https://isgtakipmerkezi.com.tr` ve
  `http://localhost[:port]` / `http://127.0.0.1[:port]`. Yanıt
  `Cache-Control: no-store`.
