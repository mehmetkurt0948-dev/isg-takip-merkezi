/* İSG Takip Merkezi — FAZ-4.4 · OSGB bazlı ekip yönetimi
   Edge Function: `ekip-uye-guncelle`

   NE YAPAR: OSGB Müdürü (veya Sistem Yöneticisi) KENDİ OSGB'sindeki mevcut bir
   ekip üyesini günceller:
     · ad soyad (auth `user_metadata.ad_soyad`),
     · rol (yalnız yonetici | yetkili | goruntuleyici),
     · İSG uzmanı için uzman sınıfı (A|B|C),
     · aktif / pasif,
     · erişim verilen işyerleri listesi (`isg_uyelik_isyeri`).

   GÜVENLİK SINIRI (fail-closed):
     · `Authorization: Bearer <jwt>` yoksa/geçersizse 401.
     · Çağıranın `isg_uyelik` satırı `service_role` ile okunur; `aktif` olmalı
       ve rol ∈ {osgbMuduru, sistemYoneticisi} olmalı — değilse 403.
     · `osgb_id` ASLA gövdeden güvenilerek alınmaz: osgbMuduru için hedef
       OSGB daima çağıranın kendi `isg_uyelik.osgb_id` değeridir (gövdedeki
       `osgb_id` okunmaz); sistemYoneticisi için gövdedeki uuid `isg_osgb`
       içinde AKTİF olarak doğrulanır.
     · Hedef üye `(user_id = hedef_user_id, osgb_id = hedef OSGB)` ile bulunur.
       Satır yoksa 404 `uye_yok`: BAŞKA OSGB'nin üyesi bu uçtan hiç
       görünmez/değiştirilemez (OSGB veri izolasyonu).
     · `osgbMuduru` ASLA `sistemYoneticisi` veya `osgbMuduru` rolü atayamaz;
       yönetim rolündeki satırlara dokunamaz (`hedef_kilitli`). İKİ KARAR:
         (a) `user_id` YALNIZ yanıt gövdesinde değil, istemcinin belleğinde de
             tutulur; `#ekip` düzenleme düğmeleri ham tablo okumasına geri
             düşülen modda (`UI.pilotEkipGeriDusus`) GİZLENİR — çünkü o modda
             `user_id` yoktur ve satır güncelleme anahtarı üretilemez.
         (b) `osgbMuduru` KENDİ kaydında YALNIZ `isyeri_idleri` alanını
             değiştirebilir (ad/rol/sınıf/aktif → `kendi_kayit`).
       Meslek niteliği taşıyan (nitelik ≠ null) üyenin rolü SESSİZCE DEĞİŞMEZ:
       çağıran `rol_degisimi_onay: true` göndermek zorundadır; göndermezse
       istek `rol_degisimi_onay_gerekli` (409) ile reddedilir ve hiçbir şey
       yazılmaz. Onay verildiğinde nitelik türevi alanlar (nitelik,
       uzman_sinifi, belge_bitis) KONTROLLÜ OLARAK SIFIRLANIR: bu uç
       nitelik/belge TANIMLAYAMAZ, eski niteliğe bağlı onay/sağlık yetkisi
       yeni rolde sessizce yaşamaya devam edemez. Sıfırlama denetim izine
       `nitelik` etiketiyle yazılır ve auth `gorev` etiketi yeni role göre
       tazelenir.
     · `isyeri_idleri` listesinin TAMAMI `isg_isyeri` içinde `osgb_id = hedef`
       ve `aktif = true` olmalıdır; tek bir yabancı/bulunamayan işyeri tüm
       isteği 403 (`kapsam_disi`) ile reddeder — KISMİ YAZMA YOKTUR.
     · PAROLA/E-POSTA BU UCUN KONUSU DEĞİLDİR: gövdeye `eposta`, `gecici_sifre`
       veya `nitelik` eklenirse beyaz liste reddeder (400 `gecersiz_istek`).
       Parola yanıta, denetim izine ve loga hiçbir yolda yazılmaz.
     · CORS: joker `*` YOK; yalnız `https://isgtakipmerkezi.com.tr` ve
       `http://localhost[:port]` / `http://127.0.0.1[:port]` (geliştirme).
     · Atomiklik: auth meta verisi → `isg_uyelik` → `isg_uyelik_isyeri`
       (silme/ekleme) → `isg_denetim_iz`. Herhangi bir adım düşerse o ana kadar
       yazılanlar GERİ ALINIR (meta → üyelik → atamalar) ve çağırana sabit,
       sızıntısız Türkçe mesaj dönülür.
       (PostgREST çok adımlı transaction açamaz; geri alma telafi edici
       yazmalarla yapılır. Silinen atama satırları tam kopya olarak tutulup
       geri eklenir; eklenenler silinir.)

   ORTAM DEĞİŞKENLERİ (Supabase otomatik sağlar):
     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
   Ek secret GEREKMEZ (`ekip-uye-ekle`'deki `EKIP_SITE_URL` burada kullanılmaz;
   bu uç e-posta göndermez).
*/

import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  corsBasliklari,
  corsOriginIzinli,
  cagiranKapisi,
  hedefOsgbBelirle,
  uyeGuncellemeDogrula,
  hedefKorumasi,
  rolDegisimiSifirlamasi,
  etkinDegisiklikler,
  isyeriKapsamiDogrula,
  atamaFarki,
  denetimKaydi,
  metaVerisiGuncelle,
  EN_FAZLA_GOVDE_BAYT
} from './dogrulama.ts';
import type { UyelikSatiri, IsyeriSatiri, HedefSatiri, AtamaSatiri } from './dogrulama.ts';

type Istemci = ReturnType<typeof createClient>;

/* Sabit, sızıntısız mesaj tablosu: sunucu hata gövdesi (message/hint/details),
   SQL hatası, token veya uuid çağırana TAŞINMAZ. */
const MESAJLAR: Record<string, { durum: number; mesaj: string }> = {
  yetki_yok: { durum: 401, mesaj: 'Oturum doğrulanamadı; yeniden giriş yapın.' },
  rol_yok: { durum: 403, mesaj: 'Bu işlem için OSGB müdürü veya sistem yöneticisi yetkisi gerekir.' },
  osgb_yok: { durum: 403, mesaj: 'İşlem yapılacak OSGB belirlenemedi.' },
  kapsam_disi: { durum: 403, mesaj: 'Seçilen işyerlerinden biri bu OSGB kapsamında değil.' },
  rol_secilemez: { durum: 403, mesaj: 'Bu rol bu ekrandan atanamaz.' },
  hedef_kilitli: { durum: 403, mesaj: 'Yönetim rolündeki bir üyenin kaydı bu ekrandan değiştirilemez.' },
  kendi_kayit: { durum: 403, mesaj: 'Kendi kaydınızı bu ekrandan değiştiremezsiniz.' },
  rol_degisimi_onay_gerekli: { durum: 409, mesaj: 'Meslek niteliği taşıyan üyenin rolü ancak açık onayla değiştirilir. Değişikliği onaylayıp yeniden deneyin.' },
  uye_yok: { durum: 404, mesaj: 'Ekip üyesi bu OSGB içinde bulunamadı.' },
  gecersiz_istek: { durum: 400, mesaj: 'İstek gövdesi geçersiz.' },
  gecersiz_ad: { durum: 400, mesaj: 'Ad soyad 2–120 karakter olmalı.' },
  gecersiz_sinif: { durum: 400, mesaj: 'Uzman sınıfı (A/B/C) bu üye için uygulanamaz.' },
  gecersiz_isyeri: { durum: 400, mesaj: 'En az bir işyeri seçilmeli (en çok 50).' },
  degisiklik_yok: { durum: 400, mesaj: 'Değiştirilecek bir alan gönderilmedi.' },
  kayit_yapilamadi: { durum: 502, mesaj: 'Üye güncellenemedi; değişiklikler geri alındı.' },
  yontem_yok: { durum: 405, mesaj: 'Yalnız POST desteklenir.' },
  yapilandirma_yok: { durum: 500, mesaj: 'Sunucu yapılandırması eksik.' }
};

const ORTAK_BASLIKLAR: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function cevap(govde: Record<string, unknown>, durum: number, origin: string | null): Response {
  return new Response(JSON.stringify(govde), {
    status: durum,
    headers: Object.assign({}, ORTAK_BASLIKLAR, corsBasliklari(origin))
  });
}

/* Sabit kodlu hata yanıtı: yalnız `kod` ve sabit Türkçe mesaj. */
function hataCevabi(kod: string, origin: string | null): Response {
  const kayit = MESAJLAR[kod] || MESAJLAR.kayit_yapilamadi;
  return cevap({ tamam: false, kod: kod, mesaj: kayit.mesaj }, kayit.durum, origin);
}

/* Geri alma için tutulan önceki durum. `metaOnceki` null ise auth meta verisi
   hiç yazılmamıştır; `uyelikOnceki` null ise `isg_uyelik` satırı hiç
   değiştirilmemiştir. */
interface GeriAlimDurumu {
  metaOnceki: Record<string, unknown> | null;
  uyelikOnceki: {
    rol: string;
    nitelik: string | null;
    uzman_sinifi: string | null;
    belge_bitis: string | null;
    aktif: boolean;
  } | null;
  silinenAtamalar: Array<Record<string, unknown>>;
  eklenenAtamaIdleri: string[];
}


/* Bu istekte yazılanları TERS sırayla geri alır: eklenen atamalar → silinen
   atamalar → `isg_uyelik` → auth meta verisi. Her adım ayrı yakalanır (biri
   düşse de diğerleri denenir); hata yalnız sabit kodla loglanır — hata nesnesi
   (message/details) ve kullanıcı verisi loga YAZILMAZ. */
async function geriAl(
  admin: Istemci,
  hedefUserId: string,
  osgbId: string,
  durum: GeriAlimDurumu
): Promise<void> {
  if (durum.eklenenAtamaIdleri.length) {
    try {
      await admin.from('isg_uyelik_isyeri').delete()
        .eq('user_id', hedefUserId).in('isyeri_id', durum.eklenenAtamaIdleri);
    } catch (_hata) { console.error('ekip-uye-guncelle: geri alma (eklenen atama) basarisiz'); }
  }
  if (durum.silinenAtamalar.length) {
    try { await admin.from('isg_uyelik_isyeri').insert(durum.silinenAtamalar); }
    catch (_hata) { console.error('ekip-uye-guncelle: geri alma (silinen atama) basarisiz'); }
  }
  if (durum.uyelikOnceki) {
    const onceki = durum.uyelikOnceki;
    try {
      await admin.from('isg_uyelik')
        .update({
          rol: onceki.rol, nitelik: onceki.nitelik, uzman_sinifi: onceki.uzman_sinifi,
          belge_bitis: onceki.belge_bitis, aktif: onceki.aktif
        })
        .eq('user_id', hedefUserId).eq('osgb_id', osgbId);
    } catch (_hata) { console.error('ekip-uye-guncelle: geri alma (uyelik) basarisiz'); }
  }
  if (durum.metaOnceki) {
    const geriYazma = await admin.auth.admin
      .updateUserById(hedefUserId, { user_metadata: durum.metaOnceki })
      .catch(() => ({ data: null, error: true }));
    if (!geriYazma || geriYazma.error) {
      console.error('ekip-uye-guncelle: geri alma (meta verisi) basarisiz');
    }
  }
}


async function isle(req: Request): Promise<Response> {
  const originBaslik = req.headers.get('origin');
  const izinliOrigin = originBaslik && corsOriginIzinli(originBaslik) ? originBaslik : null;

  /* 1) Origin kapısı: tarayıcıdan gelen ve izinli listede OLMAYAN origin
     reddedilir ve CORS başlığı da verilmez. Origin taşımayan çağrı
     (sunucu-sunucu / panel testi) CORS'a tabi değildir; kimlik kapısı
     aşağıda her durumda uygulanır. */
  if (originBaslik && !izinliOrigin) {
    return new Response(JSON.stringify({ tamam: false, kod: 'origin_yok' }),
      { status: 403, headers: ORTAK_BASLIKLAR });
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: Object.assign({ Vary: 'Origin' }, corsBasliklari(originBaslik))
    });
  }
  if (req.method !== 'POST') { return hataCevabi('yontem_yok', izinliOrigin); }

  /* 2) Yapılandırma: eksikse hiçbir şey yapılmaz (fail-closed). */
  const url = String(Deno.env.get('SUPABASE_URL') || '').trim();
  const servisAnahtari = String(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!url || !servisAnahtari) { return hataCevabi('yapilandirma_yok', izinliOrigin); }
  const admin = createClient(url, servisAnahtari, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  /* 3) JWT: `Authorization: Bearer <jwt>`. Token yalnız `auth.getUser`
     doğrulamasında kullanılır; saklanmaz ve loglanmaz. */
  const yetkiBasligi = String(req.headers.get('authorization') || '');
  const jwt = /^Bearer\s+/i.test(yetkiBasligi) ? yetkiBasligi.replace(/^Bearer\s+/i, '').trim() : '';
  if (!jwt || jwt.length < 20) { return hataCevabi('yetki_yok', izinliOrigin); }
  const dogrulanan = await admin.auth.getUser(jwt).catch(() => ({ data: null, error: true }));
  const kullanici = dogrulanan && dogrulanan.data ? dogrulanan.data.user : null;
  if (!kullanici || !kullanici.id) { return hataCevabi('yetki_yok', izinliOrigin); }

  /* 4) Gövde: boyut sınırı + JSON nesnesi. */
  const ham = await req.text();
  if (ham.length > EN_FAZLA_GOVDE_BAYT) { return hataCevabi('gecersiz_istek', izinliOrigin); }
  let govde: unknown = null;
  try { govde = ham ? JSON.parse(ham) : null; } catch (_hata) { govde = null; }
  if (!govde || typeof govde !== 'object' || Array.isArray(govde)) {
    return hataCevabi('gecersiz_istek', izinliOrigin);
  }
  const istekGovdesi = govde as Record<string, unknown>;

  /* 5) Çağıran üyelik kapısı: aktif üyelik + rol allowlist (403). */
  const uyelikSonucu = await admin
    .from('isg_uyelik')
    .select('user_id, osgb_id, rol, aktif')
    .eq('user_id', kullanici.id)
    .eq('aktif', true)
    .limit(5);
  if (uyelikSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
  const kapi = cagiranKapisi(uyelikSonucu.data as unknown as UyelikSatiri[], kullanici.id);
  if (!kapi.izinli) { return hataCevabi(kapi.kod, izinliOrigin); }

  /* 6) Hedef OSGB: osgbMuduru → KENDİ OSGB'si (gövdedeki osgb_id okunmaz);
     sistemYoneticisi → gövdedeki uuid, `isg_osgb` içinde AKTİF olmalı. */
  const hedef = hedefOsgbBelirle(kapi.rol, kapi.osgbId, istekGovdesi.osgb_id);
  if (hedef.kod) { return hataCevabi(hedef.kod, izinliOrigin); }
  const osgbSonucu = await admin.from('isg_osgb').select('id, aktif').eq('id', hedef.osgbId).limit(1);
  if (osgbSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
  const osgbSatiri = (Array.isArray(osgbSonucu.data) ? osgbSonucu.data : [])[0];
  if (!osgbSatiri || osgbSatiri.aktif !== true) { return hataCevabi('osgb_yok', izinliOrigin); }

  /* 7) İstek doğrulaması: BEYAZ LİSTE + alan kuralları. */
  const dogrulama = uyeGuncellemeDogrula(govde);
  if (!dogrulama.gecerli || !dogrulama.istek) { return hataCevabi(dogrulama.kod, izinliOrigin); }
  const istek = dogrulama.istek;


  /* 8) Hedef üye: YALNIZ (user_id = hedef_user_id, osgb_id = hedef OSGB).
     Satır yoksa 404: başka OSGB'nin üyesi bu uçtan hiç görünmez. */
  const uyeSonucu = await admin
    .from('isg_uyelik')
    .select('user_id, osgb_id, rol, nitelik, uzman_sinifi, belge_bitis, aktif')
    .eq('user_id', istek.hedefUserId)
    .eq('osgb_id', hedef.osgbId)
    .limit(1);
  if (uyeSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
  const hedefSatir = (Array.isArray(uyeSonucu.data) ? uyeSonucu.data : [])[0] as HedefSatiri | undefined;
  if (!hedefSatir) { return hataCevabi('uye_yok', izinliOrigin); }

  /* 9) Hedef koruması: yönetim rolü kilidi, kendi kaydı, nitelikli üyenin
     rolü, uzman sınıfı uyumu. */
  const koruma = hedefKorumasi(kullanici.id, kapi.rol, hedefSatir, istek);
  if (koruma) { return hataCevabi(koruma, izinliOrigin); }

  /* 10) Gerçekten değişen alanlar. Hiçbir şey değişmiyorsa yazma yapılmaz. */
  const degisenAlanlar = etkinDegisiklikler(hedefSatir, istek);
  const adDegisiyor = degisenAlanlar.indexOf('ad_soyad') >= 0;
  const rolDegisiyor = degisenAlanlar.indexOf('rol') >= 0;
  const sinifDegisiyor = degisenAlanlar.indexOf('uzman_sinifi') >= 0;
  const aktifDegisiyor = degisenAlanlar.indexOf('aktif') >= 0;
  /* B3 / A-03: onaylı rol değişiminde nitelik türevi alanlar sıfırlanır.
     Sıfırlama denetim izinde ve yanıtta `nitelik` etiketiyle görünür. */
  const rolSifirlamasi = rolDegisimiSifirlamasi(hedefSatir, istek);
  if (rolSifirlamasi) { degisenAlanlar.push('nitelik'); }

  /* 11) İşyeri kapsamı + atama farkı. Kapsam dışı TEK işyeri tüm isteği
      reddeder; kısmi yazma yapılmaz. */
  let mevcutAtamalar: AtamaSatiri[] = [];
  let fark: { eklenecek: string[]; kaldirilacak: string[] } = { eklenecek: [], kaldirilacak: [] };
  if (istek.isyeriIds !== null) {
    const isyeriSonucu = await admin
      .from('isg_isyeri')
      .select('id, osgb_id, aktif')
      .eq('osgb_id', hedef.osgbId)
      .limit(1000);
    if (isyeriSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
    const isyeriSatirlari = (Array.isArray(isyeriSonucu.data)
      ? isyeriSonucu.data : []) as unknown as IsyeriSatiri[];
    const kapsam = isyeriKapsamiDogrula(istek.isyeriIds, isyeriSatirlari, hedef.osgbId);
    if (!kapsam.tamam) { return hataCevabi(kapsam.kod, izinliOrigin); }
    const osgbIsyeriIdleri = isyeriSatirlari
      .map((satir) => String(satir.id || '').trim().toLowerCase())
      .filter((kimlik) => !!kimlik);
    const atamaSonucu = await admin
      .from('isg_uyelik_isyeri')
      .select('user_id, isyeri_id, erisim_izni, aktif_gorevlendirme, baslangic_tarihi, bitis_tarihi')
      .eq('user_id', istek.hedefUserId)
      .limit(2000);
    if (atamaSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
    mevcutAtamalar = (Array.isArray(atamaSonucu.data)
      ? atamaSonucu.data : []) as unknown as AtamaSatiri[];
    fark = atamaFarki(mevcutAtamalar, istek.isyeriIds, osgbIsyeriIdleri);
  }
  const isyeriDegisecek = fark.eklenecek.length > 0 || fark.kaldirilacak.length > 0;
  if (!degisenAlanlar.length && !isyeriDegisecek) {
    return hataCevabi('degisiklik_yok', izinliOrigin);
  }


  /* Yeni değerler (gönderilmeyen alan → mevcut değer korunur). */
  const eskiRol = String(hedefSatir.rol || '');
  const eskiSinif = hedefSatir.uzman_sinifi ? String(hedefSatir.uzman_sinifi) : null;
  const eskiAktif = hedefSatir.aktif === true;
  const hedefNitelik = hedefSatir.nitelik ? String(hedefSatir.nitelik) : null;
  const yeniRol = istek.rol !== null ? istek.rol : eskiRol;
  const yeniSinif = istek.uzmanSinifi !== null ? istek.uzmanSinifi : eskiSinif;
  const yeniAktif = istek.aktif !== null ? istek.aktif : eskiAktif;

  const geriAlim: GeriAlimDurumu = {
    metaOnceki: null,
    uyelikOnceki: null,
    silinenAtamalar: [],
    eklenenAtamaIdleri: []
  };

  /* NOT: PostgREST builder'ı GERÇEK Promise değil thenable'dır; `.catch()`
     metodu YOKTUR. Yazma adımlarında hata yakalama standart
     `try { const sonuc = await ... } catch` ile yapılır ve hata nesnesi
     loglanmaz (message/details PII taşıyabilir). */

  /* 12) Auth meta verisi (ad soyad + görev etiketi). Mevcut anahtarlar korunur;
      parola alanı hiç yazılmaz. Onaylı rol değişiminde nitelik sıfırlandığı
      için `gorev` etiketi de tazelenir (ad gönderilmediyse mevcut ad korunur). */
  if (adDegisiyor || rolSifirlamasi) {
    const authSonucu = await admin.auth.admin.getUserById(istek.hedefUserId)
      .catch(() => ({ data: null, error: true }));
    const authKullanici = authSonucu && authSonucu.data ? authSonucu.data.user : null;
    if ((authSonucu && authSonucu.error) || !authKullanici) {
      return hataCevabi('kayit_yapilamadi', izinliOrigin);
    }
    const mevcutMeta = (authKullanici.user_metadata && typeof authKullanici.user_metadata === 'object'
      && !Array.isArray(authKullanici.user_metadata))
      ? authKullanici.user_metadata as Record<string, unknown> : {};
    const yeniAdSoyad = istek.adSoyad !== null
      ? String(istek.adSoyad) : String(mevcutMeta.ad_soyad || '');
    /* Ad bilinmiyor ve ad DEĞİŞMİYORSA meta hiç yazılmaz: boş `ad_soyad`
       yazmak mevcut etiketi bozardı. Ad değişiyorsa doğrulama zaten en az
       2 karakter garantiler. */
    if (yeniAdSoyad) {
      geriAlim.metaOnceki = mevcutMeta;
      /* Sıfırlama varsa nitelik yeni rolde YOKTUR: görev etiketi de niteliksiz
         hesaplanır (eski "İşyeri hekimi" etiketi yeni rolde kalmaz). */
      const etiketNitelik = rolSifirlamasi ? null : hedefNitelik;
      const yeniMeta = metaVerisiGuncelle(mevcutMeta, yeniAdSoyad, yeniRol, etiketNitelik);
      const metaYazimi = await admin.auth.admin
        .updateUserById(istek.hedefUserId, { user_metadata: yeniMeta })
        .catch(() => ({ data: null, error: true }));
      if (!metaYazimi || metaYazimi.error) {
        await geriAl(admin, istek.hedefUserId, hedef.osgbId, geriAlim);
        return hataCevabi('kayit_yapilamadi', izinliOrigin);
      }
    }
  }

  /* 13) Üyelik satırı (`isg_uyelik`): rol / uzman sınıfı / aktif. service_role
      oturumunda auth.uid() boştur: 02'deki `isg_uyelik_yetki_kilit` trigger'ı
      bu yolu muaf tutar (yetki kararı 5–11 adımlarında verilmiştir). */
  if (rolDegisiyor || sinifDegisiyor || aktifDegisiyor || rolSifirlamasi) {
    const yama: Record<string, unknown> = {};
    if (rolDegisiyor) { yama.rol = yeniRol; }
    if (sinifDegisiyor) { yama.uzman_sinifi = yeniSinif; }
    if (aktifDegisiyor) { yama.aktif = yeniAktif; }
    /* B3 / A-03: onaylı rol değişiminde nitelik türevi alanlar sıfırlanır
       (temizleme yaması en sonda: yukarıdaki sınıf yamasını da ezer). */
    if (rolSifirlamasi) {
      yama.nitelik = rolSifirlamasi.nitelik;
      yama.uzman_sinifi = rolSifirlamasi.uzman_sinifi;
      yama.belge_bitis = rolSifirlamasi.belge_bitis;
    }
    geriAlim.uyelikOnceki = {
      rol: eskiRol,
      nitelik: hedefNitelik,
      uzman_sinifi: eskiSinif,
      belge_bitis: hedefSatir.belge_bitis ? String(hedefSatir.belge_bitis) : null,
      aktif: eskiAktif
    };
    let uyelikGuncelleme: { error?: unknown };
    try {
      uyelikGuncelleme = await admin.from('isg_uyelik').update(yama)
        .eq('user_id', istek.hedefUserId).eq('osgb_id', hedef.osgbId);
    } catch (_hata) {
      console.error('ekip-uye-guncelle: uyelik guncellemesi basarisiz');
      uyelikGuncelleme = { error: true };
    }
    if (uyelikGuncelleme.error) {
      await geriAl(admin, istek.hedefUserId, hedef.osgbId, geriAlim);
      return hataCevabi('kayit_yapilamadi', izinliOrigin);
    }
  }


  /* 14) İşyeri atamaları: önce silme (kapsam İÇİNDEKİ farklar), sonra ekleme.
      Silinen satırların TAM kopyası geri alma için tutulur; eklenen kimlikler
      yazma denenmeden önce kaydedilir (kısmi ekleme olsa da geri alınır). */
  if (fark.kaldirilacak.length) {
    geriAlim.silinenAtamalar = mevcutAtamalar
      .filter((satir) => fark.kaldirilacak.indexOf(String(satir.isyeri_id || '').trim().toLowerCase()) >= 0)
      .map((satir) => ({
        user_id: satir.user_id,
        isyeri_id: satir.isyeri_id,
        erisim_izni: satir.erisim_izni,
        aktif_gorevlendirme: satir.aktif_gorevlendirme,
        baslangic_tarihi: satir.baslangic_tarihi,
        bitis_tarihi: satir.bitis_tarihi
      }));
    let atamaSilme: { error?: unknown };
    try {
      atamaSilme = await admin.from('isg_uyelik_isyeri').delete()
        .eq('user_id', istek.hedefUserId)
        .in('isyeri_id', fark.kaldirilacak);
    } catch (_hata) {
      console.error('ekip-uye-guncelle: atama silme basarisiz');
      atamaSilme = { error: true };
    }
    if (atamaSilme.error) {
      await geriAl(admin, istek.hedefUserId, hedef.osgbId, geriAlim);
      return hataCevabi('kayit_yapilamadi', izinliOrigin);
    }
  }
  if (fark.eklenecek.length) {
    geriAlim.eklenenAtamaIdleri = fark.eklenecek.slice();
    const yeniAtamalar = fark.eklenecek.map((isyeriId) => ({
      user_id: istek.hedefUserId,
      isyeri_id: isyeriId,
      erisim_izni: true,
      aktif_gorevlendirme: true
    }));
    let atamaEkleme: { error?: unknown };
    try {
      atamaEkleme = await admin.from('isg_uyelik_isyeri').insert(yeniAtamalar);
    } catch (_hata) {
      console.error('ekip-uye-guncelle: atama ekleme basarisiz');
      atamaEkleme = { error: true };
    }
    if (atamaEkleme.error) {
      await geriAl(admin, istek.hedefUserId, hedef.osgbId, geriAlim);
      return hataCevabi('kayit_yapilamadi', izinliOrigin);
    }
  }

  /* 15) Denetim izi (append-only): modul='ekip', tur='uye_guncelle'. Özet ham
      PII (ad soyad / e-posta / uuid) taşımaz; yalnız değişen alan etiketleri
      ve yeni durum yazılır. */
  let izEkleme: { error?: unknown };
  try {
    izEkleme = await admin.from('isg_denetim_iz')
      .insert(denetimKaydi(kullanici.id, degisenAlanlar, isyeriDegisecek, yeniAktif));
  } catch (_hata) {
    console.error('ekip-uye-guncelle: denetim izi yazimi basarisiz');
    izEkleme = { error: true };
  }
  if (izEkleme.error) {
    await geriAl(admin, istek.hedefUserId, hedef.osgbId, geriAlim);
    return hataCevabi('kayit_yapilamadi', izinliOrigin);
  }

  /* 16) Yanıt: user_id ve e-posta/token DÖNMEZ; yalnız yeni özet. */
  return cevap({
    tamam: true,
    uye: {
      rol: yeniRol,
      uzman_sinifi: yeniSinif,
      aktif: yeniAktif,
      isyeri_sayisi: istek.isyeriIds !== null ? istek.isyeriIds.length : null
    },
    degisen: degisenAlanlar.concat(isyeriDegisecek ? ['isyeri'] : [])
  }, 200, izinliOrigin);
}

Deno.serve(isle);

