/* ISG Takip Merkezi — OP-SEC-04 FAZ 2 / F2-10: onay kararlarinda isyeri
   kimligi fail-closed dogrulamasi.

   Kapatilan davranis (assets/js/yetki.js):
     · izin('onayla' | 'talepKarar', isyeriId): kimlik bosken `rol.onaylar`
       icin `true`, diger roller icin `onaylayiciMi()` donuyordu (fail-open).
     · onayYetkisi(talep): `talep.isyeriId` bosken `rol.onaylar` icin kosulsuz
       `true` donuyordu.

   Yeni kural: iki giris noktasi ortak `gecerliIsyeriId()` kapisindan gecer.
   Kimlik bos metin / null / undefined / yalniz bosluk / metin-disi ise karar
   YOKTUR. Kapsam, rol ve kendi islemini onaylama yasagi kapidan SONRA eskisi
   gibi calisir; String() donusumuyle dizi/nesne kimlik dogrulamasi uretmez.

   Uretimin kendi modulleri (index.html + assets/js/*.js) jsdom icinde yuklenir;
   test icin uretim kodu degistirilmez. Sentetik veri kullanilir.

   Calistirma: node test/opsec04_f2_10_test.js */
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
function ok(kosul, ad, deger) {
  if (kosul) { gecen += 1; } else { kalan += 1; }
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad +
    (deger !== undefined && deger !== '' ? ' [' + deger + ']' : ''));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}
function hataMetni(fn) {
  try { fn(); } catch (hata) { return (hata && hata.message) || String(hata); }
  return '';
}

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, (eslesme, yol) => {
  ISG_SCRIPTLER.push(yol);
  return eslesme;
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
pencere.fetch = () => Promise.reject(new TypeError('test: ag kapali'));
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const D = ISG.depo;
const Y = ISG.yetki;

/* ---------- Sentetik kurulum ----------
   Iki kurum, iki isyeri, alti hesap. Gercek kisi/kurum adi kullanilmaz.
     onay-a (k1, cokTehlikeli): gorevlendirilmis ua (A sinifi) + ub (B sinifi)
       → onaylayanIdler = ['ua']; ub'nin degisiklikleri talebe donusur.
     onay-b (k2, cokTehlikeli): gorevlendirilmis ua2 (A sinifi)
       → onaylayanIdler = ['ua2'].
   u-yon: sinirli yonetici (yalniz k1/onay-a kapsaminda).
   u-sis: sistem yoneticisi (tum var olan isyerleri kapsar).
   u-gor: goruntuleyici (hicbir kosulda karar veremez). */
const hesap = (id, adSoyad, rol, ek) => Object.assign({
  id: id, adSoyad: adSoyad, eposta: id + '@test.local', sifre: 'p1', rol: rol,
  uzmanSinifi: '', kurumId: '', isyerleri: [], tumIsyerleri: false,
  aktif: true, ilkKurulum: false
}, ek || {});

const fikstur = ISG.BOS_VERI();
fikstur.kurumlar = [{ id: 'k1', ad: 'Kurum 1' }, { id: 'k2', ad: 'Kurum 2' }];
fikstur.ayarlar.onayModeli = '';
fikstur.isyerleri = [
  {
    id: 'onay-a', ad: 'Onay Isyeri A', kurumId: 'k1', tehlikeSinifi: 'cokTehlikeli',
    calisanSayisi: 30, onayYetkilisiId: '',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'ua', aktif: true }, { kullaniciId: 'ub', aktif: true }]
  },
  {
    id: 'onay-b', ad: 'Onay Isyeri B', kurumId: 'k2', tehlikeSinifi: 'cokTehlikeli',
    calisanSayisi: 25, onayYetkilisiId: '',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'ua2', aktif: true }]
  }
];
fikstur.kullanicilar = [
  hesap('ua', 'Uzman A', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k1', isyerleri: ['onay-a'] }),
  hesap('ub', 'Uzman B', 'yetkili', { uzmanSinifi: 'B', kurumId: 'k1', isyerleri: ['onay-a'] }),
  hesap('ua2', 'Uzman A2', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k2', isyerleri: ['onay-b'] }),
  hesap('u-yon', 'Sinirli Yonetici', 'yonetici', { kurumId: 'k1', isyerleri: ['onay-a'] }),
  hesap('u-sis', 'Sistem Yoneticisi', 'sistemYoneticisi', {}),
  hesap('u-gor', 'Goruntuleyici', 'goruntuleyici', { kurumId: 'k1', isyerleri: ['onay-a'] })
];
D.yukle(JSON.parse(JSON.stringify(fikstur)));
D.kaydet();

/* ---------- Yardimcilar ---------- */
function oturum(kullaniciId) {
  Y.oturumKapat();
  Y.oturumAc(D.kullaniciBul(kullaniciId));
}
function personelVar(adSoyad) {
  return (D.al().personel || []).some((kayit) => kayit.adSoyad === adSoyad);
}
function talepDurumu(id) {
  const talep = D.talepBul(id);
  return talep ? talep.durum : 'yok';
}
let sicil = 0;
function talepAc(isyeriId, adSoyad) {
  sicil += 1;
  return D.personelKaydet({
    id: '', isyeriId: isyeriId, adSoyad: adSoyad, sicil: 'F10-' + sicil, durum: 'aktif'
  });
}
/* Bozuk/eski veriyi simüle eder: A-3 sonrası `talepKaydet` kapısı sahipsiz ya
   da işyeri kimliği boş talep OLUŞTURMAYA izin vermez (doğru davranıştır).
   Depoya doğrudan yazım, eski cihazlardan gelmiş böyle bir kaydın onay
   yollarında nasıl davrandığını sınamak için kullanılır; beklentiler aynen
   korunur. */
function hamTalepEkle(kayit) {
  const veri = D.al();
  kayit.id = kayit.id || ISG.yeniId('tp');
  kayit.olusturma = kayit.olusturma || new Date().toISOString();
  veri.talepler = veri.talepler || [];
  veri.talepler.push(kayit);
  D.kaydet();
  return kayit;
}

/* ---------- 1) GECERSIZ KIMLIK: her hesap icin fail-closed ---------- */
const GECERSIZLER = [
  ['bos metin', ''],
  ['null', null],
  ['undefined', undefined],
  ['yalniz bosluk', '   '],
  ['sekme + satir sonu', '\t\n'],
  ['sayi', 123],
  ['nesne', {}],
  ['dizi (gecerli kimlik tasisa bile)', ['onay-a']],
  ['mantiksal true', true],
  ['NaN', NaN]
];

['u-sis', 'u-yon', 'ua', 'u-gor'].forEach((hesapId) => {
  oturum(hesapId);
  GECERSIZLER.forEach(([etiket, deger]) => {
    ok(Y.izin('onayla', deger) === false,
      hesapId + ': izin(onayla) reddedildi — ' + etiket);
    ok(Y.izin('talepKarar', deger) === false,
      hesapId + ': izin(talepKarar) reddedildi — ' + etiket);
    ok(Y.onayYetkisi({ isyeriId: deger, kullaniciId: 'ub', kullaniciAd: 'Uzman B' }) === false,
      hesapId + ': onayYetkisi reddedildi — ' + etiket);
  });
  ok(Y.izin('onayla') === false, hesapId + ': argumansiz izin(onayla) reddedildi');
  ok(Y.izin('talepKarar') === false, hesapId + ': argumansiz izin(talepKarar) reddedildi');
  ok(Y.onayYetkisi({ kullaniciId: 'ub' }) === false,
    hesapId + ': talep.isyeriId yokken onayYetkisi reddedildi');
});

/* ---------- 2) Sistemde bulunmayan isyeri kimligi ---------- */
['u-sis', 'u-yon', 'ua', 'ua2', 'ub'].forEach((hesapId) => {
  oturum(hesapId);
  ok(Y.izin('onayla', 'is-yok') === false,
    hesapId + ': sistemde bulunmayan isyeri kimligi onay izni vermez');
  ok(Y.izin('talepKarar', 'is-yok') === false,
    hesapId + ': sistemde bulunmayan isyeri kimligi talepKarar izni vermez');
  ok(Y.onayYetkisi({ isyeriId: 'is-yok', kullaniciId: 'baska-hesap' }) === false,
    hesapId + ': sistemde bulunmayan isyeri kimligiyle talep onaylanamaz');
});

/* ---------- 3) Yetkili rolu (onaylayici uzman) ---------- */
oturum('ua');
ok(Y.izin('onayla', 'onay-a') === true,
  'yetkili onaylayici uzman kendi isyerinde onay izni alir');
ok(Y.izin('talepKarar', 'onay-a') === true,
  'yetkili onaylayici uzman kendi isyerinde talepKarar izni alir');
ok(Y.onayYetkisi({ isyeriId: 'onay-a', kullaniciId: 'ub' }) === true,
  'yetkili onaylayici uzman gecerli kimlikli talebe karar verebilir');
ok(Y.izin('onayla', 'onay-b') === false,
  'yetkili kapsam disi isyerinde onay izni almaz');
ok(Y.onayYetkisi({ isyeriId: 'onay-b', kullaniciId: 'baska-hesap' }) === false,
  'yetkili kapsam disi isyerinin talebine karar veremez');
oturum('ub');
ok(Y.izin('onayla', 'onay-a') === false,
  'onay yetkilisi olmayan yetkili karar veremez');
ok(Y.izin('talepKarar', 'onay-a') === false,
  'onay yetkilisi olmayan yetkili talepKarar izni almaz');
ok(Y.onayYetkisi({ isyeriId: 'onay-a', kullaniciId: 'baska-hesap' }) === false,
  'onay yetkilisi olmayan yetkili talebi onaylayamaz');

/* ---------- 4) Sinirli yonetici (kapsam: yalniz onay-a) ---------- */
oturum('u-yon');
ok(Y.kapsam().join(',') === 'onay-a',
  'sinirli yonetici kapsami yalniz kendi isyeri', Y.kapsam().join(','));
ok(Y.izin('onayla', 'onay-a') === true,
  'sinirli yonetici kapsamindaki isyerinde onay izni alir');
ok(Y.izin('talepKarar', 'onay-a') === true,
  'sinirli yonetici kapsamindaki isyerinde talepKarar izni alir');
ok(Y.onayYetkisi({ isyeriId: 'onay-a', kullaniciId: 'baska-hesap' }) === true,
  'sinirli yonetici kapsamindaki talebe karar verebilir');
ok(Y.izin('onayla', 'onay-b') === false,
  'sinirli yonetici kapsam disi isyerinde onay izni almaz');
ok(Y.onayYetkisi({ isyeriId: 'onay-b', kullaniciId: 'baska-hesap' }) === false,
  'sinirli yonetici kapsam disi talebe karar veremez');

/* ---------- 5) Sistem yoneticisi (kapsam: tum var olan isyerleri) ---------- */
oturum('u-sis');
ok(Y.kapsam().length === 2,
  'sistem yoneticisi kapsami tum var olan isyerleri', String(Y.kapsam().length));
ok(Y.izin('onayla', 'onay-a') === true,
  'sistem yoneticisi gecerli kimlikle onay izni alir (onay-a)');
ok(Y.izin('onayla', 'onay-b') === true,
  'sistem yoneticisi gecerli kimlikle onay izni alir (onay-b)');
ok(Y.onayYetkisi({ isyeriId: 'onay-a', kullaniciId: 'baska-hesap' }) === true,
  'sistem yoneticisi gecerli kimlikli talebe karar verebilir (onay-a)');
ok(Y.onayYetkisi({ isyeriId: 'onay-b', kullaniciId: 'baska-hesap' }) === true,
  'sistem yoneticisi gecerli kimlikli talebe karar verebilir (onay-b)');
/* Sistem geneli istisna ayri bir kisayol DEGILDIR: kimlik yine zorunludur. */
ok(Y.izin('onayla', '') === false,
  'sistem yoneticisi bos kimlikle onay izni almaz (fail-closed)');
ok(Y.onayYetkisi({ isyeriId: '', kullaniciId: 'baska-hesap' }) === false,
  'sistem yoneticisi bos kimlikli talebe karar veremez (fail-closed)');
ok(Y.onayYetkisi({ isyeriId: 'is-yok', kullaniciId: 'baska-hesap' }) === false,
  'sistem yoneticisi sistemde bulunmayan kimlige karar veremez');

/* ---------- 6) Kendi islemini onaylama yasagi korunuyor ---------- */
oturum('ua');
ok(Y.onayYetkisi({ isyeriId: 'onay-a', kullaniciId: 'ua' }) === false,
  'onaylayici uzman kendi talebini onaylayamaz');
oturum('u-yon');
ok(Y.onayYetkisi({ isyeriId: 'onay-a', kullaniciId: 'u-yon' }) === false,
  'sinirli yonetici kendi talebini onaylayamaz');
oturum('u-sis');
ok(Y.onayYetkisi({ isyeriId: 'onay-a', kullaniciId: 'u-sis' }) === false,
  'sistem yoneticisi kendi talebini onaylayamaz');

/* A-3: talep artık merkezi kapıdan oluşturulur ve sahip, oturum sahibi olmak
   zorundadır. Kendi talebini onaylama senaryosu talep sahibinin (u-yon)
   oturumunda açılır; beklentiler değişmez. */
oturum('u-yon');
const kendiTalep = D.talepKaydet({
  kullaniciId: 'u-yon', kullaniciAd: 'Sinirli Yonetici', isyeriId: 'onay-a',
  modul: 'personel', kayitId: '', islemTuru: 'ekle',
  etiket: 'Kendi talebi', ozet: 'Kendi talebi', durum: 'bekliyor',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'onay-a', adSoyad: 'F2-10 Kendi Kayit', sicil: 'F90', durum: 'aktif' }] }
});
oturum('u-yon');
const kendiHata = hataMetni(() => Y.talepOnayla(kendiTalep.id, 'kendi onayi'));
ok(/Kendi oluşturduğunuz/.test(kendiHata),
  'kendi talebini onaylama girisimi acik mesajla reddedildi', kendiHata);
ok(!personelVar('F2-10 Kendi Kayit') && talepDurumu(kendiTalep.id) === 'bekliyor',
  'kendi talebini onaylama girisimi veriyi degistirmedi');
Y.talepReddet(kendiTalep.id, 'kendi talebi geri cekildi');
ok(talepDurumu(kendiTalep.id) === 'reddedildi',
  'kendi talebini geri cekme davranisi korunuyor');

/* ---------- 7) Bos kimlikli talep: hicbir yetkisiz islem baslamaz ---------- */
const bosTalep = hamTalepEkle({
  kullaniciId: 'ub', kullaniciAd: 'Uzman B', isyeriId: '',
  modul: 'personel', kayitId: '', islemTuru: 'ekle',
  etiket: 'Bos isyerli talep', ozet: 'Bos isyerli talep', durum: 'bekliyor',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: '', adSoyad: 'F2-10 Bos Kayit', sicil: 'F91', durum: 'aktif' }] }
});
['ua', 'u-yon', 'u-sis'].forEach((hesapId) => {
  oturum(hesapId);
  ok(Y.onayYetkisi(bosTalep) === false,
    hesapId + ': bos isyeri kimlikli talep icin onayYetkisi false');
  ok(Y.izin('onayla', bosTalep.isyeriId) === false,
    hesapId + ': bos isyeri kimlikli talep icin izin(onayla) false');
  const onayHata = hataMetni(() => Y.talepOnayla(bosTalep.id, 'bos kimlik'));
  ok(/onaylama yetkiniz yok/.test(onayHata),
    hesapId + ': bos kimlikli talep onaylanamadi', onayHata);
  const retHata = hataMetni(() => Y.talepReddet(bosTalep.id, 'bos kimlik'));
  ok(/reddetme yetkiniz yok/.test(retHata),
    hesapId + ': bos kimlikli talep reddedilemedi', retHata);
});
ok(!personelVar('F2-10 Bos Kayit'),
  'bos kimlikli talep hicbir yetkisiz yazmayi baslatmadi');
ok(talepDurumu(bosTalep.id) === 'bekliyor',
  'bos kimlikli talep karara baglanmadan beklemede kaldi', talepDurumu(bosTalep.id));

/* ---------- 8) Geriye donuk uyumluluk: gecerli kimlikli akis ---------- */
oturum('ub');
const talep1 = talepAc('onay-a', 'F2-10 Kayit');
ok(!!talep1 && talep1.bekliyor === true,
  'gecerli kimlikle degisiklik talebe donustu (yetkili B sinifi)');
ok(!personelVar('F2-10 Kayit'), 'talep onaylanmadan kayit yazilmadi');
oturum('ua');
ok(Y.izin('onayla', 'onay-a') === true,
  'onaylayici uzman gecerli kimlikle onay izni alir');
ok(Y.onayYetkisi(talep1.talep) === true,
  'onaylayici uzman gecerli kimlikli talebe karar verebilir');
ok(Y.izin('onayla', '  onay-a  ') === true,
  'boslukla cevrilmis gecerli kimlik kabul edilir (kirpma)');
Y.talepOnayla(talep1.talep.id, 'F2-10 geriye uyumluluk');
ok(personelVar('F2-10 Kayit'), 'onaylanan talep kaydi yazdi (mevcut akis bozulmadi)');

oturum('ub');
const talep2 = talepAc('onay-a', 'F2-10 Yonetici Kayit');
oturum('u-yon');
ok(Y.onayYetkisi(talep2.talep) === true,
  'sinirli yonetici gecerli kimlikli talebe karar verebilir');
Y.talepOnayla(talep2.talep.id, 'F2-10 sinirli yonetici onayi');
ok(personelVar('F2-10 Yonetici Kayit'),
  'sinirli yonetici onayi kaydi yazdi (mevcut akis bozulmadi)');

console.log('\nPASS: ' + gecen + ' / FAIL: ' + kalan);
if (kalan) { process.exitCode = 1; }
console.log(process.exitCode ? '\nF2-10 TESTLERI BASARISIZ' : '\nTUM F2-10 TESTLERI GECTI');
pencere.close(); /* jsdom zamanlayicilari process'i ayakta tutmasin */
process.exit(process.exitCode || 0);
