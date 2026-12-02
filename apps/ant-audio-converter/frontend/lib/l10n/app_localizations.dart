import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_tr.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('tr'),
  ];

  /// No description provided for @appTitle.
  ///
  /// In tr, this message translates to:
  /// **'Ant Audio Converter'**
  String get appTitle;

  /// No description provided for @brandName.
  ///
  /// In tr, this message translates to:
  /// **'Ant Studyo'**
  String get brandName;

  /// No description provided for @brandTagline.
  ///
  /// In tr, this message translates to:
  /// **'Yerel Medya Dönüştürme Stüdyosu'**
  String get brandTagline;

  /// No description provided for @navDashboard.
  ///
  /// In tr, this message translates to:
  /// **'Ana Sayfa'**
  String get navDashboard;

  /// No description provided for @navConverter.
  ///
  /// In tr, this message translates to:
  /// **'MP3 Dönüştürücü'**
  String get navConverter;

  /// No description provided for @navBatch.
  ///
  /// In tr, this message translates to:
  /// **'Toplu Dönüştürme'**
  String get navBatch;

  /// No description provided for @navPlaylists.
  ///
  /// In tr, this message translates to:
  /// **'Oynatma Listeleri'**
  String get navPlaylists;

  /// No description provided for @navLibrary.
  ///
  /// In tr, this message translates to:
  /// **'Müzik Kütüphanem'**
  String get navLibrary;

  /// No description provided for @navQueue.
  ///
  /// In tr, this message translates to:
  /// **'İşlem Kuyruğu'**
  String get navQueue;

  /// No description provided for @navUsb.
  ///
  /// In tr, this message translates to:
  /// **'USB Yöneticisi'**
  String get navUsb;

  /// No description provided for @navHistory.
  ///
  /// In tr, this message translates to:
  /// **'Geçmiş'**
  String get navHistory;

  /// No description provided for @navSettings.
  ///
  /// In tr, this message translates to:
  /// **'Ayarlar'**
  String get navSettings;

  /// No description provided for @navSystem.
  ///
  /// In tr, this message translates to:
  /// **'Sistem Durumu'**
  String get navSystem;

  /// No description provided for @collapseSidebar.
  ///
  /// In tr, this message translates to:
  /// **'Menüyü Daralt'**
  String get collapseSidebar;

  /// No description provided for @expandSidebar.
  ///
  /// In tr, this message translates to:
  /// **'Menüyü Genişlet'**
  String get expandSidebar;

  /// No description provided for @backendConnected.
  ///
  /// In tr, this message translates to:
  /// **'Backend Bağlı'**
  String get backendConnected;

  /// No description provided for @backendDisconnected.
  ///
  /// In tr, this message translates to:
  /// **'Bağlantı Yok'**
  String get backendDisconnected;

  /// No description provided for @ffmpegReady.
  ///
  /// In tr, this message translates to:
  /// **'FFmpeg Hazır'**
  String get ffmpegReady;

  /// No description provided for @ffmpegMissing.
  ///
  /// In tr, this message translates to:
  /// **'FFmpeg Eksik'**
  String get ffmpegMissing;

  /// No description provided for @statTotalConverted.
  ///
  /// In tr, this message translates to:
  /// **'Dönüştürülen Dosya'**
  String get statTotalConverted;

  /// No description provided for @statArchiveSize.
  ///
  /// In tr, this message translates to:
  /// **'Arşiv Boyutu'**
  String get statArchiveSize;

  /// No description provided for @statFreeDisk.
  ///
  /// In tr, this message translates to:
  /// **'Boş Disk Alanı'**
  String get statFreeDisk;

  /// No description provided for @statUsbDrives.
  ///
  /// In tr, this message translates to:
  /// **'Bağlı USB Bellek'**
  String get statUsbDrives;

  /// No description provided for @urlLabel.
  ///
  /// In tr, this message translates to:
  /// **'Video veya Oynatma Listesi Bağlantısı'**
  String get urlLabel;

  /// No description provided for @urlHint.
  ///
  /// In tr, this message translates to:
  /// **'https://www.youtube.com/watch?v=... veya youtu.be/...'**
  String get urlHint;

  /// No description provided for @paste.
  ///
  /// In tr, this message translates to:
  /// **'Yapıştır'**
  String get paste;

  /// No description provided for @analyze.
  ///
  /// In tr, this message translates to:
  /// **'Analiz Et'**
  String get analyze;

  /// No description provided for @analyzing.
  ///
  /// In tr, this message translates to:
  /// **'Analiz ediliyor...'**
  String get analyzing;

  /// No description provided for @pickLocalFile.
  ///
  /// In tr, this message translates to:
  /// **'Yerel Dosya Seç'**
  String get pickLocalFile;

  /// No description provided for @dropZoneTitle.
  ///
  /// In tr, this message translates to:
  /// **'Video veya ses dosyalarını buraya sürükleyip bırakın'**
  String get dropZoneTitle;

  /// No description provided for @dropZoneSubtitle.
  ///
  /// In tr, this message translates to:
  /// **'MP4, MKV, WEBM, MOV, WAV, FLAC, M4A, MP3 desteklenir • İnternet olmadan yerel dönüştürme'**
  String get dropZoneSubtitle;

  /// No description provided for @outputFormat.
  ///
  /// In tr, this message translates to:
  /// **'Çıktı Formatı'**
  String get outputFormat;

  /// No description provided for @audioQuality.
  ///
  /// In tr, this message translates to:
  /// **'Ses Kalitesi'**
  String get audioQuality;

  /// No description provided for @outputFolder.
  ///
  /// In tr, this message translates to:
  /// **'Kayıt Klasörü'**
  String get outputFolder;

  /// No description provided for @changeFolder.
  ///
  /// In tr, this message translates to:
  /// **'Klasör Seç'**
  String get changeFolder;

  /// No description provided for @convertAndSave.
  ///
  /// In tr, this message translates to:
  /// **'Dönüştür ve Kaydet'**
  String get convertAndSave;

  /// No description provided for @addToQueue.
  ///
  /// In tr, this message translates to:
  /// **'Kuyruğa Ekle'**
  String get addToQueue;

  /// No description provided for @activeJobs.
  ///
  /// In tr, this message translates to:
  /// **'Aktif İşlemler'**
  String get activeJobs;

  /// No description provided for @recentCompleted.
  ///
  /// In tr, this message translates to:
  /// **'Son Tamamlananlar'**
  String get recentCompleted;

  /// No description provided for @noActiveJobs.
  ///
  /// In tr, this message translates to:
  /// **'Şu anda çalışan bir işlem yok.'**
  String get noActiveJobs;

  /// No description provided for @noRecentCompleted.
  ///
  /// In tr, this message translates to:
  /// **'Henüz tamamlanmış bir dönüştürme bulunmuyor.'**
  String get noRecentCompleted;

  /// No description provided for @alreadyConverted.
  ///
  /// In tr, this message translates to:
  /// **'Daha önce dönüştürüldü'**
  String get alreadyConverted;

  /// No description provided for @estimatedSize.
  ///
  /// In tr, this message translates to:
  /// **'Tahmini Boyut'**
  String get estimatedSize;

  /// No description provided for @approx.
  ///
  /// In tr, this message translates to:
  /// **'yaklaşık'**
  String get approx;

  /// No description provided for @channelOrArtist.
  ///
  /// In tr, this message translates to:
  /// **'Kanal / Sanatçı'**
  String get channelOrArtist;

  /// No description provided for @duration.
  ///
  /// In tr, this message translates to:
  /// **'Süre'**
  String get duration;

  /// No description provided for @videoId.
  ///
  /// In tr, this message translates to:
  /// **'Video ID'**
  String get videoId;

  /// No description provided for @availableFormats.
  ///
  /// In tr, this message translates to:
  /// **'Mevcut Ses Akışları'**
  String get availableFormats;

  /// No description provided for @carAudioMode.
  ///
  /// In tr, this message translates to:
  /// **'Car Audio Compatibility (Araç Uyumluluğu)'**
  String get carAudioMode;

  /// No description provided for @carAudioSubtitle.
  ///
  /// In tr, this message translates to:
  /// **'MP3 CBR • 44.1 kHz • Stereo • ID3v2.3 + ID3v1'**
  String get carAudioSubtitle;

  /// No description provided for @normalizeAudio.
  ///
  /// In tr, this message translates to:
  /// **'Ses Normalizasyonu (EBU R128)'**
  String get normalizeAudio;

  /// No description provided for @removeSilence.
  ///
  /// In tr, this message translates to:
  /// **'Baş/Son Sessizliği Kırp'**
  String get removeSilence;

  /// No description provided for @trimRange.
  ///
  /// In tr, this message translates to:
  /// **'Zaman Aralığı Kırpma (sn)'**
  String get trimRange;

  /// No description provided for @trimStart.
  ///
  /// In tr, this message translates to:
  /// **'Başlangıç (sn)'**
  String get trimStart;

  /// No description provided for @trimEnd.
  ///
  /// In tr, this message translates to:
  /// **'Bitiş (sn)'**
  String get trimEnd;

  /// No description provided for @sampleRate.
  ///
  /// In tr, this message translates to:
  /// **'Örnekleme Hızı'**
  String get sampleRate;

  /// No description provided for @channels.
  ///
  /// In tr, this message translates to:
  /// **'Kanal Sayısı'**
  String get channels;

  /// No description provided for @auto.
  ///
  /// In tr, this message translates to:
  /// **'Otomatik'**
  String get auto;

  /// No description provided for @mono.
  ///
  /// In tr, this message translates to:
  /// **'Mono (1)'**
  String get mono;

  /// No description provided for @stereo.
  ///
  /// In tr, this message translates to:
  /// **'Stereo (2)'**
  String get stereo;

  /// No description provided for @bitrateMode.
  ///
  /// In tr, this message translates to:
  /// **'Bitrate Modu'**
  String get bitrateMode;

  /// No description provided for @embedCover.
  ///
  /// In tr, this message translates to:
  /// **'Albüm Kapağını Göm'**
  String get embedCover;

  /// No description provided for @stripCover.
  ///
  /// In tr, this message translates to:
  /// **'Albüm Kapağını Kaldır'**
  String get stripCover;

  /// No description provided for @id3v1Tag.
  ///
  /// In tr, this message translates to:
  /// **'ID3v1 Etiketi Ekle'**
  String get id3v1Tag;

  /// No description provided for @asciiFilenames.
  ///
  /// In tr, this message translates to:
  /// **'ASCII Dosya Adı (Eski Teypler)'**
  String get asciiFilenames;

  /// No description provided for @filenameTemplate.
  ///
  /// In tr, this message translates to:
  /// **'Dosya Adı Şablonu'**
  String get filenameTemplate;

  /// No description provided for @duplicateBehavior.
  ///
  /// In tr, this message translates to:
  /// **'Aynı Dosya Varsa'**
  String get duplicateBehavior;

  /// No description provided for @dupRename.
  ///
  /// In tr, this message translates to:
  /// **'Yeniden Adlandır ((2))'**
  String get dupRename;

  /// No description provided for @dupSkip.
  ///
  /// In tr, this message translates to:
  /// **'Atla'**
  String get dupSkip;

  /// No description provided for @dupOverwrite.
  ///
  /// In tr, this message translates to:
  /// **'Üzerine Yaz'**
  String get dupOverwrite;

  /// No description provided for @metadataSection.
  ///
  /// In tr, this message translates to:
  /// **'Metadata Bilgileri'**
  String get metadataSection;

  /// No description provided for @metaTitle.
  ///
  /// In tr, this message translates to:
  /// **'Şarkı Adı'**
  String get metaTitle;

  /// No description provided for @metaArtist.
  ///
  /// In tr, this message translates to:
  /// **'Sanatçı'**
  String get metaArtist;

  /// No description provided for @metaAlbum.
  ///
  /// In tr, this message translates to:
  /// **'Albüm'**
  String get metaAlbum;

  /// No description provided for @metaAlbumArtist.
  ///
  /// In tr, this message translates to:
  /// **'Albüm Sanatçısı'**
  String get metaAlbumArtist;

  /// No description provided for @metaTrackNumber.
  ///
  /// In tr, this message translates to:
  /// **'Parça No'**
  String get metaTrackNumber;

  /// No description provided for @metaYear.
  ///
  /// In tr, this message translates to:
  /// **'Yayın Yılı'**
  String get metaYear;

  /// No description provided for @metaGenre.
  ///
  /// In tr, this message translates to:
  /// **'Müzik Türü'**
  String get metaGenre;

  /// No description provided for @batchUrlsLabel.
  ///
  /// In tr, this message translates to:
  /// **'Her satıra bir bağlantı yapıştırın'**
  String get batchUrlsLabel;

  /// No description provided for @batchUrlsHint.
  ///
  /// In tr, this message translates to:
  /// **'https://www.youtube.com/watch?v=...\nhttps://youtu.be/...'**
  String get batchUrlsHint;

  /// No description provided for @analyzeAll.
  ///
  /// In tr, this message translates to:
  /// **'Tümünü Analiz Et'**
  String get analyzeAll;

  /// No description provided for @convertNow.
  ///
  /// In tr, this message translates to:
  /// **'Kuyruğa Ekle ve Dönüştür'**
  String get convertNow;

  /// No description provided for @clearAll.
  ///
  /// In tr, this message translates to:
  /// **'Tümünü Temizle'**
  String get clearAll;

  /// No description provided for @createFolder.
  ///
  /// In tr, this message translates to:
  /// **'Yeni Klasör'**
  String get createFolder;

  /// No description provided for @folderName.
  ///
  /// In tr, this message translates to:
  /// **'Klasör Adı'**
  String get folderName;

  /// No description provided for @selectAll.
  ///
  /// In tr, this message translates to:
  /// **'Tümünü Seç'**
  String get selectAll;

  /// No description provided for @deselectAll.
  ///
  /// In tr, this message translates to:
  /// **'Seçimi Kaldır'**
  String get deselectAll;

  /// No description provided for @skipConverted.
  ///
  /// In tr, this message translates to:
  /// **'Daha önce dönüştürülenleri atla'**
  String get skipConverted;

  /// No description provided for @queueSelected.
  ///
  /// In tr, this message translates to:
  /// **'Seçilenleri Kuyruğa Ekle'**
  String get queueSelected;

  /// No description provided for @exportZip.
  ///
  /// In tr, this message translates to:
  /// **'Seçilenleri ZIP İndir'**
  String get exportZip;

  /// No description provided for @batchReportTitle.
  ///
  /// In tr, this message translates to:
  /// **'Toplu İşlem Raporu'**
  String get batchReportTitle;

  /// No description provided for @queuedCount.
  ///
  /// In tr, this message translates to:
  /// **'{count} kuyruğa eklendi'**
  String queuedCount(int count);

  /// No description provided for @skippedCount.
  ///
  /// In tr, this message translates to:
  /// **'{count} atlandı'**
  String skippedCount(int count);

  /// No description provided for @failedCount.
  ///
  /// In tr, this message translates to:
  /// **'{count} başarısız'**
  String failedCount(int count);

  /// No description provided for @queueEmptyTitle.
  ///
  /// In tr, this message translates to:
  /// **'İşlem kuyruğu boş'**
  String get queueEmptyTitle;

  /// No description provided for @queueEmptySubtitle.
  ///
  /// In tr, this message translates to:
  /// **'Yeni bir video bağlantısı veya yerel medya dosyası ekleyerek başlayın.'**
  String get queueEmptySubtitle;

  /// No description provided for @cancelJob.
  ///
  /// In tr, this message translates to:
  /// **'İptal Et'**
  String get cancelJob;

  /// No description provided for @retryJob.
  ///
  /// In tr, this message translates to:
  /// **'Yeniden Dene'**
  String get retryJob;

  /// No description provided for @clearFinished.
  ///
  /// In tr, this message translates to:
  /// **'Bitenleri Temizle'**
  String get clearFinished;

  /// No description provided for @moveUp.
  ///
  /// In tr, this message translates to:
  /// **'Yukarı Taşı'**
  String get moveUp;

  /// No description provided for @moveDown.
  ///
  /// In tr, this message translates to:
  /// **'Aşağı Taşı'**
  String get moveDown;

  /// No description provided for @statusPending.
  ///
  /// In tr, this message translates to:
  /// **'Bekliyor'**
  String get statusPending;

  /// No description provided for @statusAnalyzing.
  ///
  /// In tr, this message translates to:
  /// **'Analiz Ediliyor'**
  String get statusAnalyzing;

  /// No description provided for @statusDownloading.
  ///
  /// In tr, this message translates to:
  /// **'İndiriliyor'**
  String get statusDownloading;

  /// No description provided for @statusConverting.
  ///
  /// In tr, this message translates to:
  /// **'Dönüştürülüyor'**
  String get statusConverting;

  /// No description provided for @statusWritingMetadata.
  ///
  /// In tr, this message translates to:
  /// **'Etiket Yazılıyor'**
  String get statusWritingMetadata;

  /// No description provided for @statusVerifying.
  ///
  /// In tr, this message translates to:
  /// **'FFprobe Doğrulama'**
  String get statusVerifying;

  /// No description provided for @statusCompleted.
  ///
  /// In tr, this message translates to:
  /// **'Tamamlandı'**
  String get statusCompleted;

  /// No description provided for @statusFailed.
  ///
  /// In tr, this message translates to:
  /// **'Başarısız'**
  String get statusFailed;

  /// No description provided for @statusCancelled.
  ///
  /// In tr, this message translates to:
  /// **'İptal Edildi'**
  String get statusCancelled;

  /// No description provided for @statusInterrupted.
  ///
  /// In tr, this message translates to:
  /// **'Yarıda Kaldı'**
  String get statusInterrupted;

  /// No description provided for @librarySearchHint.
  ///
  /// In tr, this message translates to:
  /// **'Şarkı, sanatçı veya albüm ara...'**
  String get librarySearchHint;

  /// No description provided for @filterArtist.
  ///
  /// In tr, this message translates to:
  /// **'Sanatçı'**
  String get filterArtist;

  /// No description provided for @filterAlbum.
  ///
  /// In tr, this message translates to:
  /// **'Albüm'**
  String get filterAlbum;

  /// No description provided for @filterFormat.
  ///
  /// In tr, this message translates to:
  /// **'Format'**
  String get filterFormat;

  /// No description provided for @filterFavorites.
  ///
  /// In tr, this message translates to:
  /// **'Yalnızca Favoriler'**
  String get filterFavorites;

  /// No description provided for @filterDuplicates.
  ///
  /// In tr, this message translates to:
  /// **'Yinelenenler'**
  String get filterDuplicates;

  /// No description provided for @sortDate.
  ///
  /// In tr, this message translates to:
  /// **'Tarih'**
  String get sortDate;

  /// No description provided for @sortTitle.
  ///
  /// In tr, this message translates to:
  /// **'Ad'**
  String get sortTitle;

  /// No description provided for @sortArtist.
  ///
  /// In tr, this message translates to:
  /// **'Sanatçı'**
  String get sortArtist;

  /// No description provided for @sortSize.
  ///
  /// In tr, this message translates to:
  /// **'Boyut'**
  String get sortSize;

  /// No description provided for @sortBitrate.
  ///
  /// In tr, this message translates to:
  /// **'Kalite'**
  String get sortBitrate;

  /// No description provided for @listView.
  ///
  /// In tr, this message translates to:
  /// **'Liste Görünümü'**
  String get listView;

  /// No description provided for @gridView.
  ///
  /// In tr, this message translates to:
  /// **'Izgara Görünümü'**
  String get gridView;

  /// No description provided for @playTrack.
  ///
  /// In tr, this message translates to:
  /// **'Oynat'**
  String get playTrack;

  /// No description provided for @editMetadata.
  ///
  /// In tr, this message translates to:
  /// **'Metadata Düzenle'**
  String get editMetadata;

  /// No description provided for @renameFile.
  ///
  /// In tr, this message translates to:
  /// **'Yeniden Adlandır'**
  String get renameFile;

  /// No description provided for @openFolder.
  ///
  /// In tr, this message translates to:
  /// **'Klasörü Aç'**
  String get openFolder;

  /// No description provided for @downloadFile.
  ///
  /// In tr, this message translates to:
  /// **'İndir'**
  String get downloadFile;

  /// No description provided for @sendToUsb.
  ///
  /// In tr, this message translates to:
  /// **'USB\'ye Aktar'**
  String get sendToUsb;

  /// No description provided for @addToPlaylist.
  ///
  /// In tr, this message translates to:
  /// **'Listeye Ekle'**
  String get addToPlaylist;

  /// No description provided for @moveToTrash.
  ///
  /// In tr, this message translates to:
  /// **'Çöp Kutusuna Gönder'**
  String get moveToTrash;

  /// No description provided for @deletePermanent.
  ///
  /// In tr, this message translates to:
  /// **'Kalıcı Olarak Sil'**
  String get deletePermanent;

  /// No description provided for @removeRecordOnly.
  ///
  /// In tr, this message translates to:
  /// **'Kayıp Kaydı Kaldır'**
  String get removeRecordOnly;

  /// No description provided for @fileMissingBadge.
  ///
  /// In tr, this message translates to:
  /// **'Dosya Bulunamadı'**
  String get fileMissingBadge;

  /// No description provided for @duplicateBadge.
  ///
  /// In tr, this message translates to:
  /// **'Yinelenen'**
  String get duplicateBadge;

  /// No description provided for @confirmPermanentDeleteTitle.
  ///
  /// In tr, this message translates to:
  /// **'Kalıcı Dosya Silme Onayı'**
  String get confirmPermanentDeleteTitle;

  /// No description provided for @confirmPermanentDeleteBody.
  ///
  /// In tr, this message translates to:
  /// **'Bu işlem ses dosyasını diskten geri dönüşümsüz olarak silecektir. Devam etmek istiyor musunuz?'**
  String get confirmPermanentDeleteBody;

  /// No description provided for @confirm.
  ///
  /// In tr, this message translates to:
  /// **'Onayla'**
  String get confirm;

  /// No description provided for @cancel.
  ///
  /// In tr, this message translates to:
  /// **'Vazgeç'**
  String get cancel;

  /// No description provided for @save.
  ///
  /// In tr, this message translates to:
  /// **'Kaydet'**
  String get save;

  /// No description provided for @close.
  ///
  /// In tr, this message translates to:
  /// **'Kapat'**
  String get close;

  /// No description provided for @refresh.
  ///
  /// In tr, this message translates to:
  /// **'Yenile'**
  String get refresh;

  /// No description provided for @libraryEmptyTitle.
  ///
  /// In tr, this message translates to:
  /// **'Müzik kütüphaneniz henüz boş'**
  String get libraryEmptyTitle;

  /// No description provided for @libraryEmptySubtitle.
  ///
  /// In tr, this message translates to:
  /// **'Dönüştürdüğünüz şarkılar burada albüm kapağı, etiket ve oynatıcı desteğiyle listelenir.'**
  String get libraryEmptySubtitle;

  /// No description provided for @playlistsCreate.
  ///
  /// In tr, this message translates to:
  /// **'Yeni Oynatma Listesi'**
  String get playlistsCreate;

  /// No description provided for @playlistName.
  ///
  /// In tr, this message translates to:
  /// **'Liste Adı'**
  String get playlistName;

  /// No description provided for @playlistDescription.
  ///
  /// In tr, this message translates to:
  /// **'Açıklama (İsteğe bağlı)'**
  String get playlistDescription;

  /// No description provided for @exportM3u.
  ///
  /// In tr, this message translates to:
  /// **'M3U Dışa Aktar'**
  String get exportM3u;

  /// No description provided for @usbDrivesTitle.
  ///
  /// In tr, this message translates to:
  /// **'Bağlı USB Bellekler'**
  String get usbDrivesTitle;

  /// No description provided for @usbNoDrives.
  ///
  /// In tr, this message translates to:
  /// **'Takılı çıkarılabilir USB bellek bulunamadı.'**
  String get usbNoDrives;

  /// No description provided for @usbTransferOptions.
  ///
  /// In tr, this message translates to:
  /// **'Aktarım Seçenekleri'**
  String get usbTransferOptions;

  /// No description provided for @usbFolderRoot.
  ///
  /// In tr, this message translates to:
  /// **'Ana Dizine Aktar'**
  String get usbFolderRoot;

  /// No description provided for @usbFolderArtist.
  ///
  /// In tr, this message translates to:
  /// **'Sanatçı Klasörlerine Ayır'**
  String get usbFolderArtist;

  /// No description provided for @usbFolderAlbum.
  ///
  /// In tr, this message translates to:
  /// **'Sanatçı / Albüm Klasörleri'**
  String get usbFolderAlbum;

  /// No description provided for @usbFolderCustom.
  ///
  /// In tr, this message translates to:
  /// **'Özel Klasör Oluştur'**
  String get usbFolderCustom;

  /// No description provided for @usbCustomFolderName.
  ///
  /// In tr, this message translates to:
  /// **'Özel Klasör Adı'**
  String get usbCustomFolderName;

  /// No description provided for @usbNumberTracks.
  ///
  /// In tr, this message translates to:
  /// **'Seçilen Sıraya Göre Numaralandır (001 - ...)'**
  String get usbNumberTracks;

  /// No description provided for @usbCreateM3u.
  ///
  /// In tr, this message translates to:
  /// **'USB İçine M3U Oynatma Listesi Oluştur'**
  String get usbCreateM3u;

  /// No description provided for @usbVerifyChecksum.
  ///
  /// In tr, this message translates to:
  /// **'Aktarım Sonrası SHA-256 Doğrulaması'**
  String get usbVerifyChecksum;

  /// No description provided for @usbConfirmOverwrite.
  ///
  /// In tr, this message translates to:
  /// **'Mevcut dosyaların üzerine yazmayı onaylıyorum'**
  String get usbConfirmOverwrite;

  /// No description provided for @usbStartTransfer.
  ///
  /// In tr, this message translates to:
  /// **'Seçilen Şarkıları USB\'ye Kopyala'**
  String get usbStartTransfer;

  /// No description provided for @usbHistoryTitle.
  ///
  /// In tr, this message translates to:
  /// **'USB Aktarım Geçmişi'**
  String get usbHistoryTitle;

  /// No description provided for @historyEmpty.
  ///
  /// In tr, this message translates to:
  /// **'Henüz işlem geçmişi kaydı bulunmuyor.'**
  String get historyEmpty;

  /// No description provided for @settingsLanguage.
  ///
  /// In tr, this message translates to:
  /// **'Uygulama Dili'**
  String get settingsLanguage;

  /// No description provided for @settingsTheme.
  ///
  /// In tr, this message translates to:
  /// **'Tema Modu'**
  String get settingsTheme;

  /// No description provided for @themeDark.
  ///
  /// In tr, this message translates to:
  /// **'Koyu Mod'**
  String get themeDark;

  /// No description provided for @themeLight.
  ///
  /// In tr, this message translates to:
  /// **'Açık Mod'**
  String get themeLight;

  /// No description provided for @themeSystem.
  ///
  /// In tr, this message translates to:
  /// **'Sistem'**
  String get themeSystem;

  /// No description provided for @settingsConcurrency.
  ///
  /// In tr, this message translates to:
  /// **'Eşzamanlı İşlem Sayısı'**
  String get settingsConcurrency;

  /// No description provided for @settingsWriteMetadata.
  ///
  /// In tr, this message translates to:
  /// **'Otomatik Metadata Kaydet'**
  String get settingsWriteMetadata;

  /// No description provided for @settingsNotify.
  ///
  /// In tr, this message translates to:
  /// **'Tamamlanan İşlem Bildirimleri'**
  String get settingsNotify;

  /// No description provided for @settingsAutoCleanTemp.
  ///
  /// In tr, this message translates to:
  /// **'Geçici Çalışma Dosyalarını Temizle'**
  String get settingsAutoCleanTemp;

  /// No description provided for @settingsParseArtist.
  ///
  /// In tr, this message translates to:
  /// **'Video Başlığından Sanatçı/Şarkı Ayır'**
  String get settingsParseArtist;

  /// No description provided for @settingsRetentionDays.
  ///
  /// In tr, this message translates to:
  /// **'Geçmiş Saklama Süresi (Gün, 0 = Süresiz)'**
  String get settingsRetentionDays;

  /// No description provided for @settingsReset.
  ///
  /// In tr, this message translates to:
  /// **'Varsayılanlara Sıfırla'**
  String get settingsReset;

  /// No description provided for @systemToolsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Bağımlılıklar ve Sürümler'**
  String get systemToolsTitle;

  /// No description provided for @systemResourcesTitle.
  ///
  /// In tr, this message translates to:
  /// **'Sistem Kaynakları'**
  String get systemResourcesTitle;

  /// No description provided for @systemBackupTitle.
  ///
  /// In tr, this message translates to:
  /// **'Veritabanı Yedekleme ve Geri Yükleme'**
  String get systemBackupTitle;

  /// No description provided for @createBackup.
  ///
  /// In tr, this message translates to:
  /// **'Yedek Oluştur'**
  String get createBackup;

  /// No description provided for @restoreBackup.
  ///
  /// In tr, this message translates to:
  /// **'Geri Yükle'**
  String get restoreBackup;

  /// No description provided for @checkUpdates.
  ///
  /// In tr, this message translates to:
  /// **'Güncellemeleri Denetle'**
  String get checkUpdates;

  /// No description provided for @updateTool.
  ///
  /// In tr, this message translates to:
  /// **'Güncelle'**
  String get updateTool;

  /// No description provided for @rollbackTool.
  ///
  /// In tr, this message translates to:
  /// **'Önceki Sürüme Dön'**
  String get rollbackTool;

  /// No description provided for @playerNoTrack.
  ///
  /// In tr, this message translates to:
  /// **'Oynatılan parça yok'**
  String get playerNoTrack;

  /// No description provided for @playerShuffle.
  ///
  /// In tr, this message translates to:
  /// **'Karışık Çal'**
  String get playerShuffle;

  /// No description provided for @playerRepeat.
  ///
  /// In tr, this message translates to:
  /// **'Tekrarla'**
  String get playerRepeat;

  /// No description provided for @errUrlInvalid.
  ///
  /// In tr, this message translates to:
  /// **'Geçersiz veya hatalı biçimlendirilmiş YouTube bağlantısı.'**
  String get errUrlInvalid;

  /// No description provided for @errUrlUnsupported.
  ///
  /// In tr, this message translates to:
  /// **'Bu bağlantı veya alan adı desteklenmiyor.'**
  String get errUrlUnsupported;

  /// No description provided for @errUrlSsrf.
  ///
  /// In tr, this message translates to:
  /// **'Güvenlik politikası gereği yerel ağ veya IP adreslerine erişim engellendi.'**
  String get errUrlSsrf;

  /// No description provided for @errAccessRestricted.
  ///
  /// In tr, this message translates to:
  /// **'Bu içerik özel veya oturum açma gerektiriyor. Erişim kısıtlamaları aşılmaz.'**
  String get errAccessRestricted;

  /// No description provided for @errAgeRestricted.
  ///
  /// In tr, this message translates to:
  /// **'Bu içerik yaş kısıtlamalıdır ve kimlik doğrulaması gerektirir.'**
  String get errAgeRestricted;

  /// No description provided for @errMembersOnly.
  ///
  /// In tr, this message translates to:
  /// **'Bu içerik yalnızca kanal üyelerine açıktır.'**
  String get errMembersOnly;

  /// No description provided for @errGeoRestricted.
  ///
  /// In tr, this message translates to:
  /// **'Bu içerik bulunduğunuz bölgede kullanılamıyor.'**
  String get errGeoRestricted;

  /// No description provided for @errUnavailable.
  ///
  /// In tr, this message translates to:
  /// **'Video kullanılamıyor veya kaldırılmış.'**
  String get errUnavailable;

  /// No description provided for @errLiveNotSupported.
  ///
  /// In tr, this message translates to:
  /// **'Canlı yayınlar dönüştürme için desteklenmiyor.'**
  String get errLiveNotSupported;

  /// No description provided for @errNetwork.
  ///
  /// In tr, this message translates to:
  /// **'Ağ bağlantısı kurulamadı veya zaman aşımına uğradı.'**
  String get errNetwork;

  /// No description provided for @errDiskFull.
  ///
  /// In tr, this message translates to:
  /// **'Hedef diskte yeterli boş alan yok.'**
  String get errDiskFull;

  /// No description provided for @errFfmpegMissing.
  ///
  /// In tr, this message translates to:
  /// **'FFmpeg/FFprobe ikili dosyası bulunamadı. Sistem Durumu veya kurulumu kontrol edin.'**
  String get errFfmpegMissing;

  /// No description provided for @errMediaCorrupt.
  ///
  /// In tr, this message translates to:
  /// **'Medya dosyası bozuk veya geçerli bir ses akışı içermiyor.'**
  String get errMediaCorrupt;

  /// No description provided for @errForbiddenDir.
  ///
  /// In tr, this message translates to:
  /// **'Sistem veya uygulama kaynak dizinlerine yazmaya izin verilmez.'**
  String get errForbiddenDir;

  /// No description provided for @errDirNotWritable.
  ///
  /// In tr, this message translates to:
  /// **'Seçilen klasöre yazma izni yok veya erişilemiyor.'**
  String get errDirNotWritable;

  /// No description provided for @errDirNotFound.
  ///
  /// In tr, this message translates to:
  /// **'Seçilen klasör diskte bulunamadı.'**
  String get errDirNotFound;

  /// No description provided for @errInvalidOutputDir.
  ///
  /// In tr, this message translates to:
  /// **'Geçersiz kayıt klasörü yolu.'**
  String get errInvalidOutputDir;

  /// No description provided for @errPlaylistRequiresBatch.
  ///
  /// In tr, this message translates to:
  /// **'Oynatma listeleri için Toplu Dönüştürme ekranını kullanın.'**
  String get errPlaylistRequiresBatch;

  /// No description provided for @errFat32Limit.
  ///
  /// In tr, this message translates to:
  /// **'Dosya FAT32 4 GB sınırını aşıyor.'**
  String get errFat32Limit;

  /// No description provided for @errUsbDisconnected.
  ///
  /// In tr, this message translates to:
  /// **'Aktarım sırasında USB bellek bağlantısı kesildi.'**
  String get errUsbDisconnected;

  /// No description provided for @errGeneric.
  ///
  /// In tr, this message translates to:
  /// **'Beklenmeyen bir hata oluştu.'**
  String get errGeneric;

  /// No description provided for @navYoutube.
  ///
  /// In tr, this message translates to:
  /// **'YouTube Keşfet'**
  String get navYoutube;

  /// No description provided for @ytTitle.
  ///
  /// In tr, this message translates to:
  /// **'YouTube Araştır ve İndir'**
  String get ytTitle;

  /// No description provided for @ytSubtitle.
  ///
  /// In tr, this message translates to:
  /// **'Videoları gelişmiş filtreler ve canlı kelime tahmini ile araştırın; ses veya video olarak istediğiniz formatta indirin.'**
  String get ytSubtitle;

  /// No description provided for @ytSearchHint.
  ///
  /// In tr, this message translates to:
  /// **'Video, sanatçı, müzik, ders veya YouTube bağlantısı ara...'**
  String get ytSearchHint;

  /// No description provided for @ytSearchButton.
  ///
  /// In tr, this message translates to:
  /// **'Ara'**
  String get ytSearchButton;

  /// No description provided for @ytAdvancedSearch.
  ///
  /// In tr, this message translates to:
  /// **'Gelişmiş Arama'**
  String get ytAdvancedSearch;

  /// No description provided for @ytWordPrediction.
  ///
  /// In tr, this message translates to:
  /// **'Kelime Tahmini'**
  String get ytWordPrediction;

  /// No description provided for @ytWordPredictionOn.
  ///
  /// In tr, this message translates to:
  /// **'Kelime Tahmini Açık'**
  String get ytWordPredictionOn;

  /// No description provided for @ytWordPredictionOff.
  ///
  /// In tr, this message translates to:
  /// **'Kelime Tahmini Kapalı'**
  String get ytWordPredictionOff;

  /// No description provided for @ytSuggestHistory.
  ///
  /// In tr, this message translates to:
  /// **'Geçmiş'**
  String get ytSuggestHistory;

  /// No description provided for @ytSuggestLibrary.
  ///
  /// In tr, this message translates to:
  /// **'Kütüphane'**
  String get ytSuggestLibrary;

  /// No description provided for @ytSuggestYoutube.
  ///
  /// In tr, this message translates to:
  /// **'Öneri'**
  String get ytSuggestYoutube;

  /// No description provided for @ytUrlDetected.
  ///
  /// In tr, this message translates to:
  /// **'Doğrudan YouTube bağlantısı algılandı'**
  String get ytUrlDetected;

  /// No description provided for @ytOpenUrlStudio.
  ///
  /// In tr, this message translates to:
  /// **'Gelişmiş İndirme Stüdyosunda Aç'**
  String get ytOpenUrlStudio;

  /// No description provided for @ytRecentSearches.
  ///
  /// In tr, this message translates to:
  /// **'Son Aramalar'**
  String get ytRecentSearches;

  /// No description provided for @ytClearHistory.
  ///
  /// In tr, this message translates to:
  /// **'Geçmişi Temizle'**
  String get ytClearHistory;

  /// No description provided for @ytResetFilters.
  ///
  /// In tr, this message translates to:
  /// **'Filtreleri Sıfırla'**
  String get ytResetFilters;

  /// No description provided for @ytApplySearch.
  ///
  /// In tr, this message translates to:
  /// **'Filtrelerle Ara'**
  String get ytApplySearch;

  /// No description provided for @ytFilterType.
  ///
  /// In tr, this message translates to:
  /// **'İçerik Türü'**
  String get ytFilterType;

  /// No description provided for @ytTypeVideo.
  ///
  /// In tr, this message translates to:
  /// **'Video'**
  String get ytTypeVideo;

  /// No description provided for @ytTypePlaylist.
  ///
  /// In tr, this message translates to:
  /// **'Oynatma Listesi'**
  String get ytTypePlaylist;

  /// No description provided for @ytTypeAll.
  ///
  /// In tr, this message translates to:
  /// **'Tümü'**
  String get ytTypeAll;

  /// No description provided for @ytFilterSort.
  ///
  /// In tr, this message translates to:
  /// **'Sıralama'**
  String get ytFilterSort;

  /// No description provided for @ytSortRelevance.
  ///
  /// In tr, this message translates to:
  /// **'En İlgili'**
  String get ytSortRelevance;

  /// No description provided for @ytSortDate.
  ///
  /// In tr, this message translates to:
  /// **'En Yeni'**
  String get ytSortDate;

  /// No description provided for @ytSortViews.
  ///
  /// In tr, this message translates to:
  /// **'En Çok İzlenen'**
  String get ytSortViews;

  /// No description provided for @ytSortRating.
  ///
  /// In tr, this message translates to:
  /// **'En Yüksek Puan'**
  String get ytSortRating;

  /// No description provided for @ytFilterDuration.
  ///
  /// In tr, this message translates to:
  /// **'Süre'**
  String get ytFilterDuration;

  /// No description provided for @ytDurAny.
  ///
  /// In tr, this message translates to:
  /// **'Tümü'**
  String get ytDurAny;

  /// No description provided for @ytDurShort.
  ///
  /// In tr, this message translates to:
  /// **'Kısa (< 4 dk)'**
  String get ytDurShort;

  /// No description provided for @ytDurMedium.
  ///
  /// In tr, this message translates to:
  /// **'Orta (4-20 dk)'**
  String get ytDurMedium;

  /// No description provided for @ytDurLong.
  ///
  /// In tr, this message translates to:
  /// **'Uzun (> 20 dk)'**
  String get ytDurLong;

  /// No description provided for @ytFilterDate.
  ///
  /// In tr, this message translates to:
  /// **'Yükleme Tarihi'**
  String get ytFilterDate;

  /// No description provided for @ytDateAny.
  ///
  /// In tr, this message translates to:
  /// **'Her Zaman'**
  String get ytDateAny;

  /// No description provided for @ytDateHour.
  ///
  /// In tr, this message translates to:
  /// **'Son 1 Saat'**
  String get ytDateHour;

  /// No description provided for @ytDateToday.
  ///
  /// In tr, this message translates to:
  /// **'Bugün'**
  String get ytDateToday;

  /// No description provided for @ytDateWeek.
  ///
  /// In tr, this message translates to:
  /// **'Bu Hafta'**
  String get ytDateWeek;

  /// No description provided for @ytDateMonth.
  ///
  /// In tr, this message translates to:
  /// **'Bu Ay'**
  String get ytDateMonth;

  /// No description provided for @ytDateYear.
  ///
  /// In tr, this message translates to:
  /// **'Bu Yıl'**
  String get ytDateYear;

  /// No description provided for @ytFilterLimit.
  ///
  /// In tr, this message translates to:
  /// **'Sonuç Sayısı'**
  String get ytFilterLimit;

  /// No description provided for @ytFilterHd.
  ///
  /// In tr, this message translates to:
  /// **'HD Kalite'**
  String get ytFilterHd;

  /// No description provided for @ytFilterSubtitles.
  ///
  /// In tr, this message translates to:
  /// **'Altyazılı'**
  String get ytFilterSubtitles;

  /// No description provided for @ytFilterCreativeCommons.
  ///
  /// In tr, this message translates to:
  /// **'Creative Commons'**
  String get ytFilterCreativeCommons;

  /// No description provided for @ytExcludeLive.
  ///
  /// In tr, this message translates to:
  /// **'Canlı Yayınları Gizle'**
  String get ytExcludeLive;

  /// No description provided for @ytEmptyTitle.
  ///
  /// In tr, this message translates to:
  /// **'YouTube\'u buradan keşfedin'**
  String get ytEmptyTitle;

  /// No description provided for @ytEmptySubtitle.
  ///
  /// In tr, this message translates to:
  /// **'Aramaya başlayın — kelime tahmini yazarken öneri sunar; Gelişmiş Arama ile süre, tarih, sıralama ve altyazı filtrelerini kullanabilirsiniz.'**
  String get ytEmptySubtitle;

  /// No description provided for @ytNoResultsTitle.
  ///
  /// In tr, this message translates to:
  /// **'Sonuç bulunamadı'**
  String get ytNoResultsTitle;

  /// No description provided for @ytNoResultsSubtitle.
  ///
  /// In tr, this message translates to:
  /// **'Farklı anahtar kelimeler deneyin veya aktif filtreleri sıfırlayın.'**
  String get ytNoResultsSubtitle;

  /// No description provided for @ytViewsLabel.
  ///
  /// In tr, this message translates to:
  /// **'görüntülenme'**
  String get ytViewsLabel;

  /// No description provided for @ytAlreadyInLibrary.
  ///
  /// In tr, this message translates to:
  /// **'Kütüphanede'**
  String get ytAlreadyInLibrary;

  /// No description provided for @ytQuickDownload.
  ///
  /// In tr, this message translates to:
  /// **'Hızlı İndir'**
  String get ytQuickDownload;

  /// No description provided for @ytAdvancedDownload.
  ///
  /// In tr, this message translates to:
  /// **'Gelişmiş İndir'**
  String get ytAdvancedDownload;

  /// No description provided for @ytOpenPlaylistBatch.
  ///
  /// In tr, this message translates to:
  /// **'Toplu Dönüştürmeye Aç'**
  String get ytOpenPlaylistBatch;

  /// No description provided for @ytSelectedCount.
  ///
  /// In tr, this message translates to:
  /// **'seçildi'**
  String get ytSelectedCount;

  /// No description provided for @ytBatchDownloadSelected.
  ///
  /// In tr, this message translates to:
  /// **'Seçilenleri İndir'**
  String get ytBatchDownloadSelected;

  /// No description provided for @ytClearSelection.
  ///
  /// In tr, this message translates to:
  /// **'Seçimi Temizle'**
  String get ytClearSelection;

  /// No description provided for @ytQueuedSuccess.
  ///
  /// In tr, this message translates to:
  /// **'İndirme kuyruğa eklendi'**
  String get ytQueuedSuccess;

  /// No description provided for @dlStudioTitle.
  ///
  /// In tr, this message translates to:
  /// **'Gelişmiş İndirme & Dönüştürme Stüdyosu'**
  String get dlStudioTitle;

  /// No description provided for @dlModeAudio.
  ///
  /// In tr, this message translates to:
  /// **'Ses (Audio)'**
  String get dlModeAudio;

  /// No description provided for @dlModeVideo.
  ///
  /// In tr, this message translates to:
  /// **'Video'**
  String get dlModeVideo;

  /// No description provided for @dlVideoQuality.
  ///
  /// In tr, this message translates to:
  /// **'Video Çözünürlüğü'**
  String get dlVideoQuality;

  /// No description provided for @dlVideoCodec.
  ///
  /// In tr, this message translates to:
  /// **'Video Codec Tercihi'**
  String get dlVideoCodec;

  /// No description provided for @dlCodecAuto.
  ///
  /// In tr, this message translates to:
  /// **'Otomatik (Hızlı Remux)'**
  String get dlCodecAuto;

  /// No description provided for @dlCodecH264.
  ///
  /// In tr, this message translates to:
  /// **'Evrensel H.264 (AVC)'**
  String get dlCodecH264;

  /// No description provided for @dlCodecVp9.
  ///
  /// In tr, this message translates to:
  /// **'Yüksek Sıkıştırma (VP9)'**
  String get dlCodecVp9;

  /// No description provided for @dlIncludeAudio.
  ///
  /// In tr, this message translates to:
  /// **'Sesi Videoya Dahil Et'**
  String get dlIncludeAudio;

  /// No description provided for @dlVideoOnlyHint.
  ///
  /// In tr, this message translates to:
  /// **'Kapalıysa sessiz video indirilir.'**
  String get dlVideoOnlyHint;

  /// No description provided for @dlSubtitles.
  ///
  /// In tr, this message translates to:
  /// **'Altyazıları İndir'**
  String get dlSubtitles;

  /// No description provided for @dlEmbedSubtitles.
  ///
  /// In tr, this message translates to:
  /// **'Altyazıyı Videoya Göm (MP4/MKV)'**
  String get dlEmbedSubtitles;

  /// No description provided for @dlSaveThumbnail.
  ///
  /// In tr, this message translates to:
  /// **'Kapak Görselini Ayrı (.jpg) Kaydet'**
  String get dlSaveThumbnail;

  /// No description provided for @dlChaptersTitle.
  ///
  /// In tr, this message translates to:
  /// **'Video Bölümleri (Tek Bölüm İndirmek İçin Seçin)'**
  String get dlChaptersTitle;

  /// No description provided for @dlFullVideo.
  ///
  /// In tr, this message translates to:
  /// **'Tüm Video'**
  String get dlFullVideo;

  /// No description provided for @dlDetectedResolutions.
  ///
  /// In tr, this message translates to:
  /// **'Kaynak Çözünürlükleri'**
  String get dlDetectedResolutions;

  /// No description provided for @dlVideoBadge.
  ///
  /// In tr, this message translates to:
  /// **'VİDEO'**
  String get dlVideoBadge;

  /// No description provided for @ytCompleteToInput.
  ///
  /// In tr, this message translates to:
  /// **'Arama kutusuna tamamla (sonraki kelimeyi tahmin et)'**
  String get ytCompleteToInput;

  /// No description provided for @ytTabCompleteHint.
  ///
  /// In tr, this message translates to:
  /// **'Tab ile tamamla'**
  String get ytTabCompleteHint;

  /// No description provided for @ytSelectAll.
  ///
  /// In tr, this message translates to:
  /// **'Tümünü Seç'**
  String get ytSelectAll;

  /// No description provided for @ytLoadMore.
  ///
  /// In tr, this message translates to:
  /// **'Daha Fazla Yükle (36)'**
  String get ytLoadMore;

  /// No description provided for @ytResultsCount.
  ///
  /// In tr, this message translates to:
  /// **'sonuç'**
  String get ytResultsCount;

  /// No description provided for @ytClientSortLabel.
  ///
  /// In tr, this message translates to:
  /// **'Liste Sıralaması'**
  String get ytClientSortLabel;

  /// No description provided for @ytOrderDefault.
  ///
  /// In tr, this message translates to:
  /// **'Varsayılan Sıra'**
  String get ytOrderDefault;

  /// No description provided for @ytOrderViews.
  ///
  /// In tr, this message translates to:
  /// **'İzlenme (Çoktan Aza)'**
  String get ytOrderViews;

  /// No description provided for @ytOrderDurationDesc.
  ///
  /// In tr, this message translates to:
  /// **'Süre (Uzundan Kısaya)'**
  String get ytOrderDurationDesc;

  /// No description provided for @ytOrderDurationAsc.
  ///
  /// In tr, this message translates to:
  /// **'Süre (Kısadan Uzuna)'**
  String get ytOrderDurationAsc;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'tr'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'tr':
      return AppLocalizationsTr();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
