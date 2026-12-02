import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/utils/formatters.dart';
import '../../l10n/app_localizations.dart';
import 'protected_image.dart';

class MiniAudioPlayerBar extends ConsumerWidget {
  const MiniAudioPlayerBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final player = ref.watch(audioPlayerProvider);
    final track = player.currentTrack;
    if (track == null) return const SizedBox.shrink();

    final notifier = ref.read(audioPlayerProvider.notifier);
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final totalMs = player.duration.inMilliseconds.toDouble();
    final posMs = player.position.inMilliseconds.toDouble().clamp(
          0.0,
          totalMs > 0 ? totalMs : 1.0,
        );
    final remaining = player.duration > player.position
        ? player.duration - player.position
        : Duration.zero;

    return Container(
      height: 76,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        border: Border(top: BorderSide(color: theme.colorScheme.outline)),
      ),
      child: Row(
        children: [
          TrackCoverArt(
            coverUrl: track.coverUrl,
            size: 48,
            borderRadius: 8,
          ),
          const SizedBox(width: 12),
          SizedBox(
            width: 210,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  track.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
                Text(
                  track.artist ?? track.format.toUpperCase(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    IconButton(
                      icon: Icon(
                        Icons.shuffle_rounded,
                        size: 18,
                        color: player.shuffle
                            ? theme.colorScheme.primary
                            : theme.colorScheme.onSurfaceVariant,
                      ),
                      tooltip: l10n.playerShuffle,
                      onPressed: notifier.toggleShuffle,
                    ),
                    IconButton(
                      icon: const Icon(Icons.skip_previous_rounded),
                      onPressed: notifier.previous,
                    ),
                    FilledButton.tonalIcon(
                      onPressed: notifier.togglePlayPause,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(40, 36),
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                      ),
                      icon: Icon(
                        player.isPlaying
                            ? Icons.pause_rounded
                            : Icons.play_arrow_rounded,
                      ),
                      label: const SizedBox.shrink(),
                    ),
                    IconButton(
                      icon: const Icon(Icons.skip_next_rounded),
                      onPressed: notifier.next,
                    ),
                    IconButton(
                      icon: Icon(
                        player.repeat == PlayerRepeatMode.one
                            ? Icons.repeat_one_rounded
                            : Icons.repeat_rounded,
                        size: 18,
                        color: player.repeat != PlayerRepeatMode.off
                            ? theme.colorScheme.primary
                            : theme.colorScheme.onSurfaceVariant,
                      ),
                      tooltip: l10n.playerRepeat,
                      onPressed: notifier.cycleRepeat,
                    ),
                  ],
                ),
                Row(
                  children: [
                    Text(
                      AppFormatters.formatDuration(player.position.inSeconds),
                      style: theme.textTheme.bodySmall?.copyWith(fontSize: 11),
                    ),
                    Expanded(
                      child: SliderTheme(
                        data: SliderTheme.of(context).copyWith(
                          trackHeight: 3,
                          thumbShape:
                              const RoundSliderThumbShape(enabledThumbRadius: 6),
                          overlayShape:
                              const RoundSliderOverlayShape(overlayRadius: 10),
                        ),
                        child: Slider(
                          value: totalMs > 0 ? posMs : 0,
                          max: totalMs > 0 ? totalMs : 1,
                          onChanged: totalMs > 0
                              ? (v) => notifier
                                  .seek(Duration(milliseconds: v.round()))
                              : null,
                        ),
                      ),
                    ),
                    Text(
                      '-${AppFormatters.formatDuration(remaining.inSeconds)}',
                      style: theme.textTheme.bodySmall?.copyWith(fontSize: 11),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          if (MediaQuery.sizeOf(context).width > 720)
            SizedBox(
              width: 140,
              child: Row(
                children: [
                  Icon(
                    player.volume == 0
                        ? Icons.volume_off_rounded
                        : Icons.volume_up_rounded,
                    size: 18,
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                  Expanded(
                    child: Slider(
                      value: player.volume,
                      onChanged: notifier.setVolume,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
