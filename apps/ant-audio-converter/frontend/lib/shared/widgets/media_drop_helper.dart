import 'package:cross_file/cross_file.dart';
import 'package:flutter/foundation.dart';

import '../../core/network/api_client.dart';
import '../models/media_models.dart';

class PreparedLocalSource {
  const PreparedLocalSource({
    required this.sourcePayload,
    required this.filename,
    required this.probe,
  });

  final Map<String, dynamic> sourcePayload;
  final String filename;
  final ProbeSummaryModel probe;
}

const allowedMediaExtensions = [
  'mp4',
  'mkv',
  'webm',
  'mov',
  'avi',
  'm4v',
  'flv',
  'wmv',
  'ts',
  '3gp',
  'mp3',
  'wav',
  'flac',
  'm4a',
  'aac',
  'ogg',
  'opus',
  'wma',
  'aif',
  'aiff',
];

Future<PreparedLocalSource> prepareXFileSource({
  required ApiClient api,
  required XFile file,
  void Function(int sent, int total)? onUploadProgress,
}) async {
  // On desktop (Windows), probe directly on disk without copying multi-GB files
  if (!kIsWeb && file.path.isNotEmpty) {
    final res = await api.probeLocalFile(file.path);
    return PreparedLocalSource(
      sourcePayload: {'type': 'local_path', 'path': res.path},
      filename: res.filename,
      probe: res.probe,
    );
  }

  final length = await file.length();
  final uploadRes = await api.uploadMediaStream(
    filename: file.name,
    stream: file.openRead(),
    length: length,
    onProgress: onUploadProgress,
  );
  return PreparedLocalSource(
    sourcePayload: {'type': 'upload', 'upload_id': uploadRes.uploadId},
    filename: uploadRes.filename,
    probe: uploadRes.probe,
  );
}
