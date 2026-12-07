import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyDesktopDeviceForShop } from '@/lib/auth';
import { purgeDocument } from '@/lib/storage';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { action, targetPrinter, checkpointPage, reason } = body;

    const job = await db.getJob(id);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const shop = await db.getShopById(job.shopId);
    if (shop && (shop.deviceTokenHash || shop.loginId) && !verifyDesktopDeviceForShop(req, shop)) {
      return NextResponse.json({ error: 'Unauthorized counter device' }, { status: 401 });
    }

    if (action === 'refund') {
      if (job.status === 'refunded') {
        return NextResponse.json({ error: 'This order is already marked as refunded.' }, { status: 400 });
      }
      let purgedAt: string | undefined;
      if (job.fileUrl && job.fileUrl.startsWith('/uploads/')) {
        await purgeDocument(job.fileUrl).catch(() => false);
        purgedAt = new Date().toISOString();
      }
      const cleanReason = String(reason || '').trim() || 'Cancelled & refunded at counter';
      const refunded = await db.refundJob(id, cleanReason, purgedAt);
      return NextResponse.json({
        success: true,
        message: `Job ${job.ticketNumber} refunded (${job.paymentMethod || 'UPI'}). Amount: ₹${job.totalPrice}.00`,
        job: refunded,
      });
    }

    if (action === 'reroute') {
      const updated = await db.updateJob(id, {
        status: 'printing',
        assignedPrinterName: targetPrinter || 'HP LaserJet Pro MFP 4104 (Duplex Express)',
        reroutedToPrinter: targetPrinter || 'HP LaserJet Pro MFP 4104 (Duplex Express)',
        progressPercent: 15,
      });
      return NextResponse.json({
        success: true,
        message: `Job ${job.ticketNumber} re-routed to ${updated?.assignedPrinterName}`,
        job: updated,
      });
    }

    if (action === 'resume_checkpoint') {
      const updated = await db.updateJob(id, {
        status: 'printing',
        checkpointPage: checkpointPage || 1,
        progressPercent: Math.round(((checkpointPage || 1) / job.pageCount) * 100),
      });
      return NextResponse.json({
        success: true,
        message: `Job ${job.ticketNumber} resumed from Page ${checkpointPage}`,
        job: updated,
      });
    }

    return NextResponse.json({ error: 'Invalid recovery action' }, { status: 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
