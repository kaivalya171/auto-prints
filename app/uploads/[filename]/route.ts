import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getUploadsDir } from '@/lib/storage';

const UPLOADS_DIR = getUploadsDir();

function getContentType(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/octet-stream';
}

/**
 * Dynamic file server for uploaded print documents.
 * Next.js production (`next start`) does not serve files added to `public/` after build time,
 * so this route streams temporary files from `public/uploads/` reliably until auto-purged.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await params;
    const safeName = path.basename(decodeURIComponent(filename || ''));
    if (!safeName || safeName === '.' || safeName === '..') {
      return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
    }

    const fullPath = path.join(UPLOADS_DIR, safeName);
    const resolvedDir = path.resolve(UPLOADS_DIR);
    let resolvedFile = path.resolve(fullPath);
    if (!resolvedFile.startsWith(resolvedDir + path.sep)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    if (!fs.existsSync(/*turbopackIgnore: true*/ resolvedFile)) {
      // Fallback to static sample files packaged in public/uploads
      const staticDir = path.resolve(path.join(process.cwd(), 'public', 'uploads'));
      const staticCandidate = path.resolve(path.join(staticDir, safeName));
      if (staticCandidate.startsWith(staticDir + path.sep) && fs.existsSync(/*turbopackIgnore: true*/ staticCandidate)) {
        resolvedFile = staticCandidate;
      } else {
        return NextResponse.json({ error: 'File not found or already purged' }, { status: 404 });
      }
    }

    const buffer = fs.readFileSync(/*turbopackIgnore: true*/ resolvedFile);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': getContentType(safeName),
        'Content-Length': String(buffer.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to read file';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
