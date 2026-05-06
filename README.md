# CertForge — Certificate Generator

A fully client-side certificate generation platform. Upload a template image, import a list of names from a CSV or Excel file, position the text visually on a canvas, and batch-export personalized certificates as a ZIP.

No server required. Everything runs in the browser.

---

## Quick Start

### Option A — Open directly in browser
Double-click `index.html` to open it. Everything works except file downloads may be restricted in some browsers when opening a `file://` URL. Use Option B if that happens.

### Option B — Local web server (recommended)

**Python 3 (built-in):**
```bash
cd cert-generator
python3 -m http.server 8080
```
Then open: http://localhost:8080

**Node.js (npx):**
```bash
cd cert-generator
npx serve .
```

**VS Code:** Install the "Live Server" extension, right-click `index.html` → Open with Live Server.

---

## How to Use

### Step 1 — Template
Upload your certificate image (PNG or JPG). Design it first in Canva, Photoshop, or any tool — leave a blank area where the name will appear.

### Step 2 — Database
Upload a CSV or Excel file (.csv, .xlsx, .xls) that contains participant names. The app will auto-detect columns named "name", "participant", "recipient", etc. Select the correct column from the dropdown.

**Example CSV format:**
```
Name,Email,Department
Alice Johnson,alice@example.com,Engineering
Bob Smith,bob@example.com,Marketing
Carol White,carol@example.com,Design
```

### Step 3 — Customize
- **Drag** the blue-outlined text box anywhere on the certificate preview
- Adjust **font family**, **size**, **color**, **bold/italic**, **alignment**, and **shadow**
- Use the preview dropdown to check how different names look

### Step 4 — Generate
Click **Download ZIP** to generate all personalized certificates. They are exported at the full original resolution of your template image and bundled into `certificates.zip`.

Each file is named: `Firstname_Lastname_certificate.png`

---

## Canva Export

Exporting directly to Canva requires:
1. A registered app at [developers.canva.com](https://developers.canva.com)
2. A backend server to handle OAuth (Node.js or Python)
3. Using the Canva Assets API to upload the generated images

For most use cases, download the ZIP and import via **Canva → Uploads → Upload files**.

---

## File Structure

```
cert-generator/
├── index.html          ← entry point
├── css/
│   └── style.css       ← all styles
├── js/
│   └── app.js          ← all logic
└── README.md           ← this file
```

---

## Libraries Used (loaded from CDN)

| Library    | Purpose                        |
|------------|--------------------------------|
| JSZip      | Bundle certificates into a ZIP |
| PapaParse  | Parse CSV files                |
| SheetJS    | Parse Excel (.xlsx / .xls)     |

All libraries are loaded from `cdnjs.cloudflare.com`. An internet connection is required on first load. For fully offline use, download the library files and update the `<script>` tags in `index.html`.

### Offline library downloads
- JSZip: https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js
- PapaParse: https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js
- SheetJS: https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js

Save them to a `libs/` folder and update the script src paths in `index.html`.

---

## Browser Support

Works in all modern browsers: Chrome, Firefox, Edge, Safari.
Requires support for: FileReader API, HTML Canvas, Blob URLs, async/await.

---

## Tips

- **High resolution templates** produce the sharpest output. Aim for at least 2480×1754 px (A4 at 300 dpi).
- **Font size** in the editor is automatically scaled up to match the original template resolution when generating.
- For batches over ~500 names, generation may take 30–60 seconds. The progress bar will keep you updated.
- **Thumbnails** are shown after generation for batches of 24 names or fewer.
