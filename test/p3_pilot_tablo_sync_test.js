/* İSG Takip Merkezi — FAZ-3.2 (F3.1) pilot tablo okuma/yazma testi
   (sahte Supabase GoTrue/PostgREST; canlı ağa istek GİTMEZ).

   Kanıtlanan davranışlar:
     T1) Pilot oturum açıldıktan sonra `isg_osgb` + `isg_isyeri` ilk okuması
         `Authorization: Bearer <access_token>` ile gider; `isg_veri` yolu
         kullanılmaz; sonuç `pilot.sonKapsam()` içinde görünür.
     T2) İşyeri ekleme akışı (form): yerel kayıt korunur; pilot modda
         `isg_isyeri` POST + `isg_denetim_iz` POST (`modul:'isyeri'`,
         `tur:'ekle'`, `zaman` YOK) atılır; yerel↔uuid defteri yazılır.
     T3) İşyeri düzenleme: `PATCH /rest/v1/isg_isyeri?id=eq.<uuid>` +
         `isg_denetim_iz` (`tur:'duzenle'`); filtresiz PATCH reddedilir;
         defter kaybında uuid sunucudan `osgb_id`+`ad` ile çözülür.
     T4) 401 → TEK `refresh_token` denemesi → başarılıysa istek yeni
         token'la bir kez yinelenir.
     T5) 401 + yenileme başarısız → FAIL-CLOSED: oturum temizlenir,
         `oturum_yok`, anon fallback yok, ikinci yenileme yok.
     T6) Yenileme sonrası ikinci 401 → döngü yok (`oturum_yok`).
     T7) Eski GitHub Pages / yerel mod DEĞİŞMEDİ: pilot isteği yok, işyeri
         kaydı yerelde çalışır, pilot yüzeyi `pilot_yok` ile reddeder.
     T8) Kaynak taraması: tek yenileme noktası, denetim girdisinde `zaman`
         yok, tehlike sınıfı eşlemesi, form/giriş kancaları bağlı.

   Çalıştırma: node test/p3_pilot_tablo_sync_test.js */
const fs = require('fs');
const path = require('path');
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
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?'?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});

/* Sentetik kimlikler: gerçek proje/anahtar/kullanıcı KULLANILMAZ. */
const JWT_BASLIK = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
const ANON_JWT = JWT_BASLIK + '.eyJyb2xlIjoiYW5vbiJ9.pilot-test-imza-0123456789';
const PILOT_KIMLIK = {
  url: 'https://pilot-test.supabase.co',
  anahtar: ANON_JWT,
  oda: 'pilot-test-oda',
  sifreAktarimi: false
};
const ESKI_PROJE_KIMLIGI = {
  url: 'https://liosxpgtdbtpharkirmt.supabase.co',
  anahtar: ANON_JWT,
  oda: 'eski-oda',
  sifreAktarimi: false
};
const AUTH_UID = 'auth-uid-1';
const OSGB_UUID = '11111111-1111-4111-8111-111111111111';
const ISYERI_UUID = '22222222-2222-4222-8222-222222222222';
const YENI_UUID = '33333333-3333-4333-8333-333333333333';
const ILK_TOKEN = 'tok-ilk-A';
const ILK_REFRESH = 'refresh-tok-A1';
const YENI_TOKEN = 'tok-yeni-B';
const YENI_REFRESH = 'refresh-tok-B2';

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
function uclari(gunluk, parca) {
  return gunluk.filter((k) => k.url.indexOf(parca) >= 0);
}
async function hataYakala(islev) {
  try { await islev(); } catch (hata) { return hata; }
  return null;
}
function depoMetni(pencere) {
  const depo = pencere.localStorage;
  const parcalar = [];
  for (let i = 0; i < depo.length; i += 1) {
    const anahtar = depo.key(i);
    parcalar.push(String(anahtar) + '=' + String(depo.getItem(anahtar)));
  }
  return parcalar.join('\n');
}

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
    tokenDurum: 200,
    tokenGovde: {
      access_token: ILK_TOKEN, refresh_token: ILK_REFRESH, expires_in: 3600,
      user: {
        id: AUTH_UID, email: 'pilot@test.local',
        user_metadata: { ad_soyad: 'Pilot Yönetici', gorev: 'Sistem yöneticisi' }
      }
    },
    refreshDurum: 200,
    refreshGovde: {
      access_token: YENI_TOKEN, refresh_token: YENI_REFRESH, expires_in: 3600,
      user: { id: AUTH_UID, email: 'pilot@test.local' }
    },
    refreshAgHatasi: false,
    uyelikSatirlari: [{
      id: 'uy-1', user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    osgbSatirlari: [{ id: OSGB_UUID, ad: 'Pilot OSGB', aktif: true }],
    isyeriSatirlari: [{
      id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri',
      tehlike_sinifi: 'tehlikeli', aktif: true
    }],
    /* `isg_osgb` okuması 401 dönecek (T4/T5/T6) ve/veya kalıcı 401 (T6). */
    osgb401Kalan: 0,
    osgb401Kalici: false,
    /* Defter kaybı çözümlemesi (T3b) için `ad=eq.` aramasının sonucu. */
    aramaSatirlari: [],
    izDurum: 201
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    let govde = null;
    try { govde = (istek && istek.body) ? JSON.parse(istek.body) : null; } catch (hata) { govde = null; }
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
    if (url.indexOf('/auth/v1/token?grant_type=refresh_token') >= 0) {
      if (durum.refreshAgHatasi) { return Promise.reject(new Error('ag hatasi')); }
      return Promise.resolve(yanitla(durum.refreshGovde, durum.refreshDurum));
    }
    if (url.indexOf('/auth/v1/token?grant_type=password') >= 0) {
      return Promise.resolve(yanitla(durum.tokenGovde, durum.tokenDurum));
    }
    if (url.indexOf('/auth/v1/logout') >= 0) { return Promise.resolve(yanitla({}, 204)); }
    if (url.indexOf('/rest/v1/isg_uyelik') >= 0) {
      return Promise.resolve(yanitla(durum.uyelikSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_osgb') >= 0) {
      if (durum.osgb401Kalici || durum.osgb401Kalan > 0) {
        if (durum.osgb401Kalan > 0) { durum.osgb401Kalan -= 1; }
        return Promise.resolve(yanitla({ message: 'jwt expired', hint: 'gizli' }, 401));
      }
      return Promise.resolve(yanitla(durum.osgbSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_isyeri') >= 0) {
      if (yontem === 'PATCH') {
        const eslesme = url.match(/id=eq\.([^&]+)/);
        const kimlik = eslesme ? decodeURIComponent(eslesme[1]) : '';
        return Promise.resolve(yanitla([Object.assign({ id: kimlik }, govde || {}, {
          osgb_id: OSGB_UUID, aktif: true
        })], 200));
      }
      if (yontem === 'POST') {
        const satir = (Array.isArray(govde) && govde[0]) ? govde[0] : {};
        return Promise.resolve(yanitla([Object.assign({ id: YENI_UUID, aktif: true }, satir)], 201));
      }
      if (url.indexOf('ad=eq.') >= 0) {
        return Promise.resolve(yanitla(durum.aramaSatirlari, 200));
      }
      return Promise.resolve(yanitla(durum.isyeriSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_denetim_iz') >= 0) {
      if (yontem === 'POST') {
        return Promise.resolve(yanitla(Array.isArray(govde) ? govde.map((satir) =>
          Object.assign({ id: 1 }, satir)) : [], durum.izDurum));
      }
      return Promise.resolve(yanitla([], 200));
    }
    if (url.indexOf('/rest/v1/isg_veri') >= 0) {
      return Promise.resolve(yanitla({ message: 'isg_veri pilot yolunda YOK' }, 404));
    }
    return Promise.resolve(yanitla({ message: 'beklenmeyen uc' }, 404));
  };

  const kimlik = sec.kimlik === undefined ? PILOT_KIMLIK : sec.kimlik;
  ISG_SCRIPTLER.forEach((yol) => {
    pencere.eval(dosyaOku(yol));
    if (/bulut-kimlik\.js$/.test(yol)) {
      pencere.eval('window.ISG_KIMLIK = ' + JSON.stringify(kimlik) + ';');
    }
  });
  if (!pencere.document.getElementById('girisEposta')) {
    pencere.ISG.giris.baslat();
  }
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

/* Pilot girişi tamamlanır (oturum açılır; ilk kapsam okuması tetiklenir). */
async function pilotGiris(kurulum) {
  formuGonder(kurulum.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(240);
  return kurulum;
}


(async function main() {
  /* --- T1: pilot oturum sonrası ilk tablo okuması (Bearer) --- */
  const a = await pilotGiris(pencereKur());
  ok(a.ISG.bulut.pilot.modu() === true && a.ISG.bulut.pilot.oturumVar() === true,
    'T1: pilot mod + oturum açık');
  const osgbIstekleri = uclari(a.gunluk, '/rest/v1/isg_osgb');
  ok(osgbIstekleri.length === 1 && osgbIstekleri[0].yontem === 'GET',
    'T1: giriş sonrası tek isg_osgb okuması', String(osgbIstekleri.length));
  ok(osgbIstekleri.length === 1 &&
    osgbIstekleri[0].basliklar.Authorization === 'Bearer ' + ILK_TOKEN &&
    osgbIstekleri[0].basliklar.apikey === ANON_JWT,
    'T1: isg_osgb isteği Bearer <access_token> + apikey publishable ile gitti',
    osgbIstekleri[0] && JSON.stringify(osgbIstekleri[0].basliklar));
  ok(osgbIstekleri.length === 1 && /aktif=eq\.true/.test(osgbIstekleri[0].url) &&
    osgbIstekleri[0].url.indexOf('https://pilot-test.supabase.co/rest/v1/isg_osgb?') === 0,
    'T1: isg_osgb sorgusu pilot projede ve aktif süzgeçli', osgbIstekleri[0] && osgbIstekleri[0].url);
  const isyeriOkumalari = uclari(a.gunluk, '/rest/v1/isg_isyeri')
    .filter((k) => k.yontem === 'GET');
  ok(isyeriOkumalari.length === 1 &&
    isyeriOkumalari[0].basliklar.Authorization === 'Bearer ' + ILK_TOKEN &&
    /select=id,osgb_id,ad,tehlike_sinifi,aktif/.test(isyeriOkumalari[0].url) &&
    /aktif=eq\.true/.test(isyeriOkumalari[0].url),
    'T1: isg_isyeri okuması Bearer token + beklenen sütunlarla gitti',
    isyeriOkumalari[0] && isyeriOkumalari[0].url);
  ok(uclari(a.gunluk, '/rest/v1/isg_veri').length === 0,
    'T1: pilot modda isg_veri yoluna istek atılmadı');
  const kapsam = a.ISG.bulut.pilot.sonKapsam();
  ok(!!kapsam && Array.isArray(kapsam.osgb) && kapsam.osgb.length === 1 &&
    Array.isArray(kapsam.isyeri) && kapsam.isyeri.length === 1,
    'T1: sonKapsam() osgb + işyeri listelerini taşıyor', JSON.stringify(kapsam));
  ok(a.gunluk.every((k) => k.url.indexOf('https://pilot-test.supabase.co/') === 0),
    'T1: bütün istekler pilot projeye gitti');

  /* --- T2: işyeri ekleme akışı (form) → isg_isyeri + isg_denetim_iz --- */
  a.pencere.location.hash = '#isyerleri';
  await bekle(160);
  const yeniDugme = a.doc.querySelector('[data-islem="isyeri-yeni"]');
  ok(!!yeniDugme, 'T2: işyeri ekle düğmesi çizildi');
  yeniDugme.click();
  await bekle(120);
  const iyForm = a.doc.getElementById('isyeriForm');
  ok(!!iyForm && !!a.doc.getElementById('isyeriDiyalog').open,
    'T2: işyeri diyaloğu açıldı');
  iyForm.elements.ad.value = 'Pilot İşyeri Eklenen';
  iyForm.elements.tehlikeSinifi.value = 'cokTehlikeli';
  iyForm.elements.calisanSayisi.value = '12';
  const isgIsyeriOnce = uclari(a.gunluk, '/rest/v1/isg_isyeri').length;
  const izOnce = uclari(a.gunluk, '/rest/v1/isg_denetim_iz').length;
  iyForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(260);

  const eklenen = (a.ISG.depo.al().isyerleri || [])
    .filter((i) => i.ad === 'Pilot İşyeri Eklenen')[0];
  ok(!!eklenen && typeof eklenen.id === 'string' && eklenen.id.length > 0,
    'T2: yerel işyeri kaydı korundu (yerel kayıt her zaman çalışır)');
  const postIstekleri = uclari(a.gunluk, '/rest/v1/isg_isyeri')
    .slice(isgIsyeriOnce).filter((k) => k.yontem === 'POST');
  ok(postIstekleri.length === 1,
    'T2: isg_isyeri POST tek istekle atıldı', String(postIstekleri.length));
  const post = postIstekleri[0] || { basliklar: {}, govde: null };
  ok(post.basliklar.Authorization === 'Bearer ' + ILK_TOKEN &&
    post.basliklar.Prefer === 'return=representation' &&
    post.basliklar['Content-Type'] === 'application/json',
    'T2: isg_isyeri POST Bearer + return=representation + JSON',
    JSON.stringify(post.basliklar));
  const satir = (Array.isArray(post.govde) ? post.govde[0] : null) || {};
  ok(satir.osgb_id === OSGB_UUID && satir.ad === 'Pilot İşyeri Eklenen' &&
    satir.tehlike_sinifi === 'cok_tehlikeli',
    'T2: gövde 02 şemasına uygun (osgb_id, ad, tehlike_sinifi eşlendi)',
    JSON.stringify(satir));
  ok(Object.keys(satir).length === 3,
    'T2: tabloda OLMAYAN yerel alanlar gövdeye girmedi', Object.keys(satir).join(','));

  const izIstekleri = uclari(a.gunluk, '/rest/v1/isg_denetim_iz').slice(izOnce);
  ok(izIstekleri.length === 1 && izIstekleri[0].yontem === 'POST' &&
    izIstekleri[0].basliklar.Authorization === 'Bearer ' + ILK_TOKEN,
    'T2: isg_denetim_iz POST Bearer ile atıldı', String(izIstekleri.length));
  const izSatir = ((izIstekleri[0] && Array.isArray(izIstekleri[0].govde))
    ? izIstekleri[0].govde[0] : null) || {};
  ok(izSatir.islem === 'isyeri.ekle' && izSatir.modul === 'isyeri' && izSatir.tur === 'ekle',
    'T2: denetim izi modul/tur/islem alanları geçerli', JSON.stringify(izSatir));
  ok(izSatir.isyeri_id === YENI_UUID && izSatir.kullanici_id === AUTH_UID,
    'T2: denetim izi sunucu işyeri kimliği + oturum kullanıcısı taşıyor',
    JSON.stringify(izSatir));
  ok(izSatir.zaman === undefined && Object.keys(izSatir).indexOf('zaman') < 0,
    'T2: denetim izinde `zaman` GÖNDERİLMEDİ (sunucu default now())',
    JSON.stringify(izSatir));
  const eslemeMetni = a.pencere.localStorage.getItem('isgtakip.pilot.esleme') || '';
  ok(!!eklenen && eslemeMetni.indexOf(eklenen.id) >= 0 &&
    eslemeMetni.indexOf(YENI_UUID) >= 0,
    'T2: yerel kimlik ↔ sunucu uuid defteri yazıldı', eslemeMetni);
  ok(a.gunluk.every((k) => k.url.indexOf('/rest/v1/isg_veri') < 0),
    'T2: yazma akışında isg_veri yoluna istek atılmadı');

  /* --- T3: işyeri düzenleme (PATCH + denetim tur='duzenle') --- */
  const duzenlenecek = Object.assign({}, eklenen, { ad: 'Pilot İşyeri Düzenlendi' });
  const isyeriOnce3 = uclari(a.gunluk, '/rest/v1/isg_isyeri').length;
  const izOnce3 = uclari(a.gunluk, '/rest/v1/isg_denetim_iz').length;
  const duzenlemeSonucu = await a.ISG.bulut.pilot.isyeriKaydet(duzenlenecek, 'duzenle');
  const patchIstekleri = uclari(a.gunluk, '/rest/v1/isg_isyeri')
    .slice(isyeriOnce3).filter((k) => k.yontem === 'PATCH');
  ok(patchIstekleri.length === 1, 'T3: tek PATCH isteği atıldı', String(patchIstekleri.length));
  const patch = patchIstekleri[0] || { basliklar: {}, govde: null, url: '' };
  ok(patch.url === 'https://pilot-test.supabase.co/rest/v1/isg_isyeri?id=eq.' + YENI_UUID,
    'T3: PATCH yalnız defterdeki uuid satırına gitti (id=eq. süzgeci)', patch.url);
  ok(patch.basliklar.Authorization === 'Bearer ' + ILK_TOKEN &&
    patch.basliklar.Prefer === 'return=representation',
    'T3: PATCH Bearer + return=representation', JSON.stringify(patch.basliklar));
  ok(JSON.stringify(patch.govde) === JSON.stringify({
    ad: 'Pilot İşyeri Düzenlendi', tehlike_sinifi: 'cok_tehlikeli'
  }), 'T3: PATCH gövdesi yalnız ad + tehlike_sinifi taşıyor (osgb_id yok)',
  JSON.stringify(patch.govde));
  const izDuzenle = ((uclari(a.gunluk, '/rest/v1/isg_denetim_iz').slice(izOnce3)[0] || {})
    .govde || [])[0] || {};
  ok(izDuzenle.islem === 'isyeri.duzenle' && izDuzenle.modul === 'isyeri' &&
    izDuzenle.tur === 'duzenle' && izDuzenle.isyeri_id === YENI_UUID &&
    izDuzenle.zaman === undefined,
    'T3: denetim izi tur=duzenle + modul=isyeri, zaman yok', JSON.stringify(izDuzenle));
  ok(!!duzenlemeSonucu && duzenlemeSonucu.tur === 'duzenle' &&
    duzenlemeSonucu.uuid === YENI_UUID,
    'T3: dönüş tur + uuid taşıyor', JSON.stringify(duzenlemeSonucu && {
      tur: duzenlemeSonucu.tur, uuid: duzenlemeSonucu.uuid
    }));

  /* T3b: filtresiz PATCH reddedilir (istek atılmaz) */
  const isyeriOnce3b = uclari(a.gunluk, '/rest/v1/isg_isyeri').length;
  const filtreHatasi = await hataYakala(() =>
    a.ISG.bulut.pilot.guncelle('isg_isyeri', { ad: 'Toplu' }, '?select=id'));
  ok(!!filtreHatasi && filtreHatasi.tur === 'pilot_gecersiz' &&
    uclari(a.gunluk, '/rest/v1/isg_isyeri').length === isyeriOnce3b,
    'T3b: filtresiz PATCH pilot_gecersiz ile reddedildi (istek gitmedi)',
    filtreHatasi && filtreHatasi.tur);

  /* T3c: uygun olmayan kayıt (tehlike sınıfı tanınmıyor) istek atmaz */
  const uygunDegil = await hataYakala(() => a.ISG.bulut.pilot.isyeriKaydet(
    { id: 'iy-x', ad: 'Geçersiz', tehlikeSinifi: 'bilinmeyen' }, 'ekle'));
  ok(!!uygunDegil && uygunDegil.tur === 'pilot_gecersiz' &&
    uclari(a.gunluk, '/rest/v1/isg_isyeri').length === isyeriOnce3b,
    'T3c: tehlike sınıfı eşlenemeyen kayıt istek üretmedi',
    uygunDegil && uygunDegil.tur);

  /* T3d: defter kaybı → uuid sunucudan osgb_id + ad ile çözülür (plan R-4) */
  a.pencere.localStorage.removeItem('isgtakip.pilot.esleme');
  a.durum.aramaSatirlari = [{ id: YENI_UUID }];
  const isyeriOnce3d = uclari(a.gunluk, '/rest/v1/isg_isyeri').length;
  const cozumSonucu = await a.ISG.bulut.pilot.isyeriKaydet(duzenlenecek, 'duzenle');
  const arama = uclari(a.gunluk, '/rest/v1/isg_isyeri').slice(isyeriOnce3d)[0] || {};
  ok(arama.yontem === 'GET' && /osgb_id=eq\./.test(arama.url) && /ad=eq\./.test(arama.url) &&
    /select=id/.test(arama.url),
    'T3d: defter kaybında uuid osgb_id+ad ile arandı', arama.url);
  const cozumPatch = uclari(a.gunluk, '/rest/v1/isg_isyeri')
    .slice(isyeriOnce3d).filter((k) => k.yontem === 'PATCH')[0] || {};
  ok(cozumPatch.url === 'https://pilot-test.supabase.co/rest/v1/isg_isyeri?id=eq.' + YENI_UUID &&
    cozumSonucu.uuid === YENI_UUID,
    'T3d: bulunan uuid ile PATCH yapıldı, defter yenilendi', cozumPatch.url);

  /* --- T4: 401 → TEK refresh_token denemesi → başarılıysa tekrar dener --- */
  const b = await pilotGiris(pencereKur());
  const osgbOnce4 = uclari(b.gunluk, '/rest/v1/isg_osgb').length;
  const refreshOnce4 = uclari(b.gunluk, 'grant_type=refresh_token').length;
  b.durum.osgb401Kalan = 1;
  const satirlar4 = await b.ISG.bulut.pilot.osgbListele('?select=id');
  ok(uclari(b.gunluk, 'grant_type=refresh_token').length === refreshOnce4 + 1,
    'T4: 401 → TEK refresh_token isteği atıldı',
    String(uclari(b.gunluk, 'grant_type=refresh_token').length - refreshOnce4));
  const refreshIstek = uclari(b.gunluk, 'grant_type=refresh_token').slice(-1)[0] || {};
  ok(refreshIstek.yontem === 'POST' && refreshIstek.govde &&
    refreshIstek.govde.refresh_token === ILK_REFRESH &&
    refreshIstek.basliklar.apikey === ANON_JWT,
    'T4: yenileme POST + refresh_token + publishable apikey',
    JSON.stringify(refreshIstek.govde));
  const osgbTumu4 = uclari(b.gunluk, '/rest/v1/isg_osgb');
  ok(osgbTumu4.length === osgbOnce4 + 2,
    'T4: istek bir kez yinelendi (toplam 2 veri isteği)',
    String(osgbTumu4.length - osgbOnce4));
  const ilkDeneme = osgbTumu4[osgbOnce4] || { basliklar: {} };
  const ikinciDeneme = osgbTumu4[osgbOnce4 + 1] || { basliklar: {} };
  ok(ilkDeneme.basliklar.Authorization === 'Bearer ' + ILK_TOKEN &&
    ikinciDeneme.basliklar.Authorization === 'Bearer ' + YENI_TOKEN,
    'T4: yeniden deneme YENİ access_token ile gitti',
    ikinciDeneme.basliklar.Authorization);
  ok(Array.isArray(satirlar4) && satirlar4.length === 1 && satirlar4[0].id === OSGB_UUID,
    'T4: yenileme sonrası okuma sonucu döndü', JSON.stringify(satirlar4));
  ok(b.ISG.giris.pilotTokenAl() === YENI_TOKEN && b.ISG.giris.pilotOturumAcik() === true,
    'T4: yeni token bellekte (oturum açık)');

  /* --- T5: 401 + yenileme başarısız → FAIL-CLOSED (anon fallback YOK) --- */
  const c = await pilotGiris(pencereKur());
  const refreshOnce5 = uclari(c.gunluk, 'grant_type=refresh_token').length;
  c.durum.osgb401Kalan = 1;
  c.durum.refreshDurum = 401;
  c.durum.refreshGovde = {
    message: 'internal secret detail', error_description: 'refresh sizinti',
    hint: 'pilot@test.local'
  };
  const hata5 = await hataYakala(() => c.ISG.bulut.pilot.osgbListele('?select=id'));
  ok(!!hata5 && hata5.tur === 'oturum_yok',
    'T5: 401 + yenileme reddi → oturum_yok (fail-closed)', hata5 && hata5.tur);
  ok(!!hata5 && !/internal secret|sizinti|pilot@test\.local|jwt expired/i.test(String(hata5.message)),
    'T5: sunucu hata gövdesi taşınmadı', hata5 && hata5.message);
  ok(uclari(c.gunluk, 'grant_type=refresh_token').length === refreshOnce5 + 1,
    'T5: yenileme YALNIZ BİR kez denendi',
    String(uclari(c.gunluk, 'grant_type=refresh_token').length - refreshOnce5));
  ok(c.ISG.giris.pilotTokenAl() === null && c.ISG.giris.pilotOturumAcik() === false &&
    c.ISG.bulut.pilot.oturumVar() === false,
    'T5: oturum durumu temizlendi (yeniden giriş gerekir)');
  ok(c.ISG.bulut.pilot.sonKapsam() === null,
    'T5: oturumsuz kapsam önbelleği dönmez');
  const osgbOnce5 = uclari(c.gunluk, '/rest/v1/isg_osgb').length;
  const hata5b = await hataYakala(() => c.ISG.bulut.pilot.isyeriListele('?select=id'));
  ok(!!hata5b && hata5b.tur === 'oturum_yok' &&
    uclari(c.gunluk, '/rest/v1/isg_osgb').length === osgbOnce5,
    'T5: fail-closed sonrası yeni veri isteği atılmadı', hata5b && hata5b.tur);
  ok(c.gunluk.every((k) => k.url.indexOf('/auth/v1/') >= 0 ||
    /^Bearer /.test(String(k.basliklar.Authorization || ''))),
    'T5: hiçbir istek Authorization başlığı olmadan (anon) atılmadı');
  ok(uclari(c.gunluk, '/rest/v1/isg_veri').length === 0,
    'T5: anon fallback olarak isg_veri yoluna da gidilmedi');

  /* --- T6: yenileme sonrası ikinci 401 → döngü yok --- */
  const d = await pilotGiris(pencereKur());
  const osgbOnce6 = uclari(d.gunluk, '/rest/v1/isg_osgb').length;
  const refreshOnce6 = uclari(d.gunluk, 'grant_type=refresh_token').length;
  d.durum.osgb401Kalici = true;
  const hata6 = await hataYakala(() => d.ISG.bulut.pilot.osgbListele('?select=id'));
  ok(!!hata6 && hata6.tur === 'oturum_yok',
    'T6: yenileme sonrası ikinci 401 → oturum_yok (sonsuz döngü yok)',
    hata6 && hata6.tur);
  ok(uclari(d.gunluk, 'grant_type=refresh_token').length === refreshOnce6 + 1,
    'T6: ikinci 401 yeni yenileme başlatmadı',
    String(uclari(d.gunluk, 'grant_type=refresh_token').length - refreshOnce6));
  ok(uclari(d.gunluk, '/rest/v1/isg_osgb').length === osgbOnce6 + 2,
    'T6: veri isteği en fazla iki kez denendi',
    String(uclari(d.gunluk, '/rest/v1/isg_osgb').length - osgbOnce6));

  /* --- T7: eski GitHub Pages / yerel mod DEĞİŞMEDİ --- */
  const e = pencereKur({ kimlik: ESKI_PROJE_KIMLIGI });
  ok(e.ISG.bulut.pilot.modu() === false && e.ISG.giris.pilotModu() === false,
    'T7: eski proje kimliğinde pilot katman KAPALI');
  const eskiYonetici = e.ISG.depo.kullaniciEpostaBul('mehmetkurt0948@gmail.com');
  eskiYonetici.tumIsyerleri = true;
  e.ISG.depo.kaydet();
  e.ISG.yetki.oturumAc(eskiYonetici);
  const kapsamHatasi7 = await hataYakala(() => e.ISG.bulut.pilot.kapsamOku());
  ok(!!kapsamHatasi7 && kapsamHatasi7.tur === 'pilot_yok',
    'T7: eski modda kapsamOku pilot_yok ile reddedildi', kapsamHatasi7 && kapsamHatasi7.tur);
  const yazmaHatasi7 = await hataYakala(() => e.ISG.bulut.pilot.isyeriKaydet(
    { id: 'iy-1', ad: 'Deneme İşyeri', tehlikeSinifi: 'az' }, 'ekle'));
  ok(!!yazmaHatasi7 && yazmaHatasi7.tur === 'pilot_yok',
    'T7: eski modda isyeriKaydet pilot_yok ile reddedildi', yazmaHatasi7 && yazmaHatasi7.tur);
  e.ISG.uygulama.girisSonrasi();
  await bekle(160);
  e.pencere.location.hash = '#isyerleri';
  await bekle(160);
  const eskiYeni = e.doc.querySelector('[data-islem="isyeri-yeni"]');
  ok(!!eskiYeni, 'T7: eski modda işyeri ekle düğmesi çizildi');
  eskiYeni.click();
  await bekle(120);
  const eskiForm = e.doc.getElementById('isyeriForm');
  eskiForm.elements.ad.value = 'Eski Mod İşyeri';
  eskiForm.elements.tehlikeSinifi.value = 'tehlikeli';
  eskiForm.dispatchEvent(new e.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(220);
  ok(e.ISG.depo.al().isyerleri.some((i) => i.ad === 'Eski Mod İşyeri'),
    'T7: eski modda işyeri kaydı yerelde çalışıyor');
  ok(uclari(e.gunluk, '/rest/v1/isg_isyeri').length === 0 &&
    uclari(e.gunluk, '/rest/v1/isg_denetim_iz').length === 0 &&
    uclari(e.gunluk, '/rest/v1/isg_osgb').length === 0 &&
    uclari(e.gunluk, '/auth/v1/').length === 0,
    'T7: eski modda pilot tablolara/Auth\'a tek istek bile gitmedi',
    JSON.stringify(e.gunluk.map((k) => k.url)));
  ok(e.pencere.localStorage.getItem('isgtakip.pilot.esleme') === null,
    'T7: eski modda pilot eşleme defteri yazılmadı');

  /* --- T8: kaynak taraması --- */
  const bulutKaynak = dosyaOku('assets/js/bulut.js');
  const uygulamaKaynak = dosyaOku('assets/js/uygulama.js');
  ok(/function pilotIstekYenilemeli/.test(bulutKaynak) &&
    (bulutKaynak.match(/g\.pilotTokenYenile\(\)/g) || []).length === 1,
    'T8: bulut.js içinde pilotTokenYenile yalnız TEK noktadan çağrılıyor');
  ok(/function pilotGuncelle/.test(bulutKaynak) &&
    /PILOT_TEHLIKE_ESLEME/.test(bulutKaynak) && /cok_tehlikeli/.test(bulutKaynak),
    'T8: PATCH kapısı ve 02 tehlike sınıfı eşlemesi kaynakta tanımlı');
  const izBlok = (bulutKaynak.match(/var izGirdi = \{[\s\S]*?\};/) || [''])[0];
  ok(izBlok.length > 0 && izBlok.indexOf('zaman') < 0 &&
    /modul: 'isyeri'/.test(izBlok) && /tur: guncelleme \? 'duzenle' : 'ekle'/.test(izBlok),
    'T8: denetim izi girdisi `zaman` taşımıyor; modul isyeri + tur ekle/duzenle',
    izBlok);
  ok(/pilotIsyeriYazTetikle\(kaydedilen, mevcutKayit \? 'duzenle' : 'ekle'\)/.test(uygulamaKaynak),
    'T8: işyeri formu kaydı pilot yazma akışına bağlı');
  ok(/pilotKapsamOkuTetikle\(\);/.test(uygulamaKaynak) &&
    /function pilotKapsamOkuTetikle\(\)[\s\S]*?!pilot\.modu\(\)[\s\S]*?return;/.test(uygulamaKaynak),
    'T8: giriş sonrası kapsam okuması pilot mod kapısına bağlı');
  ok(!/console\.(log|info|warn|error)[^\n]*token/i.test(bulutKaynak) &&
    !/console\.(log|info|warn|error)[^\n]*token/i.test(uygulamaKaynak),
    'T8: token console ile loglanmıyor');
  ok(depoMetni(a.pencere).indexOf(ILK_TOKEN) < 0 &&
    depoMetni(a.pencere).indexOf(ILK_REFRESH) < 0 &&
    depoMetni(a.pencere).indexOf(YENI_TOKEN) < 0,
    'T8: access/refresh token hiçbir aşamada localStorage içine yazılmadı');

  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  hepsiniKapat();
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});
