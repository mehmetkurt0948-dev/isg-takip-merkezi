/* İSG Takip Merkezi — FAZ-4.1 / FAZ-4.1b · OSGB bazlı ekip yönetimi
   `ekip-uye-ekle` Edge Function'ının SAF doğrulama katmanı.

   Bu dosya BİLİNÇLİ olarak:
     · sıfır import taşır (Deno API'si yok, ağ yok, Supabase istemcisi yok),
     · yalnız silinebilir (erasable) TypeScript sözdizimi kullanır.

   Böylece hem Deno (Edge Function) hem de Node ≥ 22.22
   (`node test/p41_ekip_uye_ekle_test.js`, tip soyma ile `.ts` import)
   AYNI kuralları çalıştırır: test edilen kural ile canlıdaki kural tek
   kaynaktır, ikinci bir kopya yoktur.

   KURAL ÖZETİ (fail-closed):
     · Çağıran: aktif `isg_uyelik` satırı + rol ∈ {osgbMuduru, sistemYoneticisi}.
     · Hedef OSGB: osgbMuduru için DAİMA çağıranın kendi `osgb_id`'si
       (istek gövdesindeki `osgb_id` YOK SAYILIR); sistemYoneticisi için
       gövdedeki uuid (biçim + `isg_osgb` varlığı index.ts'te doğrulanır).
     · Eklenecek roller: yalnız yonetici | yetkili | goruntuleyici.
     · nitelik / uzman_sinifi / belge_bitis: 02 şemasındaki CHECK
       kısıtlarıyla birebir; istemci hatası sunucuda da reddedilir.
     · Her `isyeri_ids` girdisi hedef OSGB'de ve `aktif = true` olmalı;
       tek bir yabancı/bulunamayan işyeri tüm isteği reddeder (403).
     · FAZ-4.1b — opsiyonel `gecici_sifre`: verilirse 10–72 karakter,
       boşluksuz ve kontrol karakteri içermeyen bir dizedir; kullanıcı
       e-posta gönderilmeden bu parola ile açılır ve ilk girişte parolasını
       değiştirmek zorunda kalır (`user_metadata.sifre_degistir = true`).
       Boş/verilmemişse eski davet akışı (`resetPasswordForEmail`) korunur.
       Parola DEĞERİ bu dosyanın döndürdüğü `istek` nesnesine KONULMAZ;
       denetim izine, kullanıcı meta verisine ve yanıta hiçbir yoldan
       yazılamaz (yalnız ayrı `geciciSifre` alanında, o da yalnız
       index.ts'te `createUser` çağrısında kullanılır).
*/

export const IZINLI_YONETIM_ROLLERI: string[] = ['osgbMuduru', 'sistemYoneticisi'];
export const EKLENEBILIR_ROLLER: string[] = ['yonetici', 'yetkili', 'goruntuleyici'];
export const NITELIKLER: string[] = ['isgUzmani', 'isyeriHekimi', 'dsp'];
export const UZMAN_SINIFLARI: string[] = ['A', 'B', 'C'];

/* Denetim izi sabitleri: `isg_denetim_iz` CHECK deseniyle uyumlu
   (`^[A-Za-z][A-Za-z0-9_.:/-]*$`, 1–64 karakter). */
export const DENETIM_ISLEM = 'ekip.uye_ekle';
export const DENETIM_MODUL = 'ekip';
export const DENETIM_TUR = 'uye_ekle';

/* CORS: joker YOK. Yalnız üretim sitesi ve yerel geliştirme origin'i. */
export const SITE_ORIGIN = 'https://isgtakipmerkezi.com.tr';
export const YEREL_ORIGIN_DESENI = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const EPOSTA_DESENI = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const TARIH_DESENI = /^\d{4}-\d{2}-\d{2}$/;
export const KONTROL_KARAKTERI = /[\u0000-\u001f\u007f]/;

export const EN_FAZLA_ISYERI = 50;
export const EN_FAZLA_GOVDE_BAYT = 8192;

/* FAZ-4.1b — geçici şifre sınırları. 72, Supabase Auth'un bcrypt parola
   özeti sınırıdır; daha uzun parola sunucuda reddedilir. */
export const GECICI_SIFRE_MIN = 10;
export const GECICI_SIFRE_MAKS = 72;
export const BOSLUK_DESENI = /\s/;

export interface UyelikSatiri {
  user_id?: string | null;
  osgb_id?: string | null;
  rol?: string | null;
  aktif?: boolean | null;
}

export interface IsyeriSatiri {
  id?: string | null;
  osgb_id?: string | null;
  aktif?: boolean | null;
}

export interface CagiranKapisi {
  izinli: boolean;
  kod: string;
  rol: string;
  osgbId: string;
}

export interface HedefOsgb {
  osgbId: string;
  kod: string;
}

export interface UyeIstegi {
  eposta: string;
  adSoyad: string;
  rol: string;
  nitelik: string | null;
  uzmanSinifi: string | null;
  belgeBitis: string | null;
  isyeriIds: string[];
  baslangicTarihi: string | null;
  bitisTarihi: string | null;
}

export interface IstekSonucu {
  gecerli: boolean;
  kod: string;
  hataAlani: string;
  istek: UyeIstegi | null;
  /* FAZ-4.1b: yönetici tanımlı geçici şifre. `istek` nesnesinden AYRI
     tutulur ki denetim izi / meta veri / yanıt üretimi bu değere hiç
     dokunmasın. Verilmemişse null (davet akışı). */
  geciciSifre: string | null;
}

export interface KapsamSonucu {
  tamam: boolean;
  kod: string;
}

export function uuidGecerliMi(deger: unknown): boolean {
  return typeof deger === 'string' && UUID_DESENI.test(deger.trim());
}

/* YYYY-MM-DD biçimi + takvimde gerçekten var olan gün (02 şeması `date`). */
export function tarihGecerliMi(deger: unknown): boolean {
  if (typeof deger !== 'string') { return false; }
  const metin = deger.trim();
  if (!TARIH_DESENI.test(metin)) { return false; }
  const parcalar = metin.split('-');
  const yil = Number(parcalar[0]);
  const ay = Number(parcalar[1]);
  const gun = Number(parcalar[2]);
  if (!Number.isInteger(yil) || !Number.isInteger(ay) || !Number.isInteger(gun)) { return false; }
  if (ay < 1 || ay > 12 || gun < 1 || gun > 31) { return false; }
  const tarih = new Date(Date.UTC(yil, ay - 1, gun));
  return tarih.getUTCFullYear() === yil && tarih.getUTCMonth() === ay - 1 && tarih.getUTCDate() === gun;
}

/* ---------- CORS ---------- */

export function corsOriginIzinli(origin: unknown): boolean {
  if (typeof origin !== 'string' || !origin) { return false; }
  if (origin === SITE_ORIGIN) { return true; }
  return YEREL_ORIGIN_DESENI.test(origin);
}

/* Yalnız izinli origin için başlık üretir; başka origin'de BOŞ nesne döner
   (tarayıcı yanıtı okuyamaz). `Access-Control-Allow-Credentials` YOKTUR:
   kimlik `Authorization: Bearer` ile taşınır, çerezle değil. */
export function corsBasliklari(origin: unknown): Record<string, string> {
  if (!corsOriginIzinli(origin)) { return {}; }
  return {
    'Access-Control-Allow-Origin': String(origin),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin'
  };
}

/* ---------- Çağıran kapısı (401 sonrası, 403 ayrımı) ---------- */

/* Çağıranın `isg_uyelik` satırlarından yetki kararı. `service_role`
   istemcisiyle okunur; karar aktiftir ve rol beyaz listesine bağlıdır.
   `osgb_id` geçerli uuid değilse osgbMuduru için fail-closed reddedilir. */
export function cagiranKapisi(uyelikler: UyelikSatiri[] | null | undefined, kullaniciId: string): CagiranKapisi {
  const red = (kod: string): CagiranKapisi => ({ izinli: false, kod: kod, rol: '', osgbId: '' });
  if (typeof kullaniciId !== 'string' || !kullaniciId) { return red('yetki_yok'); }
  const liste = Array.isArray(uyelikler) ? uyelikler : [];
  const adaylar = liste.filter((satir) => {
    if (!satir || typeof satir !== 'object') { return false; }
    if (satir.aktif !== true) { return false; }
    if (String(satir.user_id || '') !== kullaniciId) { return false; }
    return IZINLI_YONETIM_ROLLERI.indexOf(String(satir.rol || '')) >= 0;
  });
  if (!adaylar.length) { return red('rol_yok'); }
  /* Aynı kullanıcı hem sistem hem OSGB yöneticisi olabilir: sistem yöneticisi
     daha geniş yetkidir; OSGB'si geçerliyse osgbMuduru satırı da kullanılabilir. */
  const sistem = adaylar.filter((satir) => satir.rol === 'sistemYoneticisi')[0];
  if (sistem) {
    const osgb = String(sistem.osgb_id || '').trim();
    return { izinli: true, kod: '', rol: 'sistemYoneticisi', osgbId: UUID_DESENI.test(osgb) ? osgb : '' };
  }
  const mudur = adaylar[0];
  const osgb = String(mudur.osgb_id || '').trim();
  if (!UUID_DESENI.test(osgb)) { return red('osgb_yok'); }
  return { izinli: true, kod: '', rol: 'osgbMuduru', osgbId: osgb };
}

/* Hedef OSGB: osgbMuduru için ÇAĞIRANIN KENDİ OSGB'si (gövdedeki değer
   okunmaz bile); sistemYoneticisi için gövdedeki uuid zorunludur. */
export function hedefOsgbBelirle(cagiranRol: string, cagiranOsgbId: string, govdeOsgbId: unknown): HedefOsgb {
  if (cagiranRol === 'osgbMuduru') {
    const osgb = String(cagiranOsgbId || '').trim();
    if (!UUID_DESENI.test(osgb)) { return { osgbId: '', kod: 'osgb_yok' }; }
    return { osgbId: osgb, kod: '' };
  }
  if (cagiranRol === 'sistemYoneticisi') {
    const osgb = typeof govdeOsgbId === 'string' ? govdeOsgbId.trim() : '';
    if (!UUID_DESENI.test(osgb)) { return { osgbId: '', kod: 'osgb_yok' }; }
    return { osgbId: osgb, kod: '' };
  }
  return { osgbId: '', kod: 'rol_yok' };
}

export function rolIzinliMi(rol: unknown): boolean {
  return typeof rol === 'string' && EKLENEBILIR_ROLLER.indexOf(rol.trim()) >= 0;
}

/* ---------- İstek gövdesi doğrulaması (02 şemasıyla birebir) ---------- */

function metin(deger: unknown): string {
  return typeof deger === 'string' ? deger.trim() : '';
}

function bosMu(deger: unknown): boolean {
  return deger === null || deger === undefined || (typeof deger === 'string' && deger.trim() === '');
}

/* FAZ-4.1b — `gecici_sifre` doğrulaması (fail-closed):
     · verilmemiş / boş / yalnız boşluk → GEÇERLİ, değer null (davet akışı),
     · dize değilse → RED,
     · 10–72 karakter dışıysa → RED,
     · içinde boşluk veya kontrol karakteri varsa → RED.
   Parola KIRPILMAZ (kırpma kullanıcının yazdığı parolayı değiştirirdi);
   yalnız "tamamen boşluk" hâli "verilmemiş" sayılır. */
export function geciciSifreDogrula(deger: unknown): { gecerli: boolean; sifre: string | null } {
  if (deger === null || deger === undefined) { return { gecerli: true, sifre: null }; }
  if (typeof deger !== 'string') { return { gecerli: false, sifre: null }; }
  if (deger.trim() === '') { return { gecerli: true, sifre: null }; }
  if (deger.length < GECICI_SIFRE_MIN || deger.length > GECICI_SIFRE_MAKS) {
    return { gecerli: false, sifre: null };
  }
  if (BOSLUK_DESENI.test(deger) || KONTROL_KARAKTERI.test(deger)) {
    return { gecerli: false, sifre: null };
  }
  return { gecerli: true, sifre: deger };
}

export function uyeIstegiDogrula(govde: unknown): IstekSonucu {
  const red = (kod: string, alan: string): IstekSonucu =>
    ({ gecerli: false, kod: kod, hataAlani: alan, istek: null, geciciSifre: null });
  if (!govde || typeof govde !== 'object' || Array.isArray(govde)) { return red('gecersiz_istek', ''); }
  const kaynak = govde as Record<string, unknown>;

  /* e-posta: giriş kimliği; küçük harfe indirgenir, 254 karakter sınırı. */
  const eposta = metin(kaynak.eposta).toLowerCase();
  if (!eposta || eposta.length > 254 || !EPOSTA_DESENI.test(eposta)) {
    return red('gecersiz_eposta', 'eposta');
  }

  /* ad soyad: 2–120 karakter, kontrol karakteri yok. */
  const adSoyad = metin(kaynak.ad_soyad);
  if (adSoyad.length < 2 || adSoyad.length > 120 || KONTROL_KARAKTERI.test(adSoyad)) {
    return red('gecersiz_ad', 'ad_soyad');
  }

  /* rol: yalnız ekip rolleri (sistemYoneticisi / osgbMuduru ASLA). */
  const rol = metin(kaynak.rol);
  if (!rolIzinliMi(rol)) { return red('rol_secilemez', 'rol'); }

  /* nitelik: rol ile birlikte kapalı liste. 02 şemasında nitelik
     nullable'dır; ekip akışında `yetkili` niteliksiz olamaz, diğer roller
     nitelik taşıyamaz (hekim/DSP/uzman yolları `yetkili` üzerinden açılır). */
  const nitelikHam = bosMu(kaynak.nitelik) ? null : metin(kaynak.nitelik);
  if (nitelikHam !== null && NITELIKLER.indexOf(nitelikHam) < 0) {
    return red('gecersiz_nitelik', 'nitelik');
  }
  if (rol === 'yetkili' && nitelikHam === null) { return red('gecersiz_nitelik', 'nitelik'); }
  if (rol !== 'yetkili' && nitelikHam !== null) { return red('gecersiz_nitelik', 'nitelik'); }

  /* uzman_sinifi: yalnız isgUzmani ve zorunlu. */
  const sinifHam = bosMu(kaynak.uzman_sinifi) ? null : metin(kaynak.uzman_sinifi);
  if (nitelikHam === 'isgUzmani') {
    if (sinifHam === null || UZMAN_SINIFLARI.indexOf(sinifHam) < 0) {
      return red('gecersiz_sinif', 'uzman_sinifi');
    }
  } else if (sinifHam !== null) {
    return red('gecersiz_sinif', 'uzman_sinifi');
  }

  /* belge_bitis: yalnız isyeriHekimi/dsp ve opsiyonel; YYYY-MM-DD. */
  const belgeHam = bosMu(kaynak.belge_bitis) ? null : metin(kaynak.belge_bitis);
  if (nitelikHam === 'isyeriHekimi' || nitelikHam === 'dsp') {
    if (belgeHam !== null && !tarihGecerliMi(belgeHam)) {
      return red('gecersiz_belge', 'belge_bitis');
    }
  } else if (belgeHam !== null) {
    return red('gecersiz_belge', 'belge_bitis');
  }

  /* isyeri_ids: 1–50 benzersiz uuid. Tamamı hedef OSGB'de olmalı
     (varlık + OSGB denetimi `isyeriKapsamiDogrula` ile yapılır). */
  if (!Array.isArray(kaynak.isyeri_ids)) { return red('gecersiz_isyeri', 'isyeri_ids'); }
  const gorulen: Record<string, boolean> = {};
  const isyeriIds: string[] = [];
  for (const ham of kaynak.isyeri_ids as unknown[]) {
    if (!uuidGecerliMi(ham)) { return red('gecersiz_isyeri', 'isyeri_ids'); }
    const kimlik = String(ham).trim().toLowerCase();
    if (gorulen[kimlik]) { continue; }
    gorulen[kimlik] = true;
    isyeriIds.push(kimlik);
  }
  if (!isyeriIds.length || isyeriIds.length > EN_FAZLA_ISYERI) {
    return red('gecersiz_isyeri', 'isyeri_ids');
  }

  /* görevlendirme tarih aralığı: opsiyonel, 02 CHECK'i bitis >= baslangic. */
  const baslangic = bosMu(kaynak.baslangic_tarihi) ? null : metin(kaynak.baslangic_tarihi);
  const bitis = bosMu(kaynak.bitis_tarihi) ? null : metin(kaynak.bitis_tarihi);
  if (baslangic !== null && !tarihGecerliMi(baslangic)) {
    return red('gecersiz_tarih', 'baslangic_tarihi');
  }
  if (bitis !== null && !tarihGecerliMi(bitis)) {
    return red('gecersiz_tarih', 'bitis_tarihi');
  }
  if (baslangic !== null && bitis !== null && bitis < baslangic) {
    return red('gecersiz_tarih', 'bitis_tarihi');
  }

  /* FAZ-4.1b: opsiyonel geçici şifre. Boş bırakılırsa davet akışı korunur;
     verilmişse kurallara uymayan değer 400 (gecersiz_sifre) ile reddedilir. */
  const sifre = geciciSifreDogrula(kaynak.gecici_sifre);
  if (!sifre.gecerli) { return red('gecersiz_sifre', 'gecici_sifre'); }

  return {
    gecerli: true, kod: '', hataAlani: '',
    geciciSifre: sifre.sifre,
    istek: {
      eposta: eposta,
      adSoyad: adSoyad,
      rol: rol,
      nitelik: nitelikHam,
      uzmanSinifi: sinifHam,
      belgeBitis: belgeHam,
      isyeriIds: isyeriIds,
      baslangicTarihi: baslangic,
      bitisTarihi: bitis
    }
  };
}

/* İstenen işyerlerinin TAMAMI hedef OSGB'de ve aktif mi? Tek bir yabancı ya
   da bulunamayan işyeri tüm isteği reddeder (403 / kapsam_disi). */
export function isyeriKapsamiDogrula(
  istenenIdler: string[],
  satirlar: IsyeriSatiri[] | null | undefined,
  hedefOsgbId: string
): KapsamSonucu {
  const osgb = String(hedefOsgbId || '').trim().toLowerCase();
  if (!UUID_DESENI.test(osgb)) { return { tamam: false, kod: 'osgb_yok' }; }
  const liste = Array.isArray(satirlar) ? satirlar : [];
  const bulunan: Record<string, IsyeriSatiri> = {};
  liste.forEach((satir) => {
    if (!satir || typeof satir !== 'object') { return; }
    const kimlik = String(satir.id || '').trim().toLowerCase();
    if (kimlik) { bulunan[kimlik] = satir; }
  });
  const istenen = Array.isArray(istenenIdler) ? istenenIdler : [];
  if (!istenen.length) { return { tamam: false, kod: 'gecersiz_isyeri' }; }
  for (const id of istenen) {
    const kimlik = String(id || '').trim().toLowerCase();
    const satir = bulunan[kimlik];
    if (!satir) { return { tamam: false, kod: 'kapsam_disi' }; }
    if (String(satir.osgb_id || '').trim().toLowerCase() !== osgb) {
      return { tamam: false, kod: 'kapsam_disi' };
    }
    if (satir.aktif !== true) { return { tamam: false, kod: 'kapsam_disi' }; }
  }
  return { tamam: true, kod: '' };
}

/* ---------- Denetim izi + kullanıcı meta verisi ---------- */

/* `isg_denetim_iz` satırı: modul='ekip', tur='uye_ekle'. ÖZET HAM PII
   TAŞIMAZ: e-posta, ad soyad, uuid, parola ve token bu satıra girmez.
   FAZ-4.1b: geçici şifreyle açılan hesap yalnız "geçici şifre" ETİKETİYLE
   işaretlenir; parolanın kendisi özete de diğer alanlara da YAZILMAZ. */
export function denetimKaydi(
  cagiranId: string,
  istek: UyeIstegi,
  geciciSifreKullanildi?: boolean
): Record<string, unknown> {
  const nitelik = istek.nitelik ? ' · ' + istek.nitelik : '';
  const sinif = istek.uzmanSinifi ? ' (' + istek.uzmanSinifi + ')' : '';
  const yontem = geciciSifreKullanildi === true ? ' · geçici şifre' : '';
  const ozet = ('Ekip üyesi eklendi: rol=' + istek.rol + nitelik + sinif +
    ' · işyeri=' + String(istek.isyeriIds.length) + yontem).slice(0, 500);
  return {
    kullanici_id: cagiranId,
    islem: DENETIM_ISLEM,
    isyeri_id: null,
    ozet: ozet,
    modul: DENETIM_MODUL,
    tur: DENETIM_TUR
  };
}

/* Kullanıcının auth meta verisi (ad + görev etiketi; parola ASLA).
   FAZ-4.1b: geçici şifreyle açılan hesapta `sifre_degistir: true` işareti
   eklenir; istemci ilk girişte yeni şifre belirleme ekranını bu işaretle
   açar ve şifre güncellendiğinde `false` yazar. */
export function kullaniciMetaVerisi(
  istek: UyeIstegi,
  geciciSifreKullanildi?: boolean
): Record<string, unknown> {
  const gorev = istek.nitelik === 'isgUzmani' ? 'İş güvenliği uzmanı'
    : istek.nitelik === 'isyeriHekimi' ? 'İşyeri hekimi'
      : istek.nitelik === 'dsp' ? 'Diğer sağlık personeli'
        : istek.rol === 'yonetici' ? 'İşyeri yetkilisi'
          : 'Görüntüleyici';
  const meta: Record<string, unknown> = { ad_soyad: istek.adSoyad, gorev: gorev };
  if (geciciSifreKullanildi === true) { meta.sifre_degistir = true; }
  return meta;
}



