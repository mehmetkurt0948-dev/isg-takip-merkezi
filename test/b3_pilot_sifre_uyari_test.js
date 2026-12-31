/* ISG Takip Merkezi - B3 / A-04: pilot/bulut modunda "Sifre ver" uyarisi.
   Uretimin kendi kaynaklari (index.html + assets/js/*.js) jsdom icinde
   calistirilir; uretim kodu test icin degistirilmez. Veri tamamiyla
   sentetiktir (`.local`, sentetik jwt); canli aga HIC istek gitmez.

   Kanitlanan davranislar:
     · Pilot mod acikken "Sifre ver" diyalogunda SABIT uyari seridi gorunur:
       buradaki alan yalniz bu tarayicidaki yerel kaydin sifresini degistirir,
       bulut (OSGB) giris sifresi Supabase Auth'tadir.
     · Serit yalniz SIFRE modunda gorunur; normal duzenleme modunda gizlidir
       ve sifre alani `aria-describedby` tasimaz (gizli metin ekran okuyucuda
       erken okunmaz).
     · Pilot modda bu ekrandan sifre YAZILMAZ: kayitli sifre degismez, basari
       bildirimi URETILMEZ (sahte basari yok), diyalogda acik uyari cikar.
   Calistirma: node test/b3_pilot_sifre_uyari_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
function ok(kosul, ad) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad);
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}

/* Sentetik pilot kimligi: anon jwt + pilot adresi (gercek proje DEGIL). */
const JWT_BASLIK = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
const ANON_JWT = JWT_BASLIK + '.eyJyb2xlIjoiYW5vbiJ9.pilot-test-imza-0123456789';
const PILOT_KIMLIK = {
  url: 'https://pilot-test.supabase.co', anahtar: ANON_JWT,
  oda: 'pilot-test-oda', sifreAktarimi: false
};

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"'?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});
if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}

const sanal = new VirtualConsole();
sanal.on('jsdomError', (e) => {
  if (!/Not implemented/.test(String(e && e.message))) { console.log('JSDOMERR: ' + (e && e.message)); }
});
const pencere = new JSDOM(indexMetni, {
  url: 'https://pilot.example/', runScripts: 'outside-only',
  pretendToBeVisual: true, virtualConsole: sanal
}).window;
pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
  matches: false, media: sorgu, onchange: null,
  addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, dispatchEvent() { return false; }
}));
pencere.scrollTo = () => {};
pencere.HTMLElement.prototype.scrollIntoView = () => {};
/* Agsiz ortam: pilot uclari "yayinda degil" (404) gibi davranir; test hicbir
   gercek istek atmaz. */
pencere.fetch = function () {
  return Promise.resolve({
    ok: false, status: 404, headers: { get: () => null },
    text: () => Promise.resolve('')
  });
};

ISG_SCRIPTLER.forEach((yol) => {
  pencere.eval(dosyaOku(yol));
  if (/bulut-kimlik\.js$/.test(yol)) {
    pencere.eval('window.ISG_KIMLIK = ' + JSON.stringify(PILOT_KIMLIK) + ';');
  }
});

const ISG = pencere.ISG;
const belge = pencere.document;
const form = belge.getElementById('kullaniciForm');

ok(!!(ISG.bulut && ISG.bulut.pilot && typeof ISG.bulut.pilot.modu === 'function') &&
  ISG.bulut.pilot.modu() === true,
  '0) pilot/bulut modu acik (sentetik ISG_KIMLIK ile)');

/* Sentetik veri: yerel yonetici hesabi + bir isyeri. */
const yonetici = ISG.YONETICI_HESAP()[0];
yonetici.tumIsyerleri = true;
const baslangic = ISG.BOS_VERI();
baslangic.anaHat = 'b3-pilot-sifre';
baslangic.ayarlar.kurum = 'Test Kurumu';
baslangic.isyerleri = [
  { id: 'isyeri-A', ad: 'A Tesisi', kod: 'A', aktivite: 'Uretim', tehlikeSinifi: 'Tehlikeli', calisan: 10, aktiv: true }
];
baslangic.kullanicilar = [yonetici];
baslangic.denetim = [];
ISG.depo.geriYukle(baslangic);
pencere.location.hash = '#ekip';
ISG.yetki.oturumAc(yonetici);
ISG.uygulama.girisSonrasi();
ISG.uygulama.ciz();

const alan = (ad) => form.elements[ad];
function dugme(islem) { return belge.querySelector('[data-islem="' + islem + '"]'); }
function uyariMetni() {
  const u = belge.getElementById('kullaniciUyari');
  return (!u || u.hidden) ? '' : String(u.textContent).trim();
}
function bildirimler() {
  return Array.prototype.slice.call(belge.querySelectorAll('#bildirimler .bildirim'))
    .map((k) => String(k.textContent || ''));
}
function kaydet() {
  form.dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
}
function kayitliSifre() {
  const kayit = (ISG.depo.al().kullanicilar || []).filter((k) => k.id === yonetici.id)[0];
  return kayit ? String(kayit.sifre || '') : '';
}

const sifreDugmesi = dugme('kullanici-sifre');
ok(!!sifreDugmesi, '1) "Sifre ver" dugmesi yonetim ekraninda var');
const oncekiSifre = kayitliSifre();
sifreDugmesi.click();

const serit = belge.getElementById('kullaniciSifreUyari');
ok(belge.getElementById('kullaniciDiyalog').open === true && !!serit,
  '2) "Sifre ver" diyalogu acildi ve uyari seridi DOMda');
ok(serit.hidden === false && /Supabase Auth/.test(serit.textContent) &&
  /yerel/.test(serit.textContent) && /bulut/i.test(serit.textContent),
  '3) pilot modda uyari seridi GORUNUR: yalniz yerel kayit + bulut sifresi Supabase Auth');
ok(alan('sifre').getAttribute('aria-describedby') === 'kullaniciSifreUyari',
  '4) sifre alani gorunen uyariya aria-describedby ile bagli');

alan('sifre').value = 'YeniSifre9';
kaydet();
const redMetni = uyariMetni();
ok(redMetni.indexOf('Pilot/bulut modunda bu ekrandan bulut (OSGB) giriş şifresi değiştirilemez') === 0 &&
  /Supabase Auth/.test(redMetni) && /bu tarayıcıdaki yerel kayd/.test(redMetni),
  '5) pilot modda gonderim REDDEDILDI ve acik uyari gosterildi');
ok(kayitliSifre() === oncekiSifre,
  '6) pilot modda sifre YAZILMADI (kayitli sifre degismedi)');
ok(bildirimler().length === 0,
  '7) sahte basari bildirimi URETILMEDI');
ok(belge.getElementById('kullaniciDiyalog').open === true,
  '8) diyalog acik kaldi (kullanici mesaji goruyor)');

/* Normal duzenleme modunda serit GIZLI ve alan baglantisi YOK. */
dugme('kullanici-duzenle').click();
ok(belge.getElementById('kullaniciDiyalog').open === true &&
  serit.hidden === true && alan('sifre').getAttribute('aria-describedby') === null,
  '9) duzenleme modunda serit GIZLI, sifre alani aria-describedby tasimiyor');

/* Kaynak taramasi: sabit metin + sinir baglari. */
const uygulamaKaynak = dosyaOku('assets/js/uygulama.js');
ok(/kullaniciSifreUyarisiniAyarla/.test(uygulamaKaynak) &&
  /KULLANICI_PILOT_SIFRE_MESAJI/.test(uygulamaKaynak) &&
  /if \(kullaniciSifreModu && bulutPilotModu\(\)\) \{/.test(uygulamaKaynak),
  '10) uygulama.js: uyari ayari, sabit mesaj ve pilot modda yazma engeli bagli');
const diyalog = indexMetni.slice(indexMetni.indexOf('id="kullaniciDiyalog"'));
const diyalogHtml = diyalog.slice(0, diyalog.indexOf('</dialog>'));
ok(/id="kullaniciSifreUyari"/.test(diyalogHtml) && /uyari-serit uyari/.test(diyalogHtml) &&
  /id="kullaniciSifreUyari"[^>]*\shidden/.test(diyalogHtml) &&
  /id="kullaniciUyari" role="alert"/.test(diyalogHtml),
  '11) index.html: uyari seridi sakin bilgi notu (hidden) + hata kutusu rol=alert');

try { pencere.close(); } catch (hata) { /* yok say */ }
console.log('SONUC: ' + (process.exitCode ? 'FAIL' : 'PASS'));
