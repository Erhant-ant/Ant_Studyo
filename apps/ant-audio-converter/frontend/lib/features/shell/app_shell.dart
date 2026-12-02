import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/widgets/ant_studyo_logo.dart';
import '../../shared/widgets/mini_audio_player.dart';

class NavItemSpec {
  const NavItemSpec({
    required this.route,
    required this.icon,
    required this.activeIcon,
    required this.labelBuilder,
  });

  final String route;
  final IconData icon;
  final IconData activeIcon;
  final String Function(AppLocalizations l10n) labelBuilder;
}

final appNavItems = [
  NavItemSpec(
    route: '/',
    icon: Icons.home_outlined,
    activeIcon: Icons.home_rounded,
    labelBuilder: (l) => l.navDashboard,
  ),
  NavItemSpec(
    route: '/youtube',
    icon: Icons.travel_explore_outlined,
    activeIcon: Icons.travel_explore_rounded,
    labelBuilder: (l) => l.navYoutube,
  ),
  NavItemSpec(
    route: '/converter',
    icon: Icons.audiotrack_outlined,
    activeIcon: Icons.audiotrack_rounded,
    labelBuilder: (l) => l.navConverter,
  ),
  NavItemSpec(
    route: '/batch',
    icon: Icons.playlist_add_outlined,
    activeIcon: Icons.playlist_add_rounded,
    labelBuilder: (l) => l.navBatch,
  ),
  NavItemSpec(
    route: '/playlists',
    icon: Icons.queue_music_outlined,
    activeIcon: Icons.queue_music_rounded,
    labelBuilder: (l) => l.navPlaylists,
  ),
  NavItemSpec(
    route: '/library',
    icon: Icons.library_music_outlined,
    activeIcon: Icons.library_music_rounded,
    labelBuilder: (l) => l.navLibrary,
  ),
  NavItemSpec(
    route: '/queue',
    icon: Icons.downloading_outlined,
    activeIcon: Icons.downloading_rounded,
    labelBuilder: (l) => l.navQueue,
  ),
  NavItemSpec(
    route: '/usb',
    icon: Icons.usb_outlined,
    activeIcon: Icons.usb_rounded,
    labelBuilder: (l) => l.navUsb,
  ),
  NavItemSpec(
    route: '/history',
    icon: Icons.history_outlined,
    activeIcon: Icons.history_rounded,
    labelBuilder: (l) => l.navHistory,
  ),
  NavItemSpec(
    route: '/settings',
    icon: Icons.settings_outlined,
    activeIcon: Icons.settings_rounded,
    labelBuilder: (l) => l.navSettings,
  ),
  NavItemSpec(
    route: '/system',
    icon: Icons.monitor_heart_outlined,
    activeIcon: Icons.monitor_heart_rounded,
    labelBuilder: (l) => l.navSystem,
  ),
];

class AppShell extends ConsumerStatefulWidget {
  const AppShell({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<AppShell> createState() => _AppShellState();
}

class _AppShellState extends ConsumerState<AppShell> {
  bool _collapsed = false;

  bool _isEditableOrControlFocused() {
    final ctx = FocusManager.instance.primaryFocus?.context;
    if (ctx == null) return false;
    final w = ctx.widget;
    if (w is EditableText ||
        w is TextField ||
        w is SelectableText ||
        w is ButtonStyleButton ||
        w is PopupMenuButton ||
        w is DropdownButton ||
        w is InkWell ||
        w is Checkbox ||
        w is Switch) {
      return true;
    }
    if (ctx.findAncestorWidgetOfExactType<EditableText>() != null ||
        ctx.findAncestorWidgetOfExactType<TextField>() != null ||
        ctx.findAncestorWidgetOfExactType<TextFormField>() != null ||
        ctx.findAncestorWidgetOfExactType<ButtonStyleButton>() != null ||
        ctx.findAncestorWidgetOfExactType<DropdownButton<dynamic>>() != null ||
        ctx.findAncestorWidgetOfExactType<PopupMenuButton<dynamic>>() != null) {
      return true;
    }
    final modal = ModalRoute.of(ctx);
    if (modal is PopupRoute) {
      return true;
    }
    return false;
  }

  KeyEventResult _handleGlobalKeyEvent(FocusNode node, KeyEvent event) {
    if (event is! KeyDownEvent) return KeyEventResult.ignored;
    if (event.logicalKey != LogicalKeyboardKey.space) {
      return KeyEventResult.ignored;
    }
    final kb = HardwareKeyboard.instance;
    if (kb.isControlPressed ||
        kb.isAltPressed ||
        kb.isMetaPressed ||
        kb.isShiftPressed) {
      return KeyEventResult.ignored;
    }
    if (ref.read(audioPlayerProvider).currentTrack == null) {
      return KeyEventResult.ignored;
    }
    if (_isEditableOrControlFocused()) {
      return KeyEventResult.ignored;
    }
    ref.read(audioPlayerProvider.notifier).togglePlayPause();
    return KeyEventResult.handled;
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final width = MediaQuery.sizeOf(context).width;
    final isWide = width >= 920;
    final location = GoRouterState.of(context).uri.path;

    final backendOk = ref.watch(backendConnectedProvider);
    final sysStatus = ref.watch(systemStatusProvider).asData?.value;
    final activeCount = ref.watch(jobsProvider).activeJobs.length;

    return CallbackShortcuts(
      bindings: {
        for (var i = 0; i < 9; i++)
          SingleActivator(
            LogicalKeyboardKey(LogicalKeyboardKey.digit1.keyId + i),
            control: true,
          ): () => context.go(appNavItems[i].route),
        const SingleActivator(LogicalKeyboardKey.digit0, control: true): () =>
            context.go(appNavItems.last.route),
      },
      child: Focus(
        autofocus: true,
        onKeyEvent: _handleGlobalKeyEvent,
        child: Scaffold(
          appBar: isWide
              ? null
              : AppBar(
                  title: Row(
                    children: [
                      const AntStudyoLogo(size: 28),
                      const SizedBox(width: 10),
                      Text(
                        l10n.appTitle,
                        style: theme.textTheme.titleMedium,
                      ),
                    ],
                  ),
                  actions: [
                    _StatusPill(
                      ok: backendOk,
                      label: backendOk
                          ? l10n.backendConnected
                          : l10n.backendDisconnected,
                    ),
                    const SizedBox(width: 12),
                  ],
                ),
          drawer: isWide
              ? null
              : Drawer(
                  child: _SidebarContent(
                    collapsed: false,
                    currentLocation: location,
                    activeJobsCount: activeCount,
                    backendOk: backendOk,
                    ffmpegReady: sysStatus?.ffmpegReady ?? false,
                    onSelectRoute: (route) {
                      Navigator.of(context).pop();
                      context.go(route);
                    },
                  ),
                ),
          body: Column(
            children: [
              Expanded(
                child: Row(
                  children: [
                    if (isWide)
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        width: _collapsed ? 78 : 244,
                        decoration: BoxDecoration(
                          color: theme.colorScheme.surface,
                          border: Border(
                            right: BorderSide(color: theme.colorScheme.outline),
                          ),
                        ),
                        child: _SidebarContent(
                          collapsed: _collapsed,
                          currentLocation: location,
                          activeJobsCount: activeCount,
                          backendOk: backendOk,
                          ffmpegReady: sysStatus?.ffmpegReady ?? false,
                          onToggleCollapse: () =>
                              setState(() => _collapsed = !_collapsed),
                          onSelectRoute: (route) => context.go(route),
                        ),
                      ),
                    Expanded(
                      child: Container(
                        color: theme.scaffoldBackgroundColor,
                        child: widget.child,
                      ),
                    ),
                  ],
                ),
              ),
              const MiniAudioPlayerBar(),
            ],
          ),
        ),
      ),
    );
  }
}

class _SidebarContent extends StatelessWidget {
  const _SidebarContent({
    required this.collapsed,
    required this.currentLocation,
    required this.activeJobsCount,
    required this.backendOk,
    required this.ffmpegReady,
    required this.onSelectRoute,
    this.onToggleCollapse,
  });

  final bool collapsed;
  final String currentLocation;
  final int activeJobsCount;
  final bool backendOk;
  final bool ffmpegReady;
  final void Function(String route) onSelectRoute;
  final VoidCallback? onToggleCollapse;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);

    return SafeArea(
      child: Column(
        children: [
          Padding(
            padding: EdgeInsets.symmetric(
              horizontal: collapsed ? 12 : 16,
              vertical: 16,
            ),
            child: Row(
              mainAxisAlignment: collapsed
                  ? MainAxisAlignment.center
                  : MainAxisAlignment.spaceBetween,
              children: [
                if (collapsed)
                  const AntStudyoLogo(size: 36)
                else
                  Expanded(
                    child: Row(
                      children: [
                        const AntStudyoLogo(size: 36),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                l10n.brandName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: theme.textTheme.titleMedium?.copyWith(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 15,
                                ),
                              ),
                              Text(
                                'Audio Converter',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: theme.textTheme.bodySmall?.copyWith(
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                if (!collapsed && onToggleCollapse != null)
                  IconButton(
                    icon: const Icon(Icons.chevron_left_rounded, size: 20),
                    tooltip: l10n.collapseSidebar,
                    onPressed: onToggleCollapse,
                  ),
              ],
            ),
          ),
          if (collapsed && onToggleCollapse != null)
            IconButton(
              icon: const Icon(Icons.chevron_right_rounded, size: 20),
              tooltip: l10n.expandSidebar,
              onPressed: onToggleCollapse,
            ),
          const Divider(),
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
              itemCount: appNavItems.length,
              itemBuilder: (context, idx) {
                final item = appNavItems[idx];
                final selected = currentLocation == item.route;
                final label = item.labelBuilder(l10n);
                final showBadge =
                    item.route == '/queue' && activeJobsCount > 0;

                return Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Tooltip(
                    message: collapsed ? label : '',
                    child: InkWell(
                      borderRadius: BorderRadius.circular(10),
                      onTap: () => onSelectRoute(item.route),
                      child: Container(
                        padding: EdgeInsets.symmetric(
                          horizontal: collapsed ? 0 : 12,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: selected
                              ? theme.colorScheme.primary.withValues(alpha: 0.16)
                              : Colors.transparent,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: selected
                                ? theme.colorScheme.primary
                                    .withValues(alpha: 0.4)
                                : Colors.transparent,
                          ),
                        ),
                        child: Row(
                          mainAxisAlignment: collapsed
                              ? MainAxisAlignment.center
                              : MainAxisAlignment.start,
                          children: [
                            Badge(
                              isLabelVisible: showBadge && collapsed,
                              label: Text('$activeJobsCount'),
                              child: Icon(
                                selected ? item.activeIcon : item.icon,
                                size: 20,
                                color: selected
                                    ? theme.colorScheme.primary
                                    : theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                            if (!collapsed) ...[
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  label,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    fontWeight: selected
                                        ? FontWeight.w600
                                        : FontWeight.w500,
                                    color: selected
                                        ? theme.colorScheme.onSurface
                                        : theme.colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              ),
                              if (showBadge)
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 7,
                                    vertical: 2,
                                  ),
                                  decoration: BoxDecoration(
                                    color: theme.colorScheme.primary,
                                    borderRadius: BorderRadius.circular(99),
                                  ),
                                  child: Text(
                                    '$activeJobsCount',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
          const Divider(),
          Padding(
            padding: const EdgeInsets.all(12),
            child: collapsed
                ? Column(
                    children: [
                      _StatusDot(ok: backendOk, tooltip: l10n.backendConnected),
                      const SizedBox(height: 8),
                      _StatusDot(ok: ffmpegReady, tooltip: l10n.ffmpegReady),
                    ],
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _StatusPill(
                        ok: backendOk,
                        label: backendOk
                            ? l10n.backendConnected
                            : l10n.backendDisconnected,
                      ),
                      const SizedBox(height: 6),
                      _StatusPill(
                        ok: ffmpegReady,
                        label: ffmpegReady
                            ? l10n.ffmpegReady
                            : l10n.ffmpegMissing,
                      ),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

class _StatusDot extends StatelessWidget {
  const _StatusDot({required this.ok, required this.tooltip});

  final bool ok;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Container(
        width: 10,
        height: 10,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: ok ? AppColors.success : AppColors.error,
        ),
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.ok, required this.label});

  final bool ok;
  final String label;

  @override
  Widget build(BuildContext context) {
    final color = ok ? AppColors.success : AppColors.error;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withValues(alpha: 0.3)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(shape: BoxShape.circle, color: color),
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: color,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
