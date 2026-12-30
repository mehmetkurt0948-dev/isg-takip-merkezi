/* İSG Takip Merkezi — FAZ-4.3 · OSGB bazlı ekip yönetimi testi
   (`ekip-uye-listele` Edge Function + `#ekip` üye listesi)

   Ağsız/mocked: sahte Supabase GoTrue/PostgREST + sahte Edge Function ucu.
   Canlı ağa HİÇ istek gitmez; bütün kimlikler sentetiktir.

   Kanıtlanan davranışlar:
     S1) Edge Function saf katmanı (`supabase/functions/ekip-uye-listele/
         dogrulama.ts`) NODE'DA AYNI dosyadan çalıştırılır (tip soyma):
         · çağıran kapısı: aktif üyelik + rol ∈ {osgbMuduru, sistemYoneticisi};
           yetkili/goruntuleyici/pasif üyelik → ret (rol_yok).
         · osgbMuduru gövdesindeki `osgb_id` YOK SAYILIR (hedef daima kendi
           OSGB'si); sistemYoneticisi gövdeden verir, geçersiz/uydurma uuid
           → `osgb_yok` (403).
         · BAŞKA OSGB'nin üyesi, işyeri adı ve ataması listeye GİRMEZ.
         · Kişi bilgisi beyaz listeden çözülür: parola özeti / token / oturum
           / `identities` yanıta ve özete HİÇ girmez.
         · CORS: yalnız üretim sitesi + localhost; joker `*` YOK.
         · Denetim kaydı: modul='ekip', tur='uye_listele', özet PII'siz.
     K1) OSGB Müdürü `#ekip` ekranı: liste `POST /functions/v1/ekip-uye-listele`
         ucundan gelir (Bearer + apikey; gövde BOŞ — `osgb_id` gönderilmez).
         Tablo 6 sütundur: Üye (ad soyad + e-posta + rol/nitelik/sınıf + belge
         bitişi), Durum, İşyeri erişimi, Etkin görevlendirme, Erişim verilen
         işyerleri, İlk / Son giriş. `user_id` DOM'a ve `localStorage`'a YAZILMAZ.
     K2) Uç yayında değilse (HTTP 404) GÜVENLİ GERİ DÜŞÜŞ: ham tablo okuması
         (`isg_uyelik` + atamalar + işyerleri) çalışır, ekran bilgi notu çizer
         (`role="alert"` DEĞİL), ad/e-posta/giriş alanları boş kalır.
     K3) Sunucu kararı (403) geri düşüşe YOL AÇMAZ: ham tablo okuması ATILMAZ;
         `role="alert"` + `Yenile` düğmesi çizilir, sunucunun message/hint
         alanı ekrana TAŞINMAZ.
     K4) Gövde beklenen biçimde değilse (uyeler dizisi yok) okuma REDDEDİLİR
         (fail-closed): "boş ekip" denmez, hata durumu + `Yenile` çizilir.
     K5) Sistem Yöneticisi seçili OSGB bağlamını gövdede `osgb_id` olarak
         gönderir; bağlam yoksa oturumdaki OSGB kimliği kullanılır.
     K6) Kaynak taraması: istemcide `service_role` yok; Edge Function adresi
         yalnız bulut.js'teki sabit yolda; CORS'ta joker origin yok; index.ts
         `isg_osgb` aktiflik denetimi + `isg_denetim_iz` yazımı içerir; JWT
         yoksa 401.

   Çalıştırma: node test/p42_ekip_uye_listele_test.js
   (Node ≥ 22.22: `.ts` dosyası tip soyma ile doğrudan import edilir; Node'un
   "MODULE_TYPELESS_PACKAGE_JSON" uyarısı bilgilendirmedir, hata değildir.) */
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
const UYE_PASIF = '33333333-3333-4333-8333-333333333333';
const YABANCI_UYE = '44444444-4444-4444-8444-444444444444';
const OSGB_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BASKA_OSGB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ISYERI_UUID = '55555555-5555-4555-8555-555555555555';
const IKINCI_ISYERI = '66666666-6666-4666-8666-666666666666';
const YABANCI_ISYERI = '77777777-7777-4777-8777-777777777777';
const TOKEN = 'tok-p42-A';
const REFRESH = 'refresh-p42-A1';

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
    /* Geri düşüş (ham tablo okuması) yanıtları: PII TAŞIMAZ. */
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
    listeleIstekleri: []
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    let govde = null;
    try { govde = (istek && istek.body) ? JSON.parse(istek.body) : null; } catch (hata) { govde = null; }
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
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
      /* Ekip listesi (geri düşüş) okuması kendi OSGB'sine süzer
         (`osgb_id=eq.`); giriş akışındaki üyelik okuması `user_id=eq.` taşır. */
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

function zenginGovde() {
  return {
    tamam: true,
    uye_sayisi: 2,
    uyeler: [
      {
        user_id: UYE_AKTIF, ad_soyad: 'Aktif Uzman', eposta: 'aktif.uzman@ornek.invalid',
        ilk_giris: '2025-03-04T10:20:30.000Z', son_giris: '2026-12-01T08:00:00.000Z',
        rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'B', belge_bitis: null,
        aktif: true, isyeri_sayisi: 2, gorevlendirme_sayisi: 1,
        isyerleri: ['Pilot İşyeri', 'İkinci İşyeri']
      },
      {
        user_id: UYE_PASIF, ad_soyad: 'Pasif Hekim', eposta: 'pasif.hekim@ornek.invalid',
        ilk_giris: '2025-05-06T00:00:00.000Z', son_giris: '',
        rol: 'yetkili', nitelik: 'isyeriHekimi', uzman_sinifi: null, belge_bitis: '2030-06-30',
        aktif: false, isyeri_sayisi: 1, gorevlendirme_sayisi: 0,
        isyerleri: ['Pilot İşyeri']
      }
    ]
  };
}

(async function main() {
  /* ================= S1: Edge Function saf katmanı ======================== */
  const dogrulama = await import(pathToFileURL(
    path.join(KOK, 'supabase/functions/ekip-uye-listele/dogrulama.ts')).href);
  ok(typeof dogrulama.cagiranKapisi === 'function' &&
    typeof dogrulama.hedefOsgbBelirle === 'function' &&
    typeof dogrulama.uyeleriBirlestir === 'function' &&
    typeof dogrulama.kullaniciOzeti === 'function' &&
    typeof dogrulama.corsOriginIzinli === 'function' &&
    typeof dogrulama.denetimKaydi === 'function',
    'S1: dogrulama.ts Node tip-soyma ile yüklendi (aynı kaynak, kopya yok)');

  /* S1a) Çağıran kapısı: fail-closed. */
  const kapiMudur = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true }], AUTH_UID);
  ok(kapiMudur.izinli === true && kapiMudur.rol === 'osgbMuduru' && kapiMudur.osgbId === OSGB_UUID,
    'S1a: aktif osgbMuduru üyeliği kapıyı açar (kendi osgb_id)', JSON.stringify(kapiMudur));
  const kapiSistem = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi', aktif: true }], AUTH_UID);
  ok(kapiSistem.izinli === true && kapiSistem.rol === 'sistemYoneticisi',
    'S1a: aktif sistemYoneticisi kapıyı açar', JSON.stringify(kapiSistem));
  const kapiYetkili = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'yetkili', aktif: true }], AUTH_UID);
  ok(kapiYetkili.izinli === false && kapiYetkili.kod === 'rol_yok',
    'S1a: yetkisiz rol (yetkili) REDDEDİLİR (rol_yok → 403)', JSON.stringify(kapiYetkili));
  const kapiGoruntuleyici = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'goruntuleyici', aktif: true }], AUTH_UID);
  ok(kapiGoruntuleyici.izinli === false && kapiGoruntuleyici.kod === 'rol_yok',
    'S1a: görüntüleyici rolü REDDEDİLİR (rol_yok → 403)');
  const kapiPasif = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: false }], AUTH_UID);
  ok(kapiPasif.izinli === false && kapiPasif.kod === 'rol_yok',
    'S1a: pasif üyelik kapıyı AÇMAZ (fail-closed)');
  const kapiBaskaKullanici = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true }], YABANCI_UYE);
  ok(kapiBaskaKullanici.izinli === false,
    'S1a: başka kullanıcının üyelik satırı kapıyı açmaz');
  const kapiBozukOsgb = dogrulama.cagiranKapisi(
    [{ user_id: AUTH_UID, osgb_id: 'uuid-degil', rol: 'osgbMuduru', aktif: true }], AUTH_UID);
  ok(kapiBozukOsgb.izinli === false && kapiBozukOsgb.kod === 'osgb_yok',
    'S1a: osgb_id geçersizse osgbMuduru reddedilir (osgb_yok)');

  /* S1b) Hedef OSGB: osgbMuduru için GÖVDEDEKİ DEĞER YOK SAYILIR. */
  const hedefMudur = dogrulama.hedefOsgbBelirle('osgbMuduru', OSGB_UUID, BASKA_OSGB);
  ok(hedefMudur.kod === '' && hedefMudur.osgbId === OSGB_UUID,
    'S1b: osgbMuduru gövdede başka OSGB gönderse de hedef DAİMA kendi OSGB’si',
    JSON.stringify(hedefMudur));
  const hedefSistem = dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, BASKA_OSGB);
  ok(hedefSistem.kod === '' && hedefSistem.osgbId === BASKA_OSGB,
    'S1b: sistemYoneticisi hedef OSGB’yi gövdeden verir (uuid doğrulanır)');
  const hedefUydurma = dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, 'uydurma-osgb');
  ok(hedefUydurma.kod === 'osgb_yok' && hedefUydurma.osgbId === '',
    'S1b: sistemYoneticisi uydurma osgb_id gönderirse REDDEDİLİR (osgb_yok)', JSON.stringify(hedefUydurma));
  const hedefBos = dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, '');
  ok(hedefBos.kod === 'osgb_yok',
    'S1b: sistemYoneticisi osgb_id vermezse REDDEDİLİR (osgb_yok)');
  const hedefYetkili = dogrulama.hedefOsgbBelirle('yetkili', OSGB_UUID, OSGB_UUID);
  ok(hedefYetkili.kod === 'rol_yok',
    'S1b: yetkili rolü hedef OSGB belirleyemez (rol_yok)');

  /* S1c) Kişi bilgisi: YALNIZ beyaz listeli alanlar. */
  const authKullanici = {
    id: UYE_AKTIF, email: 'Aktif.Uye@Ornek.INVALID',
    created_at: '2025-03-04T10:20:30.000Z', last_sign_in_at: '2026-12-01T08:00:00.000Z',
    user_metadata: { ad_soyad: 'Aktif Üye', gorev: 'İş güvenliği uzmanı', sifre_degistir: true },
    encrypted_password: '$2a$10$gizli-parola-ozeti-000000000000000000000000000',
    identities: [{ id: 'kimlik-1', provider_token: 'gizli-provider-token' }],
    aud: 'authenticated', role: 'authenticated', access_token: 'gizli-access-token'
  };
  const ozet = dogrulama.kullaniciOzeti(authKullanici);
  ok(!!ozet && ozet.eposta === 'aktif.uye@ornek.invalid' && ozet.adSoyad === 'Aktif Üye' &&
    ozet.ilkGiris === '2025-03-04T10:20:30.000Z' && ozet.sonGiris === '2026-12-01T08:00:00.000Z',
    'S1c: auth kullanıcısından e-posta, ad soyad, ilk/son giriş çözüldü',
    JSON.stringify(ozet));
  ok(JSON.stringify(ozet || {}).indexOf('gizli') < 0 &&
    Object.keys(ozet || {}).join(',') === 'id,eposta,adSoyad,ilkGiris,sonGiris' &&
    !/encrypted|identit|token|\$2a\$/i.test(JSON.stringify(ozet || {})),
    'S1c: parola özeti/token/identities/aud GİBİ alanlar özete HİÇ girmez',
    Object.keys(ozet || {}).join(','));
  ok(dogrulama.kullaniciOzeti({ email: 'yok@ornek.invalid' }) === null &&
    dogrulama.kullaniciOzeti(null) === null && dogrulama.kullaniciOzeti('metin') === null,
    'S1c: id’si olmayan/nesne olmayan auth kaydı çözülmez (fail-closed)');
  ok(dogrulama.tarihSaatMetni('tarih-degil') === '' &&
    dogrulama.tarihSaatMetni('2026-12-01T08:00:00.000Z<script>') === '' &&
    dogrulama.tarihSaatMetni('2026-12-01') === '2026-12-01',
    'S1c: biçimi bozuk tarih-saat boş döner (tahmin yürütülmez)');

  /* S1d) Birleştirme: hedef OSGB süzgeci + K-4 sayımları. */
  const BUGUN = '2026-12-28';
  const kullanicilar = [
    authKullanici,
    {
      id: UYE_PASIF, email: 'pasif.hekim@ornek.invalid',
      created_at: '2025-05-06T00:00:00.000Z', last_sign_in_at: null,
      user_metadata: { ad_soyad: 'Pasif Hekim' }, encrypted_password: '$2a$10$baska-ozet'
    },
    {
      id: YABANCI_UYE, email: 'yabanci@baska.invalid',
      created_at: '2025-01-01T00:00:00.000Z', last_sign_in_at: '2026-11-11T00:00:00.000Z',
      user_metadata: { ad_soyad: 'Yabanci Uye' }
    }
  ];
  const uyeler = dogrulama.uyeleriBirlestir({
    hedefOsgbId: OSGB_UUID,
    bugun: BUGUN,
    uyelikler: [
      { user_id: UYE_AKTIF, osgb_id: OSGB_UUID, rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'B', belge_bitis: null, aktif: true },
      { user_id: UYE_PASIF, osgb_id: OSGB_UUID, rol: 'yetkili', nitelik: 'isyeriHekimi', uzman_sinifi: null, belge_bitis: '2030-06-30', aktif: false },
      { user_id: YABANCI_UYE, osgb_id: BASKA_OSGB, rol: 'osgbMuduru', nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true }
    ],
    atamalar: [
      { user_id: UYE_AKTIF, isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: true, baslangic_tarihi: '2025-01-01', bitis_tarihi: '2035-12-31' },
      { user_id: UYE_AKTIF, isyeri_id: IKINCI_ISYERI, erisim_izni: true, aktif_gorevlendirme: false },
      { user_id: UYE_AKTIF, isyeri_id: YABANCI_ISYERI, erisim_izni: true, aktif_gorevlendirme: true, baslangic_tarihi: '2025-01-01', bitis_tarihi: '2035-12-31' },
      { user_id: UYE_PASIF, isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: true, baslangic_tarihi: '2019-01-01', bitis_tarihi: '2020-01-01' },
      { user_id: YABANCI_UYE, isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: true }
    ],
    isyerleri: [
      { id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri', aktif: true },
      { id: IKINCI_ISYERI, osgb_id: OSGB_UUID, ad: 'İkinci İşyeri', aktif: true },
      { id: YABANCI_ISYERI, osgb_id: BASKA_OSGB, ad: 'Baska OSGB Isyeri', aktif: true }
    ],
    kullanicilar: kullanicilar
  });
  ok(uyeler.length === 2 && uyeler.every((u) => u.user_id !== YABANCI_UYE),
    'S1d: YALNIZ hedef OSGB üyeleri listelenir — başka OSGB üyesi GİRMEZ',
    uyeler.map((u) => u.user_id).join(','));
  const aktifUye = uyeler.filter((u) => u.user_id === UYE_AKTIF)[0] || {};
  ok(aktifUye.ad_soyad === 'Aktif Üye' && aktifUye.eposta === 'aktif.uye@ornek.invalid' &&
    aktifUye.rol === 'yetkili' && aktifUye.nitelik === 'isgUzmani' &&
    aktifUye.uzman_sinifi === 'B' && aktifUye.aktif === true &&
    aktifUye.ilk_giris === '2025-03-04T10:20:30.000Z' &&
    aktifUye.son_giris === '2026-12-01T08:00:00.000Z',
    'S1d: üye satırı ad soyad + e-posta + rol/nitelik/sınıf + ilk/son giriş taşır',
    JSON.stringify(aktifUye));
  ok(aktifUye.isyeri_sayisi === 3 && aktifUye.gorevlendirme_sayisi === 2,
    'S1d: erişim (3) ve ETKİN görevlendirme (2) AYRI sayılır (K-4)',
    'erisim=' + aktifUye.isyeri_sayisi + ' gorev=' + aktifUye.gorevlendirme_sayisi);
  ok((aktifUye.isyerleri || []).join(',') === 'Pilot İşyeri,İkinci İşyeri',
    'S1d: işyeri ADLARI yalnız hedef OSGB’nin aktif işyerlerinden gelir (yabancı ad SIZMAZ)',
    (aktifUye.isyerleri || []).join(','));
  const pasifUye = uyeler.filter((u) => u.user_id === UYE_PASIF)[0] || {};
  ok(pasifUye.aktif === false && pasifUye.belge_bitis === '2030-06-30' &&
    pasifUye.son_giris === '' && pasifUye.isyeri_sayisi === 1 &&
    pasifUye.gorevlendirme_sayisi === 0,
    'S1d: pasif üye listede kalır, süresi geçmiş görevlendirme ETKİN sayılmaz',
    JSON.stringify(pasifUye));
  const uyeMetni = JSON.stringify(uyeler);
  ok(uyeMetni.indexOf('Yabanci') < 0 && uyeMetni.indexOf('Baska OSGB') < 0 &&
    uyeMetni.indexOf('baska.invalid') < 0,
    'S1d: başka OSGB’nin üyesi/e-postası/işyeri adı yanıtta YOK');
  ok(!/encrypted|\$2a\$|identit|provider_token|access_token/i.test(uyeMetni),
    'S1d: yanıtta parola özeti/token/oturum bilgisi YOK');
  ok(dogrulama.uyeleriBirlestir({
    hedefOsgbId: 'osgb-degil',
    uyelikler: [{ user_id: UYE_AKTIF, osgb_id: OSGB_UUID, rol: 'yetkili', aktif: true }]
  }).length === 0 && dogrulama.uyeleriBirlestir(null).length === 0,
    'S1d: geçersiz hedef OSGB / boş girdi → boş liste (fail-closed)');

  /* S1e) CORS: joker yok. */
  ok(dogrulama.corsOriginIzinli('https://isgtakipmerkezi.com.tr') === true &&
    dogrulama.corsOriginIzinli('http://localhost:8080') === true &&
    dogrulama.corsOriginIzinli('http://127.0.0.1:5500') === true,
    'S1e: üretim sitesi + yerel geliştirme origin’i izinli');
  ok(dogrulama.corsOriginIzinli('https://kotu.example') === false &&
    dogrulama.corsOriginIzinli('https://isgtakipmerkezi.com.tr.kotu.example') === false &&
    dogrulama.corsOriginIzinli('*') === false &&
    dogrulama.corsOriginIzinli('') === false,
    'S1e: yabancı origin / joker / boş origin reddedildi');
  const corsBaslik = dogrulama.corsBasliklari('https://isgtakipmerkezi.com.tr');
  ok(corsBaslik['Access-Control-Allow-Origin'] === 'https://isgtakipmerkezi.com.tr' &&
    corsBaslik['Access-Control-Allow-Origin'] !== '*' &&
    !('Access-Control-Allow-Credentials' in corsBaslik) &&
    Object.keys(dogrulama.corsBasliklari('https://kotu.example')).length === 0,
    'S1e: CORS başlığı joker DEĞİL; yabancı origin’e başlık üretilmez');

  /* S1f) Denetim izi: PII yok. */
  const iz = dogrulama.denetimKaydi(AUTH_UID, 2);
  ok(iz.modul === 'ekip' && iz.tur === 'uye_listele' && iz.islem === 'ekip.uye_listele' &&
    iz.isyeri_id === null && /üye=2/.test(String(iz.ozet)) &&
    !/@|ornek\.invalid|[0-9a-f]{8}-[0-9a-f]{4}/i.test(String(iz.ozet)),
    'S1f: denetim izi PII’siz (modul=ekip, tur=uye_listele, yalnız üye sayısı)',
    JSON.stringify(iz));

  /* ================= K1-K4: istemci (jsdom + sahte uçlar) ================ */
  const a = await pilotGiris(pencereKur());
  await mudurOturumu(a);
  ok(a.ISG.yetki.ekipKapisi() === true && a.ISG.bulut.pilot.modu() === true,
    'K1: pilot mod + dar ekip kapısı açık');
  a.durum.listeleGovde = zenginGovde();
  a.pencere.location.hash = '#ekip';
  a.ISG.uygulama.ciz();
  await bekle(300);

  const listeIstekleri = a.durum.listeleIstekleri;
  const listeleIstegi = listeIstekleri[0] || { basliklar: {}, govde: null, url: '' };
  ok(listeIstekleri.length === 1 &&
    listeleIstegi.url === 'https://pilot-test.supabase.co/functions/v1/ekip-uye-listele' &&
    listeleIstegi.basliklar.Authorization === 'Bearer ' + TOKEN &&
    listeleIstegi.basliklar.apikey === ANON_JWT &&
    listeleIstegi.basliklar['Content-Type'] === 'application/json',
    'K1: ekip listesi sabit Edge Function yoluna Bearer + apikey ile istendi',
    listeleIstegi.url + ' / ' + JSON.stringify(listeleIstegi.basliklar));
  ok(!!listeleIstegi.govde && Object.keys(listeleIstegi.govde).length === 0 &&
    listeleIstegi.govde.osgb_id === undefined,
    'K1: osgbMuduru gövdesi BOŞ (osgb_id GÖNDERİLMEZ — sunucu kendi OSGB’sini kullanır)',
    JSON.stringify(listeleIstegi.govde));

  ok(Array.isArray(a.ISG.ui.pilotEkip) && a.ISG.ui.pilotEkip.length === 2 &&
    a.ISG.ui.pilotEkip[0].adSoyad === 'Aktif Uzman' &&
    a.ISG.ui.pilotEkip[0].eposta === 'aktif.uzman@ornek.invalid' &&
    a.ISG.ui.pilotEkip[0].userId === UYE_AKTIF &&
    a.ISG.ui.pilotEkip[1].aktif === false,
    'K1: liste ad soyad + e-posta + durum ile belleğe alındı (user_id yalnız bellekte: userId)',
    JSON.stringify(a.ISG.ui.pilotEkip));
  ok(a.ISG.ui.pilotEkipHata === '' && a.ISG.ui.pilotEkipYuklendi === true &&
    a.ISG.ui.pilotEkipGeriDusus === false,
    'K1: başarılı okuma — hata yok, geri düşüş işareti yok');

  const duzMetin = (dugum) => String((dugum && dugum.textContent) || '').replace(/\s+/g, ' ').trim();
  const ekipTablo = a.doc.querySelector('table.ekip-uye-tablo');
  const ekipBasliklar = ekipTablo ? ekipTablo.querySelectorAll('thead th[scope="col"]') : [];
  const ekipSatirlar = ekipTablo ? ekipTablo.querySelectorAll('tbody tr') : [];
  ok(!!ekipTablo && ekipBasliklar.length === 6 && ekipSatirlar.length === 2 &&
    ekipTablo.querySelectorAll('tbody th[scope="row"]').length === 2 &&
    !!ekipTablo.querySelector('caption.sr-only'),
    'K1: ekip tablosu 6 sütunlu anlamsal tablo (caption + th scope=row)',
    ekipBasliklar.length + ' başlık / ' + ekipSatirlar.length + ' satır');
  const baslikMetinleri = Array.prototype.slice.call(ekipBasliklar)
    .map((th) => duzMetin(th)).join('|');
  ok(/Üye/.test(baslikMetinleri) && /Durum/.test(baslikMetinleri) &&
    /İşyeri erişimi/.test(baslikMetinleri) && /Etkin görevlendirme/.test(baslikMetinleri) &&
    /Erişim verilen işyerleri/.test(baslikMetinleri) && /İlk \/ Son giriş/.test(baslikMetinleri),
    'K1: sütunlar Üye / Durum / İşyeri erişimi / Etkin görevlendirme / İşyerleri / İlk-Son giriş',
    baslikMetinleri);

  const ilkSatirTh = ekipSatirlar[0] ? ekipSatirlar[0].querySelector('th') : null;
  const ikinciSatirTh = ekipSatirlar[1] ? ekipSatirlar[1].querySelector('th') : null;
  const ilkSatirTd = ekipSatirlar[0]
    ? Array.prototype.slice.call(ekipSatirlar[0].querySelectorAll('td')) : [];
  const ikinciSatirTd = ekipSatirlar[1]
    ? Array.prototype.slice.call(ekipSatirlar[1].querySelectorAll('td')) : [];
  const ilkThMetni = duzMetin(ilkSatirTh);
  ok(ilkThMetni.indexOf('Aktif Uzman') >= 0 &&
    ilkThMetni.indexOf('aktif.uzman@ornek.invalid') >= 0 &&
    /Yetkili/.test(ilkThMetni) && /İSG Uzmanı/.test(ilkThMetni) &&
    !/Belge bitişi/.test(ilkThMetni),
    'K1: Üye hücresi ad soyad + e-posta + rol/nitelik/sınıf (belgesiz üyede belge satırı yok)',
    ilkThMetni);
  ok(duzMetin(ikinciSatirTh).indexOf('Pasif Hekim') >= 0 &&
    /Belge bitişi/.test(duzMetin(ikinciSatirTh)),
    'K1: ikinci üyede ad soyad + belge bitişi görünüyor', duzMetin(ikinciSatirTh));
  ok(ilkSatirTd.length === 5 && duzMetin(ilkSatirTd[0]) === 'Aktif' &&
    duzMetin(ikinciSatirTd[0]) === 'Pasif' &&
    duzMetin(ilkSatirTd[1]) === '2 işyeri' && duzMetin(ilkSatirTd[2]) === '1' &&
    ilkSatirTd[3].textContent.indexOf('Pilot İşyeri') >= 0 &&
    ilkSatirTd[3].textContent.indexOf('İkinci İşyeri') >= 0,
    'K1: durum + erişim + etkin görevlendirme + işyeri adları ayrı sütunlarda',
    [duzMetin(ilkSatirTd[0]), duzMetin(ilkSatirTd[1]), duzMetin(ilkSatirTd[2]),
      duzMetin(ilkSatirTd[3])].join(' | '));
  ok(/İlk /.test(duzMetin(ilkSatirTd[4])) && /Son /.test(duzMetin(ilkSatirTd[4])) &&
    duzMetin(ikinciSatirTd[4]).indexOf('Henüz giriş yapmadı') >= 0,
    'K1: İlk / Son giriş sütunu tarihleri yazıyor; hiç giriş yapmamış üye açıkça belirtiliyor',
    duzMetin(ilkSatirTd[4]) + ' | ' + duzMetin(ikinciSatirTd[4]));

  const ekipHtml = String((a.doc.getElementById('gorunum') || {}).innerHTML || '');
  const depoMetni = JSON.stringify(a.pencere.localStorage);
  ok(ekipHtml.indexOf(UYE_AKTIF) < 0 && ekipHtml.indexOf(UYE_PASIF) < 0 &&
    ekipHtml.indexOf(OSGB_UUID) < 0 && ekipHtml.indexOf('userId') < 0,
    'K1: user_id ve OSGB uuid’si DOM’a METİN olarak basılmadı');
  ok(depoMetni.indexOf(UYE_AKTIF) < 0 && depoMetni.indexOf('aktif.uzman@ornek.invalid') < 0 &&
    depoMetni.indexOf('Aktif Uzman') < 0 && depoMetni.indexOf('pasif.hekim@ornek.invalid') < 0,
    'K1: e-posta/ad/user_id localStorage’a YAZILMADI');

  /* ================= K2: 404 → güvenli geri düşüş ========================= */
  const hamEkipSayaci = (k) => uclari(k.gunluk, 'select=user_id,rol,nitelik')
    .filter((x) => x.url.indexOf('osgb_id=eq.') >= 0).length;
  const b = await pilotGiris(pencereKur());
  await mudurOturumu(b);
  const hamOnce = hamEkipSayaci(b);
  b.durum.listeleDurum = 404;
  b.durum.listeleGovde = null;
  b.pencere.location.hash = '#ekip';
  b.ISG.uygulama.ciz();
  await bekle(320);
  ok(b.durum.listeleIstekleri.length === 1 && hamEkipSayaci(b) > hamOnce,
    'K2: uç 404 dönünce ham tablo okumasına geri düşüldü (bilgi notu yolu)',
    'uc=' + b.durum.listeleIstekleri.length + ' ham=' + hamEkipSayaci(b));
  ok(b.ISG.ui.pilotEkipGeriDusus === true && b.ISG.ui.pilotEkipHata === '' &&
    b.ISG.ui.pilotEkipYuklendi === true &&
    Array.isArray(b.ISG.ui.pilotEkip) && b.ISG.ui.pilotEkip.length === 1 &&
    b.ISG.ui.pilotEkip[0].rol === 'osgbMuduru',
    'K2: geri düşüş işareti kondu, hata YOK, liste ham özetle doldu',
    JSON.stringify(b.ISG.ui.pilotEkip));
  const bHtml = String((b.doc.getElementById('gorunum') || {}).innerHTML || '');
  const bTablo = b.doc.querySelector('table.ekip-uye-tablo');
  const bSatirlar = bTablo ? bTablo.querySelectorAll('tbody tr') : [];
  ok(!!bTablo && bTablo.querySelectorAll('thead th[scope="col"]').length === 6 &&
    bSatirlar.length === 1,
    'K2: geri düşüşte de 6 sütunlu tablo çizildi', bSatirlar.length + ' satır');
  ok(b.doc.querySelector('#gorunum [role="alert"]') === null &&
    /ekip-uye-listele/.test(bHtml) && /sadeleştirilmiş/i.test(bHtml),
    'K2: bilgi notu çizildi (role="alert" DEĞİL — hata değil, sadeleştirilmiş görünüm)');
  const bIlkTh = duzMetin(bSatirlar[0] ? bSatirlar[0].querySelector('th') : null);
  const bIlkTd = bSatirlar[0]
    ? Array.prototype.slice.call(bSatirlar[0].querySelectorAll('td')) : [];
  ok(bIlkTh.indexOf('OSGB Müdürü') >= 0 && duzMetin(bIlkTd[4]) === '—' &&
    bHtml.indexOf('@') < 0,
    'K2: geri düşüş satırında ad/e-posta yok — rol adı yazılır, giriş sütunu “—”',
    bIlkTh + ' | giris=' + duzMetin(bIlkTd[4]));

  /* ================= K3: 403 → geri düşüş YOK, hata + Yenile ============== */
  const c = await pilotGiris(pencereKur());
  await mudurOturumu(c);
  const cHamOnce = hamEkipSayaci(c);
  c.durum.listeleDurum = 403;
  c.pencere.location.hash = '#ekip';
  c.ISG.uygulama.ciz();
  await bekle(320);
  const cHtml = String((c.doc.getElementById('gorunum') || {}).innerHTML || '');
  const cUyari = c.doc.querySelector('#gorunum [role="alert"]');
  const cYenile = c.doc.querySelector('#gorunum [data-islem="ekip-yenile"]');
  ok(c.durum.listeleIstekleri.length === 1 && hamEkipSayaci(c) === cHamOnce,
    'K3: sunucu 403 dediğinde ham tablo okuması ATILMAZ (geri düşüş yok)',
    'ham once=' + cHamOnce + ' sonra=' + hamEkipSayaci(c));
  ok(!!cUyari && duzMetin(cUyari).length > 10 && !!cYenile &&
    /Yenile/.test(duzMetin(cYenile)) && !c.doc.querySelector('table.ekip-uye-tablo') &&
    cHtml.indexOf('Ekip üyesi yok') < 0 &&
    c.ISG.ui.pilotEkipHata !== '' && c.ISG.ui.pilotEkipYuklendi === false &&
    c.ISG.ui.pilotEkipGeriDusus === false,
    'K3: hata durumu role="alert" + Yenile düğmesiyle çizildi (boş liste denmez)',
    duzMetin(cUyari).slice(0, 90));
  ok(cHtml.indexOf('gizli sunucu') < 0 && cHtml.indexOf('gizli ipucu') < 0 &&
    /HTTP 403/.test(duzMetin(cUyari)) && /izin vermiyor/.test(duzMetin(cUyari)),
    'K3: sunucunun message/hint alanı ekrana TAŞINMADI; sabit güvenli metin gösterildi',
    duzMetin(cUyari).slice(0, 90));

  /* ================= K4: bozuk gövde → fail-closed ======================== */
  const d = await pilotGiris(pencereKur());
  await mudurOturumu(d);
  const dHamOnce = hamEkipSayaci(d);
  d.durum.listeleGovde = { tamam: true };
  d.pencere.location.hash = '#ekip';
  d.ISG.uygulama.ciz();
  await bekle(320);
  ok(!!d.doc.querySelector('#gorunum [role="alert"]') &&
    !d.doc.querySelector('table.ekip-uye-tablo') &&
    hamEkipSayaci(d) === dHamOnce &&
    d.ISG.ui.pilotEkipYuklendi === false && d.ISG.ui.pilotEkipHata !== '',
    'K4: yanıtta `uyeler` dizisi yoksa okuma reddedilir (boş ekip denmez, geri düşüş de yok)',
    String(d.ISG.ui.pilotEkipHata).slice(0, 90));

  /* ================= K5: sistem yöneticisi seçili OSGB bağlamı ============= */
  const e = await pilotGiris(pencereKur());
  ok(e.ISG.yetki.oturum() && e.ISG.yetki.oturum().rol === 'sistemYoneticisi',
    'K5: pilot giriş sistem yöneticisi oturumu açtı',
    e.ISG.yetki.oturum() ? e.ISG.yetki.oturum().rol : 'oturum yok');
  const veriE = e.ISG.depo.al();
  veriE.kurumlar = (veriE.kurumlar || []).concat([{ id: BASKA_OSGB, ad: 'Baska OSGB' }]);
  e.ISG.depo.kaydet();
  const secim = e.ISG.yetki.osgbKapsamSec(BASKA_OSGB);
  ok(!!secim && secim.id === BASKA_OSGB && e.ISG.yetki.osgbKapsam().id === BASKA_OSGB,
    'K5: seçili OSGB bağlamı kuruldu', JSON.stringify(secim));
  e.durum.listeleGovde = zenginGovde();
  e.pencere.location.hash = '#ekip';
  e.ISG.uygulama.ciz();
  await bekle(320);
  const eIstekleri = e.durum.listeleIstekleri;
  const eIstek = eIstekleri[eIstekleri.length - 1] || { govde: null };
  ok(eIstekleri.length >= 1 && !!eIstek.govde && eIstek.govde.osgb_id === BASKA_OSGB,
    'K5: sistem yöneticisi SEÇİLİ OSGB bağlamını gövdede `osgb_id` olarak gönderdi',
    JSON.stringify(eIstek.govde));
  ok(Array.isArray(e.ISG.ui.pilotEkip) && e.ISG.ui.pilotEkip.length === 2 &&
    String((e.doc.getElementById('gorunum') || {}).innerHTML || '').indexOf('Aktif Uzman') >= 0,
    'K5: seçili OSGB bağlamında üye listesi çizildi');

  /* ================= K6: kaynak taraması ================================== */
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
    'K6: istemci KODUNDA service_role anahtarı YOK');
  ok(!/functions\/v1/i.test(yorumsuz(yetkiKaynak)) &&
    !/functions\/v1/i.test(yorumsuz(sayfalarKaynak)) &&
    !/functions\/v1/i.test(yorumsuz(uygulamaKaynak)),
    'K6: Edge Function adresi yalnız bulut.js’teki sabit yolda');
  ok(/var PILOT_EKIP_LISTE_YOLU = '\/functions\/v1\/ekip-uye-listele';/.test(bulutKaynak) &&
    /if \(metin === PILOT_EKIP_LISTE_YOLU\) \{ return true; \}/.test(bulutKaynak) &&
    /ekipUyeListele: pilotEkipUyeListele/.test(bulutKaynak),
    'K6: bulut.js beyaz listeye tam eşleşmeyle ekledi ve `ekipUyeListele` yüzeyini açtı');
  ok(!/uye\.userId/.test(sayfalarKaynak) &&
    !/uye\.user_id/.test(sayfalarKaynak),
    'K6: sayfalar-rapor.js `user_id`/`userId` alanını HİÇ okumaz (DOM’a basılamaz)');

  const indexTs = dosyaOku('supabase/functions/ekip-uye-listele/index.ts');
  const dogrulamaTs = dosyaOku('supabase/functions/ekip-uye-listele/dogrulama.ts');
  ok(indexTs.indexOf("from './dogrulama.ts'") > 0 &&
    indexTs.indexOf("Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')") > 0 &&
    indexTs.indexOf("Deno.env.get('SUPABASE_ANON_KEY')") < 0,
    'K6: Edge Function saf kuralları dogrulama.ts’ten alır; gizli anahtar yalnız sunucu ortamından');
  ok(indexTs.indexOf('admin.auth.getUser(jwt)') > 0 &&
    /if \(!jwt \|\| jwt\.length < 20\) \{ return hataCevabi\('yetki_yok'/.test(indexTs) &&
    /rol_yok: \{ durum: 403/.test(indexTs),
    'K6: JWT yoksa/geçersizse 401; yetkisiz rol 403 (rol_yok) döner');
  ok(indexTs.indexOf(".from('isg_uyelik')") > 0 &&
    indexTs.indexOf(".from('isg_uyelik_isyeri')") > 0 &&
    indexTs.indexOf(".from('isg_isyeri')") > 0 &&
    indexTs.indexOf(".from('isg_osgb')") > 0 &&
    indexTs.indexOf(".from('isg_denetim_iz')") > 0 &&
    indexTs.indexOf('cagiranKapisi(') > 0 &&
    indexTs.indexOf('hedefOsgbBelirle(') > 0 &&
    indexTs.indexOf('uyeleriBirlestir(') > 0,
    'K6: tablo okumaları ve kapılar index.ts’te bağlı (üyelik/atama/işyeri/osgb/denetim izi)');
  ok(/osgbSatiri\.aktif !== true\) \{ return hataCevabi\('osgb_yok'/.test(indexTs),
    'K6: pasif/uydurma OSGB index.ts’te aktiflik denetiminden geçer (osgb_yok → 403)');
  ok(/\.eq\('osgb_id', hedef\.osgbId\)/.test(indexTs) &&
    /\.in\('user_id', uyeIdleri\)/.test(indexTs) &&
    /\.select\('user_id, osgb_id, rol, nitelik, uzman_sinifi, belge_bitis, aktif'\)/.test(indexTs),
    'K6: üyelik/işyeri sorguları hedef OSGB’ye, atamalar hedef üyelerin user_id listesine süzülür');
  ok(/Cache-Control': 'no-store'/.test(indexTs) &&
    /if \(req\.method !== 'POST'\) \{ return hataCevabi\('yontem_yok'/.test(indexTs),
    'K6: yalnız POST + Cache-Control: no-store');
  ok(!/console\.(log|info|warn)\(/.test(yorumsuz(indexTs)) &&
    !/console\.error\([^)]*(jwt|token|eposta|email|ad_soyad)/i.test(yorumsuz(indexTs)) &&
    indexTs.indexOf('access_token') < 0,
    'K6: Edge Function token/PII loglamaz, oturum alanına dokunmaz');
  ok(!/'Access-Control-Allow-Origin':\s*'\*'/.test(dogrulamaTs) &&
    !/'Access-Control-Allow-Origin':\s*"\*"/.test(dogrulamaTs),
    'K6: CORS’ta joker origin YOK');
  ok(!/eyJ|Bearer\s+eyJ|supabase\.co/i.test(dogrulamaTs) && !/fetch\(/.test(dogrulamaTs),
    'K6: dogrulama.ts ağa çıkmaz, gömülü anahtar/adres taşımaz');
  const headers = dosyaOku('_headers');
  ok(/connect-src 'self' https:\/\/\*\.supabase\.co/.test(headers),
    'K6: _headers CSP connect-src Edge Function adresini kapsıyor');

  hepsiniKapat();
  console.log('SONUC: ' + (process.exitCode ? 'FAIL' : 'PASS'));
})();

