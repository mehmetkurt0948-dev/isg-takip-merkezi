/* ISG Takip Merkezi — YETKİ MATRİSİ REGRESYON KİLİDİ (Modül × Rol).
   Uygulamanın kendi kaynakları (index.html + assets/js/*.js) jsdom içinde
   çalıştırılır; üretim kodu test için değiştirilmez. Tüm hesaplar, işyerleri
   ve kurumlar SENTETİKTİR; gerçek kişi/kurum verisi yoktur.

   Kilitlenen hücreler:
     - K-03=A : sistemYoneticisi ve osgbMuduru sağlık verisine HİÇBİR
                yoldan erişemez (hedefli/hedefsiz, okuma/yazma/karar).
     - K-02=A : isyeriHekimi yazar (belge + aktif görevlendirme + kapsam);
                niteliksiz yonetici yalnız okur.
     - K-01=C : isgUzmani yalnız ekle/duzenle yapar; sil/disaAktar/karar YOK.
     - O-1    : K-4 tarih penceresi (baslangic <= bugün <= bitis; boş =
                sınırsız; biçimi bozuk tarih fail-closed).
     - O-2    : hekim hedefli yazmasında AKTİF görevlendirme şartı.
     - DSP    : mevcut güvenli model — yazma/silme/dışa aktarma/karar YOK,
                okuma yönetici onaylı erişim talebine bağlı.
     - Modül  : osgbMuduru salt okunur (mesleki kayıtları yazamaz; yalnız
                kendi kurumunda işyeri kaydı açıp düzenler, işyeri SİLMEZ);
                goruntuleyici hiçbir kaydı yazamaz.
   Çalıştırma: node test/yetki_matris_test.js */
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
const SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_e, yol) {
  SCRIPTLER.push(yol);
  return _e;
});
if (SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}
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
SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const Y = ISG.yetki;
const D = ISG.depo;

/* ---------- Sentetik fikstür ----------
   İki kurum, dört işyeri. Görevlendirme kayıtları O-1/O-2 senaryolarını
   kapsar: aktif+sınırsız, pasif, süresi dolmuş, henüz başlamamış, biçimi
   bozuk tarihli. */
function hesap(id, adSoyad, ek) {
  return Object.assign({
    id: id, adSoyad: adSoyad, eposta: id + '@test.local', sifre: '1234',
    rol: 'yonetici', nitelik: '', kurumId: 'kr-1', isyerleri: [], tumIsyerleri: false, aktif: true
  }, ek || {});
}
const YETKILI_ISYERLERI = ['iy-az', 'iy-cok', 'iy-acik'];
const kullanicilar = [
  hesap('u-sis', 'Sistem Yoneticisi', { rol: 'sistemYoneticisi', tumIsyerleri: true }),
  hesap('u-osgb', 'OSGB Muduru', { rol: 'osgbMuduru', isyerleri: [] }),
  hesap('u-yon', 'Niteliksiz Yonetici', { isyerleri: YETKILI_ISYERLERI }),
  hesap('u-hekim', 'Isyeri Hekimi', {
    rol: 'yetkili', nitelik: 'isyeriHekimi', hekimBelge: 'HK-1', belgeBitis: '2099-12-31',
    isyerleri: ['iy-az']
  }),
  hesap('u-hekim-pasif', 'Pasif Atamali Hekim', {
    rol: 'yetkili', nitelik: 'isyeriHekimi', hekimBelge: 'HK-2', belgeBitis: '2099-12-31',
    isyerleri: ['iy-az']
  }),
  hesap('u-hekim-bitmis', 'Suresi Bitmis Atamali Hekim', {
    rol: 'yetkili', nitelik: 'isyeriHekimi', hekimBelge: 'HK-3', belgeBitis: '2099-12-31',
    isyerleri: ['iy-az']
  }),
  hesap('u-hekim-belgesi-gecmis', 'Belgesi Gecmis Hekim', {
    rol: 'yetkili', nitelik: 'isyeriHekimi', hekimBelge: 'HK-4', belgeBitis: '2020-01-01',
    isyerleri: ['iy-az']
  }),
  hesap('u-uz-a', 'Uzman A', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: YETKILI_ISYERLERI
  }),
  hesap('u-uz-c', 'Uzman C', {
    rol: 'yetkili', uzmanSinifi: 'C', nitelik: 'isgUzmani', isyerleri: YETKILI_ISYERLERI
  }),
  hesap('u-uz-bitmis', 'Suresi Bitmis Uzman', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: ['iy-az']
  }),
  hesap('u-uz-gelecek', 'Gelecekte Baslayan Uzman', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: ['iy-az']
  }),
  hesap('u-uz-bozuk', 'Bozuk Tarihli Uzman', {
    rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: ['iy-az']
  }),
  hesap('u-dsp', 'Diger Saglik Personeli', {
    rol: 'yetkili', nitelik: 'dsp', dspBelge: 'D-1', belgeBitis: '2099-12-31', isyerleri: ['iy-az']
  }),
  hesap('u-yetkili', 'Niteliksiz Yetkili', { rol: 'yetkili', isyerleri: ['iy-az'] }),
  hesap('u-gor', 'Goruntuleyici', { rol: 'goruntuleyici', isyerleri: ['iy-az'] })
];
const isyerleri = [
  { id: 'iy-az', ad: 'Az Tehlikeli Isyeri', kurumId: 'kr-1', tehlikeSinifi: 'Az Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-hekim', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-hekim-pasif', aktif: false, baslangic: '2026-01-01' },
      { kullaniciId: 'u-hekim-bitmis', aktif: true, baslangic: '2020-01-01', bitis: '2021-12-31' },
      { kullaniciId: 'u-hekim-belgesi-gecmis', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-uz-a', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-uz-c', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-uz-bitmis', aktif: true, baslangic: '2020-01-01', bitis: '2021-01-01' },
      { kullaniciId: 'u-uz-gelecek', aktif: true, baslangic: '2099-01-01' },
      { kullaniciId: 'u-uz-bozuk', aktif: true, baslangic: '2020-01-01', bitis: '2026-1-1' },
      { kullaniciId: 'u-dsp', aktif: true, baslangic: '2026-01-01' }
    ] },
  { id: 'iy-cok', ad: 'Cok Tehlikeli Isyeri', kurumId: 'kr-1', tehlikeSinifi: 'Cok Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-uz-a', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: 'u-uz-c', aktif: true, baslangic: '2026-01-01' }
    ] },
  /* Bos baslangic + gelecek bitis: alt uc sinirsiz, ust uc acik. */
  { id: 'iy-acik', ad: 'Acik Pencere Isyeri', kurumId: 'kr-1', tehlikeSinifi: 'Az Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-uz-a', aktif: true, baslangic: '', bitis: '2099-01-01' }
    ] },
  /* Ikinci kurum: osgbMuduru izolasyonu ve K-4 siniri icin. */
  { id: 'iy-baska', ad: 'Baska Kurum Isyeri', kurumId: 'kr-2', tehlikeSinifi: 'Az Tehlikeli', aktiv: true,
    uzmanGorevlendirmeleri: [] }
];

const baslangic = ISG.BOS_VERI();
baslangic.anaHat = 'yetki-matris-test';
baslangic.ayarlar.kurum = 'Test OSGB';
baslangic.kurumlar = [{ id: 'kr-1', ad: 'Test OSGB' }, { id: 'kr-2', ad: 'Ikinci OSGB' }];
baslangic.isyerleri = isyerleri;
baslangic.personel = [
  { id: 'p-1', sicil: 'S-1', adSoyad: 'Personel Bir', isyeriId: 'iy-az', gorev: 'Operator', aktif: true }
];
baslangic.kullanicilar = kullanicilar;
baslangic.denetim = [];
ISG.depo.geriYukle(baslangic);

function girisYap(id) {
  if (Y.oturum()) { Y.oturumKapat(); }
  pencere.location.hash = '#saglik';
  Y.oturumAc(D.kullaniciBul(id));
  return Y.oturum();
}
const EYLEMLER = ['goruntule', 'ekle', 'duzenle', 'sil', 'disaAktar', 'karar'];
const YAZMA_EYLEMLERI = ['ekle', 'duzenle', 'sil', 'disaAktar', 'karar'];
const TUM_ISYERLERI = ['iy-az', 'iy-cok', 'iy-acik', 'iy-baska'];

ok(typeof Y.saglikKarar === 'function' && typeof Y.rolTanimi === 'function' &&
  typeof D.gorevlendirmeBirlestir === 'function',
  '0) karar/rol/gorevlendirme API yuzeyi yerinde');

/* ---------- 1) K-03=A: yönetim rolleri sağlık verisine erişemez ---------- */
console.log('\n1) K-03=A: sistemYoneticisi ve osgbMuduru saglik verisi kapsami disinda');
['u-sis', 'u-osgb'].forEach(function (id) {
  girisYap(id);
  const acik = [];
  EYLEMLER.forEach(function (eylem) {
    if (Y.saglikKarar(eylem) !== false) { acik.push(eylem); }
    TUM_ISYERLERI.forEach(function (iy) {
      if (Y.saglikKarar(eylem, iy) !== false) { acik.push(eylem + '@' + iy); }
    });
  });
  ok(acik.length === 0, 'K-03=A: ' + id + ' butun saglik eylemlerinde RET', acik.join(','));
  ok(Y.saglikGoruntule() === false && Y.saglikYazarMi() === false,
    'K-03=A: ' + id + ' goruntule/yazar kapali');
  ok(hataMetni(function () { ISG.saglikTakip.listele('', ''); }).length > 0,
    'K-03=A: ' + id + ' saglik listesi okunamaz');
  ok(hataMetni(function () {
    D.saglikTakipKaydet({ id: 'sk-matris-' + id, personelId: 'p-1', isyeriId: 'iy-az', tarih: '2026-06-01' });
  }).length > 0, 'K-03=A: ' + id + ' ham depo yazmasi reddedildi');
});

/* ---------- 2) K-02=A: hekim yazar, niteliksiz yönetici yazamaz ---------- */
console.log('\n2) K-02=A: isyeriHekimi yazar, niteliksiz yonetici yalniz okur');
girisYap('u-hekim');
ok(YAZMA_EYLEMLERI.every(function (e) { return Y.saglikKarar(e, 'iy-az') === true; }),
  'K-02=A: gecerli belge + aktif gorevlendirme + kapsam -> hekim yazabilir');
ok(Y.saglikKarar('ekle', 'iy-cok') === false,
  'K-02=A: kapsam disi isyerinde hekim yazamaz');
ok(Y.saglikKarar('ekle') === true,
  'K-02=A: hedefsiz yazma sorusu kapsam doluysa acik kalir (eski sozlesme)');

girisYap('u-yon');
const yonIzin = Y.saglikIzin();
ok(yonIzin.goruntule === true && yonIzin.ekle === false && yonIzin.duzenle === false &&
  yonIzin.sil === false && yonIzin.disaAktar === false && yonIzin.karar === false,
  'K-02=A: niteliksiz yonetici yalniz goruntule iznine sahip', JSON.stringify(yonIzin));
ok(Y.saglikKarar('duzenle', 'iy-az') === false,
  'K-1: niteliksiz yonetici saglik kaydi DUZENLEME kapisini acamaz');

/* ---------- 2b) K-02 OKUMA: hekim onaysız görüntüleme ---------- */
console.log('\n2b) K-02 okuma: gecerli belgeli isyeri hekimi onaysiz goruntuler');
girisYap('u-hekim');
ok(Y.saglikKarar('goruntule', 'iy-az') === true &&
  Y.saglikIzin('goruntule', 'iy-az') === true,
  'K-02 okuma: aktif gorevlendirmeli hekim hedef isyerinde onaysiz goruntuler');
ok(Y.saglikGoruntule() === true,
  'K-02 okuma: hekim hedefsiz goruntuleme sorusunda acik (kapsamda aktif gorevlendirme var)');
ok(Y.saglikKarar('goruntule', 'iy-cok') === false,
  'K-02 okuma: kapsam disi isyerini hekim goremez (kapsam sarti korunur)');
var hekimListeHatasi = hataMetni(function () { ISG.saglikTakip.listele('', ''); });
ok(hekimListeHatasi === '',
  'K-02 okuma: hekim saglik listesini okuyabiliyor (yonetici onayi beklemeden)',
  hekimListeHatasi);
girisYap('u-hekim-pasif');
ok(Y.saglikKarar('goruntule', 'iy-az') === false && Y.saglikGoruntule() === false,
  'K-02 okuma: pasif gorevlendirmeli hekim onaysiz goremez (fail-closed)');
girisYap('u-hekim-bitmis');
ok(Y.saglikKarar('goruntule', 'iy-az') === false && Y.saglikGoruntule() === false,
  'K-02 okuma: suresi dolmus gorevlendirmeli hekim onaysiz goremez (K-4 penceresi)');
girisYap('u-hekim-belgesi-gecmis');
ok(Y.saglikKarar('goruntule', 'iy-az') === false && Y.saglikGoruntule() === false &&
  Y.saglikKarar('ekle', 'iy-az') === false,
  'K-02 okuma: belgesi gecmis hekim okuma/yazma alamaz (fail-closed)');
girisYap('u-yetkili');
ok(Y.saglikGoruntule() === false && Y.saglikKarar('goruntule', 'iy-az') === false,
  'K-01/okuma: niteliksiz yetkili onaysiz okuyamaz (hekim dali nitelik ister)');


/* ---------- 3) K-01=C: isgUzmani sınırlı yazma ---------- */
console.log('\n3) K-01=C: isgUzmani yalniz ekle/duzenle yapar');
girisYap('u-uz-a');
ok(Y.saglikKarar('ekle', 'iy-az') === true && Y.saglikKarar('duzenle', 'iy-az') === true,
  'K-01=C: A sinifi uzman az tehlikeli isyerde ekle/duzenle IZINLI');
ok(['sil', 'disaAktar', 'karar'].every(function (e) { return Y.saglikKarar(e, 'iy-az') === false; }),
  'K-01=C: uzman sil/disaAktar/karar YAPAMAZ');
ok(Y.saglikKarar('ekle') === false,
  'K-01=C: hedef isyeri yokken uzman yazamaz (fail-closed)');
girisYap('u-uz-c');
ok(Y.saglikKarar('ekle', 'iy-az') === true && Y.saglikKarar('ekle', 'iy-cok') === false,
  'K-01=C: C sinifi uzman cok tehlikeli isyerde RET (sinif yetersiz)');

/* ---------- 4) O-1 / O-2: K-4 tarih penceresi + hekim görevlendirme ---------- */
console.log('\n4) O-1/O-2: K-4 tarih penceresi paritesi');
girisYap('u-uz-bitmis');
ok(Y.saglikKarar('ekle', 'iy-az') === false && Y.saglikKarar('duzenle', 'iy-az') === false,
  'O-1: suresi dolmus gorevlendirme yazma alamiyor');
girisYap('u-uz-gelecek');
ok(Y.saglikKarar('ekle', 'iy-az') === false,
  'O-1: henuz baslamamis gorevlendirme yazma alamiyor');
girisYap('u-uz-bozuk');
ok(Y.saglikKarar('ekle', 'iy-az') === false,
  'O-1: bicimi bozuk bitis tarihi fail-closed RET');
girisYap('u-uz-a');
ok(Y.saglikKarar('ekle', 'iy-acik') === true,
  'O-1: bos baslangic + gelecek bitis (alt uc sinirsiz) yazma alabiliyor');
girisYap('u-hekim-pasif');
ok(Y.saglikKarar('ekle', 'iy-az') === false && Y.saglikKarar('karar', 'iy-az') === false,
  'O-2: pasif gorevlendirmeli hekim yazamaz/karar veremez');
girisYap('u-hekim-bitmis');
ok(Y.saglikKarar('ekle', 'iy-az') === false && Y.saglikKarar('sil', 'iy-az') === false,
  'O-2: suresi bitmis gorevlendirmeli hekim yazamaz/silemez');
girisYap('u-hekim');
ok(Y.saglikKarar('ekle', 'iy-az') === true,
  'O-2: aktif gorevlendirmeli (bitis bos = sinirsiz) hekim yazabiliyor');

const birlesik = D.gorevlendirmeBirlestir([
  { kullaniciId: 'u-x', aktif: false, baslangic: '2025-01-01', bitis: '2025-12-31' },
  { kullaniciId: 'u-x', aktif: true, baslangic: '2026-01-01', bitis: '' }
]);
ok(birlesik.length === 1 && birlesik[0].aktif === true && birlesik[0].baslangic === '2026-01-01',
  'O-1: gorevlendirmeBirlestir aktif kaydi kazaniyor', JSON.stringify(birlesik));
ok(Object.prototype.hasOwnProperty.call(birlesik[0], 'bitis') && birlesik[0].bitis === '2025-12-31',
  'O-1: kazananda bos bitis -> diger kayittaki dolu bitis korunur',
  JSON.stringify(birlesik && birlesik[0]));
const tekKayit = D.gorevlendirmeBirlestir([
  { kullaniciId: 'u-y', aktif: true, baslangic: '2026-01-01', bitis: '2027-01-01' }
]);
ok(tekKayit.length === 1 && tekKayit[0].bitis === '2027-01-01',
  'O-1: bitis alani normalize edilip korunuyor', JSON.stringify(tekKayit));

/* ---------- 5) Modül × Rol: osgbMuduru salt okunur, goruntuleyici kısıtlı --- */
console.log('\n5) Modul x Rol: osgbMuduru salt okunur, goruntuleyici kisitli');
const osgbRol = Y.rolTanimi('osgbMuduru');
ok(osgbRol.saltOkunur === true && osgbRol.yonetir === false && osgbRol.isyeriYonetir === true,
  'Rol: osgbMuduru salt okunur + yalniz isyeri kaydi yonetir');
girisYap('u-osgb');
ok(['ekle', 'duzenle', 'sil'].every(function (e) { return Y.izin(e, 'iy-az') === false; }),
  'Modul: osgbMuduru dosya kontrol / calisma plani / personel yazamaz');
ok(Y.izin('onayla', 'iy-az') === false && Y.izin('talepKarar', 'iy-az') === false,
  'Modul: osgbMuduru onay karari veremez');
ok(Y.izin('isyeriKaydet', 'iy-az') === true,
  'Modul: osgbMuduru kendi kurumundaki isyerini kaydedebilir');
ok(Y.izin('isyeriKaydet', 'iy-baska') === false,
  'K-4: osgbMuduru baska kurumun isyerine dokunamaz');
ok(Y.izin('isyeriSil', 'iy-az') === false && Y.izin('kullaniciKaydet') === false &&
  Y.izin('kurumKaydet') === false && Y.izin('sifirla') === false,
  'Modul: osgbMuduru isyeri silme / kullanici / kurum / sifirlama kapali');

const gorRol = Y.rolTanimi('goruntuleyici');
ok(gorRol.saltOkunur === true && gorRol.yonetir === false,
  'Rol: goruntuleyici salt okunur');
girisYap('u-gor');
ok(['ekle', 'duzenle', 'sil', 'onayla', 'talepKarar', 'isyeriKaydet'].every(function (e) {
  return Y.izin(e, 'iy-az') === false;
}), 'Modul: goruntuleyici hicbir kaydi yazamaz / karar veremez');

/* ---------- 6) DSP ve niteliksiz yetkili: sağlık yazması kapalı ----------- */
console.log('\n6) DSP + niteliksiz yetkili: saglik yazmasi kapali');
['u-dsp', 'u-yetkili'].forEach(function (id) {
  girisYap(id);
  ok(YAZMA_EYLEMLERI.every(function (e) { return Y.saglikKarar(e, 'iy-az') === false; }),
    'Saglik: ' + id + ' ekle/duzenle/sil/disaAktar/karar YAPAMAZ');
});
girisYap('u-dsp');
ok(Y.saglikGoruntule() === false,
  'DSP: yonetici onayli erisim talebi olmadan okuyamaz (mevcut guvenli model)');

/* ---------- 7) K-4: yönetici kapsamı ve modül yazması -------------------- */
console.log('\n7) K-4: yonetici kapsam ve modul yazmasi');
girisYap('u-yon');
ok(Y.izin('ekle', 'iy-az') === true && Y.izin('ekle', 'iy-baska') === false,
  'K-4: yonetici kapsamindaki isyerine yazar, kapsam disina yazamaz');

console.log('\nYETKI MATRISI: ' + gecen + ' PASS / ' + kalan + ' FAIL');
/* jsdom penceresi kapatılır: ekranların bıraktığı zamanlayıcılar süreci
   asmasın (p0b2_saglik_karar_test.js ile aynı desen). */
try { pencere.close(); } catch (hata) { /* yok say */ }
process.exit(process.exitCode || 0);



