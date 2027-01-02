/* ISG Takip Merkezi — P0-B.2: saglikKarar tek karar noktasi ve YE-102 kapanisi.
   Uygulamanin kendi kaynaklari (index.html + assets/js/*.js) jsdom icinde
   calistirilir; uretim kodu test icin degistirilmez. Sentetik hesaplar
   kullanilir, gercek kisi/saglik verisi yoktur.
   Kapsam:
     - K-03: sistemYoneticisi ve osgbMuduru her eylemde RET (onayli talep dahil)
     - K-02=A: niteliksiz yonetici okur, yazamaz/silemez/disa aktaramaz/karar veremez
     - K-02=A: isyeriHekimi gecerli belge + kapsam icinde IZIN; gecmis belge RET
     - K-01=C: isgUzmani sinif + gorevlendirme + acik erisim + kapsam ise
       yalniz ekle/duzenle IZIN; sil/karar/disaAktar RET
     - DSP: yazma/silme/disa aktarma/karar RET (ayri onay olmadan fail-closed)
     - Niteliksiz yetkili: ham depo yazma/silme RET (YE-102 kapanisi)
     - saglikIzin(eylem, isyeri) ile SAGLIK_ISLEMLERI depo kapisi esdegerligi
     - F3: oturumKapat() saglik kasasi anahtarini (`isgtakip.saglik.kasa`)
       bu cihazdan siler; bu yuzden hesap gecisinden sonra "reddedilen silme
       kaydi bozmadi" olcutu ham anahtarda tohum aramakla degil, cagrinin
       kasayi hic degistirmemesi (once === sonra) + kaydin bellekteki kasada
       durmasi ile olculur (bkz. reddedilenSilmeOlcumu)
     - P0-B.2d: depo talep listesi (yetki.js), onay kuyrugu ekrani
       (sayfalar-rapor.js) ve duzenlemeTalepEt (saglik-takip.js) on kapilari
       `saglikKarar` tek karar noktasina baglidir; `rol.yonetir` kalmaz
   Calistirma: node test/p0b2_saglik_karar_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');

let gecen = 0;
let kalan = 0;
function ok(kosul, ad, ek) {
  if (kosul) { gecen += 1; } else { kalan += 1; process.exitCode = 1; }
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (kosul || ek === undefined ? '' : ' [' + ek + ']'));
  return !!kosul;
}
function hataMetni(fn) {
  try { fn(); return ''; } catch (hata) { return String((hata && hata.message) || hata); }
}

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});
const pencere = new JSDOM(indexMetni, {
  url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
}).window;
pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
  matches: false, media: sorgu, onchange: null,
  addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, dispatchEvent() { return false; }
}));
pencere.scrollTo = () => {};
pencere.HTMLElement.prototype.scrollIntoView = () => {};
pencere.alert = () => {};
pencere.confirm = () => true;
if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const Y = ISG.yetki;
const D = ISG.depo;

/* 1) Sentetik veri: tek kurum, dort isyeri, nitelik/rol karmasi hesaplar.
   Tehlike siniflari ONAY_ESIGI tablosunu sinar:
     iy-az      Az Tehlikeli   -> A, B, C
     iy-tehlike Tehlikeli      -> A, B
     iy-cok     Cok Tehlikeli  -> A
     iy-disi    Az Tehlikeli   -> kimseye acik degil */
const EPOSTA = (id) => id + '@test.local';
function hesap(id, adSoyad, ek) {
  return Object.assign({
    id: id, adSoyad: adSoyad, eposta: EPOSTA(id), sifre: '1234',
    rol: 'yonetici', nitelik: '', kurumId: 'kr-1', isyerleri: [], tumIsyerleri: false, aktif: true
  }, ek || {});
}
const TUM_ISYERLERI = ['iy-az', 'iy-tehlike', 'iy-cok', 'iy-disi'];
const kullanicilar = [
  hesap('u-sis', 'Sistem Yoneticisi', { rol: 'sistemYoneticisi', isyerleri: [] }),
  hesap('u-osgb', 'OSGB Muduru', { rol: 'osgbMuduru', isyerleri: [] }),
  hesap('u-yon', 'Niteliksiz Yonetici', { isyerleri: TUM_ISYERLERI }),
  hesap('u-hekim', 'Isyeri Hekimi', {
    nitelik: 'isyeriHekimi', hekimBelge: 'HK-1', belgeBitis: '2099-12-31', isyerleri: TUM_ISYERLERI
  }),
  hesap('u-hekim-dar', 'Dar Kapsamli Hekim', {
    nitelik: 'isyeriHekimi', hekimBelge: 'HK-2', belgeBitis: '2099-12-31', isyerleri: ['iy-az']
  }),
  hesap('u-hekim-suresiz', 'Suresiz Belgeli Hekim', {
    nitelik: 'isyeriHekimi', hekimBelge: 'HK-3', belgeBitis: '', isyerleri: ['iy-az']
  }),
  hesap('u-hekim-gecmis', 'Gecmis Belgeli Hekim', {
    nitelik: 'isyeriHekimi', hekimBelge: 'HK-4', belgeBitis: '2020-01-01', isyerleri: ['iy-az']
  }),
  hesap('u-uz-a', 'Uzman A', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: ['iy-az', 'iy-tehlike', 'iy-cok']
  }),
  hesap('u-uz-c', 'Uzman C', {
    rol: 'yetkili', uzmanSinifi: 'C', nitelik: 'isgUzmani', isyerleri: ['iy-az', 'iy-cok']
  }),
  hesap('u-uz-atamasiz', 'Atamasiz Uzman', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: ['iy-tehlike']
  }),
  hesap('u-uz-erisimsiz', 'Erisimsiz Uzman', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: []
  }),
  hesap('u-uz-pasif', 'Pasif Atamali Uzman', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: ['iy-az']
  }),
  hesap('u-dsp', 'Diger Saglik Personeli', {
    nitelik: 'dsp', dspBelge: 'D-1', belgeBitis: '2099-12-31', isyerleri: ['iy-az']
  }),
  hesap('u-yetkili', 'Niteliksiz Yetkili', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: '', isyerleri: ['iy-az']
  }),
  hesap('u-gor', 'Goruntuleyici', { rol: 'goruntuleyici', isyerleri: ['iy-az'] }),
  hesap('u-atamasiz', 'Atamasiz Yonetici', { isyerleri: [] })
];
/* O-2: hedefli yazma çağrılarında hekim de AKTİF GÖREVLENDİRME arar
   (sunucudaki `isg_hekim_yazabilir` ile parite). Bu yüzden hekim
   fikstürlerinin görevlendirmesi vardır; pasif/süresi dolmuş atama
   senaryoları ayrı `yeni test` dosyasında (yetki_matris_test.js) sınanır. */
const isyerleri = [
  { id: 'iy-az', ad: 'Az Tehlikeli Isyeri', kurumId: 'kr-1', tehlikeSinifi: 'Az Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-uz-a', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-uz-c', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-uz-pasif', aktif: false, baslangic: '2025-01-01' },
      { kullaniciId: 'u-yetkili', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-hekim', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-hekim-dar', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-hekim-suresiz', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-hekim-gecmis', aktif: true, baslangic: '2026-01-01' }
    ] },
  { id: 'iy-tehlike', ad: 'Tehlikeli Isyeri', kurumId: 'kr-1', tehlikeSinifi: 'Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-uz-a', aktif: true },
      { kullaniciId: 'u-uz-erisimsiz', aktif: true },
      { kullaniciId: 'u-hekim', aktif: true, baslangic: '2026-01-01' }
    ] },
  { id: 'iy-cok', ad: 'Cok Tehlikeli Isyeri', kurumId: 'kr-1', tehlikeSinifi: 'Cok Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-uz-a', aktif: true },
      { kullaniciId: 'u-uz-c', aktif: true },
      { kullaniciId: 'u-hekim', aktif: true, baslangic: '2026-01-01' }
    ] },
  { id: 'iy-disi', ad: 'Kapsam Disi Isyeri', kurumId: 'kr-1', tehlikeSinifi: 'Az Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-hekim', aktif: true, baslangic: '2026-01-01' }
    ] }
];
const baslangic = ISG.BOS_VERI();
baslangic.anaHat = 'p0b2-test';
baslangic.ayarlar.kurum = 'Test OSGB';
baslangic.kurumlar = [{ id: 'kr-1', ad: 'Test OSGB' }];
baslangic.isyerleri = isyerleri;
baslangic.personel = [
  { id: 'p-az', sicil: 'S-1', adSoyad: 'Az Personel', isyeriId: 'iy-az', gorev: 'Operator', aktif: true }
];
baslangic.kullanicilar = kullanicilar;
baslangic.denetim = [];
ISG.depo.geriYukle(baslangic);

function kullaniciBul(id) { return D.kullaniciBul(id); }
function girisYap(aktor) {
  if (Y.oturum()) { Y.oturumKapat(); }
  pencere.location.hash = '#saglik';
  Y.oturumAc(aktor);
  return Y.oturum();
}
const EYLEMLER = ['goruntule', 'ekle', 'duzenle', 'sil', 'disaAktar', 'karar'];
const sistem = kullaniciBul('u-sis');
const osgb = kullaniciBul('u-osgb');
const yonetici = kullaniciBul('u-yon');
const hekim = kullaniciBul('u-hekim');
const hekimDar = kullaniciBul('u-hekim-dar');
const hekimSuresiz = kullaniciBul('u-hekim-suresiz');
const hekimGecmis = kullaniciBul('u-hekim-gecmis');
const uzmanA = kullaniciBul('u-uz-a');
const uzmanC = kullaniciBul('u-uz-c');
const uzmanAtamasiz = kullaniciBul('u-uz-atamasiz');
const uzmanErisimsiz = kullaniciBul('u-uz-erisimsiz');
const uzmanPasif = kullaniciBul('u-uz-pasif');
const dsp = kullaniciBul('u-dsp');
const yetkili = kullaniciBul('u-yetkili');
const goruntuleyici = kullaniciBul('u-gor');

ok(typeof Y.saglikKarar === 'function', '0) saglikKarar tek karar noktasi disa acik');
ok([sistem, osgb, yonetici, hekim, uzmanA, dsp, yetkili, goruntuleyici].every(Boolean),
  '0) sentetik hesaplar yuklendi (gocte kaybolmadi)');
ok(hekim && hekim.nitelik === 'isyeriHekimi' && hekim.belgeBitis === '2099-12-31',
  '0) hekim fiksturu nitelik + belge bitisi ile yuklendi',
  hekim ? JSON.stringify({ n: hekim.nitelik, b: hekim.belgeBitis }) : 'yok');

var KASA_ANAHTARI = 'isgtakip.saglik.kasa';
function hamKasa() { return String(pencere.localStorage.getItem(KASA_ANAHTARI) || ''); }

/* F3 (yetki.js `oturumKapat`): oturum kapaninca saglik kasasi anahtari bu
   cihazdan SILINIR. Bu yuzden hesap gecisinden sonra ham anahtar bostur ve
   "reddedilen silme kaydi bozmadi" olcutu ham anahtarda tohum aramakla
   degil, reddedilen cagrinin kasayi HIC DEGISTIRMEMESI (once === sonra) ve
   kaydin bellekteki kasada durmasi ile olculur. Gecis sonrasi bos anahtara,
   degismemesi beklenen kontrollu bir test fiksturu konur: yetkili bir silme
   deponun bellek kasasini serilestirip yazacagi icin fiksturu EZERDI
   (once !== sonra); reddedilen silme tek bayt degistirmez. Fikstur yalniz
   olcum icindir (uygulama verisi degildir) ve sonraki hesap gecisinde F3 ile
   zaten silinir. Ham anahtar kaydi zaten tasiyorsa fikstur kurulmaz, dogal
   anlik goruntu karsilastirilir. */
function kasaFiksturu() {
  return JSON.stringify({
    kayitlar: TUM_ISYERLERI.map(function (iy) {
      return {
        id: 'sk-seed-' + iy, personelId: 'p-az', isyeriId: iy,
        tarih: '2026-05-05', doktor: 'Dr. Tohum'
      };
    }),
    talepler: [],
    olcumFiksturu: true
  });
}
function reddedilenSilmeOlcumu(kayitId, silmeFn) {
  var once = hamKasa();
  if (once.indexOf(kayitId) < 0) {
    once = kasaFiksturu();
    pencere.localStorage.setItem(KASA_ANAHTARI, once);
  }
  var hata = hataMetni(silmeFn);
  var sonra = hamKasa();
  return {
    hata: hata,
    kasaAyni: sonra === once,
    kasadaDuruyor: sonra.indexOf(kayitId) >= 0
  };
}
/* Kasa okumasi rolden bagimsiz DEGILDIR: `depo.saglikTakipBul` okuma
   kapisinda yetkisiz rolde null doner (yetki.js SAGLIK_OKUMA_BOS). Bu yuzden
   "kayit gercekten duruyor" kaniti hekim oturumunda, toplu olarak verilir
   (bkz. "Silme reddi regresyon" satiri). */
function silmeReddiGectiMi(olcum) {
  return !!olcum.hata && olcum.kasaAyni && olcum.kasadaDuruyor;
}
function silmeReddiKaniti(olcum) {
  return 'kasaAyni=' + olcum.kasaAyni + ', kasadaDuruyor=' + olcum.kasadaDuruyor +
    ', hata=' + (olcum.hata || 'yok');
}

/* Tohum kayitlar: yalniz izinli hekim oturumuyla yazilir. Silme sinamalari bu
   kayitlar uzerinden yapilir; reddedilen silme kaydi bozmamalidir. */
girisYap(hekim);
TUM_ISYERLERI.forEach(function (iy) {
  D.saglikTakipKaydet({
    id: 'sk-seed-' + iy, personelId: 'p-az', isyeriId: iy, tarih: '2026-05-05', doktor: 'Dr. Tohum'
  });
});
ok(TUM_ISYERLERI.every(function (iy) { return hamKasa().indexOf('sk-seed-' + iy) >= 0; }),
  '1) hekim tohum kayitlari kasaya yazabildi (olumlu taban)');

/* 1b) F3 kilidi: oturumKapat() saglik kasasi anahtarini bu cihazda birakmaz.
   Bu davranis GEVSETILMEZ; yalnizca olcum bicimini belirler (bkz.
   reddedilenSilmeOlcumu): hesap gecisinden sonra ham anahtar bos olabilir,
   bu yuzden silme reddi "once === sonra" ilkesiyle olculur. */
console.log('\n1b) F3: oturumKapat() saglik kasasi anahtarini temizler');
ok(!!Y.oturum() && hamKasa().indexOf('sk-seed-iy-az') >= 0,
  'F3 hazirlik: oturum acikken ham kasa anahtari dolu');
var kasaKapanmaOncesi = hamKasa();
var kapatmaSonucu = Y.oturumKapat();
ok(kapatmaSonucu === null && Y.oturum() === null,
  'F3: oturumKapat() oturumu kapatir');
ok(kasaKapanmaOncesi.length > 0 && pencere.localStorage.getItem(KASA_ANAHTARI) === null,
  'F3: oturumKapat() sonrasi isgtakip.saglik.kasa anahtari cihazda YOK',
  String(pencere.localStorage.getItem(KASA_ANAHTARI)));
ok(hamKasa() === '',
  'F3: ham kasa okumasi bos (anahtar silindi, bosaltilmadi)');
/* F3 yalnizca cihaz anahtarini siler; bellekteki kasada kayitlar kalir.
   Kanit yetkili rolde (hekim) okunarak verilir: okuma kapisi yetkisiz rolde
   zaten bos doner, o yuzden burada rol dogru secilmelidir. */
girisYap(hekim);
ok(!!D.saglikTakipBul('sk-seed-iy-az'),
  'F3: oturum kapaninca bellek kasasindaki kayit kaybolmaz (hekim oturumuyla okundu)');

/* 2) K-03: Sistem Yoneticisi ve OSGB Muduru saglik verisine ERISEMEZ. */
console.log('\n2) K-03: sistem yoneticisi ve OSGB muduru saglik verisi kapsami disinda');
[[sistem, 'Sistem Yoneticisi'], [osgb, 'OSGB Muduru']].forEach(function (cift) {
  var aktor = cift[0];
  var etiket = cift[1];
  girisYap(aktor);
  var acik = [];
  EYLEMLER.forEach(function (eylem) {
    if (Y.saglikKarar(eylem) !== false) { acik.push(eylem); }
    TUM_ISYERLERI.forEach(function (iy) {
      if (Y.saglikKarar(eylem, iy) !== false) { acik.push(eylem + '@' + iy); }
    });
  });
  ok(acik.length === 0, 'K-03: ' + etiket + ' hedefli/hedefsiz butun eylemlerde RET', acik.join(','));
  var izinler = Y.saglikIzin();
  ok(Object.keys(izinler).every(function (k) { return izinler[k] === false; }),
    'K-03: ' + etiket + ' saglikIzin() butun izinleri kapali', JSON.stringify(izinler));
  ok(Y.saglikGoruntule() === false && Y.saglikYazarMi() === false,
    'K-03: ' + etiket + ' goruntule/yazar kapali');
  var yazmaHatasi = hataMetni(function () {
    D.saglikTakipKaydet({ id: 'sk-k03-' + aktor.id, personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-01' });
  });
  ok(!!yazmaHatasi && hamKasa().indexOf('sk-k03-' + aktor.id) < 0,
    'K-03: ' + etiket + ' ham depo yazmasi reddedildi, kasa degismedi', yazmaHatasi);
  var silmeOlcum = reddedilenSilmeOlcumu('sk-seed-iy-az', function () {
    D.saglikTakipSil('sk-seed-iy-az');
  });
  ok(silmeReddiGectiMi(silmeOlcum),
    'K-03: ' + etiket + ' ham depo silmesi reddedildi, kasa hic degismedi (once === sonra), kayit duruyor',
    silmeReddiKaniti(silmeOlcum));
  var kitapHatasi = hataMetni(function () { D.saglikCalismaKitabiKaydet('iy-az', { sifreli: 'x' }); });
  ok(!!kitapHatasi, 'K-03: ' + etiket + ' calisma kitabi yazmasi reddedildi', kitapHatasi);
});

/* Onayli erisim talebi bile K-03 rollerine okuma ACMAZ; karsilastirma icin
   Goruntuleyici onayli talebiyle okumaya devam eder. */
girisYap(goruntuleyici);
var gorTalep = ISG.saglikTakip.erisimTalepEt();
ok(!!gorTalep && !!gorTalep.id, 'K-03 hazirlik: Goruntuleyici erisim talebi olusturuldu');
girisYap(hekim);
var gorKarar = D.saglikErisimKarar(gorTalep.id, true);
ok(!!gorKarar && gorKarar.durum === 'onaylandi',
  'K-02: isyeriHekimi erisim talebine karar verebiliyor', gorKarar && gorKarar.durum);
girisYap(goruntuleyici);
ok(Y.saglikGoruntule() === true && Y.saglikIzin('goruntule') === true,
  'K-03 regresyon: onayli Goruntuleyici okumaya devam ediyor');
ok(Y.saglikIzin('ekle') === false && Y.saglikIzin('ekle', 'iy-az') === false,
  'K-03 regresyon: onayli Goruntuleyici yazamiyor');

girisYap(osgb);
var osgbTalep = ISG.saglikTakip.erisimTalepEt();
girisYap(hekim);
D.saglikErisimKarar(osgbTalep.id, true);
girisYap(osgb);
ok(Y.saglikGoruntule() === false && Y.saglikIzin('goruntule') === false,
  'K-03: onayli erisim talebi OSGB mudurune okuma acmiyor');

/* Karar reddi sinamalari icin bekleyen talep (sahibi niteliksiz yetkili). */
girisYap(yetkili);
var bekleyenTalep = ISG.saglikTakip.erisimTalepEt();
ok(!!bekleyenTalep && bekleyenTalep.durum === 'bekliyor',
  'K-03 hazirlik: bekleyen erisim talebi hazir', bekleyenTalep && bekleyenTalep.id);

/* 3) K-02=A: Isyeri Hekimi yazar; hekim olmayan yonetici YAZAMAZ. */
console.log('\n3) K-02=A: isyeriHekimi yazar, hekim olmayan yonetici yazamaz');
girisYap(hekim);
ok(EYLEMLER.every(function (eylem) { return Y.saglikKarar(eylem, 'iy-az') === true; }),
  'K-02: gecerli belgeli isyeriHekimi butun eylemlerde IZINLI (kapsam ici)');
ok(EYLEMLER.every(function (eylem) { return Y.saglikKarar(eylem, 'iy-disi') === true; }),
  'K-02: hekim dort isyerinin tamaminda kapsam icinde IZINLI');
ok(Y.saglikIzin().ekle === true && Y.saglikIzin().sil === true &&
  Y.saglikIzin().disaAktar === true && Y.saglikIzin().karar === true,
  'K-02: hekim saglikIzin() butun izinleri acik');
var hekimYazma = hataMetni(function () {
  D.saglikTakipKaydet({ id: 'sk-hekim-yaz', personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-02' });
});
ok(hekimYazma === '' && hamKasa().indexOf('sk-hekim-yaz') >= 0,
  'K-02: hekim ham depo yazmasi basarili', hekimYazma);
var hekimSilme = hataMetni(function () { D.saglikTakipSil('sk-hekim-yaz'); });
ok(hekimSilme === '' && hamKasa().indexOf('sk-hekim-yaz') < 0,
  'K-02: hekim ham depo silmesi basarili', hekimSilme);

girisYap(hekimSuresiz);
ok(Y.saglikIzin('ekle', 'iy-az') === true && Y.saglikIzin('sil', 'iy-az') === true,
  'K-02: belge bitisi bos (suresiz) hekim yazabilir');

girisYap(hekimGecmis);
ok(Y.saglikGoruntule() === true,
  'K-02: belgesi gecmis hekim okumaya devam eder (okuma kapsam isidir)');
ok(EYLEMLER.filter(function (e) { return e !== 'goruntule'; })
    .every(function (eylem) { return Y.saglikKarar(eylem, 'iy-az') === false; }),
  'K-02: belge bitisi gecmis hekim butun yazma/karar eylemlerinde RET (fail-closed)');
var gecmisHata = hataMetni(function () {
  D.saglikTakipKaydet({ id: 'sk-gecmis', personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-03' });
});
ok(!!gecmisHata && hamKasa().indexOf('sk-gecmis') < 0,
  'K-02: gecmis belgeli hekim ham depo yazamaz', gecmisHata);

girisYap(hekimDar);
ok(Y.saglikIzin('ekle', 'iy-az') === true && Y.saglikIzin('ekle', 'iy-tehlike') === false,
  'K-02: kapsam disi isyerinde hekim yazamaz');

girisYap(yonetici);
ok(Y.saglikGoruntule() === true, 'K-02: niteliksiz yonetici okumaya devam eder');
var yonIzin = Y.saglikIzin();
ok(yonIzin.goruntule === true && yonIzin.ekle === false && yonIzin.duzenle === false &&
  yonIzin.sil === false && yonIzin.disaAktar === false && yonIzin.karar === false,
  'K-02: niteliksiz yonetici yalniz goruntule iznine sahip', JSON.stringify(yonIzin));
var yonYazma = hataMetni(function () {
  D.saglikTakipKaydet({ id: 'sk-yon', personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-04' });
});
ok(!!yonYazma && hamKasa().indexOf('sk-yon') < 0,
  'K-02: niteliksiz yonetici ham depo yazamaz', yonYazma);
var yonSilme = reddedilenSilmeOlcumu('sk-seed-iy-az', function () {
  D.saglikTakipSil('sk-seed-iy-az');
});
ok(silmeReddiGectiMi(yonSilme),
  'K-02: niteliksiz yonetici ham depo silemez, kasa once === sonra, kayit kasada duruyor',
  silmeReddiKaniti(yonSilme));
var yonServis = hataMetni(function () {
  ISG.saglikTakip.kaydet({
    personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-05', doktor: 'Dr. Test', sonMuayene: 'Elverisli'
  });
});
ok(!!yonServis && hamKasa().indexOf('2026-06-05') < 0,
  'K-02: niteliksiz yonetici servis uzerinden de yazamaz', yonServis);
var yonKarar = hataMetni(function () { D.saglikErisimKarar(bekleyenTalep.id, true); });
ok(!!yonKarar && yonKarar.indexOf('Sistem yoneticisi') < 0,
  'K-02: niteliksiz yonetici erisim karari veremez', yonKarar);
girisYap(hekim);
var talepDurum = (D.saglikErisimTalepleri() || []).filter(function (t) {
  return t && t.id === bekleyenTalep.id;
})[0];
ok(!!talepDurum && talepDurum.durum === 'bekliyor',
  'K-02: reddedilen karar talebin durumunu degistirmedi', talepDurum && talepDurum.durum);

/* 4) K-01=C: ISG Uzmani yalnizca ekle/duzenle yapar ve dort kosul birlikte
   aranir: uzman sinifi esigi, aktif gorevlendirme, acik isyeri erisimi,
   hedef isyerinin kapsamda olmasi. */
console.log('\n4) K-01=C: isgUzmani sinirli yazma kapsami');
girisYap(uzmanA);
ok(Y.saglikIzin('ekle', 'iy-az') === true && Y.saglikIzin('duzenle', 'iy-az') === true,
  'K-01: sinif+gorevlendirme+erisim tamam olan isgUzmani ekle/duzenle IZINLI');
ok(Y.saglikIzin('ekle', 'iy-tehlike') === true && Y.saglikIzin('ekle', 'iy-cok') === true,
  'K-01: B ve A esikli isyerlerinde A sinifi uzman IZINLI');
ok(Y.saglikIzin('ekle') === false && Y.saglikIzin('duzenle') === false,
  'K-01: hedef isyeri bosken uzman yazamaz (fail-closed)');
ok(Y.saglikIzin('ekle', 'iy-disi') === false, 'K-01: kapsam disi isyerinde uzman yazamaz');
ok(['sil', 'disaAktar', 'karar'].every(function (eylem) { return Y.saglikIzin(eylem, 'iy-az') === false; }),
  'K-01: isgUzmani sil/disaAktar/karar YAPAMAZ');
ok(Y.saglikGoruntule() === false,
  'K-01: uzman rolu onayli erisim talebi olmadan okuyamaz (okuma kapsami degismedi)');
var uzmanYazma = hataMetni(function () {
  D.saglikTakipKaydet({ id: 'sk-uz-a', personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-06' });
});
ok(uzmanYazma === '' && hamKasa().indexOf('sk-uz-a') >= 0,
  'K-01: uzman ham depo eklemesi basarili', uzmanYazma);
var uzmanSilme = reddedilenSilmeOlcumu('sk-uz-a', function () {
  D.saglikTakipSil('sk-uz-a');
});
ok(silmeReddiGectiMi(uzmanSilme),
  'K-01: uzman ham depo silemez, kasa once === sonra, kayit kasada duruyor',
  silmeReddiKaniti(uzmanSilme));

girisYap(uzmanC);
ok(Y.saglikIzin('ekle', 'iy-az') === true,
  'K-01: C sinifi uzman az tehlikeli isyerde IZINLI');
ok(Y.saglikIzin('ekle', 'iy-cok') === false,
  'K-01: C sinifi uzman cok tehlikeli isyerde RET (sinif yetersiz)');

girisYap(uzmanAtamasiz);
ok(Y.saglikIzin('ekle', 'iy-tehlike') === false,
  'K-01: aktif gorevlendirmesi olmayan uzman RET');

girisYap(uzmanErisimsiz);
ok(Y.saglikIzin('ekle', 'iy-tehlike') === false,
  'K-01: acik isyeri erisimi olmayan uzman RET');

girisYap(uzmanPasif);
ok(Y.saglikIzin('ekle', 'iy-az') === false,
  'K-01: pasif gorevlendirmeli uzman RET');

/* 5) DSP, niteliksiz yetkili (YE-102 kapanisi) ve calisma kitabi kapisi. */
console.log('\n5) DSP / niteliksiz yetkili (YE-102) / calisma kitabi');
girisYap(dsp);
ok(Y.saglikGoruntule() === true,
  'DSP: kapsamli yonetici rolunde okumaya devam eder');
ok(['ekle', 'duzenle', 'sil', 'disaAktar', 'karar'].every(function (eylem) {
  return Y.saglikIzin(eylem, 'iy-az') === false;
}), 'DSP: yazma/silme/disaAktar/karar RET (ayri onay olmadan fail-closed)');
var dspYazma = hataMetni(function () {
  D.saglikTakipKaydet({ id: 'sk-dsp', personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-07' });
});
ok(!!dspYazma && hamKasa().indexOf('sk-dsp') < 0, 'DSP: ham depo yazamaz', dspYazma);
var dspSilme = reddedilenSilmeOlcumu('sk-seed-iy-az', function () {
  D.saglikTakipSil('sk-seed-iy-az');
});
ok(silmeReddiGectiMi(dspSilme),
  'DSP: ham depo silemez, kasa once === sonra, kayit kasada duruyor',
  silmeReddiKaniti(dspSilme));

girisYap(yetkili);
ok(Y.saglikGoruntule() === false,
  'YE-102: niteliksiz yetkili onayli talep olmadan okuyamaz');
ok(Y.saglikIzin('ekle', 'iy-az') === false && Y.saglikIzin('sil', 'iy-az') === false,
  'YE-102: sinif + gorevlendirme + kapsam olsa da nitelik yoksa ekle/sil RET');
var yetkiliYazma = hataMetni(function () {
  D.saglikTakipKaydet({ id: 'sk-yetkili', personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-08' });
});
ok(!!yetkiliYazma && hamKasa().indexOf('sk-yetkili') < 0,
  'YE-102: niteliksiz yetkili ham depo yazamaz (eski genel istisna kaldirildi)', yetkiliYazma);
var yetkiliSilme = reddedilenSilmeOlcumu('sk-seed-iy-az', function () {
  D.saglikTakipSil('sk-seed-iy-az');
});
ok(silmeReddiGectiMi(yetkiliSilme),
  'YE-102: niteliksiz yetkili ham depo silemez, kasa once === sonra, kayit kasada duruyor',
  silmeReddiKaniti(yetkiliSilme));

girisYap(hekim);
/* Toplu "kayit duruyor" kaniti: yukaridaki butun reddedilen silme
   denemelerinden sonra tohum kayitlari ve uzman eklemesi bellekteki kasada
   duruyor. Okuma kapisi yetkisiz rolde bos dondugu icin kanit hekim
   oturumunda alinir; F3 geregi ham anahtar bu oturumda bostur. */
ok(['sk-seed-iy-az', 'sk-seed-iy-tehlike', 'sk-seed-iy-cok', 'sk-seed-iy-disi', 'sk-uz-a']
  .every(function (id) { return !!D.saglikTakipBul(id); }),
  'Silme reddi regresyon: reddedilen silmelerden sonra kayitlar bellekteki kasada duruyor',
  ['sk-seed-iy-az', 'sk-seed-iy-tehlike', 'sk-seed-iy-cok', 'sk-seed-iy-disi', 'sk-uz-a']
    .filter(function (id) { return !D.saglikTakipBul(id); }).join(','));
var kitapOk = hataMetni(function () { D.saglikCalismaKitabiKaydet('iy-az', { sifreli: 'x' }); });
ok(kitapOk === '', 'K-02: hekim calisma kitabi yazabiliyor (saglikKarar kullaniliyor)', kitapOk);
ok(hataMetni(function () { D.saglikCalismaKitabiSil('iy-az'); }) === '',
  'K-02: hekim calisma kitabini silebiliyor');
girisYap(yonetici);
var yonKitap = hataMetni(function () { D.saglikCalismaKitabiKaydet('iy-az', { sifreli: 'x' }); });
ok(!!yonKitap, 'K-02: niteliksiz yonetici calisma kitabi yazamaz', yonKitap);
girisYap(uzmanA);
/* SAGLIK_KITAP_YAZMA eslemesi `ekle` / `sil` eylemleridir; karar yine
   saglikKarar'dan gelir. Kapsam ici isgUzmani `ekle` iznine sahip oldugu
   icin kitap yazmasi da aciktir (eslemenin bilincli sonucu). */
var uzmanKitap = hataMetni(function () { D.saglikCalismaKitabiKaydet('iy-az', { sifreli: 'x' }); });
ok(uzmanKitap === '', 'K-01: kitap yazma kapisi da saglikKarar(ekle) kararini veriyor', uzmanKitap);
girisYap(uzmanC);
var sinifEksikKitap = hataMetni(function () { D.saglikCalismaKitabiKaydet('iy-cok', { sifreli: 'x' }); });
ok(!!sinifEksikKitap, 'K-01: sinif esigi yetmeyen uzman kitap yazamaz', sinifEksikKitap);
girisYap(hekimGecmis);
var gecmisKitap = hataMetni(function () { D.saglikCalismaKitabiKaydet('iy-az', { sifreli: 'x' }); });
ok(!!gecmisKitap, 'K-02: suresi gecmis belgeli hekim calisma kitabi yazamaz', gecmisKitap);

/* Gecersiz eylem / gecersiz hedef fail-closed. */
girisYap(hekim);
ok(Y.saglikKarar('bilinmeyen') === false && Y.saglikIzin('bilinmeyen', 'iy-az') === false,
  'Fail-closed: taninmayan eylem RET');
ok(Y.saglikKarar('ekle', ['iy-az']) === false && Y.saglikKarar('ekle', 5) === false &&
  Y.saglikKarar('ekle', 'bilinmeyen-isyeri') === false,
  'Fail-closed: gecersiz/bilinmeyen hedef isyeri RET');
ok(Y.saglikKarar('ekle', 'iy-az') === true && Y.saglikKarar('ekle') === true,
  'Kontrol: hekim hedefli ve hedefsiz eklemede IZINLI');

/* Oturum yoksa butun kararlar kapali. */
Y.oturumKapat();
ok(EYLEMLER.every(function (eylem) { return Y.saglikKarar(eylem, 'iy-az') === false; }),
  'Oturum yoksa saglikKarar butun eylemlerde RET');
ok(Y.saglikGoruntule() === false && Y.saglikIzin().ekle === false,
  'Oturum yoksa goruntule/izin kapali');

/* 6) Esdegerlik tablosu: `saglikIzin(eylem, isyeri)` ile SAGLIK_ISLEMLERI depo
   kapisi (saglikTakipKaydet/Sil) ayni saglikKarar cagrisini kullanir; 15 hesap
   x 4 isyeri x 2 eylem = 120 karsilastirmada izin ve fiili depo sonucu ayni
   olmalidir. */
console.log('\n6) saglikIzin <-> SAGLIK_ISLEMLERI esdegerlik tablosu');
var DENKLIK_AKTORLERI = [sistem, osgb, yonetici, hekim, hekimDar, hekimSuresiz, hekimGecmis,
  uzmanA, uzmanC, uzmanAtamasiz, uzmanErisimsiz, uzmanPasif, dsp, yetkili, goruntuleyici];
function izinVeDepo(aktor, eylem, isyeriId) {
  girisYap(aktor);
  var izin = Y.saglikIzin(eylem, isyeriId);
  var hata = '';
  if (eylem === 'ekle') {
    hata = hataMetni(function () {
      D.saglikTakipKaydet({
        id: 'sk-eq-' + aktor.id + '-' + isyeriId,
        personelId: 'p-az', isyeriId: isyeriId, tarih: '2026-06-09'
      });
    });
  } else {
    var silId = 'sk-eqs-' + aktor.id + '-' + isyeriId;
    girisYap(hekim);
    D.saglikTakipKaydet({ id: silId, personelId: 'p-az', isyeriId: isyeriId, tarih: '2026-06-09' });
    girisYap(aktor);
    hata = hataMetni(function () { D.saglikTakipSil(silId); });
  }
  return { izin: izin, basarili: hata === '' };
}
var denklikHatalari = [];
DENKLIK_AKTORLERI.forEach(function (aktor) {
  TUM_ISYERLERI.forEach(function (iy) {
    ['ekle', 'sil'].forEach(function (eylem) {
      var sonuc = izinVeDepo(aktor, eylem, iy);
      if (sonuc.izin !== sonuc.basarili) {
        denklikHatalari.push(aktor.id + '/' + eylem + '/' + iy +
          ' izin=' + sonuc.izin + ' depo=' + sonuc.basarili);
      }
    });
  });
});
ok(denklikHatalari.length === 0,
  'saglikIzin(eylem, isyeri) ile SAGLIK_ISLEMLERI depo kapisi birebir ayni karari veriyor',
  denklikHatalari.join(' | '));
ok(DENKLIK_AKTORLERI.length === 15 && TUM_ISYERLERI.length === 4,
  'denklik tablosu 15 hesap x 4 isyeri x 2 eylem = 120 karsilastirma');

/* Ret denemeleri denetim izine yazilir (saglikDenetim) ve kasa degismez. */
girisYap(yonetici);
var denetimOnce = (D.al().denetim || []).filter(function (k) {
  return k && k.tur === 'saglik-erisim' && k.kullaniciId === 'u-yon';
}).length;
hataMetni(function () {
  D.saglikTakipKaydet({ id: 'sk-denetim', personelId: 'p-az', isyeriId: 'iy-az', tarih: '2026-06-10' });
});
var denetimSonra = (D.al().denetim || []).filter(function (k) {
  return k && k.tur === 'saglik-erisim' && k.kullaniciId === 'u-yon';
}).length;
ok(denetimSonra > denetimOnce,
  'Ret denemesi saglik-erisim denetim izine yazildi', denetimOnce + '->' + denetimSonra);

/* 7) P0-B.2c: `yuklemeIzni` hedefli tek karar noktasi. `oku()` izin kapisini
   senkron sorar, reddi Promise.reject ile bildirir; izin gectiginde tembel
   modul yukleyicisi stub XLSX'e ulasir ve sayac artar. Gercek dosya okunmaz. */
console.log('\n7) P0-B.2c: yuklemeIzni hedefli karar (K-01=C izinli, K-02/K-03/DSP ret)');
(async function () {
  var xlsxCagrildi = 0;
  pencere.XLSX = {
    read: function () { xlsxCagrildi += 1; throw new Error('XLSX-STUB-CAGRI'); },
    utils: { sheet_to_json: function () { return []; } }
  };
  function kitapDenemesi(hedef) {
    var dosya = { name: 'sentetik.xlsx', arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(8)); } };
    return ISG.saglikCalismaKitabi.oku(dosya, hedef).then(
      function () { return { mesaj: '' }; },
      function (hata) { return { mesaj: String((hata && hata.message) || hata) }; }
    );
  }
  function izinDenemesi(aktor, hedef) {
    girisYap(aktor);
    var once = xlsxCagrildi;
    return kitapDenemesi(hedef).then(function (sonuc) {
      return { izinGecti: xlsxCagrildi > once, mesaj: sonuc.mesaj };
    });
  }
  var hekimKitap = await izinDenemesi(hekim, 'iy-az');
  ok(hekimKitap.izinGecti, 'K-02: gecerli belgeli hekim hedefli yuklemede izin aliyor', hekimKitap.mesaj);
  var hekimBosKitap = await izinDenemesi(hekim, '');
  ok(!hekimBosKitap.izinGecti && /işyerine bağlanır/.test(hekimBosKitap.mesaj),
    'Fail-closed: hedef isyeri bosken yukleme reddedilir', hekimBosKitap.mesaj);
  var uzmanKitapIzin = await izinDenemesi(uzmanA, 'iy-az');
  ok(uzmanKitapIzin.izinGecti, 'K-01=C: kapsam ici isgUzmani hedefli yuklemede izinli', uzmanKitapIzin.mesaj);
  var uzmanBosKitap = await izinDenemesi(uzmanA, '');
  ok(!uzmanBosKitap.izinGecti, 'K-01: hedefsiz yukleme uzmana kapali (fail-closed)', uzmanBosKitap.mesaj);
  var uzmanSinifKitap = await izinDenemesi(uzmanC, 'iy-cok');
  ok(!uzmanSinifKitap.izinGecti && /yetkili işyeri hekimi/.test(uzmanSinifKitap.mesaj),
    'K-01: sinif esigi yetmeyen uzman yukleyemiyor', uzmanSinifKitap.mesaj);
  var uzmanKapsamKitap = await izinDenemesi(uzmanA, 'iy-disi');
  ok(!uzmanKapsamKitap.izinGecti, 'K-01: kapsam disi isyerine yukleme reddedilir', uzmanKapsamKitap.mesaj);
  var uzmanPasifKitap = await izinDenemesi(uzmanPasif, 'iy-az');
  ok(!uzmanPasifKitap.izinGecti, 'K-01: pasif gorevlendirmeli uzman yukleyemiyor', uzmanPasifKitap.mesaj);
  var yonKitapIzin = await izinDenemesi(yonetici, 'iy-az');
  ok(!yonKitapIzin.izinGecti && /yetkili işyeri hekimi/.test(yonKitapIzin.mesaj),
    'K-02=A: niteliksiz yonetici yukleyemiyor', yonKitapIzin.mesaj);
  var dspKitapIzin = await izinDenemesi(dsp, 'iy-az');
  ok(!dspKitapIzin.izinGecti, 'DSP: yukleyemiyor', dspKitapIzin.mesaj);
  var yetkiliKitapIzin = await izinDenemesi(yetkili, 'iy-az');
  ok(!yetkiliKitapIzin.izinGecti, 'YE-102: niteliksiz yetkili yukleyemiyor', yetkiliKitapIzin.mesaj);
  var sistemKitapIzin = await izinDenemesi(sistem, 'iy-az');
  ok(!sistemKitapIzin.izinGecti && /yönetici onayı|yalnızca yönetici/.test(sistemKitapIzin.mesaj),
    'K-03: sistem yoneticisi yukleyemiyor', sistemKitapIzin.mesaj);
  var osgbKitapIzin = await izinDenemesi(osgb, 'iy-az');
  ok(!osgbKitapIzin.izinGecti && /yönetici onayı|yalnızca yönetici/.test(osgbKitapIzin.mesaj),
    'K-03: OSGB muduru yukleyemiyor', osgbKitapIzin.mesaj);
  var gecmisKitapIzin = await izinDenemesi(hekimGecmis, 'iy-az');
  ok(!gecmisKitapIzin.izinGecti, 'K-02: suresi gecmis belgeli hekim yukleyemiyor', gecmisKitapIzin.mesaj);
  var darKitapIzin = await izinDenemesi(hekimDar, 'iy-tehlike');
  ok(!darKitapIzin.izinGecti, 'K-02: kapsam disi isyerinde hekim yukleyemiyor', darKitapIzin.mesaj);
  var oturumsuzOnce = xlsxCagrildi;
  if (Y.oturum()) { Y.oturumKapat(); }
  var oturumsuzKitap = await kitapDenemesi('iy-az');
  ok(xlsxCagrildi === oturumsuzOnce && /Oturum bulunamadı/.test(oturumsuzKitap.mesaj),
    'Oturum yoksa yukleme reddedilir', oturumsuzKitap.mesaj);

  /* 8) P0-B.2c: `erisimTalepleri` / `erisimKarar` servis on kapilari. */
  console.log('\n8) P0-B.2c: erisim talebi servis on kapilari (saglikKarar karar)');
  girisYap(yetkili);
  var servisTalep = ISG.saglikTakip.erisimTalepEt();
  ok(!!servisTalep && servisTalep.durum === 'bekliyor',
    'hazirlik: bekleyen erisim talebi var', servisTalep && servisTalep.id);
  var listeRedAktifler = [yonetici, uzmanA, dsp, yetkili, goruntuleyici];
  for (var sira = 0; sira < listeRedAktifler.length; sira += 1) {
    var aktor = listeRedAktifler[sira];
    girisYap(aktor);
    var bosListe = ISG.saglikTakip.erisimTalepleri();
    ok(Array.isArray(bosListe) && bosListe.length === 0,
      'K-02=A: ' + aktor.id + ' erisim talebi listesini goremiyor (bos liste)',
      Array.isArray(bosListe) ? String(bosListe.length) : 'dizi degil');
    var kararHata = hataMetni(function () { ISG.saglikTakip.erisimKarar(servisTalep.id, true); });
    ok(/yetkili işyeri hekimi/.test(kararHata),
      'K-02=A: ' + aktor.id + ' servis uzerinden erisim karari veremiyor', kararHata);
  }
  girisYap(hekim);
  ok(ISG.saglikTakip.erisimTalepleri().some(function (t) {
    return t && t.id === servisTalep.id && t.durum === 'bekliyor';
  }), 'K-02=A: retlerden sonra talep bekliyor ve hekim listede goruyor');
  var hekimServisKarar = ISG.saglikTakip.erisimKarar(servisTalep.id, false);
  ok(!!hekimServisKarar && hekimServisKarar.durum === 'reddedildi',
    'K-02=A: gecerli belgeli isyeri hekimi servisten karar verebiliyor',
    hekimServisKarar && hekimServisKarar.durum);
  girisYap(sistem);
  var sistemListeHata = hataMetni(function () { ISG.saglikTakip.erisimTalepleri(); });
  ok(/Sistem yöneticisi sağlık erişim taleplerini göremez/.test(sistemListeHata),
    'K-03: sistem yoneticisi servis listesinde reddediliyor', sistemListeHata);
  var sistemKararHata = hataMetni(function () { ISG.saglikTakip.erisimKarar(servisTalep.id, true); });
  ok(/Sistem yöneticisi sağlık erişim taleplerine karar veremez/.test(sistemKararHata),
    'K-03: sistem yoneticisi servis kararinda reddediliyor', sistemKararHata);
  girisYap(osgb);
  var osgbListe = ISG.saglikTakip.erisimTalepleri();
  var osgbKararHata = hataMetni(function () { ISG.saglikTakip.erisimKarar(servisTalep.id, true); });
  ok(Array.isArray(osgbListe) && osgbListe.length === 0 && /yetkili işyeri hekimi/.test(osgbKararHata),
    'K-03: OSGB muduru servis on kapilarinda reddediliyor', osgbKararHata);
  girisYap(yonetici);
  /* Denetim dizisi en yeni kaydi basa alir ve 400 kayitta kirpilir; bu yuzden
     olcut uzunluk degil en yeni kaydin kimligi. */
  var listeDenetimBas = ((D.al().denetim || [])[0] || {}).id || '';
  var servisBosListe = ISG.saglikTakip.erisimTalepleri();
  var listeDenetimSon = ((D.al().denetim || [])[0] || {}).id || '';
  ok(servisBosListe.length === 0 && listeDenetimSon === listeDenetimBas,
    'Liste on kapisi veri dondurmez ve ekran ciziminde depoyu degistirmez',
    listeDenetimBas + '->' + listeDenetimSon);
  hataMetni(function () { ISG.saglikTakip.erisimKarar(servisTalep.id, true); });
  var kararDenetim = (D.al().denetim || [])[0] || null;
  ok(!!kararDenetim && kararDenetim.tur === 'saglik-erisim' &&
    kararDenetim.kullaniciId === 'u-yon' &&
    kararDenetim.ozet === 'Sağlık erişim kararı yetkisiz istendi',
    'Yetkisiz servis karar denemesi denetim izine yazildi',
    JSON.stringify({ tur: kararDenetim && kararDenetim.tur, ozet: kararDenetim && kararDenetim.ozet }));

  /* 9) P0-B.2d: kalan uc yetki on kapisi tutarsizligi kapatildi.
     (a) `D.saglikErisimTalepleri()` depo sarmalayicisi `rol.yonetir` yerine
         `saglikKarar('karar')` sorar; talep sahibinin ad/e-postasini tasiyan
         listeyi ham depo cagrisinda da yalniz gecerli belgeli isyeri hekimi
         gorur. Cagri denetim kaydi yazmaz (ekran her cizimde cagirir).
     (b) Onay kuyrugu ekrani (sayfalar-rapor.js) saglik satirlarini
         `onaylayabilir && !sistem` yerine `saglikKarar('karar')` ile cizer.
     (c) `duzenlemeTalepEt` (saglik-takip.js) dogrudan duzenleme yetkisini
         `saglikKarar('duzenle')` ile sorar; talep sahibi kimligi oturumdan
         gelir, istemciden alinmaz. */
  console.log('\n9) P0-B.2d: yetki on kapi tutarliligi (depo liste / onay ekrani / duzenleme talebi)');
  girisYap(uzmanC);
  var p0dTalep = ISG.saglikTakip.erisimTalepEt();
  ok(!!p0dTalep && p0dTalep.durum === 'bekliyor' && p0dTalep.kullaniciId === 'u-uz-c',
    'P0-B.2d hazirlik: baska hesap adina bekleyen erisim talebi', p0dTalep && p0dTalep.id);
  girisYap(hekim);
  ok(ISG.depo.saglikErisimTalepleri().some(function (t) {
    return t && t.id === p0dTalep.id;
  }), 'P0-B.2d: gecerli belgeli isyeri hekimi ham depodan baska hesabin talebini goruyor');
  var p0dListeRed = [yonetici, uzmanA, uzmanAtamasiz, dsp, yetkili, goruntuleyici, hekimGecmis];
  p0dListeRed.forEach(function (aktor) {
    girisYap(aktor);
    var denetimBas = (((D.al().denetim || [])[0]) || {}).id || '';
    var liste = ISG.depo.saglikErisimTalepleri() || [];
    var denetimSon = (((D.al().denetim || [])[0]) || {}).id || '';
    ok(liste.every(function (t) { return !!t && t.kullaniciId === aktor.id; }) &&
      !liste.some(function (t) { return t.id === p0dTalep.id; }),
      'P0-B.2d: ' + aktor.id + ' ham depodan baskasinin talebini goremiyor',
      JSON.stringify(liste.map(function (t) { return t.kullaniciId; })));
    ok(denetimSon === denetimBas,
      'P0-B.2d: ' + aktor.id + ' liste cagrisi denetim kaydi yazmiyor (bulut kirletilmiyor)',
      denetimBas + '->' + denetimSon);
  });
  girisYap(osgb);
  var osgbDepoListe = ISG.depo.saglikErisimTalepleri() || [];
  ok(osgbDepoListe.every(function (t) { return !!t && t.kullaniciId === 'u-osgb'; }) &&
    !osgbDepoListe.some(function (t) { return t.id === p0dTalep.id; }),
    'P0-B.2d: OSGB muduru ham depodan yalniz kendi talebini goruyor',
    JSON.stringify(osgbDepoListe.map(function (t) { return t.kullaniciId; })));
  girisYap(sistem);
  ok((ISG.depo.saglikErisimTalepleri() || []).length === 0,
    'K-03: sistem yoneticisi ham depodan talep listesi alamiyor (bos donuyor)');

  /* (b) Onay kuyrugu ekrani: saglik satirlari tek karar noktasina bagli. */
  girisYap(hekim);
  pencere.location.hash = '#onaylar';
  ISG.uygulama.ciz();
  var onayBelge = pencere.document;
  ok(!!onayBelge.querySelector('#gorunum [data-islem="saglik-erisim-onay"]'),
    'P0-B.2d: onay ekraninda gecerli belgeli isyeri hekimi saglik erisim dugmesini goruyor');
  ok(String((onayBelge.getElementById('gorunum') || {}).textContent || '').indexOf('Sağlık verisi erişimi') >= 0,
    'P0-B.2d: onay ekraninda saglik erisim talebi satiri hekime basiliyor');
  [yonetici, uzmanA, dsp, yetkili, goruntuleyici, hekimGecmis].forEach(function (aktor) {
    girisYap(aktor);
    pencere.location.hash = '#onaylar';
    ISG.uygulama.ciz();
    var gorunum = onayBelge.getElementById('gorunum');
    var metin = String((gorunum && gorunum.textContent) || '');
    ok(!onayBelge.querySelector('[data-islem="saglik-erisim-onay"]') &&
      !onayBelge.querySelector('[data-islem="saglik-erisim-ret"]') &&
      metin.indexOf('Sağlık verisi erişimi') < 0,
      'P0-B.2d: ' + aktor.id + ' onay ekraninda saglik erisim satiri/dugmesi gormuyor',
      metin.slice(0, 60));
  });

  /* (c) duzenlemeTalepEt: on kapi `rol.yonetir` degil `saglikKarar('duzenle')`. */
  girisYap(hekim);
  var hekimDuzenleme = hataMetni(function () {
    ISG.saglikTakip.duzenlemeTalepEt({ id: 'sk-seed-iy-az', isyeriId: 'iy-az' });
  });
  ok(/doğrudan düzenleyebiliyorsunuz/.test(hekimDuzenleme),
    'P0-B.2d: gecerli belgeli isyeri hekimi duzenleme talebi acmiyor (dogrudan duzenler)', hekimDuzenleme);
  girisYap(yonetici);
  var yonDuzenleme = ISG.saglikTakip.duzenlemeTalepEt({ id: 'sk-seed-iy-az', isyeriId: 'iy-az' });
  ok(!!yonDuzenleme && yonDuzenleme.durum === 'bekliyor' && yonDuzenleme.kullaniciId === 'u-yon',
    'P0-B.2d: niteliksiz yonetici dogrudan duzenleyemez, talep olusturur',
    yonDuzenleme && (yonDuzenleme.kullaniciId + '/' + yonDuzenleme.durum));
  girisYap(uzmanA);
  var uzmanDuzenleme = hataMetni(function () {
    ISG.saglikTakip.duzenlemeTalepEt({ id: 'sk-uz-a', isyeriId: 'iy-az' });
  });
  ok(/doğrudan düzenleyebiliyorsunuz/.test(uzmanDuzenleme),
    'K-01=C: kapsam ici isgUzmani hedefli kayitta dogrudan duzenleme yetkilisi (talep yok)',
    uzmanDuzenleme);
  var uzmanHedefsizTalep = ISG.saglikTakip.duzenlemeTalepEt({ id: 'sk-yok' });
  ok(!!uzmanHedefsizTalep && uzmanHedefsizTalep.kullaniciId === 'u-uz-a',
    'K-01=C: hedefsiz kayitta saglikKarar fail-closed, talep olusur',
    uzmanHedefsizTalep && uzmanHedefsizTalep.kullaniciId);
  girisYap(dsp);
  var dspDuzenleme = ISG.saglikTakip.duzenlemeTalepEt({ kullaniciId: 'u-hekim', isyeriId: 'iy-az' });
  ok(!!dspDuzenleme && dspDuzenleme.kullaniciId === 'u-dsp',
    'P0-B.2d: talep sahibi kimligi oturumdan gelir (istemci alani yok sayilir)',
    dspDuzenleme && dspDuzenleme.kullaniciId);
  girisYap(hekimGecmis);
  var gecmisDuzenleme = ISG.saglikTakip.duzenlemeTalepEt({ isyeriId: 'iy-az' });
  ok(!!gecmisDuzenleme && gecmisDuzenleme.kullaniciId === 'u-hekim-gecmis',
    'K-02=A: suresi gecmis belgeli hekim dogrudan duzenleyemez, talep olusturur',
    gecmisDuzenleme && gecmisDuzenleme.kullaniciId);
  girisYap(sistem);
  var sistemDuzenleme = hataMetni(function () {
    ISG.saglikTakip.duzenlemeTalepEt({ isyeriId: 'iy-az' });
  });
  ok(/Sistem yöneticisi sağlık verilerini değiştiremez/.test(sistemDuzenleme),
    'K-03: sistem yoneticisi saglik duzenleme talebi acamaz', sistemDuzenleme);


  console.log('\nP0-B.2 SAGLIK KARARI: ' + gecen + ' PASS / ' + kalan + ' FAIL');
  pencere.close();
  process.exit(process.exitCode || 0);
})();






