/* İSG Takip Merkezi — B3-3 / P7 senaryo testleri (S4, S6, S15, S16)
   + P2/P3 kapsam matrisi (statik) + test planı belge denetimi

   TEST TÜRLERİ (rapor bu ayrımı kullanır):
     · BIRIM    : gerçek istemci kodu jsdom içinde çalıştırılır (assets/js).
     · MOCK     : gerçek ağ YOK; sahte PostgREST (conditional PATCH / 0 satır / 409).
     · STATİK   : SQL ve istemci METNİ denetlenir; davranış KANITLANMAZ.
     · GERÇEK PG: bu dosyada YOKTUR (test Supabase projesi yok).
                  Gerçek doğrulama planı: test/GERCEK-PG-TEST-PLANI.md

   Çalıştırma: node test/p7_senaryo_test.js
   (GÖREV 18 / K3: `npm test` zincirine EKLENDİ — dosya ağ erişimi yapmaz,
    yalnız jsdom + sahte PostgREST kullanır; ölçülen süre ~6 sn.)

   GÜVENLİK: ağ DAİMA kapalıdır (fetch sahte sunucuya bağlanır), gömülü canlı
   Supabase kimliği (bulut-kimlik.js) her pencerede ETKİSİZLEŞTİRİLİR,
   gerçek kullanıcı verisi ve gerçek parola kullanılmaz. */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});

const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');

let basarisiz = 0;
let acikSayisi = 0;
function ok(kosul, ad, ek) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (ek ? ' [' + ek + ']' : ''));
  if (!kosul) { basarisiz += 1; process.exitCode = 1; }
  return !!kosul;
}
function bilinenAcik(ad) {
  acikSayisi += 1;
  console.log('BILINEN ACIK: ' + ad);
}
function sinir(ad) { console.log('SINIR (kapsam dışı/açık): ' + ad); }

/* SQL yorumlarını temizler (`--` sonrası). */
function yorumsuz(metin) {
  return String(metin).split(/\r?\n/).map(function (satir) {
    const i = satir.indexOf('--');
    return i >= 0 ? satir.slice(0, i) : satir;
  }).join('\n');
}
/* JS yorumlarını temizler (blok + satır yorumu). */
function jsYorumsuz(metin) {
  return String(metin)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r?\n/)
    .map(function (satir) { return satir.replace(/\/\/.*$/, ''); })
    .join('\n');
}
function adlar(metin, kalip) {
  const liste = [];
  const re = new RegExp(kalip, 'g');
  let m = re.exec(metin);
  while (m) { liste.push(m[1]); m = re.exec(metin); }
  return liste;
}

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_e, yol) {
  ISG_SCRIPTLER.push(yol);
  return _e;
});

const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms));

const TO = '2026-11-09T10:00:00.000Z';   /* test verisinin "görülen sürümü" */
const T2 = '2026-11-09T12:00:00.000Z';   /* başka cihazın sonraki sürümü  */

const AYAR = {
  url: 'https://ornek.supabase.co', anahtar: 'anon-test', oda: 'test-oda',
  otomatik: false, aralik: 30
};

/* ======================= A) S4 — u1 HESAP DEVRALMA ======================== */
/* TEST TÜRÜ: BIRIM (jsdom + gerçek istemci kodu) + STATİK (kaynak denetimi).
   Beklenen: `u1` üzerinden YETKİSİZ YÖNETİCİ OTURUMU kurulamaz.
   Not: `u1` varsayılan hesabı site yöneticisidir; saldırgan bu kimliği
   hedefleyerek yönetici olmaya çalışır. */
function bolumA() {
  console.log('--- A) S4: u1 hesap devralma ---');

  const e = pencereKur({});
  const varsayilan = e.ISG.YONETICI_HESAP();
  ok(varsayilan.length === 1 && varsayilan[0].id === 'u1',
    'A1: varsayılan hesap kimliği u1', varsayilan[0] && varsayilan[0].id);
  ok(String(varsayilan[0].sifre || '') === '',
    'A1: u1 SABİT PAROLA TAŞIMIYOR (2.28.0/R0 — eski "1234" kaldırıldı)', 'sifre=""');
  ok(varsayilan[0].ilkKurulum === true,
    'A1: u1 ilkKurulum=true (şifre belirlenene kadar giriş yolu kapalı)');

  /* A2 — STATİK: kaynakta sabit parola dizesi kalmamış olmalı. */
  const varsayilanMetni = dosyaOku('assets/js/varsayilan-veri.js');
  const bas = varsayilanMetni.indexOf('ISG.YONETICI_HESAP');
  const son = varsayilanMetni.indexOf('ISG.MEVZUAT_KATALOGU');
  const blok = bas >= 0 && son > bas ? varsayilanMetni.slice(bas, son) : '';
  ok(blok.length > 0 && !/sifre:\s*'[^']+'/.test(blok),
    'A2: YONETICI_HESAP bloğunda sabit parola dizesi YOK');

  /* A3 — yerel (bulutsuz) kurulum: u1 parola ile oturum açamaz. */
  let hata3 = null;
  try { e.ISG.giris.kullaniciDogrula('mehmetkurt0948@gmail.com', '1234'); } catch (hata) { hata3 = hata; }
  ok(!!hata3 && hata3.kod === 'ilkKurulum',
    'A3: u1 doğrudan giriş REDDEDİLDİ (ilk kurulum yolu)', hata3 && hata3.message);
  ok(e.ISG.yetki.oturum() === null, 'A3: reddedilen deneme OTURUM AÇMADI');

  /* A4 — ortak kayıt (bulut) yapılandırılmışsa ilk kurulum yolu KAPALI. */
  const bulutlu = pencereKur({});
  bulutlu.ISG.bulut.ayarYaz(AYAR);
  ok(bulutlu.ISG.bulutYapilandirilmis() === true,
    'A4: ortak kayıt yapılandırılmış kurulum algılandı');
  let hata4 = null;
  try { bulutlu.ISG.giris.kullaniciDogrula('mehmetkurt0948@gmail.com', '1234'); } catch (hata) { hata4 = hata; }
  ok(!!hata4 && hata4.kod === undefined && /E-posta veya şifre hatalı/.test(String(hata4.message)),
    'A4: bulutlu kurulumda GENEL hata (hesabın durumu ifşa edilmiyor — devralma yolu kapalı)',
    hata4 && hata4.message);
  ok(bulutlu.ISG.yetki.oturum() === null, 'A4: devralma denemesi OTURUM AÇMADI');
}

function bolumA2() {
  console.log('--- A) S4: u1 devralma (devam) ---');

  /* A5 — İLK KURULUM BAYRAĞINI değiştirmek yetki vermiyor.
     Bayrak false yapılsa bile `sifre === ''` → ilk kurulum sayılır. */
  const kurcalanmis = pencereKur({});
  const u1 = kurcalanmis.ISG.depo.al().kullanicilar[0];
  u1.ilkKurulum = false;
  kurcalanmis.ISG.depo.kaydet();
  let hata5 = null;
  try { kurcalanmis.ISG.giris.kullaniciDogrula(u1.eposta, '1234'); } catch (hata) { hata5 = hata; }
  ok(!!hata5, 'A5: ilkKurulum bayrağı false yapılsa da giriş REDDEDİLDİ', hata5 && hata5.message);
  ok(kurcalanmis.ISG.yetki.oturum() === null, 'A5: bayrak taklidi oturum üretmedi');

  /* A6 — SABİT YÖNETİCİ KİMLİĞİ taklidi: `u1` id'si tek başına yetki vermez. */
  const taklit = pencereKur({});
  const t1 = taklit.ISG.depo.al().kullanicilar[0];
  t1.rol = 'goruntuleyici';      /* kayıt kurcalandı */
  t1.sifre = '2468';
  t1.ilkKurulum = false;
  taklit.ISG.depo.kaydet();
  const oturum6 = taklit.ISG.yetki.oturumAc(taklit.ISG.depo.kullaniciBul('u1'));
  ok(!!oturum6 && oturum6.rol === 'goruntuleyici',
    'A6: u1 kimliği SABİT yönetici yetkisi VERMİYOR (rol kayıttan çözülür)',
    oturum6 && oturum6.rol);
  let hata6 = '';
  try {
    taklit.ISG.depo.kullaniciKaydet({
      id: 'u-yeni', adSoyad: 'Sahte', eposta: 'sahte@test.local',
      sifre: 'parola-123', rol: 'yonetici'
    });
  } catch (hata) { hata6 = hata.message; }
  ok(/yalnızca yöneticilere/i.test(hata6),
    'A6: u1 kimliğiyle ayrıcalıklı hesap OLUŞTURULAMADI', hata6);
  ok(!taklit.ISG.depo.kullaniciEpostaBul('sahte@test.local'),
    'A6: reddedilen işlem hesap YARATMADI');

  /* A7 — STATİK: yetki.js içinde `u1` özel durumu kalmamış olmalı (2.26.0). */
  const yetkiKod = jsYorumsuz(dosyaOku('assets/js/yetki.js'));
  ok(!/'u1'/.test(yetkiKod) && !/"u1"/.test(yetkiKod),
    'A7: yetki.js içinde u1 özel-durum KODU yok');

  /* A8 — oturumsuz u1 parola değişikliği reddedilir. */
  let hata8 = '';
  try { kurcalanmis.ISG.depo.sifreGuncelle(u1.eposta, 'ele-gecirildi-9'); } catch (hata) { hata8 = hata.message; }
  ok(/oturum/i.test(hata8), 'A8: oturumsuz u1 parola değişikliği REDDEDİLDİ', hata8);
  ok(String(kurcalanmis.ISG.depo.kullaniciBul('u1').sifre || '') === '',
    'A8: reddedilen istek parola YAZMADI');

  /* A9 — ortak kayıtlı kurulumda ilk şifre belirleme kapalı (devralma kapısı). */
  let hata9 = '';
  try { bulutluYardim(); } catch (hata) { hata9 = hata.message; }
  ok(/kapalı/i.test(hata9), 'A9: ortak kayıtlı kurulumda ilk şifre belirleme KAPALI', hata9);
}

/* ==================== B) S6 — localStorage OTURUM SAHTELEME =============== */
/* TEST TÜRÜ: BIRIM (jsdom, oturum kaydı pencere açılmadan yazılır).
   Beklenen: istemci deposundaki VERİ gerçek kimlik doğrulamanın yerine
   GEÇMEZ; rol/kimlik alanları kayıttan okunur. */
function bolumB() {
  console.log('--- B) S6: localStorage oturum sahteleme ---');

  const hesaplar = [
    hesap('u-yon', 'yonetici'),
    hesap('u-gor', 'goruntuleyici'),
    hesap('u-pasif', 'yonetici', { aktif: false })
  ];

  /* B1 — var olmayan kullanıcı kimliği */
  const b1 = pencereKur({
    kullanicilar: hesaplar,
    oturumKaydi: { kullaniciId: 'hayalet-hesap', rol: 'yonetici', giris: TO }
  });
  ok(b1.ISG.yetki.oturum() === null,
    'B1: var olmayan kimliğe işaret eden sahte oturum GEÇERSİZ');
  ok(b1.pencere.localStorage.getItem('isgtakip.oturum') === null,
    'B1: geçersiz oturum kaydı TEMİZLENDİ');

  /* B2 — pasif hesap kimliği */
  const b2 = pencereKur({
    kullanicilar: hesaplar,
    oturumKaydi: { kullaniciId: 'u-pasif', rol: 'yonetici', giris: TO }
  });
  ok(b2.ISG.yetki.oturum() === null,
    'B2: PASİF hesaba işaret eden sahte oturum GEÇERSİZ');

  /* B3 — ROL alanının yönetici yapılması: rol KAYITTAN çözülür. */
  const b3 = pencereKur({
    kullanicilar: hesaplar,
    oturumKaydi: { kullaniciId: 'u-gor', rol: 'yonetici', adSoyad: 'Sahte Yönetici', giris: TO }
  });
  const o3 = b3.ISG.yetki.oturum();
  ok(!!o3 && o3.rol === 'goruntuleyici',
    'B3: localStorage içindeki ROL alanı YOK SAYILIYOR (kayıttan çözülür)', o3 && o3.rol);
  ok(!!o3 && o3.adSoyad !== 'Sahte Yönetici',
    'B3: sahte adSoyad oturuma GEÇMİYOR', o3 && o3.adSoyad);

  /* B4 — sahte oturumla ayrıcalıklı işlem denemesi */
  let hata4 = '';
  try {
    b3.ISG.depo.kullaniciKaydet({
      id: 'u-sahte', adSoyad: 'Sahte', eposta: 'sahte2@test.local',
      sifre: 'parola-123', rol: 'yonetici'
    });
  } catch (hata) { hata4 = hata.message; }
  ok(/yalnızca yöneticilere/i.test(hata4),
    'B4: sahte oturum ayrıcalıklı işlem YAPAMADI', hata4);

  /* B5 — BAŞKA BİR AKTİF kullanıcının kimliğini yazma: bilinen açık.
     İstemci oturumu imzasızdır; gerçek sınır sunucudadır (P3 RLS kimliği
     yalnız auth.uid() üzerinden okur, P4 Auth ile kapanır). */
  const b5 = pencereKur({
    kullanicilar: hesaplar,
    oturumKaydi: { kullaniciId: 'u-yon', giris: TO }
  });
  const o5 = b5.ISG.yetki.oturum();
  if (o5) {
    bilinenAcik('S6/B5: aktif bir hesabın kimliği localStorage\'a yazılarak o hesap ' +
      'gibi oturum açılabiliyor (imzasız istemci oturumu). İstemcide çözülemez; ' +
      'sunucu tarafı koruma P3 RLS (auth.uid()) ve P4 Auth ile gelir.');
  } else {
    ok(true, 'B5: sahte oturum reddedildi (beklenenden iyi)');
  }

  /* B6 — STATİK: oturum kaydı yalnız kimlik + zaman taşır, imza YOK. */
  const yetkiKod = jsYorumsuz(dosyaOku('assets/js/yetki.js'));
  ok(/oturumKaydi = \{ kullaniciId: kullanici\.id, giris: new Date\(\)\.toISOString\(\) \}/.test(yetkiKod),
    'B6: oturum kaydı yalnız kimlik + zaman (imza/HMAC YOK) — bilinen sınır');
  ok(!/hmac/i.test(yetkiKod) && !/createHmac/i.test(yetkiKod) && !/signature/i.test(yetkiKod),
    'B6: istemcide imza doğrulaması BULUNMUYOR');
}

let bulutluPencere = null;
function bulutluYardim() {
  bulutluPencere = pencereKur({});
  bulutluPencere.ISG.bulut.ayarYaz(AYAR);
  const sonuc = bulutluPencere.ISG.depo.ilkSifreBelirle('mehmetkurt0948@gmail.com', 'devralindi-123');
  if (String(bulutluPencere.ISG.depo.kullaniciBul('u1').sifre || '') !== '') {
    throw new Error('HATA: parola yazıldı (' + sonuc + ')');
  }
  return sonuc;
}

/* Tek satırlık `isg_veri` + conditional PATCH (`guncelleme=eq.<damga>`).
   Koşul tutmazsa 0 satır döner (PostgREST davranışı) — istemci bunu çakışma
   sayar. `yazmaKodu` >= 400 ise yazma istekleri o kodla reddedilir
   (403 = RLS reddi, 409 = tasarlanan "stale version" sözleşmesi). */
function sahteSunucu(secenek) {
  const sec = secenek || {};
  const s = {
    satir: sec.satir ? JSON.parse(JSON.stringify(sec.satir)) : null,
    yazmaKodu: Number(sec.yazmaKodu) || 0,
    istekler: []
  };
  function yanit(govde, kod) {
    const durumKodu = kod || 200;
    return {
      ok: durumKodu < 400,
      status: durumKodu,
      text: () => Promise.resolve(JSON.stringify(govde === undefined ? null : govde))
    };
  }
  s.yazmalar = () => s.istekler.filter((i) => i.yontem !== 'GET');
  s.fetch = function (url, secenekler) {
    const adres = new URL(url);
    const yontem = (secenekler && secenekler.method) || 'GET';
    const govde = secenekler && secenekler.body ? JSON.parse(secenekler.body) : null;
    s.istekler.push({ yontem: yontem, url: String(url), govde: govde });

    if (yontem === 'GET') {
      if (String(adres.searchParams.get('select') || '') === 'guncelleme') {
        return Promise.resolve(yanit(s.satir ? [{ guncelleme: s.satir.guncelleme }] : []));
      }
      return Promise.resolve(yanit(s.satir
        ? [{ veri: s.satir.veri, guncelleme: s.satir.guncelleme }] : []));
    }
    if (s.yazmaKodu >= 400) {
      return Promise.resolve(yanit({ message: 'sahte sunucu reddi' }, s.yazmaKodu));
    }
    if (yontem === 'POST') {
      const satir = govde[0];
      s.satir = { oda: satir.oda, veri: satir.veri, guncelleme: satir.guncelleme };
      return Promise.resolve(yanit(null, 201));
    }
    if (yontem === 'PATCH') {
      const beklenen = String(adres.searchParams.get('guncelleme') || '').replace(/^eq\./, '');
      if (!s.satir || s.satir.guncelleme !== beklenen) { return Promise.resolve(yanit([])); }
      s.satir.veri = govde.veri;
      s.satir.guncelleme = govde.guncelleme;
      return Promise.resolve(yanit([{ guncelleme: govde.guncelleme }]));
    }
    return Promise.resolve(yanit({ message: 'desteklenmeyen yontem' }, 405));
  };
  return s;
}

/* Yazma isteğinin gönderdiği ön koşul damgası (`guncelleme=eq.<damga>`) */
function onKosul(istek) {
  try {
    return String(new URL(istek.url).searchParams.get('guncelleme') || '').replace(/^eq\./, '');
  } catch (hata) { return ''; }
}

const PENCERELER = [];
function hepsiniKapat() {
  PENCERELER.forEach(function (dom) {
    try { dom.window.close(); } catch (hata) { /* yok say */ }
  });
  PENCERELER.length = 0;
}

/* Üretim sayfasıyla aynı sırada yüklenen temiz pencere.
   Seçenekler: sunucu, kullanicilar, veri, bosSatir, oturumKaydi */
function pencereKur(secenek) {
  const sec = secenek || {};
  const dom = new JSDOM(indexMetni, {
    url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const pencere = dom.window;
  PENCERELER.push(dom);
  pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
    matches: false, media: sorgu, onchange: null,
    addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent() { return false; }
  }));
  pencere.scrollTo = () => {};
  pencere.HTMLElement.prototype.scrollIntoView = () => {};
  pencere.alert = () => {};
  pencere.confirm = () => true;

  /* S6: oturum kaydı pencere AÇILMADAN önce yazılmalıdır — yetki.js oturumu
     modül yüklenirken bir kez okur. */
  if (sec.oturumKaydi) {
    pencere.localStorage.setItem('isgtakip.oturum', JSON.stringify(sec.oturumKaydi));
  }

  const sunucu = sec.sunucu || sahteSunucu(sec);
  /* Ağ DAİMA kapalı: gerçek Supabase'e istek gitmez. */
  pencere.fetch = function (url, secenekler) { return sunucu.fetch(url, secenekler); };

  /* Gömülü CANLI kimlik (bulut-kimlik.js) YÜKLENMEDEN etkisizleştirilir:
     dosya `ISG_KIMLIK = {...}` yazar; setter yazımı yok sayar, getter null
     döndürür. Böylece hiçbir pencere canlı adrese bağlanmaz. */
  Object.defineProperty(pencere, 'ISG_KIMLIK', {
    configurable: true,
    get: function () { return sec.kimlik || null; },
    set: function () { /* bulut-kimlik.js yazımı yok sayılır */ }
  });

  ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));
  const ISG = pencere.ISG;

  const veri = sec.veri ? JSON.parse(JSON.stringify(sec.veri)) : ISG.BOS_VERI();
  (sec.kullanicilar || []).forEach((k) => veri.kullanicilar.push(k));
  ISG.depo.yukle(veri);

  /* Sunucu satırı yerel veriyle AYNI başlatılır: ilk bağlantı gereksiz yazma
     üretmez, sürüm sayımı temiz kalır. */
  if (sec.bosSatir) {
    sunucu.satir = {
      oda: AYAR.oda,
      veri: JSON.parse(JSON.stringify(ISG.depo.al())),
      guncelleme: TO
    };
  }

  return { pencere: pencere, ISG: ISG, sunucu: sunucu };
}

function hesap(id, rol, ek) {
  return Object.assign({
    id: id, adSoyad: 'Sentetik ' + id, eposta: id + '@test.local', sifre: '2468',
    rol: rol, gorev: '', isyerleri: ['isyeri-1'], aktif: true, ilkKurulum: false, sonGiris: ''
  }, ek || {});
}

/* ======================= C) S15 — EŞZAMANLI YAZMA ========================= */
/* TEST TÜRÜ: MOCK + BIRIM. İki cihaz (iki jsdom penceresi) AYNI sahte
   PostgREST satırına yazar. MOCK, gerçek PostgREST gibi davranır:
   `guncelleme=eq.<damga>` koşulu tutmazsa 0 satır döner.

   DÜRÜST SÖZLEŞME NOTU: mevcut istemci/sunucu sözleşmesi "HTTP 409" DEĞİL,
   "0 satır (koşul tutmadı)" tespitidir; PostgREST koşullu PATCH için 409
   üretmez. 409 beklentisi tasarım önerisi olarak ayrıca sınanır (C6). */
async function bolumC() {
  console.log('--- C) S15: eşzamanlı yazma ---');

  const HESAPLAR = [hesap('u-yon', 'yonetici'), hesap('u-yon2', 'yonetici')];
  const paylasilan = sahteSunucu({});

  /* A önce bağlanır: sunucu satırı A'nın verisiyle T0'da oluşur. */
  const A = await hazirla({
    sunucu: paylasilan, kullanicilar: HESAPLAR, oturumId: 'u-yon', bosSatir: true
  });

  /* B aynı satıra AYNI yerel veriyle bağlanır. */
  const ortakVeri = JSON.parse(JSON.stringify(A.ISG.depo.al()));
  const B = await hazirla({
    sunucu: paylasilan, kullanicilar: HESAPLAR, oturumId: 'u-yon2', veri: ortakVeri
  });
  const tB = paylasilan.satir.guncelleme;   /* B'nin gördüğü sürüm */
  ok(!!tB, 'C1: B bağlandı ve gördüğü sürümü damgaladı', tB);

  /* A yazar: koşullu (compare-and-swap) PATCH ile kabul edilir. */
  A.ISG.depo.al().isyerleri.push({ id: 'is-A', ad: 'A Kaydı', kurumId: '' });
  A.ISG.depo.kaydet();
  const t0 = paylasilan.satir.guncelleme;   /* A'nın yazmadan önceki sürümü */
  ok(t0 === tB, 'C1: iki cihaz yazmadan önce AYNI sürümü gördü', t0 + ' / ' + tB);
  const aOnce = paylasilan.istekler.length;
  const aSonuc = await A.ISG.bulut.gonder(true);
  await bekle(60);
  const aYazma = paylasilan.istekler.slice(aOnce).filter((i) => i.yontem !== 'GET');
  const t1 = paylasilan.satir.guncelleme;
  ok(aSonuc === true && aYazma.length >= 1, 'C2: BİRİNCİ yazma (A) başarılı',
    'HTTP akışı: ' + aYazma.map((i) => i.yontem).join(','));
  ok(onKosul(aYazma[aYazma.length - 1]) === t0,
    'C2: A koşullu yazdı (guncelleme=eq.<gördüğü sürüm>)',
    onKosul(aYazma[aYazma.length - 1]));
  ok(t1 !== t0 && paylasilan.satir.veri.isyerleri.some((i) => i.id === 'is-A'),
    'C2: sunucu sürümü ilerledi ve A kaydı yazıldı', t1);

  /* B BAYAT sürümle yazar: koşul tutmaz → 0 satır → çakışma. */
  ok(t1 !== tB, 'C3: A yazdıktan sonra sunucu sürümü B\'nin gördüğünden FARKLI', t1 + ' / ' + tB);
  B.ISG.depo.al().isyerleri.push({ id: 'is-B', ad: 'B Kaydı', kurumId: '' });
  B.ISG.depo.kaydet();
  const bOnce = paylasilan.istekler.length;
  await B.ISG.bulut.gonder(true);
  await bekle(120);
  const bIstek = paylasilan.istekler.slice(bOnce);
  const bYazma = bIstek.filter((i) => i.yontem !== 'GET');

  ok(bYazma.length >= 1 && onKosul(bYazma[0]) === tB,
    'C3: B BAYAT ön koşulla yazdı (guncelleme=eq.<eski sürüm>)', onKosul(bYazma[0]));
  ok(String(bIstek.map((i) => i.yontem).join(',')) === 'PATCH,GET,PATCH' ||
     bIstek.some((i) => i.yontem === 'GET'),
    'C3: çakışmadan sonra ÇEKME (GET) yapıldı — körlemesine tekrar yok',
    bIstek.map((i) => i.yontem).join(','));
  ok(B.ISG.bulut.istatistik().cakisma >= 1,
    'C3: çakışma SAYILDI (istatistik.cakisma)', String(B.ISG.bulut.istatistik().cakisma));

  const idler = paylasilan.satir.veri.isyerleri.map((i) => i.id);
  ok(idler.indexOf('is-A') !== -1,
    'C4: A kaydı EZİLMEDİ (lost update yok)', idler.join(','));
  ok(idler.indexOf('is-B') !== -1,
    'C4: B kaydı BİRLEŞTİRME sonrası sunucuya ulaştı', idler.join(','));
  ok(paylasilan.satir.guncelleme !== t1,
    'C4: sunucu sürümü ikinci yazmayla ilerledi (T1 → T2)', paylasilan.satir.guncelleme);

  /* C5 — istemci sözleşmesi STATİK olarak doğrulanır.
     GÖREV 15 (P2-3 kayma düzeltmesi): sözleşme 2.30.x'te GÜÇLENDİ. `gonder()`
     artık her yazmada koşullu PATCH (`guncelleme=eq.`) kullanır; 409'a özel dal
     İÇERMEZ. 409 yalnız İLK YÜKLEME akışında (benzersiz oda çakışması) ele
     alınır. Bayat yazma "0 satır" tespiti + çek-birleştir ile yakalanır. Eski
     iki iddia (kodda hiç 409 geçmemesi / `if (gorulen)` dalı) bu sözleşmeyi
     yanlış tarif ediyordu; iddialar gevşetilmedi, doğru ve daha katı hâle
     getirildi. */
  const bulutKod = jsYorumsuz(dosyaOku('assets/js/bulut.js'));
  const gonderKod = bulutKod.split('function gonder(')[1] || '';
  ok(gonderKod.length > 0, 'C5: gonder() fonksiyonu bulundu');
  ok(/&guncelleme=eq\./.test(gonderKod),
    'C5: gonder() koşullu PATCH gönderiyor (compare-and-swap)');
  ok(!/409/.test(gonderKod),
    'C5: gonder() içinde 409 özel dalı YOK — bayat yazma "0 satır" tespitiyle yakalanır');
  ok(/durum\s*===\s*409/.test(bulutKod),
    'C5: 409 yalnız İLK YÜKLEME akışında (benzersiz oda çakışması) ele alınıyor');
  sinir('S15: "ikinci işlem HTTP 409 döner" beklentisi mevcut sözleşmede KARŞILANMIYOR; ' +
    'koruma 0-satır tespiti + birleştirme ile sağlanıyor. 409/ETag sözleşmesi öneri olarak P4/P5.');

  /* C6 — TASARIM SÖZLEŞMESİ: sunucu 409 dönerse istemci veri kaybetmemeli. */
  const s409 = sahteSunucu({ yazmaKodu: 409 });
  const D = await hazirla({
    sunucu: s409, kullanicilar: HESAPLAR, oturumId: 'u-yon', bosSatir: true
  });
  D.ISG.depo.al().isyerleri.push({ id: 'is-D', ad: 'D Kaydı', kurumId: '' });
  D.ISG.depo.kaydet();
  const dOnce = s409.yazmalar().length;
  const dSonuc = await D.ISG.bulut.gonder(true);
  await bekle(120);
  ok(dSonuc === false, 'C6: HTTP 409 (bayat sürüm) yazmayı BAŞARISIZ saydı');
  ok(s409.yazmalar().length - dOnce <= 1,
    'C6: 409 sonrası DÖNGÜ yok (en fazla 1 yazma denemesi)',
    String(s409.yazmalar().length - dOnce));
}

/* Oturum açar, bulut bağlantısını kurar, hazırlık isteklerini sayımdan düşer. */
async function hazirla(secenek) {
  const sec = secenek || {};
  const e = pencereKur(sec);
  const o = e.ISG.yetki.oturumAc(e.ISG.depo.kullaniciBul(sec.oturumId));
  if (!o) { throw new Error('test: oturum açılamadı (' + sec.oturumId + ')'); }
  await e.ISG.bulut.baglan(AYAR, false);
  await bekle(60);
  e.sunucu.istekler.length = 0;
  return e;
}

/* ==================== D) S16 — BAYAT SÜRÜMLE GERİ ALMA ==================== */
/* TEST TÜRÜ: MOCK + BIRIM. Eski bir istemci, görmediği yeni sürümün üzerine
   yazmaya çalışır. Beklenen: bayat yazma REDDEDİLİR, yeni kayıt ezilmez ve
   yerel değişiklik birleştirilerek korunur. */
async function bolumD() {
  console.log('--- D) S16: bayat sürümle geri alma ---');

  const HESAPLAR = [hesap('u-yon', 'yonetici')];
  const sunucu = sahteSunucu({});
  const C = await hazirla({
    sunucu: sunucu, kullanicilar: HESAPLAR, oturumId: 'u-yon', bosSatir: true
  });
  const t0 = sunucu.satir.guncelleme;

  /* BAŞKA CİHAZ yazdı: satır dışarıdan ilerletildi (C bunu GÖRMEDİ).
     Cihazın "gördüğü" sürüm T0'da kaldı. */
  const yeniVeri = JSON.parse(JSON.stringify(sunucu.satir.veri));
  yeniVeri.isyerleri.push({ id: 'is-diger', ad: 'Başka Cihaz Kaydı', kurumId: '' });
  sunucu.satir = { oda: AYAR.oda, veri: yeniVeri, guncelleme: T2 };

  C.ISG.depo.al().isyerleri.push({ id: 'is-C', ad: 'Bayat Cihaz Kaydı', kurumId: '' });
  C.ISG.depo.kaydet();
  const once = sunucu.istekler.length;
  await C.ISG.bulut.gonder(true);
  await bekle(120);
  const istekler = sunucu.istekler.slice(once);
  const yazma = istekler.filter((i) => i.yontem !== 'GET');

  ok(yazma.length >= 1 && onKosul(yazma[0]) === t0,
    'D1: bayat cihaz GÖRDÜĞÜ sürümle yazdı (koşulsuz upsert YOK)', onKosul(yazma[0]));
  const idler = sunucu.satir.veri.isyerleri.map((i) => i.id);
  ok(idler.indexOf('is-diger') !== -1,
    'D2: BAŞKA CİHAZIN kaydı GERİ ALINMADI / ezilmedi', idler.join(','));
  ok(idler.indexOf('is-C') !== -1,
    'D3: bayat cihazın değişikliği BİRLEŞTİRİLDİ (veri kaybı yok)', idler.join(','));
  ok(C.ISG.bulut.istatistik().cakisma >= 1,
    'D3: bayat yazma ÇAKIŞMA olarak tespit edildi',
    String(C.ISG.bulut.istatistik().cakisma));

  /* D4 — STATİK: sürüm bilinirken UPSERT (koşulsuz POST) kullanılmıyor.
     GÖREV 15 (P2-3 kayma düzeltmesi): kod artık "sürüm biliniyorsa koşullu yaz"
     dalı DEĞİL, damga yoksa ilk yükleme akışına devreden tek yol kullanıyor.
     İddialar bu güçlendirilmiş sözleşmeye göre yazıldı (gevşetme yok). */
  const gonderKod = jsYorumsuz(dosyaOku('assets/js/bulut.js')).split('function gonder(')[1] || '';
  ok(/var gorulen = durum\.sonUzakZaman;/.test(gonderKod),
    'D4: koşullu yazmanın referansı (gorulen) doğrudan satır damgasından alınıyor');
  /* MC-3 Faz 0: referans HAM sunucu dizesidir ve geçerliliği denetlenir.
     Geçersiz damgayla koşullu yazma KURULMAZ (fail-closed): aksi hâlde
     `guncelleme=eq.` koşulu sunucuda hiçbir satırla eşleşmez/yanlış eşleşir. */
  ok(/if \(!ISO_ZAMAN_KALIBI\.test\(String\(gorulen \|\| ''\)\)\)/.test(gonderKod),
    'D4: CAS referansının ISO geçerliliği yazma öncesi denetleniyor (fail-closed)');
  ok(/if \(!durum\.sonUzakZaman\) \{ return ilkYuklemeYap\(/.test(gonderKod),
    'D4: damga bilinmiyorken KOŞULSUZ upsert YOK — yazma ilk yükleme akışına devredilir');

  /* D5 — BİLİNEN AÇIK: veritabanı düzeyinde ETag/sürüm koşulu YOK.
     RLS yalnız oda/kurum/aktiflik denetler; istemci koşulu atlarsa bayat
     gövde kabul edilir. */
  const p3b = yorumsuz(dosyaOku('supabase/migrations/20261112_b3_p3_rls_tek_model.sql'));
  /* Politika gövdeleri (using + with check) toplanır: sürüm koşulu aranır. */
  const politikaGovdeleri = p3b.split('create policy').slice(1).map(function (p) { return p.split(';')[0]; });
  ok(politikaGovdeleri.length >= 3 &&
     politikaGovdeleri.every((g) => g.indexOf('guncelleme') === -1),
    'D5: RLS politikaları sürüm/ETag koşulu İÇERMİYOR (yalnız üyelik denetimi)',
    politikaGovdeleri.length + ' politika');
  bilinenAcik('S16/D5: Sunucu, istemci `guncelleme=eq.` koşulunu göndermezse bayat ' +
    'gövdeyi kabul eder. DB düzeyinde optimistic-lock yok; koşul yalnız istemci ' +
    'sözleşmesindedir. Öneri: P4/P5 kapsamında sunucu tarafı sürüm denetimi.');
}

/* ============ E) P2/P3 KAPSAM MATRİSİ (STATİK — davranış KANITLAMAZ) ====== */
/* sema_rls_test.js ile ÇAKIŞMAYAN ek kontroller: idempotency, grant matrisi,
   politika adı karşılaştırması, legacy kod davranışı. Hiçbir mevcut kontrol
   KALDIRILMAMIŞTIR (sema_rls_test.js 50 kontrol aynen durur). */
function bolumE() {
  console.log('--- E) P2/P3 kapsam matrisi (statik) ---');

  const p2 = dosyaOku('supabase/migrations/20261111_b3_p2_sema_onarim.sql');
  const p3a = dosyaOku('supabase/migrations/20261109_r4_v2_rol_parite.sql');
  const p3b = dosyaOku('supabase/migrations/20261112_b3_p3_rls_tek_model.sql');
  const v1 = dosyaOku('supabase/migrations/20261108_r4_auth_rls.sql');
  const p2k = yorumsuz(p2);
  const p3ak = yorumsuz(p3a);
  const p3bk = yorumsuz(p3b);

  /* E1 — İDEMPOTENTLİK (ikinci kez çalıştırma) */
  const tabloIf = (p2k.match(/create table if not exists/g) || []).length;
  const tabloCiplak = (p2k.match(/create table(?! if not exists)/g) || []).length;
  ok(tabloIf === 2 && tabloCiplak === 0,
    'E1: iki tablo da IF NOT EXISTS (ikinci çalıştırma güvenli)',
    'if=' + tabloIf + ', düz=' + tabloCiplak);
  ok((p2k.match(/create index if not exists/g) || []).length >= 2 &&
     !/create index(?! if not exists)/.test(p2k),
    'E1: indeksler IF NOT EXISTS');
  ok((p2k.match(/add column if not exists/g) || []).length >= 5,
    'E1: sütun onarımı ADD COLUMN IF NOT EXISTS',
    String((p2k.match(/add column if not exists/g) || []).length));

  const p2PolicyCreate = adlar(p2k, 'create policy "([^"]+)"');
  const p2PolicyDrop = adlar(p2k, 'drop policy if exists "([^"]+)"');
  ok(p2PolicyCreate.length > 0 && p2PolicyCreate.every((a) => p2PolicyDrop.indexOf(a) !== -1),
    'E1: P2 her CREATE POLICY öncesi DROP POLICY IF EXISTS', p2PolicyCreate.join(','));
  const p3bPolicyCreate = adlar(p3bk, 'create policy "([^"]+)"');
  const p3bPolicyDrop = adlar(p3bk, 'drop policy if exists "([^"]+)"');
  ok(p3bPolicyCreate.length > 0 && p3bPolicyCreate.every((a) => p3bPolicyDrop.indexOf(a) !== -1),
    'E1: P3-b her CREATE POLICY öncesi DROP POLICY IF EXISTS', p3bPolicyCreate.join(','));

  /* E2 — KISITLAR: katalog yoklamasıyla (tekrar çalıştırma hata vermez) */
  const katalogYoklama = (p2k.match(/if not exists \(\s*select 1 from pg_constraint/g) || []).length;
  ok(katalogYoklama >= 2,
    'E2: CHECK kısıtları pg_constraint yoklamasıyla ekleniyor', String(katalogYoklama));
  ok((p2k.match(/add constraint isg_uyelik_rol_kanonik/g) || []).length === 1,
    'E2: rol kısıtı onarım yolunda TEK kez ekleniyor');

  /* E3 — aktif=NULL = PASİF (fail-closed) */
  ok(/add column if not exists aktif boolean;/i.test(p2) &&
     !/add column if not exists aktif boolean[^;]*default/i.test(p2k),
    'E3: aktif sütunu VARSAYILANSIZ ekleniyor (mevcut satırlar NULL = pasif)');
  ok(!/^\s*update\s+public\.isg_uyelik/im.test(p2k),
    'E3: P2 hiçbir UPDATE çalıştırmıyor (toplu aktifleştirme yok)');

  /* E4 — ESKİ ROL KODLARI otomatik yükseltilmiyor (davranış: istemci) */
  const e = pencereKur({});
  ok(e.ISG.yetki.rolCoz('sistem') === 'goruntuleyici',
    'E4: "sistem" kodu YÜKSELTİLMİYOR (fail-closed)', e.ISG.yetki.rolCoz('sistem'));
  ok(e.ISG.yetki.rolCoz('uzman') === 'goruntuleyici',
    'E4: "uzman" kodu YÜKSELTİLMİYOR (fail-closed)', e.ISG.yetki.rolCoz('uzman'));
  ok(!/when\s+'sistem'\s+then/i.test(p3ak) && !/when\s+'uzman'\s+then/i.test(p3ak),
    'E4: SQL sözlüğünde de eski kodlar kanonik role EŞLENMİYOR');

  /* E5 — CHECK + eski satır etkileşimi belgelenmiş (gerçek davranış PG'de) */
  ok(/DİKKAT \(operasyonel\)/.test(p2),
    'E5: NOT VALID kısıtın ESKİ SATIRLARLA etkileşimi belgelenmiş');
  ok(/validate constraint isg_uyelik_rol_kanonik/.test(p2),
    'E5: VALIDATE adımı (dönüşümden sonra) yazılı');
}

/* ------- E2) P2/P3 kapsam matrisi (devam): politikalar, izinler, parite ---- */
function bolumE2() {
  console.log('--- E) P2/P3 kapsam matrisi (devam) ---');

  const p2 = dosyaOku('supabase/migrations/20261111_b3_p2_sema_onarim.sql');
  const p2k = yorumsuz(p2);
  const p3b = dosyaOku('supabase/migrations/20261112_b3_p3_rls_tek_model.sql');
  const p3bk = yorumsuz(p3b);
  const v1 = dosyaOku('supabase/migrations/20261108_r4_auth_rls.sql');

  /* E6 — ESKİ FOR ALL POLİTİKALARI: v1'den DİNAMİK olarak türetilir */
  const v1Politikalar = adlar(v1, 'create policy "([^"]+)"').filter((a) => /^isg_veri_/.test(a));
  const p3bDrop = adlar(p3bk, 'drop policy if exists "([^"]+)"');
  const kalan = v1Politikalar.filter((a) => p3bDrop.indexOf(a) === -1);
  ok(v1Politikalar.length >= 1 && kalan.length === 0,
    'E6: 20261108 (v1) `for all` politikası P3-b tarafından DÜŞÜRÜLÜYOR',
    kalan.length ? 'düşürülmeyen: ' + kalan.join(',') : v1Politikalar.join(','));
  ok(/for all to authenticated/.test(v1) && !/for all to authenticated/.test(p3bk),
    'E6: yeni politikalar KOMUT BAŞINA (for all YOK)');

  /* E7 — SELECT/INSERT/UPDATE/DELETE ayrımı (grant matrisi) */
  ok(/grant select, insert, update on table public\.isg_veri to authenticated/.test(p3bk),
    'E7: isg_veri → SELECT/INSERT/UPDATE veriliyor');
  ok(/revoke delete, truncate on table public\.isg_veri from authenticated/.test(p3bk) &&
     !/grant delete[^;]*isg_veri to authenticated/.test(p3bk),
    'E7: isg_veri → DELETE izni YOK (varsayılan red)');
  ok(/grant select on table public\.isg_uyelik to authenticated/.test(p2k) &&
     /revoke insert, update, delete, truncate, references, trigger\s+on table public\.isg_uyelik from authenticated/.test(p2k),
    'E7: isg_uyelik → yalnız SELECT (rol/kapsam yükseltme kapalı)');
  ok(/revoke all on table public\.isg_oda from anon, authenticated/.test(p2k),
    'E7: isg_oda → istemci erişimi tamamen kapalı');

  /* E8 — ODA ve KURUM izolasyonu */
  ok(/m\.oda = hedef_oda/.test(p3bk),
    'E8: üyelik satırı hedef odaya bağlanıyor (oda izolasyonu)');
  ok(/left join public\.isg_oda o on o\.oda = m\.oda/.test(p3bk),
    'E8: oda sicili (kurum) karara katılıyor');
  ok(/o\.kurum_id is null[\s\S]{0,140}?m\.kurum_id = o\.kurum_id/.test(p3bk),
    'E8: kurum eşleşmesi zorunlu (oda kurumu doluysa)');
  ok(/m\.aktif is true/.test(p3bk),
    'E8: pasif üyelik (aktif != true) erişemez');

  /* E9 — ANON: hâlâ AÇIK (bilinçli karar) */
  ok(!/drop policy if exists "isg_veri_anon"/.test(p3bk),
    'E9: isg_veri_anon DÜŞÜRÜLMÜYOR (anon kesimi kapsam dışı)');
  ok(/AÇIK RİSK/.test(p3b),
    'E9: anon açığı migration dosyasında AÇIK RİSK olarak yazılı');
  sinir('ANON ERİŞİMİ HÂLÂ AÇIK: `isg_veri_anon` politikası yerinde; 20261110 ' +
    'uygulanmadığı için anon anahtarıyla oda satırı okunup yazılabilir. B3 açığı ' +
    'bu betiklerden sonra KAPANMAZ (ayrı aşama kararı).');

  /* E10 — U-7 / U-15 paritesi ve test zinciri */
  const pkg = dosyaOku('package.json');
  ok(/"test":\s*"[^"]*rolparite_test\.js/.test(pkg) &&
     /"test":\s*"[^"]*sema_rls_test\.js/.test(pkg),
    'E10: U-7/U-15 parite testi + sema testi ana `npm test` zincirinde');
  ok(/"test:parite"/.test(pkg) && /"test:sema"/.test(pkg),
    'E10: ayrı çalıştırma komutları (test:parite / test:sema) mevcut');

  /* E11 — G1 / G2 senaryoları ve işlem bütünlüğü */
  ok(/G1:/.test(p2) && /G2:/.test(p2),
    'E11: G1 (20261108 uygulanmış) ve G2 (temiz kurulum) tanımlı');
  ok(/İKİ SENARYO/.test(p2) && /İKİNCİ KEZ/.test(p2),
    'E11: "iki kez çalıştırılabilir olmalı" şartı yazılı');
  ok(/begin;/.test(p2k) && /commit;/.test(p2k) && /begin;/.test(p3bk) && /commit;/.test(p3bk),
    'E11: P2 ve P3-b tek işlem içinde (BEGIN/COMMIT)');
}

/* ====== F) TEST PLANI BELGELERİ VE TEST TÜRÜ AYRIMI (STATİK) ============== */
/* P7'nin §3 ve §6 isterleri belgeye bağlanır: statik test ile gerçek
   PostgreSQL doğrulamasının karıştırılmadığı yazılı olmalıdır. */
function bolumF() {
  console.log('--- F) Test planı belgeleri ---');

  const plan = dosyaOku('test/P7-TEST-PLANI.md');
  const pg = dosyaOku('test/GERCEK-PG-TEST-PLANI.md');

  ok(/p7_senaryo_test\.js/.test(plan),
    'F1: ana test planı bu senaryo dosyasını listeliyor');
  ok(/sema_rls_test\.js/.test(plan) && /rolparite_test\.js/.test(plan) &&
     /rls-r4-v2\.js/.test(plan),
    'F2: ana plan ÜÇ mevcut test dosyasını da (birleştirme haritası) listeliyor');
  ok(/STATİK/.test(plan) && /Gerçek PostgreSQL/i.test(plan) && /MOCK/.test(plan),
    'F3: statik / mock / gerçek PostgreSQL ayrımı plana yazılmış');
  ok(/BILINEN ACIK/.test(plan) || /Bilinen açık/.test(plan),
    'F4: bilinen açıklar (anon, imzasız oturum, sunucu tarafı sürüm) planda');

  ok(/Ön ko[şs]ul/i.test(pg), 'F5: gerçek PG planı ÖN KOŞULLAR bölümü içeriyor');
  ok(/Sentetik/i.test(pg), 'F6: gerçek PG planı SENTETİK KULLANICI listesi içeriyor');
  ok(/Temizleme/i.test(pg), 'F7: gerçek PG planı TEMİZLEME prosedürü içeriyor');
  ok(/Beklenen/.test(pg), 'F8: gerçek PG planı BEKLENEN SQL SONUÇLARINI yazıyor');
  ok(/iki kez|İKİ KEZ|2 kez/.test(pg),
    'F9: gerçek PG planı "migration iki kez uygulanır" senaryosunu içeriyor');
  ok(/pg_policies/i.test(pg), 'F10: gerçek PG planı pg_policies envanterini içeriyor');
  ok(/auth\.uid\(\)/.test(pg), 'F11: gerçek PG planı auth.uid() davranışını içeriyor');
  ok(/CANLI|canlı proje/i.test(pg),
    'F12: gerçek PG planı CANLI projede çalıştırılmaması gerektiğini yazıyor');
  ok(/SUPABASE|Supabase/.test(pg), 'F13: gerçek PG planı Supabase test projesi şartını içeriyor');
}

/* ============================== ÇALIŞTIRICI =============================== */
(async function () {
  console.log('İSG Takip Merkezi — B3-3 / P7 senaryo testleri');
  console.log('TÜRLER: BIRIM (jsdom) + MOCK (sahte PostgREST) + STATİK (metin).');
  console.log('GERÇEK PostgreSQL testi BU DOSYADA YOK (test projesi yok).');
  console.log('');

  bolumA();
  bolumA2();
  bolumB();
  await bolumC();
  await bolumD();
  bolumE();
  bolumE2();
  bolumF();

  console.log('');
  console.log('BILINEN ACIK sayısı: ' + acikSayisi + ' (PASS sayılmaz — test/P7-TEST-PLANI.md §6)');
  console.log(basarisiz === 0
    ? 'SONUC: TUM KONTROLLER GECTI'
    : 'SONUC: BASARISIZ TEST SAYISI: ' + basarisiz);

  hepsiniKapat();
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});

