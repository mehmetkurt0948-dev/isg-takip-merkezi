/* İSG Takip Merkezi — rol yetkileri testi (2.29.0 / Aşama 4)
   Üretimin gerçek yetki fonksiyonları sınanır (hiçbir kod test için değiştirilmez).
   Senaryolar:
     1-6  Görüntüleyici: oluşturamaz/değiştiremez/silemez/talep açamaz/karar veremez/aktaramaz
     7-9  OSGB Müdürü: başka kurumu göremez, kayıt değiştiremez, onay kararı veremez
     10   Yönetici: atanmadığı işyerine erişemez
     11   Yönetici rolü tek başına A sınıfı uzmanlık vermez
     12   A sınıfı uzman görevlendirmesi doğru uygulanır (tek uzman → doğrudan yazma)
     13   Çok uzmanlı işyerinde B/C değişikliği onaya gider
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
      { kullaniciId: 'u-uzA', aktif: true }, { kullaniciId: 'u-uzBC', aktif: true }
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
fikstur.kullanicilar = [yonetici, sinirliYonetici, osgb, uzmanA, uzmanBC, goruntuleyici, sistemYon];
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
/* Onay kuyruğunda bekleyen sentetik talep (5, 9 ve 13. senaryolar için). */
oturum('u-uzBC');
const talepSayisiOnce = D.al().talepler.length;
D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Onay Bekleyen Kayıt' });
const bekleyenTalep = D.al().talepler[D.al().talepler.length - 1] || {};
Y.oturumKapat();
ok(D.al().talepler.length === talepSayisiOnce + 1 && bekleyenTalep.durum === 'bekliyor',
  '0) çok uzmanlı işyerinde yazma onay kuyruğuna düştü', String(bekleyenTalep.durum));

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
ok(a1Uzmanlar.join(',') === 'u-uzA,u-uzBC', '11) işyeri uzman listesi yalnız görevlendirilen uzmanlar',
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

/* ---------- 13) Çok uzmanlı işyerinde B sınıfı değişiklik onaya gider ---------- */
oturum('u-uzBC');
ok(Y.yazmaModu('is-a1') === 'talep' || Y.yazmaModu('is-a1') === 'onayli' ||
  Y.yazmaModu('is-a1') === 'eksik', '13) çok uzmanlı işyerinde yazma modu onay yoludur',
  Y.yazmaModu('is-a1'));
const talepOnce = D.al().talepler.length;
const talepSonuc = D.personelKaydet({ isyeriId: 'is-a1', adSoyad: 'Onaya Giden Kayıt' });
ok(D.al().talepler.length === talepOnce + 1, '13) B sınıfı değişikliği onay kuyruğuna girdi',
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

oturumKapat();
console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
process.exit(process.exitCode || 0);


