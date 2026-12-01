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
  isyeri('k2-site', 'Kurum 2 Kendi İşyeri', 'tehlikeli', 'k2', ['uk2'])
];
fikstur.ayarlar.onayModeli = '';
fikstur.kullanicilar = [
  /* Yalnız fikstür bütünlüğü için; hiçbir yazma testinde kullanılmaz. */
  Object.assign(ISG.YONETICI_HESAP()[0], { tumIsyerleri: true }),
  kullanici('ua', 'A', 'k1', ['ask-1', 'ask-1-pin', 'ask-1-pin-gecersiz', 'atamasiz', 'kurum-disi']),
  kullanici('ua2', 'A', 'k1', ['ask-1-pin', 'b-cok', 'c-cok']),
  kullanici('ub', 'B', 'k1', ['b-teh', 'b-cok', 'b-cok-tek', 'c-teh']),
  kullanici('uc', 'C', 'k1', ['c-az', 'c-teh', 'c-cok', 'ask-1-pin']),
  kullanici('uk2', 'A', 'k2', ['k2-site'])
];
D.yukle(JSON.parse(JSON.stringify(fikstur)));
D.kaydet();

/* ---------- Yardımcılar ---------- */
function oturum(kullaniciId) {
  Y.oturumKapat();
  Y.oturumAc(D.kullaniciBul(kullaniciId));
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

console.log('\nASKI 1 yetki testi: ' + gecen + ' geçti, ' + kalan + ' başarısız');
if (ISG.bulut && typeof ISG.bulut.durdur === 'function') { ISG.bulut.durdur(); }
pencere.close();
