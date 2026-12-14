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
    /* Buluta GÖNDERİLEMEYEN yerel değişiklik var mı? (U-15)
       `kirli`den farkı: kirli olmayan yerel değişiklik yoktur demek değildir;
       salt okunur rolün değişiklikleri yerelde durur ve buluta gönderilmez. */
    yerelBekleyen: false,
    degisiklikNo: 0,
    sonCekme: '',
    sonGonderme: '',
    /* P0-2: son çekme turunun SONUCU ('' | 'veri_var' | 'bulut_bos' |
       'bos_dogrulanamadi' | 'onay_bekliyor' | 'onay_verilmedi' | 'ilk_yukleme' |
       'yazma_basarili' | 'yazma_belirsiz' | 'yetki_yok' | 'bozuk_yanit' |
       'bozuk_kayit' | 'http_hatasi' | 'ag_hatasi' | 'zaman_asimi' |
       'destek_yok' | 'denetim_siniri'). **MC-3 Faz 0-C:** gövde iz sınırı
       aşıldığında `denetim_siniri` bildirilir (sessiz kırpma yok).
       `cekimMesaj` kullanıcıya gösterilecek açıklamadır.
       Bu alanlar bilinçli olarak localStorage'a YAZILMAZ: yeniden açılışta
       eski bir "doğrulanamadı" uyarısı taze veri gibi görünmemelidir. */
    cekim: '',
    cekimMesaj: ''
  };

  /* ---------- İlk yükleme onayı (P0-2) ----------
     Onay yalnızca kullanıcının AÇIK eylemiyle (bağlan formu / onay diyaloğu)
     verilir; oda ve yerel veri imzasına bağlanır. Veri değişirse ya da onay
     eskiyse geçersizdir: sonradan yüklenen veri kullanıcının gördüğü veri
     olmayabilir. */
  var ILK_YUKLEME_ONAY_MS = 10 * 60 * 1000;
  var ILK_YUKLEME_DIYALOG_ID = 'bulutIlkYuklemeDiyalog';
  var ilkOnay = null;
  var bekleyenOnay = null;
  /* "Boşluk kanıtı" bu oturumda çelişti (sayım>0 ama gövde boş: RLS gizliyor).
     Tekrar tekrar kanıt istemek sonsuz istek döngüsü üretirdi. */
  var kanitBasarisiz = false;

  /* F-3 KARARI: "bulut boş doğrulandı" kalıcı bir bayrak (eski
     `durum.boslukDogrulandi`) KALDIRILDI; yerine yalnızca yukarıdaki geçici
     `kanitBasarisiz` oturum işareti vardır.

     Gerekçe: sayım da RLS'ten geçtiği için "yıldız/0" yanıtı odanın gerçekten boş
     olduğunu kanıtlamaz (gizli satır olabilir). Kalıcı bir "boş" bayrağı,
     sonradan başka bir cihazın yazdığı satırı görünmez kılıp damgasız yazmaya
     izin vererek yanlış ezme riski üretirdi; ayrıca hiçbir kod yolu bu bayrağı
     OKUMUYORDU (yalnızca yazılıyordu). Bu yüzden doğrulama her akışta taze
     kanıt + tek kullanımlık onayla yeniden yapılır; yarışı birincil anahtar +
     INSERT politikası (409) ve yetki denetimi (403) durdurur. */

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
  /* Bu çekme turu yazmayı KENDİSİ denedi mi? tamCek, doğrulanmış satırı gövdeye
     katarak gonder() çağırdığında true olur. Çakışma sonrası çağıran aynı tur
     için ikinci bir yazma açmaz: aksi hâlde çek→yaz zinciri her seviyede bir
     kez daha tekrarlanır ve CAKISMA_DENEME bütçesi ikiye katlanır
     (1 + CAKISMA_DENEME yerine 7 PATCH). */
  var cekimdeYazmaDenendi = false;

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

  /* ---------- Yazma yetkisi (U-15 / H.8-B) -----------------------------
     Salt okunur roller (Görüntüleyici, OSGB Müdürü) yerel kayıt yapabilir
     ama ORTAK KAYDA YAZAMAZ: sunucu tarafında RLS bu yazmaları reddeder
     (isg_uye_yazar → yalnız yönetici/sistem yöneticisi/yetkili). İstemci bunu
     ÖNCEDEN bilir; yasak PATCH/POST/DELETE isteği hiç oluşturulmaz ve art
     arda 403 döngüsü doğmaz. OKUMA (SELECT) etkilenmez: görüntüleme sürer.

     R-1: OTURUM YOKSA DA YAZILMAZ. Giriş ekranında, oturum kapatıldıktan
     sonra ya da oturum süresi dolduğunda ortak kayda yazan hiçbir istek
     oluşmaz; okuma/yoklama sürer, yerel kayıt cihazda kalır. Böylece
     tarayıcıda imzalı oturum olmadan buluta veri iten bir yol kalmaz.

     Sunucu yine de 401/403 döndürürse (ör. üyelik yazma yetkisi kaldırıldı)
     durum `sunucuReddi` içinde hatırlanır ve AYNI oturumda yeniden yazma
     denenmez. 401 (kimlik doğrulanamadı) ile 403 (yetki yok) AYRI mesajlanır:
     biri "yeniden giriş yapın", diğeri "bu hesap yazamaz" demektir.

     Kayıt KAPSAMLIDIR: kimlik + rol + sunucu adresi + oda. Aynı kullanıcı
     başka bir odaya/adrese geçtiğinde eski red yeni bağlama taşınmaz; aksi
     hâlde bir odadaki 403 yüzünden sağlıklı bir oda da salt okunur görünürdü.
     Oturum kimliği/rolü değişince (başka kullanıcı girişi) kayıt sıfırlanır;
     başarılı bir yazma da kaydı temizler. */
  var sunucuReddi = { etkin: false, kimlik: '', mesaj: '', kod: 0 };

  function oturumAl() {
    var Y = ISG.yetki;
    if (!Y || typeof Y.oturum !== 'function') { return null; }
    try { return Y.oturum() || null; } catch (hata) { return null; }
  }

  /* Yazma izninin bağlı olduğu bağlam: kim yazıyor (ve hangi girişle), hangi
     sunucuya, hangi odaya. Sunucu reddi bu anahtarla eşleştirilir. Giriş
     damgası anahtarda olduğundan YENİDEN GİRİŞ yeni bir bağlam sayılır:
     yetkisi sonradan verilen kullanıcı, sayfayı yenilemek zorunda kalmadan
     yazabilir. */
  function yazmaKapsami(oturum, ayar) {
    var o = oturum || null;
    if (!o) { return ''; }
    var a = ayar || durum.ayar || {};
    return String(o.kullaniciId || '') + '|' + String(o.rol || '') + '|' +
      String(o.giris || '') + '|' + temizUrl(a.url) + '|' + temizOda(a.oda);
  }

  function oturumKimligi() { return yazmaKapsami(oturumAl(), durum.ayar); }

  /* 401 ile 403 ayrı anlatılır: ilki oturumun doğrulanamadığını (yeniden
     giriş), ikincisi hesabın yazma yetkisi olmadığını söyler. */
  function sunucuReddiMesaji(kod) {
    if (Number(kod) === 401) {
      return 'Sunucu oturumu doğrulayamadı (HTTP 401). Yeniden giriş yapın; ' +
        'değişiklikler yalnızca bu cihazda tutuluyor.';
    }
    return 'Sunucu bu hesabın ortak kayda yazmasına izin vermiyor (HTTP ' + kod + '). ' +
      'Değişiklikler yalnızca bu cihazda tutuluyor.';
  }

  /* H.8-C: KULLANICIYA GİDEN HATA METNİ TEK KAPIDAN geçer.
     Sunucudan gelen `message`, `hint`, `details` ve `code` alanları hiçbir
     koşulda buradan geçmez: bu alanlar API anahtarı, JWT, Bearer token,
     Supabase URL sorgu parametresi, kişisel veri ya da tablo/kolon ve RLS
     politika ayrıntısı taşıyabilir. HTML kaçışı bunları GİZLEMEZ; regex ile
     maskelemek de yeterli değildir (yeni alan adları sızar). Bu yüzden ham
     açıklama HİÇ gösterilmez. Programatik teşhis için yalnız hata sınıfı
     (`tur`) ve HTTP kodu (`durum`) korunur; metin sabittir:
       401 -> yeniden giriş, 403 -> yazma yetkisi yok (AYRI metinler),
       diğer HTTP -> genel ret metni, ağ -> bağlantı, zaman aşımı -> süre.

     H.8-C1 FAIL-CLOSED: `tur` alanı olmayan ya da TANINMAYAN hata
     nesnelerinde de ham `message` gösterilmez. Bu tür hatalar (ör. bir
     çalışma zamanı/depo hatası, farklı bir istemci sürümünün fırlattığı
     nesne) sunucu metni taşıyabilir; "yerel koddan gelmiştir" varsayımı
     güvenlik kararı olamaz. Tek istisna açıkça işaretlenmiş yerel
     hatalardır: `yerelHata()` ile üretilen `tur='yerel'` nesneleri ve
     yalnızca YEREL_MESAJLAR listesindeki sabit metinler gösterilir. */
  var YEREL_MESAJLAR = [
    'Bulut kaydı tanınmadı (işyerleri/personel dizileri yok).',
    'Bulutta eszamanli degisiklik var; tekrar deneyin.',
    'Önce bulut ayarlarını girin.',
    'Eşitleme sürüyor; birkaç saniye sonra yeniden deneyin.'
  ];

  /* Yerel (sunucudan GELMEYEN) sabit metinli hata. Metin bu dosyadaki bir
     sabittir; `tur='yerel'` işareti olmadan hiçbir hata metni gösterilmez. */
  function yerelHata(mesaj) {
    var hata = new Error(mesaj);
    hata.tur = 'yerel';
    return hata;
  }

  function guvenliHataMesaji(hata) {
    if (!hata) { return 'Bulut bağlantısı kurulamadı.'; }
    var nesne = typeof hata === 'object';
    var tur = nesne ? String(hata.tur || '') : '';
    if (tur === 'http') {
      var kod = Number(hata.durum || hata.kod || 0);
      if (kod === 401 || kod === 403) { return sunucuReddiMesaji(kod); }
      return 'Bulut isteği reddedildi (HTTP ' + (kod || '?') + '); hiçbir veri yazılmadı.';
    }
    if (tur === 'zaman_asimi') {
      return 'Bulut isteği zaman aşımına uğradı.';
    }
    if (tur === 'ag') {
      return 'Bulut sunucusuna ulaşılamadı. İnternet bağlantısını denetleyin.';
    }
    if (tur === 'destek_yok') {
      return 'Tarayıcı bulut bağlantısını desteklemiyor.';
    }
    if (tur === 'yerel') {
      var yerel = String(hata.message || '');
      for (var i = 0; i < YEREL_MESAJLAR.length; i += 1) {
        if (yerel === YEREL_MESAJLAR[i]) { return yerel; }
      }
      /* `tur='yerel'` olsa bile tanınmayan metin gösterilmez. */
      return 'Bulut isteğinde beklenmeyen bir hata oluştu; hiçbir veri yazılmadı.';
    }
    /* Tanınmayan / eksik `tur`: ham `message` ASLA gösterilmez. Programatik
       bilgi korunur: sayısal HTTP kodu varsa sınıflandırma metne yansır. */
    var bilinmeyenKod = nesne ? Number(hata.durum || hata.kod || 0) : 0;
    if (bilinmeyenKod === 401 || bilinmeyenKod === 403) {
      return sunucuReddiMesaji(bilinmeyenKod);
    }
    if (bilinmeyenKod) {
      return 'Bulut isteği reddedildi (HTTP ' + bilinmeyenKod + '); hiçbir veri yazılmadı.';
    }
    return 'Bulut isteğinde beklenmeyen bir hata oluştu; hiçbir veri yazılmadı.';
  }

  /* { izinli, kod, rol, mesaj } döner.
     kod: '' (yazabilir) | 'oturum-yok' | 'salt-okunur' (rol gereği) |
          'sunucu-reddi' (401/403) */
  function yazmaDurumu() {
    var Y = ISG.yetki;
    var o = oturumAl();
    /* Oturum/kapsam değiştiyse eski 401/403 kaydı bu bağlama taşınmaz. */
    if (sunucuReddi.etkin && sunucuReddi.kimlik !== yazmaKapsami(o, durum.ayar)) {
      sunucuReddi = { etkin: false, kimlik: '', mesaj: '', kod: 0 };
    }

    /* R-1: imzalı oturum yoksa ortak kayda yazılmaz (okuma etkilenmez). */
    if (!o) {
      return {
        izinli: false,
        kod: 'oturum-yok',
        rol: '',
        mesaj: 'Buluta yazmak için oturum açın: oturum yokken değişiklikler yalnızca ' +
          'bu cihazda tutulur, ortak kayda yazılmaz.'
      };
    }

    if (Y && typeof Y.rolTanimi === 'function') {
      var tanim = Y.rolTanimi(o.rol);
      if (tanim && tanim.saltOkunur) {
        return {
          izinli: false,
          kod: 'salt-okunur',
          rol: tanim.ad || '',
          mesaj: (tanim.ad || 'Bu rol') + ' salt okunur: değişiklikler yalnızca bu cihazda tutulur, ' +
            'ortak kayda yazılmaz.'
        };
      }
    }

    if (sunucuReddi.etkin) {
      return { izinli: false, kod: 'sunucu-reddi', rol: '', mesaj: sunucuReddi.mesaj };
    }

    return { izinli: true, kod: '', rol: '', mesaj: '' };
  }

  /* F-2: YAZMA ÖN DENETİMİ — tek kapı.
     Oturum yokken, salt okunur rolde ya da sunucu 401/403 döndürdükten sonra
     hiçbir yazma isteği OLUŞTURULMAZ ve ilk yükleme onayı da SORULMAZ:
     kullanıcıya yapılamayacak bir işlem onaylatılmaz. Yerel veri korunur
     (silinmez): `yerelBekleyen` işaretlenir, `cekim` durumu "yetki_yok" olur.
     Dönüş: true = yazma engellendi.

     Neden `gonder()` denetimi yetmiyor? `onayCevapla()` onay diyaloğundan
     sonra `ilkYuklemeYap()`ı DOĞRUDAN çağırır; kullanıcı diyaloğu görürken
     oturum kapanmış ya da salt okunur hâle gelmiş olabilir. Aynı kapı
     `ilkYuklemeYap()` ve `ilkYaz()` içinde de çağrılır, böylece POST'a giden
     bütün yollar kapalıdır. */
  function yazmaEngeli() {
    var yetki = yazmaDurumu();
    if (yetki.izinli) { return false; }
    /* R-1: oturum yokluğu GEÇİCİDİR (kullanıcı birazdan giriş yapabilir).
       Bekleyen değişiklik işareti bu yüzden SİLİNMEZ; silinseydi girişten
       sonra yerel değişiklik sessizce buluta hiç gönderilmezdi. Rol/401/403
       engeli ise oturum boyunca kalıcıdır: orada `kirli` temizlenir ki her
       yoklama turu aynı isteği yeniden denemesin. */
    if (yetki.kod !== 'oturum-yok') { durum.kirli = false; }
    durum.yerelBekleyen = true;
    kaydetDurum();
    cekimAyarla('yetki_yok', yetki.mesaj ||
      'Bu hesap ortak kayda yazamaz; değişiklikler yalnızca bu cihazda tutuluyor.');
    asama('hazir');
    return true;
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
      yerelBekleyen: durum.yerelBekleyen,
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

    /* U-15 / R-1: yazma kapalıyken bulut YALNIZ okunur. Arayüz bunu açıkça
       yazar; "kaydedildi" izlenimi vermez, yerel kaydın cihazda kaldığını
       söyler. Oturum yokluğu ayrı etiketlenir: kullanıcı giriş yapması
       gerektiğini görebilsin. */
    var yetki = yazmaDurumu();
    if (yetki.kod === 'oturum-yok') {
      return {
        asama: 'hazir',
        metin: 'Bulut salt okunur · oturum yok',
        ayrinti: 'Oda: ' + ayar.oda +
          ' · oturum açılmadan ortak kayda yazılmaz' +
          (durum.yerelBekleyen ? ' · gönderilmeyi bekleyen değişiklik var' : ''),
        hata: false,
        yazmaKapali: true,
        yazmaKodu: yetki.kod,
        kimlikten: !!durum.kimlikten
      };
    }
    if (!yetki.izinli) {
      return {
        asama: 'hazir',
        metin: 'Bulut salt okunur · yerel kayıt',
        ayrinti: 'Oda: ' + ayar.oda +
          (yetki.kod === 'sunucu-reddi'
            ? ' · sunucu yazmayı reddetti (' + (sunucuReddi.kod || 403) + ')'
            : ' · ' + (yetki.rol ? yetki.rol + ' salt okunur' : 'bu rol salt okunur')) +
          ' · değişiklikler yalnızca bu cihazda' +
          (durum.yerelBekleyen ? ' (buluta gönderilmedi)' : ''),
        hata: false,
        yazmaKapali: true,
        yazmaKodu: yetki.kod,
        kimlikten: !!durum.kimlikten
      };
    }

    /* P0-2: "Bulut kayıt açık" demek "veri güncel" demek değildir. İlk yükleme
       onayı bekleniyorsa arayüz bunu açıkça yazar: kullanıcı yüklemenin
       YAPILMADIĞINI görür, "kaydedildi" izlenimi doğmaz. */
    if (durum.cekim === 'onay_bekliyor' || durum.cekim === 'onay_verilmedi') {
      return {
        asama: 'hazir',
        metin: 'Bulut boş · ilk yükleme onayı bekliyor',
        ayrinti: 'Oda: ' + ayar.oda +
          (durum.kimlikten ? ' · site varsayılanı' : '') + ' · ' +
          (durum.cekimMesaj || 'Bu cihazdaki veriler buluta yüklenmedi.'),
        hata: false,
        ilkYuklemeBekliyor: true,
        cekim: durum.cekim,
        kimlikten: !!durum.kimlikten
      };
    }

    /* Bulutun durumu doğrulanamadı: hiçbir yazma yapılmadı, yerel veri duruyor.
       Bu, "bağlantı hatası" değildir; sunucu yanıt verdi ama okunamadı/kanıt yok. */
    if (durum.cekim === 'bos_dogrulanamadi' || durum.cekim === 'yetki_yok' ||
        durum.cekim === 'bozuk_yanit' || durum.cekim === 'bozuk_kayit' ||
        durum.cekim === 'yazma_belirsiz') {
      return {
        asama: 'hazir',
        metin: 'Bulut durumu doğrulanamadı · yerel kayıt',
        ayrinti: 'Oda: ' + ayar.oda +
          (durum.kimlikten ? ' · site varsayılanı' : '') + ' · ' +
          (durum.cekimMesaj || 'Bulut durumu doğrulanamadı; hiçbir veri yazılmadı.'),
        hata: false,
        cekim: durum.cekim,
        kimlikten: !!durum.kimlikten
      };
    }

    /* P1-1 / B-2: gövde iz sınırı aşıldığında yazma DURUR (fail-closed,
       bkz. kosulluYaz → `denetim_siniri`) ama eşitleme akışının genel aşaması
       'hazir' kalır. Bu dal olmadan arayüz "Bulut kayıt açık" yazıyordu:
       kullanıcı yazmanın durduğunu göremiyordu. Metin kapasiteyi AÇIKÇA
       söyler; `hata: true` kalıcı uyarı yüzeylerini (durum çubuğu, bulut
       paneli, raporlar) devreye alır. Aşama değişmez: okuma/yoklama sürer. */
    if (durum.cekim === 'denetim_siniri') {
      return {
        asama: 'hazir',
        metin: 'Bulut yazımı durdu · ' + DENETIM_GOVDE_SINIRI + ' kayıt iz sınırı aşıldı',
        ayrinti: 'Oda: ' + ayar.oda +
          (durum.kimlikten ? ' · site varsayılanı' : '') + ' · ' +
          (durum.cekimMesaj ||
            ('Ortak denetim izi gövde sınırını (' + DENETIM_GOVDE_SINIRI + ' kayıt) aşıyor; ' +
              'kayıtlar sessizce kırpılmadı, hiçbir veri yazılmadı.')),
        hata: true,
        cekim: durum.cekim,
        kimlikten: !!durum.kimlikten
      };
    }

    var saat = zamanMetni(durum.sonGonderme || durum.sonCekme);
    return {
      asama: 'hazir',
      metin: 'Bulut kayıt açık' + (saat ? ' · ' + saat : ''),
      ayrinti: 'Oda: ' + ayar.oda +
        (durum.kimlikten ? ' · site varsayılanı' : '') +
        (durum.kirli || durum.yerelBekleyen ? ' · bekleyen değişiklik var' : ''),
      hata: false,
      cekim: durum.cekim,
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

  /* P0-2: çekme/yazma sonucu sınıflandırılmışsa korunur; geçici hata
     etiketleri (boş doğrulanamadı, onay bekliyor, bozuk yanıt...) yeni
     sağlıklı turda temizlenir. */
  var GECICI_CEKIM = {
    bulut_bos: true, bos_dogrulanamadi: true, onay_bekliyor: true,
    onay_verilmedi: true, bozuk_yanit: true, bozuk_kayit: true,
    ag_hatasi: true, zaman_asimi: true, http_hatasi: true, destek_yok: true
  };

  function hataDurumu(hata, sessiz) {
    durum.asama = 'hata';
    /* P0-2: hata türü kaydedilir. Hiçbir hata "bulut boş" anlamına gelmez;
       yazma sonucu belirsizse (yazma_belirsiz) o etiket korunur. */
    if (durum.cekim !== 'yazma_belirsiz') {
      if (yetkiHatasiMi(hata)) {
        durum.cekim = 'yetki_yok';
        durum.cekimMesaj = 'Sunucu bu hesabın ortak kaydı okumasına/yazmasına izin vermiyor (HTTP ' +
          hata.durum + '); hiçbir veri yazılmadı.';
      } else if (hata && hata.tur === 'zaman_asimi') {
        durum.cekim = 'zaman_asimi';
        durum.cekimMesaj = 'Bulut isteği zaman aşımına uğradı; hiçbir veri yazılmadı.';
      } else if (hata && hata.tur === 'ag') {
        durum.cekim = 'ag_hatasi';
        durum.cekimMesaj = 'Bulut sunucusuna ulaşılamadı; hiçbir veri yazılmadı.';
      } else if (hata && hata.tur === 'destek_yok') {
        durum.cekim = 'destek_yok';
        durum.cekimMesaj = 'Tarayıcı bulut bağlantısını desteklemiyor; hiçbir veri yazılmadı.';
      } else if (hata && hata.tur === 'http') {
        durum.cekim = 'http_hatasi';
        durum.cekimMesaj = 'Bulut isteği reddedildi (HTTP ' + hata.durum + '); hiçbir veri yazılmadı.';
      }
    }
    ardicHata = Math.min(8, ardicHata + 1);
    atlananTick = 0;
    ATLAMA_HEDEFI = atlamaHedefi();
    durum.hata = guvenliHataMesaji(hata);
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

  /* Tek bir HTTP turu. SÖZLEŞME (P0-2):
     - Başarılı yanıt (2xx): { tamam:true, kod, govde, metin, bos, basliklar, sayi() }
       `govde`, metin JSON değilse null olur; bu bir HATA DEĞİLDİR. Böylece
       çağıran "okundu ama geçersiz" ile "boş" arasında ayrım yapabilir.
     - HTTP hatası: Error, .tur='http', .durum/.kod = HTTP kodu.
     - Ağ hatası: Error, .tur='ag'. Zaman aşımı: Error, .tur='zaman_asimi'.
     Hiçbir durumda boş/bozuk gövde sessizce "başarılı" sayılmaz: doğrulama
     çağıranın işidir ve yanlış tarafa yazma yapılmaz. */
  function istek(yol, secenekler) {
    var secenek = secenekler || {};
    if (typeof global.fetch !== 'function') {
      var destek = new Error('Tarayıcı bulut bağlantısını desteklemiyor.');
      destek.tur = 'destek_yok';
      return Promise.reject(destek);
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
        var ham = typeof metin === 'string' ? metin : '';
        var cozulen = null;
        if (ham.trim()) {
          try { cozulen = JSON.parse(ham); } catch (hata) { cozulen = null; }
        }
        if (!yanit.ok) {
          /* H.8-C: sunucunun `message`/`hint`/`details`/`code` alanları
             BURADA HİÇ OKUNMAZ. Bu alanlar API anahtarı, JWT, Bearer token,
             Supabase URL sorgu parametresi, kişisel veri ya da tablo/kolon ve
             RLS politika ayrıntısı taşıyabilir; `Error.message` üzerinden
             kullanıcıya (bildirim, durum ayrıntısı) sızarlar. Kullanıcıya
             giden metin sabittir; yalnız sınıf (`tur`) ve HTTP kodu (`durum`,
             `kod`) programatik teşhis için korunur. Gövde yine çözülür ki
             2xx yolu (`govde`) değişmesin. */
          var ret = new Error('Bulut isteği reddedildi (HTTP ' + yanit.status + ').');
          /* HTTP kodu çağırana taşınır: yazma reddi (401/403) ayrı ele alınır,
             ağ hatası gibi sonsuz yeniden denenmez (U-15). */
          ret.tur = 'http';
          ret.durum = yanit.status;
          ret.kod = yanit.status;
          throw ret;
        }
        var baslikNesnesi = yanit.headers || null;
        return {
          tamam: true,
          kod: yanit.status || 200,
          govde: cozulen,
          metin: ham,
          bos: ham.trim() === '',
          basliklar: baslikNesnesi,
          sayi: function (ad) {
            if (!baslikNesnesi || typeof baslikNesnesi.get !== 'function') { return ''; }
            try { return String(baslikNesnesi.get(ad) || ''); } catch (hata) { return ''; }
          }
        };
      }, function (hata) {
        /* Yanıt geldi ama gövdesi okunamadı: içerik BİLİNMİYOR. */
        var okunamadi = new Error('Bulut yanıtı okunamadı.');
        okunamadi.tur = hata && hata.name === 'AbortError' ? 'zaman_asimi' : 'ag';
        throw okunamadi;
      });
    }, function (hata) {
      global.clearTimeout(zamanlayici);
      if (hata && hata.tur) { throw hata; }
      if (hata && hata.name === 'AbortError') {
        var asim = new Error('Bulut isteği zaman aşımına uğradı.');
        asim.tur = 'zaman_asimi';
        throw asim;
      }
      var ag = new Error('Bulut sunucusuna ulaşılamadı. İnternet bağlantısını denetleyin.');
      ag.tur = 'ag';
      throw ag;
    });
  }

  /* Yanıt gövdesinden kayıt dizisi: yalnızca gerçekten dizi ise döner.
     2xx + dizi olmayan gövde (boş yanıt, HTML hata sayfası, {"message":...})
     "bulut boş" DEĞİLDİR; çağıran bunu "okunamadı" saymalıdır. */
  function govdeDizisi(sonuc) {
    if (!sonuc || sonuc.tamam !== true) { return null; }
    return Array.isArray(sonuc.govde) ? sonuc.govde : null;
  }

  /* PostgREST sayım başlığı: "0-0/1" → 1, yıldız/0 → 0, yıldız/yıldız → null.
     DİKKAT (H.6-C/F-1): bu başlık RLS'ten ETKİLENİR. `count=exact` yalnızca
     OTURUMUN GÖREBİLDİĞİ satırları sayar; yıldız/0 yanıtı "oda boş" demek
     DEĞİLDİR, "bu hesap için görünür satır yok" demektir. Bu yüzden sayı
     yalnızca ERKEN bir kontrol içindir; üyelik ya da yazma hakkı kanıtı
     değildir. Gerçek koruma birincil anahtar (oda) + INSERT politikasıdır:
     yarışı kaybeden yazma 409, yetkisiz yazma 403 alır ve hiçbir satır
     ezilmez. 409/403 bu akışın PARÇASIDIR, beklenmeyen bir hata değildir. */
  function sayiBasligi(sonuc) {
    var ham = sonuc && typeof sonuc.sayi === 'function' ? sonuc.sayi('content-range') : '';
    if (!ham) { return null; }
    var parca = String(ham).split('/');
    if (parca.length !== 2) { return null; }
    var toplam = parca[1].trim();
    if (!toplam || toplam === '*') { return null; }
    var sayi = Number(toplam);
    return isFinite(sayi) ? sayi : null;
  }

  function yetkiHatasiMi(hata) {
    return !!(hata && hata.tur === 'http' && (hata.durum === 401 || hata.durum === 403));
  }

  /* Ağ/zaman aşımı: yazma sunucuda UYGULANMIŞ OLABİLİR (belirsiz durum). */
  function agHatasiMi(hata) {
    return !!(hata && (hata.tur === 'ag' || hata.tur === 'zaman_asimi'));
  }

  /* Çekme turunun sonucunu kaydeder ve arayüze yayınlar. */
  function cekimAyarla(cekim, mesaj) {
    durum.cekim = cekim || '';
    durum.cekimMesaj = mesaj || '';
    kaydetDurum();
    bildir();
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

  /* ---------- Bulutun boş olduğunun ERKEN KONTROLÜ (P0-2, F-1) ----------
     `200 + []` tek başına kanıt DEĞİLDİR: RLS satırı gizliyorsa PostgREST yine
     boş dizi döner. Bu yüzden sayım başlığı (Prefer: count=exact) istenir.

     AMA sayım da RLS'ten geçer (F-1): dönen toplam yalnızca OTURUMUN GÖREBİLDİĞİ
     satırları sayar. Sonuç:
       · yıldız/0 → "bu hesap için görünür satır yok" (oda boş olmayabilir),
       · sayı>0  → kesin olarak "görünür satır var, yazma" DEĞİL,
       · başlık okunamadı → hiç yazma (güvenli taraf).
     Bu istek bir ERKEN KONTROLDÜR: üyelik ya da yazma hakkı KANITI değildir,
     yalnızca damgasız yazmayı geciktirir. Nihai güvence sunucudadır: birincil
     anahtar (oda) + INSERT politikası → yarışan yazma 409, yetkisiz yazma 403;
     iki durumda da mevcut satır EZİLMEZ. İstemci 409'u çek-birleştir ile,
     403'ü "salt okunur" durumuyla karşılar. */
  function boslukKaniti() {
    if (!hazirMi()) { return Promise.resolve(null); }
    return istek('?oda=eq.' + encodeURIComponent(durum.ayar.oda) + '&select=oda&limit=1', {
      prefer: 'count=exact'
    }).then(function (sonuc) {
      var satirlar = govdeDizisi(sonuc);
      if (!satirlar) { return null; }
      return { satirVar: satirlar.length > 0, toplam: sayiBasligi(sonuc) };
    }).catch(function () { return null; });
  }

  /* Yerelde buluta gönderilecek kayıt var mı? Onay yalnızca gerektiğinde
     sorulur; boş bir cihaz için kullanıcı rahatsız edilmez. */
  function yerelVeriVarMi() {
    var veri = null;
    try {
      veri = ISG.depo && typeof ISG.depo.al === 'function' ? ISG.depo.al() : null;
    } catch (hata) { veri = null; }
    if (!veri) { return false; }
    for (var i = 0; i < GOVDE_ALANLARI.length; i += 1) {
      var alan = GOVDE_ALANLARI[i];
      if (Array.isArray(veri[alan]) && veri[alan].length > 0) { return true; }
    }
    return false;
  }

  /* Onayı bağlayan imza: gönderilecek gövdenin uzunluğu + zayıf sağlama.
     Kriptografik değildir; amaç "onaydan sonra veri değişti mi" sorusunu
     yakalamaktır (eski onay yeni veriye taşınmaz). */
  function veriImzasi() {
    var metin = '';
    try { metin = JSON.stringify(gonderiGovdesi()); } catch (hata) { return ''; }
    var ozet = 0;
    for (var i = 0; i < metin.length; i += 1) {
      ozet = (ozet * 31 + metin.charCodeAt(i)) % 2147483647;
    }
    return metin.length + ':' + ozet;
  }

  function onayVer(kaynak) {
    ilkOnay = {
      oda: durum.ayar ? durum.ayar.oda : '',
      imza: veriImzasi(),
      zaman: new Date().toISOString(),
      kaynak: kaynak || 'kullanici'
    };
    return ilkOnay;
  }

  function onayTuket() { ilkOnay = null; }

  function onayGecerliMi() {
    if (!ilkOnay || !durum.ayar) { return false; }
    if (ilkOnay.oda !== durum.ayar.oda) { onayTuket(); return false; }
    var baslangic = new Date(ilkOnay.zaman).getTime();
    var yas = Date.now() - baslangic;
    if (!isFinite(yas) || yas < 0 || yas > ILK_YUKLEME_ONAY_MS) { onayTuket(); return false; }
    if (ilkOnay.imza !== veriImzasi()) { onayTuket(); return false; }
    return true;
  }

  /* ---------- İlk yükleme onay diyaloğu ----------
     Sayfadaki mevcut `dialog.onay-diyalog` deseniyle aynı sınıflar kullanılır.
     Varsayılan seçenek VAZGEÇ'tir: Enter/Esc veri yüklemez. */
  function onayDiyaloguKaldir() {
    var belge = global.document;
    if (!belge || typeof belge.getElementById !== 'function') { return; }
    var eski = belge.getElementById(ILK_YUKLEME_DIYALOG_ID);
    if (eski && eski.parentNode) { eski.parentNode.removeChild(eski); }
  }

  function onayDiyaloguKapat(kutu) {
    if (!kutu) { return; }
    try {
      if (typeof kutu.close === 'function') { kutu.close(); }
      else if (typeof kutu.removeAttribute === 'function') { kutu.removeAttribute('open'); }
    } catch (hata) { /* yok say */ }
    try {
      if (kutu.parentNode) { kutu.parentNode.removeChild(kutu); }
    } catch (hata) { /* yok say */ }
  }

  function onayCevapla(kutu, cevap) {
    if (!bekleyenOnay || bekleyenOnay.kutu !== kutu) { return; }
    var kayit = bekleyenOnay;
    bekleyenOnay = null;
    onayDiyaloguKapat(kutu);
    if (!cevap) {
      onayTuket();
      cekimAyarla('onay_verilmedi',
        'İlk yükleme kullanıcı tarafından onaylanmadı; hiçbir veri buluta yazılmadı.');
      asama('hazir');
      kayit.coz(false);
      return;
    }
    /* Onay ANLIK verilir: veri/oda sonradan değişirse geçersiz olur. */
    onayVer('kullanici');
    /* Onay beklerken istek kilidi tutuluyordu; bırakılır ve ilk yükleme
       baştan (kanıt + onay denetimiyle) yürür. */
    istekSuruyor = false;
    kayit.coz(ilkYuklemeYap(kayit.sessiz));
  }

  function onayDiyaloguKur(sessiz) {
    var belge = global.document;
    if (!belge || typeof belge.createElement !== 'function' || !belge.body) { return null; }
    onayDiyaloguKaldir();

    var kutu = belge.createElement('dialog');
    kutu.id = ILK_YUKLEME_DIYALOG_ID;
    kutu.className = 'onay-diyalog ilk-yukleme-diyalog';

    var baslik = belge.createElement('h2');
    baslik.textContent = 'Bu cihazdaki veriler buluta yüklensin mi?';

    var aciklama = belge.createElement('p');
    aciklama.textContent = 'Ortak kayıt (oda: ' + ((durum.ayar && durum.ayar.oda) || '') +
      ') boş görünüyor. Devam ederseniz BU CİHAZDAKİ kayıtlar, açık olan oturumun hesabıyla ' +
      'ortak kayda yazılır. Onay bu cihazdaki veri kümesine bağlıdır ve yalnızca bir kez ' +
      'kullanılır: veri değişirse yeniden sorulur. Vazgeçerseniz hiçbir veri yüklenmez; ' +
      'çalışma yerel kayıtla sürer.';

    var alt = belge.createElement('div');
    alt.className = 'onay-dugme';

    var vazgec = belge.createElement('button');
    vazgec.type = 'button';
    vazgec.textContent = 'Vazgeç';
    vazgec.setAttribute('data-secim', 'vazgec');

    var yukle = belge.createElement('button');
    yukle.type = 'button';
    yukle.textContent = 'Buluta yükle';
    yukle.className = 'birincil';
    yukle.setAttribute('data-secim', 'yukle');

    vazgec.addEventListener('click', function () { onayCevapla(kutu, false); });
    yukle.addEventListener('click', function () { onayCevapla(kutu, true); });
    kutu.addEventListener('cancel', function (olay) {
      if (olay && typeof olay.preventDefault === 'function') { olay.preventDefault(); }
      onayCevapla(kutu, false);
    });

    alt.appendChild(vazgec);
    alt.appendChild(yukle);
    kutu.appendChild(baslik);
    kutu.appendChild(aciklama);
    kutu.appendChild(alt);
    belge.body.appendChild(kutu);

    var kayit = { kutu: kutu, sessiz: !!sessiz, coz: null, soz: null };
    kayit.soz = new Promise(function (coz) { kayit.coz = coz; });
    bekleyenOnay = kayit;

    try {
      if (typeof kutu.showModal === 'function') { kutu.showModal(); }
      else { kutu.setAttribute('open', ''); }
    } catch (hata) {
      kutu.setAttribute('open', '');
    }
    /* Varsayılan odak "Vazgeç"te: yanlışlıkla Enter'a basmak veri yüklemez. */
    try { vazgec.focus(); } catch (hata) { /* yok say */ }
    return kutu;
  }

  /* Kullanıcıya onay sorar. sessiz (otomatik) turda diyalog AÇILMAZ: kullanıcı
     istemeden açılan pencere ve arka planda yazma olmaz. */
  function onaySor(sessiz) {
    if (sessiz) {
      cekimAyarla('onay_bekliyor',
        'Bulut boş görünüyor; ilk yükleme için onay bekleniyor. Veriler yalnızca bu cihazda.');
      asama('hazir');
      return Promise.resolve(false);
    }
    if (bekleyenOnay) { return bekleyenOnay.soz; }
    if (!onayDiyaloguKur(sessiz)) {
      /* Arayüz yok (arka plan/otomasyon): onay alınamaz → yazma yok. */
      cekimAyarla('onay_verilmedi',
        'İlk yükleme için onay alınamadı (arayüz yok); hiçbir veri yazılmadı.');
      asama('hazir');
      return Promise.resolve(false);
    }
    return bekleyenOnay.soz;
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
      throw yerelHata('Bulut kaydı tanınmadı (işyerleri/personel dizileri yok).');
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

  /* `denetim` verilirse giden gövdedeki iz bu dizi olur (MC-3 Faz 0-B: yerel iz
     ile son doğrulanmış bulut izinin birleşimi). Verilmezse yerel iz kullanılır;
     böylece onay imzası (veriImzasi) ve ilk yükleme (POST) gövdesi değişmez. */
  function gonderiGovdesi(denetim) {
    var veri = ISG.depo.al() || {};
    var kopya = {};
    GOVDE_ALANLARI.forEach(function (alan) {
      if (veri[alan] !== undefined) { kopya[alan] = veri[alan]; }
    });
    if (Array.isArray(denetim)) { kopya.denetim = denetim; }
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

  /* ---------- Faz 0-B: yazma öncesi güncel satır (MC-3) ----------
     Giden gövde yerel depodan üretilir. Yerel `denetim` izi yerel-only olduğu
     için gövde yalnız yerel izi taşırsa, BAŞKA cihazların buluta yazdığı iz
     kayıtları koşullu PATCH ile ezilir. Bu yüzden yazmadan hemen önce güncel
     satır okunur, doğrulanır ve yalnız GİDEN GÖVDEDE yerel izle birleştirilir.

     Sınırlar (kullanıcı onaylı tasarım):
     - Uzak iz kayıtları yerel depoya YAZILMAZ (K-2: denetim = yerel-only).
     - Çakışma denetimi DEĞİŞMEZ: yetkili makam CAS'tır
       (`guncelleme=eq.<görülen>`). GET ile PATCH arasında satır değişirse
       sunucu 0 satır döner; istemci çekip birleştirir ve gövdeyi YENİDEN kurar.
       Böylece eski/doğrulanmamış gövde ikinci kez gönderilmez.
     - GET başarısız, oda uyuşmuyor, şema ya da zaman damgası geçersizse
       hiçbir yazma yapılmaz (fail-closed), yerel veri korunur. */

  /* Gövdedeki izin üst sınırı: yerel sözleşme cihaz başına 400 kayıttır; gövde
     birkaç cihazın izini taşıyabilsin diye 4 katı tutulur. Sınır AŞILIRSA
     kayıtlar sessizce kırpılmaz: çağıran açık bir kapasite hatası üretir ve
     hiçbir veri yazılmaz (bkz. kosulluYaz → `denetim_siniri`). */
  var DENETIM_YEREL_SINIRI = 400;
  var DENETIM_GOVDE_SINIRI = DENETIM_YEREL_SINIRI * 4;
  /* `guncelleme` sözleşmesi ISO 8601'dir. Kesirli saniye 1–9 hane olabilir
     (PostgreSQL mikrosaniye = 6 hane, JS `toISOString()` = 3 hane) ve bölge
     `Z` ya da `±ss:dd` yazılır. Eski dar kalıp (yalnız 3 hane) sunucunun
     döndürdüğü GEÇERLİ damgayı "geçersiz" sayıp koşullu yazmayı kilitliyordu. */
  var ISO_ZAMAN_KALIBI = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;

  /* Damganın milisaniye değeri; kalıba uymayan damga NaN döner ve CAS referansı
     olarak KULLANILMAZ. */
  function zamanAni(deger) {
    var metin = String(deger === undefined || deger === null ? '' : deger);
    if (!ISO_ZAMAN_KALIBI.test(metin)) { return NaN; }
    var an = Date.parse(metin);
    return isNaN(an) ? NaN : an;
  }

  /* İki damga AYNI satır sürümünü mü gösteriyor? Önce ham metin karşılaştırılır
     (CAS referansı sunucudan gelen dizedir). Aynı an farklı yazımla gelebilir
     (`.123Z` ↔ `.123000+00:00`): bu durumda yalnız ikisi de GEÇERLİ ISO ise an
     karşılaştırılır. Geçersiz damga asla "eşit" sayılmaz. */
  function zamanEsitMi(a, b) {
    var x = String(a === undefined || a === null ? '' : a);
    var y = String(b === undefined || b === null ? '' : b);
    if (!x || !y) { return false; }
    if (x === y) { return true; }
    var ax = zamanAni(x);
    var ay = zamanAni(y);
    return !isNaN(ax) && ax === ay;
  }

  /* Yeni yazma damgası. Aynı milisaniyeye iki yazma düşerse damga DEĞİŞMEZ ve
     "yazdım ama damga ilerlemedi" durumu doğar; bu yüzden yeni damga, yazma
     öncesi doğrulanan damgadan KESİNLİKLE sonradır. */
  function yeniZamanDamgasi(onceki) {
    var simdi = Date.now();
    var eski = zamanAni(onceki);
    if (!isNaN(eski) && simdi <= eski) { simdi = eski + 1; }
    return new Date(simdi).toISOString();
  }

  /* Yazma öncesi okuma yolu: oda süzgeci + doğrulama için gereken üç alan. */
  function yazmaYolu() {
    return '?oda=eq.' + encodeURIComponent(durum.ayar.oda) + '&select=oda,veri,guncelleme';
  }

  /* Satır yazma için güvenli mi? null = doğrulanamadı (yazma yapılmaz). */
  function yazmaSatiriniDogrula(satir) {
    if (!satir || typeof satir !== 'object' || Array.isArray(satir)) { return null; }
    /* Oda alanı döndüyse İSTENEN oda olmak zorunda. PostgREST bazı yanıtlarda
       alanı döndürmeyebilir; o durumda süzgeç yolu esastır (aşağıdaki GET). */
    if (satir.oda !== undefined && satir.oda !== null &&
        String(satir.oda) !== String(durum.ayar.oda)) { return null; }
    if (!satir.veri || typeof satir.veri !== 'object' || Array.isArray(satir.veri)) { return null; }
    var uzak = String(satir.guncelleme || '');
    if (!ISO_ZAMAN_KALIBI.test(uzak)) { return null; }
    var denetim = satir.veri.denetim;
    /* Eksik/boş iz kabul edilir (eski satırlar); YANLIŞ TİP kabul edilmez. */
    if (denetim !== undefined && denetim !== null && !Array.isArray(denetim)) { return null; }
    return { guncelleme: uzak, denetim: Array.isArray(denetim) ? denetim : [] };
  }

  /* Kanonik metin: anahtar sırasından BAĞIMSIZ içerik imzası. Dizi sırası
     KORUNUR (iz sırası anlamlıdır). Çözümlenemeyen değer (fonksiyon, sembol,
     BigInt, döngüsel yapı) SESSİZCE atlanmaz: hata fırlatılır ve çağıran hiçbir
     veri yazmaz — böylece iki farklı kayıt aynı imzaya çökertilmez. */
  function kanonikMetin(deger, gorulen) {
    /* `undefined` ve null gövdeye aynı şekilde (null) gider: imza da aynı. */
    if (deger === null || deger === undefined) { return 'null'; }
    var tur = typeof deger;
    if (tur === 'string') { return JSON.stringify(deger); }
    if (tur === 'number') {
      /* JSON'da NaN/Infinity de null olur: imza gövdeye sadık kalır. */
      return isFinite(deger) ? String(deger) : 'null';
    }
    if (tur === 'boolean') { return deger ? 'true' : 'false'; }
    if (tur !== 'object') {
      throw yerelHata('Denetim izi çözümlenemedi (desteklenmeyen değer); hiçbir veri yazılmadı.');
    }
    var zincir = gorulen || [];
    if (zincir.indexOf(deger) !== -1) {
      throw yerelHata('Denetim izi çözümlenemedi (döngüsel yapı); hiçbir veri yazılmadı.');
    }
    zincir.push(deger);
    try {
      var parcalar = [];
      var i;
      if (Array.isArray(deger)) {
        for (i = 0; i < deger.length; i += 1) {
          parcalar.push(kanonikMetin(deger[i], zincir));
        }
        return '[' + parcalar.join(',') + ']';
      }
      var anahtarlar = Object.keys(deger).sort();
      for (i = 0; i < anahtarlar.length; i += 1) {
        var alt = deger[anahtarlar[i]];
        /* JSON.stringify da `undefined` alanları atlar: iki taraf aynı imzayı
           üretsin diye burada da atlanır. */
        if (alt === undefined) { continue; }
        parcalar.push(JSON.stringify(anahtarlar[i]) + ':' + kanonikMetin(alt, zincir));
      }
      return '{' + parcalar.join(',') + '}';
    } finally {
      zincir.pop();
    }
  }

  /* Yerel + uzak iz birleşimi.
     - Aynı `id` iki tarafta varsa YEREL kayıt kazanır (bu cihazın izi ezilmez).
     - Kimliksiz kayıtlar KANONİK içerik imzasıyla tekilleştirilir: anahtar
       sırası farklı ama içeriği aynı iki kayıt gövdeye iki kez girmez. Eski
       `JSON.stringify` imzası anahtar sırasına duyarlıydı; aynı kayıt her turda
       "yeni" görünüp gövdeyi şişiriyordu.
     - Sıra deterministiktir: en yeni `tarih` başta; eşitlikte `id`, sonra
       kanonik imza — iki cihaz aynı birleşim için aynı sırayı üretir.
     - Gövde sınırı aşılırsa `tasma: true` döner; kayıtlar SESSİZCE KIRPILMAZ. */
  function denetimBirlestir(yerelListe, uzakListe) {
    var birlesik = [];
    var gorulen = {};
    function ekle(kayit) {
      var imza = kanonikMetin(kayit);
      var nesne = !!kayit && typeof kayit === 'object' && !Array.isArray(kayit);
      var anahtar = (nesne && kayit.id) ? 'i:' + String(kayit.id) : 'j:' + imza;
      if (gorulen[anahtar]) { return; }
      gorulen[anahtar] = true;
      birlesik.push({ kayit: kayit, imza: imza });
    }
    (Array.isArray(yerelListe) ? yerelListe : []).forEach(ekle);
    (Array.isArray(uzakListe) ? uzakListe : []).forEach(ekle);
    birlesik.sort(function (a, b) {
      var ka = a.kayit;
      var kb = b.kayit;
      var ta = (ka && typeof ka === 'object' && ka.tarih) ? String(ka.tarih) : '';
      var tb = (kb && typeof kb === 'object' && kb.tarih) ? String(kb.tarih) : '';
      if (ta !== tb) { return ta < tb ? 1 : -1; }
      var ia = (ka && typeof ka === 'object' && ka.id) ? String(ka.id) : '';
      var ib = (kb && typeof kb === 'object' && kb.id) ? String(kb.id) : '';
      if (ia !== ib) { return ia < ib ? -1 : 1; }
      if (a.imza === b.imza) { return 0; }
      return a.imza < b.imza ? -1 : 1;
    });
    var liste = birlesik.map(function (oge) { return oge.kayit; });
    return { liste: liste, tasma: liste.length > DENETIM_GOVDE_SINIRI };
  }

  /* Yazmadan hemen önce güncel satırı getirir ve doğrular.
     `bilinen`: AYNI turda tamCek() tarafından okunmuş ve doğrulanmış satır. Bu
     durumda yeni GET açılmaz (tek turda tek gövde isteği kuralı korunur; CAS
     zaten o damgaya bağlanır). Önceki turlardan kalan bir tampon ASLA
     kullanılmaz: değer argümanla taşınır, modülde saklanmaz. */
  function yazmaOncesiSatir(bilinen) {
    if (bilinen) { return Promise.resolve(yazmaSatiriniDogrula(bilinen)); }
    return istek(yazmaYolu()).then(function (gelen) {
      var satirlar = govdeDizisi(gelen);
      /* Yanıt okunamadı ya da satır yok: yazma yapılmaz (fail-closed). */
      if (!satirlar || satirlar.length === 0) { return null; }
      return yazmaSatiriniDogrula(satirlar[0]);
    });
  }

  /* ---------- İlk yükleme (P0-2) ----------
     Damgası bilinmeyen yazma ÜÇ kapıdan geçmeden YAPILMAZ:
       0) Yazma yetkisi olacak (F-2: `yazmaEngeli()`). Salt okunur rolde ya da
          sunucu 401/403 döndürdükten sonra akış hiç başlamaz: ne onay
          diyaloğu açılır ne POST üretilir; yerel veri cihazda korunur.
       1) Bulutun boş olduğu sayımla (content-range) doğrulanmış olacak. Bu
          sayım RLS'ten etkilenir (F-1): yalnız erken kontrol, kanıt değil.
          200 + [] tek başına yeterli değildir; RLS satırı gizliyorsa da boş
          dizi döner ve yazma başka cihazın kaydını ezer.
       2) Kullanıcı açıkça onaylamış olacak; onay oda + veri imzasına bağlıdır
          ve kullanıldığında tüketilir.
     Kapılardan biri geçilmezse hiçbir istek gönderilmez. */
  function ilkYuklemeYap(sessiz, deneme) {
    if (!hazirMi()) { return Promise.resolve(false); }
    if (istekSuruyor) { return Promise.resolve(false); }

    /* F-2: onayCevapla() buraya DOĞRUDAN girer. Kullanıcı diyaloğu görürken
       oturum salt okunur olduysa onay artık işe yaramaz: yazma engellenir,
       yerel veri korunur ve hiçbir POST oluşmaz. */
    if (yazmaEngeli()) { return Promise.resolve(false); }

    /* Bu arada satır görüldüyse koşullu (CAS) yola dönülür. */
    if (durum.sonUzakZaman) { return gonder(!sessiz, deneme); }

    if (!yerelVeriVarMi()) {
      cekimAyarla('bulut_bos', 'Ortak kayıt boş; bu cihazda da yüklenecek kayıt yok.');
      asama('hazir');
      return Promise.resolve(false);
    }

    /* Kanıt bu oturumda çeliştiyse (görünmeyen satır) tekrar tekrar sayım
       istenmez. Kullanıcı açıkça onaylarsa POST yine denenir: benzersiz oda
       sayesinde yanlış ezme yerine 409 alınır. */
    if (kanitBasarisiz && !onayGecerliMi()) {
      cekimAyarla('veri_var',
        'Ortak kayıtta bu hesaba görünmeyen bir kayıt var; ilk yükleme yapılmadı, ' +
        'hiçbir veri yazılmadı.');
      asama('hazir');
      return Promise.resolve(false);
    }
    if (kanitBasarisiz) { kanitBasarisiz = false; }

    istekSuruyor = true;
    asama('hazir');
    return boslukKaniti().then(function (kanit) {
      if (!kanit) {
        istekSuruyor = false;
        cekimAyarla('bos_dogrulanamadi',
          'Bulutun boş olduğu doğrulanamadı (sayım alınamadı); hiçbir veri yazılmadı.');
        asama('hazir');
        return false;
      }
      if (kanit.satirVar || (kanit.toplam !== null && kanit.toplam > 0)) {
        /* Satır var ama gövdede görünmüyor (yetki/RLS) ya da sayım > 0:
           "boş" KANITLANMADI. Yazmak yerine çekme denenir; sonraki turlarda
           aynı kanıt tekrar sorulmaz (sonsuz istek döngüsü olmaz). */
        /* F-3: kalıcı "boş" bayrağı yok; yalnız bu oturumun çelişki işareti. */
        kanitBasarisiz = true;
        cekimAyarla('veri_var',
          'Ortak kayıtta bu hesaba görünmeyen bir kayıt var; ilk yükleme yapılmadı, ' +
          'hiçbir veri yazılmadı.');
        istekSuruyor = false;
        durum.sonUzakZaman = '';
        asama('hazir');
        return cek(sessiz).then(function () { return false; });
      }
      if (kanit.toplam === null) {
        /* Sayım başlığı okunamadı: gövde boş görünse de "boş" kanıtlanmadı. */
        istekSuruyor = false;
        cekimAyarla('bos_dogrulanamadi',
          'Bulutun boş olduğu doğrulanamadı (sayım başlığı okunamadı); hiçbir veri yazılmadı.');
        asama('hazir');
        return false;
      }

      /* F-3: doğrulama KALICI DEĞİL. Kanıt yalnız bu turun onayıyla birlikte
         ilkYaz()'a taşınır; sonraki turlar kanıtı yeniden ister. Böylece
         bayatlamış bir "bulut boş" bilgisi damgasız yazmaya izin vermez. */
      if (onayGecerliMi()) { return ilkYaz(sessiz, deneme); }
      return onaySor(sessiz).then(function (onaylandi) {
        if (!onaylandi) {
          istekSuruyor = false;
          asama('hazir');
          return false;
        }
        return ilkYaz(sessiz, deneme);
      });
    }).catch(function (hata) {
      istekSuruyor = false;
      cekimAyarla('bos_dogrulanamadi',
        'Bulutun boş olduğu doğrulanamadı; hiçbir veri yazılmadı.');
      hataDurumu(hata, sessiz);
      return false;
    });
  }

  /* Boşluğu doğrulanmış buluta ilk yazma: POST + return=representation.
     `resolution=merge-duplicates` KULLANILMAZ; arada başka cihaz yazdıysa
     benzersiz oda çakışması (409) alınır ve körlemesine ezme yapılmaz. */
  function ilkYaz(sessiz, deneme) {
    var zaman = new Date().toISOString();
    var gonderilenSurum = durum.degisiklikNo;
    /* F-2 SON KAPI: onay + kanıt tamamlanmış olsa da POST'tan hemen önce yetki
       yeniden denetlenir (oturum bu arada değişmiş olabilir). Yazma yoksa
       istek kilidi bırakılır, yerel veri korunur. */
    if (yazmaEngeli()) { istekSuruyor = false; return Promise.resolve(false); }
    return istek('', {
      method: 'POST',
      body: [{ oda: durum.ayar.oda, veri: gonderiGovdesi(), guncelleme: zaman }],
      prefer: 'return=representation'
    }).then(function (sonuc) {
      var satirlar = govdeDizisi(sonuc);
      istekSuruyor = false;
      if (!satirlar) {
        /* 2xx ama gövde okunamadı: yazma uygulanmış olabilir → BELİRSİZ. */
        durum.kirli = true;
        kaydetDurum();
        cekimAyarla('yazma_belirsiz',
          'İlk yüklemenin sonucu doğrulanamadı; değişiklikler korunuyor.');
        asama('hazir');
        return false;
      }
      if (satirlar.length === 0) {
        /* Arada başka cihaz yazdı: çek – birleştir – (gerekirse) yeniden dene. */
        durum.sonUzakZaman = '';
        cakismaSayisi += 1;
        var yeniDeneme = (deneme || 0) + 1;
        if (yeniDeneme > CAKISMA_DENEME) {
          durum.kirli = true;
          kaydetDurum();
          hataDurumu(yerelHata('Bulutta eszamanli degisiklik var; tekrar deneyin.'), sessiz);
          return false;
        }
        return cek(true, yeniDeneme).then(function () {
          return durum.kirli ? ilkYuklemeYap(sessiz, yeniDeneme) : true;
        });
      }

      durum.sonGonderme = zaman;
      durum.sonUzakZaman = zaman;
      durum.yerelZaman = zaman;
      durum.kirli = durum.degisiklikNo !== gonderilenSurum;
      durum.yerelBekleyen = durum.kirli;
      kanitBasarisiz = false;
      onayTuket(); /* onay tek kullanımlıktır */
      sunucuReddi = { etkin: false, kimlik: '', mesaj: '', kod: 0 };
      cekimAyarla('ilk_yukleme', 'Bu cihazdaki veriler ortak kayda yüklendi.');
      asama('hazir');
      if (!sessiz) { bildirBasari('Veriler buluta kaydedildi.'); }
      if (!durum.kirli && durum.ayar.otomatik) { sonrakiCekmeyiPlanla(); }
      return true;
    }).catch(function (hata) {
      istekSuruyor = false;
      /* 409: benzersiz oda çakışması → başka cihaz yazdı. */
      if (hata && hata.tur === 'http' && hata.durum === 409) {
        cekimAyarla('veri_var',
          'Ortak kayıtta başka bir cihazın kaydı var; ilk yükleme yapılmadı.');
        durum.sonUzakZaman = '';
        cakismaSayisi += 1;
        var tekrar = (deneme || 0) + 1;
        if (tekrar > CAKISMA_DENEME) {
          durum.kirli = true;
          kaydetDurum();
          hataDurumu(hata, sessiz);
          return false;
        }
        return cek(true, tekrar).then(function () {
          return durum.kirli ? ilkYuklemeYap(sessiz, tekrar) : true;
        });
      }
      if (hata && hata.tur === 'http' && (hata.durum === 401 || hata.durum === 403)) {
        /* Yazma yetkisi yok: aynı oturumda yeniden denenmez (403 döngüsü yok).
           401 = oturum doğrulanamadı, 403 = hesap yazamaz: mesajlar ayrıdır. */
        sunucuReddi = {
          etkin: true,
          kimlik: oturumKimligi(),
          kod: hata.durum,
          mesaj: sunucuReddiMesaji(hata.durum)
        };
        durum.kirli = false;
        durum.yerelBekleyen = true;
        cekimAyarla('yetki_yok',
          'Sunucu ilk yüklemeyi reddetti (HTTP ' + hata.durum + '); hiçbir veri yazılmadı.');
        asama('hazir');
        if (!sessiz && ISG.bicim && typeof ISG.bicim.bildir === 'function') {
          ISG.bicim.bildir(sunucuReddi.mesaj, 'hata');
        }
        return false;
      }
      if (agHatasiMi(hata)) {
        /* Yazma sunucuda uygulanmış olabilir: damga ilerletilmez, veri korunur. */
        durum.kirli = true;
        kaydetDurum();
        cekimAyarla('yazma_belirsiz',
          'İlk yükleme sırasında bağlantı kesildi; sonuç sonraki eşitlemede doğrulanacak.');
      }
      hataDurumu(hata, sessiz);
      return false;
    });
  }

  /* `bilinenSatir`: aynı turda tamCek() tarafından okunmuş/doğrulanmış satır
     (varsa yazma öncesi ikinci GET açılmaz; CAS yine tek yetkilidir). */
  function gonder(elle, cakismaDenemesi, bilinenSatir) {
    if (!hazirMi()) { return Promise.resolve(false); }

    /* F-2 ÖN DENETİM (U-15'in genişletilmiş hâli): yazma yetkisi yoksa istek
       HİÇ oluşturulmaz. Böylece salt okunur rolde 403 üretilmez, tekrar
       denenmez ve onay diyaloğu da açılmaz. Tek kapı: yazmaEngeli(). */
    var yetki = yazmaDurumu();
    if (yazmaEngeli()) {
      if (elle && yetki.mesaj && ISG.bicim && typeof ISG.bicim.bildir === 'function') {
        ISG.bicim.bildir(yetki.mesaj, 'uyari');
      }
      return Promise.resolve(false);
    }

    if (istekSuruyor) { return Promise.resolve(false); }

    /* P0-2: DAMGASI BİLİNMEYEN YAZMA YAPILMAZ. Satır hiç görülmediyse (ya da
       kayıp yanıt sonrası damga sıfırlandıysa) koşulsuz upsert başka cihazın
       kayıtlarını ezebilir. Böyle bir tur ilk yükleme akışına devredilir:
       bulutun boş olduğu KANITLANIR ve gerekiyorsa kullanıcı onayı alınır. */
    if (!durum.sonUzakZaman) { return ilkYuklemeYap(!elle, cakismaDenemesi); }

    /* H.8-B: gövde istek kilidi ALINMADAN hazırlanır. `gonderiGovdesi()`
       beklenmedik bir hatayla düşerse (bozuk/döngüsel veri) `istekSuruyor`
       açık kalmaz; aksi hâlde kilit sonsuza dek true kalır ve eşitleme
       kilitlenir (`boslugaBekle` hiç boşalmaz). Gövde yazma öncesi okumadan
       sonra yalnız `denetim` alanı için güncellenir. */
    var govdeTaslak = null;
    try {
      govdeTaslak = gonderiGovdesi();
    } catch (hata) {
      hataDurumu(hata, !elle);
      return Promise.resolve(false);
    }

    istekSuruyor = true;
    asama('senkron');

    /* MC-3 Faz 0-B — YAZMA ÖNCESİ GÜNCEL SATIR. Gövde yerel depodan üretildiği
       için başka cihazların bulut izi ezilebilirdi: satır yazmadan hemen önce
       okunur/doğrulanır ve uzak iz YALNIZ giden gövdede yerel izle birleştirilir.
       Kapılardan biri geçilmezse eski/doğrulanmamış gövde gönderilmez. */
    var onYazma = null;
    try {
      onYazma = yazmaOncesiSatir(bilinenSatir);
    } catch (hata) {
      istekSuruyor = false;
      hataDurumu(hata, !elle);
      return Promise.resolve(false);
    }
    return onYazma.then(function (dogrulanan) {
      if (!dogrulanan) {
        /* Satır okunamadı, oda uyuşmuyor, şema ya da zaman damgası geçersiz:
           doğrulanmamış gövdeyle yazma yapılmaz (fail-closed); yerel veri durur. */
        istekSuruyor = false;
        cekimAyarla('bozuk_kayit',
          'Ortak kayıttaki güncel kayıt doğrulanamadı (oda/şema/zaman damgası); ' +
          'hiçbir veri yazılmadı.');
        asama('hazir');
        return false;
      }
      return kosulluYaz(dogrulanan, elle, cakismaDenemesi, govdeTaslak);
    }, function (hata) {
      /* Yazma öncesi GET başarısız: hiçbir yazma yapılmaz, yerel veri korunur. */
      istekSuruyor = false;
      hataDurumu(hata, !elle);
      return false;
    });
  }

  /* Koşullu yazma (CAS): gövde, doğrulanmış uzak iz ile yerel izin birleşimini
     taşır. `istekSuruyor` kilidi burada AÇIK kalır; her hata yolu kilidi bırakır
     (aksi hâlde eşitleme kilitlenir ve `boslugaBekle` hiç boşalmaz). */
  function kosulluYaz(dogrulanan, elle, cakismaDenemesi, govdeTaslak) {
    var gonderilenSurum = durum.degisiklikNo;
    /* Yeni damga, doğrulanan damgadan KESİNLİKLE sonradır (aynı milisaniyeye
       iki yazma düşerse damga ilerlemez ve eşitleme "yazdım ama damga
       değişmedi" kısır turuna girer). */
    var zaman = yeniZamanDamgasi(dogrulanan && dogrulanan.guncelleme);
    var govde = (govdeTaslak && typeof govdeTaslak === 'object') ? govdeTaslak : null;
    var birlesim = null;
    try {
      if (!govde) { govde = gonderiGovdesi(); }
      var yerelVeri = (ISG.depo && typeof ISG.depo.al === 'function') ? ISG.depo.al() : null;
      /* Yerel iz + son doğrulanmış bulut izi: başka cihazların iz kayıtları
         silinmez. Uzak kayıtlar yerel depoya YAZILMAZ (yalnız gövdeye girer). */
      birlesim = denetimBirlestir(yerelVeri && yerelVeri.denetim,
        dogrulanan.denetim);
    } catch (hata) {
      istekSuruyor = false;
      hataDurumu(hata, !elle);
      return Promise.resolve(false);
    }
    if (!birlesim || !Array.isArray(birlesim.liste)) {
      /* Birleşim üretilemedi (beklenmeyen durum): sessizce boş/eksik iz
         yazmak yerine hiç yazılmaz. */
      istekSuruyor = false;
      hataDurumu(yerelHata('Denetim izi birleştirilemedi; hiçbir veri yazılmadı.'), !elle);
      return Promise.resolve(false);
    }
    if (birlesim.tasma) {
      /* SESSİZ KIRPMA YOK. Eski davranış gövdeyi `slice(0, DENETIM_GOVDE_SINIRI)`
         ile kırpıyordu: en eski iz kayıtları kullanıcıya hiçbir uyarı olmadan
         kayboluyordu. Artık açık kapasite hatası verilir: istek GÖNDERİLMEZ,
         yerel veri ve doğrulanmış damga korunur. */
      istekSuruyor = false;
      cekimAyarla('denetim_siniri',
        'Ortak denetim izi gövde sınırını (' + DENETIM_GOVDE_SINIRI + ' kayıt) aşıyor; ' +
        'kayıtlar sessizce kırpılmadı, hiçbir veri yazılmadı.');
      asama('hazir');
      return Promise.resolve(false);
    }
    govde.denetim = birlesim.liste;
    /* CAS referansı: yerel gövdenin DAYANDIĞI sürüm (`durum.sonUzakZaman`).
       DİKKAT — taze okunan `dogrulanan.guncelleme` referans olarak KULLANILAMAZ:
       yerel gövde yalnız yerel değişiklikleri taşır, başka cihazın `isyerleri`
       değişikliğini taşımaz. Taze damgayla koşullu yazma her zaman 1 satır
       döndürür ve başka cihazın kaydı sessizce EZİLİR (lost update).
       Bayat referansın 0 satır döndürmesi bir HATA DEĞİL, koruma mekanizmasının
       çalışmasıdır: istemci çekip birleştirir ve gövdeyi yeniden kurar.
       Damga geçerli ISO değilse koşullu yazma kurulmaz (fail-closed). */
    var gorulen = durum.sonUzakZaman;
    if (!ISO_ZAMAN_KALIBI.test(String(gorulen || ''))) {
      istekSuruyor = false;
      durum.kirli = true;
      kaydetDurum();
      cekimAyarla('bozuk_kayit',
        'Yerel gövdenin dayandığı bulut sürümü doğrulanamadı (zaman damgası geçersiz); ' +
        'hiçbir veri yazılmadı.');
      asama('hazir');
      return Promise.resolve(false);
    }
    /* KOSULLU YAZMA (compare-and-swap): satir yalnizca bizdeki damga henuz
       yerindeyse guncellenir. Bizim gormedigimiz bir baska cihaz yazdiysa
       sunucu sifir satir dondurur; boylece onun kayitlari ustumuze yazilmaz. */
    return istek('?oda=eq.' + encodeURIComponent(durum.ayar.oda) +
      '&guncelleme=eq.' + encodeURIComponent(gorulen) + '&select=guncelleme', {
      method: 'PATCH',
      body: { veri: govde, guncelleme: zaman },
      prefer: 'return=representation'
    }).then(function (sonuc) {
      var satirlar = govdeDizisi(sonuc);
      if (!satirlar) {
        /* 2xx ama gövde okunamadı: yazma UYGULANMIŞ OLABİLİR. "Başarılı" sayıp
           damgayı ilerletmek sonraki birleştirmeyi bozar; "çakışma" sayıp
           yeniden yazmak ise veri ezilmesine yol açabilir. Belirsiz işaretlenir:
           damga KORUNUR, yerel veri kirli kalır, sonraki çekme doğrular. */
        istekSuruyor = false;
        durum.kirli = true;
        kaydetDurum();
        cekimAyarla('yazma_belirsiz',
          'Yazma yanıtı okunamadı; değişiklikler korunuyor ve sonraki eşitlemede doğrulanacak.');
        asama('hazir');
        return false;
      }
      if (satirlar.length === 0) {
        /* Baska cihaz bizden sonra yazdi: once onu cekip birlestir, sonra
           yeniden dene. Deneme sinirli; asilirsa yerel veri korunur. */
        istekSuruyor = false;
        durum.sonUzakZaman = '';
        cakismaSayisi += 1;
        var deneme = (cakismaDenemesi || 0) + 1;
        if (deneme > CAKISMA_DENEME) {
          durum.kirli = true;
          kaydetDurum();
          cekimAyarla('yazma_belirsiz',
            'Bulutta eşzamanlı değişiklik var; yerel veri korunuyor.');
          hataDurumu(yerelHata('Bulutta eszamanli degisiklik var; tekrar deneyin.'), !elle);
          return false;
        }
        /* Çakışma sayacı çekme boyunca TAŞINIR: çek → yeniden yaz zinciri
           sayacı sıfırlarsa CAKISMA_DENEME sınırı işlevsiz kalır (sınırsız
           PATCH turu). */
        /* TUR İÇİ ÇİFT YAZMA YOK: tamCek, doğrulanmış satırı gövdeye katarak
           yazmayı kendisi dener. O deneme yapıldıysa burada ikinci bir
           gonder() açılmaz; açılırsa her seviye bir kez daha yazar ve deneme
           bütçesi ikiye katlanır (aynı bayat gövde için iki kat istek). */
        cekimdeYazmaDenendi = false;
        return cek(true, deneme).then(function (cekimSonucu) {
          if (cekimdeYazmaDenendi) { return cekimSonucu; }
          return durum.kirli ? gonder(elle, deneme) : true;
        });
      }

      istekSuruyor = false;
      durum.sonGonderme = zaman;
      durum.sonUzakZaman = zaman;
      durum.yerelZaman = zaman;
      /* Gönderim sürerken yeni bir yerel değişiklik olduysa kirli kalır. */
      durum.kirli = durum.degisiklikNo !== gonderilenSurum;
      durum.yerelBekleyen = durum.kirli;
      /* Yazma başarılı: varsa eski 403 kaydı artık geçerli değil. */
      sunucuReddi = { etkin: false, kimlik: '', mesaj: '', kod: 0 };
      durum.cekim = 'yazma_basarili';
      durum.cekimMesaj = '';
      kaydetDurum();
      asama('hazir');
      if (elle) { bildirBasari('Veriler buluta kaydedildi.'); }
      if (!durum.kirli && durum.ayar.otomatik) { sonrakiCekmeyiPlanla(); }
      return true;
    }).catch(function (hata) {
      istekSuruyor = false;

      /* 401/403 = sunucu bu hesabın YAZMASINI reddetti (RLS / üyelik / oturum).
         Bu bir ağ hatası değildir; yeniden denemek yalnızca 401/403 döngüsü
         üretir. Oturum boyunca yazma kapatılır, yerel değişiklik korunur
         ve durum arayüzde açıkça "salt okunur" olarak gösterilir.
         401 ile 403 ayrı mesajlanır: biri yeniden giriş, diğeri yetki ister. */
      if (hata && (hata.durum === 401 || hata.durum === 403)) {
        sunucuReddi = {
          etkin: true,
          kimlik: oturumKimligi(),
          kod: hata.durum,
          mesaj: sunucuReddiMesaji(hata.durum)
        };
        durum.kirli = false;
        durum.yerelBekleyen = true;
        cekimAyarla('yetki_yok',
          'Sunucu yazmayı reddetti (HTTP ' + hata.durum + '); hiçbir veri yazılmadı.');
        kaydetDurum();
        asama('hazir');
        if (elle && ISG.bicim && typeof ISG.bicim.bildir === 'function') {
          ISG.bicim.bildir(sunucuReddi.mesaj, 'hata');
        }
        return false;
      }

      /* Ağ/zaman aşımı: yazma sunucuda uygulanmış olabilir. Damga ilerletilmez,
         yerel veri kirli kalır; sonraki çekme/birleştirme durumu düzeltir. */
      if (agHatasiMi(hata)) {
        durum.kirli = true;
        cekimAyarla('yazma_belirsiz',
          'Yazma sırasında bağlantı kesildi; değişiklikler korunuyor ve doğrulanacak.');
      }

      hataDurumu(hata, !elle);
      return false;
    });
  }

  /* Buluttaki kaydi cekip yerelle birlestirir. `sessiz` true iken once yalnizca
     damga yoklanir; degisiklik yoksa buyuk govde indirilmez.
     `cakismaDenemesi`: çakışma turu sayacı — çekme sonrası yeniden yazma
     denemesi bu sayacı DEVAM ETTİRİR (sayaç sıfırlanırsa deneme sınırsız olur). */
  function cek(sessiz, cakismaDenemesi) {
    if (!hazirMi()) { return Promise.resolve(false); }
    if (istekSuruyor) { return Promise.resolve(false); }

    /* Yerel degisiklik beklersek birlestirme icin govdeye muhtaciz; ayrica
       elle yapilan istekte icerik hemen tazelenir. */
    var yoklanabilir = sessiz && !durum.kirli && !!durum.sonUzakZaman;
    if (!yoklanabilir) { return tamCek(sessiz, cakismaDenemesi); }

    var gorulen = durum.sonUzakZaman;
    istekSuruyor = true;
    return istek(damgaYolu()).then(function (gelen) {
      istekSuruyor = false;
      var satirlar = govdeDizisi(gelen);
      /* Damga yanıtı okunamadıysa "değişiklik yok" DENEMEZ: sessiz tur,
         durumu doğrulamak için tam çekmeye devam eder. */
      if (!satirlar) { return tamCek(sessiz, cakismaDenemesi); }
      var satir = satirlar[0] || null;
      var uzak = satir ? String(satir.guncelleme || '') : '';
      /* Damga karşılaştırması AN duyarlıdır: sunucu aynı anı farklı yazımla
         döndürebilir (`.123Z` ↔ `.123000+00:00`); ham metin eşitliği bu
         durumda her turda gereksiz tam gövde indiriyordu. */
      if (zamanEsitMi(uzak, gorulen)) {
        /* Bulut zaten bizim surumde: govde indirilmez, pille dostu tur biter.
           Basarili yoklama satirin VAR oldugunu kanitlar: onceki gecici sonuc
           (ag hatasi, bosluk dogrulanamadi, onay bekliyor...) artik gecerli
           degildir. Yoksa arayuz duzelen baglantidan sonra da eski hatayi
           gostermeye devam ederdi. */
        durum.sonCekme = new Date().toISOString();
        /* Sunucunun HAM damgası saklanır: CAS referansı birebir aynı metin olsun. */
        if (uzak) { durum.sonUzakZaman = uzak; }
        if (GECICI_CEKIM[durum.cekim]) {
          durum.cekim = 'veri_var';
          durum.cekimMesaj = '';
        }
        kanitBasarisiz = false;
        asama('hazir');
        kaydetDurum();
        return false;
      }
      return tamCek(sessiz, cakismaDenemesi);
    }).catch(function (hata) {
      istekSuruyor = false;
      hataDurumu(hata, sessiz);
      return false;
    });
  }

  function tamCek(sessiz, cakismaDenemesi) {
    if (!hazirMi()) { return Promise.resolve(false); }
    if (istekSuruyor) { return Promise.resolve(false); }

    istekSuruyor = true;
    asama('senkron');

    return istek(satirYolu()).then(function (gelen) {
      istekSuruyor = false;
      durum.sonCekme = new Date().toISOString();

      var satirlar = govdeDizisi(gelen);
      /* 2xx ama gövde okunamadı (geçersiz JSON / boş gövde): "bulut boş"
         SONUCU ÇIKARILAMAZ. Hiçbir yazma yapılmaz; yerel veri korunur. */
      if (!satirlar) {
        cekimAyarla('bozuk_yanit',
          'Bulut yanıtı okunamadı (geçersiz gövde); hiçbir veri yazılmadı.');
        asama('hazir');
        return false;
      }

      var satir = satirlar[0] || null;

      /* Satır YOK: bulut boş olabilir ama "boş" kanıtlanmadan yazılmaz.
         İlk yükleme akışı sayımla doğrular ve (elle turda) onay ister.
         Kanıt bu oturumda zaten ÇELİŞTİYSE (sayım > 0 ama satır gizli) aynı
         tur içinde yeniden sayım istenmez: gonder → ilkYuklemeYap → cek →
         gonder zinciri sonsuz istek üretmemeli. Tek deneme kullanıcının
         bir sonraki açık eylemine (ya da onayına) bırakılır. */
      if (!satir) {
        if (kanitBasarisiz) {
          cekimAyarla('veri_var',
            'Ortak kayıtta bu hesaba görünmeyen bir kayıt var; hiçbir veri yazılmadı.');
          asama('hazir');
          return false;
        }
        /* Yazma bu turda denendi: çağıran aynı tur için ikinci bir yazma
           turu açmaz (deneme bütçesi ikiye katlanmaz). */
        cekimdeYazmaDenendi = true;
        return gonder(!sessiz, cakismaDenemesi);
      }

      var uzak = String(satir.guncelleme || '');

      /* Satır var ama gövdesi okunamıyor. P2-2: OTOMATİK ONARIM YOK.
         Eskiden damga benimsenip koşullu yazma deneniyordu; bu, okunamayan
         kaydı körlemesine ezen bir "onarım" turu açıyor ve her yoklamada yeni
         bir yazma denemesi üretiyordu (bozuk kayıt + kirli yerel veri =
         durmayan PATCH döngüsü). Artık tur burada biter: bulut kaydına
         dokunulmaz, yerel veri korunur, damga BENİMSENMEZ (sonraki turlar da
         bu kaydı "doğrulanmış" sanıp yazmaya kalkmaz) ve durum açıkça yazılır. */
      if (!satir.veri || typeof satir.veri !== 'object') {
        cekimAyarla('bozuk_kayit',
          'Ortak kayıttaki kayıt okunamadı (gövde geçersiz); otomatik onarım ' +
          'yapılmaz, hiçbir veri yazılmadı. Ortak kaydı elle denetleyin.');
        asama('hazir');
        kaydetDurum();
        return false;
      }
      /* Sağlıklı bir kayıt okundu: önceki geçici sonuç (boş doğrulanamadı,
         onay bekliyor, bozuk yanıt...) artık geçerli değildir. */
      if (durum.cekim !== 'veri_var' && GECICI_CEKIM[durum.cekim]) {
        durum.cekim = 'veri_var';
        durum.cekimMesaj = '';
      }
      kanitBasarisiz = false;
      if (!durum.kirli && zamanEsitMi(uzak, durum.sonUzakZaman)) {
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
        if (durum.kirli) {
          /* Bu çekme turu yazmayı ÜSTLENDİ (bkz. diğer yazma yolları):
             çağıran aynı tur için ikinci bir yazma açmaz. */
          cekimdeYazmaDenendi = true;
          return gonder(!sessiz, cakismaDenemesi);
        }
        uygula(satir.veri, uzak, sessiz);
        asama('hazir');
        kaydetDurum();
        return true;
      }

      if (sonuc.uzakFazla) {
        uygula(sonuc.veri, uzak, sessiz);
      } else if (!sonuc.yerelFazla) {
        /* İki taraf da aynı içerikte: uzak damga BENİMSENİR. Bu dal, kayıp
           yanıt (yazma_belirsiz) sonrası doğrulamadır: yazma sunucuda
           uygulanmışsa damga ancak böyle öğrenilir. Aksi hâlde damga boş
           kalır, sonraki her yazma ilk yükleme kapısına düşer ve eşitleme
           kullanıcı onayı olmadan ilerleyemez. İçerik eşit olduğu için
           damgayı benimsemek hiçbir kaydı ezmez. */
        durum.sonUzakZaman = uzak;
        durum.yerelZaman = uzak;
        durum.kirli = false;
        durum.yerelBekleyen = false;
        if (durum.cekim === 'yazma_belirsiz') {
          durum.cekim = 'veri_var';
          durum.cekimMesaj = '';
        }
      }
      asama('hazir');
      kaydetDurum();

      /* O1 / S-01: Satır OKUNDU, damgası da biliniyor ama yerelde fazladan
         kayıt var. Bu dalda eskiden uzak damga benimsenmiyordu; gonder()
         damgasız kaldığı için ilk yükleme kapısına düşüyor, boşluk kanıtı
         başarısız oluyor, damga sıfırlanıp yeniden tam gövde çekiliyordu.
         Sonuç: promise sonuçlanmayan çek-yaz döngüsü (kullanıcı "görünmeyen
         kayıt" görüyor, yerel değişiklik buluta hiç yazılmıyordu).
         Damgayı benimsemek hiçbir kaydı EZMEZ: yazma yine koşullu (CAS)
         yapılır ve satır bu arada değiştiyse çakışma akışı (satır 0 döner)
         devreye girer. Yalnızca damga boşken uygulanır; uzakFazla dalında
         damga zaten uygula() içinde benimsenmiştir. */
      if (sonuc.yerelFazla && uzak && !durum.sonUzakZaman) {
        durum.sonUzakZaman = uzak;
      }

      /* Birleşim buluttaki hâlden farklıysa (yerel yenilik ya da yeni mezar
         taşı) sonuç buluta yazılır; yoksa yapılacak iş kalmaz. */
      if (sonuc.yerelFazla) {
        /* GG3-01 / S-02: Satır OKUNDU ama damgası okunamıyor (boş/NULL).
           Bu durumda koşullu yazma (CAS) KURULAMAZ: gonder() damgasız kalır
           ve ilk yükleme kapısına düşer; boşluk kanıtı satırı gördüğü için
           yazmaz ve çekme yeniden birleştirmeye gelir. Zincir kendini besler:
           cek → tamCek → gonder → ilkYuklemeYap → boslukKaniti → cek;
           tamCek her turda kanitBasarisiz frenini sıfırladığı için promise
           hiç sonuçlanmaz ve iki GET isteği sınırsız tekrarlanır.
           Bozuk kayıt sözleşmesi uygulanır: hiçbir veri yazılmaz, tur biter.
           (Damgasız yazma P0-2 kapısını da atlatamaz; burada durmak güvenli
           taraftır, yerel veri korunur ve durum arayüzde açıkça yazılır.) */
        if (!uzak) {
          cekimAyarla('bozuk_kayit',
            'Ortak kayıttaki kaydın damgası okunamadı; hiçbir veri yazılmadı.');
          return false;
        }
        /* Bu turda OKUNMUŞ ve doğrulanmış satır yazma adımına taşınır: giden
           gövde onun iz kayıtlarıyla birleştirilir, ikinci bir GET açılmaz.
           Çakışma sayacı da taşınır (çek → yaz zinciri sayacı sıfırlamamalı).
           `cekimdeYazmaDenendi`: bu çekme turu yazmayı ÜSTLENDİ; çağıran aynı
           tur için ikinci bir yazma açmaz. */
        cekimdeYazmaDenendi = true;
        return gonder(!sessiz, cakismaDenemesi, satir);
      }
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
      if (elle) { hataDurumu(yerelHata('Önce bulut ayarlarını girin.'), false); }
      return Promise.resolve(false);
    }
    /* Eşitleme sürüyorsa istek sessizce düşürülmez, bitmesi beklenir. Aksi
       hâlde cek() hiçbir şey indirmeden false döndürür, aşağıdaki akış
       "eşitlendi" sanır ve çağıran (ör. giriş ekranı) bayat yerel listeye
       bakar; yeni cihazdaki kullanıcı "hesap bulunamadı" görür. */
    return boslugaBekle().then(function (bosladi) {
      if (!bosladi) {
        if (elle) {
          hataDurumu(yerelHata('Eşitleme sürüyor; birkaç saniye sonra yeniden deneyin.'), false);
        }
        return false;
      }
      return cek(!elle);
    }).then(function () {
      /* Çekme başarısız olduysa durum 'hata' kalır; başarı mesajı yazılmaz. */
      if (durum.asama === 'hata') { return false; }
      /* Uygulanan uzak kayıt zaten sunucuda: yeniden gönderilmez. */
      if (durum.kirli) { return gonder(!!elle); }
      if (elle) {
        var yetki = yazmaDurumu();
        if (!yetki.izinli && durum.yerelBekleyen) {
          /* Okuma başarılı ama yerel değişiklikler buluta GİTMEDİ:
             "güncel" demek yanlış olur. */
          asama('hazir');
          if (ISG.bicim && typeof ISG.bicim.bildir === 'function') {
            ISG.bicim.bildir(yetki.kod === 'oturum-yok'
              ? 'Bulut okundu; oturum açılmadan yerel değişiklikler buluta gönderilmez.'
              : 'Bulut okundu; yerel değişiklikler bu hesapta buluta gönderilmiyor (salt okunur).',
            'uyari');
          }
          return true;
        }
        asama('hazir');
        bildirBasari('Bulut verileri güncel.');
      }
      return true;
    });
  }

  /* ---------- Yerel değişiklik takibi ---------- */

  function degisiklik() {
    if (uygulaniyor || !hazirMi()) { return; }

    /* U-15 / R-1: yazma yetkisi yoksa yerel kayıt sürer, buluta gönderim
       PLANLANMAZ. Kalıcı engelde (rol/401/403) `kirli` bilinçli olarak false
       bırakılır; aksi hâlde her yoklama turu göndermeyi yeniden dener ve
       403 tekrarlanır. Oturum yokluğu geçici olduğundan bekleyen değişiklik
       işareti korunur: giriş sonrası gönderim kaybolmaz. */
    var yetki = yazmaDurumu();
    if (!yetki.izinli) {
      if (yetki.kod !== 'oturum-yok') { durum.kirli = false; }
      durum.yerelBekleyen = true;
      durum.yerelZaman = new Date().toISOString();
      kaydetDurum();
      bildir();
      return;
    }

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
    /* P0-2: ilk yükleme onayı bu bağlantıya (oda + veri imzası) bağlıdır;
       ayarlar yeniden yazıldığında eski onay geçersizdir. */
    onayTuket();
    kanitBasarisiz = false;
    durum.cekim = '';
    durum.cekimMesaj = '';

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
    /* U-15: salt okunur rol "bu cihazdaki veriyi yukarı gönder" seçemez.
       Yerel kayıtlar damgalanmaz (bulut birleşiminde öne geçmez); yalnız
       okuma yapılır. */
    var yetki = yazmaDurumu();
    var yukariEtkin = !!yukari && yetki.izinli;
    var ayar = ayarYaz(girdi, yukariEtkin ? { yukari: true } : { sifirla: true });
    if (!ayar) { return Promise.resolve(false); }
    bagla();
    zamanlayiciKur();

    if (yukari && !yetki.izinli) {
      durum.kirli = false;
      kaydetDurum();
      if (ISG.bicim && typeof ISG.bicim.bildir === 'function') {
        ISG.bicim.bildir(yetki.mesaj || 'Salt okunur: bu cihazdaki veri buluta yüklenmez.', 'uyari');
      }
    }

    if (yukariEtkin && ISG.depo && typeof ISG.depo.damgala === 'function') {
      /* Yerel kayıtlar "şimdi değişti" olarak damgalanır: çakışan kayıtlarda
         bu cihaz kazanır, buluta özgü kayıtlar ise korunur. */
      uygulaniyor = true;
      try {
        ISG.depo.damgala();
      } finally {
        uygulaniyor = false;
      }
      /* Açık kullanıcı eylemi ("bu cihazdaki veri öncelikli olsun") ilk yükleme
         onayı yerine geçer: onay oda + veri imzasına bağlanır, veri değişirse
         düşer. Onay diyaloğu bu durumda ikinci kez sorulmaz. */
      onayVer('baglan');
      return cek(false);
    }

    return yukariEtkin ? gonder(true) : cek(false);
  }

  function kapat() {
    sil(AYAR_ANAHTAR);
    sil(DURUM_ANAHTAR);
    /* P0-2: açık onay diyaloğu ve verilmiş onay bağlantıyla birlikte düşer. */
    if (bekleyenOnay) { onayCevapla(bekleyenOnay.kutu, false); }
    onayTuket();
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
    durum.cekim = '';
    durum.cekimMesaj = '';
    kanitBasarisiz = false;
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
    durum.yerelBekleyen = !!kayitliDurum.yerelBekleyen;
    durum.sonCekme = String(kayitliDurum.sonCekme || '');
    durum.sonGonderme = String(kayitliDurum.sonGonderme || '');
  }

  ISG.bulut = {
    ayar: function () { return durum.ayar; },
    ayarYaz: ayarYaz,
    hazirMi: hazirMi,
    /* U-15 / R-1: arayüz ve testler için yazma yetkisi sorgusu.
       { izinli, kod, rol, mesaj } döner;
       kod 'oturum-yok' | 'salt-okunur' | 'sunucu-reddi'. */
    yazmaDurumu: yazmaDurumu,
    /* P0-2: ilk yükleme onayı. Arayüzdeki açık "bu cihazdaki verileri yükle"
       eylemi buradan verilir; onay oda + veri imzasına bağlıdır ve bir kez
       kullanılır. Onay verilmeden buluta tek satır yazılmaz. */
    ilkYuklemeOnayi: function () { onayVer('arayuz'); return onayGecerliMi(); },
    onayGecerliMi: onayGecerliMi,
    /* Son çekme/yazma turunun sınıflandırılmış sonucu (teşhis ve test için):
       veri_var | bos | bos_dogrulanamadi | onay_bekliyor | onay_verilmedi |
       yetki_yok | bozuk_yanit | bozuk_kayit | yazma_basarili |
       yazma_belirsiz | yazma_yok | http_hatasi | ag_hatasi | zaman_asimi |
       destek_yok | denetim_siniri */
    cekimDurumu: function () {
      return { cekim: durum.cekim || '', mesaj: durum.cekimMesaj || '' };
    },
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

