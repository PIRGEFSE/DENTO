'use client';

import { useEffect, useState } from 'react';
import BackLink from '@/components/layout/BackLink';
import SearchToggle, { matchesSearch } from '@/components/ui/SearchToggle';
import { useTematicasStore } from '@/stores/tematicasStore';
import { apiFetch } from '@/lib/api';
import {
  ClipboardList,
  Plus,
  CheckCircle,
  XCircle,
  Pencil,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';

interface AlternativaDTO {
  id?: number;
  texto: string;
  es_correcta: boolean;
}

interface PreguntaDTO {
  id: number;
  enunciado: string;
  orden: number;
  alternativas: AlternativaDTO[];
}

interface EvaluacionDTO {
  id: number;
  tematica_id: number;
  tematica_nombre: string;
  titulo: string;
  puntaje_minimo_aprobacion: number;
  activa: boolean;
  preguntas: PreguntaDTO[];
}

export default function EvaluacionesPage() {
  const { tematicas, fetchTematicas } = useTematicasStore();
  const [evaluaciones, setEvaluaciones] = useState<EvaluacionDTO[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Evaluación (Nueva / Editar)
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [editingEval, setEditingEval] = useState<EvaluacionDTO | null>(null);
  const [evalTitulo, setEvalTitulo] = useState('');
  const [evalTematicaId, setEvalTematicaId] = useState('');
  const [evalPuntaje, setEvalPuntaje] = useState('60');
  const [evalActiva, setEvalActiva] = useState(true);
  const [savingEval, setSavingEval] = useState(false);

  // Modal Pregunta (Nueva / Editar)
  const [pregModalOpen, setPregModalOpen] = useState(false);
  const [targetEvalId, setTargetEvalId] = useState<number | null>(null);
  const [editingPreg, setEditingPreg] = useState<PreguntaDTO | null>(null);
  const [pregEnunciado, setPregEnunciado] = useState('');
  const [pregOrden, setPregOrden] = useState('1');
  const [pregAlternativas, setPregAlternativas] = useState<AlternativaDTO[]>([
    { texto: '', es_correcta: true },
    { texto: '', es_correcta: false },
    { texto: '', es_correcta: false },
    { texto: '', es_correcta: false },
  ]);
  const [savingPreg, setSavingPreg] = useState(false);

  const loadEvaluaciones = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<EvaluacionDTO[]>('/api/evaluaciones');
      setEvaluaciones(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al cargar evaluaciones.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTematicas();
    loadEvaluaciones();
  }, [fetchTematicas]);

  // --- Handlers Evaluación ---
  const openNewEval = () => {
    setErrorMsg(null);
    setEditingEval(null);
    setEvalTitulo('');
    setEvalTematicaId(tematicas[0]?.id || '');
    setEvalPuntaje('60');
    setEvalActiva(true);
    setEvalModalOpen(true);
  };

  const openEditEval = (ev: EvaluacionDTO) => {
    setErrorMsg(null);
    setEditingEval(ev);
    setEvalTitulo(ev.titulo);
    setEvalTematicaId(String(ev.tematica_id));
    setEvalPuntaje(String(ev.puntaje_minimo_aprobacion));
    setEvalActiva(ev.activa);
    setEvalModalOpen(true);
  };

  const handleSaveEval = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEval(true);
    setErrorMsg(null);
    try {
      const payload = {
        tematica_id: Number(evalTematicaId),
        titulo: evalTitulo.trim(),
        puntaje_minimo_aprobacion: Number(evalPuntaje),
        activa: evalActiva,
      };
      if (editingEval) {
        await apiFetch(`/api/evaluaciones/${editingEval.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/evaluaciones', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setEvalModalOpen(false);
      await loadEvaluaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar la evaluación.'
      );
    } finally {
      setSavingEval(false);
    }
  };

  const handleDeleteEval = async (id: number) => {
    if (!confirm('¿Eliminar esta evaluación y todas sus preguntas?')) return;
    try {
      await apiFetch(`/api/evaluaciones/${id}`, { method: 'DELETE' });
      await loadEvaluaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al eliminar evaluación.'
      );
    }
  };

  // --- Handlers Pregunta ---
  const openNewPreg = (ev: EvaluacionDTO) => {
    setErrorMsg(null);
    setTargetEvalId(ev.id);
    setEditingPreg(null);
    setPregEnunciado('');
    setPregOrden(String(ev.preguntas.length + 1));
    setPregAlternativas([
      { texto: '', es_correcta: true },
      { texto: '', es_correcta: false },
      { texto: '', es_correcta: false },
      { texto: '', es_correcta: false },
    ]);
    setPregModalOpen(true);
  };

  const openEditPreg = (evalId: number, p: PreguntaDTO) => {
    setErrorMsg(null);
    setTargetEvalId(evalId);
    setEditingPreg(p);
    setPregEnunciado(p.enunciado);
    setPregOrden(String(p.orden));
    setPregAlternativas(
      p.alternativas.length >= 2
        ? p.alternativas.map((a) => ({
            texto: a.texto,
            es_correcta: a.es_correcta,
          }))
        : [
            { texto: '', es_correcta: true },
            { texto: '', es_correcta: false },
          ]
    );
    setPregModalOpen(true);
  };

  const handleAltChange = (index: number, texto: string) => {
    setPregAlternativas((prev) =>
      prev.map((a, i) => (i === index ? { ...a, texto } : a))
    );
  };

  const handleAltCorrect = (index: number) => {
    setPregAlternativas((prev) =>
      prev.map((a, i) => ({ ...a, es_correcta: i === index }))
    );
  };

  const handleSavePreg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEvalId) return;

    const validAlts = pregAlternativas.filter((a) => a.texto.trim().length > 0);
    if (validAlts.length < 2) {
      setErrorMsg('Debes ingresar al menos 2 alternativas con texto.');
      return;
    }
    if (!validAlts.some((a) => a.es_correcta)) {
      setErrorMsg('Marca una de las alternativas válidas como correcta.');
      return;
    }

    setSavingPreg(true);
    setErrorMsg(null);
    try {
      const payload = {
        enunciado: pregEnunciado.trim(),
        orden: Number(pregOrden),
        alternativas: validAlts.map((a) => ({
          texto: a.texto.trim(),
          es_correcta: a.es_correcta,
        })),
      };
      if (editingPreg) {
        await apiFetch(`/api/preguntas/${editingPreg.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch(`/api/evaluaciones/${targetEvalId}/preguntas`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setPregModalOpen(false);
      await loadEvaluaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar la pregunta.'
      );
    } finally {
      setSavingPreg(false);
    }
  };

  const handleDeletePreg = async (preguntaId: number) => {
    if (!confirm('¿Eliminar esta pregunta?')) return;
    try {
      await apiFetch(`/api/preguntas/${preguntaId}`, { method: 'DELETE' });
      await loadEvaluaciones();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al eliminar la pregunta.'
      );
    }
  };

  const evaluacionesFiltradas = evaluaciones.filter((ev) =>
    matchesSearch(
      searchQuery,
      ev.titulo,
      ev.tematica_nombre,
      ...ev.preguntas.flatMap((p) => [
        p.enunciado,
        ...p.alternativas.map((a) => a.texto),
      ])
    )
  );

  const inputClass =
    'w-full px-4 py-2.5 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700';
  const inputStyle = { background: '#1e1e1e', border: '1px solid #2a2a2a' };

  return (
    <div>
      <BackLink href="/dashboard" />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <p
            className="text-xs font-semibold tracking-widest uppercase mb-1"
            style={{ color: '#C41E3A' }}
          >
            Gestión de Contenido
          </p>
          <h1 className="text-3xl font-bold text-white">Evaluaciones</h1>
          <p className="text-gray-400 text-sm mt-1">
            Crea y administra los cuestionarios de autoevaluación y sus preguntas por temática.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <SearchToggle
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar evaluaciones o preguntas..."
          />
          <button
            onClick={openNewEval}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black shrink-0"
            style={{ borderColor: '#C41E3A' }}
          >
            <Plus size={16} />
            Nueva Evaluación
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800/40 text-red-400 text-xs">
          {errorMsg}
        </div>
      )}

      {loading && evaluaciones.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-gray-500 text-sm gap-2">
          <Loader2 size={16} className="animate-spin" /> Cargando evaluaciones...
        </div>
      ) : (
        <div className="space-y-6">
          {evaluacionesFiltradas.map((ev) => (
            <div
              key={ev.id}
              className="rounded-xl border p-6 space-y-4"
              style={{ background: '#141414', borderColor: '#1e1e1e' }}
            >
              {/* Cabecera Evaluación */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-800">
                <div>
                  <div className="flex items-center gap-2">
                    <ClipboardList size={16} className="text-red-500" />
                    <h2 className="text-lg font-semibold text-white">
                      {ev.titulo}
                    </h2>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        ev.activa
                          ? 'bg-emerald-900/30 text-emerald-400'
                          : 'bg-gray-800 text-gray-500'
                      }`}
                    >
                      {ev.activa ? 'Activa' : 'Inactiva'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Temática: {ev.tematica_nombre || `#${ev.tematica_id}`} ·
                    Aprobación: {ev.puntaje_minimo_aprobacion}% ·{' '}
                    {ev.preguntas.length} pregunta(s)
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => openNewPreg(ev)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white text-black hover:bg-gray-200 transition-colors"
                  >
                    <Plus size={12} />
                    Nueva Pregunta
                  </button>
                  <button
                    onClick={() => openEditEval(ev)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs text-gray-300 border hover:bg-gray-800"
                    style={{ borderColor: '#2a2a2a' }}
                  >
                    <Pencil size={12} />
                    Editar
                  </button>
                  <button
                    onClick={() => handleDeleteEval(ev.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs hover:bg-red-900/20"
                    style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
                  >
                    <Trash2 size={12} />
                    Eliminar
                  </button>
                </div>
              </div>

              {/* Preguntas */}
              <div className="space-y-3">
                {ev.preguntas.map((p, idx) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-lg border space-y-3"
                    style={{ background: '#191919', borderColor: '#242424' }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="text-gray-500 text-xs font-mono mt-0.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <p className="text-white text-sm font-medium">
                          {p.enunciado}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => openEditPreg(ev.id, p)}
                          className="p-1.5 rounded text-gray-400 hover:text-white hover:bg-neutral-800"
                          title="Editar pregunta"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => handleDeletePreg(p.id)}
                          className="p-1.5 rounded text-red-400 hover:bg-red-900/20"
                          title="Eliminar pregunta"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
                      {p.alternativas.map((alt, i) => (
                        <div
                          key={alt.id ?? i}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs"
                          style={{
                            background: alt.es_correcta
                              ? 'rgba(16,185,129,0.1)'
                              : '#141414',
                            border: `1px solid ${
                              alt.es_correcta ? '#10B98133' : '#2a2a2a'
                            }`,
                          }}
                        >
                          {alt.es_correcta ? (
                            <CheckCircle
                              size={12}
                              className="text-emerald-500 shrink-0"
                            />
                          ) : (
                            <XCircle
                              size={12}
                              className="text-gray-600 shrink-0"
                            />
                          )}
                          <span
                            className={
                              alt.es_correcta
                                ? 'text-emerald-400'
                                : 'text-gray-400'
                            }
                          >
                            {alt.texto}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {ev.preguntas.length === 0 && (
                  <p className="text-gray-600 text-xs py-2">
                    Esta evaluación aún no tiene preguntas. Usa &quot;+ Nueva Pregunta&quot;.
                  </p>
                )}
              </div>
            </div>
          ))}

          {!loading && evaluacionesFiltradas.length === 0 && (
            <div className="rounded-xl border p-12 text-center space-y-3" style={{ background: '#141414', borderColor: '#1e1e1e' }}>
              <ClipboardList size={36} className="text-gray-600 mx-auto" />
              <p className="text-gray-400 text-sm">
                {searchQuery
                  ? `No se encontraron evaluaciones para "${searchQuery}".`
                  : 'No hay evaluaciones registradas en PostgreSQL aún.'}
              </p>
              {!searchQuery && (
                <button
                  onClick={openNewEval}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-white text-black"
                >
                  + Crear primera evaluación
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL NUEVA / EDITAR EVALUACIÓN */}
      {evalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="w-full max-w-md rounded-xl border p-6 space-y-5"
            style={{ background: '#141414', borderColor: '#2a2a2a' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingEval ? 'Editar Evaluación' : 'Nueva Evaluación'}
              </h2>
              <button
                onClick={() => setEvalModalOpen(false)}
                className="text-gray-500 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveEval} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Título *
                </label>
                <input
                  value={evalTitulo}
                  onChange={(e) => setEvalTitulo(e.target.value)}
                  placeholder="Ej. Quiz Anatomía Dentaria"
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
                  value={evalTematicaId}
                  onChange={(e) => setEvalTematicaId(e.target.value)}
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
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Puntaje Mínimo Aprobación (%) *
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={evalPuntaje}
                  onChange={(e) => setEvalPuntaje(e.target.value)}
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={evalActiva}
                  onChange={(e) => setEvalActiva(e.target.checked)}
                />
                Evaluación activa y visible para alumnos
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEvalModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs text-gray-400 border hover:text-white"
                  style={{ borderColor: '#2a2a2a' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEval}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-white text-black disabled:opacity-60"
                >
                  {savingEval ? 'Guardando...' : 'Guardar Evaluación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NUEVA / EDITAR PREGUNTA */}
      {pregModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="w-full max-w-lg rounded-xl border p-6 space-y-5 max-h-[90vh] overflow-y-auto"
            style={{ background: '#141414', borderColor: '#2a2a2a' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingPreg ? 'Editar Pregunta' : 'Nueva Pregunta'}
              </h2>
              <button
                onClick={() => setPregModalOpen(false)}
                className="text-gray-500 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSavePreg} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Enunciado *
                </label>
                <textarea
                  value={pregEnunciado}
                  onChange={(e) => setPregEnunciado(e.target.value)}
                  rows={3}
                  placeholder="Escribe la pregunta..."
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
                  value={pregOrden}
                  onChange={(e) => setPregOrden(e.target.value)}
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400">
                  Alternativas (marca la correcta) *
                </label>
                {pregAlternativas.map((alt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctAlt"
                      checked={alt.es_correcta}
                      onChange={() => handleAltCorrect(idx)}
                      title="Marcar como correcta"
                    />
                    <input
                      value={alt.texto}
                      onChange={(e) => handleAltChange(idx, e.target.value)}
                      placeholder={`Alternativa ${idx + 1}`}
                      className={inputClass}
                      style={inputStyle}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPregModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs text-gray-400 border hover:text-white"
                  style={{ borderColor: '#2a2a2a' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPreg}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-white text-black disabled:opacity-60"
                >
                  {savingPreg ? 'Guardando...' : 'Guardar Pregunta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
