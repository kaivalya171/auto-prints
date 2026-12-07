import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Shop, PrintJob, PrintAgentStatus, PrinterDevice, ConsumablesStatus, QrSession } from './types';
import { getSupabaseEnv } from './storage';

function resolveDataFile(): string {
  if (process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join('/tmp', 'autoprints', 'data', 'store.json');
  }
  return path.join(process.cwd(), 'data', 'store.json');
}

const DATA_FILE = resolveDataFile();

interface DatabaseSchema {
  shops: Record<string, Shop>;
  jobs: Record<string, PrintJob>;
  ticketSequence: number;
  agentStatus: Record<string, PrintAgentStatus>;
  processedWebhookEvents?: string[];
  qrSessions?: Record<string, QrSession>;
}

// In-memory event emitter for SSE streams
type JobEventListener = (job: PrintJob) => void;
type AgentEventListener = (status: PrintAgentStatus) => void;
type SuppliesEventListener = (payload: { slug: string; consumablesStatus: ConsumablesStatus; printers: PrinterDevice[] }) => void;

class EventBus {
  private jobListeners: JobEventListener[] = [];
  private agentListeners: AgentEventListener[] = [];
  private suppliesListeners: SuppliesEventListener[] = [];

  subscribeJob(listener: JobEventListener) {
    this.jobListeners.push(listener);
    return () => {
      this.jobListeners = this.jobListeners.filter((l) => l !== listener);
    };
  }

  subscribeAgent(listener: AgentEventListener) {
    this.agentListeners.push(listener);
    return () => {
      this.agentListeners = this.agentListeners.filter((l) => l !== listener);
    };
  }

  subscribeSupplies(listener: SuppliesEventListener) {
    this.suppliesListeners.push(listener);
    return () => {
      this.suppliesListeners = this.suppliesListeners.filter((l) => l !== listener);
    };
  }

  broadcastJob(job: PrintJob) {
    for (const listener of this.jobListeners) {
      try {
        listener(job);
      } catch (err) {
        console.error('Error in job listener:', err);
      }
    }
  }

  broadcastAgent(status: PrintAgentStatus) {
    for (const listener of this.agentListeners) {
      try {
        listener(status);
      } catch (err) {
        console.error('Error in agent listener:', err);
      }
    }
  }

  broadcastSupplies(payload: { slug: string; consumablesStatus: ConsumablesStatus; printers: PrinterDevice[] }) {
    for (const listener of this.suppliesListeners) {
      try {
        listener(payload);
      } catch (err) {
        console.error('Error in supplies listener:', err);
      }
    }
  }
}

export const eventBus = new EventBus();

// ====================================================================
// LOCAL JSON FALLBACK (Development / Automated Local Test Suites)
// ====================================================================

function getDefaultDatabase(): DatabaseSchema {
  return {
    shops: {},
    jobs: {},
    ticketSequence: 0,
    agentStatus: {},
    processedWebhookEvents: [],
    qrSessions: {},
  };
}

function loadDatabase(): DatabaseSchema {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      return {
        shops: parsed.shops || {},
        jobs: parsed.jobs || {},
        ticketSequence: parsed.ticketSequence || 0,
        agentStatus: parsed.agentStatus || {},
        processedWebhookEvents: parsed.processedWebhookEvents || [],
        qrSessions: parsed.qrSessions || {},
      };
    }
  } catch (err) {
    console.error('Failed to read data file, initializing default:', err);
  }

  const defaultDb = getDefaultDatabase();
  saveDatabase(defaultDb);
  return defaultDb;
}

function saveDatabase(db: DatabaseSchema) {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save data file:', err);
  }
}

// ====================================================================
// SUPABASE POSTREST ADAPTER (Zero-dependency REST client for Vercel)
// ====================================================================

async function supaRest<T = unknown>(
  restPath: string,
  options: { method?: string; body?: unknown; prefer?: string } = {}
): Promise<T> {
  const supa = getSupabaseEnv();
  if (!supa.enabled) throw new Error('Supabase is not configured');

  const headers: Record<string, string> = {
    apikey: supa.serviceKey,
    Authorization: `Bearer ${supa.serviceKey}`,
    'Content-Type': 'application/json',
  };
  if (options.prefer) headers['Prefer'] = options.prefer;

  const res = await fetch(`${supa.url}/rest/v1/${restPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase REST ${options.method || 'GET'} ${restPath} failed (${res.status}): ${txt}`);
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

type DbRow = Record<string, unknown>;

function rowToShop(row: DbRow): Shop {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    ownerName: String(row.owner_name ?? ''),
    phone: String(row.phone ?? ''),
    location: String(row.location ?? ''),
    pricing: (row.pricing as Shop['pricing']) || { bwPerPage: 2, colorPerPage: 10, duplexExtra: 0 },
    upiId: String(row.upi_id ?? ''),
    upiGateway: (row.upi_gateway as Shop['upiGateway']) || { provider: 'direct_upi' },
    isOpen: row.is_open !== false,
    noticeMessage: String(row.notice_message ?? ''),
    autoPrintEnabled: row.auto_print_enabled !== false,
    printerName: String(row.printer_name ?? 'Default Printer'),
    printers: (row.printers as PrinterDevice[]) || [],
    activePrinterId: String(row.active_printer_id ?? ''),
    bulkDiscountThreshold: Number(row.bulk_discount_threshold ?? 0),
    bulkDiscountPercent: Number(row.bulk_discount_percent ?? 0),
    loginId: row.login_id ? String(row.login_id) : undefined,
    passwordHash: row.password_hash ? String(row.password_hash) : undefined,
    qrCodeId: row.qr_code_id ? String(row.qr_code_id) : undefined,
    subscriptionStatus: (row.subscription_status as Shop['subscriptionStatus']) || 'active',
    planTier: (row.plan_tier as Shop['planTier']) || 'basic',
    soundboxEnabled: Boolean(row.soundbox_enabled),
    boundDeviceId: row.bound_device_id ? String(row.bound_device_id) : null,
    boundDeviceName: row.bound_device_name ? String(row.bound_device_name) : null,
    deviceTokenHash: row.device_token_hash ? String(row.device_token_hash) : null,
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function shopUpdatesToRow(updates: Partial<Shop>): DbRow {
  const row: DbRow = {};
  if (updates.slug !== undefined) row.slug = updates.slug;
  if (updates.name !== undefined) row.name = updates.name;
  if (updates.ownerName !== undefined) row.owner_name = updates.ownerName;
  if (updates.phone !== undefined) row.phone = updates.phone;
  if (updates.location !== undefined) row.location = updates.location;
  if (updates.pricing !== undefined) row.pricing = updates.pricing;
  if (updates.upiId !== undefined) row.upi_id = updates.upiId;
  if (updates.upiGateway !== undefined) row.upi_gateway = updates.upiGateway;
  if (updates.isOpen !== undefined) row.is_open = updates.isOpen;
  if (updates.noticeMessage !== undefined) row.notice_message = updates.noticeMessage;
  if (updates.autoPrintEnabled !== undefined) row.auto_print_enabled = updates.autoPrintEnabled;
  if (updates.printerName !== undefined) row.printer_name = updates.printerName;
  if (updates.printers !== undefined) row.printers = updates.printers;
  if (updates.activePrinterId !== undefined) row.active_printer_id = updates.activePrinterId;
  if (updates.bulkDiscountThreshold !== undefined) row.bulk_discount_threshold = updates.bulkDiscountThreshold;
  if (updates.bulkDiscountPercent !== undefined) row.bulk_discount_percent = updates.bulkDiscountPercent;
  if (updates.loginId !== undefined) row.login_id = updates.loginId || null;
  if (updates.passwordHash !== undefined) row.password_hash = updates.passwordHash || null;
  if (updates.qrCodeId !== undefined) row.qr_code_id = updates.qrCodeId || null;
  if (updates.subscriptionStatus !== undefined) row.subscription_status = updates.subscriptionStatus;
  if (updates.planTier !== undefined) row.plan_tier = updates.planTier;
  if (updates.soundboxEnabled !== undefined) row.soundbox_enabled = updates.soundboxEnabled;
  if (updates.boundDeviceId !== undefined) row.bound_device_id = updates.boundDeviceId;
  if (updates.boundDeviceName !== undefined) row.bound_device_name = updates.boundDeviceName;
  if (updates.deviceTokenHash !== undefined) row.device_token_hash = updates.deviceTokenHash;
  if (updates.lastLoginAt !== undefined) row.last_login_at = updates.lastLoginAt;
  return row;
}

function rowToJob(row: DbRow): PrintJob {
  return {
    id: String(row.id),
    ticketNumber: String(row.ticket_number),
    shopId: String(row.shop_id),
    fileName: String(row.file_name),
    fileUrl: String(row.file_url),
    fileSize: Number(row.file_size ?? 0),
    pageCount: Number(row.page_count ?? 1),
    copies: Number(row.copies ?? 1),
    colorMode: (row.color_mode as PrintJob['colorMode']) || 'bw',
    sides: (row.sides as PrintJob['sides']) || 'double',
    pageRange: String(row.page_range ?? 'all'),
    paperSize: (row.paper_size as PrintJob['paperSize']) || 'A4',
    totalPrice: Number(row.total_price ?? 0),
    discountAmount: row.discount_amount !== null && row.discount_amount !== undefined ? Number(row.discount_amount) : undefined,
    status: (row.status as PrintJob['status']) || 'uploaded',
    paymentId: row.payment_id ? String(row.payment_id) : undefined,
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    gatewayOrderNo: row.gateway_order_no ? String(row.gateway_order_no) : undefined,
    gatewayProvider: row.gateway_provider ? (String(row.gateway_provider) as PrintJob['gatewayProvider']) : undefined,
    utr: row.utr ? String(row.utr) : undefined,
    utrAttempts: row.utr_attempts !== null && row.utr_attempts !== undefined ? Number(row.utr_attempts) : undefined,
    utrSubmittedAt: row.utr_submitted_at ? String(row.utr_submitted_at) : undefined,
    paymentExpiresAt: row.payment_expires_at ? String(row.payment_expires_at) : undefined,
    lastGatewayCheckedAt: row.last_gateway_checked_at ? String(row.last_gateway_checked_at) : undefined,
    assignedPrinterName: row.assigned_printer_name ? String(row.assigned_printer_name) : undefined,
    progressPercent: row.progress_percent !== null && row.progress_percent !== undefined ? Number(row.progress_percent) : undefined,
    errorMessage: row.error_message ? String(row.error_message) : undefined,
    customerPhone: row.customer_phone ? String(row.customer_phone) : undefined,
    checkpointPage: row.checkpoint_page !== null && row.checkpoint_page !== undefined ? Number(row.checkpoint_page) : undefined,
    reroutedToPrinter: row.rerouted_to_printer ? String(row.rerouted_to_printer) : undefined,
    refundReason: row.refund_reason ? String(row.refund_reason) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    printedAt: row.printed_at ? String(row.printed_at) : undefined,
    purgedAt: row.purged_at ? String(row.purged_at) : undefined,
  };
}

function jobUpdatesToRow(updates: Partial<PrintJob>): DbRow {
  const row: DbRow = {};
  if (updates.status !== undefined) row.status = updates.status;
  if (updates.totalPrice !== undefined) row.total_price = updates.totalPrice;
  if (updates.discountAmount !== undefined) row.discount_amount = updates.discountAmount;
  if (updates.paymentId !== undefined) row.payment_id = updates.paymentId || null;
  if (updates.paymentMethod !== undefined) row.payment_method = updates.paymentMethod || null;
  if (updates.gatewayOrderNo !== undefined) row.gateway_order_no = updates.gatewayOrderNo || null;
  if (updates.gatewayProvider !== undefined) row.gateway_provider = updates.gatewayProvider || null;
  if (updates.utr !== undefined) row.utr = updates.utr || null;
  if (updates.utrAttempts !== undefined) row.utr_attempts = updates.utrAttempts;
  if (updates.utrSubmittedAt !== undefined) row.utr_submitted_at = updates.utrSubmittedAt || null;
  if (updates.paymentExpiresAt !== undefined) row.payment_expires_at = updates.paymentExpiresAt || null;
  if (updates.lastGatewayCheckedAt !== undefined) row.last_gateway_checked_at = updates.lastGatewayCheckedAt || null;
  if (updates.assignedPrinterName !== undefined) row.assigned_printer_name = updates.assignedPrinterName || null;
  if (updates.progressPercent !== undefined) row.progress_percent = updates.progressPercent;
  if ('errorMessage' in updates) row.error_message = updates.errorMessage ?? null;
  if (updates.checkpointPage !== undefined) row.checkpoint_page = updates.checkpointPage;
  if (updates.reroutedToPrinter !== undefined) row.rerouted_to_printer = updates.reroutedToPrinter || null;
  if (updates.refundReason !== undefined) row.refund_reason = updates.refundReason || null;
  if (updates.printedAt !== undefined) row.printed_at = updates.printedAt || null;
  if (updates.purgedAt !== undefined) row.purged_at = updates.purgedAt || null;
  return row;
}

function rowToQrSession(row: DbRow): QrSession {
  return {
    token: String(row.token),
    shopId: String(row.shop_id),
    qrCodeId: String(row.qr_code_id),
    boundCookieHash: row.bound_cookie_hash ? String(row.bound_cookie_hash) : null,
    createdAt: String(row.created_at),
    expiresAt: String(row.expires_at),
  };
}

function rowToAgent(row: DbRow): PrintAgentStatus {
  return {
    online: Boolean(row.online),
    lastPing: String(row.last_ping),
    printerName: String(row.printer_name ?? 'Default Printer'),
    paperTrayPercent: Number(row.paper_tray_percent ?? 100),
    tonerPercent: Number(row.toner_percent ?? 100),
    colorInkPercent: row.color_ink_percent !== null && row.color_ink_percent !== undefined ? Number(row.color_ink_percent) : undefined,
    spoolSpeedPpm: Number(row.spool_speed_ppm ?? 25),
    hardwareStatus: row.hardware_status ? String(row.hardware_status) : undefined,
  };
}

function computeConsumablesStatus(shop: Shop | null): ConsumablesStatus {
  if (!shop || !shop.printers || shop.printers.length === 0) {
    return {
      hasBwToner: true,
      hasColorInk: true,
      isPausedForRefill: false,
      activeBwPrinter: 'Default Printer',
      activeColorPrinter: 'Default Color Printer',
    };
  }

  const onlinePrinters = shop.printers.filter((p) => p.isOnline !== false);
  const bwPrinters = onlinePrinters.filter((p) => p.type === 'laser_bw' || p.type === 'heavy_duplex');
  const colorPrinters = onlinePrinters.filter((p) => p.type === 'inkjet_color');

  const availableBwPrinter = bwPrinters.find((p) => p.tonerPercent > 0);
  const hasBwToner = !!availableBwPrinter;

  const availableColorPrinter = colorPrinters.find(
    (p) => (p.colorInkPercent !== undefined ? p.colorInkPercent > 0 : p.tonerPercent > 0)
  );
  const hasColorInk = !!availableColorPrinter;

  const primaryBw = shop.printers.find((p) => p.id === shop.activePrinterId) || bwPrinters[0];
  const isPrimaryBwEmpty = primaryBw ? primaryBw.tonerPercent <= 0 : false;
  const isPausedForRefill = !hasBwToner;

  let warningMessage: string | undefined;
  if (isPausedForRefill) {
    warningMessage = 'All printers out of toner. Shop is refilling cartridge.';
  } else if (isPrimaryBwEmpty && availableBwPrinter) {
    warningMessage = `Primary ${primaryBw.name} out of toner. Auto-routed to backup ${availableBwPrinter.name}.`;
  } else if (!hasColorInk) {
    warningMessage = 'Color ink depleted for refill. Only Black & White laser printing available.';
  }

  return {
    hasBwToner,
    hasColorInk,
    isPausedForRefill,
    activeBwPrinter: availableBwPrinter ? availableBwPrinter.name : primaryBw ? primaryBw.name : 'None',
    activeColorPrinter: availableColorPrinter ? availableColorPrinter.name : 'None',
    warningMessage,
  };
}

function resolvePrinterForJob(shop: Shop | null, colorMode: 'bw' | 'color', fallback?: string) {
  let assignedPrinterName = fallback;
  let reroutedToPrinter: string | undefined;

  if (shop?.printers && shop.printers.length > 0) {
    if (colorMode === 'color') {
      const colorPrn = shop.printers.find(
        (p) => p.type === 'inkjet_color' && p.isOnline !== false && (p.colorInkPercent === undefined || p.colorInkPercent > 0)
      );
      if (colorPrn) {
        assignedPrinterName = colorPrn.name;
      } else {
        const fallbackBw = shop.printers.find((p) => p.isOnline !== false && p.tonerPercent > 0);
        assignedPrinterName = fallbackBw ? fallbackBw.name : shop.printers[0].name;
        reroutedToPrinter = assignedPrinterName;
      }
    } else {
      const primary = shop.printers.find((p) => p.id === shop.activePrinterId);
      if (primary && primary.isOnline !== false && primary.tonerPercent > 0) {
        assignedPrinterName = primary.name;
      } else {
        const backupBw = shop.printers.find(
          (p) => (p.type === 'laser_bw' || p.type === 'heavy_duplex') && p.id !== shop.activePrinterId && p.isOnline !== false && p.tonerPercent > 0
        );
        if (backupBw) {
          assignedPrinterName = backupBw.name;
          reroutedToPrinter = backupBw.name;
        } else {
          assignedPrinterName = primary ? primary.name : shop.printers[0].name;
        }
      }
    }
  } else {
    assignedPrinterName = shop?.printerName || 'Default Printer';
  }

  return { assignedPrinterName, reroutedToPrinter };
}

// ====================================================================
// UNIFIED ASYNC DATABASE API (Supabase on Vercel, JSON Locally)
// ====================================================================

export const db = {
  async listShops(): Promise<Shop[]> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>('shops?select=*&order=created_at.desc');
      return rows.map(rowToShop);
    }
    const data = loadDatabase();
    return Object.values(data.shops);
  },

  async getShopBySlug(slug: string): Promise<Shop | null> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`shops?slug=eq.${encodeURIComponent(slug)}&limit=1`);
      return rows[0] ? rowToShop(rows[0]) : null;
    }
    const data = loadDatabase();
    return data.shops[slug] || null;
  },

  async getShopById(id: string): Promise<Shop | null> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`shops?id=eq.${encodeURIComponent(id)}&limit=1`);
      return rows[0] ? rowToShop(rows[0]) : null;
    }
    const data = loadDatabase();
    return Object.values(data.shops).find((s) => s.id === id) || null;
  },

  async getShopByQrCodeId(qrCodeId: string): Promise<Shop | null> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`shops?qr_code_id=eq.${encodeURIComponent(qrCodeId)}&limit=1`);
      return rows[0] ? rowToShop(rows[0]) : null;
    }
    const data = loadDatabase();
    return Object.values(data.shops).find((s) => s.qrCodeId === qrCodeId) || null;
  },

  async getShopByLoginId(loginId: string): Promise<Shop | null> {
    const clean = loginId.trim();
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`shops?login_id=ilike.${encodeURIComponent(clean)}&limit=1`);
      return rows[0] ? rowToShop(rows[0]) : null;
    }
    const data = loadDatabase();
    const target = clean.toLowerCase();
    return Object.values(data.shops).find((s) => (s.loginId || '').toLowerCase() === target) || null;
  },

  async getShopByDeviceTokenHash(tokenHash: string): Promise<Shop | null> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`shops?device_token_hash=eq.${encodeURIComponent(tokenHash)}&limit=1`);
      return rows[0] ? rowToShop(rows[0]) : null;
    }
    const data = loadDatabase();
    return Object.values(data.shops).find((s) => s.deviceTokenHash === tokenHash) || null;
  },

  async updateShop(slug: string, updates: Partial<Shop>): Promise<Shop | null> {
    if (getSupabaseEnv().enabled) {
      const payload = shopUpdatesToRow(updates);
      const rows = await supaRest<DbRow[]>(`shops?slug=eq.${encodeURIComponent(slug)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: payload,
      });
      return rows[0] ? rowToShop(rows[0]) : null;
    }
    const data = loadDatabase();
    if (!data.shops[slug]) return null;
    data.shops[slug] = { ...data.shops[slug], ...updates };
    saveDatabase(data);
    return data.shops[slug];
  },

  async upsertShop(shopData: Partial<Shop> & { slug: string; oldSlug?: string }): Promise<Shop> {
    const targetSlug = shopData.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-');

    if (getSupabaseEnv().enabled) {
      const existing =
        (await this.getShopBySlug(targetSlug)) ||
        (shopData.oldSlug ? await this.getShopBySlug(shopData.oldSlug) : null);

      if (existing) {
        const mergedUpdates: Partial<Shop> = {
          ...shopData,
          slug: targetSlug,
          pricing: { ...existing.pricing, ...(shopData.pricing || {}) },
        };
        const rows = await supaRest<DbRow[]>(`shops?id=eq.${encodeURIComponent(existing.id)}`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: shopUpdatesToRow(mergedUpdates),
        });
        return rows[0] ? rowToShop(rows[0]) : { ...existing, ...mergedUpdates };
      }

      const id = `shop_${Date.now()}`;
      const newShopRow: DbRow = {
        id,
        slug: targetSlug,
        name: shopData.name || 'Print Counter',
        owner_name: shopData.ownerName || 'Shopkeeper',
        phone: shopData.phone || '',
        location: shopData.location || '',
        pricing: shopData.pricing || { bwPerPage: 2, colorPerPage: 10, duplexExtra: 0 },
        upi_id: shopData.upiId || '',
        upi_gateway: shopData.upiGateway || { provider: 'direct_upi' },
        is_open: shopData.isOpen ?? true,
        notice_message: shopData.noticeMessage || '',
        auto_print_enabled: shopData.autoPrintEnabled ?? true,
        printer_name: shopData.printerName || 'Default Printer',
        printers: shopData.printers || [
          {
            id: `prn_${targetSlug}_bw`,
            name: shopData.printerName || 'Default Printer',
            model: shopData.printerName || 'Default Printer',
            type: 'laser_bw',
            isOnline: true,
            paperTrayPercent: 100,
            tonerPercent: 100,
            speedPpm: 25,
          },
        ],
        active_printer_id: shopData.activePrinterId || `prn_${targetSlug}_bw`,
        bulk_discount_threshold: shopData.bulkDiscountThreshold ?? 0,
        bulk_discount_percent: shopData.bulkDiscountPercent ?? 0,
        login_id: shopData.loginId || null,
        password_hash: shopData.passwordHash || null,
        qr_code_id: shopData.qrCodeId || `qr_${crypto.randomBytes(8).toString('hex')}`,
        subscription_status: shopData.subscriptionStatus || 'active',
        plan_tier: shopData.planTier || 'basic',
        soundbox_enabled: shopData.soundboxEnabled ?? (shopData.upiGateway?.provider === 'notification_listener'),
        bound_device_id: shopData.boundDeviceId ?? null,
        bound_device_name: shopData.boundDeviceName ?? null,
        device_token_hash: shopData.deviceTokenHash ?? null,
        created_at: new Date().toISOString(),
      };
      const rows = await supaRest<DbRow[]>('shops', {
        method: 'POST',
        prefer: 'return=representation',
        body: newShopRow,
      });
      return rowToShop(rows[0]);
    }

    const data = loadDatabase();
    const existingByOld = shopData.oldSlug ? data.shops[shopData.oldSlug] : undefined;
    const existing = data.shops[targetSlug] || existingByOld;

    if (existing) {
      const updated: Shop = {
        ...existing,
        ...shopData,
        slug: targetSlug,
        pricing: { ...existing.pricing, ...(shopData.pricing || {}) },
      };
      if (shopData.oldSlug && shopData.oldSlug !== targetSlug && data.shops[shopData.oldSlug]) {
        delete data.shops[shopData.oldSlug];
      }
      data.shops[targetSlug] = updated;
      saveDatabase(data);
      return updated;
    }

    const id = `shop_${Date.now()}`;
    const newShop: Shop = {
      id,
      slug: targetSlug,
      name: shopData.name || 'Print Counter',
      ownerName: shopData.ownerName || 'Shopkeeper',
      phone: shopData.phone || '',
      location: shopData.location || '',
      pricing: shopData.pricing || { bwPerPage: 2, colorPerPage: 10, duplexExtra: 0 },
      upiId: shopData.upiId || '',
      upiGateway: shopData.upiGateway || { provider: 'direct_upi' },
      isOpen: shopData.isOpen ?? true,
      noticeMessage: shopData.noticeMessage || '',
      autoPrintEnabled: shopData.autoPrintEnabled ?? true,
      printerName: shopData.printerName || 'Default Printer',
      printers: shopData.printers || [
        {
          id: `prn_${targetSlug}_bw`,
          name: shopData.printerName || 'Default Printer',
          model: shopData.printerName || 'Default Printer',
          type: 'laser_bw',
          isOnline: true,
          paperTrayPercent: 100,
          tonerPercent: 100,
          speedPpm: 25,
        },
      ],
      activePrinterId: shopData.activePrinterId || `prn_${targetSlug}_bw`,
      bulkDiscountThreshold: shopData.bulkDiscountThreshold ?? 0,
      bulkDiscountPercent: shopData.bulkDiscountPercent ?? 0,
      qrCodeId: shopData.qrCodeId || `qr_${crypto.randomBytes(8).toString('hex')}`,
      subscriptionStatus: shopData.subscriptionStatus || 'active',
      planTier: shopData.planTier || 'basic',
      soundboxEnabled: shopData.soundboxEnabled ?? (shopData.upiGateway?.provider === 'notification_listener'),
      loginId: shopData.loginId,
      passwordHash: shopData.passwordHash,
      boundDeviceId: shopData.boundDeviceId ?? null,
      boundDeviceName: shopData.boundDeviceName ?? null,
      deviceTokenHash: shopData.deviceTokenHash ?? null,
      createdAt: new Date().toISOString(),
    };
    data.shops[targetSlug] = newShop;
    saveDatabase(data);
    return newShop;
  },

  async deleteShop(slug: string): Promise<boolean> {
    if (getSupabaseEnv().enabled) {
      const existing = await this.getShopBySlug(slug);
      if (!existing) return false;
      await supaRest(`shops?slug=eq.${encodeURIComponent(slug)}`, { method: 'DELETE' });
      return true;
    }
    const data = loadDatabase();
    if (!data.shops[slug]) return false;
    delete data.shops[slug];
    saveDatabase(data);
    return true;
  },

  async createQrSession(shopId: string, qrCodeId: string, ttlMinutes: number = 25): Promise<QrSession> {
    const now = Date.now();
    const token = `qrt_${crypto.randomBytes(20).toString('hex')}`;
    const session: QrSession = {
      token,
      shopId,
      qrCodeId,
      boundCookieHash: null,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlMinutes * 60 * 1000).toISOString(),
    };

    if (getSupabaseEnv().enabled) {
      // Opportunistically delete expired rows
      await supaRest(`qr_sessions?expires_at=lte.${encodeURIComponent(new Date(now).toISOString())}`, {
        method: 'DELETE',
      }).catch(() => {});
      await supaRest('qr_sessions', {
        method: 'POST',
        body: {
          token: session.token,
          shop_id: session.shopId,
          qr_code_id: session.qrCodeId,
          bound_cookie_hash: null,
          created_at: session.createdAt,
          expires_at: session.expiresAt,
        },
      });
      return session;
    }

    const data = loadDatabase();
    const sessions = data.qrSessions || {};
    for (const [key, sess] of Object.entries(sessions)) {
      if (new Date(sess.expiresAt).getTime() <= now) {
        delete sessions[key];
      }
    }
    sessions[token] = session;
    data.qrSessions = sessions;
    saveDatabase(data);
    return session;
  },

  async getQrSession(token: string): Promise<QrSession | null> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`qr_sessions?token=eq.${encodeURIComponent(token)}&limit=1`);
      if (!rows[0]) return null;
      const sess = rowToQrSession(rows[0]);
      if (new Date(sess.expiresAt).getTime() <= Date.now()) return null;
      return sess;
    }
    const data = loadDatabase();
    const session = data.qrSessions?.[token];
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() <= Date.now()) return null;
    return session;
  },

  async bindQrSessionCookie(
    token: string,
    shopId: string,
    cookieHash: string | null,
    newCookieHash: string
  ): Promise<{ ok: boolean; reason?: string; session?: QrSession; assignedNewCookie?: boolean }> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`qr_sessions?token=eq.${encodeURIComponent(token)}&limit=1`);
      if (!rows[0]) {
        return { ok: false, reason: 'Invalid or expired QR session token.' };
      }
      const session = rowToQrSession(rows[0]);
      if (session.shopId !== shopId) {
        return { ok: false, reason: 'QR token does not match this shop.' };
      }
      if (new Date(session.expiresAt).getTime() <= Date.now()) {
        await supaRest(`qr_sessions?token=eq.${encodeURIComponent(token)}`, { method: 'DELETE' }).catch(() => {});
        return { ok: false, reason: 'QR session has expired. Please scan the counter QR again.' };
      }

      if (!session.boundCookieHash) {
        // Atomic conditional update ensures only one browser can claim this token
        const claimed = await supaRest<DbRow[]>(
          `qr_sessions?token=eq.${encodeURIComponent(token)}&bound_cookie_hash=is.null`,
          {
            method: 'PATCH',
            prefer: 'return=representation',
            body: { bound_cookie_hash: newCookieHash },
          }
        );
        if (claimed[0]) {
          return { ok: true, session: rowToQrSession(claimed[0]), assignedNewCookie: true };
        }
        return { ok: false, reason: 'This QR session was already claimed on another device.' };
      }

      if (cookieHash && session.boundCookieHash === cookieHash) {
        return { ok: true, session, assignedNewCookie: false };
      }

      return {
        ok: false,
        reason: 'This QR session belongs to another device. Please scan the counter QR code with your own phone.',
      };
    }

    const data = loadDatabase();
    const sessions = data.qrSessions || {};
    const session = sessions[token];
    if (!session) return { ok: false, reason: 'Invalid or expired QR session token.' };
    if (session.shopId !== shopId) return { ok: false, reason: 'QR token does not match this shop.' };
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      delete sessions[token];
      data.qrSessions = sessions;
      saveDatabase(data);
      return { ok: false, reason: 'QR session has expired. Please scan the counter QR again.' };
    }

    if (!session.boundCookieHash) {
      session.boundCookieHash = newCookieHash;
      sessions[token] = session;
      data.qrSessions = sessions;
      saveDatabase(data);
      return { ok: true, session, assignedNewCookie: true };
    }

    if (cookieHash && session.boundCookieHash === cookieHash) {
      return { ok: true, session, assignedNewCookie: false };
    }

    return {
      ok: false,
      reason: 'This QR session belongs to another device. Please scan the counter QR code with your own phone.',
    };
  },

  async revokeQrSessionsForShop(shopId: string): Promise<number> {
    if (getSupabaseEnv().enabled) {
      const deleted = await supaRest<DbRow[]>(`qr_sessions?shop_id=eq.${encodeURIComponent(shopId)}`, {
        method: 'DELETE',
        prefer: 'return=representation',
      });
      return Array.isArray(deleted) ? deleted.length : 0;
    }
    const data = loadDatabase();
    const sessions = data.qrSessions || {};
    let removed = 0;
    for (const [token, sess] of Object.entries(sessions)) {
      if (sess.shopId === shopId) {
        delete sessions[token];
        removed++;
      }
    }
    if (removed > 0) {
      data.qrSessions = sessions;
      saveDatabase(data);
    }
    return removed;
  },

  async clearCompletedJobs(shopId: string): Promise<number> {
    if (getSupabaseEnv().enabled) {
      const deleted = await supaRest<DbRow[]>(
        `print_jobs?shop_id=eq.${encodeURIComponent(shopId)}&status=in.(completed,refunded)`,
        { method: 'DELETE', prefer: 'return=representation' }
      );
      return Array.isArray(deleted) ? deleted.length : 0;
    }
    const data = loadDatabase();
    let count = 0;
    for (const [id, job] of Object.entries(data.jobs)) {
      if (job.shopId === shopId && (job.status === 'completed' || job.status === 'refunded')) {
        delete data.jobs[id];
        count++;
      }
    }
    if (count > 0) saveDatabase(data);
    return count;
  },

  async createJob(jobData: Omit<PrintJob, 'id' | 'ticketNumber' | 'createdAt'>): Promise<PrintJob> {
    const id = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    if (getSupabaseEnv().enabled) {
      const seq = await supaRest<number>('rpc/next_ticket_sequence', { method: 'POST', body: {} });
      const ticketNumber = `#${String(seq || Date.now() % 1000).padStart(3, '0')}`;
      const shop = await this.getShopById(jobData.shopId);
      const { assignedPrinterName, reroutedToPrinter } = resolvePrinterForJob(
        shop,
        jobData.colorMode,
        jobData.assignedPrinterName
      );

      const rowPayload: DbRow = {
        id,
        ticket_number: ticketNumber,
        shop_id: jobData.shopId,
        file_name: jobData.fileName,
        file_url: jobData.fileUrl,
        file_size: jobData.fileSize || 0,
        page_count: jobData.pageCount,
        copies: jobData.copies,
        color_mode: jobData.colorMode,
        sides: jobData.sides,
        page_range: jobData.pageRange,
        paper_size: jobData.paperSize,
        total_price: jobData.totalPrice,
        discount_amount: jobData.discountAmount ?? 0,
        status: jobData.status,
        assigned_printer_name: assignedPrinterName || null,
        rerouted_to_printer: reroutedToPrinter || null,
        customer_phone: jobData.customerPhone || null,
        created_at: nowIso,
      };

      const rows = await supaRest<DbRow[]>('print_jobs', {
        method: 'POST',
        prefer: 'return=representation',
        body: rowPayload,
      });
      const created = rowToJob(rows[0]);
      eventBus.broadcastJob(created);
      return created;
    }

    const data = loadDatabase();
    data.ticketSequence += 1;
    const ticketNumber = `#${String(data.ticketSequence).padStart(3, '0')}`;
    const shop = Object.values(data.shops).find((s) => s.id === jobData.shopId) || null;
    const { assignedPrinterName, reroutedToPrinter } = resolvePrinterForJob(
      shop,
      jobData.colorMode,
      jobData.assignedPrinterName
    );

    const newJob: PrintJob = {
      ...jobData,
      id,
      ticketNumber,
      assignedPrinterName,
      reroutedToPrinter,
      createdAt: nowIso,
    };

    data.jobs[id] = newJob;
    saveDatabase(data);
    eventBus.broadcastJob(newJob);
    return newJob;
  },

  async getJob(id: string): Promise<PrintJob | null> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`print_jobs?id=eq.${encodeURIComponent(id)}&limit=1`);
      return rows[0] ? rowToJob(rows[0]) : null;
    }
    const data = loadDatabase();
    return data.jobs[id] || null;
  },

  async getJobByGatewayOrderNo(orderNo: string): Promise<PrintJob | null> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`print_jobs?gateway_order_no=eq.${encodeURIComponent(orderNo)}&limit=1`);
      return rows[0] ? rowToJob(rows[0]) : null;
    }
    const data = loadDatabase();
    return Object.values(data.jobs).find((j) => j.gatewayOrderNo === orderNo) || null;
  },

  async hasWebhookEvent(eventId: string): Promise<boolean> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`processed_webhook_events?event_id=eq.${encodeURIComponent(eventId)}&limit=1`);
      return rows.length > 0;
    }
    const data = loadDatabase();
    return (data.processedWebhookEvents || []).includes(eventId);
  },

  async recordWebhookEvent(eventId: string): Promise<void> {
    if (getSupabaseEnv().enabled) {
      await supaRest('processed_webhook_events', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates',
        body: { event_id: eventId },
      }).catch(() => {});
      return;
    }
    const data = loadDatabase();
    const events = data.processedWebhookEvents || [];
    if (!events.includes(eventId)) {
      events.push(eventId);
      data.processedWebhookEvents = events.slice(-5000);
      saveDatabase(data);
    }
  },

  async listJobs(shopId?: string): Promise<PrintJob[]> {
    if (getSupabaseEnv().enabled) {
      const filter = shopId ? `shop_id=eq.${encodeURIComponent(shopId)}&` : '';
      const rows = await supaRest<DbRow[]>(`print_jobs?${filter}select=*&order=created_at.desc`);
      return rows.map(rowToJob);
    }
    const data = loadDatabase();
    const all = Object.values(data.jobs);
    const filtered = shopId ? all.filter((j) => j.shopId === shopId) : all;
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async updateJob(id: string, updates: Partial<PrintJob>): Promise<PrintJob | null> {
    if (getSupabaseEnv().enabled) {
      const payload = jobUpdatesToRow(updates);
      const rows = await supaRest<DbRow[]>(`print_jobs?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: payload,
      });
      if (!rows[0]) return null;
      const updated = rowToJob(rows[0]);
      eventBus.broadcastJob(updated);
      return updated;
    }
    const data = loadDatabase();
    if (!data.jobs[id]) return null;
    data.jobs[id] = { ...data.jobs[id], ...updates };
    saveDatabase(data);
    eventBus.broadcastJob(data.jobs[id]);
    return data.jobs[id];
  },

  async deleteJob(id: string): Promise<boolean> {
    if (getSupabaseEnv().enabled) {
      const deleted = await supaRest<DbRow[]>(`print_jobs?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        prefer: 'return=representation',
      });
      return Array.isArray(deleted) && deleted.length > 0;
    }
    const data = loadDatabase();
    if (!data.jobs[id]) return false;
    delete data.jobs[id];
    saveDatabase(data);
    return true;
  },

  async getAgentStatus(shopId: string): Promise<PrintAgentStatus> {
    if (getSupabaseEnv().enabled) {
      const rows = await supaRest<DbRow[]>(`agent_status?shop_id=eq.${encodeURIComponent(shopId)}&limit=1`);
      if (rows[0]) return rowToAgent(rows[0]);
    } else {
      const data = loadDatabase();
      if (data.agentStatus[shopId]) return data.agentStatus[shopId];
    }

    return {
      online: false,
      lastPing: new Date(0).toISOString(),
      printerName: 'Default Printer',
      paperTrayPercent: 100,
      tonerPercent: 100,
      spoolSpeedPpm: 25,
    };
  },

  async isAgentOnline(shopId: string): Promise<boolean> {
    const status = await this.getAgentStatus(shopId);
    if (!status || !status.lastPing) return false;
    const diffMs = Date.now() - new Date(status.lastPing).getTime();
    return diffMs < 45000;
  },

  async updateAgentStatus(shopId: string, status: Partial<PrintAgentStatus>): Promise<PrintAgentStatus> {
    const current = await this.getAgentStatus(shopId);
    const merged: PrintAgentStatus = {
      ...current,
      ...status,
      lastPing: new Date().toISOString(),
    };

    if (getSupabaseEnv().enabled) {
      await supaRest('agent_status', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: {
          shop_id: shopId,
          online: merged.online,
          last_ping: merged.lastPing,
          printer_name: merged.printerName,
          paper_tray_percent: merged.paperTrayPercent,
          toner_percent: merged.tonerPercent,
          color_ink_percent: merged.colorInkPercent ?? 100,
          spool_speed_ppm: merged.spoolSpeedPpm,
          hardware_status: merged.hardwareStatus || null,
        },
      });
      eventBus.broadcastAgent(merged);
      return merged;
    }

    const data = loadDatabase();
    data.agentStatus[shopId] = merged;
    saveDatabase(data);
    eventBus.broadcastAgent(merged);
    return merged;
  },

  async getShopConsumablesStatus(slug: string): Promise<ConsumablesStatus> {
    const shop = await this.getShopBySlug(slug);
    return computeConsumablesStatus(shop);
  },

  async updatePrinterSupplies(
    slug: string,
    printerId: string,
    updates: { tonerPercent?: number; colorInkPercent?: number; paperTrayPercent?: number; isOnline?: boolean }
  ): Promise<PrinterDevice | null> {
    const shop = await this.getShopBySlug(slug);
    if (!shop || !shop.printers) return null;

    const printers = [...shop.printers];
    const idx = printers.findIndex((p) => p.id === printerId);
    if (idx === -1) return null;

    const printer = { ...printers[idx] };
    if (updates.tonerPercent !== undefined) printer.tonerPercent = Math.max(0, Math.min(100, updates.tonerPercent));
    if (updates.colorInkPercent !== undefined) printer.colorInkPercent = Math.max(0, Math.min(100, updates.colorInkPercent));
    if (updates.paperTrayPercent !== undefined) printer.paperTrayPercent = Math.max(0, Math.min(100, updates.paperTrayPercent));
    if (updates.isOnline !== undefined) printer.isOnline = updates.isOnline;

    if (printer.isOnline === false) {
      printer.status = 'offline';
    } else if (
      printer.tonerPercent <= 0 ||
      (printer.type === 'inkjet_color' && printer.colorInkPercent !== undefined && printer.colorInkPercent <= 0)
    ) {
      printer.status = 'out_of_toner';
    } else if (printer.paperTrayPercent <= 0) {
      printer.status = 'paper_jam';
    } else if (printer.tonerPercent < 15 || printer.paperTrayPercent < 15) {
      printer.status = 'low_supplies';
    } else {
      printer.status = 'ready';
    }

    printers[idx] = printer;
    const updatedShop = (await this.updateShop(slug, { printers })) || { ...shop, printers };

    if (shop.activePrinterId === printer.id) {
      await this.updateAgentStatus(shop.id, {
        online: true,
        tonerPercent: printer.tonerPercent,
        paperTrayPercent: printer.paperTrayPercent,
        colorInkPercent: printer.colorInkPercent,
      });
    }

    const consumablesStatus = computeConsumablesStatus(updatedShop);
    eventBus.broadcastSupplies({ slug, consumablesStatus, printers });
    return printer;
  },

  async consumeSuppliesForJob(job: PrintJob): Promise<void> {
    const shop = await this.getShopById(job.shopId);
    if (!shop || !shop.printers || shop.printers.length === 0) return;

    const sheets = (job.sides === 'double' ? Math.ceil(job.pageCount / 2) : job.pageCount) * job.copies;
    const printers = [...shop.printers];
    let idx = printers.findIndex((p) => p.name === job.assignedPrinterName);
    if (idx === -1) idx = 0;

    const printer = { ...printers[idx] };
    const paperCost = Math.max(1, Math.round(sheets * 0.2));
    const tonerCost = Math.max(1, Math.round(sheets * 0.15));

    printer.paperTrayPercent = Math.max(0, printer.paperTrayPercent - paperCost);
    if (job.colorMode === 'color' && printer.colorInkPercent !== undefined) {
      printer.colorInkPercent = Math.max(0, printer.colorInkPercent - tonerCost);
    } else {
      printer.tonerPercent = Math.max(0, printer.tonerPercent - tonerCost);
    }
    if (printer.tonerPercent <= 0) printer.status = 'out_of_toner';
    printers[idx] = printer;

    const updatedShop = (await this.updateShop(shop.slug, { printers })) || { ...shop, printers };
    const consumablesStatus = computeConsumablesStatus(updatedShop);
    eventBus.broadcastSupplies({ slug: shop.slug, consumablesStatus, printers });
  },

  async refundJob(id: string, reason: string = 'Toner Depleted / Out of Supplies', purgedAt?: string): Promise<PrintJob | null> {
    return this.updateJob(id, {
      status: 'refunded',
      refundReason: reason,
      errorMessage: undefined,
      progressPercent: 0,
      ...(purgedAt ? { purgedAt } : {}),
    });
  },

  calculatePrice(
    pricing: Shop['pricing'],
    pageCount: number,
    copies: number,
    colorMode: 'bw' | 'color',
    sides: 'single' | 'double' = 'double',
    paperSize: 'A4' | 'A3' | 'Legal' = 'A4',
    bulkDiscountThreshold: number = 0,
    bulkDiscountPercent: number = 0
  ) {
    const rate = colorMode === 'color' ? pricing.colorPerPage : pricing.bwPerPage;
    const duplex = sides === 'double' ? (pricing.duplexExtra || 0) : 0;
    const sizeMultiplier = paperSize === 'A3' ? 2.0 : paperSize === 'Legal' ? 1.25 : 1.0;

    const baseUnitRate = (rate + duplex) * sizeMultiplier;
    const totalPrintedPages = pageCount * copies;
    const grossTotal = Math.round(totalPrintedPages * baseUnitRate);

    let discountAmount = 0;
    let isBulkDiscountApplied = false;
    if (bulkDiscountThreshold > 0 && bulkDiscountPercent > 0 && totalPrintedPages >= bulkDiscountThreshold) {
      discountAmount = Math.round((grossTotal * bulkDiscountPercent) / 100);
      isBulkDiscountApplied = discountAmount > 0;
    }

    const netTotal = Math.max(1, grossTotal - discountAmount);
    return { grossTotal, discountAmount, netTotal, isBulkDiscountApplied };
  },

  parsePageRange(rangeStr: string = 'all', totalPages: number = 1): {
    count: number;
    pages: number[];
    formattedRange: string;
  } {
    const safeTotalPages = Math.max(1, Math.floor(totalPages || 1));
    if (!rangeStr || rangeStr.trim().toLowerCase() === 'all') {
      const allPages = Array.from({ length: safeTotalPages }, (_, i) => i + 1);
      return { count: safeTotalPages, pages: allPages, formattedRange: `1-${safeTotalPages}` };
    }

    const selectedPages = new Set<number>();
    const parts = rangeStr.split(',').map((p) => p.trim());

    for (const part of parts) {
      if (part.includes('-')) {
        const [startStr, endStr] = part.split('-').map((s) => s.trim());
        const start = parseInt(startStr, 10);
        const end = parseInt(endStr, 10);
        if (!isNaN(start) && !isNaN(end)) {
          const low = Math.max(1, Math.min(start, end));
          const high = Math.min(safeTotalPages, Math.max(start, end));
          for (let p = low; p <= high; p++) {
            selectedPages.add(p);
          }
        }
      } else {
        const page = parseInt(part, 10);
        if (!isNaN(page) && page >= 1 && page <= safeTotalPages) {
          selectedPages.add(page);
        }
      }
    }

    if (selectedPages.size === 0) {
      const allPages = Array.from({ length: safeTotalPages }, (_, i) => i + 1);
      return { count: safeTotalPages, pages: allPages, formattedRange: `1-${safeTotalPages}` };
    }

    const sorted = Array.from(selectedPages).sort((a, b) => a - b);
    return {
      count: sorted.length,
      pages: sorted,
      formattedRange: rangeStr.trim(),
    };
  },
};
