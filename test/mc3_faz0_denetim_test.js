/* ISG Takip Merkezi — K-2 sözleşme testi: `denetim` izi YEREL-ONLY.
   Sözleşme kaynağı: PAKET-BC-01 §9.2 K-2. Kural iki yönlüdür:
     (a) yerel `denetim` kayıtları buluta GÖNDERİLMEZ,
     (b) buluttan gelen `denetim` alanı yerel izi DEĞİŞTİRMEZ ve yerel depoya
         AKTARILMAZ.

   Kapsam — dört eksen (T1..T4):
     T1 GİDEN GÖVDE (outbound exclusion)
        T1/1  Elle gönderimde PATCH gövdesinde `denetim` anahtarı YOKTUR.
        T1/2  Yerel iz kayıtlarının kimliği/özeti gövde metnine SIZMAZ.
        T1/3  CAS ve yazma öncesi kapılar bozulmaz (gövde tek PATCH, damga eq.).
        T1/4  İlk yükleme (POST) gövdesi de `denetim` taşımaz.
        T1/5  Gövde yalnız `GOVDE_ALANLARI` listesinden üretilir (kaynak).
        T1/6  Kaldırılan iz birleştirme/sınır makinesi koda GERİ DÖNMEZ (kaynak).
     T2 GELEN VERİ (merge exclusion)
        T2/1  Bulut satırındaki `denetim` yerel iz listesine EKLENMEZ.
        T2/2  Yerel iz kayıtları gelen veriden ETKİLENMEZ (sıra + içerik).
        T2/3  Çekme yazma yapmaz (PATCH yok); bulut satırı DEĞİŞMEZ.
        T2/4  Yerel iz boşken gelen iz listesi yerel depoyu DOLDURMAZ.
     T3 BULUT SATIRI (cloud row stays iz-free)
        T3/1  Yazma sonrası ortak kayıtta `denetim` alanı OLUŞMAZ.
        T3/2  Miras (eski) `denetim` alanı geri yazılmaz; yerel iz kopyalanmaz.
        T3/3  İz dışındaki alanlar ve damga normal şekilde yazılır.
     T4 YEREL BÜTÜNLÜK (local integrity)
        T4/1  Çekme + yazma turu yerel izin sırasını ve içeriğini KORUR.
        T4/2  400 kayıt sınırı ve budama davranışı DEĞİŞMEDİ.
        T4/3  Gönderim sonrası yerel iz sayısı/içeriği aynıdır (sunucudan bağımsız).
        T4/4  Sağlık verisi gövdeye girmez (mevcut politika korundu).

   TEST TÜRÜ: BİRİM + MOCK. Ağ DAİMA kapalıdır: `fetch` sahte PostgREST
   sunucusuna bağlanır (tek satırlı `isg_veri`, `guncelleme=eq.` koşullu PATCH).
   Bu test gerçek Supabase/DB/RLS doğrulaması DEĞİLDİR ve gerçek kullanıcı,
   işyeri ya da sağlık verisi kullanmaz (tüm veriler sentetiktir).
   Çalıştırma: node test/mc3_faz0_denetim_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
/* Yorumları silen kaba süzgeç: yapısal (kaynak sırası) iddiaları yorum
   metninden etkilenmesin. `://` korunur (URL dizeleri bozulmaz). */
function yorumsuz(kaynak) {
  return String(kaynak)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

let gecen = 0;
let kalan = 0;
function ok(kosul, ad, deger) {
  if (kosul) { gecen += 1; } else { kalan += 1; process.exitCode = 1; }
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad
    + (deger === undefined || deger === null || deger === '' ? '' : ' [' + deger + ']'));
  return !!kosul;
}

/* ---------- Sahte PostgREST sunucusu ----------
   Tek satırlı `isg_veri` tablosu. `guncelleme=eq.<damga>` koşulu tutmazsa 0
   satır döner (PostgREST davranışı). `yazmaOncesiDegistir` GET ile PATCH
   arasına başka bir cihazın yazmasını taklit eder. */
const ODA = 'test-odasi';
const sunucu = {
  satir: null,
  istek: [],
  getDurum: 0,
  patchDurum: 0,
  yazmaOncesiDegistir: null
};
function sunucuSifirla() {
  sunucu.satir = null;
  sunucu.istek.length = 0;
  sunucu.getDurum = 0;
  sunucu.patchDurum = 0;
  sunucu.yazmaOncesiDegistir = null;
}
function yanit(govde, kod, metin, basliklar) {
  const durumKodu = kod || 200;
  return {
    ok: durumKodu < 400,
    status: durumKodu,
    /* `headers.get` bulut.js'in `sayi('content-range')` okumasında kullanılır. */
    headers: {
      get: (ad) => {
        const anahtar = String(ad || '').toLowerCase();
        return (basliklar && basliklar[anahtar]) || null;
      }
    },
    text: () => Promise.resolve(metin !== undefined
      ? metin : JSON.stringify(govde === undefined ? null : govde))
  };
}
function sahteFetch(url, secenekler) {
  const adres = new URL(url);
  const yontem = (secenekler && secenekler.method) || 'GET';
  const govde = secenekler && secenekler.body ? JSON.parse(secenekler.body) : null;
  const kayit = {
    yontem: yontem,
    select: String(adres.searchParams.get('select') || ''),
    damga: String(adres.searchParams.get('guncelleme') || ''),
    hamGovde: (secenekler && secenekler.body) || '',
    govde: govde
  };
  sunucu.istek.push(kayit);

  if (yontem === 'GET') {
    if (sunucu.getDurum) { return Promise.resolve(yanit({ message: 'reddedildi' }, sunucu.getDurum)); }
    if (kayit.select === 'guncelleme') {
      return Promise.resolve(yanit(sunucu.satir ? [{ guncelleme: sunucu.satir.guncelleme }] : []));
    }
    if (adres.searchParams.get('limit') === '1') {
      /* Boşluk kanıtı isteği (select=oda&limit=1, Prefer: count=exact). Başlık
         yoksa bulut.js yazmayı reddeder (boşluk kanıtlanamadı). */
      return Promise.resolve(yanit(sunucu.satir ? [{ oda: sunucu.satir.oda }] : [], 200,
        undefined, { 'content-range': sunucu.satir ? '0-0/1' : '*/0' }));
    }
    /* Gövde yanıtı HTTP gibi derin kopya döner. */
    return Promise.resolve(yanit(sunucu.satir ? [{
      oda: sunucu.satir.oda,
      veri: JSON.parse(JSON.stringify(sunucu.satir.veri)),
      guncelleme: sunucu.satir.guncelleme
    }] : []));
  }

  if (yontem === 'POST') {
    /* Satır DOLUYSA yarış 409 ile reddedilir; satır BOŞSA ilk yükleme yazar. */
    if (sunucu.satir) { return Promise.resolve(yanit({ message: 'duplicate key value' }, 409)); }
    const yeniSatir = (Array.isArray(govde) && govde[0]) ? govde[0] : null;
    if (!yeniSatir) { return Promise.resolve(yanit({ message: 'govde yok' }, 400)); }
    sunucu.satir = {
      oda: yeniSatir.oda,
      veri: yeniSatir.veri,
      guncelleme: yeniSatir.guncelleme
    };
    return Promise.resolve(yanit([{ guncelleme: yeniSatir.guncelleme }], 201));
  }

  if (yontem === 'PATCH') {
    if (sunucu.patchDurum) {
      return Promise.resolve(yanit({ message: 'reddedildi' }, sunucu.patchDurum));
    }
    if (sunucu.yazmaOncesiDegistir && sunucu.satir) {
      const degistir = sunucu.yazmaOncesiDegistir;
      sunucu.yazmaOncesiDegistir = null;
      degistir(sunucu.satir);
    }
    const beklenen = kayit.damga.replace(/^eq\./, '');
    if (!sunucu.satir || sunucu.satir.guncelleme !== beklenen) {
      return Promise.resolve(yanit([]));
    }
    sunucu.satir.veri = govde.veri;
    sunucu.satir.guncelleme = govde.guncelleme;
    return Promise.resolve(yanit([{ guncelleme: govde.guncelleme }]));
  }
  return Promise.resolve(yanit({ message: 'desteklenmeyen yontem' }, 405));
}

/* ---------- Üretim sayfasıyla aynı sırada yüklenen pencere ---------- */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});

const dom = new JSDOM(indexMetni, {
  url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
});
const pencere = dom.window;
pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
  matches: false, media: sorgu, onchange: null,
  addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, dispatchEvent() { return false; }
}));
pencere.scrollTo = () => {};
pencere.HTMLElement.prototype.scrollIntoView = () => {};
pencere.alert = () => {};
pencere.confirm = () => true;
/* Ağ daima sahte sunucuya gider: gerçek uç noktaya tek istek çıkmaz. */
pencere.fetch = function (url, secenekler) { return sahteFetch(url, secenekler); };
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
if (!ISG || !ISG.depo || !ISG.bulut) {
  console.error('FAIL: ISG.depo / ISG.bulut yuklenmedi');
  process.exit(1);
}
const belge = pencere.document;


/* ---------- Yardımcılar ---------- */
const T1 = '2026-03-01T00:00:00.000Z';
const T2 = '2026-03-02T00:00:00.000Z';
const T3 = '2026-03-03T00:00:00.000Z';
const Z1 = '2026-03-05T10:00:00.000Z';
const Z2 = '2026-03-05T11:00:00.000Z';
const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms || 20));
const kopya = (deger) => JSON.parse(JSON.stringify(deger));

function iz(id, ozetMetni, tarih) {
  return { id: id, tur: 'test', islem: 'probe', ozet: ozetMetni, tarih: tarih };
}
function kimlikler(liste) {
  return (liste || []).map((kayit) => (kayit && kayit.id) || '').join(',');
}
function denetimVar(liste, id) {
  return (liste || []).some((kayit) => kayit && kayit.id === id);
}
function varMi(govde, anahtar) {
  return !!govde && Object.prototype.hasOwnProperty.call(govde, anahtar);
}
function patchler() {
  return sunucu.istek.filter((istek) => istek.yontem === 'PATCH');
}
function temelVeri() {
  const veri = kopya(ISG.BOS_VERI());
  veri.olusturma = '2026-01-01T00:00:00.000Z';
  return veri;
}
function odayiAyarla() {
  ISG.bulut.ayarYaz({
    url: 'https://test-sunucu.supabase.co', anahtar: 'test-anahtari',
    oda: ODA, otomatik: false, aralik: 30
  });
}
/* Her senaryo temiz başlar: bulut kapalı, sahte sunucu boş, yerel iz boş. */
function temizle() {
  ISG.bulut.kapat();
  sunucuSifirla();
  ISG.depo.al().denetim = [];
  ISG.depo.kaydet();
  odayiAyarla();
}
function yaziciKullanici() {
  const depo = ISG.depo.al();
  depo.kullanicilar = depo.kullanicilar || [];
  let kullanici = depo.kullanicilar.filter((k) => k && k.rol === 'yonetici')[0];
  if (!kullanici) {
    kullanici = {
      id: 'test-yonetici', adSoyad: 'Test Yonetici', eposta: 'yonetici@test.local',
      sifre: '', rol: 'yonetici', gorev: 'Test', isyerleri: [], aktif: true
    };
    depo.kullanicilar.push(kullanici);
    ISG.depo.kaydet();
  }
  return kullanici;
}
/* Bulut satırını yerel veriyle AYNI içerikte kurar; yalnız `denetim` farklıdır
   (sözleşme gereği bulut satırı iz taşımamalı, ama miras veri taşıyabilir).
   Sonra tam çekme yapılır: cihaz satırı "görmüş" olur (CAS referansı = damga). */
async function satirKur(uzakDenetim, damga, yerelDenetim) {
  temizle();
  if (yerelDenetim !== undefined) {
    ISG.depo.al().denetim = kopya(yerelDenetim);
    ISG.depo.kaydet();
  }
  const bulutVeri = kopya(ISG.depo.al());
  if (uzakDenetim === null) {
    delete bulutVeri.denetim;
  } else {
    bulutVeri.denetim = kopya(uzakDenetim || []);
  }
  sunucu.satir = { oda: ODA, veri: bulutVeri, guncelleme: damga };
  await ISG.bulut.cek(true);
  return damga;
}
function riskEkle(id) {
  const risk = {
    id: id, tanim: id + ' tanimi', isyeriId: '', olasilik: 3, siddet: 3,
    guncelleme: T2
  };
  ISG.depo.al().riskler.push(risk);
  ISG.depo.kaydet();
  return risk;
}

/* ---------- T1/5, T1/6: KAYNAK SÖZLEŞMESİ ----------
   Davranış testleri tek başına yeterli değildir: kaldırılan iz birleştirme
   makinesi ileride "kolaylık" için geri eklenirse bu iddialar kırılır. */
function kaynakTestleri() {
  const kaynak = yorumsuz(dosyaOku('assets/js/bulut.js'));
  const iListe = kaynak.indexOf('var GOVDE_ALANLARI');
  const listeMetni = iListe > -1
    ? kaynak.slice(iListe, kaynak.indexOf('];', iListe) + 2) : '';
  ok(iListe > -1 && listeMetni.length > 20,
    'T1/5 GOVDE_ALANLARI listesi kaynaktan okundu', String(iListe));
  ok(listeMetni.length > 20 && listeMetni.indexOf("'denetim'") === -1,
    'T1/5 GOVDE_ALANLARI icinde denetim YOK (gonderim izi tasimaz)',
    listeMetni.replace(/\s+/g, ' ').slice(0, 120));
  ok(kaynak.indexOf('GOVDE_ALANLARI.forEach') > -1,
    'T1/5 govde YALNIZ acik alan listesinden uretilir');
  ok(kaynak.indexOf('delete kopya.denetim') > -1,
    'T1/5 gonderiGovdesi() savunma olarak denetim alanini siler');
  ok(kaynak.indexOf('delete govde.denetim') > -1,
    'T1/1 kosulluYaz() giden govdeden denetim alanini siler');
  ok(!/\bgovde\.denetim\s*=/.test(kaynak) && !/\bkopya\.denetim\s*=/.test(kaynak),
    'T1/1 govdeye denetim YAZAN atama kalmadi');
  ok(!/denetimBirlestir|kanonikMetin/.test(kaynak),
    'T1/6 iz birlestirme yardimcilari koddan KALDIRILDI');
  ok(!/DENETIM_GOVDE_SINIRI|DENETIM_YEREL_SINIRI/.test(kaynak),
    'T1/6 govde iz siniri sabitleri koddan KALDIRILDI');
  ok(kaynak.indexOf('denetim_siniri') === -1,
    'T1/6 denetim_siniri durumu koddan KALDIRILDI');
  ok(!/gonderiGovdesi\(\s*[A-Za-z_$]/.test(kaynak),
    'T1/5 gonderiGovdesi() parametre ALMAZ (disaridan iz enjekte edilemez)');
  ok(kaynak.indexOf('senkronGovdesi(kopya.senkron)') > -1,
    'T1/7 gonderiGovdesi() senkron defterini yerel-only kodlardan arindirir');
  ok(kaynak.indexOf('var YEREL_ONLY_ALANLARI') > -1 && kaynak.indexOf("+ '|'") > -1,
    'T1/7 yerel-only defter kodu oneki (`denetim|`) tanimli');
  const iOnYazma = kaynak.indexOf('function yazmaOncesiSatir');
  const iSonra = kaynak.indexOf('function kosulluYaz');
  const onYazmaDali = (iOnYazma > -1 && iSonra > iOnYazma)
    ? kaynak.slice(iOnYazma, iSonra) : '';
  ok(onYazmaDali.length > 0 && onYazmaDali.indexOf('.denetim') === -1,
    'T2/1 yazma oncesi satir okuma `denetim` alanini KULLANMAZ',
    String(onYazmaDali.length));
}

/* ---------- T1: GİDEN GÖVDE İZ TAŞIMAZ ---------- */
async function disaAktarimTestleri() {
  /* --- T1/1..T1/3: yerel iz varken elle gönderim --- */
  await satirKur([iz('dn-u1', 'Uzak iz 1', T1)], Z1,
    [iz('dn-y1', 'Yerel iz 1', T2), iz('dn-y2', 'Yerel iz 2', T3)]);
  riskEkle('rk-k2-a');
  const patchOnce = patchler().length;
  const sonuc = await ISG.bulut.gonder(true);
  const yazma = patchler().pop();
  ok(sonuc === true && patchler().length === patchOnce + 1 && !!yazma,
    'T1/3 gonderim tek PATCH ile tamamlandi',
    String(sonuc) + ' / PATCH+' + String(patchler().length - patchOnce));
  ok(!!yazma && varMi(yazma.govde.veri, 'denetim') === false,
    'T1/1 PATCH govdesinde `denetim` anahtari YOK',
    yazma ? Object.keys(yazma.govde.veri).join(',') : 'PATCH yok');
  ok(!!yazma && yazma.hamGovde.indexOf('"denetim"') === -1,
    'T1/2 giden ham govde metninde denetim alani GECMEZ');
  ok(!!yazma && yazma.hamGovde.indexOf('dn-y1') === -1
    && yazma.hamGovde.indexOf('dn-y2') === -1,
    'T1/2 yerel iz kimlikleri govdeye SIZMADI');
  ok(!!yazma && yazma.hamGovde.indexOf('dn-u1') === -1,
    'T1/2 buluttan okunan miras iz kimligi geri YAZILMADI');
  ok(!!yazma && yazma.hamGovde.indexOf('Yerel iz 1') === -1
    && yazma.hamGovde.indexOf('Uzak iz 1') === -1,
    'T1/2 iz OZET metinleri govdeye sizmadi');
  ok(!!yazma && yazma.damga === 'eq.' + Z1,
    'T1/3 CAS referansi (eq.<gorulen damga>) KORUNDU',
    yazma ? yazma.damga : 'PATCH yok');
  ok(!!yazma && Array.isArray(yazma.govde.veri.riskler)
    && yazma.govde.veri.riskler.some((kayit) => kayit && kayit.id === 'rk-k2-a'),
    'T1/3 iz disi alanlar (riskler) govdede YER ALIR');
  ok(ISG.bulut.ozet().hata === false
    && ISG.bulut.cekimDurumu().cekim === 'yazma_basarili',
    'T1/3 basarili yazma durumu DEGISMEDI',
    ISG.bulut.cekimDurumu().cekim + ' / hata=' + ISG.bulut.ozet().hata);

  /* --- T1/3b: CAS çakışmasında gövde iz TAŞIMAZ (yeniden yazma yolu) --- */
  await satirKur([iz('dn-u2', 'Uzak iz 2', T1)], Z1, [iz('dn-y3', 'Yerel iz 3', T2)]);
  riskEkle('rk-k2-b');
  sunucu.yazmaOncesiDegistir = function (satir) {
    satir.guncelleme = Z2;
    satir.veri.denetim = [iz('rn-x1', 'Baska cihaz izi', T3)];
  };
  const cakismaSonuc = await ISG.bulut.gonder(true);
  const cakismaYazmalari = patchler();
  ok(cakismaYazmalari.length === 2 && cakismaYazmalari[0].damga === 'eq.' + Z1,
    'T1/3b CAS cakismasi yeniden yazma turu uretti (bayat damga ile reddedildi)',
    'PATCH=' + cakismaYazmalari.length);
  ok(cakismaYazmalari.length === 2
    && cakismaYazmalari[1].damga === 'eq.' + Z2
    && varMi(cakismaYazmalari[1].govde.veri, 'denetim') === false,
    'T1/3b cakisma sonrasi govde de iz TASIMAZ',
    cakismaYazmalari[1] ? cakismaYazmalari[1].damga : 'PATCH yok');
  ok(cakismaSonuc === true && !!sunucu.satir
    && varMi(sunucu.satir.veri, 'denetim') === false,
    'T3/1 cakisma sonrasi ortak kayitta denetim alani OLUSMADI');
}



/* ---------- T1/4 + T3/1: İLK YÜKLEME (POST) GÖVDESİ ---------- */
async function ilkYuklemeTestleri() {
  temizle();
  ISG.depo.al().denetim = [iz('dn-y4', 'Yerel iz 4', T2)];
  ISG.depo.kaydet();
  riskEkle('rk-k2-c');
  const postSozu = ISG.bulut.gonder(true);
  let onayDugmesi = null;
  for (let i = 0; i < 120 && !onayDugmesi; i += 1) {
    onayDugmesi = belge.querySelector('#bulutIlkYuklemeDiyalog [data-secim="yukle"]');
    if (!onayDugmesi) { await bekle(25); }
  }
  ok(!!onayDugmesi, 'T1/4 bos buluta ilk yukleme ONAYI istendi');
  if (onayDugmesi) { onayDugmesi.click(); }
  const postSonuc = await postSozu;
  const postlar = sunucu.istek.filter((istek) => istek.yontem === 'POST');
  ok(postlar.length >= 1 && postlar.every((istek) => Array.isArray(istek.govde)
    && istek.govde.length === 1 && varMi(istek.govde[0].veri, 'denetim') === false),
    'T1/4 POST govdesinde `denetim` anahtari YOK',
    'POST=' + postlar.length);
  ok(postlar.length >= 1 && postlar.every((istek) => istek.hamGovde.indexOf('"denetim"') === -1
    && istek.hamGovde.indexOf('dn-y4') === -1),
    'T1/4 POST ham govdesine iz alani/kimligi SIZMADI');
  ok(postSonuc === true && !!sunucu.satir,
    'T1/4 ilk yukleme basarili tamamlandi', String(postSonuc));
  ok(!!sunucu.satir && varMi(sunucu.satir.veri, 'denetim') === false,
    'T3/1 ilk yukleme sonrasi bulut satirinda denetim alani YOK',
    sunucu.satir ? Object.keys(sunucu.satir.veri).length + ' alan' : 'satir yok');
}

/* ---------- T2: GELEN VERİ YEREL İZİ DEĞİŞTİRMEZ ---------- */
async function gelenVeriTestleri() {
  const yerel = [iz('dn-y1', 'Yerel iz 1', T2), iz('dn-y2', 'Yerel iz 2', T3)];
  await satirKur([iz('dn-u1', 'Uzak iz 1', T1), iz('dn-u2', 'Uzak iz 2', T1)], Z1, yerel);
  const sonra = ISG.depo.al().denetim || [];
  ok(kimlikler(sonra) === 'dn-y1,dn-y2',
    'T2/1 cekme bulut denetim kayitlarini yerel depoya EKLEMEZ', kimlikler(sonra));
  ok(!denetimVar(sonra, 'dn-u1') && !denetimVar(sonra, 'dn-u2'),
    'T2/1 uzak iz kimlikleri yerel depoda YOK');
  ok(sonra.length === 2
    && String(sonra[0].ozet) === 'Yerel iz 1'
    && String(sonra[1].ozet) === 'Yerel iz 2',
    'T2/2 yerel iz kayitlari gelen veriden ETKILENMEDI (sira + icerik)',
    sonra.map((kayit) => kayit && kayit.ozet).join(' | '));
  ok(patchler().length === 0,
    'T2/3 cekme yazma YAPMAZ (PATCH yok)', 'PATCH=' + patchler().length);
  ok(!!sunucu.satir && sunucu.satir.guncelleme === Z1
    && Array.isArray(sunucu.satir.veri.denetim)
    && sunucu.satir.veri.denetim.length === 2
    && denetimVar(sunucu.satir.veri.denetim, 'dn-u1'),
    'T2/3 cekme bulut satirini DEGISTIRMEZ',
    sunucu.satir ? sunucu.satir.guncelleme : 'satir yok');

  /* Tekrarlı çekme: idempotent, yerel iz büyümez. */
  await ISG.bulut.cek(true);
  const tekrar = ISG.depo.al().denetim || [];
  ok(kimlikler(tekrar) === 'dn-y1,dn-y2' && patchler().length === 0,
    'T2/3 tekrarlanan cekme yerel izi BUYUTMEZ (idempotent)', kimlikler(tekrar));

  /* Yerel iz boşken gelen iz listesi depoyu doldurmaz. */
  await satirKur([iz('dn-u3', 'Uzak iz 3', T1), iz('dn-u4', 'Uzak iz 4', T1)], Z1, []);
  const bosSonra = ISG.depo.al().denetim || [];
  ok(bosSonra.length === 0,
    'T2/4 yerel iz bosken gelen iz listesi depoyu DOLDURMAZ',
    kimlikler(bosSonra));
}


/* ---------- T3: BULUT SATIRI İZ TAŞIMAZ ---------- */
async function bulutSatiriTestleri() {
  await satirKur([iz('dn-u1', 'Miras iz 1', T1)], Z1, [iz('dn-y1', 'Yerel iz 1', T2)]);
  riskEkle('rk-k2-e');
  const sonuc = await ISG.bulut.gonder(true);
  const yazma = patchler().pop();
  ok(sonuc === true && !!yazma, 'T3/3 yazma PATCH ile tamamlandi');
  ok(!!sunucu.satir && varMi(sunucu.satir.veri, 'denetim') === false,
    'T3/1 yazma sonrasi ortak kayitta denetim alani OLUSMADI',
    sunucu.satir ? Object.keys(sunucu.satir.veri).length + ' alan' : 'satir yok');
  const uzakMetin = sunucu.satir ? JSON.stringify(sunucu.satir.veri) : '';
  ok(uzakMetin !== '' && uzakMetin.indexOf('dn-y1') === -1,
    'T3/2 yerel iz buluta KOPYALANMADI');
  ok(uzakMetin !== '' && uzakMetin.indexOf('dn-u1') === -1
    && uzakMetin.indexOf('Miras iz 1') === -1,
    'T3/2 miras (eski) denetim alani geri YAZILMADI');
  ok(!!sunucu.satir && sunucu.satir.guncelleme !== Z1
    && !!yazma && sunucu.satir.guncelleme === yazma.govde.guncelleme,
    'T3/3 damga ilerledi (CAS sonrasi ortak satir guncel)',
    sunucu.satir ? sunucu.satir.guncelleme : 'satir yok');
  ok(!!sunucu.satir && Array.isArray(sunucu.satir.veri.riskler)
    && sunucu.satir.veri.riskler.some((kayit) => kayit && kayit.id === 'rk-k2-e'),
    'T3/3 iz disi alanlar bulut satirina YAZILDI');
}

/* ---------- T4: YEREL BÜTÜNLÜK ---------- */
async function yerelButunlukTestleri() {
  /* T4/1 + T4/3: çekme + yazma turu yerel izi bozmaz. */
  await satirKur([iz('dn-u1', 'Uzak iz 1', T1)],
    Z1, [iz('dn-y1', 'Yerel iz 1', T2), iz('dn-y2', 'Yerel iz 2', T3)]);
  riskEkle('rk-k2-f');
  const onceki = kimlikler(ISG.depo.al().denetim);
  const sonuc = await ISG.bulut.gonder(true);
  const gonderiSonrasi = kimlikler(ISG.depo.al().denetim);
  ok(sonuc === true && gonderiSonrasi === onceki && onceki === 'dn-y1,dn-y2',
    'T4/3 gonderim yerel iz SAYISINI/ICERIGINI degistirmez', gonderiSonrasi);
  await ISG.bulut.cek(true);
  const sonra = ISG.depo.al().denetim || [];
  ok(kimlikler(sonra) === onceki && sonra.length === 2,
    'T4/1 cekme + yazma turu yerel izi KORUR (sira + icerik)', kimlikler(sonra));
  ok(sonra.length === 2 && String(sonra[0].ozet) === 'Yerel iz 1'
    && String(sonra[1].ozet) === 'Yerel iz 2',
    'T4/1 yerel iz ozetleri bozulmadi');

  /* T4/4: sağlık verisi gövdeye girmez (K-3 / kasada tutulur). */
  ISG.depo.al().saglikTakip.push({
    id: 'sg-k2', personelId: 'pr-k2', tarih: '2026-02-01', notlar: 'Sentetik saglik notu'
  });
  ISG.depo.kaydet();
  const saglikSozu = await ISG.bulut.gonder(true);
  const saglikYazmasi = patchler().pop();
  ok(saglikSozu === true && !!saglikYazmasi
    && Array.isArray(saglikYazmasi.govde.veri.saglikTakip)
    && saglikYazmasi.govde.veri.saglikTakip.length === 0,
    'T4/4 saglik verisi govdeye GIRMEZ (saglikTakip bos)');
  ok(!!saglikYazmasi && saglikYazmasi.hamGovde.indexOf('Sentetik saglik notu') === -1,
    'T4/4 saglik kaydi METNI govdeye sizmadi');

  /* T4/2: 400 kayıt sınırı ve budama davranışı (depo.js) DEĞİŞMEDİ. */
  temizle();
  for (let i = 0; i < 405; i += 1) {
    ISG.depo.denetimEkle({
      tur: 'test', islem: 'k2', ozet: 'Sinir izi ' + i, tarih: T2
    });
  }
  const sinirli = ISG.depo.al().denetim || [];
  ok(sinirli.length === 400,
    'T4/2 yerel iz 400 kayitla sinirli', String(sinirli.length));
  ok(sinirli.length === 400 && String(sinirli[0].ozet) === 'Sinir izi 404',
    'T4/2 budama EN YENI kaydi korur (yeni -> eski sirasi)',
    sinirli[0] ? String(sinirli[0].ozet) : 'kayit yok');
  ok(sinirli.length === 400 && String(sinirli[399].ozet) === 'Sinir izi 5',
    'T4/2 en eski 5 kayit budandi',
    sinirli[399] ? String(sinirli[399].ozet) : 'kayit yok');
  ok(patchler().length === 0,
    'T4/2 budama buluta yazma TETIKLEMEZ (yerel islem)');
}


/* ---------- Koşu ---------- */
async function kos() {
  const yazici = yaziciKullanici();
  const oturum = ISG.yetki.oturumAc(yazici);
  ok(!!oturum && oturum.kullaniciId === yazici.id,
    'KURULUM yonetici oturumu acildi', oturum ? oturum.kullaniciId : 'yok');
  odayiAyarla();
  kaynakTestleri();
  await disaAktarimTestleri();
  await ilkYuklemeTestleri();
  await gelenVeriTestleri();
  await bulutSatiriTestleri();
  await yerelButunlukTestleri();
  ISG.bulut.kapat();
  console.log('---');
  console.log('PASS: ' + gecen);
  console.log('FAIL: ' + kalan);
  console.log(kalan === 0
    ? 'SONUC: TUM TESTLER GECTI (' + gecen + ' PASS)'
    : 'SONUC: BASARISIZ (' + kalan + ' FAIL)');
}
kos().catch((hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exitCode = 1;
});

