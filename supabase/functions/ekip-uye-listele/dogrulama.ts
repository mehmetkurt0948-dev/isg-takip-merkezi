/* İSG Takip Merkezi — FAZ-4.3 · OSGB bazlı ekip yönetimi
   `ekip-uye-listele` Edge Function'ının SAF doğrulama/karar katmanı.

   Bu dosya BİLİNÇLİ olarak:
     · sıfır import taşır (Deno API'si yok, ağ yok, Supabase istemcisi yok),
     · yalnız silinebilir (erasable) TypeScript sözdizimi kullanır.

   Böylece hem Deno (Edge Function) hem de Node ≥ 22.22
   (`node test/p42_ekip_uye_listele_test.js`, tip soyma ile `.ts` import)
   AYNI kuralları çalıştırır: test edilen kural ile canlıdaki kural tek
   kaynaktır, ikinci bir kopya yoktur.

   KURAL ÖZETİ (fail-closed):
     · Çağıran: aktif `isg_uyelik` satırı + rol ∈ {osgbMuduru, sistemYoneticisi}.
     · Hedef OSGB: osgbMuduru için DAİMA çağıranın kendi `osgb_id`'si
       (istek gövdesindeki `osgb_id` YOK SAYILIR); sistemYoneticisi için
       gövdedeki uuid (biçim + `isg_osgb` varlığı index.ts'te doğrulanır).
     · Liste YALNIZ hedef OSGB'nin üyelerini içerir: `osgb_id` başka olan
       üyelik satırı, başka OSGB'nin işyeri adı ve hedef üye olmayan bir
       kullanıcının ataması sonuca GİRMEZ (süzgeç burada da uygulanır —
       sunucu sorgusu birincil, bu katman ikinci savunmadır).
     · Kişi bilgisi YALNIZ beyaz listeden çözülür: `email`,
       `user_metadata.ad_soyad`, `created_at` (ilk giriş), `last_sign_in_at`
       (son giriş). Parola özeti, token, oturum, `identities` ya da başka
       auth alanları bu dosyada HİÇ OKUNMAZ.
     · `user_id` yanıtta döner: yalnız Faz 4 güncelleme akışının anahtarıdır;
       istemci onu DOM'a ve `localStorage`'a YAZMAZ.
     · Denetim izi (`isg_denetim_iz`) PII taşımaz: yalnız üye SAYISI.
*/

export const IZINLI_YONETIM_ROLLERI: string[] = ['osgbMuduru', 'sistemYoneticisi'];

/* Denetim izi sabitleri: `isg_denetim_iz` CHECK deseniyle uyumlu
   (`^[A-Za-z][A-Za-z0-9_.:/-]*$`, 1–64 karakter). */
export const DENETIM_ISLEM = 'ekip.uye_listele';
export const DENETIM_MODUL = 'ekip';
export const DENETIM_TUR = 'uye_listele';

/* CORS: joker YOK. Yalnız üretim sitesi ve yerel geliştirme origin'i. */
export const SITE_ORIGIN = 'https://isgtakipmerkezi.com.tr';
export const YEREL_ORIGIN_DESENI = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TARIH_DESENI = /^\d{4}-\d{2}-\d{2}$/;
/* `created_at` / `last_sign_in_at`: ISO 8601 tarih-saat (ya da yalın tarih). */
export const TARIHSAAT_DESENI = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
export const KONTROL_KARAKTERI = /[\u0000-\u001f\u007f]/;

export const EN_FAZLA_GOVDE_BAYT = 8192;
/* Tek yanıtta listelenecek üye üst sınırı. Aşılırsa liste KIRPILMAZ; istek
   `liste_okunamadi` ile reddedilir (sessiz veri kaybı olmaz). */
export const EN_FAZLA_UYE = 200;
export const EN_FAZLA_ATAMA = 2000;
export const EN_FAZLA_ISYERI = 1000;
/* Üye başına dönen işyeri ADI üst sınırı; tam sayı `isyeri_sayisi`ndadır. */
export const EN_FAZLA_ISYERI_AD = 4;
export const AD_SOYAD_MAKS = 120;
export const EPOSTA_MAKS = 254;
export const ROL_MAKS = 40;
export const AD_MAKS = 200;

export interface UyelikSatiri {
  user_id?: string | null;
  osgb_id?: string | null;
  rol?: string | null;
  nitelik?: string | null;
  uzman_sinifi?: string | null;
  belge_bitis?: string | null;
  aktif?: boolean | null;
}

export interface AtamaSatiri {
  user_id?: string | null;
  isyeri_id?: string | null;
  erisim_izni?: boolean | null;
  aktif_gorevlendirme?: boolean | null;
  baslangic_tarihi?: string | null;
  bitis_tarihi?: string | null;
}

export interface IsyeriSatiri {
  id?: string | null;
  osgb_id?: string | null;
  ad?: string | null;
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

/* Auth kullanıcısından çözülen BEYAZ LİSTELİ kişi özeti. Bu alanların
   dışındaki hiçbir auth alanı (parola özeti, token, identities...) okunmaz. */
export interface KisiBilgisi {
  id: string;
  eposta: string;
  adSoyad: string;
  ilkGiris: string;
  sonGiris: string;
}

export interface UyeSatiri {
  user_id: string;
  ad_soyad: string;
  eposta: string;
  ilk_giris: string;
  son_giris: string;
  rol: string;
  nitelik: string | null;
  uzman_sinifi: string | null;
  belge_bitis: string | null;
  aktif: boolean;
  isyeri_sayisi: number;
  gorevlendirme_sayisi: number;
  isyerleri: string[];
}

export interface UyeListesiGirdi {
  hedefOsgbId?: string | null;
  uyelikler?: UyelikSatiri[] | null;
  atamalar?: AtamaSatiri[] | null;
  isyerleri?: IsyeriSatiri[] | null;
  kullanicilar?: unknown[] | null;
  bugun?: string | null;
}

export function uuidGecerliMi(deger: unknown): boolean {
  return typeof deger === 'string' && UUID_DESENI.test(deger.trim());
}

/* YYYY-MM-DD biçimi + takvimde gerçekten var olan gün. */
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

/* Bugünün yerel tarihi (`YYYY-MM-DD`) — istemcideki `pilotBugun()` ile aynı
   kural: görevlendirme tarih aralığı bu güne göre değerlendirilir. */
export function bugunTarihi(): string {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(d.getDate()).padStart(2, '0');
}

/* ---------- CORS ---------- */

export function corsOriginIzinli(origin: unknown): boolean {
  if (typeof origin !== 'string' || !origin) { return false; }
  if (origin === SITE_ORIGIN) { return true; }
  return YEREL_ORIGIN_DESENI.test(origin);
}

/* Yalnız izinli origin için başlık üretir; başka origin'de BOŞ nesne döner.
   `Access-Control-Allow-Credentials` YOKTUR: kimlik `Authorization: Bearer`
   ile taşınır, çerezle değil. */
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

/* ---------- Çağıran kapısı + hedef OSGB ---------- */

/* Çağıranın `isg_uyelik` satırlarından yetki kararı. `service_role`
   istemcisiyle okunur; karar aktiftir ve rol beyaz listesine bağlıdır. */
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

/* ---------- Metin temizleme (kişi bilgisi alanları) ---------- */

function temizMetin(deger: unknown, enFazla: number): string {
  if (typeof deger !== 'string') { return ''; }
  const metin = deger.trim();
  if (!metin || metin.length > enFazla) { return ''; }
  if (KONTROL_KARAKTERI.test(metin)) { return ''; }
  return metin;
}

/* `created_at` / `last_sign_in_at`: yalnız geçerli ISO tarih-saat kabul
   edilir; biçimi bozuk değer BOŞ döner (tahmin yürütülmez). */
export function tarihSaatMetni(deger: unknown): string {
  if (typeof deger !== 'string') { return ''; }
  const metin = deger.trim();
  if (!metin || metin.length > 40) { return ''; }
  if (!TARIHSAAT_DESENI.test(metin)) { return ''; }
  return metin;
}

/* Auth kullanıcısından BEYAZ LİSTELİ özet. Parola özeti, token, oturum ve
   `identities` gibi alanlar BURADA HİÇ OKUNMAZ; çağıran yalnız bu nesneyi
   taşır. `id` geçersizse kayıt tamamen düşer (fail-closed). */
export function kullaniciOzeti(kullanici: unknown): KisiBilgisi | null {
  if (!kullanici || typeof kullanici !== 'object' || Array.isArray(kullanici)) { return null; }
  const kaynak = kullanici as Record<string, unknown>;
  const id = temizMetin(kaynak.id, 64).toLowerCase();
  if (!id) { return null; }
  const eposta = temizMetin(kaynak.email, EPOSTA_MAKS).toLowerCase();
  const meta = (kaynak.user_metadata && typeof kaynak.user_metadata === 'object' && !Array.isArray(kaynak.user_metadata))
    ? (kaynak.user_metadata as Record<string, unknown>) : {};
  const adSoyad = temizMetin(meta.ad_soyad, AD_SOYAD_MAKS);
  return {
    id: id,
    eposta: eposta,
    adSoyad: adSoyad,
    ilkGiris: tarihSaatMetni(kaynak.created_at),
    sonGiris: tarihSaatMetni(kaynak.last_sign_in_at)
  };
}

/* K-4 süzgeci: iki bayrak AYRI ve ikisi de `true`; tarih aralığı bugünü
   kapsar (`baslangic <= bugün <= bitis`, boş = sınırsız). Biçimi bozuk tarih
   ya da eksik bayrak satırı REDDEDİLİR (fail-closed). İstemcideki
   `pilotAtamaGecerliMi` ile birebir aynı kural. */
export function atamaGecerliMi(satir: AtamaSatiri | null | undefined, bugun: string): boolean {
  if (!satir || typeof satir !== 'object') { return false; }
  if (satir.erisim_izni !== true) { return false; }
  if (satir.aktif_gorevlendirme !== true) { return false; }
  const bas = String(satir.baslangic_tarihi || '').trim();
  const bit = String(satir.bitis_tarihi || '').trim();
  if (bas && !TARIH_DESENI.test(bas)) { return false; }
  if (bit && !TARIH_DESENI.test(bit)) { return false; }
  if (bas && bas > bugun) { return false; }
  if (bit && bit < bugun) { return false; }
  return true;
}

/* ---------- Liste birleştirme ---------- */

/* Üyelik + atama + işyeri + auth kullanıcı satırlarını TEK listeye indirger.
   HEDEF OSGB DIŞINDAKİ hiçbir satır sonuca girmez: başka OSGB'nin üyeliği,
   işyeri adı ya da hedef üye olmayan bir kullanıcının ataması süzülür.
   Roller/varsayılanlar fail-closed'dır: `aktif` yalnız kesin `true` ise
   aktiftir; biçimi bozuk tarih/sınıf/belge BOŞ (null) döner. */
export function uyeleriBirlestir(girdi: UyeListesiGirdi): UyeSatiri[] {
  const kaynak = (girdi && typeof girdi === 'object') ? girdi : ({} as UyeListesiGirdi);
  const hedef = String(kaynak.hedefOsgbId || '').trim().toLowerCase();
  if (!UUID_DESENI.test(hedef)) { return []; }
  const bugunHam = String(kaynak.bugun || '').trim();
  const bugun = TARIH_DESENI.test(bugunHam) ? bugunHam : bugunTarihi();

  /* 1) Üyelikler: yalnız HEDEF OSGB'nin satırları, tekil `user_id`. */
  const uyeIdleri: string[] = [];
  const gorulen = new Map<string, boolean>();
  const temel = new Map<string, UyelikSatiri>();
  (Array.isArray(kaynak.uyelikler) ? kaynak.uyelikler : []).forEach((satir) => {
    if (!satir || typeof satir !== 'object') { return; }
    const osgb = String(satir.osgb_id || '').trim().toLowerCase();
    if (osgb && osgb !== hedef) { return; }
    const kimlik = String(satir.user_id || '').trim().toLowerCase();
    if (!kimlik || gorulen.get(kimlik) === true) { return; }
    gorulen.set(kimlik, true);
    uyeIdleri.push(kimlik);
    temel.set(kimlik, satir);
  });
  if (!uyeIdleri.length) { return []; }

  /* 2) İşyeri adları: yalnız hedef OSGB'nin AKTİF işyerleri. */
  const isyeriAd = new Map<string, string>();
  (Array.isArray(kaynak.isyerleri) ? kaynak.isyerleri : []).forEach((satir) => {
    if (!satir || typeof satir !== 'object') { return; }
    const osgb = String(satir.osgb_id || '').trim().toLowerCase();
    if (osgb && osgb !== hedef) { return; }
    if (satir.aktif === false) { return; }
    const id = String(satir.id || '').trim().toLowerCase();
    const ad = temizMetin(satir.ad, AD_MAKS);
    if (!UUID_DESENI.test(id) || !ad) { return; }
    isyeriAd.set(id, ad);
  });

  /* 3) Kişi bilgisi: yalnız beyaz listeli özet (ad/e-posta/giriş tarihleri). */
  const kisi = new Map<string, KisiBilgisi>();
  (Array.isArray(kaynak.kullanicilar) ? kaynak.kullanicilar : []).forEach((kayit) => {
    const ozet = kullaniciOzeti(kayit);
    if (!ozet || !ozet.id) { return; }
    kisi.set(ozet.id, ozet);
  });

  /* 4) Atamalar: yalnız hedef OSGB üyeleri sayılır. K-4: erişim ve etkin
     görevlendirme AYRI sütunlardan gelir. */
  const sayim = new Map<string, number>();
  const gorev = new Map<string, number>();
  const adlar = new Map<string, string[]>();
  (Array.isArray(kaynak.atamalar) ? kaynak.atamalar : []).forEach((satir) => {
    if (!satir || typeof satir !== 'object') { return; }
    const kimlik = String(satir.user_id || '').trim().toLowerCase();
    if (!kimlik || gorulen.get(kimlik) !== true) { return; }
    if (satir.erisim_izni !== true) { return; }
    sayim.set(kimlik, (sayim.get(kimlik) || 0) + 1);
    if (atamaGecerliMi(satir, bugun)) {
      gorev.set(kimlik, (gorev.get(kimlik) || 0) + 1);
    }
    const ad = isyeriAd.get(String(satir.isyeri_id || '').trim().toLowerCase());
    if (ad) {
      const liste = adlar.get(kimlik) || [];
      if (liste.indexOf(ad) < 0) { liste.push(ad); }
      adlar.set(kimlik, liste);
    }
  });

  /* 5) Yanıt satırları: beyaz listeli alanlar; `user_id` Faz 4 anahtarıdır. */
  return uyeIdleri.map((kimlik) => {
    const uye = temel.get(kimlik) || {};
    const bilgi = kisi.get(kimlik) || null;
    const nitelik = temizMetin(uye.nitelik, ROL_MAKS);
    const sinif = temizMetin(uye.uzman_sinifi, 8);
    const belgeHam = String(uye.belge_bitis || '').trim().slice(0, 10);
    const belge = tarihGecerliMi(belgeHam) ? belgeHam : null;
    return {
      user_id: kimlik,
      ad_soyad: bilgi ? bilgi.adSoyad : '',
      eposta: bilgi ? bilgi.eposta : '',
      ilk_giris: bilgi ? bilgi.ilkGiris : '',
      son_giris: bilgi ? bilgi.sonGiris : '',
      rol: temizMetin(uye.rol, ROL_MAKS),
      nitelik: nitelik || null,
      uzman_sinifi: sinif || null,
      belge_bitis: belge,
      /* `aktif` yalnız kesin `true` ise aktif sayılır (pasif kayıt aktif görünmez). */
      aktif: uye.aktif === true,
      isyeri_sayisi: sayim.get(kimlik) || 0,
      gorevlendirme_sayisi: gorev.get(kimlik) || 0,
      isyerleri: (adlar.get(kimlik) || []).slice(0, EN_FAZLA_ISYERI_AD)
    };
  });
}

/* ---------- Denetim izi ---------- */

/* `isg_denetim_iz` satırı: modul='ekip', tur='uye_listele'. ÖZET HAM PII
   TAŞIMAZ: e-posta, ad soyad, uuid ve token bu satıra girmez; yalnız üye
   sayısı yazılır. */
export function denetimKaydi(cagiranId: string, uyeSayisi: number): Record<string, unknown> {
  const sayi = Number(uyeSayisi);
  const adet = Number.isFinite(sayi) && sayi > 0 ? Math.floor(sayi) : 0;
  return {
    kullanici_id: cagiranId,
    islem: DENETIM_ISLEM,
    isyeri_id: null,
    ozet: ('Ekip listesi görüntülendi · üye=' + String(adet)).slice(0, 500),
    modul: DENETIM_MODUL,
    tur: DENETIM_TUR
  };
}



