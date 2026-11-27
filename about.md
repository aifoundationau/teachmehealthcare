# About Teach Me Healthcare (`healthlms`)

> **Copyright, all rights reserved, David Robertson**  
> **Platform Tag:** `healthlms` | **Educational Notice:** All AI analyses, definitions, and case discussions are for healthcare education and training only and do not constitute clinical diagnosis.

**Teach Me Healthcare** is a cloud-native, collaborative medical imaging workstation and remote healthcare training Learning Management System (LMS). It brings together an interactive diagnostic scan viewer, multi-role collaborative classroom discussions, pre-upload AI physician scan inspection, geolocation-matched regional health news, worldwide peer-reviewed academic literature, and Australian-compliant billing and governance in one responsive interface.

---

## Core Capabilities

### 1. Interactive Diagnostic Scan Viewer (`DiagnosticViewer.tsx`)
- **Image Inspection Controls:** Smooth pan and drag, scroll-wheel zoom (`0.4x` to `4.0x`), brightness and contrast windowing, and negative/inversion mode for radiographic density review.
- **Clinical Measurement & Annotations:** Interactive calibrated millimeter caliper/ruler tool alongside toggleable diagnostic overlays (ellipses, arrows, calipers, and finding labels).
- **Spot-the-Pathology Heatmap Challenges (Exam Mode):** Toggling **Exam Mode** hides all faculty ellipses, arrows, and finding spoilers by default. Students click or drag bounding boxes over suspected pathology; the viewer computes **Intersection-over-Union (IoU)** against faculty ground-truth coordinates, reveals a radial pathology heatmap, and awards full (`10/10`) or partial marks (`2/10`–`8/10`).
- **Multimodal Cohort Switching:** Instant switching across curated teaching cases (AP/Lateral Chest X-Ray, High-Res Contrast CT Thorax, Thoracic POCUS Ultrasound, 3T Brain T2/FLAIR MRI) and community-uploaded scans (`RelatedScansPanel.tsx`).

### 2. Complete Medical Imaging & Anatomy Taxonomies
- **258 Medical Imaging Modalities** (`frontend/src/lib/imagingModalities.ts`): Complete searchable catalog covering plain radiography, fluoroscopy & contrast GI/urogenital studies, angiography & interventional imaging, mammography & bone densitometry, CT (MDCT, HRCT, CBCT, DECT, PC-CT, CTA, CTP), MRI (T1/T2/FLAIR/STIR/DWI/DTI/PWI/fMRI/MRA/MRCP/CMR/7T), ultrasound & echocardiography (POCUS, eFAST, TTE, TEE, Doppler, elastography), nuclear medicine & PET/SPECT, optical/ophthalmic imaging, endoscopy, dermatology, spectroscopy, digital pathology, and particle imaging.
- **325 Anatomical Body Regions** (`frontend/src/lib/bodyRegions.ts`): Detailed anatomical index covering head & intracranial neuroanatomy, face/orbit/ENT/otology, neck triangles, thorax/mediastinum/heart/lungs, abdomen/hepatobiliary/GI/retroperitoneum, pelvis/perineum/urology/gynecology, spine & neural axis, upper & lower limb joints/compartments, and systemic vascular/lymphatic/plexus systems.
- **Workstation Syllabus Index & Smart Autocomplete:** Inline tab/ghost-text completion in the upload modal (`UploadScanModal.tsx`) and a searchable syllabus index modal (`RelatedScansPanel.tsx`).

### 3. Pre-Upload AI Physician Scan Intake & De-Identification
- **AI Physician Visual Inspection (`physician-scan-intake-agent`):** As soon as a clinician selects or drops a JPEG, PNG, or WebP scan into `UploadScanModal.tsx`, `POST /api/ai/scan-intake` (`frontend/src/server/scanIntakeAgent.ts`) inspects the image using an **Attending Diagnostic Physician / Radiologist** persona powered by Google Gemini (`gemini-3.5-flash` with deterministic fallback).
- **Editable Human-in-the-Loop (HITL) Draft:** Automatically suggests a case title, imaging modality, and anatomical body region, and pre-fills the **Clinical Description & Findings** textarea so the uploader can review and edit the description before confirming **"Upload & Publish"**.
- **Privacy & EXIF/GPS Stripping:** Automatically removes EXIF, XMP, ICC, camera, date, and GPS metadata via `sharp` (`frontend/src/server/imgbb.ts`) and requires explicit de-identification certification before hosting. Cloud image hosting details are disclosed in `/privacy` and `/terms#privacy`.

### 4. Collaborative Classroom & Medical Intelligence Agent
- **Multi-Role Case Discussions (`CollaborativeCaseroom.tsx`):** Real-time threaded discussions between Physicians, Teachers, and Students tied to each active scan.
- **Classroom Medical Definition Extraction (`medical-classroom-intelligence-agent`):** `POST /api/ai/classroom-agent` (`frontend/src/server/classroomAgent.ts`) monitors classroom messages and scan context to extract clinical conditions, radiological signs, anatomical landmarks, pathophysiology, and procedures—linking each term to authoritative references (**NCBI StatPearls & MeSH**, **Fleischner Society**, **RANZCR**, **WHO**, **The Lancet Neurology**).
- **Local Regional News (`LocalizedRegionalNews.tsx`):** Automatically scours regional health bulletins and news closest to the user's configured geolocation (`suburb`, `state`, `postcode`, `country`), with clickable external `https://` source links on every article and modal.
- **Worldwide Academic Research Articles (`AcademicResearch.tsx`):** Retrieves the most relevant, up-to-date peer-reviewed academic literature **worldwide** from **NCBI PubMed E-Utilities** and **Google Scholar**—strictly **independent of geolocation**—complete with abstract previews, PubMed/DOI metadata, direct PDF links where available, and quick-filter pills for classroom conditions.

### 5. AI Vision Analysis & Semantic RAG Search
- **On-Demand Vision Reports (`/api/ai/analyze/[imageId]`):** Generates and caches structured educational radiology reports using `gemini-3.5-flash`, always carrying the mandatory educational disclaimer.
- **Vector Semantic Search & Q&A (`/api/search`, `/api/ai/ask`):** Indexes clinical annotations, classroom comments, and AI analyses using 768-dimension `gemini-embedding-2` vectors stored in PostgreSQL / PGlite (`pgvector` HNSW index) to answer student questions grounded in real faculty annotations.
- **Multi-Model MCP Compatibility:** Agent workflows support `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `claude-haiku-4.5`, `gpt-6-luna`, and `gemini-3.8-flash` with strict Zod `.strict()` contracts and deterministic fallbacks.

### 6. Regional Geolocation, Weather & Synchronized Clinic Clock
- **Geotag & Time Settings (`GeolocationModal.tsx`):** Supports one-click GPS auto-detection (via OpenStreetMap Nominatim reverse geocoding) or manual suburb, state, postcode, and country selection.
- **Live Local Weather & Clock:** Displays real-time local weather telemetry and a synchronized clinic clock in the footer bar with configurable IANA timezones, date formats (`DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`), and `12h`/`24h` time display.

### 7. Authentication, RBAC, AUD Pricing & Compliance
- **Identity & SuperAdmin RBAC:** Firebase / Google OAuth authentication with server-verified RS256 JWTs (`frontend/src/server/auth.ts`), plus a SuperAdmin Role & Permissions Engine (`RolePermissionsModal.tsx`).
- **Token Economy & AUD Invoicing:** Whole-number token and Australian Dollar (`AUD`) pricing (`/pricing`), displaying AUD-only in Australia/New Zealand and live ECB/Frankfurter USD estimates for international visitors (`frontend/src/lib/money.ts`). Payments run via Stripe Hosted Checkout (PCI DSS SAQ A), with written refund & SuperAdmin messaging (`/terms`, `/admin/messages`).
- **Governance & Compliance Ledgers:** Documented end-to-end in [data-contracts.md](file:///y:/Antigravity%20Projects/teach-me-health/data-contracts.md), [ISO27001.txt](file:///y:/Antigravity%20Projects/teach-me-health/ISO27001.txt), [ISO42001.txt](file:///y:/Antigravity%20Projects/teach-me-health/ISO42001.txt), and [privacy/page.tsx](file:///y:/Antigravity%20Projects/teach-me-health/frontend/src/app/privacy/page.tsx).
