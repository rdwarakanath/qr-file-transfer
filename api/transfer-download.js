// api/transfer-download.js
// GET /api/transfer-download?code=AB4KD9
//
// Generates a short-lived signed URL for the stored file.
// This is the ONLY endpoint that ever calls createSignedUrl.
// Call it both for preview rendering AND for the Download button click.
//
// Also increments download_count on success.
//
// Responses:
//   200 { signedUrl }
//   400 { error: "invalid_code",  message }
//   404 { error: "not_found",     message }
//   410 { error: "expired",       message }
//   500 { error: "server_error",  message }

import { supabase } from './_lib/supabase.js';
import { BUCKET, SIGNED_URL_EXPIRY_SECONDS } from './_lib/constants.js';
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
    .select('id, storage_path, expires_at, download_count')
    .eq('id', code)
    .maybeSingle();

  if (dbError) {
    console.error('transfer-download DB error:', dbError);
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
    // Opportunistic cleanup — fire-and-forget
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

  // ── 4. Generate Signed URL ────────────────────────────────────────────────
  // Short expiry (60s) — download starts immediately, so 60s is plenty
  const { data: signedData, error: signedError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(transfer.storage_path, SIGNED_URL_EXPIRY_SECONDS);

  if (signedError || !signedData?.signedUrl) {
    console.error('Signed URL error:', signedError);
    return res.status(500).json({ error: 'server_error', message: 'Failed to generate download link.' });
  }

  // ── 5. Increment download_count (fire-and-forget — don't block response) ──
  supabase
    .from('transfers')
    .update({ download_count: transfer.download_count + 1 })
    .eq('id', code)
    .then(({ error }) => {
      if (error) console.error('download_count increment error:', error);
    });

  // ── 6. Return Signed URL ──────────────────────────────────────────────────
  return res.status(200).json({ signedUrl: signedData.signedUrl });
}
