import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getPaytmBaseUrl, resolveGatewayConfig } from '@/lib/upiGateway';

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const jobId = String(searchParams.get('jobId') || '').trim();
  const txnToken = String(searchParams.get('txnToken') || '').trim();

  if (!jobId || !txnToken) {
    return new NextResponse('Missing payment session parameters.', { status: 400 });
  }

  const job = await db.getJob(jobId);
  if (!job || !job.gatewayOrderNo) {
    return new NextResponse('Print order not found.', { status: 404 });
  }

  const shop = await db.getShopById(job.shopId);
  if (!shop) {
    return new NextResponse('Shop not found.', { status: 404 });
  }

  const gwConfig = resolveGatewayConfig(shop);
  const mid = String(gwConfig.paytmMid || '').trim();
  if (!mid) {
    return new NextResponse('Paytm Merchant ID is not configured.', { status: 400 });
  }

  const baseUrl = getPaytmBaseUrl(gwConfig);
  const orderId = job.gatewayOrderNo;
  const actionUrl = `${baseUrl}/theia/api/v1/showPaymentPage?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(orderId)}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Redirecting to Paytm Checkout...</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #F7F5F0; color: #1c1917; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { background: #fff; border: 1px solid #e7e5e4; border-radius: 16px; padding: 28px; text-align: center; max-width: 360px; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
    h2 { margin: 0 0 8px; font-size: 18px; }
    p { margin: 0; font-size: 13px; color: #57534e; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Opening Paytm Checkout…</h2>
    <p>Please do not close or refresh this window.</p>
  </div>
  <form id="paytmForm" method="post" action="${escapeHtml(actionUrl)}">
    <input type="hidden" name="mid" value="${escapeHtml(mid)}" />
    <input type="hidden" name="orderId" value="${escapeHtml(orderId)}" />
    <input type="hidden" name="txnToken" value="${escapeHtml(txnToken)}" />
  </form>
  <script>document.getElementById('paytmForm').submit();</script>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
