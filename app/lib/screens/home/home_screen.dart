// home_screen.dart
// Pantalla principal con navegación adaptativa:
// - BottomNavigationBar en móvil (ancho < 800px)
// - NavigationRail lateral en web/tablet (ancho >= 800px)

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:dentomax_app/providers/auth_provider.dart';
import 'package:dentomax_app/providers/contenido_provider.dart';
import 'package:dentomax_app/providers/multimedia_provider.dart';
import 'package:dentomax_app/services/api_service.dart';
import 'package:dentomax_app/services/storage_service.dart';
import 'package:dentomax_app/screens/home/home_tab.dart';
import 'package:dentomax_app/screens/tematicas/tematicas_screen.dart';
import 'package:dentomax_app/screens/multimedia/multimedia_screen.dart';
import 'package:dentomax_app/screens/multimedia/intro_video_dialog.dart';
import 'package:dentomax_app/screens/perfil/perfil_screen.dart';
import 'package:dentomax_app/widgets/pwa_install_prompt.dart';

/// Widget principal de la aplicación tras el login.
/// Gestiona la navegación entre los 4 tabs principales.
class HomeScreen extends StatefulWidget {
  /// Índice del tab inicial (0: Inicio, 1: Temáticas, 2: Multimedia, 3: Perfil)
  final int initialIndex;

  const HomeScreen({super.key, this.initialIndex = 0});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  late int _selectedIndex;
  bool _introVerificado = false;

  /// Lista de destinos de navegación (label + ícono)
  static const List<_NavDestination> _destinations = [
    _NavDestination(
      label: 'Inicio',
      icon: Icons.home_outlined,
      selectedIcon: Icons.home,
    ),
    _NavDestination(
      label: 'Temáticas',
      icon: Icons.menu_book_outlined,
      selectedIcon: Icons.menu_book,
    ),
    _NavDestination(
      label: 'Multimedia',
      icon: Icons.play_circle_outline,
      selectedIcon: Icons.play_circle,
    ),
    _NavDestination(
      label: 'Mi Perfil',
      icon: Icons.person_outline,
      selectedIcon: Icons.person,
    ),
  ];

  /// Pantallas correspondientes a cada tab
  static const List<Widget> _screens = [
    HomeTab(),
    TematicasScreen(),
    MultimediaScreen(),
    PerfilScreen(),
  ];

  @override
  void initState() {
    super.initState();
    _selectedIndex = widget.initialIndex;
    // Escucha eventos de ciclo de vida (iOS / Android / Web)
    WidgetsBinding.instance.addObserver(this);
    // Verifica en el primer ingreso si corresponde mostrar el video introductorio (CU-07)
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _verificarVideoIntroductorio().then((_) {
        if (mounted) PwaInstallPrompt.ofrecer(context);
      });
    });
  }

  /// Muestra automáticamente el único video global introductorio solo la primera vez
  /// que el usuario ingresa a la app; en ingresos posteriores no vuelve a mostrarse.
  Future<void> _verificarVideoIntroductorio() async {
    if (_introVerificado || !mounted) return;
    _introVerificado = true;

    final userId = context.read<AuthProvider>().usuario?.id;
    if (userId == null || userId.isEmpty) return;

    // 1. Verificar estado local (SharedPreferences)
    final vistoLocal = await StorageService.instance.getIntroVisto(userId);
    if (vistoLocal) return;

    // 2. Verificar estado persistido en PostgreSQL/FastAPI (multi-dispositivo/navegador)
    final vistoRemoto = await ApiService.instance.getIntroVisto(userId);
    if (vistoRemoto) {
      await StorageService.instance.saveIntroVisto(userId);
      return;
    }

    if (!mounted) return;

    // 3. Cargar videos y buscar el único video global introductorio
    final multimedia = context.read<MultimediaProvider>();
    if (multimedia.videos.isEmpty) {
      await multimedia.cargarVideos();
    }
    final videoIntro = multimedia.videoIntroductorio;
    if (videoIntro == null || !mounted) return;

    // 4. Reproducir en diálogo modal y registrar que ya fue mostrado
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => IntroVideoDialog(video: videoIntro),
    );

    await StorageService.instance.saveIntroVisto(userId);
    await ApiService.instance.marcarIntroVisto(userId);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Al volver la app a primer plano (iOS/Android), refresca si el TTL venció.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) {
      context.read<ContenidoProvider>().refrescarSiNecesario();
      context.read<MultimediaProvider>().refrescarSiNecesario();
    }
  }

  /// Fuerza la actualización inmediata de temáticas, radiografías y videos.
  Future<void> _refrescarTodo() async {
    await Future.wait([
      context.read<ContenidoProvider>().cargarTematicas(silencioso: true),
      context.read<MultimediaProvider>().cargarVideos(silencioso: true),
    ]);
  }

  /// Cambia el tab activo y dispara refresco silencioso si venció el TTL.
  void _onDestinationSelected(int index) {
    setState(() {
      _selectedIndex = index;
    });
    context.read<ContenidoProvider>().refrescarSiNecesario();
    context.read<MultimediaProvider>().refrescarSiNecesario();
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        // Determinar si usar layout web (NavigationRail) o móvil (BottomNav)
        final bool isWide = constraints.maxWidth >= 800;

        if (isWide) {
          return _buildWideLayout(context);
        } else {
          return _buildNarrowLayout(context);
        }
      },
    );
  }

  /// Layout para pantallas anchas (web/tablet): NavigationRail lateral
  Widget _buildWideLayout(BuildContext context) {
    return Scaffold(
      appBar: _buildAppBar(context),
      body: Row(
        children: [
          // NavigationRail lateral
          NavigationRail(
            backgroundColor: const Color(0xFF141414), // superficie
            selectedIndex: _selectedIndex,
            onDestinationSelected: _onDestinationSelected,
            labelType: NavigationRailLabelType.all,
            selectedIconTheme: const IconThemeData(color: Color(0xFFC41E3A)),
            selectedLabelTextStyle: const TextStyle(
              color: Color(0xFFC41E3A),
              fontWeight: FontWeight.bold,
            ),
            unselectedIconTheme: IconThemeData(color: Colors.grey[400]),
            unselectedLabelTextStyle: TextStyle(color: Colors.grey[400]),
            destinations: _destinations.map((dest) {
              return NavigationRailDestination(
                icon: Icon(dest.icon),
                selectedIcon: Icon(dest.selectedIcon),
                label: Text(dest.label),
              );
            }).toList(),
          ),
          // Separador vertical
          const VerticalDivider(
            thickness: 1,
            width: 1,
            color: Color(0xFF2a2a2a),
          ),
          // Contenido del tab seleccionado
          Expanded(
            child: _screens[_selectedIndex],
          ),
        ],
      ),
    );
  }

  /// Layout para pantallas estrechas (móvil): BottomNavigationBar
  Widget _buildNarrowLayout(BuildContext context) {
    return Scaffold(
      appBar: _buildAppBar(context),
      body: _screens[_selectedIndex],
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _selectedIndex,
        onTap: _onDestinationSelected,
        type: BottomNavigationBarType.fixed,
        backgroundColor: const Color(0xFF141414),
        selectedItemColor: const Color(0xFFC41E3A),
        unselectedItemColor: Colors.grey[500],
        selectedFontSize: 12,
        unselectedFontSize: 11,
        items: _destinations.map((dest) {
          return BottomNavigationBarItem(
            icon: Icon(dest.icon),
            activeIcon: Icon(dest.selectedIcon),
            label: dest.label,
          );
        }).toList(),
      ),
    );
  }

  /// AppBar compartida: logo "RX DentoMax" en rojo + avatar del usuario
  PreferredSizeWidget _buildAppBar(BuildContext context) {
    return AppBar(
      backgroundColor: const Color(0xFF141414),
      elevation: 0,
      title: const Text(
        'RX DentoMax',
        style: TextStyle(
          color: Color(0xFFC41E3A), // rojo primario
          fontWeight: FontWeight.bold,
          fontSize: 22,
          letterSpacing: 1.2,
        ),
      ),
      actions: [
        // Botón manual de actualización (útil en Flutter Web y móvil)
        Consumer2<ContenidoProvider, MultimediaProvider>(
          builder: (context, contenido, multimedia, _) {
            final actualizando = contenido.isLoading ||
                contenido.isRefreshing ||
                multimedia.isLoading ||
                multimedia.isRefreshing;
            return IconButton(
              tooltip: 'Actualizar contenido',
              onPressed: actualizando ? null : _refrescarTodo,
              icon: actualizando
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Color(0xFFC41E3A),
                      ),
                    )
                  : const Icon(Icons.refresh, color: Colors.white70),
            );
          },
        ),
        // Avatar del usuario con inicial del nombre
        Consumer<AuthProvider>(
          builder: (context, auth, _) {
            final nombre = auth.usuario?.nombre ?? 'U';
            final inicial = nombre.isNotEmpty ? nombre[0].toUpperCase() : 'U';
            return Padding(
              padding: const EdgeInsets.only(right: 16.0),
              child: GestureDetector(
                onTap: () {
                  // Navegar al tab de perfil al tocar el avatar
                  _onDestinationSelected(3);
                },
                child: CircleAvatar(
                  backgroundColor: const Color(0xFFC41E3A),
                  radius: 18,
                  child: Text(
                    inicial,
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                      fontSize: 16,
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}

/// Modelo interno para los destinos de navegación
class _NavDestination {
  final String label;
  final IconData icon;
  final IconData selectedIcon;

  const _NavDestination({
    required this.label,
    required this.icon,
    required this.selectedIcon,
  });
}
