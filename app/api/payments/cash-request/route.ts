import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const { jobId } = await req.json();

    if (!jobId) {
      return NextResponse.json({ error: 'jobId is required' }, { status: 400 });
    }

    const job = await db.getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const shop = await db.getShopById(job.shopId);
    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    if (shop.subscriptionStatus === 'suspended') {
      return NextResponse.json({ error: 'This print counter is temporarily suspended' }, { status: 403 });
    }

    if (!shop.isOpen) {
      return NextResponse.json({ error: 'Counter is currently paused or closed by shopkeeper' }, { status: 403 });
    }

    if (job.status === 'paid' || job.status === 'printing' || job.status === 'completed') {
      return NextResponse.json({ success: true, job, message: 'Order is already approved.' });
    }

    const updated = await db.updateJob(job.id, {
      status: 'under_review',
      gatewayProvider: 'cash',
      paymentMethod: 'Cash at Counter (Approval Required)',
      errorMessage: undefined,
    });

    return NextResponse.json({
      success: true,
      message: 'Cash order submitted. Waiting for counter operator approval before printing.',
      job: updated,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
