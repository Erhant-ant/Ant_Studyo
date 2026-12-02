import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/models/job_models.dart';
import '../../shared/widgets/empty_state_view.dart';

class HistoryScreen extends ConsumerStatefulWidget {
  const HistoryScreen({super.key});

  @override
  ConsumerState<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends ConsumerState<HistoryScreen> {
  List<DownloadHistoryModel> _items = const [];
  int _total = 0;
  int _page = 1;
  static const int _pageSize = 30;
  String? _statusFilter;
  String? _sourceFilter;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final (items, total) = await ref.read(apiClientProvider).listHistory(
            status: _statusFilter,
            sourceType: _sourceFilter,
            page: _page,
            pageSize: _pageSize,
          );
      if (!mounted) return;
      setState(() {
        _items = items;
        _total = total;
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final totalPages = (_total / _pageSize).ceil().clamp(1, 9999);

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(l10n.navHistory,
                    style: theme.textTheme.headlineMedium),
              ),
              SizedBox(
                width: 160,
                child: DropdownButtonFormField<String?>(
                  isExpanded: true,
                  initialValue: _statusFilter,
                  decoration: InputDecoration(labelText: l10n.statusCompleted),
                  items: [
                    DropdownMenuItem<String?>(
                        value: null,
                        child:
                            Text(l10n.auto, overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem<String?>(
                        value: 'completed',
                        child: Text(l10n.statusCompleted,
                            overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem<String?>(
                        value: 'failed',
                        child: Text(l10n.statusFailed,
                            overflow: TextOverflow.ellipsis)),
                    DropdownMenuItem<String?>(
                        value: 'cancelled',
                        child: Text(l10n.statusCancelled,
                            overflow: TextOverflow.ellipsis)),
                  ],
                  onChanged: (v) {
                    _statusFilter = v;
                    _page = 1;
                    _load();
                  },
                ),
              ),
              const SizedBox(width: 10),
              SizedBox(
                width: 155,
                child: DropdownButtonFormField<String?>(
                  isExpanded: true,
                  initialValue: _sourceFilter,
                  decoration: InputDecoration(labelText: l10n.outputFormat),
                  items: [
                    DropdownMenuItem<String?>(
                        value: null,
                        child:
                            Text(l10n.auto, overflow: TextOverflow.ellipsis)),
                    const DropdownMenuItem<String?>(
                        value: 'url', child: Text('URL')),
                    const DropdownMenuItem<String?>(
                        value: 'upload', child: Text('Upload')),
                    const DropdownMenuItem<String?>(
                        value: 'local_path', child: Text('Local')),
                  ],
                  onChanged: (v) {
                    _sourceFilter = v;
                    _page = 1;
                    _load();
                  },
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: _load,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(l10n.refresh),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _items.isEmpty
                    ? EmptyStateView(
                        icon: Icons.history_rounded,
                        title: l10n.navHistory,
                        subtitle: l10n.historyEmpty,
                      )
                    : Card(
                        child: ListView.separated(
                          itemCount: _items.length,
                          separatorBuilder: (_, _) => const Divider(),
                          itemBuilder: (_, idx) {
                            final h = _items[idx];
                            final ok = h.status == 'completed';
                            return ListTile(
                              leading: Icon(
                                ok
                                    ? Icons.check_circle_outline
                                    : Icons.error_outline,
                                color: ok ? AppColors.success : AppColors.error,
                              ),
                              title: Text(h.title ?? h.sourceUrl ?? h.id),
                              subtitle: Text(
                                '${h.sourceType.toUpperCase()} • ${h.format.toUpperCase()} ${h.bitrateKbps ?? ''}kbps • ${AppFormatters.formatIsoDate(h.createdAt)}',
                              ),
                              trailing: Text(h.status),
                            );
                          },
                        ),
                      ),
          ),
          if (_total > _pageSize) ...[
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                IconButton(
                  onPressed: _page > 1
                      ? () {
                          _page--;
                          _load();
                        }
                      : null,
                  icon: const Icon(Icons.chevron_left_rounded),
                ),
                Text('$_page / $totalPages'),
                IconButton(
                  onPressed: _page < totalPages
                      ? () {
                          _page++;
                          _load();
                        }
                      : null,
                  icon: const Icon(Icons.chevron_right_rounded),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
