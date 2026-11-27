# Deskline — Detailed System Architecture

This document describes the end-to-end architecture of **Deskline**, covering the client SPA, Express Backend-for-Frontend (BFF), Firebase Auth & Firestore data layer, 3-role RBAC security model, AI automation pipelines, FY 2026–2027 reporting engine, and production scaling guidance.

---

## 1. High-Level System Architecture

Deskline uses a **Hybrid BFF + Real-Time Firestore** architecture:
- **Real-time operational state** (tickets, threaded comments, user directory, role assignments) flows directly between the React client and **Cloud Firestore** over WebSocket listeners (`onSnapshot`), protected by server-enforced **Firestore Security Rules**.
- **Sensitive server-side capabilities** (Gemini AI triage, Gemini thread summarization/drafting, and magic-byte validated file uploads) are isolated behind an **Express 4 BFF (`server.ts`)** so API keys and upload validation never execute in the browser.

```mermaid
flowchart TB
    subgraph Client["Browser — React 19 + TypeScript + Tailwind v4 SPA"]
        UI["Workspace Shell (App.tsx)<br/>Dashboard · Queue · FY26-27 Reports · Analytics · Users & Roles"]
        AuthCtx["AuthContext<br/>Firebase Google Sign-In & Role Resolver"]
        Store["useTicketingStore<br/>Live Firestore Sync / Demo Preview Fallback"]
        ApiClient["API Client (src/lib/api.ts)"]
    end

    subgraph BFF["Node.js / Express Server (server.ts :3000)"]
        Triage["POST /api/ai/triage<br/>Rate Limited (30/min)"]
        Draft["POST /api/ai/draft-reply<br/>Rate Limited (25/min)"]
        Upload["POST /api/attachments<br/>RS256 Firebase JWT + Magic Byte Check"]
        ServeFile["GET /api/attachments/:file<br/>Path-Safe Static Retrieval"]
        Static["Vite Middleware (Dev) / dist/ Static SPA (Prod)"]
    end

    subgraph GoogleCloud["Google Cloud & Firebase Services"]
        FBAuth["Firebase Authentication<br/>(Google OAuth Provider)"]
        Certs["Google Public X.509 Certs<br/>(RS256 Verification)"]
        Firestore[("Cloud Firestore<br/>Enforced by firestore.rules")]
        Gemini["Google Gemini API<br/>(@google/genai · Structured JSON)"]
    end

    UI --> AuthCtx
    UI --> Store
    UI --> ApiClient

    AuthCtx <-->|OAuth Popup & ID Token| FBAuth
    Store <-->|Real-time onSnapshot + Batch Writes| Firestore
    ApiClient -->|JSON Requests| Triage
    ApiClient -->|JSON Requests| Draft
    ApiClient -->|Bearer Firebase ID Token + Base64| Upload
    UI -->|Inline Preview / Download| ServeFile

    Triage -->|GEMINI_API_KEY| Gemini
    Draft -->|GEMINI_API_KEY| Gemini
    Upload -->|Verify Token Signature| Certs
```

---

## 2. Frontend Architecture

### 2.1 Application Layering (`src/`)

| Layer | Files | Responsibility |
| --- | --- | --- |
| **Shell & Navigation** | `src/App.tsx` | Responsive sidebar + sticky top bar, role-gated navigation (`Admin`, `Client`, `Auditor`), queue filter state, toast notifications, and modal/drawer orchestration. |
| **State & Contexts** | `src/context/AuthContext.tsx`, `src/context/ThemeContext.tsx` | Authentication lifecycle, live RBAC role resolution (`/roles/{uid}` → `/admins/{uid}` → bootstrapped email), demo role switching, and light/dark theme toggle synced to `<html class="dark">`. |
| **Data Store Hook** | `src/hooks/useTicketingStore.ts` | Single source of truth for tickets, per-ticket comment listeners, managed user roster, dynamic assignable admins list, and optimistic demo mode vs. transactional live Firestore writes. |
| **Domain Contracts** | `src/types.ts` | TypeScript unions, `FY_2026_2027_QUARTERS` calendar constants, `deriveFiscalQuarterFromDate()`, and `BLUEPRINT_LIMITS` synchronized verbatim with `firebase-blueprint.json`. |
| **API Layer** | `src/lib/api.ts`, `src/lib/firebase.ts` | Typed wrappers for `/api/ai/triage`, `/api/ai/draft-reply`, `/api/attachments`, Firebase SDK initialization, and structured Firestore error diagnostics. |
| **Feature Views** | `src/components/*` | Modular presentation & workflow views (`DashboardView`, `AgentKanbanBoard`, `AgentListView`, `AssignTicketModal`, `QuarterlyReportView`, `AnalyticsView`, `TeamRolesView`, `TicketDetailDrawer`, `NewTicketForm`, `UserTicketsView`). |

### 2.2 Dual-Mode Store Pattern (`useTicketingStore`)
To ensure instant usability before sign-in and full persistence after sign-in:
- **Demo Preview Mode (`!firebaseUser`)**: Loads 10 realistic seed tickets distributed across FY 2026–2027 Q1–Q4 plus 6 default managed users (3 Admins, 1 Auditor, 2 Clients) into React state. Users can switch freely between `Admin`, `Client`, and `Auditor` roles from the sidebar to evaluate all permissions.
- **Live Cloud Firestore Mode (`Boolean(firebaseUser)`)**:
  - Subscribes to `tickets` scoped by role (`Admin`/`Auditor` query all tickets; `Client` queries strictly `where('requesterId', '==', uid)` so Firestore rules validate query bounds).
  - Subscribes to `/roles` and `/directory` for `Admin` and `Auditor`.
  - Lazily attaches a scoped listener to `tickets/{ticketId}/comments` only when a ticket drawer is open (`Clients` explicitly filter `where('ticketRequesterId', '==', uid)` and `where('isInternal', '==', false)`).
  - Automatically seeds the initial 10 FY 2026–2027 tickets and default `/roles` entries on the first sign-in of an Admin into an empty Firestore database.

### 2.3 Design System & Brand Tokens
- **Primary Brand Accent:** `#E36821` (`--brand-primary`, burnt orange — primary CTAs, active navigation, chart active series, focus rings)
- **Secondary Brand Accent:** `#F68D1F` (`--brand-secondary`, warm orange — resolved chart series, gradients, dark-mode readable links)
- **Primary Surface:** `#FFFFFF` (`--brand-surface` — crisp white cards, sidebar, top bar, modals; `slate-900`/`slate-950` in dark mode)
- **Workspace Canvas:** `#FAF8F6` (light) / `slate-950` (dark)
- **Typography:** `Plus Jakarta Sans` (display & UI body) + `JetBrains Mono` with `tabular-nums` for ticket keys, metrics, timestamps, and quarterly financial-year tables.

---

## 3. Backend / BFF Architecture (`server.ts`)

`server.ts` runs a single Express HTTP server on `PORT` (default `3000`):
- **Development (`NODE_ENV !== 'production'`)**: Mounts `vite.createServer({ server: { middlewareMode: true } })` so both API routes and HMR-free Vite asset serving share port `3000`.
- **Production (`NODE_ENV === 'production'`)**: Serves the pre-built static SPA from `dist/` with SPA fallback (`* -> dist/index.html`).

### 3.1 API Endpoints

| Method & Route | Auth | Rate Limit | Function |
| --- | --- | --- | --- |
| `GET /api/health` | Public | None | Container liveness & readiness probe (`{"status":"ok"}`). |
| `POST /api/ai/triage` | Public/Session | 30 req / min / IP | Calls Gemini (`gemini-4-hydrogen`) with strict JSON `responseSchema` to classify ticket `category`, `priority`, and one-sentence `reasoning`. |
| `POST /api/ai/draft-reply` | Public/Session | 25 req / min / IP | Summarizes up to 25 recent comments (including internal notes without leaking internal text) and drafts a tone-calibrated (`empathetic`, `concise`, `technical`) public reply. |
| `POST /api/attachments` | **Firebase ID Token (RS256)** | 15 req / min / IP | Verifies Bearer JWT signature & `email_verified`, enforces 5 MB size cap, validates file **magic bytes** (`PNG`, `JPEG`, `GIF`, `WebP`, `PDF`, `TXT`), writes UUID-named file into `uploads/`. |
| `GET /api/attachments/:fileName` | Path-validated | None | Strict UUID regex validation (`^[a-f0-9-]{36}\.(ext)$`), `path.resolve` containment check against traversal, `X-Content-Type-Options: nosniff`, safe inline image vs. forced download for non-images. |

### 3.2 Zero-Secret Firebase JWT Verification
To avoid storing long-lived Firebase Admin SDK service-account JSON keys on the server, `server.ts` verifies incoming `Authorization: Bearer <idToken>` headers directly using Node's native `node:crypto`:
1. Fetches and caches Google's official X.509 public signing certificates (`securetoken@system.gserviceaccount.com`) honoring `Cache-Control: max-age`.
2. Verifies `alg === 'RS256'` and validates the RSA-SHA256 signature against the matching `kid`.
3. Asserts `aud === projectId`, `iss === https://securetoken.google.com/<projectId>`, `exp > now`, `iat <= now + 300`, and `email_verified === true`.

---

## 4. Database Schema & Fiscal Calendar (`firebase-blueprint.json`)

### 4.1 Firestore Collections

```text
/tickets/{ticketId}
  ├── ticketKey            ("DSK-1042")
  ├── title, description
  ├── category             ("Billing" | "Technical Issue" | "Account Access" | "General")
  ├── priority             ("Low" | "Medium" | "High" | "Urgent")
  ├── status               ("Open" | "In Progress" | "Waiting on Customer" | "Resolved")
  ├── requesterId, requesterName
  ├── assigneeId, assigneeName
  ├── attachmentName, attachmentUrl, attachmentMimeType, attachmentSize
  ├── aiSuggestedCategory, aiSuggestedPriority
  ├── commentCount, resolutionMinutes
  ├── fiscalQuarter        ("Q1" | "Q2" | "Q3" | "Q4")
  ├── fiscalYear           ("2026-2027" | "2027-2028" | "2028-2029" | "2029-2030" | "2030-2031")
  ├── createdAt, updatedAt
  └── /comments/{commentId}
        ├── ticketId, ticketRequesterId
        ├── authorId, authorName, authorRole
        ├── body
        ├── isInternal     (boolean — true = Admin & Auditor only, hidden from Clients)
        └── createdAt

/roles/{memberId}          # Primary RBAC directory (admin | client | auditor)
  ├── uid, displayName, title, department, avatarUrl
  ├── role                 ("admin" | "client" | "auditor")
  ├── grantedBy, createdAt, updatedAt

/admins/{adminId}          # Synced Admin registry (kept in lockstep for compatibility)

/directory/{userId}        # Non-PII authenticated user profiles (zero email/phone)

/users/{userId}/private/info  # Strictly isolated PII (email) — readable only by owner or Admin
```

### 4.2 PII Isolation Architecture
User email addresses are **never** stored on `/directory`, `/roles`, `/tickets`, or `/comments`. Emails are written strictly to `/users/{uid}/private/info`, preventing horizontal enumeration of personal contact information by Clients or Auditors.

### 4.3 Multi-Year Fiscal Calendar — FY 2026–2027 through FY 2030–2031 (Starting July)
All reporting aggregations (`DashboardView` and `QuarterlyReportView`) support **5 consecutive fiscal years** (`FY26–27`, `FY27–28`, `FY28–29`, `FY29–30`, `FY30–31`) on the July 1 – June 30 fiscal calendar:

| Fiscal Year | Short Label | Q1 (Jul–Sep) | Q2 (Oct–Dec) | Q3 (Jan–Mar) | Q4 (Apr–Jun) |
| --- | --- | --- | --- | --- | --- |
| **FY 2026–2027** | `FY26–27` | Jul–Sep 2026 | Oct–Dec 2026 | Jan–Mar 2027 | Apr–Jun 2027 |
| **FY 2027–2028** | `FY27–28` | Jul–Sep 2027 | Oct–Dec 2027 | Jan–Mar 2028 | Apr–Jun 2028 |
| **FY 2028–2029** | `FY28–29` | Jul–Sep 2028 | Oct–Dec 2028 | Jan–Mar 2029 | Apr–Jun 2029 |
| **FY 2029–2030** | `FY29–30` | Jul–Sep 2029 | Oct–Dec 2029 | Jan–Mar 2030 | Apr–Jun 2030 |
| **FY 2030–2031** | `FY30–31` | Jul–Sep 2030 | Oct–Dec 2030 | Jan–Mar 2031 | Apr–Jun 2031 |

*(See [SDLC.md](./SDLC.md) Section 8.3 for the annual fiscal year rollover procedure.)*

---

## 5. Security & RBAC Permission Matrix (`firestore.rules`)

All rules default to deny (`match /{document=**} { allow read, write: if false; }`) and require verified email authentication (`isAuthenticated()`).

| Resource / Action | Admin | Client | Auditor |
| --- | :---: | :---: | :---: |
| **Read all tickets** | Yes | Own tickets only (`requesterId == uid`) | Yes (Read-only) |
| **Create new ticket** | Yes | Yes (`status == 'Open'`, `assigneeId == ''`) | **No** |
| **Assign / Reassign / Update status, priority, quarter** | Yes | **No** (only `commentCount` + reopen from `Waiting on Customer`) | **No** |
| **Read public replies** | Yes | Own tickets only (`isInternal == false`) | Yes (Read-only) |
| **Read internal private notes** | Yes | **No** (blocked in rules & query) | Yes (Read-only) |
| **Post public reply** | Yes | Own tickets only (`isInternal == false`) | **No** |
| **Post internal note** | Yes | **No** | **No** |
| **Read `/roles` & `/directory`** | Yes | Own `/roles/{uid}` & `/directory/{uid}` only | Yes (Read-only) |
| **Add user / Change roles / Remove user** | Yes | **No** | **No** |
| **Read `/users/{uid}/private/info` (Email PII)** | Yes | Own doc only | **No** |
| **Multi-Year Quarterly Reports (FY26–31) & CSV Export** | Yes | **No** | Yes |

### Automated Rule Auditing
`firestore.rules` is statically audited with `@firebase/eslint-plugin-security-rules`:
```bash
npx eslint firestore.rules
```

---

## 6. Key Data Flow Sequences

### 6.1 Ticket Creation with AI Triage
1. Client or Admin enters Title + Description in `NewTicketForm`.
2. Clicking **Auto-Classify with AI** sends `{ title, description }` to `POST /api/ai/triage`.
3. `server.ts` invokes Gemini with a strict JSON schema and returns `{ category, priority, reasoning }`, auto-populating form selectors.
4. Optional screenshot/file upload obtains a fresh Firebase ID token (`auth.currentUser.getIdToken()`) and posts Base64 content to `POST /api/attachments`, receiving a verified `/api/attachments/<uuid>.<ext>` URL.
5. Submitting the form writes the validated document (including selected `fiscalQuarter` and `fiscalYear` across `2026-2027` through `2030-2031`) to `/tickets/{id}` via `useTicketingStore.createTicket()`.

### 6.2 Fast Ticket Assignment
1. Admin clicks **Assign** or **Reassign** from the Dashboard priority table, Kanban card, List row, or Ticket Detail Drawer.
2. `AssignTicketModal` displays all users in `managedUsers` whose `role === 'admin'`, computing live active ticket counts per Admin.
3. Selecting an Admin (or Unassign) calls `updateTicketFields(ticket, { assigneeId, assigneeName })`, updating Firestore (`updatedAt: serverTimestamp()`) and reflecting instantly across all open clients via `onSnapshot`.

### 6.3 Admin User & Role Provisioning
1. Admin opens **Users & Roles** (`TeamRolesView`) and submits the **Add User & Assign Role** form (`displayName`, `title`, `department`, `role: admin | client | auditor`).
2. `useTicketingStore.addManagedUser()` executes an atomic Firestore `writeBatch`:
   - Writes `/roles/{uid}` with `role` and `grantedBy: currentAdminUid`.
   - If `role === 'admin'`, also writes `/admins/{uid}` (and deletes `/admins/{uid}` if demoted later via `updateUserRole`).
3. Because `agents` is derived reactively from `managedUsers.filter(u => u.role === 'admin')`, any newly added or promoted Admin immediately appears in the **Assign Ticket** modal and Queue Assignee filter.

---

## 7. Production Scaling & Hardening Recommendations

When scaling Deskline beyond a single Cloud Run instance:
1. **Object Storage for Attachments:** Replace local `uploads/` writes in `server.ts` with **Google Cloud Storage** or **Firebase Storage** using signed upload/download URLs so attachments persist across container restarts and horizontal replicas.
2. **Distributed Rate Limiting:** Replace the in-memory `rateBuckets` `Map` in `server.ts` with a Redis / Upstash / Cloud Memorystore store (or Cloud Armor rate-limiting rules) for consistent limits across multiple instances.
3. **Firestore Composite Indexes:** If you add server-side `orderBy('updatedAt', 'desc')` combined with `where('requesterId', '==', uid)` or `where('fiscalQuarter', '==', q)`, create the corresponding composite indexes in Firebase Console (`firestore.indexes.json`).
4. **Custom Claims / Invite Emails:** For large enterprise onboarding, pair `/roles/{uid}` with an email-invite workflow or Firebase Auth Cloud Functions trigger that maps an invited user's email to their `uid` on first sign-in.
