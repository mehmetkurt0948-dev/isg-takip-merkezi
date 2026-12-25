/* İSG Takip Merkezi — R4 v2 parite testi (U-7 ve U-15)
   Canlı ağa istek GİTMEZ; hiçbir SQL çalıştırılmaz.

   Neden bu test var:
     U-7  Aynı rol kaydı istemcide ve sunucuda FARKLI yetkiye çözülüyordu.
          'YONETICI'.toLocaleLowerCase('tr-TR') === 'yonetıcı' değeri eşleme
          tablosunda yoktu; istemci sessizce görüntüleyiciye iniyordu, SQL ise
          lower() ile yönetici veriyordu. Bu test, istemci fonksiyonunu hem
          sabit vektörlerle hem de hazırlanan SQL betiğindeki CASE tablosuyla
          KARŞILAŞTIRIR: iki taraf tek sözleşmeyi paylaşmalıdır.
     U-15 Salt okunur rol (Görüntüleyici, OSGB Müdürü) buluta yazmayı
          deniyordu; sunucu 403 dönüyor ve istemci tekrar deniyordu. Bu test,
          salt okunur oturumda hiçbir PATCH/POST üretilmediğini, 403 alındığında
          döngü oluşmadığını ve yetkili yazmanın korunduğunu kanıtlar.

   Çalıştırma: node test/rolparite_test.js */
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
const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms));

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, (eslesme, yol) => {
  ISG_SCRIPTLER.push(yol);
  return eslesme;
});

/* Sahte PostgREST: tek satırlı isg_veri + damga yoklaması + koşullu yazma.
   `yazmaKodu` >= 400 ise PATCH/POST bu kodla reddedilir (RLS 403 senaryosu). */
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
    if (s.yazmaKodu >= 400) { return Promise.resolve(yanit({ message: 'yetkisiz' }, s.yazmaKodu)); }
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



const PENCELER = [];
function hepsiniKapat() {
  PENCELER.forEach(function (dom) {
    try { dom.window.close(); } catch (hata) { /* yok say */ }
  });
  PENCELER.length = 0;
}

/* Üretim sayfasıyla aynı sırada yüklenen temiz bir pencere kurar. */
function pencereKur(secenek) {
  const sec = secenek || {};
  const dom = new JSDOM(indexMetni, {
    url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const pencere = dom.window;
  PENCELER.push(dom);
  pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
    matches: false, media: sorgu, onchange: null,
    addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent() { return false; }
  }));
  pencere.scrollTo = () => {};
  pencere.HTMLElement.prototype.scrollIntoView = () => {};
  pencere.alert = () => {};
  pencere.confirm = () => true;

  const sunucu = sahteSunucu(sec);
  pencere.fetch = function (url, secenekler) { return sunucu.fetch(url, secenekler); };

  ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));
  const ISG = pencere.ISG;

  /* Sunucuda hazır bir oda satırı olsun (koşullu PATCH yolu sınansın). */
  if (sec.bosSatir) {
    sunucu.satir = { veri: ISG.BOS_VERI(), guncelleme: '2026-11-09T10:00:00.000Z' };
  }

  /* Yerel depoyu sentetik hesaplarla doldurur (gerçek veri kullanılmaz). */
  const veri = ISG.BOS_VERI();
  (sec.kullanicilar || []).forEach((k) => veri.kullanicilar.push(k));
  ISG.depo.yukle(veri);

  return { pencere: pencere, ISG: ISG, sunucu: sunucu };
}

const AYAR = {
  url: 'https://ornek.supabase.co', anahtar: 'anon-test', oda: 'test-oda',
  otomatik: false, aralik: 30
};

function hesap(id, rol) {
  return {
    id: id, adSoyad: 'Sentetik ' + id, eposta: id + '@test.local', sifre: '2468',
    rol: rol, gorev: '', isyerleri: ['isyeri-1'], aktif: true, ilkKurulum: false, sonGiris: ''
  };
}

/* Oturum açar; bulut bağlantısını kurar ve ilk okumayı tamamlar. */
async function hazirla(secenek) {
  const e = pencereKur(secenek);
  const o = e.ISG.yetki.oturumAc(e.ISG.depo.kullaniciBul(secenek.oturumId));
  if (!o) { throw new Error('test: oturum açılamadı (' + secenek.oturumId + ')'); }
  await e.ISG.bulut.baglan(AYAR, false);
  await bekle(60);
  e.hazirlikYazma = e.sunucu.yazmalar().length; /* ilk eşitlemedeki yazma denemesi */
  e.sunucu.istekler.length = 0; /* hazırlık istekleri sayımdan düşülür */
  return e;
}

/* ============================ A) U-7 İSTEMCİ ============================== */
function bolumA() {
  const e = pencereKur({});
  const Y = e.ISG.yetki;

  /* Sabit vektörler: her satır (girdi, beklenen rol kimliği).
     Bunlar aynı zamanda SQL betiğinin "DOĞRULAMA" bölümündeki vektörlerdir. */
  const VEKTORLER = [
    ['YONETICI', 'yonetici', 'ASCII I Türkçe ı ya düşmemeli'],
    ['YÖNETİCİ', 'yonetici', 'Türkçe büyük harf'],
    ['yonetici', 'yonetici', 'kanonik kimlik'],
    ['yonetıcı', 'yonetici', 'eski tr-TR çıktısı da doğru role çözülür'],
    ['  YONETICI  ', 'yonetici', 'baş/son boşluk'],
    ['  ISG   UZMANI ', 'yetkili', 'iç boşluk sadeleştirme (SQL ile aynı)'],
    ['YONETICI\u0307', 'yonetici', 'ayrışmış birleşik nokta (U+0307)'],
    ['admin', 'yonetici', 'eski kısa yazım'],
    ['İSG UZMANI', 'yetkili', 'İ ile başlayan'],
    ['ISG UZMANI', 'yetkili', 'I ile başlayan'],
    ['isg uzmanı', 'yetkili', 'küçük Türkçe'],
    ['IŞ GÜVENLİĞİ UZMANI', 'yetkili', 'uzun ad, ASCII I'],
    ['İŞ GÜVENLİĞİ UZMANI', 'yetkili', 'uzun ad, Türkçe İ'],
    ['GÖRÜNTÜLEYİCİ', 'goruntuleyici', 'salt okunur rol'],
    ['GORUNTULEYICI', 'goruntuleyici', 'ASCII yazım'],
    ['OSGB MÜDÜRÜ', 'osgbMuduru', 'salt okunur rol'],
    ['OSGB MUDURU', 'osgbMuduru', 'ASCII yazım'],
    ['SİSTEM YÖNETİCİSİ', 'sistemYoneticisi', 'sistem rolü'],
    ['SISTEM YONETICISI', 'sistemYoneticisi', 'bitişik ASCII'],
    ['sysadmin', 'sistemYoneticisi', 'eski kısa yazım'],
    ['viewer', 'goruntuleyici', 'İngilizce varyant'],
    ['mudur', 'goruntuleyici', 'FAIL-CLOSED: tanınmayan rol'],
    ['taninmayan-rol', 'goruntuleyici', 'FAIL-CLOSED: uydurma rol'],
    ['', 'goruntuleyici', 'FAIL-CLOSED: boş'],
    ['   ', 'goruntuleyici', 'FAIL-CLOSED: yalnız boşluk']
  ];
  VEKTORLER.forEach(function (v) {
    ok(Y.rolCoz(v[0]) === v[1], 'U-7 rolCoz("' + v[0] + '") → ' + v[1], v[2]);
  });
  ok(Y.rolCoz(null) === 'goruntuleyici', 'U-7 rolCoz(null) → goruntuleyici (FAIL-CLOSED)');
  ok(Y.rolCoz(undefined) === 'goruntuleyici', 'U-7 rolCoz(undefined) → goruntuleyici (FAIL-CLOSED)');

  /* Kök neden doğrudan: eski yol 'yonetıcı' üretiyordu, yeni yol üretmiyor. */
  ok(Y.rolAnahtari('YONETICI') === 'yonetici',
    'U-7 rolAnahtari("YONETICI") === "yonetici"', Y.rolAnahtari('YONETICI'));

  /* Rol bayrakları: salt okunur küme tek yerden okunur (U-15 ile ortak). */
  ok(Y.rolTanimi('GORUNTULEYICI').saltOkunur === true, 'U-15 görüntüleyici saltOkunur');
  ok(Y.rolTanimi('GÖRÜNTÜLEYİCİ').saltOkunur === true,
    'U-15 Türkçe yazımla da saltOkunur (U-7 ile U-15 aynı çözümü kullanır)');
  ok(Y.rolTanimi('OSGB MÜDÜRÜ').saltOkunur === true, 'U-15 OSGB müdürü saltOkunur');
  ok(Y.rolTanimi('YONETICI').saltOkunur !== true, 'U-15 yönetici yazabilir');
  ok(Y.rolTanimi('İSG UZMANI').saltOkunur !== true, 'U-15 yetkili onaya gönderebilir');

  /* FAZ-3.8: OSGB Müdürünün İŞYERİ ekleme/düzenleme yetkisi (`isyeriYonetir`)
     `saltOkunur` bayrağını DEĞİŞTİRMEZ. Yetki yalnız `isg_isyeri` tablosunu
     kapsar (04 RLS: isg_osgb_yoneticisi); ortak kayıt (isg_veri) yazma kümesi
     ve rolün yönetim/onay bayrakları aynı kalır. */
  ok(Y.rolTanimi('OSGB MÜDÜRÜ').isyeriYonetir === true &&
    Y.rolTanimi('OSGB MÜDÜRÜ').saltOkunur === true &&
    Y.rolTanimi('OSGB MÜDÜRÜ').yonetir === false &&
    Y.rolTanimi('OSGB MÜDÜRÜ').onaylar === false,
    'FAZ-3.8: OSGB müdürü yalnız işyeri ekler/düzenler; yazma kümesi ve onay bayrağı değişmedi');
  const jsYazarMudur = Object.keys(Y.ROLLER).filter(function (k) {
    return !Y.rolTanimi(k).saltOkunur;
  }).sort();
  ok(jsYazarMudur.indexOf('osgbMuduru') < 0,
    'FAZ-3.8: `isyeriYonetir` OSGB müdürünü ortak kayıt yazarı YAPMADI', jsYazarMudur.join(','));
}


/* ===================== B) U-7 SQL / İSTEMCİ PARİTESİ ====================== */
/* Sunucu betiği çalıştırılmaz (test projesi yok); yalnız METİN olarak
   karşılaştırılır. Böylece iki taraf sessizce ayrışamaz. */
const SQL_DOSYA = 'supabase/migrations/20261109_r4_v2_rol_parite.sql';

function bolumB() {
  const sql = dosyaOku(SQL_DOSYA);
  const e = pencereKur({});
  const Y = e.ISG.yetki;

  /* 1) translate() çifti: karakter sayıları EŞİT olmalı. Eşit değilse
        PostgreSQL sonundaki karakterleri düşürür ve sessizce yanlış katlar. */
  const tr = /translate\(coalesce\(girdi,\s*''\),\s*'([^']*)',\s*'([^']*)'\)/.exec(sql);
  ok(!!tr, 'SQL: translate() katlama çifti bulundu');
  if (tr) {
    const kaynak = tr[1];
    const hedef = tr[2];
    const BEKLENEN = {
      'İ': 'i', 'I': 'i', 'ı': 'i', 'i': 'i',
      'Ş': 's', 'ş': 's', 'Ğ': 'g', 'ğ': 'g', 'Ç': 'c', 'ç': 'c',
      'Ö': 'o', 'ö': 'o', 'Ü': 'u', 'ü': 'u'
    };
    ok(kaynak.length === hedef.length,
      'SQL: translate() kaynak/hedef uzunluğu eşit', kaynak.length + '/' + hedef.length);
    let esit = kaynak.length === hedef.length;
    for (let i = 0; i < kaynak.length; i += 1) {
      if (hedef[i] !== BEKLENEN[kaynak[i]]) { esit = false; }
    }
    ok(esit, 'SQL: translate() her Türkçe harfi istemciyle AYNI ASCII karşılığına katlar');

    /* İstemci katlaması bu çiftin ürettiği sonucu vermeli. */
    let istemciUyumlu = true;
    for (let i = 0; i < kaynak.length; i += 1) {
      if (Y.rolAnahtari(kaynak[i]) !== hedef[i]) { istemciUyumlu = false; }
    }
    ok(istemciUyumlu, 'SQL/istemci: tek harf katlaması birebir aynı');
  }

  /* 2) Kanonik sözlük: CASE tablosu istemciyle aynı sonucu vermeli. */
  const CASE_ESLEME = {};
  const kalip = /when\s+'([^']+)'\s+then\s+'([^']+)'/g;
  let m = kalip.exec(sql);
  while (m) {
    CASE_ESLEME[m[1]] = m[2];
    m = kalip.exec(sql);
  }
  const caseAnahtarlari = Object.keys(CASE_ESLEME);
  ok(caseAnahtarlari.length >= 15,
    'SQL: kanonik sözlük tablosu okundu', caseAnahtarlari.length + ' anahtar');

  let ayniSonuc = true;
  const farklar = [];
  caseAnahtarlari.forEach(function (anahtar) {
    if (Y.rolCoz(anahtar) !== CASE_ESLEME[anahtar]) {
      ayniSonuc = false;
      farklar.push(anahtar + ': SQL=' + CASE_ESLEME[anahtar] + ' JS=' + Y.rolCoz(anahtar));
    }
  });
  ok(ayniSonuc, 'U-7 SQL/istemci: her rol yazımı AYNI role çözülür',
    farklar.length ? farklar.join(' | ') : '');

  /* 3) Kapsam: istemcide tanınan her yazım SQL'de de olmalı. */
  const jsAnahtarlari = Y.rolEslemeAnahtarlari();
  const eksik = jsAnahtarlari.filter(function (k) { return !CASE_ESLEME[k]; });
  ok(eksik.length === 0, 'U-7: istemcideki her rol yazımı SQL tablosunda var',
    eksik.length ? 'eksik: ' + eksik.join(', ') : jsAnahtarlari.length + ' yazım');

  /* 4) Kanonik kimlikler: ROLLER anahtarları da SQL'de kendine çözülmeli. */
  const kimlikler = Object.keys(Y.ROLLER);
  const kimlikFarki = kimlikler.filter(function (k) {
    return CASE_ESLEME[Y.rolAnahtari(k)] !== k;
  });
  ok(kimlikFarki.length === 0, 'U-7: kanonik rol kimlikleri SQL tablosunda birebir',
    kimlikFarki.length ? 'fark: ' + kimlikFarki.join(', ') : kimlikler.join(','));

  /* 5) Fail-closed: SQL'in varsayılan dalı görüntüleyici olmalı. */
  ok(/else\s+'goruntuleyici'/.test(sql), 'U-7 SQL: tanınmayan rol görüntüleyiciye düşer (fail-closed)');

  /* 6) Yazma kümesi: SQL ile istemci AYNI rolleri yazar saymalı.
        İstemci ölçütü `saltOkunur` bayrağıdır (tek karar noktası). */
  const yz = /select\s+coalesce\(kanonik_rol\s+in\s*\(([^)]*)\)/.exec(sql);
  ok(!!yz, 'U-15 SQL: isg_rol_yazar yazma kümesi bulundu');
  if (yz) {
    const sqlYazar = yz[1].split(',').map(function (p) {
      return p.trim().replace(/^'|'$/g, '');
    }).sort();
    const jsYazar = kimlikler.filter(function (k) {
      return !Y.rolTanimi(k).saltOkunur;
    }).sort();
    ok(JSON.stringify(sqlYazar) === JSON.stringify(jsYazar),
      'U-15 SQL/istemci: yazabilen roller aynı', 'SQL=' + sqlYazar.join(',') + ' JS=' + jsYazar.join(','));
  }
}

/* ============================ C) U-15 DAVRANIŞ ============================ */
/* Salt okunur oturumda ORTAK KAYDA hiç yazılmamalı; yazma yetkisi olan
   oturumda yazma korunmalı; sunucu 403 derse döngü doğmamalı. */
async function bolumC() {
  const HESAPLAR = [
    hesap('u-gor', 'GORUNTULEYICI'),
    hesap('u-osgb', 'OSGB MÜDÜRÜ'),
    hesap('u-yet', 'yetkili'),
    hesap('u-yon', 'YONETICI')
  ];

  /* --- C1: Görüntüleyici oturumu — hiçbir POST/PATCH yok --- */
  const a = await hazirla({
    kullanicilar: HESAPLAR, bosSatir: true, oturumId: 'u-gor'
  });

  const aDurum = a.ISG.bulut.yazmaDurumu();
  ok(aDurum.izinli === false && aDurum.kod === 'salt-okunur',
    'U-15 görüntüleyici: yazma kapalı', aDurum.kod);
  ok(a.hazirlikYazma === 0,
    'U-15 görüntüleyici: İLK eşitlemede de yazma denemesi yok', String(a.hazirlikYazma));

  /* Yerel değişiklik üret (denetim yazımı depo.kaydet()'i tetikler). */
  a.ISG.depo.denetimEkle({ tur: 'test', islem: 'yerel', ozet: 'yerel değişiklik' });
  await bekle(120);
  ok(a.sunucu.yazmalar().length === 0,
    'U-15 görüntüleyici: yerel değişiklik buluta GÖNDERİLMEDİ',
    a.sunucu.yazmalar().map(function (i) { return i.yontem; }).join(','));

  const aElle = await a.ISG.bulut.gonder(true);
  await bekle(80);
  ok(aElle === false, 'U-15 görüntüleyici: elle gönderim reddedildi (istek üretilmedi)');
  ok(a.sunucu.yazmalar().length === 0, 'U-15 görüntüleyici: elle gönderimde de POST/PATCH yok');

  const aOzet = a.ISG.bulut.ozet();
  ok(aOzet.yazmaKapali === true && String(aOzet.metin).indexOf('salt okunur') >= 0,
    'U-15 görüntüleyici: arayüz "kaydedildi" demiyor', aOzet.metin);
  ok(String(aOzet.ayrinti).indexOf('buluta gönderilmedi') >= 0,
    'U-15 görüntüleyici: bekleyen yerel değişiklik açıkça bildirildi');

  /* OKUMA sürmeli: yalnız GET üretilir. (cek(true) "değişiklik yok" için
     false döner; bu bir hata değildir. Kanıt: istek kaydı.) */
  const aIstekOnce = a.sunucu.istekler.length;
  await a.ISG.bulut.cek(true);
  await bekle(60);
  const aOkuma = a.sunucu.istekler.slice(aIstekOnce);
  ok(aOkuma.length >= 1 && aOkuma.every(function (i) { return i.yontem === 'GET'; }),
    'U-15 görüntüleyici: okuma (GET) çalışmaya devam ediyor',
    aOkuma.map(function (i) { return i.yontem; }).join(','));
  ok(a.sunucu.yazmalar().length === 0, 'U-15 görüntüleyici: okuma sırasında da yazma yok');

  /* --- C2: OSGB Müdürü oturumu — aynı kapı --- */
  const b = await hazirla({
    kullanicilar: HESAPLAR, bosSatir: true, oturumId: 'u-osgb'
  });
  b.ISG.depo.denetimEkle({ tur: 'test', islem: 'yerel', ozet: 'yerel değişiklik' });
  await b.ISG.bulut.gonder(true);
  await bekle(80);
  ok(b.ISG.bulut.yazmaDurumu().kod === 'salt-okunur', 'U-15 OSGB müdürü: yazma kapalı');
  ok(b.sunucu.yazmalar().length === 0, 'U-15 OSGB müdürü: POST/PATCH üretilmedi');

  /* Yukarı gönderim seçeneği de yazma üretmemeli (damgalama yapılmaz). */
  const bBaglan = await b.ISG.bulut.baglan(AYAR, true);
  await bekle(80);
  ok(bBaglan !== null && b.sunucu.yazmalar().length === 0,
    'U-15 OSGB müdürü: "bu cihazdaki veriyi yükle" yazma üretmedi');

  /* --- C3: Yetkili — yazma korunur, 403 döngüsü YOK --- */
  /* Önce role göre kapının AÇIK olduğunu kanıtla (bulut senkronu öncesi). */
  const c0 = pencereKur({ kullanicilar: HESAPLAR, bosSatir: true });
  c0.ISG.yetki.oturumAc(c0.ISG.depo.kullaniciBul('u-yet'));
  ok(c0.ISG.bulut.yazmaDurumu().izinli === true,
    'U-15 yetkili: rol gereği yazma AÇIK (kapı yalnız salt okunuru engeller)');

  const c = await hazirla({
    kullanicilar: HESAPLAR, bosSatir: true, oturumId: 'u-yet',
    yazmaKodu: 403
  });
  /* İlk eşitleme yazma denedi ve 403 aldı: EN FAZLA BİR deneme (yeniden
     deneme yok). Bu, döngünün daha senkron aşamasında kırıldığını gösterir. */
  ok(c.hazirlikYazma <= 1, 'U-15 yetkili: 403 alındıktan sonra YENİDEN DENENMEDİ',
    String(c.hazirlikYazma));
  ok(c.ISG.bulut.yazmaDurumu().kod === 'sunucu-reddi',
    'U-15 yetkili: 403 oturum boyunca hatırlandı');

  const cOzet = c.ISG.bulut.ozet();
  ok(cOzet.yazmaKapali === true && String(cOzet.ayrinti).indexOf('403') >= 0,
    'U-15 yetkili: 403 durumu arayüzde açıkça yazıyor', cOzet.ayrinti);
  ok(String(cOzet.ayrinti).indexOf('buluta gönderilmedi') >= 0,
    'U-15 yetkili: 403 sonrası yerel değişiklik korundu ve bildirildi');

  /* Döngü testi: aynı oturumda yeni denemeler istek ÜRETMEZ. */
  const cOnce = c.sunucu.yazmalar().length;
  await c.ISG.bulut.gonder(true);
  c.ISG.depo.denetimEkle({ tur: 'test', islem: 'tekrar', ozet: 'ikinci değişiklik' });
  await bekle(150);
  await c.ISG.bulut.gonder(true);
  await bekle(80);
  ok(c.sunucu.yazmalar().length === cOnce,
    'U-15 yetkili: 403 sonrası YENİ istek yok (döngü kırıldı)',
    c.sunucu.yazmalar().length + ' / beklenen ' + cOnce);

  /* --- C4: Yönetici — yazma gerçekten gider ve durum temizlenir --- */
  const d = await hazirla({
    kullanicilar: HESAPLAR, bosSatir: true, oturumId: 'u-yon'
  });
  const dOnce = d.sunucu.yazmalar().length;
  d.ISG.depo.denetimEkle({ tur: 'test', islem: 'yaz', ozet: 'yönetici yazımı' });
  await d.ISG.bulut.gonder(true);
  await bekle(120);
  const dSonra = d.sunucu.yazmalar();
  ok(dSonra.length > dOnce, 'U-15 yönetici: yazma sunucuya gitti',
    dSonra.map(function (i) { return i.yontem; }).join(','));
  ok(dSonra[dSonra.length - 1].yontem === 'PATCH' || dSonra[dSonra.length - 1].yontem === 'POST',
    'U-15 yönetici: yazma yöntemi PATCH/POST');
  ok(!!d.sunucu.satir && Array.isArray(d.sunucu.satir.veri.personel),
    'U-15 yönetici: sunucu satırı gerçekten güncellendi');
  const dOzet = d.ISG.bulut.ozet();
  ok(!dOzet.yazmaKapali, 'U-15 yönetici: arayüz salt okunur göstermiyor', dOzet.metin);
  ok(String(dOzet.ayrinti).indexOf('bekleyen değişiklik') < 0,
    'U-15 yönetici: başarılı yazmadan sonra bekleyen değişiklik kalmadı', dOzet.ayrinti);
}

/* ============================== ÇALIŞTIRICI =============================== */
(async function () {
  bolumA();
  bolumB();
  await bolumC();
  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  hepsiniKapat();
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});

