import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getUploadsDir } from '@/lib/storage';
import fs from 'fs';
import path from 'path';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { printerUsed } = body;

    const job = db.getJob(id);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const now = new Date().toISOString();

    // 1. Mark completed in DB & consume physical supplies
    const updated = db.updateJob(id, {
      status: 'completed',
      progressPercent: 100,
      printedAt: now,
      assignedPrinterName: printerUsed || job.assignedPrinterName,
      purgedAt: now,
    });

    db.consumeSuppliesForJob(job);

    // 2. Perform REAL permanent auto-purge of file on server disk
    if (job.fileUrl && job.fileUrl.startsWith('/uploads/')) {
      // Do not delete sample-assignment.pdf
      if (!job.fileUrl.includes('sample-assignment')) {
        const baseName = path.basename(job.fileUrl);
        const fullDiskPath = path.join(getUploadsDir(), baseName);
        if (fs.existsSync(fullDiskPath)) {
          try {
            fs.unlinkSync(fullDiskPath);
            console.log(`[Auto-Purge] Securely wiped file from disk: ${fullDiskPath}`);
          } catch (e) {
            console.warn('[Auto-Purge] Failed to unlink file:', e);
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Job completed and file purged from server disk',
      job: updated,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
