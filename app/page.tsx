'use client';

import React from 'react';
import Link from 'next/link';
import { Printer, QrCode, ShieldCheck } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col font-sans selection:bg-orange-600 selection:text-white">
      {/* Minimal Header */}
      <header className="border-b border-stone-200/80 bg-white/80 backdrop-blur px-6 py-3.5">
        <div className="max-w-4xl mx-auto flex items-center justify-center sm:justify-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-orange-600 flex items-center justify-center text-white shadow-xs">
            <Printer className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-sm tracking-tight text-stone-900">Auto Prints</span>
        </div>
      </header>

      {/* Subtle Centered Scan Prompt */}
      <main className="flex-1 flex items-center justify-center px-5 py-12">
        <div className="max-w-md w-full bg-white border border-stone-200/90 rounded-2xl p-8 sm:p-10 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center mx-auto mb-5">
            <QrCode className="w-7 h-7" />
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight mb-2.5">
            Scan the Counter QR Standee
          </h1>

          <p className="text-xs sm:text-sm text-stone-500 leading-relaxed mb-6">
            Scan the QR code placed on the shop counter standee with your phone camera to upload your documents, pay securely, and get an instant printout.
          </p>

          <div className="bg-[#FAF8F5] border border-stone-200/80 rounded-xl px-4 py-3 text-[11px] text-stone-600 flex items-center justify-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Documents are automatically deleted right after printing.</span>
          </div>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="py-5 px-6 text-center text-[11px] text-stone-400">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>&copy; {new Date().getFullYear()} Auto Prints</span>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-stone-600 transition">Terms</Link>
            <Link href="/privacy" className="hover:text-stone-600 transition">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
