// api/cleanup.js
// GET /api/cleanup — Cron job: delete expired transfers from DB + Storage
//
// Triggered by Vercel cron at 03:00 UTC daily (vercel.json).
// Also handles opportunistic per-request cleanup (transfer-info, transfer-download).
//
// Process:
//   1. Query all transfers where expires_at < now()
//   2. Batch-delete their storage objects
//   3. Batch-delete the DB rows
//   4. Return { message, deleted }
//
// Responses:
//   200 { message, deleted }
//   500 { error: "server_error", message }

import { supabase } from './_lib/supabase.js';
import { BUCKET } from './_lib/constants.js';

export default async function handler(req, res) {
  try {
    // ── 1. Find Expired Transfers ─────────────────────────────────────────
    const now = new Date().toISOString();

    const { data: expired, error: queryError } = await supabase
      .from('transfers')
      .select('id, storage_path')
      .lt('expires_at', now);

    if (queryError) {
      console.error('Cleanup query error:', queryError);
      return res.status(500).json({ error: 'server_error', message: 'Failed to query expired transfers.' });
    }

    if (!expired || expired.length === 0) {
      return res.status(200).json({ message: 'No expired transfers to clean up.', deleted: 0 });
    }

    // ── 2. Delete Storage Objects ─────────────────────────────────────────
    const storagePaths = expired.map((t) => t.storage_path);

    // Supabase Storage remove accepts an array of paths
    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove(storagePaths);

    if (storageError) {
      // Log but continue — storage might already be gone; prioritize DB cleanup
      console.error('Storage cleanup error (continuing):', storageError);
    }

    // ── 3. Delete DB Rows ─────────────────────────────────────────────────
    const ids = expired.map((t) => t.id);

    const { error: deleteError } = await supabase
      .from('transfers')
      .delete()
      .in('id', ids);

    if (deleteError) {
      console.error('DB row deletion error:', deleteError);
      return res.status(500).json({ error: 'server_error', message: 'Failed to delete expired transfer records.' });
    }

    console.log(`Cleanup complete: deleted ${expired.length} expired transfer(s).`);

    return res.status(200).json({
      message: `Cleanup complete. Removed ${expired.length} expired transfer(s).`,
      deleted: expired.length,
    });

  } catch (err) {
    console.error('Cleanup crash:', err);
    return res.status(500).json({ error: 'server_error', message: 'Unexpected cleanup error.' });
  }
}
