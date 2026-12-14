import { useState } from 'react';
import { ArrowRight, Gift, MapPin, QrCode, ShoppingBag } from 'lucide-react';
import { COPY, type Lang } from '../i18n';

interface HomePageProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onNavigate: (path: string) => void;
  activeCampaignName: string;
}

function BoutiqueImage({
  src,
  alt,
  fallbackTitle,
  className = '',
}: {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-pink-50 via-white to-amber-50 p-8 text-center ${className}`}
      >
        <ShoppingBag className="h-10 w-10 text-[#FF0099]" />
        <p className="mt-3 font-display text-lg font-semibold text-zinc-900">{fallbackTitle}</p>
        <p className="mt-1 text-xs text-zinc-500">Pari Collection · Khairabad, Sitapur</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function HomePage({
  lang,
  onChangeLang,
  onNavigate,
  activeCampaignName,
}: HomePageProps) {
  const t = COPY[lang];

  return (
    <main className="bg-white">
      {/* Language Bar & Store Location Strip */}
      <div className="border-b border-zinc-100 bg-zinc-50/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2 text-xs text-zinc-600">
            <MapPin className="h-3.5 w-3.5 text-[#FF0099]" />
            <span>{t.heroKicker}</span>
          </div>
          <div
            role="group"
            aria-label="Language toggle"
            className="inline-flex items-center rounded-lg border border-zinc-200 bg-white p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                lang === 'en'
                  ? 'bg-[#D4007F] text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('hi')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                lang === 'hi'
                  ? 'bg-[#D4007F] text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>
      </div>

      {/* Hero Split */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-wider text-[#D4007F] uppercase">
              {activeCampaignName}
            </p>
            <h1
              style={{ textWrap: 'balance' }}
              className="mt-3 font-display text-4xl font-bold leading-[1.12] tracking-tight text-zinc-900 sm:text-5xl"
            >
              {t.heroHeadline}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-600">
              {t.heroSubhead}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4007F] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#B8006E] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF0099]"
              >
                <QrCode className="h-4 w-4" />
                <span>{t.ctaJoinClub}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/scratch')}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-3.5 text-sm font-semibold text-zinc-900 transition-colors hover:border-[#FF0099] hover:text-[#D4007F] whitespace-nowrap shrink-0"
              >
                <Gift className="h-4 w-4 text-[#FF0099]" />
                <span>{t.ctaCheckScratch}</span>
              </button>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-zinc-200 pt-6">
              <div>
                <p className="font-mono text-lg font-semibold text-zinc-900 tabular-nums">100% Free</p>
                <p className="mt-0.5 text-xs text-zinc-500">Club Registration</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-zinc-900 tabular-nums">PARI-ID</p>
                <p className="mt-0.5 text-xs text-zinc-500">Permanent Member Card</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-zinc-900 tabular-nums">In-Store</p>
                <p className="mt-0.5 text-xs text-zinc-500">Khairabad Redemption</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
              <BoutiqueImage
                src="/src/assets/images/hero_boutique_showcase_1797262485959.jpg"
                alt="Pari Collection women's clothing boutique interior in Khairabad, Sitapur"
                fallbackTitle="Pari Collection Boutique"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2-Column Editorial Highlights */}
      <section className="border-t border-zinc-200 bg-zinc-50/50 py-12 lg:py-16">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 md:grid-cols-2">
          <article className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white">
            <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100">
              <BoutiqueImage
                src="/src/assets/images/collection_ethnic_wear_1797262486646.jpg"
                alt="Embroidered rani pink silk kurta set with organza dupatta at Pari Collection"
                fallbackTitle="Festive Ethnic Collection"
                className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between p-6">
              <div>
                <p className="text-xs font-medium text-zinc-500">
                  Kurtis · Suits · Sarees · Bridal
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-zinc-900">
                  {t.collectionTitle}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                  {t.collectionSubtitle}
                </p>
              </div>
              <div className="mt-6 border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D4007F] hover:text-[#B8006E]"
                >
                  <span>{t.ctaJoinClub}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </article>

          <article className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white">
            <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100">
              <BoutiqueImage
                src="/src/assets/images/scratch_reward_card_art_1797262486681.jpg"
                alt="Pari Collection gift envelope and shopping reward card"
                fallbackTitle="Shopping Scratch Rewards"
                className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between p-6">
              <div>
                <p className="text-xs font-medium text-zinc-500">
                  ₹50 – ₹150 OFF · Boutique Gifts · Next Visit Bonus
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-zinc-900">
                  {t.rewardsTitle}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                  {t.rewardsSubtitle}
                </p>
              </div>
              <div className="mt-6 flex items-center justify-between border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={() => onNavigate('/scratch')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D4007F] hover:text-[#B8006E]"
                >
                  <span>{t.ctaCheckScratch}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <span className="rounded bg-[#FFFF00] px-2.5 py-1 text-xs font-bold text-zinc-900">
                  In-Store Only
                </span>
              </div>
            </div>
          </article>
        </div>
      </section>

      <footer className="border-t border-zinc-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6">
          <div>
            <span className="font-semibold text-zinc-900">PARI COLLECTION</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Khairabad, Sitapur, Uttar Pradesh</span>
          </div>
          <div className="flex items-center gap-5">
            <a
              href="/register"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/register');
              }}
              className="hover:text-[#D4007F]"
            >
              Customer Registration
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/admin');
              }}
              className="hover:text-[#D4007F]"
            >
              Staff CRM Login
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
