/* ISG Takip Merkezi - bulut eszitleme davranis testi (sahte Supabase ile).
   Kanitlanmak istenen yeni davranislar:
     1) Damga yoklamasi: degisiklik yoksa tam kayit govdesi INDIRILMEZ,
        yalnizca select=guncelleme istegi yapilir.
     2) Kosullu yazma (compare-and-swap): baska cihaz bizden sonra yazdiysa
        PATCH sifir satir dondurur; istemci cekip birlestirir, hicbir kayit
        kaybolmadan yeniden yazar.
     3) Geri cekilme: hatali turlar ardise baglaninca olcum sayaci yukselir,
        basarili turda sifirlanir.
   Calistirma: node test/senkrontest.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
function ok(kosul, ad) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad);
  if (!kosul) { process.exitCode = 1; }
  return !!kosul;
}

/* 1) Uretim sayfasiyla ayni sira yuklenir; fetch onden takilir ki acilis
      esnasinda gercek aga dokunulmasin. */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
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

/* 2) Sahte Supabase: tek satirli isg_veri tablosu + PostgREST filtresi taklidi.
      P0-2 testleri icin "tuhaf" sunucu yanitlari `senaryo` ile uretilir. */
const sayac = { govde: 0, damga: 0, sayim: 0, patch: 0, post: 0, hata: 0 };
const tablo = { satir: null };
/* Istek gunlugu: kosullu yazmanin hangi damgaya baglandigini dogrulamak icin. */
const gunluk = [];
let cevrimdisi = false;
/* S-01 regresyon freni: duzeltilmemis dongude tam govde GET istegi sinirsiz
   tekrarlanir ve test kilitlenir. Bu sayac YALNIZCA ilgili senaryoda acilir;
   0 iken hicbir etkisi yoktur. Asilirsa istek reddedilir, dongu sonlanir ve
   olcum (govde sayisi) korunur. */
let donguKesici = 0;
const simdiZaman = (ek) => new Date(Date.now() + (ek || 0)).toISOString();

/* Senaryo anahtarlari (her test oncesi senaryoSifirla()):
     sayimBasligi : null -> otomatik, 'yok' -> baslik yok, sayi -> sabit toplam
     govdeMetni   : null -> JSON, '' -> bos govde, diger -> ham metin (bozuk JSON)
     getDurum / postDurum / patchDurum : 0 -> normal, aksi HTTP kodu
     postBosGovde / patchBosGovde : 2xx ama govde okunamiyor (belirsiz yazma)
     yazmaSonrasiHata : yazma uygulandiktan SONRA ag hatasi (kayip yanit)
     postCakisma  : ilk POST aninda satiri baska cihaz yazmis gibi 409
     zamanAsimi   : fetch AbortError ile reddedilir (zaman asimi)
     hataGovdesi  : HTTP hata yanitinin govdesi (H.8-C: ham sunucu metni
                    tasiyan message/hint/details senaryolari icin) */
const VARSAYILAN_SENARYO = {
  sayimBasligi: null, govdeMetni: null,
  getDurum: 0, postDurum: 0, patchDurum: 0,
  postBosGovde: false, patchBosGovde: false, yazmaSonrasiHata: false,
  postCakisma: false, zamanAsimi: false, hataGovdesi: null
};
const senaryo = Object.assign({}, VARSAYILAN_SENARYO);
function senaryoSifirla() { Object.assign(senaryo, VARSAYILAN_SENARYO); }

function yanitla(govde, durumKodu, basliklar) {
  const kod = durumKodu || 200;
  const kucuk = {};
  Object.keys(basliklar || {}).forEach((ad) => { kucuk[String(ad).toLowerCase()] = basliklar[ad]; });
  return {
    ok: kod < 400,
    status: kod,
    headers: { get: (ad) => (kucuk[String(ad).toLowerCase()] === undefined
      ? null : kucuk[String(ad).toLowerCase()]) },
    text: () => Promise.resolve(senaryo.govdeMetni !== null
      ? senaryo.govdeMetni : JSON.stringify(govde))
  };
}

pencere.fetch = function (url, secenekler) {
  if (cevrimdisi) {
    sayac.hata += 1;
    return Promise.reject(new TypeError('Failed to fetch'));
  }
  if (senaryo.zamanAsimi) {
    sayac.hata += 1;
    const asim = new Error('The operation was aborted');
    asim.name = 'AbortError';
    return Promise.reject(asim);
  }
  const ayrica = new URL(url);
  const yontem = (secenekler && secenekler.method) || 'GET';
  const sorgu = ayrica.searchParams;
  const govde = secenekler && secenekler.body ? JSON.parse(secenekler.body) : null;
  gunluk.push({
    yontem: yontem,
    yol: ayrica.pathname,
    damga: String(sorgu.get('guncelleme') || ''),
    oda: String(sorgu.get('oda') || '')
  });
  const sayim = (satirVar) => {
    if (senaryo.sayimBasligi === 'yok') { return {}; }
    if (typeof senaryo.sayimBasligi === 'number') {
      return { 'content-range': (satirVar ? '0-0/' : '*/') + senaryo.sayimBasligi };
    }
    return { 'content-range': satirVar ? '0-0/1' : '*/0' };
  };

  if (yontem === 'GET') {
    if (senaryo.getDurum) {
      return Promise.resolve(yanitla(senaryo.hataGovdesi || { message: 'reddedildi' }, senaryo.getDurum));
    }
    const alanlar = String(sorgu.get('select') || '');
    /* Sayim istegi (Prefer: count=exact): bulutun bos oldugunun tek kaniti. */
    if (sorgu.get('limit') === '1') {
      sayac.sayim += 1;
      const varMi = !!tablo.satir;
      return Promise.resolve(yanitla(varMi ? [{ oda: tablo.satir.oda }] : [], 200, sayim(varMi)));
    }
    if (alanlar === 'guncelleme') {
      sayac.damga += 1;
      return Promise.resolve(yanitla(tablo.satir ? [{ guncelleme: tablo.satir.guncelleme }] : []));
    }
    sayac.govde += 1;
    if (donguKesici && sayac.govde > donguKesici) {
      /* S-01 freni: duzeltilmemis kodda buraya her turda tekrar girilir.
         Istek reddedilerek dongu sonlandirilir; sayac gercek ihlali gosterir. */
      sayac.hata += 1;
      const kesme = new Error('test dongu kesici');
      kesme.name = 'DonguKesici';
      return Promise.reject(kesme);
    }
    return Promise.resolve(yanitla(tablo.satir
      ? [{ veri: tablo.satir.veri, guncelleme: tablo.satir.guncelleme }] : [],
      200, sayim(!!tablo.satir)));
  }

  if (yontem === 'POST') {
    sayac.post += 1;
    if (senaryo.postDurum) {
      return Promise.resolve(yanitla(senaryo.hataGovdesi || { message: 'cakisma' }, senaryo.postDurum));
    }
    /* Arada baska cihaz yazdi: satir POST aninda olusur ve 409 doner. */
    if (!tablo.satir && senaryo.postCakisma) {
      const veri = typeof ISG.BOS_VERI === 'function'
        ? JSON.parse(JSON.stringify(ISG.BOS_VERI()))
        : { isyerleri: [], personel: [] };
      if (!Array.isArray(veri.isyerleri)) { veri.isyerleri = []; }
      veri.isyerleri.push({
        id: 'test-Yabanci', ad: 'Yabanci', tehlikeSinifi: 'azTehlikeli',
        calisanSayisi: 3, birim: 'Diger', guncelleme: simdiZaman(5000)
      });
      tablo.satir = { oda: govde[0].oda, veri: veri, guncelleme: simdiZaman(5000) };
      return Promise.resolve(yanitla({ message: 'duplicate key value' }, 409));
    }
    /* Benzersiz oda: satir zaten varsa 409 (arada baska cihaz yazdi). */
    if (tablo.satir) {
      return Promise.resolve(yanitla({ message: 'duplicate key value' }, 409));
    }
    const satir = govde[0];
    tablo.satir = { oda: satir.oda, veri: satir.veri, guncelleme: satir.guncelleme };
    if (senaryo.yazmaSonrasiHata) {
      /* Yazma uygulandi, yanit kayboldu: istemci sonucu BILMIYOR. */
      sayac.hata += 1;
      return Promise.reject(new TypeError('Failed to fetch'));
    }
    if (senaryo.postBosGovde) { return Promise.resolve(yanitla(null, 201)); }
    return Promise.resolve(yanitla(
      [{ oda: satir.oda, veri: satir.veri, guncelleme: satir.guncelleme }], 201));
  }

  if (yontem === 'PATCH') {
    sayac.patch += 1;
    if (senaryo.patchDurum) {
      return Promise.resolve(yanitla(senaryo.hataGovdesi || { message: 'reddedildi' }, senaryo.patchDurum));
    }
    const bekle = String(sorgu.get('guncelleme') || '').replace(/^eq\./, '');
    /* KOSULLU guncelleme: damga tutmuyorsa hic satir donmez (PostgREST gibi). */
    if (!tablo.satir || tablo.satir.guncelleme !== bekle) {
      return Promise.resolve(yanitla([], 200));
    }
    tablo.satir.veri = govde.veri;
    tablo.satir.guncelleme = govde.guncelleme;
    if (senaryo.yazmaSonrasiHata) {
      sayac.hata += 1;
      return Promise.reject(new TypeError('Failed to fetch'));
    }
    if (senaryo.patchBosGovde) { return Promise.resolve(yanitla(null, 200)); }
    return Promise.resolve(yanitla([{ guncelleme: govde.guncelleme }]));
  }
  return Promise.resolve(yanitla({ message: 'desteklenmeyen yontem' }, 405));
};

ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));
const ISG = pencere.ISG;
if (!ISG || !ISG.bulut) { console.error('FAIL: ISG.bulut yuklenmedi'); process.exit(1); }

/* Test kullanicilari: yazabilen (yonetici) ve salt okunur (goruntuleyici).
   H.8-B'den sonra oturum YOKKEN de yazma kapalidir; bu yuzden yazma bekleyen
   butun senaryolar once acik bir "yazici" oturumu kurar. */
function testKullanicisi(id, rol) {
  const depo = ISG.depo.al();
  let kullanici = depo.kullanicilar.find((k) => k && k.id === id);
  if (!kullanici) {
    kullanici = {
      id: id, adSoyad: 'Test ' + rol, eposta: id + '@test.local', sifre: '',
      rol: rol, gorev: 'Test', isyerleri: [], aktif: true
    };
    depo.kullanicilar.push(kullanici);
    ISG.depo.kaydet();
  }
  return kullanici;
}
const goruntuleyici = testKullanicisi('test-goruntuleyici', 'goruntuleyici');
const yazici = testKullanicisi('test-yonetici', 'yonetici');

/* Yardimci: yeni isyeri kaydi ekleyip depoyu "kullanici degistirdi" haline getirir. */
function yerelIsyeriEkle(ad) {
  const veri = ISG.depo.al();
  veri.isyerleri.push({
    id: 'test-' + ad, ad: ad, tehlikeSinifi: 'azTehlikeli', calisanSayisi: 10,
    birim: 'Test', guncelleme: new Date().toISOString()
  });
  ISG.depo.kaydet();
  return 'test-' + ad;
}

function buluttaIsyeriVar(id) {
  const satir = tablo.satir;
  if (!satir || !satir.veri || !Array.isArray(satir.veri.isyerleri)) { return false; }
  return satir.veri.isyerleri.some(function (i) { return i && i.id === id; });
}

(async function main() {
  /* Acilis esnasinda gomulu kimlikle baslatilan ilk esitleme turu beklenir,
     sonra sahte sunucu sifirlanir: test yalnizca kendi senaryolarini olcer. */
  ISG.bulut.kapat();
  await new Promise((resolve) => setTimeout(resolve, 60));
  tablo.satir = null;
  Object.keys(sayac).forEach((k) => { sayac[k] = 0; });
  /* H.8-B (R-1): oturum yokken yazma kapalidir. Yazma bekleyen eski
     senaryolar acik bir yazici oturumuyla kosar; oturumsuz yol ayrica
     "R-1" bolumunde tek tek olculur. */
  ISG.yetki.oturumAc(yazici);

  /* --- 0) Baglanti: bulut bos, ilk gonderim damga bilinmedigi icin POST --- */
  ISG.bulut.ayarYaz({
    url: 'https://test-sunucu.supabase.co', anahtar: 'test-anahtari',
    oda: 'test-odasi', otomatik: false, aralik: 30
  });
  yerelIsyeriEkle('Cihaz-A');
  /* P0-2: ilk yazma acik kullanici onayi ister; test bu onayi API ile verir. */
  ok(ISG.bulut.ilkYuklemeOnayi() === true, 'ilk yukleme onayi verildi (API)');
  const ilkGonderim = await ISG.bulut.gonder(false);
  ok(ilkGonderim === true, 'ilk gonderim basarili (damga bilinmiyor -> onayli POST)');
  ok(sayac.post === 1 && sayac.patch === 0, 'damga yokken kosullu PATCH degil POST kullanildi');
  ok(ISG.bulut.cekimDurumu().cekim === 'ilk_yukleme',
    'ilk yukleme durumu bildirildi: ' + ISG.bulut.cekimDurumu().cekim);
  ok(buluttaIsyeriVar('test-Cihaz-A'), 'bulutta Cihaz-A kaydi olusturuldu');

  /* --- 1) Degisiklik yoksa govde indirilmez, yalnizca damga yoklanir --- */
  await ISG.bulut.gonder(false);
  const govdeOncesi = sayac.govde, damgaOncesi = sayac.damga;
  const sonucYoklama = await ISG.bulut.cek(true);
  ok(sonucYoklama === false, 'degisiklik olmayan yoklama "is yok" olarak dondu');
  ok(sayac.damga > damgaOncesi, 'yoklama damga istegi yapti (select=guncelleme)');
  ok(sayac.govde === govdeOncesi, 'ayni surumde TAM KAYIT GOVDESI yeniden indirilmedi');

  /* --- 2) Baska cihaz yazdiysa yoklama govde cekmeye yonlendirir --- */
  const damgaOncesi2 = sayac.damga, govdeOncesi2 = sayac.govde;
  tablo.satir.veri.isyerleri.push({
    id: 'test-Cihaz-B', ad: 'Cihaz-B', tehlikeSinifi: 'tehlikeli',
    calisanSayisi: 20, birim: 'Test', guncelleme: simdiZaman(60000)
  });
  tablo.satir.guncelleme = simdiZaman(60000);
  await ISG.bulut.cek(true);
  ok(sayac.govde > govdeOncesi2, 'uzak damga degisince tam govde cekildi');
  const yerelKimler = ISG.depo.al().isyerleri.map(function (i) { return i.id; });
  ok(yerelKimler.indexOf('test-Cihaz-B') >= 0, 'uzak cihaz kaydi yerele birlesti');
  ok(sayac.damga > damgaOncesi2, 'yoklama once damga istegi ile basladi');


  /* --- 3) Kosullu yazma cakismasi: iki cihaz es zamanli kayit ekliyor --- */
  const patchOncesi = sayac.patch;
  yerelIsyeriEkle('Cihaz-C');
  /* Ayni anda B cihazi buluta yazdi: damga bizim gordugumuzden yeni. */
  tablo.satir.veri.isyerleri.push({
    id: 'test-Cihaz-D', ad: 'Cihaz-D', tehlikeSinifi: 'cokTehlikeli',
    calisanSayisi: 30, birim: 'Test', guncelleme: simdiZaman(120000)
  });
  tablo.satir.guncelleme = simdiZaman(120000);
  const cakismali = await ISG.bulut.gonder(true);
  ok(cakismali === true, 'cakisma yakalandi, birlestirme sonrasi gonderim tamamlandi');
  ok(sayac.patch > patchOncesi, 'kosullu PATCH denendi (guncelleme=eq.damga)');
  ok(ISG.bulut.istatistik().cakisma >= 1,
    'eszamanli degisiklik sayaci isledi (' + ISG.bulut.istatistik().cakisma + ')');
  ok(buluttaIsyeriVar('test-Cihaz-C') && buluttaIsyeriVar('test-Cihaz-D'),
    'bulutta hem bizim (C) hem diger cihazimizin (D) kaydi var -> ezilme yok');
  ok(buluttaIsyeriVar('test-Cihaz-A') && buluttaIsyeriVar('test-Cihaz-B'),
    'onceki kayitlar da bulutta korundu');

  /* --- 3b) S-01 REGRESYON: gorunen satir + bos damga + yerel fazla kayit ---
     Hata zinciri (duzeltme oncesi): tamCek yerelFazla dalinda uzak damgayi
     benimsemiyordu -> gonder damgasiz kaldi -> ilkYuklemeYap -> bosluk
     kaniti "satir var" -> kanitBasarisiz + damga sifirlandi -> cek -> tamCek
     -> ayni dal... Promise hic sonuclanmiyordu; kullanici "ortak kayitta bu
     hesaba gorunmeyen bir kayit var" goruyor, kendi degisikligi buluta HIC
     yazilmiyordu (veri kaybi yok, ama toplam esitleme durusu).
     Kabul: en fazla 1 tam govde GET + 1 kosullu PATCH, promise sonuclanir,
     yerel kayit buluta ulasir, uzak kayit ezilmez. */
  senkronSifirla();
  /* Uzak satir, yerelin BIREBIR kopyasi: boylece uzakFazla=false olur ve
     tamCek'in yerelFazla dali (S-01'in kok nedeni) yurutulur. */
  tablo.satir = {
    oda: 'test-odasi',
    veri: JSON.parse(JSON.stringify(ISG.depo.al())),
    guncelleme: simdiZaman(3000)
  };
  yerelIsyeriEkle('Dongu-Yerel');
  /* Uygulama yeni isyeri icin acil plan iskeletini otomatik uretir; testte
     de uretilmezse birlesim yerelden farkli cikar ve uzakFazla=true olur
     (yani S-01'in dali yine yurutulmez). */
  ISG.depo.acilPlanOtomatikOlustur('test-Dongu-Yerel');
  ISG.depo.kaydet();
  sayacSifirla();
  donguKesici = 6;
  ok(ISG.bulut.ilkYuklemeOnayi() === true, 'S-01: onay verildi (dongu senaryosu)');
  const donguSonucu = await ISG.bulut.cek(false);
  donguKesici = 0;
  ok(donguSonucu === true, 'S-01: promise sonuclandi (sonsuz dongu yok)');
  ok(sayac.govde <= 1, 'S-01: en fazla BIR tam govde GET yapildi (' + sayac.govde + ')');
  ok(sayac.patch === 1, 'S-01: yerel fazlalik tek kosullu PATCH ile yazildi (' + sayac.patch + ')');
  ok(buluttaIsyeriVar('test-Dongu-Yerel'), 'S-01: yerel kayit buluta ulasti');
  ok(buluttaIsyeriVar('test-Cihaz-A') && buluttaIsyeriVar('test-Cihaz-D'),
    'S-01: onceki uzak kayitlar ezilmedi');

  /* --- 3c) S-02 REGRESYON: okunamayan damga (bos guncelleme) + yerel fazlalik ---
     Hata zinciri (duzeltme oncesi): tamCek yerelFazla dalinda uzak damgayi
     BENIMSEYEMEZ (damga bos) -> gonder damgasiz kalir -> ilkYuklemeYap ->
     bosluk kaniti satiri gorur -> kanitBasarisiz + damga sifirlanir -> cek ->
     tamCek (kanitBasarisiz'i sifirlar) -> ayni dal... Promise hic sonuclanmaz,
     iki GET sinirsiz tekrarlanir (P7 S15 kilitlenmesinin ikinci bicimi).
     Kabul: hicbir yazma, en fazla bir tam govde GET, promise sonuclanir ve
     durum "bozuk_kayit" olarak siniflandirilir. */
  senkronSifirla();
  tablo.satir = {
    oda: 'test-odasi',
    veri: JSON.parse(JSON.stringify(ISG.depo.al())),
    guncelleme: ''
  };
  yerelIsyeriEkle('Damgasiz-Yerel');
  ISG.depo.acilPlanOtomatikOlustur('test-Damgasiz-Yerel');
  ISG.depo.kaydet();
  sayacSifirla();
  donguKesici = 6;
  const damgasizSonuc = await ISG.bulut.cek(false);
  donguKesici = 0;
  ok(damgasizSonuc === false, 'S-02: promise sonuclandi (sonsuz dongu yok)');
  ok(sayac.govde <= 1, 'S-02: en fazla BIR tam govde GET yapildi (' + sayac.govde + ')');
  ok(sayac.post === 0 && sayac.patch === 0,
    'S-02: damgasiz satira yazma yapilmadi (POST/PATCH: ' + sayac.post + '/' + sayac.patch + ')');
  ok(sayac.sayim === 0, 'S-02: onay/kanit turu baslamadi (sayim: ' + sayac.sayim + ')');
  ok(ISG.bulut.cekimDurumu().cekim === 'bozuk_kayit',
    'S-02: durum "bozuk_kayit" olarak siniflandi: ' + ISG.bulut.cekimDurumu().cekim);
  ok(!buluttaIsyeriVar('test-Damgasiz-Yerel'),
    'S-02: yerel fazlalik damgasiz satira yazilmadi (veri kaybi yok, ezme yok)');

  /* S-02 sonrasi ortak durumu sonraki senaryolar icin temizle: damga yeniden
     okunabilir olur, birlesim kosullu yazmayla buluta iner (kirli=false). */
  tablo.satir.guncelleme = simdiZaman(6000);
  senaryoSifirla();
  const damgaOnarim = await ISG.bulut.cek(false);
  ok(damgaOnarim === true && buluttaIsyeriVar('test-Damgasiz-Yerel'),
    'S-02: damga yeniden okununca birlesim kosullu yazmayla tamamlandi');

  /* --- 4) Geri cekilme: ulasilamayan sunucuda hata sayaci yukselir --- */
  cevrimdisi = true;
  yerelIsyeriEkle('Cihaz-E');
  const cevrimdisiSonuc = await ISG.bulut.gonder(true);
  ok(cevrimdisiSonuc === false, 'cevrimdisi gonderim basarisiz dondu');
  const hataSayaci = ISG.bulut.istatistik().ardicHata;
  ok(hataSayaci >= 1, 'ardisik hata sayaci yukseldi (' + hataSayaci + ') -> geri cekilme');
  const ilkKademe = ISG.bulut.istatistik();
  ok(ilkKademe.atlamaHedefi >= 1 && ilkKademe.etkinAralik >= 60,
    'ilk hatada yoklama en az ikiye katlandi: ' + ilkKademe.etkinAralik + ' sn (ayar 30 sn)');
  ok(ISG.bulut.ozet().hata === true, 'ozet hata durumu tasiyor: ' + ISG.bulut.ozet().ayrinti);

  await ISG.bulut.gonder(true);
  const ikinciKademe = ISG.bulut.istatistik();
  ok(ikinciKademe.etkinAralik > ilkKademe.etkinAralik,
    'ikinci ardisik hatada geri cekilme buyudu: ' + ikinciKademe.etkinAralik + ' sn');
  ok(ikinciKademe.etkinAralik <= 30 * 16,
    'geri cekilme ust sinirda duruyor ( sonsuza buyumuyor): ' + ikinciKademe.etkinAralik + ' sn');

  cevrimdisi = false;
  const toparlama = await ISG.bulut.gonder(true);
  ok(toparlama === true, 'baglanti duzelince bekleyen degisiklik gonderildi');
  ok(ISG.bulut.istatistik().ardicHata === 0,
    'basarili tur geri cekilmeyi sifirladi (' + ISG.bulut.istatistik().ardicHata + ')');
  ok(ISG.bulut.istatistik().etkinAralik === 30,
    'ritim yapilandirilan araliga dondu: ' + ISG.bulut.istatistik().etkinAralik + ' sn');
  ok(buluttaIsyeriVar('test-Cihaz-E'), 'cevrimdisi eklenen kayit sonunda buluta ulasti');

  /* --- 4b) R-2: yeniden baglanti (online olayi) ---
     Cihaz cevrimdisiyken yerel degisiklik birikir (kirli). Tarayici "online"
     olayi verdiginde esitleme KENDILIGINDEN devam etmelidir: bekleyen
     degisiklik buluta gider, geri cekilme sayaci sifirlanir ve tek olay
     sinirli sayida istek uretir (zincir kendini beslemez).
     `baslat()` yinelenmeye dayaniklidir: dinleyiciler/zamanlayicilar cogalmaz. */
  senkronSifirla();
  ok(ISG.bulut.ilkYuklemeOnayi() === true, 'R-2: onay verildi (baslangic satiri)');
  await ISG.bulut.gonder(true);          /* damga bilinir: satir bulutta */
  ok(!!tablo.satir, 'R-2: baslangic satiri bulutta');
  ISG.bulut.baslat();
  ISG.bulut.baslat();                    /* yinelenen baslat: cokme/cogalma yok */
  await bekle(60);

  cevrimdisi = true;
  await ISG.bulut.cek(true);             /* hata: geri cekilme kademesi */
  const cevrimdisiHata = ISG.bulut.istatistik().ardicHata;
  ok(cevrimdisiHata >= 1,
    'R-2: cevrimdisi turda ardisik hata sayaci artti (' + cevrimdisiHata + ')');

  /* Cevrimdisiyken yerel degisiklik: buluta GONDERILMEDI, bekliyor. */
  const bekleyenKayit = yerelIsyeriEkle('Cevrimdisi-Bekleyen');
  ok(!buluttaIsyeriVar(bekleyenKayit),
    'R-2: cevrimdisi degisiklik henuz buluta gitmedi (yerelde bekliyor)');

  const oncekiIstek = gunluk.length;
  cevrimdisi = false;
  pencere.dispatchEvent(new pencere.Event('online'));
  for (let i = 0; i < 40 && !buluttaIsyeriVar(bekleyenKayit); i += 1) {
    await bekle(25);                     /* olay dinleyicisi promise dondurmez */
  }
  ok(buluttaIsyeriVar(bekleyenKayit),
    'R-2: online olayi bekleyen yerel degisikligi buluta gonderdi');
  ok(ISG.bulut.istatistik().ardicHata === 0,
    'R-2: basarili tur geri cekilmeyi sifirladi (' + ISG.bulut.istatistik().ardicHata + ')');
  const olayIstek = gunluk.length - oncekiIstek;
  ok(olayIstek >= 1 && olayIstek <= 3,
    'R-2: tek online olayi sinirli istek uretti (' + olayIstek + ')');
  await bekle(150);
  ok(gunluk.length - oncekiIstek === olayIstek,
    'R-2: olay sonrasi kendini besleyen istek tekrari yok ('
      + (gunluk.length - oncekiIstek) + ')');

  /* ================= P0-2: ilk yükleme kapıları =================
     Kural: yerel veri varken buluta yazmak için (a) bulutun BOŞ olduğu
     kanıtlanmalı, (b) kullanıcı açık onay vermeli. İkisi de yoksa hiçbir
     yazma isteği oluşmaz ve yerel veri korunur. */
  function senkronSifirla() {
    senaryoSifirla();
    tablo.satir = null;
    Object.keys(sayac).forEach((k) => { sayac[k] = 0; });
    gunluk.length = 0;
    ISG.bulut.ayarYaz({
      url: 'https://test-sunucu.supabase.co', anahtar: 'test-anahtari',
      oda: 'test-odasi', otomatik: false, aralik: 30
    }, { sifirla: true });
  }

  function sayacSifirla() {
    Object.keys(sayac).forEach(function (k) { sayac[k] = 0; });
  }

  /* --- 5) Onaysız sessiz tur: boşluk kanıtı istenir, hiçbir satır yazılmaz --- */
  senkronSifirla();
  const onaysizTur = await ISG.bulut.gonder(false);
  ok(onaysizTur === false, 'onay yokken ilk yukleme yapilmadi');
  ok(sayac.post === 0 && sayac.patch === 0,
    'onay yokken tek bir POST/PATCH istegi bile olusmadi (' + sayac.post + '/' + sayac.patch + ')');
  ok(sayac.sayim === 1, 'bosluk kaniti (count) istendi: ' + sayac.sayim);
  ok(ISG.bulut.cekimDurumu().cekim === 'onay_bekliyor',
    'sessiz tur "onay bekliyor" olarak isaretlendi: ' + ISG.bulut.cekimDurumu().cekim);
  ok(tablo.satir === null, 'buluta tek satir bile yazilmadi');

  /* --- 6) Sayım başlığı okunamazsa "boş" kanıtlanmaz: onay verilse de yazma yok --- */
  senkronSifirla();
  senaryo.sayimBasligi = 'yok';
  ok(ISG.bulut.ilkYuklemeOnayi() === true, 'onay verildi (basliksiz sayim senaryosu)');
  const basliksizTur = await ISG.bulut.gonder(false);
  ok(basliksizTur === false, 'sayim basligi yokken yazma yapilmadi');
  ok(sayac.post === 0 && sayac.patch === 0, 'kanit yokken yazma istegi olusmadi');
  ok(ISG.bulut.cekimDurumu().cekim === 'bos_dogrulanamadi',
    'durum "bos dogrulanamadi": ' + ISG.bulut.cekimDurumu().cekim);
  ok(tablo.satir === null, 'bulut bos varsayilip yazilmadi');

  /* --- 7) Sayım > 0 ama satır görünmüyorsa (RLS): yazma yok, tekrar sayım yok --- */
  senkronSifirla();
  senaryo.sayimBasligi = 1;
  const gizli1 = await ISG.bulut.gonder(false);
  ok(gizli1 === false, 'sayim > 0 iken ilk yukleme yapilmadi');
  ok(sayac.post === 0 && sayac.patch === 0, 'gizli satir varken yazma istegi olusmadi');
  ok(sayac.sayim === 1, 'bosluk kaniti bir kez istendi: ' + sayac.sayim);
  ok(ISG.bulut.cekimDurumu().cekim === 'veri_var',
    'durum "veri var" (bos kanitlanmadi): ' + ISG.bulut.cekimDurumu().cekim);
  const gizli2 = await ISG.bulut.gonder(false);
  ok(gizli2 === false && sayac.sayim === 1,
    'ayni oturumda sayim tekrar sorulmadi (istek dongusu yok): ' + sayac.sayim);
  ISG.bulut.ilkYuklemeOnayi();
  const gizli3 = await ISG.bulut.gonder(false);
  ok(gizli3 === false && sayac.post === 0,
    'onay verilse bile sayim > 0 iken korlemesine POST yok');
  ok(sayac.patch === 0 && tablo.satir === null, 'gizli satir hicbir yazmayla ezilmedi');

  /* --- 8) Onay tek kullanımlık ve veri imzasına bağlı --- */
  senkronSifirla();
  ok(ISG.bulut.ilkYuklemeOnayi() === true, 'onay verildi (imza senaryosu)');
  yerelIsyeriEkle('OnaySonrasi');
  ok(ISG.bulut.onayGecerliMi() === false, 'veri degisince onay dustu (eski imza gecersiz)');
  const imzaSonrasiTur = await ISG.bulut.gonder(false);
  ok(imzaSonrasiTur === false && sayac.post === 0,
    'veri degistikten sonra eski onayla yazilmadi');

  senkronSifirla();
  ISG.bulut.ilkYuklemeOnayi();
  const onayliTur = await ISG.bulut.gonder(false);
  ok(onayliTur === true, 'onayli ilk yukleme basarili');
  ok(ISG.bulut.onayGecerliMi() === false, 'onay yazma sonrasi tuketildi');
  ok(sayac.post === 1 && sayac.patch === 0, 'ilk yukleme tek POST ile yapildi');

  /* --- 9) 409 yarışı: arada başka cihaz yazdıysa körlemesine ezilmez --- */
  senkronSifirla();
  senaryo.postCakisma = true;
  const yarisKaydi = yerelIsyeriEkle('Cihaz-Yaris');
  ISG.bulut.ilkYuklemeOnayi();
  const yarisTuru = await ISG.bulut.gonder(false);
  ok(yarisTuru === true, '409 sonrasi cek-birlestir ile esitleme tamamlandi');
  ok(buluttaIsyeriVar('test-Yabanci'), 'diger cihazin kaydi korundu (ezilmedi)');
  ok(buluttaIsyeriVar(yarisKaydi), 'bizim kaydimiz birlestimle buluta ulasti');
  ok(sayac.post === 1 && sayac.patch >= 1,
    'cakisma sonrasi POST tekrar edilmedi, kosullu PATCH kullanildi ('
      + sayac.post + '/' + sayac.patch + ')');

  /* --- 10) Belirsiz yazma: 2xx ama gövde yok -> başarı sayılmaz, sonra doğrulanır --- */
  senkronSifirla();
  senaryo.postBosGovde = true;
  ISG.bulut.ilkYuklemeOnayi();
  const belirsizTur = await ISG.bulut.gonder(false);
  ok(belirsizTur === false, 'govdesiz 2xx yanit basari sayilmadi');
  ok(ISG.bulut.cekimDurumu().cekim === 'yazma_belirsiz',
    'durum "yazma belirsiz" olarak korundu: ' + ISG.bulut.cekimDurumu().cekim);
  ok(tablo.satir !== null, 'yazma sunucuda uygulanmis (govde kayboldu)');
  const bilinmeyenDamga = tablo.satir ? tablo.satir.guncelleme : '';

  senaryoSifirla();
  const dogrulamaTuru = await ISG.bulut.cek(true);
  ok(typeof dogrulamaTuru === 'boolean', 'belirsiz yazma sonrasi dogrulama turu calisti');
  ok(ISG.bulut.cekimDurumu().cekim !== 'yazma_belirsiz',
    'dogrulama sonrasi "belirsiz" etiketi temizlendi: ' + ISG.bulut.cekimDurumu().cekim);

  const belirsizSonrasi = yerelIsyeriEkle('Belirsiz-Sonrasi');
  const devamTuru = await ISG.bulut.gonder(false);
  ok(devamTuru === true, 'belirsiz yazma sonrasi esitleme kaldigi yerden surdu');
  ok(buluttaIsyeriVar(belirsizSonrasi), 'yeni yerel kayit buluta yazildi');
  const kosulluYazma = gunluk.filter((k) => k.yontem === 'PATCH').pop();
  ok(!!kosulluYazma && kosulluYazma.damga === 'eq.' + bilinmeyenDamga,
    'kosullu yazma sunucudan ogrenilen damgaya baglandi: '
      + (kosulluYazma ? kosulluYazma.damga : 'PATCH yok'));


  /* ================= F-2: yazma yetkisi ön denetimi =================
     Kural: yazma yetkisi YOKSA ilk yükleme akışı hiç başlamaz. Ne onay
     diyaloğu açılır ne boşluk sayımı istenir ne de POST/PATCH oluşur; yerel
     veri cihazda korunur (silinmez). Aynı kapı `gonder()`, `ilkYuklemeYap()`
     ve `ilkYaz()` içinde çağrılır; bu bölüm üç yolu da ayrı ayrı ölçer. */
  function bekle(ms) { return new Promise((coz) => setTimeout(coz, ms || 40)); }

  const diyalogVar = function () {
    return !!pencere.document.getElementById('bulutIlkYuklemeDiyalog');
  };

  /* --- 11) Salt okunur rol: onay diyalogu yok, tek istek yok --- */
  senkronSifirla();
  const saltOkunurKayit = yerelIsyeriEkle('SaltOkunur');
  ISG.yetki.oturumAc(goruntuleyici);
  ok(ISG.bulut.yazmaDurumu().kod === 'salt-okunur',
    'salt okunur rolde yazma durumu: ' + ISG.bulut.yazmaDurumu().kod);
  ok(ISG.bulut.ilkYuklemeOnayi() === true, 'onay verildi (salt okunur senaryosu)');
  const saltOkunurTur = await ISG.bulut.gonder(true);
  ok(saltOkunurTur === false, 'salt okunur rolde gonderim yapilmadi');
  ok(sayac.sayim === 0 && sayac.post === 0 && sayac.patch === 0,
    'salt okunur rolde hicbir istek olusmadi (sayim/POST/PATCH: ' +
      sayac.sayim + '/' + sayac.post + '/' + sayac.patch + ')');
  ok(!diyalogVar(), 'salt okunur rolde onay diyalogu ACILMADI');
  ok(ISG.bulut.cekimDurumu().cekim === 'yetki_yok',
    'durum "yetki_yok" olarak isaretlendi: ' + ISG.bulut.cekimDurumu().cekim);
  ok(ISG.depo.al().isyerleri.some((i) => i && i.id === saltOkunurKayit),
    'yerel kayit silinmedi (cihazda korunuyor)');
  ok(ISG.bulut.ozet().yazmaKapali === true && ISG.bulut.ozet().yazmaKodu === 'salt-okunur',
    'arayuz ozeti "yazma kapali / salt okunur" diyor: ' + ISG.bulut.ozet().metin);
  ok(String(ISG.bulut.ozet().ayrinti || '').indexOf('buluta gönderilmedi') !== -1,
    'ozet yerel verinin buluta gonderilmedigini yaziyor');

  /* --- 12) Diyalog acikken oturum salt okunur olursa onay yazmaya donusmez --- */
  senkronSifirla();
  ISG.yetki.oturumAc(yazici);
  const diyalogKaydi = yerelIsyeriEkle('DiyalogSonrasi');
  const diyalogSozu = ISG.bulut.gonder(true); /* damga yok -> onay diyalogu */
  await bekle(40);
  ok(diyalogVar(), 'yazabilen oturumda onay diyalogu acildi');
  ok(sayac.sayim === 1, 'diyalog oncesi bosluk kaniti bir kez istendi: ' + sayac.sayim);
  /* Kullanici diyalogu gorurken oturum salt okunur hale geliyor. */
  ISG.yetki.oturumAc(goruntuleyici);
  const onayDugmesi = pencere.document
    .querySelector('#bulutIlkYuklemeDiyalog [data-secim="yukle"]');
  ok(!!onayDugmesi, 'diyalogdaki "Buluta yukle" dugmesi bulundu');
  if (onayDugmesi) { onayDugmesi.click(); }
  const diyalogSonuc = await diyalogSozu;
  ok(diyalogSonuc === false, 'yetki dusunce onay yazmaya donusmedi');
  ok(sayac.post === 0 && sayac.patch === 0,
    'diyalog sonrasi tek bir POST/PATCH bile olusmadi (' + sayac.post + '/' + sayac.patch + ')');
  ok(sayac.sayim === 1,
    'onay sonrasi bosluk sayimi tekrar istenmedi (kapi sayimdan ONCE): ' + sayac.sayim);
  ok(!diyalogVar(), 'diyalog kapandi ve DOMdan kaldirildi');
  ok(ISG.bulut.cekimDurumu().cekim === 'yetki_yok',
    'diyalog sonrasi durum "yetki_yok": ' + ISG.bulut.cekimDurumu().cekim);
  ok(ISG.depo.al().isyerleri.some((i) => i && i.id === diyalogKaydi),
    'diyalog sonrasi yerel kayit korundu');
  ok(tablo.satir === null, 'diyalog sonrasi buluta tek satir bile yazilmadi');

  /* --- 13) Sunucu 403: reddedilen yazma ayni oturumda yinelenmez --- */
  ISG.yetki.oturumAc(yazici);
  senkronSifirla();
  senaryo.postDurum = 403;
  const redKaydi = yerelIsyeriEkle('YazmaReddi');
  ISG.bulut.ilkYuklemeOnayi();
  const redTuru = await ISG.bulut.gonder(false);
  ok(redTuru === false, '403 alan ilk yukleme basarisiz dondu');
  ok(sayac.post === 1, '403 icin yalnizca tek POST denendi: ' + sayac.post);
  ok(ISG.bulut.yazmaDurumu().kod === 'sunucu-reddi',
    'sunucu reddi hatirlandi: ' + ISG.bulut.yazmaDurumu().kod);
  ok(ISG.bulut.cekimDurumu().cekim === 'yetki_yok',
    '403 sonrasi durum "yetki_yok": ' + ISG.bulut.cekimDurumu().cekim);
  ok(tablo.satir === null, '403 sonrasi buluta hic satir yazilmadi');
  ok(ISG.depo.al().isyerleri.some((i) => i && i.id === redKaydi),
    '403 sonrasi yerel kayit korundu (silinmedi)');
  ok(ISG.bulut.ozet().yazmaKodu === 'sunucu-reddi',
    'arayuz ozeti sunucu reddini gosteriyor: ' + ISG.bulut.ozet().metin);

  senaryoSifirla(); /* sunucu artik 403 dondurmuyor */
  ISG.bulut.ilkYuklemeOnayi();
  const yineleme = await ISG.bulut.gonder(true);
  ok(yineleme === false && sayac.post === 1,
    'ayni oturumda yeniden yazma denenmedi (403 dongusu yok): POST ' + sayac.post);
  ok(!diyalogVar(), 'sunucu reddi hatirlanirken onay diyalogu ACILMADI');
  ok(sayac.sayim === 1,
    'sunucu reddi hatirlanirken bosluk sayimi da istenmedi: ' + sayac.sayim);

  /* --- 14) F-3: kalici "bosluk dogrulandi" bayragi kaldirildi --- */
  const bulutKaynak = dosyaOku('assets/js/bulut.js');
  ok(!/durum\.boslukDogrulandi\s*=/.test(bulutKaynak),
    'F-3: kalici bosluk dogrulama bayragina artik deger atanmiyor');
  const kayitliDurum = JSON.parse(pencere.localStorage.getItem('isgtakip.bulut.durum') || '{}');
  ok(!('boslukDogrulandi' in kayitliDurum),
    'F-3: kayitli durumda boslukDogrulandi alani yok');

  /* --- 15) Yetki geri gelince yazma yeniden mumkun (kapi asiri kilitlemiyor) --- */
  ISG.yetki.oturumAc(yazici);
  ok(ISG.bulut.yazmaDurumu().izinli === true,
    'yazabilen oturumda sunucu reddi kaydi tasinmadi, yazma izinli');
  senkronSifirla();
  const yetkiGeriKayit = yerelIsyeriEkle('YetkiGeri');
  ISG.bulut.ilkYuklemeOnayi();
  const yenidenTur = await ISG.bulut.gonder(false);
  ok(yenidenTur === true, 'yazma yetkisi varken esitleme yeniden basarili');
  ok(sayac.post === 1 && sayac.patch === 0,
    'basarili ilk yukleme tek POST ile yapildi (' + sayac.post + '/' + sayac.patch + ')');
  ok(buluttaIsyeriVar(yetkiGeriKayit), 'yeni yerel kayit buluta ulasti');
  ISG.yetki.oturumKapat();

  /* ================= H.8-B (R-1): oturum yoksa buluta yazilmaz ============
     Kural: imzali oturum yokken (giris ekrani, cikis sonrasi, suresi dolmus
     oturum) ortak kayda YAZAN hicbir istek olusmaz. Okuma/yoklama surer,
     yerel kayit cihazda kalir ve giris sonrasi gonderim kaybolmaz. */
  senkronSifirla();
  ISG.yetki.oturumKapat();
  const oturumsuzKayit = yerelIsyeriEkle('Oturumsuz');
  ok(ISG.bulut.yazmaDurumu().kod === 'oturum-yok' && ISG.bulut.yazmaDurumu().izinli === false,
    'oturum yokken yazma durumu "oturum-yok": ' + ISG.bulut.yazmaDurumu().kod);
  ok(String(ISG.bulut.yazmaDurumu().mesaj || '').toLowerCase().indexOf('oturum') !== -1,
    'oturum yok mesaji kullaniciya oturum acmasini soyluyor');
  ISG.bulut.ilkYuklemeOnayi(); /* onay verilse bile yazma acilmamali */
  const oturumsuzTur = await ISG.bulut.gonder(true);
  ok(oturumsuzTur === false, 'oturum yokken gonderim yapilmadi');
  ok(sayac.sayim === 0 && sayac.post === 0 && sayac.patch === 0,
    'oturum yokken hicbir bulut istegi olusmadi (sayim/POST/PATCH: ' +
      sayac.sayim + '/' + sayac.post + '/' + sayac.patch + ')');
  ok(!diyalogVar(), 'oturum yokken ilk yukleme onay diyalogu ACILMADI');
  ok(ISG.bulut.cekimDurumu().cekim === 'yetki_yok',
    'oturum yokken durum "yetki_yok": ' + ISG.bulut.cekimDurumu().cekim);
  ok(ISG.bulut.ozet().yazmaKapali === true && ISG.bulut.ozet().yazmaKodu === 'oturum-yok',
    'arayuz ozeti "oturum yok" gosteriyor: ' + ISG.bulut.ozet().metin);
  ok(String(ISG.bulut.ozet().ayrinti || '').indexOf('gönderilmeyi bekleyen') !== -1,
    'oturum yokken bekleyen degisiklik isareti KORUNDU (giris sonrasi kaybolmaz)');
  ok(ISG.depo.al().isyerleri.some((i) => i && i.id === oturumsuzKayit),
    'oturum yokken yerel kayit silinmedi');
  ok(tablo.satir === null, 'oturum yokken buluta tek satir bile yazilmadi');

  /* --- R-1b) Okuma oturum istemez: yoklama ve birlestirme surer --- */
  senkronSifirla();
  const bosVeri = typeof ISG.BOS_VERI === 'function'
    ? JSON.parse(JSON.stringify(ISG.BOS_VERI())) : { isyerleri: [], personel: [] };
  if (!Array.isArray(bosVeri.isyerleri)) { bosVeri.isyerleri = []; }
  bosVeri.isyerleri.push({
    id: 'test-UzakOkuma', ad: 'UzakOkuma', tehlikeSinifi: 'azTehlikeli',
    calisanSayisi: 5, birim: 'Test', guncelleme: simdiZaman(3000)
  });
  tablo.satir = { oda: 'test-odasi', veri: bosVeri, guncelleme: simdiZaman(3000) };
  const oturumsuzOkuma = await ISG.bulut.cek(true);
  ok(typeof oturumsuzOkuma === 'boolean',
    'oturum yokken OKUMA hatasiz dondu (yoklama surdu): ' + oturumsuzOkuma);
  ok(ISG.depo.al().isyerleri.some((i) => i && i.id === 'test-UzakOkuma'),
    'oturum yokken uzak kayit yerele birlesti');
  ok(sayac.post === 0 && sayac.patch === 0,
    'okuma turunda yazma istegi olusmadi (' + sayac.post + '/' + sayac.patch + ')');
  const oturumsuzEsitleme = await ISG.bulut.senkronla(true);
  ok(oturumsuzEsitleme === true,
    'oturum yokken elle esitleme okumayi tamamladi ve hata vermedi');

  /* --- R-1c) Giris yapilinca kapi acilir (kalici kilit yok) --- */
  ISG.yetki.oturumAc(yazici);
  ok(ISG.bulut.yazmaDurumu().izinli === true,
    'giris sonrasi yazma yeniden izinli: ' + ISG.bulut.yazmaDurumu().kod);
  senkronSifirla();
  const girisSonrasiKayit = yerelIsyeriEkle('GirisSonrasi');
  ISG.bulut.ilkYuklemeOnayi();
  const girisSonrasiTur = await ISG.bulut.gonder(false);
  ok(girisSonrasiTur === true && buluttaIsyeriVar(girisSonrasiKayit),
    'giris sonrasi bekleyen yerel kayit buluta ulasti');

  /* --- H.8-B: 401 ve 403 AYRI mesajlanir, kayit KAPSAMLIDIR --- */
  ISG.yetki.oturumAc(yazici);
  senkronSifirla();
  senaryo.postDurum = 401;
  ISG.bulut.ilkYuklemeOnayi();
  const tur401 = await ISG.bulut.gonder(false);
  const mesaj401 = String(ISG.bulut.yazmaDurumu().mesaj || '');
  ok(tur401 === false && sayac.post === 1, '401 icin tek POST denendi: ' + sayac.post);
  ok(ISG.bulut.yazmaDurumu().kod === 'sunucu-reddi', '401 sunucu reddi olarak hatirlandi');
  ok(mesaj401.indexOf('401') !== -1 && mesaj401.indexOf('Yeniden giriş') !== -1,
    '401 mesaji yeniden giris istiyor: ' + mesaj401);
  /* Oda degisince red BU odaya ait kalir: yeni oda salt okunur gorunmez. */
  ISG.bulut.ayarYaz({
    url: 'https://test-sunucu.supabase.co', anahtar: 'test-anahtari',
    oda: 'test-odasi-b', otomatik: false, aralik: 30
  }, { sifirla: true });
  ok(ISG.bulut.yazmaDurumu().izinli === true,
    'baska odaya gecince 401 kaydi tasinmadi (kapsam: oda)');
  /* Ayar degisikliginin tetikledigi arka plan turu otursun; olcum temiz olsun. */
  await ISG.bulut.boslugaBekle(2000);
  tablo.satir = null;
  sayacSifirla();
  senaryo.postDurum = 403;
  ISG.bulut.ilkYuklemeOnayi();
  const tur403 = await ISG.bulut.gonder(false);
  const mesaj403 = String(ISG.bulut.yazmaDurumu().mesaj || '');
  ok(tur403 === false && sayac.post === 1, '403 icin tek POST denendi: ' + sayac.post);
  ok(mesaj403.indexOf('403') !== -1 && mesaj403.indexOf('izin vermiyor') !== -1,
    '403 mesaji yazma yetkisi olmadigini soyluyor: ' + mesaj403);
  ok(mesaj403 !== mesaj401, '401 ve 403 mesajlari birbirinden AYRI');
  /* Adres degisince de red tasinmaz (kapsam: sunucu adresi). */
  ISG.bulut.ayarYaz({
    url: 'https://baska-sunucu.supabase.co', anahtar: 'test-anahtari',
    oda: 'test-odasi-b', otomatik: false, aralik: 30
  }, { sifirla: true });
  ok(ISG.bulut.yazmaDurumu().izinli === true,
    'baska sunucu adresine gecince 403 kaydi tasinmadi');
  /* URL normalizasyonu: sonda egik cizgi AYNI kapsam sayilir. */
  ISG.bulut.ayarYaz({
    url: 'https://test-sunucu.supabase.co', anahtar: 'test-anahtari',
    oda: 'test-odasi-b', otomatik: false, aralik: 30
  }, { sifirla: true });
  await ISG.bulut.boslugaBekle(2000);
  tablo.satir = null;
  sayacSifirla();
  senaryo.postDurum = 403;
  ISG.bulut.ilkYuklemeOnayi();
  await ISG.bulut.gonder(false);
  ok(sayac.post === 1, 'normalize URL denemesinde tek POST: ' + sayac.post);
  ISG.bulut.ayarYaz({
    url: 'https://test-sunucu.supabase.co/', anahtar: 'test-anahtari',
    oda: 'test-odasi-b', otomatik: false, aralik: 30
  }, { sifirla: true });
  ok(ISG.bulut.yazmaDurumu().kod === 'sunucu-reddi',
    'ayni adresin egik cizgili yazimi AYNI kapsam sayildi (normalize URL)');
  ISG.yetki.oturumKapat();

  /* ================= H.8-C: sunucu hata mesaji guvenlik filtresi ==========
     Kural: sunucunun `message`/`hint`/`details`/`code` alanlari kullaniciya
     TASINMAZ. Bu alanlar API anahtari, JWT, Bearer token, Supabase URL sorgu
     parametresi, kisisel veri ya da tablo/kolon-RLS politika ayrintisi
     icerebilir; HTML kacisi bunlari GIZLEMEZ. Hem okuma (cek) hem yazma
     (gonder) yolu AYNI sabit politikayi kullanir; HTTP kodu ve hata sinifi
     programatik olarak korunur (401 -> yeniden giris, 403 -> yetki yok). */
  ISG.yetki.oturumAc(yazici);

  const HASSAS = [
    {
      ad: 'message icinde API anahtari',
      gizli: ['sb_secret_ABC123XYZ789'],
      govde: { message: 'invalid api key sb_secret_ABC123XYZ789', code: 'PGRST301' }
    },
    {
      ad: 'hint icinde JWT',
      gizli: ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2wiOiJhZG1pbiJ9.imza123'],
      govde: { message: 'yetkisiz', hint: 'jwt: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2wiOiJhZG1pbiJ9.imza123' }
    },
    {
      ad: 'message icinde Bearer token',
      gizli: ['Bearer 9f8e7d6c5b4a'],
      govde: { message: 'Authorization: Bearer 9f8e7d6c5b4a reddedildi' }
    },
    {
      ad: 'hint icinde Supabase URL sorgu parametresi',
      gizli: ['gizli-proje.supabase.co', 'apikey=sb_secret_ABC123XYZ789', 'oda=eq.gizli'],
      govde: { hint: 'GET https://gizli-proje.supabase.co/rest/v1/isg_veri?apikey=sb_secret_ABC123XYZ789&oda=eq.gizli' }
    },
    {
      ad: 'message icinde e-posta ve telefon',
      gizli: ['mehmet.yilmaz@ornek.com', '+90 532 123 45 67'],
      govde: { message: 'kullanici mehmet.yilmaz@ornek.com / +90 532 123 45 67 bulunamadi' }
    },
    {
      ad: 'message icinde tablo/kolon ve politika ayrintisi',
      gizli: ['row-level security policy', 'column "veri"', 'isg_veri'],
      govde: {
        message: 'relation "isg_veri" column "veri" violates row-level security policy for table isg_veri',
        details: 'tablo isg_veri, kolon veri, politika uye_yazar'
      }
    },
    {
      ad: 'normal HTTP 400',
      gizli: ['gecersiz istek'],
      govde: { message: 'gecersiz istek' }
    }
  ];

  /* Kullaniciya giden HER metin taranir: durum ozeti, cekim mesaji, yazma
     durumu mesaji ve DOM bildirim kutulari. Gizli veriden tek parca
     kalmamalidir. */
  function kullaniciMetinleri() {
    const parcalar = [];
    const ozet = ISG.bulut.ozet();
    parcalar.push(String(ozet.metin || ''), String(ozet.ayrinti || ''));
    parcalar.push(String(ISG.bulut.cekimDurumu().mesaj || ''));
    parcalar.push(String(ISG.bulut.yazmaDurumu().mesaj || ''));
    const kap = pencere.document.getElementById('bildirimler');
    if (kap) { parcalar.push(String(kap.textContent || '')); }
    return parcalar.join(' | ');
  }
  function sizintiYok(etiket, gizliler) {
    const metin = kullaniciMetinleri();
    const sizan = (gizliler || []).filter((g) => metin.indexOf(g) !== -1);
    ok(sizan.length === 0, 'H.8-C ' + etiket + ': ham sunucu metni kullaniciya TASINMADI'
      + (sizan.length ? ' (sizan: ' + sizan.join(' , ') + ')' : ''));
    return metin;
  }

  /* --- H.8-C-a) OKUMA yolu (cek): her senaryoda sabit metin --- */
  for (const durum of HASSAS) {
    senkronSifirla();
    tablo.satir = null;
    senaryo.getDurum = 400;
    senaryo.hataGovdesi = durum.govde;
    const okumaTuru = await ISG.bulut.cek(false);
    ok(okumaTuru === false, 'H.8-C okuma: hata turu basarisiz dondu (' + durum.ad + ')');
    ok(ISG.bulut.cekimDurumu().cekim === 'http_hatasi',
      'H.8-C okuma: hata sinifi korundu (http_hatasi) (' + durum.ad + ')');
    const okumaMetni = sizintiYok('okuma / ' + durum.ad, durum.gizli);
    ok(okumaMetni.indexOf('HTTP 400') !== -1,
      'H.8-C okuma: HTTP kodu kullaniciya sabit metinle bildirildi (' + durum.ad + ')');
  }

  /* --- H.8-C-b) YAZMA yolu (gonder): ayni sabit politika --- */
  let hassasSayac = 0;
  for (const durum of HASSAS) {
    hassasSayac += 1;
    senkronSifirla();
    const kayit = yerelIsyeriEkle('Hassas' + hassasSayac);
    senaryo.postDurum = 400;
    senaryo.hataGovdesi = durum.govde;
    ISG.bulut.ilkYuklemeOnayi();
    const yazmaTuru = await ISG.bulut.gonder(true);
    ok(yazmaTuru === false, 'H.8-C yazma: hata turu basarisiz dondu (' + durum.ad + ')');
    ok(sayac.post === 1, 'H.8-C yazma: tek POST denendi (' + durum.ad + '): ' + sayac.post);
    ok(ISG.bulut.cekimDurumu().cekim === 'http_hatasi',
      'H.8-C yazma: hata sinifi korundu (http_hatasi) (' + durum.ad + ')');
    const yazmaMetni = sizintiYok('yazma / ' + durum.ad, durum.gizli);
    ok(yazmaMetni.indexOf('HTTP 400') !== -1,
      'H.8-C yazma: HTTP kodu kullaniciya sabit metinle bildirildi (' + durum.ad + ')');
    ok(ISG.depo.al().isyerleri.some((i) => i && i.id === kayit),
      'H.8-C yazma: YEREL KAYIT korundu (' + durum.ad + ')');
    ok(!buluttaIsyeriVar(kayit), 'H.8-C yazma: basarisiz yazma buluta satir birakmadi (' + durum.ad + ')');
    ok(ISG.bulut.ozet().hata === true,
      'H.8-C yazma: arayuz hatayi gosteriyor, basari iddia etmiyor (' + durum.ad + ')');
  }

  /* --- H.8-C-c) OKUMA yolunda 401/403: sabit ve AYRI metinler --- */
  senkronSifirla();
  tablo.satir = null;
  senaryo.getDurum = 401;
  senaryo.hataGovdesi = {
    message: 'JWT expired: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2wiOiJhZG1pbiJ9.imza123',
    hint: 'https://gizli-proje.supabase.co/rest/v1/isg_veri?apikey=sb_secret_ABC123XYZ789'
  };
  await ISG.bulut.cek(false);
  ok(ISG.bulut.cekimDurumu().cekim === 'yetki_yok',
    'H.8-C okuma 401: yetki_yok olarak siniflandi');
  sizintiYok('okuma / HTTP 401', ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9', 'gizli-proje.supabase.co',
    'sb_secret_ABC123XYZ789']);
  const okuma401Mesaj = String(ISG.bulut.ozet().ayrinti || '');
  ok(okuma401Mesaj.indexOf('401') !== -1 && okuma401Mesaj.indexOf('Yeniden giriş') !== -1,
    'H.8-C okuma 401: sabit "yeniden giris" mesaji korundu: ' + okuma401Mesaj);

  senkronSifirla();
  tablo.satir = null;
  senaryo.getDurum = 403;
  senaryo.hataGovdesi = { message: 'RLS: relation "isg_veri" politika uye_yazar reddetti', code: '42501' };
  await ISG.bulut.cek(false);
  ok(ISG.bulut.cekimDurumu().cekim === 'yetki_yok',
    'H.8-C okuma 403: yetki_yok olarak siniflandi');
  sizintiYok('okuma / HTTP 403', ['row-level security', 'politika uye_yazar', '42501']);
  const okuma403Mesaj = String(ISG.bulut.ozet().ayrinti || '');
  ok(okuma403Mesaj.indexOf('403') !== -1 && okuma403Mesaj !== okuma401Mesaj,
    'H.8-C okuma 403: mesaj 401den AYRI ve sabit: ' + okuma403Mesaj);

  /* --- H.8-C-d) Ag hatasi ve zaman asimi metinleri DEGISMEDI ---
     Bu iki sinif okuma yolunda durum ayrintisina yazilir; siniflandirma
     (ag_hatasi / zaman_asimi) ve sabit metin korunmalidir. */
  senkronSifirla();
  tablo.satir = null;
  cevrimdisi = true;
  const agTuru = await ISG.bulut.cek(false);
  cevrimdisi = false;
  ok(agTuru === false, 'H.8-C ag hatasi okuma turunu durdurdu');
  ok(ISG.bulut.cekimDurumu().cekim === 'ag_hatasi',
    'H.8-C ag hatasi sinifi korundu: ' + ISG.bulut.cekimDurumu().cekim);
  const agMesaj = kullaniciMetinleri();
  ok(agMesaj.indexOf('ulaşılamadı') !== -1 && agMesaj.indexOf('İnternet bağlantısını denetleyin') !== -1,
    'H.8-C ag hatasi sabit baglanti mesaji korundu: ' + agMesaj);

  senkronSifirla();
  tablo.satir = null;
  senaryo.zamanAsimi = true;
  const asimTuru = await ISG.bulut.cek(false);
  ok(asimTuru === false, 'H.8-C zaman asimi okuma turunu durdurdu');
  ok(ISG.bulut.cekimDurumu().cekim === 'zaman_asimi',
    'H.8-C zaman asimi sinifi korundu: ' + ISG.bulut.cekimDurumu().cekim);
  const asimMesaj = kullaniciMetinleri();
  ok(asimMesaj.indexOf('zaman aşımına uğradı') !== -1,
    'H.8-C zaman asimi sabit mesaji korundu: ' + asimMesaj);

  /* --- H.8-C-e) Yerel veri ve bekleyen degisiklik kaybolmadi --- */
  senkronSifirla();
  const kurtarmaKaydi = yerelIsyeriEkle('HassasKurtarma');
  ISG.bulut.ilkYuklemeOnayi();
  const kurtarmaTuru = await ISG.bulut.gonder(false);
  ok(kurtarmaTuru === true && buluttaIsyeriVar(kurtarmaKaydi),
    'H.8-C: hata sonrasi bekleyen yerel kayit sonraki turda buluta ulasti');

  /* --- H.8-C-f) Kaynak duzeyi koruma: ham alanlar HIC okunmuyor --- */
  ok(bulutKaynak.indexOf('cozulen.message') === -1 && bulutKaynak.indexOf('cozulen.hint') === -1,
    'H.8-C: kaynak sunucunun message/hint alanlarini HIC okumuyor');
  ok(/durum\.hata\s*=\s*guvenliHataMesaji\(hata\)/.test(bulutKaynak),
    'H.8-C: kullaniciya giden hata metni tek guvenli kapidan geciyor');
  ok(/new Error\('Bulut isteği reddedildi \(HTTP ' \+ yanit\.status/.test(bulutKaynak),
    'H.8-C: HTTP hata metni sabit, sunucu metni eklenmiyor');

  /* ========= H.8-C1: bilinmeyen hata turlerinde FAIL-CLOSED ==============
     `tur` alani olmayan ya da TANINMAYAN hata nesneleri ham `message`
     tasiyabilir: calisma zamani hatasi, depo katmani hatasi, baska bir
     istemci surumunun firlattigi nesne... "Yerel koddan gelmistir" varsayimi
     guvenlik karari olamaz. Bu metin kullaniciya TASINMAZ; sabit ve genel
     metin gosterilir. Enjeksiyon GERCEK akistan yapilir: `ISG.depo.yukle`
     bir kez hata firlatir, bulut.js'in catch zinciri bu hatayi AYNEN
     hataDurumu()'na verir. */
  const GENEL_HATA = 'Bulut isteğinde beklenmeyen bir hata oluştu; hiçbir veri yazılmadı.';
  function hataNesnesi(tur, mesaj, kod) {
    const hata = new Error(mesaj);
    if (tur !== undefined) { hata.tur = tur; }
    if (kod !== undefined) { hata.durum = kod; hata.kod = kod; }
    return hata;
  }
  async function hataEnjekteEt(hata) {
    senkronSifirla();
    tablo.satir = {
      veri: {
        isyerleri: [{
          id: 'test-UzakHata', ad: 'UzakHata', tehlikeSinifi: 'azTehlikeli',
          calisanSayisi: 1, birim: 'Test', guncelleme: simdiZaman(1000)
        }], personel: []
      },
      guncelleme: simdiZaman(1000)
    };
    const yedekYukle = ISG.depo.yukle;
    ISG.depo.yukle = function () { throw hata; };
    try { return await ISG.bulut.cek(false); }
    finally { ISG.depo.yukle = yedekYukle; }
  }

  const BILINMEYEN_HATALAR = [
    {
      ad: 'tur yok + API anahtari',
      hata: hataNesnesi(undefined, 'invalid api key sb_secret_ABC123XYZ789'),
      gizli: ['sb_secret_ABC123XYZ789']
    },
    {
      ad: 'tur yok + JWT',
      hata: hataNesnesi(undefined,
        'JWT expired: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2wiOiJhZG1pbiJ9.imza123'),
      gizli: ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9']
    },
    {
      ad: 'tur yok + Bearer token',
      hata: hataNesnesi(undefined, 'Authorization: Bearer 9f8e7d6c5b4a reddedildi'),
      gizli: ['Bearer 9f8e7d6c5b4a']
    },
    {
      ad: 'taninmayan tur + Supabase URL sorgusu',
      hata: hataNesnesi('bilinmeyen_tur',
        'GET https://gizli-proje.supabase.co/rest/v1/isg_veri' +
        '?apikey=sb_secret_ABC123XYZ789&oda=eq.gizli'),
      gizli: ['gizli-proje.supabase.co', 'apikey=sb_secret_ABC123XYZ789', 'oda=eq.gizli']
    },
    {
      ad: 'taninmayan tur + tablo/kolon/RLS ayrintisi',
      hata: hataNesnesi('beklenmeyen_tur',
        'relation "isg_veri" column "veri" violates row-level security policy for table isg_veri'),
      gizli: ['row-level security policy', 'column "veri"', 'isg_veri']
    },
    { ad: 'bos hata nesnesi', hata: {}, gizli: [] },
    { ad: 'message alani olmayan hata nesnesi', hata: { kod: 0, ayrinti: 'yok' }, gizli: [] }
  ];

  const enjeksiyonOncesiKayit = ISG.depo.al().isyerleri.length;
  for (const b of BILINMEYEN_HATALAR) {
    const tur = await hataEnjekteEt(b.hata);
    ok(tur === false, 'H.8-C1: bilinmeyen hata turu basarisiz dondu (' + b.ad + ')');
    const metin = sizintiYok('H.8-C1 / ' + b.ad, b.gizli);
    ok(metin.indexOf(GENEL_HATA) !== -1,
      'H.8-C1: sabit ve genel guvenli metin gosterildi (' + b.ad + ')');
    ok(ISG.bulut.ozet().hata === true,
      'H.8-C1: arayuz hatayi gosteriyor, basari iddia etmiyor (' + b.ad + ')');
    ok(ISG.depo.al().isyerleri.length === enjeksiyonOncesiKayit,
      'H.8-C1: yerel kayit sayisi degismedi (' + b.ad + ')');
  }

  /* --- H.8-C1-b) Taninmayan turde programatik bilgi korunur --- */
  const kodluTur = await hataEnjekteEt(
    hataNesnesi('bilinmeyen_tur', 'sunucu: apikey sb_secret_ABC123XYZ789', 418));
  ok(kodluTur === false, 'H.8-C1: bilinmeyen tur + HTTP kodu basarisiz dondu');
  const kodluMetin = sizintiYok('H.8-C1 / bilinmeyen tur + HTTP 418', ['sb_secret_ABC123XYZ789']);
  ok(kodluMetin.indexOf('HTTP 418') !== -1,
    'H.8-C1: bilinmeyen turde HTTP kodu korundu: ' + kodluMetin);

  await hataEnjekteEt(hataNesnesi(undefined,
    'JWT expired: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2wiOiJhZG1pbiJ9.imza123', 401));
  const tur401Metin = String(ISG.bulut.ozet().ayrinti || '');
  sizintiYok('H.8-C1 / tur yok + HTTP 401', ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9']);
  await hataEnjekteEt(hataNesnesi(undefined, 'RLS reddetti', 403));
  const tur403Metin = String(ISG.bulut.ozet().ayrinti || '');
  ok(tur401Metin.indexOf('401') !== -1 && tur401Metin.indexOf('Yeniden giriş') !== -1,
    'H.8-C1: tur yokken 401 yeniden giris metnine eslendi: ' + tur401Metin);
  ok(tur403Metin.indexOf('403') !== -1 && tur403Metin !== tur401Metin,
    'H.8-C1: tur yokken 403 metni 401den AYRI: ' + tur403Metin);

  /* --- H.8-C1-c) Taninmis ag / zaman asimi davranisi DEGISMEDI --- */
  senkronSifirla();
  tablo.satir = null;
  cevrimdisi = true;
  await ISG.bulut.cek(false);
  cevrimdisi = false;
  const agMetinC1 = String(ISG.bulut.ozet().ayrinti || '');
  ok(agMetinC1.indexOf('ulaşılamadı') !== -1 &&
    agMetinC1.indexOf('İnternet bağlantısını denetleyin') !== -1,
    'H.8-C1: ag hatasi sabit metni korundu: ' + agMetinC1);
  senkronSifirla();
  tablo.satir = null;
  senaryo.zamanAsimi = true;
  await ISG.bulut.cek(false);
  const asimMetinC1 = String(ISG.bulut.ozet().ayrinti || '');
  ok(asimMetinC1.indexOf('zaman aşımına uğradı') !== -1,
    'H.8-C1: zaman asimi sabit metni korundu: ' + asimMetinC1);

  /* --- H.8-C1-d) Yerel yonlendirme metni KORUNDU ---
     Fail-closed kural, bu dosyadaki sabit yerel mesajlari yutmaz: ayar yokken
     elle esitleme kullaniciyi ayar girmeye yonlendirmeye devam eder. Mesaj
     `yerelHata()` ile isaretlendigi icin guvenli kapi onu AYNEN gecirir. */
  ISG.bulut.kapat();
  await ISG.bulut.senkronla(true);
  const bildirimMetni = String(
    (pencere.document.getElementById('bildirimler') || {}).textContent || '');
  ok(bildirimMetni.indexOf('Önce bulut ayarlarını girin') !== -1,
    'H.8-C1: yerel yonlendirme metni kullaniciya AYNEN ulasti (yerelHata)');
  ok(bulutKaynak.indexOf('yerelHata(') !== -1 &&
    bulutKaynak.indexOf('Önce bulut ayarlarını girin.') !== -1,
    'H.8-C1: yerel sabit mesajlar kaynakta acikca isaretli (tur=yerel)');

  /* --- H.8-B: kilit sirasi — govde kilit alinmadan hazirlanir --- */
  const gonderBas = bulutKaynak.indexOf('function gonder(');
  const gonderSon = bulutKaynak.indexOf('\n  function ', gonderBas + 10);
  const gonderGovde = bulutKaynak.slice(gonderBas,
    gonderSon > gonderBas ? gonderSon : gonderBas + 6000);
  ok(gonderGovde.indexOf('gonderiGovdesi()') !== -1 &&
    gonderGovde.indexOf('gonderiGovdesi()') < gonderGovde.indexOf('istekSuruyor = true'),
    'H.8-B: gonderi govdesi istek kilidi ALINMADAN hazirlaniyor');
  ok(bulutKaynak.indexOf("'oturum-yok'") !== -1,
    'H.8-B: "oturum-yok" durum kodu kaynakta tanimli');

  ISG.bulut.kapat();
  console.log('olcumler: ' + JSON.stringify(sayac));
  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  process.exit(process.exitCode || 0);
})();

