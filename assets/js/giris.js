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
    /* FAZ-1: pilot Supabase Auth yansıması YEREL parola ile giriş yapamaz.
       Bu kayıtlar cihazda yalnız oturum modelini (yetki.oturum) beslemek için
       tutulur; kimlik doğrulaması daima Supabase Auth + isg_uyelik üzerindendir. */
    if (kullanici.pilot === true) { throw kimlikHatasi(); }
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

  /* ---------- Pilot Supabase Auth (FAZ-1) ----------

     Pilot modda oturum Supabase Auth (GoTrue) üzerinden açılır:
       POST {url}/auth/v1/token?grant_type=password  → access_token + user
       GET  {url}/rest/v1/isg_uyelik?...             → aktif üyelik (rol/OSGB)
       POST {url}/auth/v1/logout                     → sunucu oturumunu kapat
       POST {url}/auth/v1/recover                    → şifre sıfırlama bağlantısı
       PUT  {url}/auth/v1/user                       → sıfırlama dönüşü: yeni şifre
     FAZ-2 (Y-1): `access_token` veri katmanına (bulut.js) yalnız
     `pilotTokenAl()` üzerinden verilir; kurtarma (recovery) oturumu ayrıdır ve
     veri isteklerine açılmaz.
     Dış SDK/CDN KULLANILMAZ; yalnız `fetch` (CSP `connect-src` zaten
     `https://*.supabase.co` içerir; `_headers` değişmez).

     Pilot mod koşulu (üçü birlikte):
       (1) `ISG_KIMLIK` tanımlı,
       (2) `url` geçerli bir `https://<ref>.supabase.co` + `anahtar` publishable
           (anon) yetkili (bkz. `pilotAnahtarGecerliMi`; `service_role`,
           `sb_secret_`, placeholder ve çözülemeyen anahtar REDDEDİLİR),
       (3) `sifreAktarimi === false`.
     EK SINIR (geriye dönük uyumluluk): DONDURULMUŞ eski GitHub Pages projesi
     (`liosxpgtdbtpharkirmt`) kimliğiyle pilot Auth ÇALIŞMAZ; o projede
     `isg_uyelik` tablosu yoktur ve eski yerel/bulut davranışı %100 korunur.
     Açık istek için `ISG_KIMLIK.pilotAuth === true`, açık kapatma için
     `ISG_KIMLIK.pilotAuth === false` yazılabilir (varsayılan: eski proje hariç
     açık). Böylece eski GitHub Pages / yerel mod davranışı DEĞİŞMEZ.

     Güvenlik notları:
       · `access_token` YALNIZ BELLEKTE tutulur (localStorage'a YAZILMAZ);
         çıkışta hem sunucu oturumu kapatılır hem bellek temizlenir.
       · Sunucunun `message`/`error_description`/`hint` alanları kullanıcıya
         AKTARILMAZ (bkz. bulut.js H.8-C); kullanıcı yalnız sabit metin görür.
       · B3: hesap envanteri ifşa edilmez — kimlik hatası tek genel metindir
         (`E-posta veya şifre hatalı.`); hesap yok/pasif/şifre yanlış ayrımı
         yapılmaz.
       · FAIL-CLOSED: Auth başarılı olsa bile aktif `isg_uyelik` satırı yoksa
         (ya da satır başka kullanıcıya aitse / `aktif` açıkça true değilse)
         oturum AÇILMAZ ve açılan Auth oturumu kapatılır. */
  var PILOT_PROJE_DESENI = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i;
  var ESKI_PROJE_URL_DESENI = /^https:\/\/liosxpgtdbtpharkirmt\.supabase\.co$/i;
  var PILOT_ZAMAN_ASIMI = 20000;
  var PILOT_BAGLANTI_HATASI = 'Ortak kayda ulaşılamadı; internet bağlantınızı denetleyip yeniden deneyin.';
  var PILOT_UYELIK_HATASI = 'Hesabınıza tanımlı aktif bir üyelik bulunamadı; yöneticinizle görüşün.';
  var PILOT_OTURUM_HATASI = 'Oturum açılamadı; lütfen yeniden deneyin.';
  var PILOT_SIFIRLAMA_HATASI = 'Şifre sıfırlama şu anda yapılamadı; biraz sonra yeniden deneyin.';
  var PILOT_SIFIRLAMA_BEKLEME = 'Bağlantı gönderiliyor…';
  /* Supabase recover, kayıtlı olmayan adres için de 2xx döner; kullanıcıya
     her durumda aynı genel onay verilir (hesap envanteri ifşa edilmez). */
  var PILOT_SIFIRLAMA_GONDERILDI =
    'Eğer bu adres kayıtlıysa şifre sıfırlama bağlantısı e-posta adresinize gönderildi. ' +
    'Gelen kutunuzu (ve istenmeyen posta klasörünü) denetleyin.';
  var PILOT_SIFIRLAMA_ACIKLAMA =
    'E-posta adresinizi girin; kayıtlıysa şifre sıfırlama bağlantısı gönderilir.';

  /* FAZ-2: şifre sıfırlama bağlantısından dönüş (recovery). Sabit metinlerdir;
     sunucu hata gövdesi (message/error_description/hint) kullanıcıya taşınmaz. */
  var PILOT_KURTARMA_BASLIK = 'Yeni şifrenizi belirleyin';
  var PILOT_KURTARMA_ACIKLAMA =
    'Sıfırlama bağlantınız doğrulandı. Hesabınız için yeni bir şifre belirleyin.';
  var PILOT_KURTARMA_SURESI_HATASI =
    'Sıfırlama bağlantısının süresi dolmuş ya da bağlantı geçersiz. ' +
    'Lütfen şifre sıfırlama bağlantısını yeniden isteyin.';
  var PILOT_SIFRE_GUNCELLE_HATASI = 'Şifre güncellenemedi; biraz sonra yeniden deneyin.';
  var PILOT_SIFRE_GUNCELLENDI =
    'Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz.';

  /* FAZ-4.1b: yöneticinin geçici şifreyle açtığı hesap. Sunucu
     `user_metadata.sifre_degistir = true` işaretler; kullanıcı giriş yapınca
     oturum AÇILMADAN önce bu ekran gösterilir ve yeni şifre belirlemesi
     istenir. Şifre güncellendiğinde işaret `false` yapılır. */
  var PILOT_ILK_SIFRE_BASLIK = 'İlk giriş: lütfen yeni şifrenizi belirleyin';
  var PILOT_ILK_SIFRE_ACIKLAMA =
    'Hesabınız geçici bir şifreyle açıldı. Güvenliğiniz için devam etmeden önce ' +
    'yalnız sizin bileceğiniz yeni bir şifre belirleyin.';

  /* GECE-06 (P0-B.5e): oturum yenileme sabitleri. Sunucu hata gövdesi
     (message/error_description/hint) kullanıcıya taşınmaz. */
  var PILOT_YENILEME_HATASI =
    'Oturumunuzun süresi doldu; lütfen yeniden giriş yapın.';
  /* Access token süresi dolmadan bu kadar önce proaktif yenileme denenir. */
  var PILOT_YENILEME_ESIGI_MS = 60000;

  /* Yalnız bellek: access_token localStorage'a yazılmaz. */
  var pilotToken = null;
  /* GECE-06 (P0-B.5e): `refresh_token` ve access token bitiş zamanı da YALNIZ
     bellekte tutulur. localStorage/sessionStorage'a yazılmaz, loglanmaz
     (P6 kaynak taraması). Sayfa yenilendiğinde pilot oturumu düşer. */
  var pilotRefreshToken = null;
  var pilotTokenBitis = 0;
  var pilotYenilemeZamanlayici = null;
  var pilotYenilemeSuruyor = null;
  /* FAZ-2: kurtarma (recovery) oturumu. YALNIZ yeni şifre yazma isteğinde
     (PUT /auth/v1/user) kullanılır; `pilotTokenAl` bu değeri DÖNDÜRMEZ, veri
     isteklerine açılmaz. Güncellemeden sonra sunucu oturumu kapatılır ve
     değer bellekten silinir. */
  var pilotKurtarmaToken = null;
  var kurtarmaAcik = false;
  /* FAZ-4.1b: ilk giriş şifre belirleme adımı. Kullanıcı kaydı YALNIZ
     bellekte tutulur (oturum henüz açılmadı); sayfa yenilenirse adım
     yeniden gösterilir. */
  var ilkSifreKullanici = null;
  var ilkSifreAcik = false;

  /* O-1 (FAZ-1b): istemciye gömülen Supabase anahtarı FAIL-CLOSED doğrulanır.
     Tarayıcıya giden anahtar yalnız "publishable" (anon) yetkili olabilir;
     RLS'i atlayan `service_role` anahtarı bu dosyaya yanlışlıkla yazılırsa
     uygulama onunla ÇALIŞMAZ, pilot mod kapalı kalır ve yerel-only (çevrimdışı)
     moda düşer. Kabul edilen iki biçim:
       · Legacy JWT anahtarı: 3 parçalı, 2. parça base64url JSON ve `role`
         alanı TAM OLARAK 'anon' olmalıdır.
       · Yeni anahtar biçimi: `sb_publishable_` önekli.
     Reddedilenler: placeholder metinler, `sb_secret_` anahtarları, çözülemeyen
     JWT, `role` alanı olmayan gövde ve 'anon' dışındaki her rol. */
  var PILOT_ANAHTAR_YER_TUTUCU = /BURAYA|PLACEHOLDER|YENI-PILOT/i;
  var PILOT_YENI_ANAHTAR_ONEKI = 'sb_publishable_';
  var PILOT_GIZLI_ANAHTAR_ONEKI = /^sb_secret_/i;

  /* JWT gövdesindeki `role` alanını okur. Dönüş: rol adı (string) ya da null.
     Çözme yapılamazsa (atob yok, bozuk base64/JSON, beklenmeyen biçim) null
     döner; çağıran bunu RET olarak yorumlar. */
  function pilotAnahtarRolu(anahtar) {
    var parcalar = String(anahtar || '').split('.');
    if (parcalar.length !== 3) { return null; }
    if (typeof global.atob !== 'function') { return null; }
    var govde = parcalar[1].replace(/-/g, '+').replace(/_/g, '/');
    while (govde.length % 4 !== 0) { govde += '='; }
    try {
      /* atob tek baytlık karakter döndürür; JWT başlık/gövde alanları ASCII
         olduğundan JSON.parse için bu yeterlidir. */
      var veri = JSON.parse(global.atob(govde));
      if (!veri || typeof veri !== 'object') { return null; }
      return typeof veri.role === 'string' ? veri.role : null;
    } catch (hata) {
      return null;
    }
  }

  function pilotAnahtarGecerliMi(anahtar) {
    if (!anahtar || anahtar.length < 20) { return false; }
    if (PILOT_ANAHTAR_YER_TUTUCU.test(anahtar)) { return false; }
    if (PILOT_GIZLI_ANAHTAR_ONEKI.test(anahtar)) { return false; }
    if (anahtar.indexOf(PILOT_YENI_ANAHTAR_ONEKI) === 0) { return true; }
    return pilotAnahtarRolu(anahtar) === 'anon';
  }

  function pilotYapilandirma() {
    var ham = global.ISG_KIMLIK;
    if (!ham || typeof ham !== 'object') { return null; }
    if (ham.sifreAktarimi !== false) { return null; }
    if (ham.pilotAuth === false) { return null; }
    var url = String(ham.url || '').trim().replace(/\/+$/, '');
    var anahtar = String(ham.anahtar || '').trim();
    if (!PILOT_PROJE_DESENI.test(url)) { return null; }
    if (!pilotAnahtarGecerliMi(anahtar)) { return null; }
    /* Dondurulmuş eski GitHub Pages projesi: pilot Auth KAPALI (açık istek yoksa). */
    if (ham.pilotAuth !== true && ESKI_PROJE_URL_DESENI.test(url)) { return null; }
    return { url: url, anahtar: anahtar };
  }

  function pilotHata(mesaj, tur) {
    var hata = new Error(mesaj);
    hata.mesaj = mesaj;
    hata.tur = tur || 'pilot';
    return hata;
  }

  /* Tek HTTP turu. Dönüş: { tamam, kod, govde } — ağ/zaman aşımı hatası sabit
     metinle `pilotHata` olarak reddedilir. Sunucu hata gövdesi kullanıcıya
     taşınmaz; HTTP kodu yalnız programatik teşhis içindir. */
  function pilotIstek(yap, yol, secenek) {
    var sec = secenek || {};
    if (typeof global.fetch !== 'function') {
      return Promise.reject(pilotHata(PILOT_BAGLANTI_HATASI, 'destek'));
    }
    var basliklar = {
      apikey: yap.anahtar,
      Authorization: 'Bearer ' + (sec.token || yap.anahtar),
      Accept: 'application/json'
    };
    var istekSecenek = { method: sec.yontem || 'GET', headers: basliklar, cache: 'no-store' };
    if (sec.govde) {
      basliklar['Content-Type'] = 'application/json';
      istekSecenek.body = JSON.stringify(sec.govde);
    }
    var kontrol = null;
    if (typeof global.AbortController === 'function') {
      kontrol = new global.AbortController();
      istekSecenek.signal = kontrol.signal;
    }
    var zamanlayici = global.setTimeout(function () {
      if (kontrol) { kontrol.abort(); }
    }, PILOT_ZAMAN_ASIMI);
    return global.fetch(yap.url + yol, istekSecenek).then(function (yanit) {
      global.clearTimeout(zamanlayici);
      return yanit.text().then(function (metin) {
        var ham = typeof metin === 'string' ? metin : '';
        var govde = null;
        if (ham.trim()) {
          try { govde = JSON.parse(ham); } catch (hata) { govde = null; }
        }
        return { tamam: !!yanit.ok, kod: Number(yanit.status) || 0, govde: govde };
      }, function () {
        throw pilotHata(PILOT_BAGLANTI_HATASI, 'ag');
      });
    }, function (hata) {
      global.clearTimeout(zamanlayici);
      throw pilotHata(PILOT_BAGLANTI_HATASI,
        (hata && hata.name === 'AbortError') ? 'zaman_asimi' : 'ag');
    });
  }

  /* Sunucu oturumunu kapatır. Ağ hatası YUTULUR: istemci tarafı temizlik
     (pilotToken) çağıran tarafından zaten yapılmıştır; çıkış her durumda
     tamamlanır. Dönüş: Promise<boolean> (sunucu onayı). */
  function pilotOturumuKapat(yap, token) {
    if (!yap || !token) { return Promise.resolve(false); }
    return pilotIstek(yap, '/auth/v1/logout', { yontem: 'POST', token: token })
      .then(function () { return true; }, function () { return false; });
  }

  /* GECE-06: pilot oturumun bellek durumunu (access_token, refresh_token,
     bitiş zamanı, zamanlayıcı, süren yenileme) SENKRON temizler. Çıkışta,
     yenileme hatasında ve süresi geçmiş token'la karşılaşıldığında çağrılır
     (fail-closed: yarım kalmış oturum bırakılmaz). */
  function pilotOturumDurumunuTemizle() {
    pilotToken = null;
    pilotRefreshToken = null;
    pilotTokenBitis = 0;
    if (pilotYenilemeZamanlayici) {
      global.clearTimeout(pilotYenilemeZamanlayici);
      pilotYenilemeZamanlayici = null;
    }
    pilotYenilemeSuruyor = null;
  }

  /* Access token bitiş zamanını (epoch ms) hesaplar. `expires_in` yoksa ya da
     geçersizse 0 döner: süre bilinmiyorsa token süresiz sayılır (eski davranış). */
  function pilotBitisHesapla(govde) {
    var saniye = Number((govde || {}).expires_in);
    if (!isFinite(saniye) || saniye <= 0) { return 0; }
    return Date.now() + saniye * 1000;
  }

  /* Auth yanıtındaki oturum alanlarını belleğe alır ve yenileme zamanlayıcısını
     kurar. `refresh_token`/`expires_in` yoksa oturum yine açılır; yalnız
     yenileme yeteneği olmaz (süresi dolunca fail-closed düşer). */
  function pilotOturumBilgisiKur(govde) {
    var kaynak = govde || {};
    pilotRefreshToken = (typeof kaynak.refresh_token === 'string' && kaynak.refresh_token)
      ? kaynak.refresh_token : null;
    pilotTokenBitis = pilotBitisHesapla(kaynak);
    pilotYenilemeZamanla();
  }

  /* Süresi dolmadan `PILOT_YENILEME_ESIGI_MS` önce bir kez yenileme dener.
     Zamanlayıcı yalnız `pilotTokenYenile()` çağırır; başarısızlıkta durum
     temizlenir (fail-closed) ve yeni zamanlayıcı kurulmaz. */
  function pilotYenilemeZamanla() {
    if (pilotYenilemeZamanlayici) {
      global.clearTimeout(pilotYenilemeZamanlayici);
      pilotYenilemeZamanlayici = null;
    }
    if (!pilotRefreshToken || !pilotTokenBitis) { return; }
    var kalan = pilotTokenBitis - Date.now() - PILOT_YENILEME_ESIGI_MS;
    if (kalan < 0) { kalan = 0; }
    pilotYenilemeZamanlayici = global.setTimeout(function () {
      pilotYenilemeZamanlayici = null;
      pilotTokenYenile().then(function () {}, function () {});
    }, kalan);
  }

  /* GECE-06: `refresh_token` ile access_token yeniler (tek uçuş: eşzamanlı
     çağrılar aynı Promise'i paylaşır). Dönüş: Promise<{ token }>.
     Başarısızlık (4xx/5xx, ağ, zaman aşımı, eksik alan) → BÜTÜN pilot oturum
     durumu temizlenir ve sabit metinli hata reddedilir; sunucu gövdesi
     taşınmaz. Token'lar yalnız bellekte kalır. */
  function pilotTokenYenile() {
    var yap = pilotYapilandirma();
    if (!yap || !pilotRefreshToken) {
      pilotOturumDurumunuTemizle();
      return Promise.reject(pilotHata(PILOT_YENILEME_HATASI, 'oturum_yok'));
    }
    if (pilotYenilemeSuruyor) { return pilotYenilemeSuruyor; }
    pilotYenilemeSuruyor = pilotIstek(yap, '/auth/v1/token?grant_type=refresh_token', {
      yontem: 'POST', govde: { refresh_token: pilotRefreshToken }
    }).then(function (yanit) {
      pilotYenilemeSuruyor = null;
      var govde = yanit.govde || {};
      var yeniToken = (yanit.tamam && typeof govde.access_token === 'string')
        ? govde.access_token : '';
      if (!yeniToken) {
        pilotOturumDurumunuTemizle();
        throw pilotHata(PILOT_YENILEME_HATASI, 'oturum_yok');
      }
      pilotToken = yeniToken;
      /* Rotasyon: yeni refresh_token döndüyse o kullanılır, dönmediyse mevcut
         değer korunur. */
      if (typeof govde.refresh_token === 'string' && govde.refresh_token) {
        pilotRefreshToken = govde.refresh_token;
      }
      pilotTokenBitis = pilotBitisHesapla(govde);
      pilotYenilemeZamanla();
      return { token: yeniToken };
    }, function () {
      pilotYenilemeSuruyor = null;
      pilotOturumDurumunuTemizle();
      throw pilotHata(PILOT_YENILEME_HATASI, 'oturum_yok');
    });
    return pilotYenilemeSuruyor;
  }

  /* Aktif üyeliği okur. RLS `isg_uyelik_select` zaten yalnız kendi satırını
     gösterir; sorgu ayrıca `user_id=eq.<uid>` ve `aktif=eq.true` süzer ve
     sonuç istemcide de doğrulanır (çift kilit / fail-closed). */
  function pilotUyelikOku(yap, token, kullanici) {
    var uid = String((kullanici && kullanici.id) || '');
    var yol = '/rest/v1/isg_uyelik?select=id,user_id,osgb_id,rol,nitelik,uzman_sinifi,belge_bitis,aktif' +
      '&user_id=eq.' + encodeURIComponent(uid) + '&aktif=eq.true&limit=1';
    return pilotIstek(yap, yol, { token: token }).then(function (yanit) {
      if (!yanit.tamam) {
        if (yanit.kod === 401 || yanit.kod === 403) { throw pilotHata(GENEL_KIMLIK_HATASI, 'kimlik'); }
        throw pilotHata(PILOT_BAGLANTI_HATASI, 'uyelik');
      }
      if (!Array.isArray(yanit.govde)) { throw pilotHata(PILOT_BAGLANTI_HATASI, 'uyelik'); }
      var uyelik = yanit.govde[0] || null;
      if (!uyelik || uyelik.aktif !== true || String(uyelik.user_id || '') !== uid) {
        throw pilotHata(PILOT_UYELIK_HATASI, 'uyelik');
      }
      return uyelik;
    });
  }

  /* Auth kullanıcısı + aktif üyelikten yerel yansıma girdisini üretir.
     (Yazma `depo.pilotKullaniciKaydet` içinde açık listeyle yapılır.) */
  function pilotYansimaKur(authKullanici, uyelik, eposta) {
    var ust = (authKullanici && authKullanici.user_metadata) || {};
    var ad = String(ust.ad_soyad || ust.adSoyad || ust.full_name || '').trim();
    var adres = String(authKullanici.email || eposta || '').trim().toLowerCase();
    return {
      pilotUserId: String(authKullanici.id || ''),
      eposta: adres,
      adSoyad: ad || adres,
      gorev: String(ust.gorev || '').trim(),
      rol: String(uyelik.rol || ''),
      osgbId: String(uyelik.osgb_id || ''),
      nitelik: uyelik.nitelik || '',
      uzmanSinifi: uyelik.uzman_sinifi || '',
      belgeBitis: uyelik.belge_bitis || '',
      /* FAZ-4.1b: yönetici geçici şifre verdiyse sunucu bu işareti koyar.
         Yalnız `true` ise ilk girişte şifre değiştirme adımı açılır; yerel
         yansıma kaydına YAZILMAZ (her girişte sunucudan yeniden okunur). */
      sifreDegistir: ust.sifre_degistir === true
    };
  }

  /* Supabase Auth ile oturum açar ve aktif üyeliği doğrular.
     Dönüş: Promise<{ token, kullanici }>. Oturum AÇMAZ (çağıran yapar). */
  function pilotOturumAc(eposta, sifre) {
    var yap = pilotYapilandirma();
    if (!yap) { return Promise.reject(pilotHata(PILOT_OTURUM_HATASI, 'mod')); }
    return pilotIstek(yap, '/auth/v1/token?grant_type=password', {
      yontem: 'POST', govde: { email: String(eposta || ''), password: String(sifre || '') }
    }).then(function (yanit) {
      if (!yanit.tamam) {
        /* 400/401/422: hesap yok, pasif ya da şifre yanlış → TEK genel metin. */
        if (yanit.kod === 400 || yanit.kod === 401 || yanit.kod === 422) {
          throw pilotHata(GENEL_KIMLIK_HATASI, 'kimlik');
        }
        throw pilotHata(PILOT_BAGLANTI_HATASI, 'baglanti');
      }
      var govde = yanit.govde || {};
      var token = typeof govde.access_token === 'string' ? govde.access_token : '';
      var authKullanici = (govde.user && typeof govde.user === 'object') ? govde.user : null;
      if (!token || !authKullanici || !authKullanici.id) {
        throw pilotHata(GENEL_KIMLIK_HATASI, 'kimlik');
      }
      return pilotUyelikOku(yap, token, authKullanici).then(function (uyelik) {
        pilotToken = token;
        /* GECE-06: refresh_token + bitiş zamanı belleğe alınır, yenileme
           zamanlayıcısı kurulur. Token'lar hiçbir depoya yazılmaz. */
        pilotOturumBilgisiKur(govde);
        return { token: token, kullanici: pilotYansimaKur(authKullanici, uyelik, eposta) };
      }, function (hata) {
        /* Üyelik doğrulanamadı: açılan Auth oturumu beklemede BIRAKILMAZ. */
        return pilotOturumuKapat(yap, token).then(function () { throw hata; }, function () { throw hata; });
      });
    });
  }

  /* Çıkış: istemci token'ı HER durumda (senkron) temizlenir, ardından sunucu
     oturumu kapatılır. Dönüş: Promise<boolean>. */
  function pilotCikis() {
    var yap = pilotYapilandirma();
    var token = pilotToken;
    /* GECE-06: access_token ile birlikte refresh_token, bitiş zamanı ve
       yenileme zamanlayıcısı da senkron temizlenir. */
    pilotOturumDurumunuTemizle();
    if (!yap || !token) { return Promise.resolve(false); }
    return pilotOturumuKapat(yap, token);
  }

  /* FAZ-2 (Y-1): `access_token`'ı YALNIZ veri katmanına (bulut.js) veren
     kontrollü okuma. Token hiçbir yerde saklanmaz ve loglanmaz; pilot mod
     kapalıysa ya da oturum yoksa null döner (fail-closed). Kurtarma
     (recovery) token'ı buradan VERİLMEZ: o yalnız şifre güncellemesinde
     kullanılır.

     GECE-06: süresi geçmiş access_token DÖNDÜRÜLMEZ (fail-closed). Bu durumda
     refresh_token varsa yenileme arka planda bir kez denenir: başarılı olursa
     sonraki okuma yeni token'ı alır, başarısız olursa tüm pilot oturum durumu
     temizlenir. Çağıran taraf bekletilmez; null dönüşü `oturum_yok` demektir. */
  function pilotTokenAl() {
    if (!pilotYapilandirma()) { return null; }
    if (typeof pilotToken !== 'string' || !pilotToken) { return null; }
    if (pilotTokenBitis && Date.now() >= pilotTokenBitis) {
      if (pilotRefreshToken) {
        if (!pilotYenilemeSuruyor) {
          pilotTokenYenile().then(function () {}, function () {});
        }
        return null;
      }
      /* FAZ-3.5 / B-5: refresh_token YOKSA süresi geçmiş access_token bellekte
         BIRAKILMAZ. Eskiden yalnız `null` dönülüyor, `pilotToken` yerinde
         kalıyordu: `pilotOturumAcik()` true, `oturumVar` (bu kapı) false →
         tutarsız durum. Durum senkron temizlenir (fail-closed). */
      pilotOturumDurumunuTemizle();
      return null;
    }
    return pilotToken;
  }

  /* FAZ-3.5 / B-5: `pilotTokenAl()` ile AYNI kural — süresi geçmiş token
     "açık oturum" sayılmaz. Böylece `pilotOturumAcik()`, `ISG.bulut.pilot.
     oturumVar()` ve `pilotTokenAl()` aynı anda aynı şeyi söyler. */
  function pilotOturumAcikMi() {
    if (typeof pilotToken !== 'string' || !pilotToken) { return false; }
    if (pilotTokenBitis && Date.now() >= pilotTokenBitis) { return false; }
    return true;
  }

  /* Şifre sıfırlama bağlantısı ister. Yanıt ne olursa olsun kullanıcıya
     hesabın varlığını ele vermeyen TEK genel onay gösterilir. */
  function pilotSifreSifirla(eposta) {
    var yap = pilotYapilandirma();
    if (!yap) { return Promise.reject(pilotHata(PILOT_OTURUM_HATASI, 'mod')); }
    return pilotIstek(yap, '/auth/v1/recover', {
      yontem: 'POST', govde: { email: String(eposta || '') }
    }).then(function (yanit) {
      if (yanit.tamam) { return true; }
      if (yanit.kod === 400 || yanit.kod === 422) { return true; }
      throw pilotHata(PILOT_SIFIRLAMA_HATASI, 'sifirlama');
    });
  }

  /* ---------- FAZ-2: şifre sıfırlama dönüşü (recovery) ----------

     Supabase sıfırlama bağlantısı kullanıcıyı sitede
       #access_token=…&refresh_token=…&type=recovery
     ile açar. Hash tarayıcı geçmişine/yer imlerine sızabildiği için token
     OKUNUR ve `history.replaceState` ile adres çubuğundan SİLİNİR; yeni şifre

       PUT {url}/auth/v1/user
       Authorization: Bearer <recovery_token>
       { "password": "…" }

     ile yazılır. Başarıda kurtarma oturumu kapatılır, token bellekten silinir
     ve giriş ekranına dönülür. Kurtarma token'ı veri isteklerinde KULLANILMAZ
     (`pilotTokenAl` onu döndürmez).

     Yalnız PİLOT modda çalışır: eski GitHub Pages / yerel kurulumda
     `type=recovery` hash'i İŞLENMEZ ve hiçbir Auth çağrısı yapılmaz. */

  /* `#a=1&b=2` → { a:'1', b:'2' }. Çözülemeyen parça olduğu gibi korunur. */
  function pilotHashAlanlari(hash) {
    var alanlar = {};
    String(hash || '').replace(/^#/, '').split('&').forEach(function (parca) {
      if (!parca) { return; }
      var i = parca.indexOf('=');
      var ad = i < 0 ? parca : parca.slice(0, i);
      var deger = i < 0 ? '' : parca.slice(i + 1);
      try {
        alanlar[decodeURIComponent(ad)] = decodeURIComponent(deger.replace(/\+/g, ' '));
      } catch (hata) {
        alanlar[ad] = deger;
      }
    });
    return alanlar;
  }

  /* Token'ı adres çubuğundan ve geçmiş kaydından siler. */
  function pilotHashTemizle() {
    try {
      var yol = String(global.location.pathname || '/') + String(global.location.search || '');
      global.history.replaceState(null, '', yol);
    } catch (hata) {
      try { global.location.hash = ''; } catch (yok) { /* yok say */ }
    }
  }

  /* Sayfa açılışında recovery hash'i varsa: hash temizlenir, token belleğe
     alınır ve "yeni şifre" formu açılır. Dönüş: true → form gösterilmeli. */
  function pilotKurtarmaBaslat() {
    if (!pilotYapilandirma()) { return false; }
    var alanlar = pilotHashAlanlari(global.location && global.location.hash);
    if (alanlar.type !== 'recovery') { return false; }
    var token = typeof alanlar.access_token === 'string' ? alanlar.access_token.trim() : '';
    /* Token eksik olsa bile hash temizlenir: yarım kalmış parametreler
       adres çubuğunda taşınmaz. */
    pilotHashTemizle();
    if (!token) { return false; }
    pilotKurtarmaToken = token;
    kurtarmaAcik = true;
    return true;
  }

  /* Yeni şifreyi kurtarma oturumuyla (veya ilk giriş adımında geçerli
     oturumla) yazar. Dönüş: Promise<true>.
     `sifreDegistirKapat` true ise aynı istekte `data` ile
     `user_metadata.sifre_degistir = false` işaretlenir (GoTrue `data`yı
     mevcut meta veriyle BİRLEŞTİRİR; diğer alanlar korunur).
     Hatalar sabit metinlidir; sunucu gövdesi (message/hint) TAŞINMAZ. */
  function pilotSifreGuncelle(yap, token, yeniSifre, sifreDegistirKapat) {
    var govde = { password: String(yeniSifre || '') };
    if (sifreDegistirKapat === true) { govde.data = { sifre_degistir: false }; }
    return pilotIstek(yap, '/auth/v1/user', {
      yontem: 'PUT', token: token, govde: govde
    }).then(function (yanit) {
      if (yanit.tamam) { return true; }
      var hata;
      if (yanit.kod === 401 || yanit.kod === 403) {
        hata = pilotHata(PILOT_KURTARMA_SURESI_HATASI, 'kurtarma');
      } else if (yanit.kod === 400 || yanit.kod === 422) {
        hata = pilotHata('Yeni şifre kurallara uymuyor; en az ' + minSifre() +
          ' karakterlik farklı bir şifre belirleyin.', 'kurtarma');
      } else {
        hata = pilotHata(PILOT_SIFRE_GUNCELLE_HATASI, 'kurtarma');
      }
      hata.durum = yanit.kod;
      throw hata;
    });
  }

  function formDugmesi(form) {
    return (form && form.querySelector) ? form.querySelector('button[type="submit"]') : null;
  }

  /* Meşgul durumu: düğme kilitlenir + form `aria-busy` ile işaretlenir
     (ekran okuyucu bekleme durumunu bildirir; çift gönderim engellenir). */
  function mesgulAyarla(form, mesgul) {
    var dugme = formDugmesi(form);
    if (dugme) { dugme.disabled = !!mesgul; }
    if (form && form.setAttribute) {
      if (mesgul) { form.setAttribute('aria-busy', 'true'); }
      else { form.removeAttribute('aria-busy'); }
    }
  }

  /* Pilot modda giriş formu: gerçek Supabase Auth + aktif üyelik doğrulaması. */
  function pilotGirisGonder(form, alanlar) {
    mesgulAyarla(form, true);
    uyariGoster('girisUyari', 'Ortak kayıt (Supabase Auth) üzerinden doğrulanıyor…');
    pilotOturumAc(alanlar.eposta, alanlar.sifre).then(function (sonuc) {
      mesgulAyarla(form, false);
      uyariGoster('girisUyari', '');
      /* FAZ-4.1b: hesap geçici şifreyle açıldıysa oturum HENÜZ AÇILMAZ;
         önce yeni şifre belirleme adımı gösterilir. Auth oturumu (bellekteki
         token) yalnız şifre yazma isteğinde kullanılır; uygulama oturumu
         (`yetki.oturum`) açılmadığı için veri katmanı çalışmaz. */
      if (sonuc.kullanici && sonuc.kullanici.sifreDegistir === true) {
        try { form.reset(); } catch (hata) { /* yok say */ }
        ilkSifreGoster(sonuc.kullanici);
        return;
      }
      var kullanici;
      try {
        kullanici = D.pilotKullaniciKaydet(sonuc.kullanici);
      } catch (hata) {
        /* Yerel yansıma yazılamadıysa oturum AÇILMAZ; Auth oturumu kapatılır. */
        pilotCikis();
        uyariGoster('girisUyari', PILOT_OTURUM_HATASI);
        return;
      }
      try { form.reset(); } catch (hata) { /* yok say */ }
      girisiTamamla(kullanici);
    }, function (hata) {
      mesgulAyarla(form, false);
      /* Yalnız modülün sabit metinleri gösterilir (sunucu gövdesi taşınmaz). */
      uyariGoster('girisUyari', (hata && hata.mesaj) || GENEL_KIMLIK_HATASI);
    });
  }

  /* Pilot modda şifre sıfırlama formu. */
  function pilotSifirlaGonder(olay) {
    olay.preventDefault();
    var form = olay.target;
    if (!form || String(form.tagName).toUpperCase() !== 'FORM') { return; }
    if (!pilotYapilandirma()) { return; }
    var alanlar = formDegerleri(form);
    uyariGoster('sifirlaUyari', '');
    if (!alanlar.eposta) {
      uyariGoster('sifirlaUyari', 'E-posta adresinizi girin.');
      return;
    }
    mesgulAyarla(form, true);
    bilgiGoster(PILOT_SIFIRLAMA_BEKLEME);
    pilotSifreSifirla(alanlar.eposta).then(function () {
      mesgulAyarla(form, false);
      bilgiGoster(PILOT_SIFIRLAMA_GONDERILDI);
    }, function (hata) {
      mesgulAyarla(form, false);
      bilgiGoster(PILOT_SIFIRLAMA_ACIKLAMA);
      uyariGoster('sifirlaUyari', (hata && hata.mesaj) || PILOT_SIFIRLAMA_HATASI);
    });
  }

  /* ---------- Oturum ---------- */

  function girisiTamamla(kullanici) {
    Y.oturumAc(kullanici);
    D.kullaniciGirisIsaretle(kullanici.id);
    gizle();
    B.bildir('Hoş geldiniz, ' + (kullanici.adSoyad || kullanici.eposta) + '.', 'basari');
    if (typeof sonrakiIslem === 'function') { sonrakiIslem(); }
  }

  function yenidenYukleYaDaGoster() {
    try { global.location.reload(); } catch (hata) { goster(); }
  }

  function cikis() {
    var pilot = !!pilotYapilandirma();
    Y.oturumKapat();
    if (pilot) {
      /* Pilot modda sunucu oturumu da kapatılır (Supabase `/auth/v1/logout`);
         istemci token'ı `pilotCikis` içinde SENKRON temizlenir. Sunucu yanıtı
         beklenmeden yeniden yüklenir; ağ hatası çıkışı engellemez. */
      pilotCikis().then(yenidenYukleYaDaGoster, yenidenYukleYaDaGoster);
      return;
    }
    yenidenYukleYaDaGoster();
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
    /* FAZ-1: pilot yansıma hesabına yerel şifre BELİRLENEMEZ. */
    if (kullanici.pilot === true) { throw kimlikHatasi(); }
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

  /* Klasik (eski GitHub Pages / yerel mod) sıfırlama sekmesi: yalnızca
     bilgilendirme; e-posta alanı ve kod kutusu YOKTUR (B3 / 2.29.0). */
  function kapaliSifirlaHtml() {
    return '<div id="sifirlaForm" class="giris-form" hidden>' +
      '<h2 class="giris-alt-baslik">Şifre sıfırlama kapalı</h2>' +
      '<p class="giris-ipucu" id="sifirlaBilgi"></p>' +
    '</div>';
  }

  /* Pilot mod: sunucu taraflı şifre sıfırlama (Supabase Auth `/recover`).
     Kod ÜRETİLMEZ, DOM'a yazılmaz, localStorage'a kaydedilmez. Onay metni
     hesabın varlığını ele vermez. */
  function pilotSifirlaHtml() {
    return '<form id="sifirlaForm" class="giris-form" hidden novalidate>' +
      '<h2 class="giris-alt-baslik">Şifre sıfırlama</h2>' +
      '<p class="giris-ipucu" id="sifirlaBilgi" role="status">' + kacis(PILOT_SIFIRLAMA_ACIKLAMA) + '</p>' +
      '<label class="alan"><span>E-posta</span>' +
        '<input type="email" name="eposta" id="sifirlaEposta" autocomplete="username" placeholder="ad.soyad@ornek.com" required>' +
      '</label>' +
      '<p class="form-uyari" id="sifirlaUyari" role="alert" hidden></p>' +
      '<button type="submit" class="dugme birincil giris-dugme">Sıfırlama bağlantısı gönder</button>' +
    '</form>';
  }

  /* FAZ-2: sıfırlama bağlantısından dönen kullanıcı için yeni şifre formu.
     Kurtarma token'ı DOM'a YAZILMAZ (gizli alan yoktur; değer yalnız bellekten
     okunur). Alan adları/türleri tarayıcı parola yöneticisiyle uyumludur:
     `autocomplete="new-password"`, `type="password"`, `required` ve tekrarlı
     giriş (yazım hatası şifreyi kalıcı olarak kilitlemesin). */
  function pilotKurtarmaHtml() {
    return '<form id="yeniSifreForm" class="giris-form" hidden novalidate>' +
      '<h2 class="giris-alt-baslik">' + kacis(PILOT_KURTARMA_BASLIK) + '</h2>' +
      '<p class="giris-ipucu" id="yeniSifreBilgi" role="status">' + kacis(PILOT_KURTARMA_ACIKLAMA) + '</p>' +
      '<div class="form-izgara">' +
        '<label class="alan"><span>Yeni şifre</span>' +
          '<input type="password" name="sifre" id="yeniSifre" autocomplete="new-password" placeholder="En az ' + minSifre() + ' karakter" required>' +
        '</label>' +
        '<label class="alan"><span>Yeni şifre (tekrar)</span>' +
          '<input type="password" name="sifreTekrar" id="yeniSifreTekrar" autocomplete="new-password" placeholder="Şifreyi yineleyin" enterkeyhint="done" required>' +
        '</label>' +
      '</div>' +
      '<p class="form-uyari" id="yeniSifreUyari" role="alert" hidden></p>' +
      '<button type="submit" class="dugme birincil giris-dugme">Şifreyi güncelle</button>' +
    '</form>';
  }

  /* FAZ-4.1b: ilk giriş şifre belirleme formu (yalnız pilot mod).
     `autocomplete="new-password"` + `type="password"` + `required` parola
     yöneticisiyle uyumludur; tekrarlı giriş yazım hatasının kullanıcıyı
     kilitlemesini önler. Token/yönetici şifresi DOM'a YAZILMAZ. */
  function ilkSifreHtml() {
    return '<form id="ilkSifreForm" class="giris-form" hidden novalidate>' +
      '<h2 class="giris-alt-baslik">' + kacis(PILOT_ILK_SIFRE_BASLIK) + '</h2>' +
      '<p class="giris-ipucu" id="ilkSifreBilgi" role="status">' + kacis(PILOT_ILK_SIFRE_ACIKLAMA) + '</p>' +
      '<div class="form-izgara">' +
        '<label class="alan"><span>Yeni şifre</span>' +
          '<input type="password" name="sifre" id="ilkSifre" autocomplete="new-password" minlength="' + minSifre() + '" placeholder="En az ' + minSifre() + ' karakter" required>' +
        '</label>' +
        '<label class="alan"><span>Yeni şifre (tekrar)</span>' +
          '<input type="password" name="sifreTekrar" id="ilkSifreTekrar" autocomplete="new-password" placeholder="Şifreyi yineleyin" enterkeyhint="done" required>' +
        '</label>' +
      '</div>' +
      '<p class="form-uyari" id="ilkSifreUyari" role="alert" hidden></p>' +
      '<button type="submit" class="dugme birincil giris-dugme">Şifreyi kaydet ve devam et</button>' +
    '</form>';
  }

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
           bilgilendirme gösterir; e-posta/kod/şifre alanı ve kod kutusu YOKTUR.
           FAZ-1: pilot modda sunucu taraflı Supabase Auth sıfırlaması açıktır
           (`pilotSifirlaHtml`); eski/yerel modda kapalı bilgilendirmesi AYNEN
           korunur (e-posta alanı ve kod kutusu yine yoktur). */
        (pilotYapilandirma() ? pilotSifirlaHtml() : kapaliSifirlaHtml()) +

        /* FAZ-2: şifre sıfırlama bağlantısından dönüş formu (yalnız pilot mod).
           Varsayılan GİZLİ; `type=recovery` hash'i görülünce açılır. */
        (pilotYapilandirma() ? pilotKurtarmaHtml() : '') +

        /* FAZ-4.1b: geçici şifreyle açılan hesabın ilk giriş adımı (yalnız
           pilot mod). Varsayılan GİZLİ; `user_metadata.sifre_degistir`
           true ise giriş sırasında açılır. */
        (pilotYapilandirma() ? ilkSifreHtml() : '') +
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
    /* Sıfırlama sekmesi: eski/yerel modda yalnızca bilgilendirme gösterir
       (hiçbir alan açılmaz); pilot modda sunucu taraflı sıfırlama formu açılır. */
    var pilot = !!pilotYapilandirma();
    if (ad === 'sifirla') {
      if (pilot) { uyariGoster('sifirlaUyari', ''); }
      else { bilgiGoster(SIFIRLAMA_KAPALI_METNI); }
    }
    var odak = ad === 'sifirla' ? (pilot ? el('sifirlaEposta') : null) : el('girisEposta');
    if (odak) { setTimeout(function () { try { odak.focus(); } catch (hata) { /* yok say */ } }, 30); }
  }

  function bilgiGoster(metin) {
    var kutu = el('sifirlaBilgi');
    if (!kutu) { return; }
    kutu.textContent = metin || '';
  }

  /* ---------- FAZ-2: yeni şifre formu (recovery dönüşü) ---------- */

  function yeniSifreyeOdaklan() {
    var alan = el('yeniSifre');
    if (alan) { setTimeout(function () { try { alan.focus(); } catch (hata) { /* yok say */ } }, 40); }
  }

  /* Kurtarma formunu gösterir: giriş/sıfırlama/kurulum formları ve giriş
     yöntemi sekmeleri gizlenir (bu adımda yalnız yeni şifre belirlenir). */
  function kurtarmaFormunuGoster() {
    var yeniForm = el('yeniSifreForm');
    if (!yeniForm) { return; }
    ['girisForm', 'sifirlaForm', 'kurulumForm'].forEach(function (kimlik) {
      var form = el(kimlik);
      if (form) { form.hidden = true; }
    });
    Array.prototype.forEach.call(document.querySelectorAll('.giris-sekmeler'), function (satir) {
      satir.hidden = true;
    });
    yeniForm.hidden = false;
    uyariGoster('yeniSifreUyari', '');
    yeniSifreyeOdaklan();
  }

  /* Başarılı güncellemeden sonra: kurtarma oturumu kapanır, form gizlenir ve
     olağan giriş ekranına dönülür. */
  function kurtarmaFormunuKapat() {
    kurtarmaAcik = false;
    pilotKurtarmaToken = null;
    var yeniForm = el('yeniSifreForm');
    if (yeniForm) { yeniForm.hidden = true; }
    Array.prototype.forEach.call(document.querySelectorAll('.giris-sekmeler'), function (satir) {
      satir.hidden = false;
    });
    var girisForm = el('girisForm');
    if (girisForm) { girisForm.hidden = false; }
    sekmeSec('giris');
  }

  /* Yeni şifre formu: istemci doğrulaması → PUT /auth/v1/user → giriş ekranı. */
  function kurtarmaGonder(olay) {
    olay.preventDefault();
    var form = olay.target;
    if (!form || String(form.tagName).toUpperCase() !== 'FORM') { return; }
    var alanlar = formDegerleri(form);
    uyariGoster('yeniSifreUyari', '');
    var yap = pilotYapilandirma();
    if (!yap || !pilotKurtarmaToken) {
      uyariGoster('yeniSifreUyari', PILOT_KURTARMA_SURESI_HATASI);
      return;
    }
    if (String(alanlar.sifre || '').length < minSifre()) {
      uyariGoster('yeniSifreUyari', 'Yeni şifre en az ' + minSifre() + ' karakter olmalı.');
      yeniSifreyeOdaklan();
      return;
    }
    if (String(alanlar.sifre) !== String(alanlar.sifreTekrar || '')) {
      uyariGoster('yeniSifreUyari', 'Yeni şifreler birbiriyle uyuşmuyor.');
      var tekrar = el('yeniSifreTekrar');
      if (tekrar) { try { tekrar.focus(); } catch (hata) { /* yok say */ } }
      return;
    }
    mesgulAyarla(form, true);
    var token = pilotKurtarmaToken;
    pilotSifreGuncelle(yap, token, alanlar.sifre).then(function () {
      /* Kurtarma oturumu işini bitirdi: sunucuda kapatılır (ağ hatası yutulur),
         bellek temizlenir ve giriş ekranına dönülür. */
      pilotOturumuKapat(yap, token);
      mesgulAyarla(form, false);
      try { form.reset(); } catch (hata) { /* yok say */ }
      kurtarmaFormunuKapat();
      uyariGoster('girisUyari', PILOT_SIFRE_GUNCELLENDI);
    }, function (hata) {
      mesgulAyarla(form, false);
      /* 401/403: kurtarma oturumu geçersiz/süresi dolmuş → token bellekten
         silinir; aynı bağlantıyla ikinci bir güncelleme denenmez. */
      if (hata && (hata.durum === 401 || hata.durum === 403)) {
        pilotKurtarmaToken = null;
      }
      uyariGoster('yeniSifreUyari', (hata && hata.mesaj) || PILOT_SIFRE_GUNCELLE_HATASI);
    });
  }

  function formDegerleri(form) {
    var alanlar = {};
    new FormData(form).forEach(function (deger, anahtar) { alanlar[anahtar] = String(deger).trim(); });
    return alanlar;
  }

  /* ---------- FAZ-4.1b: ilk giriş şifre belirleme adımı ---------- */

  function ilkSifreyeOdaklan() {
    var alan = el('ilkSifre');
    if (alan) { setTimeout(function () { try { alan.focus(); } catch (hata) { /* yok say */ } }, 40); }
  }

  /* Giriş/sıfırlama/kurulum formları ve giriş yöntemi sekmeleri gizlenir;
     bu adım tamamlanmadan uygulamaya geçilemez. */
  function ilkSifreGoster(geciciKullanici) {
    if (!geciciKullanici) { return; }
    var form = el('ilkSifreForm');
    if (!form) { return; }
    ilkSifreKullanici = geciciKullanici;
    ilkSifreAcik = true;
    ['girisForm', 'sifirlaForm', 'kurulumForm', 'yeniSifreForm'].forEach(function (kimlik) {
      var diger = el(kimlik);
      if (diger) { diger.hidden = true; }
    });
    Array.prototype.forEach.call(document.querySelectorAll('.giris-sekmeler'), function (satir) {
      satir.hidden = true;
    });
    form.hidden = false;
    uyariGoster('ilkSifreUyari', '');
    uyariGoster('girisUyari', '');
    ilkSifreyeOdaklan();
  }

  /* Adım tamamlanınca (veya oturum düşünce) olağan giriş ekranına dönülür. */
  function ilkSifreFormunuKapat() {
    ilkSifreAcik = false;
    var form = el('ilkSifreForm');
    if (form) { form.hidden = true; }
    Array.prototype.forEach.call(document.querySelectorAll('.giris-sekmeler'), function (satir) {
      satir.hidden = false;
    });
    var girisForm = el('girisForm');
    if (girisForm) { girisForm.hidden = false; }
    sekmeSec('giris');
  }

  /* Yeni şifreyi yazar, `sifre_degistir` işaretini kapatır ve oturumu açar.
     Şifre alanları KIRPILMAZ (kullanıcının yazdığı değer aynen gider). */
  function ilkSifreGonder(olay) {
    olay.preventDefault();
    var form = olay.target;
    if (!form || String(form.tagName).toUpperCase() !== 'FORM') { return; }
    var sifre = String(form.elements.sifre ? form.elements.sifre.value : '');
    var sifreTekrar = String(form.elements.sifreTekrar ? form.elements.sifreTekrar.value : '');
    uyariGoster('ilkSifreUyari', '');
    var yap = pilotYapilandirma();
    var token = (typeof pilotToken === 'string') ? pilotToken : '';
    if (!yap || !token || !ilkSifreKullanici) {
      uyariGoster('ilkSifreUyari', PILOT_OTURUM_HATASI);
      return;
    }
    if (sifre.length < minSifre()) {
      uyariGoster('ilkSifreUyari', 'Yeni şifre en az ' + minSifre() + ' karakter olmalı.');
      ilkSifreyeOdaklan();
      return;
    }
    if (sifre !== sifreTekrar) {
      uyariGoster('ilkSifreUyari', 'Yeni şifreler birbiriyle uyuşmuyor.');
      var tekrar = el('ilkSifreTekrar');
      if (tekrar) { try { tekrar.focus(); } catch (hata) { /* yok say */ } }
      return;
    }
    mesgulAyarla(form, true);
    pilotSifreGuncelle(yap, token, sifre, true).then(function () {
      mesgulAyarla(form, false);
      try { form.reset(); } catch (hata) { /* yok say */ }
      var gecici = ilkSifreKullanici;
      ilkSifreKullanici = null;
      ilkSifreFormunuKapat();
      var kullanici;
      try {
        kullanici = D.pilotKullaniciKaydet(gecici);
      } catch (hata) {
        /* Yerel yansıma yazılamadıysa oturum AÇILMAZ; Auth oturumu kapatılır. */
        pilotCikis();
        uyariGoster('girisUyari', PILOT_OTURUM_HATASI);
        return;
      }
      girisiTamamla(kullanici);
    }, function (hata) {
      mesgulAyarla(form, false);
      /* 401/403: oturum düşmüş → adım kapatılır, yeniden giriş istenir;
         kullanıcı geçici şifresiyle tekrar dener. */
      if (hata && (hata.durum === 401 || hata.durum === 403)) {
        pilotCikis();
        ilkSifreKullanici = null;
        try { form.reset(); } catch (yok) { /* yok say */ }
        ilkSifreFormunuKapat();
        uyariGoster('girisUyari', PILOT_OTURUM_HATASI);
        return;
      }
      uyariGoster('ilkSifreUyari', (hata && hata.mesaj) || PILOT_SIFRE_GUNCELLE_HATASI);
    });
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
    /* FAZ-1: pilot Supabase modu → gerçek Supabase Auth + `isg_uyelik`
       doğrulaması. Eski GitHub Pages / yerel mod bu dalı HİÇ görmez. */
    if (pilotYapilandirma()) { pilotGirisGonder(form, alanlar); return; }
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
      if (olay.target.id === 'sifirlaForm') { pilotSifirlaGonder(olay); }
      /* FAZ-2: sıfırlama bağlantısından gelen yeni şifre formu. */
      if (olay.target.id === 'yeniSifreForm') { kurtarmaGonder(olay); }
      /* FAZ-4.1b: geçici şifreyle açılan hesabın ilk giriş adımı. */
      if (olay.target.id === 'ilkSifreForm') { ilkSifreGonder(olay); }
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
    /* FAZ-2: sıfırlama bağlantısından gelindiyse önce yeni şifre formu açılır;
       odak e-posta alanına değil yeni şifre alanına gider. Form zaten açıksa
       yeniden kurulmaz: yazılmış hata metni ve odak korunur (gösterim yalnız
       ilk açılışta yapılır). */
    if (kurtarmaAcik) {
      var yeniForm = el('yeniSifreForm');
      if (!yeniForm || yeniForm.hidden) { kurtarmaFormunuGoster(); }
      return;
    }
    /* FAZ-4.1b: geçici şifre adımı açıksa ekran yeniden kurulsa bile o adım
       gösterilir (kullanıcı şifresini belirlemeden uygulamaya geçemez). */
    if (ilkSifreAcik) {
      var ilkForm = el('ilkSifreForm');
      if (!ilkForm || ilkForm.hidden) { ilkSifreGoster(ilkSifreKullanici); }
      return;
    }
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
    /* FAZ-2: `#access_token=…&type=recovery` ile açılış → hash temizlenir ve
       yeni şifre formu gösterilir. Bu adım oturum denetiminden ÖNCE gelir:
       sıfırlama bağlantısı, cihazda açık bir oturum varken de kullanılabilir. */
    if (pilotKurtarmaBaslat()) {
      goster();
      return false;
    }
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
    /* FAZ-1: pilot Supabase Auth yüzeyi (tanılama + test).
       `pilotOturumAc` OTURUM AÇMAZ; yalnız Auth + `isg_uyelik` doğrulaması yapar. */
    pilotModu: function () { return !!pilotYapilandirma(); },
    pilotOturumAc: pilotOturumAc,
    pilotCikis: pilotCikis,
    pilotSifreSifirla: pilotSifreSifirla,
    /* FAZ-3.5 / B-5: süresi geçmiş token "açık oturum" sayılmaz. */
    pilotOturumAcik: pilotOturumAcikMi,
    /* FAZ-2 (Y-1): access_token'ı YALNIZ veri katmanı (bulut.js) bu kapıdan
       okur. Token başka bir yerde saklanmaz/loglanmaz; pilot mod kapalıyken
       ya da oturum yokken null döner. */
    pilotTokenAl: pilotTokenAl,
    /* GECE-06: refresh_token ile access_token yenileme (bellek-içi, fail-closed).
       Dönüş Promise<{ token }>; başarısızlıkta tüm pilot oturum durumu temizlenir
       ve sabit metinli hata reddedilir. Token'lar depoya yazılmaz/loglanmaz. */
    pilotTokenYenile: pilotTokenYenile,
    /* Şifre sıfırlama bağlantısından dönüş formu açık mı? (tanılama/test) */
    pilotKurtarmaAcik: function () { return kurtarmaAcik; },
    /* FAZ-4.1b: geçici şifreyle açılan hesabın ilk giriş adımı açık mı?
       (tanılama/test; oturum bu adım tamamlanmadan AÇILMAZ) */
    pilotIlkSifreAcik: function () { return ilkSifreAcik; },
    /* B3 (2.29.0): sıfırlama API'si kaldırıldı.
       Eskiden açık olan `kodGonder`, `kodDogrula`, `sifreSifirla`,
       `sifirlamaOku`, `sifirlamaSil`, `kodGecerlilikDk` ve `denemeSiniri`
       istemci taraflı sıfırlamayı dışarıya açıyordu. Kod istemcide üretilip
       saklandığı için bu API güvenlik sağlamıyordu. */
    sifirlamaKapali: true,
    sifirlamaBilgi: SIFIRLAMA_KAPALI_METNI
  };
})(window);

