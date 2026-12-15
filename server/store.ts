import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AdminOverviewResponse,
  AuditLogRecord,
  CampaignRecord,
  CouponRecord,
  CustomerCategory,
  CustomerEnriched,
  CustomerRecord,
  MessageLogRecord,
  PublicCouponView,
  PublicRegistrationResult,
  PurchaseRecord,
  RewardTier,
  ShopSettings,
} from '../src/types.ts';

interface InternalSettings extends ShopSettings {
  adminPasswordHash: string;
}

interface PariDatabase {
  counters: {
    customerSeq: number;
    transactionSeq: number;
    campaignSeq: number;
    messageSeq: number;
    auditSeq: number;
  };
  customers: CustomerRecord[];
  purchases: PurchaseRecord[];
  coupons: CouponRecord[];
  campaigns: CampaignRecord[];
  messageLogs: MessageLogRecord[];
  auditLogs: AuditLogRecord[];
  settings: InternalSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'pari-crm-db.json');

// Async mutex lock mirroring Google Apps Script LockService.getScriptLock()
let lockQueue: Promise<void> = Promise.resolve();
export function withLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = lockQueue.then(() => fn());
  lockQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysDateStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(isoA: string, isoB: string): number {
  const a = new Date(isoA).getTime();
  const b = new Date(isoB).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor(Math.abs(b - a) / (1000 * 60 * 60 * 24));
}

function createInitialDatabase(): PariDatabase {
  const start = todayDateStr();
  const end = addDaysDateStr(90);
  return {
    counters: {
      customerSeq: 0,
      transactionSeq: 0,
      campaignSeq: 2,
      messageSeq: 0,
      auditSeq: 0,
    },
    customers: [],
    purchases: [],
    coupons: [],
    campaigns: [
      {
        campaignId: 'CAMP-001',
        campaignName: 'Pari Festive Welcome Scratch',
        description:
          'Instant digital scratch card issued once to new Pari Collection Customer Club members.',
        startDate: start,
        endDate: end,
        targetSegment: 'All Opted-In',
        messageTemplate:
          'Namaste {name}! Welcome to Pari Collection, Khairabad (ID: {customerId}). Your Shopping Reward {couponCode} is ready! Scratch here: {scratchLink} (Valid till {expiry}).',
        rewards: [
          { label: '₹50 OFF on shopping ₹499+', minimumAmount: 499, weight: 40 },
          { label: '₹100 OFF on shopping ₹999+', minimumAmount: 999, weight: 30 },
          { label: '₹150 OFF on shopping ₹1499+', minimumAmount: 1499, weight: 15 },
          { label: 'Special Boutique Gift', minimumAmount: 799, weight: 10 },
          { label: 'Next Visit ₹75 Bonus Coupon', minimumAmount: 699, weight: 5 },
        ],
        status: 'Active',
      },
      {
        campaignId: 'CAMP-002',
        campaignName: 'Pari Friday Fashion',
        description:
          'Weekly Friday fashion alert for opted-in members featuring fresh Kurtis, Suits & Festive wear.',
        startDate: start,
        endDate: end,
        targetSegment: 'Regular Customer',
        messageTemplate:
          'Pari Friday Fashion is live, {name}! Show your Member ID {customerId} at Pari Collection, Khairabad for fresh arrivals & club rewards. Details: {scratchLink}',
        rewards: [
          { label: '₹100 OFF on shopping ₹999+', minimumAmount: 999, weight: 50 },
          { label: '₹150 OFF on shopping ₹1499+', minimumAmount: 1499, weight: 30 },
          { label: 'Special Silk Stole Gift', minimumAmount: 1999, weight: 20 },
        ],
        status: 'Active',
      },
    ],
    messageLogs: [],
    auditLogs: [],
    settings: {
      shopName: 'PARI COLLECTION',
      location: 'Khairabad, Sitapur, Uttar Pradesh',
      whatsappNumber: normalizeIndianPhoneSafe(process.env.WHATSAPP_SHOP_NUMBER || ''),
      defaultCampaignId: 'CAMP-001',
      publicBaseUrl: process.env.APP_URL?.trim() || '',
      useGoogleSheets: false,
      adminPasswordHash: '',
    },
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDb(): PariDatabase {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    writeDb(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  return JSON.parse(raw) as PariDatabase;
}

export function isGasModeEnabled(): boolean {
  const db = readDb();
  return Boolean(db.settings.useGoogleSheets === true);
}

function writeDb(db: PariDatabase): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function normalizeIndianPhoneSafe(input: string): string {
  const digits = String(input || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return '';
}

export function normalizeIndianPhone(input: string): string {
  const normalized = normalizeIndianPhoneSafe(input);
  if (!normalized) {
    throw new Error('Please enter a valid 10-digit Indian mobile number starting with 6-9.');
  }
  return normalized;
}

export function maskPhone(phone10: string): string {
  if (!phone10 || phone10.length < 4) return '••••••••••';
  return `••••••${phone10.slice(-4)}`;
}

function nextId(prefix: string, seq: number, pad = 6): string {
  return `${prefix}-${String(seq).padStart(pad, '0')}`;
}

function appendAudit(db: PariDatabase, actor: string, action: string, details: string): void {
  db.counters.auditSeq += 1;
  db.auditLogs.unshift({
    auditId: nextId('AUD', db.counters.auditSeq),
    timestamp: new Date().toISOString(),
    actor,
    action,
    details,
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

function pickWeightedReward(rewards: RewardTier[]): RewardTier {
  const valid = rewards.filter((r) => r.label.trim() && Number(r.weight) > 0);
  if (valid.length === 0) {
    return { label: '₹50 OFF on shopping ₹499+', minimumAmount: 499, weight: 100 };
  }
  const totalWeight = valid.reduce((acc, r) => acc + Number(r.weight), 0);
  let roll = crypto.randomInt(0, Math.max(1, Math.round(totalWeight * 100))) / 100;
  for (const tier of valid) {
    roll -= Number(tier.weight);
    if (roll <= 0) {
      return tier;
    }
  }
  return valid[valid.length - 1];
}

function generateUniqueCouponCode(existingCodes: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const candidate = `PARI-${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Could not generate a unique coupon code. Please try again.');
}

function effectiveCouponStatus(coupon: CouponRecord): 'Active' | 'Redeemed' | 'Expired' {
  if (coupon.status === 'Redeemed') return 'Redeemed';
  if (coupon.expiryDate && coupon.expiryDate < todayDateStr()) return 'Expired';
  return 'Active';
}

function computeCustomerCategory(
  totalPurchases: number,
  totalAmount: number,
  lastPurchaseDate: string,
  registrationDate: string,
): CustomerCategory {
  const today = todayDateStr();
  if (totalAmount >= 5000 || totalPurchases >= 4) {
    return 'VIP Customer';
  }
  if (totalPurchases >= 2) {
    return 'Regular Customer';
  }
  if (totalPurchases === 1 && lastPurchaseDate && daysBetween(lastPurchaseDate, today) > 60) {
    return 'Inactive Customer';
  }
  if (totalPurchases === 0 && daysBetween(registrationDate.slice(0, 10), today) > 45) {
    return 'Inactive Customer';
  }
  return 'New Customer';
}

// --- Password Hashing & HMAC Session Tokens ---
const EPHEMERAL_TOKEN_KEY = crypto.randomBytes(32);

function getTokenSigningKey(): Buffer {
  const envKey = process.env.SESSION_SECRET?.trim();
  if (envKey) {
    return crypto.createHash('sha256').update(envKey).digest();
  }
  return EPHEMERAL_TOKEN_KEY;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyPlaintextConstantTime(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function issueAdminToken(): { token: string; expiresAt: string } {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp, nonce: crypto.randomBytes(8).toString('hex') }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getTokenSigningKey()).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyAdminToken(token: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', getTokenSigningKey())
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

export async function getAdminAuthState(): Promise<{
  needsSetup: boolean;
  envPasswordActive: boolean;
  adminPasswordConfigured: boolean;
}> {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) {
    return {
      needsSetup: false,
      envPasswordActive: true,
      adminPasswordConfigured: true,
    };
  }
  const db = readDb();
  const hasDbHash = Boolean(db.settings.adminPasswordHash);
  return {
    needsSetup: !hasDbHash,
    envPasswordActive: false,
    adminPasswordConfigured: hasDbHash,
  };
}

export async function setupAdminPassword(password: string): Promise<{ token: string; expiresAt: string }> {
  return withLock(() => {
    const envPass = process.env.ADMIN_PASSWORD?.trim();
    if (envPass) {
      throw new Error('Admin password is already managed by environment configuration.');
    }
    const trimmed = String(password || '').trim();
    if (trimmed.length < 8) {
      throw new Error('Admin password must be at least 8 characters long.');
    }
    const db = readDb();
    if (db.settings.adminPasswordHash) {
      throw new Error('Admin password has already been claimed.');
    }
    db.settings.adminPasswordHash = hashPassword(trimmed);
    appendAudit(db, 'Admin Setup', 'ADMIN_PASSWORD_CLAIMED', 'First-run admin credential set.');
    writeDb(db);
    return issueAdminToken();
  });
}

export async function loginAdmin(password: string): Promise<{ token: string; expiresAt: string }> {
  return withLock(() => {
    const candidate = String(password || '');
    if (!candidate.trim()) {
      throw new Error('Please enter your admin password.');
    }
    const envPass = process.env.ADMIN_PASSWORD?.trim();
    const db = readDb();

    let valid = false;
    if (envPass) {
      valid = verifyPlaintextConstantTime(candidate, envPass);
    } else if (db.settings.adminPasswordHash) {
      valid = verifyPasswordHash(candidate, db.settings.adminPasswordHash);
    } else {
      throw new Error('Admin setup is required before signing in.');
    }

    if (!valid) {
      appendAudit(db, 'System', 'ADMIN_LOGIN_FAILED', 'Invalid admin login attempt.');
      writeDb(db);
      throw new Error('Invalid admin password.');
    }

    appendAudit(db, 'Admin', 'ADMIN_LOGIN', 'Admin signed in to CRM Dashboard.');
    writeDb(db);
    return issueAdminToken();
  });
}

// --- Public Customer Flows ---

export function getPublicConfig() {
  const db = readDb();
  const activeCampaign =
    db.campaigns.find((c) => c.campaignId === db.settings.defaultCampaignId && c.status === 'Active') ||
    db.campaigns.find((c) => c.status === 'Active') ||
    null;

  return {
    shopName: db.settings.shopName,
    location: db.settings.location,
    whatsappNumber: db.settings.whatsappNumber,
    activeCampaignName: activeCampaign?.campaignName || 'Pari Collection Rewards',
    publicBaseUrl: db.settings.publicBaseUrl,
  };
}

export async function registerCustomer(input: {
  name: string;
  phone: string;
  registrationConsent: boolean;
  marketingConsent?: boolean;
  city?: string;
  birthday?: string;
  gender?: string;
}): Promise<PublicRegistrationResult> {
  return withLock(() => {
    const name = String(input.name || '').trim();
    if (name.length < 2 || name.length > 80) {
      throw new Error('Please enter your full name (2 to 80 characters).');
    }
    if (!input.registrationConsent) {
      throw new Error('Registration consent is required to join Pari Collection Customer Club.');
    }

    const phone = normalizeIndianPhone(input.phone);
    const db = readDb();
    const nowIso = new Date().toISOString();
    const today = todayDateStr();

    const activeCampaign =
      db.campaigns.find(
        (c) =>
          c.campaignId === db.settings.defaultCampaignId &&
          c.status === 'Active' &&
          c.startDate <= today &&
          c.endDate >= today,
      ) ||
      db.campaigns.find((c) => c.status === 'Active' && c.startDate <= today && c.endDate >= today) ||
      db.campaigns.find((c) => c.status === 'Active') ||
      null;

    // Duplicate prevention via normalized 10-digit Indian mobile number
    const existing = db.customers.find((c) => c.phone === phone);
    if (existing) {
      // Never create a second account; check if they already have an active or campaign coupon
      let existingCoupon =
        db.coupons.find(
          (cp) =>
            cp.customerId === existing.customerId &&
            (activeCampaign ? cp.campaignId === activeCampaign.campaignId : true) &&
            effectiveCouponStatus(cp) === 'Active',
        ) ||
        db.coupons.find(
          (cp) =>
            cp.customerId === existing.customerId &&
            activeCampaign &&
            cp.campaignId === activeCampaign.campaignId,
        ) ||
        db.coupons.find((cp) => cp.customerId === existing.customerId) ||
        null;

      if (!existingCoupon && activeCampaign) {
        const codes = new Set(db.coupons.map((c) => c.couponCode));
        const tier = pickWeightedReward(activeCampaign.rewards);
        existingCoupon = {
          couponCode: generateUniqueCouponCode(codes),
          customerId: existing.customerId,
          campaignId: activeCampaign.campaignId,
          campaignName: activeCampaign.campaignName,
          reward: tier.label,
          minimumAmount: tier.minimumAmount,
          expiryDate: activeCampaign.endDate || addDaysDateStr(30),
          status: 'Active',
          scratched: false,
          scratchedAt: '',
          createdAt: nowIso,
          redeemedAt: '',
        };
        db.coupons.unshift(existingCoupon);
        appendAudit(
          db,
          'Public QR',
          'COUPON_ISSUED_EXISTING_MEMBER',
          `Issued ${existingCoupon.couponCode} to ${existing.customerId} for ${activeCampaign.campaignId}.`,
        );
        writeDb(db);
      }

      return {
        duplicate: true,
        customerId: existing.customerId,
        name: existing.name,
        maskedPhone: maskPhone(existing.phone),
        registrationDate: existing.registrationDate,
        couponCode: existingCoupon?.couponCode || null,
        campaignName: existingCoupon?.campaignName || null,
        expiryDate: existingCoupon?.expiryDate || null,
        shopWhatsappNumber: db.settings.whatsappNumber,
      };
    }

    // Sequential server-side Customer ID generation
    db.counters.customerSeq += 1;
    const customerId = nextId('PARI', db.counters.customerSeq);
    const marketingConsent = Boolean(input.marketingConsent);

    const customer: CustomerRecord = {
      customerId,
      name,
      phone,
      city: String(input.city || '').trim().slice(0, 80),
      birthday: String(input.birthday || '').trim().slice(0, 10),
      gender: String(input.gender || '').trim().slice(0, 30),
      registrationDate: nowIso,
      registrationConsent: true,
      marketingConsent,
      marketingConsentDate: marketingConsent ? nowIso : '',
      optOutDate: '',
      status: 'Active',
    };
    db.customers.unshift(customer);

    let issuedCoupon: CouponRecord | null = null;
    if (activeCampaign) {
      const codes = new Set(db.coupons.map((c) => c.couponCode));
      const tier = pickWeightedReward(activeCampaign.rewards);
      issuedCoupon = {
        couponCode: generateUniqueCouponCode(codes),
        customerId,
        campaignId: activeCampaign.campaignId,
        campaignName: activeCampaign.campaignName,
        reward: tier.label,
        minimumAmount: tier.minimumAmount,
        expiryDate: activeCampaign.endDate || addDaysDateStr(30),
        status: 'Active',
        scratched: false,
        scratchedAt: '',
        createdAt: nowIso,
        redeemedAt: '',
      };
      db.coupons.unshift(issuedCoupon);
    }

    appendAudit(
      db,
      'Public QR',
      'CUSTOMER_REGISTERED',
      `Registered ${customerId} (${name})${issuedCoupon ? ` with coupon ${issuedCoupon.couponCode}` : ''}.`,
    );
    writeDb(db);

    return {
      duplicate: false,
      customerId,
      name,
      maskedPhone: maskPhone(phone),
      registrationDate: nowIso,
      couponCode: issuedCoupon?.couponCode || null,
      campaignName: issuedCoupon?.campaignName || null,
      expiryDate: issuedCoupon?.expiryDate || null,
      shopWhatsappNumber: db.settings.whatsappNumber,
    };
  });
}

export function getPublicCoupon(couponCode: string): PublicCouponView {
  const code = String(couponCode || '').trim().toUpperCase();
  if (!/^PARI-[A-Z0-9-]+$/.test(code)) {
    throw new Error('Invalid coupon code format.');
  }
  const db = readDb();
  const coupon = db.coupons.find((c) => c.couponCode === code);
  if (!coupon) {
    throw new Error('Scratch card coupon not found.');
  }
  const customer = db.customers.find((c) => c.customerId === coupon.customerId);
  const firstName = customer ? customer.name.split(/\s+/)[0] : 'Valued Guest';
  const status = effectiveCouponStatus(coupon);

  return {
    couponCode: coupon.couponCode,
    customerId: coupon.customerId,
    customerFirstName: firstName,
    campaignName: coupon.campaignName,
    // Pre-assigned reward stays hidden until revealed or redeemed so refreshing never alters or leaks early
    reward: coupon.scratched || status === 'Redeemed' ? coupon.reward : null,
    minimumAmount: coupon.minimumAmount,
    expiryDate: coupon.expiryDate,
    status,
    scratched: coupon.scratched || status === 'Redeemed',
    redeemedAt: coupon.redeemedAt,
    shopName: db.settings.shopName,
    location: db.settings.location,
    shopWhatsappNumber: db.settings.whatsappNumber,
  };
}

export async function revealPublicCoupon(couponCode: string): Promise<PublicCouponView> {
  return withLock(() => {
    const code = String(couponCode || '').trim().toUpperCase();
    if (!/^PARI-[A-Z0-9-]+$/.test(code)) {
      throw new Error('Invalid coupon code format.');
    }
    const db = readDb();
    const coupon = db.coupons.find((c) => c.couponCode === code);
    if (!coupon) {
      throw new Error('Scratch card coupon not found.');
    }
    if (!coupon.scratched) {
      coupon.scratched = true;
      coupon.scratchedAt = new Date().toISOString();
      appendAudit(
        db,
        'Customer Scratch',
        'COUPON_REVEALED',
        `Coupon ${coupon.couponCode} revealed by ${coupon.customerId} (${coupon.reward}).`,
      );
      writeDb(db);
    }
    const customer = db.customers.find((c) => c.customerId === coupon.customerId);
    const firstName = customer ? customer.name.split(/\s+/)[0] : 'Valued Guest';
    const status = effectiveCouponStatus(coupon);

    return {
      couponCode: coupon.couponCode,
      customerId: coupon.customerId,
      customerFirstName: firstName,
      campaignName: coupon.campaignName,
      reward: coupon.reward,
      minimumAmount: coupon.minimumAmount,
      expiryDate: coupon.expiryDate,
      status,
      scratched: true,
      redeemedAt: coupon.redeemedAt,
      shopName: db.settings.shopName,
      location: db.settings.location,
      shopWhatsappNumber: db.settings.whatsappNumber,
    };
  });
}

// --- Protected Admin Operations ---

export function getAdminOverview(): AdminOverviewResponse {
  const db = readDb();

  const purchasesByCustomer = new Map<string, PurchaseRecord[]>();
  for (const p of db.purchases) {
    const list = purchasesByCustomer.get(p.customerId) || [];
    list.push(p);
    purchasesByCustomer.set(p.customerId, list);
  }

  const normalizedCoupons: CouponRecord[] = db.coupons.map((cp) => ({
    ...cp,
    status: effectiveCouponStatus(cp),
  }));

  const activeCouponsByCustomer = new Map<string, number>();
  for (const cp of normalizedCoupons) {
    if (cp.status === 'Active') {
      activeCouponsByCustomer.set(
        cp.customerId,
        (activeCouponsByCustomer.get(cp.customerId) || 0) + 1,
      );
    }
  }

  const enrichedCustomers: CustomerEnriched[] = db.customers.map((c) => {
    const list = purchasesByCustomer.get(c.customerId) || [];
    const totalPurchases = list.length;
    const totalPurchaseAmount = list.reduce((sum, p) => sum + Number(p.saleAmount || 0), 0);
    const lastPurchaseDate = list.reduce(
      (latest, p) => (p.purchaseDate > latest ? p.purchaseDate : latest),
      '',
    );
    const category = computeCustomerCategory(
      totalPurchases,
      totalPurchaseAmount,
      lastPurchaseDate,
      c.registrationDate,
    );
    return {
      ...c,
      totalPurchases,
      totalPurchaseAmount,
      lastPurchaseDate,
      category,
      activeCoupons: activeCouponsByCustomer.get(c.customerId) || 0,
    };
  });

  const totalSales = db.purchases.reduce((sum, p) => sum + Number(p.saleAmount || 0), 0);
  const newCustomers = enrichedCustomers.filter((c) => c.category === 'New Customer').length;
  const repeatCustomers = enrichedCustomers.filter((c) => c.totalPurchases >= 2).length;
  const marketingConsentCount = enrichedCustomers.filter(
    (c) => c.marketingConsent && c.status !== 'OptedOut',
  ).length;
  const activeCoupons = normalizedCoupons.filter((c) => c.status === 'Active').length;
  const redeemedCoupons = normalizedCoupons.filter((c) => c.status === 'Redeemed').length;
  const expiredCoupons = normalizedCoupons.filter((c) => c.status === 'Expired').length;

  const { adminPasswordHash: _hidden, ...publicSettings } = db.settings;

  return {
    metrics: {
      totalCustomers: enrichedCustomers.length,
      newCustomers,
      totalSales,
      totalTransactions: db.purchases.length,
      repeatCustomers,
      marketingConsentCount,
      activeCoupons,
      redeemedCoupons,
      expiredCoupons,
    },
    customers: enrichedCustomers,
    purchases: db.purchases,
    coupons: normalizedCoupons,
    campaigns: db.campaigns,
    messageLogs: db.messageLogs,
    auditLogs: db.auditLogs,
    settings: publicSettings,
    gasBridge: {
      configured: Boolean(
        db.settings.useGoogleSheets === true &&
          process.env.GAS_WEB_APP_URL?.trim() &&
          process.env.GAS_SHARED_SECRET?.trim(),
      ),
      lastSyncError: null,
    },
  };
}

export async function recordPurchase(input: {
  customerId: string;
  invoiceNumber?: string;
  purchaseDate: string;
  saleAmount: number;
  category?: string;
  notes?: string;
  redeemCouponCode?: string;
}): Promise<{ purchase: PurchaseRecord; redeemedCoupon: CouponRecord | null }> {
  return withLock(() => {
    const db = readDb();
    const customerId = String(input.customerId || '').trim().toUpperCase();
    const customer = db.customers.find((c) => c.customerId === customerId);
    if (!customer) {
      throw new Error(`Customer ${customerId} not found.`);
    }

    const saleAmount = Number(input.saleAmount);
    if (!Number.isFinite(saleAmount) || saleAmount <= 0) {
      throw new Error('Sale amount must be a positive number.');
    }

    const invoiceNumber = String(input.invoiceNumber || '').trim();
    if (invoiceNumber) {
      const dupInvoice = db.purchases.find(
        (p) => p.invoiceNumber && p.invoiceNumber.toLowerCase() === invoiceNumber.toLowerCase(),
      );
      if (dupInvoice) {
        throw new Error(
          `Duplicate invoice number "${invoiceNumber}" already recorded on ${dupInvoice.transactionId}.`,
        );
      }
    }

    const purchaseDate = String(input.purchaseDate || todayDateStr()).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate)) {
      throw new Error('Invalid purchase date format.');
    }

    let redeemedCoupon: CouponRecord | null = null;
    const redeemCode = String(input.redeemCouponCode || '').trim().toUpperCase();
    if (redeemCode) {
      const coupon = db.coupons.find((cp) => cp.couponCode === redeemCode);
      if (!coupon) {
        throw new Error(`Coupon ${redeemCode} not found.`);
      }
      if (coupon.customerId !== customer.customerId) {
        throw new Error(`Coupon ${redeemCode} belongs to ${coupon.customerId}, not ${customer.customerId}.`);
      }
      const status = effectiveCouponStatus(coupon);
      if (status === 'Redeemed') {
        throw new Error(`Coupon ${redeemCode} was already redeemed.`);
      }
      if (status === 'Expired') {
        throw new Error(`Coupon ${redeemCode} expired on ${coupon.expiryDate}.`);
      }
      if (saleAmount < coupon.minimumAmount) {
        throw new Error(
          `Minimum shopping amount ₹${coupon.minimumAmount} required to redeem ${redeemCode}.`,
        );
      }
      coupon.status = 'Redeemed';
      coupon.redeemedAt = new Date().toISOString();
      coupon.redeemedInvoice = invoiceNumber || undefined;
      redeemedCoupon = { ...coupon };
    }

    db.counters.transactionSeq += 1;
    const purchase: PurchaseRecord = {
      transactionId: nextId('TXN', db.counters.transactionSeq),
      customerId: customer.customerId,
      invoiceNumber,
      purchaseDate,
      saleAmount,
      category: String(input.category || 'Boutique Apparel').trim().slice(0, 60),
      notes: String(input.notes || '').trim().slice(0, 300),
      redeemedCouponCode: redeemedCoupon?.couponCode,
      createdAt: new Date().toISOString(),
    };

    db.purchases.unshift(purchase);
    appendAudit(
      db,
      'Admin Staff',
      'PURCHASE_RECORDED',
      `Recorded ${purchase.transactionId} for ${customer.customerId} — ₹${saleAmount}${redeemedCoupon ? ` (Redeemed ${redeemedCoupon.couponCode})` : ''}.`,
    );
    writeDb(db);

    return { purchase, redeemedCoupon };
  });
}

export async function redeemCouponStandalone(input: {
  couponCode: string;
  saleAmount?: number;
  invoiceNumber?: string;
}): Promise<CouponRecord> {
  return withLock(() => {
    const db = readDb();
    const code = String(input.couponCode || '').trim().toUpperCase();
    const coupon = db.coupons.find((c) => c.couponCode === code);
    if (!coupon) {
      throw new Error(`Coupon ${code} not found.`);
    }
    const status = effectiveCouponStatus(coupon);
    if (status === 'Redeemed') {
      throw new Error(`Coupon ${code} has already been redeemed.`);
    }
    if (status === 'Expired') {
      throw new Error(`Coupon ${code} expired on ${coupon.expiryDate}.`);
    }
    if (typeof input.saleAmount === 'number' && input.saleAmount < coupon.minimumAmount) {
      throw new Error(
        `Bill amount ₹${input.saleAmount} is below minimum ₹${coupon.minimumAmount} for this reward.`,
      );
    }

    coupon.status = 'Redeemed';
    coupon.redeemedAt = new Date().toISOString();
    if (input.invoiceNumber) {
      coupon.redeemedInvoice = String(input.invoiceNumber).trim();
    }
    appendAudit(
      db,
      'Admin Staff',
      'COUPON_REDEEMED',
      `Redeemed ${coupon.couponCode} (${coupon.reward}) for ${coupon.customerId}.`,
    );
    writeDb(db);
    return { ...coupon };
  });
}

export async function saveCampaign(input: Partial<CampaignRecord>): Promise<CampaignRecord> {
  return withLock(() => {
    const db = readDb();
    const name = String(input.campaignName || '').trim();
    if (name.length < 3) {
      throw new Error('Campaign name must be at least 3 characters.');
    }
    const rewards = Array.isArray(input.rewards) && input.rewards.length > 0
      ? input.rewards.map((r) => ({
          label: String(r.label || '').trim(),
          minimumAmount: Math.max(0, Number(r.minimumAmount) || 0),
          weight: Math.max(1, Number(r.weight) || 1),
        }))
      : [{ label: '₹50 OFF on shopping ₹499+', minimumAmount: 499, weight: 100 }];

    if (input.campaignId) {
      const existing = db.campaigns.find((c) => c.campaignId === input.campaignId);
      if (existing) {
        existing.campaignName = name;
        existing.description = String(input.description || '').trim();
        existing.startDate = String(input.startDate || existing.startDate).slice(0, 10);
        existing.endDate = String(input.endDate || existing.endDate).slice(0, 10);
        existing.targetSegment = input.targetSegment || existing.targetSegment;
        existing.messageTemplate = String(input.messageTemplate || existing.messageTemplate);
        existing.rewards = rewards;
        existing.status = input.status || existing.status;
        appendAudit(db, 'Admin', 'CAMPAIGN_UPDATED', `Updated campaign ${existing.campaignId} (${name}).`);
        writeDb(db);
        return existing;
      }
    }

    db.counters.campaignSeq += 1;
    const campaign: CampaignRecord = {
      campaignId: nextId('CAMP', db.counters.campaignSeq, 3),
      campaignName: name,
      description: String(input.description || '').trim(),
      startDate: String(input.startDate || todayDateStr()).slice(0, 10),
      endDate: String(input.endDate || addDaysDateStr(30)).slice(0, 10),
      targetSegment: input.targetSegment || 'All Opted-In',
      messageTemplate:
        String(input.messageTemplate || '').trim() ||
        'Namaste {name}! Special offer from Pari Collection (ID: {customerId}). Scratch card {couponCode}: {scratchLink}',
      rewards,
      status: input.status || 'Active',
    };

    db.campaigns.unshift(campaign);
    appendAudit(db, 'Admin', 'CAMPAIGN_CREATED', `Created campaign ${campaign.campaignId} (${name}).`);
    writeDb(db);
    return campaign;
  });
}

export async function issueCampaignCouponForCustomer(input: {
  customerId: string;
  campaignId: string;
}): Promise<CouponRecord> {
  return withLock(() => {
    const db = readDb();
    const customer = db.customers.find((c) => c.customerId === input.customerId);
    if (!customer) throw new Error('Customer not found.');
    const campaign = db.campaigns.find((c) => c.campaignId === input.campaignId);
    if (!campaign) throw new Error('Campaign not found.');

    const existing = db.coupons.find(
      (cp) =>
        cp.customerId === customer.customerId &&
        cp.campaignId === campaign.campaignId &&
        effectiveCouponStatus(cp) === 'Active',
    );
    if (existing) {
      return existing;
    }

    const codes = new Set(db.coupons.map((c) => c.couponCode));
    const tier = pickWeightedReward(campaign.rewards);
    const coupon: CouponRecord = {
      couponCode: generateUniqueCouponCode(codes),
      customerId: customer.customerId,
      campaignId: campaign.campaignId,
      campaignName: campaign.campaignName,
      reward: tier.label,
      minimumAmount: tier.minimumAmount,
      expiryDate: campaign.endDate || addDaysDateStr(30),
      status: 'Active',
      scratched: false,
      scratchedAt: '',
      createdAt: new Date().toISOString(),
      redeemedAt: '',
    };
    db.coupons.unshift(coupon);
    appendAudit(
      db,
      'Admin',
      'CAMPAIGN_COUPON_ISSUED',
      `Issued ${coupon.couponCode} to ${customer.customerId} for ${campaign.campaignId}.`,
    );
    writeDb(db);
    return coupon;
  });
}

export async function updateCustomerConsent(
  customerId: string,
  marketingConsent: boolean,
): Promise<CustomerRecord> {
  return withLock(() => {
    const db = readDb();
    const customer = db.customers.find((c) => c.customerId === customerId);
    if (!customer) throw new Error('Customer not found.');
    const nowIso = new Date().toISOString();
    customer.marketingConsent = marketingConsent;
    if (marketingConsent) {
      customer.status = 'Active';
      customer.marketingConsentDate = nowIso;
      customer.optOutDate = '';
    } else {
      customer.status = 'OptedOut';
      customer.optOutDate = nowIso;
    }
    appendAudit(
      db,
      'Admin',
      marketingConsent ? 'CUSTOMER_OPTED_IN' : 'CUSTOMER_OPTED_OUT',
      `${customer.customerId} marketing consent set to ${marketingConsent}.`,
    );
    writeDb(db);
    return { ...customer };
  });
}

export async function logWhatsAppMessage(input: {
  customerId: string;
  campaignId: string;
  messageType: string;
}): Promise<MessageLogRecord> {
  return withLock(() => {
    const db = readDb();
    const customer = db.customers.find((c) => c.customerId === input.customerId);
    if (!customer) throw new Error('Customer not found.');
    if (!customer.marketingConsent || customer.status === 'OptedOut') {
      throw new Error('Blocked: Customer has not opted in to promotional WhatsApp messages.');
    }

    db.counters.messageSeq += 1;
    const log: MessageLogRecord = {
      logId: nextId('MSG', db.counters.messageSeq),
      customerId: customer.customerId,
      campaignId: input.campaignId || 'GENERAL',
      messageType: String(input.messageType || 'Promotional').slice(0, 60),
      createdAt: new Date().toISOString(),
      deliveryMethod: 'WhatsApp Click-to-Chat',
      status: 'Opened',
    };
    db.messageLogs.unshift(log);
    appendAudit(
      db,
      'Admin',
      'WHATSAPP_CHAT_OPENED',
      `Generated WhatsApp message (${log.messageType}) for ${customer.customerId}.`,
    );
    writeDb(db);
    return log;
  });
}

export async function updateSettings(input: Partial<ShopSettings>): Promise<ShopSettings> {
  return withLock(() => {
    const db = readDb();
    if (input.shopName !== undefined) {
      db.settings.shopName = String(input.shopName).trim() || 'PARI COLLECTION';
    }
    if (input.location !== undefined) {
      db.settings.location = String(input.location).trim() || 'Khairabad, Sitapur, Uttar Pradesh';
    }
    if (input.whatsappNumber !== undefined) {
      const cleaned = String(input.whatsappNumber).trim();
      db.settings.whatsappNumber = cleaned ? normalizeIndianPhone(cleaned) : '';
    }
    if (input.defaultCampaignId !== undefined) {
      db.settings.defaultCampaignId = String(input.defaultCampaignId).trim();
    }
    if (input.publicBaseUrl !== undefined) {
      const raw = String(input.publicBaseUrl).trim();
      if (raw) {
        const parsed = new URL(raw);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          throw new Error('Public site URL must use http or https.');
        }
        db.settings.publicBaseUrl = raw.replace(/\/+$/, '');
      } else {
        db.settings.publicBaseUrl = '';
      }
    }
    if (input.useGoogleSheets !== undefined) {
      db.settings.useGoogleSheets = Boolean(input.useGoogleSheets);
    }
    appendAudit(db, 'Admin', 'SETTINGS_UPDATED', 'Updated shop and campaign settings.');
    writeDb(db);
    const { adminPasswordHash: _hidden, ...publicSettings } = db.settings;
    return publicSettings;
  });
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportCustomersCsv(): Promise<string> {
  return withLock(() => {
    const overview = getAdminOverview();
    const db = readDb();
    appendAudit(
      db,
      'Admin',
      'CSV_EXPORT',
      `Exported ${overview.customers.length} customer records to CSV.`,
    );
    writeDb(db);

    const headers = [
      'CustomerID',
      'Name',
      'Phone',
      'City',
      'Birthday',
      'Gender',
      'RegistrationDate',
      'TotalPurchases',
      'TotalPurchaseAmount',
      'LastPurchaseDate',
      'CustomerCategory',
      'MarketingConsent',
      'Status',
    ];
    const rows = overview.customers.map((c) =>
      [
        c.customerId,
        c.name,
        c.phone,
        c.city,
        c.birthday,
        c.gender,
        c.registrationDate,
        c.totalPurchases,
        c.totalPurchaseAmount,
        c.lastPurchaseDate,
        c.category,
        c.marketingConsent ? 'Yes' : 'No',
        c.status,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return [headers.join(','), ...rows].join('\r\n');
  });
}
