'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, QrCode, RefreshCw } from 'lucide-react';
import { CustomerKioskView } from '@/components/CustomerKioskView';
import { ConsumablesStatus } from '@/lib/types';

interface VerifiedShop {
  id: string;
  slug: string;
  name: string;
  location: string;
  pricing: { bwPerPage: number; colorPerPage: number; duplexExtra: number };
  isOpen: boolean;
  noticeMessage?: string;
  bulkDiscountThreshold?: number;
  bulkDiscountPercent?: number;
  printerName: string;
}

function KioskGateContent() {
  const searchParams = useSearchParams();
  const shopId = searchParams.get('shop') || '';
  const token = searchParams.get('token') || '';
  const urlError = searchParams.get('error') || '';

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [shop, setShop] = useState<VerifiedShop | null>(null);
  const [consumables, setConsumables] = useState<ConsumablesStatus | null>(null);

  useEffect(() => {
    if (urlError === 'invalid_qr') {
      setErrorMsg('Invalid or revoked Counter QR code. Please scan the latest QR standee at the shop.');
      setLoading(false);
      return;
    }
    if (urlError === 'suspended') {
      setErrorMsg('This print counter is currently suspended. Please check with the shopkeeper.');
      setLoading(false);
      return;
    }
    if (!shopId || !token) {
      setErrorMsg('Counter QR scan required. Typing a shop URL manually is restricted.');
      setLoading(false);
      return;
    }

    fetch(`/api/qr/verify?shop=${encodeURIComponent(shopId)}&token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success || !data.shop) {
          setErrorMsg(data.error || 'Invalid or expired QR session. Please scan the counter QR again.');
        } else {
          setShop(data.shop);
          setConsumables(data.consumablesStatus || null);
        }
        setLoading(false);
      })
      .catch(() => {
        setErrorMsg('Could not verify QR session. Please scan the counter QR code again.');
        setLoading(false);
      });
  }, [shopId, token, urlError]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-stone-500">
          <RefreshCw className="w-8 h-8 animate-spin text-orange-600" />
          <p className="text-sm font-medium">Verifying Counter QR Session...</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !shop) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-600 border border-orange-200 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-stone-900 mb-2">QR Scan Required</h1>
          <p className="text-xs text-stone-600 leading-relaxed mb-6">
            {errorMsg || 'Please scan the official QR code placed at the print shop counter using your phone camera.'}
          </p>
          <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-3 text-[11px] text-stone-500 flex items-center justify-center gap-2 mb-5">
            <QrCode className="w-4 h-4 text-orange-600 flex-shrink-0" />
            <span>Direct manual URLs and shared session links are blocked for counter security.</span>
          </div>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs transition"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return <CustomerKioskView initialShop={shop} initialConsumables={consumables} qrToken={token} />;
}

export default function KioskPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center text-stone-500 text-sm">
          Loading Kiosk...
        </div>
      }
    >
      <KioskGateContent />
    </Suspense>
  );
}
