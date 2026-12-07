import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyGatewayWebhookSignature } from '@/lib/upiGateway';

/**
 * Webhook consumer compatible with github.com/mynkdev-21/upi-gateway:
 * Verifies X-Signature: t=<unix-seconds>,v1=<hex-hmac> (5-minute window),
 * deduplicates using X-Event-Id / event_id, and handles order.paid,
 * order.expired, and order.under_review events.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signatureHeader = req.headers.get('x-signature') || '';
    const headerEventId = req.headers.get('x-event-id') || '';

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const dataObj = (payload.data as Record<string, unknown>) || payload;
    const orderNo = String(dataObj.order_id || payload.order_id || '');
    const clientOrderId = String(dataObj.client_order_id || payload.client_order_id || '');
    const eventType = String(payload.event || req.headers.get('x-event') || '');
    const eventId = String(payload.event_id || headerEventId || '');

    const job =
      (orderNo ? await db.getJobByGatewayOrderNo(orderNo) : null) ||
      (clientOrderId ? await db.getJob(clientOrderId) : null);

    if (!job) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const shop = await db.getShopById(job.shopId);
    const webhookSecret = shop?.upiGateway?.webhookSecret || process.env.UPI_GATEWAY_WEBHOOK_SECRET || '';

    if (webhookSecret) {
      const isValid = verifyGatewayWebhookSignature(rawBody, signatureHeader, webhookSecret);
      if (!isValid) {
        return NextResponse.json({ error: 'Invalid or expired webhook signature' }, { status: 401 });
      }
    }

    // Deduplicate webhook delivery by event_id
    if (eventId) {
      if (await db.hasWebhookEvent(eventId)) {
        return NextResponse.json({ status: 'ok', duplicate: true });
      }
      await db.recordWebhookEvent(eventId);
    }

    if (job.gatewayProvider === 'cash' || (job.paymentMethod || '').toLowerCase().includes('cash')) {
      return NextResponse.json({ status: 'ignored', reason: 'Cash jobs require explicit counter operator approval' });
    }

    if (eventType === 'order.paid') {
      if (job.status !== 'completed' && job.status !== 'printing' && job.status !== 'refunded') {
        const utr = String(dataObj.utr || payload.utr || '');
        const txnId = String(dataObj.txn_id || orderNo || `pay_${Date.now()}`);
        await db.updateJob(job.id, {
          status: 'paid',
          utr: utr || job.utr,
          paymentId: txnId,
          paymentMethod: utr ? `UPI Gateway (UTR: ${utr})` : 'UPI Gateway Verified',
        });
      }
    } else if (eventType === 'order.under_review') {
      if (job.status === 'uploaded') {
        const utr = String(dataObj.utr || payload.utr || '');
        await db.updateJob(job.id, {
          status: 'under_review',
          utr: utr || job.utr,
          utrSubmittedAt: new Date().toISOString(),
        });
      }
    } else if (eventType === 'order.expired') {
      if (job.status === 'uploaded' || job.status === 'under_review') {
        await db.updateJob(job.id, { status: 'expired' });
      }
    }

    return NextResponse.json({ status: 'ok' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    console.error('UPI Gateway webhook error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
