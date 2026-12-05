'use client';

import { useEffect, useState } from 'react';
import BackLink from '@/components/layout/BackLink';
import { apiFetch } from '@/lib/api';
import {
  Plus,
  Shield,
  BookOpen,
  User as UserIcon,
  Pencil,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';

interface RolDTO {
  id: number;
  nombre: string;
  descripcion?: string;
}

interface UsuarioDTO {
  id: number;
  nombre: string;
  email: string;
  activo: boolean;
  rol_id: number;
  rol: string;
  rol_nombre: string;
}

const ROL_CONFIG: Record<
  string,
  { label: string; color: string; Icon: React.ElementType }
> = {
  administrador: { label: 'Administrador', color: '#C41E3A', Icon: Shield },
  docente: { label: 'Docente', color: '#3B82F6', Icon: BookOpen },
  alumno: { label: 'Alumno', color: '#10B981', Icon: UserIcon },
};

export default function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<UsuarioDTO[]>([]);
  const [roles, setRoles] = useState<RolDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Nuevo / Editar Usuario
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UsuarioDTO | null>(null);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rolId, setRolId] = useState('');
  const [activo, setActivo] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [usersData, rolesData] = await Promise.all([
        apiFetch<UsuarioDTO[]>('/api/usuarios'),
        apiFetch<RolDTO[]>('/api/roles'),
      ]);
      setUsuarios(usersData);
      setRoles(rolesData);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al cargar usuarios.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openNewUser = () => {
    setErrorMsg(null);
    setEditingUser(null);
    setNombre('');
    setEmail('');
    setPassword('');
    setRolId(roles[0] ? String(roles[0].id) : '');
    setActivo(true);
    setModalOpen(true);
  };

  const openEditUser = (u: UsuarioDTO) => {
    setErrorMsg(null);
    setEditingUser(u);
    setNombre(u.nombre);
    setEmail(u.email);
    setPassword('');
    setRolId(String(u.rol_id));
    setActivo(u.activo);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingUser) {
        const payload: Record<string, unknown> = {
          nombre: nombre.trim(),
          email: email.trim(),
          rol_id: Number(rolId),
          activo,
        };
        if (password.trim()) {
          payload.password = password;
        }
        await apiFetch(`/api/usuarios/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/usuarios', {
          method: 'POST',
          body: JSON.stringify({
            nombre: nombre.trim(),
            email: email.trim(),
            password,
            rol_id: Number(rolId),
            activo,
          }),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar el usuario.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: UsuarioDTO) => {
    if (!confirm(`¿Eliminar al usuario ${u.email}?`)) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/api/usuarios/${u.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al eliminar el usuario.'
      );
    }
  };

  const inputClass =
    'w-full px-4 py-2.5 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700';
  const inputStyle = { background: '#1e1e1e', border: '1px solid #2a2a2a' };

  return (
    <div>
      <BackLink href="/dashboard" />
      <div className="flex items-center justify-between mb-8">
        <div>
          <p
            className="text-xs font-semibold tracking-widest uppercase mb-1"
            style={{ color: '#C41E3A' }}
          >
            Gestión de Usuarios
          </p>
          <h1 className="text-3xl font-bold text-white">Usuarios</h1>
          <p className="text-gray-400 text-sm mt-1">
            Gestiona cuentas, roles y permisos del sistema en PostgreSQL.
          </p>
        </div>
        <button
          onClick={openNewUser}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black"
          style={{ borderColor: '#C41E3A' }}
        >
          <Plus size={16} />
          Nuevo Usuario
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800/40 text-red-400 text-xs">
          {errorMsg}
        </div>
      )}

      {loading && usuarios.length === 0 ? (
        <div className="flex items-center justify-center py-16 text-gray-500 text-sm gap-2">
          <Loader2 size={16} className="animate-spin" /> Cargando usuarios...
        </div>
      ) : (
        <div className="space-y-2">
          {usuarios.map((user) => {
            const cfg = ROL_CONFIG[user.rol] || ROL_CONFIG.alumno;
            const Icon = cfg.Icon;
            return (
              <div
                key={user.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border"
                style={{ background: '#141414', borderColor: '#1e1e1e' }}
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                    style={{ background: cfg.color }}
                  >
                    {user.nombre.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-white text-sm font-medium">
                        {user.nombre}
                      </p>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded ${
                          user.activo
                            ? 'bg-emerald-900/30 text-emerald-400'
                            : 'bg-gray-800 text-gray-500'
                        }`}
                      >
                        {user.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                    <p className="text-gray-500 text-xs">{user.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                    style={{
                      color: cfg.color,
                      background: `${cfg.color}18`,
                      border: `1px solid ${cfg.color}33`,
                    }}
                  >
                    <Icon size={11} />
                    {user.rol_nombre || cfg.label}
                  </span>
                  <button
                    onClick={() => openEditUser(user)}
                    className="flex items-center gap-1.5 text-xs text-gray-300 hover:text-white transition-colors px-3 py-1.5 rounded-md border hover:bg-gray-800"
                    style={{ borderColor: '#2a2a2a' }}
                  >
                    <Pencil size={12} />
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(user)}
                    className="flex items-center gap-1.5 text-xs transition-colors px-3 py-1.5 rounded-md hover:bg-red-900/20"
                    style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
                  >
                    <Trash2 size={12} />
                    Eliminar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL NUEVO / EDITAR USUARIO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="w-full max-w-md rounded-xl border p-6 space-y-5"
            style={{ background: '#141414', borderColor: '#2a2a2a' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="text-gray-500 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Nombre Completo *
                </label>
                <input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Dra. Ana García"
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Correo Institucional *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@utalca.cl"
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Rol *
                </label>
                <select
                  value={rolId}
                  onChange={(e) => setRolId(e.target.value)}
                  required
                  className={inputClass}
                  style={inputStyle}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  {editingUser
                    ? 'Nueva Contraseña (dejar vacío para mantener)'
                    : 'Contraseña *'}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required={!editingUser}
                  minLength={4}
                  className={inputClass}
                  style={inputStyle}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                />
                Cuenta activa
              </label>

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
                  disabled={saving}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-white text-black disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
