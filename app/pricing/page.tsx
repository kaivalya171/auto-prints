'use client';

import React, { useState } from 'react';
import {
  Check,
  ArrowRight,
  ShieldCheck,
  Printer,
} from 'lucide-react';
import Link from 'next/link';

export default function PricingPage() {
  const [annualBilling, setAnnualBilling] = useState(false);

  const plans = [
    {
      name: 'Starter Kiosk',
      desc: 'Perfect for small stationery and print shops starting self-service.',
      price: '₹0',
      period: 'Forever free',
      highlight: false,
      badge: 'Free Tier',
      features: [
        'Up to 50 jobs / month',
        '1 Printable A4 Counter Standee',
        'B&W and Color PDF printing',
        'Real-time Live Kanban Queue',
        'Zero-retention auto-purge',
      ],
      cta: 'Start Free Today',
    },
    {
      name: 'Pro Campus Kiosk',
      desc: 'For busy university xerox shops wanting zero queues and high volume.',
      price: annualBilling ? '₹159' : '₹199',
      period: 'per month',
      highlight: true,
      badge: 'Most Popular',
      features: [
        'Unlimited print jobs',
        'Dynamic UPI QR Code Generator',
        'Real-time Page Counting & Sizing',
        'Zero-Retention Automatic Purge',
        'Bulk student discount rules',
        'Sound & audio arrival chimes',
      ],
      cta: 'Upgrade to Pro Kiosk',
    },
    {
      name: 'Multi-Printer Pro',
      desc: 'For high-capacity copy centers running 2 or more heavy printers.',
      price: annualBilling ? '₹279' : '₹349',
      period: 'per month',
      highlight: false,
      badge: 'High Speed',
      features: [
        'Everything in Pro Kiosk',
        'Multi-Printer Auto Routing (Canon + Epson + HP)',
        'Automatic Color & B&W job dispatch',
        'Paper tray & toner telemetry',
        'Peak hours rush analytics',
        'Priority Phone & Chat VIP support',
      ],
      cta: 'Start Enterprise Trial',
    },
    {
      name: 'Lifetime License',
      desc: 'Pay once, never pay monthly fees. Perfect for long-term shop owners.',
      price: '₹3,999',
      period: 'one-time payment',
      highlight: false,
      badge: 'Best Value',
      features: [
        'Lifetime access to all future updates',
        'Unlimited shops & counters',
        'Zero commission on UPI payments',
        'Branded standee design kit',
        'Priority hardware setup call',
      ],
      cta: 'Get Lifetime License',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-orange-500 selection:text-white">
      {/* Top Navbar */}
      <nav className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-50 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-600 flex items-center justify-center text-white font-extrabold text-lg shadow-md shadow-orange-600/30">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-white">Auto Prints</span>
              <span className="text-[10px] bg-orange-500/10 text-orange-400 font-bold px-2 py-0.5 rounded-md ml-2 border border-orange-500/20">
                SaaS Plans
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/super-admin"
              className="text-xs font-bold text-slate-300 hover:text-white px-3 py-2 rounded-lg hover:bg-slate-800 transition"
            >
              Admin Portal
            </Link>
            <Link
              href="/downloads/index.html"
              className="text-xs font-bold text-white bg-orange-600 hover:bg-orange-500 px-4 py-2 rounded-lg shadow-md shadow-orange-600/30 transition flex items-center gap-1.5"
            >
              <span>Download App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <main className="max-w-6xl mx-auto px-6 py-16 flex-1 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-bold mb-6">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Simple, Honest Pricing for Indian Xerox Shops</span>
        </div>

        <h1 className="text-4xl sm:text-5xl font-black text-white tracking-tight max-w-2xl leading-tight mb-4">
          One plan pays for itself in{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-amber-300">
            just 3 hours of saved time
          </span>
        </h1>

        <p className="text-sm sm:text-base text-slate-400 max-w-xl mb-8">
          Stop downloading WhatsApp files, renaming documents, and asking customers for UPI screenshots. Let Auto Prints run your counter on autopilot.
        </p>

        {/* Billing Switcher */}
        <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 p-1.5 rounded-xl mb-12">
          <button
            onClick={() => setAnnualBilling(false)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
              !annualBilling ? 'bg-orange-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Monthly Billing
          </button>
          <button
            onClick={() => setAnnualBilling(true)}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              annualBilling ? 'bg-orange-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>Annual (20% Off)</span>
            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded font-black">
              SAVE
            </span>
          </button>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 w-full text-left mb-16">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`rounded-2xl p-6 flex flex-col justify-between transition-all duration-300 relative ${
                p.highlight
                  ? 'bg-gradient-to-b from-orange-950/40 via-slate-900 to-slate-900 border-2 border-orange-500 shadow-xl shadow-orange-500/10'
                  : 'bg-slate-900 border border-slate-800 hover:border-slate-700 shadow-md'
              }`}
            >
              {p.highlight && (
                <div className="absolute -top-3.5 left-1/2 transform -translate-x-1/2 bg-orange-600 text-white text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-md shadow-md">
                  {p.badge}
                </div>
              )}

              <div>
                <span className="text-[11px] font-bold text-orange-400 uppercase tracking-wider block">
                  {p.name}
                </span>
                <div className="mt-3 mb-2 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-white">{p.price}</span>
                  <span className="text-xs text-slate-400 font-medium">/{p.period}</span>
                </div>
                <p className="text-xs text-slate-400 mb-6 leading-relaxed">{p.desc}</p>

                {/* Features list */}
                <div className="flex flex-col gap-2.5 pt-4 border-t border-slate-800">
                  {p.features.map((f) => (
                    <div key={f} className="flex items-start gap-2 text-xs text-slate-300">
                      <Check className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Link
                href="/downloads/index.html"
                className={`mt-8 w-full py-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                  p.highlight
                    ? 'bg-orange-600 hover:bg-orange-500 text-white shadow-md shadow-orange-600/30'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                <span>{p.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-slate-900/60 py-8 px-6 text-xs text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white">Auto Prints</span>
            <span>&copy; {new Date().getFullYear()} autoprints.in. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-white transition">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition">
              Terms of Service
            </Link>
            <Link href="/downloads/" className="hover:text-white transition">
              Download Desktop App
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
