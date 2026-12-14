import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, Save } from 'lucide-react';
import type { ShopSettings } from '../../types';

interface QrCounterStudioProps {
  settings: ShopSettings;
  onSaveBaseUrl: (baseUrl: string) => Promise<void>;
}

export function QrCounterStudio({ settings, onSaveBaseUrl }: QrCounterStudioProps) {
  const defaultOrigin =
    settings.publicBaseUrl ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://paricollection.netlify.app');

  const [baseUrlInput, setBaseUrlInput] = useState(defaultOrigin);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const cleanedBase = baseUrlInput.trim().replace(/\/+$/, '') || defaultOrigin;
  const registerUrl = `${cleanedBase}/register`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(registerUrl, {
      width: 640,
      margin: 2,
      color: {
        dark: '#18181B',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [registerUrl]);

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'pari-collection-counter-qr.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handlePrintPoster = () => {
    window.print();
  };

  const handleSaveBaseUrl = async () => {
    setSaving(true);
    setMessage('');
    try {
      await onSaveBaseUrl(cleanedBase);
      setMessage('Permanent QR destination saved.');
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Configuration Controls */}
      <div className="no-print rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">
          Permanent Shop Counter QR Configuration
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          This QR code always opens your registration form even when scratch card campaigns change.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="url"
            value={baseUrlInput}
            onChange={(e) => setBaseUrlInput(e.target.value)}
            placeholder="https://your-site.netlify.app"
            aria-label="Live site base URL"
            className="flex-1 rounded-lg border border-zinc-300 px-3.5 py-2 font-mono text-xs text-zinc-900 focus:border-[#FF0099] focus:outline-none"
          />
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveBaseUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:border-[#FF0099] hover:text-[#D4007F] whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save URL'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!qrDataUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4007F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B8006E] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PNG</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPoster}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Poster</span>
          </button>
        </div>
        {message && <p className="mt-2 text-xs font-medium text-[#D4007F]">{message}</p>}
      </div>

      {/* Printable Shop Counter Poster */}
      <div className="print-only-poster mx-auto max-w-md overflow-hidden rounded-2xl border-2 border-[#FF0099] bg-white text-center">
        <div className="bg-[#FF0099] px-6 py-5 text-white">
          <p className="font-display text-3xl font-bold tracking-tight">
            {settings.shopName || 'PARI COLLECTION'}
          </p>
          <p className="mt-1 text-xs font-medium tracking-wider uppercase text-pink-100">
            Women’s Clothing & Fashion Boutique · {settings.location}
          </p>
        </div>

        <div className="px-6 py-7">
          <div className="inline-block rounded bg-[#FFFF00] px-3 py-1 text-xs font-bold tracking-wide text-zinc-900 uppercase">
            Customer Loyalty Club
          </div>

          <h3 className="mt-3 font-display text-xl font-bold text-zinc-900">
            SCAN &amp; JOIN PARI COLLECTION CUSTOMER CLUB
          </h3>
          <p className="mt-1.5 text-sm font-semibold text-[#D4007F]">
            Register Free – Get Exclusive Shopping Rewards!
          </p>

          <div className="mx-auto mt-5 inline-block rounded-xl border border-zinc-200 bg-white p-3">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code to register at Pari Collection Customer Club"
                className="h-56 w-56"
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center text-xs text-zinc-400">
                Generating QR...
              </div>
            )}
          </div>

          <p className="mt-4 font-mono text-[11px] text-zinc-500 break-all">{registerUrl}</p>
          <p className="mt-3 text-xs text-zinc-600">
            स्कैन करें · अपनी PARI मेंबर आईडी पाएं · शॉपिंग स्क्रैच कार्ड जीतें
          </p>
        </div>
      </div>
    </div>
  );
}
