# Deskline — Customer Support & IT Ticketing Platform

Deskline is a full-stack customer support and IT ticketing web application built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Express**, **Firebase (Auth & Firestore)**, and **Google Gemini AI**.

It features 5-role access control (**Administrator**, **Ticket Assigner**, **Officer**, **Client**, **Auditor**), an executive **Operations Dashboard**, Kanban & List queues with rapid ticket assignment, AI auto-triage & thread reply drafting, and **5-Year Quarterly Reports covering FY 2026–2027 through FY 2030–2031 (Q1–Q4 starting July 1)**.

> Documentation: **[ADMIN_GUIDE.md](./ADMIN_GUIDE.md)** (Administrator & Operations Guide) · **[USER_GUIDE.md](./USER_GUIDE.md)** (End User Guide) · **[ARCHITECTURE.md](./ARCHITECTURE.md)** (System Architecture) · **[SDLC.md](./SDLC.md)** (7-Phase SDLC)

---

## Core Features

| Capability | Description |
| --- | --- |
| **Role-Aware Dashboard** | Executive KPI strip, interactive 5-year (`FY26–27` through `FY30–31`) Q1–Q4 volume chart, Officer/Admin workload capacity bars, priority fast-assignment queue, and a focused Client dashboard. |
| **Role-Based Access Control (RBAC) & Separate Login Portals** | Five roles enforced in UI & Firestore Security Rules, each logging in separately (`?portal=admin`, `?portal=assigner`, `?portal=officer`, `?portal=client`, `?portal=auditor`) with isolated pages: **Administrator** (*Bereketab Birhanu*), **Ticket Assigner** (*Mulualem*), **Officer** (*Officer*), **Client**, and **Auditor**. |
| **Enterprise Authentication (Active Directory + Google)** | Supports **Microsoft Active Directory (Entra ID / Azure AD)** via OAuth 2.0 + OIDC (PKCE) with server-side group/App Role/UPN mapping, **Firebase Google Sign-In**, and per-role Workspace Accounts. |
| **Ticket Queue (Kanban & List)** | Drag-and-drop Kanban board and sortable List table with live filters for Search, Status, Priority, Category, Fiscal Year (`FY26–27` – `FY30–31`), Quarter, and Assigned Officer/Admin. |
| **Fast Ticket Assignment** | Dedicated **Assign Ticket Modal** accessible from the Dashboard, Kanban cards, List rows, and Ticket Detail Drawer with live active workload counts per Officer and Administrator. |
| **User & Role Management** | Administrators can add new users, assign or change roles (`admin`, `assigner`, `officer`, `client`, `auditor`), and remove user entries. Newly added Officers and Administrators immediately become assignable task performers. |
| **Multi-FY Quarterly Reports** | Supports **5 fiscal years** (**FY 2026–2027**, **FY 2027–2028**, **FY 2028–2029**, **FY 2029–2030**, **FY 2030–2031**) starting July 1 (`Q1: Jul–Sep`, `Q2: Oct–Dec`, `Q3: Jan–Mar`, `Q4: Apr–Jun`) with interactive fiscal year & quarter switchers, comparison charts, audit register, UTF-8 BOM CSV export, and print support. |
| **AI Automation (Server-Side)** | Automatic category & priority classification (`/api/ai/triage`) and Admin-only thread summarization + empathetic/concise/technical public reply drafting (`/api/ai/draft-reply`). |
| **Brand Palette & Dual Theme** | Branded with `#E36821` (primary burnt orange), `#F68D1F` (secondary warm orange), and `#FFFFFF` surfaces with full Light & Dark mode support. |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend (BFF):** Express 4, `tsx`, `@google/genai` SDK, Native OAuth 2.0 / OIDC PKCE Active Directory handler
- **Database & Auth:** Microsoft Active Directory (Entra ID / Azure AD), Firebase Authentication (Google Sign-In) & Cloud Firestore
- **Security & Testing:** Firestore Security Rules (`firestore.rules`) + `@firebase/eslint-plugin-security-rules`

---

## Prerequisites

Before running Deskline locally or publishing to production, ensure you have:

1. **Node.js `20.19+` or `22.x`** (`node -v`) and **npm `10+`** (or **Bun**).
2. **Git** (`git --version`) and a **GitHub account**.
3. A **Google Cloud / Firebase Project** with:
   - **Firebase Authentication** enabled (Google sign-in provider active).
   - **Cloud Firestore** database provisioned.
4. A **Gemini API Key** from Google AI Studio (used strictly server-side in `server.ts`).
5. *(Optional for CLI deploys)* **Firebase CLI** (`npm install -g firebase-tools`) and **Google Cloud CLI (`gcloud`)**.

---

## Step 1: Local Installation & Setup

### 1.1 Clone the Repository

```bash
git clone https://github.com/<your-username>/<your-repo-name>.git
cd <your-repo-name>
```

### 1.2 Install Dependencies

```bash
npm install
```

### 1.3 Configure Environment Variables

Copy `.env.example` to `.env` and set your secrets:

```bash
cp .env.example .env
```

Edit `.env`:

```env
# Required for server-side AI Triage and AI Draft Reply routes
GEMINI_API_KEY="your_real_gemini_api_key"

# Public URL where the app is served (used for Active Directory OAuth callback & links)
APP_URL="http://localhost:3000"

# Microsoft Active Directory (Entra ID / Azure AD) OAuth 2.0 / OIDC
AD_TENANT_ID="your-entra-tenant-id"
AD_CLIENT_ID="your-entra-app-client-id"
AD_CLIENT_SECRET="your-entra-client-secret"

# Optional: Map AD Security Groups or UPNs/Emails to Deskline roles (comma-separated)
AD_ROLE_ADMIN_GROUPS=""
AD_ROLE_ASSIGNER_GROUPS=""
AD_ROLE_OFFICER_GROUPS=""
AD_ROLE_AUDITOR_GROUPS=""
AD_ROLE_ADMIN_USERS=""
AD_ROLE_ASSIGNER_USERS=""
AD_ROLE_OFFICER_USERS=""
AD_ROLE_AUDITOR_USERS=""

# Optional: Port override (defaults to 3000)
PORT=3000
```

> **Security Note:** Never commit `.env` to GitHub. `.gitignore` already excludes `.env` and `.env.*` while keeping `.env.example`. Register `<APP_URL>/auth/ad/callback` as a Web Redirect URI in your Microsoft Entra ID app registration.

### 1.4 Configure Firebase Client Settings

Verify `/firebase-applet-config.json` contains your Firebase Web App config and Firestore Database ID:

```json
{
  "apiKey": "<firebase-web-api-key>",
  "authDomain": "<project-id>.firebaseapp.com",
  "projectId": "<project-id>",
  "storageBucket": "<project-id>.firebasestorage.app",
  "messagingSenderId": "<sender-id>",
  "appId": "<app-id>",
  "firestoreDatabaseId": "<your-firestore-database-id>"
}
```

If you are connecting your **own** Firebase project:
1. Replace `firebase-applet-config.json` with your project's Web App credentials.
2. Update the bootstrapped primary admin email in:
   - `firestore.rules` (inside the `isBootstrappedAdmin()` helper)
   - `src/lib/firebase.ts` (`BOOTSTRAPPED_ADMIN_EMAIL`)
3. In Firebase Console → **Authentication** → **Settings** → **Authorized domains**, add `localhost` and your production domain.

### 1.5 Lint & Deploy Firestore Security Rules

Validate `firestore.rules` locally before deploying:

```bash
npx eslint firestore.rules
```

Deploy rules to your Firebase project:

```bash
firebase login
firebase use <your-firebase-project-id>
firebase deploy --only firestore:rules
```

*(If your project uses a named Firestore database instead of `(default)`, configure `firebase.json` with `"firestore": [{ "database": "<your-database-id>", "rules": "firestore.rules" }]` before running `firebase deploy --only firestore:rules`.)*

### 1.6 Start the Development Server

```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

- Select a dedicated role portal (`?portal=admin`, `?portal=assigner`, `?portal=officer`, `?portal=client`, or `?portal=auditor`) and sign in with **Active Directory (Entra ID)**, **Google**, or a **Workspace Role Account**.
- Each role only accesses its authorized pages; click **Sign out** in the sidebar to switch roles.

---

## Step 2: Save & Push to GitHub

### Option A — Directly from Google AI Studio (Fastest)
1. Click the **Save to GitHub** (GitHub icon) button in the AI Studio toolbar.
2. Authorize your GitHub account, choose a repository name (public or private), and click **Create & Push**.
3. All application source files, `README.md`, `ARCHITECTURE.md`, `Dockerfile`, `firestore.rules`, and `firebase-blueprint.json` will be pushed automatically (with `.env` and `uploads/` safely excluded via `.gitignore`).

### Option B — Push Manually via Git CLI (After Downloading/Exporting)

1. Create a new empty repository on GitHub (`https://github.com/new`) **without** initializing a README or `.gitignore`.
2. In your local project root, run:

```bash
git init
git branch -M main
git add .
git status   # Confirm .env and node_modules/ are NOT listed
git commit -m "Initial commit: Deskline IT & Support Ticketing Platform"
git remote add origin https://github.com/<your-username>/<your-repo-name>.git
git push -u origin main
```

---

## Step 3: Publish & Deploy to Production

Deskline runs as a unified full-stack Node.js server (`server.ts`) that serves both the Express `/api/*` backend and the compiled Vite SPA (`dist/`).

### Option 1 — Publish to Google Cloud Run (Recommended)

This repository includes a production multi-stage **`Dockerfile`**.

1. Authenticate and select your Google Cloud project:

```bash
gcloud auth login
gcloud config set project <your-gcp-project-id>
```

2. Build and deploy in one command:

```bash
gcloud run deploy deskline-app \
  --source . \
  --region us-west2 \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars "NODE_ENV=production,APP_URL=https://<your-cloud-run-url>" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

*(Alternatively, for quick testing without Secret Manager, pass `--set-env-vars "NODE_ENV=production,GEMINI_API_KEY=<your-key>"`, though Secret Manager is strongly recommended for production.)*

3. **Add your Cloud Run domain to Firebase Auth:**
   - Open Firebase Console → **Authentication** → **Settings** → **Authorized domains**.
   - Click **Add domain** and paste your deployed Cloud Run hostname (e.g., `deskline-app-xxxx.a.run.app`).
   - Without this step, Google Sign-In popups will be blocked by Firebase Auth.

### Option 2 — Deploy to Render, Railway, or Fly.io

1. Connect your GitHub repository to your hosting provider.
2. Select **Dockerfile** (or Node.js build):
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `NODE_ENV=production npx tsx server.ts`
   - **Port:** `3000`
3. Configure Environment Variables in the provider dashboard:
   - `NODE_ENV=production`
   - `GEMINI_API_KEY=<your-gemini-api-key>`
   - `APP_URL=https://<your-production-domain>`
4. Add `<your-production-domain>` to Firebase Authentication **Authorized domains**.

### Option 3 — Local Production Preview

Test the exact production build locally before publishing:

```bash
npm run build
NODE_ENV=production npx tsx server.ts
```

Verify health endpoint:

```bash
curl http://localhost:3000/api/health
# {"status":"ok"}
```

---

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Runs Express + Vite dev middleware on `http://localhost:3000` via `tsx server.ts` |
| `npm run build` | Builds the React SPA into `dist/` and copies `src/assets/` |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`) |
| `npx eslint firestore.rules` | Audits Firestore Security Rules with `@firebase/eslint-plugin-security-rules` |
| `npm run clean` | Removes `dist/` build artifacts |

---

## Project Structure

```text
.
├── ADMIN_GUIDE.md                # Administrator, Ticket Assigner, Officer & Auditor manual
├── USER_GUIDE.md                 # End User (Client Portal) step-by-step manual
├── ARCHITECTURE.md               # Detailed system, security, and data-flow architecture
├── SDLC.md                       # 7-phase Software Development Life Cycle document
├── Dockerfile                    # Production multi-stage container build (Cloud Run ready)
├── README.md                     # Setup, GitHub, and deployment guide
├── .env.example                  # Environment variable template
├── firebase-applet-config.json   # Firebase client SDK & Firestore DB configuration
├── firebase-blueprint.json       # Canonical Firestore entity & collection schema
├── firestore.rules               # Deployed RBAC & schema-validation security rules
├── server.ts                     # Express BFF (AI endpoints, attachment uploads, SPA host)
├── uploads/                      # Runtime attachment storage (ignored in Git)
└── src/
    ├── App.tsx                   # Root workspace shell, sidebar navigation, modals & drawer
    ├── types.ts                  # Shared domain types, 5-year FY26-31 calendar & validation limits
    ├── context/
    │   ├── AuthContext.tsx       # Firebase Auth + 5-role RBAC resolution & Demo role switcher
    │   └── ThemeContext.tsx      # Light/Dark mode controller synced to <html class="dark">
    ├── hooks/
    │   └── useTicketingStore.ts  # Dual-mode state engine (Live Firestore + Demo preview)
    ├── lib/
    │   ├── firebase.ts           # Firebase App, Auth, Firestore initialization & error logger
    │   └── api.ts                # Typed client calls to /api/ai/* and /api/attachments
    ├── data/
    │   └── seedTickets.ts        # Multi-year (FY26-27 to FY30-31) seed tickets & default role roster
    └── components/
        ├── DashboardView.tsx         # Executive Operations & Client Dashboard
        ├── AgentKanbanBoard.tsx      # Drag-and-drop Kanban queue with quick assign
        ├── AgentListView.tsx         # Sortable high-density ticket table
        ├── AssignTicketModal.tsx     # Searchable ticket assignment modal with workloads
        ├── QuarterlyReportView.tsx   # Multi-FY (FY26-31) Q1-Q4 reports, charts, CSV & print
        ├── AnalyticsOverview.tsx     # Queue KPI strip
        ├── AnalyticsView.tsx         # Detailed resolution, agent, and category analytics
        ├── TeamRolesView.tsx         # User provisioning & Admin/Client/Auditor role manager
        ├── TicketDetailDrawer.tsx    # Slide-over thread, internal notes & AI Draft Reply
        ├── NewTicketForm.tsx         # Client/Admin ticket form with AI Triage & file upload
        ├── UserTicketsView.tsx       # Client "My Tickets" list
        ├── Badges.tsx                # Status, priority, role badges, avatars & formatters
        └── ErrorBoundary.tsx         # React runtime error boundary
```

---

## Troubleshooting

- **Google Sign-In popup closes immediately or shows `auth/unauthorized-domain`:** Add your deployment hostname to Firebase Console → Authentication → Settings → Authorized domains.
- **AI Triage or AI Draft Reply returns `503`:** Confirm `GEMINI_API_KEY` is set in `.env` (local) or in your Cloud Run / host secrets.
- **Firestore `permission-denied` error:** Ensure `firestore.rules` has been deployed to the exact `firestoreDatabaseId` listed in `firebase-applet-config.json`, and verify your account has an `admin` or `auditor` entry in `/roles/{uid}` (or matches `BOOTSTRAPPED_ADMIN_EMAIL`).
- **Uploaded attachments disappear after container restart on Cloud Run:** Cloud Run containers have an ephemeral local filesystem. For multi-instance production persistence, see the **Production Scaling** section in [ARCHITECTURE.md](./ARCHITECTURE.md) to switch `/api/attachments` to Google Cloud Storage or Firebase Storage.
