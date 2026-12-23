/* ISG Takip Merkezi - OP-SEC-04: yetkisiz kullanici listesi sizintisi testi.
   Uretimin kendi arayuzu (index.html + assets/js/*.js) jsdom icinde calistirilir;
   hicbir kod test icin degistirilmez. Sentetik veri kullanilir.

   Kapatilan uc katman:
     L1 yetki.js yonetimVerisi(): yetkisiz/oturumsuz cagri kullanici listesi
        dondurmez; yetkili cagrida kayitlar paroladan arindirilmis ozetle doner.
     L2 sayfalar-rapor.js SAYFALAR.ekip(): yonetici olmayan hesapta sabit
        "Erisim yok" gorunumu; liste/parola alani ve ham depo yedegi yok.
     L3 uygulama.js ciz(): izinli olmayan sayfada cizici hic cagrilmaz;
        girisSonrasi, hashchange ve dogrudan ciz() ayni kapiya girer.

   Calistirma: node test/opsec04_ekip_test.js */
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
const belge = pencere.document;

/* 2) Sentetik veri: iki kurum, iki isyeri, yedi kullanici. Parolalar benzersiz
   isaretli metindir: ekrana/HTML'e basildiysa test yakalar. */
const GIZLI = 'GizliSifre-';
const yonetici = {
  id: 'u-yon', adSoyad: 'Yonetici Tam', eposta: 'yon@test.local', sifre: GIZLI + 'yon',
  rol: 'yonetici', isyerleri: [], tumIsyerleri: true, aktif: true
};
const kisitliYonetici = {
  id: 'u-kis', adSoyad: 'Yonetici Kisitli', eposta: 'kis@test.local', sifre: GIZLI + 'kis',
  rol: 'yonetici', isyerleri: ['isyeri-1'], tumIsyerleri: false, aktif: true
};
const atamasizYonetici = {
  id: 'u-at', adSoyad: 'Atamasiz Yonetici', eposta: 'at@test.local', sifre: GIZLI + 'at',
  rol: 'yonetici', isyerleri: [], tumIsyerleri: false, aktif: true
};
const sistemYoneticisi = {
  id: 'u-sis', adSoyad: 'Sistem Yoneticisi', eposta: 'sistem@test.local', sifre: GIZLI + 'sis',
  rol: 'sistemYoneticisi', kurumId: '', isyerleri: [], tumIsyerleri: false, aktif: true
};
const osgbMudur = {
  id: 'u-osgb', adSoyad: 'OSGB Muduru', eposta: 'osgb@test.local', sifre: GIZLI + 'osgb',
  rol: 'osgbMuduru', kurumId: 'kr-aski', isyerleri: [], aktif: true
};
const uzman = {
  id: 'u-uz', adSoyad: 'Uzman Kisi', eposta: 'uzman@test.local', sifre: GIZLI + 'uz',
  rol: 'yetkili', isyerleri: ['isyeri-1'], uzmanSinifi: 'A', aktif: true
};
const goruntuleyici = {
  id: 'u-gor', adSoyad: 'Goruntuleyici Kisi', eposta: 'gor@test.local', sifre: GIZLI + 'gor',
  rol: 'goruntuleyici', isyerleri: ['isyeri-1'], aktif: true
};

const baslangic = ISG.BOS_VERI();
baslangic.ayarlar.kurum = 'Test OSGB';
baslangic.kurumlar = [
  { id: 'kr-aski', ad: 'ASKI OSGB' },
  { id: 'kr-baska', ad: 'Baska OSGB' }
];
baslangic.isyerleri = [
  { id: 'isyeri-1', ad: 'ASKI - 1', kurumId: 'kr-aski', tehlikeSinifi: 'Az Tehlikeli',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-uz', aktif: true }] },
  { id: 'isyeri-9', ad: 'Diger Kurum Isyeri', kurumId: 'kr-baska', tehlikeSinifi: 'Cok Tehlikeli' }
];
baslangic.kullanicilar = [yonetici, kisitliYonetici, atamasizYonetici, sistemYoneticisi,
  osgbMudur, uzman, goruntuleyici];
baslangic.denetim = [];
ISG.depo.geriYukle(baslangic);

/* yardimcilar */
function oturum(kullanici) {
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  ISG.yetki.oturumAc(kullanici);
}
function gorunumHtml() {
  const kutu = belge.getElementById('gorunum');
  return kutu ? kutu.innerHTML : '';
}
function girisYap(kullanici, hash) {
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  pencere.location.hash = hash || '#panel';
  ISG.yetki.oturumAc(kullanici);
  ISG.uygulama.girisSonrasi();
}
const sifreSizinti = (metin) => new RegExp(GIZLI).test(metin) || /"sifre"\s*:/.test(metin);

/* ---------- L1: yetki.js yonetimVerisi() ---------- */

/* 1) Oturumsuz cagri: liste ve parola yok. */
if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
const yOturumsuz = ISG.yetki.yonetimVerisi();
ok(yOturumsuz.erisimYok === true && (yOturumsuz.kullanicilar || []).length === 0,
  '1) oturumsuz yonetimVerisi kullanici listesi dondurmuyor');
ok(!sifreSizinti(JSON.stringify(yOturumsuz)),
  '1) oturumsuz yanitta parola alani yok');

/* 2) Yetkisiz roller (goruntuleyici, yetkili, OSGB Muduru): liste bos. */
[goruntuleyici, uzman, osgbMudur].forEach((kullanici, sira) => {
  oturum(kullanici);
  const y = ISG.yetki.yonetimVerisi();
  ok(y.erisimYok === true && (y.kullanicilar || []).length === 0 &&
    (y.kurumlar || []).length === 0 && (y.isyerleri || []).length === 0,
    '2.' + (sira + 1) + ') ' + kullanici.rol + ' yonetimVerisi bos donuyor (OP4-01)');
  ok(!sifreSizinti(JSON.stringify(y)),
    '2.' + (sira + 1) + ') ' + kullanici.rol + ' yanitinda parola alani yok');
});

/* 2.4) Yetkisiz/oturumsuz cagri, oturum kimliginin cozumu (kendi hesabi)
   disinda depoyu HIC okumaz: `ISG.depo.al` cagri sayaciyle olculur. Taban
   ayni oturumda `oturum()` cagrisinin tukettigi okumadir; yonetimVerisi bunu
   asarsa liste deposuna dokunuyor demektir. */
[null, goruntuleyici, osgbMudur].forEach((kullanici, sira) => {
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  if (kullanici) { ISG.yetki.oturumAc(kullanici); }
  const depoAlYedek = ISG.depo.al;
  let depoOkuma = 0;
  ISG.depo.al = function () { depoOkuma += 1; return depoAlYedek.apply(this, arguments); };
  let yanit = null;
  let taban = 0;
  try {
    ISG.yetki.oturum();
    taban = depoOkuma;
    depoOkuma = 0;
    yanit = ISG.yetki.yonetimVerisi();
  } finally { ISG.depo.al = depoAlYedek; }
  ok(depoOkuma <= taban && !!yanit && yanit.erisimYok === true,
    '2.4.' + (sira + 1) + ') ' + (kullanici ? kullanici.rol : 'oturumsuz') +
    ' yonetimVerisi() liste deposunu okumuyor', 'okuma=' + depoOkuma + '/' + taban);
});

/* 3) Sistem geneli yetki: sistem yoneticisi tam listeyi ozetle gorur. */
oturum(sistemYoneticisi);
const ySistem = ISG.yetki.yonetimVerisi();
ok(ySistem.yonetir === true && ySistem.tum === true && ySistem.erisimYok === false &&
  ySistem.kullanicilar.length === baslangic.kullanicilar.length,
  '3) sistem yoneticisi tam kullanici listesini gormeye devam ediyor',
  String(ySistem.kullanicilar.length));
ok(!sifreSizinti(JSON.stringify(ySistem.kullanicilar)) &&
  ySistem.kullanicilar.every((k) => Object.keys(k).indexOf('sifre') < 0 &&
    Object.keys(k).indexOf('sifreDegisim') < 0),
  '3) ozet kayitlarda sifre/sifreDegisim alani yok (OP4-02)');
ok(ySistem.kullanicilar.some((k) => k.id === 'u-gor' && k.eposta === 'gor@test.local' &&
  k.rol === 'goruntuleyici'),
  '3) ozet ekranin okudugu alanlari (ad, e-posta, rol) koruyor');

/* 4) Sinirli yonetici: kapsam suzgeci korunur + ozet. */
oturum(kisitliYonetici);
const yKisitli = ISG.yetki.yonetimVerisi();
const kisitliIdler = (yKisitli.kullanicilar || []).map((k) => k.id).sort().join(',');
ok(yKisitli.yonetir === true && yKisitli.tum === false && yKisitli.erisimYok === false,
  '4) sinirli yonetici yonetimVerisi acik');
ok(kisitliIdler === 'u-gor,u-kis,u-uz',
  '4) sinirli yonetici yalniz kapsamindaki kullanicilari goruyor (P5 korunuyor)', kisitliIdler);
ok(!sifreSizinti(JSON.stringify(yKisitli.kullanicilar)) &&
  (yKisitli.kurumlar || []).every((kurum) => kurum.id === 'kr-aski') &&
  (yKisitli.isyerleri || []).every((isyeri) => isyeri.id === 'isyeri-1'),
  '4) sinirli yonetici yanitinda parola ve kapsam disi kurum/isyeri yok');

/* ---------- L2: sayfalar-rapor.js SAYFALAR.ekip() ---------- */

/* 5) Dogrudan cagri: yetkisiz roller ve oturumsuz liste goremez. */
function ekipDogrula(kullanici, etiket) {
  if (kullanici) { oturum(kullanici); } else { ISG.yetki.oturumKapat(); }
  const html = ISG.sayfalar.ekip(ISG.depo.al());
  ok(/Erişim yok/.test(html) && !/kullanici-yeni/.test(html) && !/kullanici-sifre/.test(html),
    etiket + ': sabit "Erisim yok" gorunumu, liste dugmesi yok');
  ok(!/Goruntuleyici Kisi|Uzman Kisi|gor@test\.local|uzman@test\.local|Yonetici Tam|yon@test\.local/.test(html) &&
    !sifreSizinti(html),
    etiket + ': kullanici adi/e-posta/parola sizmiyor (OP4-03)');
}
ekipDogrula(null, '5.1) oturumsuz ekip()');
ekipDogrula(goruntuleyici, '5.2) goruntuleyici ekip()');
ekipDogrula(uzman, '5.3) yetkili (uzman) ekip()');
ekipDogrula(osgbMudur, '5.4) OSGB Muduru ekip()');

/* 6) Yetkili yonetici: liste, ad cozumu ve parola dugmesi korunuyor. */
oturum(yonetici);
const yoneticiHtml = ISG.sayfalar.ekip(ISG.depo.al());
ok(/Yonetici Tam/.test(yoneticiHtml) && /gor@test\.local/.test(yoneticiHtml) &&
  /kullanici-yeni/.test(yoneticiHtml) && /kullanici-sifre/.test(yoneticiHtml),
  '6) yonetici ekip listesini, "Yeni kullanici" ve "Sifre ver" dugmelerini goruyor');
ok(/ASKI - 1/.test(yoneticiHtml) && !sifreSizinti(yoneticiHtml),
  '6) isyeri adi cozuluyor, parola HTMLe basmiyor (OP4-04)');

/* 7) Sinirli yonetici listesi: kapsam disi hesap gorunmuyor. */
oturum(kisitliYonetici);
const kisitliHtml = ISG.sayfalar.ekip(ISG.depo.al());
ok(/Goruntuleyici Kisi/.test(kisitliHtml) && !/Yonetici Tam|Sistem Yoneticisi|OSGB Muduru/.test(kisitliHtml),
  '7) sinirli yonetici listesinde kapsam disi hesap yok');

/* ---------- L3: uygulama.js ciz() yetki kapisi ---------- */

/* 8) Giris sonrasi (rolArayuzu + ciz): goruntuleyici #ekip acamiyor. */
girisYap(goruntuleyici, '#ekip');
ok(!/Goruntuleyici Kisi|gor@test\.local|kullanici-yeni/.test(gorunumHtml()) &&
  !sifreSizinti(gorunumHtml()),
  '8.1) goruntuleyici #ekip girisinde liste basmiyor',
  String(pencere.location.hash));
ok(String(pencere.location.hash) === '#panel',
  '8.2) goruntuleyici #ekip yerine #panel adresine yonlendiriliyor',
  String(pencere.location.hash));

/* 9) hashchange yolu: adres cubuguna #ekip yazmak da kapali. */
girisYap(osgbMudur, '#panel');
pencere.location.hash = '#ekip';
ISG.uygulama.ciz();
ok(/Erişim yok/.test(gorunumHtml()) &&
  !/Goruntuleyici Kisi|Yonetici Tam|yon@test\.local|kullanici-yeni/.test(gorunumHtml()),
  '9.1) OSGB Muduru hashchange #ekip ciziminde liste basmiyor (OP4-05)');

/* Dogrudan ciz() (izinli panelden sayfa degistirmeden): ayni kapi. */
girisYap(uzman, '#panel');
pencere.location.hash = '#ekip';
ISG.uygulama.ciz();
ok(/Erişim yok/.test(gorunumHtml()) &&
  !/Goruntuleyici Kisi|Yonetici Tam|kullanici-yeni/.test(gorunumHtml()),
  '9.2) yetkili (uzman) dogrudan ciz() cagrisinda #ekip listesi basmiyor');

/* 10) Regresyon: yetkili ekranlar ve atamasiz akis bozulmadi. */
girisYap(yonetici, '#ekip');
ok(/Yonetici Tam/.test(gorunumHtml()) && /kullanici-yeni/.test(gorunumHtml()),
  '10.1) yonetici #ekip ekranini gormeye devam ediyor');

girisYap(sistemYoneticisi, '#sistem');
ok(!/Erişim yok/.test(gorunumHtml()) && /Sistem Yöneticisi|sistem@test\.local/.test(gorunumHtml()),
  '10.2) sistem yoneticisi #sistem ekrani acik');

girisYap(osgbMudur, '#kurum');
ok(!/Erişim yok/.test(gorunumHtml()) && /ASKI - 1/.test(gorunumHtml()),
  '10.3) OSGB Muduru #kurum panosu acik');

girisYap(uzman, '#onaylar');
ok(!/Erişim yok/.test(gorunumHtml()),
  '10.4) yetkili hesap #onaylar ekranini acabiliyor');

girisYap(kisitliYonetici, '#isyerleri');
ok(!/Erişim yok/.test(gorunumHtml()) && /ASKI - 1/.test(gorunumHtml()) &&
  !/Diger Kurum Isyeri/.test(gorunumHtml()),
  '10.5) sinirli yonetici #isyerleri kapsami korunuyor');

girisYap(atamasizYonetici, '#saglik');
ok(/İşyeri atamanız bulunmuyor/.test(gorunumHtml()),
  '10.6) atamasiz hesapta veri ekrani uyari ekranina dusuyor (davranis korunuyor)');

girisYap(atamasizYonetici, '#ekip');
ok(/Atamasiz Yonetici/.test(gorunumHtml()) && /kullanici-yeni/.test(gorunumHtml()) &&
  /İşyeri atamanız bulunmuyor/.test(gorunumHtml()),
  '10.7) atamasiz yonetici #ekip uzerinden kendi kapsamini yonetime acabiliyor');

girisYap(goruntuleyici, '#ekip');
ISG.yetki.oturumKapat();
ISG.uygulama.ciz();
ok(/Erişim yok/.test(gorunumHtml()) && !/Goruntuleyici Kisi|gor@test\.local/.test(gorunumHtml()),
  '10.8) oturum kapatildiktan sonraki cizimde de liste basmiyor');

console.log(process.exitCode ? '\nBAZI TESTLER BASARISIZ' : '\nTUM OP-SEC-04 TESTLERI GECTI');
pencere.close(); /* jsdom zamanlayicilari process'i ayakta tutmasin */
process.exit(process.exitCode || 0);
