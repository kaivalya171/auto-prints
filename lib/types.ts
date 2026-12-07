export type ColorMode = 'bw' | 'color';
export type PrintSides = 'single' | 'double';
export type PaperSize = 'A4' | 'A3' | 'Legal';
export type JobStatus =
  | 'uploaded'
  | 'under_review'
  | 'paid'
  | 'printing'
  | 'completed'
  | 'failed'
  | 'paused'
  | 'refunded'
  | 'expired';

export type UpiGatewayProvider =
  | 'direct_upi'
  | 'paytm_business'
  | 'upi_gateway_remote'
  | 'phonepe_pg'
  | 'notification_listener'
  | 'cash';

export interface UpiGatewayConfig {
  provider: UpiGatewayProvider;
  paytmMid?: string;
  paytmMerchantKey?: string;
  paytmWebsite?: string;
  paytmEnv?: 'production' | 'sandbox';
  gatewayUrl?: string;
  apiKey?: string;
  apiSecret?: string;
  webhookSecret?: string;
  notificationSecret?: string;
  enableUniquePaiseOffset?: boolean;
  phonepeClientId?: string;
  phonepeClientSecret?: string;
  phonepeClientVersion?: string;
  phonepeEnv?: 'production' | 'sandbox';
}

export interface ShopPricing {
  bwPerPage: number;
  colorPerPage: number;
  duplexExtra: number;
}

export interface PrinterDevice {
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

export interface ConsumablesStatus {
  hasBwToner: boolean;
  hasColorInk: boolean;
  isPausedForRefill: boolean;
  activeBwPrinter: string;
  activeColorPrinter: string;
  warningMessage?: string;
}

export type SubscriptionStatus = 'active' | 'suspended';
export type PlanTier = 'basic' | 'pro_soundbox';

export interface QrSession {
  token: string;
  shopId: string;
  qrCodeId: string;
  boundCookieHash?: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface Shop {
  id: string;
  slug: string;
  name: string;
  ownerName: string;
  phone: string;
  location: string;
  pricing: ShopPricing;
  upiId: string;
  upiGateway?: UpiGatewayConfig;
  isOpen: boolean;
  noticeMessage?: string;
  autoPrintEnabled: boolean;
  printerName: string;
  printers: PrinterDevice[];
  activePrinterId: string;
  bulkDiscountThreshold?: number;
  bulkDiscountPercent?: number;
  // Super Admin Provisioning, Auth & QR Access Control
  loginId?: string;
  passwordHash?: string;
  qrCodeId?: string;
  subscriptionStatus?: SubscriptionStatus;
  planTier?: PlanTier;
  soundboxEnabled?: boolean;
  boundDeviceId?: string | null;
  boundDeviceName?: string | null;
  deviceTokenHash?: string | null;
  lastLoginAt?: string;
  createdAt: string;
}

export interface PrintJob {
  id: string;
  ticketNumber: string;
  shopId: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  pageCount: number;
  copies: number;
  colorMode: ColorMode;
  sides: PrintSides;
  pageRange: string;
  paperSize: PaperSize;
  totalPrice: number;
  discountAmount?: number;
  status: JobStatus;
  paymentId?: string;
  paymentMethod?: string;
  gatewayOrderNo?: string;
  gatewayProvider?: UpiGatewayProvider;
  utr?: string;
  utrAttempts?: number;
  utrSubmittedAt?: string;
  paymentExpiresAt?: string;
  lastGatewayCheckedAt?: string;
  assignedPrinterName?: string;
  progressPercent?: number;
  errorMessage?: string;
  customerPhone?: string;
  checkpointPage?: number;
  reroutedToPrinter?: string;
  refundReason?: string;
  createdAt: string;
  printedAt?: string;
  purgedAt?: string;
}

export interface PrintAgentStatus {
  online: boolean;
  lastPing: string;
  printerName: string;
  paperTrayPercent: number;
  tonerPercent: number;
  colorInkPercent?: number;
  spoolSpeedPpm: number;
  hardwareStatus?: string;
}
