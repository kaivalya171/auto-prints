import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Shop, PrintJob, PrintAgentStatus, PrinterDevice, ConsumablesStatus, QrSession } from './types';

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

// Database API helper functions
export const db = {
  listShops(): Shop[] {
    const data = loadDatabase();
    return Object.values(data.shops);
  },

  getShopBySlug(slug: string): Shop | null {
    const data = loadDatabase();
    return data.shops[slug] || null;
  },

  getShopById(id: string): Shop | null {
    const data = loadDatabase();
    return Object.values(data.shops).find((s) => s.id === id) || null;
  },

  getShopByQrCodeId(qrCodeId: string): Shop | null {
    const data = loadDatabase();
    return Object.values(data.shops).find((s) => s.qrCodeId === qrCodeId) || null;
  },

  getShopByLoginId(loginId: string): Shop | null {
    const data = loadDatabase();
    const target = loginId.trim().toLowerCase();
    return Object.values(data.shops).find((s) => (s.loginId || '').toLowerCase() === target) || null;
  },

  getShopByDeviceTokenHash(tokenHash: string): Shop | null {
    const data = loadDatabase();
    return Object.values(data.shops).find((s) => s.deviceTokenHash === tokenHash) || null;
  },

  createQrSession(shopId: string, qrCodeId: string, ttlMinutes: number = 25): QrSession {
    const data = loadDatabase();
    const sessions = data.qrSessions || {};
    const now = Date.now();
    // Prune expired sessions
    for (const [key, sess] of Object.entries(sessions)) {
      if (new Date(sess.expiresAt).getTime() <= now) {
        delete sessions[key];
      }
    }
    const token = `qrt_${crypto.randomBytes(20).toString('hex')}`;
    const session: QrSession = {
      token,
      shopId,
      qrCodeId,
      boundCookieHash: null,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlMinutes * 60 * 1000).toISOString(),
    };
    sessions[token] = session;
    data.qrSessions = sessions;
    saveDatabase(data);
    return session;
  },

  getQrSession(token: string): QrSession | null {
    const data = loadDatabase();
    const session = data.qrSessions?.[token];
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    return session;
  },

  bindQrSessionCookie(
    token: string,
    shopId: string,
    cookieHash: string | null,
    newCookieHash: string
  ): { ok: boolean; reason?: string; session?: QrSession; assignedNewCookie?: boolean } {
    const data = loadDatabase();
    const sessions = data.qrSessions || {};
    const session = sessions[token];
    if (!session) {
      return { ok: false, reason: 'Invalid or expired QR session token.' };
    }
    if (session.shopId !== shopId) {
      return { ok: false, reason: 'QR token does not match this shop.' };
    }
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      delete sessions[token];
      data.qrSessions = sessions;
      saveDatabase(data);
      return { ok: false, reason: 'QR session has expired. Please scan the counter QR again.' };
    }

    // First scan claim: bind token to this phone's HttpOnly session cookie
    if (!session.boundCookieHash) {
      session.boundCookieHash = newCookieHash;
      sessions[token] = session;
      data.qrSessions = sessions;
      saveDatabase(data);
      return { ok: true, session, assignedNewCookie: true };
    }

    // Subsequent refreshes from the same phone
    if (cookieHash && session.boundCookieHash === cookieHash) {
      return { ok: true, session, assignedNewCookie: false };
    }

    return {
      ok: false,
      reason: 'This QR session belongs to another device. Please scan the counter QR code with your own phone.',
    };
  },

  revokeQrSessionsForShop(shopId: string): number {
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

  createShop(shopData: Omit<Shop, 'id' | 'createdAt'>): Shop {
    const data = loadDatabase();
    const id = `shop_${Date.now()}`;
    const newShop: Shop = {
      ...shopData,
      id,
      createdAt: new Date().toISOString(),
    };
    data.shops[newShop.slug] = newShop;
    saveDatabase(data);
    return newShop;
  },

  updateShop(slug: string, updates: Partial<Shop>): Shop | null {
    const data = loadDatabase();
    if (!data.shops[slug]) return null;
    data.shops[slug] = { ...data.shops[slug], ...updates };
    saveDatabase(data);
    return data.shops[slug];
  },

  upsertShop(shopData: Partial<Shop> & { slug: string; oldSlug?: string }): Shop {
    const data = loadDatabase();
    const targetSlug = shopData.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const existingByOld = shopData.oldSlug ? data.shops[shopData.oldSlug] : undefined;
    const existing = data.shops[targetSlug] || existingByOld;

    if (existing) {
      const updated: Shop = {
        ...existing,
        ...shopData,
        slug: targetSlug,
        pricing: {
          ...existing.pricing,
          ...(shopData.pricing || {}),
        },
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

  deleteShop(slug: string): boolean {
    const data = loadDatabase();
    if (!data.shops[slug]) return false;
    delete data.shops[slug];
    saveDatabase(data);
    return true;
  },

  clearCompletedJobs(shopId: string): number {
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

  createJob(jobData: Omit<PrintJob, 'id' | 'ticketNumber' | 'createdAt'>): PrintJob {
    const data = loadDatabase();
    data.ticketSequence += 1;
    const ticketNumber = `#${String(data.ticketSequence).padStart(3, '0')}`;
    const id = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // Auto-assign printer with supply-aware failover
    let assignedPrinterName = jobData.assignedPrinterName;
    let reroutedToPrinter: string | undefined = undefined;

    const shop = Object.values(data.shops).find((s) => s.id === jobData.shopId);
    if (shop?.printers && shop.printers.length > 0) {
      if (jobData.colorMode === 'color') {
        const colorPrn = shop.printers.find(
          (p) => p.type === 'inkjet_color' && p.isOnline !== false && (p.colorInkPercent === undefined || p.colorInkPercent > 0)
        );
        if (colorPrn) {
          assignedPrinterName = colorPrn.name;
        } else {
          // Color out of ink! Fall back to active B&W backup
          const fallbackBw = shop.printers.find((p) => p.isOnline !== false && p.tonerPercent > 0);
          assignedPrinterName = fallbackBw ? fallbackBw.name : shop.printers[0].name;
          reroutedToPrinter = assignedPrinterName;
        }
      } else {
        // B&W mode: check primary printer first
        const primary = shop.printers.find((p) => p.id === shop.activePrinterId);
        if (primary && primary.isOnline !== false && primary.tonerPercent > 0) {
          assignedPrinterName = primary.name;
        } else {
          // Primary is out of toner! Auto-failover to backup B&W laser printer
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

    const newJob: PrintJob = {
      ...jobData,
      id,
      ticketNumber,
      assignedPrinterName,
      reroutedToPrinter,
      createdAt: new Date().toISOString(),
    };

    data.jobs[id] = newJob;
    saveDatabase(data);
    eventBus.broadcastJob(newJob);
    return newJob;
  },

  getJob(id: string): PrintJob | null {
    const data = loadDatabase();
    return data.jobs[id] || null;
  },

  getJobByGatewayOrderNo(orderNo: string): PrintJob | null {
    const data = loadDatabase();
    return Object.values(data.jobs).find((j) => j.gatewayOrderNo === orderNo) || null;
  },

  hasWebhookEvent(eventId: string): boolean {
    const data = loadDatabase();
    return (data.processedWebhookEvents || []).includes(eventId);
  },

  recordWebhookEvent(eventId: string) {
    const data = loadDatabase();
    const events = data.processedWebhookEvents || [];
    if (!events.includes(eventId)) {
      events.push(eventId);
      // Retain most recent 5000 event IDs
      data.processedWebhookEvents = events.slice(-5000);
      saveDatabase(data);
    }
  },

  listJobs(shopId?: string): PrintJob[] {
    const data = loadDatabase();
    const all = Object.values(data.jobs);
    const filtered = shopId ? all.filter((j) => j.shopId === shopId) : all;
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  updateJob(id: string, updates: Partial<PrintJob>): PrintJob | null {
    const data = loadDatabase();
    if (!data.jobs[id]) return null;

    data.jobs[id] = { ...data.jobs[id], ...updates };
    saveDatabase(data);
    eventBus.broadcastJob(data.jobs[id]);
    return data.jobs[id];
  },

  deleteJob(id: string): boolean {
    const data = loadDatabase();
    if (!data.jobs[id]) return false;
    delete data.jobs[id];
    saveDatabase(data);
    return true;
  },

  getAgentStatus(shopId: string): PrintAgentStatus {
    const data = loadDatabase();
    return data.agentStatus[shopId] || {
      online: false,
      lastPing: new Date(0).toISOString(),
      printerName: 'Default Printer',
      paperTrayPercent: 100,
      tonerPercent: 100,
      spoolSpeedPpm: 25,
    };
  },

  isAgentOnline(shopId: string): boolean {
    const data = loadDatabase();
    const status = data.agentStatus[shopId];
    if (!status || !status.lastPing) return false;
    const diffMs = Date.now() - new Date(status.lastPing).getTime();
    return diffMs < 45000; // considered active if pinged within last 45s
  },

  updateAgentStatus(shopId: string, status: Partial<PrintAgentStatus>): PrintAgentStatus {
    const data = loadDatabase();
    const current = data.agentStatus[shopId] || {
      online: true,
      lastPing: new Date().toISOString(),
      printerName: 'Default Printer',
      paperTrayPercent: 100,
      tonerPercent: 100,
      spoolSpeedPpm: 20,
    };

    data.agentStatus[shopId] = {
      ...current,
      ...status,
      lastPing: new Date().toISOString(),
    };
    saveDatabase(data);
    eventBus.broadcastAgent(data.agentStatus[shopId]);
    return data.agentStatus[shopId];
  },

  getShopConsumablesStatus(slug: string): ConsumablesStatus {
    const data = loadDatabase();
    const shop = data.shops[slug];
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

    // B&W toner available if any B&W printer has toner > 0
    const availableBwPrinter = bwPrinters.find((p) => p.tonerPercent > 0);
    const hasBwToner = !!availableBwPrinter;

    // Color ink available if any Color printer has colorInk/toner > 0
    const availableColorPrinter = colorPrinters.find(
      (p) => (p.colorInkPercent !== undefined ? p.colorInkPercent > 0 : p.tonerPercent > 0)
    );
    const hasColorInk = !!availableColorPrinter;

    // Primary B&W printer status
    const primaryBw = shop.printers.find((p) => p.id === shop.activePrinterId) || bwPrinters[0];
    const isPrimaryBwEmpty = primaryBw ? primaryBw.tonerPercent <= 0 : false;
    const isPausedForRefill = !hasBwToner;

    let warningMessage = undefined;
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
  },

  updatePrinterSupplies(
    slug: string,
    printerId: string,
    updates: { tonerPercent?: number; colorInkPercent?: number; paperTrayPercent?: number; isOnline?: boolean }
  ): PrinterDevice | null {
    const data = loadDatabase();
    const shop = data.shops[slug];
    if (!shop || !shop.printers) return null;

    const printer = shop.printers.find((p) => p.id === printerId);
    if (!printer) return null;

    if (updates.tonerPercent !== undefined) printer.tonerPercent = Math.max(0, Math.min(100, updates.tonerPercent));
    if (updates.colorInkPercent !== undefined) printer.colorInkPercent = Math.max(0, Math.min(100, updates.colorInkPercent));
    if (updates.paperTrayPercent !== undefined) printer.paperTrayPercent = Math.max(0, Math.min(100, updates.paperTrayPercent));
    if (updates.isOnline !== undefined) printer.isOnline = updates.isOnline;

    // Update status based on levels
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

    // Sync agent status if this is the active printer
    if (shop.activePrinterId === printer.id && data.agentStatus[shop.id]) {
      data.agentStatus[shop.id].tonerPercent = printer.tonerPercent;
      data.agentStatus[shop.id].paperTrayPercent = printer.paperTrayPercent;
      if (printer.colorInkPercent !== undefined) {
        data.agentStatus[shop.id].colorInkPercent = printer.colorInkPercent;
      }
    }

    saveDatabase(data);
    eventBus.broadcastAgent(
      data.agentStatus[shop.id] || {
        online: true,
        lastPing: new Date().toISOString(),
        printerName: printer.name,
        paperTrayPercent: printer.paperTrayPercent,
        tonerPercent: printer.tonerPercent,
        spoolSpeedPpm: printer.speedPpm,
      }
    );

    const consumablesStatus = this.getShopConsumablesStatus(slug);
    eventBus.broadcastSupplies({
      slug,
      consumablesStatus,
      printers: shop.printers || [],
    });

    return printer;
  },

  consumeSuppliesForJob(job: PrintJob) {
    const data = loadDatabase();
    const shop = Object.values(data.shops).find((s) => s.id === job.shopId);
    if (!shop || !shop.printers) return;

    const sheets = (job.sides === 'double' ? Math.ceil(job.pageCount / 2) : job.pageCount) * job.copies;
    const printer = shop.printers.find((p) => p.name === job.assignedPrinterName) || shop.printers[0];
    if (!printer) return;

    const paperCost = Math.max(1, Math.round(sheets * 0.2));
    const tonerCost = Math.max(1, Math.round(sheets * 0.15));

    printer.paperTrayPercent = Math.max(0, printer.paperTrayPercent - paperCost);
    if (job.colorMode === 'color' && printer.colorInkPercent !== undefined) {
      printer.colorInkPercent = Math.max(0, printer.colorInkPercent - tonerCost);
    } else {
      printer.tonerPercent = Math.max(0, printer.tonerPercent - tonerCost);
    }

    if (printer.tonerPercent <= 0) printer.status = 'out_of_toner';
    saveDatabase(data);

    const consumablesStatus = this.getShopConsumablesStatus(shop.slug);
    eventBus.broadcastSupplies({
      slug: shop.slug,
      consumablesStatus,
      printers: shop.printers || [],
    });
  },

  refundJob(id: string, reason: string = 'Toner Depleted / Out of Supplies'): PrintJob | null {
    const data = loadDatabase();
    if (!data.jobs[id]) return null;
    data.jobs[id].status = 'refunded';
    data.jobs[id].refundReason = reason;
    saveDatabase(data);
    eventBus.broadcastJob(data.jobs[id]);
    return data.jobs[id];
  },

  // Calculate dynamic price based on page count, copies, color mode, paper sizing, and optional bulk discount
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

    return {
      grossTotal,
      discountAmount,
      netTotal,
      isBulkDiscountApplied,
    };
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
