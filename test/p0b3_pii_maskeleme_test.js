/* İSG Takip Merkezi — P0-B.3: PII maskeleme (T.C. kimlik no, anne adı, adres)

   Uygulamanın kendi kaynakları (index.html + assets/js/*.js) jsdom içinde
   çalıştırılır; üretim kodu test için değiştirilmez. Canlı ağa istek GİTMEZ.
   Tüm değerler SENTETİKTİR: 10000000146 algoritma kuralına uyan sentetik bir
   T.C. kimlik numarasıdır, kişiler ve adresler uydurmadır.

   Kapsam:
     1) piiMaskele biçim ve fail-safe (boş/null/undefined/kısa/geçersiz)
     2) piiGoster varsayılan maskeli; tam değer yalnız { tam: true }
     3) tcGoster geriye dönük uyum (yönetici tam, diğerleri maskeli)
     4) anneAdi/adres isteğe bağlı alan varsayılanları; işyeri adresi bozulmaz
     5) Toplu personel önizleme + doğrulama/mükerrer/uyarı metinleri
     6) Onay kuyruğu fark tablosu
     7) Denetim izi (denetimEkle)
     8) Excel dışa aktarma (varsayılan maskeli, ham seçenek kapalı)

   Çalıştırma: node test/p0b3_pii_maskeleme_test.js */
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
function ok(kosul, ad, ek) {
  if (kosul) { gecen += 1; } else { kalan += 1; process.exitCode = 1; }
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (kosul || ek === undefined ? '' : ' [' + ek + ']'));
  return !!kosul;
}

/* Sentetik PII örnekleri — hiçbiri gerçek kişiye ait değildir.
   İki T.C. değeri de algoritma kuralına uyar (doğrulama basamağı tutar). */
const TC = '10000000146';
const TC2 = '10000000214';
const ANNE = 'Ayşe';
const ADRES = 'Atatürk Cad. No:12 D:3 Kadıköy';
const ISYERI_ADRES = 'Sanayi Mahallesi Organize Sanayi Bölgesi 5. Cadde No:99';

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
pencere.alert = () => {};
pencere.confirm = () => true;
if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const Y = ISG.yetki;
const D = ISG.depo;

/* ---------- 1) piiMaskele biçim ve fail-safe ---------- */
ok(typeof ISG.piiMaskele === 'function', '1) ISG.piiMaskele tanımlı');
ok(ISG.piiMaskele('tc', TC) === '100******46', '1) T.C. kimlik no ilk 3 + son 2 görünür',
  ISG.piiMaskele('tc', TC));
ok(ISG.piiMaskele('tc', '100 000 001 46') === '100******46',
  '1) boşluklu T.C. girişi de maskelenir', ISG.piiMaskele('tc', '100 000 001 46'));
ok(ISG.piiMaskele('tc', TC).indexOf('0000000014') === -1,
  '1) ham gövde maskede yok');
ok(ISG.piiMaskele('anneAdi', ANNE) === 'A****', '1) anne adı ilk harf + maske',
  ISG.piiMaskele('anneAdi', ANNE));
ok(ISG.piiMaskele('anneAdi', ANNE).indexOf('şe') === -1, '1) anne adının kalanı sızmaz');
ok(ISG.piiMaskele('adres', ADRES) === '****', '1) adres sabit maske', ISG.piiMaskele('adres', ADRES));
ok(!/Atatürk|Cad\.|No:|Kadıköy/.test(ISG.piiMaskele('adres', ADRES)),
  '1) adresin sokak/kapı/daire/ilçe bilgisi sızmaz');

ok(ISG.piiMaskele('tc', '') === '' && ISG.piiMaskele('tc', null) === '' &&
  ISG.piiMaskele('tc', undefined) === '', '1) boş/null/undefined TC → boş metin');
ok(ISG.piiMaskele('tc', '12') === '*****', '1) kısa TC (2 hane) → sabit maske (ham değer dönmez)',
  ISG.piiMaskele('tc', '12'));
ok(ISG.piiMaskele('tc', 'abc') === '****', '1) rakamsız TC → sabit maske');
ok(ISG.piiMaskele('anneAdi', '') === '' && ISG.piiMaskele('anneAdi', null) === '' &&
  ISG.piiMaskele('adres', '') === '' && ISG.piiMaskele('adres', undefined) === '',
  '1) anne adı/adres boş/null/undefined → boş metin');
ok(ISG.piiMaskele('bilinmeyen', 'gizli') === '****', '1) tanınmayan tür fail-safe maskelenir');
ok(ISG.piiMaskele(undefined, 'gizli') === '****', '1) tür verilmezse fail-safe maskelenir');
ok(ISG.piiMaskele('tc', 10000000146) === '100******46', '1) sayısal TC girişi çökmez',
  ISG.piiMaskele('tc', 10000000146));

/* ---------- 2) piiGoster varsayılan maskeli ---------- */
ok(ISG.piiGoster('tc', TC) === '100******46', '2) piiGoster varsayılan MASKELİ');
ok(ISG.piiGoster('tc', TC, {}) === '100******46', '2) boş seçenek nesnesi maskeli');
ok(ISG.piiGoster('tc', TC, { tam: false }) === '100******46', '2) tam:false maskeli');
ok(ISG.piiGoster('tc', TC, { tam: 'evet' }) === '100******46',
  '2) tam yalnız boolean true kabul edilir');
ok(ISG.piiGoster('tc', TC, { tam: true }) === TC, '2) tam:true açık değeri döndürür');
ok(ISG.piiGoster('adres', ADRES, { tam: true }) === ADRES,
  '2) tam:true adresin açık değerini döndürür');

/* ---------- 3) tcGoster geriye dönük uyum ---------- */
const baslangic = ISG.BOS_VERI();
baslangic.anaHat = 'p0b3-test';
baslangic.ayarlar.kurum = 'Test OSGB';
baslangic.kurumlar = [{ id: 'kr-1', ad: 'Test OSGB' }];
baslangic.isyerleri = [{
  id: 'iy-1', ad: 'Sentetik İşyeri', kurumId: 'kr-1', tehlikeSinifi: 'Az Tehlikeli',
  adres: ISYERI_ADRES, aktiv: true
}];
baslangic.personel = [
  { id: 'p-1', isyeriId: 'iy-1', sicil: 'S-1', adSoyad: 'Sentetik Kişi', tc: TC,
    meslek: 'Operatör', departman: 'Üretim', durum: 'aktif' },
  { id: 'p-2', isyeriId: 'iy-1', sicil: 'S-2', adSoyad: 'Eski Kayıt Kişi', tc: '',
    meslek: 'Tekniker', departman: 'Bakım', durum: 'aktif' }
];
baslangic.kullanicilar = [
  { id: 'u-yon', adSoyad: 'Test Yönetici', eposta: 'yonetici@test.local', sifre: '1234',
    rol: 'yonetici', kurumId: 'kr-1', isyerleri: ['iy-1'], tumIsyerleri: true, aktif: true },
  { id: 'u-gor', adSoyad: 'Test Görüntüleyici', eposta: 'gor@test.local', sifre: '1234',
    rol: 'goruntuleyici', kurumId: 'kr-1', isyerleri: ['iy-1'], tumIsyerleri: false, aktif: true }
];
baslangic.denetim = [];
/* geriYukle() veriTamamla'dan geçmez; gerçek açılış yolunu (yukle) sınamak
   için şema tamamlama buradan çalıştırılır. */
ISG.depo.yukle(JSON.parse(JSON.stringify(baslangic)));

if (Y.oturum()) { Y.oturumKapat(); }
ok(ISG.tcGoster(TC) === '100******46', '3) oturumsuz tcGoster maskeli', ISG.tcGoster(TC));
Y.oturumAc(D.kullaniciBul('u-gor'));
ok(ISG.tcGoster(TC) === '100******46', '3) görüntüleyici tcGoster maskeli', ISG.tcGoster(TC));
Y.oturumKapat();
Y.oturumAc(D.kullaniciBul('u-yon'));
ok(ISG.tcGoster(TC) === TC, '3) yönetici tcGoster tam değeri korur (geriye dönük uyum)');
/* Olay dinleyicileri giriş sonrasında bağlanır (baslat() giriş ekranında durur). */
ISG.uygulama.girisSonrasi();

/* ---------- 4) Yeni isteğe bağlı alanlar ve işyeri adresi ---------- */
const veri = D.al();
const eskiKisi = veri.personel.filter((k) => k.id === 'p-2')[0];
ok(!!eskiKisi && eskiKisi.anneAdi === '' && eskiKisi.adres === '',
  '4) eski personel kaydı anneAdi/adres alanlarını boş metinle tamamlar');
const yeniKisi = veri.personel.filter((k) => k.id === 'p-1')[0];
ok(!!yeniKisi && yeniKisi.anneAdi === '' && yeniKisi.adres === '',
  '4) alanı olmayan kayıt sessizce tamamlanır');
const isyeri = ISG.isyeriBul(veri, 'iy-1');
ok(!!isyeri && isyeri.adres === ISYERI_ADRES,
  '4) işyeri adres alanı bozulmaz (kişisel adresle karışmaz)',
  isyeri ? isyeri.adres : 'işyeri yok');

/* Kayıtlı kişisel alanlar korunur (kayıt güncellemesi sessizce silmez). */
const kisiselKayit = JSON.parse(JSON.stringify(veri));
kisiselKayit.personel[0].anneAdi = ANNE;
kisiselKayit.personel[0].adres = ADRES;
D.yukle(kisiselKayit);
const korunan = D.al().personel.filter((k) => k.id === 'p-1')[0];
ok(korunan.anneAdi === ANNE && korunan.adres === ADRES,
  '4) yüklenen kişisel alanlar korunur');
ok(korunan.tc === TC, '4) ham TC depoda saklanmaya devam eder (kayıt bozulmaz)');
D.yukle(JSON.parse(JSON.stringify(baslangic)));
if (Y.oturum()) { Y.oturumKapat(); }
Y.oturumAc(D.kullaniciBul('u-yon'));

/* ---------- 5) Toplu personel önizleme ve metinleri ---------- */
const satirlar = [
  ['Sicil No', 'Ad Soyad', 'T.C. Kimlik No'],
  ['S-3', 'Yeni Kişi', TC],
  ['S-4', 'Yeni Kişi İki', TC],
  ['S-5', 'Bozuk TC', '10000abc146']
];
const analiz = ISG.personelToplu.analizEt(satirlar, {
  mevcut: [],
  digerIsyerleri: [{ id: 'p-x', isyeriId: 'iy-2', adSoyad: 'Başka İşyeri Kişisi', sicil: 'S-9', tc: TC }]
});
const analizMetni = [analiz.hata]
  .concat(analiz.uyarilar || [])
  .concat(analiz.satirlar.flatMap((s) => (s.nedenler || []).concat(s.uyarilar || [])))
  .join(' | ');
ok(analizMetni.indexOf(TC) === -1, '5) analiz mesajlarında ham TC yok');
ok(analizMetni.indexOf('100******46') !== -1, '5) analiz mesajlarında maskeli TC var');
ok(analizMetni.indexOf('10000abc146') === -1, '5) okunamayan TC ham metni uyarıya yazılmaz');
ok(analiz.satirlar.some((s) => (s.uyarilar || []).some((u) => /başka bir iş yerinde/.test(u))),
  '5) başka işyeri uyarısı üretildi');
ok(analiz.satirlar.some((s) => /aynı T\.C\. Kimlik No/.test((s.nedenler || []).join(' '))),
  '5) dosya içi mükerrer nedeni üretildi');

/* Uygulama toplu önizleme ekranı: ham TC görünmez. */
ISG.uygulama.personelTopluOnizle(satirlar, 'sentetik-toplu.xlsx', 'iy-1');
const onizleme = pencere.document.getElementById('personelTopluOnizleme');
const onizlemeMetni = onizleme ? onizleme.textContent : '';
ok(onizlemeMetni.length > 0, '5) toplu önizleme çizildi');
ok(onizlemeMetni.indexOf(TC) === -1, '5) önizleme ekranında ham TC yok');
ok(/100\*\*\*\*\*\*46/.test(onizlemeMetni), '5) önizleme maskeli TC gösterir');

/* ---------- 6) Onay kuyruğu fark tablosu ---------- */
const talepPersonel = {
  id: 't-1', isyeriId: 'iy-1', modul: 'personel', kayitId: 'p-1', islemTuru: 'guncelle',
  etiket: 'Personel', ozet: 'Personel: Sentetik Kişi', durum: 'bekliyor',
  kullaniciAd: 'Gönderen Kişi', olusturma: new Date().toISOString(),
  eskiKayit: {
    id: 'p-1', adSoyad: 'Sentetik Kişi', tc: TC, anneAdi: ANNE, adres: ADRES, meslek: 'Operatör'
  },
  yeniKayit: {
    id: 'p-1', adSoyad: 'Sentetik Kişi', tc: TC2, anneAdi: 'Fatma',
    adres: 'Cumhuriyet Cad. No:5 D:1 Beşiktaş', meslek: 'Tekniker'
  }
};
const talepIsyeri = {
  id: 't-2', isyeriId: 'iy-1', modul: 'isyerleri', kayitId: 'iy-1', islemTuru: 'guncelle',
  etiket: 'İşyeri', ozet: 'İşyeri: Sentetik İşyeri', durum: 'bekliyor',
  kullaniciAd: 'Gönderen Kişi', olusturma: new Date().toISOString(),
  eskiKayit: { id: 'iy-1', ad: 'Sentetik İşyeri', adres: ISYERI_ADRES },
  yeniKayit: { id: 'iy-1', ad: 'Sentetik İşyeri', adres: ISYERI_ADRES + ' Kat:2' }
};
D.al().talepler = [talepPersonel, talepIsyeri];
let onayHtml = '';
try { onayHtml = ISG.sayfalar.onaylar(); } catch (hata) { onayHtml = 'HATA: ' + hata.message; }
ok(onayHtml.indexOf(TC) === -1 && onayHtml.indexOf(TC2) === -1,
  '6) onay kuyruğunda ham TC yok');
ok(onayHtml.indexOf(ANNE) === -1 && onayHtml.indexOf('Fatma') === -1,
  '6) onay kuyruğunda ham anne adı yok');
ok(onayHtml.indexOf('Atatürk Cad') === -1 && onayHtml.indexOf('Cumhuriyet Cad') === -1,
  '6) onay kuyruğunda kişisel adres yok');
ok(onayHtml.indexOf('100******46') !== -1 && onayHtml.indexOf('100******14') !== -1,
  '6) onay kuyruğu maskeli TC gösterir (eski/yeni)');
ok(onayHtml.indexOf('A****') !== -1 && onayHtml.indexOf('F****') !== -1,
  '6) onay kuyruğu maskeli anne adı gösterir');
ok(onayHtml.indexOf(ISYERI_ADRES) !== -1,
  '6) işyeri kaydının kurum adresi maskelenmez (iş bilgisi)');
D.al().talepler = [];

/* ---------- 6b) P0-B.5: adres fail-closed + iç içe PII ---------- */
const YENI_ADRES = 'Cumhuriyet Cad. No:5 D:1 Beşiktaş';
const talepBilinmeyen = {
  id: 't-3', isyeriId: 'iy-1', modul: 'panel', kayitId: 'k-1', islemTuru: 'guncelle',
  etiket: 'Kayıt', ozet: 'Kayıt: Bilinmeyen modül', durum: 'bekliyor',
  kullaniciAd: 'Gönderen Kişi', olusturma: new Date().toISOString(),
  eskiKayit: { id: 'k-1', ad: 'Eski Ad', adres: ADRES },
  yeniKayit: { id: 'k-1', ad: 'Yeni Ad', adres: YENI_ADRES }
};
const talepIcIce = {
  id: 't-4', isyeriId: 'iy-1', modul: 'personel', kayitId: 'p-9', islemTuru: 'guncelle',
  etiket: 'Personel', ozet: 'Personel: İç içe', durum: 'bekliyor',
  kullaniciAd: 'Gönderen Kişi', olusturma: new Date().toISOString(),
  eskiKayit: { id: 'p-9', adSoyad: 'İç İçe Kişi', ekBilgi: { tc: TC, adres: ADRES, not: 'eski' } },
  yeniKayit: { id: 'p-9', adSoyad: 'İç İçe Kişi', ekBilgi: { tc: TC2, adres: YENI_ADRES, not: 'yeni' } }
};
D.al().talepler = [talepBilinmeyen, talepIcIce];
let onayHtml2 = '';
try { onayHtml2 = ISG.sayfalar.onaylar(); } catch (hata) { onayHtml2 = 'HATA: ' + hata.message; }
ok(onayHtml2.indexOf(ADRES) === -1 && onayHtml2.indexOf(YENI_ADRES) === -1,
  '6b) modülü tanınmayan kayıtta adres de maskelenir (fail-closed)');
ok(onayHtml2.indexOf('****') !== -1, '6b) fail-closed adres maskesi tabloda görünür');
ok(onayHtml2.indexOf(TC) === -1 && onayHtml2.indexOf(TC2) === -1,
  '6b) iç içe nesnedeki TC ham görünmez');
ok(onayHtml2.indexOf('100******46') !== -1, '6b) iç içe nesnedeki TC maskeli görünür');
D.al().talepler = [];

/* ---------- 7) Denetim izi ---------- */
D.denetimEkle({
  tur: 'yazma', islem: 'personelKaydet', kullaniciAd: 'Test Yönetici',
  ozet: 'Kişisel alan güncellendi', tc: TC, anneAdi: ANNE, adres: ADRES
});
const iz = D.al().denetim[0];
ok(iz.tc === undefined && iz.anneAdi === undefined && iz.adres === undefined,
  '7) denetim kaydında ham alanlar saklanmaz');
ok(iz.tcMaskeli === '100******46' && iz.anneAdiMaskeli === 'A****' && iz.adresMaskeli === '****',
  '7) denetim kaydı yalnız maskeli özet taşır', JSON.stringify(iz));
ok(JSON.stringify(D.al().denetim).indexOf(TC) === -1, '7) denetim izinde ham TC yok');
ok(JSON.stringify(D.al().denetim).indexOf(ADRES) === -1, '7) denetim izinde ham adres yok');

/* ---------- 7b) P0-B.5: iç içe ve döngüsel denetim kaydı ---------- */
const eskiKayit = { tc: TC, adres: ADRES };
D.denetimEkle({
  tur: 'talep', islem: 'personelKaydet', modul: 'personel', ozet: 'İç içe kayıt',
  eskiKayit: eskiKayit,
  liste: [{ anneAdi: ANNE, adres: ADRES }]
});
const icIce = D.al().denetim[0];
const tumDenetim = JSON.stringify(D.al().denetim);
ok(tumDenetim.indexOf(TC) === -1 && tumDenetim.indexOf(ADRES) === -1 && tumDenetim.indexOf(ANNE) === -1,
  '7b) iç içe nesne/dizideki ham PII denetim izine yazılmaz');
ok(!!icIce.eskiKayit && icIce.eskiKayit.tc === undefined && icIce.eskiKayit.adres === undefined &&
  icIce.eskiKayit.tcMaskeli === '100******46' && icIce.eskiKayit.adresMaskeli === '****',
  '7b) iç içe alanlar maskeli özete çevrilir', JSON.stringify(icIce.eskiKayit));
ok(!!icIce.liste && !!icIce.liste[0] && icIce.liste[0].anneAdi === undefined &&
  icIce.liste[0].anneAdiMaskeli === 'A****',
  '7b) dizi içindeki PII de maskelenir', JSON.stringify(icIce.liste));
ok(icIce.tur === 'talep' && icIce.islem === 'personelKaydet' && icIce.modul === 'personel' &&
  icIce.ozet === 'İç içe kayıt', '7b) iz alanlarına (tur/islem/modul/ozet) dokunulmaz');
ok(eskiKayit.tc === TC, '7b) çağıranın kayıt nesnesi değiştirilmez');

const dongu = { islem: 'dongu', ozet: 'döngü' };
dongu.kendisi = dongu;
let donguHata = '';
try { D.denetimEkle(dongu); } catch (hata) { donguHata = hata.message; }
const donguKaydi = D.al().denetim[0];
ok(donguHata === '' && donguKaydi.kendisi === '****',
  '7b) döngüsel kayıt çökmeden maskelenir', donguHata || JSON.stringify(donguKaydi).slice(0, 120));
ok(JSON.stringify(D.al().denetim).indexOf(TC) === -1, '7b) ek kayıtlardan sonra da izde ham TC yok');

/* ---------- 8) Excel dışa aktarma (varsayılan maskeli) ---------- */
const gorunum = pencere.document.getElementById('gorunum');
let yakalanan = null;
const asilIndir = ISG.excel.indir;
ISG.excel.indir = function (ad, sayfalar) { yakalanan = { ad: ad, sayfalar: sayfalar }; };
try {
  gorunum.innerHTML = ISG.sayfalar.personel();
  const dugme = gorunum.querySelector('[data-islem="personel-csv"]');
  ok(!!dugme, '8) personel XLSX indirme düğmesi bulundu');
  if (dugme) { dugme.click(); }
} catch (hata) {
  ok(false, '8) dışa aktarma tetiklenebildi', hata.message);
}
ISG.excel.indir = asilIndir;
ok(!!yakalanan && !!yakalanan.sayfalar && yakalanan.sayfalar.length > 0,
  '8) XLSX indirme çağrısı yakalandı');
const hucreler = yakalanan ? JSON.stringify(yakalanan.sayfalar.map((s) => s.satirlar)) : '';
ok(hucreler.indexOf(TC) === -1, '8) varsayılan XLSX dışa aktarmasında ham TC yok');
ok(hucreler.indexOf('100******46') !== -1, '8) dışa aktarma maskeli TC yazar');
ok(hucreler.indexOf('Sentetik İşyeri') !== -1, '8) dışa aktarma diğer sütunları bozmaz');

console.log('\nP0-B.3 PII maskeleme testi: ' + gecen + ' PASS, ' + kalan + ' FAIL');
pencere.close();
process.exit(process.exitCode || 0);
