import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parsePaymentNotification } from '@/lib/upiGateway';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Soundbox / Android Notification Listener Auto-Verification Webhook
 * Receives forwarded UPI app / Bank SMS notifications from the counter's Android phone,
 * validates the shop secret, matches the exact paise amount to the pending order,
 * and triggers automatic zero-click printing.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const slug = String(body.slug || body.shopSlug || req.nextUrl.searchParams.get('slug') || '').trim();
    const secret = String(body.secret || req.headers.get('x-notification-secret') || '').trim();
    const title = String(body.title || body.app || '').trim();
    const text = String(body.text || body.body || body.message || body.content || '').trim();

    if (!slug) {
      return NextResponse.json({ error: 'Shop slug is required' }, { status: 400 });
    }

    const shop = await db.getShopBySlug(slug);
    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    const expectedSecret = shop.upiGateway?.notificationSecret || '';
    if (!expectedSecret || !secret || !safeEqual(secret, expectedSecret)) {
      return NextResponse.json({ error: 'Invalid or missing Soundbox Listener Secret' }, { status: 401 });
    }

    const parsed = parsePaymentNotification(title, text);
    if (!parsed.isCredit || !parsed.amountPaise) {
      return NextResponse.json({
        success: true,
        matched: false,
        ignored: true,
        reason: parsed.reason || 'Notification ignored (not an incoming credit)',
      });
    }

    const now = Date.now();
    // Match oldest unexpired pending job for this shop with exact paise match (FIFO)
    const shopJobs = (await db.listJobs(shop.id)).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    const matchedJob = shopJobs.find((j) => {
      if (j.gatewayProvider === 'cash' || (j.paymentMethod || '').toLowerCase().includes('cash')) return false;
      if (j.status !== 'uploaded' && j.status !== 'under_review') return false;
      if (j.paymentExpiresAt && new Date(j.paymentExpiresAt).getTime() <= now) return false;
      return Math.round(Number(j.totalPrice) * 100) === parsed.amountPaise;
    });

    if (!matchedJob) {
      return NextResponse.json({
        success: true,
        matched: false,
        amountRs: parsed.amountRs,
        reason: `No pending order matching ₹${parsed.amountRs?.toFixed(2)}`,
      });
    }

    const updated = await db.updateJob(matchedJob.id, {
      status: 'paid',
      utr: parsed.utr || matchedJob.utr,
      paymentId: parsed.utr || `sbx_${Date.now()}`,
      paymentMethod: parsed.utr
        ? `Soundbox Auto-Verified (UTR: ${parsed.utr})`
        : 'Soundbox Auto-Verified',
      errorMessage: undefined,
    });

    return NextResponse.json({
      success: true,
      matched: true,
      amountRs: parsed.amountRs,
      utr: parsed.utr,
      job: updated,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
