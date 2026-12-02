import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/config/app_config.dart';
import '../../core/providers/app_providers.dart';

class TrackCoverArt extends ConsumerWidget {
  const TrackCoverArt({
    super.key,
    this.coverUrl,
    this.requiresAuthHeader = false,
    this.size = 48,
    this.width,
    this.height,
    this.borderRadius = 8,
  });

  final String? coverUrl;
  final bool requiresAuthHeader;
  final double size;
  final double? width;
  final double? height;
  final double borderRadius;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final effW = width ?? size;
    final effH = height ?? size;
    final iconSize = (effW.isFinite && effH.isFinite)
        ? (effW < effH ? effW : effH) * 0.5
        : size * 0.5;
    final placeholder = Container(
      width: effW,
      height: effH,
      decoration: BoxDecoration(
        color: theme.colorScheme.primary.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(borderRadius),
        border: Border.all(
          color: theme.colorScheme.primary.withValues(alpha: 0.25),
        ),
      ),
      child: Icon(
        Icons.music_note_rounded,
        size: iconSize,
        color: theme.colorScheme.primary,
      ),
    );

    if (coverUrl == null || coverUrl!.isEmpty) {
      return placeholder;
    }

    if (!requiresAuthHeader) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(borderRadius),
        child: Image.network(
          AppConfig.resolveUrl(coverUrl!),
          width: effW,
          height: effH,
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) => placeholder,
        ),
      );
    }

    return _TokenFetchedCover(
      url: coverUrl!,
      width: effW,
      height: effH,
      borderRadius: borderRadius,
      placeholder: placeholder,
    );
  }
}

class _TokenFetchedCover extends ConsumerStatefulWidget {
  const _TokenFetchedCover({
    required this.url,
    required this.width,
    required this.height,
    required this.borderRadius,
    required this.placeholder,
  });

  final String url;
  final double width;
  final double height;
  final double borderRadius;
  final Widget placeholder;

  @override
  ConsumerState<_TokenFetchedCover> createState() => _TokenFetchedCoverState();
}

class _TokenFetchedCoverState extends ConsumerState<_TokenFetchedCover> {
  Uint8List? _bytes;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant _TokenFetchedCover oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.url != widget.url) {
      _bytes = null;
      _load();
    }
  }

  Future<void> _load() async {
    final data =
        await ref.read(apiClientProvider).fetchProtectedBytes(widget.url);
    if (!mounted) return;
    setState(() => _bytes = data);
  }

  @override
  Widget build(BuildContext context) {
    if (_bytes == null || _bytes!.isEmpty) {
      return widget.placeholder;
    }
    return ClipRRect(
      borderRadius: BorderRadius.circular(widget.borderRadius),
      child: Image.memory(
        _bytes!,
        width: widget.width,
        height: widget.height,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => widget.placeholder,
      ),
    );
  }
}
