/* İSG Takip Merkezi — FAZ-4.4 · OSGB bazlı ekip yönetimi testi
   (`ekip-uye-guncelle` Edge Function + `#ekip` üye düzenleme / durum akışı)

   Ağsız/mocked: sahte Supabase GoTrue/PostgREST + sahte Edge Function ucu.
   Canlı ağa HİÇ istek gitmez; bütün kimlikler sentetiktir (`*.invalid`,
   `*.local`, sentetik uuid).

   Kanıtlanan davranışlar:
     S1) Saf katman (`supabase/functions/ekip-uye-guncelle/dogrulama.ts`)
         NODE'DA AYNI dosyadan çalıştırılır (tip soyma): gövde beyaz listesi
         (parola/e-posta/nitelik/belge alanları `gecersiz_istek`), alan
         kuralları, `degisiklik_yok`, hedef koruması (`hedef_kilitli`,
         `kendi_kayit`, `gecersiz_sinif`) ve B3/A-03 onay akışı: nitelikli
         üyenin rolü onaysız `rol_degisimi_onay_gerekli`, onayla
         `rolDegisimiSifirlamasi` (nitelik/uzman_sınıfı/belge bitişi sıfırlanır),
         işyeri kapsamı (`kapsam_disi`), atama farkı, PII'siz denetim izi,
         CORS (joker yok).
     K1) İstemci uç fonksiyonu `pilot.ekipUyeGuncelle`: geçersiz paket ve
         pilot dışı mod istek ATMAZ; gövde/yanıt beyaz listesi; bozuk gövde
         fail-closed; 401/403 için AYRI sabit metinler.
     K2) `#ekip` satır düğmeleri: yalnız işlenebilir rolde, kimlik TAŞIMAZ
         (`data-ekip-sira`); yönetim rolü satırında düğme yok; `user_id`
         DOM'a ve `localStorage`a yazılmaz.
     K3) Düzenleme diyaloğu: doğrulama istemcide (istek yok, `aria-invalid`
         `input` ile temizlenir), değişiklik yoksa istek yok.
     K4) Kaydetme: YALNIZ değişen alanlar gider; başarıda diyalog kapanır,
         hedef bellekten silinir, bildirim çıkar ve liste tazelenir.
     K5) Hata yolları: bozuk yanıt sabit metin; 403 → tek istek; 401 → tek
         token yenileme + tek deneme (döngü yok); sunucu gövdesi taşınmaz.
     K6) `[data-kapat]` hedefi temizler; yönetim rolü / geçersiz sıra kapısı.
     K7) Durum düğmesi: onay diyaloğu + YALNIZ `aktif` alanı; hata sabit metin.
     K8) Pilot dışı modda dar kapı kapalı: istek ATILMAZ.
     K9) Kaynak taraması: istemci/sunucu sözleşmesi ve sızıntı sınırları.

   Çalıştırma: node test/p43_ekip_uye_guncelle_test.js */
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
const YABANCI_UYE = '66666666-6666-4666-8666-666666666666';
const OSGB_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BASKA_OSGB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ISYERI_UUID = '77777777-7777-4777-8777-777777777777';
const IKINCI_ISYERI = '88888888-8888-4888-8888-888888888888';
const YABANCI_ISYERI = '99999999-9999-4999-8999-999999999999';
const TOKEN = 'tok-p43-A';
const REFRESH = 'refresh-p43-A1';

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
    /* Edge Function yanıtı (`ekip-uye-guncelle`). */
    guncelleDurum: 200,
    guncelleGovde: null,
    guncelleIstekleri: []
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    let govde = null;
    try { govde = (istek && istek.body) ? JSON.parse(istek.body) : null; } catch (hata) { govde = null; }
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
    if (url.indexOf('/functions/v1/ekip-uye-guncelle') >= 0) {
      durum.guncelleIstekleri.push({ url: url, basliklar: (istek && istek.headers) || {}, govde: govde });
      if (durum.guncelleDurum >= 400) {
        return Promise.resolve(yanitla(
          { message: 'gizli sunucu mesaji', hint: 'gizli ipucu' }, durum.guncelleDurum));
      }
      return Promise.resolve(yanitla(durum.guncelleGovde, 200));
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

/* `ekip-uye-guncelle` başarılı yanıtı (sızıntısız sözleşme). */
function gecerliGuncelleGovde() {
  return {
    tamam: true,
    uye: { rol: 'yetkili', uzman_sinifi: 'A', aktif: true, isyeri_sayisi: 2 },
    degisen: ['ad_soyad', 'uzman_sinifi']
  };
}

(async function main() {
  /* ================= S1: Edge Function saf katmanı ======================== */
  const dogrulama = await import(pathToFileURL(
    path.join(KOK, 'supabase/functions/ekip-uye-guncelle/dogrulama.ts')).href);
  ok(typeof dogrulama.cagiranKapisi === 'function' &&
    typeof dogrulama.hedefOsgbBelirle === 'function' &&
    typeof dogrulama.uyeGuncellemeDogrula === 'function' &&
    typeof dogrulama.hedefKorumasi === 'function' &&
    typeof dogrulama.etkinDegisiklikler === 'function' &&
    typeof dogrulama.isyeriKapsamiDogrula === 'function' &&
    typeof dogrulama.atamaFarki === 'function' &&
    typeof dogrulama.denetimKaydi === 'function' &&
    typeof dogrulama.metaVerisiGuncelle === 'function' &&
    typeof dogrulama.corsOriginIzinli === 'function' &&
    typeof dogrulama.corsBasliklari === 'function',
    'S1: dogrulama.ts Node tip-soyma ile yüklendi (aynı kaynak, kopya yok)');

  /* S1a) Sabitler, beyaz liste, ilkel doğrulayıcılar. */
  ok(dogrulama.IZINLI_YONETIM_ROLLERI.join(',') === 'osgbMuduru,sistemYoneticisi' &&
    dogrulama.ATANABILIR_ROLLER.join(',') === 'yonetici,yetkili,goruntuleyici' &&
    dogrulama.UZMAN_SINIFLARI.join(',') === 'A,B,C' &&
    dogrulama.UZMAN_NITELIGI === 'isgUzmani' &&
    dogrulama.IZINLI_YONETIM_ROLLERI.every((rol) => dogrulama.ATANABILIR_ROLLER.indexOf(rol) < 0),
    'S1a: yönetim rolleri atanabilir roller listesinde DEĞİL');
  ok(dogrulama.DENETIM_ISLEM === 'ekip.uye_guncelle' &&
    dogrulama.DENETIM_MODUL === 'ekip' && dogrulama.DENETIM_TUR === 'uye_guncelle' &&
    dogrulama.EN_FAZLA_GOVDE_BAYT === 8192 && dogrulama.AD_SOYAD_MIN === 2 &&
    dogrulama.AD_SOYAD_MAKS === 120 && dogrulama.EN_FAZLA_ISYERI === 50,
    'S1a: denetim etiketleri ve boyut sınırları sabit');
  ok(dogrulama.IZINLI_ALANLAR.join(',') ===
    'hedef_user_id,ad_soyad,rol,uzman_sinifi,aktif,isyeri_idleri,osgb_id,rol_degisimi_onay' &&
    ['nitelik', 'belge_bitis', 'eposta', 'gecici_sifre', 'user_id'].every(
      (alan) => dogrulama.IZINLI_ALANLAR.indexOf(alan) < 0),
    'S1a: gövde beyaz listesi parola/e-posta/nitelik/belge alanlarını İÇERMEZ; rol_degisimi_onay onay bayrağıdır',
    dogrulama.IZINLI_ALANLAR.join(','));
  ok(dogrulama.uuidGecerliMi(UYE_AKTIF) === true &&
    dogrulama.uuidGecerliMi(' ' + UYE_AKTIF + ' ') === true &&
    dogrulama.uuidGecerliMi('uuid-degil') === false &&
    dogrulama.uuidGecerliMi(null) === false && dogrulama.uuidGecerliMi(123) === false,
    'S1a: uuid doğrulaması biçime bağlı (fail-closed)');
  ok(dogrulama.rolIzinliMi('yetkili') === true && dogrulama.rolIzinliMi(' yetkili ') === true &&
    dogrulama.rolIzinliMi('osgbMuduru') === false &&
    dogrulama.rolIzinliMi('sistemYoneticisi') === false && dogrulama.rolIzinliMi(5) === false,
    'S1a: rolIzinliMi yalnız üç ekip rolünü kabul eder (yönetim rolleri ASLA)');

  /* S1b) Çağıran kapısı: fail-closed. */
  const kapiMudur = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true }], AUTH_UID);
  ok(kapiMudur.izinli === true && kapiMudur.kod === '' && kapiMudur.rol === 'osgbMuduru' &&
    kapiMudur.osgbId === OSGB_UUID,
    'S1b: aktif osgbMuduru üyeliği kapıyı açar (kendi osgb_id)', JSON.stringify(kapiMudur));
  const kapiSistem = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi', aktif: true }], AUTH_UID);
  ok(kapiSistem.izinli === true && kapiSistem.rol === 'sistemYoneticisi',
    'S1b: aktif sistemYoneticisi kapıyı açar', JSON.stringify(kapiSistem));
  const kapiCift = dogrulama.cagiranKapisi([
    { user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true },
    { user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi', aktif: true }
  ], AUTH_UID);
  ok(kapiCift.izinli === true && kapiCift.rol === 'sistemYoneticisi',
    'S1b: çift rolde sistem yöneticisi (daha geniş yetki) önce değerlendirilir');
  const kapiYetkili = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'yetkili', aktif: true }], AUTH_UID);
  ok(kapiYetkili.izinli === false && kapiYetkili.kod === 'rol_yok',
    'S1b: yetkisiz rol (yetkili) REDDEDİLİR (rol_yok → 403)', JSON.stringify(kapiYetkili));
  const kapiGoruntuleyici = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'goruntuleyici', aktif: true }], AUTH_UID);
  ok(kapiGoruntuleyici.izinli === false && kapiGoruntuleyici.kod === 'rol_yok',
    'S1b: görüntüleyici rolü REDDEDİLİR (rol_yok → 403)');
  const kapiPasif = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: false }], AUTH_UID);
  ok(kapiPasif.izinli === false && kapiPasif.kod === 'rol_yok',
    'S1b: pasif üyelik kapıyı AÇMAZ (fail-closed)');
  const kapiYabanci = dogrulama.cagiranKapisi(
    [{ user_id: YABANCI_UYE, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true }], AUTH_UID);
  ok(kapiYabanci.izinli === false && kapiYabanci.kod === 'rol_yok',
    'S1b: başka kullanıcının üyelik satırı kapıyı açmaz');
  const kapiBozukOsgb = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: 'uuid-degil', rol: 'osgbMuduru', aktif: true }], AUTH_UID);
  ok(kapiBozukOsgb.izinli === false && kapiBozukOsgb.kod === 'osgb_yok',
    'S1b: osgb_id geçersizse osgbMuduru reddedilir (osgb_yok)');
  const kapiSistemBozuk = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: 'uuid-degil', rol: 'sistemYoneticisi', aktif: true }], AUTH_UID);
  ok(kapiSistemBozuk.izinli === true && kapiSistemBozuk.osgbId === '',
    'S1b: sistem yöneticisinde geçersiz osgb_id boş kalır (hedef gövdeden belirlenir)');
  ok(dogrulama.cagiranKapisi(null, AUTH_UID).kod === 'rol_yok' &&
    dogrulama.cagiranKapisi([
      { user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true }
    ], '').kod === 'yetki_yok' &&
    dogrulama.cagiranKapisi([null, 'metin'], AUTH_UID).kod === 'rol_yok',
    'S1b: boş/bozuk girdi kapıyı açmaz (yetki_yok / rol_yok)');

  /* S1c) Hedef OSGB: osgbMuduru için GÖVDEDEKİ DEĞER YOK SAYILIR. */
  const hedefMudur = dogrulama.hedefOsgbBelirle('osgbMuduru', OSGB_UUID, BASKA_OSGB);
  ok(hedefMudur.kod === '' && hedefMudur.osgbId === OSGB_UUID,
    'S1c: osgbMuduru gövdede başka OSGB gönderse de hedef DAİMA kendi OSGB’si',
    JSON.stringify(hedefMudur));
  const hedefSistem = dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, BASKA_OSGB);
  ok(hedefSistem.kod === '' && hedefSistem.osgbId === BASKA_OSGB,
    'S1c: sistemYoneticisi hedef OSGB’yi gövdeden verir (uuid doğrulanır)');
  ok(dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, 'uydurma-osgb').kod === 'osgb_yok' &&
    dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, '').kod === 'osgb_yok' &&
    dogrulama.hedefOsgbBelirle('osgbMuduru', 'uuid-degil', OSGB_UUID).kod === 'osgb_yok',
    'S1c: geçersiz/eksik osgb_id REDDEDİLİR (osgb_yok → 403)');
  ok(dogrulama.hedefOsgbBelirle('yetkili', OSGB_UUID, OSGB_UUID).kod === 'rol_yok',
    'S1c: yetkili rolü hedef OSGB belirleyemez (rol_yok)');

  /* S1d) İstek gövdesi doğrulaması: BEYAZ LİSTE + alan kuralları. */
  const dogrula = (govde) => dogrulama.uyeGuncellemeDogrula(govde);
  const redKodu = (govde) => {
    const sonuc = dogrula(govde);
    return (sonuc && sonuc.gecerli === false) ? sonuc.kod : 'GECERLI';
  };
  const redAlani = (govde) => {
    const sonuc = dogrula(govde);
    return (sonuc && sonuc.gecerli === false) ? sonuc.hataAlani : '';
  };
  const temel = dogrula({ hedef_user_id: UYE_AKTIF, aktif: false });
  ok(temel.gecerli === true && temel.kod === '' && !!temel.istek &&
    temel.istek.hedefUserId === UYE_AKTIF && temel.istek.aktif === false &&
    temel.istek.adSoyad === null && temel.istek.rol === null &&
    temel.istek.uzmanSinifi === null && temel.istek.isyeriIds === null,
    'S1d: en küçük geçerli gövde (hedef_user_id + aktif) kabul edildi',
    JSON.stringify(temel.istek));
  ok(dogrula({ hedef_user_id: UYE_AKTIF.toUpperCase(), rol: 'goruntuleyici' }).istek.hedefUserId === UYE_AKTIF,
    'S1d: hedef_user_id küçük harfe indirgenir (tekilleştirme)');

  /* Bilinmeyen alan → 400 `gecersiz_istek`; parola/e-posta/nitelik sızmaz. */
  ok(redKodu({ hedef_user_id: UYE_AKTIF, aktif: false, nitelik: 'isgUzmani' }) === 'gecersiz_istek' &&
    redAlani({ hedef_user_id: UYE_AKTIF, aktif: false, nitelik: 'isgUzmani' }) === 'nitelik' &&
    redKodu({ hedef_user_id: UYE_AKTIF, aktif: false, belge_bitis: '2030-01-01' }) === 'gecersiz_istek' &&
    redKodu({ hedef_user_id: UYE_AKTIF, eposta: 'yeni@ornek.invalid' }) === 'gecersiz_istek' &&
    redKodu({ hedef_user_id: UYE_AKTIF, gecici_sifre: 'Cok-Gizli-Sifre-123' }) === 'gecersiz_istek' &&
    redKodu({ hedef_user_id: UYE_AKTIF, user_id: YABANCI_UYE, aktif: false }) === 'gecersiz_istek',
    'S1d: nitelik/belge_bitis/eposta/gecici_sifre/user_id gövdeye eklenirse REDDEDİLİR (gecersiz_istek)');
  ok(!!dogrula({ hedef_user_id: UYE_AKTIF, aktif: false, osgb_id: BASKA_OSGB }).gecerli &&
    !('osgbId' in dogrula({ hedef_user_id: UYE_AKTIF, aktif: false, osgb_id: BASKA_OSGB }).istek),
    'S1d: osgb_id beyaz listede kabul edilir ama istek nesnesine TAŞINMAZ (hedef ayrı belirlenir)');
  ok(redKodu(null) === 'gecersiz_istek' && redKodu([]) === 'gecersiz_istek' &&
    redKodu('metin') === 'gecersiz_istek' && redKodu(42) === 'gecersiz_istek',
    'S1d: nesne olmayan gövde reddedilir (gecersiz_istek)');
  ok(redKodu({ aktif: false }) === 'gecersiz_istek' &&
    redAlani({ aktif: false }) === 'hedef_user_id' &&
    redKodu({ hedef_user_id: 'uuid-degil', aktif: false }) === 'gecersiz_istek' &&
    redKodu({ hedef_user_id: 123, aktif: false }) === 'gecersiz_istek',
    'S1d: hedef_user_id zorunlu ve geçerli uuid olmalı (gecersiz_istek)');

  /* ad_soyad: 2–120, kontrol karakteri yok, sayı değil. */
  ok(redKodu({ hedef_user_id: UYE_AKTIF, ad_soyad: 'A' }) === 'gecersiz_ad' &&
    redKodu({ hedef_user_id: UYE_AKTIF, ad_soyad: ' '.repeat(3) }) === 'gecersiz_ad' &&
    redKodu({ hedef_user_id: UYE_AKTIF, ad_soyad: 'A'.repeat(121) }) === 'gecersiz_ad' &&
    redKodu({ hedef_user_id: UYE_AKTIF, ad_soyad: 'A\u0007B' }) === 'gecersiz_ad' &&
    redKodu({ hedef_user_id: UYE_AKTIF, ad_soyad: 42 }) === 'gecersiz_ad',
    'S1d: ad_soyad 2–120 karakter + kontrol karakteri yasağı (gecersiz_ad)');
  const adTemiz = dogrula({ hedef_user_id: UYE_AKTIF, ad_soyad: '  Yeni Ad  ' });
  ok(adTemiz.gecerli === true && adTemiz.istek.adSoyad === 'Yeni Ad' &&
    dogrula({ hedef_user_id: UYE_AKTIF, ad_soyad: 'A'.repeat(120) }).gecerli === true,
    'S1d: ad_soyad kırpılır; 120 karakter sınır kabul edilir');

  /* rol: yalnız üç ekip rolü; yönetim rolleri ASLA. */
  ok(redKodu({ hedef_user_id: UYE_AKTIF, rol: 'osgbMuduru' }) === 'rol_secilemez' &&
    redKodu({ hedef_user_id: UYE_AKTIF, rol: 'sistemYoneticisi' }) === 'rol_secilemez' &&
    redKodu({ hedef_user_id: UYE_AKTIF, rol: 'uye' }) === 'rol_secilemez' &&
    redKodu({ hedef_user_id: UYE_AKTIF, rol: 7 }) === 'rol_secilemez',
    'S1d: yönetim rolleri ve bilinmeyen rol bu uçtan ATANAMAZ (rol_secilemez)');
  ok(dogrula({ hedef_user_id: UYE_AKTIF, rol: ' yetkili ' }).istek.rol === 'yetkili' &&
    dogrula({ hedef_user_id: UYE_AKTIF, rol: 'yonetici' }).gecerli === true &&
    dogrula({ hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici' }).gecerli === true,
    'S1d: üç ekip rolü kabul edilir, boşluklar kırpılır');

  /* uzman_sinifi: yalnız A|B|C. */
  ok(redKodu({ hedef_user_id: UYE_AKTIF, uzman_sinifi: 'D' }) === 'gecersiz_sinif' &&
    redKodu({ hedef_user_id: UYE_AKTIF, uzman_sinifi: 'a' }) === 'gecersiz_sinif' &&
    redKodu({ hedef_user_id: UYE_AKTIF, uzman_sinifi: '' }) === 'gecersiz_sinif' &&
    redKodu({ hedef_user_id: UYE_AKTIF, uzman_sinifi: 3 }) === 'gecersiz_sinif' &&
    dogrula({ hedef_user_id: UYE_AKTIF, uzman_sinifi: ' A ' }).istek.uzmanSinifi === 'A',
    'S1d: uzman_sinifi yalnız A|B|C (gecersiz_sinif); küçük harf kabul edilmez');

  /* aktif: gerçek boolean. */
  ok(redKodu({ hedef_user_id: UYE_AKTIF, aktif: 'false' }) === 'gecersiz_istek' &&
    redAlani({ hedef_user_id: UYE_AKTIF, aktif: 'false' }) === 'aktif' &&
    redKodu({ hedef_user_id: UYE_AKTIF, aktif: 1 }) === 'gecersiz_istek' &&
    redKodu({ hedef_user_id: UYE_AKTIF, aktif: 0 }) === 'gecersiz_istek' &&
    dogrula({ hedef_user_id: UYE_AKTIF, aktif: true }).istek.aktif === true,
    'S1d: aktif metin/sayı kabul etmez; yalnız gerçek boolean (gecersiz_istek)');

  /* B3 / A-03: rol_degisimi_onay AÇIK ONAY bayrağı. Yalnız gerçek boolean
     kabul edilir; tek başına gönderilirse değişiklik yoktur. */
  const onayliIstek = dogrula({
    hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici', rol_degisimi_onay: true
  });
  ok(onayliIstek.gecerli === true && onayliIstek.istek.rolDegisimiOnay === true &&
    onayliIstek.istek.rol === 'goruntuleyici',
    'S1d: rol_degisimi_onay:true gövdeye kabul edilir ve istekte taşınır',
    JSON.stringify(onayliIstek.istek));
  ok(dogrula({ hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici' }).istek.rolDegisimiOnay === false &&
    dogrula({ hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici', rol_degisimi_onay: false })
      .istek.rolDegisimiOnay === false &&
    dogrula({ hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici', rol_degisimi_onay: null })
      .istek.rolDegisimiOnay === false,
    'S1d: onay bayrağı gönderilmediğinde/`false`/`null` onay SAYILMAZ (fail-closed)');
  ok(redKodu({ hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici', rol_degisimi_onay: 'evet' }) ===
      'gecersiz_istek' &&
    redAlani({ hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici', rol_degisimi_onay: 'evet' }) ===
      'rol_degisimi_onay' &&
    redKodu({ hedef_user_id: UYE_AKTIF, rol: 'goruntuleyici', rol_degisimi_onay: 1 }) ===
      'gecersiz_istek',
    'S1d: onay bayrağı metin/sayı olamaz (gecersiz_istek → 400)');
  ok(redKodu({ hedef_user_id: UYE_AKTIF, rol_degisimi_onay: true }) === 'degisiklik_yok',
    'S1d: onay bayrağı TEK BAŞINA değişiklik sayılmaz (degisiklik_yok → 400)');

  /* isyeri_idleri: 1–50 benzersiz uuid. */
  const elliBirId = [];
  for (let i = 0; i < 51; i += 1) {
    elliBirId.push('00000000-0000-4000-8000-' + String(i).padStart(12, '0'));
  }
  ok(redKodu({ hedef_user_id: UYE_AKTIF, isyeri_idleri: 'uuid' }) === 'gecersiz_isyeri' &&
    redAlani({ hedef_user_id: UYE_AKTIF, isyeri_idleri: 'uuid' }) === 'isyeri_idleri' &&
    redKodu({ hedef_user_id: UYE_AKTIF, isyeri_idleri: [] }) === 'gecersiz_isyeri' &&
    redKodu({ hedef_user_id: UYE_AKTIF, isyeri_idleri: ['uuid-degil'] }) === 'gecersiz_isyeri' &&
    redKodu({ hedef_user_id: UYE_AKTIF, isyeri_idleri: elliBirId }) === 'gecersiz_isyeri',
    'S1d: isyeri_idleri dizi olmalı, 1–50 geçerli uuid (gecersiz_isyeri)');
  const tekille = dogrula({
    hedef_user_id: UYE_AKTIF,
    isyeri_idleri: [ISYERI_UUID, ISYERI_UUID.toUpperCase(), ' ' + IKINCI_ISYERI + ' ']
  });
  ok(tekille.gecerli === true && tekille.istek.isyeriIds.length === 2 &&
    tekille.istek.isyeriIds[0] === ISYERI_UUID && tekille.istek.isyeriIds[1] === IKINCI_ISYERI &&
    dogrula({ hedef_user_id: UYE_AKTIF, isyeri_idleri: elliBirId.slice(0, 50) })
      .istek.isyeriIds.length === 50,
    'S1d: işyeri kimlikleri küçük harfe indirgenip tekilleştirilir; 50 sınır kabul edilir',
    JSON.stringify(tekille.istek.isyeriIds));

  /* Değişiklik yok: hiçbir alan gönderilmedi. */
  ok(redKodu({ hedef_user_id: UYE_AKTIF }) === 'degisiklik_yok' &&
    redKodu({ hedef_user_id: UYE_AKTIF, osgb_id: OSGB_UUID }) === 'degisiklik_yok' &&
    redKodu({
      hedef_user_id: UYE_AKTIF, ad_soyad: null, rol: null,
      uzman_sinifi: null, aktif: null, isyeri_idleri: null
    }) === 'degisiklik_yok',
    'S1d: hiçbir alan değişmiyorsa REDDEDİLİR (degisiklik_yok → 400)');

  /* S1e) Hedef koruması: yönetim rolü kilidi, kendi kaydı, nitelik kuralları. */
  const bosIstek = (ek) => Object.assign({
    hedefUserId: UYE_DUZ, adSoyad: null, rol: null, uzmanSinifi: null, aktif: null,
    isyeriIds: null, rolDegisimiOnay: false
  }, ek || {});
  const yonetimHedefi = { user_id: UYE_MUDUR, rol: 'osgbMuduru', nitelik: null };
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru', yonetimHedefi, bosIstek({ aktif: false })) ===
    'hedef_kilitli' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'sistemYoneticisi', yonetimHedefi, bosIstek({ aktif: false })) ===
      'hedef_kilitli' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'sistemYoneticisi',
      { user_id: AUTH_UID, rol: 'sistemYoneticisi', nitelik: null }, bosIstek({ aktif: false })) ===
      'hedef_kilitli',
    'S1e: yönetim rolündeki satırlara HİÇBİR çağıran dokunamaz (hedef_kilitli → 403)');
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
    { user_id: AUTH_UID, rol: 'osgbMuduru', nitelik: null }, bosIstek({ aktif: false })) ===
    'kendi_kayit' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
      { user_id: AUTH_UID, rol: 'osgbMuduru', nitelik: null },
      bosIstek({ adSoyad: 'Yeni Ad' })) === 'kendi_kayit' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
      { user_id: AUTH_UID.toUpperCase(), rol: 'osgbMuduru', nitelik: null }, bosIstek({ aktif: false })) ===
      'kendi_kayit',
    'S1e: osgbMuduru kendi kaydında ad/aktif değiştiremez (kendi_kayit → 403)');
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
    { user_id: AUTH_UID, rol: 'osgbMuduru', nitelik: null },
    bosIstek({ isyeriIds: [ISYERI_UUID] })) === '',
    'S1e: osgbMuduru kendi kaydında YALNIZ isyeri_idleri değiştirebilir (izinli)');
  /* B3 / A-03: nitelikli üyenin rolü ONAYSIZ değişmez; onayla değişir. Onay
     hiçbir kilidi açmaz (yönetim rolü / kendi kaydı / kapsam aynen aranır). */
  const nitelikliHedef = { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isgUzmani' };
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru', nitelikliHedef,
    bosIstek({ rol: 'goruntuleyici' })) === 'rol_degisimi_onay_gerekli' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru', nitelikliHedef,
      bosIstek({ rol: 'goruntuleyici', rolDegisimiOnay: false })) === 'rol_degisimi_onay_gerekli' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru', nitelikliHedef,
      bosIstek({ rol: 'yetkili' })) === '',
    'S1e: meslek niteliği taşıyan üyenin rolü ONAYSIZ değişmez (rol_degisimi_onay_gerekli); aynı rol izinli');
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru', nitelikliHedef,
    bosIstek({ rol: 'goruntuleyici', rolDegisimiOnay: true })) === '' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isyeriHekimi' },
      bosIstek({ rol: 'yonetici', rolDegisimiOnay: true })) === '',
    'S1e: açık onayla (rolDegisimiOnay) nitelikli üyenin rolü değiştirilebilir');
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru', yonetimHedefi,
      bosIstek({ rol: 'goruntuleyici', rolDegisimiOnay: true })) === 'hedef_kilitli' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'sistemYoneticisi', yonetimHedefi,
      bosIstek({ rol: 'goruntuleyici', rolDegisimiOnay: true })) === 'hedef_kilitli' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
      { user_id: AUTH_UID, rol: 'yetkili', nitelik: 'isgUzmani' },
      bosIstek({ rol: 'yonetici', rolDegisimiOnay: true })) === 'kendi_kayit',
    'S1e: onay bayrağı yönetim rolü kilidini ve kendi kaydı kilidini AÇMAZ (yetki yükseltme yok)');
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
    { user_id: UYE_DUZ, rol: 'yetkili', nitelik: null },
    bosIstek({ rol: 'yonetici', rolDegisimiOnay: true })) === '',
    'S1e: niteliksiz üyede onay bayrağı gerekmez/zarar vermez');
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
    { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isyeriHekimi' },
    bosIstek({ uzmanSinifi: 'A' })) === 'gecersiz_sinif' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: null },
      bosIstek({ uzmanSinifi: 'A' })) === 'gecersiz_sinif' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isgUzmani' },
      bosIstek({ uzmanSinifi: 'A' })) === '',
    'S1e: uzman_sinifi yalnız nitelik = isgUzmani üyede değiştirilebilir (gecersiz_sinif)');
  ok(dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
    { user_id: AUTH_UID, rol: 'yetkili', nitelik: null }, bosIstek({ aktif: false })) === 'kendi_kayit' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru', null, bosIstek({ aktif: false })) === 'uye_yok' &&
    dogrulama.hedefKorumasi(AUTH_UID, 'osgbMuduru',
      { user_id: UYE_DUZ, rol: 'yetkili' }, null) === 'uye_yok',
    'S1e: çağıran kendi (yönetim dışı) kaydını değiştiremez; hedef/istek yoksa uye_yok');

  /* S1e-2) B3 / A-03: onaylı rol değişiminde nitelik türevi alanların
     KONTROLLÜ SIFIRLANMASI (saf fonksiyon; index.ts aynı sonucu yamaya yazar). */
  ok(typeof dogrulama.rolDegisimiSifirlamasi === 'function',
    'S1e-2: rolDegisimiSifirlamasi saf katmanda dışa açık');
  const sifirlama = dogrulama.rolDegisimiSifirlamasi(
    { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'B', belge_bitis: null },
    bosIstek({ rol: 'goruntuleyici', rolDegisimiOnay: true }));
  ok(!!sifirlama && sifirlama.nitelik === null && sifirlama.uzman_sinifi === null &&
    sifirlama.belge_bitis === null,
    'S1e-2: onaylı rol değişiminde nitelik + uzman_sinifi + belge_bitis sıfırlanır',
    JSON.stringify(sifirlama));
  ok(dogrulama.rolDegisimiSifirlamasi(
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isgUzmani' },
      bosIstek({ rol: 'goruntuleyici' })) === null &&
    dogrulama.rolDegisimiSifirlamasi(
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isgUzmani' },
      bosIstek({ rol: 'yetkili', rolDegisimiOnay: true })) === null &&
    dogrulama.rolDegisimiSifirlamasi(
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: null },
      bosIstek({ rol: 'goruntuleyici', rolDegisimiOnay: true })) === null &&
    dogrulama.rolDegisimiSifirlamasi(
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isgUzmani' },
      bosIstek({ rolDegisimiOnay: true })) === null,
    'S1e-2: onaysız / rol değişmeyen / niteliksiz / rolsüz durumda SIFIRLAMA YOK (fail-closed)');
  ok(dogrulama.rolDegisimiSifirlamasi(null, bosIstek({ rol: 'goruntuleyici', rolDegisimiOnay: true })) === null &&
    dogrulama.rolDegisimiSifirlamasi(
      { user_id: UYE_DUZ, rol: 'yetkili', nitelik: 'isgUzmani' }, null) === null,
    'S1e-2: hedef/istek yoksa sıfırlama üretilmez');

  /* S1f) Gerçekten değişen alanlar (aynı değer → değişiklik sayılmaz). */
  const hedefSatir = { user_id: UYE_DUZ, rol: 'yetkili', uzman_sinifi: null, aktif: true };
  ok(dogrulama.etkinDegisiklikler(hedefSatir, bosIstek({ aktif: false })).join(',') === 'aktif' &&
    dogrulama.etkinDegisiklikler(hedefSatir, bosIstek({ aktif: true })).length === 0 &&
    dogrulama.etkinDegisiklikler(hedefSatir, bosIstek({ adSoyad: 'Yeni Ad' })).join(',') === 'ad_soyad' &&
    dogrulama.etkinDegisiklikler(hedefSatir, bosIstek({ rol: 'yetkili' })).length === 0 &&
    dogrulama.etkinDegisiklikler(hedefSatir, bosIstek({ rol: 'goruntuleyici' })).join(',') === 'rol' &&
    dogrulama.etkinDegisiklikler(hedefSatir, bosIstek({ uzmanSinifi: 'A' })).join(',') === 'uzman_sinifi' &&
    dogrulama.etkinDegisiklikler({ rol: 'yetkili', uzman_sinifi: 'A', aktif: true },
      bosIstek({ uzmanSinifi: 'A' })).length === 0 &&
    dogrulama.etkinDegisiklikler(null, bosIstek({ aktif: false })).length === 0,
    'S1f: değişen alanlar hedef satırla karşılaştırılır; aynı değer değişiklik ÜRETMEZ');

  /* S1g) İşyeri kapsamı: tek yabancı/pasif işyeri tüm isteği reddeder. */
  const kapsamSatirlari = [
    { id: ISYERI_UUID, osgb_id: OSGB_UUID, aktif: true },
    { id: IKINCI_ISYERI, osgb_id: OSGB_UUID, aktif: true },
    { id: YABANCI_ISYERI, osgb_id: BASKA_OSGB, aktif: true },
    { id: '12121212-1212-4212-8212-121212121212', osgb_id: OSGB_UUID, aktif: false }
  ];
  const kapsamTamam = dogrulama.isyeriKapsamiDogrula(
    [ISYERI_UUID, IKINCI_ISYERI], kapsamSatirlari, OSGB_UUID);
  ok(kapsamTamam.tamam === true && kapsamTamam.kod === '',
    'S1g: hedef OSGB’nin aktif işyerleri kapsamdan geçer', JSON.stringify(kapsamTamam));
  ok(dogrulama.isyeriKapsamiDogrula([ISYERI_UUID, YABANCI_ISYERI], kapsamSatirlari, OSGB_UUID)
    .kod === 'kapsam_disi' &&
    dogrulama.isyeriKapsamiDogrula(['12121212-1212-4212-8212-121212121212'],
      kapsamSatirlari, OSGB_UUID).kod === 'kapsam_disi' &&
    dogrulama.isyeriKapsamiDogrula(['34343434-3434-4434-8434-343434343434'],
      kapsamSatirlari, OSGB_UUID).kod === 'kapsam_disi',
    'S1g: yabancı / pasif / bulunamayan işyeri tüm isteği reddeder (kapsam_disi → 403)');
  ok(dogrulama.isyeriKapsamiDogrula([], kapsamSatirlari, OSGB_UUID).kod === 'gecersiz_isyeri' &&
    dogrulama.isyeriKapsamiDogrula([ISYERI_UUID], kapsamSatirlari, 'uuid-degil').kod === 'osgb_yok' &&
    dogrulama.isyeriKapsamiDogrula([ISYERI_UUID], null, OSGB_UUID).kod === 'kapsam_disi',
    'S1g: boş liste / geçersiz hedef OSGB / boş tablo fail-closed');

  /* S1h) Atama farkı: silme YALNIZ hedef OSGB işyerlerinde. */
  const fark = dogrulama.atamaFarki(
    [
      { user_id: UYE_DUZ, isyeri_id: ISYERI_UUID },
      { user_id: UYE_DUZ, isyeri_id: YABANCI_ISYERI }
    ],
    [IKINCI_ISYERI], [ISYERI_UUID, IKINCI_ISYERI]);
  ok(fark.eklenecek.join(',') === IKINCI_ISYERI &&
    fark.kaldirilacak.join(',') === ISYERI_UUID &&
    fark.kaldirilacak.indexOf(YABANCI_ISYERI) < 0,
    'S1h: eklenecek/kaldırılacak farkı hesaplanır; YABANCI OSGB atamasına DOKUNULMAZ',
    JSON.stringify(fark));
  const farkBos = dogrulama.atamaFarki([{ isyeri_id: ISYERI_UUID }], null, [ISYERI_UUID]);
  const farkAyni = dogrulama.atamaFarki([{ isyeri_id: ISYERI_UUID }], [ISYERI_UUID], [ISYERI_UUID]);
  ok(farkBos.eklenecek.length === 0 && farkBos.kaldirilacak.length === 0 &&
    farkAyni.eklenecek.length === 0 && farkAyni.kaldirilacak.length === 0 &&
    dogrulama.atamaFarki([{ isyeri_id: ISYERI_UUID }],
      [ISYERI_UUID.toUpperCase()], [ISYERI_UUID]).eklenecek.length === 0,
    'S1h: istenen liste yoksa ya da aynıysa fark ÜRETİLMEZ (büyük/küçük harf duyarsız)');

  /* S1i) Denetim izi: modul='ekip', tur='uye_guncelle', özet PII'siz. */
  const iz = dogrulama.denetimKaydi(AUTH_UID, ['ad_soyad', 'rol'], true, false);
  ok(iz.modul === 'ekip' && iz.tur === 'uye_guncelle' && iz.islem === 'ekip.uye_guncelle' &&
    iz.isyeri_id === null && iz.kullanici_id === AUTH_UID &&
    Object.keys(iz).join(',') === 'kullanici_id,islem,isyeri_id,ozet,modul,tur' &&
    /ad_soyad, rol, isyeri/.test(String(iz.ozet)) && /durum=pasif/.test(String(iz.ozet)),
    'S1i: denetim kaydı sabit şemayla üretilir (modul=ekip, tur=uye_guncelle, durum etiketi)',
    String(iz.ozet));
  ok(!/@|ornek\.invalid|[0-9a-f]{8}-[0-9a-f]{4}/i.test(String(iz.ozet)),
    'S1i: denetim özeti ham PII (ad/e-posta/uuid) TAŞIMAZ', String(iz.ozet));
  const izUzun = dogrulama.denetimKaydi(AUTH_UID,
    Array.from({ length: 20 }, (_, i) => 'alan' + i), false, true);
  ok(String(izUzun.ozet).length <= 500 && /durum=aktif/.test(String(izUzun.ozet)) &&
    /alan7/.test(String(izUzun.ozet)) && !/alan8/.test(String(izUzun.ozet)) &&
    /degisiklik yok/.test(String(dogrulama.denetimKaydi(AUTH_UID, [], false, true).ozet)),
    'S1i: denetim özeti en çok 8 alan etiketi + 500 karakter taşır');
  ok(dogrulama.denetimKaydi(AUTH_UID, null, false, true).ozet ===
    'Ekip üyesi güncellendi: degisiklik yok · durum=aktif',
    'S1i: boş alan listesinde özet sabit metne düşer');

  /* S1j) Görev etiketi + auth meta verisi (parola alanı eklenmez). */
  ok(dogrulama.gorevEtiketi('yetkili', 'isgUzmani') === 'İş güvenliği uzmanı' &&
    dogrulama.gorevEtiketi('yetkili', 'isyeriHekimi') === 'İşyeri hekimi' &&
    dogrulama.gorevEtiketi('yetkili', 'dsp') === 'Diğer sağlık personeli' &&
    dogrulama.gorevEtiketi('yonetici', null) === 'İşyeri yetkilisi' &&
    dogrulama.gorevEtiketi('osgbMuduru', null) === 'OSGB müdürü' &&
    dogrulama.gorevEtiketi('sistemYoneticisi', null) === 'Sistem yöneticisi' &&
    dogrulama.gorevEtiketi('goruntuleyici', null) === 'Görüntüleyici',
    'S1j: gorev etiketi rol/nitelikten türetilir');
  const metaYeni = dogrulama.metaVerisiGuncelle(
    { sifre_degistir: true, ad_soyad: 'Eski Ad' }, 'Yeni Ad', 'yetkili', 'isgUzmani');
  ok(metaYeni.ad_soyad === 'Yeni Ad' && metaYeni.gorev === 'İş güvenliği uzmanı' &&
    metaYeni.sifre_degistir === true &&
    Object.keys(metaYeni).sort().join(',') === 'ad_soyad,gorev,sifre_degistir' &&
    !/password|gecici_sifre|access_token|refresh_token/i.test(JSON.stringify(metaYeni)),
    'S1j: meta veride mevcut anahtarlar korunur, parola/oturum alanı EKLENMEZ',
    JSON.stringify(metaYeni));
  const metaBos = dogrulama.metaVerisiGuncelle(null, 'Yeni Ad', 'goruntuleyici', null);
  ok(Object.keys(metaBos).sort().join(',') === 'ad_soyad,gorev' &&
    metaBos.gorev === 'Görüntüleyici' &&
    Object.keys(dogrulama.metaVerisiGuncelle(['dizi'], 'Ad Soyad', 'yetkili', 'dsp'))
      .sort().join(',') === 'ad_soyad,gorev',
    'S1j: boş/nesne olmayan meta veri güvenle sıfırdan kurulur');

  /* S1k) CORS: joker yok, credentials yok. */
  ok(dogrulama.corsOriginIzinli('https://isgtakipmerkezi.com.tr') === true &&
    dogrulama.corsOriginIzinli('http://localhost:8080') === true &&
    dogrulama.corsOriginIzinli('http://127.0.0.1:5500') === true,
    'S1k: üretim sitesi + yerel geliştirme origin’i izinli');
  ok(dogrulama.corsOriginIzinli('https://kotu.example') === false &&
    dogrulama.corsOriginIzinli('https://isgtakipmerkezi.com.tr.kotu.example') === false &&
    dogrulama.corsOriginIzinli('http://localhost.kotu.example') === false &&
    dogrulama.corsOriginIzinli('*') === false && dogrulama.corsOriginIzinli('') === false,
    'S1k: yabancı origin / joker / boş origin reddedildi');
  const corsBaslik = dogrulama.corsBasliklari('https://isgtakipmerkezi.com.tr');
  ok(corsBaslik['Access-Control-Allow-Origin'] === 'https://isgtakipmerkezi.com.tr' &&
    corsBaslik['Access-Control-Allow-Origin'] !== '*' &&
    !('Access-Control-Allow-Credentials' in corsBaslik) &&
    corsBaslik.Vary === 'Origin' &&
    /POST, OPTIONS/.test(String(corsBaslik['Access-Control-Allow-Methods'])) &&
    Object.keys(dogrulama.corsBasliklari('https://kotu.example')).length === 0,
    'S1k: CORS başlığı joker/credentials DEĞİL; yabancı origin’e başlık üretilmez');

  /* ================= K1-K8: istemci (jsdom + sahte uçlar) ================= */
  const duzMetin = (dugum) => String((dugum && dugum.textContent) || '').replace(/\s+/g, ' ').trim();
  const sonBildirim = (kurulum) => {
    const kutular = kurulum.doc.querySelectorAll('#bildirimler .bildirim');
    return kutular.length ? duzMetin(kutular[kutular.length - 1]) : '';
  };
  const hataYakala = (fn) => Promise.resolve().then(fn)
    .then(() => null, (hata) => hata || new Error('bos-hata'));
  const ekipDugmesi = (kurulum, islem, sira) =>
    kurulum.doc.querySelector('.ekip-uye-tablo [data-islem="' + islem + '"]' +
      '[data-ekip-sira="' + sira + '"]');
  const sahteSatirDugmesi = (kurulum, islem, sira) => {
    const dugme = kurulum.doc.createElement('button');
    dugme.setAttribute('type', 'button');
    dugme.setAttribute('data-islem', islem);
    dugme.setAttribute('data-ekip-sira', String(sira));
    kurulum.doc.body.appendChild(dugme);
    dugme.click();
    if (dugme.parentNode) { dugme.parentNode.removeChild(dugme); }
    return dugme;
  };
  const duzenleGonder = (kurulum, form) => {
    form.dispatchEvent(new kurulum.pencere.Event('submit', { bubbles: true, cancelable: true }));
  };

  const a = await pilotGiris(pencereKur());
  await mudurOturumu(a);
  ok(a.ISG.yetki.ekipKapisi() === true && a.ISG.bulut.pilot.modu() === true &&
    a.ISG.yetki.oturum() && a.ISG.yetki.oturum().rol === 'osgbMuduru' &&
    typeof a.ISG.bulut.pilot.ekipUyeGuncelle === 'function',
    'K1: pilot mod + OSGB Müdürü oturumu + dar ekip kapısı + güncelleme ucu açık');

  /* K1) İstemci uç fonksiyonu: geçersiz paketler istek ATMAZ. */
  const pilot = a.ISG.bulut.pilot;
  const guncelleSayaci = () => uclari(a.gunluk, '/functions/v1/ekip-uye-guncelle').length;
  const g0 = guncelleSayaci();
  const hataUuid = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: 'uuid-degil', aktif: false }));
  const hataBosPaket = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: UYE_DUZ }));
  const hataAktifTip = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: UYE_DUZ, aktif: 'false' }));
  const hataYonetimRol = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: UYE_DUZ, rol: 'osgbMuduru' }));
  const hataAd = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: UYE_DUZ, adSoyad: 'A' }));
  const hataSinif = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: UYE_DUZ, uzmanSinifi: 'D' }));
  const hataIsyeri = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: UYE_DUZ, isyeriIds: [] }));
  ok(!!hataUuid && hataUuid.tur === 'ekip_gecersiz' &&
    !!hataBosPaket && hataBosPaket.tur === 'ekip_gecersiz' &&
    !!hataAktifTip && hataAktifTip.tur === 'ekip_gecersiz' &&
    !!hataYonetimRol && hataYonetimRol.tur === 'ekip_gecersiz' &&
    !!hataAd && hataAd.tur === 'ekip_gecersiz' &&
    !!hataSinif && hataSinif.tur === 'ekip_gecersiz' &&
    !!hataIsyeri && hataIsyeri.tur === 'ekip_gecersiz' &&
    guncelleSayaci() === g0,
    'K1: geçersiz paketlerde istek ATILMAZ (ekip_gecersiz)', guncelleSayaci() + ' istek');

  /* Gövde beyaz listesi: enjeksiyon alanları gövdeye GİRMEZ; yanıt süzülür. */
  a.durum.guncelleGovde = {
    tamam: true,
    uye: { rol: 'yetkili', uzman_sinifi: 'B', aktif: true, isyeri_sayisi: 1, user_id: UYE_AKTIF, eposta: 'sizinti@ornek.invalid' },
    degisen: ['ad_soyad']
  };
  const sonucEnjeksiyon = await pilot.ekipUyeGuncelle({
    hedefUserId: UYE_AKTIF, adSoyad: 'Yeni Ad',
    eposta: 'kotu@ornek.invalid', nitelik: 'dsp', belgeBitis: '2030-01-01',
    geciciSifre: 'Cok-Gizli-Sifre-123', osgbId: BASKA_OSGB, user_id: YABANCI_UYE,
    isyeriIds: [ISYERI_UUID]
  });
  const guncelleIstekleri = a.durum.guncelleIstekleri;
  const enjeksiyonIstek = guncelleIstekleri[guncelleIstekleri.length - 1] || { govde: null, basliklar: {} };
  ok(guncelleSayaci() === g0 + 1 && !!enjeksiyonIstek.govde &&
    Object.keys(enjeksiyonIstek.govde).sort().join(',') === 'ad_soyad,hedef_user_id,isyeri_idleri' &&
    enjeksiyonIstek.govde.ad_soyad === 'Yeni Ad' &&
    enjeksiyonIstek.govde.hedef_user_id === UYE_AKTIF &&
    enjeksiyonIstek.govde.isyeri_idleri.join(',') === ISYERI_UUID &&
    !/kotu@|Cok-Gizli|dsp|2030-01-01|osgb/i.test(JSON.stringify(enjeksiyonIstek.govde)),
    'K1: istemci gövdesi beyaz listeden kurulur — e-posta/parola/nitelik/belge/osgb_id GİRMEZ',
    JSON.stringify(enjeksiyonIstek.govde));
  ok(enjeksiyonIstek.url === 'https://pilot-test.supabase.co/functions/v1/ekip-uye-guncelle' &&
    enjeksiyonIstek.basliklar.Authorization === 'Bearer ' + TOKEN &&
    enjeksiyonIstek.basliklar.apikey === ANON_JWT &&
    enjeksiyonIstek.basliklar['Content-Type'] === 'application/json',
    'K1: güncelleme sabit Edge Function yoluna Bearer + apikey ile POST edildi',
    enjeksiyonIstek.url);
  ok(!!sonucEnjeksiyon && sonucEnjeksiyon.tamam === true &&
    Object.keys(sonucEnjeksiyon).sort().join(',') === 'aktif,isyeriSayisi,rol,tamam,uzmanSinifi' &&
    sonucEnjeksiyon.rol === 'yetkili' && sonucEnjeksiyon.uzmanSinifi === 'B' &&
    sonucEnjeksiyon.aktif === true && sonucEnjeksiyon.isyeriSayisi === 1 &&
    JSON.stringify(sonucEnjeksiyon).indexOf(UYE_AKTIF) < 0 &&
    JSON.stringify(sonucEnjeksiyon).indexOf('@') < 0,
    'K1: yanıt beyaz listeden okunur — user_id/e-posta çağırana TAŞINMAZ',
    JSON.stringify(sonucEnjeksiyon));

  /* Bozuk gövde (tamam !== true) → fail-closed RED; 401/403 AYRI sabit metin. */
  a.durum.guncelleGovde = { tamam: false, kod: 'kayit_yapilamadi', mesaj: 'gizli sunucu mesaji' };
  const hataGovde = await hataYakala(() => pilot.ekipUyeGuncelle({ hedefUserId: UYE_AKTIF, aktif: false }));
  ok(!!hataGovde && hataGovde.tur === 'govde' &&
    pilot.hataMetni(hataGovde) === 'Bulut isteğinde beklenmeyen bir hata oluştu; hiçbir veri yazılmadı.' &&
    pilot.hataMetni(hataGovde).indexOf('gizli') < 0,
    'K1: `tamam:true` olmayan yanıt REDDEDİLİR (fail-closed, sunucu gövdesi taşınmaz)',
    pilot.hataMetni(hataGovde));
  const metin401 = pilot.hataMetni({ tur: 'http', durum: 401 });
  const metin403 = pilot.hataMetni({ tur: 'http', durum: 403 });
  ok(metin401 === 'Sunucu oturumu doğrulayamadı (HTTP 401). Yeniden giriş yapın; ' +
      'değişiklikler yalnızca bu cihazda tutuluyor.' &&
    metin403 === 'Sunucu bu hesabın ortak kayda yazmasına izin vermiyor (HTTP 403). ' +
      'Değişiklikler yalnızca bu cihazda tutuluyor.' &&
    metin401 !== metin403,
    'K1: 401 ve 403 için AYRI sabit güvenli metinler (sunucu message/hint taşınmaz)');
  a.durum.guncelleGovde = gecerliGuncelleGovde();

  /* ================= K2: #ekip listesi + satır işlem düğmeleri ============ */
  a.durum.listeleGovde = zenginGovde();
  a.pencere.location.hash = '#ekip';
  a.ISG.uygulama.ciz();
  await bekle(320);
  const ekipTablo = a.doc.querySelector('table.ekip-uye-tablo');
  const ekipSatirlari = ekipTablo ? ekipTablo.querySelectorAll('tbody tr') : [];
  ok(a.durum.listeleIstekleri.length === 1 && !!ekipTablo && ekipSatirlari.length === 4 &&
    Array.isArray(a.ISG.ui.pilotEkip) && a.ISG.ui.pilotEkip.length === 4 &&
    a.ISG.ui.pilotEkip[0].userId === UYE_AKTIF && a.ISG.ui.pilotEkip[0].nitelik === 'isgUzmani',
    'K2: #ekip listesi Edge Function’dan geldi (4 üye; user_id yalnız bellekte: userId)',
    ekipSatirlari.length + ' satır');

  const duzenleDugmeleri = Array.prototype.slice.call(
    a.doc.querySelectorAll('.ekip-uye-tablo [data-islem="ekip-uyesi-duzenle"]'));
  const durumDugmeleri = Array.prototype.slice.call(
    a.doc.querySelectorAll('.ekip-uye-tablo [data-islem="ekip-uyesi-durum"]'));
  ok(duzenleDugmeleri.length === 3 && durumDugmeleri.length === 3 &&
    duzenleDugmeleri.map((d) => d.getAttribute('data-ekip-sira')).join(',') === '0,2,3' &&
    durumDugmeleri.map((d) => d.getAttribute('data-ekip-sira')).join(',') === '0,2,3',
    'K2: satır işlem düğmeleri yalnız işlenebilir üç rolde çizildi (sıra 0, 2, 3)',
    duzenleDugmeleri.map((d) => d.getAttribute('data-ekip-sira')).join(','));
  ok(!ekipDugmesi(a, 'ekip-uyesi-duzenle', 1) && !ekipDugmesi(a, 'ekip-uyesi-durum', 1) &&
    ekipSatirlari[1] && duzMetin(ekipSatirlari[1].querySelector('th')).indexOf('Mudur Uye') >= 0 &&
    duzMetin(ekipSatirlari[1].querySelector('th')).indexOf('OSGB Müdürü') >= 0,
    'K2: yönetim rolündeki satırda (osgbMuduru) HİÇBİR işlem düğmesi yok');
  ok(duzMetin(ekipDugmesi(a, 'ekip-uyesi-durum', 0)) === 'Pasife al' &&
    duzMetin(ekipDugmesi(a, 'ekip-uyesi-durum', 2)) === 'Aktif et' &&
    duzMetin(ekipDugmesi(a, 'ekip-uyesi-durum', 3)) === 'Pasife al' &&
    duzMetin(ekipDugmesi(a, 'ekip-uyesi-duzenle', 0)) === 'Düzenle',
    'K2: durum düğmesi metni üyenin aktifliğine göre “Pasife al” / “Aktif et”');

  const ekipHtml = String((a.doc.getElementById('gorunum') || {}).innerHTML || '');
  const depoMetni = JSON.stringify(a.pencere.localStorage);
  ok(ekipHtml.indexOf(UYE_AKTIF) < 0 && ekipHtml.indexOf(UYE_MUDUR) < 0 &&
    ekipHtml.indexOf(UYE_PASIF) < 0 && ekipHtml.indexOf(UYE_DUZ) < 0 &&
    ekipHtml.indexOf('userId') < 0 && ekipHtml.indexOf('user_id') < 0,
    'K2: user_id DOM’a METİN olarak basılmadı (düğmeler yalnız data-ekip-sira taşır)');
  ok(depoMetni.indexOf(UYE_AKTIF) < 0 && depoMetni.indexOf(UYE_DUZ) < 0 &&
    depoMetni.indexOf('aktif.uzman@ornek.invalid') < 0 &&
    depoMetni.indexOf('duz.yetkili@ornek.invalid') < 0 &&
    depoMetni.indexOf('Aktif Uzman') < 0 && depoMetni.indexOf('Duz Yetkili') < 0,
    'K2: üye kimlikleri, adlar ve e-postalar localStorage’a YAZILMADI (kalıcı kayıtta PII yok)');

  /* ================= K3: düzenleme diyaloğu + istemci doğrulaması ========= */
  const duzenleDiyalog = a.doc.getElementById('uyeDuzenleDiyalog');
  const duzenleForm = a.doc.getElementById('uyeDuzenleForm');
  const duzenleUyari = a.doc.getElementById('uyeDuzenleUyari');
  const sinifAlani = a.doc.getElementById('uyeDuzenleSinifAlani');
  ekipDugmesi(a, 'ekip-uyesi-duzenle', 0).click();
  await bekle(60);
  ok(duzenleDiyalog.open === true && !!duzenleForm &&
    !!a.ISG.ui.pilotEkipDuzenle && a.ISG.ui.pilotEkipDuzenle.sira === 0 &&
    a.ISG.ui.pilotEkipDuzenle.userId === UYE_AKTIF &&
    a.ISG.ui.pilotEkipDuzenle.adSoyad === 'Aktif Uzman' &&
    a.ISG.ui.pilotEkipDuzenle.nitelik === 'isgUzmani' &&
    duzenleForm.elements.adSoyad.value === 'Aktif Uzman',
    'K3: “Düzenle” diyaloğu açtı; hedef üye BELLEKTE tutuldu (userId DOM’da değil)',
    JSON.stringify(a.ISG.ui.pilotEkipDuzenle));
  ok(duzenleForm.elements.rol.value === 'yetkili' &&
    duzenleForm.elements.rol.disabled === false &&
    duzenleForm.elements.uzmanSinifi.disabled === false &&
    duzenleForm.elements.uzmanSinifi.value === 'B' &&
    sinifAlani.hidden === false && duzenleUyari.hidden === true &&
    a.doc.getElementById('uyeDuzenleRolOnayAlani').hidden === true &&
    duzenleForm.elements.rolDegisimiOnay.disabled === true,
    'K3: nitelikli (isgUzmani) üyede rol alanı AÇIK, uzman sınıfı alanı açık ve mevcut sınıf seçili; onay kutusu rol değişmeden GİZLİ/PASİF');

  const g3 = guncelleSayaci();
  duzenleForm.elements.adSoyad.value = 'A';
  duzenleGonder(a, duzenleForm);
  await bekle(60);
  ok(guncelleSayaci() === g3 && duzenleUyari.hidden === false &&
    duzenleUyari.textContent === 'Ad soyad 2–120 karakter olmalı.' &&
    duzenleForm.elements.adSoyad.getAttribute('aria-invalid') === 'true' &&
    duzenleDiyalog.open === true,
    'K3: 1 karakterlik ad soyad istemcide reddedildi (istek YOK, aria-invalid yazıldı)',
    duzenleUyari.textContent);
  duzenleForm.elements.adSoyad.dispatchEvent(new a.pencere.Event('input', { bubbles: true }));
  ok(duzenleForm.elements.adSoyad.getAttribute('aria-invalid') === null,
    'K3: alan düzeltilince (input) aria-invalid işareti KALDIRILDI');

  duzenleForm.elements.adSoyad.value = 'Aktif Uzman';
  duzenleGonder(a, duzenleForm);
  await bekle(60);
  ok(guncelleSayaci() === g3 && duzenleUyari.textContent ===
      'Değişiklik yok: ad soyad, rol veya uzman sınıfı alanlarından birini güncelleyin.' &&
    duzenleDiyalog.open === true,
    'K3: değişiklik yoksa istek ATILMAZ (istemci sabit uyarısı)',
    duzenleUyari.textContent);

  duzenleForm.elements.adSoyad.value = 'Aktif Uzman Yeni';
  duzenleForm.elements.uzmanSinifi.value = '';
  duzenleGonder(a, duzenleForm);
  await bekle(60);
  ok(guncelleSayaci() === g3 &&
    duzenleUyari.textContent === 'İSG uzmanı için uzman sınıfı (A/B/C) seçin.' &&
    duzenleForm.elements.uzmanSinifi.getAttribute('aria-invalid') === 'true' &&
    duzenleDiyalog.open === true,
    'K3: İSG uzmanında sınıf seçilmezse istemci reddeder (istek YOK)',
    duzenleUyari.textContent);

  /* ================= K4: kaydetme — YALNIZ değişen alanlar ================ */
  const listeleOnce4 = a.durum.listeleIstekleri.length;
  duzenleForm.elements.uzmanSinifi.value = 'A';
  duzenleGonder(a, duzenleForm);
  await bekle(320);
  const k4Istekleri = a.durum.guncelleIstekleri;
  const k4Istek = k4Istekleri[k4Istekleri.length - 1] || { govde: null, basliklar: {} };
  ok(guncelleSayaci() === g3 + 1 && !!k4Istek.govde &&
    Object.keys(k4Istek.govde).sort().join(',') === 'ad_soyad,hedef_user_id,uzman_sinifi' &&
    k4Istek.govde.hedef_user_id === UYE_AKTIF &&
    k4Istek.govde.ad_soyad === 'Aktif Uzman Yeni' && k4Istek.govde.uzman_sinifi === 'A' &&
    k4Istek.govde.rol === undefined && k4Istek.govde.aktif === undefined &&
    k4Istek.govde.isyeri_idleri === undefined && k4Istek.govde.osgb_id === undefined,
    'K4: gövdede YALNIZ değişen alanlar var (rol/aktif/işyeri/osgb_id GÖNDERİLMEDİ)',
    JSON.stringify(k4Istek.govde));
  ok(duzenleDiyalog.open === false && a.ISG.ui.pilotEkipDuzenle === null &&
    sonBildirim(a) === 'Üye güncellendi: Aktif Uzman Yeni.' &&
    a.durum.listeleIstekleri.length === listeleOnce4 + 1,
    'K4: başarıda diyalog kapandı, hedef bellekten silindi, bildirim çıktı ve liste tazelendi',
    sonBildirim(a) + ' | listele=' + a.durum.listeleIstekleri.length);

  /* ===== K4b: B3/A-03 — nitelikli üyede rol değişimi AÇIK ONAY ister ===== */
  ekipDugmesi(a, 'ekip-uyesi-duzenle', 2).click();
  await bekle(60);
  const rolOnayAlani = a.doc.getElementById('uyeDuzenleRolOnayAlani');
  const rolOnayKutusu = duzenleForm.elements.rolDegisimiOnay;
  ok(duzenleDiyalog.open === true &&
    a.ISG.ui.pilotEkipDuzenle.userId === UYE_PASIF &&
    a.ISG.ui.pilotEkipDuzenle.nitelik === 'isyeriHekimi' &&
    duzenleForm.elements.rol.disabled === false &&
    duzenleForm.elements.rol.value === 'yetkili' &&
    rolOnayAlani.hidden === true && rolOnayKutusu.disabled === true &&
    rolOnayKutusu.checked === false,
    'K4b: pasif hekimde rol alanı açık; onay kutusu rol değişmeden GİZLİ/PASİF',
    JSON.stringify(a.ISG.ui.pilotEkipDuzenle));

  duzenleForm.elements.rol.value = 'goruntuleyici';
  duzenleForm.elements.rol.dispatchEvent(new a.pencere.Event('change', { bubbles: true }));
  ok(rolOnayAlani.hidden === false && rolOnayKutusu.disabled === false &&
    rolOnayKutusu.checked === false && duzenleForm.elements.rol.value === 'goruntuleyici',
    'K4b: rol değiştirilince onay kutusu GÖRÜNÜR ve etkin olur (varsayılan işaretsiz)');

  const g4b = guncelleSayaci();
  duzenleGonder(a, duzenleForm);
  await bekle(80);
  ok(guncelleSayaci() === g4b && duzenleDiyalog.open === true &&
    duzenleUyari.hidden === false &&
    duzenleUyari.textContent ===
      'Bu üyenin mesleki niteliği tanımlı. Rolü değiştirmek için rol değişikliği onay kutusunu işaretleyin.' &&
    rolOnayKutusu.getAttribute('aria-invalid') === 'true',
    'K4b: onay kutusu işaretlenmeden istek ATILMAZ (istemci kapısı + aria-invalid)',
    duzenleUyari.textContent);

  rolOnayKutusu.checked = true;
  duzenleGonder(a, duzenleForm);
  await bekle(320);
  const k4bIstekleri = a.durum.guncelleIstekleri;
  const k4bIstek = k4bIstekleri[k4bIstekleri.length - 1] || { govde: null };
  ok(guncelleSayaci() === g4b + 1 && !!k4bIstek.govde &&
    Object.keys(k4bIstek.govde).sort().join(',') === 'hedef_user_id,rol,rol_degisimi_onay' &&
    k4bIstek.govde.hedef_user_id === UYE_PASIF &&
    k4bIstek.govde.rol === 'goruntuleyici' &&
    k4bIstek.govde.rol_degisimi_onay === true,
    'K4b: onaylı rol değişimi gövdesi YALNIZ rol + rol_degisimi_onay taşır',
    JSON.stringify(k4bIstek.govde));
  ok(duzenleDiyalog.open === false && a.ISG.ui.pilotEkipDuzenle === null &&
    sonBildirim(a) === 'Üye güncellendi: Pasif Hekim. Rol değişti; mesleki nitelik, ' +
      'uzman sınıfı ve belge bilgisi sıfırlandı.',
    'K4b: başarıda nitelik sıfırlaması açıkça bildirilir; hedef bellekten silinir',
    sonBildirim(a));

  /* ================= K5: hata yolları (bozuk gövde / 403 / 401) =========== */
  ekipDugmesi(a, 'ekip-uyesi-duzenle', 3).click();
  await bekle(60);
  ok(duzenleDiyalog.open === true &&
    a.ISG.ui.pilotEkipDuzenle && a.ISG.ui.pilotEkipDuzenle.userId === UYE_DUZ &&
    duzenleForm.elements.rol.disabled === false &&
    duzenleForm.elements.rol.value === 'yetkili' &&
    duzenleForm.elements.uzmanSinifi.disabled === true && sinifAlani.hidden === true &&
    a.doc.getElementById('uyeDuzenleRolOnayAlani').hidden === true &&
    duzenleForm.elements.rolDegisimiOnay.disabled === true,
    'K5: niteliksiz üyede rol alanı AÇIK, uzman sınıfı alanı kapalı/pasif, onay kutusu GİZLİ');

  const g5 = guncelleSayaci();
  const yenileSayaci = () => uclari(a.gunluk, 'grant_type=refresh_token').length;
  const yenile5 = yenileSayaci();
  const listele5 = a.durum.listeleIstekleri.length;
  a.durum.guncelleGovde = { tamam: false, kod: 'kayit_yapilamadi', mesaj: 'gizli sunucu mesaji' };
  duzenleForm.elements.adSoyad.value = 'Duz Yetkili 2';
  duzenleGonder(a, duzenleForm);
  await bekle(140);
  ok(guncelleSayaci() === g5 + 1 && duzenleUyari.textContent ===
      'Bulut isteğinde beklenmeyen bir hata oluştu; hiçbir veri yazılmadı.' &&
    duzenleUyari.textContent.indexOf('gizli') < 0 &&
    duzenleDiyalog.open === true && !!a.ISG.ui.pilotEkipDuzenle &&
    a.doc.getElementById('uyeDuzenleGonder').disabled === false,
    'K5: bozuk yanıt (tamam != true) fail-closed sabit metinle kapandı; diyalog açık kaldı',
    duzenleUyari.textContent);

  a.durum.guncelleGovde = gecerliGuncelleGovde();
  a.durum.guncelleDurum = 403;
  duzenleForm.elements.adSoyad.value = 'Duz Yetkili 3';
  duzenleGonder(a, duzenleForm);
  await bekle(160);
  ok(guncelleSayaci() === g5 + 2 && yenileSayaci() === yenile5 &&
    duzenleUyari.textContent ===
      'Sunucu bu hesabın ortak kayda yazmasına izin vermiyor (HTTP 403). ' +
      'Değişiklikler yalnızca bu cihazda tutuluyor.' &&
    duzenleUyari.textContent.indexOf('gizli') < 0 &&
    duzenleDiyalog.open === true && a.durum.listeleIstekleri.length === listele5,
    'K5: 403 → TEK istek (token yenileme yok), sabit “izin vermiyor” metni, tazeleme yok',
    duzenleUyari.textContent);

  a.durum.guncelleDurum = 401;
  duzenleForm.elements.adSoyad.value = 'Duz Yetkili 4';
  duzenleGonder(a, duzenleForm);
  await bekle(320);
  ok(guncelleSayaci() === g5 + 4 && yenileSayaci() === yenile5 + 1 &&
    duzenleUyari.textContent ===
      'Ortak kayda erişmek için oturum açın; veriler yalnızca bu cihazda tutuluyor.' &&
    duzenleUyari.textContent.indexOf('gizli') < 0 &&
    duzenleDiyalog.open === true && a.durum.listeleIstekleri.length === listele5,
    'K5: 401 → tek token yenileme + tek yeniden deneme (döngü YOK), sabit oturum metni',
    duzenleUyari.textContent + ' | istek=' + (guncelleSayaci() - g5) +
      ' yenile=' + (yenileSayaci() - yenile5));
  a.durum.guncelleDurum = 200;
  a.durum.guncelleGovde = gecerliGuncelleGovde();

  /* ================= K6: kapatma + yönetim rolü / geçersiz sıra kapısı ==== */
  const kapatDugmesi = duzenleDiyalog.querySelector('[data-kapat]');
  ok(!!kapatDugmesi, 'K6: düzenleme diyaloğunda [data-kapat] düğmesi var');
  kapatDugmesi.click();
  ok(duzenleDiyalog.open === false && a.ISG.ui.pilotEkipDuzenle === null,
    'K6: [data-kapat] diyaloğu kapattı ve bellekteki hedefi TEMİZLEDİ');

  const g6 = guncelleSayaci();
  const onayDiyalog = a.doc.getElementById('onayDiyalog');
  ok(!ekipDugmesi(a, 'ekip-uyesi-duzenle', 1) && !ekipDugmesi(a, 'ekip-uyesi-durum', 1),
    'K6: yönetim rolü satırında düğme YOK (çizim kapısı)');
  sahteSatirDugmesi(a, 'ekip-uyesi-duzenle', 1);
  await bekle(40);
  ok(sonBildirim(a) === 'Yönetim rolündeki hesaplar bu ekrandan düzenlenemez.' &&
    duzenleDiyalog.open === false && a.ISG.ui.pilotEkipDuzenle === null &&
    guncelleSayaci() === g6,
    'K6: yönetim rolü satırı için düzenleme istemcide reddedildi (istek YOK)',
    sonBildirim(a));
  sahteSatirDugmesi(a, 'ekip-uyesi-durum', 1);
  await bekle(40);
  ok(sonBildirim(a) === 'Yönetim rolündeki hesapların durumu bu ekrandan değiştirilemez.' &&
    onayDiyalog.open === false && guncelleSayaci() === g6,
    'K6: yönetim rolü satırında durum değişikliği istemcide reddedildi (onay/istek YOK)',
    sonBildirim(a));
  sahteSatirDugmesi(a, 'ekip-uyesi-duzenle', 99);
  await bekle(40);
  const gecersizSiraDuzenle = sonBildirim(a);
  sahteSatirDugmesi(a, 'ekip-uyesi-durum', 99);
  await bekle(40);
  ok(gecersizSiraDuzenle === 'Üye bulunamadı; listeyi yenileyin.' &&
    sonBildirim(a) === 'Üye bulunamadı; listeyi yenileyin.' &&
    duzenleDiyalog.open === false && onayDiyalog.open === false &&
    guncelleSayaci() === g6,
    'K6: geçersiz satır sırasında da istek ATILMAZ (sabit “listeyi yenileyin” uyarısı)');

  /* ================= K7: durum düğmesi (Pasife al / Aktif et) ============= */
  const listele7 = a.durum.listeleIstekleri.length;
  ekipDugmesi(a, 'ekip-uyesi-durum', 3).click();
  await bekle(60);
  const onayBaslik = a.doc.getElementById('onayBaslik');
  const onayMetin = a.doc.getElementById('onayMetin');
  const onayEvet = a.doc.getElementById('onayEvet');
  ok(onayDiyalog.open === true && duzMetin(onayBaslik) === 'Üye pasife alınsın mı?' &&
    duzMetin(onayEvet) === 'Pasife al' &&
    /Duz Yetkili/.test(duzMetin(onayMetin)) &&
    /OSGB üyeliği pasif olacak/.test(duzMetin(onayMetin)) &&
    /denetim izine yazılır/.test(duzMetin(onayMetin)) &&
    guncelleSayaci() === g6,
    'K7: onay istenir (başlık + düğme metni + denetim izi bilgisi); onaydan önce istek YOK',
    duzMetin(onayBaslik) + ' / ' + duzMetin(onayEvet));
  onayEvet.click();
  await bekle(280);
  const k7Istekleri = a.durum.guncelleIstekleri;
  const k7Istek = k7Istekleri[k7Istekleri.length - 1] || { govde: null };
  ok(guncelleSayaci() === g6 + 1 && !!k7Istek.govde &&
    Object.keys(k7Istek.govde).sort().join(',') === 'aktif,hedef_user_id' &&
    k7Istek.govde.hedef_user_id === UYE_DUZ && k7Istek.govde.aktif === false &&
    sonBildirim(a) === 'Duz Yetkili pasife alındı.' &&
    a.durum.listeleIstekleri.length === listele7 + 1 && onayDiyalog.open === false,
    'K7: onaydan sonra YALNIZ `aktif:false` gönderildi; bildirim çıktı ve liste tazelendi',
    JSON.stringify(k7Istek.govde) + ' | ' + sonBildirim(a));

  ekipDugmesi(a, 'ekip-uyesi-durum', 2).click();
  await bekle(60);
  ok(onayDiyalog.open === true &&
    duzMetin(onayBaslik) === 'Üye yeniden etkinleştirilsin mi?' &&
    duzMetin(onayEvet) === 'Aktif et' &&
    /Pasif Hekim/.test(duzMetin(onayMetin)) &&
    /yeniden etkin olacak/.test(duzMetin(onayMetin)),
    'K7: pasif üyede onay başlığı/metni “yeniden etkinleştirilsin mi?” olur',
    duzMetin(onayBaslik) + ' / ' + duzMetin(onayEvet));
  onayEvet.click();
  await bekle(280);
  const k7bIstekleri = a.durum.guncelleIstekleri;
  const k7bIstek = k7bIstekleri[k7bIstekleri.length - 1] || { govde: null };
  ok(guncelleSayaci() === g6 + 2 && !!k7bIstek.govde &&
    Object.keys(k7bIstek.govde).sort().join(',') === 'aktif,hedef_user_id' &&
    k7bIstek.govde.hedef_user_id === UYE_PASIF && k7bIstek.govde.aktif === true &&
    sonBildirim(a) === 'Pasif Hekim etkinleştirildi.' &&
    a.durum.listeleIstekleri.length === listele7 + 2,
    'K7: yeniden etkinleştirme `aktif:true` ile gönderildi; bildirim + tazeleme',
    JSON.stringify(k7bIstek.govde) + ' | ' + sonBildirim(a));

  a.durum.guncelleDurum = 500;
  ekipDugmesi(a, 'ekip-uyesi-durum', 3).click();
  await bekle(60);
  onayEvet.click();
  await bekle(220);
  ok(guncelleSayaci() === g6 + 3 &&
    sonBildirim(a) === 'Bulut isteği reddedildi (HTTP 500); hiçbir veri yazılmadı.' &&
    a.durum.listeleIstekleri.length === listele7 + 2,
    'K7: sunucu hatasında sabit metinli hata bildirimi; liste tazelenmez',
    sonBildirim(a));
  a.durum.guncelleDurum = 200;

  /* ================= K8: pilot dışı modda dar kapı KAPALI ================= */
  const b = pencereKur({ kimlik: null });
  b.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: AUTH_UID, eposta: 'mudur@test.local', adSoyad: 'Pilot Müdür',
    rol: 'osgbMuduru', osgbId: OSGB_UUID
  });
  b.ISG.yetki.oturumAc(b.ISG.depo.kullaniciEpostaBul('mudur@test.local'));
  b.ISG.uygulama.girisSonrasi();
  await bekle(200);
  b.pencere.location.hash = '#ekip';
  b.ISG.uygulama.ciz();
  await bekle(200);
  const bHtml = String((b.doc.getElementById('gorunum') || {}).innerHTML || '');
  ok(b.ISG.bulut.pilot.modu() === false && b.ISG.yetki.ekipKapisi() === false &&
    /Erişim yok/.test(bHtml) &&
    !b.doc.querySelector('[data-islem="ekip-uyesi-duzenle"]') &&
    !b.doc.querySelector('[data-islem="ekip-uyesi-durum"]') &&
    uclari(b.gunluk, '/functions/v1/').length === 0,
    'K8: pilot dışı modda #ekip kapalı, işlem düğmesi yok, Edge Function isteği ATILMADI',
    bHtml.slice(0, 120));
  sahteSatirDugmesi(b, 'ekip-uyesi-duzenle', 0);
  await bekle(40);
  const bDuzenleUyari = sonBildirim(b);
  sahteSatirDugmesi(b, 'ekip-uyesi-durum', 0);
  await bekle(40);
  ok(bDuzenleUyari === 'Üye düzenleme yalnız pilot modda ve yetkili hesaplarla kullanılabilir.' &&
    sonBildirim(b) === 'Üye durumu yalnız pilot modda ve yetkili hesaplarla değiştirilebilir.' &&
    b.doc.getElementById('uyeDuzenleDiyalog').open === false &&
    b.doc.getElementById('onayDiyalog').open === false &&
    b.ISG.ui.pilotEkipDuzenle === null &&
    uclari(b.gunluk, '/functions/v1/').length === 0,
    'K8: işleyiciler sabit uyarıyla reddetti (diyalog/onay açılmadı, istek YOK)',
    bDuzenleUyari + ' | ' + sonBildirim(b));
  const bHata = await hataYakala(() => b.ISG.bulut.pilot.ekipUyeGuncelle({
    hedefUserId: UYE_DUZ, aktif: false
  }));
  ok(!!bHata && bHata.tur === 'pilot_yok' &&
    uclari(b.gunluk, '/functions/v1/').length === 0,
    'K8: pilot dışı modda ekipUyeGuncelle istek ATMAZ (pilot_yok)', bHata && bHata.tur);

  /* ================= K9: kaynak taraması ================================== */
  /* Yorumlar ayıklanır: tarama GERÇEK KOD üzerinde yapılır. */
  function yorumsuz(metin) {
    return String(metin)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  }
  const bulutKaynak = dosyaOku('assets/js/bulut.js');
  const uygulamaKaynak = dosyaOku('assets/js/uygulama.js');
  const yetkiKaynak = dosyaOku('assets/js/yetki.js');
  const sayfalarKaynak = dosyaOku('assets/js/sayfalar-rapor.js');
  const musteriKod = yorumsuz([bulutKaynak, uygulamaKaynak, yetkiKaynak, sayfalarKaynak].join('\n'));
  ok(!/service_role|SERVICE_ROLE/i.test(musteriKod),
    'K9: istemci KODUNDA service_role anahtarı YOK');
  ok(!/functions\/v1/i.test(yorumsuz(yetkiKaynak)) &&
    !/functions\/v1/i.test(yorumsuz(sayfalarKaynak)) &&
    !/functions\/v1/i.test(yorumsuz(uygulamaKaynak)),
    'K9: Edge Function adresi yalnız bulut.js’teki sabit yolda');
  ok(/var PILOT_EKIP_GUNCELLE_YOLU = '\/functions\/v1\/ekip-uye-guncelle';/.test(bulutKaynak) &&
    /if \(metin === PILOT_EKIP_GUNCELLE_YOLU\) \{ return true; \}/.test(bulutKaynak) &&
    /return pilotIstekYenilemeli\(PILOT_EKIP_GUNCELLE_YOLU, \{/.test(bulutKaynak) &&
    /ekipUyeGuncelle: pilotEkipUyeGuncelle/.test(bulutKaynak),
    'K9: bulut.js uç yolunu beyaz listeye TAM EŞLEŞMEYLE ekledi ve mevcut tek HTTP kapısını kullanıyor');
  const govdeBlok = yorumsuz(bulutKaynak.slice(
    bulutKaynak.indexOf('function pilotEkipGuncelleGovde'),
    bulutKaynak.indexOf('function pilotEkipUyeGuncelle(')));
  ok(govdeBlok.length > 100 && /hedef_user_id: hedef/.test(govdeBlok) &&
    /paket\.ad_soyad = adSoyad;/.test(govdeBlok) && /paket\.rol = rol;/.test(govdeBlok) &&
    /paket\.uzman_sinifi = sinif;/.test(govdeBlok) && /paket\.aktif = govde\.aktif;/.test(govdeBlok) &&
    /paket\.isyeri_idleri = isyeriIds;/.test(govdeBlok) &&
    !/eposta|nitelik|belge_bitis|gecici_sifre|osgb_id/i.test(govdeBlok),
    'K9: istemci güncelleme gövdesi YALNIZ altı alandan kurulur (e-posta/parola/nitelik/osgb_id yok)');
  ok(/if \(alanSayisi < 1\) \{ return null; \}/.test(govdeBlok) &&
    /if \(!PILOT_UUID_DESENI\.test\(hedef\)\) \{ return null; \}/.test(govdeBlok),
    'K9: hedef uuid ve “en az bir değişiklik” istemcide de zorunlu (boş paket istek ATMAZ)');
  ok(/data-islem="ekip-uyesi-duzenle"/.test(sayfalarKaynak) &&
    /data-islem="ekip-uyesi-durum"/.test(sayfalarKaynak) &&
    /data-ekip-sira=/.test(sayfalarKaynak) &&
    !/uye\.userId/.test(sayfalarKaynak) && !/uye\.user_id/.test(sayfalarKaynak),
    'K9: satır düğmeleri yalnız sıra taşır; sayfalar-rapor.js user_id/userId alanını HİÇ okumaz');
  ok(/formuBagla\('uyeDuzenleForm', uyeDuzenleKaydet\);/.test(uygulamaKaynak) &&
    /if \(kapanan && kapanan\.id === 'uyeDuzenleDiyalog'\) \{ UI\.pilotEkipDuzenle = null; \}/.test(uygulamaKaynak) &&
    /case 'ekip-uyesi-duzenle':/.test(uygulamaKaynak) &&
    /case 'ekip-uyesi-durum':/.test(uygulamaKaynak) &&
    /typeof pilot\.ekipUyeGuncelle !== 'function'/.test(uygulamaKaynak) &&
    /B\.bildir\('Üye güncellendi: ' \+ adSoyad \+ '\.'/.test(uygulamaKaynak) &&
    /Rol değişti; mesleki nitelik, uzman sınıfı ve belge bilgisi sıfırlandı/.test(uygulamaKaynak),
    'K9: uygulama.js düzenleme formunu, satır işlemlerini ve güncelleme kapısını bağladı');

  const indexTs = dosyaOku('supabase/functions/ekip-uye-guncelle/index.ts');
  const dogrulamaTs = dosyaOku('supabase/functions/ekip-uye-guncelle/dogrulama.ts');
  ok(indexTs.indexOf("from './dogrulama.ts'") > 0 &&
    indexTs.indexOf("Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')") > 0 &&
    indexTs.indexOf("Deno.env.get('SUPABASE_ANON_KEY')") < 0 &&
    (indexTs.match(/createClient\(/g) || []).length === 1,
    'K9: Edge Function saf kuralları dogrulama.ts’ten alır; TEK service_role istemcisi, anon anahtar YOK');
  ok(indexTs.indexOf('admin.auth.getUser(jwt)') > 0 &&
    /if \(!jwt \|\| jwt\.length < 20\) \{ return hataCevabi\('yetki_yok'/.test(indexTs) &&
    /rol_yok: \{ durum: 403/.test(indexTs) && /osgb_yok: \{ durum: 403/.test(indexTs) &&
    /kapsam_disi: \{ durum: 403/.test(indexTs) && /rol_secilemez: \{ durum: 403/.test(indexTs) &&
    /hedef_kilitli: \{ durum: 403/.test(indexTs) && /kendi_kayit: \{ durum: 403/.test(indexTs) &&
    /rol_degisimi_onay_gerekli: \{ durum: 409/.test(indexTs) &&
    /uye_yok: \{ durum: 404/.test(indexTs) && /degisiklik_yok: \{ durum: 400/.test(indexTs) &&
    /gecersiz_sinif: \{ durum: 400/.test(indexTs) && /yontem_yok: \{ durum: 405/.test(indexTs),
    'K9: JWT yoksa/geçersizse 401; hata tablosu sabit kodlarla (403/404/400/405) tanımlı');
  ok(indexTs.indexOf(".from('isg_uyelik')") > 0 && indexTs.indexOf(".from('isg_uyelik_isyeri')") > 0 &&
    indexTs.indexOf(".from('isg_isyeri')") > 0 && indexTs.indexOf(".from('isg_osgb')") > 0 &&
    indexTs.indexOf(".from('isg_denetim_iz')") > 0 &&
    indexTs.indexOf(".select('user_id, osgb_id, rol, aktif')") > 0 &&
    indexTs.indexOf(".select('user_id, osgb_id, rol, nitelik, uzman_sinifi, belge_bitis, aktif')") > 0 &&
    indexTs.indexOf('cagiranKapisi(') > 0 &&
    indexTs.indexOf('hedefOsgbBelirle(kapi.rol, kapi.osgbId, istekGovdesi.osgb_id)') > 0 &&
    indexTs.indexOf('uyeGuncellemeDogrula(govde)') > 0 &&
    indexTs.indexOf('hedefKorumasi(kullanici.id, kapi.rol, hedefSatir, istek)') > 0 &&
    indexTs.indexOf('etkinDegisiklikler(hedefSatir, istek)') > 0 &&
    indexTs.indexOf('isyeriKapsamiDogrula(istek.isyeriIds, isyeriSatirlari, hedef.osgbId)') > 0 &&
    indexTs.indexOf('atamaFarki(mevcutAtamalar, istek.isyeriIds, osgbIsyeriIdleri)') > 0,
    'K9: tablo okumaları ve saf katman kapıları index.ts’te bağlı (sıra: kapı → hedef → doğrulama → koruma)');
  ok(/if \(!osgbSatiri \|\| osgbSatiri\.aktif !== true\) \{ return hataCevabi\('osgb_yok'/.test(indexTs),
    'K9: pasif/uydurma OSGB index.ts’te aktiflik denetiminden geçer (osgb_yok → 403)');
  ok(/\.eq\('user_id', istek\.hedefUserId\)\s*\.eq\('osgb_id', hedef\.osgbId\)\s*\.limit\(1\)/.test(indexTs) &&
    /if \(!hedefSatir\) \{ return hataCevabi\('uye_yok'/.test(indexTs),
    'K9: hedef üye YALNIZ (user_id + osgb_id) ile bulunur; satır yoksa 404 uye_yok (çapraz OSGB görünmez)');
  ok(/if \(!degisenAlanlar\.length && !isyeriDegisecek\) \{\s*return hataCevabi\('degisiklik_yok'/.test(indexTs),
    'K9: gerçek değişiklik yoksa yazma yapılmaz (degisiklik_yok → 400)');
  ok(/from\('isg_uyelik'\)\.update\(yama\)\s*\.eq\('user_id', istek\.hedefUserId\)\.eq\('osgb_id', hedef\.osgbId\)/.test(indexTs) &&
    indexTs.indexOf(".in('isyeri_id', fark.kaldirilacak)") > 0 &&
    indexTs.indexOf('.insert(yeniAtamalar)') > 0 &&
    indexTs.indexOf(".in('isyeri_id', fark.kaldirilacak)") < indexTs.indexOf('.insert(yeniAtamalar)'),
    'K9: üyelik güncellemesi ÇİFT eşitlikli (user_id + osgb_id); atamalarda önce SİLME sonra EKLEME');
  const geriAlCagrisi = (indexTs.match(/await geriAl\(admin, istek\.hedefUserId, hedef\.osgbId, geriAlim\);/g) || []).length;
  ok(/async function geriAl\(/.test(indexTs) && geriAlCagrisi >= 5 &&
    indexTs.indexOf("in('isyeri_id', durum.eklenenAtamaIdleri)") > 0 &&
    indexTs.indexOf('insert(durum.silinenAtamalar)') > 0 &&
    indexTs.indexOf('user_metadata: durum.metaOnceki') > 0,
    'K9: her yazma adımı düşerse geriAl() ters sırayla geri alır (eklenen/silinen atama + üyelik + meta)',
    geriAlCagrisi + ' çağrı');
  ok(/izEkleme = await admin\.from\('isg_denetim_iz'\)\s*\.insert\(denetimKaydi\(kullanici\.id, degisenAlanlar, isyeriDegisecek, yeniAktif\)\)/.test(indexTs),
    'K9: denetim izi (isg_denetim_iz) PII’siz denetimKaydi() ile yazılır');

  const yanitBlok = indexTs.slice(indexTs.lastIndexOf('return cevap({'));
  ok(yanitBlok.indexOf('tamam: true') > 0 && /rol: yeniRol/.test(yanitBlok) &&
    /uzman_sinifi: yeniSinif/.test(yanitBlok) && /aktif: yeniAktif/.test(yanitBlok) &&
    /isyeri_sayisi: istek\.isyeriIds !== null \? istek\.isyeriIds\.length : null/.test(yanitBlok) &&
    /degisen: degisenAlanlar\.concat/.test(yanitBlok) &&
    !/user_id|eposta|e-posta|token|password/i.test(yanitBlok),
    'K9: 200 yanıtı yalnız rol/sınıf/aktif/işyeri sayısı + değişen alanlar döner (user_id/e-posta/token YOK)');
  ok(!/console\.(log|info|warn)\(/.test(yorumsuz(indexTs)) &&
    !/console\.error\([^)]*(jwt|token|eposta|email|ad_soyad)/i.test(yorumsuz(indexTs)) &&
    indexTs.indexOf('access_token') < 0,
    'K9: Edge Function token/PII loglamaz, oturum alanına dokunmaz');
  ok(/Cache-Control': 'no-store'/.test(indexTs) &&
    /if \(req\.method !== 'POST'\) \{ return hataCevabi\('yontem_yok'/.test(indexTs) &&
    /if \(originBaslik && !izinliOrigin\) \{/.test(indexTs) && /kod: 'origin_yok'/.test(indexTs),
    'K9: yalnız POST + Cache-Control: no-store; izinli olmayan origin 403 (CORS başlığı da verilmez)');
  ok(!/'Access-Control-Allow-Origin':\s*'\*'/.test(dogrulamaTs) &&
    !/'Access-Control-Allow-Origin':\s*"\*"/.test(dogrulamaTs) &&
    !/Access-Control-Allow-Credentials/.test(yorumsuz(dogrulamaTs)) &&
    !/eyJ|Bearer\s+eyJ|supabase\.co/i.test(dogrulamaTs) &&
    !/fetch\(/.test(dogrulamaTs) && !/^\s*import\s/m.test(dogrulamaTs),
    'K9: dogrulama.ts sıfır import/ağ taşır, gömülü anahtar/adres yok; CORS’ta joker/credentials YOK');
  const headers = dosyaOku('_headers');
  ok(/connect-src 'self' https:\/\/\*\.supabase\.co/.test(headers),
    'K9: _headers CSP connect-src Edge Function adresini kapsıyor');

  const diyalogBlok = indexMetni.slice(indexMetni.indexOf('id="uyeDuzenleDiyalog"'));
  const diyalogSonu = diyalogBlok.indexOf('</dialog>');
  const duzenleHtml = diyalogSonu > 0 ? diyalogBlok.slice(0, diyalogSonu) : diyalogBlok;
  ok(indexMetni.indexOf('id="uyeDuzenleDiyalog"') > 0 &&
    /id="uyeDuzenleForm"/.test(duzenleHtml) && /novalidate/.test(duzenleHtml) &&
    /id="uyeDuzenleAdSoyad"/.test(duzenleHtml) && /name="rol"/.test(duzenleHtml) &&
    /id="uyeDuzenleSinifAlani"/.test(duzenleHtml) && /name="uzmanSinifi"/.test(duzenleHtml) &&
    /id="uyeDuzenleUyari"/.test(duzenleHtml) && /role="alert"/.test(duzenleHtml) &&
    /id="uyeDuzenleGonder"/.test(duzenleHtml) &&
    (duzenleHtml.match(/data-kapat/g) || []).length >= 2,
    'K9: #uyeDuzenleDiyalog formu anlamsal alanlarla (ad soyad, rol, uzman sınıfı, onay kutusu, uyarı) ve iki kapatma düğmesiyle tanımlı');
  ok(/id="uyeDuzenleRolOnayAlani"/.test(duzenleHtml) &&
    /name="rolDegisimiOnay"/.test(duzenleHtml) && /id="uyeDuzenleRolOnay"/.test(duzenleHtml) &&
    /aria-describedby="uyeDuzenleRolOnayIpucu"/.test(duzenleHtml) &&
    /id="uyeDuzenleRolOnayIpucu"/.test(duzenleHtml) &&
    /<label[^>]*>\s*<input type="checkbox" name="rolDegisimiOnay"/.test(duzenleHtml) &&
    !/rol_degistirilemez/.test(duzenleHtml) && !/değiştirilemez/.test(duzenleHtml),
    'K9: B3/A-03 onay kutusu etiket içinde (label) + açıklamasıyla (aria-describedby) tanımlı; eski “rol değiştirilemez” metni kaldırıldı');

  /* B3 / A-03: sunucu + istemci onay akışının kaynak bağları. */
  ok(indexTs.indexOf('rolDegisimiSifirlamasi(hedefSatir, istek)') > 0 &&
    /if \(rolSifirlamasi\) \{\s*yama\.nitelik = rolSifirlamasi\.nitelik;/.test(indexTs) &&
    /yama\.belge_bitis = rolSifirlamasi\.belge_bitis;/.test(indexTs) &&
    /if \(rolDegisiyor \|\| sinifDegisiyor \|\| aktifDegisiyor \|\| rolSifirlamasi\)/.test(indexTs) &&
    /if \(rolSifirlamasi\) \{ degisenAlanlar\.push\('nitelik'\); \}/.test(indexTs) &&
    /if \(adDegisiyor \|\| rolSifirlamasi\) \{/.test(indexTs) &&
    /const etiketNitelik = rolSifirlamasi \? null : hedefNitelik;/.test(indexTs),
    'K9: onaylı rol değişimi nitelik türevi alanları sıfırlar; denetim izi ve gorev etiketi tazelenir');
  ok(/nitelik: onceki\.nitelik/.test(indexTs) && /belge_bitis: onceki\.belge_bitis/.test(indexTs) &&
    /nitelik: hedefNitelik,/.test(indexTs) &&
    /belge_bitis: hedefSatir\.belge_bitis \? String\(hedefSatir\.belge_bitis\) : null/.test(indexTs),
    'K9: geriAl() sıfırlanan nitelik/belge_bitis alanlarını da geri yazar (atomiklik korunur)');
  ok(/if \(govde\.rolDegisimiOnay === true\) \{\s*paket\.rol_degisimi_onay = true;/.test(govdeBlok) &&
    !/rolDegisimiOnay[\s\S]{0,80}alanSayisi \+= 1/.test(govdeBlok),
    'K9: istemci onay bayrağını YALNIZ `true` iken gönderir; bayrak tek başına istek üretmez');
  ok(/function uyeDuzenleRolOnayiGerekliMi/.test(uygulamaKaynak) &&
    /function uyeDuzenleRolOnayAlaniniGuncelle/.test(uygulamaKaynak) &&
    /form\.elements\.rolDegisimiOnay/.test(uygulamaKaynak) &&
    /govde\.rolDegisimiOnay = true;/.test(uygulamaKaynak) &&
    /elements\.rol\.addEventListener\('change'/.test(uygulamaKaynak) &&
    /form\.elements\.rol\.disabled = false;/.test(uygulamaKaynak),
    'K9: #uyeDuzenleDiyalog rol değişiminde onay kutusunu açar ve bayrağı gövdeye ekler (rol alanı kilitli değil)');

  hepsiniKapat();
  console.log('SONUC: ' + (process.exitCode ? 'FAIL' : 'PASS'));
})();
















