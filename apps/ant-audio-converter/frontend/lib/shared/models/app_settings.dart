class AppSettingsModel {
  const AppSettingsModel({
    required this.language,
    required this.theme,
    required this.defaultFormat,
    required this.defaultBitrate,
    required this.defaultOutputDir,
    required this.allowedOutputDirs,
    required this.concurrency,
    required this.filenameTemplate,
    required this.embedCover,
    required this.writeMetadata,
    required this.normalize,
    required this.carMode,
    required this.notifyOnComplete,
    required this.autoCleanTemp,
    required this.duplicateBehavior,
    required this.historyRetentionDays,
    required this.parseArtistFromTitle,
    required this.asciiFilenames,
  });

  final String language;
  final String theme;
  final String defaultFormat;
  final Object defaultBitrate; // int or 'vbr'
  final String defaultOutputDir;
  final List<String> allowedOutputDirs;
  final int concurrency;
  final String filenameTemplate;
  final bool embedCover;
  final bool writeMetadata;
  final bool normalize;
  final bool carMode;
  final bool notifyOnComplete;
  final bool autoCleanTemp;
  final String duplicateBehavior;
  final int historyRetentionDays;
  final bool parseArtistFromTitle;
  final bool asciiFilenames;

  factory AppSettingsModel.fromJson(Map<String, dynamic> json) {
    return AppSettingsModel(
      language: json['language'] as String? ?? 'tr',
      theme: json['theme'] as String? ?? 'dark',
      defaultFormat: json['default_format'] as String? ?? 'mp3',
      defaultBitrate: json['default_bitrate'] ?? 192,
      defaultOutputDir: json['default_output_dir'] as String? ?? '',
      allowedOutputDirs: (json['allowed_output_dirs'] as List<dynamic>? ?? [])
          .map((e) => e.toString())
          .toList(),
      concurrency: (json['concurrency'] as num?)?.toInt() ?? 2,
      filenameTemplate: json['filename_template'] as String? ?? 'artist_title',
      embedCover: json['embed_cover'] as bool? ?? true,
      writeMetadata: json['write_metadata'] as bool? ?? true,
      normalize: json['normalize'] as bool? ?? false,
      carMode: json['car_mode'] as bool? ?? false,
      notifyOnComplete: json['notify_on_complete'] as bool? ?? true,
      autoCleanTemp: json['auto_clean_temp'] as bool? ?? true,
      duplicateBehavior: json['duplicate_behavior'] as String? ?? 'rename',
      historyRetentionDays: (json['history_retention_days'] as num?)?.toInt() ?? 90,
      parseArtistFromTitle: json['parse_artist_from_title'] as bool? ?? true,
      asciiFilenames: json['ascii_filenames'] as bool? ?? false,
    );
  }
}
