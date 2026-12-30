/* İSG Takip Merkezi — FAZ-1 · OSGB bağlam çerçevesi ve değiştirici testi
   (`yetki.js: osgbKapsam*`, üst şerit `#osgbBaglam`, `#isyerleri` / `#ekip` /
   `#sistem` süzgeçleri)

   Üretimin kendi arayüzü (index.html + assets/js/*.js) jsdom içinde çalıştırılır;
   hiçbir üretim kodu test için değiştirilmez. Bütün kimlikler sentetiktir,
   canlı ağa HİÇ istek gitmez (fetch çağrısı sayılır).

   Kanıtlanan davranışlar:
     A) Şerit YALNIZ `sistemYoneticisi` oturumunda görünür; başka rollerde
        (osgbMuduru, yetkili, goruntuleyici, yonetici) ve oturumsuz çağrıda
        `hidden` kalır, seçenek listesi boşaltılır.
     B) Erişilebilirlik yapısı: görünür kısa `<label for>` ("OSGB", sr-only
        DEĞİL), yerel `<select>`, aktif/pasif OSGB ayrı `<optgroup>`, "Tüm
        OSGB'ler" dönüş düğmesi (bağlam yokken GİZLİ) ve seçeneği.
     L) FAZ-4.5: sistem yöneticisi pilot modda "Tüm OSGB'ler" bağlamındayken
        `#ekip` yönlendirme cümlesi gösterir ("Ekip üyesi yok" DEĞİL), `+ Üye
        Ekle` pasiftir ve ekip listesi İSTENMEZ; OSGB bağlamı değişince pilot
        ekip belleği (liste/yüklendi/hata/düzenle/hedef) temizlenir.
     C) Süzgeçler: `#isyerleri` (kartlar + işyeri süzgeci), `#ekip` (kullanıcı
        listesi), `#sistem` (kurum/işyeri/kullanıcı/talep listeleri) seçili
        OSGB'ye daralır; bağlam yokken davranış birebir eskisidir.
     D) Bağlam HİÇBİR depoya yazılmaz (localStorage + sessionStorage anlık
        görüntüsü seçimden önce ve sonra aynıdır).
     E) Oturum kapanışında / `girisSonrasi()` sonrasında / kullanıcı
        değişiminde bağlam temizlenir.
     F) Çift kilit: bağlam açıkken `sifirla` ve `kurumSil` depo kapısında
        reddedilir, veri bozulmaz; bağlam kapanınca aynı çağrı çalışır.
     G) Yetki kararları DEĞİŞMEZ: `kapsam()`, `tumunuGorur()`, `izin()`,
        `yazmaModu()`, `saglikKarar()` bağlamdan önce ve sonra aynıdır
        (bağlam ne daraltır ne genişletir).
     H) Silinmiş/mevcut olmayan OSGB bağlamı okuma sırasında otomatik temizlenir.
     I) `osgbMuduru` hiçbir yoldan bağlam açamaz (`osgbKapsamSec` reddi) ve
        kendi işyeri ekranı normal çalışır (regresyon).
     J) Bilgi notu (K-14): pilot modda seçili OSGB oturum OSGB'sinden farklıysa
        şeritte "Bulut modül kayıtları bu OSGB için salt bilgi modunda." görünür
        (teknik K-14 kodu kullanıcıya gösterilmez); bağlam seçimi ağ isteği
        ÜRETMEZ.
     K) Görünüm: seçili OSGB bağlamında eyebrow ve kurum şeridi seçili OSGB
        adını gösterir; katlanabilir "Çalışılan kurum" çubuğu ve "Kurum adını
        düzenle" düğmesi gizlenir (tek kurum kontrolü üstteki OSGB bağlam
        şerididir); "Tüm verileri sil" düğmesi disabled + aria-disabled +
        title ile pasif görünür. Bağlam kapanınca eskisi gibi döner ve
        `ayarlar.kurum` arka planda DEĞİŞMEZ.

   Çalıştırma: node test/f42b_osgb_baglam_test.js */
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

/* 2) Sentetik veri: üç OSGB (biri pasif), iki işyeri, altı kullanıcı. */
const sistemYoneticisi = {
  id: 'u-sis', adSoyad: 'Sistem Yoneticisi', eposta: 'sis@test.local', sifre: 'Sifre-sis',
  rol: 'sistemYoneticisi', kurumId: '', isyerleri: [], tumIsyerleri: false, aktif: true
};
const osgbMudur = {
  id: 'u-osgb', adSoyad: 'OSGB Muduru', eposta: 'osgb@test.local', sifre: 'Sifre-osgb',
  rol: 'osgbMuduru', kurumId: 'kr-1', isyerleri: [], aktif: true
};
const uzmanA = {
  id: 'u-uz-a', adSoyad: 'Uzman Bir', eposta: 'uza@test.local', sifre: 'Sifre-uza',
  rol: 'yetkili', kurumId: 'kr-1', isyerleri: ['isyeri-1'], uzmanSinifi: 'A', aktif: true
};
const uzmanB = {
  id: 'u-uz-b', adSoyad: 'Uzman Iki', eposta: 'uzb@test.local', sifre: 'Sifre-uzb',
  rol: 'yetkili', kurumId: 'kr-2', isyerleri: ['isyeri-2'], uzmanSinifi: 'B', aktif: true
};
const yonetici = {
  id: 'u-yon', adSoyad: 'Yonetici Bir', eposta: 'yon@test.local', sifre: 'Sifre-yon',
  rol: 'yonetici', kurumId: 'kr-1', isyerleri: ['isyeri-1'], aktif: true
};
const goruntuleyici = {
  id: 'u-gor', adSoyad: 'Goruntuleyici Iki', eposta: 'gor@test.local', sifre: 'Sifre-gor',
  rol: 'goruntuleyici', kurumId: 'kr-2', isyerleri: ['isyeri-2'], aktif: true
};

function baslangicVerisi() {
  const veri = ISG.BOS_VERI();
  veri.ayarlar.kurum = 'Test OSGB';
  veri.kurumlar = [
    { id: 'kr-1', ad: 'Birinci OSGB' },
    { id: 'kr-2', ad: 'Ikinci OSGB' },
    { id: 'kr-3', ad: 'Pasif OSGB', aktif: false }
  ];
  veri.isyerleri = [
    { id: 'isyeri-1', ad: 'Isyeri Bir', kurumId: 'kr-1', tehlikeSinifi: 'az', calisanSayisi: 10,
      uzmanGorevlendirmeleri: [{ kullaniciId: 'u-uz-a', aktif: true }] },
    { id: 'isyeri-2', ad: 'Isyeri Iki', kurumId: 'kr-2', tehlikeSinifi: 'tehlikeli', calisanSayisi: 5,
      uzmanGorevlendirmeleri: [{ kullaniciId: 'u-uz-b', aktif: true }] }
  ];
  veri.kullanicilar = [sistemYoneticisi, osgbMudur, uzmanA, uzmanB, yonetici, goruntuleyici]
    .map((kisi) => Object.assign({}, kisi));
  veri.denetim = [];
  return veri;
}
function veriyiYukle(veri) {
  ISG.depo.geriYukle(veri || baslangicVerisi());
}

/* yardımcılar */
function oturumAc(kullanici, hash) {
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  pencere.location.hash = hash || '#panel';
  ISG.yetki.oturumAc(kullanici);
  ISG.uygulama.girisSonrasi();
}
function serit() { return belge.getElementById('osgbBaglam'); }
function secici() { return belge.getElementById('osgbBaglamSec'); }
function sifirlaDugmesi() { return belge.querySelector('#osgbBaglam [data-islem="osgb-kapsam-temizle"]'); }
function notKutusu() { return belge.getElementById('osgbBaglamNot'); }
function gorunumHtml() {
  const kutu = belge.getElementById('gorunum');
  return kutu ? kutu.innerHTML : '';
}
function baglamSec(deger) {
  const alan = secici();
  alan.value = deger;
  alan.dispatchEvent(new pencere.Event('change', { bubbles: true }));
}
function depoAnlik() {
  const parcalar = [];
  [pencere.localStorage, pencere.sessionStorage].forEach((depo) => {
    const anahtarlar = [];
    for (let i = 0; i < depo.length; i += 1) { anahtarlar.push(depo.key(i)); }
    anahtarlar.sort();
    parcalar.push(anahtarlar.map((k) => k + '=' + depo.getItem(k)).join('\u0001'));
  });
  return parcalar.join('\u0002');
}
function firlattiMi(fn) {
  try { fn(); } catch (hata) { return hata || true; }
  return null;
}

/* ---------- A + B) Şerit görünürlüğü ve erişilebilirlik yapısı ---------- */
veriyiYukle();
oturumAc(sistemYoneticisi, '#panel');

ok(serit() && serit().hidden === false, 'A1 sistemYoneticisi: bağlam şeridi görünür',
  'hidden=' + (serit() ? serit().hidden : 'yok'));
const secenekler = Array.prototype.map.call(secici().options, (o) => o.value + '/' + o.textContent);
ok(secenekler.length === 4 && secenekler[0] === "/Tüm OSGB'ler",
  'A2 ilk seçenek "Tüm OSGB\'ler" (değer boş)', secenekler.join(' | '));
const gruplar = Array.prototype.map.call(secici().querySelectorAll('optgroup'), (g) => ({
  etiket: g.getAttribute('label'),
  degerler: Array.prototype.map.call(g.querySelectorAll('option'), (o) => o.value)
}));
const aktifGrup = gruplar.filter((g) => g.etiket === "Aktif OSGB'ler")[0];
const pasifGrup = gruplar.filter((g) => g.etiket === "Pasif OSGB'ler")[0];
ok(!!aktifGrup && aktifGrup.degerler.join(',') === 'kr-1,kr-2',
  "A3 aktif OSGB'ler ayrı optgroup", aktifGrup ? aktifGrup.degerler.join(',') : 'yok');
ok(!!pasifGrup && pasifGrup.degerler.join(',') === 'kr-3',
  "A3 pasif OSGB ayrı optgroup", pasifGrup ? pasifGrup.degerler.join(',') : 'yok');
const pasifSecenek = secici().querySelector('option[value="kr-3"]');
ok(!!pasifSecenek && /\(pasif\)/.test(pasifSecenek.textContent),
  'A3 pasif seçenek adında "(pasif)" etiketi', pasifSecenek ? pasifSecenek.textContent : 'yok');
const etiket = belge.querySelector('label[for="osgbBaglamSec"]');
ok(!!etiket && etiket.textContent.trim() === 'OSGB' && !/sr-only/.test(etiket.className),
  'B1 görünür kısa <label for> seçiciye bağlı (sr-only DEĞİL)',
  etiket ? etiket.textContent.trim() + ' / class=' + etiket.className : 'yok');
ok(serit().getAttribute('role') === 'group' &&
  serit().getAttribute('aria-labelledby') === 'osgbBaglamEtiket',
  'B2 şerit rolü group + aria-labelledby');
ok(belge.getElementById('osgbBaglamMetin') === null,
  'B3 tekrar eden özet metni yok (seçim yalnız açılır kutuda yazar)');
const tumuDugme = sifirlaDugmesi();
ok(!!tumuDugme && tumuDugme.textContent.trim() === "Tüm OSGB'ler" && tumuDugme.hidden === true,
  'B4 "Tüm OSGB\'ler" dönüş düğmesi var ve bağlam yokken GİZLİ',
  tumuDugme ? tumuDugme.textContent.trim() + ' / hidden=' + tumuDugme.hidden : 'yok');
ok(secici().value === '' && serit().classList.contains('osgb-baglam-secili') === false,
  'B5 bağlam yokken seçici boş ve şeritte vurgu yok', 'value=' + secici().value);

/* A7) Başka roller şeridi görmez (ve seçenek listesi boşaltılır). */
[['osgbMuduru', osgbMudur], ['yetkili', uzmanA], ['goruntuleyici', goruntuleyici],
  ['yonetici', yonetici]].forEach((cift) => {
  oturumAc(cift[1], '#panel');
  ok(serit().hidden === true && secici().options.length === 0,
    'A7 ' + cift[0] + ': şerit gizli, seçenek yok',
    'hidden=' + serit().hidden + ' secenek=' + secici().options.length);
});
if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
ISG.uygulama.girisSonrasi();
ok(serit().hidden === true && secici().options.length === 0,
  'A8 oturumsuz çağrı: şerit gizli', 'hidden=' + serit().hidden);

/* ---------- C) Süzgeçler ---------- */
oturumAc(sistemYoneticisi, '#isyerleri');
ok(/Isyeri Bir/.test(gorunumHtml()) && /Isyeri Iki/.test(gorunumHtml()),
  'C1 bağlam yokken #isyerleri iki işyerini de gösterir');
ok(/isyeri-2/.test(gorunumHtml()), 'C1 bağlam yokken #kapsam süzgecinde iki işyeri var');

baglamSec('kr-1');
ok(ISG.yetki.osgbKapsam() && ISG.yetki.osgbKapsam().id === 'kr-1',
  'C2 bağlam yetki katmanına yazıldı', JSON.stringify(ISG.yetki.osgbKapsam()));
ok(/Isyeri Bir/.test(gorunumHtml()) && !/Isyeri Iki/.test(gorunumHtml()),
  'C2 kr-1: #isyerleri yalnız seçili OSGBnin işyerini gösterir');
const kapsamSecenekleri = Array.prototype.map.call(
  belge.querySelectorAll('#kapsam option'), (o) => o.value);
ok(kapsamSecenekleri.join(',') === ',isyeri-1', 'C3 #kapsam süzgeci seçili OSGBye daraldı',
  kapsamSecenekleri.join(','));
ok(belge.getElementById('bildirimler').textContent.indexOf('OSGB bağlamı: Birinci OSGB') >= 0,
  'C4 değişim mevcut canlı bölgeden (#bildirimler) duyuruldu',
  belge.getElementById('bildirimler').textContent.trim());
ok(belge.activeElement === secici(), 'C5 odak seçicide kaldı',
  belge.activeElement ? (belge.activeElement.id || belge.activeElement.tagName) : 'yok');
ok(secici().value === 'kr-1' && serit().classList.contains('osgb-baglam-secili') &&
  sifirlaDugmesi().hidden === false,
  'C6 seçili OSGB: seçici değeri, şerit vurgusu ve görünür sıfırlama düğmesi',
  'value=' + secici().value + ' / secili=' + serit().classList.contains('osgb-baglam-secili') +
  ' / dugme=' + sifirlaDugmesi().hidden);
ok(notKutusu().hidden === true, 'C7 K-14 notu (pilot dışı) gizli');

/* C8) #ekip listesi */
oturumAc(sistemYoneticisi, '#ekip');
ok(/Sistem Yoneticisi/.test(gorunumHtml()) && /Uzman Iki/.test(gorunumHtml()),
  'C8 bağlam yokken #ekip bütün kullanıcıları listeler');
baglamSec('kr-1');
ok(/Uzman Bir/.test(gorunumHtml()) && !/Uzman Iki/.test(gorunumHtml()) &&
  !/Sistem Yoneticisi/.test(gorunumHtml()),
  'C9 kr-1: #ekip yalnız o OSGBnin kullanıcılarını listeler');
/* C10) #sistem listesi */
oturumAc(sistemYoneticisi, '#sistem');
ok(/Birinci OSGB/.test(gorunumHtml()) && /Ikinci OSGB/.test(gorunumHtml()),
  'C10 bağlam yokken #sistem bütün kurumları gösterir');
baglamSec('kr-2');
const sistemHtml = gorunumHtml();
/* Not: #sistem ekranında denetim kaydı listesi de vardır ve orada başka
   kullanıcıların ADI geçebilir; bu yüzden süzgeç, satırların kimliklerinden
   (data-id) doğrulanır — metin araması yanıltıcı olurdu. */
ok(/data-islem="sistem-kurum-duzenle" data-id="kr-2"/.test(sistemHtml) &&
  !/data-islem="sistem-kurum-duzenle" data-id="kr-1"/.test(sistemHtml),
  'C11 kr-2: #sistem kurum listesi yalnız o OSGByi gösterir');
ok(/data-islem="sistem-kullanici-detay" data-id="u-uz-b"/.test(sistemHtml) &&
  !/data-islem="sistem-kullanici-detay" data-id="u-uz-a"/.test(sistemHtml) &&
  !/data-islem="sistem-kullanici-detay" data-id="u-sis"/.test(sistemHtml),
  'C12 kr-2: #sistem kullanıcı listesi o OSGBye daraldı');
ok(/data-islem="sistem-isyeri-detay" data-id="isyeri-2"/.test(sistemHtml) &&
  !/data-islem="sistem-isyeri-detay" data-id="isyeri-1"/.test(sistemHtml),
  'C13 kr-2: #sistem işyeri listesi (ve uyarıları) o OSGBye daraldı');

/* ---------- D) Hiçbir depoya yazılmaz ---------- */
/* Ölçüm #panel ekranında yapılır: #sistem ekranı kendi denetim kaydını yazar
   (bu görevden bağımsız mevcut davranış) ve depo anlık görüntüsünü kirletir. */
oturumAc(sistemYoneticisi, '#panel');
baglamSec('');
const oncekiAnlik = depoAnlik();
baglamSec('kr-1');
ISG.uygulama.ciz(true);
baglamSec('kr-2');
ISG.uygulama.ciz();
const sonrakiAnlik = depoAnlik();
ok(oncekiAnlik === sonrakiAnlik,
  'D1 localStorage + sessionStorage değişmedi (bağlam yalnız bellekte)',
  oncekiAnlik === sonrakiAnlik ? 'ayni' : 'FARKLI');
const anahtarAdlari = [];
[pencere.localStorage, pencere.sessionStorage].forEach((depo) => {
  for (let i = 0; i < depo.length; i += 1) { anahtarAdlari.push(String(depo.key(i))); }
});
ok(!anahtarAdlari.some((ad) => /osgb|baglam|kapsam/i.test(ad)),
  'D2 depolarda OSGB bağlamına özel anahtar yok', anahtarAdlari.join(','));

/* ---------- E) Oturum yaşam döngüsü ---------- */
ok(ISG.yetki.osgbKapsam() && ISG.yetki.osgbKapsam().id === 'kr-2', 'E1 bağlam açık (kr-2)');
ISG.yetki.oturumKapat();
ISG.yetki.oturumAc(sistemYoneticisi);
ok(ISG.yetki.osgbKapsam() === null, 'E2 oturumKapat + oturumAc: bağlam temizlendi');
ISG.uygulama.girisSonrasi();
ISG.yetki.osgbKapsamSec('kr-1');
ISG.uygulama.girisSonrasi();
ok(ISG.yetki.osgbKapsam() === null, 'E3 girisSonrasi(): bağlam temizlendi');
ok(secici().value === '' && serit().classList.contains('osgb-baglam-secili') === false &&
  sifirlaDugmesi().hidden === true,
  'E3 şerit bağlamsız hâline döndü (seçici boş, vurgu ve düğme kapalı)',
  'value=' + secici().value);
ISG.yetki.osgbKapsamSec('kr-1');
oturumAc(osgbMudur, '#panel');
ok(ISG.yetki.osgbKapsam() === null, 'E4 kullanıcı değişimi (osgbMuduru): bağlam devralınmadı');

/* ---------- F) Çift kilit ---------- */
veriyiYukle();
oturumAc(sistemYoneticisi, '#isyerleri');
baglamSec('kr-1');
const sifirlaHatasi = firlattiMi(() => ISG.depo.sifirla());
ok(!!sifirlaHatasi && /Tüm OSGB/.test(String(sifirlaHatasi.message)),
  'F1 bağlam açıkken sifirla reddedildi', sifirlaHatasi ? sifirlaHatasi.message : 'FIRLATMADI');
const kurumSilHatasi = firlattiMi(() => ISG.depo.kurumSil('kr-3'));
ok(!!kurumSilHatasi && /Tüm OSGB/.test(String(kurumSilHatasi.message)),
  'F2 bağlam açıkken kurumSil reddedildi', kurumSilHatasi ? kurumSilHatasi.message : 'FIRLATMADI');
ok((ISG.depo.al().kurumlar || []).length === 3 && (ISG.depo.al().isyerleri || []).length === 2,
  'F3 reddedilen işlemler veriye dokunmadı',
  'kurum=' + (ISG.depo.al().kurumlar || []).length + ' isyeri=' + (ISG.depo.al().isyerleri || []).length);
baglamSec('');
const silmeSonrasi = firlattiMi(() => ISG.depo.kurumSil('kr-3'));
ok(!silmeSonrasi && (ISG.depo.al().kurumlar || []).length === 2,
  'F4 bağlam kapanınca kurumSil çalışır (kilit yalnız bağlam açıkken)',
  silmeSonrasi ? String(silmeSonrasi.message) : 'kurum=' + (ISG.depo.al().kurumlar || []).length);

/* ---------- G) Yetki kararları değişmez ---------- */
veriyiYukle();
oturumAc(sistemYoneticisi, '#panel');
const karar = () => ({
  kapsam: ISG.yetki.kapsam().slice().sort(),
  tumunuGorur: ISG.yetki.tumunuGorur(ISG.yetki.oturum()),
  sifirla: ISG.yetki.izin('sifirla'),
  ekleBir: ISG.yetki.izin('ekle', 'isyeri-1'),
  ekleIki: ISG.yetki.izin('ekle', 'isyeri-2'),
  yazmaIki: ISG.yetki.yazmaModu('isyeri-2'),
  saglikGoruntule: ISG.yetki.saglikKarar('goruntule'),
  saglikEkleBir: ISG.yetki.saglikKarar('ekle', 'isyeri-1'),
  yonetimTum: ISG.yetki.yonetimKapsami().tum
});
const oncekiKarar = JSON.stringify(karar());
baglamSec('kr-1');
const kr1Karar = JSON.stringify(karar());
baglamSec('kr-2');
const kr2Karar = JSON.stringify(karar());
ok(oncekiKarar === kr1Karar && oncekiKarar === kr2Karar,
  'G1 kapsam/tumunuGorur/izin/yazmaModu/saglikKarar bağlamdan etkilenmez', oncekiKarar);
const kararNesnesi = JSON.parse(oncekiKarar);
ok(kararNesnesi.kapsam.join(',') === 'isyeri-1,isyeri-2' && kararNesnesi.tumunuGorur === true &&
  kararNesnesi.yazmaIki === 'dogrudan' && kararNesnesi.yonetimTum === true,
  'G2 bağlam açıkken de kapsam bütün işyerleri (ne daraltır ne genişletir)',
  kararNesnesi.kapsam.join(','));

/* ---------- H) Silinmiş OSGB bağlamı otomatik temizlenir ---------- */
baglamSec('kr-2');
ok(ISG.yetki.osgbKapsam() && ISG.yetki.osgbKapsam().id === 'kr-2', 'H1 bağlam açık (kr-2)');
const kirpik = baslangicVerisi();
kirpik.kurumlar = kirpik.kurumlar.filter((k) => k.id !== 'kr-2');
kirpik.isyerleri = kirpik.isyerleri.filter((i) => i.id !== 'isyeri-2');
veriyiYukle(kirpik);
ok(ISG.yetki.osgbKapsam() === null, 'H2 silinmiş OSGB bağlamı okuma sırasında temizlendi');
ISG.uygulama.ciz();
ok(secici().value === '' && sifirlaDugmesi().hidden === true,
  'H3 şerit bağlamsız hâline döndü (seçici boş, düğme gizli)', 'value=' + secici().value);

/* ---------- I) osgbMuduru bağlam açamaz, kendi ekranı bozulmaz ---------- */
veriyiYukle();
oturumAc(osgbMudur, '#isyerleri');
const mudurHatasi = firlattiMi(() => ISG.yetki.osgbKapsamSec('kr-2'));
ok(!!mudurHatasi && /Sistem Yöneticisi/.test(String(mudurHatasi.message)),
  'I1 osgbMuduru: osgbKapsamSec reddedildi', mudurHatasi ? mudurHatasi.message : 'FIRLATMADI');
ok(ISG.yetki.osgbKapsamTemizle() === null && ISG.yetki.osgbKapsam() === null && serit().hidden === true,
  'I2 osgbMuduru: bağlam yok, şerit gizli');
ok(/Isyeri Bir/.test(gorunumHtml()) && !/Isyeri Iki/.test(gorunumHtml()),
  'I3 osgbMuduru: #isyerleri yalnız kendi kurumunun işyerini görür (regresyon)');

/* ---------- K) Görünüm: seçili OSGB adı, tek kurum kontrolü, silme kilidi ---------- */
function eyebrowMetni() {
  const kutu = belge.querySelector('#gorunum .sayfa-baslik .kurum');
  return kutu ? kutu.textContent.trim() : '';
}
function kurumSeritMetni() {
  const kutu = belge.querySelector('#gorunum .kurum-serit strong');
  return kutu ? kutu.textContent.trim() : '';
}
function kurumSilDugmeleri() {
  return Array.prototype.slice.call(
    belge.querySelectorAll('#gorunum [data-islem="kurum-sil"]'));
}
function kurumDuzenleDugmeleri() {
  return Array.prototype.slice.call(
    belge.querySelectorAll('#gorunum [data-islem="kurum-duzenle"]'));
}
function kurumKatlanabilirleri() {
  return Array.prototype.slice.call(
    belge.querySelectorAll('#gorunum details.kurum-katlanabilir'));
}

veriyiYukle();
oturumAc(sistemYoneticisi, '#isyerleri');
ok(eyebrowMetni() === "Tüm OSGB'ler" && kurumSeritMetni() === 'Test OSGB',
  'K1 sistem yöneticisi + bağlam yok: eyebrow "Tüm OSGB\'ler", kurum şeridi ayarlar.kurum',
  eyebrowMetni() + ' | ' + kurumSeritMetni());
ok(kurumKatlanabilirleri().length === 1 && kurumDuzenleDugmeleri().length === 2,
  'K2 bağlam yokken katlanabilir kurum çubuğu ve 2 "Kurum adını düzenle" düğmesi var',
  'details=' + kurumKatlanabilirleri().length + ' duzenle=' + kurumDuzenleDugmeleri().length);
const acikSilmeDugmeleri = kurumSilDugmeleri();
ok(acikSilmeDugmeleri.length === 2 && acikSilmeDugmeleri.every((d) => d.disabled === false &&
  !d.hasAttribute('aria-disabled') && !d.hasAttribute('title')),
  'K3 bağlam yokken "Tüm verileri sil" düğmeleri etkin (disabled/aria-disabled/title yok)',
  'adet=' + acikSilmeDugmeleri.length);

baglamSec('kr-1');
ok(eyebrowMetni() === 'Birinci OSGB' && !/Test OSGB/.test(eyebrowMetni()),
  'K4 kr-1: eyebrow seçili OSGB adını gösterir', eyebrowMetni());
ok(kurumSeritMetni() === 'Birinci OSGB',
  'K5 kr-1: kurum şeridi seçili OSGB adını gösterir', kurumSeritMetni());
ok(kurumKatlanabilirleri().length === 0 && kurumDuzenleDugmeleri().length === 0,
  'K6 kr-1: katlanabilir kurum çubuğu ve "Kurum adını düzenle" gizli (tek kontrol üst şerit)',
  'details=' + kurumKatlanabilirleri().length + ' duzenle=' + kurumDuzenleDugmeleri().length);
const kilitliSilmeDugmeleri = kurumSilDugmeleri();
ok(kilitliSilmeDugmeleri.length === 1 && kilitliSilmeDugmeleri.every((d) => d.disabled === true &&
  d.getAttribute('aria-disabled') === 'true' &&
  d.getAttribute('title') === "Önce 'Tüm OSGB'ler' bağlamına dönün."),
  'K7 kr-1: "Tüm verileri sil" pasif (disabled + aria-disabled + title)',
  kilitliSilmeDugmeleri.map((d) => d.outerHTML).join(' | '));
const kGorunumVerisi = ISG.depo.al();
ok(kGorunumVerisi.ayarlar.kurum === 'Test OSGB' &&
  (kGorunumVerisi.kurumlar || []).filter((k) => k.id === 'kr-1')[0].ad === 'Birinci OSGB',
  'K8 görünüm kararı arka planı değiştirmedi (ayarlar.kurum = Test OSGB)',
  kGorunumVerisi.ayarlar.kurum);

baglamSec('');
ok(eyebrowMetni() === "Tüm OSGB'ler" && kurumSeritMetni() === 'Test OSGB' &&
  kurumKatlanabilirleri().length === 1 && kurumDuzenleDugmeleri().length === 2 &&
  kurumSilDugmeleri().every((d) => d.disabled === false && !d.hasAttribute('aria-disabled')),
  'K9 "Tüm OSGB\'ler"e dönünce kurum çubuğu ve düğmeler eski hâline döndü',
  eyebrowMetni() + ' | ' + kurumSeritMetni());

/* K10) Başka ekranlarda da eyebrow seçili OSGB adını gösterir. */
oturumAc(sistemYoneticisi, '#panel');
baglamSec('kr-2');
ok(eyebrowMetni() === 'Ikinci OSGB', 'K10 #panel eyebrow seçili OSGB adını gösterir',
  eyebrowMetni());
baglamSec('');

/* ---------- J) Bilgi notu K-14 (pilot) ---------- */
const pilotVeri = baslangicVerisi();
pilotVeri.kullanicilar = pilotVeri.kullanicilar.map((kisi) => (kisi.id === 'u-sis'
  ? Object.assign({}, kisi, { pilot: true, osgbId: 'kr-2' }) : kisi));
veriyiYukle(pilotVeri);
pencere.ISG_KIMLIK = {
  url: 'https://pilot-test.supabase.co',
  anahtar: 'sb_publishable_test_anahtari_0123456789',
  sifreAktarimi: false, pilotAuth: true
};
oturumAc(sistemYoneticisi, '#panel');
ok(ISG.bulut && ISG.bulut.pilot && ISG.bulut.pilot.modu() === true, 'J1 pilot mod açık (sentetik)');
const agOnce = AG_ISTEKLERI.length;
baglamSec('kr-1');
ok(notKutusu().hidden === false &&
  notKutusu().textContent.trim() === 'Bulut modül kayıtları bu OSGB için salt bilgi modunda.' &&
  !/K-14/.test(notKutusu().textContent),
  'J2 pilot + farklı OSGB: bilgi notu görünür (teknik K-14 kodu yok)',
  notKutusu().textContent);
baglamSec('kr-2');
ok(notKutusu().hidden === true,
  'J3 pilot + oturum OSGBsi seçiliyken not gizli', 'hidden=' + notKutusu().hidden);
baglamSec('');
ok(notKutusu().hidden === true, 'J4 bağlam yokken not gizli');
ok(AG_ISTEKLERI.length === agOnce, 'J5 bağlam değişimi ağ isteği üretmedi',
  'istek=' + (AG_ISTEKLERI.length - agOnce));

/* ---------- L) FAZ-4.5: sistem yöneticisi + pilot modda #ekip ---------- */
oturumAc(sistemYoneticisi, '#ekip');
ok(ISG.bulut.pilot.modu() === true && ISG.yetki.oturum().rol === 'sistemYoneticisi',
  'L0 pilot mod + sistem yöneticisi oturumu');
const agOnceL = AG_ISTEKLERI.length;
ISG.uygulama.ciz();
const ekipHtml = gorunumHtml();
ok(ekipHtml.indexOf('Ekip üyelerini görüntülemek ve düzenlemek için üstteki OSGB seçicisinden bir OSGB seçin.') >= 0 &&
  ekipHtml.indexOf('Ekip üyesi yok') < 0,
  'L1 "Tüm OSGB\'ler" seçiliyken #ekip yönlendirme gösterir ("Ekip üyesi yok" DEĞİL)',
  ekipHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140));
const ekleDugme = belge.querySelector('#gorunum [data-islem="ekip-uye-ekle"]');
ok(!!ekleDugme && ekleDugme.disabled === true && ekleDugme.getAttribute('aria-disabled') === 'true',
  'L2 OSGB seçilmeden "+ Üye Ekle" pasif (hangi OSGB\'ye ekleneceği belirsiz)',
  ekleDugme ? ekleDugme.outerHTML.slice(0, 120) : 'yok');
ok(AG_ISTEKLERI.length === agOnceL,
  'L3 OSGB seçilmeden ekip listesi İSTENMEDİ (ağ isteği yok)',
  'istek=' + (AG_ISTEKLERI.length - agOnceL));
ok(sifirlaDugmesi().hidden === true, 'L4 "Tüm OSGB\'ler" bağlamında sıfırlama düğmesi GİZLİ');

/* Pilot ekip belleği OSGB değişiminde temizlenir (liste, yüklendi, hata,
   açık düzenleme hedefi, hedef OSGB). */
ISG.ui.pilotEkip = [{ userId: 'sentetik-kimlik', adSoyad: 'Eski Uye' }];
ISG.ui.pilotEkipYuklendi = true;
ISG.ui.pilotEkipHata = 'eski hata';
ISG.ui.pilotEkipDuzenle = { userId: 'sentetik-kimlik' };
ISG.ui.pilotEkipOsgb = 'kr-1';
baglamSec('kr-1');
ok(Array.isArray(ISG.ui.pilotEkip) && ISG.ui.pilotEkip.length === 0 &&
  ISG.ui.pilotEkipYuklendi === false && ISG.ui.pilotEkipHata === '' &&
  ISG.ui.pilotEkipDuzenle === null && ISG.ui.pilotEkipOsgb === '',
  'L5 OSGB değişiminde pilot ekip belleği (liste/yüklendi/hata/düzenle/hedef) temizlendi',
  'yuklendi=' + ISG.ui.pilotEkipYuklendi + ' hata=' + JSON.stringify(ISG.ui.pilotEkipHata) +
  ' duzenle=' + JSON.stringify(ISG.ui.pilotEkipDuzenle));
ok(sifirlaDugmesi().hidden === false && serit().classList.contains('osgb-baglam-secili'),
  'L6 OSGB seçiliyken sıfırlama düğmesi görünür, şeritte vurgu var');
baglamSec('');
ok(sifirlaDugmesi().hidden === true && eyebrowMetni() === "Tüm OSGB'ler",
  'L7 bağlam temizlenince düğme gizli, eyebrow "Tüm OSGB\'ler"', eyebrowMetni());

console.log(hataSayisi ? ('SONUC: FAIL (' + hataSayisi + ' başarısız)') : 'SONUC: PASS');
if (hataSayisi) { process.exitCode = 1; }
/* jsdom penceresi kapatılır: ekranların bıraktığı zamanlayıcılar süreci asmasın
   (test `npm test` zincirinde sıradaki testlere geçebilsin). */
try { pencere.close(); } catch (hata) { /* yok say */ }




