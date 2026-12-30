/* İSG Takip Merkezi — K-03=A arka plan sağlık çağrısı sessizliği testi

   Sorun: `sistemYoneticisi` ve `osgbMuduru` oturumlarında ekranlar çizilirken
   arka planda `saglikTakipIsyeriSay` / `saglikTakipSay` / `saglikErisimTalepleri`
   gibi sağlık okumaları deneniyordu. K-03=A kapısı bu çağrıları haklı olarak
   reddedip her çizimde `#sistem → İşlem geçmişi`ne `Erişim reddi`
   (`tur: 'saglik-erisim'`) kaydı düşürüyordu.

   Bu test ekranların bu çağrıları HİÇ YAPMADIĞINI, güvenlik kapılarının ise
   AYNEN DURDUĞUNU kanıtlar. Üretimin kendi arayüzü (index.html + assets/js/*.js)
   jsdom içinde çalıştırılır; hiçbir üretim kodu test için değiştirilmez,
   canlı ağa HİÇ istek gitmez.

   Kanıtlanan davranışlar:
     A) `sistemYoneticisi`: #panel, #isyerleri, #ekip, #sistem, #onaylar, #saglik,
        #kurum, #rapor ekranları çizilirken sağlık okuma çağrısı YAPILMAZ,
        yeni `saglik-erisim` denetim kaydı DÜŞMEZ.
     B) `osgbMuduru`: aynı ekranlarda aynı sessizlik.
     C) #sistem işyeri ayrıntısı sağlık sayısı yerine "Kısıtlı" gösterir;
        #isyerleri silme/temizleme onayları sağlık sayımı çağırmaz ve onay
        metni sağlık sayısının kısıtlı olduğunu söyler.
     D) K-03=A regresyonu: doğrudan `D.saglikTakipIsyeriSay`, `D.saglikTakipSay`,
        `D.saglikTakipListe`, `D.saglikErisimTalepleri` çağrıları hâlâ
        reddedilir, 0/boş döner ve `saglik-erisim` kaydı YAZILIR; yazma kapısı
        hâlâ hata fırlatır.
     E) Yetkili kullanıcı (kapsamı dolu, belgeli işyeri hekimi) davranışı
        DEĞİŞMEZ: sağlık sayımı çağrılır, gerçek sayı görünür, ret kaydı yoktur.

   Çalıştırma: node test/f42b2_k03_arka_plan_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
let hataSayisi = 0;
function ok(kosul, ad, deger) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (deger ? ' [' + deger + ']' : ''));
  if (!kosul) { process.exitCode = 1; hataSayisi += 1; }
  return !!kosul;
}

/* 1) Üretim sayfası hangi sırada yüklüyorsa test de aynı sırayla yükler. */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?#]+)/g, (eslesme, yol) => {
  ISG_SCRIPTLER.push(yol);
  return eslesme;
});
if (ISG_SCRIPTLER.length < 10) {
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
/* Ağ kapısı: hiçbir koşulda dış istek atılmaz; atılırsa test bunu sayar. */
const AG_ISTEKLERI = [];
pencere.fetch = function (adres) {
  AG_ISTEKLERI.push(String(adres));
  return Promise.reject(new Error('test: ag kapali'));
};
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const belge = pencere.document;

/* 2) Sentetik veri: tek OSGB, iki işyeri, iki personel, üç hesap.
   Sağlık kaydı yetkili işyeri hekimi oturumuyla eklenir (K-02=A). */
const sistemYoneticisi = {
  id: 'u-sis', adSoyad: 'Sistem Yoneticisi', eposta: 'sis@test.local', sifre: 'Sifre-sis',
  rol: 'sistemYoneticisi', kurumId: '', isyerleri: [], tumIsyerleri: false, aktif: true
};
const osgbMudur = {
  id: 'u-osgb', adSoyad: 'OSGB Muduru', eposta: 'osgb@test.local', sifre: 'Sifre-osgb',
  rol: 'osgbMuduru', kurumId: 'kr-1', isyerleri: [], aktif: true
};
const hekim = {
  id: 'u-hekim', adSoyad: 'Isyeri Hekimi Dr. Deniz', eposta: 'hekim@test.local', sifre: 'Sifre-hekim',
  rol: 'yonetici', kurumId: 'kr-1', nitelik: 'isyeriHekimi', hekimBelge: 'HK-TEST',
  belgeBitis: '2099-12-31', isyerleri: ['isyeri-1'], tumIsyerleri: false, aktif: true
};

function baslangicVerisi() {
  const veri = ISG.BOS_VERI();
  veri.ayarlar.kurum = 'Test OSGB';
  veri.kurumlar = [{ id: 'kr-1', ad: 'Birinci OSGB' }];
  /* O-2: hedefli sağlık yazmasında hekim de aktif görevlendirme arar
     (sunucudaki `isg_hekim_yazabilir` paritesi); fikstürde atama açıktır. */
  veri.isyerleri = [
    { id: 'isyeri-1', ad: 'Isyeri Bir', kurumId: 'kr-1', tehlikeSinifi: 'az', calisanSayisi: 1,
      uzmanGorevlendirmeleri: [{ kullaniciId: 'u-hekim', aktif: true, baslangic: '2026-01-01' }] },
    { id: 'isyeri-2', ad: 'Isyeri Iki', kurumId: 'kr-1', tehlikeSinifi: 'tehlikeli', calisanSayisi: 1 }
  ];
  veri.personel = [
    { id: 'p1', adSoyad: 'Personel Bir', isyeriId: 'isyeri-1', sicil: 'S1' },
    { id: 'p2', adSoyad: 'Personel Iki', isyeriId: 'isyeri-2', sicil: 'S2' }
  ];
  veri.kullanicilar = [sistemYoneticisi, osgbMudur, hekim].map((kisi) => Object.assign({}, kisi));
  veri.denetim = [];
  return veri;
}
function veriyiYukle(veri) { ISG.depo.geriYukle(veri || baslangicVerisi()); }

/* yardımcılar */
function oturumAc(kullanici, hash) {
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  pencere.location.hash = hash || '#panel';
  ISG.yetki.oturumAc(kullanici);
  ISG.uygulama.girisSonrasi();
}
function gorunumHtml() {
  const kutu = belge.getElementById('gorunum');
  return kutu ? kutu.innerHTML : '';
}
function dugme(islem, id) {
  return belge.querySelector('[data-islem="' + islem + '"]' + (id ? '[data-id="' + id + '"]' : ''));
}
function onayDiyalogunuKapat() {
  const diyalog = belge.getElementById('onayDiyalog');
  if (diyalog) { diyalog.removeAttribute('open'); }
}
/* `İşlem geçmişi`nde "Erişim reddi" olarak görünen kayıtlar. */
function erisimReddiSayisi() {
  return (ISG.yetki.denetimListe() || []).filter((kayit) => kayit && kayit.tur === 'saglik-erisim').length;
}
function erisimReddiKayitlari() {
  return (ISG.yetki.denetimListe() || []).filter((kayit) => kayit && kayit.tur === 'saglik-erisim');
}

/* Sağlık okuma yüzeylerine sayaç takılır: ekran çizimi sırasında çağrı HİÇ
   yapılmadığını sayıyla kanıtlar. Sayaçlar ölçüm sonunda geri alınır. */
const IZLENEN = [
  ['depo', 'saglikTakipIsyeriSay'],
  ['depo', 'saglikTakipSay'],
  ['depo', 'saglikTakipListe'],
  ['depo', 'saglikTakipBul'],
  ['depo', 'saglikCalismaKitaplari'],
  ['depo', 'saglikCalismaKitabiBul'],
  ['depo', 'saglikErisimTalepleri'],
  ['saglikTakip', 'erisimTalepleri'],
  ['saglikTakip', 'listele']
];
function cagriSayaciKur() {
  const sayac = {};
  const geriAlListesi = [];
  IZLENEN.forEach((cift) => {
    const kap = ISG[cift[0]];
    const ad = cift[1];
    if (!kap || typeof kap[ad] !== 'function') { return; }
    const asil = kap[ad];
    const anahtar = cift[0] + '.' + ad;
    sayac[anahtar] = 0;
    kap[ad] = function () {
      sayac[anahtar] += 1;
      return asil.apply(this, arguments);
    };
    geriAlListesi.push(() => { kap[ad] = asil; });
  });
  return {
    sayac,
    geriAl: function () { geriAlListesi.forEach((geriAl) => geriAl()); }
  };
}
function toplamCagri(sayac) {
  return Object.keys(sayac).reduce((toplam, anahtar) => toplam + sayac[anahtar], 0);
}
function cagriDokumu(sayac) {
  return Object.keys(sayac).filter((a) => sayac[a]).map((a) => a + '=' + sayac[a]).join(', ') || 'cagri yok';
}
/* Bir eylem dizisini hem `saglik-erisim` kaydı hem sağlık okuma çağrısı
   sayacıyla ölçer. */
function olcum(eylem) {
  const oncekiRed = erisimReddiSayisi();
  const s = cagriSayaciKur();
  try { eylem(); } finally { s.geriAl(); }
  return {
    yeniRed: erisimReddiSayisi() - oncekiRed,
    cagri: toplamCagri(s.sayac),
    dokum: cagriDokumu(s.sayac)
  };
}

/* ---------- 0) Fikstür: yetkili hekim bir sağlık kaydı ekler ---------- */
veriyiYukle();
oturumAc(hekim, '#panel');
ISG.saglikTakip.kaydet({
  personelId: 'p1', isyeriId: 'isyeri-1', tarih: '2026-03-01',
  doktor: 'Dr. Test', sonMuayene: 'Elverisli'
});
ok(ISG.depo.saglikTakipIsyeriSay('isyeri-1') === 1,
  'O1 fikstür: yetkili hekim işyeri sağlık sayımını 1 görüyor',
  String(ISG.depo.saglikTakipIsyeriSay('isyeri-1')));

/* ---------- A) sistemYoneticisi: ekranlar sessiz ---------- */
const EKRANLAR = ['panel', 'isyerleri', 'ekip', 'sistem', 'onaylar', 'saglik', 'kurum', 'rapor'];
veriyiYukle();
oturumAc(sistemYoneticisi, '#panel');
ok(ISG.yetki.saglikKarar('goruntule') === false && ISG.yetki.saglikGoruntule() === false,
  'A0 sistemYoneticisi: K-03=A sağlık okuma kararı RET (kapı değişmedi)');
EKRANLAR.forEach((ekran) => {
  const m = olcum(() => {
    oturumAc(sistemYoneticisi, '#' + ekran);
    ISG.uygulama.ciz(true);
  });
  ok(m.yeniRed === 0 && m.cagri === 0,
    'A ' + ekran + ': sıfır Erişim reddi, sıfır sağlık okuma çağrısı',
    'yeniRed=' + m.yeniRed + ' | ' + m.dokum);
});

/* A9) #sistem işyeri ayrıntısı: sağlık sayımı çağrılmaz, sayı "Kısıtlı" */
oturumAc(sistemYoneticisi, '#sistem');
const detayOlcum = olcum(() => {
  const b = dugme('sistem-isyeri-detay', 'isyeri-1');
  if (!b) { throw new Error('sistem-isyeri-detay dugmesi yok'); }
  b.click();
});
ok(detayOlcum.yeniRed === 0 && detayOlcum.cagri === 0,
  'A9 #sistem işyeri ayrıntısı: sağlık sayımı çağrılmadı',
  'yeniRed=' + detayOlcum.yeniRed + ' | ' + detayOlcum.dokum);
const sistemDetay = belge.getElementById('sistemIsyeriDetay');
ok(!!sistemDetay && /Kısıtlı/.test(sistemDetay.textContent) &&
  !/sağlık kaydı:\s*\d+/.test(sistemDetay.textContent),
  'A10 işyeri ayrıntısı sağlık sayısı yerine "Kısıtlı" gösteriyor',
  sistemDetay ? sistemDetay.textContent.replace(/\s+/g, ' ').trim().slice(0, 160) : 'yok');

/* ---------- B) osgbMuduru: ekranlar sessiz ---------- */
veriyiYukle();
oturumAc(osgbMudur, '#panel');
ok(ISG.yetki.saglikKarar('goruntule') === false && ISG.yetki.saglikGoruntule() === false,
  'B0 osgbMuduru: K-03=A sağlık okuma kararı RET (kapı değişmedi)');
EKRANLAR.forEach((ekran) => {
  const m = olcum(() => {
    oturumAc(osgbMudur, '#' + ekran);
    ISG.uygulama.ciz(true);
  });
  ok(m.yeniRed === 0 && m.cagri === 0,
    'B ' + ekran + ': sıfır Erişim reddi, sıfır sağlık okuma çağrısı',
    'yeniRed=' + m.yeniRed + ' | ' + m.dokum);
});

/* ---------- C) #isyerleri onay pencereleri ---------- */
veriyiYukle();
oturumAc(sistemYoneticisi, '#isyerleri');
let isyeriSilMetni = '';
const isyeriSilOlcum = olcum(() => {
  const b = dugme('isyeri-sil', 'isyeri-1');
  if (!b) { throw new Error('isyeri-sil dugmesi yok'); }
  b.click();
  isyeriSilMetni = belge.getElementById('onayMetin').textContent;
  onayDiyalogunuKapat();
});
ok(isyeriSilOlcum.yeniRed === 0 && isyeriSilOlcum.cagri === 0,
  'C1 işyeri silme onayı sağlık sayımı çağırmaz',
  'yeniRed=' + isyeriSilOlcum.yeniRed + ' | ' + isyeriSilOlcum.dokum);
ok(/kısıtlı/i.test(isyeriSilMetni) && /silinmez/i.test(isyeriSilMetni),
  'C2 işyeri silme onayı sağlık sayısının kısıtlı olduğunu söyler',
  isyeriSilMetni.slice(0, 140));

let personelSilMetni = '';
oturumAc(sistemYoneticisi, '#personel');
const personelSilOlcum = olcum(() => {
  const b = dugme('personel-sil', 'p1');
  if (!b) { throw new Error('personel-sil dugmesi yok'); }
  b.click();
  personelSilMetni = belge.getElementById('onayMetin').textContent;
  onayDiyalogunuKapat();
});
ok(personelSilOlcum.yeniRed === 0 && personelSilOlcum.cagri === 0,
  'C3 personel silme onayı sağlık sayımı çağırmaz',
  'yeniRed=' + personelSilOlcum.yeniRed + ' | ' + personelSilOlcum.dokum);
ok(/kısıtlı/i.test(personelSilMetni) && /silinmez/i.test(personelSilMetni),
  'C4 personel silme onayı sağlık sayısının kısıtlı olduğunu söyler',
  personelSilMetni.slice(0, 140));

let listeTemizleMetni = '';
oturumAc(sistemYoneticisi, '#personel');
const listeTemizleOlcum = olcum(() => {
  const b = dugme('personel-temizle', 'isyeri-1');
  if (!b) { throw new Error('personel-temizle dugmesi yok'); }
  b.click();
  listeTemizleMetni = belge.getElementById('onayMetin').textContent;
  onayDiyalogunuKapat();
});
ok(listeTemizleOlcum.yeniRed === 0 && listeTemizleOlcum.cagri === 0,
  'C5 personel listesi temizleme onayı sağlık sayımı çağırmaz',
  'yeniRed=' + listeTemizleOlcum.yeniRed + ' | ' + listeTemizleOlcum.dokum);
ok(/kısıtlı/i.test(listeTemizleMetni) && /silinmez/i.test(listeTemizleMetni),
  'C6 liste temizleme onayı sağlık sayısının kısıtlı olduğunu söyler',
  listeTemizleMetni.slice(0, 140));
ok((ISG.depo.al().isyerleri || []).length === 2 && (ISG.depo.al().personel || []).length === 2,
  'C7 onaylar yalnız açıldı; veri silinmedi',
  'isyeri=' + (ISG.depo.al().isyerleri || []).length + ' personel=' + (ISG.depo.al().personel || []).length);

/* ---------- D) K-03=A regresyonu: doğrudan çağrı yine reddedilir ---------- */
veriyiYukle();
oturumAc(sistemYoneticisi, '#panel');
ok(ISG.yetki.saglikIzin(null).goruntule === false && ISG.yetki.saglikIzin(null).ekle === false,
  'D0 sistemYoneticisi: sağlık izni (goruntule/ekle) kapalı');
const redBaslangic = erisimReddiSayisi();
ok(ISG.depo.saglikTakipIsyeriSay('isyeri-1') === 0,
  'D1 doğrudan D.saglikTakipIsyeriSay 0 döner (veri sızmaz)');
ok(erisimReddiSayisi() === redBaslangic + 1 &&
  /saglikTakipIsyeriSay/.test(erisimReddiKayitlari().slice(-1)[0].ozet || ''),
  'D2 doğrudan işyeri sayımı denemesi Erişim reddi olarak yazıldı',
  erisimReddiKayitlari().slice(-1)[0].ozet);

const redSay = erisimReddiSayisi();
ok(ISG.depo.saglikTakipSay('p1') === 0 && ISG.depo.saglikTakipListe('isyeri-1', '').length === 0 &&
  ISG.depo.saglikCalismaKitaplari().length === 0 && ISG.depo.saglikErisimTalepleri().length === 0,
  'D3 doğrudan kişi sayımı / liste / kitap / talep listesi boş döner');
ok(erisimReddiSayisi() === redSay + 4,
  'D4 dört doğrudan okuma denemesi de Erişim reddi yazdı',
  'yeni=' + (erisimReddiSayisi() - redSay));

let yazmaHatasi = '';
try {
  ISG.saglikTakip.kaydet({
    personelId: 'p1', isyeriId: 'isyeri-1', tarih: '2026-09-09', doktor: 'Dr. Test', sonMuayene: 'Elverisli'
  });
} catch (hata) { yazmaHatasi = (hata && hata.message) || String(hata); }
ok(/değiştiremez|yetkili işyeri hekimi/i.test(yazmaHatasi) &&
  ISG.depo.saglikTakipIsyeriSay('isyeri-1') === 0,
  'D5 sistemYoneticisi sağlık kaydı yine yazamıyor (kasa değişmedi)', yazmaHatasi.slice(0, 120));

/* D6) Reddin görünürlüğü: #sistem ekranı "Erişim reddi" etiketiyle listeler. */
oturumAc(sistemYoneticisi, '#sistem');
ok(/Erişim reddi/.test(gorunumHtml()),
  'D6 #sistem → İşlem geçmişi reddi "Erişim reddi" olarak gösteriyor');

/* D7) osgbMuduru: doğrudan okumalar da reddedilir ve yazılır. */
veriyiYukle();
oturumAc(osgbMudur, '#panel');
ok(ISG.yetki.saglikIzin(null).goruntule === false && ISG.yetki.saglikIzin(null).ekle === false,
  'D7 osgbMuduru: sağlık izni (goruntule/ekle) kapalı');
const mudurRedOnce = erisimReddiSayisi();
ok(ISG.depo.saglikTakipIsyeriSay('isyeri-1') === 0 && ISG.depo.saglikTakipSay('p1') === 0 &&
  ISG.depo.saglikTakipListe('isyeri-1', '').length === 0,
  'D8 OSGB Müdürü doğrudan okumaları 0/boş döner');
ok(erisimReddiSayisi() === mudurRedOnce + 3,
  'D9 OSGB Müdürünün doğrudan okuma denemeleri Erişim reddi yazdı',
  'yeni=' + (erisimReddiSayisi() - mudurRedOnce));

/* ---------- E) Yetkili kullanıcı davranışı değişmedi ---------- */
veriyiYukle();
oturumAc(hekim, '#panel');
ok(ISG.yetki.saglikGoruntule() === true, 'E1 yetkili işyeri hekimi: sağlık okuma açık');
oturumAc(hekim, '#sistem');
/* Önceki bölümden kalan açık ayrıntı paneli bu bölüme taşınmasın. */
ISG.ui.sistemIsyeriId = '';
const hekimOlcum = olcum(() => {
  ISG.uygulama.ciz(true);
  const b = dugme('sistem-isyeri-detay', 'isyeri-1');
  if (!b) { throw new Error('hekim icin sistem-isyeri-detay dugmesi yok'); }
  b.click();
});
ok(hekimOlcum.yeniRed === 0, 'E2 yetkili hekimde ret kaydı oluşmaz', 'yeniRed=' + hekimOlcum.yeniRed);
ok(/saglikTakipIsyeriSay=1/.test(hekimOlcum.dokum),
  'E3 yetkili hekimde işyeri sağlık sayımı çağrılır', hekimOlcum.dokum);
const hekimDetay = belge.getElementById('sistemIsyeriDetay');
ok(!!hekimDetay && /1 sağlık kaydı/.test(hekimDetay.textContent) &&
  !/Kısıtlı/.test(hekimDetay.textContent),
  'E4 yetkili hekim gerçek sayıyı görür (Kısıtlı değil)',
  hekimDetay ? hekimDetay.textContent.replace(/\s+/g, ' ').trim().slice(0, 160) : 'yok');

/* E5) Yetkili hekimin işyeri silme onayı sayıyı ve mevzuat notunu korur. */
veriyiYukle();
oturumAc(hekim, '#isyerleri');
let hekimSilMetni = '';
const hekimSilOlcum = olcum(() => {
  const b = dugme('isyeri-sil', 'isyeri-1');
  if (!b) { throw new Error('hekim icin isyeri-sil dugmesi yok'); }
  b.click();
  hekimSilMetni = belge.getElementById('onayMetin').textContent;
  onayDiyalogunuKapat();
});
ok(hekimSilOlcum.yeniRed === 0 && /1 sağlık \(muayene\) kaydı silinmez/.test(hekimSilMetni) &&
  !/kısıtlı/i.test(hekimSilMetni),
  'E5 yetkili hekim silme onayında gerçek sağlık sayısı görünür',
  hekimSilMetni.slice(0, 160));

/* ---------- Z) Ağ kapalı kaldı; sağlık uçuna istek yok ---------- */
/* Test ağı kapalıdır; tek istek üretimin mevcut ortak kayıt eşitlemesidir
   (`isg_veri`) ve `fetch` kapısında reddedilir. Sağlık verisi uçlarına
   (tablo/servis) hiçbir istek çıkmadığı ayrıca sınanır. */
ok(!AG_ISTEKLERI.some((adres) => /saglik/i.test(adres)),
  'Z1 sağlık içeren dış ağ isteği yok (ağ kapısı sayacı)',
  'istek=' + AG_ISTEKLERI.length + ' | ' + AG_ISTEKLERI.join(' , '));

console.log(hataSayisi ? ('SONUC: FAIL (' + hataSayisi + ' başarısız)') : 'SONUC: PASS');
if (hataSayisi) { process.exitCode = 1; }
/* jsdom penceresi kapatılır: ekranların bıraktığı zamanlayıcılar süreci asmasın. */
try { pencere.close(); } catch (hata) { /* yok say */ }
