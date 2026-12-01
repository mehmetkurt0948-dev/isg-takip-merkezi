/* İSG Takip Merkezi — yayın paketi üretimi (R21)
   Kullanım:
     npm run yayin                              # yayin/ klasörüne üretir
     node tools/yayin-hazirla.js --hedef <yol>  # verilen (boş) klasöre üretir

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

const kb = (bayt / 1024).toFixed(1);
console.log('Yayın paketi hazır: ' + path.relative(kok, hedef) + '/  (' + adet + ' dosya, ' + kb + ' KB)');
console.log('Yüklenecekler: ' + fs.readdirSync(hedef).sort().join(', '));

const sonuc = denetle(hedef);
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

