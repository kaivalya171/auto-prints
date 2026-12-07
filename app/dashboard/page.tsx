'use client';

import React, { useState, useEffect } from 'react';
import {
  Printer,
  Zap,
  CheckCircle2,
  Clock,
  AlertCircle,
  Volume2,
  VolumeX,
  RefreshCw,
  QrCode,
  Settings,
  Play,
  RotateCw,
  Trash2,
  ExternalLink,
  TrendingUp,
  Eye,
  Search,
  Check,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import { DocumentPreviewModal } from '@/components/DocumentPreviewModal';

interface Job {
  id: string;
  ticketNumber: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  pageCount: number;
  copies: number;
  colorMode: 'bw' | 'color';
  sides: 'single' | 'double';
  paperSize: string;
  totalPrice: number;
  discountAmount?: number;
  status: 'uploaded' | 'paid' | 'printing' | 'completed' | 'failed' | 'paused' | 'refunded';
  paymentMethod?: string;
  assignedPrinterName?: string;
  progressPercent?: number;
  customerPhone?: string;
  createdAt: string;
  printedAt?: string;
  purgedAt?: string;
  reroutedToPrinter?: string;
  checkpointPage?: number;
  refundReason?: string;
}

interface PrinterDevice {
  id: string;
  name: string;
  model: string;
  type: 'laser_bw' | 'inkjet_color' | 'heavy_duplex';
  isOnline: boolean;
  paperTrayPercent: number;
  tonerPercent: number;
  colorInkPercent?: number;
  speedPpm: number;
  status?: 'ready' | 'low_supplies' | 'out_of_toner' | 'paper_jam' | 'offline';
}

interface ConsumablesStatus {
  hasBwToner: boolean;
  hasColorInk: boolean;
  isPausedForRefill: boolean;
  activeBwPrinter: string;
  activeColorPrinter: string;
  warningMessage?: string;
}

interface ShopInfo {
  id: string;
  slug: string;
  name: string;
  location: string;
  pricing: {
    bwPerPage: number;
    colorPerPage: number;
    duplexExtra: number;
  };
  autoPrintEnabled: boolean;
  printerName: string;
  printers: PrinterDevice[];
  activePrinterId: string;
}

export default function ShopOwnerDashboard() {
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [loadingShop, setLoadingShop] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoPrint, setAutoPrint] = useState(true);
  const [activeTab, setActiveTab] = useState<'queue' | 'history' | 'analytics' | 'settings'>('queue');

  // Preview Modal
  const [previewJob, setPreviewJob] = useState<Job | null>(null);

  // Two-step Refund Verification Modal
  const [refundDialog, setRefundDialog] = useState<{
    job: Job;
    reason: string;
    step: 1 | 2;
    submitting?: boolean;
  } | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'bw' | 'color'>('all');

  // Rate Editing
  const [bwRate, setBwRate] = useState(2);
  const [colorRate, setColorRate] = useState(10);
  const [duplexRate, setDuplexRate] = useState(0);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [liveAgent, setLiveAgent] = useState<{
    online: boolean;
    printerName: string;
    paperTrayPercent: number;
    tonerPercent: number;
    spoolSpeedPpm: number;
    lastPing: string;
  } | null>(null);

  // Consumables & Supply Status
  const [consumablesStatus, setConsumablesStatus] = useState<ConsumablesStatus | null>(null);

  // Simulated Hardware Alert
  const [paperJamAlert, setPaperJamAlert] = useState(false);

  // Load shop & jobs
  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const slugParam = params?.get('slug');
    const shopUrl = slugParam ? `/api/shop?slug=${encodeURIComponent(slugParam)}` : '/api/shop';

    fetch(shopUrl)
      .then((res) => res.json())
      .then((shopData) => {
        if (shopData.shop) {
          setShop(shopData.shop);
          setAutoPrint(shopData.shop.autoPrintEnabled);
          setBwRate(shopData.shop.pricing.bwPerPage);
          setColorRate(shopData.shop.pricing.colorPerPage);
          setDuplexRate(shopData.shop.pricing.duplexExtra || 0);
          if (shopData.consumablesStatus) {
            setConsumablesStatus(shopData.consumablesStatus);
          }
          return fetch(`/api/jobs?shopSlug=${encodeURIComponent(shopData.shop.slug)}`).then((r) => r.json());
        }
        return { jobs: [] };
      })
      .then((jobsData) => {
        if (jobsData && jobsData.jobs) {
          setJobs(jobsData.jobs);
        }
        setLoadingShop(false);
      })
      .catch((err) => {
        console.error('Failed to load dashboard data:', err);
        setLoadingShop(false);
      });
  }, []);

  // Connect to SSE stream for live updates
  useEffect(() => {
    const eventSource = new EventSource('/api/events');

    eventSource.addEventListener('job_update', (e) => {
      try {
        const updated = JSON.parse(e.data);
        setJobs((prev) => {
          const index = prev.findIndex((j) => j.id === updated.id);
          if (index !== -1) {
            const next = [...prev];
            next[index] = { ...next[index], ...updated };
            return next;
          }
          return [updated, ...prev];
        });

        // Play subtle audio alert if enabled
        if (soundEnabled && typeof window !== 'undefined') {
          try {
            const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            const ctx = new AudioContextClass();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(587.33, ctx.currentTime);
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
            osc.start();
            osc.stop(ctx.currentTime + 0.3);
          } catch {}
        }
      } catch (err) {
        console.error('SSE Error:', err);
      }
    });

    eventSource.addEventListener('agent_status', (e) => {
      try {
        const status = JSON.parse(e.data);
        setLiveAgent(status);
      } catch (err) {
        console.error('SSE Agent Status Error:', err);
      }
    });

    eventSource.addEventListener('supplies_update', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.consumablesStatus) {
          setConsumablesStatus(data.consumablesStatus);
        }
        if (data.printers) {
          setShop((prev) => prev ? { ...prev, printers: data.printers } : null);
        }
      } catch (err) {
        console.error('SSE Supplies Error:', err);
      }
    });

    return () => {
      eventSource.close();
    };
  }, [soundEnabled]);

  // Supply action handler
  const handleSupplyAction = async (payload: { action: string; printerId?: string; tonerPercent?: number; colorInkPercent?: number }) => {
    if (!shop) return;
    try {
      const res = await fetch('/api/shop/supplies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: shop.slug, ...payload }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.consumablesStatus) setConsumablesStatus(data.consumablesStatus);
        if (data.shop?.printers) {
          setShop((prev) => prev ? { ...prev, printers: data.shop.printers } : null);
        }
      }
    } catch (err) {
      console.error('Failed to update supplies:', err);
    }
  };

  // 1-Click Job Recovery handler
  const handleJobRecovery = async (jobId: string, action: 'refund' | 'reroute' | 'resume_checkpoint', extra?: Record<string, unknown>) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}/recover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data?.error || `Could not process ${action}`);
        return;
      }
      if (data.job) {
        setJobs((prev) => prev.map((j) => (j.id === jobId ? data.job : j)));
      }
    } catch (err) {
      console.error('Recovery action failed:', err);
      alert('Network error while updating order.');
    }
  };

  // Toggle Auto-Print Master Switch
  const toggleAutoPrint = async () => {
    if (!shop) return;
    const nextState = !autoPrint;
    setAutoPrint(nextState);
    try {
      await fetch(`/api/shop?slug=${encodeURIComponent(shop.slug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoPrintEnabled: nextState }),
      });
    } catch (err) {
      console.error('Failed to toggle auto-print:', err);
    }
  };

  // Update Job Status
  const updateJobStatus = async (jobId: string, status: Job['status']) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (data.job) {
        setJobs((prev) => prev.map((j) => (j.id === jobId ? data.job : j)));
      }
    } catch (err) {
      console.error('Failed to update job status:', err);
    }
  };

  // Save Settings
  const handleSaveSettings = async () => {
    if (!shop) return;
    try {
      const res = await fetch(`/api/shop?slug=${encodeURIComponent(shop.slug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pricing: {
            bwPerPage: Number(bwRate),
            colorPerPage: Number(colorRate),
            duplexExtra: Number(duplexRate),
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShop(data.shop);
        setSettingsSaved(true);
        setTimeout(() => setSettingsSaved(false), 3000);
      }
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  };

  // Reprint Job
  const handleReprintJob = async (job: Job) => {
    await updateJobStatus(job.id, 'printing');
  };

  // Accept cash at counter and immediately dispatch to printer
  const handleAcceptCash = async (jobId: string) => {
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          paymentId: `cash_${jobId}`,
          paymentMethod: 'Cash (Counter)',
        }),
      });
      const data = await res.json();
      if (data.job) {
        setJobs((prev) => prev.map((j) => (j.id === jobId ? data.job : j)));
      }
    } catch (err) {
      console.error('Failed to accept cash:', err);
    }
  };

  // Dismiss / delete abandoned draft
  const handleCancelDraft = async (jobId: string) => {
    try {
      await fetch(`/api/jobs/${jobId}`, {
        method: 'DELETE',
      });
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err) {
      console.error('Failed to cancel draft:', err);
    }
  };

  const currentlyPrinting = jobs.find((j) => j.status === 'printing');
  const paidQueue = jobs.filter((j) => j.status === 'paid');
  const pendingDrafts = jobs.filter((j) => j.status === 'uploaded');
  const completedJobs = jobs.filter((j) => j.status === 'completed');

  const filteredPaidQueue = paidQueue.filter((j) => {
    const matchesSearch =
      !searchQuery.trim() ||
      j.ticketNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      j.fileName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesMode = filterMode === 'all' || j.colorMode === filterMode;
    return matchesSearch && matchesMode;
  });

  const filteredPendingDrafts = pendingDrafts.filter((j) => {
    const matchesSearch =
      !searchQuery.trim() ||
      j.ticketNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      j.fileName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesMode = filterMode === 'all' || j.colorMode === filterMode;
    return matchesSearch && matchesMode;
  });

  const filteredHistory = completedJobs.filter((j) => {
    const matchesSearch =
      !searchQuery.trim() ||
      j.ticketNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      j.fileName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesMode = filterMode === 'all' || j.colorMode === filterMode;
    return matchesSearch && matchesMode;
  });

  // Calculate today's revenue
  const todayRevenue = jobs
    .filter((j) => j.status === 'completed' || j.status === 'printing' || j.status === 'paid')
    .reduce((sum, j) => sum + (j.totalPrice || 0), 0);

  const totalSheetsToday = jobs
    .filter((j) => j.status === 'completed' || j.status === 'printing' || j.status === 'paid')
    .reduce((sum, j) => {
      const sheets = j.sides === 'double' ? Math.ceil(j.pageCount / 2) : j.pageCount;
      return sum + sheets * j.copies;
    }, 0);

  const printers = shop?.printers || [];

  if (loadingShop) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6 text-stone-600 font-sans">
        <RefreshCw className="w-7 h-7 animate-spin text-orange-600 mr-2" />
        <span className="text-sm font-medium">Loading Counter Dashboard...</span>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4 border border-orange-100">
            <Printer className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-stone-900 mb-2">No Print Shop Connected Yet</h1>
          <p className="text-xs text-stone-600 mb-6 leading-relaxed">
            Run the <strong>Auto Prints Counter Manager</strong> desktop app on your counter Windows PC and configure your Shop Name, UPI ID, and Pricing. Your dashboard will populate automatically.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link
              href="/downloads/"
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition"
            >
              Download Desktop App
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

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-stone-900 flex flex-col font-sans selection:bg-orange-600 selection:text-white">
      {/* 1. TOP STATUS & CONTROL BAR */}
      <header className="border-b border-stone-200 bg-white/95 backdrop-blur px-4 sm:px-6 py-3 sm:py-3.5 sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        {/* Left: Branding & Status */}
        <div className="flex items-center gap-2.5 sm:gap-4">
          <div className="w-9 h-9 rounded-xl bg-orange-600 flex items-center justify-center text-white font-extrabold shadow-sm flex-shrink-0">
            <Printer className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-xs sm:text-sm text-stone-900 flex items-center gap-1.5 sm:gap-2">
              <span className="truncate max-w-[130px] sm:max-w-none">{shop.name}</span>
              <span className="text-[10px] bg-stone-100 text-stone-600 px-1.5 sm:px-2 py-0.5 rounded font-medium border border-stone-200 font-semibold hidden sm:inline-block">
                Counter 1 PC
              </span>
            </h1>
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <span className="flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-semibold text-[10px] sm:text-[11px]">
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${liveAgent?.online !== false ? 'bg-emerald-600 animate-pulse' : 'bg-amber-500'}`}></span>
                <span className="truncate max-w-[180px] sm:max-w-none">
                  {liveAgent
                    ? `Daemon: ${liveAgent.printerName} • Tray: ${liveAgent.paperTrayPercent}%`
                    : `Hardware: Connected • Ready`}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Center: Master Toggle "Zero-Click Auto Print" */}
        <div className="flex items-center gap-2 sm:gap-3 bg-stone-100 border border-stone-200 px-2.5 sm:px-3.5 py-1.5 rounded-xl">
          <div className="flex flex-col text-right">
            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-stone-700">
              Auto Print
            </span>
            <span className="text-[9px] sm:text-[10px] text-emerald-700 font-semibold hidden sm:inline">
              {autoPrint ? 'ACTIVE: Auto-dispatches' : 'PAUSED: Manual click'}
            </span>
          </div>

          <button
            onClick={toggleAutoPrint}
            className={`w-10 sm:w-12 h-5 sm:h-6 rounded-md transition-colors relative p-0.5 ${
              autoPrint ? 'bg-orange-600' : 'bg-slate-300'
            }`}
          >
            <div
              className={`w-4 sm:w-5 h-4 sm:h-5 rounded-sm bg-white shadow-md transform transition-transform ${
                autoPrint ? 'translate-x-5 sm:translate-x-6' : 'translate-x-0'
              }`}
            ></div>
          </button>
        </div>

        {/* Right: Revenue, Sound, Links */}
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="hidden lg:flex items-center gap-3 border-r border-stone-200 pr-4">
            <div className="text-right">
              <span className="text-[10px] text-stone-500 block uppercase font-bold">Today&apos;s Revenue</span>
              <span className="text-base font-extrabold text-emerald-700">₹{todayRevenue}.00</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-stone-500 block uppercase font-bold">Jobs Spooled</span>
              <span className="text-base font-extrabold text-stone-900">{jobs.length} prints</span>
            </div>
          </div>

          {/* Sound Toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-1.5 sm:p-2 rounded-xl bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-700 transition"
            title={soundEnabled ? 'Mute Alert Sounds' : 'Enable Alert Sounds'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-orange-600" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Customer Portal Link */}
          <Link
            href={`/s/${shop.slug}`}
            target="_blank"
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-sm transition"
          >
            <span>Customer</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {/* MOBILE RESPONSIVE TAB BAR (Visible on mobile phone, hidden on md+) */}
      <div className="md:hidden bg-white border-b border-stone-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto shadow-2xs sticky top-[57px] z-30">
        <button
          onClick={() => setActiveTab('queue')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
            activeTab === 'queue'
              ? 'bg-orange-600 text-white shadow-xs'
              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Queue ({paidQueue.length + (currentlyPrinting ? 1 : 0)})</span>
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
            activeTab === 'history'
              ? 'bg-orange-600 text-white shadow-xs'
              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>History ({completedJobs.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
            activeTab === 'analytics'
              ? 'bg-orange-600 text-white shadow-xs'
              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Analytics (₹{todayRevenue})</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
            activeTab === 'settings'
              ? 'bg-orange-600 text-white shadow-xs'
              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Rates</span>
        </button>

        <Link
          href="/standee"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-stone-100 text-stone-700 hover:bg-stone-200 transition"
        >
          <QrCode className="w-3.5 h-3.5 text-orange-600" />
          <span>Standee</span>
        </Link>
      </div>

      {/* Hardware Warning Alert Bar (Toggleable) */}
      {paperJamAlert && (
        <div className="bg-red-50 border-b border-red-200 px-4 sm:px-6 py-2.5 flex items-center justify-between text-xs text-red-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 animate-pulse" />
            <span className="font-bold">Hardware Alert:</span>
            <span>Tray 2 Paper Jam detected on Canon imageRUNNER 2525. Auto-routing switched to Backup HP 4104.</span>
          </div>
          <button
            onClick={() => setPaperJamAlert(false)}
            className="font-bold text-red-700 hover:underline"
          >
            Dismiss Alert
          </button>
        </div>
      )}

      {/* 2. MAIN 3-COLUMN DASHBOARD LAYOUT */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT NAVIGATION SIDEBAR */}
        <aside className="w-64 border-r border-stone-200 bg-white p-4 flex flex-col justify-between hidden md:flex shadow-2xs">
          <div className="flex flex-col gap-6">
            <div className="text-xs font-bold text-stone-400 uppercase tracking-wider px-2">
              Counter Hub
            </div>

            <nav className="flex flex-col gap-1.5">
              <button
                onClick={() => setActiveTab('queue')}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                  activeTab === 'queue'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Printer className="w-4 h-4" />
                  <span>Live Queue</span>
                </div>
                <span className="bg-stone-900/10 text-[10px] px-2 py-0.5 rounded-md font-bold">
                  {paidQueue.length + (currentlyPrinting ? 1 : 0)}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('history')}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                  activeTab === 'history'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4" />
                  <span>Completed & Purged</span>
                </div>
                <span className="text-[10px] text-stone-500">{completedJobs.length}</span>
              </button>

              <button
                onClick={() => setActiveTab('analytics')}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                  activeTab === 'analytics'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span>Revenue Analytics</span>
                </div>
                <span className="text-[10px] text-emerald-700 font-bold">₹{todayRevenue}</span>
              </button>

              <button
                onClick={() => setActiveTab('settings')}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                  activeTab === 'settings'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4" />
                  <span>Rates & Printers</span>
                </div>
              </button>

              <Link
                href="/standee"
                className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-stone-600 hover:bg-stone-100 transition"
              >
                <div className="flex items-center gap-2.5">
                  <QrCode className="w-4 h-4 text-orange-600" />
                  <span>Print Standee A4</span>
                </div>
                <span className="text-[10px] text-orange-600 font-semibold">PDF ↗</span>
              </Link>
            </nav>
          </div>

          {/* Multi-Printer Telemetry Rack */}
          <div className="bg-[#FAF8F5] border border-stone-200 rounded-2xl p-3 text-xs flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-stone-700 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5 text-stone-500" />
                <span>Printer Fleet</span>
              </span>
              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                consumablesStatus?.isPausedForRefill
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}>
                {consumablesStatus?.isPausedForRefill ? 'MAINTENANCE' : 'ONLINE'}
              </span>
            </div>

            {printers.map((p) => {
              const isColor = p.type === 'inkjet_color';
              const supplyPercent = isColor ? (p.colorInkPercent ?? 100) : p.tonerPercent;
              const isDry = supplyPercent <= 0;
              const isLow = supplyPercent < 20;

              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-xl p-3 border flex flex-col gap-2 shadow-2xs transition ${
                    isDry ? 'border-red-300 ring-1 ring-red-400/20' : 'border-stone-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div>
                      <span className="font-bold text-stone-900 text-[11px] block truncate max-w-[130px]">
                        {p.name}
                      </span>
                      <span className="text-[10px] text-stone-400 font-mono">
                        {isColor ? 'Color Liquid Tank' : p.id === 'prn_canon_2525' ? 'Primary Laser' : 'Duplex Backup'}
                      </span>
                    </div>

                    <span
                      className={`text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
                        isDry
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : isLow
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {isDry ? (isColor ? 'No Ink' : 'No Toner') : isLow ? 'Low' : 'Ready'}
                    </span>
                  </div>

                  {/* Paper Gauge */}
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[10px] text-stone-500 font-medium">
                      <span>Paper Tray:</span>
                      <span className="font-mono font-bold text-stone-700">{p.paperTrayPercent}%</span>
                    </div>
                    <div className="w-full bg-stone-100 rounded h-1.5 overflow-hidden">
                      <div
                        className={`h-1.5 rounded transition-all duration-300 ${
                          p.paperTrayPercent < 15 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${p.paperTrayPercent}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* Toner or Color Ink Gauge */}
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[10px] text-stone-500 font-medium">
                      <span>{isColor ? 'Ink Supply:' : 'Laser Toner:'}</span>
                      <span className={`font-mono font-bold ${isDry ? 'text-red-600' : 'text-stone-700'}`}>
                        {supplyPercent}%
                      </span>
                    </div>
                    <div className="w-full bg-stone-100 rounded h-1.5 overflow-hidden">
                      <div
                        className={`h-1.5 rounded transition-all duration-300 ${
                          isDry
                            ? 'bg-red-500'
                            : isLow
                            ? 'bg-amber-500'
                            : isColor
                            ? 'bg-blue-600'
                            : 'bg-stone-800'
                        }`}
                        style={{ width: `${supplyPercent}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* 1-Click Supply Controls */}
                  <div className="pt-1.5 border-t border-stone-100 grid grid-cols-2 gap-1.5 text-[9px] font-bold">
                    <button
                      type="button"
                      onClick={() =>
                        handleSupplyAction({
                          action: isColor ? 'empty_color' : 'empty_toner',
                          printerId: p.id,
                        })
                      }
                      className="px-1.5 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-600 hover:text-red-700 transition active:scale-95 text-center truncate border border-stone-200"
                    >
                      Empty {isColor ? 'Ink' : 'Toner'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSupplyAction({
                          action: isColor ? 'refill_color' : 'refill_toner',
                          printerId: p.id,
                        })
                      }
                      className="px-1.5 py-1 rounded bg-stone-900 hover:bg-stone-800 text-white transition active:scale-95 text-center truncate shadow-2xs"
                    >
                      Refill 100%
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Global Fleet Quick Refill */}
            <button
              onClick={() => handleSupplyAction({ action: 'refill_all' })}
              className="w-full mt-1 bg-white hover:bg-stone-100 text-stone-700 font-bold py-1.5 px-2 rounded-xl border border-stone-300 transition text-[10px] flex items-center justify-center gap-1 shadow-2xs active:scale-95"
            >
              <RefreshCw className="w-3 h-3 text-orange-600" />
              <span>Refill Entire Fleet 100%</span>
            </button>
          </div>
        </aside>

        {/* CENTRAL CONTENT AREA */}
        <main className="flex-1 p-6 overflow-y-auto flex flex-col gap-6 bg-[#F7F5F0]">
          {/* ======================================================== */}
          {/* TAB 1: LIVE QUEUE                                       */}
          {/* ======================================================== */}
          {activeTab === 'queue' && (
            <>
              {/* CRITICAL FLEET TONER ALERT / CHECKOUT PAUSE BANNER */}
              {consumablesStatus?.isPausedForRefill && (
                <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-red-100 border border-red-200 flex items-center justify-center flex-shrink-0 text-red-700">
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs uppercase tracking-wider text-red-950 flex items-center gap-2">
                        <span>All B&amp;W Laser Printers Depleted</span>
                        <span className="text-[10px] bg-red-200 text-red-900 font-bold px-2 py-0.5 rounded border border-red-300">
                          KIOSK CHECKOUT PAUSED
                        </span>
                      </h4>
                      <p className="text-xs text-red-900 mt-0.5">
                        Customer payments are locked at the standee to protect student funds. Click Refill on Canon or HP to restore live kiosk checkout instantly.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleSupplyAction({ action: 'refill_all' })}
                    className="px-3.5 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-sm active:scale-95 self-start sm:self-center"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Instant Refill Fleet</span>
                  </button>
                </div>
              )}

              {/* AUTO-FAILOVER ALERT BANNER (CANON EMPTY -> ROUTING TO HP 4104) */}
              {!consumablesStatus?.isPausedForRefill && printers.find((p) => p.id === 'prn_canon_2525')?.tonerPercent === 0 && (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center flex-shrink-0 text-amber-800">
                      <AlertTriangle className="w-5 h-5 text-amber-600" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs uppercase tracking-wider text-amber-950 flex items-center gap-2">
                        <span>Canon iR 2525 Depleted</span>
                        <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-2 py-0.5 rounded border border-amber-300">
                          AUTO-FAILOVER TO HP 4104 ACTIVE
                        </span>
                      </h4>
                      <p className="text-xs text-amber-900 mt-0.5">
                        Canon cartridge is at 0%. Incoming and queued B&amp;W jobs are automatically assigned to <strong>HP LaserJet Pro MFP 4104 (Duplex Express)</strong> with zero counter downtime.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleSupplyAction({ action: 'refill_toner', printerId: 'prn_canon_2525' })}
                    className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-2xs self-start sm:self-center active:scale-95"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refill Canon Toner</span>
                  </button>
                </div>
              )}

              {/* HERO CARD: CURRENTLY PRINTING */}
              {currentlyPrinting ? (
                <div className="bg-white border-2 border-orange-500 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm relative overflow-hidden text-stone-900">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
                      <span className="px-3 py-1 rounded-md bg-orange-600 text-white font-black text-xs tracking-wider">
                        {currentlyPrinting.ticketNumber} • ACTIVE PRINTING
                      </span>
                      <span className="text-xs text-stone-700 flex items-center gap-1.5 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping"></span>
                        Spooling to {currentlyPrinting.assignedPrinterName || 'Canon iR 2525'}
                      </span>
                      {currentlyPrinting.reroutedToPrinter && (
                        <span className="text-[10px] bg-blue-50 text-blue-800 font-bold px-2 py-0.5 rounded border border-blue-200">
                          Rerouted
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => setPreviewJob(currentlyPrinting)}
                        className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700 border border-stone-200 flex items-center gap-1.5 transition shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5 text-orange-600" />
                        <span>Preview</span>
                      </button>
                      <button
                        onClick={() =>
                          handleJobRecovery(currentlyPrinting.id, 'reroute', {
                            targetPrinter: 'HP LaserJet Pro MFP 4104 (Duplex Express)',
                          })
                        }
                        title="Reroute to HP Backup"
                        className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition shadow-2xs"
                      >
                        <RotateCw className="w-3.5 h-3.5 text-amber-700" />
                        <span>Reroute to HP</span>
                      </button>
                      <button
                        onClick={() =>
                          setRefundDialog({
                            job: currentlyPrinting,
                            reason: 'Toner Depleted / Machine Jam',
                            step: 1,
                          })
                        }
                        title="1-Click Instant UPI Refund"
                        className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold flex items-center gap-1.5 transition shadow-2xs"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-red-600" />
                        <span>1-Click Refund</span>
                      </button>
                      <button
                        onClick={() => updateJobStatus(currentlyPrinting.id, 'completed')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white flex items-center gap-1.5 shadow-sm transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Complete</span>
                      </button>
                    </div>
                  </div>

                  {/* Job Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4">
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">Document</span>
                      <p className="font-bold text-base text-stone-900 truncate">{currentlyPrinting.fileName}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">Job Specs</span>
                      <p className="font-bold text-base text-stone-900">
                        {currentlyPrinting.pageCount} pgs × {currentlyPrinting.copies} {currentlyPrinting.copies === 1 ? 'copy' : 'copies'} ({currentlyPrinting.colorMode.toUpperCase()})
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">Amount Collected</span>
                      <p className="font-extrabold text-base text-emerald-700">
                        ₹{currentlyPrinting.totalPrice}.00 ({currentlyPrinting.paymentMethod || 'UPI'})
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="bg-[#FAF8F5] rounded-2xl p-4 border border-stone-200">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-bold text-stone-800">Direct Spooling to Hardware Queue...</span>
                      <span className="font-extrabold text-orange-600">
                        {currentlyPrinting.progressPercent || 68}% Spooled
                      </span>
                    </div>
                    <div className="w-full bg-stone-200 rounded h-2.5 overflow-hidden">
                      <div
                        className="bg-orange-600 h-2.5 rounded transition-all duration-500"
                        style={{ width: `${currentlyPrinting.progressPercent || 68}%` }}
                      ></div>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-2 flex items-center justify-between">
                      <span>Assigned to: {currentlyPrinting.assignedPrinterName || 'Canon iR 2525'}</span>
                      <span className="text-emerald-700 font-semibold">Zero counter intervention</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-dashed border-stone-300 rounded-3xl p-8 text-center flex flex-col items-center justify-center gap-2 shadow-xs">
                  <Printer className="w-10 h-10 text-stone-400 mb-1" />
                  <h3 className="font-bold text-base text-stone-900">Printer Ready & Listening</h3>
                  <p className="text-xs text-stone-500 max-w-sm">
                    Incoming paid customer jobs from the QR standee will auto-dispatch and begin spooling here instantly.
                  </p>
                </div>
              )}

              {/* Queue Search & Quick Filter Bar */}
              {(paidQueue.length > 0 || pendingDrafts.length > 0 || searchQuery) && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-stone-200 rounded-xl p-3 shadow-xs">
                  <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search queue by ticket or file..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-[#FAF8F5] border border-stone-200 rounded-lg pl-9 pr-3 py-1.5 text-xs text-stone-900 focus:outline-none focus:border-orange-600"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                    {(['all', 'bw', 'color'] as const).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setFilterMode(mode)}
                        className={`text-xs px-2.5 py-1 rounded-md font-bold uppercase transition ${
                          filterMode === mode
                            ? 'bg-orange-600 text-white shadow-xs'
                            : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                        }`}
                      >
                        {mode === 'all' ? 'All' : mode === 'bw' ? 'B&W' : 'Color'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 1. LIVE PRINT QUEUE (PAID & VERIFIED ONLY) */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                    <span>Live Print Queue (Paid & Verified)</span>
                    <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs px-2 py-0.5 rounded-md font-bold">
                      {filteredPaidQueue.length} jobs ready
                    </span>
                  </h3>
                  <span className="text-xs text-stone-500">Paid via UPI • Dispatched to hardware queue</span>
                </div>

                {filteredPaidQueue.length === 0 ? (
                  <div className="bg-white border border-stone-200 rounded-2xl p-6 text-center text-xs text-stone-500 shadow-xs">
                    {searchQuery
                      ? 'No queued jobs match your search filter.'
                      : 'No waiting paid jobs. As customers pay via UPI at the QR standee, jobs appear here and spool automatically.'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {filteredPaidQueue.map((job) => (
                      <div
                        key={job.id}
                        className="bg-white border border-emerald-300/80 hover:border-emerald-500 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition shadow-xs"
                      >
                        <div className="flex items-center gap-3 sm:gap-4">
                          <span className="font-black text-sm text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-xl flex-shrink-0">
                            {job.ticketNumber}
                          </span>
                          <div className="truncate">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-sm text-stone-900 truncate max-w-xs">{job.fileName}</p>
                              {job.reroutedToPrinter && (
                                <span className="text-[9px] bg-blue-50 text-blue-800 font-bold px-1.5 py-0.5 rounded border border-blue-200 flex-shrink-0">
                                  Routed to HP 4104
                                </span>
                              )}
                              {job.status === 'refunded' && (
                                <span className="text-[9px] bg-red-50 text-red-700 font-bold px-1.5 py-0.5 rounded border border-red-200 flex-shrink-0">
                                  Refunded
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-stone-500">
                              {job.pageCount} pgs × {job.copies} {job.copies === 1 ? 'copy' : 'copies'} •{' '}
                              <span className="uppercase font-semibold text-stone-700">{job.colorMode}</span> •{' '}
                              {job.sides === 'double' ? 'Double Sided' : 'Single Sided'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                          <div className="text-left sm:text-right">
                            <span className="text-sm font-extrabold text-emerald-700">₹{job.totalPrice}.00</span>
                            <span className="text-[10px] text-emerald-700 block font-semibold">
                              Paid via {job.paymentMethod || 'UPI'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setPreviewJob(job)}
                              className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition shadow-2xs"
                              title="Preview Document"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() =>
                                handleJobRecovery(job.id, 'reroute', {
                                  targetPrinter: 'HP LaserJet Pro MFP 4104 (Duplex Express)',
                                })
                              }
                              className="p-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition shadow-2xs"
                              title="Reroute to HP Backup Printer"
                            >
                              <RotateCw className="w-4 h-4 text-amber-700" />
                            </button>

                            {job.status !== 'refunded' && (
                              <>
                                <button
                                  onClick={() =>
                                    setRefundDialog({
                                      job,
                                      reason: 'Cancelled at Counter / Refill',
                                      step: 1,
                                    })
                                  }
                                  className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition shadow-2xs"
                                  title="Refund & Cancel Order"
                                >
                                  <RefreshCw className="w-4 h-4 text-red-600" />
                                </button>

                                <button
                                  onClick={() => updateJobStatus(job.id, 'printing')}
                                  className="px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 active:scale-95"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Print Now</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. STANDEE DRAFTS (AWAITING PAYMENT) */}
              <div className="pt-2">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-sm text-stone-800 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                    <span>Standee Drafts (Awaiting Customer UPI Payment)</span>
                    <span className="bg-amber-50 text-amber-800 border border-amber-200 text-xs px-2 py-0.5 rounded-md font-bold">
                      {filteredPendingDrafts.length} active
                    </span>
                  </h3>
                  <span className="text-xs text-stone-500">Customers currently configuring or paying at standee</span>
                </div>

                {filteredPendingDrafts.length === 0 ? (
                  <div className="bg-white border border-stone-200 rounded-2xl p-5 text-center text-xs text-stone-500 shadow-xs">
                    {searchQuery ? 'No draft jobs match your search filter.' : 'No pending unpaid drafts.'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {filteredPendingDrafts.map((job) => (
                      <div
                        key={job.id}
                        className="bg-white border border-stone-200 hover:border-stone-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition shadow-xs"
                      >
                        <div className="flex items-center gap-3 sm:gap-4">
                          <span className="font-bold text-sm text-stone-600 bg-stone-100 px-2.5 py-1 rounded-xl flex-shrink-0">
                            {job.ticketNumber}
                          </span>
                          <div className="truncate">
                            <p className="font-bold text-sm text-stone-900 truncate max-w-xs">{job.fileName}</p>
                            <p className="text-xs text-stone-500">
                              {job.pageCount} pgs × {job.copies} {job.copies === 1 ? 'copy' : 'copies'} •{' '}
                              <span className="uppercase text-stone-500">{job.colorMode}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                          <div className="text-left sm:text-right">
                            <span className="text-sm font-bold text-stone-800">₹{job.totalPrice}.00</span>
                            <span className="text-[10px] text-amber-700 block font-medium">
                              Awaiting UPI
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setPreviewJob(job)}
                              className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition shadow-2xs"
                              title="Preview Document"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => handleAcceptCash(job.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 active:scale-95"
                              title="Accept cash at counter and print directly"
                            >
                              <Zap className="w-3.5 h-3.5 fill-current" />
                              <span>Accept Cash & Print</span>
                            </button>

                            <button
                              onClick={() => handleCancelDraft(job.id)}
                              className="p-2 rounded-xl bg-stone-100 hover:bg-red-50 text-stone-500 hover:text-red-600 transition border border-transparent hover:border-red-200 shadow-2xs"
                              title="Dismiss / Cancel Draft"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ======================================================== */}
          {/* TAB 2: COMPLETED & PURGE HISTORY                         */}
          {/* ======================================================== */}
          {activeTab === 'history' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search by ticket #031 or document name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white border border-stone-200 rounded-xl pl-9 pr-3 py-2 text-xs text-stone-900 focus:outline-none focus:border-orange-600 shadow-xs"
                  />
                </div>

                <div className="flex items-center gap-2">
                  {(['all', 'bw', 'color'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setFilterMode(mode)}
                      className={`text-xs px-3 py-1.5 rounded-xl font-bold uppercase transition ${
                        filterMode === mode
                          ? 'bg-orange-600 text-white shadow-xs'
                          : 'bg-white border border-stone-200 text-stone-600 hover:bg-[#FAF8F5]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-xs text-stone-500 shadow-xs">
                  No completed jobs match your search.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {filteredHistory.map((job) => (
                    <div
                      key={job.id}
                      className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="flex items-center gap-3 sm:gap-4">
                        <span className="font-black text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl flex-shrink-0">
                          {job.ticketNumber}
                        </span>
                        <div className="truncate">
                          <p className="font-bold text-sm text-stone-900 truncate max-w-sm">{job.fileName}</p>
                          <p className="text-xs text-stone-500">
                            {job.pageCount} pgs × {job.copies} {job.copies === 1 ? 'copy' : 'copies'} •{' '}
                            <span className="uppercase font-semibold">{job.colorMode}</span> •{' '}
                            <span>Printed on {job.assignedPrinterName || 'Canon iR 2525'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                        <div className="text-left sm:text-right">
                          <span className="text-sm font-extrabold text-emerald-700">₹{job.totalPrice}.00</span>
                          <span className="text-[10px] text-stone-400 block font-medium">
                            {job.purgedAt ? 'File Auto-Purged' : 'Ready for pickup'}
                          </span>
                        </div>

                        <button
                          onClick={() => handleReprintJob(job)}
                          className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs flex items-center gap-1 transition shadow-2xs"
                          title="Reprint Document"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>Reprint</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 3: REVENUE ANALYTICS                                 */}
          {/* ======================================================== */}
          {activeTab === 'analytics' && (
            <div className="flex flex-col gap-6">
              {/* Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-xs font-bold text-stone-500 uppercase">Gross Revenue</span>
                  <p className="text-xl sm:text-2xl font-black text-emerald-700 mt-1">₹{todayRevenue}.00</p>
                  <span className="text-[10px] text-stone-400 mt-0.5 block">100% UPI direct</span>
                </div>
                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-xs font-bold text-stone-500 uppercase">Sheets Printed</span>
                  <p className="text-xl sm:text-2xl font-black text-stone-900 mt-1">{totalSheetsToday}</p>
                  <span className="text-[10px] text-stone-400 mt-0.5 block">Across all counters</span>
                </div>
                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-xs font-bold text-stone-500 uppercase">Avg. Turnaround</span>
                  <p className="text-xl sm:text-2xl font-black text-orange-600 mt-1">1.2 min</p>
                  <span className="text-[10px] text-emerald-700 font-semibold mt-0.5 block">94% faster than counter queues</span>
                </div>
                <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-xs font-bold text-stone-500 uppercase">Active Standees</span>
                  <p className="text-xl sm:text-2xl font-black text-blue-600 mt-1">1 Counter</p>
                  <span className="text-[10px] text-stone-400 mt-0.5 block">{shop.location || shop.name}</span>
                </div>
              </div>

              {/* Hourly Peak Hours Rush Simulator */}
              <div className="bg-white border border-stone-200 rounded-3xl p-4 sm:p-6 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="font-bold text-sm text-stone-900">Campus Peak Rush Analysis (Today)</h3>
                    <p className="text-xs text-stone-500">Student print volume distribution by hour</p>
                  </div>
                  <span className="text-xs text-orange-700 font-bold bg-orange-50 px-2.5 py-1 rounded-lg border border-orange-200 self-start sm:self-auto">
                    Peak: 1:00 PM - 2:00 PM (Lunch Break)
                  </span>
                </div>

                {/* Bar Graph with Responsive Overflow */}
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-end gap-3 h-48 pt-6 border-b border-stone-200 min-w-[480px]">
                    {[
                      { hour: '9 AM', height: '25%', count: 4 },
                      { hour: '10 AM', height: '55%', count: 12 },
                      { hour: '11 AM', height: '40%', count: 9 },
                      { hour: '12 PM', height: '70%', count: 18 },
                      { hour: '1 PM', height: '95%', count: 32 },
                      { hour: '2 PM', height: '60%', count: 15 },
                      { hour: '3 PM', height: '45%', count: 11 },
                      { hour: '4 PM', height: '80%', count: 24 },
                      { hour: '5 PM', height: '50%', count: 13 },
                    ].map((bar) => (
                      <div key={bar.hour} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[10px] font-bold text-stone-600">{bar.count}</span>
                        <div
                          className="w-full bg-gradient-to-t from-orange-600 to-orange-500 rounded-t-lg transition-all duration-500 hover:opacity-90"
                          style={{ height: bar.height }}
                        ></div>
                        <span className="text-[10px] text-stone-500 truncate">{bar.hour}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 4: RATES & SETTINGS                                  */}
          {/* ======================================================== */}
          {activeTab === 'settings' && (
            <div className="bg-white border border-stone-200 rounded-3xl p-6 flex flex-col gap-6 max-w-2xl shadow-xs text-stone-900">
              <div>
                <h3 className="font-bold text-base text-stone-900">Shop Rate Configuration</h3>
                <p className="text-xs text-stone-500">
                  Update customer rates and automated paper options.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-stone-700 block mb-1">B&W Rate (₹/page)</label>
                  <input
                    type="number"
                    value={bwRate}
                    onChange={(e) => setBwRate(Number(e.target.value))}
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm text-stone-900 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-stone-700 block mb-1">Color HD Rate (₹/page)</label>
                  <input
                    type="number"
                    value={colorRate}
                    onChange={(e) => setColorRate(Number(e.target.value))}
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm text-stone-900 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-stone-700 block mb-1">Duplex Extra (+₹/page)</label>
                  <input
                    type="number"
                    value={duplexRate}
                    onChange={(e) => setDuplexRate(Number(e.target.value))}
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm text-stone-900 shadow-2xs"
                  />
                  <span className="text-[10px] text-stone-400 mt-1 block">Default 0 (Standard rate per page)</span>
                </div>
              </div>

              <div className="pt-4 border-t border-stone-100 flex items-center justify-between">
                {settingsSaved ? (
                  <span className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                    <Check className="w-4 h-4" /> Rates successfully updated!
                  </span>
                ) : (
                  <span></span>
                )}
                <button
                  onClick={handleSaveSettings}
                  className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-md shadow-orange-600/20 transition"
                >
                  Save Shop Rates
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Two-Step Refund Verification Modal */}
      {refundDialog && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl max-w-md w-full p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3 mb-4">
              <h3 className="font-bold text-stone-900 text-base">
                {refundDialog.step === 1
                  ? `Refund Order ${refundDialog.job.ticketNumber} (Step 1 of 2)`
                  : `Verify Again Before Refunding (Step 2 of 2)`}
              </h3>
              <button
                onClick={() => !refundDialog.submitting && setRefundDialog(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold px-2"
              >
                ×
              </button>
            </div>

            {refundDialog.step === 1 ? (
              <div className="space-y-3">
                <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs text-stone-700">
                  <div><strong>Ticket:</strong> {refundDialog.job.ticketNumber}</div>
                  <div><strong>Document:</strong> {refundDialog.job.fileName}</div>
                  <div><strong>Amount:</strong> ₹{refundDialog.job.totalPrice}.00</div>
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-700 block mb-1">Reason for Refund / Cancellation</label>
                  <input
                    type="text"
                    value={refundDialog.reason}
                    onChange={(e) => setRefundDialog({ ...refundDialog, reason: e.target.value })}
                    className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-sm text-stone-900"
                    placeholder="Enter refund reason"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => setRefundDialog(null)}
                    className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => setRefundDialog({ ...refundDialog, step: 2 })}
                    className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                  >
                    Next: Verify Refund →
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900 space-y-1">
                  <p className="font-bold">Please verify once more before confirming:</p>
                  <p>• Order <strong>{refundDialog.job.ticketNumber}</strong> — <strong>₹{refundDialog.job.totalPrice}.00</strong></p>
                  <p>• Reason: <strong>{refundDialog.reason || 'Cancelled at counter'}</strong></p>
                  <p>• This cancels printing permanently, purges the uploaded PDF, and deducts ₹{refundDialog.job.totalPrice}.00 from counter revenue.</p>
                  <p>• Note: If paid via PhonePe, Paytm, or Direct UPI, return ₹{refundDialog.job.totalPrice}.00 manually from your UPI/merchant app or cash counter.</p>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    disabled={refundDialog.submitting}
                    onClick={() => setRefundDialog({ ...refundDialog, step: 1 })}
                    className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Back
                  </button>
                  <button
                    disabled={refundDialog.submitting}
                    onClick={async () => {
                      setRefundDialog({ ...refundDialog, submitting: true });
                      await handleJobRecovery(refundDialog.job.id, 'refund', {
                        reason: refundDialog.reason || 'Cancelled at counter',
                      });
                      setRefundDialog(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold"
                  >
                    {refundDialog.submitting ? 'Refunding...' : 'Yes, Confirm & Issue Refund'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewJob && (
        <DocumentPreviewModal
          isOpen={!!previewJob}
          onClose={() => setPreviewJob(null)}
          fileName={previewJob.fileName}
          fileUrl={previewJob.fileUrl}
          pageCount={previewJob.pageCount}
        />
      )}
    </div>
  );
}
