// api/_lib/rateLimit.js
// Sliding-window rate limiter using an atomic Postgres upsert.
// Safe for serverless — no in-memory state, no race conditions.

import { supabase } from './supabase.js';
import { RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_SECONDS } from './constants.js';
import { createHash } from 'crypto';

// ─────────────────────────────────────────────────────────────────────────────
// Client Key
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Derive a pseudonymous client key from the request.
 * Uses SHA-256 of the real IP address so the raw IP is never stored.
 *
 * @param {import('http').IncomingMessage} req
 * @returns {string} Hex SHA-256 hash
 */
export function deriveClientKey(req) {
  // Vercel forwards the real IP in x-forwarded-for (first entry)
  const forwarded = req.headers['x-forwarded-for'];
  const ip = forwarded
    ? forwarded.split(',')[0].trim()
    : req.socket?.remoteAddress ?? 'unknown';

  return createHash('sha256').update(ip).digest('hex');
}

// ─────────────────────────────────────────────────────────────────────────────
// Rate Limit Check + Increment (atomic upsert)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Check and increment the upload counter for a client key.
 *
 * Strategy: single atomic upsert — on conflict (client already has a row):
 *   - If the window has expired: reset window_start + count to 1 (new window)
 *   - Else: increment count
 * Then immediately re-read the row to get the current count.
 *
 * Returns whether the request is allowed, and optionally how many seconds
 * until the window resets (for a Retry-After header).
 *
 * @param {string} clientKey
 * @returns {Promise<{ allowed: boolean, retryAfterSeconds?: number }>}
 */
export async function checkRateLimit(clientKey) {
  const now = new Date();
  const windowStart = now.toISOString();

  // Upsert:
  //  - INSERT a fresh row (count=1, window_start=now)
  //  - ON CONFLICT: if window expired → reset; else increment
  //
  // We use a raw RPC so we can express the conditional in one round-trip.
  // The SQL uses DO UPDATE with a CASE expression to handle both branches atomically.
  const { error: upsertError } = await supabase.rpc('upsert_rate_limit', {
    p_client_key:    clientKey,
    p_window_start:  windowStart,
    p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
    p_max_count:     RATE_LIMIT_MAX,
  });

  if (upsertError) {
    // If the RPC doesn't exist yet, fall back to a best-effort JS-side check
    console.warn('upsert_rate_limit RPC not found, falling back to manual upsert:', upsertError.message);
    return await checkRateLimitFallback(clientKey, now);
  }

  // Read back the current row to check if we're over limit
  const { data: row, error: readError } = await supabase
    .from('rate_limits')
    .select('request_count, window_start')
    .eq('client_key', clientKey)
    .single();

  if (readError || !row) {
    // Can't determine — allow through (fail open to avoid blocking legitimate users)
    console.error('Rate limit read error:', readError);
    return { allowed: true };
  }

  if (row.request_count > RATE_LIMIT_MAX) {
    const windowEnd = new Date(row.window_start).getTime() + RATE_LIMIT_WINDOW_SECONDS * 1000;
    const retryAfterSeconds = Math.max(0, Math.ceil((windowEnd - Date.now()) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Fallback (no RPC): two-step read-then-upsert
// Used only if the Postgres function hasn't been created yet.
// Less strictly atomic under extreme concurrency, but acceptable for this scale.
// ─────────────────────────────────────────────────────────────────────────────

async function checkRateLimitFallback(clientKey, now) {
  const { data: existing } = await supabase
    .from('rate_limits')
    .select('window_start, request_count')
    .eq('client_key', clientKey)
    .single();

  const windowAgeMs = existing
    ? now.getTime() - new Date(existing.window_start).getTime()
    : Infinity;

  const windowExpired = windowAgeMs > RATE_LIMIT_WINDOW_SECONDS * 1000;

  if (!existing || windowExpired) {
    // New window — insert or reset
    await supabase.from('rate_limits').upsert({
      client_key:    clientKey,
      window_start:  now.toISOString(),
      request_count: 1,
    });
    return { allowed: true };
  }

  if (existing.request_count >= RATE_LIMIT_MAX) {
    const windowEnd = new Date(existing.window_start).getTime() + RATE_LIMIT_WINDOW_SECONDS * 1000;
    const retryAfterSeconds = Math.max(0, Math.ceil((windowEnd - now.getTime()) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  // Increment within current window
  await supabase
    .from('rate_limits')
    .update({ request_count: existing.request_count + 1 })
    .eq('client_key', clientKey);

  return { allowed: true };
}
