export interface GasResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function isGasConfigured(): boolean {
  const url = process.env.GAS_WEB_APP_URL?.trim();
  const secret = process.env.GAS_SHARED_SECRET?.trim();
  return Boolean(url && secret);
}

/**
 * Validates that GAS_WEB_APP_URL strictly points to Google Apps Script HTTPS host
 * to block SSRF / arbitrary outbound host calls.
 */
function validateGasUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('GAS_WEB_APP_URL must use HTTPS.');
  }
  const allowedHosts = new Set(['script.google.com', 'script.googleusercontent.com']);
  if (!allowedHosts.has(parsed.hostname)) {
    throw new Error('GAS_WEB_APP_URL must target script.google.com.');
  }
  return parsed;
}

export async function callGasAction<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<GasResponse<T>> {
  const rawUrl = process.env.GAS_WEB_APP_URL?.trim();
  const secret = process.env.GAS_SHARED_SECRET?.trim();
  if (!rawUrl || !secret) {
    return { ok: false, error: 'Google Apps Script bridge is not configured.' };
  }

  const targetUrl = validateGasUrl(rawUrl);
  const response = await fetch(targetUrl.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      action,
      secret,
      payload,
    }),
    redirect: 'follow',
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Google Apps Script returned HTTP ${response.status}. In Apps Script, go to Deploy -> Manage deployments -> Edit, set "Who has access" to "Anyone" (not "Only myself"), and ensure GAS_WEB_APP_URL ends with "/exec".`,
    );
  }
  if (!response.ok) {
    throw new Error(`Google Apps Script returned HTTP ${response.status}`);
  }

  const rawText = await response.text();
  try {
    return JSON.parse(rawText) as GasResponse<T>;
  } catch {
    throw new Error(
      'Google Apps Script returned HTML instead of JSON. Ensure the Web App is deployed with "Who has access: Anyone" and GAS_WEB_APP_URL ends in /exec.',
    );
  }
}
