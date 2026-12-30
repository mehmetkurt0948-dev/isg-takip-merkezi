/* ISG Takip Merkezi — P0-A Görev 2: uzman yetki matrisi ve gerçek kayıt testi
   Üretimin gerçek modülleri (index.html + assets/js/*.js) jsdom içinde yüklenir;
   test için üretim kodu değiştirilmez. Sentetik veri kullanılır.

   Kapsam (görev 6.1 - 6.4):
     6.1  Uzmanlık sınıfı matrisi (9 hücre) — her hücrede GERÇEK yazma
     6.2  Çoklu uzman matrisi (12 senaryo) — her uzmanın kendi işlemi ayrı
     6.3  Zorunlu negatif testler (14 madde)
     6.4  Gerçek kayıt akışı kabul testi (A + yetkili + 3 tehlike sınıfı)

   Her testte işlem öncesi/sonrası veri, oluşan talep sayısı, gerçek kayıt
   sonucu ve yetki sonucu birlikte kontrol edilir.

   Çalıştırma: node test/p0a_uzman_matris_test.js */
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
pencere.fetch = () => Promise.reject(new TypeError('test: ağ kapalı'));
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const D = ISG.depo;
const Y = ISG.yetki;

/* ---------- Sentetik kurulum ---------- */
const siteTanim = [
  /* 6.1 tek uzman — 9 hücre */
  { id: 's-a-az', tehlike: 'az', atama: ['ua1'] },
  { id: 's-a-teh', tehlike: 'tehlikeli', atama: ['ua1'] },
  { id: 's-a-cok', tehlike: 'cokTehlikeli', atama: ['ua1'] },
  { id: 's-b-az', tehlike: 'az', atama: ['ub1'] },
  { id: 's-b-teh', tehlike: 'tehlikeli', atama: ['ub1'] },
  { id: 's-b-cok', tehlike: 'cokTehlikeli', atama: ['ub1'] },
  { id: 's-c-az', tehlike: 'az', atama: ['uc1'] },
  { id: 's-c-teh', tehlike: 'tehlikeli', atama: ['uc1'] },
  { id: 's-c-cok', tehlike: 'cokTehlikeli', atama: ['uc1'] },
  /* 6.2 çok uzmanlı — 12 senaryo */
  { id: 'm-aa-cok', tehlike: 'cokTehlikeli', atama: ['ua1', 'ua2'] },
  { id: 'm-ab-cok', tehlike: 'cokTehlikeli', atama: ['ua2', 'ub2'] },
  { id: 'm-ac-cok', tehlike: 'cokTehlikeli', atama: ['ua3', 'uc2'] },
  { id: 'm-ab-teh', tehlike: 'tehlikeli', atama: ['ua3', 'ub2'] },
  { id: 'm-ac-teh', tehlike: 'tehlikeli', atama: ['ua3', 'uc2'] },
  { id: 'm-bc-teh', tehlike: 'tehlikeli', atama: ['ub3', 'uc3'] },
  { id: 'm-abc-az', tehlike: 'az', atama: ['ua4', 'ub3', 'uc3'] },
  { id: 'm-bc-az', tehlike: 'az', atama: ['ub4', 'uc4'] },
  { id: 'm-cc-az', tehlike: 'az', atama: ['uc4', 'uc5'] },
  { id: 'm-bb-cok', tehlike: 'cokTehlikeli', atama: ['ub4', 'ub5'] },
  { id: 'm-bc-cok', tehlike: 'cokTehlikeli', atama: ['ub5', 'uc5'] },
  { id: 'm-cc-teh', tehlike: 'tehlikeli', atama: ['uc6', 'uc7'] },
  /* 6.3 negatif senaryolar */
  { id: 'n-atamasiz', tehlike: 'tehlikeli', atama: [] },
  { id: 'n-pasif', tehlike: 'tehlikeli', atama: [] },
  { id: 'n-kurum', tehlike: 'tehlikeli', atama: ['uk2'] },
  { id: 'n-sinifsiz', tehlike: 'az', atama: ['usinifsiz'] },
  { id: 'n-erisimsiz', tehlike: 'tehlikeli', atama: ['ua1'] },
  { id: 'n-yabanci', tehlike: 'tehlikeli', atama: ['uk2'], kurumId: 'k2' },
  { id: 'n-degisim', tehlike: 'tehlikeli', atama: ['ua2'] },
  { id: 'n-sinif', tehlike: 'cokTehlikeli', atama: ['ua2'] }
];

const fikstur = ISG.BOS_VERI();
fikstur.kurumlar = [{ id: 'k1', ad: 'Kurum 1' }, { id: 'k2', ad: 'Kurum 2' }];
fikstur.isyerleri = siteTanim.map((tanim) => ({
  id: tanim.id, ad: 'Site ' + tanim.id, kurumId: tanim.kurumId || 'k1',
  tehlikeSinifi: tanim.tehlike, calisanSayisi: 25,
  uzmanGorevlendirmeleri: tanim.atama.map((kullaniciId) => ({ kullaniciId: kullaniciId, aktif: true }))
}));
/* Bilinçli pasif kayıt: geçmiş korunur, uzman sayılmaz. */
fikstur.isyerleri.filter((s) => s.id === 'n-pasif')[0].uzmanGorevlendirmeleri = [
  { kullaniciId: 'ua2', aktif: false, baslangic: '2025-02-01' }
];
fikstur.dosyalar = [{ id: 'd-mab', isyeriId: 'm-ab-cok', dosyaAdi: 'kontrol listesi', durum: 'incelenmedi' }];
fikstur.belgeler = [{
  id: 'bg-mab', kaynak: 'dosya', kaynakId: 'd-mab', dosyaId: 'd-mab',
  isyeriId: 'm-ab-cok', ad: 'ek.pdf', boyut: 12
}];
fikstur.ayarlar.onayModeli = '';
/* ---------- Hesaplar ---------- */
const siniflar = {
  ua1: 'A', ua2: 'A', ua3: 'A', ua4: 'A',
  ub1: 'B', ub2: 'B', ub3: 'B', ub4: 'B', ub5: 'B',
  uc1: 'C', uc2: 'C', uc3: 'C', uc4: 'C', uc5: 'C', uc6: 'C', uc7: 'C'
};
/* Erişim, işyeri kaydındaki aktif atamadan türetilir; negatif senaryolar için
   elle eklenen/çıkarılan siteler ayrıca tanımlanır (atama ≠ erişim). */
const atamali = {};
fikstur.isyerleri.forEach((site) => {
  (site.uzmanGorevlendirmeleri || []).forEach((atama) => {
    if (atama.aktif === false) { return; }
    const id = String(atama.kullaniciId);
    atamali[id] = (atamali[id] || []).concat([site.id]);
  });
});
const ekErisim = {
  ua1: ['n-atamasiz', 'n-sinifsiz'],
  ua2: ['n-degisim', 'n-sinif', 'n-pasif']
};
const erisimHaric = { ua1: ['n-erisimsiz'] };

const kullanicilar = [];
Object.keys(siniflar).forEach((id) => {
  const erisim = (atamali[id] || []).concat(ekErisim[id] || [])
    .filter((siteId) => (erisimHaric[id] || []).indexOf(siteId) < 0);
  kullanicilar.push({
    id: id, adSoyad: 'Uzman ' + id.toUpperCase(), eposta: id + '@test.local',
    sifre: 'p1', rol: 'yetkili', uzmanSinifi: siniflar[id], kurumId: 'k1',
    isyerleri: erisim, tumIsyerleri: false, aktif: true, ilkKurulum: false
  });
});
kullanicilar.push({
  id: 'usinifsiz', adSoyad: 'Sınıfsız Yetkili', eposta: 'sinifsiz@test.local',
  sifre: 'p1', rol: 'yetkili', uzmanSinifi: '', kurumId: 'k1',
  isyerleri: ['n-sinifsiz'], tumIsyerleri: false, aktif: true, ilkKurulum: false
});
kullanicilar.push({
  id: 'uk2', adSoyad: 'Kurum 2 Uzmanı', eposta: 'k2@test.local',
  sifre: 'p1', rol: 'yetkili', uzmanSinifi: 'A', kurumId: 'k2',
  isyerleri: ['n-yabanci', 'n-kurum'], tumIsyerleri: false, aktif: true, ilkKurulum: false
});
kullanicilar.push({
  id: 'ugor', adSoyad: 'Görüntüleyici', eposta: 'gor@test.local',
  sifre: 'p1', rol: 'goruntuleyici', uzmanSinifi: '', kurumId: 'k1',
  isyerleri: ['s-a-az'], tumIsyerleri: false, aktif: true, ilkKurulum: false
});
kullanicilar.push({
  id: 'uosgb', adSoyad: 'OSGB Müdürü', eposta: 'osgb@test.local',
  sifre: 'p1', rol: 'osgbMuduru', uzmanSinifi: '', kurumId: 'k1',
  isyerleri: [], tumIsyerleri: false, aktif: true, ilkKurulum: false
});
kullanicilar.push({
  id: 'uyon', adSoyad: 'Yönetici', eposta: 'yon@test.local',
  sifre: 'p1', rol: 'yonetici', uzmanSinifi: '', kurumId: 'k1',
  isyerleri: [], tumIsyerleri: true, aktif: true, ilkKurulum: false
});
fikstur.kullanicilar = kullanicilar;
D.yukle(JSON.parse(JSON.stringify(fikstur)));
D.kaydet();

/* ---------- Yardımcılar ---------- */
function oturum(kullaniciId) {
  Y.oturumKapat();
  Y.oturumAc(D.kullaniciBul(kullaniciId));
}
function personelVar(adSoyad) {
  return (D.al().personel || []).some((kayit) => kayit.adSoyad === adSoyad);
}
function talepSayisi() { return (D.al().talepler || []).length; }
function sonTalep() {
  const liste = D.al().talepler || [];
  return liste[liste.length - 1] || {};
}
let sicilSayac = 0;

/* Tek bir uzmanın GERÇEK yazma akışını çalıştırır ve sonucu doğrular.
   beklenen: 'dogrudan' | 'talep' | 'eksik' */
function yazmaDene(siteId, kullaniciId, beklenen) {
  oturum(kullaniciId);
  const mod = Y.yazmaModu(siteId);
  ok(mod === beklenen, kullaniciId + ' · ' + siteId + ' yazma modu = ' + beklenen, mod);
  if (mod !== beklenen) { return; }
  sicilSayac += 1;
  const ad = 'Matris ' + siteId + ' ' + kullaniciId + ' #' + sicilSayac;
  const oncekiTalep = talepSayisi();
  let sonuc = null;
  let hata = '';
  try {
    sonuc = D.personelKaydet({
      id: '', isyeriId: siteId, adSoyad: ad, sicil: 'M-' + sicilSayac, durum: 'aktif'
    });
  } catch (e) { hata = (e && e.message) || String(e); }
  const yazildi = personelVar(ad);
  const yeniTalep = talepSayisi();
  if (beklenen === 'dogrudan') {
    ok(!hata && yazildi, kullaniciId + ' · ' + siteId + ' kaydı GERÇEKTEN yazıldı', hata);
    ok(!sonuc || sonuc.bekliyor !== true, kullaniciId + ' · ' + siteId + ' yanıtı talep değil', hata);
    ok(yeniTalep === oncekiTalep, kullaniciId + ' · ' + siteId + ' talep oluşmadı',
      oncekiTalep + '→' + yeniTalep);
    /* 6.4: uzman rolü değişmeden (yöneticiye geçirilmeden) yazdı. */
    ok(String(D.kullaniciBul(kullaniciId).rol) === 'yetkili',
      kullaniciId + ' rolü yetkili kaldı (yöneticiye geçirilmedi)');
    return;
  }
  ok(!yazildi, kullaniciId + ' · ' + siteId + ' doğrudan yazamadı (kayıt oluşmadı)', hata);
  ok(!!sonuc && sonuc.bekliyor === true, kullaniciId + ' · ' + siteId + ' talep üretti',
    sonuc && sonuc.bekliyor);
  ok(yeniTalep === oncekiTalep + 1, kullaniciId + ' · ' + siteId + ' talep sayısı +1',
    oncekiTalep + '→' + yeniTalep);
  const talep = sonTalep();
  ok(String(talep.isyeriId) === siteId && String(talep.kullaniciId) === kullaniciId,
    kullaniciId + ' · ' + siteId + ' talep doğru işyeri/hesaba bağlandı',
    talep.isyeriId + '/' + talep.kullaniciId);
  ok(talep.durum === 'bekliyor', kullaniciId + ' · ' + siteId + ' talep beklemede', talep.durum);
  if (beklenen === 'eksik') {
    ok(sonuc && sonuc.yetkiDurumu === 'eksik',
      kullaniciId + ' · ' + siteId + ' talep "onay yetkilisi eksik" durumunda',
      sonuc && sonuc.yetkiDurumu);
  }
  return talep;
}
/* ================= 6.1 Uzmanlık sınıfı matrisi ================= */
console.log('\n6.1) Uzmanlık sınıfı × tehlike sınıfı matrisi (gerçek yazma)');
yazmaDene('s-a-az', 'ua1', 'dogrudan');
yazmaDene('s-a-teh', 'ua1', 'dogrudan');
yazmaDene('s-a-cok', 'ua1', 'dogrudan');
yazmaDene('s-b-az', 'ub1', 'dogrudan');
yazmaDene('s-b-teh', 'ub1', 'dogrudan');
yazmaDene('s-b-cok', 'ub1', 'eksik');
yazmaDene('s-c-az', 'uc1', 'dogrudan');
yazmaDene('s-c-teh', 'uc1', 'eksik');
yazmaDene('s-c-cok', 'uc1', 'eksik');

/* ================= 6.2 Çoklu uzman matrisi ================= */
console.log('\n6.2) Çoklu uzman matrisi — her uzmanın kendi işlemi');
const cokluSenaryolar = [
  ['m-aa-cok', '1) A+A / çok tehlikeli', { ua1: 'dogrudan', ua2: 'dogrudan' }],
  ['m-ab-cok', '2) A+B / çok tehlikeli', { ua2: 'dogrudan', ub2: 'talep' }],
  ['m-ac-cok', '3) A+C / çok tehlikeli', { ua3: 'dogrudan', uc2: 'talep' }],
  ['m-ab-teh', '4) A+B / tehlikeli', { ua3: 'dogrudan', ub2: 'dogrudan' }],
  ['m-ac-teh', '5) A+C / tehlikeli', { ua3: 'dogrudan', uc2: 'talep' }],
  ['m-bc-teh', '6) B+C / tehlikeli', { ub3: 'dogrudan', uc3: 'talep' }],
  ['m-abc-az', '7) A+B+C / az tehlikeli', { ua4: 'dogrudan', ub3: 'dogrudan', uc3: 'dogrudan' }],
  ['m-bc-az', '8) B+C / az tehlikeli', { ub4: 'dogrudan', uc4: 'dogrudan' }],
  ['m-cc-az', '9) C+C / az tehlikeli', { uc4: 'dogrudan', uc5: 'dogrudan' }],
  ['m-bb-cok', '10) B+B / çok tehlikeli', { ub4: 'eksik', ub5: 'eksik' }],
  ['m-bc-cok', '11) B+C / çok tehlikeli', { ub5: 'eksik', uc5: 'eksik' }],
  ['m-cc-teh', '12) C+C / tehlikeli', { uc6: 'eksik', uc7: 'eksik' }]
];
cokluSenaryolar.forEach((senaryo) => {
  console.log('  ' + senaryo[1] + ' · ' + senaryo[0]);
  Object.keys(senaryo[2]).forEach((kullaniciId) => {
    yazmaDene(senaryo[0], kullaniciId, senaryo[2][kullaniciId]);
  });
});

/* Yeterli uzmanlar birbirinden onay almaz: A+A ve A+B+C işyerlerinde
   onay listesi eşiği karşılayan TÜM uzmanlardır. */
oturum('ua1');
ok(Y.onayDurumu('m-aa-cok').onaylayanIdler.join(',') === 'ua1,ua2',
  '6.2) A+A işyerinde iki A da onay yetkilisi (birbirinden onay almaz)',
  Y.onayDurumu('m-aa-cok').onaylayanIdler.join(','));
ok(Y.onayDurumu('m-abc-az').onaylayanIdler.length === 3,
  '6.2) A+B+C az tehlikeli işyerinde üç uzman da onay yetkilisi',
  String(Y.onayDurumu('m-abc-az').onaylayanIdler.length));
ok(Y.onayDurumu('m-bb-cok').onaylayanIdler.length === 0 &&
  Y.onayDurumu('m-bb-cok').mod === 'eksik',
  '6.2) B+B çok tehlikeli işyerinde onay yetkilisi yok (talep eksik bekler)',
  Y.onayDurumu('m-bb-cok').mod);
/* ================= 6.3 Zorunlu negatif testler ================= */
console.log('\n6.3) Negatif testler');
function model(deger) {
  const veri = D.al();
  veri.ayarlar.onayModeli = deger;
  D.kaydet();
}

/* 1) A sınıfı + aktif görevlendirme yok: kapsam yedeği KALDIRILDI. */
oturum('ua1');
const atamasizDurum = Y.onayDurumu('n-atamasiz');
ok(Y.yazmaModu('n-atamasiz') === 'eksik',
  '6.3-1) A + aktif görevlendirme yok → doğrudan yazma yok (eski "kapsam" yedeği kalktı)',
  Y.yazmaModu('n-atamasiz'));
ok(atamasizDurum.mod === 'uzman-yok' && atamasizDurum.uzmanSayisi === 0,
  '6.3-1) onay hesabı boş (veri erişimi uzman sayılmıyor)', atamasizDurum.mod);
ok(atamasizDurum.uyarilar.some((u) => u.kod === 'uzman-yok'),
  '6.3-1) kritik "uzman-yok" uyarısı üretildi');
yazmaDene('n-atamasiz', 'ua1', 'eksik');
oturum('uyon');
ok(Y.gorevlendirmeEksikleri().some((k) => k.isyeriId === 'n-atamasiz'),
  '6.3-1) görevlendirmesi olmayan işyeri geçiş raporunda listelendi');

/* 2) A sınıfı + işyeri erişimi yok. */
oturum('ua1');
ok(Y.yazmaModu('n-erisimsiz') === 'kapsam-disi', '6.3-2) atanmadığı işyeri kapsam dışı',
  Y.yazmaModu('n-erisimsiz'));
const erisimHata = hataMetni(() => D.personelKaydet({
  id: '', isyeriId: 'n-erisimsiz', adSoyad: '6.3-2 kapsam dışı'
}));
ok(/kapsamınızda değil/.test(erisimHata) && !personelVar('6.3-2 kapsam dışı'),
  '6.3-2) kapsam dışı yazma reddedildi, veri değişmedi', erisimHata);

/* 3) A sınıfı + pasif görevlendirme. */
oturum('ua2');
const pasifDurum = Y.onayDurumu('n-pasif');
ok(pasifDurum.mod === 'uzman-yok' && pasifDurum.pasifAtama === 1,
  '6.3-3) pasif görevlendirme uzman sayılmıyor (geçmiş korunuyor)',
  pasifDurum.mod + '/' + pasifDurum.pasifAtama);
yazmaDene('n-pasif', 'ua2', 'eksik');

/* 4) A sınıfı + kurum uyuşmazlığı. */
const kurumSite = D.al().isyerleri.filter((s) => s.id === 'n-kurum')[0];
ok((kurumSite.uzmanGorevlendirmeleri || []).length === 0,
  '6.3-4) başka kurumun uzmanı görevlendirme olarak yazılmadı',
  String((kurumSite.uzmanGorevlendirmeleri || []).length));
ok(Y.onayDurumu('n-kurum').uzmanSayisi === 0, '6.3-4) onay hesabına kurum dışı uzman girmedi');

/* 5) A sınıfı + sınıf alanı boş (uzman niteliği yok). */
ok(Y.uzmanNitelikli(D.kullaniciBul('usinifsiz')) === false,
  '6.3-5) sınıfı boş yetkili uzman niteliği taşımıyor');
const bosSinifDurum = Y.onayDurumu('n-sinifsiz');
ok(bosSinifDurum.gecersizAtamalar.length === 1 &&
  bosSinifDurum.gecersizAtamalar[0].neden === 'rol-uygun-degil',
  '6.3-5) atama "geçersiz atama" olarak uyarıya dönüştü',
  bosSinifDurum.gecersizAtamalar.map((a) => a.neden).join(','));
yazmaDene('n-sinifsiz', 'ua1', 'eksik');

/* 6) Bir kullanıcının sınıfı başka kullanıcıya yazılmıyor + geçersiz değer reddi. */
oturum('uyon');
const ua1Kopya = JSON.parse(JSON.stringify(D.kullaniciBul('ua1')));
ua1Kopya.uzmanSinifi = 'a sınıfı';
D.kullaniciKaydet(ua1Kopya);
ok(D.kullaniciBul('ua1').uzmanSinifi === 'A', '6.3-6) "a sınıfı" tek koda (A) normalize edildi',
  D.kullaniciBul('ua1').uzmanSinifi);
ok(D.kullaniciBul('ub1').uzmanSinifi === 'B',
  '6.3-6) sınıf yalnız hedef hesaba yazıldı, başka hesap değişmedi',
  D.kullaniciBul('ub1').uzmanSinifi);
const gecersizSinif = hataMetni(() => {
  const kopya = JSON.parse(JSON.stringify(D.kullaniciBul('ua1')));
  kopya.uzmanSinifi = 'D';
  D.kullaniciKaydet(kopya);
});
ok(/A, B ya da C/.test(gecersizSinif) && D.kullaniciBul('ua1').uzmanSinifi === 'A',
  '6.3-6) geçersiz sınıf değeri reddedildi (sessizce boşaltılmadı)', gecersizSinif);
/* 7-8) Eşiği karşılamayan sınıflar (matriste ayrıntılı doğrulandı). */
oturum('ub1');
ok(Y.yazmaModu('s-b-cok') === 'eksik', '6.3-7) B sınıfı + çok tehlikeli işyeri doğrudan yazamaz',
  Y.yazmaModu('s-b-cok'));
oturum('uc1');
ok(Y.yazmaModu('s-c-teh') === 'eksik', '6.3-8) C sınıfı + tehlikeli işyeri doğrudan yazamaz',
  Y.yazmaModu('s-c-teh'));

/* 9) OSGB Müdürü salt okunur. */
oturum('uosgb');
ok(Y.yazmaModu('s-a-az') === 'red', '6.3-9) OSGB Müdürü yazma modunda salt okunur',
  Y.yazmaModu('s-a-az'));
const osgbHata = hataMetni(() => D.personelKaydet({
  id: '', isyeriId: 's-a-az', adSoyad: '6.3-9 OSGB'
}));
ok(/Salt okunur/.test(osgbHata) && !personelVar('6.3-9 OSGB'),
  '6.3-9) OSGB Müdürü yazma denemesi reddedildi', osgbHata);

/* 10) Görüntüleyici yazamaz. */
oturum('ugor');
ok(Y.yazmaModu('s-a-az') === 'red', '6.3-10) Görüntüleyici yazma modunda red',
  Y.yazmaModu('s-a-az'));
const gorHata = hataMetni(() => D.personelKaydet({
  id: '', isyeriId: 's-a-az', adSoyad: '6.3-10 Görüntüleyici'
}));
ok(/Görüntüleyici/.test(gorHata) && !personelVar('6.3-10 Görüntüleyici'),
  '6.3-10) Görüntüleyici yazma denemesi reddedildi', gorHata);

/* 11) Kendi talebini onaylama yasağı. ASKİ 1 (8689450 / 85e5123 uyarlaması):
   açık `rol` seçimi tehlike sınıfı eşiğini karşılayan GÖREVLİ uzmanı kuyruğa
   düşürmez; talep üretmek için eşiğin ALTINDAKİ uzman kullanılır
   (çok tehlikeli işyerinde B sınıfı uzman). */
model('rol');
oturum('ua1');
ok(Y.yazmaModu('s-a-az') === 'dogrudan',
  '6.3-11) ASKİ 1: rol modeli eşiği karşılayan A uzmanını kuyruğa düşürmüyor',
  Y.yazmaModu('s-a-az'));
oturum('ub1');
ok(Y.yazmaModu('s-b-cok') === 'talep', '6.3-11) rol modelinde eşik altı uzmanın yazımı talebe döner',
  Y.yazmaModu('s-b-cok'));
const kendiTalep = D.personelKaydet({
  id: '', isyeriId: 's-b-cok', adSoyad: '6.3-11 kendi talebi'
});
ok(!!kendiTalep && kendiTalep.bekliyor === true && !personelVar('6.3-11 kendi talebi'),
  '6.3-11) talep oluştu, kayıt yazılmadı');
const kendiOnay = hataMetni(() => Y.talepOnayla(kendiTalep.id, 'kendi onayım'));
ok(/Kendi oluşturduğunuz talebi onaylayamazsınız/.test(kendiOnay),
  '6.3-11) kendi talebini onaylama engellendi', kendiOnay);
model('');
oturum('ua1');
ok(Y.yazmaModu('s-a-az') === 'dogrudan', '6.3-11) işyeri modeline dönüş: doğrudan yazma geri geldi',
  Y.yazmaModu('s-a-az'));

/* 12) Başka OSGB'nin işyerine erişim yok. */
oturum('uk2');
ok(Y.yazmaModu('s-a-az') === 'kapsam-disi',
  '6.3-12) kurum 2 uzmanı kurum 1 işyerinde kapsam dışı', Y.yazmaModu('s-a-az'));
oturum('ua1');
ok(Y.yazmaModu('n-yabanci') === 'kapsam-disi',
  '6.3-12) kurum 1 uzmanı kurum 2 işyerinde kapsam dışı', Y.yazmaModu('n-yabanci'));

/* 5) Belge işlemleri: talep ile gerçek kayıt ayrımı (ekYukle/belgeYukle/ekSil). */
console.log('\n5) Belge işlemleri — gerçek sonuç ile geri bildirim sözleşmesi');
oturum('ub2');
const ekTalep = D.ekKaydet({
  kaynak: 'dosya', kaynakId: 'd-mab', isyeriId: 'm-ab-cok',
  ad: 'talep-ek.pdf', boyut: 5, tur: 'application/pdf', icerik: 'data:,x'
});
ok(!!ekTalep && ekTalep.bekliyor === true,
  '5) onaya düşen ek yükleme talep nesnesi döndürür (arayüz "yüklendi" demez)');
ok(!(D.al().belgeler || []).some((b) => b.ad === 'talep-ek.pdf'),
  '5) talep edilen belge gerçek belge listesine yazılmadı');
const ekSilTalep = D.ekSil('bg-mab');
ok(!!ekSilTalep && ekSilTalep.bekliyor === true,
  '5) ekSil dönüş değeri kaybolmuyor (talep bilgisi arayüze ulaşır)');
ok((D.al().belgeler || []).some((b) => b.id === 'bg-mab'),
  '5) talep edilen silme belgeyi kaldırmadı');
oturum('ua2');
const ekSilDogrudan = D.ekSil('bg-mab');
ok(ekSilDogrudan === undefined, '5) yetkili uzmanda ekSil doğrudan siler (talep yok)');
ok(!(D.al().belgeler || []).some((b) => b.id === 'bg-mab'), '5) doğrudan silmede belge gerçekten kaldırıldı');

/* 13) Aynı oturumda görevlendirme kaldırıldıktan sonra yazma denemesi.
       (başka cihaz/eşitleme değişikliği oturum yenilenmeden etkili olmalı) */
oturum('ua2');
ok(Y.yazmaModu('n-degisim') === 'dogrudan', '6.3-13) başlangıçta A uzman doğrudan yazıyor',
  Y.yazmaModu('n-degisim'));
const degisimSite = D.al().isyerleri.filter((s) => s.id === 'n-degisim')[0];
degisimSite.uzmanGorevlendirmeleri = degisimSite.uzmanGorevlendirmeleri.map(
  (atama) => Object.assign({}, atama, { aktif: false })
);
D.kaydet();
ok(Y.yazmaModu('n-degisim') === 'eksik',
  '6.3-13) aynı oturumda görevlendirme kaldırıldı → yetki YENİDEN değerlendirildi (doğrudan yok)',
  Y.yazmaModu('n-degisim'));
yazmaDene('n-degisim', 'ua2', 'eksik');

/* 14) Aynı oturumda uzmanlık sınıfı değiştirildikten sonra yetkinin yeniden değerlendirilmesi. */
oturum('ua2');
ok(Y.yazmaModu('n-sinif') === 'dogrudan', '6.3-14) A sınıfı çok tehlikeli işyerinde doğrudan yazıyor',
  Y.yazmaModu('n-sinif'));
const ua2Kayit = D.al().kullanicilar.filter((k) => k.id === 'ua2')[0];
ua2Kayit.uzmanSinifi = 'C';
D.kaydet();
ok(Y.yazmaModu('n-sinif') === 'eksik',
  '6.3-14) aynı oturumda sınıf C oldu → yetki yeniden hesaplandı (doğrudan yok)',
  Y.yazmaModu('n-sinif'));
ok(Y.onayDurumu('n-sinif').uzmanlar.length === 1 &&
  Y.onayDurumu('n-sinif').uzmanlar[0].uzmanSinifi === 'C',
  '6.3-14) yetki hesabı güncel sınıfı (C) okudu',
  Y.onayDurumu('n-sinif').uzmanlar.map((u) => u.uzmanSinifi).join(','));
yazmaDene('n-sinif', 'ua2', 'eksik');

console.log('\nP0-A uzman matrisi: ' + gecen + ' geçti, ' + kalan + ' başarısız');
if (ISG.bulut && typeof ISG.bulut.durdur === 'function') { ISG.bulut.durdur(); }
pencere.close();
if (kalan) { process.exitCode = 1; }
