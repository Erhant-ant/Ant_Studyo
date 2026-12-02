import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets/app_toast.dart';
import '../../shared/widgets/empty_state_view.dart';

class QueueScreen extends ConsumerWidget {
  const QueueScreen({super.key});

  String _localizedStatus(AppLocalizations l10n, String status) {
    return switch (status) {
      'pending' => l10n.statusPending,
      'analyzing' => l10n.statusAnalyzing,
      'downloading' => l10n.statusDownloading,
      'converting' => l10n.statusConverting,
      'writing_metadata' => l10n.statusWritingMetadata,
      'verifying' => l10n.statusVerifying,
      'completed' => l10n.statusCompleted,
      'failed' => l10n.statusFailed,
      'cancelled' => l10n.statusCancelled,
      'interrupted' => l10n.statusInterrupted,
      _ => status,
    };
  }

  Color _statusColor(String status) {
    return switch (status) {
      'completed' => AppColors.success,
      'failed' => AppColors.error,
      'cancelled' || 'interrupted' => AppColors.warning,
      'pending' => AppColors.darkTextSecondary,
      _ => AppColors.secondaryAccent,
    };
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final state = ref.watch(jobsProvider);
    final notifier = ref.read(jobsProvider.notifier);

    final pending = state.jobs.where((j) => j.status == 'pending').toList()
      ..sort((a, b) => a.position.compareTo(b.position));

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(l10n.navQueue, style: theme.textTheme.headlineMedium),
              ),
              OutlinedButton.icon(
                onPressed: notifier.refresh,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(l10n.refresh),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: state.jobs.any((j) => j.isTerminal)
                    ? () async {
                        await notifier.clearFinished();
                      }
                    : null,
                icon: const Icon(Icons.cleaning_services_outlined, size: 18),
                label: Text(l10n.clearFinished),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Expanded(
            child: state.jobs.isEmpty && !state.loading
                ? EmptyStateView(
                    icon: Icons.queue_outlined,
                    title: l10n.queueEmptyTitle,
                    subtitle: l10n.queueEmptySubtitle,
                  )
                : ListView.separated(
                    itemCount: state.jobs.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                    itemBuilder: (context, idx) {
                      final job = state.jobs[idx];
                      final color = _statusColor(job.status);
                      final indeterminate =
                          job.status == 'downloading' && job.totalBytes == null;
                      final pendingIdx =
                          pending.indexWhere((p) => p.id == job.id);

                      return Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      job.title ?? job.sourceUrl ?? job.id,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: theme.textTheme.titleMedium,
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 4,
                                    ),
                                    decoration: BoxDecoration(
                                      color: color.withValues(alpha: 0.14),
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: Text(
                                      _localizedStatus(l10n, job.status),
                                      style: TextStyle(
                                        color: color,
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              LinearProgressIndicator(
                                value: indeterminate
                                    ? null
                                    : (job.progress / 100.0).clamp(0.0, 1.0),
                              ),
                              const SizedBox(height: 8),
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.center,
                                children: [
                                  Expanded(
                                    child: Wrap(
                                      spacing: 16,
                                      runSpacing: 4,
                                      crossAxisAlignment:
                                          WrapCrossAlignment.center,
                                      children: [
                                        Text(
                                          indeterminate
                                              ? AppFormatters.formatBytes(
                                                  job.downloadedBytes)
                                              : '${job.progress.toStringAsFixed(1)}%',
                                          style: theme.textTheme.bodySmall,
                                        ),
                                        if (job.totalBytes != null)
                                          Text(
                                            '${AppFormatters.formatBytes(job.downloadedBytes)} / ${AppFormatters.formatBytes(job.totalBytes)}',
                                            style: theme.textTheme.bodySmall,
                                          ),
                                        if (job.speedBps != null &&
                                            job.isActive)
                                          Text(
                                            AppFormatters.formatSpeed(
                                                job.speedBps),
                                            style: theme.textTheme.bodySmall,
                                          ),
                                        if (job.etaSec != null && job.isActive)
                                          Text(
                                            'ETA ${AppFormatters.formatEta(job.etaSec)}',
                                            style: theme.textTheme.bodySmall,
                                          ),
                                      ],
                                    ),
                                  ),
                                  Wrap(
                                    spacing: 4,
                                    crossAxisAlignment:
                                        WrapCrossAlignment.center,
                                    children: [
                                      if (job.status == 'pending' &&
                                          pendingIdx > 0)
                                        IconButton(
                                          tooltip: l10n.moveUp,
                                          icon: const Icon(Icons.arrow_upward,
                                              size: 18),
                                          onPressed: () {
                                            final ids = pending
                                                .map((p) => p.id)
                                                .toList();
                                            final tmp = ids[pendingIdx - 1];
                                            ids[pendingIdx - 1] =
                                                ids[pendingIdx];
                                            ids[pendingIdx] = tmp;
                                            notifier.reorderPending(ids);
                                          },
                                        ),
                                      if (job.status == 'pending' &&
                                          pendingIdx >= 0 &&
                                          pendingIdx < pending.length - 1)
                                        IconButton(
                                          tooltip: l10n.moveDown,
                                          icon: const Icon(Icons.arrow_downward,
                                              size: 18),
                                          onPressed: () {
                                            final ids = pending
                                                .map((p) => p.id)
                                                .toList();
                                            final tmp = ids[pendingIdx + 1];
                                            ids[pendingIdx + 1] =
                                                ids[pendingIdx];
                                            ids[pendingIdx] = tmp;
                                            notifier.reorderPending(ids);
                                          },
                                        ),
                                      if (job.isActive)
                                        TextButton.icon(
                                          onPressed: () =>
                                              notifier.cancelJob(job.id),
                                          icon: const Icon(
                                              Icons.cancel_outlined,
                                              size: 18,
                                              color: AppColors.error),
                                          label: Text(l10n.cancelJob),
                                        ),
                                      if (job.isRetryable)
                                        TextButton.icon(
                                          onPressed: () async {
                                            try {
                                              await notifier.retryJob(job.id);
                                            } catch (e) {
                                              if (context.mounted) {
                                                AppToast.show(
                                                  context,
                                                  localizedErrorMessage(
                                                      l10n, e),
                                                  kind: ToastKind.error,
                                                );
                                              }
                                            }
                                          },
                                          icon: const Icon(Icons.replay_rounded,
                                              size: 18),
                                          label: Text(l10n.retryJob),
                                        ),
                                    ],
                                  ),
                                ],
                              ),
                              if (job.errorCode != null ||
                                  job.errorMessage != null) ...[
                                const SizedBox(height: 6),
                                Text(
                                  errorMessageForCode(
                                    l10n,
                                    job.errorCode,
                                    job.errorMessage,
                                  ),
                                  style: const TextStyle(
                                    color: AppColors.error,
                                    fontSize: 12,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
