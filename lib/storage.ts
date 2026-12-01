import fs from 'fs';
import path from 'path';

export interface StorageResult {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  provider: 'local' | 'r2' | 's3';
}

export function getUploadsDir(): string {
  if (process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join('/tmp', 'autoprints', 'uploads');
  }
  return path.join(process.cwd(), 'public', 'uploads');
}

const UPLOAD_DIR = getUploadsDir();

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/**
 * Save an uploaded document to ephemeral storage.
 * In local mode (default), saves to public/uploads.
 * In cloud mode (R2/S3), can stream to S3-compatible bucket.
 */
export async function saveDocument(
  originalName: string,
  buffer: Buffer
): Promise<StorageResult> {
  const sanitizedName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueName = `${Date.now()}_${sanitizedName}`;

  // Local Zero-Retention Storage
  const localFilePath = path.join(UPLOAD_DIR, uniqueName);
  fs.writeFileSync(localFilePath, buffer);

  return {
    fileUrl: `/uploads/${uniqueName}`,
    fileName: originalName,
    fileSize: buffer.length,
    provider: 'local',
  };
}

/**
 * Permanently purges a file from storage.
 * Called immediately upon hardware print completion.
 */
export async function purgeDocument(fileUrl: string): Promise<boolean> {
  try {
    if (!fileUrl.startsWith('/uploads/')) return false;

    const baseName = path.basename(fileUrl);
    const localFilePath = path.join(UPLOAD_DIR, baseName);

    if (fs.existsSync(localFilePath)) {
      fs.unlinkSync(localFilePath);
      console.log(`[STORAGE PURGE] Permanently unlinked ${localFilePath}`);
      return true;
    }
  } catch (err) {
    console.error('[STORAGE PURGE ERROR] Failed to delete file:', err);
  }
  return false;
}

/**
 * Background Garbage Collector: Sweeps away abandoned or unpaid uploads
 * older than maxAgeMinutes (default 30 mins) to protect customer privacy.
 */
export function sweepOrphanedUploads(maxAgeMinutes: number = 30): { purgedCount: number; bytesReclaimed: number } {
  let purgedCount = 0;
  let bytesReclaimed = 0;

  try {
    if (!fs.existsSync(UPLOAD_DIR)) return { purgedCount, bytesReclaimed };

    const files = fs.readdirSync(UPLOAD_DIR);
    const now = Date.now();
    const thresholdMs = maxAgeMinutes * 60 * 1000;

    for (const file of files) {
      if (file.startsWith('.')) continue; // skip hidden files like .gitkeep

      const filePath = path.join(UPLOAD_DIR, file);
      try {
        const stats = fs.statSync(filePath);
        if (now - stats.mtimeMs > thresholdMs) {
          bytesReclaimed += stats.size;
          fs.unlinkSync(filePath);
          purgedCount += 1;
          console.log(`[ORPHAN PURGE] Swept abandoned upload: ${file}`);
        }
      } catch {}
    }
  } catch (err) {
    console.error('[ORPHAN SWEEP ERROR]:', err);
  }

  return { purgedCount, bytesReclaimed };
}
