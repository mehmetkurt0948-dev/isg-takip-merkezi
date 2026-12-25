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

   Çalıştırma: node test/p37_anonim_sablon_test.js */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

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
} finally {
  try { fs.rmSync(gecici, { recursive: true, force: true }); } catch (hata) { /* geçici klasör */ }
}
