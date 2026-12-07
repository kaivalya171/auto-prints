import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  resolveGatewayConfig,
  verifyGatewayOrderStatus,
  verifyPaytmCallbackSignature,
} from '@/lib/upiGateway';

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderResultPage(success: boolean, title: string, detail: string) {
  const accent = success ? '#059669' : '#dc2626';
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #F7F5F0; color: #1c1917; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #fff; border: 1px solid #e7e5e4; border-radius: 16px; padding: 28px; text-align: center; max-width: 380px; width: 100%; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
    .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #fff; background: ${accent}; margin-bottom: 12px; }
    h2 { margin: 0 0 8px; font-size: 20px; }
    p { margin: 0 0 18px; font-size: 13px; color: #57534e; line-height: 1.5; }
    button { background: #ea580c; color: #fff; border: 0; border-radius: 10px; padding: 10px 18px; font-weight: 700; font-size: 13px; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${success ? 'Auto Prints • Paid' : 'Auto Prints • Notice'}</div>
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(detail)}</p>
    <button type="button" onclick="window.close()">Close & Return to Print Ticket</button>
  </div>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const params: Record<string, string> = {};
    form.forEach((value, key) => {
      if (typeof value === 'string') {
        params[key] = value;
      }
    });

    const orderId = String(params.ORDERID || '').trim();
    if (!orderId) {
      return renderResultPage(false, 'Missing Order ID', 'Paytm callback did not include an ORDERID.');
    }

    const job = await db.getJobByGatewayOrderNo(orderId);
    if (!job) {
      return renderResultPage(false, 'Order Not Found', `No matching print order found for ${orderId}.`);
    }

    const shop = await db.getShopById(job.shopId);
    if (!shop) {
      return renderResultPage(false, 'Shop Not Found', 'Counter shop record could not be loaded.');
    }

    const gwConfig = resolveGatewayConfig(shop);
    const merchantKey = String(gwConfig.paytmMerchantKey || '').trim();
    const checksum = String(params.CHECKSUMHASH || '').trim();

    if (merchantKey && checksum && !verifyPaytmCallbackSignature(params, merchantKey, checksum)) {
      return renderResultPage(false, 'Signature Verification Failed', 'Invalid Paytm checksum signature.');
    }

    const verified = await verifyGatewayOrderStatus(job, shop, true);
    if (verified.status === 'paid') {
      if (job.status !== 'paid' && job.status !== 'printing' && job.status !== 'completed') {
        await db.updateJob(job.id, {
          status: 'paid',
          utr: verified.utr || job.utr,
          paymentId: verified.txnId || job.paymentId || `pay_${Date.now()}`,
          paymentMethod: verified.paymentMethod || 'Paytm PG (Auto-Verified)',
          lastGatewayCheckedAt: new Date().toISOString(),
        });
      }
      return renderResultPage(
        true,
        `Payment Confirmed (${job.ticketNumber})`,
        `₹${job.totalPrice.toFixed(2)} received and sent to the printer. Return to your Auto Prints tab to track live printing.`
      );
    }

    return renderResultPage(
      false,
      'Payment Pending or Incomplete',
      String(params.RESPMSG || verified.message || 'If your money was deducted, return to your Auto Prints tab and tap Check Payment Status.')
    );
  } catch {
    return renderResultPage(false, 'Callback Error', 'Could not process Paytm confirmation. Return to your print tab to check status.');
  }
}
