// Servicio principal de API para RX DentoMax.
// Conecta directamente con el backend FastAPI + PostgreSQL en el puerto 8001.

import 'dart:convert';
import 'package:http/http.dart' as http;

/// URL base del backend FastAPI (configurable mediante --dart-define=API_URL=...)
const String _kBaseUrl = String.fromEnvironment(
  'API_URL',
  defaultValue: 'http://localhost:8001/api',
);

/// URL base del CMS que sirve los archivos subidos (radiografías y videos)
const String _kMediaUrl = String.fromEnvironment(
  'MEDIA_URL',
  defaultValue: 'http://localhost:3001',
);

/// [ApiService] es un singleton que centraliza todas las llamadas HTTP.
class ApiService {
  ApiService._internal();
  static final ApiService instance = ApiService._internal();
  factory ApiService() => instance;

  final String baseUrl = _kBaseUrl;

  /// Convierte rutas relativas (/uploads/...) en URLs absolutas del CMS.
  static String resolveMediaUrl(String url) {
    if (url.isEmpty || url.startsWith('http')) return url;
    return '$_kMediaUrl${url.startsWith('/') ? '' : '/'}$url';
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      };

  // ---------------------------------------------------------------------------
  // AUTH
  // ---------------------------------------------------------------------------

  /// Autentica contra FastAPI (POST /api/auth/login).
  /// Adapta la respuesta {'user': {...}} al formato {'token', 'usuario'}.
  Future<Map<String, dynamic>> login(String email, String password) async {
    final uri = Uri.parse('$baseUrl/auth/login');
    final response = await http
        .post(
          uri,
          headers: _headers,
          body: jsonEncode({'email': email, 'password': password}),
        )
        .timeout(const Duration(seconds: 8));

    if (response.statusCode == 200) {
      final data = jsonDecode(response.body) as Map<String, dynamic>;
      final user = data['user'] as Map<String, dynamic>;
      return {
        'token': 'session-${user['id']}-${DateTime.now().millisecondsSinceEpoch}',
        'usuario': user,
      };
    }

    String msg = 'Credenciales incorrectas.';
    try {
      final err = jsonDecode(response.body) as Map<String, dynamic>;
      if (err['detail'] != null) msg = err['detail'].toString();
    } catch (_) {}
    throw Exception(msg);
  }

  /// Registra un nuevo usuario con rol Alumno (POST /api/usuarios).
  Future<Map<String, dynamic>> register(
      String nombre, String email, String password) async {
    // Obtener rol Alumno desde /api/roles
    final rolesRes = await http
        .get(Uri.parse('$baseUrl/roles'), headers: _headers)
        .timeout(const Duration(seconds: 8));

    int alumnoRolId = 3;
    if (rolesRes.statusCode == 200) {
      final roles = jsonDecode(rolesRes.body) as List<dynamic>;
      final alumno = roles.cast<Map<String, dynamic>>().firstWhere(
            (r) => (r['nombre'] as String).toLowerCase() == 'alumno',
            orElse: () => {'id': 3},
          );
      alumnoRolId = (alumno['id'] as num).toInt();
    }

    final response = await http
        .post(
          Uri.parse('$baseUrl/usuarios'),
          headers: _headers,
          body: jsonEncode({
            'nombre': nombre,
            'email': email,
            'password': password,
            'rol_id': alumnoRolId,
            'activo': true,
          }),
        )
        .timeout(const Duration(seconds: 8));

    if (response.statusCode == 201 || response.statusCode == 200) {
      final user = jsonDecode(response.body) as Map<String, dynamic>;
      return {
        'token': 'session-${user['id']}-${DateTime.now().millisecondsSinceEpoch}',
        'usuario': {
          'id': user['id'].toString(),
          'nombre': user['nombre'],
          'email': user['email'],
          'rol': user['rol'] ?? 'alumno',
        },
      };
    }

    String msg = 'Error al registrar usuario.';
    try {
      final err = jsonDecode(response.body) as Map<String, dynamic>;
      if (err['detail'] != null) msg = err['detail'].toString();
    } catch (_) {}
    throw Exception(msg);
  }

  /// Solicita recuperación de contraseña contra FastAPI (POST /api/auth/recuperar).
  Future<String> recuperarPassword(String email) async {
    final response = await http
        .post(
          Uri.parse('$baseUrl/auth/recuperar'),
          headers: _headers,
          body: jsonEncode({'email': email}),
        )
        .timeout(const Duration(seconds: 8));

    if (response.statusCode == 200) {
      final data = jsonDecode(response.body) as Map<String, dynamic>;
      return data['message']?.toString() ?? 'Instrucciones enviadas.';
    }

    String msg = 'No se pudo procesar la solicitud.';
    try {
      final err = jsonDecode(response.body) as Map<String, dynamic>;
      if (err['detail'] != null) msg = err['detail'].toString();
    } catch (_) {}
    throw Exception(msg);
  }

  // ---------------------------------------------------------------------------
  // CONTENIDO (TEMÁTICAS, RADIOGRAFÍAS, VIDEOS, EVALUACIONES)
  // ---------------------------------------------------------------------------

  Future<List<Map<String, dynamic>>> getTematicas() async {
    final response = await http
        .get(Uri.parse('$baseUrl/tematicas'), headers: _headers)
        .timeout(const Duration(seconds: 8));
    if (response.statusCode == 200) {
      final data = jsonDecode(response.body) as List<dynamic>;
      return List<Map<String, dynamic>>.from(data);
    }
    throw Exception('Error al cargar temáticas (${response.statusCode})');
  }

  Future<List<Map<String, dynamic>>> getRadiografias() async {
    final response = await http
        .get(Uri.parse('$baseUrl/radiografias'), headers: _headers)
        .timeout(const Duration(seconds: 8));
    if (response.statusCode == 200) {
      final data = jsonDecode(response.body) as List<dynamic>;
      return List<Map<String, dynamic>>.from(data);
    }
    throw Exception('Error al cargar radiografías (${response.statusCode})');
  }

  Future<List<Map<String, dynamic>>> getVideos() async {
    final response = await http
        .get(Uri.parse('$baseUrl/videos'), headers: _headers)
        .timeout(const Duration(seconds: 8));
    if (response.statusCode == 200) {
      final data = jsonDecode(response.body) as List<dynamic>;
      return List<Map<String, dynamic>>.from(data);
    }
    throw Exception('Error al cargar videos (${response.statusCode})');
  }

  /// Consulta en el backend si el usuario ya visualizó el video introductorio (CU-07).
  Future<bool> getIntroVisto(String usuarioId) async {
    try {
      final response = await http
          .get(Uri.parse('$baseUrl/usuarios/$usuarioId/intro-visto'),
              headers: _headers)
          .timeout(const Duration(seconds: 5));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body) as Map<String, dynamic>;
        return data['intro_visto'] == true;
      }
    } catch (_) {}
    return false;
  }

  /// Registra en el backend que el usuario ya vio/omitió el video introductorio (CU-07).
  Future<void> marcarIntroVisto(String usuarioId) async {
    try {
      await http
          .post(Uri.parse('$baseUrl/usuarios/$usuarioId/intro-visto'),
              headers: _headers)
          .timeout(const Duration(seconds: 5));
    } catch (_) {}
  }

  Future<List<Map<String, dynamic>>> getEvaluaciones() async {
    final response = await http
        .get(Uri.parse('$baseUrl/evaluaciones'), headers: _headers)
        .timeout(const Duration(seconds: 8));
    if (response.statusCode == 200) {
      final data = jsonDecode(response.body) as List<dynamic>;
      return List<Map<String, dynamic>>.from(data);
    }
    throw Exception('Error al cargar evaluaciones (${response.statusCode})');
  }
}
