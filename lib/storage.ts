import fs from 'fs';
import path from 'path';

export interface StorageResult {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  provider: 'local' | 'supabase';
}

export function getSupabaseEnv() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET || 'print-uploads').trim();
  return {
    enabled: Boolean(url && serviceKey),
    url,
    serviceKey,
    bucket,
  };
}

export function getUploadsDir(): string {
  if (process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join('/tmp', 'autoprints', 'uploads');
  }
  return path.join(process.cwd(), 'public', 'uploads');
}

const UPLOAD_DIR = getUploadsDir();
if (!fs.existsSync(UPLOAD_DIR)) {
  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  } catch {}
}

export async function createSupabaseSignedUploadUrl(
  originalName: string
): Promise<{ objectKey: string; uploadUrl: string; fileUrl: string } | null> {
  const supa = getSupabaseEnv();
  if (!supa.enabled) return null;

  const sanitizedName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectKey = `${Date.now()}_${sanitizedName}`;
  const endpoint = `${supa.url}/storage/v1/object/upload/sign/${encodeURIComponent(supa.bucket)}/${encodeURIComponent(objectKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: supa.serviceKey,
      Authorization: `Bearer ${supa.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase sign upload failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { url?: string };
  if (!data.url) {
    throw new Error('Supabase did not return a signed upload URL');
  }

  const fullSignedUrl = data.url.startsWith('http')
    ? data.url
    : `${supa.url}/storage/v1${data.url.startsWith('/') ? '' : '/'}${data.url}`;

  return {
    objectKey,
    uploadUrl: fullSignedUrl,
    fileUrl: `/uploads/${objectKey}`,
  };
}

export async function getSupabaseSignedDownloadUrl(
  objectKey: string,
  expiresInSeconds: number = 180
): Promise<string | null> {
  const supa = getSupabaseEnv();
  if (!supa.enabled) return null;

  const endpoint = `${supa.url}/storage/v1/object/sign/${encodeURIComponent(supa.bucket)}/${encodeURIComponent(objectKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: supa.serviceKey,
      Authorization: `Bearer ${supa.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expiresIn: expiresInSeconds }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as { signedURL?: string; signedUrl?: string };
  const rel = data.signedURL || data.signedUrl;
  if (!rel) return null;

  return rel.startsWith('http')
    ? rel
    : `${supa.url}/storage/v1${rel.startsWith('/') ? '' : '/'}${rel}`;
}

export async function saveDocument(
  originalName: string,
  buffer: Buffer,
  contentType: string = 'application/pdf'
): Promise<StorageResult> {
  const sanitizedName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueName = `${Date.now()}_${sanitizedName}`;
  const supa = getSupabaseEnv();

  if (supa.enabled) {
    const endpoint = `${supa.url}/storage/v1/object/${encodeURIComponent(supa.bucket)}/${encodeURIComponent(uniqueName)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: supa.serviceKey,
        Authorization: `Bearer ${supa.serviceKey}`,
        'Content-Type': contentType,
        'x-upsert': 'true',
      },
      body: new Uint8Array(buffer),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Supabase storage upload failed (${res.status}): ${errText}`);
    }

    return {
      fileUrl: `/uploads/${uniqueName}`,
      fileName: originalName,
      fileSize: buffer.length,
      provider: 'supabase',
    };
  }

  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  const localFilePath = path.join(UPLOAD_DIR, uniqueName);
  fs.writeFileSync(localFilePath, buffer);

  return {
    fileUrl: `/uploads/${uniqueName}`,
    fileName: originalName,
    fileSize: buffer.length,
    provider: 'local',
  };
}

export async function purgeDocument(fileUrl: string): Promise<boolean> {
  try {
    if (!fileUrl.startsWith('/uploads/')) return false;
    const baseName = path.basename(fileUrl);
    if (baseName.startsWith('sample-')) return false;

    const supa = getSupabaseEnv();
    if (supa.enabled) {
      const endpoint = `${supa.url}/storage/v1/object/${encodeURIComponent(supa.bucket)}`;
      const res = await fetch(endpoint, {
        method: 'DELETE',
        headers: {
          apikey: supa.serviceKey,
          Authorization: `Bearer ${supa.serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prefixes: [baseName] }),
      });
      return res.ok;
    }

    const localFilePath = path.join(UPLOAD_DIR, baseName);
    if (fs.existsSync(localFilePath)) {
      fs.unlinkSync(localFilePath);
      return true;
    }
  } catch (err) {
    console.error('[STORAGE PURGE ERROR] Failed to delete file:', err);
  }
  return false;
}
