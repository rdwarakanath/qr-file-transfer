// api/upload.js
// POST /api/upload — multipart file upload handler (v2)
//
// Flow:
//   1. Derive client key (hashed IP)
//   2. Rate-limit check (before touching the multipart body where feasible)
//   3. Parse multipart body (formidable)
//   4. Validate file (MIME, extension, size)
//   5. Generate unique Transfer Code
//   6. Upload file to Supabase Storage at a private path
//   7. Insert transfers row
//   8. Return { transferCode, expiresAt, shareUrl } — NEVER storage_path
//
// Returns:
//   200 { transferCode, expiresAt, shareUrl }
//   400 { error: "validation_error", message }
//   429 { error: "rate_limited",     message, retryAfterSeconds }
//   500 { error: "server_error",     message }

import formidable from 'formidable';
import fs from 'fs';
import { supabase } from './_lib/supabase.js';
import { BUCKET, TRANSFER_EXPIRY_SECONDS } from './_lib/constants.js';
import { deriveClientKey, checkRateLimit } from './_lib/rateLimit.js';
import { sanitizeFilename, validateFile } from './_lib/validate.js';
import { generateTransferCode } from './_lib/transferCode.js';
import { randomBytes } from 'crypto';

export const config = {
  api: { bodyParser: false },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed', message: 'Use POST.' });
  }

  // ── 1. Rate Limiting ──────────────────────────────────────────────────────
  const clientKey = deriveClientKey(req);

  let rateResult;
  try {
    rateResult = await checkRateLimit(clientKey);
  } catch (err) {
    console.error('Rate limit check error:', err);
    // Fail open — don't block uploads when the DB is unreachable
    rateResult = { allowed: true };
  }

  if (!rateResult.allowed) {
    res.setHeader('Retry-After', String(rateResult.retryAfterSeconds ?? 60));
    return res.status(429).json({
      error: 'rate_limited',
      message: `Upload limit reached. Try again in ${Math.ceil((rateResult.retryAfterSeconds ?? 60) / 60)} minute(s).`,
      retryAfterSeconds: rateResult.retryAfterSeconds ?? 60,
    });
  }

  // ── 2. Parse Multipart Body ───────────────────────────────────────────────
  const form = formidable({
    maxFileSize: 50 * 1024 * 1024, // 50 MB hard stop at parse level
    multiples: false,
  });

  let fields, files;
  try {
    [fields, files] = await new Promise((resolve, reject) => {
      form.parse(req, (err, f, fi) => {
        if (err) reject(err);
        else resolve([f, fi]);
      });
    });
  } catch (err) {
    const isTooBig = err.code === 1009 || err.message?.includes('maxFileSize');
    if (isTooBig) {
      return res.status(400).json({
        error: 'validation_error',
        message: 'File exceeds the 50 MB limit.',
      });
    }
    console.error('Form parse error:', err);
    return res.status(400).json({ error: 'validation_error', message: 'File upload failed.' });
  }

  const uploadedFile = Array.isArray(files.file) ? files.file[0] : files.file;

  if (!uploadedFile) {
    return res.status(400).json({ error: 'validation_error', message: 'No file received.' });
  }

  // ── 3. Validate File ──────────────────────────────────────────────────────
  const sanitizedName = sanitizeFilename(uploadedFile.originalFilename ?? 'upload');
  const validation = validateFile(
    uploadedFile.mimetype ?? '',
    sanitizedName,
    uploadedFile.size ?? 0
  );

  if (!validation.valid) {
    return res.status(400).json({ error: 'validation_error', message: validation.error });
  }

  // ── 4. Generate Transfer Code ─────────────────────────────────────────────
  let transferCode;
  try {
    transferCode = await generateTransferCode();
  } catch (err) {
    console.error('Transfer code generation failed:', err);
    return res.status(500).json({ error: 'server_error', message: 'Could not generate transfer code.' });
  }

  // ── 5. Build Storage Path ─────────────────────────────────────────────────
  // Path format: objects/<transferCode>/<randomSuffix>_<sanitizedName>
  // The client NEVER sees this path — only the transferCode is returned.
  const randomSuffix = randomBytes(6).toString('hex');
  const storagePath = `objects/${transferCode}/${randomSuffix}_${sanitizedName}`;

  // ── 6. Upload to Supabase Storage ─────────────────────────────────────────
  let fileData;
  try {
    fileData = fs.readFileSync(uploadedFile.filepath || uploadedFile.path);
  } catch (err) {
    console.error('File read error:', err);
    return res.status(500).json({ error: 'server_error', message: 'Failed to read uploaded file.' });
  }

  const { error: storageError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, fileData, {
      contentType: uploadedFile.mimetype,
      upsert: false,
    });

  if (storageError) {
    console.error('Supabase storage upload error:', storageError);
    return res.status(500).json({ error: 'server_error', message: 'File storage failed.' });
  }

  // ── 7. Insert transfers Row ───────────────────────────────────────────────
  const now = new Date();
  const expiresAt = new Date(now.getTime() + TRANSFER_EXPIRY_SECONDS * 1000);

  const { error: dbError } = await supabase.from('transfers').insert({
    id:            transferCode,
    storage_path:  storagePath,
    original_name: sanitizedName,
    mime_type:     uploadedFile.mimetype,
    file_size:     uploadedFile.size,
    expires_at:    expiresAt.toISOString(),
  });

  if (dbError) {
    // Storage upload succeeded but DB insert failed — attempt to clean up the orphaned file
    console.error('DB insert error:', dbError);
    await supabase.storage.from(BUCKET).remove([storagePath]).catch(() => {});
    return res.status(500).json({ error: 'server_error', message: 'Transfer record creation failed.' });
  }

  // ── 8. Build Share URL and Respond ───────────────────────────────────────
  // Remove trailing slash from base URL if present
  const baseUrl = (process.env.BASE_URL || `https://${req.headers.host}`).replace(/\/$/, '');
  const shareUrl = `${baseUrl}/receive?id=${transferCode}`;

  return res.status(200).json({
    transferCode,
    expiresAt: expiresAt.toISOString(),
    shareUrl,
  });
}
