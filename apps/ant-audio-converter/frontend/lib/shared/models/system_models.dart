class ToolStatusModel {
  const ToolStatusModel({
    required this.name,
    required this.found,
    this.version,
    this.path,
  });

  final String name;
  final bool found;
  final String? version;
  final String? path;

  factory ToolStatusModel.fromJson(Map<String, dynamic> json) {
    return ToolStatusModel(
      name: json['name'] as String? ?? '',
      found: json['found'] as bool? ?? false,
      version: json['version'] as String?,
      path: json['path'] as String?,
    );
  }
}

class SystemStatusModel {
  const SystemStatusModel({
    required this.appName,
    required this.appVersion,
    required this.pythonVersion,
    required this.platform,
    required this.tools,
    required this.cpuPercent,
    required this.memoryPercent,
    required this.memoryAvailableMb,
    required this.outputDir,
    required this.outputDiskFreeBytes,
    required this.outputDiskTotalBytes,
    required this.dbSizeBytes,
    required this.schemaVersion,
  });

  final String appName;
  final String appVersion;
  final String pythonVersion;
  final String platform;
  final Map<String, ToolStatusModel> tools;
  final double cpuPercent;
  final double memoryPercent;
  final int memoryAvailableMb;
  final String outputDir;
  final int outputDiskFreeBytes;
  final int outputDiskTotalBytes;
  final int dbSizeBytes;
  final int schemaVersion;

  bool get ffmpegReady =>
      (tools['ffmpeg']?.found ?? false) && (tools['ffprobe']?.found ?? false);

  factory SystemStatusModel.fromJson(Map<String, dynamic> json) {
    final rawTools = json['tools'] as Map<String, dynamic>? ?? {};
    final parsedTools = <String, ToolStatusModel>{};
    for (final entry in rawTools.entries) {
      if (entry.value is Map<String, dynamic>) {
        parsedTools[entry.key] =
            ToolStatusModel.fromJson(entry.value as Map<String, dynamic>);
      }
    }
    return SystemStatusModel(
      appName: json['app_name'] as String? ?? 'Ant Audio Converter',
      appVersion: json['app_version'] as String? ?? '1.1.0',
      pythonVersion: json['python_version'] as String? ?? '',
      platform: json['platform'] as String? ?? '',
      tools: parsedTools,
      cpuPercent: (json['cpu_percent'] as num?)?.toDouble() ?? 0.0,
      memoryPercent: (json['memory_percent'] as num?)?.toDouble() ?? 0.0,
      memoryAvailableMb: (json['memory_available_mb'] as num?)?.toInt() ?? 0,
      outputDir: json['output_dir'] as String? ?? '',
      outputDiskFreeBytes: (json['output_disk_free_bytes'] as num?)?.toInt() ?? 0,
      outputDiskTotalBytes: (json['output_disk_total_bytes'] as num?)?.toInt() ?? 0,
      dbSizeBytes: (json['db_size_bytes'] as num?)?.toInt() ?? 0,
      schemaVersion: (json['schema_version'] as num?)?.toInt() ?? 0,
    );
  }
}

class StatsModel {
  const StatsModel({
    required this.completedMediaCount,
    required this.totalArchiveSizeBytes,
    required this.outputDiskFreeBytes,
    required this.activeJobsCount,
    required this.pendingJobsCount,
  });

  final int completedMediaCount;
  final int totalArchiveSizeBytes;
  final int outputDiskFreeBytes;
  final int activeJobsCount;
  final int pendingJobsCount;

  factory StatsModel.fromJson(Map<String, dynamic> json) {
    return StatsModel(
      completedMediaCount: (json['completed_media_count'] as num?)?.toInt() ?? 0,
      totalArchiveSizeBytes:
          (json['total_archive_size_bytes'] as num?)?.toInt() ?? 0,
      outputDiskFreeBytes:
          (json['output_disk_free_bytes'] as num?)?.toInt() ?? 0,
      activeJobsCount: (json['active_jobs_count'] as num?)?.toInt() ?? 0,
      pendingJobsCount: (json['pending_jobs_count'] as num?)?.toInt() ?? 0,
    );
  }
}

class BackupInfoModel {
  const BackupInfoModel({
    required this.name,
    required this.sizeBytes,
    required this.createdAt,
  });

  final String name;
  final int sizeBytes;
  final String createdAt;

  factory BackupInfoModel.fromJson(Map<String, dynamic> json) {
    return BackupInfoModel(
      name: json['name'] as String? ?? '',
      sizeBytes: (json['size_bytes'] as num?)?.toInt() ?? 0,
      createdAt: json['created_at'] as String? ?? '',
    );
  }
}

class DependencyUpdateInfoModel {
  const DependencyUpdateInfoModel({
    required this.name,
    this.installedVersion,
    this.latestVersion,
    required this.updateAvailable,
    required this.rollbackAvailable,
    this.error,
  });

  final String name;
  final String? installedVersion;
  final String? latestVersion;
  final bool updateAvailable;
  final bool rollbackAvailable;
  final String? error;

  factory DependencyUpdateInfoModel.fromJson(Map<String, dynamic> json) {
    return DependencyUpdateInfoModel(
      name: json['name'] as String? ?? '',
      installedVersion: json['installed_version'] as String?,
      latestVersion: json['latest_version'] as String?,
      updateAvailable: json['update_available'] as bool? ?? false,
      rollbackAvailable: json['rollback_available'] as bool? ?? false,
      error: json['error'] as String?,
    );
  }
}

class UpdatesCheckModel {
  const UpdatesCheckModel({required this.ytDlp, required this.ffmpeg});

  final DependencyUpdateInfoModel ytDlp;
  final DependencyUpdateInfoModel ffmpeg;

  factory UpdatesCheckModel.fromJson(Map<String, dynamic> json) {
    return UpdatesCheckModel(
      ytDlp: DependencyUpdateInfoModel.fromJson(
          json['yt_dlp'] as Map<String, dynamic>? ?? {}),
      ffmpeg: DependencyUpdateInfoModel.fromJson(
          json['ffmpeg'] as Map<String, dynamic>? ?? {}),
    );
  }
}

class FsRootModel {
  const FsRootModel({required this.label, required this.path, required this.kind});

  final String label;
  final String path;
  final String kind;

  factory FsRootModel.fromJson(Map<String, dynamic> json) {
    return FsRootModel(
      label: json['label'] as String? ?? '',
      path: json['path'] as String? ?? '',
      kind: json['kind'] as String? ?? '',
    );
  }
}

class FsEntryModel {
  const FsEntryModel({required this.name, required this.path});
  final String name;
  final String path;

  factory FsEntryModel.fromJson(Map<String, dynamic> json) {
    return FsEntryModel(
      name: json['name'] as String? ?? '',
      path: json['path'] as String? ?? '',
    );
  }
}

class FsBrowseModel {
  const FsBrowseModel({
    required this.currentPath,
    this.parentPath,
    required this.directories,
  });

  final String currentPath;
  final String? parentPath;
  final List<FsEntryModel> directories;

  factory FsBrowseModel.fromJson(Map<String, dynamic> json) {
    return FsBrowseModel(
      currentPath: json['current_path'] as String? ?? '',
      parentPath: json['parent_path'] as String?,
      directories: (json['directories'] as List<dynamic>? ?? [])
          .map((e) => FsEntryModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}
