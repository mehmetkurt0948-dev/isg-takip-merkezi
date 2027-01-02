/* İSG Takip Merkezi — FAZ-4.5 · OSGB bazlı ekip yönetimi
   `ekip-sifre-yenile` Edge Function'ının SAF doğrulama katmanı.

   Bu dosya BİLİNÇLİ olarak:
     · sıfır import taşır (Deno API'si yok, ağ yok, Supabase istemcisi yok),
     · yalnız silinebilir (erasable) TypeScript sözdizimi kullanır.

   Böylece hem Deno (Edge Function) hem de Node ≥ 22.22
   (`node test/p45_ekip_sifre_yenile_test.js`, tip soyma ile `.ts` import)
   AYNI kuralları çalıştırır: test edilen kural ile canlıdaki kural tek
   kaynaktır, ikinci bir kopya yoktur.

   KURAL ÖZETİ (fail-closed):
     · Çağıran: aktif `isg_uyelik` satırı + rol ∈ {osgbMuduru, sistemYoneticisi}.
     · Hedef OSGB: osgbMuduru için DAİMA çağıranın kendi `osgb_id`'si
       (istek gövdesindeki `osgb_id` YOK SAYILIR); sistemYoneticisi için
       gövdedeki uuid (biçim + `isg_osgb` varlığı index.ts'te doğrulanır).
     · İki mod vardır (`mod`):
         (a) 'sifirlama_epostasi' — hedefe TEK KULLANIMLIK şifre-belirleme
             bağlantısı gönderilir (`resetPasswordForEmail`, `redirectTo` =
             EKIP_SITE_URL). Bu modda gövdede `gecici_sifre` bulunması REDDEDİLİR.
         (b) 'gecici_sifre' — yönetici tanımlı geçici parola (10–72 karakter,
             boşluksuz ve kontrol karakteri içermeyen) hedefe yazılır ve
             `user_metadata.sifre_degistir = true` konur: hedef ilk girişte
             yeni parola belirlemek ZORUNDADIR. E-posta GÖNDERİLMEZ.
             Parola DEĞERİ `istek` nesnesine KONULMAZ; yalnız ayrı
             `geciciSifre` alanında index.ts'e taşınır. Yanıta, denetim izine,
             kullanıcı meta verisine ve loga HİÇBİR yolda yazılmaz.
     · Hedef satır `(user_id = hedef_user_id, osgb_id = hedef OSGB)` ile
       bulunur; yoksa 404 `uye_yok`: BAŞKA OSGB'nin üyesi bu uçtan hiç
       görünmez.
     · Yönetim rolündeki hedef (osgbMuduru / sistemYoneticisi) → `hedef_kilitli`;
       çağıranın kendi kaydı → `kendi_kayit`. Parola sıfırlama bu ekrandan
       yetki yükseltme aracı olamaz.
     · Beyaz liste: yalnız `hedef_user_id, osgb_id, mod, gecici_sifre`.
       Bilinmeyen anahtar (ör. `eposta`, `rol`, `nitelik`, `token`) 400
       `gecersiz_istek` ile reddedilir.
*/

export const IZINLI_YONETIM_ROLLERI: string[] = ['osgbMuduru', 'sistemYoneticisi'];
export const IZINLI_MODLAR: string[] = ['sifirlama_epostasi', 'gecici_sifre'];
export const BEYAZ_LISTE: string[] = ['hedef_user_id', 'osgb_id', 'mod', 'gecici_sifre'];

/* Denetim izi sabitleri: `isg_denetim_iz` CHECK deseniyle uyumlu
   (`^[A-Za-z][A-Za-z0-9_.:/-]*$`, 1–64 karakter). */
export const DENETIM_ISLEM = 'ekip.uye_sifre_yenile';
export const DENETIM_MODUL = 'ekip';
export const DENETIM_TUR = 'uye_sifre_yenile';

/* CORS: joker YOK. Yalnız üretim sitesi ve yerel geliştirme origin'i. */
export const SITE_ORIGIN = 'https://isgtakipmerkezi.com.tr';
export const YEREL_ORIGIN_DESENI = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const KONTROL_KARAKTERI = /[\u0000-\u001f\u007f]/;

export const EN_FAZLA_GOVDE_BAYT = 8192;

/* Geçici şifre sınırları (`ekip-uye-ekle` ile birebir): 72, Supabase Auth'un
   bcrypt parola özeti sınırıdır; daha uzun parola sunucuda reddedilir. */
export const GECICI_SIFRE_MIN = 10;
export const GECICI_SIFRE_MAKS = 72;
export const BOSLUK_DESENI = /\s/;

export interface UyelikSatiri {
  user_id?: string | null;
  osgb_id?: string | null;
  rol?: string | null;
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

export interface HedefSatiri {
  user_id?: string | null;
  osgb_id?: string | null;
  rol?: string | null;
}

export interface SifreIstegi {
  hedefUserId: string;
  mod: string;
}

export interface IstekSonucu {
  gecerli: boolean;
  kod: string;
  hataAlani: string;
  istek: SifreIstegi | null;
  /* Yönetici tanımlı geçici parola. `istek` nesnesinden AYRI tutulur ki
     denetim izi / meta veri / yanıt üretimi bu değere hiç dokunmasın.
     Yalnız `mod === 'gecici_sifre'` yolunda dolu olur. */
  geciciSifre: string | null;
}

export function uuidGecerliMi(deger: unknown): boolean {
  return typeof deger === 'string' && UUID_DESENI.test(deger.trim());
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

/* ---------- İstek gövdesi doğrulaması ---------- */

function metin(deger: unknown): string {
  return typeof deger === 'string' ? deger.trim() : '';
}

/* `gecici_sifre` doğrulaması (fail-closed):
     · verilmemiş / boş / yalnız boşluk → GEÇERLİ, değer null,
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

/* Gövde doğrulaması: BEYAZ LİSTE + alan kuralları. Dönüş garantisi:
   `gecerli === true` ise `istek` doludur; `geciciSifre` yalnız
   `mod === 'gecici_sifre'` yolunda dolu olur ve ASLA `istek` içine girmez. */
export function sifreIstegiDogrula(govde: unknown): IstekSonucu {
  const red = (kod: string, alan: string): IstekSonucu =>
    ({ gecerli: false, kod: kod, hataAlani: alan, istek: null, geciciSifre: null });

  if (!govde || typeof govde !== 'object' || Array.isArray(govde)) {
    return red('gecersiz_istek', '');
  }
  const kaynak = govde as Record<string, unknown>;

  /* Beyaz liste: tek bir bilinmeyen anahtar tüm isteği reddeder (fail-closed).
     `eposta`, `rol`, `nitelik`, `token` gibi alanlar bu ucun KONUSU DEĞİLDİR. */
  const anahtarlar = Object.keys(kaynak);
  for (const anahtar of anahtarlar) {
    if (BEYAZ_LISTE.indexOf(anahtar) < 0) { return red('gecersiz_istek', anahtar); }
  }

  const hedef = metin(kaynak.hedef_user_id).toLowerCase();
  if (!UUID_DESENI.test(hedef)) { return red('gecersiz_hedef', 'hedef_user_id'); }

  const mod = metin(kaynak.mod);
  if (IZINLI_MODLAR.indexOf(mod) < 0) { return red('gecersiz_mod', 'mod'); }

  /* Mod ↔ alan uyumu: e-posta yolunda parola GÖNDERİLMEZ; geçici şifre
     yolunda parola ZORUNLUDUR. Yol dışı bırakılan alan sessizce yok sayılmaz. */
  const sifre = geciciSifreDogrula(kaynak.gecici_sifre);
  if (!sifre.gecerli) { return red('gecersiz_sifre', 'gecici_sifre'); }
  if (mod === 'gecici_sifre' && sifre.sifre === null) {
    return red('gecersiz_sifre', 'gecici_sifre');
  }
  if (mod === 'sifirlama_epostasi' && sifre.sifre !== null) {
    return red('gecersiz_istek', 'gecici_sifre');
  }

  return {
    gecerli: true, kod: '', hataAlani: '',
    istek: { hedefUserId: hedef, mod: mod },
    geciciSifre: mod === 'gecici_sifre' ? sifre.sifre : null
  };
}

/* ---------- Hedef kaydı koruması ---------- */

/* Dönüş: '' → izinli; aksi hâlde sabit hata kodu. Parola sıfırlama bir yetki
   yükseltme aracı DEĞİLDİR: yönetim rolündeki satır `hedef_kilitli`,
   çağıranın kendi kaydı `kendi_kayit` ile kapanır. */
export function hedefKorumasi(
  cagiranId: string,
  hedef: HedefSatiri | null | undefined
): string {
  if (!hedef || typeof hedef !== 'object') { return 'uye_yok'; }
  const hedefRol = String(hedef.rol || '');
  const hedefId = String(hedef.user_id || '').trim().toLowerCase();
  const cagiran = String(cagiranId || '').trim().toLowerCase();
  if (IZINLI_YONETIM_ROLLERI.indexOf(hedefRol) >= 0) { return 'hedef_kilitli'; }
  if (hedefId && hedefId === cagiran) { return 'kendi_kayit'; }
  return '';
}

/* ---------- Denetim izi + kullanıcı meta verisi ---------- */

/* `isg_denetim_iz` satırı: modul='ekip', tur='uye_sifre_yenile'. ÖZET HAM PII
   TAŞIMAZ: ad soyad, e-posta, uuid, token veya parola bu satıra girmez; yalnız
   uygulanan mod etiketi yazılır. */
export function denetimKaydi(cagiranId: string, mod: string): Record<string, unknown> {
  const etiket = mod === 'gecici_sifre' ? 'geçici şifre' : 'sıfırlama e-postası';
  const ozet = ('Ekip üyesi parolası yenilendi: mod=' + etiket).slice(0, 500);
  return {
    kullanici_id: cagiranId,
    islem: DENETIM_ISLEM,
    isyeri_id: null,
    ozet: ozet,
    modul: DENETIM_MODUL,
    tur: DENETIM_TUR
  };
}

/* Geçici şifre yolunda yeni `user_metadata`: MEVCUT anahtarlar korunur
   (ör. `ad_soyad`, `gorev`), yalnız `sifre_degistir = true` işareti konur —
   hedef ilk girişte yeni parola belirlemek zorundadır. Parola/oturum alanı
   bu nesneye HİÇBİR yolda yazılmaz. */
export function metaVerisiGuncelle(
  mevcut: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  const kaynak = (mevcut && typeof mevcut === 'object' && !Array.isArray(mevcut)) ? mevcut : {};
  const meta: Record<string, unknown> = {};
  Object.keys(kaynak).forEach((anahtar) => { meta[anahtar] = kaynak[anahtar]; });
  meta.sifre_degistir = true;
  return meta;
}
