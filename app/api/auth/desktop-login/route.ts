import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  generateDeviceToken,
  sanitizeShopForAdmin,
  sha256,
  verifyPassword,
} from '@/lib/auth';

function getBaseOrigin(req: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl && !envUrl.includes('localhost')) {
    return envUrl.replace(/\/+$/, '');
  }
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const proto = req.headers.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https');
  if (host) return `${proto}://${host}`;
  return (envUrl || 'http://localhost:3000').replace(/\/+$/, '');
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || req.headers.get('x-device-token') || '';
  if (!token) {
    return NextResponse.json({ error: 'Missing device token' }, { status: 401 });
  }

  const shop = await db.getShopByDeviceTokenHash(sha256(token));
  if (!shop) {
    return NextResponse.json({ error: 'Session revoked or device reset by Super Admin' }, { status: 401 });
  }

  const origin = getBaseOrigin(req);
  return NextResponse.json({
    success: true,
    shop: sanitizeShopForAdmin(shop),
    qrScanUrl: shop.qrCodeId ? `${origin}/go/${shop.qrCodeId}` : '',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const loginId = String(body.loginId || '').trim();
    const password = String(body.password || '');
    const deviceId = String(body.deviceId || '').trim();
    const deviceName = String(body.deviceName || 'Counter PC').trim();

    if (!loginId || !password) {
      return NextResponse.json({ error: 'Login ID and Password are required' }, { status: 400 });
    }
    if (!deviceId) {
      return NextResponse.json({ error: 'Device ID is required for counter binding' }, { status: 400 });
    }

    const shop = await db.getShopByLoginId(loginId);
    if (!shop || !verifyPassword(password, shop.passwordHash)) {
      return NextResponse.json({ error: 'Invalid Login ID or Password' }, { status: 401 });
    }

    if (shop.subscriptionStatus === 'suspended') {
      return NextResponse.json(
        { error: 'This shop subscription is currently suspended. Contact Super Admin.' },
        { status: 403 }
      );
    }

    // 1-PC Hardware Lock enforcement
    if (shop.boundDeviceId && shop.boundDeviceId !== deviceId) {
      return NextResponse.json(
        {
          error: `Account already locked to "${shop.boundDeviceName || 'another PC'}". Ask Super Admin to click "Reset Device" to move PCs.`,
        },
        { status: 403 }
      );
    }

    const deviceToken = generateDeviceToken();
    const updated = await db.updateShop(shop.slug, {
      boundDeviceId: deviceId,
      boundDeviceName: deviceName,
      deviceTokenHash: sha256(deviceToken),
      lastLoginAt: new Date().toISOString(),
    });

    const origin = getBaseOrigin(req);
    const activeShop = updated || shop;

    return NextResponse.json({
      success: true,
      deviceToken,
      shop: sanitizeShopForAdmin(activeShop),
      qrScanUrl: activeShop.qrCodeId ? `${origin}/go/${activeShop.qrCodeId}` : '',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Desktop authentication failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
