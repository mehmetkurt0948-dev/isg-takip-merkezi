/* İSG Takip Merkezi — P0-B statik güvenlik testi
   Canlı ağa istek GİTMEZ; hiçbir SQL çalıştırılmaz (test Supabase'e bağlanmaz).

   Neden bu test var:
     P0-B üç açığı hedefler: (1) anon tam okuma/yazma, (2) paylaşılan JSONB
     gövdesinde düz metin parola, (3) istemci gövdesinden yetki yükseltme.
     Bu üçü için yazılan SQL dosyaları "gerçekten daraltıyor mu" iddiası
     gözle okunarak doğrulanamaz. Aşağıdaki kontroller metni denetler.

   KAPSAM SINIRI (dürüstçe):
     · Gerçek PostgreSQL davranışı KANITLANMAZ (betikler uygulanmadı).
     · RLS/trigger'ın gerçekten reddettiği ancak TEST projesinde ölçülür
       (bkz. test/P0B-GUVENLIK-VE-TEST-HAZIRLIK-RAPORU.md §7).
     · Test, "tehlikeli ifade YOK" ve "beklenen ifade VAR" ekseninde çalışır.

   Çalıştırma: node test/p0b_guvenlik_test.js */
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
/* Yorumları temizler: `--` sonrası atılır. Dosyalarda blok yorumu kullanılmaz. */
function yorumsuz(metin) {
  return metin.split(/\r?\n/).map(function (satir) {
    const i = satir.indexOf('--');
    return i >= 0 ? satir.slice(0, i) : satir;
  }).join('\n');
}

const A_YOL = 'supabase/migrations/20261114_p0b_a_anon_kapatma.sql';
const B_YOL = 'supabase/migrations/20261115_p0b_b_duz_metin_sifre_temizleme.sql';
const C_YOL = 'supabase/migrations/20261116_p0b_c_yetki_kaynak_tekligi.sql';
const ARSIV_YOL = 'supabase/migrations/20261110_b3_anon_kapatma.sql';
const RLS_YOL = 'supabase/migrations/20261112_b3_p3_rls_tek_model.sql';
const BELGE_YOL = 'supabase/MIGRASYON-DURUM.md';
const RAPOR_YOL = 'test/P0B-GUVENLIK-VE-TEST-HAZIRLIK-RAPORU.md';

const a = dosyaOku(A_YOL);
const b = dosyaOku(B_YOL);
const c = dosyaOku(C_YOL);
const arsiv = dosyaOku(ARSIV_YOL);
const rls = dosyaOku(RLS_YOL);
const belge = dosyaOku(BELGE_YOL);
const ak = yorumsuz(a);
const bk = yorumsuz(b);
const ck = yorumsuz(c);

/* ===================== A) DOSYA DURUMU VE KAPSAM ========================== */
console.log('--- A) Dosya durumu ---');
ok(a.length > 0 && b.length > 0 && c.length > 0, 'A1: Üç P0-B betiği okundu', '3 dosya');
ok(/UYGULANMADI/.test(a) && /UYGULANMADI/.test(b) && /UYGULANAMAZ/.test(c),
  'A2: A/B "UYGULANMADI", C "UYGULANAMAZ (bugün)" durumunu taşıyor');
ok(/ÇALIŞTIRILMAMIŞTIR/.test(a) && /ÇALIŞTIRILMAMIŞTIR/.test(b),
  'A3: A/B dosyaları "canlıda çalıştırılmadı" kaydını taşıyor');
ok(/UYGULANMAMIŞTIR/.test(arsiv), 'A4: 20261110 arşiv dosyası yerinde ve uygulanmamış');
ok(/UYGULANMAMIŞTIR/.test(c) || /ÇALIŞTIRILMADI/.test(c),
  'A5: C dosyası da uygulanmadığını belirtiyor');

/* ===================== B) P0-B/a ANON KAPATMA ============================= */
console.log('--- B) Anon kapatma (20261114) ---');
ok(/drop policy if exists "isg_veri_anon" on public\.isg_veri/i.test(ak),
  'B1: isg_veri_anon politikası ADIYLA düşürülüyor');
ok(/revoke all on table public\.isg_veri from anon/i.test(ak),
  'B2: anon; isg_veri üzerinde tüm yetkilerden arındırılıyor');
ok(!/grant\s+[a-z, ]+\s+on table public\.isg_veri to anon/i.test(ak),
  'B3: anon lehine HİÇBİR GRANT yok (yalnız rollback yorumunda var)');
ok(/grant all on table public\.isg_veri to anon/i.test(a),
  'B4: Geri alma (açığı bilerek geri açma) yorumda belgelenmiş');
ok(/has_table_privilege\('anon'/i.test(ak) && /raise exception/i.test(ak),
  'B5: Yetki kapısı varsayım yerine sorguluyor ve ihlalde exception atıyor');
ok(/pg_policies/.test(ak) && /'anon' = any\(roles\)/i.test(ak),
  'B6: Politikada anon/PUBLIC hedefi kalmadığı da denetleniyor');
ok(/has_function_privilege\('anon'.*isg_rol_normalize/is.test(ak),
  'B7: 20261113 fonksiyon kapanışı yeniden doğrulanıyor');
ok(!/revoke[^;]*from authenticated/i.test(ak) && !/grant[^;]*to authenticated/i.test(ak),
  'B8: Bu betik authenticated izinlerine DOKUNMUYOR (P0-A davranışı korunur)');
ok(!/drop table|truncate|delete from/i.test(ak),
  'B9: Anon betiği veri/tablo SİLMİYOR');
ok(/R4 Auth istemci geçişi/i.test(a),
  'B10: Auth geçişi olmadan uygulanırsa senkronun duracağı yazılı');

/* ===================== C) P0-B/b DÜZ METİN PAROLA ========================= */
console.log('--- C) Düz metin parola temizliği (20261115) ---');
ok(/jsonb_agg\(e - 'sifre'\)/i.test(bk),
  'C1: Parola alanı JSONB anahtar silme ile çıkarılıyor (nesne korunur)');
ok(/create schema if not exists isg_p0b/i.test(bk) &&
   /revoke all on schema isg_p0b from anon, authenticated/i.test(bk),
  'C2: Yedek şeması public DIŞINDA ve istemciye kapalı');
ok(/create table if not exists isg_p0b\.isg_veri_p0b_yedek_20261114/i.test(bk),
  'C3: Yedek tablosu sabit adlı ve idempotent (ikinci çalıştırma ezmez)');
ok(/update isg_p0b\.isg_veri_p0b_yedek_20261114 y/i.test(bk) && /e - 'sifre'/i.test(bk),
  'C4: Yedek kopya da paroladan arındırılıyor (ikinci sızıntı yok)');
ok(/get diagnostics etkilenen = row_count/i.test(bk),
  'C5: Kaç satırın değiştiği ölçülüp raporlanıyor');
ok(/raise exception/i.test(bk) && /jsonb_array_length/.test(bk),
  'C6: Kullanıcı SAYISI düşerse işlem geri alınıyor (bütünlük kapısı)');
ok(/jsonb_path_exists\(v\.veri, '\$\.\*\*\.sifre'\)/i.test(bk) ||
   /jsonb_path_exists\(v\.veri, '\$\.\*\*\.sifre'\)/i.test(b),
  'C7: kullanicilar dışındaki bilinmeyen sifre anahtarı da taranıyor');
ok(!/drop table|truncate|delete from/i.test(bk),
  'C8: Temizlik betiği tablo/satır SİLMİYOR (yalnız alan çıkarıyor)');
ok(/sifreAktarimi: false/.test(b) && /ÖN KOŞUL/.test(b),
  'C9: "sifreAktarimi false olmalı" ön koşulu yazılı');
ok(/90 gün|90 gun/i.test(b),
  'C10: Yedek saklama/silme süresi belgelenmiş');

/* ===================== D) P0-B/c YETKİ KAYNAK TEKLİĞİ ==================== */
console.log('--- D) Yetki kaynak tekliği (20261116) ---');
ok(/create trigger isg_veri_p0b_yetki_kaynak[\s\S]{0,80}before update on public\.isg_veri/i.test(ck),
  'D1: isg_veri üzerinde BEFORE UPDATE trigger kuruluyor');
ok(/create or replace function public\.isg_p0b_yetki_kaynak_korumasi/i.test(ck),
  'D2: Trigger fonksiyonu idempotent (create or replace)');
ok(/public\.isg_uye_yazar\(new\.oda\)/.test(ck),
  'D3: Yazma niyeti 20261112 karar noktasına (isg_uye_yazar) bağlanıyor');
ok(/from public\.isg_uyelik m/i.test(ck) && /hedef_rol/i.test(ck),
  'D4: Rol değeri isg_uyelik üzerinden okunuyor (tek kaynak)');
ok(/rol isg_uyelik ile uyuşmuyor/i.test(ck) && /errcode = '42501'/i.test(ck),
  'D5: Uyuşmazlık 42501 ile reddediliyor');
ok(/current_user in \('service_role', 'postgres', 'supabase_admin'\)/i.test(ck),
  'D6: service_role muafiyeti açıkça tanımlı');
ok(/isg_uyelik boş/i.test(ck) && /UYGULANAMAZ/.test(ck),
  'D7: Üyelik boşken betik kendini durduruyor (uygulamayı kilitlemez)');
ok(!/create table/i.test(ck) && !/alter table/i.test(ck),
  'D8: Şema değişikliği YOK (yalnız trigger)');
ok(/drop trigger if exists isg_veri_p0b_yetki_kaynak/i.test(ck),
  'D9: Trigger kurulumu tekrar çalıştırılabilir');
ok(/OKUMA YOLU/i.test(c),
  'D10: Okuma yolunun hâlâ JSONB olduğu (kalan boşluk) belgelenmiş');
ok(/yeni kullanıcı ekleme kapalı/i.test(ck),
  'D11: JSONB üzerinden yeni kullanıcı ekleme (yetki kaçışı) kapatılmış');

/* ===================== E) P0-A DAVRANIŞININ KORUNMASI ==================== */
console.log('--- E) P0-A regresyon koruması ---');
const tanimlar = [ak, bk, ck].join('\n');
ok(!/create or replace function public\.isg_uye\s*\(/i.test(tanimlar) &&
   !/create or replace function public\.isg_uye_yazar\s*\(/i.test(tanimlar),
  'E1: isg_uye / isg_uye_yazar TANIMLARI değiştirilmiyor');
ok(!/drop policy[^;]*isg_uye/.test(tanimlar),
  'E2: Yetki politikaları (isg_veri_uye*) düşürülmüyor');
ok(/create policy "isg_veri_uye/i.test(rls),
  'E3: 20261112 Model-2 politikaları referansta yerinde');
ok(!/disable row level security/i.test(tanimlar),
  'E4: Hiçbir betik RLS kapatmıyor');
const tekIslem = (metin) =>
  (metin.match(/^begin;/gm) || []).length === 1 && (metin.match(/^commit;/gm) || []).length === 1;
ok(tekIslem(ak), 'E5: A dosyası tek transaction içinde');
ok(tekIslem(bk), 'E6: B dosyası tek transaction içinde');
ok(tekIslem(ck), 'E7: C dosyası tek transaction içinde');

/* ===================== F) BELGE VE RAPOR ================================= */
console.log('--- F) Belge ve rapor ---');
ok(/20261114/.test(belge) && /20261115/.test(belge) && /20261116/.test(belge),
  'F1: MIGRASYON-DURUM.md üç P0-B dosyasını listeliyor');
ok(/P0-B/.test(belge), 'F2: Belgede P0-B kesimi adı geçiyor');
let rapor = '';
try { rapor = dosyaOku(RAPOR_YOL); } catch (e) { rapor = ''; }
ok(rapor.length > 0, 'F3: P0-B test hazırlık raporu mevcut');
ok(/TEST/.test(rapor) && /anon/i.test(rapor) && /parola/i.test(rapor),
  'F4: Raporda TEST ortamı, anon ve parola bulguları ele alınıyor');

console.log(basarisiz === 0
  ? '\nP0-B statik güvenlik testi: TÜM KONTROLLER PASS'
  : '\nP0-B statik güvenlik testi: ' + basarisiz + ' KONTROL FAIL');

