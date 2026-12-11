// lib/providers/multimedia_provider.dart
// Provider para cargar los videos educativos desde FastAPI (/api/videos)
// con estrategia Stale-While-Revalidate (TTL de 30 segundos).

import 'package:flutter/foundation.dart';
import 'package:dentomax_app/services/api_service.dart';

class VideoEducativo {
  final String id;
  final String? tematicaId;
  final String? tematicaNombre;
  final String titulo;
  final String url;
  final bool esGlobal;

  const VideoEducativo({
    required this.id,
    this.tematicaId,
    this.tematicaNombre,
    required this.titulo,
    required this.url,
    required this.esGlobal,
  });

  factory VideoEducativo.fromJson(Map<String, dynamic> json) {
    return VideoEducativo(
      id: json['id'].toString(),
      tematicaId: json['tematica_id']?.toString(),
      tematicaNombre: json['tematica_nombre'] as String?,
      titulo: json['titulo'] as String? ?? 'Video educativo',
      url: ApiService.resolveMediaUrl(json['url'] as String? ?? ''),
      esGlobal: json['es_global'] as bool? ?? false,
    );
  }
}

class MultimediaProvider extends ChangeNotifier {
  final ApiService _api = ApiService();

  /// Tiempo mínimo antes de refrescar automáticamente en segundo plano.
  static const Duration _ttl = Duration(seconds: 30);

  List<VideoEducativo> _videos = [];
  DateTime? _ultimaActualizacion;
  Future<void>? _cargaEnCurso;
  bool isLoading = false;
  bool isRefreshing = false;
  String? error;

  List<VideoEducativo> get videos => _videos;

  /// Devuelve el único video global introductorio configurado en el CMS, si existe.
  VideoEducativo? get videoIntroductorio {
    for (final v in _videos) {
      if (v.esGlobal) return v;
    }
    return null;
  }

  bool get _estaVencido =>
      _ultimaActualizacion == null ||
      DateTime.now().difference(_ultimaActualizacion!) >= _ttl;

  /// Refresca solo si no hay videos o si ya venció el TTL (30 s).
  Future<void> refrescarSiNecesario() async {
    if (_videos.isEmpty) {
      await cargarVideos();
    } else if (_estaVencido) {
      await cargarVideos(silencioso: true);
    }
  }

  /// Carga los videos desde FastAPI. Con [silencioso] no bloquea la UI.
  /// Si ya existe una carga en curso, espera a que termine para evitar lecturas vacías.
  Future<void> cargarVideos({bool silencioso = false}) {
    if (_cargaEnCurso != null) return _cargaEnCurso!;

    _cargaEnCurso = _ejecutarCargaVideos(silencioso: silencioso).whenComplete(() {
      _cargaEnCurso = null;
    });
    return _cargaEnCurso!;
  }

  Future<void> _ejecutarCargaVideos({bool silencioso = false}) async {
    if (silencioso && _videos.isNotEmpty) {
      isRefreshing = true;
    } else {
      isLoading = true;
    }
    error = null;
    notifyListeners();

    try {
      final raw = await _api.getVideos();
      _videos = raw.map((j) => VideoEducativo.fromJson(j)).toList();
      _ultimaActualizacion = DateTime.now();
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      isLoading = false;
      isRefreshing = false;
      notifyListeners();
    }
  }
}
