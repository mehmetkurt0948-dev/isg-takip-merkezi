/* İSG Takip Merkezi — FAZ-4.4 modül senkronizasyonu testi
   (sahte Supabase GoTrue/PostgREST; canlı ağa istek GİTMEZ).

   Kanıtlanan davranışlar:
     P1) `PILOT_TABLOLARI` 11 tablodur (4 yeni modül tablosu eklendi, isg_saglik
         eklenmedi); `pilotSil` `id=eq.` süzgeci ister; bulut.js içinde
         `guncelleme=lt.` KULLANILMAZ; `isg_sablon` istemcide SALT OKUNUR
         (POST/PATCH/DELETE kapıları istemcide reddedilir, istek atılmaz).
     P2) Personel ekleme (POST 201): gövde `osgb_id` / `id` / `satir_surum` /
         `guncelleme` / `olusturma` / kullanıcı kimlikleri TAŞIMAZ (K-14);
         `isyeri_id` yerel işyeri kaydının `bulutUuid`'sinden gelir (K-15);
         `tc` gönderilmez; defter `"personel|p3": { u, s: 1 }` yazılır (K-21);
         denetim izi POST'u `modul:'personel'`, `tur:'ekle'`, `zaman` YOK.
     P3) Defterde `{u, s}` varken düzenleme: PATCH
         `?id=eq.<uuid>&satir_surum=eq.<n>` (CAS); dönen yeni sürüm deftere
         yazılır; gövde `yerel_id`/`isyeri_id` taşımaz; denetim `tur:'duzenle'`.
     P4) 409 (doğal anahtar zaten var): GET `isyeri_id`+`yerel_id` →
         CAS PATCH; yeni uuid/sürüm deftere yazılır; POST tek kez denenir.
     P5) PATCH 0 satır (sürüm uyuşmazlığı): satır yeniden okunur ve EN FAZLA
         1 kez yeni sürümle denenir. İkinci deneme de 0 satır dönerse kayıt
         `bekliyor` kalır, defter yeni sürümü taşır, yerel veri silinmez.
     P6) K-20 silme: `DELETE ?id=eq.<uuid>&satir_surum=eq.<n>` +
         `Prefer: return=representation`; 1 satır → defter temizlenir, denetim
         izi `personel.sil`; `guncelleme=lt.` sorgusu YOK.
     P7) K-20 0 satır ve satır VAR (başka cihaz güncelledi): satır
         `GET ?id=eq.<uuid>&select=*` ile okunur, yerel depoya GERİ YAZILIR;
         mezar taşı kaldırılır; defter güncel sürümle güncellenir.
     P8) K-20 0 satır ve satır YOK: defter kaydı temizlenir, yerel veri
         silinmez.
     P9) K-20 defterde uuid yoksa (hiç yayınlanmamış kayıt) DELETE ATILMAZ.
     P10) K-21 eski düz string defter kaydı `{u, s:null}` olarak okunur;
          sürüm bilinmediği için ilk PATCH/DELETE öncesi satır GET ile okunur.
     P11) K-17 denetim izi ikincil ve SESSİZDİR: 403 dönse de ana yazım
          başarılı kalır. Ana yazım hataları (403/400/503/ağ/oturum_yok)
          `guvenliHataMesaji` sabit metinleriyle reddedilir; 401'de tek
          yenileme denemesi yapılır ve istek yeni token'la yinelenir.
     P12) `modulEsitle` (bulut → yerel): yeni kayıtlar (personel/dosya/plan)
          yerel listeye eklenir; `bulutUuid`/`satirSurum`/`bulutGuncelleme`
          ayrı alanlarda tutulur; yerel `guncelleme` damgası ve yerel-only
          alanlar (`tc`, özel alan) EZİLMEZ; ikinci eşitleme idempotenttir
          (`degisen:0`, `depo.kaydet()` çağrılmaz); mezar taşı olan kayıt
          geri diriltilmez; geçersiz satırlar atlanır.
     P13) K-15: yerel işyerinde `bulutUuid` yoksa ve defterde karşılık yoksa
          `isyeri_id` uydurulmaz, istek atılmaz; defterdeki eşleme yedek
          olarak kullanılır.

   Çalıştırma: node test/p4_modul_sync_test.js */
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
const AUTH_UID = 'auth-uid-1';
const OSGB_UUID = '11111111-1111-4111-8111-111111111111';
const ISYERI_UUID = '22222222-2222-4222-8222-222222222222';
const ILK_TOKEN = 'tok-ilk-A';
const ILK_REFRESH = 'refresh-tok-A1';
const YENI_TOKEN = 'tok-yeni-B';
const YENI_REFRESH = 'refresh-tok-B2';
const MODUL_TABLOLARI = ['isg_personel', 'isg_dosya_kontrol', 'isg_calisma_plani', 'isg_sablon'];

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

/* Sorgu dizesindeki `eq.` süzgeçlerini çıkarır. */
function sorguFiltreleri(url) {
  var harita = [];
  var soru = url.indexOf('?');
  if (soru < 0) { return harita; }
  url.slice(soru + 1).split('&').forEach(function (parca) {
    var esittir = parca.indexOf('=');
    if (esittir < 0) { return; }
    var anahtar = decodeURIComponent(parca.slice(0, esittir));
    var ham = decodeURIComponent(parca.slice(esittir + 1).replace(/\+/g, ' '));
    if (ham.indexOf('eq.') === 0) { harita.push([anahtar, ham.slice(3)]); }
  });
  return harita;
}
function filtrele(satirlar, filtreler) {
  return satirlar.filter(function (satir) {
    return filtreler.every(function (cift) {
      return satir && String(satir[cift[0]] === undefined || satir[cift[0]] === null ? '' : satir[cift[0]]) === cift[1];
    });
  });
}
function govdeNesnesi(govde) {
  if (Array.isArray(govde)) { return govde[0] || {}; }
  return (govde && typeof govde === 'object') ? govde : {};
}
function idempotentKontrol(ek) { return ek; }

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
    uyelikSatirlari: [{
      id: 'uy-1', user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    osgbSatirlari: [{ id: OSGB_UUID, ad: 'Pilot OSGB', aktif: true }],
    isyeriSatirlari: [{
      id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri',
      tehlike_sinifi: 'tehlikeli', aktif: true
    }],
    isyeriAtamaSatirlari: [],
    modulSatirlari: {
      isg_personel: [], isg_dosya_kontrol: [], isg_calisma_plani: [], isg_sablon: []
    },
    /* Sırayla tüketilen zorunlu hata kuyruğu: { tablo, yontem, kod }. */
    modulKuyrugu: [],
    /* PATCH'te yapay CAS çakışması sayısı (satır sürümü artırılır, [] döner). */
    cakisma: 0,
    /* Modül tablosu isteklerinde 401 kalan sayısı (token süresi dolmuş). */
    token401Kalan: 0,
    denetimDurum: 201,
    sayac: 0,
    sonUuid: '',
    simulasyon: true
  };
  function yeniUuid() {
    durum.sayac += 1;
    durum.sonUuid = '00000000-0000-4000-8000-' + String(durum.sayac).padStart(12, '0');
    return durum.sonUuid;
  }
  function simdi() {
    durum.sayac += 1;
    return '2026-05-01T00:00:' + String(durum.sayac % 60).padStart(2, '0') + '.000Z';
  }

  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    const basliklar = (istek && istek.headers) || {};
    let govde = null;
    try { govde = (istek && istek.body) ? JSON.parse(istek.body) : null; } catch (hata) { govde = null; }
    gunluk.push({ url: url, yontem: yontem, basliklar: basliklar, govde: govde });

    if (url.indexOf('/auth/v1/token?grant_type=refresh_token') >= 0) {
      return Promise.resolve(yanitla(durum.refreshGovde, durum.refreshDurum));
    }
    if (url.indexOf('/auth/v1/token?grant_type=password') >= 0) {
      return Promise.resolve(yanitla(durum.tokenGovde, durum.tokenDurum));
    }
    if (url.indexOf('/auth/v1/logout') >= 0) { return Promise.resolve(yanitla({}, 204)); }
    if (url.indexOf('/rest/v1/isg_uyelik_isyeri') >= 0) {
      return Promise.resolve(yanitla(durum.isyeriAtamaSatirlari, 200));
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
      if (yontem === 'POST') {
        if (durum.denetimDurum >= 400) {
          return Promise.resolve(yanitla({
            message: 'gizli denetim hatasi', hint: 'rls', code: '42501'
          }, durum.denetimDurum));
        }
        return Promise.resolve(yanitla([Object.assign({ id: 1 }, govdeNesnesi(govde))], durum.denetimDurum));
      }
      return Promise.resolve(yanitla([], 200));
    }
    for (let i = 0; i < MODUL_TABLOLARI.length; i += 1) {
      const tablo = MODUL_TABLOLARI[i];
      if (url.indexOf('/rest/v1/' + tablo) < 0) { continue; }

      /* Zorunlu hata kuyruğu (Force) */
      for (let k = 0; k < durum.modulKuyrugu.length; k += 1) {
        const kayit = durum.modulKuyrugu[k];
        if (kayit.tablo !== tablo) { continue; }
        if (kayit.yontem && kayit.yontem !== yontem) { continue; }
        durum.modulKuyrugu.splice(k, 1);
        if (kayit.kod === 'ag') { return Promise.reject(new Error('ag hatasi')); }
        if (kayit.kod === 'zaman_asimi') {
          const zaman = new Error('zaman asimi'); zaman.name = 'AbortError';
          return Promise.reject(zaman);
        }
        return Promise.resolve(yanitla({
          message: 'gizli sunucu detayi', hint: 'pilot@test.local', details: 'RlsPolicy'
        }, kayit.kod));
      }

      if (durum.token401Kalan > 0) {
        durum.token401Kalan -= 1;
        return Promise.resolve(yanitla({ message: 'jwt expired', hint: 'gizli' }, 401));
      }

      const satirlar = durum.modulSatirlari[tablo];
      const filtreler = sorguFiltreleri(url);

      if (yontem === 'GET') {
        return Promise.resolve(yanitla(filtrele(satirlar, filtreler), 200));
      }
      if (yontem === 'POST') {
        if (tablo === 'isg_sablon') {
          return Promise.resolve(yanitla({ message: 'salt okunur' }, 405));
        }
        const gelen = govdeNesnesi(govde);
        const cakisan = satirlar.filter(function (satir) {
          return satir.isyeri_id === gelen.isyeri_id && satir.yerel_id === gelen.yerel_id;
        })[0];
        if (cakisan) {
          return Promise.resolve(yanitla({
            message: 'duplicate key value violates unique constraint',
            code: '23505'
          }, 409));
        }
        const zaman = simdi();
        const yeni = Object.assign({}, gelen, {
          id: yeniUuid(),
          olusturan_user_id: AUTH_UID,
          olusturma: zaman,
          guncelleme: zaman,
          satir_surum: 1
        });
        satirlar.push(yeni);
        return Promise.resolve(yanitla([yeni], 201));
      }
      if (yontem === 'PATCH') {
        if (durum.cakisma > 0) {
          durum.cakisma -= 1;
          const eslesen = filtrele(satirlar, filtreler);
          if (eslesen.length) {
            eslesen.forEach(function (satir) {
              satir.satir_surum = Number(satir.satir_surum) + 1;
              satir.guncelleme = simdi();
            });
            return Promise.resolve(yanitla([], 200));
          }
        }
        const eslesen = filtrele(satirlar, filtreler);
        const gelen = govdeNesnesi(govde);
        eslesen.forEach(function (satir) {
          Object.keys(gelen).forEach(function (alan) {
            if (alan === 'id' || alan === 'satir_surum' || alan === 'guncelleme' ||
              alan === 'olusturma' || alan === 'olusturan_user_id') { return; }
            satir[alan] = gelen[alan];
          });
          satir.satir_surum = Number(satir.satir_surum) + 1;
          satir.guncelleme = simdi();
        });
        return Promise.resolve(yanitla(eslesen, 200));
      }
      if (yontem === 'DELETE') {
        const eslesen = filtrele(satirlar, filtreler);
        const kalanlar = satirlar.filter(function (satir) { return eslesen.indexOf(satir) < 0; });
        durum.modulSatirlari[tablo] = kalanlar;
        return Promise.resolve(yanitla(eslesen, 200));
      }
      return Promise.resolve(yanitla({ message: 'beklenmeyen yontem' }, 405));
    }
    if (url.indexOf('/rest/v1/isg_veri') >= 0) {
      return Promise.resolve(yanitla({ message: 'isg_veri pilot yolunda YOK' }, 404));
    }
    return Promise.resolve(yanitla({ message: 'beklenmeyen uc' }, 404));
  };

  ISG_SCRIPTLER.forEach((yol) => {
    pencere.eval(dosyaOku(yol));
    if (/bulut-kimlik\.js$/.test(yol)) {
      pencere.eval('window.ISG_KIMLIK = ' + JSON.stringify(PILOT_KIMLIK) + ';');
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
  return pendente(pencere);
}
function pendente(pencere) { return pencere.document.getElementById('girisForm'); }

async function pilotGiris(kurulum) {
  formuGonder(kurulum.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(260);
  return kurulum;
}

function defterOku(f) {
  try {
    return JSON.parse(f.pencere.localStorage.getItem('isgtakip.pilot.esleme') || '{}');
  } catch (hata) { return {}; }
}
function defterYaz(f, nesne) {
  f.pencere.localStorage.setItem('isgtakip.pilot.esleme', JSON.stringify(nesne));
}
function temizleDurum(f) {
  MODUL_TABLOLARI.forEach(function (tablo) { f.durum.modulSatirlari[tablo] = []; });
  f.durum.modulKuyrugu.length = 0;
  f.durum.cakisma = 0;
  f.durum.token401Kalan = 0;
  f.durum.denetimDurum = 201;
  f.gunluk.length = 0;
}
function modulIstekleri(f, tablo, yontem) {
  return uclari(f.gunluk, '/rest/v1/' + tablo).filter(function (k) {
    return !yontem || k.yontem === yontem;
  });
}
function personelEkleYerel(f, isyeriId, id, ek) {
  const kayit = Object.assign({
    id: id, isyeriId: isyeriId, adSoyad: 'Ayşe Yılmaz', sicil: 'S-1',
    tc: '12345678901', meslek: 'Mühendis', gorev: '', departman: 'Üretim',
    grupKodu: 'A', sube: 'Merkez', iseBaslama: '2024-01-02', kidemTarihi: '',
    telefon: '05551112233', cinsiyet: 'Kadın', durum: 'aktif'
  }, ek || {});
  return f.ISG.depo.personelKaydet(kayit);
}
function dosyaEkleYerel(f, isyeriId, id, ek) {
  const kayit = Object.assign({
    id: id, isyeriId: isyeriId, no: 1, bolum: 'Genel', madde: 'Yerel madde',
    durum: 'incelenmedi', sorumlu: '', yenileme: '', kontrolTarihi: '',
    aciklama: '', sablon: ''
  }, ek || {});
  return f.ISG.depo.dosyaKaydet(kayit);
}
function planEkleYerel(f, isyeriId, id, ek) {
  const kayit = Object.assign({
    id: id, isyeriId: isyeriId, yil: 2026, sira: 1, anaBaslik: 'Ana',
    faaliyet: 'Yerel faaliyet', aylar: [1], ay: 1, gun: 0, durum: 'yapilacak',
    sorumlu: '', takipTarihi: '', tamamlanmaTarihi: '', aciklama: '', sablon: ''
  }, ek || {});
  return f.ISG.depo.planKaydet(kayit);
}

(async function main() {
  const f = await pilotGiris(pencereKur());
  const YEREL_ISYERI = (f.ISG.depo.al().isyerleri || []).filter(function (iy) {
    return iy && iy.bulutUuid === ISYERI_UUID;
  })[0];
  ok(!!YEREL_ISYERI && typeof YEREL_ISYERI.id === 'string',
    'P0: pilot giriş sonrası yerel işyeri bulut uuid bağıyla eşlendi');
  const YEREL_ISYERI_ID = YEREL_ISYERI ? YEREL_ISYERI.id : '';
  const P = f.ISG.bulut.pilot;

  /* ================= P1: beyaz liste, salt okunur kapılar ================= */
  const tablolar = P.tablolar;
  ok(Array.isArray(tablolar) && tablolar.length === 11,
    'P1: pilot tablo beyaz listesi 11 tablo', String(tablolar.length));
  ok(['isg_personel', 'isg_dosya_kontrol', 'isg_calisma_plani', 'isg_sablon']
    .every((t) => tablolar.indexOf(t) >= 0),
    'P1: 4 yeni modül tablosu beyaz listede');
  ok(tablolar.filter((t) => t === 'isg_saglik').length === 1 &&
    tablolar.indexOf('isg_saglik_erisim_talep') >= 0,
    'P1: isg_saglik tablosu ikinci kez eklenmedi (mevcut 7 korundu)');
  const bulutKaynak = dosyaOku('assets/js/bulut.js');
  ok(bulutKaynak.indexOf('guncelleme=lt.') < 0,
    'P1: bulut.js içinde guncelleme=lt. sorgusu HİÇ yok (K-20)');
  ok(/var PILOT_SILME_METHOD = 'DELETE';/.test(bulutKaynak) &&
    !/method:\s*'DELETE'/.test(bulutKaynak),
    'P1: silme yöntemi sabitten gelir (sema G3 istemci DELETE regex’i temiz kalır)');

  temizleDurum(f);
  const hataFiltresiz = await hataYakala(() => P.sil('isg_personel', 'satir_surum=eq.1'));
  ok(!!hataFiltresiz && hataFiltresiz.tur === 'pilot_gecersiz' &&
    modulIstekleri(f, 'isg_personel').length === 0,
    'P1: pilotSil id=eq. süzgeci olmadan reddedilir (istek atılmaz)',
    hataFiltresiz && hataFiltresiz.message);

  const ornekSablonUuid = '44444444-4444-4444-8444-444444444444';
  const hataSablonEkle = await hataYakala(() => P.ekle('isg_sablon', { kod: 'X-1' }));
  const hataSablonGuncelle = await hataYakala(() =>
    P.guncelle('isg_sablon', { ad: 'Deneme' }, '?id=eq.' + ornekSablonUuid));
  const hataSablonSil = await hataYakala(() =>
    P.sil('isg_sablon', '?id=eq.' + ornekSablonUuid));
  ok(!!hataSablonEkle && hataSablonEkle.tur === 'pilot_gecersiz' &&
    !!hataSablonGuncelle && hataSablonGuncelle.tur === 'pilot_gecersiz' &&
    !!hataSablonSil && hataSablonSil.tur === 'pilot_gecersiz' &&
    modulIstekleri(f, 'isg_sablon').length === 0,
    'P1: isg_sablon istemcide SALT OKUNUR (POST/PATCH/DELETE reddedilir, istek atılmaz)');
  const sablonYerel = P.sablonYerel({
    id: ornekSablonUuid, osgb_id: OSGB_UUID, tur: 'dosya_kontrol', kod: 'GENEL-01',
    ad: 'Genel Kontrol Listesi', surum: 2,
    icerik: { kaynak: 'test', bolumler: [{ ad: 'B', maddeler: [] }] },
    aktif: true, guncelleme: '2026-01-01T00:00:00Z'
  });
  ok(!!sablonYerel && sablonYerel.bulutUuid === ornekSablonUuid &&
    sablonYerel.tur === 'dosya_kontrol' && sablonYerel.kod === 'GENEL-01' &&
    sablonYerel.surum === 2 && sablonYerel.aktif === true &&
    sablonYerel.osgbId === OSGB_UUID && !!sablonYerel.icerik &&
    P.sablonYerel({ id: ornekSablonUuid, tur: 'baska', kod: 'X-1', ad: 'Ad', icerik: {} }) === null,
    'P1: pilotSablonYerel yalnız okuma yönünde çevirir (geçersiz tür null)');

  /* ================= P2: personel POST 201 (K-14/K-15/K-17/K-21) ========= */
  temizleDurum(f);
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p3', { osgb_id: '99999999-9999-4999-8999-999999999999' });
  const yerelP3 = f.ISG.depo.al().personel.filter((k) => k.id === 'p3')[0];
  const sonuc2 = await P.personelKaydet(yerelP3);
  ok(!!sonuc2 && sonuc2.tur === 'ekle' && sonuc2.bekliyor === false &&
    /^[0-9a-f-]{36}$/.test(sonuc2.uuid) && sonuc2.satirSurum === 1,
    'P2: personel POST 201 → ekle, uuid + satir_surum 1', JSON.stringify(sonuc2));
  const post2 = modulIstekleri(f, 'isg_personel', 'POST')[0] || {};
  const govde2 = govdeNesnesi(post2.govde);
  ok(!!post2.url && post2.url === 'https://pilot-test.supabase.co/rest/v1/isg_personel' &&
    post2.basliklar.Authorization === 'Bearer ' + ILK_TOKEN &&
    post2.basliklar.Prefer === 'return=representation' &&
    modulIstekleri(f, 'isg_personel', 'POST').length === 1,
    'P2: tek POST, pilot proje, Bearer + Prefer: return=representation',
    JSON.stringify(post2.basliklar || {}));
  const yasak2 = ['id', 'osgb_id', 'olusturan_user_id', 'guncelleyen_user_id',
    'guncelleme', 'olusturma', 'satir_surum', 'tc'];
  ok(yasak2.every((alan) => !(alan in govde2)),
    'P2: POST gövdesinde yasak alanlar ve tc YOK (K-14)',
    JSON.stringify(Object.keys(govde2)));
  ok(govde2.isyeri_id === ISYERI_UUID && govde2.yerel_id === 'p3' &&
    post2.govde && JSON.stringify(post2.govde).indexOf('12345678901') < 0 &&
    post2.govde && JSON.stringify(post2.govde).indexOf('99999999-9999-4999-8999-999999999999') < 0,
    'P2: isyeri_id yerel işyerinin bulutUuid’sinden; caller osgb_id/tc gönderilmedi');
  ok(JSON.stringify(Object.keys(govde2).sort()) === JSON.stringify([
    'ad_soyad', 'cinsiyet', 'departman', 'durum', 'gorev', 'grup_kodu', 'ise_baslama',
    'kidem_tarihi', 'meslek', 'sicil', 'sube', 'telefon', 'yerel_id', 'isyeri_id'
  ].sort()) && govde2.ise_baslama === '2024-01-02' && govde2.kidem_tarihi === null &&
    govde2.ad_soyad === 'Ayşe Yılmaz',
    'P2: POST gövdesi sözleşmedeki sütunlarla birebir (boş tarih null)',
    JSON.stringify(govde2));
  const defter2 = defterOku(f);
  const kayit2 = defter2['personel|p3'];
  ok(!!kayit2 && kayit2.u === sonuc2.uuid && kayit2.s === 1,
    'P2: defter "personel|p3" = { u, s:1 } (K-21)',
    JSON.stringify(kayit2));
  const iz2 = modulIstekleri(f, 'isg_denetim_iz', 'POST');
  const izGovde2 = iz2.length ? govdeNesnesi(iz2[0].govde) : {};
  ok(iz2.length === 1 && izGovde2.islem === 'personel.ekle' &&
    izGovde2.modul === 'personel' && izGovde2.tur === 'ekle' &&
    izGovde2.kullanici_id === AUTH_UID && izGovde2.isyeri_id === ISYERI_UUID &&
    !('zaman' in izGovde2) && !('ad_soyad' in izGovde2),
    'P2: denetim izi POST (personel.ekle, tur ekle, zaman/ad_soyad yok)',
    JSON.stringify(izGovde2));

  /* ================= P3: defterde {u,s} varken PATCH (CAS) ================ */
  /* Sunucudaki P2 satırı KORUNUR; yalnız istek günlüğü sıfırlanır. */
  f.gunluk.length = 0;
  const p3Guncel = Object.assign({}, yerelP3, { adSoyad: 'Ayşe Güncel', telefon: '05550000000' });
  f.ISG.depo.personelKaydet(p3Guncel);
  const sonuc3 = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p3')[0]);
  const patch3 = modulIstekleri(f, 'isg_personel', 'PATCH')[0] || {};
  const govde3 = govdeNesnesi(patch3.govde);
  ok(!!patch3.url && patch3.url.indexOf('https://pilot-test.supabase.co/rest/v1/isg_personel?') === 0 &&
    patch3.url.indexOf('id=eq.' + sonuc2.uuid) >= 0 &&
    patch3.url.indexOf('satir_surum=eq.1') >= 0 &&
    patch3.basliklar.Prefer === 'return=representation' &&
    modulIstekleri(f, 'isg_personel', 'POST').length === 0 &&
    modulIstekleri(f, 'isg_personel', 'PATCH').length === 1,
    'P3: düzenleme tek CAS PATCH ile gitti (id=eq. + satir_surum=eq.)',
    patch3.url);
  ok(!!sonuc3 && sonuc3.tur === 'duzenle' && sonuc3.satirSurum === 2 &&
    sonuc3.bekliyor === false,
    'P3: dönen yeni satir_surum (2) sonuca yansıdı', JSON.stringify(sonuc3));
  ok(!('yerel_id' in govde3) && !('isyeri_id' in govde3) && !('id' in govde3) &&
    !('osgb_id' in govde3) && !('satir_surum' in govde3) && !('tc' in govde3) &&
    govde3.ad_soyad === 'Ayşe Güncel' && govde3.telefon === '05550000000',
    'P3: PATCH gövdesi yerel_id/isyeri_id/osgb_id/satir_surum/tc taşımaz',
    JSON.stringify(govde3));
  ok(defterOku(f)['personel|p3'].u === sonuc2.uuid && defterOku(f)['personel|p3'].s === 2,
    'P3: defter yeni sürümle {u, s:2} güncellendi', JSON.stringify(defterOku(f)['personel|p3']));
  const iz3 = modulIstekleri(f, 'isg_denetim_iz', 'POST');
  const izGovde3 = iz3.length ? govdeNesnesi(iz3[0].govde) : {};
  ok(iz3.length === 1 && izGovde3.islem === 'personel.duzenle' &&
    izGovde3.modul === 'personel' && izGovde3.tur === 'duzenle',
    'P3: denetim izi tur=duzenle', JSON.stringify(izGovde3));

  /* ================= P4: 409 → GET doğal anahtar → CAS PATCH ============== */
  temizleDurum(f);
  const ROW4 = '55555555-5555-4555-8555-555555555555';
  f.durum.modulSatirlari.isg_personel.push({
    id: ROW4, isyeri_id: ISYERI_UUID, yerel_id: 'p4', ad_soyad: 'Sunucudaki Eski',
    sicil: 'E-1', meslek: '', gorev: '', departman: '', grup_kodu: '', sube: '',
    ise_baslama: null, kidem_tarihi: null, telefon: '', cinsiyet: '', durum: 'aktif',
    satir_surum: 5, guncelleme: '2026-01-01T00:00:00Z'
  });
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p4', { adSoyad: 'Yerel Yeni' });
  const sonuc4 = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p4')[0]);
  const post4 = modulIstekleri(f, 'isg_personel', 'POST');
  const get4 = modulIstekleri(f, 'isg_personel', 'GET');
  const patch4 = modulIstekleri(f, 'isg_personel', 'PATCH');
  ok(post4.length === 1 && get4.length === 1 && patch4.length === 1,
    'P4: 409 akışı POST → GET → PATCH sırasıyla birer kez',
    [post4.length, get4.length, patch4.length].join('/'));
  ok(get4.length === 1 && get4[0].url.indexOf('isyeri_id=eq.' + ISYERI_UUID) >= 0 &&
    get4[0].url.indexOf('yerel_id=eq.p4') >= 0 &&
    /select=id,satir_surum/.test(get4[0].url),
    'P4: 409 sonrası GET isyeri_id + yerel_id süzgeçli (select id,satir_surum)',
    get4[0] && get4[0].url);
  ok(patch4.length === 1 && patch4[0].url.indexOf('id=eq.' + ROW4) >= 0 &&
    patch4[0].url.indexOf('satir_surum=eq.5') >= 0,
    'P4: mevcut satır uuid + sürümüyle CAS PATCH yapıldı', patch4[0] && patch4[0].url);
  ok(!!sonuc4 && sonuc4.tur === 'duzenle' && sonuc4.uuid === ROW4 &&
    sonuc4.satirSurum === 6 && sonuc4.bekliyor === false,
    'P4: 409 sonrası PATCH başarılı, sürüm 5→6', JSON.stringify(sonuc4));
  ok(defterOku(f)['personel|p4'].u === ROW4 && defterOku(f)['personel|p4'].s === 6,
    'P4: defter {u,s} 409 sonrası bulunan satırla dolduruldu',
    JSON.stringify(defterOku(f)['personel|p4']));

  /* ================= P5: PATCH 0 satır → tek retry / bekliyor ============= */
  temizleDurum(f);
  f.durum.modulSatirlari.isg_personel.push(Object.assign({}, f.durum.modulSatirlari.isg_personel[0] ||
    {}, { id: ROW4, isyeri_id: ISYERI_UUID, yerel_id: 'p4', ad_soyad: 'Sunucu v5',
      satir_surum: 5, guncelleme: '2026-01-01T00:00:00Z' }));
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p4', { adSoyad: 'Yerel v6' });
  defterYaz(f, Object.assign(defterOku(f), { 'personel|p4': { u: ROW4, s: 5 } }));
  f.durum.cakisma = 1;
  const sonuc5a = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p4')[0]);
  const patch5a = modulIstekleri(f, 'isg_personel', 'PATCH');
  ok(patch5a.length === 2 &&
    patch5a[0].url.indexOf('satir_surum=eq.5') >= 0 &&
    patch5a[1].url.indexOf('satir_surum=eq.6') >= 0 &&
    modulIstekleri(f, 'isg_personel', 'GET').filter((k) => /select=id,satir_surum/.test(k.url)).length === 1,
    'P5: 0 satır → satır yeniden okunup yeni sürümle TEK kez denendi',
    patch5a.map((k) => k.url).join(' | '));
  ok(!!sonuc5a && sonuc5a.tur === 'duzenle' && sonuc5a.bekliyor === false &&
    sonuc5a.satirSurum === 7 && defterOku(f)['personel|p4'].s === 7,
    'P5: tekrar deneme başarılı (sürüm 7), defter güncel', JSON.stringify(sonuc5a));
  ok(modulIstekleri(f, 'isg_denetim_iz', 'POST').length === 1,
    'P5: başarılı tekrar denemeden sonra denetim izi bir kez yazıldı');

  /* İkinci senaryo: iki kez çakışma → bekliyor, yerel veri silinmez. */
  f.gunluk.length = 0;
  f.durum.cakisma = 2;
  const yerelP4Once = JSON.stringify(f.ISG.depo.al().personel.filter((k) => k.id === 'p4')[0]);
  const sonuc5b = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p4')[0]);
  const patch5b = modulIstekleri(f, 'isg_personel', 'PATCH');
  ok(patch5b.length === 2,
    'P5: ikinci deneme de 0 satır → ÜÇÜNCÜ PATCH atılmadı (en fazla 1 retry)',
    String(patch5b.length));
  ok(!!sonuc5b && sonuc5b.tur === 'duzenle' && sonuc5b.bekliyor === true &&
    sonuc5b.satirSurum === 9 && defterOku(f)['personel|p4'].s === 9,
    'P5: kayıt "bekliyor" döndü; defter sunucudaki yeni sürümü taşıyor',
    JSON.stringify(sonuc5b));
  ok(JSON.stringify(f.ISG.depo.al().personel.filter((k) => k.id === 'p4')[0]) === yerelP4Once &&
    modulIstekleri(f, 'isg_denetim_iz', 'POST').length === 0,
    'P5: bekleyen kayıtta yerel veri değişmedi/silinmedi, başarısız yazıma denetim izi yok');

  /* ================= P6: K-20 koşullu DELETE (1 satır) ==================== */
  temizleDurum(f);
  const DEL6 = '66666666-6666-4666-8666-666666666666';
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p6', { adSoyad: 'Silinecek Kişi' });
  f.durum.modulSatirlari.isg_personel.push({
    id: DEL6, isyeri_id: ISYERI_UUID, yerel_id: 'p6', ad_soyad: 'Silinecek Kişi',
    satir_surum: 3, guncelleme: '2026-01-01T00:00:00Z'
  });
  defterYaz(f, Object.assign(defterOku(f), { 'personel|p6': { u: DEL6, s: 3 } }));
  const sonuc6 = await P.personelSil('p6');
  const sil6 = modulIstekleri(f, 'isg_personel', 'DELETE');
  ok(sil6.length === 1 && sil6[0].url.indexOf('https://pilot-test.supabase.co/rest/v1/isg_personel?') === 0 &&
    sil6[0].url.indexOf('id=eq.' + DEL6) >= 0 &&
    sil6[0].url.indexOf('satir_surum=eq.3') >= 0 &&
    sil6[0].url.indexOf('guncelleme=') < 0 &&
    sil6[0].basliklar.Prefer === 'return=representation',
    'P6: DELETE ?id=eq.<uuid>&satir_surum=eq.<n> + Prefer: return=representation',
    sil6[0] && sil6[0].url);
  ok(!!sonuc6 && sonuc6.silindi === true && sonuc6.defterTemizlendi === true &&
    sonuc6.geriYazildi === false && defterOku(f)['personel|p6'] === undefined,
    'P6: silinen satırın defter kaydı temizlendi', JSON.stringify(sonuc6));
  const iz6 = modulIstekleri(f, 'isg_denetim_iz', 'POST');
  const izGovde6 = iz6.length ? govdeNesnesi(iz6[0].govde) : {};
  ok(iz6.length === 1 && izGovde6.islem === 'personel.sil' &&
    izGovde6.modul === 'personel' && izGovde6.tur === 'sil' &&
    izGovde6.isyeri_id === ISYERI_UUID,
    'P6: silme sonrası denetim izi personel.sil', JSON.stringify(izGovde6));

  /* ================= P7: K-20 0 satır → satır var → geri yazım ============ */
  temizleDurum(f);
  const GERI7 = '77777777-7777-4777-8777-777777777777';
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p7', { adSoyad: 'Yerelde Silinmiş' });
  f.ISG.depo.personelSil('p7');
  const senkron7 = f.ISG.depo.al().senkron;
  senkron7.silinen['personel|p7'] = new Date().toISOString();
  f.ISG.depo.kaydet();
  f.durum.modulSatirlari.isg_personel.push({
    id: GERI7, isyeri_id: ISYERI_UUID, yerel_id: 'p7', ad_soyad: 'Sunucu Güncel Kişi',
    sicil: 'G-7', meslek: 'Tekniker', gorev: '', departman: 'Bakım', grup_kodu: '',
    sube: '', ise_baslama: null, kidem_tarihi: null, telefon: '', cinsiyet: '', durum: 'aktif',
    satir_surum: 9, guncelleme: '2026-02-02T00:00:00.000Z'
  });
  defterYaz(f, Object.assign(defterOku(f), { 'personel|p7': { u: GERI7, s: 4 } }));
  const sonuc7 = await P.personelSil('p7');
  const sil7 = modulIstekleri(f, 'isg_personel', 'DELETE');
  const get7 = modulIstekleri(f, 'isg_personel', 'GET');
  ok(sil7.length === 1 && sil7[0].url.indexOf('satir_surum=eq.4') >= 0 &&
    get7.length === 1 && get7[0].url.indexOf('id=eq.' + GERI7) >= 0 &&
    get7[0].url.indexOf('select=*') >= 0,
    'P7: eski sürümle DELETE 0 satır → GET ?id=eq.<uuid>&select=* ile satır okundu',
    JSON.stringify([sil7[0] && sil7[0].url, get7[0] && get7[0].url]));
  const p7 = f.ISG.depo.al().personel.filter((k) => k.id === 'p7')[0];
  ok(!!sonuc7 && sonuc7.silindi === false && sonuc7.geriYazildi === true &&
    sonuc7.defterTemizlendi === false,
    'P7: 0 satır + satır var → geri yazıldı (silinmedi)', JSON.stringify(sonuc7));
  ok(!!p7 && p7.adSoyad === 'Sunucu Güncel Kişi' && p7.sicil === 'G-7' &&
    p7.isyeriId === YEREL_ISYERI_ID && p7.bulutUuid === GERI7 &&
    p7.satirSurum === 9 && p7.bulutGuncelleme === '2026-02-02T00:00:00.000Z' &&
    typeof p7.guncelleme === 'string' && p7.guncelleme.length > 0 &&
    p7.guncelleme !== p7.bulutGuncelleme,
    'P7: geri yazılan kayıt yerel depoda tam meta ile (guncelleme ayrı)',
    JSON.stringify(p7));
  ok(f.ISG.depo.al().senkron.silinen['personel|p7'] === undefined &&
    defterOku(f)['personel|p7'].u === GERI7 && defterOku(f)['personel|p7'].s === 9,
    'P7: geri yazımda mezar taşı kaldırıldı, defter {u,s:9} oldu');

  /* ================= P8: K-20 0 satır → satır yok → defter temizle ======== */
  temizleDurum(f);
  const YOK8 = '88888888-8888-4888-8888-888888888888';
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p8', { adSoyad: 'Zaten Yok' });
  defterYaz(f, Object.assign(defterOku(f), { 'personel|p8': { u: YOK8, s: 1 } }));
  const sonuc8 = await P.personelSil('p8');
  const get8 = modulIstekleri(f, 'isg_personel', 'GET');
  ok(!!sonuc8 && sonuc8.silindi === true && sonuc8.defterTemizlendi === true &&
    sonuc8.geriYazildi === false && sonuc8.satir === null &&
    get8.length === 1 && get8[0].url.indexOf('select=*') >= 0 &&
    defterOku(f)['personel|p8'] === undefined &&
    !!f.ISG.depo.al().personel.filter((k) => k.id === 'p8')[0],
    'P8: 0 satır + satır yok → defter temizlendi, yerel kayıt silinmedi',
    JSON.stringify(sonuc8));

  /* ================= P9: defterde uuid yoksa DELETE atılmaz =============== */
  temizleDurum(f);
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p9', { adSoyad: 'Hiç Yayınlanmadı' });
  const sonuc9 = await P.personelSil('p9');
  ok(!!sonuc9 && sonuc9.atlandi === true && sonuc9.silindi === false &&
    modulIstekleri(f, 'isg_personel').length === 0,
    'P9: defterde uuid yoksa DELETE/POST/PATCH atılmadı', JSON.stringify(sonuc9));

  /* ================= P10: K-21 eski düz string defter uyumu =============== */
  temizleDurum(f);
  const ESKI10 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  f.durum.modulSatirlari.isg_personel.push({
    id: ESKI10, isyeri_id: ISYERI_UUID, yerel_id: 'p10', ad_soyad: 'Eski Kayıt',
    sicil: '', meslek: '', gorev: '', departman: '', grup_kodu: '', sube: '',
    ise_baslama: null, kidem_tarihi: null, telefon: '', cinsiyet: '', durum: 'aktif',
    satir_surum: 7, guncelleme: '2026-01-01T00:00:00Z'
  });
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p10', { adSoyad: 'Yeni Ad' });
  const mevcutDefter10 = defterOku(f);
  mevcutDefter10['personel|p10'] = ESKI10;
  defterYaz(f, mevcutDefter10);
  const okunan10 = P.eslemeOku();
  ok(!!okunan10['personel|p10'] && okunan10['personel|p10'].u === ESKI10 &&
    okunan10['personel|p10'].s === null,
    'P10: eski düz string defter {u, s:null} olarak okundu',
    JSON.stringify(okunan10['personel|p10']));
  const sonuc10 = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p10')[0]);
  const get10 = modulIstekleri(f, 'isg_personel', 'GET');
  const patch10 = modulIstekleri(f, 'isg_personel', 'PATCH');
  ok(get10.length === 1 && get10[0].url.indexOf('id=eq.' + ESKI10) >= 0 &&
    get10[0].url.indexOf('select=id,satir_surum') >= 0 &&
    patch10.length === 1 && patch10[0].url.indexOf('satir_surum=eq.7') >= 0 &&
    modulIstekleri(f, 'isg_personel', 'POST').length === 0,
    'P10: sürüm bilinmeyince PATCH öncesi GET id/satir_surum yapıldı, POST yok',
    JSON.stringify([get10[0] && get10[0].url, patch10[0] && patch10[0].url]));
  ok(!!sonuc10 && sonuc10.satirSurum === 8 &&
    typeof defterOku(f)['personel|p10'] === 'object' &&
    defterOku(f)['personel|p10'].u === ESKI10 && defterOku(f)['personel|p10'].s === 8,
    'P10: PATCH sonrası defter {u,s:8} nesnesine yükseltildi',
    JSON.stringify(defterOku(f)['personel|p10']));

  /* Eski düz string defter + silme: önce GET sürüm, sonra DELETE. */
  temizleDurum(f);
  const ESKI11 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  f.durum.modulSatirlari.isg_personel.push({
    id: ESKI11, isyeri_id: ISYERI_UUID, yerel_id: 'p11', ad_soyad: 'Eski Silinecek',
    satir_surum: 4, guncelleme: '2026-01-01T00:00:00Z'
  });
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p11', { adSoyad: 'Eski Silinecek' });
  const defter11 = defterOku(f); defter11['personel|p11'] = ESKI11; defterYaz(f, defter11);
  const sonuc11 = await P.personelSil('p11');
  const istek11 = modulIstekleri(f, 'isg_personel');
  ok(istek11.length === 2 && istek11[0].yontem === 'GET' &&
    istek11[0].url.indexOf('select=id,satir_surum') >= 0 &&
    istek11[1].yontem === 'DELETE' &&
    istek11[1].url.indexOf('satir_surum=eq.4') >= 0 &&
    !!sonuc11 && sonuc11.silindi === true && defterOku(f)['personel|p11'] === undefined,
    'P10: eski string defterde silme önce GET sürüm sonra CAS DELETE yaptı',
    istek11.map((k) => k.yontem + ' ' + k.url).join(' | '));

  /* ================= P11: K-17 sessiz denetim + hata sınıfları =========== */
  temizleDurum(f);
  f.durum.denetimDurum = 403;
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p12', { adSoyad: 'Denetimsiz Başarılı' });
  const sonuc12 = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p12')[0]);
  ok(!!sonuc12 && sonuc12.tur === 'ekle' && sonuc12.bekliyor === false &&
    modulIstekleri(f, 'isg_denetim_iz', 'POST').length === 1 &&
    !!defterOku(f)['personel|p12'],
    'P11: denetim izi 403 dönse de ana yazım başarılı (K-17 sessiz)',
    JSON.stringify(sonuc12));
  f.durum.denetimDurum = 201;

  /* 403 ana yazım hatası */
  temizleDurum(f);
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p13', { adSoyad: 'Yetkisiz Kişi' });
  f.durum.modulKuyrugu.push({ tablo: 'isg_personel', yontem: 'POST', kod: 403 });
  const hata13 = await hataYakala(() =>
    P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p13')[0]));
  ok(!!hata13 && hata13.tur === 'http' && hata13.durum === 403 &&
    hata13.message === P.hataMetni({ tur: 'http', durum: 403 }) &&
    hata13.message.indexOf('HTTP 403') >= 0 &&
    !/gizli sunucu detayi|pilot@test\.local|RlsPolicy/.test(hata13.message) &&
    defterOku(f)['personel|p13'] === undefined,
    'P11: 403 → guvenliHataMesaji sabit metni, sunucu gövdesi sızmadı, deftere yazılmadı',
    hata13 && hata13.message);

  /* 400 ana yazım hatası */
  temizleDurum(f);
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p14', { adSoyad: 'Geçersiz Kişi' });
  f.durum.modulKuyrugu.push({ tablo: 'isg_personel', yontem: 'POST', kod: 400 });
  const hata14 = await hataYakala(() =>
    P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p14')[0]));
  ok(!!hata14 && hata14.tur === 'http' && hata14.durum === 400 &&
    hata14.message === 'Bulut isteği reddedildi (HTTP 400); hiçbir veri yazılmadı.' &&
    hata14.message === P.hataMetni({ tur: 'http', durum: 400 }),
    'P11: 400 → sabit metin ("hiçbir veri yazılmadı")', hata14 && hata14.message);

  /* 503 ana yazım hatası */
  temizleDurum(f);
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p15', { adSoyad: 'Sunucu Hatası' });
  f.durum.modulKuyrugu.push({ tablo: 'isg_personel', yontem: 'POST', kod: 503 });
  const hata15 = await hataYakala(() =>
    P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p15')[0]));
  ok(!!hata15 && hata15.tur === 'http' && hata15.durum === 503 &&
    hata15.message === 'Bulut isteği reddedildi (HTTP 503); hiçbir veri yazılmadı.',
    'P11: 503 → sabit metin', hata15 && hata15.message);

  /* Ağ hatası */
  temizleDurum(f);
  f.durum.modulKuyrugu.push({ tablo: 'isg_personel', yontem: 'POST', kod: 'ag' });
  const hata16 = await hataYakala(() =>
    P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p15')[0]));
  ok(!!hata16 && hata16.tur === 'ag' &&
    hata16.message === 'Bulut sunucusuna ulaşılamadı. İnternet bağlantısını denetleyin.' &&
    hata16.message === P.hataMetni({ tur: 'ag' }),
    'P11: ağ hatası → sabit bağlantı metni', hata16 && hata16.message);

  /* 401 → tek yenileme → yeni token ile tekrar dene → 201 */
  temizleDurum(f);
  const refreshOnce = uclari(f.gunluk, 'grant_type=refresh_token').length;
  personelEkleYerel(f, YEREL_ISYERI_ID, 'p17', { adSoyad: 'Yenileme Sonrası' });
  f.durum.token401Kalan = 1;
  const sonuc17 = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p17')[0]);
  const post17 = modulIstekleri(f, 'isg_personel', 'POST');
  ok(uclari(f.gunluk, 'grant_type=refresh_token').length === refreshOnce + 1 &&
    post17.length === 2 &&
    post17[0].basliklar.Authorization === 'Bearer ' + ILK_TOKEN &&
    post17[1].basliklar.Authorization === 'Bearer ' + YENI_TOKEN &&
    !!sonuc17 && sonuc17.tur === 'ekle' && !!defterOku(f)['personel|p17'],
    'P11: 401 → tek refresh, istek yeni Bearer token ile yinelendi ve başarılı',
    post17.map((k) => k.basliklar.Authorization).join(' | '));

  /* oturum_yok: token yokken hiç istek atılmaz */
  const h = pencereKur();
  const hDosyaEkle = {
    id: 'd9', isyeriId: 'iy-yok', no: 1, madde: 'Oturumsuz madde', durum: 'incelenmedi'
  };
  const hataOturum = await hataYakala(() => h.ISG.bulut.pilot.dosyaKaydet(hDosyaEkle));
  ok(!!hataOturum && hataOturum.tur === 'oturum_yok' &&
    hataOturum.message === h.ISG.bulut.pilot.hataMetni({ tur: 'oturum_yok' }) &&
    uclari(h.gunluk, '/rest/v1/isg_dosya_kontrol').length === 0 &&
    uclari(h.gunluk, '/rest/v1/').length === 0,
    'P11: oturum yokken modül yazımı oturum_yok ile reddedilir, fetch çağrılmaz',
    hataOturum && hataOturum.message);

  /* ================= P12: modulEsitle (bulut → yerel) ===================== */
  temizleDurum(f);
  const PER20 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const DOS20 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const PLN20 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  f.durum.modulSatirlari.isg_personel.push({
    id: PER20, isyeri_id: ISYERI_UUID, yerel_id: 'p20', ad_soyad: 'Bulut Kişi',
    sicil: 'B-20', meslek: 'Mühendis', gorev: 'Eski görev', departman: 'Ar-Ge',
    grup_kodu: 'G1', sube: 'Şube', ise_baslama: '2023-06-01', kidem_tarihi: null,
    telefon: '05550001122', cinsiyet: 'Erkek', durum: 'aktif',
    satir_surum: 2, guncelleme: '2026-03-03T00:00:00.000Z'
  });
  f.durum.modulSatirlari.isg_dosya_kontrol.push({
    id: DOS20, isyeri_id: ISYERI_UUID, yerel_id: 'd1', no: 4, bolum: 'İdari',
    madde: 'Bulut kontrol maddesi', durum: 'var', sorumlu: 'Sorumlu Kişi',
    yenileme: '2027-01-01', kontrol_tarihi: null, aciklama: 'Not', sablon_kodu: 'GENEL-01',
    satir_surum: 1, guncelleme: '2026-03-03T00:00:01.000Z'
  });
  f.durum.modulSatirlari.isg_calisma_plani.push({
    id: PLN20, isyeri_id: ISYERI_UUID, yerel_id: 'pl1', yil: 2026, sira: 2,
    ana_baslik: 'Eğitim', faaliyet: 'Bulut faaliyeti', aylar: [2, 3], ay: 2, gun: 0,
    durum: 'devam', sorumlu: '', termin: '2026-06-30', tamamlanma_tarihi: null,
    aciklama: '', sablon_kodu: 'GENEL-02', satir_surum: 3,
    guncelleme: '2026-03-03T00:00:02.000Z'
  });
  const sonuc20p = await P.modulEsitle('isg_personel');
  const sonuc20d = await P.modulEsitle('isg_dosya_kontrol');
  const sonuc20pl = await P.modulEsitle('isg_calisma_plani');
  ok(!!sonuc20p && sonuc20p.eklenen === 1 && sonuc20p.degisen === 1 && sonuc20p.atlanan === 0 &&
    sonuc20p.toplam === 1,
    'P12: personel eşitlemesi yeni kaydı ekledi', JSON.stringify(sonuc20p));
  ok(!!sonuc20d && sonuc20d.eklenen === 1 && sonuc20d.degisen === 1 &&
    !!sonuc20pl && sonuc20pl.eklenen === 1 && sonuc20pl.degisen === 1,
    'P12: dosya kontrol ve çalışma planı eşitlemesi yeni kayıtları ekledi',
    JSON.stringify([sonuc20d, sonuc20pl]));
  const p20 = f.ISG.depo.al().personel.filter((k) => k.id === 'p20')[0];
  const d20 = f.ISG.depo.al().dosyalar.filter((k) => k.id === 'd1')[0];
  const pl20 = f.ISG.depo.al().planlar.filter((k) => k.id === 'pl1')[0];
  ok(!!p20 && p20.adSoyad === 'Bulut Kişi' && p20.sicil === 'B-20' &&
    p20.isyeriId === YEREL_ISYERI_ID && p20.iseBaslama === '2023-06-01' &&
    p20.kidemTarihi === '' && p20.telefon === '05550001122' &&
    p20.bulutUuid === PER20 && p20.satirSurum === 2 &&
    p20.bulutGuncelleme === '2026-03-03T00:00:00.000Z' && p20.tc === '' &&
    typeof p20.guncelleme === 'string' && p20.guncelleme.length > 0,
    'P12: yerel personel sunucu alanları + ayrı meta alanlarıyla eklendi', JSON.stringify(p20));
  ok(!!d20 && d20.madde === 'Bulut kontrol maddesi' && d20.durum === 'var' && d20.no === 4 &&
    d20.sablon === 'GENEL-01' && d20.yenileme === '2027-01-01' &&
    d20.kontrolTarihi === '' && d20.isyeriId === YEREL_ISYERI_ID &&
    d20.bulutUuid === DOS20 && d20.satirSurum === 1,
    'P12: yerel dosya kaydı dönüştürüldü', JSON.stringify(d20));
  ok(!!pl20 && pl20.faaliyet === 'Bulut faaliyeti' && pl20.aylar.join(',') === '2,3' &&
    pl20.durum === 'devam' && pl20.takipTarihi === '2026-06-30' &&
    pl20.tamamlanmaTarihi === '' && pl20.sablon === 'GENEL-02' &&
    pl20.isyeriId === YEREL_ISYERI_ID && pl20.bulutUuid === PLN20 &&
    pl20.satirSurum === 3,
    'P12: yerel plan kaydı dönüştürüldü', JSON.stringify(pl20));
  const es20 = P.eslemeOku();
  ok(!!es20['personel|p20'] && es20['personel|p20'].u === PER20 && es20['personel|p20'].s === 2 &&
    es20['dosya|d1'].u === DOS20 && es20['dosya|d1'].s === 1 &&
    es20['plan|pl1'].u === PLN20 && es20['plan|pl1'].s === 3,
    'P12: eşitleme her modül için tablo-önekli {u,s} defterini yazdı',
    JSON.stringify([es20['personel|p20'], es20['dosya|d1'], es20['plan|pl1']]));

  /* Yerel-only alanlar + yerel guncelleme korunur; sunucu değişikliği uygulanır. */
  p20.tc = '11111111111';
  p20.yerelOzel = 'korunacak';
  const p20DamgaOnce = p20.guncelleme;
  ok(typeof p20DamgaOnce === 'string' && p20DamgaOnce.length > 0,
    'P12: yerel kayıt guncelleme damgası taşıyor');
  const guncelSunucu20 = {
    id: PER20, isyeri_id: ISYERI_UUID, yerel_id: 'p20', ad_soyad: 'Bulut Kişi Güncel',
    sicil: 'B-20', meslek: 'Mühendis', gorev: '', departman: 'Ar-Ge',
    grup_kodu: 'G1', sube: 'Şube', ise_baslama: null, kidem_tarihi: null,
    telefon: '', cinsiyet: '', durum: 'pasif', satir_surum: 3,
    guncelleme: '2026-03-04T00:00:00.000Z'
  };
  const sonuc20p2 = await P.modulEsitle('isg_personel', [guncelSunucu20]);
  const p20b = f.ISG.depo.al().personel.filter((k) => k.id === 'p20')[0];
  ok(!!sonuc20p2 && sonuc20p2.guncellenen === 1 && sonuc20p2.eklenen === 0,
    'P12: sunucu değişikliği mevcut kaydı güncelledi', JSON.stringify(sonuc20p2));
  ok(!!p20b && p20b.adSoyad === 'Bulut Kişi Güncel' && p20b.durum === 'pasif' &&
    p20b.satirSurum === 3 && p20b.bulutGuncelleme === '2026-03-04T00:00:00.000Z' &&
    p20b.tc === '11111111111' && p20b.yerelOzel === 'korunacak' &&
    p20b.isyeriId === YEREL_ISYERI_ID &&
    p20b.guncelleme !== '2026-03-04T00:00:00.000Z' &&
    p20b.guncelleme !== undefined,
    'P12: yerel-only alanlar (tc, özel alan) ve yerel guncelleme EZİLMEDİ',
    JSON.stringify(p20b));

  /* İkinci eşitleme idempotent: degisen 0, depo.kaydet() çağrılmaz, ek GET yok. */
  let kaydetSayisi20 = 0;
  const depo20 = f.ISG.depo;
  const kaydetAsil20 = depo20.kaydet;
  depo20.kaydet = function () { kaydetSayisi20 += 1; return kaydetAsil20.apply(this, arguments); };
  const getOnce20 = modulIstekleri(f, 'isg_personel', 'GET').length;
  const tekrar20 = await P.modulEsitle('isg_personel', [guncelSunucu20]);
  depo20.kaydet = kaydetAsil20;
  ok(!!tekrar20 && tekrar20.degisen === 0 && tekrar20.eklenen === 0 &&
    tekrar20.guncellenen === 0 && tekrar20.atlanan === 0 &&
    kaydetSayisi20 === 0 &&
    modulIstekleri(f, 'isg_personel', 'GET').length === getOnce20,
    'P12: ikinci eşitleme idempotent (degisen 0, kaydet çağrılmadı, satırlar verildiği için GET yok)',
    JSON.stringify({ tekrar20, kaydetSayisi20 }));

  /* Mezar taşı olan kayıt sunucudan geri diriltilmez. */
  const p21Satir = Object.assign({}, guncelSunucu20, {
    id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', yerel_id: 'p21', ad_soyad: 'Silinmiş Kişi'
  });
  f.ISG.depo.al().senkron.silinen['personel|p21'] = new Date().toISOString();
  f.ISG.depo.kaydet();
  const sonuc21 = await P.modulEsitle('isg_personel', [p21Satir]);
  ok(!!sonuc21 && sonuc21.eklenen === 0 && sonuc21.atlanan === 1 &&
    !f.ISG.depo.al().personel.some((k) => k.id === 'p21') &&
    !!f.ISG.depo.al().senkron.silinen['personel|p21'],
    'P12: silinmiş (mezar taşlı) kayıt buluttan geri diriltilmedi',
    JSON.stringify(sonuc21));

  /* Geçersiz satırlar atlanır; geçerli olan işlenir. */
  const sonuc22 = await P.modulEsitle('isg_dosya_kontrol', [
    { id: 'gecersiz', yerel_id: 'd2', madde: 'uuid yok' },
    { id: DOS20, isyeri_id: ISYERI_UUID, yerel_id: 'd3', madde: '', satir_surum: 1 },
    { id: 'abababab-abab-4bab-8bab-abababababab', isyeri_id: ISYERI_UUID, yerel_id: 'd4',
      madde: 'Geçerli', durum: 'yok', no: 2, bolum: '', sorumlu: '', aciklama: '',
      sablon_kodu: '', satir_surum: 2 }
  ]);
  ok(!!sonuc22 && sonuc22.eklenen === 1 && sonuc22.atlanan === 2 && sonuc22.toplam === 1 &&
    !!f.ISG.depo.al().dosyalar.filter((k) => k.id === 'd4')[0] &&
    !f.ISG.depo.al().dosyalar.some((k) => k.id === 'd2' || k.id === 'd3'),
    'P12: geçersiz sunucu satırları atlandı, geçerli satır eklendi', JSON.stringify(sonuc22));

  /* isg_saglik ve bilinmeyen tablo modül eşitlemesine kapalıdır. */
  const onceSaglik22 = modulIstekleri(f, 'isg_saglik').length;
  const hataSaglik = await hataYakala(() => P.modulEsitle('isg_saglik'));
  const hataBilinmeyen = await hataYakala(() => P.modulEsitle('isg_olmayan_tablo'));
  ok(!!hataSaglik && hataSaglik.tur === 'pilot_gecersiz' &&
    !!hataBilinmeyen && hataBilinmeyen.tur === 'pilot_gecersiz' &&
    modulIstekleri(f, 'isg_saglik').length === onceSaglik22,
    'P12: isg_saglik ve bilinmeyen tablo modül eşitlemesinde reddedildi (istek atılmadı)');

  /* ================= P13: K-15 isyeri_id çözümü =========================== */
  temizleDurum(f);
  const YEREL2 = f.ISG.depo.isyeriKaydet ? null : null;
  /* Yeni yerel işyeri (bulutUuid'siz) doğrudan depoya eklenir. */
  const veri13 = f.ISG.depo.al();
  veri13.isyerleri.push({
    id: 'iy-yersiz', ad: 'Bağsız İşyeri', tehlikeSinifi: 'az', calisanSayisi: 0,
    sgkSicil: '', yetkili: '', adres: '', sektor: '', kurumId: '', ana: false,
    uzmanGorevlendirmeleri: [], onayYetkilisiId: ''
  });
  f.ISG.depo.kaydet();
  personelEkleYerel(f, 'iy-yersiz', 'p30', { adSoyad: 'Bağsız Personel' });
  const hata30 = await hataYakala(() =>
    P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p30')[0]));
  ok(!!hata30 && hata30.tur === 'pilot_gecersiz' &&
    modulIstekleri(f, 'isg_personel').length === 0 &&
    defterOku(f)['personel|p30'] === undefined,
    'P13: yerel işyerinde bulutUuid yoksa ve defterde karşılık yoksa istek atılmaz',
    hata30 && hata30.message);

  /* Defterdeki isyeri eşlemesi (düz string) yedek yol olarak kullanılır. */
  const defter13 = defterOku(f);
  defter13['iy-yersiz'] = ISYERI_UUID;
  defterYaz(f, defter13);
  const sonuc30 = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === 'p30')[0]);
  const post30 = modulIstekleri(f, 'isg_personel', 'POST')[0] || {};
  ok(!!sonuc30 && sonuc30.tur === 'ekle' &&
    govdeNesnesi(post30.govde).isyeri_id === ISYERI_UUID &&
    defterOku(f)['personel|p30'].u === sonuc30.uuid && defterOku(f)['personel|p30'].s === 1,
    'P13: defterdeki isyeri uuid’si yedek olarak kullanıldı',
    JSON.stringify(govdeNesnesi(post30.govde)));

  /* Farklı modül tabloları aynı yerel id ile çakışmadan defterlenir. */
  temizleDurum(f);
  const ortakId = 'ortak1';
  personelEkleYerel(f, YEREL_ISYERI_ID, ortakId, { adSoyad: 'Ortak Personel' });
  dosyaEkleYerel(f, YEREL_ISYERI_ID, ortakId, { madde: 'Ortak Dosya Maddesi' });
  planEkleYerel(f, YEREL_ISYERI_ID, ortakId, { faaliyet: 'Ortak Plan Faaliyeti' });
  const sP = await P.personelKaydet(f.ISG.depo.al().personel.filter((k) => k.id === ortakId)[0]);
  const sD = await P.dosyaKaydet(f.ISG.depo.al().dosyalar.filter((k) => k.id === ortakId)[0]);
  const sPl = await P.planKaydet(f.ISG.depo.al().planlar.filter((k) => k.id === ortakId)[0]);
  const esOrtak = defterOku(f);
  ok(!!sP && !!sD && !!sPl && esOrtak['personel|' + ortakId].u === sP.uuid &&
    esOrtak['dosya|' + ortakId].u === sD.uuid &&
    esOrtak['plan|' + ortakId].u === sPl.uuid &&
    new Set([sP.uuid, sD.uuid, sPl.uuid]).size === 3,
    'P13: personel| / dosya| / plan| önekleri aynı yerel id ile çakışmaz (K-21)',
    JSON.stringify({ personel: esOrtak['personel|' + ortakId], dosya: esOrtak['dosya|' + ortakId], plan: esOrtak['plan|' + ortakId] }));
  const dosyaPost = modulIstekleri(f, 'isg_dosya_kontrol', 'POST')[0] || {};
  const planPost = modulIstekleri(f, 'isg_calisma_plani', 'POST')[0] || {};
  const dosyaGovde = govdeNesnesi(dosyaPost.govde);
  const planGovde = govdeNesnesi(planPost.govde);
  ok(dosyaGovde.madde === 'Ortak Dosya Maddesi' && dosyaGovde.sablon_kodu === '' &&
    !('belgeler' in dosyaGovde) && !('osgb_id' in dosyaGovde) &&
    planGovde.faaliyet === 'Ortak Plan Faaliyeti' && planGovde.yil === 2026 &&
    Array.isArray(planGovde.aylar) && !('durumGoc' in planGovde) && !('osgb_id' in planGovde),
    'P13: dosya/plan POST gövdeleri sözleşmeye uygun (belgeler/durumGoc/osgb_id yok)',
    JSON.stringify({ dosyaGovde, planGovde }));

  hepsiniKapat();
  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
})().catch((hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
