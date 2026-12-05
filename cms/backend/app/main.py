import hashlib
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from psycopg2 import errors as pg_errors

from app.database import get_db_connection
from app.schemas import (
    EvaluacionCreate,
    EvaluacionUpdate,
    HotspotCreate,
    HotspotUpdate,
    LoginRequest,
    PreguntaCreate,
    PreguntaUpdate,
    RadiografiaCreate,
    RadiografiaUpdate,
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8085",
        "http://127.0.0.1:8085",
    ],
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
# Roles y Usuarios
# =============================================================================
@app.get("/api/roles")
def list_roles():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id, nombre, descripcion, creado_en FROM rol ORDER BY id;")
            return cur.fetchall()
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
# Multimedia: Radiografías y Hotspots
# =============================================================================
HOTSPOT_COLORS = ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899"]


def _format_hotspot(h, idx: int = 0):
    return {
        "id": str(h["id"]),
        "x": float(h["coord_x"]),
        "y": float(h["coord_y"]),
        "etiqueta": h["nombre"],
        "descripcion": h["descripcion"] or "",
        "color": HOTSPOT_COLORS[idx % len(HOTSPOT_COLORS)],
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
        SELECT id, nombre, descripcion, coord_x, coord_y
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
            cur.execute("SELECT id FROM radiografia WHERE id = %s;", (rad_id,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Radiografía no encontrada.")

            cur.execute(
                """
                INSERT INTO hotspot (radiografia_id, nombre, descripcion, coord_x, coord_y)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, nombre, descripcion, coord_x, coord_y;
                """,
                (rad_id, payload.nombre.strip(), payload.descripcion, payload.coord_x, payload.coord_y),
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

            if fields:
                fields.append("actualizado_en = CURRENT_TIMESTAMP")
                values.append(hotspot_id)
                cur.execute(
                    f"UPDATE hotspot SET {', '.join(fields)} WHERE id = %s;",
                    tuple(values),
                )
                conn.commit()

            cur.execute(
                "SELECT id, nombre, descripcion, coord_x, coord_y FROM hotspot WHERE id = %s;",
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


@app.post("/api/videos", status_code=201)
def create_video(payload: VideoCreate):
    conn = get_db_connection()
    try:
        tematica_id = None if payload.es_global else payload.tematica_id
        with conn.cursor() as cur:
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
