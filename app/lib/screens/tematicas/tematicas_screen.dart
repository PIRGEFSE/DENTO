// tematicas_screen.dart
// Pestaña "Temáticas": cuadrícula de unidades de estudio con miniatura,
// descripción y conteo de radiografías, videos y preguntas asociadas.

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'package:dentomax_app/providers/contenido_provider.dart';
import 'package:dentomax_app/providers/multimedia_provider.dart';
import 'package:dentomax_app/theme/app_theme.dart';

class TematicasScreen extends StatefulWidget {
  const TematicasScreen({super.key});

  @override
  State<TematicasScreen> createState() => _TematicasScreenState();
}

class _TematicasScreenState extends State<TematicasScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<ContenidoProvider>().refrescarSiNecesario();
      context.read<MultimediaProvider>().refrescarSiNecesario();
    });
  }

  @override
  Widget build(BuildContext context) {
    final contenido = context.watch<ContenidoProvider>();
    final multimedia = context.watch<MultimediaProvider>();

    if (contenido.isLoading && contenido.tematicas.isEmpty) {
      return const Center(
          child: CircularProgressIndicator(color: AppTheme.primario));
    }
    if (contenido.tematicas.isEmpty) {
      return Center(
        child: Text(contenido.error ?? 'No hay temáticas disponibles.'),
      );
    }

    return LayoutBuilder(builder: (context, c) {
      // 1 columna en móvil, 2 en pantallas anchas.
      final cols = c.maxWidth >= 800 ? 2 : 1;
      return RefreshIndicator(
        onRefresh: () async {
          await Future.wait([
            context.read<ContenidoProvider>().cargarTematicas(silencioso: true),
            context.read<MultimediaProvider>().cargarVideos(silencioso: true),
          ]);
        },
        child: GridView.builder(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20),
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: cols,
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          mainAxisExtent: 140,
        ),
        itemCount: contenido.tematicas.length,
        itemBuilder: (_, i) {
          final t = contenido.tematicas[i];
          final videosCount =
              multimedia.videos.where((v) => v.tematicaId == t.id).length;
          final String? thumbUrl =
              t.radiografias.isNotEmpty ? t.radiografias.first.url : null;

          return InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: () => context.push('/tematica/${t.id}'),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppTheme.superficie,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.borde),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Miniatura de la primera radiografía asociada (si existe)
                  if (thumbUrl != null && thumbUrl.isNotEmpty) ...[
                    ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: SizedBox(
                        width: 84,
                        child: Image.network(
                          thumbUrl,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => Container(
                            color: AppTheme.fondoInput,
                            child: const Icon(Icons.image_outlined,
                                color: AppTheme.primario),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 14),
                  ],
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(t.nombre,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                fontWeight: FontWeight.bold, fontSize: 14)),
                        const SizedBox(height: 6),
                        Expanded(
                          child: Text(
                            t.descripcionBreve ?? '',
                            overflow: TextOverflow.ellipsis,
                            maxLines: 2,
                            style: const TextStyle(
                                color: AppTheme.textoSecundario, fontSize: 12),
                          ),
                        ),
                        Text(
                          '${t.radiografias.length} radiografía(s) · '
                          '$videosCount video(s) · '
                          '${t.evaluaciones.length} pregunta(s)',
                          style: const TextStyle(
                              color: AppTheme.primario, fontSize: 11),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          );
        },
        ),
      );
    });
  }
}
