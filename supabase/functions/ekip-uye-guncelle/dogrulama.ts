/* İSG Takip Merkezi — FAZ-4.4 · OSGB bazlı ekip yönetimi
   `ekip-uye-guncelle` Edge Function'ının SAF doğrulama katmanı.

   Bu dosya BİLİNÇLİ olarak:
     · sıfır import taşır (Deno API'si yok, ağ yok, Supabase istemcisi yok),
     · yalnız silinebilir (erasable) TypeScript sözdizimi kullanır.

   Böylece hem Deno (Edge Function) hem de Node ≥ 22.22
   (`node test/p43_ekip_uye_guncelle_test.js`, tip soyma ile `.ts` import)
   AYNI kuralları çalıştırır: test edilen kural = canlıdaki kural.

   KURAL ÖZETİ (fail-closed):
     · Çağıran: aktif `isg_uyelik` satırı + rol ∈ {osgbMuduru, sistemYoneticisi}
       (kapı `ekip-uye-ekle` ile birebir aynıdır).
     · Hedef OSGB: osgbMuduru için DAİMA çağıranın kendi `osgb_id`'si
       (gövdedeki `osgb_id` okunmaz); sistemYoneticisi için gövdedeki uuid
       (biçim burada, `isg_osgb` varlığı index.ts'te doğrulanır).
     · Hedef üye: `(user_id = hedef_user_id, osgb_id = hedef OSGB)` satırı
       `isg_uyelik` içinde VAR olmalıdır (yoksa 404 `uye_yok`). Başka OSGB'nin
       üyesi bu uçtan hiç görünmez/değiştirilemez.
     · Beyaz liste gövde: `hedef_user_id`, `ad_soyad`, `rol`, `uzman_sinifi`,
       `aktif`, `isyeri_idleri`, `osgb_id`, `rol_degisimi_onay`. BİLİNMEYEN ALAN
       → 400 (`gecersiz_istek`); gövdeye `nitelik`/`belge_bitis`/`eposta`/
       `gecici_sifre` gibi alanlar eklenemez.
     · En az bir değişiklik alanı zorunludur (`degisiklik_yok`); onay bayrağı
       tek başına "değişiklik" SAYILMAZ.
     · `rol` yalnız yonetici | yetkili | goruntuleyici olabilir; yönetim
       rolleri (sistemYoneticisi/osgbMuduru) bu uçtan ATANAMAZ.
     · KORUMA (hedefKorumasi):
         – Yönetim rolündeki (sistemYoneticisi/osgbMuduru) satırlara bu uçtan
           HİÇBİR çağıran dokunamaz (`hedef_kilitli`). Tek istisna: osgbMuduru
           KENDİ kaydında YALNIZ `isyeri_idleri` alanını değiştirebilir
           (aksi hâlde `kendi_kayit`).
         – Çağıran kendi kaydını değiştiremez (`kendi_kayit`).
         – Meslek niteliği taşıyan (nitelik ≠ null) üyenin rolü SESSİZCE
           DEĞİŞMEZ: çağıran `rol_degisimi_onay: true` göndermek zorundadır;
           göndermezse istek `rol_degisimi_onay_gerekli` ile reddedilir ve
           hiçbir şey yazılmaz. Onay verildiğinde nitelik türevi alanlar
           KONTROLLÜ OLARAK SIFIRLANIR (`rolDegisimiSifirlamasi`: nitelik,
           uzman_sınıfı, belge bitişi) — bu uç nitelik/belge TANIMLAYAMAZ.
         – `uzman_sinifi` yalnız nitelik = isgUzmani olan üyede değiştirilebilir
           (`gecersiz_sinif`).
     · `isyeri_idleri`: 1–50 benzersiz uuid; her biri hedef OSGB'de ve
       `aktif = true` olmalıdır (tek yabancı işyeri tüm isteği 403
       `kapsam_disi` ile reddeder; kısmi yazma yapılmaz).
     · E-posta, parola, oturum/token bu dosyada HİÇ ele alınmaz; parola
       değiştirme akışı bu ucun kapsamı dışındadır.
*/

export const IZINLI_YONETIM_ROLLERI: string[] = ['osgbMuduru', 'sistemYoneticisi'];
export const ATANABILIR_ROLLER: string[] = ['yonetici', 'yetkili', 'goruntuleyici'];
export const UZMAN_SINIFLARI: string[] = ['A', 'B', 'C'];
export const UZMAN_NITELIGI = 'isgUzmani';

/* Denetim izi sabitleri: `isg_denetim_iz` CHECK deseniyle uyumlu
   (`^[A-Za-z][A-Za-z0-9_.:/-]*$`). */
export const DENETIM_ISLEM = 'ekip.uye_guncelle';
export const DENETIM_MODUL = 'ekip';
export const DENETIM_TUR = 'uye_guncelle';

/* CORS: joker YOK. Yalnız üretim sitesi ve yerel geliştirme origin'i. */
export const SITE_ORIGIN = 'https://isgtakipmerkezi.com.tr';
export const YEREL_ORIGIN_DESENI = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const KONTROL_KARAKTERI = /[\u0000-\u001f\u007f]/;

export const AD_SOYAD_MIN = 2;
export const AD_SOYAD_MAKS = 120;
export const EN_FAZLA_ISYERI = 50;
export const EN_FAZLA_GOVDE_BAYT = 8192;

/* Gövdede kabul edilen alanlar (BEYAZ LİSTE). Başka bir alan gelirse istek
   reddedilir: yetki yükseltme denemeleri sessizce yutulmaz.
   `rol_degisimi_onay` bir DEĞİŞİKLİK ALANI DEĞİLDİR: yalnız nitelikli üyenin
   rolü değiştirilirken açık onayı taşır (yerel akıştaki `rolDegisimiOnay`
   alanının sunucu karşılığı). */
export const IZINLI_ALANLAR: string[] = [
  'hedef_user_id', 'ad_soyad', 'rol', 'uzman_sinifi', 'aktif', 'isyeri_idleri', 'osgb_id',
  'rol_degisimi_onay'
];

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

/* Hedef üyenin `isg_uyelik` satırı (index.ts service_role ile okur). */
export interface HedefSatiri {
  user_id?: string | null;
  osgb_id?: string | null;
  rol?: string | null;
  nitelik?: string | null;
  uzman_sinifi?: string | null;
  belge_bitis?: string | null;
  aktif?: boolean | null;
}

/* Mevcut `isg_uyelik_isyeri` satırı (geri alma için tam kopya tutulur). */
export interface AtamaSatiri {
  user_id?: string | null;
  isyeri_id?: string | null;
  erisim_izni?: boolean | null;
  aktif_gorevlendirme?: boolean | null;
  baslangic_tarihi?: string | null;
  bitis_tarihi?: string | null;
}

export interface AtamaFarki {
  eklenecek: string[];
  kaldirilacak: string[];
}

/* `null` = "bu alan gönderilmedi / değiştirilmeyecek". `rolDegisimiOnay`
   yalnız `true` iken etkindir ve tek başına değişiklik sayılmaz. */
export interface UyeGuncellemeIstegi {
  hedefUserId: string;
  adSoyad: string | null;
  rol: string | null;
  uzmanSinifi: string | null;
  aktif: boolean | null;
  isyeriIds: string[] | null;
  rolDegisimiOnay: boolean;
}

export interface GuncellemeSonucu {
  gecerli: boolean;
  kod: string;
  hataAlani: string;
  istek: UyeGuncellemeIstegi | null;
}

export interface KapsamSonucu {
  tamam: boolean;
  kod: string;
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


/* ---------- Çağıran kapısı (401 sonrası 403 ayrımı) ---------- */

/* Çağıranın `isg_uyelik` satırlarından yetki kararı. `service_role` istemciyle
   okunur; karar aktiftir ve rol beyaz listesine bağlıdır. `osgb_id` geçerli
   uuid değilse osgbMuduru için fail-closed reddedilir. */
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
  /* Aynı kullanıcı hem sistem yöneticisi hem OSGB müdürü olabilir: sistem
     yöneticisi daha geniş yetkidir ve önce değerlendirilir. */
  const sistem = adaylar.filter((satir) => satir.rol === 'sistemYoneticisi')[0];
  if (sistem) {
    const osgbSistem = String(sistem.osgb_id || '').trim();
    return { izinli: true, kod: '', rol: 'sistemYoneticisi', osgbId: UUID_DESENI.test(osgbSistem) ? osgbSistem : '' };
  }
  const mudur = adaylar[0];
  const osgb = String(mudur.osgb_id || '').trim();
  if (!UUID_DESENI.test(osgb)) { return red('osgb_yok'); }
  return { izinli: true, kod: '', rol: 'osgbMuduru', osgbId: osgb };
}

/* Hedef OSGB: osgbMuduru için ÇAĞIRANIN KENDİ OSGB'si (gövdedeki değer hiç
   okunmaz); sistemYoneticisi için gövdedeki uuid zorunludur. */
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

/* Ekip ekranından atanabilir roller: yönetim rolleri ASLA. */
export function rolIzinliMi(rol: unknown): boolean {
  return typeof rol === 'string' && ATANABILIR_ROLLER.indexOf(rol.trim()) >= 0;
}


/* ---------- İstek gövdesi doğrulaması ---------- */

/* Gövde BEYAZ LİSTE ile okunur: bilinmeyen alan → 400. `null` değer
   "değiştirilmeyecek" sayılır (istemci yalnız değişen alanları gönderir). */
export function uyeGuncellemeDogrula(govde: unknown): GuncellemeSonucu {
  const red = (kod: string, alan: string): GuncellemeSonucu =>
    ({ gecerli: false, kod: kod, hataAlani: alan, istek: null });
  if (!govde || typeof govde !== 'object' || Array.isArray(govde)) { return red('gecersiz_istek', ''); }
  const kaynak = govde as Record<string, unknown>;

  for (const anahtar of Object.keys(kaynak)) {
    if (IZINLI_ALANLAR.indexOf(anahtar) < 0) { return red('gecersiz_istek', anahtar); }
  }

  /* hedef_user_id: zorunlu, geçerli uuid (küçük harfe indirgenir). */
  const hedef = typeof kaynak.hedef_user_id === 'string' ? kaynak.hedef_user_id.trim().toLowerCase() : '';
  if (!hedef || !UUID_DESENI.test(hedef)) { return red('gecersiz_istek', 'hedef_user_id'); }

  /* ad_soyad: verilmişse 2–120 karakter, kontrol karakteri yok. */
  let adSoyad: string | null = null;
  if (kaynak.ad_soyad !== undefined && kaynak.ad_soyad !== null) {
    if (typeof kaynak.ad_soyad !== 'string') { return red('gecersiz_ad', 'ad_soyad'); }
    const ad = kaynak.ad_soyad.trim();
    if (ad.length < AD_SOYAD_MIN || ad.length > AD_SOYAD_MAKS || KONTROL_KARAKTERI.test(ad)) {
      return red('gecersiz_ad', 'ad_soyad');
    }
    adSoyad = ad;
  }

  /* rol: yalnız ekip rolleri (sistemYoneticisi / osgbMuduru ASLA). */
  let rol: string | null = null;
  if (kaynak.rol !== undefined && kaynak.rol !== null) {
    if (typeof kaynak.rol !== 'string') { return red('rol_secilemez', 'rol'); }
    const r = kaynak.rol.trim();
    if (!rolIzinliMi(r)) { return red('rol_secilemez', 'rol'); }
    rol = r;
  }

  /* uzman_sinifi: verilmişse A|B|C. Nitelik uyumu (isgUzmani) hedef satır
     okunduktan sonra `hedefKorumasi` ile denetlenir. */
  let uzmanSinifi: string | null = null;
  if (kaynak.uzman_sinifi !== undefined && kaynak.uzman_sinifi !== null) {
    if (typeof kaynak.uzman_sinifi !== 'string') { return red('gecersiz_sinif', 'uzman_sinifi'); }
    const s = kaynak.uzman_sinifi.trim();
    if (UZMAN_SINIFLARI.indexOf(s) < 0) { return red('gecersiz_sinif', 'uzman_sinifi'); }
    uzmanSinifi = s;
  }

  /* aktif: verilmişse gerçek boolean olmalı (metin/"1" kabul edilmez). */
  let aktif: boolean | null = null;
  if (kaynak.aktif !== undefined && kaynak.aktif !== null) {
    if (typeof kaynak.aktif !== 'boolean') { return red('gecersiz_istek', 'aktif'); }
    aktif = kaynak.aktif;
  }

  /* rol_degisimi_onay: AÇIK ONAY bayrağı. Yalnız gerçek `true` onay sayılır;
     metin/sayı gelirse gövde geçersizdir (fail-closed). Bayrak tek başına
     "değişiklik" değildir: aşağıdaki `degisiklik_yok` denetimine girmez. */
  let rolDegisimiOnay = false;
  if (kaynak.rol_degisimi_onay !== undefined && kaynak.rol_degisimi_onay !== null) {
    if (typeof kaynak.rol_degisimi_onay !== 'boolean') {
      return red('gecersiz_istek', 'rol_degisimi_onay');
    }
    rolDegisimiOnay = kaynak.rol_degisimi_onay === true;
  }

  /* isyeri_idleri: 1–50 benzersiz uuid; kapsam denetimi index.ts'te
     `isyeriKapsamiDogrula` ile yapılır (hedef OSGB + aktif). */
  let isyeriIds: string[] | null = null;
  if (kaynak.isyeri_idleri !== undefined && kaynak.isyeri_idleri !== null) {
    if (!Array.isArray(kaynak.isyeri_idleri)) { return red('gecersiz_isyeri', 'isyeri_idleri'); }
    const gorulen: Record<string, boolean> = {};
    const liste: string[] = [];
    for (const ham of kaynak.isyeri_idleri as unknown[]) {
      if (!uuidGecerliMi(ham)) { return red('gecersiz_isyeri', 'isyeri_idleri'); }
      const kimlik = String(ham).trim().toLowerCase();
      if (gorulen[kimlik]) { continue; }
      gorulen[kimlik] = true;
      liste.push(kimlik);
    }
    if (!liste.length || liste.length > EN_FAZLA_ISYERI) { return red('gecersiz_isyeri', 'isyeri_idleri'); }
    isyeriIds = liste;
  }

  if (adSoyad === null && rol === null && uzmanSinifi === null && aktif === null && isyeriIds === null) {
    return red('degisiklik_yok', '');
  }

  return {
    gecerli: true, kod: '', hataAlani: '',
    istek: {
      hedefUserId: hedef,
      adSoyad: adSoyad,
      rol: rol,
      uzmanSinifi: uzmanSinifi,
      aktif: aktif,
      isyeriIds: isyeriIds,
      rolDegisimiOnay: rolDegisimiOnay
    }
  };
}


/* ---------- Hedef kaydı koruması (yetki yükseltme kilidi) ---------- */

/* Dönüş: '' → izinli; aksi hâlde sabit hata kodu. Kural sırası önemlidir:
   yönetim rolündeki satır `hedef_kilitli` ile kapanır; tek istisna osgbMuduru
   kendi kaydında YALNIZ `isyeri_idleri` alanını değiştirebilmesidir. */
export function hedefKorumasi(
  cagiranId: string,
  cagiranRol: string,
  hedef: HedefSatiri | null | undefined,
  istek: UyeGuncellemeIstegi | null | undefined
): string {
  if (!hedef || typeof hedef !== 'object' || !istek) { return 'uye_yok'; }
  const hedefRol = String(hedef.rol || '');
  const hedefId = String(hedef.user_id || '').trim().toLowerCase();
  const cagiran = String(cagiranId || '').trim().toLowerCase();
  if (IZINLI_YONETIM_ROLLERI.indexOf(hedefRol) >= 0) {
    if (hedefId !== cagiran) { return 'hedef_kilitli'; }
    if (cagiranRol !== 'osgbMuduru') { return 'hedef_kilitli'; }
    if (istek.adSoyad !== null || istek.rol !== null || istek.uzmanSinifi !== null || istek.aktif !== null) {
      return 'kendi_kayit';
    }
    return '';
  }
  if (hedefId === cagiran) { return 'kendi_kayit'; }
  const hedefNitelik = hedef.nitelik ? String(hedef.nitelik) : null;
  /* B3 / A-03: NİTELİKLİ ÜYENİN ROLÜ ANCAK AÇIK ONAYLA DEĞİŞİR.
     Nitelik (İSG uzmanı / işyeri hekimi / DSP) rol kadar yetki doğurur:
     onay yetkisi ve sağlık verisi yetkisi bu alanlara bağlıdır. Rol
     değişimi sessizce gerçekleşmez; çağıran `rol_degisimi_onay: true`
     göndermezse istek `rol_degisimi_onay_gerekli` ile reddedilir ve depoya
     HİÇBİR ŞEY yazılmaz (fail-closed). Onay verildiğinde nitelik türevi
     alanlar `rolDegisimiSifirlamasi` ile sıfırlanır. Onay yetkiyi
     GENİŞLETMEZ: yönetim rolü kilidi, kendi kaydı ve işyeri kapsamı
     kuralları yukarıda/aşağıda aynen aranır. */
  if (istek.rol !== null && istek.rol !== hedefRol && hedefNitelik !== null) {
    if (istek.rolDegisimiOnay !== true) { return 'rol_degisimi_onay_gerekli'; }
  }
  if (istek.uzmanSinifi !== null && hedefNitelik !== UZMAN_NITELIGI) {
    return 'gecersiz_sinif';
  }
  return '';
}

/* Rol değişimi onaylandığında `isg_uyelik` satırında SIFIRLANACAK nitelik
   türevi alanlar; sıfırlama yoksa `null`.

   · Yalnız rol GERÇEKTEN değişiyor, hedefte nitelik dolu ve açık onay
     verilmişse döner.
   · Bu uç `nitelik`/`belge_bitis` TANIMLAYAMAZ (beyaz liste dışıdır). Bu
     yüzden rolü değişen nitelikli üyenin niteliği, uzman sınıfı ve belge
     bitişi TEMİZLENİR: eski niteliğe bağlı onay/sağlık yetkisi yeni rolde
     sessizce yaşamaya devam edemez. Yeni nitelik ataması ayrı akışın işidir.
   · Onay yoksa zaten `hedefKorumasi` reddeder; bu fonksiyon ikinci kapıdır
     (fail-closed: onaysız sıfırlama da dönmez). */
export function rolDegisimiSifirlamasi(
  hedef: HedefSatiri | null | undefined,
  istek: UyeGuncellemeIstegi | null | undefined
): { nitelik: null; uzman_sinifi: null; belge_bitis: null } | null {
  if (!hedef || typeof hedef !== 'object' || !istek) { return null; }
  const hedefRol = String(hedef.rol || '');
  const hedefNitelik = hedef.nitelik ? String(hedef.nitelik) : null;
  if (hedefNitelik === null) { return null; }
  if (istek.rol === null || istek.rol === hedefRol) { return null; }
  if (istek.rolDegisimiOnay !== true) { return null; }
  return { nitelik: null, uzman_sinifi: null, belge_bitis: null };
}

/* Hedef satırla karşılaştırıldığında GERÇEKTEN değişen alanlar. İstemci aynı
   değeri gönderdiyse değişiklik sayılmaz (boş liste → `degisiklik_yok`). */
export function etkinDegisiklikler(hedef: HedefSatiri, istek: UyeGuncellemeIstegi): string[] {
  const alanlar: string[] = [];
  if (!hedef || typeof hedef !== 'object' || !istek) { return alanlar; }
  if (istek.adSoyad !== null) { alanlar.push('ad_soyad'); }
  if (istek.rol !== null && istek.rol !== String(hedef.rol || '')) { alanlar.push('rol'); }
  if (istek.uzmanSinifi !== null && istek.uzmanSinifi !== String(hedef.uzman_sinifi || '')) {
    alanlar.push('uzman_sinifi');
  }
  if (istek.aktif !== null && istek.aktif !== (hedef.aktif === true)) { alanlar.push('aktif'); }
  return alanlar;
}


/* ---------- İşyeri kapsamı + atama farkı ---------- */

/* İstenen işyerlerinin TAMAMI hedef OSGB'de ve aktif mi? Tek bir yabancı ya da
   bulunamayan işyeri tüm isteği reddeder (403 / kapsam_disi); kısmi yazma
   yapılmaz. */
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

/* Mevcut atamalarla istenen liste arasındaki fark. SİLME yalnız hedef OSGB'nin
   işyerlerinde yapılır: kullanıcının başka OSGB'deki atama satırlarına
   DOKUNULMAZ (`osgbIsyeriIdleri` süzgeci). */
export function atamaFarki(
  mevcutSatirlar: AtamaSatiri[] | null | undefined,
  istenenIdler: string[] | null | undefined,
  osgbIsyeriIdleri: string[] | null | undefined
): AtamaFarki {
  const bos: AtamaFarki = { eklenecek: [], kaldirilacak: [] };
  if (!Array.isArray(istenenIdler) || !istenenIdler.length) { return bos; }
  const kapsam: Record<string, boolean> = {};
  (Array.isArray(osgbIsyeriIdleri) ? osgbIsyeriIdleri : []).forEach((id) => {
    const k = String(id || '').trim().toLowerCase();
    if (k) { kapsam[k] = true; }
  });
  const mevcut = Array.isArray(mevcutSatirlar) ? mevcutSatirlar : [];
  const mevcutKume: Record<string, boolean> = {};
  mevcut.forEach((satir) => {
    if (!satir || typeof satir !== 'object') { return; }
    const k = String(satir.isyeri_id || '').trim().toLowerCase();
    if (k) { mevcutKume[k] = true; }
  });
  const istenenKume: Record<string, boolean> = {};
  const eklenecek: string[] = [];
  istenenIdler.forEach((id) => {
    const k = String(id || '').trim().toLowerCase();
    if (!k) { return; }
    istenenKume[k] = true;
    if (!mevcutKume[k]) { eklenecek.push(k); }
  });
  const kaldirilacak: string[] = [];
  Object.keys(mevcutKume).forEach((k) => {
    if (!istenenKume[k] && kapsam[k]) { kaldirilacak.push(k); }
  });
  return { eklenecek: eklenecek, kaldirilacak: kaldirilacak };
}

/* ---------- Denetim izi + kullanıcı meta verisi ---------- */

/* `isg_denetim_iz` satırı: modul='ekip', tur='uye_guncelle'. ÖZET HAM PII
   TAŞIMAZ: ad soyad, e-posta, uuid veya token bu satıra girmez; yalnız
   değişen alan ETİKETLERİ ve yeni durum yazılır. */
export function denetimKaydi(
  cagiranId: string,
  degisenAlanlar: string[],
  isyeriDegisti: boolean,
  yeniAktif: boolean
): Record<string, unknown> {
  const parcalar: string[] = Array.isArray(degisenAlanlar) ? degisenAlanlar.slice(0, 8) : [];
  if (isyeriDegisti) { parcalar.push('isyeri'); }
  const ozet = ('Ekip üyesi güncellendi: ' + (parcalar.length ? parcalar.join(', ') : 'degisiklik yok') +
    ' · durum=' + (yeniAktif ? 'aktif' : 'pasif')).slice(0, 500);
  return {
    kullanici_id: cagiranId,
    islem: DENETIM_ISLEM,
    isyeri_id: null,
    ozet: ozet,
    modul: DENETIM_MODUL,
    tur: DENETIM_TUR
  };
}

/* Auth meta verisindeki `gorev` etiketi (rol/nitelikten türetilir). */
export function gorevEtiketi(rol: string, nitelik: string | null): string {
  if (nitelik === 'isgUzmani') { return 'İş güvenliği uzmanı'; }
  if (nitelik === 'isyeriHekimi') { return 'İşyeri hekimi'; }
  if (nitelik === 'dsp') { return 'Diğer sağlık personeli'; }
  if (rol === 'yonetici') { return 'İşyeri yetkilisi'; }
  if (rol === 'osgbMuduru') { return 'OSGB müdürü'; }
  if (rol === 'sistemYoneticisi') { return 'Sistem yöneticisi'; }
  return 'Görüntüleyici';
}

/* Yeni `user_metadata`: MEVCUT anahtarlar korunur (ör. `sifre_degistir`),
   yalnız `ad_soyad` ve `gorev` güncellenir. Parola/oturum alanı eklenmez. */
export function metaVerisiGuncelle(
  mevcut: Record<string, unknown> | null | undefined,
  adSoyad: string,
  rol: string,
  nitelik: string | null
): Record<string, unknown> {
  const kaynak = (mevcut && typeof mevcut === 'object' && !Array.isArray(mevcut)) ? mevcut : {};
  const meta: Record<string, unknown> = {};
  Object.keys(kaynak).forEach((anahtar) => { meta[anahtar] = kaynak[anahtar]; });
  meta.ad_soyad = adSoyad;
  meta.gorev = gorevEtiketi(rol, nitelik);
  return meta;
}


