/* İSG Takip Merkezi — uygulama denetleyicisi */
(function (global) {
  'use strict';

  var ISG = global.ISG;
  var B = ISG.bicim;
  var D = ISG.depo;
  var UI = ISG.ui = ISG.ui || {};

  var SAYFA_BILGI = {
    panel: 'Genel bakış',
    isyerleri: 'İşyerleri',
    personel: 'Personel listesi',
    dosyalar: 'Dosya kontrolleri',
    plan: 'Çalışma planı',
    saha: 'Saha ve DÖF',
    saglik: 'Sağlık Takibi',
    rapor: 'Yönetim raporu',
    istatistik: 'İstatistikler',
    risk: 'Risk değerlendirmesi',
    acil: 'Acil durum planı',
    ekip: 'Kullanıcılar ve yetkiler',
    onaylar: 'Onay kuyruğu',
    kurum: 'Kurum denetim panosu',
    sistem: 'Sistem yönetimi',
    mevzuat: 'Mevzuat ve kapsam'
  };

  /* Yalnızca yönetim yetkisi olan rollere açık sayfalar. `sistem` ve `ekip`
     sayfaları Sistem Yöneticisi (ve mevcut Yönetici) içindir; OSGB Müdürü bu
     sayfaları görmez, doğrudan URL ile de açamaz. `isyerleri` sayfası
     FAZ-3.8'den (Seçenek 2) itibaren `isyeriYonetir` rolüne de açıktır: OSGB
     Müdürü kendi kurumundaki işyerlerini ekleyip düzenler (silme düğmesi
     basılmaz). */
  var YONETICI_SAYFALARI = { isyerleri: 1, ekip: 1, sistem: 1 };

  /* Ataması olmayan hesap için açık kalan ekranlar. Veri ekranları kapalıdır;
     işyeri, kullanıcı ve sistem yönetimi ekranları açık kalır çünkü atama ancak
     buradan yapılabilir (ataması olmayan yönetici kendi kapsamını buradan alır)
     ve sistem bütünlüğü bu ekranlarda denetlenir. */
  var ATAMASIZ_SAYFALAR = { ekip: 1, isyerleri: 1, sistem: 1 };

  var bekleyenOnay = null;
  var cizZamanlayici = null;
  var odakBilgi = null;
  var bekleyenBelgeler = [];
  var baglandi = false;

  function el(id) { return document.getElementById(id); }
  function veri() { return ISG.yetki ? ISG.yetki.gorunum() : D.al(); }

  function formVerisi(form) {
    var data = {};
    new FormData(form).forEach(function (deger, anahtar) { data[anahtar] = String(deger).trim(); });
    return data;
  }

  function uyariGoster(id, mesaj) {
    var kutu = el(id);
    if (!kutu) { return; }
    if (!mesaj) { kutu.hidden = true; kutu.textContent = ''; return; }
    kutu.hidden = false;
    kutu.textContent = mesaj;
  }

  function diyalogAc(diyalog, odak) {
    if (!diyalog) { return; }
    if (typeof diyalog.showModal === 'function') {
      if (!diyalog.open) { diyalog.showModal(); }
    } else {
      diyalog.setAttribute('open', 'open');
    }
    var hedef = odak || diyalog.querySelector('input:not([type="hidden"]), select, textarea');
    if (hedef) { setTimeout(function () { try { hedef.focus(); } catch (hata) { /* yok say */ } }, 30); }
  }

  function diyalogKapat(diyalog) {
    if (!diyalog) { return; }
    if (typeof diyalog.close === 'function' && diyalog.open) { diyalog.close(); }
    else { diyalog.removeAttribute('open'); }
  }

  function onayIste(baslik, metin, eylem, dugmeMetni) {
    el('onayBaslik').textContent = baslik;
    el('onayMetin').textContent = metin;
    el('onayEvet').textContent = dugmeMetni || 'Sil';
    bekleyenOnay = eylem;
    diyalogAc(el('onayDiyalog'));
  }

  /* FAZ-4.2: onaya düşen yazımın BİRİNCİL ONAY MERCii kullanıcıya söylenir.
     Çok tehlikeli işyerinde mercii o işyerindeki A sınıfı uzmandır; sistem
     yöneticisi birincil onaylayıcı değildir. Geçerli onay mercii yoksa talep
     fail-closed biçimde karar bekler. Tek kaynak: `yetki.onayMerciiDurumu()`
     (B3/A-02 — gösterim ayrıştırması: birincil mercii / yedek-Sistem Sahibi
     Onayı / onay yetkilisi eksik). `sahipId` talep sahibidir; kendi talebini
     onaylayamayacağı için mercii listesinde gösterilmez. Eski sürüm korumaları
     için `onayDurumu()` yedeği bırakılmıştır. */
  function onayMerciiMetni(isyeriId, sahipId) {
    if (!isyeriId || !ISG.yetki) { return ''; }
    if (typeof ISG.yetki.onayMerciiDurumu === 'function') {
      var cozum = ISG.yetki.onayMerciiDurumu(isyeriId, sahipId || '');
      return cozum.uyari ? ' ' + cozum.uyari : '';
    }
    if (typeof ISG.yetki.onayDurumu !== 'function') { return ''; }
    var durum = ISG.yetki.onayDurumu(isyeriId);
    var birincil = durum.birincilOnaylayanlar || durum.onaylayanlar || [];
    var adlar = birincil.map(function (uzman) {
      return String(uzman.adSoyad || uzman.eposta || uzman.id || '').trim();
    }).filter(function (ad) { return !!ad; });
    if (adlar.length) { return ' Onay mercii: ' + adlar.join(', ') + '.'; }
    return ' Bu işyerinde geçerli onay mercii yok; talep karar bekleyecek.';
  }

  /* Kaydetme sonrası kullanıcıya iki durum ayrı ayrı söylenir: kayıt doğrudan
     yazıldı mı, yoksa onay kuyruğuna mı gönderildi. Onay bekleyen işlemlerde
     "kaydedildi" demek yanıltıcı olduğu için (kullanıcı ekranda değişim görmediğinde
     işlemin hiç yapılmadığını sanıyor) bekleme durumu uyarı olarak gösterilir ve
     o işyerindeki diğer bekleyen taleplerin sayısı da eklenir. Başarı mesajında
     kayıt kimliği yazılır; çoklu kayıt karışıklığı bu sayede ayrışır. Onay mercii
     işyerinin birincil onay yetkilisi uzmanıdır (A > B > C); sistem yöneticisi
     yalnız geçerli mercii yoksa yedek/denetim onaylayıcısıdır. */
  function onayBildir(etiket, sonuc) {
    if (sonuc && sonuc.bekliyor) {
      var talep = (sonuc.talep && typeof sonuc.talep === 'object') ? sonuc.talep : null;
      var isyeriId = talep && talep.isyeriId ? talep.isyeriId : '';
      var kalan = (isyeriId && typeof D.talepBekleyenSayisi === 'function') ?
        Math.max(D.talepBekleyenSayisi(isyeriId) - 1, 0) : 0;
      return etiket + ' talebi onay kuyruğuna gönderildi; onaylanınca ekrana yansır.' +
        onayMerciiMetni(isyeriId, talep ? talep.kullaniciId : '') +
        (kalan ? ' Bu işyerinde bekleyen ' + kalan + ' talep daha var.' : '');
    }
    return etiket + ' kaydedildi.' + (sonuc && sonuc.id ? ' Kayıt kimliği: ' + sonuc.id + '.' : '');
  }

  function aktifSayfa() {
    var anahtar = String(global.location.hash || '#panel').replace('#', '').split('?')[0];
    return SAYFA_BILGI[anahtar] ? anahtar : 'panel';
  }

  function saglikGorunumYetkili() {
    var o = ISG.yetki.oturum();
    if (!o) { return false; }
    /* Sağlık verisi ayrı yetki mekanizmasında kalır: yönetim yetkisi ya da
       yönetici onaylı açık erişim talebi (yetki.saglikGoruntule tek kaynak). */
    return typeof ISG.yetki.saglikGoruntule === 'function'
      ? ISG.yetki.saglikGoruntule()
      : (ISG.yetki.rolTanimi(o.rol).yonetir || D.saglikYetkiliMi(o.kullaniciId));
  }

  /* İşyeri seçimi değiştiğinde işyerine bağlı bütün ekran durumu temizlenir:
     seçili personel, açık sağlık kaydı, düzenleme formu, sayfa numaraları.
     Eski işyerinin seçimi yeni işyerinde "seçili" kalmaz. */
  function kapsamDurumunuTemizle() {
    UI.kapsamSurum = (Number(UI.kapsamSurum) || 0) + 1;
    UI.acikPersonel = '';
    UI.acikSaglik = '';
    UI.acikSaglikKisi = '';
    UI.duzenleSaglik = '';
    UI.saglikKisi = '';
    UI.saglikFormuAc = false;
    UI.saglikSayfa = 1;
    UI.saglikKisiSayfa = 1;
    UI.dosyaSayfa = 1;
    UI.saglikToplu = null;
  }

  /* FAZ-3.11: seçili işyeri kapsamı (`UI.kapsam`) artık görünür işyerleri
     listesinde yoksa temizlenir. Aynı tarayıcıda önceki OSGB oturumundan
     kalan işyeri kimliği filtre olarak kalmaz (aksi hâlde işyerleri ekranı
     boş görünür, seçim hiçbir kayda karşılık gelmez). Dönüş: temizlendiyse true. */
  function kapsamSeciminiDogrula() {
    if (!UI.kapsam) { return false; }
    var varMi = (veri().isyerleri || []).some(function (isyeri) {
      return isyeri && String(isyeri.id) === String(UI.kapsam);
    });
    if (varMi) { return false; }
    UI.kapsam = '';
    kapsamDurumunuTemizle();
    return true;
  }

  function git(sayfa, kapsam) {
    if (typeof kapsam !== 'undefined') { UI.kapsam = kapsam; }
    if (aktifSayfa() === sayfa) { ciz(); }
    else { global.location.hash = '#' + sayfa; }
  }

  function tarihliAd(onek, uzanti) {
    var d = new Date();
    return onek + '-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.' + (uzanti || 'csv');
  }

  function isyeriSecenekleri(secili) {
    return (veri().isyerleri || []).map(function (isyeri) {
      return '<option value="' + B.kacis(isyeri.id) + '"' + (isyeri.id === secili ? ' selected' : '') + '>' + B.kacis(isyeri.ad) + '</option>';
    }).join('');
  }

  function kisileriDoldur() {
    var hesap = veri();
    var departmanlar = [];
    var bolumler = [];
    hesap.personel.forEach(function (kisi) {
      if (kisi.departman && departmanlar.indexOf(kisi.departman) < 0) { departmanlar.push(kisi.departman); }
    });
    hesap.dosyalar.forEach(function (dosya) {
      if (dosya.bolum && bolumler.indexOf(dosya.bolum) < 0) { bolumler.push(dosya.bolum); }
    });
    var dDep = el('departmanlar');
    var dBol = el('bolumler');
    var dKisi = el('kisiler');
    if (dDep) { dDep.innerHTML = departmanlar.map(function (d) { return '<option value="' + B.kacis(d) + '"></option>'; }).join(''); }
    if (dBol) { dBol.innerHTML = bolumler.map(function (b) { return '<option value="' + B.kacis(b) + '"></option>'; }).join(''); }
    if (dKisi) { dKisi.innerHTML = hesap.personel.map(function (k) { return '<option value="' + B.kacis(k.adSoyad) + '"></option>'; }).join(''); }
  }

  /* ---------- Oturum ve rol arayüzü ---------- */

  function basHarfler(ad) {
    var parcalar = String(ad || '').trim().split(/\s+/).filter(function (p) { return p; });
    if (!parcalar.length) { return '?'; }
    var harf = parcalar[0].charAt(0) + (parcalar.length > 1 ? parcalar[parcalar.length - 1].charAt(0) : '');
    return harf.toLocaleUpperCase('tr-TR');
  }

  function aktifRol() {
    var o = ISG.yetki ? ISG.yetki.oturum() : null;
    return o ? { oturum: o, rol: ISG.yetki.rolTanimi(o.rol) } : null;
  }

  function sayfaIzinli(sayfa, rol) {
    if (!rol) { return false; }
    if (YONETICI_SAYFALARI[sayfa]) {
      /* FAZ-3.8: yalnız `isyerleri` sayfası `isyeriYonetir` rolüne açıktır;
         `ekip` ve `sistem` yönetim yetkisi (`yonetir`) ister.
         FAZ-4.1: `ekip` sayfası ayrıca OSGB Müdürüne DAR kapıdan açılır
         (`ekipYonetir` + pilot mod). Karar tek noktadan, `yetki.js`
         `ekipKapisi()` üzerinden alınır; `sistem` sayfası kapalı kalır. */
      var sayfaAcik;
      if (sayfa === 'isyerleri') { sayfaAcik = (rol.yonetir === true || rol.isyeriYonetir === true); }
      else if (sayfa === 'ekip') {
        sayfaAcik = (rol.yonetir === true) ||
          (typeof ISG.yetki.ekipKapisi === 'function' && ISG.yetki.ekipKapisi(rol) === true);
      } else { sayfaAcik = rol.yonetir === true; }
      if (!sayfaAcik) { return false; }
    }
    if (sayfa === 'onaylar' && !(rol.onaylar || rol.id === 'yetkili')) { return false; }
    /* Kurum panosu yalnız yönetici ve kurum kapsamlı (OSGB Müdürü) rolde görünür. */
    if (sayfa === 'kurum' && !(rol.yonetir || rol.kurumKapsami)) { return false; }
    /* Ataması olmayan hesap veri ekranı açamaz: rol değil, atama belirler. */
    if (atamaEngeli() && !ATAMASIZ_SAYFALAR[sayfa]) { return false; }
    return true;
  }

  /* Oturum sahibinin işyeri ataması yok mu? (tek karar noktası: yetki.js) */
  function atamaEngeli() {
    return !!(ISG.yetki && typeof ISG.yetki.atamaYok === 'function' && ISG.yetki.atamaYok());
  }

  /* Ataması olmayan hesaba veri yerine gösterilen uyarı ekranı. Metin sabittir:
     kullanıcı ne yapacağını buradan öğrenir. */
  function atamasizEkrani(rol) {
    var yonetici = !!(rol && rol.yonetir);
    return '<section class="kart">' +
      '<div class="kart-baslik" style="flex-direction:column;align-items:flex-start">' +
        '<h2>İşyeri atamanız bulunmuyor</h2>' +
        '<p>Henüz işyeri atamanız bulunmuyor. Sisteme erişebilmek için yetkili ' +
          'yönetici tarafından işyeri atamanız yapılmalıdır.</p>' +
      '</div>' +
      '<div class="kart-ic">' +
        (yonetici
          ? '<p class="bolum-aciklama">Kendi hesabınızı <strong>Kullanıcılar ve yetkiler</strong> ' +
            'ekranında <strong>Düzenle</strong> ile açıp işyerlerini işaretleyebilirsiniz. ' +
            'Kayıt yayımlandığı anda erişim başlar.</p>' +
            '<p style="margin-top:12px"><a class="dugme birincil" href="#ekip">Kullanıcılar ve yetkiler</a></p>'
          : '<p class="bolum-aciklama">Atama için kurumunuzun yetkili yöneticisine başvurun.</p>') +
      '</div>' +
    '</section>';
  }

  /* Yetkisi olmayan sayfa için sabit bilgi ekranı. Metin veri içermez:
     hangi sayfa istenmiş olursa olsun aynı güvenli görünüm döner. */
  function erisimYokEkrani() {
    return '<section class="kart">' +
      '<div class="kart-baslik" style="flex-direction:column;align-items:flex-start">' +
        '<h2>Erişim yok</h2>' +
        '<p>Bu ekran hesabınızın rolüne ya da işyeri atamasına açık değildir.</p>' +
      '</div>' +
      '<div class="kart-ic"><p class="bolum-aciklama">' +
        'Gerekliyse kurumunuzun yetkili yöneticisine başvurun.' +
      '</p></div>' +
    '</section>';
  }

  function onayRozeti() {
    var kutu = el('rozetOnay');
    var menu = el('menuOnaylar');
    var kurumMenu = el('menuKurum');
    var bilgi = aktifRol();

    if (menu) { menu.hidden = !(bilgi && sayfaIzinli('onaylar', bilgi.rol)); }
    if (kurumMenu) { kurumMenu.hidden = !(bilgi && sayfaIzinli('kurum', bilgi.rol)); }
    if (!kutu) { return; }

    var sayi = bilgi && ISG.yetki ? ISG.yetki.bekleyenSayisi() : 0;
    kutu.textContent = sayi > 99 ? '99+' : String(sayi);
    kutu.hidden = !sayi;
    kutu.title = sayi ? sayi + ' bekleyen değişiklik talebi' : '';
  }

  /* Menüyü ve kullanıcı alanını oturum rolüne göre düzenler. */
  function rolArayuzu() {
    var bilgi = aktifRol();
    Array.prototype.forEach.call(document.querySelectorAll('.menu-oge[data-sayfa]'), function (dugme) {
      var sayfa = dugme.getAttribute('data-sayfa');
      if (sayfa === 'onaylar') { return; }
      dugme.hidden = !sayfaIzinli(sayfa, bilgi && bilgi.rol);
    });

    document.body.classList.toggle('salt-okunur', !!(bilgi && bilgi.rol.id === 'goruntuleyici'));
    onayRozeti();

    /* Kullanıcı yönetimi yalnızca yöneticiye açıktır. */

    if (!sayfaIzinli(aktifSayfa(), bilgi && bilgi.rol)) {
      UI.kapsam = '';
      if (String(global.location.hash || '') !== '#panel') { global.location.hash = '#panel'; }
    }
  }

  /* ---------- FAZ-1: OSGB bağlam şeridi (yalnız Sistem Yöneticisi) ----------

     Şerit YALNIZ `sistemYoneticisi` oturumunda görünür; başka rolde (OSGB
     Müdürü, uzman, görüntüleyici, yönetici, oturumsuz) HTML'e dokunulmaz ve
     şerit `hidden` kalır. Bağlam YALNIZ bellekte tutulur (`yetki.js:
     osgbKapsam*`) — bu şerit bir yetki kaynağı DEĞİLDİR, yalnız hangi OSGB'nin
     listeleneceğini seçer. Seçenekler iki `<optgroup>`a ayrılır (aktif /
     pasif OSGB); pasif kayıt seçilebilir kalır ama ayrı gruptadır. Odak
     seçicide kalır: seçenek listesi yalnız içerik DEĞİŞTİĞİNDE yeniden kurulur
     (`UI.osgbBaglamImza`), aksi hâlde yalnız `value` yazılır. */
  function osgbBaglamCiz() {
    var serit = el('osgbBaglam');
    var secim = el('osgbBaglamSec');
    if (!serit || !secim) { return; }
    var o = ISG.yetki ? ISG.yetki.oturum() : null;
    var rol = o ? ISG.yetki.rolTanimi(o.rol) : null;
    if (!rol || rol.id !== 'sistemYoneticisi') {
      serit.hidden = true;
      serit.classList.remove('osgb-baglam-secili');
      UI.osgbBaglamImza = '';
      if (secim.innerHTML) { secim.innerHTML = ''; }
      var temizleGizli = serit.querySelector('[data-islem="osgb-kapsam-temizle"]');
      if (temizleGizli) { temizleGizli.hidden = true; }
      var notGizli = el('osgbBaglamNot');
      if (notGizli) { notGizli.hidden = true; }
      return;
    }
    var baglam = ISG.yetki.osgbKapsam();
    var kurumlar = (D.al().kurumlar || []).filter(function (kurum) { return kurum && kurum.id; });
    var aktifler = kurumlar.filter(function (kurum) { return kurum.aktif !== false; });
    var pasifler = kurumlar.filter(function (kurum) { return kurum.aktif === false; });
    var secenek = function (kurum) {
      return '<option value="' + B.kacis(kurum.id) + '">' + B.kacis(kurum.ad || kurum.id) +
        (kurum.aktif === false ? ' (pasif)' : '') + '</option>';
    };
    var imza = (baglam ? baglam.id : '') + '|' + kurumlar.map(function (kurum) {
      return String(kurum.id) + ':' + String(kurum.ad || '') + ':' + (kurum.aktif === false ? '0' : '1');
    }).join(',');
    if (UI.osgbBaglamImza !== imza) {
      UI.osgbBaglamImza = imza;
      secim.innerHTML = '<option value="">Tüm OSGB\'ler</option>' +
        (aktifler.length
          ? '<optgroup label="Aktif OSGB\'ler">' + aktifler.map(secenek).join('') + '</optgroup>' : '') +
        (pasifler.length
          ? '<optgroup label="Pasif OSGB\'ler">' + pasifler.map(secenek).join('') + '</optgroup>' : '');
    }
    secim.value = baglam ? baglam.id : '';
    serit.hidden = false;
    /* FAZ-4.5: seçili OSGB varken şerit sakin marka vurgusu alır ve sıfırlama
       düğmesi görünür; seçim yokken düğme GİZLİDİR (zaten "Tüm OSGB'ler"
       listelenmektedir). Seçimin kendisi açılır kutuda yazar; ayrı özet metni
       yoktur, değişim duyurusu `#bildirimler` canlı bölgesinden yapılır. */
    serit.classList.toggle('osgb-baglam-secili', !!baglam);
    var temizleDugme = serit.querySelector('[data-islem="osgb-kapsam-temizle"]');
    if (temizleDugme) { temizleDugme.hidden = !baglam; }
    /* Bilgi notu (K-14): pilot modda seçili OSGB oturumdaki OSGB'den farklıysa
       mesleki kayıtlar (personel/dosya/plan/sağlık) sunucuda okunamaz/yazılamaz.
       Kullanıcıya teknik kural kodu gösterilmez; sakin bilgi cümlesi yazılır
       ("Bulut modül kayıtları bu OSGB için salt bilgi modunda."). Not yalnız
       bilgilendirir; hiçbir isteği engellemez veya açmaz. */
    var not = el('osgbBaglamNot');
    if (not) {
      var pilot = ISG.bulut && ISG.bulut.pilot;
      var pilotModu = !!(pilot && typeof pilot.modu === 'function' && pilot.modu() === true);
      var oturumOsgb = (pilot && typeof pilot.osgbId === 'function') ? String(pilot.osgbId() || '') : '';
      not.hidden = !(baglam && pilotModu && oturumOsgb && oturumOsgb !== baglam.id);
    }
  }

  /* Bağlam değişimi: yetki katmanına yazılır, işyeri süzgeci (`UI.kapsam`) ve
     işyerine bağlı ekran durumu temizlenir, ekran yeniden çizilir ve değişim
     MEVCUT canlı bölgeden (`#bildirimler`, aria-live=polite) duyurulur. Odak
     seçicide kalır.

     FAZ-4.5: bulut ekip listesi (`UI.pilotEkip`) bir OSGB'ye aittir; bağlam
     değişince bellekten temizlenir (açık düzenleme hedefi dâhil). `#ekip`
     ekranı açıksa ve bir OSGB seçiliyse `ciz()` yeni OSGB için listeyi bir kez
     sessizce yeniden çeker; "Tüm OSGB'ler" seçiliyse istek atılmaz, ekran
     yönlendirme gösterir. */
  function osgbBaglamDegistir(id) {
    var secili = null;
    try {
      secili = ISG.yetki.osgbKapsamSec(id);
    } catch (hata) {
      B.bildir((hata && hata.message) || 'OSGB bağlamı değiştirilemedi.', 'hata');
      ciz(true);
      return;
    }
    UI.kapsam = '';
    kapsamDurumunuTemizle();
    pilotEkipDurumunuTemizle();
    ciz(true);
    B.bildir(secili
      ? ('OSGB bağlamı: ' + secili.ad + '. İşyerleri, ekip ve sistem listeleri bu OSGB\'ye süzülür.')
      : 'OSGB bağlamı: Tüm OSGB\'ler görüntüleniyor.', 'bilgi');
    var secim = el('osgbBaglamSec');
    if (secim) { try { secim.focus(); } catch (hata) { /* yok say */ } }
  }

  /* Alt çubuktaki kayıt durumu: yerel depolama + bulut eşitleme özeti. */
  function kayitDurumuCiz() {
    var durum = el('kayitDurumu');
    if (!durum) { return; }
    var bilgi = bulutVarMi() ? ISG.bulut.ozet() : null;
    var kalici = D.kaliciMi();
    var metin = kalici ? ((bilgi && bilgi.metin) || 'Yerel kayıt açık') : 'Kayıt yapılamıyor (gizli mod)';
    var ayrinti = !kalici
      ? 'Tarayıcı yerel depolamaya izin vermiyor; sayfayı normal pencerede açın.'
      : ((bilgi && bilgi.ayrinti) || 'Veriler bu cihazda saklanır.');
    durum.classList.toggle('hata', !kalici || !!(bilgi && bilgi.hata));
    durum.title = ayrinti;
    durum.innerHTML = '<span></span>' + B.kacis(metin);
  }

  function rozetleriGuncelle() {
    var hesap = veri();
    var dosyaOzet = ISG.dosyaOzeti(hesap.dosyalar || []);
    var sahaOzet = ISG.tespitOzeti(hesap.tespitler || []);
    [
      ['rozetDosya', dosyaOzet.gecen, 'Süresi geçen belge'],
      ['rozetSaha', sahaOzet.geciken, 'Geciken saha faaliyeti']
    ].forEach(function (satir) {
      var kutu = el(satir[0]);
      if (!kutu) { return; }
      kutu.textContent = satir[1] > 99 ? '99+' : String(satir[1]);
      kutu.hidden = !satir[1];
      kutu.title = satir[2];
    });

    var o = ISG.yetki ? ISG.yetki.oturum() : null;
    var rol = o && ISG.yetki ? ISG.yetki.rolTanimi(o.rol) : null;
    var kullanici = (o && (o.adSoyad || o.eposta)) || hesap.ayarlar.kullanici || 'Yönetici';
    var avatar = el('kullaniciAvatar');
    if (avatar) { avatar.textContent = basHarfler(kullanici); }
    var ad = el('kullaniciAd');
    if (ad) { ad.textContent = kullanici; }
    var gorev = el('kullaniciGorev');
    if (gorev) {
      gorev.textContent = (rol ? rol.ad + (o.gorev ? ' · ' + o.gorev : '') : '') || hesap.ayarlar.gorev || 'Yönetici oturumu';
    }

    onayRozeti();

    kayitDurumuCiz();
  }

  function ciz(sessiz) {
    var sayfa = aktifSayfa();
    var hesap = veri();
    var gorunum = el('gorunum');
    var bilgi = aktifRol();
    /* OP-SEC-04 (L3): her çizim tek yetki kapısından geçer. Adres çubuğuna
       doğrudan yazılan ya da hash değişimiyle gelen sayfa izinli değilse
       sayfa çizicisi HİÇ çağrılmaz (veri basılmaz). Giriş sonrası, hashchange
       ve doğrudan ciz() çağrıları aynı kapıya girer. */
    var izinli = !!(bilgi && sayfaIzinli(sayfa, bilgi.rol));
    /* Ataması olmayan hesap veri ekranı göremez: adres çubuğuna doğrudan
       #saglik / #personel / #rapor yazılsa da veri basılmaz, uyarı gösterilir. */
    var engel = atamaEngeli() && !izinli;
    if (gorunum) {
      if (engel) {
        gorunum.innerHTML = atamasizEkrani(bilgi && bilgi.rol);
      } else if (!izinli) {
        /* Rolü nedeniyle kapalı sayfa: sabit, veri içermeyen "Erişim yok". */
        gorunum.innerHTML = erisimYokEkrani();
      } else {
        gorunum.innerHTML = ISG.sayfalar[sayfa](hesap);
      }
    }
    var baslik = engel ? 'İşyeri ataması gerekli' : (izinli ? SAYFA_BILGI[sayfa] : 'Erişim yok');

    var kirinti = el('kirintiSayfa');
    if (kirinti) { kirinti.textContent = baslik; }
    document.title = baslik + ' • İSG Takip';

    Array.prototype.forEach.call(document.querySelectorAll('.menu-oge[data-sayfa]'), function (dugme) {
      var aktif = dugme.getAttribute('data-sayfa') === sayfa;
      dugme.classList.toggle('aktif', aktif);
      if (aktif) { dugme.setAttribute('aria-current', 'page'); }
      else { dugme.removeAttribute('aria-current'); }
    });

    rozetleriGuncelle();
    /* FAZ-1: üst şeritteki OSGB bağlam şeridi (yalnız Sistem Yöneticisi). */
    osgbBaglamCiz();

    /* FAZ-4.1 / FAZ-4.5: pilot ekip listesi `#ekip` ve `#isyerleri` ekranları
       açıldığında, kapı açıkken BİR kez sessizce okunur (giriş akışında ek
       istek yok; `#isyerleri` için liste işyeri diyaloğundaki uzman/onay
       seçeneklerini besler). `pilotEkipHata` doluysa okuma başarısız olmuştur:
       ekran hata + Yenile gösterir, her çizimde istemci kendiliğinden yeni
       istek ATMAZ. Sistem Yöneticisi bir OSGB seçmeden okuma YAPILMAZ (hangi
       OSGB'nin ekibi olduğu belirsizdir; ekran yönlendirme çizer). */
    if ((sayfa === 'ekip' || sayfa === 'isyerleri') && izinli &&
      !UI.pilotEkipYuklendi && !UI.pilotEkipHata && !pilotEkipOsgbBekleniyor()) {
      pilotEkipListesiYenile();
    }

    var katla = el('menuKatla');
    if (katla) {
      var metin = katla.querySelector('span');
      if (metin) { metin.textContent = document.body.classList.contains('menu-kapali') ? 'Menüyü göster' : 'Menüyü gizle'; }
    }

    if (!sessiz) {
      kenariKapat();
      try { global.scrollTo({ top: 0, behavior: 'smooth' }); } catch (hata) { global.scrollTo(0, 0); }
    }

    if (sessiz && odakBilgi) {
      var kutu = document.querySelector('[data-ui="' + odakBilgi + '"]');
      if (kutu) {
        try {
          kutu.focus();
          var uzunluk = String(kutu.value || '').length;
          if (kutu.setSelectionRange) { kutu.setSelectionRange(uzunluk, uzunluk); }
        } catch (hata) { /* yok say */ }
      }
      odakBilgi = null;
    }
  }


  function cizGecikmeli() {
    if (cizZamanlayici) { global.clearTimeout(cizZamanlayici); }
    cizZamanlayici = global.setTimeout(function () { cizZamanlayici = null; ciz(true); }, 260);
  }

  /* ---------- Kenar menü ---------- */

  function kenariKapat() {
    var kenar = el('kenar');
    if (kenar) { kenar.classList.remove('acik'); }
    var perde = el('perde');
    if (perde) { perde.hidden = true; }
    var dugme = el('menuAc');
    if (dugme) { dugme.setAttribute('aria-expanded', 'false'); }
  }

  function kenariAc() {
    var kenar = el('kenar');
    if (kenar) { kenar.classList.add('acik'); }
    var perde = el('perde');
    if (perde) { perde.hidden = false; }
    var dugme = el('menuAc');
    if (dugme) { dugme.setAttribute('aria-expanded', 'true'); }
  }

  function menuDurumu(acik) {
    document.body.classList.toggle('menu-kapali', !acik);
    var katla = el('menuKatla');
    if (katla) {
      var metin = katla.querySelector('span');
      if (metin) { metin.textContent = acik ? 'Menüyü gizle' : 'Menüyü göster'; }
      katla.setAttribute('aria-expanded', acik ? 'true' : 'false');
    }
    try { global.localStorage.setItem('isgtakip.menu', acik ? 'acik' : 'kapali'); } catch (hata) { /* yok say */ }
  }

  /* ---------- İşyeri / kurum ---------- */

  /* A′ modeli: işyerine uzman görevlendirmesi ve onay yetkilisi seçimi.
     Görevlendirme yalnız onay akışını belirler; uzmanın rolünü, işyeri
     yetkisini veya veri erişimini DEĞİŞTİRMEZ (yetki.js: onayDurumu).
     Liste, işyerinin kurumundaki uzman NİTELİĞİ taşıyan aktif hesaplardır:
     rolü `yetkili` olanlar ve rolü yönetici olup uzman sınıfı (A/B/C) dolu
     olanlar. Yönetici rolü tek başına uzmanlık vermez (P0-A/B); kurum dışı
     hesap atanamaz (depo katmanı da aynı kuralı uygular).
     `hekimDahil` true iken ATAMA ADAYI olarak kanonik İşyeri Hekimi hesapları
     (`nitelik === 'isyeriHekimi'`) da listelenir: hekim uzman sınıfı (A/B/C)
     şartı aranmadan aktif görevlendirme alıp sağlık kaydı yazar (K-02=A, O-2).
     Hekim İSG ONAY MERCİİ DEĞİLDİR: onay yetkilisi listesi bu fonksiyonu
     `hekimDahil` OLMADAN çağırır; sınıf eşiği ve K-02=A korunur. */
  function isyeriUzmanHesaplari(kurumId, hekimDahil) {
    var kullanicilar = (ISG.depo.al().kullanicilar || []);
    var liste = kullanicilar.filter(function (kullanici) {
      if (!kullanici || kullanici.aktif === false) { return false; }
      var uzmanMi = ISG.yetki && typeof ISG.yetki.uzmanNitelikli === 'function'
        ? ISG.yetki.uzmanNitelikli(kullanici)
        : !!(ISG.yetki && ISG.yetki.rolCoz && ISG.yetki.rolCoz(kullanici.rol) === 'yetkili');
      var hekimMi = hekimDahil === true && isyeriHekimiAdayiMi(kullanici);
      if (!uzmanMi && !hekimMi) { return false; }
      var hesapKurum = String(kullanici.kurumId || '');
      if (kurumId && hesapKurum && hesapKurum !== String(kurumId)) { return false; }
      return true;
    });
    /* Pilot köprüsü: bulut ekip üyeleri (bellekteki liste). Yalnız aynı
       OSGB'nin kurumunda listelenir; yerel hesap aynı kimlikle varsa yerel
       kayıt kazanır (çift satır oluşmaz). */
    var gorulen = {};
    liste.forEach(function (kullanici) { gorulen[String(kullanici.id)] = true; });
    pilotEkipUzmanHesaplari(kurumId).forEach(function (kullanici) {
      var anahtar = String(kullanici.id);
      if (gorulen[anahtar]) { return; }
      gorulen[anahtar] = true;
      liste.push(kullanici);
    });
    return liste.sort(function (a, b) {
      return String(a.adSoyad || a.eposta || '').localeCompare(String(b.adSoyad || b.eposta || ''), 'tr');
    });
  }

  /* Kanonik İşyeri Hekimi ATAMA ADAYI: aktif, rolü atanabilir (yetkili /
     yönetici) ve mesleki niteliği `isyeriHekimi`. Uzman sınıfı (A/B/C) ŞART
     DEĞİLDİR (hekim uzman sınıfı taşımaz). Bu kontrol yalnız aday listesini
     besler; yetki kararı vermez — hekim onay mercii sayılmaz (yetki.js
     `hekimNitelikli` + `saglikKarar`). */
  function isyeriHekimiAdayiMi(kullanici) {
    if (!kullanici || kullanici.aktif === false) { return false; }
    var rol = (ISG.yetki && typeof ISG.yetki.rolCoz === 'function')
      ? ISG.yetki.rolCoz(kullanici.rol) : String(kullanici.rol || '');
    if (rol !== 'yetkili' && rol !== 'yonetici') { return false; }
    var kod = typeof ISG.nitelikKodu === 'function'
      ? ISG.nitelikKodu(kullanici.nitelik) : String(kullanici.nitelik || '');
    return kod === 'isyeriHekimi';
  }

  function isyeriUzmanKutulari(kurumId, seciliIdler, bitisHaritasi) {
    var liste = isyeriUzmanHesaplari(kurumId, true);
    var harita = (bitisHaritasi && typeof bitisHaritasi === 'object') ? bitisHaritasi : {};
    if (!liste.length) {
      return '<p class="form-uyari" role="alert">Bu kurumda uzman niteliği taşıyan aktif hesap yok. ' +
        'Kullanıcılar ekranından rolü <strong>İSG uzmanı (yetkili)</strong> olan, ' +
        '<strong>yönetici + uzman sınıfı (A/B/C)</strong> girilmiş ya da ' +
        '<strong>İşyeri Hekimi</strong> niteliği taşıyan bir hesap ekleyin.</p>';
    }
    return liste.map(function (kullanici) {
      var uzmanMi = (ISG.yetki && typeof ISG.yetki.uzmanNitelikli === 'function')
        ? ISG.yetki.uzmanNitelikli(kullanici) : true;
      var sinif = uzmanMi
        ? (kullanici.uzmanSinifi ? (kullanici.uzmanSinifi + ' sınıfı') : 'uzman sınıfı belirtilmedi')
        : 'İşyeri hekimi — onay mercii değil, sağlık kaydı yazar';
      var ad = String(kullanici.adSoyad || kullanici.eposta || '');
      var bitis = String(harita[String(kullanici.id)] || '');
      return '<div class="isyeri-uzman-satiri">' +
        '<label><input type="checkbox" class="isyeri-uzman" value="' + B.kacis(kullanici.id) + '"' +
        (seciliIdler.indexOf(String(kullanici.id)) >= 0 ? ' checked' : '') + '>' +
        '<span><strong>' + B.kacis(ad) + '</strong>' +
        '<small>' + B.kacis(sinif) + '</small></span></label>' +
        '<label class="isyeri-uzman-bitis-alani"><small>Görev bitişi (boş = sınırsız)</small>' +
        '<input type="date" class="isyeri-uzman-bitis" data-kullanici-id="' + B.kacis(kullanici.id) + '"' +
        ' value="' + B.kacis(bitis) + '" aria-label="' + B.kacis(ad) +
        ' görevlendirme bitiş tarihi (boş = sınırsız)"></label>' +
        '</div>';
    }).join('');
  }

  function isyeriOnaySecenekleri(kurumId, seciliId) {
    /* Onay mercii listesi `hekimDahil` OLMADAN çağrılır: kanonik İşyeri Hekimi
       atama adayı olabilir ama İSG onay mercii olamaz (K-02=A, sınıf eşiği). */
    var liste = isyeriUzmanHesaplari(kurumId);
    var secenekler = '<option value="">Görevlendirilmiş uzmanlar (otomatik)</option>';
    var bulundu = false;
    liste.forEach(function (kullanici) {
      var seciliMi = String(kullanici.id) === String(seciliId);
      if (seciliMi) { bulundu = true; }
      secenekler += '<option value="' + B.kacis(kullanici.id) + '"' + (seciliMi ? ' selected' : '') + '>' +
        B.kacis((kullanici.adSoyad || kullanici.eposta) +
          (kullanici.uzmanSinifi ? ' (' + kullanici.uzmanSinifi + ')' : '')) + '</option>';
    });
    /* Seçili yetkili listede yoksa (ör. pasif hesap) seçim sessizce silinmesin. */
    if (seciliId && !bulundu) {
      var kayit = (ISG.depo.al().kullanicilar || []).filter(function (k) { return k.id === seciliId; })[0];
      /* Bulut kimliği (uuid) ekrana METİN olarak basılmaz: hesap çözülemiyorsa
         nötr etiket yazılır. Yerel kısa kimlik davranışı korunur. */
      var etiket = kayit ? (kayit.adSoyad || kayit.eposta)
        : (UYE_EKLE_UUID.test(String(seciliId).trim()) ? 'Seçili hesap' : seciliId);
      secenekler += '<option value="' + B.kacis(seciliId) + '" selected>' +
        B.kacis(etiket + ' — geçersiz atama') + '</option>';
    }
    return secenekler;
  }

  /* Kayıttaki (birleştirilmiş) görevlendirmelerden bitiş tarihi haritası:
     hesap kimliği → ISO tarih ('' = sınırsız). Form satırlarını doldurmak için. */
  function isyeriKayitBitisHaritasi(kayit) {
    var ham = (kayit && Array.isArray(kayit.uzmanGorevlendirmeleri))
      ? kayit.uzmanGorevlendirmeleri : [];
    var birlesik = (ISG.depo && typeof ISG.depo.gorevlendirmeBirlestir === 'function')
      ? ISG.depo.gorevlendirmeBirlestir(ham) : ham;
    var harita = {};
    birlesik.forEach(function (atama) {
      if (!atama || !atama.kullaniciId) { return; }
      harita[String(atama.kullaniciId)] = String(atama.bitis || '').slice(0, 10);
    });
    return harita;
  }

  /* Formdaki görevlendirme bitiş alanları: hesap kimliği → girilen tarih
     ('' boş = sınırsız). Satırı olmayan hesap haritada yer almaz. */
  function isyeriBitisHaritasi() {
    var harita = {};
    Array.prototype.forEach.call(
      document.querySelectorAll('#isyeriUzmanListesi .isyeri-uzman-bitis'),
      function (girdi) {
        var id = String(girdi.getAttribute('data-kullanici-id') || '').trim();
        if (!id) { return; }
        harita[id] = String(girdi.value || '').trim().slice(0, 10);
      }
    );
    return harita;
  }

  /* O-1: formdaki görevlendirme bitiş tarihlerini doğrular. Boş bitiş sınırsız
     demektir (mevcut davranış değişmez). Biçimi bozuk tarih ya da bitiş <
     başlangıç anlaşılır hata metniyle reddedilir; kayıt yazılmaz. Kural
     yetki.js `gorevlendirmeTarihiGecerliMi` ile aynı takvim denetimini kullanır
     (fail-closed). */
  function isyeriAtamaTarihHatasi(mevcutKayit) {
    var bitisler = isyeriBitisHaritasi();
    var baslangiclar = {};
    var ham = (mevcutKayit && Array.isArray(mevcutKayit.uzmanGorevlendirmeleri))
      ? mevcutKayit.uzmanGorevlendirmeleri : [];
    var birlesik = (ISG.depo && typeof ISG.depo.gorevlendirmeBirlestir === 'function')
      ? ISG.depo.gorevlendirmeBirlestir(ham) : ham;
    birlesik.forEach(function (atama) {
      if (!atama || !atama.kullaniciId) { return; }
      baslangiclar[String(atama.kullaniciId)] = String(atama.baslangic || '').slice(0, 10);
    });
    var gecerliTarih = function (metin) {
      if (typeof ISG.belgeBitisGecerliMi === 'function') { return ISG.belgeBitisGecerliMi(metin); }
      return /^\d{4}-\d{2}-\d{2}$/.test(metin);
    };
    var hata = '';
    Object.keys(bitisler).forEach(function (kullaniciId) {
      if (hata) { return; }
      var bitis = bitisler[kullaniciId];
      if (!bitis) { return; }
      if (!gecerliTarih(bitis)) {
        hata = 'Görevlendirme bitiş tarihi geçersiz: ' + bitis +
          '. YYYY-AA-GG biçiminde geçerli bir tarih girin ya da alanı boş bırakın.';
        return;
      }
      var baslangic = baslangiclar[kullaniciId] || '';
      if (baslangic && gecerliTarih(baslangic) && bitis < baslangic) {
        hata = 'Görevlendirme bitiş tarihi (' + bitis +
          ') başlangıç tarihinden (' + baslangic + ') önce olamaz.';
      }
    });
    return hata;
  }

  /* Formdaki işaretli uzmanları görevlendirme listesine çevirir. Var olan
     atamaların kimliği korunur: işareti kaldırılan atama SİLİNMEZ, `aktif`
     alanı false olur (denetim izi ve geçmiş kaybolmasın). O-1: satırı olan
     hesabın bitiş tarihi formdan okunur ('' = sınırsız); satırı olmayan hesapta
     (ör. hesap artık listede değil) kayıttaki değer korunur. */
  function isyeriUzmanAtamalari(mevcutKayit) {
    var seciliIdler = Array.prototype.map.call(
      document.querySelectorAll('#isyeriUzmanListesi .isyeri-uzman'),
      function (kutu) { return kutu.checked ? kutu.value : ''; }
    ).filter(function (deger) { return !!deger; });
    var bitisler = isyeriBitisHaritasi();
    var atamalar = (mevcutKayit && Array.isArray(mevcutKayit.uzmanGorevlendirmeleri)
      ? mevcutKayit.uzmanGorevlendirmeleri : []).filter(function (atama) {
        return atama && atama.kullaniciId;
      }).map(function (atama) {
        var kopya = {};
        Object.keys(atama).forEach(function (alan) { kopya[alan] = atama[alan]; });
        var id = String(atama.kullaniciId);
        kopya.aktif = seciliIdler.indexOf(id) >= 0;
        if (Object.prototype.hasOwnProperty.call(bitisler, id)) { kopya.bitis = bitisler[id]; }
        return kopya;
      });
    seciliIdler.forEach(function (kullaniciId) {
      var varMi = atamalar.some(function (atama) { return String(atama.kullaniciId) === kullaniciId; });
      if (!varMi) {
        atamalar.push({
          kullaniciId: kullaniciId, aktif: true,
          bitis: Object.prototype.hasOwnProperty.call(bitisler, kullaniciId) ? bitisler[kullaniciId] : ''
        });
      }
    });
    /* 2.30.0: aynı hesap için yinelenen satırlar (bulut birleşimi / içe aktarma)
       forma yansısa bile kayda TEK satır yazılır; aktif kayıt kazanır. */
    return (ISG.depo && typeof ISG.depo.gorevlendirmeBirlestir === 'function')
      ? ISG.depo.gorevlendirmeBirlestir(atamalar) : atamalar;
  }

  /* Kurum değişince görevlendirme listesi yenilenir: kurum dışı hesap
     görünmez, seçili olmayan atamalar düşer. Girilmiş bitiş tarihleri
     yenileme sırasında korunur. */
  function isyeriUzmanListesiniYenile() {
    var kurumSecimi = el('isyeriKurum');
    var kurumId = kurumSecimi ? String(kurumSecimi.value || '') : '';
    var seciliIdler = Array.prototype.map.call(
      document.querySelectorAll('#isyeriUzmanListesi .isyeri-uzman'),
      function (kutu) { return kutu.checked ? kutu.value : ''; }
    ).filter(function (deger) { return !!deger; });
    if (el('isyeriUzmanListesi')) {
      el('isyeriUzmanListesi').innerHTML = isyeriUzmanKutulari(kurumId, seciliIdler, isyeriBitisHaritasi());
    }
    if (el('isyeriOnayYetkilisi')) {
      var seciliYetkili = String(el('isyeriOnayYetkilisi').value || '');
      el('isyeriOnayYetkilisi').innerHTML = isyeriOnaySecenekleri(kurumId, seciliYetkili);
    }
  }

  /* İşyeri diyaloğu açık mı? (Ekip listesi sonradan geldiğinde uzman/onay
     listelerini tazelemek için.) */
  function isyeriDiyaloguAcikMi() {
    var diyalog = el('isyeriDiyalog');
    return !!(diyalog && (diyalog.open === true || diyalog.hasAttribute('open')));
  }

  function isyeriAc(id, varsayilanIsyeri) {
    var form = el('isyeriForm');
    var kayit = id ? veri().isyerleri.filter(function (i) { return i.id === id; })[0] : null;
    form.reset();
    uyariGoster('isyeriUyari', '');
    /* Pilot modda uzman listesi ve onay yetkilisi bulut ekip üyelerinden de
       beslenir. Liste henüz okunmadıysa burada BİR kez sessizce okunur
       (`#ekip` ekranını açmak gerekmez); okuma bitince listeler tazelenir. */
    pilotEkipOtomatikYenile();

    form.elements.id.value = kayit ? kayit.id : '';
    el('isyeriBaslik').textContent = kayit ? 'İşyerini düzenle' : 'Yeni işyeri';
    /* Kurum alanı tek kurumlu kurulumda otomatik seçilir; çok kurumda
       yönetici açıkça seçer, boş bırakılırsa işyeri hiçbir kuruma bağlanmaz.
       Sınırlı yönetici yalnız yönetim kapsamındaki kurumları görür. */
    var kapsam = ISG.yetki.yonetimKapsami ? ISG.yetki.yonetimKapsami() : null;
    var sinirli = !!(kapsam && kapsam.yonetir && !kapsam.tum);
    /* FAZ-3.8 (Seçenek 2): OSGB Müdürü işyerini YALNIZ kendi kurumuna
       bağlayabilir; formda başka kurum seçeneği sunulmaz ve bağ zorunludur.
       Kurum bağı olmayan hesap işyeri açamaz (yetki.js aynı kuralı uygular). */
    var isyeriMudur = !!(kapsam && kapsam.isyeriYonetir);
    var kendiKurum = String((kapsam && kapsam.kurumId) || '');
    var kurumlar = sinirli ? (ISG.yetki.yonetimVerisi().kurumlar || []) : (veri().kurumlar || []);
    var varsayilanKurum = isyeriMudur
      ? kendiKurum
      : ((kayit && kayit.kurumId) || (kurumlar.length === 1 ? kurumlar[0].id : '') || '');
    /* FAZ-1: bir OSGB bağlamı seçiliyken (yalnız Sistem Yöneticisi) yeni işyeri
       o OSGB'ye bağlanır; kurum alanı seçili OSGB'ye sabitlenir. Var olan kayıt
       düzenleniyorsa ve kayıt başka kurumdaysa alan DEĞİŞTİRİLMEZ (kapsam
       kaybına yol açmamak için liste normal kurum seçeneklerini gösterir). */
    var osgbBaglam = (ISG.yetki && typeof ISG.yetki.osgbKapsam === 'function')
      ? ISG.yetki.osgbKapsam() : null;
    var osgbSabit = !!(osgbBaglam && !isyeriMudur &&
      (!kayit || !kayit.kurumId || kayit.kurumId === osgbBaglam.id));
    if (osgbSabit) { varsayilanKurum = osgbBaglam.id; }
    if (form.elements.kurumId) {
      if (isyeriMudur) {
        var kendiKurumAdi = (kurumlar.filter(function (kurum) {
          return kurum && kurum.id === kendiKurum;
        })[0] || {}).ad || 'Kendi kurumum (OSGB)';
        form.elements.kurumId.innerHTML = '<option value="' + B.kacis(kendiKurum) + '" selected>' +
          B.kacis(kendiKurumAdi) + '</option>';
      } else if (osgbSabit) {
        form.elements.kurumId.innerHTML = '<option value="' + B.kacis(osgbBaglam.id) + '" selected>' +
          B.kacis(osgbBaglam.ad) + '</option>';
      } else {
        form.elements.kurumId.innerHTML = kurumSecenekleri(varsayilanKurum);
      }
      form.elements.kurumId.value = varsayilanKurum;
    }
    if (kayit) {
      ['ad', 'tehlikeSinifi', 'calisanSayisi', 'sgkSicil', 'yetkili', 'adres', 'sektor'].forEach(function (alan) {
        if (form.elements[alan]) { form.elements[alan].value = kayit[alan] || ''; }
      });
      form.elements.ana.checked = !!kayit.ana;
    } else {
      form.elements.tehlikeSinifi.value = 'tehlikeli';
      form.elements.calisanSayisi.value = '0';
      if (varsayilanIsyeri) { form.elements.ana.checked = false; }
    }
    /* A′ atama alanları her açılışta tazelenir. */
    if (el('isyeriUzmanListesi')) {
      var seciliAtamalar = (kayit && Array.isArray(kayit.uzmanGorevlendirmeleri) ? kayit.uzmanGorevlendirmeleri : [])
        .filter(function (atama) { return atama && atama.kullaniciId && atama.aktif !== false; })
        .map(function (atama) { return String(atama.kullaniciId); });
      el('isyeriUzmanListesi').innerHTML = isyeriUzmanKutulari(varsayilanKurum, seciliAtamalar, isyeriKayitBitisHaritasi(kayit));
    }
    if (el('isyeriOnayYetkilisi')) {
      el('isyeriOnayYetkilisi').innerHTML = isyeriOnaySecenekleri(varsayilanKurum, String((kayit && kayit.onayYetkilisiId) || ''));
    }
    diyalogAc(el('isyeriDiyalog'), form.elements.ad);
  }

  function kurumAc() {
    var form = el('kurumForm');
    form.reset();
    uyariGoster('kurumUyari', '');
    form.elements.kurum.value = veri().ayarlar.kurum || '';
    diyalogAc(el('kurumDiyalog'), form.elements.kurum);
  }

  /* ---------- Personel / eğitim ---------- */

  function personelAc(id, isyeriId) {
    var form = el('personelForm');
    var hesap = veri();
    var kayit = id ? hesap.personel.filter(function (p) { return p.id === id; })[0] : null;
    form.reset();
    uyariGoster('personelUyari', '');
    el('personelIsyeri').innerHTML = isyeriSecenekleri(kayit ? kayit.isyeriId : (isyeriId || UI.kapsam || (hesap.isyerleri[0] || {}).id));
    form.elements.id.value = kayit ? kayit.id : '';
    el('personelBaslik').textContent = kayit ? 'Personeli düzenle' : 'Yeni personel';

    if (kayit) {
      ['adSoyad', 'sicil', 'tc', 'meslek', 'departman', 'grupKodu', 'sube', 'iseBaslama', 'kidemTarihi', 'telefon', 'cinsiyet', 'durum'].forEach(function (alan) {
        if (form.elements[alan]) { form.elements[alan].value = kayit[alan] || ''; }
      });
    } else {
      var seciliIsyeri = form.elements.isyeriId.value;
      form.elements.sicil.value = String(hesap.personel.filter(function (p) { return p.isyeriId === seciliIsyeri; }).length + 1);
      form.elements.durum.value = 'aktif';
      form.elements.iseBaslama.value = B.bugunIso();
    }
    diyalogAc(el('personelDiyalog'), form.elements.adSoyad);
  }

  function egitimSecenekleri(secili) {
    var liste = veri().personel.slice().sort(function (a, b) { return a.adSoyad.localeCompare(b.adSoyad, 'tr'); });
    return '<option value="">Seçiniz…</option>' + liste.map(function (kisi) {
      var pasif = kisi.durum === 'aktif' ? '' : ' (pasif)';
      return '<option value="' + B.kacis(kisi.id) + '"' + (kisi.id === secili ? ' selected' : '') + '>' +
        B.kacis(kisi.adSoyad + pasif) + '</option>';
    }).join('');
  }

  function egitimOnizleme(saatSifirla) {
    var form = el('egitimForm');
    if (!form) { return; }
    var hesap = veri();
    var kisi = hesap.personel.filter(function (p) { return p.id === form.elements.personelId.value; })[0];
    var isyeri = kisi ? ISG.isyeriBul(hesap, kisi.isyeriId) : null;
    var tur = ISG.egitimTuru(form.elements.tur.value);
    var tarih = form.elements.tarih.value;
    var gecerlilik = tarih ? ISG.egitimGecerlilik(form.elements.tur.value, isyeri ? isyeri.tehlikeSinifi : 'tehlikeli', tarih) : '';
    form.elements.gecerlilik.value = gecerlilik ? B.tarih(gecerlilik) : '';

    var sinif = isyeri ? ISG.RISK_SINIFLARI[isyeri.tehlikeSinifi] : null;
    if (saatSifirla && !form.elements.sureSaat.value) {
      form.elements.sureSaat.value = tur.saat || (sinif ? sinif.temelSaat : 8);
    }
    var ipucu = el('egitimIpucu');
    if (ipucu) {
      var parcalar = [tur.not || ''];
      if (sinif && !tur.saat) { parcalar.push(kisi.adSoyad + ' için ' + sinif.temelSaat + ' saat'); }
      if (gecerlilik) { parcalar.push('Geçerlilik bitişi: ' + B.tarih(gecerlilik)); }
      ipucu.textContent = parcalar.filter(Boolean).join(' • ');
    }
  }

  function egitimAc(id, personelId) {
    var form = el('egitimForm');
    var hesap = veri();
    var kayit = id ? hesap.egitimler.filter(function (e) { return e.id === id; })[0] : null;
    form.reset();
    uyariGoster('egitimUyari', '');
    el('egitimPersonel').innerHTML = egitimSecenekleri(kayit ? kayit.personelId : personelId);
    el('egitimTur').innerHTML = ISG.EGITIM_TURLERI.map(function (tur) {
      return '<option value="' + tur.id + '">' + B.kacis(tur.ad) + '</option>';
    }).join('');
    form.elements.id.value = kayit ? kayit.id : '';
    el('egitimBaslik').textContent = kayit ? 'Eğitim kaydını düzenle' : 'Yeni eğitim';

    if (kayit) {
      form.elements.tur.value = kayit.tur;
      form.elements.tarih.value = kayit.tarih || '';
      form.elements.sureSaat.value = kayit.sureSaat || '';
      form.elements.egitmen.value = kayit.egitmen || '';
    } else {
      form.elements.tarih.value = B.bugunIso();
      form.elements.sureSaat.value = '';
    }
    egitimOnizleme(!kayit);
    diyalogAc(el('egitimDiyalog'), form.elements.personelId);
  }

  /* ---------- Dosya maddesi / plan / saha ---------- */

  function dosyaAc(id, isyeriId) {
    var form = el('dosyaForm');
    var hesap = veri();
    var kayit = id ? hesap.dosyalar.filter(function (d) { return d.id === id; })[0] : null;
    form.reset();
    bekleyenBelgeler = [];
    uyariGoster('dosyaUyari', '');
    var mevcutIsyeri = kayit ? kayit.isyeriId : (isyeriId || UI.kapsam || (hesap.isyerleri[0] || {}).id);
    var secenekler = isyeriSecenekleri(mevcutIsyeri);
    /* Kaydın işyeri seçenekler arasında yoksa (ör. kapsam filtresi) eklenir; aksi
       hâlde tarayıcı ilk işyerini seçer ve kayıt yanlış işyerine taşınırdı. */
    if (mevcutIsyeri && secenekler.indexOf('value="' + mevcutIsyeri + '"') < 0) {
      var sahip = (D.al().isyerleri || []).filter(function (isyeri) { return isyeri.id === mevcutIsyeri; })[0];
      secenekler = '<option value="' + B.kacis(mevcutIsyeri) + '" selected>' +
        B.kacis((sahip && (sahip.ad || sahip.kisaAd)) || mevcutIsyeri) + '</option>' + secenekler;
    }
    el('dosyaIsyeri').innerHTML = secenekler;
    if (mevcutIsyeri) { el('dosyaIsyeri').value = mevcutIsyeri; }
    form.elements.id.value = kayit ? kayit.id : '';
    el('dosyaBaslik').textContent = kayit ? 'Kontrol maddesini düzenle' : 'Yeni kontrol maddesi';
    if (kayit) {
      ['madde', 'bolum', 'durum', 'sorumlu', 'yenileme', 'kontrolTarihi', 'aciklama'].forEach(function (alan) {
        if (form.elements[alan]) { form.elements[alan].value = kayit[alan] || ''; }
      });
    } else {
      form.elements.durum.value = 'incelenmedi';
    }
    belgeleriCiz(kayit ? kayit.id : '');
    diyalogAc(el('dosyaDiyalog'), form.elements.madde);
  }

  /* ---------- Hazır dosya kontrol listeleri ---------- */

  /* Seçili işyeri + liste için "kaç madde eklenecek" önizlemesi. */
  function listeOnizlemeGuncelle() {
    var kutu = el('listeOnizleme');
    if (!kutu) { return; }
    var sablon = typeof ISG.listeSablonBul === 'function' ?
      ISG.listeSablonBul((el('listeSablon') || {}).value || '') : null;
    if (!sablon) {
      kutu.innerHTML = B.bosDurum('Liste seçilmedi', 'Aşağıdan bir kontrol listesi seçin.', 'i-folder');
      return;
    }
    var isyeriId = (el('listeIsyeri') || {}).value || '';
    var dosyalar = (veri().dosyalar || []).filter(function (dosya) { return dosya.isyeriId === isyeriId; });
    var ozet = ISG.listeKarsilastir(sablon, dosyalar);
    var bolumler = (sablon.bolumler || []).map(function (bolum) {
      return B.kacis(bolum.ad) + ' (' + B.sayi((bolum.maddeler || []).length) + ')';
    }).join(' · ');
    /* Aynı işyeri adına birden fazla liste uygunsa (ör. kadrolu / daire) kullanıcı uyarılır. */
    var isyeri = (veri().isyerleri || []).filter(function (kayit) { return kayit.id === isyeriId; })[0];
    var eslesenler = typeof ISG.listeEsleyenSablonlar === 'function' ?
      (ISG.listeEsleyenSablonlar(isyeri) || []) : [];

    kutu.innerHTML =
      '<p><strong>' + B.sayi(ozet.toplam) + '</strong> madde · <strong>' + B.sayi(ozet.yeni) +
        '</strong> yeni kayıt eklenecek · ' + B.sayi(ozet.mevcut) + ' madde zaten açık · ' +
        B.sayi(ozet.eksik) + ' madde eksik işaretli.</p>' +
      (ozet.yeni ? '' : '<p class="hucre-alt">Bu liste işyerinde zaten tam; eklenecek yeni madde yok.</p>') +
      (eslesenler.length > 1 ? '<p class="hucre-alt">Bu işyeri adına ' + eslesenler.length +
        ' liste uygun: ' + eslesenler.map(function (s) { return B.kacis(s.ad); }).join(' · ') + '</p>' : '') +
      '<p class="hucre-alt">' + B.kacis(sablon.kaynak || '') + '</p>' +
      '<p class="hucre-alt">' + bolumler + '</p>' +
      (sablon.kontrolTarihi ? '<p class="hucre-alt">Kontrol tarihi: ' + B.tarih(sablon.kontrolTarihi) +
        (sablon.sonrakiKontrol ? ' · sıradaki kontrol: ' + B.tarih(sablon.sonrakiKontrol) : '') + '</p>' : '') +
      (sablon.duzenleyen ? '<p class="hucre-alt">' + B.kacis(sablon.duzenleyen) + '</p>' : '') +
      (sablon.genelDegerlendirme ? '<p class="hucre-alt">' + B.kacis(sablon.genelDegerlendirme) + '</p>' : '');
  }

  /* İşyeri adına göre eşleşen liste (ör. kısa ad → aynı adı taşıyan şablon). */
  function listeOnerilenSablon() {
    var alan = el('listeIsyeri');
    if (!alan || typeof ISG.listeEsleyenSablonlar !== 'function') { return null; }
    var isyeri = (veri().isyerleri || []).filter(function (kayit) { return kayit.id === alan.value; })[0];
    return ISG.listeEsleyenSablonlar(isyeri)[0] || null;
  }

  function listeIsyeriDegisti() {
    var onerilen = listeOnerilenSablon();
    var secim = el('listeSablon');
    if (onerilen && secim) { secim.value = onerilen.kod; }
    listeOnizlemeGuncelle();
  }

  /* ---------- Uygulanan hazır listeyi silme ---------- */

  /* Silme diyaloğu yalnızca hazır şablondan üretilmiş kayıtları görür; elle
     eklenen maddeler hiçbir zaman toplu silinmez. */
  function listeUygulananlari(isyeriId) {
    if (typeof ISG.listeUygulananOzeti !== 'function') { return []; }
    var dosyalar = (veri().dosyalar || []).filter(function (dosya) {
      return dosya.sablon && (!isyeriId || dosya.isyeriId === isyeriId);
    });
    return ISG.listeUygulananOzeti(dosyalar);
  }

  function listeGeriAlIsyerleri() {
    var sayilar = {};
    (veri().dosyalar || []).forEach(function (dosya) {
      if (!dosya.sablon) { return; }
      sayilar[dosya.isyeriId] = (sayilar[dosya.isyeriId] || 0) + 1;
    });
    return Object.keys(sayilar).map(function (isyeriId) {
      return { id: isyeriId, adet: sayilar[isyeriId] };
    });
  }

  function listeGeriAlKayitlar() {
    var isyeriId = (el('listeGeriAlIsyeri') || {}).value || '';
    var kod = (el('listeGeriAlSablon') || {}).value || '';
    var bolum = (el('listeGeriAlBolum') || {}).value || '';
    return (veri().dosyalar || []).filter(function (dosya) {
      if (dosya.isyeriId !== isyeriId || dosya.sablon !== kod) { return false; }
      return !bolum || dosya.bolum === bolum;
    });
  }

  function listeGeriAlOzetGuncelle() {
    var kutu = el('listeGeriAlOzet');
    if (!kutu) { return; }
    var kayitlar = listeGeriAlKayitlar();
    if (!kayitlar.length) {
      kutu.innerHTML = B.bosDurum('Silinecek kayıt yok',
        'Bu seçimde hazır listeden üretilmiş madde bulunmuyor.', 'i-folder');
      return;
    }
    var belge = kayitlar.reduce(function (toplam, dosya) { return toplam + D.belgeler(dosya.id).length; }, 0);
    var bolumler = [];
    var sayilar = {};
    kayitlar.forEach(function (dosya) {
      var ad = dosya.bolum || 'Bölüm belirtilmemiş';
      if (!sayilar[ad]) { sayilar[ad] = 0; bolumler.push(ad); }
      sayilar[ad] += 1;
    });
    kutu.innerHTML = '<p><strong>' + B.sayi(kayitlar.length) + '</strong> kontrol maddesi silinecek' +
      (belge ? ' · <strong>' + B.sayi(belge) + '</strong> bağlı belge de kaldırılacak' : '') + '.</p>' +
      '<p class="hucre-alt">' + bolumler.map(function (ad) {
        return B.kacis(ad) + ' (' + B.sayi(sayilar[ad]) + ')';
      }).join(' · ') + '</p>' +
      '<p class="hucre-alt">Yalnızca hazır listeden üretilen maddeler silinir; elle eklenenler korunur. ' +
      'Silme geri alınamaz.</p>';
  }

  function listeGeriAlBolumDoldur() {
    var alan = el('listeGeriAlBolum');
    if (!alan) { return; }
    var onceki = alan.value;
    var ozet = listeUygulananlari((el('listeGeriAlIsyeri') || {}).value).filter(function (kayit) {
      return kayit.kod === (el('listeGeriAlSablon') || {}).value;
    })[0];
    var bolumler = (ozet && ozet.bolumler) || [];
    alan.innerHTML = '<option value="">Tüm liste · ' + B.sayi((ozet && ozet.adet) || 0) + ' madde</option>' +
      bolumler.map(function (bolum) {
        return '<option value="' + B.kacis(bolum.ad) + '">' + B.kacis(bolum.ad) +
          ' · ' + B.sayi(bolum.adet) + ' madde</option>';
      }).join('');
    var korunuyor = onceki && bolumler.some(function (bolum) { return bolum.ad === onceki; });
    alan.value = korunuyor ? onceki : '';
    listeGeriAlOzetGuncelle();
  }

  function listeGeriAlDoldur() {
    var alan = el('listeGeriAlSablon');
    if (!alan) { return; }
    var ozetler = listeUygulananlari((el('listeGeriAlIsyeri') || {}).value);
    alan.innerHTML = ozetler.map(function (ozet) {
      return '<option value="' + B.kacis(ozet.kod) + '">' + B.kacis(ozet.kod) +
        ' · ' + B.sayi(ozet.adet) + ' madde</option>';
    }).join('');
    listeGeriAlBolumDoldur();
  }

  function listeGeriAlAc(isyeriId) {
    var form = el('listeGeriAlForm');
    if (!form) { return; }
    var isyerleri = listeGeriAlIsyerleri();
    if (!isyerleri.length) {
      B.bildir('Hazır listeden üretilmiş kayıt bulunmadı, silinecek liste yok.', 'uyari');
      return;
    }
    form.reset();
    uyariGoster('listeGeriAlUyari', '');
    var hedef = isyeriId || UI.kapsam || '';
    var secili = isyerleri.some(function (isyeri) { return isyeri.id === hedef; }) ? hedef : isyerleri[0].id;
    el('listeGeriAlIsyeri').innerHTML = isyerleri.map(function (isyeri) {
      return '<option value="' + B.kacis(isyeri.id) + '"' + (isyeri.id === secili ? ' selected' : '') + '>' +
        B.kacis(ISG.isyeriAdi(veri(), isyeri.id)) + ' · ' + B.sayi(isyeri.adet) + ' madde</option>';
    }).join('');
    listeGeriAlDoldur();
    diyalogAc(el('listeGeriAlDiyalog'), el('listeGeriAlIsyeri'));
  }


  function listeAc(isyeriId) {
    var form = el('listeForm');
    if (!form) { return; }
    if (typeof ISG.listeSablonBul !== 'function' || !(ISG.KONTROL_LISTESI_SABLONLARI || []).length) {
      B.bildir('Hazır kontrol listesi kataloğu boş görünüyor.', 'uyari');
      return;
    }
    form.reset();
    uyariGoster('listeUyari', '');
    el('listeIsyeri').innerHTML = isyeriSecenekleri(isyeriId || UI.kapsam || (veri().isyerleri[0] || {}).id);
    var onerilen = listeOnerilenSablon();
    el('listeSablon').innerHTML = (ISG.KONTROL_LISTESI_SABLONLARI || []).map(function (sablon) {
      return '<option value="' + B.kacis(sablon.kod) + '"' +
        (onerilen && onerilen.kod === sablon.kod ? ' selected' : '') + '>' +
        B.kacis(sablon.ad) + ' · ' + B.sayi(ISG.listeMaddeSayisi(sablon)) + ' madde</option>';
    }).join('');
    listeOnizlemeGuncelle();
    diyalogAc(el('listeDiyalog'), el('listeIsyeri'));
  }

  /* ---------- Dosya belgeleri (ekler) ---------- */

  function belgeListesi(dosyaId) {
    return dosyaId ? D.belgeler(dosyaId) : bekleyenBelgeler;
  }

  function belgeBulucu(id) {
    return D.belgeBul(id) ||
      bekleyenBelgeler.filter(function (belge) { return belge.id === id; })[0] || null;
  }

  function belgeSatiriHtml(belge, ekNotu) {
    return '<div class="belge-satir">' +
      '<span class="belge-simge">' + B.ikon('i-bos') + '</span>' +
      '<span class="belge-bilgi">' +
        '<strong title="' + B.kacis(belge.ad) + '">' + B.kacis(belge.ad) + '</strong>' +
        '<small>' + B.boyut(belge.boyut) + ' · ' + B.tarih(belge.tarih) + (ekNotu || '') + '</small>' +
      '</span>' +
      '<span class="belge-eylem">' +
        '<button type="button" class="dugme simge" data-islem="ek-goruntule" data-id="' + B.kacis(belge.id) + '" title="Belgeyi görüntüle" aria-label="Belgeyi görüntüle">' +
          B.ikon('i-eye') + '</button>' +
        '<button type="button" class="dugme simge" data-islem="belge-indir" data-id="' + B.kacis(belge.id) + '" title="Belgeyi indir" aria-label="Belgeyi indir">' +
          B.ikon('i-download') + '</button>' +
        '<button type="button" class="dugme simge tehlike" data-islem="belge-sil" data-id="' + B.kacis(belge.id) + '" title="Belgeyi kaldır" aria-label="Belgeyi kaldır">' +
          B.ikon('i-trash') + '</button>' +
      '</span>' +
      '</div>';
  }

  function belgeleriCiz(dosyaId) {
    var kap = el('dosyaBelgeListe');
    if (!kap) { return; }
    var liste = belgeListesi(dosyaId);
    var toplam = liste.reduce(function (toplamBoyut, belge) { return toplamBoyut + (Number(belge.boyut) || 0); }, 0);
    var ozet = el('dosyaBelgeOzet');
    if (ozet) {
      ozet.textContent = liste.length
        ? liste.length + ' belge · ' + B.boyut(toplam)
        : (dosyaId ? 'Bu maddeye henüz belge eklenmedi' : 'Henüz belge seçilmedi');
    }
    if (!liste.length) {
      kap.innerHTML = '<p class="belge-bos">' + (dosyaId
        ? 'Belge yüklemek için “Belge yükle” düğmesini kullanın.'
        : 'Belge seçebilirsiniz; madde kaydedildiğinde yüklenecek.') + '</p>';
      return;
    }
    kap.innerHTML = liste.map(function (belge) {
      return belgeSatiriHtml(belge, belge.dosyaId ? '' : ' · kayıtla birlikte yüklenecek');
    }).join('');
  }

  /* Risk değerlendirmesi ve acil durum planı ekleri işyerine bağlıdır;
     yükleme anında kaydedilir ve sayfadaki kartlarda da listelenir. */
  function eklerCiz(kaynak, kaynakId, listeId, ozetId) {
    var kap = el(listeId);
    if (!kap) { return; }
    var liste = D.ekler(kaynak, kaynakId);
    var toplam = liste.reduce(function (toplamBoyut, belge) { return toplamBoyut + (Number(belge.boyut) || 0); }, 0);
    var ozet = el(ozetId);
    if (ozet) {
      ozet.textContent = liste.length
        ? liste.length + ' belge · ' + B.boyut(toplam)
        : 'Henüz belge eklenmedi';
    }
    kap.innerHTML = liste.length
      ? liste.map(function (belge) { return belgeSatiriHtml(belge); }).join('')
      : '<p class="belge-bos">Belge yüklemek için “Belge yükle” düğmesini kullanın.</p>';
  }

  /* P0-A/E: yazma sarmalayıcısı (yetki.js) ya doğrudan kayıt döndürür ya da
     `{ bekliyor: true, talep, yetkiDurumu }`. Arayüz GERÇEK sonuca göre mesaj
     verir: onaya düşen işlem "yüklendi/silindi" diye gösterilmez; talep
     numarası varsa kullanıcıya yazılır. Dönüş: true → gerçekten yazıldı,
     false → talep oluştu. */
  function yazmaSonucuBildir(sonuc, basariMetni) {
    if (sonuc && sonuc.bekliyor) {
      var talep = sonuc.talep || null;
      var no = talep && talep.id ? String(talep.id) : '';
      var metin = 'Onaya gönderildi' + (no ? ' · talep no: ' + no : '') + '.';
      if (sonuc.yetkiDurumu === 'eksik') {
        metin += ' Bu işyerinde uygun onay yetkilisi yok; talep karar bekleyecek. ' +
          'Yönetici işyeri kartından uzman görevlendirmesini tamamlamalı.';
      } else {
        metin += onayMerciiMetni(talep ? talep.isyeriId : '', talep ? talep.kullaniciId : '');
      }
      B.bildir(metin, 'uyari');
      return false;
    }
    if (basariMetni) { B.bildir(basariMetni, 'basari'); }
    return true;
  }

  function ekYukle(kaynak, kaynakId, secilen, listeId, ozetId) {
    if (!kaynakId) {
      B.bildir('Belge eklemek için önce işyeri seçilmelidir.', 'hata');
      return;
    }
    if (!secilen.size) {
      B.bildir('Boş dosya yüklenemez.', 'hata');
      return;
    }
    if (secilen.size > ISG.BELGE_SINIRI) {
      B.bildir('Belge en fazla ' + B.boyut(ISG.BELGE_SINIRI) + ' olabilir. Seçilen: ' + B.boyut(secilen.size), 'hata');
      return;
    }
    var okuyucu = new FileReader();
    okuyucu.onload = function () {
      var ekSonuc = null;
      try {
        ekSonuc = D.ekKaydet({
          kaynak: kaynak,
          kaynakId: kaynakId,
          isyeriId: kaynakId,
          ad: secilen.name,
          boyut: secilen.size,
          tur: secilen.type || 'application/octet-stream',
          tarih: B.bugunIso(),
          icerik: String(okuyucu.result || '')
        });
      } catch (hata) {
        B.bildir(hata.message, 'hata');
        return;
      }
      /* Talep oluştuysa belge GERÇEKTEN eklenmedi: listeye yazılmış gibi
         gösterilmez, başarı mesajı verilmez. */
      if (!yazmaSonucuBildir(ekSonuc, 'Belge yüklendi.')) {
        ciz(true);
        return;
      }
      eklerCiz(kaynak, kaynakId, listeId, ozetId);
      ciz(true);
    };
    okuyucu.onerror = function () { B.bildir('Belge okunamadı.', 'hata'); };
    okuyucu.readAsDataURL(secilen);
  }

  function belgeYukle(secilen) {
    var form = el('dosyaForm');
    var dosyaId = form ? form.elements.id.value : '';
    if (!secilen.size) {
      B.bildir('Boş dosya yüklenemez.', 'hata');
      return;
    }
    if (secilen.size > ISG.BELGE_SINIRI) {
      B.bildir('Belge en fazla ' + B.boyut(ISG.BELGE_SINIRI) + ' olabilir. Seçilen: ' + B.boyut(secilen.size), 'hata');
      return;
    }
    var okuyucu = new FileReader();
    okuyucu.onload = function () {
      var kayit = {
        id: '',
        dosyaId: dosyaId,
        isyeriId: form ? form.elements.isyeriId.value : '',
        ad: secilen.name,
        boyut: secilen.size,
        tur: secilen.type || 'application/octet-stream',
        tarih: B.bugunIso(),
        icerik: String(okuyucu.result || '')
      };
      if (!dosyaId) {
        kayit.id = ISG.yeniId('bl');
        bekleyenBelgeler.push(kayit);
        belgeleriCiz('');
        B.bildir('Belge seçildi, madde kaydedilince yüklenecek.');
        return;
      }
      var belgeSonuc = null;
      try {
        belgeSonuc = D.belgeKaydet(kayit);
      } catch (hata) {
        B.bildir(hata.message, 'hata');
        return;
      }
      if (!yazmaSonucuBildir(belgeSonuc, 'Belge yüklendi.')) {
        belgeleriCiz(dosyaId);
        ciz(true);
        return;
      }
      belgeleriCiz(dosyaId);
      ciz(true);
    };
    okuyucu.onerror = function () { B.bildir('Belge okunamadı.', 'hata'); };
    okuyucu.readAsDataURL(secilen);
  }

  function belgeIndir(id) {
    var belge = belgeBulucu(id);
    if (!belge || !belge.icerik) {
      B.bildir('Belge içeriği bulunamadı.', 'hata');
      return;
    }
    var bag = document.createElement('a');
    bag.href = belge.icerik;
    bag.download = belge.ad;
    document.body.appendChild(bag);
    bag.click();
    document.body.removeChild(bag);
  }

  /* Base64 veri adresini blob adresine çevirip yeni sekmede açar.
     Tarayıcı yeni sekme açmaya izin vermezse dosya indirilir. */
  function veriAdresindenBlob(icerik) {
    var metin = String(icerik || '');
    var virgul = metin.indexOf(',');
    if (virgul < 0) { return null; }
    var baslik = metin.slice(0, virgul);
    if (!/;base64$/i.test(baslik)) { return null; }
    if (!global.atob || !global.Blob) { return null; }
    var tur = (baslik.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream';
    var ikili = global.atob(metin.slice(virgul + 1));
    var baytlar = new Uint8Array(ikili.length);
    for (var i = 0; i < ikili.length; i += 1) { baytlar[i] = ikili.charCodeAt(i); }
    return new global.Blob([baytlar], { type: tur });
  }

  function ekGoruntule(id) {
    var belge = belgeBulucu(id);
    if (!belge || !belge.icerik) {
      B.bildir('Belge içeriği bulunamadı.', 'hata');
      return;
    }
    var adres = '';
    try {
      var blob = veriAdresindenBlob(belge.icerik);
      if (blob && global.URL && typeof global.URL.createObjectURL === 'function') {
        adres = global.URL.createObjectURL(blob);
      }
    } catch (hata) {
      adres = '';
    }
    if (!adres) {
      B.bildir('Bu belge tarayıcıda görüntülenemiyor; indirme başlatıldı.');
      belgeIndir(id);
      return;
    }
    var pencere = null;
    try { pencere = global.open(adres, '_blank', 'noopener'); } catch (hata) { pencere = null; }
    if (!pencere) {
      try { global.URL.revokeObjectURL(adres); } catch (hata) { /* yok say */ }
      B.bildir('Yeni sekme açılamadı; belge indiriliyor.');
      belgeIndir(id);
      return;
    }
    global.setTimeout(function () {
      try { global.URL.revokeObjectURL(adres); } catch (hata) { /* yok say */ }
    }, 60000);
  }

  function belgeKaldir(id) {
    var belge = belgeBulucu(id);
    if (!belge) { return; }
    var form = el('dosyaForm');
    var dosyaId = belge.dosyaId || (form ? form.elements.id.value : '');
    var kaynak = belge.kaynak || 'dosya';
    onayIste('Belge kaldırılsın mı?',
      '"' + belge.ad + '" belgesi bu kayıttan kaldırılacak.',
      function () {
        var silSonuc = null;
        try {
          if (D.belgeBul(id)) {
            /* ekSil dönüşü korunur: onaya düşen silme "kaldırıldı" sayılmaz. */
            silSonuc = D.ekSil(id);
          } else {
            bekleyenBelgeler = bekleyenBelgeler.filter(function (kayit) { return kayit.id !== id; });
          }
        } catch (hata) {
          B.bildir(hata.message, 'hata');
          return;
        }
        if (kaynak === 'risk' || kaynak === 'acil') {
          eklerCiz(kaynak, belge.kaynakId || belge.isyeriId,
            kaynak === 'risk' ? 'riskEkipBelgeListe' : 'acilPlanBelgeListe',
            kaynak === 'risk' ? 'riskEkipBelgeOzet' : 'acilPlanBelgeOzet');
        } else {
          belgeleriCiz(dosyaId);
        }
        yazmaSonucuBildir(silSonuc, 'Belge kaldırıldı.');
        ciz(true);
      }, 'Kaldır');
  }

  function planAc(id, isyeriId) {
    var form = el('planForm');
    var hesap = veri();
    var kayit = id ? hesap.planlar.filter(function (p) { return p.id === id; })[0] : null;
    form.reset();
    uyariGoster('planUyari', '');
    el('planIsyeri').innerHTML = isyeriSecenekleri(kayit ? kayit.isyeriId : (isyeriId || UI.kapsam || (hesap.isyerleri[0] || {}).id));
    form.elements.id.value = kayit ? kayit.id : '';
    el('planBaslik').textContent = kayit ? 'Plan faaliyetini düzenle' : 'Yeni plan faaliyeti';
    /* Yıl: kayıttan, yoksa ekranda seçili yıldan, o da yoksa içinde bulunulan yıldan. */
    var varsayilanYil = (kayit && ISG.planYil(kayit)) ||
      (UI.planYili && UI.planYili !== 'tumu' ? Number(UI.planYili) : 0) ||
      new Date().getFullYear();
    if (form.elements.yil) { form.elements.yil.value = String(varsayilanYil); }
    /* Ay seçimi: Ocak-Aralık on iki kutu; kayıttaki aylar işaretli gelir. */
    var seciliAylar = kayit ? ISG.planAylari(kayit) : (Number(UI.planAy) ? [Number(UI.planAy)] : []);
    var ayKutusu = el('planAySecim');
    if (ayKutusu) {
      ayKutusu.innerHTML = (B.AYLAR || []).map(function (ad, sira) {
        var ay = sira + 1;
        var isaretli = seciliAylar.indexOf(ay) > -1;
        return '<label class="plan-ay-kutu' + (isaretli ? ' isaretli' : '') + '">' +
          '<input type="checkbox" name="aylar" value="' + ay + '"' + (isaretli ? ' checked' : '') + '> ' +
          '<span>' + B.kacis(ad) + '</span></label>';
      }).join('');
    }
    if (kayit) {
      ['faaliyet', 'sorumlu', 'takipTarihi', 'durum', 'aciklama', 'anaBaslik'].forEach(function (alan) {
        if (form.elements[alan]) { form.elements[alan].value = kayit[alan] || ''; }
      });
      /* Kutuda yalnızca dört kaydedilebilir durum vardır; eski ad ("takvimde")
         ve türetilmiş "Gecikti" kayda dönük seçim olarak gösterilir. */
      form.elements.durum.value = ISG.planDurumNormal(kayit.durum);
    } else {
      form.elements.durum.value = 'yapilacak';
      form.elements.takipTarihi.value = B.bugunIso();
    }
    diyalogAc(el('planDiyalog'), form.elements.faaliyet);
  }

  /* ---------- FAZ-4.3: hazır çalışma planı (GENEL-02) ---------- */

  /* Katalogdaki yıllık çalışma planı şablonları. Anonim sette tek şablon
     vardır: GENEL-02 — Yıllık Çalışma Planı (Genel). İşyerine özel kontrol
     listesi seti yüklüyse (plan şablonu yok) liste boş döner ve ekran bilgi
     verir; uydurma şablon üretilmez. */
  function planSablonlari() {
    if (typeof ISG.listeSablonBul !== 'function') { return []; }
    return (ISG.KONTROL_LISTESI_SABLONLARI || []).filter(function (sablon) {
      return sablon && /çalışma planı/i.test(String(sablon.ad || ''));
    });
  }

  /* "Kaç faaliyet eklenecek, kaçı zaten var" ön izlemesi. Hesap görünüm
     verisidir (`veri()`); ekran ham depoyu okumaz. */
  function planHazirOnizleme() {
    var kutu = el('planHazirOnizleme');
    if (!kutu) { return; }
    var isyeriId = (el('planHazirIsyeri') || {}).value || '';
    var kod = (el('planHazirSablon') || {}).value || '';
    var yil = Number((el('planHazirYil') || {}).value) || 0;
    var ozet = typeof ISG.planSablonOzet === 'function'
      ? ISG.planSablonOzet(veri(), isyeriId, yil, kod) : null;
    if (!ozet || !ozet.gecerli) {
      kutu.innerHTML = B.bosDurum('Şablon seçilmedi',
        'İşyeri, yıl ve şablon seçtiğinizde eklenecek faaliyetler burada listelenir.', 'i-plan');
      return;
    }
    kutu.innerHTML =
      '<p><strong>' + B.sayi(ozet.toplam) + '</strong> madde · <strong>' + B.sayi(ozet.yeni) +
        '</strong> yeni faaliyet eklenecek · ' + B.sayi(ozet.mevcut) +
        ' faaliyet aynı yıl içinde zaten var</p>' +
      (ozet.yeni ? '' : '<p class="hucre-alt">Bu şablonun tüm faaliyetleri seçili yılda zaten kayıtlı; ' +
        'eklenecek yeni madde yok.</p>') +
      (ozet.bolumler.length ? '<p class="hucre-alt">' + ozet.bolumler.map(function (bolum) {
        return B.kacis(bolum.ad) + ' (' + B.sayi(bolum.adet) + ')';
      }).join(' · ') + '</p>' : '') +
      '<p class="hucre-alt">Her ay yapılan faaliyetler 12 aya, üç/altı aylık periyodik faaliyetler 3-6-9-12 ' +
        'aylarına, yıllık faaliyetler Ocak ayına işaretlenir. Eklenen maddeler normal plan kaydıdır: ' +
        'düzenlenebilir, silinebilir.</p>';
  }

  function planHazirAc(isyeriId) {
    var form = el('planHazirForm');
    if (!form) { return; }
    var sablonlar = planSablonlari();
    if (!sablonlar.length) {
      B.bildir('Hazır çalışma planı şablonu (GENEL-02) bu kurulumda yüklü değil.', 'uyari');
      return;
    }
    form.reset();
    uyariGoster('planHazirUyari', '');
    var varsayilanIsyeri = isyeriId || UI.kapsam || ((veri().isyerleri || [])[0] || {}).id || '';
    el('planHazirIsyeri').innerHTML = isyeriSecenekleri(varsayilanIsyeri);
    el('planHazirSablon').innerHTML = sablonlar.map(function (sablon) {
      return '<option value="' + B.kacis(sablon.kod) + '"' +
        (sablon.kod === 'GENEL-02' ? ' selected' : '') + '>' +
        B.kacis(sablon.kod + ' — ' + sablon.ad) + ' · ' + B.sayi(ISG.listeMaddeSayisi(sablon)) + ' madde</option>';
    }).join('');
    /* Yıl: ekranda seçili plan yılı, o yoksa içinde bulunulan yıl. */
    var yil = (UI.planYili && UI.planYili !== 'tumu' ? Number(UI.planYili) : 0) || new Date().getFullYear();
    if (form.elements.yil) { form.elements.yil.value = String(yil); }
    planHazirOnizleme();
    diyalogAc(el('planHazirDiyalog'), el('planHazirIsyeri'));
  }

  function tespitAc(id, isyeriId) {
    var form = el('tespitForm');
    var hesap = veri();
    var kayit = id ? hesap.tespitler.filter(function (t) { return t.id === id; })[0] : null;
    form.reset();
    uyariGoster('tespitUyari', '');
    el('tespitIsyeri').innerHTML = isyeriSecenekleri(kayit ? kayit.isyeriId : (isyeriId || UI.kapsam || (hesap.isyerleri[0] || {}).id));
    form.elements.id.value = kayit ? kayit.id : '';
    el('tespitBaslik').textContent = kayit ? 'Saha tespitini düzenle' : 'Yeni tespit';
    if (kayit) {
      ['tespit', 'konum', 'sorumlu', 'oncelik', 'tur', 'termin', 'durum', 'not'].forEach(function (alan) {
        if (form.elements[alan]) { form.elements[alan].value = kayit[alan] || ''; }
      });
    } else {
      form.elements.oncelik.value = 'orta';
      form.elements.tur.value = 'Uygunsuzluk';
      form.elements.durum.value = 'acik';
      form.elements.termin.value = B.bugunIso();
    }
    diyalogAc(el('tespitDiyalog'), form.elements.tespit);
  }

  /* ---------- İş kazası bildirimi ---------- */

  function kazaSecenekDoldur(selectId, liste, secili, bosEtiket) {
    var select = el(selectId);
    if (!select) { return; }
    var html = '<option value="">' + B.kacis(bosEtiket) + '</option>';
    (liste || []).forEach(function (oge) {
      html += '<option value="' + B.kacis(oge.id) + '"' + (oge.id === secili ? ' selected' : '') + '>' + B.kacis(oge.ad) + '</option>';
    });
    select.innerHTML = html;
  }

  function kazaPersonelDoldur(isyeriId, secili) {
    var hesap = veri();
    var liste = (hesap.personel || []).filter(function (kisi) { return !isyeriId || kisi.isyeriId === isyeriId; })
      .map(function (kisi) {
        var etiket = kisi.adSoyad;
        if (kisi.sicil) { etiket += ' · Sicil ' + kisi.sicil; }
        if (kisi.meslek) { etiket += ' · ' + kisi.meslek; }
        return { id: kisi.id, ad: etiket };
      });
    kazaSecenekDoldur('kazaPersonel', liste, secili, 'Personel seçilmedi');
  }

  /* Seçilen personelin sicil/departman/kıdem bilgisini personel listesinden özetler. */
  function kazaPersonelOzet(kisiId) {
    var kutu = el('kazaPersonelOzet');
    if (!kutu) { return; }
    var hesap = veri();
    var kisi = (hesap.personel || []).filter(function (p) { return p.id === kisiId; })[0];
    if (!kisi) {
      kutu.hidden = true;
      kutu.textContent = '';
      return;
    }
    var parcalar = [];
    if (kisi.sicil) { parcalar.push('Sicil ' + kisi.sicil); }
    if (kisi.departman) { parcalar.push(kisi.departman); }
    if (kisi.meslek) { parcalar.push(kisi.meslek); }
    if (kisi.sube) { parcalar.push(kisi.sube); }
    if (kisi.iseBaslama) { parcalar.push('İşe başlama ' + B.tarih(kisi.iseBaslama)); }
    kutu.textContent = kisi.adSoyad + (parcalar.length ? ' · ' + parcalar.join(' · ') : '');
    kutu.hidden = false;
  }

  /* Kayıt türüne göre form başlığını, alan etiketlerini ve türe özel alanları uyarlar. */
  function kazaTurUygula(form) {
    if (!form || !form.elements.tur) { return; }
    var hastalik = form.elements.tur.value === 'meslekHastaligi';
    var duzenleme = !!form.elements.id.value;
    var etiketler = hastalik ? {
      ust: 'MESLEK HASTALIĞI BİLDİRİMİ',
      baslik: duzenleme ? 'Meslek hastalığı kaydını düzenle' : 'Meslek hastalığı bildir',
      tarih: 'Tanı tarihi *',
      personel: 'Hastalanan personel',
      yer: 'Maruziyet yeri',
      bolge: 'Etkilenen vücut bölgesi',
      yaralanma: 'Tanı türü',
      siddet: 'Hastalık şiddeti',
      sevk: 'Sağlık kuruluşuna sevk',
      aciklama: 'Tanı açıklaması *',
      neden: 'Maruziyet nedeni'
    } : {
      ust: 'İŞ KAZASI BİLDİRİMİ',
      baslik: duzenleme ? 'İş kazası kaydını düzenle' : 'İş kazası bildir',
      tarih: 'Kaza tarihi *',
      personel: 'Yaralanan personel',
      yer: 'Kazanın olduğu yer',
      bolge: 'Vücut bölgesi',
      yaralanma: 'Yaralanma türü',
      siddet: 'Yaralanma şiddeti',
      sevk: 'Hastane sevk',
      aciklama: 'Olay açıklaması *',
      neden: 'Kök neden sınıfı'
    };

    var etiketAlanlari = {
      kazaUstYazi: 'ust', kazaBaslik: 'baslik', kazaTarihEtiket: 'tarih', kazaPersonelEtiket: 'personel',
      kazaYerEtiket: 'yer', kazaBolgeEtiket: 'bolge', kazaYaralanmaEtiket: 'yaralanma', kazaSiddetEtiket: 'siddet',
      kazaSevkEtiket: 'sevk', kazaAciklamaEtiket: 'aciklama', kazaNedenEtiket: 'neden'
    };
    Object.keys(etiketAlanlari).forEach(function (id) {
      var dugum = el(id);
      if (dugum) { dugum.textContent = etiketler[etiketAlanlari[id]]; }
    });

    ['kazaHastalikGrupAlan', 'kazaEtkenAlan'].forEach(function (id) {
      var alan = el(id);
      if (alan) { alan.hidden = !hastalik; }
    });
    if (!hastalik) {
      if (form.elements.hastalikGrubu) { form.elements.hastalikGrubu.value = ''; }
      if (form.elements.etken) { form.elements.etken.value = ''; }
    }

    var yaralanma = el('kazaYaralanma');
    if (yaralanma) {
      var secili = yaralanma.value;
      kazaSecenekDoldur('kazaYaralanma', hastalik ? ISG.HASTALIK_TURLERI : ISG.YARALANMA_TURLERI, secili, 'Belirtilmedi');
    }
  }

  function kazaAc(id, isyeriId, tur) {
    var form = el('kazaForm');
    if (!form) { return; }
    var hesap = veri();
    var kayit = id ? (hesap.olaylar || []).filter(function (o) { return o.id === id; })[0] : null;
    var seciliIsyeri = kayit ? kayit.isyeriId : (isyeriId || UI.kapsam || (hesap.isyerleri[0] || {}).id || '');
    var kayitTuru = kayit ? (kayit.tur === 'meslekHastaligi' ? 'meslekHastaligi' : 'isKazasi')
      : (tur === 'meslekHastaligi' ? 'meslekHastaligi' : 'isKazasi');
    form.reset();
    uyariGoster('kazaUyari', '');
    form.elements.id.value = kayit ? kayit.id : '';
    form.elements.tur.value = kayitTuru;
    el('kazaIsyeri').innerHTML = isyeriSecenekleri(seciliIsyeri);
    kazaSecenekDoldur('kazaBolge', ISG.YARALANMA_BOLGELERI, kayit ? kayit.vucutBolgesi : '', 'Belirtilmedi');
    kazaSecenekDoldur('kazaNeden', ISG.KAZA_NEDENLERI, kayit ? kayit.neden : '', 'Belirtilmedi');
    kazaSecenekDoldur('kazaSiddet', ISG.KAZA_SIDDETLERI, kayit ? kayit.siddet : '', 'Belirtilmedi');
    kazaSecenekDoldur('kazaVardiya', ISG.VARDIYALAR, kayit ? kayit.vardiya : '', 'Belirtilmedi');
    kazaSecenekDoldur('kazaSevk', ISG.EVET_HAYIR, kayit ? kayit.hastaneSevk : '', 'Belirtilmedi');
    kazaSecenekDoldur('kazaHastalikGrup', ISG.MESLEK_HASTALIK_GRUPLARI, kayit ? kayit.hastalikGrubu : '', 'Belirtilmedi');
    kazaPersonelDoldur(seciliIsyeri, kayit ? kayit.personelId : '');
    kazaPersonelOzet(kayit ? kayit.personelId : '');
    kazaTurUygula(form);
    form.elements.yaralanmaTuru.value = kayit ? (kayit.yaralanmaTuru || '') : '';
    if (kayit) {
      form.elements.etken.value = kayit.etken || '';
      form.elements.tarih.value = kayit.tarih || '';
      form.elements.yer.value = kayit.yer || '';
      form.elements.aciklama.value = kayit.aciklama || '';
      form.elements.kokNeden.value = kayit.kokNeden || '';
      form.elements.istirahatBaslangic.value = kayit.istirahatBaslangic || '';
      form.elements.istirahatBitis.value = kayit.istirahatBitis || '';
      form.elements.kayipGun.value = ISG.kazaKayipGun(kayit);
      form.elements.saglikKurulusu.value = kayit.saglikKurulusu || '';
      form.elements.durum.value = kayit.durum === 'kapali' ? 'kapali' : 'acik';
    } else {
      form.elements.tarih.value = B.bugunIso();
      form.elements.kayipGun.value = 0;
      form.elements.durum.value = 'acik';
    }
    diyalogAc(el('kazaDiyalog'), form.elements.tarih);
  }

  /* Şiddet sınıfı ve istirahat tarihlerine göre kayıp iş günü alanını tazeler. */
  function kazaKayipGunTazele(form) {
    if (!form || !form.elements.kayipGun) { return; }
    form.elements.kayipGun.value = ISG.kazaKayipGun({
      siddet: form.elements.siddet ? form.elements.siddet.value : '',
      istirahatBaslangic: form.elements.istirahatBaslangic ? form.elements.istirahatBaslangic.value : '',
      istirahatBitis: form.elements.istirahatBitis ? form.elements.istirahatBitis.value : '',
      kayipGun: form.elements.kayipGun.value
    });
  }

  function kazaFormuBagla() {
    var isyeriSecim = el('kazaIsyeri');
    if (isyeriSecim) {
      isyeriSecim.addEventListener('change', function () {
        kazaPersonelDoldur(this.value, '');
        kazaPersonelOzet('');
      });
    }
    var kisiSecim = el('kazaPersonel');
    if (kisiSecim) {
      kisiSecim.addEventListener('change', function () { kazaPersonelOzet(this.value); });
    }
    var kazaForm = el('kazaForm');
    if (kazaForm) {
      ['siddet', 'istirahatBaslangic', 'istirahatBitis'].forEach(function (alan) {
        if (!kazaForm.elements[alan]) { return; }
        kazaForm.elements[alan].addEventListener('change', function () { kazaKayipGunTazele(kazaForm); });
      });
      if (kazaForm.elements.tur) {
        kazaForm.elements.tur.addEventListener('change', function () { kazaTurUygula(kazaForm); });
      }
    }
    formuBagla('kazaForm', function (form) {
      var veriForm = formVerisi(form);
      var tur = veriForm.tur === 'meslekHastaligi' ? 'meslekHastaligi' : 'isKazasi';
      var hastalik = tur === 'meslekHastaligi';
      if (!veriForm.tarih) {
        uyariGoster('kazaUyari', (hastalik ? 'Tanı tarihi' : 'Kaza tarihi') + ' zorunlu.');
        return;
      }
      if (!veriForm.isyeriId) { uyariGoster('kazaUyari', 'İşyeri seçilmeli.'); return; }
      if (!veriForm.aciklama) {
        uyariGoster('kazaUyari', hastalik ? 'Tanı açıklaması zorunlu.' : 'Olay açıklaması zorunlu.');
        return;
      }
      if (veriForm.istirahatBaslangic && veriForm.istirahatBitis &&
        veriForm.istirahatBitis < veriForm.istirahatBaslangic) {
        uyariGoster('kazaUyari', 'İstirahat bitiş tarihi başlangıçtan önce olamaz.');
        return;
      }
      D.olayKaydet({
        id: veriForm.id || '',
        isyeriId: veriForm.isyeriId,
        tur: tur,
        tarih: veriForm.tarih,
        yer: veriForm.yer || '',
        personelId: veriForm.personelId || '',
        aciklama: veriForm.aciklama,
        neden: veriForm.neden || '',
        kokNeden: veriForm.kokNeden || '',
        vucutBolgesi: veriForm.vucutBolgesi || '',
        yaralanmaTuru: veriForm.yaralanmaTuru || '',
        siddet: veriForm.siddet || '',
        vardiya: veriForm.vardiya || '',
        hastaneSevk: veriForm.hastaneSevk || '',
        istirahatBaslangic: veriForm.istirahatBaslangic || '',
        istirahatBitis: veriForm.istirahatBitis || '',
        kayipGun: ISG.kazaKayipGun({
          siddet: veriForm.siddet || '',
          istirahatBaslangic: veriForm.istirahatBaslangic || '',
          istirahatBitis: veriForm.istirahatBitis || '',
          kayipGun: veriForm.kayipGun
        }),
        saglikKurulusu: veriForm.saglikKurulusu || '',
        hastalikGrubu: hastalik ? (veriForm.hastalikGrubu || '') : '',
        etken: hastalik ? (veriForm.etken || '') : '',
        durum: veriForm.durum === 'kapali' ? 'kapali' : 'acik'
      });
      diyalogKapat(el('kazaDiyalog'));
      B.bildir(ISG.kazaKaydiAdi({ tur: tur }) + ' kaydedildi.', 'basari');
      ciz();
    });
  }

  /* ---------- Risk ekibi / acil durum ---------- */

  /* P0-A/D: İşyerine görevlendirilmiş uzmanlar SALT GÖSTERİM için türetilir.
     Kalıcı ikinci bir kayıt oluşturulmaz; kaynak işyeri kartıdır
     (yetki.js: isyeriUzmanGorunumu). Risk/acil kayıtlarındaki ekip, tarih,
     belge ve denetim geçmişi olduğu gibi korunur; bu metin hiçbir forma
     yazılmaz. */
  function uzmanGorevlendirmeMetni(isyeriId) {
    var liste = (ISG.yetki && typeof ISG.yetki.isyeriUzmanGorunumu === 'function')
      ? ISG.yetki.isyeriUzmanGorunumu(isyeriId) : [];
    if (!liste.length) {
      return '<span class="tehlike">Görevlendirilmiş uzman yok</span>';
    }
    return liste.map(function (uzman) {
      return '<b>' + B.kacis(uzman.adSoyad) + '</b>' +
        (uzman.uzmanSinifi ? ' (' + B.kacis(uzman.uzmanSinifi) + ')' : '') +
        (uzman.onayYetkilisi ? ' · onay yetkilisi' : '');
    }).join(' · ');
  }

  /* Risk değerlendirmesi diyaloğunda türetilmiş uzman satırı. Düğüm ilk açılışta
     oluşturulur, sonraki açılışlarda yalnız içeriği tazelenir; index.html'e
     yeni bir alan eklemek gerekmez. */
  function riskEkipUzmanCiz(isyeriId) {
    var form = el('riskEkipForm');
    if (!form) { return; }
    var kutu = form.querySelector('.uzman-gorevlendirme');
    if (!kutu) {
      kutu = document.createElement('p');
      kutu.className = 'uzman-gorevlendirme alan-ipucu';
      form.insertBefore(kutu, form.firstChild);
    }
    kutu.innerHTML = '<strong>Görevlendirilmiş uzman (işyeri kartından):</strong> ' +
      uzmanGorevlendirmeMetni(isyeriId);
  }

  function riskEkipAc(isyeriId) {
    var form = el('riskEkipForm');
    var hesap = veri();
    var kayit = ISG.ilgiliKayit(hesap, 'riskEkipleri', isyeriId);
    var isyeri = ISG.isyeriBul(hesap, isyeriId);
    form.reset();
    uyariGoster('riskEkipUyari', '');
    form.elements.isyeriId.value = isyeriId;
    el('riskEkipBaslik').textContent = (isyeri ? isyeri.ad : 'Risk değerlendirmesi') + ' · ekip';
    form.elements.sonDegerlendirme.value = (kayit && kayit.sonDegerlendirme) || '';
    form.elements.enGecYenileme.value = (kayit && kayit.enGecYenileme) || '';
    var uyeler = (kayit && kayit.uyeler) || {};
    ISG.RISK_ROLLERI.forEach(function (rol) {
      if (form.elements[rol.id]) { form.elements[rol.id].value = uyeler[rol.id] || ''; }
    });
    riskEkipUzmanCiz(isyeriId);
    eklerCiz('risk', isyeriId, 'riskEkipBelgeListe', 'riskEkipBelgeOzet');
    diyalogAc(el('riskEkipDiyalog'), form.elements.sonDegerlendirme);
  }

  function acilPlanAc(isyeriId) {
    var form = el('acilPlanForm');
    var hesap = veri();
    var kayit = ISG.acilPlanKaydi(hesap, isyeriId);
    var isyeri = ISG.isyeriBul(hesap, isyeriId);
    form.reset();
    uyariGoster('acilUyari', '');
    acilPlanTarihTemizle();
    form.elements.isyeriId.value = isyeriId;
    el('acilPlanBaslik').textContent = (isyeri ? isyeri.ad : 'Acil durum planı') + ' · plan kaydı';
    if (kayit) {
      form.elements.hazirlanma.value = kayit.hazirlanma || '';
      form.elements.sonYenileme.value = kayit.sonYenileme || '';
      form.elements.tatbikat.value = kayit.tatbikat || '';
    }
    acilPlanTarihCiz();
    acilPlanEkipCiz(isyeriId);
    eklerCiz('acil', isyeriId, 'acilPlanBelgeListe', 'acilPlanBelgeOzet');
    diyalogAc(el('acilPlanDiyalog'), form.elements.hazirlanma);
  }

  /* ---------- Acil durum planı: tarih denetimi ekranı ----------
     Kayıt kuralı ISG.acilPlanTarihKontrol'de (depo.js) durur; ekran yalnızca o
     sonucu yazar. Denetim her zaman FORMDAKİ değerlerle yapılır: kullanıcı
     düzelttiği tarihi anında görür, kayda bastığında aynı koşullar tekrar
     çalıştığı için ekrandaki ile kaydedilen bilgi arasında fark kalmaz. */

  /* Formdaki üç tarih alanının denetim sonucu; hata/uyarı listesi hazır döner.
     Tehlike sınıfı yenileme aralığını belirlediği için işyerinden okunur. */
  function acilPlanTarihDenetle(form) {
    var alan = function (ad) { return ((form && form.elements[ad]) || {}).value || ''; };
    var isyeri = ISG.isyeriBul(veri(), alan('isyeriId'));
    return ISG.acilPlanTarihKontrol({
      hazirlanma: alan('hazirlanma'),
      sonYenileme: alan('sonYenileme'),
      tatbikat: alan('tatbikat')
    }, isyeri ? isyeri.tehlikeSinifi : '');
  }

  /* Uyarı şeritlerinin yazılacağı kutu; diyalogda yoksa sessizce devam edilir. */
  function acilPlanTarihKutu() {
    var kutu = el('acilTarihUyari');
    if (!kutu) { B.log('Uyarı kutusu bulunamadı: acilTarihUyari', 'uyari'); }
    return kutu;
  }

  function acilPlanTarihTemizle() {
    var kutu = acilPlanTarihKutu();
    if (kutu) { kutu.innerHTML = ''; }
  }

  /* Denetim sonucunu ekrana yazar ve sonucu döndürür (kaydeden taraf kullanır).
     Uyarı şeritlerinin altına, kartla aynı hesabı gösteren "en geç yenileme"
     şeridi eklenir: kullanıcı kaydetmeden önce sonucu görür. */
  function acilPlanTarihCiz() {
    var sonuc = acilPlanTarihDenetle(el('acilPlanForm'));
    var kutu = acilPlanTarihKutu();
    if (kutu) {
      kutu.innerHTML = ISG.sayfalar.uyariSeritleri(sonuc) +
        (ISG.sayfalar.acilPlanOzetSeridi ? ISG.sayfalar.acilPlanOzetSeridi(sonuc) : '');
    }
    return sonuc;
  }

  /* Denetim mesajında geçen alan adı; uyarı hangi alanla ilgiliyse odak oraya döner. */
  var ACIL_TARIH_ALANLARI = ['hazirlanma', 'sonYenileme', 'tatbikat'];
  var ACIL_TARIH_ETIKETLERI = {
    hazirlanma: 'Hazırlanma',
    sonYenileme: 'Son yenileme',
    tatbikat: 'Son tatbikat'
  };

  function hataliTarihAlani(form, sonuc) {
    var metin = ((sonuc && sonuc.hatalar) || []).join(' ');
    var bulunan = ACIL_TARIH_ALANLARI.filter(function (ad) {
      return metin.indexOf(ACIL_TARIH_ETIKETLERI[ad]) > -1;
    })[0];
    return form.elements[bulunan || 'hazirlanma'] || null;
  }

  /* Zorunlu ekip mevcudu hesaplaması: diyaloğun ekip bölümü ile kayıt öncesi
     kontrol aynı kaynağı (ISG.acilEkipDurumu) kullanır, iki sayım doğmaz. */
  function acilPlanEkipDurumuAl(isyeriId) {
    var hesap = veri();
    return ISG.acilEkipDurumu(ISG.isyeriBul(hesap, isyeriId),
      ISG.acilPlanKaydi(hesap, isyeriId), hesap);
  }

  /* Kayıt engellenmez ama eksik bırakılan ekip mevcudu kayıt öncesinde tek cümleyle
     onaya sorulur: kullanıcı "hangi zorunlu ekibi eksik bırakıyorum"u bilir.
     Çalışan sayısı okunamadığında hesaplama yapılamaz; o durumda uyarılmadı. */
  function acilPlanEkipEksikMetni(durum) {
    if (!durum || !durum.gecerli) { return ''; }
    var ozet = durum.ozet || {};
    var parcalar = [];
    if (ozet.eksikEkip) { parcalar.push(ozet.eksikEkip + ' zorunlu ekip hiç oluşturulmamış'); }
    if (ozet.eksik) { parcalar.push(ozet.eksik + ' kişi oran gereğinin altında'); }
    (durum.satirlar || []).forEach(function (satir) {
      if (satir.suresiDolan && satir.suresiDolan.length) {
        parcalar.push(satir.ad + ' ekibinde belgesi süresi dolmuş ' +
          satir.suresiDolan.length + ' kişi sayılmadı');
      }
    });
    (durum.cakismalar || []).forEach(function (kisi) {
      parcalar.push(kisi.ad + ' aynı anda ' + kisi.ekipler.join(', ') + ' ekiplerinde sayılmış');
    });
    return parcalar.length ? 'Zorunlu ekip mevcudu eksik: ' + parcalar.join('; ') + '.' : '';
  }

  /* Onaydan geçen plan kaydını yazar; hata durumunda depo kendi mesajını bildirir.
     Yazımdan sonra kayıt GERİ OKUNUR: cihaz depolaması yazamadıysa ya da eski bir
     kopya öne geçtiyse kullanıcı "kaydedildi" sanmasın, ekranda aynı tarihlerin
     kaldığını görsün. */
  function acilPlanKaydetIsle(alanlar) {
    var plan = D.acilPlanKaydet(alanlar.isyeriId, {
      hazirlanma: alanlar.hazirlanma,
      sonYenileme: alanlar.sonYenileme,
      tatbikat: alanlar.tatbikat
    });
    var onayaGitti = !!(plan && plan.bekliyor);
    var geri = ISG.acilPlanKaydi(veri(), alanlar.isyeriId);
    var metin = function (deger) { return String(deger || '').trim(); };
    var ayni = onayaGitti || (!!geri &&
      metin(geri.hazirlanma) === metin(alanlar.hazirlanma) &&
      metin(geri.sonYenileme) === metin(alanlar.sonYenileme) &&
      metin(geri.tatbikat) === metin(alanlar.tatbikat));
    var kalici = typeof D.kaliciMi === 'function' ? D.kaliciMi() : true;
    if (!ayni || !kalici) {
      uyariGoster('acilUyari', 'Plan kaydı doğrulanamadı' +
        (kalici ? '' : ' (cihaz depolaması yazılamıyor)') +
        ': kaydedilen tarihler geri okunduğunda farklı. Tarayıcı depolama alanını ve açık diğer sekmeleri kontrol edip yeniden deneyin.');
      if (typeof acilPlanTarihCiz === 'function') { acilPlanTarihCiz(); }
      return;
    }
    diyalogKapat(el('acilPlanDiyalog'));
    B.bildir(onayBildir('Acil durum planı', plan), plan && plan.bekliyor ? 'uyari' : 'basari');
    ciz();
  }

  /* Plan diyaloğundaki ekip bölümü: her görev için kişi listesi ve "Kişi ekle"
     düğmeleri. Risk değerlendirmesindeki çoklu personel düzeniyle aynıdır; böylece
     aynı göreve (ör. işyeri hekimi) birden fazla kişi kaydedilebilir. */
  function acilPlanEkipCiz(isyeriId) {
    var kutu = el('acilPlanEkip');
    if (!kutu) { return; }
    var hesap = veri();
    var kayit = ISG.acilPlanKaydi(hesap, isyeriId);
    /* Mevcut tek yerden hesaplanır: satır detayları, ihtiyaç özeti ve kayıt öncesi
       onay sorusu aynı nesneyi okur, farklı sayılar ekrana düşmez. */
    var durum = acilPlanEkipDurumuAl(isyeriId);
    acilPlanBilgiCiz(isyeriId, durum);
    kutu.innerHTML = ISG.sayfalar.ekipListesi('acil', isyeriId, ISG.ACIL_ROLLERI, function (rol) {
      return ISG.depo.acilEkipUyeleri(kayit, rol.ad);
    }, 'Kişi eklenmedi', function (rol) {
      return ISG.acilEkipSatiri(durum, rol.ad);
    });
    var ihtiyac = el('acilPlanIhtiyac');
    /* Diyalogda da beş sütunlu tablo gösterilir (D3): kompakt yalnızca boşluğu
       daraltır, tabloyu gizlemez. */
    if (ihtiyac) { ihtiyac.innerHTML = ISG.sayfalar.ekipIhtiyacOzeti(durum, { kompakt: true }); }
  }

  /* Diyalog üstünde "hangi işyeri, hangi tehlike sınıfı, kaç çalışan" açıkça
     yazar: kullanıcı hangi veriyle hesaplandığını görmeden sayıyı okumaz. */
  function acilPlanBilgiCiz(isyeriId, durum) {
    var kutu = el('acilPlanBilgi');
    if (!kutu) { return; }
    var hesap = veri();
    var isyeri = ISG.isyeriBul(hesap, isyeriId);
    if (!isyeri) { kutu.innerHTML = ''; return; }
    var sinifKodu = ISG.tehlikeSinifiKodu(isyeri.tehlikeSinifi);
    var sinif = sinifKodu ? ISG.RISK_SINIFLARI[sinifKodu] : null;
    var sayim = (durum && durum.calisan) || ISG.acilCalisanSayisi(isyeri, hesap);
    var calisan = sayim.tip === 'veriYok'
      ? '<b class="tehlike">Girilmedi</b>'
      : '<b>' + B.sayi(sayim.calisanSayisi) + ' kişi</b> <span class="kucuk muted">(' +
        B.kacis(sayim.kaynak || '') + (sayim.pasifPersonel ? ' · ' + B.sayi(sayim.pasifPersonel) + ' pasif sayılmadı' : '') + ')</span>';
    kutu.innerHTML = '<div class="ekip-bilgi-izgara">' +
      '<div><span>İşyeri</span><b>' + B.kacis(isyeri.ad) + '</b></div>' +
      '<div><span>Tehlike sınıfı</span>' + (sinif
        ? '<b>' + B.kacis(sinif.ad) + '</b>'
        : '<b class="tehlike">Girilmedi</b> <span class="kucuk muted">hesap ve yenileme aralığı belirlenemiyor</span>') + '</div>' +
      '<div><span>Hesaplamada esas çalışan</span>' + calisan + '</div>' +
      /* P0-A/D: uzman bilgisi kalıcı kayıttan değil, işyeri kartındaki güncel
         görevlendirmelerden türetilir; ikinci bir veri kaydı oluşturulmaz. */
      '<div class="uzman-gorevlendirme"><span>Görevlendirilmiş uzman</span>' +
        uzmanGorevlendirmeMetni(isyeriId) + '</div>' +
    '</div>';
  }

  /* Plan diyaloğu açıkken ekip değişikliği yapılırsa liste tazelenir. */
  function acilPlanEkipTazele(isyeriId) {
    var diyalog = el('acilPlanDiyalog');
    if (diyalog && diyalog.open) { acilPlanEkipCiz(isyeriId); }
  }

  /* ---------- Ekip üyesi ekleme ---------- */

  function rolEtiketi(kaynak, deger) {
    var roller = kaynak === 'acil' ? ISG.ACIL_ROLLERI : ISG.RISK_ROLLERI;
    var bulunan = roller.filter(function (rol) {
      return (kaynak === 'acil' ? rol.ad : rol.id) === deger;
    })[0];
    return bulunan ? bulunan.ad : deger;
  }

  function ekipUyeMevcut(kaynak, isyeriId, rol, uyeId) {
    var hesap = veri();
    var liste;
    if (kaynak === 'acil') {
      var plan = ISG.acilPlanKaydi(hesap, isyeriId);
      liste = ISG.depo.acilEkipUyeleri(plan, rol);
    } else {
      var kayit = ISG.ilgiliKayit(hesap, 'riskEkipleri', isyeriId);
      liste = ISG.depo.riskEkipUyeleri(kayit, rol);
    }
    if (!uyeId) { return liste; }
    return liste.filter(function (uye) { return String(uye.id) === String(uyeId); })[0] || null;
  }

  /* Yeni üye ekleme (uyeId yok) ya da var olan üyeyi düzenleme (uyeId var). */
  function ekipUyeAc(kaynak, isyeriId, rol, uyeId) {
    var form = el('ekipUyeForm');
    if (!form) { return; }
    var hesap = veri();
    kaynak = kaynak === 'acil' ? 'acil' : 'risk';
    isyeriId = isyeriId || UI.kapsam || ((hesap.isyerleri[0] || {}).id || '');
    var isyeri = ISG.isyeriBul(hesap, isyeriId);
    var roller = kaynak === 'acil' ? ISG.ACIL_ROLLERI : ISG.RISK_ROLLERI;
    form.reset();
    uyariGoster('ekipUyeUyari', '');
    form.elements.kaynak.value = kaynak;
    form.elements.isyeriId.value = isyeriId;
    if (form.elements.uyeId) { form.elements.uyeId.value = uyeId || ''; }
    if (form.elements.eskiRol) { form.elements.eskiRol.value = ''; }
    if (form.elements.eskiAd) { form.elements.eskiAd.value = ''; }
    form.elements.rol.innerHTML = roller.map(function (r) {
      var deger = kaynak === 'acil' ? r.ad : r.id;
      return '<option value="' + B.kacis(deger) + '">' + B.kacis(r.ad) + '</option>';
    }).join('');
    var secili = rol || (kaynak === 'acil' ? roller[0].ad : roller[0].id);
    form.elements.rol.value = secili;

    var kisiler = hesap.personel.filter(function (k) { return k.isyeriId === isyeriId; })
      .sort(function (a, b) { return String(a.adSoyad).localeCompare(String(b.adSoyad), 'tr'); });
    form.elements.personelId.innerHTML = '<option value="">Listeden seçin (isteğe bağlı)</option>' +
      kisiler.map(function (k) {
        return '<option value="' + B.kacis(k.id) + '">' + B.kacis(k.adSoyad) +
          (k.meslek ? ' · ' + B.kacis(k.meslek) : '') + '</option>';
      }).join('');

    var mevcut = uyeId ? ekipUyeMevcut(kaynak, isyeriId, secili, uyeId) : null;
    if (mevcut) {
      form.elements.ad.value = mevcut.ad || '';
      if (mevcut.personelId) { form.elements.personelId.value = mevcut.personelId; }
      if (form.elements.eskiRol) { form.elements.eskiRol.value = mevcut.rol || secili; }
      if (form.elements.eskiAd) { form.elements.eskiAd.value = mevcut.ad || ''; }
      ['belgeNo', 'belgeSinifi', 'gecerlilik', 'aciklama'].forEach(function (alan) {
        if (form.elements[alan]) { form.elements[alan].value = mevcut[alan] || ''; }
      });
    }

    el('ekipUyeUst').textContent = kaynak === 'acil' ? 'ACİL DURUM PLANI' : 'RİSK DEĞERLENDİRMESİ';
    el('ekipUyeBaslik').textContent = (isyeri ? isyeri.ad : 'Ekip') + ' · ' + rolEtiketi(kaynak, secili) +
      (mevcut ? ' · kişiyi düzenle' : ' · yeni kişi');
    var gonder = el('ekipUyeDiyalog') ? el('ekipUyeDiyalog').querySelector('button[type="submit"]') : null;
    if (gonder) { gonder.textContent = mevcut ? 'Değişiklikleri kaydet' : 'Personeli ekle'; }
    diyalogAc(el('ekipUyeDiyalog'), form.elements.rol);
  }

  function ekipUyeSilOnay(kaynak, isyeriId, rol, secim) {
    var uyeler = ekipUyeMevcut(kaynak, isyeriId, rol) || [];
    var hedef = secim && (secim.id || secim.ad) ? uyeler.filter(function (uye) {
      return (secim.id && String(uye.id) === String(secim.id)) ||
        (secim.ad && String(uye.ad) === String(secim.ad));
    })[0] : null;
    if (!uyeler.length) { return; }
    var soru = hedef ?
      'Ekip üyesi kaldırılsın mı?' :
      'Görev grubundaki tüm kişiler kaldırılsın mı?';
    var detay = hedef ?
      rolEtiketi(kaynak, rol) + ' görevinden ' + hedef.ad + ' kaldırılacak.' :
      rolEtiketi(kaynak, rol) + ' görevindeki ' + uyeler.length + ' kişi kaldırılacak.';
    onayIste(soru, detay, function () {
      var temiz = secim && (secim.id || secim.ad) ? secim : null;
      if (kaynak === 'acil') { D.acilEkipSil(isyeriId, rol, temiz); }
      else { D.riskEkipUyeSil(isyeriId, rol, temiz); }
      B.bildir('Ekip üyesi kaldırıldı.', 'basari');
      ciz();
      if (kaynak === 'acil') { acilPlanEkipTazele(isyeriId); }
    }, 'Kaldır');
  }

  /* ---------- Dışa aktarma ---------- */

  var PERSONEL_BASLIKLARI = ['Sicil No', 'Adı Soyadı', 'TC Kimlik No', 'Mesleği', 'Departman', 'Grup Kodu Açıklama', 'Şube', 'İşe Başlama', 'Kıdem Tarihi', 'Cep Telefonu', 'Cinsiyet', 'İşyeri', 'Durum', 'Eğitim geçerliliği'];
  var PERSONEL_GENISLIKLERI = [10, 26, 14, 20, 18, 22, 12, 13, 13, 16, 10, 26, 10, 15];

  function personelExcel(sablon, secenekler) {
    var hesap = veri();
    if (sablon) {
      /* Standart şablon bütün kurum ve iş yerlerinde aynı sütun yapısını verir. */
      ISG.personelToplu.sablonIndir('Personel-Sablonu.xlsx');
      B.bildir('Örnek Excel şablonu (XLSX) indirildi. Doldurup "Toplu personel yükle" ile aktarın.', 'basari');
      return;
    }
    /* P0-B.3: dışa aktarma VARSAYILAN olarak maskelidir (T.C. kimlik no
       "123******01" biçiminde yazılır). Açık (ham) değer yalnız çağıran
       açıkça `{ hamTc: true, onaylandi: true }` verdiğinde ve oturumdaki
       rol yönetici yetkisine sahipse yazılır. Arayüzde böyle bir düğme
       bilinçli olarak YOKTUR: ham dışa aktarma ayrı, onaylı bir akıştır. */
    var sec = secenekler || {};
    var hamTc = false;
    if (sec.hamTc === true && sec.onaylandi === true) {
      try {
        var o = ISG.yetki && typeof ISG.yetki.oturum === 'function' ? ISG.yetki.oturum() : null;
        hamTc = !!(o && ISG.yetki.rolTanimi(o.rol).yonetir);
      } catch (hata) { hamTc = false; }
    }
    var liste = hesap.personel.filter(function (kisi) { return !UI.kapsam || kisi.isyeriId === UI.kapsam; });
    var satirlar = liste.map(function (kisi) {
      var durum = ISG.kisiDurumu(kisi, hesap.egitimler);
      var tcDeger = hamTc ? String(kisi.tc || '') : ISG.piiMaskele('tc', kisi.tc);
      return [kisi.sicil, kisi.adSoyad, tcDeger, kisi.meslek, kisi.departman, kisi.grupKodu, kisi.sube,
        kisi.iseBaslama, kisi.kidemTarihi || '', kisi.telefon, kisi.cinsiyet, ISG.isyeriAdi(hesap, kisi.isyeriId),
        kisi.durum === 'aktif' ? 'Aktif' : 'Pasif', durum.gecerlilik || ''];
    });

    var sayfalar = [{
      ad: 'Personel',
      basliklar: PERSONEL_BASLIKLARI,
      satirlar: satirlar,
      genislikler: PERSONEL_GENISLIKLERI
    }];

    ISG.excel.indir(tarihliAd('personel', 'xlsx'), sayfalar);
    B.bildir(hamTc
      ? 'Personel listesi Excel (XLSX) olarak indirildi (T.C. kimlik no açık).'
      : 'Personel listesi Excel (XLSX) olarak indirildi (T.C. kimlik no maskeli).', 'basari');
  }

  function csvIsyerleri() {
    var hesap = veri();
    B.csv(tarihliAd('isyerleri'),
      ['İşyeri', 'Tehlike sınıfı', 'Çalışan sayısı', 'Kayıtlı personel', 'SGK sicil', 'Yetkili', 'Adres', 'Sektör', 'Kontrol maddesi', 'Ana kurum'],
      hesap.isyerleri.map(function (isyeri) {
        return [isyeri.ad, (ISG.RISK_SINIFLARI[isyeri.tehlikeSinifi] || {}).ad, isyeri.calisanSayisi,
          ISG.kapsamda(hesap, isyeri.id, 'personel').length, isyeri.sgkSicil, isyeri.yetkili, isyeri.adres, isyeri.sektor,
          ISG.kapsamda(hesap, isyeri.id, 'dosyalar').length, isyeri.ana ? 'Evet' : 'Hayır'];
      }));
    B.bildir('İşyeri listesi indirildi.', 'basari');
  }

  function csvDosyalar() {
    var hesap = veri();
    var liste = ISG.kapsamda(hesap, UI.kapsam, 'dosyalar');
    B.csv(tarihliAd('dosya-kontrolleri'),
      ['İşyeri', 'No', 'Bölüm', 'Kontrol maddesi', 'Durum', 'Sorumlu', 'Yenileme tarihi', 'Son kontrol', 'Açıklama'],
      liste.map(function (dosya) {
        return [ISG.isyeriAdi(hesap, dosya.isyeriId), dosya.no, dosya.bolum, dosya.madde,
          (ISG.DOSYA_DURUMLARI[dosya.durum] || {}).ad, dosya.sorumlu, dosya.yenileme, dosya.kontrolTarihi, dosya.aciklama];
      }));
    B.bildir(liste.length + ' kontrol maddesi indirildi.', 'basari');
  }

  function csvPlan() {
    var hesap = veri();
    var liste = ISG.kapsamda(hesap, UI.kapsam, 'planlar');
    B.csv(tarihliAd('calisma-plani'),
      ['İşyeri', 'Sıra', 'Faaliyet', 'Sorumlu', 'Takip tarihi', 'Durum', 'Tamamlanma', 'Açıklama'],
      liste.map(function (plan) {
        return [ISG.isyeriAdi(hesap, plan.isyeriId), plan.sira, plan.faaliyet, plan.sorumlu, plan.takipTarihi,
          ISG.planDurumu(plan).ad, plan.tamamlanmaTarihi || '', plan.aciklama];
      }));
    B.bildir('Çalışma planı indirildi.', 'basari');
  }

  function csvSaha() {
    var hesap = veri();
    var liste = ISG.kapsamda(hesap, UI.kapsam, 'tespitler');
    B.csv(tarihliAd('saha-tespitleri'),
      ['İşyeri', 'Tespit', 'Konum', 'Sorumlu', 'Öncelik', 'Tür', 'Termin', 'Durum', 'Doğrulama', 'Not'],
      liste.map(function (tespit) {
        return [ISG.isyeriAdi(hesap, tespit.isyeriId), tespit.tespit, tespit.konum, tespit.sorumlu, tespit.oncelik,
          tespit.tur, tespit.termin, ISG.tespitDurumu(tespit).ad, tespit.dogrulama || '', tespit.not || ''];
      }));
    B.bildir('Saha tespitleri indirildi.', 'basari');
  }

  function csvKaza() {
    var hesap = veri();
    var liste = ISG.kapsamda(hesap, UI.kapsam, 'olaylar')
      .filter(ISG.kazaKaydi)
      .sort(function (a, b) { return String(b.tarih).localeCompare(String(a.tarih)); });
    B.csv(tarihliAd('kaza-meslek-hastaligi'),
      ['Kayıt türü', 'İşyeri', 'Tarih', 'Personel', 'Sicil', 'Departman', 'Kıdem (yıl)', 'Yer', 'Vücut bölgesi',
        'Tanı / yaralanma türü', 'SGK hastalık grubu', 'Etken / maruziyet', 'Şiddet', 'Vardiya', 'Sağlık kuruluşuna sevk',
        'İstirahat başlangıç', 'İstirahat bitiş', 'İş günü kaybı', 'Sağlık kuruluşu', 'Kök neden sınıfı',
        'Kök neden açıklaması', 'Açıklama', 'Durum'],
      liste.map(function (kaza) {
        var kisi = (hesap.personel || []).filter(function (p) { return p.id === kaza.personelId; })[0];
        var kidem = kisi ? ISG.kidemYil(kisi.iseBaslama, kaza.tarih) : null;
        var hastalik = kaza.tur === 'meslekHastaligi';
        return [ISG.kazaKaydiAdi(kaza), ISG.isyeriAdi(hesap, kaza.isyeriId), kaza.tarih,
          kisi ? kisi.adSoyad : '', kisi ? kisi.sicil : '',
          kisi ? kisi.departman || '' : '', kidem === null ? '' : kidem,
          kaza.yer || '', ISG.listeAdi(ISG.YARALANMA_BOLGELERI, kaza.vucutBolgesi),
          ISG.listeAdi(hastalik ? ISG.HASTALIK_TURLERI : ISG.YARALANMA_TURLERI, kaza.yaralanmaTuru),
          hastalik ? ISG.listeAdi(ISG.MESLEK_HASTALIK_GRUPLARI, kaza.hastalikGrubu) : '',
          hastalik ? (kaza.etken || '') : '',
          ISG.listeAdi(ISG.KAZA_SIDDETLERI, kaza.siddet), ISG.listeAdi(ISG.VARDIYALAR, kaza.vardiya),
          kaza.hastaneSevk === 'evet' ? 'Evet' : (kaza.hastaneSevk === 'hayir' ? 'Hayır' : ''),
          kaza.istirahatBaslangic || '', kaza.istirahatBitis || '', ISG.kazaKayipGun(kaza),
          kaza.saglikKurulusu || '', ISG.listeAdi(ISG.KAZA_NEDENLERI, kaza.neden),
          kaza.kokNeden || '', kaza.aciklama, kaza.durum === 'kapali' ? 'Kapatıldı' : 'Açık'];
      }));
    B.bildir('Kaza ve meslek hastalığı listesi indirildi.', 'basari');
  }

  function csvRisk() {
    var hesap = veri();
    var liste = ISG.kapsamda(hesap, UI.kapsam, 'riskler');
    B.csv(tarihliAd('risk-kayitlari'),
      ['İşyeri', 'Tehlike', 'Alan', 'Olasılık', 'Şiddet', 'Skor', 'Seviye', 'Önlem', 'Sorumlu', 'Termin', 'Durum'],
      liste.map(function (risk) {
        var skor = ISG.riskSkor(risk);
        return [ISG.isyeriAdi(hesap, risk.isyeriId), risk.tehlike, risk.alan, risk.olasilik, risk.siddet, skor,
          ISG.riskSeviye(skor).ad, risk.onlem, risk.sorumlu, risk.termin, ISG.RISK_DURUMLARI[risk.durum] || risk.durum];
      }));
    B.bildir('Risk kayıtları indirildi.', 'basari');
  }

  function csvAcil() {
    var hesap = veri();
    B.csv(tarihliAd('acil-durum-planlari'),
      ['İşyeri', 'Tehlike sınıfı', 'Çalışan sayısı', 'Hazırlanma', 'Son yenileme', 'En geç yenileme', 'Son tatbikat', 'Ekip'],
      hesap.isyerleri.filter(function (isyeri) { return !UI.kapsam || isyeri.id === UI.kapsam; }).map(function (isyeri) {
        var kayit = ISG.acilPlanKaydi(hesap, isyeri.id);
        var ozet = ISG.acilPlanOzeti(isyeri, kayit);
        /* Çalışan sayısı ekip hesabıyla aynı kaynaktan yazılır (D1): kart ile
           aktif personel farklıysa rapor da aktif personeli gösterir. */
        var sayim = ISG.acilCalisanSayisi(isyeri, hesap);
        return [isyeri.ad, (ISG.RISK_SINIFLARI[isyeri.tehlikeSinifi] || {}).ad, sayim.calisanSayisi,
          (kayit && kayit.hazirlanma) || '', (kayit && kayit.sonYenileme) || '', ozet.enGec,
          (kayit && kayit.tatbikat) || '', ozet.ekip.map(function (uye) { return uye.rol + ': ' + uye.ad; }).join(' | ')];
      }));
    B.bildir('Acil durum plan kayıtları indirildi.', 'basari');
  }

  function csvRapor() {
    var hesap = veri();
    var satirlar = hesap.isyerleri.filter(function (isyeri) { return !UI.kapsam || isyeri.id === UI.kapsam; }).map(function (isyeri) {
      var ozet = ISG.gorevOzet(ISG.gorevler(hesap, isyeri.id));
      var dosyaOzet = ISG.dosyaOzeti(ISG.kapsamda(hesap, isyeri.id, 'dosyalar'));
      var tespitOzet = ISG.tespitOzeti(ISG.kapsamda(hesap, isyeri.id, 'tespitler'));
      return [isyeri.ad, (ISG.RISK_SINIFLARI[isyeri.tehlikeSinifi] || {}).ad, isyeri.calisanSayisi,
        ozet.toplam, ozet.geciken, ozet.tarihsiz, dosyaOzet.gecen, tespitOzet.acik, tespitOzet.dogrulama];
    });
    B.csv(tarihliAd('yonetim-raporu'),
      ['İşyeri', 'Tehlike sınıfı', 'Çalışan', 'Açık iş', 'Geciken', 'Tarihsiz', 'Belge süresi geçen', 'Açık tespit', 'Doğrulama bekleyen'],
      satirlar);
    B.bildir('Yönetim raporu özeti indirildi.', 'basari');
  }

  /* ---------- CSV içe aktarma ---------- */

  function csvAyirici(satir) {
    if (satir.indexOf(';') >= 0) { return ';'; }
    if (satir.indexOf('\t') >= 0) { return '\t'; }
    return ',';
  }

  function csvSatirlari(metin) {
    var temiz = String(metin || '').replace(/^\ufeff/, '');
    var satirlar = temiz.split(/\r?\n/).filter(function (satir) { return satir.trim().length; });
    if (!satirlar.length) { return []; }
    var ayirici = csvAyirici(satirlar[0]);
    return satirlar.map(function (satir) {
      var hucreler = [];
      var mevcut = '';
      var tirnak = false;
      for (var i = 0; i < satir.length; i += 1) {
        var karakter = satir[i];
        if (karakter === '"') {
          if (tirnak && satir[i + 1] === '"') { mevcut += '"'; i += 1; }
          else { tirnak = !tirnak; }
        } else if (karakter === ayirici && !tirnak) {
          hucreler.push(mevcut.trim());
          mevcut = '';
        } else {
          mevcut += karakter;
        }
      }
      hucreler.push(mevcut.trim());
      return hucreler;
    });
  }

  /* ---------- Toplu personel yükleme (Excel/CSV → ön izleme → onay) ----------
     Ham satırlar ISG.personelToplu ile doğrulanır; kayıt yalnızca kullanıcının
     "Kaydedilecekleri ekle" onayından sonra ve TEK işyerine yapılır. Mevcut
     personel kayıtları hiçbir zaman güncellenmez ya da silinmez. */

  function personelTopluIsyerleri() {
    var hesap = veri();
    return (hesap.isyerleri || []).filter(function (isyeri) {
      return !ISG.yetki || ISG.yetki.izin('ekle', isyeri.id);
    });
  }

  function personelTopluIsyeriBul(secili) {
    var adaylar = personelTopluIsyerleri();
    if (!adaylar.length) { return ''; }
    var varMi = adaylar.some(function (isyeri) { return isyeri.id === secili; });
    return varMi ? secili : ((UI.kapsam && adaylar.some(function (i) { return i.id === UI.kapsam; })) ?
      UI.kapsam : adaylar[0].id);
  }

  /* Analiz seçenekleri yalnızca kullanıcının görebildiği personelden kurulur:
     yetki kapsamındaki işyerleri "mevcut", diğerleri yalnızca uyarı kaynağıdır. */
  function personelTopluSecenekler(isyeriId) {
    var hesap = veri();
    var hedef = isyeriId || '';
    return {
      isyeriId: hedef,
      mevcut: (hesap.personel || []).filter(function (kisi) { return kisi.isyeriId === hedef; }),
      digerIsyerleri: (hesap.personel || []).filter(function (kisi) { return kisi.isyeriId !== hedef; })
    };
  }

  function personelTopluSonucMetni(sonuc) {
    var parcalar = [];
    if (sonuc.eklenen) { parcalar.push(sonuc.eklenen + ' personel eklendi'); }
    if (sonuc.bekleyen) { parcalar.push(sonuc.bekleyen + ' kayıt onay kuyruğuna gönderildi'); }
    if (sonuc.mukerrer) { parcalar.push(sonuc.mukerrer + ' mükerrer satır atlandı'); }
    if (sonuc.hatali) { parcalar.push(sonuc.hatali + ' hatalı satır kaydedilmedi'); }
    if (!parcalar.length) { return 'Kaydedilecek yeni personel bulunamadı.'; }
    return parcalar.join(' · ') + '.';
  }

  /* Diyaloğu kullanmadan içe aktarma (testler ve toplu işlemler için):
     aynı doğrulama ve mükerrer kuralları geçerlidir. Dönen: eklenen kayıt sayısı. */
  function personelSatirlariAktar(satirlar, isyeriId) {
    var hedef = personelTopluIsyeriBul(isyeriId || UI.personelTopluHedef || UI.kapsam);
    var secenekler = personelTopluSecenekler(hedef);
    var analiz = ISG.personelToplu.analizEt(satirlar, secenekler);
    if (analiz.hata) { B.bildir(analiz.hata, 'hata'); return 0; }
    var sonuc = ISG.personelToplu.uygula(analiz, secenekler);
    pilotModulKayitlariniTetikle(ISG.bulut && ISG.bulut.pilot, 'personelKaydet',
      sonuc.idler, 'personel', 'Personel kaydı');
    B.bildir(personelTopluSonucMetni(sonuc), sonuc.eklenen || sonuc.bekleyen ? 'basari' : 'uyari');
    ciz();
    return sonuc.eklenen;
  }

  function personelIceAktar(metin) {
    return personelSatirlariAktar(csvSatirlari(metin));
  }

  /* Çok sayfalı iş kitabında personelin olduğu sayfayı seç: başlık satırı
     bulunan ilk sayfa, bulunamazsa ilk sayfa kullanılır. */
  function personelSayfaSec(sayfalar) {
    var liste = sayfalar || [];
    for (var i = 0; i < liste.length; i += 1) {
      var satirlar = (liste[i] && liste[i].satirlar) || [];
      if (ISG.personelToplu.baslikBul(satirlar)) { return satirlar; }
    }
    return (liste[0] && liste[0].satirlar) || [];
  }

  function personelDosyaOku(dosya, isyeriId) {
    if (!dosya) { return; }
    var hedef = personelTopluIsyeriBul(isyeriId || UI.personelTopluHedef || UI.kapsam);
    if (!hedef) {
      B.bildir('Personel yüklemek için önce iş yeri ekleyin.', 'hata');
      return;
    }
    UI.personelTopluHedef = hedef;
    if (/\.xlsx$/i.test(dosya.name || '')) {
      ISG.excel.oku(dosya).then(function (sayfalar) {
        var satirlar = personelSayfaSec(sayfalar);
        if (!satirlar.length) {
          B.bildir('Excel dosyasında veri bulunamadı.', 'hata');
          return;
        }
        personelTopluOnizle(satirlar, dosya.name || 'personel.xlsx', hedef);
      }).catch(function (hata) {
        B.bildir('Excel dosyası okunamadı: ' + hata.message, 'hata');
      });
      return;
    }
    var okuyucu = new FileReader();
    okuyucu.onload = function () {
      personelTopluOnizle(csvSatirlari(String(okuyucu.result || '')), dosya.name || 'personel.csv', hedef);
    };
    okuyucu.onerror = function () { B.bildir('Dosya okunamadı.', 'hata'); };
    okuyucu.readAsText(dosya, 'utf-8');
  }

  /* Dosya seçildi: doğrulamayı çalıştır, ön izleme diyaloğunu aç. */
  function personelTopluOnizle(satirlar, dosyaAdi, isyeriId) {
    var adaylar = personelTopluIsyerleri();
    if (!adaylar.length) {
      B.bildir('Bu işlemi yapmak için iş yeri kayıt yetkiniz yok.', 'hata');
      return;
    }
    var hedef = personelTopluIsyeriBul(isyeriId || UI.personelTopluHedef || UI.kapsam);
    UI.personelToplu = { satirlar: satirlar, dosyaAdi: dosyaAdi || '', isyeriId: hedef };
    UI.personelToplu.analiz = ISG.personelToplu.analizEt(satirlar, personelTopluSecenekler(hedef));
    var alan = el('personelTopluIsyeri');
    if (alan) {
      alan.innerHTML = B.secenekler(adaylar.map(function (isyeri) {
        return { deger: isyeri.id, metin: isyeri.ad };
      }), hedef);
    }
    uyariGoster('personelTopluUyari', UI.personelToplu.analiz.hata || '');
    personelTopluDiyalogCiz();
    diyalogAc(el('personelTopluDiyalog'), el('personelTopluKaydet'));
  }

  /* İşyeri değiştirilince mükerrer kontrolü o işyerinin listesine göre yeniden
     çalışır; sayımlar ve satır durumları tazelenir. */
  function personelTopluIsyeriDegisti() {
    var durum = UI.personelToplu;
    var alan = el('personelTopluIsyeri');
    if (!durum || !alan) { return; }
    durum.isyeriId = alan.value;
    durum.analiz = ISG.personelToplu.analizEt(durum.satirlar, personelTopluSecenekler(durum.isyeriId));
    uyariGoster('personelTopluUyari', durum.analiz.hata || '');
    personelTopluDiyalogCiz();
  }

  function topluSayi(etiket, deger, sinif) {
    return '<div class="toplu-sayi ' + (sinif || '') + '"><span>' + B.kacis(etiket) + '</span><b>' +
      B.sayi(deger) + '</b></div>';
  }

  var TOPLU_DURUM_AD = {
    hazir: 'Kaydedilecek',
    mukerrer: 'Mükerrer — atlanacak',
    hata: 'Hatalı — kaydedilmeyecek',
    ornek: 'Örnek satır — atlanır'
  };

  function topluSatirHtml(satir) {
    var kisi = satir.onizlemeKayit || satir.ham || {};
    var sinif = satir.durum === 'hata' ? ' hata' :
      (satir.durum === 'mukerrer' ? ' mukerrer' : (satir.durum === 'hazir' ? ' hazir' : ''));
    var kunye = [kisi.sicil ? 'Sicil ' + kisi.sicil : '',
      kisi.tc ? 'TC ' + ISG.piiMaskele('tc', kisi.tc) : '',
      kisi.departman || '', kisi.meslek || ''].filter(Boolean).join(' · ');
    var nedenler = (satir.nedenler || []).concat(satir.uyarilar || []);
    return '<div class="toplu-satir' + sinif + '">' +
      '<span class="toplu-no">Satır ' + satir.satirNo + '</span>' +
      '<span class="toplu-icerik">' +
        '<span class="toplu-ad">' + B.kacis(kisi.adSoyad || '(Ad Soyad boş)') + '</span>' +
        (kunye ? ' <span class="toplu-detay">' + B.kacis(kunye) + '</span>' : '') +
        '<span class="toplu-neden"><strong class="toplu-baslik">' +
          B.kacis(TOPLU_DURUM_AD[satir.durum] || satir.durum) + '</strong>' +
          (nedenler.length ? B.kacis(' — ' + nedenler.join(' · ')) : '') + '</span>' +
      '</span></div>';
  }

  function personelTopluDiyalogCiz() {
    var durum = UI.personelToplu;
    var ozet = el('personelTopluOzet');
    var onizleme = el('personelTopluOnizleme');
    var dugme = el('personelTopluKaydet');
    var dosyaSatiri = el('personelTopluDosya');
    if (!durum || !durum.analiz || !ozet || !onizleme) { return; }
    var a = durum.analiz;
    /* İşlem etiketi GERÇEK yazma modundan gelir (`yetkili` rolü sınıf eşiğini
       karşılıyorsa doğrudan yazar); rol adına bakmak A sınıfı uzmanı yanlışlıkla
       "Onaya gönder" olarak etiketliyordu (#1 düzeltmesi). */
    var topluYazmaModu = ISG.yetki && typeof ISG.yetki.yazmaModu === 'function'
      ? ISG.yetki.yazmaModu(durum.isyeriId) : '';
    var onayaGider = topluYazmaModu === 'talep' || topluYazmaModu === 'eksik';

    if (dosyaSatiri) {
      var isyeri = ISG.isyeriBul(veri(), durum.isyeriId);
      dosyaSatiri.textContent = 'Dosya: ' + (durum.dosyaAdi || '—') +
        (isyeri ? ' · Kaydedileceği iş yeri: ' + isyeri.ad : '');
    }
    ozet.innerHTML =
      topluSayi('Dosya satırı', a.ozet.dosyaSatir, '') +
      topluSayi('Kaydedilecek', a.ozet.hazir, 'iyi') +
      topluSayi('Mükerrer', a.ozet.mukerrer, 'uyari') +
      topluSayi('Hatalı', a.ozet.hatali, a.ozet.hatali ? 'kotu' : '') +
      topluSayi('Boş / örnek', a.ozet.bos + a.ozet.ornek, '');

    var liste = ISG.personelToplu.onizlemeSatirlari(a, 150);
    onizleme.innerHTML =
      (a.uyarilar.length ? '<p class="toplu-not">' + B.kacis(a.uyarilar.join(' ')) + '</p>' : '') +
      (liste.goruntulenecek.length ? liste.goruntulenecek.map(topluSatirHtml).join('') :
        '<p class="belge-bos">' + B.kacis(a.hata || 'Ön izlenecek satır yok.') + '</p>') +
      (liste.toplam > liste.goruntulenecek.length ?
        '<p class="toplu-not">' + B.sayi(liste.toplam - liste.goruntulenecek.length) +
        ' satır liste dışında kaldı; sayımlar tüm dosya için doğrudur.</p>' : '');

    if (dugme) {
      dugme.disabled = !!a.hata || a.ozet.hazir === 0;
      dugme.textContent = onayaGider ? 'Onaya gönder' : 'Kaydedilecekleri ekle';
    }
  }

  /* Kullanıcı onayı: yalnızca burada yazılır. */
  function personelTopluKaydetIsle() {
    var durum = UI.personelToplu;
    if (!durum || !durum.analiz) { return; }
    if (ISG.yetki && !ISG.yetki.izin('ekle', durum.isyeriId)) {
      uyariGoster('personelTopluUyari', 'Bu iş yerine personel yükleme yetkiniz yok.');
      return;
    }
    if (durum.analiz.hata) {
      uyariGoster('personelTopluUyari', durum.analiz.hata);
      return;
    }
    if (!durum.analiz.ozet.hazir) {
      uyariGoster('personelTopluUyari',
        'Kaydedilecek satır yok. Hatalı ve mükerrer satırları dosyada düzeltip yeniden yükleyin.');
      return;
    }
    var hedef = durum.isyeriId;
    var sonuc = ISG.personelToplu.uygula(durum.analiz, personelTopluSecenekler(hedef));
    pilotModulKayitlariniTetikle(ISG.bulut && ISG.bulut.pilot, 'personelKaydet',
      sonuc.idler, 'personel', 'Personel kaydı');
    uyariGoster('personelTopluUyari', '');
    UI.personelToplu = null;
    diyalogKapat(el('personelTopluDiyalog'));
    /* Yüklenen liste hemen görünsün: kapsam hedef işyerine çevrilir. */
    if (sonuc.eklenen || sonuc.bekleyen) {
      UI.kapsam = hedef;
      UI.personelArama = '';
      UI.acikPersonel = '';
    }
    B.bildir(personelTopluSonucMetni(sonuc), sonuc.eklenen || sonuc.bekleyen ? 'basari' : 'uyari');
    ciz();
  }


  /* ---------- Yıllık çalışma planı: toplu yükleme (Excel/CSV → ön izleme → onay)
     Ham satırlar ISG.planToplu ile doğrulanır; dosyadaki "İşyeri" sütunu okunmaz,
     kayıtlar daima ekranda seçilen işyerine ve yıla yazılır. Mevcut plan kayıtları
     güncellenmez veya silinmez; mükerrer ve hatalı satırlar kaydedilmez. */

  function planTopluIsyerleri(eylem) {
    var hesap = veri();
    return (hesap.isyerleri || []).filter(function (isyeri) {
      return !ISG.yetki || ISG.yetki.izin(eylem || 'ekle', isyeri.id);
    });
  }

  function planIsyeriBul(adaylar, secili) {
    if (!adaylar.length) { return ''; }
    if (adaylar.some(function (isyeri) { return isyeri.id === secili; })) { return secili; }
    if (UI.kapsam && adaylar.some(function (isyeri) { return isyeri.id === UI.kapsam; })) { return UI.kapsam; }
    return adaylar[0].id;
  }

  /* Mükerrer denetimi yalnızca hedef işyerinin ve hedef yılın kayıtlarına yapılır. */
  function planTopluSecenekler(isyeriId, yil) {
    var hesap = veri();
    var hedef = isyeriId || '';
    return {
      isyeriId: hedef,
      yil: Number(yil) || 0,
      mevcut: (hesap.planlar || []).filter(function (plan) { return plan.isyeriId === hedef; })
    };
  }

  function planTopluSonucMetni(sonuc) {
    var parcalar = [];
    if (sonuc.eklenen) { parcalar.push(sonuc.eklenen + ' plan faaliyeti eklendi'); }
    if (sonuc.bekleyen) { parcalar.push(sonuc.bekleyen + ' kayıt onay kuyruğuna gönderildi'); }
    if (sonuc.mukerrer) { parcalar.push(sonuc.mukerrer + ' mükerrer satır atlandı'); }
    if (sonuc.hatali) { parcalar.push(sonuc.hatali + ' hatalı satır kaydedilmedi'); }
    if (!parcalar.length) { return 'Kaydedilecek plan faaliyeti bulunamadı.'; }
    return parcalar.join(' · ') + '.';
  }

  function planAyEtiketi(aylar) {
    return (aylar || []).map(function (ay) {
      return (B.AYLAR[Number(ay) - 1] || '').slice(0, 3);
    }).filter(Boolean).join(', ');
  }

  /* Çok sayfalı iş kitabında plan sayfasını seç: tablo başlığı
     (Sıra No · Ana Başlık · Çalışma Konusu · ...) bulunan ilk sayfa kullanılır. */
  function planSayfaSec(sayfalar) {
    var liste = sayfalar || [];
    for (var i = 0; i < liste.length; i += 1) {
      var satirlar = (liste[i] && liste[i].satirlar) || [];
      for (var j = 0; j < satirlar.length; j += 1) {
        if (ISG.planToplu.haritaBul(satirlar[j], satirlar[j + 1])) { return satirlar; }
      }
    }
    return (liste[0] && liste[0].satirlar) || [];
  }

  /* Plan yılı: elle seçilen yıl, yoksa dosya başlığındaki yıl, yoksa ekrandaki
     yıl, o da yoksa içinde bulunulan yıl. Mükerrer denetimi bu yıla göre yapılır. */
  function planTopluYilBul(satirlar, yil) {
    var istenen = Number(yil) || 0;
    if (istenen >= 1990) { return istenen; }
    var dosyaYili = ISG.planToplu.yilBul(satirlar) || 0;
    if (dosyaYili >= 1990) { return dosyaYili; }
    var ekrandaki = Number(UI.planYili) || 0;
    if (ekrandaki >= 1990) { return ekrandaki; }
    return new Date().getFullYear();
  }

  function planDosyaOku(dosya, isyeriId) {
    if (!dosya) { return; }
    var adaylar = planTopluIsyerleri();
    if (!adaylar.length) {
      B.bildir('Plan yüklemek için iş yeri kayıt yetkiniz yok.', 'hata');
      return;
    }
    var hedef = planIsyeriBul(adaylar, isyeriId || UI.planTopluHedef || UI.kapsam);
    UI.planTopluHedef = hedef;
    if (/\.xlsx$/i.test(dosya.name || '')) {
      ISG.excel.oku(dosya).then(function (sayfalar) {
        var satirlar = planSayfaSec(sayfalar);
        if (!satirlar.length) {
          B.bildir('Excel dosyasında veri bulunamadı.', 'hata');
          return;
        }
        planTopluOnizle(satirlar, dosya.name || 'plan.xlsx', hedef);
      }).catch(function (hata) {
        B.bildir('Excel dosyası okunamadı: ' + hata.message, 'hata');
      });
      return;
    }
    var okuyucu = new FileReader();
    okuyucu.onload = function () {
      planTopluOnizle(csvSatirlari(String(okuyucu.result || '')), dosya.name || 'plan.csv', hedef);
    };
    okuyucu.onerror = function () { B.bildir('Dosya okunamadı.', 'hata'); };
    okuyucu.readAsText(dosya, 'utf-8');
  }

  /* Dosya seçildi: ayrıştırma + doğrulama koşar, ön izleme diyaloğunu açar.
     Satırlar burada KAYDEDİLMEZ; yazım yalnızca planTopluKaydetIsle ile olur. */
  function planTopluOnizle(satirlar, dosyaAdi, isyeriId, yil) {
    var adaylar = planTopluIsyerleri();
    if (!adaylar.length) {
      B.bildir('Plan yüklemek için iş yeri kayıt yetkiniz yok.', 'hata');
      return;
    }
    var hedef = planIsyeriBul(adaylar, isyeriId || UI.planTopluHedef || UI.kapsam);
    var planYili = planTopluYilBul(satirlar, yil);
    UI.planToplu = { satirlar: satirlar, dosyaAdi: dosyaAdi || '', isyeriId: hedef, yil: planYili };
    UI.planToplu.analiz = ISG.planToplu.analizEt(satirlar, planTopluSecenekler(hedef, planYili));
    var alan = el('planTopluIsyeri');
    if (alan) {
      alan.innerHTML = B.secenekler(adaylar.map(function (isyeri) {
        return { deger: isyeri.id, metin: isyeri.ad };
      }), hedef);
    }
    var yilAlani = el('planTopluYil');
    if (yilAlani) { yilAlani.value = planYili ? String(planYili) : ''; }
    uyariGoster('planTopluUyari', UI.planToplu.analiz.hata || '');
    planTopluDiyalogCiz();
    diyalogAc(el('planTopluDiyalog'), el('planTopluKaydet'));
  }

  /* İş yeri veya yıl değişince mükerrer denetimi yeniden çalışır. */
  function planTopluDegisti() {
    var durum = UI.planToplu;
    var alan = el('planTopluIsyeri');
    var yilAlani = el('planTopluYil');
    if (!durum || !alan) { return; }
    durum.isyeriId = alan.value || durum.isyeriId;
    if (yilAlani && yilAlani.value) {
      var yil = Number(yilAlani.value) || 0;
      durum.yil = yil >= 1990 ? yil : durum.yil;
      yilAlani.value = String(durum.yil);
    }
    durum.analiz = ISG.planToplu.analizEt(durum.satirlar, planTopluSecenekler(durum.isyeriId, durum.yil));
    uyariGoster('planTopluUyari', durum.analiz.hata || '');
    planTopluDiyalogCiz();
  }

  var PLAN_TOPLU_DURUM_AD = {
    hazir: 'Kaydedilecek',
    mukerrer: 'Mükerrer — atlanacak',
    hata: 'Hatalı — kaydedilmeyecek',
    ornek: 'Örnek satır — atlanır',
    bolum: 'Ana başlık satırı — faaliyet değil',
    baslik: 'Tablo / ay başlığı — faaliyet değil',
    imza: 'İmza ve doküman bilgisi — faaliyet değil'
  };

  function planTopluSatirHtml(satir) {
    var sinif = satir.durum === 'hata' ? ' hata' :
      (satir.durum === 'mukerrer' ? ' mukerrer' : (satir.durum === 'hazir' ? ' hazir' : ''));
    var kayit = satir.kayit || {};
    var kunye = [
      kayit.siraExcel ? 'Sıra ' + kayit.siraExcel : '',
      kayit.anaBaslik || '',
      kayit.sorumlu ? 'Sorumlu: ' + kayit.sorumlu : '',
      kayit.aylar && kayit.aylar.length ? planAyEtiketi(kayit.aylar) : ''
    ].filter(Boolean).join(' · ');
    var nedenler = (satir.nedenler || []).concat(satir.uyarilar || []);
    return '<div class="toplu-satir' + sinif + '">' +
      '<span class="toplu-no">Satır ' + satir.satirNo + '</span>' +
      '<span class="toplu-icerik">' +
        '<span class="toplu-ad">' + B.kacis(satir.faaliyet || '(Çalışma Konusu boş)') + '</span>' +
        (kunye ? ' <span class="toplu-detay">' + B.kacis(kunye) + '</span>' : '') +
        '<span class="toplu-neden"><strong class="toplu-baslik">' +
          B.kacis(PLAN_TOPLU_DURUM_AD[satir.durum] || satir.durum) + '</strong>' +
          (nedenler.length ? B.kacis(' — ' + nedenler.join(' · ')) : '') + '</span>' +
      '</span></div>';
  }

  function planTopluDiyalogCiz() {
    var durum = UI.planToplu;
    var ozet = el('planTopluOzet');
    var onizleme = el('planTopluOnizleme');
    var dugme = el('planTopluKaydet');
    var dosyaSatiri = el('planTopluDosya');
    if (!durum || !durum.analiz || !ozet || !onizleme) { return; }
    var a = durum.analiz;
    /* Toplu planda da etiket gerçek yazma modunu izler (bkz. personel toplu). */
    var topluYazmaModu = ISG.yetki && typeof ISG.yetki.yazmaModu === 'function'
      ? ISG.yetki.yazmaModu(durum.isyeriId) : '';
    var onayaGider = topluYazmaModu === 'talep' || topluYazmaModu === 'eksik';
    var ayiklanan = a.ozet.bolum + a.ozet.baslik + a.ozet.imza + a.ozet.ornek;

    if (dosyaSatiri) {
      var isyeri = ISG.isyeriBul(veri(), durum.isyeriId);
      dosyaSatiri.textContent = 'Dosya: ' + (durum.dosyaAdi || '—') +
        (isyeri ? ' · Kaydedileceği iş yeri: ' + isyeri.ad : '') +
        ' · Plan yılı: ' + (durum.yil || '—');
    }
    ozet.innerHTML =
      topluSayi('Dosya satırı', a.ozet.dosyaSatir, '') +
      topluSayi('Kaydedilecek', a.ozet.hazir, 'iyi') +
      topluSayi('Mükerrer', a.ozet.mukerrer, 'uyari') +
      topluSayi('Hatalı', a.ozet.hatali, a.ozet.hatali ? 'kotu' : '') +
      topluSayi('Başlık / imza', ayiklanan, '');

    var liste = ISG.planToplu.onizlemeSatirlari(a, 150);
    onizleme.innerHTML =
      (a.uyarilar.length ? '<p class="toplu-not">' + B.kacis(a.uyarilar.join(' ')) + '</p>' : '') +
      (liste.goruntulenecek.length ? liste.goruntulenecek.map(planTopluSatirHtml).join('') :
        '<p class="belge-bos">' + B.kacis(a.hata || 'Ön izlenecek satır yok.') + '</p>') +
      (liste.toplam > liste.goruntulenecek.length ?
        '<p class="toplu-not">' + B.sayi(liste.toplam - liste.goruntulenecek.length) +
        ' satır liste dışında kaldı; sayımlar tüm dosya için doğrudur.</p>' : '');

    if (dugme) {
      dugme.disabled = !!a.hata || a.ozet.hazir === 0;
      dugme.textContent = onayaGider ? 'Onaya gönder' : 'Kaydedilecekleri ekle';
    }
  }

  /* Kullanıcı onayı: plan kayıtları yalnızca burada depoya yazılır. */
  function planTopluKaydetIsle() {
    var durum = UI.planToplu;
    if (!durum || !durum.analiz) { return; }
    if (ISG.yetki && !ISG.yetki.izin('ekle', durum.isyeriId)) {
      uyariGoster('planTopluUyari', 'Bu iş yerine plan yükleme yetkiniz yok.');
      return;
    }
    if (durum.analiz.hata) {
      uyariGoster('planTopluUyari', durum.analiz.hata);
      return;
    }
    if (!durum.analiz.ozet.hazir) {
      uyariGoster('planTopluUyari',
        'Kaydedilecek faaliyet yok. Mükerrer ve hatalı satırları dosyada düzeltip yeniden yükleyin.');
      return;
    }
    var hedef = durum.isyeriId;
    var sonuc;
    try {
      sonuc = ISG.planToplu.uygula(durum.analiz, planTopluSecenekler(hedef, durum.yil));
    } catch (hata) {
      uyariGoster('planTopluUyari', hata.message || 'Plan kayıtları yazılamadı.');
      return;
    }
    pilotModulKayitlariniTetikle(ISG.bulut && ISG.bulut.pilot, 'planKaydet',
      sonuc.idler, 'planlar', 'Plan faaliyeti');
    uyariGoster('planTopluUyari', '');
    UI.planToplu = null;
    diyalogKapat(el('planTopluDiyalog'));
    /* Yüklenen plan hemen görünsün: kapsam ve yıl görünümü hedefe çevrilir. */
    if (sonuc.eklenen || sonuc.bekleyen) {
      UI.kapsam = hedef;
      UI.planYili = sonuc.yil ? String(sonuc.yil) : 'tumu';
      UI.planSecim = {};
    }
    B.bildir(planTopluSonucMetni(sonuc), sonuc.eklenen || sonuc.bekleyen ? 'basari' : 'uyari');
    ciz();
  }

  function planSablon() {
    try {
      ISG.planToplu.sablonIndir('Yillik-Calisma-Plani-Sablonu.xlsx');
      B.bildir('Plan şablonu (XLSX) indirildi. Doldurup "Excel\'den toplu yükle" ile aktarın.', 'basari');
    } catch (hata) {
      B.bildir(hata.message || 'Şablon oluşturulamadı.', 'hata');
    }
  }

  /* Görünen planları şablon biçiminde dışa aktarır: dosya doldurulup geri yüklenir. */
  function planExcel() {
    var hesap = veri();
    var yil = UI.planYili && UI.planYili !== 'tumu' ? Number(UI.planYili) : 0;
    var liste = ISG.kapsamda(hesap, UI.kapsam, 'planlar').filter(function (plan) {
      return !yil || ISG.planYil(plan) === yil;
    });
    if (!liste.length) {
      B.bildir('Dışa aktarılacak plan faaliyeti yok.', 'uyari');
      return;
    }
    try {
      ISG.planToplu.disaAktar(tarihliAd('yillik-calisma-plani', 'xlsx'), liste, { yil: yil });
    } catch (hata) {
      B.bildir(hata.message || 'Excel dosyası oluşturulamadı.', 'hata');
      return;
    }
    B.bildir(B.sayi(liste.length) + ' plan faaliyeti Excel olarak indirildi.', 'basari');
  }

  /* ---------- Yıllık çalışma planı: seçim ve toplu silme
     Silme iki kapsamda yapılır: tabloda seçilen faaliyetler ya da seçili işyerinin
     seçili yılındaki kayıtların tamamı. İşyeri filtresi ISG.depo.planTopluSil içinde
     ZORUNLUDUR; başka iş yerlerinin kayıtlarına hiçbir koşulda dokunulmaz. */

  function planSeciliIdler() {
    var secim = UI.planSecim || {};
    return Object.keys(secim).filter(function (id) { return !!secim[id]; });
  }

  function planSeciliPlanlar() {
    var secili = {};
    planSeciliIdler().forEach(function (id) { secili[String(id)] = true; });
    return (veri().planlar || []).filter(function (plan) { return secili[String(plan.id)]; });
  }

  /* Seçili kayıtlar işyeri bazında TEK yazımla silinir (rol onayı desteklenir). */
  function planKayitSil(kayitlar) {
    var gruplar = {};
    kayitlar.forEach(function (plan) {
      if (!plan || !plan.isyeriId) { return; }
      gruplar[plan.isyeriId] = gruplar[plan.isyeriId] || [];
      gruplar[plan.isyeriId].push(String(plan.id));
    });
    var silinen = 0, bekleyen = false, hata = '';
    Object.keys(gruplar).forEach(function (isyeriId) {
      try {
        var sonuc = ISG.depo.planTopluSil({ isyeriId: isyeriId, idler: gruplar[isyeriId] });
        if (sonuc && sonuc.bekliyor) { bekleyen = true; }
        else {
          silinen += (sonuc && sonuc.silinen) || 0;
          (sonuc && sonuc.idler || []).forEach(function (silinenId) {
            pilotPlanSilTetikle(silinenId);
          });
        }
      } catch (e) { hata = e.message; }
    });
    if (bekleyen) { return 'Silme talebi onay kuyruğuna gönderildi.'; }
    if (hata && !silinen) { throw new Error(hata); }
    return B.sayi(silinen) + ' plan faaliyeti silindi.';
  }

  /* Tablodaki onay kutuları: tek satır veya "Tümünü seç". */
  function planSecimDegisti(olay) {
    var kutu = olay.target;
    if (!kutu || !kutu.getAttribute) { return; }
    var tekId = kutu.getAttribute('data-plan-sec');
    var tumu = kutu.hasAttribute && kutu.hasAttribute('data-plan-sec-tumu');
    if (!tekId && !tumu) { return; }
    UI.planSecim = UI.planSecim || {};
    if (tekId) {
      if (kutu.checked) { UI.planSecim[tekId] = true; }
      else { delete UI.planSecim[tekId]; }
    } else {
      var gorunen = document.querySelectorAll('[data-plan-sec]');
      Array.prototype.forEach.call(gorunen, function (secenek) {
        var id = secenek.getAttribute('data-plan-sec');
        if (!id) { return; }
        if (kutu.checked) { UI.planSecim[id] = true; }
        else { delete UI.planSecim[id]; }
      });
    }
    ciz();
  }

  function planSilKapsamDeger() {
    var secilen = el('planSilKapsamSecilen');
    if (secilen && secilen.checked && !secilen.disabled) { return 'secilen'; }
    return 'yil';
  }

  function planSilHedefleri(durum, kapsam) {
    var kayitlar = (veri().planlar || []).filter(function (plan) {
      return plan.isyeriId === durum.isyeriId;
    });
    if (kapsam === 'secilen') {
      var secili = {};
      planSeciliIdler().forEach(function (id) { secili[String(id)] = true; });
      return kayitlar.filter(function (plan) { return secili[String(plan.id)]; });
    }
    var yil = Number(durum.yil) || 0;
    return kayitlar.filter(function (plan) { return ISG.planYil(plan) === yil; });
  }

  function planSilYilDoldur(alan, isyeriId, seciliYil) {
    if (!alan) { return; }
    var yillar = ISG.planYillari(veri(), isyeriId);
    if (!yillar.length) { yillar = [Number(seciliYil) || new Date().getFullYear()]; }
    if (Number(seciliYil) && yillar.indexOf(Number(seciliYil)) < 0) {
      yillar.push(Number(seciliYil));
      yillar.sort(function (a, b) { return b - a; });
    }
    alan.innerHTML = B.secenekler(yillar.map(function (yil) {
      return { deger: String(yil), metin: String(yil) };
    }), String(seciliYil || yillar[0]));
  }

  /* "Toplu sil" diyaloğu: işyeri + yıl ya da tablo seçimi, açık onay istenir. */
  function planTopluSilAc(isyeriId) {
    var adaylar = planTopluIsyerleri('sil');
    if (!adaylar.length) {
      B.bildir('Plan kaydı silmek için yetkiniz yok.', 'hata');
      return;
    }
    var hedef = planIsyeriBul(adaylar, isyeriId || UI.kapsam);
    var yillar = ISG.planYillari(veri(), hedef);
    var istenen = Number(UI.planYili) || 0;
    var yil = yillar.indexOf(istenen) > -1 ? istenen : (yillar[0] || new Date().getFullYear());
    UI.planSil = { isyeriId: hedef, yil: yil };
    var isyeriAlani = el('planSilIsyeri');
    if (isyeriAlani) {
      isyeriAlani.innerHTML = B.secenekler(adaylar.map(function (isyeri) {
        return { deger: isyeri.id, metin: isyeri.ad };
      }), hedef);
    }
    planSilYilDoldur(el('planSilYil'), hedef, yil);
    var onayKutusu = el('planSilOnay');
    if (onayKutusu) { onayKutusu.checked = false; }
    var secimVar = planSilHedefleri(UI.planSil, 'secilen').length > 0;
    var secilenRadyo = el('planSilKapsamSecilen');
    var yilRadyo = el('planSilKapsamYil');
    if (secilenRadyo) { secilenRadyo.disabled = !secimVar; secilenRadyo.checked = secimVar; }
    if (yilRadyo) { yilRadyo.checked = !secimVar; }
    uyariGoster('planSilUyari', '');
    planSilOzetGuncelle();
    diyalogAc(el('planTopluSilDiyalog'), el('planSilOnay'));
  }

  /* Sayımlar, kapsam ve onay düğmesi her değişiklikte tazelenir. */
  function planSilOzetGuncelle() {
    var durum = UI.planSil;
    var ozetKutu = el('planSilOzet');
    if (!durum || !ozetKutu) { return; }
    var hesap = veri();
    var isyeri = ISG.isyeriBul(hesap, durum.isyeriId);
    var kayitlar = (hesap.planlar || []).filter(function (plan) { return plan.isyeriId === durum.isyeriId; });
    var secimSayi = planSilHedefleri(durum, 'secilen').length;
    var yilSayi = planSilHedefleri(durum, 'yil').length;
    var secilenRadyo = el('planSilKapsamSecilen');
    if (secilenRadyo) {
      secilenRadyo.disabled = secimSayi === 0;
      if (secimSayi === 0 && secilenRadyo.checked) {
        var yilRadyo = el('planSilKapsamYil');
        if (yilRadyo) { yilRadyo.checked = true; }
      }
    }
    var sayiAlani = el('planSilSeciliSayi');
    if (sayiAlani) { sayiAlani.textContent = B.sayi(secimSayi); }
    var yilSayiAlani = el('planSilYilSayi');
    if (yilSayiAlani) { yilSayiAlani.textContent = B.sayi(yilSayi); }

    var kapsam = planSilKapsamDeger();
    var hedefler = planSilHedefleri(durum, kapsam);
    ozetKutu.textContent = (isyeri ? isyeri.ad : 'Seçili iş yeri') + ' iş yerinin ' +
      (kapsam === 'secilen' ? 'seçilen ' + B.sayi(secimSayi) + ' çalışma planı kaydını'
        : durum.yil + ' yılına ait ' + B.sayi(yilSayi) + ' çalışma planı kaydını') +
      ' silmek üzeresiniz. Bu işlem geri alınamaz. İş yerinde kalan: ' +
      B.sayi(kayitlar.length - hedefler.length) + ' kayıt.';
    var onay = el('planSilOnay');
    var dugme = el('planSilOnayla');
    if (dugme) { dugme.disabled = !(onay && onay.checked) || hedefler.length === 0; }
  }

  /* Silme diyaloğundaki işyeri / yıl seçimleri kapsamı baştan kurar. */
  function planSilAlanDegisti() {
    var durum = UI.planSil;
    if (!durum) { return; }
    var isyeriAlani = el('planSilIsyeri');
    var yilAlani = el('planSilYil');
    if (isyeriAlani && isyeriAlani.value && isyeriAlani.value !== durum.isyeriId) {
      durum.isyeriId = isyeriAlani.value;
      var yillar = ISG.planYillari(veri(), durum.isyeriId);
      durum.yil = yillar[0] || new Date().getFullYear();
      planSilYilDoldur(yilAlani, durum.isyeriId, durum.yil);
    }
    if (yilAlani && yilAlani.value) { durum.yil = Number(yilAlani.value) || durum.yil; }
    uyariGoster('planSilUyari', '');
    planSilOzetGuncelle();
  }

  /* Kullanıcı onayı: silme yalnızca burada ve seçili kapsamda yapılır. */
  function planTopluSilIsle() {
    var durum = UI.planSil;
    if (!durum) { return; }
    if (ISG.yetki && !ISG.yetki.izin('sil', durum.isyeriId)) {
      uyariGoster('planSilUyari', 'Bu iş yerinin plan kayıtlarını silme yetkiniz yok.');
      return;
    }
    var kapsam = planSilKapsamDeger();
    var hedefler = planSilHedefleri(durum, kapsam);
    if (!hedefler.length) {
      uyariGoster('planSilUyari', 'Silinecek kayıt bulunamadı. İş yerini ve yılı denetleyin.');
      return;
    }
    var onay = el('planSilOnay');
    if (!onay || !onay.checked) {
      uyariGoster('planSilUyari', 'Silmeyi onaylamanız gerekiyor.');
      return;
    }
    var mesaj;
    try {
      if (kapsam === 'secilen') {
        mesaj = planKayitSil(hedefler);
      } else {
        var sonuc = ISG.depo.planTopluSil({ isyeriId: durum.isyeriId, yil: Number(durum.yil) || 0 });
        if (sonuc && !sonuc.bekliyor) {
          (sonuc.idler || []).forEach(function (silinenId) {
            pilotPlanSilTetikle(silinenId);
          });
        }
        mesaj = sonuc && sonuc.bekliyor
          ? 'Silme talebi onay kuyruğuna gönderildi.'
          : B.sayi((sonuc && sonuc.silinen) || 0) + ' plan faaliyeti silindi · Kalan: ' +
            B.sayi((sonuc && sonuc.kalan) || 0) + ' kayıt.';
      }
    } catch (hata) {
      uyariGoster('planSilUyari', hata.message || 'Kayıtlar silinemedi.');
      return;
    }
    UI.planSil = null;
    UI.planSecim = {};
    diyalogKapat(el('planTopluSilDiyalog'));
    B.bildir(mesaj, 'basari');
    ciz();
  }






  /* ---------- Tıklama işlemleri ---------- */

  function isyeriSilOnay(id) {
    var isyeri = ISG.isyeriBul(veri(), id);
    if (!isyeri) { return; }
    /* Muayene kayıtları mevzuat gereği silinmez; sayıları onayda bildirilir.
       K-03=A: sağlık okuma kapısı kapalı rolde (Sistem Yöneticisi, OSGB
       Müdürü) arka plan sayımı YAPILMAZ; onay metni sayının kısıtlı olduğunu
       söyler. Ret kapısı ve denetim izi yetki.js/depo.js içinde AYNEN durur. */
    var saglikSayilabilir = saglikGorunumYetkili();
    var saglikSayi = saglikSayilabilir ? D.saglikTakipIsyeriSay(id) : 0;
    var saglikNot = saglikSayi ? ' ' + saglikSayi + ' sağlık (muayene) kaydı silinmez; personeli "silinmiş personel" olarak listelenmeye devam eder.'
      : (saglikSayilabilir ? '' : ' Sağlık (muayene) kayıtları silinmez; sayı bu rol için kısıtlıdır.');
    onayIste('İşyeri silinsin mi?', isyeri.ad + ' ve bağlı tüm personel, eğitim, belge, plan ve saha kayıtları silinecek.' + saglikNot, function () {
      D.isyeriSil(id);
      if (UI.kapsam === id) { UI.kapsam = ''; }
      B.bildir('İşyeri ve bağlı kayıtlar silindi.' + (saglikSayi ? ' ' + saglikSayi + ' sağlık kaydı korundu.' : ''), 'basari');
      ciz();
    }, 'İşyerini sil');
  }

  function personelSilOnay(id) {
    var kisi = veri().personel.filter(function (p) { return p.id === id; })[0];
    if (!kisi) { return; }
    /* K-03=A: sayım yalnız okuma kapısı açıkken çağrılır (bkz. isyeriSilOnay). */
    var saglikSayilabilir = saglikGorunumYetkili();
    var saglikSayi = saglikSayilabilir ? D.saglikTakipSay(id) : 0;
    var saglikNot = saglikSayi ? ' Bu kişiye ait ' + saglikSayi + ' sağlık (muayene) kaydı silinmez, "silinmiş personel" olarak saklanır.'
      : (saglikSayilabilir ? '' : ' Bu kişiye ait sağlık (muayene) kayıtları silinmez; sayı bu rol için kısıtlıdır.');
    onayIste('Personel silinsin mi?', kisi.adSoyad + ' ve bu kişiye bağlı eğitim kayıtları silinecek.' + saglikNot, function () {
      D.personelSil(id);
      pilotPersonelSilTetikle(id);
      B.bildir('Personel kaydı silindi.' + (saglikSayi ? ' ' + saglikSayi + ' sağlık kaydı korundu.' : ''), 'basari');
      ciz();
    });
  }

  function dosyaSilOnay(id) {
    var dosya = veri().dosyalar.filter(function (d) { return d.id === id; })[0];
    if (!dosya) { return; }
    onayIste('Kontrol maddesi silinsin mi?', dosya.madde + ' kaydı silinecek.', function () {
      D.dosyaSil(id);
      pilotDosyaSilTetikle(id);
      B.bildir('Kontrol maddesi silindi.', 'basari');
      ciz();
    });
  }

  function tiklamaIslemi(olay) {
    var kapat = olay.target.closest('[data-kapat]');
    if (kapat) {
      var kapanan = kapat.closest('dialog');
      /* Ön izleme yarıda bırakılıp kapatılırsa yarım analiz bellekte tutulmaz;
         kullanıcı düğüme bir daha basınca taze dosya ister. */
      if (kapanan && kapanan.id === 'personelTopluDiyalog') { UI.personelToplu = null; }
      if (kapanan && kapanan.id === 'planTopluDiyalog') { UI.planToplu = null; }
      if (kapanan && kapanan.id === 'planTopluSilDiyalog') { UI.planSil = null; }
      if (kapanan && kapanan.id === 'saglikTopluDiyalog') { UI.saglikToplu = null; }
      /* FAZ-4.4: kapatılan düzenleme diyaloğunun hedefi bellekte tutulmaz. */
      if (kapanan && kapanan.id === 'uyeDuzenleDiyalog') { UI.pilotEkipDuzenle = null; }
      /* FAZ-4.5: kapatılan parola diyaloğunun hedefi ve yazılmış geçici
         parola bellekte bırakılmaz. ESC ile kapanma `close` olayında ayrıca
         ele alınır (`uyeSifreDiyalogDurumunuTemizle`). */
      if (kapanan && kapanan.id === 'uyeSifreDiyalog') {
        uyeSifreDiyalogDurumunuTemizle();
      }
      /* B3: onay sorusu "Vazgeç" ile kapatılırsa bekletilen yıkıcı eylem
         DÜŞÜRÜLÜR. Aksi hâlâ yarım kalan onay (arşivleme, kalıcı silme, rol
         değişikliği) bellekte kalır ve sonraki bir onay sorusunda yanlışlıkla
         çalışabilirdi. */
      if (kapanan && kapanan.id === 'onayDiyalog') { bekleyenOnay = null; }
      diyalogKapat(kapanan);
      return;
    }

    var sayfaGit = olay.target.closest('[data-sayfa-git]');
    if (sayfaGit) {
      var gitAdet = Number(sayfaGit.getAttribute('data-sayfa-git')) || 1;
      var anahtarKap = sayfaGit.closest('[data-sayfa-anahtar]');
      if (anahtarKap) { UI[anahtarKap.getAttribute('data-sayfa-anahtar')] = gitAdet; }
      else if (aktifSayfa() === 'saglik') { UI.saglikSayfa = gitAdet; }
      else { UI.dosyaSayfa = gitAdet; }
      ciz();
      return;
    }

    var menuOge = olay.target.closest('.menu-oge[data-sayfa]');
    if (menuOge) {
      git(menuOge.getAttribute('data-sayfa'));
      if (global.innerWidth <= 1024) { kenariKapat(); }
      return;
    }

    var dugme = olay.target.closest('[data-islem]');
    if (!dugme) { return; }
    var islem = dugme.getAttribute('data-islem');
    var id = dugme.getAttribute('data-id') || '';
    var isyeriId = dugme.getAttribute('data-isyeri') || '';
    var kapsam = dugme.getAttribute('data-kapsam');

    switch (islem) {
      case 'menu-ac':
        kenariAc();
        break;
      case 'menu-katla':
        menuDurumu(document.body.classList.contains('menu-kapali'));
        break;
      case 'yenile':
        ciz();
        B.bildir('Görünüm yenilendi.', 'basari');
        break;
      case 'bulut-ayar':
        bulutAc();
        break;

      /* FAZ-1: OSGB bağlamı ("Tüm OSGB'ler"e dönüş düğmesi). Seçim yalnız
         bellek içi bağlamı değiştirir; yetki kararı üretmez. */
      case 'osgb-kapsam-temizle':
        osgbBaglamDegistir('');
        break;

      /* Oturum */
      case 'oturum-kapat':
        onayIste('Oturum kapatılsın mı?', 'Bu cihazdaki oturum sonlandırılacak. Devam etmek için yeniden giriş yapmanız gerekir.', function () {
          /* FAZ-4.4: oturum kapanırken açık düzenleme hedefi (bellekteki
             `user_id`) ve ekip listesi bırakılmaz. */
          UI.pilotEkipDuzenle = null;
          UI.pilotEkipSifre = null;
          UI.pilotEkip = [];
          UI.pilotEkipYuklendi = false;
          UI.pilotEkipOsgb = '';
          if (ISG.giris && typeof ISG.giris.cikis === 'function') { ISG.giris.cikis(); return; }
          if (ISG.yetki) { ISG.yetki.oturumKapat(); }
          try { global.location.reload(); } catch (hata) { /* yok say */ }
        }, 'Oturumu kapat');
        break;
      case 'oturum-ac':
        if (ISG.giris && typeof ISG.giris.goster === 'function') { ISG.giris.goster(); }
        break;

      /* Onay kuyruğu */
      case 'talep-onayla':
        onayIste('Talep onaylansın mı?', 'Onaylanan değişiklik kayda hemen uygulanır. Bu işlem geri alınamaz.', function () {
          try {
            var sonuc = ISG.yetki.talepOnayla(id, 'Onaylandı');
            /* Onay gerçekten kuyruktan düştü mü ve kayıt hangi kimliğe yazıldı:
               çoklu kayıt karışıklığını ayırmak için kullanıcıya bildirilir. */
            var kalan = ISG.depo.talepBekleyenSayisi ? ISG.depo.talepBekleyenSayisi() : 0;
            B.bildir('Talep onaylandı ve kayda uygulandı.' +
              (sonuc && sonuc.id ? ' Kayıt kimliği: ' + sonuc.id + '.' : '') +
              ' Bekleyen talep: ' + kalan + '.', 'basari');
            /* Kayıt talepten sonra değişmişse onay engellenmez; ancak yönetici
               üzerine yazdığı değişikliği mutlaka görmeli — uyarı ayrı satırda,
               karar notuna ve denetim kaydına da işlenmiş olarak gösterilir. */
            if (sonuc && sonuc.uyari) { B.bildir(sonuc.uyari, 'uyari'); }
          } catch (hata) {
            B.bildir(hata.message, 'hata');
          }
          ciz();
        }, 'Onayla');
        break;
      case 'talep-reddet':
        onayIste('Talep reddedilsin mi?', 'Talep reddedildiğinde kayıt değişmez; talep sahibi durumu onay kuyruğunda görür.', function () {
          var notAlani = dugme.closest('.onay-satir') ?
            dugme.closest('.onay-satir').querySelector('[data-talep-not]') : null;
          var gerekce = (notAlani && notAlani.value ? String(notAlani.value).trim() : '') || 'Ret gerekçesi yazılmadı';
          try {
            ISG.yetki.talepReddet(id, gerekce);
            B.bildir('Talep reddedildi ve kayıt değiştirilmedi.', 'basari');
          } catch (hata) {
            B.bildir(hata.message, 'hata');
          }
          ciz();
        }, 'Reddet');
        break;
      /* Genel bakış */
      case 'panel-sekme':
        UI.panelSekme = dugme.getAttribute('data-sekme');
        ciz();
        break;
      case 'panel-filtre':
        UI.panelSekme = dugme.getAttribute('data-filtre');
        if (aktifSayfa() !== 'panel') { git('panel'); } else { ciz(); }
        break;
      case 'gorev-ac': {
        var hedef = dugme.getAttribute('data-hedef');
        if (hedef === 'dosyalar') {
          var dosya = veri().dosyalar.filter(function (d) { return d.id === id; })[0];
          if (dosya) { UI.kapsam = dosya.isyeriId; git('dosyalar'); dosyaAc(dosya.id); break; }
        }
        if (hedef === 'personel') {
          var kisi = veri().personel.filter(function (p) { return p.id === id; })[0];
          if (kisi) { UI.kapsam = kisi.isyeriId; UI.acikPersonel = kisi.id; git('personel'); break; }
        }
        if (hedef) { git(hedef); }
        break;
      }

      /* İşyerleri */
      case 'isyerleric-csv':
      case 'isyerleri-csv':
        csvIsyerleri();
        break;
      case 'isyeri-yeni':
        /* FAZ-3.8: işyeri ekleme/düzenleme izni tek karar noktasından sorulur
           (yetki.js). Düğme gizli olsa da doğrudan tetikleme diyalog açmaz. */
        if (!ISG.yetki.izin('isyeriKaydet')) {
          B.bildir('İşyeri ekleme yetkiniz yok.', 'hata');
          break;
        }
        isyeriAc('');
        break;
      case 'isyeri-duzenle':
        if (!ISG.yetki.izin('isyeriKaydet', id)) {
          B.bildir('Bu işyerini düzenleme yetkiniz yok.', 'hata');
          break;
        }
        isyeriAc(id);
        break;
      case 'isyeri-sil':
        /* İşyeri silme yalnızca yöneticilere açıktır (OSGB Müdürü silemez). */
        if (!ISG.yetki.izin('isyeriSil', id)) {
          B.bildir('İşyeri silme yetkisi yalnızca yöneticilere açıktır.', 'hata');
          break;
        }
        isyeriSilOnay(id);
        break;
      case 'isyeri-dosya':
        UI.kapsam = id;
        git('dosyalar');
        break;
      case 'kurum-duzenle':
        if (!ISG.yetki.izin('ayarKaydet')) {
          B.bildir('Kurum ayarlarını değiştirme yetkiniz yok.', 'hata');
          break;
        }
        kurumAc();
        break;
      case 'kurum-sil':
        if (!ISG.yetki.izin('sifirla')) {
          B.bildir('Tüm verileri silme yetkisi yalnızca sistem geneli yöneticiye açıktır.', 'hata');
          break;
        }
        /* FAZ-1: OSGB bağlamı açıkken tüm verileri silme kilitlidir (ikinci
           kilit depo katmanındadır: `yetki.js: sifirlaDenetle`). Kullanıcıya
           neden yapılamadığı söylenir; sessiz engelleme yok. */
        if (ISG.yetki.osgbKapsam && ISG.yetki.osgbKapsam()) {
          B.bildir('Bir OSGB bağlamı seçiliyken bu işlem yapılamaz. Önce "Tüm OSGB\'ler" bağlamına dönün.', 'hata');
          break;
        }
        onayIste('Tüm veriler silinsin mi?',
          'Kurum adı ve tüm kayıtlar silinecek; site boş olarak başlayacak. Kullanıcı hesapları korunur. ' +
          'Bu işlem geri alınamaz. Gerekirse verileri ayrı bir cihazdan yedek dosyasıyla geri yükleyebilirsiniz.',
          function () {
            D.sifirla();
            UI.kapsam = '';
            girisSonrasi();
            B.bildir('Tüm veriler silindi; site boş başladı.', 'basari');
            ciz();
          }, 'Verileri sil');
        break;

      /* Sistem yönetimi — kurum (OSGB) kayıtları.
         Kayıt oluşturma/güncelleme/silme mevcut depo katmanından geçer; bu
         eylemler yalnızca formu ve odak durumunu yönetir. Yetki denetimi
         depo sarmalayıcısında (yalnızca `yonetir` rolleri) yapılır. */
      case 'sistem-kurum-yeni':
        UI.sistemKurumId = '';
        ciz();
        var yeniKurumKutu = el('sistemKurumAd');
        if (yeniKurumKutu) { yeniKurumKutu.focus(); }
        break;
      case 'sistem-kurum-duzenle':
        UI.sistemKurumId = id;
        ciz();
        var duzenlenenKurumKutu = el('sistemKurumAd');
        if (duzenlenenKurumKutu) { duzenlenenKurumKutu.focus(); }
        break;
      case 'sistem-kurum-kaydet': {
        var kurumAdKutusu = el('sistemKurumAd');
        var yeniKurumAdi = kurumAdKutusu ? String(kurumAdKutusu.value || '').trim() : '';
        if (!yeniKurumAdi) {
          B.bildir('Kurum adı zorunlu.', 'hata');
          break;
        }
        var mevcutKurum = (D.al().kurumlar || []).filter(function (kurum) {
          return kurum.id === UI.sistemKurumId;
        })[0];
        try {
          D.kurumKaydet(mevcutKurum
            ? Object.assign({}, mevcutKurum, { ad: yeniKurumAdi })
            : { ad: yeniKurumAdi });
          B.bildir(mevcutKurum ? 'Kurum güncellendi.' : 'Kurum oluşturuldu.', 'basari');
          UI.sistemKurumId = '';
          hesapBulutaGonder(mevcutKurum ? 'Kurum güncellemesi' : 'Yeni kurum');
          ciz();
        } catch (hata) {
          B.bildir(hata.message, 'hata');
        }
        break;
      }
      case 'sistem-kurum-sil': {
        var silinecekKurum = (D.al().kurumlar || []).filter(function (kurum) {
          return kurum.id === id;
        })[0];
        if (!silinecekKurum) { break; }
        onayIste(silinecekKurum.ad + ' kurumu silinsin mi?',
          'İşyeri ve kullanıcı kayıtları silinmez; yalnızca bu kuruma bağlı kayıtların kurum bağı boşaltılır.',
          function () {
            try {
              D.kurumSil(id);
              B.bildir('Kurum silindi; işyeri ve kullanıcı bağları boşaltıldı.', 'basari');
              if (UI.sistemKurumId === id) { UI.sistemKurumId = ''; }
              hesapBulutaGonder('Kurum silme');
              ciz();
            } catch (hata) {
              B.bildir(hata.message, 'hata');
            }
          }, 'Kurumu sil');
        break;
      }

      /* Sistem yönetimi — kullanıcı ve işyeri ayrıntısı. Ayrıntı paneli aynı
         ekranda açılır; yeni bir yetki yolu kurmaz, mevcut kayıtları okur. */
      case 'sistem-kullanici-detay': {
        UI.sistemKullaniciId = (UI.sistemKullaniciId === id) ? '' : id;
        ciz();
        break;
      }
      case 'sistem-isyeri-detay': {
        UI.sistemIsyeriId = (UI.sistemIsyeriId === id) ? '' : id;
        ciz();
        break;
      }

      /* Personel */
      case 'personel-yeni':
        personelAc('', isyeriId);
        break;
      case 'personel-duzenle':
        personelAc(id);
        break;
      case 'personel-sil':
        personelSilOnay(id);
        break;
      case 'saglik-sekme':
        UI.saglikSekme = dugme.getAttribute('data-sekme');
        UI.saglikSayfa = 1;
        ciz();
        break;
      case 'saglik-liste-sekme':
        UI.saglikListeSekmesi = Number(dugme.getAttribute('data-sekme')) || 0;
        ciz();
        break;
      /* Çalışma kitabı özetinden işyeri seçimi: kitap yalnızca tek işyeri
         görünümünde açılır; seçim, işyerine bağlı ekran durumunu temizler. */
      case 'saglik-kitap-isyeri':
        if (id && ISG.yetki.kapsamda(id)) {
          UI.kapsam = id;
          kapsamDurumunuTemizle();
          UI.saglikListeSekmesi = 0;
          UI.saglikKitapArama = '';
          UI.saglikKitapSayfa = 1;
          ciz(true);
        }
        break;
      case 'saglik-kitap-eski-sil':
        onayIste('Eski çalışma kitabı silinsin mi?',
          'İşyerine bağlanmamış eski kitap kaydı silinecek. Satırlar zaten görüntülenmiyor; ' +
          'silmeden önce gerekiyorsa ilgili işyeri için Excel dosyasını yeniden yükleyin.',
          function () {
            ISG.depo.saglikCalismaKitabiEskiTemizle();
            B.bildir('İşyerine bağlanmamış eski çalışma kitabı silindi.', 'basari');
            ciz();
          });
        break;
      /* P0 (K-03): erişim talebi akışı servis/depo katmanında yetki denetimi
         yapar. Düğme sistem yöneticisine sunulmaz; yine de doğrudan bir
         tetikleme olursa hata kullanıcıya bildirilir, ekran bozulmaz. */
      case 'saglik-erisim-talep':
        try {
          ISG.saglikTakip.erisimTalepEt();
          B.bildir('Erişim talebi kaydedildi. Yönetici aynı cihazdaki sağlık bölümünde değerlendirebilir.', 'basari');
          ciz();
        } catch (hata) { B.bildir(hata.message || 'Erişim talebi oluşturulamadı.', 'hata'); }
        break;
      case 'saglik-erisim-onay':
        try {
          ISG.saglikTakip.erisimKarar(id, true);
          B.bildir('Sağlık verisi erişimi onaylandı.', 'basari');
          ciz();
        } catch (hata) { B.bildir(hata.message || 'Erişim kararı verilemedi.', 'hata'); }
        break;
      case 'saglik-erisim-ret':
        try {
          ISG.saglikTakip.erisimKarar(id, false);
          B.bildir('Erişim talebi reddedildi.', 'bilgi');
          ciz();
        } catch (hata) { B.bildir(hata.message || 'Erişim kararı verilemedi.', 'hata'); }
        break;
      case 'saglik-xlsx-yukle':
        if (el('saglikXlsxGirdi')) { el('saglikXlsxGirdi').click(); }
        break;
      case 'saglik-ice-aktar':
        if (el('saglikKayitGirdi')) { el('saglikKayitGirdi').click(); }
        break;
      case 'saglik-sablon':
        saglikSablon();
        break;
      case 'saglik-disa-aktar':
        saglikExcel();
        break;
      case 'saglik-yeni':
        UI.saglikFormuAc = true;
        UI.saglikKisi = '';
        UI.duzenleSaglik = '';
        UI.acikSaglik = '';
        ciz();
        break;
      case 'saglik-kisi-ekle':
        UI.saglikKisi = id;
        UI.saglikFormuAc = true;
        UI.duzenleSaglik = '';
        ciz();
        break;
      case 'saglik-kisi-gecmis':
        UI.acikSaglikKisi = UI.acikSaglikKisi === id ? '' : id;
        ciz();
        break;
      case 'saglik-kisi-sil': {
        if (confirm('Bu sağlık kaydı silinsin mi? Kişinin diğer muayene kayıtları korunur.')) {
          ISG.saglikTakip.sil(id);
          UI.acikSaglikKisi = '';
          UI.acikSaglik = '';
          UI.duzenleSaglik = '';
          ciz();
        }
        break;
      }
      case 'saglik-duzenle': {
        /* K-1: karar TEK kaynaktan (`saglikKarar`) ve HEDEFLİ sorulur; eski
           `rolTanimi(rol).yonetir` rol kontrolü kaldırıldı. Kural,
           `sayfalar.js` `saglikKayitIzinleri` (buton görünürlüğü) ile
           birebir aynıdır: hedef işyeri kayıttan, işyeri boşsa personelden
           çözülür. Böylece nitelikli hekim düzenleyebilir, niteliksiz
           yönetici düzenleyemez. */
        var duzenleKaydi = null;
        try {
          duzenleKaydi = ISG.saglikTakip.listele('', '').filter(function (k) { return k.id === id; })[0] || null;
        } catch (hata) { duzenleKaydi = null; }
        var duzenleHedefi = '';
        if (duzenleKaydi) {
          duzenleHedefi = String(duzenleKaydi.isyeriId || '');
          if (!duzenleHedefi && duzenleKaydi.personelId) {
            var duzenleKisi = (D.al().personel || []).filter(function (p) {
              return p && p.id === duzenleKaydi.personelId;
            })[0];
            duzenleHedefi = String((duzenleKisi && duzenleKisi.isyeriId) || '');
          }
        }
        if (!duzenleKaydi || !ISG.yetki.saglikKarar('duzenle', duzenleHedefi)) {
          ISG.yetki.saglikDenetim('Yetkisiz sağlık kaydı düzenleme denemesi reddedildi', duzenleHedefi);
          B.bildir('Bu sağlık kaydını düzenleme yetkiniz yok. Sağlık kaydını geçerli belgeli işyeri hekimi ya da görevlendirilmiş İSG uzmanı düzenleyebilir.', 'hata');
          break;
        }
        UI.acikSaglik = id; UI.duzenleSaglik = id; UI.saglikFormuAc = true; UI.saglikKisi = ''; ciz();
        break;
      }
      case 'saglik-kapat': {
        UI.acikSaglik = UI.acikSaglik === id ? '' : id;
        ciz();
        break;
      }
      case 'saglik-vazgec': {
        UI.duzenleSaglik = '';
        UI.acikSaglik = '';
        UI.saglikFormuAc = false;
        UI.saglikKisi = '';
        ciz();
        break;
      }
      case 'saglik-sil': {
        if (confirm('Bu sağlık kaydını silmek istediğinize emin misiniz?')) {
          ISG.saglikTakip.sil(id);
          UI.acikSaglik = '';
          UI.duzenleSaglik = '';
          UI.saglikFormuAc = false;
          UI.saglikKisi = '';
          ciz();
        }
        break;
      }
      case 'personel-detay':
        UI.acikPersonel = UI.acikPersonel === id ? '' : id;
        ciz();
        break;
      case 'personel-liste':
        UI.personelListeKapali = UI.personelListeKapali === id ? '' : id;
        ciz();
        break;
      case 'personel-temizle': {
        var iy = ISG.isyeriBul(veri(), id);
        /* K-03=A: sayım yalnız okuma kapısı açıkken çağrılır. */
        var saglikSayilabilir = saglikGorunumYetkili();
        var saglikKorunan = saglikSayilabilir ? D.saglikTakipIsyeriSay(id) : 0;
        onayIste('Personel listesi temizlensin mi?',
          (iy ? iy.ad : 'Seçili işyeri') + ' için tüm personel ve bağlı eğitim kayıtları silinecek.' +
          (saglikKorunan ? ' ' + saglikKorunan + ' sağlık (muayene) kaydı silinmez, "silinmiş personel" olarak saklanır.'
            : (saglikSayilabilir ? '' : ' Sağlık (muayene) kayıtları silinmez; sayı bu rol için kısıtlıdır.')),
          function () {
            var silinenPersonelIdler = (veri().personel || []).filter(function (p) {
              return p && p.isyeriId === id;
            }).map(function (p) { return p.id; });
            var sayi = D.personelTemizle(id);
            silinenPersonelIdler.forEach(function (pid) { pilotPersonelSilTetikle(pid); });
            B.bildir(sayi + ' personel kaydı silindi.' + (saglikKorunan ? ' ' + saglikKorunan + ' sağlık kaydı korundu.' : ''), 'basari');
            ciz();
          }, 'Listeyi temizle');
        break;
      }
      case 'personel-csv':
        personelExcel(false);
        break;
      case 'personel-sablon':
        personelExcel(true);
        break;
      case 'personel-toplu-aktar':
      case 'personel-ice-aktar': {
        /* Hedef işyeri düğmenin data-isyeri değerinden, yoksa seçimden gelir. */
        UI.personelTopluHedef = isyeriId || UI.kapsam || '';
        var dosyaGirdi = el('personelDosya');
        if (dosyaGirdi) { dosyaGirdi.click(); }
        break;
      }
      case 'egitim-yeni':
        egitimAc('', dugme.getAttribute('data-personel') || '');
        break;
      case 'egitim-listesi':
        UI.kapsam = id;
        git('personel');
        break;
      default:
        tiklamaIslemiEk(islem, id, isyeriId, dugme);
        break;
    }
  }

  function tiklamaIslemiEk(islem, id, isyeriId, dugme) {
    switch (islem) {
      /* Dosya kontrolleri */
      case 'dosya-csv':
        csvDosyalar();
        break;
      case 'dosya-liste-geri-al':
        listeGeriAlAc(isyeriId);
        break;

      case 'dosya-liste':
        listeAc(isyeriId);
        break;
      case 'dosya-yeni':
        dosyaAc('', isyeriId);
        break;
      case 'dosya-duzenle':
        dosyaAc(id);
        break;
      case 'dosya-sil':
        dosyaSilOnay(id);
        break;
      case 'belge-sec': {
        var belgeGirdi = el('dosyaBelgeGirdi');
        if (belgeGirdi) { belgeGirdi.click(); }
        break;
      }
      case 'belge-indir':
        belgeIndir(id);
        break;
      case 'ek-goruntule':
        ekGoruntule(id);
        break;
      case 'ek-sec': {
        var ekGirdi = el(dugme.getAttribute('data-hedef') || '');
        if (ekGirdi) { ekGirdi.click(); }
        break;
      }
      case 'belge-sil':
        belgeKaldir(id);
        break;
      case 'dosya-dof': {
        var dosya = veri().dosyalar.filter(function (d) { return d.id === id; })[0];
        if (!dosya) { return; }
        onayIste('DÖF kaydı oluşturulsun mu?',
          '"' + dosya.madde + '" için saha tespiti oluşturulacak ve saha takibine eklenecek.',
          function () {
            D.tespitKaydet({
              isyeriId: dosya.isyeriId,
              tespit: 'DÖF: ' + dosya.madde,
              konum: dosya.bolum,
              sorumlu: dosya.sorumlu || '',
              oncelik: dosya.durum === 'eksik' ? 'yuksek' : 'orta',
              tur: 'Eksiklik',
              termin: B.bugunIso(),
              durum: 'acik',
              not: dosya.aciklama || 'Dosya kontrolünden oluşturuldu.'
            });
            B.bildir('DÖF kaydı saha takibine eklendi.', 'basari');
            git('saha');
          }, 'DÖF oluştur');
        break;
      }
      case 'dosya-sekme':
        UI.dosyaSekme = dugme.getAttribute('data-sekme');
        UI.dosyaSayfa = 1;
        ciz();
        break;
      case 'dosya-tarih-filtre':
        UI.dosyaTarih = dugme.getAttribute('data-filtre') || '';
        UI.dosyaSayfa = 1;
        ciz();
        break;

      /* Çalışma planı */
      case 'plan-csv':
        csvPlan();
        break;
      case 'plan-sablon':
        planSablon();
        break;
      case 'plan-excel':
        planExcel();
        break;
      case 'plan-toplu-yukle': {
        /* Hedef işyeri düğmenin data-isyeri değerinden, yoksa seçimden gelir. */
        UI.planTopluHedef = isyeriId || UI.kapsam || '';
        var planDosyaGirdi = el('planDosyaGirdi');
        if (planDosyaGirdi) { planDosyaGirdi.click(); }
        break;
      }
      case 'plan-toplu-sil':
        planTopluSilAc(isyeriId || UI.kapsam || '');
        break;
      case 'plan-sec-sil': {
        var seciliPlanlar = planSeciliPlanlar();
        if (!seciliPlanlar.length) { B.bildir('Önce silinecek faaliyetleri seçin.', 'uyari'); break; }
        onayIste('Seçilen plan faaliyetleri silinsin mi?',
          B.sayi(seciliPlanlar.length) + ' kayıt kalıcı olarak silinecek.', function () {
            var mesaj;
            try { mesaj = planKayitSil(seciliPlanlar); }
            catch (hata) { B.bildir(hata.message || 'Kayıtlar silinemedi.', 'hata'); return; }
            UI.planSecim = {};
            B.bildir(mesaj, 'basari');
            ciz();
          }, 'Seçilenleri sil');
        break;
      }
      case 'plan-hazir':
        planHazirAc(isyeriId || UI.kapsam || '');
        break;
      case 'plan-yeni':
        planAc('', isyeriId);
        break;
      case 'plan-duzenle':
        planAc(id);
        break;
      case 'plan-sil':
        onayIste('Plan faaliyeti silinsin mi?', 'Seçili plan kalemi silinecek.', function () {
          D.planSil(id);
          pilotPlanSilTetikle(id);
          B.bildir('Plan faaliyeti silindi.', 'basari');
          ciz();
        });
        break;
      case 'plan-tamamla':
        D.planDurumDegistir(id, 'tamamlandi');
        pilotPlanDurumTetikle(id);
        B.bildir('Faaliyet tamamlandı olarak işaretlendi.', 'basari');
        ciz();
        break;
      case 'plan-tamamlanmadi':
        D.planDurumDegistir(id, 'tamamlanmadi');
        pilotPlanDurumTetikle(id);
        B.bildir('Faaliyet tamamlanmadı olarak işaretlendi.', 'uyari');
        ciz();
        break;
      /* Satır içi "Diğer durumlar" menüsü: dokuz durumdan biri seçilir. */
      case 'plan-durum-ata': {
        var yeniDurum = String(dugme.getAttribute('data-durum') || '');
        var durumTanim = ISG.PLAN_DURUMLARI[yeniDurum];
        if (!durumTanim || !durumTanim.secilebilir) { break; }
        D.planDurumDegistir(id, yeniDurum);
        pilotPlanDurumTetikle(id);
        B.bildir('Durum güncellendi: ' + durumTanim.ad,
          durumTanim.sinif === 'iyi' ? 'basari' : (durumTanim.sinif === 'tehlike' ? 'uyari' : 'basari'));
        ciz();
        break;
      }
      case 'plan-geri-al':
        D.planDurumDegistir(id, 'yapilacak');
        pilotPlanDurumTetikle(id);
        B.bildir('Faaliyet yeniden takvime alındı (Yapılacak).', 'basari');
        ciz();
        break;
      case 'plan-filtre':
        UI.panelSekme = dugme.getAttribute('data-filtre');
        git('panel');
        break;
      /* Plan durumu kartı: listeyi yerinde süzer (panele sıçramaz); aynı karta
         ikinci tıklama filtreyi kaldırır. "Bugün" durum değil takvim kısayolu. */
      case 'plan-durum-filtre': {
        var planDurumFiltre = String(dugme.getAttribute('data-filtre') || '');
        UI.planDurum = (UI.planDurum === planDurumFiltre) ? '' : planDurumFiltre;
        ciz();
        break;
      }

      /* Saha ve DÖF */
      case 'saha-csv':
        csvSaha();
        break;
      case 'tespit-yeni':
        tespitAc('', isyeriId);
        break;
      case 'tespit-duzenle':
        tespitAc(id);
        break;
      case 'tespit-sil':
        onayIste('Saha tespiti silinsin mi?', 'Tespit ve bağlı DÖF kaydı silinecek.', function () {
          D.tespitSil(id);
          B.bildir('Saha tespiti silindi.', 'basari');
          ciz();
        });
        break;
      case 'tespit-kapat':
        D.tespitDurumDegistir(id, 'kapali');
        B.bildir('Tespit kapatıldı.', 'basari');
        ciz();
        break;
      case 'tespit-dogrula':
        D.tespitDurumDegistir(id, 'dogrulama');
        B.bildir('Tespit doğrulama bekliyor olarak işaretlendi.', 'basari');
        ciz();
        break;
      case 'saha-filtre':
        UI.sahaDurum = dugme.getAttribute('data-filtre') || '';
        ciz();
        break;
      case 'kaza-yeni':
        kazaAc('', isyeriId || UI.kapsam, dugme.getAttribute('data-tur') || 'isKazasi');
        break;
      case 'kaza-duzenle':
        kazaAc(id);
        break;
      case 'kaza-csv':
        csvKaza();
        break;
      case 'olay-kapat': {
        var olay = veri().olaylar.filter(function (o) { return o.id === id; })[0];
        if (!olay) { return; }
        var kazaKaydi = ISG.kazaKaydi(olay);
        var kayitAdi = ISG.kazaKaydiAdi(olay);
        olay.durum = olay.durum === 'kapali' ? 'acik' : 'kapali';
        D.olayKaydet(olay);
        B.bildir(kazaKaydi
          ? (olay.durum === 'kapali' ? kayitAdi + ' kaydı kapatıldı.' : kayitAdi + ' kaydı yeniden açıldı.')
          : 'Olay durumu güncellendi.', 'basari');
        ciz();
        break;
      }
      case 'olay-sil': {
        var silinecek = veri().olaylar.filter(function (o) { return o.id === id; })[0];
        var kazaMi = ISG.kazaKaydi(silinecek);
        var silinenAd = ISG.kazaKaydiAdi(silinecek);
        var detay = silinecek && silinecek.tur === 'meslekHastaligi'
          ? 'Kayıt ve tanı bilgileri silinecek.' : 'Kaza kaydı ve yaralanma bilgileri silinecek.';
        onayIste(kazaMi ? silinenAd + ' kaydı silinsin mi?' : 'Olay bildirimi silinsin mi?',
          kazaMi ? detay : 'Bildirim kaydı silinecek.', function () {
            D.olaySil(id);
            B.bildir(kazaMi ? silinenAd + ' kaydı silindi.' : 'Olay bildirimi silindi.', 'basari');
            ciz();
          });
        break;
      }

      /* Rapor / risk / acil */
      case 'rapor-csv':
      case 'rapor-ozet-csv':
        csvRapor();
        break;
      case 'risk-csv':
        csvRisk();
        break;
      case 'risk-ekip':
        riskEkipAc(id);
        break;
      /* `yenile` yalnız görünümü yeniden çizer; ekip listesi buluttan
         okunduğu için ayrı işlem gerekir (hata sonrası elde tek `Yenile`
         yolu; `zorla=true` süren isteği beklemeden yeni GET atar). */
      case 'ekip-yenile':
        pilotEkipListesiYenile(true);
        break;
      case 'ekip-uye':
        ekipUyeAc(dugme.getAttribute('data-kaynak') || 'risk', isyeriId, dugme.getAttribute('data-rol') || '',
          dugme.getAttribute('data-uye') || '');
        break;
      case 'ekip-uye-duzenle':
        ekipUyeAc(dugme.getAttribute('data-kaynak') || 'risk', isyeriId, dugme.getAttribute('data-rol') || '',
          dugme.getAttribute('data-uye') || '');
        break;
      case 'ekip-uye-sil':
        ekipUyeSilOnay(dugme.getAttribute('data-kaynak') || 'risk', isyeriId, dugme.getAttribute('data-rol') || '',
          { id: dugme.getAttribute('data-uye') || '', ad: dugme.getAttribute('data-uye-ad') || '' });
        break;
      case 'acil-csv':
        csvAcil();
        break;
      case 'acil-plan':
        acilPlanAc(id);
        break;

      /* Kullanıcılar ve yetkiler */
      case 'kullanici-yeni':
        kullaniciAc('');
        break;
      /* FAZ-4.1: pilot OSGB ekip üyesi ekleme diyaloğu (kayıt sunucuda). */
      case 'ekip-uye-ekle':
        uyeEkleAc();
        break;
      /* FAZ-4.4: pilot ekip satır işlemleri. Düğme YALNIZ satır sırası taşır
         (`data-ekip-sira`); hedef `user_id` DOM'a yazılmaz, bellekteki
         `ISG.ui.pilotEkip` satırından çözülür. */
      case 'ekip-uyesi-duzenle':
        uyeDuzenleAc(dugme.getAttribute('data-ekip-sira'));
        break;
      case 'ekip-uyesi-durum':
        uyeDurumDegistir(dugme.getAttribute('data-ekip-sira'));
        break;
      /* FAZ-4.5: parola yenileme diyaloğu. Düğme YALNIZ satır sırası taşır
         (`data-ekip-sira`); hedef `user_id` bellekteki satırdan çözülür. */
      case 'ekip-uyesi-sifre-yenile':
        uyeSifreAc(dugme.getAttribute('data-ekip-sira'));
        break;
      case 'kullanici-duzenle':
        kullaniciAc(id);
        break;
      case 'kullanici-sifre':
        kullaniciAc(id, true);
        break;
      case 'kullanici-sil': {
        /* B3 / A-01: hedef hesap, kimliğin HER gösterimiyle çözülür (pilot
           yansimasında yerel kimlik `pilot-<uid>`, işyeri kayıtları bulut
           `user_id` taşır). Çözümlenemezse kullanıcıya söylenir; sessiz no-op
           bırakılmaz. */
        var silinecekKullanici = (ISG.yetki && typeof ISG.yetki.kimlikleHesapBul === 'function')
          ? ISG.yetki.kimlikleHesapBul(id)
          : (D.al().kullanicilar || []).filter(function (k) { return k.id === id; })[0];
        if (!silinecekKullanici) {
          B.bildir('Kullanıcı bulunamadı; listeyi yenileyip yeniden deneyin.', 'hata');
          break;
        }
        if (ISG.yetki && ISG.yetki.kimlikOturumaAitMi(silinecekKullanici.id)) {
          B.bildir('Kendi hesabınızı silemezsiniz.', 'hata');
          break;
        }
        /* FAZ-4.5 · A-03: yıkıcı işlemde varsayılan "Pasife al / Arşivle". Canlı
           bağı (işyeri görevlendirmesi, onay yetkililiği, bekleyen talep, sağlık
           erişim onayı) olan hesap KALICI SİLİNMEZ: silinirse atama zinciri, onay
           izi ve triage kararının gerekçesi havada kalır. Bağı olan arşivlenir —
           giriş yapamaz, yetkisi kalmaz; geçmiş kayıtları ve denetim izi korunur. */
        var bagliDurum = (ISG.yetki && typeof ISG.yetki.kullaniciBagliKayitlar === 'function')
          ? ISG.yetki.kullaniciBagliKayitlar(silinecekKullanici)
          : { varMi: false, adet: 0, ozet: '', saglikBilinmiyor: false };
        /* K-03: sağlık kasa listesi bu oturumda okunamıyorsa "bağlı kayıt yok"
           kanıtı üretilemez; kalıcı silme seçeneğinde kullanıcı uyarılır ve
           arşivlemeye yönlendirilir (yeni kasa okuma yolu açılmaz). */
        var saglikNotu = bagliDurum.saglikBilinmiyor
          ? ' Sağlık erişim izinleri bu oturumda görüntülenemiyor; hesabın onaylı sağlık '
            + 'erişimi olabileceğini düşünüyorsanız arşivlemeyi tercih edin.'
          : '';
        if (bagliDurum.varMi) {
          onayIste(silinecekKullanici.adSoyad + ' kullanıcısı arşivlensin mi?',
            'Hesabın bağlı kayıtları var (' + bagliDurum.ozet + '); kalıcı silme kapalıdır. Kullanıcı '
            + 'arşivlenir: giriş yapamaz, görevlendirme/onay yetkisi kalmaz; geçmiş kayıtları ve '
            + 'denetim izi korunur.', function () {
              try {
                D.kullaniciKaydet(Object.assign({}, silinecekKullanici, { aktif: false }));
                B.bildir(silinecekKullanici.adSoyad + ' arşivlendi; giriş yapamaz, geçmiş kayıtlar korunuyor.', 'basari');
                hesapBulutaGonder('Hesap arşivleme');
                ciz();
              } catch (hata) {
                B.bildir(hata.message, 'hata');
              }
            }, 'Arşivle');
          break;
        }
        onayIste(silinecekKullanici.adSoyad + ' kullanıcısı silinsin mi?',
          'Bağlı kayıt bulunmadı; giriş bilgileri silinecek, personel kayıtları ve işlemleri korunur.'
          + saglikNotu, function () {
            try {
              D.kullaniciSil(silinecekKullanici.id);
              B.bildir('Kullanıcı silindi.', 'basari');
              /* Silme diğer cihazlarda da geçerli olmalı: gönderilmezse hesap
                 orada giriş yapılmaya devam eder. */
              hesapBulutaGonder('Hesap silme');
              ciz();
            } catch (hata) {
              /* Bu arada bağlı kayıt oluştuysa kalıcı silme reddedilir. */
              if (hata && hata.kod === 'bagli_kayit_var') {
                B.bildir('Bağlı kayıt oluştu; kullanıcı kalıcı silinemez — arşivlemeyi kullanın. '
                  + hata.message, 'hata');
              } else {
                B.bildir(hata.message, 'hata');
              }
            }
          }, 'Kalıcı olarak sil');
        break;
      }
      default:
        break;
    }
  }

  /* ---------- Kullanıcı yönetimi (yalnızca yönetici) ---------- */

  function rolSecenekleri(secili) {
    /* Sınırlı yönetici yönetim rolü dağıtamaz: "Sistem Yöneticisi" seçeneği
       yalnız sistem geneli yetkili yöneticide listelenir (depo katmanı da
       aynı kuralı uygular). */
    var kapsam = ISG.yetki.yonetimKapsami ? ISG.yetki.yonetimKapsami() : null;
    var tumYetki = !kapsam || kapsam.tum;
    return Object.keys(ISG.yetki.ROLLER).filter(function (anahtar) {
      var rol = ISG.yetki.ROLLER[anahtar];
      if (tumYetki) { return true; }
      if (rol.sistem === true) { return anahtar === secili; }
      return true;
    }).map(function (anahtar) {
      var rol = ISG.yetki.ROLLER[anahtar];
      return '<option value="' + B.kacis(anahtar) + '"' + (anahtar === secili ? ' selected' : '') + '>' +
        B.kacis(rol.ad) + '</option>';
    }).join('');
  }

  /* Kurum seçenekleri: kurum kaydı yoksa alan boş kalır ve işyeri/kullanıcı
     kurumsuz (serbest metin ayarına bağlı) çalışmaya devam eder. Sınırlı
     yönetici yalnız yönetim kapsamındaki kurumları görür ve seçebilir. */
  function kurumSecenekleri(secili) {
    var kapsam = ISG.yetki.yonetimKapsami ? ISG.yetki.yonetimKapsami() : null;
    var kurumlar = (kapsam && kapsam.yonetir && !kapsam.tum)
      ? (ISG.yetki.yonetimVerisi().kurumlar || [])
      : (veri().atamaKurumlar || veri().kurumlar || []);
    var liste = ['<option value="">Kurum seçilmedi</option>'];
    kurumlar.forEach(function (kurum) {
      liste.push('<option value="' + B.kacis(kurum.id) + '"' +
        (kurum.id === secili ? ' selected' : '') + '>' + B.kacis(kurum.ad || '') + '</option>');
    });
    return liste.join('');
  }

  function isyeriKutulari(seciliIds, tumuMu) {
    /* Atama listesi kapsam süzgecinden geçmez: atanacak işyerini seçebilmek
       için bütün işyerleri görünmelidir (yetki.js: atamaIsyerleri). Kayıt
       verisi yine kapsam süzgecinden okunur. "Tüm işyerleri" kutusu yalnız
       sistem geneli yetkili yöneticide kullanılabilir; sınırlı yöneticide
       kilitli görünür (depo katmanı da aynı kuralı uygular). */
    var isyerleri = veri().atamaIsyerleri || veri().isyerleri || [];
    var kapsam = ISG.yetki.yonetimKapsami ? ISG.yetki.yonetimKapsami() : null;
    var tumYetki = !kapsam || kapsam.tum;
    var liste = ['<label><input type="checkbox" class="kullanici-isyeri" value="__tumu"' +
      (tumuMu ? ' checked' : '') + (tumYetki ? '' : ' disabled') +
      '><span><strong>Tüm işyerleri</strong><small>' +
      (tumYetki ? 'Yeni açılan işyerleri de kapsar'
        : 'Yalnız sistem yöneticisi verebilir; işyerlerini tek tek işaretleyin') +
      '</small></span></label>'];
    isyerleri.forEach(function (isyeri) {
      liste.push('<label><input type="checkbox" class="kullanici-isyeri" value="' + B.kacis(isyeri.id) + '"' +
        (tumuMu || seciliIds.indexOf(isyeri.id) >= 0 ? ' checked' : '') + '>' +
        '<span><strong>' + B.kacis(isyeri.ad) + '</strong><small>' + B.kacis(isyeri.bolum || isyeri.sehir || '—') + '</small></span></label>');
    });
    if (!isyerleri.length) {
      liste.push('<p class="form-uyari" role="alert">Önce işyeri oluşturun; kullanıcı yetkisi işyerine bağlıdır.</p>');
    }
    return liste.join('');
  }

  /* Kullanıcı dialogunu açar. mod: '' yeni/düzenleme, 'sifre' yalnızca şifre değişimi. */
  var kullaniciSifreModu = false;
  /* FAZ-4.5 · A-03: nitelikli hesapta rol değişikliği tek kullanımlıktır —
   * yönetici onay metnini gördükten sonra "Onaylayarak kaydet" derse true olur,
   * yazma denemesinden sonra (başarılı ya da hatalı) sıfırlanır. Bir sonraki
   * kayda ya da başka hesaba taşınmaz. */
  var kullaniciRolOnayi = false;

  /* P0-B.1: niteliğe bağlı belge alanları. İlgisiz alan hem gizlenir (`hidden`:
     sekme sırasına ve erişilebilirlik ağacına girmez) hem pasifleşir
     (`disabled`: FormData'ya yazılmaz, böylece niteliği tutmayan belge kayda
     gitmez). Kilitli (şifre modu) ise alanlar yalnız pasifleşir. */
  function kullaniciBelgeAlanlari(nitelik, kilitli) {
    var kod = typeof ISG.nitelikKodu === 'function' ? ISG.nitelikKodu(nitelik) : '';
    var hekimMi = kod === 'isyeriHekimi';
    var dspMi = kod === 'dsp';
    var belgeVarMi = hekimMi || dspMi;
    var form = el('kullaniciForm');
    var grup = el('kullaniciBelgeAlanlari');
    if (grup) { grup.hidden = !belgeVarMi; }
    function ayarla(sarmalId, alanAdi, gorunur) {
      var sarmal = el(sarmalId);
      if (sarmal) { sarmal.hidden = !gorunur; }
      var alan = form && form.elements ? form.elements[alanAdi] : null;
      if (alan) { alan.disabled = !!kilitli || !gorunur; }
    }
    ayarla('kullaniciHekimBelgeAlani', 'hekimBelge', hekimMi);
    ayarla('kullaniciDspBelgeAlani', 'dspBelge', dspMi);
    ayarla('kullaniciBelgeBitisAlani', 'belgeBitis', belgeVarMi);
    return kod;
  }

  /* Alana özgü hata: uyarı kutusu (role="alert") + `aria-invalid` + odak.
     ARIA durumu yalnız gönderim anında yazılır; kullanıcı yazarken hata
     duyurulmaz. Alan düzeltilince işaret `input` dinleyicisinde kaldırılır
     (bkz. formlariBagla). */
  function alanHata(form, alanAdi, mesaj) {
    uyariGoster('kullaniciUyari', mesaj);
    var alan = form && form.elements ? form.elements[alanAdi] : null;
    if (!alan) { return; }
    alan.setAttribute('aria-invalid', 'true');
    if (typeof alan.focus === 'function') {
      try { alan.focus(); } catch (hata) { /* yok say */ }
    }
  }

  function alanUyariTemizle(form) {
    if (!form || !form.querySelectorAll) { return; }
    Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid="true"]'), function (alan) {
      alan.removeAttribute('aria-invalid');
    });
  }

  /* B3 / A-04: pilot/bulut modunda "Şifre ver" YALNIZ bu tarayıcıdaki yerel
     kayıt şifresini değiştirir; bulut (OSGB) giriş şifresi Supabase Auth'ta
     yönetilir ve pilot girişte yerel parola HİÇ kullanılmaz (giris.js).
     Şerit yalnız pilot mod + şifre modunda görünür; `aria-describedby`
     bağlantısı da yalnız şerit görünürken kurulur (gizli metin ekran
     okuyucuda erken okunmaz). Dönüş: şerit gösterildi mi. */
  function kullaniciSifreUyarisiniAyarla() {
    var serit = el('kullaniciSifreUyari');
    var form = el('kullaniciForm');
    var alan = (form && form.elements) ? form.elements.sifre : null;
    var goster = !!(kullaniciSifreModu && bulutPilotModu());
    if (serit) { serit.hidden = !goster; }
    if (alan) {
      if (goster) { alan.setAttribute('aria-describedby', 'kullaniciSifreUyari'); }
      else { alan.removeAttribute('aria-describedby'); }
    }
    return goster;
  }

  /* Pilot/bulut modunda bu ekrandan şifre YAZILMAZ. Yerel parola pilot girişte
     kullanılmadığı için yazmak ölü bir düz metin parola bırakır ve "şifre
     verildi" izlenimi yanlış olur; kullanıcı doğru yola yönlendirilir. */
  var KULLANICI_PILOT_SIFRE_MESAJI =
    'Pilot/bulut modunda bu ekrandan bulut (OSGB) giriş şifresi değiştirilemez; ' +
    'buradaki şifre yalnız bu tarayıcıdaki yerel kaydı etkiler ve pilot girişte kullanılmaz. ' +
    'Üye, şifresini e-posta ile gelen şifre belirleme/sıfırlama bağlantısıyla kendisi belirler ' +
    '(Supabase Auth).';

  function kullaniciAc(kullaniciId, mod) {
    var form = el('kullaniciForm');
    if (!form) { return; }
    var mevcut = kullaniciId
      ? (D.al().kullanicilar || []).filter(function (k) { return k.id === kullaniciId; })[0]
      : null;
    kullaniciSifreModu = !!mod && !!mevcut;
    kullaniciRolOnayi = false;
    var alanlar = ['adSoyad', 'eposta', 'gorev', 'rol', 'aktif', 'nitelik'];

    el('kullaniciBaslik').textContent = kullaniciSifreModu
      ? 'Şifre değiştir — ' + (mevcut.adSoyad || '')
      : (mevcut ? 'Kullanıcıyı düzenle' : 'Yeni kullanıcı');
    form.elements.id.value = mevcut ? mevcut.id : '';
    alanlar.forEach(function (ad) {
      if (form.elements[ad]) { form.elements[ad].disabled = kullaniciSifreModu; }
    });

    form.elements.adSoyad.value = mevcut ? mevcut.adSoyad || '' : '';
    form.elements.eposta.value = mevcut ? mevcut.eposta || '' : '';
    form.elements.gorev.value = mevcut ? mevcut.gorev || '' : '';
    form.elements.rol.innerHTML = rolSecenekleri(mevcut ? ISG.yetki.rolCoz(mevcut.rol) : 'goruntuleyici');
    form.elements.aktif.value = (mevcut && mevcut.aktif === false) ? '0' : '1';
    form.elements.sifre.value = '';

    /* Kurum: kullanıcının OSGB kapsamı. Tek kurumlu kurulumda otomatik seçilir. */
    var kurumlar = (veri().kurumlar || []);
    var seciliKurum = (mevcut && mevcut.kurumId) || (kurumlar.length === 1 ? kurumlar[0].id : '');
    if (form.elements.kurumId) {
      form.elements.kurumId.innerHTML = kurumSecenekleri(seciliKurum);
      form.elements.kurumId.value = seciliKurum;
      form.elements.kurumId.disabled = kullaniciSifreModu;
    }
    if (form.elements.uzmanSinifi) {
      form.elements.uzmanSinifi.value = typeof ISG.uzmanSinifiKodu === 'function'
        ? ISG.uzmanSinifiKodu(mevcut && mevcut.uzmanSinifi) : '';
      form.elements.uzmanSinifi.disabled = kullaniciSifreModu;
    }
    /* P0-B.1: eski kayıtlarda nitelik/belge alanları yoktur; boş değerle
       doldurulur ve uygulama hatasız açılır. */
    if (form.elements.nitelik) {
      form.elements.nitelik.value = typeof ISG.nitelikKodu === 'function'
        ? ISG.nitelikKodu(mevcut && mevcut.nitelik) : '';
      form.elements.nitelik.disabled = kullaniciSifreModu;
    }
    if (form.elements.hekimBelge) {
      form.elements.hekimBelge.value = (mevcut && mevcut.hekimBelge) || '';
    }
    if (form.elements.dspBelge) {
      form.elements.dspBelge.value = (mevcut && mevcut.dspBelge) || '';
    }
    if (form.elements.belgeBitis) {
      form.elements.belgeBitis.value = (mevcut && mevcut.belgeBitis) || '';
    }
    kullaniciBelgeAlanlari(form.elements.nitelik ? form.elements.nitelik.value : '', kullaniciSifreModu);

    var seciliIsyerleri = (mevcut && Array.isArray(mevcut.isyerleri)) ? mevcut.isyerleri : [];
    el('kullaniciIsyerleri').innerHTML = isyeriKutulari(seciliIsyerleri, !!(mevcut && mevcut.tumIsyerleri));
    /* Şifre değişiminde yetkiler korunur; kutular kilitli gösterilir. "Tüm
       işyerleri" kutusunun sınırlı yöneticideki kilidi korunur. */
    Array.prototype.forEach.call(document.querySelectorAll('.kullanici-isyeri'), function (kutu) {
      kutu.disabled = kullaniciSifreModu || kutu.disabled;
    });

    kullaniciSifreUyarisiniAyarla();
    uyariGoster('kullaniciUyari', '');
    diyalogAc(el('kullaniciDiyalog'), kullaniciSifreModu ? form.elements.sifre : form.elements.adSoyad);
  }

  function kullaniciKaydetIsle(form) {
    var data = formVerisi(form);
    alanUyariTemizle(form);
    /* B3 / A-04: pilot/bulut modunda "Şifre ver" YAZMAZ. Pilot giriş yerel
       parolayı hiç kullanmadığı için kaydetmek ölü bir düz metin parola
       bırakır ve kullanıcıya yanlış "şifre verildi" izlenimi verir. Ekranda
       sabit uyarı gösterilir, başarı bildirimi ÜRETİLMEZ. */
    if (kullaniciSifreModu && bulutPilotModu()) {
      uyariGoster('kullaniciUyari', KULLANICI_PILOT_SIFRE_MESAJI);
      return;
    }
    var sifre = String(form.elements.sifre.value || '');
    var mevcut = data.id ? (D.al().kullanicilar || []).filter(function (k) { return k.id === data.id; })[0] : null;

    if (!mevcut && (!sifre || sifre.length < 4)) {
      uyariGoster('kullaniciUyari', 'Şifre en az 4 karakter olmalı.');
      return;
    }
    if (mevcut && sifre && sifre.length < 4) {
      uyariGoster('kullaniciUyari', 'Yeni şifre en az 4 karakter olmalı.');
      return;
    }

    /* Şifre modunda diğer alanlar kilitlidir (formVerisi onları toplamaz);
       mevcut yetkiler aynen korunur. */
    var secimler = [];
    Array.prototype.forEach.call(document.querySelectorAll('.kullanici-isyeri:checked'), function (kutu) {
      secimler.push(kutu.value);
    });
    var tumu = kullaniciSifreModu ? !!mevcut.tumIsyerleri : secimler.indexOf('__tumu') >= 0;
    var isyerleri = kullaniciSifreModu ? (mevcut.isyerleri || []) : (tumu ? [] : secimler);
    /* Atamasız kayıt kaydedilebilir: yetkinin kaldırılması bilinçli bir işlemdir
       ve kullanıcı giriş yaptığında "İşyeri atamanız bulunmuyor" ekranını görür
       (rol değil, atama belirler). Yeni hesapta boş atama neredeyse her zaman
       eksik işaretlemedir; orada kayıt engellenir. */
    if (!tumu && !isyerleri.length && !mevcut) {
      uyariGoster('kullaniciUyari', 'Yeni kullanıcıya en az bir işyeri seçin veya "Tüm işyerleri"ni işaretleyin.');
      return;
    }

    var eposta = String(kullaniciSifreModu ? mevcut.eposta : data.eposta || '').trim().toLowerCase();
    var cakisan = (D.al().kullanicilar || []).filter(function (k) {
      return String(k.eposta || '').toLowerCase() === eposta && k.id !== data.id;
    })[0];
    if (cakisan) {
      uyariGoster('kullaniciUyari', 'Bu e-posta adresi "' + cakisan.adSoyad + '" hesabında kullanılıyor.');
      return;
    }

    /* Kayıt üstüne yazıldığı için mevcut alanlar da taşınır: şifre (boş bırakıldıysa),
       son giriş ve hesap durumu kaybolmasın. */
    var kayit = {
      id: data.id || '',
      adSoyad: kullaniciSifreModu ? mevcut.adSoyad : data.adSoyad,
      eposta: eposta,
      rol: kullaniciSifreModu ? ISG.yetki.rolCoz(mevcut.rol) : (data.rol || 'goruntuleyici'),
      gorev: kullaniciSifreModu ? mevcut.gorev || '' : (data.gorev || ''),
      /* Kurum ve uzman sınıfı onay yetkisinin girdisidir: sınıfı olmayan uzman
         onay yetkilisi sayılmaz, kurumu olmayan OSGB müdürü hiçbir işyeri görmez. */
      kurumId: kullaniciSifreModu ? mevcut.kurumId || '' : (data.kurumId || ''),
      uzmanSinifi: typeof ISG.uzmanSinifiKodu === 'function'
        ? ISG.uzmanSinifiKodu(kullaniciSifreModu ? mevcut.uzmanSinifi : data.uzmanSinifi)
        : (data.uzmanSinifi || ''),
      /* P0-B.1: NİTELİK VE BELGE ALANLARI. Ham değer depoya verilir; normalizasyon
         ve fail-closed doğrulama tek kaynakta (`ISG.depo.kullaniciKaydet`) yapılır.
         Şifre modunda alanlar kilitli olduğu için mevcut kayıt korunur. */
      nitelik: kullaniciSifreModu ? (mevcut.nitelik || '') : (data.nitelik || ''),
      hekimBelge: kullaniciSifreModu ? (mevcut.hekimBelge || '') : (data.hekimBelge || ''),
      dspBelge: kullaniciSifreModu ? (mevcut.dspBelge || '') : (data.dspBelge || ''),
      belgeBitis: kullaniciSifreModu ? (mevcut.belgeBitis || '') : (data.belgeBitis || ''),
      personelId: mevcut ? mevcut.personelId || '' : '',
      tumIsyerleri: tumu,
      isyerleri: isyerleri,
      aktif: kullaniciSifreModu ? mevcut.aktif !== false : data.aktif !== '0',
      sonGiris: mevcut ? mevcut.sonGiris || '' : '',
      olusturma: mevcut ? mevcut.olusturma || '' : new Date().toISOString(),
      sifre: sifre || (mevcut ? mevcut.sifre || '' : '')
    };
    if (sifre) { kayit.sifreDegisim = new Date().toISOString(); }
    if (!kayit.sifre) {
      uyariGoster('kullaniciUyari', 'Kullanıcının bir şifresi yok; yeni şifre belirleyin.');
      return;
    }

    /* P0-A (3.1): İSG uzmanı (yetkili) rolü uzman sınıfı olmadan kaydedilemez.
       Sınıfı boş "uzman" hiçbir tehlike sınıfı eşiğini karşılamaz; işyeri
       görevlendirmesi sessizce etkisiz kalır ve değişiklik talebi sahipsiz
       bekler. Sınıf UYDURULMAZ (otomatik A/B/C ataması yok) — yönetici açıkça
       seçer. Şifre modunda mevcut kayıt korunur: eski, sınıfı boş bir hesabın
       şifresi yalnız bu nedenle değiştirilemez hâle gelmemelidir. */
    if (!kullaniciSifreModu && kayit.rol === 'yetkili' && !kayit.uzmanSinifi) {
      uyariGoster('kullaniciUyari', 'İSG uzmanı (yetkili) rolü için uzman sınıfı (A/B/C) seçilmelidir.');
      return;
    }
    /* P0-B.1: belge bitiş tarihi biçimi gönderim anında denetlenir (yazarken
       değil). Geçersiz değer deponun da reddedeceği değerdir; burada alan
       işaretlenir ve odak alana taşınır. Boş tarih geçerlidir. */
    if (!kullaniciSifreModu && typeof ISG.belgeBitisGecerliMi === 'function' &&
      !ISG.belgeBitisGecerliMi(kayit.belgeBitis)) {
      alanHata(form, 'belgeBitis', 'Belge bitiş tarihi YYYY-AA-GG biçiminde geçerli bir tarih olmalıdır.');
      return;
    }

    /* FAZ-4.5 · A-03: NİTELİKLİ HESAPTA ROL DEĞİŞİKLİĞİ AÇIK ONAYSIZ YAPILMAZ.
       Nitelik (işyeri hekimi / İSG uzmanı / DSP) rol kadar yetki doğurur: rol
       değişince nitelik silinir ya da yeniden atanır, uzman sınıfı ve belge
       bilgisi değişebilir, onay yetkisi ile sağlık verisi yetkisi bu bilgilere
       bağlıdır. Bu yüzden tek bir "rolü düşür" uyarısı yetmez; sonucu açıkça
       yazan onay istenir ve onay `rolDegisimiOnay` alanıyla deponun zorunlu
       kapısına taşınır (depot onayı görmeden yazmaz). */
    var eskiNitelik = mevcut
      ? (typeof ISG.nitelikKodu === 'function' ? ISG.nitelikKodu(mevcut.nitelik) : String(mevcut.nitelik || ''))
      : '';
    var eskiRol = mevcut ? ISG.yetki.rolCoz(mevcut.rol) : '';
    if (eskiNitelik && eskiRol && eskiRol !== kayit.rol) {
      if (!kullaniciRolOnayi) {
        var eskiNitelikAdi = typeof ISG.nitelikAdi === 'function' ? ISG.nitelikAdi(eskiNitelik) : eskiNitelik;
        onayIste('Rol değişikliğinin sonucunu onaylayın',
          (kayit.adSoyad || 'Hesap') + ' hesabının mesleki niteliği tanımlıdır (' + eskiNitelikAdi
          + '). Rolü "' + eskiRol + '" → "' + kayit.rol + '" yapmak bu hesabın niteliğini, uzman sınıfını ve '
          + 'belge bilgilerini siler ya da yeniden atar; onay yetkisi ile sağlık verisi yetkisi bu bilgilere '
          + 'bağlıdır. Bu sonucu kabul ediyor musunuz?', function () {
            kullaniciRolOnayi = true;
            kullaniciKaydetIsle(form);
          }, 'Onaylayarak kaydet');
        return;
      }
      kayit.rolDegisimiOnay = true;
    }
    /* Onay tek kullanımlıktır: yazma denemesi yapılır yapılmaz düşürülür, böylece
       sonraki bir kayıt (ya da aynı kaydın ikinci denemesi) sessizce onaylı sayılmaz. */
    kullaniciRolOnayi = false;

    try {
      var kullanici = D.kullaniciKaydet(kayit);
      /* Kaydetme sonrası GERİ OKUMA: uzmanlık sınıfı gerçekten bu hesaba
         yazıldı mı? Sessiz dönüşüm ya da yanlış hesaba yazım burada yakalanır. */
      var dogrulanan = D.kullaniciBul(kullanici.id);
      var gercekSinif = (dogrulanan && typeof ISG.uzmanSinifiKodu === 'function')
        ? ISG.uzmanSinifiKodu(dogrulanan.uzmanSinifi) : '';
      if (!dogrulanan || gercekSinif !== kayit.uzmanSinifi) {
        uyariGoster('kullaniciUyari', 'Uzman sınıfı kayda doğrulanamadı; kayıt geri okunamadı. Lütfen yeniden deneyin.');
        return;
      }
      /* P0-B.1: nitelik de geri okunarak doğrulanır. */
      var gercekNitelik = (dogrulanan && typeof ISG.nitelikKodu === 'function')
        ? ISG.nitelikKodu(dogrulanan.nitelik) : '';
      var beklenenNitelik = typeof ISG.nitelikKodu === 'function'
        ? ISG.nitelikKodu(kayit.nitelik) : '';
      if (gercekNitelik !== beklenenNitelik) {
        uyariGoster('kullaniciUyari', 'Nitelik kayda doğrulanamadı; kayıt geri okunamadı. Lütfen yeniden deneyin.');
        return;
      }
      diyalogKapat(el('kullaniciDiyalog'));
      B.bildir(mevcut ? kullanici.adSoyad + ' güncellendi.' : kullanici.adSoyad + ' eklendi; giriş yapabilir.', 'basari');
      if (!kayit.tumIsyerleri && !(kayit.isyerleri || []).length) {
        B.bildir(kullanici.adSoyad + ' için işyeri ataması yok; girişte erişim reddedilecek.', 'hata');
      }
      hesapBulutaGonder(mevcut ? 'Hesap güncellemesi' : 'Yeni hesap');
      ciz();
    } catch (hata) {
      uyariGoster('kullaniciUyari', hata.message);
    }
  }

  /* ---------- FAZ-4.1: OSGB ekip üyesi ekleme (pilot) ----------

     `#ekip` ekranındaki "Üye Ekle" diyaloğu. Kayıt istemcide DEPOYA YAZMAZ:
     `ISG.bulut.pilot.ekipUyeEkle()` üyeyi `ekip-uye-ekle` Edge Function'ına
     gönderir (Bearer JWT; rol/OSGB/işyeri doğrulaması sunucuda). Buradaki
     kontroller kullanıcıyı boşuna tur atmaktan kurtarmak içindir; asıl
     karar sunucudadır. Parola ÜRETİLMEZ/İSTENMEZ: üye, e-posta ile gönderilen
     tek kullanımlık bağlantıyla şifresini kendisi belirler. */

  /* Eklenebilir üye tipleri → 02 şemasındaki (rol, nitelik) çifti. */
  var UYE_EKLE_TIPLERI = {
    isyeriYetkilisi: { rol: 'yonetici', nitelik: '', ad: 'İşyeri Yetkilisi' },
    isgUzmani: { rol: 'yetkili', nitelik: 'isgUzmani', ad: 'İSG Uzmanı' },
    isyeriHekimi: { rol: 'yetkili', nitelik: 'isyeriHekimi', ad: 'İşyeri Hekimi' },
    dsp: { rol: 'yetkili', nitelik: 'dsp', ad: 'DSP' },
    goruntuleyici: { rol: 'goruntuleyici', nitelik: '', ad: 'Görüntüleyici' }
  };
  var UYE_EKLE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var UYE_EKLE_TARIH = /^\d{4}-\d{2}-\d{2}$/;
  var UYE_EKLE_EPOSTA = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  /* FAZ-4.1b: yönetici tanımlı OPSİYONEL geçici şifre. İstemci parola
     ÜRETMEZ; sunucudaki kuralla aynı biçim denetimi yapılır
     (dogrulama.ts GECICI_SIFRE_MIN / GECICI_SIFRE_MAKS). */
  var UYE_EKLE_SIFRE_MIN = 10;
  var UYE_EKLE_SIFRE_MAKS = 72;
  var UYE_EKLE_BOSLUK = /\s/;
  var UYE_EKLE_KONTROL = /[\u0000-\u001f\u007f]/;
  var pilotEkipIstegi = null;
  /* Ekip listesinin başlangıç durumu açıkça tanımlanır (`undefined`a güvenilmez):
     okuma denenmedi, hata yok, liste boş. */
  UI.pilotEkip = [];
  UI.pilotEkipHata = '';
  UI.pilotEkipYuklendi = false;
  /* Listenin ait olduğu OSGB kimliği (bellekte; kurum izolasyonunun dayanağı).
     Yalnız başarılı okumada dolar, oturum kapanınca temizlenir. */
  UI.pilotEkipOsgb = '';
  /* FAZ-4.3: liste ham tablo okumasına (geri düşüş) düştüyse true; ekran
     bunu bilgi notuyla söyler (ad/e-posta/giriş bilgisi sunucu ucundan gelir). */
  UI.pilotEkipGeriDusus = false;
  /* FAZ-4.4: açık düzenleme diyaloğunun hedefi (BELLEKTE; `userId` DOM'a ve
     kalıcı kayda hiç yazılmaz). Diyalog kapanınca, oturum değişince ve kayıt
     başarılı olunca temizlenir. */
  UI.pilotEkipDuzenle = null;
  /* FAZ-4.5: açık parola yenileme diyaloğunun hedefi (BELLEKTE; `userId`
     DOM'a ve kalıcı kayda hiç yazılmaz). Diyalog kapanınca, oturum
     değişince ve istek başarılı olunca temizlenir. */
  UI.pilotEkipSifre = null;

  /* FAZ-4.5: ekip listesi ve açık düzenleme hedefi bellekteki durumdur; OSGB
     bağlamı değişince (veya oturum kapanınca) bırakılmaz. Uçuşta kalan bir
     istek varsa sonucu `pilotEkipListesiUygula` içindeki hedef OSGB
     karşılaştırmasıyla atılır (yanlış OSGB'nin ekibi yazılmaz). */
  function pilotEkipDurumunuTemizle() {
    UI.pilotEkip = [];
    UI.pilotEkipYuklendi = false;
    UI.pilotEkipHata = '';
    UI.pilotEkipGeriDusus = false;
    UI.pilotEkipOsgb = '';
    UI.pilotEkipDuzenle = null;
    UI.pilotEkipSifre = null;
    pilotEkipIstegi = null;
  }

  /* FAZ-4.5: Sistem Yöneticisi pilot modda bir OSGB SEÇMEDEN ekip listesi
     okunmaz: sunucu `osgb_id` olmadan isteği reddeder ve "Tüm OSGB'ler"
     bağlamında hangi OSGB'nin ekibi olduğu belirsizdir. Bu durumda `#ekip`
     ekranı boş liste ("Ekip üyesi yok") yerine yönlendirme cümlesi gösterir ve
     `+ Üye Ekle` pasif olur. Diğer roller (kendi OSGB'si sunucuda bellidir) ile
     pilot dışı mod etkilenmez. */
  function pilotEkipOsgbBekleniyor() {
    try {
      var o = (ISG.yetki && typeof ISG.yetki.oturum === 'function') ? ISG.yetki.oturum() : null;
      var rol = (o && typeof ISG.yetki.rolTanimi === 'function')
        ? ISG.yetki.rolTanimi(o.rol) : null;
      if (!rol || rol.id !== 'sistemYoneticisi') { return false; }
      var pilot = ISG.bulut && ISG.bulut.pilot;
      if (!pilot || typeof pilot.modu !== 'function' || pilot.modu() !== true) { return false; }
      return !pilotEkipHedefOsgbId();
    } catch (hata) { return false; }
  }

  /* Ekip üye ekleme kapısı: pilot mod + açık pilot oturum + dar ekip kapısı
     (`yetki.js ekipKapisi()`) + hedef OSGB'nin belirli olması. Biri yoksa form
     açılmaz, istek de atılmaz (fail-closed). */
  function pilotEkipKullanilabilir() {
    var b = ISG.bulut;
    var pilot = b && b.pilot;
    if (!pilot || typeof pilot.modu !== 'function' || pilot.modu() !== true) { return false; }
    if (typeof pilot.oturumVar === 'function' && pilot.oturumVar() !== true) { return false; }
    if (typeof pilot.ekipUyeEkle !== 'function') { return false; }
    if (pilotEkipOsgbBekleniyor()) { return false; }
    return typeof ISG.yetki.ekipKapisi === 'function' && ISG.yetki.ekipKapisi() === true;
  }

  /* FAZ-4.4: güncelleme kapısı — ekleme kapısıyla AYNI üç koşul, ancak
     `ekipUyeGuncelle` ucu istemcide yoksa da kapalıdır. Biri yoksa diyalog
     açılmaz, durum düğmesi istek ATMaz (fail-closed). */
  function pilotEkipGuncellenebilir() {
    var b = ISG.bulut;
    var pilot = b && b.pilot;
    if (!pilot || typeof pilot.modu !== 'function' || pilot.modu() !== true) { return false; }
    if (typeof pilot.oturumVar === 'function' && pilot.oturumVar() !== true) { return false; }
    if (typeof pilot.ekipUyeGuncelle !== 'function') { return false; }
    if (pilotEkipOsgbBekleniyor()) { return false; }
    return typeof ISG.yetki.ekipKapisi === 'function' && ISG.yetki.ekipKapisi() === true;
  }

  /* FAZ-4.5: parola yenileme kapısı — ekleme/güncelleme kapısıyla AYNI üç
     koşul, ancak `ekipUyeSifreYenile` ucu istemcide yoksa da kapalıdır. Biri
     yoksa diyalog açılmaz, istek ATILMAZ (fail-closed). Güvenli geri düşüş
     listesinde (ham tablo okuması, `user_id` yok) parola yenilenemez. */
  function pilotEkipSifreYenilenebilir() {
    var b = ISG.bulut;
    var pilot = b && b.pilot;
    if (!pilot || typeof pilot.modu !== 'function' || pilot.modu() !== true) { return false; }
    if (typeof pilot.oturumVar === 'function' && pilot.oturumVar() !== true) { return false; }
    if (typeof pilot.ekipUyeSifreYenile !== 'function') { return false; }
    if (pilotEkipOsgbBekleniyor()) { return false; }
    return typeof ISG.yetki.ekipKapisi === 'function' && ISG.yetki.ekipKapisi() === true;
  }

  function pilotEkipOsgbId() {
    var b = ISG.bulut;
    var pilot = b && b.pilot;
    if (!pilot || typeof pilot.osgbId !== 'function') { return ''; }
    var kimlik = String(pilot.osgbId() || '').trim();
    return UYE_EKLE_UUID.test(kimlik) ? kimlik : '';
  }

  /* Yalnız kullanıcının KENDİ OSGB'sindeki, bulut karşılığı (`bulutUuid`)
     olan işyerleri seçilebilir: sunucu `isyeri_ids` içindeki her uuid'yi
     `isg_isyeri` tablosunda `osgb_id = hedef` + `aktif` diye doğrular. */
  function uyeEkleIsyeriKutulari() {
    var osgb = pilotEkipOsgbId();
    var isyerleri = (veri().isyerleri || []).filter(function (isyeri) {
      if (!isyeri || typeof isyeri !== 'object') { return false; }
      if (!UYE_EKLE_UUID.test(String(isyeri.bulutUuid || '').trim())) { return false; }
      if (osgb && String(isyeri.kurumId || '').trim().toLowerCase() !== osgb) { return false; }
      return true;
    });
    if (!isyerleri.length) {
      return '<p class="form-uyari" role="alert">Bu OSGB için bulutla eşitlenmiş işyeri yok. ' +
        'Önce İşyerleri ekranından işyeri ekleyin; üye ancak bir işyerine bağlanabilir.</p>';
    }
    return isyerleri.map(function (isyeri) {
      return '<label><input type="checkbox" class="uye-ekle-isyeri" value="' +
        B.kacis(String(isyeri.bulutUuid).toLowerCase()) + '">' +
        '<span><strong>' + B.kacis(isyeri.ad) + '</strong>' +
        '<small>' + B.kacis(isyeri.sehir || isyeri.bolum || '—') + '</small></span></label>';
    }).join('');
  }

  /* Üye tipine göre dinamik alanlar: İSG uzmanı → uzman sınıfı (A/B/C);
     hekim/DSP → belge bitiş tarihi; diğerleri → hiçbiri. Gizli alan hem
     `hidden` hem `disabled` olur (FormData'ya girmez). */
  function uyeEkleAlanlari(tip) {
    var form = el('uyeEkleForm');
    var secim = UYE_EKLE_TIPLERI[tip] || UYE_EKLE_TIPLERI.isyeriYetkilisi;
    var sinifAlani = el('uyeEkleSinifAlani');
    var belgeAlani = el('uyeEkleBelgeAlani');
    var sinifGerekli = secim.nitelik === 'isgUzmani';
    var belgeGerekli = secim.nitelik === 'isyeriHekimi' || secim.nitelik === 'dsp';
    if (sinifAlani) { sinifAlani.hidden = !sinifGerekli; }
    if (belgeAlani) { belgeAlani.hidden = !belgeGerekli; }
    if (form && form.elements) {
      if (form.elements.uzmanSinifi) {
        form.elements.uzmanSinifi.disabled = !sinifGerekli;
        if (!sinifGerekli) { form.elements.uzmanSinifi.value = ''; }
      }
      if (form.elements.belgeBitis) {
        form.elements.belgeBitis.disabled = !belgeGerekli;
        if (!belgeGerekli) { form.elements.belgeBitis.value = ''; }
      }
    }
  }

  function uyeEkleAlanHata(form, alanAdi, mesaj) {
    uyariGoster('uyeEkleUyari', mesaj);
    var alan = form && form.elements ? form.elements[alanAdi] : null;
    if (!alan) { return; }
    alan.setAttribute('aria-invalid', 'true');
    if (typeof alan.focus === 'function') {
      try { alan.focus(); } catch (hata) { /* yok say */ }
    }
  }

  function uyeEkleAc() {
    var form = el('uyeEkleForm');
    if (!form) { return; }
    if (!pilotEkipKullanilabilir()) {
      B.bildir('Üye ekleme yalnız pilot modda ve yetkili hesaplarla kullanılabilir.', 'uyari');
      return;
    }
    form.reset();
    if (form.elements.rol) { form.elements.rol.value = 'isyeriYetkilisi'; }
    var isyeriKutusu = el('uyeEkleIsyerleri');
    if (isyeriKutusu) { isyeriKutusu.innerHTML = uyeEkleIsyeriKutulari(); }
    uyeEkleAlanlari('isyeriYetkilisi');
    uyariGoster('uyeEkleUyari', '');
    alanUyariTemizle(form);
    diyalogAc(el('uyeEkleDiyalog'), form.elements.eposta);
  }

  /* Form gönderimi: istemci doğrulaması → `bulut.pilot.ekipUyeEkle()`.
     Başarıda diyalog kapanır, açıklayıcı bildirim çıkar ve ekip listesi
     buluttan yeniden okunur; hatada sunucu gövdesi TAŞINMAZ (tek kapı:
     `pilot.hataMetni`) ve form açık kalır. */
  function uyeEkleKaydet(form) {
    alanUyariTemizle(form);
    uyariGoster('uyeEkleUyari', '');
    if (!pilotEkipKullanilabilir()) {
      uyariGoster('uyeEkleUyari', 'Üye ekleme yalnız pilot modda ve yetkili hesaplarla kullanılabilir.');
      return;
    }
    var data = formVerisi(form);
    var tip = String(form.elements.rol ? form.elements.rol.value : '');
    var secim = UYE_EKLE_TIPLERI[tip];
    if (!secim) { uyariGoster('uyeEkleUyari', 'Geçerli bir üye tipi seçin.'); return; }

    var eposta = String(data.eposta || '').trim().toLowerCase();
    if (!eposta || eposta.length > 254 || !UYE_EKLE_EPOSTA.test(eposta)) {
      uyeEkleAlanHata(form, 'eposta', 'Geçerli bir e-posta adresi girin.');
      return;
    }
    var adSoyad = String(data.adSoyad || '').trim();
    if (adSoyad.length < 2 || adSoyad.length > 120) {
      uyeEkleAlanHata(form, 'adSoyad', 'Ad soyad 2–120 karakter olmalı.');
      return;
    }
    /* FAZ-4.1b: geçici şifre OPSİYONEL. KIRPILMAZ (kırpma parolayı
       değiştirirdi); yalnız tamamen boş/boşluk ise "verilmemiş" sayılır. */
    var sifreHam = String(form.elements.geciciSifre ? form.elements.geciciSifre.value : '');
    var geciciSifre = (sifreHam.trim() === '') ? '' : sifreHam;
    if (geciciSifre && (geciciSifre.length < UYE_EKLE_SIFRE_MIN ||
      geciciSifre.length > UYE_EKLE_SIFRE_MAKS ||
      UYE_EKLE_BOSLUK.test(geciciSifre) || UYE_EKLE_KONTROL.test(geciciSifre))) {
      uyeEkleAlanHata(form, 'geciciSifre',
        'Geçici şifre 10–72 karakter olmalı ve boşluk içermemelidir.');
      return;
    }
    var secili = [];
    Array.prototype.forEach.call(form.querySelectorAll('.uye-ekle-isyeri:checked'), function (kutu) {
      secili.push(String(kutu.value || '').toLowerCase());
    });
    if (!secili.length) {
      uyariGoster('uyeEkleUyari', 'En az bir işyeri seçin.');
      return;
    }
    var sinif = String(data.uzmanSinifi || '');
    if (secim.nitelik === 'isgUzmani' && ['A', 'B', 'C'].indexOf(sinif) < 0) {
      uyeEkleAlanHata(form, 'uzmanSinifi', 'İSG uzmanı için uzman sınıfı (A/B/C) seçin.');
      return;
    }
    var belge = String(data.belgeBitis || '');
    if (secim.nitelik === 'isgUzmani' || secim.nitelik === '') { belge = ''; }
    if (belge && !UYE_EKLE_TARIH.test(belge)) {
      uyeEkleAlanHata(form, 'belgeBitis', 'Belge bitiş tarihi YYYY-AA-GG biçiminde olmalı.');
      return;
    }
    var bas = String(data.baslangicTarihi || '');
    var bit = String(data.bitisTarihi || '');
    if (bas && !UYE_EKLE_TARIH.test(bas)) {
      uyeEkleAlanHata(form, 'baslangicTarihi', 'Başlangıç tarihi YYYY-AA-GG biçiminde olmalı.');
      return;
    }
    if (bit && !UYE_EKLE_TARIH.test(bit)) {
      uyeEkleAlanHata(form, 'bitisTarihi', 'Bitiş tarihi YYYY-AA-GG biçiminde olmalı.');
      return;
    }
    if (bas && bit && bit < bas) {
      uyeEkleAlanHata(form, 'bitisTarihi', 'Bitiş tarihi başlangıçtan önce olamaz.');
      return;
    }

    var pilot = ISG.bulut.pilot;
    var dugme = form.querySelector('button[type="submit"]');
    if (dugme) { dugme.disabled = true; }
    var bitir = function () { if (dugme) { dugme.disabled = false; } };
    pilot.ekipUyeEkle({
      eposta: eposta,
      ad_soyad: adSoyad,
      rol: secim.rol,
      nitelik: secim.nitelik || null,
      uzman_sinifi: secim.nitelik === 'isgUzmani' ? sinif : null,
      belge_bitis: belge || null,
      isyeri_ids: secili,
      baslangic_tarihi: bas || null,
      bitis_tarihi: bit || null,
      /* FAZ-4.1b: boşsa null → sunucu şifre belirleme e-postası yolunu kullanır. */
      gecici_sifre: geciciSifre || null
    }).then(function (sonuc) {
      bitir();
      if (!sonuc || sonuc.tamam !== true) {
        uyariGoster('uyeEkleUyari', 'Üye eklenemedi; lütfen yeniden deneyin.');
        return null;
      }
      /* Şifre alanı BAŞARI ANINDA temizlenir; değer bildirime, localStorage'a
         veya herhangi bir kayda YAZILMAZ. */
      if (form.elements.geciciSifre) { form.elements.geciciSifre.value = ''; }
      diyalogKapat(el('uyeEkleDiyalog'));
      var sifreNotu = (geciciSifre && sonuc.epostaGonderildi !== true)
        ? ' Geçici şifre tanımlandı; üye ilk girişte yeni şifresini belirleyecek.'
        : ' Şifre belirleme bağlantısı e-posta ile gönderildi.';
      B.bildir('Üye eklendi: ' + secim.ad + ' · ' + B.sayi(secili.length) +
        ' işyeri.' + sifreNotu, 'basari');
      return pilotEkipListesiYenile(true);
    }, function (hata) {
      bitir();
      var metin = (typeof pilot.hataMetni === 'function')
        ? pilot.hataMetni(hata) : 'Üye eklenemedi; lütfen yeniden deneyin.';
      uyariGoster('uyeEkleUyari', metin);
      return null;
    });
  }

  /* FAZ-4.4: satır SIRASINDAN ekip üyesi (DOM'dan kimlik okunmaz; düğme
     yalnız sıra taşır, hedef `user_id` bellekteki satırdan gelir). Sıra
     geçersizse `null` döner ve istek atılmaz. */
  function pilotEkipUyesiBul(sira) {
    var liste = Array.isArray(UI.pilotEkip) ? UI.pilotEkip : [];
    var n = Number(sira);
    if (!isFinite(n) || n < 0 || n >= liste.length) { return null; }
    var uye = liste[Math.floor(n)];
    return (uye && typeof uye === 'object') ? uye : null;
  }

  /* Yönetim rolleri (`osgbMuduru`, `sistemYoneticisi`) bu uçtan düzenlenemez:
     sunucu `hedef_kilitli` der. Düğme zaten çizilmez; kapı burada da var. */
  function pilotEkipUyesiYonetimRoluMu(uye) {
    return ['osgbMuduru', 'sistemYoneticisi'].indexOf(String((uye && uye.rol) || '')) >= 0;
  }

  /* Diyalog alanlarını satıra göre açar/kilitler. Uzman sınıfı yalnız
     `nitelik === isgUzmani` üyede açıktır. B3 / A-03: nitelikli üyenin rolü
     artık AÇIK ONAYLA değiştirilebilir; rol alanı kilitlenmez, ancak rol
     gerçekten değişirken onay kutusu görünür ve işaretlenmesi zorunludur. */
  function uyeDuzenleAlanlari(uye) {
    var form = el('uyeDuzenleForm');
    if (!form || !form.elements) { return; }
    var nitelik = String((uye && uye.nitelik) || '');
    var sinifAcik = nitelik === 'isgUzmani';
    var sinifAlani = el('uyeDuzenleSinifAlani');
    if (sinifAlani) { sinifAlani.hidden = !sinifAcik; }
    if (form.elements.uzmanSinifi) {
      form.elements.uzmanSinifi.disabled = !sinifAcik;
      if (!sinifAcik) { form.elements.uzmanSinifi.value = ''; }
    }
    if (form.elements.rol) { form.elements.rol.disabled = false; }
    uyeDuzenleRolOnayAlaniniGuncelle();
  }

  /* Onay kutusu YALNIZ şu koşulda gerekir: üyede meslek niteliği var VE
     seçili rol kayıtlı rolden farklı. Gizliyken kutu hem `hidden` hem
     `disabled` olur (FormData'ya girmez) ve işareti temizlenir: gizli bir
     onay sonraki bir role taşınmaz. */
  function uyeDuzenleRolOnayiGerekliMi() {
    var form = el('uyeDuzenleForm');
    var duzenle = UI.pilotEkipDuzenle;
    if (!form || !form.elements || !duzenle) { return false; }
    if (String(duzenle.nitelik || '') === '') { return false; }
    var secili = String(form.elements.rol ? form.elements.rol.value : '');
    return !!secili && secili !== String(duzenle.rol || '');
  }

  function uyeDuzenleRolOnayAlaniniGuncelle() {
    var alan = el('uyeDuzenleRolOnayAlani');
    var kutu = el('uyeDuzenleRolOnay');
    var gerekli = uyeDuzenleRolOnayiGerekliMi();
    if (alan) { alan.hidden = !gerekli; }
    if (kutu) {
      kutu.disabled = !gerekli;
      if (!gerekli) { kutu.checked = false; }
    }
  }

  function uyeDuzenleAlanHata(form, alanAdi, mesaj) {
    uyariGoster('uyeDuzenleUyari', mesaj);
    var alan = form && form.elements ? form.elements[alanAdi] : null;
    if (!alan) { return; }
    alan.setAttribute('aria-invalid', 'true');
    if (typeof alan.focus === 'function') {
      try { alan.focus(); } catch (hata) { /* yok say */ }
    }
  }

  /* Düzenleme diyaloğunu açar. Güvenli geri düşüş listesinde (ham tablo
     okuması, `user_id` yok) ve yönetim rolü satırlarında açılmaz. */
  function uyeDuzenleAc(sira) {
    var form = el('uyeDuzenleForm');
    if (!form || !form.elements) { return; }
    if (!pilotEkipGuncellenebilir()) {
      B.bildir('Üye düzenleme yalnız pilot modda ve yetkili hesaplarla kullanılabilir.', 'uyari');
      return;
    }
    var uye = pilotEkipUyesiBul(sira);
    var hedefId = String((uye && uye.userId) || '').trim();
    if (UI.pilotEkipGeriDusus === true || !uye || !UYE_EKLE_UUID.test(hedefId)) {
      B.bildir('Üye bulunamadı; listeyi yenileyin.', 'uyari');
      return;
    }
    if (pilotEkipUyesiYonetimRoluMu(uye)) {
      B.bildir('Yönetim rolündeki hesaplar bu ekrandan düzenlenemez.', 'uyari');
      return;
    }
    UI.pilotEkipDuzenle = {
      sira: Number(sira),
      userId: hedefId,
      adSoyad: String(uye.adSoyad || ''),
      rol: String(uye.rol || ''),
      nitelik: String(uye.nitelik || ''),
      uzmanSinifi: String(uye.uzmanSinifi || ''),
      aktif: uye.aktif === true
    };
    form.reset();
    if (form.elements.adSoyad) { form.elements.adSoyad.value = UI.pilotEkipDuzenle.adSoyad; }
    if (form.elements.rol) { form.elements.rol.value = UI.pilotEkipDuzenle.rol; }
    if (form.elements.uzmanSinifi) {
      form.elements.uzmanSinifi.value = UI.pilotEkipDuzenle.uzmanSinifi;
    }
    uyeDuzenleAlanlari(uye);
    uyariGoster('uyeDuzenleUyari', '');
    alanUyariTemizle(form);
    diyalogAc(el('uyeDuzenleDiyalog'), form.elements.adSoyad);
  }

  /* Kaydetme: YALNIZ DEĞİŞEN alanlar gövdeye girer (sunucu boş gövdeyi
     `degisiklik_yok` ile reddeder; hiçbir şey değişmediyse istek HİÇ
     atılmaz). `uzman_sinifi` sunucuda TEMİZLENEMEZ; boş değer gövdeye hiç
     yazılmaz. `isyeri_idleri`, `osgb_id`, e-posta, parola, nitelik ve belge
     bitişi bu ekrandan GÖNDERİLMEZ. */
  function uyeDuzenleKaydet(form) {
    alanUyariTemizle(form);
    uyariGoster('uyeDuzenleUyari', '');
    if (!pilotEkipGuncellenebilir()) {
      uyariGoster('uyeDuzenleUyari',
        'Üye düzenleme yalnız pilot modda ve yetkili hesaplarla kullanılabilir.');
      return;
    }
    var duzenle = UI.pilotEkipDuzenle;
    if (!duzenle || !duzenle.userId) {
      uyariGoster('uyeDuzenleUyari', 'Düzenlenecek üye bulunamadı; listeyi yenileyin.');
      return;
    }
    var adSoyad = String(form.elements.adSoyad ? form.elements.adSoyad.value : '').trim();
    if (adSoyad.length < 2 || adSoyad.length > 120) {
      uyeDuzenleAlanHata(form, 'adSoyad', 'Ad soyad 2–120 karakter olmalı.');
      return;
    }
    var govde = { hedefUserId: duzenle.userId };
    var degisti = false;
    if (adSoyad !== duzenle.adSoyad) { govde.adSoyad = adSoyad; degisti = true; }
    /* B3 / A-03: nitelikli üyenin rolü ancak AÇIK ONAYLA değişir. Onay
       kutusu işaretlenmeden istek ATILMAZ; sunucu da onaysız isteği
       `rol_degisimi_onay_gerekli` (409) ile reddeder. Onay işaretliyse
       gövdeye `rolDegisimiOnay: true` eklenir → sunucu nitelik türevi
       alanları kontrollü olarak sıfırlar. */
    var rol = String(form.elements.rol ? form.elements.rol.value : '');
    if (rol && rol !== duzenle.rol) {
      if (String(duzenle.nitelik || '') !== '') {
        var rolOnayKutusu = form.elements.rolDegisimiOnay || el('uyeDuzenleRolOnay');
        if (!rolOnayKutusu || rolOnayKutusu.checked !== true) {
          uyeDuzenleAlanHata(form, 'rolDegisimiOnay',
            'Bu üyenin mesleki niteliği tanımlı. Rolü değiştirmek için rol değişikliği onay kutusunu işaretleyin.');
          return;
        }
        govde.rolDegisimiOnay = true;
      }
      govde.rol = rol;
      degisti = true;
    }
    if (duzenle.nitelik === 'isgUzmani') {
      var sinif = String(form.elements.uzmanSinifi ? form.elements.uzmanSinifi.value : '')
        .trim().toUpperCase();
      if (['A', 'B', 'C'].indexOf(sinif) < 0) {
        uyeDuzenleAlanHata(form, 'uzmanSinifi', 'İSG uzmanı için uzman sınıfı (A/B/C) seçin.');
        return;
      }
      if (sinif !== duzenle.uzmanSinifi) { govde.uzmanSinifi = sinif; degisti = true; }
    }
    if (!degisti) {
      uyariGoster('uyeDuzenleUyari',
        'Değişiklik yok: ad soyad, rol veya uzman sınıfı alanlarından birini güncelleyin.');
      return;
    }
    var pilot = ISG.bulut.pilot;
    var dugme = form.querySelector('button[type="submit"]');
    if (dugme) { dugme.disabled = true; }
    var bitir = function () { if (dugme) { dugme.disabled = false; } };
    pilot.ekipUyeGuncelle(govde).then(function (sonuc) {
      bitir();
      if (!sonuc || sonuc.tamam !== true) {
        uyariGoster('uyeDuzenleUyari', 'Üye güncellenemedi; lütfen yeniden deneyin.');
        return null;
      }
      var rolDegisti = !!govde.rol;
      UI.pilotEkipDuzenle = null;
      diyalogKapat(el('uyeDuzenleDiyalog'));
      B.bildir('Üye güncellendi: ' + adSoyad + '.' + (rolDegisti && String(duzenle.nitelik || '') !== ''
        ? ' Rol değişti; mesleki nitelik, uzman sınıfı ve belge bilgisi sıfırlandı.'
        : ''), 'basari');
      return pilotEkipListesiYenile(true);
    }, function (hata) {
      bitir();
      var metin = (typeof pilot.hataMetni === 'function')
        ? pilot.hataMetni(hata) : 'Üye güncellenemedi; lütfen yeniden deneyin.';
      uyariGoster('uyeDuzenleUyari', metin);
      return null;
    });
  }

  /* Durum düğmesi (Pasife al / Aktif et): onaydan sonra YALNIZ `aktif` alanı
     gönderilir. `aktif`, OSGB üyeliğinin (`isg_uyelik`) etkinlik bayrağıdır;
     pasif üye ekip listesinde pasif görünür ve çağıran kapısında etkin
     sayılmaz. İşlem sunucuda denetim izine yazılır. */
  function uyeDurumDegistir(sira) {
    if (!pilotEkipGuncellenebilir()) {
      B.bildir('Üye durumu yalnız pilot modda ve yetkili hesaplarla değiştirilebilir.', 'uyari');
      return;
    }
    var uye = pilotEkipUyesiBul(sira);
    var hedefId = String((uye && uye.userId) || '').trim();
    if (UI.pilotEkipGeriDusus === true || !uye || !UYE_EKLE_UUID.test(hedefId)) {
      B.bildir('Üye bulunamadı; listeyi yenileyin.', 'uyari');
      return;
    }
    if (pilotEkipUyesiYonetimRoluMu(uye)) {
      B.bildir('Yönetim rolündeki hesapların durumu bu ekrandan değiştirilemez.', 'uyari');
      return;
    }
    var yeniAktif = uye.aktif !== true;
    var ad = String(uye.adSoyad || 'Üye');
    onayIste(
      yeniAktif ? 'Üye yeniden etkinleştirilsin mi?' : 'Üye pasife alınsın mı?',
      yeniAktif
        ? ad + ' için OSGB üyeliği yeniden etkin olacak; üye ekip listesinde etkin görünür.'
        : ad + ' için OSGB üyeliği pasif olacak; üye ekip listesinde pasif görünür ve ' +
          'çağıran kapısında etkin sayılmaz. İşlem denetim izine yazılır.',
      function () { uyeDurumKaydet(hedefId, yeniAktif, ad); },
      yeniAktif ? 'Aktif et' : 'Pasife al');
  }

  function uyeDurumKaydet(hedefId, yeniAktif, ad) {
    if (!pilotEkipGuncellenebilir()) {
      B.bildir('Üye durumu yalnız pilot modda ve yetkili hesaplarla değiştirilebilir.', 'uyari');
      return;
    }
    var pilot = ISG.bulut.pilot;
    pilot.ekipUyeGuncelle({ hedefUserId: hedefId, aktif: yeniAktif === true }).then(function (sonuc) {
      if (!sonuc || sonuc.tamam !== true) {
        B.bildir('Üye durumu değiştirilemedi; lütfen yeniden deneyin.', 'hata');
        return null;
      }
      B.bildir(ad + (yeniAktif ? ' etkinleştirildi.' : ' pasife alındı.'), 'basari');
      return pilotEkipListesiYenile(true);
    }, function (hata) {
      var metin = (typeof pilot.hataMetni === 'function')
        ? pilot.hataMetni(hata) : 'Üye durumu değiştirilemedi; lütfen yeniden deneyin.';
      B.bildir(metin, 'hata');
      return null;
    });
  }

  /* FAZ-4.5: parola yenileme diyaloğunun bellekteki durumu ve yazılmış
     geçici parola BIRAKILMAZ: diyalog kapanınca (Vazgeç, X, ESC) hedef ve
     parola alanı temizlenir. Parola hiçbir kayda (bildirim, `localStorage`,
     denetim izi) yazılmaz. */
  function uyeSifreDiyalogDurumunuTemizle() {
    UI.pilotEkipSifre = null;
    var alan = el('uyeSifreGeciciSifre');
    if (alan) { alan.value = ''; }
    uyeSifreA11ySifirla(el('uyeSifreForm'));
    uyariGoster('uyeSifreUyari', '');
  }

  function uyeSifreAlanHata(form, alanAdi, mesaj) {
    uyariGoster('uyeSifreUyari', mesaj);
    var alan = form && form.elements ? form.elements[alanAdi] : null;
    if (!alan) { return; }
    alan.setAttribute('aria-invalid', 'true');
    if (typeof alan.focus === 'function') {
      try { alan.focus(); } catch (hata) { /* yok say */ }
    }
  }

  /* Seçili moda göre geçici parola alanının görünürlüğü ve pasifliği
     güncellenir. `sifirlama_epostasi` modunda alan hem `hidden` hem
     `disabled` olur (FormData'ya girmez; gizli bir parola yanlışlıkla
     gönderilmez) ve yazılmış değer temizlenir. */
  function uyeSifreModAlaniniGuncelle() {
    var form = el('uyeSifreForm');
    if (!form || !form.elements) { return; }
    var mod = String(form.elements.mod ? form.elements.mod.value : '');
    var gecici = mod === 'gecici_sifre';
    var kap = el('uyeSifreSifreAlani');
    if (kap) { kap.hidden = !gecici; }
    if (form.elements.geciciSifre) {
      form.elements.geciciSifre.disabled = !gecici;
      if (!gecici) {
        form.elements.geciciSifre.value = '';
        form.elements.geciciSifre.setAttribute('aria-invalid', 'false');
      }
    }
  }

  /* FAZ-4.5 — Modern Web Guidance v1.0.5
     (accessibility/accessible-error-announcement,
      forms/validate-input-after-interaction): görsel hata durumu CSS'te
     `:user-invalid`, programatik durum `aria-invalid` ile gösterilir. Tarayıcı
     `:user-invalid` için olay yaymadığından köprü, etkileşim olaylarında
     (`blur`/`change`/`input`/`invalid`) seçiciyi sorgular ve işareti AYNI anda
     yazar. Başlangıç değeri `aria-invalid="false"`dır (Firefox/Safari boş
     zorunlu alanı sayfa açılışında geçersiz göstermesin). Seçiciyi
     desteklemeyen ortamda `matches` hata verir ve köprü sessizce devre dışı
     kalır; hata metni yine `#uyeSifreUyari` (`role="alert"`) ile duyurulur. */
  function uyeSifreA11ySifirla(form) {
    if (!form || !form.elements) { return; }
    var adlar = ['mod', 'geciciSifre'];
    for (var i = 0; i < adlar.length; i++) {
      var alan = form.elements[adlar[i]];
      if (alan && typeof alan.setAttribute === 'function') {
        alan.setAttribute('aria-invalid', 'false');
      }
    }
  }

  function uyeSifreKullaniciGecersizMi(alan) {
    if (!alan || typeof alan.matches !== 'function') { return false; }
    try { return alan.matches(':user-invalid') === true; } catch (hata) { return false; }
  }

  /* Dönüş: alan `:user-invalid` ise `true`. `temizle` YALNIZ `input` olayında
     `true` geçilir: işaret yükseltme her etkileşimde, düşürme ise yalnız
     kullanıcı alanı düzenlerken yapılır; böylece istemci/sunucu
     doğrulamasının yazdığı `aria-invalid="true"` (ör. yöntem alanı uyuşmazlığı)
     kullanıcı alanı düzeltmeden SİLİNMEZ. Pasif/gizli parola alanı işaretlenmez. */
  function uyeSifreA11yIsaretle(alan, temizle) {
    if (!alan || typeof alan.getAttribute !== 'function') { return false; }
    var ad = String(alan.name || '');
    if (ad !== 'mod' && ad !== 'geciciSifre') { return false; }
    if (alan.disabled === true) { return false; }
    if (uyeSifreKullaniciGecersizMi(alan)) {
      alan.setAttribute('aria-invalid', 'true');
      return true;
    }
    if (temizle === true) { alan.setAttribute('aria-invalid', 'false'); }
    return false;
  }

  /* Parola yenileme diyaloğunu açar. Hedef satır bellekteki `pilotEkip`
     listesinden SIRAYLA çözülür; `user_id` DOM'a yazılmaz. Güvenli geri
     düşüş listesinde (ham tablo okuması, `user_id` yok) ve yönetim rolü
     satırlarında açılmaz (sunucu da `hedef_kilitli` der). */
  function uyeSifreAc(sira) {
    var form = el('uyeSifreForm');
    if (!form || !form.elements) { return; }
    if (!pilotEkipSifreYenilenebilir()) {
      B.bildir('Parola yenileme yalnız pilot modda ve yetkili hesaplarla kullanılabilir.', 'uyari');
      return;
    }
    var uye = pilotEkipUyesiBul(sira);
    var hedefId = String((uye && uye.userId) || '').trim();
    if (UI.pilotEkipGeriDusus === true || !uye || !UYE_EKLE_UUID.test(hedefId)) {
      B.bildir('Üye bulunamadı; listeyi yenileyin.', 'uyari');
      return;
    }
    if (pilotEkipUyesiYonetimRoluMu(uye)) {
      B.bildir('Yönetim rolündeki hesapların parolası bu ekrandan yenilenemez.', 'uyari');
      return;
    }
    var adSoyad = String(uye.adSoyad || '').trim();
    UI.pilotEkipSifre = {
      sira: Number(sira),
      userId: hedefId,
      adSoyad: adSoyad
    };
    form.reset();
    if (form.elements.mod) { form.elements.mod.value = 'sifirlama_epostasi'; }
    uyeSifreModAlaniniGuncelle();
    var hedef = el('uyeSifreHedef');
    if (hedef) {
      hedef.textContent = adSoyad
        ? adSoyad + ' için yeni parola belirleme bağlantısı e-posta ile gönderilir.'
        : 'Seçili üye için yeni parola belirleme bağlantısı e-posta ile gönderilir.';
    }
    alanUyariTemizle(form);
    uyariGoster('uyeSifreUyari', '');
    uyeSifreA11ySifirla(form);
    diyalogAc(el('uyeSifreDiyalog'), form.elements.mod);
  }

  /* Kaydetme: gövde YALNIZ `hedefUserId`, `mod` ve (yalnız `gecici_sifre`
     modunda) `geciciSifre` taşır; paket beyaz listesi `bulut.js`
     `pilotEkipSifreGovde` içindedir. Parola KIRPILMAZ (kırpma parolayı
     değiştirirdi); yalnız tamamen boş/boşluk olması "verilmemiş" sayılır ve
     o hâlde istek HİÇ atılmaz. Sunucu hata gövdesi TAŞINMAZ (tek kapı:
     `pilot.hataMetni`) ve diyalog açık kalır. */
  function uyeSifreKaydet(form) {
    alanUyariTemizle(form);
    uyariGoster('uyeSifreUyari', '');
    if (!pilotEkipSifreYenilenebilir()) {
      uyariGoster('uyeSifreUyari',
        'Parola yenileme yalnız pilot modda ve yetkili hesaplarla kullanılabilir.');
      return;
    }
    var hedef = UI.pilotEkipSifre;
    if (!hedef || !UYE_EKLE_UUID.test(String(hedef.userId || ''))) {
      uyariGoster('uyeSifreUyari', 'Parolası yenilenecek üye bulunamadı; listeyi yenileyin.');
      return;
    }
    var mod = String(form.elements.mod ? form.elements.mod.value : '');
    if (mod !== 'sifirlama_epostasi' && mod !== 'gecici_sifre') {
      uyeSifreAlanHata(form, 'mod', 'Geçerli bir yenileme yöntemi seçin.');
      return;
    }
    var geciciSifre = '';
    if (mod === 'gecici_sifre') {
      var sifreHam = String(form.elements.geciciSifre ? form.elements.geciciSifre.value : '');
      geciciSifre = (sifreHam.trim() === '') ? '' : sifreHam;
      if (!geciciSifre || geciciSifre.length < UYE_EKLE_SIFRE_MIN ||
        geciciSifre.length > UYE_EKLE_SIFRE_MAKS ||
        UYE_EKLE_BOSLUK.test(geciciSifre) || UYE_EKLE_KONTROL.test(geciciSifre)) {
        uyeSifreAlanHata(form, 'geciciSifre',
          'Geçici şifre 10–72 karakter olmalı ve boşluk içermemelidir.');
        return;
      }
    }
    var pilot = ISG.bulut.pilot;
    var dugme = form.querySelector('button[type="submit"]');
    if (dugme) { dugme.disabled = true; }
    var bitir = function () { if (dugme) { dugme.disabled = false; } };
    var govde = { hedefUserId: hedef.userId, mod: mod };
    if (mod === 'gecici_sifre') { govde.geciciSifre = geciciSifre; }
    pilot.ekipUyeSifreYenile(govde).then(function (sonuc) {
      bitir();
      if (!sonuc || sonuc.tamam !== true || String(sonuc.mod || '') !== mod) {
        uyariGoster('uyeSifreUyari', 'Parola yenilenemedi; lütfen yeniden deneyin.');
        return null;
      }
      /* Parola alanı BAŞARI ANINDA temizlenir; değer bildirime, `localStorage`a
         veya herhangi bir kayda YAZILMAZ. */
      var ad = String(hedef.adSoyad || 'Üye');
      uyeSifreDiyalogDurumunuTemizle();
      diyalogKapat(el('uyeSifreDiyalog'));
      var notu = (sonuc.mod === 'gecici_sifre' || sonuc.sifreDegistirZorunlu === true)
        ? ' Geçici şifre tanımlandı; üye ilk girişte yeni şifresini belirleyecek.'
        : ((sonuc.epostaGonderildi === true)
          ? ' Şifre belirleme bağlantısı e-posta ile gönderildi.'
          : '');
      B.bildir('Parola yenilendi: ' + ad + '.' + notu, 'basari');
      /* Ekip listesinin görünen alanları (ad, rol, durum, işyeri) değişmez;
         bu yüzden liste yeniden OKUNMAZ. */
      return null;
    }, function (hata) {
      bitir();
      var metin = (typeof pilot.hataMetni === 'function')
        ? pilot.hataMetni(hata) : 'Parola yenilenemedi; lütfen yeniden deneyin.';
      uyariGoster('uyeSifreUyari', metin);
      return null;
    });
  }

  /* Pilot ekip listesini buluttan okur (`ISG.ui.pilotEkip`). Yalnız dar
     ekip kapısı açıkken ve pilot oturumda çalışır; aynı anda tek istek
     vardır (çift çizim ikinci istek üretmez). Liste değiştiyse ve #ekip
     ekranı açıksa bir kez yeniden çizilir.

     KAYNAK (FAZ-4.3): birincil kaynak `ekip-uye-listele` Edge Function'ıdır
     (`pilot.ekipUyeListele`): ad soyad, e-posta, durum, rol/nitelik/sınıf,
     belge bitişi, işyeri adları ve ilk/son giriş bilgisi rol/OSGB kapısı ve
     PII süzgeciyle SUNUCUDAN gelir.

     GÜVENLİ GERİ DÜŞÜŞ: uç yayında değilse (HTTP 404) ya da sunucuya hiç
     ulaşılamıyorsa (ağ hatası) mevcut ham tablo okuması (`pilot.ekipListele`)
     kullanılır ve ekranda bilgi notu çizilir (`UI.pilotEkipGeriDusus`).
     Sunucu kararları (401/403/400/5xx) ve zaman aşımı geri düşüşe YOL AÇMAZ;
     sabit hata metniyle gösterilir.

     HATA DURUMU (sessiz boşluk yasağı): okuma başarısız olursa liste BOŞ
     SAYILMAZ. `UI.pilotEkipHata` güvenli hata metnini taşır, `pilotEkipYuklendi`
     false kalır ve #ekip ekranı "Ekip üyesi yok" yerine hata + `Yenile`
     düğmesi gösterir. Metin `pilot.hataMetni`den gelir; sunucu gövdesi ya da
     ham `message` basılmaz. Hata varken çizim başına yeni istek ATILMAZ
     (otomatik yeniden deneme döngüsü yok); kullanıcı `Yenile` ile zorlar. */
  /* Hedef OSGB (FAZ-4.3): sistem yöneticisi için SEÇİLİ OSGB bağlamı; bağlam
     yoksa boş döner ve bulut katmanı oturumdaki OSGB kimliğine düşer.
     osgbMuduru için bağlam zaten yoktur; bulut katmanı gövdeye `osgb_id`
     KOYMAZ ve sunucu kendi OSGB'sini kullanır. */
  function pilotEkipHedefOsgbId() {
    var baglam = null;
    try {
      baglam = (ISG.yetki && typeof ISG.yetki.osgbKapsam === 'function')
        ? ISG.yetki.osgbKapsam() : null;
    } catch (hata) { baglam = null; }
    if (!baglam || typeof baglam !== 'object') { return ''; }
    var kimlik = String(baglam.id || '').trim();
    return UYE_EKLE_UUID.test(kimlik) ? kimlik : '';
  }

  /* Geri düşüş kararı: YALNIZ "uç yok / erişilemedi" (HTTP 404 ya da ağ
     hatası, ya da bu istemci sürümünde uç çağrısı hiç yok). Sunucu kararları
     (401/403/400/5xx) ve zaman aşımı geri düşüşe yol AÇMAZ. */
  function pilotEkipGeriDususGerekliMi(hata) {
    if (!hata || typeof hata !== 'object') { return false; }
    var tur = String(hata.tur || '');
    if (tur === 'ag' || tur === 'uc_yok') { return true; }
    if (tur !== 'http') { return false; }
    return Number(hata.durum || hata.kod || 0) === 404;
  }

  function pilotEkipUcYokHatasi() {
    var hata = new Error('Ekip listesi uç noktası bu istemciyle kullanılamıyor.');
    hata.tur = 'uc_yok';
    return hata;
  }

  /* ---------- Pilot köprüsü: bulut ekip üyesi → yerel hesap kaydı --------

     Pilot modda OSGB ekibinin bir bölümü (`isg_uyelik`) yerel `kullanicilar`
     dizisinde YOKTUR; yalnız bellekteki ekip listesinde (`UI.pilotEkip`)
     durur. İşyeri kaydındaki uzman görevlendirmesi ve onay yetkilisi bu
     hesaplara referans verebildiği için liste hesap kaydına çevrilir.

     SINIRLAR:
       · Liste YALNIZ başarıyla yüklendiğinde (`pilotEkipYuklendi`, hata yok)
         ve YALNIZ kendi OSGB'si için (`UI.pilotEkipOsgb`) kullanılır; başka
         OSGB'nin uzmanı listeye ve onay hesabına GİRMEZ.
       · `userId` yalnız BELLEKTE kalır: `localStorage`a yazılmaz, ekrana
         METİN olarak basılmaz (checkbox/option `value` niteliği kimliği
         taşır; görünen etiket ad soyad + sınıftır).
       · Hesap kaydı veri erişimi, rol ya da yazma yetkisi ÜRETMEZ; yalnız
         onay hesabını (yetki.js) besler. */
  function pilotEkipHesabi(kullaniciId) {
    var kimlik = String(kullaniciId === null || kullaniciId === undefined ? '' : kullaniciId).trim();
    if (!kimlik || !UYE_EKLE_UUID.test(kimlik)) { return null; }
    var ekipOsgb = String(UI.pilotEkipOsgb || '').trim();
    if (!UYE_EKLE_UUID.test(ekipOsgb)) { return null; }
    if (UI.pilotEkipYuklendi !== true || UI.pilotEkipHata) { return null; }
    var ekip = Array.isArray(UI.pilotEkip) ? UI.pilotEkip : [];
    var uye = ekip.filter(function (kayit) {
      return kayit && String(kayit.userId || '').trim().toLowerCase() === kimlik.toLowerCase();
    })[0];
    if (!uye) { return null; }
    var sinif = (typeof ISG.uzmanSinifiKodu === 'function')
      ? ISG.uzmanSinifiKodu(uye.uzmanSinifi) : String(uye.uzmanSinifi || '');
    return {
      id: String(uye.userId),
      adSoyad: String(uye.adSoyad || uye.eposta || 'İsimsiz hesap'),
      eposta: String(uye.eposta || ''),
      rol: String(uye.rol || ''),
      nitelik: String(uye.nitelik || ''),
      uzmanSinifi: sinif,
      kurumId: ekipOsgb,
      aktif: uye.aktif === true,
      /* yetki.js bu işareti görürse hesabın veri erişimini YEREL kapsamdan
         türetmez (erişim `isg_uyelik_isyeri` ile sunucudadır). */
      pilotKaynak: true,
      isyerleri: [],
      tumIsyerleri: false
    };
  }

  /* `kurumId` bu OSGB'ye ait değilse bulut üyesi listelenmez (kurum/osgb_id
     izolasyonu). Yalnız aktif + `isgUzmani` nitelikli + uzman sınıfı geçerli
     üyeler döner (kural tek kaynaktan: `yetki.uzmanNitelikli`). */
  function pilotEkipUzmanHesaplari(kurumId) {
    var kurum = String(kurumId || '').trim().toLowerCase();
    var ekipOsgb = String(UI.pilotEkipOsgb || '').trim().toLowerCase();
    if (!kurum || !ekipOsgb || kurum !== ekipOsgb) { return []; }
    if (UI.pilotEkipYuklendi !== true || UI.pilotEkipHata) { return []; }
    var ekip = Array.isArray(UI.pilotEkip) ? UI.pilotEkip : [];
    var liste = [];
    ekip.forEach(function (uye) {
      if (!uye || String(uye.nitelik || '') !== 'isgUzmani') { return; }
      var hesap = pilotEkipHesabi(uye.userId);
      if (!hesap) { return; }
      var uzmanMi = (ISG.yetki && typeof ISG.yetki.uzmanNitelikli === 'function')
        ? ISG.yetki.uzmanNitelikli(hesap)
        : (hesap.aktif === true && !!hesap.uzmanSinifi);
      if (!uzmanMi) { return; }
      liste.push(hesap);
    });
    return liste;
  }

  /* yetki.js'e salt okunur hesap kaynağı bağlanır. Kaynak yalnız BAŞARIYLA
     yüklenmiş, kendi OSGB'sine ait ekip listesini okur; liste yoksa/hata
     varsa `null` döner (fail-closed → "geçersiz atama" uyarısı). */
  function pilotEkipKaynagiBagla() {
    if (!ISG.yetki || typeof ISG.yetki.atamaHesapKaynagiAyarla !== 'function') { return; }
    ISG.yetki.atamaHesapKaynagiAyarla(pilotEkipHesabi);
  }

  /* Ekip listesi işyeri diyaloğu için gerektiğinde BİR kez sessizce okunur.
     · Okuma başarısız olduysa (`pilotEkipHata`) kendiliğinden tekrar denenmez;
       kullanıcı `#ekip` ekranındaki `Yenile` düğmesini kullanır.
     · Liste başka bir OSGB bağlamı için okunduysa (Sistem Yöneticisi bağlamı
       değişti) o OSGB için bir kez daha okunur: yanlış OSGB'nin uzmanı
       listelenmez. */
  function pilotEkipOtomatikYenile() {
    if (UI.pilotEkipHata) { return; }
    if (pilotEkipOsgbBekleniyor()) { return; }
    var hedef = pilotEkipHedefOsgbId() || pilotEkipOsgbId();
    if (UI.pilotEkipYuklendi === true &&
      String(UI.pilotEkipOsgb || '') === String(hedef || '')) { return; }
    pilotEkipListesiYenile();
  }

  /* Başarılı okumayı arayüze yazar (tek yer). `geriDususMu` true ise liste
     ham tablo okumasından gelmiştir; ekran bilgi notu çizer. `hedefOsgb`
     listenin ait olduğu OSGB'dir (kurum izolasyonunun dayanağı). */
  function pilotEkipListesiUygula(sonuc, geriDususMu, hedefOsgb) {
    /* FAZ-4.5: yanıt geldiğinde OSGB bağlamı değişmişse liste ESKİ OSGB'ye
       aittir ve belleğe YAZILMAZ (yanlış OSGB'nin uzmanı listelenemez). */
    if (String(hedefOsgb || '') !== String(pilotEkipHedefOsgbId() || pilotEkipOsgbId() || '')) {
      return sonuc;
    }
    var yeni = (sonuc && Array.isArray(sonuc.uyeler)) ? sonuc.uyeler : [];
    var geriDusus = geriDususMu === true;
    var yeniOsgb = String(hedefOsgb || '');
    var degisti = JSON.stringify(UI.pilotEkip || []) !== JSON.stringify(yeni) ||
      UI.pilotEkipHata !== '' || UI.pilotEkipGeriDusus !== geriDusus ||
      String(UI.pilotEkipOsgb || '') !== yeniOsgb;
    UI.pilotEkip = yeni;
    UI.pilotEkipHata = '';
    UI.pilotEkipGeriDusus = geriDusus;
    UI.pilotEkipOsgb = yeniOsgb;
    UI.pilotEkipYuklendi = true;
    pilotEkipKaynagiBagla();
    if (degisti && aktifSayfa() === 'ekip') { ciz(); }
    /* FAZ-4.5: `#isyerleri` açıkken liste gelince "Onay yetkilisi uyarıları"
       kartı ve işyeri kartları aynı kaynakla tazelenir; sessiz çizim kullanıcıyı
       sayfa başına atmaz. */
    if (degisti && aktifSayfa() === 'isyerleri') { ciz(true); }
    /* İşyeri diyaloğu açıkken uzman/onay listeleri tazelenir: bulut ekip
       üyeleri ancak şimdi görünür oldu (kullanıcı kırmızı uyarıyla kalmaz). */
    if (degisti && isyeriDiyaloguAcikMi()) { isyeriUzmanListesiniYenile(); }
    return sonuc;
  }

  /* Okuma hatasını güvenli metne çevirir (tek yer): sunucu gövdesi ya da ham
     `message` basılmaz; metin `pilot.hataMetni`den gelir. `hedefOsgb`
     verilmişse ve bağlam bu arada değiştiyse hata yazılmaz (eski OSGB'nin
     hatası yeni bağlamın ekranına düşmez). */
  function pilotEkipHataUygula(hata, hedefOsgb) {
    if (typeof hedefOsgb !== 'undefined' &&
      String(hedefOsgb || '') !== String(pilotEkipHedefOsgbId() || pilotEkipOsgbId() || '')) {
      return;
    }
    var metin = (typeof ISG.bulut.pilot.hataMetni === 'function')
      ? ISG.bulut.pilot.hataMetni(hata)
      : 'Ekip listesi okunamadı; lütfen yeniden deneyin.';
    var degisti = UI.pilotEkipHata !== metin || UI.pilotEkipYuklendi !== false;
    UI.pilotEkipHata = metin;
    UI.pilotEkipYuklendi = false;
    if (degisti && aktifSayfa() === 'ekip') { ciz(); }
  }

  function pilotEkipListesiYenile(zorla) {
    /* FAZ-4.4: liste yenileme, ekleme kapısı KAPALI olsa bile güncelleme
       kapısı açıksa çalışır (güncelleme sonrası tazeleme aynı ekranın
       parçasıdır); iki kapı da kapalıysa istek atılmaz. */
    if (!pilotEkipKullanilabilir() && !pilotEkipGuncellenebilir()) {
      return Promise.resolve(null);
    }
    if (pilotEkipIstegi && !zorla) { return pilotEkipIstegi; }
    var pilot = ISG.bulut.pilot;
    /* Listenin ait olduğu OSGB: istek gövdesi DEĞİŞMEZ (Sistem Yöneticisi için
       seçili bağlam, diğer roller için boş gövde → sunucu kendi OSGB'sini
       kullanır); buradaki değer yalnız kurum izolasyonunun dayanağıdır. */
    var hedefOsgb = pilotEkipHedefOsgbId() || pilotEkipOsgbId();
    var anaOkuma = (typeof pilot.ekipUyeListele === 'function')
      ? pilot.ekipUyeListele(pilotEkipHedefOsgbId())
      : Promise.reject(pilotEkipUcYokHatasi());
    /* FAZ-4.5: uçuşta kalan isteğin tutamacı yalnız kendisi hâlâ güncel
       istekse temizlenir; OSGB değişimiyle başlatılan yeni isteğin tutamacı
       eski yanıt tarafından silinmez. */
    var benimIstek = null;
    benimIstek = anaOkuma.then(function (sonuc) {
      if (pilotEkipIstegi === benimIstek) { pilotEkipIstegi = null; }
      return pilotEkipListesiUygula(sonuc, false, hedefOsgb);
    }, function (hata) {
      if (!pilotEkipGeriDususGerekliMi(hata) || typeof pilot.ekipListele !== 'function') {
        if (pilotEkipIstegi === benimIstek) { pilotEkipIstegi = null; }
        pilotEkipHataUygula(hata, hedefOsgb);
        return null;
      }
      /* Geri düşüş: ham tablo okuması (ad/e-posta/user_id TAŞIMAZ). Bu okuma
         da düşerse hata onun hatasıdır ve sabit metinle gösterilir. */
      return pilot.ekipListele().then(function (sonuc) {
        if (pilotEkipIstegi === benimIstek) { pilotEkipIstegi = null; }
        return pilotEkipListesiUygula(sonuc, true, hedefOsgb);
      }, function (yedekHata) {
        if (pilotEkipIstegi === benimIstek) { pilotEkipIstegi = null; }
        pilotEkipHataUygula(yedekHata, hedefOsgb);
        return null;
      });
    });
    pilotEkipIstegi = benimIstek;
    return pilotEkipIstegi;
  }

  /* ---------- Bulut eşitleme arayüzü ---------- */

  function bulutVarMi() {
    return !!(ISG.bulut && typeof ISG.bulut.ozet === 'function');
  }

  /* FAZ-3.5 / B-4: pilot mod etkin mi? Pilot modda ESKİ bulut ayarı (proje
     adresi + anon anahtar + oda) kullanılmaz: veri erişimi pilot oturumun
     Bearer access_token'ı ile pilot tablolara gider. Bu yüzden ayar formu
     gizlenir, "Bağlan" düğmesi kapatılır ve gönderim reddedilir. Pilot dışı
     kurulumda davranış değişmez. */
  function bulutPilotModu() {
    return !!(bulutVarMi() && ISG.bulut.pilot &&
      typeof ISG.bulut.pilot.modu === 'function' && ISG.bulut.pilot.modu());
  }

  /* Hesaplar diğer cihazlarda ancak ortak kayda yazılınca geçerli olur: yeni
     hesap burada gönderilmezse kullanıcının kendi bilgisayarı onu hiç görmez ve
     giriş "kullanıcı bulunamadı" ile reddedilir. Yazma beklemeden tetiklenir;
     eşitleme sürüyorsa kısa aralıklarla yeniden denenir. Ulaşılamazsa açıkça
     bildirilir — kullanıcı diğer cihazda hata arayana kadar sorunu bilmez. */
  function hesapBulutaGonder(ne) {
    if (!bulutVarMi()) { return; }
    var BUL = ISG.bulut;
    if (typeof BUL.gonder !== 'function') { return; }
    if (typeof BUL.hazirMi === 'function' && !BUL.hazirMi()) { return; }
    var deneme = 0;
    function uyarsin() {
      B.bildir(ne + ' yalnızca bu cihaza yazıldı; ortak kayda gönderilemedi. ' +
        'İnternet bağlantısını kurup Ayarlar → Ortak Kayıt eşitlemenizi isteyin.', 'uyari');
    }
    function yolla() {
      deneme += 1;
      var soz;
      try { soz = BUL.gonder(false); } catch (hata) { soz = Promise.reject(hata); }
      Promise.resolve(soz).then(function (basarili) {
        if (basarili) { return; }
        if (deneme < 4) { setTimeout(yolla, 700); return; }
        uyarsin();
      }, function () {
        if (deneme < 4) { setTimeout(yolla, 700); return; }
        uyarsin();
      });
    }
    yolla();
  }

  function bulutAlanlari() {
    return {
      url: el('bulutUrl'),
      anahtar: el('bulutAnahtar'),
      oda: el('bulutOda'),
      aralik: el('bulutAralik'),
      otomatik: el('bulutOtomatik'),
      yukari: el('bulutYukari'),
      uyari: el('bulutUyari'),
      durum: el('bulutDurumSatir'),
      sql: el('bulutSql'),
      kes: el('bulutKes'),
      simdi: el('bulutSimdi'),
      kimlikNotu: el('bulutKimlikNotu'),
      pilotNotu: el('bulutPilotNotu'),
      ayarNotu: el('bulutAyarNotu'),
      kurulumNotu: el('bulutKurulumNotu'),
      form: el('bulutForm')
    };
  }

  function bulutDurumYaz(bilgi) {
    var a = bulutAlanlari();
    var acik = bulutVarMi() && ISG.bulut.hazirMi();
    /* Siteye gömülü kimlik varsa kullanıcıya "ayar girmenize gerek yok"
       bilgisi gösterilir; bağlantıyı elle kesmişse gizlenir. */
    if (a.kimlikNotu && bulutVarMi() && typeof ISG.bulut.kimlikVarMi === 'function') {
      a.kimlikNotu.hidden = !(ISG.bulut.kimlikVarMi() && !ISG.bulut.kimlikKapaliMi());
    }
    /* FAZ-3.5 / B-4: pilot modda eski ayar yolu (adres + anon anahtar + oda)
       gösterilmez. Yerine pilot notu açılır; tanıtım metni ve "Supabase
       tablosu" kurulum notu da gizlenir çünkü pilot şemada o tablo yoktur. */
    var pilotMod = bulutPilotModu();
    if (a.pilotNotu) { a.pilotNotu.hidden = !pilotMod; }
    if (pilotMod) {
      if (a.kimlikNotu) { a.kimlikNotu.hidden = true; }
      if (a.ayarNotu) { a.ayarNotu.hidden = true; }
      if (a.kurulumNotu) { a.kurulumNotu.hidden = true; }
    }
    /* Erişilebilirlik: pilot diyaloğunda form alanı yoktur; diyaloğun tek
       gövde metni pilot notudur ve `aria-describedby` ile bağlanır ki ekran
       okuyucu diyalog açılır açılmaz notu okusun. Pilot dışı kurulumda
       öznitelik eklenmez. */
    var bulutDiyalogEl = el('bulutDiyalog');
    if (bulutDiyalogEl) {
      if (pilotMod) { bulutDiyalogEl.setAttribute('aria-describedby', 'bulutPilotNotu'); }
      else if (bulutDiyalogEl.getAttribute('aria-describedby') === 'bulutPilotNotu') {
        bulutDiyalogEl.removeAttribute('aria-describedby');
      }
    }
    if (a.sql && !a.sql.textContent && bulutVarMi()) {
      a.sql.textContent = ISG.bulut.sqlMetni();
    }
    if (a.durum) {
      var metin = 'Durum: ' + ((bilgi && bilgi.metin) || 'yerel kayıt açık') +
        (bilgi && bilgi.ayrinti ? ' · ' + bilgi.ayrinti : '');
      /* Eşitleme sağlığı: başka cihazla yakalanan eşzamanlı değişiklik ve
         ağ hataları yüzünden yavaşlayan yoklama burada görünür. Böylece
         "kayıtlar neden değişmedi" sorusu tek satırda cevap bulur. */
      if (acik && typeof ISG.bulut.istatistik === 'function') {
        var olcu = ISG.bulut.istatistik();
        var saglik = [];
        if (olcu.cakisma > 0) {
          saglik.push(B.sayi(olcu.cakisma) + ' eşzamanlı değişiklik birleştirildi');
        }
        if (olcu.ardicHata > 0 && olcu.etkinAralik > 0) {
          saglik.push('yeniden deneme ' + B.sayi(olcu.etkinAralik) + ' sn sonra');
        }
        if (saglik.length) { metin += ' · ' + saglik.join(' · '); }
      }
      a.durum.textContent = metin;
    }
    if (a.kes) { a.kes.hidden = !acik; }
    if (a.simdi) { a.simdi.hidden = !acik; }
    var yukariSatiri = a.yukari && a.yukari.parentNode;
    if (yukariSatiri) { yukariSatiri.hidden = acik; }
    if (a.form) {
      var gonder = a.form.querySelector('button[type="submit"]');
      if (gonder) {
        /* Pilot modda "Bağlan"/"Ayarları kaydet" yolu kapalıdır (B-4). */
        gonder.hidden = pilotMod;
        gonder.textContent = acik ? 'Ayarları kaydet' : 'Bağlan';
      }
      var izgara = a.form.querySelector('.form-izgara');
      if (izgara) { izgara.hidden = pilotMod; }
    }
  }

  function bulutAc() {
    var a = bulutAlanlari();
    if (!bulutVarMi()) {
      B.bildir('Bulut modülü yüklenemedi; sayfayı yenileyin.', 'hata');
      return;
    }
    var ayar = ISG.bulut.ayar();
    if (a.uyari) { a.uyari.hidden = true; a.uyari.textContent = ''; }
    if (a.url) { a.url.value = (ayar && ayar.url) || ''; }
    if (a.anahtar) { a.anahtar.value = (ayar && ayar.anahtar) || ''; }
    if (a.oda) { a.oda.value = (ayar && ayar.oda) || ''; }
    if (a.aralik) { a.aralik.value = String((ayar && ayar.aralik) || 20); }
    if (a.otomatik) { a.otomatik.checked = !ayar || ayar.otomatik !== false; }
    if (a.yukari) { a.yukari.checked = false; }
    bulutDurumYaz(ISG.bulut.ozet());
    var diyalog = el('bulutDiyalog');
    /* Pilot modda form alanları gizli olduğu için odak gizli bir alana
       verilmez; diyaloğun kapatma düğmesi odaklanır (klavye erişimi korunur). */
    var odak = a.url;
    if (bulutPilotModu()) {
      odak = (diyalog && diyalog.querySelector('[data-kapat]')) || null;
    }
    diyalogAc(diyalog, odak);
  }

  function bulutDugmeleriKapali(kapali) {
    var diyalog = el('bulutDiyalog');
    if (!diyalog) { return; }
    Array.prototype.forEach.call(diyalog.querySelectorAll('.diyalog-eylem button'), function (dugme) {
      dugme.disabled = !!kapali;
    });
  }

  function bulutGirdisi(form) {
    var a = bulutAlanlari();
    return {
      url: String((form.elements.url && form.elements.url.value) || ''),
      anahtar: String((form.elements.anahtar && form.elements.anahtar.value) || ''),
      oda: String((form.elements.oda && form.elements.oda.value) || ''),
      aralik: String((form.elements.aralik && form.elements.aralik.value) || ''),
      otomatik: !!(a.otomatik && a.otomatik.checked)
    };
  }

  function bulutDogrula(girdi) {
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(girdi.url.trim())) {
      return 'Proje adresi https://xxxx.supabase.co biçiminde olmalı.';
    }
    if (girdi.anahtar.trim().length < 20) {
      return 'Anon anahtar eksik ya da çok kısa görünüyor; Supabase panelinden kopyalayın.';
    }
    if (!/[a-z0-9]/i.test(girdi.oda.replace(/[^a-z0-9]+/gi, ''))) {
      return 'Oda kodu en az bir harf ya da rakam içermeli (örn. isg-merkez).';
    }
    return '';
  }

  /* yukari = true: bu cihazdaki kayıtlar öncelikli olarak birleştirilir,
     false: buluttaki veri öncelikli olarak birleştirilir. Hiçbir kayıt silinmez. */
  function bulutBaglanIslemi(form, yukari) {
    if (!bulutVarMi()) {
      B.bildir('Bulut modülü yüklenemedi; sayfayı yenileyin.', 'hata');
      return;
    }
    /* FAZ-3.5 / B-4: pilot modda eski bulut ayarı yazılmaz. `baglan()` da
       aynı kapıyı uygular (hiçbir şey yazmaz, istek atmaz); buradaki kapı
       kullanıcıya erken ve anlaşılır uyarı verir. */
    if (bulutPilotModu()) {
      uyariGoster('bulutUyari',
        'Pilot modda ortak kayıt ayarları elle girilmez; oturum açtığınızda kayıtlar güvenli bağlantıyla eşitlenir.');
      return;
    }
    var girdi = bulutGirdisi(form);
    var hata = bulutDogrula(girdi);
    if (hata) { uyariGoster('bulutUyari', hata); return; }

    var a = bulutAlanlari();
    if (a.uyari) { a.uyari.hidden = true; a.uyari.textContent = ''; }
    if (a.durum) { a.durum.textContent = 'Durum: buluta bağlanıyor…'; }
    bulutDugmeleriKapali(true);

    ISG.bulut.baglan(girdi, !!yukari).then(function () {
      bulutDugmeleriKapali(false);
      var bilgi = ISG.bulut.ozet();
      bulutDurumYaz(bilgi);
      kayitDurumuCiz();
      /* B-2 (ek): kapı `hata` bayrağıdır, aşama değil. Yazmanın durduğu ama
         aşamanın 'hazir' kaldığı durumlar (`bulut.js` `ozet()`) yalnız bu
         bayrakla görünür olur. Eski koşul yüzünden uyarı hiç açılmıyor,
         diyalog kapanıyor ve hiçbir veri yazılmadığı hâlde "Bulut bağlandı"
         bildirimi gösteriliyordu (sessiz veri kaybı algısı). */
      if (bilgi.hata) {
        uyariGoster('bulutUyari', bilgi.ayrinti || 'Bulut bağlantısı kurulamadı.');
        return;
      }
      diyalogKapat(el('bulutDiyalog'));
      B.bildir(yukari
        ? 'Bulut bağlandı; bu cihazdaki kayıtlar öncelikli olarak birleştirildi.'
        : 'Bulut bağlandı; ortak kayıtlar birleştirilerek bu cihaza indirildi.', 'basari');
      ciz();
    });
  }

  function bulutSimdiIslemi() {
    if (!bulutVarMi() || !ISG.bulut.hazirMi()) { return; }
    var a = bulutAlanlari();
    if (a.uyari) { a.uyari.hidden = true; a.uyari.textContent = ''; }
    if (a.durum) { a.durum.textContent = 'Durum: eşitleniyor…'; }
    bulutDugmeleriKapali(true);
    ISG.bulut.senkronla(true).then(function () {
      bulutDugmeleriKapali(false);
      var bilgi = ISG.bulut.ozet();
      bulutDurumYaz(bilgi);
      kayitDurumuCiz();
      /* B-2: yalnız 'hata' aşaması değil, `hata: true` döndüren her durum
         kalıcı uyarı kutusuna yazılır (ör. doğrulanamayan bulut durumu).
         Eski koşul yüzünden uyarı hiç açılmıyor ve kullanıcı eşitlemenin
         başarılı olduğunu sanıyordu. */
      if (bilgi.hata) {
        uyariGoster('bulutUyari', bilgi.ayrinti || 'Eşitleme tamamlanamadı.');
        return;
      }
      ciz();
    });
  }

  function bulutKesIslemi() {
    onayIste('Bulut bağlantısı kesilsin mi?',
      'Bu cihaz buluta yazmayı bırakır. Yerel kayıtlar silinmez, veriler bu cihazda kalır.',
      function () {
        if (bulutVarMi()) { ISG.bulut.kapat(); }
        bulutDurumYaz(bulutVarMi() ? ISG.bulut.ozet() : null);
        diyalogKapat(el('bulutDiyalog'));
        kayitDurumuCiz();
        B.bildir('Bulut bağlantısı kesildi; yerel kayıt sürüyor.', 'basari');
        ciz();
      }, 'Bağlantıyı kes');
  }

  /* Giriş öncesi bulut: yalnızca eşitleme katmanı çalıştırılır; ayar düğmeleri
     ve durum çubuğu giriş sonrası `bulutBagla` içinde bağlanır. Kullanıcı
     hesapları ortak kayıtta tutulduğu için yeni bir tarayıcı/uygulamada hesap
     listesi ancak buluttan çekilerek görünür (bkz. giris.js -> hesabıBulutlaAra).
     `baslat` yinelenmeye dayanıklıdır: bağlama tek kez yapılır, zamanlayıcılar
     yeniden kurulur. */
  function erkenBulutBaslat() {
    if (!bulutVarMi()) { return; }
    try {
      ISG.bulut.baslat();
    } catch (hata) {
      if (global.console && typeof global.console.error === 'function') {
        global.console.error('[bulut:giris-oncesi]', hata);
      }
    }
  }

  function bulutBagla() {
    var sql = el('bulutSql');
    if (sql && bulutVarMi()) { sql.textContent = ISG.bulut.sqlMetni(); }

    formuBagla('bulutForm', function (form) {
      var a = bulutAlanlari();
      bulutBaglanIslemi(form, !!(a.yukari && a.yukari.checked));
    });
    var simdi = el('bulutSimdi');
    if (simdi) { simdi.addEventListener('click', bulutSimdiIslemi); }
    var kes = el('bulutKes');
    if (kes) { kes.addEventListener('click', bulutKesIslemi); }

    if (!bulutVarMi()) { return; }

    ISG.bulut.abone(function () {
      kayitDurumuCiz();
      bulutDurumYaz(ISG.bulut.ozet());
    });
    ISG.bulut.baslat();
    kayitDurumuCiz();
  }

  /* ---------- Formlar ---------- */

  function formuBagla(formId, isleyici) {
    var form = el(formId);
    if (!form) { return; }
    form.addEventListener('submit', function (olay) {
      olay.preventDefault();
      try {
        isleyici(form);
      } catch (hata) {
        /* Kayıt olmazsa düğme ölü görünmesin: sebep ekranda ve konsolda yazılır. */
        if (global.console && global.console.error) {
          global.console.error('[form:' + formId + ']', hata);
        }
        B.bildir('Kayıt yapılamadı: ' + ((hata && hata.message) || 'beklenmeyen hata'), 'hata');
      }
    });
  }

  /* FAZ-3.2: işyeri kaydı pilot modda gerçek tabloya da yazılır
     (`isg_isyeri`) ve denetim izi bırakılır (`isg_denetim_iz`; `modul:
     'isyeri'`, `tur: 'ekle'|'duzenle'`, `zaman` gönderilmez). Yerel kayıt her
     zaman korunur; bulut yazımı başarısızsa kullanıcıya SABİT METİNLİ uyarı
     gider (sunucu gövdesi taşınmaz). Eski modda çağrı hiç yapılmaz. */
  function pilotIsyeriYazTetikle(kaydedilen, tur) {
    var b = ISG.bulut;
    var pilot = b && b.pilot;
    if (!pilot || typeof pilot.isyeriKaydet !== 'function') { return; }
    if (typeof pilot.modu !== 'function' || !pilot.modu()) { return; }
    if (typeof pilot.oturumVar !== 'function' || !pilot.oturumVar()) { return; }
    pilot.isyeriKaydet(kaydedilen, tur).then(function () {}, function (hata) {
      var metin = typeof pilot.hataMetni === 'function'
        ? pilot.hataMetni(hata)
        : 'Ortak kayda erişilemedi; kayıt bu cihazda tutuluyor.';
      B.bildir('İşyeri bu cihaza kaydedildi; ortak kayda yazılamadı. ' + metin, 'uyari');
    });
  }

  /* FAZ-4.4: modül senkronizasyonu (`isg_personel`, `isg_dosya_kontrol`,
     `isg_calisma_plani`). Yerel kayıt/silme her zaman ÖNCE ve anında yapılır;
     bulut isteği arka planda tetiklenir, kullanıcıyı bloklamaz. Hata gelirse
     yerel veri korunur; kullanıcıya yalnız `hataMetni` (sabit, sunucu gövdesi
     taşımayan metin) gösterilir. Pilot mod kapalı ya da oturum yoksa hiç istek
     atılmaz. Denetim izi hatası (K-17) bulut katmanında yutulur. */
  function pilotModulHazirMi(pilot) {
    if (!pilot) { return false; }
    if (typeof pilot.modu !== 'function' || !pilot.modu()) { return false; }
    if (typeof pilot.oturumVar !== 'function' || !pilot.oturumVar()) { return false; }
    return true;
  }

  function pilotModulHataMetni(pilot, hata) {
    try {
      if (pilot && typeof pilot.hataMetni === 'function') {
        var metin = pilot.hataMetni(hata);
        if (typeof metin === 'string' && metin) { return metin; }
      }
    } catch (yok) { /* sabit yedeğe düş */ }
    return 'Ortak kayda erişilemedi; kayıt bu cihazda tutuluyor.';
  }

  function pilotModulKaydetTetikle(pilot, metod, kayit, tur, etiket) {
    if (!pilotModulHazirMi(pilot) || typeof pilot[metod] !== 'function') { return; }
    if (!kayit || !kayit.id) { return; }
    var istek;
    try {
      istek = (tur === 'duzenle' || tur === 'ekle')
        ? pilot[metod](kayit, tur)
        : pilot[metod](kayit);
    } catch (hata) {
      B.bildir(etiket + ' bu cihaza kaydedildi; ortak kayda yazılamadı. ' +
        pilotModulHataMetni(pilot, hata), 'uyari');
      return;
    }
    Promise.resolve(istek).then(function () {}, function (hata) {
      B.bildir(etiket + ' bu cihaza kaydedildi; ortak kayda yazılamadı. ' +
        pilotModulHataMetni(pilot, hata), 'uyari');
    });
  }

  function pilotModulSilTetikle(pilot, metod, id, etiket) {
    if (!pilotModulHazirMi(pilot) || typeof pilot[metod] !== 'function') { return; }
    if (id === undefined || id === null || String(id) === '') { return; }
    var istek;
    try {
      istek = pilot[metod](String(id));
    } catch (hata) {
      B.bildir(etiket + ' bu cihazda silindi; ortak kayıttan silinemedi. ' +
        pilotModulHataMetni(pilot, hata), 'uyari');
      return;
    }
    Promise.resolve(istek).then(function (sonuc) {
      /* K-20: 0 satır → satır başka cihazda güncellenmişse yerel depoya geri
         yazılmıştır. Arayüz sessizce tazelenir; kullanıcıya sabit bilgi
         mesajı gösterilir, yerel kayıt silinmiş gibi davranılmaz. */
      if (sonuc && sonuc.geriYazildi) {
        ciz();
        B.bildir('Bu kayıt başka cihazda güncellendiği için silinmedi.', 'bilgi');
      }
    }, function (hata) {
      B.bildir(etiket + ' bu cihazda silindi; ortak kayıttan silinemedi. ' +
        pilotModulHataMetni(pilot, hata), 'uyari');
    });
  }

  function pilotPersonelYazTetikle(kaydedilen, tur) {
    var b = ISG.bulut;
    pilotModulKaydetTetikle(b && b.pilot, 'personelKaydet', kaydedilen, tur, 'Personel kaydı');
  }
  function pilotDosyaYazTetikle(kaydedilen, tur) {
    var b = ISG.bulut;
    pilotModulKaydetTetikle(b && b.pilot, 'dosyaKaydet', kaydedilen, tur, 'Kontrol maddesi');
  }
  function pilotPlanYazTetikle(kaydedilen, tur) {
    var b = ISG.bulut;
    pilotModulKaydetTetikle(b && b.pilot, 'planKaydet', kaydedilen, tur, 'Plan faaliyeti');
  }

  function pilotPersonelSilTetikle(id) {
    var b = ISG.bulut;
    pilotModulSilTetikle(b && b.pilot, 'personelSil', id, 'Personel kaydı');
  }
  function pilotDosyaSilTetikle(id) {
    var b = ISG.bulut;
    pilotModulSilTetikle(b && b.pilot, 'dosyaSil', id, 'Kontrol maddesi');
  }
  function pilotPlanSilTetikle(id) {
    var b = ISG.bulut;
    pilotModulSilTetikle(b && b.pilot, 'planSil', id, 'Plan faaliyeti');
  }

  /* Toplu ekle/sil sonrası oluşan kayıt kimliklerini tek tek senkronlar. */
  function pilotModulKayitlariniTetikle(pilot, metod, idler, liste, etiket) {
    if (!pilotModulHazirMi(pilot)) { return; }
    var hesap = veri();
    (idler || []).forEach(function (id) {
      var kayit = (hesap[liste] || []).filter(function (k) {
        return k && String(k.id) === String(id);
      })[0];
      if (kayit) { pilotModulKaydetTetikle(pilot, metod, kayit, 'ekle', etiket); }
    });
  }

  function pilotPlanDurumTetikle(id) {
    var plan = (veri().planlar || []).filter(function (p) { return p.id === id; })[0];
    if (plan) { pilotPlanYazTetikle(plan, 'duzenle'); }
  }

  /* FAZ-4.4: kapsam okuması (osgb/işyeri/atama) tamamlandıktan sonra modül
     tabloları sırayla okunur ve yerele eşitlenir. K-16: `isg_sablon` yalnız
     OKUNUR (yazma/silme yoluna hiç girilmez); diğer üç tablo `modulEsitle`
     ile birleştirilir. Hata sessiz geçilir (durum satırı zaten bilgi verir). */
  function pilotModulEsitligiTetikle(pilot) {
    if (!pilotModulHazirMi(pilot)) { return; }
    var tablolar = ['isg_sablon', 'isg_personel', 'isg_dosya_kontrol', 'isg_calisma_plani'];
    var degisen = 0;

    function oku(tablo) {
      if (tablo === 'isg_sablon') {
        if (typeof pilot.modulEsitle === 'function') {
          return Promise.resolve(pilot.modulEsitle(tablo)).then(function (sonuc) {
            return sonuc;
          }, function () {
            /* Gerçek bulut katmanı şablonu henüz modül eşitlemesine almıyorsa
               yalnız okuma yolu (`listele`) kullanılır; yazma asla yapılmaz. */
            if (typeof pilot.listele === 'function') {
              return pilot.listele(tablo, '?select=*');
            }
            return null;
          });
        }
        if (typeof pilot.listele === 'function') {
          return pilot.listele(tablo, '?select=*');
        }
        return null;
      }
      if (typeof pilot.modulEsitle !== 'function') { return null; }
      return pilot.modulEsitle(tablo);
    }

    function adim(i) {
      if (i >= tablolar.length) {
        if (degisen > 0) { ciz(); }
        return;
      }
      var istek;
      try { istek = oku(tablolar[i]); } catch (hata) { istek = null; }
      Promise.resolve(istek).then(function (sonuc) {
        if (sonuc && Number(sonuc.degisen) > 0) { degisen += Number(sonuc.degisen); }
      }, function () { /* sessiz */ }).then(function () { adim(i + 1); });
    }

    adim(0);
  }

  function formlariBagla() {
    formuBagla('kullaniciForm', kullaniciKaydetIsle);

    /* FAZ-4.1: pilot ekip üyesi ekleme formu. Üye tipi değişince dinamik
       alanlar (uzman sınıfı / belge bitişi) güncellenir; `aria-invalid`
       işareti düzeltilen alandan kaldırılır. */
    formuBagla('uyeEkleForm', uyeEkleKaydet);
    var uyeEkleForm = el('uyeEkleForm');
    if (uyeEkleForm) {
      if (uyeEkleForm.elements.rol) {
        uyeEkleForm.elements.rol.addEventListener('change', function () {
          uyeEkleAlanlari(String(uyeEkleForm.elements.rol.value || ''));
        });
      }
      uyeEkleForm.addEventListener('input', function (olay) {
        var hedef = olay.target;
        if (hedef && hedef.getAttribute && hedef.getAttribute('aria-invalid') === 'true') {
          hedef.removeAttribute('aria-invalid');
        }
      });
    }

    /* FAZ-4.4: pilot ekip üyesi düzenleme formu. Hedef üye bellekte tutulur
       (`UI.pilotEkipDuzenle`); düzeltilen alandan `aria-invalid` işareti
       kaldırılır. */
    formuBagla('uyeDuzenleForm', uyeDuzenleKaydet);
    var uyeDuzenleForm = el('uyeDuzenleForm');
    if (uyeDuzenleForm) {
      uyeDuzenleForm.addEventListener('input', function (olay) {
        var hedef = olay.target;
        if (hedef && hedef.getAttribute && hedef.getAttribute('aria-invalid') === 'true') {
          hedef.removeAttribute('aria-invalid');
        }
      });
      /* B3 / A-03: rol seçimi değişince onay kutusunun görünürlüğü ve
         pasifliği güncellenir (nitelikli üyede rol değişimi açık onay ister). */
      if (uyeDuzenleForm.elements.rol) {
        uyeDuzenleForm.elements.rol.addEventListener('change', function () {
          uyeDuzenleRolOnayAlaniniGuncelle();
          var kutu = uyeDuzenleForm.elements.rolDegisimiOnay;
          if (kutu && kutu.getAttribute('aria-invalid') === 'true') {
            kutu.removeAttribute('aria-invalid');
          }
        });
      }
    }

    /* FAZ-4.5: pilot ekip üyesi parola yenileme formu. Mod değişince geçici
       parola alanının görünürlüğü/pasifliği güncellenir; `aria-invalid`
       işareti `:user-invalid` köprüsüyle senkron tutulur. ESC ile kapanma
       (yerel iptal) `close` olayında hedefi ve yazılmış parolayı temizler. */
    formuBagla('uyeSifreForm', uyeSifreKaydet);
    var uyeSifreForm = el('uyeSifreForm');
    if (uyeSifreForm) {
      if (uyeSifreForm.elements.mod) {
        uyeSifreForm.elements.mod.addEventListener('change', function () {
          uyeSifreModAlaniniGuncelle();
          uyariGoster('uyeSifreUyari', '');
        });
      }
      /* `aria-invalid` ↔ `:user-invalid` köprüsü: `invalid` yayılmaz (capture
         gerekir), `blur` da yayılmaz; `input` düşürme yapabilen tek olaydır. */
      var sifreA11yKopru = function (olay) {
        uyeSifreA11yIsaretle(olay.target, olay.type === 'input');
      };
      uyeSifreForm.addEventListener('blur', sifreA11yKopru, true);
      uyeSifreForm.addEventListener('change', sifreA11yKopru, true);
      uyeSifreForm.addEventListener('invalid', sifreA11yKopru, true);
      uyeSifreForm.addEventListener('input', sifreA11yKopru);
    }
    var uyeSifreDiyalog = el('uyeSifreDiyalog');
    if (uyeSifreDiyalog) {
      uyeSifreDiyalog.addEventListener('close', function () {
        uyeSifreDiyalogDurumunuTemizle();
      });
    }

    /* P0-B.1: nitelik değişince belge alanlarının görünürlüğü ve pasifliği
       güncellenir. Düzeltilen alandan `aria-invalid` işareti de kaldırılır:
       hata yalnız gönderim anında duyurulur, kullanıcı yazarken değil. */
    var kullaniciForm = el('kullaniciForm');
    if (kullaniciForm) {
      if (kullaniciForm.elements.nitelik) {
        kullaniciForm.elements.nitelik.addEventListener('change', function () {
          kullaniciBelgeAlanlari(kullaniciForm.elements.nitelik.value, kullaniciSifreModu);
        });
      }
      kullaniciForm.addEventListener('input', function (olay) {
        var hedef = olay.target;
        if (hedef && hedef.getAttribute && hedef.getAttribute('aria-invalid') === 'true') {
          hedef.removeAttribute('aria-invalid');
        }
      });
    }

    /* "Tüm işyerleri" seçilirse tek tek işyeri işaretleri anlamsızlaşır. */
    var yetkiKutulari = el('kullaniciIsyerleri');
    if (yetkiKutulari) {
      yetkiKutulari.addEventListener('change', function (olay) {
        var kutu = olay.target;
        if (!kutu || kutu.value !== '__tumu') { return; }
        Array.prototype.forEach.call(yetkiKutulari.querySelectorAll('.kullanici-isyeri'), function (diger) {
          if (diger !== kutu) { diger.disabled = kutu.checked; }
        });
      });
    }

    formuBagla('kurumForm', function (form) {
      var deger = form.elements.kurum.value.trim();
      if (!deger) { uyariGoster('kurumUyari', 'Kurum adı zorunlu.'); return; }
      D.ayarKaydet({ kurum: deger });
      diyalogKapat(el('kurumDiyalog'));
      B.bildir('Kurum adı güncellendi.', 'basari');
      ciz();
    });

    /* Kurum değişince A′ görevlendirme listesi yenilenir. */
    if (el('isyeriKurum')) {
      el('isyeriKurum').addEventListener('change', isyeriUzmanListesiniYenile);
    }

    formuBagla('isyeriForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.ad) { uyariGoster('isyeriUyari', 'İşyeri adı zorunlu.'); return; }
      var calisan = Number(veriForm.calisanSayisi);
      var mevcutKayit = veriForm.id ? (veri().isyerleri || []).filter(function (isyeri) { return isyeri.id === veriForm.id; })[0] : null;
      /* O-1: görevlendirme bitiş tarihi doğrulaması kayıttan ÖNCE gelir; hata
         varsa kayıt yazılmaz ve diyalog açık kalır. */
      var atamaHatasi = isyeriAtamaTarihHatasi(mevcutKayit);
      if (atamaHatasi) { uyariGoster('isyeriUyari', atamaHatasi); return; }
      var kaydedilen = D.isyeriKaydet({
        id: veriForm.id || '',
        ad: veriForm.ad,
        tehlikeSinifi: veriForm.tehlikeSinifi || 'tehlikeli',
        calisanSayisi: isNaN(calisan) ? 0 : Math.max(0, calisan),
        sgkSicil: veriForm.sgkSicil || '',
        yetkili: veriForm.yetkili || '',
        adres: veriForm.adres || '',
        sektor: veriForm.sektor || '',
        kurumId: veriForm.kurumId || '',
        ana: form.elements.ana.checked,
        uzmanGorevlendirmeleri: isyeriUzmanAtamalari(mevcutKayit),
        onayYetkilisiId: veriForm.onayYetkilisiId || ''
      });
      /* FAZ-3.2: pilot modda gerçek tablo yazımı (`isg_isyeri`) + denetim izi.
         Yerel kayıt yukarıda tamamlandı; bu çağrı ondan bağımsız çalışır. */
      pilotIsyeriYazTetikle(kaydedilen, mevcutKayit ? 'duzenle' : 'ekle');
      diyalogKapat(el('isyeriDiyalog'));
      /* Kayıt sonrası onay uyarıları kullanıcıya görünür kalır: uyarı metni
         tek kaynaktan (yetki.js: onayDurumu) okunur. */
      var onayDurum = (kaydedilen && ISG.yetki.onayDurumu) ? ISG.yetki.onayDurumu(kaydedilen.id) : null;
      if (onayDurum && onayDurum.uyarilar.length) {
        B.bildir('İşyeri kaydedildi. Onay uyarısı: ' + onayDurum.uyarilar[0].metin, 'uyari');
      } else {
        B.bildir('İşyeri kaydedildi.', 'basari');
      }
      ciz();
    });

    formuBagla('personelForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.adSoyad) { uyariGoster('personelUyari', 'Adı soyadı zorunlu.'); return; }
      if (!veriForm.isyeriId) { uyariGoster('personelUyari', 'İşyeri seçilmeli.'); return; }
      if (veriForm.tc && veriForm.tc.replace(/\D/g, '').length !== 11) {
        uyariGoster('personelUyari', 'TC kimlik no 11 haneli olmalı.');
        return;
      }
      var oncekiPersonel = veriForm.id ? (veri().personel || []).filter(function (p) {
        return p.id === veriForm.id;
      })[0] : null;
      var kaydedilenPersonel = D.personelKaydet({
        id: veriForm.id || '',
        isyeriId: veriForm.isyeriId,
        sicil: veriForm.sicil || '',
        adSoyad: veriForm.adSoyad,
        tc: veriForm.tc || '',
        meslek: veriForm.meslek || '',
        departman: veriForm.departman || '',
        grupKodu: veriForm.grupKodu || '',
        sube: veriForm.sube || '',
        iseBaslama: veriForm.iseBaslama || '',
        kidemTarihi: veriForm.kidemTarihi || '',
        telefon: veriForm.telefon || '',
        cinsiyet: veriForm.cinsiyet || '',
        durum: veriForm.durum || 'aktif'
      });
      /* FAZ-4.4: yerel kayıt yukarıda tamamlandı; bulut senkronu arka planda. */
      pilotPersonelYazTetikle(kaydedilenPersonel, oncekiPersonel ? 'duzenle' : 'ekle');
      diyalogKapat(el('personelDiyalog'));
      B.bildir('Personel kaydı kaydedildi.', 'basari');
      ciz();
    });

    formuBagla('egitimForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.personelId) { uyariGoster('egitimUyari', 'Personel seçilmeli.'); return; }
      if (!veriForm.tarih) { uyariGoster('egitimUyari', 'Eğitim tarihi zorunlu.'); return; }
      D.egitimKaydet({
        id: veriForm.id || '',
        personelId: veriForm.personelId,
        tur: veriForm.tur,
        tarih: veriForm.tarih,
        sureSaat: Number(veriForm.sureSaat) || 0,
        egitmen: veriForm.egitmen || ''
      });
      diyalogKapat(el('egitimDiyalog'));
      B.bildir('Eğitim kaydı eklendi, geçerlilik tarihi hesaplandı.', 'basari');
      ciz();
    });

    formuBagla('dosyaForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.madde) { uyariGoster('dosyaUyari', 'Kontrol maddesi zorunlu.'); return; }
      if (!veriForm.isyeriId) { uyariGoster('dosyaUyari', 'İşyeri seçilmeli.'); return; }
      var oncekiDosya = veriForm.id ? (veri().dosyalar || []).filter(function (d) {
        return d.id === veriForm.id;
      })[0] : null;
      var kaydedilen = D.dosyaKaydet({
        id: veriForm.id || '',
        isyeriId: veriForm.isyeriId,
        bolum: veriForm.bolum || 'DİĞER KONTROL MADDELERİ',
        madde: veriForm.madde,
        durum: veriForm.durum || 'incelenmedi',
        sorumlu: veriForm.sorumlu || '',
        yenileme: veriForm.yenileme || '',
        kontrolTarihi: veriForm.kontrolTarihi || '',
        aciklama: veriForm.aciklama || ''
      });
      /* FAZ-4.4: bulut senkronu arka planda; yerel kayıt ve belgeler korunur. */
      pilotDosyaYazTetikle(kaydedilen, oncekiDosya ? 'duzenle' : 'ekle');
      bekleyenBelgeler.forEach(function (belge) {
        belge.dosyaId = kaydedilen.id;
        belge.isyeriId = kaydedilen.isyeriId;
        try { D.belgeKaydet(belge); } catch (hata) { B.bildir(hata.message, 'hata'); }
      });
      bekleyenBelgeler = [];
      diyalogKapat(el('dosyaDiyalog'));
      B.bildir('Kontrol maddesi kaydedildi.', 'basari');
      ciz();
    });

    formuBagla('listeGeriAlForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.isyeriId || !veriForm.kod) { uyariGoster('listeGeriAlUyari', 'İşyeri ve liste seçilmeli.'); return; }
      var geriAlinacakIdler = (veri().dosyalar || []).filter(function (d) {
        return d && d.isyeriId === veriForm.isyeriId && d.sablon === veriForm.kod &&
          (!veriForm.bolum || d.bolum === veriForm.bolum);
      }).map(function (d) { return d.id; });
      var sonuc = D.listeGeriAl(veriForm.isyeriId, veriForm.kod, veriForm.bolum || '');
      diyalogKapat(el('listeGeriAlDiyalog'));
      if (sonuc && sonuc.bekliyor) {
        B.bildir('Listeyi silme talebi onay kuyruğuna gönderildi.', 'uyari');
        ciz();
        return;
      }
      if (!sonuc.silinen) { B.bildir('Seçimde silinecek hazır liste maddesi yok.', 'uyari'); return; }
      geriAlinacakIdler.forEach(function (did) { pilotDosyaSilTetikle(did); });
      if (UI.dosyaSablon === veriForm.kod) { UI.dosyaSablon = ''; }
      UI.dosyaSayfa = 1;
      B.bildir(sonuc.silinen + ' kontrol maddesi silindi.' +
        (sonuc.belge ? ' ' + sonuc.belge + ' bağlı belge de kaldırıldı.' : '') +
        (sonuc.bolum ? ' Yalnızca "' + sonuc.bolum + '" bölümü silindi.' : ''), 'basari');
      ciz();
    });

    [['listeGeriAlIsyeri', listeGeriAlDoldur], ['listeGeriAlSablon', listeGeriAlBolumDoldur],
      ['listeGeriAlBolum', listeGeriAlOzetGuncelle]].forEach(function (ikili) {
      var alan = el(ikili[0]);
      if (alan) { alan.addEventListener('change', ikili[1]); }
    });

    formuBagla('listeForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.isyeriId) { uyariGoster('listeUyari', 'İşyeri seçilmeli.'); return; }
      if (!veriForm.kod) { uyariGoster('listeUyari', 'Kontrol listesi seçilmeli.'); return; }
      var oncekiDosyaIdler = {};
      (veri().dosyalar || []).forEach(function (d) { if (d && d.id) { oncekiDosyaIdler[String(d.id)] = true; } });
      var sonuc = D.listeUygula(veriForm.isyeriId, veriForm.kod);
      diyalogKapat(el('listeDiyalog'));
      if (sonuc && sonuc.bekliyor) {
        B.bildir('Liste ekleme talebi onay kuyruğuna gönderildi.', 'uyari');
        ciz();
        return;
      }
      (veri().dosyalar || []).forEach(function (d) {
        if (!d || oncekiDosyaIdler[String(d.id)]) { return; }
        if (d.isyeriId === veriForm.isyeriId && d.sablon === (sonuc.kod || veriForm.kod)) {
          pilotDosyaYazTetikle(d, 'ekle');
        }
      });
      UI.dosyaSekme = 'tumu';
      /* Eklenen maddeler listenin sonuna yazılır; kaynak filtresi ve kapsam
         olmasa kullanıcı 142 maddeyi ilk sayfada göremez. */
      UI.kapsam = sonuc.isyeriId || UI.kapsam;
      UI.dosyaBolum = '';
      UI.dosyaSablon = sonuc.kod || '';

      UI.dosyaSayfa = 1;
      B.bildir(sonuc.eklenen + ' kontrol maddesi eklendi ve listelendi.' +
        (sonuc.eklenen ? ' Kaynak filtresini "Tüm kaynaklar" seçerseniz diğer maddeler de görünür.' : '') +
        (sonuc.atlanan ? ' ' + sonuc.atlanan + ' madde zaten açık olduğundan atlandı.' : ''),
        sonuc.eklenen ? 'basari' : 'uyari');
      ciz();
    });

    /* Seçim değiştikçe önerilen liste ve önizleme tazelenir. */
    (['listeIsyeri', 'listeSablon']).forEach(function (alanId) {
      var alan = el(alanId);
      if (!alan) { return; }
      alan.addEventListener('change', alanId === 'listeIsyeri' ? listeIsyeriDegisti : listeOnizlemeGuncelle);
    });

    /* TOPLU PERSONEL YÜKLEME: kayıt yalnızca bu onaydan sonra yapılır. */
    formuBagla('personelTopluForm', function () {
      personelTopluKaydetIsle();
    });
    var topluIsyeriAlani = el('personelTopluIsyeri');
    if (topluIsyeriAlani) { topluIsyeriAlani.addEventListener('change', personelTopluIsyeriDegisti); }

    /* TOPLU PLAN YÜKLEME: faaliyetler yalnızca bu onaydan sonra yazılır. */
    formuBagla('planTopluForm', function () {
      planTopluKaydetIsle();
    });

    /* SAĞLIK KAYITLARI: Excel ön izlemesi onaylanınca yazılır. */
    formuBagla('saglikTopluForm', function () {
      saglikTopluKaydetIsle();
    });
    ['planTopluIsyeri', 'planTopluYil'].forEach(function (alanId) {
      var alan = el(alanId);
      if (alan) { alan.addEventListener('change', planTopluDegisti); }
    });

    /* TOPLU PLAN SİLME: işyeri + yıl (ya da tablo seçimi) ve açık onay. */
    formuBagla('planTopluSilForm', function () {
      planTopluSilIsle();
    });
    ['planSilIsyeri', 'planSilYil'].forEach(function (alanId) {
      var alan = el(alanId);
      if (alan) { alan.addEventListener('change', planSilAlanDegisti); }
    });
    ['planSilKapsamSecilen', 'planSilKapsamYil', 'planSilOnay'].forEach(function (alanId) {
      var alan = el(alanId);
      if (alan) { alan.addEventListener('change', planSilOzetGuncelle); }
    });

    formuBagla('planForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.faaliyet) { uyariGoster('planUyari', 'Faaliyet adı zorunlu.'); return; }
      /* Seçilen aylar: on iki kutudan işaretliler (çok seçim desteklenir). */
      var aylar = [];
      var kutular = form.querySelectorAll('input[name="aylar"]');
      for (var i = 0; i < kutular.length; i += 1) {
        if (kutular[i].checked) { aylar.push(Number(kutular[i].value)); }
      }
      var ay = 0;
      var gun = 0;
      if (veriForm.takipTarihi) {
        ay = Number(veriForm.takipTarihi.slice(5, 7));
        gun = Number(veriForm.takipTarihi.slice(8, 10));
      }
      if (!aylar.length && ay) { aylar.push(ay); }
      var mevcut = veriForm.id ? veri().planlar.filter(function (p) { return p.id === veriForm.id; })[0] : null;
      var kaydedilenPlan = D.planKaydet({
        id: veriForm.id || '',
        isyeriId: veriForm.isyeriId,
        sira: mevcut ? mevcut.sira : (ISG.kapsamda(veri(), veriForm.isyeriId, 'planlar').length + 1),
        yil: Number(veriForm.yil) || 0,
        aylar: aylar,
        ay: aylar.length ? aylar[0] : ay,
        gun: gun,
        anaBaslik: veriForm.anaBaslik || '',
        faaliyet: veriForm.faaliyet,
        sorumlu: veriForm.sorumlu || '',
        takipTarihi: veriForm.takipTarihi || '',
        durum: ISG.planDurumNormal(veriForm.durum),
        aciklama: veriForm.aciklama || ''
      });
      /* FAZ-4.4: bulut senkronu arka planda tetiklenir. */
      pilotPlanYazTetikle(kaydedilenPlan, mevcut ? 'duzenle' : 'ekle');
      diyalogKapat(el('planDiyalog'));
      B.bildir('Plan faaliyeti kaydedildi.', 'basari');
      ciz();
    });

    /* FAZ-4.3: HAZIR ÇALIŞMA PLANI (GENEL-02). Maddeler seçili işyeri + yıla
       standart plan faaliyeti olarak eklenir; aynı yıl içinde aynı faaliyet
       varsa atlanır (mükerrer yükleme yok). Yazma yetkisi `yetki.js`
       sarmalayıcısındadır: salt okunur rolde çağrı reddedilir, onay gereken
       durumda talep kuyruğa gider. */
    formuBagla('planHazirForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.isyeriId) { uyariGoster('planHazirUyari', 'İşyeri seçilmeli.'); return; }
      if (!veriForm.kod) { uyariGoster('planHazirUyari', 'Şablon seçilmeli.'); return; }
      var yil = Number(veriForm.yil);
      if (!yil || yil < 1990 || yil > 2100) {
        uyariGoster('planHazirUyari', 'Plan yılı 1990-2100 arasında olmalı.');
        return;
      }
      var sonuc = D.planSablonUygula(veriForm.isyeriId, yil, veriForm.kod);
      pilotModulKayitlariniTetikle(ISG.bulut && ISG.bulut.pilot, 'planKaydet',
        sonuc.idler, 'planlar', 'Plan faaliyeti');
      diyalogKapat(el('planHazirDiyalog'));
      if (sonuc && sonuc.bekliyor) {
        B.bildir('Hazır çalışma planı talebi onay kuyruğuna gönderildi.' +
          onayMerciiMetni(veriForm.isyeriId,
            sonuc.talep && sonuc.talep.kullaniciId ? sonuc.talep.kullaniciId : ''), 'uyari');
        ciz();
        return;
      }
      /* Tablo seçili işyeri ve yıla alınır; eklenen maddeler hemen görünür. */
      UI.kapsam = sonuc.isyeriId || UI.kapsam;
      UI.planYili = String(sonuc.yil || yil);
      UI.planAy = '';
      UI.planDurum = '';
      UI.planSecim = {};
      B.bildir(sonuc.eklenen + ' plan faaliyeti eklendi.' +
        (sonuc.atlanan ? ' ' + sonuc.atlanan + ' faaliyet aynı yıl içinde zaten vardı, atlandı.' : ''),
        sonuc.eklenen ? 'basari' : 'uyari');
      ciz();
    });
    ['planHazirIsyeri', 'planHazirYil', 'planHazirSablon'].forEach(function (alanId) {
      var alan = el(alanId);
      if (alan) { alan.addEventListener('change', planHazirOnizleme); }
    });

    kazaFormuBagla();

    formuBagla('tespitForm', function (form) {
      var veriForm = formVerisi(form);
      if (!veriForm.tespit) { uyariGoster('tespitUyari', 'Tespit metni zorunlu.'); return; }
      if (!veriForm.isyeriId) { uyariGoster('tespitUyari', 'İşyeri seçilmeli.'); return; }
      D.tespitKaydet({
        id: veriForm.id || '',
        isyeriId: veriForm.isyeriId,
        tespit: veriForm.tespit,
        konum: veriForm.konum || '',
        sorumlu: veriForm.sorumlu || '',
        oncelik: veriForm.oncelik || 'orta',
        tur: veriForm.tur || 'Uygunsuzluk',
        termin: veriForm.termin || '',
        durum: veriForm.durum || 'acik',
        not: veriForm.not || '',
        dogrulama: veriForm.durum === 'kapali' ? B.bugunIso() : ''
      });
      diyalogKapat(el('tespitDiyalog'));
      B.bildir('Saha tespiti kaydedildi.', 'basari');
      ciz();
    });

    formuBagla('riskEkipForm', function (form) {
      var veriForm = formVerisi(form);
      var isyeri = ISG.isyeriBul(veri(), veriForm.isyeriId);
      var sinif = isyeri ? ISG.RISK_SINIFLARI[isyeri.tehlikeSinifi] : null;
      var enGec = veriForm.enGecYenileme;
      if (veriForm.sonDegerlendirme && sinif) {
        enGec = ISG.yilEkle(veriForm.sonDegerlendirme, sinif.riskYenilemeYil);
      }
      var sonuc = D.riskEkipKaydet(veriForm.isyeriId, {
        sonDegerlendirme: veriForm.sonDegerlendirme,
        enGecYenileme: enGec,
        isveren: veriForm.isveren,
        uzman: veriForm.uzman,
        hekim: veriForm.hekim,
        temsilci: veriForm.temsilci,
        destek: veriForm.destek,
        birim: veriForm.birim
      });
      diyalogKapat(el('riskEkipDiyalog'));
      B.bildir(onayBildir('Risk değerlendirmesi ekibi', sonuc), sonuc && sonuc.bekliyor ? 'uyari' : 'basari');
      ciz();
    });

    formuBagla('ekipUyeForm', function (form) {
      var veriForm = formVerisi(form);
      var kisi = veriForm.personelId ? veri().personel.filter(function (p) { return p.id === veriForm.personelId; })[0] : null;
      var ad = veriForm.ad || (kisi ? kisi.adSoyad : '');
      if (!ad) {
        uyariGoster('ekipUyeUyari', 'Listeden bir kişi seçin ya da adı soyadı yazın.');
        return;
      }
      /* Belge bilgileri üye kaydında saklanır; PDF/yazdırma ve dışa aktarımda görünür. */
      var ek = {
        belgeNo: veriForm.belgeNo || '',
        belgeSinifi: veriForm.belgeSinifi || '',
        gecerlilik: veriForm.gecerlilik || '',
        aciklama: veriForm.aciklama || ''
      };
      var eskiId = veriForm.uyeId || '';
      var sonuc = null;
      if (veriForm.kaynak === 'acil') {
        sonuc = D.acilEkipEkle(veriForm.isyeriId, veriForm.rol, ad, veriForm.personelId || '', ek);
      } else {
        sonuc = D.riskEkipUyeEkle(veriForm.isyeriId, veriForm.rol, ad, veriForm.personelId || '', ek);
      }
      /* Düzenleme sırasında görev grubu değiştiyse eski kayıt kaldırılır (mükerrer olmasın). */
      if (eskiId && veriForm.eskiRol && veriForm.eskiRol !== veriForm.rol) {
        var secim = { id: eskiId, ad: veriForm.eskiAd || '' };
        if (veriForm.kaynak === 'acil') { D.acilEkipSil(veriForm.isyeriId, veriForm.eskiRol, secim); }
        else { D.riskEkipUyeSil(veriForm.isyeriId, veriForm.eskiRol, secim); }
      }
      diyalogKapat(el('ekipUyeDiyalog'));
      B.bildir(onayBildir('Ekip üyesi', sonuc), sonuc && sonuc.bekliyor ? 'uyari' : 'basari');
      ciz();
      /* Acil durum planı diyaloğu açıksa ekip listesi anında güncellenir. */
      if (veriForm.kaynak === 'acil') { acilPlanEkipTazele(veriForm.isyeriId); }
    });

    formuBagla('acilPlanForm', function (form) {
      var alanlar = formVerisi(form);
      /* 0) İşyeri bağı: form gizli alanı diyaloğun açıldığı işyerini taşır.
            Boşsa hangi işyerine yazılacağı belirsizdir; kayıt denenmez. */
      if (!alanlar.isyeriId) {
        uyariGoster('acilUyari', 'Plan kaydedilmedi: işyeri seçilemedi. Diyaloğu kapatıp işyeri kartından yeniden açın.');
        return;
      }
      /* 1) Tarih koşulları: engelleyen hata varsa kayıt hiç denenmez. Sebep zaten
            alanların altındaki şeritlerde duruyor; odak da ilgili tarihe döner. */
      var tarih = acilPlanTarihCiz();
      if (!tarih.gecerli) {
        /* Numaralı tam liste yazılır (ISG.acilPlanTarihMetni): kullanıcı hangi tarihi
           düzelteceğini karıştırmasın; şeritler de alanların altında duruyor. */
        uyariGoster('acilUyari', 'Plan kaydedilmedi:\n' + ISG.acilPlanTarihMetni(tarih));
        var hataliAlan = hataliTarihAlani(form, tarih);
        if (hataliAlan) { hataliAlan.focus(); }
        return;
      }
      /* 2) Zorunlu ekip mevcudu: eksiklik kayıt ENGELİ değildir (ekip üyeleri ayrı
            eklenir); ancak kullanıcı neyi eksik bıraktığını bilerek onay verir. */
      var eksikMetni = acilPlanEkipEksikMetni(acilPlanEkipDurumuAl(alanlar.isyeriId));
      if (eksikMetni) {
        onayIste('Ekip mevcudu eksik', eksikMetni + ' Yine de kaydedilsin mi?',
          function () { acilPlanKaydetIsle(alanlar); }, 'Yine de kaydet');
        return;
      }
      acilPlanKaydetIsle(alanlar);
    });

    /* Tarih alanlarından biri değiştiği anda şeritler tazelenir; kullanıcı "Kaydet"e
       basmadan hatayı görür ve düzelttiğinde şerit kendiliğinden kalkar. */
    var acilForm = el('acilPlanForm');
    if (acilForm) {
      acilForm.addEventListener('change', function (olay) {
        var ad = (olay && olay.target && olay.target.name) || '';
        if (ACIL_TARIH_ALANLARI.indexOf(ad) < 0) { return; }
        acilPlanTarihCiz();
      });
    }
  }

  /* ---------- Sağlık kayıtları: Excel şablonu, içe ve dışa aktarma ----------
     Akış personel/plan toplu yükleme kalıbıyla aynıdır: dosya okunur, ön izleme
     gösterilir, kayıtlar yalnızca kullanıcı onayından sonra yazılır. */

  var SAGLIK_TOPLU_DURUM_AD = {
    hazir: 'Kaydedilecek',
    mukerrer: 'Mükerrer — atlanacak',
    hata: 'Hatalı — kaydedilmeyecek'
  };

  function saglikSayfaSec(sayfalar) {
    var liste = sayfalar || [];
    for (var i = 0; i < liste.length; i += 1) {
      var satirlar = (liste[i] && liste[i].satirlar) || [];
      if (ISG.saglikToplu.haritaBul(satirlar)) { return satirlar; }
    }
    return (liste[0] && liste[0].satirlar) || [];
  }

  function saglikTopluSatirHtml(satir) {
    var sinif = satir.durum === 'hata' ? ' hata' :
      (satir.durum === 'mukerrer' ? ' mukerrer' : (satir.durum === 'hazir' ? ' hazir' : ''));
    var kayit = satir.kayit || {};
    return '<div class="toplu-satir' + sinif + '">' +
      '<span class="toplu-no">Satır ' + satir.satirNo + '</span>' +
      '<span class="toplu-icerik">' +
        '<span class="toplu-ad">' + B.kacis(satir.kisiAd || '—') +
          (satir.sicil ? ' <span class="toplu-detay">· ' + B.kacis(satir.sicil) + '</span>' : '') + '</span>' +
        ' <span class="toplu-detay">' + B.kacis(kayit.tarih || '—') + '</span>' +
        '<span class="toplu-neden"><strong class="toplu-baslik">' +
          B.kacis(SAGLIK_TOPLU_DURUM_AD[satir.durum] || satir.durum) + '</strong>' +
          (satir.mesaj ? B.kacis(' — ' + satir.mesaj) : '') + '</span>' +
      '</span></div>';
  }

  function saglikTopluOnizle(satirlar, dosyaAdi) {
    var analiz;
    try {
      analiz = ISG.saglikToplu.analizEt(satirlar, { mevcut: ISG.saglikTakip.listele('', '') });
    } catch (hata) {
      B.bildir(hata.message || 'Dosya çözümlenemedi.', 'hata');
      return;
    }
    UI.saglikToplu = { satirlar: satirlar, dosyaAdi: dosyaAdi || '', analiz: analiz };
    saglikTopluDiyalogCiz();
    diyalogAc(el('saglikTopluDiyalog'), el('saglikTopluKaydet'));
  }

  function saglikTopluDiyalogCiz() {
    var durum = UI.saglikToplu;
    var ozet = el('saglikTopluOzet');
    var onizleme = el('saglikTopluOnizleme');
    var dugme = el('saglikTopluKaydet');
    var dosyaSatiri = el('saglikTopluDosya');
    if (!durum || !durum.analiz || !ozet || !onizleme) { return; }
    var a = durum.analiz;
    if (dosyaSatiri) { dosyaSatiri.textContent = 'Dosya: ' + (durum.dosyaAdi || '—'); }
    ozet.innerHTML =
      topluSayi('Dosya satırı', a.ozet.dosyaSatir, '') +
      topluSayi('Kaydedilecek', a.ozet.hazir, 'iyi') +
      topluSayi('Mükerrer', a.ozet.mukerrer, 'uyari') +
      topluSayi('Hatalı', a.ozet.hatali, a.ozet.hatali ? 'kotu' : '');
    var liste = ISG.saglikToplu.onizlemeSatirlari(a, 150);
    onizleme.innerHTML =
      (a.uyarilar.length ? '<p class="toplu-not">' + B.kacis(a.uyarilar.join(' ')) + '</p>' : '') +
      (liste.goruntulenecek.length ? liste.goruntulenecek.map(saglikTopluSatirHtml).join('') :
        '<p class="belge-bos">' + B.kacis(a.hata || 'Ön izlenecek satır yok.') + '</p>') +
      (liste.toplam > liste.goruntulenecek.length ?
        '<p class="toplu-not">' + B.sayi(liste.toplam - liste.goruntulenecek.length) +
        ' satır liste dışında kaldı; sayımlar tüm dosya için doğrudur.</p>' : '');
    if (dugme) {
      dugme.disabled = !!a.hata || a.ozet.hazir === 0;
      dugme.textContent = 'Kaydedilecekleri ekle (' + B.sayi(a.ozet.hazir) + ')';
    }
  }

  function saglikTopluKaydetIsle() {
    var durum = UI.saglikToplu;
    if (!durum || !durum.analiz) { return; }
    var o = ISG.yetki.oturum();
    if (!o || !ISG.yetki.rolTanimi(o.rol).yonetir) {
      uyariGoster('saglikTopluUyari', 'Sağlık kayıtlarını yalnızca yönetici içe aktarabilir.');
      return;
    }
    if (durum.analiz.hata) {
      uyariGoster('saglikTopluUyari', durum.analiz.hata);
      return;
    }
    if (!durum.analiz.ozet.hazir) {
      uyariGoster('saglikTopluUyari', 'Kaydedilecek satır yok. Mükerrer ve hatalı satırları dosyada düzeltip yeniden yükleyin.');
      return;
    }
    var sonuc;
    try {
      sonuc = ISG.saglikToplu.uygula(durum.analiz);
    } catch (hata) {
      uyariGoster('saglikTopluUyari', hata.message || 'Sağlık kayıtları yazılamadı.');
      return;
    }
    uyariGoster('saglikTopluUyari', '');
    UI.saglikToplu = null;
    diyalogKapat(el('saglikTopluDiyalog'));
    if (sonuc.eklenen) {
      UI.saglikSayfa = 1;
      UI.saglikKisiSayfa = 1;
      UI.saglikKisiDurum = 'tumu';
    }
    var metin = sonuc.eklenen + ' sağlık kaydı eklendi';
    if (sonuc.hatali) { metin += ' · ' + sonuc.hatali + ' satır yazılamadı'; }
    if (sonuc.hatalar.length) { metin += ' (' + sonuc.hatalar[0] + ')'; }
    B.bildir(metin + '.', sonuc.eklenen ? 'basari' : 'hata');
    ciz();
  }

  function saglikSablon() {
    try {
      ISG.saglikToplu.sablonIndir('Saglik-Kayitlari-Sablonu.xlsx');
      B.bildir('Sağlık şablonu (XLSX) indirildi. Doldurup "Sağlık kaydı Excel\'den yükle" ile aktarın.', 'basari');
    } catch (hata) {
      B.bildir(hata.message || 'Şablon oluşturulamadı.', 'hata');
    }
  }

  function saglikExcel() {
    try {
      /* K-03: Excel çıktısı yalnız dışa aktarma izni olan (kapsamı bulunan
         yönetici) hesapta üretilir. Liste ayrıca okuma kapısında süzülür; bu
         kapı dosyanın hiç oluşturulmamasını garanti eder. */
      if (typeof ISG.yetki.saglikIzin === 'function' && !ISG.yetki.saglikIzin('disaAktar')) {
        if (typeof ISG.yetki.saglikDenetim === 'function') {
          ISG.yetki.saglikDenetim('Sağlık verisi dışa aktarma denemesi reddedildi (Excel)', UI.kapsam || '');
        }
        B.bildir('Sağlık verilerini Excel dosyasına yalnızca yetkili yönetici aktarabilir.', 'hata');
        return;
      }
      /* Çıktı, ekranda seçili işyerinin kapsamındadır ve yetki süzgeci sorgu
         katmanında yeniden uygulanır: yetkisiz işyerinin satırı dosyaya girmez. */
      var liste = ISG.saglikTakip.listele(UI.kapsam || '', '');
      if (!liste.length) {
        B.bildir('Dışa aktarılacak sağlık kaydı yok.', 'uyari');
        return;
      }
      ISG.saglikToplu.disaAktar(tarihliAd('saglik-kayitlari', 'xlsx'), liste, veri().personel);
      B.bildir(B.sayi(liste.length) + ' sağlık kaydı Excel dosyasına aktarıldı.', 'basari');
    } catch (hata) {
      B.bildir(hata.message || 'Excel dosyası oluşturulamadı.', 'hata');
    }
  }

  /* ---------- Filtreler ve dosya girişleri ---------- */

  function filtreBagla() {
    document.addEventListener('input', function (olay) {
      var kutu = olay.target;
      if (!kutu || !kutu.getAttribute) { return; }
      var anahtar = kutu.getAttribute('data-ui');
      if (!anahtar) { return; }
      if (kutu.tagName === 'SELECT' || kutu.type === 'date' || kutu.type === 'number') { return; }
      UI[anahtar] = kutu.value;
      if (anahtar.indexOf('dosya') === 0) { UI.dosyaSayfa = 1; }
      /* Her arama kutusu yalnızca kendi listesinin sayfasını sıfırlar; önceden
         sağlık aramaları çalışma kitabı aramasını da eziyordu. */
      if (anahtar === 'saglikArama') { UI.saglikSayfa = 1; }
      if (anahtar === 'saglikKitapArama') { UI.saglikKitapSayfa = 1; }
      if (anahtar === 'saglikKisiArama') { UI.saglikKisiSayfa = 1; }
      if (anahtar === 'raporBaslangic' || anahtar === 'raporBitis') { return; }
      odakBilgi = anahtar;
      cizGecikmeli();
    });

    document.addEventListener('change', function (olay) {
      var kutu = olay.target;
      var anahtar = kutu && kutu.getAttribute ? kutu.getAttribute('data-ui') : '';
      if (!anahtar) { return; }
      if (kutu.type === 'search' || kutu.type === 'text' || kutu.type === 'email' || kutu.type === 'tel') { return; }
      UI[anahtar] = kutu.value;
      if (anahtar.indexOf('dosya') === 0) { UI.dosyaSayfa = 1; }
      if (anahtar === 'saglikBoyut') { UI.saglikSayfa = 1; }
      if (anahtar === 'saglikKisiDurum') { UI.saglikKisiSayfa = 1; }
      /* İşyeri değişimi eski işyerinin seçimlerini taşımaz. */
      if (anahtar === 'kapsam') { kapsamDurumunuTemizle(); }
      ciz(true);
    });
  }

  function ekGirdisiBagla(girdiId, formId, kaynak, listeId, ozetId) {
    var girdi = el(girdiId);
    if (!girdi) { return; }
    girdi.addEventListener('change', function () {
      var secilen = this.files && this.files[0];
      if (!secilen) { return; }
      var form = el(formId);
      var kaynakId = form && form.elements.isyeriId ? form.elements.isyeriId.value : '';
      ekYukle(kaynak, kaynakId, secilen, listeId, ozetId);
      this.value = '';
    });
  }

  function dosyaGirdileriBagla() {
    var belgeGirdi = el('dosyaBelgeGirdi');
    if (belgeGirdi) {
      belgeGirdi.addEventListener('change', function () {
        var secilen = this.files && this.files[0];
        if (!secilen) { return; }
        belgeYukle(secilen);
        this.value = '';
      });
    }

    ekGirdisiBagla('riskEkipBelgeGirdi', 'riskEkipForm', 'risk', 'riskEkipBelgeListe', 'riskEkipBelgeOzet');
    ekGirdisiBagla('acilPlanBelgeGirdi', 'acilPlanForm', 'acil', 'acilPlanBelgeListe', 'acilPlanBelgeOzet');

    var personelGirdi = el('personelDosya');
    if (personelGirdi) {
      personelGirdi.addEventListener('change', function () {
        var secilen = this.files && this.files[0];
        if (!secilen) { return; }
        personelDosyaOku(secilen);
        this.value = '';
      });
    }

    var planGirdi = el('planDosyaGirdi');
    if (planGirdi) {
      planGirdi.addEventListener('change', function () {
        var secilen = this.files && this.files[0];
        if (!secilen) { return; }
        planDosyaOku(secilen);
        this.value = '';
      });
    }

    var riskForm = el('riskEkipForm');
    if (riskForm && riskForm.elements.sonDegerlendirme) {
      riskForm.elements.sonDegerlendirme.addEventListener('change', function () {
        var isyeri = ISG.isyeriBul(veri(), riskForm.elements.isyeriId.value);
        var sinif = isyeri ? ISG.RISK_SINIFLARI[isyeri.tehlikeSinifi] : null;
        if (this.value && sinif) {
          riskForm.elements.enGecYenileme.value = ISG.yilEkle(this.value, sinif.riskYenilemeYil);
        }
      });
    }

    var ekipForm = el('ekipUyeForm');
    if (ekipForm && ekipForm.elements.rol) {
      ekipForm.elements.rol.addEventListener('change', function () {
        var kaynak = ekipForm.elements.kaynak.value === 'acil' ? 'acil' : 'risk';
        var isyeriId = ekipForm.elements.isyeriId.value;
        var isyeri = ISG.isyeriBul(veri(), isyeriId);
        /* Yeni kişi eklenirken alanlar boş kalır; düzenlemede üye bilgileri yüklenir. */
        var uyeId = ekipForm.elements.uyeId ? ekipForm.elements.uyeId.value : '';
        var mevcut = uyeId ? ekipUyeMevcut(kaynak, isyeriId, this.value, uyeId) : null;
        ekipForm.elements.ad.value = mevcut ? (mevcut.ad || '') : '';
        ekipForm.elements.personelId.value = (mevcut && mevcut.personelId) || '';
        ['belgeNo', 'belgeSinifi', 'gecerlilik', 'aciklama'].forEach(function (alan) {
          if (ekipForm.elements[alan]) { ekipForm.elements[alan].value = (mevcut && mevcut[alan]) || ''; }
        });
        el('ekipUyeBaslik').textContent = (isyeri ? isyeri.ad : 'Ekip') + ' · ' + rolEtiketi(kaynak, this.value) +
          (mevcut ? ' · kişiyi düzenle' : ' · yeni kişi');
        uyariGoster('ekipUyeUyari', '');
      });
      ekipForm.elements.personelId.addEventListener('change', function () {
        var secilenId = this.value;
        if (!secilenId) { return; }
        var kisi = veri().personel.filter(function (p) { return p.id === secilenId; })[0];
        if (kisi) { ekipForm.elements.ad.value = kisi.adSoyad; }
        uyariGoster('ekipUyeUyari', '');
      });
    }
  }


  /* ---------- Başlat ---------- */

  function hazirla() {
    if (baglandi) { return; }
    baglandi = true;

    formlariBagla();

    /* FAZ-1: OSGB bağlam değiştirici (üst şerit). Seçim yalnız bu dinleyicide
       işlenir; şerit `data-ui` taşımaz, dolayısıyla genel filtre dinleyicileri
       bu alanı görmez. Dinleyici belge düzeyinde DEĞİL, tek öğede bağlanır:
       şerit `ciz()` tarafından yeniden oluşturulmaz. */
    var osgbSecim = el('osgbBaglamSec');
    if (osgbSecim) {
      osgbSecim.addEventListener('change', function () { osgbBaglamDegistir(this.value); });
    }

    /* Sağlık formu her çizimde yeniden oluştuğu için dinleyici belgede tutulur;
       böylece sayfa yenilendikten sonra da "Kaydet" çalışır. */
    document.addEventListener('submit', function (olay) {
      var form = olay.target;
      if (!form || form.id !== 'saglik-form') { return; }
      olay.preventDefault();
      try {
        var veri = formVerisi(form);
        var kayit = {
          id: veri.id || '',
          personelId: veri.personelId,
          isyeriId: veri.isyeriId,
          tarih: veri.tarih,
          doktor: veri.doktor,
          kanGrubu: veri.kanGrubu,
          alerji: veri.alerji,
          kronikHastalik: veri.kronikHastalik,
          ilac: veri.ilac,
          engelDurumu: veri.engelDurumu,
          sonMuayene: veri.sonMuayene,
          sevkEdilen: veri.sevkEdilen,
          calismaYasagi: veri.calismaYasagi,
          izinsizlik: Number(veri.izinsizlik) || 0,
          calismaSesi: veri.calismaSesi,
          notlar: veri.notlar
        };
        ISG.saglikTakip.kaydet(kayit);
        UI.duzenleSaglik = '';
        UI.acikSaglik = '';
        UI.saglikFormuAc = false;
        UI.saglikKisi = '';
        B.bildir(kayit.id ? 'Sağlık kaydı güncellendi.' : 'Sağlık kaydı eklendi.', 'basari');
        ciz();
      } catch (hata) {
        if (global.console && global.console.error) { global.console.error('[form:saglik-form]', hata); }
        B.bildir('Kayıt yapılamadı: ' + ((hata && hata.message) || 'beklenmeyen hata'), 'hata');
      }
    });

    filtreBagla();
    dosyaGirdileriBagla();
    bulutBagla();

    document.addEventListener('click', tiklamaIslemi);
    /* Plan tablosundaki seçim kutuları her çizimde yeniden üretildiği için
       olay belgeden yakalanır. */
    document.addEventListener('change', planSecimDegisti);

    var onay = el('onayEvet');
    if (onay) {
      onay.addEventListener('click', function () {
        diyalogKapat(el('onayDiyalog'));
        var eylem = bekleyenOnay;
        bekleyenOnay = null;
        if (typeof eylem === 'function') { eylem(); }
      });
    }

    var perde = el('perde');
    if (perde) { perde.addEventListener('click', kenariKapat); }

    global.addEventListener('hashchange', function () { ciz(); });
    global.addEventListener('storage', function (olay) {
      if (olay.key === 'isgtakip.v4' || olay.key === 'isgtakip.v3' || olay.key === 'isgtakip.oturum') { global.location.reload(); }
    });

    document.addEventListener('keydown', function (olay) {
      if (olay.key === 'Escape') { kenariKapat(); }
    });

    var saglikDosya = el('saglikXlsxGirdi');
    if (saglikDosya) { saglikDosya.addEventListener('change', function () {
      var dosya = saglikDosya.files && saglikDosya.files[0];
      if (!dosya) { return; }
      /* Kitap işyerine bağlanır: işyeri seçilmeden dosya okunmaz. Seçim
         yalnızca görüntüyü değil SAKLAMAYI da belirler. */
      var hedefIsyeri = UI.kapsam || '';
      if (!hedefIsyeri) {
        saglikDosya.value = '';
        B.bildir('Çalışma kitabı işyeri bazında saklanır: önce yukarıdaki işyeri seçicisinden işyerini seçin.', 'uyari');
        return;
      }
      /* Geç yanıt koruması: dosya okunurken işyeri değişirse eski okumanın
         sonucu yeni ekranı ezmez (yalnızca bilgi verilir, yeniden çizilmez). */
      var surum = Number(UI.kapsamSurum) || 0;
      ISG.saglikCalismaKitabi.oku(dosya, hedefIsyeri).then(function (sekmeler) {
        if ((Number(UI.kapsamSurum) || 0) !== surum || (UI.kapsam || '') !== hedefIsyeri) {
          B.bildir('Excel listesi yüklendi; işyeri değiştiği için ekran yenilenmedi.', 'bilgi');
          return;
        }
        UI.saglikListeSekmesi = 0;
        B.bildir('Excel listesi yüklendi: ' + sekmeler.length + ' sekme · ' + ISG.isyeriAdi(veri(), hedefIsyeri) + '.', 'basari');
        ciz();
      }).catch(function (hata) { B.bildir(hata.message || 'Excel dosyası okunamadı.', 'hata'); }).finally(function () { saglikDosya.value = ''; });
    }); }

    /* Sağlık kayıtları: yalnızca .xlsx; şablon sütunları ISG.saglikToplu'da tanımlı. */
    var saglikKayit = el('saglikKayitGirdi');
    if (saglikKayit) { saglikKayit.addEventListener('change', function () {
      var dosya = saglikKayit.files && saglikKayit.files[0];
      if (!dosya) { return; }
      if (!/\.xlsx$/i.test(dosya.name || '')) {
        B.bildir('Sağlık kayıtları için yalnızca .xlsx dosyası yüklenebilir.', 'hata');
        saglikKayit.value = '';
        return;
      }
      var surum = Number(UI.kapsamSurum) || 0;
      ISG.excel.oku(dosya).then(function (sayfalar) {
        /* İşyeri değiştiyse eski dosyanın ön izlemesi açılmaz: aksi hâlde eski
           işyerinin satırları yeni işyerinin ekranında onaylanabilirdi. */
        if ((Number(UI.kapsamSurum) || 0) !== surum) {
          B.bildir('İşyeri değişti; dosya yeniden yüklenmeli.', 'uyari');
          return;
        }
        var satirlar = saglikSayfaSec(sayfalar);
        if (!satirlar.length) {
          B.bildir('Excel dosyasında veri bulunamadı.', 'hata');
          return;
        }
        saglikTopluOnizle(satirlar, dosya.name || 'saglik.xlsx');
      }).catch(function (hata) {
        B.bildir(hata.message || 'Excel dosyası okunamadı.', 'hata');
      }).finally(function () { saglikKayit.value = ''; });
    }); }

    /* Kişi seçilince işyeri otomatik dolar; yanlış işyerine kayıt yazılması zorlaşır. */
    document.addEventListener('change', function (olay) {
      var alan = olay.target;
      if (!alan || alan.tagName !== 'SELECT' || alan.name !== 'personelId') { return; }
      var form = alan.form;
      if (!form || form.id !== 'saglik-form') { return; }
      var kisi = (veri().personel || []).filter(function (p) { return p.id === alan.value; })[0];
      if (kisi && form.elements.isyeriId) { form.elements.isyeriId.value = kisi.isyeriId || ''; }
    });
  }

  /* FAZ-3.2: pilot oturum açıldıktan sonra ilk gerçek tablo okuması
     (`isg_osgb` + `isg_isyeri`). Yalnız pilot mod + açık pilot oturumunda
     çalışır; `Bearer <access_token>` kullanılır. Eski GitHub Pages
     (`liosxpgtdbtpharkirmt`) ve yerel çevrimdışı modda HİÇ istek atılmaz.
     Hata sessiz geçilir: durum satırı zaten "oturum gerekli" yazar.

     FAZ-3.11: kapsam okuması kurum adını da yerel `ayarlar.kurum` alanına
     eşitler (`kapsam.kurum`). Ad değiştiyse ekran bir kez yeniden çizilir;
     okuma başarısızsa eski kurum adı TEMİZLENİR (fail-closed) ve önceki
     oturumdan kalan işyeri seçimi (`UI.kapsam`) görünür kapsamda değilse
     boşaltılır.

     FAZ-4.1c: `isg_uyelik_isyeri` atamaları da okunur (`kapsam.atama`) ve
     `isg_isyeri` eşitlemesinden SONRA yerel kapsama yazılır; böylece
     kullanıcı "İşyeri atamanız bulunmuyor" ekranından panele kendiliğinden
     geçer. Atama okuması başarısızsa kapsam genişletilmez. */
  function pilotKapsamOkuTetikle() {
    var b = ISG.bulut;
    var pilot = b && b.pilot;
    if (!pilot || typeof pilot.modu !== 'function' || !pilot.modu()) { return; }
    if (typeof pilot.oturumVar !== 'function' || !pilot.oturumVar()) { return; }
    if (typeof pilot.kapsamOku !== 'function') { return; }
    pilot.kapsamOku().then(function (kapsam) {
      /* FAZ-3.6: kapsam okumasından sonra `isg_isyeri` satırları yerel
         işyerleri listesiyle eşitlenir (bulut uuid ↔ yerel `id`). Satırlar
         kapsam okumasından geldiği için İKİNCİ bir okuma isteği atılmaz.
         Yalnız yeni/değişen kayıt, kurum adı ya da kapsam seçimi değiştiyse
         ekran bir kez yenilenir; hata sessiz geçilir (durum satırı zaten
         "oturum gerekli" yazar). Eski modda bu adım HİÇ çalışmaz: kapılar
         yukarıdaki sırayı korur. */
      var kurumDegisti = !!(kapsam && kapsam.kurum && kapsam.kurum.degisti);
      /* FAZ-4.4 (menü tazeliği): atama/işyeri senkronu tamamlandığında menü
         düğmelerinin `hidden` durumu ve sayfa izinleri YENİDEN hesaplanır.
         `girisSonrasi()` içindeki `rolArayuzu()` bulut atamaları gelmeden
         ÖNCE çalıştığı için `atamaEngeli()` true dönüyor ve yetkili menü
         düğmeleri gizli kalıyordu; kullanıcı sayfayı (Ctrl+Shift+R)
         yenilemek zorunda kalıyordu. Bu yüzden `ekDegisim` false olsa bile
         çağrılır: `dugme.hidden` ile `sayfaIzinli()` hiçbir zaman tutarsız
         kalmaz. Çizim kararı (`ciz()`) değişmedi. */
      var yenile = function (ekDegisim) {
        var secimTemizlendi = kapsamSeciminiDogrula();
        rolArayuzu();
        if (kurumDegisti || secimTemizlendi || ekDegisim) { ciz(); }
      };
      /* FAZ-4.1c: sıra garantidir — önce `isg_isyeri` satırları yerel işyeri
         listesiyle eşitlenir (yerel kimlikler doğar), SONRA kullanıcının
         `isg_uyelik_isyeri` atamaları yerel işyeri kimliklerine çevrilip
         kapsam (`kullanicilar[].isyerleri`) tazelenir; ikisinden biri
         değiştiyse ekran bir kez yeniden çizilir. Atama okuması başarısızsa
         `kapsam.atama` null gelir ve kapsam DEĞİŞTİRİLMEZ (fail-closed). */
      var modulleriEsitle = function () {
        pilotModulEsitligiTetikle(pilot);
      };
      var atamalariEsitle = function (isyeriDegisti) {
        if (typeof pilot.atamaEsitle !== 'function') {
          yenile(isyeriDegisti);
          modulleriEsitle();
          return;
        }
        var atamalar = (kapsam && Array.isArray(kapsam.atama)) ? kapsam.atama : null;
        pilot.atamaEsitle(atamalar).then(function (atamaSonucu) {
          /* FAZ-4.1c (görevlendirme aynası): kapsam listesi değişmese bile
             işyeri kaydındaki `uzmanGorevlendirmeleri` aynası değişmiş olabilir
             (süresi dolan atamanın silinmesi gibi). `yazmaModu()` bu aynadan
             okunduğu için ekran/izin görünümü tazelenmelidir. */
          yenile(isyeriDegisti ||
            !!(atamaSonucu && (atamaSonucu.degisti || atamaSonucu.degisen > 0)));
          modulleriEsitle();
        }, function () {
          yenile(isyeriDegisti);
          modulleriEsitle();
        });
      };
      if (typeof pilot.isyeriEsitle !== 'function') { atamalariEsitle(false); return; }
      var satirlar = (kapsam && Array.isArray(kapsam.isyeri)) ? kapsam.isyeri : null;
      pilot.isyeriEsitle(satirlar).then(function (sonuc) {
        atamalariEsitle(!!(sonuc && sonuc.degisen > 0));
      }, function () { atamalariEsitle(false); });
    }, function () {
      /* FAZ-3.11 (fail-closed): kapsam okunamadı; önceki oturumdan kalan
         kurum adı başlıkta/kurum şeridinde bırakılmaz. */
      if (typeof pilot.kurumEsitle !== 'function') { return; }
      var temiz = pilot.kurumEsitle([]);
      if (temiz && temiz.degisti) { ciz(); }
    });
  }

  /* Oturum açıldıktan sonra arayüzü hazırlar ve ilk çizimi yapar. */
  function girisSonrasi() {
    /* Oturum değişiminde önceki kullanıcının seçili personeli/açık kaydı ve
       işyeri filtresi devralınmaz; işyeri yetkileri her zaman kullanıcı
       kaydından okunur. */
    UI.kapsam = '';
    kapsamDurumunuTemizle();
    /* FAZ-1: OSGB bağlamı da devralınmaz. Giriş sonrası (ve sıfırlama sonrası)
       bağlam daima "Tüm OSGB'ler"dir; seçenek listesi tazelenir. */
    if (ISG.yetki && typeof ISG.yetki.osgbKapsamTemizle === 'function') {
      ISG.yetki.osgbKapsamTemizle();
    }
    UI.osgbBaglamImza = '';
    hazirla();
    kisileriDoldur();
    rolArayuzu();
    ciz();
    pilotKapsamOkuTetikle();
  }

  function baslat() {
    try {
      if (global.localStorage.getItem('isgtakip.menu') === 'kapali') { document.body.classList.add('menu-kapali'); }
    } catch (hata) { /* yok say */ }

    /* Eşitleme giriş ekranından önce başlar: temiz bir tarayıcıda yerel kayıt
       yalnızca varsayılan hesabı içerir; kayıtlı kullanıcılar ortak kayıttan
       gelmezse giriş yapılamaz. */
    erkenBulutBaslat();

    if (ISG.giris && typeof ISG.giris.baslat === 'function') {
      var acik = ISG.giris.baslat(girisSonrasi);
      if (!acik) { return; }
    }

    girisSonrasi();
  }

  ISG.uygulama = {
    ciz: ciz,
    git: git,
    baslat: baslat,
    girisSonrasi: girisSonrasi,
    personelIceAktar: personelIceAktar,
    personelSatirlariAktar: personelSatirlariAktar,
    /* Toplu personel yükleme akışı (ön izleme + onay). */
    personelTopluOnizle: personelTopluOnizle,
    personelTopluKaydetIsle: personelTopluKaydetIsle,
    personelTopluDurum: function () { return UI.personelToplu; },
    personelTopluDiyalogCiz: personelTopluDiyalogCiz,
    /* Yıllık çalışma planı toplu akışları (ön izleme + onay + toplu silme). */
    planTopluOnizle: planTopluOnizle,
    planTopluKaydetIsle: planTopluKaydetIsle,
    planTopluDiyalogCiz: planTopluDiyalogCiz,
    planTopluDurum: function () { return UI.planToplu; },
    planTopluSilAc: planTopluSilAc,
    planTopluSilIsle: planTopluSilIsle,
    planTopluSilDurum: function () { return UI.planSil; },
    planExcel: planExcel,
    planSablon: planSablon,
    /* P0-A/D: risk değerlendirmesi ve acil durum planı diyalogları testten
       açılabilsin; türetilmiş uzman satırı bu diyaloglarda çizilir. */
    riskEkipAc: riskEkipAc,
    acilPlanAc: acilPlanAc,
    acilPlanEkipCiz: acilPlanEkipCiz,
    /* Sağlık takibi toplu akışları (Excel ön izleme + onay). */
    saglikTopluOnizle: saglikTopluOnizle,
    saglikTopluKaydetIsle: saglikTopluKaydetIsle,
    saglikTopluDiyalogCiz: saglikTopluDiyalogCiz,
    saglikTopluDurum: function () { return UI.saglikToplu; },
    saglikSablon: saglikSablon,
    saglikExcel: saglikExcel,
    /* FAZ-3.11: giriş sonrası pilot kapsam okuması (kurum adı + işyeri
       eşitlemesi + kapsam seçimi doğrulaması) tek kapıdan tetiklenir. */
    pilotKapsamOkuTetikle: pilotKapsamOkuTetikle
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', baslat);
  } else {
    baslat();
  }
})(window);











