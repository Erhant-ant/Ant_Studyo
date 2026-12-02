import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/web_download.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets/app_toast.dart';
import '../../shared/widgets/folder_picker_dialog.dart';

class BatchConverterScreen extends ConsumerStatefulWidget {
  const BatchConverterScreen({super.key});

  @override
  ConsumerState<BatchConverterScreen> createState() =>
      _BatchConverterScreenState();
}

class _BatchConverterScreenState extends ConsumerState<BatchConverterScreen> {
  late final TextEditingController _urlsCtrl;

  @override
  void initState() {
    super.initState();
    final initial = ref.read(batchConverterProvider).urlsText;
    _urlsCtrl = TextEditingController(text: initial);
  }

  @override
  void dispose() {
    _urlsCtrl.dispose();
    super.dispose();
  }

  Future<void> _pasteFromClipboard() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    if (!mounted) return;
    final clip = data?.text?.trim() ?? '';
    if (clip.isEmpty) return;
    final existing = _urlsCtrl.text.trim();
    final nextText = existing.isEmpty ? clip : '$existing\n$clip';
    _urlsCtrl.value = TextEditingValue(
      text: nextText,
      selection: TextSelection.collapsed(offset: nextText.length),
    );
    ref.read(batchConverterProvider.notifier).setUrlsText(nextText);
  }

  void _clearAll() {
    _urlsCtrl.clear();
    ref.read(batchConverterProvider.notifier).clearAll();
  }

  Future<void> _analyzeAll() async {
    final l10n = AppLocalizations.of(context);
    try {
      await ref.read(batchConverterProvider.notifier).analyzeAll(l10n);
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e),
          kind: ToastKind.error);
    }
  }

  Future<void> _queueDirectOrSelected() async {
    final l10n = AppLocalizations.of(context);
    try {
      final report = await ref
          .read(batchConverterProvider.notifier)
          .queueDirectOrSelected();
      if (!mounted || report == null) return;
      if (report.queuedJobs.isNotEmpty) {
        AppToast.show(
          context,
          l10n.queuedCount(report.queuedJobs.length),
          kind: ToastKind.success,
        );
      } else if (report.failedItems.isNotEmpty) {
        final first = report.failedItems.first;
        AppToast.show(
          context,
          errorMessageForCode(
            l10n,
            first['error_code'] as String?,
            first['error_message'] as String?,
          ),
          kind: ToastKind.error,
        );
      } else if (report.skippedItems.isNotEmpty) {
        AppToast.show(
          context,
          l10n.skippedCount(report.skippedItems.length),
          kind: ToastKind.warning,
        );
      }
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e),
          kind: ToastKind.error);
    }
  }

  Future<void> _exportBatchZip(String batchId) async {
    final l10n = AppLocalizations.of(context);
    final jobs = ref.read(jobsProvider).jobs;
    final mediaIds = jobs
        .where((j) =>
            j.batchId == batchId &&
            j.status == 'completed' &&
            j.mediaItemId != null)
        .map((j) => j.mediaItemId!)
        .toList();
    if (mediaIds.isEmpty) return;

    try {
      final bytes = await ref.read(apiClientProvider).exportZipBytes(mediaIds);
      await triggerFileDownload(bytes, 'ant-audio-batch.zip', 'application/zip');
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e),
          kind: ToastKind.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final batch = ref.watch(batchConverterProvider);
    final notifier = ref.read(batchConverterProvider.notifier);
    final settingsVal = ref.watch(settingsProvider).asData?.value;

    if (!batch.defaultsInitialized && settingsVal != null) {
      Future.microtask(() => notifier.initFromSettings(settingsVal));
    }

    // Keep text controller synchronized when external actions (e.g. playlist jump) update state
    if (_urlsCtrl.text != batch.urlsText) {
      _urlsCtrl.value = TextEditingValue(
        text: batch.urlsText,
        selection: TextSelection.collapsed(offset: batch.urlsText.length),
      );
    }

    final bitratesForFormat =
        BatchConverterNotifier.allowedBitratesFor(batch.format);
    final selectedValidCount = batch.entries
        .where((e) => e.selected && e.errorText == null)
        .length;
    final rawLinesCount = batch.parsedLines.length;
    final canConvert = !batch.queuing &&
        !batch.analyzing &&
        (batch.entries.isNotEmpty ? selectedValidCount > 0 : rawLinesCount > 0);
    final canClear = !batch.analyzing &&
        !batch.queuing &&
        (batch.urlsText.trim().isNotEmpty ||
            batch.entries.isNotEmpty ||
            batch.lastReport != null);

    final jobs = ref.watch(jobsProvider).jobs;
    final completedInLastBatch = batch.lastReport == null
        ? 0
        : jobs
            .where((j) =>
                j.batchId == batch.lastReport!.batchId &&
                j.status == 'completed' &&
                j.mediaItemId != null)
            .length;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(l10n.navBatch, style: theme.textTheme.headlineMedium),
              ),
              OutlinedButton.icon(
                onPressed: _pasteFromClipboard,
                icon: const Icon(Icons.content_paste_rounded, size: 18),
                label: Text(l10n.paste),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: canClear ? _clearAll : null,
                icon: const Icon(Icons.cleaning_services_outlined, size: 18),
                label: Text(l10n.clearAll),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l10n.batchUrlsLabel, style: theme.textTheme.titleMedium),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _urlsCtrl,
                    minLines: 4,
                    maxLines: 8,
                    onChanged: notifier.setUrlsText,
                    decoration: InputDecoration(hintText: l10n.batchUrlsHint),
                  ),
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      SizedBox(
                        width: 150,
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: batch.format,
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
                            if (v != null) notifier.setFormat(v);
                          },
                        ),
                      ),
                      if (bitratesForFormat.isNotEmpty)
                        SizedBox(
                          width: 155,
                          child: DropdownButtonFormField<int>(
                            isExpanded: true,
                            initialValue: bitratesForFormat
                                    .contains(batch.bitrate)
                                ? batch.bitrate
                                : (bitratesForFormat.contains(192)
                                    ? 192
                                    : bitratesForFormat.last),
                            decoration:
                                InputDecoration(labelText: l10n.audioQuality),
                            items: bitratesForFormat
                                .map((b) => DropdownMenuItem(
                                      value: b,
                                      child: Text('$b kbps'),
                                    ))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) notifier.setBitrate(v);
                            },
                          ),
                        ),
                      ConstrainedBox(
                        constraints:
                            const BoxConstraints(minWidth: 240, maxWidth: 360),
                        child: InkWell(
                          onTap: () async {
                            final picked = await FolderPickerDialog.pick(
                              context,
                              initialPath: batch.outputDir ??
                                  settingsVal?.defaultOutputDir,
                            );
                            if (picked != null && mounted) {
                              notifier.setOutputDir(picked);
                            }
                          },
                          child: InputDecorator(
                            decoration: InputDecoration(
                              labelText: l10n.outputFolder,
                              suffixIcon: const Icon(Icons.folder_open_rounded),
                            ),
                            child: Text(
                              batch.outputDir ??
                                  settingsVal?.defaultOutputDir ??
                                  '—',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                      ),
                      if (settingsVal != null)
                        SizedBox(
                          width: 190,
                          child: DropdownButtonFormField<int>(
                            isExpanded: true,
                            initialValue: settingsVal.concurrency,
                            decoration: InputDecoration(
                                labelText: l10n.settingsConcurrency),
                            items: const [1, 2, 3, 4]
                                .map((c) => DropdownMenuItem(
                                      value: c,
                                      child: Text('$c'),
                                    ))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) {
                                ref
                                    .read(settingsProvider.notifier)
                                    .patch({'concurrency': v});
                              }
                            },
                          ),
                        ),
                      FilterChip(
                        selected: batch.skipConverted,
                        label: Text(l10n.skipConverted),
                        onSelected: notifier.setSkipConverted,
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 12,
                    runSpacing: 10,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      OutlinedButton.icon(
                        onPressed:
                            (batch.analyzing || batch.queuing || rawLinesCount == 0)
                                ? null
                                : _analyzeAll,
                        icon: batch.analyzing
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Icon(Icons.manage_search_rounded),
                        label: Text(batch.analyzing
                            ? l10n.analyzing
                            : l10n.analyzeAll),
                      ),
                      FilledButton.icon(
                        onPressed: canConvert ? _queueDirectOrSelected : null,
                        icon: batch.queuing
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.bolt_rounded),
                        label: Text(
                          batch.entries.isNotEmpty
                              ? '${l10n.queueSelected} ($selectedValidCount)'
                              : (rawLinesCount > 0
                                  ? '${l10n.convertNow} ($rawLinesCount)'
                                  : l10n.convertNow),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          if (batch.entries.isNotEmpty) ...[
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Wrap(
                      spacing: 10,
                      runSpacing: 8,
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            OutlinedButton(
                              onPressed: notifier.selectAll,
                              child: Text(l10n.selectAll),
                            ),
                            const SizedBox(width: 8),
                            OutlinedButton(
                              onPressed: notifier.deselectAll,
                              child: Text(l10n.deselectAll),
                            ),
                          ],
                        ),
                        FilledButton.icon(
                          onPressed: canConvert ? _queueDirectOrSelected : null,
                          icon: const Icon(Icons.playlist_play_rounded),
                          label: Text(
                              '${l10n.queueSelected} ($selectedValidCount)'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    const Divider(),
                    ListView.separated(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: batch.entries.length,
                      separatorBuilder: (_, _) => const Divider(),
                      itemBuilder: (context, idx) {
                        final entry = batch.entries[idx];
                        return CheckboxListTile(
                          value: entry.selected,
                          onChanged: entry.errorText != null
                              ? null
                              : (v) => notifier.toggleEntry(idx, v ?? false),
                          title: Text(
                            entry.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          subtitle: Text(
                            entry.errorText ??
                                '${entry.uploader ?? ''} • ${AppFormatters.formatDuration(entry.durationSec)}',
                            style: TextStyle(
                              color: entry.errorText != null
                                  ? AppColors.error
                                  : theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          secondary: Wrap(
                            spacing: 6,
                            children: [
                              if (entry.alreadyConverted)
                                Chip(
                                  label: Text(
                                    l10n.alreadyConverted,
                                    style: const TextStyle(fontSize: 11),
                                  ),
                                ),
                              if (entry.duplicateInBatch)
                                Chip(
                                  label: Text(
                                    l10n.duplicateBadge,
                                    style: const TextStyle(fontSize: 11),
                                  ),
                                ),
                            ],
                          ),
                        );
                      },
                    ),
                  ],
                ),
              ),
            ),
          ],
          if (batch.lastReport != null) ...[
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l10n.batchReportTitle,
                        style: theme.textTheme.titleMedium),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 12,
                      runSpacing: 8,
                      children: [
                        Chip(
                          avatar: const Icon(Icons.check_circle,
                              color: AppColors.success, size: 16),
                          label: Text(l10n.queuedCount(
                              batch.lastReport!.queuedJobs.length)),
                        ),
                        Chip(
                          avatar: const Icon(Icons.skip_next,
                              color: AppColors.warning, size: 16),
                          label: Text(l10n.skippedCount(
                              batch.lastReport!.skippedItems.length)),
                        ),
                        Chip(
                          avatar: const Icon(Icons.error,
                              color: AppColors.error, size: 16),
                          label: Text(l10n.failedCount(
                              batch.lastReport!.failedItems.length)),
                        ),
                        OutlinedButton.icon(
                          onPressed: () => context.go('/queue'),
                          icon: const Icon(Icons.downloading_rounded, size: 16),
                          label: Text(l10n.navQueue),
                        ),
                        if (completedInLastBatch > 0)
                          FilledButton.icon(
                            onPressed: () =>
                                _exportBatchZip(batch.lastReport!.batchId),
                            icon: const Icon(Icons.archive_outlined, size: 16),
                            label: Text(
                                '${l10n.exportZip} ($completedInLastBatch)'),
                          ),
                      ],
                    ),
                    if (batch.lastReport!.failedItems.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      const Divider(),
                      for (final fi in batch.lastReport!.failedItems)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            '• ${fi['source'] ?? ''}: ${errorMessageForCode(l10n, fi['error_code'] as String?, fi['error_message'] as String?)}',
                            style: const TextStyle(
                              color: AppColors.error,
                              fontSize: 12,
                            ),
                          ),
                        ),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
