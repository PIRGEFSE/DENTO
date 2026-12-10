from typing import List, Literal, Optional
from pydantic import BaseModel, Field


# --- Auth ---
class LoginRequest(BaseModel):
    email: str
    password: str


# --- Temáticas ---
class InformacionTematicaInput(BaseModel):
    tituloBloque: str = Field(..., min_length=1)
    contenidoEducativo: str = Field(..., min_length=1)


class TematicaCreate(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=200)
    descripcionBreve: Optional[str] = None
    ordenAparicion: int = Field(default=1, ge=1)
    informacion: Optional[InformacionTematicaInput] = None


class TematicaUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=2, max_length=200)
    descripcionBreve: Optional[str] = None
    ordenAparicion: Optional[int] = Field(default=None, ge=1)
    informacion: Optional[InformacionTematicaInput] = None


class BloqueContenidoCreate(BaseModel):
    tematica_id: int
    titulo: str = Field(..., min_length=2, max_length=200)
    contenido: str = Field(..., min_length=3)
    orden: int = Field(default=1, ge=1)


class BloqueContenidoUpdate(BaseModel):
    tematica_id: Optional[int] = None
    titulo: Optional[str] = Field(default=None, min_length=2, max_length=200)
    contenido: Optional[str] = Field(default=None, min_length=3)
    orden: Optional[int] = Field(default=None, ge=1)


# --- Radiografías y Hotspots ---
class RadiografiaCreate(BaseModel):
    tematica_id: int
    titulo: Optional[str] = None
    url_imagen: str


class RadiografiaUpdate(BaseModel):
    tematica_id: Optional[int] = None
    titulo: Optional[str] = None
    url_imagen: Optional[str] = None


class HotspotCreate(BaseModel):
    nombre: str = Field(default="Nuevo Hotspot", max_length=150)
    descripcion: Optional[str] = ""
    coord_x: float
    coord_y: float
    tipo: Literal["punto", "area"] = "punto"
    ancho: float = Field(default=0.0, ge=0, le=100)
    alto: float = Field(default=0.0, ge=0, le=100)
    color: Optional[str] = Field(default=None, max_length=20)


class HotspotUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, max_length=150)
    descripcion: Optional[str] = None
    coord_x: Optional[float] = None
    coord_y: Optional[float] = None
    tipo: Optional[Literal["punto", "area"]] = None
    ancho: Optional[float] = Field(default=None, ge=0, le=100)
    alto: Optional[float] = Field(default=None, ge=0, le=100)
    color: Optional[str] = Field(default=None, max_length=20)


# --- Videos ---
class VideoCreate(BaseModel):
    tematica_id: Optional[int] = None
    titulo: str = Field(..., min_length=2, max_length=200)
    url: str = Field(..., min_length=3, max_length=500)
    es_global: bool = False


class VideoUpdate(BaseModel):
    tematica_id: Optional[int] = None
    titulo: Optional[str] = Field(default=None, min_length=2, max_length=200)
    url: Optional[str] = Field(default=None, min_length=3, max_length=500)
    es_global: Optional[bool] = None


# --- Evaluaciones, Preguntas y Alternativas ---
class EvaluacionCreate(BaseModel):
    tematica_id: int
    titulo: str = Field(..., min_length=2, max_length=200)
    puntaje_minimo_aprobacion: float = Field(default=60.0, ge=0, le=100)
    activa: bool = True


class EvaluacionUpdate(BaseModel):
    tematica_id: Optional[int] = None
    titulo: Optional[str] = Field(default=None, min_length=2, max_length=200)
    puntaje_minimo_aprobacion: Optional[float] = Field(default=None, ge=0, le=100)
    activa: Optional[bool] = None


class AlternativaInput(BaseModel):
    texto: str = Field(..., min_length=1, max_length=500)
    es_correcta: bool = False


class PreguntaCreate(BaseModel):
    enunciado: str = Field(..., min_length=3)
    orden: int = Field(default=1, ge=1)
    alternativas: List[AlternativaInput] = Field(..., min_length=2)


class PreguntaUpdate(BaseModel):
    enunciado: Optional[str] = Field(default=None, min_length=3)
    orden: Optional[int] = Field(default=None, ge=1)
    alternativas: Optional[List[AlternativaInput]] = None


# --- Usuarios ---
class UsuarioCreate(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=150)
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=4)
    rol_id: int
    activo: bool = True


class UsuarioUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=2, max_length=150)
    email: Optional[str] = Field(default=None, min_length=3, max_length=255)
    password: Optional[str] = Field(default=None, min_length=4)
    rol_id: Optional[int] = None
    activo: Optional[bool] = None


# --- Roles ---
class RolCreate(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=50)
    descripcion: Optional[str] = None
    permiso_ids: List[int] = Field(default_factory=list)


class RolUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=2, max_length=50)
    descripcion: Optional[str] = None
    permiso_ids: Optional[List[int]] = None

