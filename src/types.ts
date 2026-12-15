export type CustomerCategory =
  | 'New Customer'
  | 'Regular Customer'
  | 'VIP Customer'
  | 'Inactive Customer';

export interface CustomerRecord {
  customerId: string;
  name: string;
  phone: string;
  city: string;
  birthday: string;
  gender: string;
  registrationDate: string;
  registrationConsent: boolean;
  marketingConsent: boolean;
  marketingConsentDate: string;
  optOutDate: string;
  status: 'Active' | 'OptedOut';
}

export interface CustomerEnriched extends CustomerRecord {
  totalPurchases: number;
  totalPurchaseAmount: number;
  lastPurchaseDate: string;
  category: CustomerCategory;
  activeCoupons: number;
}

export interface PurchaseRecord {
  transactionId: string;
  customerId: string;
  invoiceNumber: string;
  purchaseDate: string;
  saleAmount: number;
  category: string;
  notes: string;
  redeemedCouponCode?: string;
  createdAt: string;
}

export interface RewardTier {
  label: string;
  minimumAmount: number;
  weight: number;
}

export interface CampaignRecord {
  campaignId: string;
  campaignName: string;
  description: string;
  startDate: string;
  endDate: string;
  targetSegment:
    | 'All Opted-In'
    | 'New Customer'
    | 'Regular Customer'
    | 'VIP Customer'
    | 'Inactive Customer'
    | 'Birthday Month';
  messageTemplate: string;
  rewards: RewardTier[];
  status: 'Active' | 'Paused' | 'Ended';
}

export interface CouponRecord {
  couponCode: string;
  customerId: string;
  campaignId: string;
  campaignName: string;
  reward: string;
  minimumAmount: number;
  expiryDate: string;
  status: 'Active' | 'Redeemed' | 'Expired';
  scratched: boolean;
  scratchedAt: string;
  createdAt: string;
  redeemedAt: string;
  redeemedInvoice?: string;
}

export interface MessageLogRecord {
  logId: string;
  customerId: string;
  campaignId: string;
  messageType: string;
  createdAt: string;
  deliveryMethod: 'WhatsApp Click-to-Chat';
  status: 'Opened' | 'Sent';
}

export interface AuditLogRecord {
  auditId: string;
  timestamp: string;
  actor: string;
  action: string;
  details: string;
}

export interface ShopSettings {
  shopName: string;
  location: string;
  whatsappNumber: string;
  defaultCampaignId: string;
  publicBaseUrl: string;
  useGoogleSheets?: boolean;
}

export interface PublicRegistrationResult {
  duplicate: boolean;
  customerId: string;
  name: string;
  maskedPhone: string;
  registrationDate: string;
  couponCode: string | null;
  campaignName: string | null;
  expiryDate: string | null;
  shopWhatsappNumber: string;
}

export interface PublicCouponView {
  couponCode: string;
  customerId: string;
  customerFirstName: string;
  campaignName: string;
  reward: string | null;
  minimumAmount: number;
  expiryDate: string;
  status: 'Active' | 'Redeemed' | 'Expired';
  scratched: boolean;
  redeemedAt: string;
  shopName: string;
  location: string;
  shopWhatsappNumber: string;
}

export interface AdminOverviewResponse {
  metrics: {
    totalCustomers: number;
    newCustomers: number;
    totalSales: number;
    totalTransactions: number;
    repeatCustomers: number;
    marketingConsentCount: number;
    activeCoupons: number;
    redeemedCoupons: number;
    expiredCoupons: number;
  };
  customers: CustomerEnriched[];
  purchases: PurchaseRecord[];
  coupons: CouponRecord[];
  campaigns: CampaignRecord[];
  messageLogs: MessageLogRecord[];
  auditLogs: AuditLogRecord[];
  settings: ShopSettings;
  gasBridge: {
    configured: boolean;
    lastSyncError: string | null;
  };
}
