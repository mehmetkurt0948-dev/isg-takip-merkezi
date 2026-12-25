/* İSG Takip Merkezi — yayın paketi üretimi (R21)
   Kullanım:
     npm run yayin                              # yayin/ klasörüne üretir
     node tools/yayin-hazirla.js --hedef <yol>  # verilen (boş) klasöre üretir
     node tools/yayin-hazirla.js --hedef <yol> --profil cloudflare

   Profiller (P0-B.6):
     github (VARSAYILAN): kaynaklar olduğu gibi kopyalanır; çıktı bayt-bayt
       kaynak ağaçla aynıdır (mevcut GitHub Pages davranışı korunur).
     cloudflare: kopyalama tamamlandıktan ve denetim başlamadan ÖNCE yalnız
       ÇIKTI KLASÖRÜNDE `assets/js/bulut-kimlik.js` ve `_headers` dosyaları
       `tools/cf-sablon/` altındaki izole pilot şablonlarıyla değiştirilir;
       ardından index.html'deki `bulut-kimlik.js?v=` damgası yeni içerikten
       (SHA-1/LF/ilk 8) yeniden hesaplanır. Kaynak depo değişmez.

   HER profilde (FAZ-3.7): gerçek kurum/kişi/sicil verisi taşıyan işyeri
   kontrol listeleri pakete girmez; `assets/js/kontrol-listeleri.js` anonim
   genel şablon setiyle (GENEL-01, GENEL-02) değiştirilir ve damgası yenilenir.
   Kaynak ağaçtaki işyeri seti değişmez; yalnız çıktı klasörü anonimdir.

   Sadece yayına giden dosyaları kopyalar. Paket dar tutulur: README,
   KURULUM belgeleri, tools/, test/, supabase/ ve depo dosyaları pakete
   GİRMEZ (R20 §4 F9/F10, §9.1-2). `_headers` ve `robots.txt` Cloudflare
   Pages kalıcılaştırmasının parçasıdır (R20 §7 Adım 10).

   Üretim sonunda paket otomatik denetlenir (tools/yayin-denetle.js).
   Denetim geçmezse çıkış kodu 1'dir; paket inceleme için yerinde bırakılır
   ama yüklenmemelidir.

   G2.10-D / D-1 güvenlik kuralı: hedef klasör ASLA silinmez ve üzerine
   yazılmaz. Klasör zaten varsa script hiçbir dosyaya dokunmadan anlaşılır
   bir hatayla sonlanır; --force benzeri bir seçenek bilinçli olarak yoktur. */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { denetle } = require('./yayin-denetle');

const kok = path.resolve(__dirname, '..');

const hedefArg = process.argv.indexOf('--hedef');
let hedef = path.join(kok, 'yayin');
if (hedefArg !== -1) {
  const deger = process.argv[hedefArg + 1];
  if (!deger || deger.startsWith('--')) {
    console.error('HATA: --hedef için bir klasör yolu verilmedi.');
    process.exit(2);
  }
  hedef = path.resolve(kok, deger);
}

const profilArg = process.argv.indexOf('--profil');
let profil = 'github';
if (profilArg !== -1) {
  const deger = process.argv[profilArg + 1];
  if (deger !== 'github' && deger !== 'cloudflare') {
    console.error('HATA: --profil yalnız "github" veya "cloudflare" olabilir.');
    process.exit(2);
  }
  profil = deger;
}

/* Hedef, depo kökünü veya üst klasörlerini hedefleyemez; aksi hâlde
   kopyalama işlemi kaynak ağacının içine yazabilir. */
if (hedef === kok || kok.startsWith(hedef + path.sep)) {
  console.error('HATA: hedef klasör depo kökü olamaz veya kökü kapsayamaz: ' + hedef);
  process.exit(2);
}

/* Hedef klasör kontrolü: herhangi bir silme, oluşturma veya kopyalama
   işleminden ÖNCE yapılır. Klasör varsa üretim hiç başlamaz. */
if (fs.existsSync(hedef)) {
  const goreli = path.relative(kok, hedef) || hedef;
  console.error('HATA: "' + goreli + '" klasörü zaten var; üretim durduruldu.');
  console.error('  Hiçbir dosya silinmedi, değiştirilmedi veya üzerine yazılmadı.');
  console.error('  Yeni paket üretmek için mevcut klasörü önce elle taşıyın veya');
  console.error('  yeniden adlandırın, sonra bu komutu tekrar çalıştırın.');
  process.exit(1);
}

const dosyalar = [
  'index.html',
  '404.html',
  'manifest.webmanifest',
  '.nojekyll',
  '_headers',
  'robots.txt'
];
const dizinler = ['assets'];

let adet = 0;
let bayt = 0;

function kopyala(kaynak, varis) {
  const durum = fs.statSync(kaynak);
  if (durum.isDirectory()) {
    fs.mkdirSync(varis, { recursive: true });
    for (const ad of fs.readdirSync(kaynak)) { kopyala(path.join(kaynak, ad), path.join(varis, ad)); }
    return;
  }
  fs.mkdirSync(path.dirname(varis), { recursive: true });
  fs.copyFileSync(kaynak, varis);
  adet += 1;
  bayt += durum.size;
}

/* Hedef klasörün varlığı yukarıda doğrulandı: buraya yalnızca hedef
   yokken gelinir, dolayısıyla aşağıdaki oluşturma mevcut bir paketi
   ezmez. */
fs.mkdirSync(hedef, { recursive: true });

for (const d of dosyalar) {
  if (fs.existsSync(path.join(kok, d))) { kopyala(path.join(kok, d), path.join(hedef, d)); }
}
for (const d of dizinler) {
  if (fs.existsSync(path.join(kok, d))) { kopyala(path.join(kok, d), path.join(hedef, d)); }
}

/* P0-B.6: cloudflare profili. Yalnız ÇIKTI KLASÖRÜNDE iki dosya değişir;
   kaynak depo ve github çıktısı bayt-bayt aynı kalır. Denetim bu adımdan
   SONRA çalışır; böylece yanlış şablon pakete girerse denetim yakalar. */
function icerikOzeti(dosyaYolu) {
  const metin = fs.readFileSync(dosyaYolu, 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha1').update(Buffer.from(metin, 'utf8')).digest('hex').slice(0, 8);
}

function olc(klasor) {
  let sayi = 0;
  let toplam = 0;
  (function gez(yol) {
    for (const ad of fs.readdirSync(yol, { withFileTypes: true })) {
      const tam = path.join(yol, ad.name);
      if (ad.isDirectory()) { gez(tam); }
      else if (ad.isFile()) { sayi += 1; toplam += fs.statSync(tam).size; }
    }
  })(klasor);
  return { sayi, toplam };
}

/* Önbellek koruması: `/assets/*` yıllık `immutable` önbelleklidir. Paket
   içinde içeriği değişen bir varlığın `?v=` damgası YENİ içerikten (SHA-1,
   LF normalizasyonu, ilk 8 karakter) yeniden hesaplanır; aksi hâlde tarayıcı
   eski dosyayı önbellekten okumaya devam ederdi. */
function damgaYenile(hedefKlasor, goreliYol) {
  const damga = icerikOzeti(path.join(hedefKlasor, ...goreliYol.split('/')));
  const desen = new RegExp('(' + goreliYol.replace(/[.]/g, '[.]') + ')([?][^"]*)?', 'g');
  for (const sayfa of ['index.html', '404.html']) {
    const tam = path.join(hedefKlasor, sayfa);
    if (!fs.existsSync(tam)) { continue; }
    const once = fs.readFileSync(tam, 'utf8');
    const sonra = once.replace(desen, '$1?v=' + damga);
    if (sonra !== once) { fs.writeFileSync(tam, sonra, 'utf8'); }
  }
  return damga;
}

/* FAZ-3.7 (HAZIR-SABLON-GIZLILIK-PLANI Faz A): gerçek kurum/kişi/sicil verisi
   taşıyan işyeri kontrol listeleri yayın paketine GİRMEZ. Paketlenen
   `assets/js/kontrol-listeleri.js` yerine `tools/cf-sablon/` altındaki anonim
   genel şablon seti (GENEL-01 Genel Dosya Kontrol Listesi, GENEL-02 Yıllık
   Çalışma Planı) kopyalanır. Bu değişim HER profilde yapılır: yayına çıkan
   paket anonim settir, kaynak ağaçtaki işyeri seti etkilenmez. */
const ANONIM_SABLON = path.join(kok, 'tools', 'cf-sablon', 'kontrol-listeleri.js');
if (!fs.existsSync(ANONIM_SABLON)) {
  console.error('HATA: Anonim kontrol listesi şablonu bulunamadı: tools/cf-sablon/kontrol-listeleri.js');
  console.error('  Üretmek için: node tools/kontrol-listesi.js olustur ' +
    '--kaynak=tools/cf-sablon/kontrol-listeleri-anonim --hedef=tools/cf-sablon/kontrol-listeleri.js');
  process.exit(1);
}
fs.copyFileSync(ANONIM_SABLON, path.join(hedef, 'assets', 'js', 'kontrol-listeleri.js'));
damgaYenile(hedef, 'assets/js/kontrol-listeleri.js');

if (profil === 'cloudflare') {
  const sablonKok = path.join(kok, 'tools', 'cf-sablon');
  const sablonlar = [
    { kaynak: path.join(sablonKok, 'bulut-kimlik.js'), hedef: path.join(hedef, 'assets', 'js', 'bulut-kimlik.js') },
    { kaynak: path.join(sablonKok, '_headers'), hedef: path.join(hedef, '_headers') }
  ];
  for (const sablon of sablonlar) {
    if (!fs.existsSync(sablon.kaynak)) {
      console.error('HATA: Cloudflare şablonu bulunamadı: ' + path.relative(kok, sablon.kaynak));
      process.exit(1);
    }
    fs.mkdirSync(path.dirname(sablon.hedef), { recursive: true });
    fs.copyFileSync(sablon.kaynak, sablon.hedef);
  }
  /* Önbellek koruması: bulut-kimlik.js içeriği değiştiği için index.html'deki
     `?v=` damgası yeni içerikten yeniden hesaplanır; aksi hâlde tarayıcı eski
     dosyayı önbellekten okumaya devam eder ve pilot proje kimliği devreye
     girmezdi. */
  damgaYenile(hedef, 'assets/js/bulut-kimlik.js');
  const yeniOlcum = olc(hedef);
  adet = yeniOlcum.sayi;
  bayt = yeniOlcum.toplam;
}

const kb = (bayt / 1024).toFixed(1);
console.log('Yayın paketi hazır: ' + path.relative(kok, hedef) + '/  (' + adet + ' dosya, ' + kb + ' KB)');
console.log('Profil: ' + profil);
console.log('Yüklenecekler: ' + fs.readdirSync(hedef).sort().join(', '));

const sonuc = denetle(hedef, { profil });
console.log('');
console.log('--- Paket denetimi (tools/yayin-denetle.js) ---');
console.log('Dosya: ' + sonuc.dosyaSayisi + ' / ' + (sonuc.bayt / 1024).toFixed(1) + ' KB');
for (const bilgi of sonuc.bilgiler) { console.log('  bilgi: ' + bilgi); }
for (const uyari of sonuc.uyarilar) { console.log('  UYARI: ' + uyari); }
for (const hata of sonuc.hatalar) { console.error('  HATA: ' + hata); }

if (!sonuc.tamam) {
  console.error('SONUC: BASARISIZ — paket YÜKLENMEMELİ (' + sonuc.hatalar.length + ' sorun).');
  process.exit(1);
}
console.log('SONUC: GECTI — paket yayına uygun.');

