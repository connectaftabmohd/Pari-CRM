import { useMemo, useState } from 'react';
import { ExternalLink, Gift, Info, MessageCircle, UserX } from 'lucide-react';
import { api } from '../../api';
import type { CampaignRecord, CouponRecord, CustomerEnriched, MessageLogRecord } from '../../types';

interface WhatsAppStudioProps {
  token: string;
  customers: CustomerEnriched[];
  coupons: CouponRecord[];
  campaigns: CampaignRecord[];
  messageLogs: MessageLogRecord[];
  publicBaseUrl: string;
  onRefresh: () => Promise<void>;
}

const TEMPLATES: Record<string, string> = {
  new_collection:
    'Namaste {name}! Fresh arrivals have landed at Pari Collection, Khairabad. Show your Member ID {customerId} on your next visit & check your active reward: {scratchLink}',
  weekly_offer:
    'Pari Friday Fashion Offer! Hi {name} (ID: {customerId}), unlock your boutique reward {couponCode} valid till {expiry}: {scratchLink}',
  birthday:
    'Happy Birthday {name}! Wishing you a joyful year from Pari Collection, Khairabad. Celebrate with your special club reward ({couponCode}): {scratchLink}',
  repeat_coupon:
    'We miss seeing you at Pari Collection, {name}! Bring your Member ID {customerId} & use coupon {couponCode} before {expiry}: {scratchLink}',
  scratch_link:
    'Namaste {name}! Your Pari Collection Scratch Card ({couponCode}) is waiting! Tap to scratch & reveal: {scratchLink} (Valid till {expiry}).',
};

export function WhatsAppStudio({
  token,
  customers,
  coupons,
  campaigns,
  messageLogs,
  publicBaseUrl,
  onRefresh,
}: WhatsAppStudioProps) {
  const [segment, setSegment] = useState<string>('All Opted-In');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    campaigns[0]?.campaignId || 'CAMP-001',
  );
  const [templateKey, setTemplateKey] = useState<string>('scratch_link');
  const [messageText, setMessageText] = useState<string>(TEMPLATES.scratch_link);
  const [busyId, setBusyId] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');

  const origin =
    publicBaseUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');

  const optedInCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (!c.marketingConsent || c.status === 'OptedOut') return false;
      if (segment === 'All Opted-In') return true;
      if (segment === 'Birthday Month') {
        return Boolean(c.birthday && c.birthday.slice(5, 7) === currentMonth);
      }
      return c.category === segment;
    });
  }, [customers, segment, currentMonth]);

  const optedOutCustomers = useMemo(
    () => customers.filter((c) => !c.marketingConsent || c.status === 'OptedOut'),
    [customers],
  );

  const getCustomerCoupon = (customerId: string): CouponRecord | undefined => {
    return (
      coupons.find(
        (cp) =>
          cp.customerId === customerId &&
          cp.campaignId === selectedCampaignId &&
          cp.status === 'Active',
      ) ||
      coupons.find((cp) => cp.customerId === customerId && cp.status === 'Active')
    );
  };

  const renderPersonalized = (c: CustomerEnriched, coupon?: CouponRecord): string => {
    const code = coupon?.couponCode || 'CLUB-MEMBER';
    const scratchLink = coupon ? `${origin}/scratch/${coupon.couponCode}` : `${origin}/register`;
    const expiry = coupon?.expiryDate || 'End of Month';
    return messageText
      .replace(/\{name\}/g, c.name)
      .replace(/\{customerId\}/g, c.customerId)
      .replace(/\{couponCode\}/g, code)
      .replace(/\{scratchLink\}/g, scratchLink)
      .replace(/\{expiry\}/g, expiry);
  };

  const handleTemplateChange = (key: string) => {
    setTemplateKey(key);
    if (key === 'campaign') {
      const camp = campaigns.find((c) => c.campaignId === selectedCampaignId);
      if (camp?.messageTemplate) setMessageText(camp.messageTemplate);
    } else if (TEMPLATES[key]) {
      setMessageText(TEMPLATES[key]);
    }
  };

  const handleLogWhatsAppClick = async (c: CustomerEnriched) => {
    setStatusMsg('');
    try {
      setBusyId(c.customerId);
      await api.logWhatsAppMessage(token, {
        customerId: c.customerId,
        campaignId: selectedCampaignId,
        messageType: templateKey,
      });
      await onRefresh();
    } catch (err) {
      setStatusMsg((err as Error).message);
    } finally {
      setBusyId('');
    }
  };

  const handleIssueCoupon = async (customerId: string) => {
    setStatusMsg('');
    try {
      setBusyId(customerId);
      await api.issueCampaignCoupon(token, customerId, selectedCampaignId);
      await onRefresh();
      setStatusMsg(`Issued campaign scratch card to ${customerId}.`);
    } catch (err) {
      setStatusMsg((err as Error).message);
    } finally {
      setBusyId('');
    }
  };

  const handleToggleOptOut = async (customerId: string, consent: boolean) => {
    try {
      setBusyId(customerId);
      await api.updateCustomerConsent(token, customerId, consent);
      await onRefresh();
    } catch (err) {
      setStatusMsg((err as Error).message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Honest Free-Tier WhatsApp Limitation Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D4007F]" />
        <div>
          <p className="font-semibold text-zinc-900">
            Free WhatsApp Click-to-Chat Workflow (Policy Compliant)
          </p>
          <p className="mt-1">
            The standard WhatsApp Business App does not permit unrestricted automated bulk blasts.
            Clicking <strong>Open WhatsApp</strong> opens an individual pre-filled chat for each
            opted-in customer so staff can review and press Send safely without risking account bans.
          </p>
        </div>
      </div>

      {/* Composer & Filters */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Target Opted-In Segment
            </label>
            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
            >
              <option value="All Opted-In">All Opted-In Customers</option>
              <option value="New Customer">New Customers</option>
              <option value="Regular Customer">Regular Customers</option>
              <option value="VIP Customer">VIP Customers</option>
              <option value="Inactive Customer">Inactive / No Recent Visit</option>
              <option value="Birthday Month">Birthday This Month</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Active Campaign
            </label>
            <select
              value={selectedCampaignId}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
            >
              {campaigns.map((camp) => (
                <option key={camp.campaignId} value={camp.campaignId}>
                  {camp.campaignName} ({camp.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Message Template
            </label>
            <select
              value={templateKey}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
            >
              <option value="scratch_link">Scratch Card Link</option>
              <option value="new_collection">New Collection Alert</option>
              <option value="weekly_offer">Weekly Shopping Offer</option>
              <option value="birthday">Birthday Greetings</option>
              <option value="repeat_coupon">Repeat Shopping Coupon</option>
              <option value="campaign">Selected Campaign Template</option>
            </select>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-semibold text-zinc-700">
            Personalized Template (placeholders: {'{name}'}, {'{customerId}'}, {'{couponCode}'},{' '}
            {'{scratchLink}'}, {'{expiry}'})
          </label>
          <textarea
            rows={3}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-zinc-300 p-3 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
          />
        </div>

        {statusMsg && (
          <p className="mt-2 text-xs font-medium text-[#D4007F]">{statusMsg}</p>
        )}
      </div>

      {/* Eligible Opted-In Customers */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-zinc-900">
            Eligible Opted-In Recipients ({optedInCustomers.length})
          </h3>
          <span className="text-xs text-zinc-500">
            Logged Messages: {messageLogs.length}
          </span>
        </div>

        {optedInCustomers.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No opted-in customers match the selected segment.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {optedInCustomers.map((c) => {
              const coupon = getCustomerCoupon(c.customerId);
              const preview = renderPersonalized(c, coupon);
              return (
                <div
                  key={c.customerId}
                  className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="font-mono font-semibold text-zinc-900">
                        {c.customerId}
                      </span>
                      <span className="text-sm font-semibold text-zinc-900">{c.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">+91 {c.phone}</span>
                      <span aria-hidden="true">·</span>
                      <span>{c.category}</span>
                      {coupon && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#D4007F]">{coupon.couponCode}</span>
                        </>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">{preview}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!coupon && (
                      <button
                        type="button"
                        disabled={busyId === c.customerId}
                        onClick={() => handleIssueCoupon(c.customerId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:border-[#FF0099] hover:text-[#D4007F] whitespace-nowrap"
                      >
                        <Gift className="h-3.5 w-3.5" />
                        <span>Issue Card</span>
                      </button>
                    )}

                    <a
                      href={`https://wa.me/91${c.phone}?text=${encodeURIComponent(preview)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleLogWhatsAppClick(c)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Open WhatsApp</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>

                    <button
                      type="button"
                      title="Opt customer out of promotional messages"
                      disabled={busyId === c.customerId}
                      onClick={() => handleToggleOptOut(c.customerId, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-zinc-600 hover:border-red-300 hover:text-red-700 whitespace-nowrap"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      <span>Opt Out</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Opt-Out Suppression List */}
      {optedOutCustomers.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-zinc-900">
            Suppressed / Non-Opted-In List ({optedOutCustomers.length})
          </h3>
          <p className="mt-1 text-xs text-zinc-500">
            Promotional WhatsApp messages are strictly blocked for customers below.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {optedOutCustomers.slice(0, 20).map((c) => (
              <div
                key={c.customerId}
                className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5"
              >
                <span className="font-mono text-zinc-700">{c.customerId}</span>
                <span className="text-zinc-900">{c.name}</span>
                <button
                  type="button"
                  onClick={() => handleToggleOptOut(c.customerId, true)}
                  className="font-medium text-[#D4007F] hover:underline"
                >
                  Re-Opt In
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
