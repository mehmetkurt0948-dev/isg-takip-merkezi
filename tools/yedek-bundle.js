/* İSG Takip Merkezi — tek dosyalık git yedeği (R21, R20 §6.3)
   Kullanım:
     npm run yedek                              # ../isg-yedek/isg-yedek-<tarih>.bundle
     node tools/yedek-bundle.js --hedef <dosya>  # verilen .bundle dosyası
     node tools/yedek-bundle.js --dogrula <dosya>

   Neden: .git klasörü zamanla bozulabilir, yanlışlıkla silinebilir veya
   disk arızasında kaybolabilir. `git bundle` tüm geçmişi (main + çalışma
   dalları, etiketler) TEK dosyada taşır; R20 §6.3'teki "depoyu klonlayarak
   geri dön" adımı bu dosyayla disksiz de yapılabilir hâle gelir.

   Çıkış kodu: 0 yedek alındı/doğrulandı, 1 dosya var veya git hatası,
   2 kullanım hatası. */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const kok = path.resolve(__dirname, '..');

function argumanDegeri(ad) {
  const konum = process.argv.indexOf(ad);
  if (konum === -1) { return null; }
  const deger = process.argv[konum + 1];
  if (!deger || deger.startsWith('--')) {
    console.error('HATA: ' + ad + ' için bir dosya yolu verilmedi.');
    process.exit(2);
  }
  return path.resolve(kok, deger);
}

function zamanDamgasi() {
  const d = new Date();
  const ikiHaneli = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + ikiHaneli(d.getMonth() + 1) + ikiHaneli(d.getDate()) +
    '-' + ikiHaneli(d.getHours()) + ikiHaneli(d.getMinutes());
}

function varsayilanHedef() {
  return path.resolve(kok, '..', 'isg-yedek', 'isg-yedek-' + zamanDamgasi() + '.bundle');
}

function dogrula(dosya) {
  if (!fs.existsSync(dosya)) {
    console.error('HATA: yedek dosyası bulunamadı: ' + dosya);
    process.exit(1);
  }
  try {
    const cikti = execFileSync('git', ['bundle', 'verify', dosya], { cwd: kok, encoding: 'utf8' });
    console.log(cikti.trim());
    console.log('SONUC: GECTI — ' + dosya + ' bütünlük doğrulamasından geçti.');
    process.exit(0);
  } catch (hata) {
    console.error('HATA: bundle doğrulanamadı.');
    if (hata.stdout) { console.error(String(hata.stdout)); }
    if (hata.stderr) { console.error(String(hata.stderr)); }
    process.exit(1);
  }
}

function yedekAl(dosya) {
  if (fs.existsSync(dosya)) {
    console.error('HATA: "' + dosya + '" zaten var; üzerine yazılmadı.');
    console.error('  Farklı bir --hedef verin veya dosyayı elle taşıyın.');
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(dosya), { recursive: true });

  try {
    execFileSync('git', ['bundle', 'create', dosya, '--all'], { cwd: kok, stdio: 'inherit' });
  } catch (hata) {
    console.error('HATA: git bundle oluşturulamadı (çıkış ' + (hata.status || '?') + ').');
    if (fs.existsSync(dosya)) {
      try { fs.unlinkSync(dosya); } catch (silmeHatasi) { /* yarım dosya kalabilir */ }
    }
    process.exit(1);
  }

  const boyut = (fs.statSync(dosya).size / (1024 * 1024)).toFixed(2);
  console.log('');
  console.log('Yedek hazır: ' + dosya + '  (' + boyut + ' MB)');
  console.log('Geri dönmek için (boş bir klasörde):');
  console.log('  git clone "' + dosya + '" isg-takip-merkezi');
  console.log('Doğrulamak için: node tools/yedek-bundle.js --dogrula "' + dosya + '"');
  dogrula(dosya);
}

const dogrulaHedef = argumanDegeri('--dogrula');
if (dogrulaHedef) { dogrula(dogrulaHedef); }

const hedef = argumanDegeri('--hedef') || varsayilanHedef();
if (path.extname(hedef).toLowerCase() !== '.bundle') {
  console.error('HATA: hedef dosya .bundle uzantılı olmalı: ' + hedef);
  process.exit(2);
}
yedekAl(hedef);
