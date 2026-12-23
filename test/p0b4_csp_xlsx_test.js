/* İSG Takip Merkezi — P0-B.4: yerel XLSX + `script-src 'self'` + kademeli HSTS
   (YE-108 / YE-109)

   Statik denetimdir; canlı ağa istek GİTMEZ, hiçbir tarayıcı koşusu yapılmaz.
   Kanıtlananlar:
     1) index.html / 404.html içinde satır içi <script>, on*= olay özniteliği
        ve javascript: adresi YOKTUR (script-src 'self' ile uyumlu)
     2) _headers: Strict-Transport-Security var, max-age taşır, preload YOK
     3) XLSX yerel kopyası (assets/js/vendor/xlsx.full.min.js) doğrulanmıştır:
        boyut + SHA-256; yükleyici CDN değil yerel yolu kullanır
     4) _headers: script-src 'self'; cdn.jsdelivr.net referansı YOK
   Vendor dosyası yerleştirilememiş olsaydı 3. bölüm "ATLANDI" olarak raporlanır.

   Çalıştırma: node test/p0b4_csp_xlsx_test.js */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
const varMi = (goreli) => fs.existsSync(path.join(KOK, goreli));

let gecen = 0;
let kalan = 0;
function ok(kosul, ad, ek) {
  if (kosul) { gecen += 1; } else { kalan += 1; process.exitCode = 1; }
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (kosul || ek === undefined ? '' : ' [' + ek + ']'));
  return !!kosul;
}

/* Yerleştirilen gerçek dosyanın beklenen özeti (npm xlsx@0.18.5, dist/xlsx.full.min.js).
   Paket bütünlüğü: xlsx-0.18.5.tgz sha1 = 16711b9113c848076b8a177022799ad356eba7d0. */
const XLSX_SHA256 = 'c9506197caf809a075b6dee1da0d36fb19da7158ffe8a88e7b0c96c5d8623c99';
const XLSX_YOL = 'assets/js/vendor/xlsx.full.min.js';
const YUKLEYICI = 'assets/js/saglik-calisma-kitabi.js';

/* ---------- 1) HTML: satır içi script / olay özniteliği / javascript: ---------- */
const SAYFALAR = ['index.html', '404.html'];
for (const sayfa of SAYFALAR) {
  if (!varMi(sayfa)) { ok(false, '1) ' + sayfa + ' mevcut'); continue; }
  const html = dosyaOku(sayfa);

  const satirIci = [];
  const desen = /<script\b([^>]*)>/gi;
  let eslesme;
  while ((eslesme = desen.exec(html)) !== null) {
    const oznitelik = eslesme[1] || '';
    if (/\bsrc\s*=/i.test(oznitelik)) { continue; }
    const tur = /type\s*=\s*["']([^"']+)["']/i.exec(oznitelik);
    const veriTuru = tur && /json/i.test(tur[1]);
    if (!veriTuru) { satirIci.push(eslesme[0].slice(0, 80)); }
  }
  ok(satirIci.length === 0, '1) ' + sayfa + ' satır içi <script> içermez', satirIci.join(' | '));

  const olaylar = html.match(/\son[a-z]{2,}\s*=\s*["']/gi) || [];
  ok(olaylar.length === 0, '1) ' + sayfa + ' on*= olay özniteliği içermez', olaylar.slice(0, 3).join(' | '));

  const jsAdres = html.match(/javascript\s*:/gi) || [];
  ok(jsAdres.length === 0, '1) ' + sayfa + ' javascript: adresi içermez', jsAdres.slice(0, 3).join(' | '));

  /* P0-B.4b: statik HTML sayfalarında inline `<style>` bloğu ve `style="..."`
     özniteliği kalmadı (404 bloğu assets/css/404.css'e, index.html'deki üç
     öznitelik style.css sınıflarına taşındı). Uygulama JS'i hâlâ inline
     `style=` üretiyor (bkz. GECE-02-INLINE-STYLE-ENVANTERI.md); bu yüzden
     `_headers` içindeki 'unsafe-inline' bu görevde KALDIRILMADI. */
  const stilBlogu = html.match(/<style\b[^>]*>/gi) || [];
  ok(stilBlogu.length === 0, '1b) ' + sayfa + ' inline <style> bloğu içermez', stilBlogu.join(' | '));
  const stilOzelligi = html.match(/\sstyle\s*=\s*["']/gi) || [];
  ok(stilOzelligi.length === 0, '1b) ' + sayfa + ' style= özniteliği içermez',
    String(stilOzelligi.length) + ' eşleşme');
}

/* 1c) P0-B.4b: 404 kural gövdeleri ayrı CSS dosyasına birebir taşındı. */
if (varMi('assets/css/404.css')) {
  const yokCss = dosyaOku('assets/css/404.css');
  ok(/\.yok-sayfa\s*\{/.test(yokCss) &&
    /\.yok-sayfa\s+h1\s*\{[^}]*font-size:\s*24px/.test(yokCss) &&
    /\.yok-sayfa\s+\.dugme\s*\{[^}]*justify-self:\s*center/.test(yokCss),
    '1c) assets/css/404.css taşınan 404 kurallarını taşır');
  ok(/<link\s+rel="stylesheet"\s+href="assets\/css\/404\.css[^"]*"/.test(dosyaOku('404.html')),
    '1c) 404.html 404.css dosyasını bağlar');
  ok(!/assets\/css\/404\.css/.test(dosyaOku('index.html')),
    '1c) index.html 404.css yüklemez (gereksiz istek yok)');
} else {
  ok(false, '1c) assets/css/404.css mevcut');
}
ok(/\.bosluk-alt-12\s*\{[^}]*margin-bottom:\s*12px/.test(dosyaOku('assets/css/style.css')) &&
  /\.bosluk-ust-8\s*\{[^}]*margin-top:\s*8px/.test(dosyaOku('assets/css/style.css')),
  '1c) style.css taşınan yardımcı sınıfları tanımlar (bosluk-alt-12, bosluk-ust-8)');

/* ---------- 2) _headers: kademeli HSTS ---------- */
ok(varMi('_headers'), '2) _headers mevcut');
if (varMi('_headers')) {
  const basliklar = dosyaOku('_headers');
  const hsts = /Strict-Transport-Security:\s*([^\r\n]+)/i.exec(basliklar);
  ok(!!hsts, '2) _headers Strict-Transport-Security içerir');
  ok(!!hsts && /max-age=\d+/.test(hsts[1]), '2) HSTS max-age taşır', hsts ? hsts[1] : '-');
  ok(!!hsts && !/preload/i.test(hsts[1]), '2) HSTS preload içermez (pilot öncesi kademeli)',
    hsts ? hsts[1] : '-');
  ok(!!hsts && /includeSubDomains/i.test(hsts[1]), '2) HSTS includeSubDomains taşır',
    hsts ? hsts[1] : '-');
  ok(/style-src 'self' 'unsafe-inline'/i.test(basliklar),
    '2) style-src şimdilik korunuyor (ayrı temizlik adımı)');
  ok(/connect-src[^;]*https:\/\/\*\.supabase\.co/i.test(basliklar),
    '2) connect-src Supabase kuralı değişmedi');
}

/* ---------- 3) Yerel XLSX kopyası ---------- */
const vendorVar = varMi(XLSX_YOL);
if (!vendorVar) {
  /* DURDURMA/DÖNÜŞ KOŞULU: gerçek dosya yoksa sahte dosya üretilmez; bu bölüm
     atlanır ve rapor bunu açıkça söyler. */
  console.log('ATLANDI — vendor dosyası eksik: ' + XLSX_YOL);
} else {
  const icerik = fs.readFileSync(path.join(KOK, XLSX_YOL));
  const ozet = crypto.createHash('sha256').update(icerik).digest('hex');
  ok(icerik.length > 500000, '3) vendor xlsx.full.min.js tam dosya', icerik.length + ' bayt');
  ok(ozet === XLSX_SHA256, '3) vendor xlsx.full.min.js SHA-256 doğrulandı',
    ozet + (ozet === XLSX_SHA256 ? '' : ' (beklenen ' + XLSX_SHA256 + ')'));
  ok(varMi('assets/js/vendor/xlsx.LICENSE.txt'), '3) Apache-2.0 lisans metni vendor klasöründe');

  const yukleyici = dosyaOku(YUKLEYICI);
  ok(yukleyici.indexOf(XLSX_YOL) !== -1, '3) yükleyici yerel yolu kullanır');
  ok(!/cdn\.jsdelivr\.net/i.test(yukleyici), '3) yükleyicide CDN adresi kalmadı');
  ok(!/https?:\/\//i.test(yukleyici), '3) yükleyicide dış URL yok');
  ok(/assets\/js\/vendor\/xlsx\.full\.min\.js/.test(yukleyici) &&
    /createElement\('script'\)/.test(yukleyici),
    '3) modül hâlâ tembel (ihtiyaç anında) yüklenir');
  ok(!/<script[^>]+xlsx\.full\.min\.js/i.test(dosyaOku('index.html')),
    '3) xlsx vendor dosyası index.html kritik yolunda DOĞRUDAN yüklenmez');
}

/* ---------- 4) CSP: script-src 'self' ---------- */
if (varMi('_headers')) {
  const basliklar = dosyaOku('_headers');
  const cspSatiri = /Content-Security-Policy:\s*([^\r\n]+)/i.exec(basliklar) || ['', ''];
  ok(/script-src 'self'(;|\s|$)/.test(cspSatiri[1]), "4) CSP script-src 'self'",
    cspSatiri[1].slice(0, 80));
  ok(!/script-src[^;]*https?:/i.test(cspSatiri[1]), '4) CSP script-src dış kaynak izni vermez');
  if (vendorVar) {
    ok(!/cdn\.jsdelivr\.net/i.test(basliklar),
      '4) _headers içinde cdn.jsdelivr.net referansı YOK (vendor yerleştirildi)');
  } else {
    console.log('ATLANDI — _headers CDN izni korunuyor: vendor dosyası eksik');
  }
}

/* ---------- 5) Yayın kapısı: satıcı XLSX SHA-256 (varlık koşullu) ---------- */
const yayinDenetle = require(path.join(KOK, 'tools', 'yayin-denetle.js'));
ok(yayinDenetle.SATICI_XLSX_YOLU === XLSX_YOL && yayinDenetle.SATICI_XLSX_SHA256 === XLSX_SHA256,
  '5) yayin-denetle satıcı XLSX sabiti testtekiyle aynı');

const kutu = fs.mkdtempSync(path.join(os.tmpdir(), 'isg-p0b4-xlsx-'));
try {
  /* 5a) Değiştirilmiş kopya: paket reddedilmeli (vendor dosyası olmasa bile
     sahte dosya yazılabilir; kural dosyanın VARLIĞINA bağlıdır). */
  const sahteKok = path.join(kutu, 'sahte');
  fs.mkdirSync(path.join(sahteKok, 'assets', 'js', 'vendor'), { recursive: true });
  fs.writeFileSync(path.join(sahteKok, 'assets', 'js', 'vendor', 'xlsx.full.min.js'), 'sahte-xlsx');
  const sahteSonuc = yayinDenetle.denetle(sahteKok);
  ok(!sahteSonuc.tamam && sahteSonuc.hatalar.some((h) => h.includes('Satıcı XLSX özeti beklenenden farklı')),
    '5) değiştirilmiş satıcı XLSX yayın kapısında reddedildi',
    sahteSonuc.hatalar.filter((h) => h.includes('XLSX')).join(' | '));

  /* 5b) Vendor dosyası yoksa kural sessizce atlanır. */
  const bosKok = path.join(kutu, 'bos');
  fs.mkdirSync(bosKok, { recursive: true });
  const bosSonuc = yayinDenetle.denetle(bosKok);
  ok(!bosSonuc.hatalar.some((h) => h.includes('Satıcı XLSX')),
    '5) vendor dosyası olmayan pakette özet kuralı sessizce atlanır');

  /* 5c) Kaynak depodaki doğrulanmış kopya: özet hatası üretilmez. */
  if (vendorVar) {
    const dogruKok = path.join(kutu, 'dogru');
    fs.mkdirSync(path.join(dogruKok, 'assets', 'js', 'vendor'), { recursive: true });
    fs.copyFileSync(path.join(KOK, XLSX_YOL), path.join(dogruKok, XLSX_YOL));
    const dogruSonuc = yayinDenetle.denetle(dogruKok);
    ok(!dogruSonuc.hatalar.some((h) => h.includes('Satıcı XLSX')),
      '5) doğrulanmış kopya özet hatası üretmez',
      dogruSonuc.hatalar.filter((h) => h.includes('XLSX')).join(' | '));
    ok(dogruSonuc.bilgiler.some((b) => b.includes('satıcı XLSX SHA-256 doğrulandı')),
      '5) doğrulanmış kopya için bilgi satırı düşer');
  } else {
    console.log('ATLANDI — vendor dosyası eksik: doğru kopya kabulü sınanamadı');
  }
} finally {
  try { fs.rmSync(kutu, { recursive: true, force: true }); } catch (hata) { /* geçici klasör */ }
}

console.log('\nP0-B.4 CSP + yerel XLSX testi: ' + gecen + ' PASS, ' + kalan + ' FAIL');
process.exit(process.exitCode || 0);
