// hotspot_info_panel.dart
// Panel lateral/inferior con el nombre y la descripción del hotspot seleccionado.

import 'package:flutter/material.dart';
import '../../models/models.dart';

class HotspotInfoPanel extends StatelessWidget {
  final Hotspot hotspot;
  final VoidCallback onCerrar;

  const HotspotInfoPanel({
    super.key,
    required this.hotspot,
    required this.onCerrar,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      color: const Color(0xFF141414),
      padding: const EdgeInsets.all(20),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Container(
                  width: 12,
                  height: 12,
                  decoration: BoxDecoration(
                      color: hotspot.flutterColor, shape: BoxShape.circle),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    hotspot.etiqueta,
                    style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        color: Colors.white),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close, color: Colors.white70),
                  tooltip: 'Cerrar',
                  onPressed: onCerrar,
                ),
              ],
            ),
            const Divider(height: 24),
            Text(
              hotspot.descripcion.isNotEmpty
                  ? hotspot.descripcion
                  : 'Sin descripción disponible para esta estructura.',
              style: const TextStyle(
                  color: Color(0xFFCCCCCC), fontSize: 15, height: 1.5),
            ),
          ],
        ),
      ),
    );
  }
}
