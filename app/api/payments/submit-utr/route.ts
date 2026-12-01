import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { MAX_UTR_ATTEMPTS } from '@/lib/upiGateway';

export async function POST(req: NextRequest) {
  try {
    const { jobId, utr } = await req.json();

    if (!jobId) {
      return NextResponse.json({ error: 'jobId is required' }, { status: 400 });
    }

    const cleanUtr = String(utr || '').trim();
    if (!/^\d{12}$/.test(cleanUtr)) {
      return NextResponse.json(
        { error: 'UTR must be the exact 12-digit transaction reference number shown in your UPI app.' },
        { status: 400 }
      );
    }

    const job = await db.getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    if (job.status === 'paid' || job.status === 'printing' || job.status === 'completed') {
      return NextResponse.json({ success: true, job, message: 'Order is already paid.' });
    }

    const attempts = job.utrAttempts || 0;
    if (attempts >= MAX_UTR_ATTEMPTS) {
      return NextResponse.json(
        { error: 'Maximum UTR submission attempts reached for this order. Please ask the counter staff.' },
        { status: 429 }
      );
    }

    const updated = await db.updateJob(job.id, {
      status: 'under_review',
      utr: cleanUtr,
      utrAttempts: attempts + 1,
      utrSubmittedAt: new Date().toISOString(),
      paymentMethod: `Direct UPI (UTR: ${cleanUtr})`,
    });

    return NextResponse.json({
      success: true,
      message: 'UTR submitted! Counter staff will verify and start printing in seconds.',
      job: updated,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
