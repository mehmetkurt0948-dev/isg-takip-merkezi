/* İSG Takip Merkezi — giriş ekranı ve oturum açma
   depo.js + bicim.js + yetki.js sonrasında, uygulama.js öncesinde yüklenir. */
(function (global) {
  'use strict';

  var ISG = global.ISG;
  var B = ISG.bicim;
  var D = ISG.depo;
  var Y = ISG.yetki;

  var katman = null;
  var sonrakiIslem = null;
  var baglandi = false;

  function el(id) { return document.getElementById(id); }
  function kacis(deger) { return B.kacis(deger); }

  function uyariGoster(id, mesaj) {
    var kutu = el(id);
    if (!kutu) { return; }
    if (!mesaj) { kutu.hidden = true; kutu.textContent = ''; return; }
    kutu.hidden = false;
    kutu.textContent = mesaj;
  }

  /* ---------- Doğrulama ---------- */

  /* B3 (2.29.0): giriş ekranı hesap ENVANTERİ ifşa etmez.
     Eski sürüm yanlış adreste "Kayıtlı hesaplar: a@x, b@y …" listesini
     gösteriyordu; bu, yönetici adresini (yayındaki pakette sabit) ve tüm
     personel adreslerini herkese açık hâle getiriyordu. Artık tek bir genel
     metin kullanılır; hesabın var olup olmadığı, pasif olup olmadığı ya da
     şifresinin belirlenip belirlenmediği dışarıdan anlaşılmaz. */
  var GENEL_KIMLIK_HATASI = 'E-posta veya şifre hatalı.';

  function kimlikHatasi() { return new Error(GENEL_KIMLIK_HATASI); }

  function kullaniciDogrula(eposta, sifre) {
    var kullanici = D.kullaniciEpostaBul(eposta);
    if (!kullanici) { throw kimlikHatasi(); }
    /* Pasif hesap da aynı genel metni görür: hesap durumu ifşa edilmez. */
    if (kullanici.aktif === false) { throw kimlikHatasi(); }
    /* R0 (2.28.0): şifresiz/ilk kurulum hesabı asla doğrudan oturum açmaz.
       B3 (2.29.0): ilk şifre belirleme yalnızca ORTAK KAYIT KAPALI (tek cihaz)
       kurulumda açılır. Bulut yapılandırılmışsa bu yol, adresi bilen herkesin
       hesabı devralması demek olurdu; orada genel hata döner. */
    if (ilkKurulumMu(kullanici)) {
      if (bulutYapilandirilmis()) { throw kimlikHatasi(); }
      var hata = new Error('Bu hesap için henüz şifre belirlenmemiş. İlk kurulum adımında yeni şifrenizi belirleyin.');
      hata.kod = 'ilkKurulum';
      hata.kullanici = kullanici;
      throw hata;
    }
    /* Yanlış parola da AYNI genel metni görür: mesaj farkı hesabın varlığını
       ele verirdi (kullanıcı numaralandırma). */
    if (String(kullanici.sifre || '') !== String(sifre || '')) { throw kimlikHatasi(); }
    return kullanici;
  }

  /* Ortak kayıt (bulut) bu kurulumda yapılandırılmış mı? depo.js'teki tek
     karar noktası kullanılır; yoksa güvenli taraf (yapılandırılmış) varsayılır. */
  function bulutYapilandirilmis() {
    if (typeof ISG.bulutYapilandirilmis === 'function') { return !!ISG.bulutYapilandirilmis(); }
    return true;
  }

  /* ---------- Oturum ---------- */

  function girisiTamamla(kullanici) {
    Y.oturumAc(kullanici);
    D.kullaniciGirisIsaretle(kullanici.id);
    gizle();
    B.bildir('Hoş geldiniz, ' + (kullanici.adSoyad || kullanici.eposta) + '.', 'basari');
    if (typeof sonrakiIslem === 'function') { sonrakiIslem(); }
  }

  function cikis() {
    Y.oturumKapat();
    try { global.location.reload(); } catch (hata) { goster(); }
  }


  /* ---------- İlk kurulum (R0) ---------- */

  /* Şifre kuralı tek yerden okunur: varsayilan-veri.js ISG.SIFRE_MIN_UZUNLUK. */
  function minSifre() {
    var deger = Number(ISG.SIFRE_MIN_UZUNLUK);
    return deger > 0 ? deger : 8;
  }

  /* Şifresi hiç yazılmamış ya da göçle `ilkKurulum` işaretlenmiş hesap. */
  function ilkKurulumMu(kullanici) {
    if (!kullanici) { return false; }
    if (kullanici.ilkKurulum === true) { return true; }
    return String(kullanici.sifre || '') === '';
  }

  /* İlk kurulum formunu gösterir; e-posta önceden yazılmış olandan gelir. */
  function kurulumGoster(kullanici) {
    if (!kullanici) { return; }
    var girisForm = el('girisForm');
    var sifirlaForm = el('sifirlaForm');
    var kurulumForm = el('kurulumForm');
    if (!kurulumForm) { return; }
    if (girisForm) { girisForm.hidden = true; }
    if (sifirlaForm) { sifirlaForm.hidden = true; }
    kurulumForm.hidden = false;
    var eposta = el('kurulumEposta');
    if (eposta) { eposta.value = kullanici.eposta || ''; }
    var bilgi = el('kurulumBilgi');
    if (bilgi) {
      bilgi.hidden = false;
      bilgi.textContent = (kullanici.eposta || '') + ' hesabı için henüz şifre belirlenmemiş. ' +
        'En az ' + minSifre() + ' karakterlik yeni şifrenizi belirleyin; bu adım yalnızca bir kez görünür.';
    }
    uyariGoster('kurulumUyari', '');
    uyariGoster('girisUyari', '');
    var alan = el('kurulumSifre');
    if (alan) { setTimeout(function () { try { alan.focus(); } catch (hata) { /* yok say */ } }, 40); }
  }

  /* İlk şifreyi belirler ve oturumu açar.
     B3 (2.29.0): eskiden bu yol `yetki.korunmasiz('sifreGuncelle')` ile yetki
     sarmalayıcısını atlıyordu. Kaçış yolu kaldırıldı; yazma işlemi
     `depo.ilkSifreBelirle` üzerinden yapılır. O fonksiyon ortak kayıt
     yapılandırılmışsa kendini reddeder, yani adresi bilen bir kişi paylaşılan
     kayıtta yönetici hesabının ilk şifresini belirleyemez. */
  function ilkKurulumTamamla(eposta, yeniSifre, sifreTekrar) {
    var kullanici = D.kullaniciEpostaBul(eposta);
    if (!kullanici) { throw kimlikHatasi(); }
    if (kullanici.aktif === false) { throw kimlikHatasi(); }
    if (!ilkKurulumMu(kullanici)) {
      throw new Error('Bu hesabın şifresi zaten belirlenmiş. Giriş sekmesini kullanın ya da şifrenizi sıfırlayın.');
    }
    if (bulutYapilandirilmis()) {
      throw new Error('Bu kurulum ortak kayıtla çalışıyor; ilk şifre belirleme kapalıdır. ' +
        'Hesabınızın şifresini yöneticiniz belirler.');
    }
    if (String(yeniSifre || '').length < minSifre()) {
      throw new Error('Yeni şifre en az ' + minSifre() + ' karakter olmalı.');
    }
    if (String(yeniSifre) !== String(sifreTekrar || '')) {
      throw new Error('Yeni şifreler birbiriyle uyuşmuyor.');
    }
    var guncel = D.ilkSifreBelirle(kullanici.eposta, String(yeniSifre));
    if (!guncel) { throw kimlikHatasi(); }
    try {
      D.denetimEkle({
        tur: 'sifre', islem: 'ilkKurulum', kullaniciId: guncel.id,
        kullaniciAd: guncel.adSoyad || '', ozet: 'İlk kurulumda şifre belirlendi'
      });
    } catch (hata) { /* denetim kaydı yazılamazsa işlem sürer */ }
    return guncel;
  }

  /* ---------- Şifre sıfırlama: KAPALI (B3 / 2.29.0) ---------- */
  /* Neden kapalı:
       · Kod istemcide üretiliyor, `localStorage['isgtakip.sifirlama']` içinde
         saklanıyor ve aynı istemcide doğrulanıyordu; yani "doğrulama"nın
         saldırgan tarafından yazılabilir olması dışında bir engel yoktu.
       · Posta servisi tanımsızken kod ekrana basılıyordu (6 haneli kod DOM'da).
       · Kayıtlı e-posta listesi hata metnine ekleniyordu.
     Statik sitede güvenilir sunucu tarafı yoktur: sıfırlama kodunun üretimi ve
     doğrulanması sunucuda yapılmadıkça bu akış güvenli hâle getirilemez.
     Sahte bir güvenlik görüntüsü üretmemek için özellik, Supabase Auth (R4)
     tamamlanana kadar kapalı tutulur. Kullanıcıya genel bilgilendirme gösterilir.
     Hiçbir koşulda kod üretilmez, DOM'a yazılmaz, localStorage'a kaydedilmez. */
  var SIFIRLAMA_KAPALI_METNI =
    'Şifre sıfırlama bu sürümde kapalıdır. Güvenli sıfırlama için sunucu tarafı ' +
    'doğrulama (Supabase Auth) gerekiyor; kurulana kadar şifreleri yönetici belirler. ' +
    'Lütfen yöneticinizle görüşün.';

  /* (2.29.0) İstemci taraflı sıfırlama bloğu kaldırıldı: kod üretimi, 
     `isgtakip.sifirlama` kaydı, e-posta gönderimi ve kod doğrulama yoktur. */

  function kabukHtml() {
    return '' +
      '<div class="giris-kart" role="dialog" aria-modal="true" aria-labelledby="girisBaslik">' +
        '<div class="giris-marka">' +
          '<span class="giris-logo" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24"><path d="M12 2 4 5v6.5c0 5 3.4 9.4 8 10.5 4.6-1.1 8-5.5 8-10.5V5l-8-3Zm-1.2 13.6-3.2-3.2 1.4-1.4 1.8 1.8 4.2-4.2 1.4 1.4-5.6 5.6Z"/></svg>' +
          '</span>' +
          '<span class="giris-marka-metin"><strong><span class="marka-isg">isg</span> takip</strong><small>İSG TAKİP MERKEZİ</small></span>' +
        '</div>' +
        '<h1 id="girisBaslik">Oturum aç</h1>' +
        '<p class="giris-aciklama">Yetkili hesabınızla giriş yapın. İşyeri kapsamınız ve işlem yetkileriniz hesabınıza tanımlıdır.</p>' +

        '<div class="sekme-satir giris-sekmeler" role="tablist" aria-label="Giriş yöntemi">' +
          '<button type="button" class="sekme aktif" role="tab" aria-selected="true" data-giris-sekme="giris">Giriş</button>' +
          '<button type="button" class="sekme" role="tab" aria-selected="false" data-giris-sekme="sifirla">Şifremi unuttum</button>' +
        '</div>' +

        '<form id="girisForm" class="giris-form" novalidate>' +
          '<label class="alan"><span>E-posta</span>' +
            '<input type="email" name="eposta" id="girisEposta" autocomplete="username" placeholder="ad.soyad@ornek.com" required>' +
          '</label>' +
          '<label class="alan"><span>Şifre</span>' +
            '<input type="password" name="sifre" id="girisSifre" autocomplete="current-password" placeholder="••••••" required>' +
          '</label>' +
          '<p class="form-uyari" id="girisUyari" role="alert" hidden></p>' +
          '<button type="submit" class="dugme birincil giris-dugme">Giriş yap</button>' +
        '</form>' +

        /* R0 (2.28.0): şifresiz doğan / ilk kurulum hesabı için tek seferlik
           şifre belirleme adımı. Giriş formu gizlenir, bu form görünür. */
        '<form id="kurulumForm" class="giris-form" hidden novalidate>' +
          '<h2 class="giris-alt-baslik">İlk kurulum</h2>' +
          '<p class="giris-ipucu" id="kurulumBilgi" hidden></p>' +
          '<input type="hidden" name="eposta" id="kurulumEposta">' +
          '<div class="form-izgara">' +
            '<label class="alan"><span>Yeni şifre</span>' +
              '<input type="password" name="sifre" id="kurulumSifre" autocomplete="new-password" placeholder="En az ' + minSifre() + ' karakter" required>' +
            '</label>' +
            '<label class="alan"><span>Yeni şifre (tekrar)</span>' +
              '<input type="password" name="sifreTekrar" id="kurulumSifreTekrar" autocomplete="new-password" placeholder="Şifreyi yineleyin" required>' +
            '</label>' +
          '</div>' +
          '<p class="form-uyari" id="kurulumUyari" role="alert" hidden></p>' +
          '<button type="submit" class="dugme birincil giris-dugme">Şifreyi belirle ve giriş yap</button>' +
        '</form>' +

        /* B3 (2.29.0): istemci taraflı sıfırlama kapatıldı. Sekme yalnızca
           bilgilendirme gösterir; e-posta/kod/şifre alanı ve kod kutusu YOKTUR. */
        '<div id="sifirlaForm" class="giris-form" hidden>' +
          '<h2 class="giris-alt-baslik">Şifre sıfırlama kapalı</h2>' +
          '<p class="giris-ipucu" id="sifirlaBilgi"></p>' +
        '</div>' +
      '</div>';
  }

  function sekmeSec(ad) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-giris-sekme]'), function (dugme) {
      var aktif = dugme.getAttribute('data-giris-sekme') === ad;
      dugme.classList.toggle('aktif', aktif);
      dugme.setAttribute('aria-selected', aktif ? 'true' : 'false');
    });
    var girisForm = el('girisForm');
    var sifirlaForm = el('sifirlaForm');
    var kurulumForm = el('kurulumForm');
    if (kurulumForm && !kurulumForm.hidden) { kurulumForm.hidden = true; }
    if (girisForm) { girisForm.hidden = ad !== 'giris'; }
    if (sifirlaForm) { sifirlaForm.hidden = ad !== 'sifirla'; }
    /* Sıfırlama sekmesi yalnızca bilgilendirme gösterir; hiçbir alan açılmaz. */
    if (ad === 'sifirla') { bilgiGoster(SIFIRLAMA_KAPALI_METNI); }
    var odak = ad === 'sifirla' ? null : el('girisEposta');
    if (odak) { setTimeout(function () { try { odak.focus(); } catch (hata) { /* yok say */ } }, 30); }
  }

  function bilgiGoster(metin) {
    var kutu = el('sifirlaBilgi');
    if (!kutu) { return; }
    kutu.textContent = metin || '';
  }

  function formDegerleri(form) {
    var alanlar = {};
    new FormData(form).forEach(function (deger, anahtar) { alanlar[anahtar] = String(deger).trim(); });
    return alanlar;
  }

  function bekle(ms) {
    return new Promise(function (coz) { setTimeout(coz, ms); });
  }

  var BULUT_BEKLEME_MS = 20000;

  /* Eşitlemenin gerçekten okunup okunmadığı senkronla()'nin dönüş değerinden
     değil durumundan anlaşılır: meşgul durumunda da false dönebiliyor. */
  function buluttanCek(BUL) {
    function siniflandir() {
      var bilgi = null;
      try { bilgi = BUL.ozet(); } catch (hata) { bilgi = null; }
      return (!bilgi || bilgi.asama !== 'hata') ? 'cekildi' : 'hata';
    }
    try {
      return Promise.resolve(BUL.senkronla()).then(siniflandir, function () { return 'hata'; });
    } catch (hata) {
      return Promise.resolve('hata');
    }
  }
  function zamanDamgasi(deger) {
    var t = Date.parse(deger);
    return isNaN(t) ? 0 : t;
  }
  /* ozet() asla akışı kırmamalı: giriş butonunun engelli kalmasına yol açar. */
  function sonSenkronuOku(BUL) {
    try { return zamanDamgasi((BUL.ozet() || {}).sonSenkron); } catch (hata) { return 0; }
  }

  /* Ortak kayıttan (Supabase) hesapları bir kez çeker.
     Dönen değer: 'cekildi' (bulut okundu), 'yok' (bulut kapalı),
     'mesgul' (eşitleme yetişmedi), 'hata' (ulaşılamadı).
     Açılışta başlayan ilk eşitleme tüm hesap listesini indirir ve mobil
     bağlantıda birkaç saniye sürebilir. O sırada tek istek kuralı yüzünden
     yeni istek açılamaz; eski kod bunu "eşitlendi" sanıp bayat yerel listeye
     bakıyor ve yeni cihazdaki kullanıcıya "hesap bulunamadı" diyordu. Şimdi
     süren isteğin bitmesi beklenir (azami BULUT_BEKLEME_MS). */
  function hesaplariBuluttanCek() {
    var BUL = ISG.bulut;
    if (!BUL || typeof BUL.senkronla !== 'function' || typeof BUL.ozet !== 'function') {
      return Promise.resolve('yok');
    }
    var bilgi;
    try { bilgi = BUL.ozet(); } catch (hata) { bilgi = null; }
    if (!bilgi || bilgi.asama === 'kapali') { return Promise.resolve('yok'); }
    var oncekiSenkron = sonSenkronuOku(BUL);

    /* Eski sürüm: bekleme kapısı yok, olduğu kadarını dene. */
    if (typeof BUL.boslugaBekle !== 'function') { return buluttanCek(BUL); }

    return Promise.resolve(BUL.boslugaBekle(BULUT_BEKLEME_MS)).then(function (bosladi) {
      if (!bosladi) { return 'mesgul'; }
      /* Beklerken açılış indirmesi BAŞARIYLA bittiyse liste zaten taze; aynı
         kaydı iki kez indirmeye gerek yok. İndirme başarısız olduysa sonSenkron
         ilerlemez ve aşağıda yeniden denenir; aksi hâlde bayat kayıttaki eski
         şifre yüzünden kullanıcıya "şifre hatalı" denirdi. */
      var sonrakiSenkron = sonSenkronuOku(BUL);
      if (sonrakiSenkron > oncekiSenkron) { return 'cekildi'; }
      return buluttanCek(BUL);
    });
  }

  /* Giriş sırasında ortak kayda ulaşılamazsa kullanıcıya ne olduğunu
     olduğu gibi anlatır: bağlantı sorunu ile süren eşitleme ayrı mesajdır. */
  var BULUT_DENEME_MESAJI = {
    /* Bulut bu cihazda kapalıysa hesap başka bir yere bakılmaz: kayıt yalnızca
       bu bilgisayarda tutulur, diğer cihazlar onu hiç göremez. */
    yok: ' Ortak kayıt (bulut) bu cihazda kapalı; hesabın bu bilgisayarda tanımlı olması gerekir.',
    hata: ' Ortak kayda ulaşılamadı; internet bağlantınızı denetleyip yeniden deneyin.',
    mesgul: ' Ortak kayıt hâlâ eşitleniyor; birkaç saniye sonra yeniden deneyin.'
  };

  /* Hesap yerelde bulunamadığında (yeni tarayıcı/uygulama) giriş reddedilmeden
     önce ortak kayıt denenir: kullanıcı listesi yalnızca bulutta olabilir. */
  function hesabiBulutlaAra(form, alanlar) {
    var dugme = form.querySelector ? form.querySelector('button[type="submit"]') : null;
    if (dugme) { dugme.disabled = true; }
    uyariGoster('girisUyari', 'Hesap bu cihazda tanımlı değil; ortak kayıt denetleniyor… bağlantı yavaşsa biraz sürebilir.');
    hesaplariBuluttanCek().then(function (sonuc) {
      if (dugme) { dugme.disabled = false; }
      uyariGoster('girisUyari', '');
      try {
        var kullanici = kullaniciDogrula(alanlar.eposta, alanlar.sifre);
        form.reset();
        girisiTamamla(kullanici);
      } catch (hata) {
        /* Hesap artık yereldeyse sorun yalnızca şifredir; bulut cümlesi
           eklemek kullanıcıyı yanıltır ("şifre hatalı" ile karışır). */
        var bulundu = !!D.kullaniciEpostaBul(alanlar.eposta);
        uyariGoster('girisUyari',
          hata.message + (bulundu ? '' : (BULUT_DENEME_MESAJI[sonuc] || '')));
      }
    });
  }

  function girisGonder(olay) {
    olay.preventDefault();
    var form = olay.target;
    if (!form || String(form.tagName).toUpperCase() !== 'FORM') { return; }
    var alanlar = formDegerleri(form);
    uyariGoster('girisUyari', '');
    if (!alanlar.eposta || !alanlar.sifre) {
      uyariGoster('girisUyari', 'E-posta ve şifre alanlarını doldurun.');
      return;
    }
    try {
      var kullanici = kullaniciDogrula(alanlar.eposta, alanlar.sifre);
      form.reset();
      girisiTamamla(kullanici);
    } catch (hata) {
      /* R0: şifresiz/ilk kurulum hesabında şifre denemesi yapılmaz; ekran
         tek seferlik şifre belirleme adımına geçer. */
      if (hata.kod === 'ilkKurulum' && hata.kullanici) {
        kurulumGoster(hata.kullanici);
        return;
      }
      /* Hesap yerelde hiç yoksa buluta bakılır; şifre/pasiflik hatasında
         (hesap yerelde var) bulut denemesi anlamsızdır. */
      if (!D.kullaniciEpostaBul(alanlar.eposta)) {
        hesabiBulutlaAra(form, alanlar);
        return;
      }
      uyariGoster('girisUyari', hata.message);
    }
  }

  /* İlk kurulum formu: yeni şifreyi belirler ve doğrudan oturum açar. */
  function kurulumGonder(olay) {
    olay.preventDefault();
    var form = olay.target;
    if (!form || String(form.tagName).toUpperCase() !== 'FORM') { return; }
    var alanlar = formDegerleri(form);
    uyariGoster('kurulumUyari', '');
    try {
      var kullanici = ilkKurulumTamamla(alanlar.eposta, alanlar.sifre, alanlar.sifreTekrar);
      form.reset();
      var kurulumForm = el('kurulumForm');
      if (kurulumForm) { kurulumForm.hidden = true; }
      var girisForm = el('girisForm');
      if (girisForm) { girisForm.hidden = false; }
      girisiTamamla(kullanici);
    } catch (hata) {
      uyariGoster('kurulumUyari', hata.message);
    }
  }

  function bagla() {
    if (baglandi) { return; }
    baglandi = true;

    document.addEventListener('submit', function (olay) {
      if (!olay.target) { return; }
      if (olay.target.id === 'girisForm') { girisGonder(olay); }
      if (olay.target.id === 'kurulumForm') { kurulumGonder(olay); }
    });

    document.addEventListener('click', function (olay) {
      var hedef = olay.target;
      if (!hedef || !hedef.closest) { return; }
      var sekme = hedef.closest('[data-giris-sekme]');
      if (sekme && katman && katman.contains(sekme)) {
        sekmeSec(sekme.getAttribute('data-giris-sekme'));
      }
    });
  }

  function kur() {
    if (katman) { return katman; }
    katman = el('girisKatman');
    if (!katman) { return null; }
    katman.innerHTML = kabukHtml();
    return katman;
  }

  function goster() {
    if (!kur()) { return; }
    katman.hidden = false;
    document.body.classList.add('oturum-yok');
    var kabuk = el('kabuk');
    if (kabuk) { kabuk.setAttribute('aria-hidden', 'true'); }
    var eposta = el('girisEposta');
    if (eposta) { setTimeout(function () { try { eposta.focus(); } catch (hata) { /* yok say */ } }, 60); }
  }

  function gizle() {
    if (katman) { katman.hidden = true; }
    document.body.classList.remove('oturum-yok');
    var kabuk = el('kabuk');
    if (kabuk) { kabuk.removeAttribute('aria-hidden'); }
  }

  /* Oturum varsa true döner; yoksa giriş ekranını gösterip false döner. */
  function baslat(geriCagirim) {
    sonrakiIslem = geriCagirim || null;
    bagla();
    if (Y.oturum()) {
      gizle();
      return true;
    }
    goster();
    return false;
  }

  ISG.giris = {
    baslat: baslat,
    goster: goster,
    gizle: gizle,
    cikis: cikis,
    sekmeSec: sekmeSec,
    kullaniciDogrula: kullaniciDogrula,
    ilkKurulumMu: ilkKurulumMu,
    ilkKurulumTamamla: ilkKurulumTamamla,
    kurulumGoster: kurulumGoster,
    sifreMinUzunluk: minSifre,
    /* B3 (2.29.0): sıfırlama API'si kaldırıldı.
       Eskiden açık olan `kodGonder`, `kodDogrula`, `sifreSifirla`,
       `sifirlamaOku`, `sifirlamaSil`, `kodGecerlilikDk` ve `denemeSiniri`
       istemci taraflı sıfırlamayı dışarıya açıyordu. Kod istemcide üretilip
       saklandığı için bu API güvenlik sağlamıyordu. */
    sifirlamaKapali: true,
    sifirlamaBilgi: SIFIRLAMA_KAPALI_METNI
  };
})(window);

