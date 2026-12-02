import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../../shared/models/app_settings.dart';
import '../../shared/models/job_models.dart';
import '../../shared/models/library_models.dart';
import '../../shared/models/media_models.dart';
import '../../shared/models/search_models.dart';
import '../../shared/models/system_models.dart';
import '../../shared/models/usb_models.dart';
import '../config/app_config.dart';
import '../utils/error_mapper.dart';

class ApiClient {
  ApiClient({String? baseUrl})
      : _baseUrl = (baseUrl ?? AppConfig.baseUrl).replaceAll(RegExp(r'/+$'), ''),
        _dio = Dio(
          BaseOptions(
            baseUrl: (baseUrl ?? AppConfig.baseUrl).replaceAll(RegExp(r'/+$'), ''),
            connectTimeout: const Duration(seconds: 15),
            receiveTimeout: const Duration(minutes: 10),
            sendTimeout: const Duration(minutes: 30),
          ),
        ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          if (options.path != '/api/v1/health' &&
              options.path != '/api/v1/session') {
            final token = await ensureSessionToken();
            options.headers['X-AAC-Token'] = token;
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          if (err.response?.statusCode == 401 &&
              err.requestOptions.extra['retried_auth'] != true &&
              err.requestOptions.path != '/api/v1/session') {
            _sessionToken = null;
            try {
              final token = await ensureSessionToken();
              final retryOpts = err.requestOptions;
              retryOpts.extra['retried_auth'] = true;
              retryOpts.headers['X-AAC-Token'] = token;
              final resp = await _dio.fetch<dynamic>(retryOpts);
              handler.resolve(resp);
              return;
            } catch (_) {
              // Fall through to normal error handling
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  final String _baseUrl;
  final Dio _dio;
  String? _sessionToken;
  Completer<String>? _tokenCompleter;

  String get baseUrl => _baseUrl;
  String? get currentToken => _sessionToken;

  Future<String> ensureSessionToken() async {
    if (_sessionToken != null && _sessionToken!.isNotEmpty) {
      return _sessionToken!;
    }
    if (_tokenCompleter != null) {
      return _tokenCompleter!.future;
    }
    _tokenCompleter = Completer<String>();
    try {
      final resp = await _dio.get<Map<String, dynamic>>('/api/v1/session');
      final token = (resp.data?['token'] as String?) ?? '';
      if (token.isEmpty) {
        throw ApiException(code: 'UNAUTHORIZED', message: 'Empty session token');
      }
      _sessionToken = token;
      _tokenCompleter!.complete(token);
      return token;
    } on DioException catch (e) {
      final apiErr = ApiException.fromDio(e);
      _tokenCompleter!.completeError(apiErr);
      rethrow;
    } catch (e) {
      _tokenCompleter!.completeError(e);
      rethrow;
    } finally {
      _tokenCompleter = null;
    }
  }

  Future<T> _guard<T>(Future<T> Function() fn) async {
    try {
      return await fn();
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  // Health & System
  Future<bool> checkHealth() async {
    try {
      final resp = await _dio.get<Map<String, dynamic>>('/api/v1/health');
      return resp.data?['status'] == 'ok';
    } catch (_) {
      return false;
    }
  }

  Future<SystemStatusModel> getSystemStatus() => _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>('/api/v1/system/status');
        return SystemStatusModel.fromJson(r.data!);
      });

  Future<StatsModel> getStats() => _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>('/api/v1/stats');
        return StatsModel.fromJson(r.data!);
      });

  Future<List<BackupInfoModel>> listBackups() => _guard(() async {
        final r = await _dio.get<List<dynamic>>('/api/v1/system/backups');
        return (r.data ?? [])
            .map((e) => BackupInfoModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  Future<BackupInfoModel> createBackup() => _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>('/api/v1/system/backup');
        return BackupInfoModel.fromJson(r.data!);
      });

  Future<void> restoreBackup(String name) => _guard(() async {
        await _dio.post<Map<String, dynamic>>(
          '/api/v1/system/restore',
          data: {'name': name},
        );
      });

  Future<UpdatesCheckModel> checkUpdates() => _guard(() async {
        final r =
            await _dio.get<Map<String, dynamic>>('/api/v1/system/updates/check');
        return UpdatesCheckModel.fromJson(r.data!);
      });

  Future<String> applyUpdate(String target) => _guard(() async {
        final r = await _dio
            .post<Map<String, dynamic>>('/api/v1/system/updates/apply/$target');
        return (r.data?['message'] as String?) ?? 'Updated';
      });

  Future<String> rollbackUpdate(String target) => _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
            '/api/v1/system/updates/rollback/$target');
        return (r.data?['message'] as String?) ?? 'Rolled back';
      });

  // Settings & Profiles
  Future<AppSettingsModel> getSettings() => _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>('/api/v1/settings');
        return AppSettingsModel.fromJson(r.data!);
      });

  Future<AppSettingsModel> updateSettings(Map<String, dynamic> patch) =>
      _guard(() async {
        final r = await _dio.patch<Map<String, dynamic>>(
          '/api/v1/settings',
          data: patch,
        );
        return AppSettingsModel.fromJson(r.data!);
      });

  Future<AppSettingsModel> resetSettings() => _guard(() async {
        final r =
            await _dio.post<Map<String, dynamic>>('/api/v1/settings/reset');
        return AppSettingsModel.fromJson(r.data!);
      });

  Future<List<ConversionProfileModel>> getProfiles() => _guard(() async {
        final r = await _dio.get<List<dynamic>>('/api/v1/profiles');
        return (r.data ?? [])
            .map((e) => ConversionProfileModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  // Filesystem Browser
  Future<List<FsRootModel>> getFsRoots() => _guard(() async {
        final r = await _dio.get<List<dynamic>>('/api/v1/fs/roots');
        return (r.data ?? [])
            .map((e) => FsRootModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  Future<FsBrowseModel> browseDirectory([String? path]) => _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>(
          '/api/v1/fs/browse',
          queryParameters: path != null ? {'path': path} : null,
        );
        return FsBrowseModel.fromJson(r.data!);
      });

  Future<FsBrowseModel> createDirectory(String parentPath, String name) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/fs/mkdir',
          data: {'parent_path': parentPath, 'name': name},
        );
        return FsBrowseModel.fromJson(r.data!);
      });

  Future<List<String>> addAllowedDir(String path) => _guard(() async {
        final r = await _dio.post<List<dynamic>>(
          '/api/v1/fs/allowed-dirs',
          data: {'path': path},
        );
        return (r.data ?? []).map((e) => e.toString()).toList();
      });

  // Media Analyze, Upload, Estimate, Thumbnails
  Future<AnalyzeResponseModel> analyzeUrl(String url) => _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/media/analyze',
          data: {'url': url},
        );
        return AnalyzeResponseModel.fromJson(r.data!);
      });

  Future<List<BatchAnalyzeItemModel>> analyzeBatch(List<String> urls) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/media/analyze-batch',
          data: {'urls': urls},
        );
        final items = r.data?['items'] as List<dynamic>? ?? [];
        return items
            .map((e) => BatchAnalyzeItemModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  Future<UploadResponseModel> uploadMediaStream({
    required String filename,
    required Stream<List<int>> stream,
    required int length,
    void Function(int sent, int total)? onProgress,
  }) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/media/upload',
          data: stream,
          options: Options(
            headers: {
              Headers.contentTypeHeader: 'application/octet-stream',
              Headers.contentLengthHeader: length,
              'X-Filename': Uri.encodeComponent(filename),
            },
          ),
          onSendProgress: onProgress,
        );
        return UploadResponseModel.fromJson(r.data!);
      });

  Future<LocalProbeResponseModel> probeLocalFile(String path) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/media/local',
          data: {'path': path},
        );
        return LocalProbeResponseModel.fromJson(r.data!);
      });

  Future<EstimateResponseModel> estimateSize({
    required double durationSec,
    int? sourceBitrateKbps,
    required ConversionOptionsModel options,
  }) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/media/estimate',
          data: {
            'duration_sec': durationSec,
            'source_bitrate_kbps': sourceBitrateKbps,
            'options': options.toJson(),
          },
        );
        return EstimateResponseModel.fromJson(r.data!);
      });

  Future<Uint8List?> fetchProtectedBytes(String relativeOrFullUrl) async {
    try {
      final resp = await _dio.get<List<int>>(
        relativeOrFullUrl,
        options: Options(responseType: ResponseType.bytes),
      );
      if (resp.data == null) return null;
      return Uint8List.fromList(resp.data!);
    } catch (_) {
      return null;
    }
  }

  // Jobs & Queue
  Future<JobModel> createJob({
    required Map<String, dynamic> source,
    required ConversionOptionsModel options,
    Map<String, dynamic>? metadata,
    String? outputDir,
    String? filenameTemplate,
    String? duplicateBehavior,
  }) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/jobs',
          data: {
            'source': source,
            'options': options.toJson(),
            'metadata': ?metadata,
            if (outputDir != null && outputDir.isNotEmpty) 'output_dir': outputDir,
            'filename_template': ?filenameTemplate,
            'duplicate_behavior': ?duplicateBehavior,
          },
        );
        return JobModel.fromJson(r.data!);
      });

  Future<BatchJobResponseModel> createBatchJobs({
    required List<Map<String, dynamic>> items,
    required ConversionOptionsModel options,
    String? outputDir,
    String? filenameTemplate,
    String? duplicateBehavior,
    bool skipAlreadyConverted = true,
  }) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/jobs/batch',
          data: {
            'items': items,
            'options': options.toJson(),
            if (outputDir != null && outputDir.isNotEmpty) 'output_dir': outputDir,
            'filename_template': ?filenameTemplate,
            'duplicate_behavior': ?duplicateBehavior,
            'skip_already_converted': skipAlreadyConverted,
          },
        );
        return BatchJobResponseModel.fromJson(r.data!);
      });

  Future<(List<JobModel>, int)> listJobs({
    String? status,
    int page = 1,
    int pageSize = 100,
  }) =>
      _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>(
          '/api/v1/jobs',
          queryParameters: {
            'status': ?status,
            'page': page,
            'page_size': pageSize,
          },
        );
        final items = (r.data?['items'] as List<dynamic>? ?? [])
            .map((e) => JobModel.fromJson(e as Map<String, dynamic>))
            .toList();
        final total = (r.data?['total'] as num?)?.toInt() ?? items.length;
        return (items, total);
      });

  Future<JobModel> cancelJob(String jobId) => _guard(() async {
        final r =
            await _dio.post<Map<String, dynamic>>('/api/v1/jobs/$jobId/cancel');
        return JobModel.fromJson(r.data!);
      });

  Future<JobModel> retryJob(String jobId) => _guard(() async {
        final r =
            await _dio.post<Map<String, dynamic>>('/api/v1/jobs/$jobId/retry');
        return JobModel.fromJson(r.data!);
      });

  Future<List<JobModel>> reorderPendingJobs(List<String> jobIds) =>
      _guard(() async {
        final r = await _dio.post<List<dynamic>>(
          '/api/v1/jobs/reorder',
          data: {'job_ids': jobIds},
        );
        return (r.data ?? [])
            .map((e) => JobModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  Future<int> clearFinishedJobs() => _guard(() async {
        final r = await _dio
            .post<Map<String, dynamic>>('/api/v1/jobs/clear-finished');
        return (r.data?['cleared'] as num?)?.toInt() ?? 0;
      });

  Future<Uint8List> exportZipBytes(List<String> mediaIds) => _guard(() async {
        final r = await _dio.post<List<int>>(
          '/api/v1/jobs/export-zip',
          data: {'media_ids': mediaIds},
          options: Options(responseType: ResponseType.bytes),
        );
        return Uint8List.fromList(r.data ?? const []);
      });

  // Library & Playlists
  Future<(List<MediaItemModel>, int)> listLibrary({
    String? q,
    String? artist,
    String? album,
    String? format,
    int? minBitrate,
    bool? favorite,
    bool duplicatesOnly = false,
    String sortBy = 'created_at',
    String sortDir = 'desc',
    int page = 1,
    int pageSize = 50,
  }) =>
      _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>(
          '/api/v1/library',
          queryParameters: {
            if (q != null && q.isNotEmpty) 'q': q,
            if (artist != null && artist.isNotEmpty) 'artist': artist,
            if (album != null && album.isNotEmpty) 'album': album,
            if (format != null && format.isNotEmpty) 'format': format,
            'min_bitrate': ?minBitrate,
            'favorite': ?favorite,
            if (duplicatesOnly) 'duplicates_only': true,
            'sort_by': sortBy,
            'sort_dir': sortDir,
            'page': page,
            'page_size': pageSize,
          },
        );
        final items = (r.data?['items'] as List<dynamic>? ?? [])
            .map((e) => MediaItemModel.fromJson(e as Map<String, dynamic>))
            .toList();
        final total = (r.data?['total'] as num?)?.toInt() ?? items.length;
        return (items, total);
      });

  Future<LibraryFacetsModel> getLibraryFacets() => _guard(() async {
        final r =
            await _dio.get<Map<String, dynamic>>('/api/v1/library/facets');
        return LibraryFacetsModel.fromJson(r.data!);
      });

  Future<MediaItemModel> updateMediaMetadata(
    String mediaId,
    Map<String, dynamic> patch,
  ) =>
      _guard(() async {
        final r = await _dio.patch<Map<String, dynamic>>(
          '/api/v1/library/$mediaId/metadata',
          data: patch,
        );
        return MediaItemModel.fromJson(r.data!);
      });

  Future<List<MediaItemModel>> updateBatchMetadata(
    Map<String, dynamic> patch,
  ) =>
      _guard(() async {
        final r = await _dio.post<List<dynamic>>(
          '/api/v1/library/batch-metadata',
          data: patch,
        );
        return (r.data ?? [])
            .map((e) => MediaItemModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  Future<MediaItemModel> renameMedia(String mediaId, String newName) =>
      _guard(() async {
        final r = await _dio.patch<Map<String, dynamic>>(
          '/api/v1/library/$mediaId/rename',
          data: {'new_name': newName},
        );
        return MediaItemModel.fromJson(r.data!);
      });

  Future<void> openMediaFolder(String mediaId) => _guard(() async {
        await _dio.post<Map<String, dynamic>>(
            '/api/v1/library/$mediaId/open-folder');
      });

  Future<void> deleteMedia(
    String mediaId, {
    String mode = 'trash',
    bool confirm = false,
  }) =>
      _guard(() async {
        await _dio.delete<Map<String, dynamic>>(
          '/api/v1/library/$mediaId',
          queryParameters: {'mode': mode, 'confirm': confirm},
        );
      });

  Future<List<PlaylistModel>> listPlaylists() => _guard(() async {
        final r = await _dio.get<List<dynamic>>('/api/v1/playlists');
        return (r.data ?? [])
            .map((e) => PlaylistModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  Future<PlaylistModel> createPlaylist({
    required String name,
    String? description,
  }) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/playlists',
          data: {
            'name': name,
            if (description != null && description.isNotEmpty)
              'description': description,
          },
        );
        return PlaylistModel.fromJson(r.data!);
      });

  Future<PlaylistModel> getPlaylistDetail(String playlistId) =>
      _guard(() async {
        final r =
            await _dio.get<Map<String, dynamic>>('/api/v1/playlists/$playlistId');
        return PlaylistModel.fromJson(r.data!);
      });

  Future<void> deletePlaylist(String playlistId) => _guard(() async {
        await _dio.delete<Map<String, dynamic>>('/api/v1/playlists/$playlistId');
      });

  Future<int> addItemsToPlaylist(String playlistId, List<String> mediaIds) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/playlists/$playlistId/items',
          data: {'media_ids': mediaIds},
        );
        return (r.data?['added'] as num?)?.toInt() ?? 0;
      });

  Future<void> removeItemFromPlaylist(String playlistId, String mediaId) =>
      _guard(() async {
        await _dio.delete<Map<String, dynamic>>(
          '/api/v1/playlists/$playlistId/items/$mediaId',
        );
      });

  Future<PlaylistModel> reorderPlaylistItems(
    String playlistId,
    List<String> mediaIds,
  ) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/playlists/$playlistId/reorder',
          data: {'media_ids': mediaIds},
        );
        return PlaylistModel.fromJson(r.data!);
      });

  // USB Manager & History
  Future<List<UsbDriveModel>> listUsbDrives() => _guard(() async {
        final r = await _dio.get<List<dynamic>>('/api/v1/usb/drives');
        return (r.data ?? [])
            .map((e) => UsbDriveModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });

  Future<UsbTransferResponseModel> transferToUsb(
    Map<String, dynamic> payload,
  ) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/usb/transfer',
          data: payload,
        );
        return UsbTransferResponseModel.fromJson(r.data!);
      });

  Future<(List<UsbTransferHistoryModel>, int)> listUsbTransfers({
    int page = 1,
    int pageSize = 50,
  }) =>
      _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>(
          '/api/v1/usb/transfers',
          queryParameters: {'page': page, 'page_size': pageSize},
        );
        final items = (r.data?['items'] as List<dynamic>? ?? [])
            .map((e) =>
                UsbTransferHistoryModel.fromJson(e as Map<String, dynamic>))
            .toList();
        final total = (r.data?['total'] as num?)?.toInt() ?? items.length;
        return (items, total);
      });

  Future<(List<DownloadHistoryModel>, int)> listHistory({
    String? status,
    String? sourceType,
    int page = 1,
    int pageSize = 50,
  }) =>
      _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>(
          '/api/v1/history',
          queryParameters: {
            if (status != null && status.isNotEmpty) 'status': status,
            if (sourceType != null && sourceType.isNotEmpty)
              'source_type': sourceType,
            'page': page,
            'page_size': pageSize,
          },
        );
        final items = (r.data?['items'] as List<dynamic>? ?? [])
            .map((e) =>
                DownloadHistoryModel.fromJson(e as Map<String, dynamic>))
            .toList();
        final total = (r.data?['total'] as num?)?.toInt() ?? items.length;
        return (items, total);
      });

  // YouTube Search, Word Prediction & Search History
  Future<SearchSuggestResponseModel> suggestSearchQueries(
    String query, {
    bool online = true,
    int limit = 10,
  }) =>
      _guard(() async {
        final r = await _dio.get<Map<String, dynamic>>(
          '/api/v1/search/suggest',
          queryParameters: {
            'q': query,
            'online': online,
            'limit': limit,
          },
        );
        return SearchSuggestResponseModel.fromJson(r.data!);
      });

  Future<YouTubeSearchResponseModel> searchYouTube(
    String query, {
    YouTubeSearchFilters filters = const YouTubeSearchFilters(),
    bool saveHistory = true,
  }) =>
      _guard(() async {
        final r = await _dio.post<Map<String, dynamic>>(
          '/api/v1/search',
          data: {
            'query': query,
            'limit': filters.limit,
            'content_type': filters.contentType,
            'sort_by': filters.sortBy,
            'upload_date': filters.uploadDate,
            'duration': filters.duration,
            'hd_only': filters.hdOnly,
            'subtitles_only': filters.subtitlesOnly,
            'creative_commons_only': filters.creativeCommonsOnly,
            'live_exclude': filters.liveExclude,
            'save_history': saveHistory,
          },
        );
        return YouTubeSearchResponseModel.fromJson(r.data!);
      });

  Future<List<SearchHistoryEntryModel>> listSearchHistory({int limit = 20}) =>
      _guard(() async {
        final r = await _dio.get<List<dynamic>>(
          '/api/v1/search/history',
          queryParameters: {'limit': limit},
        );
        return (r.data ?? [])
            .whereType<Map<String, dynamic>>()
            .map(SearchHistoryEntryModel.fromJson)
            .toList();
      });

  Future<void> deleteSearchHistoryItem(String id) => _guard(() async {
        await _dio.delete<Map<String, dynamic>>('/api/v1/search/history/$id');
      });

  Future<void> clearSearchHistory() => _guard(() async {
        await _dio.delete<Map<String, dynamic>>('/api/v1/search/history');
      });
}
