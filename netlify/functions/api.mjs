import crypto from 'crypto';

const EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');

function readEnv(name) {
  const fromProcess = typeof process !== 'undefined' && process.env ? process.env[name] : '';
  const fromNetlify =
    typeof globalThis !== 'undefined' && globalThis.Netlify?.env?.get
      ? globalThis.Netlify.env.get(name)
      : '';
  return String(fromProcess || fromNetlify || '').trim();
}

function getConfig() {
  const gasUrl = readEnv('GAS_WEB_APP_URL');
  const gasSecret = readEnv('GAS_SHARED_SECRET');
  const adminPassword = readEnv('ADMIN_PASSWORD');
  const sessionSecret =
    readEnv('SESSION_SECRET') || gasSecret || adminPassword || EPHEMERAL_FALLBACK;

  return {
    gasUrl,
    gasSecret,
    adminPassword,
    sessionSecret,
    gasConfigured: Boolean(gasUrl && gasSecret),
    adminPasswordConfigured: Boolean(adminPassword),
  };
}

function json(statusCode, data) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  };
}

function getSigningKey(sessionSecret) {
  return crypto.createHash('sha256').update(sessionSecret).digest();
}

function verifySecretEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function issueToken(sessionSecret) {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey(sessionSecret))
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

function verifyToken(headers, sessionSecret) {
  const authHeader = headers?.authorization || headers?.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = crypto
    .createHmac('sha256', getSigningKey(sessionSecret))
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON request body.');
    err.statusCode = 400;
    throw err;
  }
}

function escapeCsvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function forwardGas(action, payload = {}) {
  const { gasUrl, gasSecret, gasConfigured } = getConfig();
  if (!gasConfigured) {
    const missing = [];
    if (!gasUrl) missing.push('GAS_WEB_APP_URL');
    if (!gasSecret) missing.push('GAS_SHARED_SECRET');
    const err = new Error(
      `Missing in Netlify Environment variables: ${missing.join(', ')}. Add them in Site configuration -> Environment variables, then click Deploys -> Trigger deploy -> Deploy site.`,
    );
    err.statusCode = 503;
    throw err;
  }
  const parsed = new URL(gasUrl);
  if (
    parsed.protocol !== 'https:' ||
    (parsed.hostname !== 'script.google.com' && parsed.hostname !== 'script.googleusercontent.com')
  ) {
    throw new Error('GAS_WEB_APP_URL must be an HTTPS script.google.com Web App URL.');
  }
  const resp = await fetch(parsed.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, secret: gasSecret, payload }),
    redirect: 'follow',
  });
  if (resp.status === 401 || resp.status === 403) {
    throw new Error(
      `Google Apps Script returned HTTP ${resp.status}. In Apps Script, go to Deploy -> Manage deployments -> Edit, set "Who has access" to "Anyone" (not "Only myself"), and ensure GAS_WEB_APP_URL ends with "/exec".`,
    );
  }
  const text = await resp.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      'Google Apps Script did not return valid JSON. Verify your Web App deployment access is set to "Anyone" and GAS_WEB_APP_URL ends with /exec.',
    );
  }
}

export async function handler(event) {
  const method = (event.httpMethod || 'GET').toUpperCase();
  const subPath =
    (event.path || '')
      .replace(/^\/\.netlify\/functions\/api/, '')
      .replace(/^\/api/, '')
      .replace(/\/+$/, '') || '/';
  const cfg = getConfig();

  try {
    const body = parseBody(event);

    if (subPath === '/health' && method === 'GET') {
      return json(200, {
        ok: true,
        service: 'pari-collection-crm',
        gasBridge: cfg.gasConfigured,
        adminPasswordConfigured: cfg.adminPasswordConfigured,
      });
    }

    if (subPath === '/public/config' && method === 'GET') {
      if (!cfg.gasConfigured) {
        return json(200, {
          shopName: 'PARI COLLECTION',
          location: 'Khairabad, Sitapur, Uttar Pradesh',
          whatsappNumber: '',
          activeCampaignName: 'Pari Festive Welcome Scratch',
          publicBaseUrl: '',
          gasConfigured: false,
          adminPasswordConfigured: cfg.adminPasswordConfigured,
        });
      }
      const res = await forwardGas('publicConfig');
      return res.ok
        ? json(200, {
            ...res.data,
            gasConfigured: true,
            adminPasswordConfigured: cfg.adminPasswordConfigured,
          })
        : json(400, { error: res.error });
    }

    if (subPath === '/register' && method === 'POST') {
      const res = await forwardGas('registerCustomer', body);
      return res.ok ? json(200, res.data) : json(400, { error: res.error });
    }

    if (subPath.startsWith('/coupon/') && subPath.endsWith('/reveal') && method === 'POST') {
      const code = subPath.split('/')[2];
      const res = await forwardGas('revealCoupon', { couponCode: code });
      return res.ok ? json(200, res.data) : json(400, { error: res.error });
    }

    if (subPath.startsWith('/coupon/') && method === 'GET') {
      const code = subPath.split('/')[2];
      const res = await forwardGas('getCoupon', { couponCode: code });
      return res.ok ? json(200, res.data) : json(404, { error: res.error });
    }

    if (subPath === '/admin/auth/status') {
      return json(200, {
        authenticated: verifyToken(event.headers, cfg.sessionSecret),
        needsSetup: false,
        envPasswordActive: cfg.adminPasswordConfigured,
        adminPasswordConfigured: cfg.adminPasswordConfigured,
        gasConfigured: cfg.gasConfigured,
      });
    }

    if (subPath === '/admin/auth/login' && method === 'POST') {
      if (!cfg.adminPasswordConfigured) {
        return json(400, {
          error:
            'ADMIN_PASSWORD is not set in Netlify Environment Variables. Add ADMIN_PASSWORD in Netlify Site Configuration and trigger a new deploy.',
        });
      }
      if (!body?.password || !String(body.password).trim()) {
        return json(400, { error: 'Please enter your admin password.' });
      }
      if (!verifySecretEqual(body.password, cfg.adminPassword)) {
        return json(401, { error: 'Invalid admin password.' });
      }
      return json(200, issueToken(cfg.sessionSecret));
    }

    // Protected Admin Endpoints
    if (subPath.startsWith('/admin/')) {
      if (!verifyToken(event.headers, cfg.sessionSecret)) {
        return json(401, { error: 'Unauthorized. Please sign in as Admin.' });
      }
      if (subPath === '/admin/overview') {
        const res = await forwardGas('adminOverview');
        return res.ok ? json(200, res.data) : json(500, { error: res.error });
      }
      if (subPath === '/admin/purchases') {
        const res = await forwardGas('recordPurchase', body);
        return res.ok ? json(200, res.data) : json(400, { error: res.error });
      }
      if (subPath.startsWith('/admin/coupons/') && subPath.endsWith('/redeem')) {
        const code = subPath.split('/')[3];
        const res = await forwardGas('redeemCoupon', { couponCode: code, ...body });
        return res.ok ? json(200, res.data) : json(400, { error: res.error });
      }
      if (subPath === '/admin/campaigns') {
        const res = await forwardGas('saveCampaign', body);
        return res.ok ? json(200, res.data) : json(400, { error: res.error });
      }
      if (subPath === '/admin/campaigns/issue-coupon') {
        const res = await forwardGas('issueCampaignCoupon', body);
        return res.ok ? json(200, res.data) : json(400, { error: res.error });
      }
      if (subPath.startsWith('/admin/customers/') && subPath.endsWith('/consent')) {
        const customerId = subPath.split('/')[3];
        const res = await forwardGas('updateConsent', { customerId, ...body });
        return res.ok ? json(200, res.data) : json(400, { error: res.error });
      }
      if (subPath === '/admin/messages/log') {
        const res = await forwardGas('logMessage', body);
        return res.ok ? json(200, res.data) : json(400, { error: res.error });
      }
      if (subPath === '/admin/settings') {
        const res = await forwardGas('updateSettings', body);
        return res.ok ? json(200, res.data) : json(400, { error: res.error });
      }
      if (subPath === '/admin/export/customers.csv') {
        const res = await forwardGas('adminOverview');
        if (!res.ok || !res.data) {
          return json(500, { error: res.error || 'Could not export customers.' });
        }
        const headers = [
          'CustomerID', 'Name', 'Phone', 'City', 'Birthday', 'Gender',
          'RegistrationDate', 'TotalPurchases', 'TotalPurchaseAmount',
          'LastPurchaseDate', 'CustomerCategory', 'MarketingConsent', 'Status',
        ];
        const rows = (res.data.customers || []).map((c) =>
          [
            c.customerId, c.name, c.phone, c.city, c.birthday, c.gender,
            c.registrationDate, c.totalPurchases, c.totalPurchaseAmount,
            c.lastPurchaseDate, c.category, c.marketingConsent ? 'Yes' : 'No', c.status,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="pari-collection-customers-${new Date().toISOString().slice(0, 10)}.csv"`,
          },
          body: [headers.join(','), ...rows].join('\r\n'),
        };
      }
    }

    return json(404, { error: 'Endpoint not found.' });
  } catch (err) {
    return json(err.statusCode || 500, { error: err.message || 'Server error.' });
  }
}
