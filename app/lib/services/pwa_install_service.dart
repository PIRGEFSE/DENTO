// pwa_install_service.dart
// Puente con window.dentoPwa (definido en web/index.html) para ofrecer
// la instalación de la app en la pantalla de inicio (solo Flutter Web).

import 'dart:js_interop';
import 'dart:js_interop_unsafe';

class PwaInstallService {
  PwaInstallService._();
  static final PwaInstallService instance = PwaInstallService._();

  JSObject? get _pwa {
    final o = globalContext['dentoPwa'];
    return o.isA<JSObject>() ? o as JSObject : null;
  }

  bool _bool(String fn) {
    final p = _pwa;
    if (p == null) return false;
    final r = p.callMethod<JSAny?>(fn.toJS);
    return r.isA<JSBoolean>() && (r as JSBoolean).toDart;
  }

  bool get isStandalone => _bool('isStandalone');
  bool get isIOS => _bool('isIOS');
  bool get isMobile => _bool('isMobile');
  bool get canPrompt => _bool('canPrompt');

  /// Lanza el diálogo nativo de instalación. Retorna 'accepted' | 'dismissed' | 'unavailable'.
  Future<String> prompt() async {
    final p = _pwa;
    if (p == null) return 'unavailable';
    final r = p.callMethod<JSPromise<JSString>>('prompt'.toJS);
    return (await r.toDart).toDart;
  }
}
