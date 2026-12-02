// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'Ant Audio Converter';

  @override
  String get brandName => 'Ant Studyo';

  @override
  String get brandTagline => 'Local Media Conversion Studio';

  @override
  String get navDashboard => 'Dashboard';

  @override
  String get navConverter => 'MP3 Converter';

  @override
  String get navBatch => 'Batch Converter';

  @override
  String get navPlaylists => 'Playlists';

  @override
  String get navLibrary => 'Music Library';

  @override
  String get navQueue => 'Process Queue';

  @override
  String get navUsb => 'USB Manager';

  @override
  String get navHistory => 'History';

  @override
  String get navSettings => 'Settings';

  @override
  String get navSystem => 'System Status';

  @override
  String get collapseSidebar => 'Collapse Sidebar';

  @override
  String get expandSidebar => 'Expand Sidebar';

  @override
  String get backendConnected => 'Backend Online';

  @override
  String get backendDisconnected => 'Disconnected';

  @override
  String get ffmpegReady => 'FFmpeg Ready';

  @override
  String get ffmpegMissing => 'FFmpeg Missing';

  @override
  String get statTotalConverted => 'Converted Files';

  @override
  String get statArchiveSize => 'Archive Size';

  @override
  String get statFreeDisk => 'Free Disk Space';

  @override
  String get statUsbDrives => 'USB Drives';

  @override
  String get urlLabel => 'Video or Playlist URL';

  @override
  String get urlHint => 'https://www.youtube.com/watch?v=... or youtu.be/...';

  @override
  String get paste => 'Paste';

  @override
  String get analyze => 'Analyze';

  @override
  String get analyzing => 'Analyzing...';

  @override
  String get pickLocalFile => 'Choose Local File';

  @override
  String get dropZoneTitle => 'Drag and drop video or audio files here';

  @override
  String get dropZoneSubtitle =>
      'Supports MP4, MKV, WEBM, MOV, WAV, FLAC, M4A, MP3 • Works offline for local files';

  @override
  String get outputFormat => 'Output Format';

  @override
  String get audioQuality => 'Audio Quality';

  @override
  String get outputFolder => 'Output Folder';

  @override
  String get changeFolder => 'Browse Folder';

  @override
  String get convertAndSave => 'Convert & Save';

  @override
  String get addToQueue => 'Add to Queue';

  @override
  String get activeJobs => 'Active Jobs';

  @override
  String get recentCompleted => 'Recently Completed';

  @override
  String get noActiveJobs => 'No active jobs right now.';

  @override
  String get noRecentCompleted => 'No completed conversions yet.';

  @override
  String get alreadyConverted => 'Already converted';

  @override
  String get estimatedSize => 'Estimated Size';

  @override
  String get approx => 'approx.';

  @override
  String get channelOrArtist => 'Channel / Artist';

  @override
  String get duration => 'Duration';

  @override
  String get videoId => 'Video ID';

  @override
  String get availableFormats => 'Available Audio Streams';

  @override
  String get carAudioMode => 'Car Audio Compatibility';

  @override
  String get carAudioSubtitle =>
      'MP3 CBR • 44.1 kHz • Stereo • ID3v2.3 + ID3v1';

  @override
  String get normalizeAudio => 'Audio Normalization (EBU R128)';

  @override
  String get removeSilence => 'Trim Leading/Trailing Silence';

  @override
  String get trimRange => 'Trim Time Range (sec)';

  @override
  String get trimStart => 'Start (sec)';

  @override
  String get trimEnd => 'End (sec)';

  @override
  String get sampleRate => 'Sample Rate';

  @override
  String get channels => 'Channels';

  @override
  String get auto => 'Auto';

  @override
  String get mono => 'Mono (1)';

  @override
  String get stereo => 'Stereo (2)';

  @override
  String get bitrateMode => 'Bitrate Mode';

  @override
  String get embedCover => 'Embed Album Cover';

  @override
  String get stripCover => 'Strip Album Cover';

  @override
  String get id3v1Tag => 'Include ID3v1 Tag';

  @override
  String get asciiFilenames => 'ASCII Filenames (Legacy Radios)';

  @override
  String get filenameTemplate => 'Filename Template';

  @override
  String get duplicateBehavior => 'On Duplicate File';

  @override
  String get dupRename => 'Rename ((2))';

  @override
  String get dupSkip => 'Skip';

  @override
  String get dupOverwrite => 'Overwrite';

  @override
  String get metadataSection => 'Metadata';

  @override
  String get metaTitle => 'Track Title';

  @override
  String get metaArtist => 'Artist';

  @override
  String get metaAlbum => 'Album';

  @override
  String get metaAlbumArtist => 'Album Artist';

  @override
  String get metaTrackNumber => 'Track #';

  @override
  String get metaYear => 'Release Year';

  @override
  String get metaGenre => 'Genre';

  @override
  String get batchUrlsLabel => 'Paste one URL per line';

  @override
  String get batchUrlsHint =>
      'https://www.youtube.com/watch?v=...\nhttps://youtu.be/...';

  @override
  String get analyzeAll => 'Analyze All';

  @override
  String get convertNow => 'Queue & Convert';

  @override
  String get clearAll => 'Clear All';

  @override
  String get createFolder => 'New Folder';

  @override
  String get folderName => 'Folder Name';

  @override
  String get selectAll => 'Select All';

  @override
  String get deselectAll => 'Deselect All';

  @override
  String get skipConverted => 'Skip already converted tracks';

  @override
  String get queueSelected => 'Queue Selected';

  @override
  String get exportZip => 'Export Selected as ZIP';

  @override
  String get batchReportTitle => 'Batch Report';

  @override
  String queuedCount(int count) {
    return '$count queued';
  }

  @override
  String skippedCount(int count) {
    return '$count skipped';
  }

  @override
  String failedCount(int count) {
    return '$count failed';
  }

  @override
  String get queueEmptyTitle => 'Queue is empty';

  @override
  String get queueEmptySubtitle =>
      'Add a video URL or local audio/video file to start converting.';

  @override
  String get cancelJob => 'Cancel';

  @override
  String get retryJob => 'Retry';

  @override
  String get clearFinished => 'Clear Finished';

  @override
  String get moveUp => 'Move Up';

  @override
  String get moveDown => 'Move Down';

  @override
  String get statusPending => 'Pending';

  @override
  String get statusAnalyzing => 'Analyzing';

  @override
  String get statusDownloading => 'Downloading';

  @override
  String get statusConverting => 'Converting';

  @override
  String get statusWritingMetadata => 'Writing Metadata';

  @override
  String get statusVerifying => 'FFprobe Verifying';

  @override
  String get statusCompleted => 'Completed';

  @override
  String get statusFailed => 'Failed';

  @override
  String get statusCancelled => 'Cancelled';

  @override
  String get statusInterrupted => 'Interrupted';

  @override
  String get librarySearchHint => 'Search title, artist, or album...';

  @override
  String get filterArtist => 'Artist';

  @override
  String get filterAlbum => 'Album';

  @override
  String get filterFormat => 'Format';

  @override
  String get filterFavorites => 'Favorites Only';

  @override
  String get filterDuplicates => 'Duplicates';

  @override
  String get sortDate => 'Date';

  @override
  String get sortTitle => 'Title';

  @override
  String get sortArtist => 'Artist';

  @override
  String get sortSize => 'Size';

  @override
  String get sortBitrate => 'Quality';

  @override
  String get listView => 'List View';

  @override
  String get gridView => 'Grid View';

  @override
  String get playTrack => 'Play';

  @override
  String get editMetadata => 'Edit Metadata';

  @override
  String get renameFile => 'Rename File';

  @override
  String get openFolder => 'Open Folder';

  @override
  String get downloadFile => 'Download';

  @override
  String get sendToUsb => 'Transfer to USB';

  @override
  String get addToPlaylist => 'Add to Playlist';

  @override
  String get moveToTrash => 'Move to Trash';

  @override
  String get deletePermanent => 'Delete Permanently';

  @override
  String get removeRecordOnly => 'Remove Missing Record';

  @override
  String get fileMissingBadge => 'File Missing';

  @override
  String get duplicateBadge => 'Duplicate';

  @override
  String get confirmPermanentDeleteTitle => 'Confirm Permanent Deletion';

  @override
  String get confirmPermanentDeleteBody =>
      'This will permanently delete the audio file from disk and cannot be undone. Continue?';

  @override
  String get confirm => 'Confirm';

  @override
  String get cancel => 'Cancel';

  @override
  String get save => 'Save';

  @override
  String get close => 'Close';

  @override
  String get refresh => 'Refresh';

  @override
  String get libraryEmptyTitle => 'Your music library is empty';

  @override
  String get libraryEmptySubtitle =>
      'Converted tracks appear here with album art, metadata tags, and playback controls.';

  @override
  String get playlistsCreate => 'New Playlist';

  @override
  String get playlistName => 'Playlist Name';

  @override
  String get playlistDescription => 'Description (Optional)';

  @override
  String get exportM3u => 'Export M3U';

  @override
  String get usbDrivesTitle => 'Connected USB Drives';

  @override
  String get usbNoDrives => 'No removable USB drives detected.';

  @override
  String get usbTransferOptions => 'Transfer Options';

  @override
  String get usbFolderRoot => 'Copy to Root Directory';

  @override
  String get usbFolderArtist => 'Organize by Artist Folders';

  @override
  String get usbFolderAlbum => 'Organize by Artist / Album';

  @override
  String get usbFolderCustom => 'Create Custom Folder';

  @override
  String get usbCustomFolderName => 'Custom Folder Name';

  @override
  String get usbNumberTracks => 'Number Files in Selected Order (001 - ...)';

  @override
  String get usbCreateM3u => 'Create M3U Playlist on USB';

  @override
  String get usbVerifyChecksum => 'Verify SHA-256 Checksum After Copy';

  @override
  String get usbConfirmOverwrite =>
      'I confirm overwriting existing files on the USB drive';

  @override
  String get usbStartTransfer => 'Copy Selected Tracks to USB';

  @override
  String get usbHistoryTitle => 'USB Transfer History';

  @override
  String get historyEmpty => 'No conversion history entries yet.';

  @override
  String get settingsLanguage => 'Application Language';

  @override
  String get settingsTheme => 'Theme Mode';

  @override
  String get themeDark => 'Dark Mode';

  @override
  String get themeLight => 'Light Mode';

  @override
  String get themeSystem => 'System';

  @override
  String get settingsConcurrency => 'Concurrent Jobs';

  @override
  String get settingsWriteMetadata => 'Write Metadata Automatically';

  @override
  String get settingsNotify => 'Completion Notifications';

  @override
  String get settingsAutoCleanTemp => 'Auto-Clean Temporary Files';

  @override
  String get settingsParseArtist => 'Parse Artist & Title from Video Title';

  @override
  String get settingsRetentionDays => 'History Retention Days (0 = Forever)';

  @override
  String get settingsReset => 'Reset to Defaults';

  @override
  String get systemToolsTitle => 'Dependencies & Versions';

  @override
  String get systemResourcesTitle => 'System Resources';

  @override
  String get systemBackupTitle => 'Database Backup & Restore';

  @override
  String get createBackup => 'Create Backup';

  @override
  String get restoreBackup => 'Restore';

  @override
  String get checkUpdates => 'Check for Updates';

  @override
  String get updateTool => 'Update';

  @override
  String get rollbackTool => 'Rollback';

  @override
  String get playerNoTrack => 'No track selected';

  @override
  String get playerShuffle => 'Shuffle';

  @override
  String get playerRepeat => 'Repeat';

  @override
  String get errUrlInvalid => 'Invalid or malformed YouTube URL.';

  @override
  String get errUrlUnsupported => 'This URL format or host is not supported.';

  @override
  String get errUrlSsrf =>
      'Access to local network or IP addresses is blocked by security policy.';

  @override
  String get errAccessRestricted =>
      'This content is private or requires sign-in. Access controls are not bypassed.';

  @override
  String get errAgeRestricted =>
      'This content is age-restricted and requires authentication.';

  @override
  String get errMembersOnly => 'This content is restricted to channel members.';

  @override
  String get errGeoRestricted =>
      'This content is not available in your region.';

  @override
  String get errUnavailable => 'This video is unavailable or has been removed.';

  @override
  String get errLiveNotSupported =>
      'Live streams are not supported for conversion.';

  @override
  String get errNetwork => 'Network connection failed or timed out.';

  @override
  String get errDiskFull => 'Insufficient free space on target drive.';

  @override
  String get errFfmpegMissing =>
      'FFmpeg/FFprobe binary not found. Check System Status or setup.';

  @override
  String get errMediaCorrupt =>
      'Media file is corrupted or contains no valid audio stream.';

  @override
  String get errForbiddenDir =>
      'Writing to system or application source directories is forbidden.';

  @override
  String get errDirNotWritable =>
      'Selected directory is not writable or cannot be accessed.';

  @override
  String get errDirNotFound => 'Requested directory was not found on disk.';

  @override
  String get errInvalidOutputDir => 'Invalid output directory path.';

  @override
  String get errPlaylistRequiresBatch =>
      'Use the Batch Converter screen to queue playlists.';

  @override
  String get errFat32Limit => 'File exceeds the 4 GiB FAT32 filesystem limit.';

  @override
  String get errUsbDisconnected =>
      'USB drive was disconnected during transfer.';

  @override
  String get errGeneric => 'An unexpected error occurred.';

  @override
  String get navYoutube => 'YouTube Explorer';

  @override
  String get ytTitle => 'YouTube Research & Download';

  @override
  String get ytSubtitle =>
      'Discover videos with advanced filters and live word prediction; download in any audio or video format.';

  @override
  String get ytSearchHint =>
      'Search videos, artists, lectures, or paste YouTube URL...';

  @override
  String get ytSearchButton => 'Search';

  @override
  String get ytAdvancedSearch => 'Advanced Search';

  @override
  String get ytWordPrediction => 'Word Prediction';

  @override
  String get ytWordPredictionOn => 'Word Prediction On';

  @override
  String get ytWordPredictionOff => 'Word Prediction Off';

  @override
  String get ytSuggestHistory => 'History';

  @override
  String get ytSuggestLibrary => 'Library';

  @override
  String get ytSuggestYoutube => 'Suggestion';

  @override
  String get ytUrlDetected => 'Direct YouTube URL detected';

  @override
  String get ytOpenUrlStudio => 'Open in Advanced Download Studio';

  @override
  String get ytRecentSearches => 'Recent Searches';

  @override
  String get ytClearHistory => 'Clear History';

  @override
  String get ytResetFilters => 'Reset Filters';

  @override
  String get ytApplySearch => 'Search with Filters';

  @override
  String get ytFilterType => 'Content Type';

  @override
  String get ytTypeVideo => 'Video';

  @override
  String get ytTypePlaylist => 'Playlist';

  @override
  String get ytTypeAll => 'All';

  @override
  String get ytFilterSort => 'Sort By';

  @override
  String get ytSortRelevance => 'Relevance';

  @override
  String get ytSortDate => 'Newest';

  @override
  String get ytSortViews => 'Most Viewed';

  @override
  String get ytSortRating => 'Top Rated';

  @override
  String get ytFilterDuration => 'Duration';

  @override
  String get ytDurAny => 'Any';

  @override
  String get ytDurShort => 'Short (< 4m)';

  @override
  String get ytDurMedium => 'Medium (4-20m)';

  @override
  String get ytDurLong => 'Long (> 20m)';

  @override
  String get ytFilterDate => 'Upload Date';

  @override
  String get ytDateAny => 'Anytime';

  @override
  String get ytDateHour => 'Last Hour';

  @override
  String get ytDateToday => 'Today';

  @override
  String get ytDateWeek => 'This Week';

  @override
  String get ytDateMonth => 'This Month';

  @override
  String get ytDateYear => 'This Year';

  @override
  String get ytFilterLimit => 'Result Limit';

  @override
  String get ytFilterHd => 'HD Quality';

  @override
  String get ytFilterSubtitles => 'Subtitles / CC';

  @override
  String get ytFilterCreativeCommons => 'Creative Commons';

  @override
  String get ytExcludeLive => 'Hide Livestreams';

  @override
  String get ytEmptyTitle => 'Research YouTube right here';

  @override
  String get ytEmptySubtitle =>
      'Start typing for live word predictions, or expand Advanced Search for duration, date, sort, and license filters.';

  @override
  String get ytNoResultsTitle => 'No results found';

  @override
  String get ytNoResultsSubtitle =>
      'Try different keywords or reset active filters.';

  @override
  String get ytViewsLabel => 'views';

  @override
  String get ytAlreadyInLibrary => 'In Library';

  @override
  String get ytQuickDownload => 'Quick Download';

  @override
  String get ytAdvancedDownload => 'Advanced Download';

  @override
  String get ytOpenPlaylistBatch => 'Open in Batch Converter';

  @override
  String get ytSelectedCount => 'selected';

  @override
  String get ytBatchDownloadSelected => 'Download Selected';

  @override
  String get ytClearSelection => 'Clear Selection';

  @override
  String get ytQueuedSuccess => 'Added to download queue';

  @override
  String get dlStudioTitle => 'Advanced Download & Conversion Studio';

  @override
  String get dlModeAudio => 'Audio';

  @override
  String get dlModeVideo => 'Video';

  @override
  String get dlVideoQuality => 'Video Resolution';

  @override
  String get dlVideoCodec => 'Video Codec Preference';

  @override
  String get dlCodecAuto => 'Auto (Fast Remux)';

  @override
  String get dlCodecH264 => 'Universal H.264 (AVC)';

  @override
  String get dlCodecVp9 => 'High Efficiency (VP9)';

  @override
  String get dlIncludeAudio => 'Include Audio Track';

  @override
  String get dlVideoOnlyHint => 'Turn off to download video-only (muted clip).';

  @override
  String get dlSubtitles => 'Download Subtitles';

  @override
  String get dlEmbedSubtitles => 'Embed Subtitles into Video (MP4/MKV)';

  @override
  String get dlSaveThumbnail => 'Save Cover Art Separately (.jpg)';

  @override
  String get dlChaptersTitle => 'Chapters (Tap to Trim Segment)';

  @override
  String get dlFullVideo => 'Full Video';

  @override
  String get dlDetectedResolutions => 'Available Resolutions';

  @override
  String get dlVideoBadge => 'VIDEO';

  @override
  String get ytCompleteToInput => 'Fill into search box (predict next word)';

  @override
  String get ytTabCompleteHint => 'Tab to complete';

  @override
  String get ytSelectAll => 'Select All';

  @override
  String get ytLoadMore => 'Load More Results (36)';

  @override
  String get ytResultsCount => 'results';

  @override
  String get ytClientSortLabel => 'Display Order';

  @override
  String get ytOrderDefault => 'Default Order';

  @override
  String get ytOrderViews => 'Views (High to Low)';

  @override
  String get ytOrderDurationDesc => 'Duration (Long to Short)';

  @override
  String get ytOrderDurationAsc => 'Duration (Short to Long)';
}
