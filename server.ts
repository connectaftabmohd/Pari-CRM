import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { callGasAction, isGasConfigured } from './server/gasBridge.ts';
import {
  exportCustomersCsv,
  getAdminAuthState,
  getAdminOverview,
  getPublicConfig,
  getPublicCoupon,
  isGasModeEnabled,
  issueCampaignCouponForCustomer,
  loginAdmin,
  logWhatsAppMessage,
  recordPurchase,
  redeemCouponStandalone,
  registerCustomer,
  revealPublicCoupon,
  saveCampaign,
  setupAdminPassword,
  updateCustomerConsent,
  updateSettings,
  verifyAdminToken,
} from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !verifyAdminToken(token)) {
    res.status(401).json({ error: 'Unauthorized. Please sign in as Admin.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // --- Health & Public Boutique Routes ---
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'pari-collection-crm',
      storageMode: isGasConfigured() && isGasModeEnabled() ? 'google-sheets' : 'built-in',
      gasBridge: isGasConfigured() && isGasModeEnabled(),
    });
  });

  app.get('/api/public/config', async (_req, res) => {
    try {
      if (isGasConfigured() && isGasModeEnabled()) {
        try {
          const gasRes = await callGasAction('publicConfig');
          if (gasRes.ok && gasRes.data) {
            res.json(gasRes.data);
            return;
          }
        } catch (gasErr) {
          res.json({
            ...getPublicConfig(),
            gasSyncError: (gasErr as Error).message,
          });
          return;
        }
      }
      res.json(getPublicConfig());
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.post('/api/register', async (req, res) => {
    try {
      const { name, phone, registrationConsent, marketingConsent, city, birthday, gender } =
        req.body || {};
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('registerCustomer', {
          name,
          phone,
          registrationConsent,
          marketingConsent,
          city,
          birthday,
          gender,
        });
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Registration failed.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const result = await registerCustomer({
        name,
        phone,
        registrationConsent: Boolean(registrationConsent),
        marketingConsent: Boolean(marketingConsent),
        city,
        birthday,
        gender,
      });
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.get('/api/coupon/:code', async (req, res) => {
    try {
      const code = req.params.code;
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('getCoupon', { couponCode: code });
        if (!gasRes.ok) {
          res.status(404).json({ error: gasRes.error || 'Coupon not found.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      res.json(getPublicCoupon(code));
    } catch (error) {
      res.status(404).json({ error: (error as Error).message });
    }
  });

  app.post('/api/coupon/:code/reveal', async (req, res) => {
    try {
      const code = req.params.code;
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('revealCoupon', { couponCode: code });
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not reveal coupon.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const revealed = await revealPublicCoupon(code);
      res.json(revealed);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // --- Admin Auth Routes ---
  app.get('/api/admin/auth/status', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const authenticated = Boolean(token && verifyAdminToken(token));
      const state = await getAdminAuthState();
      res.json({ authenticated, gasConfigured: true, ...state });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/auth/setup', async (req, res) => {
    try {
      const { password } = req.body || {};
      const session = await setupAdminPassword(password);
      res.json(session);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/auth/login', async (req, res) => {
    try {
      const { password } = req.body || {};
      const session = await loginAdmin(password);
      res.json(session);
    } catch (error) {
      res.status(401).json({ error: (error as Error).message });
    }
  });

  // --- Protected Admin CRM Routes ---
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      if (isGasConfigured() && isGasModeEnabled()) {
        try {
          const gasRes = await callGasAction('adminOverview');
          if (gasRes.ok && gasRes.data) {
            res.json(gasRes.data);
            return;
          }
        } catch (err) {
          const local = getAdminOverview();
          local.gasBridge.lastSyncError = (err as Error).message;
          res.json(local);
          return;
        }
      }
      res.json(getAdminOverview());
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/storage-mode', requireAdmin, async (req, res) => {
    try {
      const useGoogleSheets = Boolean(req.body?.useGoogleSheets);
      if (useGoogleSheets) {
        if (!isGasConfigured()) {
          res.status(400).json({
            error: 'Set GAS_WEB_APP_URL and GAS_SHARED_SECRET in Secrets before enabling Google Sheets.',
          });
          return;
        }
        const testRes = await callGasAction('publicConfig');
        if (!testRes.ok) {
          res.status(400).json({ error: testRes.error || 'Google Apps Script check failed.' });
          return;
        }
      }
      const settings = await updateSettings({ useGoogleSheets });
      res.json(settings);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/purchases', requireAdmin, async (req, res) => {
    try {
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('recordPurchase', req.body || {});
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not record purchase.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const result = await recordPurchase(req.body || {});
      res.json(result);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/coupons/:code/redeem', requireAdmin, async (req, res) => {
    try {
      const code = req.params.code;
      const payload = { couponCode: code, ...(req.body || {}) };
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('redeemCoupon', payload);
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not redeem coupon.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const coupon = await redeemCouponStandalone(payload);
      res.json(coupon);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/campaigns', requireAdmin, async (req, res) => {
    try {
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('saveCampaign', req.body || {});
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not save campaign.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const campaign = await saveCampaign(req.body || {});
      res.json(campaign);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/campaigns/issue-coupon', requireAdmin, async (req, res) => {
    try {
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('issueCampaignCoupon', req.body || {});
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not issue coupon.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const coupon = await issueCampaignCouponForCustomer(req.body || {});
      res.json(coupon);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/customers/:customerId/consent', requireAdmin, async (req, res) => {
    try {
      const customerId = req.params.customerId;
      const { marketingConsent } = req.body || {};
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('updateConsent', {
          customerId,
          marketingConsent: Boolean(marketingConsent),
        });
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not update consent.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const updated = await updateCustomerConsent(customerId, Boolean(marketingConsent));
      res.json(updated);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/messages/log', requireAdmin, async (req, res) => {
    try {
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('logMessage', req.body || {});
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not log message.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const log = await logWhatsAppMessage(req.body || {});
      res.json(log);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.post('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      if (isGasConfigured() && isGasModeEnabled()) {
        const gasRes = await callGasAction('updateSettings', req.body || {});
        if (!gasRes.ok) {
          res.status(400).json({ error: gasRes.error || 'Could not update settings.' });
          return;
        }
        res.json(gasRes.data);
        return;
      }
      const settings = await updateSettings(req.body || {});
      res.json(settings);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  app.get('/api/admin/export/customers.csv', requireAdmin, async (_req, res) => {
    try {
      const csv = await exportCustomersCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="pari-collection-customers-${new Date().toISOString().slice(0, 10)}.csv"`,
      );
      res.send(csv);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  // --- Serve Vite in dev or built dist/ in production ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pari Collection server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
