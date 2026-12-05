import { create } from 'zustand';
import type { Tematica } from '@/types';
import { apiFetch } from '@/lib/api';

interface TematicasState {
  tematicas: Tematica[];
  isLoading: boolean;
  error: string | null;
  fetchTematicas: () => Promise<void>;
  addTematica: (data: Omit<Tematica, 'id' | 'creadoEn'>) => Promise<Tematica>;
  updateTematica: (id: string, data: Partial<Tematica>) => Promise<Tematica>;
  deleteTematica: (id: string) => Promise<void>;
  getTematica: (id: string) => Tematica | undefined;
}

export const useTematicasStore = create<TematicasState>((set, get) => ({
  tematicas: [],
  isLoading: false,
  error: null,

  fetchTematicas: async () => {
    set({ isLoading: true, error: null });
    try {
      const items = await apiFetch<Tematica[]>('/api/tematicas');
      set({ tematicas: items, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Error al cargar temáticas',
      });
    }
  },

  addTematica: async (data) => {
    const created = await apiFetch<Tematica>('/api/tematicas', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    set((state) => ({ tematicas: [...state.tematicas, created] }));
    return created;
  },

  updateTematica: async (id, data) => {
    const updated = await apiFetch<Tematica>(`/api/tematicas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    set((state) => ({
      tematicas: state.tematicas.map((t) => (t.id === id ? updated : t)),
    }));
    return updated;
  },

  deleteTematica: async (id) => {
    await apiFetch(`/api/tematicas/${id}`, { method: 'DELETE' });
    set((state) => ({
      tematicas: state.tematicas.filter((t) => t.id !== id),
    }));
  },

  getTematica: (id) => get().tematicas.find((t) => t.id === id),
}));
