/* İSG Takip Merkezi — FAZ-4.3 · OSGB bazlı ekip yönetimi
   Edge Function: `ekip-uye-listele`

   NE YAPAR: OSGB Müdürü (veya Sistem Yöneticisi) kendi OSGB'sinin ekip
   listesini okur: ad soyad, e-posta, aktif/pasif durum, rol/nitelik/sınıf,
   belge bitişi, erişim verilen işyeri SAYISI + ADLARI, etkin görevlendirme
   sayısı ve ilk/son giriş tarihleri.

   GÜVENLİK SINIRI (fail-closed):
     · `Authorization: Bearer <jwt>` yoksa/geçersizse 401.
     · Çağıranın `isg_uyelik` satırı `service_role` ile okunur; `aktif`
       olmalı ve rol ∈ {osgbMuduru, sistemYoneticisi} olmalı — değilse 403.
     · `osgb_id` ASLA gövdeden güvenilerek alınmaz: osgbMuduru için hedef
       OSGB daima çağıranın kendi `isg_uyelik.osgb_id` değeridir ve gövdedeki
       `osgb_id` okunmaz. sistemYoneticisi için gövdedeki uuid `isg_osgb`
       tablosunda AKTİF olarak doğrulanır.
     · Liste YALNIZ hedef OSGB'nin üyelerini içerir: `isg_uyelik` sorgusu
       `osgb_id = hedef` süzgeciyle, `isg_isyeri` sorgusu `osgb_id = hedef`
       + `aktif = true` süzgeciyle okunur; `isg_uyelik_isyeri` yalnız hedef
       üyelerin `user_id` listesiyle okunur. Saf katman (`dogrulama.ts`)
       aynı süzgeçleri ikinci kez uygular.
     · `auth.users` üzerinden YALNIZ beyaz listeli alanlar çözülür: `email`,
       `user_metadata.ad_soyad`, `created_at` (ilk giriş), `last_sign_in_at`
       (son giriş). Parola özeti, token, oturum, `identities` veya başka bir
       auth alanı yanıta HİÇ GİRMEZ.
     · `user_id` yanıtta döner: yalnız Faz 4 güncelleme akışının anahtarıdır;
       istemci onu DOM'a ve `localStorage`'a yazmaz.
     · CORS: joker `*` YOK; yalnız `https://isgtakipmerkezi.com.tr` ve
       `http://localhost[:port]` / `http://127.0.0.1[:port]` (geliştirme).
     · Yanıt önbelleğe alınmaz (`Cache-Control: no-store`).
     · Denetim izi (`isg_denetim_iz`: modul='ekip', tur='uye_listele') PII
       taşımaz; yalnız üye sayısı yazılır. İz yazılamazsa liste DÖNMEZ
       (fail-closed).

   ORTAM DEĞİŞKENLERİ (Supabase otomatik sağlar):
     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
*/

import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  corsBasliklari,
  corsOriginIzinli,
  cagiranKapisi,
  hedefOsgbBelirle,
  uyeleriBirlestir,
  denetimKaydi,
  bugunTarihi,
  EN_FAZLA_GOVDE_BAYT,
  EN_FAZLA_UYE,
  EN_FAZLA_ATAMA,
  EN_FAZLA_ISYERI
} from './dogrulama.ts';
import type { UyelikSatiri, AtamaSatiri, IsyeriSatiri } from './dogrulama.ts';

type Istemci = ReturnType<typeof createClient>;

/* Sabit, sızıntısız mesaj tablosu: sunucu hata gövdesi (message/hint/
   details), SQL hatası, token veya e-posta çağırana TAŞINMAZ. */
const MESAJLAR: Record<string, { durum: number; mesaj: string }> = {
  yetki_yok: { durum: 401, mesaj: 'Oturum doğrulanamadı; yeniden giriş yapın.' },
  rol_yok: { durum: 403, mesaj: 'Bu işlem için OSGB müdürü veya sistem yöneticisi yetkisi gerekir.' },
  osgb_yok: { durum: 403, mesaj: 'İşlem yapılacak OSGB belirlenemedi.' },
  gecersiz_istek: { durum: 400, mesaj: 'İstek gövdesi geçersiz.' },
  uye_cok: { durum: 409, mesaj: 'Bu OSGB için listelenebilir üye sınırı aşıldı.' },
  liste_okunamadi: { durum: 502, mesaj: 'Ekip listesi okunamadı; lütfen yeniden deneyin.' },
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
  const kayit = MESAJLAR[kod] || MESAJLAR.liste_okunamadi;
  return cevap({ tamam: false, kod: kod, mesaj: kayit.mesaj }, kayit.durum, origin);
}

/* Auth kullanıcılarını sayfalayarak toplar: `listUsers` sayfa sayfa okunur
   ve hedef üyelerin TAMAMI bulunduğunda erken çıkar. Dönen nesneler `auth`
   yanıtıdır; beyaz listeli alanları yalnız `dogrulama.ts:kullaniciOzeti`
   çözer — parola özeti/token bu fonksiyondan hiçbir yere taşınmaz.
   Okuma başarısızsa `null` döner (çağıran 502 ile kapatır, fail-closed). */
const AUTH_SAYFA_BOYU = 500;
const AUTH_EN_FAZLA_SAYFA = 8;

async function kullanicilariTopla(admin: Istemci, gerekliIdler: string[]): Promise<unknown[] | null> {
  const bekleyen = new Set<string>(gerekliIdler.map((id) => String(id || '').trim().toLowerCase()));
  const toplanan: unknown[] = [];
  let sayfa = 1;
  while (sayfa <= AUTH_EN_FAZLA_SAYFA) {
    let hamSonuc: unknown = null;
    try {
      hamSonuc = await admin.auth.admin.listUsers({ page: sayfa, perPage: AUTH_SAYFA_BOYU });
    } catch (_hata) {
      console.error('ekip-uye-listele: kullanici listesi okunamadi');
      return null;
    }
    const sonuc = (hamSonuc && typeof hamSonuc === 'object') ? (hamSonuc as Record<string, unknown>) : null;
    const veri = (sonuc && sonuc.data && typeof sonuc.data === 'object')
      ? (sonuc.data as Record<string, unknown>) : null;
    if (!sonuc || sonuc.error || !veri) {
      console.error('ekip-uye-listele: kullanici listesi reddedildi');
      return null;
    }
    const parti = Array.isArray(veri.users) ? (veri.users as unknown[]) : [];
    for (const kullanici of parti) {
      toplanan.push(kullanici);
      const kayit = (kullanici && typeof kullanici === 'object')
        ? (kullanici as Record<string, unknown>) : null;
      const kimlik = kayit ? String(kayit.id || '').trim().toLowerCase() : '';
      if (kimlik) { bekleyen.delete(kimlik); }
    }
    if (parti.length < AUTH_SAYFA_BOYU || bekleyen.size === 0) { break; }
    const sonSayfa = Number(veri.lastPage);
    if (Number.isFinite(sonSayfa) && sonSayfa > 0 && sayfa >= sonSayfa) { break; }
    sayfa += 1;
  }
  return toplanan;
}

async function isle(req: Request): Promise<Response> {
  const originBaslik = req.headers.get('origin');
  const izinliOrigin = originBaslik && corsOriginIzinli(originBaslik) ? originBaslik : null;

  /* 1) Origin kapısı: tarayıcıdan gelen ve izinli listede OLMAYAN origin
     reddedilir ve CORS başlığı da verilmez. */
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

  /* 4) Gövde: boyut sınırı + JSON nesnesi. BOŞ gövde geçerlidir (`{}`):
     osgbMuduru için istemci gövde göndermez. */
  const ham = await req.text();
  if (ham.length > EN_FAZLA_GOVDE_BAYT) { return hataCevabi('gecersiz_istek', izinliOrigin); }
  let govde: unknown = {};
  if (ham.trim()) {
    try { govde = JSON.parse(ham); } catch (_hata) { govde = null; }
  }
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
  if (uyelikSonucu.error) { return hataCevabi('liste_okunamadi', izinliOrigin); }
  const kapi = cagiranKapisi(uyelikSonucu.data as unknown as UyelikSatiri[], kullanici.id);
  if (!kapi.izinli) { return hataCevabi(kapi.kod, izinliOrigin); }

  /* 6) Hedef OSGB: osgbMuduru → KENDİ OSGB'si (gövdedeki osgb_id okunmaz);
     sistemYoneticisi → gövdedeki uuid, `isg_osgb` içinde AKTİF olmalı. */
  const hedef = hedefOsgbBelirle(kapi.rol, kapi.osgbId, istekGovdesi.osgb_id);
  if (hedef.kod) { return hataCevabi(hedef.kod, izinliOrigin); }
  const osgbSonucu = await admin.from('isg_osgb').select('id, aktif').eq('id', hedef.osgbId).limit(1);
  if (osgbSonucu.error) { return hataCevabi('liste_okunamadi', izinliOrigin); }
  const osgbSatiri = (Array.isArray(osgbSonucu.data) ? osgbSonucu.data : [])[0];
  if (!osgbSatiri || osgbSatiri.aktif !== true) { return hataCevabi('osgb_yok', izinliOrigin); }

  /* 7) Hedef OSGB'nin üyelik satırları (pasifler DAHİL; ekran "Pasif"
     rozetiyle gösterir). Sınır aşılırsa liste KIRPILMAZ: istek reddedilir. */
  let uyelikSatirlari: UyelikSatiri[] = [];
  try {
    const sonuc = await admin
      .from('isg_uyelik')
      .select('user_id, osgb_id, rol, nitelik, uzman_sinifi, belge_bitis, aktif')
      .eq('osgb_id', hedef.osgbId)
      .order('aktif', { ascending: false })
      .order('rol', { ascending: true })
      .limit(EN_FAZLA_UYE + 1);
    if (sonuc.error) { return hataCevabi('liste_okunamadi', izinliOrigin); }
    uyelikSatirlari = Array.isArray(sonuc.data) ? (sonuc.data as unknown as UyelikSatiri[]) : [];
  } catch (_hata) {
    console.error('ekip-uye-listele: uyelik okumasi basarisiz');
    return hataCevabi('liste_okunamadi', izinliOrigin);
  }
  if (uyelikSatirlari.length > EN_FAZLA_UYE) { return hataCevabi('uye_cok', izinliOrigin); }

  /* 8) Atamalar: YALNIZ hedef OSGB üyelerinin `user_id` listesiyle okunur
     (`isg_uyelik_isyeri` tablosunda `osgb_id` sütunu yoktur; kapsam üyelik
     listesinden gelir). Liste boşsa sorgu hiç atılmaz. */
  const uyeIdleri: string[] = [];
  for (const satir of uyelikSatirlari) {
    const kimlik = String((satir && satir.user_id) || '').trim();
    if (kimlik && uyeIdleri.indexOf(kimlik) < 0) { uyeIdleri.push(kimlik); }
  }
  let atamaSatirlari: AtamaSatiri[] = [];
  if (uyeIdleri.length) {
    try {
      const sonuc = await admin
        .from('isg_uyelik_isyeri')
        .select('user_id, isyeri_id, erisim_izni, aktif_gorevlendirme, baslangic_tarihi, bitis_tarihi')
        .in('user_id', uyeIdleri)
        .limit(EN_FAZLA_ATAMA);
      if (sonuc.error) { return hataCevabi('liste_okunamadi', izinliOrigin); }
      atamaSatirlari = Array.isArray(sonuc.data) ? (sonuc.data as unknown as AtamaSatiri[]) : [];
    } catch (_hata) {
      console.error('ekip-uye-listele: atama okumasi basarisiz');
      return hataCevabi('liste_okunamadi', izinliOrigin);
    }
  }

  /* 9) İşyeri adları: YALNIZ hedef OSGB'nin AKTİF işyerleri. Başka OSGB'nin
     işyeri adı bu sorguya hiç girmez. */
  let isyeriSatirlari: IsyeriSatiri[] = [];
  try {
    const sonuc = await admin
      .from('isg_isyeri')
      .select('id, osgb_id, ad, aktif')
      .eq('osgb_id', hedef.osgbId)
      .eq('aktif', true)
      .limit(EN_FAZLA_ISYERI);
    if (sonuc.error) { return hataCevabi('liste_okunamadi', izinliOrigin); }
    isyeriSatirlari = Array.isArray(sonuc.data) ? (sonuc.data as unknown as IsyeriSatiri[]) : [];
  } catch (_hata) {
    console.error('ekip-uye-listele: isyeri okumasi basarisiz');
    return hataCevabi('liste_okunamadi', izinliOrigin);
  }

  /* 10) Kişi bilgisi (ad soyad, e-posta, ilk/son giriş) `auth.users`
      üzerinden çözülür; beyaz listeli alanlar dışındakiler yanıta girmez. */
  let kullanicilar: unknown[] = [];
  if (uyeIdleri.length) {
    const toplanan = await kullanicilariTopla(admin, uyeIdleri);
    if (!toplanan) { return hataCevabi('liste_okunamadi', izinliOrigin); }
    kullanicilar = toplanan;
  }

  /* 11) Birleştirme: saf katman hedef OSGB süzgecini ikinci kez uygular;
      `user_id` yalnız Faz 4 anahtarı olarak satırda kalır. */
  const uyeler = uyeleriBirlestir({
    hedefOsgbId: hedef.osgbId,
    uyelikler: uyelikSatirlari,
    atamalar: atamaSatirlari,
    isyerleri: isyeriSatirlari,
    kullanicilar: kullanicilar,
    bugun: bugunTarihi()
  });

  /* 12) Denetim izi (append-only): modul='ekip', tur='uye_listele'. PII
      TAŞIMAZ; yalnız üye sayısı. İz yazılamazsa liste DÖNMEZ (fail-closed). */
  try {
    const iz = await admin.from('isg_denetim_iz').insert(denetimKaydi(kullanici.id, uyeler.length));
    if (iz && iz.error) {
      console.error('ekip-uye-listele: denetim izi yazimi basarisiz');
      return hataCevabi('liste_okunamadi', izinliOrigin);
    }
  } catch (_hata) {
    console.error('ekip-uye-listele: denetim izi yazimi basarisiz');
    return hataCevabi('liste_okunamadi', izinliOrigin);
  }

  /* 13) Yanıt: yalnız beyaz listeli üye alanları. Parola özeti, token,
      oturum bilgisi veya başka OSGB'nin üyesi/işyeri ASLA dönmez. */
  return cevap({
    tamam: true,
    uye_sayisi: uyeler.length,
    uyeler: uyeler
  }, 200, izinliOrigin);
}

Deno.serve(isle);


