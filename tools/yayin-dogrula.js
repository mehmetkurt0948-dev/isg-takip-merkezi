/* İSG Takip Merkezi — canlı yayın doğrulaması (R21: Cloudflare Pages)
   Kullanım:
     npm run yayin:dogrula                      # tek deneme
     npm run yayin:dogrula -- --bekle 300       # 5 dakika boyunca 15 sn'de bir dene
     npm run yayin:dogrula -- --adres https://isg.example.com/
     ISG_CANLI_ADRES=https://isg.example.com/ npm run yayin:dogrula

   Yaptığı iş: yayındaki index.html'i ve her JS/CSS dosyasını indirir, içerik
   özetini yerel dosyalarla karşılaştırır. "Push ettim ama kullanıcı eski kodu
   görüyor" durumunu (bayat deploy, eski önbellek, eksik yükleme) yakalar.

   Adres sırası: --adres > ISG_CANLI_ADRES > package.json "homepage".
   Not: homepage bu depoda GitHub Pages adresini taşımayabilir; Cloudflare
   Pages özel alan adı/Access önizleme adresi elle verilmelidir.

   Cloudflare Access koruması: doğrulama betiği kimlik doğrulayamaz. Access
   oturumu yoksa istek giriş sayfasına yönlenir; bu durum AYRI bir çıkış
   koduyla (3) bildirilir ve yeniden denenmez — aksi hâlde CI dakikalarca
   boşuna bekler.

   Çıkış kodu: 0 canlı = yerel, 1 sürüm uyuşmuyor, 2 adres/ağ hatası,
   3 Access kimlik doğrulaması gerekli. */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const kok = path.resolve(__dirname, '..');
const paket = JSON.parse(fs.readFileSync(path.join(kok, 'package.json'), 'utf8'));

const bekleArg = process.argv.indexOf('--bekle');
const bekleSaniye = bekleArg === -1 ? 0 : Number(process.argv[bekleArg + 1] || 0);
const adresArg = process.argv.indexOf('--adres');
const aralikSaniye = 15;

class AccessHatasi extends Error {}

function adresBicimle(deger) {
  const metin = String(deger || '').trim();
  if (!metin) { return null; }
  if (!/^https?:\/\//i.test(metin)) { return null; }
  try {
    const url = new URL(metin);
    return url.href.replace(/\/*$/, '/');
  } catch (hata) {
    return null;
  }
}

function yayinAdresi() {
  if (adresArg !== -1) {
    const verilen = adresBicimle(process.argv[adresArg + 1]);
    if (!verilen) {
      console.error('HATA: --adres geçerli bir http(s) adresi değil: ' + (process.argv[adresArg + 1] || '(boş)'));
      process.exit(2);
    }
    return verilen;
  }

  const ortam = adresBicimle(process.env.ISG_CANLI_ADRES);
  if (ortam) { return ortam; }

  if (paket.homepage) { return adresBicimle(paket.homepage); }

  let uzak = '';
  try {
    uzak = require('child_process')
      .execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: kok, encoding: 'utf8' })
      .trim();
  } catch (hata) {
    return null;
  }
  const eslesme = /github\.com[:/]([^/]+)\/([^/.]+)(?:\.git)?$/.exec(uzak);
  if (!eslesme) { return null; }
  return 'https://' + eslesme[1].toLowerCase() + '.github.io/' + eslesme[2] + '/';
}

function yerelOzet(dosyaYolu) {
  const metin = fs.readFileSync(dosyaYolu, 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha1').update(Buffer.from(metin, 'utf8')).digest('hex').slice(0, 8);
}

function varliklar(sayfa) {
  const icerik = fs.readFileSync(path.join(kok, sayfa), 'utf8');
  const liste = [];
  const desen = /\b(?:href|src)="([^"]+\.(?:js|css))(?:\?([^"]*))?"/gi;
  let eslesme;
  while ((eslesme = desen.exec(icerik)) !== null) {
    const yol = eslesme[1];
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(yol) || yol.startsWith('/')) { continue; }
    const tam = path.resolve(kok, yol);
    if (!fs.existsSync(tam)) { continue; }
    const damga = /(?:^|&)v=([^&]*)/.exec(eslesme[2] || '');
    liste.push({ yol, damga: damga ? damga[1] : null, ozet: yerelOzet(tam) });
  }
  return liste;
}

async function indir(adres) {
  const yanit = await fetch(adres, {
    cache: 'no-store',
    headers: { 'cache-control': 'no-cache', pragma: 'no-cache' },
    signal: AbortSignal.timeout(25000)
  });
  const govde = Buffer.from(await yanit.arrayBuffer());
  const sonAdres = yanit.url || adres;

  /* Cloudflare Access: oturum yoksa istek giriş sayfasına yönlenir ve
     fetch bunu 200 olarak döndürür. Bunu "içerik farklı" diye raporlamak
     yanıltıcı olur; ayrı hata sınıfıyla yukarı taşınır. */
  const accessBasligi = yanit.headers.get('cf-mitigated');
  const accessAdresi = /cloudflareaccess\.com|\/cdn-cgi\/access\//i.test(sonAdres);
  const accessSayfasi = /<title>[^<]{0,60}(cloudflare|access)[^<]{0,40}<\/title>/i.test(govde.toString('utf8').slice(0, 4000));
  if (accessBasligi === 'challenge' || accessAdresi || accessSayfasi) {
    throw new AccessHatasi('Access giriş sayfası döndü (kimlik doğrulaması gerekli): ' + sonAdres);
  }

  if (!yanit.ok) { throw new Error('HTTP ' + yanit.status + ' — ' + adres); }
  return govde;
}

async function tekDeneme(adres) {
  const satirlar = [];
  let tamam = true;

  const canliHtml = (await indir(adres + 'index.html?dogrulama=' + Date.now())).toString('utf8');
  const yerelListe = varliklar('index.html');
  const canliDamgalar = new Map();
  const desen = /\b(?:href|src)="([^"]+\.(?:js|css))(?:\?([^"]*))?"/gi;
  let eslesme;
  while ((eslesme = desen.exec(canliHtml)) !== null) {
    const damga = /(?:^|&)v=([^&]*)/.exec(eslesme[2] || '');
    canliDamgalar.set(eslesme[1], damga ? damga[1] : null);
  }

  for (const varlik of yerelListe) {
    const canliDamga = canliDamgalar.has(varlik.yol) ? canliDamgalar.get(varlik.yol) : '(yok)';
    let durum;
    if (canliDamga !== varlik.damga) {
      durum = 'HTML damgası farklı';
      tamam = false;
    } else {
      try {
        const canliIcerik = await indir(adres + varlik.yol + '?v=' + canliDamga + '&dogrulama=' + Date.now());
        const canliOzet = crypto.createHash('sha1')
          .update(Buffer.from(canliIcerik.toString('utf8').replace(/\r\n/g, '\n'), 'utf8'))
          .digest('hex').slice(0, 8);
        if (canliOzet === varlik.ozet) {
          durum = 'içerik aynı';
        } else {
          durum = 'İÇERİK FARKLI (canlı ' + canliOzet + ')';
          tamam = false;
        }
      } catch (hata) {
        durum = 'indirilemedi (' + hata.message + ')';
        tamam = false;
      }
    }
    satirlar.push({ yol: varlik.yol, yerel: varlik.damga, canli: canliDamga, durum });
  }

  return { tamam, satirlar };
}

async function main() {
  const adres = yayinAdresi();
  if (!adres) {
    console.error('Yayın adresi belirlenemedi.');
    console.error('  Çözüm: --adres https://... verin, ISG_CANLI_ADRES ortam değişkenini');
    console.error('  ayarlayın veya package.json içine "homepage" ekleyin.');
    process.exit(2);
  }

  console.log('Canlı adres: ' + adres);
  const bitis = Date.now() + Math.max(0, bekleSaniye) * 1000;
  let deneme = 0;

  for (;;) {
    deneme += 1;
    let sonuc;
    try {
      sonuc = await tekDeneme(adres);
    } catch (hata) {
      if (hata instanceof AccessHatasi) {
        console.error('Deneme ' + deneme + ': ' + hata.message);
        console.error('Bu adres Cloudflare Access ile korunuyor; betik oturum açamaz.');
        console.error('  Seçenekler:');
        console.error('  1) Access politikasında bu istemci için "Service Auth" tanımlayıp');
        console.error('     CF-Access-Client-Id / CF-Access-Client-Secret başlıklarını ekleyin');
        console.error('     (betikte henüz desteklenmiyor; eklenirse --adres ile birlikte kullanın).');
        console.error('  2) Doğrulamayı Access dışındaki önizleme adresinde çalıştırın.');
        console.error('  3) Elle: yayındaki js/css sürüm damgalarını index.html\'de karşılaştırın.');
        console.error('Çıkış kodu 3: sürüm uyuşmazlığı değil, kimlik doğrulama engeli.');
        process.exit(3);
      }
      sonuc = { tamam: false, hata: hata.message, satirlar: [] };
    }

    if (sonuc.tamam) {
      console.log('Deneme ' + deneme + ': canlı sürüm yerelle aynı (' + sonuc.satirlar.length + ' varlık doğrulandı).');
      for (const s of sonuc.satirlar) {
        console.log('  ' + s.yol.padEnd(34) + ' v=' + String(s.yerel).padEnd(10) + ' ' + s.durum);
      }
      process.exit(0);
    }

    const kalan = Math.round((bitis - Date.now()) / 1000);
    if (kalan <= 0) {
      console.error('Deneme ' + deneme + ': canlı sürüm hâlâ yerelle aynı değil.');
      if (sonuc.hata) { console.error('  ' + sonuc.hata); }
      for (const s of sonuc.satirlar) {
        console.error('  ' + s.yol.padEnd(34) + ' yerel v=' + String(s.yerel).padEnd(10) +
          'canlı v=' + String(s.canli).padEnd(10) + s.durum);
      }
      console.error('Olası nedenler: Cloudflare Pages derlemesi sürüyor, Direct Upload');
      console.error('yüklemesi tamamlanmadı, farklı bir ortam/proje adresi doğrulanıyor');
      console.error('veya push hiç gitmedi (git log origin/main..HEAD).');
      console.error('İpucu: yayin/ paketini yükledikten sonra _headers dosyasının da');
      console.error('yüklendiğini Cloudflare panelinde "Headers" sekmesinden doğrulayın.');
      process.exit(1);

    }

    console.log('Deneme ' + deneme + ': henüz eski sürüm servis ediliyor, ' +
      Math.min(aralikSaniye, kalan) + ' sn sonra tekrar denenecek (' + kalan + ' sn kaldı).');
    await new Promise((r) => setTimeout(r, Math.min(aralikSaniye, kalan) * 1000));
  }
}

main().catch((hata) => {
  console.error('Doğrulama hatası: ' + hata.message);
  process.exit(2);
});
