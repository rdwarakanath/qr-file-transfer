# LetsTransfer (v2)

A fast, secure, and modern web application for instant file transfer between devices.
Users can upload a file on one device and download it on another by scanning a generated QR code or entering a 6-character Transfer Code. The application operates securely without requiring user authentication.

Live Demonstration: https://qr-file-transfer-sigma.vercel.app/

---

## Features (v2)

- **Neumorphic User Interface:** A modern soft-UI design system incorporating intuitive micro-interactions and support for reduced-motion preferences.
- **Mobile-First Single Page Application:** A responsive SPA architecture featuring seamless transitions between Send and Receive states.
- **Transfer Codes:** Files can be accessed either via a scanned QR code or a cryptographically secure 6-character alphanumeric code (e.g., `AB4KD9`).
- **Auto-Expiring Links:** All transfers automatically expire and are securely purged from the system after 10 minutes.
- **Enterprise-Grade Security:**
  - Files are served exclusively via short-lived signed URLs.
  - Internal storage paths are strictly isolated from the client side.
  - Rate limiting is enforced atomically at the database level to prevent abuse.
  - Comprehensive server-side validation is implemented for file sizes, MIME types, and file extensions.
- **Automated Data Cleanup:** A scheduled cron job automatically purges expired records from the database and deletes orphaned objects from storage.

---

## Technology Stack

### Frontend
- HTML5, CSS3, Vanilla JavaScript
- Zero-dependency architecture

### Backend (Serverless)
- Vercel Serverless Functions (Node.js)
- Edge-optimized ES Modules

### Database & Storage
- Supabase PostgreSQL (`transfers` and `rate_limits` tables)
- Supabase Storage (Private Bucket)

---

## Project Structure

```text
qr-file-transfer/
│
├── api/
│   ├── _lib/
│   │   ├── supabase.js      # Supabase singleton client configuration
│   │   ├── constants.js     # Shared configuration (buckets, upload limits)
│   │   ├── rateLimit.js     # IP-based sliding window rate limitation logic
│   │   ├── transferCode.js  # Collision-safe alphanumeric code generator
│   │   └── validate.js      # MIME/Extension validation and sanitization
│   │
│   ├── upload.js            # Upload handler, code generation, and database insertion
│   ├── transfer-info.js     # Metadata retrieval endpoint (excludes signed URLs)
│   ├── transfer-download.js # Generates 60-second signed URLs for secure downloads
│   └── cleanup.js           # Scheduled task to delete expired data
│
├── migrations/
│   └── 001_initial.sql      # Database schema definitions and rate-limiting RPC
│
├── index.html               # Main SPA interface (Send/Receive functionality)
├── vercel.json              # Server routing rewrites and cron schedule definitions
├── package.json             # ES Module configuration and dependencies
└── README.md                # Project documentation
```

---

## System Workflow

1. **Upload Initiation:** A user uploads a file via `index.html` (Send Interface).
2. **Rate Limiting:** The server validates the request against an IP-hashed rate limit to mitigate abuse.
3. **Storage & Validation:** The file undergoes validation, is assigned a secure random storage path, and is uploaded to a private Supabase bucket.
4. **Code Generation:** The server generates a unique, collision-checked 6-character Transfer Code. The UI then presents this code alongside a generated QR code.
5. **Retrieval Initiation:** The receiving user enters the Transfer Code (or scans the QR code) in the Receive Interface.
6. **Metadata Verification:** A request to `/api/transfer-info` confirms validity and returns file metadata (name, size, type).
7. **Secure Download:** Upon initiating the download, `/api/transfer-download` generates a temporary 60-second signed URL to fetch the file securely.
8. **Lifecycle Expiry:** Exactly 10 minutes after creation, the database record and associated file object are automatically destroyed.

---

## Author

**Dwarakanath R**  
Second-year CSE student | Python & Full-Stack Developer  
GitHub: [rdwarakanath](https://github.com/rdwarakanath)
