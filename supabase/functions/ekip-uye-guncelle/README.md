# `ekip-uye-guncelle` Edge Function (FAZ-4.4)

OSGB Müdürü (veya Sistem Yöneticisi) **kendi OSGB'sindeki** mevcut bir ekip
üyesini günceller: ad soyad, rol (`yonetici | yetkili | goruntuleyici`), İSG
uzmanı için uzman sınıfı (`A|B|C`), aktif/pasif durumu ve erişim verilen
işyerleri listesi. Hedef üye `ekip-uye-listele` yanıtındaki `user_id` ile
adreslenir; `user_id` yalnız istemci **belleğinde** tutulur (DOM'a metin olarak
basılmaz, `localStorage`'a yazılmaz).

Dosyalar:

- `index.ts` — HTTP handler (`POST` + `OPTIONS`), JWT/rol kapısı, hedef üye
  okuması, işyeri kapsamı, geri almalı yazma zinciri ve denetim izi
  (`isg_denetim_iz`: `modul='ekip'`, `tur='uye_guncelle'`).
- `dogrulama.ts` — saf doğrulama/karar katmanı (sıfır import, ağ yok).
  Aynı dosya Node testinde tip soyma ile çalıştırılır
  (`test/p43_ekip_uye_guncelle_test.js`): test edilen kural = canlıdaki kural.

## Ortam değişkenleri

| Ad | Kaynak | Zorunlu |
|---|---|---|
| `SUPABASE_URL` | Supabase otomatik sağlar | evet |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase otomatik sağlar | evet |

Ek secret gerekmez (`ekip-uye-ekle`'deki `EKIP_SITE_URL` bu fonksiyonda
kullanılmaz; bu uç e-posta göndermez).

## Canlıya alma (tek satır)

```bash
npx supabase functions deploy ekip-uye-guncelle --project-ref ihvlgjdibgurtfmcxhbu
```

Ön koşul: `npx supabase login` (veya `SUPABASE_ACCESS_TOKEN`) ve pilot projede
`supabase/pilot/01`–`07` şemasının uygulanmış olması. Uç yayında değilse
istemci **404** görür; `#ekip` ekranı düzenleme/pasife alma düğmelerini gizler
(ham tablo okumasına geri düşüşte `user_id` yoktur, satır adreslenemez).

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
  görünmez/değiştirilemez (OSGB veri izolasyonu).
- Gövde **beyaz liste** ile okunur (`hedef_user_id`, `ad_soyad`, `rol`,
  `uzman_sinifi`, `aktif`, `isyeri_idleri`, `osgb_id`, `rol_degisimi_onay`).
  Bilinmeyen alan (ör. `nitelik`, `eposta`, `gecici_sifre`) → **400**
  `gecersiz_istek`. Parola/e-posta bu ucun konusu değildir; parola hiçbir
  yolda yanıta, denetim izine ve loga yazılmaz. `rol_degisimi_onay` bir
  değişiklik alanı değildir (tek başına gönderilirse `degisiklik_yok`).
- Yönetim rolleri (`sistemYoneticisi`, `osgbMuduru`) bu uçtan **atanamaz**
  (`rol_secilemez`). Yönetim rolündeki bir satıra dokunmak `hedef_kilitli`,
  kendi kaydını değiştirmek `kendi_kayit` ile reddedilir; tek istisna
  `osgbMuduru`'nün kendi kaydında **yalnız** `isyeri_idleri` alanını
  değiştirebilmesidir.
- Meslek niteliği taşıyan (`nitelik` ≠ `null`) üyenin rolü **sessizce
  değişmez**: çağıran `rol_degisimi_onay: true` göndermek zorundadır; yoksa
  **409** `rol_degisimi_onay_gerekli` döner ve hiçbir şey yazılmaz. Onay
  verildiğinde nitelik türevi alanlar **kontrollü olarak sıfırlanır**
  (`nitelik`, `uzman_sinifi`, `belge_bitis` → `null`; auth `gorev` etiketi
  yeni role göre tazelenir; denetim izine `nitelik` etiketi düşer) — bu uç
  nitelik/belge tanımlayamaz. Uzman sınıfı yalnız `nitelik = 'isgUzmani'`
  olan üyeye yazılabilir.
- `isyeri_idleri` 1–50 benzersiz uuid olmalıdır ve **tamamı** `isg_isyeri`
  içinde `osgb_id = hedef` + `aktif = true` olmalıdır; tek bir kapsam dışı
  işyeri tüm isteği **403** `kapsam_disi` ile reddeder — **kısmi yazma yoktur**.
  Silme yalnız hedef OSGB'nin işyerlerinde yapılır; kullanıcının başka
  OSGB'deki atama satırlarına dokunulmaz.
- Gerçekten değişen alan yoksa (aynı değerler) **400** `degisiklik_yok`.
- Yazma zinciri: auth meta verisi → `isg_uyelik` → `isg_uyelik_isyeri`
  (silme/ekleme) → `isg_denetim_iz`. Herhangi bir adım düşerse yazılanlar
  **geri alınır** ve **502** `kayit_yapilamadi` döner.
- Denetim izi PII taşımaz: yalnız değişen alan etiketleri ve yeni durum
  (ör. `Ekip üyesi güncellendi: rol, isyeri · durum=aktif`). İz yazılamazsa
  işlem geri alınır (**502**, fail-closed).
- Yanıt `user_id`, e-posta veya token **dönmez**; yalnız yeni rol/sınıf/aktif
  özeti ve değişen alan etiketleri döner.
- Hata yanıtları sabit kodlu, sızıntısız Türkçe mesajlardır; sunucu hata
  gövdesi (`message`/`hint`/`details`) ve SQL ayrıntısı çağırana taşınmaz.
- CORS: joker `*` yok; yalnız `https://isgtakipmerkezi.com.tr` ve
  `http://localhost[:port]` / `http://127.0.0.1[:port]`. Yanıt
  `Cache-Control: no-store`.

