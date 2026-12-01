'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, QrCode } from 'lucide-react';

/**
 * Direct /s/<shopSlug> URLs are intentionally locked down.
 * Customers must scan the shop's counter QR (/go/<qrCodeId>), which issues a
 * unique device-bound session token and redirects to /kiosk?shop=...&token=...
 */
export default function LockedDirectShopRoute() {
  return (
    <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4 border border-orange-200">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-stone-900 mb-2">
          Direct Shop Links Are Disabled
        </h1>
        <p className="text-xs text-stone-600 mb-5 leading-relaxed">
          For security, typing a Shop ID or slug in the URL bar does not open the print portal. Please scan the <strong>QR Standee</strong> at the print counter with your phone camera to receive a valid session token.
        </p>
        <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-3 text-[11px] text-stone-500 flex items-center justify-center gap-2 mb-5">
          <QrCode className="w-4 h-4 text-orange-600 flex-shrink-0" />
          <span>Valid sessions are issued only when scanning the shop counter QR.</span>
        </div>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs transition"
        >
          Go to Auto Prints Home
        </Link>
      </div>
    </div>
  );
}
