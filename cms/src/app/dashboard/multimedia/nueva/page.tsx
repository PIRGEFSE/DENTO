'use client';
// Página: /dashboard/multimedia/nueva
// Permite al administrador subir una o múltiples imágenes radiográficas.
// - Con 1 archivo: mantiene el flujo original (formulario único + redirección al editor de hotspots).
// - Con 2 o más archivos: muestra cada imagen encasillada en grilla compacta con sus atributos
//   (Título, Tipo de Radiografía y Temática Asociada) y las persiste todas en PostgreSQL.

import { useState, useRef, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useHotspotsStore } from '@/stores/hotspotsStore';
import { useTematicasStore } from '@/stores/tematicasStore';
import BackLink from '@/components/layout/BackLink';
import { ImageIcon, UploadCloud, X, AlertCircle, Plus } from 'lucide-react';

// ── Esquema de validación para carga individual ──────────────────────────────
const schema = z.object({
  titulo: z.string().min(3, 'El título debe tener al menos 3 caracteres').max(120),
  tipo: z.enum(['periapical', 'panoramica', 'telerradiografia', 'oclusal'], {
    required_error: 'Selecciona el tipo de radiografía',
  }),
  tematicaId: z.string().min(1, 'Debes seleccionar una temática asociada'),
});

type FormData = z.infer<typeof schema>;
type TipoRadiografia = FormData['tipo'];

// ── Estructura de cada archivo en carga múltiple ─────────────────────────────
interface BatchItem {
  localId: string;
  file: File;
  previewUrl: string;
  titulo: string;
  tipo: TipoRadiografia;
  tematicaId: string;
  error?: string;
}

// ── Helpers de UI ────────────────────────────────────────────────────────────
function FieldLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block text-xs font-semibold tracking-widest uppercase text-gray-400 mb-1.5">
      {children} {required && <span style={{ color: '#C41E3A' }}>*</span>}
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="flex items-center gap-1 text-xs mt-1" style={{ color: '#C41E3A' }}>
      <AlertCircle size={11} /> {message}
    </p>
  );
}

function defaultTitleFromFilename(name: string): string {
  return name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/tiff'];
const MAX_MB = 20;

// ── Componente principal ─────────────────────────────────────────────────────
export default function NuevaMultimediaPage() {
  const router = useRouter();
  const { createRadiografia } = useHotspotsStore();
  const { tematicas, fetchTematicas } = useTematicasStore();

  useEffect(() => {
    fetchTematicas();
  }, [fetchTematicas]);

  const [items, setItems] = useState<BatchItem[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const isMultipleMode = items.length > 1;
  const singleItem = items.length === 1 ? items[0] : null;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { tipo: 'periapical' },
  });

  // Limpiar objectURLs al desmontar
  useEffect(() => {
    return () => {
      items.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Procesar uno o múltiples archivos seleccionados (click o drag-and-drop)
  const handleFilesSelected = useCallback(
    (fileList: FileList | File[] | null, append = false) => {
      setFileError(null);
      setUploadError(null);

      if (!fileList || fileList.length === 0) return;

      const filesArray = Array.from(fileList);
      const validItems: BatchItem[] = [];
      const rejectedReasons: string[] = [];

      for (const file of filesArray) {
        if (!ACCEPTED_TYPES.includes(file.type)) {
          rejectedReasons.push(`${file.name}: formato no permitido (use JPG, PNG, WEBP o TIFF).`);
          continue;
        }
        if (file.size > MAX_MB * 1024 * 1024) {
          rejectedReasons.push(`${file.name}: supera los ${MAX_MB} MB permitidos.`);
          continue;
        }

        validItems.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          titulo: defaultTitleFromFilename(file.name),
          tipo: 'periapical',
          tematicaId: '',
        });
      }

      if (rejectedReasons.length > 0) {
        setFileError(rejectedReasons.join(' '));
      }

      if (validItems.length === 0) return;

      setItems((prev) => {
        if (!append) {
          prev.forEach((it) => URL.revokeObjectURL(it.previewUrl));
          return validItems;
        }
        return [...prev, ...validItems];
      });

      // Resetear el input para permitir volver a elegir archivos si se desea
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    []
  );

  // Al quedar exactamente 1 archivo tras quitar otros, sincronizar título/tipo/temática al formulario individual
  const handleRemoveItem = (localId: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((it) => it.localId !== localId);
      if (next.length === 1) {
        setValue('titulo', next[0].titulo);
        setValue('tipo', next[0].tipo);
        setValue('tematicaId', next[0].tematicaId);
      }
      return next;
    });
    setFileError(null);
  };

  const handleUpdateItem = (
    localId: string,
    patch: Partial<Pick<BatchItem, 'titulo' | 'tipo' | 'tematicaId'>>
  ) => {
    setItems((prev) =>
      prev.map((it) =>
        it.localId === localId ? { ...it, ...patch, error: undefined } : it
      )
    );
  };

  // Aplicar una misma temática a todas las imágenes (atajo útil en carga masiva)
  const handleApplyTematicaToAll = (tematicaId: string) => {
    if (!tematicaId) return;
    setItems((prev) =>
      prev.map((it) => ({ ...it, tematicaId, error: undefined }))
    );
  };

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      handleFilesSelected(e.dataTransfer.files, items.length > 0);
    },
    [handleFilesSelected, items.length]
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => e.preventDefault();

  // Helper reutilizable para subir un archivo a /api/multimedia y registrarlo en PostgreSQL
  const uploadSingleFile = async (
    file: File,
    titulo: string,
    tipo: TipoRadiografia,
    tematicaId: string
  ) => {
    const body = new FormData();
    body.append('file', file);
    body.append('titulo', titulo);
    body.append('tipo', tipo);
    body.append('tematicaId', tematicaId);

    const res = await fetch('/api/multimedia', {
      method: 'POST',
      body,
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error ?? `Error al subir ${file.name}.`);
    }

    const nuevaUrl: string = json.radiografia.url;
    return createRadiografia({
      tematica_id: Number(tematicaId),
      titulo,
      url_imagen: nuevaUrl,
    });
  };

  // Flujo actual para 1 solo archivo: guarda y redirige al editor de hotspots
  const onSubmitSingle = async (data: FormData) => {
    if (!singleItem) {
      setFileError('Debes seleccionar una imagen.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const creada = await uploadSingleFile(
        singleItem.file,
        data.titulo.trim(),
        data.tipo,
        data.tematicaId
      );
      router.push(`/dashboard/multimedia/${creada.id}/hotspots`);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con el servidor. Intenta nuevamente.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Flujo de carga múltiple: valida cada casilla, sube todas y vuelve al listado de Multimedia
  const onSubmitMultiple = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    let hasErrors = false;
    const validated = items.map((it) => {
      if (it.titulo.trim().length < 3) {
        hasErrors = true;
        return { ...it, error: 'El título debe tener al menos 3 caracteres.' };
      }
      if (!it.tematicaId) {
        hasErrors = true;
        return { ...it, error: 'Debes seleccionar una temática asociada.' };
      }
      return { ...it, error: undefined };
    });

    if (hasErrors) {
      setItems(validated);
      setUploadError('Completa los campos obligatorios en todas las imágenes antes de guardar.');
      return;
    }

    setIsUploading(true);
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        setUploadProgress(`Subiendo ${i + 1} de ${items.length}...`);
        await uploadSingleFile(
          it.file,
          it.titulo.trim(),
          it.tipo,
          it.tematicaId
        );
      }
      router.push('/dashboard/multimedia');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Error al subir una de las imágenes. Intenta nuevamente.'
      );
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  const iClass =
    'w-full px-4 py-3 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700 transition-all';
  const iCompactClass =
    'w-full px-3 py-2 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-red-700 transition-all';
  const iStyle = { background: '#1e1e1e', border: '1px solid #2a2a2a' };

  return (
    <div className={`${isMultipleMode ? 'max-w-5xl' : 'max-w-2xl'} mx-auto transition-all`}>
      <BackLink href="/dashboard/multimedia" label="Volver a Multimedia" />

      {/* Encabezado */}
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-widest uppercase mb-1" style={{ color: '#C41E3A' }}>
          Gestión de Contenido
        </p>
        <h1 className="text-3xl font-bold text-white">Nueva Multimedia</h1>
        <p className="text-gray-400 text-sm mt-2">
          Carga una o múltiples imágenes radiográficas. Cada archivo se guardará en el servidor
          manteniendo su resolución original para su uso en la app móvil.
        </p>
      </div>

      {/* Input oculto con soporte de selección múltiple */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_TYPES.join(',')}
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files, items.length > 0)}
      />

      {/* ══════════════════════════════════════════════════════════════════════
          MODO MÚLTIPLE (2 o más imágenes): casillas compactas con atributos por imagen
      ══════════════════════════════════════════════════════════════════════ */}
      {isMultipleMode ? (
        <form onSubmit={onSubmitMultiple} className="space-y-6">
          {/* Barra superior de acciones rápidas */}
          <div
            className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ background: '#141414', borderColor: '#1e1e1e' }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
          >
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-sm font-semibold text-white">
                {items.length} imágenes seleccionadas
              </span>
              <span className="text-gray-700">·</span>
              <select
                defaultValue=""
                onChange={(e) => handleApplyTematicaToAll(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs text-gray-300 focus:outline-none focus:ring-1 focus:ring-red-700"
                style={iStyle}
              >
                <option value="">Aplicar temática a todas...</option>
                {tematicas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {String(t.ordenAparicion).padStart(2, '0')} · {t.nombre}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white border transition-colors hover:bg-gray-800 shrink-0"
              style={{ borderColor: '#2a2a2a' }}
            >
              <Plus size={14} />
              Agregar más imágenes
            </button>
          </div>

          {fileError && <FieldError message={fileError} />}

          {/* Grilla encasillada optimizando el espacio */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {items.map((item, idx) => (
              <div
                key={item.localId}
                className="rounded-xl border p-4 flex gap-4 relative"
                style={{
                  background: '#141414',
                  borderColor: item.error ? '#C41E3A' : '#1e1e1e',
                }}
              >
                {/* Botón para quitar esta imagen */}
                <button
                  type="button"
                  onClick={() => handleRemoveItem(item.localId)}
                  title="Quitar imagen"
                  className="absolute top-2.5 right-2.5 p-1 rounded-full text-gray-400 hover:text-white transition-colors"
                  style={{ background: '#1e1e1e' }}
                >
                  <X size={13} />
                </button>

                {/* Columna izquierda: miniatura distinguible + info del archivo */}
                <div className="w-32 shrink-0 flex flex-col gap-1.5">
                  <div
                    className="w-32 h-32 rounded-lg overflow-hidden flex items-center justify-center border"
                    style={{ background: '#0a0a0a', borderColor: '#2a2a2a' }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.titulo || item.file.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <p className="text-[11px] text-gray-400 truncate" title={item.file.name}>
                    #{idx + 1} {item.file.name}
                  </p>
                  <p className="text-[10px] text-gray-600">
                    {(item.file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>

                {/* Columna derecha: atributos propios de esta imagen */}
                <div className="flex-1 min-w-0 space-y-2.5 pr-4">
                  <div>
                    <label className="block text-[10px] font-semibold tracking-widest uppercase text-gray-400 mb-1">
                      Título <span style={{ color: '#C41E3A' }}>*</span>
                    </label>
                    <input
                      value={item.titulo}
                      onChange={(e) =>
                        handleUpdateItem(item.localId, { titulo: e.target.value })
                      }
                      placeholder="Ej. Radiografía Periapical Molar"
                      className={iCompactClass}
                      style={iStyle}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold tracking-widest uppercase text-gray-400 mb-1">
                      Tipo de Radiografía <span style={{ color: '#C41E3A' }}>*</span>
                    </label>
                    <select
                      value={item.tipo}
                      onChange={(e) =>
                        handleUpdateItem(item.localId, {
                          tipo: e.target.value as TipoRadiografia,
                        })
                      }
                      className={iCompactClass}
                      style={iStyle}
                    >
                      <option value="periapical">Periapical</option>
                      <option value="panoramica">Panorámica</option>
                      <option value="telerradiografia">Telerradiografía</option>
                      <option value="oclusal">Oclusal</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold tracking-widest uppercase text-gray-400 mb-1">
                      Temática Asociada <span style={{ color: '#C41E3A' }}>*</span>
                    </label>
                    <select
                      value={item.tematicaId}
                      onChange={(e) =>
                        handleUpdateItem(item.localId, { tematicaId: e.target.value })
                      }
                      className={iCompactClass}
                      style={iStyle}
                    >
                      <option value="">Selecciona una temática...</option>
                      {tematicas.map((t) => (
                        <option key={t.id} value={t.id}>
                          {String(t.ordenAparicion).padStart(2, '0')} · {t.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  {item.error && <FieldError message={item.error} />}
                </div>
              </div>
            ))}
          </div>

          {uploadError && (
            <div
              className="flex items-center gap-2 px-4 py-3 rounded-lg text-sm"
              style={{ background: '#2a0a0a', border: '1px solid #C41E3A33', color: '#ff6b6b' }}
            >
              <AlertCircle size={16} />
              {uploadError}
            </div>
          )}

          {/* Botones de acción */}
          <div className="flex justify-end gap-3 pb-8">
            <button
              type="button"
              onClick={() => router.back()}
              className="px-6 py-2.5 rounded-lg text-sm text-gray-400 border transition-colors hover:text-white"
              style={{ borderColor: '#2a2a2a' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isUploading}
              className="px-6 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: '#ffffff', color: '#000000' }}
            >
              {isUploading
                ? uploadProgress ?? 'Subiendo imágenes…'
                : `Guardar ${items.length} Radiografías`}
            </button>
          </div>
        </form>
      ) : (
        /* ════════════════════════════════════════════════════════════════════
           MODO INDIVIDUAL (0 o 1 imagen): mantiene exactamente el flujo actual
        ════════════════════════════════════════════════════════════════════ */
        <form onSubmit={handleSubmit(onSubmitSingle)} className="space-y-6">
          {/* ── Zona de carga de imagen ───────────────────────────────────── */}
          <div
            className="rounded-xl border p-6 space-y-4"
            style={{ background: '#141414', borderColor: '#1e1e1e' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold text-sm">Imagen Radiográfica</h2>
              {singleItem && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs text-gray-400 hover:text-white flex items-center gap-1 transition-colors"
                >
                  <Plus size={12} /> Agregar más imágenes
                </button>
              )}
            </div>

            {/* Área de drag-and-drop */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              className="relative flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed cursor-pointer transition-colors hover:border-gray-500 p-4"
              style={{
                borderColor: fileError ? '#C41E3A' : '#2a2a2a',
                minHeight: 180,
                background: '#0d0d0d',
              }}
            >
              {singleItem ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={singleItem.previewUrl}
                    alt="Vista previa"
                    className="max-h-48 max-w-full object-contain rounded"
                  />
                  <p className="text-xs text-gray-500">
                    {singleItem.file.name} ·{' '}
                    {(singleItem.file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveItem(singleItem.localId);
                    }}
                    className="absolute top-2 right-2 p-1 rounded-full text-gray-400 hover:text-white transition-colors"
                    style={{ background: '#1e1e1e' }}
                  >
                    <X size={14} />
                  </button>
                </>
              ) : (
                <>
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center"
                    style={{ background: '#1e1e1e' }}
                  >
                    {isUploading ? (
                      <UploadCloud size={22} className="text-gray-400 animate-pulse" />
                    ) : (
                      <ImageIcon size={22} className="text-gray-500" />
                    )}
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-gray-300">
                      Arrastra una o varias imágenes aquí o{' '}
                      <span style={{ color: '#C41E3A' }}>selecciona archivos</span>
                    </p>
                    <p className="text-xs text-gray-600 mt-1">
                      JPG, PNG, WEBP o TIFF · Máx. {MAX_MB} MB por imagen · Resolución original conservada
                    </p>
                  </div>
                </>
              )}
            </div>

            {fileError && <FieldError message={fileError} />}
          </div>

          {/* ── Metadatos de la imagen ────────────────────────────────────── */}
          <div
            className="rounded-xl border p-6 space-y-5"
            style={{ background: '#141414', borderColor: '#1e1e1e' }}
          >
            <h2 className="text-white font-semibold text-sm">Atributos</h2>

            {/* Título */}
            <div>
              <FieldLabel required>Título</FieldLabel>
              <input
                {...register('titulo')}
                placeholder="Ej. Radiografía Periapical Molar Superior"
                className={iClass}
                style={iStyle}
              />
              <FieldError message={errors.titulo?.message} />
            </div>

            {/* Tipo de radiografía */}
            <div>
              <FieldLabel required>Tipo de Radiografía</FieldLabel>
              <select {...register('tipo')} className={iClass} style={iStyle}>
                <option value="periapical">Periapical</option>
                <option value="panoramica">Panorámica</option>
                <option value="telerradiografia">Telerradiografía</option>
                <option value="oclusal">Oclusal</option>
              </select>
              <FieldError message={errors.tipo?.message} />
            </div>

            {/* Temática asociada */}
            <div>
              <FieldLabel required>Temática Asociada</FieldLabel>
              <select {...register('tematicaId')} className={iClass} style={iStyle}>
                <option value="">Selecciona una temática...</option>
                {tematicas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {String(t.ordenAparicion).padStart(2, '0')} · {t.nombre}
                  </option>
                ))}
              </select>
              <FieldError message={errors.tematicaId?.message} />
              <p className="text-xs text-gray-600 mt-1">
                Vincula esta imagen a una temática existente.
              </p>
            </div>
          </div>

          {/* Error global de upload */}
          {uploadError && (
            <div
              className="flex items-center gap-2 px-4 py-3 rounded-lg text-sm"
              style={{ background: '#2a0a0a', border: '1px solid #C41E3A33', color: '#ff6b6b' }}
            >
              <AlertCircle size={16} />
              {uploadError}
            </div>
          )}

          {/* Botones */}
          <div className="flex justify-end gap-3 pb-8">
            <button
              type="button"
              onClick={() => router.back()}
              className="px-6 py-2.5 rounded-lg text-sm text-gray-400 border transition-colors hover:text-white"
              style={{ borderColor: '#2a2a2a' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploading || !singleItem}
              className="px-6 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: '#ffffff', color: '#000000' }}
            >
              {isUploading ? 'Subiendo imagen…' : 'Guardar y Editar Hotspots'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
