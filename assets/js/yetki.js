/* İSG Takip Merkezi — oturum, roller, işyeri kapsamı ve onay kuyruğu
   depo.js ve bicim.js'ten sonra, sayfa modüllerinden ve uygulama.js'ten önce yüklenir. */
(function (global) {
  'use strict';

  var ISG = global.ISG = global.ISG || {};
  var D = ISG.depo;

  var OTURUM_ANAHTAR = 'isgtakip.oturum';

  var ROLLER = {
    /* Yönetici: yönetim yetkisi (kurum/işyeri/kullanıcı, onay kuyruğu, doğrudan
       yazma) rolün parçasıdır; KAPSAM değildir. Rol tanımındaki `tumIsyerleri`
       yalnızca "bu rol kural olarak bütün işyerlerini kapsar" bilgisini taşır ve
       burada bilinçli olarak false'tur: erişim, kullanıcı kaydındaki açık
       atamalardan ya da açık "Tüm işyerleri" yetkisinden gelir. */
    yonetici: {
      id: 'yonetici', ad: 'Yönetici', kisa: 'Yönetici',
      aciklama: 'Atandığı işyerlerinde kayıtları doğrudan uygular, onay kuyruğunu yönetir. Ataması yoksa hiçbir işyerine erişemez.',
      tumIsyerleri: false, dogrudanYazar: true, onaylar: true, yonetir: true
    },
    /* Sistem Yöneticisi: OSGB Müdüründen BAĞIMSIZ yönetim rolü. Kendi kurumu
       yoktur; kurum, işyeri ve kullanıcı yönetimini sistem genelinde yapar,
       onay kuyruğuna karar verir. `sistem: true` yalnızca sistem yönetim
       panelinin menüsünü açar; yetki kararları `yonetir/onaylar` üzerinden
       verilir, dolayısıyla tek karar noktası korunur. */
    sistemYoneticisi: {
      id: 'sistemYoneticisi', ad: 'Sistem Yöneticisi', kisa: 'Sistem Yöneticisi',
      aciklama: 'Sistem genelini yönetir: kurum, işyeri, kullanıcı ve rol yönetimi; bekleyen taleplere karar verir.',
      tumIsyerleri: true, dogrudanYazar: true, onaylar: true, yonetir: true, sistem: true
    },
    osgbMuduru: {
      id: 'osgbMuduru', ad: 'OSGB Müdürü', kisa: 'OSGB Müdürü',
      aciklama: 'Kendi kurumundaki bütün işyerlerini izler ve raporlar; mesleki kayıtları değiştirmez, onay vermez.',
      tumIsyerleri: false, kurumKapsami: true, saltOkunur: true,
      dogrudanYazar: false, onaylar: false, yonetir: false
    },
    yetkili: {
      id: 'yetkili', ad: 'Yetkili', kisa: 'Yetkili',
      aciklama: 'Atandığı işyerlerinde çalışır; değişiklikler yetki modeline göre doğrudan ya da onaya gönderilir.',
      tumIsyerleri: false, dogrudanYazar: false, onaylar: false, yonetir: false
    },
    /* Görüntüleyici: kesinlikle salt okunur. Kayıt oluşturamaz/değiştiremez/
       silemez, onay talebi oluşturamaz, onay kararı veremez, veri içe aktaramaz,
       kullanıcı/rol yönetemez; yalnızca atandığı işyerlerini görür.
       `saltOkunur` bayrağı 2.29.0'da açıkça işaretlendi: arayüzdeki rol tablosu
       bu bayrağı okur, böylece ekranda yazan yetki ile gerçek yetki ayrışmaz. */
    goruntuleyici: {
      id: 'goruntuleyici', ad: 'Görüntüleyici', kisa: 'Görüntüleyici',
      aciklama: 'Yalnızca okuma yetkisi; hiçbir kaydı değiştiremez, onay talebi oluşturamaz.',
      tumIsyerleri: false, dogrudanYazar: false, onaylar: false, yonetir: false,
      saltOkunur: true
    }
  };

  var ROL_ESLEME = {
    yonetici: 'yonetici',
    'yönetici': 'yonetici',
    'kurum sahibi': 'yonetici',
    'kurum yoneticisi': 'yonetici',
    'kurum yöneticisi': 'yonetici',
    osgbmuduru: 'osgbMuduru',
    'osgb müdürü': 'osgbMuduru',
    'osgb muduru': 'osgbMuduru',
    'osgb müdür': 'osgbMuduru',
    'osgb mudur': 'osgbMuduru',
    /* Sistem Yöneticisi yazım/eşleme varyantları. Eski kayıtlarda rol alanı
       Türkçe adla ya da bitişik yazılmış olabilir; hepsi tek role çözülür. */
    sistemyoneticisi: 'sistemYoneticisi',
    'sistem yöneticisi': 'sistemYoneticisi',
    'sistem yoneticisi': 'sistemYoneticisi',
    'sistem yönetici': 'sistemYoneticisi',
    'sistem yonetici': 'sistemYoneticisi',
    'sistem yöneticisi': 'sistemYoneticisi',
    sysadmin: 'sistemYoneticisi',
    superadmin: 'sistemYoneticisi',
    'system admin': 'sistemYoneticisi',
    yetkili: 'yetkili',
    'isg uzmani': 'yetkili',
    'isg uzmanı': 'yetkili',
    'iş güvenliği uzmanı': 'yetkili',
    'is guvenligi uzmani': 'yetkili',
    goruntuleyici: 'goruntuleyici',
    'görüntüleyici': 'goruntuleyici',
    izleyici: 'goruntuleyici',
    viewer: 'goruntuleyici',
    admin: 'yonetici'
  };

  /* ---------- Rol anahtarı: TEK kanonik normalizasyon (U-7) ----------

     Problem (U-7): eski sürüm `toLocaleLowerCase('tr-TR')` kullanıyordu.
     Türkçe yerel ayarda ASCII "I" noktasız "ı"ya düşer:
         'YONETICI'.toLocaleLowerCase('tr-TR') === 'yonetıcı'
     Bu değer ROL_ESLEME'de bulunmadığı için rol SESSİZCE görüntüleyiciye
     iniyordu. Sunucu tarafı ise `lower('YONETICI')` ile 'yonetici' bulup
     yönetici yetkisi veriyordu: aynı kayıt istemcide ve sunucuda FARKLI
     yetkiye çözülüyordu.

     Çözüm: Türkçe I ailesi (İ, I, ı, i) ve diğer Türkçe harfler ASCII'ye
     KATLANIR, sonra dil bağımsız toLowerCase uygulanır. SQL tarafı aynı
     katlamayı translate()+lower() ile yapar; iki taraf tek sözleşmeyi
     paylaşır (supabase/migrations/20261109_r4_v2_rol_parite.sql).
     Kural: büyük/küçük harf ve Türkçe yazım farkı YETKİ DEĞİŞTİRMEZ. */
  var HARF_KATLAMA = {
    'İ': 'i', 'I': 'i', 'ı': 'i', 'i': 'i',
    'Ş': 's', 'ş': 's', 'Ğ': 'g', 'ğ': 'g', 'Ç': 'c', 'ç': 'c',
    'Ö': 'o', 'ö': 'o', 'Ü': 'u', 'ü': 'u'
  };

  function kucult(metin) {
    return String(metin === null || metin === undefined ? '' : metin)
      .replace(/[İIıiŞşĞğÇçÖöÜü]/g, function (harf) { return HARF_KATLAMA[harf] || harf; })
      /* Eski SQL `lower()` çıktısından gelebilen birleşik nokta (U+0307):
         'İ' → 'i' + U+0307. Katlama sonrası kalırsa anahtar eşleşmez. */
      .replace(/\u0307/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* Eşleme tabloları da aynı katlamadan geçirilir: 'yönetici', 'osgb müdürü'
     gibi eski Türkçe anahtarlar tek arama tablosunda toplanır, böylece hem
     kanonik kimlikler hem de eski yazımlar aynı role çözülür. */
  var ROLLER_ANAHTAR = (function () {
    var tablo = {};
    Object.keys(ROLLER).forEach(function (anahtar) { tablo[kucult(anahtar)] = anahtar; });
    return tablo;
  })();

  var ROL_ESLEME_ANAHTAR = (function () {
    var tablo = {};
    Object.keys(ROL_ESLEME).forEach(function (anahtar) {
      var katli = kucult(anahtar);
      if (!tablo[katli]) { tablo[katli] = ROL_ESLEME[anahtar]; }
    });
    return tablo;
  })();

  function rolCoz(deger) {
    var anahtar = kucult(deger);
    if (ROLLER_ANAHTAR[anahtar]) { return ROLLER_ANAHTAR[anahtar]; }
    if (ROL_ESLEME_ANAHTAR[anahtar]) { return ROL_ESLEME_ANAHTAR[anahtar]; }
    /* FAIL-CLOSED: tanınmayan rol en dar yetkiye (görüntüleyici) düşer.
       Hiçbir koşulda yetki büyütülmez; sunucu da aynı varsayılanı kullanır. */
    return 'goruntuleyici';
  }

  function rolTanimi(rol) { return ROLLER[rolCoz(rol)] || ROLLER.goruntuleyici; }

  /* ---------- Oturum ---------- */

  var oturumKaydi = null;

  function oturumOku() {
    try {
      var ham = global.localStorage.getItem(OTURUM_ANAHTAR);
      if (!ham) { return null; }
      var kayit = JSON.parse(ham);
      return kayit && kayit.kullaniciId ? kayit : null;
    } catch (hata) {
      return null;
    }
  }

  function oturumYaz(kayit) {
    try {
      if (kayit) { global.localStorage.setItem(OTURUM_ANAHTAR, JSON.stringify(kayit)); }
      else { global.localStorage.removeItem(OTURUM_ANAHTAR); }
    } catch (hata) { /* kalıcı depolama yoksa oturum yalnızca bellekte kalır */ }
  }

  oturumKaydi = oturumOku();

  function oturum() {
    if (!oturumKaydi) { return null; }
    var kullanici = D.kullaniciBul(oturumKaydi.kullaniciId);
    if (!kullanici || kullanici.aktif === false) {
      oturumKaydi = null;
      oturumYaz(null);
      return null;
    }
    return {
      kullaniciId: kullanici.id,
      adSoyad: kullanici.adSoyad || '',
      eposta: kullanici.eposta || '',
      gorev: kullanici.gorev || '',
      rol: rolCoz(kullanici.rol),
      isyerleri: (kullanici.isyerleri || []).slice(),
      tumIsyerleri: kullanici.tumIsyerleri === true,
      kurumId: kullanici.kurumId || '',
      uzmanSinifi: typeof ISG.uzmanSinifiKodu === 'function'
        ? ISG.uzmanSinifiKodu(kullanici.uzmanSinifi) : (kullanici.uzmanSinifi || ''),
      giris: oturumKaydi.giris || ''
    };
  }

  function oturumAc(kullanici) {
    if (!kullanici || !kullanici.id) { return null; }
    oturumKaydi = { kullaniciId: kullanici.id, giris: new Date().toISOString() };
    oturumYaz(oturumKaydi);
    D.denetimEkle({
      tur: 'giris', islem: 'oturumAc', kullaniciId: kullanici.id,
      kullaniciAd: kullanici.adSoyad || '', ozet: 'Oturum açıldı'
    });
    return oturum();
  }

  function oturumKapat() {
    var o = oturum();
    oturumKaydi = null;
    oturumYaz(null);
    if (o) {
      D.denetimEkle({
        tur: 'cikis', islem: 'oturumKapat', kullaniciId: o.kullaniciId,
        kullaniciAd: o.adSoyad, ozet: 'Oturum kapatıldı'
      });
    }
    return null;
  }

  /* ---------- Kapsam ---------- */

  /* Oturum sahibi bütün işyerlerini mi görür? Tek karar noktası burasıdır;
     `kapsam()`, `kapsamliVeri()`, `izin()` ve sağlık kapsamı aynı soruyu bu
     fonksiyonla yanıtlar, böylece kurallar birbirinden kopmaz.

     Temel kural: ROL ≠ KAPSAM. Yönetici (ya da eski varsayılan hesap) olmak
     tek başına bütün işyerlerini görme hakkı vermez. Erişim yalnızca şu iki
     açık kaynaktan gelir:

       Sistem Yöneticisi → sistem genelindeki tüm işyerleri (sistem yönetimi
                           rolü; sağlık verisi ayrıca denetlenir).
       "Tüm işyerleri" açıkça işaretli kullanıcı → tüm işyerleri.

     Bunların dışındaki herkes (Yönetici dahil) yalnızca kullanıcı kaydında
     AÇIKÇA atanmış işyerlerini görür; ataması yoksa kapsamı boştur.
     OSGB Müdürü kurumKapsami ile kendi kurumuna sınırlıdır (tüm işyerleri
     DEĞİL). Atamasız bir hesaba "eski davranış" olarak geniş erişim verilmez;
     2.26.0 ile eski `u1` istisnası kaldırılmıştır. */
  function tumunuGorur(o, rol) {
    if (!o) { return false; }
    rol = rol || rolTanimi(o.rol);
    if (rol.id === 'sistemYoneticisi' || rol.sistem === true) { return true; }
    if (rol.kurumKapsami) { return false; }
    if (o.tumIsyerleri === true) { return true; }
    return false;
  }

  /* Oturum sahibinin erişebildiği işyeri kimlikleri.
     Açık "Tüm işyerleri" yetkisi / Sistem Yöneticisi → bütün işyerleri;
     OSGB Müdürü → yalnız KENDİ KURUMUNDAKİ işyerleri; diğerleri (Yönetici
     dahil) → yalnız açıkça atandığı işyerleri. Atama yoksa liste boştur.
     Kurum dışına çıkış yolu yoktur.

     Hesap iki yerden okunabilir: canlı oturum (`kapsam()`) ya da herhangi bir
     kullanıcı kaydı (`kullaniciErisim()`). İki hesap ayrı yazılmaz; aksi hâlde
     "beyan edilen kapsam" ile "fiilî erişim" sessizce ayrışabilir. */
  function kapsamHesapla(hesap, rol) {
    var o = hesap;
    if (!o) { return []; }
    var veri = D.al();
    rol = rol || rolTanimi(o.rol);
    if (tumunuGorur(o, rol)) {
      return (veri.isyerleri || []).map(function (isyeri) { return isyeri.id; });
    }
    if (rol.kurumKapsami) {
      if (!o.kurumId) { return []; }
      var tekKurum = (veri.kurumlar || []).length === 1 ? veri.kurumlar[0].id : '';
      return (veri.isyerleri || []).filter(function (isyeri) {
        if (!isyeri) { return false; }
        var kurumId = isyeri.kurumId || tekKurum;
        return kurumId === o.kurumId;
      }).map(function (isyeri) { return isyeri.id; });
    }
    /* Silinmiş işyerine kalan atama erişim üretmez: kapsam yalnız var olan
       işyerlerinden oluşur.
       2.30.0 (kurum izolasyonu): açık işyeri ataması da KURUM sınırından geçer.
       Eski sürüm yalnız "işyeri var mı" diye bakıyordu; içe aktarılan, buluttan
       birleşen ya da kurum değişikliğinden arta kalan bir `isyerleri` kaydı
       başka OSGB'nin işyerine okuma/yazma açabiliyordu. İki taraftan biri
       kurumsuzsa (tek kurumlu kurulum, eski kayıt) engellenmez. */
    return (o.isyerleri || []).filter(function (id) {
      var isyeri = isyeriBul(id);
      if (!isyeri) { return false; }
      return kurumUyusur(o, isyeri);
    });
  }

  function kapsam() { return kapsamHesapla(oturum()); }

  function kullaniciErisim(kullanici) { return kapsamHesapla(kullanici); }

  function kapsamda(isyeriId) {
    if (!isyeriId) { return false; }
    return kapsam().indexOf(isyeriId) > -1;
  }

  /* Oturum sahibinin hiçbir işyeri ataması yok mu? Yönetici rolü tek başına
     erişim sağlamadığı için atamasız hesap (rolü ne olursa olsun) boş bir
     kapsam görür. Arayüz bu soruyu tek yerden sorar: veri ekranları yerine
     "Henüz işyeri atamanız bulunmuyor" uyarısı gösterilir. */
  function atamaYok() {
    var o = oturum();
    if (!o) { return false; }
    var rol = rolTanimi(o.rol);
    if (tumunuGorur(o, rol)) { return false; }
    /* Kurum kapsamlı rol (OSGB Müdürü) ve sistem yönetimi kapsamı atamaya değil
       role/kuruma bağlıdır; kurumda henüz işyeri yoksa bu bir "atama eksikliği"
       değildir, boş liste normaldir. */
    if (rol.kurumKapsami || rol.sistem === true) { return false; }
    return kapsam().length === 0;
  }

  /* ---------- Yönetim kapsamı (yönetim yazmalarının sınırı) ----------
     2.27.0: `yonetir` rolü yönetim işleminin SINIRINI belirlemez. Kapsam
     denetimi yönetim yazmalarında da uygulanır:
       · Sistem Yöneticisi ya da açıkça "Tüm işyerleri" yetkisi → sistem geneli
       · Yönetici → yalnız açıkça atandığı işyerleri ve o işyerlerinin kurumları
       · diğer roller (OSGB Müdürü dahil) → yönetim yetkisi yok

     Tek istisna yoktur (2.28.0 / R1): `iceAktar` de kapsam denetiminden geçer —
     aktarılan dosya yönetim kapsamı dışında işyeri/kurum içeriyorsa reddedilir
     (bkz. iceAktarDenetle). Bulut eşitlemesi bu yolu kullanmaz; o `depo.birlestir`
     taşıma katmanından geçer ve kullanıcı içe aktarma yetkisi istemez. */
  function yonetimKapsami() {
    var sonuc = {
      varMi: false, yonetir: false, tum: false, rolId: '',
      isyerleri: [], kurumlar: [], kullaniciId: '', kurumId: ''
    };
    var o = oturum();
    if (!o) { return sonuc; }
    var rol = rolTanimi(o.rol);
    sonuc.varMi = true;
    sonuc.yonetir = !!rol.yonetir;
    sonuc.rolId = rol.id;
    sonuc.kullaniciId = o.kullaniciId;
    sonuc.kurumId = o.kurumId || '';
    if (!sonuc.yonetir) { return sonuc; }
    var veri = D.al();
    if (rol.id === 'sistemYoneticisi' || rol.sistem === true || tumunuGorur(o, rol)) {
      sonuc.tum = true;
      sonuc.isyerleri = (veri.isyerleri || []).map(function (isyeri) { return isyeri.id; });
      sonuc.kurumlar = (veri.kurumlar || []).map(function (kurum) { return kurum.id; });
      return sonuc;
    }
    sonuc.isyerleri = kapsamHesapla(o, rol);
    var gorulen = {};
    sonuc.isyerleri.forEach(function (isyeriId) {
      var kurumId = typeof D.isyeriKurumId === 'function' ? D.isyeriKurumId(isyeriId) : '';
      if (kurumId && !gorulen[kurumId]) { gorulen[kurumId] = true; sonuc.kurumlar.push(kurumId); }
    });
    if (sonuc.kurumId && !gorulen[sonuc.kurumId]) { sonuc.kurumlar.push(sonuc.kurumId); }
    return sonuc;
  }

  function yonetimIsyeriVar(isyeriId) {
    var y = yonetimKapsami();
    if (!y.yonetir || !isyeriId) { return false; }
    if (y.tum) { return isyeriVar(isyeriId); }
    return y.isyerleri.indexOf(isyeriId) >= 0;
  }

  function yonetimKurumVar(kurumId) {
    var y = yonetimKapsami();
    if (!y.yonetir || !kurumId) { return false; }
    if (y.tum) { return true; }
    return y.kurumlar.indexOf(kurumId) >= 0;
  }

  /* Sınırlı yöneticinin yönetebildiği kullanıcı kaydı mı? Kendi hesabı her
     zaman yönetilebilir (atamasız hesap kendi kapsamını buradan alır); diğer
     hesaplar yalnız yönetim kapsamındaki bir işyerine atanmışsa ya da aynı
     kurumdaysa. Kapsam dışı hesap ne listede görünür ne düzenlenebilir. */
  function kullaniciYonetimKapsaminda(kullanici) {
    var y = yonetimKapsami();
    if (!y.yonetir || !kullanici) { return false; }
    if (kullanici.id === y.kullaniciId) { return true; }
    if (y.tum) { return true; }
    if ((kullanici.isyerleri || []).some(function (id) { return y.isyerleri.indexOf(id) >= 0; })) { return true; }
    if (y.kurumId && (kullanici.kurumId || '') === y.kurumId) { return true; }
    return false;
  }

  /* Yönetim ekranlarının okuduğu liste: kapsam süzgecinden geçmiş kurum,
     işyeri, kullanıcı ve talep kayıtları. Kayıt verisi (personel, sağlık,
     dosya...) buradan beslenmez; onu `kapsamliVeri()` verir. */
  function yonetimVerisi() {
    var veri = D.al();
    var y = yonetimKapsami();
    if (!y.yonetir) {
      /* Yönetim yetkisi olmayan hesap yönetim listelerini görmez (#ekip menüsü
         ve doğrudan adres zaten kapalıdır). Okuma amaçlı çağrıda kullanıcı
         listesi eskisi gibi tam döner; yazma yetkisi yoktur. */
      return {
        yonetir: false, tum: false, kurumlar: [], isyerleri: [], talepler: [],
        kullanicilar: (veri.kullanicilar || []).slice()
      };
    }
    if (y.tum) {
      return {
        yonetir: true, tum: true,
        kurumlar: (veri.kurumlar || []).slice(),
        isyerleri: (veri.isyerleri || []).slice(),
        kullanicilar: (veri.kullanicilar || []).slice(),
        talepler: (veri.talepler || []).slice()
      };
    }
    return {
      yonetir: true, tum: false,
      kurumlar: (veri.kurumlar || []).filter(function (kurum) {
        return kurum && y.kurumlar.indexOf(kurum.id) >= 0;
      }),
      isyerleri: (veri.isyerleri || []).filter(function (isyeri) {
        return isyeri && y.isyerleri.indexOf(isyeri.id) >= 0;
      }),
      kullanicilar: (veri.kullanicilar || []).filter(kullaniciYonetimKapsaminda),
      talepler: (veri.talepler || []).filter(function (talep) {
        return talep && y.isyerleri.indexOf(talep.isyeriId) >= 0;
      })
    };
  }

  /* Kapsam metni: BEYAN (kayıt alanları) ile FİİLÎ erişim ayrı okunur. "Tüm
     işyerleri" yalnız fiilen bütün işyerlerine erişen hesap için yazılır; kurum
     kapsamlı rolde işaretli olsa bile yok sayıldığı metinde belirtilir. */
  function kapsamMetni(kullanici, veri) {
    if (!kullanici) { return ''; }
    var hesap = veri || D.al();
    var tanim = rolTanimi(kullanici.rol);
    var adlar = function (idler) {
      return (idler || []).map(function (id) {
        var isyeri = (hesap.isyerleri || []).filter(function (kayit) { return kayit.id === id; })[0];
        return isyeri ? (isyeri.ad || isyeri.id) : (id + ' (silinmiş işyeri)');
      });
    };
    if (tanim.id === 'sistemYoneticisi' || tanim.sistem === true) {
      return 'Sistem geneli · tüm işyerleri';
    }
    if (tanim.kurumKapsami) {
      var kurum = (hesap.kurumlar || []).filter(function (kayit) {
        return kayit.id === (kullanici.kurumId || '');
      })[0];
      var metin = kurum ? 'Kurum: ' + (kurum.ad || kurum.id) : 'Kurum atanmamış';
      if (!kullanici.kurumId) { metin += ' · erişim yok'; }
      if (kullanici.tumIsyerleri === true) {
        metin += ' · kayıtta "tüm işyerleri" işaretli, yok sayılır (kurum kapsamı geçerli)';
      }
      return metin;
    }
    if (kullanici.tumIsyerleri === true) { return 'Tüm işyerleri (açık yetki)'; }
    var liste = adlar(kullanici.isyerleri);
    return liste.length ? liste.join(', ') : 'İşyeri tanımlı değil';
  }

  function diziSuz(liste, izinli, alan) {
    var anahtar = alan || 'isyeriId';
    return (liste || []).filter(function (kayit) { return izinli.indexOf(kayit[anahtar]) > -1; });
  }

  function bosVeri(veri) {
    var ayarlar = {};
    Object.keys((veri && veri.ayarlar) || {}).forEach(function (anahtar) { ayarlar[anahtar] = veri.ayarlar[anahtar]; });
    return {
      surum: veri ? veri.surum : 4,
      olusturma: veri ? veri.olusturma : '',
      ayarlar: ayarlar,
      kurumlar: [],
      isyerleri: [], personel: [], egitimler: [], riskler: [], olaylar: [],
      dosyalar: [], belgeler: [], planlar: [], tespitler: [],
      riskEkipleri: [], acilPlanlar: [], kullanicilar: [], talepler: [],
      denetim: [], mevzuat: []
    };
  }

  /* Kullanıcı kaydının arayüze verilebilen alanları. Şifre ve şifre değişim
     zamanı hiçbir görünüme taşınmaz; gözetim ekranı yalnızca kimlik, sınıf ve
     kapsam bilgisini görür. */
  function kullaniciOzet(kullanici) {
    if (!kullanici) { return null; }
    return {
      id: kullanici.id, adSoyad: kullanici.adSoyad || '', eposta: kullanici.eposta || '',
      rol: kullanici.rol, gorev: kullanici.gorev || '',
      isyerleri: (kullanici.isyerleri || []).slice(),
      tumIsyerleri: kullanici.tumIsyerleri === true,
      kurumId: kullanici.kurumId || '',
      uzmanSinifi: kullanici.uzmanSinifi || '',
      aktif: kullanici.aktif, sonGiris: kullanici.sonGiris || ''
    };
  }

  /* Arayüzün gördüğü veri: oturum sahibinin işyeri (ya da kurum) kapsamına göre
     süzülmüş kopya. OSGB Müdürü kendi kurumundaki işyerlerini, o işyerlerinin
     taleplerini ve kullanıcı listesini (şifresiz) görür; başka kurumun kaydı
     hiçbir listede görünmez. */
  function kapsamliVeri(veri) {
    if (!veri) { return veri; }
    var o = oturum();
    if (!o) { return bosVeri(veri); }
    var rol = rolTanimi(o.rol);
    var kurumGorunumu = !!rol.kurumKapsami;
    if (tumunuGorur(o, rol)) { return veri; }

    /* Kullanıcı/işyeri ataması yapan roller için TAM listeler. Yalnızca atama
       arayüzü (kullanıcı formundaki işyeri/kurum seçenekleri) kullanır; kayıt
       verisi (personel, sağlık, dosya, rapor...) bu alanlardan beslenmez.
       Ataması olmayan yönetici kendisine/kullanıcılara işyeri atayabilsin diye
       gereklidir; aksi hâlde sistem kendi kendini kilitleyebilirdi. */
    var atamaIsyerleri = rol.yonetir ? (veri.isyerleri || []).slice() : null;
    var atamaKurumlar = rol.yonetir ? (veri.kurumlar || []).slice() : null;

    var izinli = kapsam();
    var kurumIdleri = {};
    (veri.isyerleri || []).forEach(function (isyeri) {
      if (isyeri && izinli.indexOf(isyeri.id) >= 0) { kurumIdleri[isyeri.kurumId || ''] = true; }
    });
    var tekKurum = (veri.kurumlar || []).length === 1 ? veri.kurumlar[0].id : '';

    var dosyalar = diziSuz(veri.dosyalar, izinli);
    var dosyaIdleri = dosyalar.map(function (dosya) { return dosya.id; });

    var ayarlar = {};
    Object.keys(veri.ayarlar || {}).forEach(function (anahtar) { ayarlar[anahtar] = veri.ayarlar[anahtar]; });
    ayarlar.kullanici = o.adSoyad;
    ayarlar.gorev = rol.ad + (o.gorev ? ' · ' + o.gorev : '');

    /* Kurum müdürü gözetim için kurumundaki uzmanları görür (şifresiz);
       diğer roller yalnızca kendi hesabını görür. */
    var kullanicilar;
    if (kurumGorunumu) {
      kullanicilar = (veri.kullanicilar || []).filter(function (kullanici) {
        if (!kullanici) { return false; }
        var kurumId = kullanici.kurumId || tekKurum;
        return !!o.kurumId && kurumId === o.kurumId;
      }).map(kullaniciOzet).filter(Boolean);
    } else {
      kullanicilar = [kullaniciOzet(D.kullaniciBul(o.kullaniciId))].filter(Boolean);
    }

    var talepler;
    if (kurumGorunumu) {
      talepler = (veri.talepler || []).filter(function (talep) {
        return !!talep && izinli.indexOf(talep.isyeriId) >= 0;
      });
    } else {
      talepler = (veri.talepler || []).filter(function (talep) { return talep.kullaniciId === o.kullaniciId; });
    }

    return {
      surum: veri.surum,
      olusturma: veri.olusturma,
      ayarlar: ayarlar,
      kurumlar: (veri.kurumlar || []).filter(function (kurum) {
        return !!kurum && (kurum.id === o.kurumId || (kurumGorunumu && kurumIdleri[kurum.id]));
      }),
      isyerleri: diziSuz(veri.isyerleri, izinli, 'id'),
      personel: diziSuz(veri.personel, izinli),
      egitimler: diziSuz(veri.egitimler, izinli),
      riskler: diziSuz(veri.riskler, izinli),
      olaylar: diziSuz(veri.olaylar, izinli),
      dosyalar: dosyalar,
      belgeler: (veri.belgeler || []).filter(function (belge) { return dosyaIdleri.indexOf(belge.dosyaId) > -1; }),
      planlar: diziSuz(veri.planlar, izinli),
      tespitler: diziSuz(veri.tespitler, izinli),
      riskEkipleri: diziSuz(veri.riskEkipleri, izinli),
      acilPlanlar: diziSuz(veri.acilPlanlar, izinli),
      kullanicilar: kullanicilar,
      talepler: talepler,
      denetim: (veri.denetim || []).filter(function (kayit) {
        if (kurumGorunumu) { return izinli.indexOf(kayit.isyeriId) >= 0; }
        return kayit.kullaniciId === o.kullaniciId;
      }),
      mevzuat: veri.mevzuat || [],
      /* Yalnızca atama arayüzü için: kapsam süzgecinden geçmemiş tam listeler. */
      atamaIsyerleri: atamaIsyerleri,
      atamaKurumlar: atamaKurumlar
    };
  }

  /* ---------- Yazma koruması ---------- */

  var ADMIN_ISLEMLERI = {
    isyeriKaydet: 1, isyeriSil: 1, kullaniciKaydet: 1, kullaniciSil: 1,
    kurumKaydet: 1, kurumSil: 1,
    ayarKaydet: 1, iceAktar: 1, sifirla: 1
  };

  var YAZMA_ISLEMLERI = [
    'personelKaydet', 'personelSil', 'personelTemizle', 'personelTopluEkle',
    'egitimKaydet', 'egitimSil',
    'riskKaydet', 'riskSil',
    'olayKaydet', 'olaySil',
    'dosyaKaydet', 'dosyaSil', 'dosyaDurumToplu', 'listeUygula', 'listeGeriAl',
    'belgeKaydet', 'belgeSil',
    'planKaydet', 'planSil', 'planDurumDegistir', 'planTopluEkle', 'planTopluSil',
    'tespitKaydet', 'tespitSil', 'tespitDurumDegistir',
    'riskEkipKaydet', 'acilPlanKaydet', 'riskEkipUyeEkle', 'riskEkipUyeSil',
    'acilEkipEkle', 'acilEkipSil'
  ];

  var ETIKETLER = {
    personelKaydet: 'Personel kaydı', personelSil: 'Personel kaydı silme', personelTemizle: 'Personel listesi temizliği',
    personelTopluEkle: 'Toplu personel yükleme',
    egitimKaydet: 'Eğitim kaydı', egitimSil: 'Eğitim kaydı silme',
    riskKaydet: 'Risk kaydı', riskSil: 'Risk kaydı silme',
    olayKaydet: 'Olay / iş kazası bildirimi', olaySil: 'Olay kaydı silme',
    dosyaKaydet: 'Dosya kontrolü', dosyaSil: 'Dosya kaydı silme', dosyaDurumToplu: 'Toplu dosya durumu',
    listeUygula: 'Hazır dosya kontrol listesi',
    listeGeriAl: 'Hazır dosya kontrol listesini silme',
    belgeKaydet: 'Belge yükleme', belgeSil: 'Belge silme',
    planKaydet: 'Çalışma planı maddesi', planSil: 'Plan maddesi silme', planDurumDegistir: 'Plan durumu',
    planTopluEkle: 'Çalışma planı toplu yükleme', planTopluSil: 'Çalışma planı toplu silme',
    tespitKaydet: 'Saha tespiti', tespitSil: 'Tespit silme', tespitDurumDegistir: 'Tespit durumu',
    riskEkipKaydet: 'Risk değerlendirme ekibi', acilPlanKaydet: 'Acil durum planı',
    riskEkipUyeEkle: 'Risk ekibi üyesi', riskEkipUyeSil: 'Risk ekibi üyesi silme',
    acilEkipEkle: 'Acil durum ekibi üyesi', acilEkipSil: 'Acil durum ekibi üyesi silme',
    isyeriKaydet: 'İşyeri kaydı', isyeriSil: 'İşyeri silme',
    kullaniciKaydet: 'Kullanıcı kaydı', kullaniciSil: 'Kullanıcı silme',
    sifreGuncelle: 'Şifre değiştirme',
    ayarKaydet: 'Ayarlar'
  };

  var SAYFA_ESLEME = {
    personelKaydet: 'personel', personelSil: 'personel', personelTemizle: 'personel',
    personelTopluEkle: 'personel',
    egitimKaydet: 'personel', egitimSil: 'personel',
    riskKaydet: 'risk', riskSil: 'risk', riskEkipKaydet: 'risk', riskEkipUyeEkle: 'risk', riskEkipUyeSil: 'risk',
    olayKaydet: 'saha', olaySil: 'saha', tespitKaydet: 'saha', tespitSil: 'saha', tespitDurumDegistir: 'saha',
    dosyaKaydet: 'dosyalar', dosyaSil: 'dosyalar', dosyaDurumToplu: 'dosyalar', listeUygula: 'dosyalar', listeGeriAl: 'dosyalar',
    belgeKaydet: 'dosyalar', belgeSil: 'dosyalar',
    planKaydet: 'plan', planSil: 'plan', planDurumDegistir: 'plan',
    planTopluEkle: 'plan', planTopluSil: 'plan',
    acilPlanKaydet: 'acil', acilEkipEkle: 'acil', acilEkipSil: 'acil'
  };

  var ISYERI_ILK_ARG = {
    personelTemizle: 1, personelTopluEkle: 1, dosyaDurumToplu: 1, listeUygula: 1, listeGeriAl: 1,
    planTopluEkle: 1,
    riskEkipKaydet: 1, acilPlanKaydet: 1,
    riskEkipUyeEkle: 1, riskEkipUyeSil: 1, acilEkipEkle: 1, acilEkipSil: 1
  };

  /* `belgeler` bilinçli olarak listede: ek silme (`ekSil` → `belgeSil`)
     yalnız belge kimliğiyle çağrılır; işyeri, belge kaydından çözülür. Bu
     olmadan kapsam denetimi yapılamıyor, yetkili hesap ek silemiyor ve
     yönetici kapsam dışı belgeyi silebiliyordu (P0-A/E). */
  var KAYIT_LISTELERI = ['personel', 'egitimler', 'riskler', 'olaylar', 'dosyalar', 'belgeler', 'planlar', 'tespitler'];

  function kayitBul(id) {
    if (!id) { return null; }
    var veri = D.al();
    for (var i = 0; i < KAYIT_LISTELERI.length; i += 1) {
      var liste = veri[KAYIT_LISTELERI[i]] || [];
      for (var j = 0; j < liste.length; j += 1) {
        if (liste[j].id === id) { return liste[j]; }
      }
    }
    return null;
  }

  /* ---------- İşyeri bazlı kayıtlar: risk ekibi ve acil durum planı ----------
     Bu iki liste kayıt kimliğiyle değil işyeri kimliğiyle tutulur: her işyeri
     için tek kayıt vardır ve eylemin ilk argümanı işyeri kimliğidir. kayitBul()
     yalnızca kendi kimliği olan listelerde aradığı için bu eylemlerde kayıt
     bulunamaz; sürüm denetimi "Kayıt artık bulunmuyor" deyip Onayla düğmesini
     çalışmaz hâle getirirdi. Arama ve denetim bu yüzden eylem adına göre
     işyeri kaydına yönlendirilir. */
  var ISYERI_KAYIT_EYLEMLERI = {
    riskEkipKaydet: 'riskEkipleri', riskEkipUyeEkle: 'riskEkipleri', riskEkipUyeSil: 'riskEkipleri',
    acilPlanKaydet: 'acilPlanlar', acilEkipEkle: 'acilPlanlar', acilEkipSil: 'acilPlanlar'
  };

  /* Üye ekleme/silme eylemleri işyeri kaydını yerinde değiştirir; gönderilen
     veride (işyeri, görev, ad, ...) kaydın tamamı yoktur. Bu eylemlerde
     "talep sonra kayıt değişti mi" denetimi yapılmaz: uygulama tek alanı
     güncellediği için eski değerin üzerine yazma riski yoktur. */
  var ISYERI_YERINDE_EYLEMLER = {
    riskEkipUyeEkle: 1, riskEkipUyeSil: 1, acilEkipEkle: 1, acilEkipSil: 1
  };

  /* İşyeriyle çalışıp kaydı yerinde değiştirmeyen toplu eylemler: ilk argüman
     gene işyeri kimliğidir, ama eylem ya yeni kayıt ekler (toplu yükleme) ya da
     filtreyle birden çok kaydın tek alanını günceller (dosya durumu) ya da liste
     siler (personel temizliği). Tek bir hedef kayıt olmadığından "talep anındaki
     kayıt" aranmaz; denetim işyerinin hâlâ var olmasıyla sınırlıdır. Bu liste
     olmadığında sürüm denetimi işyeri kimliğini kayıtlar arasında arıyor ve
     "Kayıt artık bulunmuyor" diyip Onayla düğmesini kalıcı olarak kilitliyordu. */
  var ISYERI_TOPLU_EYLEMLER = {
    personelTemizle: 'sil', personelTopluEkle: 'ekle', planTopluEkle: 'ekle',
    dosyaDurumToplu: 'guncelle', listeUygula: 'ekle', listeGeriAl: 'sil'
  };

  function isyeriVar(isyeriId) {
    if (isyeriId === null || isyeriId === undefined || isyeriId === '') { return false; }
    return (D.al().isyerleri || []).some(function (isyeri) {
      return isyeri && kullaniciIdEsit(isyeri.id, isyeriId);
    });
  }

  function isyeriKayitBul(listeAdi, isyeriId) {
    if (!listeAdi || !isyeriId || typeof ISG.ilgiliKayit !== 'function') { return null; }
    return ISG.ilgiliKayit(D.al(), listeAdi, isyeriId) || null;
  }

  function kayitIsyeri(kayit) {
    if (!kayit) { return ''; }
    if (kayit.isyeriId) { return kayit.isyeriId; }
    if (kayit.dosyaId) {
      var dosya = kayitBul(kayit.dosyaId);
      if (dosya && dosya.isyeriId) { return dosya.isyeriId; }
    }
    if (kayit.personelId) {
      var kisi = kayitBul(kayit.personelId);
      if (kisi && kisi.isyeriId) { return kisi.isyeriId; }
    }
    return '';
  }

  function hedefIsyeri(ad, args) {
    var ilk = args[0];
    if (!ilk) { return ''; }
    if (Array.isArray(ilk)) {
      for (var i = 0; i < ilk.length; i += 1) {
        var kayit = typeof ilk[i] === 'string' ? kayitBul(ilk[i]) : ilk[i];
        var isyeriId = kayitIsyeri(kayit);
        if (isyeriId) { return isyeriId; }
      }
      return '';
    }
    if (typeof ilk === 'object') { return kayitIsyeri(ilk); }
    if (ISYERI_ILK_ARG[ad]) { return String(ilk); }
    return kayitIsyeri(kayitBul(String(ilk)));
  }

  /* ---------- Onay yetkisi motoru ----------
     İki katman vardır:
       1) `ayarlar.onayModeli === 'isyeri'` (VARSAYILAN): işyeri bazlı model —
          tek aktif uzman doğrudan yazar; çok uzmanlı işyerinde tehlike sınıfına
          uygun sınıftaki uzman(lar) doğrudan yazar ve onay yetkilisidir; uygun
          uzman yoksa talep "yetkili eksik" durumunda bekler.
       2) `ayarlar.onayModeli === 'rol'` (bilinçli GERİ DÖNÜŞ): yönetici doğrudan
          yazar, diğer yazarların değişikliği talebe dönüşür.

     DOĞRUDAN YAZMA ile ONAY KARARI AYRI LİSTELERDİR (ASKI 1 düzeltmesi):
       · `yazanlar`    → tehlike sınıfı eşiğini karşılayan görevlendirilmiş
         uzmanlar; kendi işyerlerinde doğrudan yazar. `onayYetkilisiId` bu
         listeyi DARALTMAZ.
       · `onaylayanlar` → kuyruktaki taleplere karar veren hesap(lar). Sabit onay
         yetkilisi seçilmişse yalnız odur; seçim geçersizse liste boş kalır.
     Eski davranışta iki liste tek listeydi: işyerine başka bir uzman onay
     yetkilisi olarak sabitlenince, yeterliliği bulunan A sınıfı `yetkili` uzman
     yetkisi elinden alınmış gibi gereksiz yere onay kuyruğuna düşüyordu.

     P0-A: eskiden varsayılan `rol` modeliydi; bu yüzden gerekli uzmanlık
     sınıfına sahip tek uzman bile onay kuyruğuna düşüyordu. Artık işyeri
     modeli varsayılandır ve `rol` değeri AÇIKÇA yazılarak eski davranışa
     dönülür (geri dönüş yolu korunur). Eksik ya da tanınmayan ayar değeri
     işyeri modeline düşer: eksik veri "bütün uzmanlar onaya" davranışına yol
     AÇMAZ. Model yalnız onay/yazma yolunu belirler; veri erişim kapsamını
     değiştirmez. */

  var VARSAYILAN_ONAY_MODELI = 'isyeri';
  var ONAY_MODELLERI = { isyeri: 1, rol: 1 };

  function onayModeli() {
    var ayarlar = (D.al() || {}).ayarlar || {};
    var deger = String(ayarlar.onayModeli || '').trim();
    if (ONAY_MODELLERI[deger]) { return deger; }
    return VARSAYILAN_ONAY_MODELI;
  }

  function onayEsigi(tehlikeSinifi) {
    var kod = typeof ISG.tehlikeSinifiKodu === 'function'
      ? ISG.tehlikeSinifiKodu(tehlikeSinifi) : (tehlikeSinifi || '');
    var tablo = ISG.ONAY_ESIGI || {};
    return (tablo[kod] || []).slice();
  }

  /* Kullanıcı kimliği karşılaştırması TEK biçimde: yedekten/buluttan gelen
     sayısal kimlikler ile istemcide üretilen metin kimlikler aynı hesabı
     göstermelidir. Aksi hâlde aynı uzman "görevlendirilmiş" görünürken
     "kullanıcı yok" sayılıyordu. */
  function kullaniciIdEsit(a, b) {
    return String(a === null || a === undefined ? '' : a) ===
      String(b === null || b === undefined ? '' : b);
  }

  function kullaniciBulEsnek(id) {
    var hedef = String(id === null || id === undefined ? '' : id);
    if (!hedef) { return null; }
    var liste = (D.al().kullanicilar || []);
    for (var i = 0; i < liste.length; i += 1) {
      if (liste[i] && kullaniciIdEsit(liste[i].id, hedef)) { return liste[i]; }
    }
    return null;
  }

  /* Uzmanlık NİTELİĞİ rolünden AYRILIR (P0-A/B, 2.30.0 dinamik yetki).
     Tek normalizasyon: `rolCoz` (Türkçe I ailesi katlanır) + `uzmanSinifiKodu`
     (`a`, `A sınıfı`, `A SINIFI` → `A`; tanınmayan değer → `''`).
       · rolü `yetkili` olan hesap, GEÇERLİ uzman sınıfı (A/B/C) varsa uzmandır,
       · rolü `yonetici` olan hesap, uzman sınıfı doluysa AYRICA uzman sayılır,
       · diğer roller (OSGB Müdürü, Sistem Yöneticisi, Görüntüleyici) uzman
         niteliği KAZANMAZ; OSGB Müdürü salt okunur kalır.
     2.30.0: sınıfı boş `yetkili` artık uzman sayılmaz. Eskiden yalnız rol adına
     bakılıyordu; sınıfı girilmemiş hesap "uzman" görünüp hiçbir tehlike
     sınıfında onay yetkilisi olamıyor, ataması sessizce etkisiz kalıyordu.
     Fail-closed: eksik veri yetki BÜYÜTMEZ; atama "geçersiz atama" uyarısına
     dönüşür ve yönetici sınıfı tamamlar.
     Bu fonksiyon yalnız uzman/onay listesi hesabını besler; veri erişim
     kapsamını GENİŞLETMEZ (kapsam tek karar noktasından gelir). Görevlendirme
     de ayrıca aranır: uzman niteliği tek başına bir işyerinin onay hesabına
     girmez. */
  function uzmanNitelikli(kullanici) {
    if (!kullanici || kullanici.aktif === false) { return false; }
    var rol = rolTanimi(kullanici.rol);
    if (rol.id !== 'yetkili' && rol.id !== 'yonetici') { return false; }
    return !!uzmanSinifKodu(kullanici);
  }

  /* Kullanıcının veri erişim kapsamından türetilen uzman listesi (eski davranış).
     A′ modelinde işyeri kaydında AÇIK görevlendirme varsa bu liste kullanılmaz;
     aşağıdaki `isyeriAtamaBilgisi` tek karar noktasıdır. */
  function kapsamUzmanlari(isyeriId) {
    if (!isyeriId) { return []; }
    var gorulen = {};
    return (D.al().kullanicilar || []).filter(function (kullanici) {
      if (!uzmanNitelikli(kullanici)) { return false; }
      var atanmis = kullanici.tumIsyerleri === true ||
        (kullanici.isyerleri || []).some(function (id) { return kullaniciIdEsit(id, isyeriId); });
      var anahtar = String(kullanici.id);
      if (!atanmis || gorulen[anahtar]) { return false; }
      gorulen[anahtar] = true;
      return true;
    });
  }

  function isyeriBul(isyeriId) {
    if (isyeriId === null || isyeriId === undefined || isyeriId === '') { return null; }
    return (D.al().isyerleri || []).filter(function (kayit) {
      return kayit && kullaniciIdEsit(kayit.id, isyeriId);
    })[0] || null;
  }

  /* İşyerinin GÜNCEL görevlendirme listesi. 2.30.0: tekilleştirme/normalizasyon
     depo katmanının tek kaynağından (`gorevlendirmeBirlestir`) alınır; böylece
     [pasif eski, aktif yeni] çiftinde aktif kayıt kazanır ve yetki motoru ile
     depo aynı "geçerli atama" cevabını verir. */
  function atamaListesi(isyeri) {
    var ham = (isyeri && Array.isArray(isyeri.uzmanGorevlendirmeleri))
      ? isyeri.uzmanGorevlendirmeleri : [];
    var temiz = (D && typeof D.gorevlendirmeBirlestir === 'function')
      ? D.gorevlendirmeBirlestir(ham) : ham;
    return temiz.filter(function (atama) { return atama && atama.kullaniciId; });
  }

  /* Kurum sınırı: iki taraftan biri kurumsuzsa engellenmez (tek kurumlu
     kurulumlar ve eski kayıtlar çalışmaya devam eder).
     GÖREV 15 / P1-3 KARARI (kanıta dayalı RET): bu toleransın fail-closed
     yapılması denendi ve İKİ ayrı test paketinde belgelenmiş davranışı bozdu:
       · test/yetkikapsam.js  → açıkça atanmış yönetici erişimini kaybetti
         ("işyeri atanmış yönetici yalnız atandığı işyerini görür"),
       · aynı paket        → tek uzmanlı işyerinde doğrudan yazma onay
         kuyruğuna düştü ("tek uzmanlı işyerinde yetkili uzman doğrudan yazar").
     Kök neden: `kurumId` alanı eski hesaplarda boştur (depo onu yalnız TEK
     kurumlu kurulumda doldurur); toleransı kaldırmak gerçek kullanıcıyı
     kilitler. Bu yol yalnız AÇIK işyeri atamasından geçtiği için sızıntı
     değil, veri kalitesi boşluğudur. Bu yüzden davranış DEĞİŞTİRİLMEDİ;
     öneri: çok kurumlu kurulumlarda eksik `kurumId` için yönetici uyarısı
     (P2) ve toplu kurum bağı tamamlama — kullanıcı onayı gerektirir. */
  function kurumUyusur(kullanici, isyeri) {
    var kullaniciKurum = String((kullanici && kullanici.kurumId) || '');
    var isyeriKurum = String((isyeri && isyeri.kurumId) || '');
    if (!kullaniciKurum || !isyeriKurum) { return true; }
    return kullaniciKurum === isyeriKurum;
  }

  /* A′ görevlendirme çözümlemesi — işyeri bazlı onay hesabının TEK kaynağı.
     `mod`:
       'atama'  → işyeri kaydında açık görevlendirme var (A′ yolu)
       'yok'    → işyerinde HİÇ görevlendirme yok; onay hesabı da yoktur
                  (2.30.1: eski "kapsam yedeği" kaldırıldı — görevlendirme
                  yerine veri erişimi geçmez)
     Geçersiz atamalar sessizce yutulmaz: `gecersiz` listesine düşer ve
     `onayDurumu` bunları uyarıya çevirir. Uygulama rolü ve veri erişimi
     DEĞİŞMEZ; görevlendirme yalnız onay hesabını etkiler.
     2.30.0: liste artık hesap başına TEK kayda indirgenmiş gelir
     (`atamaListesi` → depo `gorevlendirmeBirlestir`), bu yüzden burada
     "ilk kayıt kazanır" tekilleştirmesi YOKTUR. Hesap kimliği metin/sayı
     farkı gözetilmeden (`kullaniciBulEsnek`) çözülür. */
  function isyeriAtamaBilgisi(isyeriId) {
    var isyeri = isyeriBul(isyeriId);
    var atamalar = atamaListesi(isyeri);
    /* 2.30.1 / P0-A Görev 2: GÖREVLENDİRME YOKSA UZMAN DA YOKTUR.
       Eski davranış (mod 'kapsam') işyerine hiç görevlendirme yapılmamışsa
       uzmanı kullanıcının VERİ ERİŞİM KAPSAMINDAN türetiyordu. Sonuç:
       "A sınıfı + yetkili + görevlendirme yok → dogrudan" sapması. Bu, iki
       ayrı güvenlik koşulunu (işyeri erişimi ≠ aktif görevlendirme) birbirine
       karıştırıyordu ve hiç görevlendirme yapılmamış işyerlerinde onay
       mekanizmasını fiilen devre dışı bırakıyordu.
       Artık A′ sözleşmesi tek karar noktasıdır: onay hesabı YALNIZ işyeri
       kaydındaki açık görevlendirmeden gelir. Eksik veri fail-closed davranır
       (yetki BÜYÜTMEZ): yazma 'eksik' moduna düşer, talep kuyruğa girer ve
       `onayDurumu` kritik 'uzman-yok' uyarısı üretir. Uydurma görevlendirme
       oluşturulmaz; yönetici işyeri kartından gerçek atamayı yapar. */
    if (!atamalar.length) {
      return {
        mod: 'yok', isyeriId: isyeriId, isyeri: isyeri, atamalar: [],
        uzmanlar: [], pasif: 0, gecersiz: []
      };
    }
    var uzmanlar = [];
    var gecersiz = [];
    var pasif = 0;
    atamalar.forEach(function (atama) {
      var kullaniciId = String(atama.kullaniciId);
      /* Bilinçli pasife alma (ayrılan uzman) uyarı üretmez. */
      if (atama.aktif === false) { pasif += 1; return; }
      var kullanici = kullaniciBulEsnek(kullaniciId);
      if (!kullanici) { gecersiz.push({ kullaniciId: kullaniciId, neden: 'kullanici-yok' }); return; }
      if (kullanici.aktif === false) { gecersiz.push({ kullaniciId: kullaniciId, neden: 'hesap-pasif' }); return; }
      if (!uzmanNitelikli(kullanici)) {
        gecersiz.push({ kullaniciId: kullaniciId, neden: 'rol-uygun-degil' });
        return;
      }
      if (!kurumUyusur(kullanici, isyeri)) {
        gecersiz.push({ kullaniciId: kullaniciId, neden: 'kurum-farkli' });
        return;
      }
      uzmanlar.push(kullanici);
    });
    return {
      mod: 'atama', isyeriId: isyeriId, isyeri: isyeri, atamalar: atamalar,
      uzmanlar: uzmanlar, pasif: pasif, gecersiz: gecersiz
    };
  }

  /* İşyerinin onay hesabı: aktif, rolü uygun, kurumu uyumlu görevlendirilmiş
     uzmanlar. Pasif/geçersiz atamalar listeye girmez. */
  function isyeriUzmanlari(isyeriId) {
    if (!isyeriId) { return []; }
    return isyeriAtamaBilgisi(isyeriId).uzmanlar;
  }

  /* P0-A/D: Risk değerlendirmesi ve acil durum planı ekranlarında gösterilen
     uzman bilgisi AYRI BİR KALICI KAYIT DEĞİLDİR. İşyeri kartındaki güncel
     uzman görevlendirmelerinden her okumada türetilir; böylece iki kayıt
     arasında sessiz fark oluşmaz ve eski kayıtlar (ekip, tarih, belge, denetim)
     olduğu gibi korunur. Dönen liste yalnız gösterim içindir; yazma yolu
     değişmez. */
  function isyeriUzmanGorunumu(isyeriId) {
    if (!isyeriId) { return []; }
    var atama = isyeriAtamaBilgisi(isyeriId);
    var durum = onayDurumu(isyeriId);
    return atama.uzmanlar.map(function (uzman) {
      var gorevlendirme = null;
      atama.atamalar.forEach(function (kayit) {
        if (!gorevlendirme && String(kayit.kullaniciId) === String(uzman.id)) { gorevlendirme = kayit; }
      });
      var sinif = uzmanSinifKodu(uzman);
      return {
        kullaniciId: String(uzman.id),
        adSoyad: uzman.adSoyad || uzman.eposta || String(uzman.id),
        uzmanSinifi: sinif,
        uzmanSinifiAdi: typeof ISG.uzmanSinifiAdi === 'function'
          ? ISG.uzmanSinifiAdi(sinif) : (sinif || ''),
        gorevSinifi: (gorevlendirme && gorevlendirme.gorevSinifi) || '',
        baslangic: (gorevlendirme && gorevlendirme.baslangic) || '',
        kaynak: atama.mod,
        onayYetkilisi: durum.onaylayanIdler.indexOf(String(uzman.id)) >= 0
      };
    });
  }

  function uzmanSinifKodu(uzman) {
    return typeof ISG.uzmanSinifiKodu === 'function'
      ? ISG.uzmanSinifiKodu(uzman && uzman.uzmanSinifi) : ((uzman && uzman.uzmanSinifi) || '');
  }

  function uyari(kod, seviye, metin, ek) {
    var kayit = { kod: kod, seviye: seviye, metin: metin };
    if (ek) { Object.keys(ek).forEach(function (alan) { kayit[alan] = ek[alan]; }); }
    return kayit;
  }

  var GECERSIZ_UYARI = {
    'kullanici-yok': 'görevlendirilen hesap bulunamadı',
    'hesap-pasif': 'hesap pasif durumda',
    'rol-uygun-degil': 'hesabın rolü İSG uzmanı değil (yönetici rolü tek başına uzmanlık vermez; uzman sınıfı da boş)',
    'kurum-farkli': 'hesap farklı bir kurumda kayıtlı'
  };

  /* İşyerinin onay durumu — TÜM uyarıların tek kaynağı (A′).
     `mod`:
       'tekUzman'            → tek aktif uzman; sınıf eşiğini karşılıyorsa yazar
       'tekUzmanSinifEksik'  → tek uzman var ama sınıf eşiği karşılanmıyor
       'onayli'              → birden çok uzman; en az biri eşiği karşılıyor
       'eksik'               → birden çok uzman; hiçbiri eşiği karşılamıyor
       'uzman-yok'           → işyerine görevlendirilmiş aktif uzman yok
     `onaylayanlar` fiilen onay verebilen hesaplardır; `onayYetkilisiId` doluysa
     yalnız o hesap onaylar (ve aynı koşulları sağlamak zorundadır).
     `yazanlar` ise sınıf eşiğini karşılayan görevlendirilmiş uzmanlardır ve
     doğrudan yazma hakkını taşır; sabit onay yetkilisi seçimi bu listeyi
     DEĞİŞTİRMEZ (yalnız onay mercii daralır). */
  function onayDurumu(isyeriId) {
    var atama = isyeriAtamaBilgisi(isyeriId);
    var isyeri = atama.isyeri;
    var tehlikeSinifi = isyeri ? (isyeri.tehlikeSinifi || '') : '';
    var esik = onayEsigi(tehlikeSinifi);
    var uzmanlar = atama.uzmanlar;
    var uygun = uzmanlar.filter(function (uzman) {
      var sinif = uzmanSinifKodu(uzman);
      return !!sinif && esik.indexOf(sinif) >= 0;
    });
    var uyarilar = [];

    atama.gecersiz.forEach(function (kayit) {
      var hesap = kullaniciBulEsnek(kayit.kullaniciId);
      var kim = hesap ? (hesap.adSoyad || hesap.eposta || kayit.kullaniciId) : kayit.kullaniciId;
      uyarilar.push(uyari('atama-gecersiz', 'uyari',
        'Görevlendirme geçersiz: ' + kim + ' — ' +
        (GECERSIZ_UYARI[kayit.neden] || kayit.neden) + '. Atamayı güncelleyin.',
        { kullaniciId: kayit.kullaniciId, neden: kayit.neden }));
    });

    if (!uzmanlar.length) {
      uyarilar.push(uyari('uzman-yok', 'kritik',
        'Bu işyerine görevlendirilmiş aktif uzman yok; değişiklikler onay talebi ' +
        'olarak bekler, doğrudan yazılamaz. İşyeri kartından uzman görevlendirmesi yapın.'));
    } else if (!uygun.length) {
      uyarilar.push(uyari('sinif-eksik', 'kritik',
        'Görevlendirilmiş uzmanların hiçbiri bu tehlike sınıfı için gereken ' +
        (esik.length ? esik.join(' / ') : '—') + ' uzman sınıfına sahip değil.',
        { esik: esik }));
    }

    /* 2.30.0 (dinamik yetki): görevlendirme veri erişimi VERMEZ (A′ sözleşmesi).
       Ataması olup işyerini veri kapsamında görmeyen uzman "onay yetkilisi"
       görünse bile talebi göremez ve doğrudan yazamaz. Sessiz çelişki yerine
       TEK uyarı kaynağından açık uyarı üretilir; yönetici kullanıcı kartından
       işyeri erişimini verir. Uyarı hiçbir koşulda erişim GENİŞLETMEZ. */
    if (isyeriId) {
      uzmanlar.forEach(function (uzman) {
        var erisim = kapsamHesapla(uzman, rolTanimi(uzman.rol));
        var kapsamda = erisim.some(function (id) { return kullaniciIdEsit(id, isyeriId); });
        if (kapsamda) { return; }
        uyarilar.push(uyari('atama-kapsam', 'uyari',
          (uzman.adSoyad || uzman.eposta || uzman.id) + ' bu işyerine görevlendirilmiş ancak ' +
          'işyeri veri erişim kapsamında değil; talebi göremez, doğrudan yazamaz. ' +
          'Kullanıcı kartından işyeri erişimini verin.',
          { kullaniciId: String(uzman.id) }));
      });
    }

    /* Doğrudan yazanlar (ASKI 1 düzeltmesi): sınıf eşiğini karşılayan,
       görevlendirilmiş, aynı kurumdaki uzmanlar. Bu liste sabit onay yetkilisi
       seçiminden BAĞIMSIZDIR: `onayYetkilisiId` yalnız kuyruktaki taleplere
       kimin karar vereceğini belirler; yeterliliği bulunan uzmanın kendi
       işyerine doğrudan yazma hakkını elinden almaz. Veri erişimi ayrıca
       `yazmaModu` ve yazma sarmalayıcısında sınanır (atama ≠ erişim). */
    var yazanlar = uygun.slice();

    /* Atanmış onay yetkilisi varsa tek onay mercii odur; koşullar aynı kalır. */
    var onaylayanlar = uygun;
    var yetkiliId = String((isyeri && isyeri.onayYetkilisiId) || '');
    var yetkili = yetkiliId ? kullaniciBulEsnek(yetkiliId) : null;
    if (yetkiliId) {
      var yetkiliGecerli = true;
      if (!yetkili) {
        yetkiliGecerli = false;
        uyarilar.push(uyari('onayYetkilisi-yok', 'kritik',
          'Atanan onay yetkilisi hesabı bulunamadı; seçimi yenileyin.', { kullaniciId: yetkiliId }));
      } else {
        if (yetkili.aktif === false) {
          yetkiliGecerli = false;
          uyarilar.push(uyari('onayYetkilisi-pasif', 'kritik',
            (yetkili.adSoyad || yetkili.eposta) + ' hesabı pasif; onay talepleri bekleyecek.',
            { kullaniciId: yetkiliId }));
        }
        var yetkiliSinif = uzmanSinifKodu(yetkili);
        if (!yetkiliSinif || esik.indexOf(yetkiliSinif) < 0) {
          yetkiliGecerli = false;
          uyarilar.push(uyari('onayYetkilisi-sinif', 'kritik',
            (yetkili.adSoyad || yetkili.eposta) + ' onay yetkilisi olarak atanmış ancak ' +
            (yetkiliSinif ? ('sınıfı (' + yetkiliSinif + ') bu işyerinin eşiğini karşılamıyor')
              : 'uzman sınıfı belirtilmemiş') + '.',
            { kullaniciId: yetkiliId, esik: esik }));
        }
        var atanmis = uzmanlar.some(function (uzman) { return kullaniciIdEsit(uzman.id, yetkiliId); });
        if (!atanmis) {
          yetkiliGecerli = false;
          uyarilar.push(uyari('onayYetkilisi-atanmamis', 'uyari',
            (yetkili.adSoyad || yetkili.eposta) + ' bu işyerine görevlendirilmemiş; ' +
            'atanmış onay yetkilisi yetkisi yok sayıldı.', { kullaniciId: yetkiliId }));
        }
        var yetkiliKapsamda = kapsamHesapla(yetkili, rolTanimi(yetkili.rol))
          .some(function (id) { return kullaniciIdEsit(id, isyeriId); });
        if (yetkili.aktif !== false && !yetkiliKapsamda) {
          yetkiliGecerli = false;
          uyarilar.push(uyari('onayYetkilisi-kapsam', 'uyari',
            (yetkili.adSoyad || yetkili.eposta) + ' bu işyerini veri erişim kapsamında görmüyor; ' +
            'talebi göremez, onay veremez.', { kullaniciId: yetkiliId }));
        }
      }
      onaylayanlar = yetkiliGecerli ? [yetkili] : [];
    }

    var mod = 'uzman-yok';
    if (uzmanlar.length) {
      /* Mod, DOĞRUDAN YAZMA yeteneğini anlatır; onay mercii seçimi ayrı
         raporlanır. Sabit onay yetkilisi geçersiz olsa bile sınıf eşiğini
         karşılayan uzman yazabildiği için işyeri "eksik" sayılmaz. */
      if (uzmanlar.length === 1) { mod = yazanlar.length ? 'tekUzman' : 'tekUzmanSinifEksik'; }
      else { mod = yazanlar.length ? 'onayli' : 'eksik'; }
    }
    return {
      mod: mod,
      atamaModu: atama.mod,
      isyeriId: isyeriId,
      isyeriAd: isyeri ? (isyeri.ad || '') : '',
      tehlikeSinifi: tehlikeSinifi,
      esik: esik,
      uzmanSayisi: uzmanlar.length,
      uzmanlar: uzmanlar,
      atamalar: atama.atamalar,
      pasifAtama: atama.pasif,
      gecersizAtamalar: atama.gecersiz,
      onayYetkilisiId: yetkiliId,
      onayYetkilisi: yetkili,
      onaylayanlar: onaylayanlar,
      /* Doğrudan yazma listesi (onay listesinden bağımsız): sınıf eşiğini
         karşılayan görevlendirilmiş uzmanlar. */
      yazanlar: yazanlar,
      yazanIdler: yazanlar.map(function (uzman) { return String(uzman.id); }),
      /* 2.30.0: kimlikler TEK biçimde metin döner; oturum kimliği sayı gelse
         bile `indexOf` karşılaştırması sessizce başarısız olmaz. */
      onaylayanIdler: onaylayanlar.map(function (uzman) { return String(uzman.id); }),
      uyarilar: uyarilar
    };
  }

  /* Arayüzün tek uyarı listesi: oturum sahibinin kapsamındaki işyerlerinin onay
     uyarıları. Sistem Yöneticisi ekranı dahil hiçbir ekran kendi uyarı metnini
     üretmez; hepsi buradan okur (bkz. uygulama.js). */
  function onayUyarilari() {
    var o = oturum();
    if (!o) { return []; }
    var rol = rolTanimi(o.rol);
    if (!rol.yonetir && !rol.kurumKapsami) { return []; }
    var idler = kapsam();
    return (D.al().isyerleri || [])
      .filter(function (isyeri) { return isyeri && idler.indexOf(isyeri.id) >= 0; })
      .map(function (isyeri) { return onayDurumu(isyeri.id); })
      .filter(function (durum) { return durum.uyarilar.length > 0; })
      .map(function (durum) {
        return {
          isyeriId: durum.isyeriId, isyeriAd: durum.isyeriAd,
          mod: durum.mod, uyarilar: durum.uyarilar
        };
      });
  }

  /* ---------- Yetki soruları ---------- */

  function izin(eylem, isyeriId) {
    var o = oturum();
    if (!o) { return false; }
    var rol = rolTanimi(o.rol);
    if (ADMIN_ISLEMLERI[eylem]) {
      if (!rol.yonetir) { return false; }
      /* Yönetim izni de kapsamla sınırlıdır: sınırlı yönetici kurum açamaz,
         tüm veriyi sıfırlayamaz, atanmadığı işyerini yönetemez. */
      var yKapsam = yonetimKapsami();
      if (yKapsam.tum) { return true; }
      if (eylem === 'kurumKaydet' || eylem === 'kurumSil' || eylem === 'sifirla') { return false; }
      /* R1: tam veri içe aktarma — kapsamı boş kurulum yöneticisi (felaket
         kurtarma) ya da sistem geneli yetkili. Ayrıntı: iceAktarDenetle. */
      if (eylem === 'iceAktar') { return yKapsam.isyerleri.length === 0; }
      if ((eylem === 'isyeriKaydet' || eylem === 'isyeriSil') && isyeriId) {
        return yKapsam.isyerleri.some(function (id) { return kullaniciIdEsit(id, isyeriId); });
      }
      return true;
    }
    if (eylem === 'onayla' || eylem === 'talepKarar') {
      if (rol.saltOkunur || rol.id === 'goruntuleyici') { return false; }
      /* 2.30.0: yönetici onay yetkisi de veri kapsamıyla sınırlıdır. Sınırlı
         yönetici, kapsamı dışındaki (başka OSGB/işyeri) talebe karar veremez;
         talebi zaten göremez. Sistem geneli yetkili sınırsız kalır. */
      if (rol.onaylar) {
        if (!isyeriId) { return true; }
        return kapsam().some(function (id) { return kullaniciIdEsit(id, isyeriId); });
      }
      if (!isyeriId) { return onaylayiciMi(); }
      var durum = onayDurumu(isyeriId);
      /* Onay kararı, işyerinin fiilî onay yetkilisi listesiyle sınırlıdır
         (tek uzmanlı işyeri dahil). Boş liste → karar yetkisi yok. */
      return durum.onaylayanIdler.indexOf(String(o.kullaniciId)) >= 0;
    }
    if (eylem === 'denetim') { return true; }
    if (eylem === 'ekle' || eylem === 'duzenle' || eylem === 'sil') {
      if (rol.saltOkunur || rol.id === 'goruntuleyici') { return false; }
      if (tumunuGorur(o, rol)) { return true; }
      if (isyeriId) { return kapsam().some(function (id) { return kullaniciIdEsit(id, isyeriId); }); }
      return kapsam().length > 0;
    }
    return true;
  }

  /* Oturum sahibi bu işyerinde yazarken hangi yol izlenir?
       'dogrudan'    → kayıt hemen yazılır
       'talep'       → onay kuyruğuna gider (işyerinde onay yetkilisi var)
       'eksik'       → kuyruğa gider, "onay yetkilisi eksik" durumunda bekler
       'kapsam-disi' → işyeri yetki kapsamı dışında
       'red'         → rol hiç yazamaz (görüntüleyici, OSGB müdürü, oturum yok) */
  function yazmaModu(isyeriId) {
    var o = oturum();
    if (!o) { return 'red'; }
    var rol = rolTanimi(o.rol);
    /* 2.30.1 / P0-A Görev 2: SIRA ÖNEMLİ — kapsam kontrolü rol kısayolundan
       ÖNCE gelir. Eskiden `rol.yonetir` ilk satırdaydı ve kapsamı dışındaki
       bir işyeri için bile 'dogrudan' dönüyordu: arayüz "doğrudan kaydedilecek"
       diyor, gerçek yazma ise kapsam denetiminde reddediliyordu (yanıltıcı
       sonuç). Yöneticinin yönetim yetkisi korunur (kapsamı içinde doğrudan
       yazar); uzmanlık sınıfı/görevlendirme ise onay hesabını besleyen AYRI
       koşullardır ve yönetici rolü bunları atlatmaz. */
    if (rol.saltOkunur || rol.id === 'goruntuleyici') { return 'red'; }
    if (isyeriId && !kapsam().some(function (id) { return kullaniciIdEsit(id, isyeriId); })) { return 'kapsam-disi'; }
    /* Yönetim yetkisi (rolün parçası, KAPSAMLA sınırlı): kapsamı içindeki
       işyerinde yönetici doğrudan yazar. Kapsam dışında yukarıdaki kontrol
       'kapsam-disi' döndürür; kısayol artık yanıltıcı 'dogrudan' üretemez. */
    if (rol.yonetir) { return 'dogrudan'; }
    var durum = onayDurumu(isyeriId);
    /* Bilinçli geri dönüş: `rol` modelinde bütün yazımlar talebe dönüşür. */
    if (onayModeli() !== 'isyeri') { return 'talep'; }
    /* P0-A + ASKI 1: tehlike sınıfı eşiğini karşılayan görevlendirilmiş uzman
       KENDİ yetkisi kapsamındaki değişikliği doğrudan yapar. Doğrudan yazma
       listesi (`yazanIdler`) onay yetkilisi listesinden AYRIDIR: sabit onay
       yetkilisi seçimi yalnız "talebe kim karar verir" sorusunu daraltır,
       yeterliliği bulunan uzmanın doğrudan yazmasını engellemez. Görevlendirme,
       kurum ve sınıf koşulları aynen aranır (2.30.0'daki "tek uzman" kısayolu
       geri getirilmedi); veri erişimi yukarıdaki kapsam kontrolünde sınanır. */
    if (durum.yazanIdler.indexOf(String(o.kullaniciId)) >= 0) { return 'dogrudan'; }
    /* İşyerinde yetkili bir uzman var: talep onay kuyruğuna girer. */
    if (durum.onaylayanlar.length) { return 'talep'; }
    /* Yetkili uzman yok: mevcut "yetkili eksik" davranışı korunur. */
    return 'eksik';
  }

  /* Oturum sahibi bu talebe karar verebilir mi?
     Yönetici mevcut yetkisini korur. Onaylayıcı uzman ise yalnız kendi
     işyerinin, tehlike sınıfına uygun sınıftaki onay yetkilisidir; kendi
     talebini ve kapsamı dışındaki talebi onaylayamaz. Tek uzmanlı işyerinde de
     (işyerinde başka bir yazarın talebi varsa) o uzman karar verebilir; aksi
     hâlde talep hiçbir zaman onaylanamaz hâlde kuyrukta kalırdı. */
  function onayYetkisi(talep) {
    var o = oturum();
    if (!o || !talep) { return false; }
    var rol = rolTanimi(o.rol);
    if (rol.saltOkunur || rol.id === 'goruntuleyici') { return false; }
    if (talep.kullaniciId && kullaniciIdEsit(talep.kullaniciId, o.kullaniciId)) { return false; }
    /* 2.30.0: yönetici onayı veri kapsamıyla sınırlıdır. Kapsam dışı talebe
       karar verilemez (talep zaten görünmez); sistem geneli yetkili sınırsız. */
    if (rol.onaylar) {
      if (!talep.isyeriId) { return true; }
      return kapsam().some(function (id) { return kullaniciIdEsit(id, talep.isyeriId); });
    }
    var durum = onayDurumu(talep.isyeriId);
    if (!durum.onaylayanIdler.length) { return false; }
    return durum.onaylayanIdler.indexOf(String(o.kullaniciId)) >= 0;
  }

  /* Kullanıcı en az bir işyerinde onay yetkilisi mi? (menü/rozet görünürlüğü) */
  function onaylayiciMi() {
    var o = oturum();
    if (!o) { return false; }
    var rol = rolTanimi(o.rol);
    if (rol.onaylar) { return true; }
    if (rol.saltOkunur || rol.id === 'goruntuleyici') { return false; }
    return kapsam().some(function (isyeriId) {
      var durum = onayDurumu(isyeriId);
      return durum.mod === 'onayli' && durum.onaylayanIdler.indexOf(String(o.kullaniciId)) >= 0;
    });
  }

  function degistirebilir(isyeriId) { return izin('ekle', isyeriId); }

  /* ---------- Sağlık verisi yetkisi (görüntüleme ≠ yazma) ---------- */
  /* Sağlık verisi özel nitelikli kişisel veridir; bu yüzden görüntüleme izni
     ile kayıt değiştirme izni ayrı ayrı sorulur:
       görüntüle → yönetim yetkisi ya da yönetici onaylı açık erişim talebi
       ekle / düzenle / sil / dışa aktar → yalnız yönetim yetkisi (salt okunur
       roller, ör. OSGB Müdürü ve Görüntüleyici, hiçbirini yapamaz)
     `listele`, `kaydet`, `sil`, Excel çıktısı ve ekran bu tek kaynağı kullanır. */
  function saglikKapsam() {
    var o = oturum();
    var idler = kapsam();
    var sozluk = {};
    idler.forEach(function (id) { sozluk[id] = true; });
    return { tum: !!o && tumunuGorur(o), idler: idler, sozluk: sozluk };
  }

  function saglikGoruntule() {
    var o = oturum();
    if (!o) { return false; }
    var rol = rolTanimi(o.rol);
    /* K-03: Sistem Yöneticisi sağlık verisi OKUYAMAZ. Bu rol sistem genelini
       yönetir; sağlık verisi özel nitelikli kişisel veri olduğu için yönetim
       yetkisi bu veriye dönüşmez. Rol kapsamı boş olsun olmasın sonuç aynıdır:
       okuma, yazma, silme, dışa aktarma ve erişim talebi kapalıdır. */
    if (rol.sistem === true) { return false; }
    /* B3 (S2): OSGB Müdürü sağlık verisi OKUYAMAZ. Kurum çapında salt okunur
       bir izleme rolüdür; sağlık verisi özel nitelikli kişisel veri olduğu için
       kurum kapsamı okuma hakkına dönüşmez. Ret, yönetim ve onay dallarından
       ÖNCE verilir; böylece yönetici onaylı erişim talebi (saglikYetkiliMi) bu
       rol için hiçbir okuma yolunu açmaz: liste, detay, doğrudan depo ve
       çalışma kitabı aynı kararı kullanır. Genel `saltOkunur` bayrağı tek
       başına ret koşulu DEĞİLDİR: Görüntüleyici de salt okunurdur ve onaylı
       görüntüleme hakkını korur. */
    if (rol.id === 'osgbMuduru') { return false; }
    /* Yönetim rolü tek başına sağlık verisi okuma hakkı vermez: kapsamı boş
       olan (ataması bulunmayan) hesap sağlık verisi göremez. Sağlık verisi
       için işyeri ataması + görüntüleme yetkisi birlikte aranır. */
    if (rol.yonetir) { return kapsam().length > 0; }
    return !!D.saglikYetkiliMi(o.kullaniciId);
  }

  function saglikYazarMi() {
    var o = oturum();
    if (!o) { return false; }
    var rol = rolTanimi(o.rol);
    return !!rol.yonetir && !rol.saltOkunur && rol.id !== 'goruntuleyici';
  }

  function saglikIzin(eylem) {
    var izinler = { goruntule: false, ekle: false, duzenle: false, sil: false, disaAktar: false, karar: false };
    if (!saglikGoruntule()) { return eylem ? false : izinler; }
    izinler.goruntule = true;
    if (saglikYazarMi()) {
      izinler.ekle = true;
      izinler.duzenle = true;
      izinler.sil = true;
      izinler.disaAktar = true;
      izinler.karar = true;
    }
    if (eylem && Object.prototype.hasOwnProperty.call(izinler, eylem)) { return izinler[eylem]; }
    return izinler;
  }

  /* Yetkisiz sağlık erişim denemeleri denetim izine yazılır. Kayıt
     değiştirilmez; yalnızca "kim, hangi işyerinde, neyi denedi" saklanır. */
  function saglikDenetim(ozet, isyeriId) {
    var o = oturum();
    if (!o) { return null; }
    try {
      return D.denetimEkle({
        tur: 'saglik-erisim', islem: 'saglikErisimRed', kullaniciId: o.kullaniciId,
        kullaniciAd: o.adSoyad, isyeriId: isyeriId || '',
        ozet: ozet || 'Sağlık verisi erişimi reddedildi'
      });
    } catch (hata) { return null; }
  }


  /* ---------- Onay kuyruğu ---------- */

  /* Durum sözlüklerinden görünür adı bulur. */
  function durumAdi(sozluk, anahtar) {
    var tanim = sozluk && sozluk[anahtar];
    return (tanim && tanim.ad) ? tanim.ad : String(anahtar || '');
  }

  function ozetUret(ad, args) {
    var etiket = ETIKETLER[ad] || 'Değişiklik';
    /* Toplu personelde ilk argüman işyeri kimliği, ikincisi kayıt listesidir. */
    if (ad === 'personelTopluEkle') {
      return etiket + ' · ' + ((args[1] || []).length) + ' personel';
    }
    if (ad === 'planTopluEkle') {
      var ilkKayit = (args[1] || [])[0] || {};
      return etiket + ' · ' + ((args[1] || []).length) + ' faaliyet' +
        (ilkKayit.yil ? ' · ' + ilkKayit.yil + ' yılı' : '');
    }
    if (ad === 'planTopluSil') {
      var filtre = args[0] || {};
      return etiket + ' · ' + (filtre.yil ? filtre.yil + ' yılı' : 'seçili kayıtlar') +
        (filtre.idler && filtre.idler.length ? ' · ' + filtre.idler.length + ' kayıt' : '');
    }
    /* Tek argümanlı durum eylemlerinde gönderilen kayıt nesnesi yoktur; karar
       veriyor yönetici neyin değişeceğini özet satırından okuyabilir. */
    if (ad === 'planDurumDegistir') {
      return etiket + ' → ' + durumAdi(ISG.PLAN_DURUMLARI, ISG.planDurumNormal
        ? ISG.planDurumNormal(args[1]) : args[1]);
    }
    if (ad === 'tespitDurumDegistir') {
      return etiket + ' → ' + durumAdi(ISG.TESPIT_DURUMLARI, args[1]);
    }
    if (ad === 'dosyaDurumToplu') {
      return etiket + ' → ' + durumAdi(ISG.DOSYA_DURUMLARI, args[1]) + ' (incelenmemiş tüm dosyalar)';
    }
    var ilk = args[0];
    if (Array.isArray(ilk)) { return etiket + ' · ' + ilk.length + ' kayıt'; }
    if (ilk && typeof ilk === 'object') {
      var adi = ilk.adSoyad || ilk.ad || ilk.baslik || ilk.tanim || ilk.kategori || ilk.dosyaAdi || ilk.kod || '';
      return etiket + (adi ? ': ' + adi : '');
    }
    return etiket;
  }

  /* Onay talebinin denetlenebilir gövdesi: modül, kayıt kimliği, işlem türü ve
     eski/yeni değerler talebin içinde saklanır. Yönetici karar verirken kaydın
     talep anındaki hâli ile bugünkü hâlini karşılaştırabilir. */
  function kayitKimligi(args) {
    var ilk = args && args[0];
    if (ilk && typeof ilk === 'object' && !Array.isArray(ilk)) { return String(ilk.id || ''); }
    if (typeof ilk === 'string') { return String(ilk); }
    return '';
  }

  function islemTuru(ad, kayitId) {
    if (/Sil$/.test(ad)) { return 'sil'; }
    return kayitId ? 'guncelle' : 'ekle';
  }

  function kopyala(deger) {
    if (!deger || typeof deger !== 'object') { return null; }
    try { return JSON.parse(JSON.stringify(deger)); } catch (hata) { return null; }
  }

  function talepYaz(ad, args, isyeriId, o, ekstra) {
    var ek = ekstra || {};
    var eksik = ek.yetkiDurumu === 'eksik';
    var isyeri = (D.al().isyerleri || []).filter(function (kayit) { return kayit.id === isyeriId; })[0];
    var kayitId = kayitKimligi(args);
    var tur = islemTuru(ad, kayitId);
    /* Risk ekibi ve acil durum planında args[0] işyeri kimliğidir: eski değer
       işyeri kaydından okunur, böylece yönetici gerçek değişikliği görür. */
    var isyeriListe = ISYERI_KAYIT_EYLEMLERI[ad] || '';
    /* args[0] işyeri kimliği olup tek kayıtla eşleşmeyen toplu eylemlerde kayıt
       aranmaz; aksi hâlde talep, onaylanamaz hâlde kuyrukta kalırdı. */
    var toplu = ISYERI_TOPLU_EYLEMLER[ad] || '';
    if (toplu) { kayitId = ''; tur = toplu; }
    var mevcut = isyeriListe ? isyeriKayitBul(isyeriListe, kayitId || isyeriId) : (kayitId ? kayitBul(kayitId) : null);
    if (isyeriListe) { kayitId = kayitId || isyeriId; tur = mevcut ? 'guncelle' : 'ekle'; }
    var talep = D.talepKaydet({
      kullaniciId: o.kullaniciId,
      kullaniciAd: o.adSoyad,
      kullaniciRol: rolTanimi(o.rol).id,
      rol: rolTanimi(o.rol).ad,
      isyeriId: isyeriId,
      isyeriAd: isyeri ? (isyeri.ad || isyeri.kisaAd || '') : '',
      modul: SAYFA_ESLEME[ad] || 'panel',
      sayfa: SAYFA_ESLEME[ad] || 'panel',
      kayitId: kayitId,
      kayitTur: isyeriListe || toplu ? 'isyeri' : 'kayit',
      islemTuru: tur,
      eskiKayit: mevcut ? kopyala(mevcut) : null,
      yeniKayit: tur === 'sil' ? null : kopyala(args[0]),
      etiket: ETIKETLER[ad] || 'Değişiklik',
      ozet: ozetUret(ad, args) + (eksik ? ' · onay yetkilisi eksik' : ''),
      durum: 'bekliyor',
      yetkiDurumu: eksik ? 'eksik' : '',
      eylem: { ad: ad, args: args }
    });
    D.denetimEkle({
      tur: 'talep', islem: ad, kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad,
      isyeriId: isyeriId, kayitId: kayitId, ozet: 'Onaya gönderildi: ' + (talep.etiket || ad)
    });
    return {
      id: (args[0] && args[0].id) || talep.id, talep: talep, bekliyor: true, yetkiDurumu: eksik ? 'eksik' : ''
    };
  }

  /* Onay yetkilisi eksik işyerlerinin listesi: yönetici paneli bu listeyi
     gösterip atama/sınıf düzeltmesi yapabilir. Yalnızca işyeri modeli açıkken
     anlamlıdır; rol modelinde boş döner. */
  function yetkiliEksikListe() {
    var o = oturum();
    if (!o) { return []; }
    var rol = rolTanimi(o.rol);
    if (!rol.yonetir && !rol.kurumKapsami) { return []; }
    if (onayModeli() !== 'isyeri') { return []; }
    var kapsamIdleri = kapsam();
    return (D.al().isyerleri || []).filter(function (isyeri) {
      return isyeri && kapsamIdleri.indexOf(isyeri.id) >= 0;
    }).map(function (isyeri) {
      var durum = onayDurumu(isyeri.id);
      durum.kurumId = isyeri.kurumId || '';
      return durum;
    }).filter(function (durum) {
      return durum.mod === 'eksik' || durum.mod === 'uzman-yok' ||
        durum.mod === 'tekUzmanSinifEksik';
    });
  }

  /* P0-A Görev 2 / 3.3: GÖREVLENDİRMESİ OLMAYAN İŞYERLERİ (salt okunur rapor).
     Geçiş planının girdisi: veri DEĞİŞTİRMEZ, uydurma görevlendirme üretmez.
     Yönetici paneli ve kabul denetimi bu listeyi okur; her satır "hangi işyeri,
     hangi eşik, neden eksik" sorusunu yanıtlar. Kapsam süzgeci korunur: sınırlı
     yönetici yalnız kendi işyerlerini görür. */
  function gorevlendirmeEksikleri() {
    var o = oturum();
    if (!o) { return []; }
    var rol = rolTanimi(o.rol);
    if (!rol.yonetir && !rol.kurumKapsami) { return []; }
    var idler = kapsam();
    return (D.al().isyerleri || []).filter(function (isyeri) {
      return isyeri && idler.indexOf(isyeri.id) >= 0;
    }).filter(function (isyeri) {
      return !atamaListesi(isyeri).some(function (atama) { return atama.aktif !== false; });
    }).map(function (isyeri) {
      var durum = onayDurumu(isyeri.id);
      return {
        isyeriId: isyeri.id,
        isyeriAd: isyeri.ad || isyeri.kisaAd || '',
        kurumId: isyeri.kurumId || '',
        tehlikeSinifi: isyeri.tehlikeSinifi || '',
        esik: durum.esik,
        mod: durum.mod,
        uzmanSayisi: durum.uzmanSayisi
      };
    });
  }

  /* Yarım kalan karar kilidi kuyruğu sonsuza dek tutamasın: sekme kapanır ya da
     cihaz donarsa "uygulaniyor"da kalan talep ne onaylanabilir ne reddedilebilir;
     5 dakikadan eski kilit kendiliğinden çözülmüş sayılır. */
  function bayatKilCoz() {
    var simdi = Date.now();
    (D.al().talepler || []).forEach(function (talep) {
      if (talep.durum !== 'uygulaniyor') { return; }
      var zaman = Date.parse(talep.durumTarihi || '');
      if (isNaN(zaman) || simdi - zaman > 5 * 60 * 1000) { D.talepDurum(talep.id, 'bekliyor'); }
    });
  }

  /* Görünür talepler:
       - yönetici → tüm kuyruk (karar verebilir)
       - OSGB müdürü (salt okunur kurum denetçisi) → kurumundaki tüm talepler
       - diğerleri → kendi talepleri + onay yetkilisi olduğu talepler
     Karar hakkı ayrıca `onayYetkisi()` ile son kapıda sınanır. */
  function talepler(hepsi) {
    var o = oturum();
    if (!o) { return []; }
    bayatKilCoz();
    var liste = D.al().talepler || [];
    var rol = rolTanimi(o.rol);
    if (rol.kurumKapsami && !rol.onaylar) {
      var kurumIdleri = kapsam();
      return liste.filter(function (talep) {
        return kurumIdleri.indexOf(talep.isyeriId) > -1;
      });
    }
    if (!rol.onaylar) {
      return liste.filter(function (talep) {
        if (talep.kullaniciId === o.kullaniciId) { return true; }
        return onayYetkisi(talep);
      });
    }
    /* 2.30.0: yönetici kuyruğu da veri kapsamıyla sınırlıdır. Sınırlı yönetici
       başka OSGB/işyerinin talebini listede görmez (onay yetkisi de yoktur);
       sistem geneli yetkili tüm kuyruğu görür. */
    var kararKapsami = kapsam();
    var gorunur = tumunuGorur(o, rol) ? liste : liste.filter(function (talep) {
      return kararKapsami.some(function (id) { return kullaniciIdEsit(id, talep.isyeriId); });
    });
    if (hepsi) { return gorunur.slice(); }
    return gorunur.filter(function (talep) { return talep.durum === 'bekliyor'; });
  }

  function bekleyenSayisi() {
    var o = oturum();
    if (!o) { return 0; }
    return talepler().filter(function (talep) { return talep.durum === 'bekliyor'; }).length;
  }

  /* Talebin kaydettiği eylemi yönetici kararından sonra asil depo üzerinden
     çalıştırır. Eylem bulunamazsa ya da hata verirse onay tamamlanmaz; böylece
     "onaylandı" görünen ama veriye yazmamış talep kalmaz. */
  function talepUygula(talep) {
    if (!talep || !talep.eylem || !talep.eylem.ad) {
      throw new Error('Talebin uygulanacak eylemi bulunamadı; talep uygulanmadı.');
    }
    var asil = orijinal[talep.eylem.ad] || D[talep.eylem.ad];
    if (typeof asil !== 'function') {
      throw new Error('Talebin eylemi depoda tanımlı değil: ' + talep.eylem.ad);
    }
    var sonuc = asil.apply(D, talep.eylem.args || []);
    return (sonuc && typeof sonuc === 'object') ? kopyala(sonuc) : true;
  }

  /* Eski/yeni kayıt karşılaştırması. Depodaki kayitEsit() anahtar sırasını ve
     eşitleme damgasını yok sayar; düz JSON.stringify, buluta gidip gelen ya da
     başka bir yazımla damgası tazedelenen kaydı "değişmiş" sayar ve talep
     hiçbir cihazda onaylanamaz hâle gelirdi. Eski depo sürümlerine karşı
     fallback olarak metin karşılaştırması korunur. */
  function kayitDegisti(guncel, eskiKayit) {
    if (typeof D.kayitEsit === 'function') { return !D.kayitEsit(guncel, eskiKayit); }
    return JSON.stringify(guncel) !== JSON.stringify(eskiKayit);
  }

  /* Kayıt sürüm denetimi: talep oluşturulduktan sonra kayıt başka bir kullanıcı
     tarafından değiştirildiyse kullanıcı UYARILIR ama onay ENGELLENMEZ — onaylanan
     istek her hâlükârda uygulanır (talep sahibi kimin değerinin geçerli olduğunu
     kendisi karar verir). Uyarı hem karar notuna hem denetim kaydına işlenir;
     böylece üzerine yazılan değişiklik sonradan izlenebilir. Eylemin kendisi hata
     verirse (kayıt bulunamazsa vb.) onay tamamlanmaz; bu durumda depo katmanı
     'Kayıt bulunamadı' gibi kendi hatasını verir. */
  function surumDenetle(talep) {
    if (!talep) { return ''; }
    var ad = (talep.eylem && talep.eylem.ad) || '';
    var DEGISTI = 'Kayıt talep oluşturulduktan sonra değişmiş; onay yine de uygulandı ve talepteki değerler ' +
      'yazıldı. Kaydı açılan ekrandan kontrol edin.';
    if (ISYERI_TOPLU_EYLEMLER[ad]) {
      /* Tek hedef kaydı olmayan toplu eylem: yalnızca işyeri denetlenir. */
      return isyeriVar(talep.isyeriId) ? '' : 'İşyeri artık bulunmuyor; uygulama adımı kayıt bulamayabilir.';
    }
    var isyeriListe = ISYERI_KAYIT_EYLEMLERI[ad] || '';
    if (isyeriListe) {
      if (ISYERI_YERINDE_EYLEMLER[ad]) { return ''; }
      var guncelIsyeri = isyeriKayitBul(isyeriListe, talep.kayitId);
      if (talep.islemTuru === 'ekle') {
        return guncelIsyeri ? 'Kayıt bu arada oluşturulmuş; onaylanan istek onun üzerine yazılacak.' : '';
      }
      if (!guncelIsyeri) { return 'Kayıt artık bulunmuyor; uygulama adımı hiçbir şey yazmayabilir.'; }
      if (!talep.eskiKayit) { return ''; }
      return kayitDegisti(guncelIsyeri, talep.eskiKayit) ? DEGISTI : '';
    }
    if (!talep.kayitId) { return ''; }
    var guncel = kayitBul(talep.kayitId);
    if (talep.islemTuru === 'ekle') {
      return guncel ? 'Aynı kayıt bu arada oluşturulmuş; onaylanan istek ikinci bir kayıt olarak eklenebilir.' : '';
    }
    if (!guncel) { return 'Kayıt artık bulunmuyor; uygulama adımı hiçbir şey yazmayabilir.'; }
    if (!talep.eskiKayit) { return ''; }
    return kayitDegisti(guncel, talep.eskiKayit) ? DEGISTI : '';
  }

  function talepOnayla(id, not) {
    var o = oturum();
    if (!o) { throw new Error('Talepleri onaylama yetkiniz yok.'); }
    bayatKilCoz();
    var talep = D.talepBul(id);
    if (!talep) { throw new Error('Talep bulunamadı.'); }
    /* Kullanıcı kendi talebini onaylayamaz (yönetici olsa bile). Kontrol,
       onay yetkisi süzgecinden önce yapılır ki hata mesajı nedeni açıkça söylesin. */
    if (talep.kullaniciId && kullaniciIdEsit(talep.kullaniciId, o.kullaniciId)) {
      throw new Error('Kendi oluşturduğunuz talebi onaylayamazsınız; başka bir onay yetkilisi karar vermeli.');
    }
    if (!onayYetkisi(talep)) { throw new Error('Talepleri onaylama yetkiniz yok.'); }
    if (talep.durum !== 'bekliyor') { throw new Error('Bu talep zaten karara bağlanmış.'); }
    var uyari = surumDenetle(talep);
    /* Aynı talebin iki kez uygulanmasını engelleyen kilit. Uygulama hata verirse
       talep yeniden "bekliyor" durumuna döner; yarım kalan kayıt onaylanmış sayılmaz. */
    D.talepDurum(id, 'uygulaniyor');
    try {
      talepUygula(talep);
    } catch (hata) {
      D.talepDurum(id, 'bekliyor');
      throw hata;
    }
    /* Uyarı karar notuna işlenir: üzerine yazılan kayıtta "kimin değeri ezildi"
       sonradan okunabilsin. */
    var kararNotu = [not || '', uyari ? 'UYARI: ' + uyari : ''].filter(function (parca) { return parca; }).join(' — ');
    var sonuc = D.talepKarar(id, 'onaylandi', o.adSoyad, kararNotu, o.kullaniciId);
    D.denetimEkle({
      tur: 'onay', islem: 'talepOnayla', kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad,
      isyeriId: talep.isyeriId, kayitId: talep.kayitId || '',
      ozet: 'Onaylandı: ' + (talep.etiket || '') + ' · ' + (talep.ozet || '') +
        (uyari ? ' · UYARI: ' + uyari : '')
    });
    if (sonuc && typeof sonuc === 'object') { sonuc.uyari = uyari; }
    return sonuc;
  }

  function talepReddet(id, not) {
    var o = oturum();
    if (!o) { throw new Error('Talepleri reddetme yetkiniz yok.'); }
    bayatKilCoz();
    var talep = D.talepBul(id);
    if (!talep) { throw new Error('Talep bulunamadı.'); }
    /* Kendi talebini geri çekmek serbesttir; başkasının talebini reddetmek
       onay yetkisi ister. */
    var kendiTalebi = !!talep.kullaniciId && kullaniciIdEsit(talep.kullaniciId, o.kullaniciId);
    if (!kendiTalebi && !onayYetkisi(talep)) { throw new Error('Talepleri reddetme yetkiniz yok.'); }
    if (talep.durum !== 'bekliyor') { throw new Error('Bu talep zaten karara bağlanmış.'); }
    var sonuc = D.talepKarar(id, 'reddedildi', o.adSoyad, not, o.kullaniciId);
    D.denetimEkle({
      tur: 'ret', islem: 'talepReddet', kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad,
      isyeriId: talep.isyeriId, kayitId: talep.kayitId || '',
      ozet: 'Reddedildi: ' + (talep.etiket || '') + ' · ' + (talep.ozet || '')
    });
    return sonuc;
  }

  function denetimListe() {
    var o = oturum();
    if (!o) { return []; }
    var kayitlar = D.al().denetim || [];
    if (!rolTanimi(o.rol).yonetir) {
      return kayitlar.filter(function (kayit) { return kayit.kullaniciId === o.kullaniciId; });
    }
    var y = yonetimKapsami();
    if (y.tum) { return kayitlar.slice(); }
    /* Sınırlı yönetici denetim izinin tamamını okumaz: kendi işlemleri ve
       yönetim kapsamındaki işyeri/kullanıcı kayıtları. */
    var kullaniciIdleri = {};
    (D.al().kullanicilar || []).forEach(function (kisi) {
      if (kullaniciYonetimKapsaminda(kisi)) { kullaniciIdleri[kisi.id] = true; }
    });
    return kayitlar.filter(function (kayit) {
      if (!kayit) { return false; }
      if (kayit.kullaniciId === o.kullaniciId) { return true; }
      if (kayit.isyeriId && y.isyerleri.indexOf(kayit.isyeriId) >= 0) { return true; }
      return !!kullaniciIdleri[kayit.kullaniciId];
    });
  }

  /* ---------- Koruma kurulumu ---------- */

  var orijinal = {};

  /* Kullanıcı yönetimi işlemlerinde etkilenen kayıt denetim özetine işlenir;
     böylece kimin kimi eklediği/güncellediği/sildiği sonradan incelenebilir. */
  function hedefKullanici(ad, args) {
    if (ad !== 'kullaniciKaydet' && ad !== 'kullaniciSil') { return null; }
    var ilk = args[0];
    if (!ilk) { return null; }
    if (typeof ilk !== 'object') { ilk = { id: String(ilk) }; }
    var arama = String(ilk.id || ilk.eposta || '');
    if (arama) {
      var kullanicilar = (D.al().kullanicilar || []);
      for (var i = 0; i < kullanicilar.length; i += 1) {
        if (String(kullanicilar[i].id) === arama || String(kullanicilar[i].eposta) === arama) {
          return kullanicilar[i];
        }
      }
    }
    return ilk.adSoyad || ilk.eposta ? ilk : null;
  }

  function denetimYaz(ad, args, o, hedef) {
    var etiket = ETIKETLER[ad] || ad;
    var kayit = {
      tur: 'yazma', islem: ad, kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad,
      isyeriId: hedefIsyeri(ad, args), ozet: etiket + ' kaydedildi'
    };
    if (hedef) {
      kayit.hedefKullanici = hedef.id || '';
      kayit.hedefAd = hedef.adSoyad || '';
      kayit.hedefEposta = hedef.eposta || '';
      kayit.ozet = etiket + ': ' + (hedef.adSoyad || '-') + ' (' + (hedef.eposta || '-') + ')';
    }
    D.denetimEkle(kayit);
  }

  /* B3 (2.29.0): `korunmasiz` kaldırıldı.
     Eski sürümde `ISG.yetki.korunmasiz('sifreGuncelle')` sarmalayıcıyı atlayıp
     düz metin şifre yazan alt seviye mutatöre doğrudan erişim veriyordu; tarayıcı
     konsolundan tek satırla yönetici hesabı devralınabiliyordu. Üretimde hiçbir
     genel API oturum/kapsam denetimini atlayarak depo yazma fonksiyonu döndürmez.
     Oturumsuz meşru tek yol yerel ilk kurulumdur (`depo.ilkSifreBelirle`); o da
     bulut yapılandırılmış kurulumlarda kendini reddeder (bkz. depo.js).
     Bu bir güvenlik SINIRI DEĞİLDİR: paylaşılan Supabase kaydı anon anahtarıyla
     hâlâ yazılabilir; gerçek sınır R4 Auth + RLS'tir (bkz. README). */

  /* ---------- Yönetim yazmalarının kapsam denetimi ----------
     Her yönetim eyleminin hedefi ayrı okunur; denetim depo yazımından ÖNCE
     çalışır, böylece yetkisiz istek veriye hiç dokunmaz. Kurallar:
       · Yönetici hesabı → atandığı işyerleri + o işyerlerinin kurumları
       · Kurum açma/silme, onay modeli ve tüm veriyi sıfırlama → sistem geneli
       · "Tüm işyerleri" yetkisi ve yönetim rolü dağıtımı → sistem geneli
       · Hiçbir hesap kendi rolünü/kapsamını yükseltemez
       · Son yönetici silinemez/pasife alınamaz (sistem kilitlenmez) */
  var YONETIM_YOK = 'Bu işlem yalnızca yöneticilere açıktır.';
  var GLOBAL_YETKI_YOK = 'Kurum oluşturma ve silme yalnızca sistem geneli yetkili yöneticiye açıktır.';

  function yonetimReddi(mesaj) {
    var hata = new Error(mesaj);
    hata.yetkiReddi = true;
    return hata;
  }

  /* Son yönetim hesabı mı? Sistemde tek bir aktif yönetim yetkili hesap
     kaldıysa silme/pasife alma sistemi kilitler; işlem reddedilir. */
  function sonYoneticiMi(kullanici) {
    if (!kullanici || kullanici.aktif === false) { return false; }
    if (!rolTanimi(kullanici.rol).yonetir) { return false; }
    var yoneticiler = (D.al().kullanicilar || []).filter(function (kisi) {
      return kisi && kisi.aktif !== false && rolTanimi(kisi.rol).yonetir;
    });
    if (yoneticiler.length !== 1) { return false; }
    return yoneticiler[0].id === kullanici.id;
  }

  /* ---------- Son SİSTEM yöneticisi koruması (2.29.0 / Aşama 3.1) ----------
     `sonYoneticiMi` yalnızca "hiç yönetim hesabı kalmasın" kilidini korur.
     Sistem geneli yetki (Sistem Yöneticisi ya da açık "Tüm işyerleri") tek bir
     hesapta kaldıysa, o hesabın silinmesi/pasife alınması/rolünün düşürülmesi
     sistemi kilitlemez ama SİSTEM YETKİSİZ bırakır: kurum açma, "tüm işyerleri"
     verme ve onay modeli değiştirme artık hiçbir hesapta olamaz. Bu yüzden son
     sistem geneli hesabı ayrıca korunur. */
  function sistemGeneliMi(kullanici) {
    if (!kullanici || kullanici.aktif === false) { return false; }
    var rol = rolTanimi(kullanici.rol);
    if (!rol.yonetir) { return false; }
    if (rol.sistem === true) { return true; }
    return kullanici.tumIsyerleri === true;
  }

  function sonSistemYoneticisiMi(kullanici) {
    if (!sistemGeneliMi(kullanici)) { return false; }
    var id = String(kullanici.id || '');
    return !(D.al().kullanicilar || []).some(function (kisi) {
      return kisi && String(kisi.id) !== id && sistemGeneliMi(kisi);
    });
  }

  function isyeriYazmaDenetle(girdi) {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    girdi = girdi || {};
    var id = String(girdi.id || '');
    if (id) {
      if (!isyeriVar(id)) { throw yonetimReddi('İşyeri bulunamadı.'); }
      if (!yonetimIsyeriVar(id)) { throw yonetimReddi('Bu işyeri yönetim kapsamınızda değil.'); }
    }
    var kurumId = String(girdi.kurumId || '');
    if (kurumId && !yonetimKurumVar(kurumId)) {
      throw yonetimReddi('Bu kurum yönetim kapsamınızda değil.');
    }
    if (!id && !kurumId && !y.tum) {
      throw yonetimReddi('Yeni işyeri yalnızca yetkili olduğunuz bir kuruma bağlı olarak açılabilir.');
    }
    /* A′ (2.28.0): uzman görevlendirmesi ve onay yetkilisi yalnızca kurum içinde
       ve gerçek hesaplarla yapılabilir. Görevlendirme hesabın ROLÜNÜ ya da veri
       erişimini değiştirmez; burada yalnız kayıt tutarlılığı denetlenir.
       Tanınmayan (silinmiş) hesap kimliği REDDEDİLMEZ: depo katmanı onu
       "geçersiz atama" olarak korur ve arayüz uyarı gösterir. Reddetmek, geçersiz
       atama taşıyan işyerinin bir daha kaydedilememesine (kilitlenmeye) yol
       açardı. Kurumu bilinen ve farklı olan hesap ise yazılmaz. */
    var kurumSinir = kurumId || String((id ? ((D.al().isyerleri || [])
      .filter(function (kayit) { return kayit.id === id; })[0] || {}).kurumId : '') || '');
    (Array.isArray(girdi.uzmanGorevlendirmeleri) ? girdi.uzmanGorevlendirmeleri : [])
      .forEach(function (atama) {
        var kullaniciId = String((atama && atama.kullaniciId) || '');
        if (!kullaniciId) { return; }
        var hesap = D.kullaniciBul(kullaniciId);
        if (!hesap) { return; }
        var hesapKurum = String(hesap.kurumId || '');
        if (kurumSinir && hesapKurum && hesapKurum !== kurumSinir) {
          throw yonetimReddi('Görevlendirilen kullanıcı farklı bir kurumda kayıtlı.');
        }
      });
    var onayYetkilisiId = String(girdi.onayYetkilisiId || '');
    if (onayYetkilisiId) {
      var onayHesabi = D.kullaniciBul(onayYetkilisiId);
      var onayKurum = String((onayHesabi && onayHesabi.kurumId) || '');
      if (onayHesabi && kurumSinir && onayKurum && onayKurum !== kurumSinir) {
        throw yonetimReddi('Onay yetkilisi farklı bir kurumda kayıtlı.');
      }
    }
  }

  function isyeriSilDenetle(id) {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    if (!id || !isyeriVar(String(id))) { return; }
    if (!yonetimIsyeriVar(String(id))) { throw yonetimReddi('Bu işyeri yönetim kapsamınızda değil.'); }
  }

  function kurumYazmaDenetle() {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    if (!y.tum) { throw yonetimReddi(GLOBAL_YETKI_YOK); }
  }

  function sifirlaDenetle() {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    if (!y.tum) { throw yonetimReddi('Tüm verileri silme yalnızca sistem geneli yetkili yöneticiye açıktır.'); }
  }

  /* R1 (2.28.0): tam veri içe aktarma bütün veri kümesini yerinde değiştirir.
     Kural: içe aktarılan dosya, aktaranın yönetim kapsamı DIŞINDA tek bir işyeri
     ya da kurum bile içeriyorsa işlem reddedilir. Böylece sınırlı yönetici
     başka kurumun verisini yedekle ezemez; sistem geneli yetkili sınırsızdır.
     İki meşru istisna korunur:
       · Sistem geneli yetkili (tum) → sınırsız.
       · Henüz işyeri ataması olmayan kurulum yöneticisi → kapsamı boş olduğu için
         karşılaştırma anlamsızdır ve yeni cihazda yedek geri yükleme (olağan
         felaket kurtarma yolu) kapanmamalıdır. Bu hesap zaten hiçbir veri
         ekranında kayıt göremez; riski ayrıca raporlanır. */
  function iceAktarDenetle(args) {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    if (y.tum || y.isyerleri.length === 0) { return; }
    var metin = args && typeof args[0] === 'string' ? args[0] : '';
    if (!metin) { return; }
    var veri = null;
    try { veri = JSON.parse(metin); } catch (hata) { veri = null; }
    if (!veri || typeof veri !== 'object') { return; }
    var disarida = [];
    var izinliKurumlar = {};
    (y.kurumlar || []).forEach(function (kurumId) { izinliKurumlar[kurumId] = true; });
    (Array.isArray(veri.isyerleri) ? veri.isyerleri : []).forEach(function (isyeri) {
      if (isyeri && isyeri.id && y.isyerleri.indexOf(isyeri.id) < 0) {
        disarida.push(String(isyeri.ad || isyeri.id));
      }
    });
    (Array.isArray(veri.kurumlar) ? veri.kurumlar : []).forEach(function (kurum) {
      if (kurum && kurum.id && !izinliKurumlar[kurum.id]) {
        disarida.push(String(kurum.ad || kurum.id));
      }
    });
    if (disarida.length) {
      throw yonetimReddi('Bu yedek yönetim kapsamınız dışındaki kayıtları içeriyor (' +
        disarida.slice(0, 3).join(', ') + (disarida.length > 3 ? '…' : '') +
        '). Tüm veriyi içe aktarma yalnızca sistem geneli yetkili yöneticiye açıktır.');
    }
  }

  /* Sistem geneli yönetim yetkisi (tüm kurum/işyerleri). Depo katmanındaki
     tam veri değiştiren işlemler bu tek soruyu kullanır. */
  function sistemGeneli() {
    var o = oturum();
    if (!o) { return false; }
    return yonetimKapsami().tum === true;
  }

  function ayarYazmaDenetle(alanlar) {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    if (y.tum) { return; }
    /* Kurum adı ve onay modeli sistem geneli karardır: sınırlı yönetici
       değiştiremez. Diğer ayar anahtarları serbesttir. */
    var KILITLI = { kurum: true, onayModeli: true };
    var kilitli = Object.keys(alanlar || {}).filter(function (anahtar) { return KILITLI[anahtar]; });
    if (kilitli.length) {
      throw yonetimReddi('Kurum adı ve onay modeli yalnızca sistem geneli yetkili yönetici tarafından değiştirilebilir.');
    }
  }

  function kullaniciYazmaDenetle(girdi) {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    girdi = girdi || {};
    var mevcut = null;
    if (girdi.id) {
      mevcut = D.kullaniciBul(String(girdi.id)) ||
        D.kullaniciEpostaBul(String(girdi.eposta || ''));
    }
    if (girdi.id && !mevcut) { throw yonetimReddi('Kullanıcı bulunamadı.'); }
    var rolYeni = rolCoz(girdi.rol !== undefined ? girdi.rol : (mevcut && mevcut.rol));
    var isyerleri = Array.isArray(girdi.isyerleri) ? girdi.isyerleri.slice()
      : ((mevcut && mevcut.isyerleri) || []);
    var tumu = girdi.tumIsyerleri === undefined ? !!(mevcut && mevcut.tumIsyerleri)
      : girdi.tumIsyerleri === true;
    var pasif = !!(mevcut && girdi.aktif === false);

    /* Son yönetici koruması kapsamdan bağımsızdır: sistem kilitlenmesin. */
    if (pasif && sonYoneticiMi(mevcut)) {
      throw yonetimReddi('Son yönetici hesabı pasife alınamaz; önce yeni bir yönetici atayın.');
    }
    /* 2.29.0: son SİSTEM yetkili hesabı da korunur (sistem yetkisiz kalmasın). */
    if (pasif && sonSistemYoneticisiMi(mevcut)) {
      throw yonetimReddi('Son sistem yöneticisi hesabı pasife alınamaz; önce yeni bir sistem yöneticisi atayın.');
    }
    /* Rol düşürmesi de kilitleme üretir: hesap açık kalsa bile sistem yönetimsiz
       kalırsa hiçbir yönetim işlemi yapılamaz. */
    if (mevcut && rolTanimi(rolYeni).yonetir !== true && sonYoneticiMi(mevcut)) {
      throw yonetimReddi('Son yönetici hesabının rolü düşürülemez; önce yeni bir yönetici atayın.');
    }
    /* 2.29.0: sistem geneli yetki de tek hesapta kalıyorsa düşürülemez. */
    if (mevcut && sonSistemYoneticisiMi(mevcut) &&
      !(rolTanimi(rolYeni).sistem === true || (rolTanimi(rolYeni).yonetir && tumu))) {
      throw yonetimReddi('Son sistem yöneticisinin rolü/yetkisi düşürülemez; ' +
        'önce yeni bir sistem yöneticisi atayın.');
    }
    if (y.tum) { return; }

    if (tumu) {
      throw yonetimReddi('"Tüm işyerleri" yetkisini yalnızca sistem geneli yetkili yönetici verebilir.');
    }
    var kendiHesabi = !!(mevcut && mevcut.id === y.kullaniciId);
    if (kendiHesabi && rolYeni !== y.rolId) {
      throw yonetimReddi('Kendi rolünüzü değiştiremezsiniz; yönetim rolü ataması sistem yöneticisine aittir.');
    }
    if (rolTanimi(rolYeni).sistem === true) {
      throw yonetimReddi('Sistem Yöneticisi rolü yalnızca sistem geneli yetkili yönetici tarafından atanabilir.');
    }
    /* Atamasız yönetici kendi kapsamını alabilir (sistem kendini kilitlemesin);
       başka hesaba atama yapamaz. */
    var bootstrap = !!(kendiHesabi && y.isyerleri.length === 0);
    if (rolTanimi(rolYeni).yonetir && !bootstrap && !isyerleri.length && !pasif) {
      throw yonetimReddi('Yönetici rolü için en az bir işyeri ataması zorunludur.');
    }
    if (mevcut && !bootstrap && !kullaniciYonetimKapsaminda(mevcut)) {
      throw yonetimReddi('Bu kullanıcı yönetim kapsamınızda değil.');
    }
    if (!bootstrap) {
      isyerleri.forEach(function (isyeriId) {
        if (!yonetimIsyeriVar(String(isyeriId))) {
          throw yonetimReddi('Atanan işyeri yönetim kapsamınızda değil.');
        }
      });
    }
    var kurumId = String(girdi.kurumId !== undefined ? girdi.kurumId : ((mevcut && mevcut.kurumId) || ''));
    if (kurumId && !yonetimKurumVar(kurumId)) {
      throw yonetimReddi('Bu kurum yönetim kapsamınızda değil.');
    }
  }

  function kullaniciSilDenetle(id) {
    var y = yonetimKapsami();
    if (!y.yonetir) { throw yonetimReddi(YONETIM_YOK); }
    var hedef = D.kullaniciBul(String(id || ''));
    if (!hedef) { return; }
    if (sonYoneticiMi(hedef)) {
      throw yonetimReddi('Son yönetici hesabı silinemez; önce yeni bir yönetici atayın.');
    }
    /* 2.29.0: son sistem yetkili hesabı silinemez (sistem yetkisiz kalmasın). */
    if (sonSistemYoneticisiMi(hedef)) {
      throw yonetimReddi('Son sistem yöneticisi hesabı silinemez; önce yeni bir sistem yöneticisi atayın.');
    }
    if (y.tum) { return; }
    if (!kullaniciYonetimKapsaminda(hedef)) {
      throw yonetimReddi('Bu kullanıcı yönetim kapsamınızda değil.');
    }
    if (rolTanimi(hedef.rol).yonetir) {
      throw yonetimReddi('Yönetici hesaplarını yalnızca sistem geneli yetkili yönetici silebilir.');
    }
  }

  var ADMIN_KORUMA = ['isyeriKaydet', 'isyeriSil', 'kullaniciKaydet', 'kullaniciSil',
    'ayarKaydet', 'sifirla', 'iceAktar', 'kurumKaydet', 'kurumSil'];

  var ADMIN_DENETIM = {
    isyeriKaydet: function (args) { isyeriYazmaDenetle(args[0]); },
    isyeriSil: function (args) { isyeriSilDenetle(args[0]); },
    kullaniciKaydet: function (args) { kullaniciYazmaDenetle(args[0]); },
    kullaniciSil: function (args) { kullaniciSilDenetle(args[0]); },
    kurumKaydet: kurumYazmaDenetle,
    kurumSil: kurumYazmaDenetle,
    ayarKaydet: function (args) { ayarYazmaDenetle(args[0]); },
    sifirla: sifirlaDenetle,
    iceAktar: iceAktarDenetle
  };

  ADMIN_KORUMA.forEach(function (ad) {
    var asil = D[ad];
    if (typeof asil !== 'function') { return; }
    orijinal[ad] = asil;
    D[ad] = function () {
      var args = Array.prototype.slice.call(arguments);
      var o = oturum();
      if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
      if (!rolTanimi(o.rol).yonetir) { throw new Error(YONETIM_YOK); }
      /* Kapsam denetimi yazmadan ÖNCE: yetkisiz istek veriye hiç dokunmaz. */
      var denetim = ADMIN_DENETIM[ad];
      if (typeof denetim === 'function') { denetim(args); }
      var hedef = hedefKullanici(ad, args);
      var sonuc = asil.apply(D, args);
      denetimYaz(ad, args, o, hedef || hedefKullanici(ad, args));
      return sonuc;
    };
  });

  /* ---------- Şifre değiştirme sınırı (2.27.0) ----------
     `sifreGuncelle` alt seviye bir mutatördür ve şifreyi düz metin olarak yazar;
     bu yüzden arayüz dışından çağrılabilir olması hesap devralmaya açıktı.
     Kural:
       · Oturum yoksa çağrı reddedilir (istek veriye dokunmaz).
       · Oturum sahibi yalnızca KENDİ şifresini değiştirebilir.
       · Başka hesabın şifresini yalnızca sistem geneli yetkili yönetici
         (destek amacıyla) değiştirebilir; sınırlı yönetici kapsam dışı hesaba
         dokunamaz.
     B3 (2.29.0): eskiden şifre sıfırlama akışı `yetki.korunmasiz('sifreGuncelle')`
     ile bu sarmalayıcıyı atlıyordu. O kaçış yolu kaldırıldı; oturumsuz şifre
     yazma yolu yoktur. İstemcide üretilen sıfırlama kodu güvenilir bir sınır
     olmadığı için şifre sıfırlama özelliği kapatıldı (bkz. giris.js). */
  (function () {
    var ad = 'sifreGuncelle';
    var asil = D[ad];
    if (typeof asil !== 'function') { return; }
    orijinal[ad] = asil;
    D[ad] = function (eposta, yeniSifre) {
      var o = oturum();
      if (!o) {
        throw new Error('Şifre değiştirmek için oturum gerekir. Şifrenizi unuttuysanız ' +
          'giriş ekranındaki şifre sıfırlama akışını kullanın.');
      }
      var hedef = D.kullaniciEpostaBul(eposta);
      if (!hedef) { return null; }
      if (String(hedef.id) !== String(o.kullaniciId)) {
        var y = yonetimKapsami();
        if (!y.yonetir || !y.tum) {
          throw yonetimReddi('Başka hesabın şifresini yalnızca sistem geneli yetkili ' +
            'yönetici değiştirebilir.');
        }
      }
      var sonuc = asil.apply(D, arguments);
      denetimYaz(ad, arguments, o, hedef);
      return sonuc;
    };
  })();

  YAZMA_ISLEMLERI.forEach(function (ad) {
    var asil = D[ad];
    if (typeof asil !== 'function') { return; }
    orijinal[ad] = asil;
    D[ad] = function () {
      var args = Array.prototype.slice.call(arguments);
      var o = oturum();
      if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
      var rol = rolTanimi(o.rol);
      if (rol.dogrudanYazar) {
        /* Doğrudan yazan rol (Yönetici, Sistem Yöneticisi) de atama sınırının
           dışına yazamaz: hedef işyeri çözülebiliyorsa kapsam yeniden sınanır.
           Böylece kayıt kimliği/işyeri kimliği bilinerek yapılan doğrudan
           yazma denemesi kapsam dışında reddedilir. */
        var hedefKapsam = hedefIsyeri(ad, args);
        if (hedefKapsam && !tumunuGorur(o, rol) && kapsam().indexOf(hedefKapsam) < 0) {
          throw new Error('Bu işyeri yetki kapsamınızda değil.');
        }
        var sonuc = asil.apply(D, args);
        denetimYaz(ad, args, o);
        return sonuc;
      }
      if (rol.id !== 'yetkili') {
        throw new Error(rol.id === 'goruntuleyici'
          ? 'Görüntüleyici hesabıyla kayıt değiştirilemez.'
          : 'Salt okunur hesap kayıt değiştiremez.');
      }
      var isyeriId = hedefIsyeri(ad, args);
      if (!isyeriId) {
        throw new Error('Kaydın işyeri belirlenemedi, işlem onaya gönderilemedi.');
      }
      /* Yazma yolu tek karar noktasından geçer: tek uzmanlı işyerinde kayıt
         doğrudan yazılır, çok uzmanlı işyerinde onaya gider, uygun sınıfta
         onay yetkilisi yoksa talep "yetkili eksik" durumunda bekler. */
      var mod = yazmaModu(isyeriId);
      if (mod === 'red') { throw new Error('Bu işyerinde kayıt değiştirme yetkiniz yok.'); }
      if (mod === 'kapsam-disi') { throw new Error('Bu işyeri yetki kapsamınızda değil.'); }
      if (mod === 'dogrudan') {
        var yazilan = asil.apply(D, args);
        denetimYaz(ad, args, o);
        return yazilan;
      }
      return talepYaz(ad, args, isyeriId, o, mod === 'eksik' ? { yetkiDurumu: 'eksik' } : null);
    };
  });


  /* ---------- Sağlık verileri erişim kontrolü ---------- */
  /* Yalnızca yönetici ve işyeri hekimi/yetkili (işyeri kapsamında) sağlık kayıtlarını
     oluşturabilir/silerebilir. Görüntüleyici erişemez. */
  var SAGLIK_ISLEMLERI = ['saglikTakipKaydet', 'saglikTakipSil'];
  SAGLIK_ISLEMLERI.forEach(function (ad) {
    var asil = D[ad];
    if (typeof asil !== 'function') { return; }
    orijinal[ad] = asil;
    D[ad] = function () {
      var args = Array.prototype.slice.call(arguments);
      var o = oturum();
      if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
      var rol = rolTanimi(o.rol);
      if (!rol.yonetir && rol.id !== 'yetkili') {
        saglikDenetim('Sağlık kaydı yazma denemesi reddedildi (' + ad + ')', '');
        throw new Error('Sağlık kayıtlarına yalnızca yönetici ve işyeri hekimi/yetkili erişebilir.');
      }
      /* K-03: Sistem Yöneticisi sağlık kaydı yazamaz/silemez. Kapı burada,
         `hedefIsyeri` hesaplanmadan önce kapanır: engellenen istek kasaya hiç
         dokunmaz ve kayıt kimliği çözülmez. */
      if (rol.sistem === true) {
        saglikDenetim('Sistem yöneticisi sağlık kaydı işlemi reddedildi (' + ad + ')', '');
        throw new Error('Sistem yöneticisi sağlık verilerini değiştiremez.');
      }
      /* Hedef işyeri: yeni kayıtta kaydın işyeri, silmede silinecek kaydın
         işyeri. Kapsam dışı işyerine yazma/silme sessizce yapılmaz. */
      var hedefIsyeri = '';
      if (ad === 'saglikTakipSil') {
        /* Kapsam kararı HAM kayıttan verilir: okuma kapısı kapsam dışı kaydı
           null döndürdüğü için sarmalayıcı sürüm kullanılırsa silme işlemi
           kapsam denetimini atlayabilirdi. */
        var hamBul = orijinal.saglikTakipBul || D.saglikTakipBul;
        var mevcutKayit = typeof hamBul === 'function'
          ? hamBul.call(D, String(args[0] || '')) : null;
        hedefIsyeri = mevcutKayit ? (mevcutKayit.isyeriId || '') : '';
      } else {
        hedefIsyeri = (args && args[0] && args[0].isyeriId) || '';
      }
      if (rol.id === 'yetkili') {
        if (!hedefIsyeri) { throw new Error('İşyeri belirlenemedi.'); }
        var kapsamdaMi = (o.isyerleri || []).some(function (id) { return kullaniciIdEsit(id, hedefIsyeri); });
        if (!kapsamdaMi) { throw new Error('Bu işyeri yetki kapsamınızda değil.'); }
      }
      if (hedefIsyeri && !tumunuGorur(o, rol) && kapsam().indexOf(hedefIsyeri) < 0) {
        saglikDenetim('Kapsam dışı sağlık kaydı işlemi reddedildi (' + ad + ')', hedefIsyeri);
        throw new Error('Bu işyeri yetki kapsamınızda değil.');
      }
      var sonuc = asil.apply(D, args);
      denetimYaz(ad, args, o);
      return sonuc;
    };
  });
  /* ---------- K-03: sağlık kasasına DOĞRUDAN erişim kapıları ----------
     Sağlık kaydı yalnızca saglik-takip.js üzerinden değil, depo katmanından da
     okunabiliyordu: `ISG.depo.saglikTakipListe/Bul/Kaydet/Sil`, çalışma kitabı
     ve erişim talebi fonksiyonları oturum/kapsam sormadan veri döndürüyordu.
     Yetki kararı tek yerde (yetki.js) tutulur ve depo yüzeyi burada sarmalanır.
     Okuma kapıları HATA FIRLATMAZ, boş sonuç döndürür: silme onayı metni ve
     kitap özeti gibi akışlar bozulmadan yalnız veri sızmaz, deneme denetim
     izine yazılır. Yazma kapıları hata fırlatır ve kasaya hiç dokunmaz. */
  function saglikOkumaVarMi() {
    var o = oturum();
    if (!o) { return false; }
    return saglikGoruntule();
  }

  /* Kayıt oturumun işyeri kapsamında mı? İşyeri kimliği boş eski kayıtta
     personelin işyeri kullanılır (saglik-takip.js ile aynı kural). */
  function saglikKapsamdaMi(kayit) {
    if (!kayit) { return false; }
    var o = oturum();
    if (!o) { return false; }
    if (tumunuGorur(o)) { return true; }
    var idler = kapsam();
    var kayitIsyeri = String(kayit.isyeriId || '');
    if (kayitIsyeri) { return idler.indexOf(kayitIsyeri) >= 0; }
    if (!kayit.personelId) { return false; }
    var kisi = (D.al().personel || []).filter(function (p) {
      return p && p.id === kayit.personelId;
    })[0];
    return !!(kisi && kisi.isyeriId && idler.indexOf(String(kisi.isyeriId)) >= 0);
  }

  /* Okuma kapısı düştüğünde dönen boş değerler: çağıran akış (sayım, onay
     metni, kitap özeti) çökmeden devam eder, veri görmez. */
  var SAGLIK_OKUMA_BOS = {
    saglikTakipListe: function () { return []; },
    saglikTakipBul: function () { return null; },
    saglikTakipSay: function () { return 0; },
    saglikTakipIsyeriSay: function () { return 0; },
    saglikCalismaKitaplari: function () { return []; },
    saglikCalismaKitabiBul: function () { return null; },
    saglikCalismaKitabiEski: function () { return null; }
  };
  Object.keys(SAGLIK_OKUMA_BOS).forEach(function (ad) {
    var asil = D[ad];
    if (typeof asil !== 'function' || orijinal[ad]) { return; }
    orijinal[ad] = asil;
    D[ad] = function () {
      var args = Array.prototype.slice.call(arguments);
      if (!saglikOkumaVarMi()) {
        saglikDenetim('Sağlık kasası okuma denemesi reddedildi (' + ad + ')',
          String((ad === 'saglikTakipListe' && args[0]) || ''));
        return SAGLIK_OKUMA_BOS[ad]();
      }
      if (ad === 'saglikTakipListe' || ad === 'saglikCalismaKitaplari') {
        return (asil.apply(D, args) || []).filter(saglikKapsamdaMi);
      }
      if (ad === 'saglikTakipBul') {
        var kayit = asil.apply(D, args);
        if (!saglikKapsamdaMi(kayit)) {
          if (kayit) {
            saglikDenetim('Kapsam dışı sağlık kaydı okuma denemesi reddedildi',
              String(kayit.isyeriId || ''));
          }
          return null;
        }
        return kayit;
      }
      if (ad === 'saglikCalismaKitabiBul') {
        var hedef = String(args[0] === null || args[0] === undefined ? '' : args[0]).trim();
        if (hedef && !saglikKapsamdaMi({ isyeriId: hedef })) {
          saglikDenetim('Kapsam dışı sağlık çalışma kitabı okuma denemesi reddedildi', hedef);
          return null;
        }
        return asil.apply(D, args);
      }
      if (ad === 'saglikTakipSay') {
        var sayKisi = String(args[0] || '');
        var kisi = (D.al().personel || []).filter(function (p) { return p && p.id === sayKisi; })[0];
        if (!kisi || !saglikKapsamdaMi({ personelId: sayKisi, isyeriId: kisi.isyeriId })) {
          saglikDenetim('Kapsam dışı sağlık kaydı sayımı reddedildi', (kisi && kisi.isyeriId) || '');
          return 0;
        }
        return asil.apply(D, args);
      }
      if (ad === 'saglikTakipIsyeriSay') {
        var sayIsyeri = String(args[0] || '');
        if (sayIsyeri && !saglikKapsamdaMi({ isyeriId: sayIsyeri })) {
          saglikDenetim('Kapsam dışı işyeri sağlık kaydı sayımı reddedildi', sayIsyeri);
          return 0;
        }
        return asil.apply(D, args);
      }
      return asil.apply(D, args);
    };
  });

  /* Çalışma kitabı yazmaları: yönetici yazma izni + işyeri kapsamı aranır.
     Kitap satırları tanı metni taşır; yükleme/silme kapsam dışı işyerine
     yapılamaz. Eski tek-kitap kaydının temizliği yönetim yetkisindedir. */
  var SAGLIK_KITAP_YAZMA = {
    saglikCalismaKitabiKaydet: 'ekle',
    saglikCalismaKitabiSil: 'sil',
    saglikCalismaKitabiEskiTemizle: 'sil'
  };
  Object.keys(SAGLIK_KITAP_YAZMA).forEach(function (ad) {
    var asil = D[ad];
    if (typeof asil !== 'function' || orijinal[ad]) { return; }
    orijinal[ad] = asil;
    D[ad] = function () {
      var args = Array.prototype.slice.call(arguments);
      var o = oturum();
      if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
      var rol = rolTanimi(o.rol);
      if (rol.sistem === true) {
        saglikDenetim('Sistem yöneticisi sağlık çalışma kitabı işlemi reddedildi (' + ad + ')', '');
        throw new Error('Sistem yöneticisi sağlık verilerini değiştiremez.');
      }
      if (!saglikIzin(SAGLIK_KITAP_YAZMA[ad])) {
        saglikDenetim('Yetkisiz sağlık çalışma kitabı işlemi reddedildi (' + ad + ')', '');
        throw new Error('Sağlık çalışma kitabını yalnızca yetkili yönetici değiştirebilir.');
      }
      var hedef = ad === 'saglikCalismaKitabiEskiTemizle'
        ? '' : String(args[0] === null || args[0] === undefined ? '' : args[0]).trim();
      if (hedef && !saglikKapsamdaMi({ isyeriId: hedef })) {
        saglikDenetim('Kapsam dışı sağlık çalışma kitabı işlemi reddedildi (' + ad + ')', hedef);
        throw new Error('Bu işyeri yetki kapsamınızda değil.');
      }
      var sonuc = asil.apply(D, args);
      D.denetimEkle({
        tur: 'yazma', islem: ad, kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad,
        isyeriId: hedef, ozet: 'Sağlık çalışma kitabı güncellendi (' + (hedef || 'eski kayıt') + ')'
      });
      return sonuc;
    };
  });

  /* Erişim talepleri: talep OTURUM SAHİBİ adına açılır (kimlik istemciden
     gelmez), sistem yöneticisi talep oluşturamaz. Talepler yalnız yönetime
     tümüyle görünür; diğer hesaplar YALNIZ kendi talebini okur. Karar yalnız
     yönetimindir ve kimse KENDİ talebine karar veremez: erişim talebini kendi
     kendine onaylayarak sağlık verisi açmanın yolu kapatılır.
     P0 (K-03) — Nekko bulgusu: bu akış `yonetir` yetkisine dayanıyordu ve
     sistem yöneticisi de `yonetir` taşıdığı için talepleri görebiliyor, başka
     hesabın talebine karar vererek sağlık erişimi AÇABİLİYORDU. Depo katmanı
     artık `sistem` rolünü ayrıca reddeder: liste HATA FIRLATMAZ (ekran
     çağrıları bozulmaz) ve boş döner, karar hata fırlatır ve kasaya hiç
     dokunmaz. Denetim izine talep içeriği (ad, e-posta) yazılmaz. */
  var hamTalepKaydet = D.saglikErisimTalepKaydet;
  if (typeof hamTalepKaydet === 'function' && !orijinal.saglikErisimTalepKaydet) {
    orijinal.saglikErisimTalepKaydet = hamTalepKaydet;
    D.saglikErisimTalepKaydet = function (talep) {
      var o = oturum();
      if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
      if (rolTanimi(o.rol).sistem === true) {
        saglikDenetim('Sistem yöneticisi sağlık erişim talebi reddedildi', '');
        throw new Error('Sistem yöneticisi sağlık verisi erişimi talep edemez; bu rol sağlık verisi kapsamı dışındadır.');
      }
      var girdi = {};
      Object.keys(talep || {}).forEach(function (alan) { girdi[alan] = talep[alan]; });
      girdi.kullaniciId = o.kullaniciId;
      girdi.kullaniciAd = o.adSoyad || girdi.kullaniciAd || '';
      girdi.eposta = o.eposta || girdi.eposta || '';
      girdi.rol = o.rol;
      return hamTalepKaydet.call(D, girdi);
    };
  }

  var hamTalepler = D.saglikErisimTalepleri;
  if (typeof hamTalepler === 'function' && !orijinal.saglikErisimTalepleri) {
    orijinal.saglikErisimTalepleri = hamTalepler;
    D.saglikErisimTalepleri = function () {
      var o = oturum();
      if (!o) { return []; }
      if (rolTanimi(o.rol).sistem === true) {
        saglikDenetim('Sistem yöneticisi sağlık erişim talebi listesi okuma denemesi reddedildi', '');
        return [];
      }
      var tumu = hamTalepler.apply(D, arguments) || [];
      if (rolTanimi(o.rol).yonetir) { return tumu; }
      return tumu.filter(function (t) {
        return !!t && kullaniciIdEsit(t.kullaniciId, o.kullaniciId);
      });
    };
  }

  var hamKarar = D.saglikErisimKarar;
  if (typeof hamKarar === 'function' && !orijinal.saglikErisimKarar) {
    orijinal.saglikErisimKarar = hamKarar;
    D.saglikErisimKarar = function (id, onay) {
      var o = oturum();
      if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
      /* Sistem yöneticisi karar veremez: kontrol talep aramasından ÖNCE
         yapılır, böylece talep içeriği okunmaz ve durum değişmez. */
      if (rolTanimi(o.rol).sistem === true) {
        saglikDenetim('Sistem yöneticisi sağlık erişim kararı verme denemesi reddedildi', '');
        throw new Error('Sistem yöneticisi sağlık erişim taleplerine karar veremez.');
      }
      if (!rolTanimi(o.rol).yonetir) {
        saglikDenetim('Yetkisiz sağlık erişim kararı reddedildi', '');
        throw new Error('Erişim kararını yalnızca yönetici verebilir.');
      }
      var talep = (hamTalepler ? (hamTalepler.apply(D) || []) : []).filter(function (t) {
        return !!t && t.id === id;
      })[0] || null;
      if (talep && kullaniciIdEsit(talep.kullaniciId, o.kullaniciId)) {
        saglikDenetim('Kendi sağlık erişim talebine karar verme denemesi reddedildi', '');
        throw new Error('Kendi sağlık erişim talebinize karar veremezsiniz.');
      }
      var sonuc = hamKarar.apply(D, arguments);
      /* Denetim izine talep sahibinin adı/e-postası ve sağlık alanları
         yazılmaz: yalnız talep kimliği ve karar sonucu saklanır. */
      denetimYaz('saglikErisimKarar', [{
        id: (talep && talep.id) || String(id || ''),
        durum: onay ? 'onaylandi' : 'reddedildi'
      }], o);
      return sonuc;
    };
  }

  /* Sağlık erişim durumu sorgusu: başka hesabın onay durumu yalnız yönetime
     açıktır; diğer hesaplar kimlik numaralandırarak bilgi toplayamaz. Sistem
     yöneticisi bu sorgudan da veri almaz (sağlık erişimi yoktur). */
  var hamYetkiliMi = D.saglikYetkiliMi;
  if (typeof hamYetkiliMi === 'function' && !orijinal.saglikYetkiliMi) {
    orijinal.saglikYetkiliMi = hamYetkiliMi;
    D.saglikYetkiliMi = function (kullaniciId) {
      var o = oturum();
      if (!o) { return false; }
      var rol = rolTanimi(o.rol);
      if (rol.sistem === true) { return false; }
      if (!rol.yonetir && !kullaniciIdEsit(kullaniciId, o.kullaniciId)) { return false; }
      return !!hamYetkiliMi.apply(D, arguments);
    };
  }

  ISG.yetki = {
    ROLLER: ROLLER,
    rolCoz: rolCoz,
    /* U-7: normalizasyon tek yerden sınanabilsin (istemci/SQL parite testi). */
    rolAnahtari: kucult,
    /* U-7: eşleme tablosunun katlanmış anahtarları. Parite testi SQL
       dosyasındaki CASE anahtarlarıyla KÜME EŞİTLİĞİ kurar; yeni bir yazım
       eklenip SQL tarafı güncellenmezse test kırılır. */
    rolEslemeAnahtarlari: function () { return Object.keys(ROL_ESLEME_ANAHTAR); },
    rolTanimi: rolTanimi,
    oturum: oturum,
    oturumAc: oturumAc,
    oturumKapat: oturumKapat,
    kapsam: kapsam,
    kapsamda: kapsamda,
    atamaYok: atamaYok,
    tumunuGorur: tumunuGorur,
    kullaniciErisim: kullaniciErisim,
    yonetimKapsami: yonetimKapsami,
    yonetimVerisi: yonetimVerisi,
    yonetimIsyeriVar: yonetimIsyeriVar,
    yonetimKurumVar: yonetimKurumVar,
    kullaniciYonetimKapsaminda: kullaniciYonetimKapsaminda,
    kapsamMetni: kapsamMetni,
    sonYoneticiMi: sonYoneticiMi,
    sonSistemYoneticisiMi: sonSistemYoneticisiMi,
    sistemGeneliMi: sistemGeneliMi,
    kapsamliVeri: kapsamliVeri,
    gorunum: function () { return kapsamliVeri(D.al()); },
    izin: izin,
    degistirebilir: degistirebilir,
    saglikKapsam: saglikKapsam,
    saglikGoruntule: saglikGoruntule,
    saglikYazarMi: saglikYazarMi,
    saglikIzin: saglikIzin,
    saglikDenetim: saglikDenetim,
    onayModeli: onayModeli,
    onayEsigi: onayEsigi,
    onayDurumu: onayDurumu,
    onayUyarilari: onayUyarilari,
    isyeriAtamaBilgisi: isyeriAtamaBilgisi,
    isyeriUzmanlari: isyeriUzmanlari,
    /* P0-A/B: uzmanlık niteliği rolünden ayrı sorulur (yönetici + uzman sınıfı). */
    uzmanNitelikli: uzmanNitelikli,
    /* P0-A/D: risk ve acil durum ekranlarındaki uzman bilgisi türetilir. */
    isyeriUzmanGorunumu: isyeriUzmanGorunumu,
    kapsamUzmanlari: kapsamUzmanlari,
    atamaListesi: atamaListesi,
    sistemGeneli: sistemGeneli,
    onayYetkisi: onayYetkisi,
    onaylayiciMi: onaylayiciMi,
    yazmaModu: yazmaModu,
    yetkiliEksikListe: yetkiliEksikListe,
    /* P0-A Görev 2: görevlendirmesi olmayan işyerlerinin salt okunur listesi. */
    gorevlendirmeEksikleri: gorevlendirmeEksikleri,
    talepler: talepler,
    bekleyenSayisi: bekleyenSayisi,
    talepOnayla: talepOnayla,
    talepReddet: talepReddet,
    denetimListe: denetimListe,
    etiket: function (ad) { return ETIKETLER[ad] || ad; }
  };
})(window);
