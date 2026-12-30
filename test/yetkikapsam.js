/* ISG Takip Merkezi - yetki kapsami ve saglik verisi izolasyonu testi.
   Uretimin kendi arayuzu (index.html + assets/js/*.js) jsdom icinde calistirilir;
   hicbir kod test icin degistirilmez. Sentetik veriyle su senaryolar denenir:
     1) OSGB Muduru saglik ekranini acar, kendi kurumunu gorur, yazamaz.
     2) Isyeri bazli yetkilendirilmis yonetici yalniz atandigi isyerini gorur.
     3) ASKI-1 / ASKI-2 gecisinde eski isyerinin kayitlari ekranda kalmaz.
     4) Kapsam disi dogrudan erisim (isyeri kimligi / kayit kimligi) reddedilir.
     5) Saglik goruntuleme izni ile yazma izni ayridir; izinsiz okuma denetlenir.
     6) Onay modeli, uzman sinifi esikleri ve tek uzman kurali bozulmaz.
     7) Yonetim yazma kapsami (2.27.0): yonetici yalniz atandigi isyerleri ve
        kurumu kapsaminda yazar; kendine "tum isyerleri" veremez; kurum acma,
        onay modeli ve sifirlama sistem geneli yetkiye baglidir.
     8) Beyan edilen kapsam ile fiili erisim ayni kaynaktan hesaplanir.
   Calistirma: node test/yetkikapsam.js */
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

/* 1) Uretim sayfasi hangi sirada yukluyorsa test de ayni sirayla yukler. */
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
if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const belge = pencere.document;

/* 2) Sentetik veri: iki kurum, uc isyeri (ASKI-1, ASKI-2, diger kurum),
   bes kullanici. Gercek kisi/kurum adi kullanilmaz.

   `yonetici` kurulum hesabidir ve kapsamsiz gelir (2.26.0); bu fikstur ona
   "tum isyerleri" yetkisini ACIKCA verir. Atamasiz yonetici senaryolari icin
   asagidaki `atamasizYonetici` kullanilir. */
const yonetici = ISG.YONETICI_HESAP()[0];
yonetici.tumIsyerleri = true;
const kisitliYonetici = {
  id: 'u-yon', adSoyad: 'Yonetici Kisitli', eposta: 'yon@test.local', sifre: '1234',
  rol: 'yonetici', isyerleri: ['isyeri-1'], tumIsyerleri: false, aktif: true
};
/* P0-B.2b (K-02=A): sağlık yazma/silme/dışa aktarma/erişim kararı yalnız
   geçerli belgeli İŞYERİ HEKİMİNE açıktır. Niteliksiz `yonetici` ve
   `kisitliYonetici` fikstürleri okuma/yönetim senaryoları için DEĞİŞTİRİLMEZ
   (nitelik: '' olarak kalır); sağlık yazma senaryoları bu ayrı sentetik hekim
   fikstürleriyle sınanır: nitelik + gelecek tarihli belge bitişi + kapsam. */
const hekim = {
  id: 'u-hekim', adSoyad: 'Isyeri Hekimi', eposta: 'hekim@test.local', sifre: '1234',
  rol: 'yonetici', nitelik: 'isyeriHekimi', hekimBelge: 'HK-TEST',
  belgeBitis: '2099-12-31', isyerleri: [], tumIsyerleri: true, aktif: true
};
const kisitliHekim = {
  id: 'u-hekim-k', adSoyad: 'Kisitli Isyeri Hekimi', eposta: 'hekimk@test.local', sifre: '1234',
  rol: 'yonetici', nitelik: 'isyeriHekimi', hekimBelge: 'HK-TEST-2',
  belgeBitis: '2099-12-31', isyerleri: ['isyeri-1'], tumIsyerleri: false, aktif: true
};
/* P0-B.2b (K-01=C): hedefli yazma kanıtı için sınıfı ve aktif görevlendirmesi
   olan isgUzmani hesabı. Sağlık okuma izni ayrı onaydan gelir; yazma yalnız
   hedefli kararla (sınıf + görevlendirme + açık erişim + kapsam) açılır. */
const uzmanK01 = {
  id: 'u-uz-k01', adSoyad: 'Isg Uzmani K01', eposta: 'uzk01@test.local', sifre: '1234',
  rol: 'yetkili', isyerleri: ['isyeri-1'], uzmanSinifi: 'A', nitelik: 'isgUzmani', aktif: true
};
const osgbMudur = {
  id: 'u-osgb', adSoyad: 'OSGB Muduru', eposta: 'osgb@test.local', sifre: '1234',
  rol: 'osgbMuduru', kurumId: 'kr-aski', isyerleri: [], aktif: true
};
const sistemYoneticisi = {
  id: 'u-sis', adSoyad: 'Sistem Yoneticisi', eposta: 'sistem@test.local', sifre: '1234',
  rol: 'sistemYoneticisi', kurumId: '', isyerleri: [], tumIsyerleri: false, aktif: true
};
const uzman = {
  id: 'u-uz', adSoyad: 'Uzman Kisi', eposta: 'uzman@test.local', sifre: '1234',
  rol: 'yetkili', isyerleri: ['isyeri-1'], uzmanSinifi: 'A', aktif: true
};
/* 2.26.0 senaryolari: atamasiz yonetici ve iki isyerine atanmis yonetici.
   Ikisi de sentetiktir; gercek hesap/veri kullanilmaz. */
const atamasizYonetici = {
  id: 'u-atamasiz', adSoyad: 'Atamasiz Yonetici', eposta: 'atamasiz@test.local', sifre: '1234',
  rol: 'yonetici', isyerleri: [], tumIsyerleri: false, aktif: true
};
const ikiIsyeriYoneticisi = {
  id: 'u-iki', adSoyad: 'Iki Isyeri Yoneticisi', eposta: 'iki@test.local', sifre: '1234',
  rol: 'yonetici', isyerleri: ['isyeri-1', 'isyeri-2'], tumIsyerleri: false, aktif: true
};

const baslangic = ISG.BOS_VERI();
baslangic.ayarlar.kurum = 'Test OSGB';
baslangic.kurumlar = [
  { id: 'kr-aski', ad: 'ASKI OSGB' },
  { id: 'kr-baska', ad: 'Baska OSGB' }
];
/* O-2: hedefli yazma çağrılarında hekim de aktif görevlendirme arar
   (sunucudaki `isg_hekim_yazabilir` paritesi). Hekim fikstürlerinin
   görevlendirmesi bu yüzden açıkça yazılır. */
baslangic.isyerleri = [
  { id: 'isyeri-1', ad: 'ASKI - 1', kurumId: 'kr-aski', tehlikeSinifi: 'Az Tehlikeli',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-uz', aktif: true }, { kullaniciId: 'u-uz-k01', aktif: true },
      { kullaniciId: 'u-hekim', aktif: true }, { kullaniciId: 'u-hekim-k', aktif: true }] },
  { id: 'isyeri-2', ad: 'ASKI - 2', kurumId: 'kr-aski', tehlikeSinifi: 'Az Tehlikeli',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-hekim', aktif: true }] },
  { id: 'isyeri-9', ad: 'Diger Kurum Isyeri', kurumId: 'kr-baska', tehlikeSinifi: 'Cok Tehlikeli',
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-hekim', aktif: true }] }
];
baslangic.personel = [
  { id: 'p1', sicil: 'S-1', adSoyad: 'Birinci Kisi', isyeriId: 'isyeri-1', gorev: 'Operator', aktif: true },
  { id: 'p2', sicil: 'S-2', adSoyad: 'Ikinci Kisi', isyeriId: 'isyeri-2', gorev: 'Depo', aktif: true },
  { id: 'p9', sicil: 'S-9', adSoyad: 'Dokuzuncu Kisi', isyeriId: 'isyeri-9', gorev: 'Bakim', aktif: true }
];
baslangic.kullanicilar = [yonetici, hekim, kisitliYonetici, kisitliHekim, osgbMudur,
  sistemYoneticisi, uzman, uzmanK01, atamasizYonetici, ikiIsyeriYoneticisi];
baslangic.denetim = [];
ISG.depo.geriYukle(baslangic);

/* yardimcilar */
function girisYap(kullanici) {
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  pencere.location.hash = '#saglik';
  ISG.yetki.oturumAc(kullanici);
  ISG.uygulama.girisSonrasi();
}
const saglikSayfasi = () => belge.querySelector('.saglik-sayfa');
const sayfaMetni = () => (saglikSayfasi() ? saglikSayfasi().textContent : '');
function kayitSatirlari() {
  return Array.prototype.slice.call(belge.querySelectorAll('#saglik-kayit-tablo > tbody > tr'))
    .filter((t) => String(t.className).indexOf('saglik-detay') < 0 && !t.querySelector('.bos-durum'));
}
function kisiSatirlari() {
  return Array.prototype.slice.call(belge.querySelectorAll('#saglik-kisi-tablo > tbody > tr'))
    .filter((t) => !t.querySelector('.bos-durum'));
}
function kayitEkle(personelId, isyeriId, tarih) {
  return ISG.saglikTakip.kaydet({
    personelId: personelId, isyeriId: isyeriId, tarih: tarih,
    doktor: 'Dr. Test', sonMuayene: 'Elverisli', calismaSesi: 'saha'
  });
}

(async function main() {
  /* Uygulama kendi acilisini (DOMContentLoaded -> baslat) tamamlasin: aksi
     halde gec gelen ilk cizim ekran durumunu sifirlar. */
  await new Promise((c) => setTimeout(c, 80));

  /* 3) K-02=A: sağlık kayıtlarını geçerli belgeli İŞYERİ HEKİMİ oluşturur;
     niteliksiz yönetici yalnız OKUR (yazma/silme/karar kapalıdır). */
  girisYap(hekim);
  kayitEkle('p1', 'isyeri-1', '2026-01-10');
  kayitEkle('p2', 'isyeri-2', '2026-01-11');
  kayitEkle('p9', 'isyeri-9', '2026-01-12');
  /* Eski/bozuk kayit: isyeri kimligi bos. Personelin isyerinden cozulur. */
  ISG.depo.saglikTakipKaydet({ id: 'sk-orphan-1', personelId: 'p1', tarih: '2025-12-01' });
  ISG.depo.saglikTakipKaydet({ id: 'sk-orphan-9', personelId: 'p9', tarih: '2025-12-02' });
  girisYap(yonetici);
  ok(ISG.saglikTakip.listele('', '').length === 5,
    'niteliksiz yönetici bütün sağlık kayıtlarını görür (K-02=A: okuma açık)');
  /* K-02=A ret kanıtı: niteliksiz yönetici (nitelik: '') yazamaz, silemez,
     dışa aktaramaz, erişim kararı veremez. Hekim niteliği bu fikstüre
     EKLENMEZ; kanıt aynı niteliksiz fikstürle üretilir. */
  const yonEklemeHatasi = hataMetni(() => kayitEkle('p1', 'isyeri-1', '2026-01-13'));
  ok(/yetkili işyeri hekimi/i.test(yonEklemeHatasi),
    'K-02=A: niteliksiz yönetici sağlık kaydı ekleyemez', yonEklemeHatasi);
  const yonSilmeHatasi = hataMetni(() => ISG.saglikTakip.sil('sk-orphan-1'));
  ok(/yetkili işyeri hekimi/i.test(yonSilmeHatasi),
    'K-02=A: niteliksiz yönetici sağlık kaydı silemez', yonSilmeHatasi);
  ok(ISG.yetki.saglikIzin('ekle') === false && ISG.yetki.saglikIzin('sil') === false &&
    ISG.yetki.saglikIzin('disaAktar') === false && ISG.yetki.saglikIzin('karar') === false,
    'K-02=A: niteliksiz yöneticinin sağlık yazma/silme/dışa aktarma/karar izni yok');
  girisYap(hekim);
  ok(ISG.depo.saglikTakipListe('', '').length === 5,
    'K-02=A: reddedilen yazma/silme kasaya işlemedi', String(ISG.depo.saglikTakipListe('', '').length));

  /* 3c) P0-B.2b K-01=C servis/UI kanıtı: hedefli `saglikIzin(eylem, isyeri)`
     sayesinde kapsam içi isgUzmani ONAYLI açık erişimle kayıt ekleyebilir;
     hedefsiz çağrı fail-closed kalır, silme/dışa aktarma/karar kapalıdır ve
     kapsam dışı işyerine yazamaz. Sentetik hesap/veri kullanılır. */
  girisYap(uzmanK01);
  ok(ISG.yetki.saglikIzin('ekle', 'isyeri-1') === true &&
    ISG.yetki.saglikIzin('duzenle', 'isyeri-1') === true &&
    ISG.yetki.saglikIzin('ekle') === false,
    'K-01=C: isgUzmani hedefli ekle/duzenle izinli, hedefsiz çağrı fail-closed');
  ok(ISG.yetki.saglikIzin('sil', 'isyeri-1') === false &&
    ISG.yetki.saglikIzin('disaAktar', 'isyeri-1') === false &&
    ISG.yetki.saglikIzin('karar', 'isyeri-1') === false,
    'K-01=C: isgUzmani silme/dışa aktarma/karar yapamaz');
  ok(ISG.yetki.saglikGoruntule() === false,
    'K-01=C: onaysız uzman okuyamaz (okuma kapsamı değişmedi)');
  const k01Talep = ISG.saglikTakip.erisimTalepEt();
  girisYap(hekim);
  ISG.depo.saglikErisimKarar(k01Talep.id, true);
  girisYap(uzmanK01);
  ok(ISG.yetki.saglikGoruntule() === true,
    'K-01=C: onaylı açık erişimle uzman okuyabiliyor');
  const k01KaydetHatasi = hataMetni(() => kayitEkle('p1', 'isyeri-1', '2026-04-01'));
  const k01Kayit = ISG.saglikTakip.listele('', '').filter((k) => k.tarih === '2026-04-01')[0] || null;
  ok(k01KaydetHatasi === '' && !!k01Kayit,
    'K-01=C: isgUzmani servisten hedefli kayıt ekleyebiliyor (P0-B.2b)', k01KaydetHatasi);
  ok(!!k01Kayit && k01Kayit.doktor === 'Dr. Test' && k01Kayit.isyeriId === 'isyeri-1',
    'K-01=C: kayıt hedef işyerine yazıldı, şifreleme hedefli karardan geçti');
  const k01SilHatasi = hataMetni(() => ISG.saglikTakip.sil(k01Kayit && k01Kayit.id));
  ok(/yetkili işyeri hekimi/i.test(k01SilHatasi),
    'K-01=C: isgUzmani kaydı silemiyor', k01SilHatasi);
  const k01KapsamHatasi = hataMetni(() => kayitEkle('p2', 'isyeri-2', '2026-04-02'));
  ok(/kapsamınızda değil/.test(k01KapsamHatasi),
    'K-01=C: isgUzmani kapsam dışı işyerine yazamıyor', k01KapsamHatasi);
  /* Arayüz kanıtı: tek işyerli hesapta hedef otomatik çözülür (seçili işyeri
     yoksa tek işyeri). Ekleme formu görünür; silme/dışa aktarma gizli kalır. */
  ISG.ui.kapsam = '';
  ISG.uygulama.ciz();
  ok(!!belge.getElementById('saglik-form') && !!belge.querySelector('[data-islem="saglik-yeni"]'),
    'K-01=C arayüz: isgUzmani yeni kayıt formunu görüyor (hedefli karar)');
  ok(!belge.querySelector('[data-islem="saglik-disa-aktar"]'),
    'K-01=C arayüz: dışa aktarma düğmesi isgUzmani için gizli');
  ok(!!belge.querySelector('[data-islem="saglik-duzenle"]') &&
    !belge.querySelector('[data-islem="saglik-sil"]'),
    'K-01=C arayüz: satırda Düzenle görünür, Sil gizli');
  /* Form gönderimi de aynı hedefli karardan geçer (arayüz uçtan uca). */
  const k01Form = belge.getElementById('saglik-form');
  if (k01Form) {
    k01Form.elements.personelId.value = 'p1';
    k01Form.elements.isyeriId.value = 'isyeri-1';
    k01Form.elements.tarih.value = '2026-04-03';
    k01Form.elements.doktor.value = 'Dr. UI';
    k01Form.elements.sonMuayene.value = 'UI form kaydi';
    k01Form.dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
  }
  const k01UiKayit = ISG.saglikTakip.listele('', '').filter((k) => k.tarih === '2026-04-03')[0] || null;
  ok(!!k01UiKayit, 'K-01=C arayüz: form gönderimi hedefli kararla kaydı yazdı');
  /* Kanıt kayıtları temizlenir: sonraki bölümlerin kayıt sayıları değişmesin. */
  girisYap(hekim);
  [k01Kayit && k01Kayit.id, k01UiKayit && k01UiKayit.id].forEach(function (id) {
    if (id) { ISG.depo.saglikTakipSil(id); }
  });
  ok(ISG.depo.saglikTakipListe('', '').length === 5,
    'K-01=C: kanıt kayıtları hekim tarafından silindi (taban 5 kayıt)');

  /* 4) Kapsam: yonetici rolu tek basina tum isyerlerine erisim VERMEZ. */
  girisYap(kisitliYonetici);
  ok(ISG.yetki.kapsam().length === 1 && ISG.yetki.kapsam()[0] === 'isyeri-1',
    'işyeri atanmış yönetici yalnız atandığı işyerini görür', ISG.yetki.kapsam().join(','));
  ok(ISG.yetki.tumunuGorur(ISG.yetki.oturum()) === false, 'yönetici rolü otomatik tüm işyerleri demek değil');
  ok(ISG.yetki.gorunum().isyerleri.length === 1, 'görünüm verisi de tek işyerine süzülüyor');
  ok(ISG.yetki.gorunum().personel.every((k) => k.isyeriId === 'isyeri-1'), 'personel listesi kapsam dışına çıkmıyor');
  const listeKisitli = ISG.saglikTakip.listele('', '');
  ok(listeKisitli.length === 2, 'kısıtlı yönetici 2 kayıt görür (isyeri-1 + kimliksiz eşleşen)', String(listeKisitli.length));
  ok(listeKisitli.every((k) => k.isyeriId === 'isyeri-1' || k.personelId === 'p1'),
    'kısıtlı yöneticiye başka işyerinin kaydı dönmüyor');
  const kapsamDisiHata = hataMetni(() => ISG.saglikTakip.listele('isyeri-2', ''));
  ok(/kapsamınızda değil/.test(kapsamDisiHata), 'kapsam dışı işyeri kimliğiyle liste istenemiyor', kapsamDisiHata);

  /* 5) Sistem Yoneticisi genel yonetim yetkisini korur; K-03: saglik verisi
     bu rolun kapsami DISINDADIR (okuma, yazma, disa aktarma, depo, kripto). */
  girisYap(sistemYoneticisi);
  ok(ISG.yetki.kapsam().length === 3, 'Sistem Yöneticisi bütün işyerlerini görür', String(ISG.yetki.kapsam().length));
  ok(ISG.yetki.yazmaModu('isyeri-9') === 'dogrudan', 'Sistem Yöneticisi doğrudan yazar');
  ok(ISG.yetki.saglikGoruntule() === false, 'K-03: Sistem Yöneticisi sağlık verisi göremez');
  ok(ISG.depo.saglikTakipListe('', '').length === 0,
    'K-03: doğrudan depo okuması Sistem Yöneticisine sağlık kaydı döndürmüyor');
  const sistemListeHatasi = hataMetni(() => ISG.saglikTakip.listele('', ''));
  ok(/sistem yöneticisi sağlık verilerine erişemez/i.test(sistemListeHatasi),
    'K-03: Sistem Yöneticisi sağlık listesini okuyamıyor (açık ret mesajı)', sistemListeHatasi);

  /* 6) OSGB Muduru: ekran acilir, goruntuleme izni ayri sorulur. */
  girisYap(osgbMudur);
  const menu = belge.querySelector('.menu-oge[data-sayfa="saglik"]');
  ok(!!menu && menu.hidden !== true, 'OSGB Müdürü Sağlık Takibi menüsünü görür');
  ok(!!saglikSayfasi(), 'OSGB Müdürü Sağlık Takibi ekranını açabilir');
  ok(sayfaMetni().indexOf('Sağlık verisi bu rolde kapalı') > -1 &&
    !belge.querySelector('[data-islem="saglik-erisim-talep"]'),
    'K-03=A: OSGB Müdürüne veri yerine "bu rolde kapalı" engel ekranı gösterilir; erişim talebi düğmesi sunulmaz');
  ok(kayitSatirlari().length === 0, 'onaysız OSGB Müdürü hiçbir sağlık satırı göremez');
  ok(ISG.yetki.kapsam().length === 2 && ISG.yetki.kapsam().indexOf('isyeri-9') < 0,
    'OSGB Müdürü yalnız kendi kurumunun işyerlerini kapsar', ISG.yetki.kapsam().join(','));
  ok(ISG.yetki.rolTanimi('osgbMuduru').yonetir === false, 'OSGB Müdürü yönetim yetkisi taşımaz');
  ok(ISG.yetki.yazmaModu('isyeri-1') === 'red', 'OSGB Müdürü yazma modunda reddedilir');
  const okumaHatasi = hataMetni(() => ISG.saglikTakip.listele('', ''));
  ok(/yönetici onayı/i.test(okumaHatasi), 'onaysız OSGB Müdürü sağlık verisi okuyamaz', okumaHatasi);
  const denetimVar = (ISG.depo.al().denetim || []).some((k) => k.tur === 'saglik-erisim' && k.kullaniciId === 'u-osgb');
  ok(denetimVar, 'yetkisiz sağlık erişim denemesi denetim izine yazıldı');
  const osgbYazmaHatasi = hataMetni(() => kayitEkle('p1', 'isyeri-1', '2026-02-01'));
  ok(ISG.depo.saglikTakipListe('', '').length === 0,
    'K-03: OSGB Müdürü doğrudan depo okumasıyla sağlık kaydı sayamıyor');
  const osgbSilmeHatasi = hataMetni(() => ISG.saglikTakip.sil('sk-orphan-1'));
  ok(/yetkili işyeri hekimi/i.test(osgbSilmeHatasi), 'OSGB Müdürü sağlık kaydı silemez', osgbSilmeHatasi);
  ok(ISG.depo.saglikTakipBul('sk-orphan-1') === null,
    'K-03: OSGB Müdürüne doğrudan kayıt kimliğiyle veri dönmüyor');
  girisYap(yonetici);
  ok(ISG.depo.saglikTakipListe('', '').length === 5,
    'OSGB Müdürünün kayıt denemesi depoya yazmadı (erişim talebine dönüştü)', osgbYazmaHatasi || 'kayıt yok');
  ok(ISG.depo.saglikTakipBul('sk-orphan-1') !== null, 'reddedilen silme kaydı bozmadı');
  girisYap(osgbMudur);
  ok(ISG.yetki.saglikIzin('disaAktar') === false, 'OSGB Müdürü sağlık verisini dışa aktaramaz');
  ok(ISG.yetki.saglikIzin('duzenle') === false && ISG.yetki.saglikIzin('sil') === false,
    'görüntüleme izni yazma izni sayılmıyor');

  /* 7) Yanlis kurum: baska kurumun isyerine kurum muduru erisemez. */
  ok(ISG.yetki.kapsamda('isyeri-9') === false, 'başka kurumun işyeri kapsam dışı');

  /* 8) B3 (S2): OSGB Müdürü sağlık verisine HİÇBİR yoldan erişemez.
     Yönetici onayıyla açılan erişim talebi bile bu rol için okuma açmaz: ret
     merkezi yetkilendirmede (yetki.js: saglikGoruntule) verilir; depo, sayım,
     detay ve çalışma kitabı kapıları aynı kararı kullanır. Talep/onay akışı
     kayıt üretmeye devam eder, veri açılmaz. Bütün hesaplar sentetiktir. */
  const talep = ISG.saglikTakip.erisimTalepEt();
  /* K-02=A: erişim talebine karar vermek de sağlık yazma/karar yetkisidir;
     yalnız geçerli belgeli işyeri hekimi onaylayabilir. */
  girisYap(hekim);
  ok(!!belge.querySelector('[data-islem="saglik-erisim-onay"]'), 'işyeri hekimi bekleyen erişim talebini görür');
  const onaylananTalep = ISG.saglikTakip.erisimKarar(talep.id, true);
  ok(!!onaylananTalep && onaylananTalep.durum === 'onaylandi',
    'OSGB Müdürünün erişim talebi onaylandı (akış bozulmadı)',
    onaylananTalep && onaylananTalep.durum);

  girisYap(osgbMudur);
  ok(ISG.depo.saglikErisimTalepleri().some((t) => t.durum === 'onaylandi'),
    'B3: onaylı talep kaydı gerçekten var (ret nedeni onay eksikliği değil)');
  ok(ISG.yetki.saglikGoruntule() === false,
    'B3: onaylı talebe rağmen OSGB Müdürü sağlık görüntüleme izni almaz');
  const osgbListeHatasi = hataMetni(() => ISG.saglikTakip.listele('', ''));
  ok(/yönetici onayı/i.test(osgbListeHatasi), 'B3: OSGB Müdürü sağlık listesini okuyamaz', osgbListeHatasi);
  ok(ISG.depo.saglikTakipListe('', '').length === 0,
    'B3: doğrudan depo listesi OSGB Müdürüne kayıt döndürmüyor');
  ok(ISG.depo.saglikTakipBul('sk-orphan-1') === null,
    'B3: doğrudan kayıt kimliğiyle detay okunamıyor');
  ok(ISG.depo.saglikTakipSay('p1') === 0 && ISG.depo.saglikTakipIsyeriSay('isyeri-1') === 0,
    'B3: kişi/işyeri sağlık kaydı sayımı sıfır dönüyor');
  ok(ISG.depo.saglikCalismaKitaplari().length === 0 &&
    ISG.depo.saglikCalismaKitabiBul('isyeri-1') === null &&
    ISG.depo.saglikCalismaKitabiEski() === null,
    'B3: çalışma kitabı okuma kapıları kapalı');
  ok(!!saglikSayfasi() && sayfaMetni().indexOf('Sağlık verisi bu rolde kapalı') > -1 && kayitSatirlari().length === 0,
    'B3: ekran veri yerine "bu rolde kapalı" der, hiçbir sağlık satırı basılmıyor');
  ok(!belge.querySelector('[data-islem="saglik-yeni"]') && !belge.querySelector('[data-islem="saglik-sil"]') &&
    !belge.querySelector('[data-islem="saglik-disa-aktar"]'),
    'B3: OSGB Müdürü ekranında yazma/aktarma düğmesi yok');

  /* 9) Isyeri degisimi: ASKI-1 -> ASKI-2 gecisinde eski kayitlar kalkar.
     B3 sonrası OSGB Müdürü sağlık ekranına veri basamadığı için bu akış iki
     işyerine atanmış YÖNETİCİ hesabıyla sınanır; kapsam (isyeri-1 + isyeri-2)
     ve ekran davranışı birebir aynıdır. */
  girisYap(ikiIsyeriYoneticisi);
  const kapsamKutusu = () => belge.getElementById('kapsam');
  ok(!!kapsamKutusu(), 'sağlık ekranında işyeri seçici var');
  ok(kapsamKutusu().querySelectorAll('option').length === 3,
    'seçicide yalnız yetkili işyerleri listelenir (tümü + 2 atanmış işyeri)',
    String(kapsamKutusu().querySelectorAll('option').length));
  kapsamKutusu().value = 'isyeri-1';
  kapsamKutusu().dispatchEvent(new pencere.Event('change', { bubbles: true }));
  const aski1Satir = kayitSatirlari().map((t) => t.textContent).join(' | ');
  ok(kayitSatirlari().length === 2, 'ASKI-1 seçilince yalnız ASKI-1 kayıtları listelenir', String(kayitSatirlari().length));
  ok(aski1Satir.indexOf('Birinci Kisi') > -1 && aski1Satir.indexOf('Ikinci Kisi') < 0,
    'ASKI-1 listesinde ASKI-2 personeli yok');
  ok(kisiSatirlari().length === 1 && kisiSatirlari()[0].textContent.indexOf('Birinci Kisi') > -1,
    'personel listesi de seçili işyerine süzülüyor');
  const ozetTablosu = belge.querySelector('#saglik-tarama-tablo');
  ok(!!ozetTablosu && ozetTablosu.textContent.indexOf('ASKI - 2') < 0, 'işyeri tarama özeti seçili işyerini aşmıyor');

  const oncekiSurum = ISG.ui.kapsamSurum;
  ISG.ui.acikSaglik = 'sk-x';
  ISG.ui.duzenleSaglik = 'sk-x';
  ISG.ui.saglikKisi = 'p1';
  kapsamKutusu().value = 'isyeri-2';
  kapsamKutusu().dispatchEvent(new pencere.Event('change', { bubbles: true }));
  const aski2Satir = kayitSatirlari().map((t) => t.textContent).join(' | ');
  ok(kayitSatirlari().length === 1, 'ASKI-2 seçilince yalnız ASKI-2 kaydı listelenir', String(kayitSatirlari().length));
  ok(aski2Satir.indexOf('Ikinci Kisi') > -1 && aski2Satir.indexOf('Birinci Kisi') < 0,
    'ASKI-1 personeli ekrandan tamamen kaldırıldı');
  ok(kisiSatirlari().length === 1 && kisiSatirlari()[0].textContent.indexOf('Ikinci Kisi') > -1,
    'seçili personel yeni işyerinde taşınmıyor');
  ok(ISG.ui.kapsamSurum > oncekiSurum, 'işyeri değişimi istek sürümünü artırıyor (geç yanıt koruması)');
  ok(ISG.ui.acikSaglik === '' && ISG.ui.duzenleSaglik === '' && ISG.ui.saglikKisi === '',
    'eski işyerinin açık kaydı/düzenlemesi/seçili personeli temizlendi');
  ok(ISG.ui.kapsam === 'isyeri-2', 'işyeri seçimi kapsam durumunda tutuluyor', 'kapsam=' + ISG.ui.kapsam);
  await new Promise((c) => setTimeout(c, 400));
  ok(ISG.ui.kapsam === 'isyeri-2', 'işyeri seçimi gecikmeli çizimden sonra korunuyor', 'kapsam=' + ISG.ui.kapsam);

  /* 10) Arama ve sayimlar isyeri sinirini asmaz. */
  const aramaKutusu = () => belge.querySelector('[data-ui="saglikArama"]');
  aramaKutusu().value = 'Birinci Kisi';
  aramaKutusu().dispatchEvent(new pencere.Event('input', { bubbles: true }));
  await new Promise((c) => setTimeout(c, 320));
  ok(kayitSatirlari().length === 0, 'ASKI-2 seçiliyken ASKI-1 personeli aranamaz',
    'kapsam=' + ISG.ui.kapsam + ' satır=' + kayitSatirlari().map((t) => t.textContent.trim().slice(0, 40)).join('/'));
  aramaKutusu().value = '';
  aramaKutusu().dispatchEvent(new pencere.Event('input', { bubbles: true }));
  await new Promise((c) => setTimeout(c, 320));
  const sekmeSayaci = belge.querySelector('.saglik-sayfa [data-sekme="tumu"] b');
  ok(!!sekmeSayaci && Number(String(sekmeSayaci.textContent).replace(/\D/g, '')) === 1,
    'sekme sayaçları seçili işyerinin kayıtlarını sayıyor',
    'kapsam=' + ISG.ui.kapsam + ' sayaç=' + (sekmeSayaci && sekmeSayaci.textContent) +
    ' satır=' + kayitSatirlari().length);

  /* 11) Dogrudan kayit kimligiyle erisim: kapsam disi silme reddedilir. */
  girisYap(yonetici);
  const disKayit = ISG.depo.saglikTakipListe('', '').filter((k) => k.isyeriId === 'isyeri-2')[0];
  /* K-02=A: sağlık silme ve yazma yetkisi yalnız hekimdedir; kapsam sınırı
     hekim fikstüründe de geçerlidir (isyeri-1 dışına yazma/silme reddedilir). */
  girisYap(kisitliHekim);
  const silmeHatasi = hataMetni(() => ISG.saglikTakip.sil(disKayit.id));
  ok(/kapsamınızda değil|yetkili işyeri hekimi/i.test(silmeHatasi),
    'kayıt kimliği bilinse de kapsam dışı kayıt silinemez', silmeHatasi);
  ok(ISG.depo.saglikTakipBul(disKayit.id) === null,
    'K-03: kapsam dışı kayıt kimliği bilinse de depodan okunamıyor');
  girisYap(yonetici);
  ok(ISG.depo.saglikTakipBul(disKayit.id) !== null, 'reddedilen silme kaydı bozmadı');
  girisYap(kisitliHekim);
  ok(ISG.yetki.saglikIzin('ekle') === true && ISG.yetki.saglikIzin('sil') === true,
    'kapsamlı işyeri hekimi sağlık yazma izinlerini koruyor');
  const disYazmaHatasi = hataMetni(() => kayitEkle('p2', 'isyeri-2', '2026-03-01'));
  ok(/kapsamınızda değil/.test(disYazmaHatasi), 'kapsam dışı işyerine sağlık kaydı yazılamaz', disYazmaHatasi);

  /* 12) URL ile dogrudan erisim: kapsam disi veri gorunmez. */
  pencere.location.hash = '#saglik';
  ISG.uygulama.ciz();
  const kisitliSatirlar = kayitSatirlari().map((t) => t.textContent).join(' | ');
  ok(kisitliSatirlar.indexOf('Ikinci Kisi') < 0, 'doğrudan #saglik adresi kapsam dışı kaydı göstermiyor');
  ok(ISG.yetki.gorunum().isyerleri.length === 1, 'adres değişimi kapsamı genişletmiyor');

  /* 13) Excel ciktisi kapsamla sinirli. */
  ISG.ui.kapsam = '';
  ISG.uygulama.ciz();
  const disaAktarimListesi = ISG.saglikTakip.listele(ISG.ui.kapsam || '', '');
  ok(disaAktarimListesi.every((k) => k.isyeriId === 'isyeri-1' || k.personelId === 'p1'),
    'Excel çıktısının kaynağı yalnız yetkili işyerinin kayıtları');
  const disaAktarimKapsamDisi = hataMetni(() => ISG.saglikTakip.listele('isyeri-2', ''));
  ok(/kapsamınızda değil/.test(disaAktarimKapsamDisi), 'kapsam dışı işyeri için Excel kaynağı istenemiyor', disaAktarimKapsamDisi);

  /* 14) Onay modeli ve uzman sinifi esikleri korunuyor.
     P0-A (2.30.0) + ASKİ 1 (8689450 / 85e5123): varsayilan model `isyeri`.
     Tehlike sinifi esigini karsilayan gorevli uzman DOGRUDAN yazar; acikca
     yazilan `rol` (bilincli geri donus) bu hakki elinden almaz, yalniz esigin
     ALTINDAKI yazimi talebe dusurur. Ayar bosaltilinca varsayilana donulur. */
  girisYap(yonetici);
  ok(ISG.yetki.onayEsigi('Cok Tehlikeli').join(',') === 'A', 'çok tehlikeli eşiği A');
  ok(ISG.yetki.onayEsigi('Tehlikeli').join(',') === 'A,B', 'tehlikeli eşiği A/B');
  ok(ISG.yetki.onayEsigi('Az Tehlikeli').join(',') === 'A,B,C', 'az tehlikeli eşiği A/B/C');
  ok(ISG.yetki.onayModeli() === 'isyeri', 'varsayılan onay modeli işyeri (P0-A)');
  girisYap(uzman);
  ok(ISG.yetki.yazmaModu('isyeri-1') === 'dogrudan', 'tek uzmanlı işyerinde yetkili uzman doğrudan yazıyor');
  ok(ISG.yetki.yazmaModu('isyeri-2') === 'kapsam-disi', 'atandığı olmayan işyeri kapsam dışı');
  girisYap(yonetici);
  ISG.depo.ayarKaydet({ onayModeli: 'rol' });
  ok(ISG.yetki.onayModeli() === 'rol', 'açık rol seçimi uyum modelini açıyor', ISG.yetki.onayModeli());
  girisYap(uzman);
  ok(ISG.yetki.yazmaModu('isyeri-1') === 'dogrudan',
    'rol modeli eşiği karşılayan uzmanı kuyruğa düşürmüyor (ASKİ 1)', ISG.yetki.yazmaModu('isyeri-1'));
  ok(ISG.yetki.yazmaModu('isyeri-2') === 'kapsam-disi', 'rol modelinde de işyeri sınırı korunuyor');
  girisYap(yonetici);
  ISG.depo.ayarKaydet({ onayModeli: 'isyeri' });
  girisYap(uzman);
  ok(ISG.yetki.yazmaModu('isyeri-1') === 'dogrudan', 'tek uzmanlı işyerinde doğrudan yazma kuralı korunuyor');
  girisYap(yonetici);
  ISG.depo.ayarKaydet({ onayModeli: '' });
  ok(ISG.yetki.onayModeli() === 'isyeri', 'ayar boşaltılınca varsayılan işyeri modeli dönüyor');

  /* 15) Yeniden giris: yetkiler kullanici kaydindan aynen okunur. */
  girisYap(kisitliYonetici);
  const yenidenKapsam = ISG.yetki.kapsam().join(',');
  girisYap(kisitliYonetici);
  ok(ISG.yetki.kapsam().join(',') === yenidenKapsam && yenidenKapsam === 'isyeri-1',
    'yeniden girişte işyeri yetkisi korunuyor', ISG.yetki.kapsam().join(','));
  ok(!ISG.ui.saglikKisi, 'yeni oturumda önceki seçimler devralınmıyor');

  /* 16) Calisma kitabi isyerine baglidir ve yalniz bagli isyerinde okunur.
     Regresyon: tek ortak kayit tutuldugunda ASKI-1 satirlari ASKI-2 gorunumunde
     okunuyordu; satirlar ayrica kasada duz metin duruyordu. */
  /* K-02=A: çalışma kitabı yazma/silme yetkisi işyeri hekimindedir. */
  girisYap(hekim);
  const kitapYaz = (isyeriId, ad, satirlar) => ISG.depo.saglikCalismaKitabiKaydet(isyeriId, {
    dosyaAdi: ad, yuklemeTarihi: new Date().toISOString(), yukleyen: 'u1',
    sifreli: ISG.saglikTakip.sifrele(JSON.stringify([{ ad: 'TAM LİSTE', satirlar: satirlar }]))
  });
  kitapYaz('isyeri-1', 'ASKI-1.xlsx', [
    ['Sicil', 'Ad Soyad', 'İşyeri', 'Sonuç'], ['S-1', 'Birinci Kisi', 'ASKI - 1', 'TESHIS-1']
  ]);
  kitapYaz('isyeri-2', 'ASKI-2.xlsx', [
    ['Sicil', 'Ad Soyad', 'İşyeri', 'Sonuç'],
    ['S-2', 'Ikinci Kisi', 'ASKI - 2', 'TESHIS-2'],
    ['S-9', 'Dokuzuncu Kisi', 'Diger Kurum Isyeri', 'TESHIS-9']
  ]);
  ok(ISG.depo.saglikCalismaKitaplari().length === 2, 'çalışma kitabı işyeri başına ayrı kayıt',
    String(ISG.depo.saglikCalismaKitaplari().length));
  const hamKasa = pencere.localStorage.getItem('isgtakip.saglik.kasa') || '';
  ok(hamKasa.indexOf('TESHIS-1') < 0 && hamKasa.indexOf('sg2:') > -1,
    'kitap satırları kasada düz metin durmuyor (şifreli gövde)');
  let yuklemeReddi = '';
  try { await ISG.saglikCalismaKitabi.oku({ name: 'x.xlsx' }, ''); }
  catch (hata) { yuklemeReddi = hata.message; }
  ok(/işyerine bağlanır/.test(yuklemeReddi), 'işyeri seçilmeden çalışma kitabı yüklenemez', yuklemeReddi);

  const kitapMetni = () => { const e = belge.querySelector('#saglik-kitap-tablo'); return e ? e.textContent : ''; };
  ISG.ui.kapsam = '';
  ISG.uygulama.ciz();
  ok(!belge.querySelector('#saglik-kitap-tablo'), 'işyeri seçilmeden kitap satırı basılmıyor');
  ok(!!belge.querySelector('#saglik-kitap-ozet'), 'işyeri seçilmeden yalnız kitap özeti gösteriliyor');
  ISG.ui.kapsam = 'isyeri-1';
  ISG.uygulama.ciz();
  ok(kitapMetni().indexOf('Birinci Kisi') > -1 && kitapMetni().indexOf('Ikinci Kisi') < 0,
    'ASKI-1 kitabı yalnız ASKI-1 satırını gösteriyor', kitapMetni().slice(0, 120));
  ISG.ui.kapsam = 'isyeri-2';
  ISG.uygulama.ciz();
  ok(kitapMetni().indexOf('Ikinci Kisi') > -1 && kitapMetni().indexOf('Birinci Kisi') < 0,
    'ASKI-2 kitabı ASKI-1 satırını göstermiyor', kitapMetni().slice(0, 120));
  ok(kitapMetni().indexOf('Dokuzuncu Kisi') < 0,
    'dosyaya karışan kapsam dışı işyeri satırı süzülüyor');

  /* 17) Kapsam disi isyerinin kitabi okunamaz; ozet de kapsami asmaz. */
  girisYap(kisitliYonetici);
  ok(ISG.saglikCalismaKitabi.kitap('isyeri-2') === null,
    'kapsam dışı işyerinin çalışma kitabı okunamıyor');
  ok(ISG.saglikCalismaKitabi.ozetListe().every((k) => k.isyeriId === 'isyeri-1'),
    'kitap özeti yetki kapsamını aşmıyor',
    ISG.saglikCalismaKitabi.ozetListe().map((k) => k.isyeriId).join(','));
  girisYap(osgbMudur);
  let mudurReddi = '';
  try { await ISG.saglikCalismaKitabi.oku({ name: 'y.xlsx' }, 'isyeri-1'); }
  catch (hata) { mudurReddi = hata.message; }
  ok(/yönetici onayı|yalnızca yönetici/i.test(mudurReddi), 'B3: OSGB Müdürü çalışma kitabı yükleyemez (görüntüleme izni yok)', mudurReddi);

  /* 18) Aktarilan personel: kayit eski isyerinde kalir, yenisine sizmaz.
     Sağlık kaydını yazan oturum işyeri hekimidir (K-02=A). */
  girisYap(hekim);
  ISG.depo.al().personel.push({ id: 'p3', sicil: 'S-3', adSoyad: 'Aktarilan Kisi', isyeriId: 'isyeri-1', aktif: true });
  ISG.depo.kaydet();
  ISG.depo.saglikTakipKaydet({ id: 'sk-transfer', personelId: 'p3', isyeriId: 'isyeri-2', tarih: '2026-03-03' });
  girisYap(kisitliYonetici);
  ok(!ISG.saglikTakip.listele('', '').some((k) => k.id === 'sk-transfer'),
    'aktarılan personelin ASKI-2 kaydı ASKI-1 yetkilisine görünmüyor',
    ISG.saglikTakip.listele('', '').map((k) => k.id + ':' + (k.isyeriId || 'BOSS')).join(','));

  /* 19) ROL ≠ KAPSAM (2.26.0): atamasız yönetici hiçbir işyerine erişemez.
     Bütün hesaplar sentetiktir. */
  console.log('\n19) Atamasız yönetici ve açık yetki kuralı');

  /* 19a) Eski `u1` istisnası ve "atamasız yönetici = tüm işyerleri" kuralı yok. */
  ok(ISG.YONETICI_HESAP()[0].tumIsyerleri !== true &&
    (ISG.YONETICI_HESAP()[0].isyerleri || []).length === 0,
    'kurulum hesabı kapsamsız gelir (u1 kaydına tumIsyerleri/işyeri yazılmaz)');
  ok(ISG.yetki.tumunuGorur({ kullaniciId: 'u1', rol: 'yonetici', isyerleri: [], tumIsyerleri: false }) === false,
    'eski u1 istisnası kaldırıldı: atamasız yönetici tüm işyerlerini görmüyor');
  ok(ISG.yetki.tumunuGorur({ kullaniciId: 'u1', rol: 'yonetici', isyerleri: [] }) === false,
    'tumIsyerleri alanı yoksa varsayılan erişim false');
  ok(ISG.yetki.tumunuGorur({ kullaniciId: 'u-x', rol: 'yonetici', isyerleri: [], tumIsyerleri: true }) === true,
    'açık "tüm işyerleri" yetkisi olan yönetici tüm işyerlerini görür');
  ok(ISG.yetki.rolTanimi('yonetici').tumIsyerleri === false,
    'yönetici rol tanımı kapsam iddia etmiyor (rol ≠ kapsam)');

  /* 19b) Atamasız yönetici: boş kapsam, veri yok, uyarı ekranı. */
  girisYap(atamasizYonetici);
  ISG.ui.kapsam = '';
  ok(ISG.yetki.kapsam().length === 0, 'atamasız yöneticinin kapsamı boş', ISG.yetki.kapsam().join(','));
  ok(ISG.yetki.atamaYok() === true, 'atamasız yönetici "atama yok" durumunda');
  ok(ISG.yetki.tumunuGorur(ISG.yetki.oturum()) === false, 'atamasız yönetici tüm işyerlerini görmüyor');
  ok(ISG.yetki.gorunum().isyerleri.length === 0 && ISG.yetki.gorunum().personel.length === 0,
    'atamasız yöneticiye işyeri/personel kaydı dönmüyor',
    'işyeri=' + ISG.yetki.gorunum().isyerleri.length + ' personel=' + ISG.yetki.gorunum().personel.length);
  ok((ISG.yetki.gorunum().atamaIsyerleri || []).length === 3,
    'atama seçenek listesi yine dolu (sistem kendini kilitlemiyor)',
    String((ISG.yetki.gorunum().atamaIsyerleri || []).length));

  /* 19c) Sağlık verisi: yönetim rolü tek başına okuma hakkı değil. */
  ok(ISG.yetki.saglikGoruntule() === false, 'atamasız yönetici sağlık verisi göremez');
  ok(ISG.yetki.saglikIzin('goruntule') === false && ISG.yetki.saglikIzin('ekle') === false,
    'atamasız yöneticide sağlık görüntüleme/yazma izni yok');
  const atamasizListeHatasi = hataMetni(() => ISG.saglikTakip.listele('', ''));
  ok(/yönetici onayı/i.test(atamasizListeHatasi), 'atamasız yönetici sağlık listesini okuyamıyor', atamasizListeHatasi);
  const saglikOncesi = (function () {
    girisYap(yonetici);
    return ISG.depo.saglikTakipListe('', '').length;
  })();
  girisYap(atamasizYonetici);
  ok(ISG.depo.saglikTakipListe('', '').length === 0,
    'K-03: atamasız yönetici doğrudan depo okumasıyla kayıt sayamıyor');
  const atamasizYazma = ISG.saglikTakip.kaydet({
    personelId: 'p1', isyeriId: 'isyeri-1', tarih: '2026-05-01', doktor: 'Dr. Test', sonMuayene: 'Elverisli', calismaSesi: 'saha'
  });
  ok(!!(atamasizYazma && atamasizYazma.id), 'izin yoksa istek erişim talebine dönüşüyor');
  girisYap(yonetici);
  ok(ISG.depo.saglikTakipListe('', '').length === saglikOncesi,
    'atamasız yöneticinin yazma denemesi depoya işlemedi',
    'öncesi=' + saglikOncesi + ' sonrası=' + ISG.depo.saglikTakipListe('', '').length);
  girisYap(atamasizYonetici);
  const atamasizDenetim = (ISG.depo.al().denetim || []).some(function (k) {
    return k.tur === 'saglik-erisim' && k.kullaniciId === 'u-atamasiz';
  });
  ok(atamasizDenetim, 'yetkisiz sağlık erişim denemesi denetim izine yazıldı');

  /* 19d) Doğrudan adres ve kayıt kimliğiyle erişim engellenir. */
  pencere.location.hash = '#saglik';
  ISG.uygulama.ciz();
  const atamasizMetin = String((belge.getElementById('gorunum') || {}).textContent || '');
  ok(/Henüz işyeri atamanız bulunmuyor/.test(atamasizMetin),
    'atamasız yöneticiye "işyeri atamanız bulunmuyor" uyarısı gösteriliyor', atamasizMetin.slice(0, 60));
  ok(/yetkili yönetici tarafından işyeri atamanız yapılmalıdır/.test(atamasizMetin),
    'uyarı metni onaylanan metinle aynı');
  ok(!belge.querySelector('.saglik-sayfa'), 'atamasız yöneticide sağlık ekranı hiç basılmıyor');
  pencere.location.hash = '#personel';
  ISG.uygulama.ciz();
  const personelMetni = String((belge.getElementById('gorunum') || {}).textContent || '');
  ok(/Henüz işyeri atamanız bulunmuyor/.test(personelMetni) && !belge.querySelector('.personel-blok'),
    'doğrudan #personel adresi de veri basmıyor');
  const atamasizKayitHatasi = hataMetni(() => ISG.saglikTakip.sil('sk-orphan-1'));
  ok(ISG.depo.saglikTakipBul('sk-orphan-1') === null,
    'K-03: kayıt kimliği bilinse de atamasız yöneticiye sağlık kaydı veri olarak dönmüyor', atamasizKayitHatasi);
  girisYap(yonetici);
  ok(ISG.depo.saglikTakipBul('sk-orphan-1') !== null, 'reddedilen silme kaydı bozmadı');
  girisYap(atamasizYonetici);
  const atamasizDogrudanYazma = hataMetni(() => ISG.depo.personelKaydet({
    id: 'p-kacak', adSoyad: 'Kacak Kisi', isyeriId: 'isyeri-2', sicil: 'S-X'
  }));
  ok(/kapsamınızda değil/.test(atamasizDogrudanYazma),
    'doğrudan depo yazımı atamasız yöneticide kapsam dışında reddediliyor', atamasizDogrudanYazma);

  /* 19e) Yönetim ekranı açık kalır: atama buradan yapılır. */
  pencere.location.hash = '#ekip';
  ISG.uygulama.ciz();
  const atamasizEkip = String((belge.getElementById('gorunum') || {}).textContent || '');
  ok(/İşyeri atamanız bulunmuyor/.test(atamasizEkip) && /Kullanıcılar ve yetkiler/.test(atamasizEkip),
    'kullanıcı yönetimi ekranı atamasız yöneticiye açık ve uyarı görünür');
  ok(belge.querySelector('[data-islem="kullanici-duzenle"]') !== null,
    'atamasız yönetici kullanıcı satırlarını düzenleyebiliyor (atama yolu açık)');
  /* Atama kutusu tam listeden gelir: atamasız yönetici kendine işyeri atayabilir. */
  belge.querySelector('[data-islem="kullanici-duzenle"]').click();
  const kullaniciKutulari = belge.querySelectorAll('#kullaniciIsyerleri .kullanici-isyeri');
  ok(kullaniciKutulari.length === 4,
    'kullanıcı formunda bütün işyerleri seçilebiliyor (3 işyeri + "tümü")', String(kullaniciKutulari.length));
  const kullaniciDiyalog = belge.getElementById('kullaniciDiyalog');
  if (kullaniciDiyalog && typeof kullaniciDiyalog.close === 'function' && kullaniciDiyalog.open) {
    kullaniciDiyalog.close();
  }
  pencere.location.hash = '#isyerleri';
  ISG.uygulama.ciz();
  ok(belge.querySelectorAll('.isyeri-kart').length === 0,
    'işyeri ekranı çökmeden açılıyor, kapsam dışı kart basılmıyor');

  /* 19f) Açıkça iki işyerine atanmış yönetici yalnız o iki işyerini görür. */
  girisYap(ikiIsyeriYoneticisi);
  ok(ISG.yetki.kapsam().length === 2 && ISG.yetki.kapsam().indexOf('isyeri-9') < 0 &&
    ISG.yetki.kapsam().indexOf('isyeri-1') > -1 && ISG.yetki.kapsam().indexOf('isyeri-2') > -1,
    'iki işyerine atanmış yönetici yalnız A ve B işyerlerini görür', ISG.yetki.kapsam().join(','));
  ok(ISG.yetki.atamaYok() === false, 'ataması olan yönetici "atama yok" durumunda değil');
  const ikiKapsamDisi = hataMetni(() => ISG.saglikTakip.listele('isyeri-9', ''));
  ok(/kapsamınızda değil/.test(ikiKapsamDisi), 'ataması olmayan işyerinin sağlık verisi istenemiyor', ikiKapsamDisi);

  /* 19g) R1 (2.28.0): tam veri içe aktarma yönetim kapsamıyla sınırlıdır.
     Sınırlı yönetici kapsam dışı işyeri/kurum içeren yedeği içe aktaramaz;
     kapsam içi yedek kabul edilir; ataması olmayan kurulum yöneticisi (kapsamı
     boş) yeni cihazda yedek geri yükleme yolunu korur. */
  const atamaOncesi = ISG.yetki.kapsam().join(',');
  const tamYedek = JSON.stringify(ISG.depo.al());
  const disariReddi = hataMetni(() => ISG.depo.iceAktar(tamYedek));
  ok(/yönetim kapsamınız dışındaki kayıtları içeriyor/.test(disariReddi),
    'sınırlı yönetici kapsam dışı kayıt içeren yedeği içe aktaramıyor', disariReddi);
  ok(ISG.yetki.kapsam().join(',') === atamaOncesi && ISG.depo.al().isyerleri.length === 3,
    'reddedilen içe aktarma depoyu değiştirmiyor', ISG.yetki.kapsam().join(','));

  const kapsamIciYedek = JSON.parse(tamYedek);
  kapsamIciYedek.isyerleri = (kapsamIciYedek.isyerleri || [])
    .filter(function (i) { return ['isyeri-1', 'isyeri-2'].indexOf(i.id) > -1; });
  kapsamIciYedek.kurumlar = (kapsamIciYedek.kurumlar || [])
    .filter(function (k) { return k.id === 'kr-aski'; });
  kapsamIciYedek.personel = (kapsamIciYedek.personel || [])
    .filter(function (p) { return ['isyeri-1', 'isyeri-2'].indexOf(p.isyeriId) > -1; });
  const kapsamIciHata = hataMetni(function () { ISG.depo.iceAktar(JSON.stringify(kapsamIciYedek)); });
  ok(!kapsamIciHata, 'kapsam içi yedek içe aktarılabiliyor', kapsamIciHata);
  ok(ISG.depo.al().isyerleri.length === 2 && ISG.depo.al().kurumlar.length === 1,
    'kapsam içi yedek depoya yazıldı',
    ISG.depo.al().isyerleri.length + ' işyeri / ' + ISG.depo.al().kurumlar.length + ' kurum');

  /* Sistem geneli yetkili sınırsızdır: tam yedeği geri yükler. */
  girisYap(sistemYoneticisi);
  const sistemIciHata = hataMetni(function () { ISG.depo.iceAktar(tamYedek); });
  ok(!sistemIciHata && ISG.depo.al().isyerleri.length === 3,
    'sistem geneli yetkili tam yedeği içe aktarabiliyor', sistemIciHata);

  /* Ataması olmayan kurulum yöneticisi: kapsamı boş olduğu için felaket
     kurtarma yolu (yeni cihaza yedek geri yükleme) açık kalır. */
  girisYap(atamasizYonetici);
  ok(ISG.yetki.kapsam().length === 0, 'kurulum yöneticisinin kapsamı boş');
  const kurtarmaHatasi = hataMetni(function () { ISG.depo.iceAktar(tamYedek); });
  ok(!kurtarmaHatasi, 'ataması olmayan yönetici yedeği geri yükleyebiliyor (kurtarma yolu)', kurtarmaHatasi);

  /* Yedek geri yükleme atamaları bozmuyor. */
  const bulutSonrasi = (ISG.depo.al().kullanicilar || []).filter(function (k) { return k.id === 'u-iki'; })[0];
  ok(!!bulutSonrasi && (bulutSonrasi.isyerleri || []).join(',') === 'isyeri-1,isyeri-2' &&
    bulutSonrasi.tumIsyerleri !== true,
    'içe aktarma sonrası atamalar korunuyor',
    bulutSonrasi ? (bulutSonrasi.isyerleri || []).join(',') : 'kayıt yok');
  girisYap(ikiIsyeriYoneticisi);
  ok(ISG.yetki.kapsam().join(',') === atamaOncesi,
    'yeniden girişte yetki kapsamı aynı yükleniyor', ISG.yetki.kapsam().join(','));

  /* 19h) Atama sonradan eklenirse yalnız atananlar, kaldırılırsa erişim biter. */
  girisYap(yonetici);
  const atamasizKayit = (ISG.depo.al().kullanicilar || []).filter(function (k) { return k.id === 'u-atamasiz'; })[0];
  ISG.depo.kullaniciKaydet(Object.assign({}, atamasizKayit, { isyerleri: ['isyeri-2'], tumIsyerleri: false }));
  girisYap(atamasizYonetici);
  ok(ISG.yetki.kapsam().join(',') === 'isyeri-2' && ISG.yetki.atamaYok() === false,
    'sonradan atanan işyeri erişimi açıyor', ISG.yetki.kapsam().join(','));
  ok(ISG.saglikTakip.listele('', '').every(function (k) { return k.isyeriId === 'isyeri-2'; }),
    'atanan işyeri dışındaki sağlık kaydı görünmüyor');

  girisYap(yonetici);
  const kisitliKayit = (ISG.depo.al().kullanicilar || []).filter(function (k) { return k.id === 'u-yon'; })[0];
  ISG.depo.kullaniciKaydet(Object.assign({}, kisitliKayit, { isyerleri: [], tumIsyerleri: false }));
  girisYap(kisitliYonetici);
  ok(ISG.yetki.kapsam().length === 0 && ISG.yetki.atamaYok() === true,
    'ataması kaldırılan kullanıcının erişimi sona eriyor', ISG.yetki.kapsam().join(','));
  ok(ISG.yetki.saglikGoruntule() === false, 'ataması kaldırılan kullanıcı sağlık verisi göremiyor');
  girisYap(yonetici);
  ISG.depo.kullaniciKaydet(Object.assign({}, kisitliKayit, { isyerleri: ['isyeri-1'], tumIsyerleri: false }));
  girisYap(kisitliYonetici);
  ok(ISG.yetki.kapsam().join(',') === 'isyeri-1', 'atama geri verilince erişim yeniden açılıyor');

  /* 19i) OSGB Müdürü ve Sistem Yöneticisi davranışları korunuyor. */
  girisYap(osgbMudur);
  ok(ISG.yetki.kapsam().length === 2 && ISG.yetki.kapsam().indexOf('isyeri-9') < 0 && ISG.yetki.atamaYok() === false,
    'OSGB Müdürü yalnız kendi kurumunun işyerlerini görür (atama aranmaz)', ISG.yetki.kapsam().join(','));
  ok(ISG.yetki.rolTanimi('osgbMuduru').saltOkunur === true && ISG.yetki.yazmaModu('isyeri-1') === 'red' &&
    ISG.yetki.saglikIzin('ekle') === false,
    'OSGB Müdürünün salt okunur yetkisi korunuyor');

  girisYap(sistemYoneticisi);
  ok(ISG.yetki.kapsam().length === 3 && ISG.yetki.izin('kullaniciKaydet') === true &&
    ISG.yetki.izin('isyeriKaydet') === true && ISG.yetki.yazmaModu('isyeri-9') === 'dogrudan',
    'Sistem Yöneticisinin sistem yönetimi işlevleri korunuyor');
  ok(ISG.yetki.saglikGoruntule() === false && ISG.yetki.saglikKapsam().tum === true,
    'K-03: Sistem Yöneticisi sağlık verisi göremez; saglikKapsam sözleşmesi değişmedi');
  ok(ISG.yetki.saglikKapsam().idler.length === ISG.yetki.kapsam().length,
    'sağlık kapsamı işyeri kapsamından bağımsız genişlemiyor');

  /* 19j) Onay mekanizması ve uzman sınıfı eşikleri değişmedi.
     P0-A: varsayılan model `isyeri`; yetkili uzman kendi sınıfı yettiğinde
     doğrudan yazar, işyeri sınırı aynen korunur. */
  ok(ISG.yetki.onayModeli() === 'isyeri', 'onay modeli varsayılanı (işyeri) korunuyor');
  ok(ISG.yetki.onayEsigi('Cok Tehlikeli').join(',') === 'A' &&
    ISG.yetki.onayEsigi('Tehlikeli').join(',') === 'A,B' &&
    ISG.yetki.onayEsigi('Az Tehlikeli').join(',') === 'A,B,C',
    'uzman sınıfı eşikleri değişmedi');
  girisYap(uzman);
  ok(ISG.yetki.yazmaModu('isyeri-1') === 'dogrudan' && ISG.yetki.yazmaModu('isyeri-2') === 'kapsam-disi',
    'uzman doğrudan yazıyor ve işyeri sınırı korunuyor');

  /* 20) Yönetim yazma kapsamı (P2): `yonetir` rolü sınırsız yazma demek değil.
     Bütün hesaplar ve kayıtlar sentetiktir; gerçek kullanıcı verisi kullanılmaz. */
  console.log('\n20) Yönetim yazma kapsamı (P2)');
  girisYap(kisitliYonetici);
  var yKapsam = ISG.yetki.yonetimKapsami();
  ok(yKapsam.yonetir === true && yKapsam.tum === false && yKapsam.isyerleri.join(',') === 'isyeri-1',
    'sınırlı yöneticinin yönetim kapsamı atandığı işyeri', yKapsam.isyerleri.join(','));
  ok(yKapsam.kurumlar.join(',') === 'kr-aski', 'yönetim kapsamı yalnız kendi kurumunu içerir', yKapsam.kurumlar.join(','));
  ok(ISG.yetki.yonetimIsyeriVar('isyeri-2') === false && ISG.yetki.yonetimKurumVar('kr-baska') === false,
    'kapsam dışı işyeri/kurum yönetim kapsamında değil');
  ok(ISG.yetki.izin('isyeriSil', 'isyeri-1') === true && ISG.yetki.izin('isyeriSil', 'isyeri-2') === false,
    'izin() yönetim işyeri hedefini kapsamla sınıyor');

  /* 20a) İşyeri yazmaları: kapsam dışı güncelleme, silme ve yeni kayıt reddedilir. */
  var disGuncelleme = hataMetni(function () { ISG.depo.isyeriKaydet({ id: 'isyeri-2', ad: 'Ele Gecirildi' }); });
  ok(/yönetim kapsamınızda değil/.test(disGuncelleme), 'kapsam dışı işyeri güncellenemez', disGuncelleme);
  ok(ISG.depo.al().isyerleri.filter(function (i) { return i.id === 'isyeri-2'; })[0].ad === 'ASKI - 2',
    'reddedilen güncelleme kaydı bozmadı');
  var disIsyeriSilme = hataMetni(function () { ISG.depo.isyeriSil('isyeri-2'); });
  ok(/yönetim kapsamınızda değil/.test(disIsyeriSilme), 'kapsam dışı işyeri silinemez', disIsyeriSilme);
  ok(!!ISG.depo.al().isyerleri.filter(function (i) { return i.id === 'isyeri-2'; })[0],
    'reddedilen silme kaydı bozmadı');
  var yabanciKurumIsyeri = hataMetni(function () {
    ISG.depo.isyeriKaydet({ ad: 'Baska Kurum Isyeri', kurumId: 'kr-baska' });
  });
  ok(/kurum yönetim kapsamınızda değil/.test(yabanciKurumIsyeri), 'kapsam dışı kurumda işyeri açılamaz', yabanciKurumIsyeri);
  var kurumsuzIsyeri = hataMetni(function () { ISG.depo.isyeriKaydet({ ad: 'Kurumsuz Isyeri' }); });
  ok(/kuruma bağlı/.test(kurumsuzIsyeri), 'sınırlı yönetici kurumsuz işyeri açamaz', kurumsuzIsyeri);
  ok(ISG.depo.al().isyerleri.length === 3, 'reddedilen denemeler işyeri sayısını değiştirmedi',
    String(ISG.depo.al().isyerleri.length));
  var kapsamIciGuncelleme = ISG.depo.isyeriKaydet({
    id: 'isyeri-1', ad: 'ASKI - 1', kurumId: 'kr-aski', tehlikeSinifi: 'Az Tehlikeli'
  });
  ok(!!kapsamIciGuncelleme && kapsamIciGuncelleme.id === 'isyeri-1', 'kapsam içi işyeri güncellenebiliyor');

  /* 20b) Kurum, global ayar ve sıfırlama yalnız sistem geneli yetkiye açıktır. */
  ok(ISG.yetki.izin('kurumKaydet') === false, 'sınırlı yöneticide kurum oluşturma izni yok');
  var kurumHatasi = hataMetni(function () { ISG.depo.kurumKaydet({ ad: 'Sizinti OSGB' }); });
  ok(/sistem geneli/.test(kurumHatasi), 'sınırlı yönetici kurum açamaz', kurumHatasi);
  var kurumSilmeHatasi = hataMetni(function () { ISG.depo.kurumSil('kr-baska'); });
  ok(/sistem geneli/.test(kurumSilmeHatasi), 'sınırlı yönetici kurum silemez', kurumSilmeHatasi);
  ok(ISG.depo.al().kurumlar.length === 2, 'kurum listesi değişmedi', String(ISG.depo.al().kurumlar.length));
  var ayarHatasi = hataMetni(function () { ISG.depo.ayarKaydet({ kurum: 'Ele Gecirildi OSGB' }); });
  ok(/sistem geneli/.test(ayarHatasi), 'kurum adı sınırlı yöneticide değiştirilemez', ayarHatasi);
  var onayModeliHatasi = hataMetni(function () { ISG.depo.ayarKaydet({ onayModeli: 'isyeri' }); });
  ok(/sistem geneli/.test(onayModeliHatasi), 'onay modeli sınırlı yöneticide değiştirilemez', onayModeliHatasi);
  ok(ISG.yetki.onayModeli() === 'isyeri', 'reddedilen ayar değişikliği modele işlemedi');
  var sifirlaHatasi = hataMetni(function () { ISG.depo.sifirla(); });
  ok(/sistem geneli/.test(sifirlaHatasi), 'tüm veriyi sıfırlama sınırlı yöneticide reddedilir', sifirlaHatasi);
  ok(ISG.depo.al().isyerleri.length === 3 && (ISG.depo.al().personel || []).length >= 3,
    'reddedilen sıfırlama veriyi silmedi');

  /* 20c) Kullanıcı yazmaları: ayrıcalık yükseltme ve kapsam dışı atama reddedilir. */
  var kendineTum = hataMetni(function () {
    ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-yon'), { tumIsyerleri: true }));
  });
  ok(/Tüm işyerleri/.test(kendineTum), 'sınırlı yönetici kendine "tüm işyerleri" veremez', kendineTum);
  ok(ISG.depo.kullaniciBul('u-yon').tumIsyerleri !== true, 'yetki yükseltme veriye yazılmadı');
  var kendineRol = hataMetni(function () {
    ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-yon'), { rol: 'sistemYoneticisi' }));
  });
  ok(/Kendi rolünüzü|Sistem Yöneticisi rolü/.test(kendineRol), 'kendi rolünü yükseltemez', kendineRol);
  var baskasinaSistem = hataMetni(function () {
    ISG.depo.kullaniciKaydet({
      id: '', adSoyad: 'Yeni Sistem', eposta: 'yeni.sistem@test.local', sifre: '1234',
      rol: 'sistemYoneticisi', isyerleri: ['isyeri-1'], aktif: true
    });
  });
  ok(/Sistem Yöneticisi rolü/.test(baskasinaSistem), 'sınırlı yönetici sistem yöneticisi atayamaz', baskasinaSistem);
  ok(!ISG.depo.kullaniciEpostaBul('yeni.sistem@test.local'), 'reddedilen hesap oluşmadı');
  var disIsyeriAtama = hataMetni(function () {
    ISG.depo.kullaniciKaydet({
      id: '', adSoyad: 'Kacak Uzman', eposta: 'kacak.uzman@test.local', sifre: '1234',
      rol: 'yetkili', isyerleri: ['isyeri-9'], uzmanSinifi: 'A', aktif: true
    });
  });
  ok(/yönetim kapsamınızda değil/.test(disIsyeriAtama), 'kapsam dışı işyerine atama yapılamaz', disIsyeriAtama);
  var kapsamIciAtama = ISG.depo.kullaniciKaydet({
    id: '', adSoyad: 'Kapsam Ici Uzman', eposta: 'kapsam.ici@test.local', sifre: '1234',
    rol: 'yetkili', isyerleri: ['isyeri-1'], uzmanSinifi: 'B', aktif: true
  });
  ok(!!kapsamIciAtama && !!kapsamIciAtama.id, 'kapsam içi atama yazılabiliyor');
  ok(ISG.yetki.kullaniciYonetimKapsaminda(kapsamIciAtama) === true, 'yeni hesap yönetim kapsamına girdi');
  var disKullaniciSilme = hataMetni(function () { ISG.depo.kullaniciSil('u-osgb'); });
  ok(/yönetim kapsamınızda değil/.test(disKullaniciSilme), 'kapsam dışı kullanıcı silinemez', disKullaniciSilme);
  ok(!!ISG.depo.kullaniciBul('u-osgb'), 'reddedilen silme hesabı bozmadı');

  /* 20d) Sistem geneli yetkili yönetici mevcut yetkilerini korur. */
  girisYap(yonetici);
  ok(ISG.yetki.yonetimKapsami().tum === true && ISG.yetki.izin('kurumKaydet') === true &&
    ISG.yetki.izin('sifirla') === true, 'sistem geneli yetkili yönetici yönetim yetkilerini koruyor');
  ok(ISG.depo.kurumKaydet({ id: 'kr-temiz', ad: 'Temizlik Kurumu' }).id === 'kr-temiz',
    'tam yetkili yönetici kurum açabiliyor');
  ISG.depo.kurumSil('kr-temiz');
  ISG.depo.kullaniciSil(kapsamIciAtama.id);
  ok(!ISG.depo.kullaniciEpostaBul('kapsam.ici@test.local'), 'test hesabı temizlendi');

  /* 21) Atamasız yönetici: yönetim sınırı ve kilitlenmeyen bootstrap.
     Atamasız yönetici kendi kapsamını alabilir; başkasına yetki veremez. */
  console.log('\n21) Atamasız yönetici ve yönetim sınırı');
  ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-atamasiz'),
    { isyerleri: [], tumIsyerleri: false }));
  girisYap(atamasizYonetici);
  ok(ISG.yetki.atamaYok() === true, 'atamasız yönetici yeniden atamasız durumda');
  var atamasizKapsam = ISG.yetki.yonetimKapsami();
  ok(atamasizKapsam.tum === false && atamasizKapsam.isyerleri.length === 0,
    'atamasız yöneticinin yönetim kapsamı boş', atamasizKapsam.isyerleri.join(','));
  var atamasizTum = hataMetni(function () {
    ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-atamasiz'), { tumIsyerleri: true }));
  });
  ok(/Tüm işyerleri/.test(atamasizTum), 'atamasız yönetici kendine "tüm işyerleri" veremez', atamasizTum);
  var atamasizBaska = hataMetni(function () {
    ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-uz'), { isyerleri: ['isyeri-1'] }));
  });
  ok(/yönetim kapsamınızda değil/.test(atamasizBaska), 'atamasız yönetici başka hesabı yönetemez', atamasizBaska);
  ok(ISG.depo.kullaniciBul('u-uz').isyerleri.join(',') === 'isyeri-1', 'reddedilen yönetim hesabı bozmadı');
  var atamasizKurum = hataMetni(function () { ISG.depo.kurumKaydet({ ad: 'Atamasiz OSGB' }); });
  ok(/sistem geneli/.test(atamasizKurum), 'atamasız yönetici kurum açamaz', atamasizKurum);
  var kendiAtama = ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-atamasiz'),
    { isyerleri: ['isyeri-1'], tumIsyerleri: false }));
  ok(!!kendiAtama && ISG.yetki.kapsam().join(',') === 'isyeri-1',
    'atamasız yönetici kendi kapsamını alabiliyor (sistem kilitlenmiyor)', ISG.yetki.kapsam().join(','));
  ok(ISG.yetki.kullaniciYonetimKapsaminda(ISG.depo.kullaniciBul('u-uz')) === true,
    'kapsam alınınca kapsamdaki hesaplar yönetilebiliyor');

  /* 21b) Son yönetici koruması: sistem kilitlenmez. */
  girisYap(yonetici);
  var hepsi = ISG.depo.al().kullanicilar;
  var oncekiAktif = hepsi.map(function (kisi) { return kisi.aktif; });
  hepsi.forEach(function (kisi) { if (kisi.id !== 'u1') { kisi.aktif = false; } });
  ok(ISG.yetki.sonYoneticiMi(ISG.depo.kullaniciBul('u1')) === true,
    'tek yönetici kalınca son yönetici koruması devreye girer');
  var sonSilme = hataMetni(function () { ISG.depo.kullaniciSil('u1'); });
  ok(/Son yönetici/.test(sonSilme), 'son yönetici hesabı silinemez', sonSilme);
  var sonPasif = hataMetni(function () {
    ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u1'), { aktif: false }));
  });
  ok(/Son yönetici/.test(sonPasif), 'son yönetici hesabı pasife alınamaz', sonPasif);
  /* Rol düşürmesi de kilitleme üretir: hesap açık kalır ama yönetim kalmaz. */
  var sonRol = hataMetni(function () {
    ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u1'), { rol: 'goruntuleyici' }));
  });
  ok(/Son yönetici/.test(sonRol), 'son yönetici hesabının rolü düşürülemez', sonRol);
  ok(ISG.depo.kullaniciBul('u1').rol === 'yonetici', 'reddedilen rol değişikliği kaydı bozmadı');

  hepsi.forEach(function (kisi, sira) { kisi.aktif = oncekiAktif[sira]; });
  ISG.depo.kaydet();
  ok(ISG.yetki.sonYoneticiMi(ISG.depo.kullaniciBul('u1')) === false,
    'diğer hesaplar geri açılınca koruma kalkıyor');
  ok(ISG.depo.kullaniciBul('u1') !== null && ISG.depo.kullaniciBul('u-sis').aktif !== false,
    'koruma testi hesapları bozmadı');

  /* 22) Sistem yönetimi ekranları (P3/P4/P5/P8).
     Ekranlar sentetik veriyle çizilir; hiçbir ağ/kayıt işlemi yapılmaz. */
  console.log('\n22) Sistem yönetimi ekranları (P3/P4/P5/P8)');
  girisYap(yonetici);
  ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-atamasiz'),
    { isyerleri: [], tumIsyerleri: false }));
  /* P3: atamasız yönetici sistem yönetimi ekranını açabilir (P2'yi kapatmak için). */
  girisYap(atamasizYonetici);
  pencere.location.hash = '#sistem';
  ISG.uygulama.ciz();
  var sistemMetni = String((belge.getElementById('gorunum') || {}).textContent || '');
  ok(/Sistem uyarıları ve hata durumları/.test(sistemMetni) && /Veri tutarlılığı/.test(sistemMetni),
    'atamasız yönetici sistem yönetimi ekranını açabiliyor (P3)', sistemMetni.slice(0, 70));
  ok(!/Henüz işyeri atamanız bulunmuyor/.test(sistemMetni),
    'sistem ekranı atama uyarısıyla kapanmıyor (P3)');

  /* P4: sınırlı yönetici kurum tablosunda yalnız kendi kurumunu görür. */
  girisYap(kisitliYonetici);
  pencere.location.hash = '#sistem';
  ISG.uygulama.ciz();
  sistemMetni = String((belge.getElementById('gorunum') || {}).textContent || '');
  ok(/ASKI OSGB/.test(sistemMetni) && !/Baska OSGB/.test(sistemMetni),
    'sistem ekranı kurum tablosu yönetim kapsamıyla sınırlı (P4)', sistemMetni.slice(0, 70));
  ok(!belge.querySelector('#gorunum [data-islem="sistem-kurum-kaydet"]'),
    'sınırlı yöneticide kurum oluşturma düğmesi yok');
  ok(ISG.yetki.yonetimVerisi().kurumlar.length === 1,
    'yönetim verisi tek kurum döndürüyor', String(ISG.yetki.yonetimVerisi().kurumlar.length));

  /* P5: kullanıcı listesi başka kurumun hesaplarını göstermez. */
  pencere.location.hash = '#ekip';
  ISG.uygulama.ciz();
  var ekipMetni = String((belge.getElementById('gorunum') || {}).textContent || '');
  var gorunenKullanicilar = ISG.yetki.yonetimVerisi().kullanicilar.map(function (k) { return k.id; }).sort();
  ok(gorunenKullanicilar.join(',') === 'u-hekim-k,u-iki,u-uz,u-uz-k01,u-yon',
    '#ekip yalnız yönetim kapsamındaki hesapları listeliyor (P5)', gorunenKullanicilar.join(','));
  ok(!/Dokuzuncu|sistem@test\.local|osgb@test\.local/.test(ekipMetni),
    '#ekip başka kurumun hesaplarını göstermiyor (P5)');
  ok(!/yonetici@ornek\.invalid/.test(ekipMetni), '#ekip kapsam dışı yönetici hesabını göstermiyor (P5)');

  /* P8: "Tüm işyerleri" yalnız fiilen tüm işyerlerine erişen hesapta yazılır. */
  var isaretliMudur = Object.assign({}, osgbMudur, { tumIsyerleri: true });
  var mudurMetni = ISG.yetki.kapsamMetni(isaretliMudur, ISG.depo.al());
  ok(!/^Tüm işyerleri/.test(mudurMetni), 'kurum kapsamlı rolde "tüm işyerleri" işareti metne yazılmıyor (P8)', mudurMetni);
  ok(/yok sayılır/.test(mudurMetni), 'yok sayılan işaret metinde açıkça belirtiliyor', mudurMetni);
  ok(ISG.yetki.kullaniciErisim(isaretliMudur).indexOf('isyeri-9') < 0,
    'işaret fiilî erişimi genişletmiyor');
  girisYap(yonetici);
  ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-osgb'), { tumIsyerleri: true }));
  pencere.location.hash = '#ekip';
  ISG.uygulama.ciz();
  var osgbSatiri = Array.prototype.slice.call(belge.querySelectorAll('#gorunum .kullanici-satir'))
    .filter(function (satir) { return /OSGB Muduru/.test(satir.textContent); })[0];
  ok(!!osgbSatiri && !/Tüm işyerleri/.test(osgbSatiri.textContent),
    '#ekip OSGB Müdürü satırında "Tüm işyerleri" yazmıyor (P8)',
    osgbSatiri ? osgbSatiri.textContent.slice(0, 80) : 'satır yok');
  ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-osgb'), { tumIsyerleri: false }));

  /* 22b) Yeni ekranlar: kullanıcı ayrıntısı, işyeri ayrıntısı, işlem geçmişi,
     veri tutarlılığı ve erişim ≠ görevlendirme bloğu çiziliyor. */
  pencere.location.hash = '#sistem';
  ISG.uygulama.ciz();
  var detayDugme = belge.querySelector('#gorunum [data-islem="sistem-kullanici-detay"]');
  ok(!!detayDugme, 'sistem ekranında kullanıcı ayrıntısı düğmesi var');
  if (detayDugme) {
    detayDugme.click();
    var panel = belge.getElementById('sistemKullaniciDetay');
    ok(!!panel, 'kullanıcı ayrıntısı paneli açıldı');
    if (panel) {
      var panelMetni = panel.textContent;
      ok(/Beyan edilen kapsam/.test(panelMetni) && /Fiilî erişim/.test(panelMetni) &&
        /Onay yetkilisi olduğu işyerleri/.test(panelMetni),
        'ayrıntı paneli beyan ile fiilî erişimi ayrı gösteriyor', panelMetni.slice(0, 60));
      panel.querySelector('[data-islem="sistem-kullanici-detay"]').click();
      ok(!belge.getElementById('sistemKullaniciDetay'), 'kullanıcı ayrıntısı paneli kapatılabiliyor');
    }
  }
  var isyeriDetayDugme = belge.querySelector('#gorunum [data-islem="sistem-isyeri-detay"]');
  ok(!!isyeriDetayDugme, 'sistem ekranında işyeri ayrıntısı düğmesi var');
  if (isyeriDetayDugme) {
    isyeriDetayDugme.click();
    ok(!!belge.getElementById('sistemIsyeriDetay'), 'işyeri ayrıntısı paneli açıldı');
    belge.querySelector('#sistemIsyeriDetay [data-islem="sistem-isyeri-detay"]').click();
    ok(!belge.getElementById('sistemIsyeriDetay'), 'işyeri ayrıntısı paneli kapatılabiliyor');
  }
  var sonMetin = String((belge.getElementById('gorunum') || {}).textContent || '');
  ok(/İşlem geçmişi/.test(sonMetin), 'işlem geçmişi bölümü çiziliyor');
  ok(/Veri tutarlılığı/.test(sonMetin), 'veri tutarlılığı bölümü çiziliyor');
  ok(/Erişim ve görevlendirme ayrımı/.test(sonMetin), 'erişim ve görevlendirme ayrımı bölümü çiziliyor');
  ok(/Rol yetkileri/.test(sonMetin) && /Onay yetkilisi eksik işyerleri/.test(sonMetin),
    'mevcut sistem yönetimi bölümleri korunuyor');

  /* 23) Beyan edilen kapsam ile fiilî erişim tek kaynaktan hesaplanır. */
  console.log('\n23) Beyan edilen kapsam = fiilî erişim');
  girisYap(kisitliYonetici);
  ok(ISG.yetki.kapsam().join(',') === ISG.yetki.kullaniciErisim(ISG.yetki.oturum()).join(','),
    'oturum kapsamı ile kullanıcı erişimi aynı sonucu veriyor', ISG.yetki.kapsam().join(','));
  girisYap(ikiIsyeriYoneticisi);
  ok(ISG.yetki.kapsam().join(',') ===
    ISG.yetki.kullaniciErisim(ISG.depo.kullaniciBul('u-iki')).join(','),
    'iki işyerli yöneticide iki hesap aynı', ISG.yetki.kapsam().join(','));
  girisYap(osgbMudur);
  ok(ISG.yetki.kapsam().join(',') ===
    ISG.yetki.kullaniciErisim(ISG.depo.kullaniciBul('u-osgb')).join(','),
    'kurum kapsamlı rolde iki hesap aynı', ISG.yetki.kapsam().join(','));
  girisYap(yonetici);
  ok(ISG.yetki.kapsam().length === ISG.yetki.kullaniciErisim(ISG.depo.kullaniciBul('u1')).length,
    'açık "tüm işyerleri" yetkisinde iki hesap aynı');
  /* Silinmiş işyerine kalan atama erişim üretmez (beyan ≠ fiilî erişim). */
  ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-iki'),
    { isyerleri: ['isyeri-1', 'isyeri-2', 'iy-silinmis'] }));
  ok(ISG.yetki.kullaniciErisim(ISG.depo.kullaniciBul('u-iki')).join(',') === 'isyeri-1,isyeri-2',
    'silinmiş işyerine atama erişim üretmiyor',
    ISG.yetki.kullaniciErisim(ISG.depo.kullaniciBul('u-iki')).join(','));
  ok(/silinmiş işyeri/.test(ISG.yetki.kapsamMetni(ISG.depo.kullaniciBul('u-iki'), ISG.depo.al())),
    'beyan metni silinmiş işyerini işaretliyor');
  ISG.depo.kullaniciKaydet(Object.assign({}, ISG.depo.kullaniciBul('u-iki'),
    { isyerleri: ['isyeri-1', 'isyeri-2'] }));
  ok(ISG.yetki.kullaniciErisim(ISG.depo.kullaniciBul('u-iki')).join(',') === 'isyeri-1,isyeri-2',
    'temizlik sonrası atama korunuyor');

  /* 24) Şifre değiştirme sınırı (2.27.0).
     `depo.sifreGuncelle` alt seviye mutatördür; şifreyi düz metin yazdığı için
     oturum ve kapsam denetiminden geçmelidir. Oturumsuz meşru yol şifre
     sıfırlamadır (bkz. tools/kontrol.js 12d bölümü). */
  console.log('\n24) Şifre değiştirme sınırı');
  const uzmanEposta = 'uzman@test.local';
  const uzmanSifreOnce = ISG.depo.kullaniciEpostaBul(uzmanEposta).sifre;
  if (ISG.yetki.oturum()) { ISG.yetki.oturumKapat(); }
  const oturumsuzSifre = hataMetni(() => ISG.depo.sifreGuncelle(uzmanEposta, 'ele-gecirildi'));
  ok(/oturum/i.test(oturumsuzSifre) && ISG.depo.kullaniciEpostaBul(uzmanEposta).sifre === uzmanSifreOnce,
    'oturum yokken şifre değiştirme reddediliyor ve veri değişmiyor', oturumsuzSifre);

  girisYap(kisitliYonetici);
  const kapsamDisiSifre = hataMetni(() => ISG.depo.sifreGuncelle('sistem@test.local', 'ele-gecirildi'));
  ok(/sistem geneli/.test(kapsamDisiSifre) &&
    ISG.depo.kullaniciEpostaBul('sistem@test.local').sifre === '1234',
    'sınırlı yönetici başka hesabın şifresini değiştiremiyor', kapsamDisiSifre);
  const kendiSifre = ISG.depo.sifreGuncelle('yon@test.local', 'kendi-yeni-1');
  ok(!!kendiSifre && kendiSifre.sifre === 'kendi-yeni-1',
    'oturum sahibi kendi şifresini değiştirebiliyor');
  ISG.depo.sifreGuncelle('yon@test.local', '1234');
  ok(ISG.yetki.denetimListe().some(function (kayit) { return kayit.islem === 'sifreGuncelle'; }),
    'şifre değişikliği denetim izine yazılıyor');

  girisYap(sistemYoneticisi);
  const destekSifre = ISG.depo.sifreGuncelle(uzmanEposta, 'destek-yeni-2');
  ok(!!destekSifre && destekSifre.sifre === 'destek-yeni-2',
    'sistem geneli yetkili yönetici destek amacıyla şifre değiştirebiliyor');
  ISG.depo.sifreGuncelle(uzmanEposta, uzmanSifreOnce);
  ok(ISG.giris.kullaniciDogrula(uzmanEposta, uzmanSifreOnce).id === 'u-uz',
    'geri alınan şifreyle giriş doğrulaması çalışıyor');

  /* 21) K-03: Sistem Yöneticisinin sağlık verisi erişimi KAPALIDIR.
     Sağlık verisi özel nitelikli kişisel veridir; sistem yönetimi bu veriye
     dönüşmez. Denenen yollar: liste, depo (liste/arama/sayım), kripto API,
     çalışma kitabı, erişim talebi/kararı ve Excel çıktısı. Bütün hesaplar ve
     kayıtlar sentetiktir; gerçek sağlık verisi kullanılmaz. */
  console.log('\n21) K-03: sistem yöneticisi sağlık verisi kapsamı dışında');
  girisYap(sistemYoneticisi);
  ok(ISG.yetki.saglikGoruntule() === false, 'sağlık görüntüleme izni kapalı');
  const sistemSaglikIzinleri = ISG.yetki.saglikIzin();
  ok(sistemSaglikIzinleri.goruntule === false && sistemSaglikIzinleri.ekle === false &&
    sistemSaglikIzinleri.duzenle === false && sistemSaglikIzinleri.sil === false &&
    sistemSaglikIzinleri.disaAktar === false && sistemSaglikIzinleri.karar === false,
    'bütün sağlık izinleri kapalı', JSON.stringify(sistemSaglikIzinleri));
  ok(ISG.depo.saglikTakipListe('', '').length === 0, 'depo listesi boş dönüyor');
  ok(ISG.depo.saglikTakipBul('sk-orphan-1') === null, 'depo kayıt araması boş dönüyor');
  ok(ISG.depo.saglikTakipSay('p1') === 0 && ISG.depo.saglikTakipIsyeriSay('isyeri-1') === 0,
    'kişi/işyeri sayımı sıfır dönüyor');
  ok(ISG.depo.saglikCalismaKitaplari().length === 0 &&
    ISG.depo.saglikCalismaKitabiBul('isyeri-1') === null &&
    ISG.depo.saglikCalismaKitabiEski() === null,
    'çalışma kitabı okuma kapıları kapalı');
  let sistemCozHatasi = '';
  try { ISG.saglikTakip.coz('sg2:AAA'); } catch (hata) { sistemCozHatasi = hata.message; }
  ok(/görüntüleme yetkisi/i.test(sistemCozHatasi), 'şifre çözme yetkisiz hesaba kapalı', sistemCozHatasi);
  let sistemSifreleHatasi = '';
  try { ISG.saglikTakip.sifrele('K-03 gizli metin'); } catch (hata) { sistemSifreleHatasi = hata.message; }
  ok(/yetkili yönetici/i.test(sistemSifreleHatasi), 'şifreleme yetkisiz hesaba kapalı', sistemSifreleHatasi);
  const sistemYazmaHatasi = hataMetni(() => ISG.depo.saglikTakipKaydet({
    id: 'sk-k03', personelId: 'p1', isyeriId: 'isyeri-1'
  }));
  ok(/Sistem yöneticisi sağlık verilerini değiştiremez/i.test(sistemYazmaHatasi),
    'depo yazma reddedildi', sistemYazmaHatasi);
  const sistemSilmeHatasi = hataMetni(() => ISG.depo.saglikTakipSil('sk-orphan-1'));
  ok(/Sistem yöneticisi sağlık verilerini değiştiremez/i.test(sistemSilmeHatasi),
    'depo silme reddedildi', sistemSilmeHatasi);
  const sistemApiYazma = hataMetni(() => ISG.saglikTakip.kaydet({
    personelId: 'p1', isyeriId: 'isyeri-1', tarih: '2026-06-01', doktor: 'Dr. Test', sonMuayene: 'Elverisli'
  }));
  ok(/Sistem yöneticisi sağlık verilerini değiştiremez/i.test(sistemApiYazma),
    'arayüz yazma API reddedildi (talebe dönüşmüyor)', sistemApiYazma);
  const sistemApiSilme = hataMetni(() => ISG.saglikTakip.sil('sk-orphan-1'));
  ok(/Sistem yöneticisi sağlık verilerini değiştiremez/i.test(sistemApiSilme),
    'arayüz silme API reddedildi', sistemApiSilme);
  const sistemTalepHatasi = hataMetni(() => ISG.saglikTakip.erisimTalepEt());
  ok(/erişimi talep edemez/i.test(sistemTalepHatasi), 'erişim talebi reddedildi', sistemTalepHatasi);
  const sistemKitapHatasi = hataMetni(() => ISG.depo.saglikCalismaKitabiKaydet('isyeri-1', { sifreli: 'x' }));
  ok(/Sistem yöneticisi sağlık verilerini değiştiremez/i.test(sistemKitapHatasi),
    'çalışma kitabı yazma reddedildi', sistemKitapHatasi);
  const sistemDisaHatasi = hataMetni(() => ISG.saglikToplu.disaAktar('k03.xlsx', [], []));
  ok(/dışa aktarma yetkiniz yok/i.test(sistemDisaHatasi), 'Excel dışa aktarma reddedildi', sistemDisaHatasi);
  const sistemDenetim = (ISG.depo.al().denetim || []).filter((k) =>
    k.tur === 'saglik-erisim' && k.kullaniciId === 'u-sis');
  ok(sistemDenetim.length > 0, 'reddedilen denemeler denetim izine yazıldı', String(sistemDenetim.length));
  pencere.location.hash = '#saglik';
  ISG.uygulama.ciz();
  const sistemSaglikMetni = String((belge.getElementById('gorunum') || {}).textContent || '');
  ok(/Sağlık verisi bu rolde kapalı/.test(sistemSaglikMetni),
    'ekranda "sağlık verisi bu rolde kapalı" uyarısı gösteriliyor', sistemSaglikMetni.slice(0, 60));
  ok(!belge.querySelector('[data-islem="saglik-erisim-talep"]'),
    'sistem yöneticisine erişim talebi düğmesi sunulmuyor');
  ok(kayitSatirlari().length === 0, 'hiçbir sağlık satırı basılmıyor');

  /* 21a) Yetkisi olan hesaplarda K-03 öncesi davranış korunuyor. P0-B.2b:
     sağlık yazma/aktarma/karar yetkisi geçerli belgeli işyeri hekimindedir. */
  girisYap(hekim);
  ok(ISG.yetki.saglikGoruntule() === true && ISG.yetki.saglikIzin('disaAktar') === true,
    'işyeri hekimi sağlık izinlerini koruyor');
  ok(ISG.depo.saglikTakipListe('', '').length > 0 && ISG.saglikTakip.listele('', '').length > 0,
    'işyeri hekimi depodan ve listeden okuyabiliyor');
  ok(/^sg2:/.test(ISG.saglikTakip.sifrele('K-03 metni')) &&
    ISG.saglikTakip.coz(ISG.saglikTakip.sifrele('K-03 metni')) === 'K-03 metni',
    'işyeri hekimi şifreleme/çözme turunu kullanabiliyor');
  ok(ISG.depo.saglikTakipBul('sk-orphan-1') !== null,
    'sistem yöneticisinin reddettiği silme kaydı bozmadı');
  ok(ISG.depo.saglikErisimTalepleri().length >= 1, 'işyeri hekimi erişim taleplerini görüyor');
  girisYap(yonetici);
  ok(ISG.yetki.saglikGoruntule() === true && ISG.yetki.saglikIzin('disaAktar') === false &&
    ISG.yetki.saglikIzin('ekle') === false,
    'K-02=A: niteliksiz yönetici okumaya devam eder, yazma/dışa aktarma izni yok');

  /* 21b) Erişim talebi kendi kendini onaylayamaz (yetki yükseltme kapalı).
     Karar yetkisi işyeri hekimindedir (K-02=A): hekim kendi talebine karar
     veremez, talep 'bekliyor' kalır. */
  girisYap(hekim);
  const kendiTalep = ISG.saglikTakip.erisimTalepEt();
  const kendiKararHatasi = hataMetni(() => ISG.depo.saglikErisimKarar(kendiTalep.id, true));
  ok(/Kendi sağlık erişim talebinize karar veremezsiniz/i.test(kendiKararHatasi),
    'işyeri hekimi kendi erişim talebine karar veremiyor', kendiKararHatasi);
  const kendiTalepDurum = ISG.depo.saglikErisimTalepleri().filter((t) => t.id === kendiTalep.id)[0];
  ok(!!kendiTalepDurum && kendiTalepDurum.durum === 'bekliyor' && !kendiTalepDurum.kararTarihi,
    'kendi talebini onaylayamayınca talep durumu değişmiyor', kendiTalepDurum && kendiTalepDurum.durum);
  girisYap(atamasizYonetici);
  ok(ISG.yetki.saglikGoruntule() === false, 'kapsamsız niteliksiz yönetici sağlık izni almıyor');

  /* 21c) Yetkili (uzman) karar veremez ve yalnız kendi talebini görür. */
  girisYap(uzman);
  const uzmanKararHatasi = hataMetni(() => ISG.depo.saglikErisimKarar('sa-1', true));
  ok(/yetkili işyeri hekimi/i.test(uzmanKararHatasi), 'yetkili erişim kararı veremiyor', uzmanKararHatasi);
  ok(ISG.depo.saglikErisimTalepleri().every((t) => t.kullaniciId === 'u-uz'),
    'yetkili başka hesabın erişim talebini göremiyor');

  /* 21d) P0 (Nekko bulgusu): erişim talebi listesi/kararı `yonetir` yetkisine
     dayanıyordu; sistem yöneticisi de `yonetir` taşıdığı için talep listesini
     görebiliyor ve BAŞKA hesabın talebine karar vererek sağlık erişimi
     açabiliyordu. Bu blok kontrolü servis, depo ve arayüz katmanlarında ayrı
     ayrı sınar: (a) liste kapalı, (b) onay/ret kararı kapalı, (c) ret hâlinde
     talebin durumu değişmiyor, (d) denetim izine talep içeriği yazılmıyor,
     (e) sağlık dışı `yonetir` yetkileri ve yetkili yöneticinin karar akışı
     korunuyor. Bütün hesaplar/kayıtlar sentetiktir. */
  console.log('\n21d) P0: sistem yöneticisi erişim talebi karar akışının dışında');
  girisYap(uzman);
  const p0BekleyenTalep = ISG.saglikTakip.erisimTalepEt();
  ok(!!p0BekleyenTalep && p0BekleyenTalep.durum === 'bekliyor' &&
    p0BekleyenTalep.kullaniciId === 'u-uz',
    'başka hesabın bekleyen erişim talebi hazır', p0BekleyenTalep && p0BekleyenTalep.id);

  girisYap(sistemYoneticisi);
  const oncekiDenetimIdleri = new Set((ISG.depo.al().denetim || []).map((k) => k.id));
  ok(ISG.depo.saglikErisimTalepleri().length === 0,
    'P0: sistem yöneticisi depodan talep listesi alamıyor (boş dönüyor)');
  const p0ListeHatasi = hataMetni(() => ISG.saglikTakip.erisimTalepleri());
  ok(/Sistem yöneticisi sağlık erişim taleplerini göremez/i.test(p0ListeHatasi),
    'P0: sistem yöneticisi servisten talep listesi okuyamıyor', p0ListeHatasi);
  const p0ServisOnayHatasi = hataMetni(() => ISG.saglikTakip.erisimKarar(p0BekleyenTalep.id, true));
  ok(/Sistem yöneticisi sağlık erişim taleplerine karar veremez/i.test(p0ServisOnayHatasi),
    'P0: sistem yöneticisi servisten onay veremiyor', p0ServisOnayHatasi);
  const p0DepoOnayHatasi = hataMetni(() => ISG.depo.saglikErisimKarar(p0BekleyenTalep.id, true));
  ok(/Sistem yöneticisi sağlık erişim taleplerine karar veremez/i.test(p0DepoOnayHatasi),
    'P0: sistem yöneticisi depodan onay veremiyor', p0DepoOnayHatasi);
  const p0DepoRetHatasi = hataMetni(() => ISG.depo.saglikErisimKarar(p0BekleyenTalep.id, false));
  ok(/Sistem yöneticisi sağlık erişim taleplerine karar veremez/i.test(p0DepoRetHatasi),
    'P0: sistem yöneticisi depodan ret kararı da veremiyor', p0DepoRetHatasi);
  const p0YeniDenetim = (ISG.depo.al().denetim || []).filter((k) => !oncekiDenetimIdleri.has(k.id));
  ok(p0YeniDenetim.length >= 4 &&
    p0YeniDenetim.every((k) => k.kullaniciId === 'u-sis' && k.tur === 'saglik-erisim'),
    'P0: reddedilen her deneme denetim izine yazıldı', String(p0YeniDenetim.length));
  ok(!/uzman@test\.local|Uzman Kisi|Dr\. Test|Elverisli/i.test(JSON.stringify(p0YeniDenetim)),
    'P0: ret denetim kaydında talep içeriği/sağlık verisi yok',
    JSON.stringify(p0YeniDenetim.map((k) => k.ozet)));
  ok(ISG.yetki.rolTanimi('sistemYoneticisi').yonetir === true &&
    ISG.yetki.yazmaModu('isyeri-9') === 'dogrudan',
    'P0: sağlık dışı sistem yönetimi yetkileri değişmedi');

  girisYap(yonetici);
  /* P0-B.2d: depo sarmalayıcısı `rol.yonetir` yerine `saglikKarar('karar')`
     sorar; talep sahibinin ad/e-postasını taşıyan liste niteliksiz yöneticiye
     ham depo çağrısında da kapalıdır (yalnız kendi talebi döner). */
  ok(ISG.depo.saglikErisimTalepleri().every((t) => t.kullaniciId === 'u-yon'),
    'P0-B.2d: niteliksiz yönetici depodan yalnız kendi talebini görüyor',
    JSON.stringify(ISG.depo.saglikErisimTalepleri().map((t) => t.kullaniciId)));
  ok(!ISG.depo.saglikErisimTalepleri().some((t) => t.id === p0BekleyenTalep.id),
    'P0-B.2d: niteliksiz yönetici başka hesabın talebini depodan göremiyor');
  /* P0-B.2c: talep listesi ön kapısı `yonetir` değil `saglikKarar('karar')`;
     niteliksiz yönetici listeyi göremez (hata fırlatmadan boş döner), akışı
     geçerli belgeli işyeri hekimi sürdürür. */
  ok(ISG.saglikTakip.erisimTalepleri().length === 0,
    'P0-B.2c: niteliksiz yönetici erişim talebi listesini servisten göremiyor (boş döner)');
  girisYap(hekim);
  /* Talebin durumunu okumak yetkili mercinin (işyeri hekimi) işidir. */
  const p0DegismeyenTalep = ISG.depo.saglikErisimTalepleri().filter((t) => t.id === p0BekleyenTalep.id)[0];
  ok(!!p0DegismeyenTalep && p0DegismeyenTalep.durum === 'bekliyor' && !p0DegismeyenTalep.kararTarihi,
    'P0: reddedilen kararlar talebin durumunu değiştirmedi',
    p0DegismeyenTalep && p0DegismeyenTalep.durum);
  ok(ISG.saglikTakip.erisimTalepleri().some((t) => t.id === p0BekleyenTalep.id),
    'P0-B.2c: yetkili işyeri hekimi başka hesabın talebini hâlâ görüyor (akış korunuyor)');
  /* K-02=A: erişim kararı da sağlık kararıdır; karar yetkisi işyeri
     hekimindedir, niteliksiz yönetici karar veremez. */
  girisYap(hekim);
  const p0YoneticiKarari = ISG.saglikTakip.erisimKarar(p0BekleyenTalep.id, false);
  ok(!!p0YoneticiKarari && p0YoneticiKarari.durum === 'reddedildi',
    'P0: işyeri hekimi kapsam içi karar akışını kullanabiliyor',
    p0YoneticiKarari && p0YoneticiKarari.durum);
  ok(ISG.yetki.saglikIzin('karar') === true && ISG.yetki.saglikGoruntule() === true,
    'P0: işyeri hekiminin sağlık izinleri korunuyor');
  girisYap(yonetici);
  ok(ISG.yetki.saglikIzin('karar') === false && ISG.yetki.saglikIzin('disaAktar') === false &&
    ISG.yetki.saglikGoruntule() === true,
    'K-02=A: niteliksiz yönetici karar/dışa aktarma yapamaz, okumaya devam eder');
  const p0YoneticiKararHatasi = hataMetni(() => ISG.saglikTakip.erisimKarar(p0BekleyenTalep.id, true));
  ok(/yetkili işyeri hekimi/i.test(p0YoneticiKararHatasi),
    'K-02=A: niteliksiz yönetici servis üzerinden erişim kararı veremez', p0YoneticiKararHatasi);

  /* Arayüz katmanı: onay kuyruğu ekranı sistem yöneticisine sağlık erişim
     talebi satırı/düğmesi basmaz (sağlık dışı onay kuyruğu aynen çizilir). */
  girisYap(sistemYoneticisi);
  pencere.location.hash = '#onaylar';
  ISG.uygulama.ciz();
  const onayGorunum = belge.getElementById('gorunum');
  ok(!!onayGorunum && String(onayGorunum.textContent || '').length > 20,
    'sistem yöneticisi onay kuyruğu ekranını açabiliyor (sayfa bozulmuyor)');
  ok(!belge.querySelector('[data-islem="saglik-erisim-onay"]') &&
    !belge.querySelector('[data-islem="saglik-erisim-ret"]'),
    'P0: onay ekranında sistem yöneticisine sağlık erişim karar düğmesi sunulmuyor');
  pencere.location.hash = '#saglik';
  ISG.uygulama.ciz();

  const basarisiz = !!process.exitCode;
  console.log(basarisiz ? 'BAZI YETKİ KAPSAMI TESTLERİ BAŞARISIZ' : 'TÜM YETKİ KAPSAMI TESTLERİ GEÇTİ');
  pencere.close();
  process.exit(basarisiz ? 1 : 0);
})().catch((hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
