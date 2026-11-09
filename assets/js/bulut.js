/* İSG Takip Merkezi — bulut (Supabase) eşitleme katmanı
   Yerel kayıt her zaman çalışır. Proje adresi, anon anahtar ve oda kodu
   girildiğinde aynı veri buluttaki tek satırda tutulur; aynı oda kodunu
   kullanan tüm cihazlar aynı kayıtları görür.

   Tasarım notları:
   - Yerel depo (ISG.depo) çalışmaya devam eder; bulut onun üzerine çalışan
     bir eşitleme katmanıdır (çevrimdışı kullanım bozulmaz).
   - `guncelleme` alanı ISO 8601 zaman damgasıdır; sunucu saati kullanılmaz,
     böylece cihazlar arasında sıralama yapılabilir.
   - Satır tek olsa da birleştirme kayıt bazındadır: her kaydın `guncelleme`
     damgası ve silinen kayıtların mezar taşları (`veri.senkron`) karşılaştırılır.
     Böylece iki cihazın aynı anda eklediği kayıtlar birbirini silmez.
   - Birleştirme kuralı `ISG.depo.birlestir` içindedir; bu katman yalnızca
     aktarım, zamanlama ve durum bildirimini yönetir. */
(function (global) {
  'use strict';

  var ISG = global.ISG;

  var AYAR_ANAHTAR = 'isgtakip.bulut';
  var DURUM_ANAHTAR = 'isgtakip.bulut.durum';
  /* Kullanıcı bulut bağlantısını elle kestiyse siteye gömülü kimlik (varsa)
     açılışta otomatik bağlamak yerine bu tercih hatırlanır. */
  var KAPALI_ANAHTAR = 'isgtakip.bulut.kapali';
  var TABLO = 'isg_veri';
  var VARSAYILAN_ARALIK = 20;
  var ZAMAN_ASIMI = 15000;
  var GONDERME_GECIKMESI = 1500;
  /* Kendi gönderimimizden sonra olası eşzamanlı değişikliği toplamak için
     yapılan tek çekme gecikmesi. */
  var GONDERME_SONRASI_ARALIK = 1200;
  /* Koşullu yazma reddedilirse (başka cihaz yazdı) en fazla bu kadar kez
     "çek – birleştir – yeniden yaz" denenir. */
  var CAKISMA_DENEME = 2;
  /* Ardışık hatada katlanarak artan atlama; en yüksek kademe 2^4-1 = 15 tik
     atlanır (20 sn'lik aralıkla ~5 dk'da bir deneme). */
  var MAKS_ATLAMA = 4;
  var ATLAMA_HEDEFI = 0; /* son hesaplanan atlama hedefi (yalnızca ölçüm için) */
  /* Aynı anda tek istek koşulur. Giriş ekranı gibi "liste taze olmak zorunda"
     olan yerler, süren isteğin bitmesini bu kadar süre bekler (ms). Açılıştaki
     ilk indirme tüm kayıt taşır ve mobil bağlantıda birkaç saniye sürebilir. */
  var BOSLUK_BEKLEME_MS = 20000;
  var BOSLUK_YOKLAMA_MS = 100;

  var durum = {
    ayar: null,
    asama: 'kapali',
    hata: '',
    yerelZaman: '',
    sonUzakZaman: '',
    kirli: false,
    degisiklikNo: 0,
    sonCekme: '',
    sonGonderme: ''
  };

  var aboneler = [];
  var uygulaniyor = false;
  var istekSuruyor = false;
  var baglandi = false;
  var gondermeZamanlayici = null;
  var cekmeZamanlayici = null;
  var cekmeSonrasiZamanlayici = null;
  /* Ardışık hata sayısı ve bu yüzden atlanan yoklama turu (geri çekilme). */
  var ardicHata = 0;
  var atlananTick = 0;
  /* Koşullu yazmanın yakaladığı eşzamanlı değişiklik sayısı (tanı/ölçüm). */
  var cakismaSayisi = 0;

  /* ---------- Yardımcılar ---------- */

  function oku(anahtar) {
    try {
      var ham = global.localStorage.getItem(anahtar);
      return ham ? JSON.parse(ham) : null;
    } catch (hata) {
      return null;
    }
  }

  function yaz(anahtar, deger) {
    try {
      global.localStorage.setItem(anahtar, JSON.stringify(deger));
    } catch (hata) {
      /* kota/gizli mod: bulut ayarı yazılamazsa yerel kayıt sürer */
    }
  }

  function sil(anahtar) {
    try { global.localStorage.removeItem(anahtar); } catch (hata) { /* yok say */ }
  }

  /* Yapıştırılan adres `.../rest/v1` veya sonunda `/` içerebilir. */
  function temizUrl(deger) {
    var url = String(deger || '').trim().replace(/\s+/g, '');
    if (!url) { return ''; }
    if (!/^https?:\/\//i.test(url)) { url = 'https://' + url; }
    return url.replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
  }

  /* Oda kodu: küçük harf, boşluk yerine tire; adres içinde güvenli. */
  function temizOda(deger) {
    return String(deger || '').trim().toLocaleLowerCase('tr-TR')
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  }

  function zamanMetni(zaman) {
    if (!zaman) { return ''; }
    try {
      return new Date(zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    } catch (hata) {
      return '';
    }
  }

  function hazirMi() {
    return !!(durum.ayar && durum.ayar.url && durum.ayar.anahtar && durum.ayar.oda);
  }

  /* ---------- Siteye gömülü kimlik (bulut-kimlik.js) ---------- */

  /* Sitede hazır yapılandırma var mı? Doldurulmuş bir kimlik, hiçbir ayar
     girmeyen her cihazda otomatik bağlantı sağlar. */
  function kimlikOku() {
    var ham = global.ISG_KIMLIK;
    if (!ham) { return null; }
    var url = temizUrl(ham.url);
    var anahtar = String(ham.anahtar || '').trim();
    var oda = temizOda(ham.oda);
    if (!url || !anahtar || !oda) { return null; }
    return {
      url: url,
      anahtar: anahtar,
      oda: oda,
      otomatik: ham.otomatik !== false,
      aralik: Math.max(10, Math.min(300, Number(ham.aralik) || VARSAYILAN_ARALIK))
    };
  }

  function kimlikKapaliMi() {
    return !!oku(KAPALI_ANAHTAR);
  }

  /* Yerel ayar yoksa ve kullanıcı bağlantıyı elle kesmemişse siteye gömülü
     kimlik varsayılan ayar olarak devreye girer. Kimlik yerelde saklanmaz:
     site güncellenince yeni kimlik tüm cihazlarda geçerli olur. */
  function kimlikUygula() {
    if (durum.ayar || kimlikKapaliMi()) { return durum.ayar; }
    var kimlik = kimlikOku();
    if (kimlik) {
      durum.ayar = kimlik;
      durum.kimlikten = true;
    }
    return durum.ayar;
  }

  function kaydetDurum() {
    yaz(DURUM_ANAHTAR, {
      yerelZaman: durum.yerelZaman,
      sonUzakZaman: durum.sonUzakZaman,
      kirli: durum.kirli,
      sonCekme: durum.sonCekme,
      sonGonderme: durum.sonGonderme
    });
  }
  /* ---------- Durum yayını ---------- */

  function ozet() {
    var ayar = durum.ayar;
    if (!hazirMi()) {
      return {
        asama: 'kapali',
        metin: 'Yerel kayıt açık',
        ayrinti: 'Veriler yalnızca bu cihazda saklanır.',
        hata: false
      };
    }

    if (durum.asama === 'hata') {
      return {
        asama: 'hata',
        metin: 'Bulut bağlantısı yok · yerel kayıt',
        ayrinti: durum.hata || 'Bulut sunucusuna ulaşılamadı.',
        hata: true
      };
    }

    if (durum.asama === 'senkron') {
      return { asama: 'senkron', metin: 'Bulut eşitleniyor…', ayrinti: ayar.oda, hata: false };
    }

    var saat = zamanMetni(durum.sonGonderme || durum.sonCekme);
    return {
      asama: 'hazir',
      metin: 'Bulut kayıt açık' + (saat ? ' · ' + saat : ''),
      ayrinti: 'Oda: ' + ayar.oda +
        (durum.kimlikten ? ' · site varsayılanı' : '') +
        (durum.kirli ? ' · bekleyen değişiklik var' : ''),
      hata: false,
      kimlikten: !!durum.kimlikten
    };
  }

  function bildir() {
    var bilgi = ozet();
    aboneler.forEach(function (fn) {
      try { fn(bilgi); } catch (hata) { /* dinleyici hatası eşitlemeyi durdurmaz */ }
    });
  }

  function asama(yeni) {
    durum.asama = yeni;
    if (yeni !== 'hata') { durum.hata = ''; }
    /* Başarılı tur geri çekilmeyi sıfırlar: bağlantı düzeldiği anda
       yoklama yine yapılandırılan aralığa döner. */
    if (yeni === 'hazir') { ardicHata = 0; atlananTick = 0; ATLAMA_HEDEFI = 0; }
    bildir();
  }

  /* Ardışık hata sayısından yoklama atlama hedefi: 1 hata 1 tik, 2 hata 3 tik,
     3 hata 7 tik ... MAKS_ATLAMA kademesinde donar (katlanarak geri çekilme). */
  function atlamaHedefi() {
    return Math.min(MAKS_ATLAMA, Math.pow(2, Math.min(ardicHata, 8)) - 1);
  }

  function hataDurumu(hata, sessiz) {
    durum.asama = 'hata';
    ardicHata = Math.min(8, ardicHata + 1);
    atlananTick = 0;
    ATLAMA_HEDEFI = atlamaHedefi();
    durum.hata = (hata && hata.message) || 'Bulut bağlantısı kurulamadı.';
    bildir();
    if (!sessiz && ISG.bicim && typeof ISG.bicim.bildir === 'function') {
      ISG.bicim.bildir(durum.hata, 'hata');
    }
  }

  function bildirBasari(mesaj) {
    if (ISG.bicim && typeof ISG.bicim.bildir === 'function') {
      ISG.bicim.bildir(mesaj, 'basari');
    }
  }

  /* ---------- HTTP ---------- */

  function istek(yol, secenekler) {
    var secenek = secenekler || {};
    if (typeof global.fetch !== 'function') {
      return Promise.reject(new Error('Tarayıcı bulut bağlantısını desteklemiyor.'));
    }

    var basliklar = {
      apikey: durum.ayar.anahtar,
      Authorization: 'Bearer ' + durum.ayar.anahtar,
      Accept: 'application/json'
    };
    var istekSecenek = {
      method: secenek.method || 'GET',
      headers: basliklar,
      cache: 'no-store'
    };

    if (secenek.body) {
      basliklar['Content-Type'] = 'application/json';
      istekSecenek.body = JSON.stringify(secenek.body);
    }
    if (secenek.prefer) { basliklar.Prefer = secenek.prefer; }

    var kontrol = null;
    if (typeof global.AbortController === 'function') {
      kontrol = new global.AbortController();
      istekSecenek.signal = kontrol.signal;
    }

    var zamanlayici = global.setTimeout(function () {
      if (kontrol) { kontrol.abort(); }
    }, ZAMAN_ASIMI);

    return global.fetch(durum.ayar.url + '/rest/v1/' + TABLO + (yol || ''), istekSecenek).then(function (yanit) {
      global.clearTimeout(zamanlayici);
      return yanit.text().then(function (metin) {
        var govde = null;
        try { govde = metin ? JSON.parse(metin) : null; } catch (hata) { govde = null; }
        if (yanit.ok) { return govde; }
        var mesaj = 'Bulut isteği reddedildi (' + yanit.status + ').';
        if (govde && (govde.message || govde.hint)) {
          mesaj += ' ' + (govde.message || govde.hint);
        }
        throw new Error(mesaj);
      });
    }, function (hata) {
      global.clearTimeout(zamanlayici);
      if (hata && hata.name === 'AbortError') {
        throw new Error('Bulut isteği zaman aşımına uğradı.');
      }
      throw new Error('Bulut sunucusuna ulaşılamadı. İnternet bağlantısını denetleyin.');
    });
  }

  function satirYolu() {
    return '?oda=eq.' + encodeURIComponent(durum.ayar.oda) + '&select=veri,guncelleme';
  }

  /* Ucuz yoklama: satirin yalnizca damgasi istenir. Bulutta degisiklik yoksa
     tum kayit govdesi (yuzlerce KB olabilir) tekrar indirilmez; tek kac baytlik
     yanitla tur kapanir. */
  function damgaYolu() {
    return '?oda=eq.' + encodeURIComponent(durum.ayar.oda) + '&select=guncelleme';
  }

  /* Gönderimden hemen sonra bir kez çekme: başka bir cihazın eşzamanlı
     değişikliği hızla birleşir. Uzak damga değişmediyse istek yapılmaz. */
  function sonrakiCekmeyiPlanla() {
    if (cekmeSonrasiZamanlayici) { return; }
    cekmeSonrasiZamanlayici = global.setTimeout(function () {
      cekmeSonrasiZamanlayici = null;
      if (istekSuruyor || document.hidden || !hazirMi()) { return; }
      cek(true);
    }, GONDERME_SONRASI_ARALIK);
  }

  /* ---------- Arayüz tazeleme ---------- */

  function arayuzTazele() {
    try {
      if (ISG.yetki && typeof ISG.yetki.oturum === 'function' && !ISG.yetki.oturum()) {
        return; /* giriş ekranı açık: ipuçları veriden anlık okunuyor */
      }
      if (ISG.uygulama && typeof ISG.uygulama.ciz === 'function') { ISG.uygulama.ciz(); }
    } catch (hata) {
      /* arayüz hatası eşitlemeyi durdurmaz */
    }
  }

  /* Birleşik veriyi yerele aktarır. `sessiz` otomatik eşitlemede arayüz
     bildirimi gösterilmesini engeller. */
  function uygula(veri, uzakZaman, sessiz) {
    if (!veri || !Array.isArray(veri.isyerleri) || !Array.isArray(veri.personel)) {
      throw new Error('Bulut kaydı tanınmadı (işyerleri/personel dizileri yok).');
    }
    uygulaniyor = true;
    try {
      if (ISG.depo && typeof ISG.depo.yukle === 'function') {
        ISG.depo.yukle(veri);
      } else {
        ISG.depo.iceAktar(JSON.stringify(veri));
      }
    } finally {
      uygulaniyor = false;
    }
    durum.yerelZaman = uzakZaman || '';
    durum.sonUzakZaman = uzakZaman || '';
    durum.kirli = false;
    kaydetDurum();
    arayuzTazele();
    if (!sessiz) { bildirBasari('Bulut verileri güncellendi.'); }
  }

  /* ---------- Aktarım ---------- */

  /* ---------- Gönderi gövdesi (B3 / 2.29.0) ----------
     Ortak kayda gönderilen alanlar AÇIK listedir: veri kümesine ileride eklenen
     yeni bir üst düzey alan kendiliğinden paylaşılan kayda sızmaz.
     Kullanıcı kayıtlarındaki düz metin `sifre` alanı, site sahibi
     `bulut-kimlik.js` içinde `sifreAktarimi: true` demedikçe GÖNDERİLMEZ.
     Sağlık verisi ayrı kasada tutulur ve gövdeye hiçbir koşulda girmez. */
  var GOVDE_ALANLARI = [
    'surum', 'olusturma', 'ayarlar',
    'kurumlar', 'isyerleri', 'kullanicilar', 'personel',
    'egitimler', 'riskler', 'olaylar', 'dosyalar', 'belgeler',
    'planlar', 'tespitler', 'riskEkipleri', 'acilPlanlar', 'mevzuat',
    'talepler', 'denetim', 'senkron'
  ];

  function sifreAktarilirMi() {
    try {
      if (typeof ISG.sifreAktarimiAcik === 'function') { return ISG.sifreAktarimiAcik(); }
    } catch (hata) { /* yok say */ }
    var kimlik = global.ISG_KIMLIK || {};
    return kimlik.sifreAktarimi === true;
  }

  function gonderiGovdesi() {
    var veri = ISG.depo.al() || {};
    var kopya = {};
    GOVDE_ALANLARI.forEach(function (alan) {
      if (veri[alan] !== undefined) { kopya[alan] = veri[alan]; }
    });
    /* Sağlık verisi paylaşılan gövdeye girmez (kasada tutulur). */
    kopya.saglikTakip = [];
    if (Array.isArray(kopya.kullanicilar) && !sifreAktarilirMi()) {
      kopya.kullanicilar = kopya.kullanicilar.map(function (kisi) {
        if (!kisi || typeof kisi !== 'object') { return kisi; }
        var temiz = {};
        Object.keys(kisi).forEach(function (alan) {
          if (alan !== 'sifre') { temiz[alan] = kisi[alan]; }
        });
        return temiz;
      });
    }
    return kopya;
  }

  function gonder(elle, cakismaDenemesi) {
    if (!hazirMi()) { return Promise.resolve(false); }
    if (istekSuruyor) { return Promise.resolve(false); }

    istekSuruyor = true;
    asama('senkron');

    var zaman = new Date().toISOString();
    var govde = gonderiGovdesi();
    var gonderilenSurum = durum.degisiklikNo;
    /* Satirin bizde gorulen son damgasi: kosullu yazmanin referansi. */
    var gorulen = durum.sonUzakZaman;

    var istekler;
    if (gorulen) {
      /* KOSULLU YAZMA (compare-and-swap): satir yalnizca bizdeki damga henuz
         yerindeyse guncellenir. Bizim gormedigimiz bir baska cihaz yazdiysa
         sunucu sifir satir dondurur; boylece onun kayitlari ustumuze yazilmaz.
         (Eski yontem butun govdeyi kosulsuz upsert ediyor, ezilmeyi yalnizca
         sonraki birlestirmede toparlayabiliyordu.) */
      istekler = istek('?oda=eq.' + encodeURIComponent(durum.ayar.oda) +
        '&guncelleme=eq.' + encodeURIComponent(gorulen) + '&select=guncelleme', {
        method: 'PATCH',
        body: { veri: govde, guncelleme: zaman },
        prefer: 'return=representation'
      }).then(function (satirlar) {
        var sayi = Array.isArray(satirlar) ? satirlar.length : 1;
        return { cakisma: sayi === 0 };
      });
    } else {
      /* Satir henuz yok ya da damgasi bilinmiyor: ilk yazma icin upsert. */
      istekler = istek('', {
        method: 'POST',
        body: [{ oda: durum.ayar.oda, veri: govde, guncelleme: zaman }],
        prefer: 'resolution=merge-duplicates,return=minimal'
      }).then(function () { return { cakisma: false }; });
    }

    return istekler.then(function (sonuc) {
      if (sonuc.cakisma) {
        /* Baska cihaz bizden sonra yazdi: once onu cekip birlestir, sonra
           yeniden dene. Deneme sinirli; asilirsa yerel veri korunur. */
        istekSuruyor = false;
        durum.sonUzakZaman = '';
        cakismaSayisi += 1;
        var deneme = (cakismaDenemesi || 0) + 1;
        if (deneme > CAKISMA_DENEME) {
          durum.kirli = true;
          kaydetDurum();
          hataDurumu(new Error('Bulutta eszamanli degisiklik var; tekrar deneyin.'), !elle);
          return false;
        }
        return cek(true).then(function () {
          return durum.kirli ? gonder(elle, deneme) : true;
        });
      }

      istekSuruyor = false;
      durum.sonGonderme = zaman;
      durum.sonUzakZaman = zaman;
      durum.yerelZaman = zaman;
      /* Gönderim sürerken yeni bir yerel değişiklik olduysa kirli kalır. */
      durum.kirli = durum.degisiklikNo !== gonderilenSurum;
      kaydetDurum();
      asama('hazir');
      if (elle) { bildirBasari('Veriler buluta kaydedildi.'); }
      if (!durum.kirli && durum.ayar.otomatik) { sonrakiCekmeyiPlanla(); }
      return true;
    }).catch(function (hata) {
      istekSuruyor = false;
      hataDurumu(hata, !elle);
      return false;
    });
  }

  /* Buluttaki kaydi cekip yerelle birlestirir. `sessiz` true iken once yalnizca
     damga yoklanir; degisiklik yoksa buyuk govde indirilmez. */
  function cek(sessiz) {
    if (!hazirMi()) { return Promise.resolve(false); }
    if (istekSuruyor) { return Promise.resolve(false); }

    /* Yerel degisiklik beklersek birlestirme icin govdeye muhtaciz; ayrica
       elle yapilan istekte icerik hemen tazelenir. */
    var yoklanabilir = sessiz && !durum.kirli && !!durum.sonUzakZaman;
    if (!yoklanabilir) { return tamCek(sessiz); }

    var gorulen = durum.sonUzakZaman;
    istekSuruyor = true;
    return istek(damgaYolu()).then(function (satirlar) {
      istekSuruyor = false;
      var satir = Array.isArray(satirlar) ? satirlar[0] : null;
      var uzak = satir ? String(satir.guncelleme || '') : '';
      if (uzak && uzak === gorulen) {
        /* Bulut zaten bizim surumde: govde indirilmez, pille dostu tur biter. */
        durum.sonCekme = new Date().toISOString();
        asama('hazir');
        kaydetDurum();
        return false;
      }
      return tamCek(sessiz);
    }).catch(function (hata) {
      istekSuruyor = false;
      hataDurumu(hata, sessiz);
      return false;
    });
  }

  function tamCek(sessiz) {
    if (!hazirMi()) { return Promise.resolve(false); }
    if (istekSuruyor) { return Promise.resolve(false); }

    istekSuruyor = true;
    asama('senkron');

    return istek(satirYolu()).then(function (satirlar) {
      istekSuruyor = false;
      var satir = Array.isArray(satirlar) ? satirlar[0] : null;
      durum.sonCekme = new Date().toISOString();

      /* Bulutta kayıt yok: bu cihazdaki veri ilk kez yüklenir. */
      if (!satir || !satir.veri) {
        return gonder(false);
      }

      var uzak = String(satir.guncelleme || '');
      if (!durum.kirli && uzak && uzak === durum.sonUzakZaman) {
        asama('hazir');
        kaydetDurum();
        return false;
      }

      /* Kayıt bazında birleştir: her kaydın kendi damgası ve mezar taşı
         karşılaştırılır, böylece iki cihazın değişiklikleri birbirini silmez. */
      var sonuc = null;
      if (ISG.depo && typeof ISG.depo.birlestir === 'function') {
        sonuc = ISG.depo.birlestir(satir.veri);
      }

      if (!sonuc) {
        /* Birleştirme yoksa (eski depo) güvenli tarafta kal: kirli yerel veri
           buluta yazılır, temiz cihaz uzak veriyi alır. */
        if (durum.kirli) { return gonder(false); }
        uygula(satir.veri, uzak, sessiz);
        asama('hazir');
        kaydetDurum();
        return true;
      }

      if (sonuc.uzakFazla) {
        uygula(sonuc.veri, uzak, sessiz);
      }
      asama('hazir');
      kaydetDurum();

      /* Birleşim buluttaki hâlden farklıysa (yerel yenilik ya da yeni mezar
         taşı) sonuç buluta yazılır; yoksa yapılacak iş kalmaz. */
      if (sonuc.yerelFazla) { return gonder(!sessiz); }
      return sonuc.uzakFazla;
    }).catch(function (hata) {
      istekSuruyor = false;
      hataDurumu(hata, sessiz);
      return false;
    });
  }

  /* Süren bir istek (açılıştaki ilk indirme dahil) bittiğinde true ile çözülür.
     Azami süre dolarsa false ile çözülür; çağıran böylece "bilgi taze değil"
     diyebilir. Bekleme boyunca yeni istek açılmaz; tek istek kuralı bozulmaz. */
  function boslugaBekle(azamiMs) {
    if (!istekSuruyor) { return Promise.resolve(true); }
    var limit = (typeof azamiMs === 'number' && azamiMs > 0) ? azamiMs : BOSLUK_BEKLEME_MS;
    var gecen = 0;
    function yokla() {
      if (!istekSuruyor) { return Promise.resolve(true); }
      if (gecen >= limit) { return Promise.resolve(false); }
      gecen += BOSLUK_YOKLAMA_MS;
      return new Promise(function (coz) {
        global.setTimeout(coz, BOSLUK_YOKLAMA_MS);
      }).then(yokla);
    }
    return yokla();
  }

  function senkronla(elle) {
    if (!hazirMi()) {
      if (elle) { hataDurumu(new Error('Önce bulut ayarlarını girin.'), false); }
      return Promise.resolve(false);
    }
    /* Eşitleme sürüyorsa istek sessizce düşürülmez, bitmesi beklenir. Aksi
       hâlde cek() hiçbir şey indirmeden false döndürür, aşağıdaki akış
       "eşitlendi" sanır ve çağıran (ör. giriş ekranı) bayat yerel listeye
       bakar; yeni cihazdaki kullanıcı "hesap bulunamadı" görür. */
    return boslugaBekle().then(function (bosladi) {
      if (!bosladi) {
        if (elle) {
          hataDurumu(new Error('Eşitleme sürüyor; birkaç saniye sonra yeniden deneyin.'), false);
        }
        return false;
      }
      return cek(!elle);
    }).then(function () {
      /* Çekme başarısız olduysa durum 'hata' kalır; başarı mesajı yazılmaz. */
      if (durum.asama === 'hata') { return false; }
      /* Uygulanan uzak kayıt zaten sunucuda: yeniden gönderilmez. */
      if (durum.kirli) { return gonder(!!elle); }
      if (elle) { asama('hazir'); bildirBasari('Bulut verileri güncel.'); }
      return true;
    });
  }

  /* ---------- Yerel değişiklik takibi ---------- */

  function degisiklik() {
    if (uygulaniyor || !hazirMi()) { return; }
    durum.kirli = true;
    durum.degisiklikNo += 1;
    durum.yerelZaman = new Date().toISOString();
    kaydetDurum();

    if (!durum.ayar.otomatik) { bildir(); return; }

    if (gondermeZamanlayici) { global.clearTimeout(gondermeZamanlayici); }
    gondermeZamanlayici = global.setTimeout(function () {
      gondermeZamanlayici = null;
      gonder(false);
    }, GONDERME_GECIKMESI);
  }

  function zamanlayiciKur() {
    if (cekmeZamanlayici) {
      global.clearInterval(cekmeZamanlayici);
      cekmeZamanlayici = null;
    }
    if (!hazirMi() || !durum.ayar.otomatik) { return; }
    var aralik = Math.max(10, Number(durum.ayar.aralik) || VARSAYILAN_ARALIK);
    cekmeZamanlayici = global.setInterval(function () {
      if (document.hidden || istekSuruyor || !hazirMi()) { return; }
      /* Ardışık hata varsa yoklama katlanarak seyrekleşir (20→40→80→… s):
       * erişilemeyen sunucuya sabit ritimde yazılıp pil/veri harcanmaz.
       * Başarılı bir tur sayacı sıfırlar, ritim hemen eski hızına döner. */
      var hedef = atlamaHedefi();
      ATLAMA_HEDEFI = hedef;
      if (atlananTick < hedef) { atlananTick += 1; return; }
      atlananTick = 0;
      cek(true);
    }, aralik * 1000);
  }

  function bagla() {
    if (baglandi) { return; }
    baglandi = true;

    if (ISG.depo && typeof ISG.depo.abone === 'function') { ISG.depo.abone(degisiklik); }

    global.addEventListener('online', function () {
      if (hazirMi()) { asama('hazir'); cek(true); }
    });

    global.addEventListener('offline', function () {
      if (!hazirMi()) { return; }
      durum.asama = 'hata';
      durum.hata = 'İnternet bağlantısı yok; değişiklikler yerelde tutuluyor.';
      bildir();
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && hazirMi() && durum.ayar.otomatik) { cek(true); }
    });
  }

  /* ---------- Genel API ---------- */

  /* Ayarları doğrular ve kaydeder. Eksik alan varsa bağlantı kapatılır (null). */
  function ayarYaz(girdi, secenekler) {
    var secenek = secenekler || {};
    var temiz = {
      url: temizUrl(girdi && girdi.url),
      anahtar: String((girdi && girdi.anahtar) || '').trim(),
      oda: temizOda(girdi && girdi.oda),
      otomatik: !(girdi && girdi.otomatik === false),
      aralik: Math.max(10, Math.min(300, Number(girdi && girdi.aralik) || VARSAYILAN_ARALIK))
    };

    yaz(AYAR_ANAHTAR, temiz);
    durum.ayar = temiz.url && temiz.anahtar && temiz.oda ? temiz : null;
    durum.kimlikten = false;

    if (durum.ayar) {
      /* Elle bağlanan cihaz açılışta otomatik bağlanmayı reddetmiş olabilir;
         kendi ayarını girdiğine göre bu tercih geçersizdir. */
      sil(KAPALI_ANAHTAR);
    }

    if (!durum.ayar) {
      asama('kapali');
      return null;
    }

    if (secenek.yukari) {
      durum.kirli = true;
      durum.yerelZaman = new Date().toISOString();
      kaydetDurum();
    } else if (secenek.sifirla) {
      durum.kirli = false;
      durum.yerelZaman = '';
      durum.sonUzakZaman = '';
      kaydetDurum();
    }

    return durum.ayar;
  }

  /* Ayarları kaydeder ve ilk eşitlemeyi yapar.
     yukari = true: bu cihazdaki veri öncelikli olacak şekilde birleştirilir;
     false: buluttaki veri öncelikli olarak birleştirilir. Her iki yönde de
     yalnızca öteki tarafta olmayan kayıtlar eklenir, hiçbir kayıt silinmez. */
  function baglan(girdi, yukari) {
    var ayar = ayarYaz(girdi, yukari ? { yukari: true } : { sifirla: true });
    if (!ayar) { return Promise.resolve(false); }
    bagla();
    zamanlayiciKur();

    if (yukari && ISG.depo && typeof ISG.depo.damgala === 'function') {
      /* Yerel kayıtlar "şimdi değişti" olarak damgalanır: çakışan kayıtlarda
         bu cihaz kazanır, buluta özgü kayıtlar ise korunur. */
      uygulaniyor = true;
      try {
        ISG.depo.damgala();
      } finally {
        uygulaniyor = false;
      }
      return cek(false);
    }

    return yukari ? gonder(true) : cek(false);
  }

  function kapat() {
    sil(AYAR_ANAHTAR);
    sil(DURUM_ANAHTAR);
    /* Kullanıcı bağlantıyı elle kesti: siteye gömülü kimlik olsa bile
       bir sonraki açılışta otomatik bağlanılmaz. */
    yaz(KAPALI_ANAHTAR, true);
    durum.ayar = null;
    durum.kimlikten = false;
    durum.kirli = false;
    durum.yerelZaman = '';
    durum.sonUzakZaman = '';
    durum.sonCekme = '';
    durum.sonGonderme = '';
    durdur();
    asama('kapali');
  }

  function durdur() {
    if (cekmeZamanlayici) { global.clearInterval(cekmeZamanlayici); cekmeZamanlayici = null; }
    if (gondermeZamanlayici) { global.clearTimeout(gondermeZamanlayici); gondermeZamanlayici = null; }
    if (cekmeSonrasiZamanlayici) { global.clearTimeout(cekmeSonrasiZamanlayici); cekmeSonrasiZamanlayici = null; }
  }

  function baslat() {
    bagla();

    if (!hazirMi()) {
      asama('kapali');
      return;
    }

    zamanlayiciKur();
    /* Gönderilmemiş yerel değişiklik olsa bile önce çekilir: aksi hâlde
       buluttaki başka cihaz kayıtları körlemesine ezilir. */
    cek(true);
  }

  function abone(fn) {
    if (typeof fn === 'function') { aboneler.push(fn); }
  }

  /* B3 (2.29.0): İstemci dosyasından SQL politika üretimi kaldırıldı.
     Eski sürüm burada `for all to anon using (true) with check (true)` politikası
     oluşturan bir betik gösteriyordu: siteyi açan herkes (anon anahtarı istemci
     paketinde olduğu için) paylaşılan JSONB gövdesini okuyup yazabiliyordu.
     İstemciden bu betiği kaldırmak canlı veritabanındaki politikayı SİLMEZ;
     gerçek kapatma sunucu tarafında yapılır (bkz. supabase/migrations/
     20261110_b3_anon_kapatma.sql — bu dosya UYGULANMAMIŞTIR, yalnızca plandır).
     Arayüz bu metni bilgilendirme olarak gösterir; betik çalıştırılabilir SQL
     içermez. */
  var SUNUCU_NOTU = [
    'Ortak kayıt (Supabase) güvenliği istemciden yönetilmez.',
    '',
    'Önemli: RLS politikaları bu ekrandan oluşturulmaz. Eski sürümlerde',
    'gösterilen betik "for all to anon using (true) with check (true)"',
    'politikası oluşturuyordu; bu politika paylaşılan kaydı herkese açık',
    'yazılabilir yapar ve B3 açığının sunucu tarafındaki dayanağıdır.',
    '',
    'Yapılması gerekenler (yönetici onayı ve sunucu erişimi ile):',
    '  1) supabase/migrations/20261110_b3_anon_kapatma.sql dosyasını inceleyin.',
    '  2) Supabase Auth (R4) geçişini tamamlayın; tablo erişimini anon yerine',
    '     "authenticated" rolüne ve satır sahipliğine bağlayın.',
    '  3) Eski düz metin şifreleri paylaşılan gövdeden temizleyin.',
    '',
    'Bu uygulama canlı veritabanına bağlanıp politika değiştirmez.'
  ].join('\n');

  /* Açılışta kayıtlı ayarları ve son eşitleme zamanını geri yükler. */
  var kayitliAyar = oku(AYAR_ANAHTAR);
  if (kayitliAyar) {
    var url = temizUrl(kayitliAyar.url);
    var anahtar = String(kayitliAyar.anahtar || '').trim();
    var oda = temizOda(kayitliAyar.oda);
    durum.ayar = url && anahtar && oda ? {
      url: url,
      anahtar: anahtar,
      oda: oda,
      otomatik: kayitliAyar.otomatik !== false,
      aralik: Math.max(10, Math.min(300, Number(kayitliAyar.aralik) || VARSAYILAN_ARALIK))
    } : null;
  }

  /* Yerel ayar yoksa siteye gömülü kimlik devreye girer (elle kesilmediyse):
     böylece doldurulmuş bir kimlik, siteyi açan her cihazda ayar gerektirmeden
     otomatik eşitleme başlatır. */
  kimlikUygula();

  var kayitliDurum = oku(DURUM_ANAHTAR);
  if (kayitliDurum) {
    durum.yerelZaman = String(kayitliDurum.yerelZaman || '');
    durum.sonUzakZaman = String(kayitliDurum.sonUzakZaman || '');
    durum.kirli = !!kayitliDurum.kirli;
    durum.sonCekme = String(kayitliDurum.sonCekme || '');
    durum.sonGonderme = String(kayitliDurum.sonGonderme || '');
  }

  ISG.bulut = {
    ayar: function () { return durum.ayar; },
    ayarYaz: ayarYaz,
    hazirMi: hazirMi,
    ozet: ozet,
    abone: abone,
    baslat: baslat,
    baglan: baglan,
    kapat: kapat,
    cek: cek,
    gonder: gonder,
    senkronla: senkronla,
    /* "Eşitleme bitsin de sonra oku" demek isteyen yerler için (giriş ekranı). */
    boslugaBekle: boslugaBekle,
    /* Eşitleme sağlığı ölçümleri: ardışık hata, geri çekilme ve yakalanan
       eşzamanlı değişiklik (çakışma) sayısı. Ayarlar panelinde de kullanılır. */
    istatistik: function () {
      var aralik = durum.ayar ? Math.max(10, Number(durum.ayar.aralik) || VARSAYILAN_ARALIK) : 0;
      return {
        ardicHata: ardicHata,
        atlananTick: atlananTick,
        atlamaHedefi: ATLAMA_HEDEFI,
        /* Geri çekilme sonrası fiili yoklama aralığı (saniye). */
        etkinAralik: aralik ? (ATLAMA_HEDEFI + 1) * aralik : 0,
        cakisma: cakismaSayisi
      };
    },
    /* Siteye gömülü kimlik (bulut-kimlik.js) arayüzü. */
    kimlikUygula: kimlikUygula,
    kimlikVarMi: function () { return !!kimlikOku(); },
    kimlikKapaliMi: kimlikKapaliMi,
    sqlMetni: function () { return SUNUCU_NOTU; },
    tablo: TABLO
  };
})(window);

