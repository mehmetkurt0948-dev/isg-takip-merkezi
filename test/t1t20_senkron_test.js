/* ISG Takip Merkezi — T1–T20 kayıt bazlı eşitleme davranış testi.
   Kapsam: iki cihazın (yerel depo ↔ bulut satırı) kayıt kayıt birleşmesi.
   Ölçülen sözleşme `ISG.depo.birlestir(yerel, uzak)` çıktısıdır:
     - hangi kayıt kazanır (damga / silme mezar taşı),
     - `yerelFazla` (buluta yazılacak yenilik) ve `uzakFazla` (cihaza inecek
       yenilik) bayrakları,
     - ayarların tek nesne olarak "en son değişen taraf" kuralıyla gelmesi,
     - mezar taşı ömrü (MEZAR_OMRU_GUN = 120) ve budamanın yalnız kaydet()
       sırasında yapılması.

   T listesi:
     T1  İlk eşitleme: bulut boş, yerelde tek kayıt
     T2  Yeni cihaz: yerel boş, bulutta tek kayıt
     T3  Çevrimdışı eklemeler: iki tarafta farklı kayıtlar
     T3b Kalıcılık: kaydet() → localStorage → damga
     T4  Aynı kimlik, bulut daha yeni
     T5  Aynı kimlik, yerel daha yeni
     T6  Aynı kimlik, eşit damga (bulut kopyası kazanır)
     T7  Bulutta silme (mezar taşı) yerel kaydı düşürür
     T8  Yerelde silme buluta taşınır (yerelFazla)
     T9  Silinen kaydın yeniden oluşturulması (daha yeni damga kazanır)
     T10 Eşit damgada silme kazanır
     T11 Aynı kimlik iki cihazda farklı içerikle (kopya çoğalmaz)
     T12 Aynı işyerinde iki cihazın eklediği farklı personel
     T13 Mükerrer kimlik: yerel tekilleşir, bulut tarafı olduğu gibi taşınır
     T14 Kimliksiz kayıt: yerel kopya düşer, bulut kopyası korunur
     T15 Alan düzeyi birleşme yok (kayıt bütün olarak kazanır)
     T16 Ayar çakışması: en yeni ayar bloğu bütün olarak kazanır
     T17 Ayar damgası eşitse bulut kazanır
     T18 Eşit veride iki bayrak da false (idempotent)
     T19 Yalnız mezar taşı farkı: silme senkronlanır, ikinci tur sessiz
     T20 Mezar taşı ömrü: 121 gün budanır, 119 gün kalır; birleşim yaşa bakmaz

   Not: T1–T19 yerel fixture'larla çalışır ve global depoya dokunmaz.
   T3b ile T20'nin davranış kısmı global depoyu kullanır; bu yüzden en sonda
   koşar. Çalıştırma: node test/t1t20_senkron_test.js */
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
  if (kosul) { gecen += 1; } else { kalan += 1; process.exitCode = 1; }
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad
    + (deger === undefined || deger === null || deger === '' ? '' : ' [' + deger + ']'));
  return !!kosul;
}

/* 1) Üretim sayfasıyla aynı sıra yüklenir. Ağ erişimi takılır: test
      senaryoları yalnız yerel birleştirme fonksiyonunu ölçer. */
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
pencere.fetch = function () {
  return Promise.reject(new TypeError('Failed to fetch'));
};

ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));
const ISG = pencere.ISG;
if (!ISG || !ISG.depo || typeof ISG.depo.birlestir !== 'function') {
  console.error('FAIL: ISG.depo yuklenmedi');
  process.exit(1);
}
/* Açılışta gömülü kimlikle başlayan bulut turu bu testte ölçülmez. */
if (ISG.bulut && typeof ISG.bulut.kapat === 'function') { ISG.bulut.kapat(); }

/* ---------- Yardımcılar ---------- */

/* Sabit olusturma: iki tarafın özeti yalnız senaryodan gelen farkla ayrışsın. */
function sablon() {
  const veri = ISG.BOS_VERI();
  veri.olusturma = '2026-01-01T00:00:00.000Z';
  return veri;
}

/* Depo ile aynı normalizasyondan (veriTamamla) geçmiş taraf üretir:
   iki taraf da aynı biçimde olduğunda bayraklar yalnız gerçek farkı gösterir. */
function taraf(ek) {
  const veri = sablon();
  Object.keys(ek || {}).forEach((anahtar) => { veri[anahtar] = ek[anahtar]; });
  return ISG.depo.birlestir(veri, JSON.parse(JSON.stringify(veri))).veri;
}

/* Normalizasyonsuz ham veri: mükerrer/kimliksiz kayıt davranışı için. */
function ham(ek) {
  const veri = sablon();
  Object.keys(ek || {}).forEach((anahtar) => { veri[anahtar] = ek[anahtar]; });
  return veri;
}

const t1 = '2026-03-01T00:00:00.000Z';
const t2 = '2026-03-02T00:00:00.000Z';
const t3 = '2026-03-03T00:00:00.000Z';
const t4 = '2026-03-04T00:00:00.000Z';

function egitim(id, ad, guncelleme) {
  return { id: id, ad: ad, tur: 'Temel eğitim', guncelleme: guncelleme || '' };
}
function kayit(veri, anahtar, id) {
  return (veri[anahtar] || []).filter((k) => k && k.id === id)[0] || null;
}
function adet(veri, anahtar, id) {
  return (veri[anahtar] || []).filter((k) => k && k.id === id).length;
}
function mezar(veri, kod) {
  return (veri.senkron && veri.senkron.silinen && veri.senkron.silinen[kod]) || '';
}
function birlesim(yerel, uzak) { return ISG.depo.birlestir(yerel, uzak); }
function kopya(deger) { return JSON.parse(JSON.stringify(deger)); }


/* ---------- T1–T19: yerel fixture'lar ---------- */

/* T1) Bulut boş: yereldeki kayıt korunur ve buluta yazılacak yenilik vardır. */
(function t1Testi() {
  const yerel = taraf({
    egitimler: [egitim('eg1', 'İlk yardım eğitimi', t1)],
    senkron: { kayit: { 'egitimler|eg1': t1 }, silinen: {}, ayarlar: '' }
  });
  const uzak = taraf({});
  const s = birlesim(yerel, uzak);
  ok(kayit(s.veri, 'egitimler', 'eg1') !== null, 'T1: bulutta olmayan yerel kayıt birleşimde korunur');
  ok(s.yerelFazla === true, 'T1: yerelFazla=true (buluta yazılacak yenilik var)', s.yerelFazla);
  ok(s.uzakFazla === false, 'T1: uzakFazla=false (cihaza inecek yenilik yok)', s.uzakFazla);
})();

/* T2) Yeni cihaz: buluttaki kayıt cihaza iner. */
(function t2Testi() {
  const yerel = taraf({});
  const uzak = taraf({ egitimler: [egitim('eg2', 'Buluttaki eğitim', t2)] });
  const s = birlesim(yerel, uzak);
  ok(kayit(s.veri, 'egitimler', 'eg2') !== null, 'T2: buluttaki kayıt birleşimde cihaza iner');
  ok(s.uzakFazla === true, 'T2: uzakFazla=true (cihaza inecek yenilik var)', s.uzakFazla);
  ok(s.yerelFazla === false, 'T2: yerelFazla=false (buluta yazılacak yenilik yok)', s.yerelFazla);
})();

/* T3) Çevrimdışı eklemeler: iki taraf da kendi kaydını eklemiş. */
(function t3Testi() {
  const yerel = taraf({ egitimler: [egitim('eg-yerel', 'Çevrimdışı yerel', t1)] });
  const uzak = taraf({ egitimler: [egitim('eg-bulut', 'Çevrimdışı bulut', t2)] });
  const s = birlesim(yerel, uzak);
  ok(kayit(s.veri, 'egitimler', 'eg-yerel') !== null
    && kayit(s.veri, 'egitimler', 'eg-bulut') !== null,
  'T3: iki tarafın çevrimdışı eklediği kayıtlar birlikte yaşar',
  (s.veri.egitimler || []).length + ' kayıt');
  ok(s.yerelFazla === true && s.uzakFazla === true,
    'T3: iki bayrak da true (iki yönde de yenilik var)', s.yerelFazla + '/' + s.uzakFazla);
})();

/* T4) Aynı kimlik: bulut kopyası daha yeni. */
(function t4Testi() {
  const yerel = taraf({ egitimler: [egitim('eg3', 'Yerel başlık', t1)] });
  const uzak = taraf({ egitimler: [egitim('eg3', 'Bulut başlığı', t2)] });
  const s = birlesim(yerel, uzak);
  const k = kayit(s.veri, 'egitimler', 'eg3');
  ok(!!k && k.ad === 'Bulut başlığı', 'T4: daha yeni damgalı bulut kopyası kazanır', k && k.ad);
  ok(adet(s.veri, 'egitimler', 'eg3') === 1, 'T4: kayıt çoğalmaz', adet(s.veri, 'egitimler', 'eg3'));
  ok(s.uzakFazla === true && s.yerelFazla === false,
    'T4: uzakFazla=true, yerelFazla=false', s.uzakFazla + '/' + s.yerelFazla);
})();

/* T5) Aynı kimlik: yerel kopya daha yeni (çevrimdışı düzenleme). */
(function t5Testi() {
  const yerel = taraf({ egitimler: [egitim('eg4', 'Yeni yerel başlık', t2)] });
  const uzak = taraf({ egitimler: [egitim('eg4', 'Eski bulut başlığı', t1)] });
  const s = birlesim(yerel, uzak);
  const k = kayit(s.veri, 'egitimler', 'eg4');
  ok(!!k && k.ad === 'Yeni yerel başlık', 'T5: daha yeni damgalı yerel kopya kazanır', k && k.ad);
  ok(s.yerelFazla === true && s.uzakFazla === false,
    'T5: yerelFazla=true, uzakFazla=false', s.yerelFazla + '/' + s.uzakFazla);
})();

/* T6) Damgalar eşit: kural gereği bulut kopyası kazanır, ikinci tur sessiz. */
(function t6Testi() {
  const yerel = taraf({ egitimler: [egitim('eg5', 'Yerel kopya', t2)] });
  const uzak = taraf({ egitimler: [egitim('eg5', 'Bulut kopyası', t2)] });
  const s = birlesim(yerel, uzak);
  const k = kayit(s.veri, 'egitimler', 'eg5');
  ok(!!k && k.ad === 'Bulut kopyası', 'T6: eşit damgada bulut kopyası kazanır', k && k.ad);
  /* Eşit damgada bulut kazanır; cihazdaki içerik değiştiği için "inecek
     yenilik var" bayrağı true kalır, buluta yazılacak bir şey yoktur. */
  ok(s.yerelFazla === false && s.uzakFazla === true,
    'T6: eşit damgada yerelFazla=false (buluta yazım yok)', s.yerelFazla + '/' + s.uzakFazla);
  ok(JSON.stringify(k) === JSON.stringify(kayit(uzak, 'egitimler', 'eg5')),
    'T6: birleşen kayıt bulut kopyasıyla birebir aynı');
})();

/* T7) Bulutta silme: mezar taşı yerel kaydı düşürür. */
(function t7Testi() {
  const yerel = taraf({ egitimler: [egitim('eg6', 'Silinecek kayıt', t1)] });
  const uzak = taraf({});
  uzak.senkron.silinen['egitimler|eg6'] = t3;
  const s = birlesim(yerel, uzak);
  ok(kayit(s.veri, 'egitimler', 'eg6') === null,
    'T7: buluttaki silme mezar taşı yerel kaydı düşürür');
  ok(mezar(s.veri, 'egitimler|eg6') === t3,
    'T7: mezar taşı birleşimde korunur (diğer cihazlara taşınır)', mezar(s.veri, 'egitimler|eg6'));
})();

/* T8) Yerelde silme: buluta taşınacak yenilik olarak görünür. */
(function t8Testi() {
  const yerel = taraf({});
  yerel.senkron.silinen['egitimler|eg7'] = t3;
  const uzak = taraf({ egitimler: [egitim('eg7', 'Bulutta duran kayıt', t1)] });
  const s = birlesim(yerel, uzak);
  ok(kayit(s.veri, 'egitimler', 'eg7') === null, 'T8: yerel silme bulut kopyasını da düşürür');
  ok(s.yerelFazla === true, 'T8: yerelFazla=true (silme buluta yazılmalı)', s.yerelFazla);
  ok(s.uzakFazla === false, 'T8: uzakFazla=false (cihaza yeni bir şey inmiyor)', s.uzakFazla);
})();

/* T9) Silinen kaydın yeniden oluşturulması: daha yeni damga mezar taşını ezer. */
(function t9Testi() {
  const yerel = taraf({ egitimler: [egitim('eg8', 'Yeniden oluşturuldu', t4)] });
  const uzak = taraf({});
  uzak.senkron.silinen['egitimler|eg8'] = t3;
  const s = birlesim(yerel, uzak);
  const k = kayit(s.veri, 'egitimler', 'eg8');
  ok(!!k && k.ad === 'Yeniden oluşturuldu',
    'T9: silme damgasından yeni kayıt mezar taşını ezer (dirilme bilinçli)', k && k.ad);
})();

/* T10) Damgalar eşitse silme kazanır (`silinme >= enYeniZaman`). */
(function t10Testi() {
  const yerel = taraf({ egitimler: [egitim('eg10', 'Eşit damgalı kayıt', t3)] });
  const uzak = taraf({});
  uzak.senkron.silinen['egitimler|eg10'] = t3;
  const s = birlesim(yerel, uzak);
  ok(kayit(s.veri, 'egitimler', 'eg10') === null,
    'T10: eşit damgada silme kaydı düşürür (silme öncelikli)');
})();

/* T11) Aynı kimlik iki cihazda farklı içerikle: kopya çoğalmaz. */
(function t11Testi() {
  const esitYerel = taraf({ egitimler: [egitim('eg11', 'A içeriği', t2)] });
  const esitUzak = taraf({ egitimler: [egitim('eg11', 'B içeriği', t2)] });
  const esit = birlesim(esitYerel, esitUzak);
  ok(adet(esit.veri, 'egitimler', 'eg11') === 1 && kayit(esit.veri, 'egitimler', 'eg11').ad === 'B içeriği',
    'T11: eşit damgada tek kayıt kalır (bulut içeriği)',
    adet(esit.veri, 'egitimler', 'eg11'));

  const yeniYerel = taraf({ egitimler: [egitim('eg11', 'A içeriği', t1)] });
  const yeniUzak = taraf({ egitimler: [egitim('eg11', 'B içeriği', t2)] });
  const yeni = birlesim(yeniYerel, yeniUzak);
  ok(adet(yeni.veri, 'egitimler', 'eg11') === 1 && kayit(yeni.veri, 'egitimler', 'eg11').ad === 'B içeriği',
    'T11: farklı damgada da tek kayıt kalır (yeni olan)',
    adet(yeni.veri, 'egitimler', 'eg11'));
})();

/* T12) Aynı işyerine iki cihazdan farklı personel: ikisi de yaşar. */
(function t12Testi() {
  const yerel = taraf({
    personel: [{ id: 'p1', adSoyad: 'Ayşe Yılmaz', isyeriId: 'iy1', guncelleme: t1 }]
  });
  const uzak = taraf({
    personel: [{ id: 'p2', adSoyad: 'Mehmet Demir', isyeriId: 'iy1', guncelleme: t2 }]
  });
  const s = birlesim(yerel, uzak);
  ok(kayit(s.veri, 'personel', 'p1') !== null && kayit(s.veri, 'personel', 'p2') !== null,
    'T12: aynı işyerinin iki farklı personel kaydı birlikte korunur',
    (s.veri.personel || []).length + ' personel');
})();

/* T13) Mükerrer kimlik: yerel taraf tekilleşir, bulut tarafı olduğu gibi taşınır. */
(function t13Testi() {
  const yerel = ham({ egitimler: [egitim('eg12', 'Birinci kopya', t2), egitim('eg12', 'İkinci kopya', t1)] });
  const s = birlesim(yerel, ham({}));
  ok(adet(s.veri, 'egitimler', 'eg12') === 1,
    'T13: yerel taraftaki mükerrer kimlik tek kayda iner', adet(s.veri, 'egitimler', 'eg12'));

  const uzak = ham({ egitimler: [egitim('eg13', 'Bulut A', t1), egitim('eg13', 'Bulut B', t2)] });
  const s2 = birlesim(ham({}), uzak);
  ok(adet(s2.veri, 'egitimler', 'eg13') === 2,
    'T13 (açık): bulut tarafındaki mükerrer kimlik olduğu gibi taşınır',
    adet(s2.veri, 'egitimler', 'eg13'));
})();

/* T14) Kimliksiz kayıt: yerel kopya birleşimde düşer, bulut kopyası korunur. */
(function t14Testi() {
  const yerel = ham({ egitimler: [{ ad: 'Kimliksiz yerel kayıt', tur: 'Temel eğitim' }] });
  const uzak = ham({
    egitimler: [
      egitim('eg14', 'Kimlikli bulut kaydı', t1),
      { ad: 'Kimliksiz bulut kaydı', tur: 'Temel eğitim' }
    ]
  });
  const s = birlesim(yerel, uzak);
  const metin = JSON.stringify(s.veri.egitimler || []);
  ok(metin.indexOf('Kimliksiz yerel kayıt') === -1,
    'T14: kimliksiz YEREL kayıt birleşimde düşer (bilinen kayıp)');
  ok(metin.indexOf('Kimliksiz bulut kaydı') !== -1,
    'T14: kimliksiz BULUT kaydı birleşimde korunur');
  ok(kayit(s.veri, 'egitimler', 'eg14') !== null, 'T14: kimlikli kayıtlar etkilenmez');
})();

/* T15) Alan düzeyi birleşme yok: kayıt bütün olarak kazanır. */
(function t15Testi() {
  const yerel = taraf({
    egitimler: [{
      id: 'eg15', ad: 'Yerel başlık', aciklama: 'Yerel açıklama', tur: 'Temel eğitim', guncelleme: t2
    }]
  });
  const uzak = taraf({
    egitimler: [{
      id: 'eg15', ad: 'Bulut başlığı', aciklama: 'Bulut açıklaması', tur: 'Temel eğitim', guncelleme: t1
    }]
  });
  const s = birlesim(yerel, uzak);
  const k = kayit(s.veri, 'egitimler', 'eg15');
  ok(!!k && k.ad === 'Yerel başlık', 'T15: kazanan kopyanın başlığı gelir', k && k.ad);
  ok(!!k && k.aciklama === 'Yerel açıklama',
    'T15 (açık): alan düzeyi birleşme yok — yeni kopyanın diğer alanları eskisini ezer', k && k.aciklama);
})();


/* T16) Ayar çakışması: ayarlar tek nesne, en yeni damgalı taraf bütün olarak kazanır. */
(function t16Testi() {
  const yerel = taraf({
    ayarlar: { yillikCalismaSaati: 2000 },
    senkron: { kayit: {}, silinen: {}, ayarlar: t2 }
  });
  const uzak = taraf({
    ayarlar: { yillikCalismaSaati: 1800, sonMevzuatKontrolu: '2026-02-01' },
    senkron: { kayit: {}, silinen: {}, ayarlar: t1 }
  });
  const s = birlesim(yerel, uzak);
  ok(s.veri.ayarlar.yillikCalismaSaati === 2000,
    'T16: en yeni damgalı yerel ayar bloğu kazanır', s.veri.ayarlar.yillikCalismaSaati);
  ok(s.veri.ayarlar.sonMevzuatKontrolu === undefined,
    'T16 (açık): ayarlar alan alan birleşmez — bulutun diğer alanı kaybolur',
    s.veri.ayarlar.sonMevzuatKontrolu);
})();

/* T17) Ayar damgası eşit: bulut kopyası kazanır. */
(function t17Testi() {
  const yerel = taraf({
    ayarlar: { yillikCalismaSaati: 2000 },
    senkron: { kayit: {}, silinen: {}, ayarlar: t2 }
  });
  const uzak = taraf({
    ayarlar: { yillikCalismaSaati: 1800 },
    senkron: { kayit: {}, silinen: {}, ayarlar: t2 }
  });
  const s = birlesim(yerel, uzak);
  ok(s.veri.ayarlar.yillikCalismaSaati === 1800,
    'T17: eşit ayar damgasında bulut ayarları kazanır', s.veri.ayarlar.yillikCalismaSaati);
})();

/* T18) Eşit veri: birleşim iki bayrağı da false bırakır. */
(function t18Testi() {
  const ayni = {
    egitimler: [egitim('eg16', 'Aynı kayıt', t2)],
    personel: [{ id: 'p3', adSoyad: 'Zeynep Kaya', isyeriId: 'iy2', guncelleme: t1 }]
  };
  const yerel = taraf(kopya(ayni));
  const uzak = taraf(kopya(ayni));
  const s = birlesim(yerel, uzak);
  ok(s.yerelFazla === false && s.uzakFazla === false,
    'T18: eşit veride iki bayrak da false (gereksiz yazma yok)',
    s.yerelFazla + '/' + s.uzakFazla);
})();

/* T19) Yalnız mezar taşı farkı: silme senkronlanır, sonraki tur sessizleşir. */
(function t19Testi() {
  const yerel = taraf({});
  yerel.senkron.silinen['egitimler|eg17'] = t3;
  const uzak = taraf({});
  const s = birlesim(yerel, uzak);
  ok(mezar(s.veri, 'egitimler|eg17') === t3 && s.yerelFazla === true,
    'T19: silme bilgisi buluta yazılacak yenilik olarak görünür', s.yerelFazla);
  ok(s.uzakFazla === false, 'T19: cihaza inecek yenilik yok', s.uzakFazla);

  const tekrar = birlesim(s.veri, kopya(s.veri));
  ok(tekrar.yerelFazla === false && tekrar.uzakFazla === false,
    'T19: silme uygulandıktan sonraki tur idempotent (iki bayrak false)',
    tekrar.yerelFazla + '/' + tekrar.uzakFazla);
})();

/* ---------- T3b + T20: global depo ---------- */

/* T3b) Kalıcılık: kaydet() kaydı damgalar ve localStorage'a yazar. */
(function t3bTesti() {
  const veri = ISG.depo.al();
  veri.egitimler.push({ id: 'eg-kalici', ad: 'Kalıcı kayıt', tur: 'Temel eğitim' });
  const yazildi = ISG.depo.kaydet();
  ok(yazildi === true, 'T3b: kaydet() kalıcı yazımı bildirir', yazildi);
  const okunan = JSON.parse(pencere.localStorage.getItem(ISG.depo.anahtar) || 'null');
  ok(!!okunan && kayit(okunan, 'egitimler', 'eg-kalici') !== null,
    'T3b: kayıt localStorage\'a yazıldı');
  ok(!!okunan && !!(okunan.senkron && okunan.senkron.kayit['egitimler|eg-kalici']),
    'T3b: kayıt değişiklik damgası aldı',
    okunan && okunan.senkron && okunan.senkron.kayit['egitimler|eg-kalici']);
})();

/* T20) Mezar taşı ömrü: eşik 120 gün, budama yalnız kaydet() sırasında. */
(function t20Testi() {
  const kaynak = dosyaOku('assets/js/depo.js');
  ok(/var MEZAR_OMRU_GUN = 120;/.test(kaynak),
    'T20: kaynakta mezar taşı ömrü 120 gün olarak tanımlı');
  ok(/if \(veri\.senkron\.silinen\[kod\] < sinir\)/.test(kaynak),
    'T20: budama "sınırdan eski" karşılaştırmasıyla yapılır');

  const gun = 24 * 60 * 60 * 1000;
  const simdi = Date.now();
  const veri = ISG.depo.al();
  veri.senkron = veri.senkron || { kayit: {}, silinen: {}, ayarlar: '' };
  veri.senkron.silinen = veri.senkron.silinen || {};
  veri.senkron.silinen['egitimler|eski-mezar'] = new Date(simdi - 121 * gun).toISOString();
  veri.senkron.silinen['egitimler|taze-mezar'] = new Date(simdi - 119 * gun).toISOString();
  ISG.depo.kaydet();
  ok(!veri.senkron.silinen['egitimler|eski-mezar'],
    'T20: 121 günlük mezar taşı kaydet() sırasında budanır');
  ok(!!veri.senkron.silinen['egitimler|taze-mezar'],
    'T20: 119 günlük mezar taşı korunur',
    veri.senkron.silinen['taze-mezar']);

  /* Budama yalnız kaydet()'te: birleşim mezar taşını yaşına bakmadan uygular.
     Yani budanmamış bir mezar taşı, ne kadar eski olursa olsun silmeyi sürdürür;
     budandıktan sonra ise silme bilgisi kaybolur (bkz. rapor, açık #4). */
  const yerel = taraf({ egitimler: [egitim('eg18', 'Eski cihaz kopyası', t1)] });
  const uzak = taraf({});
  uzak.senkron.silinen['egitimler|eg18'] = new Date(simdi - 121 * gun).toISOString();
  ok(kayit(birlesim(yerel, uzak).veri, 'egitimler', 'eg18') === null,
    'T20 (sınır): birleşim mezar taşını yaşına bakmadan uygular (budama yalnız kaydet() işi)');
})();

const basarisiz = !!process.exitCode;
console.log('T1–T20 senkron testleri: ' + gecen + ' PASS, ' + kalan + ' FAIL');
console.log(basarisiz ? 'BAZI T1–T20 SENKRON TESTLERİ BAŞARISIZ'
  : 'TÜM T1–T20 SENKRON TESTLERİ GEÇTİ');
/* jsdom penceresi zamanlayıcıları canlı tuttuğu için süreç açık kalır; kapatılır. */
pencere.close();
process.exit(basarisiz ? 1 : 0);
