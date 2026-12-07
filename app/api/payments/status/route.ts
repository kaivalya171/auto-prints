import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyGatewayOrderStatus } from '@/lib/upiGateway';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const jobId = searchParams.get('jobId');
    const force = searchParams.get('force') === 'true';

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

    if (job.status === 'refunded') {
      return NextResponse.json({
        success: true,
        jobStatus: 'refunded',
        gatewayStatus: 'pending',
        utr: job.utr,
        job,
      });
    }

    if (job.gatewayProvider === 'cash' || (job.paymentMethod || '').toLowerCase().includes('cash')) {
      return NextResponse.json({
        success: true,
        jobStatus: job.status,
        gatewayStatus: job.status === 'paid' || job.status === 'printing' || job.status === 'completed' ? 'paid' : 'pending',
        utr: job.utr,
        job,
      });
    }

    const checkResult = await verifyGatewayOrderStatus(job, shop, force);

    let currentJob = job;
    if (checkResult.status === 'paid' && job.status !== 'paid' && job.status !== 'printing' && job.status !== 'completed') {
      currentJob =
        (await db.updateJob(job.id, {
          status: 'paid',
          utr: checkResult.utr || job.utr,
          paymentId: checkResult.txnId || job.paymentId || `pay_${Date.now()}`,
          paymentMethod: checkResult.paymentMethod || 'UPI Gateway Verified',
          lastGatewayCheckedAt: new Date().toISOString(),
        })) || job;
    } else if (checkResult.status === 'expired' && (job.status === 'uploaded' || job.status === 'under_review')) {
      currentJob =
        (await db.updateJob(job.id, {
          status: 'expired',
          lastGatewayCheckedAt: new Date().toISOString(),
        })) || job;
    } else {
      await db.updateJob(job.id, {
        lastGatewayCheckedAt: new Date().toISOString(),
      });
    }

    return NextResponse.json({
      success: true,
      jobStatus: currentJob.status,
      gatewayStatus: checkResult.status,
      utr: currentJob.utr || checkResult.utr,
      job: currentJob,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
