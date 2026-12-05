// resultado_screen.dart
// Muestra el puntaje del quiz y la retroalimentación pregunta por pregunta.

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'package:dentomax_app/models/evaluacion_model.dart';
import 'package:dentomax_app/theme/app_theme.dart';

class ResultadoScreen extends StatelessWidget {
  /// Datos enviados desde QuizScreen: puntaje, total, evaluaciones, respuestas.
  final Map<String, dynamic> datos;

  const ResultadoScreen({super.key, required this.datos});

  @override
  Widget build(BuildContext context) {
    final int puntaje = datos['puntaje'] as int? ?? 0;
    final int total = datos['total'] as int? ?? 0;
    final String tematicaId = datos['tematicaId']?.toString() ?? '';
    final List<Evaluacion> evaluaciones =
        (datos['evaluaciones'] as List<dynamic>? ?? []).cast<Evaluacion>();
    final Map<int, int> respuestas =
        (datos['respuestasSeleccionadas'] as Map<int, int>?) ?? {};

    final double porcentaje = total > 0 ? puntaje / total * 100 : 0;
    final bool aprobado = porcentaje >= 60;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Resultado'),
        automaticallyImplyLeading: false,
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              // Resumen del puntaje
              Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: AppTheme.superficie,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.borde),
                ),
                child: Column(
                  children: [
                    Icon(
                      aprobado ? Icons.emoji_events : Icons.menu_book,
                      size: 48,
                      color: aprobado ? AppTheme.exito : AppTheme.advertencia,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      '$puntaje / $total  (${porcentaje.toStringAsFixed(0)}%)',
                      style: const TextStyle(
                          fontSize: 32, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      aprobado
                          ? '¡Aprobado! Excelente trabajo.'
                          : 'Sigue repasando la temática e inténtalo nuevamente.',
                      style: const TextStyle(color: AppTheme.textoSecundario),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),

              // Retroalimentación por pregunta
              for (int i = 0; i < evaluaciones.length; i++)
                _FeedbackTile(
                  numero: i + 1,
                  evaluacion: evaluaciones[i],
                  seleccionada: respuestas[i],
                ),

              const SizedBox(height: 20),
              ElevatedButton(
                onPressed: () => context.go('/quiz/$tematicaId'),
                child: const Text('Reintentar evaluación'),
              ),
              const SizedBox(height: 10),
              OutlinedButton(
                onPressed: () => context.go('/home'),
                child: const Text('Volver al inicio'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Tarjeta con la pregunta, la respuesta del alumno y la correcta.
class _FeedbackTile extends StatelessWidget {
  final int numero;
  final Evaluacion evaluacion;
  final int? seleccionada;

  const _FeedbackTile({
    required this.numero,
    required this.evaluacion,
    required this.seleccionada,
  });

  @override
  Widget build(BuildContext context) {
    final bool correcta =
        seleccionada != null && evaluacion.esCorrecta(seleccionada!);

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.superficie,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: (correcta ? AppTheme.exito : AppTheme.error).withOpacity(0.5),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(correcta ? Icons.check_circle : Icons.cancel,
                  color: correcta ? AppTheme.exito : AppTheme.error, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text('$numero. ${evaluacion.pregunta}',
                    style: const TextStyle(fontWeight: FontWeight.w600)),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (!correcta && seleccionada != null)
            Text('Tu respuesta: ${evaluacion.opciones[seleccionada!]}',
                style: const TextStyle(color: AppTheme.error, fontSize: 13)),
          Text('Respuesta correcta: ${evaluacion.textoRespuestaCorrecta}',
              style: const TextStyle(color: AppTheme.exito, fontSize: 13)),
        ],
      ),
    );
  }
}
