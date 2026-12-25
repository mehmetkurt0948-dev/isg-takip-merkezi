/* İSG Takip Merkezi — işyeri bazlı hazır dosya kontrol listeleri
   ÜRETİLMİŞ DOSYA — elle düzenlemeyin.
   Kaynak: tools/cf-sablon/kontrol-listeleri-anonim/*.json (anonim genel şablon kaynağı)
   Yeni işyeri: node tools/kontrol-listesi.js donustur "<liste.docx|liste.xlsx>" <KOD>
   Toplu Excel: node tools/kontrol-listesi.js toplu "<klasör>" [--kaynaklar=<eslesme.json>]
   Yeniden üretim: node tools/kontrol-listesi.js olustur */
(function (global) {
  'use strict';

  var ISG = global.ISG = global.ISG || {};

  var SABLONLAR = [
  {
    kod: "GENEL-01", ad: "Genel Dosya Kontrol Listesi", kaynak: "Genel şablon — anonim; mevzuat dayanaklıdır, işyerine özel değildir",
    duzenleyen: "", sicilNo: "",
    isyeriAdi: "", asilIsveren: "",
    kontrolTarihi: "", sonrakiKontrol: "",
    eslesme: [],
    genelDegerlendirme: "Genel amaçlı anonim şablon: işaretleme, tarih ve değerlendirme alanları işyeri dosyasında kullanıcı tarafından doldurulur.",
    bolumler: [
      { ad: "BÖLÜM 1 YÖNETSEL VE ORGANİZASYONEL BELGELER", maddeler: [
        { no: 1, madde: "İSG-KATİP onaylı iş güvenliği uzmanı görevlendirme sözleşmesi", isaret: "", dayanak: "6331 s.K. m.6, 8 / Görev süresince geçerli" },
        { no: 2, madde: "İSG-KATİP onaylı işyeri hekimi görevlendirme sözleşmesi", isaret: "", dayanak: "6331 s.K. m.6, 8 / Görev süresince geçerli" },
        { no: 3, madde: "Diğer sağlık personeli görevlendirmesi (gerekiyorsa)", isaret: "", dayanak: "İSG Hizmetleri Yön. / Çalışan sayısına bağlı" },
        { no: 4, madde: "İşyeri SGK sicil numarası ve tehlike sınıfı tespit belgesi", isaret: "", dayanak: "İş Kolları Tebliği" },
        { no: 5, madde: "İşveren tarafından imzalanmış ve çalışanlara ilan edilmiş İSG politikası", isaret: "", dayanak: "6331 s.K. m.4" },
        { no: 6, madde: "Yıllık çalışma planı (uzman ve hekim imzalı, işveren onaylı)", isaret: "", dayanak: "İSG Hizmetleri Yön. m.7 / Her yıl yenilenir" },
        { no: 7, madde: "Bir önceki yıla ait yıllık değerlendirme raporu", isaret: "", dayanak: "İSG Hizmetleri Yön. m.7 / Yılda 1 kez" },
        { no: 8, madde: "Onaylı İSG defteri (tespit ve öneri defteri) — imzalı ve tarihli", isaret: "", dayanak: "İSG Hizmetleri Yön. m.7 / Sürekli güncel" },
        { no: 9, madde: "İSG kurulu kuruluş kararı ve üye görevlendirme yazıları", isaret: "", dayanak: "İSG Kurulları Yön. / 50 ve üzeri çalışan" },
        { no: 10, madde: "Çalışan temsilcisi seçim veya atama tutanağı", isaret: "", dayanak: "Çalışan Temsilcisi Tebliği" },
        { no: 11, madde: "Destek elemanı görevlendirme belgeleri", isaret: "", dayanak: "6331 s.K. m.3, 11" },
        { no: 12, madde: "İşyeri bildirgesi ve tescil belgeleri", isaret: "", dayanak: "5510 s.K. m.11" },
        { no: 13, madde: "İş güvenliği uzmanı belge sınıfının işyeri tehlike sınıfına uygunluğu", isaret: "", dayanak: "6331 s.K. m.8 / İGU Yön. m.12" },
        { no: 14, madde: "İş güvenliği uzmanı ve işyeri hekimi için aylık asgari çalışma süresinin sağlanması", isaret: "", dayanak: "İGU Yön. m.12 / Tehlike sınıfı ve çalışan sayısına göre aylık süre" },
        { no: 15, madde: "İş sağlığı ve güvenliği iç yönergesi (işyerine özel kurallar ve kurul çalışma usulleri)", isaret: "", dayanak: "İSG Kurulları Yön. / Yılda bir gözden geçirilir" },
        { no: 16, madde: "İSG kurulu toplantı gündeminin üyelere en az 48 saat önce yazılı tebliği", isaret: "", dayanak: "İSG Kurulları Yön. / Toplantıdan en az 48 saat önce" },
        { no: 17, madde: "OSGB arşiv kayıtları ile işverene kayıt sureti verme düzeni", isaret: "", dayanak: "İSG Hiz. Yön. m.13 / Arşiv ve kayıt sureti" },
        { no: 18, madde: "OSGB sözleşmesi sona erdiğinde işyeri dosyasının tutanakla teslimi", isaret: "", dayanak: "İSG Hiz. Yön. m.13 / Sözleşme bitiminde" }
      ]},
      { ad: "BÖLÜM 2 SAĞLIK GÖZETİMİ VE ÇALIŞAN KAYITLARI", maddeler: [
        { no: 1, madde: "İşe giriş sağlık raporları ve göreve uygunluk değerlendirmesi", isaret: "", dayanak: "6331 s.K. m.15 / İşe başlamadan önce" },
        { no: 2, madde: "Periyodik muayene ve tetkik kayıtları", isaret: "", dayanak: "İşyeri Hekimi Yön. EK-1 / Tehlike sınıfına göre" },
        { no: 3, madde: "Çalışanların sağlık gözetimi takip çizelgesi", isaret: "", dayanak: "İşyeri Hekimi Yön. / Sürekli güncel" },
        { no: 4, madde: "Çalışan özlük ve görev kayıtları", isaret: "", dayanak: "6331 s.K. m.15" },
        { no: 5, madde: "Hijyen ve bulaşıcı hastalık önleme kayıtları", isaret: "", dayanak: "İşyeri Hekimi Yön. / İşyerinin niteliğine göre" },
        { no: 6, madde: "Gebe, yeni doğum yapmış ve genç çalışan özel durum kayıtları", isaret: "", dayanak: "6331 s.K. m.15 / İlgili yönetmelikler" },
        { no: 7, madde: "Meslek hastalığı ve işe bağlı sağlık sorunu bildirim kayıtları", isaret: "", dayanak: "6331 s.K. m.14" },
        { no: 8, madde: "Sağlık verilerinin saklanması ve yetkisiz erişime karşı korunması kontrolü", isaret: "", dayanak: "KVKK ve 6331 s.K. m.15" },
        { no: 9, madde: "İlkyardımcı belgelerinin geçerlilik süresi ve yenileme eğitimi takibi", isaret: "", dayanak: "İlkyardın Yön. / Belge geçerlilik ve yenileme süresi" },
        { no: 10, madde: "İş kazası veya meslek hastalığı sonrası işe dönüş muayenesi", isaret: "", dayanak: "İşyeri Hekimi Yön. / İşe dönüşte" },
        { no: 11, madde: "Uzun süreli hastalık ve tedavi sonrası işe dönüş muayenesi", isaret: "", dayanak: "İşyeri Hekimi Yön. / İşe dönüşte" },
        { no: 12, madde: "Özel politika gerektiren gruplar (çocuk, genç, gebe, emziren) için 6 aylık periyotlu muayene takibi", isaret: "", dayanak: "6331 s.K. m.15 / İşyeri Hekimi Yön. / 6 aylık periyot" },
        { no: 13, madde: "Sağlık verilerinin işverene yalnızca işe uygunluk bilgisi olarak aktarılması", isaret: "", dayanak: "6331 s.K. m.15 / KVKK" }
      ]},
      { ad: "BÖLÜM 3 RİSK DEĞERLENDİRMESİ VE ACİL DURUM YÖNETİMİ", maddeler: [
        { no: 1, madde: "Güncel risk değerlendirmesi raporu (ekip imzalı, işveren onaylı)", isaret: "", dayanak: "Risk Değ. Yön. m.6 / Çok tehlikeli 2, tehlikeli 4, az tehlikeli 6 yıl" },
        { no: 2, madde: "Risk değerlendirmesi ekibi görevlendirme belgesi", isaret: "", dayanak: "Risk Değ. Yön. m.6" },
        { no: 3, madde: "Düzeltici ve önleyici faaliyet (DÖF) planı ve kapatma takibi", isaret: "", dayanak: "Risk Değ. Yön. m.10 / Sürekli" },
        { no: 4, madde: "Yenilemeyi gerektiren durum kayıtları (kaza, yeni ekipman, taşınma, mevzuat değişikliği)", isaret: "", dayanak: "Risk Değ. Yön. m.12" },
        { no: 5, madde: "Acil durum planı ve müdahale ekipleri görev listesi", isaret: "", dayanak: "Acil Durumlar Yön. m.9-12" },
        { no: 6, madde: "Acil durum tatbikat kayıtları ve değerlendirme raporu", isaret: "", dayanak: "Acil Durumlar Yön. m.15 / Yılda en az 1" },
        { no: 7, madde: "Acil çıkış yolları, yönlendirme ve aydınlatma kontrolü", isaret: "", dayanak: "Binaların Yangından Korunması Hakkında Yön. / Sağlık ve Güvenlik İşaretleri Yön." },
        { no: 8, madde: "Yangın söndürme ekipmanı periyodik kontrol kayıtları", isaret: "", dayanak: "İş Ekipmanları Yön. m.7 / Kontrol periyoduna göre" },
        { no: 9, madde: "Tahliye krokisi ve kaçış yolları planının güncel ve görünür yerde bulunması", isaret: "", dayanak: "Acil Durumlar Yön. / Binaların Yangından Korunması Hakkında Yön." },
        { no: 10, madde: "Destek elemanı ve acil durum ekibi için yedek görevlendirme listesi", isaret: "", dayanak: "6331 s.K. m.3, 11 / Asıl üyenin yokluğunda yerine görevlendirme" },
        { no: 11, madde: "Patlamadan korunma dokümanı (toz, buhar ve gaz patlama riski bulunan alanlar)", isaret: "", dayanak: "Patlamadan Korunma Yön. / Risk değerlendirmesi kapsamında" },
        { no: 12, madde: "Acil durum planı yenileme takvimi (tehlike sınıfına göre 2, 4, 6 yıl)", isaret: "", dayanak: "Acil Durumlar Yön. / Çok tehlikeli 2, tehlikeli 4, az tehlikeli 6 yıl" }
      ]},
      { ad: "BÖLÜM 4 İŞ EKİPMANI, ORTAM VE KİŞİSEL KORUYUCU DONANIM", maddeler: [
        { no: 1, madde: "İş ekipmanı envanteri ve kullanım kılavuzları", isaret: "", dayanak: "İş Ekipmanları Yön. m.4, 5" },
        { no: 2, madde: "Periyodik kontrol raporları (kaldırma, basınç, elektrik tesisatı)", isaret: "", dayanak: "İş Ekipmanları Yön. m.7" },
        { no: 3, madde: "Bakım ve onarım kayıtları", isaret: "", dayanak: "İş Ekipmanları Yön. m.6" },
        { no: 4, madde: "Ortam ölçüm raporları (gürültü, titreşim, toz, kimyasal, aydınlatma, termal konfor)", isaret: "", dayanak: "İş Hijyeni Ölçüm Yön. / Aydınlatma ve titreşim ölçümleri dahil" },
        { no: 5, madde: "Kişisel koruyucu donanım dağıtım ve teslim kayıtları", isaret: "", dayanak: "KKD Yön. m.8" },
        { no: 6, madde: "KKD uygunluk belgesi ve teknik dosya kontrolü", isaret: "", dayanak: "KKD Yön. / 6331 s.K. m.11" },
        { no: 7, madde: "Elektrik tesisatı periyodik kontrol ve topraklama ölçüm kayıtları", isaret: "", dayanak: "İş Ekipmanları Yön. m.7 / Elektrik Tesisatı Yön." },
        { no: 8, madde: "İşyeri bina ve eklentilerinin düzen ve temizliği", isaret: "", dayanak: "İşyeri Bina ve Eklentileri Yön." },
        { no: 9, madde: "Sağlık ve güvenlik işaretlerinin eksiksizliği", isaret: "", dayanak: "Sağlık ve Güvenlik İşaretleri Yön." },
        { no: 10, madde: "Yüksekte çalışma, kapalı alan ve kazı işleri izin kayıtları", isaret: "", dayanak: "6331 s.K. m.23 / İlgili yönetmelikler" },
        { no: 11, madde: "Periyodik kontrol hizmetlerinin İSG-KATİP sözleşmesiyle alınması", isaret: "", dayanak: "İş Ekipmanları Yön. m.7 / İSG-KATİP sözleşmesi (23.12.2025 sonrası)" },
        { no: 12, madde: "Periyodik kontrolü yapan kuruluşun yetkili ve akredite olduğunun doğrulanması", isaret: "", dayanak: "İş Ekipmanları Yön. m.7 / Yetkili kuruluş doğrulaması" },
        { no: 13, madde: "Kimyasal madde envanteri, güvenlik bilgi formları ve mesleki maruziyet sınır değerlerine uygunluk", isaret: "", dayanak: "Kimyasal Maddelerle Çalışmalarda Sağlık ve Güvenlik Önlemleri Yön. / GBF ve SEA takibi" }
      ]},
      { ad: "BÖLÜM 5 EĞİTİM, BİLDİRİM VE KAYIT DÜZENİ", maddeler: [
        { no: 1, madde: "Yıllık eğitim planı ve uygulama takvimi", isaret: "", dayanak: "Eğitimler Yön. m.9" },
        { no: 2, madde: "İşe başlama eğitimi kayıtları (imzalı katılım listeleri)", isaret: "", dayanak: "Eğitimler Yön. m.6 / İşe başlamadan önce" },
        { no: 3, madde: "İşe giriş ve yıllık tazeleme eğitimleri", isaret: "", dayanak: "Eğitimler Yön. m.7 / Tehlike sınıfına göre süre" },
        { no: 4, madde: "İş kazası ve ramak kala kayıtları ile bildirimler", isaret: "", dayanak: "6331 s.K. m.14" },
        { no: 5, madde: "İSG kurulu toplantı tutanakları ve karar takip çizelgesi", isaret: "", dayanak: "İSG Kurulları Yön. m.9, 11" },
        { no: 6, madde: "İşveren ve çalışanların görüş, öneri ve katılım kayıtları", isaret: "", dayanak: "6331 s.K. m.18" },
        { no: 7, madde: "İSG talimatları listesi ve tebellüğ (imza) kayıtları", isaret: "", dayanak: "6331 s.K. m.16" },
        { no: 8, madde: "Dış hizmet ve alt işveren İSG koordinasyon kayıtları", isaret: "", dayanak: "6331 s.K. m.23" },
        { no: 9, madde: "İSG eğitimlerinin tehlike sınıfına göre asgari süre ve içerik yönünden kontrolü", isaret: "", dayanak: "Eğitimler Yön. / Tehlike sınıfına göre asgari süre" },
        { no: 10, madde: "Eğitim kayıtlarının saklanması ve çalışan işten ayrıldığında kayıt suretinin verilmesi", isaret: "", dayanak: "Eğitimler Yön. / Kayıtların saklanması" }
      ]}
    ]
  },
  {
    kod: "GENEL-02", ad: "Yıllık Çalışma Planı (Genel)", kaynak: "Genel şablon — anonim; yıllık plan faaliyetlerini dönemsel kontrol listesi olarak sunar",
    duzenleyen: "", sicilNo: "",
    isyeriAdi: "", asilIsveren: "",
    kontrolTarihi: "", sonrakiKontrol: "",
    eslesme: [],
    genelDegerlendirme: "Anonim genel şablon: faaliyetler yalnız mevzuat periyotlarına göre listelenmiştir; sorumlu, tarih ve durum bilgisi işyerinde doldurulur.",
    bolumler: [
      { ad: "BÖLÜM 1 HER AY YAPILACAK FAALİYETLER", maddeler: [
        { no: 1, madde: "İşyeri saha turu ve uygunsuzluk takibi", isaret: "", dayanak: "İSG Hizmetleri Yön. m.7 / Aylık" },
        { no: 2, madde: "İSG kurulu toplantısı (gerekiyorsa) ve kararların takibi", isaret: "", dayanak: "İSG Kurulları Yön. m.9 / Tehlikeli işyerinde 2 ayda bir" },
        { no: 3, madde: "Ramak kala ve iş kazası kayıtlarının güncellenmesi", isaret: "", dayanak: "6331 s.K. m.14 / Sürekli" },
        { no: 4, madde: "Acil çıkış yolları ve yangın ekipmanı görsel kontrolü", isaret: "", dayanak: "Acil Durumlar Yön. / Aylık" },
        { no: 5, madde: "İSG defterine tespit ve öneri işlenmesi", isaret: "", dayanak: "İSG Hizmetleri Yön. m.7 / Sürekli" },
        { no: 6, madde: "Çalışanların İSG görüş ve önerilerinin toplanması", isaret: "", dayanak: "6331 s.K. m.18 / Sürekli" },
        { no: 7, madde: "İş güvenliği uzmanı ve işyeri hekimi aylık çalışma sürelerinin kaydı ve İSG-KATİP bildirimi", isaret: "", dayanak: "İGU Yön. m.12 / Aylık süre ve bildirim" },
        { no: 8, madde: "Ay içinde işe giren çalışanların işe giriş sağlık muayenesi ve İSG eğitiminin tamamlanması", isaret: "", dayanak: "İşyeri Hekimi Yön. / Eğitimler Yön. m.7 / İşe girişte" },
        { no: 9, madde: "İSG kurulu gündeminin toplantıdan en az 48 saat önce yazılı tebliği", isaret: "", dayanak: "İSG Kurulları Yön. / Toplantıdan en az 48 saat önce" }
      ]},
      { ad: "BÖLÜM 2 ÜÇ AYLIK VE ALTI AYLIK PERİYODİK FAALİYETLER", maddeler: [
        { no: 1, madde: "Elektrik tesisatı ve topraklama ölçüm kontrolü", isaret: "", dayanak: "Elektrik Tesisatı Yön. / Periyodik kontrol" },
        { no: 2, madde: "İş ekipmanı periyodik kontrollerinin planlanması", isaret: "", dayanak: "İş Ekipmanları Yön. m.7" },
        { no: 3, madde: "Ortam ölçümlerinin (gürültü, toz, kimyasal) yenilenmesi", isaret: "", dayanak: "İş Hijyeni Ölçüm Yön. / Risk değerlendirmesine göre" },
        { no: 4, madde: "Kişisel koruyucu donanım ihtiyaç ve teslim güncellemesi", isaret: "", dayanak: "KKD Yön. m.8 / Sürekli" },
        { no: 5, madde: "İSG kurulları kararlarının uygulama takibi", isaret: "", dayanak: "İSG Kurulları Yön. m.11" },
        { no: 6, madde: "İlkyardımcı sayısının korunması ve belge geçerlilik sürelerinin takibi", isaret: "", dayanak: "İlkyardın Yön. / Çalışan sayısına göre ilkyardımcı" },
        { no: 7, madde: "Özel politika gerektiren grupların 6 aylık periyotlu sağlık muayeneleri", isaret: "", dayanak: "İşyeri Hekimi Yön. / 6 aylık periyot" },
        { no: 8, madde: "İş ekipmanı periyodik kontrollerinin İSG-KATİP sözleşmesiyle yetkili kuruluşa yaptırılması", isaret: "", dayanak: "İş Ekipmanları Yön. m.7 / İSG-KATİP sözleşmesi" },
        { no: 9, madde: "Destek elemanı ve acil durum ekibi görevlendirmelerinin güncellenmesi", isaret: "", dayanak: "6331 s.K. m.3, 11 / Görevlendirme güncellemesi" }
      ]},
      { ad: "BÖLÜM 3 YILDA BİR VEYA İKİ KEZ YAPILACAK FAALİYETLER", maddeler: [
        { no: 1, madde: "Risk değerlendirmesinin gözden geçirilmesi ve güncellenmesi", isaret: "", dayanak: "Risk Değ. Yön. m.12 / Değişiklik ve periyot şartı" },
        { no: 2, madde: "Acil durum tatbikatı ve değerlendirme raporu", isaret: "", dayanak: "Acil Durumlar Yön. m.15 / Yılda en az 1" },
        { no: 3, madde: "Çalışanların İSG eğitimlerinin tazelenmesi", isaret: "", dayanak: "Eğitimler Yön. m.7 / Tehlike sınıfına göre" },
        { no: 4, madde: "Yıllık çalışma planının değerlendirilmesi ve yeni yıl planının hazırlanması", isaret: "", dayanak: "İSG Hizmetleri Yön. m.7" },
        { no: 5, madde: "Yıllık değerlendirme raporunun hazırlanması", isaret: "", dayanak: "İSG Hizmetleri Yön. m.7" },
        { no: 6, madde: "Periyodik sağlık muayenelerinin planlanması", isaret: "", dayanak: "İşyeri Hekimi Yön. EK-1" },
        { no: 7, madde: "İSG eğitim performansı ve kaza istatistiklerinin gözden geçirilmesi", isaret: "", dayanak: "6331 s.K. m.14 / Yıllık değerlendirme" },
        { no: 8, madde: "İSG politikası ve talimatlarının güncelliğinin kontrolü", isaret: "", dayanak: "6331 s.K. m.4, 16" },
        { no: 9, madde: "İSG iç yönergesinin yılda bir gözden geçirilmesi", isaret: "", dayanak: "İSG Kurulları Yön. / Yılda bir gözden geçirilir" },
        { no: 10, madde: "Acil durum planının tehlike sınıfına göre yenilenmesi (2, 4, 6 yıl)", isaret: "", dayanak: "Acil Durumlar Yön. / Çok tehlikeli 2, tehlikeli 4, az tehlikeli 6 yıl" },
        { no: 11, madde: "Aylık asgari İGU ve işyeri hekimi sürelerinin tehlike sınıfı ve çalışan sayısına göre yeniden hesaplanması", isaret: "", dayanak: "İGU Yön. m.12 / Tehlike sınıfı ve çalışan sayısına göre aylık süre" }
      ]}
    ]
  }
  ];

  /* ---------- Şablon yardımcıları (salt okunur) ---------- */

  var HARF = {
    'ı': 'i', 'İ': 'i', 'ş': 's', 'Ş': 's', 'ğ': 'g', 'Ğ': 'g',
    'ü': 'u', 'Ü': 'u', 'ö': 'o', 'Ö': 'o', 'ç': 'c', 'Ç': 'c',
    'â': 'a', 'î': 'i', 'û': 'u'
  };

  /* Madde eşleştirmesinde kullanılan anahtar: Türkçe sadeleşir, noktalama düşer. */
  ISG.listeAnahtar = function (metin) {
    return String(metin === undefined || metin === null ? '' : metin)
      .replace(/[\S]/g, function (harf) { return HARF[harf] || harf; })
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  };

  ISG.listeSablonBul = function (kod) {
    var anahtar = ISG.listeAnahtar(kod);
    return SABLONLAR.filter(function (sablon) { return ISG.listeAnahtar(sablon.kod) === anahtar; })[0] || null;
  };

  /* İşyeri adı / kısa adı / sicil numarası ile şablon önerisi. */
  ISG.listeEsleyenSablonlar = function (isyeri) {
    if (!isyeri) { return []; }
    var hedef = [isyeri.ad, isyeri.kisaAd, isyeri.sicilNo].map(ISG.listeAnahtar).filter(Boolean);
    if (!hedef.length) { return []; }
    return SABLONLAR.filter(function (sablon) {
      return (sablon.eslesme || []).some(function (anahtar) {
        var deger = ISG.listeAnahtar(anahtar);
        if (!deger) { return false; }
        return hedef.some(function (h) { return h.indexOf(deger) > -1 || (deger.length > 3 && deger.indexOf(h) > -1); });
      });
    });
  };

  /* Word/Excel işaretini uygulama durumuna çevirir: VAR→var, YOK/GÜNCELLENECEK→eksik,
     K-D ve UYGULANAMAZ→yok (kapsam dışı). Boş işaret incelenmedi kalır. */
  ISG.listeDurumKod = function (isaret) {
    var deger = String(isaret || '').toUpperCase();
    if (deger === 'VAR') { return 'var'; }
    if (deger === 'YOK' || deger === 'GUNCELLENECEK') { return 'eksik'; }
    if (deger === 'KD' || deger === 'K/D' || deger === 'UYGULANAMAZ') { return 'yok'; }
    return 'incelenmedi';
  };

  ISG.listeMaddeSayisi = function (sablon) {
    if (!sablon) { return 0; }
    return (sablon.bolumler || []).reduce(function (toplam, bolum) {
      return toplam + (bolum.maddeler || []).length;
    }, 0);
  };

  /* Şablon maddelerinin işyerinde kaçının zaten açık olduğunu sayar. */
  ISG.listeKarsilastir = function (sablon, dosyalar) {
    var mevcut = {};
    (dosyalar || []).forEach(function (dosya) {
      mevcut[ISG.listeAnahtar(dosya.madde)] = true;
    });
    var toplam = 0, eslesen = 0, eksik = 0;
    (((sablon && sablon.bolumler) || [])).forEach(function (bolum) {
      (bolum.maddeler || []).forEach(function (madde) {
        toplam += 1;
        if (mevcut[ISG.listeAnahtar(madde.madde)]) { eslesen += 1; }
        if (ISG.listeDurumKod(madde.isaret) === 'eksik') { eksik += 1; }
      });
    });
    return { toplam: toplam, mevcut: eslesen, yeni: toplam - eslesen, eksik: eksik };
  };

  /* İşyerine uygulanmış hazır listelerin özeti: hangi şablondan kaç madde
     üretilmiş, bölümlere nasıl dağılmış. "Listeyi geri al" ekranı bu özeti
     kullanır; yanlış işyerine/bölüme eklenen liste tek tek sayılmaz. */
  ISG.listeUygulananOzeti = function (dosyalar) {
    var gruplar = Object.create(null);
    var siralar = [];
    (dosyalar || []).forEach(function (dosya) {
      var kod = dosya && dosya.sablon;
      if (!kod) { return; }
      var ozet = gruplar[kod];
      if (!ozet) {
        ozet = gruplar[kod] = {
          kod: kod,
          ad: (ISG.listeSablonBul(kod) || {}).ad || kod,
          adet: 0,
          bolumler: Object.create(null),
          bolumSirasi: []
        };
        siralar.push(ozet);
      }
      ozet.adet += 1;
      var bolum = dosya.bolum || "Bölüm belirtilmemiş";
      if (!ozet.bolumler[bolum]) {
        ozet.bolumler[bolum] = { ad: bolum, adet: 0 };
        ozet.bolumSirasi.push(bolum);
      }
      ozet.bolumler[bolum].adet += 1;
    });
    siralar.forEach(function (ozet) {
      ozet.bolumler = ozet.bolumSirasi.map(function (ad) { return ozet.bolumler[ad]; });
      delete ozet.bolumSirasi;
    });
    return siralar;
  };

  ISG.KONTROL_LISTESI_SABLONLARI = SABLONLAR;})(window);
