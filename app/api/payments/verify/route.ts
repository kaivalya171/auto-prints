import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const {
      jobId,
      action = 'approve',
      utr,
      paymentId = `pay_${Date.now()}`,
      paymentMethod = 'UPI Counter Verified',
    } = await req.json();

    if (!jobId) {
      return NextResponse.json({ error: 'jobId is required' }, { status: 400 });
    }

    const job = db.getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    if (action === 'reject') {
      const rejected = db.updateJob(jobId, {
        status: 'uploaded',
        errorMessage: 'UTR payment could not be confirmed at counter. Please verify and submit again.',
      });
      return NextResponse.json({
        success: true,
        message: 'UTR submission rejected and returned to customer for re-entry',
        job: rejected,
      });
    }

    const shop = db.getShopById(job.shopId);

    const updated = db.updateJob(jobId, {
      status: 'paid',
      utr: utr || job.utr,
      paymentId,
      paymentMethod: job.utr ? `UPI Verified (UTR: ${job.utr})` : paymentMethod,
      errorMessage: undefined,
    });

    const hasLiveAgent = shop ? db.isAgentOnline(shop.id) : false;

    return NextResponse.json({
      success: true,
      message: hasLiveAgent
        ? 'Payment verified and dispatched to counter printer spooler'
        : 'Payment verified and queued for counter printer',
      agentOnline: hasLiveAgent,
      job: updated,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    console.error('Payment verification error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
