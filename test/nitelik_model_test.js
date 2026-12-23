/* ISG Takip Merkezi — P0-B.1: Hekim / DSP / Uzman nitelik modeli testi.
   Uygulamanın kendi arayüzü (index.html + assets/js/*.js) jsdom içinde
   çalıştırılır; üretim kodu test için değiştirilmez.
   Kapsam: kanonik nitelik değerleri ('' | 'isgUzmani' | 'isyeriHekimi' | 'dsp'),
   geçersiz değer reddi (throw), `undefined` → mevcut değerin korunması, eski
   kayıtta (alan yokken) hatasız okuma → '', oturum() / kullaniciOzet() /
   isyeriUzmanGorunumu() taşıması ve kullanıcı formu davranışı.
   Çalıştırma: node test/nitelik_model_test.js */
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

/* 1) ESKİ KAYIT UYUMU: nitelik alanı hiç yokken yazılmış veri ile açılış.
   Veri, uygulamanın gerçek açılış yolu olan localStorage'dan okunur. */
const ESKI_VERI = {
  anaHat: 'test',
  ayarlar: { kurum: 'Test Kurumu' },
  isyerleri: [{ id: 'isyeri-A', ad: 'A Tesisi', kod: 'A', aktivite: 'Üretim', tehlikeSinifi: 'Tehlikeli', calisan: 10, adres: '', telefon: '', 'e-posta': '', aktiv: true }],
  kullanicilar: [
    { id: 'u-eski', adSoyad: 'Eski Kayit', eposta: 'eski@site.local', sifre: 'Test1234', rol: 'yetkili',
      gorev: 'Uzman', uzmanSinifi: 'a sinifi', kurumId: '', isyerleri: ['isyeri-A'], tumIsyerleri: false, aktif: true },
    { id: 'u-eskikod', adSoyad: 'Eski Kod', eposta: 'eskikod@site.local', sifre: 'Test1234', rol: 'goruntuleyici',
      nitelik: 'hekim', hekimBelge: 'Kalmamali', isyerleri: ['isyeri-A'], aktif: true },
    { id: 'u-bozuk', adSoyad: 'Bozuk Kayit', eposta: 'bozuk@site.local', sifre: 'Test1234', rol: 'goruntuleyici',
      nitelik: 'doktor', hekimBelge: 'Kalmamali', belgeBitis: '2026-02-31', isyerleri: ['isyeri-A'], aktif: true }
  ],
  personel: [],
  denetim: []
};
pencere.localStorage.setItem('isgtakip.v4', JSON.stringify(ESKI_VERI));

if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const D = ISG.depo;
const Y = ISG.yetki;
const belge = pencere.document;
const form = belge.getElementById('kullaniciForm');

const eski = D.kullaniciBul('u-eski');
ok(!!eski, '1) eski kayit acilista okunabildi (uygulama hatasiz yuklendi)');
ok(!!eski && eski.nitelik === '', '1) alan yokken nitelik bos ("") olarak okunur', eski && String(eski.nitelik));
ok(!!eski && eski.hekimBelge === '' && eski.dspBelge === '' && eski.belgeBitis === '',
  '1) eski kayitta belge alanlari bos tamamlanir');
ok(!!eski && eski.uzmanSinifi === 'A', '1) eski kayitta uzman sinifi normalizasyonu korunur', eski && eski.uzmanSinifi);
const eskiKod = D.kullaniciBul('u-eskikod');
ok(!!eskiKod && eskiKod.nitelik === '' && eskiKod.hekimBelge === '',
  '1) eski/gecersiz nitelik kodu ("hekim") gocte bosaltilir, belgesi temizlenir',
  eskiKod ? JSON.stringify({ n: eskiKod.nitelik, h: eskiKod.hekimBelge }) : 'kayit yok');
const bozuk = D.kullaniciBul('u-bozuk');
ok(!!bozuk && bozuk.nitelik === '', '1) taninmayan nitelik ("doktor") gocte bosaltilir', bozuk && bozuk.nitelik);
ok(!!bozuk && bozuk.hekimBelge === '' && bozuk.belgeBitis === '',
  '1) nitelige uymayan belge ve gecersiz tarih gocte temizlenir',
  bozuk ? JSON.stringify({ hekimBelge: bozuk.hekimBelge, belgeBitis: bozuk.belgeBitis }) : 'kayit yok');

/* 2) YARDIMCI FONKSİYONLAR: kanonik degerler + normalize + ad. */
const KANONIK = ['', 'isgUzmani', 'isyeriHekimi', 'dsp'];
ok(KANONIK.every((kod) => ISG.nitelikKodu(kod) === kod),
  '2) izinli 4 kanonik deger aynen korunur', KANONIK.map((k) => ISG.nitelikKodu(k)).join(','));
ok(ISG.nitelikKodu(' ISGUZMANI ') === 'isgUzmani' && ISG.nitelikKodu('İSG Uzmanı') === 'isgUzmani' &&
  ISG.nitelikKodu('İşyeri Hekimi') === 'isyeriHekimi' && ISG.nitelikKodu('  Dsp ') === 'dsp' &&
  ISG.nitelikKodu('Diğer Sağlık Personeli') === 'dsp',
  '2) nitelikKodu harf/bosluk ve gorunen adi tek koda indirir');
ok(ISG.nitelikKodu('doktor') === '' && ISG.nitelikKodu('hekim') === '' && ISG.nitelikKodu('uzman') === '' &&
  ISG.nitelikKodu(null) === '' && ISG.nitelikKodu(undefined) === '' && ISG.nitelikKodu('   ') === '',
  '2) taninmayan/bos nitelik bos koda duser');
ok(ISG.nitelikAdi('isgUzmani') === 'İSG Uzmanı' && ISG.nitelikAdi('isyeriHekimi') === 'İşyeri Hekimi' &&
  ISG.nitelikAdi('dsp') === 'Diğer Sağlık Personeli' && ISG.nitelikAdi('') === 'Belirtilmedi',
  '2) nitelikAdi kanonik kodun gorunen adini dondurur', ISG.nitelikAdi('dsp'));
ok(ISG.belgeBitisGecerliMi('') === true && ISG.belgeBitisGecerliMi('2027-03-31') === true &&
  ISG.belgeBitisGecerliMi('31-03-2027') === false && ISG.belgeBitisGecerliMi('2026-02-31') === false,
  '2) belgeBitisGecerliMi bos/ISO gecerli, bozuk bicim ve takvim disi tarih gecersiz');

/* 3) DEPO KATMANI: oturumlu yonetici ile kullaniciKaydet. */
const yonetici = ISG.YONETICI_HESAP()[0];
yonetici.tumIsyerleri = true;
const baslangic = ISG.BOS_VERI();
baslangic.anaHat = 'test';
baslangic.ayarlar.kurum = 'Test Kurumu';
baslangic.isyerleri = [
  { id: 'isyeri-A', ad: 'A Tesisi', kod: 'A', aktivite: 'Üretim', tehlikeSinifi: 'Tehlikeli', calisan: 10,
    adres: '', telefon: '', 'e-posta': '', aktiv: true,
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-model', aktif: true, baslangic: '2026-01-01' }] }
];
/* Eski bicimli (nitelik alani olmayan) hesap arayuz testi icin listede kalir. */
const eskiHesap = {
  id: 'u-eski2', adSoyad: 'Eski Kullanici', eposta: 'eski2@site.local', sifre: 'Test1234',
  rol: 'goruntuleyici', gorev: '', kurumId: '', isyerleri: ['isyeri-A'], tumIsyerleri: false, aktif: true
};
const modelUzman = {
  id: 'u-model', adSoyad: 'Model Uzman', eposta: 'model@site.local', sifre: 'Test1234',
  rol: 'yetkili', gorev: '', kurumId: '', uzmanSinifi: 'A', nitelik: 'isgUzmani',
  isyerleri: ['isyeri-A'], tumIsyerleri: false, aktif: true
};
baslangic.kullanicilar = [yonetici, eskiHesap, modelUzman];
baslangic.denetim = [];
D.geriYukle(baslangic);
pencere.location.hash = '#ekip';
const oturum = Y.oturumAc(yonetici);
if (!oturum) {
  console.error('FAIL: yonetici oturumu acilamadi, test devam edemiyor');
  process.exit(1);
}
ISG.uygulama.girisSonrasi();

let sayac = 0;
function yeniKayit(ek) {
  sayac += 1;
  return Object.assign({
    id: '', adSoyad: 'Nitelik Kisi ' + sayac, eposta: 'nitelik' + sayac + '@site.local',
    sifre: 'Test1234', rol: 'yetkili', uzmanSinifi: 'A', kurumId: '',
    isyerleri: ['isyeri-A'], tumIsyerleri: false, aktif: true
  }, ek || {});
}

const hekim = D.kullaniciKaydet(yeniKayit({
  nitelik: 'isyeriHekimi', hekimBelge: 'HK-1234', belgeBitis: '2027-03-31'
}));
const hekimKayit = D.kullaniciBul(hekim.id);
ok(hekimKayit.nitelik === 'isyeriHekimi', '3) gecerli nitelik (isyeriHekimi) kayda yazildi', hekimKayit.nitelik);
ok(hekimKayit.hekimBelge === 'HK-1234' && hekimKayit.dspBelge === '',
  '3) hekim belgesi saklandi, DSP belgesi bos',
  JSON.stringify(hekimKayit.hekimBelge + '/' + hekimKayit.dspBelge));
ok(hekimKayit.belgeBitis === '2027-03-31', '3) belgeBitis gecerli ISO tarih kaydedildi', hekimKayit.belgeBitis);

const uzmanKayit = D.kullaniciKaydet(yeniKayit({ nitelik: 'isgUzmani' }));
ok(D.kullaniciBul(uzmanKayit.id).nitelik === 'isgUzmani', '3) gecerli nitelik (isgUzmani) kayda yazildi');
const dspKayit = D.kullaniciKaydet(yeniKayit({ nitelik: 'dsp', dspBelge: 'DSP-5' }));
ok(D.kullaniciBul(dspKayit.id).nitelik === 'dsp' && D.kullaniciBul(dspKayit.id).dspBelge === 'DSP-5',
  '3) gecerli nitelik (dsp) kayda yazildi');
const bosKayit = D.kullaniciKaydet(yeniKayit({ nitelik: '' }));
ok(D.kullaniciBul(bosKayit.id).nitelik === '', '3) bos nitelik (secilmedi) kayda yazildi');

const buyukHarf = D.kullaniciKaydet(yeniKayit({ nitelik: ' İŞYERİ HEKİMİ ', hekimBelge: ' x ' }));
ok(D.kullaniciBul(buyukHarf.id).nitelik === 'isyeriHekimi',
  '3) " İŞYERİ HEKİMİ " tek koda (isyeriHekimi) normalize edildi', D.kullaniciBul(buyukHarf.id).nitelik);
ok(D.kullaniciBul(buyukHarf.id).hekimBelge === 'x', '3) belge metni kirpildi');

/* Gecersiz deger reddi (throw) — sessiz bosaltma yok. */
const oncekiSayi = D.al().kullanicilar.length;
const gecersizNitelik = hataMetni(function () {
  D.kullaniciKaydet(yeniKayit({ nitelik: 'doktor' }));
});
ok(/Nitelik İSG Uzmanı, İşyeri Hekimi/.test(gecersizNitelik),
  '3) gecersiz nitelik REDDEDILDI (sessizce bosaltilmadi)', gecersizNitelik);
const eskiKodHatasi = hataMetni(function () {
  D.kullaniciKaydet(yeniKayit({ nitelik: 'hekim' }));
});
ok(/Nitelik İSG Uzmanı, İşyeri Hekimi/.test(eskiKodHatasi), '3) eski kod ("hekim") da reddedilir', eskiKodHatasi);
ok(D.al().kullanicilar.length === oncekiSayi, '3) reddedilen kayit olusmadi',
  String(D.al().kullanicilar.length));

/* `undefined` → mevcut deger korunur (kismi guncelleme). */
const kismiKayit = Object.assign({}, D.kullaniciBul(hekim.id));
delete kismiKayit.nitelik;
delete kismiKayit.hekimBelge;
delete kismiKayit.dspBelge;
delete kismiKayit.belgeBitis;
kismiKayit.adSoyad = 'Kismi Guncelleme';
D.kullaniciKaydet(kismiKayit);
const kismiSonra = D.kullaniciBul(hekim.id);
ok(kismiSonra.adSoyad === 'Kismi Guncelleme' && kismiSonra.nitelik === 'isyeriHekimi' &&
  kismiSonra.hekimBelge === 'HK-1234' && kismiSonra.belgeBitis === '2027-03-31',
  '3) alanlar undefined gonderilince mevcut nitelik/belge/tarih korunur',
  JSON.stringify({ nitelik: kismiSonra.nitelik, hekimBelge: kismiSonra.hekimBelge, belgeBitis: kismiSonra.belgeBitis }));

/* Nitelik degisince oteki belge temizlenir. P0-B.2 (P0-B.1 acik karar #1):
   belgeBitis yalniz Isyeri Hekimi ve DSP niteliginde saklanir; nitelik bos
   ya da isgUzmani olunca tarih de TEMIZLENIR (fail-closed). */
D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), { nitelik: 'dsp', dspBelge: 'DSP-9' }));
const dspSonra = D.kullaniciBul(hekim.id);
ok(dspSonra.nitelik === 'dsp' && dspSonra.dspBelge === 'DSP-9' && dspSonra.hekimBelge === '' &&
  dspSonra.belgeBitis === '2027-03-31',
  '3) nitelik isyeriHekimi→dsp: hekim belgesi temizlendi, DSP belgesi ve bitis tarihi korundu',
  JSON.stringify({ hekimBelge: dspSonra.hekimBelge, dspBelge: dspSonra.dspBelge, b: dspSonra.belgeBitis }));

/* belgeBitis bicim kurallari (nitelik dsp: tarih saklanabilir). */
const bicimHatasi = hataMetni(function () {
  D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), { belgeBitis: '31-03-2027' }));
});
ok(/Belge bitiş tarihi YYYY-AA-GG/.test(bicimHatasi), '3) gecersiz tarih bicimi REDDEDILDI', bicimHatasi);
const takvimHatasi = hataMetni(function () {
  D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), { belgeBitis: '2026-02-31' }));
});
ok(/Belge bitiş tarihi YYYY-AA-GG/.test(takvimHatasi), '3) takvimde olmayan tarih REDDEDILDI', takvimHatasi);
ok(D.kullaniciBul(hekim.id).belgeBitis === '2027-03-31',
  '3) reddedilen tarih mevcut degeri bozmadi', D.kullaniciBul(hekim.id).belgeBitis);
const bosTarih = hataMetni(function () {
  D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), { belgeBitis: '' }));
});
ok(bosTarih === '' && D.kullaniciBul(hekim.id).belgeBitis === '', '3) bos belgeBitis gecerli (temizlenir)', bosTarih);

/* isgUzmani: iki belge ve bitis tarihi temizlenir. */
D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), {
  nitelik: 'dsp', dspBelge: 'DSP-9', belgeBitis: '2027-03-31'
}));
D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), { nitelik: 'isgUzmani', hekimBelge: 'Sizmamali' }));
const uzmanSonra = D.kullaniciBul(hekim.id);
ok(uzmanSonra.nitelik === 'isgUzmani' && uzmanSonra.hekimBelge === '' && uzmanSonra.dspBelge === '' &&
  uzmanSonra.belgeBitis === '',
  '3) nitelik isgUzmani: iki belge ve belgeBitis temizlendi',
  JSON.stringify({ h: uzmanSonra.hekimBelge, d: uzmanSonra.dspBelge, b: uzmanSonra.belgeBitis }));

/* Nitelik bosaltilinca belgeler ve bitis tarihi temizlenir. */
D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), {
  nitelik: 'isyeriHekimi', hekimBelge: 'HK-1234', belgeBitis: '2027-03-31'
}));
D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), { nitelik: '' }));
const bosSonra = D.kullaniciBul(hekim.id);
ok(bosSonra.nitelik === '' && bosSonra.hekimBelge === '' && bosSonra.dspBelge === '' &&
  bosSonra.belgeBitis === '',
  '3) nitelik bosaltilinca belgeler ve belgeBitis temizlenir',
  JSON.stringify({ nitelik: bosSonra.nitelik, belgeBitis: bosSonra.belgeBitis }));

/* Uzman sinifi kurali geriye donuk uyumlulugu korunur. */
const sinifHatasi = hataMetni(function () {
  D.kullaniciKaydet(yeniKayit({ uzmanSinifi: 'D' }));
});
ok(/A, B ya da C/.test(sinifHatasi), '3) uzmanSinifi kurali aynen korunuyor', sinifHatasi);

/* 4) oturum() TASIMA */
D.kullaniciKaydet(Object.assign({}, D.kullaniciBul(hekim.id), {
  nitelik: 'isyeriHekimi', hekimBelge: 'HK-77', dspBelge: '', belgeBitis: '2030-06-30'
}));
const oHekim = Y.oturumAc(D.kullaniciBul(hekim.id));
ok(!!oHekim && oHekim.nitelik === 'isyeriHekimi' && oHekim.hekimBelge === 'HK-77' &&
  oHekim.dspBelge === '' && oHekim.belgeBitis === '2030-06-30',
  '4) oturum() nitelik ve belge alanlarini tasir',
  oHekim ? JSON.stringify({ n: oHekim.nitelik, h: oHekim.hekimBelge, d: oHekim.dspBelge, b: oHekim.belgeBitis }) : 'oturum yok');
ok(!!oHekim && oHekim.uzmanSinifi === 'A', '4) oturum() mevcut uzmanSinifi alanini korur');

const oEski = Y.oturumAc(D.kullaniciBul('u-eski2'));
ok(!!oEski && oEski.nitelik === '' && oEski.hekimBelge === '' && oEski.dspBelge === '' && oEski.belgeBitis === '',
  '4) eski kayitta oturum() bos nitelik/belge dondurur (hata vermez)',
  oEski ? JSON.stringify({ n: oEski.nitelik, h: oEski.hekimBelge, b: oEski.belgeBitis }) : 'oturum yok');

/* Fail-closed: niteligi tutmayan belge oturuma cikmaz (bozuk/eski kayit). */
const anomali = Object.assign({}, D.kullaniciBul(hekim.id), {
  id: 'u-anomali', eposta: 'anomali@site.local', nitelik: 'isgUzmani',
  hekimBelge: 'Sizmamali', dspBelge: 'Sizmamali'
});
D.al().kullanicilar.push(anomali);
const oAnomali = Y.oturumAc(anomali);
ok(!!oAnomali && oAnomali.nitelik === 'isgUzmani' && oAnomali.hekimBelge === '' && oAnomali.dspBelge === '',
  '4) oturum() nitelige uymayan belgeyi disa tasimaz (fail-closed)',
  oAnomali ? JSON.stringify({ h: oAnomali.hekimBelge, d: oAnomali.dspBelge }) : 'oturum yok');
const hamListe = D.al().kullanicilar;
hamListe.splice(hamListe.indexOf(anomali), 1);

/* kullaniciOzet(): yonetim listesinde nitelik tasinir, belge/parola tasinmaz. */
Y.oturumAc(yonetici);
const ozetler = Y.yonetimVerisi().kullanicilar || [];
const ozetModel = ozetler.filter((k) => k.id === 'u-model')[0];
const ozetHekim = ozetler.filter((k) => k.id === hekim.id)[0];
ok(!!ozetModel && ozetModel.nitelik === 'isgUzmani', '4) kullaniciOzet() nitelik alanini tasir',
  ozetModel ? String(ozetModel.nitelik) : 'ozet yok');
ok(!!ozetHekim && ozetHekim.nitelik === 'isyeriHekimi', '4) kullaniciOzet() guncel niteligi tasir',
  ozetHekim ? String(ozetHekim.nitelik) : 'ozet yok');
ok(!!ozetHekim && !Object.prototype.hasOwnProperty.call(ozetHekim, 'hekimBelge') &&
  !Object.prototype.hasOwnProperty.call(ozetHekim, 'sifre'),
  '4) kullaniciOzet() belge/parola alanlarini ozete tasimaz');

/* isyeriUzmanGorunumu(): isyeri uzman gorunumunde nitelik tasinir. */
const gorunumUzman = Y.isyeriUzmanGorunumu('isyeri-A');
ok(gorunumUzman.length === 1 && gorunumUzman[0].kullaniciId === 'u-model' &&
  gorunumUzman[0].nitelik === 'isgUzmani' && gorunumUzman[0].nitelikAdi === 'İSG Uzmanı',
  '4) isyeriUzmanGorunumu() nitelik ve gorunen adi tasir', JSON.stringify(gorunumUzman));

/* 5) ARAYÜZ: kullanici formunda nitelik alani + kosullu belge alanlari */
const alan = (ad) => form.elements[ad];
const deger = (ad) => String((alan(ad) || {}).value || '');
const sarmal = (id) => belge.getElementById(id);
const nitelikSecenekleri = Array.prototype.map.call(alan('nitelik').options,
  (o) => o.value + '=' + String(o.textContent || '').trim());
ok(nitelikSecenekleri.join('|') ===
  '=Seçilmedi|isgUzmani=İSG Uzmanı|isyeriHekimi=İşyeri Hekimi|dsp=Diğer Sağlık Personeli',
  '5) nitelik select secenekleri kanonik kodlarla tanimli', nitelikSecenekleri.join('|'));
ok(!!belge.querySelector('label[for="kullaniciNitelik"]') &&
  !!belge.getElementById('kullaniciNitelikIpucu') &&
  alan('nitelik').getAttribute('aria-describedby') === 'kullaniciNitelikIpucu',
  '5) nitelik alani erisilebilir etiket ve aria-describedby ile bagli');
function tikla(islem, id) {
  const secici = '[data-islem="' + islem + '"]' + (id ? '[data-id="' + id + '"]' : '');
  const dugme = belge.querySelector(secici);
  if (!dugme) { ok(false, islem + ' dugmesi arayuzde'); return false; }
  dugme.click();
  return true;
}
function kaydet() {
  form.dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
}
function isyeriIsaretle() {
  const kutu = belge.querySelector('#kullaniciIsyerleri .kullanici-isyeri[value="isyeri-A"]');
  if (kutu) { kutu.checked = true; kutu.dispatchEvent(new pencere.Event('change', { bubbles: true })); }
  return !!kutu;
}
function nitelikSec(kod) {
  alan('nitelik').value = kod;
  alan('nitelik').dispatchEvent(new pencere.Event('change', { bubbles: true }));
}
function uyariMetni() {
  const u = belge.getElementById('kullaniciUyari');
  return (!u || u.hidden) ? '' : String(u.textContent).trim();
}
function kapat() {
  const d = belge.querySelector('#kullaniciDiyalog [data-kapat]');
  if (d) { d.click(); }
}

ISG.uygulama.ciz();
ok(tikla('kullanici-yeni'), '5) "Yeni kullanici" dugmesiyle diyalog aciliyor');
ok(sarmal('kullaniciBelgeAlanlari').hidden === true && alan('hekimBelge').disabled === true &&
  alan('dspBelge').disabled === true && alan('belgeBitis').disabled === true,
  '5) nitelik bosken belge alanlari gizli ve pasif');
nitelikSec('isyeriHekimi');
ok(sarmal('kullaniciBelgeAlanlari').hidden === false &&
  sarmal('kullaniciHekimBelgeAlani').hidden === false && alan('hekimBelge').disabled === false &&
  sarmal('kullaniciDspBelgeAlani').hidden === true && alan('dspBelge').disabled === true &&
  alan('belgeBitis').disabled === false,
  '5) nitelik isyeriHekimi: yalniz hekim belgesi + bitis tarihi acilir (DSP gizli ve pasif)');

alan('adSoyad').value = 'Hekim Kisi';
alan('eposta').value = 'hekim.ui@site.local';
alan('rol').value = 'yetkili';
alan('uzmanSinifi').value = 'A';
alan('sifre').value = 'Test1234';
alan('hekimBelge').value = 'HK-UI-1';
alan('belgeBitis').value = '2028-01-31';
isyeriIsaretle();
kaydet();
const uiHekim = D.kullaniciEpostaBul('hekim.ui@site.local');
ok(!!uiHekim && uiHekim.nitelik === 'isyeriHekimi' && uiHekim.hekimBelge === 'HK-UI-1' &&
  uiHekim.dspBelge === '' && uiHekim.belgeBitis === '2028-01-31',
  '5) form uzerinden isyeriHekimi + belge + bitis tarihi kaydedildi',
  uiHekim ? JSON.stringify({ n: uiHekim.nitelik, h: uiHekim.hekimBelge, d: uiHekim.dspBelge, b: uiHekim.belgeBitis })
    : 'kayit yok | ' + uyariMetni());

/* 5b) Gecersiz bitis tarihi: bicim denetimi metin girdisiyle sinanir. */
tikla('kullanici-yeni');
alan('adSoyad').value = 'Tarih Hatali';
alan('eposta').value = 'tarih.hatali@site.local';
alan('rol').value = 'yetkili';
alan('uzmanSinifi').value = 'A';
alan('sifre').value = 'Test1234';
nitelikSec('isyeriHekimi');
alan('belgeBitis').type = 'text';
alan('belgeBitis').value = '31-12-2027';
isyeriIsaretle();
kaydet();
ok(!D.kullaniciEpostaBul('tarih.hatali@site.local'), '5b) gecersiz bitis tarihiyle kayit REDDEDILDI');
ok(/Belge bitiş tarihi/.test(uyariMetni()), '5b) red nedeni kullaniciya gosterildi', uyariMetni());
ok(alan('belgeBitis').getAttribute('aria-invalid') === 'true', '5b) hatali alan aria-invalid ile isaretlendi');
alan('belgeBitis').value = '2027-12-31';
alan('belgeBitis').dispatchEvent(new pencere.Event('input', { bubbles: true }));
ok(alan('belgeBitis').getAttribute('aria-invalid') !== 'true',
  '5b) alan duzeltilince aria-invalid kaldirildi (yazarken hata duyurulmaz)');
kaydet();
const tarihli = D.kullaniciEpostaBul('tarih.hatali@site.local');
ok(!!tarihli && tarihli.belgeBitis === '2027-12-31' && tarihli.nitelik === 'isyeriHekimi',
  '5b) duzeltilen tarihle kayit tamamlandi', uyariMetni());

/* 5c) Duzenleme: nitelik isyeriHekimi→dsp belgeyi temizler. */
ISG.uygulama.ciz();
tikla('kullanici-duzenle', uiHekim && uiHekim.id);
ok(deger('nitelik') === 'isyeriHekimi' && deger('hekimBelge') === 'HK-UI-1' &&
  deger('belgeBitis') === '2028-01-31' && sarmal('kullaniciHekimBelgeAlani').hidden === false &&
  sarmal('kullaniciDspBelgeAlani').hidden === true,
  '5c) duzenlemede mevcut nitelik ve belgeler forma yuklendi',
  JSON.stringify({ n: deger('nitelik'), h: deger('hekimBelge'), b: deger('belgeBitis') }));
nitelikSec('dsp');
ok(alan('hekimBelge').disabled === true && alan('dspBelge').disabled === false &&
  sarmal('kullaniciDspBelgeAlani').hidden === false,
  '5c) nitelik dsp secilince hekim belgesi pasiflesir, DSP alani acilir');
alan('dspBelge').value = 'DSP-UI-2';
kaydet();
const uiDsp = D.kullaniciEpostaBul('hekim.ui@site.local');
ok(!!uiDsp && uiDsp.nitelik === 'dsp' && uiDsp.dspBelge === 'DSP-UI-2' && uiDsp.hekimBelge === '',
  '5c) form uzerinden nitelik dsp: hekim belgesi temizlendi',
  uiDsp ? JSON.stringify({ n: uiDsp.nitelik, h: uiDsp.hekimBelge, d: uiDsp.dspBelge }) : uyariMetni());

/* 5d) Duzenleme: nitelik isgUzmani → belge alanlari kapanir, belgeler temizlenir. */
ISG.uygulama.ciz();
tikla('kullanici-duzenle', uiDsp && uiDsp.id);
nitelikSec('isgUzmani');
ok(sarmal('kullaniciBelgeAlanlari').hidden === true && alan('dspBelge').disabled === true &&
  alan('belgeBitis').disabled === true,
  '5d) nitelik isgUzmani: belge alanlari gizli ve pasif');
kaydet();
const uiUzman = D.kullaniciEpostaBul('hekim.ui@site.local');
ok(!!uiUzman && uiUzman.nitelik === 'isgUzmani' && uiUzman.dspBelge === '' && uiUzman.hekimBelge === '',
  '5d) form uzerinden nitelik isgUzmani: belgeler temizlendi', uyariMetni());

/* 5e) Sifre modu: nitelik/belge alanlari kilitlidir, kayit korunur. */
ISG.uygulama.ciz();
tikla('kullanici-sifre', uiUzman && uiUzman.id);
ok(alan('nitelik').disabled === true, '5e) sifre modunda nitelik alani pasif');
alan('sifre').value = 'YeniSifre9';
kaydet();
const sifreli = D.kullaniciEpostaBul('hekim.ui@site.local');
ok(!!sifreli && sifreli.sifre === 'YeniSifre9' && sifreli.nitelik === 'isgUzmani' &&
  sifreli.hekimBelge === '' && sifreli.dspBelge === '',
  '5e) sifre modu nitelik ve belgeleri korudu',
  sifreli ? JSON.stringify({ n: sifreli.nitelik, h: sifreli.hekimBelge, d: sifreli.dspBelge }) : uyariMetni());

/* 5f) Eski bicimli kayit (alanlar yokken) duzenlemede hatasiz acilir. */
ISG.uygulama.ciz();
tikla('kullanici-duzenle', 'u-eski2');
ok(deger('nitelik') === '' && sarmal('kullaniciBelgeAlanlari').hidden === true &&
  deger('hekimBelge') === '' && deger('dspBelge') === '' && deger('belgeBitis') === '',
  '5f) eski kayit duzenlemede hatasiz acilir, nitelik bos gorunur', uyariMetni());
kapat();

console.log('\nP0-B.1 NITELIK MODELI: ' + gecen + ' PASS / ' + kalan + ' FAIL');
pencere.close();
process.exit(process.exitCode || 0);
