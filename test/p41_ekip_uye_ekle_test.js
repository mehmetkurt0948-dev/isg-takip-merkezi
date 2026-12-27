/* İSG Takip Merkezi — FAZ-4.1 · OSGB bazlı ekip yönetimi testi
   (`ekip-uye-ekle` Edge Function + `#ekip` "Üye Ekle" akışı)

   Ağsız/mocked: sahte Supabase GoTrue/PostgREST + sahte Edge Function ucu.
   Canlı ağa HİÇ istek gitmez; bütün kimlikler sentetiktir.

   Kanıtlanan davranışlar:
     S1) Edge Function saf doğrulama katmanı (`supabase/functions/ekip-uye-ekle/
         dogrulama.ts`) NODE'DA AYNI dosyadan çalıştırılır (tip soyma):
         · çağıran kapısı: aktif üyelik + rol ∈ {osgbMuduru, sistemYoneticisi};
           yetkili/goruntuleyici/pasif üyelik → ret (`rol_yok`).
         · hedef OSGB: osgbMuduru için DAİMA çağıranın kendi `osgb_id`'si;
           gövdedeki `osgb_id` YOK SAYILIR. sistemYoneticisi için uuid zorunlu.
         · eklenebilir roller: yalnız yonetici | yetkili | goruntuleyici;
           `sistemYoneticisi` / `osgbMuduru` istenirse ret.
         · nitelik / uzman_sinifi / belge_bitis kısıtları (02 şemasıyla aynı).
         · işyeri kapsamı: tek bir yabancı/bulunamayan/pasif işyeri tüm isteği
           reddeder (kapsam_disi).
         · CORS: yalnız üretim sitesi + localhost; joker `*` YOK.
         · denetim kaydı: modul='ekip', tur='uye_ekle', özet PII'siz.
     K1) İstemci kapıları: `ROLLER.osgbMuduru.ekipYonetir === true`; `yonetir`,
         `onaylar`, `dogrudanYazar` false, `saltOkunur` true KALIR; K-03=A
         sağlık okuma/yazma/dışa aktarma kapalı kalır.
     K2) `#ekip` pilot modda OSGB Müdürüne dar kapıdan açılır ("Üye Ekle"),
         yerel kullanıcı listesi/düğmeleri ve `#sistem` kapalı kalır. Pilot
         dışı modda `#ekip` yine "Erişim yok" (eski davranış korunur).
     K3) "Üye Ekle" diyaloğu: işyeri kutuları YALNIZ kendi OSGB'sinin bulut
         karşılığı olan işyerleri (uuid değeri); üye tipine göre dinamik alanlar
         (uzman sınıfı / belge bitişi) açılıp kapanır.
     K4) Form gönderimi: `POST https://pilot-test.supabase.co/functions/v1/
         ekip-uye-ekle` + `Authorization: Bearer <access_token>` + `apikey`
         (publishable). Gövde 02 şemasına uygun; `osgb_id` çağırandan ALINMAZ.
         Başarıda diyalog kapanır, açıklayıcı bildirim çıkar, ekip listesi
         buluttan yeniden okunur.
     K5) Sunucu reddi (403) sabit/güvenli mesajla gösterilir; sunucunun
         `message`/`hint` alanları ekrana TAŞINMAZ, diyalog açık kalır.
     K6) İstemciden rol yükseltme denemesi (`rol: 'sistemYoneticisi'`) istek
         ATILMADAN reddedilir.
     S1h) FAZ-4.1b — opsiyonel `gecici_sifre`: 10–72 karakter, boşluksuz;
         kısa/uzun/boşluklu/dize olmayan değer `gecersiz_sifre`; boş bırakılırsa
         `geciciSifre: null` (eski davet akışı). Parola DEĞERİ `istek` nesnesine,
         meta veriye ve denetim özetine girmez (`sifre_degistir: true` etiketi).
     K8) İstemcide geçici şifreyle ekleme: kısa şifre istemcide reddedilir;
         geçerli şifre gövdede gider; başarıda alan temizlenir; şifre bildirime,
         DOM'a ve `localStorage`'a YAZILMAZ; bildirim "geçici şifre tanımlandı"
         der, e-posta gönderilmediğini belirtir.
     K9) `gecici_sifre` boş/boşluk → gövdede `null`; davet akışı ve "e-posta ile
         gönderildi" bildirimi aynen korunur.
     K10) İlk giriş: `user_metadata.sifre_degistir === true` ise oturum
         AÇILMADAN "İlk giriş: lütfen yeni şifrenizi belirleyin" ekranı gelir;
         `PUT /auth/v1/user` gövdesi `{ password, data: { sifre_degistir: false } }`
         olur; şifre DOM'a/`localStorage`'a yazılmaz.
     K7) Kaynak taraması: istemcide `service_role`/`sb_secret_` yok, istemci blok
         parola ÜRETMİYOR, Edge Function `console.log` ile token/PII/parola
         yazmıyor, `password:` yalnız tek bir yerde (geçici şifre dalındaki
         `createUser`) geçiyor, 200 yanıtı parola döndürmüyor, CORS'ta joker
         origin yok, `_headers` CSP `connect-src` Edge Function adresini
         (`https://*.supabase.co`) zaten kapsıyor.
     K11) `#ekip` HATA DURUMU + durum tablosu: bulut okuması düşerse ekran
         "Ekip üyesi yok" DEMEZ; `role="alert"` uyarısı (güvenli `hataMetni`
         çıktısı; sunucunun `message`/`hint` alanı basılmaz) + `Yenile`
         düğmesi çizilir. Hata varken yeniden çizim kendiliğinden GET atmaz;
         `Yenile` ZORLA yeni GET atar ve tabloyu geri getirir. Başarılı
         okumada liste anlamsal `<table>` (caption + 5 sütun + `th scope="row"`)
         olarak çizilir: Aktif/Pasif rozeti, erişim verilen işyeri sayısı,
         ETKİN görevlendirme sayısı (K-4: `erisim_izni` ve
         `aktif_gorevlendirme` AYRI bayraklar) ve işyeri ADLARI; DOM'a
         user_id / e-posta / uuid basılmaz.

   Çalıştırma: node test/p41_ekip_uye_ekle_test.js
   (Node ≥ 22.22: `.ts` dosyası tip soyma ile doğrudan import edilir; Node'un
   "MODULE_TYPELESS_PACKAGE_JSON" uyarısı bilgilendirmedir, hata değildir.) */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { JSDOM, VirtualConsole } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
function ok(kosul, ad, ek) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (ek ? ' | ' + ek : ''));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}
const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms));
async function hataYakala(islev) {
  try { await islev(); } catch (hata) { return hata; }
  return null;
}

/* Üretim sayfasıyla aynı sırada yüklenen betikler */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"'?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});

/* Sentetik kimlikler: gerçek proje/anahtar/kullanıcı KULLANILMAZ. */
const JWT_BASLIK = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9';
const ANON_JWT = JWT_BASLIK + '.eyJyb2xlIjoiYW5vbiJ9.pilot-test-imza-0123456789';
const PILOT_KIMLIK = {
  url: 'https://pilot-test.supabase.co', anahtar: ANON_JWT,
  oda: 'pilot-test-oda', sifreAktarimi: false
};
const ESKI_PROJE_KIMLIGI = {
  url: 'https://liosxpgtdbtpharkirmt.supabase.co', anahtar: ANON_JWT,
  oda: 'eski-oda', sifreAktarimi: false
};
const AUTH_UID = 'auth-uid-p41';
const OSGB_UUID = '11111111-1111-4111-8111-111111111111';
const BASKA_OSGB = '99999999-9999-4999-8999-999999999999';
const ISYERI_UUID = '22222222-2222-4222-8222-222222222222';
const YABANCI_UUID = '33333333-3333-4333-8333-333333333333';
const TOKEN = 'tok-p41-A';
const REFRESH = 'refresh-p41-A1';
/* FAZ-4.1b: sentetik geçici şifreler (gerçek parola DEĞİL). */
const GECICI_SIFRE = 'Gecici-Sifre-2026!';
const YENI_SIFRE = 'Yeni-Sifre-2026!';

function yanitla(govde, kod) {
  return {
    ok: (kod || 200) < 400,
    status: kod || 200,
    headers: { get: () => null },
    text: () => Promise.resolve((govde === null || govde === undefined) ? '' : JSON.stringify(govde))
  };
}
const PENCELER = [];
function hepsiniKapat() {
  PENCELER.forEach(function (dom) { try { dom.window.close(); } catch (hata) { /* yok say */ } });
  PENCELER.length = 0;
}
function uclari(gunluk, parca) { return gunluk.filter((k) => k.url.indexOf(parca) >= 0); }

function pencereKur(secenek) {
  const sec = secenek || {};
  const sanal = new VirtualConsole();
  sanal.on('jsdomError', (e) => {
    if (!/Not implemented/.test(String(e && e.message))) { console.log('JSDOMERR: ' + (e && e.message)); }
  });
  const dom = new JSDOM(indexMetni, {
    url: 'https://pilot.example/', runScripts: 'outside-only',
    pretendToBeVisual: true, virtualConsole: sanal
  });
  const pencere = dom.window;
  PENCELER.push(dom);
  pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
    matches: false, media: sorgu, onchange: null,
    addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent() { return false; }
  }));
  pencere.scrollTo = () => {};
  pencere.HTMLElement.prototype.scrollIntoView = () => {};

  const gunluk = [];
  const durum = {
    tokenGovde: {
      access_token: TOKEN, refresh_token: REFRESH, expires_in: 3600,
      user: {
        id: AUTH_UID, email: 'pilot@test.local',
        user_metadata: { ad_soyad: 'Pilot Yönetici', gorev: 'Sistem yöneticisi' }
      }
    },
    uyelikSatirlari: [{
      id: 'uy-1', user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi',
      nitelik: null, uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    osgbSatirlari: [{ id: OSGB_UUID, ad: 'Pilot OSGB', aktif: true }],
    isyeriSatirlari: [{
      id: ISYERI_UUID, osgb_id: OSGB_UUID, ad: 'Pilot İşyeri',
      tehlike_sinifi: 'tehlikeli', aktif: true
    }],
    /* `isg_uyelik` / `isg_uyelik_isyeri` (ekip listesi) yanıtları */
    ekipUyeleri: [{
      user_id: AUTH_UID, rol: 'osgbMuduru', nitelik: null,
      uzman_sinifi: null, belge_bitis: null, aktif: true
    }],
    /* K-4: erişim (`erisim_izni`) ve görevlendirme (`aktif_gorevlendirme`)
       AYRI bayraklardır; "etkin görevlendirme" için ikisi de true olmalı. */
    ekipAtamalari: [{
      user_id: AUTH_UID, isyeri_id: ISYERI_UUID, erisim_izni: true,
      aktif_gorevlendirme: true, baslangic_tarihi: '2025-01-01', bitis_tarihi: '2035-12-31'
    }],
    /* 0 = normal; >0 ayarlanırsa ekip listesi okuması o HTTP koduyla düşer. */
    ekipHataKodu: 0,
    /* Edge Function yanıtı */
    fonksiyonDurum: 200,
    fonksiyonGovde: null,
    fonksiyonGovdeMetni: null,
    fonksiyonIstekleri: []
  };
  pencere.fetch = function (adres, istek) {
    const url = String(adres);
    const yontem = (istek && istek.method) || 'GET';
    let govde = null;
    try { govde = (istek && istek.body) ? JSON.parse(istek.body) : null; } catch (hata) { govde = null; }
    gunluk.push({ url: url, yontem: yontem, basliklar: (istek && istek.headers) || {}, govde: govde });
    if (url.indexOf('/functions/v1/ekip-uye-ekle') >= 0) {
      durum.fonksiyonIstekleri.push({ url: url, basliklar: (istek && istek.headers) || {}, govde: govde });
      if (durum.fonksiyonGovdeMetni !== null) {
        return Promise.resolve({
          ok: durum.fonksiyonDurum < 400, status: durum.fonksiyonDurum,
          headers: { get: () => null },
          text: () => Promise.resolve(String(durum.fonksiyonGovdeMetni))
        });
      }
      if (durum.fonksiyonDurum >= 400) {
        return Promise.resolve(yanitla({ message: 'gizli sunucu mesaji', hint: 'gizli ipucu' }, durum.fonksiyonDurum));
      }
      /* Sunucu davranışı taklidi: yeni üye İSTEK GÖVDESİNDEN türetilir. */
      const eklenecek = {
        rol: (govde && govde.rol) || 'yetkili',
        nitelik: (govde && govde.nitelik) || null,
        uzman_sinifi: (govde && govde.uzman_sinifi) || null,
        belge_bitis: (govde && govde.belge_bitis) || null
      };
      durum.ekipUyeleri = durum.ekipUyeleri.concat([{
        user_id: 'yeni-uye-1', rol: eklenecek.rol || 'yetkili',
        nitelik: eklenecek.nitelik || null, uzman_sinifi: eklenecek.uzman_sinifi || null,
        belge_bitis: eklenecek.belge_bitis || null, aktif: true
      }]);
      durum.ekipAtamalari = durum.ekipAtamalari.concat(
        ((govde && Array.isArray(govde.isyeri_ids)) ? govde.isyeri_ids : []).map(function (id) {
          return {
            user_id: 'yeni-uye-1', isyeri_id: id, erisim_izni: true,
            aktif_gorevlendirme: true, baslangic_tarihi: '2025-01-01', bitis_tarihi: '2035-12-31'
          };
        }));
      return Promise.resolve(yanitla(durum.fonksiyonGovde || {
        tamam: true,
        uye: { rol: eklenecek.rol || 'yetkili', nitelik: eklenecek.nitelik || null, isyeri_sayisi: 1 },
        /* FAZ-4.1b: geçici şifre verildiyse sunucu e-posta GÖNDERMEZ (davet=false). */
        davet: !(govde && govde.gecici_sifre)
      }, 200));
    }
    /* FAZ-4.1b: ilk girişte şifre yazma (PUT /auth/v1/user). */
    if (url.indexOf('/auth/v1/user') >= 0) {
      return Promise.resolve(yanitla({
        id: AUTH_UID, email: 'pilot@test.local',
        user_metadata: {}
      }, 200));
    }
    if (url.indexOf('/auth/v1/token?grant_type=refresh_token') >= 0) {
      return Promise.resolve(yanitla({
        access_token: TOKEN, refresh_token: REFRESH, expires_in: 3600,
        user: { id: AUTH_UID, email: 'pilot@test.local' }
      }, 200));
    }
    if (url.indexOf('/auth/v1/token?grant_type=password') >= 0) {
      return Promise.resolve(yanitla(durum.tokenGovde, 200));
    }
    if (url.indexOf('/auth/v1/logout') >= 0) { return Promise.resolve(yanitla({}, 204)); }
    if (url.indexOf('/rest/v1/isg_uyelik_isyeri') >= 0) {
      return Promise.resolve(yanitla(durum.ekipAtamalari, 200));
    }
    if (url.indexOf('/rest/v1/isg_uyelik') >= 0) {
      /* Ekip listesi sorgusu kendi OSGB'sine süzer (`osgb_id=eq.`); giriş
         akışındaki üyelik okuması `user_id=eq.` taşır. */
      if (url.indexOf('osgb_id=eq.') >= 0) {
        if (durum.ekipHataKodu) {
          return Promise.resolve(yanitla(
            { message: 'gizli sunucu mesaji', hint: 'gizli ipucu' }, durum.ekipHataKodu));
        }
        return Promise.resolve(yanitla(durum.ekipUyeleri, 200));
      }
      return Promise.resolve(yanitla(durum.uyelikSatirlari, 200));
    }
    if (url.indexOf('/rest/v1/isg_osgb') >= 0) { return Promise.resolve(yanitla(durum.osgbSatirlari, 200)); }
    if (url.indexOf('/rest/v1/isg_isyeri') >= 0) { return Promise.resolve(yanitla(durum.isyeriSatirlari, 200)); }
    if (url.indexOf('/rest/v1/isg_denetim_iz') >= 0) { return Promise.resolve(yanitla([], 201)); }
    return Promise.resolve(yanitla({ message: 'beklenmeyen uc' }, 404));
  };

  const kimlik = sec.kimlik === undefined ? PILOT_KIMLIK : sec.kimlik;
  ISG_SCRIPTLER.forEach((yol) => {
    pencere.eval(dosyaOku(yol));
    if (/bulut-kimlik\.js$/.test(yol)) {
      pencere.eval('window.ISG_KIMLIK = ' + JSON.stringify(kimlik) + ';');
    }
  });
  if (!pencere.document.getElementById('girisEposta')) { pencere.ISG.giris.baslat(); }
  return { pencere: pencere, ISG: pencere.ISG, gunluk: gunluk, durum: durum, doc: pencere.document };
}

function formuGonder(pencere, eposta, sifre) {
  const belge = pencere.document;
  belge.getElementById('girisEposta').value = eposta;
  belge.getElementById('girisSifre').value = sifre;
  belge.getElementById('girisForm').dispatchEvent(
    new pencere.Event('submit', { bubbles: true, cancelable: true }));
  return belge.getElementById('girisForm');
}

/* Pilot giriş (sistem yöneticisi) → oturum + ilk kapsam okuması. */
async function pilotGiris(kurulum) {
  formuGonder(kurulum.pencere, 'pilot@test.local', 'dogru-sifre');
  await bekle(240);
  return kurulum;
}

/* OSGB Müdürü oturumu: pilot yansıma kaydı + `girisSonrasi` (kapsam okuması
   ve işyeri eşitlemesi). */
async function mudurOturumu(kurulum) {
  kurulum.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: 'mudur-p41', eposta: 'mudur@test.local', adSoyad: 'Pilot Müdür',
    rol: 'osgbMuduru', osgbId: OSGB_UUID
  });
  const kayit = kurulum.ISG.depo.kullaniciEpostaBul('mudur@test.local');
  kurulum.ISG.yetki.oturumAc(kayit);
  kurulum.ISG.uygulama.girisSonrasi();
  await bekle(240);
  return kayit;
}

(async function main() {
  /* ================= S1: Edge Function saf doğrulama katmanı ============== */
  const dogrulama = await import(pathToFileURL(
    path.join(KOK, 'supabase/functions/ekip-uye-ekle/dogrulama.ts')).href);
  ok(typeof dogrulama.cagiranKapisi === 'function' &&
    typeof dogrulama.hedefOsgbBelirle === 'function' &&
    typeof dogrulama.uyeIstegiDogrula === 'function' &&
    typeof dogrulama.isyeriKapsamiDogrula === 'function' &&
    typeof dogrulama.corsOriginIzinli === 'function',
    'S1: dogrulama.ts Node tip-soyma ile yüklendi (aynı kaynak, kopya yok)');

  /* S1a) Çağıran kapısı: fail-closed. */
  const osgbAktif = [{
    user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: true
  }];
  const kapiMudur = dogrulama.cagiranKapisi(osgbAktif, AUTH_UID);
  ok(kapiMudur.izinli === true && kapiMudur.rol === 'osgbMuduru' && kapiMudur.osgbId === OSGB_UUID,
    'S1a: aktif osgbMuduru üyeliği kapıyı açar (kendi osgb_id)', JSON.stringify(kapiMudur));
  const kapiSistem = dogrulama.cagiranKapisi([{
    user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'sistemYoneticisi', aktif: true
  }], AUTH_UID);
  ok(kapiSistem.izinli === true && kapiSistem.rol === 'sistemYoneticisi',
    'S1a: aktif sistemYoneticisi kapıyı açar', JSON.stringify(kapiSistem));
  const kapiYetkili = dogrulama.cagiranKapisi([{
    user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'yetkili', aktif: true
  }], AUTH_UID);
  ok(kapiYetkili.izinli === false && kapiYetkili.kod === 'rol_yok',
    'S1a: yetkili rolü 403 (rol_yok) ile reddedilir', JSON.stringify(kapiYetkili));
  const kapiPasif = dogrulama.cagiranKapisi([{
    user_id: AUTH_UID, osgb_id: OSGB_UUID, rol: 'osgbMuduru', aktif: false
  }], AUTH_UID);
  ok(kapiPasif.izinli === false && kapiPasif.kod === 'rol_yok',
    'S1a: pasif üyelik kapıyı AÇMAZ (fail-closed)');
  const kapiBaskaKullanici = dogrulama.cagiranKapisi(osgbAktif, 'baska-uid');
  ok(kapiBaskaKullanici.izinli === false,
    'S1a: başka kullanıcının üyelik satırı kapıyı açmaz');
  const kapiBozukOsgb = dogrulama.cagiranKapisi([{
    user_id: AUTH_UID, osgb_id: 'uuid-degil', rol: 'osgbMuduru', aktif: true
  }], AUTH_UID);
  ok(kapiBozukOsgb.izinli === false && kapiBozukOsgb.kod === 'osgb_yok',
    'S1a: osgb_id geçersizse osgbMuduru reddedilir (osgb_yok)');

  /* S1b) Hedef OSGB: osgbMuduru için GÖVDEDEKİ DEĞER YOK SAYILIR. */
  const hedefMudur = dogrulama.hedefOsgbBelirle('osgbMuduru', OSGB_UUID, BASKA_OSGB);
  ok(hedefMudur.kod === '' && hedefMudur.osgbId === OSGB_UUID,
    'S1b: osgbMuduru başka OSGB gönderemez — hedef DAİMA kendi OSGB’si',
    JSON.stringify(hedefMudur));
  const hedefSistem = dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, BASKA_OSGB);
  ok(hedefSistem.kod === '' && hedefSistem.osgbId === BASKA_OSGB,
    'S1b: sistemYoneticisi hedef OSGB’yi gövdeden verir (uuid doğrulanır)');
  const hedefSistemYok = dogrulama.hedefOsgbBelirle('sistemYoneticisi', OSGB_UUID, 'yok');
  ok(hedefSistemYok.kod === 'osgb_yok' && hedefSistemYok.osgbId === '',
    'S1b: sistemYoneticisi geçersiz osgb_id gönderirse ret (osgb_yok)');
  const hedefYetkili = dogrulama.hedefOsgbBelirle('yetkili', OSGB_UUID, OSGB_UUID);
  ok(hedefYetkili.kod === 'rol_yok',
    'S1b: yetkili rolü hedef OSGB belirleyemez (rol_yok)');

  /* S1c) Eklenebilir roller: rol yükseltme reddedilir. */
  ok(dogrulama.rolIzinliMi('yonetici') && dogrulama.rolIzinliMi('yetkili') &&
    dogrulama.rolIzinliMi('goruntuleyici'),
    'S1c: yonetici/yetkili/goruntuleyici eklenebilir');
  ok(!dogrulama.rolIzinliMi('sistemYoneticisi') && !dogrulama.rolIzinliMi('osgbMuduru') &&
    !dogrulama.rolIzinliMi('') && !dogrulama.rolIzinliMi(null),
    'S1c: sistemYoneticisi / osgbMuduru / boş rol eklenemez (fail-closed)');

  /* S1d) İstek gövdesi: 02 şeması kısıtlarıyla birebir. */
  const uzmanSonuc = dogrulama.uyeIstegiDogrula({
    eposta: ' Uzman@Ornek.INVALID ', ad_soyad: 'Test Uzman',
    rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'A',
    isyeri_ids: [ISYERI_UUID]
  });
  ok(uzmanSonuc.gecerli === true && uzmanSonuc.istek.eposta === 'uzman@ornek.invalid' &&
    uzmanSonuc.istek.uzmanSinifi === 'A' && uzmanSonuc.istek.belgeBitis === null &&
    uzmanSonuc.istek.isyeriIds.length === 1,
    'S1d: geçerli İSG uzmanı paketi normalize edildi', JSON.stringify(uzmanSonuc));
  const hekimSonuc = dogrulama.uyeIstegiDogrula({
    eposta: 'hekim@ornek.invalid', ad_soyad: 'Test Hekim',
    rol: 'yetkili', nitelik: 'isyeriHekimi', belge_bitis: '2028-02-29',
    isyeri_ids: [ISYERI_UUID]
  });
  ok(hekimSonuc.gecerli === true && hekimSonuc.istek.belgeBitis === '2028-02-29' &&
    hekimSonuc.istek.uzmanSinifi === null,
    'S1d: işyeri hekimi + belge_bitis kabul edildi (artık yıl tarihi)');
  const dspSonuc = dogrulama.uyeIstegiDogrula({
    eposta: 'dsp@ornek.invalid', ad_soyad: 'Test DSP',
    rol: 'yetkili', nitelik: 'dsp', isyeri_ids: [ISYERI_UUID]
  });
  ok(dspSonuc.gecerli === true && dspSonuc.istek.belgeBitis === null,
    'S1d: DSP belgesiz (süresiz) kabul edildi');
  const yetkiliSonuc = dogrulama.uyeIstegiDogrula({
    eposta: 'ytk@ornek.invalid', ad_soyad: 'Isyeri Yetkilisi',
    rol: 'yonetici', nitelik: null, isyeri_ids: [ISYERI_UUID]
  });
  const goruntuleyiciSonuc = dogrulama.uyeIstegiDogrula({
    eposta: 'gor@ornek.invalid', ad_soyad: 'Goruntuleyici Kisi',
    rol: 'goruntuleyici', isyeri_ids: [ISYERI_UUID],
    baslangic_tarihi: '2026-01-01', bitis_tarihi: '2026-12-31'
  });
  ok(yetkiliSonuc.gecerli === true && yetkiliSonuc.istek.nitelik === null &&
    goruntuleyiciSonuc.gecerli === true &&
    goruntuleyiciSonuc.istek.baslangicTarihi === '2026-01-01' &&
    goruntuleyiciSonuc.istek.bitisTarihi === '2026-12-31',
    'S1d: işyeri yetkilisi (nitelik null) ve görüntüleyici + tarih aralığı kabul edildi');

  function redKodu(govde) {
    const s = dogrulama.uyeIstegiDogrula(govde);
    return s.gecerli ? '' : s.kod;
  }

  ok(redKodu({ eposta: 'gecersiz', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'A', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_eposta',
    'S1d: geçersiz e-posta reddedildi');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'A', rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'A', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_ad',
    'S1d: tek karakter ad reddedildi');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'sistemYoneticisi', isyeri_ids: [ISYERI_UUID] }) === 'rol_secilemez',
    'S1d: sistemYoneticisi rolü isteği reddedildi (rol_secilemez)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'osgbMuduru', isyeri_ids: [ISYERI_UUID] }) === 'rol_secilemez',
    'S1d: osgbMuduru rolü isteği reddedildi (rol_secilemez)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: null, isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_nitelik',
    'S1d: yetkili niteliksiz olamaz (gecersiz_nitelik)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'goruntuleyici', nitelik: 'dsp', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_nitelik',
    'S1d: görüntüleyici nitelik taşıyamaz');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: 'isgUzmani', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_sinif',
    'S1d: İSG uzmanı uzman sınıfı olmadan eklenemez (gecersiz_sinif)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'D', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_sinif',
    'S1d: uzman sınıfı yalnız A/B/C (gecersiz_sinif)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'A', belge_bitis: '2028-01-01', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_belge',
    'S1d: İSG uzmanına belge_bitis yazılamaz (gecersiz_belge)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: 'isyeriHekimi', uzman_sinifi: 'A', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_sinif',
    'S1d: hekime uzman_sinifi yazılamaz (gecersiz_sinif)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: 'dsp', belge_bitis: '2027-02-30', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_belge',
    'S1d: takvimde olmayan belge_bitis reddedildi (2027-02-30)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'yetkili', nitelik: 'dsp', belge_bitis: '31.12.2027', isyeri_ids: [ISYERI_UUID] }) === 'gecersiz_belge',
    'S1d: YYYY-AA-GG dışı belge_bitis reddedildi');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'goruntuleyici', isyeri_ids: [] }) === 'gecersiz_isyeri',
    'S1d: boş işyeri listesi reddedildi (gecersiz_isyeri)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'goruntuleyici', isyeri_ids: ['uuid-degil'] }) === 'gecersiz_isyeri',
    'S1d: uuid olmayan işyeri kimliği reddedildi');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'goruntuleyici', isyeri_ids: [ISYERI_UUID], baslangic_tarihi: '2026-12-31', bitis_tarihi: '2026-01-01' }) === 'gecersiz_tarih',
    'S1d: bitiş < başlangıç reddedildi (gecersiz_tarih)');
  ok(redKodu({ eposta: 'a@b.invalid', ad_soyad: 'Ad Soyad', rol: 'goruntuleyici', isyeri_ids: [ISYERI_UUID], baslangic_tarihi: '2026-13-01' }) === 'gecersiz_tarih',
    'S1d: geçersiz ay reddedildi (2026-13-01)');
  ok(redKodu(null) === 'gecersiz_istek' && redKodu('metin') === 'gecersiz_istek',
    'S1d: nesne olmayan gövde reddedildi');

  /* S1e) İşyeri kapsamı: tek bir yabancı/bulunamayan/pasif işyeri tüm isteği
     reddeder. */
  const isyeriSatirlari = [
    { id: ISYERI_UUID, osgb_id: OSGB_UUID, aktif: true },
    { id: YABANCI_UUID, osgb_id: BASKA_OSGB, aktif: true }
  ];
  const kapsamTamam = dogrulama.isyeriKapsamiDogrula([ISYERI_UUID], isyeriSatirlari, OSGB_UUID);
  ok(kapsamTamam.tamam === true, 'S1e: kendi OSGB işyeri kapsam denetiminden geçti');
  const kapsamYabanci = dogrulama.isyeriKapsamiDogrula([ISYERI_UUID, YABANCI_UUID], isyeriSatirlari, OSGB_UUID);
  ok(kapsamYabanci.tamam === false && kapsamYabanci.kod === 'kapsam_disi',
    'S1e: başka OSGB’nin işyeri listede varsa TÜM istek reddedilir (kapsam_disi)');
  const kapsamBulunamadi = dogrulama.isyeriKapsamiDogrula(
    ['44444444-4444-4444-8444-444444444444'], isyeriSatirlari, OSGB_UUID);
  ok(kapsamBulunamadi.tamam === false && kapsamBulunamadi.kod === 'kapsam_disi',
    'S1e: bulunamayan işyeri reddedildi (kapsam_disi)');
  const kapsamPasif = dogrulama.isyeriKapsamiDogrula(
    [ISYERI_UUID], [{ id: ISYERI_UUID, osgb_id: OSGB_UUID, aktif: false }], OSGB_UUID);
  ok(kapsamPasif.tamam === false && kapsamPasif.kod === 'kapsam_disi',
    'S1e: pasif işyeri reddedildi (kapsam_disi)');
  const kapsamBos = dogrulama.isyeriKapsamiDogrula([], isyeriSatirlari, OSGB_UUID);
  ok(kapsamBos.tamam === false, 'S1e: boş işyeri listesi ret');

  /* S1f) CORS: joker yok; yalnız üretim sitesi + localhost. */
  ok(dogrulama.corsOriginIzinli('https://isgtakipmerkezi.com.tr') === true &&
    dogrulama.corsOriginIzinli('http://localhost:8080') === true &&
    dogrulama.corsOriginIzinli('http://localhost') === true &&
    dogrulama.corsOriginIzinli('http://127.0.0.1:5500') === true,
    'S1f: üretim sitesi + yerel geliştirme origin’i izinli');
  ok(dogrulama.corsOriginIzinli('https://kotu.example') === false &&
    dogrulama.corsOriginIzinli('https://isgtakipmerkezi.com.tr.kotu.example') === false &&
    dogrulama.corsOriginIzinli('http://localhost.kotu.example') === false &&
    dogrulama.corsOriginIzinli('https://localhost') === false &&
    dogrulama.corsOriginIzinli('*') === false &&
    dogrulama.corsOriginIzinli('') === false,
    'S1f: yabancı origin / joker / boş origin reddedildi');
  const corsBaslik = dogrulama.corsBasliklari('https://isgtakipmerkezi.com.tr');
  const corsYabanci = dogrulama.corsBasliklari('https://kotu.example');
  ok(corsBaslik['Access-Control-Allow-Origin'] === 'https://isgtakipmerkezi.com.tr' &&
    !('Access-Control-Allow-Credentials' in corsBaslik) &&
    Object.keys(corsYabanci).length === 0,
    'S1f: izinli origin’e tam başlık, yabancıya BOŞ başlık (joker yok, çerez yok)',
    JSON.stringify(corsBaslik));

  /* S1g) Denetim izi: modul='ekip', tur='uye_ekle', PII/token yok. */
  const iz = dogrulama.denetimKaydi(AUTH_UID, uzmanSonuc.istek);
  ok(iz.modul === 'ekip' && iz.tur === 'uye_ekle' && iz.islem === 'ekip.uye_ekle' &&
    iz.kullanici_id === AUTH_UID && iz.isyeri_id === null,
    'S1g: denetim kaydı modul/tur/islem alanları doğru', JSON.stringify(iz));
  ok(JSON.stringify(iz).indexOf('uzman@ornek.invalid') < 0 &&
    JSON.stringify(iz).indexOf('Test Uzman') < 0 &&
    /^Ekip üyesi eklendi: rol=yetkili/.test(String(iz.ozet)) && String(iz.ozet).length <= 500,
    'S1g: denetim özeti ham PII (e-posta/ad) taşımıyor', String(iz.ozet));
  const meta = dogrulama.kullaniciMetaVerisi(uzmanSonuc.istek);
  ok(meta.ad_soyad === 'Test Uzman' && meta.gorev === 'İş güvenliği uzmanı' &&
    !('password' in meta) && !('sifre' in meta),
    'S1g: kullanıcı meta verisi parola içermiyor', JSON.stringify(meta));

  /* ---------- S1h) FAZ-4.1b: opsiyonel geçici şifre kuralları ---------- */
  const sifreYok = dogrulama.geciciSifreDogrula(undefined);
  const sifreBos = dogrulama.geciciSifreDogrula('   ');
  const sifreKisa = dogrulama.geciciSifreDogrula('kisa-sifr');
  const sifreUzun = dogrulama.geciciSifreDogrula('a'.repeat(73));
  const sifreBosluk = dogrulama.geciciSifreDogrula('Gecici Sifre 2026!');
  const sifreSayi = dogrulama.geciciSifreDogrula(123456789012);
  const sifreGecerli = dogrulama.geciciSifreDogrula(GECICI_SIFRE);
  ok(sifreYok.gecerli === true && sifreYok.sifre === null &&
    sifreBos.gecerli === true && sifreBos.sifre === null,
    'S1h: geçici şifre verilmemiş/boş → NULL (eski davet akışı korunur)');
  ok(sifreKisa.gecerli === false && sifreKisa.sifre === null &&
    sifreUzun.gecerli === false && sifreBosluk.gecerli === false &&
    sifreSayi.gecerli === false,
    'S1h: 9 karakter, 73 karakter, boşluklu veya dize olmayan şifre reddedildi (fail-closed)');
  ok(sifreGecerli.gecerli === true && sifreGecerli.sifre === GECICI_SIFRE &&
    dogrulama.GECICI_SIFRE_MIN === 10 && dogrulama.GECICI_SIFRE_MAKS === 72,
    'S1h: geçerli geçici şifre kabul edildi (10–72 karakter)', String(sifreGecerli.sifre.length));

  const sifreliGovde = {
    eposta: 'sifreli@ornek.invalid', ad_soyad: 'Sifreli Uye',
    rol: 'yonetici', nitelik: null, isyeri_ids: [ISYERI_UUID],
    gecici_sifre: GECICI_SIFRE
  };
  const sifreliSonuc = dogrulama.uyeIstegiDogrula(sifreliGovde);
  ok(sifreliSonuc.gecerli === true && sifreliSonuc.geciciSifre === GECICI_SIFRE &&
    JSON.stringify(sifreliSonuc.istek).indexOf(GECICI_SIFRE) < 0,
    'S1h: geçerli geçici şifre isteği kabul edildi; DEĞER `istek` nesnesine konmadı');
  const sifresizSonuc = dogrulama.uyeIstegiDogrula({
    eposta: 'davetli@ornek.invalid', ad_soyad: 'Davetli Uye',
    rol: 'goruntuleyici', isyeri_ids: [ISYERI_UUID], gecici_sifre: ''
  });
  ok(sifresizSonuc.gecerli === true && sifresizSonuc.geciciSifre === null,
    'S1h: boş `gecici_sifre` → davet akışı (geciciSifre null)');
  ok(redKodu(Object.assign({}, sifreliGovde, { gecici_sifre: 'kisa' })) === 'gecersiz_sifre',
    'S1h: kısa geçici şifre 400 (gecersiz_sifre)');
  ok(redKodu(Object.assign({}, sifreliGovde, { gecici_sifre: 'Gecici Sifre 2026!' })) === 'gecersiz_sifre',
    'S1h: boşluk içeren geçici şifre 400 (gecersiz_sifre)');
  ok(redKodu(Object.assign({}, sifreliGovde, { gecici_sifre: GECICI_SIFRE + 'x'.repeat(60) })) === 'gecersiz_sifre',
    'S1h: 72 karakterden uzun geçici şifre 400 (gecersiz_sifre)');
  ok(redKodu(Object.assign({}, sifreliGovde, { gecici_sifre: 123456789012 })) === 'gecersiz_sifre',
    'S1h: dize olmayan geçici şifre 400 (gecersiz_sifre)');

  /* S1h) Meta veri + denetim izi: şifre DEĞERİ hiçbir yere yazılmaz. */
  const metaSifreli = dogrulama.kullaniciMetaVerisi(sifreliSonuc.istek, true);
  ok(metaSifreli.sifre_degistir === true &&
    JSON.stringify(metaSifreli).indexOf(GECICI_SIFRE) < 0 &&
    !('password' in metaSifreli) && !('sifre' in metaSifreli),
    'S1h: geçici şifreli hesabın meta verisi `sifre_degistir=true` taşır, parola TAŞIMAZ',
    JSON.stringify(metaSifreli));
  const metaDavetli = dogrulama.kullaniciMetaVerisi(sifreliSonuc.istek, false);
  ok(!('sifre_degistir' in metaDavetli),
    'S1h: davet yolundaki meta veride `sifre_degistir` işareti YOK', JSON.stringify(metaDavetli));
  const izSifreli = dogrulama.denetimKaydi(AUTH_UID, sifreliSonuc.istek, true);
  ok(JSON.stringify(izSifreli).indexOf(GECICI_SIFRE) < 0 &&
    /geçici şifre/.test(String(izSifreli.ozet)) &&
    String(izSifreli.ozet).indexOf('sifreli@ornek.invalid') < 0,
    'S1h: denetim izi yalnız "geçici şifre" etiketi taşır; parola/PII YOK',
    String(izSifreli.ozet));
  const izDavetli = dogrulama.denetimKaydi(AUTH_UID, sifresizSonuc.istek, false);
  ok(!/geçici şifre/.test(String(izDavetli.ozet)),
    'S1h: davet yolundaki denetim özeti değişmedi', String(izDavetli.ozet));

  /* ================= K1-K6: istemci (jsdom + sahte uçlar) ================= */
  const a = await pilotGiris(pencereKur());
  ok(a.ISG.bulut.pilot.modu() === true && a.ISG.bulut.pilot.oturumVar() === true,
    'K1: pilot mod + oturum açık');
  const rolMudur = a.ISG.yetki.ROLLER.osgbMuduru;
  ok(rolMudur.ekipYonetir === true && rolMudur.isyeriYonetir === true &&
    rolMudur.yonetir === false && rolMudur.onaylar === false &&
    rolMudur.dogrudanYazar === false && rolMudur.saltOkunur === true,
    'K1: osgbMuduru yalnız dar `ekipYonetir` kazandı; yönetim/onay/yazma bayrakları DEĞİŞMEDİ',
    JSON.stringify(rolMudur));

  const mudurKayit = await mudurOturumu(a);
  ok(!!mudurKayit && a.ISG.yetki.ekipKapisi() === true,
    'K1: pilot modda OSGB Müdürü için dar ekip kapısı açık');
  ok(a.ISG.yetki.saglikGoruntule() === false && a.ISG.yetki.saglikIzin('ekle') === false &&
    a.ISG.yetki.saglikIzin('disaAktar') === false && a.ISG.yetki.saglikIzin('sil') === false,
    'K1: K-03=A korunuyor — sağlık okuma/yazma/silme/dışa aktarma kapalı');
  const mudurIsyeri = (a.ISG.yetki.gorunum().isyerleri || [])[0];
  ok(!!mudurIsyeri && mudurIsyeri.bulutUuid === ISYERI_UUID &&
    String(mudurIsyeri.kurumId).toLowerCase() === OSGB_UUID,
    'K1: pilot işyeri eşitlemesi yerel kayda bulutUuid + kurumId yazdı',
    JSON.stringify(mudurIsyeri));

  /* K2: menü + #ekip dar kapısı + #sistem kapalı. */
  const menuEkip = a.doc.querySelector('.menu-oge[data-sayfa="ekip"]');
  const menuSistem = a.doc.querySelector('.menu-oge[data-sayfa="sistem"]');
  ok(!!menuEkip && menuEkip.hidden === false && !!menuSistem && menuSistem.hidden === true,
    'K2: menüde Ekip açık, Sistem gizli');
  a.pencere.location.hash = '#ekip';
  a.ISG.uygulama.ciz();
  await bekle(240);
  const ekipHtml = String((a.doc.getElementById('gorunum') || {}).innerHTML || '');
  ok(ekipHtml.indexOf('Erişim yok') < 0 && /OSGB ekibi/.test(ekipHtml) &&
    !!a.doc.querySelector('[data-islem="ekip-uye-ekle"]') &&
    !a.doc.querySelector('[data-islem="kullanici-yeni"]') &&
    !a.doc.querySelector('[data-islem="kullanici-sifre"]') &&
    ekipHtml.indexOf('mudur@test.local') < 0,
    'K2: #ekip dar kapıdan açıldı (Üye Ekle), yerel kullanıcı listesi/parola düğmesi yok',
    ekipHtml.slice(0, 200));
  const ekipListeIstekleri = uclari(a.gunluk, '/rest/v1/isg_uyelik?select=user_id,rol,nitelik')
    .filter((k) => k.url.indexOf('osgb_id=eq.' + OSGB_UUID) >= 0);
  const ekipListeUrl = ekipListeIstekleri[0] ? ekipListeIstekleri[0].url : '';
  ok(ekipListeIstekleri.length >= 1 &&
    ekipListeIstekleri[0].basliklar.Authorization === 'Bearer ' + TOKEN &&
    /* Aktif süzgeci KALDIRILDI: pasif üye listeden düşmez, "Pasif" rozetiyle
       görünür; sıralama aktifler önce olacak şekilde sunucudan istenir. */
    ekipListeUrl.indexOf('aktif=eq.true') < 0 &&
    ekipListeUrl.indexOf('order=aktif.desc,rol.asc') >= 0 &&
    ekipListeUrl.indexOf('select=user_id,rol,nitelik,uzman_sinifi,belge_bitis,aktif') >= 0,
    'K2: ekip listesi kendi OSGB’sine süzülüp Bearer token ile okundu (pasifler dahil)',
    ekipListeUrl);
  ok(Array.isArray(a.ISG.ui.pilotEkip) && a.ISG.ui.pilotEkip.length === 1 &&
    a.ISG.ui.pilotEkip[0].rol === 'osgbMuduru' && a.ISG.ui.pilotEkip[0].isyeriSayisi === 1 &&
    a.ISG.ui.pilotEkip[0].aktif === true &&
    a.ISG.ui.pilotEkip[0].gorevlendirmeSayisi === 1 &&
    Array.isArray(a.ISG.ui.pilotEkip[0].isyerleri) &&
    a.ISG.ui.pilotEkip[0].isyerleri.length === 1 &&
    a.ISG.ui.pilotEkip[0].isyerleri[0] === 'Pilot İşyeri',
    'K2: ekip listesi PII’siz özet döndü (rol + durum + işyeri/görevlendirme sayısı + işyeri adı)',
    JSON.stringify(a.ISG.ui.pilotEkip));
  ok(JSON.stringify(a.ISG.ui.pilotEkip).indexOf(AUTH_UID) < 0 &&
    JSON.stringify(a.ISG.ui.pilotEkip).indexOf('@') < 0,
    'K2: ekip listesi user_id/e-posta TAŞIMIYOR');
  ok(ekipHtml.indexOf(AUTH_UID) < 0 && ekipHtml.indexOf(OSGB_UUID) < 0,
    'K2: #ekip HTML’ine kullanıcı/OSGB uuid’si basılmadı');
  a.pencere.location.hash = '#sistem';
  a.ISG.uygulama.ciz();
  ok(/Erişim yok/.test(String((a.doc.getElementById('gorunum') || {}).innerHTML || '')),
    'K2: #sistem OSGB Müdürüne kapalı kaldı');

  /* K3: "Üye Ekle" diyaloğu — işyeri kutuları ve dinamik alanlar. */
  const veriKutu = a.ISG.depo.al();
  veriKutu.isyerleri.push({
    id: 'iy-yabanci-p41', ad: 'Baska OSGB Isyeri', kurumId: BASKA_OSGB,
    tehlikeSinifi: 'az', bulutUuid: YABANCI_UUID
  });
  veriKutu.isyerleri.push({
    id: 'iy-esitlenmemis-p41', ad: 'Esitlenmemis Isyeri', kurumId: OSGB_UUID,
    tehlikeSinifi: 'az'
  });
  a.ISG.depo.kaydet();
  a.pencere.location.hash = '#ekip';
  a.ISG.uygulama.ciz();
  await bekle(120);
  a.doc.querySelector('[data-islem="ekip-uye-ekle"]').click();
  await bekle(120);
  const uyeForm = a.doc.getElementById('uyeEkleForm');
  ok(a.doc.getElementById('uyeEkleDiyalog').open === true && !!uyeForm,
    'K3: "Üye Ekle" diyaloğu açıldı');
  const isyeriKutulari = Array.prototype.slice.call(
    a.doc.querySelectorAll('#uyeEkleIsyerleri .uye-ekle-isyeri'));
  ok(isyeriKutulari.length === 1 && isyeriKutulari[0].value === ISYERI_UUID,
    'K3: yalnız kendi OSGB’sinin eşitlenmiş işyeri seçilebiliyor (uuid değeri)',
    isyeriKutulari.map((k) => k.value).join(','));
  ok(uyeForm.elements.rol.value === 'isyeriYetkilisi' &&
    a.doc.getElementById('uyeEkleSinifAlani').hidden === true &&
    a.doc.getElementById('uyeEkleBelgeAlani').hidden === true &&
    uyeForm.elements.uzmanSinifi.disabled === true &&
    uyeForm.elements.belgeBitis.disabled === true,
    'K3: varsayılan tipte (İşyeri Yetkilisi) dinamik alanlar kapalı ve pasif');
  uyeForm.elements.rol.value = 'isgUzmani';
  uyeForm.elements.rol.dispatchEvent(new a.pencere.Event('change', { bubbles: true }));
  ok(a.doc.getElementById('uyeEkleSinifAlani').hidden === false &&
    a.doc.getElementById('uyeEkleBelgeAlani').hidden === true &&
    uyeForm.elements.uzmanSinifi.disabled === false &&
    uyeForm.elements.belgeBitis.disabled === true,
    'K3: İSG Uzmanı seçilince uzman sınıfı alanı açıldı, belge alanı kapalı');
  uyeForm.elements.rol.value = 'isyeriHekimi';
  uyeForm.elements.rol.dispatchEvent(new a.pencere.Event('change', { bubbles: true }));
  ok(a.doc.getElementById('uyeEkleSinifAlani').hidden === true &&
    a.doc.getElementById('uyeEkleBelgeAlani').hidden === false &&
    uyeForm.elements.uzmanSinifi.disabled === true &&
    uyeForm.elements.belgeBitis.disabled === false,
    'K3: İşyeri Hekimi seçilince belge bitişi alanı açıldı, sınıf kapalı');
  /* FAZ-4.1b: formda TEK ve OPSİYONEL geçici şifre alanı vardır; parola
     üretilmez, `required` değildir ve tarayıcı parola yöneticisiyle uyumlu
     `autocomplete="new-password"` taşır. */
  const sifreAlanlari = uyeForm.querySelectorAll('input[type="password"]');
  const sifreAlani = uyeForm.elements.geciciSifre;
  ok(sifreAlanlari.length === 1 && !!sifreAlani &&
    sifreAlani.type === 'password' &&
    sifreAlani.getAttribute('autocomplete') === 'new-password' &&
    sifreAlani.required === false &&
    sifreAlani.getAttribute('minlength') === '10' &&
    (sifreAlani.getAttribute('aria-describedby') || '').indexOf('uyeEkleGeciciSifreIpucu') >= 0 &&
    !!a.doc.getElementById('uyeEkleGeciciSifreIpucu'),
    'K3: formda tek OPSİYONEL geçici şifre alanı var (type=password, autocomplete=new-password, minlength=10, ipucu bağlı)',
    sifreAlanlari.length + ' alan');

  /* K4: geçersiz gönderim istek ATMAZ; geçerli gönderim Edge Function’a gider. */
  const fonksiyonOnce = a.durum.fonksiyonIstekleri.length;
  uyeForm.elements.eposta.value = 'gecersiz';
  uyeForm.elements.adSoyad.value = 'Test Uzman';
  uyeForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(60);
  ok(a.durum.fonksiyonIstekleri.length === fonksiyonOnce &&
    a.doc.getElementById('uyeEkleUyari').hidden === false &&
    /e-posta/i.test(a.doc.getElementById('uyeEkleUyari').textContent) &&
    a.doc.getElementById('uyeEkleDiyalog').open === true,
    'K4: geçersiz e-posta istemcide reddedildi, istek atılmadı',
    a.doc.getElementById('uyeEkleUyari').textContent);

  uyeForm.elements.rol.value = 'isgUzmani';
  uyeForm.elements.rol.dispatchEvent(new a.pencere.Event('change', { bubbles: true }));
  uyeForm.elements.eposta.value = ' Yeni.Uzman@Ornek.INVALID ';
  uyeForm.elements.adSoyad.value = 'Yeni Uzman';
  uyeForm.elements.uzmanSinifi.value = '';
  isyeriKutulari[0].checked = true;
  const fonksiyonOnce2 = a.durum.fonksiyonIstekleri.length;
  uyeForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(60);
  ok(a.durum.fonksiyonIstekleri.length === fonksiyonOnce2 &&
    /uzman sınıfı/i.test(a.doc.getElementById('uyeEkleUyari').textContent),
    'K4: uzman sınıfı seçilmeden gönderim engellendi',
    a.doc.getElementById('uyeEkleUyari').textContent);

  uyeForm.elements.uzmanSinifi.value = 'A';
  uyeForm.elements.baslangicTarihi.value = '2026-02-01';
  uyeForm.elements.bitisTarihi.value = '2027-02-01';
  const bildirimOnce = String((a.doc.getElementById('bildirimler') || {}).innerHTML || '');
  uyeForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(300);
  const fonksiyonIstegi = a.durum.fonksiyonIstekleri[a.durum.fonksiyonIstekleri.length - 1];
  ok(a.durum.fonksiyonIstekleri.length === fonksiyonOnce2 + 1 &&
    fonksiyonIstegi.url === 'https://pilot-test.supabase.co/functions/v1/ekip-uye-ekle' &&
    fonksiyonIstegi.basliklar.Authorization === 'Bearer ' + TOKEN &&
    fonksiyonIstegi.basliklar.apikey === ANON_JWT &&
    fonksiyonIstegi.basliklar['Content-Type'] === 'application/json',
    'K4: istek pilot projedeki sabit Edge Function yoluna Bearer + apikey ile gitti',
    fonksiyonIstegi && fonksiyonIstegi.url + ' / ' + JSON.stringify(fonksiyonIstegi.basliklar));
  const govde4 = fonksiyonIstegi ? fonksiyonIstegi.govde : {};
  ok(govde4.eposta === 'yeni.uzman@ornek.invalid' && govde4.ad_soyad === 'Yeni Uzman' &&
    govde4.rol === 'yetkili' && govde4.nitelik === 'isgUzmani' &&
    govde4.uzman_sinifi === 'A' && govde4.belge_bitis === null &&
    Array.isArray(govde4.isyeri_ids) && govde4.isyeri_ids.length === 1 &&
    govde4.isyeri_ids[0] === ISYERI_UUID &&
    govde4.baslangic_tarihi === '2026-02-01' && govde4.bitis_tarihi === '2027-02-01',
    'K4: gövde 02 şemasına uygun (rol/nitelik/sınıf/tarih/işyeri_ids)',
    JSON.stringify(govde4));
  ok(govde4.osgb_id === OSGB_UUID,
    'K4: osgb_id oturumdaki OSGB kimliğinden geldi (çağırandan değil)', String(govde4.osgb_id));
  ok(a.doc.getElementById('uyeEkleDiyalog').open === false,
    'K4: başarılı eklemeden sonra diyalog kapandı');
  ok(/Üye eklendi/.test(String((a.doc.getElementById('bildirimler') || {}).innerHTML || '')) &&
    String((a.doc.getElementById('bildirimler') || {}).innerHTML || '') !== bildirimOnce,
    'K4: açıklayıcı başarı bildirimi gösterildi');
  await bekle(160);
  ok(Array.isArray(a.ISG.ui.pilotEkip) && a.ISG.ui.pilotEkip.length === 2 &&
    a.ISG.ui.pilotEkip.some((uye) => uye.rol === 'yetkili' && uye.nitelik === 'isgUzmani'),
    'K4: ekip listesi buluttan yenilendi (yeni üye göründü)',
    JSON.stringify(a.ISG.ui.pilotEkip));

  /* K5: sunucu 403 → sabit/güvenli mesaj; sunucu gövdesi ekrana taşınmaz. */
  a.durum.fonksiyonDurum = 403;
  a.doc.querySelector('[data-islem="ekip-uye-ekle"]').click();
  await bekle(100);
  uyeForm.elements.eposta.value = 'baska.mudur@ornek.invalid';
  uyeForm.elements.adSoyad.value = 'Baska Mudur';
  uyeForm.elements.rol.value = 'isyeriYetkilisi';
  uyeForm.elements.rol.dispatchEvent(new a.pencere.Event('change', { bubbles: true }));
  a.doc.querySelector('#uyeEkleIsyerleri .uye-ekle-isyeri').checked = true;
  uyeForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(200);
  const uyariKutu = a.doc.getElementById('uyeEkleUyari');
  ok(uyariKutu.hidden === false && uyariKutu.textContent.length > 0 &&
    uyariKutu.textContent.indexOf('gizli sunucu mesaji') < 0 &&
    uyariKutu.textContent.indexOf('gizli ipucu') < 0 &&
    a.doc.getElementById('uyeEkleDiyalog').open === true,
    'K5: 403 ret sabit mesajla gösterildi; sunucu message/hint TAŞINMADI',
    uyariKutu.textContent);
  a.durum.fonksiyonDurum = 200;

  /* K6: istemciden rol yükseltme / OSGB değiştirme denemesi. */
  const once6 = a.durum.fonksiyonIstekleri.length;
  const yukseltmeHatasi = await hataYakala(() => a.ISG.bulut.pilot.ekipUyeEkle({
    eposta: 'yukselt@ornek.invalid', ad_soyad: 'Yukseltme Denemesi',
    rol: 'sistemYoneticisi', isyeri_ids: [ISYERI_UUID]
  }));
  ok(!!yukseltmeHatasi && yukseltmeHatasi.tur === 'ekip_gecersiz' &&
    a.durum.fonksiyonIstekleri.length === once6,
    'K6: sistemYoneticisi rolü istemcide reddedildi, istek ATILMADI',
    yukseltmeHatasi && yukseltmeHatasi.tur);
  const baskaOsgbHatasi = await hataYakala(() => a.ISG.bulut.pilot.ekipUyeEkle({
    eposta: 'baska@ornek.invalid', ad_soyad: 'Baska OSGB Denemesi',
    rol: 'goruntuleyici', isyeri_ids: [YABANCI_UUID], osgb_id: BASKA_OSGB
  }));
  const sonIstek6 = a.durum.fonksiyonIstekleri[a.durum.fonksiyonIstekleri.length - 1];
  ok(baskaOsgbHatasi === null && a.durum.fonksiyonIstekleri.length === once6 + 1 &&
    sonIstek6.govde.osgb_id === OSGB_UUID && sonIstek6.govde.osgb_id !== BASKA_OSGB &&
    sonIstek6.govde.isyeri_ids[0] === YABANCI_UUID,
    'K6: gövdeye yazılan osgb_id YOK SAYILDI (oturumdaki OSGB kullanıldı); yabancı işyeri sunucuda reddedilecek',
    JSON.stringify(sonIstek6.govde));

  /* K8: FAZ-4.1b — geçici şifreyle ekleme: kısa şifre istemcide reddedilir,
     geçerli şifre gövdede gider, başarıda alan temizlenir ve şifre hiçbir
     yere (bildirim/DOM/localStorage) yazılmaz. */
  a.doc.querySelector('[data-islem="ekip-uye-ekle"]').click();
  await bekle(140);
  uyeForm.elements.eposta.value = 'gecici.uye@ornek.invalid';
  uyeForm.elements.adSoyad.value = 'Gecici Sifreli Uye';
  uyeForm.elements.rol.value = 'isyeriYetkilisi';
  uyeForm.elements.rol.dispatchEvent(new a.pencere.Event('change', { bubbles: true }));
  a.doc.querySelector('#uyeEkleIsyerleri .uye-ekle-isyeri').checked = true;
  uyeForm.elements.geciciSifre.value = 'kisa-sifr';
  const fonksiyonOnce8 = a.durum.fonksiyonIstekleri.length;
  uyeForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(80);
  ok(a.durum.fonksiyonIstekleri.length === fonksiyonOnce8 &&
    a.doc.getElementById('uyeEkleUyari').hidden === false &&
    /Geçici şifre/.test(a.doc.getElementById('uyeEkleUyari').textContent) &&
    uyeForm.elements.geciciSifre.getAttribute('aria-invalid') === 'true' &&
    a.doc.getElementById('uyeEkleDiyalog').open === true,
    'K8: 10 karakterden kısa geçici şifre istemcide reddedildi, istek ATILMADI',
    a.doc.getElementById('uyeEkleUyari').textContent);

  uyeForm.elements.geciciSifre.value = GECICI_SIFRE;
  uyeForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(320);
  const istek8 = a.durum.fonksiyonIstekleri[a.durum.fonksiyonIstekleri.length - 1];
  ok(a.durum.fonksiyonIstekleri.length === fonksiyonOnce8 + 1 &&
    istek8.govde.gecici_sifre === GECICI_SIFRE &&
    istek8.basliklar.Authorization === 'Bearer ' + TOKEN,
    'K8: geçerli geçici şifre gövdede sunucuya iletildi (Bearer ile)',
    istek8 && JSON.stringify({ eposta: istek8.govde.eposta, gecici: istek8.govde.gecici_sifre ? 'var' : 'yok' }));
  ok(uyeForm.elements.geciciSifre.value === '' &&
    a.doc.getElementById('uyeEkleDiyalog').open === false,
    'K8: başarılı eklemeden sonra şifre alanı HEMEN temizlendi, diyalog kapandı');
  const bildirimKutulari8 = Array.prototype.slice.call(a.doc.querySelectorAll('#bildirimler .bildirim'));
  const sonBildirim8 = bildirimKutulari8.length
    ? String(bildirimKutulari8[bildirimKutulari8.length - 1].textContent || '') : '';
  ok(/Geçici şifre tanımlandı/.test(sonBildirim8) &&
    sonBildirim8.indexOf(GECICI_SIFRE) < 0 &&
    sonBildirim8.indexOf('e-posta ile gönderildi') < 0,
    'K8: bildirim şifreyi DEĞİL yalnız "geçici şifre tanımlandı" durumunu yazıyor',
    sonBildirim8.slice(0, 200));
  ok(JSON.stringify(a.pencere.localStorage).indexOf(GECICI_SIFRE) < 0 &&
    String(a.doc.body.innerHTML).indexOf(GECICI_SIFRE) < 0,
    'K8: geçici şifre localStorage’a ve DOM’a yazılmadı');

  /* K9: geçici şifre boş → eski davet akışı aynen korunur (gövdede null,
     bildirim "e-posta ile gönderildi"). */
  a.doc.querySelector('[data-islem="ekip-uye-ekle"]').click();
  await bekle(140);
  uyeForm.elements.eposta.value = 'davetli.uye@ornek.invalid';
  uyeForm.elements.adSoyad.value = 'Davetli Uye';
  uyeForm.elements.rol.value = 'goruntuleyici';
  uyeForm.elements.rol.dispatchEvent(new a.pencere.Event('change', { bubbles: true }));
  a.doc.querySelector('#uyeEkleIsyerleri .uye-ekle-isyeri').checked = true;
  uyeForm.elements.geciciSifre.value = '   ';
  const fonksiyonOnce9 = a.durum.fonksiyonIstekleri.length;
  uyeForm.dispatchEvent(new a.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(320);
  const istek9 = a.durum.fonksiyonIstekleri[a.durum.fonksiyonIstekleri.length - 1];
  const bildirimKutulari9 = Array.prototype.slice.call(a.doc.querySelectorAll('#bildirimler .bildirim'));
  const sonBildirim9 = bildirimKutulari9.length
    ? String(bildirimKutulari9[bildirimKutulari9.length - 1].textContent || '') : '';
  ok(a.durum.fonksiyonIstekleri.length === fonksiyonOnce9 + 1 &&
    istek9.govde.gecici_sifre === null &&
    /e-posta ile gönderildi/.test(sonBildirim9) &&
    !/Geçici şifre tanımlandı/.test(sonBildirim9),
    'K9: boş/boşluk geçici şifre → davet akışı korundu (gecici_sifre: null, e-posta bildirimi)',
    istek9 && JSON.stringify({ gecici_sifre: istek9.govde.gecici_sifre }));

  /* K2b: pilot dışı (eski proje) modda dar kapı KAPALI kalır. */
  const b = pencereKur({ kimlik: ESKI_PROJE_KIMLIGI });
  b.ISG.depo.pilotKullaniciKaydet({
    pilotUserId: 'mudur-eski', eposta: 'mudur.eski@test.local',
    adSoyad: 'Eski Müdür', rol: 'osgbMuduru', osgbId: OSGB_UUID
  });
  b.ISG.yetki.oturumAc(b.ISG.depo.kullaniciEpostaBul('mudur.eski@test.local'));
  b.ISG.uygulama.girisSonrasi();
  await bekle(160);
  b.pencere.location.hash = '#ekip';
  b.ISG.uygulama.ciz();
  await bekle(160);
  const eskiHtml = String((b.doc.getElementById('gorunum') || {}).innerHTML || '');
  ok(b.ISG.bulut.pilot.modu() === false && b.ISG.yetki.ekipKapisi() === false &&
    /Erişim yok/.test(eskiHtml) &&
    !b.doc.querySelector('[data-islem="ekip-uye-ekle"]'),
    'K2b: pilot dışı modda #ekip OSGB Müdürüne kapalı (eski davranış korunur)',
    eskiHtml.slice(0, 120));
  const eskiHata = await hataYakala(() => b.ISG.bulut.pilot.ekipUyeEkle({
    eposta: 'eski@ornek.invalid', ad_soyad: 'Eski Deneme',
    rol: 'goruntuleyici', isyeri_ids: [ISYERI_UUID]
  }));
  ok(!!eskiHata && eskiHata.tur === 'pilot_yok' &&
    uclari(b.gunluk, '/functions/v1/').length === 0,
    'K2b: pilot dışı modda ekipUyeEkle istek ATMAZ (pilot_yok)',
    eskiHata && eskiHata.tur);

  /* K10: FAZ-4.1b — geçici şifreyle açılan hesabın İLK GİRİŞİ.
     `user_metadata.sifre_degistir === true` ise oturum AÇILMADAN yeni şifre
     ekranı gelir; şifre PUT /auth/v1/user ile yazılır ve işaret `false`
     yapılır. Şifre DOM’a/localStorage’a yazılmaz. */
  const c = pencereKur();
  c.durum.tokenGovde.user.user_metadata = {
    ad_soyad: 'Gecici Kullanici', gorev: 'İş güvenliği uzmanı', sifre_degistir: true
  };
  formuGonder(c.pencere, 'gecici@test.local', GECICI_SIFRE);
  await bekle(260);
  const ilkForm = c.doc.getElementById('ilkSifreForm');
  ok(!!ilkForm && ilkForm.hidden === false &&
    c.doc.getElementById('girisForm').hidden === true &&
    c.doc.querySelector('.giris-sekmeler').hidden === true &&
    c.ISG.giris.pilotIlkSifreAcik() === true &&
    /İlk giriş: lütfen yeni şifrenizi belirleyin/.test(ilkForm.textContent),
    'K10: geçici şifreli hesapta ilk giriş şifre belirleme ekranı açıldı (giriş formu ve sekmeler gizli)');
  ok(!c.ISG.yetki.oturum() &&
    uclari(c.gunluk, '/rest/v1/').filter((k) => k.url.indexOf('/rest/v1/isg_uyelik') < 0).length === 0,
    'K10: şifre belirlenmeden uygulama oturumu AÇILMADI (üyelik okuması dışında veri isteği yok)');
  const ilkSifreAlani = c.doc.getElementById('ilkSifre');
  ok(!!ilkSifreAlani && ilkSifreAlani.type === 'password' &&
    ilkSifreAlani.getAttribute('autocomplete') === 'new-password' &&
    c.doc.getElementById('ilkSifreTekrar').getAttribute('autocomplete') === 'new-password',
    'K10: yeni şifre alanları type=password + autocomplete=new-password');

  /* Kısa şifre / uyuşmayan tekrar istemcide reddedilir (istek yok). */
  ilkSifreAlani.value = 'kisa';
  c.doc.getElementById('ilkSifreTekrar').value = 'kisa';
  ilkForm.dispatchEvent(new c.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(60);
  ok(uclari(c.gunluk, '/auth/v1/user').length === 0 &&
    c.doc.getElementById('ilkSifreUyari').hidden === false &&
    /en az/i.test(c.doc.getElementById('ilkSifreUyari').textContent),
    'K10: kısa yeni şifre istemcide reddedildi, PUT atılmadı',
    c.doc.getElementById('ilkSifreUyari').textContent);
  ilkSifreAlani.value = YENI_SIFRE;
  c.doc.getElementById('ilkSifreTekrar').value = 'Baska-Sifre-2026!';
  ilkForm.dispatchEvent(new c.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(60);
  ok(uclari(c.gunluk, '/auth/v1/user').length === 0 &&
    /uyuşmuyor/i.test(c.doc.getElementById('ilkSifreUyari').textContent),
    'K10: uyuşmayan şifre tekrarı istemcide reddedildi');

  c.doc.getElementById('ilkSifreTekrar').value = YENI_SIFRE;
  ilkForm.dispatchEvent(new c.pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(260);
  const putIstek = uclari(c.gunluk, '/auth/v1/user')[0];
  ok(!!putIstek && putIstek.yontem === 'PUT' &&
    putIstek.basliklar.Authorization === 'Bearer ' + TOKEN &&
    putIstek.url === 'https://pilot-test.supabase.co/auth/v1/user' &&
    putIstek.govde.password === YENI_SIFRE &&
    !!putIstek.govde.data && putIstek.govde.data.sifre_degistir === false,
    'K10: yeni şifre PUT /auth/v1/user ile yazıldı ve `sifre_degistir:false` işaretlendi',
    putIstek && JSON.stringify({ yontem: putIstek.yontem, data: putIstek.govde.data, sifre: putIstek.govde.password ? 'var' : 'yok' }));
  ok(ilkForm.hidden === true && c.ISG.giris.pilotIlkSifreAcik() === false &&
    !!c.ISG.yetki.oturum() && c.doc.getElementById('girisForm').hidden === false,
    'K10: şifre güncellendikten sonra adım kapandı ve oturum açıldı');
  ok(ilkForm.textContent.indexOf(YENI_SIFRE) < 0 &&
    JSON.stringify(c.pencere.localStorage).indexOf(YENI_SIFRE) < 0 &&
    JSON.stringify(c.pencere.localStorage).indexOf(GECICI_SIFRE) < 0,
    'K10: yeni şifre ve geçici şifre DOM’da/localStorage’da kalmadı');

  /* ================= K7: kaynak taraması ================================== */
  /* Yorumlar ayıklanır: tarama GERÇEK KOD üzerinde yapılır (yorumda
     "service_role yazılmaz" gibi uyarı metinleri yanlış pozitif üretmesin). */
  function yorumsuz(metin) {
    return String(metin)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  }
  const bulutKaynak = dosyaOku('assets/js/bulut.js');
  const uygulamaKaynak = dosyaOku('assets/js/uygulama.js');
  const yetkiKaynak = dosyaOku('assets/js/yetki.js');
  const sayfalarKaynak = dosyaOku('assets/js/sayfalar-rapor.js');
  const musteriKod = yorumsuz([bulutKaynak, uygulamaKaynak, yetkiKaynak, sayfalarKaynak].join('\n'));
  ok(!/service_role|SERVICE_ROLE/i.test(musteriKod),
    'K7: istemci KODUNDA service_role anahtarı YOK');
  ok((musteriKod.match(/sb_secret_/g) || []).length === 1 &&
    /var PILOT_GIZLI_ONEK = \/\^sb_secret_\/i;/.test(musteriKod),
    'K7: sb_secret_ yalnız REDDETME deseninde geçiyor (gömülü gizli anahtar yok)');
  ok(!/functions\/v1/i.test(yorumsuz(yetkiKaynak)) &&
    !/functions\/v1/i.test(yorumsuz(sayfalarKaynak)) &&
    !/functions\/v1/i.test(yorumsuz(uygulamaKaynak)),
    'K7: Edge Function adresi yalnız bulut.js içindeki sabit yolda');
  const ekipBlok = (uygulamaKaynak.match(
    /FAZ-4\.1: OSGB ekip üyesi ekleme[\s\S]*?\/\* ---------- Bulut eşitleme arayüzü/) || [''])[0];
  /* FAZ-4.1b: blok artık OPSİYONEL `gecici_sifre` alanını taşıyabilir; ancak
     parola ÜRETMEZ (rastgele/crypto yok) ve `sifre:` adlı bir form alanı
     oluşturmaz. `gecici_sifre:` (önekli) bu desenle eşleşmez. */
  ok(ekipBlok.length > 0 && !/Math\.random|crypto\.|getRandomValues/.test(ekipBlok) &&
    !/(^|[^_a-zA-Z0-9])sifre\s*:/.test(ekipBlok) &&
    !/service_role/i.test(ekipBlok),
    'K7: yeni istemci bloğu parola/rastgele değer ÜRETMİYOR (gecici şifre yalnız taşınır)',
    String(ekipBlok.length));
  ok(/function pilotEkipUyeEkle/.test(bulutKaynak) &&
    /var PILOT_EKIP_YOLU = '\/functions\/v1\/ekip-uye-ekle';/.test(bulutKaynak) &&
    /Authorization: 'Bearer ' \+ token/.test(bulutKaynak) &&
    /ekipUyeEkle: pilotEkipUyeEkle/.test(bulutKaynak) &&
    /ekipListele: pilotEkipListele/.test(bulutKaynak),
    'K7: bulut.js pilot API’si ekipUyeEkle/ekipListele yüzeyini açtı');
  ok(!/Access-Control-Allow-Origin':\s*'\*'/.test(dosyaOku('supabase/functions/ekip-uye-ekle/dogrulama.ts')) &&
    !/'Access-Control-Allow-Origin':\s*"\*"/.test(dosyaOku('supabase/functions/ekip-uye-ekle/dogrulama.ts')),
    'K7: Edge Function CORS’unda joker origin YOK');

  const indexTs = dosyaOku('supabase/functions/ekip-uye-ekle/index.ts');
  const dogrulamaTs = dosyaOku('supabase/functions/ekip-uye-ekle/dogrulama.ts');
  ok(indexTs.indexOf("from './dogrulama.ts'") > 0 &&
    indexTs.indexOf('Deno.env.get(\'SUPABASE_SERVICE_ROLE_KEY\')') > 0 &&
    indexTs.indexOf('Deno.env.get(\'SUPABASE_ANON_KEY\')') < 0,
    'K7: Edge Function saf kuralları dogrulama.ts’ten alır; gizli anahtar yalnız sunucu ortamından');
  ok(indexTs.indexOf('admin.auth.getUser(jwt)') > 0 &&
    /if \(!jwt \|\| jwt\.length < 20\) \{ return hataCevabi\('yetki_yok'/.test(indexTs),
    'K7: JWT yoksa/geçersizse 401 (yetki_yok)');
  ok(indexTs.indexOf('.from(\'isg_uyelik\')') > 0 &&
    indexTs.indexOf('.from(\'isg_isyeri\')') > 0 &&
    indexTs.indexOf('.from(\'isg_denetim_iz\')') > 0 &&
    indexTs.indexOf('cagiranKapisi(') > 0 &&
    indexTs.indexOf('hedefOsgbBelirle(') > 0 &&
    indexTs.indexOf('isyeriKapsamiDogrula(') > 0,
    'K7: üyelik/işyeri/denetim izi yazımı ve kapsam kapıları index.ts’te bağlı');
  /* FAZ-4.1b: `password:` artık TEK bir yerde (gecici şifre dalındaki
     `createUser` çağrısı) geçer; parola üretilmez, yanıt/izi/log'a yazılmaz. */
  const sifreliAdminKod = yorumsuz(indexTs);
  const passwordGecisleri = (sifreliAdminKod.match(/password\s*:/g) || []).length;
  ok(indexTs.indexOf('createUser') > 0 && indexTs.indexOf('resetPasswordForEmail') > 0 &&
    passwordGecisleri === 1 && indexTs.indexOf('deleteUser') > 0,
    'K7: kullanıcı davet yolunda PAROLASIZ, geçici şifre yolunda verilen parolayla oluşturulur',
    'password: ' + passwordGecisleri + ' kez');
  ok(/if \(geciciSifre === null\)[\s\S]{0,400}resetPasswordForEmail/.test(sifreliAdminKod) &&
    /geciciSifre !== null\s*\?\s*\{ email: istek\.eposta, password: geciciSifre/.test(sifreliAdminKod),
    'K7: davet e-postası YALNIZ geçici şifre yokken çağrılır; parola yalnız createUser’a gider');
  ok(/davet: geciciSifre === null/.test(sifreliAdminKod) &&
    !/cevap\(\{[\s\S]{0,600}(password|geciciSifre)\s*:/.test(sifreliAdminKod),
    'K7: 200 yanıtı parolayı/geçici şifreyi DÖNDÜRMEZ (yalnız davet bayrağı)');
  ok(/kullaniciMetaVerisi\(istek, geciciSifre !== null\)/.test(sifreliAdminKod) &&
    /denetimKaydi\(kullanici\.id, istek, geciciSifre !== null\)/.test(sifreliAdminKod) &&
    /if \(!sifre\.gecerli\) \{ return red\('gecersiz_sifre', 'gecici_sifre'\); \}/.test(dogrulamaTs),
    'K7: geçici şifre 400 (gecersiz_sifre) ile doğrulanır; meta veri ve iz yalnız ETİKET alır');
  ok(!/console\.error\([^)]*(sifre|password)/i.test(sifreliAdminKod) &&
    !/console\.error\([^)]*(sifre|password)/i.test(yorumsuz(dogrulamaTs)),
    'K7: hiçbir log satırı şifre/parola değerini yazmaz');
  ok(!/console\.(log|info|warn)\(/.test(yorumsuz(indexTs)) &&
    !/console\.(log|info|warn)\(/.test(yorumsuz(dogrulamaTs)) &&
    yorumsuz(indexTs).indexOf('access_token') < 0 &&
    !/console\.error\([^)]*(jwt|token|eposta|email)/i.test(yorumsuz(indexTs)),
    'K7: Edge Function token/PII’yi loglamaz (yalnız sabit kodlu console.error)');
  ok(!/eyJ|Bearer\s+eyJ|supabase\.co/i.test(dogrulamaTs) &&
    !/fetch\(/.test(dogrulamaTs),
    'K7: dogrulama.ts ağa çıkmaz, gömülü anahtar/adres taşımaz');

  const headers = dosyaOku('_headers');
  ok(/connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/.test(headers) &&
    headers.indexOf('https://*.supabase.co') > 0,
    'K7: _headers CSP connect-src Edge Function adresini (https://*.supabase.co) kapsıyor (değişiklik gerekmedi)');

  /* ====== K11: #ekip hata durumu + anlamsal durum tablosu ================= */
  /* Okuma BAŞARISIZ olduğunda ekran "Ekip üyesi yok" DEMEZ: `role="alert"`
     uyarısı + `Yenile` düğmesi çizilir (sessiz boşluk yasağı). Okuma
     başarılıysa üyeler anlamsal `<table>` ile listelenir: durum rozeti
     (Aktif/Pasif), erişim verilen işyeri sayısı, ETKİN görevlendirme sayısı
     ve işyeri ADLARI — user_id/e-posta/uuid DOM'a basılmaz. */
  const h = pencereKur();
  await pilotGiris(h);
  await mudurOturumu(h);
  const IKINCI_ISYERI = '44444444-4444-4444-8444-444444444444';
  const PASIF_UYE = 'uye-pasif-k11';
  h.durum.isyeriSatirlari = h.durum.isyeriSatirlari.concat([{
    id: IKINCI_ISYERI, osgb_id: OSGB_UUID, ad: 'İkinci İşyeri',
    tehlike_sinifi: 'azTehlikeli', aktif: true
  }]);
  h.durum.ekipUyeleri = [
    { user_id: AUTH_UID, rol: 'osgbMuduru', nitelik: null, uzman_sinifi: null,
      belge_bitis: null, aktif: true },
    { user_id: PASIF_UYE, rol: 'yetkili', nitelik: 'isgUzmani', uzman_sinifi: 'B',
      belge_bitis: '2030-06-30', aktif: false }
  ];
  /* K-4: erişim (erisim_izni) ve görevlendirme (aktif_gorevlendirme) AYRI
     bayraklar; ikinci işyerinde yalnız erişim var → etkin görevlendirme 0. */
  h.durum.ekipAtamalari = [
    { user_id: AUTH_UID, isyeri_id: ISYERI_UUID, erisim_izni: true,
      aktif_gorevlendirme: true, baslangic_tarihi: '2025-01-01', bitis_tarihi: '2035-12-31' },
    { user_id: AUTH_UID, isyeri_id: IKINCI_ISYERI, erisim_izni: true,
      aktif_gorevlendirme: false },
    { user_id: PASIF_UYE, isyeri_id: ISYERI_UUID, erisim_izni: true,
      aktif_gorevlendirme: true, baslangic_tarihi: '2025-01-01', bitis_tarihi: '2035-12-31' }
  ];
  h.pencere.location.hash = '#ekip';
  h.ISG.uygulama.ciz();
  await bekle(280);

  const duzMetin = (dugum) => String((dugum && dugum.textContent) || '').replace(/\s+/g, ' ').trim();
  const ekipTablo = h.doc.querySelector('table.ekip-uye-tablo');
  const ekipSatir = ekipTablo ? ekipTablo.querySelectorAll('tbody tr') : [];
  const ekipBaslik = ekipTablo ? ekipTablo.querySelectorAll('thead th[scope="col"]') : [];
  const ekipSatirBaslik = ekipTablo ? ekipTablo.querySelectorAll('tbody th[scope="row"]') : [];
  const kap = h.doc.querySelector('.tablo-kap.ekip-tablo-kap');
  ok(!!ekipTablo && !!ekipTablo.querySelector('caption.sr-only') &&
    ekipBaslik.length === 5 && ekipSatir.length === 2 && ekipSatirBaslik.length === 2 &&
    !!kap && kap.getAttribute('tabindex') === '0' && kap.getAttribute('role') === 'region' &&
    /ekip listesi/i.test(kap.getAttribute('aria-label') || ''),
    'K11: ekip listesi anlamsal tablo (caption + 5 sütun + satır başlığı + kaydırılabilir bölge)',
    ekipBaslik.length + ' başlık / ' + ekipSatir.length + ' satır');

  const aktifTd = ekipSatir[0] ? Array.prototype.slice.call(ekipSatir[0].querySelectorAll('td')) : [];
  const pasifTd = ekipSatir[1] ? Array.prototype.slice.call(ekipSatir[1].querySelectorAll('td')) : [];
  ok(aktifTd.length === 4 && duzMetin(aktifTd[0]) === 'Aktif' && duzMetin(pasifTd[0]) === 'Pasif' &&
    duzMetin(aktifTd[1]) === '2 işyeri' && duzMetin(aktifTd[2]) === '1' &&
    duzMetin(pasifTd[1]) === '1 işyeri' && duzMetin(pasifTd[2]) === '1',
    'K11: durum rozeti (Aktif/Pasif) + işyeri erişimi ve ETKİN görevlendirme AYRI sütunlarda',
    [duzMetin(aktifTd[0]), duzMetin(aktifTd[1]), duzMetin(aktifTd[2]), '|',
      duzMetin(pasifTd[0]), duzMetin(pasifTd[1]), duzMetin(pasifTd[2])].join(' '));
  ok(duzMetin(aktifTd[3]).indexOf('Pilot İşyeri') >= 0 &&
    duzMetin(aktifTd[3]).indexOf('İkinci İşyeri') >= 0 &&
    duzMetin(pasifTd[3]) === 'Pilot İşyeri',
    'K11: erişim verilen işyerlerinin ADLARI yazılıyor (uuid değil, yalnız erişimi olanlar)',
    duzMetin(aktifTd[3]) + ' | ' + duzMetin(pasifTd[3]));

  const ekipGorunum = String((h.doc.getElementById('gorunum') || {}).innerHTML || '');
  ok(ekipGorunum.indexOf('Ekip üyesi yok') < 0 &&
    ekipGorunum.indexOf(PASIF_UYE) < 0 && ekipGorunum.indexOf(AUTH_UID) < 0 &&
    ekipGorunum.indexOf(ISYERI_UUID) < 0 && ekipGorunum.indexOf(IKINCI_ISYERI) < 0 &&
    ekipGorunum.indexOf('@') < 0 && ekipGorunum.indexOf('mudur@test.local') < 0,
    'K11: tablo DOM’unda user_id / e-posta / uuid YOK');

  /* --- Hata durumu: bulut okuması 500 dönerse liste BOŞ SAYILMAZ --------- */
  const ekipUcSayaci = () => uclari(h.gunluk, '/rest/v1/isg_uyelik?select=user_id,rol,nitelik')
    .filter((k) => k.url.indexOf('osgb_id=eq.' + OSGB_UUID) >= 0).length;
  const hataOncesiIstek = ekipUcSayaci();
  h.durum.ekipHataKodu = 500;
  h.ISG.ui.pilotEkipYuklendi = false;
  h.ISG.uygulama.ciz();
  await bekle(280);
  const hataGorunum = String((h.doc.getElementById('gorunum') || {}).innerHTML || '');
  const hataUyari = h.doc.querySelector('#gorunum [role="alert"]');
  const yenileDugme = h.doc.querySelector('#gorunum [data-islem="ekip-yenile"]');
  ok(!!hataUyari && !!yenileDugme && /Yenile/.test(duzMetin(yenileDugme)) &&
    duzMetin(hataUyari).length > 10 &&
    hataGorunum.indexOf('Ekip üyesi yok') < 0 &&
    !h.doc.querySelector('table.ekip-uye-tablo') &&
    h.ISG.ui.pilotEkipHata !== '' && h.ISG.ui.pilotEkipYuklendi === false &&
    ekipUcSayaci() > hataOncesiIstek,
    'K11: okuma hatası "Ekip üyesi yok" DEĞİL — role="alert" + Yenile düğmesi çizildi',
    duzMetin(hataUyari).slice(0, 90));
  ok(hataGorunum.indexOf('gizli sunucu') < 0 && hataGorunum.indexOf('gizli ipucu') < 0 &&
    hataGorunum.indexOf('500') >= 0,
    'K11: hata metni güvenli `hataMetni` çıktısı (sunucunun message/hint alanı ekrana TAŞINMADI)',
    duzMetin(hataUyari).slice(0, 90));

  /* Hata varken çizim başına kendiliğinden yeni istek ATILMAZ (döngü yok). */
  const hataSonrasiIstek = ekipUcSayaci();
  h.ISG.uygulama.ciz();
  await bekle(200);
  ok(ekipUcSayaci() === hataSonrasiIstek,
    'K11: hata durumunda yeniden çizim otomatik GET üretmiyor (kullanıcı "Yenile"yi seçer)',
    hataSonrasiIstek + ' istek');

  /* --- `Yenile`: ZORLA yeni GET atar ve tabloyu geri getirir --------------- */
  h.durum.ekipHataKodu = 0;
  /* Yeniden çizim düğümü tazeledi: tıklanacak düğme DOM'dan yeniden alınır. */
  const tazeYenile = h.doc.querySelector('#gorunum [data-islem="ekip-yenile"]');
  ok(!!tazeYenile, 'K11: hata ekranında `Yenile` düğmesi DOM’da duruyor');
  if (tazeYenile) { tazeYenile.click(); }
  await bekle(300);
  const yenileSonrasiIstek = ekipUcSayaci();
  const tabloGeri = h.doc.querySelector('table.ekip-uye-tablo');
  ok(yenileSonrasiIstek > hataSonrasiIstek && !!tabloGeri &&
    (tabloGeri.querySelectorAll('tbody tr') || []).length === 2 &&
    !h.doc.querySelector('#gorunum [role="alert"]') &&
    h.ISG.ui.pilotEkipHata === '' && h.ISG.ui.pilotEkipYuklendi === true,
    'K11: "Yenile" yeni GET attı, hata temizlendi ve tablo geri geldi',
    hataSonrasiIstek + ' → ' + yenileSonrasiIstek + ' istek');

  hepsiniKapat();
  console.log('SONUC: ' + (process.exitCode ? 'FAIL' : 'PASS'));
})();


