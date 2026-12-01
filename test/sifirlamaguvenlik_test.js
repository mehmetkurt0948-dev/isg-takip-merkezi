/* İSG Takip Merkezi — B3 güvenlik testi (2.29.0)
   Kanıtlanmak istenen 14 davranış (B3 inceleme raporu):
     1  ISG.yetki.korunmasiz üretimde erişilemez
     2  Oturumsuz parola güncelleme reddedilir
     3  Yetkili başka kullanıcının parolasını değiştiremez
     4  Yönetici işlemi yalnızca geçerli yetkilendirme ile yapılabilir
     5  Denetim kaydı olmadan ayrıcalıklı parola değişikliği tamamlanamaz
     6  Posta servisi yokken sıfırlama reddedilir
     7  Sıfırlama kodu DOM'da gösterilmez
     8  localStorage sahtelemesi sıfırlamaya izin vermez
     9  E-posta listesi ifşa edilmez
     10 İlk kurulum yetkisiz kişi tarafından tamamlanamaz
     11 İmzasız localStorage oturumu geçerli yönetici oturumu sayılmaz
     12 Doğrudan depo çağrıları yetki kontrollerini atlayamaz
     13 Bulut veri gövdesinde düz metin parola bulunmaz
     14 Eski kullanıcı verileri güvenli geçişte kaybolmaz

   Sentetik hesaplar kullanılır (yon@test.local, uzm@test.local, gor@test.local);
   gerçek e-posta/parola yoktur, canlı ağa istek GİTMEZ.
   Çalıştırma: node test/sifirlamaguvenlik_test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
function ok(kosul, ad, ek) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (kosul || !ek ? '' : ' -> ' + ek));
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}
function bilinenRisk(ad) { console.log('BILINEN RISK (sunucu tarafı): ' + ad); }
const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms));

const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_e, yol) {
  ISG_SCRIPTLER.push(yol);
  return _e;
});

/* Ortak kayıt kapalı (tek cihaz) kipinde pencere kurar: yerel akışlar sınanır. */
function pencereKur(secenek) {
  const sec = secenek || {};
  const dom = new JSDOM(indexMetni, {
    url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const pencere = dom.window;
  pencere.matchMedia = pencere.matchMedia || ((sorgu) => ({
    matches: false, media: sorgu, onchange: null,
    addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent() { return false; }
  }));
  pencere.scrollTo = () => {};
  pencere.HTMLElement.prototype.scrollIntoView = () => {};
  const istekler = [];
  pencere.fetch = function (url, ayar) {
    istekler.push({ url: String(url), ayar: ayar || null });
    return Promise.reject(new TypeError('test: ağ kapalı'));
  };
  ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));
  const ISG = pencere.ISG;
  if (sec.bulutKapali !== false) {
    /* Yerel-only kurulum: gömülü kimlik yok sayılır, bulut kapatılır. */
    pencere.ISG_KIMLIK = {};
    ISG.bulut.kapat();
  }
  return { pencere: pencere, ISG: ISG, depo: ISG.depo, yetki: ISG.yetki, istekler: istekler };
}

function hesapEkle(depo, kayit) {
  const veri = depo.al();
  veri.kullanicilar.push(kayit);
  depo.kaydet();
  return kayit;
}

function yoneticiKur(e) {
  const yon = e.depo.al().kullanicilar[0];
  yon.sifre = 'yon-parola-1';
  yon.ilkKurulum = false;
  yon.tumIsyerleri = true;
  e.depo.kaydet();
  return yon;
}
(async function () {
  const e = pencereKur();
  const { ISG, depo, yetki } = e;
  const yon = yoneticiKur(e);

  /* --- 1) korunmasiz API yok --- */
  ok(typeof yetki.korunmasiz === 'undefined', '1) ISG.yetki.korunmasiz üretimde erişilemez');
  ok(!Object.keys(yetki).some((ad) => /korunmasiz|unguarded|bypass/i.test(ad)),
    '1) yetki API yüzeyinde kaçış yolu adı yok');

  /* --- 2) Oturumsuz parola güncelleme reddedilir --- */
  let hata2 = '';
  try { depo.sifreGuncelle(yon.eposta, 'saldirgan-parola'); } catch (hata) { hata2 = hata.message; }
  ok(/oturum/i.test(hata2), '2) oturumsuz sifreGuncelle reddedildi', hata2);
  ok(yon.sifre === 'yon-parola-1', '2) reddedilen istek veriye dokunmadı');

  /* --- 3) Yetkili başka kullanıcının parolasını değiştiremez --- */
  const uzm = hesapEkle(depo, {
    id: 'u-uzm', adSoyad: 'Test Uzman', eposta: 'uzm@test.local', sifre: 'uzm-parola-1',
    rol: 'yetkili', uzmanSinifi: 'A', isyerleri: [], aktif: true, ilkKurulum: false
  });
  yetki.oturumAc(uzm);
  let hata3 = '';
  try { depo.sifreGuncelle(yon.eposta, 'ele-gecirildi'); } catch (hata) { hata3 = hata.message; }
  ok(/yalnızca sistem geneli/i.test(hata3), '3) yetkili başka hesabın parolasını değiştiremedi', hata3);
  ok(yon.sifre === 'yon-parola-1', '3) hedef hesabın parolası değişmedi');

  /* --- 4) Yönetici işlemi geçerli yetkilendirme ister --- */
  const gor = hesapEkle(depo, {
    id: 'u-gor', adSoyad: 'Test Görüntüleyici', eposta: 'gor@test.local', sifre: 'gor-parola-1',
    rol: 'goruntuleyici', isyerleri: [], aktif: true, ilkKurulum: false
  });
  yetki.oturumAc(gor);
  let hata4 = '';
  try { depo.kullaniciKaydet({ id: 'u-yeni', adSoyad: 'Sahte', eposta: 'sahte@test.local', sifre: 'x1234', rol: 'yonetici' }); }
  catch (hata) { hata4 = hata.message; }
  ok(/yalnızca yöneticilere/i.test(hata4), '4) görüntüleyici kullanıcı oluşturamadı', hata4);
  ok(!depo.kullaniciEpostaBul('sahte@test.local'), '4) reddedilen işlem hesap yaratmadı');

  /* --- 5) Ayrıcalıklı parola değişikliği denetim kaydı üretir --- */
  yetki.oturumAc(yon);
  const denetimOncesiIdler = new Set((depo.al().denetim || []).map((k) => k.id));
  depo.sifreGuncelle(uzm.eposta, 'uzm-parola-2');
  const denetim = (depo.al().denetim || []).filter((k) => !denetimOncesiIdler.has(k.id));
  ok(denetim.some((k) => k.islem === 'sifreGuncelle'),
    '5) ayrıcalıklı parola değişikliği denetim kaydına yazıldı');
  ok(denetim.some((k) => k.hedefKullanici === uzm.id),
    '5) denetim kaydı hedef hesabı gösteriyor');
  ok(depo.kullaniciBul(uzm.id).sifre === 'uzm-parola-2', '5) yetkili yönetici değişikliği uygulandı');
  /* --- 6/7/8) İstemci taraflı şifre sıfırlama kapalı --- */
  ok(ISG.giris.sifirlamaKapali === true, '6) sıfırlama özelliği kapalı olarak işaretli');
  ok(typeof ISG.giris.kodGonder === 'undefined' && typeof ISG.giris.kodDogrula === 'undefined' &&
    typeof ISG.giris.sifreSifirla === 'undefined' && typeof ISG.giris.sifirlamaOku === 'undefined',
    '6) sıfırlama API yüzeyi dışarıya açık değil');

  const pencere = e.pencere;
  const belge = pencere.document;
  ISG.giris.goster();
  await bekle(60);
  const sekme = belge.querySelector('[data-giris-sekme="sifirla"]');
  if (sekme) { sekme.click(); }
  await bekle(60);
  ok(!belge.getElementById('sifirlaKodKutu') && !belge.getElementById('sifirlaKod'),
    '7) doğrulama kodu kutusu DOM\'da yok');
  ok(!belge.getElementById('sifirlaKodGirdi'),
    '7) kod giriş alanı DOM\'da yok (kod istenemez)');
  ok(String((belge.getElementById('sifirlaBilgi') || {}).textContent || '').indexOf('kapalı') >= 0,
    '7) kullanıcıya genel "kapalı" bilgilendirmesi gösteriliyor');

  /* 8) localStorage sahtelemesi: sahte sıfırlama kaydı hiçbir kapı açmaz. */
  pencere.localStorage.setItem('isgtakip.sifirlama', JSON.stringify({
    eposta: uzm.eposta, kod: '123456', olusturma: Date.now(),
    sonGecerlilik: Date.now() + 600000, deneme: 0, gonderildi: true
  }));
  const oncekiSifre = depo.kullaniciBul(uzm.id).sifre;
  ISG.yetki.oturumKapat();
  let sahteSonuc = 'kapı yok';
  try {
    if (typeof ISG.giris.sifreSifirla === 'function') {
      ISG.giris.sifreSifirla(uzm.eposta, '123456', 'ele-gecirildi-2', 'ele-gecirildi-2');
      sahteSonuc = 'uygulandı';
    }
  } catch (hata) { sahteSonuc = hata.message; }
  ok(sahteSonuc === 'kapı yok' || !/uygulandı/.test(sahteSonuc),
    '8) sahte localStorage kaydı sıfırlama yapamadı', sahteSonuc);
  ok(depo.kullaniciBul(uzm.id).sifre === oncekiSifre,
    '8) sahte kayıt sonrası hedef parola değişmedi');
  /* Aynı sahtelik yönetici hesabında da denenir. */
  ok(depo.kullaniciBul(yon.id).sifre === 'yon-parola-1',
    '8) yönetici parolası sahte sıfırlama kaydıyla değişmedi');

  /* --- 9) E-posta listesi ifşa edilmez --- */
  ISG.giris.goster();
  await bekle(40);
  belge.getElementById('girisEposta').value = 'taninmayan@test.local';
  belge.getElementById('girisSifre').value = 'herhangi-bir-sey';
  belge.getElementById('girisForm').dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
  await bekle(700);
  const uyari = String((belge.getElementById('girisUyari') || {}).textContent || '');
  ok(uyari.indexOf('E-posta veya şifre hatalı') >= 0, '9) tanınmayan adreste genel hata', uyari);
  ok(uyari.indexOf('Kayıtlı hesaplar') < 0 && uyari.indexOf('@') < 0,
    '9) hata metni kayıtlı e-posta listesi içermiyor', uyari);
  ok(!/kayitliEpostaIpucu/.test(dosyaOku('assets/js/giris.js')),
    '9) giriş ekranında e-posta listesi üreten fonksiyon kalmadı');

  /* --- 10) İlk kurulum yetkisiz kişi tarafından tamamlanamaz --- */
  const sifresiz = hesapEkle(depo, {
    id: 'u-bos', adSoyad: 'Şifresiz Yönetici', eposta: 'yon2@test.local', sifre: '',
    rol: 'yonetici', isyerleri: [], tumIsyerleri: true, aktif: true, ilkKurulum: true
  });
  /* Ortak kayıt YAPILANDIRILMIŞ kurulumda ilk şifre belirleme kapalıdır. */
  const bulutlu = pencereKur({ bulutKapali: false });
  const bulutluDepo = bulutlu.depo;
  bulutluDepo.al().kullanicilar.push({
    id: 'u-bos2', adSoyad: 'Şifresiz Yönetici 2', eposta: 'yon3@test.local', sifre: '',
    rol: 'yonetici', isyerleri: [], aktif: true, ilkKurulum: true
  });
  bulutluDepo.kaydet();
  ok(bulutlu.ISG.bulutYapilandirilmis() === true, '10) ortak kayıt yapılandırılmış kurulum algılandı');
  let hata10 = '';
  try { bulutluDepo.ilkSifreBelirle('yon3@test.local', 'ele-gecirildi-3'); } catch (hata) { hata10 = hata.message; }
  ok(/kapalı/i.test(hata10), '10) ortak kayıtlı kurulumda ilk şifre belirleme reddedildi', hata10);
  ok(!String(bulutluDepo.kullaniciEpostaBul('yon3@test.local').sifre || ''),
    '10) reddedilen istek şifre yazmadı');
  let hata10b = '';
  try { bulutlu.ISG.giris.ilkKurulumTamamla('yon3@test.local', 'ele-gecirildi-3', 'ele-gecirildi-3'); }
  catch (hata) { hata10b = hata.message; }
  ok(/kapalı/i.test(hata10b), '10) giriş ekranındaki ilk kurulum akışı da kapalı', hata10b);
  /* Yerel-only kurulumda meşru senaryo çalışır, ama yalnızca şifresiz hesapta. */
  ok(depo.ilkSifreBelirle(sifresiz.eposta, 'yerel-parola-1').sifre === 'yerel-parola-1',
    '10) yerel kurulumda meşru ilk şifre belirleme çalışıyor');
  let hata10c = '';
  try { depo.ilkSifreBelirle(sifresiz.eposta, 'ikinci-kez'); } catch (hata) { hata10c = hata.message; }
  ok(/zaten belirlenmiş/i.test(hata10c), '10) şifresi belirlenmiş hesapta ilk şifre yolu kapandı', hata10c);
  /* --- 11) İmzasız localStorage oturumu --- */
  const sahtePencere = pencereKur();
  sahtePencere.pencere.localStorage.setItem('isgtakip.oturum',
    JSON.stringify({ kullaniciId: 'olmayan-hesap', giris: new Date().toISOString() }));
  ok(sahtePencere.yetki.oturum() === null,
    '11) var olmayan hesaba işaret eden sahte oturum geçersiz');
  const pasif = hesapEkle(sahtePencere.depo, {
    id: 'u-pasif', adSoyad: 'Pasif Yönetici', eposta: 'pasif@test.local', sifre: 'pasif-parola-1',
    rol: 'yonetici', isyerleri: [], tumIsyerleri: true, aktif: false, ilkKurulum: false
  });
  sahtePencere.pencere.localStorage.setItem('isgtakip.oturum',
    JSON.stringify({ kullaniciId: pasif.id, giris: new Date().toISOString() }));
  ok(sahtePencere.yetki.oturum() === null, '11) pasif hesaba işaret eden sahte oturum geçersiz');
  bilinenRisk('oturum kaydı imzasızdır: tarayıcı deposunu yazabilen kişi, var olan AKTİF ' +
    'bir hesabın kimliğini yazarak o hesap gibi işlem yapabilir (istemcide çözülemez; R4 Auth gerekir).');

  /* --- 12) Doğrudan depo çağrıları yetki kontrollerini atlayamaz --- */
  const dogrudan = pencereKur();
  const dDepo = dogrudan.depo;
  const dYon = dogrudan.depo.al().kullanicilar[0];
  dYon.sifre = 'yon-parola-9';
  dogrudan.depo.kaydet();
  const dokunulmaz = [
    ['kullaniciKaydet', [{ id: 'u-x', adSoyad: 'X', eposta: 'x@test.local', sifre: 'x1234', rol: 'yonetici' }]],
    ['kullaniciSil', [dYon.id]],
    ['sifreGuncelle', [dYon.eposta, 'ele-gecirildi-4']],
    ['isyeriKaydet', [{ id: 'is-x', ad: 'Sahte İşyeri' }]],
    ['ayarKaydet', [{ kurum: 'Sahte' }]],
    ['iceAktar', ['{"isyerleri":[]}']],
    ['sifirla', []]
  ];
  dokunulmaz.forEach(function (cift) {
    let mesaj = 'ENGELLENMEDI';
    try { dDepo[cift[0]].apply(dDepo, cift[1]); } catch (hata) { mesaj = hata.message; }
    ok(/oturum/i.test(mesaj), '12) oturumsuz depo.' + cift[0] + ' engellendi', mesaj);
  });
  ok(!dDepo.kullaniciEpostaBul('x@test.local') && !dDepo.al().isyerleri.some((i) => i.id === 'is-x'),
    '12) engellenen çağrılar veri yazmadı');
  ok(dDepo.kullaniciEpostaBul(dYon.eposta).sifre === 'yon-parola-9',
    '12) engellenen sifreGuncelle parolayı değiştirmedi');

  /* --- 13) Bulut gövdesinde düz metin parola yok --- */
  const bulutPencere = pencereKur({ bulutKapali: true });
  const gonderiler = [];
  /* P0-2: sayım isteği `content-range` ile yanıtlanır (boşluk kanıtı); yazma
     yanıtları gerçek uç gibi satırı döndürür. */
  bulutPencere.pencere.fetch = function (url, ayar) {
    const govde = ayar && ayar.body ? JSON.parse(ayar.body) : null;
    const yontem = (ayar && ayar.method) || 'GET';
    const adres = new URL(String(url));
    gonderiler.push({ url: String(url), yontem: yontem, govde: govde });
    if (yontem === 'GET' && adres.searchParams.get('limit') === '1') {
      return Promise.resolve({
        ok: true, status: 200, headers: { get: () => '*/0' }, text: () => Promise.resolve('[]')
      });
    }
    if (yontem === 'POST') {
      const satir = govde && govde[0] ? govde[0] : {};
      const temsil = [{ oda: satir.oda || '', veri: satir.veri || {}, guncelleme: satir.guncelleme || '' }];
      return Promise.resolve({
        ok: true, status: 201, headers: { get: () => null },
        text: () => Promise.resolve(JSON.stringify(temsil))
      });
    }
    return Promise.resolve({
      ok: true, status: 200, headers: { get: () => null }, text: () => Promise.resolve('[]')
    });
  };
  const bDepo = bulutPencere.depo;
  /* H.8-B (R-1): oturum yokken buluta YAZILMAZ. Bu senaryo yazma yolunu
     ölçtüğü için açık bir yönetici oturumu kurar; oturumsuz engelin kendisi
     senkrontest.js "R-1" bölümünde ayrıca sınanır. */
  bulutPencere.yetki.oturumAc(bDepo.al().kullanicilar[0]);
  bDepo.al().kullanicilar[0].sifre = 'paylasima-gitmemeli-1';
  bDepo.al().saglikTakip = [{ id: 's1', tani: 'gizli' }];
  bDepo.kaydet();
  bulutPencere.ISG.bulut.ayarYaz({
    url: 'https://ornek.supabase.co', anahtar: 'anon-test', oda: 'oda-test',
    otomatik: false, aralik: 30
  });
  ok(bulutPencere.ISG.bulut.ilkYuklemeOnayi() === true, '13) ilk yükleme onayı verildi');
  const gonderildi = await bulutPencere.ISG.bulut.gonder(true);
  ok(gonderildi === true, '13) gönderim tamamlandı');
  const yazan = gonderiler.filter((istek) => istek.yontem === 'POST' || istek.yontem === 'PATCH');
  ok(yazan.length > 0, '13) buluta yazma isteği üretildi');
  const metin = JSON.stringify(yazan.map((istek) => istek.govde));
  ok(metin.indexOf('paylasima-gitmemeli-1') < 0, '13) gövdede düz metin parola YOK');
  ok(metin.indexOf('gizli') < 0, '13) gövdede sağlık verisi YOK');
  ok(bDepo.kullaniciEpostaBul(bDepo.al().kullanicilar[0].eposta).sifre === 'paylasima-gitmemeli-1',
    '13) parola cihazda korunuyor (gönderim onu silmedi)');

  /* --- 14) Eski kullanıcı verileri güvenli geçişte kaybolmaz --- */
  const gecis = pencereKur();
  const gDepo = gecis.depo;
  const eski = gDepo.al().kullanicilar[0];
  eski.sifre = 'eski-cihaz-parolasi-1';
  eski.ilkKurulum = false;
  gDepo.al().isyerleri.push({ id: 'is-1', ad: 'Eski İşyeri', kurumId: '' });
  gDepo.kaydet();
  /* Buluttan gelen kopyada parola YOK (2.29.0 varsayılanı) ve yeni bir işyeri var. */
  const gelen = JSON.parse(JSON.stringify(gDepo.al()));
  delete gelen.kullanicilar[0].sifre;
  gelen.isyerleri.push({ id: 'is-2', ad: 'Buluttan Gelen İşyeri', kurumId: '' });
  gDepo.yukle(gelen);
  ok(gDepo.kullaniciEpostaBul(eski.eposta).sifre === 'eski-cihaz-parolasi-1',
    '14) geçişte eski parola korundu (kullanıcı kilitlenmedi)');
  ok(gDepo.al().isyerleri.some((i) => i.id === 'is-1') && gDepo.al().isyerleri.some((i) => i.id === 'is-2'),
    '14) geçişte eski ve yeni işyeri kayıtları birlikte duruyor');
  ok(gDepo.kullaniciEpostaBul(eski.eposta).adSoyad === eski.adSoyad,
    '14) kullanıcı hesabı ve adı korundu');

  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});



