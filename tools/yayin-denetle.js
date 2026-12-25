/* İSG Takip Merkezi — yayın paketi güvenlik denetimi (R21)
   Kullanım:
     node tools/yayin-denetle.js            # yayin/ klasörünü denetler
     node tools/yayin-denetle.js <klasor>   # verilen klasörü denetler
     node tools/yayin-denetle.js <klasor> --sessiz

   Ne yapar: yayına giden paketin (a) istenmeyen dosya içermediğini,
   (b) düz metin parola / yabancı JWT / yerel yol / özel anahtar taşımadığını,
   (c) güvenlik başlıklarını ve robots kuralını içerdiğini,
   (d) index.html'in işaret ettiği varlıkların pakette bulunduğunu,
   (e) satıcı XLSX kütüphanesi pakette VARSA SHA-256 özetinin doğrulanmış
       kaynak kopyayla aynı olduğunu (P0-B.4) doğrular,
   (f) GERÇEK kurum / kişi / sicil kimliği taşımadığını (FAZ-3.7 anonim şablon
       kuralı: yapısal kimlik alanları, kurumsal unvanlar, jenerik olmayan
       adSoyad/eposta/statik kullanıcı alanları; varsa sözcük listesi) doğrular.

   Anon (public) Supabase anahtarı meşrudur: JWT'ler çözülür, yalnızca
   role != "anon" olan anahtarlar hata sayılır. Bu yüzden "eyJ" kelimesi
   tek başına yasak değildir; R20 §9.1-1'in amacı gerçek sır yakalamaktır.

   Çıkış kodu: 0 temiz, 1 denetim hatası, 2 kullanım/klasör hatası. */
'use strict';

const crypto = require('crypto');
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

/* P0-B.4: satıcı XLSX kütüphanesi (SheetJS) yayına giden pakette bulunuyorsa
   kaynak depodaki doğrulanmış kopyayla BAYT BAYT aynı olmalıdır. Beklenen
   özet test/p0b4_csp_xlsx_test.js ile aynı sabittir. Dosya pakette YOKSA kural
   atlanır: kaynak ağaç ve testler vendor dosyası olmadan da paket üretebilir;
   varlık koşulu denetimi kırılgan yapmaz, yalnız değiştirilmiş/başka bir
   kopyanın yayına sızmasını engeller. */
const SATICI_XLSX_YOLU = 'assets/js/vendor/xlsx.full.min.js';
const SATICI_XLSX_SHA256 = 'c9506197caf809a075b6dee1da0d36fb19da7158ffe8a88e7b0c96c5d8623c99';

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

/* P0-B.6: dosya adı düzeyinde yasaklar. Üst düzey ad denetimi tek başına
   `assets/js/README.md` veya `assets/js/.env` gibi sızıntıları kaçırıyordu;
   aşağıdaki kurallar TAM göreli yolda her parçayı denetler. */
const YASAK_UZANTILAR = new Set([
  '.md', '.map', '.env', '.bak', '.sql', '.log', '.pem', '.key',
  '.ps1', '.sh', '.bat', '.cmd', '.ts'
]);
const YASAK_TAM_ADLAR = new Set([
  'package.json', 'package-lock.json', 'agents.md', 'claude.md',
  '.gitignore', '.gitattributes', '.env', '.env.local'
]);
const IZINLI_GIZLI_ADLAR = new Set(['.nojekyll']);
const YASAK_AD_DESENI = /^readme(?:$|[._-])/i;

/* Cloudflare pilot profili: yayına çıkan bulut kimliği YENİ BOŞ projeye
   işaret etmeli; eski GitHub Supabase projesinin kimliği pakette
   BULUNMAMALIDIR. */
const ESKI_PROJE_KIMLIGI = 'liosxpgtdbtpharkirmt';
const PILOT_ISARET = 'YENI-PILOT-PROJE';

const SIR_DESENLERI = [
  { ad: 'düz metin parola ataması', desen: /\bsifre\s*:\s*['"][^'"\r\n]+['"]/g },
  { ad: 'Supabase secret anahtarı', desen: /\bsb_secret_[A-Za-z0-9_-]{10,}/g },
  { ad: 'özel anahtar bloğu', desen: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { ad: 'parolalı veritabanı adresi', desen: /\bpostgres(?:ql)?:\/\/[^\s@'"]+:[^\s@'"]+@/gi },
  { ad: 'yerel Windows yolu', desen: /[A-Za-z]:\\\\Users\\\\/g },
  { ad: 'yerel kullanıcı yolu', desen: /\/(?:Users|home)\/[A-Za-z0-9._-]+\//g }
];

const JWT_DESENI = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

/* FAZ-3.7 (HAZIR-SABLON-GIZLILIK-PLANI §6): anonim şablon kuralı — yayına
   giden pakette GERÇEK kurum / kişi / sicil kimliği bulunmamalıdır.
   Katman 1a (yapısal alan): şablon çıktısındaki DOLU kimlik alanları
     (duzenleyen, sicilNo, isyeriAdi, asilIsveren, eslesme[...]).
   Katman 1b (kurumsal unvan): "… A.Ş.", "… Belediyesi", "Daire Başkanlığı".
   Katman 1 asla muaf tutulmaz ve kelime listesi gerektirmez.
   Hata mesajına eşleşen DEĞER YAZILMAZ: yalnız dosya adı + kural adı yazılır;
   aksi hâlde kimlik CI günlüğüne düşer, yani sızıntı raporlanırken yeniden
   üretilir. */
const KIMLIK_ALAN_DESENLERI = [
  { ad: 'şablon düzenleyeni', desen: /duzenleyen\s*:\s*["'][^"'\r\n]+["']/g },
  { ad: 'sicil numarası', desen: /sicilNo\s*:\s*["'][^"'\r\n]+["']/g },
  { ad: 'işyeri adı', desen: /isyeriAdi\s*:\s*["'][^"'\r\n]+["']/g },
  { ad: 'asıl işveren', desen: /asilIsveren\s*:\s*["'][^"'\r\n]+["']/g },
  { ad: 'eşleşme anahtarı', desen: /eslesme\s*:\s*\[\s*["'][^"'\r\n]+["']/g }
];

/* \b KULLANILMAZ: JavaScript'te \w ASCII'dir; Ş/İ/Ğ/Ü/Ö/Ç \w dışında kaldığı
   için /\bAŞ\b/ "BAŞKA" içinde eşleşir (Türkçe \b tuzağı). Sınır (?:\p{L})
   ve u bayrağı ile kurulur. */
const KURUMSAL_UNVAN_DESENI =
  /(?:^|[^\p{L}])(?:[\p{Lu}][\p{L}]*\s+(?:A\.Ş\.|Ltd\.\s*Şti\.|Limited\s+Şirketi)|[\p{Lu}][\p{Ll}]+\s+Belediyesi|Büyükşehir\s+Belediyesi|Daire\s+Başkanlığı)/gu;

/* A14: çalışan varsayılan yönetici hesabı jenerik anonim değerler taşır
   (ad: Yönetici, e-posta: yonetici@ornek.invalid — RFC 2606). Aşağıdaki izin
   listeleri dışındaki her DOLU değer gerçek kişi kimliği sayılır; "Ad soyad"
   bir sütun etiketidir (kişi adı değil). Bu desenler de katman 1'dir. */
const GENEL_AD_SOYAD = 'Yönetici';
const GENEL_EPOSTA = 'yonetici@ornek.invalid';
const GENEL_BAS_HARF = 'Y';
const GENEL_METIN_ETIKETLERI = new Set(['', GENEL_AD_SOYAD, 'Ad soyad', GENEL_BAS_HARF]);
const KISI_KIMLIK_DESENLERI = [
  /* Alan adları nesne literalinde iki nokta üst üste bitişik yazılır
     (`adSoyad: '…'`). Üçlü operatör (`kisi ? kisi.adSoyad : '—'`) yanlış
     pozitif üretmesin diye iki noktadan önce boşluk kabul edilmez. */
  {
    ad: 'adSoyad alanı',
    desen: /\badSoyad:\s*['"]([^'"\r\n]*)['"]/g,
    izinli: (deger) => GENEL_METIN_ETIKETLERI.has(deger.trim())
  },
  /* Yalnız gerçek adres görünümlü değerler ihlal sayılır; `eposta: 'E-posta'`
     gibi sütun etiketleri yanlış pozitif üretmez. */
  {
    ad: 'eposta alanı',
    desen: /\beposta:\s*['"]([^'"\r\n]*)['"]/g,
    izinli: (deger) => deger.indexOf('@') === -1 || deger.trim() === GENEL_EPOSTA
  },
  {
    ad: 'ayarlar.kullanici yedeği',
    desen: /ayarlar\.kullanici\s*\|\|\s*['"]([^'"\r\n]*)['"]/g,
    izinli: (deger) => GENEL_METIN_ETIKETLERI.has(deger.trim())
  },
  {
    ad: 'statik kullanıcı adı',
    desen: /id=["']kullaniciAd["'][^>]*>\s*([^<]*)</g,
    izinli: (deger) => GENEL_METIN_ETIKETLERI.has(deger.trim())
  },
  {
    ad: 'statik avatar baş harfi',
    desen: /id=["']kullaniciAvatar["'][^>]*>\s*([^<]*)</g,
    izinli: (deger) => deger.trim() === '' || deger.trim() === GENEL_BAS_HARF
  }
];

/* Katman 2 (sözcük listesi): gerçek kurum kısa adları depo dışında tutulan
   tools/yayin-yasak-kelimeler.json içinde elle küratörlenir (.gitignore).
   Dosya yoksa katman atlanır ve bu bilgi rapora yazılır. Muafiyet YALNIZ bu
   katman için geçerlidir; katman 1 asla muaf tutulmaz. */
const ANONIM_MUAF_DOSYALAR = new Map([]);

const TR_HARF = {
  'İ': 'i', 'I': 'i', 'ı': 'i', 'Ş': 's', 'ş': 's', 'Ğ': 'g', 'ğ': 'g',
  'Ü': 'u', 'ü': 'u', 'Ö': 'o', 'ö': 'o', 'Ç': 'c', 'ç': 'c'
};

function sadelestir(metin) {
  let cikti = '';
  for (const harf of String(metin)) { cikti += TR_HARF[harf] || harf; }
  return cikti.toLowerCase();
}

function yasakKelimeDeseni(kokDizin) {
  const yol = path.join(kokDizin, 'tools', 'yayin-yasak-kelimeler.json');
  if (!fs.existsSync(yol)) { return null; }
  let veri;
  try { veri = JSON.parse(fs.readFileSync(yol, 'utf8')); } catch (hata) { return null; }
  const kelimeler = ((veri && veri.kelimeler) || [])
    .map((k) => sadelestir(String(k)))
    .filter((k) => k.length >= 4);
  if (!kelimeler.length) { return null; }
  const kacis = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?:^|[^a-z0-9])(?:' + kelimeler.map(kacis).join('|') + ')(?![a-z0-9])');
}

function metinMi(dosya) {
  return METIN_UZANTILARI.has(path.extname(dosya).toLowerCase());
}

function sha256Dosya(dosya) {
  return crypto.createHash('sha256').update(fs.readFileSync(dosya)).digest('hex');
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

function denetle(klasor, secenekler) {
  const ayar = secenekler || {};
  const profil = ayar.profil === 'cloudflare' ? 'cloudflare' : 'github';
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

  // 1b) Satıcı XLSX bütünlüğü (P0-B.4) — yalnız dosya pakette VARSA denetlenir
  if (goreli.includes(SATICI_XLSX_YOLU)) {
    const ozet = sha256Dosya(path.join(paket, SATICI_XLSX_YOLU));
    if (ozet !== SATICI_XLSX_SHA256) {
      hatalar.push('Satıcı XLSX özeti beklenenden farklı: ' + SATICI_XLSX_YOLU +
        ' → ' + ozet.slice(0, 16) + '… (beklenen ' + SATICI_XLSX_SHA256.slice(0, 16) + '…)');
    } else {
      bilgiler.push('satıcı XLSX SHA-256 doğrulandı: ' + SATICI_XLSX_YOLU);
    }
  }

  // 2) Yasak dosya/dizinler: üst düzey ad + TAM göreli yol (alt klasörler dahil)
  for (const ad of goreli) {
    const parcalar = ad.split('/');
    if (YASAK_ADLAR.has(parcalar[0])) { hatalar.push('Pakette olmaması gereken yol: ' + ad); continue; }
    const altAd = parcalar[parcalar.length - 1];
    const altKucuk = altAd.toLowerCase();
    const uzanti = path.extname(altAd).toLowerCase();
    if (YASAK_UZANTILAR.has(uzanti)) {
      hatalar.push('Pakette olmaması gereken uzantı (' + uzanti + '): ' + ad);
      continue;
    }
    if (YASAK_TAM_ADLAR.has(altKucuk) || YASAK_AD_DESENI.test(altAd)) {
      hatalar.push('Pakette olmaması gereken dosya adı: ' + ad);
      continue;
    }
    const gizliParca = parcalar.find((parca) => parca.startsWith('.') && !IZINLI_GIZLI_ADLAR.has(parca));
    if (gizliParca) {
      hatalar.push('Pakette olmaması gereken gizli dosya/klasör: ' + ad);
      continue;
    }
  }

  // 2b) Anonim şablon sözcük listesi (FAZ-3.7) — dosya YOKSA katman atlanır
  const yasakKelime = yasakKelimeDeseni(kok);
  if (!yasakKelime) {
    bilgiler.push('tools/yayin-yasak-kelimeler.json yok — sözcük listesi katmanı atlandı (yapısal katman etkin).');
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

    /* 3b) Anonim şablon kuralı (FAZ-3.7) — eşleşen DEĞER hata mesajına
       yazılmaz; yalnız dosya adı ve kural adı raporlanır. */
    for (const kural of KIMLIK_ALAN_DESENLERI) {
      kural.desen.lastIndex = 0;
      if (kural.desen.exec(metin)) {
        hatalar.push('anonim şablon ihlali (' + kural.ad + '): ' + goreliAd);
      }
    }
    KURUMSAL_UNVAN_DESENI.lastIndex = 0;
    if (KURUMSAL_UNVAN_DESENI.exec(metin)) {
      hatalar.push('anonim şablon ihlali (kurumsal unvan): ' + goreliAd);
    }
    for (const kural of KISI_KIMLIK_DESENLERI) {
      kural.desen.lastIndex = 0;
      let kimlik;
      let ihlal = false;
      while ((kimlik = kural.desen.exec(metin)) !== null) {
        if (!kural.izinli(kimlik[1])) { ihlal = true; break; }
      }
      if (ihlal) {
        hatalar.push('kişi kimliği ihlali (' + kural.ad + '): ' + goreliAd);
      }
    }
    if (yasakKelime && !ANONIM_MUAF_DOSYALAR.has(goreliAd) && yasakKelime.test(sadelestir(metin))) {
      hatalar.push('anonim şablon ihlali (yasak kelime): ' + goreliAd);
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
      ['permissions-policy:', 'Permissions-Policy yok'],
      ['strict-transport-security:', 'Strict-Transport-Security yok'],
      ["script-src 'self'", "CSP script-src 'self' yok (dış betik izni beklenmiyor)"]
    ];
    for (const [aranan, mesaj] of beklenen) {
      if (!metin.includes(aranan)) { hatalar.push('_headers: ' + mesaj); }
    }
    if (metin.includes("script-src 'self' 'unsafe-inline'") || metin.includes('script-src *')) {
      hatalar.push('_headers: script-src fazla gevşek (satır içi script veya * izni)');
    }
    if (metin.includes('cdn.jsdelivr.net')) {
      hatalar.push('_headers: dış CDN izni (cdn.jsdelivr.net) kaldırılmamış');
    }
    /* P0-B.4: HSTS kademeli başlar; `preload` pilot canlı testten önce
       bilinçli olarak yoktur. Yönergeye `preload` eklenirse buraya takılır. */
    const hstsSatiri = /strict-transport-security:\s*([^\r\n]+)/i.exec(metin);
    if (hstsSatiri) {
      if (!/max-age=\d+/.test(hstsSatiri[1])) {
        hatalar.push('_headers: Strict-Transport-Security max-age taşımıyor');
      }
      if (/preload/i.test(hstsSatiri[1])) {
        hatalar.push('_headers: Strict-Transport-Security preload içeriyor (pilot öncesi eklenmemeli)');
      }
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

  // 8) Profil denetimi (P0-B.6)
  if (profil === 'cloudflare') {
    if (goreli.some((ad) => ad.split('/')[0] === 'tools')) {
      hatalar.push('cloudflare profili: tools/ klasörü pakete sızmış');
    }
    const kimlikYolu = path.join(paket, 'assets', 'js', 'bulut-kimlik.js');
    if (!fs.existsSync(kimlikYolu)) {
      hatalar.push('cloudflare profili: assets/js/bulut-kimlik.js pakette yok');
    } else {
      const kimlik = fs.readFileSync(kimlikYolu, 'utf8');
      if (kimlik.includes(ESKI_PROJE_KIMLIGI)) {
        hatalar.push('cloudflare profili: eski GitHub Supabase proje kimliği bulut-kimlik.js içinde');
      }
      if (!kimlik.includes(PILOT_ISARET)) {
        hatalar.push('cloudflare profili: bulut-kimlik.js pilot şablonu değil (' + PILOT_ISARET + ' işareti yok)');
      }
    }
    bilgiler.push('profil: cloudflare (izole pilot çıktısı)');
  } else {
    bilgiler.push('profil: github (varsayılan)');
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
  const profilArg = argumanlar.indexOf('--profil');
  const profil = profilArg !== -1 ? argumanlar[profilArg + 1] : '';
  const konum = argumanlar.find((a) => !a.startsWith('--') && a !== profil);
  const sonuc = denetle(konum, { profil });
  if (!sessiz) { yazdir(sonuc); }
  if (!sonuc.tamam) {
    if (sessiz) { for (const hata of sonuc.hatalar) { console.error('HATA: ' + hata); } }
    process.exit(sonuc.hatalar[0] && /Klasör bulunamadı/.test(sonuc.hatalar[0]) ? 2 : 1);
  }
  process.exit(0);
}

if (require.main === module) { main(); }

module.exports = {
  denetle, jwtRolu, ZORUNLU_DOSYALAR, YASAK_ADLAR, ESKI_PROJE_KIMLIGI, PILOT_ISARET,
  SATICI_XLSX_YOLU, SATICI_XLSX_SHA256,
  KIMLIK_ALAN_DESENLERI, KURUMSAL_UNVAN_DESENI, KISI_KIMLIK_DESENLERI,
  ANONIM_MUAF_DOSYALAR, sadelestir, yasakKelimeDeseni
};

