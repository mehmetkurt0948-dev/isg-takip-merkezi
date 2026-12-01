/* İSG Takip Merkezi — giriş öncesi bulut eşitlemesi + B3 güvenlik testi
   (sahte Supabase; canlı ağa istek GİTMEZ).

   2.29.0 sonrası kanıtlanmak istenen davranışlar:
     1) Oturum yokken bulut eşitlemesi başlar; ortak kayıttaki hesaplar yerele iner.
     2) B3: ORTAK KAYITTAN GELEN düz metin parola kullanılmaz (varsayılan
        `sifreAktarimi: false`). Yeni cihazda o parolayla oturum açılamaz.
     3) B3: giriş hatası hesabın varlığını, pasifliğini ya da kayıtlı adresleri
        ifşa etmez; tek genel metin döner.
     4) Yavaş indirmede kullanıcı bilgilendirilir; indirme bitmeden yanlış hüküm
        verilmez ve indirme tekrarlanmaz.
     5) B3: buluta gönderilen gövdede düz metin parola YOKTUR; sağlık verisi yoktur;
        cihazdaki kayıtlı parola korunur (kullanıcı kilitlenmez).
     6) B3: istemci taraflı şifre sıfırlama kapalıdır — kod üretilmez, DOM'a
        yazılmaz, localStorage kaydı oluşmaz, API dışarıya açık değildir.

   Çalıştırma: node test/girisbuluttest.js */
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
const bekle = (ms) => new Promise((coz) => setTimeout(coz, ms));

/* 1) Üretim sayfasıyla aynı sırada yüklenen betikler */
const indexMetni = dosyaOku('index.html');
const ISG_SCRIPTLER = [];
indexMetni.replace(/<script[^>]+src="(assets\/js\/[^"?]+)/g, function (_eslesme, yol) {
  ISG_SCRIPTLER.push(yol);
  return _eslesme;
});

/* Sentetik hesaplar: gerçek kullanıcı/e-posta/parola kullanılmaz. */
const BULUT_HESAP = {
  id: 'ub-test', adSoyad: 'Bulut Kullanıcı', eposta: 'uzm@test.local',
  sifre: '2468', rol: 'yetkili', gorev: 'İSG uzmanı', isyerleri: [], aktif: true, sonGiris: ''
};

function yanitla(govde, durumKodu, basliklar) {
  return {
    ok: (durumKodu || 200) < 400,
    status: durumKodu || 200,
    headers: { get: (ad) => (basliklar && basliklar[String(ad).toLowerCase()]) || null },
    text: () => Promise.resolve(JSON.stringify(govde))
  };
}
/* Sahte PostgREST: tek satırlı isg_veri tablosu + damga yoklaması + koşullu PATCH.
   Gönderilen gövdeler `durum.gonderiler` içinde saklanır (B3 testi inceler).
   P0-2: sayım isteği (`limit=1`) `content-range` başlığıyla yanıtlanır; başlık
   olmadan bulut "boş" kabul edilmez. Yazma yanıtları gerçek uç gibi satırı
   (return=representation) döndürür. */
function sahteFetch(durum, sayac, url, secenekler) {
  const ayrica = new URL(url);
  const yontem = (secenekler && secenekler.method) || 'GET';
  const sorgu = ayrica.searchParams;
  const govde = secenekler && secenekler.body ? JSON.parse(secenekler.body) : null;

  if (yontem === 'GET') {
    if (String(sorgu.get('select') || '') === 'guncelleme') {
      sayac.damga += 1;
      return yanitla(durum.satir ? [{ guncelleme: durum.satir.guncelleme }] : []);
    }
    if (sorgu.get('limit') === '1') {
      /* Boşluk kanıtı: gövde yerine sayım başlığı. */
      sayac.sayim = (sayac.sayim || 0) + 1;
      return yanitla(durum.satir ? [{ oda: durum.satir.oda || 'test-oda' }] : [],
        undefined, { 'content-range': durum.satir ? '0-0/1' : '*/0' });
    }
    sayac.govde += 1;
    return yanitla(durum.satir
      ? [{ veri: durum.satir.veri, guncelleme: durum.satir.guncelleme }] : []);
  }
  if (yontem === 'POST') {
    sayac.post += 1;
    const satir = govde[0];
    durum.gonderiler.push(satir.veri);
    durum.satir = { oda: satir.oda, veri: satir.veri, guncelleme: satir.guncelleme };
    return yanitla([{ oda: satir.oda, veri: satir.veri, guncelleme: satir.guncelleme }], 201);
  }
  if (yontem === 'PATCH') {
    sayac.patch += 1;
    durum.gonderiler.push(govde.veri);
    const beklenen = String(sorgu.get('guncelleme') || '').replace(/^eq\./, '');
    if (!durum.satir || durum.satir.guncelleme !== beklenen) { return yanitla([]); }
    durum.satir.veri = govde.veri;
    durum.satir.guncelleme = govde.guncelleme;
    return yanitla([{ oda: durum.satir.oda, veri: govde.veri, guncelleme: govde.guncelleme }]);
  }
  return yanitla({ message: 'desteklenmeyen yontem' }, 405);
}

/* Her senaryo kendi tarayıcısını (temiz localStorage) kurar. Ağ isteği
   kapı (kapi) ile tutulur; test satırı hazırlayınca coz() ile bırakılır. */
const PENCELER = [];

function hepsiniKapat() {
  PENCELER.forEach(function (dom) {
    try { dom.window.close(); } catch (hata) { /* yok say */ }
  });
  PENCELER.length = 0;
}

function pencereKur(secenek) {
  const sec = secenek || {};
  const dom = new JSDOM(indexMetni, {
    url: 'https://localhost/', runScripts: 'outside-only', pretendToBeVisual: true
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

  const sayac = { govde: 0, damga: 0, patch: 0, post: 0 };
  const durum = { satir: null, cevrimdisi: !!sec.cevrimdisi, gecikme: sec.gecikme || 0, gonderiler: [] };
  let kapiCoz = null;
  const kapi = new Promise((coz) => { kapiCoz = coz; });

  pencere.fetch = function (url, secenekler) {
    return kapi.then(function () {
      if (durum.cevrimdisi) { return Promise.reject(new TypeError('Failed to fetch')); }
      const gecikme = durum.gecikme;
      return bekle(gecikme).then(function () {
        return sahteFetch(durum, sayac, url, secenekler);
      });
    });
  };

  ISG_SCRIPTLER.forEach((yol) => pencere.eval(dosyaOku(yol)));
  return { pencere: pencere, ISG: pencere.ISG, sayac: sayac, durum: durum, coz: kapiCoz };
}

/* Açılışta (DOMContentLoaded) kurulan uygulamayı bekler. */
async function uygulamayiBekle(pencere, ISG) {
  await bekle(80);
  if (!pencere.document.getElementById('girisKatman')) {
    ISG.uygulama.baslat();
    await bekle(80);
  }
  return pencere.document.getElementById('girisKatman');
}

function bulutSatiri(ISG, ekHesaplar) {
  const veri = ISG.BOS_VERI();
  (ekHesaplar || []).forEach(function (hesap) { veri.kullanicilar.push(hesap); });
  return { veri: veri, guncelleme: new Date().toISOString() };
}

function formuGonder(pencere, eposta, sifre) {
  const belge = pencere.document;
  belge.getElementById('girisEposta').value = eposta;
  belge.getElementById('girisSifre').value = sifre;
  const form = belge.getElementById('girisForm');
  form.dispatchEvent(new pencere.Event('submit', { bubbles: true, cancelable: true }));
  return form;
}

function uyariMetni(pencere) {
  const kutu = pencere.document.getElementById('girisUyari');
  return kutu ? String(kutu.textContent || '') : '';
}

function buluttakiHesap(durum, eposta) {
  const veri = (durum && durum.satir && durum.satir.veri) || {};
  const hesaplar = veri.kullanicilar || [];
  for (let i = 0; i < hesaplar.length; i += 1) {
    if (String(hesaplar[i].eposta || '').toLowerCase() === eposta) { return hesaplar[i]; }
  }
  return null;
}

/* Gövdede düz metin parola var mı? (B3 testi) */
function govdedeParolaVar(durum) {
  return (durum.gonderiler || []).some(function (veri) {
    return (veri.kullanicilar || []).some(function (kisi) { return !!kisi && kisi.sifre !== undefined; });
  });
}
(async function main() {
  /* --- Senaryo 1: taze tarayıcı; ortak kayıttaki hesap yerele iner ---
     B3: gelen düz metin parola KULLANILMAZ, giriş yapılamaz, hata geneldir. */
  const a = pencereKur();
  a.durum.satir = bulutSatiri(a.ISG, [BULUT_HESAP]);
  a.coz();
  const katmanA = await uygulamayiBekle(a.pencere, a.ISG);
  await bekle(150);

  ok(!!katmanA && katmanA.hidden === false, 'taze tarayıcıda giriş ekranı açıldı');
  ok(a.sayac.govde >= 1, 'oturum açılmadan önce ortak kayıt okundu (gövde isteği: ' +
    a.sayac.govde + ')');
  ok(!!a.ISG.depo.kullaniciEpostaBul(BULUT_HESAP.eposta),
    'ortak kayıttaki hesap giriş öncesi yerele indi');
  const inenHesap = a.ISG.depo.kullaniciEpostaBul(BULUT_HESAP.eposta);
  ok(!!inenHesap && !String(inenHesap.sifre || ''),
    'B3: ortak kayıttan gelen düz metin parola yok sayıldı');
  ok(!!inenHesap && inenHesap.ilkKurulum === true,
    'B3: parolası aktarılmayan hesap "ilk kurulum" durumuna düştü');

  formuGonder(a.pencere, BULUT_HESAP.eposta, BULUT_HESAP.sifre);
  await bekle(250);
  ok(!a.ISG.yetki.oturum(), 'B3: ortak kayıttaki parolayla yeni cihazda oturum AÇILMADI');
  ok(uyariMetni(a.pencere).indexOf('E-posta veya şifre hatalı') >= 0,
    'B3: hata metni genel ("' + uyariMetni(a.pencere) + '")');
  ok(uyariMetni(a.pencere).indexOf('@') < 0 &&
    uyariMetni(a.pencere).indexOf('Kayıtlı hesaplar') < 0,
    'B3: hata metni kayıtlı e-posta listesi ifşa etmedi');

  /* --- Senaryo 2: cihazda kayıtlı parola korunur (kilitlenme yok) --- */
  const b = pencereKur({ cevrimdisi: true });
  b.durum.satir = bulutSatiri(b.ISG, [BULUT_HESAP]);
  b.coz();
  await uygulamayiBekle(b.pencere, b.ISG);
  await bekle(120);
  const yerelK = b.ISG.depo.al().kullanicilar[0];
  yerelK.sifre = 'cihaz-parolasi-1';
  yerelK.ilkKurulum = false;
  const birlesik = b.ISG.depo.birlestir(b.ISG.BOS_VERI(), b.durum.satir.veri);
  b.ISG.depo.yukle(birlesik.veri);
  const korunan = b.ISG.depo.kullaniciBul(yerelK.id);
  ok(!!korunan && korunan.sifre === 'cihaz-parolasi-1',
    'B3: birleştirme sonrası cihazdaki parola korundu (kullanıcı kilitlenmedi)');

  /* --- Senaryo 3: bulut kapalı, hesap yerelde de yok --- */
  const c = pencereKur({ cevrimdisi: true });
  c.durum.satir = bulutSatiri(c.ISG, [BULUT_HESAP]);
  c.coz();
  const katmanC = await uygulamayiBekle(c.pencere, c.ISG);
  await bekle(120);
  formuGonder(c.pencere, 'gor@test.local', 'yanlis-parola');
  await bekle(800);
  const uyariC = uyariMetni(c.pencere);
  ok(!c.ISG.yetki.oturum(), 'buluta ulaşılamıyorsa oturum açılmadı');
  ok(uyariC.indexOf('Ortak kayda ulaşılamadı') >= 0,
    'bağlantı hatası kullanıcıya açıkça bildirildi ("' + uyariC + '")');
  ok(!!katmanC && katmanC.hidden === false, 'başarısız denemeden sonra giriş ekranı açık kaldı');
  /* --- Senaryo 4: yerelde VAR olan hesapta hatalı şifre buluta sorulmaz --- */
  const d = pencereKur();
  d.durum.satir = bulutSatiri(d.ISG, [BULUT_HESAP]);
  d.coz();
  await uygulamayiBekle(d.pencere, d.ISG);
  await bekle(150);
  const dHesap = d.ISG.depo.al().kullanicilar[0];
  const dEposta = dHesap.eposta;
  dHesap.sifre = 'dogru-parola-2';
  dHesap.ilkKurulum = false;
  d.ISG.depo.kaydet();
  const oncesi = { govde: d.sayac.govde, patch: d.sayac.patch };
  formuGonder(d.pencere, dEposta, 'yanlis-sifre');
  await bekle(350);
  ok(!d.ISG.yetki.oturum(), 'hatalı şifreyle oturum açılmadı');
  ok(d.sayac.govde === oncesi.govde && d.sayac.patch === oncesi.patch,
    'bilinen hesapta hatalı şifre için gereksiz bulut isteği yapılmadı');
  ok(uyariMetni(d.pencere).indexOf('Ortak kayda ulaşılamadı') < 0,
    'hatalı şifre mesajı bağlantı hatasıyla karıştırılmadı ("' + uyariMetni(d.pencere) + '")');

  /* --- Senaryo 5: yavaş bağlantı (açılış indirmesi 2,5 sn sürüyor) ---
     Kullanıcı indirme bitmeden Enter'a basar: bekleme bilgisi görünür; indirme
     bitince hüküm verilir, indirme tekrarlanmaz. (B3: parola aktarılmadığı için
     oturum yine açılmaz.) */
  const e = pencereKur({ gecikme: 1200 });
  e.durum.satir = bulutSatiri(e.ISG, [BULUT_HESAP]);
  e.coz();
  await uygulamayiBekle(e.pencere, e.ISG);
  const govdeOncesi = e.sayac.govde;
  formuGonder(e.pencere, BULUT_HESAP.eposta, BULUT_HESAP.sifre);
  await bekle(300);
  ok(uyariMetni(e.pencere).indexOf('ortak kayıt denetleniyor') >= 0,
    'indirme sürerken kullanıcıya bekleme bilgisi verildi ("' + uyariMetni(e.pencere) + '")');
  ok(!e.ISG.yetki.oturum(), 'indirme bitmeden oturum açılmadı');
  await bekle(6000);
  ok(!e.ISG.yetki.oturum(), 'B3: indirme sonrası da oturum açılmadı (parola aktarılmaz)');
  ok(uyariMetni(e.pencere).indexOf('E-posta veya şifre hatalı') >= 0,
    'indirme sonrası hüküm genel metinle verildi ("' + uyariMetni(e.pencere) + '")');
  ok(e.sayac.govde - govdeOncesi <= 2,
    'giriş için gövde tekrar tekrar indirilmedi (' + (e.sayac.govde - govdeOncesi) + ')');

  /* --- Senaryo 6: B3 — gönderilen gövdede düz metin parola ve sağlık verisi yok --- */
  const f = pencereKur({ cevrimdisi: true });
  f.coz();
  await uygulamayiBekle(f.pencere, f.ISG);
  await bekle(150);
  /* H.8-B (R-1): oturumsuz buluta yazma kapalıdır. Bu senaryo gönderilen
     gövdeyi ölçtüğü için açık bir yönetici oturumu kurar. */
  f.ISG.yetki.oturumAc(f.ISG.depo.al().kullanicilar[0]);
  const fYon = f.ISG.depo.al().kullanicilar[0];
  fYon.sifre = 'gizli-parola-3';
  fYon.ilkKurulum = false;
  f.ISG.depo.al().saglikTakip = [{ id: 's1', tani: 'gizli saglik kaydi' }];
  f.ISG.depo.kaydet();
  f.durum.cevrimdisi = false;
  f.ISG.bulut.ayarYaz({
    url: 'https://ornek.supabase.co', anahtar: 'anon-test', oda: 'test-oda',
    otomatik: false, aralik: 30
  });
  /* P0-2: damgası bilinmeyen cihaz ancak boşluk kanıtı + açık onayla yazar.
     Onay verilmezse gövde hiç oluşmaz (aşağıdaki B3 kontrolleri bunu görürdü). */
  ok(f.ISG.bulut.ilkYuklemeOnayi() === true, 'P0-2: ilk yükleme onayı verildi');
  await f.ISG.bulut.gonder(true);
  await bekle(200);
  ok(f.sayac.sayim >= 1, 'P0-2: boşluk kanıtı sayım başlığıyla alındı (sayım: ' + f.sayac.sayim + ')');
  ok(f.ISG.bulut.cekimDurumu().cekim !== 'bos_dogrulanamadi',
    'P0-2: sayım başlığı okunabildi (' + f.ISG.bulut.cekimDurumu().cekim + ')');
  ok(f.durum.gonderiler.length >= 1, 'gönderim yapıldı (gövde sayısı: ' + f.durum.gonderiler.length + ')');
  const sonGovde = f.durum.gonderiler[f.durum.gonderiler.length - 1] || {};
  ok(!govdedeParolaVar(f.durum), 'B3: buluta gönderilen gövdede düz metin parola YOK');
  ok(Array.isArray(sonGovde.saglikTakip) && sonGovde.saglikTakip.length === 0,
    'B3: sağlık verisi buluta gönderilmedi');
  ok(Object.keys(sonGovde).every((alan) => [
    'surum', 'olusturma', 'ayarlar', 'kurumlar', 'isyerleri', 'kullanicilar', 'personel',
    'egitimler', 'riskler', 'olaylar', 'dosyalar', 'belgeler', 'planlar', 'tespitler',
    'riskEkipleri', 'acilPlanlar', 'mevzuat', 'talepler', 'denetim', 'senkron', 'saglikTakip'
  ].indexOf(alan) >= 0), 'gönderi gövdesi açık alan listesiyle sınırlı');

  /* --- Senaryo 7: B3 — istemci taraflı şifre sıfırlama kapalı --- */
  const g = pencereKur({ cevrimdisi: true });
  g.coz();
  await uygulamayiBekle(g.pencere, g.ISG);
  await bekle(150);
  const sekme = g.pencere.document.querySelector('[data-giris-sekme="sifirla"]');
  if (sekme) { sekme.click(); }
  await bekle(100);
  const belge = g.pencere.document;
  ok(!belge.getElementById('sifirlaKod'), 'B3: kod kutusu (#sifirlaKod) DOM\'da yok');
  ok(!belge.getElementById('sifirlaEposta'), 'B3: sıfırlama e-posta alanı DOM\'da yok');
  ok(!!belge.getElementById('sifirlaBilgi') &&
    String(belge.getElementById('sifirlaBilgi').textContent).indexOf('kapalı') >= 0,
    'B3: sıfırlama sekmesi kapalı olduğunu bildiriyor');
  ok(g.pencere.localStorage.getItem('isgtakip.sifirlama') === null,
    'B3: sıfırlama kaydı localStorage\'a yazılmadı');
  ok(typeof g.ISG.giris.kodGonder === 'undefined' && typeof g.ISG.giris.sifreSifirla === 'undefined',
    'B3: sıfırlama API\'si (kodGonder/sifreSifirla) dışarıya kapalı');
  ok(typeof g.ISG.yetki.korunmasiz === 'undefined',
    'B3: yetki.korunmasiz API\'si kaldırıldı');

  console.log(process.exitCode ? 'SONUC: FAIL' : 'SONUC: PASS');
  hepsiniKapat(); /* jsdom zamanlayicilari process'i ayakta tutmasin */
  process.exit(process.exitCode || 0);
})().catch(function (hata) {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  hepsiniKapat();
  process.exit(1);
});




﻿