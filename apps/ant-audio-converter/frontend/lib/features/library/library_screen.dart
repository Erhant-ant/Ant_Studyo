import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/app_config.dart';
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
import '../../shared/widgets/skeleton_box.dart';

class LibraryScreen extends ConsumerStatefulWidget {
  const LibraryScreen({super.key});

  @override
  ConsumerState<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends ConsumerState<LibraryScreen> {
  final _searchCtrl = TextEditingController();
  bool _loading = true;
  bool _gridView = false;

  List<MediaItemModel> _items = const [];
  int _total = 0;
  int _page = 1;
  static const int _pageSize = 30;

  LibraryFacetsModel? _facets;
  String? _filterArtist;
  String? _filterAlbum;
  String? _filterFormat;
  bool _onlyFavorites = false;
  bool _onlyDuplicates = false;
  String _sortBy = 'created_at';
  String _sortDir = 'desc';

  final Set<String> _selectedIds = {};

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    final api = ref.read(apiClientProvider);
    try {
      final results = await Future.wait([
        api.listLibrary(
          q: _searchCtrl.text.trim(),
          artist: _filterArtist,
          album: _filterAlbum,
          format: _filterFormat,
          favorite: _onlyFavorites ? true : null,
          duplicatesOnly: _onlyDuplicates,
          sortBy: _sortBy,
          sortDir: _sortDir,
          page: _page,
          pageSize: _pageSize,
        ),
        api.getLibraryFacets(),
      ]);
      if (!mounted) return;
      final libRes = results[0] as (List<MediaItemModel>, int);
      final facetsRes = results[1] as LibraryFacetsModel;
      setState(() {
        _items = libRes.$1;
        _total = libRes.$2;
        _facets = facetsRes;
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

  Future<void> _toggleFavorite(MediaItemModel item) async {
    try {
      await ref
          .read(apiClientProvider)
          .updateMediaMetadata(item.id, {'is_favorite': !item.isFavorite});
      await _loadAll();
    } catch (e) {
      if (!mounted) return;
      AppToast.show(
        context,
        localizedErrorMessage(AppLocalizations.of(context), e),
        kind: ToastKind.error,
      );
    }
  }

  Future<void> _editMetadataDialog(MediaItemModel item) async {
    final l10n = AppLocalizations.of(context);
    var title = item.title;
    var artist = item.artist ?? '';
    var album = item.album ?? '';
    var albumArtist = item.albumArtist ?? '';
    var track = item.trackNumber?.toString() ?? '';
    var year = item.year?.toString() ?? '';
    var genre = item.genre ?? '';
    String? newCoverB64;
    bool removeCover = false;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlgState) => AlertDialog(
          title: Text(l10n.editMetadata),
          content: SizedBox(
            width: 480,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextFormField(
                    initialValue: title,
                    decoration: InputDecoration(labelText: l10n.metaTitle),
                    onChanged: (v) => title = v,
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    initialValue: artist,
                    decoration: InputDecoration(labelText: l10n.metaArtist),
                    onChanged: (v) => artist = v,
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    initialValue: album,
                    decoration: InputDecoration(labelText: l10n.metaAlbum),
                    onChanged: (v) => album = v,
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    initialValue: albumArtist,
                    decoration:
                        InputDecoration(labelText: l10n.metaAlbumArtist),
                    onChanged: (v) => albumArtist = v,
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextFormField(
                          initialValue: track,
                          keyboardType: TextInputType.number,
                          decoration:
                              InputDecoration(labelText: l10n.metaTrackNumber),
                          onChanged: (v) => track = v,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextFormField(
                          initialValue: year,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(labelText: l10n.metaYear),
                          onChanged: (v) => year = v,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    initialValue: genre,
                    decoration: InputDecoration(labelText: l10n.metaGenre),
                    onChanged: (v) => genre = v,
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      OutlinedButton.icon(
                        onPressed: () async {
                          final img =
                              await FilePicker.pickFile(type: FileType.image);
                          if (img == null) return;
                          final bytes = await img.xFile.readAsBytes();
                          setDlgState(() {
                            newCoverB64 = base64Encode(bytes);
                            removeCover = false;
                          });
                        },
                        icon: const Icon(Icons.image_outlined, size: 18),
                        label: Text(l10n.embedCover),
                      ),
                      const SizedBox(width: 8),
                      if (item.hasCover || newCoverB64 != null)
                        TextButton.icon(
                          onPressed: () => setDlgState(() {
                            removeCover = true;
                            newCoverB64 = null;
                          }),
                          icon: const Icon(Icons.hide_image_outlined, size: 18),
                          label: Text(l10n.stripCover),
                        ),
                    ],
                  ),
                ],
              ),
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
      ),
    );

    if (saved == true) {
      try {
        await ref.read(apiClientProvider).updateMediaMetadata(item.id, {
          'title': title.trim(),
          'artist': artist.trim(),
          'album': album.trim(),
          'album_artist': albumArtist.trim(),
          'track_number': ?int.tryParse(track.trim()),
          'year': ?int.tryParse(year.trim()),
          'genre': genre.trim(),
          'remove_cover': removeCover,
          'cover_base64': ?newCoverB64,
        });
        await _loadAll();
      } catch (e) {
        if (mounted) {
          AppToast.show(context, localizedErrorMessage(l10n, e),
              kind: ToastKind.error);
        }
      }
    }
  }

  Future<void> _renameDialog(MediaItemModel item) async {
    final l10n = AppLocalizations.of(context);
    final stem = item.fileName.contains('.')
        ? item.fileName.substring(0, item.fileName.lastIndexOf('.'))
        : item.fileName;
    var value = stem;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.renameFile),
        content: TextFormField(
          initialValue: stem,
          autofocus: true,
          onChanged: (v) => value = v,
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
    final newName = value.trim();
    if (ok == true && newName.isNotEmpty) {
      try {
        await ref.read(apiClientProvider).renameMedia(item.id, newName);
        await _loadAll();
      } catch (e) {
        if (mounted) {
          AppToast.show(context, localizedErrorMessage(l10n, e),
              kind: ToastKind.error);
        }
      }
    }
  }

  Future<void> _addToPlaylistDialog(List<String> mediaIds) async {
    final l10n = AppLocalizations.of(context);
    try {
      final playlists = await ref.read(apiClientProvider).listPlaylists();
      if (!mounted) return;
      if (playlists.isEmpty) {
        AppToast.show(context, l10n.playlistsCreate, kind: ToastKind.info);
        context.go('/playlists');
        return;
      }
      final pickedId = await showDialog<String>(
        context: context,
        builder: (ctx) => SimpleDialog(
          title: Text(l10n.addToPlaylist),
          children: playlists
              .map(
                (p) => SimpleDialogOption(
                  onPressed: () => Navigator.of(ctx).pop(p.id),
                  child: Text('${p.name} (${p.itemCount})'),
                ),
              )
              .toList(),
        ),
      );
      if (pickedId != null) {
        await ref
            .read(apiClientProvider)
            .addItemsToPlaylist(pickedId, mediaIds);
        if (mounted) {
          AppToast.show(context, l10n.save, kind: ToastKind.success);
        }
      }
    } catch (e) {
      if (mounted) {
        AppToast.show(context, localizedErrorMessage(l10n, e),
            kind: ToastKind.error);
      }
    }
  }

  Future<void> _deleteItem(MediaItemModel item, String mode) async {
    final l10n = AppLocalizations.of(context);
    var confirmed = mode != 'permanent';
    if (mode == 'permanent') {
      final res = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(l10n.confirmPermanentDeleteTitle),
          content: Text(l10n.confirmPermanentDeleteBody),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: Text(l10n.cancel),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: AppColors.error),
              onPressed: () => Navigator.of(ctx).pop(true),
              child: Text(l10n.confirm),
            ),
          ],
        ),
      );
      confirmed = res == true;
    }
    if (!confirmed) return;

    try {
      await ref
          .read(apiClientProvider)
          .deleteMedia(item.id, mode: mode, confirm: mode == 'permanent');
      _selectedIds.remove(item.id);
      ref.invalidate(statsProvider);
      await _loadAll();
    } catch (e) {
      if (mounted) {
        AppToast.show(context, localizedErrorMessage(l10n, e),
            kind: ToastKind.error);
      }
    }
  }

  Future<void> _batchMetadataDialog() async {
    final l10n = AppLocalizations.of(context);
    var artist = '';
    var album = '';
    var genre = '';

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.editMetadata),
        content: SizedBox(
          width: 400,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                decoration: InputDecoration(labelText: l10n.metaArtist),
                onChanged: (v) => artist = v,
              ),
              const SizedBox(height: 10),
              TextField(
                decoration: InputDecoration(labelText: l10n.metaAlbum),
                onChanged: (v) => album = v,
              ),
              const SizedBox(height: 10),
              TextField(
                decoration: InputDecoration(labelText: l10n.metaGenre),
                onChanged: (v) => genre = v,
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
    if (ok == true) {
      final patch = <String, dynamic>{'media_ids': _selectedIds.toList()};
      if (artist.trim().isNotEmpty) patch['artist'] = artist.trim();
      if (album.trim().isNotEmpty) patch['album'] = album.trim();
      if (genre.trim().isNotEmpty) patch['genre'] = genre.trim();
      try {
        await ref.read(apiClientProvider).updateBatchMetadata(patch);
        await _loadAll();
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
    final totalPages = (_total / _pageSize).ceil().clamp(1, 9999);

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(l10n.navLibrary, style: theme.textTheme.headlineMedium),
              ),
              IconButton(
                tooltip: _gridView ? l10n.listView : l10n.gridView,
                icon: Icon(
                    _gridView ? Icons.view_list_rounded : Icons.grid_view_rounded),
                onPressed: () => setState(() => _gridView = !_gridView),
              ),
              const SizedBox(width: 4),
              OutlinedButton.icon(
                onPressed: _loadAll,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(l10n.refresh),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Search & Filter Bar
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Wrap(
                spacing: 10,
                runSpacing: 10,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  SizedBox(
                    width: 260,
                    child: TextField(
                      controller: _searchCtrl,
                      onSubmitted: (_) {
                        _page = 1;
                        _loadAll();
                      },
                      decoration: InputDecoration(
                        hintText: l10n.librarySearchHint,
                        prefixIcon: const Icon(Icons.search_rounded),
                      ),
                    ),
                  ),
                  SizedBox(
                    width: 170,
                    child: DropdownButtonFormField<String?>(
                      isExpanded: true,
                      initialValue: _filterArtist,
                      decoration: InputDecoration(labelText: l10n.filterArtist),
                      items: [
                        DropdownMenuItem<String?>(
                            value: null,
                            child: Text(l10n.auto,
                                overflow: TextOverflow.ellipsis)),
                        ...?_facets?.artists.map(
                          (a) => DropdownMenuItem<String?>(
                            value: a,
                            child: Text(a, overflow: TextOverflow.ellipsis),
                          ),
                        ),
                      ],
                      onChanged: (v) {
                        _filterArtist = v;
                        _page = 1;
                        _loadAll();
                      },
                    ),
                  ),
                  SizedBox(
                    width: 170,
                    child: DropdownButtonFormField<String?>(
                      isExpanded: true,
                      initialValue: _filterAlbum,
                      decoration: InputDecoration(labelText: l10n.filterAlbum),
                      items: [
                        DropdownMenuItem<String?>(
                            value: null,
                            child: Text(l10n.auto,
                                overflow: TextOverflow.ellipsis)),
                        ...?_facets?.albums.map(
                          (a) => DropdownMenuItem<String?>(
                            value: a,
                            child: Text(a, overflow: TextOverflow.ellipsis),
                          ),
                        ),
                      ],
                      onChanged: (v) {
                        _filterAlbum = v;
                        _page = 1;
                        _loadAll();
                      },
                    ),
                  ),
                  SizedBox(
                    width: 140,
                    child: DropdownButtonFormField<String?>(
                      isExpanded: true,
                      initialValue: _filterFormat,
                      decoration: InputDecoration(labelText: l10n.filterFormat),
                      items: [
                        DropdownMenuItem<String?>(
                            value: null,
                            child: Text(l10n.auto,
                                overflow: TextOverflow.ellipsis)),
                        ...?_facets?.formats.map(
                          (f) => DropdownMenuItem<String?>(
                            value: f,
                            child: Text(f.toUpperCase(),
                                overflow: TextOverflow.ellipsis),
                          ),
                        ),
                      ],
                      onChanged: (v) {
                        _filterFormat = v;
                        _page = 1;
                        _loadAll();
                      },
                    ),
                  ),
                  SizedBox(
                    width: 160,
                    child: DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: _sortBy,
                      decoration: InputDecoration(labelText: l10n.sortDate),
                      items: [
                        DropdownMenuItem(
                            value: 'created_at',
                            child: Text(l10n.sortDate,
                                overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(
                            value: 'title',
                            child: Text(l10n.sortTitle,
                                overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(
                            value: 'artist',
                            child: Text(l10n.sortArtist,
                                overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(
                            value: 'size_bytes',
                            child: Text(l10n.sortSize,
                                overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(
                            value: 'bitrate_kbps',
                            child: Text(l10n.sortBitrate,
                                overflow: TextOverflow.ellipsis)),
                      ],
                      onChanged: (v) {
                        if (v != null) {
                          _sortBy = v;
                          _loadAll();
                        }
                      },
                    ),
                  ),
                  IconButton(
                    icon: Icon(_sortDir == 'asc'
                        ? Icons.arrow_upward_rounded
                        : Icons.arrow_downward_rounded),
                    onPressed: () {
                      _sortDir = _sortDir == 'asc' ? 'desc' : 'asc';
                      _loadAll();
                    },
                  ),
                  FilterChip(
                    selected: _onlyFavorites,
                    label: Text(l10n.filterFavorites),
                    onSelected: (v) {
                      _onlyFavorites = v;
                      _page = 1;
                      _loadAll();
                    },
                  ),
                  FilterChip(
                    selected: _onlyDuplicates,
                    label: Text(l10n.filterDuplicates),
                    onSelected: (v) {
                      _onlyDuplicates = v;
                      _page = 1;
                      _loadAll();
                    },
                  ),
                ],
              ),
            ),
          ),

          if (_selectedIds.isNotEmpty) ...[
            const SizedBox(height: 10),
            Card(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                child: Wrap(
                  spacing: 10,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text('${_selectedIds.length}'),
                    OutlinedButton.icon(
                      onPressed: _batchMetadataDialog,
                      icon: const Icon(Icons.edit_outlined, size: 16),
                      label: Text(l10n.editMetadata),
                    ),
                    OutlinedButton.icon(
                      onPressed: () =>
                          _addToPlaylistDialog(_selectedIds.toList()),
                      icon: const Icon(Icons.playlist_add_rounded, size: 16),
                      label: Text(l10n.addToPlaylist),
                    ),
                    OutlinedButton.icon(
                      onPressed: () async {
                        final bytes = await ref
                            .read(apiClientProvider)
                            .exportZipBytes(_selectedIds.toList());
                        await triggerFileDownload(
                            bytes, 'ant-audio-export.zip', 'application/zip');
                      },
                      icon: const Icon(Icons.archive_outlined, size: 16),
                      label: Text(l10n.exportZip),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.go('/usb', extra: _selectedIds.toList()),
                      icon: const Icon(Icons.usb_rounded, size: 16),
                      label: Text(l10n.sendToUsb),
                    ),
                    TextButton(
                      onPressed: () => setState(() => _selectedIds.clear()),
                      child: Text(l10n.deselectAll),
                    ),
                  ],
                ),
              ),
            ),
          ],

          const SizedBox(height: 14),
          Expanded(
            child: _loading
                ? ListView.separated(
                    itemCount: 6,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (_, _) => const SkeletonBox(height: 68),
                  )
                : _items.isEmpty
                    ? EmptyStateView(
                        icon: Icons.library_music_outlined,
                        title: l10n.libraryEmptyTitle,
                        subtitle: l10n.libraryEmptySubtitle,
                      )
                    : _gridView
                        ? GridView.builder(
                            gridDelegate:
                                const SliverGridDelegateWithMaxCrossAxisExtent(
                              maxCrossAxisExtent: 260,
                              childAspectRatio: 0.88,
                              crossAxisSpacing: 12,
                              mainAxisSpacing: 12,
                            ),
                            itemCount: _items.length,
                            itemBuilder: (_, idx) => _buildGridCard(_items[idx]),
                          )
                        : ListView.separated(
                            itemCount: _items.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(height: 8),
                            itemBuilder: (_, idx) => _buildListCard(_items[idx]),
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
                          _loadAll();
                        }
                      : null,
                  icon: const Icon(Icons.chevron_left_rounded),
                ),
                Text('$_page / $totalPages'),
                IconButton(
                  onPressed: _page < totalPages
                      ? () {
                          _page++;
                          _loadAll();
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

  Widget _buildListCard(MediaItemModel item) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final selected = _selectedIds.contains(item.id);

    return Card(
      child: ListTile(
        leading: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Checkbox(
              value: selected,
              onChanged: (v) {
                setState(() {
                  if (v == true) {
                    _selectedIds.add(item.id);
                  } else {
                    _selectedIds.remove(item.id);
                  }
                });
              },
            ),
            TrackCoverArt(coverUrl: item.coverUrl, size: 44),
          ],
        ),
        title: Row(
          children: [
            Expanded(
              child: Text(
                item.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleMedium,
              ),
            ),
            if (const {'mp4', 'mkv', 'webm'}
                .contains(item.format.toLowerCase()))
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Chip(
                  backgroundColor:
                      AppColors.secondaryAccent.withValues(alpha: 0.16),
                  label: Text(
                    '${l10n.dlVideoBadge} • ${item.format.toUpperCase()}',
                    style: const TextStyle(
                        color: AppColors.secondaryAccent, fontSize: 11),
                  ),
                ),
              ),
            if (item.fileMissing)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Chip(
                  backgroundColor: AppColors.error.withValues(alpha: 0.16),
                  label: Text(
                    l10n.fileMissingBadge,
                    style: const TextStyle(color: AppColors.error, fontSize: 11),
                  ),
                ),
              ),
            if (item.isDuplicate)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Chip(
                  label: Text(
                    l10n.duplicateBadge,
                    style: const TextStyle(fontSize: 11),
                  ),
                ),
              ),
          ],
        ),
        subtitle: Text(
          '${item.artist ?? '—'} • ${item.format.toUpperCase()} ${item.bitrateKbps ?? ''}kbps • ${AppFormatters.formatDuration(item.durationSec)} • ${AppFormatters.formatBytes(item.sizeBytes)}',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        trailing: Wrap(
          spacing: 4,
          children: [
            IconButton(
              tooltip: item.format.toLowerCase() == 'mkv'
                  ? l10n.downloadFile
                  : l10n.playTrack,
              icon: Icon(item.format.toLowerCase() == 'mkv'
                  ? Icons.download_rounded
                  : Icons.play_arrow_rounded),
              onPressed: item.fileMissing
                  ? null
                  : () {
                      if (item.format.toLowerCase() == 'mkv') {
                        openSignedDownloadUrl(
                          AppConfig.resolveUrl(item.downloadUrl),
                          item.fileName,
                        );
                      } else {
                        ref
                            .read(audioPlayerProvider.notifier)
                            .playTrack(item, playlist: _items);
                      }
                    },
            ),
            IconButton(
              icon: Icon(
                item.isFavorite ? Icons.favorite_rounded : Icons.favorite_border,
                color: item.isFavorite ? AppColors.error : null,
              ),
              onPressed: () => _toggleFavorite(item),
            ),
            _itemPopupMenu(item),
          ],
        ),
      ),
    );
  }

  Widget _buildGridCard(MediaItemModel item) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Checkbox(
                  value: _selectedIds.contains(item.id),
                  onChanged: (v) => setState(() {
                    if (v == true) {
                      _selectedIds.add(item.id);
                    } else {
                      _selectedIds.remove(item.id);
                    }
                  }),
                ),
                _itemPopupMenu(item),
              ],
            ),
            Center(child: TrackCoverArt(coverUrl: item.coverUrl, size: 84)),
            const SizedBox(height: 10),
            Text(
              item.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.titleMedium,
            ),
            Text(
              item.artist ?? item.format.toUpperCase(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodySmall,
            ),
            const Spacer(),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  AppFormatters.formatDuration(item.durationSec),
                  style: theme.textTheme.bodySmall,
                ),
                IconButton(
                  tooltip: l10n.playTrack,
                  icon: const Icon(Icons.play_circle_fill_rounded, size: 28),
                  color: AppColors.primaryAccent,
                  onPressed: item.fileMissing
                      ? null
                      : () => ref
                          .read(audioPlayerProvider.notifier)
                          .playTrack(item, playlist: _items),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _itemPopupMenu(MediaItemModel item) {
    final l10n = AppLocalizations.of(context);
    return PopupMenuButton<String>(
      onSelected: (action) async {
        switch (action) {
          case 'meta':
            await _editMetadataDialog(item);
          case 'rename':
            await _renameDialog(item);
          case 'folder':
            try {
              await ref.read(apiClientProvider).openMediaFolder(item.id);
            } catch (e) {
              if (mounted) {
                AppToast.show(context, localizedErrorMessage(l10n, e),
                    kind: ToastKind.error);
              }
            }
          case 'download':
            await openSignedDownloadUrl(
              AppConfig.resolveUrl(item.downloadUrl),
              item.fileName,
            );
          case 'playlist':
            await _addToPlaylistDialog([item.id]);
          case 'usb':
            if (mounted) context.go('/usb', extra: [item.id]);
          case 'trash':
            await _deleteItem(item, 'trash');
          case 'perm':
            await _deleteItem(item, 'permanent');
          case 'record':
            await _deleteItem(item, 'record_only');
        }
      },
      itemBuilder: (_) => [
        PopupMenuItem(value: 'meta', child: Text(l10n.editMetadata)),
        PopupMenuItem(value: 'rename', child: Text(l10n.renameFile)),
        PopupMenuItem(value: 'folder', child: Text(l10n.openFolder)),
        PopupMenuItem(value: 'download', child: Text(l10n.downloadFile)),
        PopupMenuItem(value: 'playlist', child: Text(l10n.addToPlaylist)),
        PopupMenuItem(value: 'usb', child: Text(l10n.sendToUsb)),
        const PopupMenuDivider(),
        if (item.fileMissing)
          PopupMenuItem(value: 'record', child: Text(l10n.removeRecordOnly))
        else
          PopupMenuItem(value: 'trash', child: Text(l10n.moveToTrash)),
        PopupMenuItem(
          value: 'perm',
          child: Text(
            l10n.deletePermanent,
            style: const TextStyle(color: AppColors.error),
          ),
        ),
      ],
    );
  }
}
