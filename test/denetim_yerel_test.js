/* ISG Takip Merkezi — PC-T8: yerel denetim izinin eşitlemeden bağımsızlığı.
   Sözleşme kaynağı: PAKET-BC-01 §9.2 K-2 (denetim izi = yerel-only) ve
   PAKET-BC-02 MC-3 Faz 0. Ölçülen fonksiyonlar `ISG.depo.birlestir()` ile
   `ISG.depo.yukle()`; bulut gönderimi (Faz 1) bu testin kapsamı DIŞINDADIR.

   Kanıtlanmak istenen davranışlar:
     PC-T8/1 Gelen silme mezar taşı yerel denetim kaydını SİLMEZ.
     PC-T8/2 Gelen kayıt yerel denetim dizisine EKLENMEZ.
     PC-T8/3 Bulut kopyası daha yeni olsa da yerel kaydı EZMEZ.
     PC-T8/4 yukle(): buluttan gelen iz cihaz deposuna alınmaz, cihaz izi kalır.
     PC-T8/5 Karşılaştırma kararlılığı (M3): iki cihazın farklı izleri tek başına
             yeniden yazma/indirme üretmez; iz tek kopya kalır (salınım yok).
     PC-T8/6 Mevcut sözleşme korunur: 400 kayıt sınırı ve gerçek veri
             değişikliğinin hâlâ "buluta yazılacak yenilik" bildirmesi (U-15).

   Not: PC-T8/1–5 yerel fixture'larla çalışır; PC-T8/4 ve /6 gerçek depoyu
   kullandığı için en sonda koşar. Çalıştırma: node test/denetim_yerel_test.js */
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

/* 1) Üretim sayfasıyla aynı sıra yüklenir; ağ erişimi takılır. */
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
const t1 = '2026-03-01T00:00:00.000Z';
const t2 = '2026-03-02T00:00:00.000Z';
const t3 = '2026-03-03T00:00:00.000Z';

function sablon() {
  const veri = ISG.BOS_VERI();
  veri.olusturma = '2026-01-01T00:00:00.000Z';
  return veri;
}
/* Depo ile aynı normalizasyondan geçmiş taraf: bayraklar yalnız gerçek farkı
   göstersin. */
function taraf(ek) {
  const veri = sablon();
  Object.keys(ek || {}).forEach((anahtar) => { veri[anahtar] = ek[anahtar]; });
  return ISG.depo.birlestir(veri, JSON.parse(JSON.stringify(veri))).veri;
}
function iz(id, ozetMetni, tarih) {
  return { id: id, tur: 'test', islem: 'probe', ozet: ozetMetni, tarih: tarih };
}
function kimlikler(liste) {
  return (liste || []).map((kayit) => (kayit && kayit.id) || '').join(',');
}
function ozetMetni(veri, id) {
  const kayit = (veri.denetim || []).filter((k) => k && k.id === id)[0];
  return kayit ? String(kayit.ozet || '') : '';
}
function kopya(deger) { return JSON.parse(JSON.stringify(deger)); }

/* ---------- PC-T8/1: gelen mezar taşı yerel izi silmez ---------- */
(function pcT8Silme() {
  const yerel = taraf({
    denetim: [iz('dn-y', 'Yerel iz', t1)],
    senkron: { kayit: { 'denetim|dn-y': t1 }, silinen: {}, ayarlar: '' }
  });
  const uzak = taraf({
    denetim: [],
    senkron: { kayit: {}, silinen: { 'denetim|dn-y': t3 }, ayarlar: '' }
  });
  const sonuc = ISG.depo.birlestir(yerel, uzak);
  ok(kimlikler(sonuc.veri.denetim) === 'dn-y',
    'PC-T8/1 gelen mezar taşı yerel denetim kaydını SİLMEZ', kimlikler(sonuc.veri.denetim));
  ok(ozetMetni(sonuc.veri, 'dn-y') === 'Yerel iz',
    'PC-T8/1 silme sonrası yerel iz içeriği bozulmaz', ozetMetni(sonuc.veri, 'dn-y'));
  ok(sonuc.veri.senkron && sonuc.veri.senkron.silinen
    && sonuc.veri.senkron.silinen['denetim|dn-y'] === t3,
    'PC-T8/1 mezar taşı defterden sessizce atılmaz (karşılaştırma dengede kalır)',
    sonuc.veri.senkron.silinen['denetim|dn-y']);
})();

/* ---------- PC-T8/2: gelen kayıt yerel diziye eklenmez ---------- */
(function pcT8Ekleme() {
  const yerel = taraf({ denetim: [iz('dn-y', 'Yerel iz', t1)] });
  const uzak = taraf({ denetim: [iz('dn-b', 'Bulut izi', t2)] });
  const sonuc = ISG.depo.birlestir(yerel, uzak);
  ok(kimlikler(sonuc.veri.denetim) === 'dn-y',
    'PC-T8/2 gelen iz yerel diziye EKLENMEZ', kimlikler(sonuc.veri.denetim));
  ok(sonuc.veri.denetim.length === 1,
    'PC-T8/2 birleşim izi çoğaltmaz', String(sonuc.veri.denetim.length));
})();

/* ---------- PC-T8/3: bulut daha yeni olsa da ezmez ---------- */
(function pcT8Ezme() {
  const yerel = taraf({
    denetim: [iz('dn-y', 'Yerel iz', t1)],
    senkron: { kayit: { 'denetim|dn-y': t1 }, silinen: {}, ayarlar: '' }
  });
  const uzak = taraf({
    denetim: [iz('dn-y', 'BULUT IZI', t2)],
    senkron: { kayit: { 'denetim|dn-y': t2 }, silinen: {}, ayarlar: '' }
  });
  const sonuc = ISG.depo.birlestir(yerel, uzak);
  ok(ozetMetni(sonuc.veri, 'dn-y') === 'Yerel iz',
    'PC-T8/3 daha yeni bulut kopyası yerel izi EZMEZ', ozetMetni(sonuc.veri, 'dn-y'));
})();

/* ---------- PC-T8/5: senkron salınımı yok (M3) ---------- */
(function pcT8Dongu() {
  /* A cihazı kendi izini taşır, bulutta iz yok: iz korunur. */
  const aYerel = taraf({ denetim: [iz('dn-a', 'A izi', t1)] });
  const aIlk = ISG.depo.birlestir(aYerel, taraf({ denetim: [] }));
  ok(kimlikler(aIlk.veri.denetim) === 'dn-a',
    'PC-T8/5 A cihazı kendi izini korur', kimlikler(aIlk.veri.denetim));

  /* A başka bir değişiklik nedeniyle yazar; bulut artık A'nın izini taşır
     (Faz 0 gövdeyi değiştirmez — M4). */
  const bulutA = taraf({ denetim: kopya(aIlk.veri.denetim) });

  /* B cihazının izi A'nınkinden farklı: B kendi izini korur ve bu fark tek
     başına "buluta yazılacak yenilik" üretmez. */
  const bSonuc = ISG.depo.birlestir(taraf({ denetim: [iz('dn-b', 'B izi', t2)] }), bulutA);
  ok(kimlikler(bSonuc.veri.denetim) === 'dn-b',
    'PC-T8/5 B cihazının izi A\'nın iziyle değiştirilmez', kimlikler(bSonuc.veri.denetim));
  ok(bSonuc.yerelFazla === false,
    'PC-T8/5 iz farkı tek başına yeniden yazma tetiklemez (salınım yok)', String(bSonuc.yerelFazla));
  ok(bSonuc.uzakFazla === false,
    'PC-T8/5 iz farkı indirme talebi de üretmez (kararlı tur)', String(bSonuc.uzakFazla));

  /* A yeniden birleştirir: bulut B'nin izini taşısa da A kendi izini korur ve
     bekleyen yazma bayrağı kalkmaz. */
  const bulutB = taraf({ denetim: kopya(bSonuc.veri.denetim) });
  const aIkinci = ISG.depo.birlestir(aIlk.veri, bulutB);
  ok(kimlikler(aIkinci.veri.denetim) === 'dn-a',
    'PC-T8/5 A cihazı B\'nin izini içe aktarmaz', kimlikler(aIkinci.veri.denetim));
  ok(aIkinci.yerelFazla === false && aIkinci.uzakFazla === false,
    'PC-T8/5 cihazlar birbirinin izini yazıp durmaz (kararlı tur)',
    String(aIkinci.yerelFazla) + '/' + String(aIkinci.uzakFazla));

  /* Senkron defterindeki iz damgası farkı da salınım üretmez. */
  const damgali = taraf({
    denetim: [iz('dn-a', 'A izi', t1)],
    senkron: { kayit: { 'denetim|dn-a': t1 }, silinen: {}, ayarlar: '' }
  });
  const damgasizBulut = taraf({ denetim: [iz('dn-a', 'A izi', t1)] });
  const damgaSonuc = ISG.depo.birlestir(damgali, damgasizBulut);
  ok(damgaSonuc.yerelFazla === false && damgaSonuc.uzakFazla === false,
    'PC-T8/5 iz kayıt damgası farkı yazma/indirme tetiklemez',
    String(damgaSonuc.yerelFazla) + '/' + String(damgaSonuc.uzakFazla));
})();

/* ---------- PC-T8/4: yukle() buluttan iz taşımaz ---------- */
(function pcT8Yukle() {
  const depoVeri = ISG.depo.al();
  depoVeri.denetim = [iz('dn-c', 'Cihaz izi', t1)];
  ISG.depo.kaydet();
  const bulut = taraf({ denetim: [iz('dn-b', 'Bulut izi', t2)] });
  ISG.depo.yukle(kopya(bulut));
  const simdi = ISG.depo.al();
  ok(kimlikler(simdi.denetim) === 'dn-c',
    'PC-T8/4 yukle(): buluttan gelen iz YÜKLENMEZ, cihaz izi korunur', kimlikler(simdi.denetim));

  /* yukle() depo nesnesini değiştirir; ikinci ölçüm için güncel depo alınır. */
  const bosDepo = ISG.depo.al();
  bosDepo.denetim = [];
  ISG.depo.kaydet();
  ISG.depo.yukle(kopya(bulut));
  ok((ISG.depo.al().denetim || []).length === 0,
    'PC-T8/4 yukle(): yerel iz boşken bulut izi içe aktarılmaz',
    String((ISG.depo.al().denetim || []).length));
})();

/* ---------- PC-T8/6: mevcut denetim sözleşmesi korunur ---------- */
(function pcT8Sinir() {
  const veri = ISG.depo.al();
  veri.denetim = [];
  for (let i = 0; i < 405; i += 1) { veri.denetim.push(iz('dn-' + i, 'iz ' + i, t1)); }
  ISG.depo.kaydet();
  const eklenen = ISG.depo.denetimEkle({ tur: 'test', islem: 'sinir', ozet: 'sinir' });
  const simdi = ISG.depo.al().denetim || [];
  ok(simdi.length === 400, 'PC-T8/6 denetim 400 kayıt sınırı korunur', String(simdi.length));
  ok(simdi[0] && simdi[0].id === eklenen.id, 'PC-T8/6 en yeni iz başta kalır');
  const sonuc = ISG.depo.birlestir(ISG.depo.al(), taraf({ denetim: [] }));
  ok(sonuc.veri.denetim.length === 400,
    'PC-T8/6 birleşim sonrası iz sayısı değişmez', String(sonuc.veri.denetim.length));

  /* M3 kararlılığı: yalnız iz farkı bekleyen yazma/indirme üretmez... */
  const izSonuc = ISG.depo.birlestir(
    taraf({ denetim: [iz('dn-x', 'X izi', t1)] }),
    taraf({ denetim: [iz('dn-y', 'Y izi', t2)] })
  );
  ok(izSonuc.yerelFazla === false && izSonuc.uzakFazla === false,
    'PC-T8/6 yalnız iz farkı bekleyen eşitleme üretmez (salınım koruması)',
    String(izSonuc.yerelFazla) + '/' + String(izSonuc.uzakFazla));

  /* ...ama gerçek veri değişikliği yazmayı tetiklemeye devam eder (U-15) ve
     yazılacak gövde bu cihazın izini taşır (Faz 0 gövdeyi değiştirmez). */
  const veriSonuc = ISG.depo.birlestir(
    taraf({
      denetim: [iz('dn-x', 'X izi', t1)],
      riskler: [{ id: 'rk-yeni', tanim: 'Yeni risk', guncelleme: t3 }]
    }),
    taraf({ denetim: [iz('dn-y', 'Y izi', t2)] })
  );
  ok(veriSonuc.yerelFazla === true,
    'PC-T8/6 gerçek veri değişikliği hâlâ buluta yazılacak yenilik bildirir',
    String(veriSonuc.yerelFazla));
  ok(kimlikler(veriSonuc.veri.denetim) === 'dn-x',
    'PC-T8/6 yazılacak gövde yerel izi taşır, bulut izini değil',
    kimlikler(veriSonuc.veri.denetim));
})();

console.log('PC-T8 denetim izi testleri: ' + gecen + ' PASS, ' + kalan + ' FAIL');
if (kalan === 0) { console.log('TÜM PC-T8 TESTLERİ GEÇTİ'); }
else { console.log('PC-T8 TESTLERİ BAŞARISIZ'); }
