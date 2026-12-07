import crypto from 'crypto';
import QRCode from 'qrcode';
import PaytmChecksum from 'paytmchecksum';
import { PrintJob, Shop, UpiGatewayConfig, UpiGatewayProvider } from './types';

export const MAX_UTR_ATTEMPTS = 3;
export const ORDER_EXPIRY_MINUTES = 15;
export const CHECK_INTERVAL_MS = 3000;
const PAYTM_STATUS_URL = process.env.PAYTM_STATUS_URL || 'https://securegw.paytm.in/merchant-status/getTxnStatus';

export interface CreateGatewayOrderResult {
  orderNo: string;
  provider: UpiGatewayProvider;
  upiLink: string;
  upiQrDataUrl: string;
  paymentUrl?: string;
  expiresAt: string;
  amount: number;
}

export interface VerifyGatewayStatusResult {
  status: 'pending' | 'paid' | 'under_review' | 'expired';
  utr?: string;
  txnId?: string;
  paymentMethod?: string;
  message?: string;
}

function toPaise(amount: string | number): number {
  return Math.round(Number(amount) * 100);
}

export function generateOrderNo(): string {
  return 'ORD' + crypto.randomBytes(8).toString('hex').toUpperCase();
}

/**
 * Generates an NPCI-compliant UPI deep link with unique transaction reference `tr`
 * matching mynkdev-21/upi-gateway OrderService format.
 */
export function generateUpiIntent(
  upiId: string,
  payeeName: string,
  amountInRs: number,
  orderNo: string,
  ticketNumber: string,
  includeMerchantRef: boolean = false
): string {
  const cleanUpi = upiId.trim();
  const cleanName = (payeeName || 'Print Counter').replace(/[^a-zA-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim() || 'Print Counter';
  const cleanTicket = String(ticketNumber || '').replace(/[^a-zA-Z0-9]/g, '');
  const encodedName = encodeURIComponent(cleanName.slice(0, 40));
  const encodedNote = encodeURIComponent(`AutoPrints ${cleanTicket}`.trim());
  const amountStr = amountInRs.toFixed(2);
  const trPart = includeMerchantRef ? `&tr=${encodeURIComponent(orderNo)}` : '';

  return `upi://pay?pa=${cleanUpi}&pn=${encodedName}&am=${amountStr}&cu=INR${trPart}&tn=${encodedNote}`;
}

export function resolveGatewayConfig(shop: Shop): UpiGatewayConfig {
  if (shop.upiGateway && shop.upiGateway.provider) {
    return shop.upiGateway;
  }
  if (process.env.UPI_GATEWAY_URL && process.env.UPI_GATEWAY_API_KEY && process.env.UPI_GATEWAY_API_SECRET) {
    return {
      provider: 'upi_gateway_remote',
      gatewayUrl: process.env.UPI_GATEWAY_URL,
      apiKey: process.env.UPI_GATEWAY_API_KEY,
      apiSecret: process.env.UPI_GATEWAY_API_SECRET,
      webhookSecret: process.env.UPI_GATEWAY_WEBHOOK_SECRET,
    };
  }
  return { provider: 'direct_upi' };
}

export function getPaytmBaseUrl(gwConfig: UpiGatewayConfig): string {
  return gwConfig.paytmEnv === 'sandbox'
    ? 'https://securestage.paytmpayments.com'
    : 'https://securegw.paytm.in';
}

export function getPaytmWebsiteName(gwConfig: UpiGatewayConfig): string {
  const custom = String(gwConfig.paytmWebsite || '').trim();
  if (custom) return custom;
  return gwConfig.paytmEnv === 'sandbox' ? 'WEBSTAGING' : 'DEFAULT';
}

export function verifyPaytmCallbackSignature(
  params: Record<string, string>,
  merchantKey: string,
  checksum: string
): boolean {
  try {
    if (!merchantKey.trim() || !checksum.trim()) return false;
    return PaytmChecksum.verifySignature({ ...params }, merchantKey.trim(), checksum.trim());
  } catch {
    return false;
  }
}

/**
 * Creates a UPI Gateway order:
 * - Supports self-hosted mynkdev-21/upi-gateway (/api/v1/orders)
 * - Supports signed Paytm Payment Gateway (Dynamic QR + Initiate Transaction),
 *   PhonePe PG v2, Notification Listener, or Direct UPI + 12-digit UTR verification
 */
export async function createUpiGatewayOrder(
  job: PrintJob,
  shop: Shop,
  appOrigin?: string
): Promise<CreateGatewayOrderResult> {
  const gwConfig = resolveGatewayConfig(shop);
  const defaultExpiry = new Date(Date.now() + ORDER_EXPIRY_MINUTES * 60 * 1000).toISOString();

  // 1. External self-hosted mynkdev-21/upi-gateway server
  if (gwConfig.provider === 'upi_gateway_remote' && gwConfig.gatewayUrl && gwConfig.apiKey && gwConfig.apiSecret) {
    const baseUrl = gwConfig.gatewayUrl.replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'X-Api-Key': gwConfig.apiKey,
        'X-Api-Secret': gwConfig.apiSecret,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        amount: Number(job.totalPrice.toFixed(2)),
        client_order_id: job.id,
        note: `AutoPrints ${job.ticketNumber}`,
        customer_mobile: job.customerPhone || undefined,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json?.success || !json?.data?.order_id) {
      throw new Error(json?.message || `UPI Gateway API returned HTTP ${res.status}`);
    }

    const d = json.data;
    const upiLink = d.upi_intent || generateUpiIntent(shop.upiId, shop.name, job.totalPrice, d.order_id, job.ticketNumber, true);
    const upiQrDataUrl = await QRCode.toDataURL(upiLink, {
      width: 360,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    });

    return {
      orderNo: d.order_id,
      provider: 'upi_gateway_remote',
      upiLink,
      upiQrDataUrl,
      paymentUrl: d.payment_url,
      expiresAt: d.expires_at || defaultExpiry,
      amount: job.totalPrice,
    };
  }

  const orderNo = job.gatewayOrderNo || generateOrderNo();

  // 2. Signed Paytm Payment Gateway (Merchant ID + Merchant Key)
  if (gwConfig.provider === 'paytm_business' && gwConfig.paytmMid?.trim() && gwConfig.paytmMerchantKey?.trim()) {
    const mid = gwConfig.paytmMid.trim();
    const merchantKey = gwConfig.paytmMerchantKey.trim();
    const baseUrl = getPaytmBaseUrl(gwConfig);
    const posId = (shop.slug || 'COUNTER').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'COUNTER';
    let lastPaytmError = '';

    // 2a. Try Paytm Dynamic QR API first (keeps customer in-page with scan + direct UPI app button)
    try {
      const qrBody = {
        mid,
        orderId: orderNo,
        amount: job.totalPrice.toFixed(2),
        businessType: 'UPI_QR_CODE',
        posId,
      };
      const qrSig = await PaytmChecksum.generateSignature(JSON.stringify(qrBody), merchantKey);
      const qrRes = await fetch(`${baseUrl}/paymentservices/qr/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          head: {
            clientId: 'C11',
            version: 'v1',
            requestTimestamp: String(Math.floor(Date.now() / 1000)),
            channelId: 'WEB',
            signature: qrSig,
          },
          body: qrBody,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const qrJson = await qrRes.json().catch(() => ({}));
      const qrData = String(qrJson?.body?.qrData || '').trim();
      if (qrData) {
        const upiQrDataUrl = await QRCode.toDataURL(qrData, {
          width: 360,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' },
        });
        return {
          orderNo,
          provider: 'paytm_business',
          upiLink: qrData,
          upiQrDataUrl,
          expiresAt: defaultExpiry,
          amount: job.totalPrice,
        };
      }
      if (qrJson?.body?.resultInfo?.resultMsg) {
        lastPaytmError = String(qrJson.body.resultInfo.resultMsg);
      }
    } catch (err) {
      lastPaytmError = err instanceof Error ? err.message : 'Paytm Dynamic QR error';
    }

    // 2b. Fallback to Paytm Initiate Transaction + Hosted Checkout page
    try {
      const origin = (appOrigin || process.env.NEXT_PUBLIC_APP_URL || 'https://auto-prints.vercel.app').replace(/\/+$/, '');
      const callbackUrl = `${origin}/api/payments/paytm-callback`;
      const txnBody = {
        requestType: 'Payment',
        mid,
        websiteName: getPaytmWebsiteName(gwConfig),
        orderId: orderNo,
        txnAmount: {
          value: job.totalPrice.toFixed(2),
          currency: 'INR',
        },
        userInfo: {
          custId: (job.customerPhone || job.id || 'CUST_001').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'CUST_001',
        },
        callbackUrl,
      };
      const txnSig = await PaytmChecksum.generateSignature(JSON.stringify(txnBody), merchantKey);
      const initUrl = `${baseUrl}/theia/api/v1/initiateTransaction?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(orderNo)}`;
      const initRes = await fetch(initUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ head: { signature: txnSig }, body: txnBody }),
        signal: AbortSignal.timeout(10000),
      });
      const initJson = await initRes.json().catch(() => ({}));
      const txnToken = String(initJson?.body?.txnToken || '').trim();
      if (txnToken) {
        const paymentUrl = `${origin}/api/payments/paytm-checkout?jobId=${encodeURIComponent(job.id)}&txnToken=${encodeURIComponent(txnToken)}`;
        const fallbackUpiLink = shop.upiId?.trim()
          ? generateUpiIntent(shop.upiId, shop.name, job.totalPrice, orderNo, job.ticketNumber, true)
          : paymentUrl;
        const upiQrDataUrl = await QRCode.toDataURL(fallbackUpiLink, {
          width: 360,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' },
        });
        return {
          orderNo,
          provider: 'paytm_business',
          upiLink: fallbackUpiLink,
          upiQrDataUrl,
          paymentUrl,
          expiresAt: defaultExpiry,
          amount: job.totalPrice,
        };
      }
      if (initJson?.body?.resultInfo?.resultMsg) {
        lastPaytmError = String(initJson.body.resultInfo.resultMsg);
      }
    } catch (err) {
      lastPaytmError = err instanceof Error ? err.message : 'Paytm Initiate Transaction error';
    }

    if (!shop.upiId?.trim()) {
      throw new Error(`Paytm Gateway initialization failed: ${lastPaytmError || 'Verify MID and Merchant Key'}`);
    }
    console.warn('[Paytm PG] Falling back to local UPI intent:', lastPaytmError);
  }

  // 3. Native Built-in Gateway (paytm_business MID-only, phonepe_pg, direct_upi, notification_listener)
  const isMerchantGateway = gwConfig.provider === 'paytm_business' || gwConfig.provider === 'phonepe_pg';
  const upiLink = generateUpiIntent(shop.upiId, shop.name, job.totalPrice, orderNo, job.ticketNumber, isMerchantGateway);
  const upiQrDataUrl = await QRCode.toDataURL(upiLink, {
    width: 360,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });

  let paymentUrl: string | undefined = undefined;
  if (gwConfig.provider === 'phonepe_pg' && gwConfig.phonepeClientId && gwConfig.phonepeClientSecret) {
    try {
      paymentUrl = await initiatePhonePePgCheckout(job, orderNo, gwConfig);
    } catch (err) {
      console.warn('[PhonePe PG] Checkout init warning, falling back to UPI QR:', err);
    }
  }

  return {
    orderNo,
    provider: gwConfig.provider,
    upiLink,
    upiQrDataUrl,
    paymentUrl,
    expiresAt: defaultExpiry,
    amount: job.totalPrice,
  };
}

/**
 * Checks order payment status against the configured UPI Gateway verifier
 * (ported from mynkdev-21/upi-gateway Verifiers).
 */
export async function verifyGatewayOrderStatus(
  job: PrintJob,
  shop: Shop,
  force: boolean = false
): Promise<VerifyGatewayStatusResult> {
  if (job.status === 'paid' || job.status === 'printing' || job.status === 'completed') {
    return {
      status: 'paid',
      utr: job.utr,
      txnId: job.paymentId,
      paymentMethod: job.paymentMethod,
    };
  }

  if (job.status === 'under_review') {
    return { status: 'under_review', utr: job.utr };
  }

  if (job.paymentExpiresAt && new Date(job.paymentExpiresAt).getTime() <= Date.now()) {
    return { status: 'expired', message: 'Payment window expired' };
  }

  const orderNo = job.gatewayOrderNo;
  if (!orderNo) {
    return { status: 'pending' };
  }

  // Throttle provider API checks to 3s intervals unless forced
  if (!force && job.lastGatewayCheckedAt) {
    const elapsed = Date.now() - new Date(job.lastGatewayCheckedAt).getTime();
    if (elapsed < CHECK_INTERVAL_MS) {
      return { status: 'pending' };
    }
  }

  const gwConfig = resolveGatewayConfig(shop);

  if (gwConfig.provider === 'upi_gateway_remote' && gwConfig.gatewayUrl && gwConfig.apiKey && gwConfig.apiSecret) {
    return checkRemoteUpiGatewayOrder(orderNo, gwConfig);
  }

  if (gwConfig.provider === 'paytm_business' && gwConfig.paytmMid?.trim()) {
    if (gwConfig.paytmMerchantKey?.trim()) {
      return checkPaytmPgOrderStatus(orderNo, job.totalPrice, gwConfig);
    }
    return checkPaytmBusinessStatus(orderNo, job.totalPrice, gwConfig.paytmMid);
  }

  if (gwConfig.provider === 'phonepe_pg' && gwConfig.phonepeClientId && gwConfig.phonepeClientSecret) {
    return checkPhonePePgStatus(orderNo, job.totalPrice, gwConfig);
  }

  // direct_upi relies on UTR submission + counter confirmation or webhook
  return { status: 'pending' };
}

async function checkRemoteUpiGatewayOrder(orderNo: string, gwConfig: UpiGatewayConfig): Promise<VerifyGatewayStatusResult> {
  try {
    const baseUrl = gwConfig.gatewayUrl!.replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/api/v1/orders/${encodeURIComponent(orderNo)}`, {
      headers: {
        'X-Api-Key': gwConfig.apiKey!,
        'X-Api-Secret': gwConfig.apiSecret!,
        Accept: 'application/json',
      },
    });
    const json = await res.json();
    const d = json?.data;
    if (!d) return { status: 'pending' };

    if (d.status === 'paid') {
      return {
        status: 'paid',
        utr: d.utr || undefined,
        txnId: d.txn_id || d.order_id,
        paymentMethod: 'UPI Gateway (Verified)',
      };
    }
    if (d.status === 'review' || d.status === 'under_review') {
      return { status: 'under_review', utr: d.utr };
    }
    if (d.status === 'expired') {
      return { status: 'expired' };
    }
    return { status: 'pending' };
  } catch {
    return { status: 'pending' };
  }
}

async function checkPaytmPgOrderStatus(
  orderNo: string,
  expectedAmountInRs: number,
  gwConfig: UpiGatewayConfig
): Promise<VerifyGatewayStatusResult> {
  try {
    const mid = String(gwConfig.paytmMid || '').trim();
    const merchantKey = String(gwConfig.paytmMerchantKey || '').trim();
    const baseUrl = getPaytmBaseUrl(gwConfig);
    const body = { mid, orderId: orderNo };
    const signature = await PaytmChecksum.generateSignature(JSON.stringify(body), merchantKey);

    const res = await fetch(`${baseUrl}/v3/order/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ head: { signature }, body }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    const respBody = data?.body || {};
    const resultStatus = String(respBody?.resultInfo?.resultStatus || '');

    if (resultStatus !== 'TXN_SUCCESS') {
      return {
        status: 'pending',
        message: respBody?.resultInfo?.resultMsg ? String(respBody.resultInfo.resultMsg) : undefined,
      };
    }
    if (String(respBody?.orderId || '') !== orderNo) {
      return { status: 'pending', message: 'Order ID mismatch' };
    }
    if (!respBody?.txnAmount || toPaise(respBody.txnAmount) !== toPaise(expectedAmountInRs)) {
      return { status: 'pending', message: 'Amount mismatch' };
    }
    if ((respBody?.currency || 'INR') !== 'INR') {
      return { status: 'pending', message: 'Currency mismatch' };
    }

    const utr = String(respBody?.bankTxnId || '').trim();
    const txnId = String(respBody?.txnId || '').trim();
    if (!utr && !txnId) {
      return { status: 'pending', message: 'Missing transaction reference' };
    }

    return {
      status: 'paid',
      utr: utr || txnId,
      txnId: txnId || utr,
      paymentMethod: 'Paytm PG (Auto-Verified)',
    };
  } catch {
    return { status: 'pending' };
  }
}

/**
 * Legacy unsigned MID-only fallback (PaytmBusinessVerifier.php port)
 */
async function checkPaytmBusinessStatus(
  orderNo: string,
  expectedAmountInRs: number,
  mid: string
): Promise<VerifyGatewayStatusResult> {
  try {
    const jsonData = JSON.stringify({ MID: mid.trim(), ORDERID: orderNo });
    const url = `${PAYTM_STATUS_URL}?JsonData=${encodeURIComponent(jsonData)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));

    if (data?.STATUS !== 'TXN_SUCCESS') {
      return { status: 'pending' };
    }
    if (data?.ORDERID !== orderNo) {
      return { status: 'pending', message: 'Order ID mismatch' };
    }
    if (!data?.TXNAMOUNT || toPaise(data.TXNAMOUNT) !== toPaise(expectedAmountInRs)) {
      return { status: 'pending', message: 'Amount mismatch' };
    }
    if ((data?.CURRENCY || 'INR') !== 'INR') {
      return { status: 'pending', message: 'Currency mismatch' };
    }
    const utr = String(data?.BANKTXNID || '').trim();
    const txnId = String(data?.TXNID || '').trim();
    if (!utr && !txnId) {
      return { status: 'pending', message: 'Missing transaction reference' };
    }

    return {
      status: 'paid',
      utr: utr || txnId,
      txnId: txnId || utr,
      paymentMethod: 'Paytm Business UPI (Auto-Verified)',
    };
  } catch {
    return { status: 'pending' };
  }
}

const phonePeTokenCache = new Map<string, { token: string; expiresAt: number }>();

async function getPhonePeAccessToken(gwConfig: UpiGatewayConfig): Promise<string> {
  const isProd = gwConfig.phonepeEnv === 'production';
  const tokenUrl = isProd
    ? 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token'
    : 'https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token';
  const cacheKey = `${gwConfig.phonepeClientId}:${isProd ? 'prod' : 'sbx'}`;
  const cached = phonePeTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60000) {
    return cached.token;
  }

  const form = new URLSearchParams({
    client_id: gwConfig.phonepeClientId || '',
    client_version: gwConfig.phonepeClientVersion || '1',
    client_secret: gwConfig.phonepeClientSecret || '',
    grant_type: 'client_credentials',
  });

  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form.toString(),
  });
  const data = await res.json();
  if (!res.ok || !data?.access_token) {
    throw new Error('PhonePe PG authentication failed');
  }
  const expiresAt = data.expires_at ? Number(data.expires_at) : Date.now() + 14 * 60 * 1000;
  phonePeTokenCache.set(cacheKey, { token: data.access_token, expiresAt });
  return data.access_token;
}

async function initiatePhonePePgCheckout(
  job: PrintJob,
  orderNo: string,
  gwConfig: UpiGatewayConfig
): Promise<string | undefined> {
  const isProd = gwConfig.phonepeEnv === 'production';
  const baseUrl = isProd ? 'https://api.phonepe.com/apis/pg' : 'https://api-preprod.phonepe.com/apis/pg-sandbox';
  const token = await getPhonePeAccessToken(gwConfig);

  const res = await fetch(`${baseUrl}/checkout/v2/pay`, {
    method: 'POST',
    headers: {
      Authorization: `O-Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      merchantOrderId: orderNo,
      amount: toPaise(job.totalPrice),
      expireAfter: 900,
      paymentFlow: {
        type: 'PG_CHECKOUT',
        message: `AutoPrints ${job.ticketNumber}`,
      },
    }),
  });
  const data = await res.json();
  return data?.redirectUrl;
}

async function checkPhonePePgStatus(
  orderNo: string,
  expectedAmountInRs: number,
  gwConfig: UpiGatewayConfig
): Promise<VerifyGatewayStatusResult> {
  try {
    const isProd = gwConfig.phonepeEnv === 'production';
    const baseUrl = isProd ? 'https://api.phonepe.com/apis/pg' : 'https://api-preprod.phonepe.com/apis/pg-sandbox';
    const token = await getPhonePeAccessToken(gwConfig);

    const res = await fetch(`${baseUrl}/checkout/v2/order/${encodeURIComponent(orderNo)}/status?details=false`, {
      headers: {
        Authorization: `O-Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    const data = await res.json();

    if (data?.state !== 'COMPLETED') return { status: 'pending' };
    if (data?.merchantOrderId !== orderNo) return { status: 'pending', message: 'Order ID mismatch' };
    if (Number(data?.amount) !== toPaise(expectedAmountInRs)) return { status: 'pending', message: 'Amount mismatch' };
    if ((data?.currency || 'INR') !== 'INR') return { status: 'pending', message: 'Currency mismatch' };

    const completedDetail = Array.isArray(data?.paymentDetails)
      ? data.paymentDetails.find((p: { state?: string }) => p.state === 'COMPLETED') || {}
      : {};
    const utr = String(completedDetail?.rail?.utr || '').trim();
    const txnId = String(completedDetail?.transactionId || data?.orderId || '').trim();
    if (!utr && !txnId) return { status: 'pending' };

    return {
      status: 'paid',
      utr: utr || txnId,
      txnId: txnId || utr,
      paymentMethod: 'PhonePe PG (Auto-Verified)',
    };
  } catch {
    return { status: 'pending' };
  }
}

/**
 * Ported 1:1 from mynkdev-21/upi-gateway App\Support\WebhookSignature.php
 * Verifies timestamped HMAC-SHA256 `X-Signature: t=<unix-seconds>,v1=<hex-hmac>`
 * with strict 5-minute replay tolerance and duplicate/unexpected key defense.
 */
export function verifyGatewayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
  toleranceSeconds: number = 300,
  currentTimeSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!signatureHeader || !signatureHeader.trim() || !secret || !secret.trim()) {
    return false;
  }

  const parsed: Record<string, string> = {};
  for (const segment of signatureHeader.trim().split(',')) {
    const trimmed = segment.trim();
    if (!trimmed) return false;
    const eqParts = trimmed.split('=');
    if (eqParts.length !== 2) return false;
    const key = eqParts[0].trim();
    const val = eqParts[1].trim();
    if (!key || !val || (key !== 't' && key !== 'v1')) return false;
    if (parsed[key] !== undefined) return false; // reject duplicates
    parsed[key] = val;
  }

  if (!parsed.t || !parsed.v1 || !/^\d+$/.test(parsed.t) || !/^[a-f0-9]{64}$/i.test(parsed.v1)) {
    return false;
  }

  const timestamp = parseInt(parsed.t, 10);
  if (timestamp <= 0 || Math.abs(currentTimeSeconds - timestamp) > toleranceSeconds) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(parsed.v1.toLowerCase(), 'hex');
  if (expectedBuf.length !== receivedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export interface ParsedPaymentNotification {
  isCredit: boolean;
  amountPaise?: number;
  amountRs?: number;
  utr?: string;
  reason?: string;
}

/**
 * Parses Indian UPI app & bank SMS notifications (GPay, PhonePe, Paytm, BHIM, HDFC/SBI/ICICI/Axis)
 * and safely rejects debits, payment requests, and promotional alerts.
 */
export function parsePaymentNotification(title: string = '', text: string = ''): ParsedPaymentNotification {
  const combined = `${title} ${text}`.replace(/\s+/g, ' ').trim();
  if (!combined) {
    return { isCredit: false, reason: 'Empty notification body' };
  }

  // Reject debits, requests, failures, or promo alerts
  if (/\b(debited|paid\s+to|sent\s+to|transferred\s+to|requested|request\s+from|failed|declined|cashback\s+offer)\b/i.test(combined)) {
    return { isCredit: false, reason: 'Outgoing debit, request, or non-credit alert ignored' };
  }

  // Require positive incoming credit signal
  if (!/\b(received|credited|paid\s+you|payment\s+received|deposited)\b/i.test(combined)) {
    return { isCredit: false, reason: 'No incoming credit confirmation found in notification' };
  }

  // Extract amount in INR (supports ₹16, ₹ 16.01, Rs.1,200.50, INR 16.00)
  const amtMatch = combined.match(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (!amtMatch) {
    return { isCredit: false, reason: 'Could not extract INR payment amount' };
  }

  const parsedNum = Number(amtMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(parsedNum) || parsedNum <= 0) {
    return { isCredit: false, reason: 'Invalid payment amount' };
  }

  const amountPaise = Math.round(parsedNum * 100);

  // Extract optional 12-digit UTR / UPI reference number
  const labeledUtrMatch = combined.match(/(?:utr|ref(?:\s*no)?|txn(?:\s*id)?|upi)[:\s#-]*(\d{12})\b/i);
  const rawUtrMatch = labeledUtrMatch || combined.match(/\b(\d{12})\b/);

  return {
    isCredit: true,
    amountPaise,
    amountRs: amountPaise / 100,
    utr: rawUtrMatch ? rawUtrMatch[1] : undefined,
  };
}

/**
 * Allocates a collision-free payable amount (e.g. ₹10.01 instead of ₹10.00)
 * when multiple concurrent orders are pending on notification_listener mode.
 */
export function allocateUniquePayableAmount(
  baseAmountInRs: number,
  currentJobId: string,
  shopJobs: PrintJob[]
): number {
  const now = Date.now();
  const activeAmountsPaise = new Set<number>();

  for (const j of shopJobs) {
    if (j.id === currentJobId) continue;
    if (j.status !== 'uploaded' && j.status !== 'under_review') continue;
    if (j.paymentExpiresAt && new Date(j.paymentExpiresAt).getTime() <= now) continue;
    activeAmountsPaise.add(toPaise(j.totalPrice));
  }

  const basePaise = toPaise(baseAmountInRs);
  for (let offset = 0; offset < 100; offset++) {
    const candidate = basePaise + offset;
    if (!activeAmountsPaise.has(candidate)) {
      return candidate / 100;
    }
  }
  return baseAmountInRs;
}

