/* ISG Takip Merkezi - ASKI 1 regresyon testi: dogrudan yazma yetkisi.
   Uretimin kendi arayuzu (index.html + assets/js/*.js) jsdom icinde calistirilir;
   hicbir kod test icin degistirilmez. Sentetik iki OSGB ve sekiz isyeri uzerinde
   su kurallar denenir:

     - Yazma yeterliligi (A her sinifta, B az/tehlikeli, C az) isyerinin tehlike
       sinifindan hesaplanir; sabit onay yetkilisi secimi bu karari DEGISTIRMEZ.
     - Sabit onayYetkilisiId yalnizca "talebe kim karar verir" sorusunu daraltir.
     - Aktif gorevlendirme, OSGB uyumu ve isyeri veri erisimi kosullari aynen
       aranir (gevsetilmez).
     - Uygun onaylayici yoksa talep "eksik" durumunda bekler.
     - Kendi islemini onaylama yasagi ve parola/giris akislari korunur.
     - Is plani kaydi (gercek kayit zinciri: uygulama.js planForm → D.planKaydet)
       da ayni tek karar noktasindan gecer; dogrudan yazimda talep olusmaz.
     - Rol uyum modeli (yalnizca `ayarlar.onayModeli: 'rol'` ACIKCA secilirse)
       esigi karsilamayan yazarin degisikligini talebe donusturur; esigi
       karsilayan uzman bu modelde de dogrudan yazar. Eksik/bos/tanimsiz deger
       is kuralini gevsetmez: varsayilan isyeri modelidir.

   Calistirma: node test/aski1_yazma_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
function ok(kosul, ad, deger) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (deger ? ' [' + deger + ']' : ''));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}
function hataMetni(fn) {
  try { fn(); } catch (hata) { return (hata && hata.message) || String(hata); }
  return '';
}

/* 1) Uretim sayfasi hangi sirada yukluyorsa test de ayni sirayla yukler. */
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
if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;

/* 2) Sentetik hesaplar. Gercek kisi/kurum/isyeri verisi kullanilmaz. */
function hesap(id, adSoyad, sinif, kurumId, isyerleri) {
  return {
    id: id, adSoyad: adSoyad, eposta: id + '@test.local', sifre: '1234',
    rol: 'yetkili', gorev: 'ISG Uzmani', uzmanSinifi: sinif,
    kurumId: kurumId, isyerleri: isyerleri.slice(), aktif: true, sonGiris: ''
  };
}
const U_A = hesap('u-a', 'A Sinifi Uzman', 'A', 'k-a',
  ['s-az', 's-teh', 's-cok', 's-cok2', 's-pasif', 's-b']);
const U_B = hesap('u-b', 'B Sinifi Uzman', 'B', 'k-a', ['s-az', 's-teh', 's-cok']);
const U_C = hesap('u-c', 'C Sinifi Uzman', 'C', 'k-a',
  ['s-az', 's-teh', 's-cok', 's-cok2', 's-pasif']);
const U_ONAY = hesap('u-onay', 'Sabit Onay Yetkilisi', 'A', 'k-a',
  ['s-az', 's-teh', 's-cok']);
const U_BB = hesap('u-bb', 'Diger OSGB Uzmani', 'B', 'k-b', ['s-bB']);
const HESAPLAR = [U_A, U_B, U_C, U_ONAY, U_BB];
const yonetici = ISG.YONETICI_HESAP()[0];
yonetici.tumIsyerleri = true;

function gorevlendirme(idler) {
  return idler.map(function (id) { return { kullaniciId: id, aktif: true }; });
}

/* 3) Sentetik veri: iki kurum (OSGB), sekiz isyeri.
     s-az     : az tehlikeli, sabit onay yetkilisi BASKA uzman (ASKI 1 sekli)
     s-teh    : tehlikeli, gorevlendirme yok + sabit onay yetkilisi yok
     s-cok    : cok tehlikeli, sabit onay yetkilisi baska A uzmani
     s-cok2   : cok tehlikeli, sabit onay yetkilisi gecersiz (hesap yok)
     s-pasif  : az tehlikeli, uzmanin gorevlendirmesi PASIF
     s-kapsam : uzman gorevlendirilmis ama isyeri veri erisimi YOK
     s-b      : farkli OSGB, uzman gorevlendirilmis (kurum uyusmazligi)
     s-bB     : farkli OSGB, kendi uzmani (bagimsiz karar) */
function veriKur(onayModeli) {
  const veri = ISG.BOS_VERI();
  veri.ayarlar.kurum = 'Test OSGB';
  /* null → anahtar hic yazilmaz (eski/canli veri), string → deger aynen yazilir
     (bos ve tanimsiz degerler dahil). */
  if (onayModeli === null) { delete veri.ayarlar.onayModeli; }
  else if (typeof onayModeli === 'string') { veri.ayarlar.onayModeli = onayModeli; }
  veri.kurumlar = [
    { id: 'k-a', ad: 'Birinci OSGB' },
    { id: 'k-b', ad: 'Ikinci OSGB' }
  ];
  veri.isyerleri = [
    {
      id: 's-az', ad: 'Birinci Isyeri', kurumId: 'k-a', tehlikeSinifi: 'Az Tehlikeli',
      onayYetkilisiId: 'u-onay',
      uzmanGorevlendirmeleri: gorevlendirme(['u-a', 'u-b', 'u-c', 'u-onay'])
    },
    { id: 's-teh', ad: 'Tehlikeli Isyeri', kurumId: 'k-a', tehlikeSinifi: 'Tehlikeli' },
    {
      id: 's-cok', ad: 'Cok Tehlikeli Isyeri', kurumId: 'k-a', tehlikeSinifi: 'Cok Tehlikeli',
      onayYetkilisiId: 'u-onay',
      uzmanGorevlendirmeleri: gorevlendirme(['u-a', 'u-b', 'u-c', 'u-onay'])
    },
    {
      id: 's-cok2', ad: 'Cok Tehlikeli Ikinci Isyeri', kurumId: 'k-a',
      tehlikeSinifi: 'Cok Tehlikeli', onayYetkilisiId: 'u-hayalet',
      uzmanGorevlendirmeleri: gorevlendirme(['u-a', 'u-c'])
    },
    {
      id: 's-pasif', ad: 'Pasif Atamali Isyeri', kurumId: 'k-a', tehlikeSinifi: 'Az Tehlikeli',
      uzmanGorevlendirmeleri: [
        { kullaniciId: 'u-a', aktif: false }, { kullaniciId: 'u-c', aktif: true }
      ]
    },
    {
      id: 's-kapsam', ad: 'Kapsam Disi Isyeri', kurumId: 'k-a', tehlikeSinifi: 'Tehlikeli',
      uzmanGorevlendirmeleri: gorevlendirme(['u-a'])
    },
    {
      id: 's-b', ad: 'Diger OSGB Isyeri', kurumId: 'k-b', tehlikeSinifi: 'Tehlikeli',
      uzmanGorevlendirmeleri: gorevlendirme(['u-a'])
    },
    {
      id: 's-bB', ad: 'Diger OSGB Az Isyeri', kurumId: 'k-b', tehlikeSinifi: 'Az Tehlikeli',
      uzmanGorevlendirmeleri: gorevlendirme(['u-bb'])
    }
  ];
  veri.kullanicilar = [yonetici].concat(HESAPLAR);
  veri.personel = [];
  veri.talepler = [];
  veri.denetim = [];
  return veri;
}

/* 4) Yardimcilar: oturum, karar ve gercek yazma denemesi. */
function girisYap(kullanici) {
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  ISG.yetki.oturumAc(kullanici);
}
function karar(kullanici, isyeriId) {
  girisYap(kullanici);
  return ISG.yetki.yazmaModu(isyeriId);
}
function talepSayisi() { return (ISG.depo.al().talepler || []).length; }
/* Gercek yazma denemesi: kayit dogrudan mi yazildi, talebe mi donustu? */
function yaz(kullanici, isyeriId, adSoyad) {
  girisYap(kullanici);
  const oncekiTalep = talepSayisi();
  const hata = hataMetni(function () {
    ISG.depo.personelKaydet({
      id: '', isyeriId: isyeriId, adSoyad: adSoyad, sicil: '1', durum: 'aktif'
    });
  });
  return {
    hata: hata,
    yazildi: (ISG.depo.al().personel || []).some(function (kisi) {
      return kisi.adSoyad === adSoyad;
    }),
    talepOlustu: talepSayisi() > oncekiTalep
  };
}
function sifirla() { ISG.depo.geriYukle(veriKur('isyeri')); }

sifirla();
console.log('ASKI 1 regresyon testi - dogrudan yazma yetkisi');
console.log('\n0) Varsayimlar');
ok(ISG.yetki.onayModeli() === 'isyeri', 'isyeri onay modeli etkin', ISG.yetki.onayModeli());
ok(ISG.yetki.onayEsigi('Cok Tehlikeli').join(',') === 'A', 'cok tehlikeli esigi A');
ok(ISG.yetki.onayEsigi('Tehlikeli').join(',') === 'A,B', 'tehlikeli esigi A/B');
ok(ISG.yetki.onayEsigi('Az Tehlikeli').join(',') === 'A,B,C', 'az tehlikeli esigi A/B/C');

/* 5) YETERLILIK ve ONAY listeleri ayrilir: s-az'da sabit onay yetkilisi yalniz
   `u-onay` iken A/B/C uzmanlarin hepsi yazma yeterliligine sahiptir. */
console.log('\n1) Yazma yeterliligi ile onay yetkisi ayrimi');
const azDurum = ISG.yetki.onayDurumu('s-az');
ok(azDurum.onayYetkilisiId === 'u-onay', 'sabit onay yetkilisi okunuyor', azDurum.onayYetkilisiId);
ok(azDurum.onaylayanIdler.join(',') === 'u-onay',
  'onay karari yalniz sabit onay yetkilisinde', azDurum.onaylayanIdler.join(','));
ok((azDurum.yazanIdler || []).slice().sort().join(',') === 'u-a,u-b,u-c,u-onay',
  'yazma yeterliligi sabit onay yetkilisinden bagimsiz hesaplaniyor',
  (azDurum.yazanIdler || []).slice().sort().join(','));
ok(azDurum.mod === 'onayli', 'isyeri durumu onay tarafini anlatmaya devam ediyor', azDurum.mod);

/* 6) Uzmanlik x tehlike matrisi (gorevlendirme listeli isyerleri). */
console.log('\n2) Uzmanlik sinifi x tehlike sinifi matrisi');
const matris = [
  ['A', 'Az Tehlikeli', 's-az', 'dogrudan'],
  ['B', 'Az Tehlikeli', 's-az', 'dogrudan'],
  ['C', 'Az Tehlikeli', 's-az', 'dogrudan'],
  ['A', 'Tehlikeli', 's-teh', 'dogrudan'],
  ['B', 'Tehlikeli', 's-teh', 'dogrudan'],
  ['C', 'Tehlikeli', 's-teh', 'talep'],
  ['A', 'Cok Tehlikeli', 's-cok', 'dogrudan'],
  ['B', 'Cok Tehlikeli', 's-cok', 'talep'],
  ['C', 'Cok Tehlikeli', 's-cok', 'talep']
];
const sinifHesap = { A: U_A, B: U_B, C: U_C };
matris.forEach(function (satir) {
  const sinif = satir[0], isyeriId = satir[2], beklenen = satir[3];
  const sonuc = karar(sinifHesap[sinif], isyeriId);
  ok(sonuc === beklenen, sinif + ' + ' + satir[1] + ' -> ' + beklenen, sonuc);
});


/* 7) ASKI 1 cekirdek senaryosu: A + yetkili + cok tehlikeli + sabit onay
   yetkilisi BASKA bir uzman. Onceki surumde yazim "onaylayanlar" listesine
   bakilarak talebe dusuruluyordu; artik yeterlilik listesi karar veriyor. */
console.log('\n3) ASKI 1 senaryosu (sabit onay yetkilisi baska uzman)');
sifirla();
const askiKarar = karar(U_A, 's-cok');
ok(askiKarar === 'dogrudan', 'A + yetkili + cok tehlikeli -> dogrudan yazma', askiKarar);
const askiYazim = yaz(U_A, 's-cok', 'ASKI Bir Dogrudan');
ok(askiYazim.yazildi === true && askiYazim.talepOlustu === false && !askiYazim.hata,
  'kayit dogrudan yazildi, onay kuyruguna dusmedi',
  'yazildi=' + askiYazim.yazildi + ' talep=' + askiYazim.talepOlustu + ' hata=' + askiYazim.hata);
ok(ISG.depo.al().talepler.length === 0, 'dogrudan yazimda talep olusmadi',
  String(ISG.depo.al().talepler.length));

/* 8) Sabit onay yetkilisi HIC atanmamis isyeri (s-teh) ayni sekilde dogrudan. */
console.log('\n4) Sabit onay yetkilisi olmayan isyeri');
ok(karar(U_A, 's-teh') === 'dogrudan', 'A + tehlikeli + onay yetkilisi yok -> dogrudan');
ok(karar(U_B, 's-teh') === 'dogrudan', 'B + tehlikeli + onay yetkilisi yok -> dogrudan');
ok(karar(U_C, 's-teh') === 'talep', 'C + tehlikeli -> onay');

/* 9) Sabit onay yetkilisi GECERSIZ (hesap yok): yeterli uzman yine dogrudan
   yazar; onay tarafindaki "yetkili eksik" durumu korunur. */
console.log('\n5) Gecersiz sabit onay yetkilisi');
const cok2 = ISG.yetki.onayDurumu('s-cok2');
ok(cok2.onaylayanIdler.length === 0, 'onay verebilecek hesap yok', String(cok2.onaylayanIdler.length));
ok(cok2.mod === 'eksik', 'onay tarafi "eksik" durumunu koruyor', cok2.mod);
ok((cok2.yazanIdler || []).indexOf('u-a') >= 0 && (cok2.yazanIdler || []).indexOf('u-c') < 0,
  'yazma yeterliligi sinifa gore hesaplaniyor', (cok2.yazanIdler || []).join(','));
ok(karar(U_A, 's-cok2') === 'dogrudan', 'A + cok tehlikeli -> dogrudan');
ok(karar(U_C, 's-cok2') === 'eksik', 'C + cok tehlikeli + onaylayici yok -> eksik');
const eksikYazim = yaz(U_C, 's-cok2', 'Eksik Yetki Kaydi');
ok(eksikYazim.yazildi === false && eksikYazim.talepOlustu === true,
  'eksik yetkide kayit dogrudan yazilmaz, kuyruga girer',
  'yazildi=' + eksikYazim.yazildi + ' talep=' + eksikYazim.talepOlustu);

/* 10) Aktif gorevlendirme yok: pasif atamali uzman dogrudan yazamaz. */
console.log('\n6) Aktif gorevlendirme kosulu');
const pasifDurum = ISG.yetki.onayDurumu('s-pasif');
ok(pasifDurum.uzmanlar.length === 1 && pasifDurum.uzmanlar[0].id === 'u-c',
  'pasif atama uzman listesine girmiyor',
  pasifDurum.uzmanlar.map(function (u) { return u.id; }).join(','));
ok(pasifDurum.pasifAtama === 1, 'pasif atama sayiliyor', String(pasifDurum.pasifAtama));
ok(karar(U_A, 's-pasif') !== 'dogrudan', 'pasif atamali uzman dogrudan yazamiyor',
  karar(U_A, 's-pasif'));
ok(karar(U_C, 's-pasif') === 'dogrudan', 'aktif gorevlendirilmis C uzmani az tehlikelide yazar');

/* 11) Isyeri veri erisimi yok: gorevlendirme tek basina yetki vermez. */
console.log('\n7) Isyeri veri erisimi kosulu');
ok(karar(U_A, 's-kapsam') === 'kapsam-disi', 'veri erisimi olmayan isyeri kapsam disi',
  karar(U_A, 's-kapsam'));
const kapsamYazim = yaz(U_A, 's-kapsam', 'Kapsam Disi Kayit');
ok(/kapsamınızda değil/.test(kapsamYazim.hata) && kapsamYazim.yazildi === false,
  'veri erisimi olmayan isyerine yazma reddediliyor', kapsamYazim.hata);

/* 12) OSGB uyusmazligi: baska kurumun isyerine gorevlendirme yetki vermez. */
console.log('\n8) OSGB uyusmazligi');
const bDurum = ISG.yetki.onayDurumu('s-b');
ok(bDurum.gecersizAtamalar.length === 1 && bDurum.gecersizAtamalar[0].neden === 'kurum-farkli',
  'kurum uyusmazligi gecersiz atama olarak raporlaniyor',
  JSON.stringify(bDurum.gecersizAtamalar));
ok((bDurum.yazanIdler || []).length === 0, 'kurum disi uzman yazma listesine girmiyor',
  (bDurum.yazanIdler || []).join(','));
ok(karar(U_A, 's-b') === 'eksik', 'OSGB uyusmazliginda dogrudan yazma yok', karar(U_A, 's-b'));
const bYazim = yaz(U_A, 's-b', 'Kurum Disi Kayit');
ok(bYazim.yazildi === false && bYazim.talepOlustu === true,
  'kurum disi isyerine kayit dogrudan yazilmiyor',
  'yazildi=' + bYazim.yazildi + ' talep=' + bYazim.talepOlustu);


/* 13) Farkli OSGB bagimsiz calisir: her karar yalniz kendi isyerinin tehlike
   sinifi, gorevlendirmesi ve kurumundan hesaplanir. */
console.log('\n9) Farkli OSGB isyerleri');
sifirla();
ok(karar(U_BB, 's-bB') === 'dogrudan', 'ikinci OSGB kendi B uzmanini dogrudan yazdiriyor',
  karar(U_BB, 's-bB'));
ok(karar(U_BB, 's-az') === 'kapsam-disi', 'ikinci OSGB uzmani birinci OSGB isyerine erisemez',
  karar(U_BB, 's-az'));
ok(karar(U_A, 's-bB') === 'kapsam-disi', 'birinci OSGB uzmani ikinci OSGB isyerine erisemez',
  karar(U_A, 's-bB'));
const bbYazim = yaz(U_BB, 's-bB', 'Ikinci OSGB Kaydi');
ok(bbYazim.yazildi === true && bbYazim.talepOlustu === false,
  'ikinci OSGB kaydi dogrudan yazildi',
  'yazildi=' + bbYazim.yazildi + ' talep=' + bbYazim.talepOlustu);

/* 14) Ayni uzman bir isyerinde dogrudan yazarken baska isyerinde onaya duser. */
console.log('\n10) Isyeri bazli farkli sonuc');
sifirla();
ok(karar(U_C, 's-az') === 'dogrudan', 'C uzmani az tehlikelide dogrudan yazar');
ok(karar(U_C, 's-teh') === 'talep', 'ayni C uzmani tehlikelide onaya duser');
ok(karar(U_C, 's-cok') === 'talep', 'ayni C uzmani cok tehlikelide onaya duser');
const cAzYazim = yaz(U_C, 's-az', 'C Uzman Az Kaydi');
const cTehYazim = yaz(U_C, 's-teh', 'C Uzman Teh Kaydi');
ok(cAzYazim.yazildi === true && cAzYazim.talepOlustu === false,
  'az tehlikelide kayit dogrudan yazildi');
ok(cTehYazim.yazildi === false && cTehYazim.talepOlustu === true,
  'tehlikelide kayit kuyruga girdi');
ok(ISG.depo.al().talepler.length === 1, 'yalniz onaya dusen isyeri talep uretti',
  String(ISG.depo.al().talepler.length));

/* 15) Bir isyerinin onay ayari baska isyerinin kararini degistirmez. */
console.log('\n11) Isyeri ayarlarinin yalitimi');
const oncekiTeh = karar(U_B, 's-teh');
const oncekiCok = karar(U_B, 's-cok');
const oncekiC = karar(U_C, 's-teh');
girisYap(yonetici);
const azIsyeri = ISG.depo.al().isyerleri.filter(function (isyeri) { return isyeri.id === 's-az'; })[0];
ISG.depo.isyeriKaydet(Object.assign({}, azIsyeri, { onayYetkilisiId: '' }));
ok(karar(U_B, 's-teh') === oncekiTeh, 's-az onay ayari s-teh kararini degistirmedi',
  karar(U_B, 's-teh'));
ok(karar(U_B, 's-cok') === oncekiCok, 's-az onay ayari s-cok kararini degistirmedi',
  karar(U_B, 's-cok'));
ok(karar(U_C, 's-teh') === oncekiC, 's-az onay ayari C uzmaninin kararini degistirmedi',
  karar(U_C, 's-teh'));
ok(karar(U_B, 's-az') === 'dogrudan', 's-az kendi kararinda B uzmanini dogrudan yazar',
  karar(U_B, 's-az'));

/* 16) Kendi islemini onaylama yasagi korunur: C uzmaninin tehlikeli isyerindeki
   talebini kendisi onaylayamaz, uygun B uzmani onaylayabilir. */
console.log('\n12) Kendi islemini onaylama yasagi');
sifirla();
const cYazim = yaz(U_C, 's-teh', 'Kendi Onayi Testi');
ok(cYazim.talepOlustu === true && cYazim.yazildi === false, 'talep olustu');
const talep = ISG.depo.al().talepler[0];
girisYap(U_C);
ok(ISG.yetki.onayYetkisi(talep) === false, 'uzman kendi talebine karar veremiyor');
const kendiOnayHatasi = hataMetni(function () { ISG.yetki.talepOnayla(talep.id, 'Kendi'); });
ok(/Kendi oluşturduğunuz talebi onaylayamazsınız/.test(kendiOnayHatasi),
  'kendi talebini onaylama gerekcesiyle engellendi', kendiOnayHatasi);
girisYap(U_B);
ok(ISG.yetki.onayYetkisi(talep) === true, 'uygun B uzmani talebe karar verebiliyor');
ISG.yetki.talepOnayla(talep.id, 'Onaylandi');
ok(ISG.depo.al().personel.some(function (kisi) { return kisi.adSoyad === 'Kendi Onayi Testi'; }),
  'onaylanan talep kaydi yazdi');


/* 17) Normal kayit ve duzenleme akislari: dogrudan yazan uzmanin ekleme ve
   guncelleme islemleri calisir, denetim izine yazilir. */
console.log('\n13) Normal kayit ve duzenleme akislari');
sifirla();
girisYap(U_A);
const yeniKisi = ISG.depo.personelKaydet({
  id: '', isyeriId: 's-az', adSoyad: 'Normal Akis Kisisi', sicil: '7', durum: 'aktif'
});
const eklenen = ISG.depo.al().personel.filter(function (kisi) {
  return kisi.adSoyad === 'Normal Akis Kisisi';
})[0] || null;
ok(!!yeniKisi && !!eklenen, 'dogrudan ekleme kaydi olusturdu');
const guncelKisi = eklenen ? ISG.depo.personelKaydet(Object.assign({}, eklenen, {
  adSoyad: 'Normal Akis Kisisi Guncel', durum: 'pasif'
})) : null;
ok(!!guncelKisi && guncelKisi.adSoyad === 'Normal Akis Kisisi Guncel' &&
  ISG.depo.al().personel.filter(function (kisi) { return kisi.id === eklenen.id; })[0].durum === 'pasif',
  'dogrudan duzenleme kaydi guncelledi');
ok(ISG.depo.al().talepler.length === 0, 'dogrudan yazimlarda talep olusmadi',
  String(ISG.depo.al().talepler.length));
ok((ISG.depo.al().denetim || []).filter(function (kayit) {
  return kayit.tur === 'yazma' && kayit.islem === 'personelKaydet';
}).length >= 2, 'her dogrudan yazim denetim izine islendi');

/* 18) Parola ve giris akislari korunur: `korunmasiz` API'si kaldirilmadi,
   giris.js sifre sifirlama akisi ayni sozlesmeyi kullaniyor, oturumsuz
   dogrudan sifre yazimi hala reddediliyor. */
console.log('\n14) Parola ve giris akisinin korunmasi');
ok(typeof ISG.yetki.korunmasiz === 'function', 'korunmasiz API korunuyor');
ok(typeof ISG.yetki.korunmasiz('sifreGuncelle') === 'function',
  'korunmasiz sifreGuncelle erisimi korunuyor');
const girisKaynak = dosyaOku('assets/js/giris.js');
ok(/korunmasiz\('sifreGuncelle'\)/.test(girisKaynak),
  'giris.js parola sifirlama/ilk sifre akisi ayni API ile calisiyor');
ok(girisKaynak.indexOf('sifreBelirlendi') < 0, 'B3 parola senkron modeli tasinmadi');
if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
const oturumsuzHata = hataMetni(function () {
  ISG.depo.sifreGuncelle('u-a@test.local', '9876');
});
ok(/oturum gerekir/.test(oturumsuzHata), 'oturumsuz sifre yazimi reddediliyor', oturumsuzHata);
const guvenliSifre = ISG.yetki.korunmasiz('sifreGuncelle');
guvenliSifre('u-a@test.local', '9876');
ok(ISG.depo.kullaniciEpostaBul('u-a@test.local').sifre === '9876',
  'korunmasiz yol sifre sifirlama akisini surduruyor');
ok(typeof ISG.depo.kullaniciEpostaBul('u-a@test.local').sifreDegisim === 'string',
  'sifre degisim damgasi mevcut modelde kaliyor');

/* 19) Varsayilan onay modeli is kuralidir: anahtar eksik, bos ya da tanimsiz
   oldugunda isyeri modeli uygulanir. Eksik yapilandirma, tehlike sinifi esigini
   karsilayan yetkilinin dogrudan yazma hakkini elinden ALAMAZ (ASKİ 1 kok
   nedeni: eksik `onayModeli` sessizce 'rol' sayiliyordu). */
console.log('\n15) Eksik/bos/tanimsiz onay modeli anahtari');
const modelSenaryolari = [
  ['anahtar yok', null],
  ['bos deger', '   '],
  ['tanimsiz deger', 'eski-model']
];
modelSenaryolari.forEach(function (senaryo) {
  ISG.depo.geriYukle(veriKur(senaryo[1]));
  ok(ISG.yetki.onayModeli() === 'isyeri', senaryo[0] + ' -> isyeri modeli',
    ISG.yetki.onayModeli());
  ok(karar(U_A, 's-cok') === 'dogrudan', senaryo[0] + ': A uzmani dogrudan yazar',
    karar(U_A, 's-cok'));
  ok(karar(U_C, 's-cok') === 'talep', senaryo[0] + ': C uzmani onaya duser',
    karar(U_C, 's-cok'));
  const varsayilanYazim = yaz(U_A, 's-cok', 'Varsayilan Model ' + senaryo[0]);
  ok(varsayilanYazim.yazildi === true && varsayilanYazim.talepOlustu === false,
    senaryo[0] + ': kayit onay kuyruguna dusmedi',
    'yazildi=' + varsayilanYazim.yazildi + ' talep=' + varsayilanYazim.talepOlustu);
});

/* 20) Geriye donuk uyum modeli yalniz ACIKCA secildiginde gecerlidir: esigi
   karsilamayan yazar talebe duser, "yetkili eksik" durumu uretilmez; esigi
   karsilayan uzman dogrudan yazmaya devam eder. */
console.log('\n16) Acik rol uyum modeli');
ISG.depo.geriYukle(veriKur('rol'));
ok(ISG.yetki.onayModeli() === 'rol', 'acik secim uyum modelini aciyor', ISG.yetki.onayModeli());
ok(karar(U_A, 's-az') === 'dogrudan', 'rol modelinde yetkili A uzmani dogrudan yazar',
  karar(U_A, 's-az'));
ok(karar(U_C, 's-teh') === 'talep', 'rol modelinde esigi karsilamayan C uzmani talebe duser',
  karar(U_C, 's-teh'));
ok(karar(U_C, 's-cok2') === 'talep', 'rol modelinde "yetkili eksik" durumu uretilmiyor',
  karar(U_C, 's-cok2'));
const rolYazim = yaz(U_C, 's-az', 'Rol Modeli Kaydi');
ok(rolYazim.yazildi === true && rolYazim.talepOlustu === false,
  'rol modelinde az tehlikelide yetkili C uzmani dogrudan yazdi',
  'yazildi=' + rolYazim.yazildi + ' talep=' + rolYazim.talepOlustu);
const rolTalepYazim = yaz(U_C, 's-teh', 'Rol Modeli Talep Kaydi');
ok(rolTalepYazim.yazildi === false && rolTalepYazim.talepOlustu === true,
  'rol modelinde esik alti kayit talebe donustu',
  'yazildi=' + rolTalepYazim.yazildi + ' talep=' + rolTalepYazim.talepOlustu);

/* 21) GERCEK IS PLANI KAYIT ZINCIRI: kullanicinin sikayet ettigi ekran.
   `assets/js/uygulama.js` plan formu `D.planKaydet(...)` cagirir; D, yetki.js
   icindeki YAZMA_ISLEMLERI sarmalayicisiyla sarilmis depodur. Karar personel
   kaydiyla ayni tek noktadan (`yazmaModu`) gelir; bu bolum o yolu plan kaydi
   uzerinde uctan uca dogrular. */
console.log('\n17) Is plani kayit zinciri');
const uygulamaKaynagi = dosyaOku('assets/js/uygulama.js');
ok(/formuBagla\('planForm'[\s\S]{0,1500}?D\.planKaydet\(\{[\s\S]{0,400}?isyeriId: veriForm\.isyeriId/
  .test(uygulamaKaynagi),
  'plan formu kaydi D.planKaydet uzerinden isyeri kimligiyle yapiliyor');

function planSayisi() { return (ISG.depo.al().planlar || []).length; }
/* Formun gonderdigi govdenin aynisi (uygulama.js planForm alanlari). */
function planGovdesi(isyeriId, faaliyet) {
  return {
    id: '', isyeriId: isyeriId, sira: planSayisi() + 1, yil: 2026,
    aylar: [3, 5], ay: 3, gun: 0, anaBaslik: 'ASKI 1 Plan Basligi',
    faaliyet: faaliyet, sorumlu: '', takipTarihi: '2026-03-10',
    durum: 'yapilacak', aciklama: ''
  };
}
function planYaz(kullanici, isyeriId, faaliyet) {
  girisYap(kullanici);
  const oncekiTalep = talepSayisi();
  const oncekiPlan = planSayisi();
  const hata = hataMetni(function () {
    ISG.depo.planKaydet(planGovdesi(isyeriId, faaliyet));
  });
  const eklenen = (ISG.depo.al().planlar || []).filter(function (plan) {
    return plan.faaliyet === faaliyet;
  })[0] || null;
  return {
    hata: hata, kayit: eklenen,
    planArtti: planSayisi() > oncekiPlan,
    talepOlustu: talepSayisi() > oncekiTalep
  };
}

sifirla();
const askiPlan = planYaz(U_A, 's-cok', 'ASKI 1 plan faaliyeti');
ok(!askiPlan.hata && !!askiPlan.kayit && askiPlan.kayit.isyeriId === 's-cok',
  'A uzmani plan kaydini dogrudan yazdi, kayit secili isyerine bagli',
  'hata=' + (askiPlan.hata || 'yok') + ' isyeri=' + (askiPlan.kayit && askiPlan.kayit.isyeriId));
ok(askiPlan.planArtti === true && askiPlan.talepOlustu === false &&
  ISG.depo.al().talepler.length === 0,
  'plan kaydinda onay talebi olusmadi', String(ISG.depo.al().talepler.length));

/* Duzenleme: form `id` ile birlikte `isyeriId` alanini da gonderir (index.html
   #planForm). Kismi govde dogrudan yazilir; yil/ay bilgisi korunur. */
const planDuzenHatasi = hataMetni(function () {
  ISG.depo.planKaydet({ id: askiPlan.kayit.id, isyeriId: 's-cok', durum: 'tamamlandi' });
});
const planSonHali = ISG.depo.al().planlar.filter(function (plan) {
  return plan.id === askiPlan.kayit.id;
})[0] || {};
ok(!planDuzenHatasi && planSonHali.durum === 'tamamlandi' &&
  Number(planSonHali.yil) === 2026 && JSON.stringify(planSonHali.aylar) === '[3,5]',
  'plan duzenlemesi dogrudan yazildi, yil/ay korundu',
  'hata=' + (planDuzenHatasi || 'yok') + ' durum=' + planSonHali.durum);
ok(ISG.depo.al().talepler.length === 0, 'plan duzenlemesinde talep olusmadi',
  String(ISG.depo.al().talepler.length));

/* Isyeri kimligi cozulemeyen govde sessizce yazilmaz ve talebe de donusmez:
   yetki denetimi hedef isyeri olmadan yapilamaz (fail-closed). */
const kimliksizPlanHatasi = hataMetni(function () {
  ISG.depo.planKaydet({ id: askiPlan.kayit.id, durum: 'iptal' });
});
const planKimliksizSonra = ISG.depo.al().planlar.filter(function (plan) {
  return plan.id === askiPlan.kayit.id;
})[0] || {};
ok(/işyeri belirlenemedi/.test(kimliksizPlanHatasi) &&
  planKimliksizSonra.durum === 'tamamlandi' && ISG.depo.al().talepler.length === 0,
  'isyeri kimligi olmayan plan govdesi yazilmaz, talebe donusmez',
  kimliksizPlanHatasi);

/* Esik alti: cok tehlikelide C uzmani ayni plan kaydinda onaya duser. */
const cPlan = planYaz(U_C, 's-cok', 'C uzmani plan faaliyeti');
ok(!cPlan.hata && !cPlan.kayit && cPlan.planArtti === false && cPlan.talepOlustu === true,
  'esik altindaki C uzmaninin plan kaydi dogrudan yazilmadi, talebe dustu',
  'yazildi=' + (!!cPlan.kayit) + ' talep=' + cPlan.talepOlustu);
const planTalebi = ISG.depo.al().talepler.filter(function (talep) {
  return talep.modul === 'plan' && talep.islemTuru === 'ekle' &&
    String((talep.yeniKayit || {}).faaliyet || '') === 'C uzmani plan faaliyeti';
})[0] || {};
ok(planTalebi.isyeriId === 's-cok' && planTalebi.kullaniciId === 'u-c',
  'plan talebi isyeri ve yazan hesabi tasiyor',
  [planTalebi.isyeriId, planTalebi.kullaniciId].join(' / '));

/* OSGB ve veri erisimi izolasyonu plan kaydinda da aynen gecerlidir. */
sifirla();
const kurumDisiPlan = planYaz(U_A, 's-b', 'Kurum Disi Plan');
ok(!kurumDisiPlan.hata && !kurumDisiPlan.kayit && kurumDisiPlan.talepOlustu === true,
  'baska OSGB isyerine plan kaydi dogrudan yazilmiyor',
  'yazildi=' + (!!kurumDisiPlan.kayit) + ' talep=' + kurumDisiPlan.talepOlustu);
const kapsamDisiPlan = planYaz(U_A, 's-bB', 'Kapsam Disi Plan');
ok(/kapsamınızda değil/.test(kapsamDisiPlan.hata) && !kapsamDisiPlan.kayit,
  'veri erisimi olmayan isyerine plan kaydi reddediliyor', kapsamDisiPlan.hata);

console.log('\nOzet: ASKI 1 minimal duzeltmesi regresyon testi tamamlandi.' +
  (process.exitCode ? ' BASARISIZ' : ' TUM KONTROLLER GECTI'));

/* Eşitleme yoklaması (bulut.js setInterval) Node düğümünü açık tuttuğu için
   pencere kapatılır; aksi hâlde sonuçlar basılsa da süreç sonlanmaz. */
if (ISG.bulut && typeof ISG.bulut.durdur === 'function') { ISG.bulut.durdur(); }
pencere.close();

