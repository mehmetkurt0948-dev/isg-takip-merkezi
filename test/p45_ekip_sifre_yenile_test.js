/* İSG Takip Merkezi — FAZ-4.5 · OSGB bazlı ekip yönetimi testi
   (`ekip-sifre-yenile` Edge Function + `#uyeSifreDiyalog` parola yenileme akışı)

   Ağsız/mocked: sahte Supabase GoTrue/PostgREST + sahte Edge Function ucu.
   Canlı ağa HİÇ istek gitmez; bütün kimlikler sentetiktir (`*.invalid`,
   `*.local`, sentetik uuid).

   Kanıtlanan davranışlar:
     S1) Saf katman (`supabase/functions/ekip-sifre-yenile/dogrulama.ts`)
         NODE'DA AYNI dosyadan çalıştırılır (tip soyma): üretim ile test TEK
         kural kaynağını paylaşır. Geçici parola kuralı (10–72, boşluk/kontrol
         yok, KIRPILMAZ), gövde beyaz listesi (bilinmeyen alan fail-closed),
         `mod` ↔ alan uyuşmazlığı, hedef koruması (`hedef_kilitli` önce,
         `kendi_kayit` sonra), hedef OSGB çözümü (`osgb_yok`, `rol_yok`),
         CORS (joker/credentials yok), PII'siz denetim özeti, meta verisi
         güncelleme (`sifre_degistir`, diğer anahtarlar korunur).
     K1) İstemci uç fonksiyonu `pilot.ekipUyeSifreYenile` + `pilotEkipSifreGovde`:
         geçersiz paket ve pilot dışı mod istek ATMAZ; gövde YALNIZ snake_case
         beyaz liste; `mod` yanıtı istenenle uyuşmazsa fail-closed; parola
         KIRPILMAZ; `sifirlama_epostasi` modunda parola gövdeye HİÇ girmez.
     K2) `#ekip` satır düğmesi `Şifre yenile`: yalnız işlenebilir rolde, kimlik
         TAŞIMAZ (`data-ekip-sira`); yönetim rolü satırında düğme yok; `user_id`
         DOM'a ve `localStorage`a yazılmaz.
     K3) Diyalog açılışı: hedef satırdan SIRAYLA çözülür, `mod` sıfırlanır,
         hedef metni yazılır, parola alanı `sifirlama_epostasi` modunda
         gizli+pasif; yönetim rolü / geçersiz sıra / kapalı kapı reddi istek
         ATMAZ ve diyaloğu AÇMAZ.
     K4) İstemci doğrulaması: boş/kısa/uzun/boşluklu parola ve geçersiz mod
         istek ATMAZ, `aria-invalid` yazılır ve `input` ile temizlenir.
     K5) Başarı: gövde YALNIZ izinli alanlar; diyalog kapanır, hedef ve parola
         bellekten/DOM'dan silinir, ekip listesi YENİDEN OKUNMAZ, sabit bildirim.
     K6) Hata yolları: 401 → tek token yenileme + tek deneme (döngü yok);
         403 → tek istek; HTTP 500 / bozuk gövde / mod uyuşmazlığı → sabit metin,
         sunucu gövdesi TAŞINMAZ, diyalog açık kalır, düğme yeniden etkinleşir.
     K7) Kapatma yolları (`[data-kapat]` + `close` olayı) hedefi ve parolayı
         temizler; yeniden açılış `mod`u sıfırlar; mod değişimi alanı gizler,
         pasifleştirir ve temizler (parola gövdeye sızmaz).
     K8) Pilot dışı modda ve güvenli geri düşüş listesinde dar kapı KAPALI:
         düğme çizilmez, istek ATILMAZ, sabit uyarı çıkar.
     K9) Kaynak taraması: istemci/sunucu sözleşmesi, CORS, `service_role`
         sınırı, `/functions/v1` tek dosya, sızıntısız `console.*`, CSP.

   Çalıştırma: node test/p45_ekip_sifre_yenile_test.js */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { JSDOM, VirtualConsole } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
function ok(kosul, ad, ek) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (ek ? ' | ' + ek : ''));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}
const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms));

/* Üretim sayfasıyla aynı sırada yüklenen betikler */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"'?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});
/* Sentetik kimlikler: gerçek proje/anahtar/kullanıcı KULLANILMAZ. */
const JWT_BASLIK = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
const ANON_JWT = JWT_BASLIK + '.eyJyb2xlIjoiYW5vbiJ9.pilot-test-imza-0123456789';
const PILOT_KIMLIK = {
  url: 'https://pilot-test.supabase.co', anahtar: ANON_JWT,
  oda: 'pilot-test-oda', sifreAktarimi: false
};
const AUTH_UID = '11111111-1111-4111-8111-111111111111';
const UYE_AKTIF = '22222222-2222-4222-8222-222222222222';
const UYE_MUDUR = '33333333-3333-4333-8333-333333333333';
const UYE_PASIF = '44444444-4444-4444-8444-444444444444';
const UYE_DUZ = '55555555-5555-4555-8555-555555555555';
const OSGB_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ISYERI_UUID = '77777777-7777-4777-8777-777777777777';
const IKINCI_ISYERI = '88888888-8888-4888-8888-888888888888';
const TOKEN = 'tok-p45-A';
const REFRESH = 'refresh-p45-A1';
/* Testte kullanılan geçici parolalar (yalnız sentetik): */
const GECICI_PAROLA = 'Gecici-Parola-2026';
const GECICI_PAROLA_B = 'Ikinci-Parola-2026';

function yanitla(govde, kod) {
  return {
    ok: (kod || 200) < 400,
    status: kod || 200,
    headers: { get: () => null },
    text: () => Promise.resolve((govde === null || govde === undefined) ? '' : JSON.stringify(govde))
  };
}
const PENCELER = [];
function hepsiniKapat() {
  PENCELER.forEach(function (dom) { try { dom.window.close(); } catch (hata) { /* yok say */ } });
  PENCELER.length = 0;
}
function uclari(gunluk, parca) { return gunluk.filter((k) => k.url.indexOf(parca) >= 0); }

function pencereKur(secenek) {
  const sec = secenek || {};
  const sanal = new VirtualConsole();
  sanal.on('jsdomError', (e) => {
    if (!/Not implemented/.test(String(e && e.message))) { console.log('JSDOMERR: ' + (e && e.message)); }
  });
  const dom = new JSDOM(indexMetni, {
    url: 'https://pilot.example/', runScripts: 'outside-only',
    pretendToBeVisual: true, virtualConsole: sanal
  });
  const pencere = dom.window;
  PENCELER.push(dom);
  pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
    matches: false, media: sorgu, onchange: null,
    addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent() { return false; }
  }));
  pencere.scrollTo = () => {};
  pencere.HTMLElement.prototype.scrollIntoView = () => {};

  const gunluk = [];
  const durum = {
    tokenGovde: {
      access_token: TOKEN, refresh_token: REFRESH, expires_in: 3600,
      user: {
        id: AUTH_UID, email: 'pilot@test.local',
        user_metadata: { ad_soyad: 'Pilot Yönetici', gorev: 'Sistem yöneticisi' }
      }
    },
    /* Çağıranın kendi üyeliği (giriş kapısı + rol çözümü). */
    uyelikSatirlari: [{
      id: 'uy-1', user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    osgbSatirlari: [{ id: OSGB_UUID, ad: 'Pilot OSGB', aktif: true }],
    isyeriSatirlari: [
      { id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri', tehlike_sinifi: 'tehlikeli', aktif: true },
      { id: IKINCI_ISYERI, osgb_id: OSGB_UUID, ad: 'İkinci İşyeri', tehlike_sinifi: 'az', aktif: true }
    ],
    /* Güvenli geri düşüş (ham tablo okuması) yanıtları: PII TAŞIMAZ. */
    ekipUyeleri: [{
      user_id: UYE_AKTIF, rol: 'osgbMuduru', nitelik: null,
      uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    ekipAtamalari: [{
      user_id: UYE_AKTIF, isyeri_id: ISYERI_UUID, erisim_izni: true,
      aktif_gorevlendirme: true, baslangic_tarihi: '2025-01-01', bitis_tarihi: '2035-12-31'
    }],
    ekipHataKodu: 0,
    /* Edge Function yanıtı (`ekip-uye-listele`). */
    listeleDurum: 200,
    listeleGovde: null,
    listeleIstekleri: [],
    /* Edge Function yanıtı (`ekip-sifre-yenile`). */
    sifreDurum: 200,
    sifreGovde: null,
    sifreIstekleri: []
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    let govde = null;
    try { govde = (istek && istek.body) ? JSON.parse(istek.body) : null; } catch (hata) { govde = null; }
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
    if (url.indexOf('/functions/v1/ekip-sifre-yenile') >= 0) {
      durum.sifreIstekleri.push({ url: url, basliklar: (istek && istek.headers) || {}, govde: govde });
      if (durum.sifreDurum >= 400) {
        return Promise.resolve(yanitla(
          { message: 'gizli sunucu mesaji', hint: 'gizli ipucu', details: 'gizli ayrinti' },
          durum.sifreDurum));
      }
      return Promise.resolve(yanitla(durum.sifreGovde, 200));
    }
    if (url.indexOf('/functions/v1/ekip-uye-listele') >= 0) {
      durum.listeleIstekleri.push({ url: url, basliklar: (istek && istek.headers) || {}, govde: govde });
      if (durum.listeleDurum >= 400) {
        return Promise.resolve(yanitla(
          { message: 'gizli sunucu mesaji', hint: 'gizli ipucu' }, durum.listeleDurum));
      }
      return Promise.resolve(yanitla(durum.listeleGovde, 200));
    }
    if (url.indexOf('/auth/v1/token?grant_type=refresh_token') >= 0) {
      return Promise.resolve(yanitla({
        access_token: TOKEN, refresh_token: REFRESH, expires_in: 3600,
        user: { id: AUTH_UID, email: 'pilot@test.local' }
      }, 200));
    }
    if (url.indexOf('/auth/v1/token?grant_type=password') >= 0) {
      return Promise.resolve(yanitla(durum.tokenGovde, 200));
    }
    if (url.indexOf('/auth/v1/logout') >= 0) { return Promise.resolve(yanitla({}, 204)); }
    if (url.indexOf('/rest/v1/isg_uyelik_isyeri') >= 0) {
      return Promise.resolve(yanitla(durum.ekipAtamalari, 200));
    }
    if (url.indexOf('/rest/v1/isg_uyelik') >= 0) {
      if (url.indexOf('osgb_id=eq.') >= 0) {
        if (durum.ekipHataKodu) {
          return Promise.resolve(yanitla(
            { message: 'gizli sunucu mesaji', hint: 'gizli ipucu' }, durum.ekipHataKodu));
        }
        return Promise.resolve(yanitla(durum.ekipUyeleri, 200));
      }
      return Promise.resolve(yanitla(durum.uyelikSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_osgb') >= 0) { return Promise.resolve(yanitla(durum.osgbSatirlari, 200)); }
    if (url.indexOf('/rest/v1/isg_isyeri') >= 0) { return Promise.resolve(yanitla(durum.isyeriSatirlari, 200)); }
    if (url.indexOf('/rest/v1/isg_denetim_iz') >= 0) { return Promise.resolve(yanitla([], 201)); }
    return Promise.resolve(yanitla({ message: 'beklenmeyen uc' }, 404));
  };
  const kimlik = sec.kimlik === undefined ? PILOT_KIMLIK : sec.kimlik;
  ISG_SCRIPTLER.forEach((yol) => {
    pencere.eval(dosyaOku(yol));
    if (/bulut-kimlik\.js$/.test(yol)) {
      pencere.eval('window.ISG_KIMLIK = ' + JSON.stringify(kimlik) + ';');
    }
  });
  if (!pencere.document.getElementById('girisEposta')) { pencere.ISG.giris.baslat(); }
  return { pencere: pencere, ISG: pencere.ISG, gunluk: gunluk, durum: durum, doc: pencere.document };
}

function formuGonder(pencere, eposta, sifre) {
  const belge = pencere.document;
  belge.getElementById('girisEposta').value = eposta;
  belge.getElementById('girisSifre').value = sifre;
  belge.getElementById('girisForm').dispatchEvent(
    new pencere.Event('submit', { bubbles: true, cancelable: true }));
  return belge.getElementById('girisForm');
}

/* Pilot giriş (sistem yöneticisi) → oturum + ilk kapsam okuması. */
async function pilotGiris(kurulum) {
  formuGonder(kurulum.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(260);
  return kurulum;
}

/* OSGB Müdürü oturumu: pilot yansıma kaydı + `girisSonrasi`. */
async function mudurOturumu(kurulum) {
  kurulum.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: AUTH_UID, eposta: 'mudur@test.local', adSoyad: 'Pilot Müdür',
    rol: 'osgbMuduru', osgbId: OSGB_UUID
  });
  const kayit = kurulum.ISG.depo.kullaniciEpostaBul('mudur@test.local');
  kurulum.ISG.yetki.oturumAc(kayit);
  kurulum.ISG.uygulama.girisSonrasi();
  await bekle(260);
  return kayit;
}

/* `#ekip` listesi: 4 üye — nitelikli uzman, yönetim rolü, pasif hekim ve
   niteliksiz düz yetkili. `user_id` YALNIZ belleğe (userId) normalize edilir. */
function zenginGovde() {
  return {
    tamam: true,
    uye_sayisi: 4,
    uyeler: [
      {
        user_id: UYE_AKTIF, ad_soyad: 'Aktif Uzman', eposta: 'aktif.uzman@ornek.invalid',
        ilk_giris: '2025-03-04T10:20:30.000Z', son_giris: '2026-12-01T08:00:00.000Z',
        rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'B', belge_bitis: null,
        aktif: true, isyeri_sayisi: 2, gorevlendirme_sayisi: 1,
        isyerleri: ['Pilot İşyeri', 'İkinci İşyeri']
      },
      {
        user_id: UYE_MUDUR, ad_soyad: 'Mudur Uye', eposta: 'mudur.uye@ornek.invalid',
        ilk_giris: '2025-01-02T00:00:00.000Z', son_giris: '2026-10-01T08:00:00.000Z',
        rol: 'osgbMuduru', nitelik: null, uzman_sinifi: null, belge_bitis: null,
        aktif: true, isyeri_sayisi: 1, gorevlendirme_sayisi: 0,
        isyerleri: ['Pilot İşyeri']
      },
      {
        user_id: UYE_PASIF, ad_soyad: 'Pasif Hekim', eposta: 'pasif.hekim@ornek.invalid',
        ilk_giris: '2025-05-06T00:00:00.000Z', son_giris: '',
        rol: 'yetkili', nitelik: 'isyeriHekimi', uzman_sinifi: null, belge_bitis: '2030-06-30',
        aktif: false, isyeri_sayisi: 1, gorevlendirme_sayisi: 0,
        isyerleri: ['Pilot İşyeri']
      },
      {
        user_id: UYE_DUZ, ad_soyad: 'Duz Yetkili', eposta: 'duz.yetkili@ornek.invalid',
        ilk_giris: '2025-06-07T00:00:00.000Z', son_giris: '2026-11-01T08:00:00.000Z',
        rol: 'yetkili', nitelik: null, uzman_sinifi: null, belge_bitis: null,
        aktif: true, isyeri_sayisi: 1, gorevlendirme_sayisi: 0,
        isyerleri: ['Pilot İşyeri']
      }
    ]
  };
}

/* `ekip-sifre-yenile` başarılı yanıtları (sızıntısız sözleşme). */
function gecerliSifreGovde(mod) {
  if (mod === 'gecici_sifre') {
    return { tamam: true, mod: 'gecici_sifre', sifre_degistir_zorunlu: true };
  }
  return { tamam: true, mod: 'sifirlama_epostasi', eposta_gonderildi: true };
}

/* =====================================================================
   S1 — SAF KATMAN (supabase/functions/ekip-sifre-yenile/dogrulama.ts)
   Üretimdeki dosya NODE'DA tip soyma ile doğrudan import edilir; kural
   ikinci kez kopyalanmaz.
   ===================================================================== */
async function s1SafKatman() {
  const modulYolu = pathToFileURL(path.join(KOK, 'supabase/functions/ekip-sifre-yenile/dogrulama.ts')).href;
  const D = await import(modulYolu);

  ok(typeof D.sifreIstegiDogrula === 'function' && typeof D.geciciSifreDogrula === 'function',
    'S1.1 doğrulama modülü Node\'da import edilebildi (tek kural kaynağı)');

  /* --- Sabitler --- */
  ok(JSON.stringify(D.IZINLI_MODLAR) === JSON.stringify(['sifirlama_epostasi', 'gecici_sifre']),
    'S1.2 mod beyaz listesi iki modla sınırlı', JSON.stringify(D.IZINLI_MODLAR));
  ok(JSON.stringify(D.BEYAZ_LISTE.slice().sort())
    === JSON.stringify(['gecici_sifre', 'hedef_user_id', 'mod', 'osgb_id']),
    'S1.3 gövde beyaz listesi tam 4 alan', JSON.stringify(D.BEYAZ_LISTE));
  ok(JSON.stringify(D.IZINLI_YONETIM_ROLLERI.slice().sort())
    === JSON.stringify(['osgbMuduru', 'sistemYoneticisi']),
    'S1.4 yönetim rolleri beyaz listesi tam 2 rol');
  ok(D.GECICI_SIFRE_MIN === 10 && D.GECICI_SIFRE_MAKS === 72,
    'S1.5 geçici parola sınırları 10–72', D.GECICI_SIFRE_MIN + '–' + D.GECICI_SIFRE_MAKS);
  ok(D.EN_FAZLA_GOVDE_BAYT === 8192, 'S1.6 gövde üst sınırı 8192 bayt');
  ok(D.SITE_ORIGIN === 'https://isgtakipmerkezi.com.tr', 'S1.7 tek üretim origin sabiti');
  ok(D.DENETIM_ISLEM === 'ekip.uye_sifre_yenile' && D.DENETIM_MODUL === 'ekip'
    && D.DENETIM_TUR === 'uye_sifre_yenile',
    'S1.8 denetim izi sabitleri');
  ok(/^[A-Za-z][A-Za-z0-9_.:/-]{0,63}$/.test(D.DENETIM_ISLEM)
    && /^[A-Za-z][A-Za-z0-9_.:/-]{0,63}$/.test(D.DENETIM_TUR)
    && /^[A-Za-z][A-Za-z0-9_.:/-]{0,63}$/.test(D.DENETIM_MODUL),
    'S1.9 denetim sabitleri 1–64 karakter, CHECK desenine uygun');

  /* --- uuidGecerliMi --- */
  ok(D.uuidGecerliMi(UYE_AKTIF) === true && D.uuidGecerliMi('  ' + UYE_AKTIF + '  ') === true,
    'S1.10 uuid doğrulayıcı kenar boşluğuna dayanıklı');
  ok(D.uuidGecerliMi(UYE_AKTIF.toUpperCase()) === true, 'S1.11 UUID büyük harfle de geçerli');
  ok(D.uuidGecerliMi('') === false && D.uuidGecerliMi(null) === false && D.uuidGecerliMi(42) === false
    && D.uuidGecerliMi('11111111-1111-4111-8111-11111111111') === false,
    'S1.12 geçersiz uuid biçimleri reddedilir');

  /* --- CORS --- */
  const siteCors = D.corsBasliklari(D.SITE_ORIGIN);
  ok(siteCors['Access-Control-Allow-Origin'] === D.SITE_ORIGIN
    && siteCors['Access-Control-Allow-Methods'] === 'POST, OPTIONS'
    && /authorization/.test(siteCors['Access-Control-Allow-Headers'])
    && siteCors['Vary'] === 'Origin',
    'S1.13 CORS yalnız izinli origin için üretilir (POST, OPTIONS)');
  ok(!('Access-Control-Allow-Credentials' in siteCors)
    && siteCors['Access-Control-Allow-Origin'] !== '*',
    'S1.14 CORS joker ve credentials TAŞIMAZ (kimlik Bearer ile)');
  ok(Object.keys(D.corsBasliklari('https://saldirgan.example')).length === 0
    && Object.keys(D.corsBasliklari('http://localhost:5173.evil.example')).length === 0
    && Object.keys(D.corsBasliklari('')).length === 0,
    'S1.15 yabancı origin başlık ALMAZ');
  ok(D.corsOriginIzinli('http://localhost:5173') === true
    && D.corsOriginIzinli('http://127.0.0.1:8080') === true
    && D.corsOriginIzinli('https://localhost:5173') === false,
    'S1.16 yerel geliştirme origin\'i yalnız http ile sınırlı');

  /* --- geciciSifreDogrula --- */
  const sifreKural = [
    [null, true, null, 'verilmemiş'],
    [undefined, true, null, 'undefined'],
    ['', true, null, 'boş dize'],
    ['   ', true, null, 'yalnız boşluk'],
    [GECICI_PAROLA, true, GECICI_PAROLA, 'geçerli parola'],
    ['Parola-12', false, null, '10 karakterden kısa'],
    ['a'.repeat(72), true, 'a'.repeat(72), 'tam 72 karakter'],
    ['a'.repeat(73), false, null, '72 karakterden uzun'],
    ['Gecici Parola 2026', false, null, 'içinde boşluk'],
    ['Gecici\tParola-2026', false, null, 'içinde sekme'],
    ['Gecici\nParola-2026', false, null, 'içinde satır sonu'],
    ['Gecici\u0000Parola', false, null, 'kontrol karakteri (NUL)'],
    ['Gecici\u007fParola', false, null, 'kontrol karakteri (DEL)'],
    [12345678901, false, null, 'dize değil (sayı)'],
    [{}, false, null, 'dize değil (nesne)'],
    ['  ' + GECICI_PAROLA, false, null, 'baş boşluk kırpılmaz, reddedilir']
  ];
  let sifreHepsiTamam = true;
  sifreKural.forEach(function (satir) {
    const sonuc = D.geciciSifreDogrula(satir[0]);
    if (sonuc.gecerli !== satir[1] || sonuc.sifre !== satir[2]) {
      sifreHepsiTamam = false;
      console.log('  · geciciSifreDogrula sapması: ' + satir[3] + ' → ' + JSON.stringify(sonuc));
    }
  });
  ok(sifreHepsiTamam, 'S1.17 geciciSifreDogrula matrisi (' + sifreKural.length + ' durum)');
  /* --- sifreIstegiDogrula --- */
  const gecerliGovde = {
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID,
    mod: 'gecici_sifre', gecici_sifre: GECICI_PAROLA
  };
  const tamam = D.sifreIstegiDogrula(gecerliGovde);
  ok(tamam.gecerli === true && tamam.kod === '' && tamam.hataAlani === ''
    && tamam.istek && tamam.istek.hedefUserId === UYE_AKTIF && tamam.istek.mod === 'gecici_sifre',
    'S1.18 geçerli gövde kabul edilir, camelCase sözleşme döner');
  ok(tamam.geciciSifre === GECICI_PAROLA
    && JSON.stringify(Object.keys(tamam.istek).sort()) === JSON.stringify(['hedefUserId', 'mod'])
    && JSON.stringify(tamam.istek).indexOf(GECICI_PAROLA) < 0,
    'S1.19 parola `istek` nesnesine KONULMAZ, ayrı `geciciSifre` alanında taşınır');

  const epostaGovde = { hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'sifirlama_epostasi' };
  const epostaSonuc = D.sifreIstegiDogrula(epostaGovde);
  ok(epostaSonuc.gecerli === true && epostaSonuc.geciciSifre === null,
    'S1.20 sıfırlama e-postası modu parolasız geçerli, geciciSifre null');

  const buyukUuid = D.sifreIstegiDogrula({
    hedef_user_id: '  ' + UYE_AKTIF.toUpperCase() + '  ', osgb_id: OSGB_UUID,
    mod: 'sifirlama_epostasi'
  });
  ok(buyukUuid.gecerli === true && buyukUuid.istek.hedefUserId === UYE_AKTIF,
    'S1.21 hedef uuid küçük harfe normalize edilir (kenar boşluğu kırpılır)');

  const bilinmeyen = D.sifreIstegiDogrula(Object.assign({}, epostaGovde, { eposta: 'x@ornek.invalid' }));
  ok(bilinmeyen.gecerli === false && bilinmeyen.kod === 'gecersiz_istek'
    && bilinmeyen.hataAlani === 'eposta',
    'S1.22 bilinmeyen anahtar fail-closed: kod + hata alanı anahtarın kendisi');
  const yasakAlanlar = ['rol', 'nitelik', 'token', 'user_id', 'hedefUserId', 'geciciSifre', 'osgbId'];
  ok(yasakAlanlar.every(function (alan) {
    const g = Object.assign({}, epostaGovde);
    g[alan] = 'x';
    const s = D.sifreIstegiDogrula(g);
    return s.gecerli === false && s.kod === 'gecersiz_istek' && s.hataAlani === alan;
  }), 'S1.23 camelCase/yetki alanları gövdede yasak (beyaz liste dışı)', yasakAlanlar.join(', '));

  ok(D.sifreIstegiDogrula([]).kod === 'gecersiz_istek'
    && D.sifreIstegiDogrula('metin').kod === 'gecersiz_istek'
    && D.sifreIstegiDogrula(null).kod === 'gecersiz_istek',
    'S1.24 dizi/metin/null gövde reddedilir');

  const hedefYok = D.sifreIstegiDogrula({ osgb_id: OSGB_UUID, mod: 'sifirlama_epostasi' });
  ok(hedefYok.gecerli === false && hedefYok.kod === 'gecersiz_hedef'
    && hedefYok.hataAlani === 'hedef_user_id',
    'S1.25 hedef_user_id yoksa gecersiz_hedef (hata alanı hedef_user_id)');
  const hedefBozuk = D.sifreIstegiDogrula({
    hedef_user_id: '1234', osgb_id: OSGB_UUID, mod: 'sifirlama_epostasi'
  });
  ok(hedefBozuk.gecerli === false && hedefBozuk.kod === 'gecersiz_hedef',
    'S1.26 uuid olmayan hedef reddedilir');

  const modYok = D.sifreIstegiDogrula({ hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID });
  ok(modYok.gecerli === false && modYok.kod === 'gecersiz_mod' && modYok.hataAlani === 'mod',
    'S1.27 mod zorunlu');
  const modYabanci = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'parola_sil'
  });
  ok(modYabanci.gecerli === false && modYabanci.kod === 'gecersiz_mod' && modYabanci.hataAlani === 'mod',
    'S1.28 beyaz liste dışı mod reddedilir');

  const geciciBos = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'gecici_sifre'
  });
  ok(geciciBos.gecerli === false && geciciBos.kod === 'gecersiz_sifre'
    && geciciBos.hataAlani === 'gecici_sifre',
    'S1.29 geçici_sifre modunda parola zorunlu');
  const geciciKisa = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'gecici_sifre', gecici_sifre: 'kisa'
  });
  ok(geciciKisa.gecerli === false && geciciKisa.kod === 'gecersiz_sifre',
    'S1.30 kısa parola reddedilir');
  const geciciBosluk = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'gecici_sifre',
    gecici_sifre: 'Gecici Parola 2026'
  });
  ok(geciciBosluk.gecerli === false && geciciBosluk.kod === 'gecersiz_sifre',
    'S1.31 boşluklu parola reddedilir');
  const geciciSayi = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'gecici_sifre', gecici_sifre: 1234567890
  });
  ok(geciciSayi.gecerli === false && geciciSayi.kod === 'gecersiz_sifre',
    'S1.32 sayısal parola reddedilir');
  const geciciKirpma = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'gecici_sifre',
    gecici_sifre: ' ' + GECICI_PAROLA
  });
  ok(geciciKirpma.gecerli === false, 'S1.33 parola kırpılmaz: baş boşluklu parola reddedilir');

  const epostaFazla = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'sifirlama_epostasi',
    gecici_sifre: GECICI_PAROLA
  });
  ok(epostaFazla.gecerli === false && epostaFazla.kod === 'gecersiz_istek'
    && epostaFazla.hataAlani === 'gecici_sifre',
    'S1.34 sıfırlama_epostasi modunda parola gönderilirse reddedilir (mod ↔ alan uyumu)');
  const epostaBosParola = D.sifreIstegiDogrula({
    hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID, mod: 'sifirlama_epostasi', gecici_sifre: '   '
  });
  ok(epostaBosParola.gecerli === true && epostaBosParola.geciciSifre === null,
    'S1.35 yalnız boşluk parola "verilmemiş" sayılır');
  ok(JSON.stringify(tamam).indexOf('hedef_user_id') < 0
    && JSON.stringify(tamam).indexOf('"gecici_sifre"') < 0,
    'S1.36 doğrulama sonucu snake_case alan adlarını taşımaz');
  /* --- cagiranKapisi --- */
  const aktifMudur = { user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true };
  const sistemSatiri = {
    user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi', aktif: true
  };
  const sistem = D.cagiranKapisi([aktifMudur, sistemSatiri], AUTH_UID);
  ok(sistem.izinli === true && sistem.rol === 'sistemYoneticisi' && sistem.osgbId === OSGB_UUID
    && sistem.kod === '',
    'S1.37 sistem yöneticisi satırı OSGB müdürü satırına üstün gelir');
  const mudur = D.cagiranKapisi([aktifMudur], AUTH_UID);
  ok(mudur.izinli === true && mudur.rol === 'osgbMuduru' && mudur.osgbId === OSGB_UUID && mudur.kod === '',
    'S1.38 aktif OSGB müdürü kapıdan geçer');
  const pasifMudur = D.cagiranKapisi([Object.assign({}, aktifMudur, { aktif: false })], AUTH_UID);
  ok(pasifMudur.izinli === false && pasifMudur.kod === 'rol_yok',
    'S1.39 pasif üyelik satırı kapıyı kapatır');
  const baskaKullanici = D.cagiranKapisi([aktifMudur], UYE_AKTIF);
  ok(baskaKullanici.izinli === false && baskaKullanici.kod === 'rol_yok',
    'S1.40 başka kullanıcının yönetim satırı hak VERMEZ');
  const uzmanKapisi = D.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'yetkili', aktif: true }], AUTH_UID);
  ok(uzmanKapisi.izinli === false && uzmanKapisi.kod === 'rol_yok',
    'S1.41 yetkili rolü kapıdan geçemez');
  const osgbsizMudur = D.cagiranKapisi([Object.assign({}, aktifMudur, { osgb_id: '' })], AUTH_UID);
  ok(osgbsizMudur.izinli === false && osgbsizMudur.kod === 'osgb_yok',
    'S1.42 OSGB müdürünün osgb_id\'si geçersizse fail-closed');
  const sistemOsgbsiz = D.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: '', rol: 'sistemYoneticisi', aktif: true }], AUTH_UID);
  ok(sistemOsgbsiz.izinli === true && sistemOsgbsiz.osgbId === '',
    'S1.43 sistem yöneticisi osgb_id olmadan da izinlidir (hedef OSGB gövdeden gelir)');
  ok(D.cagiranKapisi([aktifMudur], '').kod === 'yetki_yok',
    'S1.44 kullanıcı kimliği yoksa yetki_yok');
  ok(D.cagiranKapisi(null, AUTH_UID).kod === 'rol_yok'
    && D.cagiranKapisi(undefined, AUTH_UID).izinli === false,
    'S1.45 üyelik okunamazsa fail-closed');
  const cokOsgbli = D.cagiranKapisi([
    Object.assign({}, aktifMudur, { osgb_id: '' }),
    Object.assign({}, aktifMudur, { osgb_id: ISYERI_UUID })
  ], AUTH_UID);
  ok(cokOsgbli.izinli === true && cokOsgbli.osgbId === ISYERI_UUID,
    'S1.46 geçerli osgb_id taşıyan müdür satırı seçilir');

  /* --- hedefOsgbBelirle --- */
  const mudurHedef = D.hedefOsgbBelirle('osgbMuduru', OSGB_UUID, IKINCI_ISYERI);
  ok(mudurHedef.osgbId === OSGB_UUID && mudurHedef.kod === '',
    'S1.47 OSGB müdürü için gövdedeki osgb_id YOK SAYILIR (kendi OSGB\'si)');
  const mudurHedefBos = D.hedefOsgbBelirle('osgbMuduru', '', OSGB_UUID);
  ok(mudurHedefBos.osgbId === '' && mudurHedefBos.kod === 'osgb_yok',
    'S1.48 OSGB müdürünün kendi OSGB\'si yoksa osgb_yok (gövdeye düşülmez)');
  const sistemHedef = D.hedefOsgbBelirle('sistemYoneticisi', '', '  ' + IKINCI_ISYERI + ' ');
  ok(sistemHedef.osgbId === IKINCI_ISYERI && sistemHedef.kod === '',
    'S1.49 sistem yöneticisi için hedef OSGB gövdeden gelir (kırpılır)');
  const sistemHedefYok = D.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, null);
  ok(sistemHedefYok.osgbId === '' && sistemHedefYok.kod === 'osgb_yok',
    'S1.50 sistem yöneticisi gövdede geçerli uuid vermezse osgb_yok');
  const yabanciRol = D.hedefOsgbBelirle('yetkili', OSGB_UUID, OSGB_UUID);
  ok(yabanciRol.osgbId === '' && yabanciRol.kod === 'rol_yok',
    'S1.51 beyaz liste dışı rol rol_yok alır');
  /* --- hedefKorumasi --- */
  ok(D.hedefKorumasi(AUTH_UID, null) === 'uye_yok'
    && D.hedefKorumasi(AUTH_UID, undefined) === 'uye_yok',
    'S1.52 hedef satırı yoksa uye_yok');
  ok(D.hedefKorumasi(AUTH_UID, { user_id: UYE_MUDUR, rol: 'osgbMuduru' }) === 'hedef_kilitli',
    'S1.53 yönetim rolündeki hedef hedef_kilitli ile kapanır');
  ok(D.hedefKorumasi(UYE_AKTIF, { user_id: UYE_AKTIF, rol: 'sistemYoneticisi' }) === 'hedef_kilitli',
    'S1.54 öncelik: hedef_kilitli, kendi_kayit\'tan ÖNCE gelir');
  ok(D.hedefKorumasi(AUTH_UID, { user_id: AUTH_UID.toUpperCase(), rol: 'yetkili' }) === 'kendi_kayit',
    'S1.55 çağıranın kendi kaydı kendi_kayit ile kapanır (harf duyarsız)');
  ok(D.hedefKorumasi(AUTH_UID, { user_id: UYE_AKTIF, rol: 'yetkili' }) === ''
    && D.hedefKorumasi(AUTH_UID, { user_id: UYE_PASIF, rol: 'yetkili' }) === ''
    && D.hedefKorumasi(AUTH_UID, { user_id: UYE_DUZ, rol: '' }) === '',
    'S1.56 yetkili rolündeki başka üye izinlidir (rol boş olsa da)');

  /* --- denetimKaydi --- */
  const denetim = D.denetimKaydi(AUTH_UID, 'gecici_sifre');
  ok(denetim.kullanici_id === AUTH_UID && denetim.islem === D.DENETIM_ISLEM
    && denetim.modul === D.DENETIM_MODUL && denetim.tur === D.DENETIM_TUR
    && denetim.isyeri_id === null,
    'S1.57 denetim kaydı iki argümanla üretilir, işyeri_id null');
  ok(/mod=geçici şifre/.test(String(denetim.ozet)),
    'S1.58 denetim özeti mod etiketini taşır', String(denetim.ozet));
  const denetimEposta = D.denetimKaydi(AUTH_UID, 'sifirlama_epostasi');
  ok(/mod=sıfırlama e-postası/.test(String(denetimEposta.ozet)),
    'S1.59 ikinci mod etiketi sıfırlama e-postası');
  const denetimMetni = JSON.stringify(denetim) + JSON.stringify(denetimEposta);
  ok(denetimMetni.indexOf('Aktif Uzman') < 0 && denetimMetni.indexOf('@') < 0
    && denetimMetni.indexOf(UYE_AKTIF) < 0 && denetimMetni.indexOf(GECICI_PAROLA) < 0
    && denetimMetni.indexOf('ad_soyad') < 0 && denetimMetni.indexOf('eposta') < 0,
    'S1.60 denetim kaydı ham PII (ad, e-posta, uuid, parola) TAŞIMAZ');
  ok(String(denetim.ozet).length <= 500 && Object.keys(denetim).length === 6,
    'S1.61 denetim özeti 500 karakterle sınırlı, alan sayısı sabit');
  const denetimYabanci = D.denetimKaydi(AUTH_UID, 'bilinmeyen_mod');
  ok(denetimYabanci.ozet === 'Ekip üyesi parolası yenilendi: mod=sıfırlama e-postası'
    && denetimYabanci.ozet.indexOf('bilinmeyen_mod') < 0,
    'S1.62 bilinmeyen mod etiketi denetim özetine YAZILMAZ (sabit etikete düşer)');

  /* --- metaVerisiGuncelle --- */
  const meta = D.metaVerisiGuncelle({
    ad_soyad: 'Aktif Uzman', gorev: 'İSG Uzmanı', sifre_degistir: false
  });
  ok(meta.sifre_degistir === true && meta.ad_soyad === 'Aktif Uzman' && meta.gorev === 'İSG Uzmanı',
    'S1.63 meta verisi: sifre_degistir=true, mevcut anahtarlar korunur');
  ok(Object.keys(meta).length === 3 && JSON.stringify(meta).indexOf(GECICI_PAROLA) < 0,
    'S1.64 meta verisine parola/oturum alanı EKLENMEZ');
  ok(JSON.stringify(D.metaVerisiGuncelle(null)) === JSON.stringify({ sifre_degistir: true }),
    'S1.65 meta verisi yoksa yalnız işaret yazılır');
  ok(JSON.stringify(D.metaVerisiGuncelle(['x'])) === JSON.stringify({ sifre_degistir: true }),
    'S1.66 dizi meta verisi nesne sayılmaz (fail-closed)');
  const kaynakMeta = { ad_soyad: 'Aktif Uzman' };
  const yeniMeta = D.metaVerisiGuncelle(kaynakMeta);
  ok(kaynakMeta.sifre_degistir === undefined && yeniMeta !== kaynakMeta,
    'S1.67 girdi nesnesi MUTASYONA uğratılmaz (yeni nesne döner)');
}
