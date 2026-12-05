// lib/models/progreso_model.dart
// Modelo para registrar el avance y puntaje del alumno por temática.

class ProgresoTematica {
  final String tematicaId;
  final bool completada;
  final double? puntajeQuiz;
  final DateTime? ultimaVisita;

  const ProgresoTematica({
    required this.tematicaId,
    this.completada = false,
    this.puntajeQuiz,
    this.ultimaVisita,
  });

  factory ProgresoTematica.fromJson(Map<String, dynamic> json) {
    return ProgresoTematica(
      tematicaId: json['tematicaId'].toString(),
      completada: json['completada'] as bool? ?? false,
      puntajeQuiz: (json['puntajeQuiz'] as num?)?.toDouble(),
      ultimaVisita: json['ultimaVisita'] != null
          ? DateTime.tryParse(json['ultimaVisita'] as String)
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
        'tematicaId': tematicaId,
        'completada': completada,
        'puntajeQuiz': puntajeQuiz,
        'ultimaVisita': ultimaVisita?.toIso8601String(),
      };
}

