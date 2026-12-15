import type {
  AdminOverviewResponse,
  CampaignRecord,
  CouponRecord,
  CustomerRecord,
  PublicCouponView,
  PublicRegistrationResult,
  PurchaseRecord,
  ShopSettings,
} from './types';

async function requestJson<T>(url: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new Error(
      'Unable to reach the CRM backend server. Please check your connection or verify the Netlify Function is deployed.',
    );
  }

  const rawText = await res.text().catch(() => '');
  let data: unknown = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (HTTP ${res.status})`;
    throw new Error(errMsg);
  }

  if (data === null) {
    throw new Error(
      'Backend returned an unexpected non-JSON response. Please verify Netlify Functions and /api/* redirects are deployed.',
    );
  }

  return data as T;
}

export const api = {
  getPublicConfig: () =>
    requestJson<{
      shopName: string;
      location: string;
      whatsappNumber: string;
      activeCampaignName: string;
      publicBaseUrl: string;
      gasConfigured?: boolean;
      adminPasswordConfigured?: boolean;
    }>('/api/public/config'),

  registerCustomer: (payload: {
    name: string;
    phone: string;
    registrationConsent: boolean;
    marketingConsent: boolean;
    city?: string;
    birthday?: string;
    gender?: string;
  }) =>
    requestJson<PublicRegistrationResult>('/api/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCoupon: (code: string) =>
    requestJson<PublicCouponView>(`/api/coupon/${encodeURIComponent(code)}`),

  revealCoupon: (code: string) =>
    requestJson<PublicCouponView>(`/api/coupon/${encodeURIComponent(code)}/reveal`, {
      method: 'POST',
    }),

  getAuthStatus: (token?: string) =>
    requestJson<{
      authenticated: boolean;
      needsSetup: boolean;
      envPasswordActive: boolean;
      adminPasswordConfigured?: boolean;
      gasConfigured?: boolean;
    }>('/api/admin/auth/status', {}, token),

  setupAdminPassword: (password: string) =>
    requestJson<{ token: string; expiresAt: string }>('/api/admin/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  loginAdmin: (password: string) =>
    requestJson<{ token: string; expiresAt: string }>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  getAdminOverview: (token: string) =>
    requestJson<AdminOverviewResponse>('/api/admin/overview', {}, token),

  recordPurchase: (
    token: string,
    payload: {
      customerId: string;
      invoiceNumber?: string;
      purchaseDate: string;
      saleAmount: number;
      category?: string;
      notes?: string;
      redeemCouponCode?: string;
    },
  ) =>
    requestJson<{ purchase: PurchaseRecord; redeemedCoupon: CouponRecord | null }>(
      '/api/admin/purchases',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  redeemCoupon: (
    token: string,
    couponCode: string,
    payload: { saleAmount?: number; invoiceNumber?: string },
  ) =>
    requestJson<CouponRecord>(
      `/api/admin/coupons/${encodeURIComponent(couponCode)}/redeem`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  saveCampaign: (token: string, payload: Partial<CampaignRecord>) =>
    requestJson<CampaignRecord>(
      '/api/admin/campaigns',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  issueCampaignCoupon: (token: string, customerId: string, campaignId: string) =>
    requestJson<CouponRecord>(
      '/api/admin/campaigns/issue-coupon',
      {
        method: 'POST',
        body: JSON.stringify({ customerId, campaignId }),
      },
      token,
    ),

  updateCustomerConsent: (token: string, customerId: string, marketingConsent: boolean) =>
    requestJson<CustomerRecord>(
      `/api/admin/customers/${encodeURIComponent(customerId)}/consent`,
      {
        method: 'POST',
        body: JSON.stringify({ marketingConsent }),
      },
      token,
    ),

  logWhatsAppMessage: (
    token: string,
    payload: { customerId: string; campaignId: string; messageType: string },
  ) =>
    requestJson(
      '/api/admin/messages/log',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  updateSettings: (token: string, payload: Partial<ShopSettings>) =>
    requestJson<ShopSettings>(
      '/api/admin/settings',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  setStorageMode: (token: string, useGoogleSheets: boolean) =>
    requestJson<ShopSettings>(
      '/api/admin/storage-mode',
      {
        method: 'POST',
        body: JSON.stringify({ useGoogleSheets }),
      },
      token,
    ),

  downloadCustomersCsv: async (token: string) => {
    const res = await fetch('/api/admin/export/customers.csv', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error('Could not export CSV.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pari-collection-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
