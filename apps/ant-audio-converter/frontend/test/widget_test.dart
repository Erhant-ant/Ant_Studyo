import 'dart:async';

import 'package:ant_audio_converter/core/network/api_client.dart';
import 'package:ant_audio_converter/core/network/ws_client.dart';
import 'package:ant_audio_converter/core/providers/app_providers.dart';
import 'package:ant_audio_converter/core/utils/error_mapper.dart';
import 'package:ant_audio_converter/core/utils/formatters.dart';
import 'package:ant_audio_converter/l10n/app_localizations.dart';
import 'package:ant_audio_converter/main.dart';
import 'package:ant_audio_converter/shared/models/app_settings.dart';
import 'package:ant_audio_converter/shared/models/job_models.dart';
import 'package:ant_audio_converter/shared/models/library_models.dart';
import 'package:ant_audio_converter/shared/models/media_models.dart';
import 'package:ant_audio_converter/shared/models/search_models.dart';
import 'package:ant_audio_converter/shared/models/system_models.dart';
import 'package:ant_audio_converter/shared/models/usb_models.dart';
import 'package:ant_audio_converter/shared/widgets/folder_picker_dialog.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _MockApiClient extends Mock implements ApiClient {}

class _MockWsClient extends Mock implements JobWebSocketClient {}

AppSettingsModel _sampleSettings({
  String language = 'tr',
  String theme = 'dark',
}) {
  return AppSettingsModel(
    language: language,
    theme: theme,
    defaultFormat: 'mp3',
    defaultBitrate: 192,
    defaultOutputDir: r'C:\Users\Test\Music\Ant Audio Converter',
    allowedOutputDirs: const [r'C:\Users\Test\Music\Ant Audio Converter'],
    concurrency: 2,
    filenameTemplate: 'artist_title',
    embedCover: true,
    writeMetadata: true,
    normalize: false,
    carMode: false,
    notifyOnComplete: true,
    autoCleanTemp: true,
    duplicateBehavior: 'rename',
    historyRetentionDays: 90,
    parseArtistFromTitle: true,
    asciiFilenames: false,
  );
}

List<MediaItemModel> _sampleMedia() => const [
      MediaItemModel(
        id: 'm1',
        sourceType: 'url',
        filePath: r'C:\Music\sarki1.mp3',
        fileName: 'sarki1.mp3',
        format: 'mp3',
        codec: 'mp3',
        bitrateKbps: 192,
        sampleRate: 44100,
        channels: 2,
        durationSec: 215,
        sizeBytes: 5242880,
        title: 'Anadolu Ezgisi',
        artist: 'Ant Sanatçı',
        album: 'Test Albüm',
        hasCover: false,
        isFavorite: false,
        fileMissing: false,
        isDuplicate: false,
        streamUrl: '/api/v1/library/m1/stream',
        downloadUrl: '/api/v1/library/m1/download',
        coverUrl: null,
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      ),
      MediaItemModel(
        id: 'm2',
        sourceType: 'local_path',
        filePath: r'C:\Music\eksik.mp3',
        fileName: 'eksik.mp3',
        format: 'mp3',
        codec: 'mp3',
        bitrateKbps: 320,
        sampleRate: 44100,
        channels: 2,
        durationSec: 180,
        sizeBytes: 7340032,
        title: 'Kayıp Parça',
        artist: 'Diğer Sanatçı',
        album: null,
        hasCover: false,
        isFavorite: true,
        fileMissing: true,
        isDuplicate: false,
        streamUrl: '/api/v1/library/m2/stream',
        downloadUrl: '/api/v1/library/m2/download',
        coverUrl: null,
        createdAt: '2026-12-01T10:05:00Z',
        updatedAt: '2026-12-01T10:05:00Z',
      ),
    ];

List<JobModel> _sampleJobs() => const [
      JobModel(
        id: 'job-dl-1',
        batchId: 'batch-1',
        sourceType: 'url',
        sourceUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        videoId: 'aqz-KE-bpKQ',
        title: 'Big Buck Bunny Audio',
        status: 'downloading',
        stage: 'downloading',
        position: 1,
        progress: 42.5,
        downloadedBytes: 1048576,
        totalBytes: 2467237,
        speedBps: 524288,
        etaSec: 3,
        outputDir: r'C:\Users\Test\Music\Ant Audio Converter',
        createdAt: '2026-12-01T10:00:00Z',
      ),
      JobModel(
        id: 'job-pend-1',
        sourceType: 'url',
        sourceUrl: 'https://youtu.be/X26kQ7LKkHw',
        videoId: 'X26kQ7LKkHw',
        title: 'Sıradaki Şarkı',
        status: 'pending',
        stage: 'pending',
        position: 2,
        progress: 0.0,
        downloadedBytes: 0,
        outputDir: r'C:\Users\Test\Music\Ant Audio Converter',
        createdAt: '2026-12-01T10:01:00Z',
      ),
      JobModel(
        id: 'job-fail-1',
        sourceType: 'url',
        sourceUrl: 'https://www.youtube.com/watch?v=dead0000001',
        title: 'Hatalı Parça',
        status: 'failed',
        stage: 'failed',
        position: 3,
        progress: 0.0,
        downloadedBytes: 0,
        errorCode: 'UNAVAILABLE',
        errorMessage: 'Unavailable',
        outputDir: r'C:\Users\Test\Music\Ant Audio Converter',
        createdAt: '2026-12-01T10:02:00Z',
      ),
    ];

(_MockApiClient, _MockWsClient, StreamController<Map<String, dynamic>>,
    StreamController<bool>) _createHarness({List<JobModel>? initialJobs}) {
  final mockApi = _MockApiClient();
  final mockWs = _MockWsClient();
  final wsEvents = StreamController<Map<String, dynamic>>.broadcast();
  final wsConn = StreamController<bool>.broadcast();
  var currentSettings = _sampleSettings();

  when(() => mockWs.events).thenAnswer((_) => wsEvents.stream);
  when(() => mockWs.connectionState).thenAnswer((_) => wsConn.stream);
  when(() => mockWs.connect()).thenAnswer((_) async {});
  when(() => mockWs.dispose()).thenReturn(null);

  when(() => mockApi.checkHealth()).thenAnswer((_) async => true);
  when(() => mockApi.getSettings()).thenAnswer((_) async => currentSettings);
  when(() => mockApi.updateSettings(any())).thenAnswer((inv) async {
    final patch = inv.positionalArguments[0] as Map<String, dynamic>;
    currentSettings = _sampleSettings(
      language: patch['language'] as String? ?? currentSettings.language,
      theme: patch['theme'] as String? ?? currentSettings.theme,
    );
    return currentSettings;
  });
  when(() => mockApi.getStats()).thenAnswer(
    (_) async => const StatsModel(
      completedMediaCount: 7,
      totalArchiveSizeBytes: 52428800,
      outputDiskFreeBytes: 10737418240,
      activeJobsCount: 1,
      pendingJobsCount: 1,
    ),
  );
  when(() => mockApi.listUsbDrives()).thenAnswer(
    (_) async => const [
      UsbDriveModel(
        driveLetter: 'E:',
        label: 'ARAC_USB',
        totalBytes: 8000000000,
        usedBytes: 1000000000,
        freeBytes: 7000000000,
        filesystem: 'FAT32',
        accessible: true,
        isFat32: true,
      ),
    ],
  );
  when(() => mockApi.listUsbTransfers(
        page: any(named: 'page'),
        pageSize: any(named: 'pageSize'),
      )).thenAnswer((_) async => (<UsbTransferHistoryModel>[], 0));
  when(() => mockApi.getSystemStatus()).thenAnswer(
    (_) async => const SystemStatusModel(
      appName: 'Ant Audio Converter',
      appVersion: '1.2.0',
      pythonVersion: '3.13.16',
      platform: 'Windows 11',
      tools: {
        'ffmpeg': ToolStatusModel(name: 'ffmpeg', found: true, version: '9.1'),
        'ffprobe':
            ToolStatusModel(name: 'ffprobe', found: true, version: '9.1'),
        'yt_dlp': ToolStatusModel(
            name: 'yt_dlp', found: true, version: '2026.11.23'),
        'deno': ToolStatusModel(name: 'deno', found: true, version: '2.9.7'),
      },
      cpuPercent: 12.5,
      memoryPercent: 45.0,
      memoryAvailableMb: 8192,
      outputDir: r'C:\Users\Test\Music\Ant Audio Converter',
      outputDiskFreeBytes: 10737418240,
      outputDiskTotalBytes: 100000000000,
      dbSizeBytes: 65536,
      schemaVersion: 1,
    ),
  );
  when(() => mockApi.listBackups()).thenAnswer(
    (_) async => const [
      BackupInfoModel(
        name: 'ant_backup_20261201.db',
        sizeBytes: 65536,
        createdAt: '2026-12-01T09:00:00Z',
      ),
    ],
  );
  when(() => mockApi.checkUpdates()).thenAnswer(
    (_) async => const UpdatesCheckModel(
      ytDlp: DependencyUpdateInfoModel(
        name: 'yt-dlp',
        installedVersion: '2026.11.23',
        latestVersion: '2026.11.23',
        updateAvailable: false,
        rollbackAvailable: false,
      ),
      ffmpeg: DependencyUpdateInfoModel(
        name: 'ffmpeg',
        installedVersion: '9.1',
        latestVersion: '9.1',
        updateAvailable: false,
        rollbackAvailable: false,
      ),
    ),
  );
  final jobsList = initialJobs ?? const <JobModel>[];
  when(() => mockApi.listJobs(pageSize: any(named: 'pageSize')))
      .thenAnswer((_) async => (jobsList, jobsList.length));
  when(() => mockApi.createBatchJobs(
        items: any(named: 'items'),
        options: any(named: 'options'),
        outputDir: any(named: 'outputDir'),
        skipAlreadyConverted: any(named: 'skipAlreadyConverted'),
      )).thenAnswer(
    (_) async => BatchJobResponseModel(
      batchId: 'batch-1',
      queuedJobs: _sampleJobs().take(1).toList(),
      skippedItems: const [],
      failedItems: const [],
    ),
  );
  when(() => mockApi.listHistory(
        status: any(named: 'status'),
        sourceType: any(named: 'sourceType'),
        page: any(named: 'page'),
        pageSize: any(named: 'pageSize'),
      )).thenAnswer((_) async => (<DownloadHistoryModel>[], 0));
  when(() => mockApi.listLibrary(
        q: any(named: 'q'),
        artist: any(named: 'artist'),
        album: any(named: 'album'),
        format: any(named: 'format'),
        minBitrate: any(named: 'minBitrate'),
        favorite: any(named: 'favorite'),
        duplicatesOnly: any(named: 'duplicatesOnly'),
        sortBy: any(named: 'sortBy'),
        sortDir: any(named: 'sortDir'),
        page: any(named: 'page'),
        pageSize: any(named: 'pageSize'),
      )).thenAnswer((inv) async {
    final q = (inv.namedArguments[#q] as String? ?? '').toLowerCase();
    final all = _sampleMedia();
    final filtered = q.isEmpty
        ? all
        : all
            .where((m) =>
                m.title.toLowerCase().contains(q) ||
                (m.artist?.toLowerCase().contains(q) ?? false))
            .toList();
    return (filtered, filtered.length);
  });
  when(() => mockApi.getLibraryFacets()).thenAnswer(
    (_) async => const LibraryFacetsModel(
      artists: ['Ant Sanatçı', 'Diğer Sanatçı'],
      albums: ['Test Albüm'],
      formats: ['mp3'],
    ),
  );
  when(() => mockApi.deleteMedia(
        any(),
        mode: any(named: 'mode'),
        confirm: any(named: 'confirm'),
      )).thenAnswer((_) async {});
  when(() => mockApi.listPlaylists()).thenAnswer(
    (_) async => const [
      PlaylistModel(
        id: 'pl-1',
        name: 'Favorilerim',
        description: 'En sevilen şarkılar',
        isSystem: true,
        itemCount: 1,
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      ),
    ],
  );
  when(() => mockApi.getPlaylistDetail('pl-1')).thenAnswer(
    (_) async => PlaylistModel(
      id: 'pl-1',
      name: 'Favorilerim',
      description: 'En sevilen şarkılar',
      isSystem: true,
      itemCount: 1,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      items: [_sampleMedia().first],
    ),
  );
  when(() => mockApi.estimateSize(
        durationSec: any(named: 'durationSec'),
        sourceBitrateKbps: any(named: 'sourceBitrateKbps'),
        options: any(named: 'options'),
      )).thenAnswer(
    (_) async => const EstimateResponseModel(
      estimatedBytes: 4320000,
      isApproximate: false,
      warnings: [],
    ),
  );
  when(() => mockApi.fetchProtectedBytes(any()))
      .thenAnswer((_) async => Uint8List(0));
  when(() => mockApi.getFsRoots()).thenAnswer(
    (_) async => const [
      FsRootModel(
        label: 'Output',
        path: r'C:\Users\Test\Music\Ant Audio Converter',
        kind: 'output',
      ),
      FsRootModel(label: 'D:\\', path: r'D:\', kind: 'drive'),
    ],
  );
  when(() => mockApi.browseDirectory(r'Z:\Missing'))
      .thenThrow(ApiException(code: 'DIR_NOT_FOUND', message: 'Missing dir'));
  when(() => mockApi.browseDirectory(null)).thenAnswer(
    (_) async => const FsBrowseModel(
      currentPath: r'C:\Users\Test\Music\Ant Audio Converter',
      parentPath: r'C:\Users\Test\Music',
      directories: [
        FsEntryModel(
          name: 'Pop',
          path: r'C:\Users\Test\Music\Ant Audio Converter\Pop',
        ),
      ],
    ),
  );
  when(() => mockApi.createDirectory(
        r'C:\Users\Test\Music\Ant Audio Converter',
        'Yeni Liste',
      )).thenAnswer(
    (_) async => const FsBrowseModel(
      currentPath: r'C:\Users\Test\Music\Ant Audio Converter\Yeni Liste',
      parentPath: r'C:\Users\Test\Music\Ant Audio Converter',
      directories: [],
    ),
  );
  when(() => mockApi.addAllowedDir(
          r'C:\Users\Test\Music\Ant Audio Converter\Yeni Liste'))
      .thenAnswer((_) async =>
          const [r'C:\Users\Test\Music\Ant Audio Converter\Yeni Liste']);
  when(() => mockApi.listSearchHistory(limit: any(named: 'limit')))
      .thenAnswer((_) async => const [
            SearchHistoryEntryModel(
              id: 'sh-1',
              query: 'sezen aksu',
              resultCount: 12,
            ),
          ]);
  when(() => mockApi.suggestSearchQueries(
        any(),
        online: any(named: 'online'),
        limit: any(named: 'limit'),
      )).thenAnswer(
    (inv) async => SearchSuggestResponseModel(
      query: inv.positionalArguments.first as String,
      onlineUsed: true,
      suggestions: const [
        SuggestItemModel(text: 'blender open movie', source: 'youtube'),
        SuggestItemModel(text: 'blender spring 4k', source: 'history'),
      ],
    ),
  );
  when(() => mockApi.searchYouTube(
        any(),
        filters: any(named: 'filters'),
        saveHistory: any(named: 'saveHistory'),
      )).thenAnswer(
    (inv) async => const YouTubeSearchResponseModel(
      query: 'blender',
      total: 1,
      results: [
        YouTubeSearchResultModel(
          kind: 'video',
          id: 'WhWc3b3KhnY',
          title: 'Spring - Blender Open Movie',
          channel: 'Blender Studio',
          durationSec: 465,
          viewCount: 11000000,
          canonicalUrl: 'https://www.youtube.com/watch?v=WhWc3b3KhnY',
          alreadyDownloaded: true,
          downloadedFormats: ['mp3'],
        ),
      ],
    ),
  );
  when(() => mockApi.analyzeUrl(any())).thenAnswer(
    (_) async => const AnalyzeResponseModel(
      kind: 'video',
      canonicalUrl: 'https://www.youtube.com/watch?v=WhWc3b3KhnY',
      videoId: 'WhWc3b3KhnY',
      title: 'Spring - Blender Open Movie',
      channel: 'Blender Studio',
      durationSec: 465,
      audioFormats: [
        AudioFormatOptionModel(
          formatId: '251',
          ext: 'webm',
          acodec: 'opus',
          abrKbps: 160,
        ),
      ],
      videoFormats: [
        VideoFormatOptionModel(
          formatId: '137',
          ext: 'mp4',
          vcodec: 'avc1',
          height: 1080,
          qualityLabel: '1080p (Full HD)',
        ),
      ],
      chapters: [
        ChapterInfoModel(title: 'Açılış', startTime: 0, endTime: 45),
      ],
      subtitleLanguages: [
        SubtitleTrackInfoModel(lang: 'tr', name: 'Türkçe', isAuto: false),
        SubtitleTrackInfoModel(lang: 'en', name: 'English', isAuto: false),
      ],
      alreadyConverted: true,
      downloadedFormats: ['mp3'],
    ),
  );
  when(() => mockApi.createJob(
        source: any(named: 'source'),
        options: any(named: 'options'),
        metadata: any(named: 'metadata'),
        outputDir: any(named: 'outputDir'),
        filenameTemplate: any(named: 'filenameTemplate'),
        duplicateBehavior: any(named: 'duplicateBehavior'),
      )).thenAnswer((_) async => _sampleJobs().first);

  return (mockApi, mockWs, wsEvents, wsConn);
}

void main() {
  setUpAll(() {
    registerFallbackValue(const ConversionOptionsModel());
    registerFallbackValue(const YouTubeSearchFilters());
  });

  test('AppFormatters formats bytes, durations, and speeds accurately', () {
    expect(AppFormatters.formatBytes(null), '—');
    expect(AppFormatters.formatBytes(512), '512 B');
    expect(AppFormatters.formatBytes(1024 * 1024), '1.0 MB');
    expect(AppFormatters.formatDuration(65), '01:05');
    expect(AppFormatters.formatDuration(3661), '1:01:01');
    expect(AppFormatters.formatSpeed(2048), '2.0 KB/s');
  });

  test('Error mapper maps backend error codes to localized TR/EN strings',
      () async {
    final l10nTr = await AppLocalizations.delegate.load(const Locale('tr'));
    final l10nEn = await AppLocalizations.delegate.load(const Locale('en'));

    expect(
      errorMessageForCode(l10nTr, 'DISK_FULL', null),
      l10nTr.errDiskFull,
    );
    expect(
      errorMessageForCode(l10nEn, 'URL_SSRF_BLOCKED', null),
      l10nEn.errUrlSsrf,
    );
    expect(
      errorMessageForCode(l10nTr, 'DIR_NOT_WRITABLE', null),
      l10nTr.errDirNotWritable,
    );
    expect(
      errorMessageForCode(l10nEn, 'DIR_NOT_FOUND', null),
      l10nEn.errDirNotFound,
    );
  });

  testWidgets(
      'All 10 screens render with active jobs, Batch persists across tabs and supports Clear All',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final (mockApi, mockWs, wsEvents, wsConn) =
        _createHarness(initialJobs: _sampleJobs());
    addTearDown(() async {
      await wsEvents.close();
      await wsConn.close();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(mockApi),
          wsClientProvider.overrideWithValue(mockWs),
        ],
        child: const AntAudioConverterApp(),
      ),
    );
    await tester.pumpAndSettle();

    Future<void> goSidebar(String label) async {
      final finder = find.text(label).first;
      await tester.ensureVisible(finder);
      await tester.tap(finder);
      await tester.pumpAndSettle();
    }

    // 1. Dashboard
    expect(find.text('Ant Studyo'), findsOneWidget);
    expect(find.text('Ant Audio Converter'), findsOneWidget);
    expect(find.text('7'), findsOneWidget);
    expect(find.text('50.0 MB'), findsOneWidget);
    expect(find.text('1 (E:)'), findsOneWidget);

    // Verify YouTube Explorer with word prediction, Advanced Search filters & Advanced Download Studio
    await goSidebar('YouTube Keşfet');
    expect(find.text('Kelime Tahmini Açık'), findsOneWidget);
    await tester.tap(find.text('Gelişmiş Arama'));
    await tester.pumpAndSettle();
    expect(find.text('Creative Commons'), findsOneWidget);
    expect(find.text('HD Kalite'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'blender');
    await tester.pump(const Duration(milliseconds: 260));
    await tester.pumpAndSettle();
    expect(find.text('blender open movie'), findsOneWidget);

    await tester.tap(find.text('Ara').last);
    await tester.pumpAndSettle();
    expect(find.text('Spring - Blender Open Movie'), findsOneWidget);
    expect(find.text('Kütüphanede: MP3'), findsOneWidget);

    final advDlBtn = find.text('Gelişmiş İndir').first;
    await tester.ensureVisible(advDlBtn);
    await tester.pumpAndSettle();
    await tester.tap(advDlBtn);
    await tester.pumpAndSettle();
    expect(
      find.text('Gelişmiş İndirme & Dönüştürme Stüdyosu'),
      findsOneWidget,
    );
    expect(find.text('00:00 Açılış'), findsOneWidget);
    await tester.tap(
      find.descendant(of: find.byType(Dialog), matching: find.text('Video')),
    );
    await tester.pumpAndSettle();
    expect(find.text('Video Çözünürlüğü'), findsOneWidget);
    await tester.tap(find.text('Dönüştür ve Kaydet'));
    await tester.pumpAndSettle();
    verify(() => mockApi.createJob(
          source: any(named: 'source'),
          options: any(named: 'options'),
          metadata: any(named: 'metadata'),
          outputDir: any(named: 'outputDir'),
          filenameTemplate: any(named: 'filenameTemplate'),
          duplicateBehavior: any(named: 'duplicateBehavior'),
        )).called(1);

    // 2. MP3 Converter + Car Audio Compatibility toggle
    await goSidebar('MP3 Dönüştürücü');
    expect(
      find.text('Car Audio Compatibility (Araç Uyumluluğu)'),
      findsOneWidget,
    );
    final carSwitch = find.byType(SwitchListTile).first;
    await tester.ensureVisible(carSwitch);
    await tester.tap(carSwitch);
    await tester.pumpAndSettle();

    // 3. Batch Converter: paste URLs, verify direct Convert button visible immediately,
    // convert, switch tabs, confirm links remain, then explicitly Clear All
    await goSidebar('Toplu Dönüştürme');
    const twoUrls =
        'https://www.youtube.com/watch?v=aqz-KE-bpKQ\nhttps://youtu.be/X26kQ7LKkHw';
    await tester.enterText(find.byType(TextField).first, twoUrls);
    await tester.pumpAndSettle();

    expect(find.textContaining('Kuyruğa Ekle ve Dönüştür (2)'), findsOneWidget);
    await tester.tap(find.textContaining('Kuyruğa Ekle ve Dönüştür (2)'));
    await tester.pumpAndSettle();
    verify(() => mockApi.createBatchJobs(
          items: any(named: 'items'),
          options: any(named: 'options'),
          outputDir: any(named: 'outputDir'),
          skipAlreadyConverted: true,
        )).called(1);
    expect(find.text('Toplu İşlem Raporu'), findsOneWidget);

    // 4. Queue WITH populated jobs (verifies Spacer-inside-Wrap fix!)
    await goSidebar('İşlem Kuyruğu');
    expect(find.text('Big Buck Bunny Audio'), findsOneWidget);
    expect(find.text('Sıradaki Şarkı'), findsOneWidget);
    expect(find.text('Hatalı Parça'), findsOneWidget);

    // Return to Batch Converter: links + report MUST still be preserved!
    await goSidebar('Toplu Dönüştürme');
    expect(find.text(twoUrls), findsOneWidget);
    expect(find.text('Toplu İşlem Raporu'), findsOneWidget);

    // Explicit Clear All wipes links + report
    await tester.tap(find.text('Tümünü Temizle'));
    await tester.pumpAndSettle();
    expect(find.text(twoUrls), findsNothing);
    expect(find.text('Toplu İşlem Raporu'), findsNothing);

    // 5. Playlists
    await goSidebar('Oynatma Listeleri');
    expect(find.text('Favorilerim'), findsWidgets);

    // 6. Music Library (missing badge + search + permanent delete dialog)
    await goSidebar('Müzik Kütüphanem');
    expect(find.text('Anadolu Ezgisi'), findsOneWidget);
    expect(find.text('Kayıp Parça'), findsOneWidget);
    expect(find.text('Dosya Bulunamadı'), findsOneWidget);

    final l10nTr = await AppLocalizations.delegate.load(const Locale('tr'));
    await tester.tap(find.byType(PopupMenuButton<String>).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10nTr.deletePermanent));
    await tester.pumpAndSettle();
    expect(find.text(l10nTr.confirmPermanentDeleteTitle), findsOneWidget);
    await tester.tap(find.text(l10nTr.confirm));
    await tester.pumpAndSettle();
    verify(() => mockApi.deleteMedia('m1', mode: 'permanent', confirm: true))
        .called(1);

    await tester.enterText(
      find.widgetWithText(TextField, l10nTr.librarySearchHint),
      'Anadolu',
    );
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(find.text('Anadolu Ezgisi'), findsOneWidget);

    // 7. USB Manager
    await goSidebar('USB Yöneticisi');
    expect(find.textContaining('ARAC_USB'), findsOneWidget);
    expect(find.textContaining('FAT32'), findsWidgets);

    // 8. History
    await goSidebar('Geçmiş');
    expect(find.byType(OutlinedButton), findsWidgets);

    // 9. System Status
    await goSidebar('Sistem Durumu');
    expect(find.text('ant_backup_20261201.db'), findsOneWidget);
    expect(find.textContaining('3.13.16'), findsWidgets);

    // 10. Settings + live Language switch (TR -> EN)
    await goSidebar('Ayarlar');
    expect(find.text('Uygulama Dili'), findsOneWidget);
    await tester.tap(find.text('Türkçe').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('English').last);
    await tester.pumpAndSettle();
    verify(() => mockApi.updateSettings({'language': 'en'})).called(1);
    expect(find.text('Application Language'), findsOneWidget);
  });

  testWidgets(
      'FolderPickerDialog falls back cleanly from missing path and supports Yeni Klasör',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    final (mockApi, mockWs, wsEvents, wsConn) = _createHarness();
    addTearDown(() async {
      await wsEvents.close();
      await wsConn.close();
    });

    String? pickedResult;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(mockApi),
          wsClientProvider.overrideWithValue(mockWs),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          locale: const Locale('tr'),
          home: Builder(
            builder: (ctx) => Scaffold(
              body: ElevatedButton(
                onPressed: () async {
                  pickedResult = await FolderPickerDialog.pick(
                    ctx,
                    initialPath: r'Z:\Missing',
                  );
                },
                child: const Text('Pick'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Pick'));
    await tester.pumpAndSettle();

    // Fell back from Z:\Missing to default browse path
    expect(find.text(r'C:\Users\Test\Music\Ant Audio Converter'), findsOneWidget);
    expect(find.text('Pop'), findsOneWidget);

    // Create new folder via inline button
    await tester.tap(find.text('Yeni Klasör'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last, 'Yeni Liste');
    await tester.tap(find.text('Onayla').last);
    await tester.pumpAndSettle();

    expect(
      find.text(r'C:\Users\Test\Music\Ant Audio Converter\Yeni Liste'),
      findsOneWidget,
    );
    await tester.tap(find.text('Onayla'));
    await tester.pumpAndSettle();
    expect(
      pickedResult,
      r'C:\Users\Test\Music\Ant Audio Converter\Yeni Liste',
    );
  });

  testWidgets(
      'YouTube Search preserves Space key inside AppShell and supports Tab word prediction completion',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(1440, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final (mockApi, mockWs, wsEvents, wsConn) = _createHarness();
    addTearDown(() async {
      await wsEvents.close();
      await wsConn.close();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          apiClientProvider.overrideWithValue(mockApi),
          wsClientProvider.overrideWithValue(mockWs),
        ],
        child: const AntAudioConverterApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('YouTube Keşfet').first);
    await tester.pumpAndSettle();

    final searchFieldFinder = find.byType(TextField).first;
    await tester.tap(searchFieldFinder);
    await tester.pumpAndSettle();

    final container = ProviderScope.containerOf(
      tester.element(searchFieldFinder),
    );
    expect(container.read(audioPlayerProvider).isPlaying, isFalse);

    await tester.enterText(searchFieldFinder, 'ahmet');
    // Simulate Space key event at AppShell Focus boundary
    final spaceHandled = await tester.sendKeyEvent(LogicalKeyboardKey.space);
    expect(spaceHandled, isFalse);
    await tester.enterText(searchFieldFinder, 'ahmet kaya');
    await tester.pump(const Duration(milliseconds: 180));
    await tester.pumpAndSettle();

    final ctrl = tester.widget<TextField>(searchFieldFinder).controller!;
    expect(ctrl.text, 'ahmet kaya');

    // Tab completes top prediction cleanly and appends trailing space for next-word prediction
    expect(find.text('Tab ile tamamla'), findsOneWidget);
    final tabHandled = await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    expect(tabHandled, isTrue);
    await tester.pump(const Duration(milliseconds: 180));
    await tester.pumpAndSettle();
    expect(ctrl.text, 'blender open movie ');
  });
}
