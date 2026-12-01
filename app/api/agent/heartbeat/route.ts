import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { shopId, shopSlug, printerName, paperTrayPercent, tonerPercent, colorInkPercent, spoolSpeedPpm } = body;

    let resolvedShopId = shopId;
    if (!resolvedShopId && shopSlug) {
      const shop = db.getShopBySlug(shopSlug);
      if (shop) resolvedShopId = shop.id;
    }

    if (!resolvedShopId) {
      return NextResponse.json({ error: 'Valid shopSlug or shopId is required' }, { status: 404 });
    }

    const updated = db.updateAgentStatus(resolvedShopId, {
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
