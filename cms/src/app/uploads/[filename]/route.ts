// API Route: GET / HEAD / OPTIONS /uploads/[filename]
// Sirve imágenes radiográficas y videos desde el volumen Docker /app/uploads
// con cabeceras CORS (para Flutter Web en :8085) y soporte de HTTP Range (206) para video.

import { NextRequest, NextResponse } from 'next/server';
import { stat, open } from 'fs/promises';
import { join, extname } from 'path';

const UPLOADS_DIR = process.env.UPLOADS_DIR ?? '/app/uploads';

const MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.tiff': 'image/tiff',
  '.tif': 'image/tiff',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Content-Type',
  'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
  'Accept-Ranges': 'bytes',
  'Cache-Control': 'public, max-age=31536000, immutable',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function HEAD(
  _req: NextRequest,
  { params }: { params: { filename: string } }
) {
  try {
    const { filename } = params;
    if (filename.includes('..') || filename.includes('/')) {
      return new NextResponse(null, { status: 400, headers: CORS_HEADERS });
    }
    const filePath = join(UPLOADS_DIR, filename);
    const fileStat = await stat(filePath);
    const ext = extname(filename).toLowerCase();
    const contentType = MIME_MAP[ext] ?? 'application/octet-stream';

    return new NextResponse(null, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': contentType,
        'Content-Length': String(fileStat.size),
      },
    });
  } catch {
    return new NextResponse(null, { status: 404, headers: CORS_HEADERS });
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: { filename: string } }
) {
  try {
    const { filename } = params;

    // Sanitizar: evitar path traversal (ej. ../../etc/passwd)
    if (filename.includes('..') || filename.includes('/')) {
      return NextResponse.json(
        { error: 'Nombre de archivo inválido.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const filePath = join(UPLOADS_DIR, filename);
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      return NextResponse.json(
        { error: 'Archivo no encontrado.' },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const ext = extname(filename).toLowerCase();
    const contentType = MIME_MAP[ext] ?? 'application/octet-stream';
    const fileSize = fileStat.size;
    const rangeHeader = req.headers.get('range');

    // Soporte de HTTP Range (206 Partial Content) para streaming de video
    if (rangeHeader) {
      const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

        if (start >= fileSize || end >= fileSize || start > end) {
          return new NextResponse(null, {
            status: 416,
            headers: {
              ...CORS_HEADERS,
              'Content-Range': `bytes */${fileSize}`,
            },
          });
        }

        const chunkSize = end - start + 1;
        const fileHandle = await open(filePath, 'r');
        try {
          const buffer = Buffer.alloc(chunkSize);
          await fileHandle.read(buffer, 0, chunkSize, start);
          return new NextResponse(buffer, {
            status: 206,
            headers: {
              ...CORS_HEADERS,
              'Content-Type': contentType,
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Content-Length': String(chunkSize),
            },
          });
        } finally {
          await fileHandle.close();
        }
      }
    }

    // Respuesta completa (200 OK)
    const fileHandle = await open(filePath, 'r');
    try {
      const buffer = await fileHandle.readFile();
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': contentType,
          'Content-Length': String(fileSize),
        },
      });
    } finally {
      await fileHandle.close();
    }
  } catch {
    return NextResponse.json(
      { error: 'Archivo no encontrado.' },
      { status: 404, headers: CORS_HEADERS }
    );
  }
}
