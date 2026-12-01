-- ============================================================================
-- R22-K2 · Q-A1 — OTURUM BAĞLAMI (ORTAM DOĞRULAMA SINIRLARIYLA)
-- Kaynak: test/R22-GUVENLIK-DENETIM-RAPORU.md EK-A (A1)
-- İnceleme: test/R22-K2-SQL-GUVENLIK-INCELEMESI.md §4.1, §7.2, §5 R1
-- ============================================================================
-- Bu sorgu henüz çalıştırılmamıştır. Kullanıcı tarafından incelenip TEST ortamı doğrulandıktan sonra Supabase Studio üzerinden manuel çalıştırılabilir.
--
-- AMAÇ
--   Oturumun hangi sunucu ve rolde açıldığını KAYIT amaçlı göstermek.
--
-- ÖNEMLİ SINIRLAMA — BU SORGU TEST ORTAMINI KANITLAMAZ
--   · current_database() her Supabase projesinde 'postgres' döner.
--   · current_user / session_user SQL Editor'de tipik olarak 'postgres''tir.
--   · server_version tüm projelerde aynı ana sürümdür.
--   => Bu değerler TEST ve PRODUCTION projelerinde AYNI çıkar.
--      Aynı çıkması TEST kanıtı DEĞİLDİR; farklı çıkması da beklenmez.
--
-- ZORUNLU EK ADIM (SQL ile YAPILAMAZ)
--   TEST proje kimliği (proje adı + project ref) Supabase Studio başlığından
--   ve tarayıcı adres çubuğundan KULLANICI tarafından görsel olarak
--   doğrulanmalıdır. Proje kimliği doğrulaması YERİNE bu sorgu KULLANILAMAZ.
--   Bu dosyaya proje ref'i/URL'i BİLİNÇLİ OLARAK yazılmamıştır.
--
-- GÜVENLİK
--   Yalnız SELECT. INSERT/UPDATE/DELETE, DDL, GRANT/REVOKE yok.
--   Yan etkili fonksiyon (nextval, set_config, pg_terminate_backend...) yok.
--   Kişisel/kiracı verisi yazdırmaz.
-- ============================================================================

select current_database()                      as veritabani,
       current_user                            as oturum_rolu,
       session_user                            as baglanti_rolu,
       current_setting('server_version')       as sunucu_surumu,
       now()                                   as sorgu_zamani;

-- OKUMA KURALI
--   veritabani = 'postgres' ve oturum_rolu = 'postgres' BEKLENEN sonuçtur.
--   Bu satırlar "doğru ortamdayım" kanıtı değil, yalnız kayıt satırıdır.
--   Ortam kararı Studio başlığındaki proje adı/ref'inin görsel teyidine dayanır.
