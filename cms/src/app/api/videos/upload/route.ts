import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';

const UPLOADS_DIR = process.env.UPLOADS_DIR ?? '/app/uploads';

const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime', // .mov
];

// Tamaño máximo permitido: 100 MB
const MAX_SIZE_BYTES = 100 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json(
        { error: 'No se recibió ningún archivo de video.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_VIDEO_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Formato no permitido. Usa MP4, WEBM o MOV.' },
        { status: 415 }
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'El archivo supera el límite de 100 MB.' },
        { status: 413 }
      );
    }

    await mkdir(UPLOADS_DIR, { recursive: true });

    const timestamp = Date.now();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filename = `video_${timestamp}_${safeName}`;
    const filePath = join(UPLOADS_DIR, filename);

    const arrayBuffer = await file.arrayBuffer();
    await writeFile(filePath, Buffer.from(arrayBuffer));

    const publicUrl = `/uploads/${filename}`;

    return NextResponse.json(
      {
        success: true,
        url: publicUrl,
        originalName: file.name,
        sizeBytes: file.size,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[API /videos/upload] Error al guardar video:', err);
    return NextResponse.json(
      { error: 'Error interno al guardar el video.' },
      { status: 500 }
    );
  }
}

