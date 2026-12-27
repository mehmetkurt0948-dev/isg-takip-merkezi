/* İSG Takip Merkezi — FAZ-2 pilot Bearer veri katmanı + şifre sıfırlama dönüşü
   testi (sahte Supabase GoTrue/PostgREST; canlı ağa istek GİTMEZ).

   Kanıtlanan davranışlar (Y-1 kapanışı):
     P1) Pilot modda giriş sonrası pilot tablo istekleri
         `Authorization: Bearer <access_token>` + `apikey: <publishable>` ile
         gider; adres DAİMA pilot projedir (elle girilen adres token'ı taşıyamaz).
     P2) Token yokken bulut.js HİÇ istek atmaz (fail-closed): pilot tablo
         yardımcıları `oturum_yok` ile reddeder, `fetch` çağrılmaz, anon
         anahtarla `isg_veri` istenmez; durum "oturum gerekli" yazar.
     P3) `isg_denetim_iz` kaydı `modul`/`tur` taşır, `kullanici_id` oturumdan
         türetilir, beyaz liste dışı alanlar (ham PII) gövdeye girmez.
         P3b/P3c (FAZ-3.1, OpenCode B-2/B-3): `zaman` beyaz listede DEĞİLDİR
         (sunucu `default now()`); `modul`/`tur` kırpılır, en çok 64 karakter,
         kontrol karakteri içeremez ve `^[A-Za-z][A-Za-z0-9_.:/-]*$` desenine
         uyar — uymayan değer hiç yazılmaz (NULL kalır).
     P4) Eski GitHub Pages / yerel mod DEĞİŞMEDİ: pilot katman kapalı, `isg_veri`
         isteği eskisi gibi anon anahtarla gider, Auth çağrısı yapılmaz.
     P5) `#access_token=…&type=recovery` → hash `history.replaceState` ile
         temizlenir, "Yeni şifrenizi belirleyin" formu açılır, şifre
         `PUT /auth/v1/user` (Bearer <recovery_token>) ile güncellenir ve giriş
         ekranına dönülür. Kurtarma token'ı localStorage'a yazılmaz ve veri
         isteklerine açılmaz.
     P6) Kaynak dosyalarda gizli anahtar / sabit sır / token logu yoktur.

   Çalıştırma: node test/p2_pilot_token_bulut_test.js */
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
const RECOVERY_HASH =
  '#access_token=rec-tok-1&refresh_token=r1&expires_in=3600&token_type=bearer&type=recovery';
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
  sanal.on('jsdomError', (e) => { if (!/Not implemented/.test(String(e && e.message))) { console.log('JSDOMERR: ' + (e && e.message)); } });
  const dom = new JSDOM(indexMetni, {
    url: 'https://pilot.example/' + (sec.hash || ''),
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
      access_token: 'tok-1', refresh_token: 'r1', expires_in: 3600,
      user: {
        id: AUTH_UID, email: 'pilot@test.local',
        user_metadata: { ad_soyad: 'Pilot Yönetici', gorev: 'Sistem yöneticisi' }
      }
    },
    uyelikSatirlari: [{
      id: 'uy-1', user_id: AUTH_UID, osgb_id: 'osgb-1', rol: 'sistemYoneticisi',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    kullaniciDurum: 200,
    recoverDurum: 200,
    osgbSatirlari: [{ id: 'osgb-1', ad: 'Pilot OSGB', aktif: true }],
    isyeriSatirlari: [{ id: 'iy-1', ad: 'Pilot İşyeri', osgb_id: 'osgb-1' }]
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    const govde = (istek && istek.body) ? JSON.parse(istek.body) : null;
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
    if (url.indexOf('/auth/v1/token?grant_type=password') >= 0) {
      return Promise.resolve(yanitla(durum.tokenGovde, durum.tokenDurum));
    }
    if (url.indexOf('/auth/v1/logout') >= 0) { return Promise.resolve(yanitla({}, 204)); }
    if (url.indexOf('/auth/v1/recover') >= 0) { return Promise.resolve(yanitla({}, durum.recoverDurum)); }
    if (url.indexOf('/auth/v1/user') >= 0) {
      if (durum.kullaniciDurum >= 400) {
        return Promise.resolve(yanitla({
          message: 'internal secret detail', hint: 'pilot@test.local', error_description: 'sizinti'
        }, durum.kullaniciDurum));
      }
      return Promise.resolve(yanitla({ id: AUTH_UID, email: 'pilot@test.local' }, 200));
    }
    if (url.indexOf('/rest/v1/isg_uyelik') >= 0) {
      return Promise.resolve(yanitla(durum.uyelikSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_osgb') >= 0) {
      return Promise.resolve(yanitla(durum.osgbSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_isyeri') >= 0) {
      return Promise.resolve(yanitla(durum.isyeriSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_denetim_iz') >= 0) {
      if (yontem === 'POST') { return Promise.resolve(yanitla(govde, 201)); }
      return Promise.resolve(yanitla([], 200));
    }
    /* FAZ-4.4: dört yeni modül tablosu (isg_saglik KAPSAM DIŞI). */
    const modulTablolari = ['isg_personel', 'isg_dosya_kontrol', 'isg_calisma_plani', 'isg_sablon'];
    for (let i = 0; i < modulTablolari.length; i += 1) {
      const tablo = modulTablolari[i];
      if (url.indexOf('/rest/v1/' + tablo) < 0) { continue; }
      if (yontem === 'GET') {
        return Promise.resolve(yanitla((durum.modulSatirlari && durum.modulSatirlari[tablo]) || [], 200));
      }
      if (yontem === 'POST') {
        const satir = (Array.isArray(govde) && govde[0]) ? govde[0] : {};
        return Promise.resolve(yanitla([Object.assign({
          id: '00000000-0000-4000-8000-000000000001', satir_surum: 1
        }, satir)], 201));
      }
      if (yontem === 'PATCH' || yontem === 'DELETE') {
        return Promise.resolve(yanitla([], 200));
      }
    }
    if (url.indexOf('/rest/v1/isg_veri') >= 0) { return Promise.resolve(yanitla([], 200)); }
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

function kurtarmaGonder(pencere, sifre, tekrar) {
  const belge = pencere.document;
  belge.getElementById('yeniSifre').value = sifre;
  belge.getElementById('yeniSifreTekrar').value = (tekrar === undefined) ? sifre : tekrar;
  const form = belge.getElementById('yeniSifreForm');
  form.dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
  return form;
}

function uyariMetni(pencere, id) {
  const kutu = pencere.document.getElementById(id);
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
  /* --- P1: pilot modda giriş sonrası veri isteği Bearer <access_token> --- */
  const a = pencereKur();
  ok(a.ISG.giris.pilotModu() === true, 'P1: pilot mod etkin');
  ok(a.ISG.bulut.pilot.modu() === true, 'P1: bulut.js pilot katmanı etkin');
  ok(a.ISG.bulut.pilot.oturumVar() === false, 'P1: açılışta pilot oturumu (token) yok');
  ok(a.ISG.bulut.hazirMi() === false,
    'P1: pilot modda eski isg_veri eşitlemesi KAPALI (hazirMi=false)');
  ok(a.ISG.bulut.pilot.tablolar.length === 11 &&
    ['isg_osgb', 'isg_isyeri', 'isg_uyelik', 'isg_uyelik_isyeri',
      'isg_saglik', 'isg_saglik_erisim_talep', 'isg_denetim_iz',
      'isg_personel', 'isg_dosya_kontrol', 'isg_calisma_plani', 'isg_sablon']
      .every((t) => a.ISG.bulut.pilot.tablolar.indexOf(t) >= 0),
    'P1: 11 pilot tablo beyaz listede');

  formuGonder(a.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(220);
  ok(!!a.ISG.yetki.oturum() && a.ISG.yetki.oturum().rol === 'sistemYoneticisi',
    'P1: pilot giriş yapıldı (isg_uyelik rolü)');
  ok(a.ISG.giris.pilotTokenAl() === 'tok-1', 'P1: pilotTokenAl access_token döndürüyor');

  const osgb = await a.ISG.bulut.pilot.osgbListele('?select=id,ad,aktif');
  ok(Array.isArray(osgb) && osgb.length === 1 && osgb[0].ad === 'Pilot OSGB',
    'P1: isg_osgb okuması döndü', JSON.stringify(osgb));
  /* FAZ-3.2: giriş sonrası ilk kapsam okuması kendi sorgusuyla (`aktif=eq.true`)
     gider; burada elle atılan okumanın isteği seçilir. */
  const osgbIstek = uclari(a.gunluk, '/rest/v1/isg_osgb')
    .filter((k) => /select=id,ad,aktif$/.test(k.url))[0];
  ok(!!osgbIstek && osgbIstek.yontem === 'GET' &&
    osgbIstek.basliklar.Authorization === 'Bearer tok-1' &&
    osgbIstek.basliklar.apikey === ANON_JWT,
    'P1: isg_osgb isteği Authorization: Bearer <access_token> + apikey publishable',
    osgbIstek && JSON.stringify(osgbIstek.basliklar));
  ok(!!osgbIstek &&
    osgbIstek.url === 'https://pilot-test.supabase.co/rest/v1/isg_osgb?select=id,ad,aktif',
    'P1: istek pilot proje adresine gitti', osgbIstek && osgbIstek.url);

  const isyeri = await a.ISG.bulut.pilot.isyeriListele('select=id,ad');
  ok(isyeri.length === 1 && isyeri[0].id === 'iy-1', 'P1: isg_isyeri okuması döndü');
  const isyeriIstek = uclari(a.gunluk, '/rest/v1/isg_isyeri')
    .filter((k) => /\?select=id,ad$/.test(k.url))[0];
  ok(!!isyeriIstek && /\?select=id,ad$/.test(isyeriIstek.url) &&
    isyeriIstek.basliklar.Authorization === 'Bearer tok-1',
    'P1: sorgu dizesi "?" ile normalize edildi ve Bearer korundu', isyeriIstek && isyeriIstek.url);

  const iz = await a.ISG.bulut.pilot.denetimIzYaz({
    islem: 'personel:ekle', isyeri_id: 'iy-1', ozet: 'Kayıt eklendi',
    modul: 'personel', tur: 'ekle', kullanici_id: 'baskasi', ham_pii: '12345678901'
  });
  const izIstek = uclari(a.gunluk, '/rest/v1/isg_denetim_iz')[0];
  ok(!!izIstek && izIstek.yontem === 'POST' &&
    izIstek.basliklar.Authorization === 'Bearer tok-1' &&
    izIstek.basliklar.Prefer === 'return=representation' &&
    izIstek.basliklar['Content-Type'] === 'application/json',
    'P1: denetim izi POST Bearer token + return=representation + JSON',
    izIstek && JSON.stringify(izIstek.basliklar));
  const izKayit = (izIstek && izIstek.govde && izIstek.govde[0]) || {};
  ok(izKayit.kullanici_id === AUTH_UID,
    'P1: kullanici_id oturumdan türetildi (çağırandan alınmadı)', izKayit.kullanici_id);
  ok(izKayit.modul === 'personel' && izKayit.tur === 'ekle' && izKayit.islem === 'personel:ekle',
    'P1: denetim izi modul/tur alanlarını taşıyor', JSON.stringify(izKayit));
  ok(izKayit.ham_pii === undefined && izKayit.ozet === 'Kayıt eklendi',
    'P1: beyaz liste dışı alanlar (ham PII) gövdeye girmedi');
  ok(Array.isArray(iz) && iz.length === 1, 'P1: denetim izi yanıtı döndü');
  ok(depoDegerleri(a.pencere).indexOf('tok-1') < 0,
    'P1: access_token localStorage içine YAZILMADI');

  /* beyaz liste dışı tablo / yol: eski isg_veri pilot köprüsünden çağrılamaz */
  let tabloHatasi = null;
  try { await a.ISG.bulut.pilot.listele('isg_veri'); } catch (hata) { tabloHatasi = hata; }
  ok(!!tabloHatasi && tabloHatasi.tur === 'pilot_gecersiz',
    'P1: beyaz liste dışı tablo reddedildi', tabloHatasi && tabloHatasi.tur);
  let yolHatasi = null;
  try { await a.ISG.bulut.pilot.istek('/rest/v1/isg_veri?oda=eq.x'); } catch (hata) { yolHatasi = hata; }
  ok(!!yolHatasi && yolHatasi.tur === 'pilot_gecersiz',
    'P1: düşük seviyeli istek de beyaz liste dışı yolu reddetti', yolHatasi && yolHatasi.tur);
  ok(uclari(a.gunluk, '/rest/v1/isg_veri').length === 0,
    'P1: pilot modda isg_veri yoluna HİÇ istek atılmadı');

  /* elle girilen farklı adres token'ı başka sunucuya taşıyamaz */
  a.ISG.bulut.ayarYaz({
    url: 'https://baska-proje.supabase.co', anahtar: ANON_JWT, oda: 'baska-oda'
  });
  await a.ISG.bulut.pilot.osgbListele('?select=id');
  const sonOsgb = uclari(a.gunluk, '/rest/v1/isg_osgb').slice(-1)[0];
  ok(!!sonOsgb && sonOsgb.url.indexOf('https://pilot-test.supabase.co/') === 0,
    'P1: ayar başka adrese çevrilse de istek pilot projeye gider', sonOsgb && sonOsgb.url);
  await a.ISG.bulut.cek();
  ok(uclari(a.gunluk, 'baska-proje').length === 0 &&
    uclari(a.gunluk, '/rest/v1/isg_veri').length === 0,
    'P1: pilot modda elle girilen adrese (isg_veri) istek atılmadı');
  ok(a.ISG.bulut.ozet().metin === 'Pilot bulut · oturum açık',
    'P1: durum satırı pilot oturumunu bildiriyor', a.ISG.bulut.ozet().metin);

  /* --- P3b (FAZ-3.1): OpenCode B-3 — `zaman` beyaz listede DEĞİL --- */
  const izSayisiOnce = uclari(a.gunluk, '/rest/v1/isg_denetim_iz').length;
  const zamanli = await a.ISG.bulut.pilot.denetimIzYaz({
    islem: 'personel:ekle', isyeri_id: 'iy-1', ozet: 'Kayıt eklendi',
    modul: 'personel', tur: 'ekle', zaman: '2020-01-01T00:00:00.000Z'
  });
  const zamanIstek = uclari(a.gunluk, '/rest/v1/isg_denetim_iz').slice(-1)[0];
  const zamanGovde = (zamanIstek && zamanIstek.govde && zamanIstek.govde[0]) || {};
  ok(Object.keys(zamanGovde).indexOf('zaman') < 0 && zamanGovde.zaman === undefined,
    'B-3: çağıranın gönderdiği `zaman` gövdeye GİRMEDİ (sunucu default now())',
    JSON.stringify(zamanGovde));
  ok(zamanGovde.islem === 'personel:ekle' &&
    uclari(a.gunluk, '/rest/v1/isg_denetim_iz').length === izSayisiOnce + 1,
    'B-3: geçerli kayıt yine tek istekle yazıldı');
  ok(Array.isArray(zamanli), 'B-3: denetim izi yanıtı döndü');
  const bulutKaynakP1 = dosyaOku('assets/js/bulut.js');
  const alanSatiri = (bulutKaynakP1.match(/var PILOT_DENETIM_ALANLARI = \[[^\]]*\];/) || [''])[0];
  ok(alanSatiri.indexOf("'zaman'") < 0 && /'modul'/.test(alanSatiri) && /'tur'/.test(alanSatiri),
    'B-3: beyaz liste `zaman` taşımıyor (islem/isyeri_id/ozet/modul/tur)', alanSatiri);

  /* --- P3c (FAZ-3.1): OpenCode B-2 — `modul`/`tur` sıkılaştırması --- */
  const kontrolKayit = a.ISG.bulut.pilot.denetimIzKaydi({
    islem: 'giris', modul: 'perso\u0000nel', tur: 'ek\nle'
  });
  ok(kontrolKayit.modul === undefined && kontrolKayit.tur === undefined,
    'B-2: kontrol karakteri (NUL/LF) içeren modul/tur YAZILMADI',
    JSON.stringify(kontrolKayit));
  const delKayit = a.ISG.bulut.pilot.denetimIzKaydi({ islem: 'giris', tur: 'ekle\u007F' });
  ok(delKayit.tur === undefined, 'B-2: DEL (0x7F) içeren tur reddedildi', JSON.stringify(delKayit));

  const uzunKayit = a.ISG.bulut.pilot.denetimIzKaydi({
    islem: 'giris', modul: 'a'.repeat(90), tur: 'b'.repeat(64)
  });
  ok(uzunKayit.modul === 'a'.repeat(64),
    'B-2: 64 karakteri aşan modul kırpıldı', String(uzunKayit.modul && uzunKayit.modul.length));
  ok(uzunKayit.tur === 'b'.repeat(64),
    'B-2: tam 64 karakterlik tur olduğu gibi kabul edildi');

  const kirpmaKayit = a.ISG.bulut.pilot.denetimIzKaydi({
    islem: 'giris', modul: '  personel  ', tur: ' isyeri:toplu-sil '
  });
  ok(kirpmaKayit.modul === 'personel' && kirpmaKayit.tur === 'isyeri:toplu-sil',
    'B-2: baştaki/sondaki boşluk kırpıldı', JSON.stringify(kirpmaKayit));

  const desenKayit = a.ISG.bulut.pilot.denetimIzKaydi({
    islem: 'giris', modul: 'saglik;drop', tur: '1ekle'
  });
  ok(desenKayit.modul === undefined && desenKayit.tur === undefined,
    'B-2: desen dışı (noktalı virgül / rakamla başlayan) değer YAZILMADI',
    JSON.stringify(desenKayit));
  const bosKayit = a.ISG.bulut.pilot.denetimIzKaydi({ islem: 'giris', modul: '   ', tur: '' });
  ok(bosKayit.modul === undefined && bosKayit.tur === undefined,
    'B-2: boş/kırpma sonrası boş etiket alanı hiç yazılmadı', JSON.stringify(bosKayit));
  const tipKayit = a.ISG.bulut.pilot.denetimIzKaydi({ islem: 'giris', modul: true, tur: 42 });
  ok(tipKayit.modul === undefined && tipKayit.tur === undefined,
    'B-2: dize olmayan modul/tur (boolean/sayı) yazılmadı — "true"/"42" etiketi oluşmaz',
    JSON.stringify(tipKayit));

  await a.ISG.bulut.pilot.denetimIzYaz({
    islem: 'giris', ozet: 'Deneme', modul: 'x'.repeat(100), tur: 'ek\u0007le'
  });
  const sikiIstek = uclari(a.gunluk, '/rest/v1/isg_denetim_iz').slice(-1)[0];
  const sikiGovde = (sikiIstek && sikiIstek.govde && sikiIstek.govde[0]) || {};
  ok(sikiGovde.modul === 'x'.repeat(64) &&
    Object.keys(sikiGovde).indexOf('tur') < 0 && sikiGovde.islem === 'giris',
    'B-2: uçtan uca gövde — modul kırpıldı, geçersiz tur hiç yazılmadı',
    JSON.stringify(sikiGovde));

  const izSayisiOnce2 = uclari(a.gunluk, '/rest/v1/isg_denetim_iz').length;
  let islemHatasi = null;
  try { await a.ISG.bulut.pilot.denetimIzYaz({ modul: 'personel', tur: 'ekle' }); }
  catch (hata) { islemHatasi = hata; }
  ok(!!islemHatasi && islemHatasi.tur === 'pilot_gecersiz' &&
    uclari(a.gunluk, '/rest/v1/isg_denetim_iz').length === izSayisiOnce2,
    'B-2: `islem` zorunluluğu korunuyor (istek gitmedi)',
    islemHatasi && islemHatasi.tur);

  /* --- P2: token yokken fail-closed (anon fallback YOK) --- */
  const b = pencereKur();
  ok(b.ISG.bulut.pilot.oturumVar() === false, 'P2: token yok');
  ok(b.gunluk.length === 0, 'P2: açılışta hiçbir istek atılmadı', String(b.gunluk.length));
  let okumaHatasi = null;
  try { await b.ISG.bulut.pilot.osgbListele('?select=id'); } catch (hata) { okumaHatasi = hata; }
  ok(!!okumaHatasi && okumaHatasi.tur === 'oturum_yok',
    'P2: pilot tablo okuması oturum_yok ile reddedildi', okumaHatasi && okumaHatasi.tur);
  let yazmaHatasi = null;
  try { await b.ISG.bulut.pilot.denetimIzYaz({ islem: 'giris', ozet: 'x' }); } catch (hata) { yazmaHatasi = hata; }
  ok(!!yazmaHatasi && yazmaHatasi.tur === 'oturum_yok',
    'P2: pilot tablo yazması oturum_yok ile reddedildi', yazmaHatasi && yazmaHatasi.tur);
  ok(b.gunluk.length === 0,
    'P2: FAIL-CLOSED — fetch hiç çağrılmadı (anon isteği yok)', String(b.gunluk.length));
  ok(b.ISG.bulut.ozet().metin === 'Pilot bulut · oturum gerekli' &&
    b.ISG.bulut.ozet().yazmaKapali === true && b.ISG.bulut.ozet().hata === false,
    'P2: durum "oturum gerekli" (hata değil)', b.ISG.bulut.ozet().metin);
  ok(b.ISG.bulut.yazmaDurumu().izinli === false &&
    b.ISG.bulut.yazmaDurumu().kod === 'oturum-yok',
    'P2: yazma yetkisi kapalı (oturum-yok)', JSON.stringify(b.ISG.bulut.yazmaDurumu()));

  /* yerel ayar elle yazılsa bile token yokken eski yol çalışmaz */
  b.ISG.bulut.ayarYaz({
    url: 'https://pilot-test.supabase.co', anahtar: ANON_JWT, oda: 'pilot-test-oda'
  });
  await b.ISG.bulut.senkronla();
  ok(b.gunluk.length === 0, 'P2: senkronla() token yokken istek atmadı', String(b.gunluk.length));

  /* oturum aç → token gelir → çıkış → token gider → yine fail-closed */
  formuGonder(b.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(220);
  ok(b.ISG.bulut.pilot.oturumVar() === true, 'P2: giriş sonrası token bellekte');
  /* FAZ-3.2: giriş sonrası ilk kapsam okuması bir istek atmış olabilir;
     buradan sonrası sayım farkıyla doğrulanır. */
  const osgbGirisSonrasi = uclari(b.gunluk, '/rest/v1/isg_osgb').length;
  await b.ISG.bulut.pilot.osgbListele();
  ok(uclari(b.gunluk, '/rest/v1/isg_osgb').length === osgbGirisSonrasi + 1,
    'P2: token varken okuma yapıldı',
    String(uclari(b.gunluk, '/rest/v1/isg_osgb').length));
  b.ISG.giris.cikis();
  await bekle(180);
  ok(b.ISG.bulut.pilot.oturumVar() === false, 'P2: çıkışta token temizlendi');
  let cikisHatasi = null;
  try { await b.ISG.bulut.pilot.osgbListele(); } catch (hata) { cikisHatasi = hata; }
  ok(!!cikisHatasi && cikisHatasi.tur === 'oturum_yok',
    'P2: çıkıştan sonra okuma yine oturum_yok ile reddedildi', cikisHatasi && cikisHatasi.tur);
  ok(uclari(b.gunluk, '/rest/v1/isg_osgb').length === osgbGirisSonrasi + 1,
    'P2: çıkıştan sonra pilot tabloya yeni istek gitmedi',
    String(uclari(b.gunluk, '/rest/v1/isg_osgb').length));
  ok(depoDegerleri(b.pencere).indexOf('tok-1') < 0,
    'P2: token hiçbir aşamada localStorage içine yazılmadı');

  /* --- P4: eski GitHub Pages / yerel mod DEĞİŞMEDİ --- */
  const c = pencereKur({ kimlik: ESKI_PROJE_KIMLIGI });
  ok(c.ISG.giris.pilotModu() === false && c.ISG.bulut.pilot.modu() === false,
    'P4: eski proje kimliğinde pilot katman KAPALI');
  ok(c.ISG.bulut.hazirMi() === true,
    'P4: eski modda isg_veri eşitlemesi hazır (kimlikteki oda ile)');
  c.gunluk.length = 0;
  await c.ISG.bulut.cek(false);
  await bekle(120);
  const eskiIstek = c.gunluk[0];
  ok(!!eskiIstek &&
    eskiIstek.url.indexOf('https://liosxpgtdbtpharkirmt.supabase.co/rest/v1/isg_veri') === 0,
    'P4: eski mod isteği aynı adrese (isg_veri) gitti', eskiIstek && eskiIstek.url);
  ok(!!eskiIstek && eskiIstek.basliklar.Authorization === 'Bearer ' + ANON_JWT &&
    eskiIstek.basliklar.apikey === ANON_JWT,
    'P4: eski modda Authorization eskisi gibi anon anahtarı',
    eskiIstek && eskiIstek.basliklar.Authorization);
  ok(uclari(c.gunluk, '/auth/v1/').length === 0, 'P4: eski modda Auth çağrısı yapılmadı');
  ok(c.doc.getElementById('yeniSifreForm') === null,
    'P4: eski modda DOM içinde recovery formu yok');
  ok(c.ISG.bulut.ozet().metin !== 'Pilot bulut · oturum gerekli',
    'P4: eski modda pilot durum metni görünmüyor', c.ISG.bulut.ozet().metin);

  const d = pencereKur({ kimlik: null });
  ok(d.ISG.bulut.pilot.modu() === false && d.ISG.bulut.hazirMi() === false,
    'P4: ISG_KIMLIK yoksa pilot katman ve bulut kapalı');
  ok(d.ISG.bulut.ozet().metin === 'Yerel kayıt açık',
    'P4: yerel mod durumu değişmedi', d.ISG.bulut.ozet().metin);

  /* --- P5: şifre sıfırlama dönüşü (recovery) --- */
  const e = pencereKur({ hash: RECOVERY_HASH });
  ok(e.pencere.location.hash === '',
    'P5: hash history.replaceState ile temizlendi', e.pencere.location.hash);
  ok(e.ISG.giris.pilotKurtarmaAcik() === true, 'P5: recovery formu açıldı');
  ok(e.doc.getElementById('yeniSifreForm').hidden === false &&
    e.doc.getElementById('girisForm').hidden === true,
    'P5: yeni şifre formu görünür, giriş formu gizli');
  ok(e.doc.querySelector('.giris-sekmeler').hidden === true,
    'P5: giriş yöntemi sekmeleri bu adımda gizli');
  ok(/Yeni şifrenizi belirleyin/.test(e.doc.getElementById('yeniSifreForm').textContent),
    'P5: başlık "Yeni şifrenizi belirleyin"');
  const yeniAlan = e.doc.getElementById('yeniSifre');
  ok(!!yeniAlan && yeniAlan.type === 'password' &&
    yeniAlan.getAttribute('autocomplete') === 'new-password' && yeniAlan.required === true,
    'P5: şifre alanı type=password + autocomplete=new-password + required',
    yeniAlan && yeniAlan.getAttribute('autocomplete'));
  const tekrarAlan = e.doc.getElementById('yeniSifreTekrar');
  ok(!!tekrarAlan && tekrarAlan.getAttribute('autocomplete') === 'new-password' &&
    tekrarAlan.required === true,
    'P5: tekrar alanı da new-password + required');
  ok(e.doc.getElementById('girisKatman').innerHTML.indexOf('rec-tok-1') < 0,
    'P5: kurtarma token değeri DOM içine yazılmadı');
  ok(e.ISG.giris.pilotTokenAl() === null,
    'P5: kurtarma token pilotTokenAl kapısından VERİLMEDİ');
  ok(e.gunluk.length === 0, 'P5: form açılışında hiçbir istek atılmadı', String(e.gunluk.length));

  /* istemci doğrulaması: kısa şifre / uyuşmayan tekrar */
  kurtarmaGonder(e.pencere, 'kisa', 'kisa');
  await bekle(80);
  ok(/en az 8 karakter/.test(uyariMetni(e.pencere, 'yeniSifreUyari')),
    'P5: kısa şifre istemcide reddedildi',
    JSON.stringify(uyariMetni(e.pencere, 'yeniSifreUyari')));
  kurtarmaGonder(e.pencere, 'YeniSifre123', 'YeniSifre999');
  await bekle(80);
  ok(/uyuşmuyor/.test(uyariMetni(e.pencere, 'yeniSifreUyari')),
    'P5: uyuşmayan şifre tekrarı reddedildi', uyariMetni(e.pencere, 'yeniSifreUyari'));
  ok(e.gunluk.length === 0, 'P5: istemci doğrulama hatasında istek gitmedi');

  kurtarmaGonder(e.pencere, 'YeniSifre123', 'YeniSifre123');
  await bekle(220);
  const putIstek = uclari(e.gunluk, '/auth/v1/user')[0];
  ok(!!putIstek && putIstek.yontem === 'PUT' &&
    putIstek.basliklar.Authorization === 'Bearer rec-tok-1' &&
    putIstek.basliklar.apikey === ANON_JWT &&
    putIstek.basliklar['Content-Type'] === 'application/json',
    'P5: PUT /auth/v1/user Bearer <recovery_token> ile çağrıldı',
    putIstek && JSON.stringify(putIstek.basliklar));
  ok(!!putIstek && putIstek.url === 'https://pilot-test.supabase.co/auth/v1/user',
    'P5: istek pilot proje adresine gitti', putIstek && putIstek.url);
  ok(!!putIstek && !!putIstek.govde && putIstek.govde.password === 'YeniSifre123',
    'P5: gövde yalnız yeni şifreyi taşıyor', putIstek && JSON.stringify(putIstek.govde));
  ok(e.doc.getElementById('yeniSifreForm').hidden === true &&
    e.doc.getElementById('girisForm').hidden === false,
    'P5: başarıda giriş ekranına dönüldü');
  ok(e.doc.querySelector('.giris-sekmeler').hidden === false,
    'P5: giriş yöntemi sekmeleri yeniden görünür');
  ok(e.ISG.giris.pilotKurtarmaAcik() === false, 'P5: recovery adımı kapandı');
  ok(/Şifreniz güncellendi/.test(uyariMetni(e.pencere, 'girisUyari')),
    'P5: başarı mesajı gösterildi', uyariMetni(e.pencere, 'girisUyari'));
  const recLogout = uclari(e.gunluk, '/auth/v1/logout');
  ok(recLogout.length === 1 && recLogout[0].basliklar.Authorization === 'Bearer rec-tok-1',
    'P5: kurtarma oturumu sunucuda kapatıldı (POST /auth/v1/logout)');
  ok(depoDegerleri(e.pencere).indexOf('rec-tok-1') < 0,
    'P5: kurtarma token localStorage içine YAZILMADI');
  ok(e.ISG.yetki.oturum() === null, 'P5: recovery akışı oturum AÇMADI (giriş gerekli)');
  let recHata = null;
  try { await e.ISG.bulut.pilot.osgbListele(); } catch (hata) { recHata = hata; }
  ok(!!recHata && recHata.tur === 'oturum_yok' && uclari(e.gunluk, '/rest/v1/').length === 0,
    'P5: kurtarma token veri isteğinde kullanılmadı');

  /* süresi dolmuş/geçersiz kurtarma oturumu (401) → sabit mesaj, tekrar yok */
  const f = pencereKur({ hash: '#type=recovery&access_token=rec-tok-2' });
  ok(f.ISG.giris.pilotKurtarmaAcik() === true, 'P5b: parametre sırası farklı hash de işlendi');
  f.durum.kullaniciDurum = 401;
  kurtarmaGonder(f.pencere, 'YeniSifre123', 'YeniSifre123');
  await bekle(220);
  ok(/süresi dolmuş/.test(uyariMetni(f.pencere, 'yeniSifreUyari')),
    'P5b: 401 → süresi dolmuş bağlantı mesajı', uyariMetni(f.pencere, 'yeniSifreUyari'));
  const fUyari = uyariMetni(f.pencere, 'yeniSifreUyari');
  ok(fUyari.indexOf('internal secret detail') < 0 &&
    fUyari.indexOf('pilot@test.local') < 0 && fUyari.indexOf('sizinti') < 0,
    'P5b: sunucu hata gövdesi kullanıcıya taşınmadı', fUyari);
  ok(f.doc.getElementById('yeniSifreForm').hidden === false, 'P5b: form ekranda kaldı');
  kurtarmaGonder(f.pencere, 'YeniSifre123', 'YeniSifre123');
  await bekle(120);
  ok(uclari(f.gunluk, '/auth/v1/user').length === 1,
    'P5b: geçersiz kurtarma oturumuyla ikinci PUT atılmadı',
    String(uclari(f.gunluk, '/auth/v1/user').length));
  ok(/süresi dolmuş/.test(uyariMetni(f.pencere, 'yeniSifreUyari')),
    'P5b: token temizlendikten sonra aynı bağlantı yeniden denenmedi');

  /* 422 (sunucu şifre kuralı) → sabit kural mesajı */
  const f2 = pencereKur({ hash: RECOVERY_HASH });
  f2.durum.kullaniciDurum = 422;
  kurtarmaGonder(f2.pencere, 'YeniSifre123', 'YeniSifre123');
  await bekle(220);
  ok(/kurallara uymuyor/.test(uyariMetni(f2.pencere, 'yeniSifreUyari')),
    'P5c: 422 → sabit şifre kuralı mesajı', uyariMetni(f2.pencere, 'yeniSifreUyari'));
  ok(depoDegerleri(f2.pencere).indexOf('rec-tok-1') < 0,
    'P5c: başarısız güncellemede de token saklanmadı');

  /* eski mod + recovery hash: hash İŞLENMEZ, Auth çağrısı YAPILMAZ */
  const g = pencereKur({ kimlik: ESKI_PROJE_KIMLIGI, hash: RECOVERY_HASH });
  ok(g.ISG.giris.pilotKurtarmaAcik() === false, 'P5d: eski modda recovery hash işlenmedi');
  ok(g.doc.getElementById('girisForm').hidden === false &&
    g.doc.getElementById('yeniSifreForm') === null,
    'P5d: eski modda olağan giriş ekranı açıldı');
  ok(uclari(g.gunluk, '/auth/v1/').length === 0, 'P5d: eski modda Auth çağrısı yapılmadı');
  ok(g.pencere.location.hash.indexOf('type=recovery') >= 0,
    'P5d: eski modda adres hash değiştirilmedi', g.pencere.location.hash);

  /* pilot mod ama access_token yok: hash temizlenir, form açılmaz */
  const h = pencereKur({ hash: '#type=recovery&refresh_token=r9' });
  ok(h.ISG.giris.pilotKurtarmaAcik() === false,
    'P5e: access_token yoksa recovery formu açılmadı');
  ok(h.pencere.location.hash === '', 'P5e: yarım kalan recovery hash temizlendi',
    h.pencere.location.hash);
  ok(h.doc.getElementById('girisForm').hidden === false, 'P5e: olağan giriş formu gösterildi');
  ok(h.gunluk.length === 0, 'P5e: istek atılmadı', String(h.gunluk.length));

  /* --- P7 (FAZ-3.5 / B-4): pilot modda ESKİ bulut ayarı yazılamaz --- */
  const p7 = pencereKur();
  ok(p7.ISG.bulut.pilot.modu() === true, 'B-4: senaryo pilot modda (ön koşul)');
  ok(p7.ISG.bulut.ayar() === null &&
    p7.pencere.localStorage.getItem('isgtakip.bulut') === null,
    'B-4: açılışta pilotta eski ayar kaydı oluşmadı (kimlik devralınmadı)',
    String(p7.pencere.localStorage.getItem('isgtakip.bulut')));
  const ayarRet = p7.ISG.bulut.ayarYaz({
    url: 'https://baska-proje.supabase.co', anahtar: ANON_JWT, oda: 'elle-oda'
  });
  ok(ayarRet === null, 'B-4: ayarYaz() pilotta null döndü (fail-closed)', JSON.stringify(ayarRet));
  ok(p7.pencere.localStorage.getItem('isgtakip.bulut') === null && p7.ISG.bulut.ayar() === null,
    'B-4: AYAR_ANAHTAR yazılmadı; bellekteki ayar boş kaldı');
  ok(p7.ISG.bulut.hazirMi() === false &&
    p7.ISG.bulut.ozet().metin === 'Pilot bulut · oturum gerekli',
    'B-4: eski eşitleme hazır değil; durum pilot metnini gösteriyor',
    p7.ISG.bulut.ozet().metin);
  p7.gunluk.length = 0;
  const baglanSonuc = await p7.ISG.bulut.baglan({
    url: 'https://baska-proje.supabase.co', anahtar: ANON_JWT, oda: 'elle-oda'
  }, true);
  await bekle(200);
  ok(!!baglanSonuc && baglanSonuc.baglandi === false && baglanSonuc.kod === 'pilot_mod',
    'B-4: baglan() sabit kodla reddetti (pilot_mod)', JSON.stringify(baglanSonuc));
  ok(!!baglanSonuc && typeof baglanSonuc.mesaj === 'string' &&
    /Pilot modda/.test(baglanSonuc.mesaj) &&
    baglanSonuc.mesaj.indexOf('baska-proje') < 0 &&
    baglanSonuc.mesaj.indexOf(ANON_JWT) < 0,
    'B-4: ret metni sabit; girilen adres/anahtar metne sızmadı',
    baglanSonuc && baglanSonuc.mesaj);
  ok(p7.gunluk.length === 0,
    'B-4: baglan() pilotta hiç ağ isteği üretmedi (zamanlayıcı kurulmadı)',
    String(p7.gunluk.length));
  ok(p7.pencere.localStorage.getItem('isgtakip.bulut') === null &&
    p7.pencere.localStorage.getItem('isgtakip.bulut.durum') === null &&
    p7.pencere.localStorage.getItem('isgtakip.bulut.kapali') === null,
    'B-4: AYAR/DURUM/KAPALI anahtarlarının hiçbiri yazılmadı',
    String(p7.pencere.localStorage.getItem('isgtakip.bulut.durum')));
  ok(p7.ISG.bulut.hazirMi() === false && p7.ISG.bulut.pilot.oturumVar() === false,
    'B-4: ret sonrası da eski eşitleme ve pilot veri kapısı kapalı');

  /* --- P6: kaynak dosyalarda gizli anahtar / sabit sır / token logu yok --- */
  const bulutKaynak = dosyaOku('assets/js/bulut.js');
  const girisKaynak = dosyaOku('assets/js/giris.js');
  ok(!/service_role/.test(bulutKaynak), 'P6: bulut.js içinde service_role geçmiyor');
  ok(!/eyJ[A-Za-z0-9_-]{8,}\./.test(bulutKaynak) && !/eyJ[A-Za-z0-9_-]{8,}\./.test(girisKaynak),
    'P6: gömülü JWT/anahtar sabiti yok');
  ok(/pilotTokenAl/.test(girisKaynak) && /pilotTokenAl/.test(bulutKaynak),
    'P6: token yalnız ISG.giris.pilotTokenAl kapısından okunuyor');
  ok(!/console\.(log|info|warn|error)[^\n]*token/i.test(girisKaynak) &&
    !/console\.(log|info|warn|error)[^\n]*token/i.test(bulutKaynak),
    'P6: token console ile loglanmıyor');

  /* --- P8 (FAZ-3.5 / B-4): pilot kapısı arayüzde de bağlı --- */
  const uygulamaKaynak = dosyaOku('assets/js/uygulama.js');
  ok(/function bulutPilotModu\(\)/.test(uygulamaKaynak) &&
    /ISG\.bulut\.pilot\.modu/.test(uygulamaKaynak),
    'B-4 UI: uygulama.js pilot modu ISG.bulut.pilot.modu() kapısından okuyor');
  ok(/id="bulutPilotNotu"/.test(indexMetni) &&
    /id="bulutAyarNotu"/.test(indexMetni) &&
    /id="bulutKurulumNotu"/.test(indexMetni),
    'B-4 UI: pilot notu ve gizlenecek eski ayar blokları DOM içinde tanımlı');
  ok(/pilotNotu: el\('bulutPilotNotu'\)/.test(uygulamaKaynak) &&
    /izgara\.hidden = pilotMod/.test(uygulamaKaynak) &&
    /gonder\.hidden = pilotMod/.test(uygulamaKaynak),
    'B-4 UI: pilot modda ayar ızgarası ve "Bağlan" düğmesi gizleniyor');
  ok(/if \(bulutPilotModu\(\)\) \{\s*\r?\n\s*uyariGoster\('bulutUyari'/.test(uygulamaKaynak),
    'B-4 UI: programla form gönderimi de pilot uyarısıyla reddediliyor');

  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  hepsiniKapat();
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});
