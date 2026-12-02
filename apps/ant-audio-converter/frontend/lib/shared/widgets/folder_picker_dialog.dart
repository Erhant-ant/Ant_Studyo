import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../l10n/app_localizations.dart';
import '../models/system_models.dart';

class FolderPickerDialog extends ConsumerStatefulWidget {
  const FolderPickerDialog({super.key, this.initialPath});

  final String? initialPath;

  static Future<String?> pick(BuildContext context, {String? initialPath}) {
    return showDialog<String>(
      context: context,
      builder: (_) => FolderPickerDialog(initialPath: initialPath),
    );
  }

  @override
  ConsumerState<FolderPickerDialog> createState() => _FolderPickerDialogState();
}

class _FolderPickerDialogState extends ConsumerState<FolderPickerDialog> {
  List<FsRootModel> _roots = const [];
  FsBrowseModel? _current;
  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    final api = ref.read(apiClientProvider);
    List<FsRootModel> roots = const [];
    try {
      roots = await api.getFsRoots();
    } catch (_) {}

    FsBrowseModel? browse;
    Object? lastErr;

    final candidates = <String?>[
      if (widget.initialPath != null && widget.initialPath!.trim().isNotEmpty)
        widget.initialPath!.trim(),
      null,
      for (final r in roots) r.path,
    ];

    for (final candidate in candidates) {
      try {
        browse = await api.browseDirectory(candidate);
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
      }
    }

    if (!mounted) return;
    final l10n = AppLocalizations.of(context);
    setState(() {
      _roots = roots;
      _current = browse;
      _error = (browse == null && lastErr != null)
          ? localizedErrorMessage(l10n, lastErr)
          : null;
      _loading = false;
    });
  }

  Future<void> _navigate(String path) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final browse = await ref.read(apiClientProvider).browseDirectory(path);
      if (!mounted) return;
      setState(() {
        _current = browse;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      final l10n = AppLocalizations.of(context);
      setState(() {
        _error = localizedErrorMessage(l10n, e);
        _loading = false;
      });
    }
  }

  Future<void> _createFolder() async {
    final cur = _current;
    if (cur == null) return;
    final l10n = AppLocalizations.of(context);

    final createdName = await showDialog<String>(
      context: context,
      builder: (_) => _NewFolderPromptDialog(
        title: l10n.createFolder,
        labelText: l10n.folderName,
        cancelLabel: l10n.cancel,
        confirmLabel: l10n.confirm,
      ),
    );

    if (createdName == null || createdName.isEmpty || !mounted) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final nextBrowse = await ref
          .read(apiClientProvider)
          .createDirectory(cur.currentPath, createdName);
      if (!mounted) return;
      setState(() {
        _current = nextBrowse;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = localizedErrorMessage(l10n, e);
        _loading = false;
      });
    }
  }

  bool _isSystemRoot(String path) {
    final normalized = path.trim().replaceAll('/', r'\').toLowerCase();
    return normalized == r'c:\' || normalized == 'c:' || normalized == r'\';
  }

  Future<void> _selectCurrent() async {
    final cur = _current;
    if (cur == null) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).addAllowedDir(cur.currentPath);
      if (!mounted) return;
      Navigator.of(context).pop(cur.currentPath);
    } catch (e) {
      if (!mounted) return;
      final l10n = AppLocalizations.of(context);
      setState(() {
        _error = localizedErrorMessage(l10n, e);
        _saving = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final currentPath = _current?.currentPath;
    final isSysRoot = currentPath != null && _isSystemRoot(currentPath);

    return AlertDialog(
      title: Text(l10n.outputFolder),
      content: SizedBox(
        width: 640,
        height: 460,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_roots.isNotEmpty)
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: _roots
                      .map(
                        (r) => Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ActionChip(
                            avatar: Icon(
                              r.kind == 'drive'
                                  ? Icons.storage_outlined
                                  : Icons.folder_special_outlined,
                              size: 16,
                            ),
                            label: Text(r.label),
                            onPressed: () => _navigate(r.path),
                          ),
                        ),
                      )
                      .toList(),
                ),
              ),
            const SizedBox(height: 10),
            if (_current != null)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: theme.colorScheme.surface,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: theme.colorScheme.outline),
                ),
                child: Row(
                  children: [
                    if (_current!.parentPath != null)
                      IconButton(
                        icon: const Icon(Icons.arrow_upward, size: 18),
                        tooltip: '..',
                        onPressed: () => _navigate(_current!.parentPath!),
                      ),
                    Expanded(
                      child: SelectableText(
                        _current!.currentPath,
                        style: theme.textTheme.bodySmall?.copyWith(
                          fontWeight: FontWeight.w600,
                          color: theme.colorScheme.onSurface,
                        ),
                      ),
                    ),
                    TextButton.icon(
                      onPressed: _loading ? null : _createFolder,
                      icon: const Icon(Icons.create_new_folder_outlined, size: 18),
                      label: Text(l10n.createFolder),
                    ),
                  ],
                ),
              ),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: AppColors.error.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                      color: AppColors.error.withValues(alpha: 0.5)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.error_outline,
                        color: AppColors.error, size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _error!,
                        style: const TextStyle(
                            color: AppColors.error, fontSize: 12),
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close, size: 16),
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(),
                      onPressed: () => setState(() => _error = null),
                    ),
                  ],
                ),
              ),
            ] else if (isSysRoot) ...[
              const SizedBox(height: 8),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: AppColors.warning.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                      color: AppColors.warning.withValues(alpha: 0.45)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.info_outline,
                        color: AppColors.warning, size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        l10n.errForbiddenDir,
                        style: const TextStyle(
                            color: AppColors.warning, fontSize: 12),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 8),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : ListView.separated(
                      itemCount: _current?.directories.length ?? 0,
                      separatorBuilder: (_, _) => const Divider(),
                      itemBuilder: (_, idx) {
                        final dir = _current!.directories[idx];
                        return ListTile(
                          dense: true,
                          leading: const Icon(Icons.folder_outlined),
                          title: Text(dir.name),
                          onTap: () => _navigate(dir.path),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _saving ? null : () => Navigator.of(context).pop(),
          child: Text(l10n.cancel),
        ),
        FilledButton(
          onPressed: (_current == null || _saving || isSysRoot)
              ? null
              : _selectCurrent,
          child: _saving
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : Text(l10n.confirm),
        ),
      ],
    );
  }
}

class _NewFolderPromptDialog extends StatefulWidget {
  const _NewFolderPromptDialog({
    required this.title,
    required this.labelText,
    required this.cancelLabel,
    required this.confirmLabel,
  });

  final String title;
  final String labelText;
  final String cancelLabel;
  final String confirmLabel;

  @override
  State<_NewFolderPromptDialog> createState() => _NewFolderPromptDialogState();
}

class _NewFolderPromptDialogState extends State<_NewFolderPromptDialog> {
  final _ctrl = TextEditingController();

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.title),
      content: TextField(
        controller: _ctrl,
        autofocus: true,
        decoration: InputDecoration(labelText: widget.labelText),
        onSubmitted: (val) => Navigator.of(context).pop(val.trim()),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(widget.cancelLabel),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(_ctrl.text.trim()),
          child: Text(widget.confirmLabel),
        ),
      ],
    );
  }
}
