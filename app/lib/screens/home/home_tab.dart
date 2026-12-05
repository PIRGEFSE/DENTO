// home_tab.dart
// Pestaña "Inicio" (wireframe 2): saludo, progreso y botones de las temáticas.

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'package:dentomax_app/providers/auth_provider.dart';
import 'package:dentomax_app/providers/contenido_provider.dart';
import 'package:dentomax_app/providers/multimedia_provider.dart';
import 'package:dentomax_app/providers/progreso_provider.dart';
import 'package:dentomax_app/theme/app_theme.dart';

class HomeTab extends StatefulWidget {
  const HomeTab({super.key});

  @override
  State<HomeTab> createState() => _HomeTabState();
}

class _HomeTabState extends State<HomeTab> {
  @override
  void initState() {
    super.initState();
    // Carga o refresca silenciosamente las temáticas y videos desde FastAPI.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<ContenidoProvider>().refrescarSiNecesario();
      context.read<MultimediaProvider>().refrescarSiNecesario();
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final contenido = context.watch<ContenidoProvider>();
    final progreso = context.watch<ProgresoProvider>();
    final nombre = auth.usuario?.nombre.split(' ').first ?? '';

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 720),
        child: RefreshIndicator(
          onRefresh: () async {
            await Future.wait([
              context.read<ContenidoProvider>().cargarTematicas(silencioso: true),
              context.read<MultimediaProvider>().cargarVideos(silencioso: true),
            ]);
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(20),
            children: [
              Text('Hola, $nombre',
                  style: const TextStyle(
                      fontSize: 26, fontWeight: FontWeight.bold)),
              const SizedBox(height: 4),
              const Text(
                'Selecciona una temática para comenzar a estudiar.',
                style: TextStyle(color: AppTheme.textoSecundario),
              ),
              const SizedBox(height: 16),

              // Resumen de progreso del alumno
              _ProgresoCard(
                completadas: progreso.temasCompletados,
                total: contenido.tematicas.length,
              ),
              const SizedBox(height: 20),

              if (contenido.isLoading && contenido.tematicas.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(40),
                  child: Center(
                      child: CircularProgressIndicator(color: AppTheme.primario)),
                )
              else if (contenido.error != null && contenido.tematicas.isEmpty)
                _ErrorBox(
                    mensaje: contenido.error!, onReintentar: contenido.cargarTematicas)
              else
                // Un botón interactivo por cada temática (wireframe 2).
                for (final t in contenido.tematicas)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        alignment: Alignment.centerLeft,
                        backgroundColor: AppTheme.superficie,
                        side: const BorderSide(color: AppTheme.borde),
                        minimumSize: const Size(double.infinity, 56),
                      ),
                      onPressed: () => context.push('/tematica/${t.id}'),
                      child: Row(
                        children: [
                          Text(t.ordenAparicion.toString().padLeft(2, '0'),
                              style: const TextStyle(
                                  color: AppTheme.primario,
                                  fontWeight: FontWeight.bold)),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Text(t.nombre,
                                style: const TextStyle(
                                    color: Colors.white, fontSize: 14)),
                          ),
                          if (progreso.progresos[t.id]?.completada ?? false)
                            const Icon(Icons.check_circle,
                                color: AppTheme.exito, size: 20),
                          const Icon(Icons.chevron_right,
                              color: AppTheme.textoSecundario),
                        ],
                      ),
                    ),
                  ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Tarjeta con la barra de progreso general.
class _ProgresoCard extends StatelessWidget {
  final int completadas;
  final int total;

  const _ProgresoCard({required this.completadas, required this.total});

  @override
  Widget build(BuildContext context) {
    final double valor = total > 0 ? completadas / total : 0;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.superficie,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.borde),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Progreso: $completadas de $total temáticas aprobadas',
              style: const TextStyle(fontSize: 13)),
          const SizedBox(height: 10),
          LinearProgressIndicator(
            value: valor,
            minHeight: 6,
            color: AppTheme.primario,
            backgroundColor: AppTheme.borde,
          ),
        ],
      ),
    );
  }
}

/// Caja de error con botón de reintento.
class _ErrorBox extends StatelessWidget {
  final String mensaje;
  final Future<void> Function() onReintentar;

  const _ErrorBox({required this.mensaje, required this.onReintentar});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Icon(Icons.cloud_off, size: 40, color: AppTheme.textoSecundario),
        const SizedBox(height: 8),
        Text(mensaje, textAlign: TextAlign.center),
        const SizedBox(height: 12),
        OutlinedButton(onPressed: onReintentar, child: const Text('Reintentar')),
      ],
    );
  }
}
