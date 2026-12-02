import 'dart:async';
import 'dart:convert';

import 'package:web_socket_channel/web_socket_channel.dart';

import '../config/app_config.dart';
import 'api_client.dart';

class JobWebSocketClient {
  JobWebSocketClient(this._apiClient);

  final ApiClient _apiClient;
  final _eventsController = StreamController<Map<String, dynamic>>.broadcast();
  final _connectionController = StreamController<bool>.broadcast();

  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _sub;
  Timer? _reconnectTimer;
  Timer? _pingTimer;
  bool _disposed = false;
  int _backoffSeconds = 1;

  Stream<Map<String, dynamic>> get events => _eventsController.stream;
  Stream<bool> get connectionState => _connectionController.stream;

  Future<void> connect() async {
    if (_disposed) return;
    _reconnectTimer?.cancel();
    _pingTimer?.cancel();

    try {
      final token = await _apiClient.ensureSessionToken();
      final uri = AppConfig.buildWebSocketUri(token);
      final channel = WebSocketChannel.connect(uri);
      await channel.ready;
      _channel = channel;
      _backoffSeconds = 1;
      _connectionController.add(true);

      _pingTimer = Timer.periodic(const Duration(seconds: 20), (_) {
        try {
          _channel?.sink.add('ping');
        } catch (_) {}
      });

      _sub = channel.stream.listen(
        (raw) {
          if (raw is String) {
            try {
              final decoded = jsonDecode(raw);
              if (decoded is Map<String, dynamic>) {
                _eventsController.add(decoded);
              }
            } catch (_) {}
          }
        },
        onError: (_) => _scheduleReconnect(),
        onDone: _scheduleReconnect,
        cancelOnError: true,
      );
    } catch (_) {
      _connectionController.add(false);
      _scheduleReconnect();
    }
  }

  void _scheduleReconnect() {
    if (_disposed) return;
    _pingTimer?.cancel();
    _sub?.cancel();
    _channel = null;
    _connectionController.add(false);

    _reconnectTimer?.cancel();
    final delay = _backoffSeconds;
    _backoffSeconds = (_backoffSeconds * 2).clamp(1, 16);
    _reconnectTimer = Timer(Duration(seconds: delay), () {
      connect();
    });
  }

  void dispose() {
    _disposed = true;
    _reconnectTimer?.cancel();
    _pingTimer?.cancel();
    _sub?.cancel();
    _channel?.sink.close();
    _eventsController.close();
    _connectionController.close();
  }
}
