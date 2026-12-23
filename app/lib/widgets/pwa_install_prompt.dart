// pwa_install_prompt.dart
// Ofrece instalar la app en la pantalla de inicio si aún no está instalada.

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:dentomax_app/services/pwa_install_service.dart';

class PwaInstallPrompt {
  static const _kDescartado = 'pwa_install_descartado_ms';
  static const _diasSilencio = 7;

  /// Llamar tras el login. No hace nada si ya está instalada o no es móvil.
  static Future<void> ofrecer(BuildContext context) async {
    if (!kIsWeb) return;
    final pwa = PwaInstallService.instance;
    if (!pwa.isMobile || pwa.isStandalone) return;

    final prefs = await SharedPreferences.getInstance();
    final ultimo = prefs.getInt(_kDescartado) ?? 0;
    if (DateTime.now().millisecondsSinceEpoch - ultimo <
        _diasSilencio * 24 * 3600 * 1000) {
      return;
    }

    // En Android el evento beforeinstallprompt puede tardar unos segundos
    if (!pwa.isIOS) {
      for (var i = 0; i < 10 && !pwa.canPrompt; i++) {
        await Future.delayed(const Duration(milliseconds: 500));
      }
      if (!pwa.canPrompt) return;
    }
    if (!context.mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF161616),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => _Contenido(
        ios: pwa.isIOS,
        onInstalar: () async {
          Navigator.of(ctx).pop();
          final r = await pwa.prompt();
          if (r != 'accepted') {
            await prefs.setInt(
                _kDescartado, DateTime.now().millisecondsSinceEpoch);
          }
        },
        onDescartar: () async {
          await prefs.setInt(
              _kDescartado, DateTime.now().millisecondsSinceEpoch);
          if (ctx.mounted) Navigator.of(ctx).pop();
        },
      ),
    );
  }
}

class _Contenido extends StatelessWidget {
  final bool ios;
  final VoidCallback onInstalar;
  final VoidCallback onDescartar;
  const _Contenido(
      {required this.ios, required this.onInstalar, required this.onDescartar});

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Image.network('icons/Icon-192.png',
                    width: 48,
                    height: 48,
                    errorBuilder: (_, __, ___) => const Icon(
                        Icons.install_mobile,
                        size: 48,
                        color: Color(0xFFC41E3A))),
              ),
              const SizedBox(width: 14),
              const Expanded(
                child: Text('Instala RX DentoMax',
                    style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        color: Colors.white)),
              ),
            ]),
            const SizedBox(height: 14),
            Text(
              ios
                  ? 'Agrégala a tu pantalla de inicio: toca el botón Compartir '
                      '(cuadrado con flecha) en Safari y luego "Agregar a pantalla de inicio".'
                  : 'Agrega la app a tu pantalla de inicio para abrirla más rápido y a pantalla completa.',
              style: const TextStyle(color: Colors.white70, height: 1.4),
            ),
            const SizedBox(height: 20),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                TextButton(
                    onPressed: onDescartar, child: const Text('Ahora no')),
                if (!ios) ...[
                  const SizedBox(width: 8),
                  FilledButton.icon(
                    onPressed: onInstalar,
                    icon: const Icon(Icons.add_to_home_screen),
                    label: const Text('Instalar'),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}
