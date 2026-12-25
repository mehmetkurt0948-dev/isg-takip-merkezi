/* İSG Takip Merkezi — rol yetkileri testi (2.29.0 / Aşama 4)
   Üretimin gerçek yetki fonksiyonları sınanır (hiçbir kod test için değiştirilmez).
   Senaryolar:
     1-6  Görüntüleyici: oluşturamaz/değiştiremez/silemez/talep açamaz/karar veremez/aktaramaz
     7-9  OSGB Müdürü: başka kurumu göremez, kayıt değiştiremez, onay kararı veremez
     10   Yönetici: atanmadığı işyerine erişemez
     11   Yönetici rolü tek başına A sınıfı uzmanlık vermez
     12   A sınıfı uzman görevlendirmesi doğru uygulanır (tek uzman → doğrudan yazma)
     13   Çok uzmanlı işyerinde eşiği karşılayan A doğrudan yazar, C onaya gider
     14   Uzman görevlendirmesi erişim kapsamını genişletmez
     15   Sistem Yöneticisi yetkileri korunur
     16   Son aktif Sistem Yöneticisi koruması çalışır
     17   Reddedilen işlemlerde veri değişmez
     18   Arayüz rol tablosu gerçek yetki fonksiyonlarıyla tutarlı
   Çalıştırma: node test/yetkirol_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
function ok(kosul, ad, deger) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (deger ? ' [' + deger + ']' : ''));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}
function hataMetni(fn) {
  try { fn(); } catch (hata) { return (hata && hata.message) || String(hata); }
  return '';
}

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, (eslesme, yol) => {
  ISG_SCRIPTLER.push(yol);
  return eslesme;
});
const pencere = new JSDOM(indexMetni, {
  url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
}).window;
pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
  matches: false, media: sorgu, onchange: null,
  addEventListener() {}, removeEventListener() {},
  addListener() {}, removeListener() {}, dispatchEvent() { return false; }
}));
pencere.scrollTo = () => {};
pencere.HTMLElement.prototype.scrollIntoView = () => {};
pencere.alert = () => {};
pencere.confirm = () => true;
pencere.fetch = () => Promise.reject(new TypeError('test: ağ kapalı'));
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const D = ISG.depo;
const Y = ISG.yetki;

/* Sentetik kurulum: iki kurum, üç işyeri, altı hesap. */
const yonetici = ISG.YONETICI_HESAP()[0];
yonetici.tumIsyerleri = true;
yonetici.sifre = 'yon-tum-1';
const sinirliYonetici = {
  id: 'u-yon', adSoyad: 'Sınırlı Yönetici', eposta: 'yon@test.local', sifre: 'yon-parola-1',
  rol: 'yonetici', isyerleri: ['is-a1'], tumIsyerleri: false, aktif: true, ilkKurulum: false
};
const osgb = {
  id: 'u-osgb', adSoyad: 'OSGB Müdürü', eposta: 'osgb@test.local', sifre: 'osgb-parola-1',
  rol: 'osgbMuduru', kurumId: 'kr-a', isyerleri: [], aktif: true, ilkKurulum: false
};
const uzmanA = {
  id: 'u-uzA', adSoyad: 'Uzman A', eposta: 'uzma@test.local', sifre: 'uzmA-parola-1',
  rol: 'yetkili', isyerleri: ['is-a1', 'is-a2', 'is-b1'], uzmanSinifi: 'A', aktif: true, ilkKurulum: false
};
const uzmanBC = {
  id: 'u-uzBC', adSoyad: 'Uzman B', eposta: 'uzmb@test.local', sifre: 'uzmB-parola-1',
  rol: 'yetkili', isyerleri: ['is-a1'], uzmanSinifi: 'B', aktif: true, ilkKurulum: false
};
/* P0-A: eşiği karşılamayan (C sınıfı) üçüncü uzman. Çok uzmanlı işyerinde
   onay kuyruğuna düşen yazımı bu hesap üretir; A/B sınıfı uzmanlar doğrudan
   yazar (tehlikeli işyeri eşiği A/B). */
const uzmanC = {
  id: 'u-uzC', adSoyad: 'Uzman C', eposta: 'uzmc@test.local', sifre: 'uzmC-parola-1',
  rol: 'yetkili', isyerleri: ['is-a1'], uzmanSinifi: 'C', aktif: true, ilkKurulum: false
};
const goruntuleyici = {
  id: 'u-gor', adSoyad: 'Görüntüleyici', eposta: 'gor@test.local', sifre: 'gor-parola-1',
  rol: 'goruntuleyici', isyerleri: ['is-a1'], aktif: true, ilkKurulum: false
};
const sistemYon = {
  id: 'u-sis', adSoyad: 'Sistem Yöneticisi', eposta: 'sistem@test.local', sifre: 'sis-parola-1',
  rol: 'sistemYoneticisi', kurumId: '', isyerleri: [], tumIsyerleri: false, aktif: true, ilkKurulum: false
};

const fikstur = ISG.BOS_VERI();
fikstur.kurumlar = [{ id: 'kr-a', ad: 'Kurum A' }, { id: 'kr-b', ad: 'Kurum B' }];
fikstur.isyerleri = [
  {
    id: 'is-a1', ad: 'İşyeri A1', kurumId: 'kr-a', tehlikeSinifi: 'tehlikeli',
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-uzA', aktif: true }, { kullaniciId: 'u-uzBC', aktif: true },
      { kullaniciId: 'u-uzC', aktif: true }
    ]
  },
  {
    id: 'is-a2', ad: 'İşyeri A2', kurumId: 'kr-a', tehlikeSinifi: 'tehlikeli',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-uzA', aktif: true }]
  },
  {
    id: 'is-b1', ad: 'İşyeri B1', kurumId: 'kr-b', tehlikeSinifi: 'az',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-uzA', aktif: true }]
  }
];
fikstur.ayarlar.onayModeli = 'isyeri';
fikstur.kullanicilar = [yonetici, sinirliYonetici, osgb, uzmanA, uzmanBC, uzmanC, goruntuleyici, sistemYon];
/* Parolalar yükleme sonrası yazılır: ortak kayıttan gelen parola kuralı (B3)
   fixture parolalarını silmesin. */
const parolalar = {};
fikstur.kullanicilar.forEach(function (kisi) { parolalar[kisi.id] = kisi.sifre; });
D.yukle(JSON.parse(JSON.stringify(fikstur)));
D.al().kullanicilar.forEach(function (kisi) {
  kisi.sifre = parolalar[kisi.id] || '';
  kisi.ilkKurulum = false;
});
D.kaydet();

function oturum(kullaniciId) {
  const kisi = D.kullaniciBul(kullaniciId);
  Y.oturumKapat();
  Y.oturumAc(kisi);
  return kisi;
}
function oturumKapat() { Y.oturumKapat(); }
/* Onay kuyruğunda bekleyen sentetik talep (5, 9 ve 13. senaryolar için).
   P0-A: onay kuyruğuna yazım, eşiği KARŞILAMAYAN uzmandan gelir (C sınıfı,
   tehlikeli işyeri eşiği A/B). Eşiği karşılayan uzman doğrudan yazar. */
oturum('u-uzC');
const talepSayisiOnce = D.al().talepler.length;
D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Onay Bekleyen Kayıt' });
const bekleyenTalep = D.al().talepler[D.al().talepler.length - 1] || {};
Y.oturumKapat();
ok(D.al().talepler.length === talepSayisiOnce + 1 && bekleyenTalep.durum === 'bekliyor',
  '0) çok uzmanlı işyerinde eşiği karşılamayan uzmanın yazımı onay kuyruğuna düştü',
  String(bekleyenTalep.durum));

/* ---------- 1-6) Görüntüleyici: kesinlikle salt okunur ---------- */
oturum('u-gor');
let h1 = hataMetni(() => D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Deneme Kişi' }));
ok(/Görüntüleyici/.test(h1), '1) görüntüleyici kayıt oluşturamaz', h1);
const personelId = (D.al().personel[0] || {}).id || '';
oturum('u-uzA');
const yeniPersonel = D.personelKaydet({ isyeriId: 'is-a2', adSoyad: 'Mevcut Kişi' });
const personelSayisi = D.al().personel.length;
oturum('u-gor');
let h2 = hataMetni(() => D.personelKaydet({
  id: yeniPersonel.id, isyeriId: 'is-a2', adSoyad: 'Değiştirildi'
}));
const personelBul = (id) => (D.al().personel || []).filter((k) => k.id === id)[0] || null;
ok(/Görüntüleyici/.test(h2) && personelBul(yeniPersonel.id).adSoyad === 'Mevcut Kişi',
  '2) görüntüleyici kayıt değiştiremez', h2);
let h3 = hataMetni(() => D.personelSil(yeniPersonel.id));
ok(/Görüntüleyici/.test(h3) && !!personelBul(yeniPersonel.id),
  '3) görüntüleyici kayıt silemez', h3);
oturum('u-gor');
const talepOncesi = D.al().talepler.length;
let h4 = hataMetni(() => D.egitimKaydet({ isyeriId: 'is-a1', personelId: yeniPersonel.id, tur: 'temel' }));
ok(/Görüntüleyici/.test(h4) && D.al().talepler.length === talepOncesi,
  '4) görüntüleyici onay talebi oluşturamaz', h4);
let h5 = hataMetni(() => Y.talepOnayla(bekleyenTalep.id));
ok(/yetki|karar|onay|Görüntüleyici/i.test(h5) &&
  (D.talepBul(bekleyenTalep.id) || {}).durum === 'bekliyor',
  '5) görüntüleyici onay kararı veremez', h5);
let h6 = hataMetni(() => D.iceAktar(JSON.stringify(D.al())));
ok(/yönetici/i.test(h6), '6) görüntüleyici toplu veri aktaramaz', h6);

/* ---------- 7-9) OSGB Müdürü: kendi kurumu, salt okunur ---------- */
oturum('u-osgb');
const osgbKapsam = Y.kapsam();
ok(osgbKapsam.indexOf('is-a1') >= 0 && osgbKapsam.indexOf('is-a2') >= 0 &&
  osgbKapsam.indexOf('is-b1') < 0,
  '7) OSGB müdürü yalnız kendi kurumunun işyerlerini görür', osgbKapsam.join(','));
let h8 = hataMetni(() => D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'OSGB Deneme' }));
ok(/Salt okunur/.test(h8) && D.al().personel.length === personelSayisi + 0,
  '8) OSGB müdürü kayıt değiştiremez', h8);
let h9 = hataMetni(() => Y.talepOnayla(bekleyenTalep.id));
ok(/yetki|karar|onay/i.test(h9) && (D.talepBul(bekleyenTalep.id) || {}).durum === 'bekliyor',
  '9) OSGB müdürü onay kararı veremez', h9);

/* ---------- 10) Yönetici: atanmadığı işyerine erişemez ---------- */
oturum('u-yon');
ok(Y.kapsam().join(',') === 'is-a1', '10) sınırlı yönetici yalnız atandığı işyerini görür', Y.kapsam().join(','));
let h10 = hataMetni(() => D.personelKaydet({ isyeriId: 'is-b1', adSoyad: 'Kapsam Dışı' }));
ok(/kapsamınızda değil/i.test(h10), '10) atanmadığı işyerine yazamaz', h10);
ok(Y.kapsamda('is-b1') === false, '10) kapsam sorgusu atanmamış işyerini reddeder');

/* ---------- 11) Yönetici rolü tek başına A sınıfı uzmanlık vermez ---------- */
const a1Uzmanlar = Y.isyeriUzmanlari('is-a1').map((u) => u.id).sort();
ok(a1Uzmanlar.join(',') === 'u-uzA,u-uzBC,u-uzC', '11) işyeri uzman listesi yalnız görevlendirilen uzmanlar',
  a1Uzmanlar.join(','));
ok(a1Uzmanlar.indexOf('u-yon') < 0 && a1Uzmanlar.indexOf(yonetici.id) < 0,
  '11) yönetici A sınıfı uzman sayılmıyor');
const a1Durum = Y.onayDurumu('is-a1');
ok((a1Durum.onaylayanIdler || []).indexOf('u-yon') < 0 && (a1Durum.onaylayanIdler || []).indexOf(yonetici.id) < 0,
  '11) onay mercileri arasında yönetici yok', (a1Durum.onaylayanIdler || []).join(','));

/* ---------- 12) A sınıfı uzman, tek uzmanlı işyerinde doğrudan yazar ---------- */
oturum('u-uzA');
ok(Y.yazmaModu('is-a2') === 'dogrudan', '12) tek uzmanlı işyerinde A sınıfı uzman doğrudan yazar',
  Y.yazmaModu('is-a2'));
const oncekiPersonelSayisi = D.al().personel.length;
const dogrudanKayit = D.personelKaydet({ isyeriId: 'is-a2', adSoyad: 'Doğrudan Kayıt' });
ok(!!dogrudanKayit && D.al().personel.length === oncekiPersonelSayisi + 1,
  '12) doğrudan yazma gerçekten kaydetti');

/* ---------- 13) Çok uzmanlı işyeri: eşiği karşılayan doğrudan, C onaya ---------- */
oturum('u-uzA');
ok(Y.yazmaModu('is-a1') === 'dogrudan',
  '13) eşiği karşılayan A sınıfı uzman çok uzmanlı işyerinde doğrudan yazar',
  Y.yazmaModu('is-a1'));
const cokUzmanPersonelOnce = D.al().personel.length;
D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Doğrudan Çok Uzman' });
ok(D.al().personel.length === cokUzmanPersonelOnce + 1,
  '13) A sınıfı uzmanın yazımı onay beklemeden kayda uygulandı');
oturum('u-uzC');
ok(Y.yazmaModu('is-a1') === 'talep', '13) eşiği karşılamayan C sınıfı uzman onay yolundadır',
  Y.yazmaModu('is-a1'));
const talepOnce = D.al().talepler.length;
D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Onaya Giden Kayıt' });
ok(D.al().talepler.length === talepOnce + 1, '13) C sınıfı değişikliği onay kuyruğuna girdi',
  String(D.al().talepler.length));
ok((D.talepBul((D.al().talepler[D.al().talepler.length - 1] || {}).id) || {}).durum === 'bekliyor',
  '13) talep "bekliyor" durumunda');

/* ---------- 14) Uzman görevlendirmesi erişim kapsamını genişletmez ---------- */
oturum('u-uzBC');
ok(Y.kapsam().join(',') === 'is-a1', '14) görevlendirme erişim kapsamı eklemez (kapsam: ' +
  Y.kapsam().join(',') + ')');
ok(Y.kapsamda('is-a2') === false, '14) görevlendirilmediği işyerine erişemez');
/* ---------- 15) Sistem Yöneticisi yetkileri korunur ---------- */
oturum('u-sis');
ok(Y.kapsam().length === 3, '15) sistem yöneticisi tüm işyerlerini görür', String(Y.kapsam().length));
ok(Y.yonetimKapsami().tum === true, '15) sistem yöneticisi sistem geneli yönetim kapsamına sahip');
const yeniHesap = D.kullaniciKaydet({
  id: '', adSoyad: 'Yeni Görüntüleyici', eposta: 'yenigor@test.local', sifre: 'yeni-parola-1',
  rol: 'goruntuleyici', isyerleri: ['is-a1'], aktif: true
});
ok(!!yeniHesap && !!D.kullaniciEpostaBul('yenigor@test.local'),
  '15) sistem yöneticisi kullanıcı oluşturabiliyor');
ok(Y.talepOnayla(bekleyenTalep.id, 'uygun') === true ||
  D.talepBul(bekleyenTalep.id).durum !== 'bekliyor',
  '15) sistem yöneticisi onay kuyruğuna karar verebiliyor',
  String((D.talepBul(bekleyenTalep.id) || {}).durum));

/* ---------- 16) Son aktif Sistem Yöneticisi koruması ---------- */
/* Tek sistem geneli hesap kalsın: diğer yöneticinin "tüm işyerleri" yetkisi
   kaldırılır (yalnız sistem yöneticisi sistem geneli kalır). */
oturum('u-sis');
const digerYonetici = D.kullaniciBul(yonetici.id);
digerYonetici.tumIsyerleri = false;
digerYonetici.isyerleri = ['is-a2'];
D.kaydet();
const sonSistem = D.kullaniciBul('u-sis');
ok(Y.sonSistemYoneticisiMi(sonSistem) === true, '16) tek sistem yöneticisi "son sistem yöneticisi" sayılıyor');
let h16a = hataMetni(() => D.kullaniciSil('u-sis'));
ok(/Son sistem yöneticisi/i.test(h16a), '16) son sistem yöneticisi silinemiyor', h16a);
let h16b = hataMetni(() => D.kullaniciKaydet({
  id: 'u-sis', adSoyad: 'Sistem Yöneticisi', eposta: 'sistem@test.local',
  sifre: 'sis-parola-1', rol: 'sistemYoneticisi', isyerleri: [], aktif: false
}));
ok(/Son sistem yöneticisi/i.test(h16b), '16) son sistem yöneticisi pasife alınamıyor', h16b);
let h16c = hataMetni(() => D.kullaniciKaydet({
  id: 'u-sis', adSoyad: 'Sistem Yöneticisi', eposta: 'sistem@test.local',
  sifre: 'sis-parola-1', rol: 'goruntuleyici', isyerleri: ['is-a1'], aktif: true
}));
ok(/Son sistem yöneticisi/i.test(h16c), '16) son sistem yöneticisinin rolü düşürülemiyor', h16c);
ok(!!D.kullaniciBul('u-sis') && D.kullaniciBul('u-sis').aktif !== false &&
  Y.rolCoz(D.kullaniciBul('u-sis').rol) === 'sistemYoneticisi',
  '16) koruma sonrası hesap bozulmadı');
/* Yeni bir sistem yöneticisi atandığında koruma kalkar (kilitlenme yok). */
const ikinciSistem = D.kullaniciKaydet({
  id: '', adSoyad: 'İkinci Sistem Yöneticisi', eposta: 'sistem2@test.local',
  sifre: 'sis2-parola-1', rol: 'sistemYoneticisi', isyerleri: [], aktif: true
});
ok(!!ikinciSistem && Y.sonSistemYoneticisiMi(D.kullaniciBul('u-sis')) === false,
  '16) ikinci sistem yöneticisi atanınca koruma kalkıyor');
D.kullaniciSil(ikinciSistem.id);
ok(!!D.kullaniciBul('u-sis'), '16) geçici ikinci hesap temizlendi');

/* ---------- 17) Reddedilen işlemlerde veri değişmez ---------- */
oturum('u-gor');
const oncekiDurum = JSON.stringify(D.al().personel) + '|' + JSON.stringify(D.al().isyerleri);
hataMetni(() => D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Olmamalı' }));
hataMetni(() => D.isyeriKaydet({ id: 'is-a1', ad: 'Değişmemeli', kurumId: 'kr-a' }));
hataMetni(() => D.isyeriSil('is-a1'));
const sonrakiDurum = JSON.stringify(D.al().personel) + '|' + JSON.stringify(D.al().isyerleri);
ok(oncekiDurum === sonrakiDurum, '17) reddedilen işlemler veriyi değiştirmedi');

/* ---------- 18) Arayüz rol tablosu gerçek yetkiyle tutarlı ---------- */
const R = Y.ROLLER;
ok(R.goruntuleyici.saltOkunur === true && R.goruntuleyici.dogrudanYazar === false &&
  R.goruntuleyici.onaylar === false && R.goruntuleyici.yonetir === false,
  '18) Görüntüleyici tanımı salt okunur');
ok(R.osgbMuduru.saltOkunur === true && R.osgbMuduru.kurumKapsami === true,
  '18) OSGB Müdürü tanımı salt okunur + kurum kapsamlı');
const rolTabloKaynagi = dosyaOku('assets/js/sayfalar-rapor.js');
ok(/tanim\.saltOkunur \? 'Salt okunur'/.test(rolTabloKaynagi),
  '18) rol tablosu saltOkunur bayrağını okuyor');
ok(!/Değişiklik onaya gider'\) \+ '<\/td>/.test(rolTabloKaynagi) ||
  /tanim\.yonetir \? 'Yönetir · doğrudan yazar' : \(tanim\.saltOkunur \? 'Salt okunur'/.test(rolTabloKaynagi),
  '18) Görüntüleyici satırında "Değişiklik onaya gider" ifadesi kullanılmıyor');
/* Davranış ile tablo tutarlı mı? Görüntüleyici gerçekten yazamıyor mu? */
oturum('u-gor');
const gorHata = hataMetni(() => D.riskKaydet({ isyeriId: 'is-a1', tanim: 'Deneme' }));
ok(/Görüntüleyici/.test(gorHata), '18) tablodaki "salt okunur" davranışla doğrulandı', gorHata);
ok(Y.degistirebilir('is-a1') === false, '18) degistirebilir() görüntüleyicide false');

/* ---------- 19) K2: `mod` doğrudan YAZMA yeteneğini anlatır ----------
   Senaryo (GÖREV 18 / K2): işyerine SABİT onay yetkilisi atanmış ama seçim
   GEÇERSİZ (C sınıfı hesap; tehlikeli işyerinin eşiği A/B). Eşiği karşılayan
   A sınıfı `yetkili` uzman doğrudan yazmaya DEVAM eder. Bu yüzden:
     · `mod` 'onayli' kalır (işyeri "eksik" sayılmaz — yazma yapılabiliyor),
     · `onaylayanIdler` boş kalır (talebi onaylayacak yetkili yok),
     · `onayYetkilisi-*` uyarısı üretilir (sessizce yutulmaz).
   Ayrıca arayüz rozeti onay yetkilisi VARMIŞ gibi göstermemelidir.
   Kural: onaylayanlar/onaylayanIdler, izin('onayla'), onaylayiciMi(),
   yetkiliEksikListe() ve onayUyarilari() aynı sonucu paylaşır. */
oturum('u-sis');
const k2Isyeri = D.al().isyerleri.filter((kayit) => kayit.id === 'is-a1')[0];
k2Isyeri.onayYetkilisiId = 'u-uzC';
D.kaydet();
const k2Durum = Y.onayDurumu('is-a1');
ok(k2Durum.onayYetkilisiId === 'u-uzC' && k2Durum.onaylayanIdler.length === 0 &&
  (k2Durum.onaylayanlar || []).length === 0,
  '19) geçersiz sabit onay yetkilisi onay listesini boşaltıyor',
  k2Durum.onaylayanIdler.join(',') || 'boş');
ok(k2Durum.uyarilar.some((uyari) => /^onayYetkilisi-/.test(uyari.kod)),
  '19) geçersiz onay yetkilisi uyarısı üretiliyor (sessizce yutulmuyor)',
  k2Durum.uyarilar.map((uyari) => uyari.kod).join(','));
ok(k2Durum.mod === 'onayli' && k2Durum.yazanIdler.indexOf('u-uzA') >= 0,
  '19) mod doğrudan yazma yeteneğini anlatıyor (eşiği karşılayan yazan var)',
  k2Durum.mod + ' / ' + k2Durum.yazanIdler.join(','));

oturum('u-uzA');
ok(Y.izin('onayla', 'is-a1') === false,
  '19) onaylayan listesi boşken eşiği karşılayan uzman karar veremiyor');
ok(Y.onaylayiciMi() === false, '19) onaylayiciMi() onay mercii olmayan uzmanda false');
ok(Y.yazmaModu('is-a1') === 'dogrudan',
  '19) ASKİ 1 davranışı korunuyor: geçersiz onay yetkilisi doğrudan yazmayı engellemiyor',
  Y.yazmaModu('is-a1'));
const k2TalepOnce = D.al().talepler.length;
const k2PersonelOnce = D.al().personel.length;
D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'K2 Doğrudan Kayıt' });
ok(D.al().personel.length === k2PersonelOnce + 1 && D.al().talepler.length === k2TalepOnce,
  '19) kayıt doğrudan yazıldı, onay talebi oluşmadı',
  k2TalepOnce + '→' + D.al().talepler.length);

oturum('u-sis');
const k2EksikListe = Y.yetkiliEksikListe();
ok(!k2EksikListe.some((durum) => durum.isyeriId === 'is-a1'),
  '19) yazan varken işyeri "yetkili eksik" listesine girmiyor (sayaç tutarlı)',
  k2EksikListe.map((durum) => durum.isyeriId).join(','));
const k2UyariListesi = Y.onayUyarilari();
ok(k2UyariListesi.some((kayit) => kayit.isyeriId === 'is-a1' && kayit.mod === 'onayli'),
  '19) onay uyarı listesi işyerini ve mod değerini tutarlı raporluyor',
  k2UyariListesi.map((kayit) => kayit.isyeriId + ':' + kayit.mod).join(','));

/* Arayüz rozeti: onaylayacak hesap yokken "Onay hazır" DENMEZ. */
pencere.location.hash = '#isyerleri';
ISG.ui.kapsam = '';
ISG.uygulama.ciz();
const k2Gorunum = pencere.document.querySelector('#gorunum');
const k2Metin = k2Gorunum ? k2Gorunum.textContent.replace(/\s+/g, ' ').trim() : '';
ok(k2Metin.length > 0 && !/Onay hazır/.test(k2Metin),
  '19) işyeri rozeti onay yetkilisi VARMIŞ gibi "Onay hazır" demiyor', k2Metin.slice(0, 90));
ok(/Doğrudan yazma açık/.test(k2Metin) && /onay yetkilisi yok/i.test(k2Metin),
  '19) işyeri rozeti onay yetkilisinin bulunmadığını yazıyor', k2Metin.slice(0, 90));
ok(/Onay yetkilisi uyarıları/.test(k2Metin),
  '19) onay uyarı kartı geçersiz seçimi listeliyor', k2Metin.slice(0, 90));

/* ---------- 20) FAZ-3.8: OSGB Müdürü kendi OSGB'sinde işyeri ekler/düzenler ----------
   Kullanıcı kararı (24.12.2026, Seçenek 2): `osgbMuduru` kendi `osgb_id`
   kapsamındaki işyerlerini ekleyip düzenleyebilir. Kırmızı çizgiler:
     · K-03=A: sağlık verisi her eylemde kapalı
     · K-4: başka OSGB'ye erişim yok
     · İşyeri SİLME yalnızca yöneticide; kurum/kullanıcı/ayar/sıfırlama kapalı
     · Mesleki kayıtlar (personel, dosya, ...) değişmez: `yazmaModu` 'red'
   Bütün hesaplar ve kayıtlar sentetiktir. */
console.log('\n20) FAZ-3.8: OSGB Müdürü işyeri ekleme/düzenleme sınırı');
oturum('u-sis');
/* Başka kurumun (kr-b) ana işareti: müdürün yazımı bunu DEĞİŞTİRMEMELİ (K-4). */
D.isyeriKaydet({ id: 'is-b1', ad: 'İşyeri B1', kurumId: 'kr-b', tehlikeSinifi: 'az', ana: true });
ok(D.al().isyerleri.filter((i) => i.id === 'is-b1')[0].ana === true,
  '20) başka kurumun ana işareti kuruldu (K-4 regresyon tabanı)');

oturum('u-osgb');
const mudurRol = Y.rolTanimi('osgbMuduru');
ok(mudurRol.isyeriYonetir === true && mudurRol.yonetir === false &&
  mudurRol.saltOkunur === true && mudurRol.onaylar === false &&
  mudurRol.dogrudanYazar === false && mudurRol.kurumKapsami === true,
  '20) OSGB Müdürü tanımı: isyeriYonetir açık, yonetir/saltOkunur/onaylar değişmedi');
ok(Y.izin('isyeriKaydet') === true && Y.izin('isyeriKaydet', 'is-a1') === true &&
  Y.izin('isyeriKaydet', 'is-b1') === false,
  '20) izin(isyeriKaydet) yalnız kendi kurumundaki işyerinde açık');
ok(Y.izin('isyeriSil', 'is-a1') === false && Y.izin('isyeriSil') === false &&
  Y.izin('kullaniciKaydet') === false && Y.izin('kullaniciSil') === false &&
  Y.izin('kurumKaydet') === false && Y.izin('kurumSil') === false &&
  Y.izin('ayarKaydet') === false && Y.izin('sifirla') === false &&
  Y.izin('iceAktar') === false,
  '20) silme, kullanıcı/rol, kurum, ayar, sıfırlama ve içe aktarma kapalı');
const mudurKapsam = Y.yonetimKapsami();
ok(mudurKapsam.yonetir === false && mudurKapsam.isyeriYonetir === true &&
  mudurKapsam.tum === false && mudurKapsam.isyerleri.sort().join(',') === 'is-a1,is-a2' &&
  mudurKapsam.kurumlar.join(',') === 'kr-a',
  '20) yönetim kapsamı: yalnız kendi kurumu ve işyerleri (tum=false)',
  mudurKapsam.isyerleri.join(',') + ' | ' + mudurKapsam.kurumlar.join(','));
ok(Y.yonetimVerisi().erisimYok === true,
  '20) yönetim listeleri (ekip/sistem) OSGB Müdürüne kapalı kalıyor');

const yeniMudurIsyeri = D.isyeriKaydet({ ad: 'OSGB Yeni İşyeri', kurumId: 'kr-a', tehlikeSinifi: 'az' });
ok(!!yeniMudurIsyeri && yeniMudurIsyeri.kurumId === 'kr-a' &&
  Y.kapsam().indexOf(yeniMudurIsyeri.id) >= 0,
  '20) kendi kurumuna işyeri ekledi ve kapsamına girdi', yeniMudurIsyeri && yeniMudurIsyeri.kurumId);
ok(D.al().denetim.some((k) => k.islem === 'isyeriKaydet' && k.kullaniciId === 'u-osgb'),
  '20) işyeri ekleme denetim izine yazıldı');
const guncelMudurIsyeri = D.isyeriKaydet({ id: 'is-a1', ad: 'İşyeri A1 Müdür', kurumId: 'kr-a' });
ok(!!guncelMudurIsyeri && guncelMudurIsyeri.ad === 'İşyeri A1 Müdür' &&
  guncelMudurIsyeri.kurumId === 'kr-a',
  '20) kendi işyerini düzenledi (kurum bağı korundu)');

/* Ana kurum işareti kurum başına tekildir: kr-a işareti kr-b'yi bozmaz. */
D.isyeriKaydet({ id: yeniMudurIsyeri.id, ad: 'OSGB Yeni İşyeri', kurumId: 'kr-a', ana: true });
ok(D.al().isyerleri.filter((i) => i.id === 'is-b1')[0].ana === true &&
  D.al().isyerleri.filter((i) => i.id === yeniMudurIsyeri.id)[0].ana === true,
  '20) ana kurum işareti kurum başına: başka OSGB kaydı değişmedi (K-4)');

const mudurYabanci = hataMetni(() => D.isyeriKaydet({
  id: 'is-b1', ad: 'Ele Geçirildi', kurumId: 'kr-b'
}));
ok(/yönetim kapsamınızda değil/.test(mudurYabanci),
  '20) başka kurumun işyeri düzenlenemez', mudurYabanci);
const mudurYeniYabanci = hataMetni(() => D.isyeriKaydet({ ad: 'Başka Kurum', kurumId: 'kr-b' }));
ok(/yönetim kapsamınızda değil/.test(mudurYeniYabanci),
  '20) başka kurumda işyeri açılamaz', mudurYeniYabanci);
ok(D.al().isyerleri.filter((i) => i.id === 'is-b1')[0].ad === 'İşyeri B1',
  '20) reddedilen kapsam dışı yazma kaydı bozmadı');

const mudurSilme = hataMetni(() => D.isyeriSil('is-a1'));
ok(/yalnızca yöneticilere/.test(mudurSilme) &&
  !!D.al().isyerleri.filter((i) => i.id === 'is-a1')[0],
  '20) işyeri silme OSGB Müdürüne kapalı (kayıt yerinde)', mudurSilme);
const mudurKurum = hataMetni(() => D.kurumKaydet({ ad: 'Yetkisiz OSGB' }));
const mudurKullanici = hataMetni(() => D.kullaniciKaydet({
  id: '', adSoyad: 'Yetkisiz', eposta: 'yetkisiz@test.local', sifre: '1234',
  rol: 'sistemYoneticisi', isyerleri: []
}));
const mudurAyar = hataMetni(() => D.ayarKaydet({ kurum: 'Ele Geçirildi' }));
const mudurSifirla = hataMetni(() => D.sifirla());
ok(/yalnızca yöneticilere/.test(mudurKurum) && !!mudurKullanici && !!mudurAyar && !!mudurSifirla,
  '20) kurum/kullanıcı/ayar/sıfırlama yazmaları kapalı',
  [mudurKurum, mudurKullanici, mudurAyar, mudurSifirla].join(' | ').slice(0, 160));

/* Mesleki kayıtlar ve sağlık verisi değişmedi (K-03=A + saltOkunur). */
const mudurPersonel = hataMetni(() => D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Olmamalı' }));
ok(/Salt okunur|Görüntüleyici/.test(mudurPersonel) && Y.yazmaModu('is-a1') === 'red' &&
  Y.izin('ekle', 'is-a1') === false && Y.izin('duzenle', 'is-a1') === false &&
  Y.izin('sil', 'is-a1') === false,
  '20) mesleki kayıt yazma yolu kapalı kaldı', mudurPersonel);
ok(Y.saglikGoruntule() === false &&
  ['ekle', 'duzenle', 'sil', 'disaAktar', 'karar'].every((e) => Y.saglikIzin(e) === false),
  '20) K-03=A: sağlık okuma/yazma/silme/dışa aktarma/karar kapalı');

/* İşyeri ekleme yetkisi rol yükseltmez: müdür kendini yönetici yapamaz. */
oturum('u-osgb');
const mudurKendisi = D.al().kullanicilar.filter((k) => k.id === 'u-osgb')[0];
ok(mudurKendisi.rol === 'osgbMuduru' && Y.rolTanimi(mudurKendisi.rol).yonetir === false,
  '20) OSGB Müdürü hesabı yönetim yetkisi kazanmadı');

oturumKapat();
console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
process.exit(process.exitCode || 0);


