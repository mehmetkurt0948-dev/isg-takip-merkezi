/* ISG Takip Merkezi — ASKİ 1: A sınıfı `yetkili` uzmanın doğrudan yazması
   Üretimin gerçek modülleri (index.html + assets/js/*.js) jsdom içinde yüklenir;
   test için üretim kodu değiştirilmez. Sentetik veri kullanılır.

   Kök neden (düzeltmeden önce): `onayDurumu` işyerine sabitlenmiş
   `onayYetkilisiId` varsa onay listesini tek hesaba indiriyordu; `yazmaModu`
   da doğrudan yazmayı AYNI listeye bağlıyordu. Sonuç: onay yetkilisi başka bir
   uzmana sabitlenen işyerinde, tehlike sınıfı eşiğini karşılayan A sınıfı
   `yetkili` uzman gereksiz yere onay kuyruğuna düşüyordu.

   Kapsam (görev listesi 1-13):
     1  A + yetkili + çok tehlikeli + aktif görev + açık erişim → doğrudan
     2  ASKİ 1 senaryosu: sabit onay yetkilisi başka uzman → A yine doğrudan
     3  Sabit onay yetkilisi geçersiz (sınıf eşiği dışı) → A doğrudan
     4  B + tehlikeli → doğrudan
     5  B + çok tehlikeli (A onaycı var) → onay süreci
     6  C + az tehlikeli → doğrudan
     7  C + tehlikeli (B onaycı var) → onay süreci
     8  Aktif görevlendirme yok → doğrudan yok
     9  İşyeri veri erişimi yok → doğrudan yok (kapsam-dışı)
     10 OSGB/kurum uyuşmazlığı → doğrudan yok
     11 Uygun onaylayıcı yok → `eksik` korunur
     12 Kendi işlemini onaylama engeli + tek onay mercii korunur
     13 Normal kayıt, düzenleme, toplu personel, toplu plan aynı kuralı uygular
        + toplu işlem düğme etiketi gerçek yazma modunu gösterir
     14 FAZ-4.2 birincil onay mercii yönlendirmesi (A > B > C)
     15 ASKİ 1 (8689450 / 85e5123 uyarlaması): sınıfı uygun İKİNCİ uzman da
        doğrudan yazar; açık `rol` seçimi bu hakkı elinden almaz

   Testlerde `yönetici` rolüyle başarı aranmaz: yazma denemeleri `yetkili`
   hesaplarla yapılır. Yönetici hesabı yalnız fikstür bütünlüğü içindir.

   Çalıştırma: node test/aski1_yetki_test.js */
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
pencere.fetch = () => Promise.reject(new TypeError('test: ag kapali'));
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const D = ISG.depo;
const Y = ISG.yetki;
const belge = pencere.document;

/* ---------- Sentetik kurulum ----------
   Gerçek kişi/kurum adı kullanılmaz. "ASKİ 1" adı yalnız senaryo etiketidir. */
const kullanici = (id, sinif, kurumId, erisim) => ({
  id: id, adSoyad: 'Uzman ' + id.toUpperCase(), eposta: id + '@test.local',
  sifre: 'p1', rol: 'yetkili', uzmanSinifi: sinif, kurumId: kurumId,
  isyerleri: erisim, tumIsyerleri: false, aktif: true, ilkKurulum: false
});
const isyeri = (id, ad, tehlike, kurumId, atama, onayYetkilisiId) => ({
  id: id, ad: ad, kurumId: kurumId, tehlikeSinifi: tehlike, calisanSayisi: 30,
  uzmanGorevlendirmeleri: (atama || []).map((kullaniciId) => ({ kullaniciId: kullaniciId, aktif: true })),
  onayYetkilisiId: onayYetkilisiId || ''
});
/* FAZ-4.2: pasif görevlendirme gibi ham atama listesi gereken işyerleri için. */
const isyeriAtamali = (id, ad, tehlike, kurumId, atamalar) => ({
  id: id, ad: ad, kurumId: kurumId, tehlikeSinifi: tehlike, calisanSayisi: 1140,
  uzmanGorevlendirmeleri: atamalar, onayYetkilisiId: ''
});

const fikstur = ISG.BOS_VERI();
fikstur.kurumlar = [{ id: 'k1', ad: 'Kurum 1' }, { id: 'k2', ad: 'Kurum 2' }];
fikstur.isyerleri = [
  /* 1-2: ASKİ 1 ve sabit onay yetkilisi başka uzman */
  isyeri('ask-1', 'ASKİ 1', 'cokTehlikeli', 'k1', ['ua']),
  isyeri('ask-1-pin', 'ASKİ 1 (sabit onay yetkilisi)', 'cokTehlikeli', 'k1', ['ua', 'ua2'], 'ua2'),
  /* 3: sabit onay yetkilisi sınıf eşiğini karşılamıyor (B < A) */
  isyeri('ask-1-pin-gecersiz', 'ASKİ 1 (geçersiz onay yetkilisi)', 'cokTehlikeli', 'k1', ['ua', 'ub'], 'ub'),
  /* 4-5, 11: B sınıfı */
  isyeri('b-teh', 'Tehlikeli B', 'tehlikeli', 'k1', ['ub']),
  isyeri('b-cok', 'Çok Tehlikeli B + A', 'cokTehlikeli', 'k1', ['ub', 'ua2']),
  isyeri('b-cok-tek', 'Çok Tehlikeli Tek B', 'cokTehlikeli', 'k1', ['ub']),
  /* 6-7: C sınıfı */
  isyeri('c-az', 'Az Tehlikeli C', 'az', 'k1', ['uc']),
  isyeri('c-teh', 'Tehlikeli C + B', 'tehlikeli', 'k1', ['uc', 'ub']),
  isyeri('c-cok', 'Çok Tehlikeli C + A', 'cokTehlikeli', 'k1', ['uc', 'ua2']),
  /* 8-10: negatif senaryolar */
  isyeri('atamasiz', 'Görevlendirmesiz İşyeri', 'tehlikeli', 'k1', []),
  isyeri('kapsamsiz', 'Erişimsiz İşyeri', 'tehlikeli', 'k1', ['ua']),
  isyeri('kurum-disi', 'Kurum 2 İşyeri', 'tehlikeli', 'k2', ['ua']),
  isyeri('k2-site', 'Kurum 2 Kendi İşyeri', 'tehlikeli', 'k2', ['uk2']),
  /* ---- FAZ-4.2: çok tehlikeli işyerinde 1 A + 4 B (ASKI 1 senaryosu) ---- */
  isyeri('cok-4b', 'Çok Tehlikeli 1A+4B', 'cokTehlikeli', 'k1', ['ua4', 'ub4a', 'ub4b', 'ub4c', 'ub4d']),
  /* Başka işyerinin kendi A onay mercii var: ua4 kapsamda ama mercii değil. */
  isyeri('cok-4b-diger', 'Çok Tehlikeli Başka A', 'cokTehlikeli', 'k1', ['ua6', 'ub4b']),
  isyeri('cok-4b-atanmamis', 'Çok Tehlikeli A Atanmamış', 'cokTehlikeli', 'k1', ['ub4a']),
  isyeriAtamali('cok-4b-pasifAtama', 'Çok Tehlikeli A Pasif Atama', 'cokTehlikeli', 'k1', [
    { kullaniciId: 'ua4', aktif: false }, { kullaniciId: 'ub4a', aktif: true }
  ]),
  isyeri('cok-4b-pasifHesap', 'Çok Tehlikeli A Pasif Hesap', 'cokTehlikeli', 'k1', ['ua5', 'ub4a']),
  isyeri('cok-4b-kapsamdisi', 'Çok Tehlikeli A Kapsam Dışı', 'cokTehlikeli', 'k1', ['ua4', 'ub4a']),
  /* K-4: başka OSGB/kurumdaki çok tehlikeli işyeri (kendi A mercii ile). */
  isyeri('k2-cok', 'Kurum 2 Çok Tehlikeli', 'cokTehlikeli', 'k2', ['uk2', 'uk2b']),
  /* ---- ASKİ 1 (8689450 / 85e5123 uyarlaması): tehlikeli işyerinde A + B
     birlikte eşiği karşılar, C eşiğin ALTINDADIR. Sınıfı uygun İKİNCİ uzman da
     doğrudan yazar; birincil onay mercii en yüksek sınıftır (A). ---- */
  isyeri('teh-2uygun', 'Tehlikeli A+B+C', 'tehlikeli', 'k1', ['ua7', 'ub7', 'uc7'])
];
fikstur.ayarlar.onayModeli = '';
fikstur.kullanicilar = [
  /* Yalnız fikstür bütünlüğü için; hiçbir yazma testinde kullanılmaz. */
  Object.assign(ISG.YONETICI_HESAP()[0], { tumIsyerleri: true }),
  kullanici('ua', 'A', 'k1', ['ask-1', 'ask-1-pin', 'ask-1-pin-gecersiz', 'atamasiz', 'kurum-disi']),
  kullanici('ua2', 'A', 'k1', ['ask-1-pin', 'b-cok', 'c-cok']),
  kullanici('ub', 'B', 'k1', ['b-teh', 'b-cok', 'b-cok-tek', 'c-teh']),
  kullanici('uc', 'C', 'k1', ['c-az', 'c-teh', 'c-cok', 'ask-1-pin']),
  kullanici('uk2', 'A', 'k2', ['k2-site', 'k2-cok']),
  /* ---- FAZ-4.2 kullanıcıları ---- */
  kullanici('ua4', 'A', 'k1', ['cok-4b', 'cok-4b-diger', 'cok-4b-atanmamis', 'cok-4b-pasifAtama', 'cok-4b-pasifHesap']),
  kullanici('ua6', 'A', 'k1', ['cok-4b-diger']),
  Object.assign(kullanici('ua5', 'A', 'k1', ['cok-4b-pasifHesap']), { aktif: false }),
  kullanici('ub4a', 'B', 'k1', ['cok-4b', 'cok-4b-atanmamis', 'cok-4b-pasifAtama', 'cok-4b-pasifHesap', 'cok-4b-kapsamdisi']),
  kullanici('ub4b', 'B', 'k1', ['cok-4b', 'cok-4b-diger']),
  kullanici('ub4c', 'B', 'k1', ['cok-4b']),
  kullanici('ub4d', 'B', 'k1', ['cok-4b']),
  kullanici('uk2b', 'B', 'k2', ['k2-cok']),
  /* ---- ASKİ 1: aynı tehlikeli işyerinde A + B (eşiği karşılar) ve C (altında) ---- */
  kullanici('ua7', 'A', 'k1', ['teh-2uygun']),
  kullanici('ub7', 'B', 'k1', ['teh-2uygun']),
  kullanici('uc7', 'C', 'k1', ['teh-2uygun'])
];
D.yukle(JSON.parse(JSON.stringify(fikstur)));
D.kaydet();

/* ---------- Yardımcılar ---------- */
function oturum(kullaniciId) {
  Y.oturumKapat();
  Y.oturumAc(D.kullaniciBul(kullaniciId));
}
/* FAZ-4.2: arayüzden onay kuyruğu sayfasını açar (onayui_test ile aynı akış). */
function onaylarArayuz(kullaniciId) {
  if (Y.oturum()) { Y.oturumKapat(); }
  pencere.location.hash = '#onaylar';
  Y.oturumAc(D.kullaniciBul(kullaniciId));
  ISG.uygulama.girisSonrasi();
}
function onayDugmesi(talepId) {
  if (!talepId) { return null; }
  return belge.querySelector('[data-islem="talep-onayla"][data-id="' + talepId + '"]');
}
function gorunumMetni() {
  var kap = belge.getElementById('gorunum');
  return kap ? String(kap.textContent || '').replace(/\s+/g, ' ') : '';
}
function talepSayisi() { return (D.al().talepler || []).length; }
function personelVar(adSoyad) {
  return (D.al().personel || []).some((kayit) => kayit.adSoyad === adSoyad);
}
function planVar(faaliyet) {
  return (D.al().planlar || []).some((kayit) => kayit.faaliyet === faaliyet);
}
let sicil = 0;
/* Gerçek yazma denemesi: dönen sonucu ve veriyi birlikte doğrular. */
function yaz(siteId, ad, beklenen) {
  sicil += 1;
  const oncekiTalep = talepSayisi();
  const sonuc = D.personelKaydet({
    id: '', isyeriId: siteId, adSoyad: ad, sicil: 'A1-' + sicil, durum: 'aktif'
  });
  if (beklenen === 'dogrudan') {
    ok(personelVar(ad), ad + ' doğrudan yazıldı', siteId);
    ok(!sonuc || sonuc.bekliyor !== true, ad + ' yanıtı talep değil');
    ok(talepSayisi() === oncekiTalep, ad + ' talep oluşturmadı',
      oncekiTalep + '→' + talepSayisi());
    return null;
  }
  ok(!personelVar(ad), ad + ' doğrudan yazılmadı', siteId);
  ok(!!sonuc && sonuc.bekliyor === true, ad + ' onay kuyruğuna girdi',
    sonuc && sonuc.bekliyor);
  ok(talepSayisi() === oncekiTalep + 1, ad + ' talep sayısı +1',
    oncekiTalep + '→' + talepSayisi());
  return sonuc;
}

console.log('\n1-3) ASKİ 1: A sınıfı `yetkili` uzman ve sabit onay yetkilisi');
oturum('ua');
ok(Y.onayModeli() === 'isyeri', 'varsayılan onay modeli işyeri (ayar boş)', Y.onayModeli());
ok(Y.yazmaModu('ask-1') === 'dogrudan',
  '1) A + yetkili + çok tehlikeli + aktif görev + açık erişim → doğrudan', Y.yazmaModu('ask-1'));
ok(Y.onayDurumu('ask-1').yazanIdler.indexOf('ua') >= 0,
  '1) yazan listesinde A sınıfı uzman var', Y.onayDurumu('ask-1').yazanIdler.join(','));
yaz('ask-1', 'ASKİ 1 doğrudan kayıt', 'dogrudan');

const pinDurum = Y.onayDurumu('ask-1-pin');
ok(pinDurum.onayYetkilisiId === 'ua2' && pinDurum.onaylayanIdler.join(',') === 'ua2',
  '2) sabit onay yetkilisi tek onay mercii olarak korunuyor', pinDurum.onaylayanIdler.join(','));
ok(pinDurum.onaylayanIdler.indexOf('ua') < 0,
  '2) ASKİ 1: `ua` onay listesinde değil (eski kural bu yüzden onaya düşürüyordu)',
  pinDurum.onaylayanIdler.join(','));
ok(pinDurum.yazanIdler.indexOf('ua') >= 0,
  '2) `ua` doğrudan yazan listesinde (sabit onay yetkilisi bu listeyi daraltmıyor)',
  pinDurum.yazanIdler.join(','));
ok(Y.yazmaModu('ask-1-pin') === 'dogrudan',
  '2) ASKİ 1 senaryosu: A sınıfı uzman sabit onay yetkilisine rağmen doğrudan yazıyor',
  Y.yazmaModu('ask-1-pin'));
yaz('ask-1-pin', 'ASKİ 1 sabit onay yetkilisi kaydı', 'dogrudan');
ok(String(D.kullaniciBul('ua').rol) === 'yetkili',
  '2) uzmanın rolü değişmedi (yöneticiye geçirilmedi)', D.kullaniciBul('ua').rol);

const gecersizPin = Y.onayDurumu('ask-1-pin-gecersiz');
ok(gecersizPin.onaylayanIdler.length === 0 &&
  gecersizPin.uyarilar.some((u) => u.kod === 'onayYetkilisi-sinif'),
  '3) geçersiz sabit onay yetkilisi uyarı üretiyor (sessizce yutulmuyor)',
  gecersizPin.uyarilar.map((u) => u.kod).join(','));
ok(gecersizPin.mod === 'onayli',
  '3) işyeri "eksik" sayılmıyor: eşiği karşılayan yazan var', gecersizPin.mod);
ok(Y.yazmaModu('ask-1-pin-gecersiz') === 'dogrudan',
  '3) geçersiz onay yetkilisi A sınıfı uzmanı onaya düşürmüyor',
  Y.yazmaModu('ask-1-pin-gecersiz'));
yaz('ask-1-pin-gecersiz', 'Geçersiz pin A kaydı', 'dogrudan');

console.log('\n4-7) B ve C sınıfı matrisi korunuyor');
oturum('ub');
ok(Y.yazmaModu('b-teh') === 'dogrudan', '4) B + tehlikeli → doğrudan', Y.yazmaModu('b-teh'));
yaz('b-teh', 'B tehlikeli kaydı', 'dogrudan');
ok(Y.yazmaModu('b-cok') === 'talep', '5) B + çok tehlikeli → onay süreci', Y.yazmaModu('b-cok'));
const bCokTalep = yaz('b-cok', 'B çok tehlikeli kaydı', 'talep');
ok(Y.onayDurumu('b-cok').onaylayanIdler.join(',') === 'ua2',
  '5) onay mercii eşiği karşılayan A uzmanı', Y.onayDurumu('b-cok').onaylayanIdler.join(','));
ok(Y.izin('onayla', 'b-cok') === false, '5) B sınıfı uzman kendi talebine karar veremiyor');
ok(!!bCokTalep && Y.onayDurumu('b-cok').yazanIdler.indexOf('ub') < 0,
  '5) B sınıfı uzman doğrudan yazan listesinde değil',
  Y.onayDurumu('b-cok').yazanIdler.join(','));

oturum('uc');
ok(Y.yazmaModu('c-az') === 'dogrudan', '6) C + az tehlikeli → doğrudan', Y.yazmaModu('c-az'));
yaz('c-az', 'C az tehlikeli kaydı', 'dogrudan');
ok(Y.yazmaModu('c-teh') === 'talep', '7) C + tehlikeli → onay süreci', Y.yazmaModu('c-teh'));
const cTehTalep = yaz('c-teh', 'C tehlikeli kaydı', 'talep');
oturum('ub');
ok(Y.izin('onayla', 'c-teh') === true, '7) B sınıfı onay yetkilisi talebi onaylayabiliyor');
Y.talepOnayla(cTehTalep.talep.id, 'B onayı');
ok(personelVar('C tehlikeli kaydı'), '7) onaylanan kayıt gerçekten yazıldı');

console.log('\n8-10) Negatif senaryolar: doğrudan yazma yok');
oturum('ua');
ok(Y.yazmaModu('atamasiz') === 'eksik',
  '8) aktif görevlendirmesi olmayan uzman doğrudan yazamıyor', Y.yazmaModu('atamasiz'));
ok(Y.onayDurumu('atamasiz').uzmanSayisi === 0,
  '8) veri erişimi görevlendirme yerine geçmiyor', String(Y.onayDurumu('atamasiz').uzmanSayisi));
const atamasizTalep = yaz('atamasiz', 'Görevlendirmesiz kayıt', 'talep');
ok(atamasizTalep && atamasizTalep.yetkiDurumu === 'eksik',
  '8) talep "onay yetkilisi eksik" durumunda bekliyor', atamasizTalep && atamasizTalep.yetkiDurumu);

ok(Y.yazmaModu('kapsamsiz') === 'kapsam-disi',
  '9) işyeri veri erişimi olmayan uzman doğrudan yazamıyor', Y.yazmaModu('kapsamsiz'));
const kapsamHatasi = hataMetni(() => D.personelKaydet({
  id: '', isyeriId: 'kapsamsiz', adSoyad: 'Erişimsiz kayıt'
}));
ok(/kapsamınızda değil/.test(kapsamHatasi) && !personelVar('Erişimsiz kayıt'),
  '9) kapsam dışı yazma reddedildi, veri değişmedi', kapsamHatasi);

ok(Y.yazmaModu('kurum-disi') === 'kapsam-disi',
  '10) OSGB kapsamı uyuşmayan işyerinde doğrudan yazma yok', Y.yazmaModu('kurum-disi'));
ok(Y.onayDurumu('kurum-disi').uzmanSayisi === 0,
  '10) kurum dışı görevlendirme onay hesabına girmiyor',
  String(Y.onayDurumu('kurum-disi').uzmanSayisi));
oturum('uk2');
ok(Y.yazmaModu('k2-site') === 'dogrudan',
  '10) diğer kurumun uzmanı kendi işyerinde yazmaya devam ediyor', Y.yazmaModu('k2-site'));

console.log('\n11-12) Eksik onaylayıcı, tek onay mercii ve kendi onayı');
oturum('ub');
ok(Y.yazmaModu('b-cok-tek') === 'eksik',
  '11) uygun onaylayıcı yokken yazma "eksik" moduna düşüyor', Y.yazmaModu('b-cok-tek'));
const eksikTalep = yaz('b-cok-tek', 'Eksik onaylı kayıt', 'talep');
ok(eksikTalep && eksikTalep.yetkiDurumu === 'eksik',
  '11) talep "eksik" durumunda kuyruğa girdi', eksikTalep && eksikTalep.yetkiDurumu);
ok(Y.onayDurumu('b-cok-tek').onaylayanIdler.length === 0,
  '11) onay mercii listesi boş kaldı (uydurma onaycı üretilmedi)');

oturum('uc');
const cPinTalep = yaz('ask-1-pin', 'C sınıfı talebi', 'talep');
const kendiOnay = hataMetni(() => Y.talepOnayla(cPinTalep.talep.id, 'kendi onayım'));
ok(/Kendi oluşturduğunuz talebi onaylayamazsınız/.test(kendiOnay),
  '12) kendi işlemini onaylama engeli korunuyor', kendiOnay);
oturum('ua');
ok(Y.izin('onayla', 'ask-1-pin') === false,
  '12) sabit onay yetkilisi olmayan A uzmanı karar veremiyor');
const yetkisizOnay = hataMetni(() => Y.talepOnayla(cPinTalep.talep.id, 'yetkisiz onay'));
ok(/onaylama yetkiniz yok/.test(yetkisizOnay),
  '12) tek onay mercii kuralı korunuyor (A uzmanı onaylayamadı)', yetkisizOnay);
oturum('ua2');
ok(Y.izin('onayla', 'ask-1-pin') === true,
  '12) sabit onay yetkilisi karar verebiliyor');
Y.talepOnayla(cPinTalep.talep.id, 'Onay yetkilisi onayı');
ok(personelVar('C sınıfı talebi'), '12) onaylanan C talebi kayda uygulandı');

console.log('\n13) Kayıt, düzenleme, toplu işlemler ve arayüz etiketi');
oturum('ua');
const talepBaslangic = talepSayisi();
D.personelKaydet({
  id: '', isyeriId: 'ask-1-pin', adSoyad: 'Düzenlenecek Kişi', sicil: 'A1-90', durum: 'aktif'
});
ok(personelVar('Düzenlenecek Kişi'), '13) normal kayıt doğrudan yazıldı');
const duzenle = JSON.parse(JSON.stringify(D.al().personel.filter(
  (kayit) => kayit.adSoyad === 'Düzenlenecek Kişi')[0] || {}));
duzenle.adSoyad = 'Düzenlendi Kişi';
D.personelKaydet(duzenle);
ok(personelVar('Düzenlendi Kişi') && !personelVar('Düzenlenecek Kişi'),
  '13) düzenleme doğrudan yazıldı (talep oluşmadı)');
const topluPersonel = D.personelTopluEkle('ask-1-pin', [
  { adSoyad: 'Toplu Personel A', sicil: 'A1-91' }
]);
ok(topluPersonel && topluPersonel.eklenen === 1 && personelVar('Toplu Personel A'),
  '13) toplu personel doğrudan yazıldı', topluPersonel && topluPersonel.eklenen);
const topluPlan = D.planTopluEkle('ask-1-pin', [
  { faaliyet: 'Toplu Plan A', yil: 2026, ay: 1, sorumlu: 'İGU' }
]);
ok(topluPlan && topluPlan.eklenen === 1 && planVar('Toplu Plan A'),
  '13) toplu plan doğrudan yazıldı', topluPlan && topluPlan.eklenen);
ok(talepSayisi() === talepBaslangic,
  '13) doğrudan yazan A uzman için hiçbir işlem talep üretmedi',
  talepBaslangic + '→' + talepSayisi());

/* Arayüz etiketi: gerçek yazma modu 'dogrudan' iken "Onaya gönder" DENMEZ. */
try {
  ISG.uygulama.personelTopluOnizle(
    [['Ad Soyad', 'Sicil No'], ['Etiket Kişisi', 'A1-92']],
    'etiket.xlsx', 'ask-1-pin'
  );
} catch (hata) { console.error('UYARI: ön izleme diyaloğu: ' + hata.message); }
const dogrudanEtiket = belge.getElementById('personelTopluKaydet');
ok(!!dogrudanEtiket && !/Onaya gönder/.test(dogrudanEtiket.textContent || ''),
  '13) A sınıfı uzmanda toplu personel düğmesi "Onaya gönder" demiyor',
  dogrudanEtiket && dogrudanEtiket.textContent);

/* Toplu plan etiketi: aynı kural, gerçek çizim fonksiyonu üzerinden. */
ISG.ui.planToplu = {
  satirlar: [], dosyaAdi: 'etiket.xlsx', isyeriId: 'ask-1-pin', yil: 2026,
  analiz: {
    uyarilar: [], hata: '',
    ozet: { dosyaSatir: 2, hazir: 1, mukerrer: 0, hatali: 0, bolum: 0, baslik: 0, imza: 0, ornek: 0 }
  }
};
try { ISG.uygulama.planTopluDiyalogCiz(); }
catch (hata) { console.error('UYARI: plan etiketi çizimi: ' + hata.message); }
const planEtiket = belge.getElementById('planTopluKaydet');
ok(!!planEtiket && !/Onaya gönder/.test(planEtiket.textContent || ''),
  '13) A sınıfı uzmanda toplu plan düğmesi "Onaya gönder" demiyor',
  planEtiket && planEtiket.textContent);
ISG.ui.planToplu = null;

oturum('uc');
const talepBaslangicC = talepSayisi();
const cTopluPersonel = D.personelTopluEkle('c-cok', [
  { adSoyad: 'C Toplu Personel', sicil: 'C1-90' }
]);
ok(!!cTopluPersonel && cTopluPersonel.bekliyor === true && !personelVar('C Toplu Personel'),
  '13) C sınıfı uzmanda toplu personel talebe dönüştü');
const cTopluPlan = D.planTopluEkle('c-cok', [
  { faaliyet: 'C Toplu Plan', yil: 2026, ay: 1 }
]);
ok(!!cTopluPlan && cTopluPlan.bekliyor === true && !planVar('C Toplu Plan'),
  '13) C sınıfı uzmanda toplu plan talebe dönüştü');
ok(talepSayisi() === talepBaslangicC + 2,
  '13) C sınıfı iki toplu işlem için iki talep üretti',
  talepBaslangicC + '→' + talepSayisi());
try {
  ISG.uygulama.personelTopluOnizle(
    [['Ad Soyad', 'Sicil No'], ['Etiket Kişisi C', 'C1-91']],
    'etiket-c.xlsx', 'c-cok'
  );
} catch (hata) { console.error('UYARI: ön izleme diyaloğu: ' + hata.message); }
const talepEtiket = belge.getElementById('personelTopluKaydet');
ok(!!talepEtiket && /Onaya gönder/.test(talepEtiket.textContent || ''),
  '13) C sınıfı uzmanda toplu personel düğmesi "Onaya gönder" diyor',
  talepEtiket && talepEtiket.textContent);

console.log('\n14) FAZ-4.2: çok tehlikeli işyerinde B/C talebi A sınıfı uzmanın onayına gider');
oturum('ub4a');
const durum4b = Y.onayDurumu('cok-4b');
ok(durum4b.esik.join(',') === 'A', '14) çok tehlikeli eşiği yalnız A', durum4b.esik.join(','));
ok(durum4b.uzmanSayisi === 5, '14) 1 A + 4 B görevlendirilmiş uzman sayılıyor', String(durum4b.uzmanSayisi));
ok(durum4b.onaylayanIdler.join(',') === 'ua4',
  '14) onay mercii yalnız A sınıfı uzman (B sınıfı onaylayan sayılmaz)', durum4b.onaylayanIdler.join(','));
ok(durum4b.birincilOnaylayanIdler.join(',') === 'ua4',
  '14) birincil onay mercii A sınıfı uzman', durum4b.birincilOnaylayanIdler.join(','));
ok(durum4b.yazanIdler.join(',') === 'ua4',
  '14) doğrudan yazan da yalnız A sınıfı uzman', durum4b.yazanIdler.join(','));
ok(Y.yazmaModu('cok-4b') === 'talep', '14) B sınıfı uzmanın yazımı onaya düşer', Y.yazmaModu('cok-4b'));
const b4bTalep = yaz('cok-4b', 'B4 çok tehlikeli kaydı', 'talep');
const b4bTalepId = b4bTalep && b4bTalep.talep ? b4bTalep.talep.id : '';
ok(!!b4bTalepId && b4bTalep.talep.isyeriId === 'cok-4b' && b4bTalep.talep.durum === 'bekliyor',
  '14) talep oluştu ve bekliyor', b4bTalepId);
ok(Y.izin('onayla', 'cok-4b') === false, '14) B sınıfı uzman kendi işyerinde karar veremez');
ok(Y.onayYetkisi(D.talepBul(b4bTalepId)) === false, '14) onayYetkisi B sınıfı uzmanı reddeder');
ok(Y.talepler(true).some((t) => t.id === b4bTalepId),
  '14) talep sahibi kendi talebini kuyruğunda görür');

/* Başka bir B sınıfı uzman onaylayamaz; talebi göremez. */
oturum('ub4b');
ok(Y.izin('onayla', 'cok-4b') === false, '14) ikinci B sınıfı uzman da karar veremez');
ok(!Y.talepler(true).some((t) => t.id === b4bTalepId),
  '14) ikinci B sınıfı uzman başkasının talebini kuyruğunda görmez');
const bHata = hataMetni(() => Y.talepOnayla(b4bTalepId, 'B onayı'));
ok(/onaylama yetkiniz yok/.test(bHata), '14) B sınıfı uzmanın onay denemesi reddedildi', bHata);
ok(!personelVar('B4 çok tehlikeli kaydı'), '14) reddedilen onay kaydı yazmadı');

/* A sınıfı uzman talebi görür ve onaylar (gerçek yazma). */
oturum('ua4');
ok(Y.izin('onayla', 'cok-4b') === true, '14) A sınıfı uzman onay mercii olarak karar verebiliyor');
ok(Y.onayYetkisi(D.talepBul(b4bTalepId)) === true, '14) onayYetkisi A sınıfı uzmanı kabul eder');
ok(Y.talepler(true).some((t) => t.id === b4bTalepId),
  '14) A sınıfı uzman onay kuyruğunda B talebini görür');
ok(Y.bekleyenSayisi() >= 1, '14) bekleyen talep sayısı A sınıfı uzmanda artar', String(Y.bekleyenSayisi()));
Y.talepOnayla(b4bTalepId, 'A sınıfı uzman onayı');
ok(personelVar('B4 çok tehlikeli kaydı'), '14) A sınıfı uzmanın onayı kaydı gerçekten yazdı');
ok((D.talepBul(b4bTalepId) || {}).durum === 'onaylandi', '14) talep onaylandı durumuna geçti');
ok((D.talepBul(b4bTalepId) || {}).kararVerenId === 'ua4',
  '14) kararı veren hesap A sınıfı uzman', String((D.talepBul(b4bTalepId) || {}).kararVerenId));

/* A sınıfı uzman YÖNETİM yetkisi kazanmaz (rol: yetkili kalır). */
ok(Y.rolTanimi('yetkili').yonetir === false, '14) yetkili rolü yönetim yetkisi taşımaz');
ok(Y.izin('kullaniciKaydet') === false, '14) A sınıfı uzman kullanıcı yönetemez');
ok(Y.izin('isyeriSil', 'cok-4b') === false, '14) A sınıfı uzman işyeri silemez');
ok(Y.izin('kurumKaydet') === false, '14) A sınıfı uzman kurum açamaz');
ok(Y.izin('ayarKaydet') === false, '14) A sınıfı uzman ayar değiştiremez');
ok(Y.izin('sifirla') === false, '14) A sınıfı uzman veriyi sıfırlayamaz');
ok(Y.saglikKarar('goruntule') === false,
  '14) K-01/K-03: onaysız sağlık verisi A sınıfı uzmana açılmaz');

/* A sınıfı uzman yalnız KENDİ onay mercii olduğu işyerinde karar verir. */
oturum('ub4b');
const digerTalep = yaz('cok-4b-diger', 'Başka A talebi', 'talep');
const digerTalepId = digerTalep && digerTalep.talep ? digerTalep.talep.id : '';
ok(!!digerTalepId && Y.onayDurumu('cok-4b-diger').onaylayanIdler.join(',') === 'ua6',
  '14) başka işyerinin onay mercii kendi A sınıfı uzmanı',
  Y.onayDurumu('cok-4b-diger').onaylayanIdler.join(','));
oturum('ua4');
ok(Y.izin('onayla', 'cok-4b-diger') === false,
  '14) A sınıfı uzman onay mercii olmadığı işyerinde karar veremez');
ok(Y.onayYetkisi(D.talepBul(digerTalepId)) === false,
  '14) onayYetkisi kapsam içi ama mercii olmayan A uzmanını reddeder');
ok(!Y.talepler(true).some((t) => t.id === digerTalepId),
  '14) A sınıfı uzman başka işyerinin talebini kuyruğunda görmez');
const aDigerHata = hataMetni(() => Y.talepOnayla(digerTalepId, 'yetkisiz onay'));
ok(/onaylama yetkiniz yok/.test(aDigerHata), '14) yetkisiz işyeri talebi A tarafından onaylanamadı', aDigerHata);
oturum('ua6');
ok(Y.izin('onayla', 'cok-4b-diger') === true && Y.talepler(true).some((t) => t.id === digerTalepId),
  '14) kendi işyerinin A sınıfı uzmanı talebi görür ve onaylayabilir');
Y.talepOnayla(digerTalepId, 'A onayı');
ok(personelVar('Başka A talebi'), '14) kendi işyerinin A onayı kaydı yazdı');

/* K-4: başka kurumun (OSGB) talebi görünmez ve karar verilemez. */
oturum('uk2b');
const k2Talep = yaz('k2-cok', 'Kurum 2 talebi', 'talep');
const k2TalepId = k2Talep && k2Talep.talep ? k2Talep.talep.id : '';
ok(!!k2TalepId && Y.onayDurumu('k2-cok').onaylayanIdler.join(',') === 'uk2',
  '14) K-4: başka kurumdaki çok tehlikeli işyerinin mercii kendi A uzmanı', k2TalepId);
oturum('ua4');
ok(Y.izin('onayla', 'k2-cok') === false, '14) K-4: başka kurumun işyerine onay izni yok');
ok(!Y.talepler(true).some((t) => t.id === k2TalepId),
  '14) K-4: başka kurumun talebi A sınıfı uzmanın kuyruğunda görünmez');
ok(Y.onayYetkisi(D.talepBul(k2TalepId)) === false, '14) K-4: onayYetkisi başka kurum talebini reddeder');
oturum('uk2b');
Y.talepReddet(k2TalepId, 'test temizliği');

console.log('\n14b) FAZ-4.2: A sınıfı onay mercii geçersizse fail-closed ve net uyarı');
oturum('ub4a');
const atanmamisDurum = Y.onayDurumu('cok-4b-atanmamis');
ok(atanmamisDurum.onaylayanIdler.length === 0 && atanmamisDurum.birincilOnaylayanIdler.length === 0,
  '14b) A görevlendirilmemişse onay mercii listesi boş (uydurma mercii yok)');
ok(atanmamisDurum.uyarilar.some((u) => u.kod === 'sinif-eksik' && u.seviye === 'kritik'),
  '14b) net kritik uyarı: sınıf eşiği eksik', atanmamisDurum.uyarilar.map((u) => u.kod).join(','));
ok(Y.yazmaModu('cok-4b-atanmamis') === 'eksik',
  '14b) yazma "eksik" moduna düşer', Y.yazmaModu('cok-4b-atanmamis'));
const atanmamisTalep = yaz('cok-4b-atanmamis', 'A atanmamış kaydı', 'talep');
const atanmamisTalepId = atanmamisTalep && atanmamisTalep.talep ? atanmamisTalep.talep.id : '';
ok(!!atanmamisTalep && atanmamisTalep.yetkiDurumu === 'eksik' &&
  atanmamisTalep.talep.yetkiDurumu === 'eksik',
  '14b) talep "onay yetkilisi eksik" olarak kuyruğa girdi', atanmamisTalep && atanmamisTalep.yetkiDurumu);
oturum('ua4');
ok(Y.izin('onayla', 'cok-4b-atanmamis') === false,
  '14b) görevlendirilmemiş A sınıfı uzman kapsam içinde olsa da karar veremez');
ok(!Y.talepler(true).some((t) => t.id === atanmamisTalepId),
  '14b) A sınıfı uzman mercii olmadığı talebi kuyruğunda görmez');
const atanmamisHata = hataMetni(() => Y.talepOnayla(atanmamisTalepId, 'yetkisiz onay'));
ok(/onaylama yetkiniz yok/.test(atanmamisHata), '14b) yetkisiz onay reddedildi', atanmamisHata);

oturum('ub4a');
const pasifAtamaDurum = Y.onayDurumu('cok-4b-pasifAtama');
ok(pasifAtamaDurum.pasifAtama >= 1 && pasifAtamaDurum.onaylayanIdler.length === 0,
  '14b) pasif görevlendirilmiş A onay mercii sayılmaz', String(pasifAtamaDurum.pasifAtama));
ok(pasifAtamaDurum.uyarilar.some((u) => u.kod === 'sinif-eksik'),
  '14b) pasif görevlendirmede net uyarı üretilir', pasifAtamaDurum.uyarilar.map((u) => u.kod).join(','));
ok(Y.yazmaModu('cok-4b-pasifAtama') === 'eksik', '14b) pasif A ile yazma "eksik" moduna düşer');

const pasifHesapDurum = Y.onayDurumu('cok-4b-pasifHesap');
ok(pasifHesapDurum.uyarilar.some((u) => u.kod === 'atama-gecersiz' && u.neden === 'hesap-pasif'),
  '14b) pasif hesap "atama-gecersiz / hesap-pasif" uyarısı üretir',
  pasifHesapDurum.uyarilar.map((u) => u.kod + ':' + (u.neden || '')).join(','));
ok(pasifHesapDurum.onaylayanIdler.length === 0 && Y.yazmaModu('cok-4b-pasifHesap') === 'eksik',
  '14b) pasif A hesabıyla yazma "eksik" moduna düşer');
oturum('ua5');
ok(Y.oturum() === null, '14b) pasif hesap oturum açamaz');
ok(Y.izin('onayla', 'cok-4b-pasifHesap') === false, '14b) pasif hesap onay veremez');

oturum('ub4a');
const kapsamDisiDurum = Y.onayDurumu('cok-4b-kapsamdisi');
ok(kapsamDisiDurum.uyarilar.some((u) => u.kod === 'atama-kapsam'),
  '14b) kapsam dışı görevlendirme "atama-kapsam" uyarısı üretir',
  kapsamDisiDurum.uyarilar.map((u) => u.kod).join(','));
ok(kapsamDisiDurum.onaylayanIdler.length === 0, '14b) kapsam dışı A onay mercii listesine girmez');
ok(Y.yazmaModu('cok-4b-kapsamdisi') === 'eksik', '14b) kapsam dışı A ile yazma "eksik" moduna düşer');
const kapsamDisiTalep = yaz('cok-4b-kapsamdisi', 'Kapsam dışı A kaydı', 'talep');
ok(!!kapsamDisiTalep && kapsamDisiTalep.yetkiDurumu === 'eksik',
  '14b) talep "eksik" durumuyla kuyruğa girdi', kapsamDisiTalep && kapsamDisiTalep.yetkiDurumu);
oturum('ua4');
ok(Y.izin('onayla', 'cok-4b-kapsamdisi') === false, '14b) kapsam dışı işyerinde A karar veremez');
ok(Y.yazmaModu('cok-4b-kapsamdisi') === 'kapsam-disi', '14b) yazma kapsam-dışı döner');

console.log('\n14c) FAZ-4.2: onay kuyruğu arayüzü (A sınıfı uzman karar düğmesi)');
oturum('ub4c');
const uiTalep = yaz('cok-4b', 'UI A onayı kaydı', 'talep');
const uiTalepId = uiTalep && uiTalep.talep ? uiTalep.talep.id : '';
onaylarArayuz('ua4');
const aMetin = gorunumMetni();
ok(!!onayDugmesi(uiTalepId), '14c) A sınıfı uzman onay kuyruğunda "Onayla" düğmesini görür');
ok(!!belge.querySelector('[data-islem="talep-reddet"][data-id="' + uiTalepId + '"]'),
  '14c) A sınıfı uzman "Reddet" düğmesini de görür');
ok(/Onay mercii: Uzman UA4 \(A sınıfı\)/.test(aMetin),
  '14c) satırda birincil onay mercii A sınıfı uzman yazıyor',
  (aMetin.match(/Onay mercii:[^(]{0,24}/) || [''])[0]);
ok(aMetin.indexOf('Başka A talebi') < 0 && !onayDugmesi(digerTalepId),
  '14c) A sınıfı uzman mercii olmadığı işyerinin talebini görmez');
const uiDugme = onayDugmesi(uiTalepId);
if (uiDugme) {
  uiDugme.click();
  const evet = belge.getElementById('onayEvet');
  if (evet) { evet.click(); }
}
ok(personelVar('UI A onayı kaydı'), '14c) arayüzden verilen A onayı kaydı yazdı');
ok((D.talepBul(uiTalepId) || {}).durum === 'onaylandi', '14c) arayüzden onaylanan talep kapandı');

/* Sistem yöneticisi birincil onaylayıcı değil: yedek/denetim yolu olduğu yazılır. */
oturum('ub4d');
const yedekTalep = yaz('cok-4b', 'UI yedek onay kaydı', 'talep');
const yedekTalepId = yedekTalep && yedekTalep.talep ? yedekTalep.talep.id : '';
onaylarArayuz('u1');
const yonMetin = gorunumMetni();
ok(/yedek ve denetim onayı/.test(yonMetin),
  '14c) sistem yöneticisi ekranında birincil onaylayıcı O değil; yedek/denetim notu var');
ok(/Onay mercii: Uzman UA4 \(A sınıfı\)/.test(yonMetin),
  '14c) sistem yöneticisi de satırda birincil onay merciini görür');
ok(!!onayDugmesi(yedekTalepId),
  '14c) geçerli mercii varken sistem yöneticisinin karar düğmesi yedek yol olarak durur');
oturum('ua4');
Y.talepOnayla(yedekTalepId, 'A sınıfı uzman onayı');
ok(personelVar('UI yedek onay kaydı'), '14c) birincil onay mercii talebi onayladı');

console.log('\n15) ASKİ 1 (8689450 / 85e5123): sınıfı uygun ikinci uzman doğrudan yazar');
oturum('ua7');
const ikiUygun = Y.onayDurumu('teh-2uygun');
ok(ikiUygun.esik.join(',') === 'A,B', '15) tehlikeli işyeri eşiği A/B', ikiUygun.esik.join(','));
ok(ikiUygun.yazanIdler.slice().sort().join(',') === 'ua7,ub7',
  '15) doğrudan yazanlar eşiği karşılayan A ve B', ikiUygun.yazanIdler.join(','));
ok(ikiUygun.birincilOnaylayanIdler.join(',') === 'ua7',
  '15) FAZ-4.2 birincil onay mercii en yüksek sınıf (A)', ikiUygun.birincilOnaylayanIdler.join(','));
ok(Y.yazmaModu('teh-2uygun') === 'dogrudan',
  '15) A sınıfı uzman doğrudan yazar', Y.yazmaModu('teh-2uygun'));

/* Sınıfı uygun İKİNCİ uzman (B) da doğrudan yazar; tek "onay yetkilisi" mantığı
   geçerli olsaydı bu yazım gereksiz yere kuyruğa düşerdi. */
oturum('ub7');
ok(Y.yazmaModu('teh-2uygun') === 'dogrudan',
  '15) sınıfı uygun ikinci uzman (B) da doğrudan yazar', Y.yazmaModu('teh-2uygun'));
yaz('teh-2uygun', 'Sınıfı uygun ikinci uzman kaydı', 'dogrudan');

/* Eşiğin altındaki C sınıfı uzman talebe düşer; talep A sınıfı merciine gider. */
oturum('uc7');
ok(Y.yazmaModu('teh-2uygun') === 'talep',
  '15) eşiğin altındaki C sınıfı uzman talebe düşer', Y.yazmaModu('teh-2uygun'));
const esikAltiTalep = yaz('teh-2uygun', 'Eşik altı C kaydı', 'talep');
ok(!!esikAltiTalep && esikAltiTalep.talep.isyeriId === 'teh-2uygun' &&
  esikAltiTalep.talep.durum === 'bekliyor',
  '15) C talebi kuyruğa girdi ve bekliyor', esikAltiTalep && esikAltiTalep.talep.id);
oturum('ua7');
ok(Y.izin('onayla', 'teh-2uygun') === true, '15) birincil onay mercii A talebi onaylayabilir');
Y.talepOnayla(esikAltiTalep.talep.id, 'A sınıfı onayı');
ok(personelVar('Eşik altı C kaydı'), '15) onaylanan C talebi kayda uygulandı');

/* Açık `rol` seçimi (geriye dönük uyum) eşiği karşılayan uzmanı kuyruğa atmaz;
   yalnız eşik altındaki yazımı talebe düşürür ve "yetkili eksik" üretmez. */
const ayarVerisi = D.al();
ayarVerisi.ayarlar.onayModeli = 'rol';
D.kaydet();
ok(Y.onayModeli() === 'rol', '15) açık rol seçimi uyum modelini açıyor', Y.onayModeli());
oturum('ub7');
ok(Y.yazmaModu('teh-2uygun') === 'dogrudan',
  '15) rol modeli eşiği karşılayan ikinci uzmanı kuyruğa düşürmüyor', Y.yazmaModu('teh-2uygun'));
oturum('uc7');
ok(Y.yazmaModu('teh-2uygun') === 'talep',
  '15) rol modelinde eşik altı yazım talebe dönüşüyor', Y.yazmaModu('teh-2uygun'));
yaz('teh-2uygun', 'Rol modeli eşik altı kaydı', 'talep');
oturum('ub');
ok(Y.yazmaModu('b-cok-tek') === 'talep',
  '15) rol modeli "yetkili eksik" üretmez (uygun onaycı yoksa da talep)',
  Y.yazmaModu('b-cok-tek'));

/* Değer normalizasyonu: büyük harf kabul, boş/tanınmayan değer iş kuralına döner. */
ayarVerisi.ayarlar.onayModeli = 'ROL';
D.kaydet();
ok(Y.onayModeli() === 'rol', '15) büyük harfli ROL de uyum modeli sayılıyor', Y.onayModeli());
ayarVerisi.ayarlar.onayModeli = 'bilinmeyen';
D.kaydet();
ok(Y.onayModeli() === 'isyeri', '15) tanınmayan değer işyeri modeline döner', Y.onayModeli());
ayarVerisi.ayarlar.onayModeli = '';
D.kaydet();
ok(Y.onayModeli() === 'isyeri', '15) boş ayar varsayılan işyeri modelidir', Y.onayModeli());

console.log('\nASKI 1 yetki testi: ' + gecen + ' geçti, ' + kalan + ' başarısız');
if (ISG.bulut && typeof ISG.bulut.durdur === 'function') { ISG.bulut.durdur(); }
pencere.close();
