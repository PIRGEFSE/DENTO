// lib/models/tematica_model.dart
// Modelo que representa una unidad temática de Anatomía Radiográfica Maxilofacial.

import 'radiografia_model.dart';
import 'evaluacion_model.dart';

/// Bloque de información educativa asociada a una temática.
class InformacionTematica {
  final String tituloBloque;
  final String contenidoEducativo;

  const InformacionTematica({
    required this.tituloBloque,
    required this.contenidoEducativo,
  });

  factory InformacionTematica.fromJson(Map<String, dynamic> json) {
    return InformacionTematica(
      tituloBloque: json['tituloBloque'] as String? ?? '',
      contenidoEducativo: json['contenidoEducativo'] as String? ?? '',
    );
  }
}

/// Unidad temática principal de RX DentoMax.
class Tematica {
  final String id;
  final String nombre;
  final String? descripcionBreve;
  final int ordenAparicion;
  final InformacionTematica? informacion;
  final List<Radiografia> radiografias;
  final List<Evaluacion> evaluaciones;

  const Tematica({
    required this.id,
    required this.nombre,
    this.descripcionBreve,
    required this.ordenAparicion,
    this.informacion,
    this.radiografias = const [],
    this.evaluaciones = const [],
  });

  factory Tematica.fromJson(Map<String, dynamic> json) {
    final infoJson = json['informacion'] as Map<String, dynamic>?;
    return Tematica(
      id: json['id'].toString(),
      nombre: json['nombre'] as String? ?? '',
      descripcionBreve: json['descripcionBreve'] as String?,
      ordenAparicion: (json['ordenAparicion'] as num?)?.toInt() ?? 1,
      informacion:
          infoJson != null ? InformacionTematica.fromJson(infoJson) : null,
    );
  }

  Tematica copyWith({
    List<Radiografia>? radiografias,
    List<Evaluacion>? evaluaciones,
  }) {
    return Tematica(
      id: id,
      nombre: nombre,
      descripcionBreve: descripcionBreve,
      ordenAparicion: ordenAparicion,
      informacion: informacion,
      radiografias: radiografias ?? this.radiografias,
      evaluaciones: evaluaciones ?? this.evaluaciones,
    );
  }
}

