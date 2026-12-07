import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSupabaseEnv } from '@/lib/storage';
import {
  isSuperAdminRequest,
  sanitizeShopForAdmin,
  sanitizeShopForPublic,
  sha256,
  verifyDesktopDeviceForShop,
} from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const listAll = searchParams.get('all') === 'true';

    if (listAll) {
      if (!isSuperAdminRequest(req)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const shops = (await db.listShops()).map(sanitizeShopForAdmin);
      return NextResponse.json({ success: true, shops });
    }

    const slug = searchParams.get('slug');
    if (!slug) {
      return NextResponse.json({ error: 'slug is required' }, { status: 400 });
    }
    const shop = await db.getShopBySlug(slug);

    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    const deviceToken = req.headers.get('x-device-token') || '';
    const isAuthedDevice = Boolean(deviceToken && shop.deviceTokenHash === sha256(deviceToken));
    const isAdmin = isSuperAdminRequest(req);

    const agentStatus = await db.getAgentStatus(shop.id);
    const consumablesStatus = await db.getShopConsumablesStatus(shop.slug);

    return NextResponse.json({
      success: true,
      shop: isAuthedDevice || isAdmin ? sanitizeShopForAdmin(shop) : sanitizeShopForPublic(shop),
      agentStatus,
      consumablesStatus,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      name,
      ownerName,
      phone,
      location,
      slug,
      oldSlug,
      upiId,
      upiGateway,
      pricing,
      printerName,
      printers,
      activePrinterId,
      bulkDiscountThreshold,
      bulkDiscountPercent,
      isOpen,
      noticeMessage,
    } = body;

    if (!name || !slug) {
      return NextResponse.json({ error: 'Shop name and slug are required' }, { status: 400 });
    }

    const isAdmin = isSuperAdminRequest(req);
    const existingShop =
      (await db.getShopBySlug(slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'))) ||
      (oldSlug ? await db.getShopBySlug(String(oldSlug).toLowerCase().replace(/[^a-z0-9-]/g, '-')) : null);

    if (existingShop && (existingShop.deviceTokenHash || existingShop.loginId)) {
      if (!verifyDesktopDeviceForShop(req, existingShop)) {
        return NextResponse.json({ error: 'Unauthorized counter device' }, { status: 401 });
      }
    } else if (!existingShop && (getSupabaseEnv().enabled || process.env.VERCEL === '1') && !isAdmin) {
      return NextResponse.json({ error: 'Shop provisioning requires Super Admin authorization' }, { status: 401 });
    }

    // Non-admin saves on existing shops must preserve the admin-assigned plan & verification provider
    const resolvedUpiGateway =
      existingShop && !isAdmin
        ? {
            ...(existingShop.upiGateway || { provider: 'direct_upi' }),
            ...(upiGateway && typeof upiGateway === 'object'
              ? {
                  notificationSecret:
                    upiGateway.notificationSecret !== undefined
                      ? upiGateway.notificationSecret
                      : existingShop.upiGateway?.notificationSecret,
                  enableUniquePaiseOffset:
                    upiGateway.enableUniquePaiseOffset !== undefined
                      ? upiGateway.enableUniquePaiseOffset
                      : existingShop.upiGateway?.enableUniquePaiseOffset,
                }
              : {}),
            provider: existingShop.upiGateway?.provider || (existingShop.soundboxEnabled ? 'notification_listener' : 'direct_upi'),
          }
        : upiGateway || { provider: 'direct_upi' };

    const upserted = await db.upsertShop({
      slug,
      oldSlug,
      name,
      ownerName: ownerName || '',
      phone: phone || '',
      location: location || '',
      upiId: upiId || '',
      upiGateway: resolvedUpiGateway,
      isOpen: isOpen ?? true,
      noticeMessage: noticeMessage || '',
      autoPrintEnabled: true,
      printerName: printerName || 'Default Printer',
      printers,
      activePrinterId,
      bulkDiscountThreshold: bulkDiscountThreshold !== undefined ? Number(bulkDiscountThreshold) : undefined,
      bulkDiscountPercent: bulkDiscountPercent !== undefined ? Number(bulkDiscountPercent) : undefined,
      pricing: pricing || {
        bwPerPage: 2,
        colorPerPage: 10,
        duplexExtra: 0,
      },
    });

    return NextResponse.json({ success: true, shop: upserted }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json();
    const slug = searchParams.get('slug') || body.slug;

    if (!slug) {
      return NextResponse.json({ error: 'Shop slug is required' }, { status: 400 });
    }

    const existing = await db.getShopBySlug(slug);
    if (!existing) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    if ((existing.deviceTokenHash || existing.loginId) && !verifyDesktopDeviceForShop(req, existing)) {
      return NextResponse.json({ error: 'Unauthorized counter device' }, { status: 401 });
    }

    const sanitizedUpdates = { ...body };
    if (!isSuperAdminRequest(req)) {
      delete sanitizedUpdates.planTier;
      delete sanitizedUpdates.soundboxEnabled;
      delete sanitizedUpdates.subscriptionStatus;
      if (sanitizedUpdates.upiGateway) {
        sanitizedUpdates.upiGateway = {
          ...(existing.upiGateway || { provider: 'direct_upi' }),
          ...sanitizedUpdates.upiGateway,
          provider: existing.upiGateway?.provider || (existing.soundboxEnabled ? 'notification_listener' : 'direct_upi'),
        };
      }
    }

    const updated = await db.updateShop(slug, sanitizedUpdates);
    if (!updated) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      shop: updated,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get('slug');
    if (!slug) {
      return NextResponse.json({ error: 'slug query parameter is required' }, { status: 400 });
    }
    const existing = await db.getShopBySlug(slug);
    if (!existing) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }
    if ((existing.deviceTokenHash || existing.loginId) && !isSuperAdminRequest(req)) {
      return NextResponse.json({ error: 'Super Admin authorization required to delete provisioned shops' }, { status: 401 });
    }
    const deleted = await db.deleteShop(slug);
    if (!deleted) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
