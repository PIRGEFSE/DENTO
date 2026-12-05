import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '@/types';
import { apiFetch } from '@/lib/api';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  loginError: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      loginError: null,
      login: async (email, password) => {
        try {
          set({ loginError: null });
          const data = await apiFetch<{ user: User }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          });
          set({ user: data.user, isAuthenticated: true, loginError: null });
          return true;
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Error al iniciar sesión.';
          set({ loginError: msg });
          return false;
        }
      },
      logout: () => set({ user: null, isAuthenticated: false, loginError: null }),
    }),
    { name: 'dentomax-auth' }
  )
);
