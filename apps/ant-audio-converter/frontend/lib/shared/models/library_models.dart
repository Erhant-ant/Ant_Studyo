class MediaItemModel {
  const MediaItemModel({
    required this.id,
    this.jobId,
    this.videoId,
    required this.sourceType,
    this.sourceUrl,
    required this.filePath,
    required this.fileName,
    required this.format,
    required this.codec,
    this.bitrateKbps,
    this.sampleRate,
    this.channels,
    this.durationSec,
    required this.sizeBytes,
    required this.title,
    this.artist,
    this.album,
    this.albumArtist,
    this.trackNumber,
    this.year,
    this.genre,
    required this.hasCover,
    required this.isFavorite,
    this.sha256,
    required this.fileMissing,
    required this.isDuplicate,
    required this.streamUrl,
    required this.downloadUrl,
    this.coverUrl,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String? jobId;
  final String? videoId;
  final String sourceType;
  final String? sourceUrl;
  final String filePath;
  final String fileName;
  final String format;
  final String codec;
  final int? bitrateKbps;
  final int? sampleRate;
  final int? channels;
  final double? durationSec;
  final int sizeBytes;
  final String title;
  final String? artist;
  final String? album;
  final String? albumArtist;
  final int? trackNumber;
  final int? year;
  final String? genre;
  final bool hasCover;
  final bool isFavorite;
  final String? sha256;
  final bool fileMissing;
  final bool isDuplicate;
  final String streamUrl;
  final String downloadUrl;
  final String? coverUrl;
  final String createdAt;
  final String updatedAt;

  factory MediaItemModel.fromJson(Map<String, dynamic> json) {
    return MediaItemModel(
      id: json['id'] as String? ?? '',
      jobId: json['job_id'] as String?,
      videoId: json['video_id'] as String?,
      sourceType: json['source_type'] as String? ?? '',
      sourceUrl: json['source_url'] as String?,
      filePath: json['file_path'] as String? ?? '',
      fileName: json['file_name'] as String? ?? '',
      format: json['format'] as String? ?? '',
      codec: json['codec'] as String? ?? '',
      bitrateKbps: (json['bitrate_kbps'] as num?)?.toInt(),
      sampleRate: (json['sample_rate'] as num?)?.toInt(),
      channels: (json['channels'] as num?)?.toInt(),
      durationSec: (json['duration_sec'] as num?)?.toDouble(),
      sizeBytes: (json['size_bytes'] as num?)?.toInt() ?? 0,
      title: json['title'] as String? ?? '',
      artist: json['artist'] as String?,
      album: json['album'] as String?,
      albumArtist: json['album_artist'] as String?,
      trackNumber: (json['track_number'] as num?)?.toInt(),
      year: (json['year'] as num?)?.toInt(),
      genre: json['genre'] as String?,
      hasCover: json['has_cover'] as bool? ?? false,
      isFavorite: json['is_favorite'] as bool? ?? false,
      sha256: json['sha256'] as String?,
      fileMissing: json['file_missing'] as bool? ?? false,
      isDuplicate: json['is_duplicate'] as bool? ?? false,
      streamUrl: json['stream_url'] as String? ?? '',
      downloadUrl: json['download_url'] as String? ?? '',
      coverUrl: json['cover_url'] as String?,
      createdAt: json['created_at'] as String? ?? '',
      updatedAt: json['updated_at'] as String? ?? '',
    );
  }
}

class LibraryFacetsModel {
  const LibraryFacetsModel({
    required this.artists,
    required this.albums,
    required this.formats,
  });

  final List<String> artists;
  final List<String> albums;
  final List<String> formats;

  factory LibraryFacetsModel.fromJson(Map<String, dynamic> json) {
    return LibraryFacetsModel(
      artists: (json['artists'] as List<dynamic>? ?? [])
          .map((e) => e.toString())
          .toList(),
      albums: (json['albums'] as List<dynamic>? ?? [])
          .map((e) => e.toString())
          .toList(),
      formats: (json['formats'] as List<dynamic>? ?? [])
          .map((e) => e.toString())
          .toList(),
    );
  }
}

class PlaylistModel {
  const PlaylistModel({
    required this.id,
    required this.name,
    this.description,
    this.sourceUrl,
    required this.isSystem,
    required this.itemCount,
    required this.createdAt,
    required this.updatedAt,
    this.items = const [],
  });

  final String id;
  final String name;
  final String? description;
  final String? sourceUrl;
  final bool isSystem;
  final int itemCount;
  final String createdAt;
  final String updatedAt;
  final List<MediaItemModel> items;

  factory PlaylistModel.fromJson(Map<String, dynamic> json) {
    return PlaylistModel(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      sourceUrl: json['source_url'] as String?,
      isSystem: json['is_system'] as bool? ?? false,
      itemCount: (json['item_count'] as num?)?.toInt() ?? 0,
      createdAt: json['created_at'] as String? ?? '',
      updatedAt: json['updated_at'] as String? ?? '',
      items: (json['items'] as List<dynamic>? ?? [])
          .map((e) => MediaItemModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}
