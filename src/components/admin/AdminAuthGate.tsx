import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../../api';

interface AdminAuthGateProps {
  needsSetup: boolean;
  envPasswordActive: boolean;
  adminPasswordConfigured?: boolean;
  gasConfigured?: boolean;
  initialError?: string;
  onAuthenticated: (token: string) => void;
  onBackHome: () => void;
}

export function AdminAuthGate({
  needsSetup,
  envPasswordActive,
  adminPasswordConfigured = true,
  gasConfigured = true,
  initialError = '',
  onAuthenticated,
  onBackHome,
}: AdminAuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const missingAdminPassword = !needsSetup && !adminPasswordConfigured;
  const displayError = error;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    if (needsSetup) {
      if (password.trim().length < 8) {
        setError('Please choose an admin password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      try {
        setLoading(true);
        const session = await api.setupAdminPassword(password.trim());
        if (!session?.token) {
          throw new Error('Server did not return a valid admin session token.');
        }
        onAuthenticated(session.token);
      } catch (err) {
        setError((err as Error).message || 'Admin setup failed.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password.trim()) {
      setError('Please enter your admin password.');
      return;
    }

    try {
      setLoading(true);
      const session = await api.loginAdmin(password);
      if (!session?.token) {
        throw new Error('Server did not return a valid admin session token.');
      }
      onAuthenticated(session.token);
    } catch (err) {
      setError((err as Error).message || 'Sign in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-65px)] bg-zinc-50 px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pink-50 text-[#D4007F]">
            {needsSetup ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
              Pari Collection CRM
            </p>
            <h1 className="font-display text-2xl font-bold text-zinc-900">
              {needsSetup ? 'Set Admin Password' : 'Staff CRM Sign In'}
            </h1>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-zinc-600">
          {needsSetup
            ? 'First-run setup: create a strong staff password to lock and protect customer phone numbers, purchase records, and exports.'
            : 'Enter your staff admin password to access customer records, purchase entry, campaigns, and WhatsApp marketing.'}
        </p>

        {(!gasConfigured || missingAdminPassword) && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span>Netlify Environment Setup Required</span>
            </div>
            <p className="mt-1.5">
              Add these variables in <strong>Netlify → Site configuration → Environment variables</strong>, then click <strong>Trigger deploy → Deploy site</strong>:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[11px]">
              {!gasConfigured && <li>GAS_WEB_APP_URL (from Apps Script Web App)</li>}
              {!gasConfigured && <li>GAS_SHARED_SECRET (matching Script Properties)</li>}
              {missingAdminPassword && <li>ADMIN_PASSWORD (your staff CRM login password)</li>}
            </ul>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {displayError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
            >
              {displayError}
            </div>
          )}

          <div>
            <label
              htmlFor="admin-pass"
              className="block text-sm font-semibold text-zinc-800"
            >
              {needsSetup ? 'Create Admin Password' : 'Admin Password'}
            </label>
            <input
              id="admin-pass"
              type="password"
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter admin password'}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none focus:ring-2 focus:ring-[#FF0099]/20"
            />
          </div>

          {needsSetup && (
            <div>
              <label
                htmlFor="admin-pass-confirm"
                className="block text-sm font-semibold text-zinc-800"
              >
                Confirm Password
              </label>
              <input
                id="admin-pass-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Re-enter password"
                className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none focus:ring-2 focus:ring-[#FF0099]/20"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer rounded-lg bg-[#D4007F] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B8006E] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? 'Verifying...'
              : needsSetup
                ? 'Claim Admin Access & Continue'
                : 'Sign In to CRM'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-zinc-100 pt-4 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            {envPasswordActive ? 'Managed by server env secret' : 'Server-verified session'}
          </span>
          <button
            type="button"
            onClick={onBackHome}
            className="font-medium text-zinc-700 hover:text-[#D4007F]"
          >
            Back to Boutique
          </button>
        </div>
      </div>
    </main>
  );
}
