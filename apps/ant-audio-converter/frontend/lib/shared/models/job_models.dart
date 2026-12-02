class ConversionOptionsModel {
  const ConversionOptionsModel({
    this.format = 'mp3',
    this.bitrateMode = 'cbr',
    this.bitrateKbps = 192,
    this.vbrQuality,
    this.sampleRate,
    this.channels,
    this.normalize = false,
    this.trimStart,
    this.trimEnd,
    this.removeSilence = false,
    this.carMode = false,
    this.id3v1 = false,
    this.embedCover = true,
    this.stripCover = false,
    this.asciiFilenames = false,
    this.videoQuality,
    this.videoCodec = 'auto',
    this.includeAudio = true,
    this.downloadSubtitles = false,
    this.subtitleLangs = const ['tr', 'en'],
    this.embedSubtitles = true,
    this.saveThumbnail = false,
  });

  final String format;
  final String bitrateMode;
  final int? bitrateKbps;
  final int? vbrQuality;
  final int? sampleRate;
  final int? channels;
  final bool normalize;
  final double? trimStart;
  final double? trimEnd;
  final bool removeSilence;
  final bool carMode;
  final bool id3v1;
  final bool embedCover;
  final bool stripCover;
  final bool asciiFilenames;
  final String? videoQuality;
  final String videoCodec;
  final bool includeAudio;
  final bool downloadSubtitles;
  final List<String> subtitleLangs;
  final bool embedSubtitles;
  final bool saveThumbnail;

  Map<String, dynamic> toJson() {
    return {
      'format': format,
      'bitrate_mode': bitrateMode,
      'bitrate_kbps': bitrateKbps,
      'vbr_quality': vbrQuality,
      'sample_rate': sampleRate,
      'channels': channels,
      'normalize': normalize,
      'trim_start': trimStart,
      'trim_end': trimEnd,
      'remove_silence': removeSilence,
      'car_mode': carMode,
      'id3v1': id3v1,
      'embed_cover': embedCover,
      'strip_cover': stripCover,
      'ascii_filenames': asciiFilenames,
      if (videoQuality != null) 'video_quality': videoQuality,
      'video_codec': videoCodec,
      'include_audio': includeAudio,
      'download_subtitles': downloadSubtitles,
      'subtitle_langs': subtitleLangs,
      'embed_subtitles': embedSubtitles,
      'save_thumbnail': saveThumbnail,
    };
  }
}

class JobModel {
  const JobModel({
    required this.id,
    this.batchId,
    required this.sourceType,
    this.sourceUrl,
    this.videoId,
    this.title,
    required this.status,
    required this.stage,
    required this.position,
    required this.progress,
    required this.downloadedBytes,
    this.totalBytes,
    this.speedBps,
    this.etaSec,
    this.warnings = const [],
    this.errorCode,
    this.errorMessage,
    this.attempts = 0,
    this.mediaItemId,
    this.outputDir = '',
    this.filenameTemplate = 'artist_title',
    this.duplicateBehavior = 'rename',
    this.createdAt = '',
    this.startedAt,
    this.finishedAt,
    this.updatedAt = '',
  });

  final String id;
  final String? batchId;
  final String sourceType;
  final String? sourceUrl;
  final String? videoId;
  final String? title;
  final String status;
  final String stage;
  final int position;
  final double progress;
  final int downloadedBytes;
  final int? totalBytes;
  final double? speedBps;
  final int? etaSec;
  final List<Map<String, dynamic>> warnings;
  final String? errorCode;
  final String? errorMessage;
  final int attempts;
  final String? mediaItemId;
  final String outputDir;
  final String filenameTemplate;
  final String duplicateBehavior;
  final String createdAt;
  final String? startedAt;
  final String? finishedAt;
  final String updatedAt;

  bool get isActive => const {
        'pending',
        'analyzing',
        'downloading',
        'converting',
        'writing_metadata',
        'verifying',
      }.contains(status);

  bool get isTerminal =>
      const {'completed', 'failed', 'cancelled', 'interrupted'}.contains(status);

  bool get isRetryable =>
      const {'failed', 'cancelled', 'interrupted'}.contains(status);

  JobModel mergeProgressEvent(Map<String, dynamic> evt) {
    return JobModel(
      id: id,
      batchId: batchId,
      sourceType: sourceType,
      sourceUrl: sourceUrl,
      videoId: videoId,
      title: (evt['title'] as String?) ?? title,
      status: (evt['status'] as String?) ?? status,
      stage: (evt['stage'] as String?) ?? stage,
      position: position,
      progress: (evt['progress'] as num?)?.toDouble() ?? progress,
      downloadedBytes: (evt['downloaded_bytes'] as num?)?.toInt() ?? downloadedBytes,
      totalBytes: evt.containsKey('total_bytes')
          ? (evt['total_bytes'] as num?)?.toInt()
          : totalBytes,
      speedBps: (evt['speed_bps'] as num?)?.toDouble() ?? speedBps,
      etaSec: (evt['eta_sec'] as num?)?.toInt() ?? etaSec,
      warnings: warnings,
      errorCode: evt.containsKey('error_code')
          ? (evt['error_code'] as String?)
          : errorCode,
      errorMessage: evt.containsKey('error_message')
          ? (evt['error_message'] as String?)
          : errorMessage,
      attempts: attempts,
      mediaItemId: (evt['media_item_id'] as String?) ?? mediaItemId,
      outputDir: outputDir,
      filenameTemplate: filenameTemplate,
      duplicateBehavior: duplicateBehavior,
      createdAt: createdAt,
      startedAt: startedAt,
      finishedAt: finishedAt,
      updatedAt: updatedAt,
    );
  }

  factory JobModel.fromJson(Map<String, dynamic> json) {
    return JobModel(
      id: json['id'] as String? ?? '',
      batchId: json['batch_id'] as String?,
      sourceType: json['source_type'] as String? ?? '',
      sourceUrl: json['source_url'] as String?,
      videoId: json['video_id'] as String?,
      title: json['title'] as String?,
      status: json['status'] as String? ?? 'pending',
      stage: json['stage'] as String? ?? 'pending',
      position: (json['position'] as num?)?.toInt() ?? 0,
      progress: (json['progress'] as num?)?.toDouble() ?? 0.0,
      downloadedBytes: (json['downloaded_bytes'] as num?)?.toInt() ?? 0,
      totalBytes: (json['total_bytes'] as num?)?.toInt(),
      speedBps: (json['speed_bps'] as num?)?.toDouble(),
      etaSec: (json['eta_sec'] as num?)?.toInt(),
      warnings: (json['warnings'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList(),
      errorCode: json['error_code'] as String?,
      errorMessage: json['error_message'] as String?,
      attempts: (json['attempts'] as num?)?.toInt() ?? 0,
      mediaItemId: json['media_item_id'] as String?,
      outputDir: json['output_dir'] as String? ?? '',
      filenameTemplate: json['filename_template'] as String? ?? 'artist_title',
      duplicateBehavior: json['duplicate_behavior'] as String? ?? 'rename',
      createdAt: json['created_at'] as String? ?? '',
      startedAt: json['started_at'] as String?,
      finishedAt: json['finished_at'] as String?,
      updatedAt: json['updated_at'] as String? ?? '',
    );
  }
}

class BatchJobResponseModel {
  const BatchJobResponseModel({
    required this.batchId,
    required this.queuedJobs,
    required this.skippedItems,
    required this.failedItems,
  });

  final String batchId;
  final List<JobModel> queuedJobs;
  final List<Map<String, dynamic>> skippedItems;
  final List<Map<String, dynamic>> failedItems;

  factory BatchJobResponseModel.fromJson(Map<String, dynamic> json) {
    return BatchJobResponseModel(
      batchId: json['batch_id'] as String? ?? '',
      queuedJobs: (json['queued_jobs'] as List<dynamic>? ?? [])
          .map((e) => JobModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      skippedItems: (json['skipped_items'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList(),
      failedItems: (json['failed_items'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList(),
    );
  }
}

class DownloadHistoryModel {
  const DownloadHistoryModel({
    required this.id,
    this.jobId,
    this.mediaItemId,
    this.videoId,
    required this.sourceType,
    this.sourceUrl,
    this.title,
    required this.status,
    required this.format,
    this.bitrateKbps,
    this.outputPath,
    this.errorCode,
    this.errorMessage,
    required this.createdAt,
  });

  final String id;
  final String? jobId;
  final String? mediaItemId;
  final String? videoId;
  final String sourceType;
  final String? sourceUrl;
  final String? title;
  final String status;
  final String format;
  final int? bitrateKbps;
  final String? outputPath;
  final String? errorCode;
  final String? errorMessage;
  final String createdAt;

  factory DownloadHistoryModel.fromJson(Map<String, dynamic> json) {
    return DownloadHistoryModel(
      id: json['id'] as String? ?? '',
      jobId: json['job_id'] as String?,
      mediaItemId: json['media_item_id'] as String?,
      videoId: json['video_id'] as String?,
      sourceType: json['source_type'] as String? ?? '',
      sourceUrl: json['source_url'] as String?,
      title: json['title'] as String?,
      status: json['status'] as String? ?? '',
      format: json['format'] as String? ?? '',
      bitrateKbps: (json['bitrate_kbps'] as num?)?.toInt(),
      outputPath: json['output_path'] as String?,
      errorCode: json['error_code'] as String?,
      errorMessage: json['error_message'] as String?,
      createdAt: json['created_at'] as String? ?? '',
    );
  }
}
