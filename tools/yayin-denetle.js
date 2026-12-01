/* İSG Takip Merkezi — yayın paketi güvenlik denetimi (R21)
   Kullanım:
     node tools/yayin-denetle.js            # yayin/ klasörünü denetler
     node tools/yayin-denetle.js <klasor>   # verilen klasörü denetler
     node tools/yayin-denetle.js <klasor> --sessiz

   Ne yapar: yayına giden paketin (a) istenmeyen dosya içermediğini,
   (b) düz metin parola / yabancı JWT / yerel yol / özel anahtar taşımadığını,
   (c) güvenlik başlıklarını ve robots kuralını içerdiğini,
   (d) index.html'in işaret ettiği varlıkların pakette bulunduğunu doğrular.

   Anon (public) Supabase anahtarı meşrudur: JWT'ler çözülür, yalnızca
   role != "anon" olan anahtarlar hata sayılır. Bu yüzden "eyJ" kelimesi
   tek başına yasak değildir; R20 §9.1-1'in amacı gerçek sır yakalamaktır.

   Çıkış kodu: 0 temiz, 1 denetim hatası, 2 kullanım/klasör hatası. */
'use strict';

const fs = require('fs');
const path = require('path');

const kok = path.resolve(__dirname, '..');

const ZORUNLU_DOSYALAR = [
  'index.html',
  '404.html',
  'manifest.webmanifest',
  '.nojekyll',
  '_headers',
  'robots.txt',
  'assets/css/style.css'
];

/* Pakette bulunması yasak üst düzey adlar. Kaynak depoda yaşayan ama
   yayına çıkmaması gereken her şey burada listelenir (R20 §9.1-2, F10). */
const YASAK_ADLAR = new Set([
  '.git',
  '.github',
  '.githooks',
  'node_modules',
  'tools',
  'test',
  'supabase',
  'package.json',
  'package-lock.json',
  'README.md',
  'KURULUM-BULUT.md',
  'KURULUM-SAGLIK-TAKIP.md',
  'PLAN-R4-SUPABASE.md',
  'PLAN-ONAY-CAKISMA.md',
  'OTONOM_GELISTIRME_RAPORU.md',
  'SAGLIK_TAKIBI_GOREV_RAPORU.md',
  'SON_CANLI_SISTEM_DOGRULAMA_RAPORU.md',
  'yayin',
  'yayin-eski-20261123',
  '.vscode'
]);

const METIN_UZANTILARI = new Set(['.html', '.css', '.js', '.json', '.webmanifest', '.txt', '.svg', '.md', '.xml']);

const SIR_DESENLERI = [
  { ad: 'düz metin parola ataması', desen: /\bsifre\s*:\s*['"][^'"\r\n]+['"]/g },
  { ad: 'Supabase secret anahtarı', desen: /\bsb_secret_[A-Za-z0-9_-]{10,}/g },
  { ad: 'özel anahtar bloğu', desen: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { ad: 'parolalı veritabanı adresi', desen: /\bpostgres(?:ql)?:\/\/[^\s@'"]+:[^\s@'"]+@/gi },
  { ad: 'yerel Windows yolu', desen: /[A-Za-z]:\\\\Users\\\\/g },
  { ad: 'yerel kullanıcı yolu', desen: /\/(?:Users|home)\/[A-Za-z0-9._-]+\//g }
];

const JWT_DESENI = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

function metinMi(dosya) {
  return METIN_UZANTILARI.has(path.extname(dosya).toLowerCase());
}

function tumDosyalar(klasor) {
  const liste = [];
  (function gez(yol) {
    for (const ad of fs.readdirSync(yol, { withFileTypes: true })) {
      const tam = path.join(yol, ad.name);
      if (ad.isDirectory()) { gez(tam); } else if (ad.isFile()) { liste.push(tam); }
    }
  })(klasor);
  return liste;
}

function jwtRolu(jeton) {
  try {
    const parca = jeton.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const dolgu = parca + '='.repeat((4 - (parca.length % 4)) % 4);
    const govde = JSON.parse(Buffer.from(dolgu, 'base64').toString('utf8'));
    return typeof govde.role === 'string' ? govde.role : '(rolsüz)';
  } catch (hata) {
    return '(çözülemedi)';
  }
}

function indexVarliklari(paket) {
  const sayfa = path.join(paket, 'index.html');
  if (!fs.existsSync(sayfa)) { return []; }
  const icerik = fs.readFileSync(sayfa, 'utf8');
  const desen = /\b(?:href|src)="([^"]+\.(?:js|css|svg|png|webmanifest|json))(?:[?#][^"]*)?"/gi;
  const eksik = [];
  let eslesme;
  const gorulen = new Set();
  while ((eslesme = desen.exec(icerik)) !== null) {
    const yol = eslesme[1];
    if (gorulen.has(yol)) { continue; }
    gorulen.add(yol);
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(yol) || yol.startsWith('/') || yol.startsWith('data:')) { continue; }
    if (!fs.existsSync(path.resolve(paket, yol))) { eksik.push(yol); }
  }
  return eksik;
}

function denetle(klasor) {
  const paket = path.resolve(klasor || path.join(kok, 'yayin'));
  const hatalar = [];
  const uyarilar = [];
  const bilgiler = [];

  if (!fs.existsSync(paket) || !fs.statSync(paket).isDirectory()) {
    return { paket, tamam: false, hatalar: ['Klasör bulunamadı: ' + paket], uyarilar, bilgiler, dosyaSayisi: 0, bayt: 0 };
  }

  const dosyalar = tumDosyalar(paket);
  const goreli = dosyalar.map((d) => path.relative(paket, d).replace(/\\/g, '/'));
  let bayt = 0;

  // 1) Zorunlu dosyalar
  for (const ad of ZORUNLU_DOSYALAR) {
    if (!fs.existsSync(path.join(paket, ad))) { hatalar.push('Zorunlu dosya yok: ' + ad); }
  }

  // 2) Yasak dosya/dizinler (üst düzey ad üzerinden)
  for (const ad of goreli) {
    const ust = ad.split('/')[0];
    if (YASAK_ADLAR.has(ust)) { hatalar.push('Pakette olmaması gereken yol: ' + ad); }
  }

  // 3) İçerik taraması
  for (const dosya of dosyalar) {
    const durum = fs.statSync(dosya);
    bayt += durum.size;
    if (!metinMi(dosya)) { continue; }
    const goreliAd = path.relative(paket, dosya).replace(/\\/g, '/');
    const metin = fs.readFileSync(dosya, 'utf8');

    for (const kural of SIR_DESENLERI) {
      kural.desen.lastIndex = 0;
      const eslesme = kural.desen.exec(metin);
      if (eslesme) {
        hatalar.push(kural.ad + ': ' + goreliAd + ' → ' + eslesme[0].slice(0, 60).replace(/\s+/g, ' '));
      }
    }

    JWT_DESENI.lastIndex = 0;
    let eslesme;
    while ((eslesme = JWT_DESENI.exec(metin)) !== null) {
      const jeton = eslesme[0];
      const rol = jwtRolu(jeton);
      if (rol === 'anon') {
        bilgiler.push('public anon anahtarı (kabul): ' + goreliAd);
      } else {
        hatalar.push('anon dışı JWT (role=' + rol + '): ' + goreliAd + ' → ' + jeton.slice(0, 24) + '…');
      }
    }
  }

  // 4) Güvenlik başlıkları
  const basliklar = path.join(paket, '_headers');
  if (fs.existsSync(basliklar)) {
    const metin = fs.readFileSync(basliklar, 'utf8').toLowerCase();
    const beklenen = [
      ['content-security-policy', 'CSP yok'],
      ["default-src 'self'", "CSP default-src 'self' yok"],
      ["frame-ancestors 'none'", "CSP frame-ancestors 'none' yok"],
      ["object-src 'none'", "CSP object-src 'none' yok"],
      ['x-content-type-options: nosniff', 'X-Content-Type-Options: nosniff yok'],
      ['x-frame-options:', 'X-Frame-Options yok'],
      ['referrer-policy:', 'Referrer-Policy yok'],
      ['permissions-policy:', 'Permissions-Policy yok']
    ];
    for (const [aranan, mesaj] of beklenen) {
      if (!metin.includes(aranan)) { hatalar.push('_headers: ' + mesaj); }
    }
    if (metin.includes("script-src 'self' 'unsafe-inline'") || metin.includes('script-src *')) {
      hatalar.push('_headers: script-src fazla gevşek (satır içi script veya * izni)');
    }
  }

  // 5) robots.txt
  const robots = path.join(paket, 'robots.txt');
  if (fs.existsSync(robots)) {
    const metin = fs.readFileSync(robots, 'utf8').toLowerCase();
    if (!/user-agent:\s*\*/.test(metin) || !/disallow:\s*\/\s*$/m.test(metin)) {
      hatalar.push('robots.txt: "User-agent: *" + "Disallow: /" beklenirdi');
    }
  }

  // 6) index.html varlık referansları
  for (const eksik of indexVarliklari(paket)) {
    hatalar.push('index.html referansı pakette yok: ' + eksik);
  }

  // 7) Beklenen büyüklük aralığı (R20 §9.1-4)
  const mb = bayt / (1024 * 1024);
  if (dosyalar.length < 20) { hatalar.push('Paket beklenenden küçük: ' + dosyalar.length + ' dosya'); }
  if (mb > 3) { hatalar.push('Paket beklenenden büyük: ' + mb.toFixed(2) + ' MB'); }
  if (!goreli.includes('assets/js/varsayilan-veri.js')) {
    uyarilar.push('assets/js/varsayilan-veri.js pakette yok — uygulama varsayılan verisiz açılır.');
  }

  return {
    paket,
    tamam: hatalar.length === 0,
    hatalar,
    uyarilar,
    bilgiler,
    dosyaSayisi: dosyalar.length,
    bayt
  };
}

function yazdir(sonuc) {
  console.log('Paket: ' + sonuc.paket);
  console.log('Dosya: ' + sonuc.dosyaSayisi + ' / ' + (sonuc.bayt / 1024).toFixed(1) + ' KB');
  for (const bilgi of sonuc.bilgiler) { console.log('  bilgi: ' + bilgi); }
  for (const uyari of sonuc.uyarilar) { console.log('  UYARI: ' + uyari); }
  if (sonuc.tamam) {
    console.log('SONUC: GECTI — paket yayına uygun (parola/sır, yasak dosya, başlık eksiği yok).');
    return;
  }
  console.log('SONUC: BASARISIZ — ' + sonuc.hatalar.length + ' sorun:');
  for (const hata of sonuc.hatalar) { console.log('  - ' + hata); }
}

function main() {
  const argumanlar = process.argv.slice(2);
  const sessiz = argumanlar.includes('--sessiz');
  const konum = argumanlar.find((a) => !a.startsWith('--'));
  const sonuc = denetle(konum);
  if (!sessiz) { yazdir(sonuc); }
  if (!sonuc.tamam) {
    if (sessiz) { for (const hata of sonuc.hatalar) { console.error('HATA: ' + hata); } }
    process.exit(sonuc.hatalar[0] && /Klasör bulunamadı/.test(sonuc.hatalar[0]) ? 2 : 1);
  }
  process.exit(0);
}

if (require.main === module) { main(); }

module.exports = { denetle, jwtRolu, ZORUNLU_DOSYALAR, YASAK_ADLAR };

