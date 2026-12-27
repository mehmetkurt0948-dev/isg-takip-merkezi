/* İSG Takip Merkezi — FAZ-3.7 anonim genel şablon seti testi
   Amaç: yayın paketine giren anonim kontrol listesi setinin (GENEL-01 Genel
   Dosya Kontrol Listesi, GENEL-02 Yıllık Çalışma Planı) gerçek kurum / kişi /
   sicil verisi taşımadığını, üretilmiş artefaktın kaynak JSON'larla tutarlı
   kaldığını ve tarayıcı tarafı yardımcılarının beklendiği gibi çalıştığını
   her `npm test` çalışmasında kanıtlamak.

   Kapsam:
     1-5   Kaynak JSON'lar (kimlik alanları boş, kod/ad, madde bütünlüğü)
     6-7   Üretilmiş artefakt kaynakla aynı (kayma kilidi)
     8-11  Tarayıcı tarafı: yükleme, sayılar, durum kodu, otomatik öneri yok
     12-14 Sızıntı desenleri (yapısal alan, kurumsal unvan, kişi kimliği)
     15-20 FAZ-4.3 hazır çalışma planı: GENEL-02'nin 29 maddesi plan
           faaliyetine dönüşür; ikinci yükleme mükerrer kayıt üretmez;
           eklenen madde düzenlenip silinebilir; OSGB Müdürü ve Görüntüleyici
           yükleyemez; kapsam dışı işyeri ve geçersiz yıl/şablon reddedilir.

   Çalıştırma: node test/p37_anonim_sablon_test.js */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
const KAYNAK_DIZIN = path.join(KOK, 'tools', 'cf-sablon', 'kontrol-listeleri-anonim');
const ARTEFAKT = path.join(KOK, 'tools', 'cf-sablon', 'kontrol-listeleri.js');

const {
  KIMLIK_ALAN_DESENLERI, KURUMSAL_UNVAN_DESENI, KISI_KIMLIK_DESENLERI
} = require(path.join(KOK, 'tools', 'yayin-denetle.js'));

process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});

function ok(kosul, ad, deger) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (deger ? ' [' + deger + ']' : ''));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'isg-anonim-sablon-'));

function maddeSayisi(sablon) {
  return (sablon.bolumler || []).reduce((toplam, bolum) => toplam + (bolum.maddeler || []).length, 0);
}

function kimlikAlanlariBos(sablon) {
  const bosAlanlar = ['duzenleyen', 'sicilNo', 'isyeriAdi', 'asilIsveren', 'kontrolTarihi', 'sonrakiKontrol'];
  return bosAlanlar.every((alan) => String(sablon[alan] || '') === '') &&
    Array.isArray(sablon.eslesme) && sablon.eslesme.length === 0;
}

try {
  // --- 1-5: Kaynak JSON'lar -------------------------------------------------
  const dosyalar = fs.readdirSync(KAYNAK_DIZIN).filter((ad) => ad.toLowerCase().endsWith('.json')).sort();
  ok(dosyalar.join(',') === 'GENEL-01.json,GENEL-02.json',
    'kaynak: yalnız iki anonim şablon dosyası var', dosyalar.join(','));

  const kayitlar = dosyalar.map((ad) => JSON.parse(fs.readFileSync(path.join(KAYNAK_DIZIN, ad), 'utf8')));
  ok(kayitlar.map((s) => s.kod).join(',') === 'GENEL-01,GENEL-02',
    'kaynak: kodlar GENEL-01 ve GENEL-02', kayitlar.map((s) => s.kod).join(','));
  ok(kayitlar.every(kimlikAlanlariBos),
    'kaynak: kimlik alanları (duzenleyen/sicilNo/isyeriAdi/asilIsveren/tarih/eslesme) boş');
  ok(kayitlar.every((s) => String(s.kaynak || '').trim() && String(s.ad || '').trim() &&
    maddeSayisi(s) > 0 && s.bolumler.every((b) => b.maddeler.every((m) => String(m.madde || '').trim()))),
  'kaynak: kaynak/ad tanımlı, bölüm ve maddeler dolu',
  kayitlar.map((s) => s.kod + '=' + maddeSayisi(s)).join(' '));
  ok(kayitlar.some((s) => s.ad === 'Genel Dosya Kontrol Listesi') &&
    kayitlar.some((s) => /Yıllık Çalışma Planı/.test(s.ad)),
  'kaynak: Genel Dosya Kontrol Listesi + Yıllık Çalışma Planı şablonları');

  // --- 6-7: Üretilmiş artefakt kaynakla aynı (kayma kilidi) ---------------
  const uretilen = path.join(gecici, 'kontrol-listeleri.js');
  const uretim = spawnSync(process.execPath, [
    'tools/kontrol-listesi.js', 'olustur',
    '--kaynak=tools/cf-sablon/kontrol-listeleri-anonim',
    '--hedef=' + uretilen
  ], { cwd: KOK, encoding: 'utf8' });
  ok(uretim.status === 0, 'üretim: olustur komutu çalıştı', 'status=' + uretim.status);
  const artefakt = fs.readFileSync(ARTEFAKT, 'utf8').replace(/\r\n/g, '\n');
  const yeniUretim = fs.readFileSync(uretilen, 'utf8').replace(/\r\n/g, '\n');
  ok(artefakt === yeniUretim,
    'kayma kilidi: tools/cf-sablon/kontrol-listeleri.js kaynakla birebir aynı',
    artefakt.length + ' = ' + yeniUretim.length);


  // --- 8-11: Tarayıcı tarafı ------------------------------------------------
  const pencere = {};
  vm.runInNewContext(artefakt, { window: pencere, console });
  const sablonlar = (pencere.ISG && pencere.ISG.KONTROL_LISTESI_SABLONLARI) || [];
  ok(sablonlar.length === 2,
    'tarayıcı: anonim set 2 şablon yüklüyor', String(sablonlar.length));
  ok(pencere.ISG.listeMaddeSayisi(pencere.ISG.listeSablonBul('GENEL-01')) === maddeSayisi(kayitlar[0]) &&
    pencere.ISG.listeMaddeSayisi(pencere.ISG.listeSablonBul('GENEL-02')) === maddeSayisi(kayitlar[1]),
  'tarayıcı: madde sayıları kaynakla aynı',
  sablonlar.map((s) => s.kod + '=' + pencere.ISG.listeMaddeSayisi(s)).join(' '));
  ok(pencere.ISG.listeDurumKod('') === 'incelenmedi' && pencere.ISG.listeDurumKod('VAR') === 'var' &&
    pencere.ISG.listeDurumKod('YOK') === 'eksik' && pencere.ISG.listeDurumKod('KD') === 'yok',
  'tarayıcı: işaret → durum dönüşümü korunuyor (boş işaret incelenmedi)');
  ok(pencere.ISG.listeEsleyenSablonlar({ ad: 'Örnek İşyeri' }).length === 0 &&
    pencere.ISG.listeEsleyenSablonlar({ ad: 'Genel' }).length === 0,
  'tarayıcı: anonim şablonlar işyeri adına göre otomatik önerilmiyor (eslesme boş)');

  // --- 12-14: Sızıntı desenleri --------------------------------------------
  const metinler = [['artefakt', artefakt]].concat(kayitlar.map((s) => ['JSON ' + s.kod, JSON.stringify(s)]));
  ok(metinler.every(([, metin]) => !KIMLIK_ALAN_DESENLERI.some((kural) => {
    kural.desen.lastIndex = 0;
    return kural.desen.test(metin);
  })), 'sızıntı: dolu kimlik alanı yok (duzenleyen/sicilNo/isyeriAdi/asilIsveren/eslesme)');
  ok(metinler.every(([, metin]) => { KURUMSAL_UNVAN_DESENI.lastIndex = 0; return !KURUMSAL_UNVAN_DESENI.test(metin); }),
    'sızıntı: kurumsal unvan yok (A.Ş. / Belediyesi / Daire Başkanlığı)');
  ok(metinler.every(([, metin]) => KISI_KIMLIK_DESENLERI.every((kural) => {
    kural.desen.lastIndex = 0;
    let eslesme;
    while ((eslesme = kural.desen.exec(metin)) !== null) {
      if (!kural.izinli(eslesme[1])) { return false; }
    }
    return true;
  })), 'sızıntı: kişi kimliği alanı yok (adSoyad / eposta / statik oturum etiketi)');

  // --- 15-20: FAZ-4.3 hazır çalışma planı (GENEL-02 → plan faaliyetleri) ----
  /* Şablon anonim settedir: bu bölüm kataloğu (`artefakt`: GENEL-01 + GENEL-02)
     gerçek `depo.js` ve `yetki.js` ile aynı pencerede yükler. Yazma yolu
     `yetki.js` sarmalayıcısından geçer; test için üretim kodu değiştirilmez. */
  function hataMetni(islev) {
    try { islev(); } catch (hata) { return (hata && hata.message) || String(hata); }
    return '';
  }
  const cekirdek = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
  const planPencere = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'https://localhost/', runScripts: 'outside-only'
  }).window;
  [artefakt, cekirdek('assets/js/varsayilan-veri.js'), cekirdek('assets/js/depo.js'),
    cekirdek('assets/js/yetki.js')].forEach((kod) => planPencere.eval(kod));
  const PISG = planPencere.ISG;
  const PD = PISG.depo;
  const PY = PISG.yetki;

  const planFikstur = PISG.BOS_VERI();
  planFikstur.kurumlar = [{ id: 'k1', ad: 'Kurum 1' }];
  planFikstur.isyerleri = [
    { id: 'iy1', ad: 'Plan İşyeri', kurumId: 'k1', tehlikeSinifi: 'tehlikeli', calisanSayisi: 50,
      uzmanGorevlendirmeleri: [], onayYetkilisiId: '' },
    { id: 'iy2', ad: 'Kapsam Dışı İşyeri', kurumId: 'k1', tehlikeSinifi: 'az', calisanSayisi: 10,
      uzmanGorevlendirmeleri: [], onayYetkilisiId: '' }
  ];
  planFikstur.kullanicilar = [
    { id: 'yt1', adSoyad: 'İşyeri Yetkilisi', eposta: 'yetkili@test.local', sifre: 'p1', rol: 'yonetici',
      kurumId: 'k1', isyerleri: ['iy1'], tumIsyerleri: false, aktif: true },
    { id: 'mud1', adSoyad: 'OSGB Müdürü', eposta: 'mudur@test.local', sifre: 'p1', rol: 'osgbMuduru',
      kurumId: 'k1', isyerleri: [], tumIsyerleri: false, aktif: true },
    { id: 'gor1', adSoyad: 'Görüntüleyici', eposta: 'gor@test.local', sifre: 'p1', rol: 'goruntuleyici',
      kurumId: 'k1', isyerleri: ['iy1'], tumIsyerleri: false, aktif: true }
  ];
  PD.yukle(JSON.parse(JSON.stringify(planFikstur)));
  PY.oturumAc(PD.kullaniciBul('yt1'));

  /* 15) Ön izleme: yazmadan sayar. */
  const ozetIlk = PISG.planSablonOzet(PY.gorunum(), 'iy1', 2027, 'GENEL-02');
  ok(!!ozetIlk && ozetIlk.gecerli === true && ozetIlk.toplam === 29 && ozetIlk.yeni === 29 &&
    ozetIlk.mevcut === 0 && ozetIlk.bolumler.length === 3 &&
    (PD.al().planlar || []).length === 0,
  'hazır plan: ön izleme 29 yeni faaliyet + 3 bölüm gösteriyor ve veriye yazmıyor',
  JSON.stringify({ yeni: ozetIlk.yeni, mevcut: ozetIlk.mevcut, bolum: ozetIlk.bolumler.length }));

  /* 16) Uygulama: 29 madde plan faaliyetine dönüşür. */
  const uygulama1 = PD.planSablonUygula('iy1', 2027, 'GENEL-02');
  const eklenenler = (PD.al().planlar || []).filter((plan) => plan.isyeriId === 'iy1');
  ok(!!uygulama1 && uygulama1.eklenen === 29 && uygulama1.atlanan === 0 && uygulama1.toplam === 29 &&
    uygulama1.kod === 'GENEL-02' && uygulama1.yil === 2027 && eklenenler.length === 29 &&
    uygulama1.idler.length === 29,
  'hazır plan: GENEL-02 maddelerinin tamamı (29) plan faaliyetine eklendi',
  'eklenen=' + (uygulama1 && uygulama1.eklenen) + ' / kayıt=' + eklenenler.length);

  const bolumSayilari = {};
  eklenenler.forEach((plan) => { bolumSayilari[plan.anaBaslik] = (bolumSayilari[plan.anaBaslik] || 0) + 1; });
  ok(Object.keys(bolumSayilari).length === 3 &&
    JSON.stringify(Object.keys(bolumSayilari).map((ad) => bolumSayilari[ad]).sort((a, b) => a - b)) ===
      JSON.stringify([9, 9, 11]),
  'hazır plan: bölüm adı ana başlık/grup oldu (9 + 9 + 11 madde)',
  Object.keys(bolumSayilari).map((ad) => ad + '=' + bolumSayilari[ad]).join(' | '));
  ok(eklenenler.every((plan) => plan.yil === 2027 && plan.durum === 'yapilacak' &&
    String(plan.faaliyet || '').trim().length > 0 && plan.sablon === 'GENEL-02' &&
    /^Yasal dayanak: /.test(plan.aciklama) && Number(plan.sira) > 0),
  'hazır plan: her kayıt yıl + durum + faaliyet + yasal dayanak taşıyor (normal plan kaydı)');

  /* Dönem işaretleri: her ay 12 ay, periyodik 3-6-9-12, 6 aylık 6-12, yıllık Ocak. */
  const herAy = eklenenler.filter((plan) => /HER AY/.test(plan.anaBaslik));
  const periyodik = eklenenler.filter((plan) => /PERİYODİK/.test(plan.anaBaslik));
  const yillik = eklenenler.filter((plan) => /YILDA BİR/.test(plan.anaBaslik));
  ok(herAy.every((plan) => plan.aylar.length === 12) &&
    periyodik.filter((plan) => !/6 aylık/.test(plan.aciklama))
      .every((plan) => JSON.stringify(plan.aylar) === '[3,6,9,12]') &&
    periyodik.filter((plan) => /6 aylık/.test(plan.aciklama))
      .every((plan) => JSON.stringify(plan.aylar) === '[6,12]') &&
    yillik.every((plan) => JSON.stringify(plan.aylar) === '[1]') &&
    herAy.length === 9 && periyodik.length === 9 && yillik.length === 11,
  'hazır plan: dönem işaretleri (her ay 12 · periyodik 3-6-9-12 · 6 aylık 6-12 · yıllık Ocak)',
  herAy.length + '/' + periyodik.length + '/' + yillik.length);
  ok(eklenenler.every((plan) => plan.takipTarihi === '' && PISG.planDurumu(plan).id === 'yapilacak'),
  'hazır plan: takip tarihi boş bırakıldı, kayıt kendiliğinden "Gecikti" olmuyor');
  /* 17) Mükerrer yükleme engeli (idempotent) + yıl bağımsızlığı. */
  const uygulama2 = PD.planSablonUygula('iy1', 2027, 'GENEL-02');
  ok(!!uygulama2 && uygulama2.eklenen === 0 && uygulama2.atlanan === 29 &&
    uygulama2.idler.length === 0 &&
    (PD.al().planlar || []).filter((plan) => plan.isyeriId === 'iy1' && plan.yil === 2027).length === 29,
  'hazır plan: aynı yıl + işyeri için ikinci çağrı mükerrer kayıt oluşturmadı (idempotent)',
  'eklenen=' + (uygulama2 && uygulama2.eklenen) + ' atlanan=' + (uygulama2 && uygulama2.atlanan));

  const uygulamaYeniYil = PD.planSablonUygula('iy1', 2028, 'GENEL-02');
  ok(!!uygulamaYeniYil && uygulamaYeniYil.eklenen === 29 &&
    (PD.al().planlar || []).filter((plan) => plan.isyeriId === 'iy1' && plan.yil === 2027).length === 29,
  'hazır plan: farklı yıl bağımsız yüklenir (2028 → 29 yeni madde, 2027 etkilenmedi)',
  'eklenen=' + (uygulamaYeniYil && uygulamaYeniYil.eklenen));

  /* 18) Eklenen madde düzenlenebilir, silinebilir; yeni madde eklenebilir. */
  const duzenlenecek = eklenenler[0];
  PD.planKaydet({ id: duzenlenecek.id, faaliyet: 'Saha turu (güncellendi)', durum: 'devam' });
  const duzenlenmis = (PD.al().planlar || []).filter((plan) => plan.id === duzenlenecek.id)[0] || {};
  ok(duzenlenmis.faaliyet === 'Saha turu (güncellendi)' && duzenlenmis.durum === 'devam' &&
    duzenlenmis.yil === 2027 && duzenlenmis.sablon === 'GENEL-02',
  'hazır plan: eklenen madde düzenlenebiliyor (kısmi güncelleme yıl ve kaynağı koruyor)',
  duzenlenmis.faaliyet);

  const silinecek = eklenenler[1];
  PD.planSil(silinecek.id);
  const yil2027 = () => (PD.al().planlar || [])
    .filter((plan) => plan.isyeriId === 'iy1' && plan.yil === 2027).length;
  ok(!(PD.al().planlar || []).some((plan) => plan.id === silinecek.id) && yil2027() === 28,
    'hazır plan: eklenen madde silinebiliyor (şablon kaydı kilitli değil)', 'kalan=' + yil2027());

  const elleEklenen = PD.planKaydet({
    isyeriId: 'iy1', yil: 2027, faaliyet: 'Elle eklenen faaliyet', durum: 'yapilacak', aylar: [5]
  });
  ok(!!elleEklenen && !!elleEklenen.id && yil2027() === 29,
    'hazır plan: şablon sonrası yeni plan maddesi eklenebiliyor', 'kayıt=' + yil2027());

  /* Silinen şablon maddesi ve metni değiştirilen madde ön izlemede yeniden
     "eklenecek" görünür (2 yeni); kalan 27 madde "zaten var" sayılır. */
  const ozetSon = PISG.planSablonOzet(PY.gorunum(), 'iy1', 2027, 'GENEL-02');
  ok(!!ozetSon && ozetSon.toplam === 29 && ozetSon.yeni === 2 && ozetSon.mevcut === 27,
    'hazır plan: ön izleme silinen/değiştirilen maddeyi "eklenecek", kalan 27 maddeyi "zaten var" sayıyor',
    JSON.stringify({ yeni: ozetSon.yeni, mevcut: ozetSon.mevcut }));

  /* 19) Yetki: salt okunur roller (OSGB Müdürü, Görüntüleyici) yükleyemez. */
  PY.oturumAc(PD.kullaniciBul('mud1'));
  const mudurHata = hataMetni(() => PD.planSablonUygula('iy1', 2027, 'GENEL-02'));
  ok(!!mudurHata && /Salt okunur/.test(mudurHata) && PY.degistirebilir('iy1') === false &&
    yil2027() === 29,
  'hazır plan: OSGB Müdürü (salt okunur) plan yükleyemiyor', mudurHata);

  PY.oturumAc(PD.kullaniciBul('gor1'));
  const goruntuHata = hataMetni(() => PD.planSablonUygula('iy1', 2027, 'GENEL-02'));
  ok(!!goruntuHata && /Görüntüleyici/.test(goruntuHata) && PY.degistirebilir('iy1') === false &&
    yil2027() === 29,
  'hazır plan: Görüntüleyici plan yükleyemiyor', goruntuHata);

  /* 20) Kapsam ve girdi denetimi (fail-closed). */
  PY.oturumAc(PD.kullaniciBul('yt1'));
  const kapsamHata = hataMetni(() => PD.planSablonUygula('iy2', 2027, 'GENEL-02'));
  const yilHata = hataMetni(() => PD.planSablonUygula('iy1', 1800, 'GENEL-02'));
  const kodHata = hataMetni(() => PD.planSablonUygula('iy1', 2027, 'OLMAYAN-SABLON'));
  ok(PY.degistirebilir('iy1') === true && PY.degistirebilir('iy2') === false &&
    /kapsamınızda değil/.test(kapsamHata) && /Plan yılı geçersiz/.test(yilHata) &&
    /şablonu bulunamadı/.test(kodHata) &&
    (PD.al().planlar || []).filter((plan) => plan.isyeriId === 'iy2').length === 0,
  'hazır plan: kapsam dışı işyeri ve geçersiz yıl/şablon reddedildi (kayıt yazılmadı)',
  [kapsamHata, yilHata, kodHata].join(' | '));

  /* 21) Arayüz uçtan uca: `#plan` sayfasındaki "Hazır çalışma planı" düğmesi
     diyaloğu açar; "Planı yükle" 29 maddeyi ekler ve tablo yeni yıla göre
     yenilenir. Sayfa üretim `index.html` + betikleriyle kurulur; yalnız
     kontrol listesi kataloğu anonim setle değiştirilir (GENEL-02 oradadır). */
  const sayfaHtml = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8');
  const sayfaPencere = new JSDOM(sayfaHtml, {
    url: 'https://localhost/#plan', runScripts: 'outside-only', pretendToBeVisual: true
  }).window;
  sayfaPencere.matchMedia = sayfaPencere.matchMedia || (() => ({
    matches: false, media: 'all', onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    dispatchEvent() { return false; }
  }));
  sayfaPencere.scrollTo = () => {};
  sayfaPencere.alert = () => {};
  sayfaPencere.confirm = () => true;
  sayfaPencere.HTMLElement.prototype.scrollIntoView = () => {};
  sayfaPencere.fetch = () => Promise.reject(new TypeError('test: ag kapali'));
  const sayfaBetikleri = [];
  sayfaHtml.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, (eslesme, yol) => {
    sayfaBetikleri.push(yol);
    return eslesme;
  });
  sayfaBetikleri.forEach((yol) => {
    sayfaPencere.eval(/kontrol-listeleri\.js$/.test(yol) ? artefakt : cekirdek(yol));
  });
  const SISG = sayfaPencere.ISG;
  const SD = SISG.depo;
  const SY = SISG.yetki;
  SD.yukle(JSON.parse(JSON.stringify(planFikstur)));
  SY.oturumAc(SD.kullaniciBul('yt1'));
  sayfaPencere.location.hash = '#plan';
  SISG.uygulama.girisSonrasi();
  const planBelge = sayfaPencere.document;
  const hazirDugme = planBelge.querySelector('#gorunum [data-islem="plan-hazir"]');
  ok(!!hazirDugme, 'arayüz: çalışma planı başlığında "Hazır çalışma planı" düğmesi çizildi');
  if (hazirDugme) { hazirDugme.click(); }
  const hazirDiyalog = planBelge.getElementById('planHazirDiyalog');
  const hazirSablon = planBelge.getElementById('planHazirSablon');
  ok(!!hazirDiyalog && hazirDiyalog.open === true && !!hazirSablon &&
    hazirSablon.value === 'GENEL-02' &&
    /Yıllık Çalışma Planı \(Genel\)/.test(hazirSablon.options[hazirSablon.selectedIndex].textContent || '') &&
    planBelge.getElementById('planHazirYil').value === String(new Date().getFullYear()) &&
    /29/.test(planBelge.getElementById('planHazirOnizleme').textContent || ''),
  'arayüz: diyalog işyeri + varsayılan yıl + GENEL-02 şablonu ve 29 maddelik ön izlemeyle açıldı',
  hazirSablon && hazirSablon.value);
  planBelge.getElementById('planHazirYil').value = '2027';
  planBelge.getElementById('planHazirForm').dispatchEvent(
    new sayfaPencere.Event('submit', { bubbles: true, cancelable: true }));
  const tabloSatir = planBelge.querySelectorAll('#planTablo tr').length;
  ok((SD.al().planlar || []).length === 29 &&
    SD.al().planlar.every((plan) => plan.isyeriId === 'iy1' && plan.yil === 2027) &&
    /İşyeri saha turu ve uygunsuzluk takibi/
      .test(planBelge.getElementById('planTablo').textContent || '') && tabloSatir >= 29,
  'arayüz: "Planı yükle" 29 maddeyi ekledi, tablo yeni yıla göre yenilendi',
  'satır=' + tabloSatir);
} finally {
  try { fs.rmSync(gecici, { recursive: true, force: true }); } catch (hata) { /* geçici klasör */ }
}

/* 21. adımdaki uygulama penceresi kendi zamanlayıcılarını bırakır; sonuç
   kesinleştikten sonra süreç açıkça kapatılır (diğer jsdom testleriyle aynı
   desen: sonuç kodu `process.exitCode` üzerinden taşınır). */
process.exit(process.exitCode || 0);
