import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

enum ToastKind { success, error, warning, info }

class AppToast {
  AppToast._();

  static void show(
    BuildContext context,
    String message, {
    ToastKind kind = ToastKind.info,
  }) {
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (messenger == null) return;

    final (Color accent, IconData icon) = switch (kind) {
      ToastKind.success => (AppColors.success, Icons.check_circle_outline),
      ToastKind.error => (AppColors.error, Icons.error_outline),
      ToastKind.warning => (AppColors.warning, Icons.warning_amber_rounded),
      ToastKind.info => (AppColors.secondaryAccent, Icons.info_outline),
    };

    messenger.clearSnackBars();
    messenger.showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 4),
        backgroundColor: Theme.of(context).colorScheme.surfaceContainerHighest,
        content: Row(
          children: [
            Icon(icon, color: accent, size: 20),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                message,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurface,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
