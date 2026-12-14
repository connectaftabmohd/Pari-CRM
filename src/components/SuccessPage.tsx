import { useEffect, useState } from 'react';
import { CheckCircle2, Gift, MessageCircle, Store } from 'lucide-react';
import { api } from '../api';
import { COPY, type Lang } from '../i18n';
import type { PublicCouponView, PublicRegistrationResult } from '../types';

interface SuccessPageProps {
  lang: Lang;
  result: PublicRegistrationResult | null;
  couponCodeFromQuery: string;
  onOpenScratch: (code: string) => void;
  onNavigate: (path: string) => void;
}

export function SuccessPage({
  lang,
  result,
  couponCodeFromQuery,
  onOpenScratch,
  onNavigate,
}: SuccessPageProps) {
  const t = COPY[lang];
  const [hydratedCoupon, setHydratedCoupon] = useState<PublicCouponView | null>(null);
  const [loadingHydrate, setLoadingHydrate] = useState(false);

  useEffect(() => {
    if (result || !couponCodeFromQuery) return;
    setLoadingHydrate(true);
    api
      .getCoupon(couponCodeFromQuery)
      .then((cp) => setHydratedCoupon(cp))
      .catch(() => setHydratedCoupon(null))
      .finally(() => setLoadingHydrate(false));
  }, [result, couponCodeFromQuery]);

  if (loadingHydrate) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-zinc-500">
        Loading your Pari Collection membership card...
      </main>
    );
  }

  const displayData = result
    ? {
        duplicate: result.duplicate,
        customerId: result.customerId,
        name: result.name,
        subtitle: result.maskedPhone,
        couponCode: result.couponCode,
        registrationDate: result.registrationDate,
        shopWhatsappNumber: result.shopWhatsappNumber,
      }
    : hydratedCoupon
      ? {
          duplicate: false,
          customerId: hydratedCoupon.customerId,
          name: hydratedCoupon.customerFirstName,
          subtitle: hydratedCoupon.campaignName,
          couponCode: hydratedCoupon.couponCode,
          registrationDate: '',
          shopWhatsappNumber: hydratedCoupon.shopWhatsappNumber,
        }
      : null;

  if (!displayData) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900">
          Join Pari Collection Customer Club
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          Register with your WhatsApp number to receive your permanent PARI Member ID and digital scratch card.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/register')}
          className="mt-6 rounded-lg bg-[#D4007F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#B8006E]"
        >
          Go to Registration
        </button>
      </main>
    );
  }

  const cleanWa = displayData.shopWhatsappNumber
    ? `91${displayData.shopWhatsappNumber.replace(/\D/g, '').slice(-10)}`
    : '';
  const waHref = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(
        `Namaste Pari Collection! I just registered for the Customer Club. My Name: ${displayData.name}, Customer ID: ${displayData.customerId}.`,
      )}`
    : '';

  return (
    <main className="min-h-[calc(100vh-65px)] bg-zinc-50/70 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-xl">
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
            <div>
              <h1 className="font-display text-2xl font-bold text-zinc-900 sm:text-3xl">
                {displayData.duplicate ? t.duplicateHeading : t.welcomeHeading}
              </h1>
              <p className="mt-1 text-sm text-zinc-600">
                {displayData.name} · {displayData.subtitle}
              </p>
            </div>
          </div>

          {displayData.duplicate && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              {t.duplicateNotice}
            </div>
          )}

          {/* Customer ID Display Box */}
          <div className="mt-6 rounded-xl border border-[#FF0099]/30 bg-pink-50/40 p-5 text-center">
            <p className="text-xs font-semibold tracking-wider text-zinc-600 uppercase">
              {t.yourCustomerId}
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-wider text-[#D4007F] tabular-nums">
              {displayData.customerId}
            </p>
            <p className="mt-2 text-sm font-medium text-zinc-800">{t.rewardsWaiting}</p>
            {displayData.registrationDate && (
              <p className="mt-1 text-xs text-zinc-500">
                Registered: {new Date(displayData.registrationDate).toLocaleDateString('en-IN')}
              </p>
            )}
          </div>

          {/* Primary Actions */}
          <div className="mt-6 space-y-3">
            {displayData.couponCode && (
              <button
                type="button"
                onClick={() => onOpenScratch(displayData.couponCode!)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4007F] px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-[#B8006E]"
              >
                <Gift className="h-5 w-5" />
                <span>{t.openScratchBtn}</span>
              </button>
            )}

            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-6 py-3.5 text-sm font-semibold text-zinc-900 transition-colors hover:border-[#FF0099] hover:text-[#D4007F]"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                <span>{t.whatsappShopBtn}</span>
              </a>
            ) : (
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-center text-xs text-zinc-600">
                Show your <span className="font-mono font-semibold">{displayData.customerId}</span> at Pari Collection, Khairabad, Sitapur.
              </div>
            )}
          </div>

          {/* Offline Redemption Guide */}
          <div className="mt-7 border-t border-zinc-200 pt-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Store className="h-4 w-4 text-[#D4007F]" />
              <span>{t.howToRedeemTitle}</span>
            </div>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-zinc-600">
              {t.howToRedeemSteps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>
        </section>
      </div>
    </main>
  );
}
