/* ISG Takip Merkezi — P0-A yetki ve onay modeli testi
   Uretimin gercek modulleri (index.html + assets/js/*.js) jsdom icinde yuklenir;
   test icin kod degistirilmez. Sentetik veri kullanilir.

   Senaryolar (gorev listesiyle birebir):
     1  Tek A sinifi uzman — cok tehlikeli isyeri: dogrudan yazar
     2  Tek B sinifi uzman — tehlikeli isyeri: dogrudan yazar
     3  Tek C sinifi uzman — az tehlikeli isyeri: dogrudan yazar
     4  Tek B sinifi uzman — cok tehlikeli isyeri: yazamaz, talep "eksik" bekler
     5  Cok uzmanli isyeri: esigi karsilayan A dogrudan yazar
     6  Cok uzmanli isyeri: esigi karsilamayan C talep acar, A onaylar
     7  Yonetici + uzman sinifi (A) uzman sayilir; onay listesine girer
     8  Yonetici rolu tek basina uzmanlik vermez (sinif bos -> gecersiz atama)
     9  OSGB Muduru salt okunur kalir (yazma/onay yok)
     10 Isyeri kapsami: atanmadigi isyerine yazma reddedilir
     11 Kurum izolasyonu: baska kurum uzmani atanamaz, kapsam disi kalir
     12 ekKaydet: kapsam disi eke yazma reddedilir, kapsam icinde yazilir
     13 ekSil: kapsam disi belge silinemez, kapsam icindeki silinir
     14 Risk degerlendirmesi diyalogu uzman bilgisini isyeri kartindan turetir
     15 Acil durum plani bilgi izgarasi ayni turetilmis uzmani gosterir
     16 Eski kayitlar/ekler korunur; turetme kalici kayit olusturmaz
     17 Eszamanlilik: talep sonrasi degisen kayit uyariyla uygulanir (CAS sozlesmesi)
     18 Kendi talebini onaylama engeli
     19 Yetkisiz dogrudan fonksiyon cagrilari (oturumsuz / goruntuleyici) reddedilir
     20 Bilincli geri donus: onayModeli='rol' eski davranisi aynen dondurur

   Calistirma: node test/p0a_yetki_test.js */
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

/* ---------- Sentetik kurulum ----------
   Iki kurum, on isyeri, dokuz hesap. Gercek kisi/kurum adi kullanilmaz. */
const yonetici = ISG.YONETICI_HESAP()[0];
yonetici.tumIsyerleri = true;
const yonUzman = {
  id: 'u-yonuz', adSoyad: 'Yönetici Uzman', eposta: 'yonuz@test.local', sifre: 'p1',
  rol: 'yonetici', uzmanSinifi: 'A', kurumId: 'kr-a', isyerleri: ['is-cok3'], tumIsyerleri: false,
  aktif: true, ilkKurulum: false
};
const yonDuz = {
  id: 'u-yond', adSoyad: 'Yönetici Düz', eposta: 'yond@test.local', sifre: 'p1',
  rol: 'yonetici', kurumId: 'kr-a', isyerleri: ['is-duz'], tumIsyerleri: false,
  aktif: true, ilkKurulum: false
};
const uzmanA = {
  id: 'u-a', adSoyad: 'Uzman A', eposta: 'a@test.local', sifre: 'p1',
  rol: 'yetkili', uzmanSinifi: 'A', kurumId: 'kr-a', isyerleri: ['is-cok', 'is-cok2', 'is-yabanci'],
  aktif: true, ilkKurulum: false
};
const uzmanB = {
  id: 'u-b', adSoyad: 'Uzman B', eposta: 'b@test.local', sifre: 'p1',
  rol: 'yetkili', uzmanSinifi: 'B', kurumId: 'kr-a', isyerleri: ['is-teh', 'is-teh2', 'is-tekB', 'is-duz'],
  aktif: true, ilkKurulum: false
};
const uzmanC = {
  id: 'u-c', adSoyad: 'Uzman C', eposta: 'c@test.local', sifre: 'p1',
  rol: 'yetkili', uzmanSinifi: 'C', kurumId: 'kr-a', isyerleri: ['is-az', 'is-cok2', 'is-teh2', 'is-cok3'],
  aktif: true, ilkKurulum: false
};
const uzmanK = {
  id: 'u-k', adSoyad: 'Kurum B Uzmanı', eposta: 'k@test.local', sifre: 'p1',
  rol: 'yetkili', uzmanSinifi: 'B', kurumId: 'kr-b', isyerleri: ['is-b'],
  aktif: true, ilkKurulum: false
};
const osgb = {
  id: 'u-osgb', adSoyad: 'OSGB Müdürü', eposta: 'osgb@test.local', sifre: 'p1',
  rol: 'osgbMuduru', kurumId: 'kr-a', isyerleri: [], aktif: true, ilkKurulum: false
};
const gor = {
  id: 'u-gor', adSoyad: 'Görüntüleyici', eposta: 'gor@test.local', sifre: 'p1',
  rol: 'goruntuleyici', kurumId: 'kr-a', isyerleri: ['is-teh'], aktif: true, ilkKurulum: false
};

const isyeri = (id, ad, tehlikeSinifi, kurumId, atamalar) => ({
  id: id, ad: ad, kurumId: kurumId, tehlikeSinifi: tehlikeSinifi, calisanSayisi: 40,
  uzmanGorevlendirmeleri: (atamalar || []).map((kullaniciId) => ({ kullaniciId: kullaniciId, aktif: true }))
});

const fikstur = ISG.BOS_VERI();
fikstur.kurumlar = [{ id: 'kr-a', ad: 'Kurum A' }, { id: 'kr-b', ad: 'Kurum B' }];
fikstur.isyerleri = [
  isyeri('is-cok', 'Çok Tehlikeli A', 'cokTehlikeli', 'kr-a', ['u-a']),
  isyeri('is-teh', 'Tehlikeli B', 'tehlikeli', 'kr-a', ['u-b']),
  isyeri('is-az', 'Az Tehlikeli C', 'az', 'kr-a', ['u-c']),
  isyeri('is-tekB', 'Çok Tehlikeli Tek B', 'cokTehlikeli', 'kr-a', ['u-b']),
  isyeri('is-cok2', 'Çok Tehlikeli A+C', 'cokTehlikeli', 'kr-a', ['u-a', 'u-c']),
  isyeri('is-teh2', 'Tehlikeli B+C', 'tehlikeli', 'kr-a', ['u-b', 'u-c']),
  isyeri('is-cok3', 'Çok Tehlikeli Yönetici Uzman+C', 'cokTehlikeli', 'kr-a', ['u-yonuz', 'u-c']),
  isyeri('is-duz', 'Tehlikeli Düz Yönetici+B', 'tehlikeli', 'kr-a', ['u-yond', 'u-b']),
  isyeri('is-yabanci', 'Tehlikeli Yabancı Atama', 'tehlikeli', 'kr-a', ['u-k']),
  isyeri('is-b', 'Kurum B İşyeri', 'tehlikeli', 'kr-b', ['u-k'])
];
fikstur.dosyalar = [
  { id: 'ds-az', isyeriId: 'is-az', dosyaAdi: 'Az tehlikeli dosya', durum: 'incelenmedi' },
  { id: 'ds-cok', isyeriId: 'is-cok', dosyaAdi: 'Çok tehlikeli dosya', durum: 'incelenmedi' }
];
fikstur.belgeler = [
  { id: 'bg-az', kaynak: 'dosya', kaynakId: 'ds-az', dosyaId: 'ds-az', isyeriId: 'is-az', ad: 'az.pdf', boyut: 10 },
  { id: 'bg-cok', kaynak: 'dosya', kaynakId: 'ds-cok', dosyaId: 'ds-cok', isyeriId: 'is-cok', ad: 'cok.pdf', boyut: 10 }
];
fikstur.tespitler = [{
  id: 'tp-teh2', isyeriId: 'is-teh2', baslik: 'Kaygan zemin', aciklama: '',
  durum: 'acik', termin: '2026-12-31', tespitTarihi: '2026-11-01'
}];
fikstur.riskEkipleri = [{
  id: 'rk-cok', isyeriId: 'is-cok', sonDegerlendirme: '2026-01-15',
  uyeler: { isgUzmani: 'Eski Kayıtlı Uzman', isyeriHekimi: 'Eski Hekim' }
}];
fikstur.acilPlanlar = [{
  id: 'ap-cok', isyeriId: 'is-cok', hazirlanma: '2025-06-01', sonYenileme: '2026-06-01',
  tatbikat: '2026-05-10', ekipler: []
}];
fikstur.ayarlar.onayModeli = '';
fikstur.kullanicilar = [yonetici, yonUzman, yonDuz, uzmanA, uzmanB, uzmanC, uzmanK, osgb, gor];
D.yukle(JSON.parse(JSON.stringify(fikstur)));
D.kaydet();
/* Veri tamamlama, her isyeri icin bos acil plan iskeleti olusturur (mevcut
   davranis). Turetme testi bu tabani degistirmemelidir. */
const acilPlanTabani = (D.al().acilPlanlar || []).length;

function oturum(kullaniciId) {
  const kisi = D.kullaniciBul(kullaniciId);
  Y.oturumKapat();
  Y.oturumAc(kisi);
  return kisi;
}
function oturumKapat() { Y.oturumKapat(); }
function model(deger) {
  const veri = D.al();
  veri.ayarlar.onayModeli = deger;
  D.kaydet();
}
function kayitVar(liste, id) {
  return (D.al()[liste] || []).some((kayit) => kayit.id === id);
}
function talepBul(adSoyad) {
  return (D.al().talepler || []).filter((talep) => talep.eylem &&
    talep.eylem.args && talep.eylem.args[0] && talep.eylem.args[0].adSoyad === adSoyad)[0] || null;
}

console.log('\n1-4) Tek uzman: sinif esigi ve dogrudan yazma');
ok(Y.onayModeli() === 'isyeri',
  'varsayilan onay modeli isyeri (eksik ayar "butun yazimlar onaya" davranisina dusmuyor)', Y.onayModeli());
ok(Y.onayEsigi('cokTehlikeli').join(',') === 'A' && Y.onayEsigi('tehlikeli').join(',') === 'A,B' &&
  Y.onayEsigi('az').join(',') === 'A,B,C', 'tehlike sinifi uzman esikleri degismedi');

function personelVar(adSoyad) {
  return (D.al().personel || []).some((kayit) => kayit.adSoyad === adSoyad);
}

oturum('u-a');
ok(Y.yazmaModu('is-cok') === 'dogrudan', '1) tek A sinifi uzman cok tehlikeli isyerinde dogrudan yazar', Y.yazmaModu('is-cok'));
const talepBaslangic = (D.al().talepler || []).length;
const aSonuc = D.personelKaydet({ id: '', isyeriId: 'is-cok', adSoyad: 'P0A A Kayit', sicil: 'P0A-1', durum: 'aktif' });
ok(!!aSonuc && personelVar('P0A A Kayit'), '1) kayit dogrudan yazildi (onay kuyruguna dusmedi)');
ok((D.al().talepler || []).length === talepBaslangic, '1) dogrudan yazmada talep olusmadi');

oturum('u-b');
ok(Y.yazmaModu('is-teh') === 'dogrudan', '2) tek B sinifi uzman tehlikeli isyerinde dogrudan yazar', Y.yazmaModu('is-teh'));
D.personelKaydet({ id: '', isyeriId: 'is-teh', adSoyad: 'P0A B Kayit', sicil: 'P0A-2', durum: 'aktif' });
ok(personelVar('P0A B Kayit'), '2) tehlikeli isyerinde kayit dogrudan yazildi');

oturum('u-c');
ok(Y.yazmaModu('is-az') === 'dogrudan', '3) tek C sinifi uzman az tehlikeli isyerinde dogrudan yazar', Y.yazmaModu('is-az'));
D.personelKaydet({ id: '', isyeriId: 'is-az', adSoyad: 'P0A C Kayit', sicil: 'P0A-3', durum: 'aktif' });
ok(personelVar('P0A C Kayit'), '3) az tehlikeli isyerinde kayit dogrudan yazildi');

oturum('u-b');
ok(Y.onayDurumu('is-tekB').mod === 'tekUzmanSinifEksik',
  '4) tek B uzmanli cok tehlikeli isyeri "sinif eksik" modunda', Y.onayDurumu('is-tekB').mod);
ok(Y.yazmaModu('is-tekB') === 'eksik', '4) uygun sinif yokken yazma "eksik" moduna duser', Y.yazmaModu('is-tekB'));
const eksikSonuc = D.personelKaydet({ id: '', isyeriId: 'is-tekB', adSoyad: 'P0A Eksik Kayit', sicil: 'P0A-4', durum: 'aktif' });
ok(!personelVar('P0A Eksik Kayit'), '4) yetkisiz sinif kaydi dogrudan yazamadi');
ok(!!eksikSonuc && eksikSonuc.yetkiDurumu === 'eksik', '4) talep "yetki eksik" durumunda kuyruga girdi',
  eksikSonuc && eksikSonuc.yetkiDurumu);

console.log('\n5-6) Cok uzmanli isyeri: esik ve onay akisi');
const cokDurum = Y.onayDurumu('is-cok2');
ok(cokDurum.mod === 'onayli' && cokDurum.onaylayanIdler.join(',') === 'u-a',
  '5) cok uzmanli isyerinde onay yetkilisi esigi karsilayan A', cokDurum.onaylayanIdler.join(','));
oturum('u-a');
ok(Y.yazmaModu('is-cok2') === 'dogrudan', '5) esigi karsilayan uzman kendi isyerinde dogrudan yazar');
D.personelKaydet({ id: '', isyeriId: 'is-cok2', adSoyad: 'P0A A Cok', sicil: 'P0A-5', durum: 'aktif' });
ok(personelVar('P0A A Cok'), '5) A sinifi uzman kaydi dogrudan yazdi');

oturum('u-c');
ok(Y.yazmaModu('is-cok2') === 'talep', '6) esigi karsilamayan C sinifi uzmanin yazimi onaya gider', Y.yazmaModu('is-cok2'));
const cTalep = D.personelKaydet({ id: '', isyeriId: 'is-cok2', adSoyad: 'P0A C Cok', sicil: 'P0A-6', durum: 'aktif' });
ok(!personelVar('P0A C Cok'), '6) talep onaylanmadan kayit yazilmadi');
ok(!!cTalep && cTalep.bekliyor === true, '6) talep kuyruga girdi', cTalep && cTalep.bekliyor);
oturum('u-a');
ok(Y.izin('onayla', 'is-cok2') === true, '6) A sinifi uzman onay karari verebiliyor');
Y.talepOnayla(cTalep.id, 'P0-A test onayi');
ok(personelVar('P0A C Cok'), '6) onay sonrasi kayit uygulandi');
ok((D.talepBul(cTalep.id) || {}).durum === 'onaylandi', '6) talep onaylandi olarak kapandi');

console.log('\n7-8) Yonetici + uzman sinifi ayrimi');
ok(Y.uzmanNitelikli(D.kullaniciBul('u-yonuz')) === true,
  '7) yonetici + uzman sinifi (A) uzman niteligi tasir (alan artik yok sayilmiyor)');
ok(Y.uzmanNitelikli(D.kullaniciBul('u-yond')) === false, '8) yonetici rolu tek basina uzmanlik vermez');
const cok3Durum = Y.onayDurumu('is-cok3');
ok(cok3Durum.mod === 'onayli' && cok3Durum.onaylayanIdler.join(',') === 'u-yonuz',
  '7) onay listesine yonetici-uzman girdi', cok3Durum.onaylayanIdler.join(','));
oturum('u-c');
ok(Y.yazmaModu('is-cok3') === 'talep', '7) C uzmaninin yazimi onaya gider (cok tehlikeli esigi A)');
const yonTalep = D.personelKaydet({ id: '', isyeriId: 'is-cok3', adSoyad: 'P0A Yonuz Kayit', sicil: 'P0A-7', durum: 'aktif' });
ok(!personelVar('P0A Yonuz Kayit') && yonTalep && yonTalep.bekliyor === true, '7) talep kuyruga girdi');
oturum('u-yonuz');
ok(Y.izin('onayla', 'is-cok3') === true, '7) yonetici-uzman onay karari verebiliyor');
Y.talepOnayla(yonTalep.id, 'Yonetici uzman onayi');
ok(personelVar('P0A Yonuz Kayit'), '7) onaylanan degisiklik kayda uygulandi');

const duzDurum = Y.onayDurumu('is-duz');
ok(duzDurum.gecersizAtamalar.length === 1 && duzDurum.gecersizAtamalar[0].neden === 'rol-uygun-degil',
  '8) uzman sinifi bos yonetici atamasi "rol-uygun-degil" ile gecersiz sayildi',
  duzDurum.gecersizAtamalar.map((a) => a.neden).join(','));
ok(duzDurum.uyarilar.some((u) => u.kod === 'atama-gecersiz'), '8) gecersiz atama uyari listesinde gorunuyor');
ok(duzDurum.onaylayanIdler.join(',') === 'u-b', '8) onay yetkilisi gercek uzman olarak kaldi', duzDurum.onaylayanIdler.join(','));

console.log('\n9-11) Salt okunur rol, kapsam ve kurum izolasyonu');
oturum('u-osgb');
ok(Y.yazmaModu('is-cok') === 'red', '9) OSGB Muduru yazma modunda salt okunur', Y.yazmaModu('is-cok'));
ok(Y.izin('onayla', 'is-cok') === false, '9) OSGB Muduru onay karari veremez');
const osgbHata = hataMetni(() => D.personelKaydet({ id: '', isyeriId: 'is-cok', adSoyad: 'P0A OSGB Kayit' }));
ok(/Salt okunur/.test(osgbHata) && !personelVar('P0A OSGB Kayit'), '9) yazma denemesi reddedildi ve veri degismedi', osgbHata);
ok(Y.onayYetkisi({ isyeriId: 'is-cok', kullaniciId: 'u-a' }) === false, '9) OSGB Muduru baskasinin talebini onaylayamaz');

oturum('u-a');
ok(Y.yazmaModu('is-teh') === 'kapsam-disi', '10) atanmadigi isyeri kapsam disi', Y.yazmaModu('is-teh'));
const kapsamHata = hataMetni(() => D.personelKaydet({ id: '', isyeriId: 'is-teh', adSoyad: 'P0A Kapsam Disi' }));
ok(/kapsamınızda değil/.test(kapsamHata) && !personelVar('P0A Kapsam Disi'),
  '10) kapsam disi yazma reddedildi, kayit olusmadi', kapsamHata);
ok(Y.izin('onayla', 'is-teh') === false, '10) kapsam disi isyerinde onay karari verilemez');
ok(Y.kapsam().indexOf('is-cok') >= 0 && Y.kapsam().indexOf('is-b') < 0,
  '11) uzman yalniz kendi kurumunun atandigi isyerlerini gorur', Y.kapsam().join(','));

const yabanciSite = (D.al().isyerleri || []).filter((kayit) => kayit.id === 'is-yabanci')[0] || {};
ok((yabanciSite.uzmanGorevlendirmeleri || []).length === 0,
  '11) baska kurum uzmani gorevlendirmesi veri katmaninda dusuruldu',
  String((yabanciSite.uzmanGorevlendirmeleri || []).length));
const yabanciDurum = Y.onayDurumu('is-yabanci');
ok(yabanciDurum.uzmanlar.every((u) => String(u.kurumId || '') === 'kr-a'),
  '11) isyerinin onay hesabina yalniz kendi kurumunun uzmani girebiliyor',
  yabanciDurum.uzmanlar.map((u) => u.id + ':' + u.kurumId).join(','));
oturum('u-k');
ok(Y.yazmaModu('is-b') === 'dogrudan' && Y.yazmaModu('is-cok') === 'kapsam-disi',
  '11) kurum B uzmani kendi isyerinde yazar, kurum A isyerine erisemez');




console.log('\n12-13) Ek (belge) yazma ve silme yetkisi');
const belge = pencere.document;
oturum('u-c');
const ekSonuc = D.ekKaydet({
  kaynak: 'dosya', kaynakId: 'ds-az', ad: 'yeni-ek.pdf', boyut: 5,
  tur: 'application/pdf', tarih: '2026-11-25', icerik: 'data:,x'
});
ok(!!ekSonuc && (D.al().belgeler || []).some((b) => b.ad === 'yeni-ek.pdf' && b.dosyaId === 'ds-az'),
  '12) kapsam icindeki eke yazma dogrudan yazildi', ekSonuc && ekSonuc.id);
const ekHata = hataMetni(() => D.ekKaydet({ kaynak: 'dosya', kaynakId: 'ds-cok', ad: 'yasak.pdf', boyut: 5 }));
ok(/kapsamınızda değil/.test(ekHata), '12) kapsam disi eke yazma reddedildi', ekHata);
ok(!(D.al().belgeler || []).some((b) => b.ad === 'yasak.pdf'), '12) reddedilen ek veriye yazilmadi');

const silHata = hataMetni(() => D.ekSil('bg-cok'));
ok(/kapsamınızda değil/.test(silHata) && kayitVar('belgeler', 'bg-cok'),
  '13) kapsam disi belge silinemedi', silHata);
D.ekSil('bg-az');
ok(!kayitVar('belgeler', 'bg-az'), '13) kapsam icindeki belge silindi (ekSil yetki denetiminden gecti)');

console.log('\n14-16) Turetilmis uzman bilgisi ve eski kayitlarin korunmasi');
oturum('u-a');
ISG.uygulama.riskEkipAc('is-cok');
const riskKutu = belge.querySelector('#riskEkipForm .uzman-gorevlendirme');
ok(!!riskKutu && /Uzman A/.test(riskKutu.textContent) && /\(A\)/.test(riskKutu.textContent),
  '14) risk diyalogu gorevlendirilmis uzmani isyeri kartindan turetti',
  riskKutu ? riskKutu.textContent.replace(/\s+/g, ' ').trim() : 'kutu yok');

ISG.uygulama.acilPlanAc('is-cok');
const acilBilgi = belge.getElementById('acilPlanBilgi');
ok(!!acilBilgi && /Görevlendirilmiş uzman/.test(acilBilgi.textContent) && /Uzman A/.test(acilBilgi.textContent),
  '15) acil durum plani bilgi izgarasi ayni turetilmis uzmani gosteriyor',
  acilBilgi ? acilBilgi.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : 'kutu yok');

const riskKaydi = (D.al().riskEkipleri || []).filter((kayit) => kayit.id === 'rk-cok')[0] || {};
ok(riskKaydi.sonDegerlendirme === '2026-01-15' && riskKaydi.uyeler &&
  riskKaydi.uyeler.isgUzmani === 'Eski Kayıtlı Uzman',
  '16) eski risk ekip kaydi (uzman adi, tarih) oldugu gibi korundu');
const acilKaydi = (D.al().acilPlanlar || []).filter((kayit) => kayit.id === 'ap-cok')[0] || {};
ok(acilKaydi.hazirlanma === '2025-06-01' && acilKaydi.tatbikat === '2026-05-10',
  '16) eski acil plan kaydi (hazirlanma/tatbikat) korundu');
ok((D.al().riskEkipleri || []).length === 1 && (D.al().acilPlanlar || []).length === acilPlanTabani,
  '16) turetilen uzman satiri yeni kalici kayit olusturmadi',
  (D.al().riskEkipleri || []).length + ' / ' + (D.al().acilPlanlar || []).length + ' (taban ' + acilPlanTabani + ')');
ok((D.al().tespitler || []).length === 1 && (D.al().dosyalar || []).length === 2,
  '16) diger eski kayitlar (tespit/dosya) degismedi');

const gorunum = Y.isyeriUzmanGorunumu('is-cok');
ok(gorunum.length === 1 && gorunum[0].adSoyad === 'Uzman A' &&
  gorunum[0].uzmanSinifi === 'A' && gorunum[0].onayYetkilisi === true,
  '16) isyeri uzman gorunumu gorevlendirmeden turetilir', JSON.stringify(gorunum.map((u) => u.adSoyad)));

console.log('\n17-18) Eszamanlilik ve kendi talebini onaylama');
oturum('u-c');
const casTalep = D.tespitDurumDegistir('tp-teh2', 'dogrulama');
ok(!!casTalep && casTalep.bekliyor === true, '17) C uzmaninin tespit degisikligi talebe donustu');

oturum(yonetici.id);
const casKayit = (D.al().tespitler || []).filter((kayit) => kayit.id === 'tp-teh2')[0];
D.tespitKaydet(Object.assign({}, casKayit, { baslik: 'Baska kullanici yazdi' }));
oturum('u-b');
let casHata = '';
try { Y.talepOnayla(casTalep.id, 'CAS testi'); } catch (hata) { casHata = hata.message; }
ok(!casHata, '17) cakismada onay engellenmedi (uyari-temelli sozlesme)', casHata);
const casSon = D.talepBul(casTalep.id) || {};
ok(casSon.durum === 'onaylandi' && /değişmiş/.test(String(casSon.kararNotu || '')),
  '17) cakisma uyarisi karar notuna islendi', String(casSon.kararNotu || ''));
const casUygulandi = (D.al().tespitler || []).filter((kayit) => kayit.id === 'tp-teh2')[0] || {};
ok(casUygulandi.durum === 'dogrulama' && casUygulandi.baslik === 'Baska kullanici yazdi',
  '17) talep edilen alan uygulandi, diger kullanicinin alani korundu',
  casUygulandi.durum + ' / ' + casUygulandi.baslik);

oturum('u-c');
const kendiTalep = D.personelKaydet({ id: '', isyeriId: 'is-teh2', adSoyad: 'P0A Kendi Talep', sicil: 'P0A-18', durum: 'aktif' });
ok(!!kendiTalep && kendiTalep.bekliyor === true, '18) C uzmaninin yazimi talep olarak kuyruga girdi');
const kendiHata = hataMetni(() => Y.talepOnayla(kendiTalep.id, 'Kendi onayim'));
ok(/Kendi oluşturduğunuz talebi onaylayamazsınız/.test(kendiHata),
  '18) kendi talebini onaylama engellendi', kendiHata);
ok((D.talepBul(kendiTalep.id) || {}).durum === 'bekliyor' && !personelVar('P0A Kendi Talep'),
  '18) reddedilen onay denemesi veriyi degistirmedi');

console.log('\n19-20) Yetkisiz dogrudan cagrilar ve geri donus yolu');
oturumKapat();
const oturumsuzPersonel = hataMetni(() => D.personelKaydet({ id: '', isyeriId: 'is-az', adSoyad: 'P0A Oturumsuz' }));
ok(/Oturum bulunamadı/.test(oturumsuzPersonel), '19) oturumsuz personel yazimi reddedildi', oturumsuzPersonel);
const oturumsuzEk = hataMetni(() => D.ekKaydet({ kaynak: 'dosya', kaynakId: 'ds-az', ad: 'oturumsuz.pdf' }));
ok(/Oturum bulunamadı/.test(oturumsuzEk), '19) oturumsuz ek yazimi reddedildi', oturumsuzEk);

oturum('u-gor');
const gorPersonel = hataMetni(() => D.personelKaydet({ id: '', isyeriId: 'is-teh', adSoyad: 'P0A Goruntuleyici' }));
ok(/Görüntüleyici/.test(gorPersonel), '19) goruntuleyici dogrudan yazamiyor', gorPersonel);
const gorEk = hataMetni(() => D.ekKaydet({ kaynak: 'dosya', kaynakId: 'ds-cok', ad: 'goruntuleyici.pdf' }));
ok(/Görüntüleyici/.test(gorEk), '19) goruntuleyici ek yukleyemiyor', gorEk);
const gorOnay = hataMetni(() => Y.talepOnayla(kendiTalep.id, 'Yetkisiz onay'));
ok(/onaylama yetkiniz yok/.test(gorOnay), '19) goruntuleyici onay karari veremiyor', gorOnay);
ok(!personelVar('P0A Goruntuleyici') && !(D.al().belgeler || []).some((b) => b.ad === 'goruntuleyici.pdf'),
  '19) yetkisiz cagrilar veriye dokunmadi');

model('rol');
oturum('u-a');
ok(Y.onayModeli() === 'rol', '20) acik ayarla rol modeli geri yuklendi (geri donus yolu)');
/* ASKİ 1 (8689450 / 85e5123 uyarlaması): açık `rol` seçimi tehlike sınıfı
   eşiğini karşılayan GÖREVLİ uzmanın doğrudan yazma hakkını elinden almaz;
   yalnız eşiğin ALTINDAKİ yazımı talebe düşürür. */
ok(Y.yazmaModu('is-cok') === 'dogrudan',
  '20) ASKİ 1: rol modeli eşiği karşılayan uzmanı kuyruğa düşürmüyor', Y.yazmaModu('is-cok'));
oturum('u-c');
ok(Y.yazmaModu('is-cok2') === 'talep',
  '20) rol modeli eşiğin altındaki C uzmanını yine onaya gönderiyor', Y.yazmaModu('is-cok2'));
oturum('u-a');
model('');
ok(Y.onayModeli() === 'isyeri', '20) ayar bosaltilinca varsayilan isyeri modeli donuyor', Y.onayModeli());
ok(Y.yazmaModu('is-cok') === 'dogrudan', '20) isyeri modelinde yetkili uzman dogrudan yaziyor');
model('tanimsiz-deger');
ok(Y.onayModeli() === 'isyeri', '20) taninmayan ayar degeri isyeri modeline dusuyor', Y.onayModeli());
model('');

console.log('\nP0-A senaryolari tamamlandi.');
if (ISG.bulut && typeof ISG.bulut.durdur === 'function') { ISG.bulut.durdur(); }
pencere.close();

ok(Y.isyeriUzmanGorunumu('is-duz').length === 1,
  '16) gecersiz (sinifsiz yonetici) atama gorunume girmiyor',
  String(Y.isyeriUzmanGorunumu('is-duz').length));
