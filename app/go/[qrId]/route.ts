import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

/**
 * Dynamic Counter QR Entry Point: /go/[qrCodeId]
 * Only scanning a valid shop QR issues a fresh cryptographic session token
 * and redirects to /kiosk?shop=<shopId>&token=<token>.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ qrId: string }> }
) {
  const { qrId } = await params;
  const shop = await db.getShopByQrCodeId(String(qrId || '').trim());

  if (!shop) {
    return NextResponse.redirect(new URL('/kiosk?error=invalid_qr', req.url));
  }

  if (shop.subscriptionStatus === 'suspended') {
    return NextResponse.redirect(new URL('/kiosk?error=suspended', req.url));
  }

  const session = await db.createQrSession(shop.id, shop.qrCodeId || qrId, 25);
  const target = new URL('/kiosk', req.url);
  target.searchParams.set('shop', shop.id);
  target.searchParams.set('token', session.token);

  return NextResponse.redirect(target, 302);
}
