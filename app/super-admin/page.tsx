'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Store,
  Plus,
  QrCode,
  KeyRound,
  Monitor,
  Power,
  RefreshCw,
  Trash2,
  Copy,
  CheckCircle2,
  Lock,
  Unlock,
  Volume2,
  Download,
  LogOut,
  ExternalLink,
  X,
  Pencil,
  Eye,
  EyeOff,
} from 'lucide-react';

interface AdminShopRow {
  id: string;
  slug: string;
  name: string;
  ownerName: string;
  phone: string;
  location: string;
  upiId: string;
  pricing: { bwPerPage: number; colorPerPage: number; duplexExtra: number };
  loginId?: string;
  visiblePassword?: string | null;
  qrCodeId?: string;
  qrScanUrl: string;
  qrDataUrl: string;
  subscriptionStatus: 'active' | 'suspended';
  planTier: 'basic' | 'pro_soundbox';
  soundboxEnabled: boolean;
  upiGateway?: {
    provider?: string;
    paytmMid?: string;
    paytmMerchantKey?: string;
    paytmWebsite?: string;
    paytmEnv?: 'production' | 'sandbox';
  };
  isOpen?: boolean;
  isDeviceLocked: boolean;
  boundDeviceName?: string | null;
  isOnline: boolean;
  totalJobs: number;
  revenue: number;
  createdAt: string;
}

interface SummaryStats {
  totalShops: number;
  activeShops: number;
  onlineShops: number;
  soundboxShops: number;
  totalRevenue: number;
}

interface HandoverCard {
  shopName: string;
  shopId: string;
  loginId: string;
  password?: string;
  qrScanUrl: string;
  qrDataUrl: string;
  note?: string;
}

export default function SuperAdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [shops, setShops] = useState<AdminShopRow[]>([]);
  const [summary, setSummary] = useState<SummaryStats | null>(null);
  const [loadingFleet, setLoadingFleet] = useState(false);

  // New Shop Form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formName, setFormName] = useState('');
  const [formOwner, setFormOwner] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formUpi, setFormUpi] = useState('');
  const [formPaymentProvider, setFormPaymentProvider] = useState('notification_listener');
  const [formPaytmMid, setFormPaytmMid] = useState('');
  const [formPaytmKey, setFormPaytmKey] = useState('');
  const [formPaytmWebsite, setFormPaytmWebsite] = useState('DEFAULT');
  const [formPaytmEnv, setFormPaytmEnv] = useState<'production' | 'sandbox'>('production');
  const [formBwRate, setFormBwRate] = useState('2');
  const [formColorRate, setFormColorRate] = useState('10');
  const [formCustomLogin, setFormCustomLogin] = useState('');
  const [formCustomPass, setFormCustomPass] = useState('');
  const [createError, setCreateError] = useState('');

  // Handover / QR Modal
  const [handoverModal, setHandoverModal] = useState<HandoverCard | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Per-card password visibility & copy feedback
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [copiedBadge, setCopiedBadge] = useState<string | null>(null);

  // Edit Shop Modal State
  const [editingShop, setEditingShop] = useState<AdminShopRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editOwner, setEditOwner] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editUpi, setEditUpi] = useState('');
  const [editBwRate, setEditBwRate] = useState('2');
  const [editColorRate, setEditColorRate] = useState('10');
  const [editDuplexExtra, setEditDuplexExtra] = useState('0');
  const [editPaymentProvider, setEditPaymentProvider] = useState('notification_listener');
  const [editPaytmMid, setEditPaytmMid] = useState('');
  const [editPaytmKey, setEditPaytmKey] = useState('');
  const [editPaytmWebsite, setEditPaytmWebsite] = useState('DEFAULT');
  const [editPaytmEnv, setEditPaytmEnv] = useState<'production' | 'sandbox'>('production');
  const [editIsOpen, setEditIsOpen] = useState(true);
  const [editLoginId, setEditLoginId] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showEditPass, setShowEditPass] = useState(true);
  const [editError, setEditError] = useState('');

  const copyInlineValue = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedBadge(key);
    setTimeout(() => setCopiedBadge((prev) => (prev === key ? null : prev)), 1600);
  };

  const openEditModal = (shop: AdminShopRow) => {
    setEditingShop(shop);
    setEditName(shop.name || '');
    setEditOwner(shop.ownerName || '');
    setEditPhone(shop.phone || '');
    setEditLocation(shop.location || '');
    setEditUpi(shop.upiId || '');
    setEditBwRate(String(shop.pricing?.bwPerPage ?? 2));
    setEditColorRate(String(shop.pricing?.colorPerPage ?? 10));
    setEditDuplexExtra(String(shop.pricing?.duplexExtra ?? 0));
    setEditPaymentProvider(
      shop.upiGateway?.provider || (shop.soundboxEnabled ? 'notification_listener' : 'direct_upi')
    );
    setEditPaytmMid(shop.upiGateway?.paytmMid || '');
    setEditPaytmKey(shop.upiGateway?.paytmMerchantKey || '');
    setEditPaytmWebsite(shop.upiGateway?.paytmWebsite || 'DEFAULT');
    setEditPaytmEnv(shop.upiGateway?.paytmEnv === 'sandbox' ? 'sandbox' : 'production');
    setEditIsOpen(shop.isOpen !== false);
    setEditLoginId(shop.loginId || '');
    setEditNewPassword('');
    setShowEditPass(true);
    setEditError('');
  };

  const handleSaveShopEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShop) return;
    setEditError('');
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/super-admin/shops', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: editingShop.slug,
          name: editName.trim(),
          ownerName: editOwner.trim(),
          phone: editPhone.trim(),
          location: editLocation.trim(),
          upiId: editUpi.trim(),
          pricing: {
            bwPerPage: Number(editBwRate || 2),
            colorPerPage: Number(editColorRate || 10),
            duplexExtra: Number(editDuplexExtra || 0),
          },
          planTier: editPaymentProvider === 'notification_listener' ? 'pro_soundbox' : 'basic',
          soundboxEnabled: editPaymentProvider === 'notification_listener',
          paymentProvider: editPaymentProvider,
          paytmMid: editPaytmMid.trim(),
          paytmMerchantKey: editPaytmKey.trim(),
          paytmWebsite: editPaytmWebsite.trim() || 'DEFAULT',
          paytmEnv: editPaytmEnv,
          isOpen: editIsOpen,
          loginId: editLoginId.trim(),
          newPassword: editNewPassword.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setEditError(data.error || 'Failed to save shop changes');
        return;
      }
      setEditingShop(null);
      await loadFleet();
    } finally {
      setIsSubmitting(false);
    }
  };

  const loadFleet = useCallback(async () => {
    setLoadingFleet(true);
    try {
      const res = await fetch('/api/super-admin/shops');
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      if (data.success) {
        setShops(data.shops || []);
        setSummary(data.summary || null);
      }
    } finally {
      setLoadingFleet(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/super-admin/auth')
      .then((r) => r.json())
      .then((d) => {
        setAuthenticated(Boolean(d.authenticated));
        setAuthChecked(true);
        if (d.authenticated) loadFleet();
      })
      .catch(() => setAuthChecked(true));
  }, [loadFleet]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/super-admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAuthError(data.error || 'Authentication failed');
        return;
      }
      setAuthenticated(true);
      setAdminPassword('');
      loadFleet();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/super-admin/auth', { method: 'DELETE' });
    setAuthenticated(false);
    setShops([]);
  };

  const handleCreateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/super-admin/shops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName,
          ownerName: formOwner,
          phone: formPhone,
          location: formLocation,
          upiId: formUpi,
          planTier: formPaymentProvider === 'notification_listener' ? 'pro_soundbox' : 'basic',
          soundboxEnabled: formPaymentProvider === 'notification_listener',
          paymentProvider: formPaymentProvider,
          paytmMid: formPaytmMid.trim() || undefined,
          paytmMerchantKey: formPaytmKey.trim() || undefined,
          paytmWebsite: formPaytmWebsite.trim() || undefined,
          paytmEnv: formPaytmEnv,
          bwPerPage: Number(formBwRate || 2),
          colorPerPage: Number(formColorRate || 10),
          loginId: formCustomLogin || undefined,
          password: formCustomPass || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCreateError(data.error || 'Could not provision shop');
        return;
      }

      setHandoverModal({
        shopName: data.shop.name,
        shopId: data.credentials.shopId,
        loginId: data.credentials.loginId,
        password: data.credentials.password,
        qrScanUrl: data.credentials.qrScanUrl,
        qrDataUrl: data.credentials.qrDataUrl,
        note: 'Hand over these credentials to the shopkeeper for Desktop App activation.',
      });

      setFormName('');
      setFormOwner('');
      setFormPhone('');
      setFormLocation('');
      setFormUpi('');
      setFormPaytmMid('');
      setFormPaytmKey('');
      setFormPaytmWebsite('DEFAULT');
      setFormPaytmEnv('production');
      setFormCustomLogin('');
      setFormCustomPass('');
      setShowCreateForm(false);
      await loadFleet();
    } finally {
      setIsSubmitting(false);
    }
  };

  const runShopAction = async (shop: AdminShopRow, action: string) => {
    const res = await fetch('/api/super-admin/shops', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: shop.slug, action }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.error || 'Action failed');
      return;
    }

    if (action === 'rotate_qr') {
      setHandoverModal({
        shopName: shop.name,
        shopId: shop.id,
        loginId: shop.loginId || '',
        qrScanUrl: data.qrScanUrl,
        qrDataUrl: data.qrDataUrl,
        note: 'Old QR standees are now revoked. Print or share this new Counter QR.',
      });
    } else if (action === 'reset_password') {
      setHandoverModal({
        shopName: shop.name,
        shopId: shop.id,
        loginId: shop.loginId || '',
        password: data.newPassword,
        qrScanUrl: shop.qrScanUrl,
        qrDataUrl: shop.qrDataUrl,
        note: 'Password reset complete. Share the new password with the shopkeeper.',
      });
    }
    await loadFleet();
  };

  const handleDeleteShop = async (shop: AdminShopRow) => {
    if (!confirm(`Permanently delete "${shop.name}" (${shop.loginId || shop.slug})?`)) return;
    const res = await fetch(`/api/super-admin/shops?slug=${encodeURIComponent(shop.slug)}`, {
      method: 'DELETE',
    });
    if (res.ok) loadFleet();
  };

  const copyHandoverText = (card: HandoverCard) => {
    const lines = [
      `*Auto Prints Counter Activation*`,
      `Shop: ${card.shopName}`,
      `Shop ID: ${card.shopId}`,
      `Login ID: ${card.loginId}`,
      card.password ? `Password: ${card.password}` : null,
      `Customer QR Link: ${card.qrScanUrl}`,
    ].filter(Boolean);
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center text-stone-600 text-sm">
        Checking Super Admin session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="w-11 h-11 rounded-xl bg-orange-600 text-white flex items-center justify-center mb-4">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-stone-900">Auto Prints Super Admin</h1>
          <p className="text-xs text-stone-500 mt-1 mb-5">
            Master control portal for shop provisioning, login credentials, device locks, and QR access keys.
          </p>

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Super Admin Password
              </label>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter master password"
                className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-orange-600"
              />
            </div>

            {authError && (
              <div className="text-xs text-red-600 font-semibold bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 rounded-xl text-sm transition disabled:opacity-50"
            >
              {isSubmitting ? 'Signing in...' : 'Unlock Control Center'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-stone-100 text-center">
            <Link href="/" className="text-xs text-stone-500 hover:text-stone-900">
              ← Back to Auto Prints Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-stone-900">
      {/* Header */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30 px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-base text-stone-900 leading-tight">
                Auto Prints Super Admin
              </h1>
              <p className="text-[11px] text-stone-500">
                Field Onboarding, Credentials &amp; QR Session Controller
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>Onboard Shop</span>
            </button>
            <button
              onClick={loadFleet}
              className="p-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-stone-600"
              title="Refresh Fleet"
            >
              <RefreshCw className={`w-4 h-4 ${loadingFleet ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-stone-600"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Row */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Shops</span>
              <div className="text-2xl font-black mt-1">{summary.totalShops}</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Active Plans</span>
              <div className="text-2xl font-black text-emerald-700 mt-1">{summary.activeShops}</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <span className="text-[11px] font-bold text-stone-500 uppercase">PCs Online</span>
              <div className="text-2xl font-black text-orange-600 mt-1">{summary.onlineShops}</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Soundbox Pro</span>
              <div className="text-2xl font-black text-stone-900 mt-1">{summary.soundboxShops}</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Fleet Volume</span>
              <div className="text-2xl font-black text-stone-900 mt-1">₹{summary.totalRevenue}</div>
            </div>
          </div>
        )}

        {/* Create New Shop Form */}
        {showCreateForm && (
          <section className="bg-white border border-orange-200 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-bold text-base text-stone-900">
                  Provision New Print Shop (Field Onboarding)
                </h2>
                <p className="text-xs text-stone-500">
                  Auto-generates Login ID, Password, and Opaque Counter QR with strict token access
                </p>
              </div>
              <button
                onClick={() => setShowCreateForm(false)}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateShop} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Shop Name *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Sharma Xerox & Prints"
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Owner Name</label>
                <input
                  type="text"
                  value={formOwner}
                  onChange={(e) => setFormOwner(e.target.value)}
                  placeholder="e.g. Amit Sharma"
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Owner Phone</label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Shop Location</label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="Main Gate, Campus Road"
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Shopkeeper UPI ID (Optional now)</label>
                <input
                  type="text"
                  value={formUpi}
                  onChange={(e) => setFormUpi(e.target.value)}
                  placeholder="sharma@okaxis"
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Payment Method / Plan</label>
                <select
                  value={formPaymentProvider}
                  onChange={(e) => setFormPaymentProvider(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="notification_listener">Soundbox / Notification Auto-Verify (Pro)</option>
                  <option value="direct_upi">Direct UPI QR + 12-Digit UTR Review</option>
                  <option value="cash">Cash Only at Counter (No Online UPI)</option>
                  <option value="phonepe_pg">PhonePe Payment Gateway v2</option>
                  <option value="paytm_business">Paytm for Business (MID)</option>
                  <option value="upi_gateway_remote">Self-Hosted UPI Gateway API</option>
                </select>
              </div>

              {formPaymentProvider === 'paytm_business' && (
                <div className="space-y-2.5 bg-[#FAF8F5] border border-stone-200 rounded-xl p-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Paytm Business Merchant ID (MID)
                    </label>
                    <input
                      type="text"
                      value={formPaytmMid}
                      onChange={(e) => setFormPaytmMid(e.target.value)}
                      placeholder="e.g. XyzAbc1234567890"
                      className="w-full bg-white border border-stone-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Paytm Merchant Key (for Signed PG Auto-Verify)
                    </label>
                    <input
                      type="password"
                      value={formPaytmKey}
                      onChange={(e) => setFormPaytmKey(e.target.value)}
                      placeholder="16-char Merchant Key from Paytm Dashboard"
                      className="w-full bg-white border border-stone-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Website Name</label>
                      <input
                        type="text"
                        value={formPaytmWebsite}
                        onChange={(e) => setFormPaytmWebsite(e.target.value)}
                        placeholder="DEFAULT"
                        className="w-full bg-white border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Environment</label>
                      <select
                        value={formPaytmEnv}
                        onChange={(e) => setFormPaytmEnv(e.target.value === 'sandbox' ? 'sandbox' : 'production')}
                        className="w-full bg-white border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <option value="production">Production (Live)</option>
                        <option value="sandbox">Staging / Sandbox</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Uses signed Paytm Dynamic QR / Checkout API + v3 Order Status verification automatically.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">B&amp;W Rate (₹/page)</label>
                <input
                  type="number"
                  min="1"
                  value={formBwRate}
                  onChange={(e) => setFormBwRate(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Color Rate (₹/page)</label>
                <input
                  type="number"
                  min="1"
                  value={formColorRate}
                  onChange={(e) => setFormColorRate(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Custom Login ID (blank = auto)
                </label>
                <input
                  type="text"
                  value={formCustomLogin}
                  onChange={(e) => setFormCustomLogin(e.target.value)}
                  placeholder="Auto-generated e.g. SHAR-4821"
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
                <div className="flex-1 min-w-[200px]">
                  <input
                    type="text"
                    value={formCustomPass}
                    onChange={(e) => setFormCustomPass(e.target.value)}
                    placeholder="Optional custom password (leave blank to auto-generate strong password)"
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Creating...' : 'Generate Login ID, Password & QR'}
                </button>
              </div>

              {createError && (
                <div className="sm:col-span-2 lg:col-span-3 text-xs text-red-600 font-semibold">
                  {createError}
                </div>
              )}
            </form>
          </section>
        )}

        {/* Fleet List */}
        <section className="space-y-3">
          <h2 className="font-bold text-sm text-stone-700 uppercase tracking-wider">
            Registered Partner Shops ({shops.length})
          </h2>

          {shops.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
              <Store className="w-10 h-10 text-stone-300 mx-auto mb-3" />
              <p className="font-bold text-stone-800 text-sm">No partner shops onboarded yet</p>
              <p className="text-xs text-stone-500 mt-1 mb-4">
                Click &ldquo;Onboard Shop&rdquo; above when visiting a print shop to generate their Login ID, Password, and locked QR code.
              </p>
              <button
                onClick={() => setShowCreateForm(true)}
                className="inline-flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs px-4 py-2 rounded-xl"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Shop</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {shops.map((shop) => (
                <div
                  key={shop.id}
                  className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-base text-stone-900">{shop.name}</h3>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          shop.subscriptionStatus === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {shop.subscriptionStatus === 'active' ? 'ACTIVE' : 'SUSPENDED'}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          shop.isOnline
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-stone-100 text-stone-500 border-stone-200'
                        }`}
                      >
                        {shop.isOnline ? 'PC ONLINE' : 'PC OFFLINE'}
                      </span>
                      {shop.soundboxEnabled && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          Soundbox Pro
                        </span>
                      )}
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 border border-stone-200">
                        {shop.isDeviceLocked
                          ? `Locked: ${shop.boundDeviceName || '1 PC'}`
                          : 'PC Unbound'}
                      </span>
                    </div>

                    <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <span>
                        Shop ID: <strong className="font-mono text-stone-800">{shop.id}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Login ID: <strong className="font-mono text-stone-900">{shop.loginId || '—'}</strong>
                        {shop.loginId && (
                          <button
                            type="button"
                            onClick={() => copyInlineValue(`${shop.id}_login`, shop.loginId || '')}
                            className="text-orange-600 hover:text-orange-700 font-semibold ml-0.5"
                            title="Copy Login ID"
                          >
                            {copiedBadge === `${shop.id}_login` ? '✓' : <Copy className="w-3 h-3 inline" />}
                          </button>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        Password:{' '}
                        {shop.visiblePassword ? (
                          <>
                            <strong className="font-mono text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200/80">
                              {revealedPasswords[shop.id] === false ? '••••••••••' : shop.visiblePassword}
                            </strong>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [shop.id]: prev[shop.id] === false ? true : false,
                                }))
                              }
                              className="text-stone-500 hover:text-stone-900 ml-0.5"
                              title={revealedPasswords[shop.id] === false ? 'Show Password' : 'Hide Password'}
                            >
                              {revealedPasswords[shop.id] === false ? (
                                <Eye className="w-3.5 h-3.5 inline" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 inline" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => copyInlineValue(`${shop.id}_pass`, shop.visiblePassword || '')}
                              className="text-orange-600 hover:text-orange-700 font-semibold"
                              title="Copy Password"
                            >
                              {copiedBadge === `${shop.id}_pass` ? '✓' : <Copy className="w-3 h-3 inline" />}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditModal(shop)}
                            className="text-orange-600 hover:underline font-semibold"
                          >
                            Legacy shop — click to set viewable password
                          </button>
                        )}
                      </span>
                      <span>
                        QR ID: <strong className="font-mono text-stone-800">{shop.qrCodeId || '—'}</strong>
                      </span>
                      <span>
                        UPI: <strong className="text-stone-800">{shop.upiId || 'Not set'}</strong>
                      </span>
                      <span>
                        Rates: <strong className="text-stone-800">₹{shop.pricing?.bwPerPage ?? 2}/₹{shop.pricing?.colorPerPage ?? 10}</strong>
                      </span>
                      <span>
                        Jobs: <strong>{shop.totalJobs}</strong> (₹{shop.revenue})
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => openEditModal(shop)}
                      className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      onClick={() =>
                        setHandoverModal({
                          shopName: shop.name,
                          shopId: shop.id,
                          loginId: shop.loginId || '',
                          password: shop.visiblePassword || undefined,
                          qrScanUrl: shop.qrScanUrl,
                          qrDataUrl: shop.qrDataUrl,
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QR &amp; Link</span>
                    </button>

                    <button
                      onClick={() => runShopAction(shop, 'toggle_subscription')}
                      className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg border ${
                        shop.subscriptionStatus === 'active'
                          ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{shop.subscriptionStatus === 'active' ? 'Suspend' : 'Activate'}</span>
                    </button>

                    <button
                      onClick={() => runShopAction(shop, 'toggle_soundbox')}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 text-stone-700"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{shop.soundboxEnabled ? 'Disable Soundbox' : 'Enable Soundbox'}</span>
                    </button>

                    {shop.isDeviceLocked && (
                      <button
                        onClick={() => runShopAction(shop, 'reset_device')}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 text-stone-700"
                        title="Allow login on a new Counter PC"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Reset PC Lock</span>
                      </button>
                    )}

                    <button
                      onClick={() => runShopAction(shop, 'rotate_qr')}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 text-stone-700"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Rotate QR</span>
                    </button>

                    <button
                      onClick={() => runShopAction(shop, 'reset_password')}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 text-stone-700"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset Pass</span>
                    </button>

                    <button
                      onClick={() => handleDeleteShop(shop)}
                      className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700"
                      title="Delete Shop"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Handover Credentials & QR Modal */}
      {handoverModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-md p-6 shadow-2xl relative text-center">
            <button
              onClick={() => setHandoverModal(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-800"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>QR-Session Protected Shop</span>
            </div>

            <h3 className="text-lg font-bold text-stone-900">{handoverModal.shopName}</h3>
            {handoverModal.note && (
              <p className="text-xs text-stone-500 mt-1">{handoverModal.note}</p>
            )}

            <div className="my-4 inline-block p-3 bg-white border-2 border-orange-500 rounded-xl shadow-sm">
              {handoverModal.qrDataUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={handoverModal.qrDataUrl}
                  alt="Shop QR Code"
                  className="w-44 h-44 object-contain"
                />
              )}
            </div>

            <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-3.5 text-left text-xs space-y-1.5 mb-4">
              <div className="flex justify-between">
                <span className="text-stone-500">Shop ID:</span>
                <strong className="font-mono text-stone-900">{handoverModal.shopId}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Desktop Login ID:</span>
                <strong className="font-mono text-stone-900">{handoverModal.loginId || '—'}</strong>
              </div>
              {handoverModal.password && (
                <div className="flex justify-between">
                  <span className="text-stone-500">Password (save now):</span>
                  <strong className="font-mono text-orange-700">{handoverModal.password}</strong>
                </div>
              )}
              <div className="pt-1 border-t border-stone-200">
                <span className="text-stone-500 block mb-0.5">QR Redirect Endpoint:</span>
                <code className="text-[11px] font-mono text-stone-800 break-all">
                  {handoverModal.qrScanUrl}
                </code>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => copyHandoverText(handoverModal)}
                className="inline-flex items-center justify-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs py-2.5 rounded-xl"
              >
                {copiedId ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedId ? 'Copied!' : 'Copy Details'}</span>
              </button>

              {handoverModal.qrDataUrl && (
                <a
                  href={handoverModal.qrDataUrl}
                  download={`${handoverModal.shopId}_qr.png`}
                  className="inline-flex items-center justify-center gap-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs py-2.5 rounded-xl border border-stone-200"
                >
                  <Download className="w-4 h-4" />
                  <span>Download QR</span>
                </a>
              )}
            </div>

            <a
              href={handoverModal.qrScanUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Test Scanning This QR in New Tab</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* Edit Shop Details Modal */}
      {editingShop && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-2xl p-6 shadow-2xl relative my-8">
            <button
              onClick={() => setEditingShop(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-800"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-stone-900">Edit Shop Details</h3>
            <p className="text-xs text-stone-500 mt-0.5 mb-4">
              Shop ID: <strong className="font-mono text-stone-800">{editingShop.id}</strong> • Slug: <strong className="font-mono text-stone-800">{editingShop.slug}</strong>
            </p>

            <form onSubmit={handleSaveShopEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Shop Name *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Owner Name</label>
                <input
                  type="text"
                  value={editOwner}
                  onChange={(e) => setEditOwner(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Owner Phone</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Shop Location</label>
                <input
                  type="text"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">UPI ID (VPA)</label>
                <input
                  type="text"
                  value={editUpi}
                  onChange={(e) => setEditUpi(e.target.value)}
                  placeholder="name@ybl or name@okaxis"
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Payment Method / Plan</label>
                <select
                  value={editPaymentProvider}
                  onChange={(e) => setEditPaymentProvider(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="notification_listener">Soundbox / Notification Auto-Verify (Pro)</option>
                  <option value="direct_upi">Direct UPI QR + 12-Digit UTR Review</option>
                  <option value="cash">Cash Only at Counter (No Online UPI)</option>
                  <option value="phonepe_pg">PhonePe Payment Gateway v2</option>
                  <option value="paytm_business">Paytm for Business (MID)</option>
                  <option value="upi_gateway_remote">Self-Hosted UPI Gateway API</option>
                </select>
              </div>

              {editPaymentProvider === 'paytm_business' && (
                <div className="space-y-2.5 bg-[#FAF8F5] border border-stone-200 rounded-xl p-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Paytm Business Merchant ID (MID)
                    </label>
                    <input
                      type="text"
                      value={editPaytmMid}
                      onChange={(e) => setEditPaytmMid(e.target.value)}
                      placeholder="e.g. XyzAbc1234567890"
                      className="w-full bg-white border border-stone-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Paytm Merchant Key (for Signed PG Auto-Verify)
                    </label>
                    <input
                      type="password"
                      value={editPaytmKey}
                      onChange={(e) => setEditPaytmKey(e.target.value)}
                      placeholder="16-char Merchant Key from Paytm Dashboard"
                      className="w-full bg-white border border-stone-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Website Name</label>
                      <input
                        type="text"
                        value={editPaytmWebsite}
                        onChange={(e) => setEditPaytmWebsite(e.target.value)}
                        placeholder="DEFAULT"
                        className="w-full bg-white border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Environment</label>
                      <select
                        value={editPaytmEnv}
                        onChange={(e) => setEditPaytmEnv(e.target.value === 'sandbox' ? 'sandbox' : 'production')}
                        className="w-full bg-white border border-stone-300 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <option value="production">Production (Live)</option>
                        <option value="sandbox">Staging / Sandbox</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Uses signed Paytm Dynamic QR / Checkout API + v3 Order Status verification automatically.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">B&amp;W (₹)</label>
                  <input
                    type="number"
                    min="1"
                    value={editBwRate}
                    onChange={(e) => setEditBwRate(e.target.value)}
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">Color (₹)</label>
                  <input
                    type="number"
                    min="1"
                    value={editColorRate}
                    onChange={(e) => setEditColorRate(e.target.value)}
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">Duplex +₹</label>
                  <input
                    type="number"
                    min="0"
                    value={editDuplexExtra}
                    onChange={(e) => setEditDuplexExtra(e.target.value)}
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsOpen}
                    onChange={(e) => setEditIsOpen(e.target.checked)}
                    className="rounded"
                  />
                  <span>Counter Open (Accepting Customer Jobs)</span>
                </label>
              </div>

              <div className="sm:col-span-2 border-t border-stone-200 pt-3 mt-1 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Desktop Login ID *</label>
                  <input
                    type="text"
                    required
                    value={editLoginId}
                    onChange={(e) => setEditLoginId(e.target.value)}
                    className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    {editingShop.visiblePassword ? (
                      <span>
                        New Password (Current:{' '}
                        <code className="font-mono text-orange-700 bg-orange-50 px-1 rounded">
                          {editingShop.visiblePassword}
                        </code>
                        )
                      </span>
                    ) : (
                      'Set New Password (makes password viewable)'
                    )}
                  </label>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={showEditPass ? 'text' : 'password'}
                        value={editNewPassword}
                        onChange={(e) => setEditNewPassword(e.target.value)}
                        placeholder={editingShop.visiblePassword ? 'Leave blank to keep current' : 'Enter password to save'}
                        className="w-full bg-[#FAF8F5] border border-stone-300 rounded-xl px-3 py-2 pr-8 text-sm font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditPass((v) => !v)}
                        className="absolute right-2.5 top-2.5 text-stone-400 hover:text-stone-700"
                      >
                        {showEditPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {editError && (
                <div className="sm:col-span-2 text-xs text-red-600 font-semibold bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {editError}
                </div>
              )}

              <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setEditingShop(null)}
                  className="px-4 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-xs font-bold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
