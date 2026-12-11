'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useHotspotsStore } from '@/stores/hotspotsStore';
import { useTematicasStore } from '@/stores/tematicasStore';
import { useAuthStore } from '@/stores/authStore';
import { apiFetch } from '@/lib/api';
import BackLink from '@/components/layout/BackLink';
import SearchToggle, { matchesSearch } from '@/components/ui/SearchToggle';
import {
  Crosshair,
  ImageIcon,
  Plus,
  Video as VideoIcon,
  Pencil,
  Trash2,
  X,
  Loader2,
  Globe,
  UploadCloud,
  AlertCircle,
} from 'lucide-react';
import type { Radiografia } from '@/types';

interface VideoItem {
  id: number;
  tematica_id: number | null;
  tematica_nombre?: string | null;
  titulo: string;
  url: string;
  es_global: boolean;
}

export default function MultimediaPage() {
  const router = useRouter();
  const {
    radiografias,
    isLoading,
    fetchRadiografias,
    updateRadiografia,
    deleteRadiografia,
  } = useHotspotsStore();
  const { tematicas, fetchTematicas } = useTematicasStore();
  const { user } = useAuthStore();
  const isAdminOrDocente =
    user?.rol === 'administrador' || user?.rol === 'docente';

  const [tab, setTab] = useState<'radiografias' | 'videos'>('radiografias');
  const [searchQuery, setSearchQuery] = useState('');

  // Estado Videos
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);

  // Modal Editar Radiografía
  const [editingRad, setEditingRad] = useState<Radiografia | null>(null);
  const [radTitulo, setRadTitulo] = useState('');
  const [radTematicaId, setRadTematicaId] = useState('');
  const [savingRad, setSavingRad] = useState(false);

  // Modal Nuevo / Editar Video
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [videoTitulo, setVideoTitulo] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoFileError, setVideoFileError] = useState<string | null>(null);
  const [videoEsGlobal, setVideoEsGlobal] = useState(false);
  const [videoTematicaId, setVideoTematicaId] = useState('');
  const [savingVideo, setSavingVideo] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  const ACCEPTED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
  const MAX_VIDEO_MB = 100;

  const loadVideos = async () => {
    setLoadingVideos(true);
    try {
      const data = await apiFetch<VideoItem[]>('/api/videos');
      setVideos(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al cargar videos.'
      );
    } finally {
      setLoadingVideos(false);
    }
  };

  useEffect(() => {
    fetchRadiografias();
    fetchTematicas();
    loadVideos();
  }, [fetchRadiografias, fetchTematicas]);

  // --- Handlers Radiografía ---
  const openEditRad = (r: Radiografia) => {
    setErrorMsg(null);
    setEditingRad(r);
    setRadTitulo(r.titulo);
    setRadTematicaId(r.tematicaId || '');
  };

  const handleSaveRad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRad) return;
    setSavingRad(true);
    setErrorMsg(null);
    try {
      await updateRadiografia(editingRad.id, {
        titulo: radTitulo.trim(),
        tematica_id: radTematicaId ? Number(radTematicaId) : undefined,
      });
      setEditingRad(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al actualizar radiografía.'
      );
    } finally {
      setSavingRad(false);
    }
  };

  const handleDeleteRad = async (id: string) => {
    if (!confirm('¿Eliminar esta radiografía y todos sus hotspots?')) return;
    try {
      await deleteRadiografia(id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al eliminar radiografía.'
      );
    }
  };

  // --- Handlers Video ---
  const handleVideoFileChange = useCallback((file: File | null) => {
    setVideoFileError(null);
    setSelectedVideoFile(null);
    setVideoPreviewUrl(null);

    if (!file) return;

    if (!ACCEPTED_VIDEO_TYPES.includes(file.type)) {
      setVideoFileError('Formato no permitido. Usa MP4, WEBM o MOV.');
      return;
    }

    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setVideoFileError(`El archivo supera los ${MAX_VIDEO_MB} MB permitidos.`);
      return;
    }

    setSelectedVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
  }, []);

  const handleVideoDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0] ?? null;
      handleVideoFileChange(file);
    },
    [handleVideoFileChange]
  );

  const openNewVideo = () => {
    setErrorMsg(null);
    setVideoFileError(null);
    setEditingVideo(null);
    setVideoTitulo('');
    setVideoUrl('');
    setSelectedVideoFile(null);
    setVideoPreviewUrl(null);
    setVideoEsGlobal(false);
    setVideoTematicaId(tematicas[0]?.id || '');
    setVideoModalOpen(true);
  };

  const openEditVideo = (v: VideoItem) => {
    setErrorMsg(null);
    setVideoFileError(null);
    setEditingVideo(v);
    setVideoTitulo(v.titulo);
    setVideoUrl(v.url);
    setSelectedVideoFile(null);
    setVideoPreviewUrl(v.url || null);
    setVideoEsGlobal(v.es_global);
    setVideoTematicaId(v.tematica_id ? String(v.tematica_id) : '');
    setVideoModalOpen(true);
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setVideoFileError(null);
    setErrorMsg(null);

    if (!selectedVideoFile && !videoUrl.trim()) {
      setVideoFileError('Debes seleccionar un archivo de video.');
      return;
    }

    setSavingVideo(true);
    try {
      let finalUrl = videoUrl.trim();

      if (selectedVideoFile) {
        const formData = new FormData();
        formData.append('file', selectedVideoFile);
        const uploadRes = await fetch('/api/videos/upload', {
          method: 'POST',
          body: formData,
        });
        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(uploadJson.error ?? 'Error al subir el video.');
        }
        finalUrl = uploadJson.url;
      }

      const payload = {
        titulo: videoTitulo.trim(),
        url: finalUrl,
        es_global: videoEsGlobal,
        tematica_id:
          videoEsGlobal || !videoTematicaId ? null : Number(videoTematicaId),
      };
      if (editingVideo) {
        await apiFetch(`/api/videos/${editingVideo.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/videos', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setVideoModalOpen(false);
      await loadVideos();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar el video.'
      );
    } finally {
      setSavingVideo(false);
    }
  };

  const handleDeleteVideo = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar este video?')) return;
    try {
      await apiFetch(`/api/videos/${id}`, { method: 'DELETE' });
      await loadVideos();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al eliminar el video.'
      );
    }
  };

  const radiografiasFiltradas = radiografias.filter((r) =>
    matchesSearch(
      searchQuery,
      r.titulo,
      r.tipo,
      ...r.hotspots.flatMap((h) => [h.etiqueta, h.descripcion])
    )
  );

  const videosFiltrados = videos.filter((v) =>
    matchesSearch(
      searchQuery,
      v.titulo,
      v.url,
      v.tematica_nombre,
      v.es_global ? 'global' : ''
    )
  );

  const inputClass =
    'w-full px-4 py-2.5 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700';
  const inputStyle = { background: '#1e1e1e', border: '1px solid #2a2a2a' };

  return (
    <div>
      <BackLink href="/dashboard" />

      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div>
          <p
            className="text-xs font-semibold tracking-widest uppercase mb-1"
            style={{ color: '#C41E3A' }}
          >
            Gestión de Contenido
          </p>
          <h1 className="text-3xl font-bold text-white">Multimedia</h1>
          <p className="text-gray-400 text-sm mt-2">
            Administra videos introductorios, radiografías y sus hotspots anatómicos interactivos.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <SearchToggle
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={
              tab === 'radiografias'
                ? 'Buscar radiografías o hotspots...'
                : 'Buscar videos...'
            }
          />
          {isAdminOrDocente && (
            <>
              {tab === 'radiografias' ? (
                <button
                  onClick={() => router.push('/dashboard/multimedia/nueva')}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black shrink-0"
                  style={{ borderColor: '#C41E3A' }}
                >
                  <Plus size={16} />
                  Nueva Radiografía
                </button>
              ) : (
                <button
                  onClick={openNewVideo}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black shrink-0"
                  style={{ borderColor: '#C41E3A' }}
                >
                  <Plus size={16} />
                  Nuevo Video
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        className="inline-flex rounded-lg p-1 border mb-6"
        style={{ background: '#141414', borderColor: '#2a2a2a' }}
      >
        <button
          onClick={() => setTab('radiografias')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors ${
            tab === 'radiografias'
              ? 'bg-white text-black font-semibold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <ImageIcon size={14} />
          Radiografías ({radiografiasFiltradas.length})
        </button>
        <button
          onClick={() => setTab('videos')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors ${
            tab === 'videos'
              ? 'bg-white text-black font-semibold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <VideoIcon size={14} />
          Videos ({videosFiltrados.length})
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800/40 text-red-400 text-xs">
          {errorMsg}
        </div>
      )}

      {/* TAB RADIOGRAFÍAS */}
      {tab === 'radiografias' && (
        <div className="space-y-3">
          {isLoading && radiografias.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-gray-500 text-sm gap-2">
              <Loader2 size={16} className="animate-spin" /> Cargando radiografías...
            </div>
          ) : (
            radiografiasFiltradas.map((r) => (
              <div
                key={r.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border"
                style={{ background: '#141414', borderColor: '#1e1e1e' }}
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-12 h-12 rounded-lg flex items-center justify-center overflow-hidden shrink-0"
                    style={{ background: '#1e1e1e' }}
                  >
                    {r.url && r.url !== '/placeholder-xray.svg' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={r.url}
                        alt={r.titulo}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon size={18} className="text-gray-500" />
                    )}
                  </div>
                  <div>
                    <p className="text-white font-medium text-sm">{r.titulo}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {r.hotspots.length} hotspot(s)
                      {r.tematicaId ? ` · Temática #${r.tematicaId}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() =>
                      router.push(`/dashboard/multimedia/${r.id}/hotspots`)
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs text-white border transition-colors hover:bg-gray-800"
                    style={{ borderColor: '#2a2a2a' }}
                  >
                    <Crosshair size={12} />
                    Editar Hotspots
                  </button>
                  <button
                    onClick={() => openEditRad(r)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs text-gray-300 border transition-colors hover:bg-gray-800"
                    style={{ borderColor: '#2a2a2a' }}
                  >
                    <Pencil size={12} />
                    Editar
                  </button>
                  <button
                    onClick={() => handleDeleteRad(r.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-colors hover:bg-red-900/20"
                    style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
                  >
                    <Trash2 size={12} />
                    Eliminar
                  </button>
                </div>
              </div>
            ))
          )}

          {!isLoading && radiografiasFiltradas.length === 0 && (
            <div className="text-center py-16 text-gray-600 text-sm">
              {searchQuery
                ? `No se encontraron radiografías para "${searchQuery}".`
                : 'No hay radiografías registradas aún.'}
            </div>
          )}
        </div>
      )}

      {/* TAB VIDEOS */}
      {tab === 'videos' && (
        <div className="space-y-3">
          {loadingVideos && videos.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-gray-500 text-sm gap-2">
              <Loader2 size={16} className="animate-spin" /> Cargando videos...
            </div>
          ) : (
            videosFiltrados.map((v) => (
              <div
                key={v.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border"
                style={{ background: '#141414', borderColor: '#1e1e1e' }}
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: '#1e1e1e' }}
                  >
                    <VideoIcon size={18} className="text-gray-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-white font-medium text-sm">{v.titulo}</p>
                      {v.es_global && (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded"
                          style={{
                            color: '#3B82F6',
                            background: 'rgba(59,130,246,0.12)',
                          }}
                        >
                          <Globe size={10} /> Global
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5 truncate max-w-md">
                      {v.url}
                      {v.tematica_nombre ? ` · ${v.tematica_nombre}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openEditVideo(v)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs text-gray-300 border transition-colors hover:bg-gray-800"
                    style={{ borderColor: '#2a2a2a' }}
                  >
                    <Pencil size={12} />
                    Editar
                  </button>
                  <button
                    onClick={() => handleDeleteVideo(v.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-colors hover:bg-red-900/20"
                    style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
                  >
                    <Trash2 size={12} />
                    Eliminar
                  </button>
                </div>
              </div>
            ))
          )}

          {!loadingVideos && videosFiltrados.length === 0 && (
            <div className="text-center py-16 text-gray-600 text-sm">
              {searchQuery
                ? `No se encontraron videos para "${searchQuery}".`
                : 'No hay videos registrados aún.'}
            </div>
          )}
        </div>
      )}

      {/* MODAL EDITAR RADIOGRAFÍA */}
      {editingRad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="w-full max-w-md rounded-xl border p-6 space-y-5"
            style={{ background: '#141414', borderColor: '#2a2a2a' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Editar Radiografía</h2>
              <button
                onClick={() => setEditingRad(null)}
                className="text-gray-500 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveRad} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Título *
                </label>
                <input
                  value={radTitulo}
                  onChange={(e) => setRadTitulo(e.target.value)}
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Temática Asociada *
                </label>
                <select
                  value={radTematicaId}
                  onChange={(e) => setRadTematicaId(e.target.value)}
                  required
                  className={inputClass}
                  style={inputStyle}
                >
                  <option value="">Selecciona una temática...</option>
                  {tematicas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRad(null)}
                  className="px-4 py-2 rounded-lg text-xs text-gray-400 border hover:text-white"
                  style={{ borderColor: '#2a2a2a' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRad}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-white text-black disabled:opacity-60"
                >
                  {savingRad ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NUEVO / EDITAR VIDEO */}
      {videoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="w-full max-w-md rounded-xl border p-6 space-y-5"
            style={{ background: '#141414', borderColor: '#2a2a2a' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingVideo ? 'Editar Video' : 'Nuevo Video'}
              </h2>
              <button
                onClick={() => setVideoModalOpen(false)}
                className="text-gray-500 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveVideo} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Título *
                </label>
                <input
                  value={videoTitulo}
                  onChange={(e) => setVideoTitulo(e.target.value)}
                  placeholder="Ej. Introducción a Anatomía Maxilofacial"
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Archivo de Video <span style={{ color: '#C41E3A' }}>*</span>
                </label>

                <div
                  onClick={() => videoFileInputRef.current?.click()}
                  onDrop={handleVideoDrop}
                  onDragOver={(e) => e.preventDefault()}
                  className="relative flex flex-col items-center justify-center gap-2.5 rounded-lg border-2 border-dashed cursor-pointer transition-colors hover:border-gray-500 p-4"
                  style={{
                    borderColor: videoFileError ? '#C41E3A' : '#2a2a2a',
                    minHeight: 150,
                    background: '#0d0d0d',
                  }}
                >
                  {videoPreviewUrl ? (
                    <>
                      <video
                        src={videoPreviewUrl}
                        controls
                        onClick={(e) => e.stopPropagation()}
                        className="max-h-36 w-full rounded bg-black"
                      />
                      <p className="text-xs text-gray-500 truncate max-w-full">
                        {selectedVideoFile
                          ? `${selectedVideoFile.name} · ${(
                              selectedVideoFile.size /
                              1024 /
                              1024
                            ).toFixed(2)} MB`
                          : videoUrl}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVideoFile(null);
                          setVideoPreviewUrl(null);
                          setVideoUrl('');
                          setVideoFileError(null);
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
                        className="w-11 h-11 rounded-xl flex items-center justify-center"
                        style={{ background: '#1e1e1e' }}
                      >
                        {savingVideo ? (
                          <UploadCloud
                            size={20}
                            className="text-gray-400 animate-pulse"
                          />
                        ) : (
                          <VideoIcon size={20} className="text-gray-500" />
                        )}
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-gray-300">
                          Arrastra un video aquí o{' '}
                          <span style={{ color: '#C41E3A' }}>
                            selecciona un archivo
                          </span>
                        </p>
                        <p className="text-[11px] text-gray-600 mt-1">
                          MP4, WEBM o MOV · Máx. {MAX_VIDEO_MB} MB
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <input
                  ref={videoFileInputRef}
                  type="file"
                  accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) =>
                    handleVideoFileChange(e.target.files?.[0] ?? null)
                  }
                />

                {videoFileError && (
                  <p
                    className="flex items-center gap-1 text-xs mt-1.5"
                    style={{ color: '#C41E3A' }}
                  >
                    <AlertCircle size={11} /> {videoFileError}
                  </p>
                )}
              </div>
              {(() => {
                const otroVideoGlobal = videos.find(
                  (v) => v.es_global && v.id !== editingVideo?.id
                );
                return (
                  <div className="space-y-1">
                    <label
                      className={`flex items-center gap-2 text-xs ${
                        otroVideoGlobal
                          ? 'text-gray-500 cursor-not-allowed'
                          : 'text-gray-300 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={videoEsGlobal}
                        disabled={Boolean(otroVideoGlobal)}
                        onChange={(e) => setVideoEsGlobal(e.target.checked)}
                      />
                      Video global introductorio (no asociado a una temática)
                    </label>
                    {otroVideoGlobal && (
                      <p className="text-[11px] text-amber-400/90 pl-5">
                        Ya existe un video introductorio (&quot;{otroVideoGlobal.titulo}&quot;). Solo puede haber uno; edítalo o elimínalo para asignar otro.
                      </p>
                    )}
                  </div>
                );
              })()}
              {!videoEsGlobal && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                    Temática Asociada *
                  </label>
                  <select
                    value={videoTematicaId}
                    onChange={(e) => setVideoTematicaId(e.target.value)}
                    required={!videoEsGlobal}
                    className={inputClass}
                    style={inputStyle}
                  >
                    <option value="">Selecciona una temática...</option>
                    {tematicas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVideoModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs text-gray-400 border hover:text-white"
                  style={{ borderColor: '#2a2a2a' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingVideo}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-white text-black disabled:opacity-60"
                >
                  {savingVideo ? 'Guardando...' : 'Guardar Video'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
