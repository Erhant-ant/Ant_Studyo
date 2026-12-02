import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/utils/error_mapper.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets/app_toast.dart';
import '../../shared/widgets/folder_picker_dialog.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final settingsAsync = ref.watch(settingsProvider);
    final notifier = ref.read(settingsProvider.notifier);

    Future<void> safePatch(Map<String, dynamic> updates) async {
      try {
        await notifier.patch(updates);
        if (context.mounted) {
          AppToast.show(context, l10n.save, kind: ToastKind.success);
        }
      } catch (e) {
        if (context.mounted) {
          AppToast.show(context, localizedErrorMessage(l10n, e),
              kind: ToastKind.error);
        }
      }
    }

    return settingsAsync.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (err, _) => Center(child: Text(localizedErrorMessage(l10n, err))),
      data: (s) => SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(l10n.navSettings,
                      style: theme.textTheme.headlineMedium),
                ),
                OutlinedButton.icon(
                  onPressed: () async {
                    await notifier.reset();
                    if (context.mounted) {
                      AppToast.show(context, l10n.settingsReset,
                          kind: ToastKind.info);
                    }
                  },
                  icon: const Icon(Icons.restart_alt_rounded, size: 18),
                  label: Text(l10n.settingsReset),
                ),
              ],
            ),
            const SizedBox(height: 18),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Wrap(
                      spacing: 16,
                      runSpacing: 16,
                      children: [
                        SizedBox(
                          width: 220,
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: s.language,
                            decoration: InputDecoration(
                                labelText: l10n.settingsLanguage),
                            items: const [
                              DropdownMenuItem(
                                  value: 'tr', child: Text('Türkçe')),
                              DropdownMenuItem(
                                  value: 'en', child: Text('English')),
                            ],
                            onChanged: (v) {
                              if (v != null) safePatch({'language': v});
                            },
                          ),
                        ),
                        SizedBox(
                          width: 220,
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: s.theme,
                            decoration:
                                InputDecoration(labelText: l10n.settingsTheme),
                            items: [
                              DropdownMenuItem(
                                  value: 'dark',
                                  child: Text(l10n.themeDark,
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 'light',
                                  child: Text(l10n.themeLight,
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 'system',
                                  child: Text(l10n.themeSystem,
                                      overflow: TextOverflow.ellipsis)),
                            ],
                            onChanged: (v) {
                              if (v != null) safePatch({'theme': v});
                            },
                          ),
                        ),
                        SizedBox(
                          width: 180,
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: s.defaultFormat,
                            decoration:
                                InputDecoration(labelText: l10n.outputFormat),
                            items: const [
                              'mp3',
                              'wav',
                              'flac',
                              'm4a',
                              'aac',
                              'ogg',
                              'opus',
                            ]
                                .map((f) => DropdownMenuItem(
                                      value: f,
                                      child: Text(f.toUpperCase()),
                                    ))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) safePatch({'default_format': v});
                            },
                          ),
                        ),
                        SizedBox(
                          width: 195,
                          child: DropdownButtonFormField<Object>(
                            isExpanded: true,
                            initialValue: s.defaultBitrate,
                            decoration:
                                InputDecoration(labelText: l10n.audioQuality),
                            items: const [
                              DropdownMenuItem<Object>(
                                  value: 64, child: Text('64 kbps')),
                              DropdownMenuItem<Object>(
                                  value: 96, child: Text('96 kbps')),
                              DropdownMenuItem<Object>(
                                  value: 128, child: Text('128 kbps')),
                              DropdownMenuItem<Object>(
                                  value: 192, child: Text('192 kbps')),
                              DropdownMenuItem<Object>(
                                  value: 256, child: Text('256 kbps')),
                              DropdownMenuItem<Object>(
                                  value: 320, child: Text('320 kbps')),
                              DropdownMenuItem<Object>(
                                  value: 'vbr',
                                  child: Text('VBR (V2)',
                                      overflow: TextOverflow.ellipsis)),
                            ],
                            onChanged: (v) {
                              if (v != null) safePatch({'default_bitrate': v});
                            },
                          ),
                        ),
                        SizedBox(
                          width: 200,
                          child: DropdownButtonFormField<int>(
                            isExpanded: true,
                            initialValue: s.concurrency,
                            decoration: InputDecoration(
                                labelText: l10n.settingsConcurrency),
                            items: const [1, 2, 3, 4]
                                .map((c) => DropdownMenuItem(
                                    value: c, child: Text('$c')))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) safePatch({'concurrency': v});
                            },
                          ),
                        ),
                        SizedBox(
                          width: 270,
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: s.filenameTemplate,
                            decoration: InputDecoration(
                                labelText: l10n.filenameTemplate),
                            items: const [
                              DropdownMenuItem(
                                  value: 'title',
                                  child: Text('Şarkı Adı.mp3',
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 'artist_title',
                                  child: Text('Sanatçı - Şarkı Adı.mp3',
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 'index_artist_title',
                                  child: Text('001 - Sanatçı - Şarkı Adı.mp3',
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 'artist_album_title',
                                  child: Text('Sanatçı/Albüm/Şarkı Adı.mp3',
                                      overflow: TextOverflow.ellipsis)),
                            ],
                            onChanged: (v) {
                              if (v != null) {
                                safePatch({'filename_template': v});
                              }
                            },
                          ),
                        ),
                        SizedBox(
                          width: 230,
                          child: DropdownButtonFormField<String>(
                            isExpanded: true,
                            initialValue: s.duplicateBehavior,
                            decoration: InputDecoration(
                                labelText: l10n.duplicateBehavior),
                            items: [
                              DropdownMenuItem(
                                  value: 'rename',
                                  child: Text(l10n.dupRename,
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 'skip',
                                  child: Text(l10n.dupSkip,
                                      overflow: TextOverflow.ellipsis)),
                              DropdownMenuItem(
                                  value: 'overwrite',
                                  child: Text(l10n.dupOverwrite,
                                      overflow: TextOverflow.ellipsis)),
                            ],
                            onChanged: (v) {
                              if (v != null) {
                                safePatch({'duplicate_behavior': v});
                              }
                            },
                          ),
                        ),
                        SizedBox(
                          width: 260,
                          child: DropdownButtonFormField<int>(
                            isExpanded: true,
                            initialValue: [0, 30, 90, 180, 365]
                                    .contains(s.historyRetentionDays)
                                ? s.historyRetentionDays
                                : 90,
                            decoration: InputDecoration(
                                labelText: l10n.settingsRetentionDays),
                            items: const [
                              DropdownMenuItem(value: 0, child: Text('∞')),
                              DropdownMenuItem(value: 30, child: Text('30')),
                              DropdownMenuItem(value: 90, child: Text('90')),
                              DropdownMenuItem(value: 180, child: Text('180')),
                              DropdownMenuItem(value: 365, child: Text('365')),
                            ],
                            onChanged: (v) {
                              if (v != null) {
                                safePatch({'history_retention_days': v});
                              }
                            },
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    InkWell(
                      onTap: () async {
                        final picked = await FolderPickerDialog.pick(context,
                            initialPath: s.defaultOutputDir);
                        if (picked != null) {
                          await safePatch({'default_output_dir': picked});
                        }
                      },
                      child: InputDecorator(
                        decoration: InputDecoration(
                          labelText: l10n.outputFolder,
                          suffixIcon: const Icon(Icons.folder_open_rounded),
                        ),
                        child: Text(s.defaultOutputDir),
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Divider(),
                    SwitchListTile(
                      value: s.embedCover,
                      title: Text(l10n.embedCover),
                      onChanged: (v) => safePatch({'embed_cover': v}),
                    ),
                    SwitchListTile(
                      value: s.writeMetadata,
                      title: Text(l10n.settingsWriteMetadata),
                      onChanged: (v) => safePatch({'write_metadata': v}),
                    ),
                    SwitchListTile(
                      value: s.normalize,
                      title: Text(l10n.normalizeAudio),
                      onChanged: (v) => safePatch({'normalize': v}),
                    ),
                    SwitchListTile(
                      value: s.carMode,
                      title: Text(l10n.carAudioMode),
                      onChanged: (v) => safePatch({'car_mode': v}),
                    ),
                    SwitchListTile(
                      value: s.notifyOnComplete,
                      title: Text(l10n.settingsNotify),
                      onChanged: (v) => safePatch({'notify_on_complete': v}),
                    ),
                    SwitchListTile(
                      value: s.autoCleanTemp,
                      title: Text(l10n.settingsAutoCleanTemp),
                      onChanged: (v) => safePatch({'auto_clean_temp': v}),
                    ),
                    SwitchListTile(
                      value: s.parseArtistFromTitle,
                      title: Text(l10n.settingsParseArtist),
                      onChanged: (v) =>
                          safePatch({'parse_artist_from_title': v}),
                    ),
                    SwitchListTile(
                      value: s.asciiFilenames,
                      title: Text(l10n.asciiFilenames),
                      onChanged: (v) => safePatch({'ascii_filenames': v}),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
