import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyDesktopDeviceForShop } from '@/lib/auth';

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

    const job = await db.getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const shop = await db.getShopById(job.shopId);
    if (shop && !verifyDesktopDeviceForShop(req, shop)) {
      return NextResponse.json({ error: 'Unauthorized counter device' }, { status: 401 });
    }

    const isCashJob =
      job.gatewayProvider === 'cash' || (job.paymentMethod || '').toLowerCase().includes('cash');
    const isAutoApproveAttempt = String(paymentMethod || '').toLowerCase().includes('auto-approve');

    if (action === 'approve' && isCashJob && isAutoApproveAttempt) {
      return NextResponse.json(
        { error: 'Cash orders require manual counter operator approval even when Auto-Approve is enabled.' },
        { status: 403 }
      );
    }

    if (action === 'reject') {
      const rejected = await db.updateJob(jobId, {
        status: 'uploaded',
        errorMessage: isCashJob
          ? 'Cash payment could not be confirmed at counter. Please pay at counter and request approval again.'
          : 'UTR payment could not be confirmed at counter. Please verify and submit again.',
      });
      return NextResponse.json({
        success: true,
        message: isCashJob
          ? 'Cash request declined and returned to customer'
          : 'UTR submission rejected and returned to customer for re-entry',
        job: rejected,
      });
    }

    const updated = await db.updateJob(jobId, {
      status: 'paid',
      utr: utr || job.utr,
      paymentId: isCashJob ? `cash_${Date.now()}` : paymentId,
      paymentMethod: job.utr
        ? `UPI Verified (UTR: ${job.utr})`
        : isCashJob
        ? 'Cash Paid (Counter Approved)'
        : paymentMethod,
      errorMessage: undefined,
    });

    const hasLiveAgent = shop ? await db.isAgentOnline(shop.id) : false;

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
