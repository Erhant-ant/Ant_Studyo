import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../features/batch/batch_converter_screen.dart';
import '../../features/converter/converter_screen.dart';
import '../../features/dashboard/dashboard_screen.dart';
import '../../features/history/history_screen.dart';
import '../../features/library/library_screen.dart';
import '../../features/playlists/playlists_screen.dart';
import '../../features/queue/queue_screen.dart';
import '../../features/settings/settings_screen.dart';
import '../../features/shell/app_shell.dart';
import '../../features/system/system_status_screen.dart';
import '../../features/usb_manager/usb_manager_screen.dart';
import '../../features/youtube/youtube_screen.dart';

final _rootNavigatorKey = GlobalKey<NavigatorState>();
final _shellNavigatorKey = GlobalKey<NavigatorState>();

GoRouter buildAppRouter() {
  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/',
    routes: [
      ShellRoute(
        navigatorKey: _shellNavigatorKey,
        builder: (context, state, child) => AppShell(child: child),
        routes: [
          GoRoute(
            path: '/',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: DashboardScreen()),
          ),
          GoRoute(
            path: '/youtube',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: YouTubeScreen()),
          ),
          GoRoute(
            path: '/converter',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: ConverterScreen()),
          ),
          GoRoute(
            path: '/batch',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: BatchConverterScreen()),
          ),
          GoRoute(
            path: '/playlists',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: PlaylistsScreen()),
          ),
          GoRoute(
            path: '/library',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: LibraryScreen()),
          ),
          GoRoute(
            path: '/queue',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: QueueScreen()),
          ),
          GoRoute(
            path: '/usb',
            pageBuilder: (context, state) {
              final ids = state.extra is List<String>
                  ? state.extra as List<String>
                  : null;
              return NoTransitionPage(
                child: UsbManagerScreen(preselectedMediaIds: ids),
              );
            },
          ),
          GoRoute(
            path: '/history',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: HistoryScreen()),
          ),
          GoRoute(
            path: '/settings',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: SettingsScreen()),
          ),
          GoRoute(
            path: '/system',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: SystemStatusScreen()),
          ),
        ],
      ),
    ],
  );
}
