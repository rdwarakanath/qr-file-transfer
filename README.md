# 📦 QR File Transfer App – LetsTransfer

A fast and secure web app to transfer files between devices using QR codes.  
Upload a file on one device, scan the QR on another, preview the file, and download it instantly — no login required.

🔗 Live Demo: https://qr-file-transfer-sigma.vercel.app/

---

## Features

-  Upload files from browser
-  Instant QR code generation
-  Scan QR to open download page
-  File preview (Images & PDFs)
-  One-click download
-  Auto-expiring links (10 minutes)
-  Automatic cleanup using cron jobs
-  Secure signed URLs via Supabase

---

## Tech Stack

### Frontend
- HTML5
- CSS3
- Vanilla JavaScript

### Backend (Serverless)
- Vercel Serverless Functions
- Node.js

### Storage
- Supabase Storage
- Signed download URLs

---

## 📂 Project Structure
    qr-file-transfer/
    │
    ├── api/
    │ ├── upload.js # Handles file upload to Supabase
    │ ├── file-info.js # Generates signed URL + file metadata
    │ └── cleanup.js # Deletes expired files (cron job)
    │
    ├── index.html # Upload page + QR generator
    ├── download.html # Landing page with preview + download
    ├── vercel.json # Cron job configuration
    ├── package.json
    └── README.md

---

##  How It Works

1. User uploads a file on `index.html`
2. File is sent to `/api/upload`
3. Server uploads file to Supabase Storage
4. A landing page URL is generated:  
   `/download.html?path=<filename>`
5. QR code is created for that URL
6. Second device scans QR → opens download page
7. `/api/file-info` generates signed URL for secure access
8. File can be previewed and downloaded

---

##  Security

- Files are accessed only via **signed URLs**
- Links automatically expire after 10 minutes
- No public bucket exposure

---

##  Auto Cleanup

A Vercel cron job runs periodically to delete old files from storage, preventing storage overflow.

Configured in `vercel.json`.

---

##  Limitations

- Max file size: 50 MB (Supabase free tier)
- Preview supported only for images and PDFs
- Free Vercel plan allows limited cron frequency

---

##  Future Improvements

- Multiple file upload
- Password-protected transfers
- File size display
- Download analytics
- Mobile-first UI improvements

---

##  Author

**Dwarakanath R**  
Second-year CSE student | Python & Full-Stack Enthusiast  
GitHub: https://github.com/rdwarakanath

---

If you like this project, feel free to ⭐ star the repo!
