'use client';

import React from 'react';
import Link from 'next/link';
import { Monitor, ShieldCheck, ArrowRight } from 'lucide-react';

export default function CounterManagerNoticePage() {
  return (
    <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4 border border-orange-100">
          <Monitor className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-stone-900 mb-2">Use Desktop Counter Manager</h1>
        <p className="text-xs text-stone-600 mb-5 leading-relaxed">
          For counter security and 1-PC hardware licensing, shop queues, UPI verification, and printer controls are exclusively managed inside the authenticated <strong>Auto Prints Counter Manager</strong> desktop app.
        </p>
        <div className="bg-[#FAF8F5] border border-stone-200/80 rounded-xl px-4 py-3 text-[11px] text-stone-600 flex items-center justify-center gap-2 mb-6">
          <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>Public web dashboard access is disabled for shop privacy.</span>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <Link
            href="/downloads/index.html"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition inline-flex items-center justify-center gap-1.5"
          >
            <span>Counter App Guide</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs transition"
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
