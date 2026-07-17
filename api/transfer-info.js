// api/transfer-info.js
// GET /api/transfer-info?code=AB4KD9
//
// Returns file metadata for a transfer code.
// Does NOT generate a signed URL — that's transfer-download.js only.
//
// Responses:
//   200 { name, size, mimeType, expiresAt, previewable }
//   400 { error: "invalid_code",  message }
//   404 { error: "not_found",     message }
//   410 { error: "expired",       message }
//   500 { error: "server_error",  message }

import { supabase } from './_lib/supabase.js';
import { BUCKET, PREVIEWABLE_MIME_TYPES } from './_lib/constants.js';
import { validateTransferCode } from './_lib/validate.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'method_not_allowed', message: 'Use GET.' });
  }

  // ── 1. Validate Code Format ───────────────────────────────────────────────
  const { code: rawCode } = req.query;
  const codeCheck = validateTransferCode(rawCode);

  if (!codeCheck.valid) {
    return res.status(400).json({ error: 'invalid_code', message: codeCheck.error });
  }

  const code = codeCheck.normalized;

  // ── 2. Lookup Transfer ────────────────────────────────────────────────────
  const { data: transfer, error: dbError } = await supabase
    .from('transfers')
    .select('id, original_name, mime_type, file_size, expires_at, storage_path')
    .eq('id', code)
    .maybeSingle();

  if (dbError) {
    console.error('transfer-info DB error:', dbError);
    return res.status(500).json({ error: 'server_error', message: 'Failed to retrieve transfer.' });
  }

  if (!transfer) {
    return res.status(404).json({
      error: 'not_found',
      message: 'This transfer code does not exist or was mistyped.',
    });
  }

  // ── 3. Expiry Check ───────────────────────────────────────────────────────
  const now = new Date();
  if (now > new Date(transfer.expires_at)) {
    // Opportunistic cleanup — fire-and-forget, don't block the response
    (async () => {
      try {
        await supabase.storage.from(BUCKET).remove([transfer.storage_path]);
        await supabase.from('transfers').delete().eq('id', code);
      } catch (err) {
        console.error('Opportunistic cleanup failed:', err);
      }
    })();

    return res.status(410).json({
      error: 'expired',
      message: 'This transfer has expired and is no longer available.',
    });
  }

  // ── 4. Respond with Metadata (no signed URL) ──────────────────────────────
  return res.status(200).json({
    name:        transfer.original_name,    // textContent-safe (sanitized at upload)
    size:        transfer.file_size,
    mimeType:    transfer.mime_type,
    expiresAt:   transfer.expires_at,
    previewable: PREVIEWABLE_MIME_TYPES.has(transfer.mime_type),
  });
}
