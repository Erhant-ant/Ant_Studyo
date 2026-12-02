// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Turkish (`tr`).
class AppLocalizationsTr extends AppLocalizations {
  AppLocalizationsTr([String locale = 'tr']) : super(locale);

  @override
  String get appTitle => 'Ant Audio Converter';

  @override
  String get brandName => 'Ant Studyo';

  @override
  String get brandTagline => 'Yerel Medya Dönüştürme Stüdyosu';

  @override
  String get navDashboard => 'Ana Sayfa';

  @override
  String get navConverter => 'MP3 Dönüştürücü';

  @override
  String get navBatch => 'Toplu Dönüştürme';

  @override
  String get navPlaylists => 'Oynatma Listeleri';

  @override
  String get navLibrary => 'Müzik Kütüphanem';

  @override
  String get navQueue => 'İşlem Kuyruğu';

  @override
  String get navUsb => 'USB Yöneticisi';

  @override
  String get navHistory => 'Geçmiş';

  @override
  String get navSettings => 'Ayarlar';

  @override
  String get navSystem => 'Sistem Durumu';

  @override
  String get collapseSidebar => 'Menüyü Daralt';

  @override
  String get expandSidebar => 'Menüyü Genişlet';

  @override
  String get backendConnected => 'Backend Bağlı';

  @override
  String get backendDisconnected => 'Bağlantı Yok';

  @override
  String get ffmpegReady => 'FFmpeg Hazır';

  @override
  String get ffmpegMissing => 'FFmpeg Eksik';

  @override
  String get statTotalConverted => 'Dönüştürülen Dosya';

  @override
  String get statArchiveSize => 'Arşiv Boyutu';

  @override
  String get statFreeDisk => 'Boş Disk Alanı';

  @override
  String get statUsbDrives => 'Bağlı USB Bellek';

  @override
  String get urlLabel => 'Video veya Oynatma Listesi Bağlantısı';

  @override
  String get urlHint => 'https://www.youtube.com/watch?v=... veya youtu.be/...';

  @override
  String get paste => 'Yapıştır';

  @override
  String get analyze => 'Analiz Et';

  @override
  String get analyzing => 'Analiz ediliyor...';

  @override
  String get pickLocalFile => 'Yerel Dosya Seç';

  @override
  String get dropZoneTitle =>
      'Video veya ses dosyalarını buraya sürükleyip bırakın';

  @override
  String get dropZoneSubtitle =>
      'MP4, MKV, WEBM, MOV, WAV, FLAC, M4A, MP3 desteklenir • İnternet olmadan yerel dönüştürme';

  @override
  String get outputFormat => 'Çıktı Formatı';

  @override
  String get audioQuality => 'Ses Kalitesi';

  @override
  String get outputFolder => 'Kayıt Klasörü';

  @override
  String get changeFolder => 'Klasör Seç';

  @override
  String get convertAndSave => 'Dönüştür ve Kaydet';

  @override
  String get addToQueue => 'Kuyruğa Ekle';

  @override
  String get activeJobs => 'Aktif İşlemler';

  @override
  String get recentCompleted => 'Son Tamamlananlar';

  @override
  String get noActiveJobs => 'Şu anda çalışan bir işlem yok.';

  @override
  String get noRecentCompleted =>
      'Henüz tamamlanmış bir dönüştürme bulunmuyor.';

  @override
  String get alreadyConverted => 'Daha önce dönüştürüldü';

  @override
  String get estimatedSize => 'Tahmini Boyut';

  @override
  String get approx => 'yaklaşık';

  @override
  String get channelOrArtist => 'Kanal / Sanatçı';

  @override
  String get duration => 'Süre';

  @override
  String get videoId => 'Video ID';

  @override
  String get availableFormats => 'Mevcut Ses Akışları';

  @override
  String get carAudioMode => 'Car Audio Compatibility (Araç Uyumluluğu)';

  @override
  String get carAudioSubtitle =>
      'MP3 CBR • 44.1 kHz • Stereo • ID3v2.3 + ID3v1';

  @override
  String get normalizeAudio => 'Ses Normalizasyonu (EBU R128)';

  @override
  String get removeSilence => 'Baş/Son Sessizliği Kırp';

  @override
  String get trimRange => 'Zaman Aralığı Kırpma (sn)';

  @override
  String get trimStart => 'Başlangıç (sn)';

  @override
  String get trimEnd => 'Bitiş (sn)';

  @override
  String get sampleRate => 'Örnekleme Hızı';

  @override
  String get channels => 'Kanal Sayısı';

  @override
  String get auto => 'Otomatik';

  @override
  String get mono => 'Mono (1)';

  @override
  String get stereo => 'Stereo (2)';

  @override
  String get bitrateMode => 'Bitrate Modu';

  @override
  String get embedCover => 'Albüm Kapağını Göm';

  @override
  String get stripCover => 'Albüm Kapağını Kaldır';

  @override
  String get id3v1Tag => 'ID3v1 Etiketi Ekle';

  @override
  String get asciiFilenames => 'ASCII Dosya Adı (Eski Teypler)';

  @override
  String get filenameTemplate => 'Dosya Adı Şablonu';

  @override
  String get duplicateBehavior => 'Aynı Dosya Varsa';

  @override
  String get dupRename => 'Yeniden Adlandır ((2))';

  @override
  String get dupSkip => 'Atla';

  @override
  String get dupOverwrite => 'Üzerine Yaz';

  @override
  String get metadataSection => 'Metadata Bilgileri';

  @override
  String get metaTitle => 'Şarkı Adı';

  @override
  String get metaArtist => 'Sanatçı';

  @override
  String get metaAlbum => 'Albüm';

  @override
  String get metaAlbumArtist => 'Albüm Sanatçısı';

  @override
  String get metaTrackNumber => 'Parça No';

  @override
  String get metaYear => 'Yayın Yılı';

  @override
  String get metaGenre => 'Müzik Türü';

  @override
  String get batchUrlsLabel => 'Her satıra bir bağlantı yapıştırın';

  @override
  String get batchUrlsHint =>
      'https://www.youtube.com/watch?v=...\nhttps://youtu.be/...';

  @override
  String get analyzeAll => 'Tümünü Analiz Et';

  @override
  String get convertNow => 'Kuyruğa Ekle ve Dönüştür';

  @override
  String get clearAll => 'Tümünü Temizle';

  @override
  String get createFolder => 'Yeni Klasör';

  @override
  String get folderName => 'Klasör Adı';

  @override
  String get selectAll => 'Tümünü Seç';

  @override
  String get deselectAll => 'Seçimi Kaldır';

  @override
  String get skipConverted => 'Daha önce dönüştürülenleri atla';

  @override
  String get queueSelected => 'Seçilenleri Kuyruğa Ekle';

  @override
  String get exportZip => 'Seçilenleri ZIP İndir';

  @override
  String get batchReportTitle => 'Toplu İşlem Raporu';

  @override
  String queuedCount(int count) {
    return '$count kuyruğa eklendi';
  }

  @override
  String skippedCount(int count) {
    return '$count atlandı';
  }

  @override
  String failedCount(int count) {
    return '$count başarısız';
  }

  @override
  String get queueEmptyTitle => 'İşlem kuyruğu boş';

  @override
  String get queueEmptySubtitle =>
      'Yeni bir video bağlantısı veya yerel medya dosyası ekleyerek başlayın.';

  @override
  String get cancelJob => 'İptal Et';

  @override
  String get retryJob => 'Yeniden Dene';

  @override
  String get clearFinished => 'Bitenleri Temizle';

  @override
  String get moveUp => 'Yukarı Taşı';

  @override
  String get moveDown => 'Aşağı Taşı';

  @override
  String get statusPending => 'Bekliyor';

  @override
  String get statusAnalyzing => 'Analiz Ediliyor';

  @override
  String get statusDownloading => 'İndiriliyor';

  @override
  String get statusConverting => 'Dönüştürülüyor';

  @override
  String get statusWritingMetadata => 'Etiket Yazılıyor';

  @override
  String get statusVerifying => 'FFprobe Doğrulama';

  @override
  String get statusCompleted => 'Tamamlandı';

  @override
  String get statusFailed => 'Başarısız';

  @override
  String get statusCancelled => 'İptal Edildi';

  @override
  String get statusInterrupted => 'Yarıda Kaldı';

  @override
  String get librarySearchHint => 'Şarkı, sanatçı veya albüm ara...';

  @override
  String get filterArtist => 'Sanatçı';

  @override
  String get filterAlbum => 'Albüm';

  @override
  String get filterFormat => 'Format';

  @override
  String get filterFavorites => 'Yalnızca Favoriler';

  @override
  String get filterDuplicates => 'Yinelenenler';

  @override
  String get sortDate => 'Tarih';

  @override
  String get sortTitle => 'Ad';

  @override
  String get sortArtist => 'Sanatçı';

  @override
  String get sortSize => 'Boyut';

  @override
  String get sortBitrate => 'Kalite';

  @override
  String get listView => 'Liste Görünümü';

  @override
  String get gridView => 'Izgara Görünümü';

  @override
  String get playTrack => 'Oynat';

  @override
  String get editMetadata => 'Metadata Düzenle';

  @override
  String get renameFile => 'Yeniden Adlandır';

  @override
  String get openFolder => 'Klasörü Aç';

  @override
  String get downloadFile => 'İndir';

  @override
  String get sendToUsb => 'USB\'ye Aktar';

  @override
  String get addToPlaylist => 'Listeye Ekle';

  @override
  String get moveToTrash => 'Çöp Kutusuna Gönder';

  @override
  String get deletePermanent => 'Kalıcı Olarak Sil';

  @override
  String get removeRecordOnly => 'Kayıp Kaydı Kaldır';

  @override
  String get fileMissingBadge => 'Dosya Bulunamadı';

  @override
  String get duplicateBadge => 'Yinelenen';

  @override
  String get confirmPermanentDeleteTitle => 'Kalıcı Dosya Silme Onayı';

  @override
  String get confirmPermanentDeleteBody =>
      'Bu işlem ses dosyasını diskten geri dönüşümsüz olarak silecektir. Devam etmek istiyor musunuz?';

  @override
  String get confirm => 'Onayla';

  @override
  String get cancel => 'Vazgeç';

  @override
  String get save => 'Kaydet';

  @override
  String get close => 'Kapat';

  @override
  String get refresh => 'Yenile';

  @override
  String get libraryEmptyTitle => 'Müzik kütüphaneniz henüz boş';

  @override
  String get libraryEmptySubtitle =>
      'Dönüştürdüğünüz şarkılar burada albüm kapağı, etiket ve oynatıcı desteğiyle listelenir.';

  @override
  String get playlistsCreate => 'Yeni Oynatma Listesi';

  @override
  String get playlistName => 'Liste Adı';

  @override
  String get playlistDescription => 'Açıklama (İsteğe bağlı)';

  @override
  String get exportM3u => 'M3U Dışa Aktar';

  @override
  String get usbDrivesTitle => 'Bağlı USB Bellekler';

  @override
  String get usbNoDrives => 'Takılı çıkarılabilir USB bellek bulunamadı.';

  @override
  String get usbTransferOptions => 'Aktarım Seçenekleri';

  @override
  String get usbFolderRoot => 'Ana Dizine Aktar';

  @override
  String get usbFolderArtist => 'Sanatçı Klasörlerine Ayır';

  @override
  String get usbFolderAlbum => 'Sanatçı / Albüm Klasörleri';

  @override
  String get usbFolderCustom => 'Özel Klasör Oluştur';

  @override
  String get usbCustomFolderName => 'Özel Klasör Adı';

  @override
  String get usbNumberTracks => 'Seçilen Sıraya Göre Numaralandır (001 - ...)';

  @override
  String get usbCreateM3u => 'USB İçine M3U Oynatma Listesi Oluştur';

  @override
  String get usbVerifyChecksum => 'Aktarım Sonrası SHA-256 Doğrulaması';

  @override
  String get usbConfirmOverwrite =>
      'Mevcut dosyaların üzerine yazmayı onaylıyorum';

  @override
  String get usbStartTransfer => 'Seçilen Şarkıları USB\'ye Kopyala';

  @override
  String get usbHistoryTitle => 'USB Aktarım Geçmişi';

  @override
  String get historyEmpty => 'Henüz işlem geçmişi kaydı bulunmuyor.';

  @override
  String get settingsLanguage => 'Uygulama Dili';

  @override
  String get settingsTheme => 'Tema Modu';

  @override
  String get themeDark => 'Koyu Mod';

  @override
  String get themeLight => 'Açık Mod';

  @override
  String get themeSystem => 'Sistem';

  @override
  String get settingsConcurrency => 'Eşzamanlı İşlem Sayısı';

  @override
  String get settingsWriteMetadata => 'Otomatik Metadata Kaydet';

  @override
  String get settingsNotify => 'Tamamlanan İşlem Bildirimleri';

  @override
  String get settingsAutoCleanTemp => 'Geçici Çalışma Dosyalarını Temizle';

  @override
  String get settingsParseArtist => 'Video Başlığından Sanatçı/Şarkı Ayır';

  @override
  String get settingsRetentionDays =>
      'Geçmiş Saklama Süresi (Gün, 0 = Süresiz)';

  @override
  String get settingsReset => 'Varsayılanlara Sıfırla';

  @override
  String get systemToolsTitle => 'Bağımlılıklar ve Sürümler';

  @override
  String get systemResourcesTitle => 'Sistem Kaynakları';

  @override
  String get systemBackupTitle => 'Veritabanı Yedekleme ve Geri Yükleme';

  @override
  String get createBackup => 'Yedek Oluştur';

  @override
  String get restoreBackup => 'Geri Yükle';

  @override
  String get checkUpdates => 'Güncellemeleri Denetle';

  @override
  String get updateTool => 'Güncelle';

  @override
  String get rollbackTool => 'Önceki Sürüme Dön';

  @override
  String get playerNoTrack => 'Oynatılan parça yok';

  @override
  String get playerShuffle => 'Karışık Çal';

  @override
  String get playerRepeat => 'Tekrarla';

  @override
  String get errUrlInvalid =>
      'Geçersiz veya hatalı biçimlendirilmiş YouTube bağlantısı.';

  @override
  String get errUrlUnsupported => 'Bu bağlantı veya alan adı desteklenmiyor.';

  @override
  String get errUrlSsrf =>
      'Güvenlik politikası gereği yerel ağ veya IP adreslerine erişim engellendi.';

  @override
  String get errAccessRestricted =>
      'Bu içerik özel veya oturum açma gerektiriyor. Erişim kısıtlamaları aşılmaz.';

  @override
  String get errAgeRestricted =>
      'Bu içerik yaş kısıtlamalıdır ve kimlik doğrulaması gerektirir.';

  @override
  String get errMembersOnly => 'Bu içerik yalnızca kanal üyelerine açıktır.';

  @override
  String get errGeoRestricted =>
      'Bu içerik bulunduğunuz bölgede kullanılamıyor.';

  @override
  String get errUnavailable => 'Video kullanılamıyor veya kaldırılmış.';

  @override
  String get errLiveNotSupported =>
      'Canlı yayınlar dönüştürme için desteklenmiyor.';

  @override
  String get errNetwork =>
      'Ağ bağlantısı kurulamadı veya zaman aşımına uğradı.';

  @override
  String get errDiskFull => 'Hedef diskte yeterli boş alan yok.';

  @override
  String get errFfmpegMissing =>
      'FFmpeg/FFprobe ikili dosyası bulunamadı. Sistem Durumu veya kurulumu kontrol edin.';

  @override
  String get errMediaCorrupt =>
      'Medya dosyası bozuk veya geçerli bir ses akışı içermiyor.';

  @override
  String get errForbiddenDir =>
      'Sistem veya uygulama kaynak dizinlerine yazmaya izin verilmez.';

  @override
  String get errDirNotWritable =>
      'Seçilen klasöre yazma izni yok veya erişilemiyor.';

  @override
  String get errDirNotFound => 'Seçilen klasör diskte bulunamadı.';

  @override
  String get errInvalidOutputDir => 'Geçersiz kayıt klasörü yolu.';

  @override
  String get errPlaylistRequiresBatch =>
      'Oynatma listeleri için Toplu Dönüştürme ekranını kullanın.';

  @override
  String get errFat32Limit => 'Dosya FAT32 4 GB sınırını aşıyor.';

  @override
  String get errUsbDisconnected =>
      'Aktarım sırasında USB bellek bağlantısı kesildi.';

  @override
  String get errGeneric => 'Beklenmeyen bir hata oluştu.';
}
