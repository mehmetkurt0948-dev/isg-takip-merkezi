/* Sağlık çalışma kitabı: XLSX metinlerini onaylı erişimden sonra yerel kasaya alır.
   Kitap satırları bir işyerinin personelini ve tanı metnini taşır: kayıt HER ZAMAN
   bir işyerine bağlıdır (işyeri seçilmeden okunmaz/saklanmaz), satırlar kasada
   şifreli gövde (sg2:) olarak durur ve okuma işyeri kapsamı sorularak yapılır. */
(function (global) {
  'use strict';
  var ISG = global.ISG;
  /* P0-B.4 (YE-108): XLSX modülü CDN'den DEĞİL, paketle birlikte gelen yerel
     kopyadan yüklenir: `assets/js/vendor/xlsx.full.min.js` (xlsx@0.18.5,
     Apache-2.0; SHA-256: c9506197caf809a075b6dee1da0d36fb19da7158ffe8a88e7b0c96c5d8623c99).
     Böylece CSP'de `script-src 'self'` yeterlidir ve çalışma anında dışarıdan
     betik enjekte edilemez. Modül 880 KB olduğu için yalnız gerektiğinde
     (kitap okuma) yüklenir; ilk açılışın kritik yoluna girmez. */
  var XLSX_YEREL = 'assets/js/vendor/xlsx.full.min.js';
  var modulSozu = null;
  function moduluYukle() {
    if (global.XLSX) { return Promise.resolve(global.XLSX); }
    if (modulSozu) { return modulSozu; }
    modulSozu = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = XLSX_YEREL;
      s.onload = function () {
        if (global.XLSX) { resolve(global.XLSX); return; }
        modulSozu = null;
        reject(new Error('Excel modülü yüklenemedi. Sayfayı yenileyip tekrar deneyin.'));
      };
      s.onerror = function () {
        modulSozu = null;
        reject(new Error('Excel modülü yüklenemedi. Sayfayı yenileyip tekrar deneyin.'));
      };
      document.head.appendChild(s);
    });
    return modulSozu;
  }
  /* P0-B.2c — YÜKLEME İZNİ TEK KARAR NOKTASINA BAĞLIDIR (`saglikKarar`).
     Burada eskiden iki ayrı kapı vardı: `saglikGoruntule()` ve hedefsiz
     `saglikIzin('ekle')`. Hedef işyeri karara hiç verilmediği için
     (a) K-01=C kapsamındaki İSG Uzmanı sınıf/görevlendirme/erişim koşullarını
     sağlasa bile hedefsiz `ekle` kararı false döndüğünden Excel yükleyemiyordu,
     (b) karar ile işyeri kapsamı iki ayrı yerden okunuyordu. Artık hedef işyeri
     karardan ÖNCE çözülür ve tek soru `saglikKarar('ekle', hedef)` olur:
       - K-02=A geçerli belgeli işyeri hekimi → kapsam içindeki işyerinde izinli
       - K-01=C isgUzmani → uzman sınıfı eşiği + aktif görevlendirme + açık
         işyeri erişimi + hedef işyeri kapsamda ise izinli (yalnız `ekle`)
       - niteliksiz yönetici, DSP, niteliksiz yetkili, görüntüleyici → ret
       - K-03 (sistemYöneticisi, osgbMuduru) → her eylemde ret
     Hedef işyeri boşsa yükleme reddedilir; işyeri bağı olmayan kitap satırları
     başka işyerinin görünümünde okunabildiği için bu kapı zorunludur. Kapsamı
     tek işyerinden oluşan hesap da hedefi açıkça seçer (uygulama.js yükleme
     girdisi işyeri seçici boşken dosyayı hiç okumaz). Kapsam dışı hedefi de
     karar kendi içinde arar ve reddeder; ret mesajı tektir, rol/kapsam ayrımı
     dışarı sızdırılmaz. */
  function yuklemeIzni(isyeriId) {
    var o = ISG.yetki.oturum();
    if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
    var hedef = String(isyeriId === null || isyeriId === undefined ? '' : isyeriId).trim();
    if (!hedef) {
      throw new Error('Çalışma kitabı bir işyerine bağlanır: yüklemeden önce işyeri seçicisinden işyerini seçin.');
    }
    if (!ISG.yetki.saglikKarar('ekle', hedef)) {
      throw new Error('Excel sağlık listesini yalnızca yetkili işyeri hekimi yükleyebilir; yönetici onayı bu işlem için yetki vermez.');
    }
    return { kullanici: o, isyeriId: hedef };
  }

  /* Okuma izni: görüntüleme onayı + işyeri kapsamı. Kapsam dışı işyerinin
     kitabı istenirse satır dönmez. */
  function okumaIzni(isyeriId) {
    var o = ISG.yetki.oturum();
    if (!o || !ISG.yetki.saglikGoruntule()) { return false; }
    if (!isyeriId) { return false; }
    var kapsam = ISG.yetki.saglikKapsam();
    return !!kapsam && (kapsam.tum === true || kapsam.sozluk[isyeriId] === true);
  }

  /* Kitap satırları bir işyerinin personelini ve tanı metnini taşır; kayıt
     işyerine bağlanmadan saklanmaz. Satırlar kasada şifreli gövde olarak durur. */
  function oku(dosya, isyeriId) {
    var izin;
    try { izin = yuklemeIzni(isyeriId); }
    catch (hata) { return Promise.reject(hata); }
    return moduluYukle().then(function (XLSX) {
      var bufferSozu;
      if (dosya && typeof dosya.arrayBuffer === 'function') {
        bufferSozu = dosya.arrayBuffer();
      } else {
        bufferSozu = new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onload = function () { resolve(reader.result); };
          reader.onerror = function () { reject(new Error('Excel dosyası okunamadı.')); };
          reader.readAsArrayBuffer(dosya);
        });
      }
      return bufferSozu.then(function (buffer) {
        var kitap = XLSX.read(buffer, { type: 'array', cellDates: true });
        var sekmeler = SEKME_ADLARI.map(function (ad) {
          var kaynakAd = kitap.SheetNames.filter(function (n) { return n.toLocaleUpperCase('tr-TR') === ad; })[0];
          var satirlar = kaynakAd ? XLSX.utils.sheet_to_json(kitap.Sheets[kaynakAd], { header: 1, defval: '', raw: false }) : [];
          return { ad: ad, satirlar: satirlar.filter(function (r) { return r.some(function (c) { return String(c || '').trim(); }); }) };
        });
        if (!sekmeler.some(function (s) { return s.satirlar.length; })) {
          throw new Error('Excel çalışma kitabındaki beklenen sekmeler boş veya bulunamadı.');
        }
        ISG.depo.saglikCalismaKitabiKaydet(izin.isyeriId, {
          dosyaAdi: dosya && dosya.name,
          yuklemeTarihi: new Date().toISOString(),
          yukleyen: izin.kullanici.kullaniciId,
          /* P0-B.2c: şifreleme kararı da AYNI hedef işyeri için sorulur
             (saglik-takip.js kaydiSifrele ile aynı P0-B.2b deseni). Hedefsiz
             çağrı K-01=C isgUzmani yazmasını fail-closed kapatırdı; hedef
             yuklemeIzni'nde zaten çözülmüş ve doğrulanmıştır. */
          sifreli: ISG.saglikTakip.sifrele(JSON.stringify(sekmeler), izin.isyeriId)
        });
        return sekmeler;
      });
    });
  }

  /* Tek işyerinin kitabı (çözülmüş sekmeler). Kapsam dışıysa null döner. */
  function kitap(isyeriId) {
    var hedef = String(isyeriId === null || isyeriId === undefined ? '' : isyeriId).trim();
    if (!okumaIzni(hedef)) { return null; }
    var kayit = ISG.depo.saglikCalismaKitabiBul(hedef);
    if (!kayit || !kayit.sifreli) { return null; }
    var sekmeler = [];
    try { sekmeler = JSON.parse(ISG.saglikTakip.coz(kayit.sifreli)) || []; }
    catch (hata) { sekmeler = []; }
    if (!Array.isArray(sekmeler) || !sekmeler.length) { return null; }
    return {
      isyeriId: hedef, dosyaAdi: kayit.dosyaAdi || '',
      yuklemeTarihi: kayit.yuklemeTarihi || '', sekmeler: sekmeler
    };
  }

  /* Kapsam içindeki kitapların ÖZETİ: satır içeriği dönmez. İşyeri seçilmeden
     hangi işyerinde kitap olduğu görünsün, satır sızmasın. */
  function ozetListe() {
    var o = ISG.yetki.oturum();
    if (!o || !ISG.yetki.saglikGoruntule()) { return []; }
    var kapsam = ISG.yetki.saglikKapsam();
    return ISG.depo.saglikCalismaKitaplari().filter(function (kayit) {
      var isyeriId = String((kayit && kayit.isyeriId) || '');
      return !!isyeriId && (kapsam.tum === true || kapsam.sozluk[isyeriId] === true);
    }).map(function (kayit) {
      return { isyeriId: kayit.isyeriId, dosyaAdi: kayit.dosyaAdi || '', yuklemeTarihi: kayit.yuklemeTarihi || '' };
    });
  }

  ISG.saglikCalismaKitabi = { oku: oku, kitap: kitap, ozetListe: ozetListe };
})(window);
