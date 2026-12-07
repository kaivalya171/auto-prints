import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { db } from '@/lib/db';
import {
  extractAdminVisiblePassword,
  generateLoginId,
  generatePlainPassword,
  generateQrCodeId,
  hashPassword,
  isSuperAdminRequest,
  sanitizeShopForAdmin,
} from '@/lib/auth';
import { PlanTier, UpiGatewayProvider } from '@/lib/types';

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
        visiblePassword: extractAdminVisiblePassword(shop.passwordHash),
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
    const VALID_PROVIDERS: UpiGatewayProvider[] = [
      'direct_upi',
      'notification_listener',
      'phonepe_pg',
      'paytm_business',
      'upi_gateway_remote',
      'cash',
    ];
    const requestedProvider = VALID_PROVIDERS.includes(body.paymentProvider)
      ? (body.paymentProvider as UpiGatewayProvider)
      : undefined;
    const soundboxEnabled =
      requestedProvider !== undefined
        ? requestedProvider === 'notification_listener'
        : body.soundboxEnabled !== undefined
        ? Boolean(body.soundboxEnabled)
        : body.planTier === 'pro_soundbox';
    const planTier: PlanTier = soundboxEnabled ? 'pro_soundbox' : 'basic';
    const finalProvider: UpiGatewayProvider =
      requestedProvider || (soundboxEnabled ? 'notification_listener' : 'direct_upi');

    const notificationSecret = soundboxEnabled
      ? `sbx_${crypto.randomBytes(12).toString('hex')}`
      : '';

    const requestedPaytmMid =
      typeof body.paytmMid === 'string' ? body.paytmMid.trim() : undefined;
    const requestedPaytmKey =
      typeof body.paytmMerchantKey === 'string' ? body.paytmMerchantKey.trim() : undefined;
    const requestedPaytmWebsite =
      typeof body.paytmWebsite === 'string' ? body.paytmWebsite.trim() : undefined;
    const requestedPaytmEnv =
      body.paytmEnv === 'sandbox' || body.paytmEnv === 'production' ? body.paytmEnv : undefined;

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
      upiGateway:
        finalProvider === 'notification_listener'
          ? {
              provider: 'notification_listener',
              notificationSecret,
              enableUniquePaiseOffset: true,
              ...(requestedPaytmMid ? { paytmMid: requestedPaytmMid } : {}),
              ...(requestedPaytmKey ? { paytmMerchantKey: requestedPaytmKey } : {}),
              ...(requestedPaytmWebsite ? { paytmWebsite: requestedPaytmWebsite } : {}),
              ...(requestedPaytmEnv ? { paytmEnv: requestedPaytmEnv } : {}),
            }
          : {
              provider: finalProvider,
              ...(requestedPaytmMid ? { paytmMid: requestedPaytmMid } : {}),
              ...(requestedPaytmKey ? { paytmMerchantKey: requestedPaytmKey } : {}),
              ...(requestedPaytmWebsite ? { paytmWebsite: requestedPaytmWebsite } : {}),
              ...(requestedPaytmEnv ? { paytmEnv: requestedPaytmEnv } : {}),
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

    // Generic / full details update from Super Admin Edit Modal
    const updates: Record<string, unknown> = {};
    if (body.subscriptionStatus) updates.subscriptionStatus = body.subscriptionStatus;
    if (body.name !== undefined && String(body.name).trim()) updates.name = String(body.name).trim();
    if (body.ownerName !== undefined) updates.ownerName = String(body.ownerName).trim();
    if (body.phone !== undefined) updates.phone = String(body.phone).trim();
    if (body.location !== undefined) updates.location = String(body.location).trim();
    if (body.upiId !== undefined) updates.upiId = String(body.upiId).trim();
    if (body.noticeMessage !== undefined) updates.noticeMessage = String(body.noticeMessage).trim();
    if (body.pricing) {
      updates.pricing = {
        bwPerPage: Number(body.pricing.bwPerPage ?? shop.pricing.bwPerPage ?? 2),
        colorPerPage: Number(body.pricing.colorPerPage ?? shop.pricing.colorPerPage ?? 10),
        duplexExtra: Number(body.pricing.duplexExtra ?? shop.pricing.duplexExtra ?? 0),
      };
    }
    if (body.isOpen !== undefined) updates.isOpen = Boolean(body.isOpen);

    if (body.loginId !== undefined) {
      const nextLogin = String(body.loginId).trim().toUpperCase();
      if (!nextLogin) {
        return NextResponse.json({ error: 'Login ID cannot be empty' }, { status: 400 });
      }
      if (nextLogin.toLowerCase() !== (shop.loginId || '').toLowerCase()) {
        const conflict = await db.getShopByLoginId(nextLogin);
        if (conflict && conflict.id !== shop.id) {
          return NextResponse.json({ error: `Login ID "${nextLogin}" is already assigned to another shop.` }, { status: 409 });
        }
      }
      updates.loginId = nextLogin;
    }

    if (body.newPassword && String(body.newPassword).trim()) {
      updates.passwordHash = hashPassword(String(body.newPassword).trim());
    }

    if (
      body.paymentProvider !== undefined ||
      body.planTier !== undefined ||
      body.soundboxEnabled !== undefined ||
      body.paytmMid !== undefined ||
      body.paytmMerchantKey !== undefined ||
      body.paytmWebsite !== undefined ||
      body.paytmEnv !== undefined
    ) {
      const VALID_PROVIDERS: UpiGatewayProvider[] = [
        'direct_upi',
        'notification_listener',
        'phonepe_pg',
        'paytm_business',
        'upi_gateway_remote',
        'cash',
      ];
      const requestedProvider = VALID_PROVIDERS.includes(body.paymentProvider)
        ? (body.paymentProvider as UpiGatewayProvider)
        : undefined;
      const currentGw = shop.upiGateway || { provider: 'direct_upi' };
      const nextSoundbox =
        requestedProvider !== undefined
          ? requestedProvider === 'notification_listener'
          : body.soundboxEnabled !== undefined
          ? Boolean(body.soundboxEnabled)
          : body.planTier !== undefined
          ? body.planTier === 'pro_soundbox'
          : currentGw.provider === 'notification_listener';
      const nextPlan: PlanTier = nextSoundbox ? 'pro_soundbox' : 'basic';
      updates.planTier = nextPlan;
      updates.soundboxEnabled = nextSoundbox;
      const finalProvider: UpiGatewayProvider =
        requestedProvider ||
        (body.soundboxEnabled === undefined && body.planTier === undefined
          ? currentGw.provider
          : nextSoundbox
          ? 'notification_listener'
          : currentGw.provider === 'notification_listener'
          ? 'direct_upi'
          : currentGw.provider);
      const nextPaytmMid =
        body.paytmMid !== undefined ? String(body.paytmMid || '').trim() : currentGw.paytmMid;
      const nextPaytmKey =
        body.paytmMerchantKey !== undefined
          ? String(body.paytmMerchantKey || '').trim()
          : currentGw.paytmMerchantKey;
      const nextPaytmWebsite =
        body.paytmWebsite !== undefined
          ? String(body.paytmWebsite || '').trim()
          : currentGw.paytmWebsite;
      const nextPaytmEnv =
        body.paytmEnv === 'sandbox' || body.paytmEnv === 'production'
          ? body.paytmEnv
          : currentGw.paytmEnv;
      updates.upiGateway =
        finalProvider === 'notification_listener'
          ? {
              ...currentGw,
              provider: 'notification_listener',
              notificationSecret: currentGw.notificationSecret || `sbx_${crypto.randomBytes(12).toString('hex')}`,
              enableUniquePaiseOffset: true,
              paytmMid: nextPaytmMid,
              paytmMerchantKey: nextPaytmKey,
              paytmWebsite: nextPaytmWebsite,
              paytmEnv: nextPaytmEnv,
            }
          : {
              ...currentGw,
              provider: finalProvider,
              paytmMid: nextPaytmMid,
              paytmMerchantKey: nextPaytmKey,
              paytmWebsite: nextPaytmWebsite,
              paytmEnv: nextPaytmEnv,
            };
    }

    const updated = await db.updateShop(shop.slug, updates);
    return NextResponse.json({
      success: true,
      shop: updated
        ? {
            ...sanitizeShopForAdmin(updated),
            visiblePassword: extractAdminVisiblePassword(updated.passwordHash),
          }
        : null,
    });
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
