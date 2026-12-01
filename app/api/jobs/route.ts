import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ColorMode, PrintSides, PaperSize } from '@/lib/types';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let shopId = searchParams.get('shopId') || undefined;
    const shopSlug = searchParams.get('shopSlug');

    if (!shopId && shopSlug) {
      const shop = await db.getShopBySlug(shopSlug);
      if (shop) {
        shopId = shop.id;
      } else {
        return NextResponse.json({ success: true, jobs: [] });
      }
    }

    const jobs = await db.listJobs(shopId);
    return NextResponse.json({ success: true, jobs });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      shopSlug,
      fileName,
      fileUrl,
      fileSize,
      pageCount = 1,
      copies = 1,
      colorMode = 'bw',
      sides = 'double',
      pageRange = 'all',
      paperSize = 'A4',
      customerPhone,
    } = body;

    if (!shopSlug) {
      return NextResponse.json({ error: 'shopSlug is required' }, { status: 400 });
    }

    const shop = await db.getShopBySlug(shopSlug);
    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }

    if (shop.subscriptionStatus === 'suspended') {
      return NextResponse.json({ error: 'This print counter is temporarily suspended' }, { status: 403 });
    }

    const qrToken = req.headers.get('x-qr-token');
    if (qrToken) {
      const qrSession = await db.getQrSession(qrToken);
      if (!qrSession || qrSession.shopId !== shop.id) {
        return NextResponse.json({ error: 'Invalid or expired QR session token' }, { status: 403 });
      }
    }

    if (!shop.isOpen) {
      return NextResponse.json({ error: 'Counter is currently paused or closed by shopkeeper' }, { status: 403 });
    }

    const parsedRange = db.parsePageRange(pageRange, pageCount);
    const effectivePages = parsedRange.count;

    const priceResult = db.calculatePrice(
      shop.pricing,
      effectivePages,
      copies,
      colorMode as ColorMode,
      sides as PrintSides,
      paperSize as PaperSize,
      shop.bulkDiscountThreshold || 0,
      shop.bulkDiscountPercent || 0
    );

    const newJob = await db.createJob({
      shopId: shop.id,
      fileName,
      fileUrl,
      fileSize,
      pageCount: effectivePages,
      copies,
      colorMode: colorMode as ColorMode,
      sides: sides as PrintSides,
      pageRange: parsedRange.formattedRange,
      paperSize: paperSize as PaperSize,
      totalPrice: priceResult.netTotal,
      discountAmount: priceResult.discountAmount,
      customerPhone,
      status: 'uploaded',
    });

    return NextResponse.json({
      success: true,
      job: newJob,
      priceBreakdown: priceResult,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    console.error('Job creation error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const shopSlug = searchParams.get('shopSlug');
    if (!shopSlug) {
      return NextResponse.json({ error: 'shopSlug is required' }, { status: 400 });
    }
    const shop = await db.getShopBySlug(shopSlug);
    if (!shop) {
      return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
    }
    const cleared = await db.clearCompletedJobs(shop.id);
    return NextResponse.json({ success: true, clearedCount: cleared });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
