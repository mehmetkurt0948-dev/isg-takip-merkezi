/* ISG Takip Merkezi — OP-SEC-04 / F2-10 A-1..A-4 regresyon testi.

   Kapatilan davranislar (assets/js/yetki.js):
     A-1  Kapsam disindaki gorevlendirilmis uzmanin talebi gorup onaylayabilmesi.
     A-2  Sahipsiz talebin (kullaniciId bos/null/undefined/bosluk/metin disi)
          kendi islemini onaylama kontrolunu atlatmasi.
     A-3  talepKaydet / talepKarar / talepDurum / talepSil depo fonksiyonlarinin
          merkezi yetkilendirme sarmalayicilarinin disinda kalmasi.
     A-4  Hedef isyeri cozulemediginde (ya da sahte isyeri kimligiyle) dogrudan
          yazma yolunda kapsam denetiminin atlanabilmesi.

   Uretimin kendi modulleri (index.html + assets/js/*.js) jsdom icinde yuklenir;
   test icin uretim kodu degistirilmez. Yalnizca sentetik veri kullanilir;
   gercek kisi, isyeri, personel veya saglik verisi yoktur. Ag kapalidir.

   Calistirma: node test/opsec04_f2_10_a1_a4_test.js */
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
   Iki kurum, uc isyeri, dokuz hesap. Gercek kisi/kurum adi kullanilmaz.
     a1 (k1, cokTehlikeli): gorevlendirilmis ua (A, erisimli) + ub (B, erisimli)
       → ua onaylayici ve dogrudan yazar; ub'nin degisiklikleri talebe donusur.
     a2 (k2, cokTehlikeli): gorevlendirilmis ua2 (A, erisimli) → onaylayici.
     b1 (k2, cokTehlikeli): gorevlendirilmis ua3 (A, VERI ERISIMI YOK) + ua2
       (A, erisimli onaylayici); ub2 (B, erisimli) talep acar.
   u-yon: sinirli yonetici (kapsam: yalniz a1). u-sis: sistem yoneticisi.
   u-gor: goruntuleyici (a1). u-osgb: OSGB Muduru (k1 kurum kapsami). */
const hesap = (id, rol, ek) => Object.assign({
  id: id, adSoyad: 'Sentetik ' + id, eposta: id + '@test.local', sifre: 'p1', rol: rol,
  uzmanSinifi: '', kurumId: '', isyerleri: [], tumIsyerleri: false, aktif: true, ilkKurulum: false
}, ek || {});

function fikstur() {
  const v = ISG.BOS_VERI();
  v.kurumlar = [{ id: 'k1', ad: 'Kurum 1' }, { id: 'k2', ad: 'Kurum 2' }];
  v.ayarlar.onayModeli = '';
  v.isyerleri = [
    { id: 'a1', ad: 'Sentetik A1', kurumId: 'k1', tehlikeSinifi: 'cokTehlikeli', calisanSayisi: 30,
      onayYetkilisiId: '', uzmanGorevlendirmeleri: [{ kullaniciId: 'ua', aktif: true }, { kullaniciId: 'ub', aktif: true }] },
    { id: 'a2', ad: 'Sentetik A2', kurumId: 'k2', tehlikeSinifi: 'cokTehlikeli', calisanSayisi: 20,
      onayYetkilisiId: '', uzmanGorevlendirmeleri: [{ kullaniciId: 'ua2', aktif: true }] },
    { id: 'b1', ad: 'Sentetik B1', kurumId: 'k2', tehlikeSinifi: 'cokTehlikeli', calisanSayisi: 25,
      onayYetkilisiId: '', uzmanGorevlendirmeleri: [{ kullaniciId: 'ua3', aktif: true }, { kullaniciId: 'ua2', aktif: true }] }
  ];
  v.kullanicilar = [
    hesap('ua', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('ub', 'yetkili', { uzmanSinifi: 'B', kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('ua2', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k2', isyerleri: ['a2', 'b1'] }),
    hesap('ub2', 'yetkili', { uzmanSinifi: 'B', kurumId: 'k2', isyerleri: ['b1'] }),
    hesap('ua3', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k2', isyerleri: [] }),
    hesap('u-yon', 'yonetici', { kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('u-sis', 'sistemYoneticisi', {}),
    hesap('u-gor', 'goruntuleyici', { kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('u-osgb', 'osgbMuduru', { kurumId: 'k1', isyerleri: [] })
  ];
  v.personel = [
    { id: 'p-a1', isyeriId: 'a1', adSoyad: 'Sentetik Personel A1', sicil: 'S-1', durum: 'aktif' },
    { id: 'p-a1b', isyeriId: 'a1', adSoyad: 'Sentetik Personel A1B', sicil: 'S-3', durum: 'aktif' },
    { id: 'p-b1', isyeriId: 'b1', adSoyad: 'Sentetik Personel B1', sicil: 'S-2', durum: 'aktif' }
  ];
  v.talepler = [];
  v.denetim = [];
  return v;
}
function yukle() { D.yukle(JSON.parse(JSON.stringify(fikstur()))); D.kaydet(); }
function oturum(kullaniciId) {
  Y.oturumKapat();
  if (kullaniciId) { Y.oturumAc(D.kullaniciBul(kullaniciId)); }
}
function talepDurumu(id) {
  const t = D.talepBul(id);
  return t ? t.durum : 'yok';
}
function personel(adSoyad) {
  return (D.al().personel || []).filter((p) => p.adSoyad === adSoyad)[0] || null;
}
/* Bozuk/eski veri simulasyonu: A-3 sonrasi talep API'si sahipsiz ya da isyeri
   kimligi gecersiz talep OLUSTURMAZ (dogru davranis). "Bu veri zaten varsa ne
   olur" sorusunu sinamak icin depoya dogrudan yazim kullanilir. */
function hamTalep(kayit) {
  const veri = D.al();
  kayit.id = kayit.id || ISG.yeniId('tp');
  kayit.olusturma = kayit.olusturma || new Date().toISOString();
  veri.talepler = veri.talepler || [];
  veri.talepler.push(kayit);
  D.kaydet();
  return kayit;
}
function talepAc(isyeriId, adSoyad, sicil) {
  const sonuc = D.personelKaydet({ id: '', isyeriId: isyeriId, adSoyad: adSoyad, sicil: sicil || 'R', durum: 'aktif' });
  return (sonuc && sonuc.talep) || null;
}
yukle();
/* ============================================================
   A-1) Kapsam disi gorevlendirilmis uzman
   ============================================================ */
console.log('\nA-1) Kapsam disi gorevlendirilmis uzman talebi goremez ve onaylayamaz');
yukle();
oturum('ub2');
const talepB = talepAc('b1', 'A1 Talep B1', 'R-1');
const talepBId = talepB ? talepB.id : '';
ok(!!talepBId && talepDurumu(talepBId) === 'bekliyor',
  'b1 isyerinde talep olustu (B sinifi yazar)', talepBId);
ok(!personel('A1 Talep B1'), 'talep onaylanmadan kayit yazilmadi');

/* ua3: b1'e GOREVLENDIRILMIS ama veri erisimi YOK */
oturum('ua3');
ok(Y.kapsam().length === 0, 'ua3 veri kapsami bos (gorevlendirme erisim vermez)', String(Y.kapsam().length));
ok(!Y.talepler(true).some((t) => t.id === talepBId),
  'gorevli ama isyeri erisimi olmayan uzman talebi kuyrukta goremez',
  Y.talepler(true).map((t) => t.id).join(','));
ok(Y.onayYetkisi(D.talepBul(talepBId)) === false,
  'gorevli ama erisimsiz uzman onayYetkisi false');
ok(Y.izin('onayla', 'b1') === false, 'gorevli ama erisimsiz uzman izin(onayla) false');
ok(Y.izin('talepKarar', 'b1') === false, 'gorevli ama erisimsiz uzman izin(talepKarar) false');
const onayHata3 = hataMetni(() => Y.talepOnayla(talepBId, 'kapsam disi onay'));
ok(/onaylama yetkiniz yok/.test(onayHata3),
  'gorevli ama erisimsiz uzman talebi onaylayamaz', onayHata3);
const redHata3 = hataMetni(() => Y.talepReddet(talepBId, 'kapsam disi ret'));
ok(/reddetme yetkiniz yok/.test(redHata3),
  'gorevli ama erisimsiz uzman talebi reddedemez', redHata3);
ok(talepDurumu(talepBId) === 'bekliyor' && !personel('A1 Talep B1'),
  'reddedilen denemeler talebi ve veriyi degistirmedi');
ok(Y.onayDurumu('b1').onaylayanIdler.indexOf('ua3') < 0,
  'kapsam disi gorevlendirme onay mercii listesine girmez',
  Y.onayDurumu('b1').onaylayanIdler.join(','));
ok(Y.onayDurumu('b1').onaylayanIdler.indexOf('ua2') >= 0,
  'erisimli gorevlendirilmis uygun uzman onay mercii listesinde',
  Y.onayDurumu('b1').onaylayanIdler.join(','));
ok(Y.onayDurumu('b1').uyarilar.some((u) => u.kod === 'atama-kapsam'),
  'kapsam disi gorevlendirme tek uyari kaynagindan bildirilir');

/* Erisimli ve gorevlendirilmis uygun uzman kendi kapsamindaki talebi gorur */
oturum('ua2');
ok(Y.kapsam().indexOf('b1') >= 0, 'ua2 kapsami b1 iceriyor', Y.kapsam().join(','));
ok(Y.talepler(true).some((t) => t.id === talepBId),
  'erisimli gorevlendirilmis uygun uzman talebi gorur');
ok(Y.onayYetkisi(D.talepBul(talepBId)) === true,
  'erisimli gorevlendirilmis uygun uzman onayYetkisi true');
ok(Y.izin('onayla', 'b1') === true, 'erisimli gorevlendirilmis uygun uzman izin(onayla) true');

/* Baska isyerine ait talep, isyeri kimligi degistirilerek onaylanamaz */
const talepA = (function () { oturum('ub'); return talepAc('a1', 'A1 Talep A1', 'R-2'); })();
const talepAId = talepA ? talepA.id : '';
ok(!!talepAId, 'a1 isyerinde de talep olustu', talepAId);
oturum('ua2');
const sahteTalepB = Object.assign({}, D.talepBul(talepAId), { isyeriId: 'b1', kullaniciId: 'ub' });
ok(Y.onayYetkisi(sahteTalepB) === false,
  'talep nesnesindeki isyeri kimligi degistirilerek baska isyerinin talebi onaylanamaz');
const sahteOnay = hataMetni(() => Y.talepOnayla(talepAId, 'sahte kimlikli onay'));
ok(/onaylama yetkiniz yok/.test(sahteOnay),
  'talepOnayla depodaki gercek isyerine gore karar verir', sahteOnay);
ok(talepDurumu(talepAId) === 'bekliyor', 'sahte kimlikli onay denemesi talebi kapatmadi');
oturum('ua');
const sahteTalepB2 = Object.assign({}, D.talepBul(talepBId), { isyeriId: 'a1', kullaniciId: 'ub2' });
ok(Y.onayYetkisi(sahteTalepB2) === false,
  'ters yon: kapsam disi isyeri kimligi uydurularak b1 talebi onaylanamaz');
const depodaOlmayan = hataMetni(() => Y.onayYetkisi({ id: 'tp-olmayan', isyeriId: 'a1', kullaniciId: 'ub' }));
ok(depodaOlmayan === '' && Y.onayYetkisi({ id: 'tp-olmayan', isyeriId: 'a1', kullaniciId: 'ub' }) === false,
  'depoda bulunmayan talep kimligi icin onay yetkisi yok (fail-closed)');

/* talepler() kapsam disi kayit dondurmez: kapsam sonradan daraltilirsa kendi
   talebi bile gorunmez */
oturum('ub2');
ok(Y.talepler(true).some((t) => t.id === talepBId), 'erisimli yazar kendi talebini gorur');
const ub2Kayit = D.kullaniciBul('ub2');
ub2Kayit.isyerleri = [];
D.kaydet();
ok(!Y.talepler(true).some((t) => t.id === talepBId),
  'talepler() kapsam disi kaydi sonuc kumesine dahil etmez (kendi talebi dahil)');
ub2Kayit.isyerleri = ['b1'];
D.kaydet();

/* Olumlu akis: dogru onaylayici talebi uygular */
oturum('ua2');
Y.talepOnayla(talepBId, 'A1 dogru onay');
ok(talepDurumu(talepBId) === 'onaylandi' && !!personel('A1 Talep B1'),
  'dogru onaylayici akisi uctan uca calisti');
/* ============================================================
   A-2) Sahipsiz talep ve kendi islemini onaylama
   ============================================================ */
console.log('\nA-2) Sahipsiz talep ve kendi islemini onaylama');
yukle();
const GECERSIZ_SAHIP = [
  ['bos metin', ''], ['yalniz bosluk', '   '], ['null', null], ['undefined', undefined],
  ['sayi', 123], ['nesne', {}], ['dizi', ['ub']], ['mantiksal', true]
];
GECERSIZ_SAHIP.forEach(function (cift) {
  const etiket = cift[0];
  const deger = cift[1];
  const adSoyad = 'A2 Sahipsiz ' + etiket;
  const talep = hamTalep({
    kullaniciId: deger, kullaniciAd: 'Sahipsiz', isyeriId: 'a1',
    modul: 'personel', kayitId: '', islemTuru: 'ekle', etiket: 'Sahipsiz talep',
    ozet: 'Sahipsiz talep', durum: 'bekliyor',
    eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: adSoyad, sicil: 'X-' + etiket, durum: 'aktif' }] }
  });
  ['ua', 'u-sis'].forEach(function (hesapId) {
    oturum(hesapId);
    ok(Y.onayYetkisi(D.talepBul(talep.id)) === false,
      hesapId + ': sahipsiz talep (' + etiket + ') icin onayYetkisi false');
    const onayHata = hataMetni(() => Y.talepOnayla(talep.id, 'deneme'));
    ok(/sahibi kimliği geçersiz/.test(onayHata),
      hesapId + ': sahipsiz talep (' + etiket + ') onaylanamaz', onayHata);
    const retHata = hataMetni(() => Y.talepReddet(talep.id, 'deneme'));
    ok(/reddetme yetkiniz yok/.test(retHata),
      hesapId + ': sahipsiz talep (' + etiket + ') reddedilemez', retHata);
    ok(talepDurumu(talep.id) === 'bekliyor' && !personel(adSoyad),
      hesapId + ': sahipsiz talep (' + etiket + ') ne karara baglandi ne veri yazdi');
  });
});
oturum('ua');
ok(!personel('A2 Sahipsiz bos metin'),
  'sahipsiz taleplerin hicbiri kayit yazmadi');

/* Kendi talebini onaylama yasagi butun onay yollarinda */
oturum('ub');
const kendiTalep = talepAc('a1', 'A2 Kendi Kayit', 'R-9');
const kendiId = kendiTalep ? kendiTalep.id : '';
ok(!!kendiId, 'kendi talebi olusturuldu', kendiId);
ok(Y.onayYetkisi(D.talepBul(kendiId)) === false, 'yazar kendi talebine onay yetkisi alamaz');
const kendiOnay = hataMetni(() => Y.talepOnayla(kendiId, 'kendi onayi'));
ok(/Kendi oluşturduğunuz/.test(kendiOnay),
  'kullanici kendi talebini onaylayamaz (talepOnayla)', kendiOnay);
const kendiKarar = hataMetni(() => D.talepKarar(kendiId, 'onaylandi', 'Sahte', 'kendi', 'u-sis'));
ok(/Kendi oluşturduğunuz/.test(kendiKarar),
  'dogrudan depo talepKarar ile kendi talebi onaylanamaz', kendiKarar);
ok(talepDurumu(kendiId) === 'bekliyor' && !personel('A2 Kendi Kayit'),
  'kendi onayi ne talebi kapatti ne veri yazdi');
const kendiGeriCek = D.talepKarar(kendiId, 'reddedildi', 'ub', 'geri cekme', 'u-baskasi');
ok(!!kendiGeriCek && talepDurumu(kendiId) === 'reddedildi',
  'sahip kendi talebini geri cekebilir (K korunur)');
ok(kendiGeriCek && kendiGeriCek.kararVerenId === 'ub',
  'karar veren kimligi oturumdan yazildi (sahtelenemez)',
  kendiGeriCek && kendiGeriCek.kararVerenId);

/* Dogrudan depo talepKaydet: eksik/sahte sahip guvenli istisna olusturmaz */
oturum('ub');
const sahteSahip = hataMetni(() => D.talepKaydet({
  kullaniciId: 'ua', isyeriId: 'a1', etiket: 'Sahte sahip', ozet: 'Sahte sahip',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'A2 Sahte Sahip' }] }
}));
ok(/kendi hesabınız adına/.test(sahteSahip),
  'dogrudan talepKaydet baska hesap adina talep acamaz', sahteSahip);
const sahipsizKaydet = hataMetni(() => D.talepKaydet({
  kullaniciId: '', isyeriId: 'a1', etiket: 'Sahipsiz', ozet: 'Sahipsiz',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'A2 Sahipsiz Kaydet' }] }
}));
ok(/sahibi kimliği geçersiz/.test(sahipsizKaydet),
  'dogrudan talepKaydet sahipsiz talep acamaz', sahipsizKaydet);
const sahipsizSessiz = hataMetni(() => D.talepKaydet({ kullaniciId: undefined, isyeriId: 'a1', eylem: {} }));
ok(/sahibi kimliği geçersiz/.test(sahipsizSessiz),
  'dogrudan talepKaydet undefined sahiple talep acamaz', sahipsizSessiz);

/* Kuyruk butunlugu: istemci durum/karar alanlarini yazamaz, kayit ezilemez */
const zorlanmis = D.talepKaydet({
  kullaniciId: 'ub', isyeriId: 'a1', durum: 'onaylandi', kararTarihi: '2020-01-01',
  kararVerenId: 'ua', eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'A2 Zorlanmis' }] }
});
ok(!!zorlanmis && zorlanmis.durum === 'bekliyor' && !zorlanmis.kararTarihi && !zorlanmis.kararVerenId,
  'talepKaydet daima bekliyor uretir; karar alanlari istemciden yazilamaz');
const ezme = hataMetni(() => D.talepKaydet({
  id: kendiId, kullaniciId: 'ub', isyeriId: 'a1', eylem: {}
}));
ok(/Var olan talep/.test(ezme), 'talepKaydet var olan talebi ezemez', ezme);
ok(talepDurumu(kendiId) === 'reddedildi', 'ezme denemesi kaydi degistirmedi');
/* ============================================================
   A-3) Talep islemleri merkezi yetkilendirmeye alindi
   ============================================================ */
console.log('\nA-3) talepKaydet / talepKarar / talepDurum / talepSil merkezi kapida');
yukle();
oturum('ub2');
const talep3 = talepAc('b1', 'A3 Talep', 'R-3');
const talep3Id = talep3 ? talep3.id : '';
ok(!!talep3Id && talepDurumu(talep3Id) === 'bekliyor', 'A-3 icin talep olustu', talep3Id);

/* 1) Yetkisiz kullanici talep olusturamaz */
oturum('u-gor');
const gorKaydet = hataMetni(() => D.talepKaydet({ kullaniciId: 'u-gor', isyeriId: 'a1', eylem: {} }));
ok(/Salt okunur/.test(gorKaydet), 'goruntuleyici talep olusturamaz', gorKaydet);
oturum('u-osgb');
const osgbKaydet = hataMetni(() => D.talepKaydet({ kullaniciId: 'u-osgb', isyeriId: 'a1', eylem: {} }));
ok(/Salt okunur/.test(osgbKaydet), 'OSGB Muduru talep olusturamaz', osgbKaydet);
const osgbKarar = hataMetni(() => D.talepKarar(talep3Id, 'onaylandi', 'u-osgb', 'deneme', 'u-osgb'));
ok(/Salt okunur/.test(osgbKarar), 'OSGB Muduru talep karari veremez', osgbKarar);
const osgbSil = hataMetni(() => D.talepSil(talep3Id));
ok(/Salt okunur/.test(osgbSil), 'OSGB Muduru talep silemez', osgbSil);

/* 2) Yetkisiz kullanici karar veremez */
oturum('u-gor');
const gorKarar = hataMetni(() => D.talepKarar(talep3Id, 'onaylandi', 'u-gor', 'deneme', 'u-gor'));
ok(/Salt okunur/.test(gorKarar), 'goruntuleyici talebi karara baglayamaz', gorKarar);
oturum('ub');
const yazarKarar = hataMetni(() => D.talepKarar(talep3Id, 'onaylandi', 'ub', 'deneme', 'ua2'));
ok(/karar verme yetkiniz yok/.test(yazarKarar),
  'onay yetkisi olmayan yetkili karar veremez', yazarKarar);
const gecersizKarar = hataMetni(() => D.talepKarar(talep3Id, 'uygulaniyor', 'ua2', 'deneme', 'ua2'));
ok(/Geçersiz talep kararı/.test(gecersizKarar),
  'talepKarar yalniz onaylandi/reddedildi kabul eder', gecersizKarar);
ok(talepDurumu(talep3Id) === 'bekliyor', 'yetkisiz karar denemeleri talebi kapatmadi');

/* 3) Yetkisiz kullanici talep durumunu degistiremez */
oturum('u-gor');
const gorDurum = hataMetni(() => D.talepDurum(talep3Id, 'uygulaniyor'));
ok(/işlem yapma yetkiniz yok/.test(gorDurum),
  'goruntuleyici talep durumunu degistiremez', gorDurum);
oturum('ub');
const yazarDurum = hataMetni(() => D.talepDurum(talep3Id, 'uygulaniyor'));
ok(/işlem yapma yetkiniz yok/.test(yazarDurum),
  'onay yetkisi olmayan yetkili talep durumunu degistiremez', yazarDurum);
oturum('ua2');
const karaDurum = hataMetni(() => D.talepDurum(talep3Id, 'onaylandi'));
ok(/ara durum/.test(karaDurum),
  'onay karari talepDurum ile verilemez (yalniz ara durum)', karaDurum);
ok(talepDurumu(talep3Id) === 'bekliyor', 'yetkisiz durum denemeleri iz birakmadi');

/* 4) Yetkisiz kullanici talep silemez */
oturum('u-gor');
const gorSil = hataMetni(() => D.talepSil(talep3Id));
ok(/Salt okunur/.test(gorSil), 'goruntuleyici talep silemez', gorSil);
oturum('ub');
const yazarSil = hataMetni(() => D.talepSil(talep3Id));
ok(/silme yetkiniz yok/.test(yazarSil), 'onay yetkisi olmayan yetkili talep silemez', yazarSil);
ok(!!D.talepBul(talep3Id), 'yetkisiz silme denemeleri talebi silmedi');

/* 5) Dogrudan depo cagrisi oturumsuz merkezi yetkiyi atlayamaz */
Y.oturumKapat();
['talepKaydet', 'talepKarar', 'talepDurum', 'talepSil'].forEach(function (ad) {
  const args = ad === 'talepKaydet'
    ? [{ kullaniciId: 'ua', isyeriId: 'a1', eylem: {} }]
    : ad === 'talepKarar'
      ? [talep3Id, 'onaylandi', 'ua2', 'deneme', 'ua2']
      : ad === 'talepDurum' ? [talep3Id, 'uygulaniyor'] : [talep3Id];
  const hata = hataMetni(() => D[ad].apply(D, args));
  ok(/oturum/i.test(hata), 'oturumsuz ' + ad + ' reddedildi', hata);
});
ok(talepDurumu(talep3Id) === 'bekliyor', 'oturumsuz cagrilar talebi degistirmedi');

/* 6) Yetkili kullanici yalniz izinli isyerinde islem yapabilir */
oturum('ua');
ok(Y.kapsam().join(',') === 'a1', 'ua kapsami yalniz a1', Y.kapsam().join(','));
const uaKarar = hataMetni(() => D.talepKarar(talep3Id, 'onaylandi', 'ua', 'deneme', 'ua'));
ok(/karar verme yetkiniz yok/.test(uaKarar),
  'kapsam disi isyerinin talebine karar verilemez', uaKarar);
const uaSil = hataMetni(() => D.talepSil(talep3Id));
ok(/silme yetkiniz yok/.test(uaSil), 'kapsam disi talep silinemez', uaSil);
const uaKaydet = hataMetni(() => D.talepKaydet({ kullaniciId: 'ua', isyeriId: 'b1', eylem: {} }));
ok(/kapsamınızda değil/.test(uaKaydet),
  'kapsam disi isyeri icin talep olusturulamaz', uaKaydet);

/* 7) Yetkili akis: dogru onaylayan karar verir, kimlik sahtelenemez */
oturum('ua2');
ok(Y.izin('onayla', 'b1') === true, 'erisimli onaylayici b1 icin onay izni alir');
Y.talepOnayla(talep3Id, 'A3 dogru onay');
ok(talepDurumu(talep3Id) === 'onaylandi' && !!personel('A3 Talep'),
  'onaylayici akisi uctan uca calisti');
oturum('ub2');
const talep4 = talepAc('b1', 'A3 Talep 2', 'R-4');
const talep4Id = talep4 ? talep4.id : '';
oturum('ua2');
const kararSonuc = D.talepKarar(talep4Id, 'onaylandi', 'Sahte Ad', 'not', 'u-sahte');
ok(!!kararSonuc && kararSonuc.kararVerenId === 'ua2' && kararSonuc.kararVeren === 'Sentetik ua2',
  'dogrudan talepKarar kapisi: karar veren kimligi oturumdan yazilir',
  kararSonuc && kararSonuc.kararVerenId);

/* 8) Sahip yalniz kendi talebinin ara durumunu degistirebilir */
oturum('ub2');
const talep5 = talepAc('b1', 'A3 Talep 3', 'R-5');
const talep5Id = talep5 ? talep5.id : '';
oturum('ub2');
ok(!!D.talepDurum(talep5Id, 'uygulaniyor') && talepDurumu(talep5Id) === 'uygulaniyor',
  'sahip kendi talebinin ara durumunu degistirebilir (kilit senaryosu)');
ok(!!D.talepDurum(talep5Id, 'bekliyor') && talepDurumu(talep5Id) === 'bekliyor',
  'sahip kilidi geri alabilir');
Y.talepReddet(talep5Id, 'geri cekme');
ok(talepDurumu(talep5Id) === 'reddedildi', 'sahip kendi talebini geri cekebilir');
/* ============================================================
   A-4) Hedef isyeri cozulemediginde dogrudan yazma kapali
   ============================================================ */
console.log('\nA-4) Hedef isyeri cozulemeyen yazma ve sahte isyeri kimligi');
yukle();
const GECERSIZ_ISYERI = [
  ['bos metin', ''], ['yalniz bosluk', '   '], ['null', null], ['undefined', undefined],
  ['sayi', 123], ['nesne', {}], ['dizi', ['a1']], ['mantiksal', true], ['NaN', NaN]
];
['u-yon', 'u-sis', 'ua'].forEach(function (hesapId) {
  oturum(hesapId);
  GECERSIZ_ISYERI.forEach(function (cift) {
    const etiket = cift[0];
    const adSoyad = 'A4 Gecersiz ' + etiket;
    const hata = hataMetni(() => D.personelKaydet({
      id: '', isyeriId: cift[1], adSoyad: adSoyad, sicil: 'Z', durum: 'aktif'
    }));
    ok(/Hedef işyeri belirlenemedi/.test(hata) && !personel(adSoyad),
      hesapId + ': gecersiz isyeri kimligi (' + etiket + ') yazmayi engelledi', hata);
  });
});
oturum('u-sis');
ok((D.al().personel || []).filter((p) => String(p.adSoyad || '').indexOf('A4 Gecersiz') === 0).length === 0,
  'gecersiz isyerli denemelerden hicbir kayit olusmadi');

/* Kayit bulunamazsa yazma yapilmaz */
oturum('u-yon');
const bulunmayan = hataMetni(() => D.personelSil('p-olmayan-kayit'));
ok(/Hedef işyeri belirlenemedi/.test(bulunmayan),
  'kaydi bulunamayan silme reddedildi', bulunmayan);
oturum('u-sis');
const bulunmayanSis = hataMetni(() => D.personelSil('p-olmayan-kayit'));
ok(/Hedef işyeri belirlenemedi/.test(bulunmayanSis),
  'sistem geneli yetkili de bulunmayan kaydi silemez', bulunmayanSis);

/* Kayit baska isyerine aitse yazma yapilmaz; sahte isyeri kimligi ise yaramaz */
oturum('u-yon');
const kapsamDisiKayit = hataMetni(() => D.personelKaydet({
  id: 'p-b1', isyeriId: 'b1', adSoyad: 'A4 Ele Gecirme', sicil: 'Z', durum: 'aktif'
}));
ok(/başka bir işyerine ait|kapsamınızda değil/.test(kapsamDisiKayit),
  'baska isyerinin kaydi guncellenemedi', kapsamDisiKayit);
const sahteIsyeri = hataMetni(() => D.personelKaydet({
  id: 'p-b1', isyeriId: 'a1', adSoyad: 'A4 Sahte Isyeri', sicil: 'Z', durum: 'aktif'
}));
ok(/başka bir işyerine ait/.test(sahteIsyeri),
  'sahte isyeri kimligiyle baska isyerinin kaydi degistirilemedi', sahteIsyeri);
oturum('u-sis');
const sahteSis = hataMetni(() => D.personelKaydet({
  id: 'p-b1', isyeriId: 'a1', adSoyad: 'A4 Sahte Sis', sicil: 'Z', durum: 'aktif'
}));
ok(/başka bir işyerine ait/.test(sahteSis),
  'sistem geneli yetkili de sahte isyeri kimligiyle kaydi degistiremez', sahteSis);
oturum('ua');
const sahteUzman = hataMetni(() => D.personelKaydet({
  id: 'p-b1', isyeriId: 'a1', adSoyad: 'A4 Sahte Uzman', sicil: 'Z', durum: 'aktif'
}));
ok(/başka bir işyerine ait/.test(sahteUzman),
  'dogrudan yazan uzman da sahte isyeri kimligiyle kaydi degistiremez', sahteUzman);
oturum('u-sis');
const b1Kayit = (D.al().personel || []).filter((p) => p.id === 'p-b1')[0];
ok(!!b1Kayit && b1Kayit.isyeriId === 'b1' && b1Kayit.adSoyad === 'Sentetik Personel B1',
  'gercek kayit degismedi',
  b1Kayit && (b1Kayit.isyeriId + ' / ' + b1Kayit.adSoyad));

/* Sinirli yonetici kapsam disi isyerine yazamaz */
oturum('u-yon');
const kapsamDisi = hataMetni(() => D.personelKaydet({
  id: '', isyeriId: 'a2', adSoyad: 'A4 Kapsam Disi', sicil: 'Z', durum: 'aktif'
}));
ok(/kapsamınızda değil/.test(kapsamDisi) && !personel('A4 Kapsam Disi'),
  'sinirli yonetici kapsam disi isyerine yazamadi', kapsamDisi);

/* Olumlu regresyon: dogru hedefli yazmalar calismaya devam ediyor */
oturum('u-yon');
const yonYazim = D.personelKaydet({
  id: '', isyeriId: 'a1', adSoyad: 'A4 Yonetici Dogrudan', sicil: 'S-10', durum: 'aktif'
});
ok(!!yonYazim && !!personel('A4 Yonetici Dogrudan'),
  'sinirli yonetici kendi isyerine yazmaya devam ediyor');
oturum('ua');
const uzmanYazim = D.personelKaydet({
  id: '', isyeriId: 'a1', adSoyad: 'A4 Uzman Dogrudan', sicil: 'S-9', durum: 'aktif'
});
ok(!!uzmanYazim && !uzmanYazim.bekliyor && !!personel('A4 Uzman Dogrudan'),
  'erisimli A sinifi uzman kendi isyerine dogrudan yazmaya devam ediyor');
oturum('u-yon');
const kismi = D.personelKaydet({ id: 'p-a1b', adSoyad: 'A4 Kismi Guncelleme' });
ok(!!kismi && kismi.id === 'p-a1b',
  'isyeri alani gonderilmeyen kismi guncelleme gercek kayittan cozuldu');

console.log('\nPASS: ' + gecen + ' / FAIL: ' + kalan);
if (kalan) { process.exitCode = 1; }
console.log(process.exitCode ? '\nF2-10 A1-A4 TESTLERI BASARISIZ' : '\nTUM F2-10 A1-A4 TESTLERI GECTI');
pencere.close(); /* jsdom zamanlayicilari process'i ayakta tutmasin */
process.exit(process.exitCode || 0);





