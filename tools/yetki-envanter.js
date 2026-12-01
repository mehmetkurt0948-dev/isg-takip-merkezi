/* İSG Takip Merkezi — yetki modeli envanteri (SALT OKUNUR, dry-run)
   Kullanım:
     node tools/yetki-envanter.js                    # tanıtım (demo) verisi üzerinde
     node tools/yetki-envanter.js --yedek yedek.json # gerçek bir JSON yedeği üzerinde
     node tools/yetki-envanter.js --json             # raporu JSON olarak bas

   Ne yapar: verilen veri kümesini UYGULAMANIN KENDİ modülleriyle (jsdom içinde)
   yükler, işyeri başına aktif uzman sayısını, uzman sınıfı (A/B/C) durumunu ve
   tehlike sınıfına göre onay yetkilisinin bulunup bulunmadığını sayar.

   Ne yapmaz: hiçbir dosyaya yazmaz, buluta bağlanmaz, localStorage'a dokunmaz,
   kayıt oluşturmaz/değiştirmez. Yetki modeli açılmadan önce hangi işyerlerinin
   tek uzmanlı (doğrudan yazma) olacağını ve kaç işyerinde onay yetkilisinin
   eksik kalacağını görmek içindir. */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const kok = path.resolve(__dirname, '..');
const argumanlar = process.argv.slice(2);

function arguman(ad) {
  const i = argumanlar.indexOf(ad);
  return i >= 0 ? argumanlar[i + 1] : null;
}

const yedekYolu = arguman('--yedek');
const jsonCikti = argumanlar.includes('--json');

/* Araç Faz 2'den (yetki motoru) ÖNCE de çalışabilmelidir: onay eşiği tablosu
   burada yerel olarak taşınır. Yetki motoru yayınlandığında aynı tabloyu
   ISG.yetki.ONAY_ESIGI olarak sunar ve araç onu tercih eder. */
const VARSAYILAN_ESIK = {
  cokTehlikeli: ['A'],
  tehlikeli: ['A', 'B'],
  az: ['A', 'B', 'C']
};

const dosyaOku = (goreli) => fs.readFileSync(path.join(kok, goreli), 'utf8');

/* Uygulamanın kendi script sırası index.html'den okunur; test araçlarıyla aynı
   yükleme yöntemi kullanılır ki envanter üretim koduyla birebir hesaplansın. */
function sayfaKur() {
  const indexMetni = dosyaOku('index.html');
  const scriptler = [];
  indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, (eslesme, yol) => {
    scriptler.push(yol);
    return eslesme;
  });
  const pencere = new JSDOM(indexMetni, {
    url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
  }).window;
  pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
    matches: false, media: sorgu, onchange: null,
    addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent() { return false; }
  }));
  pencere.scrollTo = () => {};
  pencere.HTMLElement.prototype.scrollIntoView = () => {};
  scriptler.forEach((yol) => pencere.eval(dosyaOku(yol)));
  return pencere;
}

/* Yedek dosyası: depo.iceAktar() ile okunan JSON yedeği ({veri:{...}}) ya da
   doğrudan veri nesnesi olabilir. İkisi de kabul edilir; veri uygulamanın
   veriTamamla() göçünden geçirilir. */
function veriHazirla(pencere) {
  if (yedekYolu) {
    const tam = path.resolve(process.cwd(), yedekYolu);
    if (!fs.existsSync(tam)) { throw new Error('Yedek dosyası bulunamadı: ' + tam); }
    const ham = JSON.parse(fs.readFileSync(tam, 'utf8'));
    const veri = ham && ham.veri ? ham.veri : ham;
    if (!veri || typeof veri !== 'object') { throw new Error('Yedek dosyası veri nesnesi içermiyor.'); }
    return { veri, kaynak: tam };
  }
  /* Demo (tanıtım) verisi: tools/demo-veri.js yalnızca test/geliştirme içindir. */
  pencere.eval(dosyaOku('tools/demo-veri.js'));
  if (typeof pencere.ISG.ORNEK_VERI !== 'function') {
    throw new Error('tools/demo-veri.js bir veri üreticisi yayınlamıyor (ISG.ORNEK_VERI).');
  }
  return { veri: pencere.ISG.ORNEK_VERI(), kaynak: 'tools/demo-veri.js (tanıtım verisi)' };
}

/* Aktif uzman sayılan kişiler: pasif hesap sayılmaz; rolü 'yetkili' (İSG uzmanı)
   ya da rol metni "uzman" içeren hesaplar uzman kabul edilir. Görüntüleyici ve
   yönetici onay yetkilisi sayılmaz.
   P0-A Görev 2: yetki.js ile AYNI kural — geçerli A/B/C sınıfı olmayan hesap
   uzman sayılmaz (fail-closed). Aksi hâlde rapor, sınıfı boş hesabı "uzman"
   gösterip doğrudan yazma varmış gibi yanıltıcı sonuç üretirdi. */
function sinifKodu(ISG, deger) {
  if (typeof ISG.uzmanSinifiKodu === 'function') { return ISG.uzmanSinifiKodu(deger); }
  const metin = String(deger === null || deger === undefined ? '' : deger).trim().toUpperCase();
  return metin && 'ABC'.indexOf(metin.charAt(0)) >= 0 ? metin.charAt(0) : '';
}

function uzmanRolu(kullanici) {
  if (!kullanici || kullanici.aktif === false) { return false; }
  const rol = String(kullanici.rol || '').toLocaleLowerCase('tr-TR');
  return rol === 'yetkili' || rol.indexOf('uzman') >= 0;
}

function uzmanMi(ISG, kullanici) {
  return uzmanRolu(kullanici) && !!sinifKodu(ISG, kullanici.uzmanSinifi);
}

function isyeriDurumu(ISG, isyeri, uzmanlar) {
  const kod = ISG.tehlikeSinifiKodu ? ISG.tehlikeSinifiKodu(isyeri.tehlikeSinifi) : '';
  const esik = (ISG.yetki && ISG.yetki.ONAY_ESIGI && ISG.yetki.ONAY_ESIGI[kod]) || VARSAYILAN_ESIK[kod] || [];
  const siniflar = uzmanlar.map((u) => sinifKodu(ISG, u.uzmanSinifi)).filter(Boolean);
  const uygun = siniflar.filter((sinif) => esik.indexOf(sinif) >= 0);
  let durum = 'uzman-yok';
  /* P0-A Görev 2: tek uzman da sınıf eşiğini karşılamak zorunda (yetki.js). */
  if (uzmanlar.length === 1) { durum = uygun.length ? 'tekUzman' : 'tekUzmanSinifEksik'; }
  else if (uzmanlar.length > 1) { durum = uygun.length ? 'onayli' : 'yetkiliEksik'; }
  return { kod: kod || '(tanımsız)', esik, uygun, durum };
}

(function main() {
  const pencere = sayfaKur();
  const ISG = pencere.ISG;
  const D = ISG.depo;

  const { veri, kaynak } = veriHazirla(pencere);
  D.yukle(JSON.parse(JSON.stringify(veri)));

  const tam = D.al();
  const isyerleri = tam.isyerleri || [];
  const kullanicilar = tam.kullanicilar || [];
  const uzmanlar = kullanicilar.filter((u) => uzmanMi(ISG, u));
  const sinifsizUzmanHesabi = kullanicilar.filter((u) => uzmanRolu(u) && !sinifKodu(ISG, u.uzmanSinifi)).length;

  const satirlar = isyerleri.map((isyeri) => {
    /* P0-A Görev 2: onay hesabı YALNIZ işyeri kaydındaki AKTİF görevlendirmeden
       gelir. Kullanıcının veri erişimi (isyerleri/tumIsyerleri) uzman saymaz. */
    const atamalar = (ISG.yetki && typeof ISG.yetki.atamaListesi === 'function')
      ? ISG.yetki.atamaListesi(isyeri)
      : (isyeri.uzmanGorevlendirmeleri || []);
    const aktifAtamalar = atamalar.filter((a) => a && a.aktif !== false);
    const liste = aktifAtamalar.map((a) => uzmanlar.filter(
      (u) => String(u.id) === String(a.kullaniciId)
    )[0]).filter(Boolean);
    const bilgi = isyeriDurumu(ISG, isyeri, liste);
    return {
      id: isyeri.id,
      ad: isyeri.ad || isyeri.kisaAd || isyeri.id,
      tehlikeSinifi: isyeri.tehlikeSinifi || '',
      kod: bilgi.kod,
      uzmanSayisi: liste.length,
      gorevlendirmeSayisi: aktifAtamalar.length,
      uzmanlar: liste.map((u) => (u.adSoyad || u.eposta || u.id) +
        ' [' + (sinifKodu(ISG, u.uzmanSinifi) || 'sınıf yok') + ']'),
      durum: bilgi.durum,
      esik: bilgi.esik
    };
  });

  const dagilim = {};
  satirlar.forEach((s) => { dagilim[s.kod] = (dagilim[s.kod] || 0) + 1; });
  const durumSayisi = {};
  satirlar.forEach((s) => { durumSayisi[s.durum] = (durumSayisi[s.durum] || 0) + 1; });

  const talepDurum = {};
  (tam.talepler || []).forEach((t) => { talepDurum[t.durum || '?'] = (talepDurum[t.durum || '?'] || 0) + 1; });

  /* Kullanıcı erişim denetimi (2.26.0 · rol ≠ kapsam). Her hesap için AÇIK
     işyeri atamaları, "tüm işyerleri" yetkisi ve bu sürümdeki erişim sonucu
     yazılır. Şifre, TC kimlik no ve sağlık verisi okunmaz/yazılmaz; yalnız
     kimlik, rol, kurum, atama listesi ve durum raporlanır. */
  function erisimOzeti(kullanici) {
    const tanim = ISG.yetki.rolTanimi(kullanici.rol);
    const acik = kullanici.tumIsyerleri === true;
    const atamalar = (kullanici.isyerleri || []).filter(Boolean);
    let erisim;
    if (ISG.yetki.tumunuGorur({
      kullaniciId: kullanici.id, rol: kullanici.rol,
      isyerleri: atamalar, tumIsyerleri: acik
    })) {
      erisim = 'tüm işyerleri';
    } else if (tanim.kurumKapsami) {
      erisim = kullanici.kurumId ? 'kendi kurumu' : 'ERİŞİM YOK (kurum yok)';
    } else {
      erisim = atamalar.length ? atamalar.length + ' işyeri' : 'ERİŞİM YOK (atama yok)';
    }
    return {
      id: kullanici.id,
      ad: kullanici.adSoyad || '',
      rol: tanim.id,
      kurum: kullanici.kurumId || '',
      isyerleri: atamalar,
      tumIsyerleri: acik,
      aktif: kullanici.aktif !== false,
      erisim
    };
  }

  const erisimSatirlari = kullanicilar.map(erisimOzeti);

  const rapor = {
    kaynak,
    kurum: (tam.ayarlar || {}).kurum || '',
    kurumKaydi: Array.isArray(tam.kurumlar) ? tam.kurumlar.length : 0,
    isyeriSayisi: isyerleri.length,
    kullaniciSayisi: kullanicilar.length,
    aktifUzmanSayisi: uzmanlar.length,
    sinifsizUzmanHesabi: sinifsizUzmanHesabi,
    gorevlendirmesizIsyeriSayisi: satirlar.filter((s) => s.gorevlendirmeSayisi === 0).length,
    tehlikeDagilimi: dagilim,
    onayDurumuDagilimi: durumSayisi,
    talepDurumu: talepDurum,
    atamasizHesapSayisi: erisimSatirlari.filter((u) => u.erisim.indexOf('ERİŞİM YOK') === 0).length,
    kullanicilar: erisimSatirlari,
    isyerleri: satirlar
  };

  if (jsonCikti) {
    console.log(JSON.stringify(rapor, null, 2));
  } else {
    const cizgi = '─'.repeat(66);
    console.log('YETKİ MODELİ ENVANTERİ (salt okunur)');
    console.log(cizgi);
    console.log('Kaynak            : ' + rapor.kaynak);
    console.log('Kurum (ayarlar)   : ' + (rapor.kurum || '(boş)'));
    console.log('Kurum kaydı       : ' + rapor.kurumKaydi +
      (rapor.kurumKaydi ? '' : '  → göç gerekir (Faz 1)'));
    console.log('İşyeri / kullanıcı: ' + rapor.isyeriSayisi + ' / ' + rapor.kullaniciSayisi);
    console.log('Aktif uzman       : ' + rapor.aktifUzmanSayisi +
      ' · sınıfı girilmemiş uzman hesabı: ' + rapor.sinifsizUzmanHesabi);
    console.log('Görevlendirme yok : ' + rapor.gorevlendirmesizIsyeriSayisi + ' işyeri');
    console.log('Tehlike dağılımı  : ' + JSON.stringify(dagilim));
    console.log('Onay durumu       : ' + JSON.stringify(durumSayisi));
    console.log('Talep durumu      : ' + JSON.stringify(talepDurum));
    console.log(cizgi);
    satirlar.forEach((s) => {
      const isaret = s.durum === 'tekUzman' ? 'doğrudan yazma'
        : (s.durum === 'onayli' ? 'onaylı (' + s.esik.join('/') + ')'
          : (s.durum === 'yetkiliEksik' ? 'ONAY YETKİLİSİ EKSİK (sınıf yetersiz)'
            : (s.durum === 'tekUzmanSinifEksik' ? 'SINIF EŞİĞİ EKSİK'
              : 'GÖREVLENDİRME YOK (doğrudan yazma kapalı)')));
      console.log('- ' + s.ad + '  [' + s.kod + ']  uzman: ' + s.uzmanSayisi + '  → ' + isaret);
      if (s.uzmanlar.length) { console.log('    ' + s.uzmanlar.join(' · ')); }
    });
    console.log(cizgi);
    console.log('Bilgi: ' + (durumSayisi.tekUzman || 0) +
      ' işyeri tek uzmanlı ve sınıf eşiği uygun → doğrudan yazma.');
    console.log('Bilgi: ' + (durumSayisi.yetkiliEksik || 0) +
      ' işyerinde tehlike sınıfına uygun uzman sınıfı yok; talepler "yetki eksik" kalır.');
    if (rapor.gorevlendirmesizIsyeriSayisi) {
      console.log(cizgi);
      console.log('Uyarı: ' + rapor.gorevlendirmesizIsyeriSayisi +
        ' işyerinde AKTİF uzman görevlendirmesi yok. 2.30.1 kuralı:');
      console.log('       görevlendirme yoksa doğrudan yazma YOKTUR; değişiklikler onay talebi');
      console.log('       olarak bekler (veri erişimi görevlendirme yerine geçmez).');
      console.log('       Tamamlama: İşyerleri → Düzenle → uzmanı işaretle → Kaydet.');
      console.log('       Uzman sınıfı: Kullanıcılar → Düzenle → A/B/C (otomatik atama yok).');
    }
    console.log(cizgi);
    console.log('KULLANICI ERİŞİMİ (2.26.0 · rol ≠ kapsam)');
    erisimSatirlari.forEach((u) => {
      console.log('- ' + u.id + (u.ad ? ' [' + u.ad + ']' : '') + ' · ' + u.rol +
        (u.aktif ? '' : ' · PASİF') +
        (u.kurum ? ' · kurum: ' + u.kurum : '') + ' → ' + u.erisim +
        (u.tumIsyerleri ? '  (açık "tüm işyerleri" yetkisi)' : '') +
        (u.isyerleri.length ? '  [' + u.isyerleri.join(', ') + ']' : ''));
    });
    if (rapor.atamasizHesapSayisi) {
      console.log(cizgi);
      console.log('Uyarı: ' + rapor.atamasizHesapSayisi +
        ' hesabın işyeri ataması yok; bu hesaplar girişte "İşyeri atamanız bulunmuyor" uyarısı görür.');
      console.log('       Atama, Kullanıcılar ve yetkiler ekranından yapılır (otomatik atama yapılmaz).');
    }
  }

  if (ISG.bulut && typeof ISG.bulut.durdur === 'function') { ISG.bulut.durdur(); }
  pencere.close();
})();
