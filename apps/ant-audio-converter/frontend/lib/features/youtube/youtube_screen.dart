import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/error_mapper.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/models/search_models.dart';
import '../../shared/widgets/advanced_download_dialog.dart';
import '../../shared/widgets/app_toast.dart';
import '../../shared/widgets/empty_state_view.dart';
import '../../shared/widgets/protected_image.dart';
import '../../shared/widgets/skeleton_box.dart';

class YouTubeScreen extends ConsumerStatefulWidget {
  const YouTubeScreen({super.key});

  @override
  ConsumerState<YouTubeScreen> createState() => _YouTubeScreenState();
}

class _YouTubeScreenState extends ConsumerState<YouTubeScreen> {
  late final TextEditingController _searchCtrl;
  final FocusNode _searchFocus = FocusNode();
  Timer? _suggestDebounce;
  bool _showSuggestions = false;
  int _highlightedSuggestion = -1;

  static final _ytUrlPattern = RegExp(
    r'^https?://(www\.|m\.|music\.)?(youtube\.com|youtu\.be)/',
    caseSensitive: false,
  );

  @override
  void initState() {
    super.initState();
    _searchCtrl =
        TextEditingController(text: ref.read(youtubeSearchProvider).queryText);
    _searchFocus.addListener(_handleFocusChange);
  }

  @override
  void dispose() {
    _suggestDebounce?.cancel();
    _searchFocus.removeListener(_handleFocusChange);
    _searchFocus.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _handleFocusChange() {
    if (!mounted) return;
    if (_searchFocus.hasFocus) {
      final state = ref.read(youtubeSearchProvider);
      if (state.wordPredictionEnabled) {
        ref.read(youtubeSearchProvider.notifier).fetchSuggestions(_searchCtrl.text);
        setState(() {
          _showSuggestions = true;
          _highlightedSuggestion = -1;
        });
      }
    } else {
      // Short delay so clicking a suggestion fires before hiding dropdown
      Future.delayed(const Duration(milliseconds: 180), () {
        if (mounted && !_searchFocus.hasFocus) {
          setState(() => _showSuggestions = false);
        }
      });
    }
  }

  void _onQueryChanged(String value) {
    final notifier = ref.read(youtubeSearchProvider.notifier);
    notifier.setQueryText(value);
    _suggestDebounce?.cancel();

    final enabled = ref.read(youtubeSearchProvider).wordPredictionEnabled;
    if (!enabled) {
      setState(() => _showSuggestions = false);
      return;
    }

    setState(() {
      _highlightedSuggestion = -1;
      _showSuggestions = true;
    });
    _suggestDebounce = Timer(const Duration(milliseconds: 150), () {
      if (!mounted) return;
      notifier.fetchSuggestions(value);
    });
  }

  static String _foldTr(String input) {
    return input
        .replaceAll('İ', 'i')
        .replaceAll('I', 'ı')
        .toLowerCase()
        .replaceAll('ç', 'c')
        .replaceAll('ğ', 'g')
        .replaceAll('ı', 'i')
        .replaceAll('ö', 'o')
        .replaceAll('ş', 's')
        .replaceAll('ü', 'u')
        .trim();
  }

  SuggestItemModel? _findBestCompletion(
    List<SuggestItemModel> suggestions,
    String rawText,
  ) {
    if (suggestions.isEmpty) return null;
    if (_highlightedSuggestion >= 0 &&
        _highlightedSuggestion < suggestions.length) {
      return suggestions[_highlightedSuggestion];
    }
    final foldedInput = _foldTr(rawText);
    if (foldedInput.isEmpty) return suggestions.first;
    for (final s in suggestions) {
      final f = _foldTr(s.text);
      if (f.startsWith(foldedInput) && f.length > foldedInput.length) {
        return s;
      }
    }
    return suggestions.firstWhere(
      (s) => _foldTr(s.text) != foldedInput,
      orElse: () => suggestions.first,
    );
  }

  void _completeSuggestion(String phrase, {bool appendSpace = true}) {
    final cleaned = phrase.trimRight();
    if (cleaned.isEmpty) return;
    final nextText = appendSpace ? '$cleaned ' : cleaned;
    _suggestDebounce?.cancel();
    _searchCtrl.value = TextEditingValue(
      text: nextText,
      selection: TextSelection.collapsed(offset: nextText.length),
    );
    final notifier = ref.read(youtubeSearchProvider.notifier);
    notifier.setQueryText(nextText);
    setState(() {
      _highlightedSuggestion = -1;
      _showSuggestions = true;
    });
    _searchFocus.requestFocus();
    notifier.fetchSuggestions(nextText);
  }

  Future<void> _applyQuickModifier(String modifier) async {
    final base = _searchCtrl.text.trim();
    if (base.isEmpty) {
      _completeSuggestion(modifier);
      return;
    }
    final foldedBase = _foldTr(base);
    final foldedMod = _foldTr(modifier);
    final nextQuery = foldedBase.contains(foldedMod) ? base : '$base $modifier';
    await _performSearch(nextQuery);
  }

  Future<void> _performSearch([String? overrideQuery]) async {
    final query = (overrideQuery ?? _searchCtrl.text).trim();
    if (query.isEmpty) return;

    if (overrideQuery != null) {
      _searchCtrl.text = overrideQuery;
      _searchCtrl.selection = TextSelection.collapsed(offset: overrideQuery.length);
    }
    setState(() {
      _showSuggestions = false;
      _highlightedSuggestion = -1;
    });
    _searchFocus.unfocus();

    final l10n = AppLocalizations.of(context);
    try {
      await ref.read(youtubeSearchProvider.notifier).search(query);
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  Future<void> _openDirectUrlStudio() async {
    final raw = _searchCtrl.text.trim();
    if (raw.isEmpty) return;
    setState(() => _showSuggestions = false);
    await showAdvancedDownloadDialog(context, ref, url: raw);
  }

  Future<void> _quickDownload(
    YouTubeSearchResultModel item,
    String preset,
  ) async {
    final l10n = AppLocalizations.of(context);
    try {
      await ref
          .read(youtubeSearchProvider.notifier)
          .quickDownloadSingle(item, preset: preset);
      if (!mounted) return;
      AppToast.show(
        context,
        '${l10n.ytQueuedSuccess}: ${item.title}',
        kind: ToastKind.success,
      );
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  Future<void> _openPlaylistInBatch(YouTubeSearchResultModel item) async {
    final l10n = AppLocalizations.of(context);
    try {
      final analyzed =
          await ref.read(apiClientProvider).analyzeUrl(item.canonicalUrl);
      if (!mounted) return;
      ref.read(batchConverterProvider.notifier).loadPlaylist(analyzed);
      context.go('/batch');
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  Future<void> _downloadSelectedBatch() async {
    final l10n = AppLocalizations.of(context);
    try {
      final report =
          await ref.read(youtubeSearchProvider.notifier).downloadSelectedBatch();
      if (!mounted || report == null) return;
      AppToast.show(
        context,
        '${l10n.ytQueuedSuccess}: ${report.queuedJobs.length}',
        kind: ToastKind.success,
      );
    } catch (e) {
      if (!mounted) return;
      AppToast.show(context, localizedErrorMessage(l10n, e), kind: ToastKind.error);
    }
  }

  String _formatViews(int? views, AppLocalizations l10n) {
    if (views == null) return '';
    if (views >= 1000000) {
      return '${(views / 1000000).toStringAsFixed(1)}M ${l10n.ytViewsLabel}';
    }
    if (views >= 1000) {
      return '${(views / 1000).toStringAsFixed(1)}K ${l10n.ytViewsLabel}';
    }
    return '$views ${l10n.ytViewsLabel}';
  }

  KeyEventResult _handleSearchKeyEvent(FocusNode node, KeyEvent evt) {
    if (evt is! KeyDownEvent) return KeyEventResult.ignored;
    final state = ref.read(youtubeSearchProvider);
    final suggestions = state.suggestions;
    if (!_showSuggestions ||
        !state.wordPredictionEnabled ||
        suggestions.isEmpty) {
      return KeyEventResult.ignored;
    }
    if (evt.logicalKey == LogicalKeyboardKey.tab) {
      final candidate = _findBestCompletion(suggestions, _searchCtrl.text);
      if (candidate != null) {
        _completeSuggestion(candidate.text);
        return KeyEventResult.handled;
      }
      return KeyEventResult.ignored;
    }
    if (evt.logicalKey == LogicalKeyboardKey.arrowDown) {
      setState(() {
        _highlightedSuggestion =
            (_highlightedSuggestion + 1) % suggestions.length;
      });
      return KeyEventResult.handled;
    }
    if (evt.logicalKey == LogicalKeyboardKey.arrowUp) {
      setState(() {
        _highlightedSuggestion = _highlightedSuggestion <= 0
            ? suggestions.length - 1
            : _highlightedSuggestion - 1;
      });
      return KeyEventResult.handled;
    }
    if (evt.logicalKey == LogicalKeyboardKey.escape) {
      setState(() {
        _showSuggestions = false;
        _highlightedSuggestion = -1;
      });
      return KeyEventResult.handled;
    }
    if (evt.logicalKey == LogicalKeyboardKey.enter &&
        _highlightedSuggestion >= 0 &&
        _highlightedSuggestion < suggestions.length) {
      _performSearch(suggestions[_highlightedSuggestion].text);
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  Widget _buildHighlightedSuggestion(
    String suggestion,
    String rawQuery,
    ThemeData theme,
  ) {
    final qClean = rawQuery.trim();
    final fQuery = _foldTr(qClean);
    final fSug = _foldTr(suggestion);
    if (fQuery.isNotEmpty &&
        fSug.startsWith(fQuery) &&
        qClean.length < suggestion.length) {
      final prefixLen = qClean.length.clamp(0, suggestion.length);
      final prefix = suggestion.substring(0, prefixLen);
      final predicted = suggestion.substring(prefixLen);
      return RichText(
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        text: TextSpan(
          style: theme.textTheme.bodyMedium,
          children: [
            TextSpan(text: prefix),
            TextSpan(
              text: predicted,
              style: theme.textTheme.bodyMedium?.copyWith(
                fontWeight: FontWeight.w700,
                color: AppColors.secondaryAccent,
              ),
            ),
          ],
        ),
      );
    }
    return Text(
      suggestion,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: theme.textTheme.bodyMedium,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final state = ref.watch(youtubeSearchProvider);
    final notifier = ref.read(youtubeSearchProvider.notifier);
    final activeFilters = state.filters.activeFilterCount;
    final looksLikeUrl = _ytUrlPattern.hasMatch(_searchCtrl.text.trim());

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header
          Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [AppColors.primaryAccent, AppColors.secondaryAccent],
                  ),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.travel_explore_rounded,
                    color: Colors.white, size: 24),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l10n.ytTitle, style: theme.textTheme.headlineMedium),
                    const SizedBox(height: 2),
                    Text(l10n.ytSubtitle, style: theme.textTheme.bodySmall),
                  ],
                ),
              ),
              IconButton(
                tooltip: state.gridView ? 'Liste' : 'Izgara',
                icon: Icon(state.gridView
                    ? Icons.view_list_rounded
                    : Icons.grid_view_rounded),
                onPressed: notifier.toggleGridView,
              ),
            ],
          ),
          const SizedBox(height: 18),

          // Smart Search Bar + Word Prediction + Advanced Search Button
          Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Focus(
                    onKeyEvent: _handleSearchKeyEvent,
                    child: LayoutBuilder(
                      builder: (context, constraints) {
                        final compact = constraints.maxWidth < 680;
                        final searchField = TextField(
                          controller: _searchCtrl,
                          focusNode: _searchFocus,
                          onChanged: _onQueryChanged,
                          onSubmitted: (_) => _performSearch(),
                          decoration: InputDecoration(
                            hintText: l10n.ytSearchHint,
                            prefixIcon: const Icon(Icons.search_rounded),
                            suffixIcon: _searchCtrl.text.isNotEmpty
                                ? IconButton(
                                    icon: const Icon(Icons.clear_rounded,
                                        size: 18),
                                    onPressed: () {
                                      _searchCtrl.clear();
                                      _onQueryChanged('');
                                      setState(() {});
                                    },
                                  )
                                : null,
                          ),
                        );
                        final advButton = OutlinedButton.icon(
                          onPressed: notifier.toggleAdvancedFilters,
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 14, vertical: 16),
                            side: BorderSide(
                              color: (state.showAdvancedFilters ||
                                      activeFilters > 0)
                                  ? AppColors.secondaryAccent
                                  : theme.colorScheme.outline,
                            ),
                            backgroundColor: activeFilters > 0
                                ? AppColors.secondaryAccent
                                    .withValues(alpha: 0.12)
                                : null,
                          ),
                          icon: Icon(
                            Icons.tune_rounded,
                            size: 18,
                            color: activeFilters > 0
                                ? AppColors.secondaryAccent
                                : null,
                          ),
                          label: Text(
                            activeFilters > 0
                                ? '${l10n.ytAdvancedSearch} ($activeFilters)'
                                : l10n.ytAdvancedSearch,
                          ),
                        );
                        final searchButton = FilledButton.icon(
                          onPressed:
                              state.searching ? null : () => _performSearch(),
                          style: FilledButton.styleFrom(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 20, vertical: 16),
                          ),
                          icon: state.searching
                              ? const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child: CircularProgressIndicator(
                                      strokeWidth: 2, color: Colors.white),
                                )
                              : const Icon(Icons.search_rounded, size: 18),
                          label: Text(l10n.ytSearchButton),
                        );

                        if (compact) {
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              searchField,
                              const SizedBox(height: 10),
                              Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                alignment: WrapAlignment.end,
                                children: [advButton, searchButton],
                              ),
                            ],
                          );
                        }

                        return Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Expanded(child: searchField),
                            const SizedBox(width: 10),
                            advButton,
                            const SizedBox(width: 10),
                            searchButton,
                          ],
                        );
                      },
                    ),
                  ),

                  // Quick Mode Chips row (Always-on Word Prediction toggle + Quick Modifiers + Recent History)
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      FilterChip(
                        avatar: Icon(
                          state.wordPredictionEnabled
                              ? Icons.auto_awesome_rounded
                              : Icons.auto_awesome_outlined,
                          size: 16,
                          color: state.wordPredictionEnabled
                              ? AppColors.secondaryAccent
                              : null,
                        ),
                        selected: state.wordPredictionEnabled,
                        label: Text(
                          state.wordPredictionEnabled
                              ? l10n.ytWordPredictionOn
                              : l10n.ytWordPredictionOff,
                        ),
                        onSelected: (val) => notifier.setWordPrediction(val),
                      ),
                      ...((Localizations.localeOf(context).languageCode == 'tr')
                              ? const [
                                  'Şarkıları',
                                  'Canlı',
                                  'Akustik',
                                  'Full Albüm',
                                  'Resmi Klip',
                                  'Remix',
                                  'Enstrümantal',
                                  '4K',
                                ]
                              : const [
                                  'Songs',
                                  'Live',
                                  'Acoustic',
                                  'Full Album',
                                  'Official Video',
                                  'Remix',
                                  'Instrumental',
                                  '4K',
                                ])
                          .map(
                        (mod) => ActionChip(
                          visualDensity: VisualDensity.compact,
                          label: Text(
                            '+ $mod',
                            style: theme.textTheme.bodySmall
                                ?.copyWith(fontWeight: FontWeight.w600),
                          ),
                          onPressed: () => _applyQuickModifier(mod),
                        ),
                      ),
                    ],
                  ),
                  if (state.history.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          '${l10n.ytRecentSearches}:',
                          style: theme.textTheme.bodySmall,
                        ),
                        ...state.history.take(6).map(
                              (h) => InputChip(
                                visualDensity: VisualDensity.compact,
                                label: Text(
                                  h.query,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                onPressed: () => _performSearch(h.query),
                                onDeleted: () =>
                                    notifier.deleteHistoryItem(h.id),
                              ),
                            ),
                        TextButton(
                          onPressed: notifier.clearHistory,
                          child: Text(l10n.ytClearHistory),
                        ),
                      ],
                    ),
                  ],

                  // Direct YouTube URL detection banner
                  if (looksLikeUrl) ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                        color: AppColors.primaryAccent.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color:
                              AppColors.primaryAccent.withValues(alpha: 0.45),
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.link_rounded,
                              color: AppColors.primaryAccent, size: 18),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              l10n.ytUrlDetected,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                          FilledButton.tonalIcon(
                            onPressed: _openDirectUrlStudio,
                            icon: const Icon(Icons.tune_rounded, size: 16),
                            label: Text(l10n.ytOpenUrlStudio),
                          ),
                        ],
                      ),
                    ),
                  ],

                  // Word Prediction Dropdown Panel (always active while enabled; supports Tab completion & next-word chaining)
                  if (_showSuggestions &&
                      state.wordPredictionEnabled &&
                      state.suggestions.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Builder(builder: (context) {
                      final best = _findBestCompletion(
                          state.suggestions, _searchCtrl.text);
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (best != null && _searchCtrl.text.trim().isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 6),
                              child: InkWell(
                                canRequestFocus: false,
                                borderRadius: BorderRadius.circular(8),
                                onTap: () => _completeSuggestion(best.text),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 12, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: AppColors.secondaryAccent
                                        .withValues(alpha: 0.10),
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(
                                      color: AppColors.secondaryAccent
                                          .withValues(alpha: 0.35),
                                    ),
                                  ),
                                  child: Row(
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 6, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: AppColors.secondaryAccent
                                              .withValues(alpha: 0.22),
                                          borderRadius:
                                              BorderRadius.circular(5),
                                        ),
                                        child: Text(
                                          l10n.ytTabCompleteHint,
                                          style: theme.textTheme.bodySmall
                                              ?.copyWith(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.secondaryAccent,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Expanded(
                                        child: Text(
                                          best.text,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: theme.textTheme.bodySmall
                                              ?.copyWith(
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ),
                                      const Icon(
                                        Icons.north_west_rounded,
                                        size: 15,
                                        color: AppColors.secondaryAccent,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          Container(
                            decoration: BoxDecoration(
                              color: theme.colorScheme.surfaceContainerHighest
                                  .withValues(alpha: 0.72),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: AppColors.primaryAccent
                                    .withValues(alpha: 0.38),
                              ),
                            ),
                            child: ListView.separated(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: state.suggestions.length,
                              separatorBuilder: (_, _) => Divider(
                                  height: 1, color: theme.colorScheme.outline),
                              itemBuilder: (context, idx) {
                                final item = state.suggestions[idx];
                                final highlighted =
                                    idx == _highlightedSuggestion;
                                final icon = switch (item.source) {
                                  'history' => Icons.history_rounded,
                                  'library' => Icons.library_music_rounded,
                                  _ => Icons.search_rounded,
                                };
                                final badgeText = switch (item.source) {
                                  'history' => l10n.ytSuggestHistory,
                                  'library' => l10n.ytSuggestLibrary,
                                  _ => l10n.ytSuggestYoutube,
                                };
                                return InkWell(
                                  canRequestFocus: false,
                                  onTap: () => _performSearch(item.text),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 14, vertical: 9),
                                    color: highlighted
                                        ? AppColors.primaryAccent
                                            .withValues(alpha: 0.16)
                                        : Colors.transparent,
                                    child: Row(
                                      children: [
                                        Icon(
                                          icon,
                                          size: 18,
                                          color: item.source == 'history'
                                              ? AppColors.secondaryAccent
                                              : theme
                                                  .colorScheme.onSurfaceVariant,
                                        ),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: _buildHighlightedSuggestion(
                                            item.text,
                                            _searchCtrl.text,
                                            theme,
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                              horizontal: 8, vertical: 2),
                                          decoration: BoxDecoration(
                                            color: theme.colorScheme.surface
                                                .withValues(alpha: 0.7),
                                            borderRadius:
                                                BorderRadius.circular(6),
                                          ),
                                          child: Text(
                                            badgeText,
                                            style: theme.textTheme.bodySmall
                                                ?.copyWith(fontSize: 11),
                                          ),
                                        ),
                                        const SizedBox(width: 6),
                                        Tooltip(
                                          message: l10n.ytCompleteToInput,
                                          child: InkWell(
                                            canRequestFocus: false,
                                            borderRadius:
                                                BorderRadius.circular(8),
                                            onTap: () =>
                                                _completeSuggestion(item.text),
                                            child: Padding(
                                              padding: const EdgeInsets.all(6),
                                              child: Icon(
                                                Icons.north_west_rounded,
                                                size: 16,
                                                color: AppColors.secondaryAccent,
                                              ),
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                );
                              },
                            ),
                          ),
                        ],
                      );
                    }),
                  ],

                  // Expandable Advanced Search Filters Panel
                  if (state.showAdvancedFilters) ...[
                    const SizedBox(height: 14),
                    const Divider(),
                    const SizedBox(height: 12),
                    _AdvancedFilterPanel(
                      filters: state.filters,
                      l10n: l10n,
                      onChanged: notifier.setFilters,
                      onReset: notifier.resetFilters,
                      onApply: () => _performSearch(),
                    ),
                  ],
                ],
              ),
            ),
          ),

          // Multi-select Batch Action Bar
          if (state.selectedIds.isNotEmpty) ...[
            const SizedBox(height: 14),
            Card(
              color: AppColors.primaryAccent.withValues(alpha: 0.14),
              child: Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                child: Wrap(
                  spacing: 12,
                  runSpacing: 10,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Chip(
                      avatar: const Icon(Icons.check_circle_rounded,
                          size: 18, color: AppColors.secondaryAccent),
                      label: Text(
                          '${state.selectedIds.length} ${l10n.ytSelectedCount}'),
                    ),
                    SizedBox(
                      width: 210,
                      child: DropdownButtonFormField<String>(
                        isExpanded: true,
                        initialValue: state.batchQuickPreset,
                        decoration:
                            InputDecoration(labelText: l10n.outputFormat),
                        items: const [
                          DropdownMenuItem(
                              value: 'mp3_192', child: Text('MP3 • 192 kbps')),
                          DropdownMenuItem(
                              value: 'mp3_320', child: Text('MP3 • 320 kbps')),
                          DropdownMenuItem(
                              value: 'm4a_192', child: Text('M4A • 192 kbps')),
                          DropdownMenuItem(
                              value: 'flac', child: Text('FLAC • Lossless')),
                          DropdownMenuItem(
                              value: 'wav', child: Text('WAV • Lossless')),
                          DropdownMenuItem(
                              value: 'mp4_2160',
                              child: Text('MP4 • 4K Ultra HD')),
                          DropdownMenuItem(
                              value: 'mp4_1080',
                              child: Text('MP4 • 1080p Full HD')),
                          DropdownMenuItem(
                              value: 'mp4_720', child: Text('MP4 • 720p HD')),
                          DropdownMenuItem(
                              value: 'mkv_1080', child: Text('MKV • 1080p')),
                          DropdownMenuItem(
                              value: 'webm_1080', child: Text('WEBM • 1080p')),
                        ],
                        onChanged: (v) {
                          if (v != null) notifier.setBatchQuickPreset(v);
                        },
                      ),
                    ),
                    FilledButton.icon(
                      onPressed:
                          state.batchQueuing ? null : _downloadSelectedBatch,
                      icon: state.batchQueuing
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                  strokeWidth: 2, color: Colors.white),
                            )
                          : const Icon(Icons.downloading_rounded, size: 18),
                      label: Text(l10n.ytBatchDownloadSelected),
                    ),
                    TextButton(
                      onPressed: notifier.clearSelection,
                      child: Text(l10n.ytClearSelection),
                    ),
                  ],
                ),
              ),
            ),
          ],

          const SizedBox(height: 18),

          // Results Toolbar (count, Select All, client display sort)
          if (!state.searching && state.results.isNotEmpty) ...[
            Wrap(
              spacing: 12,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              alignment: WrapAlignment.spaceBetween,
              children: [
                Wrap(
                  spacing: 10,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      '${state.results.length} ${l10n.ytResultsCount}',
                      style: theme.textTheme.titleMedium,
                    ),
                    if (state.results.any((r) => r.kind == 'video'))
                      OutlinedButton.icon(
                        onPressed: notifier.selectAllVideos,
                        icon: Icon(
                          state.selectedIds.isNotEmpty
                              ? Icons.deselect_rounded
                              : Icons.select_all_rounded,
                          size: 16,
                        ),
                        label: Text(
                          state.selectedIds.isNotEmpty
                              ? l10n.ytClearSelection
                              : l10n.ytSelectAll,
                        ),
                      ),
                  ],
                ),
                SizedBox(
                  width: 220,
                  child: DropdownButtonFormField<String>(
                    isExpanded: true,
                    initialValue: state.clientSort,
                    decoration:
                        InputDecoration(labelText: l10n.ytClientSortLabel),
                    items: [
                      DropdownMenuItem(
                          value: 'default', child: Text(l10n.ytOrderDefault)),
                      DropdownMenuItem(
                          value: 'views_desc', child: Text(l10n.ytOrderViews)),
                      DropdownMenuItem(
                          value: 'duration_desc',
                          child: Text(l10n.ytOrderDurationDesc)),
                      DropdownMenuItem(
                          value: 'duration_asc',
                          child: Text(l10n.ytOrderDurationAsc)),
                    ],
                    onChanged: (v) {
                      if (v != null) notifier.setClientSort(v);
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
          ],

          // Results Section
          if (state.searching)
            Wrap(
              spacing: 14,
              runSpacing: 14,
              children: List.generate(
                6,
                (_) => const SizedBox(
                  width: 340,
                  child: SkeletonBox(height: 280),
                ),
              ),
            )
          else if (state.results.isEmpty)
            EmptyStateView(
              icon: Icons.ondemand_video_rounded,
              title: state.lastSearchedQuery.isEmpty
                  ? l10n.ytEmptyTitle
                  : l10n.ytNoResultsTitle,
              subtitle: state.lastSearchedQuery.isEmpty
                  ? l10n.ytEmptySubtitle
                  : l10n.ytNoResultsSubtitle,
            )
          else if (state.gridView)
            LayoutBuilder(
              builder: (context, constraints) {
                final sorted = state.sortedResults;
                final cols = constraints.maxWidth >= 1220
                    ? 3
                    : (constraints.maxWidth >= 760 ? 2 : 1);
                final cardWidth =
                    (constraints.maxWidth - (cols - 1) * 14) / cols;
                return Wrap(
                  spacing: 14,
                  runSpacing: 14,
                  children: sorted
                      .map((item) => SizedBox(
                            width: cardWidth,
                            child: _buildResultCard(item, state, l10n, theme),
                          ))
                      .toList(),
                );
              },
            )
          else
            Builder(builder: (context) {
              final sorted = state.sortedResults;
              return ListView.separated(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: sorted.length,
                separatorBuilder: (_, _) => const SizedBox(height: 10),
                itemBuilder: (_, idx) =>
                    _buildListTileCard(sorted[idx], state, l10n, theme),
              );
            }),

          if (!state.searching &&
              state.results.length >= state.filters.limit &&
              state.filters.limit < 36) ...[
            const SizedBox(height: 18),
            Center(
              child: FilledButton.tonalIcon(
                onPressed: notifier.loadMoreResults,
                icon: const Icon(Icons.expand_more_rounded),
                label: Text(l10n.ytLoadMore),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildResultCard(
    YouTubeSearchResultModel item,
    YouTubeSearchState state,
    AppLocalizations l10n,
    ThemeData theme,
  ) {
    final notifier = ref.read(youtubeSearchProvider.notifier);
    final selected = state.selectedIds.contains(item.id);

    return Card(
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(
          color: selected ? AppColors.primaryAccent : theme.colorScheme.outline,
          width: selected ? 1.8 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Thumbnail Header with duration, checkbox, playlist/library badge (click to open Studio)
          Stack(
            children: [
              InkWell(
                onTap: item.kind == 'playlist'
                    ? () => _openPlaylistInBatch(item)
                    : () => showAdvancedDownloadDialog(
                          context,
                          ref,
                          url: item.canonicalUrl,
                          initialTitle: item.title,
                          initialChannel: item.channel,
                          proxyThumbnailUrl: item.thumbnailProxyUrl,
                        ),
                child: AspectRatio(
                  aspectRatio: 16 / 9,
                  child: TrackCoverArt(
                    coverUrl: item.thumbnailProxyUrl,
                    width: double.infinity,
                    height: double.infinity,
                    borderRadius: 0,
                  ),
                ),
              ),
              if (item.kind == 'video')
                Positioned(
                  top: 8,
                  left: 8,
                  child: Container(
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.65),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Checkbox(
                      value: selected,
                      onChanged: (_) => notifier.toggleSelectResult(item.id),
                    ),
                  ),
                ),
              if (item.kind == 'playlist')
                Positioned(
                  top: 8,
                  left: 8,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppColors.primaryAccent.withValues(alpha: 0.92),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      l10n.ytTypePlaylist,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              if (item.alreadyDownloaded)
                Positioned(
                  top: 8,
                  right: 8,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppColors.success.withValues(alpha: 0.92),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      item.downloadedFormats.isNotEmpty
                          ? '${l10n.ytAlreadyInLibrary}: ${item.downloadedFormats.map((e) => e.toUpperCase()).join('/')}'
                          : l10n.ytAlreadyInLibrary,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              if (item.durationSec != null)
                Positioned(
                  bottom: 8,
                  right: 8,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.8),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      AppFormatters.formatDuration(item.durationSec),
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
            ],
          ),

          Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium?.copyWith(fontSize: 14),
                ),
                const SizedBox(height: 6),
                Text(
                  [
                    if (item.channel != null && item.channel!.isNotEmpty)
                      item.channel!,
                    if (item.viewCount != null)
                      _formatViews(item.viewCount, l10n),
                  ].join(' • '),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall,
                ),
                const SizedBox(height: 12),
                if (item.kind == 'playlist')
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: () => _openPlaylistInBatch(item),
                          icon: const Icon(Icons.playlist_add_rounded, size: 17),
                          label: Text(l10n.ytOpenPlaylistBatch),
                        ),
                      ),
                    ],
                  )
                else
                  Row(
                    children: [
                      Expanded(
                        child: _QuickDownloadPresetButton(
                          label: l10n.ytQuickDownload,
                          onSelectPreset: (p) => _quickDownload(item, p),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton.tonalIcon(
                          onPressed: () => showAdvancedDownloadDialog(
                            context,
                            ref,
                            url: item.canonicalUrl,
                            initialTitle: item.title,
                            initialChannel: item.channel,
                            proxyThumbnailUrl: item.thumbnailProxyUrl,
                          ),
                          icon: const Icon(Icons.tune_rounded, size: 17),
                          label: Text(
                            l10n.ytAdvancedDownload,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildListTileCard(
    YouTubeSearchResultModel item,
    YouTubeSearchState state,
    AppLocalizations l10n,
    ThemeData theme,
  ) {
    final notifier = ref.read(youtubeSearchProvider.notifier);
    final selected = state.selectedIds.contains(item.id);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            if (item.kind == 'video')
              Checkbox(
                value: selected,
                onChanged: (_) => notifier.toggleSelectResult(item.id),
              ),
            TrackCoverArt(
              coverUrl: item.thumbnailProxyUrl,
              width: 128,
              height: 72,
              borderRadius: 8,
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    [
                      if (item.channel != null) item.channel!,
                      if (item.durationSec != null)
                        AppFormatters.formatDuration(item.durationSec),
                      if (item.viewCount != null)
                        _formatViews(item.viewCount, l10n),
                      if (item.alreadyDownloaded) l10n.ytAlreadyInLibrary,
                    ].join(' • '),
                    style: theme.textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            if (item.kind == 'playlist')
              FilledButton.icon(
                onPressed: () => _openPlaylistInBatch(item),
                icon: const Icon(Icons.playlist_add_rounded, size: 17),
                label: Text(l10n.ytOpenPlaylistBatch),
              )
            else
              Wrap(
                spacing: 8,
                children: [
                  _QuickDownloadPresetButton(
                    label: l10n.ytQuickDownload,
                    onSelectPreset: (p) => _quickDownload(item, p),
                  ),
                  FilledButton.tonalIcon(
                    onPressed: () => showAdvancedDownloadDialog(
                      context,
                      ref,
                      url: item.canonicalUrl,
                      initialTitle: item.title,
                      initialChannel: item.channel,
                      proxyThumbnailUrl: item.thumbnailProxyUrl,
                    ),
                    icon: const Icon(Icons.tune_rounded, size: 17),
                    label: Text(l10n.ytAdvancedDownload),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _QuickDownloadPresetButton extends StatelessWidget {
  const _QuickDownloadPresetButton({
    required this.label,
    required this.onSelectPreset,
  });

  final String label;
  final void Function(String preset) onSelectPreset;

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<String>(
      tooltip: label,
      onSelected: onSelectPreset,
      itemBuilder: (_) => const [
        PopupMenuItem(value: 'mp3_320', child: Text('MP3 • 320 kbps')),
        PopupMenuItem(value: 'mp3_192', child: Text('MP3 • 192 kbps')),
        PopupMenuItem(value: 'mp3_128', child: Text('MP3 • 128 kbps')),
        PopupMenuItem(value: 'm4a_192', child: Text('M4A • 192 kbps')),
        PopupMenuItem(value: 'flac', child: Text('FLAC • Lossless')),
        PopupMenuItem(value: 'wav', child: Text('WAV • Lossless')),
        PopupMenuDivider(),
        PopupMenuItem(value: 'mp4_2160', child: Text('MP4 Video • 4K UHD')),
        PopupMenuItem(value: 'mp4_1080', child: Text('MP4 Video • 1080p')),
        PopupMenuItem(value: 'mp4_720', child: Text('MP4 Video • 720p')),
        PopupMenuItem(value: 'mkv_1080', child: Text('MKV Video • 1080p')),
        PopupMenuItem(value: 'webm_1080', child: Text('WEBM Video • 1080p')),
      ],
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(
          color: AppColors.primaryAccent,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.download_rounded, size: 16, color: Colors.white),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const SizedBox(width: 2),
            const Icon(Icons.arrow_drop_down_rounded,
                size: 18, color: Colors.white),
          ],
        ),
      ),
    );
  }
}

class _AdvancedFilterPanel extends StatelessWidget {
  const _AdvancedFilterPanel({
    required this.filters,
    required this.l10n,
    required this.onChanged,
    required this.onReset,
    required this.onApply,
  });

  final YouTubeSearchFilters filters;
  final AppLocalizations l10n;
  final void Function(YouTubeSearchFilters) onChanged;
  final VoidCallback onReset;
  final VoidCallback onApply;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            SizedBox(
              width: 175,
              child: DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: filters.contentType,
                decoration: InputDecoration(labelText: l10n.ytFilterType),
                items: [
                  DropdownMenuItem(value: 'video', child: Text(l10n.ytTypeVideo)),
                  DropdownMenuItem(
                      value: 'playlist', child: Text(l10n.ytTypePlaylist)),
                  DropdownMenuItem(value: 'all', child: Text(l10n.ytTypeAll)),
                ],
                onChanged: (v) {
                  if (v != null) {
                    onChanged(filters.copyWith(contentType: v));
                  }
                },
              ),
            ),
            SizedBox(
              width: 180,
              child: DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: filters.sortBy,
                decoration: InputDecoration(labelText: l10n.ytFilterSort),
                items: [
                  DropdownMenuItem(
                      value: 'relevance', child: Text(l10n.ytSortRelevance)),
                  DropdownMenuItem(
                      value: 'upload_date', child: Text(l10n.ytSortDate)),
                  DropdownMenuItem(
                      value: 'view_count', child: Text(l10n.ytSortViews)),
                  DropdownMenuItem(
                      value: 'rating', child: Text(l10n.ytSortRating)),
                ],
                onChanged: (v) {
                  if (v != null) onChanged(filters.copyWith(sortBy: v));
                },
              ),
            ),
            SizedBox(
              width: 175,
              child: DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: filters.duration,
                decoration: InputDecoration(labelText: l10n.ytFilterDuration),
                items: [
                  DropdownMenuItem(value: 'any', child: Text(l10n.ytDurAny)),
                  DropdownMenuItem(
                      value: 'short', child: Text(l10n.ytDurShort)),
                  DropdownMenuItem(
                      value: 'medium', child: Text(l10n.ytDurMedium)),
                  DropdownMenuItem(value: 'long', child: Text(l10n.ytDurLong)),
                ],
                onChanged: filters.contentType == 'playlist'
                    ? null
                    : (v) {
                        if (v != null) onChanged(filters.copyWith(duration: v));
                      },
              ),
            ),
            SizedBox(
              width: 175,
              child: DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: filters.uploadDate,
                decoration: InputDecoration(labelText: l10n.ytFilterDate),
                items: [
                  DropdownMenuItem(value: 'any', child: Text(l10n.ytDateAny)),
                  DropdownMenuItem(value: 'hour', child: Text(l10n.ytDateHour)),
                  DropdownMenuItem(
                      value: 'today', child: Text(l10n.ytDateToday)),
                  DropdownMenuItem(value: 'week', child: Text(l10n.ytDateWeek)),
                  DropdownMenuItem(
                      value: 'month', child: Text(l10n.ytDateMonth)),
                  DropdownMenuItem(value: 'year', child: Text(l10n.ytDateYear)),
                ],
                onChanged: (v) {
                  if (v != null) onChanged(filters.copyWith(uploadDate: v));
                },
              ),
            ),
            SizedBox(
              width: 135,
              child: DropdownButtonFormField<int>(
                isExpanded: true,
                initialValue: filters.limit,
                decoration: InputDecoration(labelText: l10n.ytFilterLimit),
                items: const [12, 18, 24, 36]
                    .map((n) => DropdownMenuItem(value: n, child: Text('$n')))
                    .toList(),
                onChanged: (v) {
                  if (v != null) onChanged(filters.copyWith(limit: v));
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            FilterChip(
              selected: filters.hdOnly,
              label: Text(l10n.ytFilterHd),
              onSelected: (v) => onChanged(filters.copyWith(hdOnly: v)),
            ),
            FilterChip(
              selected: filters.subtitlesOnly,
              label: Text(l10n.ytFilterSubtitles),
              onSelected: (v) => onChanged(filters.copyWith(subtitlesOnly: v)),
            ),
            FilterChip(
              selected: filters.creativeCommonsOnly,
              label: Text(l10n.ytFilterCreativeCommons),
              onSelected: (v) =>
                  onChanged(filters.copyWith(creativeCommonsOnly: v)),
            ),
            FilterChip(
              selected: filters.liveExclude,
              label: Text(l10n.ytExcludeLive),
              onSelected: (v) => onChanged(filters.copyWith(liveExclude: v)),
            ),
            const SizedBox(width: 8),
            TextButton(
              onPressed: onReset,
              child: Text(l10n.ytResetFilters),
            ),
            FilledButton.tonalIcon(
              onPressed: onApply,
              icon: const Icon(Icons.search_rounded, size: 17),
              label: Text(l10n.ytApplySearch),
            ),
          ],
        ),
      ],
    );
  }
}
