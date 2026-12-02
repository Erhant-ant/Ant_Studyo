import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/models/job_models.dart';
import '../../shared/models/media_models.dart';
import 'app_toast.dart';
import 'folder_picker_dialog.dart';
import 'protected_image.dart';
import 'skeleton_box.dart';

Future<JobModel?> showAdvancedDownloadDialog(
  BuildContext context,
  WidgetRef ref, {
  required String url,
  String? initialTitle,
  String? initialChannel,
  String? proxyThumbnailUrl,
  String? initialOutputDir,
}) {
  return showDialog<JobModel>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _AdvancedDownloadDialog(
      url: url,
      initialTitle: initialTitle,
      initialChannel: initialChannel,
      proxyThumbnailUrl: proxyThumbnailUrl,
      initialOutputDir: initialOutputDir,
    ),
  );
}

class _AdvancedDownloadDialog extends ConsumerStatefulWidget {
  const _AdvancedDownloadDialog({
    required this.url,
    this.initialTitle,
    this.initialChannel,
    this.proxyThumbnailUrl,
    this.initialOutputDir,
  });

  final String url;
  final String? initialTitle;
  final String? initialChannel;
  final String? proxyThumbnailUrl;
  final String? initialOutputDir;

  @override
  ConsumerState<_AdvancedDownloadDialog> createState() =>
      _AdvancedDownloadDialogState();
}

class _AdvancedDownloadDialogState
    extends ConsumerState<_AdvancedDownloadDialog> {
  final _titleCtrl = TextEditingController();
  final _artistCtrl = TextEditingController();
  final _albumCtrl = TextEditingController();
  final _yearCtrl = TextEditingController();
  final _trimStartCtrl = TextEditingController();
  final _trimEndCtrl = TextEditingController();

  bool _analyzing = true;
  String? _analyzeError;
  AnalyzeResponseModel? _analysis;

  bool _submitting = false;
  String _mode = 'audio'; // 'audio' | 'video'

  // Audio options
  String _audioFormat = 'mp3';
  String _bitrateMode = 'cbr';
  int _bitrateKbps = 192;
  int _vbrQuality = 2;
  int? _sampleRate;
  int? _channels;
  bool _normalize = false;
  bool _removeSilence = false;
  bool _carMode = false;
  bool _id3v1 = false;
  bool _embedCover = true;

  // Video options
  String _videoFormat = 'mp4';
  String _videoQuality = '1080p';
  String _videoCodec = 'h264';
  int _videoAudioBitrate = 192;
  bool _includeAudio = true;
  bool _downloadSubtitles = false;
  bool _embedSubtitles = true;
  Set<String> _selectedSubLangs = {'tr', 'en'};

  // Shared output options
  bool _saveThumbnail = false;
  bool _asciiFilenames = false;
  String _filenameTemplate = 'artist_title';
  String _duplicateBehavior = 'rename';
  String? _outputDir;

  EstimateResponseModel? _estimate;

  static const _audioFormats = ['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg', 'opus'];
  static const _videoFormats = ['mp4', 'mkv', 'webm'];
  static const _videoQualities = [
    'best',
    '2160p',
    '1440p',
    '1080p',
    '720p',
    '480p',
    '360p',
  ];

  @override
  void initState() {
    super.initState();
    _titleCtrl.text = widget.initialTitle ?? '';
    _artistCtrl.text = widget.initialChannel ?? '';
    _outputDir = widget.initialOutputDir;
    _initDefaultsAndAnalyze();
  }

  Future<void> _initDefaultsAndAnalyze() async {
    final s = ref.read(settingsProvider).asData?.value;
    if (s != null) {
      if (['mp4', 'mkv', 'webm'].contains(s.defaultFormat)) {
        _mode = 'video';
        _videoFormat = s.defaultFormat;
      } else {
        _mode = 'audio';
        _audioFormat = s.defaultFormat;
        if (s.defaultFormat == 'wav' || s.defaultFormat == 'flac') {
          _bitrateMode = 'lossless';
        } else if (s.defaultBitrate == 'vbr') {
          _bitrateMode = 'vbr';
        } else {
          _bitrateMode = 'cbr';
          _bitrateKbps = int.tryParse('${s.defaultBitrate}') ?? 192;
        }
      }
      _normalize = s.normalize;
      _carMode = s.carMode && _audioFormat == 'mp3';
      _embedCover = s.embedCover;
      _asciiFilenames = s.asciiFilenames;
      _filenameTemplate = s.filenameTemplate;
      _duplicateBehavior = s.duplicateBehavior;
      _outputDir ??= s.defaultOutputDir;
    }

    try {
      final res = await ref.read(apiClientProvider).analyzeUrl(widget.url);
      if (!mounted) return;
      setState(() {
        _analysis = res;
        _analyzing = false;
        _analyzeError = null;
        if ((res.track ?? res.title ?? '').isNotEmpty) {
          _titleCtrl.text = res.track ?? res.title ?? _titleCtrl.text;
        }
        if ((res.artist ?? res.channel ?? '').isNotEmpty) {
          _artistCtrl.text = res.artist ?? res.channel ?? _artistCtrl.text;
        }
        if ((res.album ?? '').isNotEmpty) {
          _albumCtrl.text = res.album!;
        }
        if (res.releaseYear != null) {
          _yearCtrl.text = '${res.releaseYear}';
        }
        if (res.subtitleLanguages.isNotEmpty) {
          final available = res.subtitleLanguages.map((e) => e.lang).toSet();
          final defaults = available.where((c) => c == 'tr' || c == 'en').toSet();
          if (defaults.isNotEmpty) {
            _selectedSubLangs = defaults;
          } else {
            _selectedSubLangs = {res.subtitleLanguages.first.lang};
          }
        }
      });
      await _refreshEstimate();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _analyzing = false;
        _analyzeError = localizedErrorMessage(AppLocalizations.of(context), e);
      });
    }
  }

  @override
  void dispose() {
    for (final c in [
      _titleCtrl,
      _artistCtrl,
      _albumCtrl,
      _yearCtrl,
      _trimStartCtrl,
      _trimEndCtrl,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  List<int> _allowedAudioBitrates() {
    if (_carMode) return const [128, 192, 256, 320];
    return switch (_audioFormat) {
      'mp3' => const [64, 96, 128, 192, 256, 320],
      'opus' => const [64, 96, 128, 160, 192, 256],
      'wav' || 'flac' => const [],
      _ => const [96, 128, 160, 192, 256, 320],
    };
  }

  ConversionOptionsModel _buildOptions() {
    final trimStart = double.tryParse(_trimStartCtrl.text.trim());
    final trimEnd = double.tryParse(_trimEndCtrl.text.trim());

    if (_mode == 'video') {
      return ConversionOptionsModel(
        format: _videoFormat,
        bitrateMode: 'cbr',
        bitrateKbps: _videoAudioBitrate,
        normalize: _normalize,
        trimStart: trimStart,
        trimEnd: trimEnd,
        embedCover: _videoFormat == 'mp4' ? _embedCover : false,
        stripCover: !_embedCover,
        asciiFilenames: _asciiFilenames,
        videoQuality: _videoQuality,
        videoCodec: _videoFormat == 'webm' ? 'vp9' : _videoCodec,
        includeAudio: _includeAudio,
        downloadSubtitles: _downloadSubtitles,
        subtitleLangs: _selectedSubLangs.isEmpty
            ? const ['tr', 'en']
            : _selectedSubLangs.take(5).toList(),
        embedSubtitles: _embedSubtitles && _videoFormat != 'webm',
        saveThumbnail: _saveThumbnail,
      );
    }

    final isLossless = _audioFormat == 'wav' || _audioFormat == 'flac';
    return ConversionOptionsModel(
      format: _carMode ? 'mp3' : _audioFormat,
      bitrateMode:
          _carMode ? 'cbr' : (isLossless ? 'lossless' : _bitrateMode),
      bitrateKbps: (isLossless || (!_carMode && _bitrateMode == 'vbr'))
          ? null
          : _bitrateKbps,
      vbrQuality: (!_carMode && _audioFormat == 'mp3' && _bitrateMode == 'vbr')
          ? _vbrQuality
          : null,
      sampleRate: _carMode
          ? 44100
          : (_audioFormat == 'opus' ? 48000 : _sampleRate),
      channels: _carMode ? 2 : _channels,
      normalize: _normalize,
      trimStart: trimStart,
      trimEnd: trimEnd,
      removeSilence: _removeSilence,
      carMode: _carMode,
      id3v1: _carMode ? true : _id3v1,
      embedCover: _embedCover,
      stripCover: !_embedCover,
      asciiFilenames: _asciiFilenames,
      saveThumbnail: _saveThumbnail,
    );
  }

  Future<void> _refreshEstimate() async {
    final dur = _analysis?.durationSec;
    if (dur == null || dur <= 0) return;
    int? srcBitrate;
    if (_mode == 'audio' && _analysis != null) {
      final abrs = _analysis!.audioFormats
          .map((e) => e.abrKbps)
          .whereType<double>()
          .toList();
      if (abrs.isNotEmpty) {
        abrs.sort();
        srcBitrate = abrs.last.round();
      }
    }
    try {
      final est = await ref.read(apiClientProvider).estimateSize(
            durationSec: dur,
            sourceBitrateKbps: srcBitrate,
            options: _buildOptions(),
          );
      if (!mounted) return;
      setState(() => _estimate = est);
    } catch (_) {}
  }

  Future<void> _pickFolder() async {
    final selected = await FolderPickerDialog.pick(
      context,
      initialPath: _outputDir ??
          ref.read(settingsProvider).asData?.value.defaultOutputDir,
    );
    if (selected != null && mounted) {
      setState(() => _outputDir = selected);
    }
  }

  Future<void> _submit() async {
    final l10n = AppLocalizations.of(context);
    setState(() => _submitting = true);
    try {
      final opts = _buildOptions();
      final job = await ref.read(apiClientProvider).createJob(
        source: {'type': 'url', 'url': _analysis?.canonicalUrl ?? widget.url},
        options: opts,
        metadata: {
          if (_titleCtrl.text.trim().isNotEmpty) 'title': _titleCtrl.text.trim(),
          if (_artistCtrl.text.trim().isNotEmpty)
            'artist': _artistCtrl.text.trim(),
          if (_albumCtrl.text.trim().isNotEmpty) 'album': _albumCtrl.text.trim(),
          if (int.tryParse(_yearCtrl.text.trim()) != null)
            'year': int.parse(_yearCtrl.text.trim()),
        },
        outputDir: _outputDir,
        filenameTemplate: _filenameTemplate,
        duplicateBehavior: _duplicateBehavior,
      );
      await ref.read(jobsProvider.notifier).refresh();
      if (!mounted) return;
      AppToast.show(context, '${l10n.ytQueuedSuccess}: ${job.title ?? job.id}',
          kind: ToastKind.success);
      Navigator.of(context).pop(job);
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final allowedBitrates = _allowedAudioBitrates();
    if (allowedBitrates.isNotEmpty && !allowedBitrates.contains(_bitrateKbps)) {
      _bitrateKbps = allowedBitrates.contains(192) ? 192 : allowedBitrates.last;
    }

    final analysis = _analysis;
    final coverSrc = analysis?.cachedThumbnailUrl ?? widget.proxyThumbnailUrl;
    final availableHeights = analysis?.videoFormats
            .map((v) => v.height)
            .whereType<int>()
            .toSet() ??
        const <int>{};

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 780, maxHeight: 760),
        child: Column(
          children: [
            // Title bar
            Container(
              padding: const EdgeInsets.fromLTRB(20, 14, 12, 14),
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainerHighest
                    .withValues(alpha: 0.45),
                border: Border(
                  bottom: BorderSide(color: theme.colorScheme.outline),
                ),
              ),
              child: Row(
                children: [
                  const Icon(Icons.tune_rounded, color: AppColors.primaryAccent),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      l10n.dlStudioTitle,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: _submitting ? null : () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ),

            // Body
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Media header card
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surface,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: theme.colorScheme.outline),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          TrackCoverArt(
                            coverUrl: coverSrc,
                            size: 84,
                            borderRadius: 10,
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  analysis?.title ??
                                      widget.initialTitle ??
                                      widget.url,
                                  style: theme.textTheme.titleMedium,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  '${analysis?.channel ?? widget.initialChannel ?? 'YouTube'} • ${AppFormatters.formatDuration(analysis?.durationSec)}',
                                  style: theme.textTheme.bodySmall,
                                ),
                                if (analysis != null &&
                                    analysis.downloadedFormats.isNotEmpty) ...[
                                  const SizedBox(height: 6),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 8, vertical: 3),
                                    decoration: BoxDecoration(
                                      color: AppColors.success
                                          .withValues(alpha: 0.14),
                                      borderRadius: BorderRadius.circular(6),
                                    ),
                                    child: Text(
                                      '${l10n.ytAlreadyInLibrary}: ${analysis.downloadedFormats.map((e) => e.toUpperCase()).join(', ')}',
                                      style: const TextStyle(
                                        color: AppColors.success,
                                        fontSize: 11,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ],
                                if (_analyzing) ...[
                                  const SizedBox(height: 10),
                                  const SkeletonBox(height: 16, width: 220),
                                ] else if (analysis != null &&
                                    analysis.videoFormats.isNotEmpty) ...[
                                  const SizedBox(height: 6),
                                  Text(
                                    '${l10n.dlDetectedResolutions}: ${analysis.videoFormats.take(5).map((v) => v.qualityLabel ?? '${v.height}p').join(' • ')}',
                                    style: theme.textTheme.bodySmall?.copyWith(
                                      color: AppColors.secondaryAccent,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),

                    if (_analyzeError != null) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.error.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                              color: AppColors.error.withValues(alpha: 0.4)),
                        ),
                        child: Text(
                          _analyzeError!,
                          style: const TextStyle(color: AppColors.error),
                        ),
                      ),
                    ],

                    if (analysis != null && analysis.kind == 'playlist') ...[
                      const SizedBox(height: 14),
                      FilledButton.icon(
                        onPressed: () {
                          ref
                              .read(batchConverterProvider.notifier)
                              .loadPlaylist(analysis);
                          Navigator.of(context).pop();
                          context.go('/batch');
                        },
                        icon: const Icon(Icons.playlist_add_rounded),
                        label: Text(
                            '${l10n.ytOpenPlaylistBatch} (${analysis.entries.length})'),
                      ),
                    ],

                    if (analysis == null || analysis.kind != 'playlist') ...[
                      const SizedBox(height: 16),

                      // Mode Selector (Audio vs Video)
                      SegmentedButton<String>(
                        segments: [
                          ButtonSegment(
                            value: 'audio',
                            icon: const Icon(Icons.audiotrack_rounded, size: 18),
                            label: Text(l10n.dlModeAudio),
                          ),
                          ButtonSegment(
                            value: 'video',
                            icon: const Icon(Icons.movie_rounded, size: 18),
                            label: Text(l10n.dlModeVideo),
                          ),
                        ],
                        selected: {_mode},
                        onSelectionChanged: (sel) {
                          setState(() => _mode = sel.first);
                          _refreshEstimate();
                        },
                      ),
                      const SizedBox(height: 16),

                      if (_mode == 'audio')
                        _buildAudioControls(l10n, allowedBitrates)
                      else
                        _buildVideoControls(l10n, analysis, availableHeights),

                      // Chapters (if available)
                      if (analysis != null && analysis.chapters.isNotEmpty) ...[
                        const SizedBox(height: 16),
                        Text(
                          l10n.dlChaptersTitle,
                          style: theme.textTheme.titleSmall,
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            ActionChip(
                              avatar: const Icon(Icons.all_inclusive_rounded,
                                  size: 16),
                              label: Text(l10n.dlFullVideo),
                              onPressed: () {
                                setState(() {
                                  _trimStartCtrl.clear();
                                  _trimEndCtrl.clear();
                                });
                                _refreshEstimate();
                              },
                            ),
                            ...analysis.chapters.take(20).map(
                                  (ch) => ActionChip(
                                    label: Text(
                                      '${AppFormatters.formatDuration(ch.startTime)} ${ch.title}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                    onPressed: () {
                                      setState(() {
                                        _trimStartCtrl.text =
                                            ch.startTime.toStringAsFixed(1);
                                        _trimEndCtrl.text =
                                            ch.endTime.toStringAsFixed(1);
                                      });
                                      _refreshEstimate();
                                    },
                                  ),
                                ),
                          ],
                        ),
                      ],

                      const SizedBox(height: 16),
                      const Divider(),
                      const SizedBox(height: 12),

                      // Trim + Metadata + Output folder
                      Wrap(
                        spacing: 12,
                        runSpacing: 12,
                        children: [
                          SizedBox(
                            width: 165,
                            child: TextField(
                              controller: _trimStartCtrl,
                              keyboardType:
                                  const TextInputType.numberWithOptions(
                                      decimal: true),
                              decoration:
                                  InputDecoration(labelText: l10n.trimStart),
                              onChanged: (_) => _refreshEstimate(),
                            ),
                          ),
                          SizedBox(
                            width: 165,
                            child: TextField(
                              controller: _trimEndCtrl,
                              keyboardType:
                                  const TextInputType.numberWithOptions(
                                      decimal: true),
                              decoration:
                                  InputDecoration(labelText: l10n.trimEnd),
                              onChanged: (_) => _refreshEstimate(),
                            ),
                          ),
                          SizedBox(
                            width: 240,
                            child: TextField(
                              controller: _titleCtrl,
                              decoration:
                                  InputDecoration(labelText: l10n.metaTitle),
                            ),
                          ),
                          SizedBox(
                            width: 200,
                            child: TextField(
                              controller: _artistCtrl,
                              decoration:
                                  InputDecoration(labelText: l10n.metaArtist),
                            ),
                          ),
                          SizedBox(
                            width: 180,
                            child: TextField(
                              controller: _albumCtrl,
                              decoration:
                                  InputDecoration(labelText: l10n.metaAlbum),
                            ),
                          ),
                          SizedBox(
                            width: 100,
                            child: TextField(
                              controller: _yearCtrl,
                              keyboardType: TextInputType.number,
                              decoration:
                                  InputDecoration(labelText: l10n.metaYear),
                            ),
                          ),
                        ],
                      ),

                      const SizedBox(height: 14),
                      Wrap(
                        spacing: 12,
                        runSpacing: 12,
                        children: [
                          SizedBox(
                            width: 220,
                            child: DropdownButtonFormField<String>(
                              isExpanded: true,
                              initialValue: _filenameTemplate,
                              decoration: InputDecoration(
                                  labelText: l10n.filenameTemplate),
                              items: const [
                                DropdownMenuItem(
                                    value: 'artist_title',
                                    child: Text('Sanatçı - Başlık')),
                                DropdownMenuItem(
                                    value: 'title', child: Text('Başlık')),
                                DropdownMenuItem(
                                    value: 'artist_album_title',
                                    child: Text('Sanatçı / Albüm / Başlık')),
                              ],
                              onChanged: (v) {
                                if (v != null) {
                                  setState(() => _filenameTemplate = v);
                                }
                              },
                            ),
                          ),
                          SizedBox(
                            width: 180,
                            child: DropdownButtonFormField<String>(
                              isExpanded: true,
                              initialValue: _duplicateBehavior,
                              decoration: InputDecoration(
                                  labelText: l10n.duplicateBehavior),
                              items: [
                                DropdownMenuItem(
                                    value: 'rename',
                                    child: Text(l10n.dupRename)),
                                DropdownMenuItem(
                                    value: 'skip', child: Text(l10n.dupSkip)),
                                DropdownMenuItem(
                                    value: 'overwrite',
                                    child: Text(l10n.dupOverwrite)),
                              ],
                              onChanged: (v) {
                                if (v != null) {
                                  setState(() => _duplicateBehavior = v);
                                }
                              },
                            ),
                          ),
                          SizedBox(
                            width: 310,
                            child: InkWell(
                              onTap: _pickFolder,
                              child: InputDecorator(
                                decoration: InputDecoration(
                                  labelText: l10n.outputFolder,
                                  suffixIcon:
                                      const Icon(Icons.folder_open_rounded),
                                ),
                                child: Text(
                                  _outputDir ?? '—',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),

                      if (_estimate != null &&
                          _estimate!.warnings.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.warning.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                                color: AppColors.warning.withValues(alpha: 0.45)),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.warning_amber_rounded,
                                  color: AppColors.warning, size: 18),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  _estimate!.warnings.first['message'] ?? '',
                                  style: theme.textTheme.bodySmall,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ],
                ),
              ),
            ),

            // Bottom Footer
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
              decoration: BoxDecoration(
                border: Border(top: BorderSide(color: theme.colorScheme.outline)),
              ),
              child: Row(
                children: [
                  if (_estimate != null)
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: AppColors.secondaryAccent.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '${l10n.estimatedSize}: ${_estimate!.isApproximate ? '~' : ''}${AppFormatters.formatBytes(_estimate!.estimatedBytes)}',
                        style: const TextStyle(
                          color: AppColors.secondaryAccent,
                          fontWeight: FontWeight.w600,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  const Spacer(),
                  TextButton(
                    onPressed:
                        _submitting ? null : () => Navigator.of(context).pop(),
                    child: Text(l10n.cancel),
                  ),
                  const SizedBox(width: 10),
                  if (analysis == null || analysis.kind != 'playlist')
                    FilledButton.icon(
                      onPressed: _submitting ? null : _submit,
                      icon: _submitting
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                  strokeWidth: 2, color: Colors.white),
                            )
                          : const Icon(Icons.download_rounded, size: 18),
                      label: Text(l10n.convertAndSave),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAudioControls(AppLocalizations l10n, List<int> allowedBitrates) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            SizedBox(
              width: 150,
              child: DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: _audioFormat,
                decoration: InputDecoration(labelText: l10n.outputFormat),
                items: _audioFormats
                    .map((f) => DropdownMenuItem(
                        value: f, child: Text(f.toUpperCase())))
                    .toList(),
                onChanged: _carMode
                    ? null
                    : (v) {
                        if (v == null) return;
                        setState(() {
                          _audioFormat = v;
                          if (v == 'wav' || v == 'flac') {
                            _bitrateMode = 'lossless';
                          } else if (_bitrateMode == 'lossless') {
                            _bitrateMode = 'cbr';
                          }
                          if (_audioFormat == 'opus') _sampleRate = 48000;
                        });
                        _refreshEstimate();
                      },
              ),
            ),
            if (_audioFormat == 'mp3' && !_carMode)
              SizedBox(
                width: 130,
                child: DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: _bitrateMode,
                  decoration: InputDecoration(labelText: l10n.bitrateMode),
                  items: const [
                    DropdownMenuItem(value: 'cbr', child: Text('CBR')),
                    DropdownMenuItem(value: 'vbr', child: Text('VBR')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _bitrateMode = v);
                      _refreshEstimate();
                    }
                  },
                ),
              ),
            if (allowedBitrates.isNotEmpty && _bitrateMode != 'vbr')
              SizedBox(
                width: 150,
                child: DropdownButtonFormField<int>(
                  isExpanded: true,
                  initialValue: _bitrateKbps,
                  decoration: InputDecoration(labelText: l10n.audioQuality),
                  items: allowedBitrates
                      .map((b) =>
                          DropdownMenuItem(value: b, child: Text('$b kbps')))
                      .toList(),
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _bitrateKbps = v);
                      _refreshEstimate();
                    }
                  },
                ),
              ),
            if (_audioFormat == 'mp3' && _bitrateMode == 'vbr' && !_carMode)
              SizedBox(
                width: 165,
                child: DropdownButtonFormField<int>(
                  isExpanded: true,
                  initialValue: _vbrQuality,
                  decoration: InputDecoration(labelText: l10n.audioQuality),
                  items: const [
                    DropdownMenuItem(value: 0, child: Text('V0 (~245k)')),
                    DropdownMenuItem(value: 2, child: Text('V2 (~190k)')),
                    DropdownMenuItem(value: 4, child: Text('V4 (~165k)')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _vbrQuality = v);
                      _refreshEstimate();
                    }
                  },
                ),
              ),
            SizedBox(
              width: 155,
              child: DropdownButtonFormField<int?>(
                isExpanded: true,
                initialValue: _sampleRate,
                decoration: InputDecoration(labelText: l10n.sampleRate),
                items: [
                  DropdownMenuItem<int?>(value: null, child: Text(l10n.auto)),
                  ...const [22050, 32000, 44100, 48000, 96000]
                      .where((sr) =>
                          (_audioFormat != 'mp3' || sr <= 48000) &&
                          (_audioFormat != 'opus' || sr == 48000))
                      .map((sr) =>
                          DropdownMenuItem<int?>(value: sr, child: Text('$sr Hz'))),
                ],
                onChanged: _carMode
                    ? null
                    : (v) => setState(() => _sampleRate = v),
              ),
            ),
            SizedBox(
              width: 140,
              child: DropdownButtonFormField<int?>(
                isExpanded: true,
                initialValue: _channels,
                decoration: InputDecoration(labelText: l10n.channels),
                items: [
                  DropdownMenuItem<int?>(value: null, child: Text(l10n.auto)),
                  DropdownMenuItem<int?>(value: 2, child: Text(l10n.stereo)),
                  DropdownMenuItem<int?>(value: 1, child: Text(l10n.mono)),
                ],
                onChanged:
                    _carMode ? null : (v) => setState(() => _channels = v),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilterChip(
              selected: _carMode,
              label: Text(l10n.carAudioMode),
              onSelected: (v) {
                setState(() {
                  _carMode = v;
                  if (v) {
                    _audioFormat = 'mp3';
                    _bitrateMode = 'cbr';
                    _sampleRate = 44100;
                    _channels = 2;
                    _id3v1 = true;
                    if (![128, 192, 256, 320].contains(_bitrateKbps)) {
                      _bitrateKbps = 192;
                    }
                  }
                });
                _refreshEstimate();
              },
            ),
            FilterChip(
              selected: _normalize,
              label: Text(l10n.normalizeAudio),
              onSelected: (v) => setState(() => _normalize = v),
            ),
            FilterChip(
              selected: _removeSilence,
              label: Text(l10n.removeSilence),
              onSelected: _carMode
                  ? null
                  : (v) => setState(() => _removeSilence = v),
            ),
            FilterChip(
              selected: _embedCover,
              label: Text(l10n.embedCover),
              onSelected: (v) => setState(() => _embedCover = v),
            ),
            FilterChip(
              selected: _saveThumbnail,
              label: Text(l10n.dlSaveThumbnail),
              onSelected: (v) => setState(() => _saveThumbnail = v),
            ),
            FilterChip(
              selected: _id3v1,
              label: Text(l10n.id3v1Tag),
              onSelected: _carMode ? null : (v) => setState(() => _id3v1 = v),
            ),
            FilterChip(
              selected: _asciiFilenames,
              label: Text(l10n.asciiFilenames),
              onSelected: (v) => setState(() => _asciiFilenames = v),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildVideoControls(
    AppLocalizations l10n,
    AnalyzeResponseModel? analysis,
    Set<int> availableHeights,
  ) {
    final subs = analysis?.subtitleLanguages ?? const <SubtitleTrackInfoModel>[];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            SizedBox(
              width: 150,
              child: DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: _videoFormat,
                decoration: InputDecoration(labelText: l10n.outputFormat),
                items: _videoFormats
                    .map((f) => DropdownMenuItem(
                        value: f, child: Text(f.toUpperCase())))
                    .toList(),
                onChanged: (v) {
                  if (v == null) return;
                  setState(() => _videoFormat = v);
                  _refreshEstimate();
                },
              ),
            ),
            SizedBox(
              width: 210,
              child: DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: _videoQuality,
                decoration: InputDecoration(labelText: l10n.dlVideoQuality),
                items: _videoQualities.map((q) {
                  final h = int.tryParse(q.replaceAll('p', ''));
                  final exists = h == null || availableHeights.isEmpty || availableHeights.contains(h);
                  final label = switch (q) {
                    'best' => 'En İyi / Best',
                    '2160p' => '2160p (4K Ultra HD)',
                    '1440p' => '1440p (2K QHD)',
                    '1080p' => '1080p (Full HD)',
                    '720p' => '720p (HD)',
                    '480p' => '480p (SD)',
                    _ => '360p',
                  };
                  return DropdownMenuItem(
                    value: q,
                    child: Text(
                      exists ? label : '$label (fallback)',
                      overflow: TextOverflow.ellipsis,
                    ),
                  );
                }).toList(),
                onChanged: (v) {
                  if (v == null) return;
                  setState(() => _videoQuality = v);
                  _refreshEstimate();
                },
              ),
            ),
            if (_videoFormat != 'webm')
              SizedBox(
                width: 210,
                child: DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: _videoCodec,
                  decoration: InputDecoration(labelText: l10n.dlVideoCodec),
                  items: [
                    DropdownMenuItem(value: 'auto', child: Text(l10n.dlCodecAuto)),
                    DropdownMenuItem(value: 'h264', child: Text(l10n.dlCodecH264)),
                    DropdownMenuItem(value: 'vp9', child: Text(l10n.dlCodecVp9)),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _videoCodec = v);
                  },
                ),
              ),
            if (_includeAudio)
              SizedBox(
                width: 150,
                child: DropdownButtonFormField<int>(
                  isExpanded: true,
                  initialValue: _videoAudioBitrate,
                  decoration: InputDecoration(labelText: l10n.audioQuality),
                  items: const [96, 128, 160, 192, 256, 320]
                      .map((b) =>
                          DropdownMenuItem(value: b, child: Text('$b kbps')))
                      .toList(),
                  onChanged: (v) {
                    if (v != null) {
                      setState(() => _videoAudioBitrate = v);
                      _refreshEstimate();
                    }
                  },
                ),
              ),
          ],
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilterChip(
              selected: _includeAudio,
              label: Text(l10n.dlIncludeAudio),
              onSelected: (v) {
                setState(() => _includeAudio = v);
                _refreshEstimate();
              },
            ),
            FilterChip(
              selected: _normalize,
              label: Text(l10n.normalizeAudio),
              onSelected: _includeAudio
                  ? (v) => setState(() => _normalize = v)
                  : null,
            ),
            FilterChip(
              selected: _downloadSubtitles,
              label: Text(l10n.dlSubtitles),
              onSelected: (v) => setState(() => _downloadSubtitles = v),
            ),
            if (_downloadSubtitles && _videoFormat != 'webm')
              FilterChip(
                selected: _embedSubtitles,
                label: Text(l10n.dlEmbedSubtitles),
                onSelected: (v) => setState(() => _embedSubtitles = v),
              ),
            FilterChip(
              selected: _saveThumbnail,
              label: Text(l10n.dlSaveThumbnail),
              onSelected: (v) => setState(() => _saveThumbnail = v),
            ),
            FilterChip(
              selected: _asciiFilenames,
              label: Text(l10n.asciiFilenames),
              onSelected: (v) => setState(() => _asciiFilenames = v),
            ),
          ],
        ),
        if (_downloadSubtitles) ...[
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: (subs.isNotEmpty
                    ? subs.take(12).map((s) => s.lang)
                    : const ['tr', 'en', 'de', 'fr', 'es'])
                .map(
                  (lang) => FilterChip(
                    selected: _selectedSubLangs.contains(lang),
                    label: Text(lang.toUpperCase()),
                    onSelected: (sel) {
                      setState(() {
                        final next = {..._selectedSubLangs};
                        if (sel && next.length < 5) {
                          next.add(lang);
                        } else if (!sel) {
                          next.remove(lang);
                        }
                        _selectedSubLangs = next;
                      });
                    },
                  ),
                )
                .toList(),
          ),
        ],
      ],
    );
  }
}
