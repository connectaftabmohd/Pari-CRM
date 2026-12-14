import crypto from 'crypto';

const GAS_URL = process.env.GAS_WEB_APP_URL || '';
const GAS_SECRET = process.env.GAS_SHARED_SECRET || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || GAS_SECRET || 'pari-default-session';

function json(statusCode, data) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  };
}

function issueToken() {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', crypto.createHash('sha256').update(SESSION_SECRET).digest())
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

function verifyToken(authHeader = '') {
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', crypto.createHash('sha256').update(SESSION_SECRET).digest())
    .update(payload)
    .digest('base64url');
  if (sig !== expected) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return decoded.role === 'admin' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

async function forwardGas(action, payload = {}) {
  if (!GAS_URL || !GAS_SECRET) {
    throw new Error('GAS_WEB_APP_URL and GAS_SHARED_SECRET must be set in Netlify environment variables.');
  }
  const parsed = new URL(GAS_URL);
  if (parsed.protocol !== 'https:' || (parsed.hostname !== 'script.google.com' && parsed.hostname !== 'script.googleusercontent.com')) {
    throw new Error('Invalid GAS_WEB_APP_URL host.');
  }
  const resp = await fetch(parsed.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, secret: GAS_SECRET, payload }),
    redirect: 'follow',
  });
  return await resp.json();
}

export async function handler(event) {
  const subPath = event.path.replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '') || '/';
  const body = event.body ? JSON.parse(event.body) : {};

  try {
    if (subPath === '/public/config' && event.httpMethod === 'GET') {
      const res = await forwardGas('publicConfig');
      return res.ok ? json(200, res.data) : json(400, { error: res.error });
    }
    if (subPath === '/register' && event.httpMethod === 'POST') {
      const res = await forwardGas('registerCustomer', body);
      return res.ok ? json(200, res.data) : json(400, { error: res.error });
    }
    if (subPath.startsWith('/coupon/') && event.httpMethod === 'GET') {
      const code = subPath.split('/')[2];
      const res = await forwardGas('getCoupon', { couponCode: code });
      return res.ok ? json(200, res.data) : json(404, { error: res.error });
    }
    if (subPath.startsWith('/coupon/') && subPath.endsWith('/reveal') && event.httpMethod === 'POST') {
      const code = subPath.split('/')[2];
      const res = await forwardGas('revealCoupon', { couponCode: code });
      return res.ok ? json(200, res.data) : json(400, { error: res.error });
    }
    if (subPath === '/admin/auth/status') {
      return json(200, {
        authenticated: verifyToken(event.headers.authorization),
        needsSetup: false,
        envPasswordActive: true,
      });
    }
    if (subPath === '/admin/auth/login' && event.httpMethod === 'POST') {
      if (!ADMIN_PASSWORD || body.password !== ADMIN_PASSWORD) {
        return json(401, { error: 'Invalid admin password.' });
      }
      return json(200, issueToken());
    }

    // Protected Admin Endpoints
    if (subPath.startsWith('/admin/')) {
      if (!verifyToken(event.headers.authorization)) {
        return json(401, { error: 'Unauthorized.' });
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
    }

    return json(404, { error: 'Endpoint not found.' });
  } catch (err) {
    return json(500, { error: err.message || 'Server error.' });
  }
}
