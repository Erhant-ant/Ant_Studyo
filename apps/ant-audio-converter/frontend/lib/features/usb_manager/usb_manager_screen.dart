import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/models/library_models.dart';
import '../../shared/models/usb_models.dart';
import '../../shared/widgets/app_toast.dart';
import '../../shared/widgets/empty_state_view.dart';

class UsbManagerScreen extends ConsumerStatefulWidget {
  const UsbManagerScreen({super.key, this.preselectedMediaIds});

  final List<String>? preselectedMediaIds;

  @override
  ConsumerState<UsbManagerScreen> createState() => _UsbManagerScreenState();
}

class _UsbManagerScreenState extends ConsumerState<UsbManagerScreen> {
  String? _selectedDrive;
  List<MediaItemModel> _tracks = const [];
  final Set<String> _selectedTracks = {};
  List<UsbTransferHistoryModel> _history = const [];
  UsbTransferResponseModel? _lastTransfer;
  bool _loading = true;
  bool _transferring = false;

  String _folderMode = 'root';
  final _customFolderCtrl = TextEditingController(text: 'Ant Audio');
  bool _numberTracks = false;
  String _duplicateBehavior = 'skip';
  bool _confirmOverwrite = false;
  bool _asciiFilenames = false;
  bool _stripCover = false;
  bool _createM3u = true;
  bool _verifyChecksum = true;

  @override
  void initState() {
    super.initState();
    if (widget.preselectedMediaIds != null) {
      _selectedTracks.addAll(widget.preselectedMediaIds!);
    }
    _loadData();
  }

  @override
  void dispose() {
    _customFolderCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    final api = ref.read(apiClientProvider);
    ref.invalidate(usbDrivesProvider);
    try {
      final results = await Future.wait([
        api.listUsbDrives(),
        api.listLibrary(page: 1, pageSize: 200),
        api.listUsbTransfers(page: 1, pageSize: 30),
      ]);
      if (!mounted) return;
      final drives = results[0] as List<UsbDriveModel>;
      final lib = results[1] as (List<MediaItemModel>, int);
      final hist = results[2] as (List<UsbTransferHistoryModel>, int);
      setState(() {
        _tracks = lib.$1.where((m) => !m.fileMissing).toList();
        _history = hist.$1;
        if (_selectedDrive == null && drives.isNotEmpty) {
          _selectedDrive = drives.first.driveLetter;
        }
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      AppToast.show(
        context,
        localizedErrorMessage(AppLocalizations.of(context), e),
        kind: ToastKind.error,
      );
    }
  }

  Future<void> _startTransfer() async {
    final l10n = AppLocalizations.of(context);
    if (_selectedDrive == null || _selectedTracks.isEmpty) return;

    setState(() => _transferring = true);
    try {
      final res = await ref.read(apiClientProvider).transferToUsb({
        'drive_letter': _selectedDrive,
        'media_ids': _selectedTracks.toList(),
        'folder_mode': _folderMode,
        if (_folderMode == 'custom')
          'custom_folder': _customFolderCtrl.text.trim(),
        'number_tracks': _numberTracks,
        'duplicate_behavior': _duplicateBehavior,
        'confirm_overwrite': _confirmOverwrite,
        'ascii_filenames': _asciiFilenames,
        'strip_cover': _stripCover,
        'create_m3u': _createM3u,
        'verify_checksum': _verifyChecksum,
      });
      if (!mounted) return;
      setState(() {
        _lastTransfer = res;
        _transferring = false;
      });
      AppToast.show(
        context,
        '${res.copiedCount} / ${res.totalFiles}',
        kind: res.failedCount > 0 ? ToastKind.warning : ToastKind.success,
      );
      await _loadData();
    } catch (e) {
      if (!mounted) return;
      setState(() => _transferring = false);
      AppToast.show(context, localizedErrorMessage(l10n, e),
          kind: ToastKind.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final drives = ref.watch(usbDrivesProvider).asData?.value ?? const [];
    final usbProg = ref.watch(jobsProvider).usbProgress;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(l10n.navUsb, style: theme.textTheme.headlineMedium),
              ),
              OutlinedButton.icon(
                onPressed: _loadData,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(l10n.refresh),
              ),
            ],
          ),
          const SizedBox(height: 18),

          // Connected USB Drives
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l10n.usbDrivesTitle, style: theme.textTheme.titleMedium),
                  const SizedBox(height: 12),
                  if (drives.isEmpty)
                    EmptyStateView(
                      icon: Icons.usb_off_rounded,
                      title: l10n.usbNoDrives,
                      subtitle: l10n.usbDrivesTitle,
                    )
                  else
                    Wrap(
                      spacing: 12,
                      runSpacing: 12,
                      children: drives.map((d) {
                        final selected = _selectedDrive == d.driveLetter;
                        final usedRatio = d.totalBytes > 0
                            ? (d.usedBytes / d.totalBytes).clamp(0.0, 1.0)
                            : 0.0;
                        return InkWell(
                          borderRadius: BorderRadius.circular(10),
                          onTap: d.accessible
                              ? () =>
                                  setState(() => _selectedDrive = d.driveLetter)
                              : null,
                          child: Container(
                            width: 280,
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: selected
                                  ? theme.colorScheme.primary
                                      .withValues(alpha: 0.14)
                                  : theme.colorScheme.surface,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: selected
                                    ? theme.colorScheme.primary
                                    : theme.colorScheme.outline,
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    const Icon(Icons.usb_rounded,
                                        color: AppColors.secondaryAccent),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        '${d.driveLetter} ${d.label}',
                                        style: theme.textTheme.titleMedium,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    Chip(
                                      label: Text(
                                        d.filesystem,
                                        style: const TextStyle(fontSize: 11),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                LinearProgressIndicator(value: usedRatio),
                                const SizedBox(height: 6),
                                Text(
                                  '${AppFormatters.formatBytes(d.freeBytes)} / ${AppFormatters.formatBytes(d.totalBytes)}',
                                  style: theme.textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Transfer Options + Track Picker
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l10n.usbTransferOptions,
                      style: theme.textTheme.titleMedium),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    children: [
                      SizedBox(
                        width: 240,
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _folderMode,
                          decoration: InputDecoration(
                              labelText: l10n.usbTransferOptions),
                          items: [
                            DropdownMenuItem(
                                value: 'root',
                                child: Text(l10n.usbFolderRoot,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'artist',
                                child: Text(l10n.usbFolderArtist,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'album',
                                child: Text(l10n.usbFolderAlbum,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'custom',
                                child: Text(l10n.usbFolderCustom,
                                    overflow: TextOverflow.ellipsis)),
                          ],
                          onChanged: (v) {
                            if (v != null) setState(() => _folderMode = v);
                          },
                        ),
                      ),
                      if (_folderMode == 'custom')
                        SizedBox(
                          width: 200,
                          child: TextField(
                            controller: _customFolderCtrl,
                            decoration: InputDecoration(
                                labelText: l10n.usbCustomFolderName),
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
                                value: 'skip',
                                child: Text(l10n.dupSkip,
                                    overflow: TextOverflow.ellipsis)),
                            DropdownMenuItem(
                                value: 'rename',
                                child: Text(l10n.dupRename,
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
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 10,
                    runSpacing: 6,
                    children: [
                      FilterChip(
                        selected: _numberTracks,
                        label: Text(l10n.usbNumberTracks),
                        onSelected: (v) => setState(() => _numberTracks = v),
                      ),
                      FilterChip(
                        selected: _asciiFilenames,
                        label: Text(l10n.asciiFilenames),
                        onSelected: (v) => setState(() => _asciiFilenames = v),
                      ),
                      FilterChip(
                        selected: _stripCover,
                        label: Text(l10n.stripCover),
                        onSelected: (v) => setState(() => _stripCover = v),
                      ),
                      FilterChip(
                        selected: _createM3u,
                        label: Text(l10n.usbCreateM3u),
                        onSelected: (v) => setState(() => _createM3u = v),
                      ),
                      FilterChip(
                        selected: _verifyChecksum,
                        label: Text(l10n.usbVerifyChecksum),
                        onSelected: (v) => setState(() => _verifyChecksum = v),
                      ),
                    ],
                  ),
                  if (_duplicateBehavior == 'overwrite')
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      value: _confirmOverwrite,
                      onChanged: (v) =>
                          setState(() => _confirmOverwrite = v ?? false),
                      title: Text(l10n.usbConfirmOverwrite),
                    ),
                  const Divider(),
                  const SizedBox(height: 8),
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    runAlignment: WrapAlignment.center,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 12,
                    runSpacing: 10,
                    children: [
                      Wrap(
                        spacing: 8,
                        children: [
                          OutlinedButton(
                            onPressed: () => setState(() {
                              _selectedTracks
                                  .addAll(_tracks.map((t) => t.id));
                            }),
                            child: Text(l10n.selectAll),
                          ),
                          OutlinedButton(
                            onPressed: () =>
                                setState(() => _selectedTracks.clear()),
                            child: Text(l10n.deselectAll),
                          ),
                        ],
                      ),
                      FilledButton.icon(
                        onPressed: (_transferring ||
                                _selectedDrive == null ||
                                _selectedTracks.isEmpty)
                            ? null
                            : _startTransfer,
                        icon: _transferring
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.send_rounded, size: 18),
                        label: Text(
                            '${l10n.usbStartTransfer} (${_selectedTracks.length})'),
                      ),
                    ],
                  ),
                  if (_transferring && usbProg != null) ...[
                    const SizedBox(height: 10),
                    LinearProgressIndicator(
                      value: ((usbProg['percent'] as num?)?.toDouble() ?? 0) /
                          100.0,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${usbProg['current_file'] ?? ''} • ${AppFormatters.formatBytes(usbProg['copied_bytes'] as num?)} / ${AppFormatters.formatBytes(usbProg['total_bytes'] as num?)}',
                      style: theme.textTheme.bodySmall,
                    ),
                  ],
                  const SizedBox(height: 10),
                  if (_loading)
                    const Center(child: CircularProgressIndicator())
                  else if (_tracks.isEmpty)
                    Text(l10n.libraryEmptyTitle, style: theme.textTheme.bodySmall)
                  else
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 280),
                      child: ListView.builder(
                        shrinkWrap: true,
                        itemCount: _tracks.length,
                        itemBuilder: (_, idx) {
                          final t = _tracks[idx];
                          return CheckboxListTile(
                            dense: true,
                            value: _selectedTracks.contains(t.id),
                            onChanged: (v) => setState(() {
                              if (v == true) {
                                _selectedTracks.add(t.id);
                              } else {
                                _selectedTracks.remove(t.id);
                              }
                            }),
                            title: Text(t.title,
                                maxLines: 1, overflow: TextOverflow.ellipsis),
                            subtitle: Text(
                              '${t.artist ?? '—'} • ${AppFormatters.formatBytes(t.sizeBytes)}',
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
          ),

          if (_lastTransfer != null) ...[
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${_lastTransfer!.driveLetter} — ${_lastTransfer!.copiedCount} / ${_lastTransfer!.totalFiles}',
                      style: theme.textTheme.titleMedium,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      AppFormatters.formatBytes(_lastTransfer!.totalBytesCopied),
                      style: theme.textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
            ),
          ],

          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l10n.usbHistoryTitle, style: theme.textTheme.titleMedium),
                  const SizedBox(height: 8),
                  if (_history.isEmpty)
                    Text(l10n.historyEmpty, style: theme.textTheme.bodySmall)
                  else
                    ListView.separated(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: _history.length,
                      separatorBuilder: (_, _) => const Divider(),
                      itemBuilder: (_, idx) {
                        final h = _history[idx];
                        return ListTile(
                          dense: true,
                          leading: Icon(
                            h.status == 'completed'
                                ? Icons.check_circle_outline
                                : (h.status == 'skipped'
                                    ? Icons.skip_next_outlined
                                    : Icons.error_outline),
                            color: h.status == 'completed'
                                ? AppColors.success
                                : (h.status == 'skipped'
                                    ? AppColors.warning
                                    : AppColors.error),
                          ),
                          title: Text(h.targetPath.isNotEmpty
                              ? h.targetPath
                              : h.driveLetter),
                          subtitle: Text(
                            '${h.driveLetter} • ${AppFormatters.formatBytes(h.fileSizeBytes)} • ${AppFormatters.formatIsoDate(h.createdAt)}',
                          ),
                        );
                      },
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
