/* İSG Takip Merkezi — İZOLE CLOUDFLARE PİLOT ÇIKTISI için bulut kimliği ŞABLONU
   (P0-B.6 · TASLAK · YAYINLANMADI)

   Bu dosya kaynak depoda DEĞİL, yalnız `tools/cf-sablon/` altında durur ve
   `node tools/yayin-hazirla.js --hedef <klasör> --profil cloudflare`
   çıktısında `assets/js/bulut-kimlik.js` yoluna ŞABLON olarak kopyalanır.
   Kaynak depodaki `assets/js/bulut-kimlik.js` (GitHub Pages, dondurulmuş)
   DEĞİŞMEZ; eski Supabase projesinin kimliği bu şablonda YOKTUR.

   YENİ ve BOŞ pilot Supabase projesi açıldığında:
     1. Project URL, publishable (anon) anahtar ve oda kodu aşağıdaki üç
        sabite elle yazılır.
     2. `supabase/pilot/` altındaki TASLAK SQL dosyaları gözden geçirilip
        ayrı onayla uygulanır (bkz. supabase/pilot/00_README_TASLAK.md).
     3. Cloudflare Access kuralları yalnız pilot ekibe açılacak şekilde
        tanımlanır; pilot domain `X-Robots-Tag: noindex` ile kapalı kalır.
   `service_role` anahtarı buraya ASLA yazılmaz: bu dosya tarayıcıya gider. */
(function (global) {
  'use strict';

  /* Pilot Supabase projesi (ihvlgjdibgurtfmcxhbu) için yapılandırıldı. */
  var PILOT_URL = 'https://ihvlgjdibgurtfmcxhbu.supabase.co';
  var PILOT_ANAHTAR = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlodmxnamRpYmd1cnRmbWN4aGJ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQyNzI0OTUsImV4cCI6MjEwOTg0ODQ5NX0.8YCQmM5A8NIbmEQCp64BQiDseQg03DbWgMFCF2LZt7g';
  var PILOT_ODA = 'pilot-isg-2026-takip-merkezi';

  /* FAIL-CLOSED GUARD: placeholder değerler olduğu gibi kaldığı sürece bulut
     kimliği TANIMLANMAZ (`ISG_KIMLIK = null`). `bulut.js` içindeki
     `kimlikOku()` null görünce uygulamayı yerel-only (çevrimdışı) çalıştırır:
     yanlışlıkla placeholder adrese bağlantı denenmez, veri tek cihazda kalır.
     Gerçek URL + anahtar + oda yazıldığında kimlik kendiliğinden devreye girer.

     O-1 (FAZ-1b): anahtar ayrıca YETKİ DENETİMİNDEN geçer. Bu dosya tarayıcıya
     gider; buraya yanlışlıkla `service_role` (RLS'i atlayan) anahtarı yazılırsa
     uygulama o anahtarla çalışmaz, `ISG_KIMLIK` null kalır ve yerel-only moda
     düşer. Kabul edilen iki biçim: legacy JWT anahtarında gövdedeki `role`
     alanı TAM OLARAK 'anon' olmalı; ya da anahtar `sb_publishable_` önekli
     olmalı. `sb_secret_` önekli anahtar, placeholder metinler, çözülemeyen JWT
     ve 'anon' dışındaki her rol REDDEDİLİR. */
  var ANAHTAR_YER_TUTUCU = /BURAYA|PLACEHOLDER|YENI-PILOT/i;

  function anahtarRolu(anahtar) {
    var parcalar = String(anahtar || '').split('.');
    if (parcalar.length !== 3) { return null; }
    if (typeof global.atob !== 'function') { return null; }
    var govde = parcalar[1].replace(/-/g, '+').replace(/_/g, '/');
    while (govde.length % 4 !== 0) { govde += '='; }
    try {
      var veri = JSON.parse(global.atob(govde));
      if (!veri || typeof veri !== 'object') { return null; }
      return typeof veri.role === 'string' ? veri.role : null;
    } catch (hata) {
      return null;
    }
  }

  function anahtarGecerliMi(anahtar) {
    if (typeof anahtar !== 'string' || anahtar.length < 20) { return false; }
    if (ANAHTAR_YER_TUTUCU.test(anahtar)) { return false; }
    if (/^sb_secret_/i.test(anahtar)) { return false; }
    if (anahtar.indexOf('sb_publishable_') === 0) { return true; }
    return anahtarRolu(anahtar) === 'anon';
  }

  function yapilandirilmisMi() {
    if (typeof PILOT_URL !== 'string' || PILOT_URL.indexOf('YENI-PILOT-PROJE') !== -1) { return false; }
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(PILOT_URL)) { return false; }
    if (!anahtarGecerliMi(PILOT_ANAHTAR)) { return false; }
    if (typeof PILOT_ODA !== 'string' || PILOT_ODA.indexOf('BURAYA') !== -1) { return false; }
    return true;
  }

  global.ISG_KIMLIK = yapilandirilmisMi() ? {
    url: PILOT_URL,
    anahtar: PILOT_ANAHTAR,
    oda: PILOT_ODA,
    otomatik: true,
    aralik: 20,
    /* Düz metin parola paylaşılan gövdeye yazılmaz (B3 / 2.29.0 kuralı). */
    sifreAktarimi: false
  } : null;
})(window);