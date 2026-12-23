/* İSG Takip Merkezi — FAZ-1 pilot Supabase Auth giriş testi
   (sahte Supabase GoTrue/PostgREST; canlı ağa istek GİTMEZ).

   Kanıtlanan davranışlar:
    1) Pilot modda (ISG_KIMLIK + url/anahtar geçerli + sifreAktarimi === false)
       `Oturum aç` formu `POST /auth/v1/token?grant_type=password` çağırır; dönen
       `access_token` ile `GET /rest/v1/isg_uyelik` sorgulanır ve aktif üyelik
       varsa oturum AÇILIR (yerel şifre yazılmaz).
    2) Yanlış şifre / 400-401 → tek genel hata metni; hesap envanteri ifşa
       edilmez, sunucu hata gövdesi (message/error_description) taşınmaz.
    3) Auth başarılı ama `isg_uyelik` boş / pasif / başka kullanıcıya ait →
       FAIL-CLOSED: oturum açılmaz, açılan Auth oturumu kapatılır.
    4) Çıkış: `POST /auth/v1/logout` çağrılır + istemci token'ı temizlenir.
    5) Şifre sıfırlama: pilot modda `POST /auth/v1/recover` + genel onay metni.
    6) Eski yerel / GitHub Pages modu (ISG_KIMLIK yok, `sifreAktarimi !== false`
       ya da dondurulmuş eski proje kimliği) DEĞİŞMEDEN çalışır.

   Çalıştırma: node test/p1_supabase_auth_test.js */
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

/* Sentetik kimlikler: gerçek proje/anahtar/kullanıcı KULLANILMAZ.
   O-1 (FAZ-1b): anahtar biçimi artık FAIL-CLOSED denetlenir; bu yüzden
   publishable anahtar, legacy JWT biçiminde ve `role: 'anon'` gövdesiyle
   verilir. İmza gerçek değildir; canlı ağa istek gitmez. */
const JWT_BASLIK = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
const ANON_JWT = JWT_BASLIK + '.eyJyb2xlIjoiYW5vbiJ9.pilot-test-imza-0123456789';
const SERVICE_JWT = JWT_BASLIK + '.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.pilot-test-imza-0123456789';
const YETKILI_JWT = JWT_BASLIK + '.eyJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.pilot-test-imza-0123456789';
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
  sanal.on('jsdomError', () => { /* gezinme uyarıları testi etkilemez */ });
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
  /* Bulut eşitlemesi bu testin konusu değil: kapatılır. Kimlik yine tanımlı
     kalır; pilot mod koşulu bundan etkilenmez. */
  pencere.localStorage.setItem('isgtakip.bulut.kapali', '1');

  const gunluk = [];
  const durum = {
    tokenDurum: 200,
    tokenGovde: {
      access_token: 'tok-1', refresh_token: 'r1', expires_in: 3600,
      user: { id: AUTH_UID, email: 'pilot@test.local', user_metadata: { ad_soyad: 'Pilot Yönetici', gorev: 'Sistem yöneticisi' } }
    },
    uyelikDurum: 200,
    uyelikSatirlari: [{ id: 'uy-1', user_id: AUTH_UID, osgb_id: 'osgb-1', rol: 'sistemYoneticisi', nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true }],
    recoverDurum: 200,
    cevrimdisi: false
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    const govde = (istek && istek.body) ? JSON.parse(istek.body) : null;
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
    if (durum.cevrimdisi) { return Promise.reject(new TypeError('Failed to fetch')); }
    if (url.indexOf('/auth/v1/token?grant_type=password') >= 0) { return Promise.resolve(yanitla(durum.tokenGovde, durum.tokenDurum)); }
    if (url.indexOf('/auth/v1/logout') >= 0) { return Promise.resolve(yanitla({}, 204)); }
    if (url.indexOf('/auth/v1/recover') >= 0) { return Promise.resolve(yanitla({}, durum.recoverDurum)); }
    if (url.indexOf('/rest/v1/isg_uyelik') >= 0) { return Promise.resolve(yanitla(durum.uyelikSatirlari, durum.uyelikDurum)); }
    return Promise.resolve(yanitla({ message: 'beklenmeyen uc' }, 404));
  };

  const kimlik = sec.kimlik === undefined ? PILOT_KIMLIK : sec.kimlik;
  ISG_SCRIPTLER.forEach((yol) => {
    pencere.eval(dosyaOku(yol));
    if (/bulut-kimlik\.js$/.test(yol)) {
      /* Gömülü (eski proje) kimlik, senaryonun kimliğiyle değiştirilir. */
      pencere.eval('window.ISG_KIMLIK = ' + JSON.stringify(kimlik) + ';');
    }
  });
  /* Giriş katmanı (kabuk) ilk açılışta kurulur; jsdom'da DOMContentLoaded
     henüz tetiklenmediği için giriş ekranı elle başlatılır. */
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

function uyariMetni(pencere) {
  const kutu = pencere.document.getElementById('girisUyari');
  return kutu ? String(kutu.textContent || '') : '';
}

function depoDegerleri(pencere) {
  const depo = pencere.localStorage;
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

(async function main() {
  /* --- S1: pilot modda gerçek Auth + aktif üyelik → oturum açılır --- */
  const a = pencereKur();
  ok(a.ISG.giris.pilotModu() === true, 'S1: pilot mod etkin (kimlik + url/anahtar + sifreAktarimi=false)');
  ok(a.ISG.yetki.oturum() === null, 'S1: açılışta oturum yok');
  formuGonder(a.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(180);
  ok(!!a.ISG.yetki.oturum(), 'S1: pilot modda oturum açıldı');
  ok(!!a.ISG.yetki.oturum() && a.ISG.yetki.oturum().rol === 'sistemYoneticisi',
    'S1: rol isg_uyelik satırından geldi', a.ISG.yetki.oturum() && a.ISG.yetki.oturum().rol);
  ok(!!a.ISG.yetki.oturum() && a.ISG.yetki.oturum().eposta === 'pilot@test.local',
    'S1: oturum e-postası doğru', a.ISG.yetki.oturum() && a.ISG.yetki.oturum().eposta);
  const tokenIstek = uclari(a.gunluk, '/auth/v1/token?grant_type=password')[0];
  ok(!!tokenIstek && tokenIstek.yontem === 'POST' &&
    tokenIstek.basliklar.apikey === PILOT_KIMLIK.anahtar &&
    tokenIstek.basliklar['Content-Type'] === 'application/json',
    'S1: token isteği apikey + JSON gövdeyle POST edildi');
  ok(!!tokenIstek && tokenIstek.govde.email === 'pilot@test.local' && tokenIstek.govde.password === 'dogru-sifre',
    'S1: token isteği e-posta/şifre gövdesini taşıyor');
  const uyelikIstek = uclari(a.gunluk, '/rest/v1/isg_uyelik')[0];
  ok(!!uyelikIstek && uyelikIstek.yontem === 'GET' &&
    uyelikIstek.basliklar.Authorization === 'Bearer tok-1',
    'S1: isg_uyelik sorgusu access_token ile (Authorization: Bearer) yapıldı');
  ok(!!uyelikIstek && /aktif=eq\.true/.test(uyelikIstek.url) &&
    uyelikIstek.url.indexOf('user_id=eq.' + AUTH_UID) >= 0,
    'S1: yalnız kendi + aktif üyeliği süzüldü', uyelikIstek && uyelikIstek.url);
  ok(a.ISG.giris.pilotOturumAcik() === true, 'S1: istemci oturum token\'ı bellekte tutuluyor');
  const yansima = a.ISG.depo.kullaniciBul('pilot-' + AUTH_UID);
  ok(!!yansima && yansima.pilot === true && !yansima.sifre,
    'S1: yerel yansıma PAROLASIZ yazıldı');
  ok(depoDegerleri(a.pencere).indexOf('tok-1') < 0,
    'S1: access_token localStorage\'a YAZILMADI');

  /* --- S2: yanlış şifre (400) → genel hata, ifşa yok --- */
  const b = pencereKur();
  b.durum.tokenDurum = 400;
  b.durum.tokenGovde = {
    error: 'invalid_grant',
    error_description: 'Invalid login credentials',
    msg: 'pilot@test.local kayıtlı değil'
  };
  formuGonder(b.pencere, 'pilot@test.local', 'yanlis-sifre');
  await bekle(180);
  ok(b.ISG.yetki.oturum() === null, 'S2: yanlış şifreyle oturum açılmadı');
  ok(uyariMetni(b.pencere) === 'E-posta veya şifre hatalı.',
    'S2: tek genel hata metni gösterildi', uyariMetni(b.pencere));
  ok(uyariMetni(b.pencere).indexOf('@') < 0 && uyariMetni(b.pencere).indexOf('kayıtlı') < 0 &&
    uyariMetni(b.pencere).indexOf('Invalid') < 0,
    'S2: hesap envanteri ve sunucu ayrıntısı ifşa edilmedi');
  ok(uclari(b.gunluk, '/rest/v1/isg_uyelik').length === 0,
    'S2: kimlik doğrulanmadan isg_uyelik sorgulanmadı');
  ok(b.ISG.depo.kullaniciBul('pilot-' + AUTH_UID) === null, 'S2: yerel yansıma yazılmadı');

  /* 401 de aynı genel metni vermeli */
  const b2 = pencereKur();
  b2.durum.tokenDurum = 401;
  b2.durum.tokenGovde = { error: 'invalid_grant' };
  formuGonder(b2.pencere, 'yok@test.local', 'yanlis-sifre');
  await bekle(180);
  ok(b2.ISG.yetki.oturum() === null && uyariMetni(b2.pencere) === 'E-posta veya şifre hatalı.',
    'S2b: 401 de aynı genel metinle reddedildi', uyariMetni(b2.pencere));

  /* --- S3: Auth başarılı ama aktif üyelik yok → fail-closed --- */
  const c = pencereKur();
  c.durum.uyelikSatirlari = [];
  formuGonder(c.pencere, 'uyesiz@test.local', 'dogru-sifre');
  await bekle(220);
  ok(c.ISG.yetki.oturum() === null, 'S3: aktif üyelik yoksa oturum AÇILMADI (fail-closed)');
  ok(uyariMetni(c.pencere).indexOf('aktif bir üyelik bulunamadı') >= 0,
    'S3: kullanıcıya üyelik yok mesajı verildi', uyariMetni(c.pencere));
  const cLogout = uclari(c.gunluk, '/auth/v1/logout');
  ok(cLogout.length === 1 && cLogout[0].basliklar.Authorization === 'Bearer tok-1',
    'S3: açılan Auth oturumu kapatıldı (POST /auth/v1/logout)');
  ok(c.ISG.giris.pilotOturumAcik() === false, 'S3: istemci token\'ı tutulmadı');
  ok(c.ISG.depo.kullaniciBul('pilot-' + AUTH_UID) === null, 'S3: yerel yansıma yazılmadı');

  /* pasif üyelik satırı (sunucu süzgeci aktif=eq.true olsa da ikinci kilit) */
  const d = pencereKur();
  d.durum.uyelikSatirlari = [{ id: 'uy-2', user_id: AUTH_UID, osgb_id: 'osgb-1', rol: 'yetkili', aktif: false }];
  formuGonder(d.pencere, 'pasif@test.local', 'dogru-sifre');
  await bekle(220);
  ok(d.ISG.yetki.oturum() === null, 'S3b: pasif üyelikle oturum AÇILMADI');

  /* başka kullanıcıya ait satır (RLS ikinci kilit) */
  const e = pencereKur();
  e.durum.uyelikSatirlari = [{ id: 'uy-3', user_id: 'baskasi', osgb_id: 'osgb-1', rol: 'sistemYoneticisi', aktif: true }];
  formuGonder(e.pencere, 'x@test.local', 'dogru-sifre');
  await bekle(220);
  ok(e.ISG.yetki.oturum() === null, 'S3c: başka kullanıcıya ait üyelik satırı kabul edilmedi');

  /* --- S4: çıkış → logout çağrısı + token temizliği (a penceresi: oturum açık) --- */
  a.ISG.giris.cikis();
  ok(a.ISG.yetki.oturum() === null, 'S4: çıkışta yerel oturum kapatıldı');
  ok(a.ISG.giris.pilotOturumAcik() === false, 'S4: çıkışta istemci token\'ı temizlendi');
  await bekle(150);
  const aLogout = uclari(a.gunluk, '/auth/v1/logout');
  ok(aLogout.length === 1 && aLogout[0].basliklar.Authorization === 'Bearer tok-1',
    'S4: POST /auth/v1/logout access_token ile çağrıldı');

  /* --- S5: şifre sıfırlama (pilot mod) --- */
  const f = pencereKur();
  const sekme = f.doc.querySelector('[data-giris-sekme="sifirla"]');
  if (sekme) { sekme.click(); }
  await bekle(90);
  ok(!!f.doc.getElementById('sifirlaEposta') && !f.doc.getElementById('sifirlaKod'),
    'S5: pilot modda sunucu taraflı sıfırlama formu (kod kutusu YOK)');
  f.doc.getElementById('sifirlaEposta').value = 'pilot@test.local';
  f.doc.getElementById('sifirlaForm').dispatchEvent(new f.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(180);
  const recover = uclari(f.gunluk, '/auth/v1/recover')[0];
  ok(!!recover && recover.yontem === 'POST' && recover.govde.email === 'pilot@test.local',
    'S5: POST /auth/v1/recover çağrıldı');
  ok(/gönderildi/i.test(f.doc.getElementById('sifirlaBilgi').textContent),
    'S5: genel onay mesajı gösterildi', f.doc.getElementById('sifirlaBilgi').textContent);
  ok(/Eğer bu adres kayıtlıysa/.test(f.doc.getElementById('sifirlaBilgi').textContent),
    'S5: onay metni hesabın varlığını ele vermiyor');
  ok(f.pencere.localStorage.getItem('isgtakip.sifirlama') === null,
    'S5: sıfırlama kaydı localStorage\'a yazılmadı');

  /* --- S6: eski yerel / GitHub Pages modu DEĞİŞMEDEN çalışır --- */
  const g = pencereKur({ kimlik: null });
  ok(g.ISG.giris.pilotModu() === false, 'S6a: ISG_KIMLIK yoksa pilot mod KAPALI');
  const gHesap = g.ISG.depo.al().kullanicilar[0];
  gHesap.sifre = 'yerel-parola-1';
  gHesap.ilkKurulum = false;
  g.ISG.depo.kaydet();
  formuGonder(g.pencere, gHesap.eposta, 'yerel-parola-1');
  await bekle(180);
  ok(!!g.ISG.yetki.oturum() && g.ISG.yetki.oturum().eposta === gHesap.eposta,
    'S6a: yerel mod girişi değişmeden çalıştı');
  ok(uclari(g.gunluk, '/auth/v1/').length === 0 && uclari(g.gunluk, '/rest/v1/isg_uyelik').length === 0,
    'S6a: yerel modda Supabase Auth çağrısı YAPILMADI');

  const h = pencereKur({ kimlik: {
    url: 'https://pilot-test.supabase.co', anahtar: ANON_JWT,
    oda: 'pilot-test-oda', sifreAktarimi: true
  } });
  ok(h.ISG.giris.pilotModu() === false, 'S6b: sifreAktarimi !== false iken pilot mod KAPALI');

  const i = pencereKur({ kimlik: ESKI_PROJE_KIMLIGI });
  ok(i.ISG.giris.pilotModu() === false,
    'S6c: dondurulmuş eski GitHub Pages proje kimliğiyle pilot mod KAPALI');
  ok(i.doc.getElementById('sifirlaForm').tagName === 'DIV' && !i.doc.getElementById('sifirlaEposta'),
    'S6c: eski modda sıfırlama e-posta alanı DOM\'da yok (B3 korunur)');

  /* --- S7: ağ hatası → bağlantı hatası, oturum yok --- */
  const j = pencereKur();
  j.durum.cevrimdisi = true;
  formuGonder(j.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(180);
  ok(j.ISG.yetki.oturum() === null, 'S7: ağ hatasında oturum açılmadı');
  ok(uyariMetni(j.pencere).indexOf('Ortak kayda ulaşılamadı') >= 0,
    'S7: bağlantı hatası açıkça bildirildi', uyariMetni(j.pencere));

  /* --- S8: pilot yansıması yerel parola ile giriş yapamaz / şifre alamaz --- */
  const k = pencereKur();
  formuGonder(k.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(180);
  ok(!!k.ISG.depo.kullaniciBul('pilot-' + AUTH_UID), 'S8: pilot yansıması yazıldı');
  let parolaHatasi = '';
  try { k.ISG.giris.kullaniciDogrula('pilot@test.local', ''); } catch (hata) { parolaHatasi = hata.message; }
  ok(parolaHatasi === 'E-posta veya şifre hatalı.',
    'S8: pilot yansıması yerel parola ile doğrulanamaz', parolaHatasi);
  let kurulumHatasi = '';
  try { k.ISG.giris.ilkKurulumTamamla('pilot@test.local', 'yeni-parola-123', 'yeni-parola-123'); } catch (hata) { kurulumHatasi = hata.message; }
  ok(kurulumHatasi === 'E-posta veya şifre hatalı.',
    'S8: pilot yansımasına yerel şifre BELİRLENEMEZ', kurulumHatasi);
  let rolHatasi = '';
  try {
    k.ISG.depo.pilotKullaniciKaydet({ pilotUserId: 'auth-uid-2', eposta: 'y@test.local', rol: 'superAdmin' });
  } catch (hata) { rolHatasi = hata.message; }
  ok(/tanınmayan rol/.test(rolHatasi), 'S8: bilinmeyen rol reddedildi (fail-closed)', rolHatasi);
  const yeniYansima = k.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: 'auth-uid-3', eposta: 'z@test.local', rol: 'goruntuleyici',
    sifre: 'sizinti-parola', adSoyad: 'Görüntüleyici'
  });
  ok(yeniYansima.sifre === '' && yeniYansima.pilot === true && yeniYansima.rol === 'goruntuleyici',
    'S8: çağırandan gelen parola/fazladan alan kayda geçmedi');

  /* --- S9 (O-1 / FAZ-1b): anahtar yetkisi FAIL-CLOSED ---
     Tarayıcıya gömülen anahtar yalnız publishable (anon) olabilir. `service_role`
     (RLS'i atlayan) ya da `sb_secret_` anahtarı, placeholder ve çözülemeyen
     değerler REDDEDİLİR; pilot mod KAPALI kalır, uygulama yerel-only çalışır. */
  const pilotKur = (anahtar) => pencereKur({ kimlik: {
    url: 'https://pilot-test.supabase.co', anahtar: anahtar,
    oda: 'pilot-test-oda', sifreAktarimi: false
  } });
  ok(pilotKur(ANON_JWT).ISG.giris.pilotModu() === true,
    'S9a: legacy JWT + role=anon publishable anahtar KABUL edildi');
  ok(pilotKur('sb_publishable_pilot-test-anahtari-0123456789').ISG.giris.pilotModu() === true,
    'S9b: sb_publishable_ önekli yeni anahtar KABUL edildi');
  const s9c = pilotKur(SERVICE_JWT);
  ok(s9c.ISG.giris.pilotModu() === false,
    'S9c: role=service_role JWT REDDEDİLDİ (pilot mod kapalı)');
  ok(pilotKur('sb_secret_pilot-test-anahtari-0123456789').ISG.giris.pilotModu() === false,
    'S9d: sb_secret_ anahtarı REDDEDİLDİ');
  ok(pilotKur('BURAYA-publishable-anahtar-0123456789').ISG.giris.pilotModu() === false,
    'S9e: placeholder (BURAYA…) anahtar REDDEDİLDİ');
  ok(pilotKur('anon-pilot-test-anahtari-0123456789').ISG.giris.pilotModu() === false,
    'S9f: JWT olmayan anahtar REDDEDİLDİ');
  ok(pilotKur('aaa.@@@.bbb').ISG.giris.pilotModu() === false,
    'S9g: gövdesi çözülemeyen JWT REDDEDİLDİ');
  ok(pilotKur(YETKILI_JWT).ISG.giris.pilotModu() === false,
    'S9h: role=authenticated JWT REDDEDİLDİ');
  /* Reddedilen anahtarda giriş denemesi ağa ÇIKMAZ (yerel-only mod). */
  formuGonder(s9c.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(180);
  ok(uclari(s9c.gunluk, '/auth/v1/').length === 0 && s9c.ISG.yetki.oturum() === null,
    'S9c: service_role anahtarıyla Supabase Auth çağrısı YAPILMADI');

  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  hepsiniKapat();
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});




