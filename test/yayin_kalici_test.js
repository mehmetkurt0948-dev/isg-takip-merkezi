/* İSG Takip Merkezi — R21 kalıcılaştırma testi
   Amaç: R20 §7 Adım 10'da kararlaştırılan yayın sertleştirmelerinin kodda
   gerçekten durduğunu ve gerilemediğini her `npm test` çalışmasında kanıtlamak.

   Kapsam:
     1-4   _headers + robots.txt kaynakta ve doğru içerikte
     5-9   yayin-hazirla: paket üretimi, daraltılmış dosya listesi, otomatik denetim
     10-13 yayin-denetle: temiz paket geçer, anon JWT kabul, parola/service_role yakalanır
     14-15 Denetim eksik başlığı ve yasak dosyayı yakalar
     16-17 Var olan hedef klasör ezilmez (G2.10-D / D-1)
     18-19 post-commit: main'de otomatik push yok, push hatası yutulmaz
     20-21 CI: test → paket → (koşullu) canlı zinciri ve gizli dosya koruması
     22    yayin-dogrula: adres geçersiz kılma + Access ayrımı

   Çalıştırma: node test/yayin_kalici_test.js */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KOK = path.join(__dirname, '..');
const { denetle, jwtRolu } = require(path.join(KOK, 'tools', 'yayin-denetle.js'));

process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});

const oku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');

function ok(kosul, ad, deger) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (deger ? ' [' + deger + ']' : ''));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}

function diziMetni(liste) { return liste.join(' | '); }

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'isg-yayin-r21-'));
const paket = path.join(gecici, 'paket');

function temizle() {
  try { fs.rmSync(gecici, { recursive: true, force: true }); } catch (hata) { /* geçici klasör */ }
}

try {
  // --- 1-4: Kaynak dosyalar ----------------------------------------------
  const basliklar = oku('_headers');
  ok(basliklar.includes("default-src 'self'"), '_headers: CSP default-src self');
  ok(/frame-ancestors 'none'/.test(basliklar) && /object-src 'none'/.test(basliklar),
    '_headers: frame-ancestors/object-src none');
  ok(/x-content-type-options: nosniff/i.test(basliklar) && /referrer-policy:/i.test(basliklar) &&
    /permissions-policy:/i.test(basliklar) && /x-frame-options:/i.test(basliklar),
    '_headers: temel güvenlik başlıkları tam');
  ok(/User-agent:\s*\*/i.test(oku('robots.txt')) && /Disallow:\s*\/\s*$/m.test(oku('robots.txt')),
    'robots.txt: tüm botlara kapalı');

  // --- 5-9: Paket üretimi -------------------------------------------------
  const uretim = spawnSync(process.execPath, ['tools/yayin-hazirla.js', '--hedef', paket], {
    cwd: KOK, encoding: 'utf8'
  });
  const uretimCikti = (uretim.stdout || '') + (uretim.stderr || '');
  ok(uretim.status === 0, 'yayin-hazirla --hedef: çıkış 0', 'status=' + uretim.status);
  ok(/SONUC: GECTI/.test(uretimCikti), 'yayin-hazirla: otomatik denetim geçti');

  const paketDosyalar = (function gez(yol, liste) {
    for (const ad of fs.readdirSync(yol, { withFileTypes: true })) {
      const tam = path.join(yol, ad.name);
      if (ad.isDirectory()) { gez(tam, liste); } else { liste.push(path.relative(paket, tam).replace(/\\/g, '/')); }
    }
    return liste;
  })(paket, []);

  ok(!paketDosyalar.includes('README.md') && !paketDosyalar.includes('package.json'),
    'paket: README/package.json yok', diziMetni(paketDosyalar.filter((d) => !d.startsWith('assets/'))));
  ok(!paketDosyalar.some((d) => /^(tools|test|supabase|\.github)\//.test(d)),
    'paket: tools/test/supabase/.github yok');
  ok(paketDosyalar.includes('_headers') && paketDosyalar.includes('robots.txt') && paketDosyalar.includes('.nojekyll'),
    'paket: _headers + robots.txt + .nojekyll var');

  const temiz = denetle(paket);
  ok(temiz.tamam, 'denetle: temiz paket geçti', temiz.hatalar.length + ' hata');
  ok(temiz.bilgiler.some((b) => b.includes('anon')), 'denetle: public anon anahtarı kabul edildi');

  // --- 10-13: Kirli paket yakalama --------------------------------------
  const bozuk = path.join(gecici, 'bozuk');
  fs.mkdirSync(path.join(bozuk, 'assets', 'js'), { recursive: true });
  const govde = Buffer.from(JSON.stringify({ role: 'service_role', iss: 'supabase' }), 'utf8')
    .toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const sahteJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' + govde + '.abcdefghijklmnop';
  fs.writeFileSync(path.join(bozuk, 'assets', 'js', 'sizinti.js'),
    "const ayar = { sifre: 'gercek-parola-123' };\nconst anahtar = '" + sahteJwt + "';\n");
  fs.writeFileSync(path.join(bozuk, '_headers'), 'X-Test: 1\n');
  fs.writeFileSync(path.join(bozuk, 'robots.txt'), 'User-agent: *\nAllow: /\n');

  const kirli = denetle(bozuk);
  ok(!kirli.tamam, 'denetle: bozuk paket reddedildi');
  ok(kirli.hatalar.some((h) => h.includes('parola')), 'denetle: düz metin parola yakalandı');
  ok(kirli.hatalar.some((h) => h.includes('anon dışı JWT') && h.includes('service_role')),
    'denetle: service_role JWT yakalandı');
  ok(jwtRolu(sahteJwt) === 'service_role', 'jwtRolu: rol çözümlendi', jwtRolu(sahteJwt));

  // --- 14-15: Eksik başlık / yasak dosya --------------------------------
  const basliksiz = path.join(gecici, 'basliksiz');
  fs.cpSync(paket, basliksiz, { recursive: true });
  fs.rmSync(path.join(basliksiz, '_headers'));
  const eksikBaslik = denetle(basliksiz);
  ok(!eksikBaslik.tamam && eksikBaslik.hatalar.some((h) => h.includes('Zorunlu dosya yok: _headers')),
    'denetle: eksik _headers reddedildi');

  const yasakli = path.join(gecici, 'yasakli');
  fs.cpSync(paket, yasakli, { recursive: true });
  fs.mkdirSync(path.join(yasakli, 'test'), { recursive: true });
  fs.writeFileSync(path.join(yasakli, 'test', 'sir.md'), 'not');
  const yasakSonuc = denetle(yasakli);
  ok(!yasakSonuc.tamam && yasakSonuc.hatalar.some((h) => h.includes('olmaması gereken yol: test/')),
    'denetle: pakette test/ dizini reddedildi');

  // --- 16-17: Mevcut hedef klasör korunur -------------------------------
  const dolu = path.join(gecici, 'dolu');
  fs.mkdirSync(dolu, { recursive: true });
  fs.writeFileSync(path.join(dolu, 'korunmali.txt'), 'silinmemeli');
  const ikinci = spawnSync(process.execPath, ['tools/yayin-hazirla.js', '--hedef', dolu], {
    cwd: KOK, encoding: 'utf8'
  });
  ok(ikinci.status === 1, 'yayin-hazirla: var olan hedefte çıkış 1', 'status=' + ikinci.status);
  ok(fs.readFileSync(path.join(dolu, 'korunmali.txt'), 'utf8') === 'silinmemeli' &&
    fs.readdirSync(dolu).length === 1, 'yayin-hazirla: var olan klasöre dokunmadı');

  // --- 18-19: post-commit ----------------------------------------------
  const kanca = oku('.githooks/post-commit').replace(/\r\n/g, '\n');
  ok(/ISG_MAIN_OTOMATIK_PUSH/.test(kanca) && /dal" = "main"/.test(kanca),
    'post-commit: main dalı koruması var');
  ok(/exit 1/.test(kanca) && /push başarısız/i.test(kanca),
    'post-commit: push hatası sessizce yutulmuyor');

  // --- 20-21: CI zinciri ----------------------------------------------
  const isAkisi = oku('.github/workflows/kontrol.yml');
  ok(/yayin-paketi:/.test(isAkisi) && /needs: test/.test(isAkisi) &&
    /upload-artifact@v4/.test(isAkisi) && /include-hidden-files: true/.test(isAkisi),
    'CI: test → paket + gizli dosyalı artefakt');
  ok(/needs: yayin-paketi/.test(isAkisi) && /vars\.ISG_CANLI_ADRES/.test(isAkisi),
    'CI: canlı doğrulama paket sonrası ve adres tanımlıysa');

  // --- 22: Canlı doğrulama arayüzü -------------------------------------
  const dogrula = oku('tools/yayin-dogrula.js');
  ok(/--adres/.test(dogrula) && /ISG_CANLI_ADRES/.test(dogrula) && /class AccessHatasi/.test(dogrula),
    'yayin-dogrula: adres geçersiz kılma + Access ayrımı');
} finally {
  temizle();
}

