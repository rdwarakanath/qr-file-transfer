// api/_lib/constants.js
// Central configuration — single source of truth for all limits, names, and allow-lists.

// ─────────────────────────────────────────────────────────────────────────────
// Storage
// ─────────────────────────────────────────────────────────────────────────────

/** Supabase Storage bucket name */
export const BUCKET = 'Fileshare';

// ─────────────────────────────────────────────────────────────────────────────
// Transfers
// ─────────────────────────────────────────────────────────────────────────────

/** Transfer expiry in seconds (10 minutes) */
export const TRANSFER_EXPIRY_SECONDS = 10 * 60;

/** Maximum file size in bytes (50 MB) */
export const MAX_FILE_SIZE = 50 * 1024 * 1024;

/** Signed URL lifetime in seconds — short-lived, download starts immediately */
export const SIGNED_URL_EXPIRY_SECONDS = 60;

// ─────────────────────────────────────────────────────────────────────────────
// Transfer Code
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Alphabet for Transfer Code generation.
 * Uppercase alphanumeric with ambiguous characters removed: 0, O, 1, I, L
 */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Length of generated Transfer Codes */
export const CODE_LENGTH = 6;

/** Max collision-retry attempts before giving up */
export const CODE_MAX_RETRIES = 5;

// ─────────────────────────────────────────────────────────────────────────────
// Rate Limiting
// ─────────────────────────────────────────────────────────────────────────────

/** Max uploads per window per client */
export const RATE_LIMIT_MAX = 10;

/** Rate limit window in seconds (10 minutes) */
export const RATE_LIMIT_WINDOW_SECONDS = 10 * 60;

// ─────────────────────────────────────────────────────────────────────────────
// File Validation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Allowed MIME types mapped to their valid file extensions.
 * Both MUST match — a mismatch is rejected (prevents extension spoofing).
 */
export const ALLOWED_TYPES = {
  // Images
  'image/jpeg':       ['jpg', 'jpeg'],
  'image/png':        ['png'],
  'image/gif':        ['gif'],
  'image/webp':       ['webp'],
  'image/svg+xml':    ['svg'],
  'image/bmp':        ['bmp'],
  'image/tiff':       ['tif', 'tiff'],
  // Documents
  'application/pdf':  ['pdf'],
  'text/plain':       ['txt', 'md', 'log', 'csv'],
  'text/csv':         ['csv'],
  'text/markdown':    ['md', 'markdown'],
  // Archives
  'application/zip':                    ['zip'],
  'application/x-rar-compressed':       ['rar'],
  'application/x-7z-compressed':        ['7z'],
  'application/gzip':                   ['gz'],
  'application/x-tar':                  ['tar'],
  // Office
  'application/msword':                                                          ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':    ['docx'],
  'application/vnd.ms-excel':                                                   ['xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':         ['xlsx'],
  'application/vnd.ms-powerpoint':                                              ['ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
  // Audio
  'audio/mpeg':   ['mp3'],
  'audio/wav':    ['wav'],
  'audio/ogg':    ['ogg'],
  'audio/mp4':    ['m4a'],
  'audio/aac':    ['aac'],
  'audio/flac':   ['flac'],
  // Video
  'video/mp4':        ['mp4'],
  'video/webm':       ['webm'],
  'video/ogg':        ['ogv'],
  'video/quicktime':  ['mov'],
  'video/x-msvideo':  ['avi'],
  'video/x-matroska': ['mkv'],
  // Code / JSON (useful for developer transfers)
  'application/json': ['json'],
  // Generic binary fallback — extension checked separately
  'application/octet-stream': [],
};

/**
 * MIME types that support inline preview on the Receive tab.
 * Only these trigger the preview pane — everything else shows a generic file icon.
 */
export const PREVIEWABLE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'image/bmp',
  'application/pdf',
]);

/** Maximum original filename length (chars) after sanitization */
export const MAX_FILENAME_LENGTH = 200;
