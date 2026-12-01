import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyDesktopDeviceForShop } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { shopId, shopSlug, printerName, paperTrayPercent, tonerPercent, colorInkPercent, spoolSpeedPpm } = body;

    const shop = shopSlug ? await db.getShopBySlug(shopSlug) : shopId ? await db.getShopById(shopId) : null;
    if (!shop) {
      return NextResponse.json({ error: 'Valid shopSlug or shopId is required' }, { status: 404 });
    }
    if (!verifyDesktopDeviceForShop(req, shop)) {
      return NextResponse.json({ error: 'Unauthorized counter device' }, { status: 401 });
    }

    const updated = await db.updateAgentStatus(shop.id, {
      online: true,
      lastPing: new Date().toISOString(),
      printerName: printerName || 'Default Printer',
      paperTrayPercent: paperTrayPercent ?? 100,
      tonerPercent: tonerPercent ?? 100,
      colorInkPercent: colorInkPercent ?? 100,
      spoolSpeedPpm: spoolSpeedPpm ?? 25,
    });

    return NextResponse.json({ success: true, agentStatus: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
