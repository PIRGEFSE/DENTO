'use client';

import { useEffect, useState } from 'react';
import BackLink from '@/components/layout/BackLink';
import SearchToggle, { matchesSearch } from '@/components/ui/SearchToggle';
import { apiFetch } from '@/lib/api';
import {
  Plus,
  Shield,
  BookOpen,
  User as UserIcon,
  Users,
  Pencil,
  Trash2,
  X,
  Loader2,
  KeyRound,
} from 'lucide-react';

interface PermisoDTO {
  id: number;
  recurso: string;
  accion: string;
}

interface RolDTO {
  id: number;
  nombre: string;
  descripcion?: string;
  usuarios_count?: number;
  permisos?: PermisoDTO[];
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
  const [tab, setTab] = useState<'cuentas' | 'roles'>('cuentas');
  const [searchQuery, setSearchQuery] = useState('');

  const [usuarios, setUsuarios] = useState<UsuarioDTO[]>([]);
  const [roles, setRoles] = useState<RolDTO[]>([]);
  const [permisos, setPermisos] = useState<PermisoDTO[]>([]);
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

  // Modal Nuevo / Editar Rol
  const [rolModalOpen, setRolModalOpen] = useState(false);
  const [editingRol, setEditingRol] = useState<RolDTO | null>(null);
  const [rolNombre, setRolNombre] = useState('');
  const [rolDescripcion, setRolDescripcion] = useState('');
  const [selectedPermisoIds, setSelectedPermisoIds] = useState<number[]>([]);
  const [savingRol, setSavingRol] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [usersData, rolesData, permisosData] = await Promise.all([
        apiFetch<UsuarioDTO[]>('/api/usuarios'),
        apiFetch<RolDTO[]>('/api/roles'),
        apiFetch<PermisoDTO[]>('/api/permisos'),
      ]);
      setUsuarios(usersData);
      setRoles(rolesData);
      setPermisos(permisosData);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al cargar usuarios y roles.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- Handlers Cuentas ---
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

  // --- Handlers Roles ---
  const openNewRol = () => {
    setErrorMsg(null);
    setEditingRol(null);
    setRolNombre('');
    setRolDescripcion('');
    setSelectedPermisoIds([]);
    setRolModalOpen(true);
  };

  const openEditRol = (r: RolDTO) => {
    setErrorMsg(null);
    setEditingRol(r);
    setRolNombre(r.nombre);
    setRolDescripcion(r.descripcion ?? '');
    setSelectedPermisoIds((r.permisos ?? []).map((p) => p.id));
    setRolModalOpen(true);
  };

  const togglePermiso = (pid: number) => {
    setSelectedPermisoIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  const handleSaveRol = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRol(true);
    setErrorMsg(null);
    try {
      const payload = {
        nombre: rolNombre.trim(),
        descripcion: rolDescripcion.trim(),
        permiso_ids: selectedPermisoIds,
      };
      if (editingRol) {
        await apiFetch(`/api/roles/${editingRol.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/roles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setRolModalOpen(false);
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar el rol.'
      );
    } finally {
      setSavingRol(false);
    }
  };

  const handleDeleteRol = async (r: RolDTO) => {
    if (!confirm(`¿Eliminar el rol "${r.nombre}"?`)) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/api/roles/${r.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al eliminar el rol.'
      );
    }
  };

  // Filtrado por término de búsqueda
  const usuariosFiltrados = usuarios.filter((u) =>
    matchesSearch(
      searchQuery,
      u.nombre,
      u.email,
      u.rol,
      u.rol_nombre,
      u.activo ? 'activo' : 'inactivo'
    )
  );

  const rolesFiltrados = roles.filter((r) =>
    matchesSearch(
      searchQuery,
      r.nombre,
      r.descripcion,
      ...(r.permisos ?? []).map((p) => `${p.recurso} ${p.accion}`)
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
            Gestión de Usuarios
          </p>
          <h1 className="text-3xl font-bold text-white">Usuarios</h1>
          <p className="text-gray-400 text-sm mt-2">
            Gestiona cuentas, roles y permisos del sistema en PostgreSQL.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <SearchToggle
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={
              tab === 'cuentas'
                ? 'Buscar usuarios, correo o rol...'
                : 'Buscar roles o permisos...'
            }
          />
          {tab === 'cuentas' ? (
            <button
              onClick={openNewUser}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black shrink-0"
              style={{ borderColor: '#C41E3A' }}
            >
              <Plus size={16} />
              Nuevo Usuario
            </button>
          ) : (
            <button
              onClick={openNewRol}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white border transition-colors hover:bg-white hover:text-black shrink-0"
              style={{ borderColor: '#C41E3A' }}
            >
              <Plus size={16} />
              Nuevo Rol
            </button>
          )}
        </div>
      </div>

      {/* Pestañas: Cuentas y Roles (igual a Multimedia / Temáticas) */}
      <div
        className="inline-flex rounded-lg p-1 border mb-6"
        style={{ background: '#141414', borderColor: '#2a2a2a' }}
      >
        <button
          onClick={() => setTab('cuentas')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors ${
            tab === 'cuentas'
              ? 'bg-white text-black font-semibold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Users size={14} />
          Cuentas ({usuariosFiltrados.length})
        </button>
        <button
          onClick={() => setTab('roles')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors ${
            tab === 'roles'
              ? 'bg-white text-black font-semibold'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Shield size={14} />
          Roles ({rolesFiltrados.length})
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800/40 text-red-400 text-xs">
          {errorMsg}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          PESTAÑA 1: CUENTAS (página actual de usuarios)
      ════════════════════════════════════════════════════════════════════ */}
      {tab === 'cuentas' && (
        <>
          {loading && usuarios.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-gray-500 text-sm gap-2">
              <Loader2 size={16} className="animate-spin" /> Cargando cuentas...
            </div>
          ) : (
            <div className="space-y-2">
              {usuariosFiltrados.map((user) => {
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
              {!loading && usuariosFiltrados.length === 0 && (
                <div className="text-center py-12 text-gray-500 text-sm">
                  {searchQuery
                    ? `No se encontraron cuentas para "${searchQuery}".`
                    : 'No hay usuarios registrados.'}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          PESTAÑA 2: ROLES (roles de usuario y permisos del sistema)
      ════════════════════════════════════════════════════════════════════ */}
      {tab === 'roles' && (
        <>
          {loading && roles.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-gray-500 text-sm gap-2">
              <Loader2 size={16} className="animate-spin" /> Cargando roles...
            </div>
          ) : (
            <div className="space-y-3">
              {rolesFiltrados.map((rol) => {
                const key = rol.nombre.toLowerCase();
                const cfg = ROL_CONFIG[key] || {
                  label: rol.nombre,
                  color: '#8B5CF6',
                  Icon: Shield,
                };
                const Icon = cfg.Icon;
                const rolPermisos = rol.permisos ?? [];

                return (
                  <div
                    key={rol.id}
                    className="p-5 rounded-xl border space-y-3"
                    style={{ background: '#141414', borderColor: '#1e1e1e' }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            background: `${cfg.color}18`,
                            border: `1px solid ${cfg.color}33`,
                            color: cfg.color,
                          }}
                        >
                          <Icon size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-white font-semibold text-sm">
                              {rol.nombre}
                            </h3>
                            <span className="text-[11px] text-gray-500">
                              · {rol.usuarios_count ?? 0} cuenta(s)
                            </span>
                          </div>
                          {rol.descripcion && (
                            <p className="text-gray-400 text-xs mt-1 leading-relaxed">
                              {rol.descripcion}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => openEditRol(rol)}
                          className="flex items-center gap-1.5 text-xs text-gray-300 hover:text-white transition-colors px-3 py-1.5 rounded-md border hover:bg-gray-800"
                          style={{ borderColor: '#2a2a2a' }}
                        >
                          <Pencil size={12} />
                          Editar
                        </button>
                        <button
                          onClick={() => handleDeleteRol(rol)}
                          className="flex items-center gap-1.5 text-xs transition-colors px-3 py-1.5 rounded-md hover:bg-red-900/20"
                          style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
                        >
                          <Trash2 size={12} />
                          Eliminar
                        </button>
                      </div>
                    </div>

                    {/* Permisos asignados */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 pl-0 sm:pl-13">
                      <KeyRound size={12} className="text-gray-600 mr-1" />
                      {rolPermisos.length > 0 ? (
                        rolPermisos.map((p) => (
                          <span
                            key={p.id}
                            className="text-[11px] px-2 py-0.5 rounded text-gray-300"
                            style={{
                              background: '#1e1e1e',
                              border: '1px solid #2a2a2a',
                            }}
                          >
                            {p.recurso}: <span className="text-gray-500">{p.accion}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-gray-600">
                          Sin permisos asignados
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {!loading && rolesFiltrados.length === 0 && (
                <div className="text-center py-12 text-gray-500 text-sm">
                  {searchQuery
                    ? `No se encontraron roles para "${searchQuery}".`
                    : 'No hay roles registrados.'}
                </div>
              )}
            </div>
          )}
        </>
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

      {/* MODAL NUEVO / EDITAR ROL */}
      {rolModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="w-full max-w-lg rounded-xl border p-6 space-y-5 max-h-[90vh] overflow-y-auto"
            style={{ background: '#141414', borderColor: '#2a2a2a' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {editingRol ? 'Editar Rol' : 'Nuevo Rol'}
              </h2>
              <button
                onClick={() => setRolModalOpen(false)}
                className="text-gray-500 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRol} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Nombre del Rol *
                </label>
                <input
                  value={rolNombre}
                  onChange={(e) => setRolNombre(e.target.value)}
                  placeholder="Ej. Coordinador"
                  required
                  className={inputClass}
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1.5">
                  Descripción
                </label>
                <textarea
                  value={rolDescripcion}
                  onChange={(e) => setRolDescripcion(e.target.value)}
                  rows={3}
                  placeholder="Describe las responsabilidades de este rol..."
                  className={`${inputClass} resize-none`}
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-widest text-gray-400 mb-2">
                  Permisos del Sistema
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {permisos.map((p) => {
                    const checked = selectedPermisoIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex items-center gap-2 p-2 rounded-lg text-xs cursor-pointer border transition-colors"
                        style={{
                          background: checked
                            ? 'rgba(196,30,58,0.12)'
                            : '#1e1e1e',
                          borderColor: checked ? '#C41E3A66' : '#2a2a2a',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermiso(p.id)}
                        />
                        <span className="text-gray-200 truncate">
                          {p.recurso}: {p.accion}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRolModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs text-gray-400 border hover:text-white"
                  style={{ borderColor: '#2a2a2a' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRol}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-white text-black disabled:opacity-60"
                >
                  {savingRol ? 'Guardando...' : 'Guardar Rol'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
