import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopSlug = searchParams.get('shopSlug');

    if (!shopSlug) {
      return NextResponse.json({ error: 'shopSlug is required' }, { status: 400 });
    }

    const shop = db.getShopBySlug(shopSlug);
    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    if (shop.subscriptionStatus === 'suspended') {
      return NextResponse.json({ error: 'Shop subscription suspended by Super Admin' }, { status: 403 });
    }

    const allJobs = db.listJobs(shop.id);
    const pendingPaidJobs = allJobs.filter((j) => j.status === 'paid');

    return NextResponse.json({
      success: true,
      shop: { id: shop.id, name: shop.name },
      pendingCount: pendingPaidJobs.length,
      jobs: pendingPaidJobs,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
