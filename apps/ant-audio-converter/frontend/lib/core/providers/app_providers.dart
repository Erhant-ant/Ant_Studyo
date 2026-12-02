import 'dart:async';
import 'dart:math';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../l10n/app_localizations.dart';
import '../../shared/models/app_settings.dart';
import '../../shared/models/job_models.dart';
import '../../shared/models/library_models.dart';
import '../../shared/models/media_models.dart';
import '../../shared/models/search_models.dart';
import '../../shared/models/system_models.dart';
import '../../shared/models/usb_models.dart';
import '../../shared/widgets/media_drop_helper.dart';
import '../config/app_config.dart';
import '../network/api_client.dart';
import '../network/ws_client.dart';
import '../utils/error_mapper.dart';

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient();
});

final wsClientProvider = Provider<JobWebSocketClient>((ref) {
  final api = ref.watch(apiClientProvider);
  final client = JobWebSocketClient(api);
  client.connect();
  ref.onDispose(client.dispose);
  return client;
});

// Backend connection health & system status
final backendConnectedProvider = NotifierProvider<BackendConnectedNotifier, bool>(
  BackendConnectedNotifier.new,
);

class BackendConnectedNotifier extends Notifier<bool> {
  Timer? _timer;

  @override
  bool build() {
    final ws = ref.watch(wsClientProvider);
    final sub = ws.connectionState.listen((ok) {
      state = ok;
    });
    _pollHealth();
    _timer = Timer.periodic(const Duration(seconds: 15), (_) => _pollHealth());
    ref.onDispose(() {
      sub.cancel();
      _timer?.cancel();
    });
    return true;
  }

  Future<void> _pollHealth() async {
    final ok = await ref.read(apiClientProvider).checkHealth();
    state = ok;
  }
}

final systemStatusProvider = FutureProvider<SystemStatusModel?>((ref) async {
  try {
    return await ref.watch(apiClientProvider).getSystemStatus();
  } catch (_) {
    return null;
  }
});

final statsProvider = FutureProvider<StatsModel?>((ref) async {
  try {
    return await ref.watch(apiClientProvider).getStats();
  } catch (_) {
    return null;
  }
});

final usbDrivesProvider = FutureProvider<List<UsbDriveModel>>((ref) async {
  try {
    return await ref.watch(apiClientProvider).listUsbDrives();
  } catch (_) {
    return const [];
  }
});

final profilesProvider = FutureProvider<List<ConversionProfileModel>>((ref) async {
  try {
    return await ref.watch(apiClientProvider).getProfiles();
  } catch (_) {
    return const [];
  }
});

// Persistent App Settings (backed by SQLite + SharedPreferences cache for instant UI locale/theme)
final settingsProvider =
    AsyncNotifierProvider<SettingsNotifier, AppSettingsModel>(
  SettingsNotifier.new,
);

class SettingsNotifier extends AsyncNotifier<AppSettingsModel> {
  @override
  Future<AppSettingsModel> build() async {
    final api = ref.read(apiClientProvider);
    final settings = await api.getSettings();
    unawaited(_cacheUiPrefs(settings.language, settings.theme));
    return settings;
  }

  Future<void> patch(Map<String, dynamic> updates) async {
    final api = ref.read(apiClientProvider);
    final updated = await api.updateSettings(updates);
    unawaited(_cacheUiPrefs(updated.language, updated.theme));
    state = AsyncData(updated);
    ref.invalidate(statsProvider);
    ref.invalidate(systemStatusProvider);
  }

  Future<void> reset() async {
    final api = ref.read(apiClientProvider);
    final resetVal = await api.resetSettings();
    unawaited(_cacheUiPrefs(resetVal.language, resetVal.theme));
    state = AsyncData(resetVal);
    ref.invalidate(statsProvider);
  }

  Future<void> _cacheUiPrefs(String lang, String theme) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('aac_language', lang);
      await prefs.setString('aac_theme', theme);
    } catch (_) {}
  }
}

final localeProvider = Provider<Locale>((ref) {
  final settings = ref.watch(settingsProvider).asData?.value;
  final lang = settings?.language ?? 'tr';
  return Locale(lang == 'en' ? 'en' : 'tr');
});

final themeModeProvider = Provider<ThemeMode>((ref) {
  final settings = ref.watch(settingsProvider).asData?.value;
  switch (settings?.theme) {
    case 'light':
      return ThemeMode.light;
    case 'system':
      return ThemeMode.system;
    default:
      return ThemeMode.dark;
  }
});

// Real-time Queue Jobs Notifier (WebSocket + REST sync)
class JobsState {
  const JobsState({
    this.jobs = const [],
    this.loading = false,
    this.usbProgress,
  });

  final List<JobModel> jobs;
  final bool loading;
  final Map<String, dynamic>? usbProgress;

  List<JobModel> get activeJobs => jobs.where((j) => j.isActive).toList();
  List<JobModel> get completedJobs =>
      jobs.where((j) => j.status == 'completed').toList();
}

final jobsProvider = NotifierProvider<JobsNotifier, JobsState>(JobsNotifier.new);

class JobsNotifier extends Notifier<JobsState> {
  StreamSubscription<Map<String, dynamic>>? _wsSub;

  @override
  JobsState build() {
    final ws = ref.watch(wsClientProvider);
    _wsSub = ws.events.listen(_handleEvent);
    ref.onDispose(() {
      _wsSub?.cancel();
    });
    Future.microtask(refresh);
    return const JobsState(loading: true);
  }

  Future<void> refresh() async {
    try {
      final (items, _) = await ref.read(apiClientProvider).listJobs(pageSize: 150);
      state = JobsState(
        jobs: items,
        loading: false,
        usbProgress: state.usbProgress,
      );
    } catch (_) {
      state = JobsState(
        jobs: state.jobs,
        loading: false,
        usbProgress: state.usbProgress,
      );
    }
  }

  void _handleEvent(Map<String, dynamic> event) {
    final type = event['type'] as String?;
    if (type == 'snapshot') {
      final rawJobs = (event['jobs'] as List<dynamic>? ?? [])
          .map((e) => JobModel.fromJson(e as Map<String, dynamic>))
          .toList();
      state = JobsState(
        jobs: rawJobs,
        loading: false,
        usbProgress: state.usbProgress,
      );
      return;
    }

    if (type == 'job_update' && event['job'] is Map<String, dynamic>) {
      final jobEvt = event['job'] as Map<String, dynamic>;
      final jid = jobEvt['id'] as String?;
      if (jid == null) return;
      final idx = state.jobs.indexWhere((j) => j.id == jid);
      if (idx == -1) {
        refresh();
        return;
      }
      final updated = [...state.jobs];
      updated[idx] = updated[idx].mergeProgressEvent(jobEvt);
      state = JobsState(
        jobs: updated,
        loading: false,
        usbProgress: state.usbProgress,
      );
      if (jobEvt['status'] == 'completed') {
        ref.invalidate(statsProvider);
        ref.invalidate(systemStatusProvider);
      }
      return;
    }

    if (type == 'job_progress') {
      final jid = event['job_id'] as String?;
      if (jid == null) return;
      final idx = state.jobs.indexWhere((j) => j.id == jid);
      if (idx == -1) return;
      final updated = [...state.jobs];
      updated[idx] = updated[idx].mergeProgressEvent(event);
      state = JobsState(
        jobs: updated,
        loading: false,
        usbProgress: state.usbProgress,
      );
      return;
    }

    if (type == 'usb_transfer_progress') {
      state = JobsState(
        jobs: state.jobs,
        loading: state.loading,
        usbProgress: event,
      );
    }
  }

  Future<void> cancelJob(String jobId) async {
    await ref.read(apiClientProvider).cancelJob(jobId);
    await refresh();
  }

  Future<void> retryJob(String jobId) async {
    await ref.read(apiClientProvider).retryJob(jobId);
    await refresh();
  }

  Future<void> reorderPending(List<String> orderedIds) async {
    await ref.read(apiClientProvider).reorderPendingJobs(orderedIds);
    await refresh();
  }

  Future<void> clearFinished() async {
    await ref.read(apiClientProvider).clearFinishedJobs();
    await refresh();
  }
}

// Persistent Mini Audio Player State (survives route navigation)
enum PlayerRepeatMode { off, all, one }

class AudioPlayerState {
  const AudioPlayerState({
    this.queue = const [],
    this.currentIndex = -1,
    this.isPlaying = false,
    this.position = Duration.zero,
    this.duration = Duration.zero,
    this.volume = 0.85,
    this.shuffle = false,
    this.repeat = PlayerRepeatMode.off,
  });

  final List<MediaItemModel> queue;
  final int currentIndex;
  final bool isPlaying;
  final Duration position;
  final Duration duration;
  final double volume;
  final bool shuffle;
  final PlayerRepeatMode repeat;

  MediaItemModel? get currentTrack =>
      (currentIndex >= 0 && currentIndex < queue.length)
          ? queue[currentIndex]
          : null;

  AudioPlayerState copyWith({
    List<MediaItemModel>? queue,
    int? currentIndex,
    bool? isPlaying,
    Duration? position,
    Duration? duration,
    double? volume,
    bool? shuffle,
    PlayerRepeatMode? repeat,
  }) {
    return AudioPlayerState(
      queue: queue ?? this.queue,
      currentIndex: currentIndex ?? this.currentIndex,
      isPlaying: isPlaying ?? this.isPlaying,
      position: position ?? this.position,
      duration: duration ?? this.duration,
      volume: volume ?? this.volume,
      shuffle: shuffle ?? this.shuffle,
      repeat: repeat ?? this.repeat,
    );
  }
}

final audioPlayerProvider =
    NotifierProvider<AudioPlayerNotifier, AudioPlayerState>(
  AudioPlayerNotifier.new,
);

class AudioPlayerNotifier extends Notifier<AudioPlayerState> {
  AudioPlayer? _player;
  final List<StreamSubscription<dynamic>> _subs = [];
  final _rng = Random();

  @override
  AudioPlayerState build() {
    final player = AudioPlayer();
    _player = player;
    player.setVolume(0.85);

    _subs.add(player.onPositionChanged.listen((pos) {
      state = state.copyWith(position: pos);
    }));
    _subs.add(player.onDurationChanged.listen((dur) {
      state = state.copyWith(duration: dur);
    }));
    _subs.add(player.onPlayerStateChanged.listen((ps) {
      state = state.copyWith(isPlaying: ps == PlayerState.playing);
    }));
    _subs.add(player.onPlayerComplete.listen((_) {
      _onTrackComplete();
    }));

    ref.onDispose(() {
      for (final s in _subs) {
        s.cancel();
      }
      _subs.clear();
      player.dispose();
    });
    return const AudioPlayerState();
  }

  Future<void> playTrack(
    MediaItemModel track, {
    List<MediaItemModel>? playlist,
  }) async {
    final list = (playlist != null && playlist.isNotEmpty)
        ? playlist.where((m) => !m.fileMissing).toList()
        : [track];
    var idx = list.indexWhere((m) => m.id == track.id);
    if (idx == -1) {
      list.insert(0, track);
      idx = 0;
    }
    state = state.copyWith(
      queue: list,
      currentIndex: idx,
      position: Duration.zero,
      duration: track.durationSec != null
          ? Duration(milliseconds: (track.durationSec! * 1000).round())
          : Duration.zero,
    );
    await _loadAndPlay(track);
  }

  Future<void> _loadAndPlay(MediaItemModel track) async {
    final url = AppConfig.resolveUrl(track.streamUrl);
    await _player?.play(UrlSource(url));
  }

  Future<void> togglePlayPause() async {
    if (state.currentTrack == null) return;
    if (state.isPlaying) {
      await _player?.pause();
    } else {
      await _player?.resume();
    }
  }

  Future<void> seek(Duration pos) async {
    await _player?.seek(pos);
    state = state.copyWith(position: pos);
  }

  Future<void> setVolume(double vol) async {
    final clamped = vol.clamp(0.0, 1.0);
    await _player?.setVolume(clamped);
    state = state.copyWith(volume: clamped);
  }

  void toggleShuffle() {
    state = state.copyWith(shuffle: !state.shuffle);
  }

  void cycleRepeat() {
    final next = switch (state.repeat) {
      PlayerRepeatMode.off => PlayerRepeatMode.all,
      PlayerRepeatMode.all => PlayerRepeatMode.one,
      PlayerRepeatMode.one => PlayerRepeatMode.off,
    };
    state = state.copyWith(repeat: next);
  }

  Future<void> next() async {
    if (state.queue.isEmpty) return;
    int nextIdx;
    if (state.shuffle && state.queue.length > 1) {
      do {
        nextIdx = _rng.nextInt(state.queue.length);
      } while (nextIdx == state.currentIndex);
    } else {
      nextIdx = state.currentIndex + 1;
      if (nextIdx >= state.queue.length) {
        if (state.repeat == PlayerRepeatMode.all) {
          nextIdx = 0;
        } else {
          await _player?.stop();
          state = state.copyWith(isPlaying: false, position: Duration.zero);
          return;
        }
      }
    }
    state = state.copyWith(currentIndex: nextIdx, position: Duration.zero);
    await _loadAndPlay(state.queue[nextIdx]);
  }

  Future<void> previous() async {
    if (state.queue.isEmpty) return;
    if (state.position.inSeconds > 3) {
      await seek(Duration.zero);
      return;
    }
    var prevIdx = state.currentIndex - 1;
    if (prevIdx < 0) {
      prevIdx = state.repeat == PlayerRepeatMode.all
          ? state.queue.length - 1
          : 0;
    }
    state = state.copyWith(currentIndex: prevIdx, position: Duration.zero);
    await _loadAndPlay(state.queue[prevIdx]);
  }

  Future<void> _onTrackComplete() async {
    if (state.repeat == PlayerRepeatMode.one && state.currentTrack != null) {
      await _loadAndPlay(state.currentTrack!);
      return;
    }
    await next();
  }
}

// Persistent Batch Converter State (survives route navigation)
class BatchEntryItem {
  const BatchEntryItem({
    required this.url,
    required this.title,
    this.uploader,
    this.videoId,
    this.durationSec,
    this.alreadyConverted = false,
    this.duplicateInBatch = false,
    this.errorText,
    this.selected = true,
  });

  final String url;
  final String title;
  final String? uploader;
  final String? videoId;
  final double? durationSec;
  final bool alreadyConverted;
  final bool duplicateInBatch;
  final String? errorText;
  final bool selected;

  BatchEntryItem copyWith({bool? selected}) {
    return BatchEntryItem(
      url: url,
      title: title,
      uploader: uploader,
      videoId: videoId,
      durationSec: durationSec,
      alreadyConverted: alreadyConverted,
      duplicateInBatch: duplicateInBatch,
      errorText: errorText,
      selected: selected ?? this.selected,
    );
  }
}

class BatchConverterState {
  const BatchConverterState({
    this.urlsText = '',
    this.entries = const [],
    this.lastReport,
    this.analyzing = false,
    this.queuing = false,
    this.skipConverted = true,
    this.format = 'mp3',
    this.bitrate = 192,
    this.outputDir,
    this.defaultsInitialized = false,
  });

  final String urlsText;
  final List<BatchEntryItem> entries;
  final BatchJobResponseModel? lastReport;
  final bool analyzing;
  final bool queuing;
  final bool skipConverted;
  final String format;
  final int bitrate;
  final String? outputDir;
  final bool defaultsInitialized;

  List<String> get parsedLines => urlsText
      .split(RegExp(r'\r?\n'))
      .map((s) => s.trim())
      .where((s) => s.isNotEmpty)
      .toList();

  BatchConverterState copyWith({
    String? urlsText,
    List<BatchEntryItem>? entries,
    BatchJobResponseModel? lastReport,
    bool clearLastReport = false,
    bool? analyzing,
    bool? queuing,
    bool? skipConverted,
    String? format,
    int? bitrate,
    String? outputDir,
    bool? defaultsInitialized,
  }) {
    return BatchConverterState(
      urlsText: urlsText ?? this.urlsText,
      entries: entries ?? this.entries,
      lastReport: clearLastReport ? null : (lastReport ?? this.lastReport),
      analyzing: analyzing ?? this.analyzing,
      queuing: queuing ?? this.queuing,
      skipConverted: skipConverted ?? this.skipConverted,
      format: format ?? this.format,
      bitrate: bitrate ?? this.bitrate,
      outputDir: outputDir ?? this.outputDir,
      defaultsInitialized: defaultsInitialized ?? this.defaultsInitialized,
    );
  }
}

final batchConverterProvider =
    NotifierProvider<BatchConverterNotifier, BatchConverterState>(
  BatchConverterNotifier.new,
);

class BatchConverterNotifier extends Notifier<BatchConverterState> {
  @override
  BatchConverterState build() => const BatchConverterState();

  void initFromSettings(AppSettingsModel s) {
    if (state.defaultsInitialized) return;
    final br = s.defaultBitrate is int ? s.defaultBitrate as int : 192;
    state = state.copyWith(
      format: s.defaultFormat,
      bitrate: br,
      outputDir: state.outputDir ?? s.defaultOutputDir,
      defaultsInitialized: true,
    );
  }

  void setUrlsText(String text) {
    if (state.urlsText == text) return;
    state = state.copyWith(urlsText: text);
  }

  void setFormat(String format) {
    final allowed = allowedBitratesFor(format);
    var br = state.bitrate;
    if (allowed.isNotEmpty && !allowed.contains(br)) {
      br = allowed.contains(192) ? 192 : allowed.last;
    }
    state = state.copyWith(format: format, bitrate: br);
  }

  void setBitrate(int bitrate) => state = state.copyWith(bitrate: bitrate);
  void setOutputDir(String? dir) => state = state.copyWith(outputDir: dir);
  void setSkipConverted(bool v) => state = state.copyWith(skipConverted: v);

  void toggleEntry(int idx, bool selected) {
    if (idx < 0 || idx >= state.entries.length) return;
    final next = [...state.entries];
    next[idx] = next[idx].copyWith(selected: selected);
    state = state.copyWith(entries: next);
  }

  void selectAll() {
    state = state.copyWith(
      entries: [
        for (final e in state.entries)
          e.errorText == null ? e.copyWith(selected: true) : e,
      ],
    );
  }

  void deselectAll() {
    state = state.copyWith(
      entries: [for (final e in state.entries) e.copyWith(selected: false)],
    );
  }

  void clearAll() {
    state = state.copyWith(
      urlsText: '',
      entries: const [],
      clearLastReport: true,
    );
  }

  void loadPlaylist(AnalyzeResponseModel analyzed) {
    final seen = <String>{};
    final items = <BatchEntryItem>[];
    for (final pe in analyzed.entries) {
      final dup = seen.contains(pe.videoId);
      seen.add(pe.videoId);
      items.add(
        BatchEntryItem(
          url: pe.url,
          title: pe.title,
          uploader: pe.uploader,
          videoId: pe.videoId,
          durationSec: pe.durationSec,
          alreadyConverted: pe.alreadyConverted,
          duplicateInBatch: dup,
          selected: !dup && !(state.skipConverted && pe.alreadyConverted),
        ),
      );
    }
    state = state.copyWith(
      urlsText: analyzed.canonicalUrl,
      entries: items,
      clearLastReport: true,
    );
  }

  static List<int> allowedBitratesFor(String format) {
    return switch (format) {
      'mp3' => [64, 96, 128, 192, 256, 320],
      'opus' => [64, 96, 128, 160, 192, 256],
      'wav' || 'flac' => <int>[],
      _ => [96, 128, 160, 192, 256, 320],
    };
  }

  Future<void> analyzeAll(AppLocalizations l10n) async {
    final lines = state.parsedLines;
    if (lines.isEmpty) return;

    state = state.copyWith(
      analyzing: true,
      entries: const [],
      clearLastReport: true,
    );

    final api = ref.read(apiClientProvider);
    final collected = <BatchEntryItem>[];
    final seenVideoIds = <String>{};

    try {
      if (lines.length == 1 && lines.first.contains('playlist?list=')) {
        final res = await api.analyzeUrl(lines.first);
        for (final item in res.entries) {
          final dup = seenVideoIds.contains(item.videoId);
          seenVideoIds.add(item.videoId);
          collected.add(
            BatchEntryItem(
              url: item.url,
              title: item.title,
              uploader: item.uploader,
              videoId: item.videoId,
              durationSec: item.durationSec,
              alreadyConverted: item.alreadyConverted,
              duplicateInBatch: dup,
              selected: !dup && !(state.skipConverted && item.alreadyConverted),
            ),
          );
        }
      } else {
        final batchRes = await api.analyzeBatch(lines);
        for (final item in batchRes) {
          if (item.ok && item.result != null) {
            final r = item.result!;
            if (r.kind == 'playlist') {
              for (final pe in r.entries) {
                final dup = seenVideoIds.contains(pe.videoId);
                seenVideoIds.add(pe.videoId);
                collected.add(
                  BatchEntryItem(
                    url: pe.url,
                    title: pe.title,
                    uploader: pe.uploader,
                    videoId: pe.videoId,
                    durationSec: pe.durationSec,
                    alreadyConverted: pe.alreadyConverted,
                    duplicateInBatch: dup,
                    selected:
                        !dup && !(state.skipConverted && pe.alreadyConverted),
                  ),
                );
              }
            } else {
              final vid = r.videoId;
              final dup = vid != null && seenVideoIds.contains(vid);
              if (vid != null) seenVideoIds.add(vid);
              collected.add(
                BatchEntryItem(
                  url: r.canonicalUrl,
                  title: r.title ?? r.canonicalUrl,
                  uploader: r.channel,
                  videoId: vid,
                  durationSec: r.durationSec,
                  alreadyConverted: r.alreadyConverted,
                  duplicateInBatch: dup,
                  selected:
                      !dup && !(state.skipConverted && r.alreadyConverted),
                ),
              );
            }
          } else {
            collected.add(
              BatchEntryItem(
                url: item.rawUrl,
                title: item.rawUrl,
                duplicateInBatch: item.duplicateInBatch,
                errorText: errorMessageForCode(
                  l10n,
                  item.errorCode,
                  item.errorMessage,
                ),
                selected: false,
              ),
            );
          }
        }
      }

      state = state.copyWith(entries: collected, analyzing: false);
    } catch (_) {
      state = state.copyWith(analyzing: false);
      rethrow;
    }
  }

  /// Queues either currently selected analyzed items OR raw pasted lines directly
  /// (automatically expanding playlist links if not analyzed yet).
  /// Never clears `urlsText` automatically; user clears via `clearAll`.
  Future<BatchJobResponseModel?> queueDirectOrSelected() async {
    final analyzedSelected =
        state.entries.where((e) => e.selected && e.errorText == null).toList();
    final rawLines = state.parsedLines;
    if (analyzedSelected.isEmpty && rawLines.isEmpty) return null;

    state = state.copyWith(queuing: true);
    final api = ref.read(apiClientProvider);
    final isLossless = state.format == 'wav' || state.format == 'flac';
    final opts = ConversionOptionsModel(
      format: state.format,
      bitrateMode: isLossless ? 'lossless' : 'cbr',
      bitrateKbps: isLossless ? null : state.bitrate,
    );

    try {
      final List<Map<String, dynamic>> jobItems = [];
      if (analyzedSelected.isNotEmpty) {
        for (final e in analyzedSelected) {
          jobItems.add({
            'source': {'type': 'url', 'url': e.url},
            'metadata': {'title': e.title},
          });
        }
      } else {
        for (final raw in rawLines) {
          if (raw.contains('playlist?list=')) {
            final res = await api.analyzeUrl(raw);
            for (final pe in res.entries) {
              jobItems.add({
                'source': {'type': 'url', 'url': pe.url},
                'metadata': {'title': pe.title},
              });
            }
          } else {
            jobItems.add({
              'source': {'type': 'url', 'url': raw},
            });
          }
        }
      }

      if (jobItems.isEmpty) {
        state = state.copyWith(queuing: false);
        return null;
      }

      final report = await api.createBatchJobs(
        items: jobItems,
        options: opts,
        outputDir: state.outputDir,
        skipAlreadyConverted: state.skipConverted,
      );
      await ref.read(jobsProvider.notifier).refresh();
      state = state.copyWith(lastReport: report, queuing: false);
      return report;
    } catch (_) {
      state = state.copyWith(queuing: false);
      rethrow;
    }
  }
}

// Shared persistent output directory override for Dashboard / Converter across navigation
class QuickFormState {
  const QuickFormState({
    this.urlText = '',
    this.analyzed,
    this.localPrepared,
    this.outputDir,
  });

  final String urlText;
  final AnalyzeResponseModel? analyzed;
  final PreparedLocalSource? localPrepared;
  final String? outputDir;

  QuickFormState copyWith({
    String? urlText,
    AnalyzeResponseModel? analyzed,
    bool clearAnalyzed = false,
    PreparedLocalSource? localPrepared,
    bool clearLocal = false,
    String? outputDir,
  }) {
    return QuickFormState(
      urlText: urlText ?? this.urlText,
      analyzed: clearAnalyzed ? null : (analyzed ?? this.analyzed),
      localPrepared: clearLocal ? null : (localPrepared ?? this.localPrepared),
      outputDir: outputDir ?? this.outputDir,
    );
  }
}

final dashboardFormProvider =
    NotifierProvider<DashboardFormNotifier, QuickFormState>(
  DashboardFormNotifier.new,
);

class DashboardFormNotifier extends Notifier<QuickFormState> {
  @override
  QuickFormState build() => const QuickFormState();

  void setUrlText(String text) {
    if (state.urlText == text) return;
    state = state.copyWith(urlText: text);
  }

  void setAnalyzed(AnalyzeResponseModel? a) => state = state.copyWith(
        analyzed: a,
        clearAnalyzed: a == null,
        clearLocal: a != null,
      );

  void setLocalPrepared(PreparedLocalSource? l) => state = state.copyWith(
        localPrepared: l,
        clearLocal: l == null,
        clearAnalyzed: l != null,
      );

  void setOutputDir(String? dir) => state = state.copyWith(outputDir: dir);

  void clear() => state = QuickFormState(outputDir: state.outputDir);
}


final converterFormProvider =
    NotifierProvider<ConverterFormNotifier, QuickFormState>(
  ConverterFormNotifier.new,
);

class ConverterFormNotifier extends Notifier<QuickFormState> {
  @override
  QuickFormState build() => const QuickFormState();

  void setUrlText(String text) {
    if (state.urlText == text) return;
    state = state.copyWith(urlText: text);
  }

  void setAnalyzed(AnalyzeResponseModel? a) => state = state.copyWith(
        analyzed: a,
        clearAnalyzed: a == null,
        clearLocal: a != null,
      );

  void setLocalPrepared(PreparedLocalSource? l) => state = state.copyWith(
        localPrepared: l,
        clearLocal: l == null,
        clearAnalyzed: l != null,
      );

  void setOutputDir(String? dir) => state = state.copyWith(outputDir: dir);

  void clear() => state = QuickFormState(outputDir: state.outputDir);
}

// Persistent YouTube Research & Discovery state (retains query, filters, results across tabs)
class YouTubeSearchState {
  const YouTubeSearchState({
    this.queryText = '',
    this.filters = const YouTubeSearchFilters(),
    this.results = const [],
    this.lastSearchedQuery = '',
    this.searching = false,
    this.showAdvancedFilters = false,
    this.wordPredictionEnabled = true,
    this.suggestOnlineUsed = false,
    this.gridView = true,
    this.clientSort = 'default',
    this.selectedIds = const {},
    this.suggestions = const [],
    this.history = const [],
    this.batchQuickPreset = 'mp3_192',
    this.batchQueuing = false,
  });

  final String queryText;
  final YouTubeSearchFilters filters;
  final List<YouTubeSearchResultModel> results;
  final String lastSearchedQuery;
  final bool searching;
  final bool showAdvancedFilters;
  final bool wordPredictionEnabled;
  final bool suggestOnlineUsed;
  final bool gridView;
  final String clientSort;
  final Set<String> selectedIds;
  final List<SuggestItemModel> suggestions;
  final List<SearchHistoryEntryModel> history;
  final String batchQuickPreset;
  final bool batchQueuing;

  List<YouTubeSearchResultModel> get sortedResults {
    if (clientSort == 'default' || results.length <= 1) return results;
    final copy = [...results];
    switch (clientSort) {
      case 'views_desc':
        copy.sort((a, b) => (b.viewCount ?? -1).compareTo(a.viewCount ?? -1));
      case 'duration_desc':
        copy.sort(
            (a, b) => (b.durationSec ?? -1).compareTo(a.durationSec ?? -1));
      case 'duration_asc':
        copy.sort((a, b) =>
            (a.durationSec ?? 1e12).compareTo(b.durationSec ?? 1e12));
    }
    return copy;
  }

  YouTubeSearchState copyWith({
    String? queryText,
    YouTubeSearchFilters? filters,
    List<YouTubeSearchResultModel>? results,
    String? lastSearchedQuery,
    bool? searching,
    bool? showAdvancedFilters,
    bool? wordPredictionEnabled,
    bool? suggestOnlineUsed,
    bool? gridView,
    String? clientSort,
    Set<String>? selectedIds,
    List<SuggestItemModel>? suggestions,
    List<SearchHistoryEntryModel>? history,
    String? batchQuickPreset,
    bool? batchQueuing,
  }) {
    return YouTubeSearchState(
      queryText: queryText ?? this.queryText,
      filters: filters ?? this.filters,
      results: results ?? this.results,
      lastSearchedQuery: lastSearchedQuery ?? this.lastSearchedQuery,
      searching: searching ?? this.searching,
      showAdvancedFilters: showAdvancedFilters ?? this.showAdvancedFilters,
      wordPredictionEnabled:
          wordPredictionEnabled ?? this.wordPredictionEnabled,
      suggestOnlineUsed: suggestOnlineUsed ?? this.suggestOnlineUsed,
      gridView: gridView ?? this.gridView,
      clientSort: clientSort ?? this.clientSort,
      selectedIds: selectedIds ?? this.selectedIds,
      suggestions: suggestions ?? this.suggestions,
      history: history ?? this.history,
      batchQuickPreset: batchQuickPreset ?? this.batchQuickPreset,
      batchQueuing: batchQueuing ?? this.batchQueuing,
    );
  }
}

final youtubeSearchProvider =
    NotifierProvider<YouTubeSearchNotifier, YouTubeSearchState>(
  YouTubeSearchNotifier.new,
);

class YouTubeSearchNotifier extends Notifier<YouTubeSearchState> {
  static const _predictPrefKey = 'aac_yt_word_prediction';
  int _suggestSeq = 0;
  final Map<String, List<SuggestItemModel>> _localSuggestCache = {};

  static String _foldTr(String input) {
    return input
        .replaceAll('İ', 'i')
        .replaceAll('I', 'ı')
        .toLowerCase()
        .replaceAll('ç', 'c')
        .replaceAll('ğ', 'g')
        .replaceAll('ı', 'i')
        .replaceAll('ö', 'o')
        .replaceAll('ş', 's')
        .replaceAll('ü', 'u')
        .trim();
  }

  @override
  YouTubeSearchState build() {
    Future.microtask(() async {
      await _loadPredictPref();
      await loadHistory();
    });
    return const YouTubeSearchState();
  }

  Future<void> _loadPredictPref() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getBool(_predictPrefKey);
      if (saved != null && saved != state.wordPredictionEnabled) {
        state = state.copyWith(wordPredictionEnabled: saved);
      }
    } catch (_) {}
  }

  void setQueryText(String q) {
    if (state.queryText == q) return;
    final normKey = '${state.wordPredictionEnabled}:${q.trim().toLowerCase()}';
    final cached = _localSuggestCache[normKey];
    if (cached != null) {
      state = state.copyWith(queryText: q, suggestions: cached);
      return;
    }
    // Instant local history pre-fill while typing before debounce completes
    final foldedTokens = _foldTr(q)
        .split(RegExp(r'\s+'))
        .where((t) => t.isNotEmpty)
        .toList();
    if (foldedTokens.isEmpty) {
      final hist = state.history
          .take(8)
          .map((h) => SuggestItemModel(text: h.query, source: 'history'))
          .toList();
      state = state.copyWith(queryText: q, suggestions: hist);
      return;
    }
    final quickLocal = state.history
        .where((h) {
          final f = _foldTr(h.query);
          return foldedTokens.every((t) => f.contains(t));
        })
        .take(5)
        .map((h) => SuggestItemModel(text: h.query, source: 'history'))
        .toList();
    if (quickLocal.isNotEmpty) {
      state = state.copyWith(queryText: q, suggestions: quickLocal);
    } else {
      state = state.copyWith(queryText: q);
    }
  }

  void setFilters(YouTubeSearchFilters filters) {
    state = state.copyWith(filters: filters);
  }

  void resetFilters() {
    state = state.copyWith(filters: const YouTubeSearchFilters());
  }

  void toggleAdvancedFilters() {
    state = state.copyWith(showAdvancedFilters: !state.showAdvancedFilters);
  }

  void toggleGridView() {
    state = state.copyWith(gridView: !state.gridView);
  }

  void setClientSort(String order) {
    state = state.copyWith(clientSort: order);
  }

  Future<void> setWordPrediction(bool enabled) async {
    state = state.copyWith(wordPredictionEnabled: enabled);
    await fetchSuggestions(state.queryText);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_predictPrefKey, enabled);
    } catch (_) {}
  }

  void toggleSelectResult(String id) {
    final next = {...state.selectedIds};
    if (next.contains(id)) {
      next.remove(id);
    } else {
      next.add(id);
    }
    state = state.copyWith(selectedIds: next);
  }

  void selectAllVideos() {
    final allVideoIds = state.results
        .where((r) => r.kind == 'video')
        .map((r) => r.id)
        .toSet();
    final allSelected = allVideoIds.isNotEmpty &&
        allVideoIds.every((id) => state.selectedIds.contains(id));
    state = state.copyWith(
      selectedIds: allSelected ? const {} : allVideoIds,
    );
  }

  void clearSelection() {
    state = state.copyWith(selectedIds: const {});
  }

  void setBatchQuickPreset(String preset) {
    state = state.copyWith(batchQuickPreset: preset);
  }

  Future<void> loadHistory() async {
    try {
      final rows =
          await ref.read(apiClientProvider).listSearchHistory(limit: 16);
      state = state.copyWith(history: rows);
    } catch (_) {}
  }

  Future<void> deleteHistoryItem(String id) async {
    try {
      await ref.read(apiClientProvider).deleteSearchHistoryItem(id);
      _localSuggestCache.clear();
      await loadHistory();
    } catch (_) {}
  }

  Future<void> clearHistory() async {
    try {
      await ref.read(apiClientProvider).clearSearchHistory();
      _localSuggestCache.clear();
      state = state.copyWith(history: const [], suggestions: const []);
    } catch (_) {}
  }

  Future<void> fetchSuggestions(String query) async {
    final seq = ++_suggestSeq;
    final online = state.wordPredictionEnabled;
    try {
      final res = await ref.read(apiClientProvider).suggestSearchQueries(
            query,
            online: online,
            limit: 10,
          );
      if (seq != _suggestSeq) return;
      final cacheKey = '$online:${query.trim().toLowerCase()}';
      if (res.suggestions.isNotEmpty) {
        if (_localSuggestCache.length >= 64) {
          _localSuggestCache.remove(_localSuggestCache.keys.first);
        }
        _localSuggestCache[cacheKey] = res.suggestions;
      }
      state = state.copyWith(
        suggestions: res.suggestions,
        suggestOnlineUsed: res.onlineUsed,
      );
    } catch (_) {}
  }

  Future<void> loadMoreResults() async {
    if (state.searching || state.lastSearchedQuery.isEmpty) return;
    final nextLimit = state.filters.limit < 36 ? 36 : state.filters.limit;
    state = state.copyWith(
      filters: state.filters.copyWith(limit: nextLimit),
    );
    await search(state.lastSearchedQuery);
  }

  Future<void> search([String? overrideQuery]) async {
    final q = (overrideQuery ?? state.queryText).trim();
    if (q.isEmpty) return;
    state = state.copyWith(
      queryText: q,
      searching: true,
      selectedIds: const {},
    );
    try {
      final resp = await ref.read(apiClientProvider).searchYouTube(
            q,
            filters: state.filters,
            saveHistory: true,
          );
      state = state.copyWith(
        searching: false,
        results: resp.results,
        lastSearchedQuery: resp.query,
      );
      unawaited(loadHistory());
    } catch (_) {
      state = state.copyWith(searching: false);
      rethrow;
    }
  }

  static ConversionOptionsModel optionsForQuickPreset(String preset) {
    return switch (preset) {
      'mp3_320' => const ConversionOptionsModel(
          format: 'mp3', bitrateMode: 'cbr', bitrateKbps: 320),
      'mp3_128' => const ConversionOptionsModel(
          format: 'mp3', bitrateMode: 'cbr', bitrateKbps: 128),
      'm4a_192' => const ConversionOptionsModel(
          format: 'm4a', bitrateMode: 'cbr', bitrateKbps: 192),
      'flac' =>
        const ConversionOptionsModel(format: 'flac', bitrateMode: 'lossless'),
      'wav' =>
        const ConversionOptionsModel(format: 'wav', bitrateMode: 'lossless'),
      'mp4_2160' => const ConversionOptionsModel(
          format: 'mp4',
          bitrateMode: 'cbr',
          bitrateKbps: 192,
          videoQuality: '2160p',
          videoCodec: 'h264',
        ),
      'mp4_1080' => const ConversionOptionsModel(
          format: 'mp4',
          bitrateMode: 'cbr',
          bitrateKbps: 192,
          videoQuality: '1080p',
          videoCodec: 'h264',
        ),
      'mp4_720' => const ConversionOptionsModel(
          format: 'mp4',
          bitrateMode: 'cbr',
          bitrateKbps: 192,
          videoQuality: '720p',
          videoCodec: 'h264',
        ),
      'mkv_1080' => const ConversionOptionsModel(
          format: 'mkv',
          bitrateMode: 'cbr',
          bitrateKbps: 192,
          videoQuality: '1080p',
        ),
      'webm_1080' => const ConversionOptionsModel(
          format: 'webm',
          bitrateMode: 'cbr',
          bitrateKbps: 160,
          videoQuality: '1080p',
          videoCodec: 'vp9',
        ),
      _ => const ConversionOptionsModel(
          format: 'mp3', bitrateMode: 'cbr', bitrateKbps: 192),
    };
  }

  Future<JobModel> quickDownloadSingle(
    YouTubeSearchResultModel item, {
    required String preset,
    String? outputDir,
  }) async {
    final job = await ref.read(apiClientProvider).createJob(
      source: {'type': 'url', 'url': item.canonicalUrl},
      options: optionsForQuickPreset(preset),
      metadata: {'title': item.title, if (item.channel != null) 'artist': item.channel},
      outputDir: outputDir,
    );
    await ref.read(jobsProvider.notifier).refresh();
    return job;
  }

  Future<BatchJobResponseModel?> downloadSelectedBatch({
    String? outputDir,
    ConversionOptionsModel? customOptions,
  }) async {
    final chosen = state.results
        .where((r) => state.selectedIds.contains(r.id) && r.kind == 'video')
        .toList();
    if (chosen.isEmpty) return null;

    state = state.copyWith(batchQueuing: true);
    try {
      final items = chosen
          .map(
            (r) => {
              'source': {'type': 'url', 'url': r.canonicalUrl},
              'metadata': {
                'title': r.title,
                if (r.channel != null) 'artist': r.channel,
              },
            },
          )
          .toList();
      final report = await ref.read(apiClientProvider).createBatchJobs(
            items: items,
            options: customOptions ?? optionsForQuickPreset(state.batchQuickPreset),
            outputDir: outputDir,
            skipAlreadyConverted: false,
          );
      await ref.read(jobsProvider.notifier).refresh();
      state = state.copyWith(batchQueuing: false, selectedIds: const {});
      return report;
    } catch (_) {
      state = state.copyWith(batchQueuing: false);
      rethrow;
    }
  }
}
