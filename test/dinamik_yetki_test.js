/* İSG Takip Merkezi — dinamik ve merkezî yetkilendirme regresyon testi (2.30.0)

   Amaç: belirli kişilere özel düzeltme değil; TÜM uzmanlar için tek merkezî
   yetki hesabının (yetki.js) rol + uzmanlık sınıfı + güncel görevlendirme +
   tehlike sınıfı eşiği + kurum sınırı + veri kapsamı kurallarını birlikte ve
   tutarlı uyguladığını kanıtlamak.

   Üretimin kendi dosyaları (index.html + assets/js/*.js) jsdom içinde yüklenir;
   test için üretim kodu değiştirilmez, gerçek kullanıcı verisi kullanılmaz.

   Çalıştırma: node test/dinamik_yetki_test.js */

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');

let toplam = 0;
let basarisiz = 0;
function ok(kosul, ad, deger) {
  toplam += 1;
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (deger !== undefined ? ' [' + deger + ']' : ''));
  if (!kosul) { basarisiz += 1; process.exitCode = 1; }
  return !!kosul;
}
function hataMetni(fn) {
  try { fn(); } catch (hata) { return (hata && hata.message) || String(hata); }
  return '';
}

/* ---------- Üretim sayfası: index.html sırasıyla ---------- */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, (eslesme, yol) => {
  ISG_SCRIPTLER.push(yol);
  return eslesme;
});
if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html içinde asset script listesi bulunamadı');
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
pencere.fetch = () => Promise.reject(new TypeError('test: ağ kapalı'));
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const D = ISG.depo;
const Y = ISG.yetki;

/* ---------- Sentetik veri (gerçek kişi/kurum adı yok) ----------
   İki OSGB: kr-a, kr-b. Her senaryo temiz veriyle koşar. */
function kisi(id, adSoyad, rol, uzmanSinifi, kurumId, isyerleri) {
  return {
    id: id, adSoyad: adSoyad, eposta: id + '@test.local', sifre: 'test-parola-1',
    rol: rol, uzmanSinifi: uzmanSinifi, kurumId: kurumId,
    isyerleri: isyerleri || [], tumIsyerleri: false, aktif: true, ilkKurulum: false
  };
}

const yonetici = ISG.YONETICI_HESAP()[0];
yonetici.tumIsyerleri = true;
yonetici.eposta = 'yonetici@test.local';
yonetici.sifre = 'test-parola-1';

const KULLANICILAR = {
  a: kisi('u-a', 'Uzman A', 'yetkili', 'A', 'kr-a',
    ['is-cok-a', 'is-cok-multi', 'is-teh-multi']),
  b: kisi('u-b', 'Uzman B', 'yetkili', 'B', 'kr-a',
    ['is-teh-b', 'is-cok-tekB', 'is-teh-multi', 'is-yeniden', 'is-pasif', 'is-yond']),
  c: kisi('u-c', 'Uzman C', 'yetkili', 'C', 'kr-a',
    ['is-az-c', 'is-cok-multi', 'is-teh-multi', 'is-sizma']),
  nos: kisi('u-nos', 'Sınıfsız Yetkili', 'yetkili', '', 'kr-a', ['is-sinifsiz']),
  yonuz: kisi('u-yonuz', 'Yönetici Uzman', 'yonetici', 'A', 'kr-a', ['is-yonuz']),
  yond: kisi('u-yond', 'Sınıfsız Yönetici', 'yonetici', '', 'kr-a', ['is-yond']),
  k: kisi('u-k', 'Kurum B Uzmanı', 'yetkili', 'B', 'kr-b', ['is-b', 'is-cok-a']),
  osgb: kisi('u-osgb', 'OSGB Müdürü', 'osgbMuduru', '', 'kr-a', []),
  gor: kisi('u-gor', 'Görüntüleyici', 'goruntuleyici', '', 'kr-a', ['is-teh-b']),
  sis: kisi('u-sis', 'Sistem Yöneticisi', 'sistemYoneticisi', '', '', []),
  yonLimit: kisi('u-yon-limit', 'Sınırlı Yönetici', 'yonetici', '', 'kr-a', ['is-cok-a'])
};

function site(id, ad, tehlikeSinifi, kurumId, atamalar) {
  return {
    id: id, ad: ad, kurumId: kurumId, tehlikeSinifi: tehlikeSinifi,
    calisanSayisi: 25,
    uzmanGorevlendirmeleri: (atamalar || []).map((atama) => {
      if (typeof atama === 'string') { return { kullaniciId: atama, aktif: true }; }
      const kopya = {};
      Object.keys(atama).forEach((alan) => { kopya[alan] = atama[alan]; });
      return kopya;
    })
  };
}

function tohum() {
  const veri = ISG.BOS_VERI();
  veri.kurumlar = [{ id: 'kr-a', ad: 'OSGB A' }, { id: 'kr-b', ad: 'OSGB B' }];
  veri.isyerleri = [
    site('is-cok-a', 'Çok · tek A', 'cokTehlikeli', 'kr-a', ['u-a']),
    site('is-teh-b', 'Tehlikeli · tek B', 'tehlikeli', 'kr-a', ['u-b']),
    site('is-az-c', 'Az · tek C', 'az', 'kr-a', ['u-c']),
    site('is-cok-tekB', 'Çok · tek B (eşik altı)', 'cokTehlikeli', 'kr-a', ['u-b']),
    site('is-cok-multi', 'Çok · A+C', 'cokTehlikeli', 'kr-a', ['u-a', 'u-c']),
    site('is-teh-multi', 'Tehlikeli · A+B+C', 'tehlikeli', 'kr-a', ['u-a', 'u-b', 'u-c']),
    /* Yeniden yetkilendirme: aynı hesap için ESKİ pasif kayıt ÖNCE gelir. */
    site('is-yeniden', 'Tehlikeli · yeniden yetkili', 'tehlikeli', 'kr-a', [
      { kullaniciId: 'u-b', aktif: false, gorevSinifi: 'eski', baslangic: '2025-01-01' },
      { kullaniciId: 'u-b', aktif: true, gorevSinifi: 'yeni', baslangic: '2026-02-02' }
    ]),
    site('is-pasif', 'Tehlikeli · pasif atama', 'tehlikeli', 'kr-a', [
      { kullaniciId: 'u-b', aktif: false }
    ]),
    site('is-sinifsiz', 'Tehlikeli · sınıfsız yetkili', 'tehlikeli', 'kr-a', ['u-nos']),
    site('is-yonuz', 'Çok · yönetici+A', 'cokTehlikeli', 'kr-a', ['u-yonuz']),
    site('is-yond', 'Tehlikeli · sınıfsız yönetici+B', 'tehlikeli', 'kr-a', ['u-yond', 'u-b']),
    site('is-b', 'Kurum B işyeri', 'cokTehlikeli', 'kr-b', ['u-k']),
    site('is-yabanci', 'Kurum A · kurum dışı atama', 'cokTehlikeli', 'kr-a', ['u-k']),
    /* Atama var, uzmanın veri kapsamı YOK: uyarı + doğrudan yazma yok. */
    site('is-kapsamsiz', 'Tehlikeli · kapsamsız uzman', 'tehlikeli', 'kr-a', ['u-a']),
    /* u-c kapsamda ama işyerine görevlendirilmemiş; tek uzman B. */
    site('is-sizma', 'Tehlikeli · atanmamış ama kapsamda', 'tehlikeli', 'kr-a', ['u-b'])
  ];
  veri.kullanicilar = [yonetici].concat(Object.keys(KULLANICILAR).map((anahtar) =>
    JSON.parse(JSON.stringify(KULLANICILAR[anahtar]))));
  veri.personel = [];
  veri.talepler = [];
  veri.denetim = [];
  return veri;
}

function yukle() {
  D.yukle(JSON.parse(JSON.stringify(tohum())));
  return D.al();
}
function oturum(kullaniciId) {
  Y.oturumKapat();
  const kullanici = D.kullaniciBul(kullaniciId);
  Y.oturumAc(kullanici);
  return kullanici;
}
function personelVar(adSoyad) {
  return (D.al().personel || []).some((kayit) => kayit.adSoyad === adSoyad);
}
function personelSayisi() { return (D.al().personel || []).length; }
function talepSayisi() { return (D.al().talepler || []).length; }
function isyeriKaydi(id) {
  return (D.al().isyerleri || []).filter((kayit) => kayit.id === id)[0] || null;
}


/* ============================================================
   1) Uzman tanıma matrisi ve tek normalizasyon
   ============================================================ */
console.log('\n1) Uzman tanıma matrisi (rol × uzmanlık sınıfı)');
yukle();
{
  const yetkiliA = kisi('x-a', 'A', 'yetkili', 'A', 'kr-a', []);
  const yetkiliB = kisi('x-b', 'B', 'yetkili', 'B', 'kr-a', []);
  const yetkiliC = kisi('x-c', 'C', 'yetkili', 'C', 'kr-a', []);
  const yetkiliKucuk = kisi('x-k', 'Küçük harf sınıf', 'yetkili', 'a sınıfı', 'kr-a', []);
  const yetkiliBos = kisi('x-bos', 'Sınıfsız', 'yetkili', '', 'kr-a', []);
  const yonA = kisi('x-ya', 'Yönetici A', 'yonetici', 'A', 'kr-a', []);
  const yonB = kisi('x-yb', 'Yönetici B', 'yonetici', 'B', 'kr-a', []);
  const yonBos = kisi('x-ybos', 'Yönetici sınıfsız', 'yonetici', '', 'kr-a', []);
  const osgb = kisi('x-osgb', 'OSGB', 'osgbMuduru', 'A', 'kr-a', []);
  const gor = kisi('x-gor', 'Görüntüleyici', 'goruntuleyici', 'A', 'kr-a', []);
  const pasif = kisi('x-pasif', 'Pasif A', 'yetkili', 'A', 'kr-a', []);
  pasif.aktif = false;
  const turkceBuyuk = kisi('x-tr', 'YETKİLİ büyük', 'YETKİLİ', 'A', 'kr-a', []);

  ok(Y.uzmanNitelikli(yetkiliA) && Y.uzmanNitelikli(yetkiliB) && Y.uzmanNitelikli(yetkiliC),
    'yetkili + A/B/C uzman niteliği taşır (sınıf şartı korunur)');
  ok(Y.uzmanNitelikli(yetkiliKucuk), 'sınıf normalizasyonu: "a sınıfı" → A', yetkiliKucuk.uzmanSinifi);
  ok(Y.uzmanNitelikli(yetkiliBos) === false, 'sınıfsız yetkili uzman sayılmaz (fail-closed)');
  ok(Y.uzmanNitelikli(yonA) && Y.uzmanNitelikli(yonB), 'yönetici + A/B uzman niteliği taşır');
  ok(Y.uzmanNitelikli(yonBos) === false, 'yönetici rolü tek başına uzmanlık vermez');
  ok(Y.uzmanNitelikli(osgb) === false, 'OSGB Müdürü uzman niteliği kazanmaz (salt okunur)');
  ok(Y.uzmanNitelikli(gor) === false, 'Görüntüleyici uzman sayılmaz');
  ok(Y.uzmanNitelikli(pasif) === false, 'pasif hesap uzman sayılmaz');
  ok(Y.uzmanNitelikli(turkceBuyuk) === true, 'Türkçe büyük harf rol (YETKİLİ) doğru çözülür');
}

/* ============================================================
   2) Görevlendirme normalizasyonu: aktif kayıt pasifi ezer
   ============================================================ */
console.log('\n2) Görevlendirme normalizasyonu (tek kaynak)');
yukle();
{
  const birlestir = D.gorevlendirmeBirlestir;
  ok(typeof birlestir === 'function', 'depo.gorevlendirmeBirlestir tek kaynağı yayımlandı');
  const pasifSonraAktif = birlestir([
    { kullaniciId: 'u-x', aktif: false, baslangic: '2025-01-01' },
    { kullaniciId: 'u-x', aktif: true, baslangic: '2026-02-02' }
  ]);
  ok(pasifSonraAktif.length === 1 && pasifSonraAktif[0].aktif === true &&
    pasifSonraAktif[0].baslangic === '2026-02-02',
    'eski pasif + yeni aktif → AKTİF kazanır', JSON.stringify(pasifSonraAktif));
  const aktifSonraPasif = birlestir([
    { kullaniciId: 'u-x', aktif: true, baslangic: '2026-02-02' },
    { kullaniciId: 'u-x', aktif: false, baslangic: '2025-01-01' }
  ]);
  ok(aktifSonraPasif.length === 1 && aktifSonraPasif[0].aktif === true &&
    aktifSonraPasif[0].baslangic === '2026-02-02',
    'sıra ters olsa da aktif kayıt kazanır', JSON.stringify(aktifSonraPasif));
  const ikiAktif = birlestir([
    { kullaniciId: 'u-x', aktif: true, baslangic: '2025-01-01' },
    { kullaniciId: 'u-x', aktif: true, baslangic: '2026-02-02' }
  ]);
  ok(ikiAktif.length === 1 && ikiAktif[0].baslangic === '2026-02-02',
    'iki aktif kayıtta son atama geçerlidir', JSON.stringify(ikiAktif));
  const ikiPasif = birlestir([
    { kullaniciId: 'u-x', aktif: false, baslangic: '2024-01-01' },
    { kullaniciId: 'u-x', aktif: false, baslangic: '2025-01-01' }
  ]);
  ok(ikiPasif.length === 1 && ikiPasif[0].aktif === false && ikiPasif[0].baslangic === '2025-01-01',
    'yalnız pasif kayıtlar varsa son kayıt korunur (aktif:false)', JSON.stringify(ikiPasif));
  const bilgiKorunur = birlestir([
    { kullaniciId: 'u-x', aktif: false, gorevSinifi: 'eski', baslangic: '2025-01-01' },
    { kullaniciId: 'u-x', aktif: true }
  ]);
  ok(bilgiKorunur[0].gorevSinifi === 'eski' && bilgiKorunur[0].baslangic === '2025-01-01',
    'kazanan kayıtta boş alan varsa diğer kayıttaki bilgi korunur', JSON.stringify(bilgiKorunur));
  const copler = birlestir([null, {}, { kullaniciId: '' }, 'metin', { kullaniciId: 'u-y' }]);
  ok(copler.length === 1 && copler[0].kullaniciId === 'u-y',
    'boş/bozuk satırlar sessizce düşürülür', JSON.stringify(copler));
}


/* ============================================================
   3) Atama durumları ve yeniden yetkilendirme
   ============================================================ */
console.log('\n3) Atama durumları: aktif / pasif / kaldırılmış / yeniden yetkili');
yukle();
{
  const durumYeniden = Y.onayDurumu('is-yeniden');
  ok(durumYeniden.uzmanSayisi === 1 && durumYeniden.pasifAtama === 0,
    'yeniden yetkili uzman TEK aktif uzman sayılır',
    durumYeniden.uzmanSayisi + ' uzman / ' + durumYeniden.pasifAtama + ' pasif');
  ok(durumYeniden.mod === 'tekUzman', 'yeniden yetkili işyeri tekUzman modunda', durumYeniden.mod);
  ok(durumYeniden.onaylayanIdler.join(',') === 'u-b',
    'onaylayan listesinde yeniden yetkilendirilen uzman', durumYeniden.onaylayanIdler.join(','));
  const gorunum = Y.isyeriUzmanGorunumu('is-yeniden');
  ok(gorunum.length === 1 && gorunum[0].baslangic === '2026-02-02' &&
    gorunum[0].gorevSinifi === 'yeni',
    'görünüm AKTİF kaydın tarih/görev sınıfını gösterir', JSON.stringify(gorunum));

  /* Motor, depo normalizasyonu çalışmadan gelen ham çift kaydı da çözmelidir. */
  const iy = isyeriKaydi('is-yeniden');
  iy.uzmanGorevlendirmeleri = [
    { kullaniciId: 'u-b', aktif: false, baslangic: '2025-01-01' },
    { kullaniciId: 'u-b', aktif: true, baslangic: '2026-02-02' }
  ];
  const hamDurum = Y.onayDurumu('is-yeniden');
  ok(hamDurum.uzmanSayisi === 1 && hamDurum.mod === 'tekUzman' &&
    hamDurum.onaylayanIdler.join(',') === 'u-b',
    'ham [pasif, aktif] çifti yetki motorunda da aktif lehine çözülür',
    hamDurum.mod + ' / ' + hamDurum.onaylayanIdler.join(','));
  iy.uzmanGorevlendirmeleri = [
    { kullaniciId: 'u-b', aktif: true, baslangic: '2026-02-02' },
    { kullaniciId: 'u-b', aktif: false, baslangic: '2025-01-01' }
  ];
  ok(Y.onayDurumu('is-yeniden').onaylayanIdler.join(',') === 'u-b',
    'ham [aktif, pasif] çiftinde de aktif kazanır');

  const durumPasif = Y.onayDurumu('is-pasif');
  ok(durumPasif.uzmanSayisi === 0 && durumPasif.mod === 'uzman-yok' && durumPasif.pasifAtama === 1,
    'pasif atama onay hesabına girmez', durumPasif.mod + ' / pasif ' + durumPasif.pasifAtama);
  ok(durumPasif.uyarilar.every((uyari) => uyari.kod !== 'atama-gecersiz'),
    'bilinçli pasife alma gürültü uyarısı üretmez');

  ok(Y.onayDurumu('is-sinifsiz').gecersizAtamalar.some((kayit) => kayit.neden === 'rol-uygun-degil'),
    'sınıfsız yetkili ataması "rol-uygun-degil" ile geçersiz sayılır');
  ok(Y.onayDurumu('is-yond').onaylayanIdler.join(',') === 'u-b',
    'sınıfsız yönetici ataması onay listesine girmez, gerçek uzman kalır',
    Y.onayDurumu('is-yond').onaylayanIdler.join(','));
}

/* ============================================================
   4) Tehlike sınıfı eşiği ve gerçek veri yazma
   ============================================================ */
console.log('\n4) Tehlike sınıfı matrisi ve gerçek veri yazma');
{
  const SENARYOLAR = [
    ['u-a', 'is-cok-a', 'dogrudan', true, 'çok tehlikeli · tek A'],
    ['u-b', 'is-teh-b', 'dogrudan', true, 'tehlikeli · tek B'],
    ['u-c', 'is-az-c', 'dogrudan', true, 'az tehlikeli · tek C'],
    ['u-a', 'is-cok-multi', 'dogrudan', true, 'çok tehlikeli · çok uzman · A'],
    ['u-c', 'is-cok-multi', 'talep', false, 'çok tehlikeli · çok uzman · C (eşik altı)'],
    ['u-b', 'is-teh-multi', 'dogrudan', true, 'tehlikeli · çok uzman · B'],
    ['u-c', 'is-teh-multi', 'talep', false, 'tehlikeli · çok uzman · C (eşik altı)'],
    ['u-b', 'is-cok-tekB', 'eksik', false, 'çok tehlikeli · tek B (sınıf eşiği yok)'],
    ['u-yonuz', 'is-yonuz', 'dogrudan', true, 'yönetici + A uzman']
  ];
  SENARYOLAR.forEach(([kullaniciId, isyeriId, beklenenMod, yazilmali, etiket], sira) => {
    yukle();
    oturum(kullaniciId);
    const ad = 'DY-' + (sira + 1) + ' ' + etiket;
    const mod = Y.yazmaModu(isyeriId);
    ok(mod === beklenenMod, ad + ' · yazma modu', mod);
    const talepOnce = talepSayisi();
    const sonuc = D.personelKaydet({ id: '', isyeriId: isyeriId, adSoyad: ad, sicil: 'DY-' + (sira + 1), durum: 'aktif' });
    ok(personelVar(ad) === yazilmali, ad + ' · veri yazıldı mı', personelVar(ad));
    if (yazilmali) {
      ok(talepSayisi() === talepOnce, ad + ' · doğrudan yazmada talep oluşmadı');
    } else {
      ok(!!sonuc && sonuc.bekliyor === true && talepSayisi() === talepOnce + 1,
        ad + ' · onay kuyruğuna girdi', sonuc && sonuc.yetkiDurumu);
      if (beklenenMod === 'eksik') {
        ok(sonuc && sonuc.yetkiDurumu === 'eksik', ad + ' · "yetki eksik" durumu korundu',
          sonuc && sonuc.yetkiDurumu);
      }
    }
  });
}

/* ============================================================
   5) Yetkisiz doğrudan yazma sızması kapalı (regresyon)
   ============================================================ */
console.log('\n5) Atanmamış uzman doğrudan yazamaz (sızma regresyonu)');
yukle();
{
  oturum('u-c');
  /* OP-SEC-04 (F2-10 / A-1): is-sizma'ya görevlendirilmiş olan u-b'nin bu
     işyerinde VERİ ERİŞİMİ yoktur; görevlendirme tek başına onay yetkisi
     vermez. Bu yüzden is-sizma'da karar verebilecek UYGUN onaylayıcı kalmaz ve
     talep "eksik" durumunda kuyruğa girer (K-11: uygun onaylayıcı yoksa
     "eksik" korunur). Eskiden mod 'talep' dönüyordu çünkü kapsam dışı u-b
     "onay yetkilisi" sayılıyordu; bu A-1 açığıydı. "Doğrudan yazamaz"
     beklentisi aynen korunur. */
  const mod = Y.yazmaModu('is-sizma');
  ok(mod === 'eksik',
    'kapsamda olup görevlendirilmemiş uzman "dogrudan" yazamaz; kapsam dışı atama onaycı sayılmaz', mod);
  oturum('u-b');
  ok(Y.izin('onayla', 'is-sizma') === false,
    'kapsam dışı görevlendirilmiş uzman is-sizma için onay izni almaz');
  ok(Y.onayYetkisi({ isyeriId: 'is-sizma', kullaniciId: 'u-c' }) === false,
    'kapsam dışı görevlendirilmiş uzman is-sizma talebine karar veremez');
  oturum('u-c');
  const once = personelSayisi();
  const sonuc = D.personelKaydet({ id: '', isyeriId: 'is-sizma', adSoyad: 'DY-Sizma', durum: 'aktif' });
  ok(personelSayisi() === once && !personelVar('DY-Sizma'),
    'sızma denemesi veriyi değiştirmedi');
  ok(!!sonuc && sonuc.bekliyor === true, 'sızma denemesi talebe dönüştü');
  ok((D.al().talepler || []).some((talep) => talep.isyeriId === 'is-sizma' &&
    talep.kullaniciId === 'u-c'), 'talep doğru işyeri ve kullanıcıya yazıldı');

  oturum('u-a');
  ok(Y.yazmaModu('is-teh-b') === 'kapsam-disi',
    'veri kapsamı dışındaki işyerinde yazma reddedilir', Y.yazmaModu('is-teh-b'));
  const kapsamHatasi = hataMetni(() =>
    D.personelKaydet({ id: '', isyeriId: 'is-teh-b', adSoyad: 'DY-Kapsam-Disi' }));
  ok(/kapsamınızda değil/.test(kapsamHatasi) && !personelVar('DY-Kapsam-Disi'),
    'kapsam dışı yazma veriye dokunmadı', kapsamHatasi);
}


/* ============================================================
   6) Kurum (OSGB) izolasyonu
   ============================================================ */
console.log('\n6) Kurum izolasyonu: bayat/kurum dışı atama yetki üretmez');
yukle();
{
  oturum('u-k');
  const kapsam = Y.kapsam();
  ok(kapsam.indexOf('is-b') >= 0, 'kendi kurumunun işyeri kapsamda', kapsam.join(','));
  ok(kapsam.indexOf('is-cok-a') < 0,
    'kayıtta kalan kurum dışı işyeri kapsama girmez (bayat veri)', kapsam.join(','));
  ok(Y.kullaniciErisim(D.kullaniciBul('u-k')).indexOf('is-cok-a') < 0,
    'kullaniciErisim da aynı kurum sınırını uygular');
  ok(Y.yazmaModu('is-cok-a') === 'kapsam-disi', 'kurum dışı işyerinde yazma reddedilir',
    Y.yazmaModu('is-cok-a'));
  const kurumHatasi = hataMetni(() =>
    D.personelKaydet({ id: '', isyeriId: 'is-cok-a', adSoyad: 'DY-Kurum-Disi' }));
  ok(/kapsamınızda değil/.test(kurumHatasi) && !personelVar('DY-Kurum-Disi'),
    'kurum dışı yazma veriye dokunmadı', kurumHatasi);

  const yabanci = isyeriKaydi('is-yabanci');
  ok((yabanci.uzmanGorevlendirmeleri || []).length === 0,
    'kurum dışı görevlendirme depo katmanında düşürüldü',
    (yabanci.uzmanGorevlendirmeleri || []).map((a) => a.kullaniciId).join(','));
  ok(Y.onayDurumu('is-yabanci').uzmanlar.every((uzman) => String(uzman.kurumId) === 'kr-a'),
    'onay hesabına yalnız işyerinin kurumundaki uzman girebilir');

  /* Sınırlı yönetici kapsam dışı talebe karar veremez. */
  oturum('u-k');
  const talep = D.personelKaydet({ id: '', isyeriId: 'is-b', adSoyad: 'DY-KurumB', durum: 'aktif' });
  ok(!!talep && talep.bekliyor === true, 'kurum B işyerinde talep oluştu');
  oturum('u-yon-limit');
  ok(Y.izin('onayla', 'is-b') === false, 'sınırlı yönetici kapsam dışı işyerinde onay izni almaz');
  const onayHatasi = hataMetni(() => Y.talepOnayla(talep.talep.id, 'kapsam dışı'));
  ok(/onaylama yetkiniz yok/.test(onayHatasi), 'sınırlı yönetici kapsam dışı talebi onaylayamadı', onayHatasi);
  ok((D.talepBul(talep.talep.id) || {}).durum === 'bekliyor',
    'reddedilen onay denemesi talebi kapatmadı');
  ok(!Y.talepler(true).some((kayit) => kayit.id === talep.talep.id),
    'sınırlı yönetici kapsam dışı talebi kuyrukta görmez');
  oturum('u-sis');
  ok(Y.talepler(true).some((kayit) => kayit.id === talep.talep.id),
    'sistem geneli yetkili kuyruğun tamamını görür');
}

/* ============================================================
   7) Oturum / önbellek tazeliği
   ============================================================ */
console.log('\n7) Oturum tazeliği: eski yetki önbellekten sürmez');
yukle();
{
  oturum('u-b');
  ok(Y.yazmaModu('is-teh-b') === 'dogrudan', 'başlangıçta yetkili uzman doğrudan yazar');

  const b = D.kullaniciBul('u-b');
  b.uzmanSinifi = '';
  D.kaydet();
  ok(Y.yazmaModu('is-teh-b') !== 'dogrudan',
    'sınıf kaldırılınca aynı oturumda doğrudan yazma biter', Y.yazmaModu('is-teh-b'));
  b.uzmanSinifi = 'B';
  D.kaydet();

  b.rol = 'goruntuleyici';
  D.kaydet();
  ok(Y.yazmaModu('is-teh-b') === 'red', 'rol düşürülünce aynı oturumda yazma reddedilir',
    Y.yazmaModu('is-teh-b'));
  const rolHatasi = hataMetni(() => D.personelKaydet({ id: '', isyeriId: 'is-teh-b', adSoyad: 'DY-Rol' }));
  ok(/Görüntüleyici/.test(rolHatasi) && !personelVar('DY-Rol'),
    'düşürülen rolde gerçek yazma reddedildi', rolHatasi);
  b.rol = 'yetkili';
  D.kaydet();

  const iy = isyeriKaydi('is-teh-b');
  iy.uzmanGorevlendirmeleri = [{ kullaniciId: 'u-b', aktif: false }];
  ok(Y.yazmaModu('is-teh-b') === 'eksik',
    'görevlendirme kaldırılınca aynı oturumda doğrudan yazma biter', Y.yazmaModu('is-teh-b'));
  const oncekiSayi = personelSayisi();
  const sonuc = D.personelKaydet({ id: '', isyeriId: 'is-teh-b', adSoyad: 'DY-Kaldirildi' });
  ok(personelSayisi() === oncekiSayi && sonuc && sonuc.bekliyor === true,
    'kaldırılmış atama doğrudan yazmaz, talebe düşer');
}


/* ============================================================
   8) Onay kuyruğu: doğru onaylayan ve kendi talebini onaylama
   ============================================================ */
console.log('\n8) Onay kuyruğu');
yukle();
{
  oturum('u-c');
  const talep = D.personelKaydet({ id: '', isyeriId: 'is-cok-multi', adSoyad: 'DY-Onay', durum: 'aktif' });
  ok(!!talep && talep.bekliyor === true, 'eşik altı uzmanın yazımı kuyruğa girdi');
  ok(!personelVar('DY-Onay'), 'onaydan önce kayıt yazılmadı');

  const kendiHatasi = hataMetni(() => Y.talepOnayla(talep.talep.id, 'kendi'));
  ok(/Kendi oluşturduğunuz/.test(kendiHatasi), 'kendi talebini onaylama engellendi', kendiHatasi);

  oturum('u-b');
  ok(Y.onayYetkisi(D.talepBul(talep.talep.id)) === false,
    'o işyerinin onay yetkilisi olmayan uzman karar veremez');
  const yetkisiz = hataMetni(() => Y.talepOnayla(talep.talep.id, 'yetkisiz'));
  ok(/onaylama yetkiniz yok/.test(yetkisiz), 'yetkisiz onay denemesi reddedildi', yetkisiz);
  ok((D.talepBul(talep.talep.id) || {}).durum === 'bekliyor', 'yetkisiz deneme talebi kapatmadı');

  oturum('u-a');
  ok(Y.izin('onayla', 'is-cok-multi') === true, 'eşiği karşılayan A onay iznine sahip');
  Y.talepOnayla(talep.talep.id, 'dinamik yetki testi');
  ok(personelVar('DY-Onay'), 'onay sonrası kayıt uygulandı');
  ok((D.talepBul(talep.talep.id) || {}).durum === 'onaylandi', 'talep onaylandı olarak kapandı');

  /* Tehlikeli işyerinde B de onay yetkilisidir (eşik A/B). */
  oturum('u-c');
  const talep2 = D.personelKaydet({ id: '', isyeriId: 'is-teh-multi', adSoyad: 'DY-Onay2', durum: 'aktif' });
  oturum('u-b');
  ok(Y.izin('onayla', 'is-teh-multi') === true, 'tehlikeli işyerinde B onay yetkilisi');
  Y.talepOnayla(talep2.talep.id, 'ikinci onay');
  ok(personelVar('DY-Onay2'), 'ikinci talep de doğru onaylayanla uygulandı');
}

/* ============================================================
   9) Korunan davranışlar
   ============================================================ */
console.log('\n9) Korunan davranışlar (OSGB müdürü, sistem yöneticisi, sınırlı yönetici)');
yukle();
{
  oturum('u-osgb');
  ok(Y.yazmaModu('is-cok-a') === 'red', 'OSGB Müdürü yazma modunda salt okunur');
  ok(Y.izin('onayla', 'is-cok-a') === false, 'OSGB Müdürü onay kararı veremez');
  ok(Y.onayYetkisi({ isyeriId: 'is-cok-a', kullaniciId: 'u-a' }) === false,
    'OSGB Müdürü başkasının talebini onaylayamaz');
  const osgbHatasi = hataMetni(() =>
    D.personelKaydet({ id: '', isyeriId: 'is-cok-a', adSoyad: 'DY-OSGB' }));
  ok(/Salt okunur/.test(osgbHatasi) && !personelVar('DY-OSGB'), 'OSGB Müdürü yazamadı', osgbHatasi);

  oturum('u-gor');
  ok(Y.yazmaModu('is-teh-b') === 'red', 'Görüntüleyici yazma modunda reddedilir');

  oturum('u-sis');
  ok(Y.kapsam().length === (D.al().isyerleri || []).length,
    'Sistem Yöneticisi tüm işyerlerini görür', Y.kapsam().length);
  ok(Y.yazmaModu('is-cok-a') === 'dogrudan', 'Sistem Yöneticisi doğrudan yazma yetkisini korur');

  oturum('u-yon-limit');
  ok(Y.yazmaModu('is-cok-a') === 'dogrudan', 'sınırlı yönetici kendi işyerinde doğrudan yazar');
  D.personelKaydet({ id: '', isyeriId: 'is-cok-a', adSoyad: 'DY-Yonetici', durum: 'aktif' });
  ok(personelVar('DY-Yonetici'), 'sınırlı yöneticinin yazımı kaydedildi');
  const yonHatasi = hataMetni(() =>
    D.personelKaydet({ id: '', isyeriId: 'is-teh-b', adSoyad: 'DY-Yonetici-Disi' }));
  ok(/kapsamınızda değil/.test(yonHatasi) && !personelVar('DY-Yonetici-Disi'),
    'sınırlı yönetici kapsam dışına yazamadı', yonHatasi);
}

/* ============================================================
   10) Çok işyerli uzman: her işyeri ayrı değerlendirilir
   ============================================================ */
console.log('\n10) Çok işyerli uzman: işyeri bazlı bağımsız değerlendirme');
yukle();
{
  oturum('u-a');
  ok(Y.yazmaModu('is-cok-a') === 'dogrudan', 'A · birinci işyerinde doğrudan');
  ok(Y.yazmaModu('is-cok-multi') === 'dogrudan', 'A · ikinci işyerinde doğrudan');
  ok(Y.yazmaModu('is-teh-multi') === 'dogrudan', 'A · üçüncü işyerinde doğrudan');
  ok(Y.yazmaModu('is-az-c') === 'kapsam-disi', 'A · atanmadığı işyerinde kapsam dışı');
  ok(Y.yazmaModu('is-kapsamsiz') === 'kapsam-disi',
    'A · görevlendirildiği ama kapsamında olmayan işyerinde kapsam dışı');

  const kapsamsizDurum = Y.onayDurumu('is-kapsamsiz');
  ok(kapsamsizDurum.uyarilar.some((uyari) => uyari.kod === 'atama-kapsam'),
    'kapsam dışı görevlendirme tek uyarı kaynağından bildirilir',
    kapsamsizDurum.uyarilar.map((u) => u.kod).join(','));

  oturum('u-c');
  ok(Y.yazmaModu('is-az-c') === 'dogrudan', 'C · kendi tek uzmanlı işyerinde doğrudan');
  ok(Y.yazmaModu('is-cok-multi') === 'talep', 'C · çok tehlikeli işyerinde talebe düşer');
  ok(Y.yazmaModu('is-teh-multi') === 'talep', 'C · tehlikeli işyerinde talebe düşer');
}

console.log('\ndinamik_yetki_test: ' + (toplam - basarisiz) + '/' + toplam + ' geçti, ' +
  basarisiz + ' başarısız');
if (ISG.bulut && typeof ISG.bulut.durdur === 'function') { ISG.bulut.durdur(); }
pencere.close();
if (basarisiz) { process.exitCode = 1; }

