// lib/router/app_router.dart
// Configuración de navegación declarativa (GoRouter) con guard de autenticación.

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'package:dentomax_app/providers/auth_provider.dart';
import 'package:dentomax_app/screens/auth/login_screen.dart';
import 'package:dentomax_app/screens/auth/registro_screen.dart';
import 'package:dentomax_app/screens/auth/recuperar_screen.dart';
import 'package:dentomax_app/screens/home/home_screen.dart';
import 'package:dentomax_app/screens/tematicas/tematica_detail_screen.dart';
import 'package:dentomax_app/screens/visor/visor_radiografico_screen.dart';
import 'package:dentomax_app/screens/quiz/quiz_screen.dart';
import 'package:dentomax_app/screens/quiz/resultado_screen.dart';

/// Rutas públicas (accesibles sin sesión iniciada).
const _rutasPublicas = ['/login', '/registro', '/recuperar'];

/// Crea el [GoRouter] de la app. Se re-evalúa cada vez que cambia [auth].
GoRouter createAppRouter(AuthProvider auth) {
  return GoRouter(
    initialLocation: '/login',
    refreshListenable: auth,

    // Guard: sin sesión → /login; con sesión → fuera de las pantallas de acceso.
    redirect: (context, state) {
      final loc = state.matchedLocation;
      final esPublica = _rutasPublicas.contains(loc);

      if (!auth.isAuthenticated && !esPublica) return '/login';
      if (auth.isAuthenticated && esPublica) return '/home';
      return null;
    },

    routes: [
      GoRoute(path: '/login', builder: (_, __) => const LoginScreen()),
      GoRoute(path: '/registro', builder: (_, __) => const RegistroScreen()),
      GoRoute(path: '/recuperar', builder: (_, __) => const RecuperarScreen()),

      // Menú principal con pestañas (Inicio, Temáticas, Multimedia, Perfil).
      GoRoute(path: '/home', builder: (_, __) => const HomeScreen()),

      // Detalle de temática: información, radiografías y acceso al quiz.
      GoRoute(
        path: '/tematica/:id',
        builder: (_, state) =>
            TematicaDetailScreen(tematicaId: state.pathParameters['id']!),
      ),

      // Visor radiográfico con hotspots (CU-05, CU-06, CU-08).
      GoRoute(
        path: '/visor/:id',
        builder: (_, state) =>
            VisorRadiograficoScreen(radiografiaId: state.pathParameters['id']!),
      ),

      // IMPORTANTE: '/quiz/resultado' debe declararse antes de '/quiz/:id'.
      GoRoute(
        path: '/quiz/resultado',
        builder: (_, state) {
          final extra = (state.extra as Map<String, dynamic>?) ?? {};
          return ResultadoScreen(datos: extra);
        },
      ),
      GoRoute(
        path: '/quiz/:id',
        builder: (_, state) =>
            QuizScreen(tematicaId: state.pathParameters['id']!),
      ),
    ],

    // Pantalla de error para rutas inexistentes.
    errorBuilder: (_, state) => Scaffold(
      body: Center(child: Text('Ruta no encontrada: ${state.uri}')),
    ),
  );
}
