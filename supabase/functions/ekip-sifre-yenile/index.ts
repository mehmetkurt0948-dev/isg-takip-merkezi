/* İSG Takip Merkezi — FAZ-4.5 · OSGB bazlı ekip yönetimi
   Edge Function: `ekip-sifre-yenile`

   NE YAPAR: OSGB Müdürü (veya Sistem Yöneticisi) KENDİ OSGB'sindeki mevcut bir
   ekip üyesinin parolasını iki yoldan biriyle yeniler:
     · mod = 'sifirlama_epostasi' → hedefe tek kullanımlık şifre-belirleme
       bağlantısı gönderilir (`resetPasswordForEmail`, `redirectTo` =
       EKIP_SITE_URL). Bağlantı `#access_token=…&type=recovery` ile siteye
       döner; istemci bu hash'i zaten işler (assets/js/giris.js).
     · mod = 'gecici_sifre' → yöneticinin verdiği geçici parola (10–72 karakter,
       boşluksuz) hedefe yazılır, `user_metadata.sifre_degistir = true` konur ve
       E-POSTA GÖNDERİLMEZ (Supabase ücretsiz SMTP saatlik sınırı). Hedef ilk
       girişte "yeni şifre belirleme" ekranını görür ve parola güncellenince
       işaret `false` yapılır. Parolayı YALNIZ çağıran yönetici bilir.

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
       görünmez/sıfırlanamaz (OSGB veri izolasyonu).
     · Yönetim rolündeki hedef (osgbMuduru / sistemYoneticisi) → 403
       `hedef_kilitli`; çağıranın kendi kaydı → 403 `kendi_kayit`. Bu uç bir
       yetki yükseltme aracı DEĞİLDİR.
     · Beyaz liste: yalnız `hedef_user_id, osgb_id, mod, gecici_sifre`.
       Bilinmeyen anahtar (`eposta`, `rol`, `nitelik`, `token`…) 400
       `gecersiz_istek`. Mod ↔ alan uyumu zorunludur: e-posta yolunda parola
       gönderilirse istek reddedilir.
     · PAROLA/TOKEN/E-POSTA SIZINTISI YOK: parola yanıta, denetim izine, kullanıcı
       meta verisine ve loga HİÇBİR yolda yazılmaz; yanıt yalnız mod etiketi ve
       durum bayrağı taşır. Hedefin e-postası `resetPasswordForEmail` çağrısı
       dışında hiçbir yerde kullanılmaz ve loglanmaz.
     · CORS: joker `*` YOK; yalnız `https://isgtakipmerkezi.com.tr` ve
       `http://localhost[:port]` / `http://127.0.0.1[:port]` (geliştirme).
     · Atomiklik: geri alınabilir adımlar (kullanıcı meta verisi) hata hâlinde
       GERİ YAZILIR. GERİ ALINAMAYAN adımlar (yazılan parola, gönderilen
       e-posta) geri alınamaz: bu yüzden denetim izi yazımı düşerse çağırana
       sabit, sızıntısız Türkçe hata dönülür ve durum sabit kodla loglanır
       (geçici şifrede hedef ilk girişte parola belirlemek zorundadır).

   ORTAM DEĞİŞKENLERİ (Supabase otomatik sağlar):
     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
   İSTEĞE BAĞLI:
     EKIP_SITE_URL — şifre-belirleme bağlantısının döneceği adres
                     (varsayılan https://isgtakipmerkezi.com.tr/ — Supabase
                     Auth → URL Configuration → Redirect URLs listesinde
                     kayıtlı olmalıdır).
*/

import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  corsBasliklari,
  corsOriginIzinli,
  cagiranKapisi,
  hedefOsgbBelirle,
  sifreIstegiDogrula,
  hedefKorumasi,
  denetimKaydi,
  metaVerisiGuncelle,
  EN_FAZLA_GOVDE_BAYT
} from './dogrulama.ts';
import type { UyelikSatiri, HedefSatiri } from './dogrulama.ts';

type Istemci = ReturnType<typeof createClient>;

const VARSAYILAN_SITE_URL = 'https://isgtakipmerkezi.com.tr/';

/* Sabit, sızıntısız mesaj tablosu: sunucu hata gövdesi (message/hint/details),
   SQL hatası, token, e-posta veya parola çağırana TAŞINMAZ. */
const MESAJLAR: Record<string, { durum: number; mesaj: string }> = {
  yetki_yok: { durum: 401, mesaj: 'Oturum doğrulanamadı; yeniden giriş yapın.' },
  rol_yok: { durum: 403, mesaj: 'Bu işlem için OSGB müdürü veya sistem yöneticisi yetkisi gerekir.' },
  osgb_yok: { durum: 403, mesaj: 'İşlem yapılacak OSGB belirlenemedi.' },
  hedef_kilitli: { durum: 403, mesaj: 'Yönetim rolündeki bir üyenin parolası bu ekrandan yenilenemez.' },
  kendi_kayit: { durum: 403, mesaj: 'Kendi parolanızı bu ekrandan yenileyemezsiniz.' },
  uye_yok: { durum: 404, mesaj: 'Ekip üyesi bu OSGB içinde bulunamadı.' },
  gecersiz_istek: { durum: 400, mesaj: 'İstek gövdesi geçersiz.' },
  gecersiz_hedef: { durum: 400, mesaj: 'Hedef üye seçimi geçersiz.' },
  gecersiz_mod: { durum: 400, mesaj: 'Parola yenileme yöntemi geçersiz.' },
  gecersiz_sifre: { durum: 400, mesaj: 'Geçici şifre 10–72 karakter olmalı ve boşluk içermemelidir.' },
  eposta_gonderilemedi: { durum: 502, mesaj: 'Sıfırlama e-postası gönderilemedi; lütfen sonra yeniden deneyin.' },
  kayit_yapilamadi: { durum: 502, mesaj: 'İşlem tamamlanamadı; lütfen yeniden deneyin.' },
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

/* Kullanıcı meta verisini önceki hâline döndürür (yalnız geri alınabilir adım).
   Hata sabit kodla loglanır; hata nesnesi (message/details) ve kullanıcı verisi
   loga YAZILMAZ. */
async function geriAlMeta(
  admin: Istemci,
  hedefUserId: string,
  metaOnceki: Record<string, unknown>
): Promise<void> {
  const geriYazma = await admin.auth.admin
    .updateUserById(hedefUserId, { user_metadata: metaOnceki })
    .catch(() => ({ data: null, error: true }));
  if (!geriYazma || geriYazma.error) {
    console.error('ekip-sifre-yenile: geri alma (meta verisi) basarisiz');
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
  /* Şifre-belirleme bağlantısının döneceği adres: yalnız https (ya da yerel
     geliştirme için http://localhost) kabul edilir; aksi hâlde varsayılan. */
  const siteUrlHam = String(Deno.env.get('EKIP_SITE_URL') || '').trim();
  const siteUrl = /^https:\/\/[^\s]+$/i.test(siteUrlHam) ? siteUrlHam : VARSAYILAN_SITE_URL;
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

  /* 7) İstek doğrulaması: BEYAZ LİSTE + mod ↔ alan uyumu + şifre kuralları. */
  const dogrulama = sifreIstegiDogrula(govde);
  if (!dogrulama.gecerli || !dogrulama.istek) { return hataCevabi(dogrulama.kod, izinliOrigin); }
  const istek = dogrulama.istek;

  /* 8) Hedef üye: YALNIZ (user_id = hedef_user_id, osgb_id = hedef OSGB).
     Satır yoksa 404: başka OSGB'nin üyesi bu uçtan hiç görünmez. */
  const uyeSonucu = await admin
    .from('isg_uyelik')
    .select('user_id, osgb_id, rol')
    .eq('user_id', istek.hedefUserId)
    .eq('osgb_id', hedef.osgbId)
    .limit(1);
  if (uyeSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
  const hedefSatir = (Array.isArray(uyeSonucu.data) ? uyeSonucu.data : [])[0] as HedefSatiri | undefined;
  if (!hedefSatir) { return hataCevabi('uye_yok', izinliOrigin); }

  /* 9) Hedef koruması: yönetim rolü kilidi + çağıranın kendi kaydı. */
  const koruma = hedefKorumasi(kullanici.id, hedefSatir);
  if (koruma) { return hataCevabi(koruma, izinliOrigin); }

  /* 10) Hedefin auth kaydı: e-posta (YALNIZ sıfırlama e-postası yolunda
     kullanılır) ve mevcut meta veri. E-posta hiçbir yerde loglanmaz, yanıta
     ve denetim izine yazılmaz. */
  const authSonucu = await admin.auth.admin.getUserById(istek.hedefUserId)
    .catch(() => ({ data: null, error: true }));
  if (!authSonucu || authSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
  const authKullanici = authSonucu.data ? authSonucu.data.user : null;
  if (!authKullanici || !authKullanici.id) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
  const hedefEposta = String(authKullanici.email || '').trim();
  const metaHam = authKullanici.user_metadata;
  const metaOnceki: Record<string, unknown> =
    (metaHam && typeof metaHam === 'object' && !Array.isArray(metaHam))
      ? Object.assign({}, metaHam as Record<string, unknown>)
      : {};

  /* 11) Mod yolu. Geri alınabilir adım (meta verisi) önce, geri alınamayan
     adım (e-posta gönderimi / parola yazımı) sonra yapılır. */
  if (istek.mod === 'sifirlama_epostasi') {
    if (!hedefEposta) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
    const gonderim = await admin.auth.resetPasswordForEmail(hedefEposta, { redirectTo: siteUrl })
      .catch(() => ({ data: null, error: true }));
    if (!gonderim || gonderim.error) {
      console.error('ekip-sifre-yenile: sifirlama e-postasi gonderilemedi');
      return hataCevabi('eposta_gonderilemedi', izinliOrigin);
    }
  } else {
    const geciciSifre = dogrulama.geciciSifre;
    if (!geciciSifre) { return hataCevabi('gecersiz_sifre', izinliOrigin); }
    /* (a) Meta veri: mevcut anahtarlar korunur, `sifre_degistir = true` konur.
       Parola DEĞERİ buraya yazılmaz. Düşerse hiçbir şey değişmemiştir. */
    const metaYazma = await admin.auth.admin
      .updateUserById(istek.hedefUserId, { user_metadata: metaVerisiGuncelle(metaOnceki) })
      .catch(() => ({ data: null, error: true }));
    if (!metaYazma || metaYazma.error) {
      console.error('ekip-sifre-yenile: meta verisi yazilamadi');
      return hataCevabi('kayit_yapilamadi', izinliOrigin);
    }
    /* (b) Geçici parola. Düşerse meta verisi geri alınır. */
    const parolaYazma = await admin.auth.admin
      .updateUserById(istek.hedefUserId, { password: geciciSifre })
      .catch(() => ({ data: null, error: true }));
    if (!parolaYazma || parolaYazma.error) {
      console.error('ekip-sifre-yenile: gecici sifre yazilamadi');
      await geriAlMeta(admin, istek.hedefUserId, metaOnceki);
      return hataCevabi('kayit_yapilamadi', izinliOrigin);
    }
  }

  /* 12) Denetim izi: modul='ekip', tur='uye_sifre_yenile'. Özet yalnız mod
     etiketi taşır; parola/e-posta/uuid yazılmaz. Yazılamazsa çağırana sabit
     hata dönülür (gönderilen e-posta ve yazılan geçici parola geri alınamaz;
     geçici parolada hedef ilk girişte yeni parola belirlemek zorundadır). */
  let izEkleme: { error?: unknown };
  try {
    izEkleme = await admin.from('isg_denetim_iz').insert(denetimKaydi(kullanici.id, istek.mod));
  } catch (_hata) {
    console.error('ekip-sifre-yenile: denetim izi yazimi basarisiz');
    izEkleme = { error: true };
  }
  if (izEkleme.error) {
    if (istek.mod === 'gecici_sifre') {
      /* Meta verisi geri alınabilir; parola geri alınamaz (eski parola
         bilinmez). Hedef ilk girişte yeni parola belirlemek zorundadır. */
      await geriAlMeta(admin, istek.hedefUserId, metaOnceki);
    }
    return hataCevabi('kayit_yapilamadi', izinliOrigin);
  }

  /* 13) Yanıt: YALNIZ mod etiketi + durum bayrağı. Parola, e-posta, token ve
     kullanıcı kimliği yanıtta YOKTUR. */
  if (istek.mod === 'gecici_sifre') {
    return cevap({ tamam: true, mod: 'gecici_sifre', sifre_degistir_zorunlu: true }, 200, izinliOrigin);
  }
  return cevap({ tamam: true, mod: 'sifirlama_epostasi', eposta_gonderildi: true }, 200, izinliOrigin);
}

Deno.serve(isle);
