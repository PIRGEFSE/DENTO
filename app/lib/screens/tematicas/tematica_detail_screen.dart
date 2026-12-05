// tematica_detail_screen.dart
// Detalle de una temática: bloque informativo, radiografías con miniatura,
// videos educativos asociados (con reproductor) y acceso a la autoevaluación.

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:video_player/video_player.dart';

import 'package:dentomax_app/providers/contenido_provider.dart';
import 'package:dentomax_app/providers/multimedia_provider.dart';
import 'package:dentomax_app/theme/app_theme.dart';

class TematicaDetailScreen extends StatefulWidget {
  final String tematicaId;

  const TematicaDetailScreen({super.key, required this.tematicaId});

  @override
  State<TematicaDetailScreen> createState() => _TematicaDetailScreenState();
}

class _TematicaDetailScreenState extends State<TematicaDetailScreen> {
  /// Video actualmente abierto en el reproductor integrado (null = ninguno).
  VideoEducativo? _videoSeleccionado;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<ContenidoProvider>().seleccionarTematica(widget.tematicaId);
      context.read<MultimediaProvider>().refrescarSiNecesario();
    });
  }

  /// Fuerza la recarga inmediata de esta temática, sus radiografías y videos.
  Future<void> _refrescarDetalle() async {
    await Future.wait([
      context.read<ContenidoProvider>().cargarTematicas(silencioso: true),
      context.read<MultimediaProvider>().cargarVideos(silencioso: true),
    ]);
    if (mounted) {
      await context
          .read<ContenidoProvider>()
          .seleccionarTematica(widget.tematicaId);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tematica = context.watch<ContenidoProvider>().tematicaActual;
    final multimedia = context.watch<MultimediaProvider>();

    if (tematica == null || tematica.id != widget.tematicaId) {
      return Scaffold(
        appBar: AppBar(leading: BackButton(onPressed: () => context.pop())),
        body: const Center(
            child: CircularProgressIndicator(color: AppTheme.primario)),
      );
    }

    // Videos asociados específicamente a esta temática
    final videosTematica =
        multimedia.videos.where((v) => v.tematicaId == tematica.id).toList();

    return Scaffold(
      appBar: AppBar(
        leading: BackButton(onPressed: () => context.pop()),
        title: Text(tematica.nombre, style: const TextStyle(fontSize: 15)),
        actions: [
          IconButton(
            tooltip: 'Actualizar temática',
            icon: const Icon(Icons.refresh),
            onPressed: _refrescarDetalle,
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: RefreshIndicator(
            onRefresh: _refrescarDetalle,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(20),
            children: [
              if ((tematica.descripcionBreve ?? '').isNotEmpty)
                Text(tematica.descripcionBreve!,
                    style: const TextStyle(color: AppTheme.textoSecundario)),
              const SizedBox(height: 16),

              // Bloque formativo cargado desde el CMS (informacion_tematica)
              if (tematica.informacion != null)
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: AppTheme.superficie,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppTheme.borde),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(tematica.informacion!.tituloBloque,
                          style: const TextStyle(
                              fontSize: 17, fontWeight: FontWeight.bold)),
                      const SizedBox(height: 8),
                      Text(tematica.informacion!.contenidoEducativo,
                          style: const TextStyle(height: 1.5)),
                    ],
                  ),
                ),
              const SizedBox(height: 24),

              // ── Sección Radiografías (con miniatura) ───────────────────────
              const Text('RADIOGRAFÍAS',
                  style: TextStyle(
                      color: AppTheme.primario,
                      fontSize: 11,
                      letterSpacing: 1.5,
                      fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              if (tematica.radiografias.isEmpty)
                const Text('Aún no hay radiografías para esta temática.',
                    style: TextStyle(color: AppTheme.textoSecundario)),
              for (final r in tematica.radiografias)
                Card(
                  child: ListTile(
                    contentPadding:
                        const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    leading: ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: SizedBox(
                        width: 56,
                        height: 56,
                        child: r.url.isNotEmpty
                            ? Image.network(
                                r.url,
                                fit: BoxFit.cover,
                                loadingBuilder: (_, child, progress) =>
                                    progress == null
                                        ? child
                                        : Container(
                                            color: AppTheme.fondoInput,
                                            child: const Center(
                                              child: SizedBox(
                                                width: 18,
                                                height: 18,
                                                child:
                                                    CircularProgressIndicator(
                                                  strokeWidth: 2,
                                                  color: AppTheme.primario,
                                                ),
                                              ),
                                            ),
                                          ),
                                errorBuilder: (_, __, ___) => Container(
                                  color: AppTheme.fondoInput,
                                  child: const Icon(Icons.image_outlined,
                                      color: AppTheme.primario),
                                ),
                              )
                            : Container(
                                color: AppTheme.fondoInput,
                                child: const Icon(Icons.image_outlined,
                                    color: AppTheme.primario),
                              ),
                      ),
                    ),
                    title: Text(r.titulo),
                    subtitle: Text('${r.hotspots.length} hotspot(s)'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/visor/${r.id}'),
                  ),
                ),
              const SizedBox(height: 24),

              // ── Sección Videos asociados a la temática ─────────────────────
              const Text('VIDEOS',
                  style: TextStyle(
                      color: AppTheme.primario,
                      fontSize: 11,
                      letterSpacing: 1.5,
                      fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              if (videosTematica.isEmpty)
                const Text('Aún no hay videos asociados a esta temática.',
                    style: TextStyle(color: AppTheme.textoSecundario)),
              if (_videoSeleccionado != null &&
                  videosTematica.any((v) => v.id == _videoSeleccionado!.id)) ...[
                _TematicaVideoPlayer(
                  key: ValueKey(_videoSeleccionado!.id),
                  video: _videoSeleccionado!,
                  onCerrar: () => setState(() => _videoSeleccionado = null),
                ),
                const SizedBox(height: 12),
              ],
              for (final v in videosTematica)
                Card(
                  child: ListTile(
                    selected: _videoSeleccionado?.id == v.id,
                    selectedTileColor: AppTheme.primario.withOpacity(0.1),
                    leading: const Icon(Icons.play_circle_outline,
                        color: AppTheme.primario, size: 32),
                    title: Text(v.titulo),
                    subtitle: const Text('Tocar para reproducir'),
                    trailing: Icon(
                      _videoSeleccionado?.id == v.id
                          ? Icons.expand_less
                          : Icons.play_arrow,
                      color: AppTheme.textoSecundario,
                    ),
                    onTap: () => setState(() {
                      _videoSeleccionado =
                          _videoSeleccionado?.id == v.id ? null : v;
                    }),
                  ),
                ),
              const SizedBox(height: 24),

              // ── Acceso a la autoevaluación ─────────────────────────────────
              const Text('AUTOEVALUACIÓN',
                  style: TextStyle(
                      color: AppTheme.primario,
                      fontSize: 11,
                      letterSpacing: 1.5,
                      fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              ElevatedButton.icon(
                icon: const Icon(Icons.quiz_outlined),
                label: Text(tematica.evaluaciones.isEmpty
                    ? 'Sin evaluación disponible'
                    : 'Realizar autoevaluación (${tematica.evaluaciones.length} pregunta(s))'),
                onPressed: tematica.evaluaciones.isEmpty
                    ? null
                    : () => context.push('/quiz/${tematica.id}'),
              ),
            ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Reproductor de video embebido dentro del detalle de la temática.
class _TematicaVideoPlayer extends StatefulWidget {
  final VideoEducativo video;
  final VoidCallback onCerrar;

  const _TematicaVideoPlayer({
    super.key,
    required this.video,
    required this.onCerrar,
  });

  @override
  State<_TematicaVideoPlayer> createState() => _TematicaVideoPlayerState();
}

class _TematicaVideoPlayerState extends State<_TematicaVideoPlayer> {
  late final VideoPlayerController _controller;
  bool _error = false;

  @override
  void initState() {
    super.initState();
    _controller = VideoPlayerController.networkUrl(Uri.parse(widget.video.url))
      ..initialize().then((_) {
        if (mounted) setState(() {});
      }).catchError((_) {
        if (mounted) setState(() => _error = true);
      });
    _controller.addListener(() {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.black,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.borde),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          AspectRatio(
            aspectRatio: _controller.value.isInitialized
                ? _controller.value.aspectRatio
                : 16 / 9,
            child: _error
                ? const Center(
                    child: Text('No se pudo reproducir el video.',
                        style: TextStyle(color: AppTheme.textoSecundario)))
                : _controller.value.isInitialized
                    ? VideoPlayer(_controller)
                    : const Center(
                        child: CircularProgressIndicator(
                            color: AppTheme.primario)),
          ),
          Container(
            color: AppTheme.superficie,
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Row(
              children: [
                IconButton(
                  icon: Icon(
                    _controller.value.isPlaying
                        ? Icons.pause
                        : Icons.play_arrow,
                    color: Colors.white,
                  ),
                  onPressed: !_controller.value.isInitialized
                      ? null
                      : () => _controller.value.isPlaying
                          ? _controller.pause()
                          : _controller.play(),
                ),
                Expanded(
                  child: _controller.value.isInitialized
                      ? VideoProgressIndicator(
                          _controller,
                          allowScrubbing: true,
                          colors: const VideoProgressColors(
                            playedColor: AppTheme.primario,
                            bufferedColor: AppTheme.borde,
                            backgroundColor: AppTheme.fondoInput,
                          ),
                        )
                      : const SizedBox.shrink(),
                ),
                IconButton(
                  icon: const Icon(Icons.close, color: Colors.white70, size: 18),
                  tooltip: 'Cerrar reproductor',
                  onPressed: widget.onCerrar,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
