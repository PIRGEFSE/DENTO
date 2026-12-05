// perfil_screen.dart
// Pestaña "Mi Perfil": datos del alumno, progreso por temática y cierre de sesión.

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'package:dentomax_app/providers/auth_provider.dart';
import 'package:dentomax_app/providers/contenido_provider.dart';
import 'package:dentomax_app/providers/progreso_provider.dart';
import 'package:dentomax_app/theme/app_theme.dart';

class PerfilScreen extends StatelessWidget {
  const PerfilScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final usuario = context.watch<AuthProvider>().usuario;
    final tematicas = context.watch<ContenidoProvider>().tematicas;
    final progreso = context.watch<ProgresoProvider>().progresos;

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            // Cabecera con avatar y datos del usuario
            Row(
              children: [
                CircleAvatar(
                  radius: 32,
                  backgroundColor: AppTheme.primario,
                  child: Text(
                    (usuario?.nombre ?? 'U').substring(0, 1).toUpperCase(),
                    style: const TextStyle(
                        fontSize: 26, fontWeight: FontWeight.bold),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(usuario?.nombre ?? '',
                          style: const TextStyle(
                              fontSize: 20, fontWeight: FontWeight.bold)),
                      Text(usuario?.email ?? '',
                          style: const TextStyle(
                              color: AppTheme.textoSecundario)),
                      Text((usuario?.rol.name ?? '').toUpperCase(),
                          style: const TextStyle(
                              color: AppTheme.primario,
                              fontSize: 11,
                              letterSpacing: 1.5)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 28),

            const Text('PROGRESO POR TEMÁTICA',
                style: TextStyle(
                    color: AppTheme.primario,
                    fontSize: 11,
                    letterSpacing: 1.5,
                    fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            for (final t in tematicas)
              Card(
                child: ListTile(
                  title: Text(t.nombre, style: const TextStyle(fontSize: 13)),
                  subtitle: Text(
                    progreso[t.id]?.puntajeQuiz != null
                        ? 'Último puntaje: '
                            '${progreso[t.id]!.puntajeQuiz!.toStringAsFixed(0)}%'
                        : 'Sin evaluaciones realizadas',
                  ),
                  trailing: Icon(
                    (progreso[t.id]?.completada ?? false)
                        ? Icons.check_circle
                        : Icons.radio_button_unchecked,
                    color: (progreso[t.id]?.completada ?? false)
                        ? AppTheme.exito
                        : AppTheme.textoSecundario,
                  ),
                ),
              ),
            const SizedBox(height: 24),

            // Cierre de sesión (el guard del router redirige a /login)
            OutlinedButton.icon(
              icon: const Icon(Icons.logout),
              label: const Text('Cerrar sesión'),
              onPressed: () => context.read<AuthProvider>().logout(),
            ),
          ],
        ),
      ),
    );
  }
}
