import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/web_download.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/models/library_models.dart';
import '../../shared/widgets/app_toast.dart';
import '../../shared/widgets/empty_state_view.dart';
import '../../shared/widgets/protected_image.dart';

class PlaylistsScreen extends ConsumerStatefulWidget {
  const PlaylistsScreen({super.key});

  @override
  ConsumerState<PlaylistsScreen> createState() => _PlaylistsScreenState();
}

class _PlaylistsScreenState extends ConsumerState<PlaylistsScreen> {
  List<PlaylistModel> _playlists = const [];
  PlaylistModel? _selectedDetail;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadPlaylists();
  }

  Future<void> _loadPlaylists([String? selectId]) async {
    setState(() => _loading = true);
    final api = ref.read(apiClientProvider);
    try {
      final list = await api.listPlaylists();
      PlaylistModel? detail;
      final targetId = selectId ?? _selectedDetail?.id ?? (list.isNotEmpty ? list.first.id : null);
      if (targetId != null && list.any((p) => p.id == targetId)) {
        detail = await api.getPlaylistDetail(targetId);
      }
      if (!mounted) return;
      setState(() {
        _playlists = list;
        _selectedDetail = detail;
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

  Future<void> _createPlaylistDialog() async {
    final l10n = AppLocalizations.of(context);
    var name = '';
    var desc = '';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.playlistsCreate),
        content: SizedBox(
          width: 400,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                autofocus: true,
                decoration: InputDecoration(labelText: l10n.playlistName),
                onChanged: (v) => name = v,
              ),
              const SizedBox(height: 10),
              TextField(
                decoration: InputDecoration(labelText: l10n.playlistDescription),
                onChanged: (v) => desc = v,
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(l10n.save),
          ),
        ],
      ),
    );
    name = name.trim();
    desc = desc.trim();

    if (ok == true && name.isNotEmpty) {
      try {
        final created = await ref
            .read(apiClientProvider)
            .createPlaylist(name: name, description: desc);
        await _loadPlaylists(created.id);
      } catch (e) {
        if (mounted) {
          AppToast.show(context, localizedErrorMessage(l10n, e),
              kind: ToastKind.error);
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child:
                    Text(l10n.navPlaylists, style: theme.textTheme.headlineMedium),
              ),
              FilledButton.icon(
                onPressed: _createPlaylistDialog,
                icon: const Icon(Icons.add_rounded, size: 18),
                label: Text(l10n.playlistsCreate),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _playlists.isEmpty
                    ? EmptyStateView(
                        icon: Icons.queue_music_rounded,
                        title: l10n.navPlaylists,
                        subtitle: l10n.libraryEmptySubtitle,
                        action: FilledButton.icon(
                          onPressed: _createPlaylistDialog,
                          icon: const Icon(Icons.add_rounded),
                          label: Text(l10n.playlistsCreate),
                        ),
                      )
                    : LayoutBuilder(
                        builder: (context, constraints) {
                          final listPanel = Card(
                            child: ListView.separated(
                              padding: const EdgeInsets.all(8),
                              itemCount: _playlists.length,
                              separatorBuilder: (_, _) => const Divider(),
                              itemBuilder: (_, idx) {
                                final pl = _playlists[idx];
                                final sel = _selectedDetail?.id == pl.id;
                                return ListTile(
                                  selected: sel,
                                  selectedTileColor: theme.colorScheme.primary
                                      .withValues(alpha: 0.14),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  title: Text(pl.name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis),
                                  subtitle: Text('${pl.itemCount}'),
                                  trailing: IconButton(
                                    icon: const Icon(Icons.delete_outline,
                                        size: 18, color: AppColors.error),
                                    onPressed: () async {
                                      try {
                                        await ref
                                            .read(apiClientProvider)
                                            .deletePlaylist(pl.id);
                                        await _loadPlaylists();
                                      } catch (e) {
                                        if (context.mounted) {
                                          AppToast.show(context,
                                              localizedErrorMessage(l10n, e),
                                              kind: ToastKind.error);
                                        }
                                      }
                                    },
                                  ),
                                  onTap: () => _loadPlaylists(pl.id),
                                );
                              },
                            ),
                          );

                          final detailPanel = _selectedDetail == null
                              ? const SizedBox.shrink()
                              : Card(
                                  child: Padding(
                                    padding: const EdgeInsets.all(16),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.stretch,
                                      children: [
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Column(
                                                crossAxisAlignment:
                                                    CrossAxisAlignment.start,
                                                children: [
                                                  Text(
                                                    _selectedDetail!.name,
                                                    style: theme
                                                        .textTheme.titleLarge,
                                                  ),
                                                  if (_selectedDetail!
                                                          .description !=
                                                      null)
                                                    Text(
                                                      _selectedDetail!
                                                          .description!,
                                                      style: theme
                                                          .textTheme.bodySmall,
                                                    ),
                                                ],
                                              ),
                                            ),
                                            if (_selectedDetail!
                                                .items.isNotEmpty) ...[
                                              OutlinedButton.icon(
                                                onPressed: () async {
                                                  try {
                                                    final bytes = await ref
                                                        .read(apiClientProvider)
                                                        .fetchProtectedBytes(
                                                          '/api/v1/playlists/${_selectedDetail!.id}/m3u',
                                                        );
                                                    if (bytes != null) {
                                                      await triggerFileDownload(
                                                        bytes,
                                                        '${_selectedDetail!.name}.m3u8',
                                                        'audio/x-mpegurl',
                                                      );
                                                    }
                                                  } catch (e) {
                                                    if (context.mounted) {
                                                      AppToast.show(
                                                          context,
                                                          localizedErrorMessage(
                                                              l10n, e),
                                                          kind:
                                                              ToastKind.error);
                                                    }
                                                  }
                                                },
                                                icon: const Icon(
                                                    Icons.download_outlined,
                                                    size: 18),
                                                label: Text(l10n.exportM3u),
                                              ),
                                              const SizedBox(width: 8),
                                              FilledButton.icon(
                                                onPressed: () => ref
                                                    .read(audioPlayerProvider
                                                        .notifier)
                                                    .playTrack(
                                                      _selectedDetail!
                                                          .items.first,
                                                      playlist:
                                                          _selectedDetail!.items,
                                                    ),
                                                icon: const Icon(
                                                    Icons.play_arrow_rounded),
                                                label: Text(l10n.playTrack),
                                              ),
                                            ],
                                          ],
                                        ),
                                        const SizedBox(height: 12),
                                        const Divider(),
                                        Expanded(
                                          child: _selectedDetail!.items.isEmpty
                                              ? EmptyStateView(
                                                  icon: Icons
                                                      .music_note_outlined,
                                                  title: _selectedDetail!.name,
                                                  subtitle:
                                                      l10n.libraryEmptySubtitle,
                                                )
                                              : ListView.separated(
                                                  itemCount: _selectedDetail!
                                                      .items.length,
                                                  separatorBuilder: (_, _) =>
                                                      const Divider(),
                                                  itemBuilder: (_, i) {
                                                    final item =
                                                        _selectedDetail!
                                                            .items[i];
                                                    return ListTile(
                                                      leading: TrackCoverArt(
                                                        coverUrl: item.coverUrl,
                                                        size: 40,
                                                      ),
                                                      title: Text(item.title),
                                                      subtitle: Text(
                                                        '${item.artist ?? '—'} • ${AppFormatters.formatDuration(item.durationSec)}',
                                                      ),
                                                      trailing: Row(
                                                        mainAxisSize:
                                                            MainAxisSize.min,
                                                        children: [
                                                          if (i > 0)
                                                            IconButton(
                                                              icon: const Icon(
                                                                Icons
                                                                    .arrow_upward,
                                                                size: 18,
                                                              ),
                                                              onPressed:
                                                                  () async {
                                                                try {
                                                                  final ids = _selectedDetail!
                                                                      .items
                                                                      .map((e) =>
                                                                          e.id)
                                                                      .toList();
                                                                  final t =
                                                                      ids[i - 1];
                                                                  ids[i - 1] =
                                                                      ids[i];
                                                                  ids[i] = t;
                                                                  await ref
                                                                      .read(
                                                                          apiClientProvider)
                                                                      .reorderPlaylistItems(
                                                                        _selectedDetail!
                                                                            .id,
                                                                        ids,
                                                                      );
                                                                  await _loadPlaylists(
                                                                      _selectedDetail!
                                                                          .id);
                                                                } catch (e) {
                                                                  if (context
                                                                      .mounted) {
                                                                    AppToast.show(
                                                                        context,
                                                                        localizedErrorMessage(
                                                                            l10n,
                                                                            e),
                                                                        kind: ToastKind
                                                                            .error);
                                                                  }
                                                                }
                                                              },
                                                            ),
                                                          IconButton(
                                                            icon: const Icon(
                                                              Icons
                                                                  .play_arrow_rounded,
                                                            ),
                                                            onPressed: () => ref
                                                                .read(
                                                                    audioPlayerProvider
                                                                        .notifier)
                                                                .playTrack(
                                                                  item,
                                                                  playlist:
                                                                      _selectedDetail!
                                                                          .items,
                                                                ),
                                                          ),
                                                          IconButton(
                                                            icon: const Icon(
                                                              Icons
                                                                  .remove_circle_outline,
                                                              size: 18,
                                                            ),
                                                            onPressed:
                                                                () async {
                                                              try {
                                                                await ref
                                                                    .read(
                                                                        apiClientProvider)
                                                                    .removeItemFromPlaylist(
                                                                      _selectedDetail!
                                                                          .id,
                                                                      item.id,
                                                                    );
                                                                await _loadPlaylists(
                                                                    _selectedDetail!
                                                                        .id);
                                                              } catch (e) {
                                                                if (context
                                                                    .mounted) {
                                                                  AppToast.show(
                                                                      context,
                                                                      localizedErrorMessage(
                                                                          l10n,
                                                                          e),
                                                                      kind: ToastKind
                                                                          .error);
                                                                }
                                                              }
                                                            },
                                                          ),
                                                        ],
                                                      ),
                                                    );
                                                  },
                                                ),
                                        ),
                                      ],
                                    ),
                                  ),
                                );

                          if (constraints.maxWidth >= 720) {
                            return Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                SizedBox(width: 280, child: listPanel),
                                const SizedBox(width: 16),
                                Expanded(child: detailPanel),
                              ],
                            );
                          }
                          return Column(
                            children: [
                              SizedBox(height: 180, child: listPanel),
                              const SizedBox(height: 12),
                              Expanded(child: detailPanel),
                            ],
                          );
                        },
                      ),
          ),
        ],
      ),
    );
  }
}
