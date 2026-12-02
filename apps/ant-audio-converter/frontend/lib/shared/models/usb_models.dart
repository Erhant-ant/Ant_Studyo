class UsbDriveModel {
  const UsbDriveModel({
    required this.driveLetter,
    required this.label,
    required this.totalBytes,
    required this.usedBytes,
    required this.freeBytes,
    required this.filesystem,
    required this.accessible,
    required this.isFat32,
  });

  final String driveLetter;
  final String label;
  final int totalBytes;
  final int usedBytes;
  final int freeBytes;
  final String filesystem;
  final bool accessible;
  final bool isFat32;

  factory UsbDriveModel.fromJson(Map<String, dynamic> json) {
    return UsbDriveModel(
      driveLetter: json['drive_letter'] as String? ?? '',
      label: json['label'] as String? ?? '',
      totalBytes: (json['total_bytes'] as num?)?.toInt() ?? 0,
      usedBytes: (json['used_bytes'] as num?)?.toInt() ?? 0,
      freeBytes: (json['free_bytes'] as num?)?.toInt() ?? 0,
      filesystem: json['filesystem'] as String? ?? '',
      accessible: json['accessible'] as bool? ?? false,
      isFat32: json['is_fat32'] as bool? ?? false,
    );
  }
}

class UsbTransferResponseModel {
  const UsbTransferResponseModel({
    required this.transferId,
    required this.driveLetter,
    required this.totalFiles,
    required this.copiedCount,
    required this.skippedCount,
    required this.failedCount,
    required this.totalBytesCopied,
    this.m3uPath,
    required this.results,
  });

  final String transferId;
  final String driveLetter;
  final int totalFiles;
  final int copiedCount;
  final int skippedCount;
  final int failedCount;
  final int totalBytesCopied;
  final String? m3uPath;
  final List<Map<String, dynamic>> results;

  factory UsbTransferResponseModel.fromJson(Map<String, dynamic> json) {
    return UsbTransferResponseModel(
      transferId: json['transfer_id'] as String? ?? '',
      driveLetter: json['drive_letter'] as String? ?? '',
      totalFiles: (json['total_files'] as num?)?.toInt() ?? 0,
      copiedCount: (json['copied_count'] as num?)?.toInt() ?? 0,
      skippedCount: (json['skipped_count'] as num?)?.toInt() ?? 0,
      failedCount: (json['failed_items'] as num?)?.toInt() ??
          (json['failed_count'] as num?)?.toInt() ??
          0,
      totalBytesCopied: (json['total_bytes_copied'] as num?)?.toInt() ?? 0,
      m3uPath: json['m3u_path'] as String?,
      results: (json['results'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList(),
    );
  }
}

class UsbTransferHistoryModel {
  const UsbTransferHistoryModel({
    required this.id,
    required this.transferId,
    this.mediaItemId,
    required this.driveLetter,
    this.driveLabel,
    required this.targetPath,
    required this.fileSizeBytes,
    this.checksum,
    required this.verified,
    required this.status,
    this.errorMessage,
    required this.createdAt,
  });

  final String id;
  final String transferId;
  final String? mediaItemId;
  final String driveLetter;
  final String? driveLabel;
  final String targetPath;
  final int fileSizeBytes;
  final String? checksum;
  final bool verified;
  final String status;
  final String? errorMessage;
  final String createdAt;

  factory UsbTransferHistoryModel.fromJson(Map<String, dynamic> json) {
    return UsbTransferHistoryModel(
      id: json['id'] as String? ?? '',
      transferId: json['transfer_id'] as String? ?? '',
      mediaItemId: json['media_item_id'] as String?,
      driveLetter: json['drive_letter'] as String? ?? '',
      driveLabel: json['drive_label'] as String?,
      targetPath: json['target_path'] as String? ?? '',
      fileSizeBytes: (json['file_size_bytes'] as num?)?.toInt() ?? 0,
      checksum: json['checksum'] as String?,
      verified: json['verified'] as bool? ?? false,
      status: json['status'] as String? ?? '',
      errorMessage: json['error_message'] as String?,
      createdAt: json['created_at'] as String? ?? '',
    );
  }
}

class ConversionProfileModel {
  const ConversionProfileModel({
    required this.id,
    required this.name,
    required this.description,
    required this.format,
    required this.bitrateMode,
    this.bitrateKbps,
    this.vbrQuality,
    this.sampleRate,
    this.channels,
    required this.normalize,
    required this.carMode,
    required this.id3v1,
    required this.embedCover,
    required this.asciiFilenames,
    required this.isBuiltin,
  });

  final String id;
  final String name;
  final String description;
  final String format;
  final String bitrateMode;
  final int? bitrateKbps;
  final int? vbrQuality;
  final int? sampleRate;
  final int? channels;
  final bool normalize;
  final bool carMode;
  final bool id3v1;
  final bool embedCover;
  final bool asciiFilenames;
  final bool isBuiltin;

  factory ConversionProfileModel.fromJson(Map<String, dynamic> json) {
    return ConversionProfileModel(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String? ?? '',
      format: json['format'] as String? ?? 'mp3',
      bitrateMode: json['bitrate_mode'] as String? ?? 'cbr',
      bitrateKbps: (json['bitrate_kbps'] as num?)?.toInt(),
      vbrQuality: (json['vbr_quality'] as num?)?.toInt(),
      sampleRate: (json['sample_rate'] as num?)?.toInt(),
      channels: (json['channels'] as num?)?.toInt(),
      normalize: json['normalize'] as bool? ?? false,
      carMode: json['car_mode'] as bool? ?? false,
      id3v1: json['id3v1'] as bool? ?? false,
      embedCover: json['embed_cover'] as bool? ?? true,
      asciiFilenames: json['ascii_filenames'] as bool? ?? false,
      isBuiltin: json['is_builtin'] as bool? ?? true,
    );
  }
}
