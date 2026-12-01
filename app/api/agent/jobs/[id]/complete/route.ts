import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { purgeDocument } from '@/lib/storage';
import { verifyDesktopDeviceForShop } from '@/lib/auth';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { printerUsed } = body;

    const job = await db.getJob(id);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const shop = await db.getShopById(job.shopId);
    if (shop && !verifyDesktopDeviceForShop(req, shop)) {
      return NextResponse.json({ error: 'Unauthorized counter device' }, { status: 401 });
    }

    const now = new Date().toISOString();

    const updated = await db.updateJob(id, {
      status: 'completed',
      progressPercent: 100,
      printedAt: now,
      assignedPrinterName: printerUsed || job.assignedPrinterName,
      purgedAt: now,
    });

    await db.consumeSuppliesForJob(job);

    if (job.fileUrl && job.fileUrl.startsWith('/uploads/')) {
      await purgeDocument(job.fileUrl);
    }

    return NextResponse.json({
      success: true,
      message: 'Job completed and file purged from storage',
      job: updated,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
