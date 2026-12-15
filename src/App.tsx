import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { HomePage } from './components/HomePage';
import { PublicHeader } from './components/PublicHeader';
import { RegisterPage } from './components/RegisterPage';
import { ScratchCardPage } from './components/ScratchCardPage';
import { SuccessPage } from './components/SuccessPage';
import { AdminAuthGate } from './components/admin/AdminAuthGate';
import { AdminDashboard } from './components/admin/AdminDashboard';
import type { Lang } from './i18n';
import type { PublicRegistrationResult } from './types';

function parseRoute(pathname: string, search: string) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/register') {
    return { view: 'register' as const, code: '' };
  }
  if (clean === '/success') {
    return { view: 'success' as const, code: params.get('code') || '' };
  }
  if (clean === '/scratch') {
    return { view: 'scratch' as const, code: params.get('code') || '' };
  }
  if (clean.startsWith('/scratch/')) {
    return {
      view: 'scratch' as const,
      code: decodeURIComponent(clean.slice('/scratch/'.length)).toUpperCase(),
    };
  }
  if (clean === '/admin') {
    return { view: 'admin' as const, code: '' };
  }
  return { view: 'home' as const, code: '' };
}

export default function App() {
  const [path, setPath] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/',
  );
  const [lang, setLang] = useState<Lang>('en');
  const [activeCampaignName, setActiveCampaignName] = useState('Pari Collection Rewards');
  const [regResult, setRegResult] = useState<PublicRegistrationResult | null>(null);

  // Admin session held strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState('');
  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    authenticated: boolean;
    needsSetup: boolean;
    envPasswordActive: boolean;
    adminPasswordConfigured: boolean;
    gasConfigured: boolean;
    statusError: string;
  }>({
    checked: false,
    authenticated: false,
    needsSetup: false,
    envPasswordActive: false,
    adminPasswordConfigured: true,
    gasConfigured: true,
    statusError: '',
  });

  const navigate = useCallback((nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    setPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setPath(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    api
      .getPublicConfig()
      .then((cfg) => {
        if (cfg.activeCampaignName) {
          setActiveCampaignName(cfg.activeCampaignName);
        }
      })
      .catch(() => undefined);
  }, []);

  const urlObj = new URL(path, 'http://localhost');
  const route = parseRoute(urlObj.pathname, urlObj.search);

  useEffect(() => {
    if (route.view !== 'admin') return;
    api
      .getAuthStatus(adminToken || undefined)
      .then((status) => {
        setAuthStatus({
          checked: true,
          authenticated: status.authenticated,
          needsSetup: status.needsSetup,
          envPasswordActive: status.envPasswordActive,
          adminPasswordConfigured:
            status.adminPasswordConfigured ?? (status.envPasswordActive || !status.needsSetup),
          gasConfigured: status.gasConfigured ?? true,
          statusError: '',
        });
      })
      .catch((err: unknown) => {
        setAuthStatus((prev) => ({
          ...prev,
          checked: true,
          authenticated: false,
          statusError: (err as Error)?.message || 'Unable to verify admin backend status.',
        }));
      });
  }, [route.view, adminToken]);

  if (route.view === 'admin') {
    if (!authStatus.checked) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500">
          Checking admin security session...
        </div>
      );
    }

    if (!adminToken || !authStatus.authenticated) {
      return (
        <>
          <PublicHeader currentPath="/admin" onNavigate={navigate} />
          <AdminAuthGate
            needsSetup={authStatus.needsSetup}
            envPasswordActive={authStatus.envPasswordActive}
            adminPasswordConfigured={authStatus.adminPasswordConfigured}
            gasConfigured={authStatus.gasConfigured}
            initialError={authStatus.statusError}
            onAuthenticated={(newToken) => {
              setAdminToken(newToken);
              setAuthStatus((prev) => ({
                ...prev,
                authenticated: true,
                needsSetup: false,
                statusError: '',
              }));
            }}
            onBackHome={() => navigate('/')}
          />
        </>
      );
    }

    return (
      <AdminDashboard
        token={adminToken}
        onLogout={() => {
          setAdminToken('');
          setAuthStatus((prev) => ({ ...prev, authenticated: false }));
        }}
        onNavigateHome={() => navigate('/')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <PublicHeader currentPath={urlObj.pathname} onNavigate={navigate} />

      {route.view === 'home' && (
        <HomePage
          lang={lang}
          onChangeLang={setLang}
          onNavigate={navigate}
          activeCampaignName={activeCampaignName}
        />
      )}

      {route.view === 'register' && (
        <RegisterPage
          lang={lang}
          onChangeLang={setLang}
          onSuccess={(result) => {
            setRegResult(result);
            const q = result.couponCode ? `?code=${encodeURIComponent(result.couponCode)}` : '';
            navigate(`/success${q}`);
          }}
        />
      )}

      {route.view === 'success' && (
        <SuccessPage
          lang={lang}
          result={regResult}
          couponCodeFromQuery={route.code}
          onOpenScratch={(code) => navigate(`/scratch/${encodeURIComponent(code)}`)}
          onNavigate={navigate}
        />
      )}

      {route.view === 'scratch' && (
        <ScratchCardPage
          lang={lang}
          couponCode={route.code}
          onSelectCode={(code) => navigate(`/scratch/${encodeURIComponent(code)}`)}
        />
      )}
    </div>
  );
}
