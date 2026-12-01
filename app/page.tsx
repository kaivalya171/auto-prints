'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  Monitor,
  ArrowRight,
  CheckCircle2,
  Download,
} from 'lucide-react';

export default function HomePage() {
  const [activeShopSlug, setActiveShopSlug] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/shop?all=true')
      .then((res) => res.json())
      .then((data) => {
        if (data.shops && data.shops.length > 0) {
          setActiveShopSlug(data.shops[0].slug);
        }
      })
      .catch(() => {});
  }, []);

  const kioskHref = activeShopSlug ? `/s/${activeShopSlug}` : '/dashboard';

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col font-sans selection:bg-orange-600 selection:text-white">
      {/* Top Navbar */}
      <nav className="border-b border-stone-200 bg-white/90 backdrop-blur sticky top-0 z-50 px-4 sm:px-6 py-3 sm:py-3.5 shadow-2xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-8 h-8 rounded-lg bg-orange-600 flex items-center justify-center text-white font-bold text-sm shadow-sm flex-shrink-0">
              <Printer className="w-4 h-4 text-white" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight text-stone-900">Auto Prints</span>
              <span className="text-[10px] bg-stone-100 text-stone-600 font-mono px-2 py-0.5 rounded border border-stone-200 font-semibold hidden sm:inline-block">
                Counter Suite
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/pricing"
              className="text-xs font-semibold text-stone-600 hover:text-stone-900 px-2 sm:px-3 py-1.5 rounded-lg hover:bg-stone-100 transition hidden sm:inline-block"
            >
              Pricing
            </Link>
            <Link
              href="/downloads/"
              className="text-xs font-semibold text-stone-600 hover:text-stone-900 px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-stone-100 transition flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Desktop App</span>
            </Link>
            <Link
              href="/dashboard"
              className="text-xs font-semibold text-stone-600 hover:text-stone-900 px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-stone-100 transition"
            >
              Counter PC
            </Link>
            {activeShopSlug && (
              <Link
                href={kioskHref}
                className="text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 px-3 sm:px-3.5 py-1.5 rounded-lg shadow-sm transition flex items-center gap-1.5"
              >
                <span>Open Kiosk</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex-1 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono mb-6">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>Self-Service Print Shop Automation</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black text-stone-900 tracking-tight max-w-3xl leading-tight mb-4">
          Self-Service Document Kiosk System for Print Shops
        </h1>

        <p className="text-sm sm:text-base text-stone-600 max-w-2xl mb-8 leading-relaxed">
          Customers scan your counter QR standee, upload documents, and pay via your direct UPI ID. The desktop app automatically spools directly to your printers with zero manual intervention.
        </p>

        {/* Hero Interactive CTAs */}
        <div className="flex flex-col sm:flex-row items-center gap-3 mb-14 w-full sm:w-auto">
          <Link
            href="/downloads/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-md shadow-orange-600/20 transition active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Download Counter App (.exe / .zip)</span>
          </Link>
          <Link
            href="/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-[#FAF8F5] text-stone-800 border border-stone-300 font-semibold text-sm transition active:scale-95 shadow-xs"
          >
            <Monitor className="w-4 h-4 text-emerald-600" />
            <span>Open Web Counter Dashboard</span>
          </Link>
        </div>

        {/* 3 Main Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full max-w-5xl text-left mb-14">
          {/* Card 1: Customer Mobile Web */}
          <Link
            href={kioskHref}
            className="group bg-white border border-stone-200 hover:border-stone-300 rounded-2xl p-6 transition flex flex-col justify-between shadow-xs hover:shadow-sm"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center mb-3">
                <Smartphone className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                Customer Mobile Kiosk
              </span>
              <h3 className="text-sm font-bold text-stone-900 mb-1.5">Scan & Print Portal</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Mobile upload with automatic PDF page count parsing, duplex toggling, and dynamic UPI QR checkout to your account.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-orange-600 group-hover:text-orange-700">
              <span>{activeShopSlug ? `Open /s/${activeShopSlug}` : 'Setup Shop in App First'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          {/* Card 2: Shop Owner Dashboard */}
          <Link
            href="/dashboard"
            className="group bg-white border border-stone-200 hover:border-stone-300 rounded-2xl p-6 transition flex flex-col justify-between shadow-xs hover:shadow-sm"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center mb-3">
                <Monitor className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                Counter PC Control
              </span>
              <h3 className="text-sm font-bold text-stone-900 mb-1.5">Live Queue & Spooler</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Manage live print orders, reprint or reroute jobs, edit shop pricing, and monitor printer hardware status.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 group-hover:text-emerald-800">
              <span>Launch Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>

          {/* Card 3: Counter Standee */}
          <Link
            href="/standee"
            className="group bg-white border border-stone-200 hover:border-stone-300 rounded-2xl p-6 transition flex flex-col justify-between shadow-xs hover:shadow-sm"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mb-3">
                <QrCode className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                Counter Standee
              </span>
              <h3 className="text-sm font-bold text-stone-900 mb-1.5">Printable A4 Sheet</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Vector QR standee sheet formatted for standard A4 acrylic displays, synchronized with your shop pricing.
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-blue-600 group-hover:text-blue-700">
              <span>Generate Standee</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
        </div>

        {/* Compatible Hardware Strip */}
        <div className="w-full max-w-4xl bg-white border border-stone-200 rounded-2xl p-5 mb-14 text-center shadow-xs">
          <span className="text-[11px] font-mono text-stone-500 uppercase tracking-wider block mb-3 font-semibold">
            Hardware Agnostic • Native Drivers for Commercial Print Fleets
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 text-xs font-bold text-stone-800">
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200">Canon imageRUNNER</span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200">HP LaserJet Pro</span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200">Epson EcoTank</span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200">Brother HL Series</span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200">Ricoh Aficio</span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200">Xerox WorkCentre</span>
            <span className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-stone-200">Konica Minolta bizhub</span>
          </div>
          <p className="text-[10px] text-stone-500 mt-3">
            Operates via CUPS on macOS / Linux or standard Windows Print Spooler with zero proprietary hardware lock-in.
          </p>
        </div>

        {/* Operational Workflow Table */}
        <div className="w-full max-w-4xl bg-white border border-stone-200 rounded-2xl p-6 text-left mb-14 shadow-xs">
          <div className="mb-4">
            <h2 className="text-lg font-bold text-stone-900">System Architecture & Workflow</h2>
            <p className="text-xs text-stone-500">
              How Auto Prints eliminates WhatsApp congestion and manual print handling
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 font-mono uppercase text-[11px]">
                  <th className="py-2.5 px-3 font-semibold">Workflow Stage</th>
                  <th className="py-2.5 px-3 font-semibold text-stone-500">Traditional Counter Process</th>
                  <th className="py-2.5 px-3 font-semibold text-orange-600">Auto Prints Kiosk Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900">Document Ingestion</td>
                  <td className="py-3 px-3 text-stone-500">Customer saves phone number, forwards file via WhatsApp, waits in queue</td>
                  <td className="py-3 px-3 text-stone-700">Customer scans counter QR, uploads via mobile browser, zero app installation</td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900">Job Configuration</td>
                  <td className="py-3 px-3 text-stone-500">Operator manually counts pages, opens application print dialog</td>
                  <td className="py-3 px-3 text-stone-700">System parses exact PDF page count; customer selects color and sides directly</td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900">Payment & Verification</td>
                  <td className="py-3 px-3 text-stone-500">Manual UPI screenshot inspection; operator verifies bank SMS alert</td>
                  <td className="py-3 px-3 text-stone-700">Dynamic UPI QR to your VPA with exact amount; automatic promotion to paid queue</td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900">Hardware Spooling</td>
                  <td className="py-3 px-3 text-stone-500">Operator clicks print, selects printer, paper tray, and copies</td>
                  <td className="py-3 px-3 text-stone-700">Desktop app sends job straight to Win32 / CUPS spooler with zero operator clicks</td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-stone-900">Data Security</td>
                  <td className="py-3 px-3 text-stone-500">Files remain permanently on shop PC Downloads and WhatsApp chats</td>
                  <td className="py-3 px-3 text-stone-700">Zero-Retention Policy: Server and PC unlink file immediately upon printer spool completion</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Feature List */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl w-full text-left">
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col gap-1.5 shadow-xs">
            <span className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Zero App Download</span>
            </span>
            <span className="text-xs text-stone-500 leading-relaxed">
              Standard mobile web interface compatible with iOS Safari and Android Chrome without installing any mobile application.
            </span>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col gap-1.5 shadow-xs">
            <span className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Zero File Retention</span>
            </span>
            <span className="text-xs text-stone-500 leading-relaxed">
              Temporary buffer is purged immediately after hardware spool acknowledgement, preserving customer privacy.
            </span>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col gap-1.5 shadow-xs">
            <span className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Shopkeeper Self-Managed</span>
            </span>
            <span className="text-xs text-stone-500 leading-relaxed">
              Edit shop details, pricing, UPI ID, and print counter standees directly from the desktop app without an admin panel.
            </span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 py-6 px-6 text-center text-xs text-stone-500 bg-white shadow-2xs">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>&copy; {new Date().getFullYear()} Auto Prints. Commercial print kiosk software.</span>
          <div className="flex items-center gap-4 text-stone-500">
            <Link href="/pricing" className="hover:text-stone-900 transition">Pricing Plans</Link>
            <Link href="/terms" className="hover:text-stone-900 transition">Terms of Service</Link>
            <Link href="/privacy" className="hover:text-stone-900 transition">Privacy Policy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
