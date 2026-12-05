'use client';
import { useRouter, useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTematicasStore } from '@/stores/tematicasStore';
import BackLink from '@/components/layout/BackLink';

const schema = z.object({
  nombre: z.string().min(3, 'Mínimo 3 caracteres').max(200),
  descripcionBreve: z.string().optional(),
  ordenAparicion: z.coerce.number().int().min(1),
  tituloBloque: z.string().min(3, 'Mínimo 3 caracteres'),
  contenidoEducativo: z.string().min(10, 'Mínimo 10 caracteres'),
});
type FormData = z.infer<typeof schema>;

export default function EditarTematicaPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { getTematica, fetchTematicas, updateTematica, isLoading } =
    useTematicasStore();
  const tematica = getTematica(id);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    if (!tematica) {
      fetchTematicas();
    }
  }, [tematica, fetchTematicas]);

  useEffect(() => {
    if (tematica) {
      reset({
        nombre: tematica.nombre,
        descripcionBreve: tematica.descripcionBreve,
        ordenAparicion: tematica.ordenAparicion,
        tituloBloque: tematica.informacion?.tituloBloque ?? '',
        contenidoEducativo: tematica.informacion?.contenidoEducativo ?? '',
      });
    }
  }, [tematica, reset]);

  if (isLoading && !tematica) {
    return <div className="text-gray-400 p-8 text-sm">Cargando temática...</div>;
  }

  if (!tematica) {
    return (
      <div>
        <BackLink href="/dashboard/tematicas" />
        <div className="text-gray-500 p-8">Temática no encontrada.</div>
      </div>
    );
  }

  const onSubmit = async (data: FormData) => {
    setServerError(null);
    try {
      await updateTematica(id, {
        nombre: data.nombre,
        descripcionBreve: data.descripcionBreve,
        ordenAparicion: data.ordenAparicion,
        informacion: {
          tituloBloque: data.tituloBloque,
          contenidoEducativo: data.contenidoEducativo,
        },
      });
      router.push('/dashboard/tematicas');
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Error al actualizar la temática.'
      );
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <BackLink href="/dashboard/tematicas" />
      <h1 className="text-3xl font-bold text-white mb-8">Editar Temática</h1>

      {serverError && (
        <div className="mb-6 p-3 rounded-lg bg-red-900/20 border border-red-800/40 text-red-400 text-xs">
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="rounded-xl border p-6 space-y-5" style={{ background: '#141414', borderColor: '#1e1e1e' }}>
          <h2 className="text-white font-semibold text-sm">Atributos de Temática</h2>
          <div>
            <label className="block text-xs font-semibold tracking-widest uppercase text-gray-400 mb-1.5">Nombre *</label>
            <input {...register('nombre')} className="w-full px-4 py-3 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700" style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }} />
            {errors.nombre && <p className="text-xs mt-1 text-red-500">{errors.nombre.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold tracking-widest uppercase text-gray-400 mb-1.5">Descripción Breve</label>
            <textarea {...register('descripcionBreve')} rows={3} className="w-full px-4 py-3 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700 resize-none" style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }} />
          </div>
          <div>
            <label className="block text-xs font-semibold tracking-widest uppercase text-gray-400 mb-1.5">Orden de Aparición *</label>
            <input {...register('ordenAparicion')} type="number" min="1" className="w-full px-4 py-3 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700" style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }} />
            {errors.ordenAparicion && <p className="text-xs mt-1 text-red-500">{errors.ordenAparicion.message}</p>}
          </div>
        </div>

        <div className="rounded-xl border p-6 space-y-5" style={{ background: '#141414', borderColor: '#1e1e1e' }}>
          <h2 className="text-white font-semibold text-sm">Sección de Información</h2>
          <div>
            <label className="block text-xs font-semibold tracking-widest uppercase text-gray-400 mb-1.5">Título del Bloque *</label>
            <input {...register('tituloBloque')} className="w-full px-4 py-3 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700" style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }} />
            {errors.tituloBloque && <p className="text-xs mt-1 text-red-500">{errors.tituloBloque.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold tracking-widest uppercase text-gray-400 mb-1.5">Contenido Educativo *</label>
            <textarea {...register('contenidoEducativo')} rows={6} className="w-full px-4 py-3 rounded-lg text-white text-sm focus:outline-none focus:ring-1 focus:ring-red-700 resize-none" style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }} />
            {errors.contenidoEducativo && <p className="text-xs mt-1 text-red-500">{errors.contenidoEducativo.message}</p>}
          </div>
        </div>

        <div className="flex justify-end gap-3 pb-8">
          <button type="button" onClick={() => router.back()} className="px-6 py-2.5 rounded-lg text-sm text-gray-400 border hover:text-white" style={{ borderColor: '#2a2a2a' }}>Cancelar</button>
          <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-70" style={{ background: '#ffffff', color: '#000000' }}>
            {isSubmitting ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}
