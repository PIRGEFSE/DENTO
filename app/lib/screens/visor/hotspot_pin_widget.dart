// hotspot_pin_widget.dart
// Marcador circular tocable superpuesto sobre la radiografía.

import 'package:flutter/material.dart';
import '../../models/models.dart';

class HotspotPin extends StatelessWidget {
  final Hotspot hotspot;
  final bool isSelected;
  final VoidCallback onTap;

  const HotspotPin({
    super.key,
    required this.hotspot,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = hotspot.flutterColor;

    return Tooltip(
      message: hotspot.etiqueta,
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          width: 24,
          height: 24,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: color.withOpacity(isSelected ? 0.45 : 0.25),
            // Círculo rojo resaltando la estructura seleccionada (wireframe 3).
            border: Border.all(color: color, width: isSelected ? 3 : 2),
            boxShadow: isSelected
                ? [BoxShadow(color: color.withOpacity(0.7), blurRadius: 10)]
                : null,
          ),
          child: Center(
            child: Container(
              width: 6,
              height: 6,
              decoration:
                  const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
            ),
          ),
        ),
      ),
    );
  }
}

/// Área rectangular tocable superpuesta sobre la radiografía (hotspot tipo 'area').
class HotspotAreaWidget extends StatelessWidget {
  final Hotspot hotspot;
  final bool isSelected;
  final VoidCallback onTap;

  const HotspotAreaWidget({
    super.key,
    required this.hotspot,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = hotspot.flutterColor;

    return Tooltip(
      message: hotspot.etiqueta,
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          decoration: BoxDecoration(
            color: color.withOpacity(isSelected ? 0.30 : 0.16),
            borderRadius: BorderRadius.circular(4),
            border: Border.all(
              color: color,
              width: isSelected ? 2.5 : 1.8,
            ),
            boxShadow: isSelected
                ? [BoxShadow(color: color.withOpacity(0.55), blurRadius: 10)]
                : null,
          ),
        ),
      ),
    );
  }
}
