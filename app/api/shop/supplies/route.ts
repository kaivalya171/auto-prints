import { NextRequest, NextResponse } from 'next/server';
import { db, eventBus } from '@/lib/db';
import { PrinterDevice } from '@/lib/types';
import { verifyDesktopDeviceForShop } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get('slug');
    if (!slug) {
      return NextResponse.json({ error: 'slug query parameter is required' }, { status: 400 });
    }
    const shop = await db.getShopBySlug(slug);

    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    const consumablesStatus = await db.getShopConsumablesStatus(slug);

    return NextResponse.json({
      success: true,
      shopSlug: slug,
      printers: shop.printers || [],
      consumablesStatus,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { slug, shopSlug, printerId, action, tonerPercent, colorInkPercent, paperTrayPercent, isOnline } = body;
    const targetSlug = slug || shopSlug;

    if (!targetSlug) {
      return NextResponse.json({ error: 'shop slug is required' }, { status: 400 });
    }

    const shop = await db.getShopBySlug(targetSlug);
    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    if ((shop.deviceTokenHash || shop.loginId) && !verifyDesktopDeviceForShop(req, shop)) {
      return NextResponse.json({ error: 'Unauthorized counter device' }, { status: 401 });
    }

    if (action === 'pause' || action === 'resume') {
      const isOpen = action === 'resume';
      const updatedShop = await db.updateShop(targetSlug, { isOpen });
      const consumablesStatus = await db.getShopConsumablesStatus(targetSlug);
      eventBus.broadcastSupplies({
        slug: targetSlug,
        consumablesStatus: {
          ...consumablesStatus,
          isPausedForRefill: !isOpen || consumablesStatus.isPausedForRefill,
          warningMessage: !isOpen ? 'Counter temporarily paused by shopkeeper.' : consumablesStatus.warningMessage,
        },
        printers: updatedShop?.printers || [],
      });
      return NextResponse.json({
        success: true,
        isOpen,
        shop: updatedShop,
        consumablesStatus,
      });
    }

    // Handle high-level quick actions
    if (action === 'refill_all') {
      if (shop.printers) {
        for (const p of shop.printers) {
          await db.updatePrinterSupplies(targetSlug, p.id, {
            tonerPercent: 100,
            colorInkPercent: 100,
            paperTrayPercent: 100,
            isOnline: true,
          });
        }
      }
      await db.updateShop(targetSlug, { isOpen: true });
      return NextResponse.json({
        success: true,
        message: 'All printers refilled to 100% capacity',
        consumablesStatus: await db.getShopConsumablesStatus(targetSlug),
        shop: await db.getShopBySlug(targetSlug),
      });
    }

    if (action === 'empty_all_bw') {
      if (shop.printers) {
        for (const p of shop.printers) {
          if (p.type === 'laser_bw' || p.type === 'heavy_duplex') {
            await db.updatePrinterSupplies(targetSlug, p.id, { tonerPercent: 0 });
          }
        }
      }
      return NextResponse.json({
        success: true,
        message: 'All B&W laser printers set to 0% (Toner Depleted)',
        consumablesStatus: await db.getShopConsumablesStatus(targetSlug),
        shop: await db.getShopBySlug(targetSlug),
      });
    }

    if (!printerId) {
      return NextResponse.json({ error: 'printerId is required for specific printer actions' }, { status: 400 });
    }

    const updates: Partial<PrinterDevice> = {};

    if (action === 'empty_toner') {
      updates.tonerPercent = 0;
    } else if (action === 'refill_toner') {
      updates.tonerPercent = 100;
    } else if (action === 'empty_color') {
      updates.colorInkPercent = 0;
    } else if (action === 'refill_color') {
      updates.colorInkPercent = 100;
    } else if (action === 'paper_jam') {
      updates.paperTrayPercent = 0;
    } else if (action === 'refill_paper') {
      updates.paperTrayPercent = 100;
    } else {
      if (tonerPercent !== undefined) updates.tonerPercent = tonerPercent;
      if (colorInkPercent !== undefined) updates.colorInkPercent = colorInkPercent;
      if (paperTrayPercent !== undefined) updates.paperTrayPercent = paperTrayPercent;
      if (isOnline !== undefined) updates.isOnline = isOnline;
    }

    const updated = await db.updatePrinterSupplies(targetSlug, printerId, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Printer not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      printer: updated,
      consumablesStatus: await db.getShopConsumablesStatus(targetSlug),
      shop: await db.getShopBySlug(targetSlug),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
