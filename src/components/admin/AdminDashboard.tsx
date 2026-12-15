import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Gift,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageCircle,
  Plus,
  QrCode,
  ReceiptIndianRupee,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '../../api';
import type {
  AdminOverviewResponse,
  CampaignRecord,
  CustomerCategory,
  CustomerEnriched,
  RewardTier,
} from '../../types';
import { QrCounterStudio } from './QrCounterStudio';
import { WhatsAppStudio } from './WhatsAppStudio';

type AdminTab =
  | 'overview'
  | 'customers'
  | 'purchases'
  | 'campaigns'
  | 'whatsapp'
  | 'qr'
  | 'setup';

interface AdminDashboardProps {
  token: string;
  onLogout: () => void;
  onNavigateHome: () => void;
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function AdminDashboard({
  token,
  onLogout,
  onNavigateHome,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Customers tab state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CustomerCategory>('All');
  const [consentFilter, setConsentFilter] = useState<'all' | 'opted-in' | 'opted-out'>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerEnriched | null>(null);

  // Purchase entry state
  const [purchaseLookup, setPurchaseLookup] = useState('');
  const [selectedPurchaseCustId, setSelectedPurchaseCustId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [saleAmount, setSaleAmount] = useState('');
  const [purchaseCategory, setPurchaseCategory] = useState('Kurtis & Sets');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [redeemCouponCode, setRedeemCouponCode] = useState('');
  const [purchaseFeedback, setPurchaseFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [submittingPurchase, setSubmittingPurchase] = useState(false);

  // Campaign & Coupon verification state
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyBillAmount, setVerifyBillAmount] = useState('');
  const [verifyInvoice, setVerifyInvoice] = useState('');
  const [verifyFeedback, setVerifyFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  const [campName, setCampName] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campStart, setCampStart] = useState(new Date().toISOString().slice(0, 10));
  const [campEnd, setCampEnd] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
  const [campSegment, setCampSegment] =
    useState<CampaignRecord['targetSegment']>('All Opted-In');
  const [campTemplate, setCampTemplate] = useState(
    'Namaste {name}! Show your Member ID {customerId} at Pari Collection, Khairabad. Scratch card {couponCode}: {scratchLink}',
  );
  const [campRewards, setCampRewards] = useState<RewardTier[]>([
    { label: '₹50 OFF on shopping ₹499+', minimumAmount: 499, weight: 50 },
    { label: '₹100 OFF on shopping ₹999+', minimumAmount: 999, weight: 35 },
    { label: '₹150 OFF on shopping ₹1499+', minimumAmount: 1499, weight: 15 },
  ]);
  const [campFeedback, setCampFeedback] = useState('');

  // Settings form state
  const [shopName, setShopName] = useState('');
  const [shopLocation, setShopLocation] = useState('');
  const [shopWhatsapp, setShopWhatsapp] = useState('');
  const [defaultCampaignId, setDefaultCampaignId] = useState('');
  const [settingsMsg, setSettingsMsg] = useState('');
  const [storageMsg, setStorageMsg] = useState('');
  const [togglingStorage, setTogglingStorage] = useState(false);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminOverview(token);
      setData(res);
      setShopName(res.settings.shopName);
      setShopLocation(res.settings.location);
      setShopWhatsapp(res.settings.whatsappNumber);
      setDefaultCampaignId(res.settings.defaultCampaignId);
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      if (msg.toLowerCase().includes('unauthorized')) {
        onLogout();
      }
    } finally {
      setLoading(false);
    }
  }, [token, onLogout]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const filteredCustomers = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.customers.filter((c) => {
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (consentFilter === 'opted-in' && (!c.marketingConsent || c.status === 'OptedOut')) {
        return false;
      }
      if (consentFilter === 'opted-out' && c.marketingConsent && c.status !== 'OptedOut') {
        return false;
      }
      if (!q) return true;
      return (
        c.customerId.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, categoryFilter, consentFilter]);

  const purchaseMatchedCustomers = useMemo(() => {
    if (!data) return [];
    const q = purchaseLookup.trim().toLowerCase();
    if (!q) return data.customers.slice(0, 8);
    return data.customers
      .filter(
        (c) =>
          c.customerId.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q),
      )
      .slice(0, 8);
  }, [data, purchaseLookup]);

  const activeCustomerForPurchase = useMemo(() => {
    if (!data || !selectedPurchaseCustId) return null;
    return data.customers.find((c) => c.customerId === selectedPurchaseCustId) || null;
  }, [data, selectedPurchaseCustId]);

  const activeCouponsForPurchaseCustomer = useMemo(() => {
    if (!data || !selectedPurchaseCustId) return [];
    return data.coupons.filter(
      (cp) => cp.customerId === selectedPurchaseCustId && cp.status === 'Active',
    );
  }, [data, selectedPurchaseCustId]);

  const handleRecordPurchase = async (e: FormEvent) => {
    e.preventDefault();
    setPurchaseFeedback(null);
    if (!selectedPurchaseCustId) {
      setPurchaseFeedback({ type: 'err', msg: 'Please select a registered customer first.' });
      return;
    }
    const amt = Number(saleAmount);
    if (!amt || amt <= 0) {
      setPurchaseFeedback({ type: 'err', msg: 'Enter a valid sale amount greater than ₹0.' });
      return;
    }
    try {
      setSubmittingPurchase(true);
      const res = await api.recordPurchase(token, {
        customerId: selectedPurchaseCustId,
        invoiceNumber: invoiceNumber.trim(),
        purchaseDate,
        saleAmount: amt,
        category: purchaseCategory,
        notes: purchaseNotes.trim(),
        redeemCouponCode: redeemCouponCode || undefined,
      });
      setInvoiceNumber('');
      setSaleAmount('');
      setPurchaseNotes('');
      setRedeemCouponCode('');
      setPurchaseFeedback({
        type: 'ok',
        msg: `Recorded ${res.purchase.transactionId} (${formatInr(amt)})${
          res.redeemedCoupon ? ` and redeemed ${res.redeemedCoupon.couponCode}` : ''
        }.`,
      });
      await fetchOverview();
    } catch (err) {
      setPurchaseFeedback({ type: 'err', msg: (err as Error).message });
    } finally {
      setSubmittingPurchase(false);
    }
  };

  const handleStandaloneRedeem = async (e: FormEvent) => {
    e.preventDefault();
    setVerifyFeedback(null);
    try {
      const amt = verifyBillAmount ? Number(verifyBillAmount) : undefined;
      const redeemed = await api.redeemCoupon(token, verifyCode.trim().toUpperCase(), {
        saleAmount: amt,
        invoiceNumber: verifyInvoice.trim() || undefined,
      });
      setVerifyCode('');
      setVerifyBillAmount('');
      setVerifyInvoice('');
      setVerifyFeedback({
        type: 'ok',
        msg: `Coupon ${redeemed.couponCode} redeemed successfully.`,
      });
      await fetchOverview();
    } catch (err) {
      setVerifyFeedback({ type: 'err', msg: (err as Error).message });
    }
  };

  const handleCreateCampaign = async (e: FormEvent) => {
    e.preventDefault();
    setCampFeedback('');
    try {
      const created = await api.saveCampaign(token, {
        campaignName: campName,
        description: campDesc,
        startDate: campStart,
        endDate: campEnd,
        targetSegment: campSegment,
        messageTemplate: campTemplate,
        rewards: campRewards,
        status: 'Active',
      });
      setCampName('');
      setCampDesc('');
      setCampFeedback(`Campaign ${created.campaignId} saved.`);
      await fetchOverview();
    } catch (err) {
      setCampFeedback((err as Error).message);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsMsg('');
    try {
      await api.updateSettings(token, {
        shopName,
        location: shopLocation,
        whatsappNumber: shopWhatsapp,
        defaultCampaignId,
      });
      setSettingsMsg('Boutique settings saved.');
      await fetchOverview();
    } catch (err) {
      setSettingsMsg((err as Error).message);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'customers', label: 'Customers CRM', icon: Users },
    { id: 'purchases', label: 'Record Sale', icon: ReceiptIndianRupee },
    { id: 'campaigns', label: 'Campaigns & Coupons', icon: Gift },
    { id: 'whatsapp', label: 'WhatsApp Marketing', icon: MessageCircle },
    { id: 'qr', label: 'QR Counter Poster', icon: QrCode },
    { id: 'setup', label: 'Sheets & Security', icon: Database },
  ];

  const activeNavLabel = navItems.find((n) => n.id === tab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-zinc-50 lg:flex">
      {/* Sidebar */}
      <aside className="no-print w-full shrink-0 border-b border-zinc-200 bg-white lg:w-64 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <p className="font-display text-lg font-bold text-zinc-900">Pari Collection</p>
            <p className="text-xs text-zinc-500">Staff CRM Workspace</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:text-red-700 lg:hidden"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#D4007F] text-white'
                    : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-zinc-200 p-4 lg:block">
          <button
            type="button"
            onClick={onNavigateHome}
            className="mb-2 w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            View Public Boutique
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        {/* Top Breadcrumb Bar */}
        <header className="no-print flex items-center justify-between gap-4 border-b border-zinc-200 bg-white px-5 py-3.5 sm:px-8">
          <div className="text-sm text-zinc-500">
            <span>Pari CRM</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-zinc-900">{activeNavLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('purchases')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4007F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B8006E] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Sale</span>
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-6xl p-4 sm:p-8">
          {error && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
              {error}
            </div>
          )}

          {loading && !data ? (
            <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-sm text-zinc-500">
              Loading Pari Collection CRM data...
            </div>
          ) : (
            data && (
              <>
                {/* TAB 1: OVERVIEW */}
                {tab === 'overview' && (
                  <div className="space-y-8">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {[
                        {
                          label: 'Total Registered Customers',
                          value: data.metrics.totalCustomers,
                          sub: `${data.metrics.newCustomers} new members`,
                        },
                        {
                          label: 'Total Sales Revenue',
                          value: formatInr(data.metrics.totalSales),
                          sub: `${data.metrics.totalTransactions} recorded bills`,
                        },
                        {
                          label: 'Repeat Customers',
                          value: data.metrics.repeatCustomers,
                          sub: '2+ store purchases',
                        },
                        {
                          label: 'Marketing Opt-Ins',
                          value: data.metrics.marketingConsentCount,
                          sub: 'WhatsApp promotional consent',
                        },
                        {
                          label: 'Active Scratch Coupons',
                          value: data.metrics.activeCoupons,
                          sub: `${data.metrics.redeemedCoupons} redeemed · ${data.metrics.expiredCoupons} expired`,
                        },
                        {
                          label: 'Active Campaigns',
                          value: data.campaigns.filter((c) => c.status === 'Active').length,
                          sub: `${data.messageLogs.length} WhatsApp logs`,
                        },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="rounded-xl border border-zinc-200 bg-white p-5"
                        >
                          <p className="text-xs font-medium text-zinc-500">{kpi.label}</p>
                          <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 tabular-nums">
                            {kpi.value}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">{kpi.sub}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      {/* Recent Customers */}
                      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
                        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
                          <h2 className="text-sm font-semibold text-zinc-900">
                            Recent Registrations
                          </h2>
                          <button
                            type="button"
                            onClick={() => setTab('customers')}
                            className="text-xs font-semibold text-[#D4007F] hover:underline"
                          >
                            View All
                          </button>
                        </div>
                        {data.customers.length === 0 ? (
                          <div className="p-8 text-center text-xs text-zinc-500">
                            No customers registered yet. Share your QR Counter Poster or test /register.
                          </div>
                        ) : (
                          <div className="divide-y divide-zinc-100">
                            {data.customers.slice(0, 6).map((c) => (
                              <div
                                key={c.customerId}
                                className="flex items-center justify-between px-5 py-3 text-sm"
                              >
                                <div>
                                  <p className="font-semibold text-zinc-900">{c.name}</p>
                                  <p className="font-mono text-xs text-zinc-500">
                                    {c.customerId} · +91 {c.phone}
                                  </p>
                                </div>
                                <span className="text-xs text-zinc-500">{c.category}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Recent Purchases */}
                      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
                        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
                          <h2 className="text-sm font-semibold text-zinc-900">
                            Recent Purchases
                          </h2>
                          <button
                            type="button"
                            onClick={() => setTab('purchases')}
                            className="text-xs font-semibold text-[#D4007F] hover:underline"
                          >
                            Record Sale
                          </button>
                        </div>
                        {data.purchases.length === 0 ? (
                          <div className="p-8 text-center text-xs text-zinc-500">
                            No purchases recorded yet.
                          </div>
                        ) : (
                          <div className="divide-y divide-zinc-100">
                            {data.purchases.slice(0, 6).map((p) => (
                              <div
                                key={p.transactionId}
                                className="flex items-center justify-between px-5 py-3 text-sm"
                              >
                                <div>
                                  <p className="font-mono font-semibold text-zinc-900">
                                    {p.customerId} · {p.transactionId}
                                  </p>
                                  <p className="text-xs text-zinc-500">
                                    {p.purchaseDate} · {p.category}
                                  </p>
                                </div>
                                <p className="font-mono font-bold text-zinc-900 tabular-nums">
                                  {formatInr(p.saleAmount)}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: CUSTOMERS CRM */}
                {tab === 'customers' && (
                  <div className="space-y-5">
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center">
                      <div className="relative flex-1">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search by PARI-ID, Name, Mobile, or City..."
                          className="w-full rounded-lg border border-zinc-300 py-2 pr-3 pl-9 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={categoryFilter}
                          onChange={(e) =>
                            setCategoryFilter(e.target.value as 'All' | CustomerCategory)
                          }
                          aria-label="Filter by customer category"
                          className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-800"
                        >
                          <option value="All">All Categories</option>
                          <option value="New Customer">New Customer</option>
                          <option value="Regular Customer">Regular Customer</option>
                          <option value="VIP Customer">VIP Customer</option>
                          <option value="Inactive Customer">Inactive Customer</option>
                        </select>

                        <select
                          value={consentFilter}
                          onChange={(e) =>
                            setConsentFilter(
                              e.target.value as 'all' | 'opted-in' | 'opted-out',
                            )
                          }
                          aria-label="Filter by marketing consent"
                          className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-800"
                        >
                          <option value="all">All Consent States</option>
                          <option value="opted-in">Opted-In Only</option>
                          <option value="opted-out">Opted-Out / Non-Marketing</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => api.downloadCustomersCsv(token)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Export CSV</span>
                        </button>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Customer ID</th>
                              <th className="px-4 py-3 font-semibold">Name</th>
                              <th className="px-4 py-3 font-semibold">WhatsApp</th>
                              <th className="px-4 py-3 font-semibold">Reg. Date</th>
                              <th className="px-4 py-3 text-right font-semibold">Visits</th>
                              <th className="px-4 py-3 text-right font-semibold">Total Spend</th>
                              <th className="px-4 py-3 font-semibold">Last Purchase</th>
                              <th className="px-4 py-3 font-semibold">Marketing</th>
                              <th className="px-4 py-3 font-semibold">Category</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {filteredCustomers.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={9}
                                  className="px-4 py-10 text-center text-sm text-zinc-500"
                                >
                                  No customers match your current filters.
                                </td>
                              </tr>
                            ) : (
                              filteredCustomers.map((c) => (
                                <tr
                                  key={c.customerId}
                                  onClick={() => setSelectedCustomer(c)}
                                  className="cursor-pointer transition-colors hover:bg-pink-50/40"
                                >
                                  <td className="px-4 py-3 font-mono font-semibold text-[#D4007F] tabular-nums">
                                    {c.customerId}
                                  </td>
                                  <td className="px-4 py-3 font-medium text-zinc-900">{c.name}</td>
                                  <td className="px-4 py-3 font-mono text-zinc-700 tabular-nums">
                                    +91 {c.phone}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-zinc-500 tabular-nums">
                                    {c.registrationDate.slice(0, 10)}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono text-zinc-900 tabular-nums">
                                    {c.totalPurchases}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                                    {formatInr(c.totalPurchaseAmount)}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-zinc-500 tabular-nums">
                                    {c.lastPurchaseDate || '—'}
                                  </td>
                                  <td className="px-4 py-3 text-zinc-700">
                                    {c.marketingConsent && c.status !== 'OptedOut'
                                      ? 'Opted-In'
                                      : 'No'}
                                  </td>
                                  <td className="px-4 py-3 font-medium text-zinc-800">
                                    {c.category}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Customer Detail Drawer/Modal */}
                    {selectedCustomer && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                        <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6">
                          <div className="flex items-start justify-between border-b border-zinc-100 pb-4">
                            <div>
                              <p className="font-mono text-xs font-semibold text-[#D4007F]">
                                {selectedCustomer.customerId}
                              </p>
                              <h3 className="font-display text-xl font-bold text-zinc-900">
                                {selectedCustomer.name}
                              </h3>
                              <p className="mt-0.5 text-xs text-zinc-500">
                                +91 {selectedCustomer.phone} · {selectedCustomer.city || 'Sitapur'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedCustomer(null)}
                              className="rounded-lg border border-zinc-200 px-3 py-1 text-xs font-semibold text-zinc-700"
                            >
                              Close
                            </button>
                          </div>

                          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                            <div className="rounded-lg border border-zinc-200 p-3">
                              <p className="text-[11px] text-zinc-500">Visits</p>
                              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                                {selectedCustomer.totalPurchases}
                              </p>
                            </div>
                            <div className="rounded-lg border border-zinc-200 p-3">
                              <p className="text-[11px] text-zinc-500">Lifetime Spend</p>
                              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                                {formatInr(selectedCustomer.totalPurchaseAmount)}
                              </p>
                            </div>
                            <div className="rounded-lg border border-zinc-200 p-3">
                              <p className="text-[11px] text-zinc-500">Segment</p>
                              <p className="mt-0.5 text-xs font-semibold text-zinc-900">
                                {selectedCustomer.category}
                              </p>
                            </div>
                          </div>

                          <div className="mt-5">
                            <h4 className="text-xs font-semibold text-zinc-700 uppercase">
                              Customer Coupons
                            </h4>
                            <div className="mt-2 space-y-2">
                              {data.coupons
                                .filter((cp) => cp.customerId === selectedCustomer.customerId)
                                .map((cp) => (
                                  <div
                                    key={cp.couponCode}
                                    className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs"
                                  >
                                    <div>
                                      <p className="font-mono font-semibold text-zinc-900">
                                        {cp.couponCode}
                                      </p>
                                      <p className="text-zinc-600">{cp.reward}</p>
                                    </div>
                                    <span className="font-semibold text-zinc-700">{cp.status}</span>
                                  </div>
                                ))}
                            </div>
                          </div>

                          <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPurchaseCustId(selectedCustomer.customerId);
                                setSelectedCustomer(null);
                                setTab('purchases');
                              }}
                              className="rounded-lg bg-[#D4007F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B8006E]"
                            >
                              Record Purchase for Member
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.updateCustomerConsent(
                                  token,
                                  selectedCustomer.customerId,
                                  !(selectedCustomer.marketingConsent && selectedCustomer.status !== 'OptedOut'),
                                );
                                await fetchOverview();
                                setSelectedCustomer(null);
                              }}
                              className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-700"
                            >
                              {selectedCustomer.marketingConsent &&
                              selectedCustomer.status !== 'OptedOut'
                                ? 'Mark Opted-Out'
                                : 'Opt-In Marketing'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: PURCHASE / SALE ENTRY */}
                {tab === 'purchases' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <section className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-5">
                      <h2 className="text-base font-semibold text-zinc-900">
                        Record Store Purchase
                      </h2>
                      <p className="mt-1 text-xs text-zinc-500">
                        Verified by shop staff at billing. Never overwrites prior bills.
                      </p>

                      <form onSubmit={handleRecordPurchase} className="mt-5 space-y-4">
                        {purchaseFeedback && (
                          <div
                            className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                              purchaseFeedback.type === 'ok'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-red-200 bg-red-50 text-red-800'
                            }`}
                          >
                            {purchaseFeedback.msg}
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-zinc-700">
                            Find Customer (PARI-ID, Name, or Mobile)
                          </label>
                          <input
                            type="text"
                            value={purchaseLookup}
                            onChange={(e) => setPurchaseLookup(e.target.value)}
                            placeholder="Search PARI-000001 or 98..."
                            className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
                          />
                          <div className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-zinc-200 p-1.5">
                            {purchaseMatchedCustomers.length === 0 ? (
                              <p className="p-2 text-xs text-zinc-500">No matching customers.</p>
                            ) : (
                              purchaseMatchedCustomers.map((c) => (
                                <button
                                  key={c.customerId}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPurchaseCustId(c.customerId);
                                    setRedeemCouponCode('');
                                  }}
                                  className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs ${
                                    selectedPurchaseCustId === c.customerId
                                      ? 'bg-[#D4007F] text-white'
                                      : 'hover:bg-zinc-100 text-zinc-800'
                                  }`}
                                >
                                  <span>
                                    <strong className="font-mono">{c.customerId}</strong> · {c.name}
                                  </span>
                                  <span className="font-mono">+91 {c.phone}</span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>

                        {activeCustomerForPurchase && (
                          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
                            <p className="font-semibold text-zinc-900">
                              Selected: {activeCustomerForPurchase.name} (
                              <span className="font-mono">{activeCustomerForPurchase.customerId}</span>
                              )
                            </p>
                            <p className="mt-0.5 text-zinc-600">
                              Visits: {activeCustomerForPurchase.totalPurchases} · Lifetime:{' '}
                              {formatInr(activeCustomerForPurchase.totalPurchaseAmount)} ·{' '}
                              {activeCustomerForPurchase.category}
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Actual Sale Amount (₹) *
                            </label>
                            <input
                              type="number"
                              min="1"
                              required
                              value={saleAmount}
                              onChange={(e) => setSaleAmount(e.target.value)}
                              placeholder="1250"
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Purchase Date *
                            </label>
                            <input
                              type="date"
                              required
                              value={purchaseDate}
                              onChange={(e) => setPurchaseDate(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Invoice / Receipt #
                            </label>
                            <input
                              type="text"
                              value={invoiceNumber}
                              onChange={(e) => setInvoiceNumber(e.target.value)}
                              placeholder="INV-2026-01"
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Category
                            </label>
                            <select
                              value={purchaseCategory}
                              onChange={(e) => setPurchaseCategory(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
                            >
                              <option value="Kurtis & Sets">Kurtis &amp; Sets</option>
                              <option value="Suits & Dress Material">Suits &amp; Dress Material</option>
                              <option value="Sarees">Sarees</option>
                              <option value="Lehenga & Bridal">Lehenga &amp; Bridal</option>
                              <option value="Dupattas & Stoles">Dupattas &amp; Stoles</option>
                              <option value="Western & Fusion">Western &amp; Fusion</option>
                              <option value="Accessories">Accessories</option>
                            </select>
                          </div>
                        </div>

                        {activeCouponsForPurchaseCustomer.length > 0 && (
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Redeem Active Scratch Coupon (Optional)
                            </label>
                            <select
                              value={redeemCouponCode}
                              onChange={(e) => setRedeemCouponCode(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900"
                            >
                              <option value="">Do not redeem a coupon</option>
                              {activeCouponsForPurchaseCustomer.map((cp) => (
                                <option key={cp.couponCode} value={cp.couponCode}>
                                  {cp.couponCode} — {cp.reward} (Min ₹{cp.minimumAmount})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-zinc-700">
                            Notes (Optional)
                          </label>
                          <input
                            type="text"
                            value={purchaseNotes}
                            onChange={(e) => setPurchaseNotes(e.target.value)}
                            placeholder="Festive silk suit, alteration notes..."
                            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submittingPurchase}
                          className="w-full rounded-lg bg-[#D4007F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#B8006E] disabled:opacity-60"
                        >
                          {submittingPurchase ? 'Recording...' : 'Save Purchase Transaction'}
                        </button>
                      </form>
                    </section>

                    {/* Transaction Ledger */}
                    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-7">
                      <div className="border-b border-zinc-200 px-5 py-3.5">
                        <h3 className="text-sm font-semibold text-zinc-900">
                          Purchase &amp; Sale Ledger ({data.purchases.length})
                        </h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Txn ID</th>
                              <th className="px-4 py-3 font-semibold">Customer</th>
                              <th className="px-4 py-3 font-semibold">Date</th>
                              <th className="px-4 py-3 font-semibold">Invoice</th>
                              <th className="px-4 py-3 font-semibold">Category</th>
                              <th className="px-4 py-3 text-right font-semibold">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {data.purchases.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={6}
                                  className="px-4 py-10 text-center text-sm text-zinc-500"
                                >
                                  No transactions recorded yet.
                                </td>
                              </tr>
                            ) : (
                              data.purchases.map((p) => (
                                <tr key={p.transactionId} className="hover:bg-zinc-50">
                                  <td className="px-4 py-3 font-mono font-medium text-zinc-900">
                                    {p.transactionId}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-[#D4007F]">
                                    {p.customerId}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-zinc-500">
                                    {p.purchaseDate}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-zinc-700">
                                    {p.invoiceNumber || '—'}
                                  </td>
                                  <td className="px-4 py-3 text-zinc-700">
                                    {p.category}
                                    {p.redeemedCouponCode ? ` · ${p.redeemedCouponCode}` : ''}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                                    {formatInr(p.saleAmount)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                )}

                {/* TAB 4: CAMPAIGNS & COUPONS */}
                {tab === 'campaigns' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      {/* Create Campaign Form */}
                      <section className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-7">
                        <div className="flex items-center gap-2">
                          <Megaphone className="h-4 w-4 text-[#D4007F]" />
                          <h2 className="text-base font-semibold text-zinc-900">
                            Create Marketing Campaign &amp; Scratch Tiers
                          </h2>
                        </div>

                        <form onSubmit={handleCreateCampaign} className="mt-4 space-y-4">
                          {campFeedback && (
                            <p className="text-xs font-semibold text-[#D4007F]">{campFeedback}</p>
                          )}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700">
                                Campaign Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={campName}
                                onChange={(e) => setCampName(e.target.value)}
                                placeholder="e.g. Eid Festive Collection"
                                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700">
                                Target Segment
                              </label>
                              <select
                                value={campSegment}
                                onChange={(e) =>
                                  setCampSegment(
                                    e.target.value as CampaignRecord['targetSegment'],
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                              >
                                <option value="All Opted-In">All Opted-In</option>
                                <option value="New Customer">New Customer</option>
                                <option value="Regular Customer">Regular Customer</option>
                                <option value="VIP Customer">VIP Customer</option>
                                <option value="Inactive Customer">Inactive Customer</option>
                                <option value="Birthday Month">Birthday Month</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700">
                                Start Date
                              </label>
                              <input
                                type="date"
                                value={campStart}
                                onChange={(e) => setCampStart(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700">
                                End Date (Coupon Expiry)
                              </label>
                              <input
                                type="date"
                                value={campEnd}
                                onChange={(e) => setCampEnd(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Description
                            </label>
                            <input
                              type="text"
                              value={campDesc}
                              onChange={(e) => setCampDesc(e.target.value)}
                              placeholder="Festive kurtis & bridal collection launch"
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              WhatsApp Message Template
                            </label>
                            <textarea
                              rows={2}
                              value={campTemplate}
                              onChange={(e) => setCampTemplate(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-zinc-300 p-2.5 text-xs"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-zinc-700">
                                Scratch Reward Tiers (Label · Min Bill ₹ · Weight %)
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setCampRewards((prev) => [
                                    ...prev,
                                    { label: 'Special Gift', minimumAmount: 999, weight: 10 },
                                  ])
                                }
                                className="text-xs font-semibold text-[#D4007F]"
                              >
                                + Add Tier
                              </button>
                            </div>
                            <div className="mt-2 space-y-2">
                              {campRewards.map((tier, idx) => (
                                <div key={idx} className="grid grid-cols-12 gap-2">
                                  <input
                                    type="text"
                                    value={tier.label}
                                    onChange={(e) => {
                                      const next = [...campRewards];
                                      next[idx] = { ...next[idx], label: e.target.value };
                                      setCampRewards(next);
                                    }}
                                    className="col-span-6 rounded border border-zinc-300 px-2.5 py-1.5 text-xs"
                                    placeholder="Reward label"
                                  />
                                  <input
                                    type="number"
                                    value={tier.minimumAmount}
                                    onChange={(e) => {
                                      const next = [...campRewards];
                                      next[idx] = {
                                        ...next[idx],
                                        minimumAmount: Number(e.target.value),
                                      };
                                      setCampRewards(next);
                                    }}
                                    className="col-span-3 rounded border border-zinc-300 px-2.5 py-1.5 font-mono text-xs"
                                    placeholder="Min ₹"
                                  />
                                  <input
                                    type="number"
                                    value={tier.weight}
                                    onChange={(e) => {
                                      const next = [...campRewards];
                                      next[idx] = {
                                        ...next[idx],
                                        weight: Number(e.target.value),
                                      };
                                      setCampRewards(next);
                                    }}
                                    className="col-span-3 rounded border border-zinc-300 px-2.5 py-1.5 font-mono text-xs"
                                    placeholder="Weight"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>

                          <button
                            type="submit"
                            className="rounded-lg bg-[#D4007F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#B8006E]"
                          >
                            Save Campaign
                          </button>
                        </form>
                      </section>

                      {/* Counter Coupon Redemption Tool */}
                      <section className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-5">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <h2 className="text-base font-semibold text-zinc-900">
                            Redeem Coupon at Counter
                          </h2>
                        </div>
                        <p className="mt-1 text-xs text-zinc-500">
                          Verify and mark a customer’s coupon as one-time redeemed.
                        </p>

                        <form onSubmit={handleStandaloneRedeem} className="mt-4 space-y-3">
                          {verifyFeedback && (
                            <div
                              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                                verifyFeedback.type === 'ok'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-red-200 bg-red-50 text-red-800'
                              }`}
                            >
                              {verifyFeedback.msg}
                            </div>
                          )}
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Coupon Code *
                            </label>
                            <input
                              type="text"
                              required
                              value={verifyCode}
                              onChange={(e) => setVerifyCode(e.target.value)}
                              placeholder="PARI-XXXXXX"
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm uppercase"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700">
                                Bill Amount (₹)
                              </label>
                              <input
                                type="number"
                                value={verifyBillAmount}
                                onChange={(e) => setVerifyBillAmount(e.target.value)}
                                placeholder="999"
                                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-zinc-700">
                                Invoice #
                              </label>
                              <input
                                type="text"
                                value={verifyInvoice}
                                onChange={(e) => setVerifyInvoice(e.target.value)}
                                placeholder="Optional"
                                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                              />
                            </div>
                          </div>
                          <button
                            type="submit"
                            className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800"
                          >
                            Verify &amp; Mark One-Time Redeemed
                          </button>
                        </form>
                      </section>
                    </div>

                    {/* Campaigns & Coupons Tables */}
                    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
                      <div className="border-b border-zinc-200 px-5 py-3.5">
                        <h3 className="text-sm font-semibold text-zinc-900">
                          Issued Scratch Card Coupons ({data.coupons.length})
                        </h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Coupon Code</th>
                              <th className="px-4 py-3 font-semibold">Customer ID</th>
                              <th className="px-4 py-3 font-semibold">Campaign</th>
                              <th className="px-4 py-3 font-semibold">Pre-Assigned Reward</th>
                              <th className="px-4 py-3 font-semibold">Min Bill</th>
                              <th className="px-4 py-3 font-semibold">Expiry</th>
                              <th className="px-4 py-3 font-semibold">Scratched</th>
                              <th className="px-4 py-3 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {data.coupons.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="px-4 py-8 text-center text-zinc-500">
                                  No coupons issued yet.
                                </td>
                              </tr>
                            ) : (
                              data.coupons.map((cp) => (
                                <tr key={cp.couponCode}>
                                  <td className="px-4 py-3 font-mono font-semibold text-[#D4007F]">
                                    {cp.couponCode}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-zinc-800">
                                    {cp.customerId}
                                  </td>
                                  <td className="px-4 py-3 text-zinc-700">{cp.campaignName}</td>
                                  <td className="px-4 py-3 font-medium text-zinc-900">
                                    {cp.reward}
                                  </td>
                                  <td className="px-4 py-3 font-mono tabular-nums">
                                    ₹{cp.minimumAmount}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-zinc-500">
                                    {cp.expiryDate}
                                  </td>
                                  <td className="px-4 py-3 text-zinc-600">
                                    {cp.scratched ? 'Yes' : 'Unscratched'}
                                  </td>
                                  <td className="px-4 py-3 font-semibold text-zinc-900">
                                    {cp.status}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 5: WHATSAPP MARKETING */}
                {tab === 'whatsapp' && (
                  <WhatsAppStudio
                    token={token}
                    customers={data.customers}
                    coupons={data.coupons}
                    campaigns={data.campaigns}
                    messageLogs={data.messageLogs}
                    publicBaseUrl={data.settings.publicBaseUrl}
                    onRefresh={fetchOverview}
                  />
                )}

                {/* TAB 6: QR COUNTER POSTER */}
                {tab === 'qr' && (
                  <QrCounterStudio
                    settings={data.settings}
                    onSaveBaseUrl={async (url) => {
                      await api.updateSettings(token, { publicBaseUrl: url });
                      await fetchOverview();
                    }}
                  />
                )}

                {/* TAB 7: SHEETS, SETTINGS & AUDIT LOGS */}
                {tab === 'setup' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      {/* Boutique Settings */}
                      <section className="rounded-xl border border-zinc-200 bg-white p-6">
                        <h2 className="text-base font-semibold text-zinc-900">
                          Boutique &amp; Default Campaign Settings
                        </h2>
                        <form onSubmit={handleSaveSettings} className="mt-4 space-y-3">
                          {settingsMsg && (
                            <p className="text-xs font-semibold text-[#D4007F]">{settingsMsg}</p>
                          )}
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Business Name
                            </label>
                            <input
                              type="text"
                              value={shopName}
                              onChange={(e) => setShopName(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Store Location
                            </label>
                            <input
                              type="text"
                              value={shopLocation}
                              onChange={(e) => setShopLocation(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Boutique WhatsApp Number (10 digits)
                            </label>
                            <input
                              type="tel"
                              value={shopWhatsapp}
                              onChange={(e) => setShopWhatsapp(e.target.value)}
                              placeholder="9876543210"
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-zinc-700">
                              Default Registration Welcome Campaign
                            </label>
                            <select
                              value={defaultCampaignId}
                              onChange={(e) => setDefaultCampaignId(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                            >
                              {data.campaigns.map((c) => (
                                <option key={c.campaignId} value={c.campaignId}>
                                  {c.campaignName} ({c.campaignId})
                                </option>
                              ))}
                            </select>
                          </div>
                          <button
                            type="submit"
                            className="rounded-lg bg-[#D4007F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#B8006E]"
                          >
                            Save Boutique Settings
                          </button>
                        </form>
                      </section>

                      {/* Database & Google Sheets Status */}
                      <section className="rounded-xl border border-zinc-200 bg-white p-6">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-emerald-600" />
                          <h2 className="text-base font-semibold text-zinc-900">
                            Database Storage Mode
                          </h2>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-zinc-600">
                          Active Mode:{' '}
                          <strong className="text-zinc-900">
                            {data.gasBridge.configured
                              ? 'Connected to Google Sheets (Apps Script)'
                              : 'Built-In Express Database (data/pari-crm-db.json)'}
                          </strong>
                        </p>
                        {storageMsg && (
                          <p className="mt-2 text-xs font-medium text-[#D4007F]">{storageMsg}</p>
                        )}
                        {data.gasBridge.lastSyncError && (
                          <p className="mt-1 text-xs text-red-700">
                            Last sync notice: {data.gasBridge.lastSyncError}
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={togglingStorage}
                            onClick={async () => {
                              setStorageMsg('');
                              setTogglingStorage(true);
                              try {
                                const nextMode = !data.gasBridge.configured;
                                await api.setStorageMode(token, nextMode);
                                await fetchOverview();
                                setStorageMsg(
                                  nextMode
                                    ? 'Switched to Google Sheets Bridge.'
                                    : 'Switched to Built-In Express Database.',
                                );
                              } catch (err) {
                                setStorageMsg((err as Error).message);
                              } finally {
                                setTogglingStorage(false);
                              }
                            }}
                            className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:border-[#FF0099] hover:text-[#D4007F] disabled:opacity-60"
                          >
                            {togglingStorage
                              ? 'Checking connection...'
                              : data.gasBridge.configured
                                ? 'Switch to Built-In Express Database'
                                : 'Test & Connect Google Sheets Bridge'}
                          </button>
                        </div>
                        <div className="mt-4 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-700">
                          <p className="font-semibold text-zinc-900">
                            7-Sheet Database Structure (apps-script/Code.gs):
                          </p>
                          <p className="font-mono text-[11px] leading-relaxed">
                            Customers · Purchases · Coupons · Campaigns · MessageLogs · Settings ·
                            AuditLogs
                          </p>
                          <p className="pt-1 text-zinc-600">
                            Everything works immediately using the Built-In Express Database. You
                            can export customers to CSV anytime or enable Google Sheets later once
                            your Apps Script Web App is ready.
                          </p>
                        </div>
                      </section>
                    </div>

                    {/* Audit Logs */}
                    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
                      <div className="border-b border-zinc-200 px-5 py-3.5">
                        <h3 className="text-sm font-semibold text-zinc-900">
                          Security &amp; Admin Audit Logs ({data.auditLogs.length})
                        </h3>
                      </div>
                      <div className="max-h-72 overflow-y-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                              <th className="px-4 py-2.5 font-semibold">Actor</th>
                              <th className="px-4 py-2.5 font-semibold">Action</th>
                              <th className="px-4 py-2.5 font-semibold">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {data.auditLogs.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                                  No audit entries recorded yet.
                                </td>
                              </tr>
                            ) : (
                              data.auditLogs.map((log) => (
                                <tr key={log.auditId}>
                                  <td className="px-4 py-2.5 font-mono text-zinc-500">
                                    {log.timestamp.replace('T', ' ').slice(0, 19)}
                                  </td>
                                  <td className="px-4 py-2.5 text-zinc-800">{log.actor}</td>
                                  <td className="px-4 py-2.5 font-mono font-semibold text-zinc-900">
                                    {log.action}
                                  </td>
                                  <td className="px-4 py-2.5 text-zinc-600">{log.details}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                )}
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
