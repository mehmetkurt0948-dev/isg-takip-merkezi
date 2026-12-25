/* İSG Takip Merkezi — personel sağlık takibi modülü
   Hassas sağlık verileri: client-side şifreleme + erişim kontrolü + denetim izni.
   Bu dosya depo.js + yetki.js sonrasında yüklenir. */
(function (global) {
  'use strict';

  var ISG = global.ISG = global.ISG || {};
  var D = ISG.depo;
  var Y = ISG.yetki;

  /* ---------- Veri şeması ---------- */
  ISG.saglikAlanlari = [
    { id: 'personelId', ad: 'Personel', tip: 'text', zorunlu: true },
    { id: 'isyeriId', ad: 'İşyeri', tip: 'text', zorunlu: true },
    { id: 'tarih', ad: 'Muayene Tarihi', tip: 'date', zorunlu: true },
    { id: 'doktor', ad: 'Muayene Eden İşyeri Hekimi', tip: 'text' },
    { id: 'kanGrubu', ad: 'Kan Grubu', tip: 'text', gizli: true },
    { id: 'alerji', ad: 'Alerjiler', tip: 'textarea', gizli: true },
    { id: 'kronikHastalik', ad: 'Kronik Hastalıklar', tip: 'textarea', gizli: true },
    { id: 'ilac', ad: 'Kullanılan İlaçlar', tip: 'textarea', gizli: true },
    { id: 'engelDurumu', ad: 'Engel Durumu', tip: 'text', gizli: true },
    { id: 'sonMuayene', ad: 'Son Muayene Sonucu', tip: 'textarea', gizli: true },
    { id: 'sevkEdilen', ad: 'Sevk Edilen Hastane / Bölüm', tip: 'textarea', gizli: true },
    { id: 'calismaYasagi', ad: 'Çalışma Yasağı / Önerisi', tip: 'textarea', gizli: true },
    { id: 'izinsizlik', ad: 'İzinsizlik Günleri', tip: 'number', gizli: true },
    { id: 'calismaSesi', ad: 'Çalışma Şekli', tip: 'select', secenekler: ['saha', 'buro', 'karisik'] },
    { id: 'notlar', ad: 'Ek Notlar', tip: 'textarea', gizli: true },
    { id: 'girisYapan', ad: 'Giriş Yapan', tip: 'text', gizli: true }
  ];

  ISG.saglikGizliAlanlar = ['kanGrubu', 'alerji', 'kronikHastalik', 'ilac', 'engelDurumu', 'sonMuayene', 'sevkEdilen', 'calismaYasagi', 'izinsizlik', 'notlar', 'girisYapan'];

  /* ---------- Yerel kayıt uyumluluğu (gerçek güvenlik sınırı değildir) ---------- */
  /* Erişim sınırı ayrı sağlık kasası + yönetici onayıdır. Eski kayıtların
     okunabilmesi için bu biçim korunmuştur; bulut kimlik bilgisi tek başına
     sağlık kaydına erişim sağlamamalıdır. */
  var SIFRE_ANAHTAR = 'isgtakip-saglik-2026';
  var SIFRE_ISARETI = 'sg2:';
  function xorCevir(metin, anahtar) {
    var cikti = '';
    for (var i = 0; i < metin.length; i += 1) {
      cikti += String.fromCharCode(metin.charCodeAt(i) ^ anahtar.charCodeAt(i % anahtar.length));
    }
    return cikti;
  }
  /* btoa yalnızca tek baytlık karakter kabul eder. Türkçe karakterler (ğ, ı, ş...)
     iki bayta çıkarıldığı için dönüşüm yapılmadan şifrelenemiyordu ve hata yutulup
     değer düz metin olarak saklanıyordu. */
  function bayut(metin) {
    return encodeURIComponent(metin).replace(/%([0-9A-F]{2})/g, function (_, ikiHex) {
      return String.fromCharCode(parseInt(ikiHex, 16));
    });
  }
  function baylardan(dizi) {
    var hexliler = '';
    for (var i = 0; i < dizi.length; i += 1) {
      hexliler += '%' + ('00' + dizi.charCodeAt(i).toString(16)).slice(-2);
    }
    return decodeURIComponent(hexliler);
  }
  /* Şifreleme/çözme işlevleri de yetkiye bağlıdır: kasada şifreli duran sağlık
     gövdelerini üretmek için YAZMA, açmak için GÖRÜNTÜLEME izni aranır. Aksi
     hâlde `ISG.saglikTakip.coz` doğrudan çağrılarak yetkisiz hesaba tanı metni
     okutulabiliyor, `sifrele` ile de yetkisiz gövde üretilebiliyordu (K-03). */
  /* P0-B.2b: hedef işyeri verilirse yazma kararı o işyeri için sorulur
     (K-01=C isgUzmani kapsamı); hedefsiz çağrı yalnız kapsamı dolu işyeri
     hekimine açıktır. Karar yine tek noktadan (saglikIzin → saglikKarar)
     gelir; rol adına bakan ikinci bir kontrol yoktur. */
  function sifrele(metin, hedefIsyeri) {
    if (!metin) { return ''; }
    if (!Y.saglikIzin('ekle', hedefIsyeri)) {
      Y.saglikDenetim('Sağlık şifreleme işlevi yetkisiz kullanım denemesi reddedildi',
        String(hedefIsyeri || ''));
      throw new Error('Sağlık şifreleme işlevini yalnızca yetkili yönetici kullanabilir.');
    }
    try { return SIFRE_ISARETI + btoa(xorCevir(bayut(String(metin)), SIFRE_ANAHTAR)); }
    catch (e) { return String(metin); }
  }
  function coz(sifreli) {
    if (!sifreli) { return ''; }
    if (!Y.saglikGoruntule()) {
      Y.saglikDenetim('Sağlık çözme işlevi yetkisiz kullanım denemesi reddedildi', '');
      throw new Error('Sağlık verisi çözme işlevi için görüntüleme yetkisi gerekir.');
    }
    var metin = String(sifreli);
    if (metin.indexOf(SIFRE_ISARETI) === 0) {
      try { return baylardan(xorCevir(atob(metin.slice(SIFRE_ISARETI.length)), SIFRE_ANAHTAR)); }
      catch (e) { return metin; }
    }
    /* Etiketsiz eski kayıt: tek baytlık XOR denenir. Çözünen metin okunabilir
       değilse değer eski sürümdeki UTF-8 hatası yüzünden düz metin yazılmıştır;
       olduğu gibi döndürülür ve mevcut kayıt bozulmaz. */
    try {
      var aday = xorCevir(atob(metin), SIFRE_ANAHTAR);
      if (!aday || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(aday)) { return metin; }
      return aday;
    } catch (e) { return metin; }
  }

  function kaydiSifrele(kayit) {
    var k = {};
    Object.keys(kayit).forEach(function (alan) {
      var deger = kayit[alan];
      if (ISG.saglikGizliAlanlar.indexOf(alan) >= 0 && deger) {
        /* Hedef işyeri kayda bağlıdır: şifreleme yazma kararını aynı işyeri
           için sorar (K-01=C). */
        k[alan] = sifrele(deger, kayit.isyeriId);
      }
      else { k[alan] = deger; }
    });
    return k;
  }
  function kaydiCoze(kayit) {
    if (!kayit) { return null; }
    var k = {};
    Object.keys(kayit).forEach(function (alan) {
      var deger = kayit[alan];
      if (ISG.saglikGizliAlanlar.indexOf(alan) >= 0 && deger) { k[alan] = coz(deger); }
      else { k[alan] = deger; }
    });
    return k;
  }

  /* ---------- Validasyon ---------- */
  function dogrula(kayit) {
    var hatalar = [];
    ISG.saglikAlanlari.forEach(function (alan) {
      if (alan.zorunlu && (!kayit[alan.id] || String(kayit[alan.id]).trim() === '')) {
        hatalar.push(alan.ad + ' alanı zorunludur.');
      }
    });
    if (kayit.tarih && !/^\d{4}-\d{2}-\d{2}$/.test(String(kayit.tarih))) {
      hatalar.push('Tarih formatı YYYY-AA-GG olmalıdır.');
    }
    return hatalar;
  }

  /* ---------- Kayıt işlemleri (yetki kontrolüyle) ---------- */
  function kaydet(kayit) {
    var o = Y.oturum();
    if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
    /* K-03: sistem yöneticisi sağlık verisi yazamaz ve talep de oluşturamaz. */
    if (Y.rolTanimi(o.rol).sistem === true) {
      Y.saglikDenetim('Sistem yöneticisi sağlık kaydı yazma denemesi reddedildi', kayit && kayit.isyeriId);
      throw new Error('Sistem yöneticisi sağlık verilerini değiştiremez.');
    }
    if (!Y.saglikGoruntule()) {
      /* Görüntüleme izni yok: istek erişim talebine dönüşür, kayıt yazılmaz. */
      return D.saglikErisimTalepKaydet({ kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad, eposta: o.eposta, rol: o.rol });
    }
    /* Kayıt, personelin bağlı olduğu işyerine yazılır: işyeri kimliği ile
       personel eşleşmesi koparılırsa kayıt başka işyerinin listesine düşer.
       P0-B.2b: hedef işyeri karardan ÖNCE çözülür. Hedefsiz `saglikIzin('ekle')`
       K-01=C isgUzmani yazmasını fail-closed kapatıyordu; karar artık kaydın
       işyeri için sorulur (K-02=A: hekim olmayan yönetici yine yazamaz). */
    var kisi = (D.al().personel || []).filter(function (p) { return p && p.id === kayit.personelId; })[0] || null;
    if (!kayit.id && kisi && kisi.isyeriId) { kayit.isyeriId = kisi.isyeriId; }
    var hedefIsyeri = String(kayit.isyeriId || '');
    /* Kapsam denetimi yazmadan önce ve karardan önce gelir: kapsam dışı hedef
       her rolde net kapsam ret mesajıyla reddedilir. */
    if (hedefIsyeri && !Y.kapsamda(hedefIsyeri)) {
      Y.saglikDenetim('Kapsam dışı işyerine sağlık kaydı denemesi reddedildi', hedefIsyeri);
      throw new Error('Bu işyeri yetki kapsamınızda değil.');
    }
    if (!Y.saglikIzin('ekle', hedefIsyeri)) {
      Y.saglikDenetim('Sağlık kaydı ekleme denemesi reddedildi', hedefIsyeri);
      throw new Error('Sağlık kayıtlarını yalnızca yetkili işyeri hekimi ekleyip düzenleyebilir.');
    }
    if (!kayit.isyeriId) { throw new Error('İşyeri belirlenemedi.'); }
    var hatalar = dogrula(kayit);
    if (hatalar.length) { throw new Error(hatalar.join(' ')); }
    kayit.girisYapan = o.kullaniciId;
    var sifreli = kaydiSifrele(kayit);
    return D.saglikTakipKaydet(sifreli);
  }

  /* Kapsam süzgeci: kaydın İŞYERİ yetkili işyerlerinden biriyse görünür.
     Yalnızca işyeri kimliği BOŞ olan eski/bozuk kayıtta personelin işyerine
     düşülür. Kayıt bir işyerine aitse personel sonradan başka işyerine
     aktarılmış olsa bile kayıt O işyerinde kalır; aksi hâlde bir işyerinin kaydı
     başka işyerinin yetkilisinin listesine düşerdi. Hiçbir biçimde
     eşleştirilemeyen
     kayıt başka işyerine aitmiş gibi GÖSTERİLMEZ. */
  function kayitKapsamda(kayit, kapsam, kisiInd) {
    if (!kayit) { return false; }
    if (kapsam.tum) { return true; }
    if (kayit.isyeriId) { return kapsam.sozluk[kayit.isyeriId] === true; }
    var kisi = kisiInd && kisiInd[kayit.personelId];
    if (kisi && kisi.isyeriId && kapsam.sozluk[kisi.isyeriId]) { return true; }
    return false;
  }

  function listele(isyeriId, personelId) {
    var o = Y.oturum();
    if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
    /* K-03: sistem yöneticisi sağlık verisi okuyamaz; onay ekranı da sunulmaz. */
    if (Y.rolTanimi(o.rol).sistem === true) {
      Y.saglikDenetim('Sistem yöneticisi sağlık listesi okuma denemesi reddedildi', isyeriId || '');
      throw new Error('Sistem yöneticisi sağlık verilerine erişemez; bu rol sağlık verisi kapsamı dışındadır.');
    }
    var kapsam = Y.saglikKapsam();
    if (!Y.saglikGoruntule()) {
      Y.saglikDenetim('Sağlık listesi okuma denemesi reddedildi (onaysız hesap)', isyeriId || '');
      throw new Error('Sağlık verilerine erişmek için yönetici onayı gerekir.');
    }
    if (isyeriId && !kapsam.tum && !kapsam.sozluk[isyeriId]) {
      Y.saglikDenetim('Kapsam dışı işyerinin sağlık listesi istendi', isyeriId);
      throw new Error('Bu işyeri yetki kapsamınızda değil.');
    }
    var kisiInd = {};
    (D.al().personel || []).forEach(function (p) { if (p && p.id) { kisiInd[p.id] = p; } });
    /* İşyeri kimliği boş/eski kayıtlar personelin işyeriyle eşleştirilir; bu
       yüzden işyeri filtresi kayıt alanına değil, çözülen işyerine uygulanır. */
    var hedefKapsamda = function (kayit) {
      if (kayit.isyeriId) { return kayit.isyeriId === isyeriId; }
      var kisi = kisiInd[kayit.personelId];
      return !!kisi && kisi.isyeriId === isyeriId;
    };
    var liste = D.saglikTakipListe('', personelId);
    if (isyeriId) { liste = liste.filter(hedefKapsamda); }
    if (!kapsam.tum) {
      liste = liste.filter(function (k) { return kayitKapsamda(k, kapsam, kisiInd); });
    }
    return liste.map(function (k) { return kaydiCoze(k); });
  }

  function sil(id) {
    var o = Y.oturum();
    if (!o) { throw new Error('Oturum bulunamadı, lütfen yeniden giriş yapın.'); }
    /* K-03: sistem yöneticisi sağlık kaydı silemez. */
    if (Y.rolTanimi(o.rol).sistem === true) {
      Y.saglikDenetim('Sistem yöneticisi sağlık kaydı silme denemesi reddedildi', '');
      throw new Error('Sistem yöneticisi sağlık verilerini değiştiremez.');
    }
    /* P0-B.2b: hedef işyeri karardan ÖNCE çözülür. Kayıt okuma kapısından
       (kapsam süzgeçli) gelir; işyeri kimliği boş eski kayıtta personelin
       işyeri kullanılır. Kapsam dışı kayıtta hedef boş kalır; nihai kapsam
       denetimi depo yazma kapısında (SAGLIK_ISLEMLERI) tekrarlanır. */
    var kayit = D.saglikTakipBul(id);
    var hedefIsyeri = kayit ? (kayit.isyeriId || '') : '';
    if (!hedefIsyeri && kayit && kayit.personelId) {
      var sahibi = (D.al().personel || []).filter(function (p) {
        return p && p.id === kayit.personelId;
      })[0];
      hedefIsyeri = (sahibi && sahibi.isyeriId) || '';
    }
    if (!Y.saglikIzin('sil', hedefIsyeri)) {
      Y.saglikDenetim('Sağlık kaydı silme denemesi reddedildi', hedefIsyeri);
      throw new Error('Sağlık kaydı yalnızca yetkili işyeri hekimi tarafından silinebilir.');
    }
    if (hedefIsyeri && !Y.kapsamda(hedefIsyeri)) {
      Y.saglikDenetim('Kapsam dışı sağlık kaydı silme denemesi reddedildi', hedefIsyeri);
      throw new Error('Bu işyeri yetki kapsamınızda değil.');
    }
    D.saglikTakipSil(id);
  }

  function duzenlemeTalepEt(kayit) {
    var o = Y.oturum();
    if (!o) { throw new Error('Oturum bulunamadı.'); }
    /* K-03: sistem yöneticisi sağlık verisi için talep yolu da kapalıdır. */
    if (Y.rolTanimi(o.rol).sistem === true) {
      Y.saglikDenetim('Sistem yöneticisi sağlık düzenleme talebi reddedildi', kayit && kayit.isyeriId);
      throw new Error('Sistem yöneticisi sağlık verilerini değiştiremez.');
    }
    /* P0-B.2d: ön kapı `rol.yonetir` değil tek karar noktasıdır. Doğrudan
       düzenleme yetkisi `saglikKarar('duzenle')` kararıdır (geçerli belgeli
       işyeri hekimi; K-01=C'de sınıf/görevlendirme/erişim koşullarını sağlayan
       İSG uzmanı hedefli kayıtta). Bu hesap talep açmaz; daha önce erişimi
       onaylanmış hesap da ikinci bir talep üretmez. Kalan roller (niteliksiz
       yönetici, DSP, niteliksiz yetkili, görüntüleyici) talep oluşturur; talep
       sahibi kimliği oturumdan gelir, istemciden alınmaz. K-02=A: niteliksiz
       yönetici sağlık kaydını doğrudan düzenleyemez. */
    var hedefIsyeri = (kayit && kayit.isyeriId) || '';
    if (Y.saglikKarar('duzenle', hedefIsyeri) || D.saglikYetkiliMi(o.kullaniciId)) {
      throw new Error('Sağlık kaydını doğrudan düzenleyebiliyorsunuz; talep açmanız gerekmiyor.');
    }
    return D.saglikErisimTalepKaydet({ kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad, eposta: o.eposta, rol: o.rol });
  }

  function erisimTalepEt() {
    var o = Y.oturum();
    if (!o) { throw new Error('Önce oturum açın.'); }
    return D.saglikErisimTalepKaydet({ kullaniciId: o.kullaniciId, kullaniciAd: o.adSoyad, eposta: o.eposta, rol: o.rol });
  }
  /* P0 (K-03) — Nekko bulgusu: talep listesi ve erişim kararı yalnız `yonetir`
     yetkisine dayanıyordu. Sistem yöneticisi de `yonetir` taşıdığı için bu
     akıştan sağlık verisi açılabiliyordu. Sağlık verisi kapsamı dışındaki rol
     (sistem yöneticisi) talepleri göremez ve başkasının talebine karar veremez.
     Kontrol burada (servis) ve yetki.js depo sarmalayıcılarında (depo) ayrı
     ayrı uygulanır; biri atlansa bile diğeri veriyi açmaz. Sağlık dışı
     `yonetir` yetkileri değişmez; kendi talebine karar verme yasağı depo
     katmanında korunur. Ret hâlinde talebin durumu değişmez ve denetim izine
     talep içeriği (ad, e-posta, sağlık alanı) yazılmaz.
     P0-B.2c: `rol.yonetir` ön kapıları kaldırıldı; her iki fonksiyon da TEK
     karar noktasına (`saglikKarar('karar')`) sorar. Talep listesi sahiplerinin
     adını ve e-postasını taşır; K-02=A gereği bu listeyi görmek ve talebe
     karar vermek yalnız geçerli belgeli işyeri hekimine açıktır. Niteliksiz
     yönetici, DSP, İSG uzmanı, niteliksiz yetkili ve görüntüleyici karar
     veremez; liste onlara veri döndürmeden boş gelir. */
  function erisimTalepleri() {
    var o = Y.oturum();
    if (!o) { throw new Error('Sağlık erişim taleplerini yalnızca yetkili işyeri hekimi görebilir.'); }
    if (Y.rolTanimi(o.rol).sistem === true) {
      Y.saglikDenetim('Sistem yöneticisi sağlık erişim talebi listesini istedi', '');
      throw new Error('Sistem yöneticisi sağlık erişim taleplerini göremez.');
    }
    /* Liste okuma kapısı hata fırlatmaz ve DENETİM KAYDI YAZMAZ: onay ekranı
       (sayfalar-rapor.js) bu çağrıyı her çizimde hata kapanı olmadan yapar.
       Burada denetim yazmak yalnız ekranı açan yetkisiz hesapta depoyu
       değiştirir (denetimEkle bir veri değişikliğidir), kaydı kirletir ve
       bulut eşitlemesini tetiklerdi. Veri yine dönmez; karar denemesi
       (`erisimKarar`) ve K-03 dalları denetim izine yazmaya devam eder. */
    if (!Y.saglikKarar('karar')) { return []; }
    return D.saglikErisimTalepleri();
  }
  function erisimKarar(id, onay) {
    var o = Y.oturum();
    if (!o) { throw new Error('Erişim kararını yalnızca yetkili işyeri hekimi verebilir.'); }
    if (Y.rolTanimi(o.rol).sistem === true) {
      Y.saglikDenetim('Sistem yöneticisi sağlık erişim kararı verme denemesi reddedildi', '');
      throw new Error('Sistem yöneticisi sağlık erişim taleplerine karar veremez.');
    }
    if (!Y.saglikKarar('karar')) {
      Y.saglikDenetim('Sağlık erişim kararı yetkisiz istendi', '');
      throw new Error('Erişim kararını yalnızca yetkili işyeri hekimi verebilir.');
    }
    return D.saglikErisimKarar(id, !!onay);
  }

  /* ---------- Arayüz açısı ---------- */
  ISG.saglikTakip = {
    kaydet: kaydet,
    listele: listele,
    sil: sil,
    dogrula: dogrula,
    alanlar: ISG.saglikAlanlari,
    gizliAlanlar: ISG.saglikGizliAlanlar,
    sifrele: sifrele,
    coz: coz,
    erisimTalepEt: erisimTalepEt,
    erisimTalepleri: erisimTalepleri,
    erisimKarar: erisimKarar,
    duzenlemeTalepEt: duzenlemeTalepEt
  };

  /* Basit rapor metni (ekrana yazdırma / rapor sayfası için). */
  function raporMetni(liste) {
    if (!liste || !liste.length) { return 'Sağlık kaydı bulunamadı.'; }
    var satirlar = ['Tarih\tPersonel\tİşyeri\tHekim\tÇalışma Şekli\tSevk\tÇalışma Yasağı'];
    liste.forEach(function (k) {
      /* Kişi/işyeri silinmişse kayda dondurulan ad kullanılır; ham kimlik yazılmaz. */
      satirlar.push([k.tarih, k.personelAd || k.personelId, k.isyeriAd || k.isyeriId, k.doktor || '-', k.calismaSesi || '-', k.sevkEdilen || '-', k.calismaYasagi || '-'].join('\t'));
    });
    return satirlar.join('\n');
  }
  ISG.saglikTakip.raporMetni = raporMetni;

})(window);
