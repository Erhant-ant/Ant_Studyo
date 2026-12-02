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
import '../../shared/widgets/skeleton_box.dart';

class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  late final TextEditingController _urlCtrl;
  bool _analyzing = false;
  bool _submitting = false;
  bool _dragging = false;
  double? _uploadProgress;

  String _format = 'mp3';
  int _bitrate = 192;
  bool _initializedDefaults = false;

  @override
  void initState() {
    super.initState();
    _urlCtrl = TextEditingController(
      text: ref.read(dashboardFormProvider).urlText,
    );
  }

  @override
  void dispose() {
    _urlCtrl.dispose();
    super.dispose();
  }

  Future<void> _pasteFromClipboard() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    if (!mounted) return;
    if (data?.text != null && data!.text!.trim().isNotEmpty) {
      final text = data.text!.trim();
      _urlCtrl.text = text;
      ref.read(dashboardFormProvider.notifier).setUrlText(text);
    }
  }

  Future<void> _analyze() async {
    final raw = _urlCtrl.text.trim();
    if (raw.isEmpty) return;
    final l10n = AppLocalizations.of(context);
    final form = ref.read(dashboardFormProvider.notifier);
    form.setUrlText(raw);
    setState(() => _analyzing = true);
    try {
      final res = await ref.read(apiClientProvider).analyzeUrl(raw);
      if (!mounted) return;
      form.setAnalyzed(res);
      setState(() => _analyzing = false);
    } catch (e) {
      if (!mounted) return;
      setState(() => _analyzing = false);
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  Future<void> _pickFile() async {
    final picked = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: allowedMediaExtensions,
    );
    if (picked == null || !mounted) return;
    await _prepareXFile(picked.xFile);
  }

  Future<void> _prepareXFile(XFile file) async {
    final l10n = AppLocalizations.of(context);
    final form = ref.read(dashboardFormProvider.notifier);
    setState(() => _uploadProgress = 0.0);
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
      form.setLocalPrepared(prep);
      setState(() => _uploadProgress = null);
    } catch (e) {
      if (!mounted) return;
      setState(() => _uploadProgress = null);
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  Future<void> _pickOutputFolder() async {
    final currentDir = ref.read(dashboardFormProvider).outputDir ??
        ref.read(settingsProvider).asData?.value.defaultOutputDir;
    final selected =
        await FolderPickerDialog.pick(context, initialPath: currentDir);
    if (selected != null && mounted) {
      ref.read(dashboardFormProvider.notifier).setOutputDir(selected);
    }
  }

  Future<void> _convertAndSave() async {
    final l10n = AppLocalizations.of(context);
    final api = ref.read(apiClientProvider);
    final formState = ref.read(dashboardFormProvider);
    final isLossless = _format == 'wav' || _format == 'flac';

    final opts = ConversionOptionsModel(
      format: _format,
      bitrateMode: isLossless ? 'lossless' : 'cbr',
      bitrateKbps: isLossless ? null : _bitrate,
    );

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
    setState(() => _submitting = true);
    try {
      await api.createJob(
        source: source,
        options: opts,
        outputDir: formState.outputDir,
      );
      if (!mounted) return;
      await ref.read(jobsProvider.notifier).refresh();
      if (!mounted) return;
      AppToast.show(context, l10n.addToQueue, kind: ToastKind.success);
      ref.read(dashboardFormProvider.notifier).clear();
      _urlCtrl.clear();
      setState(() => _submitting = false);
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
    final statsAsync = ref.watch(statsProvider);
    final usbAsync = ref.watch(usbDrivesProvider);
    final sysAsync = ref.watch(systemStatusProvider);
    final settingsAsync = ref.watch(settingsProvider);
    final jobsState = ref.watch(jobsProvider);
    final backendOk = ref.watch(backendConnectedProvider);

    final settingsVal = settingsAsync.asData?.value;
    final formState = ref.watch(dashboardFormProvider);
    if (!_initializedDefaults && settingsVal != null) {
      _initializedDefaults = true;
      _format = settingsVal.defaultFormat;
      _bitrate = settingsVal.defaultBitrate is int
          ? settingsVal.defaultBitrate as int
          : 192;
      if (formState.outputDir == null) {
        Future.microtask(() => ref
            .read(dashboardFormProvider.notifier)
            .setOutputDir(settingsVal.defaultOutputDir));
      }
    }
    final activeOutputDir = formState.outputDir ?? settingsVal?.defaultOutputDir;

    final bitratesForFormat = switch (_format) {
      'mp3' => [64, 96, 128, 192, 256, 320],
      'opus' => [64, 96, 128, 160, 192, 256],
      'wav' || 'flac' => <int>[],
      _ => [96, 128, 160, 192, 256, 320],
    };
    if (bitratesForFormat.isNotEmpty && !bitratesForFormat.contains(_bitrate)) {
      _bitrate = bitratesForFormat.contains(192) ? 192 : bitratesForFormat.last;
    }

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l10n.appTitle, style: theme.textTheme.headlineMedium),
                    const SizedBox(height: 4),
                    Text(l10n.brandTagline, style: theme.textTheme.bodySmall),
                  ],
                ),
              ),
              FilledButton.tonalIcon(
                onPressed: () => context.go('/youtube'),
                icon: const Icon(Icons.travel_explore_rounded, size: 18),
                label: Text(l10n.navYoutube),
              ),
              const SizedBox(width: 10),
              OutlinedButton.icon(
                onPressed: () {
                  ref.invalidate(statsProvider);
                  ref.invalidate(usbDrivesProvider);
                  ref.invalidate(systemStatusProvider);
                  ref.read(jobsProvider.notifier).refresh();
                },
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(l10n.refresh),
              ),
            ],
          ),
          const SizedBox(height: 20),

          // Stats Grid
          LayoutBuilder(
            builder: (context, constraints) {
              final cols = constraints.maxWidth >= 960
                  ? 4
                  : (constraints.maxWidth >= 560 ? 2 : 1);
              final cardWidth =
                  (constraints.maxWidth - (cols - 1) * 14) / cols;

              final stats = statsAsync.asData?.value;
              final drives = usbAsync.asData?.value ?? const [];
              final sys = sysAsync.asData?.value;

              return Wrap(
                spacing: 14,
                runSpacing: 14,
                children: [
                  _StatCard(
                    width: cardWidth,
                    icon: Icons.library_music_rounded,
                    accent: AppColors.primaryAccent,
                    label: l10n.statTotalConverted,
                    value: statsAsync.isLoading
                        ? null
                        : '${stats?.completedMediaCount ?? 0}',
                  ),
                  _StatCard(
                    width: cardWidth,
                    icon: Icons.sd_storage_rounded,
                    accent: AppColors.secondaryAccent,
                    label: l10n.statArchiveSize,
                    value: statsAsync.isLoading
                        ? null
                        : AppFormatters.formatBytes(
                            stats?.totalArchiveSizeBytes),
                  ),
                  _StatCard(
                    width: cardWidth,
                    icon: Icons.disc_full_outlined,
                    accent: AppColors.success,
                    label: l10n.statFreeDisk,
                    value: statsAsync.isLoading
                        ? null
                        : AppFormatters.formatBytes(
                            stats?.outputDiskFreeBytes),
                  ),
                  _StatCard(
                    width: cardWidth,
                    icon: Icons.usb_rounded,
                    accent: AppColors.warning,
                    label: l10n.statUsbDrives,
                    value: usbAsync.isLoading
                        ? null
                        : (drives.isEmpty
                            ? '0'
                            : '${drives.length} (${drives.map((d) => d.driveLetter).join(', ')})'),
                    subtitle: sys == null
                        ? null
                        : '${backendOk ? l10n.backendConnected : l10n.backendDisconnected} • ${sys.ffmpegReady ? l10n.ffmpegReady : l10n.ffmpegMissing}',
                  ),
                ],
              );
            },
          ),
          const SizedBox(height: 20),

          // Quick Convert Studio Card
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l10n.urlLabel, style: theme.textTheme.titleMedium),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _urlCtrl,
                          onChanged: (v) => ref
                              .read(dashboardFormProvider.notifier)
                              .setUrlText(v),
                          onSubmitted: (_) => _analyze(),
                          decoration: InputDecoration(
                            hintText: l10n.urlHint,
                            prefixIcon: const Icon(Icons.link_rounded),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton.icon(
                        onPressed: _pasteFromClipboard,
                        icon: const Icon(Icons.content_paste_rounded, size: 18),
                        label: Text(l10n.paste),
                      ),
                      const SizedBox(width: 8),
                      FilledButton.icon(
                        onPressed: _analyzing ? null : _analyze,
                        icon: _analyzing
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.search_rounded, size: 18),
                        label: Text(_analyzing ? l10n.analyzing : l10n.analyze),
                      ),
                      const SizedBox(width: 8),
                      FilledButton.tonalIcon(
                        onPressed: _urlCtrl.text.trim().isEmpty
                            ? null
                            : () => showAdvancedDownloadDialog(
                                  context,
                                  ref,
                                  url: _urlCtrl.text.trim(),
                                  initialOutputDir: activeOutputDir,
                                ),
                        icon: const Icon(Icons.tune_rounded, size: 18),
                        label: Text(l10n.ytAdvancedDownload),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // Drag-and-Drop Zone + Local File Picker
                  DropTarget(
                    onDragEntered: (_) => setState(() => _dragging = true),
                    onDragExited: (_) => setState(() => _dragging = false),
                    onDragDone: (details) {
                      setState(() => _dragging = false);
                      if (details.files.isNotEmpty) {
                        _prepareXFile(details.files.first);
                      }
                    },
                    child: InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: _pickFile,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 20,
                          vertical: 22,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          color: _dragging
                              ? theme.colorScheme.primary.withValues(alpha: 0.12)
                              : theme.colorScheme.surface,
                          border: Border.all(
                            color: _dragging
                                ? theme.colorScheme.primary
                                : theme.colorScheme.outline,
                            width: _dragging ? 1.8 : 1,
                          ),
                        ),
                        child: Column(
                          children: [
                            Icon(
                              Icons.upload_file_rounded,
                              size: 32,
                              color: theme.colorScheme.primary,
                            ),
                            const SizedBox(height: 8),
                            Text(
                              l10n.dropZoneTitle,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              l10n.dropZoneSubtitle,
                              style: theme.textTheme.bodySmall,
                              textAlign: TextAlign.center,
                            ),
                            const SizedBox(height: 12),
                            OutlinedButton.icon(
                              onPressed: _pickFile,
                              icon: const Icon(Icons.folder_open_rounded, size: 18),
                              label: Text(l10n.pickLocalFile),
                            ),
                            if (_uploadProgress != null) ...[
                              const SizedBox(height: 12),
                              LinearProgressIndicator(value: _uploadProgress),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ),

                  // Analysis / Local Probe Preview
                  if (formState.analyzed != null) ...[
                    const SizedBox(height: 14),
                    _AnalyzedPreviewCard(
                      analyzed: formState.analyzed!,
                      onOpenBatch: () {
                        ref
                            .read(batchConverterProvider.notifier)
                            .loadPlaylist(formState.analyzed!);
                        context.go('/batch');
                      },
                    ),
                  ],
                  if (formState.localPrepared != null) ...[
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surface,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: theme.colorScheme.outline),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.audio_file_rounded,
                              color: AppColors.secondaryAccent),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  formState.localPrepared!.filename,
                                  style: theme.textTheme.titleMedium,
                                ),
                                Text(
                                  '${formState.localPrepared!.probe.codec ?? '-'} • ${AppFormatters.formatDuration(formState.localPrepared!.probe.durationSec)} • ${AppFormatters.formatBytes(formState.localPrepared!.probe.sizeBytes)}',
                                  style: theme.textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),

                  // Format, Quality, Folder & Submit Row
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    crossAxisAlignment: WrapCrossAlignment.end,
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
                          onChanged: (v) {
                            if (v != null) setState(() => _format = v);
                          },
                        ),
                      ),
                      if (bitratesForFormat.isNotEmpty)
                        SizedBox(
                          width: 190,
                          child: DropdownButtonFormField<int>(
                            isExpanded: true,
                            initialValue: _bitrate,
                            decoration:
                                InputDecoration(labelText: l10n.audioQuality),
                            items: bitratesForFormat
                                .map((b) => DropdownMenuItem(
                                      value: b,
                                      child: Text('$b kbps'),
                                    ))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) setState(() => _bitrate = v);
                            },
                          ),
                        ),
                      ConstrainedBox(
                        constraints: const BoxConstraints(
                          minWidth: 260,
                          maxWidth: 420,
                        ),
                        child: InkWell(
                          onTap: _pickOutputFolder,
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
                        onPressed: (_submitting ||
                                (formState.localPrepared == null &&
                                    formState.analyzed == null &&
                                    _urlCtrl.text.trim().isEmpty))
                            ? null
                            : _convertAndSave,
                        icon: _submitting
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.bolt_rounded, size: 18),
                        label: Text(l10n.convertAndSave),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 20),

          // Active Jobs & Recent Completed Columns
          LayoutBuilder(
            builder: (context, constraints) {
              final twoCols = constraints.maxWidth >= 900;
              final activePanel = _JobListCard(
                title: l10n.activeJobs,
                emptyText: l10n.noActiveJobs,
                jobs: jobsState.activeJobs.take(6).toList(),
                onViewAll: () => context.go('/queue'),
              );
              final recentPanel = _JobListCard(
                title: l10n.recentCompleted,
                emptyText: l10n.noRecentCompleted,
                jobs: jobsState.completedJobs.take(6).toList(),
                onViewAll: () => context.go('/library'),
              );
              if (twoCols) {
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: activePanel),
                    const SizedBox(width: 16),
                    Expanded(child: recentPanel),
                  ],
                );
              }
              return Column(
                children: [
                  activePanel,
                  const SizedBox(height: 16),
                  recentPanel,
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.width,
    required this.icon,
    required this.accent,
    required this.label,
    this.value,
    this.subtitle,
  });

  final double width;
  final IconData icon;
  final Color accent;
  final String label;
  final String? value;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SizedBox(
      width: width,
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: accent.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icon, color: accent),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: theme.textTheme.bodySmall),
                    const SizedBox(height: 4),
                    if (value == null)
                      const SkeletonBox(height: 20, width: 90)
                    else
                      Text(
                        value!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitle!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.bodySmall?.copyWith(fontSize: 11),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AnalyzedPreviewCard extends StatelessWidget {
  const _AnalyzedPreviewCard({
    required this.analyzed,
    required this.onOpenBatch,
  });

  final AnalyzeResponseModel analyzed;
  final VoidCallback onOpenBatch;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: theme.colorScheme.outline),
      ),
      child: Row(
        children: [
          TrackCoverArt(
            coverUrl: analyzed.cachedThumbnailUrl,
            requiresAuthHeader: true,
            size: 64,
            borderRadius: 8,
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  analyzed.title ?? analyzed.canonicalUrl,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 12,
                  runSpacing: 4,
                  children: [
                    if (analyzed.channel != null)
                      Text(analyzed.channel!, style: theme.textTheme.bodySmall),
                    if (analyzed.durationSec != null)
                      Text(
                        AppFormatters.formatDuration(analyzed.durationSec),
                        style: theme.textTheme.bodySmall,
                      ),
                    if (analyzed.estimatedSizeBytes != null)
                      Text(
                        '${l10n.estimatedSize}: ${AppFormatters.formatBytes(analyzed.estimatedSizeBytes)}',
                        style: theme.textTheme.bodySmall,
                      ),
                    if (analyzed.alreadyConverted)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.warning.withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          l10n.alreadyConverted,
                          style: const TextStyle(
                            color: AppColors.warning,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                  ],
                ),
                if (analyzed.kind == 'playlist') ...[
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: onOpenBatch,
                    icon: const Icon(Icons.playlist_add_rounded, size: 16),
                    label: Text(
                        '${l10n.navBatch} (${analyzed.entries.length})'),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _JobListCard extends StatelessWidget {
  const _JobListCard({
    required this.title,
    required this.emptyText,
    required this.jobs,
    required this.onViewAll,
  });

  final String title;
  final String emptyText;
  final List<JobModel> jobs;
  final VoidCallback onViewAll;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(title, style: theme.textTheme.titleMedium),
                IconButton(
                  icon: const Icon(Icons.open_in_new_rounded, size: 18),
                  onPressed: onViewAll,
                ),
              ],
            ),
            const Divider(),
            const SizedBox(height: 8),
            if (jobs.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 20),
                child: Text(
                  emptyText,
                  style: theme.textTheme.bodySmall,
                  textAlign: TextAlign.center,
                ),
              )
            else
              ...jobs.map(
                (job) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              job.title ?? job.sourceUrl ?? job.id,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            job.isActive
                                ? '${job.progress.toStringAsFixed(0)}%'
                                : job.status,
                            style: theme.textTheme.bodySmall,
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      LinearProgressIndicator(
                        value: (job.status == 'downloading' &&
                                job.totalBytes == null)
                            ? null
                            : (job.progress / 100.0).clamp(0.0, 1.0),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
