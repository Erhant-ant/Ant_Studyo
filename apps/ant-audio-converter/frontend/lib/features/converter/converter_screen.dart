import 'package:cross_file/cross_file.dart';
import 'package:desktop_drop/desktop_drop.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/models/job_models.dart';
import '../../shared/models/media_models.dart';
import '../../shared/widgets/advanced_download_dialog.dart';
import '../../shared/widgets/app_toast.dart';
import '../../shared/widgets/folder_picker_dialog.dart';
import '../../shared/widgets/media_drop_helper.dart';
import '../../shared/widgets/protected_image.dart';

class ConverterScreen extends ConsumerStatefulWidget {
  const ConverterScreen({super.key});

  @override
  ConsumerState<ConverterScreen> createState() => _ConverterScreenState();
}

class _ConverterScreenState extends ConsumerState<ConverterScreen> {
  late final TextEditingController _urlCtrl;
  final _titleCtrl = TextEditingController();
  final _artistCtrl = TextEditingController();
  final _albumCtrl = TextEditingController();
  final _albumArtistCtrl = TextEditingController();
  final _trackNoCtrl = TextEditingController();
  final _yearCtrl = TextEditingController();
  final _genreCtrl = TextEditingController();
  final _trimStartCtrl = TextEditingController();
  final _trimEndCtrl = TextEditingController();

  bool _analyzing = false;
  bool _submitting = false;
  bool _dragging = false;
  double? _uploadProgress;

  EstimateResponseModel? _estimate;

  String _format = 'mp3';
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
  bool _stripCover = false;
  bool _asciiFilenames = false;
  String _filenameTemplate = 'artist_title';
  String _duplicateBehavior = 'rename';
  bool _defaultsLoaded = false;

  @override
  void initState() {
    super.initState();
    final saved = ref.read(converterFormProvider);
    _urlCtrl = TextEditingController(text: saved.urlText);
    final analyzed = saved.analyzed;
    if (analyzed != null) {
      _titleCtrl.text = analyzed.track ?? analyzed.title ?? '';
      _artistCtrl.text = analyzed.artist ?? '';
      _albumCtrl.text = analyzed.album ?? '';
      _yearCtrl.text = analyzed.releaseYear?.toString() ?? '';
    } else if (saved.localPrepared != null) {
      final fname = saved.localPrepared!.filename;
      _titleCtrl.text =
          fname.contains('.') ? fname.substring(0, fname.lastIndexOf('.')) : fname;
    }
  }

  @override
  void dispose() {
    for (final c in [
      _urlCtrl,
      _titleCtrl,
      _artistCtrl,
      _albumCtrl,
      _albumArtistCtrl,
      _trackNoCtrl,
      _yearCtrl,
      _genreCtrl,
      _trimStartCtrl,
      _trimEndCtrl,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  ConversionOptionsModel _currentOptions() {
    final isLossless = _format == 'wav' || _format == 'flac';
    return ConversionOptionsModel(
      format: _carMode ? 'mp3' : _format,
      bitrateMode: _carMode
          ? 'cbr'
          : (isLossless ? 'lossless' : _bitrateMode),
      bitrateKbps: (isLossless || (!_carMode && _bitrateMode == 'vbr'))
          ? null
          : _bitrateKbps,
      vbrQuality: (!_carMode && _format == 'mp3' && _bitrateMode == 'vbr')
          ? _vbrQuality
          : null,
      sampleRate: _carMode
          ? 44100
          : (_format == 'opus' ? 48000 : _sampleRate),
      channels: _carMode ? 2 : _channels,
      normalize: _normalize,
      trimStart: double.tryParse(_trimStartCtrl.text.trim()),
      trimEnd: double.tryParse(_trimEndCtrl.text.trim()),
      removeSilence: _removeSilence,
      carMode: _carMode,
      id3v1: _carMode ? true : _id3v1,
      embedCover: _stripCover ? false : _embedCover,
      stripCover: _stripCover,
      asciiFilenames: _asciiFilenames,
    );
  }

  Future<void> _refreshEstimate() async {
    final formState = ref.read(converterFormProvider);
    final analyzed = formState.analyzed;
    final localPrepared = formState.localPrepared;
    final duration = analyzed?.durationSec ?? localPrepared?.probe.durationSec;
    if (duration == null || duration <= 0) return;
    int? srcBitrate = localPrepared?.probe.bitrateKbps;
    if (srcBitrate == null && analyzed != null) {
      final abrs = analyzed.audioFormats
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
            durationSec: duration,
            sourceBitrateKbps: srcBitrate,
            options: _currentOptions(),
          );
      if (mounted) setState(() => _estimate = est);
    } catch (_) {}
  }

  Future<void> _analyzeUrl() async {
    final raw = _urlCtrl.text.trim();
    if (raw.isEmpty) return;
    final l10n = AppLocalizations.of(context);
    final form = ref.read(converterFormProvider.notifier);
    form.setUrlText(raw);
    setState(() {
      _analyzing = true;
      _estimate = null;
    });
    try {
      final res = await ref.read(apiClientProvider).analyzeUrl(raw);
      if (!mounted) return;
      form.setAnalyzed(res);
      setState(() {
        _analyzing = false;
        _titleCtrl.text = res.track ?? res.title ?? '';
        _artistCtrl.text = res.artist ?? '';
        _albumCtrl.text = res.album ?? '';
        _yearCtrl.text = res.releaseYear?.toString() ?? '';
      });
      await _refreshEstimate();
    } catch (e) {
      if (!mounted) return;
      setState(() => _analyzing = false);
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  Future<void> _pickLocalFile() async {
    final picked = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: allowedMediaExtensions,
    );
    if (picked == null || !mounted) return;
    await _loadLocalXFile(picked.xFile);
  }

  Future<void> _loadLocalXFile(XFile file) async {
    final l10n = AppLocalizations.of(context);
    final form = ref.read(converterFormProvider.notifier);
    setState(() {
      _uploadProgress = 0.0;
      _estimate = null;
    });
    try {
      final prep = await prepareXFileSource(
        api: ref.read(apiClientProvider),
        file: file,
        onUploadProgress: (sent, total) {
          if (!mounted || total <= 0) return;
          setState(() => _uploadProgress = sent / total);
        },
      );
      if (!mounted) return;
      final baseName = prep.filename.contains('.')
          ? prep.filename.substring(0, prep.filename.lastIndexOf('.'))
          : prep.filename;
      form.setLocalPrepared(prep);
      setState(() {
        _uploadProgress = null;
        _titleCtrl.text = baseName;
      });
      await _refreshEstimate();
    } catch (e) {
      if (!mounted) return;
      setState(() => _uploadProgress = null);
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  Future<void> _submit() async {
    final l10n = AppLocalizations.of(context);
    final formState = ref.read(converterFormProvider);
    Map<String, dynamic>? source;
    if (formState.localPrepared != null) {
      source = formState.localPrepared!.sourcePayload;
    } else if (formState.analyzed != null &&
        formState.analyzed!.kind != 'playlist') {
      source = {'type': 'url', 'url': formState.analyzed!.canonicalUrl};
    } else if (_urlCtrl.text.trim().isNotEmpty) {
      source = {'type': 'url', 'url': _urlCtrl.text.trim()};
    }
    if (source == null) return;

    final meta = <String, dynamic>{};
    if (_titleCtrl.text.trim().isNotEmpty) meta['title'] = _titleCtrl.text.trim();
    if (_artistCtrl.text.trim().isNotEmpty) meta['artist'] = _artistCtrl.text.trim();
    if (_albumCtrl.text.trim().isNotEmpty) meta['album'] = _albumCtrl.text.trim();
    if (_albumArtistCtrl.text.trim().isNotEmpty) {
      meta['album_artist'] = _albumArtistCtrl.text.trim();
    }
    final trackNum = int.tryParse(_trackNoCtrl.text.trim());
    if (trackNum != null) meta['track_number'] = trackNum;
    final yearNum = int.tryParse(_yearCtrl.text.trim());
    if (yearNum != null) meta['year'] = yearNum;
    if (_genreCtrl.text.trim().isNotEmpty) meta['genre'] = _genreCtrl.text.trim();

    setState(() => _submitting = true);
    try {
      await ref.read(apiClientProvider).createJob(
            source: source,
            options: _currentOptions(),
            metadata: meta,
            outputDir: formState.outputDir,
            filenameTemplate: _filenameTemplate,
            duplicateBehavior: _duplicateBehavior,
          );
      if (!mounted) return;
      await ref.read(jobsProvider.notifier).refresh();
      if (!mounted) return;
      AppToast.show(context, l10n.addToQueue, kind: ToastKind.success);
      setState(() => _submitting = false);
      context.go('/queue');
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
    final settingsVal = ref.watch(settingsProvider).asData?.value;
    final formState = ref.watch(converterFormProvider);
    if (!_defaultsLoaded && settingsVal != null) {
      _defaultsLoaded = true;
      _format = settingsVal.defaultFormat;
      _bitrateMode = settingsVal.defaultBitrate == 'vbr' ? 'vbr' : 'cbr';
      _bitrateKbps = settingsVal.defaultBitrate is int
          ? settingsVal.defaultBitrate as int
          : 192;
      _normalize = settingsVal.normalize;
      _carMode = settingsVal.carMode;
      _embedCover = settingsVal.embedCover;
      _asciiFilenames = settingsVal.asciiFilenames;
      _filenameTemplate = settingsVal.filenameTemplate;
      _duplicateBehavior = settingsVal.duplicateBehavior;
      if (formState.outputDir == null) {
        Future.microtask(() => ref
            .read(converterFormProvider.notifier)
            .setOutputDir(settingsVal.defaultOutputDir));
      }
    }
    final activeOutputDir = formState.outputDir ?? settingsVal?.defaultOutputDir;

    final allowedBitrates = _carMode
        ? [128, 192, 256, 320]
        : switch (_format) {
            'mp3' => [64, 96, 128, 192, 256, 320],
            'opus' => [64, 96, 128, 160, 192, 256],
            'wav' || 'flac' => <int>[],
            _ => [96, 128, 160, 192, 256, 320],
          };
    if (allowedBitrates.isNotEmpty && !allowedBitrates.contains(_bitrateKbps)) {
      _bitrateKbps =
          allowedBitrates.contains(192) ? 192 : allowedBitrates.last;
    }

    final allowedSampleRates = _format == 'opus'
        ? [48000]
        : (_format == 'mp3'
            ? [22050, 32000, 44100, 48000]
            : [22050, 32000, 44100, 48000, 96000]);

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l10n.navConverter, style: theme.textTheme.headlineMedium),
          const SizedBox(height: 18),

          // Source Input Card
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _urlCtrl,
                          onChanged: (v) => ref
                              .read(converterFormProvider.notifier)
                              .setUrlText(v),
                          onSubmitted: (_) => _analyzeUrl(),
                          decoration: InputDecoration(
                            labelText: l10n.urlLabel,
                            hintText: l10n.urlHint,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton.icon(
                        onPressed: () async {
                          final d =
                              await Clipboard.getData(Clipboard.kTextPlain);
                          if (d?.text != null && mounted) {
                            final text = d!.text!.trim();
                            _urlCtrl.text = text;
                            ref
                                .read(converterFormProvider.notifier)
                                .setUrlText(text);
                          }
                        },
                        icon: const Icon(Icons.content_paste_rounded, size: 18),
                        label: Text(l10n.paste),
                      ),
                      const SizedBox(width: 8),
                      FilledButton.icon(
                        onPressed: _analyzing ? null : _analyzeUrl,
                        icon: _analyzing
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.analytics_outlined, size: 18),
                        label: Text(l10n.analyze),
                      ),
                      const SizedBox(width: 8),
                      FilledButton.tonalIcon(
                        onPressed: _urlCtrl.text.trim().isEmpty
                            ? () => context.go('/youtube')
                            : () => showAdvancedDownloadDialog(
                                  context,
                                  ref,
                                  url: _urlCtrl.text.trim(),
                                  initialOutputDir: activeOutputDir,
                                ),
                        icon: Icon(
                          _urlCtrl.text.trim().isEmpty
                              ? Icons.travel_explore_rounded
                              : Icons.tune_rounded,
                          size: 18,
                        ),
                        label: Text(
                          _urlCtrl.text.trim().isEmpty
                              ? l10n.navYoutube
                              : l10n.ytAdvancedDownload,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  DropTarget(
                    onDragEntered: (_) => setState(() => _dragging = true),
                    onDragExited: (_) => setState(() => _dragging = false),
                    onDragDone: (details) {
                      setState(() => _dragging = false);
                      if (details.files.isNotEmpty) {
                        _loadLocalXFile(details.files.first);
                      }
                    },
                    child: OutlinedButton.icon(
                      onPressed: _pickLocalFile,
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        backgroundColor: _dragging
                            ? theme.colorScheme.primary.withValues(alpha: 0.1)
                            : null,
                      ),
                      icon: const Icon(Icons.upload_file_rounded),
                      label: Text('${l10n.pickLocalFile} — ${l10n.dropZoneTitle}'),
                    ),
                  ),
                  if (_uploadProgress != null) ...[
                    const SizedBox(height: 8),
                    LinearProgressIndicator(value: _uploadProgress),
                  ],
                  if (formState.analyzed != null) ...[
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        TrackCoverArt(
                          coverUrl: formState.analyzed!.cachedThumbnailUrl,
                          requiresAuthHeader: true,
                          size: 64,
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                formState.analyzed!.title ??
                                    formState.analyzed!.canonicalUrl,
                                style: theme.textTheme.titleMedium,
                              ),
                              Text(
                                '${formState.analyzed!.channel ?? ''} • ${AppFormatters.formatDuration(formState.analyzed!.durationSec)} • ID: ${formState.analyzed!.videoId ?? '-'}',
                                style: theme.textTheme.bodySmall,
                              ),
                              if (formState.analyzed!.audioFormats.isNotEmpty)
                                Text(
                                  '${l10n.availableFormats}: ${formState.analyzed!.audioFormats.take(4).map((f) => '${f.acodec ?? f.ext} ${f.abrKbps?.round() ?? '?'}kbps').join(' | ')}',
                                  style: theme.textTheme.bodySmall,
                                ),
                              if (formState.analyzed!.kind == 'playlist') ...[
                                const SizedBox(height: 8),
                                OutlinedButton.icon(
                                  onPressed: () {
                                    ref
                                        .read(batchConverterProvider.notifier)
                                        .loadPlaylist(formState.analyzed!);
                                    context.go('/batch');
                                  },
                                  icon: const Icon(Icons.playlist_add_rounded,
                                      size: 16),
                                  label: Text(
                                      '${l10n.navBatch} (${formState.analyzed!.entries.length})'),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Audio Settings & Car Compatibility
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _carMode,
                    title: Text(l10n.carAudioMode),
                    subtitle: Text(l10n.carAudioSubtitle),
                    onChanged: (v) {
                      setState(() {
                        _carMode = v;
                        if (v) {
                          _format = 'mp3';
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
                  const Divider(),
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 14,
                    runSpacing: 14,
                    children: [
                      SizedBox(
                        width: 170,
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _format,
                          decoration:
                              InputDecoration(labelText: l10n.outputFormat),
                          items: const [
                            'mp3',
                            'wav',
                            'flac',
                            'm4a',
                            'aac',
                            'ogg',
                            'opus',
                          ]
                              .map((f) => DropdownMenuItem(
                                    value: f,
                                    child: Text(f.toUpperCase()),
                                  ))
                              .toList(),
                          onChanged: _carMode
                              ? null
                              : (v) {
                                  if (v == null) return;
                                  setState(() {
                                    _format = v;
                                    if (v == 'wav' || v == 'flac') {
                                      _bitrateMode = 'lossless';
                                    } else if (_bitrateMode == 'lossless') {
                                      _bitrateMode = 'cbr';
                                    }
                                    if (_format == 'opus') {
                                      _sampleRate = 48000;
                                    } else if (_format == 'mp3' &&
                                        (_sampleRate ?? 0) > 48000) {
                                      _sampleRate = 48000;
                                    }
                                  });
                                  _refreshEstimate();
                                },
                        ),
                      ),
                      if (_format == 'mp3' && !_carMode)
                        SizedBox(
                          width: 150,
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: _bitrateMode,
                            decoration:
                                InputDecoration(labelText: l10n.bitrateMode),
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
                          width: 165,
                          child: DropdownButtonFormField<int>(
                            isExpanded: true,
                            initialValue: _bitrateKbps,
                            decoration:
                                InputDecoration(labelText: l10n.audioQuality),
                            items: allowedBitrates
                                .map((b) => DropdownMenuItem(
                                      value: b,
                                      child: Text('$b kbps'),
                                    ))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) {
                                setState(() => _bitrateKbps = v);
                                _refreshEstimate();
                              }
                            },
                          ),
                        ),
                      if (_format == 'mp3' && _bitrateMode == 'vbr' && !_carMode)
                        SizedBox(
                          width: 175,
                          child: DropdownButtonFormField<int>(
                            isExpanded: true,
                            initialValue: _vbrQuality,
                            decoration:
                                InputDecoration(labelText: l10n.audioQuality),
                            items: const [
                              DropdownMenuItem(
                                  value: 0,
                                  child: Text('V0 (~245 kbps)',
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 2,
                                  child: Text('V2 (~190 kbps)',
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 4,
                                  child: Text('V4 (~165 kbps)',
                                      overflow: TextOverflow.ellipsis)),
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
                        width: 170,
                        child: DropdownButtonFormField<int?>(
                          isExpanded: true,
                          initialValue: allowedSampleRates.contains(_sampleRate)
                              ? _sampleRate
                              : null,
                          decoration:
                              InputDecoration(labelText: l10n.sampleRate),
                          items: [
                            DropdownMenuItem<int?>(
                              value: null,
                              child: Text(l10n.auto,
                                  overflow: TextOverflow.ellipsis),
                            ),
                            ...allowedSampleRates.map(
                              (sr) => DropdownMenuItem<int?>(
                                value: sr,
                                child: Text('$sr Hz'),
                              ),
                            ),
                          ],
                          onChanged: _carMode
                              ? null
                              : (v) {
                                  setState(() => _sampleRate = v);
                                  _refreshEstimate();
                                },
                        ),
                      ),
                      SizedBox(
                        width: 165,
                        child: DropdownButtonFormField<int?>(
                          isExpanded: true,
                          initialValue: _channels,
                          decoration: InputDecoration(labelText: l10n.channels),
                          items: [
                            DropdownMenuItem<int?>(
                                value: null,
                                child: Text(l10n.auto,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem<int?>(
                                value: 1,
                                child: Text(l10n.mono,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem<int?>(
                                value: 2,
                                child: Text(l10n.stereo,
                                    overflow: TextOverflow.ellipsis)),
                          ],
                          onChanged: _carMode
                              ? null
                              : (v) {
                                  setState(() => _channels = v);
                                  _refreshEstimate();
                                },
                        ),
                      ),
                      SizedBox(
                        width: 140,
                        child: TextField(
                          controller: _trimStartCtrl,
                          keyboardType: TextInputType.number,
                          decoration:
                              InputDecoration(labelText: l10n.trimStart),
                          onChanged: (_) => _refreshEstimate(),
                        ),
                      ),
                      SizedBox(
                        width: 140,
                        child: TextField(
                          controller: _trimEndCtrl,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(labelText: l10n.trimEnd),
                          onChanged: (_) => _refreshEstimate(),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 16,
                    runSpacing: 6,
                    children: [
                      FilterChip(
                        selected: _normalize,
                        label: Text(l10n.normalizeAudio),
                        onSelected: (v) => setState(() => _normalize = v),
                      ),
                      FilterChip(
                        selected: _removeSilence,
                        label: Text(l10n.removeSilence),
                        onSelected: (v) => setState(() => _removeSilence = v),
                      ),
                      FilterChip(
                        selected: _id3v1,
                        label: Text(l10n.id3v1Tag),
                        onSelected: _carMode
                            ? null
                            : (v) => setState(() => _id3v1 = v),
                      ),
                      FilterChip(
                        selected: _stripCover,
                        label: Text(l10n.stripCover),
                        onSelected: (v) => setState(() => _stripCover = v),
                      ),
                      FilterChip(
                        selected: _asciiFilenames,
                        label: Text(l10n.asciiFilenames),
                        onSelected: (v) => setState(() => _asciiFilenames = v),
                      ),
                    ],
                  ),
                  if (_estimate != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      '${l10n.estimatedSize}: ${AppFormatters.formatBytes(_estimate!.estimatedBytes)}${_estimate!.isApproximate ? ' (${l10n.approx})' : ''}',
                      style: theme.textTheme.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                        color: AppColors.secondaryAccent,
                      ),
                    ),
                    for (final w in _estimate!.warnings)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text(
                          w['message']?.toString() ?? '',
                          style: const TextStyle(
                            color: AppColors.warning,
                            fontSize: 12,
                          ),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Metadata & Output Destination
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l10n.metadataSection, style: theme.textTheme.titleMedium),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    children: [
                      SizedBox(
                        width: 240,
                        child: TextField(
                          controller: _titleCtrl,
                          decoration: InputDecoration(labelText: l10n.metaTitle),
                        ),
                      ),
                      SizedBox(
                        width: 220,
                        child: TextField(
                          controller: _artistCtrl,
                          decoration:
                              InputDecoration(labelText: l10n.metaArtist),
                        ),
                      ),
                      SizedBox(
                        width: 220,
                        child: TextField(
                          controller: _albumCtrl,
                          decoration: InputDecoration(labelText: l10n.metaAlbum),
                        ),
                      ),
                      SizedBox(
                        width: 200,
                        child: TextField(
                          controller: _albumArtistCtrl,
                          decoration:
                              InputDecoration(labelText: l10n.metaAlbumArtist),
                        ),
                      ),
                      SizedBox(
                        width: 110,
                        child: TextField(
                          controller: _trackNoCtrl,
                          keyboardType: TextInputType.number,
                          decoration:
                              InputDecoration(labelText: l10n.metaTrackNumber),
                        ),
                      ),
                      SizedBox(
                        width: 110,
                        child: TextField(
                          controller: _yearCtrl,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(labelText: l10n.metaYear),
                        ),
                      ),
                      SizedBox(
                        width: 160,
                        child: TextField(
                          controller: _genreCtrl,
                          decoration: InputDecoration(labelText: l10n.metaGenre),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  const Divider(),
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      SizedBox(
                        width: 270,
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _filenameTemplate,
                          decoration: InputDecoration(
                              labelText: l10n.filenameTemplate),
                          items: const [
                            DropdownMenuItem(
                                value: 'title',
                                child: Text('Şarkı Adı.mp3',
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'artist_title',
                                child: Text('Sanatçı - Şarkı Adı.mp3',
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'index_artist_title',
                                child: Text('001 - Sanatçı - Şarkı Adı.mp3',
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'artist_album_title',
                                child: Text('Sanatçı/Albüm/Şarkı Adı.mp3',
                                    overflow: TextOverflow.ellipsis)),
                          ],
                          onChanged: (v) {
                            if (v != null) {
                              setState(() => _filenameTemplate = v);
                            }
                          },
                        ),
                      ),
                      SizedBox(
                        width: 230,
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _duplicateBehavior,
                          decoration: InputDecoration(
                              labelText: l10n.duplicateBehavior),
                          items: [
                            DropdownMenuItem(
                                value: 'rename',
                                child: Text(l10n.dupRename,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'skip',
                                child: Text(l10n.dupSkip,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'overwrite',
                                child: Text(l10n.dupOverwrite,
                                    overflow: TextOverflow.ellipsis)),
                          ],
                          onChanged: (v) {
                            if (v != null) {
                              setState(() => _duplicateBehavior = v);
                            }
                          },
                        ),
                      ),
                      ConstrainedBox(
                        constraints:
                            const BoxConstraints(minWidth: 260, maxWidth: 420),
                        child: InkWell(
                          onTap: () async {
                            final picked = await FolderPickerDialog.pick(
                                context,
                                initialPath: activeOutputDir);
                            if (picked != null && mounted) {
                              ref
                                  .read(converterFormProvider.notifier)
                                  .setOutputDir(picked);
                            }
                          },
                          child: InputDecorator(
                            decoration: InputDecoration(
                              labelText: l10n.outputFolder,
                              suffixIcon: const Icon(Icons.folder_open_rounded),
                            ),
                            child: Text(
                              activeOutputDir ?? '—',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                      ),
                      FilledButton.icon(
                        onPressed: _submitting ? null : _submit,
                        icon: _submitting
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.play_arrow_rounded),
                        label: Text(l10n.convertAndSave),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
