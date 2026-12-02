import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/models/system_models.dart';
import '../../shared/widgets/app_toast.dart';

class SystemStatusScreen extends ConsumerStatefulWidget {
  const SystemStatusScreen({super.key});

  @override
  ConsumerState<SystemStatusScreen> createState() => _SystemStatusScreenState();
}

class _SystemStatusScreenState extends ConsumerState<SystemStatusScreen> {
  List<BackupInfoModel> _backups = const [];
  UpdatesCheckModel? _updates;
  bool _checkingUpdates = false;
  bool _busyAction = false;

  @override
  void initState() {
    super.initState();
    _loadBackups();
  }

  Future<void> _loadBackups() async {
    try {
      final list = await ref.read(apiClientProvider).listBackups();
      if (mounted) setState(() => _backups = list);
    } catch (_) {}
  }

  Future<void> _checkUpdates() async {
    final l10n = AppLocalizations.of(context);
    setState(() => _checkingUpdates = true);
    try {
      final res = await ref.read(apiClientProvider).checkUpdates();
      if (!mounted) return;
      setState(() {
        _updates = res;
        _checkingUpdates = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _checkingUpdates = false);
      AppToast.show(context, localizedErrorMessage(l10n, e),
          kind: ToastKind.error);
    }
  }

  Future<void> _runUpdateAction(Future<String> Function() fn) async {
    final l10n = AppLocalizations.of(context);
    setState(() => _busyAction = true);
    try {
      final msg = await fn();
      if (!mounted) return;
      AppToast.show(context, msg, kind: ToastKind.success);
      ref.invalidate(systemStatusProvider);
      await _checkUpdates();
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e),
          kind: ToastKind.error);
    } finally {
      if (mounted) setState(() => _busyAction = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final statusAsync = ref.watch(systemStatusProvider);

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child:
                    Text(l10n.navSystem, style: theme.textTheme.headlineMedium),
              ),
              OutlinedButton.icon(
                onPressed: () {
                  ref.invalidate(systemStatusProvider);
                  _loadBackups();
                },
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(l10n.refresh),
              ),
            ],
          ),
          const SizedBox(height: 18),
          statusAsync.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Text(localizedErrorMessage(l10n, e)),
            data: (st) {
              if (st == null) {
                return Text(l10n.backendDisconnected);
              }
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(l10n.systemToolsTitle,
                                    style: theme.textTheme.titleMedium),
                              ),
                              const SizedBox(width: 8),
                              FilledButton.icon(
                                onPressed:
                                    _checkingUpdates ? null : _checkUpdates,
                                icon: _checkingUpdates
                                    ? const SizedBox(
                                        width: 14,
                                        height: 14,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: Colors.white,
                                        ),
                                      )
                                    : const Icon(Icons.system_update_alt_rounded,
                                        size: 16),
                                label: Text(l10n.checkUpdates),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          ...st.tools.values.map(
                            (tool) => ListTile(
                              dense: true,
                              leading: Icon(
                                tool.found
                                    ? Icons.check_circle_outline
                                    : Icons.error_outline,
                                color: tool.found
                                    ? AppColors.success
                                    : AppColors.error,
                              ),
                              title: Text(tool.name),
                              subtitle: Text(tool.version ?? tool.path ?? '—'),
                              trailing: tool.path != null
                                  ? ConstrainedBox(
                                      constraints:
                                          const BoxConstraints(maxWidth: 280),
                                      child: Text(
                                        tool.path!,
                                        overflow: TextOverflow.ellipsis,
                                        style: theme.textTheme.bodySmall,
                                      ),
                                    )
                                  : null,
                            ),
                          ),
                          if (_updates != null) ...[
                            const Divider(),
                            const SizedBox(height: 8),
                            _UpdateRow(
                              info: _updates!.ytDlp,
                              busy: _busyAction,
                              onUpdate: () => _runUpdateAction(() => ref
                                  .read(apiClientProvider)
                                  .applyUpdate('yt-dlp')),
                              onRollback: () => _runUpdateAction(() => ref
                                  .read(apiClientProvider)
                                  .rollbackUpdate('yt-dlp')),
                            ),
                            const SizedBox(height: 8),
                            _UpdateRow(
                              info: _updates!.ffmpeg,
                              busy: _busyAction,
                              onUpdate: () => _runUpdateAction(() => ref
                                  .read(apiClientProvider)
                                  .applyUpdate('ffmpeg')),
                              onRollback: () => _runUpdateAction(() => ref
                                  .read(apiClientProvider)
                                  .rollbackUpdate('ffmpeg')),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(l10n.systemResourcesTitle,
                              style: theme.textTheme.titleMedium),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 24,
                            runSpacing: 10,
                            children: [
                              _Kv('Python', st.pythonVersion),
                              _Kv('OS', st.platform),
                              _Kv('CPU', '${st.cpuPercent.toStringAsFixed(1)}%'),
                              _Kv('RAM',
                                  '${st.memoryPercent.toStringAsFixed(1)}% (${st.memoryAvailableMb} MB)'),
                              _Kv('DB', AppFormatters.formatBytes(st.dbSizeBytes)),
                              _Kv('Schema', 'v${st.schemaVersion}'),
                              _Kv('Disk Free',
                                  AppFormatters.formatBytes(st.outputDiskFreeBytes)),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(l10n.systemBackupTitle,
                                    style: theme.textTheme.titleMedium),
                              ),
                              const SizedBox(width: 8),
                              FilledButton.icon(
                                onPressed: () async {
                                  await ref
                                      .read(apiClientProvider)
                                      .createBackup();
                                  await _loadBackups();
                                  if (context.mounted) {
                                    AppToast.show(context, l10n.createBackup,
                                        kind: ToastKind.success);
                                  }
                                },
                                icon: const Icon(Icons.backup_outlined, size: 18),
                                label: Text(l10n.createBackup),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          if (_backups.isEmpty)
                            Text(l10n.historyEmpty,
                                style: theme.textTheme.bodySmall)
                          else
                            ListView.separated(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: _backups.length,
                              separatorBuilder: (_, _) => const Divider(),
                              itemBuilder: (_, idx) {
                                final b = _backups[idx];
                                return ListTile(
                                  dense: true,
                                  leading: const Icon(Icons.storage_rounded),
                                  title: Text(b.name),
                                  subtitle: Text(
                                    '${AppFormatters.formatBytes(b.sizeBytes)} • ${AppFormatters.formatIsoDate(b.createdAt)}',
                                  ),
                                  trailing: OutlinedButton(
                                    onPressed: () async {
                                      await ref
                                          .read(apiClientProvider)
                                          .restoreBackup(b.name);
                                      ref.invalidate(settingsProvider);
                                      ref.invalidate(statsProvider);
                                      if (context.mounted) {
                                        AppToast.show(
                                            context, l10n.restoreBackup,
                                            kind: ToastKind.success);
                                      }
                                    },
                                    child: Text(l10n.restoreBackup),
                                  ),
                                );
                              },
                            ),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _UpdateRow extends StatelessWidget {
  const _UpdateRow({
    required this.info,
    required this.busy,
    required this.onUpdate,
    required this.onRollback,
  });

  final DependencyUpdateInfoModel info;
  final bool busy;
  final VoidCallback onUpdate;
  final VoidCallback onRollback;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(info.name, style: Theme.of(context).textTheme.titleMedium),
              Text(
                info.error ??
                    '${info.installedVersion ?? '?'} → ${info.latestVersion ?? '?'}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
        if (info.rollbackAvailable)
          OutlinedButton(
            onPressed: busy ? null : onRollback,
            child: Text(l10n.rollbackTool),
          ),
        const SizedBox(width: 8),
        FilledButton(
          onPressed: (busy || !info.updateAvailable) ? null : onUpdate,
          child: Text(l10n.updateTool),
        ),
      ],
    );
  }
}

class _Kv extends StatelessWidget {
  const _Kv(this.k, this.v);

  final String k;
  final String v;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(k, style: Theme.of(context).textTheme.bodySmall),
        Text(
          v,
          style: Theme.of(context)
              .textTheme
              .bodyMedium
              ?.copyWith(fontWeight: FontWeight.w600),
        ),
      ],
    );
  }
}
