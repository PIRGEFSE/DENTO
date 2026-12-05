// multimedia_screen.dart
// Pestaña "Multimedia" (wireframe 4): lista de videos y reproductor integrado.

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:video_player/video_player.dart';

import 'package:dentomax_app/providers/multimedia_provider.dart';
import 'package:dentomax_app/theme/app_theme.dart';

class MultimediaScreen extends StatefulWidget {
  const MultimediaScreen({super.key});

  @override
  State<MultimediaScreen> createState() => _MultimediaScreenState();
}

class _MultimediaScreenState extends State<MultimediaScreen> {
  /// Video actualmente seleccionado para reproducir.
  VideoEducativo? _actual;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final m = context.read<MultimediaProvider>();
      await m.cargarVideos();
      // Por defecto se selecciona el video global introductorio si existe.
      if (mounted && m.videos.isNotEmpty) {
        setState(() => _actual = m.videos.firstWhere((v) => v.esGlobal,
            orElse: () => m.videos.first));
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final m = context.watch<MultimediaProvider>();

    if (m.isLoading && m.videos.isEmpty) {
      return const Center(
          child: CircularProgressIndicator(color: AppTheme.primario));
    }
    if (m.videos.isEmpty) {
      return Center(child: Text(m.error ?? 'No hay videos disponibles.'));
    }

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 820),
        child: RefreshIndicator(
          onRefresh: () =>
              context.read<MultimediaProvider>().cargarVideos(silencioso: true),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(20),
          children: [
            // Reproductor (se recrea al cambiar de video mediante la key)
            if (_actual != null)
              _VideoPlayerCard(key: ValueKey(_actual!.id), video: _actual!),
            const SizedBox(height: 20),
            const Text('VIDEOS DISPONIBLES',
                style: TextStyle(
                    color: AppTheme.primario,
                    fontSize: 11,
                    letterSpacing: 1.5,
                    fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            for (final v in m.videos)
              Card(
                child: ListTile(
                  selected: _actual?.id == v.id,
                  selectedTileColor: AppTheme.primario.withOpacity(0.1),
                  leading: const Icon(Icons.play_circle_outline,
                      color: AppTheme.primario),
                  title: Text(v.titulo),
                  subtitle: Text(v.esGlobal
                      ? 'Introducción general'
                      : (v.tematicaNombre ?? 'Temática')),
                  onTap: () => setState(() => _actual = v),
                ),
              ),
          ],
          ),
        ),
      ),
    );
  }
}

/// Reproductor de video con controles de reproducción accesibles.
class _VideoPlayerCard extends StatefulWidget {
  final VideoEducativo video;

  const _VideoPlayerCard({super.key, required this.video});

  @override
  State<_VideoPlayerCard> createState() => _VideoPlayerCardState();
}

class _VideoPlayerCardState extends State<_VideoPlayerCard> {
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
          // Controles: play/pausa + barra de progreso
          Container(
            color: AppTheme.superficie,
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Row(
              children: [
                IconButton(
                  icon: Icon(
                    _controller.value.isPlaying ? Icons.pause : Icons.play_arrow,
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
                const SizedBox(width: 8),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
