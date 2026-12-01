'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, ArrowLeft, ShieldCheck, AlertCircle } from 'lucide-react';
import Link from 'next/link';

interface ShopData {
  slug: string;
  name: string;
  location: string;
  qrCodeId?: string;
  pricing: {
    bwPerPage: number;
    colorPerPage: number;
    duplexExtra?: number;
  };
}

export default function StandeePrintPage() {
  const [shops, setShops] = useState<ShopData[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [customHost, setCustomHost] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const requestedSlug = params?.get('slug') || '';

    const endpoint = requestedSlug
      ? `/api/shop?slug=${encodeURIComponent(requestedSlug)}`
      : '/api/super-admin/shops';

    fetch(endpoint)
      .then((res) => res.json())
      .then((data) => {
        const list: ShopData[] = data.shops || (data.shop ? [data.shop] : []);
        setShops(list);
        if (list.length > 0) {
          const match = requestedSlug ? list.find((s) => s.slug === requestedSlug) : null;
          setSelectedSlug(match ? match.slug : list[0].slug);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const selectedShop = shops.find((s) => s.slug === selectedSlug) || null;

  const origin = customHost.trim() || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');
  const qrParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('qr') || '' : '';
  const effectiveQrId = selectedShop?.qrCodeId || qrParam;
  const targetKioskUrl = selectedShop
    ? effectiveQrId
      ? `${origin.replace(/\/+$/, '')}/go/${effectiveQrId}`
      : `${origin.replace(/\/+$/, '')}/kiosk`
    : '';

  useEffect(() => {
    if (!targetKioskUrl) return;
    QRCode.toDataURL(targetKioskUrl, {
      width: 500,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error(err));
  }, [targetKioskUrl]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6 text-stone-600 font-sans">
        <p className="text-sm font-medium">Loading shop standee data...</p>
      </div>
    );
  }

  if (!selectedShop) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4 border border-orange-100">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-stone-900 mb-2">No Shop Configured Yet</h1>
          <p className="text-xs text-stone-600 mb-6 leading-relaxed">
            Open your <strong>Auto Prints Counter Manager</strong> desktop app, configure your Shop Name, UPI ID, and Pricing in <strong>Shop &amp; Pricing Setup</strong>, and click Save. Your custom counter standee will be generated automatically.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link
              href="/dashboard"
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition"
            >
              Open Dashboard
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs transition"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const livePricing = `₹${selectedShop.pricing.bwPerPage}/pg B&W • ₹${selectedShop.pricing.colorPerPage}/pg Color`;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center p-6 print:p-0 print:bg-white print:text-black font-sans">
      {/* Screen toolbar (hidden in print) */}
      <div className="max-w-4xl w-full mb-6 bg-slate-800 border border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden shadow-xl">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-white bg-slate-900 px-3 py-2 rounded-xl border border-slate-700 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </Link>

          {shops.length > 1 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-semibold hidden md:inline">Standee For:</span>
              <select
                value={selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-xs font-bold text-white rounded-xl px-3 py-2 focus:outline-none focus:border-orange-500"
              >
                {shops.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name} ({s.slug})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Host override for local Wi-Fi testing */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400 font-semibold hidden lg:inline">QR Host:</span>
            <input
              type="text"
              placeholder="e.g. https://autoprints.in"
              value={customHost}
              onChange={(e) => setCustomHost(e.target.value)}
              className="bg-slate-900 border border-slate-700 text-xs text-white rounded-xl px-2.5 py-1.5 w-44 focus:outline-none focus:border-orange-500 placeholder:text-slate-500 font-mono"
              title="Override host so mobile phones can scan this QR"
            />
          </div>
        </div>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 text-xs font-bold text-white bg-orange-600 hover:bg-orange-500 px-5 py-2.5 rounded-xl shadow-lg shadow-orange-600/30 transition active:scale-95 flex-shrink-0"
        >
          <Printer className="w-4 h-4" />
          <span>Print A4 Counter Standee</span>
        </button>
      </div>

      {/* The Printable A4 Standee Sheet */}
      <div className="w-full max-w-[210mm] min-h-[297mm] bg-white text-slate-900 rounded-3xl p-12 shadow-2xl flex flex-col justify-between border border-slate-200 print:shadow-none print:border-none print:rounded-none print:p-10 select-none">
        {/* Top Header */}
        <div className="flex flex-col items-center text-center gap-2 border-b-2 border-slate-100 pb-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-md bg-orange-50 text-orange-600 font-extrabold text-xs tracking-wider uppercase border border-orange-200">
            Self-Service Express Auto-Print Kiosk
          </div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight mt-2">
            {selectedShop.name}
          </h1>
          {selectedShop.location && (
            <p className="text-base text-slate-600 font-semibold">{selectedShop.location}</p>
          )}
        </div>

        {/* Hero QR Code Callout */}
        <div className="flex flex-col items-center text-center my-6">
          <div className="p-6 bg-slate-50 border-4 border-dashed border-orange-500 rounded-3xl shadow-xl flex flex-col items-center">
            {qrDataUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={qrDataUrl}
                alt="Scan QR Code to Print"
                className="w-72 h-72 object-contain rounded-xl"
              />
            ) : (
              <div className="w-72 h-72 bg-slate-200 animate-pulse rounded-xl"></div>
            )}
            <p className="text-xs font-mono font-bold text-slate-700 mt-3 truncate max-w-sm">
              {targetKioskUrl}
            </p>
          </div>

          <h2 className="text-3xl font-black text-slate-900 mt-6 tracking-tight">
            Scan QR with Camera &amp; Print Instantly
          </h2>
          <p className="text-base text-slate-600 font-medium max-w-md mt-1">
            Zero app install • Zero WhatsApp clutter • Direct spool to printer
          </p>
        </div>

        {/* 3 Step Instruction Row */}
        <div className="grid grid-cols-3 gap-4 my-4">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
            <div className="w-9 h-9 rounded-lg bg-orange-600 text-white font-extrabold text-sm flex items-center justify-center mx-auto mb-2 shadow-sm">
              1
            </div>
            <h4 className="font-bold text-sm text-slate-900">Scan &amp; Upload</h4>
            <p className="text-xs text-slate-500 mt-0.5">Select PDF or Photos</p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
            <div className="w-9 h-9 rounded-lg bg-orange-600 text-white font-extrabold text-sm flex items-center justify-center mx-auto mb-2 shadow-sm">
              2
            </div>
            <h4 className="font-bold text-sm text-slate-900">Pay via Any UPI</h4>
            <p className="text-xs text-slate-500 mt-0.5">{livePricing}</p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
            <div className="w-9 h-9 rounded-lg bg-orange-600 text-white font-extrabold text-sm flex items-center justify-center mx-auto mb-2 shadow-sm">
              3
            </div>
            <h4 className="font-bold text-sm text-slate-900">Collect Print</h4>
            <p className="text-xs text-slate-500 mt-0.5">Zero clicks • Ready in seconds</p>
          </div>
        </div>

        {/* Footer Guarantee */}
        <div className="pt-6 border-t-2 border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>100% Privacy: Files auto-purged immediately upon print</span>
          </div>

          <span className="font-black text-slate-900 tracking-tight">{selectedShop.name}</span>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background-color: white !important;
            color: black !important;
          }
        }
      `}</style>
    </div>
  );
}
