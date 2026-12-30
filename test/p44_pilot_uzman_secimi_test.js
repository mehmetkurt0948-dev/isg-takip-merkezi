/* İSG Takip Merkezi — pilot modda işyeri uzman listesi (`ekip-uye-listele` köprüsü)

   Kanıtlanan davranışlar (pilot mod + bulut ekip üyeleri):
     K1) `#isyerleri` ekranı açıldığında ekip listesi BİR kez sessizce okunur
         (`POST /functions/v1/ekip-uye-listele`, Bearer + apikey, gövde BOŞ —
         OSGB Müdürü kendi OSGB'sini kullanır); `İşyerini düzenle` diyaloğu
         ikinci istek ATMAZ. Liste gelmeden önce "uzman yok" uyarısı görünür;
         liste gelince açık diyalogdaki uzman listesi TAZELENİR.
     K2) `Uzman görevlendirmeleri` yalnız AKTİF + `isgUzmani` nitelikli + geçerli
         uzman sınıfı (A/B/C) taşıyan bulut üyesini checkbox olarak listeler;
         pasif üye / işyeri hekimi / yönetici / sınıfsız uzman GÖRÜNMEZ.
         Kırmızı "Bu kurumda uzman niteliği taşıyan aktif hesap yok." uyarısı
         yerine ilgili uzman listelenir.
     K3) `Onay yetkilisi (uzman)` açılır listesinde o uzman seçilebilir; etiket
         ad soyad + sınıftır (kimlik değil).
     K4) Listeleme sırasında `user_id` GÖRÜNÜR DOM METNİNE ve `localStorage`a
         YAZILMAZ (ad/e-posta da kalıcı kayda geçmez).
     K5) Görevlendirme + onay yetkilisi kaydedilir; `yetki.js: onayDurumu`
         bunları çözer: mod `tekUzman`, `onaylayanIdler` = uzman, uyarı YOK,
         geçersiz atama YOK, kaydetme bildirimi "onay uyarısı" içermez.
     K6) `#isyerleri` ekranında yanlış "Onay yetkilisi uyarıları" kartı çizilmez;
         işyeri kartı "Tek uzman onaylıyor" + uzmanın ADINI gösterir; `gorunum`
         metninde uuid yok.
     K7) Diyalog yeniden açıldığında seçimler korunur ve ikinci istek ATILMAZ.
     K8) Kurum/OSGB izolasyonu: ekip listesi başka bir OSGB'ye aitken o kurumun
         uzmanı listelenmez; kayıttaki atama `kurum-farkli` geçersiz atamaya
         düşer, onay mercii sayılmaz ve uyarı metninde uuid BASILMAZ. Liste
         doğru OSGB için gelince düzelir.
     K9) Kaynak sınırı: `yetki.js` `ISG.ui`/`pilotEkip` okumaz (köprü yalnız
         `uygulama.js`ten bağlanır).

   Ağsız/mocked: sahte Supabase GoTrue/PostgREST + sahte Edge Function ucu.
   Canlı ağa HİÇ istek gitmez; bütün kimlikler sentetiktir.
   Çalıştırma: node test/p44_pilot_uzman_secimi_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
let toplam = 0, basarisiz = 0;
function ok(kosul, ad, ek) {
  toplam += 1;
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (ek ? ' | ' + ek : ''));
  if (!kosul) { basarisiz += 1; process.exitCode = 1; }
  return !!kosul;
}
const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms));

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"'?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});

/* Sentetik kimlikler (gerçek proje/anahtar/kullanıcı KULLANILMAZ). */
const JWT_BASLIK = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
const ANON_JWT = JWT_BASLIK + '.eyJyb2xlIjoiYW5vbiJ9.pilot-test-imza-0123456789';
const PILOT_KIMLIK = {
  url: 'https://pilot-test.supabase.co', anahtar: ANON_JWT,
  oda: 'pilot-test-oda', sifreAktarimi: false
};
const AUTH_UID = '11111111-1111-4111-8111-111111111111';
const UZMAN_A = '22222222-2222-4222-8222-222222222222';
const UZMAN_PASIF = '33333333-3333-4333-8333-333333333333';
const HEKIM = '44444444-4444-4444-8444-444444444444';
const YETKILI_YONETICI = '66666666-6666-4666-8666-666666666666';
const UZMAN_SINIFSIZ = '77777777-7777-4777-8777-777777777777';
const OSGB_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BASKA_OSGB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ISYERI_UUID = '99999999-9999-4999-8999-999999999999';
const ISYERI_LOCAL = 'iy-pilot-1';
const TOKEN = 'tok-p44-A';
const REFRESH = 'refresh-p44-A1';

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
/* Yorumları soyup kaynak metnini döndürür (kaynak taraması için). */
function dosyaKod(goreli) {
  return String(dosyaOku(goreli))
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const duzMetin = (dugum) => String((dugum && dugum.textContent) || '').replace(/\s+/g, ' ').trim();
function pencereKur() {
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
  pencere.alert = () => {};
  pencere.confirm = () => true;

  const gunluk = [];
  const durum = {
    tokenGovde: {
      access_token: TOKEN, refresh_token: REFRESH, expires_in: 3600,
      user: {
        id: AUTH_UID, email: 'pilot@test.local',
        user_metadata: { ad_soyad: 'Pilot Yönetici', gorev: 'Sistem yöneticisi' }
      }
    },
    uyelikSatirlari: [{
      id: 'uy-1', user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    osgbSatirlari: [{ id: OSGB_UUID, ad: 'Pilot OSGB', aktif: true }],
    isyeriSatirlari: [{
      id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri',
      tehlike_sinifi: 'cokTehlikeli', aktif: true
    }],
    ekipUyeleri: [],
    ekipAtamalari: [],
    listeleGovde: null,
    listeleDurum: 200,
    listeleIstekleri: [],
    /* `listeleBeklet` true iken liste isteği çağıran çözene kadar BEKLER. */
    listeleBeklet: false,
    bekleyenCozucu: null
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    let govde = null;
    try { govde = (istek && istek.body) ? JSON.parse(istek.body) : null; } catch (hata) { govde = null; }
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
    if (url.indexOf('/functions/v1/ekip-uye-listele') >= 0) {
      durum.listeleIstekleri.push({ url: url, basliklar: (istek && istek.headers) || {}, govde: govde });
      if (durum.listeleBeklet) {
        return new Promise((coz) => { durum.bekleyenCozucu = () => coz(yanitla(durum.listeleGovde, 200)); });
      }
      if (durum.listeleDurum >= 400) {
        return Promise.resolve(yanitla({ message: 'gizli sunucu mesaji' }, durum.listeleDurum));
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
      return Promise.resolve(yanitla(durum.uyelikSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_osgb') >= 0) { return Promise.resolve(yanitla(durum.osgbSatirlari, 200)); }
    if (url.indexOf('/rest/v1/isg_isyeri') >= 0) {
      if (yontem === 'POST' || yontem === 'PATCH') {
        return Promise.resolve(yanitla([Object.assign({ id: ISYERI_UUID, aktif: true }, govde || {})], 201));
      }
      return Promise.resolve(yanitla(durum.isyeriSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_denetim_iz') >= 0) {
      return Promise.resolve(yanitla([], yontem === 'POST' ? 201 : 200));
    }
    return Promise.resolve(yanitla({ message: 'beklenmeyen uc' }, 404));
  };
  ISG_SCRIPTLER.forEach((yol) => {
    pencere.eval(dosyaOku(yol));
    if (/bulut-kimlik\.js$/.test(yol)) {
      pencere.eval('window.ISG_KIMLIK = ' + JSON.stringify(PILOT_KIMLIK) + ';');
    }
  });
  if (!pencere.document.getElementById('girisEposta')) { pencere.ISG.giris.baslat(); }
  return { pencere: pencere, ISG: pencere.ISG, gunluk: gunluk, durum: durum, doc: pencere.document };
}

/* Pilot giriş formu (Supabase Auth) → pilot bellek token'ı + oturum. */
async function pilotGiris(kurulum) {
  const belge = kurulum.pencere.document;
  belge.getElementById('girisEposta').value = 'pilot@test.local';
  belge.getElementById('girisSifre').value = 'dogru-sifre';
  belge.getElementById('girisForm').dispatchEvent(
    new kurulum.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(260);
  return kurulum;
}

/* OSGB Müdürü oturumu: pilot yansıma + yerel kurum/işyeri tohumu. */
async function mudurOturumu(kurulum) {
  kurulum.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: AUTH_UID, eposta: 'mudur@test.local', adSoyad: 'Pilot Müdür',
    rol: 'osgbMuduru', osgbId: OSGB_UUID
  });
  const kayit = kurulum.ISG.depo.kullaniciEpostaBul('mudur@test.local');
  kurulum.ISG.yetki.oturumAc(kayit);
  kurulum.ISG.uygulama.girisSonrasi();
  await bekle(220);
  const veri = kurulum.ISG.depo.al();
  veri.kurumlar = [{ id: OSGB_UUID, ad: 'Pilot OSGB' }];
  veri.isyerleri = [{
    id: ISYERI_LOCAL, ad: 'Pilot İşyeri', kurumId: OSGB_UUID,
    tehlikeSinifi: 'cokTehlikeli', calisanSayisi: 5, ana: true,
    adres: '', yetkili: '', sektor: ''
  }];
  kurulum.ISG.depo.kaydet();
  return kayit;
}

/* Ekip listesi yanıtı: yalnız İLK üye listelenebilir olmalıdır. */
function ekipGovdesi() {
  return {
    tamam: true,
    uye_sayisi: 5,
    uyeler: [
      {
        user_id: UZMAN_A, ad_soyad: 'Aktif Uzman', eposta: 'aktif.uzman@ornek.invalid',
        ilk_giris: '2025-03-04T10:20:30.000Z', son_giris: '2026-12-01T08:00:00.000Z',
        rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'A', belge_bitis: null,
        aktif: true, isyeri_sayisi: 1, gorevlendirme_sayisi: 1, isyerleri: ['Pilot İşyeri']
      },
      {
        user_id: UZMAN_PASIF, ad_soyad: 'Pasif Uzman', eposta: 'pasif.uzman@ornek.invalid',
        ilk_giris: '', son_giris: '', rol: 'yetkili', nitelik: 'isgUzmani',
        uzman_sinifi: 'A', belge_bitis: null, aktif: false,
        isyeri_sayisi: 1, gorevlendirme_sayisi: 0, isyerleri: ['Pilot İşyeri']
      },
      {
        user_id: HEKIM, ad_soyad: 'İşyeri Hekimi', eposta: 'hekim@ornek.invalid',
        ilk_giris: '', son_giris: '', rol: 'yetkili', nitelik: 'isyeriHekimi',
        uzman_sinifi: null, belge_bitis: '2030-06-30', aktif: true,
        isyeri_sayisi: 1, gorevlendirme_sayisi: 0, isyerleri: ['Pilot İşyeri']
      },
      {
        user_id: YETKILI_YONETICI, ad_soyad: 'İşyeri Yetkilisi', eposta: 'yetkili@ornek.invalid',
        ilk_giris: '', son_giris: '', rol: 'yonetici', nitelik: '',
        uzman_sinifi: null, belge_bitis: null, aktif: true,
        isyeri_sayisi: 1, gorevlendirme_sayisi: 0, isyerleri: ['Pilot İşyeri']
      },
      {
        user_id: UZMAN_SINIFSIZ, ad_soyad: 'Sınıfsız Uzman', eposta: 'sinifsiz@ornek.invalid',
        ilk_giris: '', son_giris: '', rol: 'yetkili', nitelik: 'isgUzmani',
        uzman_sinifi: null, belge_bitis: null, aktif: true,
        isyeri_sayisi: 1, gorevlendirme_sayisi: 0, isyerleri: ['Pilot İşyeri']
      }
    ]
  };
}

/* BAŞKA OSGB'nin ekip yanıtı: tek üye (OSGB bağlamı değişiminde listenin
   gerçekten yeni OSGB için yenilendiğini ayırt etmek için). */
function baskaGovde() {
  return {
    tamam: true,
    uye_sayisi: 1,
    uyeler: [
      {
        user_id: UZMAN_SINIFSIZ, ad_soyad: 'Baska Uzman', eposta: 'baska.uzman@ornek.invalid',
        ilk_giris: '', son_giris: '', rol: 'yetkili', nitelik: 'isgUzmani',
        uzman_sinifi: 'B', belge_bitis: null, aktif: true,
        isyeri_sayisi: 1, gorevlendirme_sayisi: 0, isyerleri: ['Baska Isyeri']
      }
    ]
  };
}

function uzmanKutulari(doc) {
  return Array.prototype.slice.call(doc.querySelectorAll('#isyeriUzmanListesi .isyeri-uzman'));
}
function yetkiliSecimi(doc) { return doc.getElementById('isyeriOnayYetkilisi'); }
function formuGonder(kurulum) {
  const belge = kurulum.doc;
  const kap = belge.getElementById('bildirimler');
  if (kap) { kap.innerHTML = ''; }
  belge.getElementById('isyeriForm').dispatchEvent(
    new kurulum.pencere.Event('submit', { bubbles: true, cancelable: true }));
  return Array.prototype.slice.call(belge.querySelectorAll('#bildirimler .bildirim'))
    .map((kutu) => (kutu.textContent || '').replace(/\s+/g, ' ').trim()).join(' | ');
}

/* ======================= K0-K8: jsdom ortamı ============================= */
(async function main() {
  const h = await pilotGiris(pencereKur());
  await mudurOturumu(h);
  const ISG = h.ISG;
  const Y = ISG.yetki;
  const D = ISG.depo;

  /* K0) Zemin: pilot mod + dar ekip kapısı + köprü yüzeyi. */
  ok(ISG.bulut.pilot.modu() === true && ISG.bulut.pilot.oturumVar() === true &&
    Y.ekipKapisi() === true && typeof Y.atamaHesapKaynagiAyarla === 'function' &&
    !!Y.oturum() && Y.oturum().rol === 'osgbMuduru',
    'K0: pilot mod + OSGB Müdürü oturumu + dar ekip kapısı + köprü yüzeyi hazır',
    String(Y.oturum() && Y.oturum().rol));
  ok(ISG.ui.pilotEkipYuklendi === false && ISG.ui.pilotEkipOsgb === '' &&
    Array.isArray(ISG.ui.pilotEkip) && ISG.ui.pilotEkip.length === 0,
    'K0: ekip listesi henüz okunmadı (bellek boş, OSGB bağı yok)');

  /* İşyerleri ekranı: liste burada BİR kez sessizce istenir; "İşyerini düzenle"
     düğmesi bulunur. */
  h.durum.listeleGovde = ekipGovdesi();
  h.durum.listeleBeklet = true;
  h.pencere.location.hash = '#isyerleri';
  ISG.uygulama.ciz();
  await bekle(60);
  const duzenleDugmesi = h.doc.querySelector(
    'article.isyeri-kart [data-islem="isyeri-duzenle"][data-id="' + ISYERI_LOCAL + '"]');
  if (!ok(!!duzenleDugmesi, 'K1: işyeri kartında “İşyerini düzenle” düğmesi var')) {
    hepsiniKapat();
    console.log('\np44_pilot_uzman_secimi_test: ' + (toplam - basarisiz) + '/' + toplam + ' gecti');
    process.exit(1);
  }

  /* K1) #isyerleri açılışı: liste BİR kez sessizce istenir (FAZ-4.5); diyalog
     açılışı ikinci istek ATMAZ, liste gelince açık diyalog TAZELENİR. */
  ok(h.durum.listeleIstekleri.length === 1,
    'K1: #isyerleri açılışında ekip listesi BİR kez sessizce istendi',
    String(h.durum.listeleIstekleri.length));
  const ilkIstek = h.durum.listeleIstekleri[0] || { govde: null, basliklar: {}, url: '' };
  ok(ilkIstek.url === 'https://pilot-test.supabase.co/functions/v1/ekip-uye-listele' &&
    ilkIstek.basliklar.Authorization === 'Bearer ' + TOKEN &&
    ilkIstek.basliklar.apikey === ANON_JWT &&
    !!ilkIstek.govde && Object.keys(ilkIstek.govde).length === 0,
    'K1: istek sabit uca Bearer + apikey ile gitti; osgbMuduru gövdesi BOŞ',
    ilkIstek.url + ' / ' + JSON.stringify(ilkIstek.govde));
  duzenleDugmesi.click();
  const diyalog = h.doc.getElementById('isyeriDiyalog');
  ok(!!diyalog && diyalog.open === true, 'K1: işyeri diyaloğu açıldı');
  ok(h.durum.listeleIstekleri.length === 1,
    'K1: diyalog açılışı ikinci istek ATMADI (liste zaten istendi)',
    String(h.durum.listeleIstekleri.length));
  /* Liste henüz gelmedi: uzman yok uyarısı görünür (kullanıcı boş ekranla kalmaz). */
  ok(uzmanKutulari(h.doc).length === 0 &&
    duzMetin(h.doc.getElementById('isyeriUzmanListesi')).indexOf('uzman niteliği taşıyan aktif hesap yok') >= 0,
    'K1: liste gelmeden önce uzman listesi “aktif hesap yok” uyarısını gösteriyor');

  /* Liste yanıtı gelir → açık diyalog kendiliğinden tazelenir. */
  h.durum.listeleBeklet = false;
  if (typeof h.durum.bekleyenCozucu === 'function') { h.durum.bekleyenCozucu(); }
  await bekle(220);
  ok(ISG.ui.pilotEkipYuklendi === true && ISG.ui.pilotEkipHata === '' &&
    ISG.ui.pilotEkipOsgb === OSGB_UUID,
    'K1: liste belleğe alındı ve okunduğu OSGB kimliğiyle etiketlendi',
    String(ISG.ui.pilotEkipOsgb));

  /* K2) Uzman listesi: yalnız aktif + isgUzmani + geçerli sınıf. */
  const kutular = uzmanKutulari(h.doc);
  ok(kutular.length === 1 && kutular[0].value === UZMAN_A,
    'K2: uzman listesinde YALNIZ aktif A sınıfı İSG uzmanı var',
    kutular.map((k) => k.value).join(', '));
  const kutuMetni = duzMetin(h.doc.getElementById('isyeriUzmanListesi'));
  ok(kutuMetni.indexOf('Aktif Uzman') >= 0 && kutuMetni.indexOf('A sınıfı') >= 0 &&
    kutuMetni.indexOf('uzman niteliği taşıyan aktif hesap yok') < 0 &&
    !h.doc.querySelector('#isyeriUzmanListesi .form-uyari') &&
    !h.doc.querySelector('#isyeriUzmanListesi [role="alert"]'),
    'K2: kırmızı uyarı YOK — uzman ad soyad + sınıfıyla checkbox olarak listelendi',
    kutuMetni.slice(0, 120));
  ok(kutuMetni.indexOf('Pasif Uzman') < 0 && kutuMetni.indexOf('İşyeri Hekimi') < 0 &&
    kutuMetni.indexOf('İşyeri Yetkilisi') < 0 && kutuMetni.indexOf('Sınıfsız Uzman') < 0,
    'K2: pasif üye, hekim, yönetici ve sınıfsız uzman listeye girmedi', kutuMetni.slice(0, 160));

  /* K3) Onay yetkilisi açılır listesi. */
  const secim = yetkiliSecimi(h.doc);
  const secenekler = Array.prototype.slice.call(secim.options || []);
  ok(secenekler.length === 2 && secenekler[0].value === '' && secenekler[1].value === UZMAN_A,
    'K3: onay yetkilisi listesi “otomatik” + bulut uzmanı (2 seçenek)',
    secenekler.map((o) => o.value).join(' | '));
  ok(duzMetin(secenekler[1]).indexOf('Aktif Uzman') >= 0 &&
    duzMetin(secenekler[1]).indexOf('(A)') >= 0,
    'K3: seçenek etiketi ad soyad + sınıf (kimlik değil)', duzMetin(secenekler[1]));

  /* K4) Gizlilik: user_id görünür metne ve localStorage'a yazılmadı. */
  const gorunurMetin = duzMetin(diyalog);
  const depoMetni = JSON.stringify(h.pencere.localStorage);
  ok(gorunurMetin.indexOf(UZMAN_A) < 0 && gorunurMetin.indexOf('userId') < 0,
    'K4: diyalog METNİNDE user_id yok (kimlik yalnız checkbox/option value niteliğinde)',
    gorunurMetin.slice(0, 120));
  ok(depoMetni.indexOf(UZMAN_A) < 0 && depoMetni.indexOf('aktif.uzman@ornek.invalid') < 0 &&
    depoMetni.indexOf('Aktif Uzman') < 0,
    'K4: listeleme sırasında user_id / e-posta / ad localStorage’a YAZILMADI');
  ok(gorunurMetin.indexOf('Pasif Uzman') < 0 && gorunurMetin.indexOf('Sınıfsız Uzman') < 0,
    'K4: listeye girmeyen üyelerin adı da ekrana basılmadı');

  /* K5) Görevlendirme + onay yetkilisi kaydı ve onay hesabı tutarlılığı. */
  kutular[0].checked = true;
  secim.value = UZMAN_A;
  const bildirim = formuGonder(h);
  ok(diyalog.open === false, 'K5: kaydetme sonrası diyalog kapandı');
  const kayit = (D.al().isyerleri || []).filter((i) => i.id === ISYERI_LOCAL)[0] || {};
  const atamalar = kayit.uzmanGorevlendirmeleri || [];
  ok(atamalar.length === 1 && atamalar[0].kullaniciId === UZMAN_A && atamalar[0].aktif !== false,
    'K5: seçilen uzman görevlendirmeye yazıldı', JSON.stringify(atamalar));
  ok(String(kayit.onayYetkilisiId) === UZMAN_A,
    'K5: onay yetkilisi seçimi kayda yazıldı', String(kayit.onayYetkilisiId));
  const durum = Y.onayDurumu(ISYERI_LOCAL);
  ok(durum.mod === 'tekUzman' && durum.uzmanSayisi === 1 &&
    durum.onaylayanIdler.join(',') === UZMAN_A &&
    durum.gecersizAtamalar.length === 0 && (durum.uyarilar || []).length === 0,
    'K5: onayDurumu bulut uzmanını çözdü (tekUzman, uyarı yok, geçersiz atama yok)',
    durum.mod + ' / ' + JSON.stringify((durum.uyarilar || []).map((u) => u.kod)));
  ok(bildirim.toLocaleLowerCase('tr-TR').indexOf('kaydedildi') >= 0 &&
    bildirim.toLocaleLowerCase('tr-TR').indexOf('onay uyarısı') < 0,
    'K5: kaydetme bildirimi “onay uyarısı” içermiyor (yanlış eksiklik uyarısı yok)',
    bildirim.slice(0, 140));
  ok(durum.onaylayanlar.length === 1 &&
    String(durum.onaylayanlar[0].adSoyad || '').indexOf('Aktif Uzman') >= 0 &&
    durum.onaylayanlar[0].pilotKaynak === true,
    'K5: onay mercii bulut kaynaklı hesapla temsil ediliyor (ad görünür, kimlik değil)',
    JSON.stringify(durum.onaylayanlar.map((u) => u.adSoyad)));

  /* K6) Ekran tutarlılığı: yanlış "Onay yetkilisi uyarıları" kartı yok. */
  ISG.uygulama.ciz();
  const gorunum = h.doc.getElementById('gorunum');
  const gorunumMetni = duzMetin(gorunum);
  const kart = h.doc.querySelector('article.isyeri-kart');
  const kartMetni = duzMetin(kart);
  ok(!h.doc.querySelector('.onay-uyari-karti') && gorunumMetni.indexOf('Onay yetkilisi uyarıları') < 0,
    'K6: aktif bulut uzmanı varken “Onay yetkilisi uyarıları” kartı ÇİZİLMEDİ',
    gorunumMetni.slice(0, 120));
  ok(kartMetni.indexOf('Onay yetkilisi') >= 0 && kartMetni.indexOf('Aktif Uzman') >= 0 &&
    kartMetni.indexOf('Görevli uzman') >= 0 &&
    kartMetni.indexOf('uzman · eşik A') >= 0,
    'K6: işyeri kartı onay yetkilisini ADIYLA, görevli uzmanı sayıyla gösteriyor',
    kartMetni.slice(kartMetni.indexOf('Onay yetkilisi'), kartMetni.indexOf('Onay yetkilisi') + 90));
  ok(String(gorunum.innerHTML || '').indexOf(UZMAN_A) < 0 &&
    gorunumMetni.indexOf(UZMAN_A) < 0,
    'K6: işyerleri ekranı DOM’unda user_id metin olarak YOK');

  /* K7) Yeniden açılış: seçim korunur, ikinci liste isteği atılmaz. */
  const oncekiIstekSayisi = h.durum.listeleIstekleri.length;
  const dugmeTekrar = h.doc.querySelector(
    'article.isyeri-kart [data-islem="isyeri-duzenle"][data-id="' + ISYERI_LOCAL + '"]');
  if (dugmeTekrar) { dugmeTekrar.click(); }
  await bekle(160);
  const kutularTekrar = uzmanKutulari(h.doc);
  ok(kutularTekrar.length === 1 && kutularTekrar[0].checked === true &&
    String(yetkiliSecimi(h.doc).value) === UZMAN_A,
    'K7: diyalog yeniden açıldığında görevlendirme + onay yetkilisi seçimi korundu');
  ok(h.durum.listeleIstekleri.length === oncekiIstekSayisi,
    'K7: liste zaten yüklü — yeni istek ATILMADI',
    oncekiIstekSayisi + ' → ' + h.durum.listeleIstekleri.length);

  /* K8) Kurum/OSGB izolasyonu: liste BAŞKA bir OSGB'ye aitken sızmaz.
     (Bellekteki liste tek bir OSGB'ye aittir; kurum eşleşmiyorsa o uzman ne
     listelenir ne de geçerli onay mercii sayılır.) */
  ISG.ui.pilotEkipOsgb = BASKA_OSGB;
  h.durum.listeleBeklet = true;   /* yeni okuma askıda kalsın (durum sabit kalsın) */
  const dugmeIzo = h.doc.querySelector(
    'article.isyeri-kart [data-islem="isyeri-duzenle"][data-id="' + ISYERI_LOCAL + '"]');
  if (dugmeIzo) { dugmeIzo.click(); }
  const izoKutular = uzmanKutulari(h.doc);
  const izoMetin = duzMetin(h.doc.getElementById('isyeriUzmanListesi'));
  ok(izoKutular.length === 0 && izoMetin.indexOf('Aktif Uzman') < 0 &&
    izoMetin.indexOf('uzman niteliği taşıyan aktif hesap yok') >= 0,
    'K8: liste başka OSGB’ye aitken uzman LİSTELENMEDİ (kurum izolasyonu)',
    izoMetin.slice(0, 120));
  const izoSecenekler = Array.prototype.slice.call(yetkiliSecimi(h.doc).options || []);
  ok(izoSecenekler.every((o) => o.value !== UZMAN_A || /geçersiz atama/.test(duzMetin(o))),
    'K8: başka OSGB’nin uzmanı SEÇİLEBİLİR seçenek olarak sunulmadı',
    izoSecenekler.map((o) => duzMetin(o)).join(' | '));
  ok(izoSecenekler.some((o) => o.value === UZMAN_A &&
    duzMetin(o).indexOf('Seçili hesap') >= 0 && duzMetin(o).indexOf(UZMAN_A) < 0),
    'K8: kayıttaki seçim sessizce silinmedi; yer tutucu etiketi uuid BASMIYOR',
    izoSecenekler.map((o) => duzMetin(o)).join(' | '));
  const izoDurum = Y.onayDurumu(ISYERI_LOCAL);
  const izoUyarilar = izoDurum.uyarilar || [];
  ok(izoDurum.gecersizAtamalar.length === 1 &&
    izoDurum.gecersizAtamalar[0].neden === 'kurum-farkli' &&
    izoDurum.onaylayanIdler.length === 0,
    'K8: kurum dışına düşen atama GEÇERSİZ sayıldı, onay mercii listesine girmedi',
    JSON.stringify(izoDurum.gecersizAtamalar));
  ok(izoUyarilar.length > 0 &&
    izoUyarilar.every((u) => String(u.metin || '').indexOf(UZMAN_A) < 0) &&
    izoUyarilar.some((u) => /farklı bir kurumda kayıtlı/.test(String(u.metin || ''))),
    'K8: kurum uyuşmazlığı geçersiz atama uyarısına dönüştü; uyarı METNİNDE uuid yok',
    izoUyarilar.map((u) => u.metin).join(' ').slice(0, 150));

  /* Askıdaki okuma serbest bırakılır: doğru OSGB için liste gelince düzelir. */
  h.durum.listeleBeklet = false;
  if (typeof h.durum.bekleyenCozucu === 'function') { h.durum.bekleyenCozucu(); }
  await bekle(220);
  ok(ISG.ui.pilotEkipOsgb === OSGB_UUID &&
    uzmanKutulari(h.doc).length === 1 &&
    Y.onayDurumu(ISYERI_LOCAL).uyarilar.length === 0,
    'K8: doğru OSGB’nin listesi gelince uzman yeniden listelendi ve uyarı kalktı',
    String(ISG.ui.pilotEkipOsgb));

  /* ============ K10: sistem yöneticisi + OSGB bağlamı (pilot) ============= */
  /* `#ekip` ve işyeri diyaloğu bulut ekip listesini OSGB bağlamından okur:
     bağlam yoksa liste İSTENMEZ (yönlendirme), bağlam değişince bellek
     temizlenir ve yeni OSGB için YENİDEN çekilir. */
  const s = pencereKur();
  s.durum.uyelikSatirlari = [{
    id: 'uy-1', user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi',
    nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
  }];
  s.durum.osgbSatirlari = [
    { id: OSGB_UUID, ad: 'Pilot OSGB', aktif: true },
    { id: BASKA_OSGB, ad: 'Başka OSGB', aktif: true }
  ];
  await pilotGiris(s);
  ok(!!s.ISG.yetki.oturum() && s.ISG.yetki.oturum().rol === 'sistemYoneticisi',
    'K10: pilot giriş sistem yöneticisi oturumu açtı',
    s.ISG.yetki.oturum() ? s.ISG.yetki.oturum().rol : 'oturum yok');
  const sVeri = s.ISG.depo.al();
  const sKurumlar = (sVeri.kurumlar || []).slice();
  [OSGB_UUID, BASKA_OSGB].forEach(function (id) {
    if (!sKurumlar.some(function (k) { return k && k.id === id; })) {
      sKurumlar.push({ id: id, ad: id === BASKA_OSGB ? 'Başka OSGB' : 'Pilot OSGB' });
    }
  });
  sVeri.kurumlar = sKurumlar;
  s.ISG.depo.kaydet();

  const sBaglam = () => s.doc.getElementById('osgbBaglam');
  const sSecici = () => s.doc.getElementById('osgbBaglamSec');
  const sSifirla = () => s.doc.querySelector('#osgbBaglam [data-islem="osgb-kapsam-temizle"]');
  const sBaglamSec = (deger) => {
    const alan = sSecici();
    alan.value = deger;
    alan.dispatchEvent(new s.pencere.Event('change', { bubbles: true }));
  };
  const sGorunum = () => duzMetin(s.doc.getElementById('gorunum'));

  ok(!!sBaglam() && sBaglam().hidden === false && sSifirla().hidden === true,
    'K10: OSGB şeridi görünür, “Tüm OSGB’ler” bağlamında sıfırlama düğmesi GİZLİ');

  s.pencere.location.hash = '#ekip';
  s.ISG.uygulama.ciz();
  await bekle(140);
  const sEkle = s.doc.querySelector('#gorunum [data-islem="ekip-uye-ekle"]');
  ok(sGorunum().indexOf('Ekip üyelerini görüntülemek ve düzenlemek için üstteki OSGB seçicisinden bir OSGB seçin.') >= 0 &&
    sGorunum().indexOf('Ekip üyesi yok') < 0,
    'K10: “Tüm OSGB’ler” seçiliyken #ekip yönlendirme gösterir (“Ekip üyesi yok” DEĞİL)',
    sGorunum().slice(0, 120));
  ok(!!sEkle && sEkle.disabled === true && sEkle.getAttribute('aria-disabled') === 'true',
    'K10: OSGB seçilmeden “Üye Ekle” pasif (hangi OSGB’ye ekleneceği belirsiz)',
    sEkle ? sEkle.outerHTML.slice(0, 110) : 'yok');
  ok(s.durum.listeleIstekleri.length === 0,
    'K10: OSGB seçilmeden ekip listesi İSTENMEDİ', String(s.durum.listeleIstekleri.length));

  /* OSGB seçilir → liste o OSGB için istenir, tablo çizilir. */
  s.durum.listeleGovde = ekipGovdesi();
  sBaglamSec(OSGB_UUID);
  await bekle(220);
  const sIlk = s.durum.listeleIstekleri[s.durum.listeleIstekleri.length - 1] || { govde: null };
  ok(s.durum.listeleIstekleri.length === 1 && !!sIlk.govde && sIlk.govde.osgb_id === OSGB_UUID,
    'K10: OSGB seçilince ekip listesi o OSGB’nin `osgb_id`si ile istendi',
    JSON.stringify(sIlk.govde));
  ok(s.ISG.ui.pilotEkipYuklendi === true && s.ISG.ui.pilotEkipOsgb === OSGB_UUID &&
    sGorunum().indexOf('Aktif Uzman') >= 0 && sSifirla().hidden === false,
    'K10: liste geldi, üye tablosu çizildi, sıfırlama düğmesi görünür',
    String(s.ISG.ui.pilotEkipOsgb));

  /* OSGB değişir → bellek temizlenir, yeni OSGB için YENİDEN çekilir. */
  s.durum.listeleGovde = baskaGovde();
  sBaglamSec(BASKA_OSGB);
  ok(s.ISG.ui.pilotEkipYuklendi === false && (s.ISG.ui.pilotEkip || []).length === 0 &&
    s.ISG.ui.pilotEkipHata === '' && s.ISG.ui.pilotEkipOsgb === '' &&
    s.ISG.ui.pilotEkipDuzenle === null,
    'K10: OSGB değişince pilot ekip belleği temizlendi (yüklendi/hata/OSGB/düzenle)',
    'yuklendi=' + s.ISG.ui.pilotEkipYuklendi + ' osgb=' + s.ISG.ui.pilotEkipOsgb);
  await bekle(240);
  const sIkinci = s.durum.listeleIstekleri[s.durum.listeleIstekleri.length - 1] || { govde: null };
  ok(s.durum.listeleIstekleri.length === 2 && !!sIkinci.govde &&
    sIkinci.govde.osgb_id === BASKA_OSGB &&
    s.ISG.ui.pilotEkipYuklendi === true && s.ISG.ui.pilotEkipOsgb === BASKA_OSGB,
    'K10: yeni OSGB için liste YENİDEN çekildi (`osgb_id` değişti)',
    JSON.stringify(sIkinci.govde));
  ok(sGorunum().indexOf('Baska Uzman') >= 0 && sGorunum().indexOf('Aktif Uzman') < 0,
    'K10: ekranda yalnız yeni OSGB’nin ekibi var (önceki OSGB’nin üyesi kalmadı)',
    sGorunum().slice(0, 140));

  hepsiniKapat();

  /* ======================= K9: kaynak sınırı ============================= */
  const yetkiKaynak = dosyaKod('assets/js/yetki.js');
  const uygulamaKaynak = dosyaKod('assets/js/uygulama.js');
  ok(!/ISG\.ui|pilotEkip/.test(yetkiKaynak),
    'K9: yetki.js UI/bellek ekip listesini OKUMAZ (köprü yalnız uygulama.js’ten bağlanır)');
  ok(/function atamaHesabiBul/.test(yetkiKaynak) &&
    /pilotModuMu\(\)/.test(yetkiKaynak.slice(yetkiKaynak.indexOf('function atamaHesabiBul'))) &&
    /atamaHesapKaynagiAyarla: atamaHesapKaynagiAyarla/.test(yetkiKaynak),
    'K9: köprü kaynağı yalnız pilot modda okunur ve yetki yüzeyinden bağlanır');
  ok(/function pilotEkipUzmanHesaplari/.test(uygulamaKaynak) &&
    /pilotKaynak: true/.test(uygulamaKaynak) &&
    /pilotEkipOtomatikYenile\(\);/.test(uygulamaKaynak),
    'K9: uygulama.js köprüyü kurar, hesabı işaretler ve diyalog açılışında tetikler');

  console.log('\np44_pilot_uzman_secimi_test: ' + (toplam - basarisiz) + '/' + toplam + ' gecti');
  process.exit(basarisiz ? 1 : 0);
})();






