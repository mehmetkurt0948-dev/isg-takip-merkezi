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
     23-33 anonim şablon kuralı (FAZ-3.7): paket anonim set taşır, damga yenilenir,
           yapısal kimlik alanı / kurumsal unvan / kişi kimliği yakalanır,
           yanlış pozitif kilidi ve sözcük listesi katmanı

   Çalıştırma: node test/yayin_kalici_test.js */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KOK = path.join(__dirname, '..');
const crypto = require('crypto');
const {
  denetle, jwtRolu, KIMLIK_ALAN_DESENLERI, KURUMSAL_UNVAN_DESENI,
  KISI_KIMLIK_DESENLERI, yasakKelimeDeseni, sadelestir
} = require(path.join(KOK, 'tools', 'yayin-denetle.js'));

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

  // --- 23-33: Anonim şablon kuralı (FAZ-3.7) -----------------------------
  /* Paket gerçek kurum/kişi/sicil kimliği taşımamalıdır: yapısal kimlik
     alanları, kurumsal unvanlar, jenerik olmayan adSoyad/eposta alanları ve
     statik oturum etiketleri katman 1 kurallarıdır (muaf tutulamaz). */
  const anonimSet = fs.readFileSync(path.join(paket, 'assets', 'js', 'kontrol-listeleri.js'), 'utf8');
  ok(anonimSet.includes('GENEL-01') && anonimSet.includes('GENEL-02'),
    'paket: kontrol listeleri anonim genel şablon seti (GENEL-01, GENEL-02)');
  ok((anonimSet.match(/^    kod: /gm) || []).length === 2,
    'paket: paketteki kontrol listesi seti yalnız iki şablon içeriyor',
    String((anonimSet.match(/^    kod: /gm) || []).length));

  const icerikDamga = crypto.createHash('sha1')
    .update(Buffer.from(anonimSet.replace(/\r\n/g, '\n'), 'utf8')).digest('hex').slice(0, 8);
  const paketDamga = (fs.readFileSync(path.join(paket, 'index.html'), 'utf8')
    .match(/kontrol-listeleri\.js\?v=([a-f0-9]{8})/) || [])[1];
  ok(paketDamga === icerikDamga,
    'paket: kontrol listeleri damgası anonim içerikten yenilendi', paketDamga + ' = ' + icerikDamga);

  ok(!KIMLIK_ALAN_DESENLERI.some((kural) => { kural.desen.lastIndex = 0; return kural.desen.test(anonimSet); }),
    'paket: anonim sette dolu kimlik alanı yok');
  KURUMSAL_UNVAN_DESENI.lastIndex = 0;
  ok(!KURUMSAL_UNVAN_DESENI.test(anonimSet), 'paket: anonim sette kurumsal unvan yok');
  ok(KISI_KIMLIK_DESENLERI.every((kural) => {
    kural.desen.lastIndex = 0;
    let eslesme;
    while ((eslesme = kural.desen.exec(anonimSet)) !== null) {
      if (!kural.izinli(eslesme[1])) { return false; }
    }
    return true;
  }), 'paket: anonim sette jenerik olmayan kişi kimliği yok');

  const kimlikFikstur = (ad, dosyaAdi, icerik) => {
    const klasor = path.join(gecici, ad);
    fs.cpSync(paket, klasor, { recursive: true });
    fs.writeFileSync(path.join(klasor, 'assets', 'js', dosyaAdi), icerik);
    return denetle(klasor);
  };

  const duzenleyenSonuc = kimlikFikstur('fikstur-duzenleyen', 'sizinti-duzenleyen.js',
    "const sablon = { duzenleyen: 'Bir Isim', sicilNo: '' };\n");
  ok(!duzenleyenSonuc.tamam &&
    duzenleyenSonuc.hatalar.some((h) => h.includes('anonim şablon ihlali (şablon düzenleyeni)')),
    'kural: dolu duzenleyen alanı yakalandı');
  ok(!JSON.stringify(duzenleyenSonuc.hatalar).includes('Bir Isim'),
    'kural: hata mesajı eşleşen değeri yazmıyor');

  const unvanSonuc = kimlikFikstur('fikstur-unvan', 'sizinti-unvan.js',
    "const not = 'Örnek Kurum A.Ş. dosya kontrolü';\n");
  ok(!unvanSonuc.tamam &&
    unvanSonuc.hatalar.some((h) => h.includes('anonim şablon ihlali (kurumsal unvan)')),
    'kural: kurumsal unvan yakalandı');

  const adSoyadSonuc = kimlikFikstur('fikstur-adsoyad', 'sizinti-adsoyad.js',
    "const hesap = { adSoyad: 'Bir Isim', eposta: 'bir.isim@ornek.invalid' };\n");
  ok(!adSoyadSonuc.tamam &&
    adSoyadSonuc.hatalar.some((h) => h.includes('kişi kimliği ihlali (adSoyad alanı)')) &&
    adSoyadSonuc.hatalar.some((h) => h.includes('kişi kimliği ihlali (eposta alanı)')),
    'kural: jenerik olmayan adSoyad + eposta alanı yakalandı');

  ok(/<strong id="kullaniciAd">Yönetici<\/strong>/.test(
    fs.readFileSync(path.join(paket, 'index.html'), 'utf8')),
  'paket: statik #kullaniciAd jenerik "Yönetici" etiketi taşıyor');

  const statikAdSonuc = (() => {
    const klasor = path.join(gecici, 'fikstur-statik');
    fs.cpSync(paket, klasor, { recursive: true });
    const sayfa = path.join(klasor, 'index.html');
    fs.writeFileSync(sayfa, fs.readFileSync(sayfa, 'utf8')
      .replace('<strong id="kullaniciAd">Yönetici</strong>',
        '<strong id="kullaniciAd">Bir Isim</strong>'));
    return denetle(klasor);
  })();
  ok(!statikAdSonuc.tamam &&
    statikAdSonuc.hatalar.some((h) => h.includes('kişi kimliği ihlali (statik kullanıcı adı)')),
    'kural: statik #kullaniciAd gerçek adı yakalandı');

  /* Yanlış pozitif kilidi: üçlü operatördeki alan erişimi (kisi.adSoyad : '—')
     ve sütun etiketi (eposta: 'E-posta') ihlal sayılmaz. */
  const yanlisPozitifSonuc = kimlikFikstur('fikstur-temiz', 'temiz-ornek.js',
    "const hucre = (kisi) => '<td>' + kacis(kisi ? kisi.adSoyad : '—') + '</td>';\n" +
    "const sutunlar = { eposta: 'E-posta', rol: 'Rol', adSoyad: 'Ad soyad' };\n");
  ok(yanlisPozitifSonuc.tamam,
    'yanlış pozitif kilidi: alan erişimi ve sütun etiketi ihlal üretmiyor',
    yanlisPozitifSonuc.hatalar.slice(0, 2).join(' || '));

  ok(temiz.bilgiler.some((b) => b.includes('tools/yayin-yasak-kelimeler.json yok')),
    'katman 2: sözcük listesi dosyası yokken katman atlandı');

  const yasakKok = path.join(gecici, 'yasak-kok');
  fs.mkdirSync(path.join(yasakKok, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(yasakKok, 'tools', 'yayin-yasak-kelimeler.json'),
    JSON.stringify({ kelimeler: ['Örnek Kurum'] }), 'utf8');
  const yasakDesen = yasakKelimeDeseni(yasakKok);
  ok(!!yasakDesen && yasakDesen.test(sadelestir('Örnek Kurum kaydı')) &&
    !yasakDesen.test(sadelestir('başka bir metin')),
    'katman 2: küratörlü sözcük listesi Türkçe-duyarlı eşleşiyor');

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

