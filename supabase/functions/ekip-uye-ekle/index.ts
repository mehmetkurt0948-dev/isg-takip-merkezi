/* İSG Takip Merkezi — FAZ-4.1 / FAZ-4.1b · OSGB bazlı ekip yönetimi
   Edge Function: `ekip-uye-ekle`

   NE YAPAR: OSGB Müdürü (veya Sistem Yöneticisi) KENDİ OSGB'si (kendi
   işyerleri) içinde gerçek giriş hesabı olan bir ekip üyesi ekler:
     İşyeri Yetkilisi  → rol 'yonetici',      nitelik null
     İSG Uzmanı        → rol 'yetkili',       nitelik 'isgUzmani'   + uzman_sinifi A|B|C
     İşyeri Hekimi     → rol 'yetkili',       nitelik 'isyeriHekimi' (+ opsiyonel belge_bitis)
     DSP               → rol 'yetkili',       nitelik 'dsp'          (+ opsiyonel belge_bitis)
     Görüntüleyici     → rol 'goruntuleyici', nitelik null

   GÜVENLİK SINIRI (fail-closed):
     · `Authorization: Bearer <jwt>` yoksa/geçersizse 401.
     · Çağıranın `isg_uyelik` satırı `service_role` ile okunur; `aktif`
       olmalı ve rol ∈ {osgbMuduru, sistemYoneticisi} olmalı — değilse 403.
       (Bu yüzden `osgbMuduru` bu fonksiyonu çağırabilir; ancak 02'deki
       `isg_uyelik_yetki_kilit` trigger'ı istemci JWT'siyle üyelik yazmayı
       hâlâ reddeder: yazma yalnız bu sunucu tarafı yoldan geçer.)
     · `osgb_id` ASLA gövdeden güvenilerek alınmaz: osgbMuduru için hedef
       OSGB daima çağıranın kendi `isg_uyelik.osgb_id` değeridir ve gövdedeki
       `osgb_id` okunmaz. sistemYoneticisi için gövdedeki uuid `isg_osgb`
       tablosunda AKTİF olarak doğrulanır.
     · `osgbMuduru` ASLA `sistemYoneticisi` veya `osgbMuduru` oluşturamaz;
       eklenecek rol yalnız yonetici | yetkili | goruntuleyici olabilir.
     · `isyeri_ids` listesinin TAMAMI `isg_isyeri` tablosunda
       `osgb_id = hedef_osgb_id` ve `aktif = true` olarak doğrulanır; tek bir
       yabancı/bulunamayan işyeri tüm isteği 403 ile reddeder.
     · PAROLA ÜRETİLMEZ, YANITTA DÖNMEZ. İki yol vardır (FAZ-4.1b):
         (a) VARSAYILAN — gövdede `gecici_sifre` yok/boş: kullanıcı
             PAROLASIZ oluşturulur (hesap kilitli kalır) ve
             `resetPasswordForEmail` ile TEK KULLANIMLIK şifre-belirleme
             bağlantısı gönderilir. Bağlantı
             `#access_token=…&type=recovery` ile siteye döner; istemci bu
             hash'i zaten işler (`assets/js/giris.js` → "Yeni şifre" formu).
             Karar ve gerekçesi: FAZ-4.1 kapanış raporu §4.
         (b) OPSİYONEL — gövdede `gecici_sifre` (10–72 karakter, boşluksuz):
             kullanıcı bu parolayla `email_confirm: true` olarak oluşturulur,
             E-POSTA GÖNDERİLMEZ (Supabase ücretsiz SMTP saatlik sınırına
             takılmamak için). `user_metadata.sifre_degistir = true` işareti
             konur; istemci ilk girişte "yeni şifre belirleme" ekranını açar
             ve parola güncellendiğinde işareti `false` yapar. Parolayı
             YALNIZ çağıran yönetici bilir: yanıta, denetim izine, loga ve
             hata mesajına ASLA yazılmaz.
     · CORS: joker `*` YOK; yalnız `https://isgtakipmerkezi.com.tr` ve
       `http://localhost[:port]` / `http://127.0.0.1[:port]` (geliştirme).
     · Atomiklik: auth kullanıcısı → `isg_uyelik` → `isg_uyelik_isyeri` →
       (yalnız davet yolunda) şifre-belirleme e-postası → `isg_denetim_iz`.
       Herhangi bir adım düşerse o ana kadar yazılanlar GERİ ALINIR
       (atamalar → üyelik → auth kullanıcısı) ve çağırana sabit, sızıntısız
       Türkçe mesaj dönülür.
       (PostgREST çok adımlı transaction açamaz; geri alma telafi edici
       silmelerle yapılır. Yalnız BU istekte oluşturulan kullanıcı silinir;
       önceden var olan bir hesaba dokunulmaz.)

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
  uyeIstegiDogrula,
  isyeriKapsamiDogrula,
  denetimKaydi,
  kullaniciMetaVerisi,
  EN_FAZLA_GOVDE_BAYT
} from './dogrulama.ts';
import type { UyelikSatiri, IsyeriSatiri } from './dogrulama.ts';

type Istemci = ReturnType<typeof createClient>;

const VARSAYILAN_SITE_URL = 'https://isgtakipmerkezi.com.tr/';

/* Sabit, sızıntısız mesaj tablosu: sunucu hata gövdesi (message/hint/
   details), SQL hatası, token veya e-posta çağırana TAŞINMAZ. */
const MESAJLAR: Record<string, { durum: number; mesaj: string }> = {
  yetki_yok: { durum: 401, mesaj: 'Oturum doğrulanamadı; yeniden giriş yapın.' },
  rol_yok: { durum: 403, mesaj: 'Bu işlem için OSGB müdürü veya sistem yöneticisi yetkisi gerekir.' },
  osgb_yok: { durum: 403, mesaj: 'İşlem yapılacak OSGB belirlenemedi.' },
  kapsam_disi: { durum: 403, mesaj: 'Seçilen işyerlerinden biri bu OSGB kapsamında değil.' },
  rol_secilemez: { durum: 403, mesaj: 'Bu rol bu ekrandan atanamaz.' },
  gecersiz_istek: { durum: 400, mesaj: 'İstek gövdesi geçersiz.' },
  gecersiz_eposta: { durum: 400, mesaj: 'E-posta adresi geçerli değil.' },
  gecersiz_ad: { durum: 400, mesaj: 'Ad soyad 2–120 karakter olmalı.' },
  gecersiz_nitelik: { durum: 400, mesaj: 'Seçilen meslek niteliği bu rol için geçerli değil.' },
  gecersiz_sinif: { durum: 400, mesaj: 'İSG uzmanı için uzman sınıfı (A/B/C) zorunludur.' },
  gecersiz_belge: { durum: 400, mesaj: 'Belge bitiş tarihi yalnız işyeri hekimi/DSP için ve YYYY-AA-GG biçiminde girilebilir.' },
  gecersiz_isyeri: { durum: 400, mesaj: 'En az bir işyeri seçilmeli (en çok 50).' },
  gecersiz_tarih: { durum: 400, mesaj: 'Görevlendirme tarihleri geçerli değil (bitiş, başlangıçtan önce olamaz).' },
  gecersiz_sifre: { durum: 400, mesaj: 'Geçici şifre 10–72 karakter olmalı ve boşluk içermemelidir.' },
  uye_eklenemedi: { durum: 409, mesaj: 'Üye eklenemedi; e-posta adresi sistemde kayıtlı olabilir veya hesap oluşturulamadı.' },
  kayit_yapilamadi: { durum: 502, mesaj: 'Üye kaydı tamamlanamadı; değişiklikler geri alındı.' },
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

/* Bu istekte oluşturulan kayıtları geri alır (atamalar → üyelik → auth
   kullanıcısı). Yalnız BU istekte oluşturulan kullanıcı kimliği verilir:
   önceden var olan bir hesap ASLA silinmez. Geri alma adımları birbirini
   engellemesin diye her biri ayrı yakalanır; hata yalnız sabit kodla
   loglanır (PII/token/e-posta yazılmaz). */
async function geriAl(admin: Istemci, olusturulanKullaniciId: string): Promise<void> {
  if (!olusturulanKullaniciId) { return; }
  try { await admin.from('isg_uyelik_isyeri').delete().eq('user_id', olusturulanKullaniciId); }
  catch (_hata) { console.error('ekip-uye-ekle: geri alma (atama) basarisiz'); }
  try { await admin.from('isg_uyelik').delete().eq('user_id', olusturulanKullaniciId); }
  catch (_hata) { console.error('ekip-uye-ekle: geri alma (uyelik) basarisiz'); }
  try { await admin.auth.admin.deleteUser(olusturulanKullaniciId); }
  catch (_hata) { console.error('ekip-uye-ekle: geri alma (kullanici) basarisiz'); }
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
  const siteUrl = String(Deno.env.get('EKIP_SITE_URL') || VARSAYILAN_SITE_URL).trim();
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

  /* 7) İstek doğrulaması: 02 şemasındaki CHECK kısıtlarıyla birebir. */
  const dogrulama = uyeIstegiDogrula(govde);
  if (!dogrulama.gecerli || !dogrulama.istek) { return hataCevabi(dogrulama.kod, izinliOrigin); }
  const istek = dogrulama.istek;
  /* FAZ-4.1b: yönetici geçici şifre verdiyse `istek`ten AYRI tutulur; yalnız
     aşağıdaki `createUser` çağrısında kullanılır, hiçbir yere yazılmaz. */
  const geciciSifre = dogrulama.geciciSifre;

  /* 8) İşyeri kapsamı: istenen işyerlerinin TAMAMI hedef OSGB'de ve aktif. */
  const isyeriSonucu = await admin
    .from('isg_isyeri')
    .select('id, osgb_id, aktif')
    .in('id', istek.isyeriIds);
  if (isyeriSonucu.error) { return hataCevabi('kayit_yapilamadi', izinliOrigin); }
  const kapsam = isyeriKapsamiDogrula(istek.isyeriIds, isyeriSonucu.data as unknown as IsyeriSatiri[], hedef.osgbId);
  if (!kapsam.tamam) { return hataCevabi(kapsam.kod, izinliOrigin); }

  /* 9) Auth kullanıcısı. İki yol (FAZ-4.1b):
       (a) `gecici_sifre` YOK → kullanıcı PAROLASIZ oluşturulur (hesap kilitli
           kalır), şifresini davet bağlantısıyla kendisi belirler.
       (b) `gecici_sifre` VAR → kullanıcı bu parolayla, e-postası onaylı
           olarak açılır; e-posta GÖNDERİLMEZ. `user_metadata` içine
           `sifre_degistir: true` konur (ilk girişte değiştirme zorunluluğu).
     Parola üretilmez; çağıranın verdiği değer yanıta/loga/izi yazılmaz.
     E-posta zaten kayıtlıysa hata kodu AYRIŞTIRILMAZ; çağırana tek sabit
     mesaj gider (hesap var/yok sızıntısı en aza iner). */
  const kullaniciMetasi = kullaniciMetaVerisi(istek, geciciSifre !== null);
  const olusturma = await admin.auth.admin.createUser(geciciSifre !== null
    ? { email: istek.eposta, password: geciciSifre, email_confirm: true, user_metadata: kullaniciMetasi }
    : { email: istek.eposta, email_confirm: true, user_metadata: kullaniciMetasi }
  ).catch(() => ({ data: null, error: true }));
  const yeniKullanici = olusturma && olusturma.data ? olusturma.data.user : null;
  if ((olusturma && olusturma.error) || !yeniKullanici || !yeniKullanici.id) {
    return hataCevabi('uye_eklenemedi', izinliOrigin);
  }
  const yeniId = yeniKullanici.id;

  /* 10) Üyelik satırı (`isg_uyelik`). service_role oturumunda auth.uid()
      boştur: 02'deki `isg_uyelik_yetki_kilit` trigger'ı bu yolu muaf tutar
      (yetki kararı yukarıda 5–8 adımlarında verilmiştir). */
  /* NOT: PostgREST builder'ı GERÇEK Promise değil thenable'dır; `.catch()`
     metodu YOKTUR (çağrılırsa TypeError → 500). Bu yüzden tüm yazma
     adımlarında hata yakalama standart `try { const sonuc = await ... }`
     / `catch` ile yapılır. Hata nesnesi loglanmaz (message/details PII
     taşıyabilir); yalnız sabit kod loglanır. */
  let uyelikEkleme: { error?: unknown };
  try {
    uyelikEkleme = await admin.from('isg_uyelik').insert({
      user_id: yeniId,
      osgb_id: hedef.osgbId,
      rol: istek.rol,
      nitelik: istek.nitelik,
      uzman_sinifi: istek.uzmanSinifi,
      belge_bitis: istek.belgeBitis,
      aktif: true
    });
  } catch (_hata) {
    console.error('ekip-uye-ekle: uyelik yazimi basarisiz');
    uyelikEkleme = { error: true };
  }
  if (uyelikEkleme.error) {
    await geriAl(admin, yeniId);
    return hataCevabi('kayit_yapilamadi', izinliOrigin);
  }

  /* 11) İşyeri erişimi + görevlendirme satırları (`isg_uyelik_isyeri`).
      K-4: veri erişimi (erisim_izni) ve aktif görevlendirme AYRI
      sütunlardır; ekip eklemede ikisi de açık verilir, tarih aralığı
      opsiyoneldir. */
  const atamalar = istek.isyeriIds.map((isyeriId) => ({
    user_id: yeniId,
    isyeri_id: isyeriId,
    erisim_izni: true,
    aktif_gorevlendirme: true,
    baslangic_tarihi: istek.baslangicTarihi,
    bitis_tarihi: istek.bitisTarihi
  }));
  let atamaEkleme: { error?: unknown };
  try {
    atamaEkleme = await admin.from('isg_uyelik_isyeri').insert(atamalar);
  } catch (_hata) {
    console.error('ekip-uye-ekle: isyeri atamasi yazimi basarisiz');
    atamaEkleme = { error: true };
  }
  if (atamaEkleme.error) {
    await geriAl(admin, yeniId);
    return hataCevabi('kayit_yapilamadi', izinliOrigin);
  }

  /* 12) Davet e-postası: YALNIZ geçici şifre verilmediyse. Parolasız
      oluşturulan hesap, tek kullanımlık şifre-belirleme bağlantısı
      kullanılmadan açılamaz. Bağlantı `#access_token=…&type=recovery` ile
      siteye döner; istemci bu hash'i işleyip "Yeni şifre" formunu açar
      (giris.js). Gönderim başarısızsa kayıt geri alınır: parolasız,
      ulaşılamayan bir hesap bırakılmaz.
      FAZ-4.1b: geçici şifre verildiyse hesap zaten açılabilir durumdadır;
      e-posta HİÇ gönderilmez (Supabase ücretsiz SMTP saatlik sınırı). */
  if (geciciSifre === null) {
    const epostaGonderimi = await admin.auth.resetPasswordForEmail(istek.eposta, {
      redirectTo: siteUrl
    }).catch(() => ({ data: null, error: true }));
    if (epostaGonderimi && epostaGonderimi.error) {
      await geriAl(admin, yeniId);
      return hataCevabi('kayit_yapilamadi', izinliOrigin);
    }
  }

  /* 13) Denetim izi (append-only): modul='ekip', tur='uye_ekle'. Özet ham
      PII (e-posta/ad) ve token/parola taşımaz; geçici şifre kullanıldıysa
      yalnız "geçici şifre" etiketi eklenir. */
  let izEkleme: { error?: unknown };
  try {
    izEkleme = await admin.from('isg_denetim_iz')
      .insert(denetimKaydi(kullanici.id, istek, geciciSifre !== null));
  } catch (_hata) {
    console.error('ekip-uye-ekle: denetim izi yazimi basarisiz');
    izEkleme = { error: true };
  }
  if (izEkleme.error) {
    await geriAl(admin, yeniId);
    return hataCevabi('kayit_yapilamadi', izinliOrigin);
  }

  /* 14) Yanıt: kimlik/token/e-posta/parola DÖNMEZ; yalnız rol özeti ve
      davet e-postasının gönderilip gönderilmediği bilgisi. */
  return cevap({
    tamam: true,
    uye: {
      rol: istek.rol,
      nitelik: istek.nitelik,
      uzman_sinifi: istek.uzmanSinifi,
      belge_bitis: istek.belgeBitis,
      isyeri_sayisi: istek.isyeriIds.length
    },
    davet: geciciSifre === null
  }, 200, izinliOrigin);
}

Deno.serve(isle);


