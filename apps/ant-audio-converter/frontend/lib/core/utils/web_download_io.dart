import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';

Future<void> triggerFileDownload(Uint8List bytes, String filename, String mimeType) async {
  await FilePicker.saveFile(
    fileName: filename,
    bytes: bytes,
    mimeType: mimeType,
  );
}

Future<void> openSignedDownloadUrl(String fullUrl, String filename) async {
  final uri = Uri.parse(fullUrl);
  if (Platform.isWindows) {
    await Process.start('cmd', ['/c', 'start', '', uri.toString()], runInShell: false);
  }
}
