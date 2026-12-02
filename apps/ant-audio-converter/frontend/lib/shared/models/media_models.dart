class AudioFormatOptionModel {
  const AudioFormatOptionModel({
    required this.formatId,
    this.ext,
    this.acodec,
    this.abrKbps,
    this.asrHz,
    this.filesizeBytes,
  });

  final String formatId;
  final String? ext;
  final String? acodec;
  final double? abrKbps;
  final int? asrHz;
  final int? filesizeBytes;

  factory AudioFormatOptionModel.fromJson(Map<String, dynamic> json) {
    return AudioFormatOptionModel(
      formatId: json['format_id'] as String? ?? '',
      ext: json['ext'] as String?,
      acodec: json['acodec'] as String?,
      abrKbps: (json['abr_kbps'] as num?)?.toDouble(),
      asrHz: (json['asr_hz'] as num?)?.toInt(),
      filesizeBytes: (json['filesize_bytes'] as num?)?.toInt(),
    );
  }
}

class PlaylistEntryInfoModel {
  const PlaylistEntryInfoModel({
    required this.index,
    required this.videoId,
    required this.title,
    this.uploader,
    this.durationSec,
    required this.url,
    required this.alreadyConverted,
  });

  final int index;
  final String videoId;
  final String title;
  final String? uploader;
  final double? durationSec;
  final String url;
  final bool alreadyConverted;

  factory PlaylistEntryInfoModel.fromJson(Map<String, dynamic> json) {
    return PlaylistEntryInfoModel(
      index: (json['index'] as num?)?.toInt() ?? 0,
      videoId: json['video_id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      uploader: json['uploader'] as String?,
      durationSec: (json['duration_sec'] as num?)?.toDouble(),
      url: json['url'] as String? ?? '',
      alreadyConverted: json['already_converted'] as bool? ?? false,
    );
  }
}

class AnalyzeResponseModel {
  const AnalyzeResponseModel({
    required this.kind,
    required this.canonicalUrl,
    this.videoId,
    this.playlistId,
    this.title,
    this.channel,
    this.artist,
    this.track,
    this.album,
    this.releaseYear,
    this.durationSec,
    this.thumbnailUrl,
    this.cachedThumbnailUrl,
    this.audioFormats = const [],
    this.entries = const [],
    this.alreadyConverted = false,
    this.estimatedSizeBytes,
    this.estimatedSizeIsApprox = false,
    this.warnings = const [],
  });

  final String kind;
  final String canonicalUrl;
  final String? videoId;
  final String? playlistId;
  final String? title;
  final String? channel;
  final String? artist;
  final String? track;
  final String? album;
  final int? releaseYear;
  final double? durationSec;
  final String? thumbnailUrl;
  final String? cachedThumbnailUrl;
  final List<AudioFormatOptionModel> audioFormats;
  final List<PlaylistEntryInfoModel> entries;
  final bool alreadyConverted;
  final int? estimatedSizeBytes;
  final bool estimatedSizeIsApprox;
  final List<Map<String, dynamic>> warnings;

  factory AnalyzeResponseModel.fromJson(Map<String, dynamic> json) {
    return AnalyzeResponseModel(
      kind: json['kind'] as String? ?? 'video',
      canonicalUrl: json['canonical_url'] as String? ?? '',
      videoId: json['video_id'] as String?,
      playlistId: json['playlist_id'] as String?,
      title: json['title'] as String?,
      channel: json['channel'] as String?,
      artist: json['artist'] as String?,
      track: json['track'] as String?,
      album: json['album'] as String?,
      releaseYear: (json['release_year'] as num?)?.toInt(),
      durationSec: (json['duration_sec'] as num?)?.toDouble(),
      thumbnailUrl: json['thumbnail_url'] as String?,
      cachedThumbnailUrl: json['cached_thumbnail_url'] as String?,
      audioFormats: (json['audio_formats'] as List<dynamic>? ?? [])
          .map((e) => AudioFormatOptionModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      entries: (json['entries'] as List<dynamic>? ?? [])
          .map((e) => PlaylistEntryInfoModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      alreadyConverted: json['already_converted'] as bool? ?? false,
      estimatedSizeBytes: (json['estimated_size_bytes'] as num?)?.toInt(),
      estimatedSizeIsApprox: json['estimated_size_is_approx'] as bool? ?? false,
      warnings: (json['warnings'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList(),
    );
  }
}

class BatchAnalyzeItemModel {
  const BatchAnalyzeItemModel({
    required this.rawUrl,
    required this.ok,
    this.errorCode,
    this.errorMessage,
    this.duplicateInBatch = false,
    this.result,
  });

  final String rawUrl;
  final bool ok;
  final String? errorCode;
  final String? errorMessage;
  final bool duplicateInBatch;
  final AnalyzeResponseModel? result;

  factory BatchAnalyzeItemModel.fromJson(Map<String, dynamic> json) {
    return BatchAnalyzeItemModel(
      rawUrl: json['raw_url'] as String? ?? '',
      ok: json['ok'] as bool? ?? false,
      errorCode: json['error_code'] as String?,
      errorMessage: json['error_message'] as String?,
      duplicateInBatch: json['duplicate_in_batch'] as bool? ?? false,
      result: json['result'] is Map<String, dynamic>
          ? AnalyzeResponseModel.fromJson(json['result'] as Map<String, dynamic>)
          : null,
    );
  }
}

class ProbeSummaryModel {
  const ProbeSummaryModel({
    required this.formatName,
    this.durationSec,
    required this.sizeBytes,
    required this.hasVideo,
    this.codec,
    this.bitrateKbps,
    this.sampleRate,
    this.channels,
  });

  final String formatName;
  final double? durationSec;
  final int sizeBytes;
  final bool hasVideo;
  final String? codec;
  final int? bitrateKbps;
  final int? sampleRate;
  final int? channels;

  factory ProbeSummaryModel.fromJson(Map<String, dynamic> json) {
    return ProbeSummaryModel(
      formatName: json['format_name'] as String? ?? '',
      durationSec: (json['duration_sec'] as num?)?.toDouble(),
      sizeBytes: (json['size_bytes'] as num?)?.toInt() ?? 0,
      hasVideo: json['has_video'] as bool? ?? false,
      codec: json['codec'] as String?,
      bitrateKbps: (json['bitrate_kbps'] as num?)?.toInt(),
      sampleRate: (json['sample_rate'] as num?)?.toInt(),
      channels: (json['channels'] as num?)?.toInt(),
    );
  }
}

class UploadResponseModel {
  const UploadResponseModel({
    required this.uploadId,
    required this.filename,
    required this.sizeBytes,
    required this.probe,
  });

  final String uploadId;
  final String filename;
  final int sizeBytes;
  final ProbeSummaryModel probe;

  factory UploadResponseModel.fromJson(Map<String, dynamic> json) {
    return UploadResponseModel(
      uploadId: json['upload_id'] as String? ?? '',
      filename: json['filename'] as String? ?? '',
      sizeBytes: (json['size_bytes'] as num?)?.toInt() ?? 0,
      probe: ProbeSummaryModel.fromJson(json['probe'] as Map<String, dynamic>),
    );
  }
}

class LocalProbeResponseModel {
  const LocalProbeResponseModel({
    required this.path,
    required this.filename,
    required this.probe,
  });

  final String path;
  final String filename;
  final ProbeSummaryModel probe;

  factory LocalProbeResponseModel.fromJson(Map<String, dynamic> json) {
    return LocalProbeResponseModel(
      path: json['path'] as String? ?? '',
      filename: json['filename'] as String? ?? '',
      probe: ProbeSummaryModel.fromJson(json['probe'] as Map<String, dynamic>),
    );
  }
}

class EstimateResponseModel {
  const EstimateResponseModel({
    required this.estimatedBytes,
    required this.isApproximate,
    required this.warnings,
  });

  final int estimatedBytes;
  final bool isApproximate;
  final List<Map<String, dynamic>> warnings;

  factory EstimateResponseModel.fromJson(Map<String, dynamic> json) {
    return EstimateResponseModel(
      estimatedBytes: (json['estimated_bytes'] as num?)?.toInt() ?? 0,
      isApproximate: json['is_approximate'] as bool? ?? false,
      warnings: (json['warnings'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList(),
    );
  }
}
