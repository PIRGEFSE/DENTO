// lib/providers/contenido_provider.dart
// Provider de contenido temático, radiografías, hotspots y evaluaciones.
// Implementa estrategia Stale-While-Revalidate con TTL de 30 segundos.

import 'package:flutter/foundation.dart';
import 'package:dentomax_app/models/models.dart';
import 'package:dentomax_app/services/api_service.dart';

class ContenidoProvider extends ChangeNotifier {
  final ApiService _api = ApiService();

  /// Tiempo mínimo antes de refrescar automáticamente en segundo plano.
  static const Duration _ttl = Duration(seconds: 30);

  List<Tematica> _tematicas = [];
  List<Radiografia> _radiografias = [];
  List<Evaluacion> _evaluaciones = [];
  Tematica? _tematicaActual;
  DateTime? _ultimaActualizacion;
  bool isLoading = false;
  bool isRefreshing = false;
  String? error;

  List<Tematica> get tematicas => _tematicas;
  List<Radiografia> get radiografias => _radiografias;
  Tematica? get tematicaActual => _tematicaActual;

  /// Indica si los datos en memoria ya superaron el TTL.
  bool get _estaVencido =>
      _ultimaActualizacion == null ||
      DateTime.now().difference(_ultimaActualizacion!) >= _ttl;

  /// Refresca solo si no hay datos o si ya venció el TTL (30 s).
  Future<void> refrescarSiNecesario() async {
    if (_tematicas.isEmpty) {
      await cargarTematicas();
    } else if (_estaVencido) {
      await cargarTematicas(silencioso: true);
    }
  }

  /// Carga todas las temáticas, radiografías y evaluaciones desde FastAPI.
  /// Si [silencioso] es true y ya existen datos, actualiza sin bloquear la UI.
  Future<void> cargarTematicas({bool silencioso = false}) async {
    if (isLoading || isRefreshing) return;

    if (silencioso && _tematicas.isNotEmpty) {
      isRefreshing = true;
    } else {
      isLoading = true;
    }
    error = null;
    notifyListeners();

    try {
      final results = await Future.wait([
        _api.getTematicas(),
        _api.getRadiografias(),
        _api.getEvaluaciones(),
      ]);

      final temsRaw = results[0];
      final radsRaw = results[1];
      final evalsRaw = results[2];

      // Resuelve URLs relativas de imagen a URLs absolutas del CMS.
      _radiografias = radsRaw
          .map((j) => Radiografia.fromJson({
                ...j,
                'url': ApiService.resolveMediaUrl(j['url'] as String? ?? ''),
              }))
          .toList();

      // Convertir evaluaciones anidadas de FastAPI (evaluacion -> preguntas -> alternativas)
      // a la lista plana de preguntas [Evaluacion] por temática.
      final List<Evaluacion> preguntas = [];
      for (final ev in evalsRaw) {
        final tId = ev['tematica_id'].toString();
        final pregs = (ev['preguntas'] as List<dynamic>?) ?? [];
        for (final p in pregs) {
          final pMap = p as Map<String, dynamic>;
          final alts = (pMap['alternativas'] as List<dynamic>?) ?? [];
          final opciones = alts
              .map((a) => (a as Map<String, dynamic>)['texto'] as String)
              .toList();
          int correctIdx = alts.indexWhere(
              (a) => (a as Map<String, dynamic>)['es_correcta'] == true);
          if (correctIdx < 0) correctIdx = 0;

          if (opciones.length >= 2) {
            preguntas.add(
              Evaluacion(
                id: pMap['id'].toString(),
                tematicaId: tId,
                pregunta: pMap['enunciado'] as String,
                opciones: opciones,
                respuestaCorrecta: correctIdx,
              ),
            );
          }
        }
      }
      _evaluaciones = preguntas;

      _tematicas = temsRaw.map((j) {
        final base = Tematica.fromJson(j);
        return base.copyWith(
          radiografias:
              _radiografias.where((r) => r.tematicaId == base.id).toList(),
          evaluaciones:
              _evaluaciones.where((e) => e.tematicaId == base.id).toList(),
        );
      }).toList()
        ..sort((a, b) => a.ordenAparicion.compareTo(b.ordenAparicion));

      if (_tematicaActual != null) {
        _tematicaActual = _tematicas
            .where((t) => t.id == _tematicaActual!.id)
            .firstOrNull;
      }
      _ultimaActualizacion = DateTime.now();
    } catch (e) {
      error = e.toString().replaceFirst('Exception: ', '');
    } finally {
      isLoading = false;
      isRefreshing = false;
      notifyListeners();
    }
  }

  /// Deja como [tematicaActual] la temática dueña de la radiografía indicada.
  Future<void> seleccionarPorRadiografia(String radiografiaId) async {
    if (_tematicas.isEmpty) {
      await cargarTematicas();
    }
    _tematicaActual = _tematicas
        .where((t) => t.radiografias.any((r) => r.id == radiografiaId))
        .firstOrNull;
    notifyListeners();
  }

  /// Selecciona una temática por su [tematicaId] y refresca si el TTL venció.
  Future<void> seleccionarTematica(String tematicaId) async {
    if (_tematicas.isEmpty) {
      await cargarTematicas();
    }
    _tematicaActual =
        _tematicas.where((t) => t.id == tematicaId).firstOrNull;
    notifyListeners();

    if (_estaVencido) {
      await cargarTematicas(silencioso: true);
      _tematicaActual =
          _tematicas.where((t) => t.id == tematicaId).firstOrNull;
      notifyListeners();
    }
  }
}
