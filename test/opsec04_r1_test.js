/* ISG Takip Merkezi — OP-SEC-04 / F2-10 R-1 regresyon testi.

   Kapatilan davranis (assets/js/yetki.js — talepKaydet → talepUygula →
   orijinal[eylem.ad] zinciri):
     R-1  Onay kuyruğuna YAZILAN eylem adı doğrulanmamış bir anahtardı. Kuyruğa
          konulabilen her ad (yönetici işlemleri, şifre değiştirme, sağlık
          verisi yazan fonksiyonlar, kuyruğun kendisi, depo geneli
          kaydet/sifirla, prototip zinciri adları) onay ekranından
          tetiklenebiliyordu.
   Düzeltme üç kapıdır:
       1) talepKaydet (yazım anı): ad beyaz listede değilse talep açılmaz;
          argümanlar dizi değilse reddedilir; etiket/özet/modül/kayıt kimliği
          istemciden alınmaz, yardımcılardan türetilir.
       2) talepUygula (uygulama anı): ad beyaz listede değilse ve eylem
          argümanlarından çözülen hedef işyeri talep kaydındaki işyeriyle
          aynı değilse eylem çalıştırılmaz; `D[ad]` yedeği kaldırıldı.
       3) Kuyrukta kalmış eski/bozuk kayıtlar fail-closed davranır: onaylanamaz,
          ret serbesttir (kuyruk tıkanmaz).

   Uretimin kendi modulleri (index.html + assets/js/*.js) jsdom icinde yuklenir;
   test icin uretim kodu degistirilmez. Yalnizca sentetik veri kullanilir;
   gercek kisi, isyeri, personel veya saglik verisi yoktur. Ag kapalidir.

   Calistirma: node test/opsec04_r1_test.js */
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
pencere.matchMedia = pencere.matchMedia || (function (sorgu) {
  return {
    matches: false, media: sorgu, onchange: null,
    addEventListener: function () {}, removeEventListener: function () {},
    addListener: function () {}, removeListener: function () {},
    dispatchEvent: function () { return false; }
  };
});

pencere.scrollTo = () => {};
pencere.HTMLElement.prototype.scrollIntoView = () => {};
pencere.alert = () => {};
pencere.confirm = () => true;
pencere.fetch = () => Promise.reject(new TypeError('test: ag kapali'));
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const D = ISG.depo;
const Y = ISG.yetki;
const KASALAR = ['isgtakip.saglik.kasa', 'isgtakip.saglik.anahtar'];
/* ---------- Sentetik kurulum ----------
   Iki kurum, iki isyeri, dokuz hesap; gercek kisi/kurum adi kullanilmaz.
     a1 (k1): gorevlendirilmis ua (A, erisimli, onay yetkilisi) + ub (B, erisimli,
       talep acar). u-sis: sistem yoneticisi. u-yon: sinirli yonetici (a1).
       u-gor: goruntuleyici. u-osgb: OSGB Muduru (k1).
     b1 (k2): gorevlendirilmis ua3 (A, veri erisimi YOK) + ua2 (A, onaylayici);
       ub2 (B) talep acar. */
const hesap = (id, rol, ek) => Object.assign({
  id: id, adSoyad: 'Sentetik ' + id, eposta: id + '@test.local', sifre: 'p1', rol: rol,
  uzmanSinifi: '', kurumId: '', isyerleri: [], tumIsyerleri: false, aktif: true, ilkKurulum: false
}, ek || {});

function fikstur() {
  const v = ISG.BOS_VERI();
  v.kurumlar = [{ id: 'k1', ad: 'Kurum 1' }, { id: 'k2', ad: 'Kurum 2' }];
  v.ayarlar.onayModeli = '';
  v.isyerleri = [
    { id: 'a1', ad: 'Sentetik A1', kurumId: 'k1', tehlikeSinifi: 'cokTehlikeli', calisanSayisi: 30,
      onayYetkilisiId: '', uzmanGorevlendirmeleri: [{ kullaniciId: 'ua', aktif: true }, { kullaniciId: 'ub', aktif: true }] },
    { id: 'b1', ad: 'Sentetik B1', kurumId: 'k2', tehlikeSinifi: 'cokTehlikeli', calisanSayisi: 25,
      onayYetkilisiId: '', uzmanGorevlendirmeleri: [{ kullaniciId: 'ua3', aktif: true }, { kullaniciId: 'ua2', aktif: true }] }
  ];
  v.kullanicilar = [
    hesap('ua', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('ub', 'yetkili', { uzmanSinifi: 'B', kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('ua2', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k2', isyerleri: ['b1'] }),
    hesap('ub2', 'yetkili', { uzmanSinifi: 'B', kurumId: 'k2', isyerleri: ['b1'] }),
    hesap('ua3', 'yetkili', { uzmanSinifi: 'A', kurumId: 'k2', isyerleri: [] }),
    hesap('u-yon', 'yonetici', { kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('u-sis', 'sistemYoneticisi', {}),
    hesap('u-gor', 'goruntuleyici', { kurumId: 'k1', isyerleri: ['a1'] }),
    hesap('u-osgb', 'osgbMuduru', { kurumId: 'k1', isyerleri: [] })
  ];
  v.personel = [
    { id: 'p-a1', isyeriId: 'a1', adSoyad: 'Sentetik Personel A1', sicil: 'S-1', durum: 'aktif' },
    { id: 'p-b1', isyeriId: 'b1', adSoyad: 'Sentetik Personel B1', sicil: 'S-2', durum: 'aktif' },
    { id: 'p-a2', isyeriId: 'a1', adSoyad: 'Sentetik Personel A2', sicil: 'S-3', durum: 'aktif' }
  ];
  v.dosyalar = [
    { id: 'd-a1', isyeriId: 'a1', ad: 'Sentetik Dosya A1', durum: 'incelenmedi' }
  ];
  v.talepler = [];
  v.denetim = [];
  return v;
}
function yukle() { D.yukle(JSON.parse(JSON.stringify(fikstur()))); D.kaydet(); }
function oturum(kullaniciId) {
  Y.oturumKapat();
  if (kullaniciId) { Y.oturumAc(D.kullaniciBul(kullaniciId)); }
}
function talepDurumu(id) {
  const t = D.talepBul(id);
  return t ? t.durum : 'yok';
}
function personel(adSoyad) {
  return (D.al().personel || []).filter((p) => p.adSoyad === adSoyad)[0] || null;
}
function isyeriSayisi() { return (D.al().isyerleri || []).length; }
function kullaniciSayisi() { return (D.al().kullanicilar || []).length; }
function talepSayisi() { return (D.al().talepler || []).length; }
function depoImzasi() { return JSON.stringify(D.al()); }
function kasaImzasi() {
  return JSON.stringify(KASALAR.map((k) => pencere.localStorage.getItem(k)));
}
/* Bozuk/eski veri simulasyonu: talep API'si beyaz liste disi eylem ADI ile
   talep OLUSTURMAZ (dogru davranis). "Bu kayit zaten kuyrukta olsaydi ne
   olurdu" sorusunu sinamak icin depoya dogrudan yazim kullanilir. */
function hamTalep(kayit) {
  const veri = D.al();
  kayit.id = kayit.id || ISG.yeniId('tp');
  kayit.olusturma = kayit.olusturma || new Date().toISOString();
  kayit.durum = kayit.durum || 'bekliyor';
  veri.talepler = veri.talepler || [];
  veri.talepler.push(kayit);
  D.kaydet();
  return kayit;
}
/* Beyaz liste sozlesmesi (test sabiti — uretim kodu bu listeden turetilir):
   YAZMA_ISLEMLERI'nin 32 adi. Genisleme once oraya eklenir. */
const BEKLENEN_BEYAZ = [
  'personelKaydet', 'personelSil', 'personelTemizle', 'personelTopluEkle',
  'egitimKaydet', 'egitimSil', 'riskKaydet', 'riskSil', 'olayKaydet', 'olaySil',
  'dosyaKaydet', 'dosyaSil', 'dosyaDurumToplu', 'listeUygula', 'listeGeriAl',
  'belgeKaydet', 'belgeSil', 'planKaydet', 'planSil', 'planDurumDegistir',
  'planTopluEkle', 'planTopluSil', 'planSablonUygula', 'tespitKaydet', 'tespitSil', 'tespitDurumDegistir',
  'riskEkipKaydet', 'acilPlanKaydet', 'riskEkipUyeEkle', 'riskEkipUyeSil',
  'acilEkipEkle', 'acilEkipSil'
];
/* Yonetici islemleri, sifre, saglik, kuyruk yonetimi, denetim, depo geneli ve
   prototip zincirinden kalitilan adlar: kuyruga KONULAMAZ (plan §7.3). */
const YASAK_ADLAR = [
  'isyeriKaydet', 'isyeriSil', 'kullaniciKaydet', 'kullaniciSil', 'kurumKaydet',
  'kurumSil', 'ayarKaydet', 'iceAktar', 'sifirla',
  'sifreGuncelle', 'ilkSifreBelirle', 'kullaniciGirisIsaretle',
  'talepKaydet', 'talepKarar', 'talepDurum', 'talepSil',
  'denetimEkle', 'denetimTemizle',
  'kaydet', 'yukle', 'geriYukle', 'damgala', 'birlestir', 'al', 'gorunum', 'disariAktar',
  'ekKaydet', 'ekSil', 'acilPlanOtomatikOlustur',
  'constructor', 'toString', 'hasOwnProperty', 'valueOf', '__proto__'
];
/* Yazim ani kapisi: oturum('ub') — B sinifi uzman, a1'de dogrudan yazamaz,
   degisiklikleri talebe donusur. Kayit her seyiyle istemciden gelir. */
function talepDene(eylem, ek) {
  const kayit = Object.assign({
    kullaniciId: 'ub', isyeriId: 'a1', etiket: 'sahte', ozet: 'sahte',
    modul: 'sahte', sayfa: 'sahte', eylem: eylem
  }, ek || {});
  return hataMetni(() => D.talepKaydet(kayit));
}
function yazim() { yukle(); oturum('ub'); }
/* Kapsam suzgecinden bagimsiz ham depo: onay sonrasi gercek yazimi dogrulamak
   icin oturumdaki gorunume degil, kalici kayda bakilir. */
function hamVeri() {
  try { return JSON.parse(pencere.localStorage.getItem('isgtakip.v4') || 'null'); }
  catch (hata) { return null; }
}
function hamTalepBul(id) {
  const v = hamVeri();
  return ((v && v.talepler) || []).filter((t) => t.id === id)[0] || null;
}
function hamPersonel(adSoyad) {
  const v = hamVeri();
  return ((v && v.personel) || []).filter((p) => p.adSoyad === adSoyad)[0] || null;
}
function hamIsyeriSayisi() {
  const v = hamVeri();
  return ((v && v.isyerleri) || []).length;
}
yukle();

/* ============================================================
   T-01..T-16 — YAZIM ANI KAPISI (D.talepKaydet)
   ============================================================ */
console.log('--- T-01..T-16 yazim ani kapisi ---');
ok(hamVeri() !== null, 'T-00 altyapi: ham depo okunabiliyor');

/* T-01: beyaz listedeki eylem kuyruga girer; tanitici alanlar istemciden
   ALINMAZ, yardimcilardan turetilir. */
yazim();
const t01Hata = talepDene({ ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'R1 T01', sicil: 'R1', durum: 'aktif' }] });
const t01 = (D.al().talepler || [])[0] || {};
ok(t01Hata === '', 'T-01 beyaz listedeki eylem kuyruga girer', t01Hata);
ok(t01.durum === 'bekliyor' && t01.eylem && t01.eylem.ad === 'personelKaydet', 'T-01 talep bekliyor ve eylem adi korunur');
ok(t01.etiket === 'Personel kaydı', 'T-01 etiket istemciden degil ETIKETLERden gelir', t01.etiket);
ok(t01.ozet === 'Personel kaydı: R1 T01', 'T-01 ozet eylem adi ve argumandan turetilir', t01.ozet);
ok(t01.modul === 'personel' && t01.sayfa === 'personel', 'T-01 modul/sayfa SAYFA_ESLEMEdan gelir', t01.modul + '/' + t01.sayfa);
ok(t01.kayitId === '' && t01.islemTuru === 'ekle', 'T-01 kayit kimligi ve islem turu turetilir', t01.kayitId + '/' + t01.islemTuru);
ok(t01.kayitTur === 'kayit', 'T-01 kayitTur turetilir', t01.kayitTur);
ok(t01.kullaniciId === 'ub' && t01.isyeriId === 'a1', 'T-01 sahip ve isyeri oturumdan yazilir');
ok(hamPersonel('R1 T01') === null, 'T-01 talep acmak kaydi YAZMAZ');

/* T-02..T-04: ad dogrulanmamis anahtar olamaz. */
yazim();
const once02 = talepSayisi();
const h02 = talepDene({ ad: 'boyleBirEylemYok', args: [] });
ok(/onay talebine konulamaz/.test(h02), 'T-02 bilinmeyen eylem adi reddedilir', h02);
ok(talepSayisi() === once02, 'T-02 reddedilen cagri kuyruga kayit yazmaz');

yazim();
const h03 = talepDene({ ad: 'sifirla', args: [] });
ok(/onay talebine konulamaz/.test(h03) && hamIsyeriSayisi() === 2, 'T-03 depoyu sifirlayan eylem kuyruga konulamaz', h03);

yazim();
const onceKullanici = kullaniciSayisi();
const h04 = talepDene({ ad: 'kullaniciKaydet', args: [{ id: 'x', adSoyad: 'Sahte Yonetici', rol: 'sistemYoneticisi' }] });
ok(/onay talebine konulamaz/.test(h04) && kullaniciSayisi() === onceKullanici, 'T-04 yonetici islemi kuyruga konulamaz', h04);

yazim();
const sifreOnce = (D.kullaniciBul('u-sis') || {}).sifre;
const h05 = talepDene({ ad: 'sifreGuncelle', args: ['u-sis', 'yeni-sifre'] });
const sifreSonra = (D.kullaniciBul('u-sis') || {}).sifre;
ok(/onay talebine konulamaz/.test(h05) && sifreSonra === sifreOnce, 'T-05 sifre degistirme kuyruga konulamaz', h05);

/* T-06: saglik verisi kuyruk uzerinden yazilamaz; sifreli kasa degismez. */
const SAGLIK_ADLARI = Object.keys(D).filter((ad) => /^saglik/i.test(ad));
ok(SAGLIK_ADLARI.length > 0, 'T-06 altyapi: saglik islemleri depoda bulunuyor', SAGLIK_ADLARI.length);
yazim();
const kasaOnce = kasaImzasi();
const saglikHatalari = SAGLIK_ADLARI.map((ad) => talepDene({ ad: ad, args: [] }));
ok(saglikHatalari.every((h) => /onay talebine konulamaz/.test(h)),
  'T-06 tum saglik islemleri kuyruga konulamaz', saglikHatalari.filter((h) => !/onay talebine konulamaz/.test(h)).join(' | '));
ok(kasaImzasi() === kasaOnce, 'T-06 saglik kasasi degismedi');

/* T-07: kuyruk yonetimi kuyruga konulamaz (onay sureci kendi kendini cagirmaz). */
yazim();
const KUYRUK_ADLARI = ['talepKaydet', 'talepKarar', 'talepDurum', 'talepSil', 'talepOnayla', 'talepReddet'];
const kuyrukHatalari = KUYRUK_ADLARI.map((ad) => talepDene({ ad: ad, args: [] }));
ok(kuyrukHatalari.every((h) => /onay talebine konulamaz/.test(h)),
  'T-07 kuyruk yonetimi islemleri kuyruga konulamaz', kuyrukHatalari.join(' | '));
ok(talepSayisi() === 0, 'T-07 kuyruk temiz kaldi');

/* T-08: denetim kaydi kuyruk uzerinden temizlenemez. */
yazim();
const denetimOnce = (D.al().denetim || []).length;
const h08a = talepDene({ ad: 'denetimEkle', args: [{ tur: 'sahte', islem: 'sahte' }] });
const h08b = talepDene({ ad: 'denetimTemizle', args: [] });
ok(/onay talebine konulamaz/.test(h08a) && /onay talebine konulamaz/.test(h08b),
  'T-08 denetim islemleri kuyruga konulamaz', h08a + ' | ' + h08b);
ok((D.al().denetim || []).length === denetimOnce, 'T-08 denetim kaydi degismedi');

/* T-09: depo geneli islemler kuyruga konulamaz; depo bayt bayt ayni kalir. */
yazim();
const depoOnce = depoImzasi();
const kasa09 = kasaImzasi();
const DEPO_ADLARI = ['kaydet', 'yukle', 'geriYukle', 'damgala', 'birlestir', 'al', 'gorunum', 'disariAktar'];
const depoHatalari = DEPO_ADLARI.map((ad) => talepDene({ ad: ad, args: [] }));
ok(depoHatalari.every((h) => /onay talebine konulamaz/.test(h)),
  'T-09 depo geneli islemler kuyruga konulamaz', depoHatalari.join(' | '));
ok(depoImzasi() === depoOnce, 'T-09 depo bayt bayt degismedi');
ok(kasaImzasi() === kasa09, 'T-09 sifreli kasa degismedi');

/* T-10: yardimci yazicilar (ek, otomatik acil plan, ilk sifre, giris isareti). */
yazim();
const depo10 = depoImzasi();
const YARDIMCI_ADLARI = ['ekKaydet', 'ekSil', 'acilPlanOtomatikOlustur', 'ilkSifreBelirle', 'kullaniciGirisIsaretle'];
const yardimciHatalari = YARDIMCI_ADLARI.map((ad) => talepDene({ ad: ad, args: [] }));
ok(yardimciHatalari.every((h) => /onay talebine konulamaz/.test(h)),
  'T-10 yardimci yazicilar kuyruga konulamaz', yardimciHatalari.join(' | '));
ok(depoImzasi() === depo10, 'T-10 depo degismedi');

/* T-11: prototip zincirinden kalitilan adlar 'hasOwn' denetimiyle reddedilir
   (yalnizca `ad in D` veya `D[ad]` bakmak yeterli degildir). */
yazim();
const KALITILAN_ADLAR = ['constructor', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf',
  'propertyIsEnumerable', '__proto__', '__defineGetter__'];
const kalitilanHatalari = KALITILAN_ADLAR.map((ad) => talepDene({ ad: ad, args: [] }));
ok(kalitilanHatalari.every((h) => /onay talebine konulamaz/.test(h)),
  'T-11 prototip zinciri adlari kuyruga konulamaz', kalitilanHatalari.join(' | '));
ok(talepSayisi() === 0, 'T-11 kuyruk temiz kaldi');

/* T-12: eylem nesnesi bozuk bicimlerde reddedilir. */
yazim();
const BOZUK_EYLEMLER = [undefined, null, 'personelKaydet', 123, true, ['personelKaydet'],
  { ad: '' }, { ad: null }, { ad: 123 }, { ad: ['personelKaydet'] }, { ad: {} }, { args: [] }];
const bozukHatalari = BOZUK_EYLEMLER.map((eylem) => talepDene(eylem));
ok(bozukHatalari.every((h) => /Talep eylemi geçersiz|onay talebine konulamaz/.test(h)),
  'T-12 bozuk eylem nesneleri reddedilir', bozukHatalari.join(' | '));
ok(talepSayisi() === 0, 'T-12 kuyruk temiz kaldi');

/* T-13: argumanlar dizi degilse reddedilir. */
yazim();
const BOZUK_ARGS = [undefined, null, 'personelKaydet', 5, {}, { 0: 'x' }, true];
const argsHatalari = BOZUK_ARGS.map((args) => talepDene({ ad: 'personelKaydet', args: args }));
ok(argsHatalari.every((h) => /argümanları geçersiz/.test(h)),
  'T-13 dizi olmayan argumanlar reddedilir', argsHatalari.join(' | '));
ok(talepSayisi() === 0, 'T-13 kuyruk temiz kaldi');

/* T-14: istemcinin uydurdugu etiket/ozet/modul/sayfa/islemTuru/kayitId/kayitTur
   ve karar alanlari yok sayilir; tanitici alanlar turetilir. */
yazim();
const h14 = hataMetni(() => D.talepKaydet({
  kullaniciId: 'ub', isyeriId: 'a1',
  etiket: '<b>Sahte onay</b>', ozet: 'Tum veriler silinecek', modul: 'sistem',
  sayfa: 'sistem', islemTuru: 'sil', kayitId: 'p-b1', kayitTur: 'isyeri',
  durum: 'onaylandi', kararVeren: 'u-sis', kararVerenId: 'u-sis',
  kararNotu: 'sahte karar', kararTarihi: '2020-01-01', durumTarihi: '2020-01-01',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'R1 T14', sicil: 'R14', durum: 'aktif' }] }
}));
const t14 = (D.al().talepler || [])[0] || {};
ok(h14 === '', 'T-14 sahte tanitici alanlarla bile talep acilabilir (alanlar ezilir)', h14);
ok(t14.etiket === 'Personel kaydı' && t14.ozet === 'Personel kaydı: R1 T14',
  'T-14 etiket/ozet istemciden ALINMADI', t14.etiket + ' | ' + t14.ozet);
ok(t14.modul === 'personel' && t14.sayfa === 'personel' && t14.modul.indexOf('<') < 0,
  'T-14 modul/sayfa whitelisteden geldi', t14.modul);
ok(t14.islemTuru === 'ekle' && t14.kayitId === '' && t14.kayitTur === 'kayit',
  'T-14 islem turu ve kayit kimligi argumandan turetilip sahte degerler ezildi',
  t14.islemTuru + '/' + t14.kayitId + '/' + t14.kayitTur);
ok(t14.durum === 'bekliyor', 'T-14 durum istemciden atanamaz', t14.durum);
ok(!t14.kararVeren && !t14.kararVerenId && !t14.kararNotu && !t14.kararTarihi,
  'T-14 karar alanlari istemci kaydindan silinir');

/* T-15: sahip ve isyeri oturumdan gelir; baskasi adina talep acilamaz. */
yazim();
const h15a = talepDene({ ad: 'personelKaydet', args: [] }, { kullaniciId: 'ua' });
ok(/kendi hesabınız adına/.test(h15a), 'T-15 baska kullanici adina talep reddedilir', h15a);
const h15b = talepDene({ ad: 'personelKaydet', args: [] }, { isyeriId: 'b1' });
ok(/kapsamınızda değil/.test(h15b), 'T-15 kapsam disi isyeri reddedilir', h15b);
ok(talepSayisi() === 0, 'T-15 kuyruk temiz kaldi');

/* T-16: sozlesme taramasi — depodaki HER islem adi tek tek denenir; yalnizca
   32 yazma islemi kabul edilir, digerleri ad bazinda reddedilir. */
const D_ADLARI = Object.keys(D);
const kabulEdilen = [];
const reddedilen = [];
D_ADLARI.forEach((ad) => {
  yazim();
  const h = talepDene({ ad: ad, args: [] });
  if (/onay talebine konulamaz/.test(h)) { reddedilen.push(ad); } else { kabulEdilen.push(ad); }
});
ok(kabulEdilen.slice().sort().join(',') === BEKLENEN_BEYAZ.slice().sort().join(','),
  'T-16 kabul edilen eylem adlari tam olarak YAZMA_ISLEMLERI (32 ad) olmali',
  'fazla: ' + kabulEdilen.filter((a) => BEKLENEN_BEYAZ.indexOf(a) < 0).join(',') +
  ' | eksik: ' + BEKLENEN_BEYAZ.filter((a) => kabulEdilen.indexOf(a) < 0).join(','));
ok(reddedilen.length === D_ADLARI.length - BEKLENEN_BEYAZ.length,
  'T-16 kalan tum depo islem adlari reddedilir', reddedilen.length + '/' + D_ADLARI.length);
YASAK_ADLAR.forEach((ad) => {
  ok(reddedilen.indexOf(ad) >= 0 || D_ADLARI.indexOf(ad) < 0,
    'T-16 yasak ad reddedilir: ' + ad);
});


/* ============================================================
   T-17..T-35 — ONAY ANI KAPISI (talepOnayla → talepUygula)
   Kuyrukta hazir (eski/bozuk) kayit simulasyonu: eylem adi beyaz
   listede olmayan kayitlar ham depoya yazilir, sonra onay denenir.
   ============================================================ */
console.log('--- T-17..T-35 onay ani kapisi ---');
function onayKur(kayit, onaylayan) {
  yukle();
  hamTalep(kayit);
  oturum(onaylayan || 'ua');
  return kayit.id;
}
function onayHatasi(id, not) {
  return hataMetni(() => Y.talepOnayla(id, not || 'deneme'));
}
function onayla(id) {
  try { return { sonuc: Y.talepOnayla(id, 'onay'), hata: '' }; }
  catch (hata) { return { sonuc: null, hata: (hata && hata.message) || String(hata) }; }
}
/* Oturumdan bagimsiz durum: yetkisiz hesapta D.talepBul kapsam disi
   kalabildigi icin ham depodan okunur. */
function hamDurum(id) {
  const t = hamTalepBul(id);
  return t ? t.durum : 'yok';
}
/* Talep/denetim listeleri haric kalici veri imzasi: eylem uygulanmadiysa
   (geri sarma yalnizca talep kaydina dokunur) bayt bayt ayni kalmali. */
function cekirdekImza() {
  const v = hamVeri() || {};
  return JSON.stringify([v.isyerleri, v.kullanicilar, v.personel, v.dosyalar,
    v.planlar, v.riskEkipleri, v.acilPlanlar, v.egitimler, v.riskler, v.olaylar, v.belgeler, v.tespitler]);
}

/* T-17: beyaz liste disi eylem adi onayda HICBIR SEY yapmaz. */
onayKur({ id: 'tp-r1-1', kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: 'sifirla', args: [] } });
const h17 = onayHatasi('tp-r1-1');
ok(/onay kuyruğuna konulamaz/.test(h17), 'T-17 beyaz liste disi eylem (sifirla) onayda uygulanmaz', h17);
ok(hamDurum('tp-r1-1') === 'bekliyor', 'T-17 basarisiz onay talebi bekliyor durumuna geri sarilir', hamDurum('tp-r1-1'));
ok((D.al().isyerleri || []).length === 2 && (D.al().personel || []).length === 3,
  'T-17 depo degismedi (2 isyeri, 3 personel)', (D.al().isyerleri || []).length + '/' + (D.al().personel || []).length);

/* T-18: yonetici islemi onay kuyrugundan calismaz; sahte hesap olusmaz. */
onayKur({
  id: 'tp-r1-2', kullaniciId: 'ub', isyeriId: 'a1',
  eylem: { ad: 'kullaniciKaydet', args: [{ adSoyad: 'R1 Sahte', eposta: 'sahte@test.local', rol: 'sistemYoneticisi' }] }
});
const h18 = onayHatasi('tp-r1-2');
ok(/onay kuyruğuna konulamaz/.test(h18), 'T-18 kullaniciKaydet onayda uygulanmaz', h18);
ok((D.al().kullanicilar || []).length === 9, 'T-18 kullanici sayisi degismedi', (D.al().kullanicilar || []).length);
ok(D.kullaniciEpostaBul('sahte@test.local') === null, 'T-18 sahte kullanici olusmadi');
ok(hamDurum('tp-r1-2') === 'bekliyor', 'T-18 talep bekliyor kaldi', hamDurum('tp-r1-2'));

/* T-19: sifre degistirme talebi onaylansa bile uygulanmaz. */
onayKur({
  id: 'tp-r1-3', kullaniciId: 'ub', isyeriId: 'a1',
  eylem: { ad: 'sifreGuncelle', args: ['u-yon@test.local', 'EleGecir123'] }
});
const sifre19 = (hamVeri().kullanicilar || []).filter((u) => u.id === 'u-yon')[0] || {};
const h19 = onayHatasi('tp-r1-3');
const sifre19Sonra = ((hamVeri().kullanicilar || []).filter((u) => u.id === 'u-yon')[0] || {}).sifre;
ok(/onay kuyruğuna konulamaz/.test(h19), 'T-19 sifreGuncelle onayda uygulanmaz', h19);
ok(sifre19Sonra === sifre19.sifre && sifre19Sonra !== 'EleGecir123', 'T-19 u-yon sifresi degismedi', sifre19Sonra);
ok(hamDurum('tp-r1-3') === 'bekliyor', 'T-19 talep bekliyor kaldi', hamDurum('tp-r1-3'));

/* T-20: saglik verisi onay uzerinden yazilamaz; sifreli kasa degismez. */
onayKur({
  id: 'tp-r1-4', kullaniciId: 'ub', isyeriId: 'a1',
  eylem: { ad: 'saglikTakipKaydet', args: [{ personelId: 'p-a1', isyeriId: 'a1', tani: 'gizli' }] }
});
const kasa20 = kasaImzasi();
const h20 = onayHatasi('tp-r1-4');
ok(/onay kuyruğuna konulamaz/.test(h20), 'T-20 saglikTakipKaydet onayda uygulanmaz (onaylayici ua)', h20);
ok(kasaImzasi() === kasa20, 'T-20 sifreli saglik kasasi degismedi');
oturum('u-sis');
const h20b = onayHatasi('tp-r1-4');
ok(/onay kuyruğuna konulamaz|onaylama yetkiniz yok/.test(h20b),
  'T-20 sistem yoneticisi onayi da saglik yazimini uygulamaz', h20b);
ok(kasaImzasi() === kasa20, 'T-20 u-sis denemesi sonrasi kasa degismedi');
ok(hamDurum('tp-r1-4') === 'bekliyor', 'T-20 talep bekliyor kaldi', hamDurum('tp-r1-4'));


/* T-21: saglik OKUMASI da onaydan sizmaz (onay yolu yalnizca yazma degil). */
onayKur({ id: 'tp-r1-5', kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: 'saglikTakipListe', args: ['', ''] } });
const h21 = onayHatasi('tp-r1-5');
ok(/onay kuyruğuna konulamaz/.test(h21), 'T-21 saglik okumasi onaydan sizmaz', h21);
ok(hamDurum('tp-r1-5') === 'bekliyor', 'T-21 talep bekliyor kaldi', hamDurum('tp-r1-5'));

/* T-22: kuyruk yonetimi kuyrugun kendisi uzerinden kapatilamaz. */
yukle();
hamTalep({
  id: 'tp-baska', kullaniciId: 'ub', isyeriId: 'a1',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'R1 T22' }] }
});
hamTalep({
  id: 'tp-r1-22', kullaniciId: 'ub', isyeriId: 'a1',
  eylem: { ad: 'talepKarar', args: ['tp-baska', 'onaylandi', 'sahte', '', 'ub'] }
});
oturum('ua');
const h22 = onayHatasi('tp-r1-22');
ok(/onay kuyruğuna konulamaz/.test(h22), 'T-22 talepKarar onayda uygulanmaz', h22);
ok(hamDurum('tp-baska') === 'bekliyor', 'T-22 hedef talep bekliyor kaldi', hamDurum('tp-baska'));
ok(hamPersonel('R1 T22') === null, 'T-22 hedef talep uygulanmadi');

/* T-23: denetim izi kuyruk uzerinden temizlenemez. */
yukle();
hamTalep({ id: 'tp-r1-23', kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: 'denetimTemizle', args: [] } });
oturum('ua');
const denetim23 = (D.al().denetim || []).length;
const h23 = onayHatasi('tp-r1-23');
ok(/onay kuyruğuna konulamaz/.test(h23), 'T-23 denetimTemizle onayda uygulanmaz', h23);
ok((D.al().denetim || []).length === denetim23, 'T-23 denetim kaydi degismedi',
  (D.al().denetim || []).length + '/' + denetim23);

/* T-24: `D[ad]` yedegi kaldirildi — depo geneli `kaydet` onayda cozulmez. */
yukle();
hamTalep({ id: 'tp-r1-24', kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: 'kaydet', args: [] } });
oturum('ua');
const imza24 = cekirdekImza();
const h24 = onayHatasi('tp-r1-24');
ok(/onay kuyruğuna konulamaz/.test(h24), 'T-24 depo geneli kaydet onayda calismaz (D yedegi yok)', h24);
ok(cekirdekImza() === imza24, 'T-24 kalici veri bayt bayt degismedi');

/* T-25: prototip zincirinden kalitilan adlar onayda da calismaz. */
[['constructor', 'tp-r1-25a'], ['toString', 'tp-r1-25b']].forEach((cift) => {
  onayKur({ id: cift[1], kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: cift[0], args: [] } });
  const imza = cekirdekImza();
  const h = onayHatasi(cift[1]);
  ok(/onay kuyruğuna konulamaz/.test(h) && cekirdekImza() === imza,
    'T-25 kalitilan ad onayda calismaz: ' + cift[0], h);
});

/* T-26: hedef isyeri uyusmazligi (S-6) — kaydin gercek isyeri talep
   isyeriyle ayni degilse eylem uygulanmaz, kayit yerinde kalir. */
yukle();
hamTalep({
  id: 'tp-r1-6', kullaniciId: 'ub', isyeriId: 'a1', kayitId: 'p-b1', eskiKayit: null,
  eylem: { ad: 'personelKaydet', args: [{ id: 'p-b1', isyeriId: 'a1', adSoyad: 'Ele Gecirildi' }] }
});
oturum('ua');
const h26 = onayHatasi('tp-r1-6', 'x');
ok(/başka bir işyerine ait|uyuşmuyor/.test(h26), 'T-26 hedef isyeri uyusmazligi (S-6) onayda reddedilir', h26);
const pb1 = ((hamVeri().personel || []).filter((p) => p.id === 'p-b1')[0] || {});
ok(pb1.isyeriId === 'b1' && pb1.adSoyad === 'Sentetik Personel B1',
  'T-26 p-b1 b1 isyerinde ve eski adiyla kaldi', pb1.isyeriId + '/' + pb1.adSoyad);
ok(hamDurum('tp-r1-6') === 'bekliyor', 'T-26 talep bekliyor kaldi', hamDurum('tp-r1-6'));

/* T-27: hedef kayittan cozulur — talep isyeri b1, args[0] isyeri a1. */
yukle();
hamTalep({
  id: 'tp-r1-7', kullaniciId: 'ub', isyeriId: 'b1',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'R1 T27' }] }
});
oturum('ua2');
const personel27 = (hamVeri().personel || []).length;
const h27 = onayHatasi('tp-r1-7', 'x');
ok(/uyuşmuyor/.test(h27), 'T-27 kayittan cozulen hedef talep isyeriyle uyusmazsa onay reddedilir', h27);
ok(hamPersonel('R1 T27') === null && (hamVeri().personel || []).length === personel27,
  'T-27 personel listeleri degismedi');
ok(hamDurum('tp-r1-7') === 'bekliyor', 'T-27 talep bekliyor kaldi', hamDurum('tp-r1-7'));


/* T-28: yetkisiz onaylayici (A-1/A-2 regresyonu) — goruntuleyici, veri
   erisimi olmayan uzman ve baska kurumun uzmani karar veremez. */
yukle();
hamTalep({ id: 'tp-r1-1', kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: 'sifirla', args: [] } });
['u-gor', 'ua3', 'ub2'].forEach((id) => {
  oturum(id);
  const h = onayHatasi('tp-r1-1');
  ok(/onaylama yetkiniz yok/.test(h), 'T-28 yetkisiz onaylayici reddedilir: ' + id, h);
  ok(hamDurum('tp-r1-1') === 'bekliyor', 'T-28 talep bekliyor kaldi: ' + id, hamDurum('tp-r1-1'));
});
/* Talep sahibi (ub) da onaylayamaz; sahip icin ayri mesaj (T-29). */
oturum('ub');
const h28sahip = onayHatasi('tp-r1-1');
ok(/Kendi oluşturduğunuz|onaylama yetkiniz yok/.test(h28sahip),
  'T-28 talep sahibi kendi talebini onaylayamaz', h28sahip);
ok(hamDurum('tp-r1-1') === 'bekliyor', 'T-28 sahip denemesi sonrasi talep bekliyor', hamDurum('tp-r1-1'));

/* T-29: kendi olusturdugu talep onaylanamaz (regresyon). */
yukle();
hamTalep({
  id: 'tp-r1-9', kullaniciId: 'ua', isyeriId: 'a1',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'R1 T29' }] }
});
oturum('ua');
const h29 = onayHatasi('tp-r1-9');
ok(/Kendi oluşturduğunuz/.test(h29), 'T-29 kendi talebini onaylama reddedilir', h29);
ok(hamDurum('tp-r1-9') === 'bekliyor' && hamPersonel('R1 T29') === null,
  'T-29 talep bekliyor kaldi ve kayit yazilmadi', hamDurum('tp-r1-9'));

/* T-30: mesru akislar calismaya devam eder — talep ureten dort yol ve
   onaylari. Hedef dogrulamasi ISYERI_ILK_ARG (metin args[0]) ve
   ISYERI_TOPLU_EYLEMLER yollarinda da gecer; meşru kayitlar reddedilmez. */
yukle();
oturum('ub');
const t30 = {};
t30.personel = D.personelKaydet({ id: '', isyeriId: 'a1', adSoyad: 'R1 T30 Personel', sicil: 'R30', durum: 'aktif' });
t30.plan = D.planKaydet({ id: '', isyeriId: 'a1', ad: 'R1 T30 Plan', yil: 2026, aylar: [1] });
t30.ekip = D.riskEkipUyeEkle('a1', 'ilkyardimci', 'R1 T30 Uye', 'p-a1', {});
t30.dosya = D.dosyaDurumToplu('a1', 'var');
['personel', 'plan', 'ekip', 'dosya'].forEach((k) => {
  ok(!!(t30[k] && t30[k].talep && t30[k].talep.id),
    'T-30 ' + k + ' yolu dogrudan yazmaz, talep uretir', t30[k] && t30[k].bekliyor);
});
oturum('ua');
['personel', 'plan', 'ekip', 'dosya'].forEach((k) => {
  const id = t30[k] && t30[k].talep ? t30[k].talep.id : '';
  const s = onayla(id);
  ok(s.hata === '' && hamDurum(id) === 'onaylandi',
    'T-30 mesru akis onayda uygulanir: ' + k, s.hata || hamDurum(id));
});
const ham30 = hamVeri() || {};
ok(hamPersonel('R1 T30 Personel') !== null, 'T-30 personel kaydi yazildi', hamPersonel('R1 T30 Personel') && hamPersonel('R1 T30 Personel').id);
ok(((ham30.planlar || []).filter((p) => p.ad === 'R1 T30 Plan')[0] || null) !== null, 'T-30 plan kaydi yazildi');
const re30 = ((ham30.riskEkipleri || []).filter((r) => r.isyeriId === 'a1')[0] || {});
ok(JSON.stringify(re30.uyeListe || {}).indexOf('R1 T30 Uye') >= 0, 'T-30 risk ekibi uyesi eklendi');
ok(((ham30.dosyalar || []).filter((d) => d.id === 'd-a1')[0] || {}).durum === 'var',
  'T-30 dosya durumu toplu guncellendi', ((ham30.dosyalar || []).filter((d) => d.id === 'd-a1')[0] || {}).durum);

/* T-31: etiket/ozet taklidi etkisiz — tanitici alanlar turetilir. */
yukle();
oturum('ub');
const h31 = hataMetni(() => D.talepKaydet({
  kullaniciId: 'ub', isyeriId: 'a1', etiket: 'Sahte başlık', ozet: 'Sahte özet',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'R1 T31' }] }
}));
const t31 = (D.al().talepler || [])[0] || {};
ok(h31 === '' && t31.etiket === 'Personel kaydı' && t31.ozet === 'Personel kaydı: R1 T31',
  'T-31 etiket/ozet taklidi etkisiz', t31.etiket + ' | ' + t31.ozet);
ok(t31.islemTuru === 'ekle' && t31.modul === 'personel' && t31.kayitId === '' && t31.kayitTur === 'kayit',
  'T-31 islem turu/modul/kayit alanlari turetilir',
  [t31.islemTuru, t31.modul, t31.kayitId, t31.kayitTur].join('/'));

/* T-32: onay denetim izi dogru metni tasir; istemci metni ize gecmez. */
oturum('ua');
const s32 = onayla(t31.id);
ok(s32.hata === '' && hamDurum(t31.id) === 'onaylandi', 'T-32 T-31 talebi onaylanir', s32.hata);
const denetim32 = D.al().denetim || [];
const onayKaydi = denetim32.filter((d) => /Onaylandı:/.test(String(d.ozet || '')))[0] || {};
ok(/Onaylandı: Personel kaydı/.test(String(onayKaydi.ozet || '')),
  'T-32 onay denetim izi dogru metni tasir', onayKaydi.ozet);
ok(JSON.stringify(denetim32).indexOf('Sahte') < 0, 'T-32 denetim izinde istemci metni yok');
ok(hamPersonel('R1 T31') !== null, 'T-32 onaylanan mesru kayit gercekten yazildi');

/* T-33: yarim kalan onay geri sarilir; 'uygulaniyor' kilidi kalmaz ve
   ikinci deneme ayni hatayi verir. */
onayKur({ id: 'tp-r1-1', kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: 'sifirla', args: [] } });
const h33a = onayHatasi('tp-r1-1');
const kayit33 = hamTalepBul('tp-r1-1') || {};
const h33b = onayHatasi('tp-r1-1');
ok(/onay kuyruğuna konulamaz/.test(h33a) && /onay kuyruğuna konulamaz/.test(h33b),
  'T-33 ikinci onay denemesi ayni hatayi verir', h33b);
ok(kayit33.durum === 'bekliyor' && hamDurum('tp-r1-1') === 'bekliyor',
  'T-33 yarim kalan onay geri sarildi, uygulaniyor kilidi kalmadi', kayit33.durum);
ok(!!kayit33.durumTarihi, 'T-33 durum tarihi guncellendi', kayit33.durumTarihi);

/* T-34: gecersiz/eski talep reddedilebilir — kuyruk tikkanmaz. */
const h34 = hataMetni(() => Y.talepReddet('tp-r1-1', 'gecersiz eylem'));
ok(h34 === '' && hamDurum('tp-r1-1') === 'reddedildi',
  'T-34 yonetici gecersiz talebi reddedebilir (kuyruk tikkanmaz)', h34 || hamDurum('tp-r1-1'));

/* T-35: BOS HEDEF ISYERI (D-11) — eylemin argumanlarindan hedef isyeri
   cozulemiyorsa (args bos, args[0] bos, kayit isyeri tasimiyor) talep
   uygulanmaz. Hedef, talep kaydindaki `isyeriId`den VARSAYILMAZ; bos hedef
   fail-closed reddedilir ve kuyruk `bekliyor`da kalir. */
const BOS_HEDEF_ARGS = [[], [null], [{ id: '', adSoyad: 'R1 T35' }], [{ id: 'yok-boyle-kayit' }]];
BOS_HEDEF_ARGS.forEach(function (args, sira) {
  const id = 'tp-r1-35a-' + sira;
  onayKur({ id: id, kullaniciId: 'ub', isyeriId: 'a1', eylem: { ad: 'personelKaydet', args: args } });
  const h = onayHatasi(id);
  ok(/Hedef işyeri belirlenemedi/.test(h), 'T-35 bos/cozulemez hedef isyeri reddedilir: args#' + sira, h);
  ok(hamDurum(id) === 'bekliyor', 'T-35 talep bekliyor kaldi: args#' + sira, hamDurum(id));
  ok(hamPersonel('R1 T35') === null, 'T-35 reddedilen onay kayit yazmadi: args#' + sira);
});
/* Talep kaydinin isyeri kimligi bos: hedef dolu olsa da uygulanmaz. */
onayKur({
  id: 'tp-r1-35b', kullaniciId: 'ub', isyeriId: '',
  eylem: { ad: 'personelKaydet', args: [{ id: '', isyeriId: 'a1', adSoyad: 'R1 T35b' }] }
});
const h35b = onayHatasi('tp-r1-35b');
ok(/uyuşmuyor|onaylama yetkiniz yok/.test(h35b),
  'T-35 talep isyeri bos ise hedef dolu olsa da uygulanmaz', h35b);
ok(hamPersonel('R1 T35b') === null && hamDurum('tp-r1-35b') === 'bekliyor',
  'T-35 talep isyeri bos: kayit yazilmadi ve talep bekliyor kaldi', hamDurum('tp-r1-35b'));


console.log('--- ozet: GECEN ' + gecen + ' | KALAN ' + kalan + ' ---');
/* jsdom zamanlayicilari process'i ayakta tutmasin (bkz. opsec04_f2_10_a1_a4_test.js). */
pencere.close();
process.exit(process.exitCode || 0);

