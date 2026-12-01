import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { db } from '@/lib/db';
import {
  generateLoginId,
  generatePlainPassword,
  generateQrCodeId,
  hashPassword,
  isSuperAdminRequest,
  sanitizeShopForAdmin,
} from '@/lib/auth';
import { PlanTier } from '@/lib/types';

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return base || `shop-${Date.now()}`;
}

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
  if (!isSuperAdminRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const origin = getBaseOrigin(req);
  const shops = await db.listShops();
  const allJobs = await db.listJobs();

  const enriched = await Promise.all(
    shops.map(async (shop) => {
      const shopJobs = allJobs.filter((j) => j.shopId === shop.id);
      const completedJobs = shopJobs.filter((j) => j.status === 'completed' || j.status === 'paid' || j.status === 'printing');
      const revenue = completedJobs.reduce((acc, j) => acc + Number(j.totalPrice || 0), 0);
      const qrScanUrl = `${origin}/go/${shop.qrCodeId || ''}`;
      const qrDataUrl = shop.qrCodeId
        ? await QRCode.toDataURL(qrScanUrl, { width: 320, margin: 1 })
        : '';

      return {
        ...sanitizeShopForAdmin(shop),
        isOnline: await db.isAgentOnline(shop.id),
        totalJobs: shopJobs.length,
        revenue,
        qrScanUrl,
        qrDataUrl,
      };
    })
  );

  const summary = {
    totalShops: enriched.length,
    activeShops: enriched.filter((s) => s.subscriptionStatus === 'active').length,
    onlineShops: enriched.filter((s) => s.isOnline).length,
    soundboxShops: enriched.filter((s) => s.soundboxEnabled).length,
    totalRevenue: enriched.reduce((sum, s) => sum + s.revenue, 0),
  };

  return NextResponse.json({ success: true, shops: enriched, summary });
}

export async function POST(req: NextRequest) {
  if (!isSuperAdminRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Shop Name is required' }, { status: 400 });
    }

    // Ensure unique slug
    let slug = slugifyName(body.slug || name);
    if (await db.getShopBySlug(slug)) {
      slug = `${slug}-${crypto.randomInt(100, 999)}`;
    }

    // Ensure unique Login ID
    let loginId = String(body.loginId || '').trim().toUpperCase() || generateLoginId(name);
    while (await db.getShopByLoginId(loginId)) {
      loginId = generateLoginId(name);
    }

    const plainPassword = String(body.password || '').trim() || generatePlainPassword();
    const qrCodeId = generateQrCodeId();
    const planTier: PlanTier = body.planTier === 'pro_soundbox' ? 'pro_soundbox' : 'basic';
    const soundboxEnabled = body.soundboxEnabled !== undefined ? Boolean(body.soundboxEnabled) : planTier === 'pro_soundbox';

    const notificationSecret = soundboxEnabled
      ? `sbx_${crypto.randomBytes(12).toString('hex')}`
      : '';

    const shop = await db.upsertShop({
      slug,
      name,
      ownerName: String(body.ownerName || 'Shopkeeper').trim(),
      phone: String(body.phone || '').trim(),
      location: String(body.location || '').trim(),
      upiId: String(body.upiId || '').trim(),
      pricing: {
        bwPerPage: Number(body.bwPerPage ?? 2),
        colorPerPage: Number(body.colorPerPage ?? 10),
        duplexExtra: Number(body.duplexExtra ?? 0),
      },
      upiGateway: soundboxEnabled
        ? {
            provider: 'notification_listener',
            notificationSecret,
            enableUniquePaiseOffset: true,
          }
        : {
            provider: 'direct_upi',
          },
      loginId,
      passwordHash: hashPassword(plainPassword),
      qrCodeId,
      subscriptionStatus: 'active',
      planTier,
      soundboxEnabled,
      isOpen: true,
    });

    const origin = getBaseOrigin(req);
    const qrScanUrl = `${origin}/go/${qrCodeId}`;
    const qrDataUrl = await QRCode.toDataURL(qrScanUrl, { width: 400, margin: 1 });

    return NextResponse.json({
      success: true,
      shop: sanitizeShopForAdmin(shop),
      credentials: {
        shopId: shop.id,
        slug: shop.slug,
        loginId,
        password: plainPassword,
        qrCodeId,
        qrScanUrl,
        qrDataUrl,
        notificationSecret: notificationSecret || undefined,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to provision shop';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isSuperAdminRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { slug, shopId, action } = body;
    const shop = slug ? await db.getShopBySlug(slug) : shopId ? await db.getShopById(shopId) : null;
    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    const origin = getBaseOrigin(req);
    let newPassword: string | undefined;
    let newQrDataUrl: string | undefined;
    let newQrScanUrl: string | undefined;

    if (action === 'toggle_subscription') {
      const nextStatus = shop.subscriptionStatus === 'suspended' ? 'active' : 'suspended';
      const updated = await db.updateShop(shop.slug, { subscriptionStatus: nextStatus });
      if (nextStatus === 'suspended') {
        await db.revokeQrSessionsForShop(shop.id);
      }
      return NextResponse.json({ success: true, shop: updated ? sanitizeShopForAdmin(updated) : null });
    }

    if (action === 'toggle_soundbox') {
      const nextEnabled = !shop.soundboxEnabled;
      const nextPlan: PlanTier = nextEnabled ? 'pro_soundbox' : 'basic';
      const currentGw = shop.upiGateway || { provider: 'direct_upi' };
      const updated = await db.updateShop(shop.slug, {
        soundboxEnabled: nextEnabled,
        planTier: nextPlan,
        upiGateway: nextEnabled
          ? {
              ...currentGw,
              provider: 'notification_listener',
              notificationSecret: currentGw.notificationSecret || `sbx_${crypto.randomBytes(12).toString('hex')}`,
              enableUniquePaiseOffset: true,
            }
          : {
              ...currentGw,
              provider: currentGw.provider === 'notification_listener' ? 'direct_upi' : currentGw.provider,
            },
      });
      return NextResponse.json({ success: true, shop: updated ? sanitizeShopForAdmin(updated) : null });
    }

    if (action === 'reset_device') {
      const updated = await db.updateShop(shop.slug, {
        boundDeviceId: null,
        boundDeviceName: null,
        deviceTokenHash: null,
      });
      return NextResponse.json({ success: true, shop: updated ? sanitizeShopForAdmin(updated) : null });
    }

    if (action === 'rotate_qr') {
      const nextQrId = generateQrCodeId();
      await db.revokeQrSessionsForShop(shop.id);
      const updated = await db.updateShop(shop.slug, { qrCodeId: nextQrId });
      newQrScanUrl = `${origin}/go/${nextQrId}`;
      newQrDataUrl = await QRCode.toDataURL(newQrScanUrl, { width: 400, margin: 1 });
      return NextResponse.json({
        success: true,
        shop: updated ? sanitizeShopForAdmin(updated) : null,
        qrScanUrl: newQrScanUrl,
        qrDataUrl: newQrDataUrl,
      });
    }

    if (action === 'reset_password') {
      newPassword = String(body.newPassword || '').trim() || generatePlainPassword();
      const updated = await db.updateShop(shop.slug, { passwordHash: hashPassword(newPassword) });
      return NextResponse.json({
        success: true,
        shop: updated ? sanitizeShopForAdmin(updated) : null,
        newPassword,
      });
    }

    // Generic field updates from Super Admin
    const updates: Record<string, unknown> = {};
    if (body.subscriptionStatus) updates.subscriptionStatus = body.subscriptionStatus;
    if (body.planTier) updates.planTier = body.planTier;
    if (body.soundboxEnabled !== undefined) updates.soundboxEnabled = Boolean(body.soundboxEnabled);
    if (body.name) updates.name = String(body.name).trim();
    if (body.pricing) updates.pricing = body.pricing;
    if (body.isOpen !== undefined) updates.isOpen = Boolean(body.isOpen);

    const updated = await db.updateShop(shop.slug, updates);
    return NextResponse.json({ success: true, shop: updated ? sanitizeShopForAdmin(updated) : null });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update shop';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isSuperAdminRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const slug = searchParams.get('slug');
  const id = searchParams.get('id');
  const shop = slug ? await db.getShopBySlug(slug) : id ? await db.getShopById(id) : null;
  if (!shop) {
    return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  }

  await db.revokeQrSessionsForShop(shop.id);
  await db.deleteShop(shop.slug);
  return NextResponse.json({ success: true });
}
