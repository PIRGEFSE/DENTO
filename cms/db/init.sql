-- =============================================================================
-- DentoMax XR (RX DentoMax) - Esquema de Base de Datos del CMS
-- Basado en el Diagrama Entidad-Relación (BD CMS.png / PDD pág. 33-34)
-- =============================================================================

-- 1. Módulo de Usuarios, Roles y Control de Acceso (RBAC)
CREATE TABLE IF NOT EXISTS rol (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE,
    descripcion TEXT,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS permiso (
    id SERIAL PRIMARY KEY,
    recurso VARCHAR(100) NOT NULL,
    accion VARCHAR(20) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_permiso_recurso_accion UNIQUE (recurso, accion)
);

CREATE TABLE IF NOT EXISTS rol_permiso (
    rol_id INT NOT NULL REFERENCES rol(id) ON DELETE CASCADE,
    permiso_id INT NOT NULL REFERENCES permiso(id) ON DELETE CASCADE,
    asignado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (rol_id, permiso_id)
);

CREATE TABLE IF NOT EXISTS usuario (
    id SERIAL PRIMARY KEY,
    rol_id INT NOT NULL REFERENCES rol(id) ON DELETE RESTRICT,
    nombre VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    intro_visto BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

-- 2. Módulo de Temáticas e Información Educativa
CREATE TABLE IF NOT EXISTS tematica (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(200) NOT NULL UNIQUE,
    descripcion TEXT,
    orden_aparicion INT NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

CREATE TABLE IF NOT EXISTS informacion_tematica (
    id SERIAL PRIMARY KEY,
    tematica_id INT NOT NULL REFERENCES tematica(id) ON DELETE CASCADE,
    titulo VARCHAR(200) NOT NULL,
    contenido TEXT NOT NULL,
    orden INT NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

-- 3. Módulo de Contenido Multimedia
CREATE TABLE IF NOT EXISTS video (
    id SERIAL PRIMARY KEY,
    tematica_id INT REFERENCES tematica(id) ON DELETE CASCADE,
    titulo VARCHAR(200) NOT NULL,
    url VARCHAR(500) NOT NULL,
    es_global BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

-- Garantiza que solo pueda existir un único video global introductorio (CU-07)
CREATE UNIQUE INDEX IF NOT EXISTS uq_video_unico_global
    ON video (es_global)
    WHERE es_global = TRUE;

CREATE TABLE IF NOT EXISTS radiografia (
    id SERIAL PRIMARY KEY,
    tematica_id INT NOT NULL REFERENCES tematica(id) ON DELETE CASCADE,
    titulo VARCHAR(200),
    url_imagen VARCHAR(500) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hotspot (
    id SERIAL PRIMARY KEY,
    radiografia_id INT NOT NULL REFERENCES radiografia(id) ON DELETE CASCADE,
    nombre VARCHAR(150) NOT NULL,
    descripcion TEXT,
    coord_x DECIMAL(8, 4) NOT NULL,
    coord_y DECIMAL(8, 4) NOT NULL,
    tipo VARCHAR(20) NOT NULL DEFAULT 'punto',
    ancho DECIMAL(8, 4) NOT NULL DEFAULT 0,
    alto DECIMAL(8, 4) NOT NULL DEFAULT 0,
    color VARCHAR(20),
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

-- 4. Módulo de Evaluaciones y Cursos
CREATE TABLE IF NOT EXISTS evaluacion (
    id SERIAL PRIMARY KEY,
    tematica_id INT NOT NULL REFERENCES tematica(id) ON DELETE CASCADE,
    titulo VARCHAR(200) NOT NULL,
    puntaje_minimo_aprobacion DECIMAL(5, 2) NOT NULL,
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pregunta (
    id SERIAL PRIMARY KEY,
    evaluacion_id INT NOT NULL REFERENCES evaluacion(id) ON DELETE CASCADE,
    enunciado TEXT NOT NULL,
    orden INT NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

CREATE TABLE IF NOT EXISTS alternativa (
    id SERIAL PRIMARY KEY,
    pregunta_id INT NOT NULL REFERENCES pregunta(id) ON DELETE CASCADE,
    texto VARCHAR(500) NOT NULL,
    es_correcta BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

CREATE TABLE IF NOT EXISTS curso (
    id SERIAL PRIMARY KEY,
    docente_id INT REFERENCES usuario(id) ON DELETE SET NULL,
    nombre VARCHAR(200) NOT NULL,
    periodo_academico VARCHAR(50) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP
);

CREATE TABLE IF NOT EXISTS curso_alumno (
    curso_id INT NOT NULL REFERENCES curso(id) ON DELETE CASCADE,
    usuario_id INT NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    fecha_matricula TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (curso_id, usuario_id)
);

-- =============================================================================
-- Datos Iniciales (Seed)
-- =============================================================================

-- Roles base (CU-CMS-19)
INSERT INTO rol (nombre, descripcion) VALUES
    ('Administrador', 'Control total sobre la plataforma, usuarios, temáticas, multimedia y evaluaciones.'),
    ('Docente', 'Gestión de contenidos educativos, radiografías, hotspots, evaluaciones y cursos asignados.'),
    ('Alumno', 'Acceso a visualización de temáticas, radiografías y realización de evaluaciones.')
ON CONFLICT (nombre) DO NOTHING;

-- Permisos base
INSERT INTO permiso (recurso, accion) VALUES
    ('tematica', 'lectura'),
    ('tematica', 'escritura'),
    ('tematica', 'borrado'),
    ('curso', 'lectura'),
    ('curso', 'escritura'),
    ('curso', 'borrado'),
    ('evaluacion', 'lectura'),
    ('evaluacion', 'escritura'),
    ('evaluacion', 'borrado'),
    ('usuario', 'lectura'),
    ('usuario', 'escritura'),
    ('usuario', 'borrado'),
    ('multimedia', 'lectura'),
    ('multimedia', 'escritura'),
    ('multimedia', 'borrado')
ON CONFLICT (recurso, accion) DO NOTHING;

-- Asignación de permisos a Administrador (todos)
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id
FROM rol r CROSS JOIN permiso p
WHERE r.nombre = 'Administrador'
ON CONFLICT DO NOTHING;

-- Asignación de permisos a Docente
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id
FROM rol r
JOIN permiso p ON (
    (p.recurso IN ('tematica', 'evaluacion', 'curso', 'multimedia') AND p.accion IN ('lectura', 'escritura', 'borrado'))
    OR (p.recurso = 'usuario' AND p.accion = 'lectura')
)
WHERE r.nombre = 'Docente'
ON CONFLICT DO NOTHING;

-- Asignación de permisos a Alumno
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id
FROM rol r
JOIN permiso p ON p.recurso IN ('tematica', 'evaluacion', 'curso', 'multimedia') AND p.accion = 'lectura'
WHERE r.nombre = 'Alumno'
ON CONFLICT DO NOTHING;

-- Usuarios iniciales (contraseñas demo con hash SHA-256:
-- admin123, docente123, alumno123)
INSERT INTO usuario (rol_id, nombre, email, password_hash, activo)
SELECT id, 'Administrador Sistema', 'admin@utalca.cl',
       '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', TRUE
FROM rol WHERE nombre = 'Administrador'
ON CONFLICT (email) DO NOTHING;

INSERT INTO usuario (rol_id, nombre, email, password_hash, activo)
SELECT id, 'Docente Demo', 'docente@utalca.cl',
       '9228105f4ea40ae4b70fde55ee2caf4495c1f188333c41ef566417ab04819f56', TRUE
FROM rol WHERE nombre = 'Docente'
ON CONFLICT (email) DO NOTHING;

INSERT INTO usuario (rol_id, nombre, email, password_hash, activo)
SELECT id, 'Alumno Demo', 'alumno@utalca.cl',
       'c1042ecc51482cef39f2e89e1273a35074db7f873f1ac6050efd546a9bceefc0', TRUE
FROM rol WHERE nombre = 'Alumno'
ON CONFLICT (email) DO NOTHING;
