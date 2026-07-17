// api/_lib/transferCode.js
// Generates cryptographically secure 6-character Transfer Codes.
// Collision-checks against the transfers table, retries up to CODE_MAX_RETRIES times.

import { randomBytes } from 'crypto';
import { supabase } from './supabase.js';
import { CODE_ALPHABET, CODE_LENGTH, CODE_MAX_RETRIES } from './constants.js';

// ─────────────────────────────────────────────────────────────────────────────
// Single Code Generation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate one random transfer code from the allowed alphabet.
 * Uses crypto.randomBytes — NOT Math.random().
 *
 * @returns {string} e.g. "AB4KD9"
 */
function generateCode() {
  const alphabetLength = CODE_ALPHABET.length;
  let code = '';

  // Draw CODE_LENGTH random bytes; map each byte to an alphabet index.
  // We use rejection sampling implicitly: the alphabet length (32) divides
  // evenly into 256, so there's no modulo bias.
  const bytes = randomBytes(CODE_LENGTH * 2); // generate extra to avoid re-draw
  let i = 0;

  while (code.length < CODE_LENGTH) {
    if (i >= bytes.length) {
      // Extremely unlikely — refresh the byte pool
      const fresh = randomBytes(CODE_LENGTH * 2);
      fresh.copy(bytes);
      i = 0;
    }
    const byte = bytes[i++];
    // Reject bytes >= (256 - 256 % alphabetLength) to eliminate bias
    const limit = 256 - (256 % alphabetLength);
    if (byte < limit) {
      code += CODE_ALPHABET[byte % alphabetLength];
    }
  }

  return code;
}

// ─────────────────────────────────────────────────────────────────────────────
// Collision-Checked Code (the public API)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate a Transfer Code that doesn't already exist in the transfers table.
 * Retries up to CODE_MAX_RETRIES times before throwing.
 *
 * @returns {Promise<string>} A unique 6-char Transfer Code
 * @throws {Error} If all retry attempts result in collisions (extremely rare)
 */
export async function generateTransferCode() {
  for (let attempt = 1; attempt <= CODE_MAX_RETRIES; attempt++) {
    const code = generateCode();

    // Check collision — select only the id column to keep the query minimal
    const { data, error } = await supabase
      .from('transfers')
      .select('id')
      .eq('id', code)
      .maybeSingle();

    if (error) {
      throw new Error(`Transfer code collision check failed: ${error.message}`);
    }

    if (!data) {
      // No existing row with this code — it's unique
      return code;
    }

    // Collision detected — retry
    console.warn(`Transfer code collision on attempt ${attempt}: ${code}`);
  }

  throw new Error(
    `Failed to generate a unique transfer code after ${CODE_MAX_RETRIES} attempts.`
  );
}
