import 'package:dio/dio.dart';

import '../../l10n/app_localizations.dart';

class ApiException implements Exception {
  ApiException({
    required this.code,
    required this.message,
    this.statusCode,
    this.details = const {},
  });

  final String code;
  final String message;
  final int? statusCode;
  final Map<String, dynamic> details;

  factory ApiException.fromDio(DioException err) {
    final data = err.response?.data;
    if (data is Map<String, dynamic> && data['error'] is Map<String, dynamic>) {
      final errObj = data['error'] as Map<String, dynamic>;
      return ApiException(
        code: (errObj['code'] as String?) ?? 'UNKNOWN_ERROR',
        message: (errObj['message'] as String?) ?? err.message ?? 'Request error',
        statusCode: err.response?.statusCode,
        details: (errObj['details'] as Map<String, dynamic>?) ?? const {},
      );
    }
    if (err.type == DioExceptionType.connectionError ||
        err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.receiveTimeout) {
      return ApiException(
        code: 'NETWORK_ERROR',
        message: err.message ?? 'Backend connection failed',
        statusCode: err.response?.statusCode,
      );
    }
    return ApiException(
      code: 'HTTP_${err.response?.statusCode ?? 500}',
      message: err.message ?? 'Unexpected error',
      statusCode: err.response?.statusCode,
    );
  }

  @override
  String toString() => 'ApiException($code: $message)';
}

String localizedErrorMessage(
  AppLocalizations l10n,
  Object error,
) {
  if (error is ApiException) {
    return errorMessageForCode(l10n, error.code, error.message);
  }
  if (error is DioException) {
    final apiErr = ApiException.fromDio(error);
    return errorMessageForCode(l10n, apiErr.code, apiErr.message);
  }
  return error.toString();
}

String errorMessageForCode(
  AppLocalizations l10n,
  String? code,
  String? fallback,
) {
  switch (code) {
    case 'URL_INVALID':
      return l10n.errUrlInvalid;
    case 'URL_UNSUPPORTED':
    case 'PLAYLIST_UNSUPPORTED':
      return l10n.errUrlUnsupported;
    case 'URL_SSRF_BLOCKED':
    case 'URL_SCHEME_FORBIDDEN':
    case 'URL_USERINFO_FORBIDDEN':
    case 'URL_PORT_FORBIDDEN':
      return l10n.errUrlSsrf;
    case 'ACCESS_RESTRICTED':
      return l10n.errAccessRestricted;
    case 'AGE_RESTRICTED':
      return l10n.errAgeRestricted;
    case 'MEMBERS_ONLY':
      return l10n.errMembersOnly;
    case 'GEO_RESTRICTED':
      return l10n.errGeoRestricted;
    case 'UNAVAILABLE':
      return l10n.errUnavailable;
    case 'LIVE_NOT_SUPPORTED':
      return l10n.errLiveNotSupported;
    case 'NETWORK_ERROR':
    case 'DOWNLOAD_TIMEOUT':
      return l10n.errNetwork;
    case 'DISK_FULL':
    case 'USB_DISK_FULL':
      return l10n.errDiskFull;
    case 'FFMPEG_NOT_FOUND':
    case 'FFPROBE_NOT_FOUND':
      return l10n.errFfmpegMissing;
    case 'MEDIA_CORRUPT':
    case 'NO_AUDIO_STREAM':
    case 'EMPTY_UPLOAD':
      return l10n.errMediaCorrupt;
    case 'FORBIDDEN_OUTPUT_DIR':
    case 'FORBIDDEN_DIR':
    case 'FORBIDDEN_PATH':
    case 'OUTPUT_DIR_NOT_ALLOWED':
      return l10n.errForbiddenDir;
    case 'DIR_NOT_WRITABLE':
    case 'DIR_NOT_READABLE':
      return l10n.errDirNotWritable;
    case 'DIR_NOT_FOUND':
      return l10n.errDirNotFound;
    case 'INVALID_OUTPUT_DIR':
    case 'INVALID_PATH':
      return l10n.errInvalidOutputDir;
    case 'PLAYLIST_REQUIRES_BATCH':
      return l10n.errPlaylistRequiresBatch;
    case 'FAT32_FILE_TOO_LARGE':
      return l10n.errFat32Limit;
    case 'USB_DISCONNECTED':
      return l10n.errUsbDisconnected;
    default:
      return (fallback != null && fallback.isNotEmpty) ? fallback : l10n.errGeneric;
  }
}
