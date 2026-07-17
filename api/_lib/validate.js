// api/_lib/validate.js
// File validation and filename sanitization utilities.

import path from 'path';
import {
  ALLOWED_TYPES,
  MAX_FILE_SIZE,
  MAX_FILENAME_LENGTH,
  CODE_ALPHABET,
  CODE_LENGTH,
} from './constants.js';

// ─────────────────────────────────────────────────────────────────────────────
// Filename Sanitization
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Sanitize a filename to be safe for storage and display.
 * - Strips path separators (prevents path traversal)
 * - Removes null bytes and ASCII control characters
 * - Collapses multiple dots (no ../ tricks)
 * - Limits length
 * - Falls back to "upload" if empty after sanitization
 *
 * @param {string} rawName - The original filename from the client
 * @returns {string} Safe filename (basename only, no directory components)
 */
export function sanitizeFilename(rawName) {
  if (typeof rawName !== 'string') return 'upload';

  // Extract basename only — strip any directory path the client may send
  let name = path.basename(rawName);

  // Remove null bytes and ASCII control characters (0x00–0x1F, 0x7F)
  // eslint-disable-next-line no-control-regex
  name = name.replace(/[\x00-\x1F\x7F]/g, '');

  // Remove characters that are unsafe on most filesystems / URLs
  name = name.replace(/[<>:"/\\|?*]/g, '_');

  // Collapse sequences of dots to prevent tricks like "../../"
  name = name.replace(/\.{2,}/g, '.');

  // Trim leading/trailing dots and spaces
  name = name.replace(/^[\s.]+|[\s.]+$/g, '');

  // Clamp length — preserve extension
  if (name.length > MAX_FILENAME_LENGTH) {
    const ext = path.extname(name);          // includes the dot
    const base = path.basename(name, ext);
    const maxBase = MAX_FILENAME_LENGTH - ext.length;
    name = base.slice(0, maxBase) + ext;
  }

  return name || 'upload';
}

// ─────────────────────────────────────────────────────────────────────────────
// File Validation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validate a file's MIME type, extension, and size.
 * Rejects mismatches between declared MIME and actual extension (prevents spoofing).
 *
 * @param {string} mimetype  - Declared MIME type from the multipart header
 * @param {string} filename  - Sanitized original filename (used to extract extension)
 * @param {number} size      - File size in bytes
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateFile(mimetype, filename, size) {
  // 1. Size check
  if (!size || size <= 0) {
    return { valid: false, error: 'File is empty.' };
  }
  if (size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File exceeds the 50 MB limit (received ${(size / 1024 / 1024).toFixed(1)} MB).`,
    };
  }

  // 2. MIME type check — must be in the allow-list
  const allowedExtensions = ALLOWED_TYPES[mimetype];
  if (allowedExtensions === undefined) {
    return { valid: false, error: `File type "${mimetype}" is not allowed.` };
  }

  // 3. Extension / MIME cross-check (skip if extensions list is empty, e.g. octet-stream)
  if (allowedExtensions.length > 0) {
    const ext = path.extname(filename).replace(/^\./, '').toLowerCase();
    if (!allowedExtensions.includes(ext)) {
      return {
        valid: false,
        error: `File extension ".${ext}" does not match the declared type "${mimetype}".`,
      };
    }
  }

  return { valid: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Transfer Code Validation
// ─────────────────────────────────────────────────────────────────────────────

// Build a regex from the allowed alphabet for fast validation
const CODE_REGEX = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/**
 * Validate that a transfer code matches the expected format.
 * Does NOT check whether the code exists in the database.
 *
 * @param {string} code
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateTransferCode(code) {
  if (typeof code !== 'string') {
    return { valid: false, error: 'Transfer code must be a string.' };
  }
  const normalized = code.trim().toUpperCase();
  if (!CODE_REGEX.test(normalized)) {
    return {
      valid: false,
      error: `Invalid transfer code format. Expected ${CODE_LENGTH} uppercase alphanumeric characters.`,
    };
  }
  return { valid: true, normalized };
}
