'use client';

import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

/**
 * Normaliza texto para comparación insensible a mayúsculas y acentos.
 */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Retorna true si el término de búsqueda coincide con alguno de los campos.
 */
export function matchesSearch(
  query: string,
  ...fields: (string | null | undefined)[]
): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  return fields.some((f) => f && normalizeText(f).includes(q));
}

interface SearchToggleProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

/**
 * Botón con ícono de lupa ubicado a la izquierda del botón "+ Nuevo".
 * Al hacer clic despliega un cuadro de búsqueda enfocado automáticamente.
 */
export default function SearchToggle({
  value,
  onChange,
  placeholder = 'Buscar...',
}: SearchToggleProps) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  const handleClose = () => {
    onChange('');
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={placeholder}
        aria-label={placeholder}
        className="flex items-center justify-center p-2 rounded-lg text-gray-300 border transition-colors hover:bg-gray-800 hover:text-white shrink-0"
        style={{ background: '#141414', borderColor: '#2a2a2a' }}
      >
        <Search size={16} />
      </button>
    );
  }

  return (
    <div
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all"
      style={{ background: '#1e1e1e', borderColor: '#C41E3A' }}
    >
      <Search size={14} className="text-gray-400 shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') handleClose();
        }}
        placeholder={placeholder}
        className="bg-transparent text-white placeholder-gray-500 text-xs focus:outline-none w-44 sm:w-56"
      />
      <button
        type="button"
        onClick={handleClose}
        title="Cerrar búsqueda"
        aria-label="Cerrar búsqueda"
        className="text-gray-500 hover:text-white transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  );
}
