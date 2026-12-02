import 'package:flutter/foundation.dart';

class AppConfig {
  AppConfig._();

  static const String appName = 'Ant Audio Converter';
  static const String brandName = 'Ant Studyo';
  static const int defaultPort = 8765;

  static const String _overrideBaseUrl = String.fromEnvironment('AAC_API_BASE_URL');

  static String get baseUrl {
    if (_overrideBaseUrl.isNotEmpty) {
      return _overrideBaseUrl.replaceAll(RegExp(r'/+$'), '');
    }
    if (kIsWeb) {
      final uri = Uri.base;
      // In Flutter dev server (e.g., port != 8765), connect to local backend :8765
      if (uri.port != defaultPort &&
          (uri.host == 'localhost' || uri.host == '127.0.0.1')) {
        return 'http://127.0.0.1:$defaultPort';
      }
      return '${uri.scheme}://${uri.host}${uri.hasPort ? ':${uri.port}' : ''}';
    }
    return 'http://127.0.0.1:$defaultPort';
  }

  static String resolveUrl(String pathOrRelativeUrl) {
    if (pathOrRelativeUrl.startsWith('http://') ||
        pathOrRelativeUrl.startsWith('https://')) {
      return pathOrRelativeUrl;
    }
    final normalized = pathOrRelativeUrl.startsWith('/')
        ? pathOrRelativeUrl
        : '/$pathOrRelativeUrl';
    return '$baseUrl$normalized';
  }

  static Uri buildWebSocketUri(String token) {
    final httpUri = Uri.parse(baseUrl);
    final wsScheme = httpUri.scheme == 'https' ? 'wss' : 'ws';
    return Uri(
      scheme: wsScheme,
      host: httpUri.host,
      port: httpUri.hasPort ? httpUri.port : defaultPort,
      path: '/api/v1/ws/jobs',
      queryParameters: {'token': token},
    );
  }
}
