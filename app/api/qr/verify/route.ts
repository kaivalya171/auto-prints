import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { KIOSK_COOKIE_NAME, sanitizeShopForPublic, sha256 } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const shopId = String(searchParams.get('shop') || '').trim();
  const token = String(searchParams.get('token') || '').trim();

  if (!shopId || !token) {
    return NextResponse.json(
      { error: 'Counter QR scan required. Direct access without a valid QR token is not allowed.' },
      { status: 403 }
    );
  }

  const shop = await db.getShopById(shopId);
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  if (shop.subscriptionStatus === 'suspended') {
    return NextResponse.json(
      { error: 'This counter is temporarily unavailable (subscription inactive).' },
      { status: 403 }
    );
  }

  const existingCookie = req.cookies.get(KIOSK_COOKIE_NAME)?.value || null;
  const existingCookieHash = existingCookie ? sha256(existingCookie) : null;
  const freshCookieRaw = crypto.randomBytes(24).toString('hex');
  const freshCookieHash = sha256(freshCookieRaw);

  const bindResult = await db.bindQrSessionCookie(token, shop.id, existingCookieHash, freshCookieHash);
  if (!bindResult.ok) {
    return NextResponse.json(
      { error: bindResult.reason || 'Invalid QR session token' },
      { status: 403 }
    );
  }

  const consumablesStatus = await db.getShopConsumablesStatus(shop.slug);
  const res = NextResponse.json({
    success: true,
    shop: sanitizeShopForPublic(shop),
    consumablesStatus,
    expiresAt: bindResult.session?.expiresAt,
  });

  if (bindResult.assignedNewCookie) {
    res.cookies.set(KIOSK_COOKIE_NAME, freshCookieRaw, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 30,
    });
  }

  return res;
}
