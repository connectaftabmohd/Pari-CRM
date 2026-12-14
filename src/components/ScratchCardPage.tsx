import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Gift, Search, Store } from 'lucide-react';
import { api } from '../api';
import { COPY, type Lang } from '../i18n';
import type { PublicCouponView } from '../types';

interface ScratchCardPageProps {
  lang: Lang;
  couponCode: string;
  onSelectCode: (code: string) => void;
}

export function ScratchCardPage({
  lang,
  couponCode,
  onSelectCode,
}: ScratchCardPageProps) {
  const t = COPY[lang];
  const [lookupInput, setLookupInput] = useState(couponCode);
  const [coupon, setCoupon] = useState<PublicCouponView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revealing, setRevealing] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const revealedTriggeredRef = useRef(false);

  const loadCoupon = useCallback(async (codeToLoad: string) => {
    if (!codeToLoad) {
      setCoupon(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await api.getCoupon(codeToLoad);
      setCoupon(data);
      revealedTriggeredRef.current = data.scratched;
    } catch (err) {
      setCoupon(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLookupInput(couponCode);
    loadCoupon(couponCode);
  }, [couponCode, loadCoupon]);

  const triggerReveal = useCallback(async () => {
    if (!coupon || revealedTriggeredRef.current) return;
    revealedTriggeredRef.current = true;
    setRevealing(true);
    try {
      const updated = await api.revealCoupon(coupon.couponCode);
      setCoupon(updated);
    } catch (err) {
      setError((err as Error).message);
      revealedTriggeredRef.current = false;
    } finally {
      setRevealing(false);
    }
  }, [coupon]);

  // Paint metallic silver scratch foil when card is unscratched
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !coupon || coupon.scratched) return;

    const dpr = window.devicePixelRatio || 1;
    const width = 340;
    const height = 180;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#D4D4D8');
    grad.addColorStop(0.35, '#F4F4F5');
    grad.addColorStop(0.65, '#A1A1AA');
    grad.addColorStop(1, '#E4E4E7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle diagonal foil sheen stripes
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 10;
    for (let x = -180; x < width + 180; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 120, height);
      ctx.stroke();
    }

    ctx.fillStyle = '#27272A';
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCRATCH HERE TO REVEAL', width / 2, height / 2 - 6);
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#52525B';
    ctx.fillText('Pari Collection · Khairabad', width / 2, height / 2 + 16);
  }, [coupon]);

  const scratchAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !coupon || coupon.scratched) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = 340 / rect.width;
    const scaleY = 180 / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();

    // Check cleared ratio
    if (!revealedTriggeredRef.current) {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let transparent = 0;
      const step = 16;
      for (let i = 3; i < pixels.length; i += 4 * step) {
        if (pixels[i] < 128) transparent += 1;
      }
      const totalSampled = pixels.length / (4 * step);
      if (transparent / totalSampled > 0.38) {
        triggerReveal();
      }
    }
  };

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (cleaned) {
      onSelectCode(cleaned);
    }
  };

  return (
    <main className="min-h-[calc(100vh-65px)] bg-zinc-50/70 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-xl space-y-6">
        {/* Coupon Code Lookup Bar */}
        <form
          onSubmit={handleLookupSubmit}
          className="flex gap-2 rounded-xl border border-zinc-200 bg-white p-2"
        >
          <input
            type="text"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Enter Coupon Code (e.g. PARI-XXXXXX)"
            aria-label="Coupon code"
            className="w-full rounded-lg px-3 py-2 font-mono text-sm uppercase text-zinc-900 placeholder:font-sans placeholder:normal-case placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4007F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B8006E] whitespace-nowrap shrink-0"
          >
            <Search className="h-4 w-4" />
            <span>Open Card</span>
          </button>
        </form>

        {loading && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
            Loading your Pari Collection scratch card...
          </div>
        )}

        {error && !loading && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800"
          >
            {error}
          </div>
        )}

        {!coupon && !loading && !error && (
          <section className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
            <Gift className="mx-auto h-10 w-10 text-[#FF0099]" />
            <h1 className="mt-3 font-display text-2xl font-bold text-zinc-900">
              {t.scratchTitle}
            </h1>
            <p className="mt-2 text-sm text-zinc-600">
              Enter your personal coupon code above, or open the link received after registration.
            </p>
          </section>
        )}

        {coupon && !loading && (
          <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            <div className="border-b border-zinc-100 bg-zinc-900 px-6 py-5 text-white">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-pink-300">
                    {coupon.campaignName}
                  </p>
                  <h1 className="mt-1 font-display text-2xl font-bold">
                    {coupon.customerFirstName}’s Reward Card
                  </h1>
                </div>
                <span className="rounded bg-[#FFFF00] px-2.5 py-1 font-mono text-xs font-bold text-zinc-900">
                  {coupon.customerId}
                </span>
              </div>
            </div>

            <div className="p-6 sm:p-8">
              <p className="text-center text-xs font-medium text-zinc-500">
                {coupon.scratched ? 'Reward Unlocked' : t.scratchPrompt}
              </p>

              {/* Scratch Card Interactive Stage */}
              <div className="relative mx-auto mt-4 h-[180px] w-full max-w-[340px] select-none overflow-hidden rounded-xl border border-[#FF0099]/40 bg-gradient-to-br from-pink-50 via-white to-amber-50">
                {/* Underlying Revealed Reward */}
                <div className="flex h-full w-full flex-col items-center justify-center p-5 text-center">
                  {coupon.scratched ? (
                    <>
                      <span className="text-xs font-semibold tracking-wider text-[#D4007F] uppercase">
                        Congratulations
                      </span>
                      <p className="mt-1.5 font-display text-2xl font-bold text-zinc-900">
                        {coupon.reward}
                      </p>
                      <p className="mt-2 font-mono text-xs font-semibold text-zinc-700">
                        {coupon.couponCode}
                      </p>
                    </>
                  ) : (
                    <span className="text-sm font-medium text-zinc-500">
                      {revealing ? 'Unlocking your reward...' : 'Scratching...'}
                    </span>
                  )}
                </div>

                {/* Silver Foil Canvas Overlay */}
                {!coupon.scratched && (
                  <canvas
                    ref={canvasRef}
                    onPointerDown={(e) => {
                      isDrawingRef.current = true;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      scratchAt(e.clientX, e.clientY);
                    }}
                    onPointerMove={(e) => {
                      if (!isDrawingRef.current) return;
                      scratchAt(e.clientX, e.clientY);
                    }}
                    onPointerUp={() => {
                      isDrawingRef.current = false;
                    }}
                    onPointerCancel={() => {
                      isDrawingRef.current = false;
                    }}
                    className="absolute inset-0 h-full w-full cursor-pointer touch-none"
                  />
                )}
              </div>

              {!coupon.scratched && (
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    disabled={revealing}
                    onClick={triggerReveal}
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:border-[#FF0099] hover:text-[#D4007F]"
                  >
                    {revealing ? 'Unlocking...' : t.scratchFallbackBtn}
                  </button>
                </div>
              )}

              {/* Coupon Details Grid */}
              <div className="mt-6 grid grid-cols-2 gap-4 border-t border-zinc-100 pt-5 text-sm">
                <div>
                  <p className="text-xs text-zinc-500">{t.couponCodeLabel}</p>
                  <p className="mt-0.5 font-mono font-semibold text-zinc-900">
                    {coupon.couponCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">{t.minShoppingLabel}</p>
                  <p className="mt-0.5 font-mono font-semibold text-zinc-900 tabular-nums">
                    ₹{coupon.minimumAmount}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">{t.validTillLabel}</p>
                  <p className="mt-0.5 font-mono text-zinc-900 tabular-nums">
                    {coupon.expiryDate}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Status</p>
                  <p
                    className={`mt-0.5 inline-flex items-center gap-1 font-semibold ${
                      coupon.status === 'Active'
                        ? 'text-emerald-700'
                        : coupon.status === 'Redeemed'
                          ? 'text-zinc-600'
                          : 'text-red-700'
                    }`}
                  >
                    {coupon.status === 'Active' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>
                      {coupon.status === 'Active'
                        ? t.statusActive
                        : coupon.status === 'Redeemed'
                          ? t.statusRedeemed
                          : t.statusExpired}
                    </span>
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-xs leading-relaxed text-zinc-600">
                <Store className="mt-0.5 h-4 w-4 shrink-0 text-[#D4007F]" />
                <span>
                  Offline Store Redemption Only: Present{' '}
                  <strong className="font-mono text-zinc-900">{coupon.couponCode}</strong> and
                  Member ID <strong className="font-mono text-zinc-900">{coupon.customerId}</strong>{' '}
                  at Pari Collection, Khairabad, Sitapur. One-time use only.
                </span>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
