import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseSignedUploadUrl, getSupabaseEnv } from '@/lib/storage';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const fileName = String(body.fileName || 'document.pdf');
    const fileSize = Number(body.fileSize || 0);

    if (fileSize > 50 * 1024 * 1024) {
      return NextResponse.json({ error: 'File exceeds 50MB limit' }, { status: 400 });
    }

    const supa = getSupabaseEnv();
    if (!supa.enabled) {
      return NextResponse.json({ success: true, mode: 'local' });
    }

    const signed = await createSupabaseSignedUploadUrl(fileName);
    if (!signed) {
      return NextResponse.json({ success: true, mode: 'local' });
    }

    return NextResponse.json({
      success: true,
      mode: 'supabase_direct',
      uploadUrl: signed.uploadUrl,
      objectKey: signed.objectKey,
      fileUrl: signed.fileUrl,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to prepare upload';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
