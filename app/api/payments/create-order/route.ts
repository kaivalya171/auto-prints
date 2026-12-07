import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { allocateUniquePayableAmount, createUpiGatewayOrder, resolveGatewayConfig } from '@/lib/upiGateway';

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
      return NextResponse.json({ error: 'Shop subscription is suspended' }, { status: 403 });
    }

    const gwConfig = resolveGatewayConfig(shop);
    const hasSignedPaytmPg = Boolean(
      gwConfig.provider === 'paytm_business' &&
        gwConfig.paytmMid?.trim() &&
        gwConfig.paytmMerchantKey?.trim()
    );
    const requiresLocalUpi =
      gwConfig.provider === 'direct_upi' ||
      (gwConfig.provider === 'paytm_business' && !hasSignedPaytmPg) ||
      gwConfig.provider === 'notification_listener';

    if (requiresLocalUpi && (!shop.upiId || !shop.upiId.trim())) {
      return NextResponse.json(
        { error: 'Shopkeeper UPI ID is not configured yet. Please configure UPI ID in the Counter Manager desktop app.' },
        { status: 400 }
      );
    }

    // Apply collision-free unique paise offset (e.g. ₹10.01) for Soundbox/Notification Add-On when enabled
    let effectiveJob = job;
    if (gwConfig.provider === 'notification_listener' && gwConfig.enableUniquePaiseOffset !== false) {
      const shopJobs = await db.listJobs(shop.id);
      const uniqueAmount = allocateUniquePayableAmount(job.totalPrice, job.id, shopJobs);
      if (uniqueAmount !== job.totalPrice) {
        effectiveJob = (await db.updateJob(job.id, { totalPrice: uniqueAmount })) || { ...job, totalPrice: uniqueAmount };
      }
    }

    const appOrigin = new URL(req.url).origin;
    const gatewayOrder = await createUpiGatewayOrder(effectiveJob, shop, appOrigin);

    await db.updateJob(effectiveJob.id, {
      gatewayOrderNo: gatewayOrder.orderNo,
      gatewayProvider: gatewayOrder.provider,
      paymentExpiresAt: gatewayOrder.expiresAt,
    });

    return NextResponse.json({
      success: true,
      orderNo: gatewayOrder.orderNo,
      provider: gatewayOrder.provider,
      upiLink: gatewayOrder.upiLink,
      upiQrDataUrl: gatewayOrder.upiQrDataUrl,
      paymentUrl: gatewayOrder.paymentUrl,
      expiresAt: gatewayOrder.expiresAt,
      payeeName: shop.name || 'Print Counter',
      upiId: shop.upiId || '',
      amount: effectiveJob.totalPrice,
      ticketNumber: effectiveJob.ticketNumber,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    console.error('Create UPI gateway order error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
