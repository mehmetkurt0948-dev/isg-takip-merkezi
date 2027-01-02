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

   FAZ-3.6 (isg_isyeri iki yönlü eşitleme) regresyonları:
     T9) `pilotKapsamOku` bulut `isg_isyeri` satırını yerel işyeri kaydına
         çevirir: ad/tehlikeSinifi/kurumId(osgb_id)/ana çevrilir, tabloda
         olmayan yerel alanlar uydurulmaz, yerel `iy…` kimliği korunur,
         yerel↔uuid defteri yazılır; bağ (bulutUuid) kaybında uuid defterden
         çözülür, AYNI kayıt güncellenir (kopya yok, `ad=eq.` yok).
     T10) İkinci eşitleme idempotenttir: `eklenen/guncellenen/degisen === 0`,
          `depo.kaydet()` çağrılmaz, ek `isg_isyeri` isteği atılmaz.
     T11) Pilot mod KAPALIYKEN eşitleme no-op (`null`) döner, `kapsamOku`
          `pilot_yok` ile reddeder; pilot tablolara/Auth yoluna istek gitmez
          (eski `isg_veri` yolu hariç), yerel liste ve deftere dokunulmaz.
     T12) Eşitleme `isg_isyeri` tablosuna YAZMAZ (POST/PATCH yok); okuma
          sorgusu yalnız gerekli sütunları çeker; birleştirme yolu ağa çıkmaz,
          `isyeriKaydet` akışını çağırmaz.
     T13) Damga sürüklenmesi yok: yalnız değişen kayıt damgalanır, damga
          `senkron.kayit` ile aynıdır; `kullanicilar`, `kurumlar` ve
          `senkron.silinen` kaymaz, yetim damga girdisi bırakılmaz.
     T14) `#ekip` ekranında pilot bilgi kutusu: yetki kapısı kutudan ÖNCE
          gelir; yöneticiye sabit metin çizilir (kullanıcı verisi/uuid yok);
          görüntüleyici hesap yalnız "Erişim yok" görür; pilot mod kapalıyken
          kutu hiç çizilmez.
     T15) `bulutUuid` küçük harfe indirgenir; `depo.yukle` damga atmaz;
          BÜYÜK harfli uuid aynı yerel kayda eşlenir (kopya yok).
     T16) Pilot girişinde yerel kullanıcı `kurumId = osgb_id` ile ve parolasız
          yazılır; OSGB Müdürü yalnız kendi kurumundaki işyerini görür; başka
          OSGB satırı tanımlı yerel `kurumId`yi ezmez.
     T17) CSS dayanakları: `.isyeri-kart` `min-width: 0`, baskıda
          `break-inside: avoid`, `.uyari-serit`/`.uyari` sınıfları tanımlı.

   FAZ-3.8 / FAZ-3.11 regresyonları:
     T18) OSGB Müdürü kendi OSGB'sinde işyeri ekler/düzenler; silme, kurum ve
          kullanıcı yönetimi, K-03=A sağlık erişimi kapalı kalır.
     T19) Pilot oturumda kurum adı (`ayarlar.kurum`) sunucudaki `isg_osgb.ad`
          satırından eşitlenir (kurumlar listesiyle tutarlı); eşleşen satır
          yoksa eski değer TEMİZLENİR (fail-closed); aynı tarayıcıda
          OSGB A → çıkış → OSGB B geçişinde önceki OSGB'nin adı, işyeri ve
          seçili kapsamı (`UI.kapsam`) ekranda kalmaz.

   FAZ-4.1c (`isg_uyelik_isyeri` → yerel kapsam) regresyonları:
     T20) `yetkili` (İSG Uzmanı) girişinde K-4'e uyan atama (`erisim_izni`
          ve `aktif_gorevlendirme` ayrı ayrı true + tarih aralığı bugünü
          kapsıyor) yerel `kullanicilar[].isyerleri` kapsamına yazılır:
          "İşyeri atamanız bulunmuyor" ekranı kalkar, panel açılır,
          `degistirebilir(işyeriId)` atanan işyerinde true olur. Eksik bayrak,
          süresi geçmiş / başlamamış / biçimi bozuk tarihli ya da yerelde
          karşılığı olmayan atama REDDEDİLİR (K-4 + fail-closed). Eşitleme
          idempotenttir; atama okuması başarısızken kapsam genişlemez.
          OSGB Müdürü, Sistem Yöneticisi, İşyeri Yetkilisi ve Görüntüleyici
          davranışı ile K-03=A kilidi bozulmaz.

   FAZ-4.3 (kurum şeridi + uuid harf duyarsızlığı) regresyonları:
     T21) `isg_osgb.id` büyük harf döndüğünde oturumdaki küçük harfli
          `osgb_id` ile eşleşme korunur; kurum adı eşitlenir, başlıkta
          "belirtilmedi" görünmez.
     T22) Kurumu yönetemeyen rol (OSGB Müdürü) kurum şeridinde yalnız
          "belirtilmedi" görür; sahip olmadığı "Kurum adını düzenle"
          düğmesine yönlendirilmez. Kurumu yönetebilen rol (Sistem Yöneticisi)
          yönlendirmeyi ve düğmeyi görmeye devam eder.

   FAZ-4.4 (menü tazeliği) regresyonu:
     T23) Bulut atamaları (`isg_uyelik_isyeri`) girişten SONRA geldiğinde yan
          menüdeki veri ekranı düğmeleri kendiliğinden açılır; sayfa
          yenileme (Ctrl+Shift+R) ya da ikinci giriş gerekmez. Atamalar
          gelmeden bu düğmeler gizlidir; yetkisiz rolde yönetim ekranı
          düğmeleri kapalı kalır.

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
    /* FAZ-4.1c: oturumdaki kullanıcının `isg_uyelik_isyeri` atamaları. */
    isyeriAtamaSatirlari: [],
    atamaDurum: 200,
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
    /* FAZ-4.1c: atama okuması. `isg_uyelik` kontrolünden ÖNCE gelmeli:
       `/rest/v1/isg_uyelik_isyeri` da `/rest/v1/isg_uyelik` ile başlar. */
    if (url.indexOf('/rest/v1/isg_uyelik_isyeri') >= 0) {
      if (durum.atamaDurum >= 400) {
        return Promise.resolve(yanitla({ message: 'atama okunamadi' }, durum.atamaDurum));
      }
      return Promise.resolve(yanitla(durum.isyeriAtamaSatirlari, 200));
    }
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
  const eskiYonetici = e.ISG.depo.kullaniciEpostaBul('yonetici@ornek.invalid');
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

  /* --- T9: FAZ-3.6 — pilot `isg_isyeri` satırları → yerel `isyerleri` --- */
  const f = await pilotGiris(pencereKur());
  const fAlan = f.ISG.depo.al();
  const fIsyerleri = fAlan.isyerleri || [];
  const fKayit = fIsyerleri.filter((kayit) => kayit && kayit.bulutUuid === ISYERI_UUID)[0];
  ok(fIsyerleri.length === 1 && !!fKayit,
    'T9: pilot kapsam okuması bulut satırını yerel işyeri kaydına çevirdi',
    JSON.stringify(fIsyerleri));
  ok(!!fKayit && fKayit.ad === 'Pilot İşyeri' && fKayit.tehlikeSinifi === 'tehlikeli' &&
    fKayit.kurumId === OSGB_UUID && fKayit.ana === true,
    'T9: ad/tehlikeSinifi/kurumId(osgb_id)/ana alanları doğru çevrildi', JSON.stringify(fKayit));
  ok(!!fKayit && typeof fKayit.id === 'string' && /^iy/.test(fKayit.id) &&
    fKayit.id !== ISYERI_UUID,
    'T9: yerel kimlik korundu (bulut uuid kimliğin yerine geçmedi)', fKayit && fKayit.id);
  ok(!!fKayit && fKayit.calisanSayisi === 0 && fKayit.sgkSicil === '' && fKayit.adres === '' &&
    fKayit.sektor === '' && Array.isArray(fKayit.uzmanGorevlendirmeleri),
    'T9: tabloda OLMAYAN yerel alanlar uydurulmadı (varsayılan değerlerle açıldı)',
    JSON.stringify(fKayit));
  const defter9 = JSON.parse(f.pencere.localStorage.getItem('isgtakip.pilot.esleme') || '{}');
  ok(!!fKayit && defter9[fKayit.id] === ISYERI_UUID,
    'T9: yerel id ↔ bulut uuid defteri yazıldı', JSON.stringify(defter9));
  const get9a = uclari(f.gunluk, '/rest/v1/isg_isyeri').filter((k) => k.yontem === 'GET');
  ok(get9a.length === 1 && uclari(f.gunluk, 'ad=eq.').length === 0,
    'T9: eşitleme ikinci bir isg_isyeri okuması ya da uuid çözme isteği atmadı',
    String(get9a.length));
  const iz9 = uclari(f.gunluk, '/rest/v1/isg_denetim_iz').filter((k) => k.yontem === 'POST' &&
    JSON.stringify(k.govde || '').indexOf('"isyeri"') >= 0);
  ok(iz9.length === 0, 'T9: eşitleme isyeri modülünde denetim izi POST etmedi',
    JSON.stringify(iz9.map((k) => k.url)));

  /* --- T10: ikinci eşitleme idempotent (değişen 0, kaydet çağrılmaz) --- */
  let kaydetSayisi10 = 0;
  const depo10 = f.ISG.depo;
  const kaydetAsil10 = depo10.kaydet;
  depo10.kaydet = function () { kaydetSayisi10 += 1; return kaydetAsil10.apply(this, arguments); };
  const istekOnce10 = uclari(f.gunluk, '/rest/v1/isg_isyeri').length;
  const sonuc10 = await f.ISG.bulut.pilot.isyeriEsitle([
    { id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri', tehlike_sinifi: 'tehlikeli', aktif: true }
  ]);
  depo10.kaydet = kaydetAsil10;
  ok(!!sonuc10 && sonuc10.eklenen === 0 && sonuc10.guncellenen === 0 && sonuc10.degisen === 0,
    'T10: ikinci eşitlemede değişen kayıt yok (idempotent)', JSON.stringify(sonuc10));
  ok(!!sonuc10 && sonuc10.atlanan === 0 && sonuc10.degisen === sonuc10.eklenen + sonuc10.guncellenen,
    'T10: satır sayıları tutarlı (atlanan 0, degisen = eklenen + guncellenen)', JSON.stringify(sonuc10));
  ok((f.ISG.depo.al().isyerleri || []).length === 1 && kaydetSayisi10 === 0,
    'T10: kopya kayıt oluşmadı ve depo.kaydet() çağrılmadı', String(kaydetSayisi10));
  ok(uclari(f.gunluk, '/rest/v1/isg_isyeri').length === istekOnce10,
    'T10: satırlar verildiğinde ek isg_isyeri isteği atılmadı',
    String(uclari(f.gunluk, '/rest/v1/isg_isyeri').length - istekOnce10));

  /* --- T9 (devam): bağ kaybı + defter isabeti → AYNI kayıt güncellenir --- */
  delete fKayit.bulutUuid;
  f.ISG.depo.kaydet();
  f.durum.isyeriSatirlari = [{
    id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri Güncel',
    tehlike_sinifi: 'cok_tehlikeli', aktif: true
  }];
  const getOnce9b = uclari(f.gunluk, '/rest/v1/isg_isyeri').filter((k) => k.yontem === 'GET').length;
  const sonuc9b = await f.ISG.bulut.pilot.isyeriEsitle();
  ok(!!sonuc9b && sonuc9b.eklenen === 0 && sonuc9b.guncellenen === 1 && sonuc9b.degisen === 1,
    'T9: bağ kaybında uuid defterden çözüldü ve kayıt güncellendi', JSON.stringify(sonuc9b));
  ok(f.ISG.depo.al().isyerleri.length === 1 && f.ISG.depo.al().isyerleri[0].id === fKayit.id &&
    f.ISG.depo.al().isyerleri[0].bulutUuid === ISYERI_UUID &&
    f.ISG.depo.al().isyerleri[0].ad === 'Pilot İşyeri Güncel' &&
    f.ISG.depo.al().isyerleri[0].tehlikeSinifi === 'cokTehlikeli',
    'T9: defter isabetinde AYNI yerel kayıt güncellendi (kopya yok)',
    JSON.stringify(f.ISG.depo.al().isyerleri));
  ok(uclari(f.gunluk, 'ad=eq.').length === 0 &&
    uclari(f.gunluk, '/rest/v1/isg_isyeri').filter((k) => k.yontem === 'GET').length === getOnce9b + 1,
    'T9: defter isabetinde uuid sunucudan ad ile çözülmedi (tek okuma, ad=eq. yok)',
    String(uclari(f.gunluk, '/rest/v1/isg_isyeri').filter((k) => k.yontem === 'GET').length - getOnce9b));
  ok(String(f.pencere.localStorage.getItem('isgtakip.pilot.esleme') || '').indexOf(fKayit.id) >= 0 &&
    JSON.parse(f.pencere.localStorage.getItem('isgtakip.pilot.esleme'))[fKayit.id] === ISYERI_UUID,
    'T9: defter isabeti sonrası eşleme kaydı korundu');

  /* --- T11: pilot dışı modda no-op (null) ve hiç ağ isteği yok --- */
  const i11 = pencereKur({ kimlik: ESKI_PROJE_KIMLIGI });
  const noOp11 = await i11.ISG.bulut.pilot.isyeriEsitle([
    { id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri', tehlike_sinifi: 'tehlikeli', aktif: true }
  ]);
  ok(noOp11 === null, 'T11: pilot mod kapalıyken isyeriEsitle null döner (no-op)', String(noOp11));
  /* Eski proje modunda `isg_veri` (eski bulut veri yolu) okunabilir; pilot
     tabloları ve Auth yolu ise hiç çağrılmamalıdır. */
  const pilotIstek11 = () => uclari(i11.gunluk, '/rest/v1/')
    .filter((k) => k.url.indexOf('/rest/v1/isg_veri') < 0);
  ok(pilotIstek11().length === 0 && uclari(i11.gunluk, '/auth/v1/').length === 0,
    'T11: pilot dışı modda pilot tablolara/Auth yoluna tek istek gitmedi',
    JSON.stringify(pilotIstek11().map((k) => k.url)));
  const hata11 = await hataYakala(() => i11.ISG.bulut.pilot.kapsamOku());
  ok(!!hata11 && hata11.tur === 'pilot_yok' && pilotIstek11().length === 0,
    'T11: kapsamOku pilot_yok ile reddediyor (esitle null, kapsamOku reject)',
    hata11 && hata11.tur);
  ok((i11.ISG.depo.al().isyerleri || []).length === 0 &&
    i11.pencere.localStorage.getItem('isgtakip.pilot.esleme') === null,
    'T11: yerel işyeri listesi ve eşleme defteri dokunulmadan kaldı');

  /* --- T12: eşitleme `isg_isyeri` tablosuna YAZMAZ --- */
  const yazma12 = uclari(f.gunluk, '/rest/v1/isg_isyeri').filter((k) => k.yontem !== 'GET');
  ok(yazma12.length === 0, 'T12: eşitleme akışında isg_isyeri POST/PATCH isteği yok',
    JSON.stringify(yazma12.map((k) => k.yontem + ' ' + k.url)));
  ok(/var PILOT_ISYERI_SORGUSU =\s*\n?\s*'\?select=id,osgb_id,ad,tehlike_sinifi,aktif&aktif=eq\.true&order=ad\.asc'/
    .test(bulutKaynak),
    'T12: eşitleme okuması yalnız gerekli sütunları çeker (select=id,osgb_id,ad,tehlike_sinifi,aktif)');
  const depoKaynak = dosyaOku('assets/js/depo.js');
  const birlestirBlok = (depoKaynak.match(/ISG\.depo\.pilotIsyeriBirlestir = function[\s\S]*?\n  \};/) || [''])[0];
  ok(birlestirBlok.length > 0 && !/fetch\(|pilotIstek|isyeriKaydet/.test(birlestirBlok),
    'T12: birleştirme yolu ağa çıkmaz, isyeriKaydet (bulut yazma) akışını çağırmaz',
    String(birlestirBlok.length));

  /* --- T13: damga sürüklenmesi yok (yalnız değişen kayıt damgalanır) --- */
  const kullaniciDamgaOnce13 = JSON.stringify((f.ISG.depo.al().kullanicilar || [])
    .map((k) => ({ id: k && k.id, guncelleme: k && k.guncelleme })));
  const kurumlarOnce13 = JSON.stringify(f.ISG.depo.al().kurumlar || []);
  const silinenOnce13 = JSON.stringify((f.ISG.depo.al().senkron || {}).silinen || {});
  const sonuc13 = await f.ISG.bulut.pilot.isyeriEsitle([
    { id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri Son', tehlike_sinifi: 'az', aktif: true }
  ]);
  ok(!!sonuc13 && sonuc13.guncellenen === 1 && sonuc13.eklenen === 0,
    'T13: bulut satırı değişince tek kayıt güncellendi', JSON.stringify(sonuc13));
  const kod13 = 'isyerleri|' + fKayit.id;
  const senkron13 = f.ISG.depo.al().senkron || {};
  ok(typeof fKayit.guncelleme === 'string' && fKayit.guncelleme.length > 0 &&
    fKayit.guncelleme === (senkron13.kayit || {})[kod13],
    'T13: değişen kaydın damgası senkron.kayit ile aynı (tek damga, sürüklenme yok)',
    String(fKayit.guncelleme) + ' / ' + String((senkron13.kayit || {})[kod13]));
  ok(JSON.stringify((f.ISG.depo.al().kullanicilar || [])
    .map((k) => ({ id: k && k.id, guncelleme: k && k.guncelleme }))) === kullaniciDamgaOnce13,
    'T13: eşitleme diğer tabloların (kullanicilar) damgalarını değiştirmedi');
  ok(JSON.stringify(f.ISG.depo.al().kurumlar || []) === kurumlarOnce13 &&
    JSON.stringify((f.ISG.depo.al().senkron || {}).silinen || {}) === silinenOnce13,
    'T13: kurumlar ve mezar taşları (senkron.silinen) kaymadı');
  ok(f.ISG.depo.al().isyerleri.length === 1 &&
    JSON.stringify(Object.keys(senkron13.kayit || {}).filter((a) => a.indexOf('isyerleri|') === 0)) ===
      JSON.stringify([kod13]),
    'T13: isyerleri için tek damga girdisi var (yetim damga bırakılmadı)',
    JSON.stringify(Object.keys(senkron13.kayit || {})));

  /* --- T14: #ekip ekranındaki pilot bilgi kutusu (yetki kapısı + sabit metin) --- */
  const KUTU_METNI = 'Pilot mod açık: kullanıcı hesapları bulut kimlik doğrulamasıyla yönetilir ve ' +
    'işyeri listesi pilot bulut tablosuyla eşitlenir. Bu ekranda yalnızca ' +
    'yetkiniz kapsamındaki hesaplar listelenir.';
  const sayfaKaynak = dosyaOku('assets/js/sayfalar-rapor.js');
  const ekipBlok = (sayfaKaynak.match(/SAYFALAR\.ekip = function \(\) \{[\s\S]*?\n  \};/) || [''])[0];
  ok(ekipBlok.length > 0 && ekipBlok.indexOf('Erişim yok') > 0 &&
    ekipBlok.indexOf('Erişim yok') < ekipBlok.indexOf('uyari-serit uyari'),
    'T14: kaynakta bilgi kutusu "Erişim yok" yetki kapısının ARKASINDA (önce kapı, sonra kutu)');
  const h = await pilotGiris(pencereKur());
  h.pencere.location.hash = '#ekip';
  await bekle(180);
  const yoneticiEkip = String((h.doc.getElementById('gorunum') || {}).innerHTML || '');
  const kutuBas14 = yoneticiEkip.indexOf(KUTU_METNI);
  ok(kutuBas14 > 0 && /uyari-serit uyari/.test(yoneticiEkip.slice(Math.max(0, kutuBas14 - 200), kutuBas14)),
    'T14: pilot modda yöneticiye #ekip ekranında bilgi kutusu çizildi (.uyari-serit uyari)');
  const kutu14 = kutuBas14 > 0
    ? yoneticiEkip.slice(Math.max(0, kutuBas14 - 200), kutuBas14 + KUTU_METNI.length + 40) : '';
  ok(kutu14.length > 0 && kutu14.indexOf('@') < 0 && kutu14.indexOf(ISYERI_UUID) < 0 &&
    kutu14.indexOf(OSGB_UUID) < 0 && kutu14.indexOf(AUTH_UID) < 0 &&
    kutu14.indexOf('<script') < 0 && (kutu14.match(/Pilot mod açık/g) || []).length === 1,
    'T14: kutuda sunucu/kimlik değeri (uuid, e-posta, script) yok; metin sabit ve tek', kutu14);
  h.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: 'izleyici-1', eposta: 'izleyici@test.local', adSoyad: 'Test İzleyici',
    rol: 'goruntuleyici', osgbId: OSGB_UUID
  });
  /* Görüntüleyiciye bir işyeri atanır: ekran "atama yok" kapısına değil, #ekip
     ekranının kendi yetki kapısına düşsün (bilgi kutusu yine çizilmemeli). */
  const izleyiciKayit14 = h.ISG.depo.kullaniciEpostaBul('izleyici@test.local');
  const hIsyeri14 = (h.ISG.depo.al().isyerleri || [])[0];
  if (izleyiciKayit14 && hIsyeri14) { izleyiciKayit14.isyerleri = [hIsyeri14.id]; }
  h.ISG.yetki.oturumAc(izleyiciKayit14);
  h.ISG.uygulama.ciz();
  const izleyiciEkip = String((h.doc.getElementById('gorunum') || {}).innerHTML || '');
  ok(izleyiciEkip.indexOf(KUTU_METNI) < 0 && /Erişim yok/.test(izleyiciEkip) &&
    izleyiciEkip.indexOf('uyari-serit') < 0,
    'T14: yetkisiz (görüntüleyici) hesapta yalnız "Erişim yok" var, bilgi kutusu çizilmedi',
    izleyiciEkip.slice(0, 400));
  /* Pilot dışı mod (eski proje): yetkili bir yerel yönetici aynı ekranı açar ama
     kutu HİÇ çizilmez. Böylece "kutu yok" sonucu yetki kapısından değil pilot
     mod kapısından gelir. */
  i11.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: 'yerel-1', eposta: 'yerel@test.local', adSoyad: 'Yerel Yönetici',
    rol: 'yonetici', osgbId: ''
  });
  i11.ISG.yetki.oturumAc(i11.ISG.depo.kullaniciEpostaBul('yerel@test.local'));
  i11.pencere.location.hash = '#ekip';
  i11.ISG.uygulama.ciz();
  const pilotDisiEkip = String((i11.doc.getElementById('gorunum') || {}).innerHTML || '');
  ok(pilotDisiEkip.indexOf(KUTU_METNI) < 0 && pilotDisiEkip.indexOf('Pilot mod açık') < 0 &&
    pilotDisiEkip.indexOf('uyari-serit uyari') < 0 && /Kullanıcılar ve yetkiler/.test(pilotDisiEkip),
    'T14: pilot dışı modda yetkili yöneticiye aynı ekran açılıyor, bilgi kutusu hiç çizilmiyor');

  /* --- T15: bulutUuid küçük-harf normalizasyonu ve depo.yukle damga atmaz --- */
  const g = await pilotGiris(pencereKur());
  const gAnlik = JSON.parse(JSON.stringify(g.ISG.depo.al()));
  const gKayitOnce = (gAnlik.isyerleri || []).filter((kayit) => kayit && kayit.bulutUuid)[0];
  ok(!!gKayitOnce && gKayitOnce.bulutUuid === ISYERI_UUID,
    'T15: eşitlenen kaydın bulutUuid alanı küçük harfli uuid', gKayitOnce && gKayitOnce.bulutUuid);
  const damgaOnce15 = gKayitOnce && gKayitOnce.guncelleme;
  const senkronKayitOnce15 = JSON.stringify((gAnlik.senkron || {}).kayit || {});
  if (gKayitOnce) { gKayitOnce.bulutUuid = String(gKayitOnce.bulutUuid).toUpperCase(); }
  g.ISG.depo.yukle(gAnlik);
  const gVeri15 = g.ISG.depo.al();
  const gKayit15 = (gVeri15.isyerleri || [])[0];
  ok(!!gKayit15 && gKayit15.bulutUuid === ISYERI_UUID.toUpperCase() &&
    gKayit15.guncelleme === damgaOnce15 &&
    JSON.stringify((gVeri15.senkron || {}).kayit || {}) === senkronKayitOnce15,
    'T15: depo.yukle yeni damga üretmedi (guncelleme + senkron.kayit aynen korundu)',
    JSON.stringify({ bulutUuid: gKayit15 && gKayit15.bulutUuid, guncelleme: gKayit15 && gKayit15.guncelleme }));
  const sonuc15 = await g.ISG.bulut.pilot.isyeriEsitle([
    { id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri', tehlike_sinifi: 'tehlikeli', aktif: true }
  ]);
  ok(!!sonuc15 && sonuc15.eklenen === 0 && sonuc15.guncellenen === 0 && sonuc15.degisen === 0,
    'T15: BÜYÜK harfli bulutUuid aynı yerel kayda eşlendi (kopya üretilmedi)', JSON.stringify(sonuc15));
  const gListe15 = g.ISG.depo.al().isyerleri || [];
  ok(gListe15.length === 1 && !!gKayit15 && gListe15[0].id === gKayit15.id &&
    gListe15[0].bulutUuid === ISYERI_UUID.toUpperCase(),
    'T15: eşitleme sonrası tek kayıt ve uuid büyük harf biçimiyle korundu',
    JSON.stringify(gListe15.map((kayit) => kayit && kayit.id)));
  ok(/var BULUT_UUID_DESENI =\s*\/\^\[0-9a-f\]\{8\}[^\n]*\/i;/.test(depoKaynak),
    'T15: uuid biçim denetimi büyük/küçük harf duyarsız (i bayrağı)');

  /* --- T16: pilot kullanıcı kurumId = osgb_id; OSGB Müdürü kapsamı korunur --- */
  const gPilotKullanici = (g.ISG.depo.al().kullanicilar || []).filter((k) => k && k.pilot === true)[0];
  ok(!!gPilotKullanici && gPilotKullanici.id === 'pilot-' + AUTH_UID &&
    gPilotKullanici.pilotUserId === AUTH_UID && gPilotKullanici.kurumId === OSGB_UUID &&
    gPilotKullanici.osgbId === OSGB_UUID && gPilotKullanici.rol === 'sistemYoneticisi' &&
    (gPilotKullanici.sifre || '') === '' && Array.isArray(gPilotKullanici.isyerleri),
    'T16: pilot girişinde yerel kullanıcı kaydı kurumId = osgb_id ile yazıldı (parola yok)',
    JSON.stringify(gPilotKullanici));
  g.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: 'mudur-1', eposta: 'mudur@test.local', adSoyad: 'Pilot Müdür',
    rol: 'osgbMuduru', osgbId: OSGB_UUID
  });
  const mudurKayit = g.ISG.depo.kullaniciEpostaBul('mudur@test.local');
  const mudurKapsam = g.ISG.yetki.kullaniciErisim(mudurKayit);
  const gIsyeriId = (g.ISG.depo.al().isyerleri || [])[0].id;
  ok(!!mudurKayit && mudurKayit.kurumId === OSGB_UUID &&
    Array.isArray(mudurKapsam) && mudurKapsam.length === 1 && mudurKapsam[0] === gIsyeriId,
    'T16: OSGB Müdürü eşitlenen işyerini görüyor (yerel kurumId bulut satırıyla ezilmedi)',
    JSON.stringify(mudurKapsam));
  const baskaKurumKapsam = g.ISG.yetki.kullaniciErisim(
    Object.assign({}, mudurKayit, { kurumId: YENI_UUID }));
  ok(Array.isArray(baskaKurumKapsam) && baskaKurumKapsam.length === 0,
    'T16: başka kurumun müdürü aynı işyerini görmüyor (OSGB izolasyonu korunuyor)',
    JSON.stringify(baskaKurumKapsam));
  /* Yerel kurum kaydı VARSA (kurumlar listesinde tanımlı) bulut satırının
     osgb_id'si yerel kurumId'yi EZMEZ; kapsam iki yönde de korunur. */
  const gVeri16 = g.ISG.depo.al();
  const gIsyeri16 = (gVeri16.isyerleri || [])[0];
  if (gIsyeri16) { gIsyeri16.kurumId = OSGB_UUID; }
  gVeri16.kurumlar = Array.isArray(gVeri16.kurumlar) ? gVeri16.kurumlar : [];
  if (!gVeri16.kurumlar.some((kurum) => kurum && kurum.id === OSGB_UUID)) {
    gVeri16.kurumlar.push({ id: OSGB_UUID, ad: 'Pilot OSGB' });
  }
  const sonuc16 = await g.ISG.bulut.pilot.isyeriEsitle([
    { id: ISYERI_UUID, osgb_id: YENI_UUID, ad: 'Pilot İşyeri', tehlike_sinifi: 'tehlikeli', aktif: true }
  ]);
  const gIsyeri16b = (g.ISG.depo.al().isyerleri || [])[0];
  ok(!!sonuc16 && !!gIsyeri16b && gIsyeri16b.kurumId === OSGB_UUID && sonuc16.guncellenen === 0 &&
    g.ISG.yetki.kullaniciErisim(mudurKayit).length === 1 &&
    g.ISG.yetki.kullaniciErisim(Object.assign({}, mudurKayit, { kurumId: YENI_UUID })).length === 0,
    'T16: başka OSGB satırı tanımlı yerel kurumIdyi ezmedi (kapsam iki yönde de korunuyor)',
    JSON.stringify({ kurumId: gIsyeri16b && gIsyeri16b.kurumId, sonuc: sonuc16 }));

  /* --- T17: CSS dayanıklılığı (kart taşması ve baskıda bölünme) --- */
  const cssKaynak = dosyaOku('assets/css/style.css');
  const isyeriKartBlok = (cssKaynak.match(/\.isyeri-kart \{[^}]*\}/) || [''])[0];
  ok(isyeriKartBlok.length > 0 && /min-width: 0/.test(isyeriKartBlok),
    'T17: .isyeri-kart min-width: 0 taşıyor (uzun ad/kimlik ızgarayı taşırmıyor)', isyeriKartBlok);
  ok(/\.kart, \.kpi, \.risk-kart, \.isyeri-kart \{[^}]*break-inside: avoid/.test(cssKaynak),
    'T17: baskıda .isyeri-kart bölünmüyor (break-inside: avoid)');
  const uyariSeritBlok = (cssKaynak.match(/\.uyari-serit \{[^}]*\}/) || [''])[0];
  ok(uyariSeritBlok.length > 0 && /display: flex/.test(uyariSeritBlok) &&
    cssKaynak.indexOf('.uyari-serit.uyari') >= 0,
    'T17: pilot bilgi kutusunun sınıfları (.uyari-serit / .uyari) tanımlı', uyariSeritBlok);

  /* --- T18: FAZ-3.8 — OSGB Müdürü kendi OSGB'sinde işyeri ekler/düzenler ---
     Sunucu tarafı (04 RLS) osgbMuduru'yu `isg_isyeri` INSERT/UPDATE'te kapsar,
     DELETE'te KAPSAMAZ; istemci aynı kuralı `isyeriYonetir` ile açar. Bütün
     veriler sentetiktir; canlı ağa istek gitmez. */
  const rls04 = dosyaOku('supabase/pilot/04_rls_politikalari.sql');
  const osgbYonBlok18 = (rls04.match(/create or replace function public\.isg_osgb_yoneticisi[\s\S]*?\$\$;/) || [''])[0];
  ok(osgbYonBlok18.indexOf("'osgbMuduru'") > 0 && /u\.osgb_id\s*=\s*p_osgb/.test(osgbYonBlok18),
    'T18: isg_osgb_yoneticisi osgbMuduru’yu kendi OSGB’siyle sınırlı kapsar (K-4)');
  const insertBlok18 = (rls04.match(/create policy isg_isyeri_insert[\s\S]*?;/) || [''])[0];
  const updateBlok18 = (rls04.match(/create policy isg_isyeri_update[\s\S]*?;/) || [''])[0];
  const deleteBlok18 = (rls04.match(/create policy isg_isyeri_delete[\s\S]*?;/) || [''])[0];
  ok(/isg_osgb_yoneticisi\(auth\.uid\(\), osgb_id\)/.test(insertBlok18) &&
    (updateBlok18.match(/isg_osgb_yoneticisi\(auth\.uid\(\), osgb_id\)/g) || []).length === 2,
    'T18: isg_isyeri INSERT/UPDATE osgbMuduru’ya kendi OSGB’sinde açık');
  ok(/isg_sistem_yoneticisi\(auth\.uid\(\)\)/.test(deleteBlok18) &&
    deleteBlok18.indexOf('isg_osgb_yoneticisi') < 0 &&
    deleteBlok18.indexOf('osgbMuduru') < 0,
    'T18: isg_isyeri DELETE yalnız sistem yöneticisinde (osgbMuduru silemez)', deleteBlok18.trim());
  const k03Blok18 = (rls04.match(/create or replace function public\.isg_k03_yasak[\s\S]*?\$\$;/) || [''])[0];
  ok(k03Blok18.indexOf("'osgbMuduru'") > 0 && k03Blok18.indexOf("'sistemYoneticisi'") > 0,
    'T18: K-03=A sunucu tarafında osgbMuduru’yu da kapsıyor (sağlık her eylemde kapalı)');

  const m = await pilotGiris(pencereKur());
  m.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: 'mudur-1', eposta: 'mudur@test.local', adSoyad: 'Pilot Müdür',
    rol: 'osgbMuduru', osgbId: OSGB_UUID
  });
  m.ISG.yetki.oturumAc(m.ISG.depo.kullaniciEpostaBul('mudur@test.local'));
  m.ISG.uygulama.girisSonrasi();
  await bekle(160);
  const menuIsyeri18 = m.doc.querySelector('.menu-oge[data-sayfa="isyerleri"]');
  const menuEkip18 = m.doc.querySelector('.menu-oge[data-sayfa="ekip"]');
  const menuSistem18 = m.doc.querySelector('.menu-oge[data-sayfa="sistem"]');
  /* FAZ-4.1: pilot modda OSGB Müdürüne DAR ekip kapısı açıldı (`ekipYonetir`
     + pilot mod). `sistem` sayfası ve diğer yönetim kapıları kapalı kalır. */
  ok(!!menuIsyeri18 && menuIsyeri18.hidden === false &&
    !!menuEkip18 && menuEkip18.hidden === false &&
    !!menuSistem18 && menuSistem18.hidden === true,
    'T18: OSGB Müdürünün menüsünde İşyerleri + (pilot) Ekip açık, sistem gizli');

  m.pencere.location.hash = '#isyerleri';
  m.ISG.uygulama.ciz();
  const mudurSayfa18 = String((m.doc.getElementById('gorunum') || {}).innerHTML || '');
  ok(mudurSayfa18.indexOf('Erişim yok') < 0 &&
    !!m.doc.querySelector('[data-islem="isyeri-yeni"]') &&
    !!m.doc.querySelector('[data-islem="isyeri-duzenle"]') &&
    !m.doc.querySelector('[data-islem="isyeri-sil"]') &&
    !m.doc.querySelector('[data-islem="dosya-yeni"]') &&
    !m.doc.querySelector('[data-islem="kurum-duzenle"]') &&
    !m.doc.querySelector('[data-islem="kurum-sil"]'),
    'T18: İşyerleri ekranı açılır; ekle/düzenle var, sil/dosya/kurum düğmeleri yok');

  m.doc.querySelector('[data-islem="isyeri-yeni"]').click();
  await bekle(140);
  const mForm18 = m.doc.getElementById('isyeriForm');
  const mKurum18 = mForm18.elements.kurumId;
  ok(mKurum18.options.length === 1 && mKurum18.value === OSGB_UUID,
    'T18: işyeri formu kurum alanı yalnız kendi OSGB’sine kilitli',
    mKurum18.value + ' / seçenek=' + mKurum18.options.length);
  mForm18.elements.ad.value = 'Mudur Isyeri 18';
  mForm18.elements.tehlikeSinifi.value = 'az';
  const mIsyeriOnce18 = uclari(m.gunluk, '/rest/v1/isg_isyeri').length;
  mForm18.dispatchEvent(new m.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(300);
  const yeni18 = (m.ISG.depo.al().isyerleri || []).filter((i) => i.ad === 'Mudur Isyeri 18')[0];
  ok(!!yeni18 && yeni18.kurumId === OSGB_UUID,
    'T18: OSGB Müdürü kendi kurumuna işyeri ekledi', yeni18 && yeni18.kurumId);
  const post18 = uclari(m.gunluk, '/rest/v1/isg_isyeri').slice(mIsyeriOnce18)
    .filter((k) => k.yontem === 'POST');
  const postGovde18 = (Array.isArray(post18[0] && post18[0].govde) ? post18[0].govde[0] : null) || {};
  ok(post18.length === 1 && postGovde18.osgb_id === OSGB_UUID && postGovde18.ad === 'Mudur Isyeri 18',
    'T18: ekleme pilot isg_isyeri POST ile kendi osgb_id’siyle yazıldı', JSON.stringify(postGovde18));

  /* Düzenleme aynı kayıt üzerinde çalışır (PATCH id=eq.<uuid>). */
  m.doc.querySelector('[data-islem="isyeri-duzenle"][data-id="' + yeni18.id + '"]').click();
  await bekle(140);
  const mForm18b = m.doc.getElementById('isyeriForm');
  mForm18b.elements.ad.value = 'Mudur Isyeri 18 Duzenlendi';
  const mIsyeriOnce18b = uclari(m.gunluk, '/rest/v1/isg_isyeri').length;
  mForm18b.dispatchEvent(new m.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(300);
  const duzen18 = (m.ISG.depo.al().isyerleri || []).filter((i) => i.id === yeni18.id)[0];
  const patch18 = uclari(m.gunluk, '/rest/v1/isg_isyeri').slice(mIsyeriOnce18b)
    .filter((k) => k.yontem === 'PATCH');
  ok(!!duzen18 && duzen18.ad === 'Mudur Isyeri 18 Duzenlendi' &&
    duzen18.kurumId === OSGB_UUID && patch18.length === 1,
    'T18: OSGB Müdürü kendi işyerini düzenledi (PATCH + kurum bağı korundu)',
    patch18[0] && patch18[0].url);

  /* Silme ve kapsam dışı yazma reddedilir (istemci kapısı). */
  const silmeHatasi18 = await hataYakala(async () => m.ISG.depo.isyeriSil(yeni18.id));
  ok(!!silmeHatasi18 && /yalnızca yöneticilere/.test(String(silmeHatasi18.message)),
    'T18: OSGB Müdürü işyeri silemez', silmeHatasi18 && silmeHatasi18.message);
  ok((m.ISG.depo.al().isyerleri || []).some((i) => i.id === yeni18.id),
    'T18: reddedilen silme kaydı bozmadı');
  m.ISG.depo.al().isyerleri.push({
    id: 'iy-yabanci-18', ad: 'Baska OSGB Isyeri', kurumId: YENI_UUID, tehlikeSinifi: 'az'
  });
  m.ISG.depo.kaydet();
  const yabanci18 = await hataYakala(async () => m.ISG.depo.isyeriKaydet({
    id: 'iy-yabanci-18', ad: 'Ele Gecirildi', kurumId: YENI_UUID
  }));
  ok(!!yabanci18 && /yönetim kapsamınızda değil/.test(String(yabanci18.message)),
    'T18: başka OSGB’nin işyeri düzenlenemez (K-4)', yabanci18 && yabanci18.message);
  const yeniBaskaKurum18 = await hataYakala(async () => m.ISG.depo.isyeriKaydet({
    ad: 'Baska Kurumda Yeni', kurumId: YENI_UUID
  }));
  ok(!!yeniBaskaKurum18 && /yönetim kapsamınızda değil/.test(String(yeniBaskaKurum18.message)),
    'T18: başka kurumda işyeri açılamaz', yeniBaskaKurum18 && yeniBaskaKurum18.message);
  ok(((m.ISG.depo.al().isyerleri || []).filter((i) => i.id === 'iy-yabanci-18')[0] || {}).ad ===
    'Baska OSGB Isyeri',
    'T18: reddedilen kapsam dışı yazma kaydı bozmadı');

  /* Diğer yönetim yazmaları ve ekranlar kapalı kalır. */
  const kurumHatasi18 = await hataYakala(async () => m.ISG.depo.kurumKaydet({ ad: 'Yetkisiz OSGB' }));
  const kullaniciHatasi18 = await hataYakala(async () => m.ISG.depo.kullaniciKaydet({
    id: '', adSoyad: 'Yetkisiz', eposta: 'yetkisiz@test.local', sifre: '1234',
    rol: 'sistemYoneticisi', isyerleri: []
  }));
  ok(!!kurumHatasi18 && /yalnızca yöneticilere/.test(String(kurumHatasi18.message)) &&
    !!kullaniciHatasi18,
    'T18: kurum/kullanıcı yönetimi OSGB Müdürüne kapalı');
  ok(m.ISG.yetki.saglikGoruntule() === false && m.ISG.yetki.saglikIzin('ekle') === false &&
    m.ISG.yetki.saglikIzin('disaAktar') === false,
    'T18: K-03=A korunuyor (sağlık okuma/yazma/dışa aktarma kapalı)');
  m.pencere.location.hash = '#ekip';
  m.ISG.uygulama.ciz();
  await bekle(140);
  const ekip18 = String((m.doc.getElementById('gorunum') || {}).innerHTML || '');
  const ekipDugme18 = !!m.doc.querySelector('#gorunum [data-islem="ekip-uye-ekle"]');
  const kullaniciDugme18 = !!m.doc.querySelector(
    '#gorunum [data-islem="kullanici-yeni"], #gorunum [data-islem="kullanici-sifre"]');
  m.pencere.location.hash = '#sistem';
  m.ISG.uygulama.ciz();
  await bekle(120);
  const sistem18 = String((m.doc.getElementById('gorunum') || {}).innerHTML || '');
  /* FAZ-4.1: pilot modda #ekip OSGB Müdürüne DAR kapıdan açılır (ekip listesi
     + "Üye Ekle"); yerel kullanıcı listesi/düğmeleri ve #sistem kapalı kalır. */
  ok(ekip18.indexOf('Erişim yok') < 0 && ekipDugme18 && !kullaniciDugme18 &&
    /Erişim yok/.test(sistem18),
    'T18: pilotta #ekip dar kapıdan açılıyor (Üye Ekle), #sistem kapalı',
    JSON.stringify({ ekipDugme18: ekipDugme18, kullaniciDugme18: kullaniciDugme18 }));

  /* --- B-4 (FAZ-3.5): pilot modda bulut ayar diyaloğu eski formu GİZLER --- */
  m.doc.querySelector('[data-islem="bulut-ayar"]').click();
  await bekle(140);
  const bulutDiyalogB4 = m.doc.getElementById('bulutDiyalog');
  const bulutFormB4 = m.doc.getElementById('bulutForm');
  ok(bulutDiyalogB4.open === true, 'B-4 UI: bulut diyaloğu pilot modda açıldı');
  ok(m.doc.getElementById('bulutPilotNotu').hidden === false,
    'B-4 UI: pilot notu görünür (elle ayar girilmez bilgisi)');
  ok(bulutDiyalogB4.getAttribute('aria-describedby') === 'bulutPilotNotu',
    'B-4 UI: diyalog pilot notuna aria-describedby ile bağlı',
    bulutDiyalogB4.getAttribute('aria-describedby'));
  ok(bulutFormB4.querySelector('.form-izgara').hidden === true,
    'B-4 UI: eski ayar ızgarası (adres/anahtar/oda/aralık) gizli');
  ok(bulutFormB4.querySelector('button[type="submit"]').hidden === true,
    'B-4 UI: "Bağlan" / "Ayarları kaydet" düğmesi gizli');
  ok(m.doc.getElementById('bulutKimlikNotu').hidden === true &&
    m.doc.getElementById('bulutAyarNotu').hidden === true &&
    m.doc.getElementById('bulutKurulumNotu').hidden === true,
    'B-4 UI: kimlik notu, tanıtım metni ve "Supabase tablosu" kurulum notu gizli');
  ok(m.doc.getElementById('bulutKes').hidden === true &&
    m.doc.getElementById('bulutSimdi').hidden === true,
    'B-4 UI: kes/eşitle düğmeleri pilotta yok (eski eşitleme kapalı)');
  ok(/Pilot bulut · oturum açık/.test(m.doc.getElementById('bulutDurumSatir').textContent),
    'B-4 UI: durum satırı pilot oturumunu bildiriyor',
    m.doc.getElementById('bulutDurumSatir').textContent);

  /* Programla gönderim de reddedilir: ayar yazılmaz, ağ isteği doğmaz. */
  m.doc.getElementById('bulutUrl').value = 'https://baska-proje.supabase.co';
  m.doc.getElementById('bulutAnahtar').value = ANON_JWT;
  m.doc.getElementById('bulutOda').value = 'elle-oda';
  const ayarOnceB4 = m.pencere.localStorage.getItem('isgtakip.bulut');
  const istekOnceB4 = m.gunluk.length;
  bulutFormB4.dispatchEvent(new m.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(200);
  ok(m.doc.getElementById('bulutUyari').hidden === false &&
    /Pilot modda/.test(m.doc.getElementById('bulutUyari').textContent),
    'B-4 UI: form gönderimi pilot uyarısıyla reddedildi',
    m.doc.getElementById('bulutUyari').textContent);
  ok(m.pencere.localStorage.getItem('isgtakip.bulut') === ayarOnceB4 &&
    m.ISG.bulut.ayar() === null,
    'B-4 UI: reddedilen gönderim ayar kaydı oluşturmadı');
  ok(m.gunluk.length === istekOnceB4,
    'B-4 UI: reddedilen gönderimde ağ isteği atılmadı',
    String(m.gunluk.length - istekOnceB4));

  /* --- T19: FAZ-3.11 — pilot OSGB adı `ayarlar.kurum` ile eşitlenir ---
     Üst başlık (`sayfaBaslik` → `span.kurum`) ve kurum şeridi yerel
     `ayarlar.kurum` alanından çizilir. Pilot oturumda bu alanın tek kaynağı
     sunucudaki `isg_osgb.ad` satırıdır; eşleşen satır yoksa eski değer
     TEMİZLENİR (fail-closed). Bütün kimlikler sentetiktir; canlı ağa istek
     gitmez. */
  const OSGB_B_UUID = '44444444-4444-4444-8444-444444444444';
  const ISYERI_B_UUID = '55555555-5555-4555-8555-555555555555';
  const ESKI_KURUM = 'Eski OSGB A';
  const mudurUyelik = function (kimlik, osgbId) {
    return {
      id: kimlik, user_id: AUTH_UID, osgb_id: osgbId, rol: 'osgbMuduru',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    };
  };
  /* Eski tarayıcı oturumundan kalan yerel durum: serbest metin + tek kurum
     kaydı (`kr1`) aynı eski OSGB adını gösteriyor. */
  function eskiKurumYerlestir(kurulum) {
    const anlik = JSON.parse(JSON.stringify(kurulum.ISG.depo.al()));
    anlik.ayarlar = anlik.ayarlar || {};
    anlik.ayarlar.kurum = ESKI_KURUM;
    anlik.kurumlar = [{ id: 'kr1', ad: ESKI_KURUM, olusturma: '2026-01-01T00:00:00.000Z' }];
    kurulum.ISG.depo.yukle(anlik);
  }
  function gorunumMetni(kurulum) {
    return String((kurulum.doc.getElementById('gorunum') || {}).innerHTML || '');
  }

  /* T19a: tarayıcıda "Eski OSGB A" yazılıyken OSGB B kullanıcısı girer;
     kapsam okuması `isg_osgb` satırındaki adı yerel kuruma yazar. */
  const n = pencereKur();
  eskiKurumYerlestir(n);
  n.durum.uyelikSatirlari = [mudurUyelik('uy-2', OSGB_B_UUID)];
  n.durum.osgbSatirlari = [
    { id: OSGB_UUID, ad: 'Test OSGB A', aktif: true },
    { id: OSGB_B_UUID, ad: 'Test OSGB B', aktif: true }
  ];
  n.durum.isyeriSatirlari = [{
    id: ISYERI_B_UUID, osgb_id: OSGB_B_UUID, ad: 'Test İşyeri B',
    tehlike_sinifi: 'tehlikeli', aktif: true
  }];
  ok(n.ISG.depo.al().ayarlar.kurum === ESKI_KURUM,
    'T19a: başlangıçta tarayıcıda eski kurum adı yazılı', n.ISG.depo.al().ayarlar.kurum);
  await pilotGiris(n);
  await bekle(140);
  ok(n.ISG.depo.al().ayarlar.kurum === 'Test OSGB B',
    'T19a: OSGB B girişinde ayarlar.kurum sunucudaki OSGB adına eşitlendi',
    JSON.stringify(n.ISG.depo.al().ayarlar.kurum));
  const kurumB19 = (n.ISG.depo.al().kurumlar || []).filter((k) => k && k.id === OSGB_B_UUID)[0];
  ok(!!kurumB19 && kurumB19.ad === 'Test OSGB B' &&
    (n.ISG.depo.al().kurumlar || []).some((k) => k && k.id === 'kr1'),
    'T19a: kurumlar listesi eşleşen OSGB kaydıyla tutarlı (eski kayıt silinmedi)',
    JSON.stringify(n.ISG.depo.al().kurumlar));
  const baslik19 = gorunumMetni(n);
  ok(baslik19.indexOf('Test OSGB B') >= 0 && baslik19.indexOf(ESKI_KURUM) < 0 &&
    baslik19.indexOf('Test OSGB A') < 0,
    'T19a: üst başlık yeni OSGB adını gösteriyor; eski/başka OSGB adı yok');
  n.pencere.location.hash = '#isyerleri';
  n.ISG.uygulama.ciz();
  const isyeriSayfa19 = gorunumMetni(n);
  ok(/Kurum: <strong>Test OSGB B<\/strong>/.test(isyeriSayfa19) &&
    isyeriSayfa19.indexOf(ESKI_KURUM) < 0,
    'T19a: kurum şeridi Test OSGB B yazıyor (eski kurum adı kalmadı)');
  const gorunur19 = (n.ISG.yetki.gorunum().isyerleri || []).map((i) => i.ad);
  ok(JSON.stringify(gorunur19) === JSON.stringify(['Test İşyeri B']),
    'T19a: OSGB Müdürü yalnız kendi işyerini görüyor (kapsam korunuyor)',
    JSON.stringify(gorunur19));

  /* T19b: eşleşen `isg_osgb` satırı YOKSA eski kurum adı temizlenir
     (fail-closed) ve idempotentlik korunur. */
  const p19 = pencereKur();
  eskiKurumYerlestir(p19);
  p19.durum.uyelikSatirlari = [mudurUyelik('uy-3', OSGB_B_UUID)];
  /* Kullanıcının osgb_id'si ile eşleşen satır YOK (yalnız başka OSGB var). */
  p19.durum.osgbSatirlari = [{ id: OSGB_UUID, ad: 'Test OSGB A', aktif: true }];
  p19.durum.isyeriSatirlari = [];
  await pilotGiris(p19);
  await bekle(140);
  ok(p19.ISG.depo.al().ayarlar.kurum === '',
    'T19b: eşleşen isg_osgb satırı yoksa eski kurum adı temizlendi (fail-closed)',
    JSON.stringify(p19.ISG.depo.al().ayarlar.kurum));
  const baslik19b = gorunumMetni(p19);
  ok(baslik19b.indexOf(ESKI_KURUM) < 0 && baslik19b.indexOf('Test OSGB A') < 0,
    'T19b: başlıkta ne eski ne başka OSGB adı var');
  ok(!(p19.ISG.depo.al().kurumlar || []).some((k) => k && k.id === OSGB_UUID),
    'T19b: eşleşmeyen OSGB için kurum kaydı oluşturulmadı',
    JSON.stringify(p19.ISG.depo.al().kurumlar));

  let kaydet19 = 0;
  const depoP19 = p19.ISG.depo;
  const kaydetAsil19 = depoP19.kaydet;
  depoP19.kaydet = function () { kaydet19 += 1; return kaydetAsil19.apply(this, arguments); };
  const es1 = p19.ISG.bulut.pilot.kurumEsitle([
    { id: OSGB_B_UUID, ad: 'Test OSGB B', aktif: true }
  ]);
  const es2 = p19.ISG.bulut.pilot.kurumEsitle([
    { id: OSGB_B_UUID, ad: 'Test OSGB B', aktif: true }
  ]);
  depoP19.kaydet = kaydetAsil19;
  ok(!!es1 && es1.kurum === 'Test OSGB B' && es1.degisti === true &&
    !!es2 && es2.degisti === false && kaydet19 === 1 &&
    p19.ISG.depo.al().ayarlar.kurum === 'Test OSGB B',
    'T19b: kurum eşitlemesi idempotent (ikinci çağrıda depo.kaydet çağrılmadı)',
    JSON.stringify({ es1: es1, es2: es2, kaydet: kaydet19 }));
  const es3 = p19.ISG.bulut.pilot.kurumEsitle([]);
  ok(!!es3 && es3.kurum === '' && p19.ISG.depo.al().ayarlar.kurum === '',
    'T19b: boş satır listesi (eşleşme yok) kurum adını temizliyor', JSON.stringify(es3));

  /* T19c: aynı tarayıcıda OSGB A oturumu → çıkış → OSGB B oturumu.
     Önceki OSGB'nin adı, işyeri ya da seçili kapsamı (`UI.kapsam`) kalmaz. */
  const q = pencereKur();
  q.durum.uyelikSatirlari = [mudurUyelik('uy-4', OSGB_UUID)];
  q.durum.osgbSatirlari = [
    { id: OSGB_UUID, ad: 'Test OSGB A', aktif: true },
    { id: OSGB_B_UUID, ad: 'Test OSGB B', aktif: true }
  ];
  q.durum.isyeriSatirlari = [{
    id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Test İşyeri A',
    tehlike_sinifi: 'tehlikeli', aktif: true
  }];
  await pilotGiris(q);
  await bekle(140);
  const aIsyeri19 = (q.ISG.depo.al().isyerleri || [])[0];
  ok(q.ISG.depo.al().ayarlar.kurum === 'Test OSGB A' && !!aIsyeri19 &&
    aIsyeri19.kurumId === OSGB_UUID,
    'T19c: OSGB A oturumunda kurum adı ve işyeri A olarak eşitlendi',
    JSON.stringify({ kurum: q.ISG.depo.al().ayarlar.kurum, kurumId: aIsyeri19 && aIsyeri19.kurumId }));
  /* Kullanıcı A işyerini kapsam filtresi olarak seçer. */
  q.ISG.ui.kapsam = aIsyeri19.id;
  q.pencere.location.hash = '#isyerleri';
  q.ISG.uygulama.ciz();
  ok(gorunumMetni(q).indexOf('Test İşyeri A') >= 0 && gorunumMetni(q).indexOf('Test OSGB A') >= 0,
    'T19c: A oturumunda işyeri A ve kurum adı ekranda');
  /* Çıkış + OSGB B kullanıcısıyla giriş (aynı pencere, aynı localStorage). */
  q.ISG.yetki.oturumKapat();
  q.durum.uyelikSatirlari = [mudurUyelik('uy-5', OSGB_B_UUID)];
  q.durum.isyeriSatirlari = [{
    id: ISYERI_B_UUID, osgb_id: OSGB_B_UUID, ad: 'Test İşyeri B',
    tehlike_sinifi: 'tehlikeli', aktif: true
  }];
  await pilotGiris(q);
  await bekle(180);
  const qMetni = gorunumMetni(q);
  ok(q.ISG.depo.al().ayarlar.kurum === 'Test OSGB B',
    'T19c: OSGB B girişinde ayarlar.kurum Test OSGB B oldu',
    JSON.stringify(q.ISG.depo.al().ayarlar.kurum));
  ok(qMetni.indexOf('Test OSGB B') >= 0 && qMetni.indexOf('Test OSGB A') < 0 &&
    qMetni.indexOf(ESKI_KURUM) < 0 && qMetni.indexOf('Test İşyeri A') < 0,
    'T19c: başlıkta ve işyerleri ekranında önceki OSGB adı/işyeri kalmadı');
  ok(q.ISG.ui.kapsam === '',
    'T19c: önceki oturumun seçili kapsamı (UI.kapsam) temizlendi',
    JSON.stringify(q.ISG.ui.kapsam));
  const gorunur19c = (q.ISG.yetki.gorunum().isyerleri || []).map((i) => i.ad);
  ok(JSON.stringify(gorunur19c) === JSON.stringify(['Test İşyeri B']),
    'T19c: OSGB B müdürü yalnız kendi işyerini görüyor (A işyeri kapsam dışı)',
    JSON.stringify(gorunur19c));
  /* Görünür kapsamda olmayan (önceki OSGB'ye ait) bir seçim, sonraki kapsam
     okumasında temizlenir. */
  q.ISG.ui.kapsam = aIsyeri19.id;
  q.ISG.uygulama.pilotKapsamOkuTetikle();
  await bekle(180);
  ok(q.ISG.ui.kapsam === '',
    'T19c: görünür kapsamda olmayan işyeri seçimi kapsam okumasında temizlendi',
    JSON.stringify(q.ISG.ui.kapsam));

  /* --- T20: FAZ-4.1c — `isg_uyelik_isyeri` atamaları → yerel kapsam ---
     `ekip-uye-ekle` üyeyi `isg_uyelik` + `isg_uyelik_isyeri` satırlarıyla
     oluşturur; girişte bu atamalar okunup yerel `kullanicilar[].isyerleri`
     alanına yazılmalıdır (K-4: iki bayrak ayrı + tarih aralığı). Bütün
     kimlikler sentetiktir; canlı ağa istek gitmez. */
  const ISYERI_C_UUID = '66666666-6666-4666-8666-666666666666';
  const ISYERI_D_UUID = '77777777-7777-4777-8777-777777777777';
  const BUGUN_20 = (function () {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
  })();
  const gecerliAtama20 = function (isyeriId) {
    return {
      isyeri_id: isyeriId, erisim_izni: true, aktif_gorevlendirme: true,
      baslangic_tarihi: null, bitis_tarihi: null
    };
  };
  const uyelik20 = function (rol, ek) {
    return Object.assign({
      id: 'uy-20-' + rol, user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: rol,
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }, ek || {});
  };
  const ikiIsyeri20 = [
    { id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri', tehlike_sinifi: 'tehlikeli', aktif: true },
    { id: ISYERI_C_UUID, osgb_id: OSGB_UUID, ad: 'Atanmamış İşyeri', tehlike_sinifi: 'az', aktif: true }
  ];

  /* T20a: `yetkili` (İSG Uzmanı) — atandığı işyeri panelde açılır. */
  const r = pencereKur();
  r.durum.uyelikSatirlari = [uyelik20('yetkili', { nitelik: 'isgUzmani', uzman_sinifi: 'A' })];
  r.durum.isyeriSatirlari = ikiIsyeri20;
  r.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_UUID)];
  await pilotGiris(r);
  await bekle(200);
  const rIsyerleri = r.ISG.depo.al().isyerleri || [];
  const rIsyeri = rIsyerleri.filter((i) => i && i.bulutUuid === ISYERI_UUID)[0];
  const rAtanmayan = rIsyerleri.filter((i) => i && i.bulutUuid === ISYERI_C_UUID)[0];
  const rKullanici = r.ISG.depo.kullaniciBul('pilot-' + AUTH_UID);
  ok(!!rIsyeri && !!rAtanmayan && !!rKullanici &&
    JSON.stringify(rKullanici.isyerleri) === JSON.stringify([rIsyeri.id]) &&
    rKullanici.tumIsyerleri === false,
    'T20a: yetkili girişinde isg_uyelik_isyeri ataması yerel isyerleri kapsamına yazıldı',
    JSON.stringify({ kapsam: rKullanici && rKullanici.isyerleri, isyeri: rIsyeri && rIsyeri.id }));
  ok(r.ISG.yetki.atamaYok() === false && r.ISG.yetki.kapsamda(rIsyeri.id) === true &&
    r.ISG.yetki.degistirebilir(rIsyeri.id) === true &&
    r.ISG.yetki.degistirebilir(rAtanmayan.id) === false,
    'T20a: yetkili atandığı işyerinde değiştirebilir, atanmadığında değiştiremez',
    JSON.stringify(r.ISG.yetki.kapsam()));
  const rMetin20 = gorunumMetni(r);
  ok(rMetin20.indexOf('İşyeri atamanız bulunmuyor') < 0 &&
    String(r.doc.title).indexOf('Genel bakış') === 0,
    'T20a: "İşyeri atamanız bulunmuyor" ekranı kalktı, panel otomatik açıldı',
    String(r.doc.title));
  const rGorunur20 = (r.ISG.yetki.gorunum().isyerleri || []).map((i) => i.ad);
  ok(JSON.stringify(rGorunur20) === JSON.stringify(['Pilot İşyeri']),
    'T20a: arayüzün gördüğü işyeri listesi yalnız atanan işyeri (atanmamış görünmüyor)',
    JSON.stringify(rGorunur20));
  r.pencere.location.hash = '#personel';
  r.ISG.uygulama.ciz();
  ok(gorunumMetni(r).indexOf('Erişim yok') < 0 &&
    String(r.doc.title).indexOf('Personel listesi') === 0,
    'T20a: yetkili atamasıyla veri ekranını açabiliyor (personel listesi)',
    String(r.doc.title));
  const atamaIstek20 = uclari(r.gunluk, '/rest/v1/isg_uyelik_isyeri')
    .filter((k) => k.yontem === 'GET');
  ok(atamaIstek20.length === 1 &&
    /select=isyeri_id,erisim_izni,aktif_gorevlendirme,baslangic_tarihi,bitis_tarihi/.test(atamaIstek20[0].url) &&
    atamaIstek20[0].url.indexOf('user_id=eq.' + AUTH_UID) >= 0 &&
    atamaIstek20[0].basliklar.Authorization === 'Bearer ' + ILK_TOKEN,
    'T20a: atama okuması oturumdaki kullanıcıya süzülüp Bearer token ile tek kez gitti',
    atamaIstek20[0] && atamaIstek20[0].url);

  /* T20b: K-4 — eksik bayrak, süresi geçmiş/başlamamış, bozuk tarih. */
  const k4Durumlari20 = [
    { etiket: 'erisim_izni=false', satir: { isyeri_id: ISYERI_UUID, erisim_izni: false, aktif_gorevlendirme: true } },
    { etiket: 'aktif_gorevlendirme=false', satir: { isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: false } },
    { etiket: 'bitis_tarihi gecmis', satir: { isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: true, bitis_tarihi: '2020-01-01' } },
    { etiket: 'baslangic_tarihi gelecekte', satir: { isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: true, baslangic_tarihi: '2999-01-01' } },
    { etiket: 'bozuk tarih', satir: { isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: true, bitis_tarihi: '2026-13-99x' } },
    { etiket: 'bayraklar eksik', satir: { isyeri_id: ISYERI_UUID } }
  ];
  const k4Sonuc20 = [];
  for (let i = 0; i < k4Durumlari20.length; i += 1) {
    const sonucK4 = await r.ISG.bulut.pilot.atamaEsitle([k4Durumlari20[i].satir]);
    k4Sonuc20.push({
      etiket: k4Durumlari20[i].etiket,
      atanan: sonucK4 && sonucK4.atanan,
      kapsam: r.ISG.yetki.kapsam().length
    });
  }
  ok(k4Sonuc20.every((s) => s.atanan === 0 && s.kapsam === 0),
    'T20b: K-4 — eksik bayrak / süresi geçmiş / başlamamış / bozuk tarihli atama reddedildi',
    JSON.stringify(k4Sonuc20));

  /* T20c: bugünü kapsayan tarih aralığı geçerli (sınırlar dahil) + idempotent. */
  const bugunAtama20 = await r.ISG.bulut.pilot.atamaEsitle([{
    isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: true,
    baslangic_tarihi: BUGUN_20, bitis_tarihi: BUGUN_20
  }]);
  ok(!!bugunAtama20 && bugunAtama20.atanan === 1 &&
    JSON.stringify(r.ISG.yetki.kapsam()) === JSON.stringify([rIsyeri.id]),
    'T20c: bugünü kapsayan tarih aralığı geçerli (sınır günler dahil)',
    JSON.stringify(bugunAtama20));
  let kaydet20 = 0;
  const depo20 = r.ISG.depo;
  const kaydetAsil20 = depo20.kaydet;
  depo20.kaydet = function () { kaydet20 += 1; return kaydetAsil20.apply(this, arguments); };
  const tekrar20 = await r.ISG.bulut.pilot.atamaEsitle([gecerliAtama20(ISYERI_UUID)]);
  depo20.kaydet = kaydetAsil20;
  ok(!!tekrar20 && tekrar20.degisti === false && tekrar20.atanan === 1 && kaydet20 === 0 &&
    rKullanici.tumIsyerleri === false,
    'T20c: aynı atama ikinci kez yazılmadı (idempotent, depo.kaydet çağrılmadı)',
    JSON.stringify({ tekrar: tekrar20, kaydet: kaydet20 }));
  const eslesmeyen20 = await r.ISG.bulut.pilot.atamaEsitle([gecerliAtama20(ISYERI_D_UUID)]);
  ok(!!eslesmeyen20 && eslesmeyen20.atanan === 0 && r.ISG.yetki.kapsam().length === 0,
    'T20c: yerelde karşılığı olmayan isyeri_id kapsam üretmedi (fail-closed)',
    JSON.stringify(eslesmeyen20));

  /* T20d: atama okuması başarısızken kapsam DEĞİŞMEZ (genişleme yok). */
  await r.ISG.bulut.pilot.atamaEsitle([gecerliAtama20(ISYERI_UUID)]);
  r.durum.atamaDurum = 500;
  r.ISG.uygulama.pilotKapsamOkuTetikle();
  await bekle(240);
  const kapsamSon20 = r.ISG.bulut.pilot.sonKapsam();
  ok(!!kapsamSon20 && kapsamSon20.atama === null &&
    JSON.stringify(r.ISG.yetki.kapsam()) === JSON.stringify([rIsyeri.id]) &&
    uclari(r.gunluk, '/rest/v1/isg_osgb').length === 2,
    'T20d: atama okuması başarısızken kurum/işyeri eşitlemesi sürdü, kapsam genişlemedi',
    JSON.stringify({ atama: kapsamSon20 && kapsamSon20.atama, kapsam: r.ISG.yetki.kapsam() }));
  r.durum.atamaDurum = 200;

  /* T20e: rol kilitleri ve eski davranış bozulmadı. */
  const s = pencereKur();
  s.durum.uyelikSatirlari = [uyelik20('osgbMuduru')];
  s.durum.isyeriSatirlari = ikiIsyeri20;
  s.durum.isyeriAtamaSatirlari = [];
  await pilotGiris(s);
  await bekle(200);
  const sKullanici = s.ISG.depo.kullaniciBul('pilot-' + AUTH_UID);
  const sKapsam = s.ISG.yetki.kapsam();
  ok(!!sKullanici && Array.isArray(sKullanici.isyerleri) && sKullanici.isyerleri.length === 0 &&
    sKullanici.tumIsyerleri === false && sKapsam.length === 2 &&
    s.ISG.yetki.saglikGoruntule() === false && s.ISG.yetki.saglikIzin('ekle') === false,
    'T20e: OSGB Müdürü atamasız olsa da kurum kapsamını görür; K-03=A sağlık erişimi kapalı',
    JSON.stringify({ kapsam: sKapsam }));

  const t = pencereKur();
  t.durum.uyelikSatirlari = [uyelik20('sistemYoneticisi')];
  t.durum.isyeriSatirlari = ikiIsyeri20;
  t.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_UUID)];
  await pilotGiris(t);
  await bekle(200);
  const tIsyerleri = t.ISG.depo.al().isyerleri || [];
  const tC = tIsyerleri.filter((i) => i && i.bulutUuid === ISYERI_C_UUID)[0];
  const tKapsam = t.ISG.yetki.kapsam();
  ok(tKapsam.length === 2 && !!tC && t.ISG.yetki.degistirebilir(tC.id) === true &&
    t.ISG.yetki.atamaYok() === false,
    'T20e: Sistem Yöneticisi tüm işyerlerini görmeye devam ediyor (atama kapsamı daraltmadı)',
    JSON.stringify(tKapsam));

  const u = pencereKur();
  u.durum.uyelikSatirlari = [uyelik20('yonetici')];
  u.durum.isyeriSatirlari = ikiIsyeri20;
  u.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_C_UUID)];
  await pilotGiris(u);
  await bekle(200);
  const uC = (u.ISG.depo.al().isyerleri || []).filter((i) => i && i.bulutUuid === ISYERI_C_UUID)[0];
  ok(!!uC && JSON.stringify(u.ISG.yetki.kapsam()) === JSON.stringify([uC.id]) &&
    u.ISG.yetki.degistirebilir(uC.id) === true && u.ISG.yetki.atamaYok() === false,
    'T20e: İşyeri Yetkilisi (yonetici) yalnız atandığı işyeriyle açılıyor',
    JSON.stringify(u.ISG.yetki.kapsam()));

  const v = pencereKur();
  v.durum.uyelikSatirlari = [uyelik20('goruntuleyici')];
  v.durum.isyeriSatirlari = ikiIsyeri20;
  v.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_UUID)];
  await pilotGiris(v);
  await bekle(200);
  const vKapsam = v.ISG.yetki.kapsam();
  ok(vKapsam.length === 1 && v.ISG.yetki.degistirebilir(vKapsam[0]) === false &&
    v.ISG.yetki.atamaYok() === false,
    'T20e: Görüntüleyici atandığı işyerini görür ama değiştiremez (salt okunur)',
    JSON.stringify(vKapsam));

  /* T20f: kaynak sözleşmesi — K-4 süzgeci, alan adı ve eşitleme sırası. */
  ok(/function pilotAtamaGecerliMi[\s\S]*?erisim_izni !== true[\s\S]*?aktif_gorevlendirme !== true[\s\S]*?bas > bugun[\s\S]*?bit < bugun/.test(bulutKaynak) &&
    /atamaEsitle: pilotAtamaEsitle/.test(bulutKaynak) &&
    /PILOT_ATAMA_SORGUSU \+ '&user_id=eq\.'/.test(bulutKaynak),
    'T20f: K-4 süzgeci (iki bayrak + tarih aralığı) ve user_id süzgeçli sorgu kaynakta tanımlı');
  ok(/ISG\.depo\.pilotAtamaEsitle = function/.test(depoKaynak) &&
    /kullanici\.isyerleri = istenen/.test(depoKaynak) &&
    /kullanici\.tumIsyerleri = false/.test(depoKaynak),
    'T20f: yerel kapsam yalnız `isyerleri` alanına yazılıyor; `tumIsyerleri` açılmıyor');
  ok(/pilot\.isyeriEsitle\(satirlar\)\.then\(function \(sonuc\) \{\s*\n\s*atamalariEsitle/.test(uygulamaKaynak) &&
    /pilot\.atamaEsitle\(atamalar\)/.test(uygulamaKaynak),
    'T20f: kapsam okumasında sıra isg_isyeri eşitle → atama eşitle → yeniden çiz');

  /* --- T21-T22: FAZ-4.3 — kurum şeridi ve uuid harf duyarsızlığı ---
     T21) `isg_osgb.id` BÜYÜK harfle döndüğünde oturumdaki küçük harfli
          `osgb_id` ile eşleşme korunur: kurum adı yazılır, başlık
          "belirtilmedi" demez.
     T22) Kurumu yönetemeyen rol (OSGB Müdürü) kurum şeridinde sahip olmadığı
          bir düğmeye ("Kurum adını düzenle") yönlendirilmez; yalnız
          "belirtilmedi" yazar. Kurumu yönetebilen rol (Sistem Yöneticisi)
          yönlendirmeyi görmeye devam eder. */
  const q21 = pencereKur();
  eskiKurumYerlestir(q21);
  q21.durum.uyelikSatirlari = [mudurUyelik('uy-21', OSGB_B_UUID)];
  q21.durum.osgbSatirlari = [
    { id: OSGB_B_UUID.toUpperCase(), ad: 'Test OSGB B', aktif: true },
    { id: OSGB_UUID.toUpperCase(), ad: 'Test OSGB A', aktif: true }
  ];
  q21.durum.isyeriSatirlari = [{
    id: ISYERI_B_UUID, osgb_id: OSGB_B_UUID, ad: 'Test İşyeri B',
    tehlike_sinifi: 'tehlikeli', aktif: true
  }];
  await pilotGiris(q21);
  await bekle(140);
  const es21 = q21.ISG.bulut.pilot.kurumEsitle([
    { id: OSGB_B_UUID.toUpperCase(), ad: 'Test OSGB B', aktif: true }
  ]);
  ok(q21.ISG.depo.al().ayarlar.kurum === 'Test OSGB B' && !!es21 &&
    es21.kurum === 'Test OSGB B' && es21.degisti === false,
    'T21: isg_osgb.id BÜYÜK harfli uuid eşleşti; kurum adı eşitlendi (harf duyarsız)',
    JSON.stringify({ kurum: q21.ISG.depo.al().ayarlar.kurum, es: es21 && es21.kurum }));
  ok(gorunumMetni(q21).indexOf('Test OSGB B') >= 0 &&
    gorunumMetni(q21).indexOf(ESKI_KURUM) < 0,
    'T21: başlıkta yeni kurum adı var, eski kurum adı kalmadı');
  q21.pencere.location.hash = '#isyerleri';
  q21.ISG.uygulama.ciz();
  ok(/Kurum: <strong>Test OSGB B<\/strong>/.test(gorunumMetni(q21)),
    'T21: kurum şeridi eşleşen OSGB adını yazıyor');

  /* T22a: OSGB Müdürü + kurum adı boş → yalnız "belirtilmedi". */
  const q22 = pencereKur();
  q22.durum.uyelikSatirlari = [mudurUyelik('uy-22', OSGB_B_UUID)];
  q22.durum.osgbSatirlari = [{ id: OSGB_B_UUID, ad: '', aktif: true }];
  q22.durum.isyeriSatirlari = [{
    id: ISYERI_B_UUID, osgb_id: OSGB_B_UUID, ad: 'Test İşyeri B',
    tehlike_sinifi: 'tehlikeli', aktif: true
  }];
  await pilotGiris(q22);
  await bekle(140);
  q22.pencere.location.hash = '#isyerleri';
  q22.ISG.uygulama.ciz();
  const mudurSerit22 = gorunumMetni(q22);
  ok(q22.ISG.depo.al().ayarlar.kurum === '' &&
    /Kurum: <strong>belirtilmedi<\/strong>/.test(mudurSerit22) &&
    mudurSerit22.indexOf('Kurum adını düzenle') < 0 &&
    q22.ISG.yetki.izin('ayarKaydet') === false,
    'T22a: OSGB Müdüründe kurum şeridi yalnız "belirtilmedi" yazar; düğme yönlendirmesi yok');

  /* T22b: Sistem Yöneticisi (kurumu yönetebilir) yönlendirmeyi görür. */
  const q23 = pencereKur();
  q23.durum.uyelikSatirlari = [uyelik20('sistemYoneticisi', { osgb_id: OSGB_B_UUID })];
  q23.durum.osgbSatirlari = [{ id: OSGB_B_UUID, ad: '', aktif: true }];
  q23.durum.isyeriSatirlari = [{
    id: ISYERI_B_UUID, osgb_id: OSGB_B_UUID, ad: 'Test İşyeri B',
    tehlike_sinifi: 'tehlikeli', aktif: true
  }];
  await pilotGiris(q23);
  await bekle(140);
  q23.pencere.location.hash = '#isyerleri';
  q23.ISG.uygulama.ciz();
  const yoneticiSerit23 = gorunumMetni(q23);
  ok(yoneticiSerit23.indexOf('belirtilmedi — "Kurum adını düzenle" ile girin') >= 0 &&
    /data-islem="kurum-duzenle"/.test(yoneticiSerit23),
    'T22b: kurumu yönetebilen rolde yönlendirme ve düğme korunuyor');

  /* --- T23: FAZ-4.4 — bulut atamaları gelince yan menü kendiliğinden açılır
     (Ctrl+Shift+R / yeniden giriş gerekmez). `isg_uyelik_isyeri` yanıtı
     BİLİNÇLİ geciktirilir: `girisSonrasi()` içindeki `rolArayuzu()` atama
     satırları gelmeden ÖNCE çalışır ve veri ekranı düğmelerini gizler;
     atamalar gelince `pilotKapsamOkuTetikle()` → `pilotKapsamOku()` →
     `isyeriEsitle` → `atamaEsitle` → `yenile()` akışı menü düğmelerini
     tazelemelidir. */
  const w23 = pencereKur();
  w23.durum.uyelikSatirlari = [uyelik20('yetkili', { nitelik: 'isgUzmani', uzman_sinifi: 'A' })];
  w23.durum.isyeriSatirlari = ikiIsyeri20;
  w23.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_UUID)];
  const asilFetch23 = w23.pencere.fetch;
  let atamaGecidi23 = null;
  w23.pencere.fetch = function (adres, istek) {
    if (atamaGecidi23 === null && String(adres).indexOf('/rest/v1/isg_uyelik_isyeri') >= 0) {
      /* modern-web-guidance (js.md §2): dışarıdan çözülen promise kapısı
         `Promise.withResolvers()` ile kurulur (Node >= 22). */
      const gecit = Promise.withResolvers();
      atamaGecidi23 = gecit;
      return gecit.promise.then(function () { return asilFetch23(adres, istek); });
    }
    return asilFetch23(adres, istek);
  };
  const menu23 = function (sayfa) {
    const dugme = w23.doc.querySelector('.menu-oge[data-sayfa="' + sayfa + '"]');
    return dugme ? (dugme.hidden === true) : null;
  };
  const veriEkranlari23 = ['panel', 'personel', 'dosyalar', 'plan'];
  formuGonder(w23.pencere, 'pilot@test.local', 'dogru-sifre');
  for (let i = 0; i < 40 && atamaGecidi23 === null; i += 1) { await bekle(20); }
  await bekle(80);
  ok(atamaGecidi23 !== null && w23.ISG.yetki.atamaYok() === true &&
    veriEkranlari23.every(function (s) { return menu23(s) === true; }),
    'T23: atama satırları gelmeden veri ekranı menü düğmeleri gizli',
    JSON.stringify({ gizli: veriEkranlari23.map(menu23), atamaYok: w23.ISG.yetki.atamaYok() }));
  if (atamaGecidi23) { atamaGecidi23.resolve(); }
  await bekle(280);
  ok(w23.ISG.yetki.atamaYok() === false &&
    veriEkranlari23.every(function (s) { return menu23(s) === false; }),
    'T23: bulut atamaları gelince menü düğmeleri kendiliğinden açıldı (yeniden giriş yok)',
    JSON.stringify({ gizli: veriEkranlari23.map(menu23), atamaYok: w23.ISG.yetki.atamaYok() }));
  ok(menu23('isyerleri') === true && menu23('ekip') === true && menu23('sistem') === true,
    'T23: yetkisiz rolde yönetim ekranı düğmeleri kapalı kaldı',
    JSON.stringify({ isyerleri: menu23('isyerleri'), ekip: menu23('ekip'), sistem: menu23('sistem') }));
  ok(/var secimTemizlendi = kapsamSeciminiDogrula\(\);\s*rolArayuzu\(\);\s*if \(kurumDegisti \|\| secimTemizlendi \|\| ekDegisim\) \{ ciz\(\); \}/
    .test(uygulamaKaynak),
    'T23: kaynak sözleşmesi — `yenile()` menüyü `ciz()`ten önce tazeler');

  /* --- T24: FAZ-4.1c (görevlendirme aynası) — K-4'ten geçen `isg_uyelik_isyeri`
     ataması yerel işyeri kaydının `uzmanGorevlendirmeleri` listesine yansıtılır.
     `yetki.js` `yazmaModu()` doğrudan yazma kararını işyeri kaydındaki aktif
     görevlendirmeden + hesabın uzman sınıfından (`kullanici.uzmanSinifi`) okur;
     ayna yazılmadığında uzman kendi işyerinde "onay mercii yok" yoluna düşer.
     Ayna fail-closed'dur: kapsam dışı, süresi dolmuş, sınıfı yetersiz ya da
     yerel karşılığı olmayan atama doğrudan yazma hakkı ÜRETMEZ. */
  const t24 = pencereKur();
  t24.durum.uyelikSatirlari = [uyelik20('yetkili', { nitelik: 'isgUzmani', uzman_sinifi: 'A' })];
  t24.durum.isyeriSatirlari = ikiIsyeri20;
  t24.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_UUID)];
  await pilotGiris(t24);
  await bekle(220);
  const t24Isyerleri = t24.ISG.depo.al().isyerleri || [];
  const t24Isyeri = t24Isyerleri.filter((i) => i && i.bulutUuid === ISYERI_UUID)[0];
  const t24Atanmayan = t24Isyerleri.filter((i) => i && i.bulutUuid === ISYERI_C_UUID)[0];
  const t24Kimlik = 'pilot-' + AUTH_UID;
  const t24Benim = function (isyeri) {
    return ((isyeri && isyeri.uzmanGorevlendirmeleri) || [])
      .filter((a) => a && String(a.kullaniciId) === t24Kimlik);
  };
  const t24Kendi = t24Benim(t24Isyeri);
  ok(!!t24Isyeri && t24Kendi.length === 1 && t24Kendi[0].aktif === true &&
    t24Kendi[0].gorevSinifi === 'A' &&
    t24Kendi[0].baslangic === '' && t24Kendi[0].bitis === '',
    'T24a: K-4 ataması yerel işyeri kaydının uzmanGorevlendirmeleri listesine yansıtıldı',
    JSON.stringify(t24Kendi));
  ok(!!t24Atanmayan && t24Benim(t24Atanmayan).length === 0,
    'T24a: kapsam dışı işyerine görevlendirme yazılmadı (fail-closed)',
    JSON.stringify(t24Atanmayan && t24Atanmayan.uzmanGorevlendirmeleri));
  ok(t24.ISG.yetki.yazmaModu(t24Isyeri.id) === 'dogrudan' &&
    t24.ISG.yetki.degistirebilir(t24Isyeri.id) === true,
    'T24a: sınıf eşiğini karşılayan aktif görevlendirme yazmaModu=dogrudan üretir (onay kuyruğu değil)',
    JSON.stringify({
      mod: t24.ISG.yetki.yazmaModu(t24Isyeri.id),
      kapsam: t24.ISG.yetki.kapsam()
    }));

  /* T24b: idempotent — aynı satırla ikinci eşitleme yazma yapmaz. */
  const depo24 = t24.ISG.depo;
  const kaydetAsil24 = depo24.kaydet;
  let kaydetSayisi24 = 0;
  depo24.kaydet = function () { kaydetSayisi24 += 1; return kaydetAsil24.apply(this, arguments); };
  const tekrar24 = await t24.ISG.bulut.pilot.atamaEsitle([gecerliAtama20(ISYERI_UUID)]);
  depo24.kaydet = kaydetAsil24;
  ok(!!tekrar24 && tekrar24.degisen === 0 && tekrar24.degisti === false &&
    kaydetSayisi24 === 0,
    'T24b: ikinci eşitleme idempotent (degisen 0, depo.kaydet() çağrılmadı)',
    JSON.stringify({ tekrar24, kaydetSayisi24 }));

  /* T24c: başka hesabın görevlendirme satırına dokunulmaz. */
  t24Isyeri.uzmanGorevlendirmeleri = (t24Isyeri.uzmanGorevlendirmeleri || []).concat([{
    kullaniciId: 'u-baska-hesap', aktif: true, gorevSinifi: 'A', baslangic: '', bitis: ''
  }]);
  const birlikte24 = await t24.ISG.bulut.pilot.atamaEsitle([gecerliAtama20(ISYERI_UUID)]);
  const liste24 = t24Isyeri.uzmanGorevlendirmeleri || [];
  ok(!!birlikte24 && birlikte24.degisen === 0 && liste24.length === 2 &&
    liste24.some((a) => a.kullaniciId === 'u-baska-hesap') &&
    t24Benim(t24Isyeri).length === 1,
    'T24c: başka hesabın görevlendirmesi korunur, hesabın kendi aynası tek satırda kalır',
    JSON.stringify(liste24));

  /* T24d: yerel karşılığı olmayan uuid ne kapsam ne görevlendirme üretir;
     kapsam dışına çıkan işyerindeki ESKİ ayna da silinir (hayalet kayıt yok). */
  const eslesmeyen24 = await t24.ISG.bulut.pilot.atamaEsitle([gecerliAtama20(ISYERI_D_UUID)]);
  ok(!!eslesmeyen24 && eslesmeyen24.atanan === 0 && t24.ISG.yetki.kapsam().length === 0 &&
    t24Benim(t24Isyeri).length === 0 && t24Benim(t24Atanmayan).length === 0 &&
    (t24Isyeri.uzmanGorevlendirmeleri || []).some((a) => a.kullaniciId === 'u-baska-hesap'),
    'T24d: eşleşmeyen uuid reddedildi, eski ayna silindi, başka hesabın satırı korundu',
    JSON.stringify({ eslesmeyen24, kapsam: t24.ISG.yetki.kapsam().length }));

  /* T24e: süresi dolmuş / kapatılmış atama aynayı SİLER ve yazma hakkı vermez. */
  await t24.ISG.bulut.pilot.atamaEsitle([gecerliAtama20(ISYERI_UUID)]);
  const geriGeldi24 = t24Benim(t24Isyeri).length === 1;
  const suresi24 = await t24.ISG.bulut.pilot.atamaEsitle([{
    isyeri_id: ISYERI_UUID, erisim_izni: true, aktif_gorevlendirme: false
  }]);
  ok(geriGeldi24 && !!suresi24 && suresi24.degisen === 1 &&
    t24Benim(t24Isyeri).length === 0 &&
    t24.ISG.yetki.yazmaModu(t24Isyeri.id) !== 'dogrudan',
    'T24e: pasif atama aynayı sildi, doğrudan yazma hakkı kalmadı',
    JSON.stringify({ suresi24, ayna: t24Benim(t24Isyeri) }));

  /* T24f: sınıf eşiğini karşılamayan (C / tehlikeli) görevlendirme yazılır ama
     doğrudan yazma hakkı vermez; sınıfı bilinmeyen hesapta ayna sınıfı '' kalır. */
  const t24b = pencereKur();
  t24b.durum.uyelikSatirlari = [uyelik20('yetkili', { nitelik: 'isgUzmani', uzman_sinifi: 'C' })];
  t24b.durum.isyeriSatirlari = ikiIsyeri20;
  t24b.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_UUID)];
  await pilotGiris(t24b);
  await bekle(220);
  const t24bIsyeri = (t24b.ISG.depo.al().isyerleri || [])
    .filter((i) => i && i.bulutUuid === ISYERI_UUID)[0];
  const t24bKendi = t24Benim(t24bIsyeri);
  ok(!!t24bIsyeri && t24bKendi.length === 1 && t24bKendi[0].gorevSinifi === 'C' &&
    t24b.ISG.yetki.yazmaModu(t24bIsyeri.id) !== 'dogrudan',
    'T24f: sınıf eşiğini karşılamayan görevlendirme doğrudan yazma hakkı vermez',
    JSON.stringify({ ayna: t24bKendi, mod: t24b.ISG.yetki.yazmaModu(t24bIsyeri.id) }));

  const t24c = pencereKur();
  t24c.durum.uyelikSatirlari = [uyelik20('yetkili', { nitelik: 'isgUzmani', uzman_sinifi: null })];
  t24c.durum.isyeriSatirlari = ikiIsyeri20;
  t24c.durum.isyeriAtamaSatirlari = [gecerliAtama20(ISYERI_UUID)];
  await pilotGiris(t24c);
  await bekle(220);
  const t24cIsyeri = (t24c.ISG.depo.al().isyerleri || [])
    .filter((i) => i && i.bulutUuid === ISYERI_UUID)[0];
  const t24cKendi = t24Benim(t24cIsyeri);
  ok(!!t24cIsyeri && t24cKendi.length === 1 && t24cKendi[0].gorevSinifi === '' &&
    t24c.ISG.yetki.yazmaModu(t24cIsyeri.id) !== 'dogrudan',
    'T24f: uzman sınıfı bilinmeyen hesapta ayna sınıfı boş kalır (uydurma sınıf yok)',
    JSON.stringify({ ayna: t24cKendi, mod: t24c.ISG.yetki.yazmaModu(t24cIsyeri.id) }));

  /* T24g: kaynak sözleşmesi — ayna `depo.js` içinde yazılır, `bulut.js` yalnız
     K-4 süzgecinden geçen satırları taşır; sınıf tek kaynaktan gelir. */
  ok(/ISG\.depo\.pilotAtamaEsitle = function \(kullaniciId, yerelIsyeriIds, gorevlendirmeler\)/
    .test(depoKaynak) &&
    /pilotGorevlendirmeleriEsitle\(veri, kullanici, kimlik, istenen, gorevlendirmeler\)/
      .test(depoKaynak),
    'T24g: kaynak sözleşmesi — ayna depo katmanında yazılır');
  ok(/yerel\.pilotAtamaEsitle\(kimlik, yerelIds, atamalar\)/.test(bulutKaynak) &&
    /function pilotYerelAtamaSatirlari\(satirlar\)/.test(bulutKaynak),
    'T24g: kaynak sözleşmesi — bulut katmanı K-4 satırlarını yerel kimliğe çevirip depoya verir');

  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  hepsiniKapat();
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});
