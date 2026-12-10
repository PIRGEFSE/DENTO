import { create } from 'zustand';
import type { Hotspot, HotspotTipo, Radiografia } from '@/types';
import { apiFetch } from '@/lib/api';

interface HotspotsState {
  radiografias: Radiografia[];
  isLoading: boolean;
  activeRadiografiaId: string | null;
  selectedHotspotId: string | null;
  isDragging: boolean;
  isAddingMode: boolean;

  fetchRadiografias: () => Promise<void>;
  setActiveRadiografia: (id: string) => void;
  setSelectedHotspot: (id: string | null) => void;
  setIsDragging: (v: boolean) => void;
  toggleAddingMode: () => void;

  addRadiografia: (radiografia: Radiografia) => void;
  createRadiografia: (payload: {
    tematica_id: number;
    titulo: string;
    url_imagen: string;
  }) => Promise<Radiografia>;
  updateRadiografia: (
    id: string,
    payload: { titulo?: string; tematica_id?: number }
  ) => Promise<Radiografia>;
  deleteRadiografia: (id: string) => Promise<void>;

  addHotspot: (
    radiografiaId: string,
    x: number,
    y: number,
    options?: { tipo?: HotspotTipo; ancho?: number; alto?: number }
  ) => Promise<Hotspot>;
  updateHotspot: (
    radiografiaId: string,
    hotspotId: string,
    data: Partial<Hotspot>
  ) => Promise<void>;
  deleteHotspot: (radiografiaId: string, hotspotId: string) => Promise<void>;
  moveHotspot: (
    radiografiaId: string,
    hotspotId: string,
    x: number,
    y: number
  ) => void;
  resizeHotspot: (
    radiografiaId: string,
    hotspotId: string,
    x: number,
    y: number,
    ancho: number,
    alto: number
  ) => void;
  commitHotspotPosition: (
    radiografiaId: string,
    hotspotId: string
  ) => Promise<void>;

  getActiveRadiografia: () => Radiografia | undefined;
  getSelectedHotspot: () => Hotspot | undefined;
}

export const useHotspotsStore = create<HotspotsState>((set, get) => ({
  radiografias: [],
  isLoading: false,
  activeRadiografiaId: null,
  selectedHotspotId: null,
  isDragging: false,
  isAddingMode: false,

  fetchRadiografias: async () => {
    set({ isLoading: true });
    try {
      const items = await apiFetch<Radiografia[]>('/api/radiografias');
      set({ radiografias: items, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  setActiveRadiografia: (id) =>
    set({ activeRadiografiaId: id, selectedHotspotId: null }),
  setSelectedHotspot: (id) => set({ selectedHotspotId: id }),
  setIsDragging: (v) => set({ isDragging: v }),
  toggleAddingMode: () =>
    set((s) => ({ isAddingMode: !s.isAddingMode, selectedHotspotId: null })),

  addRadiografia: (radiografia) =>
    set((state) => ({
      radiografias: [radiografia, ...state.radiografias],
    })),

  createRadiografia: async (payload) => {
    const created = await apiFetch<Radiografia>('/api/radiografias', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    set((state) => ({
      radiografias: [created, ...state.radiografias],
    }));
    return created;
  },

  updateRadiografia: async (id, payload) => {
    const updated = await apiFetch<Radiografia>(`/api/radiografias/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    set((state) => ({
      radiografias: state.radiografias.map((r) => (r.id === id ? updated : r)),
    }));
    return updated;
  },

  deleteRadiografia: async (id) => {
    await apiFetch(`/api/radiografias/${id}`, { method: 'DELETE' });
    set((state) => ({
      radiografias: state.radiografias.filter((r) => r.id !== id),
    }));
  },

  addHotspot: async (radiografiaId, x, y, options) => {
    const tipo: HotspotTipo = options?.tipo ?? 'punto';
    const ancho = tipo === 'area' ? Number((options?.ancho ?? 14).toFixed(4)) : 0;
    const alto = tipo === 'area' ? Number((options?.alto ?? 14).toFixed(4)) : 0;

    const hs = await apiFetch<Hotspot>(
      `/api/radiografias/${radiografiaId}/hotspots`,
      {
        method: 'POST',
        body: JSON.stringify({
          nombre: 'Nuevo Hotspot',
          descripcion: '',
          coord_x: Number(x.toFixed(4)),
          coord_y: Number(y.toFixed(4)),
          tipo,
          ancho,
          alto,
        }),
      }
    );
    set((state) => ({
      radiografias: state.radiografias.map((r) =>
        r.id === radiografiaId ? { ...r, hotspots: [...r.hotspots, hs] } : r
      ),
      selectedHotspotId: hs.id,
      isAddingMode: false,
    }));
    return hs;
  },

  updateHotspot: async (radiografiaId, hotspotId, data) => {
    // Actualización optimista local
    set((state) => ({
      radiografias: state.radiografias.map((r) =>
        r.id === radiografiaId
          ? {
              ...r,
              hotspots: r.hotspots.map((h) =>
                h.id === hotspotId ? { ...h, ...data } : h
              ),
            }
          : r
      ),
    }));

    const payload: Record<string, unknown> = {};
    if (data.etiqueta !== undefined) payload.nombre = data.etiqueta;
    if (data.descripcion !== undefined) payload.descripcion = data.descripcion;
    if (data.x !== undefined) payload.coord_x = Number(data.x.toFixed(4));
    if (data.y !== undefined) payload.coord_y = Number(data.y.toFixed(4));
    if (data.tipo !== undefined) payload.tipo = data.tipo;
    if (data.ancho !== undefined) payload.ancho = Number(data.ancho.toFixed(4));
    if (data.alto !== undefined) payload.alto = Number(data.alto.toFixed(4));
    if (data.color !== undefined) payload.color = data.color;

    if (Object.keys(payload).length > 0) {
      await apiFetch(`/api/hotspots/${hotspotId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }
  },

  deleteHotspot: async (radiografiaId, hotspotId) => {
    await apiFetch(`/api/hotspots/${hotspotId}`, { method: 'DELETE' });
    set((state) => ({
      radiografias: state.radiografias.map((r) =>
        r.id === radiografiaId
          ? { ...r, hotspots: r.hotspots.filter((h) => h.id !== hotspotId) }
          : r
      ),
      selectedHotspotId: null,
    }));
  },

  moveHotspot: (radiografiaId, hotspotId, x, y) =>
    set((state) => ({
      radiografias: state.radiografias.map((r) =>
        r.id === radiografiaId
          ? {
              ...r,
              hotspots: r.hotspots.map((h) =>
                h.id === hotspotId ? { ...h, x, y } : h
              ),
            }
          : r
      ),
    })),

  resizeHotspot: (radiografiaId, hotspotId, x, y, ancho, alto) =>
    set((state) => ({
      radiografias: state.radiografias.map((r) =>
        r.id === radiografiaId
          ? {
              ...r,
              hotspots: r.hotspots.map((h) =>
                h.id === hotspotId ? { ...h, x, y, ancho, alto } : h
              ),
            }
          : r
      ),
    })),

  commitHotspotPosition: async (radiografiaId, hotspotId) => {
    const rad = get().radiografias.find((r) => r.id === radiografiaId);
    const hs = rad?.hotspots.find((h) => h.id === hotspotId);
    if (!hs) return;
    await apiFetch(`/api/hotspots/${hotspotId}`, {
      method: 'PUT',
      body: JSON.stringify({
        coord_x: Number(hs.x.toFixed(4)),
        coord_y: Number(hs.y.toFixed(4)),
        tipo: hs.tipo ?? 'punto',
        ancho: Number((hs.ancho ?? 0).toFixed(4)),
        alto: Number((hs.alto ?? 0).toFixed(4)),
      }),
    });
  },

  getActiveRadiografia: () => {
    const { radiografias, activeRadiografiaId } = get();
    return radiografias.find((r) => r.id === activeRadiografiaId);
  },

  getSelectedHotspot: () => {
    const { radiografias, activeRadiografiaId, selectedHotspotId } = get();
    const r = radiografias.find((r) => r.id === activeRadiografiaId);
    return r?.hotspots.find((h) => h.id === selectedHotspotId);
  },
}));
