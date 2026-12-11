import hashlib
import os
import re
import unicodedata
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from psycopg2 import errors as pg_errors

from app.database import get_db_connection
from app.schemas import (
    BloqueContenidoCreate,
    BloqueContenidoUpdate,
    EvaluacionCreate,
    EvaluacionUpdate,
    HotspotCreate,
    HotspotUpdate,
    LoginRequest,
    PreguntaCreate,
    PreguntaUpdate,
    RadiografiaCreate,
    RadiografiaUpdate,
    RolCreate,
    RolUpdate,
    TematicaCreate,
    TematicaUpdate,
    UsuarioCreate,
    UsuarioUpdate,
    VideoCreate,
    VideoUpdate,
)

app = FastAPI(
    title="RX DentoMax CMS API",
    description="Backend FastAPI + PostgreSQL para el Sistema de Gestión de Contenido RX DentoMax",
    version="1.0.0",
)

default_origins = [
    "http://localhost:3001",
    "http://127.0.0.1:3001",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8085",
    "http://127.0.0.1:8085",
]
extra_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=default_origins + extra_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def hash_password(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


# =============================================================================
# Salud y Diagnóstico
# =============================================================================
@app.get("/health")
def health_check():
    return {"status": "ok", "service": "rx-dentomax-backend"}


@app.get("/db-check")
def database_check():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT version();")
            version = cur.fetchone()
            cur.execute(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public'
                ORDER BY table_name;
                """
            )
            tables = [row["table_name"] for row in cur.fetchall()]
        return {
            "status": "connected",
            "postgres_version": version["version"],
            "tables_count": len(tables),
            "tables": tables,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error de conexión a PostgreSQL: {exc}")
    finally:
        conn.close()


# =============================================================================
# Autenticación
# =============================================================================
@app.post("/api/auth/login")
def login(payload: LoginRequest):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT u.id, u.nombre, u.email, u.password_hash, u.activo,
                       LOWER(r.nombre) AS rol
                FROM usuario u
                JOIN rol r ON r.id = u.rol_id
                WHERE LOWER(u.email) = LOWER(%s)
                LIMIT 1;
                """,
                (payload.email.strip(),),
            )
            user = cur.fetchone()

        if not user:
            raise HTTPException(status_code=401, detail="Credenciales incorrectas.")
        if not user["activo"]:
            raise HTTPException(status_code=403, detail="Usuario desactivado.")
        if user["password_hash"] != hash_password(payload.password):
            raise HTTPException(status_code=401, detail="Credenciales incorrectas.")

        return {
            "user": {
                "id": str(user["id"]),
                "nombre": user["nombre"],
                "email": user["email"],
                "rol": user["rol"],
            }
        }
    finally:
        conn.close()


@app.post("/api/auth/recuperar")
def recuperar_password(payload: dict):
    email = str(payload.get("email", "")).strip()
    if not email:
        raise HTTPException(status_code=400, detail="Debes ingresar un correo.")
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, activo FROM usuario WHERE LOWER(email) = LOWER(%s) LIMIT 1;",
                (email,),
            )
            user = cur.fetchone()
        if not user:
            raise HTTPException(
                status_code=404,
                detail="No existe una cuenta registrada con ese correo.",
            )
        if not user["activo"]:
            raise HTTPException(
                status_code=403, detail="La cuenta se encuentra desactivada."
            )
        return {
            "ok": True,
            "message": "Solicitud registrada. Contacta al administrador o revisa tu correo institucional.",
        }
    finally:
        conn.close()


# =============================================================================
# Roles, Permisos y Usuarios
# =============================================================================
def _fetch_rol_by_id(cur, rol_id: int):
    cur.execute(
        """
        SELECT r.id, r.nombre, r.descripcion, r.creado_en,
               (SELECT COUNT(*) FROM usuario u WHERE u.rol_id = r.id) AS usuarios_count
        FROM rol r
        WHERE r.id = %s;
        """,
        (rol_id,),
    )
    rol = cur.fetchone()
    if not rol:
        return None
    cur.execute(
        """
        SELECT p.id, p.recurso, p.accion
        FROM permiso p
        JOIN rol_permiso rp ON rp.permiso_id = p.id
        WHERE rp.rol_id = %s
        ORDER BY p.recurso ASC, p.id ASC;
        """,
        (rol_id,),
    )
    permisos = cur.fetchall()
    return {
        "id": rol["id"],
        "nombre": rol["nombre"],
        "descripcion": rol["descripcion"] or "",
        "creado_en": rol["creado_en"].isoformat() if rol["creado_en"] else None,
        "usuarios_count": rol["usuarios_count"],
        "permisos": permisos,
    }


@app.get("/api/permisos")
def list_permisos():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            # Asegurar que el recurso 'multimedia' exista también en bases de datos ya inicializadas
            cur.execute(
                """
                INSERT INTO permiso (recurso, accion) VALUES
                    ('multimedia', 'lectura'),
                    ('multimedia', 'escritura'),
                    ('multimedia', 'borrado')
                ON CONFLICT (recurso, accion) DO NOTHING;
                """
            )
            conn.commit()
            cur.execute(
                "SELECT id, recurso, accion FROM permiso ORDER BY recurso ASC, id ASC;"
            )
            return cur.fetchall()
    finally:
        conn.close()


@app.get("/api/roles")
def list_roles():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM rol ORDER BY id ASC;")
            ids = [row["id"] for row in cur.fetchall()]
            return [_fetch_rol_by_id(cur, rid) for rid in ids]
    finally:
        conn.close()


@app.post("/api/roles", status_code=201)
def create_rol(payload: RolCreate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO rol (nombre, descripcion)
                VALUES (%s, %s)
                RETURNING id;
                """,
                (payload.nombre.strip(), payload.descripcion),
            )
            new_id = cur.fetchone()["id"]
            for pid in payload.permiso_ids:
                cur.execute(
                    """
                    INSERT INTO rol_permiso (rol_id, permiso_id)
                    VALUES (%s, %s)
                    ON CONFLICT DO NOTHING;
                    """,
                    (new_id, pid),
                )
            conn.commit()
            return _fetch_rol_by_id(cur, new_id)
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(status_code=409, detail="Ya existe un rol con ese nombre.")
    finally:
        conn.close()


@app.put("/api/roles/{rol_id}")
def update_rol(rol_id: int, payload: RolUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM rol WHERE id = %s;", (rol_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Rol no encontrado.")

            fields = []
            values = []
            if payload.nombre is not None:
                fields.append("nombre = %s")
                values.append(payload.nombre.strip())
            if payload.descripcion is not None:
                fields.append("descripcion = %s")
                values.append(payload.descripcion)

            if fields:
                values.append(rol_id)
                cur.execute(
                    f"UPDATE rol SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )

            if payload.permiso_ids is not None:
                cur.execute("DELETE FROM rol_permiso WHERE rol_id = %s;", (rol_id,))
                for pid in payload.permiso_ids:
                    cur.execute(
                        """
                        INSERT INTO rol_permiso (rol_id, permiso_id)
                        VALUES (%s, %s)
                        ON CONFLICT DO NOTHING;
                        """,
                        (rol_id, pid),
                    )
            conn.commit()
            return _fetch_rol_by_id(cur, rol_id)
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(status_code=409, detail="Ya existe un rol con ese nombre.")
    finally:
        conn.close()


@app.delete("/api/roles/{rol_id}")
def delete_rol(rol_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM rol WHERE id = %s RETURNING id;", (rol_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Rol no encontrado.")
            conn.commit()
            return {"deleted": True, "id": deleted["id"]}
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail="No se puede eliminar este rol porque tiene usuarios asignados.",
        )
    finally:
        conn.close()


@app.get("/api/usuarios")
def list_usuarios():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT u.id, u.nombre, u.email, u.activo, u.rol_id,
                       LOWER(r.nombre) AS rol, r.nombre AS rol_nombre,
                       u.creado_en, u.actualizado_en
                FROM usuario u
                JOIN rol r ON r.id = u.rol_id
                ORDER BY u.id ASC;
                """
            )
            return cur.fetchall()
    finally:
        conn.close()


@app.post("/api/usuarios", status_code=201)
def create_usuario(payload: UsuarioCreate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO usuario (rol_id, nombre, email, password_hash, activo)
                VALUES (%s, %s, LOWER(%s), %s, %s)
                RETURNING id;
                """,
                (
                    payload.rol_id,
                    payload.nombre.strip(),
                    payload.email.strip(),
                    hash_password(payload.password),
                    payload.activo,
                ),
            )
            new_id = cur.fetchone()["id"]
            conn.commit()
            cur.execute(
                """
                SELECT u.id, u.nombre, u.email, u.activo, u.rol_id,
                       LOWER(r.nombre) AS rol, r.nombre AS rol_nombre,
                       u.creado_en, u.actualizado_en
                FROM usuario u
                JOIN rol r ON r.id = u.rol_id
                WHERE u.id = %s;
                """,
                (new_id,),
            )
            return cur.fetchone()
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(status_code=409, detail="El correo electrónico ya está registrado.")
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="El rol especificado no existe.")
    finally:
        conn.close()


@app.put("/api/usuarios/{usuario_id}")
def update_usuario(usuario_id: int, payload: UsuarioUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM usuario WHERE id = %s;", (usuario_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Usuario no encontrado.")

            fields = []
            values = []
            if payload.nombre is not None:
                fields.append("nombre = %s")
                values.append(payload.nombre.strip())
            if payload.email is not None:
                fields.append("email = LOWER(%s)")
                values.append(payload.email.strip())
            if payload.rol_id is not None:
                fields.append("rol_id = %s")
                values.append(payload.rol_id)
            if payload.activo is not None:
                fields.append("activo = %s")
                values.append(payload.activo)
            if payload.password:
                fields.append("password_hash = %s")
                values.append(hash_password(payload.password))

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(usuario_id)
                cur.execute(
                    f"UPDATE usuario SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )
                conn.commit()

            cur.execute(
                """
                SELECT u.id, u.nombre, u.email, u.activo, u.rol_id,
                       LOWER(r.nombre) AS rol, r.nombre AS rol_nombre,
                       u.creado_en, u.actualizado_en
                FROM usuario u
                JOIN rol r ON r.id = u.rol_id
                WHERE u.id = %s;
                """,
                (usuario_id,),
            )
            return cur.fetchone()
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(status_code=409, detail="El correo electrónico ya está en uso.")
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="El rol especificado no existe.")
    finally:
        conn.close()


@app.delete("/api/usuarios/{usuario_id}")
def delete_usuario(usuario_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM usuario WHERE id = %s RETURNING id;", (usuario_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Usuario no encontrado.")
            conn.commit()
            return {"deleted": True, "id": deleted["id"]}
    finally:
        conn.close()


# =============================================================================
# Temáticas e Información Educativa
# =============================================================================
def _normalize_tematica_name(text: str) -> str:
    """Normaliza un nombre ignorando mayúsculas/minúsculas, acentos y caracteres especiales."""
    nfd = unicodedata.normalize("NFD", text.strip().lower())
    without_accents = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", "", without_accents)


def _assert_unique_tematica_name(cur, nombre: str, exclude_id: int | None = None):
    """Valida unicidad case-insensitive, accent-insensitive y sin caracteres especiales (CU-CMS-01.E1)."""
    target = _normalize_tematica_name(nombre)
    if exclude_id is None:
        cur.execute("SELECT id, nombre FROM tematica;")
    else:
        cur.execute("SELECT id, nombre FROM tematica WHERE id <> %s;", (exclude_id,))
    for row in cur.fetchall():
        if _normalize_tematica_name(row["nombre"]) == target:
            raise HTTPException(
                status_code=409,
                detail="Restricción (CU-CMS-01.E1): Ya existe una temática con ese nombre.",
            )


def _fetch_tematica_by_id(cur, tematica_id: int):
    cur.execute(
        """
        SELECT id, nombre, descripcion, orden_aparicion, creado_en, actualizado_en
        FROM tematica
        WHERE id = %s;
        """,
        (tematica_id,),
    )
    t = cur.fetchone()
    if not t:
        return None
    cur.execute(
        """
        SELECT id, titulo, contenido, orden
        FROM informacion_tematica
        WHERE tematica_id = %s
        ORDER BY orden ASC, id ASC
        LIMIT 1;
        """,
        (tematica_id,),
    )
    info = cur.fetchone()
    return {
        "id": str(t["id"]),
        "nombre": t["nombre"],
        "descripcionBreve": t["descripcion"] or "",
        "ordenAparicion": t["orden_aparicion"],
        "creadoEn": t["creado_en"].isoformat() if t["creado_en"] else "",
        "informacion": (
            {
                "tituloBloque": info["titulo"],
                "contenidoEducativo": info["contenido"],
            }
            if info
            else None
        ),
    }


@app.get("/api/tematicas")
def list_tematicas():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id FROM tematica
                ORDER BY orden_aparicion ASC, id ASC;
                """
            )
            ids = [row["id"] for row in cur.fetchall()]
            return [_fetch_tematica_by_id(cur, tid) for tid in ids]
    finally:
        conn.close()


@app.get("/api/tematicas/{tematica_id}")
def get_tematica(tematica_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            item = _fetch_tematica_by_id(cur, tematica_id)
            if not item:
                raise HTTPException(status_code=404, detail="Temática no encontrada.")
            return item
    finally:
        conn.close()


@app.post("/api/tematicas", status_code=201)
def create_tematica(payload: TematicaCreate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _assert_unique_tematica_name(cur, payload.nombre)
            cur.execute(
                """
                INSERT INTO tematica (nombre, descripcion, orden_aparicion)
                VALUES (%s, %s, %s)
                RETURNING id;
                """,
                (payload.nombre.strip(), payload.descripcionBreve, payload.ordenAparicion),
            )
            new_id = cur.fetchone()["id"]

            if payload.informacion:
                cur.execute(
                    """
                    INSERT INTO informacion_tematica (tematica_id, titulo, contenido, orden)
                    VALUES (%s, %s, %s, 1);
                    """,
                    (
                        new_id,
                        payload.informacion.tituloBloque.strip(),
                        payload.informacion.contenidoEducativo.strip(),
                    ),
                )
            conn.commit()
            return _fetch_tematica_by_id(cur, new_id)
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail="Restricción (CU-CMS-01.E1): Ya existe una temática con ese nombre.",
        )
    finally:
        conn.close()


@app.put("/api/tematicas/{tematica_id}")
def update_tematica(tematica_id: int, payload: TematicaUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM tematica WHERE id = %s;", (tematica_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Temática no encontrada.")

            fields = []
            values = []
            if payload.nombre is not None:
                _assert_unique_tematica_name(cur, payload.nombre, exclude_id=tematica_id)
                fields.append("nombre = %s")
                values.append(payload.nombre.strip())
            if payload.descripcionBreve is not None:
                fields.append("descripcion = %s")
                values.append(payload.descripcionBreve)
            if payload.ordenAparicion is not None:
                fields.append("orden_aparicion = %s")
                values.append(payload.ordenAparicion)

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(tematica_id)
                cur.execute(
                    f"UPDATE tematica SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )

            if payload.informacion is not None:
                cur.execute(
                    "SELECT id FROM informacion_tematica WHERE tematica_id = %s ORDER BY orden ASC, id ASC LIMIT 1;",
                    (tematica_id,),
                )
                existing_info = cur.fetchone()
                if existing_info:
                    cur.execute(
                        """
                        UPDATE informacion_tematica
                        SET titulo = %s, contenido = %s, actualizado_en = CURRENT_TIMESTAMP
                        WHERE id = %s;
                        """,
                        (
                            payload.informacion.tituloBloque.strip(),
                            payload.informacion.contenidoEducativo.strip(),
                            existing_info["id"],
                        ),
                    )
                else:
                    cur.execute(
                        """
                        INSERT INTO informacion_tematica (tematica_id, titulo, contenido, orden)
                        VALUES (%s, %s, %s, 1);
                        """,
                        (
                            tematica_id,
                            payload.informacion.tituloBloque.strip(),
                            payload.informacion.contenidoEducativo.strip(),
                        ),
                    )
            conn.commit()
            return _fetch_tematica_by_id(cur, tematica_id)
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail="Restricción (CU-CMS-01.E1): Ya existe una temática con ese nombre.",
        )
    finally:
        conn.close()


@app.delete("/api/tematicas/{tematica_id}")
def delete_tematica(tematica_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM tematica WHERE id = %s RETURNING id;", (tematica_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Temática no encontrada.")
            conn.commit()
            return {"deleted": True, "id": str(deleted["id"])}
    finally:
        conn.close()


# =============================================================================
# Contenido (Bloques de Información de Temática — informacion_tematica)
# =============================================================================
@app.get("/api/informacion-tematica")
def list_informacion_tematica(tematica_id: int | None = None):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            if tematica_id is not None:
                cur.execute(
                    """
                    SELECT it.id, it.tematica_id, t.nombre AS tematica_nombre,
                           it.titulo, it.contenido, it.orden, it.creado_en, it.actualizado_en
                    FROM informacion_tematica it
                    JOIN tematica t ON t.id = it.tematica_id
                    WHERE it.tematica_id = %s
                    ORDER BY it.orden ASC, it.id ASC;
                    """,
                    (tematica_id,),
                )
            else:
                cur.execute(
                    """
                    SELECT it.id, it.tematica_id, t.nombre AS tematica_nombre,
                           it.titulo, it.contenido, it.orden, it.creado_en, it.actualizado_en
                    FROM informacion_tematica it
                    JOIN tematica t ON t.id = it.tematica_id
                    ORDER BY t.orden_aparicion ASC, it.orden ASC, it.id ASC;
                    """
                )
            return cur.fetchall()
    finally:
        conn.close()


@app.post("/api/informacion-tematica", status_code=201)
def create_informacion_tematica(payload: BloqueContenidoCreate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO informacion_tematica (tematica_id, titulo, contenido, orden)
                VALUES (%s, %s, %s, %s)
                RETURNING id;
                """,
                (
                    payload.tematica_id,
                    payload.titulo.strip(),
                    payload.contenido.strip(),
                    payload.orden,
                ),
            )
            new_id = cur.fetchone()["id"]
            conn.commit()
            cur.execute(
                """
                SELECT it.id, it.tematica_id, t.nombre AS tematica_nombre,
                       it.titulo, it.contenido, it.orden, it.creado_en, it.actualizado_en
                FROM informacion_tematica it
                JOIN tematica t ON t.id = it.tematica_id
                WHERE it.id = %s;
                """,
                (new_id,),
            )
            return cur.fetchone()
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="El módulo/temática especificado no existe.")
    finally:
        conn.close()


@app.put("/api/informacion-tematica/{bloque_id}")
def update_informacion_tematica(bloque_id: int, payload: BloqueContenidoUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM informacion_tematica WHERE id = %s;", (bloque_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Bloque de contenido no encontrado.")

            fields = []
            values = []
            if payload.tematica_id is not None:
                fields.append("tematica_id = %s")
                values.append(payload.tematica_id)
            if payload.titulo is not None:
                fields.append("titulo = %s")
                values.append(payload.titulo.strip())
            if payload.contenido is not None:
                fields.append("contenido = %s")
                values.append(payload.contenido.strip())
            if payload.orden is not None:
                fields.append("orden = %s")
                values.append(payload.orden)

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(bloque_id)
                cur.execute(
                    f"UPDATE informacion_tematica SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )
                conn.commit()

            cur.execute(
                """
                SELECT it.id, it.tematica_id, t.nombre AS tematica_nombre,
                       it.titulo, it.contenido, it.orden, it.creado_en, it.actualizado_en
                FROM informacion_tematica it
                JOIN tematica t ON t.id = it.tematica_id
                WHERE it.id = %s;
                """,
                (bloque_id,),
            )
            return cur.fetchone()
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="El módulo/temática especificado no existe.")
    finally:
        conn.close()


@app.delete("/api/informacion-tematica/{bloque_id}")
def delete_informacion_tematica(bloque_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM informacion_tematica WHERE id = %s RETURNING id;",
                (bloque_id,),
            )
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Bloque de contenido no encontrado.")
            conn.commit()
            return {"deleted": True, "id": deleted["id"]}
    finally:
        conn.close()


# =============================================================================
# Multimedia: Radiografías y Hotspots
# =============================================================================
HOTSPOT_COLORS = ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899"]
_hotspot_schema_ready = False


def _ensure_hotspot_schema(cur, conn):
    """Asegura de forma idempotente las columnas de área/color en bases ya inicializadas."""
    global _hotspot_schema_ready
    if _hotspot_schema_ready:
        return
    cur.execute(
        """
        ALTER TABLE hotspot ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) NOT NULL DEFAULT 'punto';
        ALTER TABLE hotspot ADD COLUMN IF NOT EXISTS ancho DECIMAL(8, 4) NOT NULL DEFAULT 0;
        ALTER TABLE hotspot ADD COLUMN IF NOT EXISTS alto DECIMAL(8, 4) NOT NULL DEFAULT 0;
        ALTER TABLE hotspot ADD COLUMN IF NOT EXISTS color VARCHAR(20);
        """
    )
    conn.commit()
    _hotspot_schema_ready = True


def _format_hotspot(h, idx: int = 0):
    return {
        "id": str(h["id"]),
        "x": float(h["coord_x"]),
        "y": float(h["coord_y"]),
        "tipo": h.get("tipo") or "punto",
        "ancho": float(h.get("ancho") or 0),
        "alto": float(h.get("alto") or 0),
        "etiqueta": h["nombre"],
        "descripcion": h["descripcion"] or "",
        "color": h.get("color") or HOTSPOT_COLORS[idx % len(HOTSPOT_COLORS)],
    }


def _fetch_radiografia_by_id(cur, rad_id: int):
    cur.execute(
        """
        SELECT r.id, r.tematica_id, r.titulo, r.url_imagen, t.nombre AS tematica_nombre,
               r.creado_en
        FROM radiografia r
        LEFT JOIN tematica t ON t.id = r.tematica_id
        WHERE r.id = %s;
        """,
        (rad_id,),
    )
    r = cur.fetchone()
    if not r:
        return None
    cur.execute(
        """
        SELECT id, nombre, descripcion, coord_x, coord_y, tipo, ancho, alto, color
        FROM hotspot
        WHERE radiografia_id = %s
        ORDER BY id ASC;
        """,
        (rad_id,),
    )
    hotspots = [_format_hotspot(h, idx) for idx, h in enumerate(cur.fetchall())]
    return {
        "id": str(r["id"]),
        "tematicaId": str(r["tematica_id"]),
        "tematicaNombre": r["tematica_nombre"] or "",
        "titulo": r["titulo"] or "Sin título",
        "url": r["url_imagen"],
        "tipo": "periapical",
        "hotspots": hotspots,
    }


@app.get("/api/radiografias")
def list_radiografias():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_hotspot_schema(cur, conn)
            cur.execute("SELECT id FROM radiografia ORDER BY id DESC;")
            ids = [row["id"] for row in cur.fetchall()]
            return [_fetch_radiografia_by_id(cur, rid) for rid in ids]
    finally:
        conn.close()


@app.get("/api/radiografias/{rad_id}")
def get_radiografia(rad_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_hotspot_schema(cur, conn)
            item = _fetch_radiografia_by_id(cur, rad_id)
            if not item:
                raise HTTPException(status_code=404, detail="Radiografía no encontrada.")
            return item
    finally:
        conn.close()


@app.post("/api/radiografias", status_code=201)
def create_radiografia(payload: RadiografiaCreate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_hotspot_schema(cur, conn)
            cur.execute(
                """
                INSERT INTO radiografia (tematica_id, titulo, url_imagen)
                VALUES (%s, %s, %s)
                RETURNING id;
                """,
                (payload.tematica_id, payload.titulo, payload.url_imagen),
            )
            new_id = cur.fetchone()["id"]
            conn.commit()
            return _fetch_radiografia_by_id(cur, new_id)
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="La temática especificada no existe.")
    finally:
        conn.close()


@app.put("/api/radiografias/{rad_id}")
def update_radiografia(rad_id: int, payload: RadiografiaUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_hotspot_schema(cur, conn)
            cur.execute("SELECT id FROM radiografia WHERE id = %s;", (rad_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Radiografía no encontrada.")

            fields = []
            values = []
            if payload.tematica_id is not None:
                fields.append("tematica_id = %s")
                values.append(payload.tematica_id)
            if payload.titulo is not None:
                fields.append("titulo = %s")
                values.append(payload.titulo)
            if payload.url_imagen is not None:
                fields.append("url_imagen = %s")
                values.append(payload.url_imagen)

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(rad_id)
                cur.execute(
                    f"UPDATE radiografia SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )
                conn.commit()
            return _fetch_radiografia_by_id(cur, rad_id)
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="La temática especificada no existe.")
    finally:
        conn.close()


@app.delete("/api/radiografias/{rad_id}")
def delete_radiografia(rad_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM radiografia WHERE id = %s RETURNING id;", (rad_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Radiografía no encontrada.")
            conn.commit()
            return {"deleted": True, "id": str(deleted["id"])}
    finally:
        conn.close()


@app.post("/api/radiografias/{rad_id}/hotspots", status_code=201)
def create_hotspot(rad_id: int, payload: HotspotCreate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_hotspot_schema(cur, conn)
            cur.execute("SELECT id FROM radiografia WHERE id = %s;", (rad_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Radiografía no encontrada.")

            ancho = payload.ancho if payload.tipo == "area" else 0.0
            alto = payload.alto if payload.tipo == "area" else 0.0
            cur.execute(
                """
                INSERT INTO hotspot (radiografia_id, nombre, descripcion, coord_x, coord_y, tipo, ancho, alto, color)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, nombre, descripcion, coord_x, coord_y, tipo, ancho, alto, color;
                """,
                (
                    rad_id,
                    payload.nombre.strip(),
                    payload.descripcion,
                    payload.coord_x,
                    payload.coord_y,
                    payload.tipo,
                    ancho,
                    alto,
                    payload.color,
                ),
            )
            h = cur.fetchone()
            conn.commit()
            return _format_hotspot(h, h["id"])
    finally:
        conn.close()


@app.put("/api/hotspots/{hotspot_id}")
def update_hotspot(hotspot_id: int, payload: HotspotUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_hotspot_schema(cur, conn)
            cur.execute("SELECT id FROM hotspot WHERE id = %s;", (hotspot_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Hotspot no encontrado.")

            fields = []
            values = []
            if payload.nombre is not None:
                fields.append("nombre = %s")
                values.append(payload.nombre.strip())
            if payload.descripcion is not None:
                fields.append("descripcion = %s")
                values.append(payload.descripcion)
            if payload.coord_x is not None:
                fields.append("coord_x = %s")
                values.append(payload.coord_x)
            if payload.coord_y is not None:
                fields.append("coord_y = %s")
                values.append(payload.coord_y)
            if payload.tipo is not None:
                fields.append("tipo = %s")
                values.append(payload.tipo)
            if payload.ancho is not None:
                fields.append("ancho = %s")
                values.append(payload.ancho)
            if payload.alto is not None:
                fields.append("alto = %s")
                values.append(payload.alto)
            if payload.color is not None:
                fields.append("color = %s")
                values.append(payload.color)

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(hotspot_id)
                cur.execute(
                    f"UPDATE hotspot SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )
                conn.commit()

            cur.execute(
                "SELECT id, nombre, descripcion, coord_x, coord_y, tipo, ancho, alto, color FROM hotspot WHERE id = %s;",
                (hotspot_id,),
            )
            h = cur.fetchone()
            return _format_hotspot(h, h["id"])
    finally:
        conn.close()


@app.delete("/api/hotspots/{hotspot_id}")
def delete_hotspot(hotspot_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM hotspot WHERE id = %s RETURNING id;", (hotspot_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Hotspot no encontrado.")
            conn.commit()
            return {"deleted": True, "id": str(deleted["id"])}
    finally:
        conn.close()


# =============================================================================
# Multimedia: Videos
# =============================================================================
@app.get("/api/videos")
def list_videos():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT v.id, v.tematica_id, v.titulo, v.url, v.es_global,
                       t.nombre AS tematica_nombre, v.creado_en
                FROM video v
                LEFT JOIN tematica t ON t.id = v.tematica_id
                ORDER BY v.id DESC;
                """
            )
            return cur.fetchall()
    finally:
        conn.close()


_usuario_intro_schema_ready = False


def _ensure_usuario_intro_schema(cur, conn):
    """Asegura de forma idempotente la columna intro_visto en usuario."""
    global _usuario_intro_schema_ready
    if _usuario_intro_schema_ready:
        return
    cur.execute(
        "ALTER TABLE usuario ADD COLUMN IF NOT EXISTS intro_visto BOOLEAN NOT NULL DEFAULT FALSE;"
    )
    conn.commit()
    _usuario_intro_schema_ready = True


@app.get("/api/usuarios/{usuario_id}/intro-visto")
def get_usuario_intro_visto(usuario_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_usuario_intro_schema(cur, conn)
            cur.execute("SELECT intro_visto FROM usuario WHERE id = %s;", (usuario_id,))
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Usuario no encontrado.")
            return {"intro_visto": bool(row["intro_visto"])}
    finally:
        conn.close()


@app.post("/api/usuarios/{usuario_id}/intro-visto")
def mark_usuario_intro_visto(usuario_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            _ensure_usuario_intro_schema(cur, conn)
            cur.execute(
                """
                UPDATE usuario
                SET intro_visto = TRUE, actualizado_en = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id, intro_visto;
                """,
                (usuario_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Usuario no encontrado.")
            conn.commit()
            return {"id": str(row["id"]), "intro_visto": bool(row["intro_visto"])}
    finally:
        conn.close()


@app.post("/api/videos", status_code=201)
def create_video(payload: VideoCreate):
    conn = get_db_connection()
    try:
        tematica_id = None if payload.es_global else payload.tematica_id
        with conn.cursor() as cur:
            if payload.es_global:
                cur.execute(
                    "SELECT id, titulo FROM video WHERE es_global = TRUE LIMIT 1;"
                )
                existing_global = cur.fetchone()
                if existing_global:
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            f"Ya existe un video global introductorio ('{existing_global['titulo']}'). "
                            "Solo puede existir uno; edítalo o elimínalo primero."
                        ),
                    )
            cur.execute(
                """
                INSERT INTO video (tematica_id, titulo, url, es_global)
                VALUES (%s, %s, %s, %s)
                RETURNING id, tematica_id, titulo, url, es_global, creado_en;
                """,
                (tematica_id, payload.titulo.strip(), payload.url.strip(), payload.es_global),
            )
            row = cur.fetchone()
            conn.commit()
            return row
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail="Solo puede existir un único video global introductorio.",
        )
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="La temática especificada no existe.")
    finally:
        conn.close()


@app.put("/api/videos/{video_id}")
def update_video(video_id: int, payload: VideoUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id, es_global FROM video WHERE id = %s;", (video_id,))
            current = cur.fetchone()
            if not current:
                raise HTTPException(status_code=404, detail="Video no encontrado.")

            es_global = payload.es_global if payload.es_global is not None else current["es_global"]
            if es_global:
                cur.execute(
                    "SELECT id, titulo FROM video WHERE es_global = TRUE AND id <> %s LIMIT 1;",
                    (video_id,),
                )
                existing_global = cur.fetchone()
                if existing_global:
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            f"Ya existe un video global introductorio ('{existing_global['titulo']}'). "
                            "Solo puede existir uno; edítalo o elimínalo primero."
                        ),
                    )

            fields = []
            values = []
            if payload.titulo is not None:
                fields.append("titulo = %s")
                values.append(payload.titulo.strip())
            if payload.url is not None:
                fields.append("url = %s")
                values.append(payload.url.strip())
            if payload.es_global is not None:
                fields.append("es_global = %s")
                values.append(payload.es_global)
            if es_global:
                fields.append("tematica_id = NULL")
            elif payload.tematica_id is not None:
                fields.append("tematica_id = %s")
                values.append(payload.tematica_id)

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(video_id)
                cur.execute(
                    f"UPDATE video SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )
                conn.commit()

            cur.execute(
                """
                SELECT v.id, v.tematica_id, v.titulo, v.url, v.es_global,
                       t.nombre AS tematica_nombre, v.creado_en
                FROM video v
                LEFT JOIN tematica t ON t.id = v.tematica_id
                WHERE v.id = %s;
                """,
                (video_id,),
            )
            return cur.fetchone()
    except pg_errors.UniqueViolation:
        conn.rollback()
        raise HTTPException(
            status_code=409,
            detail="Solo puede existir un único video global introductorio.",
        )
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="La temática especificada no existe.")
    finally:
        conn.close()


@app.delete("/api/videos/{video_id}")
def delete_video(video_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM video WHERE id = %s RETURNING id;", (video_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Video no encontrado.")
            conn.commit()
            return {"deleted": True, "id": deleted["id"]}
    finally:
        conn.close()


# =============================================================================
# Evaluaciones, Preguntas y Alternativas
# =============================================================================
def _fetch_evaluacion_by_id(cur, eval_id: int):
    cur.execute(
        """
        SELECT e.id, e.tematica_id, t.nombre AS tematica_nombre,
               e.titulo, e.puntaje_minimo_aprobacion, e.activa, e.creado_en
        FROM evaluacion e
        LEFT JOIN tematica t ON t.id = e.tematica_id
        WHERE e.id = %s;
        """,
        (eval_id,),
    )
    ev = cur.fetchone()
    if not ev:
        return None
    cur.execute(
        """
        SELECT id, enunciado, orden
        FROM pregunta
        WHERE evaluacion_id = %s
        ORDER BY orden ASC, id ASC;
        """,
        (eval_id,),
    )
    preguntas = []
    for p in cur.fetchall():
        cur.execute(
            """
            SELECT id, texto, es_correcta
            FROM alternativa
            WHERE pregunta_id = %s
            ORDER BY id ASC;
            """,
            (p["id"],),
        )
        alts = cur.fetchall()
        preguntas.append(
            {
                "id": p["id"],
                "enunciado": p["enunciado"],
                "orden": p["orden"],
                "alternativas": alts,
            }
        )
    return {
        "id": ev["id"],
        "tematica_id": ev["tematica_id"],
        "tematica_nombre": ev["tematica_nombre"] or "",
        "titulo": ev["titulo"],
        "puntaje_minimo_aprobacion": float(ev["puntaje_minimo_aprobacion"]),
        "activa": ev["activa"],
        "preguntas": preguntas,
    }


@app.get("/api/evaluaciones")
def list_evaluaciones():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM evaluacion ORDER BY id DESC;")
            ids = [row["id"] for row in cur.fetchall()]
            return [_fetch_evaluacion_by_id(cur, eid) for eid in ids]
    finally:
        conn.close()


@app.post("/api/evaluaciones", status_code=201)
def create_evaluacion(payload: EvaluacionCreate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO evaluacion (tematica_id, titulo, puntaje_minimo_aprobacion, activa)
                VALUES (%s, %s, %s, %s)
                RETURNING id;
                """,
                (
                    payload.tematica_id,
                    payload.titulo.strip(),
                    payload.puntaje_minimo_aprobacion,
                    payload.activa,
                ),
            )
            new_id = cur.fetchone()["id"]
            conn.commit()
            return _fetch_evaluacion_by_id(cur, new_id)
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="La temática especificada no existe.")
    finally:
        conn.close()


@app.put("/api/evaluaciones/{eval_id}")
def update_evaluacion(eval_id: int, payload: EvaluacionUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM evaluacion WHERE id = %s;", (eval_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Evaluación no encontrada.")

            fields = []
            values = []
            if payload.tematica_id is not None:
                fields.append("tematica_id = %s")
                values.append(payload.tematica_id)
            if payload.titulo is not None:
                fields.append("titulo = %s")
                values.append(payload.titulo.strip())
            if payload.puntaje_minimo_aprobacion is not None:
                fields.append("puntaje_minimo_aprobacion = %s")
                values.append(payload.puntaje_minimo_aprobacion)
            if payload.activa is not None:
                fields.append("activa = %s")
                values.append(payload.activa)

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(eval_id)
                cur.execute(
                    f"UPDATE evaluacion SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )
                conn.commit()
            return _fetch_evaluacion_by_id(cur, eval_id)
    except pg_errors.ForeignKeyViolation:
        conn.rollback()
        raise HTTPException(status_code=400, detail="La temática especificada no existe.")
    finally:
        conn.close()


@app.delete("/api/evaluaciones/{eval_id}")
def delete_evaluacion(eval_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM evaluacion WHERE id = %s RETURNING id;", (eval_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Evaluación no encontrada.")
            conn.commit()
            return {"deleted": True, "id": deleted["id"]}
    finally:
        conn.close()


@app.post("/api/evaluaciones/{eval_id}/preguntas", status_code=201)
def create_pregunta(eval_id: int, payload: PreguntaCreate):
    if not any(a.es_correcta for a in payload.alternativas):
        raise HTTPException(
            status_code=400,
            detail="Toda pregunta debe tener al menos una alternativa correcta.",
        )

    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM evaluacion WHERE id = %s;", (eval_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Evaluación no encontrada.")

            cur.execute(
                """
                INSERT INTO pregunta (evaluacion_id, enunciado, orden)
                VALUES (%s, %s, %s)
                RETURNING id;
                """,
                (eval_id, payload.enunciado.strip(), payload.orden),
            )
            pregunta_id = cur.fetchone()["id"]

            for alt in payload.alternativas:
                cur.execute(
                    """
                    INSERT INTO alternativa (pregunta_id, texto, es_correcta)
                    VALUES (%s, %s, %s);
                    """,
                    (pregunta_id, alt.texto.strip(), alt.es_correcta),
                )
            conn.commit()
            return _fetch_evaluacion_by_id(cur, eval_id)
    finally:
        conn.close()


@app.put("/api/preguntas/{pregunta_id}")
def update_pregunta(pregunta_id: int, payload: PreguntaUpdate):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id, evaluacion_id FROM pregunta WHERE id = %s;", (pregunta_id,))
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Pregunta no encontrada.")

            if payload.alternativas is not None and not any(a.es_correcta for a in payload.alternativas):
                raise HTTPException(
                    status_code=400,
                    detail="Toda pregunta debe tener al menos una alternativa correcta.",
                )

            fields = []
            values = []
            if payload.enunciado is not None:
                fields.append("enunciado = %s")
                values.append(payload.enunciado.strip())
            if payload.orden is not None:
                fields.append("orden = %s")
                values.append(payload.orden)

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(pregunta_id)
                cur.execute(
                    f"UPDATE pregunta SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )

            if payload.alternativas is not None:
                cur.execute("DELETE FROM alternativa WHERE pregunta_id = %s;", (pregunta_id,))
                for alt in payload.alternativas:
                    cur.execute(
                        """
                        INSERT INTO alternativa (pregunta_id, texto, es_correcta)
                        VALUES (%s, %s, %s);
                        """,
                        (pregunta_id, alt.texto.strip(), alt.es_correcta),
                    )

            conn.commit()
            return _fetch_evaluacion_by_id(cur, row["evaluacion_id"])
    finally:
        conn.close()


@app.delete("/api/preguntas/{pregunta_id}")
def delete_pregunta(pregunta_id: int):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM pregunta WHERE id = %s RETURNING id;", (pregunta_id,))
            deleted = cur.fetchone()
            if not deleted:
                raise HTTPException(status_code=404, detail="Pregunta no encontrada.")
            conn.commit()
            return {"deleted": True, "id": deleted["id"]}
    finally:
        conn.close()


# =============================================================================
# Analíticas (conteos reales desde PostgreSQL)
# =============================================================================
@app.get("/api/analiticas/resumen")
def analiticas_resumen():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS total FROM usuario;")
            total_usuarios = cur.fetchone()["total"]
            cur.execute("SELECT COUNT(*) AS total FROM usuario WHERE activo = TRUE;")
            usuarios_activos = cur.fetchone()["total"]
            cur.execute("SELECT COUNT(*) AS total FROM tematica;")
            total_tematicas = cur.fetchone()["total"]
            cur.execute("SELECT COUNT(*) AS total FROM radiografia;")
            total_radiografias = cur.fetchone()["total"]
            cur.execute("SELECT COUNT(*) AS total FROM hotspot;")
            total_hotspots = cur.fetchone()["total"]
            cur.execute("SELECT COUNT(*) AS total FROM evaluacion;")
            total_evaluaciones = cur.fetchone()["total"]
            cur.execute("SELECT COUNT(*) AS total FROM pregunta;")
            total_preguntas = cur.fetchone()["total"]

        return {
            "totalUsuarios": total_usuarios,
            "usuariosActivos": usuarios_activos,
            "totalTematicas": total_tematicas,
            "totalRadiografias": total_radiografias,
            "totalHotspots": total_hotspots,
            "totalEvaluaciones": total_evaluaciones,
            "totalPreguntas": total_preguntas,
        }
    finally:
        conn.close()
