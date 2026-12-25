/* İSG Takip Merkezi — GECE-06 (P0-B.5e) pilot oturum yenileme testi
   (sahte Supabase GoTrue/PostgREST; canlı ağa istek GİTMEZ).

   Kanıtlanan davranışlar:
     R1) Giriş yanıtındaki `refresh_token` ve `expires_in` YALNIZ bellekte
         tutulur; localStorage/sessionStorage içine access ya da refresh token
         YAZILMAZ.
     R2) `ISG.giris.pilotTokenYenile()` `/auth/v1/token?grant_type=refresh_token`
         ucuna POST atar, yeni access_token'ı belleğe alır, rotasyonlu
         refresh_token'ı kullanır; sonraki veri isteği YENİ token'ı taşır.
     R3) Eşzamanlı iki yenileme çağrısı tek HTTP isteği yapar (tek uçuş).
     R4) 401 → FAIL-CLOSED: access + refresh token, bitiş zamanı ve zamanlayıcı
         temizlenir, sabit metinli hata reddedilir, sunucu hata gövdesi
         taşınmaz, ikinci yenileme isteği atılmaz ve veri isteği `oturum_yok`
         ile reddedilir (anon isteği YOK).
     R5) 400 / ağ hatası / access_token'sız 200 → aynı fail-closed davranışı.
     R6) Süresi geçmiş access_token `pilotTokenAl()` tarafından VERİLMEZ;
         refresh_token varsa arka planda bir kez yenilenir (başarısızsa
         oturum tamamen kapanır).
     R7) Proaktif zamanlayıcı, süre dolmadan önce yenileme dener.
     R8) Çıkışta refresh_token da silinir; çıkıştan sonra yenileme isteği atılmaz.
     R9) Eski GitHub Pages / yerel mod DEĞİŞMEDİ: yenileme çağrısı istek atmaz.
     R10) Kaynak taraması: token/refresh sırrı loglanmaz, depoya yazılmaz.

   Çalıştırma: node test/p3_pilot_refresh_test.js */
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
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_eslesme, yol) {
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
const ILK_TOKEN = 'tok-ilk-A';
const ILK_REFRESH = 'refresh-tok-A1';
const YENI_TOKEN = 'tok-yeni-B';
const YENI_REFRESH = 'refresh-tok-B2';
const UCUNCU_TOKEN = 'tok-ucuncu-C';
const UCUNCU_REFRESH = 'refresh-tok-C3';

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
function pencereKur(secenek) {
  const sec = secenek || {};
  const sanal = new VirtualConsole();
  sanal.on('jsdomError', (e) => { if (!/Not implemented/.test(String(e && e.message))) { console.log('JSDOMERR: ' + (e && e.message)); } });
  const dom = new JSDOM(indexMetni, {
    url: 'https://pilot.example/',
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: sanal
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
      id: 'uy-1', user_id: AUTH_UID, osgb_id: 'osgb-1', rol: 'sistemYoneticisi',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    osgbSatirlari: [{ id: 'osgb-1', ad: 'Pilot OSGB', aktif: true }]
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
    if (url.indexOf('/auth/v1/user') >= 0) { return Promise.resolve(yanitla({ id: AUTH_UID }, 200)); }
    if (url.indexOf('/rest/v1/isg_uyelik') >= 0) {
      return Promise.resolve(yanitla(durum.uyelikSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_osgb') >= 0) {
      return Promise.resolve(yanitla(durum.osgbSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_veri') >= 0) { return Promise.resolve(yanitla([], 200)); }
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
  const form = belge.getElementById('girisForm');
  form.dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
  return form;
}

/* Pilot girişi tamamlanır (token + refresh_token bellekte). */
async function pilotGiris(kurulum) {
  formuGonder(kurulum.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(220);
  return kurulum;
}

function depoMetni(pencere, ad) {
  const depo = pencere[ad || 'localStorage'];
  const parcalar = [];
  for (let i = 0; i < depo.length; i += 1) {
    const anahtar = depo.key(i);
    parcalar.push(String(anahtar) + '=' + String(depo.getItem(anahtar)));
  }
  return parcalar.join('\n');
}

function uclari(gunluk, parca) {
  return gunluk.filter((k) => k.url.indexOf(parca) >= 0);
}

async function hataYakala(islev) {
  try { await islev(); } catch (hata) { return hata; }
  return null;
}
(async function main() {
  const GIRIS_UCU = 'grant_type=refresh_token';

  /* --- R1: giriş sonrası refresh_token yalnız bellekte --- */
  const a = await pilotGiris(pencereKur());
  ok(a.ISG.giris.pilotModu() === true, 'R1: pilot mod etkin');
  ok(a.ISG.giris.pilotTokenAl() === ILK_TOKEN, 'R1: giriş sonrası access_token bellekte',
    a.ISG.giris.pilotTokenAl());
  ok(typeof a.ISG.giris.pilotTokenYenile === 'function', 'R1: pilotTokenYenile dışa açık');
  ok(uclari(a.gunluk, 'grant_type=password').length === 1,
    'R1: giriş için tek Auth isteği atıldı');
  ok(a.gunluk.every((k) => k.url.indexOf('https://pilot-test.supabase.co/') === 0),
    'R1: tüm istekler pilot projeye gitti');
  ok(depoMetni(a.pencere).indexOf(ILK_TOKEN) < 0 &&
    depoMetni(a.pencere).indexOf(ILK_REFRESH) < 0,
    'R1: access_token ve refresh_token localStorage içine YAZILMADI');
  ok(depoMetni(a.pencere, 'sessionStorage').indexOf(ILK_REFRESH) < 0 &&
    depoMetni(a.pencere, 'sessionStorage').indexOf(ILK_TOKEN) < 0,
    'R1: sessionStorage içine de yazılmadı');

  /* --- R2: başarılı yenileme + rotasyon + yeni token'la veri okuması --- */
  const y1 = await a.ISG.giris.pilotTokenYenile();
  ok(!!y1 && y1.token === YENI_TOKEN, 'R2: yenileme yeni access_token döndürdü',
    JSON.stringify(y1));
  const r1 = uclari(a.gunluk, GIRIS_UCU)[0];
  ok(!!r1 && r1.yontem === 'POST' &&
    r1.url === 'https://pilot-test.supabase.co/auth/v1/token?grant_type=refresh_token',
    'R2: yenileme POST + pilot proje adresi', r1 && r1.url);
  ok(!!r1 && r1.govde && r1.govde.refresh_token === ILK_REFRESH,
    'R2: gövdede refresh_token gönderildi', r1 && JSON.stringify(r1.govde));
  ok(!!r1 && r1.basliklar.apikey === ANON_JWT &&
    r1.basliklar['Content-Type'] === 'application/json',
    'R2: apikey publishable + JSON içerik tipi', r1 && JSON.stringify(r1.basliklar));
  ok(!!r1 && JSON.stringify(r1.basliklar).indexOf(ILK_TOKEN) < 0 &&
    JSON.stringify(r1.govde).indexOf(ILK_TOKEN) < 0,
    'R2: eski access_token yenileme isteğinde başlık/gövdeye karışmadı');
  ok(a.ISG.giris.pilotTokenAl() === YENI_TOKEN, 'R2: pilotTokenAl yeni token\'ı veriyor',
    a.ISG.giris.pilotTokenAl());
  ok(depoMetni(a.pencere).indexOf(YENI_TOKEN) < 0 &&
    depoMetni(a.pencere).indexOf(YENI_REFRESH) < 0,
    'R2: yenilenen token\'lar da depoya yazılmadı');

  /* veri isteği yeni access_token'ı taşır */
  await a.ISG.bulut.pilot.osgbListele('?select=id,ad');
  const veriIstek = uclari(a.gunluk, '/rest/v1/isg_osgb').slice(-1)[0];
  ok(!!veriIstek && veriIstek.basliklar.Authorization === 'Bearer ' + YENI_TOKEN,
    'R2: sonraki veri isteği YENİ access_token ile gitti',
    veriIstek && veriIstek.basliklar.Authorization);

  /* rotasyon: ikinci yenileme yeni refresh_token'ı kullanır */
  a.durum.refreshGovde = {
    access_token: UCUNCU_TOKEN, refresh_token: UCUNCU_REFRESH, expires_in: 3600
  };
  await a.ISG.giris.pilotTokenYenile();
  const r2 = uclari(a.gunluk, GIRIS_UCU).slice(-1)[0];
  ok(!!r2 && r2.govde && r2.govde.refresh_token === YENI_REFRESH,
    'R2: rotasyon — ikinci yenileme yeni refresh_token ile gitti',
    r2 && JSON.stringify(r2.govde));
  ok(a.ISG.giris.pilotTokenAl() === UCUNCU_TOKEN, 'R2: üçüncü token bellekte',
    a.ISG.giris.pilotTokenAl());

  /* --- R3: tek uçuş (eşzamanlı iki çağrı tek istek) --- */
  const c = await pilotGiris(pencereKur());
  const p1 = c.ISG.giris.pilotTokenYenile();
  const p2 = c.ISG.giris.pilotTokenYenile();
  ok(p1 === p2, 'R3: eşzamanlı çağrılar aynı Promise\'i paylaşıyor');
  await p1; await p2;
  ok(uclari(c.gunluk, GIRIS_UCU).length === 1,
    'R3: iki çağrı için tek HTTP isteği atıldı',
    String(uclari(c.gunluk, GIRIS_UCU).length));
  ok(c.ISG.giris.pilotTokenAl() === YENI_TOKEN, 'R3: token yenilendi');

  /* --- R4: 401 (refresh token geçersiz/süresi dolmuş) → tam temizlik --- */
  const d = await pilotGiris(pencereKur());
  d.durum.refreshDurum = 401;
  d.durum.refreshGovde = {
    message: 'internal secret detail', error_description: 'refresh sizinti',
    hint: 'pilot@test.local'
  };
  const hata401 = await hataYakala(() => d.ISG.giris.pilotTokenYenile());
  ok(!!hata401 && hata401.tur === 'oturum_yok',
    'R4: 401 → oturum_yok ile reddedildi', hata401 && hata401.tur);
  ok(!!hata401 && /süresi doldu/.test(String(hata401.mesaj)) &&
    !/internal secret|sizinti|pilot@test\.local|401/.test(String(hata401.mesaj)),
    'R4: sabit hata metni; sunucu gövdesi/kodu taşınmadı', hata401 && hata401.mesaj);
  ok(d.ISG.giris.pilotTokenAl() === null, 'R4: access_token temizlendi');
  const dSayi = uclari(d.gunluk, GIRIS_UCU).length;
  const hata401b = await hataYakala(() => d.ISG.giris.pilotTokenYenile());
  ok(!!hata401b && hata401b.tur === 'oturum_yok' &&
    uclari(d.gunluk, GIRIS_UCU).length === dSayi,
    'R4: refresh_token de silindi — ikinci yenileme isteği ATILMADI',
    String(uclari(d.gunluk, GIRIS_UCU).length) + '/' + dSayi);
  /* FAZ-3.2: giriş sonrası ilk kapsam okuması (`isg_osgb` + `isg_isyeri`)
     oturum açıkken bir kez istek atar; fail-closed sonrası YENİ istek
     atılmadığını sayım farkıyla doğrularız. */
  const okumaOncesiOsgbSayisi = uclari(d.gunluk, '/rest/v1/isg_osgb').length;
  const okuma401 = await hataYakala(() => d.ISG.bulut.pilot.osgbListele('?select=id'));
  ok(!!okuma401 && okuma401.tur === 'oturum_yok' &&
    uclari(d.gunluk, '/rest/v1/isg_osgb').length === okumaOncesiOsgbSayisi,
    'R4: FAIL-CLOSED — veri isteği atılmadı, oturum_yok', okuma401 && okuma401.tur);
  ok(d.ISG.bulut.ozet().metin === 'Pilot bulut · oturum gerekli',
    'R4: durum satırı "oturum gerekli"', d.ISG.bulut.ozet().metin);
  ok(d.ISG.bulut.pilot.oturumVar() === false, 'R4: bulut katmanı oturumu kapalı görüyor');

  /* --- R5: 400 / ağ hatası / boş gövde → aynı fail-closed davranışı --- */
  const e400 = await pilotGiris(pencereKur());
  e400.durum.refreshDurum = 400;
  const hata400 = await hataYakala(() => e400.ISG.giris.pilotTokenYenile());
  ok(!!hata400 && hata400.tur === 'oturum_yok' && e400.ISG.giris.pilotTokenAl() === null,
    'R5: 400 → fail-closed (token temizlendi)');

  const eAg = await pilotGiris(pencereKur());
  eAg.durum.refreshAgHatasi = true;
  const hataAg = await hataYakala(() => eAg.ISG.giris.pilotTokenYenile());
  ok(!!hataAg && hataAg.tur === 'oturum_yok' && eAg.ISG.giris.pilotTokenAl() === null,
    'R5: ağ hatası → fail-closed (token temizlendi)');
  const agSonra = await hataYakala(() => eAg.ISG.giris.pilotTokenYenile());
  ok(!!agSonra && uclari(eAg.gunluk, GIRIS_UCU).length === 1,
    'R5: ağ hatasından sonra yenileme tekrar denenmedi (refresh_token silindi)',
    String(uclari(eAg.gunluk, GIRIS_UCU).length));

  const eBos = await pilotGiris(pencereKur());
  eBos.durum.refreshGovde = {};
  const hataBos = await hataYakala(() => eBos.ISG.giris.pilotTokenYenile());
  ok(!!hataBos && hataBos.tur === 'oturum_yok' && eBos.ISG.giris.pilotTokenAl() === null,
    'R5: access_token içermeyen 200 yanıtı → fail-closed');

  /* --- R6: süresi geçmiş access_token verilmez; arka planda yenilenir --- */
  const f = await pilotGiris(pencereKur());
  const gercekNow = f.pencere.Date.now.bind(f.pencere.Date);
  f.pencere.Date.now = function () { return gercekNow() + (2 * 3600 * 1000); };
  ok(f.ISG.giris.pilotTokenAl() === null,
    'R6: süresi geçmiş access_token VERİLMEDİ (fail-closed)');
  await bekle(160);
  ok(f.ISG.giris.pilotTokenAl() === YENI_TOKEN,
    'R6: arka plan yenilemesi yeni token\'ı aldı', f.ISG.giris.pilotTokenAl());
  ok(uclari(f.gunluk, GIRIS_UCU).length === 1,
    'R6: tek arka plan yenileme isteği atıldı', String(uclari(f.gunluk, GIRIS_UCU).length));

  /* süre doldu + yenileme reddedilirse oturum tamamen kapanır */
  const f2 = await pilotGiris(pencereKur());
  f2.durum.refreshDurum = 401;
  const gercekNow2 = f2.pencere.Date.now.bind(f2.pencere.Date);
  f2.pencere.Date.now = function () { return gercekNow2() + (2 * 3600 * 1000); };
  ok(f2.ISG.giris.pilotTokenAl() === null, 'R6: süresi geçmiş token yine verilmedi');
  await bekle(160);
  ok(f2.ISG.giris.pilotTokenAl() === null,
    'R6: başarısız arka plan yenilemesi sonrası token yok');
  const f2Hata = await hataYakala(() => f2.ISG.giris.pilotTokenYenile());
  ok(!!f2Hata && f2Hata.tur === 'oturum_yok' && uclari(f2.gunluk, GIRIS_UCU).length === 1,
    'R6: başarısız yenilemeden sonra tekrar denenmedi',
    String(uclari(f2.gunluk, GIRIS_UCU).length));

  /* --- R7: proaktif zamanlayıcı (süre dolmadan önce yenileme) --- */
  const g = pencereKur();
  g.durum.tokenGovde.expires_in = 30; /* eşik (60 sn) altında → hemen yenileme */
  await pilotGiris(g);
  await bekle(220);
  ok(uclari(g.gunluk, GIRIS_UCU).length === 1, 'R7: zamanlayıcı proaktif yenileme isteği attı',
    String(uclari(g.gunluk, GIRIS_UCU).length));
  ok(g.ISG.giris.pilotTokenAl() === YENI_TOKEN,
    'R7: proaktif yenileme sonrası yeni token bellekte', g.ISG.giris.pilotTokenAl());
  ok(depoMetni(g.pencere).indexOf(ILK_REFRESH) < 0 &&
    depoMetni(g.pencere).indexOf(YENI_REFRESH) < 0,
    'R7: proaktif yenilemede de token\'lar depoya yazılmadı');

  /* --- R8: çıkış refresh_token'ı da siler --- */
  const h = await pilotGiris(pencereKur());
  h.ISG.giris.cikis();
  await bekle(200);
  ok(h.ISG.giris.pilotTokenAl() === null, 'R8: çıkışta access_token temizlendi');
  const cikisSonrasi = await hataYakala(() => h.ISG.giris.pilotTokenYenile());
  ok(!!cikisSonrasi && cikisSonrasi.tur === 'oturum_yok' &&
    uclari(h.gunluk, GIRIS_UCU).length === 0,
    'R8: çıkıştan sonra refresh_token ile istek ATILMADI',
    String(uclari(h.gunluk, GIRIS_UCU).length));
  ok(uclari(h.gunluk, '/auth/v1/logout').length === 1,
    'R8: sunucu oturumu kapatma isteği yine atıldı');

  /* --- R9: eski GitHub Pages / yerel mod değişmedi --- */
  const i = pencereKur({ kimlik: ESKI_PROJE_KIMLIGI });
  ok(i.ISG.giris.pilotModu() === false, 'R9: eski modda pilot mod kapalı');
  const eskiHata = await hataYakala(() => i.ISG.giris.pilotTokenYenile());
  ok(!!eskiHata && eskiHata.tur === 'oturum_yok' &&
    uclari(i.gunluk, GIRIS_UCU).length === 0 &&
    uclari(i.gunluk, '/auth/v1/token').length === 0,
    'R9: eski modda yenileme HİÇ Auth token isteği atmadı',
    String(i.gunluk.length) + ' istek / ' + JSON.stringify(i.gunluk.map((k) => k.url)));
  ok(depoMetni(i.pencere).indexOf(ILK_REFRESH) < 0,
    'R9: eski modda depoda refresh token yok');

  /* --- R11 (FAZ-3.5 / B-5): refresh_token YOKKEN süresi geçmiş token --- */
  const b5 = pencereKur();
  delete b5.durum.tokenGovde.refresh_token;
  await pilotGiris(b5);
  ok(b5.ISG.giris.pilotTokenAl() === ILK_TOKEN && b5.ISG.giris.pilotOturumAcik() === true,
    'R11: refresh_token olmayan oturumda token okunur ve "açık oturum" true');
  const gercekNowB5 = b5.pencere.Date.now.bind(b5.pencere.Date);
  b5.pencere.Date.now = function () { return gercekNowB5() + (2 * 3600 * 1000); };
  ok(b5.ISG.giris.pilotOturumAcik() === false,
    'B-5: süresi geçmiş access_token "açık oturum" SAYILMIYOR');
  ok(b5.ISG.giris.pilotTokenAl() === null,
    'B-5: süresi geçmiş token verilmedi (fail-closed)');
  await bekle(140);
  ok(uclari(b5.gunluk, GIRIS_UCU).length === 0,
    'B-5: refresh_token yokken yenileme isteği ATILMADI (ağ yok)',
    String(uclari(b5.gunluk, GIRIS_UCU).length));
  ok(b5.ISG.giris.pilotOturumAcik() === false && b5.ISG.bulut.pilot.oturumVar() === false,
    'B-5: temizlik sonrası arayüz kapısı ve veri kapısı birlikte kapalı');
  const b5OncekiIstek = b5.gunluk.length;
  ok(b5.ISG.giris.pilotTokenAl() === null && b5.gunluk.length === b5OncekiIstek,
    'B-5: ikinci okuma da null; bellekte yarım oturum kalmadı, yeni istek doğmadı');
  ok(b5.ISG.bulut.ozet().metin === 'Pilot bulut · oturum gerekli' &&
    b5.ISG.bulut.ozet().yazmaKapali === true,
    'B-5: durum satırı "oturum gerekli" ve yazma kapalı',
    b5.ISG.bulut.ozet().metin);

  /* --- R10: kaynak taraması (sır loglanmaz / depoya yazılmaz) --- */
  const kaynak = dosyaOku('assets/js/giris.js');
  ok(/function pilotTokenYenile/.test(kaynak) &&
    /grant_type=refresh_token/.test(kaynak),
    'R10: yenileme ucu kaynakta tanımlı');
  ok(!/(localStorage|sessionStorage)[^\n]*(refresh|access_token)/i.test(kaynak) &&
    !/setItem\([^\n]*(refresh|token)/i.test(kaynak),
    'R10: token/refresh_token hiçbir depoya yazılmıyor');
  ok(!/console\.(log|info|warn|error)[^\n]*(token|refresh)/i.test(kaynak),
    'R10: token/refresh console ile loglanmıyor');
  ok(/pilotTokenYenile: pilotTokenYenile/.test(kaynak) &&
    /pilotOturumDurumunuTemizle\(\)/.test(kaynak),
    'R10: yenileme ve tekil temizlik kapıları kaynakta bağlı');

  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  hepsiniKapat();
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});




