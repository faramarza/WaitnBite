import type { Env } from './index';

/**
 * Caller identity and metering.
 *
 * Both go through Supabase's REST surface rather than a Postgres driver, which
 * keeps the worker dependency-free and lets Supabase enforce RLS on our behalf:
 * the quota call is made *as the user*, so it can only ever touch their row.
 */

export interface CallerIdentity {
  id: string;
  email?: string;
  isPro: boolean;
}

/**
 * Validates the app's access token by asking Supabase who it belongs to.
 * An invalid or expired token yields null and the request is refused before any
 * inference is paid for.
 */
export async function verifyToken(env: Env, token: string): Promise<CallerIdentity | null> {
  try {
    const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: env.SUPABASE_SERVICE_KEY,
        authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) return null;

    const user = (await response.json()) as {
      id: string;
      email?: string;
      app_metadata?: Record<string, unknown>;
    };
    if (!user?.id) return null;

    // Entitlement is written to app_metadata by the RevenueCat webhook, so the
    // client can't claim Pro by editing anything it controls.
    const entitlement = user.app_metadata?.entitlement;

    return { id: user.id, email: user.email, isPro: entitlement === 'pro' };
  } catch {
    return null;
  }
}

export interface QuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
}

/**
 * Claims one free scan for this user, atomically.
 *
 * Called with the *user's* token so the security-definer function runs under
 * their identity. Fails closed: if the counter can't be reached we decline the
 * scan rather than handing out unlimited free inference.
 */
export async function consumeScan(env: Env, token: string, limit: number): Promise<QuotaResult> {
  try {
    const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/consume_ai_scan`, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SERVICE_KEY,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_limit: limit }),
    });
    if (!response.ok) return { allowed: false, used: limit, limit };

    const rows = (await response.json()) as { allowed: boolean; used: number; limit: number }[];
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return { allowed: false, used: limit, limit };

    return { allowed: Boolean(row.allowed), used: row.used, limit: row.limit ?? limit };
  } catch {
    return { allowed: false, used: limit, limit };
  }
}
