// lib/providers/progreso_provider.dart
// Provider para gestionar el progreso académico local del alumno por temática.

import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:dentomax_app/models/progreso_model.dart';
import 'package:dentomax_app/services/storage_service.dart';

class ProgresoProvider extends ChangeNotifier {
  final StorageService storageService;
  final Map<String, ProgresoTematica> _progresos = {};
  String? _usuarioId;

  ProgresoProvider({required this.storageService});

  Map<String, ProgresoTematica> get progresos => Map.unmodifiable(_progresos);

  int get temasCompletados =>
      _progresos.values.where((p) => p.completada).length;

  /// Carga los progresos persistidos para el [usuarioId].
  Future<void> cargarProgresos(String usuarioId) async {
    _usuarioId = usuarioId;
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('progreso_$usuarioId');
    _progresos.clear();
    if (raw != null) {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      decoded.forEach((key, value) {
        _progresos[key] =
            ProgresoTematica.fromJson(value as Map<String, dynamic>);
      });
    }
    notifyListeners();
  }

  /// Guarda el resultado de un quiz y marca la temática como completada si >= 60%.
  Future<void> guardarResultadoQuiz({
    required String tematicaId,
    required int puntaje,
    required int total,
  }) async {
    final porcentaje = total > 0 ? (puntaje / total) * 100.0 : 0.0;
    _progresos[tematicaId] = ProgresoTematica(
      tematicaId: tematicaId,
      completada: porcentaje >= 60.0,
      puntajeQuiz: porcentaje,
      ultimaVisita: DateTime.now(),
    );
    notifyListeners();

    if (_usuarioId != null) {
      final prefs = await SharedPreferences.getInstance();
      final mapToSave =
          _progresos.map((k, v) => MapEntry(k, v.toJson()));
      await prefs.setString('progreso_$_usuarioId', jsonEncode(mapToSave));
    }
  }
}

