class SuggestItemModel {
  const SuggestItemModel({
    required this.text,
    required this.source,
  });

  final String text;
  final String source; // 'history' | 'library' | 'youtube'

  factory SuggestItemModel.fromJson(Map<String, dynamic> json) {
    return SuggestItemModel(
      text: json['text'] as String? ?? '',
      source: json['source'] as String? ?? 'youtube',
    );
  }
}

class SearchSuggestResponseModel {
  const SearchSuggestResponseModel({
    required this.query,
    this.onlineUsed = false,
    this.suggestions = const [],
  });

  final String query;
  final bool onlineUsed;
  final List<SuggestItemModel> suggestions;

  factory SearchSuggestResponseModel.fromJson(Map<String, dynamic> json) {
    return SearchSuggestResponseModel(
      query: json['query'] as String? ?? '',
      onlineUsed: json['online_used'] as bool? ?? false,
      suggestions: (json['suggestions'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(SuggestItemModel.fromJson)
          .toList(),
    );
  }
}

class YouTubeSearchFilters {
  const YouTubeSearchFilters({
    this.limit = 18,
    this.contentType = 'video',
    this.sortBy = 'relevance',
    this.uploadDate = 'any',
    this.duration = 'any',
    this.hdOnly = false,
    this.subtitlesOnly = false,
    this.creativeCommonsOnly = false,
    this.liveExclude = true,
  });

  final int limit;
  final String contentType; // 'video' | 'playlist' | 'all'
  final String sortBy; // 'relevance' | 'upload_date' | 'view_count' | 'rating'
  final String uploadDate; // 'any' | 'hour' | 'today' | 'week' | 'month' | 'year'
  final String duration; // 'any' | 'short' | 'medium' | 'long'
  final bool hdOnly;
  final bool subtitlesOnly;
  final bool creativeCommonsOnly;
  final bool liveExclude;

  int get activeFilterCount {
    var count = 0;
    if (contentType != 'video') count++;
    if (sortBy != 'relevance') count++;
    if (uploadDate != 'any') count++;
    if (duration != 'any') count++;
    if (hdOnly) count++;
    if (subtitlesOnly) count++;
    if (creativeCommonsOnly) count++;
    return count;
  }

  YouTubeSearchFilters copyWith({
    int? limit,
    String? contentType,
    String? sortBy,
    String? uploadDate,
    String? duration,
    bool? hdOnly,
    bool? subtitlesOnly,
    bool? creativeCommonsOnly,
    bool? liveExclude,
  }) {
    return YouTubeSearchFilters(
      limit: limit ?? this.limit,
      contentType: contentType ?? this.contentType,
      sortBy: sortBy ?? this.sortBy,
      uploadDate: uploadDate ?? this.uploadDate,
      duration: duration ?? this.duration,
      hdOnly: hdOnly ?? this.hdOnly,
      subtitlesOnly: subtitlesOnly ?? this.subtitlesOnly,
      creativeCommonsOnly: creativeCommonsOnly ?? this.creativeCommonsOnly,
      liveExclude: liveExclude ?? this.liveExclude,
    );
  }
}

class YouTubeSearchResultModel {
  const YouTubeSearchResultModel({
    required this.kind,
    required this.id,
    required this.title,
    this.channel,
    this.durationSec,
    this.viewCount,
    this.uploadDate,
    required this.canonicalUrl,
    this.thumbnailUrl,
    this.thumbnailProxyUrl,
    this.alreadyDownloaded = false,
    this.downloadedFormats = const [],
  });

  final String kind;
  final String id;
  final String title;
  final String? channel;
  final double? durationSec;
  final int? viewCount;
  final String? uploadDate;
  final String canonicalUrl;
  final String? thumbnailUrl;
  final String? thumbnailProxyUrl;
  final bool alreadyDownloaded;
  final List<String> downloadedFormats;

  factory YouTubeSearchResultModel.fromJson(Map<String, dynamic> json) {
    return YouTubeSearchResultModel(
      kind: json['kind'] as String? ?? 'video',
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      channel: json['channel'] as String?,
      durationSec: (json['duration_sec'] as num?)?.toDouble(),
      viewCount: (json['view_count'] as num?)?.toInt(),
      uploadDate: json['upload_date'] as String?,
      canonicalUrl: json['canonical_url'] as String? ?? '',
      thumbnailUrl: json['thumbnail_url'] as String?,
      thumbnailProxyUrl: json['thumbnail_proxy_url'] as String?,
      alreadyDownloaded: json['already_downloaded'] as bool? ?? false,
      downloadedFormats: (json['downloaded_formats'] as List<dynamic>? ?? [])
          .map((e) => '$e')
          .toList(),
    );
  }
}

class YouTubeSearchResponseModel {
  const YouTubeSearchResponseModel({
    required this.query,
    this.appliedFilters = const {},
    this.total = 0,
    this.results = const [],
  });

  final String query;
  final Map<String, dynamic> appliedFilters;
  final int total;
  final List<YouTubeSearchResultModel> results;

  factory YouTubeSearchResponseModel.fromJson(Map<String, dynamic> json) {
    return YouTubeSearchResponseModel(
      query: json['query'] as String? ?? '',
      appliedFilters: (json['applied_filters'] as Map<String, dynamic>? ?? const {}),
      total: (json['total'] as num?)?.toInt() ?? 0,
      results: (json['results'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(YouTubeSearchResultModel.fromJson)
          .toList(),
    );
  }
}

class SearchHistoryEntryModel {
  const SearchHistoryEntryModel({
    required this.id,
    required this.query,
    this.filters = const {},
    this.resultCount = 0,
    this.createdAt = '',
  });

  final String id;
  final String query;
  final Map<String, dynamic> filters;
  final int resultCount;
  final String createdAt;

  factory SearchHistoryEntryModel.fromJson(Map<String, dynamic> json) {
    return SearchHistoryEntryModel(
      id: json['id'] as String? ?? '',
      query: json['query'] as String? ?? '',
      filters: (json['filters'] as Map<String, dynamic>? ?? const {}),
      resultCount: (json['result_count'] as num?)?.toInt() ?? 0,
      createdAt: json['created_at'] as String? ?? '',
    );
  }
}
