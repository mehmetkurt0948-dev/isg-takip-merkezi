/* ISG Takip Merkezi - FAZ-4.5 / B3 kapanis testi: kullanici yonetimi (A-01..A-03).
   Uretimin kendi kaynaklari (index.html + assets/js/*.js) jsdom icinde
   calistirilir; uretim kodu test icin degistirilmez. Veri tamamiyla sentetiktir,
   gercek kisi/saglik verisi yoktur.

   Kapsam:
     A-01  Pilot hesap kimligi: yerel yansima kimligi (`pilot-<uid>`) ile bulut
           `user_id` AYNI hesap sayilir. Oturum sahibi kendi hesabini her iki
           kimlik gosteriminde de silemez; oturum yoksa eslesme YOK (fail-closed).
     A-02  Onay mercii gosteriminin tek kaynagi `yetki.onayMerciiDurumu()`:
           birincil uzman mercii, yedek / Sistem Sahibi Onayi ayrimi, onay
           yetkilisi eksik durumu ve talep sahibinin merciiden dusurulmesi;
           onay kuyrugu satiri ayni metni gosterir.
     A-03  Yikici islem arsiv-onceliklidir: bagli kaydi (uzman gorevlendirmesi,
           bekleyen talep, saglik erisim onayi) olan hesap kalici silinemez
           (`bagli_kayit_var`); arayuz "Arsivle" onerir ve arsivlenen hesap
           giris yapamaz. Nitelikli hesapta rol degisikligi ancak ACIK onayla
           yazilir (`rol_degisimi_onay_gerekli`); onay bayragi kayda yazilmaz ve
           tek kullanimliktir. "Vazgec" ile kapatilan onay sorusunun bekleyen
           eylemi dusurulur.
   Calistirma: node test/b3_yonetim_kapanis_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
let gecen = 0, kalan = 0;
function ok(kosul, ad, ek) {
  if (kosul) { gecen += 1; } else { kalan += 1; process.exitCode = 1; }
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad +
    (!kosul && ek !== undefined ? ' [' + ek + ']' : ''));
  return !!kosul;
}
function hataBul(fn) {
  try { fn(); return null; } catch (hata) { return hata; }
}

/* 1) Uretim sayfasi hangi sirada yukluyorsa test de ayni sirada yukler. */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});
if (ISG_SCRIPTLER.length < 10) {
  console.error('FAIL: index.html script listesi bulunamadi');
  process.exit(1);
}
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
/* Saglik kasasi modul yuklenirken BIR kez okunur (`depo.js`). Karara baglanmis
   (reddedilmis) eski erisim talebi burada tohumlanir: reddedilmis izin bagli
   kayit sayilmaz, bekleyen izin sayilir. */
pencere.localStorage.setItem('isgtakip.saglik.kasa', JSON.stringify({
  kayitlar: [],
  talepler: [{
    id: 'sa-b3-red', kullaniciId: 'u-hekim', kullaniciAd: 'Isyeri Hekimi',
    eposta: 'u-hekim@test.local', rol: 'yetkili', durum: 'reddedildi',
    olusturma: '2026-01-01T00:00:00.000Z', kararTarihi: '2026-01-02T00:00:00.000Z'
  }]
}));
ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));

const ISG = pencere.ISG;
const belge = pencere.document;
const Y = ISG.yetki;
const D = ISG.depo;
const form = belge.getElementById('kullaniciForm');

/* 2) Sentetik fikstur.
     iy-cok  Cok Tehlikeli -> esik A; gorevlendirme: u-uz-a (A sinifi)
     iy-az   Az Tehlikeli  -> esik A/B/C; gorevlendirme: u-uz-c (C) ve PILOT
             uzmanin BULUT user_id'si (auth-b3). Yerel yansima kimligi
             `pilot-auth-b3` oldugu icin bu satir A-01/A-03 farkisini sinar.
     iy-yok  Az Tehlikeli  -> gorevlendirme yok (onay yetkilisi eksik) */
const PILOT_UID = 'auth-b3';
const PILOT_ID = 'pilot-' + PILOT_UID;
function hesap(id, adSoyad, ek) {
  return Object.assign({
    id: id, adSoyad: adSoyad, eposta: id + '@test.local', sifre: '1402',
    rol: 'goruntuleyici', gorev: '', nitelik: '', uzmanSinifi: '', kurumId: 'kr-1',
    isyerleri: [], tumIsyerleri: false, aktif: true, sonGiris: ''
  }, ek || {});
}
const tohum = ISG.BOS_VERI();
tohum.anaHat = 'b3-yonetim-testi';
tohum.ayarlar.kurum = 'Test OSGB';
tohum.kurumlar = [{ id: 'kr-1', ad: 'Test OSGB' }];
tohum.isyerleri = [
  { id: 'iy-cok', ad: 'Cok Tehlikeli Tesis', kod: 'CT', kurumId: 'kr-1',
    tehlikeSinifi: 'Cok Tehlikeli', calisan: 120, aktivite: 'Uretim', adres: '',
    telefon: '', 'e-posta': '', aktiv: true,
    uzmanGorevlendirmeleri: [{ kullaniciId: 'u-uz-a', aktif: true, baslangic: '2026-01-01' }] },
  { id: 'iy-az', ad: 'Az Tehlikeli Tesis', kod: 'AZ', kurumId: 'kr-1',
    tehlikeSinifi: 'Az Tehlikeli', calisan: 20, aktivite: 'Depo', adres: '',
    telefon: '', 'e-posta': '', aktiv: true,
    uzmanGorevlendirmeleri: [
      { kullaniciId: 'u-uz-c', aktif: true, baslangic: '2026-01-01' },
      { kullaniciId: PILOT_UID, aktif: true, baslangic: '2026-01-01' }
    ] },
  { id: 'iy-yok', ad: 'Uzmanisiz Tesis', kod: 'UY', kurumId: 'kr-1',
    tehlikeSinifi: 'Az Tehlikeli', calisan: 8, aktivite: 'Buro', adres: '',
    telefon: '', 'e-posta': '', aktiv: true }
];
tohum.kullanicilar = [
  hesap('u-sis', 'Sistem Yoneticisi', { rol: 'sistemYoneticisi', tumIsyerleri: true }),
  hesap('u-uz-a', 'Uzman A', { rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', isyerleri: ['iy-cok'] }),
  hesap('u-uz-c', 'Uzman C', { rol: 'yetkili', uzmanSinifi: 'C', nitelik: 'isgUzmani', isyerleri: ['iy-az'] }),
  hesap('u-hekim', 'Isyeri Hekimi', {
    rol: 'yetkili', uzmanSinifi: 'B', nitelik: 'isyeriHekimi', hekimBelge: 'HK-1',
    belgeBitis: '2099-12-31', isyerleri: ['iy-az']
  }),
  hesap('u-dsp', 'DSP Hesabi', {
    rol: 'yetkili', uzmanSinifi: 'C', nitelik: 'dsp', dspBelge: 'D-1',
    belgeBitis: '2099-12-31', isyerleri: ['iy-az']
  }),
  hesap('u-temiz', 'Atamasiz Goruntuleyici', { isyerleri: ['iy-az'] })
];
/* Bekleyen talep: sahibi u-uz-c; isyeri iy-cok -> mercii A sinifi uzman. */
tohum.talepler = [{
  id: 'tl-b3-1', isyeriId: 'iy-cok', isyeriAd: 'Cok Tehlikeli Tesis',
  kullaniciId: 'u-uz-c', kullaniciAd: 'Uzman C', rol: 'yetkili', durum: 'bekliyor',
  etiket: 'Personel duzenlemesi', ozet: 'Ad Soyad degisti', modul: 'personel',
  islemTuru: 'duzenle', kayitId: 'p-b3-1', olusturma: new Date().toISOString(),
  degisiklikler: [{ alan: 'adSoyad', eski: 'A', yeni: 'B' }]
}];
tohum.denetim = [];
D.geriYukle(tohum);
/* Pilot yansima hesabi gercek yazim yolundan uretilir (parolasiz, `pilot: true`). */
D.pilotKullaniciKaydet({
  pilotUserId: PILOT_UID, eposta: 'pilot@test.local', adSoyad: 'Pilot Uzman',
  rol: 'yetkili', uzmanSinifi: 'A', nitelik: 'isgUzmani', osgbId: 'kr-1'
});


/* 3) Arayuz yardimcilari. */
function girisYap(kullanici, sayfa) {
  if (Y.oturum()) { Y.oturumKapat(); }
  pencere.location.hash = '#' + (sayfa || 'ekip');
  Y.oturumAc(kullanici);
  ISG.uygulama.girisSonrasi();
}
function kullaniciBulEposta(eposta) {
  return (D.al().kullanicilar || []).find((k) => k.eposta === eposta) || null;
}
function tikla(islem, id) {
  const secici = '[data-islem="' + islem + '"]' + (id ? '[data-id="' + id + '"]' : '');
  const hedef = belge.querySelector(secici);
  if (!ok(!!hedef, islem + ' dugmesi arayuzde' + (id ? ' (' + id + ')' : ''))) { return false; }
  hedef.click();
  return true;
}
/* Belgeye eklenen sentetik dugmeyle veri-atanmis tiklama uretilir: pilot
   uzmana ait BULUT kimligi arayuzde listelenmez, saldirimi taklit eder. */
function sahteDugme(islem, id) {
  const dugme = belge.createElement('button');
  dugme.type = 'button';
  dugme.setAttribute('data-islem', islem);
  dugme.setAttribute('data-id', id);
  belge.body.appendChild(dugme);
  dugme.click();
  dugme.remove();
}
function bildirimler() {
  return Array.prototype.slice.call(belge.querySelectorAll('#bildirimler .bildirim'))
    .map((kutu) => (kutu.textContent || '').replace(/\s+/g, ' ').trim());
}
function bildirimleriTemizle() {
  const kap = belge.getElementById('bildirimler');
  if (kap) { kap.innerHTML = ''; }
}
const onayBaslik = () => String(belge.getElementById('onayBaslik').textContent || '');
const onayDugmeMetni = () => String(belge.getElementById('onayEvet').textContent || '');
function onayEvetTikla() { belge.getElementById('onayEvet').click(); }
function onayVazgecTikla() { belge.querySelector('#onayDiyalog [data-kapat]').click(); }
function kaydet() {
  form.dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
}

console.log('\n=== A-01: pilot hesap kimligi (B3 sapmasinin kok nedeni) ===');
const pilot = D.kullaniciBul(PILOT_ID);
ok(!!pilot && pilot.pilot === true && pilot.pilotUserId === PILOT_UID,
  'Pilot yansima hesabi `pilot-<uid>` kimligiyle ve pilotUserId ile kayitli',
  pilot && pilot.id);
girisYap(pilot, 'ekip');
ok(Y.kimlikOturumaAitMi(PILOT_ID) === true, 'Yerel yansima kimligi oturuma ait');
ok(Y.kimlikOturumaAitMi(PILOT_UID) === true, 'Bulut user_id ayni oturuma ait (pilot koprusu)');
ok(Y.kimlikOturumaAitMi('u-uz-c') === false, 'Baska hesap kimligi oturuma ait degil');
ok(Y.kimlikOturumaAitMi('') === false && Y.kimlikOturumaAitMi(null) === false,
  'Bos/eksik kimlik eslesmez (fail-closed)');
ok(Y.kimlikListesiOturumaAitMi(['u-uz-c', PILOT_UID]) === true &&
  Y.kimlikListesiOturumaAitMi(['u-uz-c']) === false,
  'Kimlik listesi sorgusu her iki gosterimi de tanir');
ok(JSON.stringify(Y.hesapKimlikleri(pilot)) === JSON.stringify([PILOT_ID, PILOT_UID]),
  'Hesap kimlik listesi iki gosterimi tasir (tekrarsiz)',
  JSON.stringify(Y.hesapKimlikleri(pilot)));
bildirimleriTemizle();
belge.getElementById('onayBaslik').textContent = 'ACILMADI';
sahteDugme('kullanici-sil', PILOT_UID);
ok(bildirimler().some((metin) => /Kendi hesab/.test(metin)),
  'Kalici silme pilot hesapta kendi hesabina izin vermez (bulut kimligiyle)',
  JSON.stringify(bildirimler()));
ok(!/Pilot Uzman/.test(onayBaslik()) && !!D.kullaniciBul(PILOT_ID),
  'Onay sorusu acilmadi ve hesap yerinde', onayBaslik());
bildirimleriTemizle();
sahteDugme('kullanici-sil', 'olmayan-kimlik');
ok(bildirimler().some((metin) => /bulunamad./i.test(metin)),
  'Cozumlenemeyen kimlik sessiz no-op degil; kullaniciya soylaniyor',
  JSON.stringify(bildirimler()));
Y.oturumKapat();
ok(Y.kimlikOturumaAitMi(PILOT_UID) === false,
  'Oturum yokken hicbir kimlik oturuma ait sayilmaz (fail-closed)');


console.log('\n=== A-03: bagli kayit sorgusu ve arsiv-oncelikli yikici islem ===');
const sis = D.kullaniciBul('u-sis');
const uzmanA = D.kullaniciBul('u-uz-a');
const uzmanC = D.kullaniciBul('u-uz-c');
girisYap(sis, 'ekip');
ok(!!Y.oturum() && Y.oturum().kullaniciId === 'u-sis', 'Sistem yoneticisi oturumu acildi');
const bagliA = Y.kullaniciBagliKayitlar(uzmanA);
ok(bagliA.varMi === true && /g.revlendirme/.test(bagliA.ozet),
  'Uzman gorevlendirmesi bagli kayit sayildi', bagliA.ozet);
const bagliPilot = Y.kullaniciBagliKayitlar(D.kullaniciBul(PILOT_ID));
ok(bagliPilot.varMi === true,
  'Pilot hesapta BULUT user_id ile yazili gorevlendirme de bagli kayit sayildi',
  bagliPilot.ozet);
const temiz = D.kullaniciBul('u-temiz');
ok(Y.kullaniciBagliKayitlar(temiz).varMi === false,
  'Baglanisiz hesabin bagli kaydi yok (kalici silme acik olabilir)');
/* Regresyon: nitelik/belge alani HIC bulunmayan (eski veya yansima) hesapta
   devralma `undefined` metnine donup kaydi kilitleyemez. */
const alanEksikYazim = hataBul(() => D.kullaniciKaydet(
  Object.assign({}, D.kullaniciBul('u-uz-a'), { gorev: 'A Grubu Uzmani' })));
ok(!alanEksikYazim && D.kullaniciBul('u-uz-a').belgeBitis === '',
  'Belge alanlari eksik hesap normalize edilerek kaydediliyor',
  alanEksikYazim && alanEksikYazim.message);
const bagliC = Y.kullaniciBagliKayitlar(uzmanC);
ok(bagliC.varMi === true && /bekleyen/.test(bagliC.ozet),
  'Bekleyen degisiklik talebi bagli kayit sayildi', bagliC.ozet);
const hekim = D.kullaniciBul('u-hekim');
ok(Y.kullaniciBagliKayitlar(hekim).saglikBilinmiyor === true,
  'Sistem yoneticisi oturumunda saglik kasa listesi okunamaz (K-03) ve bilinmeyen isaretlenir');
ok(Y.kullaniciBagliKayitlar(hekim).varMi === false,
  'Okunabilir baglanisI olmayan hesapta kalici silme secenegi uyariyla acik kalir');
const silmeReddi = hataBul(() => D.kullaniciSil('u-uz-a'));
ok(!!silmeReddi && silmeReddi.kod === 'bagli_kayit_var' && !!D.kullaniciBul('u-uz-a'),
  'Bagli kaydi olan hesap kalici silinemez (bagli_kayit_var)',
  silmeReddi && silmeReddi.message);
/* Kendi hesabini silme kapisi backend'de de var (arayuz kopyasi yetmez). */
const kendiSilme = hataBul(() => D.kullaniciSil('u-sis'));
ok(!!kendiSilme && !!D.kullaniciBul('u-sis'),
  'Yonetici kendi hesabini depo kapısından da silemez', kendiSilme && kendiSilme.message);
/* Saglik erisim izi sayimi kasa listesini goren oturumla dogrulanir
   (K-02=A: tam liste yalniz karar vermeye yetkili isyeri hekimine acik). */
girisYap(hekim, 'panel');
ok(Y.kullaniciBagliKayitlar(hekim).saglikBilinmiyor === false &&
  Y.kullaniciBagliKayitlar(hekim).varMi === false,
  'Karara baglanmis (reddedilmis) saglik talebi bagli kayit sayilmaz',
  Y.kullaniciBagliKayitlar(hekim).ozet);
D.saglikErisimTalepKaydet({
  kullaniciId: 'u-hekim', kullaniciAd: hekim.adSoyad, eposta: hekim.eposta, rol: hekim.rol
});
ok(Y.kullaniciBagliKayitlar(hekim).varMi === true &&
  /sa.l.k/.test(Y.kullaniciBagliKayitlar(hekim).ozet),
  'Bekleyen saglik erisim talebi bagli kayit sayildi',
  Y.kullaniciBagliKayitlar(hekim).ozet);
girisYap(sis, 'ekip');

/* Arayuz: baglanti olan hesap arsivlenir, kalici silmeye sorulmaz. */
bildirimleriTemizle();
tikla('kullanici-sil', 'u-uz-c');
ok(/r.ivlensin/.test(onayBaslik()), 'Bagli hesap icin arsivleme sorusu acildi', onayBaslik());
ok(/r.ivle/.test(onayDugmeMetni()), 'Onay dugmesi \"Arsivle\" olarak etiketli', onayDugmeMetni());
onayEvetTikla();
const arsivlenen = D.kullaniciBul('u-uz-c');
ok(!!arsivlenen && arsivlenen.aktif === false,
  'Hesap arsivlendi (kayit korunur, aktif degil)',
  JSON.stringify(arsivlenen && { id: arsivlenen.id, aktif: arsivlenen.aktif }) +
  ' | ' + JSON.stringify(bildirimler()));
ok(!!hataBul(() => ISG.giris.kullaniciDogrula('u-uz-c@test.local', '1402')),
  'Arsivlenen hesap yerel parolayla giris yapamaz');
ok((D.al().kullanicilar || []).some((k) => k.id === 'u-uz-c') &&
  (Y.denetimListe() || []).some((k) => k.islem === 'kullaniciKaydet' && /Uzman C/.test(String(k.ozet || ''))),
  'Arsivleme denetim izi birakti, hesap listesinde korundu');
ok(!!D.al().talepler.find((t) => t.id === 'tl-b3-1'),
  'Arsivleme bekleyen talebi silmedi (gecmis korunur)');

/* Arayuz: baglantisi olmayan hesap kalici silinebilir. */
bildirimleriTemizle();
tikla('kullanici-sil', 'u-temiz');
const onayMetin = String(belge.getElementById('onayMetin').textContent || '');
ok(/silinsin mi/.test(onayBaslik()) && /Kal.c./.test(onayDugmeMetni()),
  'Baglanisiz hesapta acik \"Kalici olarak sil\" onayi sorulur',
  onayBaslik() + ' | ' + onayDugmeMetni());
ok(/Sa.l.k eri.im izinleri bu oturumda g.r.nt.lenemiyor/.test(onayMetin),
  'K-03: saglik izinleri okunamiyorsa kalici silme onayinda uyari verilir', onayMetin);
onayEvetTikla();
ok(!D.kullaniciBul('u-temiz'), 'Baglantisi olmayan hesap kalici olarak silindi');


console.log('\n=== A-03: nitelikli hesapta rol degisikligi acik onay ister ===');
const dsp = D.kullaniciBul('u-dsp');
const onaysiz = hataBul(() => D.kullaniciKaydet(Object.assign({}, dsp, { rol: 'goruntuleyici' })));
ok(!!onaysiz && onaysiz.kod === 'rol_degisimi_onay_gerekli' &&
  D.kullaniciBul('u-dsp').rol === 'yetkili',
  'Onaysiz rol degisikligi reddedildi ve depoya hicbir sey yazilmadi',
  onaysiz && onaysiz.message);
const onayli = hataBul(() => D.kullaniciKaydet(
  Object.assign({}, dsp, { rol: 'goruntuleyici', rolDegisimiOnay: true })));
ok(!onayli && D.kullaniciBul('u-dsp').rol === 'goruntuleyici',
  'Acik onay bayragiyla rol degisikligi yazildi', onayli && onayli.message);
ok(!('rolDegisimiOnay' in (D.kullaniciBul('u-dsp') || {})),
  'Onay bayragi kayda yazilmadi (yetki karari kalici veri olmaz)');

girisYap(sis, 'ekip');
tikla('kullanici-duzenle', 'u-hekim');
form.elements.rol.value = 'goruntuleyici';
kaydet();
ok(D.kullaniciBul('u-hekim').rol === 'yetkili',
  'Arayuz onaysiz rol degisikligini yazmadi (once sonuc onaylanir)');
ok(/onaylay.n/i.test(onayBaslik()) && /Onaylayarak kaydet/.test(onayDugmeMetni()),
  'Rol degisikliginin sonucu acikca yazan onay sorusu acildi',
  onayBaslik() + ' | ' + onayDugmeMetni());
onayEvetTikla();
ok(D.kullaniciBul('u-hekim').rol === 'goruntuleyici',
  'Onaydan sonra rol degisikligi kaydedildi', D.kullaniciBul('u-hekim').rol);

/* Onay tek kullanimliktir: ikinci nitelikli hesapta ayrica sorulur ve
   \"Vazgec\" ile kapatilan sorunun bekleyen eylemi dusurulur. */
tikla('kullanici-duzenle', 'u-uz-c');
form.elements.rol.value = 'goruntuleyici';
kaydet();
ok(/onaylay.n/i.test(onayBaslik()) && D.kullaniciBul('u-uz-c').rol === 'yetkili',
  'Ikinci nitelikli hesapta da onay soruldu (bayrak sizintisi yok)', onayBaslik());
onayVazgecTikla();
ok(D.kullaniciBul('u-uz-c').rol === 'yetkili', 'Vazgec ile rol degisikligi yazilmadi');
onayEvetTikla();
ok(D.kullaniciBul('u-uz-c').rol === 'yetkili' && D.kullaniciBul('u-uz-c').aktif === false,
  'Vazgecilen onayin bekleyen eylemi duser; sonraki \"Evet\" eski eylemi calistirmez',
  JSON.stringify(D.kullaniciBul('u-uz-c') &&
    { rol: D.kullaniciBul('u-uz-c').rol, aktif: D.kullaniciBul('u-uz-c').aktif }));


console.log('\n=== A-02: onay mercii gosteriminin tek kaynagi ===');
ok(!!D.kullaniciBul('u-uz-c') && (() => {
  D.kullaniciKaydet(Object.assign({}, D.kullaniciBul('u-uz-c'), { aktif: true }));
  return D.kullaniciBul('u-uz-c').aktif === true;
})(), 'Arsivlenen hesap geri alinabilir (yeniden aktif)');
const merciiCok = Y.onayMerciiDurumu('iy-cok');
ok(merciiCok.varMi === true && merciiCok.eksikMi === false,
  'Cok tehlikeli isyerinde birincil mercii cozuldu', merciiCok.uyari);
ok(merciiCok.adlar.join(',').indexOf('Uzman A') >= 0 && /A s.n.f./.test(merciiCok.adlar.join(',')),
  'Mercii adi sinif etiketiyle verilir', merciiCok.adlar.join(','));
ok(merciiCok.yonetimMi === true && merciiCok.yedekMi === true,
  'Yonetici icin karar yedek / Sistem Sahibi Onayidir', merciiCok.uyari);
ok(/Sistem Sahibi On/.test(merciiCok.uyari), 'Uyari metni yedek mercii ayrimini soyluyor');
const merciiAz = Y.onayMerciiDurumu('iy-az');
ok(merciiAz.varMi === true && /Uzman C/.test(merciiAz.adlar.join(',')),
  'Az tehlikeli isyerinde C sinifi uzman merciidir', merciiAz.adlar.join(','));
const merciiSahip = Y.onayMerciiDurumu('iy-az', 'u-uz-c');
ok(merciiSahip.eksikMi === true && merciiSahip.adlar.length === 0,
  'Talep sahibi kendi merciinden dusurulur (kendi islemini onaylayamaz)',
  JSON.stringify(merciiSahip.adlar));
const merciiYok = Y.onayMerciiDurumu('iy-yok');
ok(merciiYok.eksikMi === true && merciiYok.etiket === 'Onay yetkilisi eksik' &&
  /karar bekleyecek/.test(merciiYok.uyari),
  'Gecerci merci olmayan isyerde fail-closed uyarisi uretilir', merciiYok.uyari);
ok(Y.onayMerciiDurumu('').eksikMi === true && Y.onayMerciiDurumu(null).eksikMi === true,
  'Isyeri kimligi bos/eksikse mercii yok sayilir (fail-closed)');

/* Onay kuyrugu satiri ayni kaynagi okur. */
girisYap(sis, 'onaylar');
const satir = (() => {
  const dugme = belge.querySelector('[data-islem="talep-onayla"][data-id="tl-b3-1"]');
  return (dugme && dugme.closest) ? dugme.closest('.onay-satir') : null;
})();
ok(!!satir, 'Bekleyen talebin satiri kuyrukta karar dugmesiyle gorunuyor');
const satirMetni = satir ? (satir.textContent || '').replace(/\s+/g, ' ') : '';
ok(/Onay mercii: Uzman A/.test(satirMetni) && /A s.n.f./.test(satirMetni),
  'Kuyruk satiri birincil merciiyi sinif etiketiyle gosterir', satirMetni);
ok(/Sistem Sahibi On/.test(String(belge.getElementById('gorunum').textContent)) ||
  /yedek ve denetim onay/.test(String(belge.getElementById('gorunum').textContent)),
  'Kuyruk ekrani yonetici kararini yedek/denetim onayi olarak aciklar');
/* Mercii olmayan isyerin talebi: rozet + fail-closed metni satirda gorunur. */
D.al().talepler.push({
  id: 'tl-b3-2', isyeriId: 'iy-yok', isyeriAd: 'Uzmanisiz Tesis',
  kullaniciId: 'u-uz-a', kullaniciAd: 'Uzman A', rol: 'yetkili', durum: 'bekliyor',
  etiket: 'Isyeri duzenlemesi', ozet: 'Calisan sayisi', modul: 'isyeri',
  islemTuru: 'duzenle', olusturma: new Date().toISOString(), degisiklikler: []
});
ISG.uygulama.ciz();
const satir2 = (() => {
  const satirlar = Array.prototype.slice.call(belge.querySelectorAll('.onay-satir'));
  return satirlar.find((kutu) => /Uzmanisiz Tesis/.test(kutu.textContent || '')) || null;
})();
const satir2Metni = satir2 ? (satir2.textContent || '').replace(/\s+/g, ' ') : '';
ok(/Onay mercii yok/.test(satir2Metni) && /Onay yetkilisi eksik/.test(satir2Metni),
  'Mercii olmayan isyerin talebinde uyari satirda gorunur', satir2Metni);


console.log('\n' + gecen + ' kosul gecti, ' + kalan + ' kaldi.');
console.log('\n' + (process.exitCode ? 'TESTLER BASARISIZ' : 'TUM TESTLER GECTI'));
pencere.close();
process.exit(process.exitCode || 0);

