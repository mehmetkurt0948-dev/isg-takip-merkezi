# Bulut Eşitleme Kurulumu (Supabase) — İSG Takip Merkezi

Bu rehber, İSG Takip Merkezi sitesine **cihazlar arası otomatik eşitleme** kurmak
için tek seferlik yapılacak adımları anlatır. Kurulum bittiğinde:

- Siteyi açan **her cihaz** hiçbir ayar girmeden otomatik bulutla eşitlenir.
- İnternet kesilse bile her cihaz yerel olarak çalışmaya devam eder; bağlantı
  gelince kayıtlar kayıp olmadan birleşir.
- Kayıt bazlı birleştirme sayesinde iki cihazda aynı anda yapılan değişiklikler
  birbirini silmez (aynı kayıtta son kaydeden kazanır).

Toplam süre: yaklaşık 5 dakika.

> ✅ **Kurulum tamamlandı (31.10.2026):** `isg-takip` projesi ayakta, tablo
> `public.isg_veri` + RLS politikası çalışıyor ve kimlik
> `assets/js/bulut-kimlik.js` dosyasına gömüldü. Aşağıdaki adımlar yalnızca
> **yeni bir site/oda** kurulacağı zaman yeniden gerekir; günlük kullanımda
> hiçbir şey yapmanıza gerek yoktur.

---

## 1) Supabase projesi oluşturma (yaklaşık 2 dk)

1. Tarayıcıda **supabase.com** adresini açın.
2. **Start your project** → **Continue with Google** ile giriş yapın
   (mehmetkurt0948@gmail.com).
3. **New project** düğmesine basın:
   - **Name:** `isg-takip`
   - **Database Password:** boş bırakabilirsiniz (ücretsiz katmanda bu şifre
     siteye gömülmez, hiç kullanılmayacak).
   - **Region:** Türkiye'ye yakın bir bölge — `Central EU (Frankfurt)` veya
     `Nord Europe (Stockholm)`. (Bizim kurulumda `eu-north-1` / Stockholm seçildi.)
   - **Create new project** ile onaylayın; proje 1–2 dakikada hazır olur.

## 2) Tabloyu oluşturma (yaklaşık 1 dk)

> ⚠️ **2.29.0 (B3) uyarısı.** Eski sürümler burada, tabloyu `anon` rolüne tam
> okuma/yazma açan bir politika betiği gösteriyordu
> (`for all to anon using (true) with check (true)`). Bu politika paylaşılan
> kaydı **herkese açık yazılabilir** yapar: anahtarı bilen herkes bütün veriyi
> okuyup değiştirebilir. Sitedeki Bulut paneli artık **SQL üretmez**; politika
> oluşturma istemciye bırakılmaz.
>
> Güvenli kurulum için **Supabase Auth (R4)** geçişi gerekir. Hazırlanan (ancak
> **uygulanmamış**) plan: `supabase/migrations/20261110_b3_anon_kapatma.sql`.
> Bu dosya canlı veritabanına uygulanmadan anon erişimi kapanmış sayılmaz.

1. Sol menüde **SQL Editor**'ü açın (**New query**).
2. Tabloyu oluşturun (yalnızca tablo; politika aşağıdaki uyarıya göre ayrıca ele alınır):

```sql
create table if not exists public.isg_veri (
  oda text primary key,
  veri jsonb not null,
  guncelleme timestamptz not null default now()
);

alter table public.isg_veri enable row level security;
```

> RLS açıktır ama **politika yoktur**: bu durumda tabloya anon erişimi kapalıdır
> ve uygulama eşitleme yapamaz. Politika, R4 Auth geçişiyle birlikte
> `authenticated` rolüne ve satır sahipliğine göre yazılmalıdır. Geçiş
> tamamlanana kadar bilinçli bir geçici çözüm uygulanacaksa, bunun tüm veriyi
> herkese açık yazılabilir yaptığı açıkça kabul edilmelidir.

Başarılıysa `Success. No rows returned` yazar.

## 3) Anahtarları kopyalama (yaklaşık 1 dk)

1. Sol menüde **Project Settings** (dişli) → **API** sayfasını açın.
2. Şu iki değeri kopyalayın:
   - **Project URL** — `https://xxxxx.supabase.co` biçiminde
   - **Project API keys** altındaki **anon public** anahtarı (uzun bir metin)

> ⚠️ Yalnızca **anon public** anahtarı kullanılır; bu anahtar Supabase tasarımı
> gereği siteye gömülebilir (veri erişimi RLS ile sınırlıdır).
> **service_role** anahtarını ASLA yazmayın — o gizli yönetim anahtarıdır.

## 4) Kimliği siteye gömme (bizim yapacağımız adım)

`assets/js/bulut-kimlik.js` dosyasındaki üç alanı doldurmak yeterli:

```js
global.ISG_KIMLIK = {
  url: 'https://xxxxx.supabase.co',   // Project URL
  anahtar: 'eyJhbGciOi...',           // anon public anahtarı
  oda: 'BURAYA-KENDI-ODA-KODUNUZ',    // kendi belirlediğiniz oda kodu
  otomatik: true,
  aralik: 20
};
```

**Oda kodu** ortak sırdır: aynı kodu kullanan tüm cihazlar aynı kayıtları
görür. Tahmin edilemeyecek bir kod seçin (örneğin 3–4 rastgele kelime).
Bunu yazılım tarafı doldurup yayınlayacaktır; el ile düzenlemeniz gerekmez.

## 5) Yayınlama ve doğrulama

1. `npm run surum` (varlık damgalarını yeniler) → `git commit` (kancalar
   otomatik testleri çalıştırır ve yayınlar).
2. **Birinci cihazda** siteyi açın: Bulut panelinde
   *"Bu site hazır yapılandırılmıştır"* notu ve
   *"Bulut kayıt açık · Oda: … · site varsayılanı"* durumu görünmeli.
3. **İkinci cihazda** (örn. telefon) siteyi açın ve bir kayıt ekleyin;
   birinci cihazda 20 saniye içinde görünmesi yeterli (elle hemen kontrol için
   Bulut panelindeki **Şimdi eşitle** düğmesi kullanılabilir).

## Sık karşılaşılan durumlar

| Belirti | Neden / Çözüm |
| --- | --- |
| "Bulut bağlantısı yok" | Anahtar/URL yanlış ya da internet yok; Project URL'nin `/rest/v1/...` ile biten adresle eşleştiğini kontrol edin. |
| Diğer cihazda kayıtlar görünmüyor | Oda kodu farklıdır; her cihaz Bulut panelinde aynı odayı göstermeli (site kimliğinde otomatik). |
| "relation does not exist" | 2. adımdaki SQL betiği çalıştırılmamıştır. |
| Cihazda bulutu kapatmak istiyorum | Bulut panelinde **Bağlantıyı kes** — o cihaz açılışta otomatik bağlanmayı bırakır; diğer cihazlar etkilenmez. Yeniden bağlanmak için panele aynı bilgileri girin. |
| Diğer cihazda "Bu e-posta ile kayıtlı kullanıcı bulunamadı" | Hesap o cihazda hiç açılmamış olabilir. Yeni hesap, hesap değişikliği ve şifre yenileme ortak kayda **anında** yazılır; öbür cihazda birkaç saniye içinde geçerli olur. Yine de bulunamazsa o cihazda Bulut panelindeki **Şimdi eşitle** seçin ya da **Şifremi unuttum**'da e-postayı yazın — hesap ortak kayıttan çekilir. Uyarıda "ortak kayda ulaşılamadı" yazıyorsa o cihazın internet bağlantısı yoktur; "ortak kayıt hâlâ eşitleniyor" yazıyorsa birkaç saniye sonra yeniden deneyin. |

## Güvenlik notu

- Kimlik dosyasına yalnızca **anon public** anahtar gömülür; `service_role` asla gömülmez.
- **2.29.0 (B3) düzeltmesi:** Oda kodu bir güvenlik sınırı **değildir**; eski
  belgelerdeki "oda kodu bilinmeden kayıtlara erişilemez" ifadesi yanlıştı.
  Anon anahtarı istemci paketinde olduğu için tablo satırları filtresiz de
  listelenebilir. Bu nedenle:
  - Kullanıcı parolaları artık paylaşılan gövdeye **yazılmaz** (varsayılan);
    ortak kayıttan gelen parola da **yok sayılır** (`bulut-kimlik.js` →
    `sifreAktarimi`, varsayılan `false`).
  - Parola yalnızca tanımlandığı cihazda geçerlidir; çok cihazlı giriş için
    Supabase Auth (R4) gerekir. Geçici olarak eski davranış isteniyorsa
    `sifreAktarimi: true` yazılabilir — bu, düz metin parolayı paylaşılan kayda
    geri koyar ve **açık risk** kabul etmek demektir.
- Yerel kayıt her zaman önceliklidir: bulut yalnızca kayıt bazlı birleştirme
  yapar, elle silinen kayıtlar "mezar taşı" mekanizmasıyla geri gelmez.
- Sağlık verisi paylaşılan gövdeye hiçbir koşulda gönderilmez (ayrı kasa).
