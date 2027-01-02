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
       'destek_yok'). **K-2:** denetim izi yalnız yereldir; giden gövdeye
       girmediği için ayrı bir 'iz sınırı' durumu üretilmez.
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
    /* Y-1 (FAZ-2): pilot modda eski `isg_veri` JSONB eşitlemesi ÇALIŞMAZ
       (pilot şemasında o tablo yoktur); bkz. `eskiEsitlemeKapaliMi`. */
    if (eskiEsitlemeKapaliMi()) { return false; }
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
    /* Y-1: pilot modda token yokken istek atılmadı; metin sabittir. */
    if (tur === 'oturum_yok') { return PILOT_OTURUM_MESAJI; }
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
    /* Y-1 (FAZ-2): pilot modda yazma yalnız geçerli bir Auth oturumu
       (access_token) varken denenir. Token yoksa istek üretilmez ve ilk
       yükleme onayı da sorulmaz (F-2 ilkesiyle aynı). */
    if (pilotModu() && !pilotToken()) {
      return { izinli: false, kod: 'oturum-yok', rol: '', mesaj: PILOT_OTURUM_MESAJI };
    }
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
    /* FAZ-2: pilot kimlik ESKİ `isg_veri` odası değildir; pilot modda bu ayar
       devralınmaz (veri erişimi `ISG.bulut.pilot` tablolarından yapılır). */
    if (eskiEsitlemeKapaliMi()) { return durum.ayar; }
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
      /* Y-1: pilot modda eski JSONB eşitlemesi kapalıdır. Durum, oturumun
         (access_token) olup olmamasına göre açıkça yazılır; hata değildir. */
      if (eskiEsitlemeKapaliMi()) {
        var pilotAcik = !!pilotToken();
        return {
          asama: 'kapali',
          metin: pilotAcik ? 'Pilot bulut · oturum açık' : 'Pilot bulut · oturum gerekli',
          ayrinti: pilotAcik
            ? 'Pilot tablolar oturumunuzun yetkisiyle okunur; veriler cihazda da korunur.'
            : PILOT_OTURUM_MESAJI,
          hata: false,
          yazmaKapali: !pilotAcik,
          pilot: true
        };
      }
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

    /* Y-1: pilot modda oturum token'ı yokken istek atılmaz. Durum "oturum
       gerekli" yazar; bağlantı hatası DEĞİLDİR ve veri kaybı yoktur. */
    if (durum.cekim === 'oturum_gerekli') {
      return {
        asama: 'hazir',
        metin: 'Bulut salt okunur · oturum gerekli',
        ayrinti: PILOT_OTURUM_MESAJI,
        hata: false,
        yazmaKapali: true,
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

    /* K-2: denetim izi giden gövdeye girmediği için gövde iz sınırı diye bir
       kapasite dalı YOKTUR; burada yalnız gerçek eşitleme durumları raporlanır. */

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
    ag_hatasi: true, zaman_asimi: true, http_hatasi: true, destek_yok: true,
    oturum_gerekli: true
  };

  function hataDurumu(hata, sessiz) {
    /* Y-1 (FAZ-2): pilot modda token yokken istek HİÇ atılmadı. Bu bir bağlantı
       hatası değil, güvenli yerel-çalışma durumudur: hata bildirimi ve geri
       çekilme uygulanmaz; durum "oturum gerekli" olarak yazılır. */
    if (hata && hata.tur === 'oturum_yok') {
      cekimAyarla('oturum_gerekli', PILOT_OTURUM_MESAJI);
      asama('hazir');
      return;
    }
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

  /* ---------- FAZ-2 / Y-1: pilot mod Bearer katmanı ----------------------

     Pilot modda (koşullar giris.js `pilotYapilandirma` ile AYNIDIR) ortak
     kayda erişim YALNIZ kullanıcının Supabase Auth `access_token`'ı iledir:
       · `apikey` başlığı publishable (anon) anahtardır: Supabase'in istediği
         proje kimliğidir, yetki VERMEZ (yetkiyi RLS + `authenticated` rolü
         belirler).
       · `Authorization` başlığı DAİMA `Bearer <access_token>` olur; token
         yalnız `ISG.giris.pilotTokenAl()` üzerinden okunur, burada SAKLANMAZ,
         localStorage'a yazılmaz ve loglanmaz.
       · Token yoksa istek HİÇ OLUŞTURULMAZ (fail-closed): `fetch` çağrılmaz,
         anon anahtarla veri istenmez; durum "oturum gerekli" olarak bildirilir
         ve uygulama yerel kayıtla çalışmayı sürdürür.
       · İstek adresi DAİMA `ISG_KIMLIK.url` (pilot proje) olur: elle girilmiş
         ya da tarayıcı deposunda kalmış bir adres token'ı başka sunucuya
         taşıyamaz.
       · Sunucu hata gövdeleri (`message`/`hint`/`details`) kullanıcıya
         TAŞINMAZ; `istek()` ile aynı H.8-C kuralı geçerlidir.

     Eski GitHub Pages / yerel mod (ISG_KIMLIK yok, `sifreAktarimi !== false`
     ya da dondurulmuş eski proje `liosxpgtdbtpharkirmt`) bu katmanı HİÇ
     görmez; davranışı birebir eskisi gibidir. */
  var PILOT_PROJE_DESENI = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i;
  var PILOT_ESKI_PROJE_DESENI = /^https:\/\/liosxpgtdbtpharkirmt\.supabase\.co$/i;
  var PILOT_ANAHTAR_YER_TUTUCU = /BURAYA|PLACEHOLDER|YENI-PILOT/i;
  var PILOT_GIZLI_ONEK = /^sb_secret_/i;
  var PILOT_PUBLISHABLE_ONEK = 'sb_publishable_';
  var PILOT_OTURUM_MESAJI =
    'Ortak kayda erişmek için oturum açın; veriler yalnızca bu cihazda tutuluyor.';
  /* Pilot şemasındaki 11 tablo (02 + 03 + FAZ-4.4 modül tabloları). Tablo
     adı YALNIZ bu listeden gelir. `isg_saglik` bu turda YENİDEN eklenmedi;
     mevcut K-03 kapılı okuma/yazma yolu aynen korunur. */
  var PILOT_TABLOLARI = [
    'isg_osgb', 'isg_isyeri', 'isg_uyelik', 'isg_uyelik_isyeri',
    'isg_saglik', 'isg_saglik_erisim_talep', 'isg_denetim_iz',
    'isg_personel', 'isg_dosya_kontrol', 'isg_calisma_plani', 'isg_sablon'
  ];

  /* JWT gövdesindeki `role` alanı; çözülemezse null (çağıran RET sayar).
     giris.js `pilotAnahtarRolu` ile aynı kural — tek doğruluk kaynağı odur,
     bu kopya savunma amaçlıdır (bulut.js giris.js'ten ÖNCE yüklenir). */
  function pilotAnahtarRolu(anahtar) {
    var parcalar = String(anahtar || '').split('.');
    if (parcalar.length !== 3) { return null; }
    if (typeof global.atob !== 'function') { return null; }
    var govde = parcalar[1].replace(/-/g, '+').replace(/_/g, '/');
    while (govde.length % 4 !== 0) { govde += '='; }
    try {
      var veri = JSON.parse(global.atob(govde));
      if (!veri || typeof veri !== 'object') { return null; }
      return typeof veri.role === 'string' ? veri.role : null;
    } catch (hata) {
      return null;
    }
  }

  /* O-1 kuralı: tarayıcıya gömülen anahtar yalnız publishable (anon) olabilir.
     Gizli (RLS'i atlayan) anahtar, placeholder ve çözülemeyen değer REDDEDİLİR. */
  function pilotAnahtarGecerliMi(anahtar) {
    if (!anahtar || anahtar.length < 20) { return false; }
    if (PILOT_ANAHTAR_YER_TUTUCU.test(anahtar)) { return false; }
    if (PILOT_GIZLI_ONEK.test(anahtar)) { return false; }
    if (anahtar.indexOf(PILOT_PUBLISHABLE_ONEK) === 0) { return true; }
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
    /* Dondurulmuş eski GitHub Pages projesi: pilot katman KAPALI. */
    if (ham.pilotAuth !== true && PILOT_ESKI_PROJE_DESENI.test(url)) { return null; }
    return { url: url, anahtar: anahtar };
  }

  function pilotModu() { return !!pilotYapilandirma(); }

  /* access_token yalnız bellekten (giris.js) okunur. Kaynak yoksa null:
     çağıran fail-closed davranır. */
  function pilotToken() {
    var g = ISG.giris;
    if (!g || typeof g.pilotTokenAl !== 'function') { return null; }
    try {
      var token = g.pilotTokenAl();
      return (typeof token === 'string' && token) ? token : null;
    } catch (hata) {
      return null;
    }
  }

  /* Y-1 fail-closed hatası: istek ATILMADI. `tur='oturum_yok'` hataDurumu
     içinde bağlantı hatası değil, güvenli yerel-çalışma durumu olarak işlenir. */
  function pilotOturumHatasi() {
    var hata = new Error(PILOT_OTURUM_MESAJI);
    hata.tur = 'oturum_yok';
    return hata;
  }

  /* Pilot şemasında ESKİ `isg_veri` JSONB tablosu YOKTUR. Bu yüzden pilot
     modda eski eşitleme yolu hiç çalışmaz (`hazirMi` false döner): anon ya da
     Bearer fark etmeksizin o yola istek atılmaz. Veri erişimi `ISG.bulut.pilot`
     yardımcılarıyla pilot tablolara yapılır. */
  function eskiEsitlemeKapaliMi() { return pilotModu(); }

  /* FAZ-3.5 / B-4: pilot modda ESKİ bulut ayarı (proje adresi + anon anahtar +
     oda) KULLANILMAZ; pilot veri erişimi yalnız pilot oturumun
     `Bearer <access_token>`'ı ile pilot tablolara gider (`ISG.bulut.pilot`).
     Bu yüzden pilot modda `baglan()` ve `ayarYaz()` HİÇBİR ŞEY YAZMAZ:
     `AYAR_ANAHTAR`, `DURUM_ANAHTAR` ve `KAPALI_ANAHTAR` dokunulmaz, zamanlayıcı
     kurulmaz, istek üretilmez. `baglan()` sabit metinli ret döner (fail-closed);
     anonim anahtar + oda ile eski `isg_veri` yoluna dönüş yolu kalmaz. */
  var PILOT_AYAR_KAPALI_MESAJI =
    'Pilot modda ortak kayıt ayarları elle girilmez; oturum açtığınızda kayıtlar güvenli bağlantıyla eşitlenir.';

  function pilotAyarKapali() {
    return { baglandi: false, kod: 'pilot_mod', mesaj: PILOT_AYAR_KAPALI_MESAJI };
  }

  /* Pilot tablolara giden TEK HTTP turu. `yol` = `/rest/v1/<tablo><sorgu>`;
     tablo adı `pilotTabloYolu` içindeki BEYAZ LİSTEDEN gelir.
     Sözleşme `istek()` ile aynıdır: 2xx → { tamam, kod, govde, basliklar };
     HTTP hatası → tur='http' + durum/kod; ağ → 'ag'; zaman aşımı →
     'zaman_asimi'; token yok → 'oturum_yok' (fetch HİÇ ÇAĞRILMAZ). */
  function pilotIstek(yol, secenekler) {
    var yap = pilotYapilandirma();
    if (!yap) {
      var yok = new Error('Pilot bulut yapılandırması yok.');
      yok.tur = 'pilot_yok';
      return Promise.reject(yok);
    }
    /* Yol da beyaz listeden geçer: `/rest/v1/<7 tablodan biri>` + isteğe bağlı
       `?sorgu`. Başka tablo/yol (ör. eski `isg_veri`) bu kapıdan geçemez. */
    if (!pilotYolIzinliMi(yol)) {
      return Promise.reject(pilotGecersizHata('Pilot yol beyaz listede değil.'));
    }
    var token = pilotToken();
    if (!token) { return Promise.reject(pilotOturumHatasi()); }
    if (typeof global.fetch !== 'function') {
      var destek = new Error('Tarayıcı bulut bağlantısını desteklemiyor.');
      destek.tur = 'destek_yok';
      return Promise.reject(destek);
    }

    var sec = secenekler || {};
    var basliklar = {
      apikey: yap.anahtar,
      Authorization: 'Bearer ' + token,
      Accept: 'application/json'
    };
    var istekSecenek = {
      method: sec.method || 'GET',
      headers: basliklar,
      cache: 'no-store'
    };
    if (sec.body) {
      basliklar['Content-Type'] = 'application/json';
      istekSecenek.body = JSON.stringify(sec.body);
    }
    if (sec.prefer) { basliklar.Prefer = sec.prefer; }

    var kontrol = null;
    if (typeof global.AbortController === 'function') {
      kontrol = new global.AbortController();
      istekSecenek.signal = kontrol.signal;
    }
    var zamanlayici = global.setTimeout(function () {
      if (kontrol) { kontrol.abort(); }
    }, ZAMAN_ASIMI);

    return global.fetch(yap.url + yol, istekSecenek).then(function (yanit) {
      global.clearTimeout(zamanlayici);
      return yanit.text().then(function (metin) {
        var ham = typeof metin === 'string' ? metin : '';
        var cozulen = null;
        if (ham.trim()) {
          try { cozulen = JSON.parse(ham); } catch (hata) { cozulen = null; }
        }
        if (!yanit.ok) {
          /* H.8-C: sunucunun message/hint/details alanları BURADA OKUNMAZ;
             kullanıcıya yalnız sabit metin gider. */
          var ret = new Error('Bulut isteği reddedildi (HTTP ' + yanit.status + ').');
          ret.tur = 'http';
          ret.durum = yanit.status;
          ret.kod = yanit.status;
          throw ret;
        }
        return {
          tamam: true,
          kod: yanit.status || 200,
          govde: cozulen,
          basliklar: yanit.headers || null
        };
      }, function (hata) {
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

  /* Yol beyaz listesi: `/rest/v1/<7 tablodan biri>` + isteğe bağlı `?sorgu`.
     Tablo adından sonra yalnız `?` (sorgu) gelebilir; başka bir tabloya
     (ör. `/rest/v1/isg_veri`) veya dış adrese giden yol REDDEDİLİR. */
  function pilotYolIzinliMi(yol) {
    var metin = String(yol || '');
    for (var i = 0; i < PILOT_TABLOLARI.length; i += 1) {
      var onek = '/rest/v1/' + PILOT_TABLOLARI[i];
      if (metin.indexOf(onek) !== 0) { continue; }
      var kalan = metin.slice(onek.length);
      if (kalan === '' || kalan.charAt(0) === '?') { return true; }
    }
    /* FAZ-4.1 / FAZ-4.3 / FAZ-4.4 / FAZ-4.5: dört Edge Function yolu — üye
       ekleme (`ekip-uye-ekle`), üye listesi (`ekip-uye-listele`), üye güncelleme
       (`ekip-uye-guncelle`) ve üye parola yenileme (`ekip-sifre-yenile`). Tam
       eşleşme: sorgu dizesi, ek yol parçası ya da başka bir fonksiyon adı kabul
       edilmez. Böylece ekip istekleri de aynı Bearer + 401-yenileme kapısından
       (`pilotIstekYenilemeli`) geçer. */
    if (metin === PILOT_EKIP_YOLU) { return true; }
    if (metin === PILOT_EKIP_LISTE_YOLU) { return true; }
    if (metin === PILOT_EKIP_GUNCELLE_YOLU) { return true; }
    if (metin === PILOT_EKIP_SIFRE_YOLU) { return true; }
    return false;
  }

  /* Tablo adı BEYAZ LİSTEDEN gelir; sorgu dizesi çağıran tarafından kurulur
     (ör. `?select=id,ad,aktif&aktif=eq.true&order=ad.asc`). */
  function pilotTabloYolu(tablo, sorgu) {
    if (PILOT_TABLOLARI.indexOf(String(tablo)) < 0) { return null; }
    var ek = String(sorgu || '');
    if (ek && ek.charAt(0) !== '?') { ek = '?' + ek; }
    return '/rest/v1/' + tablo + ek;
  }

  function pilotGecersizHata(mesaj, tur) {
    var hata = new Error(mesaj);
    hata.tur = tur || 'pilot_gecersiz';
    return hata;
  }

  /* ---------- FAZ-3.2: 401 → tek yenileme denemesi ------------------------

     Pilot tablo isteği HTTP 401 dönerse (access_token süresi dolmuş olabilir)
     `ISG.giris.pilotTokenYenile()` EN FAZLA BİR kez çağrılır ve istek BİR kez
     yinelenir. Kurallar:
       · Yenileme başarılıysa istek yeni `Bearer <access_token>` ile tekrar
         gider (`pilotIstek` token'ı her çağrıda `pilotTokenAl`'dan okur).
       · Yenileme başarısızsa giris.js bütün pilot oturum durumunu temizler ve
         `tur='oturum_yok'` reddedilir: fail-closed (yeniden giriş gerekir).
       · Yenilemeden sonra ikinci istek de 401 dönerse DÖNGÜ KURULMAZ;
         `oturum_yok` ile kapanır. `anon` anahtarla veri istenmez.
       · 401 dışındaki hatalar (403, 409, ağ, zaman aşımı...) olduğu gibi
         çağırana geçer; yenileme denenmez. */
  function pilotYetkiReddiMi(hata) {
    return !!(hata && hata.tur === 'http' && Number(hata.durum || hata.kod) === 401);
  }

  function pilotIstekYenilemeli(yol, secenekler) {
    return pilotIstek(yol, secenekler).then(function (yanit) {
      return yanit;
    }, function (hata) {
      if (!pilotYetkiReddiMi(hata)) { throw hata; }
      var g = ISG.giris;
      if (!g || typeof g.pilotTokenYenile !== 'function') {
        throw pilotOturumHatasi();
      }
      return g.pilotTokenYenile().then(function () {
        /* Tek yeniden deneme: burada `pilotIstek` (sarmalayıcı DEĞİL)
           çağrılır; ikinci 401 yeni bir yenileme başlatmaz. */
        return pilotIstek(yol, secenekler);
      }).then(function (yanit) {
        return yanit;
      }, function (ikinci) {
        if (ikinci && ikinci.tur === 'oturum_yok') { throw ikinci; }
        if (pilotYetkiReddiMi(ikinci)) { throw pilotOturumHatasi(); }
        throw ikinci;
      });
    });
  }

  /* Okuma: GET /rest/v1/<tablo><sorgu> → Promise<Array>. Dizi olmayan gövde
     boş dizi döner; "okunamadı" ile "boş" ayrımı gerekiyorsa `pilotIstek`. */
  function pilotListele(tablo, sorgu) {
    var yol = pilotTabloYolu(tablo, sorgu);
    if (!yol) { return Promise.reject(pilotGecersizHata('Bilinmeyen pilot tablo.')); }
    return pilotIstekYenilemeli(yol, { method: 'GET' }).then(function (yanit) {
      return Array.isArray(yanit.govde) ? yanit.govde : [];
    });
  }

  /* Ekleme: POST /rest/v1/<tablo> (Prefer: return=representation).
     Koşulsuz upsert (`resolution=merge-duplicates`) KULLANILMAZ: çakışma 409
     olur ve mevcut kayıt ezilmez (bulut.js'in çakışma kuralıyla aynı). */
  function pilotEkle(tablo, kayit, sorgu) {
    if (PILOT_SALT_OKUNUR_TABLOLAR.indexOf(String(tablo)) >= 0) {
      return Promise.reject(pilotGecersizHata('Pilot tablo salt okunur: ' + String(tablo)));
    }
    var yol = pilotTabloYolu(tablo, sorgu);
    if (!yol) { return Promise.reject(pilotGecersizHata('Bilinmeyen pilot tablo.')); }
    var govde = Array.isArray(kayit) ? kayit : [kayit];
    var gecerli = govde.length > 0 && govde.every(function (satir) {
      return satir && typeof satir === 'object' && !Array.isArray(satir);
    });
    if (!gecerli) {
      return Promise.reject(pilotGecersizHata(
        'Pilot kaydı geçersiz (nesne ya da nesne dizisi bekleniyordu).'));
    }
    return pilotIstekYenilemeli(yol, {
      method: 'POST', body: govde, prefer: 'return=representation'
    }).then(function (yanit) {
      return Array.isArray(yanit.govde) ? yanit.govde : [];
    });
  }

  /* Güncelleme: PATCH /rest/v1/<tablo>?<sorgu> (Prefer: return=representation).
     Filtresiz toplu güncelleme YASAK: sorgu `id=eq.<değer>` süzgeci taşımak
     zorundadır (yanlışlıkla bütün tabloyu ezen bir PATCH oluşamaz). */
  function pilotGuncelle(tablo, kayit, sorgu) {
    if (PILOT_SALT_OKUNUR_TABLOLAR.indexOf(String(tablo)) >= 0) {
      return Promise.reject(pilotGecersizHata('Pilot tablo salt okunur: ' + String(tablo)));
    }
    var ek = String(sorgu || '');
    if (!/(^|[?&])id=eq\.[^&]+/.test(ek)) {
      return Promise.reject(pilotGecersizHata(
        'Pilot güncelleme kimlik süzgeci ister (id=eq.).'));
    }
    var yol = pilotTabloYolu(tablo, ek);
    if (!yol) { return Promise.reject(pilotGecersizHata('Bilinmeyen pilot tablo.')); }
    if (!kayit || typeof kayit !== 'object' || Array.isArray(kayit)) {
      return Promise.reject(pilotGecersizHata('Pilot güncelleme gövdesi geçersiz.'));
    }
    return pilotIstekYenilemeli(yol, {
      method: 'PATCH', body: kayit, prefer: 'return=representation'
    }).then(function (yanit) {
      return Array.isArray(yanit.govde) ? yanit.govde : [];
    });
  }

  /* K-20: koşullu silme. Filtresiz DELETE YASAK: sorgu `id=eq.<uuid>`
     süzgeci taşımak zorundadır. `Prefer: return=representation` sayesinde
     0 satır (`[]`) ile silinen satır ayırt edilir; CAS koşulu çağıranın
     sorgusundadır (`&satir_surum=eq.<n>`). */
  function pilotSil(tablo, sorgu) {
    if (PILOT_SALT_OKUNUR_TABLOLAR.indexOf(String(tablo)) >= 0) {
      return Promise.reject(pilotGecersizHata('Pilot tablo salt okunur: ' + String(tablo)));
    }
    var ek = String(sorgu || '');
    if (!/(^|[?&])id=eq\.[^&]+/.test(ek)) {
      return Promise.reject(pilotGecersizHata(
        'Pilot silme kimlik süzgeci ister (id=eq.).'));
    }
    var yol = pilotTabloYolu(tablo, ek);
    if (!yol) { return Promise.reject(pilotGecersizHata('Bilinmeyen pilot tablo.')); }
    return pilotIstekYenilemeli(yol, {
      method: PILOT_SILME_METHOD, prefer: 'return=representation'
    }).then(function (yanit) {
      return Array.isArray(yanit.govde) ? yanit.govde : [];
    });
  }

  /* Oturumdaki pilot yansımadan auth kullanıcı kimliği (auth.users.id).
     Yerel yansıma kimliği `pilot-<uid>` biçimindedir; `pilotUserId` auth uid'dir. */
  function pilotKullaniciKimligi() {
    var o = oturumAl();
    if (!o || !o.kullaniciId) { return ''; }
    var kayit = null;
    try {
      if (ISG.depo && typeof ISG.depo.kullaniciBul === 'function') {
        kayit = ISG.depo.kullaniciBul(o.kullaniciId);
      }
    } catch (hata) {
      kayit = null;
    }
    if (!kayit || kayit.pilot !== true) { return ''; }
    return String(kayit.pilotUserId || '');
  }

  /* `isg_denetim_iz` (append-only) kaydı: alanlar BEYAZ LİSTEDEN geçer.
     `kullanici_id` çağırandan ALINMAZ, oturumdan türetilir (RLS INSERT
     politikası `kullanici_id = auth.uid()` ister). `modul`/`tur` (06 ile
     eklenen sütunlar) isteğe bağlıdır; verilmezse hiç yazılmaz (NULL kalır).
     Ham PII/sağlık içeriği taşıyabilecek serbest alanlar dışarıdadır.

     OpenCode B-3 (FAZ-3.1): `zaman` beyaz listede DEĞİLDİR. Sütunun varsayılanı
     sunucudadır (`03` §3: `zaman timestamptz not null default now()`) ve istemci
     saatinden gelen/zorlanan bir denetim zamanı izin gerçekliğini bozar.
     Çağıran `zaman` gönderirse sessizce düşer (gövdeye hiç girmez).

     OpenCode B-2 (FAZ-3.1): `modul`/`tur` serbest metin değildir. `06` bu iki
     sütunu NULLABLE + CHECK'siz ekledi (bkz. `06` dosyası kapsam notu ve
     "Kabul edilen riskler" R-2), bu yüzden sınır İSTEMCİDE uygulanır ve
     `03` §3'teki `islem` ad alanıyla aynı kurala bağlanır: kırpılır, en çok 64
     karakter, kontrol karakteri içeremez, `^[A-Za-z][A-Za-z0-9_.:/-]*$` desenine
     uyar. Kurala UYMAYAN değer taşınmaz; alan hiç yazılmaz (NULL kalır). */
  var PILOT_DENETIM_ALANLARI = ['islem', 'isyeri_id', 'ozet', 'modul', 'tur'];
  var PILOT_DENETIM_ETIKET_MAKS = 64;
  var PILOT_DENETIM_ETIKET_DESEN = /^[A-Za-z][A-Za-z0-9_.:/-]*$/;
  /* C0 kontrol karakterleri + DEL: denetim izi dışa aktarımında (CSV/log)
     görünmez içerik ya da satır enjeksiyonu taşıyamaz. */
  var PILOT_DENETIM_KONTROL = /[\u0000-\u001F\u007F]/;

  /* `modul`/`tur` için tek bir etiket değeri: geçersizse `null` (alan atlanır).
     Yalnız dize kabul edilir; sayı/boolean/nesne sessizce düşer (`true` →
     "true" gibi bir etiket yazılmaz). */
  function pilotDenetimEtiketi(deger) {
    if (typeof deger !== 'string') { return null; }
    var metin = deger;
    if (PILOT_DENETIM_KONTROL.test(metin)) { return null; }
    metin = metin.trim();
    if (!metin) { return null; }
    if (metin.length > PILOT_DENETIM_ETIKET_MAKS) {
      metin = metin.slice(0, PILOT_DENETIM_ETIKET_MAKS).trim();
    }
    return PILOT_DENETIM_ETIKET_DESEN.test(metin) ? metin : null;
  }

  function pilotDenetimIzKaydi(girdi) {
    var kaynak = (girdi && typeof girdi === 'object') ? girdi : {};
    var kayit = {};
    var kullanici = pilotKullaniciKimligi();
    if (kullanici) { kayit.kullanici_id = kullanici; }
    PILOT_DENETIM_ALANLARI.forEach(function (alan) {
      var deger = kaynak[alan];
      if (deger === undefined || deger === null || deger === '') { return; }
      if (alan === 'modul' || alan === 'tur') {
        var etiket = pilotDenetimEtiketi(deger);
        if (etiket) { kayit[alan] = etiket; }
        return;
      }
      kayit[alan] = typeof deger === 'string' ? deger : String(deger);
    });
    return kayit;
  }

  function pilotDenetimIzYaz(girdi) {
    if (!pilotToken()) { return Promise.reject(pilotOturumHatasi()); }
    if (!pilotKullaniciKimligi()) { return Promise.reject(pilotOturumHatasi()); }
    var kayit = pilotDenetimIzKaydi(girdi);
    if (!kayit.islem) {
      return Promise.reject(pilotGecersizHata('Denetim izi için işlem adı zorunludur.'));
    }
    return pilotEkle('isg_denetim_iz', kayit);
  }

  /* ---------- FAZ-3.2: ilk gerçek tablo okuma/yazma bağlantısı -------------

     Kapsam: `isg_osgb` + `isg_isyeri` okuma, `isg_isyeri` yazma ve her
     yazmadan sonra `isg_denetim_iz` kaydı. Eski `isg_veri` JSONB yolu bu
     katmanda HİÇ kullanılmaz (pilot şemasında böyle bir tablo yoktur).
     Bütün çağrılar `pilotIstekYenilemeli` üzerinden gider: `Bearer
     <access_token>` + 401'de tek yenileme denemesi. */

  var PILOT_OSGB_SORGUSU = '?select=id,ad,aktif&aktif=eq.true&order=ad.asc';
  var PILOT_ISYERI_SORGUSU =
    '?select=id,osgb_id,ad,tehlike_sinifi,aktif&aktif=eq.true&order=ad.asc';
  /* Yerel metin kimlik (ör. `iy-3`) ↔ pilot uuid defteri. YALNIZ yerel
     depoda tutulur, sunucuya yazılmaz. Defter kaybolursa uuid sunucudan
     `osgb_id` + `ad` ile yeniden çözülür (plan R-4). */
  var PILOT_ESLEME_ANAHTAR = 'isgtakip.pilot.esleme';
  var PILOT_UUID_DESENI =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  /* Yerel `tehlikeSinifi` değerleri (`az` / `tehlikeli` / `cokTehlikeli`,
     index.html işyeri formu) → `isg_isyeri.tehlike_sinifi` CHECK değerleri
     (`02_cekirdek_tablolar.sql`: az | tehlikeli | cok_tehlikeli). */
  var PILOT_TEHLIKE_ESLEME = {
    az: 'az', tehlikeli: 'tehlikeli',
    cokTehlikeli: 'cok_tehlikeli', cok_tehlikeli: 'cok_tehlikeli'
  };
  /* Son başarılı kapsam okuması (yalnız bellek; kullanıcıya özel veri). */
  var pilotSonKapsam = null;

  /* Oturumdaki pilot yansımadan OSGB kimliği (`isg_uyelik.osgb_id`).
     Çağırandan ALINMAZ; pilot yansıması olmayan oturumda boş döner. */
  function pilotOsgbKimligi() {
    var o = oturumAl();
    if (!o || !o.kullaniciId) { return ''; }
    var kayit = null;
    try {
      if (ISG.depo && typeof ISG.depo.kullaniciBul === 'function') {
        kayit = ISG.depo.kullaniciBul(o.kullaniciId);
      }
    } catch (hata) {
      kayit = null;
    }
    if (!kayit || kayit.pilot !== true) { return ''; }
    return String(kayit.osgbId || '');
  }

  /* K-21 (27.12.2026): modül defteri `tablo|yerelId` anahtarı ve
     `{ u: <uuid>, s: <satir_surum> }` nesnesi tutar. Eski düz `string`
     kayıtlar okurken `{ u: <uuid>, s: null }` olarak kabul edilir. */
  var PILOT_MODUL_ONEKLERI = {
    isg_personel: 'personel',
    isg_dosya_kontrol: 'dosya',
    isg_calisma_plani: 'plan'
  };
  /* K-16: bu fazda şablon tablosu istemcide yalnız okunur. */
  var PILOT_SALT_OKUNUR_TABLOLAR = ['isg_sablon'];
  var PILOT_SILME_METHOD = 'DELETE';

  function pilotEslemeUuid(deger) {
    if (typeof deger === 'string') {
      return PILOT_UUID_DESENI.test(deger) ? deger : '';
    }
    if (deger && typeof deger === 'object') {
      var u = String(deger.u || '');
      return PILOT_UUID_DESENI.test(u) ? u : '';
    }
    return '';
  }

  function pilotEslemeSurum(deger) {
    if (!deger || typeof deger !== 'object') { return null; }
    var s = Number(deger.s);
    return (Number.isInteger(s) && s >= 1) ? s : null;
  }

  function pilotEslemeHamOku() {
    var ham = oku(PILOT_ESLEME_ANAHTAR);
    return (ham && typeof ham === 'object' && !Array.isArray(ham)) ? ham : {};
  }

  function pilotEslemeOku() {
    var ham = pilotEslemeHamOku();
    var esleme = {};
    Object.keys(ham).forEach(function (anahtar) {
      var deger = ham[anahtar];
      var uuid = pilotEslemeUuid(deger);
      if (!uuid) { return; }
      esleme[anahtar] = { u: uuid, s: pilotEslemeSurum(deger) };
    });
    return esleme;
  }

  /* FAZ-3.6 uyumluluğu: isg_isyeri defteri düz uuid dizgesi olarak yazılır;
     okuma her iki biçimi kabul eder. */
  function pilotEslemeKaydet(yerelId, uuid, surum) {
    var anahtar = String(yerelId || '').trim();
    var kimlik = String(uuid || '');
    if (!anahtar || !PILOT_UUID_DESENI.test(kimlik)) { return; }
    var ham = pilotEslemeHamOku();
    var n = Number(surum);
    if (surum === undefined || !(Number.isInteger(n) && n >= 1)) {
      ham[anahtar] = kimlik;
    } else {
      ham[anahtar] = { u: kimlik, s: n };
    }
    yaz(PILOT_ESLEME_ANAHTAR, ham);
  }

  function pilotModulAnahtari(tablo, yerelId) {
    var onek = PILOT_MODUL_ONEKLERI[String(tablo || '')] || '';
    var kimlik = String(yerelId || '').trim();
    if (!onek || !kimlik) { return ''; }
    return onek + '|' + kimlik;
  }

  function pilotModulEslemeKaydet(tablo, yerelId, uuid, surum) {
    var anahtar = pilotModulAnahtari(tablo, yerelId);
    var kimlik = String(uuid || '');
    if (!anahtar || !PILOT_UUID_DESENI.test(kimlik)) { return; }
    var ham = pilotEslemeHamOku();
    var n = Number(surum);
    ham[anahtar] = (Number.isInteger(n) && n >= 1)
      ? { u: kimlik, s: n }
      : { u: kimlik };
    yaz(PILOT_ESLEME_ANAHTAR, ham);
  }

  function pilotModulEslemeTemizle(tablo, yerelId) {
    var anahtar = pilotModulAnahtari(tablo, yerelId);
    if (!anahtar) { return; }
    var ham = pilotEslemeHamOku();
    if (!Object.prototype.hasOwnProperty.call(ham, anahtar)) { return; }
    delete ham[anahtar];
    yaz(PILOT_ESLEME_ANAHTAR, ham);
  }

  function pilotModulEsleme(tablo, yerelId) {
    var anahtar = pilotModulAnahtari(tablo, yerelId);
    var esleme = pilotEslemeOku();
    var kayit = anahtar ? esleme[anahtar] : null;
    return {
      anahtar: anahtar,
      uuid: pilotEslemeUuid(kayit),
      surum: pilotEslemeSurum(kayit)
    };
  }

  /* Yerel işyeri kaydından `isg_isyeri` satırı. Tabloda OLMAYAN yerel
     alanlar (çalışan sayısı, adres, görevlendirme...) bu satıra GİRMEZ.
     Ad 2–200 karakter (02 CHECK), tehlike sınıfı eşlemesi ve OSGB uuid'si
     zorunludur; eksikse satır üretilmez (istek atılmaz). */
  function pilotIsyeriSatiri(kayit) {
    var kaynak = (kayit && typeof kayit === 'object') ? kayit : {};
    var ad = String(kaynak.ad || '').trim();
    var tehlike = PILOT_TEHLIKE_ESLEME[String(kaynak.tehlikeSinifi || '').trim()] || '';
    var osgb = pilotOsgbKimligi();
    if (ad.length < 2 || ad.length > 200) { return null; }
    if (!tehlike) { return null; }
    if (!PILOT_UUID_DESENI.test(osgb)) { return null; }
    return { osgb_id: osgb, ad: ad, tehlike_sinifi: tehlike };
  }

  /* FAZ-3.6: ters eşleme — `PILOT_TEHLIKE_ESLEME` tablosunun tersi.
     `isg_isyeri.tehlike_sinifi` CHECK değerleri → yerel `tehlikeSinifi`. */
  var PILOT_TEHLIKE_GERI = {
    az: 'az', tehlikeli: 'tehlikeli', cok_tehlikeli: 'cokTehlikeli'
  };

  /* FAZ-3.6: `isg_isyeri` satırı → yerel işyeri alanları (okuma yönü).
     Tabloda OLMAYAN yerel alanlar (çalışan sayısı, adres, SGK sicil, sektör,
     yetkili, görevlendirme, onay yetkilisi, acil plan...) burada ÜRETİLMEZ;
     birleştirme mevcut kaydın bu alanlarına dokunmaz. Satır geçersizse
     (uuid yok, ad 2–200 dışı, tehlike sınıfı tanınmıyor) null döner ve satır
     yok sayılır — uydurma kayıt üretilmez. `osgb_id` uuid değilse `kurumId`
     boş bırakılır; yerel `kurumId`'yi çağıran (depo) korur. */
  function pilotIsyeriYerelAlanlar(satir) {
    var kaynak = (satir && typeof satir === 'object') ? satir : {};
    var uuid = String(kaynak.id || '').trim();
    if (!PILOT_UUID_DESENI.test(uuid)) { return null; }
    var ad = String(kaynak.ad || '').trim();
    if (ad.length < 2 || ad.length > 200) { return null; }
    var tehlike = PILOT_TEHLIKE_GERI[String(kaynak.tehlike_sinifi || '').trim()] || '';
    if (!tehlike) { return null; }
    var osgb = String(kaynak.osgb_id || '').trim();
    return {
      bulutUuid: uuid,
      ad: ad,
      tehlikeSinifi: tehlike,
      kurumId: PILOT_UUID_DESENI.test(osgb) ? osgb : ''
    };
  }

  /* FAZ-3.6: pilot `isg_isyeri` satırlarını YEREL işyerleri listesiyle eşitler
     (bulut uuid ↔ yerel `id`). Kapılar: pilot mod kapalı / pilot oturum yok /
     yerel katman hazır değil → HİÇ istek atılmaz ve `null` döner (eski mod
     davranışı bit-bit korunur). Sunucu hata gövdesi çağırana TAŞINMAZ: ret
     `pilotIstek`/`guvenliHataMesaji` zincirinden sabit metinle gelir.
     `satirlar` verilirse (ör. `kapsamOku()` sonucu) ikinci bir okuma isteği
     ATILMAZ; verilmezse `isg_isyeri` bir kez okunur.
     Dönüş: Promise<{ eklenen, guncellenen, degisen, atlanan, toplam } | null>. */
  function pilotIsyeriEsitle(satirlar) {
    if (!pilotModu() || !pilotToken()) { return Promise.resolve(null); }
    var yerel = (typeof ISG !== 'undefined' && ISG && ISG.depo) ? ISG.depo : null;
    if (!yerel || typeof yerel.pilotIsyeriBirlestir !== 'function') {
      return Promise.resolve(null);
    }
    var hazirlik = Array.isArray(satirlar)
      ? Promise.resolve(satirlar)
      : pilotListele('isg_isyeri', PILOT_ISYERI_SORGUSU);
    return hazirlik.then(function (gelen) {
      var alanlar = [];
      var atlanan = 0;
      (Array.isArray(gelen) ? gelen : []).forEach(function (satir) {
        var cevrilen = pilotIsyeriYerelAlanlar(satir);
        if (cevrilen) { alanlar.push(cevrilen); } else { atlanan += 1; }
      });
      var sonuc = yerel.pilotIsyeriBirlestir(alanlar, {
        esleme: pilotEslemeOku(),
        eslemeKaydet: pilotEslemeKaydet
      }) || {};
      var eklenen = Number(sonuc.eklenen) || 0;
      var guncellenen = Number(sonuc.guncellenen) || 0;
      return {
        eklenen: eklenen,
        guncellenen: guncellenen,
        degisen: eklenen + guncellenen,
        atlanan: atlanan,
        toplam: alanlar.length
      };
    });
  }

  /* ---------- FAZ-4.1c: `isg_uyelik_isyeri` atama eşitlemesi ---------------

     `ekip-uye-ekle` Edge Function'ı üyeyi `isg_uyelik` + `isg_uyelik_isyeri`
     satırlarıyla oluşturur; ancak yerel kapsam (`kullanicilar[].isyerleri`)
     yalnız yerel hesap kaydından okunur (`yetki.js` `kapsamHesapla`). Bu blok
     oturumdaki kullanıcının KENDİ atamalarını okuyup yerel kapsama çevirir:

       · Sorgu `user_id = <oturumdaki auth uid>` süzgeciyle gider; kimlik
         ÇAĞIRANDAN ALINMAZ (`pilotKullaniciKimligi`). RLS aynı sınırı ayrıca
         çizer (çift kilit).
       · K-4 kuralı birebir uygulanır (04 `isg_erisim_var`): veri erişimi
         (`erisim_izni`) ve görevlendirme (`aktif_gorevlendirme`) AYRI
         bayraklardır, ikisi de `true` olmalıdır; tarih aralığı bugünü
         kapsamalıdır (boş = sınırsız).
       · `isyeri_id` (uuid) → yerel işyeri `id` eşlemesi `pilotIsyeriEsitle()`
         sonrası yerel kayıtların `bulutUuid` bağı ve eşleme defteriyle
         yapılır; karşılığı olmayan atama kapsam ÜRETMEZ (fail-closed).
       · Boş liste kapsamı GENİŞLETMEZ: atama yoksa ya da okuma başarısızsa
         kapsam boş kalır. `tumIsyerleri` bu yoldan AÇILMAZ.
     Kapılar: pilot mod kapalı / pilot oturum yok / yerel katman hazır değil →
     istek atılmaz, `null` döner (eski mod davranışı bit-bit korunur). */

  var PILOT_ATAMA_SORGUSU =
    '?select=isyeri_id,erisim_izni,aktif_gorevlendirme,baslangic_tarihi,bitis_tarihi';
  /* Sunucu `date` sütunu tam `YYYY-AA-GG` döner; kesme (slice) YAPILMAZ:
     kırpma `2026-13-99x` gibi bozuk değeri geçerli tarih gibi gösterirdi. */
  var PILOT_TARIH_DESENI = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

  /* Bugünün YEREL tarihi (YYYY-AA-GG): sunucudaki `current_date` kuralının
     istemci karşılığı. Saat dilimi kayması olmasın diye yerel gün alınır. */
  function pilotBugun() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
  }

  /* K-4 süzgeci: iki bayrak AYRI ve ikisi de `true`; tarih aralığı bugünü
     kapsar (`baslangic_tarihi <= bugün <= bitis_tarihi`, boş = sınırsız).
     Biçimi bozuk tarih ya da eksik bayrak satırı REDDEDİLİR (fail-closed). */
  function pilotAtamaGecerliMi(satir, bugun) {
    if (!satir || typeof satir !== 'object') { return false; }
    if (satir.erisim_izni !== true) { return false; }
    if (satir.aktif_gorevlendirme !== true) { return false; }
    var bas = String(satir.baslangic_tarihi || '').trim();
    var bit = String(satir.bitis_tarihi || '').trim();
    if (bas && !PILOT_TARIH_DESENI.test(bas)) { return false; }
    if (bit && !PILOT_TARIH_DESENI.test(bit)) { return false; }
    if (bas && bas > bugun) { return false; }
    if (bit && bit < bugun) { return false; }
    return true;
  }

  /* K-4'ten geçen atamaların `isyeri_id` (uuid) listesi: sıra korunur,
     tekrar ayıklanır, uuid olmayan değer yok sayılır. */
  function pilotGecerliIsyeriUuidleri(satirlar) {
    var bugun = pilotBugun();
    var liste = [];
    (Array.isArray(satirlar) ? satirlar : []).forEach(function (satir) {
      if (!pilotAtamaGecerliMi(satir, bugun)) { return; }
      var uuid = String(satir.isyeri_id || '').trim().toLowerCase();
      if (!PILOT_UUID_DESENI.test(uuid)) { return; }
      if (liste.indexOf(uuid) < 0) { liste.push(uuid); }
    });
    return liste;
  }

  /* Oturumdaki YEREL kullanıcı kimliği (`pilot-<auth uid>`); pilot yansıması
     olmayan oturumda boş döner. */
  function pilotYerelKullaniciKimligi() {
    var o = oturumAl();
    if (!o || !o.kullaniciId) { return ''; }
    var kayit = null;
    try {
      if (ISG.depo && typeof ISG.depo.kullaniciBul === 'function') {
        kayit = ISG.depo.kullaniciBul(o.kullaniciId);
      }
    } catch (hata) {
      kayit = null;
    }
    if (!kayit || kayit.pilot !== true) { return ''; }
    return String(kayit.id || '');
  }

  /* Yerel işyeri listesi + eşleme defteri tek okumada (çağrı başına bir kez). */
  function pilotYerelIsyeriVerisi() {
    var yerel = (typeof ISG !== 'undefined' && ISG && ISG.depo &&
      typeof ISG.depo.al === 'function') ? ISG.depo.al() : null;
    return {
      isyerleri: (yerel && Array.isArray(yerel.isyerleri)) ? yerel.isyerleri : [],
      defter: pilotEslemeOku()
    };
  }

  /* `isg_uyelik_isyeri.isyeri_id` (uuid) → yerel işyeri `id`.
     Kaynak sırası: yerel kayıttaki kalıcı bağ (`bulutUuid`), sonra yerel↔uuid
     defteri (`isgtakip.pilot.esleme`). Bulut satırının yerel karşılığı YOKSA
     kimlik üretilmez: eşleşmeyen atama kapsam dışı kalır (fail-closed). */
  function pilotYerelIsyeriKimligi(ham, isyerleri, defter) {
    var uuid = String(ham || '').trim().toLowerCase();
    if (!PILOT_UUID_DESENI.test(uuid)) { return ''; }
    var kayit = isyerleri.filter(function (isyeri) {
      return isyeri &&
        String(isyeri.bulutUuid || '').trim().toLowerCase() === uuid;
    })[0] || null;
    var yerelId = kayit ? String(kayit.id || '') : '';
    if (!yerelId) {
      Object.keys(defter || {}).forEach(function (anahtar) {
        if (yerelId) { return; }
        if (pilotEslemeUuid(defter[anahtar]).toLowerCase() !== uuid) { return; }
        var varMi = isyerleri.some(function (isyeri) {
          return isyeri && String(isyeri.id) === anahtar;
        });
        if (varMi) { yerelId = anahtar; }
      });
    }
    return yerelId;
  }

  /* K-4'ten geçen atamaların YEREL görevlendirme satırları:
     `{ isyeriId, baslangic, bitis }`. Yerel karşılığı olmayan uuid satır
     ÜRETMEZ (fail-closed): ne kapsam ne görevlendirme yazılır. Aynı işyeri
     için ilk geçerli satırın tarih penceresi kullanılır.
     `gorevSinifi` BİLİNÇLİ OLARAK ÜRETİLMEZ: `PILOT_ATAMA_SORGUSU`
     `uzman_sinifi` sütununu seçmez (sorgu sözleşmesi + RLS değişmez);
     depo katmanı sınıfı girişte `isg_uyelik.uzman_sinifi` satırından
     yansıtılan yerel kullanıcı kaydından (`kullanici.uzmanSinifi`) okur.
     Sınıf bilinmiyorsa `''` yazılır — uydurma sınıf üretilmez. */
  function pilotYerelAtamaSatirlari(satirlar) {
    var bugun = pilotBugun();
    var uuids = pilotGecerliIsyeriUuidleri(satirlar);
    if (!uuids.length) { return []; }
    var veri = pilotYerelIsyeriVerisi();
    var sonuc = [];
    uuids.forEach(function (uuid) {
      var yerelId = pilotYerelIsyeriKimligi(uuid, veri.isyerleri, veri.defter);
      if (!yerelId) { return; }
      var satir = null;
      (Array.isArray(satirlar) ? satirlar : []).forEach(function (ham) {
        if (satir || !pilotAtamaGecerliMi(ham, bugun)) { return; }
        if (String(ham.isyeri_id || '').trim().toLowerCase() === uuid) { satir = ham; }
      });
      if (!satir) { return; }
      sonuc.push({
        isyeriId: yerelId,
        baslangic: String(satir.baslangic_tarihi || '').trim(),
        bitis: String(satir.bitis_tarihi || '').trim()
      });
    });
    return sonuc;
  }

  /* Oturumdaki kullanıcının kendi `isg_uyelik_isyeri` satırları (tek okuma).
     Pilot yansıması yoksa istek atılmaz, boş liste döner. */
  function pilotAtamaSatirlariOku() {
    var kullanici = String(pilotKullaniciKimligi() || '').trim();
    if (!kullanici) { return Promise.resolve([]); }
    return pilotListele('isg_uyelik_isyeri',
      PILOT_ATAMA_SORGUSU + '&user_id=eq.' + encodeURIComponent(kullanici));
  }

  /* FAZ-4.1c: atama satırlarını yerel kapsama eşitler.
     `atamaSatirlari` verilmezse (`kapsamOku()` sonucu taşınmadıysa) okuma
     burada yapılır; verilmişse İKİNCİ istek atılmaz. `null` = okuma başarısız
     → kapsam DEĞİŞTİRİLMEZ (fail-closed; sunucudan doğrulanmamış erişim
     yazılmaz). K-4'ten geçen satırların tarih penceresi de yerel katmana
     taşınır: kapsam (`kullanicilar[].isyerleri`) ile görevlendirme aynası
     (`isyerleri[].uzmanGorevlendirmeleri`) AYNI süzgeçten geçmiş satırlardan
     yazılır. Dönüş: Promise<{ atanan, degisen, degisti, hata } | null>. */
  function pilotAtamaEsitle(atamaSatirlari) {
    if (!pilotModu() || !pilotToken()) { return Promise.resolve(null); }
    var yerel = (typeof ISG !== 'undefined' && ISG && ISG.depo) ? ISG.depo : null;
    if (!yerel || typeof yerel.pilotAtamaEsitle !== 'function') {
      return Promise.resolve(null);
    }
    var hazirlik;
    if (Array.isArray(atamaSatirlari)) {
      hazirlik = Promise.resolve(atamaSatirlari);
    } else if (atamaSatirlari === null) {
      /* Okuma başarısız (çağıran `null` geçti): genişletme yok. */
      return Promise.resolve({ atanan: 0, degisen: 0, degisti: false, hata: true });
    } else {
      hazirlik = pilotAtamaSatirlariOku().then(function (gelen) {
        return Array.isArray(gelen) ? gelen : [];
      }, function () { return null; });
    }
    return hazirlik.then(function (gelen) {
      if (!Array.isArray(gelen)) {
        return { atanan: 0, degisen: 0, degisti: false, hata: true };
      }
      var kimlik = pilotYerelKullaniciKimligi();
      if (!kimlik) { return { atanan: 0, degisen: 0, degisti: false, hata: true }; }
      var atamalar = pilotYerelAtamaSatirlari(gelen);
      var yerelIds = atamalar.map(function (atama) { return atama.isyeriId; });
      var sonuc;
      try {
        sonuc = yerel.pilotAtamaEsitle(kimlik, yerelIds, atamalar) || {};
      } catch (hata) {
        /* Yerel yazma başarısız (kota vb.): kapsam değişmedi, hata yutulur. */
        return { atanan: 0, degisen: 0, degisti: false, hata: true };
      }
      return {
        atanan: Number(sonuc.atanan) || 0,
        degisen: Number(sonuc.degisen) || 0,
        degisti: sonuc.degisti === true,
        hata: false
      };
    });
  }

  /* ---------- FAZ-3.11: OSGB adı → yerel `ayarlar.kurum` ---------------------

     Başlık (`sayfalar.js` sayfaBaslik) ve kurum şeridi yerel `ayarlar.kurum`
     alanından çizilir. Pilot oturumda bu alanın TEK kaynağı sunucudaki
     `isg_osgb.ad` satırıdır. Oturumdaki OSGB kimliği `pilotOsgbKimligi()`
     üzerinden gelir (çağırandan ALINMAZ):

       · eşleşen `isg_osgb` satırı varsa → `ad` yerel kuruma yazılır,
       · eşleşen satır YOKSA → boş yazılır (fail-closed): aynı tarayıcıda
         önceki oturumdan kalan başka OSGB'nin adı başlıkta gösterilmez.

     Yerel yazma `ISG.depo.pilotKurumEsitle` içindedir (kurum kaydı + serbest
     metin tutarlılığı, idempotent kayıt orada uygulanır).
     Dönüş: { kurum, osgbId, degisti }. */
  function pilotKurumAdi(osgbSatirlari) {
    var kimlik = String(pilotOsgbKimligi() || '').trim();
    if (!kimlik) { return ''; }
    /* FAZ-4.3: uuid karşılaştırması büyük/küçük harf duyarsızdır. Sunucu
       satırı `ABC...` döndürse bile oturumdaki `abc...` kimliğiyle eşleşir;
       aksi hâlde kurum adı eşleşmez ve başlıkta "belirtilmedi" görünürdü. */
    var kimlikKucuk = kimlik.toLowerCase();
    var liste = Array.isArray(osgbSatirlari) ? osgbSatirlari : [];
    for (var i = 0; i < liste.length; i += 1) {
      var satir = liste[i];
      if (!satir || typeof satir !== 'object') { continue; }
      if (String(satir.id || '').trim().toLowerCase() !== kimlikKucuk) { continue; }
      if (satir.aktif === false) { continue; }
      return String(satir.ad || '').trim();
    }
    return '';
  }

  function pilotKurumEsitle(osgbSatirlari) {
    var kimlik = String(pilotOsgbKimligi() || '').trim();
    var ad = pilotKurumAdi(osgbSatirlari);
    var bos = { kurum: ad, osgbId: kimlik, degisti: false };
    var yerel = (typeof ISG !== 'undefined' && ISG && ISG.depo) ? ISG.depo : null;
    if (!yerel || typeof yerel.pilotKurumEsitle !== 'function') { return bos; }
    return yerel.pilotKurumEsitle({ osgbId: kimlik, ad: ad }) || bos;
  }

  /* Pilot oturum açıldıktan sonraki ilk tablo okuması: `isg_osgb`,
     `isg_isyeri` ve (FAZ-4.1c) oturumdaki kullanıcının kendi
     `isg_uyelik_isyeri` atamaları. RLS zaten yalnız aktif kullanıcının
     kapsamını gösterir; `isg_osgb`/`isg_isyeri` sorguları ayrıca
     `aktif=eq.true` süzer.
     Dönüş: Promise<{ osgb, isyeri, atama, kurum }>.

     FAZ-3.11: okunan `isg_osgb` satırlarından oturumdaki `osgb_id` ile
     eşleşen satırın adı yerel `ayarlar.kurum` alanına eşitlenir; eşleşme
     yoksa eski değer temizlenir (fail-closed).

     FAZ-4.1c: `atama` K-4 süzgecinden GEÇMEMİŞ ham satırlardır; süzgeç
     `pilotAtamaEsitle()` içinde uygulanır. Bu okumanın hatası kapsam
     okumasını DÜŞÜRMEZ (kurum adı ve işyeri eşitlemesi sürer): `atama`
     `null` kalır ve çağıran yerel kapsamı DEĞİŞTİRMEZ (fail-closed). */
  function pilotKapsamOku() {
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    return Promise.all([
      pilotListele('isg_osgb', PILOT_OSGB_SORGUSU),
      pilotListele('isg_isyeri', PILOT_ISYERI_SORGUSU),
      pilotAtamaSatirlariOku().then(function (satirlar) {
        return Array.isArray(satirlar) ? satirlar : null;
      }, function () { return null; })
    ]).then(function (sonuc) {
      var osgb = Array.isArray(sonuc[0]) ? sonuc[0] : [];
      var isyeri = Array.isArray(sonuc[1]) ? sonuc[1] : [];
      var atama = Array.isArray(sonuc[2]) ? sonuc[2] : null;
      var kapsam = {
        osgb: osgb, isyeri: isyeri, atama: atama, kurum: pilotKurumEsitle(osgb)
      };
      pilotSonKapsam = kapsam;
      return kapsam;
    });
  }

  /* Defterde yoksa uuid sunucudan `osgb_id` + `ad` ile yeniden çözülür. */
  function pilotIsyeriUuidBul(yerelId, satir) {
    var anahtar = String(yerelId || '').trim();
    if (anahtar) {
      var esleme = pilotEslemeOku();
      var kayitli = pilotEslemeUuid(esleme[anahtar]);
      if (kayitli) { return Promise.resolve(kayitli); }
    }
    var sorgu = '?select=id&osgb_id=eq.' + encodeURIComponent(satir.osgb_id) +
      '&ad=eq.' + encodeURIComponent(satir.ad) + '&limit=1';
    return pilotListele('isg_isyeri', sorgu).then(function (satirlar) {
      var kimlik = (satirlar && satirlar[0] && typeof satirlar[0].id === 'string')
        ? satirlar[0].id : '';
      if (!PILOT_UUID_DESENI.test(kimlik)) { return ''; }
      pilotEslemeKaydet(anahtar, kimlik);
      return kimlik;
    });
  }

  /* İşyeri kaydını pilot tabloya yazar ve denetim izi bırakır.
       · `tur='ekle'`    → POST /rest/v1/isg_isyeri
                           (+ isg_denetim_iz `modul='isyeri'`, `tur='ekle'`)
       · `tur='duzenle'` → PATCH /rest/v1/isg_isyeri?id=eq.<uuid>
                           (+ isg_denetim_iz `tur='duzenle'`); uuid defterden
                           ya da sunucudan çözülür, bulunamazsa ekleme yapılır.
     Denetim kaydında `zaman` GÖNDERİLMEZ (sunucu `default now()`).
     Dönüş: Promise<{ tur, uuid, isyeri, denetim }>. Yerel kayıt çağıranda
     kalır; bu yol yalnız pilot oturum açıkken çağrılır. */
  function pilotIsyeriKaydet(yerelKayit, tur) {
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    if (!pilotToken()) { return Promise.reject(pilotOturumHatasi()); }
    var satir = pilotIsyeriSatiri(yerelKayit);
    if (!satir) {
      return Promise.reject(pilotGecersizHata(
        'İşyeri pilot tabloya uygun değil (ad, tehlike sınıfı ya da OSGB kimliği eksik).'));
    }
    var yerelId = String((yerelKayit && yerelKayit.id) || '').trim();
    var istekTuru = (tur === 'duzenle') ? 'duzenle' : 'ekle';
    var hazirlik = (istekTuru === 'duzenle')
      ? pilotIsyeriUuidBul(yerelId, satir)
      : Promise.resolve('');

    return hazirlik.then(function (uuid) {
      var guncelleme = (istekTuru === 'duzenle' && !!uuid);
      var yazim = guncelleme
        ? pilotGuncelle('isg_isyeri',
            { ad: satir.ad, tehlike_sinifi: satir.tehlike_sinifi },
            '?id=eq.' + encodeURIComponent(uuid))
        : pilotEkle('isg_isyeri', satir);
      return yazim.then(function (satirlar) {
        var donen = (Array.isArray(satirlar) && satirlar[0]) ? satirlar[0] : null;
        var sunucuId = (donen && PILOT_UUID_DESENI.test(String(donen.id || '')))
          ? String(donen.id) : (guncelleme ? uuid : '');
        pilotEslemeKaydet(yerelId, sunucuId);
        var izGirdi = {
          islem: guncelleme ? 'isyeri.duzenle' : 'isyeri.ekle',
          ozet: guncelleme ? 'İşyeri güncellendi' : 'İşyeri eklendi',
          modul: 'isyeri',
          tur: guncelleme ? 'duzenle' : 'ekle'
        };
        if (sunucuId) { izGirdi.isyeri_id = sunucuId; }
        return pilotDenetimIzYaz(izGirdi).then(function (denetim) {
          return {
            tur: guncelleme ? 'duzenle' : 'ekle',
            uuid: sunucuId,
            isyeri: donen || satir,
            denetim: denetim
          };
        });
      });
    });
  }

  /* ---------- FAZ-4.4: modül tabloları dönüştürücüleri + yazıcılar --------
     K-14 / K-15: gövdeye `osgb_id` HİÇ girmez; `isyeri_id` yalnız yerel
     işyeri kaydındaki `bulutUuid` ya da eşleme defterindeki uuid'den
     çözülür (çağıranın verdiği değer kullanılmaz).
     K-16: `isg_sablon` istemcide YALNIZ OKUMA; yazma/silme kapıları kapalı.
     K-17: başarılı ekle/düzenle/sil sonrası denetim izi ikincil ve sessizdir.
     K-20: silme `satir_surum=eq.<n>` CAS'ı iledir; güncelleme-damgası
     karşılaştırmalı silme (lt. operatörü) YOK.
     K-21: defter kaydı `"<önek>|<yerelId>": { u, s }` biçimindedir. */

  var PILOT_MODUL_YASAK_ALANLAR = [
    'id', 'osgb_id', 'olusturan_user_id', 'guncelleyen_user_id',
    'olusturma', 'guncelleme', 'satir_surum'
  ];
  var PILOT_CINSIYETLER = ['', 'Kadın', 'Erkek'];
  var PILOT_DOSYA_DURUMLARI = ['incelenmedi', 'var', 'eksik', 'yok'];
  var PILOT_PLAN_DURUMLARI = [
    'yapilacak', 'devam', 'belgeBekliyor', 'ertelendi', 'tamamlanmadi',
    'planlanmadi', 'tamamlandi', 'iptal', 'kapsamDisi'
  ];
  var PILOT_PLAN_KONTROL = /[\u0000-\u001F\u007F]/;

  function pilotMetinSinirla(deger, maks) {
    var metin = (deger === undefined || deger === null) ? '' : String(deger);
    return metin.length > maks ? metin.slice(0, maks) : metin;
  }

  function pilotMetinKirp(deger, maks) {
    return pilotMetinSinirla(String((deger === undefined || deger === null) ? '' : deger).trim(), maks);
  }

  function pilotTarihAlani(deger) {
    var metin = String(deger || '').trim();
    if (!metin) { return null; }
    return PILOT_TARIH_DESENI.test(metin) ? metin : null;
  }

  function pilotSablonKodu(deger) {
    var metin = String(deger || '').trim();
    if (!metin) { return ''; }
    if (metin.length < 2 || metin.length > 40) { return ''; }
    if (PILOT_PLAN_KONTROL.test(metin)) { return ''; }
    return metin;
  }

  function pilotTamSayi(deger, enAz, enCok) {
    var sayi = Number(deger);
    if (!Number.isFinite(sayi)) { return null; }
    sayi = Math.trunc(sayi);
    if (enAz !== undefined && sayi < enAz) { return null; }
    if (enCok !== undefined && sayi > enCok) { return null; }
    return sayi;
  }

  function pilotSatirSurumu(deger) {
    var n = Number(deger);
    return (Number.isInteger(n) && n >= 1) ? n : null;
  }

  function pilotPlanDurumu(deger) {
    var ham = String(deger || '').trim();
    if (typeof ISG !== 'undefined' && ISG && typeof ISG.planDurumNormal === 'function') {
      try {
        var normal = ISG.planDurumNormal(ham);
        if (PILOT_PLAN_DURUMLARI.indexOf(normal) >= 0) { return normal; }
      } catch (hata) { /* asagidaki listeye dus */ }
    }
    return PILOT_PLAN_DURUMLARI.indexOf(ham) >= 0 ? ham : 'yapilacak';
  }

  function pilotPersonelSatiri(kayit, isyeriUuid) {
    var k = (kayit && typeof kayit === 'object') ? kayit : {};
    var yerelId = pilotMetinKirp(k.id, 64);
    var isyeri = String(isyeriUuid || '');
    var adSoyad = String(k.adSoyad === undefined || k.adSoyad === null ? '' : k.adSoyad).trim();
    if (!yerelId || !PILOT_UUID_DESENI.test(isyeri)) { return null; }
    if (adSoyad.length < 1 || adSoyad.length > 120) { return null; }
    var iseBaslama = pilotTarihAlani(k.iseBaslama);
    var kidemTarihi = pilotTarihAlani(k.kidemTarihi);
    if (iseBaslama && kidemTarihi && kidemTarihi < iseBaslama) { return null; }
    var cinsiyet = String(k.cinsiyet || '').trim();
    if (PILOT_CINSIYETLER.indexOf(cinsiyet) < 0) { cinsiyet = ''; }
    var durum = String(k.durum || '').trim() === 'pasif' ? 'pasif' : 'aktif';
    return {
      yerel_id: yerelId,
      isyeri_id: isyeri,
      ad_soyad: adSoyad,
      sicil: pilotMetinSinirla(k.sicil, 20),
      meslek: pilotMetinSinirla(k.meslek, 80),
      gorev: pilotMetinSinirla(k.gorev, 80),
      departman: pilotMetinSinirla(k.departman, 60),
      grup_kodu: pilotMetinSinirla(k.grupKodu, 40),
      sube: pilotMetinSinirla(k.sube, 60),
      ise_baslama: iseBaslama,
      kidem_tarihi: kidemTarihi,
      telefon: pilotMetinSinirla(k.telefon, 20),
      cinsiyet: cinsiyet,
      durum: durum
    };
  }

  function pilotPersonelYerel(satir) {
    var s = (satir && typeof satir === 'object') ? satir : {};
    var uuid = String(s.id || '').trim();
    var adSoyad = String(s.ad_soyad === undefined || s.ad_soyad === null ? '' : s.ad_soyad).trim();
    if (!PILOT_UUID_DESENI.test(uuid)) { return null; }
    if (adSoyad.length < 1 || adSoyad.length > 120) { return null; }
    var cinsiyet = String(s.cinsiyet || '').trim();
    if (PILOT_CINSIYETLER.indexOf(cinsiyet) < 0) { cinsiyet = ''; }
    var durum = String(s.durum || '').trim() === 'pasif' ? 'pasif' : 'aktif';
    return {
      yerelId: pilotMetinKirp(s.yerel_id, 64),
      adSoyad: adSoyad,
      sicil: pilotMetinSinirla(s.sicil, 20),
      meslek: pilotMetinSinirla(s.meslek, 80),
      gorev: pilotMetinSinirla(s.gorev, 80),
      departman: pilotMetinSinirla(s.departman, 60),
      grupKodu: pilotMetinSinirla(s.grup_kodu, 40),
      sube: pilotMetinSinirla(s.sube, 60),
      iseBaslama: pilotTarihAlani(s.ise_baslama) || '',
      kidemTarihi: pilotTarihAlani(s.kidem_tarihi) || '',
      telefon: pilotMetinSinirla(s.telefon, 20),
      cinsiyet: cinsiyet,
      durum: durum,
      isyeriBulutUuid: PILOT_UUID_DESENI.test(String(s.isyeri_id || '').trim())
        ? String(s.isyeri_id).trim() : '',
      bulutUuid: uuid,
      satirSurum: pilotSatirSurumu(s.satir_surum),
      bulutGuncelleme: String(s.guncelleme || '')
    };
  }

  function pilotDosyaSatiri(kayit, isyeriUuid) {
    var k = (kayit && typeof kayit === 'object') ? kayit : {};
    var yerelId = pilotMetinKirp(k.id, 64);
    var isyeri = String(isyeriUuid || '');
    var madde = String(k.madde === undefined || k.madde === null ? '' : k.madde).trim();
    if (!yerelId || !PILOT_UUID_DESENI.test(isyeri)) { return null; }
    if (madde.length < 1 || madde.length > 240) { return null; }
    var no = pilotTamSayi(k.no, 0);
    if (no === null) { no = 0; }
    var durum = String(k.durum || '').trim();
    if (PILOT_DOSYA_DURUMLARI.indexOf(durum) < 0) { durum = 'incelenmedi'; }
    return {
      yerel_id: yerelId,
      isyeri_id: isyeri,
      no: no,
      bolum: pilotMetinSinirla(k.bolum, 80),
      madde: madde,
      durum: durum,
      sorumlu: pilotMetinSinirla(k.sorumlu, 80),
      yenileme: pilotTarihAlani(k.yenileme),
      kontrol_tarihi: pilotTarihAlani(k.kontrolTarihi),
      aciklama: pilotMetinSinirla(k.aciklama, 240),
      sablon_kodu: pilotSablonKodu(k.sablon)
    };
  }

  function pilotDosyaYerel(satir) {
    var s = (satir && typeof satir === 'object') ? satir : {};
    var uuid = String(s.id || '').trim();
    var madde = String(s.madde === undefined || s.madde === null ? '' : s.madde).trim();
    if (!PILOT_UUID_DESENI.test(uuid)) { return null; }
    if (madde.length < 1 || madde.length > 240) { return null; }
    var no = pilotTamSayi(s.no, 0);
    if (no === null) { no = 0; }
    var durum = String(s.durum || '').trim();
    if (PILOT_DOSYA_DURUMLARI.indexOf(durum) < 0) { durum = 'incelenmedi'; }
    return {
      yerelId: pilotMetinKirp(s.yerel_id, 64),
      no: no,
      bolum: pilotMetinSinirla(s.bolum, 80),
      madde: madde,
      durum: durum,
      sorumlu: pilotMetinSinirla(s.sorumlu, 80),
      yenileme: pilotTarihAlani(s.yenileme) || '',
      kontrolTarihi: pilotTarihAlani(s.kontrol_tarihi) || '',
      aciklama: pilotMetinSinirla(s.aciklama, 240),
      sablon: pilotSablonKodu(s.sablon_kodu),
      isyeriBulutUuid: PILOT_UUID_DESENI.test(String(s.isyeri_id || '').trim())
        ? String(s.isyeri_id).trim() : '',
      bulutUuid: uuid,
      satirSurum: pilotSatirSurumu(s.satir_surum),
      bulutGuncelleme: String(s.guncelleme || '')
    };
  }

  function pilotPlanAylari(kayit) {
    var k = (kayit && typeof kayit === 'object') ? kayit : {};
    var ham = [];
    if (Array.isArray(k.aylar)) {
      ham = k.aylar;
    } else if (typeof ISG !== 'undefined' && ISG && typeof ISG.planAylari === 'function') {
      try { ham = ISG.planAylari(k) || []; } catch (hata) { ham = []; }
    } else if (Number(k.ay) >= 1 && Number(k.ay) <= 12) {
      ham = [k.ay];
    }
    var temiz = [];
    ham.forEach(function (ay) {
      var n = pilotTamSayi(ay, 1, 12);
      if (n !== null && temiz.indexOf(n) < 0) { temiz.push(n); }
    });
    return temiz.sort(function (a, b) { return a - b; });
  }

  function pilotPlanSatiri(kayit, isyeriUuid) {
    var k = (kayit && typeof kayit === 'object') ? kayit : {};
    var yerelId = pilotMetinKirp(k.id, 64);
    var isyeri = String(isyeriUuid || '');
    var faaliyet = String(k.faaliyet === undefined || k.faaliyet === null ? '' : k.faaliyet).trim();
    if (!yerelId || !PILOT_UUID_DESENI.test(isyeri)) { return null; }
    if (faaliyet.length < 1 || faaliyet.length > 200) { return null; }
    var yil = pilotTamSayi(k.yil, 1990, 2100);
    if (yil === null && typeof ISG !== 'undefined' && ISG && typeof ISG.planYil === 'function') {
      try { yil = pilotTamSayi(ISG.planYil(k), 1990, 2100); } catch (hata) { yil = null; }
    }
    if (yil === null) { return null; }
    var sira = pilotTamSayi(k.sira, 0);
    if (sira === null) { sira = 1; }
    var ay = pilotTamSayi(k.ay, 0, 12);
    if (ay === null) { ay = 0; }
    var gun = pilotTamSayi(k.gun, 0, 31);
    if (gun === null) { gun = 0; }
    return {
      yerel_id: yerelId,
      isyeri_id: isyeri,
      yil: yil,
      sira: sira,
      ana_baslik: pilotMetinSinirla(String(k.anaBaslik || '').trim(), 80),
      faaliyet: faaliyet,
      aylar: pilotPlanAylari(k),
      ay: ay,
      gun: gun,
      durum: pilotPlanDurumu(k.durum),
      sorumlu: pilotMetinSinirla(k.sorumlu, 80),
      termin: pilotTarihAlani(k.takipTarihi),
      tamamlanma_tarihi: pilotTarihAlani(k.tamamlanmaTarihi),
      aciklama: pilotMetinSinirla(k.aciklama, 240),
      sablon_kodu: pilotSablonKodu(k.sablon)
    };
  }

  function pilotPlanYerel(satir) {
    var s = (satir && typeof satir === 'object') ? satir : {};
    var uuid = String(s.id || '').trim();
    var faaliyet = String(s.faaliyet === undefined || s.faaliyet === null ? '' : s.faaliyet).trim();
    if (!PILOT_UUID_DESENI.test(uuid)) { return null; }
    if (faaliyet.length < 1 || faaliyet.length > 200) { return null; }
    var yil = pilotTamSayi(s.yil, 1990, 2100);
    if (yil === null) { return null; }
    var sira = pilotTamSayi(s.sira, 0);
    if (sira === null) { sira = 1; }
    var ay = pilotTamSayi(s.ay, 0, 12);
    if (ay === null) { ay = 0; }
    var gun = pilotTamSayi(s.gun, 0, 31);
    if (gun === null) { gun = 0; }
    var aylar = [];
    (Array.isArray(s.aylar) ? s.aylar : []).forEach(function (deger) {
      var n = pilotTamSayi(deger, 1, 12);
      if (n !== null && aylar.indexOf(n) < 0) { aylar.push(n); }
    });
    aylar.sort(function (a, b) { return a - b; });
    return {
      yerelId: pilotMetinKirp(s.yerel_id, 64),
      yil: yil,
      sira: sira,
      anaBaslik: pilotMetinSinirla(String(s.ana_baslik || '').trim(), 80),
      faaliyet: faaliyet,
      aylar: aylar,
      ay: ay,
      gun: gun,
      durum: pilotPlanDurumu(s.durum),
      sorumlu: pilotMetinSinirla(s.sorumlu, 80),
      takipTarihi: pilotTarihAlani(s.termin) || '',
      tamamlanmaTarihi: pilotTarihAlani(s.tamamlanma_tarihi) || '',
      aciklama: pilotMetinSinirla(s.aciklama, 240),
      sablon: pilotSablonKodu(s.sablon_kodu),
      isyeriBulutUuid: PILOT_UUID_DESENI.test(String(s.isyeri_id || '').trim())
        ? String(s.isyeri_id).trim() : '',
      bulutUuid: uuid,
      satirSurum: pilotSatirSurumu(s.satir_surum),
      bulutGuncelleme: String(s.guncelleme || '')
    };
  }

  /* K-16: şablon yalnız OKUNUR; aşağıdaki dönüştürücü yalnız okuma yönüdür. */
  function pilotSablonYerel(satir) {
    var s = (satir && typeof satir === 'object') ? satir : {};
    var uuid = String(s.id || '').trim();
    var tur = String(s.tur || '').trim();
    var kod = String(s.kod || '').trim();
    var ad = String(s.ad === undefined || s.ad === null ? '' : s.ad).trim();
    if (!PILOT_UUID_DESENI.test(uuid)) { return null; }
    if (tur !== 'dosya_kontrol' && tur !== 'calisma_plani') { return null; }
    if (kod.length < 2 || kod.length > 40 || PILOT_PLAN_KONTROL.test(kod)) { return null; }
    if (ad.length < 2 || ad.length > 200) { return null; }
    var surum = pilotTamSayi(s.surum, 1, 10000);
    var icerik = (s.icerik && typeof s.icerik === 'object' && !Array.isArray(s.icerik))
      ? s.icerik : null;
    if (!icerik) { return null; }
    var osgb = String(s.osgb_id || '').trim();
    return {
      bulutUuid: uuid,
      tur: tur,
      kod: kod,
      ad: ad,
      surum: surum === null ? 1 : surum,
      icerik: icerik,
      aktif: s.aktif !== false,
      osgbId: PILOT_UUID_DESENI.test(osgb) ? osgb : '',
      bulutGuncelleme: String(s.guncelleme || '')
    };
  }

  /* Sunucudan gelen hata sınıfları sabit metne çevrilir; pilot_gecersiz /
     pilot_yok gibi yerel doğrulama hataları olduğu gibi kalır. */
  function pilotModulHatasi(hata) {
    if (!hata || typeof hata !== 'object') {
      return pilotGecersizHata('Bulut işlemi tamamlanamadı.');
    }
    var tur = String(hata.tur || '');
    if (tur === 'pilot_gecersiz' || tur === 'pilot_yok') { return hata; }
    var guvenli = new Error(guvenliHataMesaji(hata));
    if (hata.tur) { guvenli.tur = hata.tur; }
    if (hata.durum !== undefined) { guvenli.durum = hata.durum; }
    if (hata.kod !== undefined) { guvenli.kod = hata.kod; }
    return guvenli;
  }

  function pilotModulYerelKimlik(deger) {
    if (deger && typeof deger === 'object') { deger = deger.id; }
    return String(deger || '').trim();
  }

  /* K-15: `isyeri_id` yalnız yerel işyeri kaydındaki kalıcı bağdan
     (`bulutUuid`) ya da eşleme defterinden gelir. Çağıranın verdiği bir
     uuid asla kullanılmaz. */
  function pilotModulIsyeriUuid(yerelIsyeriId) {
    var kimlik = String(yerelIsyeriId || '').trim();
    if (!kimlik) { return ''; }
    try {
      var veri = (typeof ISG !== 'undefined' && ISG && ISG.depo &&
        typeof ISG.depo.al === 'function') ? ISG.depo.al() : null;
      var isyerleri = (veri && Array.isArray(veri.isyerleri)) ? veri.isyerleri : [];
      for (var i = 0; i < isyerleri.length; i += 1) {
        var isyeri = isyerleri[i];
        if (!isyeri || String(isyeri.id) !== kimlik) { continue; }
        var bag = String(isyeri.bulutUuid || '').trim();
        if (PILOT_UUID_DESENI.test(bag)) { return bag; }
      }
    } catch (hata) { /* deftere dus */ }
    var esleme = pilotEslemeOku();
    var uuid = pilotEslemeUuid(esleme[kimlik]);
    return PILOT_UUID_DESENI.test(uuid) ? uuid : '';
  }

  function pilotModulYazGovdesi(govde, yeniMi) {
    var temiz = {};
    Object.keys(govde || {}).forEach(function (alan) {
      if (PILOT_MODUL_YASAK_ALANLAR.indexOf(alan) >= 0) { return; }
      if (!yeniMi && (alan === 'yerel_id' || alan === 'isyeri_id')) { return; }
      temiz[alan] = govde[alan];
    });
    return temiz;
  }

  function pilotModulSurumOku(tablo, uuid) {
    var sorgu = '?id=eq.' + encodeURIComponent(uuid) + '&select=id,satir_surum';
    return pilotListele(tablo, sorgu).then(function (satirlar) {
      var satir = (Array.isArray(satirlar) && satirlar[0]) ? satirlar[0] : null;
      if (!satir) { return null; }
      var kimlik = String(satir.id || '').trim();
      var surum = pilotSatirSurumu(satir.satir_surum);
      if (!PILOT_UUID_DESENI.test(kimlik) || surum === null) { return null; }
      return { uuid: kimlik, surum: surum };
    });
  }

  function pilotDenetimSessiz(girdi) {
    try {
      return pilotDenetimIzYaz(girdi).then(function () { return true; }, function () { return false; });
    } catch (hata) {
      return Promise.resolve(false);
    }
  }

  function pilotModulPatch(tablo, yerelId, mevcut, govde, deneme) {
    var patchGovde = pilotModulYazGovdesi(govde, false);
    var sorgu = '?id=eq.' + encodeURIComponent(mevcut.uuid) +
      '&satir_surum=eq.' + encodeURIComponent(String(mevcut.surum));
    return pilotGuncelle(tablo, patchGovde, sorgu).then(function (satirlar) {
      if (Array.isArray(satirlar) && satirlar.length > 0) {
        var donen = satirlar[0] || {};
        var uuid = PILOT_UUID_DESENI.test(String(donen.id || '')) ? String(donen.id) : mevcut.uuid;
        var surum = pilotSatirSurumu(donen.satir_surum);
        if (surum === null) { surum = mevcut.surum + 1; }
        pilotModulEslemeKaydet(tablo, yerelId, uuid, surum);
        return {
          tur: 'duzenle', uuid: uuid, satirSurum: surum,
          satir: donen, bekliyor: false
        };
      }
      /* 0 satir: sürüm uyuşmazlığı → satırı yeniden oku, EN FAZLA 1 kez dene. */
      var okuma = '?id=eq.' + encodeURIComponent(mevcut.uuid) + '&select=id,satir_surum,guncelleme';
      return pilotListele(tablo, okuma).then(function (yeniler) {
        var yeni = (Array.isArray(yeniler) && yeniler[0]) ? yeniler[0] : null;
        var yeniUuid = yeni && PILOT_UUID_DESENI.test(String(yeni.id || '')) ? String(yeni.id) : '';
        var yeniSurum = yeni ? pilotSatirSurumu(yeni.satir_surum) : null;
        if (!yeniUuid || yeniSurum === null) {
          return {
            tur: 'duzenle', uuid: mevcut.uuid, satirSurum: mevcut.surum,
            satir: null, bekliyor: true
          };
        }
        pilotModulEslemeKaydet(tablo, yerelId, yeniUuid, yeniSurum);
        if (deneme >= 1) {
          return {
            tur: 'duzenle', uuid: yeniUuid, satirSurum: yeniSurum,
            satir: yeni, bekliyor: true
          };
        }
        return pilotModulPatch(tablo, yerelId, { uuid: yeniUuid, surum: yeniSurum },
          govde, deneme + 1);
      });
    });
  }

  function pilotModulKaydet(tablo, kayit, cevirici) {
    var modul = PILOT_MODUL_ONEKLERI[String(tablo || '')] || '';
    if (!modul) {
      return Promise.reject(pilotGecersizHata('Bilinmeyen pilot modül tablosu.'));
    }
    if (PILOT_SALT_OKUNUR_TABLOLAR.indexOf(String(tablo)) >= 0) {
      return Promise.reject(pilotGecersizHata('Pilot tablo salt okunur: ' + String(tablo)));
    }
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    if (!pilotToken()) { return Promise.reject(pilotOturumHatasi()); }
    if (!kayit || typeof kayit !== 'object' || Array.isArray(kayit)) {
      return Promise.reject(pilotGecersizHata('Modül kaydı geçersiz.'));
    }
    var yerelId = pilotModulYerelKimlik(kayit.id);
    if (!yerelId || yerelId.length > 64) {
      return Promise.reject(pilotGecersizHata('Modül kaydı yerel kimliği geçersiz.'));
    }
    var isyeriUuid = pilotModulIsyeriUuid(kayit.isyeriId);
    if (!isyeriUuid) {
      return Promise.reject(pilotGecersizHata(
        'İşyeri bulut kimliği bulunamadı; kayıt ortak kayda gönderilmedi.'));
    }
    var govde = cevirici(kayit, isyeriUuid);
    if (!govde) {
      return Promise.reject(pilotGecersizHata('Modül kaydı pilot tabloya uygun değil.'));
    }
    var postGovde = pilotModulYazGovdesi(govde, true);
    var eski = pilotModulEsleme(tablo, yerelId);
    var hazirlik;
    if (eski.uuid && eski.surum !== null) {
      hazirlik = Promise.resolve({ uuid: eski.uuid, surum: eski.surum });
    } else if (eski.uuid) {
      hazirlik = pilotModulSurumOku(tablo, eski.uuid);
    } else {
      hazirlik = Promise.resolve(null);
    }

    return hazirlik.then(function (mevcut) {
      if (eski.uuid && !mevcut) {
        /* Eski düz string defter kaydı silinmiş satırı gösteriyor: defteri
           temizle ve yeni kayıt olarak POST et. */
        pilotModulEslemeTemizle(tablo, yerelId);
      }
      if (mevcut && mevcut.uuid && mevcut.surum) {
        return pilotModulPatch(tablo, yerelId, mevcut, govde, 0);
      }
      return pilotEkle(tablo, postGovde).then(function (satirlar) {
        var donen = (Array.isArray(satirlar) && satirlar[0]) ? satirlar[0] : null;
        var uuid = donen && PILOT_UUID_DESENI.test(String(donen.id || ''))
          ? String(donen.id) : '';
        if (!uuid) {
          throw pilotGecersizHata('Sunucu kaydı kimliği döndürmedi.');
        }
        var surum = pilotSatirSurumu(donen.satir_surum);
        if (surum === null) { surum = 1; }
        pilotModulEslemeKaydet(tablo, yerelId, uuid, surum);
        return {
          tur: 'ekle', uuid: uuid, satirSurum: surum,
          satir: donen, bekliyor: false
        };
      }, function (hata) {
        if (!(hata && hata.tur === 'http' && Number(hata.durum || hata.kod) === 409)) {
          throw hata;
        }
        /* 409: (isyeri_id, yerel_id) zaten var → satırı bul, CAS ile PATCH et. */
        var sorgu = '?isyeri_id=eq.' + encodeURIComponent(isyeriUuid) +
          '&yerel_id=eq.' + encodeURIComponent(yerelId) +
          '&select=id,satir_surum,guncelleme';
        return pilotListele(tablo, sorgu).then(function (satirlar) {
          var satir = (Array.isArray(satirlar) && satirlar[0]) ? satirlar[0] : null;
          var uuid = satir && PILOT_UUID_DESENI.test(String(satir.id || ''))
            ? String(satir.id) : '';
          var surum = satir ? pilotSatirSurumu(satir.satir_surum) : null;
          if (!uuid || surum === null) {
            return {
              tur: 'duzenle', uuid: uuid, satirSurum: null,
              satir: satir || null, bekliyor: true
            };
          }
          pilotModulEslemeKaydet(tablo, yerelId, uuid, surum);
          return pilotModulPatch(tablo, yerelId, { uuid: uuid, surum: surum }, govde, 0);
        });
      });
    }).then(function (sonuc) {
      if (sonuc && sonuc.bekliyor) { return sonuc; }
      var tur = sonuc && sonuc.tur === 'duzenle' ? 'duzenle' : 'ekle';
      var denetim = {
        islem: modul + '.' + tur,
        ozet: modul + ' kaydı ' + (tur === 'duzenle' ? 'güncellendi' : 'eklendi'),
        modul: modul,
        tur: tur,
        isyeri_id: isyeriUuid
      };
      return pilotDenetimSessiz(denetim).then(function () { return sonuc; });
    }, function (hata) {
      throw pilotModulHatasi(hata);
    });
  }

  function pilotPersonelKaydet(kayit) {
    return pilotModulKaydet('isg_personel', kayit, pilotPersonelSatiri);
  }
  function pilotDosyaKaydet(kayit) {
    return pilotModulKaydet('isg_dosya_kontrol', kayit, pilotDosyaSatiri);
  }
  function pilotPlanKaydet(kayit) {
    return pilotModulKaydet('isg_calisma_plani', kayit, pilotPlanSatiri);
  }

  function pilotModulSil(tablo, yerelIdHam, cevirici) {
    var modul = PILOT_MODUL_ONEKLERI[String(tablo || '')] || '';
    if (!modul) {
      return Promise.reject(pilotGecersizHata('Bilinmeyen pilot modül tablosu.'));
    }
    if (PILOT_SALT_OKUNUR_TABLOLAR.indexOf(String(tablo)) >= 0) {
      return Promise.reject(pilotGecersizHata('Pilot tablo salt okunur: ' + String(tablo)));
    }
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    if (!pilotToken()) { return Promise.reject(pilotOturumHatasi()); }
    var yerelId = pilotModulYerelKimlik(yerelIdHam);
    if (!yerelId || yerelId.length > 64) {
      return Promise.reject(pilotGecersizHata('Modül kaydı yerel kimliği geçersiz.'));
    }
    var eski = pilotModulEsleme(tablo, yerelId);
    if (!eski.uuid) {
      /* Hiç yayınlanmamış kayıt: DELETE ATILMAZ; mezar taşı budanmayı bekler. */
      return Promise.resolve({
        tur: 'sil', uuid: '', silindi: false, atlandi: true,
        geriYazildi: false, defterTemizlendi: false
      });
    }
    var uuid = eski.uuid;
    var hazirlik = (eski.surum !== null)
      ? Promise.resolve(eski.surum)
      : pilotModulSurumOku(tablo, uuid).then(function (satir) {
          return satir ? satir.surum : null;
        });
    var isyeriUuid = '';
    try {
      var veri = (typeof ISG !== 'undefined' && ISG && ISG.depo &&
        typeof ISG.depo.al === 'function') ? ISG.depo.al() : null;
      var listeler = {
        isg_personel: 'personel', isg_dosya_kontrol: 'dosyalar', isg_calisma_plani: 'planlar'
      };
      var kayit = ((veri && veri[listeler[tablo]]) || []).filter(function (k) {
        return k && String(k.id) === yerelId;
      })[0];
      if (kayit) { isyeriUuid = pilotModulIsyeriUuid(kayit.isyeriId); }
    } catch (hata) { isyeriUuid = ''; }

    return hazirlik.then(function (surum) {
      if (surum === null) {
        /* Eski defter kaydı ama satır sunucuda yok: DELETE atılmaz. */
        pilotModulEslemeTemizle(tablo, yerelId);
        return {
          tur: 'sil', uuid: uuid, silindi: false, atlandi: true,
          geriYazildi: false, defterTemizlendi: true
        };
      }
      var sorgu = '?id=eq.' + encodeURIComponent(uuid) +
        '&satir_surum=eq.' + encodeURIComponent(String(surum));
      return pilotSil(tablo, sorgu).then(function (silinenler) {
        if (Array.isArray(silinenler) && silinenler.length > 0) {
          pilotModulEslemeTemizle(tablo, yerelId);
          var sonuc = {
            tur: 'sil', uuid: uuid, silindi: true, satir: silinenler[0],
            geriYazildi: false, defterTemizlendi: true
          };
          return pilotDenetimSessiz({
            islem: modul + '.sil', ozet: modul + ' kaydı silindi',
            modul: modul, tur: 'sil', isyeri_id: isyeriUuid
          }).then(function () { return sonuc; });
        }
        /* K-20: 0 satır → satırı sunucudan oku. Varsa yerele GERİ YAZ,
           yoksa defter kaydını temizle. */
        var okuma = '?id=eq.' + encodeURIComponent(uuid) + '&select=*';
        return pilotListele(tablo, okuma).then(function (satirlar) {
          var satir = (Array.isArray(satirlar) && satirlar[0]) ? satirlar[0] : null;
          if (!satir) {
            pilotModulEslemeTemizle(tablo, yerelId);
            var yokSonuc = {
              tur: 'sil', uuid: uuid, silindi: true, satir: null,
              geriYazildi: false, defterTemizlendi: true
            };
            return pilotDenetimSessiz({
              islem: modul + '.sil', ozet: modul + ' kaydı silindi',
              modul: modul, tur: 'sil', isyeri_id: isyeriUuid
            }).then(function () { return yokSonuc; });
          }
          var yerelAlanlar = cevirici(satir);
          if (!yerelAlanlar) {
            throw pilotGecersizHata('Sunucudaki çakışan kayıt okunamadı.');
          }
          var yeniSurum = pilotSatirSurumu(satir.satir_surum);
          if (yeniSurum !== null) {
            pilotModulEslemeKaydet(tablo, yerelId, uuid, yeniSurum);
          }
          var depo = (typeof ISG !== 'undefined' && ISG && ISG.depo) ? ISG.depo : null;
          var birlestirme = null;
          if (depo && typeof depo.pilotModulBirlestir === 'function') {
            birlestirme = depo.pilotModulBirlestir(tablo, [yerelAlanlar], {
              esleme: pilotEslemeOku(),
              eslemeKaydet: pilotModulEslemeKaydet,
              geriYaz: true
            });
          }
          return {
            tur: 'sil', uuid: uuid, silindi: false, satir: satir,
            geriYazildi: true, defterTemizlendi: false,
            birlestirme: birlestirme || null
          };
        });
      });
    }).then(null, function (hata) {
      throw pilotModulHatasi(hata);
    });
  }

  function pilotPersonelSil(yerelId) {
    return pilotModulSil('isg_personel', yerelId, pilotPersonelYerel);
  }
  function pilotDosyaSil(yerelId) {
    return pilotModulSil('isg_dosya_kontrol', yerelId, pilotDosyaYerel);
  }
  function pilotPlanSil(yerelId) {
    return pilotModulSil('isg_calisma_plani', yerelId, pilotPlanYerel);
  }

  /* Modül tablosu → yerel depo eşitlemesi (okuma yönü). `satirlar` verilirse
     ikinci bir okuma isteği atılmaz. Pilot mod kapalı / oturum yoksa `null`. */
  function pilotModulEsitle(tablo, satirlar) {
    if (!pilotModu() || !pilotToken()) { return Promise.resolve(null); }
    var tabloAdi = String(tablo || '');
    var cevirici = {
      isg_personel: pilotPersonelYerel,
      isg_dosya_kontrol: pilotDosyaYerel,
      isg_calisma_plani: pilotPlanYerel
    }[tabloAdi];
    if (!cevirici) {
      return Promise.reject(pilotGecersizHata('Bu tablo için modül eşitlemesi yok.'));
    }
    var yerel = (typeof ISG !== 'undefined' && ISG && ISG.depo) ? ISG.depo : null;
    if (!yerel || typeof yerel.pilotModulBirlestir !== 'function') {
      return Promise.resolve(null);
    }
    var hazirlik = Array.isArray(satirlar)
      ? Promise.resolve(satirlar)
      : pilotListele(tabloAdi, '?select=*');
    return hazirlik.then(function (gelen) {
      var alanlar = [];
      var atlanan = 0;
      (Array.isArray(gelen) ? gelen : []).forEach(function (satir) {
        var cevrilen = cevirici(satir);
        if (cevrilen) { alanlar.push(cevrilen); } else { atlanan += 1; }
      });
      var sonuc = yerel.pilotModulBirlestir(tabloAdi, alanlar, {
        esleme: pilotEslemeOku(),
        eslemeKaydet: pilotModulEslemeKaydet,
        geriYaz: false
      }) || {};
      var eklenen = Number(sonuc.eklenen) || 0;
      var guncellenen = Number(sonuc.guncellenen) || 0;
      return {
        eklenen: eklenen,
        guncellenen: guncellenen,
        degisen: eklenen + guncellenen,
        atlanan: atlanan + (Number(sonuc.atlanan) || 0),
        toplam: alanlar.length
      };
    }).then(null, function (hata) {
      throw pilotModulHatasi(hata);
    });
  }

  /* ---------- FAZ-4.1: OSGB ekip yönetimi (Edge Function) ----------

     `#ekip` ekranındaki "Üye Ekle" akışı istemcide DEPOYA YAZMAZ: kayıt
     JWT + rol doğrulaması yapan `ekip-uye-ekle` Edge Function'ında yapılır.
     Bu katman yalnız:
       · paketi şekillendirir (bilinmeyen alanlar atılır; `osgb_id` ÇAĞIRANDAN
         değil oturumdaki OSGB kimliğinden gelir),
       · isteği DAİMA pilot projedeki SABİT yola (`/functions/v1/ekip-uye-ekle`)
         `Authorization: Bearer <access_token>` + `apikey` (publishable) ile
         gönderir,
       · sunucu hata gövdesini TAŞIMAZ (H.8-C), 401'de en fazla BİR kez
         `pilotTokenYenile()` dener,
       · gizli sunucu anahtarı, parola ya da token ÜRETMEZ/SAKLAMAZ/LOGlamaz.
     FAZ-4.1b: yöneticinin formda yazdığı OPSİYONEL `gecici_sifre` yalnız
     biçim denetiminden geçirilip gövdeye taşınır; üretilmez, saklanmaz,
     loglanmaz ve sunucu yanıtından geri OKUNMAZ.
     Pilot mod kapalıyken veya oturum yokken HİÇ istek oluşmaz (fail-closed). */
  var PILOT_EKIP_YOLU = '/functions/v1/ekip-uye-ekle';
  /* FAZ-4.3: ekip üye listesi ucu (`ekip-uye-listele`). Liste ad soyad,
     e-posta ve giriş bilgisi taşıdığı için ham tablo okuması yerine bu
     sunucu ucundan gelir: rol/OSGB kapısı, sunucu tarafı birleştirme ve
     PII süzgeci sunucudadır. Uç yayında değilse istemci güvenli geri
     düşüşle (`pilotEkipListele`) ham tablo özetine döner. */
  var PILOT_EKIP_LISTE_YOLU = '/functions/v1/ekip-uye-listele';
  /* FAZ-4.4: ekip üyesi güncelleme ucu (`ekip-uye-guncelle`). Hedef üye
     `hedef_user_id` ile bildirilir; `user_id` DOM'a ve `localStorage`a hiç
     yazılmaz (yalnız bellekteki satır nesnesinden okunur). Yetki, OSGB
     izolasyonu, rol kilidi ve denetim izi sunucudadır. */
  var PILOT_EKIP_GUNCELLE_YOLU = '/functions/v1/ekip-uye-guncelle';
  /* FAZ-4.5: üye parola yenileme ucu (`ekip-sifre-yenile`). İki mod:
     `sifirlama_epostasi` (hedefe tek kullanımlık bağlantı) ve `gecici_sifre`
     (yönetici tanımlı geçici parola + `sifre_degistir` işareti; e-posta yok).
     Parola yalnız istek gövdesinde taşınır; yanıttan, DOM'dan, `localStorage`
     ve logdan HİÇ okunmaz/yazılmaz. Yetki, OSGB izolasyonu, rol kilidi ve
     denetim izi sunucudadır. */
  var PILOT_EKIP_SIFRE_YOLU = '/functions/v1/ekip-sifre-yenile';
  var PILOT_EKIP_SIFRE_MODLARI = ['sifirlama_epostasi', 'gecici_sifre'];
  var PILOT_EKIP_ROLLERI = ['yonetici', 'yetkili', 'goruntuleyici'];
  var PILOT_EKIP_NITELIKLERI = ['isgUzmani', 'isyeriHekimi', 'dsp'];
  var PILOT_EKIP_SINIFLARI = ['A', 'B', 'C'];
  var PILOT_EKIP_EPOSTA = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PILOT_EKIP_TARIH = /^\d{4}-\d{2}-\d{2}$/;
  /* Ekip listesinde üye başına taşınacak işyeri ADI üst sınırı: liste şişmesin
     (tam sayı `isyeriSayisi` alanındadır, ekran "… +N" olarak yazar). */
  var PILOT_EKIP_ISYERI_AD_SINIRI = 4;
  /* FAZ-4.1b: geçici şifre sınırları sunucudaki kuralla aynıdır
     (dogrulama.ts GECICI_SIFRE_MIN / GECICI_SIFRE_MAKS). */
  var PILOT_EKIP_SIFRE_MIN = 10;
  var PILOT_EKIP_SIFRE_MAKS = 72;
  var PILOT_EKIP_BOSLUK = /\s/;
  var PILOT_EKIP_KONTROL = /[\u0000-\u001f\u007f]/;

  /* İstek gövdesi: YALNIZ beyaz listedeki alanlar, 02 şemasına uygun adlarla.
     Geçersiz paket `null` döner ve istek HİÇ atılmaz (sunucu yine doğrular). */
  function pilotEkipGovde(govde) {
    if (!govde || typeof govde !== 'object' || Array.isArray(govde)) { return null; }
    var eposta = String(govde.eposta || '').trim().toLowerCase();
    var adSoyad = String(govde.ad_soyad || '').trim();
    var rol = String(govde.rol || '').trim();
    var nitelik = govde.nitelik ? String(govde.nitelik).trim() : '';
    var sinif = govde.uzman_sinifi ? String(govde.uzman_sinifi).trim() : '';
    var belge = govde.belge_bitis ? String(govde.belge_bitis).trim() : '';
    var bas = govde.baslangic_tarihi ? String(govde.baslangic_tarihi).trim() : '';
    var bitis = govde.bitis_tarihi ? String(govde.bitis_tarihi).trim() : '';
    /* FAZ-4.1b: `gecici_sifre` KIRPILMAZ (kırpma parolayı değiştirirdi);
       yalnız tamamen boş/boşluk ise "verilmemiş" sayılır. */
    var sifreHam = (typeof govde.gecici_sifre === 'string') ? govde.gecici_sifre : '';
    var geciciSifre = (sifreHam.trim() === '') ? '' : sifreHam;
    if (!eposta || eposta.length > 254 || !PILOT_EKIP_EPOSTA.test(eposta)) { return null; }
    if (adSoyad.length < 2 || adSoyad.length > 120) { return null; }
    if (PILOT_EKIP_ROLLERI.indexOf(rol) < 0) { return null; }
    if (nitelik && PILOT_EKIP_NITELIKLERI.indexOf(nitelik) < 0) { return null; }
    if (rol === 'yetkili' && !nitelik) { return null; }
    if (rol !== 'yetkili' && nitelik) { return null; }
    if (nitelik === 'isgUzmani') {
      if (PILOT_EKIP_SINIFLARI.indexOf(sinif) < 0) { return null; }
    } else if (sinif) {
      return null;
    }
    if (belge) {
      if (nitelik !== 'isyeriHekimi' && nitelik !== 'dsp') { return null; }
      if (!PILOT_EKIP_TARIH.test(belge)) { return null; }
    }
    if (bas && !PILOT_EKIP_TARIH.test(bas)) { return null; }
    if (bitis && !PILOT_EKIP_TARIH.test(bitis)) { return null; }
    if (bas && bitis && bitis < bas) { return null; }
    if (!Array.isArray(govde.isyeri_ids)) { return null; }
    var gorulen = {};
    var isyeriIds = [];
    for (var i = 0; i < govde.isyeri_ids.length; i += 1) {
      var kimlik = String(govde.isyeri_ids[i] || '').trim().toLowerCase();
      if (!PILOT_UUID_DESENI.test(kimlik)) { return null; }
      if (gorulen[kimlik]) { continue; }
      gorulen[kimlik] = true;
      isyeriIds.push(kimlik);
    }
    if (!isyeriIds.length || isyeriIds.length > 50) { return null; }
    if (geciciSifre) {
      if (geciciSifre.length < PILOT_EKIP_SIFRE_MIN || geciciSifre.length > PILOT_EKIP_SIFRE_MAKS) { return null; }
      if (PILOT_EKIP_BOSLUK.test(geciciSifre) || PILOT_EKIP_KONTROL.test(geciciSifre)) { return null; }
    }
    var paket = {
      eposta: eposta, ad_soyad: adSoyad, rol: rol,
      nitelik: nitelik || null, uzman_sinifi: sinif || null, belge_bitis: belge || null,
      isyeri_ids: isyeriIds,
      baslangic_tarihi: bas || null, bitis_tarihi: bitis || null,
      /* FAZ-4.1b: boş bırakıldıysa null gider → sunucu davet e-postası yolunu
         kullanır. Doluysa yöneticinin verdiği geçici şifre taşınır. */
      gecici_sifre: geciciSifre || null
    };
    /* `osgb_id` ÇAĞIRANDAN ALINMAZ: oturumdaki OSGB kimliği eklenir.
       osgbMuduru için sunucu bu alanı zaten YOK SAYAR; sistemYoneticisi
       için hedef OSGB budur ve sunucu `isg_osgb` içinde doğrular. */
    var osgb = String(pilotOsgbKimligi() || '').trim();
    if (PILOT_UUID_DESENI.test(osgb)) { paket.osgb_id = osgb; }
    return paket;
  }

  /* Sabit yola tek HTTP turu — MEVCUT TEK KAPI: `pilotIstekYenilemeli`
     (Bearer + 401'de en fazla bir kez `pilotTokenYenile`). Yol
     `pilotYolIzinliMi` içindeki BEYAZ LİSTEDE (yalnız `/rest/v1/<7 tablo>`
     ve bu tek Edge Function yolu) olduğu için başka bir adrese/fonksiyona
     istek kurulamaz. Sözleşme `pilotIstek` ile aynıdır. */
  function pilotEkipIstek(paket) {
    return pilotIstekYenilemeli(PILOT_EKIP_YOLU, { method: 'POST', body: paket });
  }

  /* Ekip üyesi ekleme: POST /functions/v1/ekip-uye-ekle.
     Dönüş: Promise<{ tamam, rol, isyeriSayisi, epostaGonderildi }>. 401'da token
     yenileme TEK noktadan (`pilotIstekYenilemeli`) yapılır; ikinci 401
     `oturum_yok` ile kapanır. Sunucu yanıtındaki fazla alanlar çağırana
     TAŞINMAZ; `epostaGonderildi` yalnız "şifre belirleme e-postası gönderildi
     mi" bilgisidir, parola yanıttan HİÇ okunmaz. */
  function pilotEkipUyeEkle(govde) {
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    var paket = pilotEkipGovde(govde);
    if (!paket) {
      return Promise.reject(pilotGecersizHata('Üye bilgileri geçersiz.', 'ekip_gecersiz'));
    }
    return pilotEkipIstek(paket).then(function (yanit) {
      var govdeYanit = (yanit && yanit.govde && typeof yanit.govde === 'object') ? yanit.govde : {};
      var uye = (govdeYanit.uye && typeof govdeYanit.uye === 'object') ? govdeYanit.uye : {};
      return {
        tamam: govdeYanit.tamam === true,
        rol: String(uye.rol || ''),
        isyeriSayisi: Number(uye.isyeri_sayisi) || 0,
        /* FAZ-4.1b: geçici şifre verildiyse sunucu e-posta göndermez. */
        epostaGonderildi: govdeYanit.davet === true
      };
    });
  }

  /* FAZ-4.4: güncelleme gövdesi — YALNIZ beyaz listedeki alanlar, 02 şemasına
     uygun adlarla: `hedef_user_id`, `ad_soyad`, `rol`, `uzman_sinifi`,
     `aktif`, `isyeri_idleri` ve (yalnız açık onayda) `rol_degisimi_onay`.
     Parola, e-posta, `nitelik`, `belge_bitis` ve `osgb_id` bu gövdeye HİÇ
     girmez: hedef OSGB çağıranın JWT'sinden sunucuda belirlenir (istemci OSGB
     dayatamaz). Gönderilmeyen alan "değişmiyor" demektir; boş paket
     (`hedef_user_id` dışında alan yok) `null` döner ve istek HİÇ atılmaz.
     B3 / A-03: `rolDegisimiOnay` bir DEĞİŞİKLİK DEĞİLDİR — yalnız `true`
     iken pakete girer ve tek başına paket üretmez. */
  function pilotEkipGuncelleGovde(govde) {
    if (!govde || typeof govde !== 'object' || Array.isArray(govde)) { return null; }
    var hedef = String(govde.hedefUserId || '').trim().toLowerCase();
    if (!PILOT_UUID_DESENI.test(hedef)) { return null; }
    var paket = { hedef_user_id: hedef };
    var alanSayisi = 0;
    if (govde.adSoyad !== undefined && govde.adSoyad !== null) {
      var adSoyad = typeof govde.adSoyad === 'string' ? govde.adSoyad.trim() : '';
      if (adSoyad.length < 2 || adSoyad.length > 120) { return null; }
      if (PILOT_EKIP_KONTROL.test(adSoyad)) { return null; }
      paket.ad_soyad = adSoyad;
      alanSayisi += 1;
    }
    if (govde.rol !== undefined && govde.rol !== null) {
      var rol = String(govde.rol).trim();
      if (PILOT_EKIP_ROLLERI.indexOf(rol) < 0) { return null; }
      paket.rol = rol;
      alanSayisi += 1;
    }
    /* `uzman_sinifi` sunucuda A|B|C ya da "değişmiyor" (null) kabul eder;
       sınıfı TEMİZLEMEK bu uçtan mümkün değildir, bu yüzden boş değer gövdeye
       hiç yazılmaz (sessiz null gönderimi `gecersiz_sinif` üretirdi). */
    if (govde.uzmanSinifi !== undefined && govde.uzmanSinifi !== null) {
      var sinif = String(govde.uzmanSinifi).trim().toUpperCase();
      if (sinif) {
        if (PILOT_EKIP_SINIFLARI.indexOf(sinif) < 0) { return null; }
        paket.uzman_sinifi = sinif;
        alanSayisi += 1;
      }
    }
    if (govde.aktif !== undefined && govde.aktif !== null) {
      if (typeof govde.aktif !== 'boolean') { return null; }
      paket.aktif = govde.aktif;
      alanSayisi += 1;
    }
    if (govde.isyeriIds !== undefined && govde.isyeriIds !== null) {
      if (!Array.isArray(govde.isyeriIds)) { return null; }
      var isyeriIds = [];
      var gorulen = {};
      for (var i = 0; i < govde.isyeriIds.length; i += 1) {
        var kimlik = String(govde.isyeriIds[i] || '').trim().toLowerCase();
        if (!PILOT_UUID_DESENI.test(kimlik) || gorulen[kimlik]) { return null; }
        gorulen[kimlik] = true;
        isyeriIds.push(kimlik);
      }
      if (!isyeriIds.length || isyeriIds.length > 50) { return null; }
      paket.isyeri_idleri = isyeriIds;
      alanSayisi += 1;
    }
    /* B3 / A-03: nitelikli üyenin rolü AÇIK ONAYLA değişir. Bayrak yalnız
       gerçek `true` iken pakete girer; `alanSayisi`na eklenmez (tek başına
       istek üretmez) ve başka hiçbir koşulda gövdeye yazılmaz. */
    if (govde.rolDegisimiOnay === true) {
      paket.rol_degisimi_onay = true;
    }
    if (alanSayisi < 1) { return null; }
    return paket;
  }

  /* Ekip üyesi güncelleme: POST /functions/v1/ekip-uye-guncelle.
     Yol beyaz listede olduğu için istek aynı Bearer + 401-yenileme
     kapısından (`pilotIstekYenilemeli`) geçer. Sunucu hata gövdesi
     TAŞINMAZ (H.8-C): ret mesajı sabittir, yalnız HTTP durumu taşınır.
     Dönüş: Promise<{ tamam, rol, uzmanSinifi, aktif, isyeriSayisi }>;
     yanıt gövdesi beklenen biçimde değilse REDDEDER (fail-closed). */
  function pilotEkipUyeGuncelle(govde) {
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    var paket = pilotEkipGuncelleGovde(govde);
    if (!paket) {
      return Promise.reject(pilotGecersizHata('Üye bilgileri geçersiz.', 'ekip_gecersiz'));
    }
    return pilotIstekYenilemeli(PILOT_EKIP_GUNCELLE_YOLU, {
      method: 'POST', body: paket
    }).then(function (yanit) {
      var g = (yanit && yanit.govde && typeof yanit.govde === 'object') ? yanit.govde : null;
      if (!g || g.tamam !== true) {
        throw pilotGecersizHata('Pilot yanıtı okunamadı.', 'govde');
      }
      var uye = (g.uye && typeof g.uye === 'object') ? g.uye : {};
      return {
        tamam: true,
        rol: String(uye.rol || ''),
        uzmanSinifi: uye.uzman_sinifi ? String(uye.uzman_sinifi) : '',
        aktif: uye.aktif === true,
        isyeriSayisi: Number(uye.isyeri_sayisi) || 0
      };
    });
  }

  /* FAZ-4.5: ekip üyesi parolasını yenile: POST /functions/v1/ekip-sifre-yenile.
     Yol beyaz listede olduğu için istek aynı Bearer + 401-yenileme kapısından
     (`pilotIstekYenilemeli`) geçer. Sunucu hata gövdesi TAŞINMAZ (H.8-C): ret
     mesajı sabittir, yalnız HTTP durumu taşınır. Dönüş:
     Promise<{ tamam, mod, epostaGonderildi, sifreDegistirZorunlu }>; yanıt
     beklenen biçimde değilse REDDEDER (fail-closed). Parola ve e-posta yanıttan
     HİÇ okunmaz; dönen `mod` istenen modla aynı değilse yanıt reddedilir. */
  function pilotEkipUyeSifreYenile(govde) {
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    var paket = pilotEkipSifreGovde(govde);
    if (!paket) {
      return Promise.reject(pilotGecersizHata('Şifre yenileme bilgileri geçersiz.', 'ekip_gecersiz'));
    }
    var istenenMod = paket.mod;
    return pilotIstekYenilemeli(PILOT_EKIP_SIFRE_YOLU, {
      method: 'POST', body: paket
    }).then(function (yanit) {
      var g = (yanit && yanit.govde && typeof yanit.govde === 'object') ? yanit.govde : null;
      if (!g || g.tamam !== true) {
        throw pilotGecersizHata('Pilot yanıtı okunamadı.', 'govde');
      }
      if (String(g.mod || '') !== istenenMod) {
        throw pilotGecersizHata('Pilot yanıtı okunamadı.', 'govde');
      }
      return {
        tamam: true,
        mod: istenenMod,
        epostaGonderildi: g.eposta_gonderildi === true,
        sifreDegistirZorunlu: g.sifre_degistir_zorunlu === true
      };
    });
  }

  /* FAZ-4.5: parola yenileme gövdesi — YALNIZ beyaz listedeki alanlar:
     `hedef_user_id`, `mod`, `osgb_id` (oturumdan; osgbMuduru için sunucu
     YOK SAYAR) ve yalnız `gecici_sifre` modunda `gecici_sifre`. E-posta, rol,
     ad, token bu gövdeye HİÇ girmez. `gecici_sifre` KIRPILMAZ (kırpma
     kullanıcının yazdığı parolayı değiştirirdi); yalnız tamamen boş/boşluk
     olması 'verilmemiş' sayılır ve o hâlde istek hiç atılmaz (fail-closed).
     Geçersiz paket `null` döner (sunucu aynı kuralları ayrıca doğrular).
     KONUM NOTU (p43 K9): bu işlev `pilotEkipUyeGuncelle` tanımından SONRA
     durur; p43 testi `pilotEkipGuncelleGovde` → `pilotEkipUyeGuncelle`
     aralığını kesip gövdede parola/e-posta alanı olmadığını doğrular. */
  function pilotEkipSifreGovde(govde) {
    if (!govde || typeof govde !== 'object' || Array.isArray(govde)) { return null; }
    var hedef = String(govde.hedefUserId || '').trim().toLowerCase();
    if (!PILOT_UUID_DESENI.test(hedef)) { return null; }
    var mod = String(govde.mod || '').trim();
    if (PILOT_EKIP_SIFRE_MODLARI.indexOf(mod) < 0) { return null; }
    var paket = { hedef_user_id: hedef, mod: mod };
    if (mod === 'gecici_sifre') {
      var sifre = (typeof govde.geciciSifre === 'string') ? govde.geciciSifre : '';
      if (sifre.trim() === '') { return null; }
      if (sifre.length < PILOT_EKIP_SIFRE_MIN || sifre.length > PILOT_EKIP_SIFRE_MAKS) { return null; }
      if (PILOT_EKIP_BOSLUK.test(sifre) || PILOT_EKIP_KONTROL.test(sifre)) { return null; }
      paket.gecici_sifre = sifre;
    }
    /* `osgb_id` ÇAĞIRANDAN ALINMAZ: oturumdaki OSGB kimliği eklenir.
       osgbMuduru için sunucu bu alanı zaten YOK SAYAR; sistemYoneticisi
       için hedef OSGB budur ve sunucu `isg_osgb` içinde doğrular. */
    var osgb = String(pilotOsgbKimligi() || '').trim();
    if (PILOT_UUID_DESENI.test(osgb)) { paket.osgb_id = osgb; }
    return paket;
  }

  /* Pilot tablo okuması (STRICT): `pilotListele` dizi olmayan gövdeyi `[]`
     yapar; ekip ekranında "boş ekip" ile "okunamadı" KARIŞTIRILMAMALIDIR.
     Bu yüzden gövde dizi değilse okuma REDDEDİLİR (fail-closed) ve ekran
     boş durum yerine hata durumunu gösterir. */
  function pilotEkipTabloOku(tablo, sorgu) {
    var yol = pilotTabloYolu(tablo, sorgu);
    if (!yol) { return Promise.reject(pilotGecersizHata('Bilinmeyen pilot tablo.')); }
    return pilotIstekYenilemeli(yol, { method: 'GET' }).then(function (yanit) {
      if (!Array.isArray(yanit && yanit.govde)) {
        throw pilotGecersizHata('Pilot yanıtı okunamadı.', 'govde');
      }
      return yanit.govde;
    });
  }

  /* OSGB ekip listesi: `isg_uyelik` + `isg_uyelik_isyeri` + `isg_isyeri`
     (RLS zaten yalnız çağıranın kapsamını gösterir; sorgular ayrıca kendi
     `osgb_id`'sine süzer).
     GİZLİLİK: dönen satırlarda `user_id`, e-posta ve ad YOKTUR — `user_id`
     yalnız bu fonksiyonun İÇİNDE, atamayı üyeye bağlamak için kullanılır ve
     dönüşte yer almaz. Her üye rol/nitelik/sınıf/belge, durum (`aktif`),
     erişim verilen işyeri SAYISI, etkin görevlendirme SAYISI ve erişim
     verilen işyerlerinin ADLARI ile temsil edilir.
     · `aktif=eq.true` SÜZÜLMEZ: pasif üye listeden düşmez, "Pasif" rozetiyle
       görünür (önceki sürüm pasif üyeyi gizliyordu).
     · K-4 (`pilotAtamaGecerliMi`): erişim ve görevlendirme AYRI bayraklardır;
       "etkin görevlendirme" yalnız iki bayrağı da `true` olan ve tarih
       aralığı bugünü kapsayan satırları sayar.
     · İşyeri ADI yalnız kendi OSGB'sinin `isg_isyeri` satırından gelir;
       karşılığı olmayan `isyeri_id` ad üretmez (uuid de basılmaz).
     Dönüş: Promise<{ uyeler: [...] }>; okuma başarısızsa REDDEDER. */
  function pilotEkipListele() {
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    var osgb = String(pilotOsgbKimligi() || '').trim();
    if (!PILOT_UUID_DESENI.test(osgb)) {
      return Promise.reject(pilotGecersizHata('OSGB kimliği bulunamadı.', 'osgb_yok'));
    }
    var osgbSuzgeci = '&osgb_id=eq.' + encodeURIComponent(osgb);
    var uyeSorgu = '?select=user_id,rol,nitelik,uzman_sinifi,belge_bitis,aktif' +
      osgbSuzgeci + '&order=aktif.desc,rol.asc';
    var atamaSorgu =
      '?select=user_id,isyeri_id,erisim_izni,aktif_gorevlendirme,baslangic_tarihi,bitis_tarihi';
    var isyeriSorgu = '?select=id,ad' + osgbSuzgeci + '&order=ad.asc';
    return Promise.all([
      pilotEkipTabloOku('isg_uyelik', uyeSorgu),
      pilotEkipTabloOku('isg_uyelik_isyeri', atamaSorgu),
      pilotEkipTabloOku('isg_isyeri', isyeriSorgu)
    ]).then(function (sonuc) {
      var uyeler = sonuc[0];
      var atamalar = sonuc[1];
      var isyerleri = sonuc[2];
      var bugun = pilotBugun();
      var isyeriAd = {};
      isyerleri.forEach(function (satir) {
        if (!satir || typeof satir !== 'object') { return; }
        var anahtar = String(satir.id || '').trim().toLowerCase();
        var ad = String(satir.ad || '').trim();
        if (anahtar && ad) { isyeriAd[anahtar] = ad; }
      });
      var sayim = {};
      var gorev = {};
      var adlar = {};
      atamalar.forEach(function (satir) {
        if (!satir || typeof satir !== 'object') { return; }
        var anahtar = String(satir.user_id || '');
        if (!anahtar) { return; }
        if (satir.erisim_izni !== true) { return; }
        sayim[anahtar] = (sayim[anahtar] || 0) + 1;
        if (pilotAtamaGecerliMi(satir, bugun)) {
          gorev[anahtar] = (gorev[anahtar] || 0) + 1;
        }
        var ad = isyeriAd[String(satir.isyeri_id || '').trim().toLowerCase()];
        if (ad) {
          adlar[anahtar] = adlar[anahtar] || [];
          if (adlar[anahtar].indexOf(ad) < 0) { adlar[anahtar].push(ad); }
        }
      });
      var liste = [];
      uyeler.forEach(function (uye) {
        if (!uye || typeof uye !== 'object') { return; }
        var anahtar = String(uye.user_id || '');
        liste.push({
          rol: String(uye.rol || ''),
          nitelik: uye.nitelik ? String(uye.nitelik) : '',
          uzmanSinifi: uye.uzman_sinifi ? String(uye.uzman_sinifi) : '',
          belgeBitis: uye.belge_bitis ? String(uye.belge_bitis).slice(0, 10) : '',
          aktif: uye.aktif === true,
          isyeriSayisi: Number(sayim[anahtar]) || 0,
          gorevlendirmeSayisi: Number(gorev[anahtar]) || 0,
          /* Ad listesi kısadır (en çok 4 ad); tam sayı `isyeriSayisi`ndadır. */
          isyerleri: (adlar[anahtar] || []).slice(0, PILOT_EKIP_ISYERI_AD_SINIRI)
        });
      });
      return { uyeler: liste };
    });
  }

  /* ---------- FAZ-4.3: ekip üye listesi (Edge Function) ----------

     `#ekip` ekranındaki OSGB ekibi tablosu ad soyad, e-posta, aktif/pasif
     durum, rol/nitelik/sınıf, belge bitişi, işyeri adları ve ilk/son giriş
     bilgisini `ekip-uye-listele` Edge Function'ından alır. Bu katman:
       · gövdeyi kurar: `osgb_id` YALNIZ sistem yöneticisi için ve yalnız
         geçerli uuid ise eklenir — osgbMuduru için gövde BOŞ gider (sunucu
         gövdedeki değeri zaten OKUMAZ; hedef daima çağıranın kendi OSGB'si),
       · isteği sabit yola `Authorization: Bearer <access_token>` + `apikey`
         (publishable) ile gönderir, 401'de en fazla BİR kez token yeniler,
       · sunucu yanıtından YALNIZ beyaz listedeki alanları alır: parola
         özeti, token, oturum ya da `identities` gibi alanlar hiç OKUNMAZ,
       · `user_id` değerini `userId` olarak YALNIZ bellekte taşır (Faz 4
         güncelleme anahtarı); DOM'a ve `localStorage`'a yazılmaz.
     Pilot mod kapalıyken HİÇ istek oluşmaz (fail-closed). */

  /* İstek gövdesi: `osgb_id` kararı oturumdaki rolden gelir.
       osgbMuduru      → `{}` (sunucu kendi OSGB'sini kullanır),
       sistemYoneticisi → seçili OSGB bağlamı; bağlam yoksa oturumdaki OSGB
                          kimliği (geçerli uuid ise). */
  function pilotEkipListeGovde(osgbId) {
    var paket = {};
    var rol = '';
    try {
      var o = (ISG.yetki && typeof ISG.yetki.oturum === 'function') ? ISG.yetki.oturum() : null;
      rol = o ? String(o.rol || '') : '';
    } catch (hata) { rol = ''; }
    if (rol !== 'sistemYoneticisi') { return paket; }
    var kimlik = String((osgbId === undefined || osgbId === null) ? '' : osgbId).trim();
    if (!kimlik) { kimlik = String(pilotOsgbKimligi() || '').trim(); }
    if (PILOT_UUID_DESENI.test(kimlik)) { paket.osgb_id = kimlik.toLowerCase(); }
    return paket;
  }

  /* Ekip üye listesi: POST /functions/v1/ekip-uye-listele.
     Dönüş: Promise<{ uyeler: [...] }>. Yanıt gövdesi `uyeler` dizisi
     değilse okuma REDDEDİLİR (fail-closed): ekran "boş ekip" yerine hata
     durumunu gösterir. Alanlar sunucudan gelir; burada yalnız normalize
     edilir ve sayısal/sınırlı biçime sokulur. */
  function pilotEkipUyeListele(osgbId) {
    if (!pilotModu()) {
      return Promise.reject(pilotGecersizHata('Pilot mod kapalı.', 'pilot_yok'));
    }
    return pilotIstekYenilemeli(PILOT_EKIP_LISTE_YOLU, {
      method: 'POST', body: pilotEkipListeGovde(osgbId)
    }).then(function (yanit) {
      var govde = (yanit && yanit.govde && typeof yanit.govde === 'object') ? yanit.govde : null;
      if (!govde || !Array.isArray(govde.uyeler)) {
        throw pilotGecersizHata('Pilot yanıtı okunamadı.', 'govde');
      }
      var liste = [];
      govde.uyeler.forEach(function (uye) {
        if (!uye || typeof uye !== 'object') { return; }
        liste.push({
          /* Faz 4 güncelleme anahtarı: yalnız BELLEKTE tutulur. */
          userId: String(uye.user_id || ''),
          adSoyad: String(uye.ad_soyad || ''),
          eposta: String(uye.eposta || ''),
          ilkGiris: String(uye.ilk_giris || ''),
          sonGiris: String(uye.son_giris || ''),
          rol: String(uye.rol || ''),
          nitelik: uye.nitelik ? String(uye.nitelik) : '',
          uzmanSinifi: uye.uzman_sinifi ? String(uye.uzman_sinifi) : '',
          belgeBitis: uye.belge_bitis ? String(uye.belge_bitis).slice(0, 10) : '',
          aktif: uye.aktif === true,
          isyeriSayisi: Number(uye.isyeri_sayisi) || 0,
          gorevlendirmeSayisi: Number(uye.gorevlendirme_sayisi) || 0,
          isyerleri: Array.isArray(uye.isyerleri)
            ? uye.isyerleri.filter(function (ad) { return typeof ad === 'string' && ad; })
              .slice(0, PILOT_EKIP_ISYERI_AD_SINIRI)
            : []
        });
      });
      return { uyeler: liste };
    });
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
    /* Y-1 (FAZ-2): pilot modda yetki DAİMA kullanıcının access_token'ıdır.
       Token yoksa istek HİÇ oluşturulmaz (fail-closed; anon fallback YOK) ve
       adres elle girilmiş olsa bile yalnız pilot projeye gidilir. */
    var pilot = pilotYapilandirma();
    var pilotErisim = null;
    if (pilot) {
      pilotErisim = pilotToken();
      if (!pilotErisim) { return Promise.reject(pilotOturumHatasi()); }
    }
    if (typeof global.fetch !== 'function') {
      var destek = new Error('Tarayıcı bulut bağlantısını desteklemiyor.');
      destek.tur = 'destek_yok';
      return Promise.reject(destek);
    }

    var basliklar = {
      apikey: pilot ? pilot.anahtar : durum.ayar.anahtar,
      Authorization: 'Bearer ' + (pilot ? pilotErisim : durum.ayar.anahtar),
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

    return global.fetch((pilot ? pilot.url : durum.ayar.url) +
      '/rest/v1/' + TABLO + (yol || ''), istekSecenek).then(function (yanit) {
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
     Sağlık verisi ayrı kasada tutulur ve gövdeye hiçbir koşulda girmez.
     `denetim` (işlem izi) K-2 gereği YEREL-ONLY'dir: listede yoktur ve gövdeye
     hiçbir yoldan eklenmez (PAKET-BC-01 §9.2 K-2). */
  var GOVDE_ALANLARI = [
    'surum', 'olusturma', 'ayarlar',
    'kurumlar', 'isyerleri', 'kullanicilar', 'personel',
    'egitimler', 'riskler', 'olaylar', 'dosyalar', 'belgeler',
    'planlar', 'tespitler', 'riskEkipleri', 'acilPlanlar', 'mevzuat',
    'talepler', 'senkron'
  ];

  /* Yerel-only alanların senkron defter kodları (`denetim|<id>`) da yereldir:
     gövdeye taşınırsa iz kayıtlarının KİMLİKLERİ buluta sızar. Defter kodları
     gövdeden ayıklanır; yerel defter DEĞİŞTİRİLMEZ (kopya üretilir). */
  var YEREL_ONLY_ALANLARI = ['denetim'];

  function yerelOnlyKodu(kod) {
    var metin = String(kod || '');
    for (var i = 0; i < YEREL_ONLY_ALANLARI.length; i += 1) {
      if (metin.indexOf(YEREL_ONLY_ALANLARI[i] + '|') === 0) { return true; }
    }
    return false;
  }

  function senkronGovdesi(senkron) {
    var kaynak = senkron && typeof senkron === 'object' ? senkron : {};
    var temiz = {
      kayit: {},
      silinen: {},
      ayarlar: String(kaynak.ayarlar || '')
    };
    ['kayit', 'silinen'].forEach(function (tur) {
      var defter = kaynak[tur] && typeof kaynak[tur] === 'object' ? kaynak[tur] : {};
      Object.keys(defter).forEach(function (kod) {
        if (!yerelOnlyKodu(kod)) { temiz[tur][kod] = defter[kod]; }
      });
    });
    return temiz;
  }

  function sifreAktarilirMi() {
    try {
      if (typeof ISG.sifreAktarimiAcik === 'function') { return ISG.sifreAktarimiAcik(); }
    } catch (hata) { /* yok say */ }
    var kimlik = global.ISG_KIMLIK || {};
    return kimlik.sifreAktarimi === true;
  }

  /* Gövde YALNIZ `GOVDE_ALANLARI` listesinden üretilir; parametre almaz.
     `denetim` listede yoktur ve savunma olarak ayrıca silinir: yerel işlem izi
     hiçbir koşulda buluta gönderilmez (K-2). Bu yüzden onay imzası
     (`veriImzasi`) ve ilk yükleme (POST) gövdesi de iz taşımaz. */
  function gonderiGovdesi() {
    var veri = ISG.depo.al() || {};
    var kopya = {};
    GOVDE_ALANLARI.forEach(function (alan) {
      if (veri[alan] !== undefined) { kopya[alan] = veri[alan]; }
    });
    delete kopya.denetim;
    if (kopya.senkron && typeof kopya.senkron === 'object') {
      kopya.senkron = senkronGovdesi(kopya.senkron);
    }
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

  /* ---------- Yazma öncesi güncel satır (Faz 0-B / K-2) ----------
     Giden gövde yerel depodan üretilir. Yazmadan hemen önce güncel satır
     okunur ve DOĞRULANIR; amaç yalnız fail-closed denetim ve CAS tabanıdır:

     - Bulut satırındaki `denetim` alanı OKUNMAZ, giden gövdeye ALINMAZ ve yerel
       depoya YAZILMAZ (K-2: denetim = yerel-only). Uzak iz birleştirmesi
       kaldırıldı; gövde yalnız `GOVDE_ALANLARI` listesini taşır.
     - Çakışma denetimi DEĞİŞMEZ: yetkili makam CAS'tır
       (`guncelleme=eq.<görülen>`). GET ile PATCH arasında satır değişirse
       sunucu 0 satır döner; istemci çekip birleştirir ve gövdeyi YENİDEN kurar.
       Böylece eski/doğrulanmamış gövde ikinci kez gönderilmez.
     - GET başarısız, oda uyuşmuyor, gövde ya da zaman damgası geçersizse
       hiçbir yazma yapılmaz (fail-closed), yerel veri korunur. */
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
    /* `veri.denetim` BİLİNÇLİ olarak denetlenmez: yerel-only alandır, yazma
       yolunda okunmaz ve kullanılmaz (K-2). Biçimi ne olursa olsun yazmayı
       engellemez; giden gövdeye de alınmaz. */
    return { guncelleme: uzak };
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
       sonra DEĞİŞTİRİLMEZ: denetim izi gövdede yer almaz (K-2). */
    var govdeTaslak = null;
    try {
      govdeTaslak = gonderiGovdesi();
    } catch (hata) {
      hataDurumu(hata, !elle);
      return Promise.resolve(false);
    }

    istekSuruyor = true;
    asama('senkron');

    /* MC-3 Faz 0-B — YAZMA ÖNCESİ GÜNCEL SATIR. Satır yazmadan hemen önce
       okunur/doğrulanır (fail-closed kapı) ve CAS tabanı alınır. Satırdaki
       denetim izi OKUNMAZ ve gövdeye alınmaz (K-2). Kapılardan biri geçilmezse
       eski/doğrulanmamış gövde gönderilmez. */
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

    /* Koşullu yazma (CAS): gövde YALNIZ paylaşılan alanları taşır; denetim izi
       yerel-only olduğu için gövdeye girmez (K-2). `istekSuruyor` kilidi burada
       AÇIK kalır; her hata yolu kilidi bırakır (aksi hâlde eşitleme kilitlenir
       ve `boslugaBekle` hiç boşalmaz). */
  function kosulluYaz(dogrulanan, elle, cakismaDenemesi, govdeTaslak) {
    var gonderilenSurum = durum.degisiklikNo;
    /* Yeni damga, doğrulanan damgadan KESİNLİKLE sonradır (aynı milisaniyeye
       iki yazma düşerse damga ilerlemez ve eşitleme "yazdım ama damga
       değişmedi" kısır turuna girer). */
    var zaman = yeniZamanDamgasi(dogrulanan && dogrulanan.guncelleme);
    var govde = (govdeTaslak && typeof govdeTaslak === 'object') ? govdeTaslak : null;
    try {
      if (!govde) { govde = gonderiGovdesi(); }
    } catch (hata) {
      istekSuruyor = false;
      hataDurumu(hata, !elle);
      return Promise.resolve(false);
    }
    /* K-2: giden gövdede denetim izi YOKTUR. Uzak satırın `denetim` alanı
       okunmaz, gövdeye eklenmez ve yerel depoya yazılmaz; savunma olarak alan
       yine de silinir. */
    delete govde.denetim;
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
    /* FAZ-3.5 / B-4: pilot modda eski ayar yazılmaz (fail-closed). Doğrudan
       çağrı da kapalıdır; `baglan()` ayrıca gerekçeli ret döner. */
    if (pilotModu()) { return null; }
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
    /* FAZ-3.5 / B-4: pilot modda eski ayar formu KAPALI. Hiçbir şey yazılmaz,
       zamanlayıcı/istek başlatılmaz; sabit metinli ret döner. */
    if (pilotModu()) { return Promise.resolve(pilotAyarKapali()); }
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
       destek_yok */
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
    /* FAZ-2 / Y-1: pilot tablo köprüsü (7 pilot tablo). Bütün çağrılar
       `Authorization: Bearer <access_token>` ile gider; token yoksa istek
       HİÇ atılmaz (fail-closed). Eski `isg_veri` JSONB API'si DEĞİŞMEDİ. */
    pilot: {
      modu: pilotModu,
      oturumVar: function () { return !!pilotToken(); },
      tablolar: PILOT_TABLOLARI.slice(),
      istek: pilotIstek,
      listele: pilotListele,
      ekle: pilotEkle,
      guncelle: pilotGuncelle,
      osgbListele: function (sorgu) { return pilotListele('isg_osgb', sorgu); },
      osgbEkle: function (kayit) { return pilotEkle('isg_osgb', kayit); },
      isyeriListele: function (sorgu) { return pilotListele('isg_isyeri', sorgu); },
      isyeriEkle: function (kayit) { return pilotEkle('isg_isyeri', kayit); },
      /* FAZ-3.2: pilot oturum açıldıktan sonraki ilk tablo okuması ve işyeri
         yazma akışı (`isg_isyeri` + `isg_denetim_iz`). */
      kapsamOku: pilotKapsamOku,
      /* FAZ-3.11: `isg_osgb` satırlarından oturumdaki OSGB'nin adını yerel
         `ayarlar.kurum` alanına eşitler (eşleşme yoksa temizler). Boş dizi
         "eşleşme yok" anlamına gelir: fail-closed temizlik. */
      kurumEsitle: pilotKurumEsitle,
      /* FAZ-4.1 / FAZ-4.3: OSGB ekip yönetimi. `ekipUyeEkle` üyeyi
         `ekip-uye-ekle` Edge Function'ına ekler (Bearer JWT, sabit yol);
         `ekipUyeListele` üye listesini (ad soyad, e-posta, durum, rol,
         işyeri adları, ilk/son giriş) `ekip-uye-listele` Edge Function'ından
         okur; `ekipListele` uç yayında değilse kullanılan ham tablo özetidir
         (ad/e-posta/user_id TAŞIMAZ). */
      ekipUyeEkle: pilotEkipUyeEkle,
      ekipUyeListele: pilotEkipUyeListele,
      /* FAZ-4.4: üye güncelleme (`ekip-uye-guncelle`). Hedef `user_id` bellekteki
         satırdan gelir; gövde beyaz listeyle sınırlanır, hata gövdesi taşınmaz. */
      ekipUyeGuncelle: pilotEkipUyeGuncelle,
      /* FAZ-4.5: üye parola yenileme (`ekip-sifre-yenile`). Hedef `user_id`
         bellekteki satırdan gelir; mod iki değerden biridir. Dönen yanıt
         yalnız mod etiketi + durum bayrağı taşır (parola/e-posta YOK). */
      ekipUyeSifreYenile: pilotEkipUyeSifreYenile,
      ekipListele: pilotEkipListele,
      /* Oturumdaki OSGB kimliği (`isg_uyelik.osgb_id`); pilot yansıma yoksa
         boş döner. Çağırandan ALINMAZ — yalnız görüntüleme/şekillendirme. */
      osgbId: pilotOsgbKimligi,
      sonKapsam: function () {
        return (pilotModu() && pilotToken()) ? pilotSonKapsam : null;
      },
      isyeriKaydet: pilotIsyeriKaydet,
      /* FAZ-3.6: bulut `isg_isyeri` satırları ↔ yerel işyerleri listesi
         eşitlemesi. `isyeriListele` (genel passthrough) imzası DEĞİŞMEDİ. */
      isyeriEsitle: pilotIsyeriEsitle,
      /* FAZ-4.1c: `isg_uyelik_isyeri` atamaları → yerel kullanıcı kapsamı
         (`kullanicilar[].isyerleri`). K-4 süzgeci + fail-closed; satırlar
         verilmezse bir kez okunur. */
      atamaEsitle: pilotAtamaEsitle,
      /* Kullanıcıya giden hata metni TEK KAPIDAN (H.8-C): sunucu gövdesi
         taşınmaz. Arayüz katmanı bulut hatasını buradan metne çevirir. */
      hataMetni: guvenliHataMesaji,
      denetimIzListele: function (sorgu) { return pilotListele('isg_denetim_iz', sorgu); },
      denetimIzKaydi: pilotDenetimIzKaydi,
      denetimIzYaz: pilotDenetimIzYaz,
      /* FAZ-4.4 (K-20): koşullu silme kapısı. Sorgu `id=eq.` zorundadır. */
      sil: pilotSil,
      /* FAZ-4.4 (K-14/K-15/K-17/K-20/K-21): modül eşleme defteri + dönüştürücüler. */
      eslemeOku: pilotEslemeOku,
      personelSatiri: pilotPersonelSatiri,
      personelYerel: pilotPersonelYerel,
      dosyaSatiri: pilotDosyaSatiri,
      dosyaYerel: pilotDosyaYerel,
      planSatiri: pilotPlanSatiri,
      planYerel: pilotPlanYerel,
      /* K-16: şablon yalnız okunur; yalnız okuma yönü dışa açılır. */
      sablonYerel: pilotSablonYerel,
      /* Modül yazıcıları: POST → 409/GET → CAS PATCH → tek retry; K-17
         denetim izi ikincil ve sessizdir. */
      personelKaydet: pilotPersonelKaydet,
      personelSil: pilotPersonelSil,
      dosyaKaydet: pilotDosyaKaydet,
      dosyaSil: pilotDosyaSil,
      planKaydet: pilotPlanKaydet,
      planSil: pilotPlanSil,
      /* Okuma yönü eşitleme: tablo → yerel depo (pilotModulBirlestir). */
      modulEsitle: pilotModulEsitle
    },
    tablo: TABLO
  };
})(window);

