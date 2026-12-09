'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Layers,
  FileText,
  X,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { useTematicasStore } from '@/stores/tematicasStore';
import { apiFetch } from '@/lib/api';
import BackLink from '@/components/layout/BackLink';
import SearchToggle, { matchesSearch } from '@/components/ui/SearchToggle';

interface BloqueContenidoDTO {
  id: number;
  tematica_id: number;
  tematica_nombre: string;
  titulo: string;
  contenido: string;
  orden: number;
}

export default function TematicasPage() {
  const router = useRouter();
  const { tematicas, isLoading, error, fetchTematicas, deleteTematica } =
    useTematicasStore();

  // Pestaña activa: "modulo" (lista de temáticas) o "contenido" (títulos de bloque)
  const [tab, setTab] = useState<'modulo' | 'contenido'>('modulo');
  const [searchQuery, setSearchQuery] = useState('');

  // Módulo seleccionado para filtrar la vista Contenido (null = mostrar todos)
  const [selectedModuloId, setSelectedModuloId] = useState<string | null>(null);

  const [bloques, setBloques] = useState<BloqueContenidoDTO[]>([]);
  const [loadingBloques, setLoadingBloques] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modal Nuevo / Editar Bloque de Contenido
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBloque, setEditingBloque] = useState<BloqueContenidoDTO | null>(null);
  const [formTematicaId, setFormTematicaId] = useState('');
  const [formTitulo, setFormTitulo] = useState('');
  const [formContenido, setFormContenido] = useState('');
  const [formOrden, setFormOrden] = useState('1');
  const [savingBloque, setSavingBloque] = useState(false);

  const loadBloques = async () => {
    setLoadingBloques(true);
    try {
      const data = await apiFetch<BloqueContenidoDTO[]>('/api/informacion-tematica');
      setBloques(data);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Error al cargar los contenidos.'
      );
    } finally {
      setLoadingBloques(false);
    }
  };

  useEffect(() => {
    fetchTematicas();
    loadBloques();
  }, [fetchTematicas]);

  // Al hacer clic en un Módulo -> redirige a la pestaña Contenido filtrada por ese módulo
  const handleSelectModulo = (moduloId: string) => {
    setSelectedModuloId(moduloId);
    setTab('contenido');
  };

  // Al hacer clic directo en la pestaña Contenido -> si no había módulo seleccionado muestra todos
  const handleTabChange = (nextTab: 'modulo' | 'contenido') => {
    if (nextTab === 'modulo') {
      setSelectedModuloId(null);
    }
    setTab(nextTab);
  };

  const handleDeleteModulo = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('¿Estás seguro de eliminar este módulo y su contenido asociado?')) return;
    setActionError(null);
    setDeletingId(id);
    try {
      await deleteTematica(id);
      if (selectedModuloId === id) setSelectedModuloId(null);
      await loadBloques();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo eliminar la temática.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  // --- Handlers CRUD Bloque de Contenido ---
  const openNewBloque = () => {
    setActionError(null);
    setEditingBloque(null);
    const defaultModId = selectedModuloId || tematicas[0]?.id || '';
    const countForMod = bloques.filter(
      (b) => String(b.tematica_id) === defaultModId
    ).length;
    setFormTematicaId(defaultModId);
    setFormTitulo('');
    setFormContenido('');
    setFormOrden(String(countForMod + 1));
    setModalOpen(true);
  };

  const openEditBloque = (b: BloqueContenidoDTO) => {
    setActionError(null);
    setEditingBloque(b);
    setFormTematicaId(String(b.tematica_id));
    setFormTitulo(b.titulo);
    setFormContenido(b.contenido);
    setFormOrden(String(b.orden));
    setModalOpen(true);
  };

  const handleSaveBloque = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBloque(true);
    setActionError(null);
    try {
      const payload = {
        tematica_id: Number(formTematicaId),
        titulo: formTitulo.trim(),
        contenido: formContenido.trim(),
        orden: Number(formOrden) || 1,
      };
      if (editingBloque) {
        await apiFetch(`/api/informacion-tematica/${editingBloque.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/informacion-tematica', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await Promise.all([loadBloques(), fetchTematicas()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Error al guardar el bloque de contenido.'
      );
    } finally {
      setSavingBloque(false);
    }
  };

  const handleDeleteBloque = async (bloqueId: number) => {
    if (!confirm('¿Estás seguro de eliminar este bloque de contenido?')) return;
    setActionError(null);
    try {
      await apiFetch(`/api/informacion-tematica/${bloqueId}`, {
        method: 'DELETE',
      });
      await Promise.all([loadBloques(), fetchTematicas()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Error al eliminar el bloque.'
      );
    }
  };

  // Filtrado de módulos y bloques por término de búsqueda
  const tematicasFiltradas = [...tematicas]
    .sort((a, b) => a.ordenAparicion - b.ordenAparicion)
    .filter((t) => matchesSearch(searchQuery, t.nombre, t.descripcionBreve));

  const bloquesVisibles = (
    selectedModuloId
      ? bloques.filter((b) => String(b.tematica_id) === selectedModuloId)
      : bloques
  ).filter((b) =>
    matchesSearch(searchQuery, b.titulo, b.contenido, b.tematica_nombre)
  );

  const selectedModulo = selectedModuloId
    ? tematicas.find((t) => t.id === selectedModuloId)
    : null;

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
          <h1 className="text-3xl font-bold text-white">Temáticas</h1>
          <p className="text-gray-400 text-sm mt-2">
            Administra los módulos de estudio y sus bloques de contenido formativo.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <SearchToggle
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={
              tab === 'modulo'
                ? 'Buscar módulos...'
                : 'Buscar títulos o contenido...'
            }
          />
          {tab === 'modulo' ? (
            <button
              onClick={() => router.push('/dashboard/tematicas/nueva')}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black shrink-0"
              style={{ borderColor: '#C41E3A' }}
            >
              <Plus size={16} />
              Nueva Temática
            </button>
          ) : (
            <button
              onClick={openNewBloque}
              disabled={tematicas.length === 0}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black disabled:opacity-50 shrink-0"
              style={{ borderColor: '#C41E3A' }}
            >
              <Plus size={16} />
              Nuevo Contenido
            </button>
          )}
        </div>
      </div>

      {/* Pestañas: Módulo y Contenido (estilo igual a Multimedia) */}
      <div
        className="inline-flex rounded-lg p-1 border mb-6"
        style={{ background: '#141414', borderColor: '#2a2a2a' }}
      >
        <button
          onClick={() => handleTabChange('modulo')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors ${
            tab === 'modulo'
              ? 'bg-white text-black font-semibold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Layers size={14} />
          Módulo ({tematicasFiltradas.length})
        </button>
        <button
          onClick={() => handleTabChange('contenido')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors ${
            tab === 'contenido'
              ? 'bg-white text-black font-semibold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <FileText size={14} />
          Contenido ({bloquesVisibles.length})
        </button>
      </div>

      {(error || actionError) && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800/40 text-red-400 text-xs">
          {actionError || error}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          PESTAÑA 1: MÓDULO (página actual de temáticas)
      ════════════════════════════════════════════════════════════════════ */}
      {tab === 'modulo' && (
        <>
          {isLoading && tematicas.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-gray-500 gap-2 text-sm">
              <Loader2 size={16} className="animate-spin" /> Cargando módulos desde PostgreSQL...
            </div>
          ) : (
            <div className="space-y-2">
              {tematicasFiltradas.map((tematica) => {
                  const bloquesCount = bloques.filter(
                    (b) => String(b.tematica_id) === tematica.id
                  ).length;
                  return (
                    <div
                      key={tematica.id}
                      onClick={() => handleSelectModulo(tematica.id)}
                      className={`flex items-center justify-between p-4 rounded-lg border transition-all cursor-pointer hover:border-gray-600 ${
                        deletingId === tematica.id ? 'opacity-30 scale-95' : 'opacity-100'
                      }`}
                      style={{ background: '#141414', borderColor: '#1e1e1e' }}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span className="text-gray-600 text-sm font-mono w-6 shrink-0">
                          {String(tematica.ordenAparicion).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-white font-medium text-sm tracking-wide truncate">
                              {tematica.nombre}
                            </span>
                            <span className="text-[11px] text-gray-500 shrink-0">
                              · {bloquesCount} bloque(s)
                            </span>
                          </div>
                          {tematica.descripcionBreve && (
                            <span className="text-gray-500 text-xs line-clamp-1 block mt-0.5">
                              {tematica.descripcionBreve}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/dashboard/tematicas/${tematica.id}/editar`);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs text-gray-300 border transition-colors hover:bg-gray-800"
                          style={{ borderColor: '#2a2a2a' }}
                        >
                          <Pencil size={12} />
                          Editar
                        </button>
                        <button
                          onClick={(e) => handleDeleteModulo(e, tematica.id)}
                          disabled={deletingId === tematica.id}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-colors hover:bg-red-900/20 disabled:opacity-50"
                          style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
                        >
                          <Trash2 size={12} />
                          Eliminar
                        </button>
                        <ChevronRight size={16} className="text-gray-600 ml-1" />
                      </div>
                    </div>
                  );
                })}

              {!isLoading && tematicasFiltradas.length === 0 && (
                <div className="text-center py-16 text-gray-600">
                  {searchQuery
                    ? `No se encontraron módulos para "${searchQuery}".`
                    : 'No hay módulos registrados aún. Haz clic en "+ Nueva Temática" para crear el primero.'}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          PESTAÑA 2: CONTENIDO (títulos de bloque de informacion_tematica)
      ════════════════════════════════════════════════════════════════════ */}
      {tab === 'contenido' && (
        <div className="space-y-4">
          {/* Barra de filtro por módulo */}
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border text-xs"
            style={{ background: '#141414', borderColor: '#1e1e1e' }}
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <Filter size={14} className="text-gray-400 shrink-0" />
              <span className="text-gray-400">Módulo:</span>
              <select
                value={selectedModuloId ?? ''}
                onChange={(e) =>
                  setSelectedModuloId(e.target.value ? e.target.value : null)
                }
                className="bg-neutral-900 border border-neutral-700 text-white rounded px-2.5 py-1 text-xs focus:outline-none focus:border-red-600"
              >
                <option value="">Todos los módulos</option>
                {[...tematicas]
                  .sort((a, b) => a.ordenAparicion - b.ordenAparicion)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {String(t.ordenAparicion).padStart(2, '0')} · {t.nombre}
                    </option>
                  ))}
              </select>
            </div>

            {selectedModulo && (
              <button
                onClick={() => setSelectedModuloId(null)}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-white transition-colors self-start sm:self-auto"
              >
                <X size={13} />
                Mostrar todos los módulos
              </button>
            )}
          </div>

          {loadingBloques && bloques.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-gray-500 gap-2 text-sm">
              <Loader2 size={16} className="animate-spin" /> Cargando bloques de contenido...
            </div>
          ) : (
            <div className="space-y-3">
              {bloquesVisibles.map((bloque) => (
                <div
                  key={bloque.id}
                  className="p-5 rounded-xl border space-y-2.5"
                  style={{ background: '#141414', borderColor: '#1e1e1e' }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-gray-600 text-xs font-mono">
                          {String(bloque.orden).padStart(2, '0')}
                        </span>
                        <h3 className="text-white font-semibold text-sm">
                          {bloque.titulo}
                        </h3>
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider"
                          style={{
                            color: '#C41E3A',
                            background: 'rgba(196,30,58,0.12)',
                            border: '1px solid rgba(196,30,58,0.25)',
                          }}
                        >
                          {bloque.tematica_nombre}
                        </span>
                      </div>
                      <p className="text-gray-400 text-xs leading-relaxed whitespace-pre-line">
                        {bloque.contenido}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => openEditBloque(bloque)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs text-gray-300 border transition-colors hover:bg-gray-800"
                        style={{ borderColor: '#2a2a2a' }}
                      >
                        <Pencil size={12} />
                        Editar
                      </button>
                      <button
                        onClick={() => handleDeleteBloque(bloque.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-colors hover:bg-red-900/20"
                        style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
                      >
                        <Trash2 size={12} />
                        Eliminar
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {!loadingBloques && bloquesVisibles.length === 0 && (
                <div
                  className="text-center py-16 rounded-xl border text-gray-500 text-sm space-y-3"
                  style={{ background: '#141414', borderColor: '#1e1e1e' }}
                >
                  <p>
                    {selectedModulo
                      ? `No hay títulos de bloque registrados para "${selectedModulo.nombre}".`
                      : 'No hay títulos de bloque registrados aún.'}
                  </p>
                  {tematicas.length > 0 && (
                    <button
                      onClick={openNewBloque}
                      className="px-4 py-2 rounded-lg text-xs font-semibold bg-white text-black"
                    >
                      + Agregar primer contenido
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL NUEVO / EDITAR CONTENIDO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="w-full max-w-lg rounded-xl border p-6 space-y-5"
            style={{ background: '#141414', borderColor: '#2a2a2a' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingBloque ? 'Editar Bloque de Contenido' : 'Nuevo Bloque de Contenido'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="text-gray-500 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveBloque} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Módulo Asociado *
                </label>
                <select
                  value={formTematicaId}
                  onChange={(e) => setFormTematicaId(e.target.value)}
                  required
                  className={inputClass}
                  style={inputStyle}
                >
                  <option value="">Selecciona un módulo...</option>
                  {[...tematicas]
                    .sort((a, b) => a.ordenAparicion - b.ordenAparicion)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {String(t.ordenAparicion).padStart(2, '0')} · {t.nombre}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Título del Bloque Formativo *
                </label>
                <input
                  value={formTitulo}
                  onChange={(e) => setFormTitulo(e.target.value)}
                  placeholder="Ej. Estructuras Óseas Principales"
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Contenido Educativo *
                </label>
                <textarea
                  value={formContenido}
                  onChange={(e) => setFormContenido(e.target.value)}
                  rows={5}
                  placeholder="Texto explicativo con detalle anatómico..."
                  required
                  className={`${inputClass} resize-none`}
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Orden *
                </label>
                <input
                  type="number"
                  min="1"
                  value={formOrden}
                  onChange={(e) => setFormOrden(e.target.value)}
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs text-gray-400 border hover:text-white"
                  style={{ borderColor: '#2a2a2a' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingBloque}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-white text-black disabled:opacity-60"
                >
                  {savingBloque ? 'Guardando...' : 'Guardar Contenido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
