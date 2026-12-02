import 'package:intl/intl.dart';

class AppFormatters {
  AppFormatters._();

  static String formatBytes(num? bytes) {
    if (bytes == null || bytes < 0) return '—';
    final b = bytes.toDouble();
    if (b < 1024) return '${b.toInt()} B';
    if (b < 1024 * 1024) return '${(b / 1024).toStringAsFixed(1)} KB';
    if (b < 1024 * 1024 * 1024) {
      return '${(b / (1024 * 1024)).toStringAsFixed(1)} MB';
    }
    return '${(b / (1024 * 1024 * 1024)).toStringAsFixed(2)} GB';
  }

  static String formatSpeed(double? bps) {
    if (bps == null || bps <= 0) return '—';
    return '${formatBytes(bps)}/s';
  }

  static String formatDuration(num? seconds) {
    if (seconds == null || seconds < 0) return '--:--';
    final total = seconds.round();
    final hours = total ~/ 3600;
    final mins = (total % 3600) ~/ 60;
    final secs = total % 60;
    if (hours > 0) {
      return '$hours:${mins.toString().padLeft(2, '0')}:${secs.toString().padLeft(2, '0')}';
    }
    return '${mins.toString().padLeft(2, '0')}:${secs.toString().padLeft(2, '0')}';
  }

  static String formatEta(int? seconds) {
    if (seconds == null || seconds < 0) return '—';
    return formatDuration(seconds);
  }

  static String formatIsoDate(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return iso;
    return DateFormat('dd.MM.yyyy HH:mm').format(dt);
  }
}
