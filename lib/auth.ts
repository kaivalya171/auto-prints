import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { Shop } from './types';

export const ADMIN_COOKIE_NAME = 'ap_super_admin';
export const KIOSK_COOKIE_NAME = 'ap_kiosk_session';

function getAuthSecret(): string {
  return (
    process.env.ADMIN_AUTH_SECRET ||
    process.env.AGENT_SECRET_KEY ||
    'auto_prints_super_admin_signing_key_2026'
  );
}

export function getSuperAdminPassword(): string {
  return process.env.SUPER_ADMIN_PASSWORD || 'admin@autoprints2026';
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEncryptionKey(): Buffer {
  return crypto.createHash('sha256').update(getAuthSecret(), 'utf8').digest();
}

export function encryptForAdmin(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${enc.toString('hex')}`;
}

export function decryptForAdmin(payload?: string): string | null {
  if (!payload) return null;
  try {
    const [ivHex, tagHex, encHex] = payload.split('.');
    if (!ivHex || !tagHex || !encHex) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  const encrypted = encryptForAdmin(password);
  return `${salt}:${derived}:${encrypted}`;
}

export function verifyPassword(password: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derivedHex = crypto.scryptSync(password, salt, 64).toString('hex');
  return safeEqual(derivedHex, expectedHex);
}

export function extractAdminVisiblePassword(storedHash?: string): string | null {
  if (!storedHash) return null;
  const parts = storedHash.split(':');
  if (parts.length < 3 || !parts[2]) return null;
  return decryptForAdmin(parts[2]);
}

export function generateQrCodeId(): string {
  return `qr_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateQrSessionToken(): string {
  return `qrt_${crypto.randomBytes(20).toString('hex')}`;
}

export function generateDeviceToken(): string {
  return `dev_${crypto.randomBytes(24).toString('hex')}`;
}

export function generateLoginId(shopName: string): string {
  const prefix = shopName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'SHOP';
  const suffix = crypto.randomInt(1000, 9999);
  return `${prefix}-${suffix}`;
}

export function generatePlainPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

export function createAdminCookieValue(): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12; // 12h
  const payload = `admin.${exp}`;
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifyAdminCookieValue(cookieVal?: string | null): boolean {
  if (!cookieVal) return false;
  const parts = cookieVal.split('.');
  if (parts.length !== 3 || parts[0] !== 'admin') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(payload)
    .digest('hex');
  return safeEqual(parts[2], expectedSig);
}

export function isSuperAdminRequest(req: NextRequest): boolean {
  const cookieVal = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminCookieValue(cookieVal)) return true;

  // Optional header key for automated scripts/CLI
  const headerKey = req.headers.get('x-super-admin-key');
  if (headerKey && safeEqual(headerKey, getSuperAdminPassword())) return true;
  return false;
}

export function verifyDesktopDeviceForShop(req: NextRequest, shop: Shop): boolean {
  if (isSuperAdminRequest(req)) return true;
  if (!shop.deviceTokenHash) return true; // Local dev/test shops without Super Admin activation
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || req.headers.get('x-device-token') || '';
  if (!token) return false;
  return safeEqual(sha256(token), shop.deviceTokenHash);
}

export function sanitizeShopForPublic(shop: Shop) {
  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    location: shop.location,
    pricing: shop.pricing,
    isOpen: shop.isOpen,
    noticeMessage: shop.noticeMessage,
    bulkDiscountThreshold: shop.bulkDiscountThreshold,
    bulkDiscountPercent: shop.bulkDiscountPercent,
    printerName: shop.printerName,
    subscriptionStatus: shop.subscriptionStatus || 'active',
    soundboxEnabled: shop.soundboxEnabled ?? shop.upiGateway?.provider === 'notification_listener',
    paymentProvider:
      shop.upiGateway?.provider || (shop.soundboxEnabled ? 'notification_listener' : 'direct_upi'),
  };
}

export function sanitizeShopForAdmin(shop: Shop) {
  const { passwordHash: _ph, deviceTokenHash: _dt, ...safe } = shop;
  void _ph;
  void _dt;
  return {
    ...safe,
    hasPassword: Boolean(shop.passwordHash),
    isDeviceLocked: Boolean(shop.boundDeviceId),
    subscriptionStatus: shop.subscriptionStatus || 'active',
    planTier: shop.planTier || (shop.soundboxEnabled ? 'pro_soundbox' : 'basic'),
    soundboxEnabled: shop.soundboxEnabled ?? shop.upiGateway?.provider === 'notification_listener',
  };
}
