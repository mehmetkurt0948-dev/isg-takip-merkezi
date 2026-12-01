/* İSG Takip Merkezi — B3-3 P2/P3 statik SQL güvenlik testi
   Canlı ağa istek GİTMEZ; hiçbir SQL çalıştırılmaz (test Supabase yok).

   Neden bu test var:
     P2 (20261111) şema onarımını, P3 (20261109 rol parite + 20261112 RLS) tek
     Model-2 yetki modelini kurar. Bu dosyaların "gerçekten daralttığı" iddiası
     yalnız gözle okunarak doğrulanamaz; aşağıdaki kontroller metni ve politika
     kümesini denetler.

   KAPSAM SINIRI (dürüstçe): aşağıdakiler GERÇEK PostgreSQL davranışını
   KANITLAMAZ. Gerçek doğrulama gerektiren maddeler raporda işaretlenmiştir:
     · CHECK kısıtının satırı gerçekten reddetmesi,
     · RLS'in pasif üyeyi gerçekten engellemesi,
     · `isg_veri_anon` kaldığı için anon açığının AÇIK olması.

   Çalıştırma: node test/sema_rls_test.js */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
process.on('uncaughtException', (hata) => {
  console.error('BEKLENMEDIK HATA: ' + ((hata && hata.stack) || hata));
  process.exit(1);
});
const dosyaOku = (goreli) => fs.readFileSync(path.join(KOK, goreli), 'utf8');
let basarisiz = 0;
function ok(kosul, ad, deger) {
  console.log((kosul ? 'PASS' : 'FAIL') + ': ' + ad + (deger ? ' [' + deger + ']' : ''));
  if (!kosul) { basarisiz += 1; process.exitCode = 1; }
  return !!kosul;
}
/* Yorumları temizler: `--` sonrası atılır. */
function yorumsuz(metin) {
  return metin.split(/\r?\n/).map(function (satir) {
    const i = satir.indexOf('--');
    return i >= 0 ? satir.slice(0, i) : satir;
  }).join('\n');
}
function adlar(metin, kalip) {
  const liste = [];
  const re = new RegExp(kalip, 'g');
  let m = re.exec(metin);
  while (m) { liste.push(m[1]); m = re.exec(metin); }
  return liste;
}

const P2_YOL = 'supabase/migrations/20261111_b3_p2_sema_onarim.sql';
const P3A_YOL = 'supabase/migrations/20261109_r4_v2_rol_parite.sql';
const P3B_YOL = 'supabase/migrations/20261112_b3_p3_rls_tek_model.sql';
const P3AD_YOL = 'supabase/migrations/20261113_b3_p3a_anon_yetki_kapatma.sql';
const ARSIV_YOL = 'supabase/migrations/20261110_b3_anon_kapatma.sql';
const V1_YOL = 'supabase/migrations/20261108_r4_auth_rls.sql';
const BELGE_YOL = 'supabase/MIGRASYON-DURUM.md';

const p2 = dosyaOku(P2_YOL);
const p3a = dosyaOku(P3A_YOL);
const p3b = dosyaOku(P3B_YOL);
const p3ad = dosyaOku(P3AD_YOL);
const arsiv = dosyaOku(ARSIV_YOL);
const v1 = dosyaOku(V1_YOL);
const belge = dosyaOku(BELGE_YOL);
const p2k = yorumsuz(p2);
const p3ak = yorumsuz(p3a);
const p3bk = yorumsuz(p3b);
const p3adk = yorumsuz(p3ad);

/* P3-a düzeltmesinin hedeflediği dört fonksiyon (20261109 §3 ile aynı küme). */
const ROL_FONKSIYONLARI = ['isg_rol_normalize', 'isg_rol_kanonik', 'isg_rol_yazar', 'isg_rol_taniyor'];

const KANONIK = ['sistemYoneticisi', 'yonetici', 'osgbMuduru', 'yetkili', 'goruntuleyici'];

/* ===================== A) DOSYA DURUMU VE KAPSAM ========================== */
console.log('--- A) Dosya durumu ---');
ok(!!p2 && !!p3a && !!p3b, 'A1: P2 + P3-a + P3-b dosyaları okundu', '3 dosya');
ok(/UYGULANMADI/.test(p2) && /UYGULANMADI/.test(p3a) && /UYGULANMADI/.test(p3b),
  'A2: Üç betik de "UYGULANMADI" durumunu taşıyor');
ok(/UYGULANMAMIŞTIR/.test(arsiv), 'A3: 20261110 arşiv dosyası yerinde ve uygulanmamış');
ok(!/create table[^;]*isg_oda_sahip/i.test(p3bk) && !/create table[^;]*isg_oda_uyelik/i.test(p3bk),
  'A4: P3-b Model-1 tablosu ÜRETMİYOR');

/* ===================== B) P2 — ŞEMA ONARIMI =============================== */
console.log('--- B) P2 şema ---');
ok(/create table if not exists public\.isg_oda/.test(p2k) &&
   /create table if not exists public\.isg_uyelik/.test(p2k),
  'B1: isg_oda + isg_uyelik idempotent biçimde oluşturuluyor');
const kolonlar = ['kurum_id', 'aktif', 'guncelleme', 'olusturan'];
const eksikKolon = kolonlar.filter(function (k) {
  return !new RegExp('add column if not exists ' + k + '\\b').test(p2k);
});
ok(eksikKolon.length === 0, 'B2: Dört eksik sütun ADD COLUMN IF NOT EXISTS ile onarılıyor',
  eksikKolon.length ? 'eksik: ' + eksikKolon.join(',') : kolonlar.join(','));

/* `aktif` onarımı MEVCUT satırları aktif yapmamalı: ADD COLUMN'da DEFAULT yok. */
const aktifEkle = /add column if not exists aktif\s+boolean([^;]*);/i.exec(p2k);
ok(!!aktifEkle && !/default/i.test(aktifEkle[1]),
  'B3: aktif sütunu DEFAULT VERİLMEDEN ekleniyor (mevcut satırlar NULL = pasif)',
  aktifEkle ? (aktifEkle[1].trim() || 'varsayılan yok') : 'bulunamadı');
ok(/alter column aktif set default true/.test(p2k),
  'B4: Yalnız yeni satırlar için varsayılan aktif (set default)');
ok(!/set\s+aktif\s*=\s*true/i.test(p2k),
  'B5: Toplu "aktif = true" UPDATE yok (yorum dışı metinde)');

const rolKisit = /add constraint isg_uyelik_rol_kanonik\s+check \(rol in \(([^)]*)\)\)/i.exec(p2);
ok(!!rolKisit, 'B6: isg_uyelik_rol_kanonik CHECK kısıtı tanımlı');
if (rolKisit) {
  const degerler = rolKisit[1].split(',').map(function (p) { return p.trim().replace(/^'|'$/g, ''); });
  const fark = KANONIK.filter(function (k) { return degerler.indexOf(k) === -1; });
  const fazla = degerler.filter(function (k) { return KANONIK.indexOf(k) === -1; });
  ok(fark.length === 0 && fazla.length === 0,
    'B7: CHECK listesi kanonik sözlükle BİREBİR (eski kod yok)', 'değerler=' + degerler.join(','));
}
ok(/pg_get_constraintdef/.test(p2k) && /drop constraint %I/.test(p2k),
  'B9: Eski rol kısıtı AD TAHMİNİ ile değil, katalog taramasıyla düşürülüyor');
ok(/not valid/.test(p2k), 'B10: Kısıt NOT VALID ekleniyor (mevcut satırlar bozulmuyor)');
ok(/to_regclass\('auth\.users'\) is null/.test(p2k),
  'B11: Supabase dışı ortamda sessiz kurulum yerine açık hata');
ok(/column_name = 'kullanici_id'/.test(p2k),
  'B12: Beklenmeyen şema (kullanici_id yok) tespit edilirse betik DURUYOR');
ok(p2k.indexOf('comment on column public.isg_uyelik') > p2k.indexOf('add column if not exists aktif'),
  'B13: "comment on column" onarım bloğundan SONRA (G1 sıra hatası yok)');

/* Kullanıcı kendi rolünü/aktif bayrağını/kurumunu YÜKSELTEMEMELİ:
   isg_uyelik üzerinde tek politika SELECT olmalı, yazma izni verilmemeli. */
const uyelikPolitikalari = adlar(p2k, 'create policy "([^"]+)" on public\\.isg_uyelik');
ok(uyelikPolitikalari.length === 1 && uyelikPolitikalari[0] === 'isg_uyelik_kendi',
  'B14: isg_uyelik üzerinde TEK politika var (kendi satırını okuma)',
  uyelikPolitikalari.join(','));
const uyelikGovde = /create policy "isg_uyelik_kendi" on public\.isg_uyelik([\s\S]*?);/.exec(p2k);
ok(!!uyelikGovde && /for select/.test(uyelikGovde[1]) &&
   /kullanici_id = \(select auth\.uid\(\)\)/.test(uyelikGovde[1]),
  'B15: Üyelik politikası yalnız SELECT ve yalnız kendi kullanici_id satırı');
ok(/revoke insert, update, delete, truncate, references, trigger\s+on table public\.isg_uyelik from authenticated/.test(p2k) &&
   /grant select on table public\.isg_uyelik to authenticated/.test(p2k) &&
   !/grant (insert|update|delete)[^;]*on table public\.isg_uyelik to authenticated/.test(p2k),
  'B16: authenticated üyelik tablosuna YAZAMIYOR (rol/kurum/aktif yükseltmesi kapalı)');

/* ===================== C) P2 — VERİ DÖNÜŞÜMÜ KAPALI ======================= */
console.log('--- C) P2 veri dönüşümü ---');
ok(!/update\s+public\.isg_uyelik/i.test(p2k),
  'C1: P2 hiçbir UPDATE çalıştırmıyor (otomatik dönüşüm yok)');
ok(!/validate constraint/i.test(p2k),
  'C2: Kısıt VALIDATE edilmiyor (dönüşüm öncesi zorunlu değil)');
ok(/9\.A DARALTMA/.test(p2) && /9\.B YÜKSELTME/.test(p2),
  'C3: Dönüşüm iki seçenekli ve bloklu olarak belgelenmiş');
ok(/group by rol/.test(p2) && /convalidated/.test(p2),
  'C4: Envanter sorguları (rol dağılımı + kısıt durumu) hazır');

/* ===================== D) P3-a — ROL SÖZLÜĞÜ ============================== */
console.log('--- D) P3-a rol sözlüğü ---');
const fonksiyonlar = ['isg_rol_normalize', 'isg_rol_kanonik', 'isg_rol_yazar', 'isg_rol_taniyor'];
const eksikFonksiyon = fonksiyonlar.filter(function (f) {
  return !new RegExp('create or replace function public\\.' + f + '\\(').test(p3ak);
});
ok(eksikFonksiyon.length === 0, 'D1: Dört rol fonksiyonu tanımlı',
  eksikFonksiyon.length ? 'eksik: ' + eksikFonksiyon.join(',') : fonksiyonlar.join(','));
const searchPath = adlar(p3ak, 'create or replace function public\\.(\\w+)\\([^)]*\\)[\\s\\S]*?as \\$\\$');
ok(/set search_path = ''/.test(p3ak) && searchPath.length >= 4,
  'D2: Fonksiyonlarda search_path = \'\' (şema kaçırma kapalı)',
  searchPath.length + ' fonksiyon');
ok(!/create or replace function public\.isg_uye/.test(p3ak),
  'D3: isg_uye/isg_uye_yazar bu dosyada YOK (tablo bağımlılığı yok)');
ok(!/when\s+'sistem'\s+then/.test(p3a) && !/when\s+'uzman'\s+then/.test(p3a),
  'D4: Eski kodlar CASE anahtarı DEĞİL (yetki yükseltmesi yok)');
ok(/else\s+'goruntuleyici'/.test(p3ak), 'D5: Fail-closed varsayılan dal korunuyor');
ok(!/\bfrom\s+public\./i.test(p3ak), 'D6: Dosya hiçbir tabloyu okumuyor/yazmıyor (sıra bağımsız)');
ok(/revoke all on function public\.isg_rol_kanonik\(text\) from public/.test(p3ak),
  'D7: Fonksiyon execute izinleri public\'ten geri alınıyor');

/* ===================== E) P3-b — ERİŞİM FONKSİYONLARI ==================== */
console.log('--- E) P3-b erişim fonksiyonları ---');
const uyeGovde = /create or replace function public\.isg_uye\(hedef_oda text\)([\s\S]*?)\$\$;/i.exec(p3bk);
ok(!!uyeGovde, 'E1: isg_uye(hedef_oda text) tanımlı');
if (uyeGovde) {
  const g = uyeGovde[1];
  ok(/security definer/.test(g) && /set search_path = ''/.test(g),
    'E2: isg_uye SECURITY DEFINER + boş search_path');
  ok(/m\.aktif is true/.test(g), 'E3: Pasif üyelik (aktif != true) erişemez');
  ok(/o\.kurum_id is null/.test(g) && /m\.kurum_id is not null and m\.kurum_id = o\.kurum_id/.test(g),
    'E4: Kurum sınırı korunuyor (boş kurum = denetim dışı, dolu kurum = eşitlik şart)');
  ok(/m\.kullanici_id = \(select auth\.uid\(\)\)/.test(g),
    'E5: Kimlik yalnız auth.uid() üzerinden okunuyor');
  ok(!/hedef_rol|hedef_kullanici|p_rol/.test(g),
    'E6: Fonksiyon istemciden rol/kimlik PARAMETRESİ almıyor');
}
const yazarGovde = /create or replace function public\.isg_uye_yazar\(hedef_oda text\)([\s\S]*?)\$\$;/i.exec(p3bk);
ok(!!yazarGovde, 'E7: isg_uye_yazar(hedef_oda text) tanımlı');
if (yazarGovde) {
  const g = yazarGovde[1];
  ok(/isg_rol_yazar\(public\.isg_rol_kanonik\(m\.rol\)\)/.test(g),
    'E8: Yazma kapısı rolü HAM metinle değil kanonik sözlükle denetliyor');
  ok(/m\.aktif is true/.test(g) && /public\.isg_uye\(hedef_oda\)/.test(g),
    'E9: Yazma kapısı aktiflik + kurum kararını isg_uye üzerinden tekrar kullanıyor');
}
ok(/revoke all on function public\.isg_uye\(text\) from anon/.test(p3bk) &&
   /grant execute on function public\.isg_uye\(text\) to authenticated, service_role/.test(p3bk),
  'E10: Fonksiyon yürütme izni yalnız authenticated + service_role');

/* ===================== F) P3-b — POLİTİKALAR ============================== */
console.log('--- F) P3-b politikalar ---');
const eklenen = adlar(p3bk, 'create policy "([^"]+)"');
const dusurulen = adlar(p3bk, 'drop policy if exists "([^"]+)"');
ok(eklenen.length === 3, 'F1: isg_veri için TAM 3 politika ekleniyor (select/insert/update)',
  eklenen.join(','));
const beklenen = ['isg_veri_uye_oku', 'isg_veri_uye_ekle', 'isg_veri_uye_guncelle'];
ok(beklenen.every(function (a) { return eklenen.indexOf(a) !== -1; }),
  'F2: Politika adları okuma/ekleme/güncelleme olarak ayrışmış');
ok(!/for all/i.test(p3bk), 'F3: `for all` politikası YOK (yazma yetkisi geniş kalmaz)');
ok(!/for delete/i.test(p3bk), 'F4: DELETE politikası OLUŞTURULMUYOR (varsayılan red)');
ok(/revoke delete, truncate on table public\.isg_veri from authenticated/.test(p3bk),
  'F5: authenticated rolünün DELETE izni AÇIKÇA geri alınıyor');
ok(/grant select, insert, update on table public\.isg_veri to authenticated/.test(p3bk) &&
   !/grant all on table public\.isg_veri to authenticated/.test(p3bk),
  'F6: authenticated yalnız select/insert/update alıyor');
ok(/using \(public\.isg_uye\(oda\)\)/.test(p3bk),
  'F7: SELECT politikası isg_uye(oda) kullanıyor (kurum + aktiflik)');
ok(/with check \(public\.isg_uye_yazar\(oda\)\)/.test(p3bk),
  'F8: INSERT/UPDATE politikaları isg_uye_yazar(oda) kullanıyor (salt okunur yazamaz)');
ok(!/using \(true\)/.test(p3bk) && !/with check \(true\)/.test(p3bk),
  'F9: Hiçbir politikada koşulsuz `true` yok');
ok(dusurulen.indexOf('isg_veri_anon') === -1,
  'F10: isg_veri_anon DÜŞÜRÜLMÜYOR (anon kesimi ayrı aşama)');
ok(!/revoke all on table public\.isg_veri from anon/.test(p3bk),
  'F11: anon tablo izinlerine dokunulmuyor (kapsam dışı)');
const eskiAdlar = ['isg_veri_uye', 'isg_veri_uye_oku', 'isg_veri_uye_yaz',
  'isg_veri_uye_select', 'isg_veri_uye_insert', 'isg_veri_uye_update',
  'isg_veri_uye_delete', 'isg_veri_uyelik_sec', 'isg_veri_uyelik_yaz',
  'isg_veri_uyelik_guncelle'];
const dusurulmeyen = eskiAdlar.filter(function (a) { return dusurulen.indexOf(a) === -1; });
ok(dusurulmeyen.length === 0,
  'F12: Bilinen TÜM eski politika adları düşürülüyor (permissive OR sızıntısı yok)',
  dusurulmeyen.length ? 'eksik: ' + dusurulmeyen.join(',') : eskiAdlar.length + ' ad');
ok(/alter table public\.isg_veri enable row level security/.test(p3bk),
  'F13: RLS açıkça etkinleştiriliyor');
ok(/isg_veri_uye_ekle[\s\S]{0,120}with check/.test(p3bk) &&
   /isg_veri_uye_guncelle[\s\S]{0,160}using[\s\S]{0,160}with check/.test(p3bk),
  'F14: UPDATE politikası using + with check birlikte (oda takası engellenir)');

/* ===================== G) İSTEMCİ İLE PARİTE (hafif) ====================== */
console.log('--- G) İstemci paritesi ---');
const yetkiMetni = dosyaOku('assets/js/yetki.js');
const saltOkunurSayisi = (yetkiMetni.match(/saltOkunur: true/g) || []).length;
ok(saltOkunurSayisi === 2,
  'G1: İstemcide 2 salt okunur rol (osgbMuduru, goruntuleyici)', String(saltOkunurSayisi));
const yz = /select coalesce\(kanonik_rol in \(([^)]*)\)/.exec(p3a);
if (yz) {
  const sqlYazar = yz[1].split(',').map(function (p) { return p.trim().replace(/^'|'$/g, ''); }).sort();
  ok(JSON.stringify(sqlYazar) === JSON.stringify(['sistemYoneticisi', 'yetkili', 'yonetici'].sort()),
    'G2: SQL yazabilen roller = istemcinin saltOkunur olmayan rolleri', sqlYazar.join(','));
}
ok(!/method:\s*'DELETE'/.test(dosyaOku('assets/js/bulut.js')),
  'G3: İstemci DELETE isteği üretmiyor (DELETE reddi istemciyi bozmaz)');

/* ===================== H) BELGE VE SIRA =================================== */
console.log('--- H) Belge ---');
ok(/20261110/.test(belge) && /UYGULANMAZ|HAYIR/.test(belge),
  'H1: Arşiv kararı (20261110 uygulanmaz) belgelenmiş');
ok(/20261109/.test(belge) && /20261111/.test(belge) && /20261112/.test(belge),
  'H2: Uygulama sırası üç betiği de kapsıyor');
ok(/Model-1/.test(belge) && /Model-2/.test(belge),
  'H3: İki model ayrımı ve Model-2 tercihi belgelenmiş');
ok(/Gerçek PostgreSQL doğrulaması yapılmadı/.test(belge),
  'H4: Doğrulanmamış maddeler açıkça işaretli');

/* ===================== I) P3-a DÜZELTME — anon EXECUTE ==================== */
console.log('--- I) P3-a anon EXECUTE kapatma ---');
ok(/UYGULANMADI/.test(p3ad) && /HAZIRLIK/.test(p3ad),
  'I1: Yeni betik "UYGULANMADI (HAZIRLIK)" durumunu taşıyor');

const anonRevokeEksik = ROL_FONKSIYONLARI.filter(function (f) {
  return !new RegExp('revoke all on function public\\.' + f + '\\(text\\)\\s+from anon\\s*;').test(p3adk);
});
ok(anonRevokeEksik.length === 0,
  'I2: Dört fonksiyonda anon yetkisi revoke all ile kaldırılıyor',
  anonRevokeEksik.length ? 'eksik: ' + anonRevokeEksik.join(',') : '4/4');

const grantEksik = ROL_FONKSIYONLARI.filter(function (f) {
  return !new RegExp('grant execute on function public\\.' + f +
    '\\(text\\)\\s+to authenticated\\s*,\\s*service_role\\s*;').test(p3adk);
});
ok(grantEksik.length === 0,
  'I3: authenticated + service_role yetkisi açıkça korunuyor',
  grantEksik.length ? 'eksik: ' + grantEksik.join(',') : '4/4');

ok(!/grant[\s\S]{0,120}\bto\s+(public|anon)\b/i.test(p3adk),
  'I4: public/anon rolüne yetki VERİLMİYOR (yetki geri sızmıyor)');

const dogrulamaBlok = /do \$\$([\s\S]*?)\$\$;/i.exec(p3adk);
ok(!!dogrulamaBlok && /has_function_privilege\(\s*'anon'/i.test(dogrulamaBlok[1]) &&
   /raise exception/i.test(dogrulamaBlok[1]),
  'I5: Kapanın kanıtı aynı transaction içinde soruluyor (yetki kaldıysa exception)');

const kontrolEdilen = dogrulamaBlok
  ? ROL_FONKSIYONLARI.filter(function (f) {
    return !new RegExp("'public\\." + f + "\\(text\\)'").test(dogrulamaBlok[1]);
  })
  : ROL_FONKSIYONLARI;
ok(kontrolEdilen.length === 0,
  'I6: Doğrulama dört fonksiyonun TAMAMINI kapsıyor',
  kontrolEdilen.length ? 'eksik: ' + kontrolEdilen.join(',') : '4/4');

const doYeri = p3adk.search(/do \$\$/i);
ok(/begin\s*;/i.test(p3adk) && doYeri > -1 &&
   p3adk.search(/begin\s*;/i) < doYeri &&
   doYeri < p3adk.search(/commit\s*;/i),
  'I7: Tek transaction: begin → do (kapı) → commit sırası korunuyor');

ok(!/alter default privileges|drop function|create (or replace )?function|create policy|drop policy|alter table/i.test(p3adk),
  'I8: Varsayılan yetki, fonksiyon gövdesi, tablo ve politikalara DOKUNULMUYOR');

ok(/20261113/.test(belge) && /P3-a düzeltmesi/.test(belge),
  'I9: Yeni betik MIGRASYON-DURUM.md dosya tablosunda ve uygulama sırasında kayıtlı');
ok(/isg_veri_anon/.test(belge) && /tablo açığı/i.test(belge),
  'I10: Kapatılmayan tablo/RLS açığı belgede açıkça risk olarak yazılı');

console.log(basarisiz === 0
  ? 'TUM TESTLER GECTI'
  : 'BASARISIZ TEST SAYISI: ' + basarisiz);
