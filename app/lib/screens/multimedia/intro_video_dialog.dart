// intro_video_dialog.dart
// Diálogo modal para reproducir automáticamente el único video global introductorio
// la primera vez que el usuario ingresa a la aplicación (CU-07).

import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

import 'package:dentomax_app/providers/multimedia_provider.dart';
import 'package:dentomax_app/theme/app_theme.dart';

class IntroVideoDialog extends StatefulWidget {
  final VideoEducativo video;

  const IntroVideoDialog({super.key, required this.video});

  @override
  State<IntroVideoDialog> createState() => _IntroVideoDialogState();
}

class _IntroVideoDialogState extends State<IntroVideoDialog> {
  late final VideoPlayerController _controller;
  bool _error = false;
  bool _cerrando = false;

  @override
  void initState() {
    super.initState();
    _controller = VideoPlayerController.networkUrl(Uri.parse(widget.video.url))
      ..initialize().then((_) async {
        if (!mounted) return;
        setState(() {});
        // Intenta iniciar la reproducción automáticamente (en Web el navegador
        // puede requerir interacción del usuario si el video tiene audio).
        try {
          await _controller.play();
        } catch (_) {}
      }).catchError((_) {
        if (mounted) setState(() => _error = true);
      });

    _controller.addListener(_onPlayerUpdate);
  }

  void _onPlayerUpdate() {
    if (!mounted) return;
    final val = _controller.value;
    // Al finalizar la reproducción completa, cierra el diálogo automáticamente.
    if (!_cerrando &&
        val.isInitialized &&
        !val.isPlaying &&
        val.duration > Duration.zero &&
        val.position >= val.duration - const Duration(milliseconds: 300)) {
      _cerrar();
      return;
    }
    setState(() {});
  }

  void _cerrar() {
    if (_cerrando || !mounted) return;
    _cerrando = true;
    _controller.pause();
    Navigator.of(context).pop();
  }

  @override
  void dispose() {
    _controller.removeListener(_onPlayerUpdate);
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final initialized = _controller.value.isInitialized;
    final playing = _controller.value.isPlaying;

    return Dialog(
      backgroundColor: AppTheme.superficie,
      insetPadding: const EdgeInsets.all(20),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppTheme.borde),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 760),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Encabezado
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'BIENVENIDO A RX DENTOMAX',
                          style: TextStyle(
                            color: AppTheme.primario,
                            fontSize: 11,
                            fontWeight: FontWeight.bold,
                            letterSpacing: 1.4,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          widget.video.titulo,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Omitir video',
                    onPressed: _cerrar,
                    icon: const Icon(Icons.close, color: Colors.white70),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // Reproductor de video
              Container(
                decoration: BoxDecoration(
                  color: Colors.black,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.borde),
                ),
                clipBehavior: Clip.antiAlias,
                child: Column(
                  children: [
                    AspectRatio(
                      aspectRatio:
                          initialized ? _controller.value.aspectRatio : 16 / 9,
                      child: _error
                          ? const Center(
                              child: Padding(
                                padding: EdgeInsets.all(24),
                                child: Text(
                                  'El video introductorio no está disponible en este momento.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                      color: AppTheme.textoSecundario),
                                ),
                              ),
                            )
                          : initialized
                              ? VideoPlayer(_controller)
                              : const Center(
                                  child: CircularProgressIndicator(
                                      color: AppTheme.primario),
                                ),
                    ),
                    // Controles de reproducción (sin opción de descarga)
                    Container(
                      color: const Color(0xFF1A1A1A),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 4),
                      child: Row(
                        children: [
                          IconButton(
                            icon: Icon(
                              playing ? Icons.pause : Icons.play_arrow,
                              color: Colors.white,
                            ),
                            onPressed: !initialized
                                ? null
                                : () => playing
                                    ? _controller.pause()
                                    : _controller.play(),
                          ),
                          Expanded(
                            child: initialized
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
              ),
              const SizedBox(height: 16),

              // Pie con botón para omitir/continuar a la app
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Text(
                      'Este video se muestra automáticamente solo en tu primer ingreso. Podrás volver a verlo en la sección Multimedia.',
                      style: TextStyle(
                        color: AppTheme.textoSecundario,
                        fontSize: 12,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.primario,
                      foregroundColor: Colors.white,
                    ),
                    onPressed: _cerrar,
                    child: Text(_error ? 'Continuar' : 'Omitir e ingresar'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
