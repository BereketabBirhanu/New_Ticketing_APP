# Deskline — Software Development Life Cycle (SDLC) Document

**Document Version:** 1.0  
**Application:** Deskline — Customer Support & IT Ticketing Platform  
**Fiscal Coverage:** FY 2026–2027 & FY 2027–2028 (July 1 – June 30 Cycle, Q1–Q4)  
**Companion Documents:** [README.md](./README.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) · [security_spec.md](./security_spec.md)

---

## 1. SDLC Methodology Overview

Deskline follows an **Iterative Agile + DevSecOps SDLC** with seven formal lifecycle phases. Every feature increment passes through schema synchronization (`firebase-blueprint.json`), security rule auditing (`firestore.rules`), strict TypeScript compilation (`tsc --noEmit`), and production bundle verification (`vite build`) before release.

```mermaid
flowchart LR
    P1["1. Planning &<br/>Feasibility"] --> P2["2. Requirements &<br/>Analysis"]
    P2 --> P3["3. System & UX<br/>Design"]
    P3 --> P4["4. Implementation &<br/>Code Review"]
    P4 --> P5["5. Testing &<br/>Security Audit"]
    P5 --> P6["6. Deployment &<br/>Release"]
    P6 --> P7["7. Operations &<br/>Maintenance"]
    P7 -.->|Quarterly SLA Feedback| P1
```

---

## 2. Phase 1 — Planning & Feasibility

### 2.1 Business Objectives
- Centralize customer support and internal IT requests into a single auditable platform.
- Reduce first-response and triage latency using server-side Gemini AI auto-classification and reply drafting.
- Enforce strict separation of duties across **Admins**, **Clients**, and read-only **Auditors**.
- Provide standardized 5-year fiscal quarterly reporting (**FY 2026–2027** through **FY 2030–2031**, Q1 starting July 1) with CSV and print exports for leadership and compliance reviews.

### 2.2 Target Stakeholders & Personas

| Role | Primary Goals | Access Scope |
| --- | --- | --- |
| **Support Admin (`admin`)** | Triage, assign/reassign tickets, collaborate via private internal notes, manage users/roles, monitor SLA reports. | Full Read/Write on tickets, comments, roles, and reports. |
| **Client (`client`)** | Submit new requests with screenshots/files, track ticket progress, reply to public threads. | Create tickets; Read/Reply strictly to own tickets (`isInternal == false`). |
| **Compliance Auditor (`auditor`)** | Audit ticket histories, inspect internal notes, review team role assignments, export multi-year (`FY26–27` through `FY30–31`) quarterly reports. | Global Read-Only across tickets, comments, roles, directory, and reports; zero write access. |

### 2.3 Risk Register & Mitigations

| Risk | Likelihood | Impact | Mitigation |
| --- | :---: | :---: | --- |
| Unauthorized privilege escalation or PII leakage | Medium | High | Strict default-deny `firestore.rules`, isolated `/users/{uid}/private/info`, automated ESLint security rules check. |
| AI API key exposure in frontend bundle | Low | Critical | All `@google/genai` SDK calls isolated behind Express BFF (`server.ts`) using server-side `GEMINI_API_KEY`. |
| Malicious file upload (SVG/XSS, spoofed MIME) | Medium | High | RS256 Firebase JWT verification, 5 MB size cap, strict magic-byte validation, UUID filenames, `nosniff` header. |
| Local upload persistence loss on ephemeral containers | Medium | Medium | Documented migration path to Google Cloud Storage / Firebase Storage for multi-replica Cloud Run deployments. |

---

## 3. Phase 2 — Requirements & Analysis

### 3.1 Functional Requirements (FR)

| ID | Requirement | Status |
| --- | --- | --- |
| **FR-01** | **Role-Aware Dashboard:** Display operational KPIs, 5-year Q1–Q4 volume chart (`FY26–27` through `FY30–31`), admin workload bars, priority fast-assignment table, and a tailored Client dashboard. | Implemented |
| **FR-02** | **Ticket Submission & Attachments:** Form with Subject, Category, Priority, Fiscal Year (`2026-2027` through `2030-2031`), Quarter (`Q1–Q4`), Description, and file/screenshot attachment (`<= 5 MB`). | Implemented |
| **FR-03** | **AI Auto-Triage:** Analyze ticket subject/description via `POST /api/ai/triage` to recommend Category, Priority, and concise rationale. | Implemented |
| **FR-04** | **Support Queue (Kanban & List):** Filterable queue by Search, Status, Priority, Category, Fiscal Year, Quarter, and Assignee, with drag-and-drop Kanban transitions. | Implemented |
| **FR-05** | **Fast Ticket Assignment:** Dedicated Assign Ticket modal showing live active ticket counts per Support Admin, accessible from Dashboard, Kanban, List, and Detail Drawer. | Implemented |
| **FR-06** | **Threaded Replies & Internal Notes:** Public client/admin thread plus Admin/Auditor-only internal private notes enforced by Firestore rules. | Implemented |
| **FR-07** | **AI Draft Reply:** Admin-only thread summarization + tone-calibrated (`empathetic`, `concise`, `technical`) public reply generator via `POST /api/ai/draft-reply` that never leaks internal notes. | Implemented |
| **FR-08** | **User & Role Management:** Admin UI to add new users, assign or update roles (`admin`, `client`, `auditor`), and remove user entries, dynamically updating the assignable Admin pool. | Implemented |
| **FR-09** | **Multi-Year Quarterly Reports:** Interactive 5-year (`FY 2026–2027` through `FY 2030–2031`, Q1 starting July 1) report view with Q1–Q4 comparison chart, SLA table, audit register, UTF-8 BOM CSV export, and print view. | Implemented |
| **FR-10** | **Dual Auth & Preview Mode:** Live Google Sign-In via Firebase Auth backed by Cloud Firestore, plus 3-role interactive preview (`Admin`, `Client`, `Auditor`) before sign-in. | Implemented |

### 3.2 Non-Functional Requirements (NFR)
- **Security:** Default-deny Firestore rules; zero hardcoded secrets; IP rate limiting on all `/api/*` routes; RS256 token verification on uploads.
- **Usability & Accessibility:** WCAG AA text contrast across Light & Dark themes; keyboard-navigable controls; tabular numerals (`tabular-nums`) for all metrics and tables; brand identity using `#E36821`, `#F68D1F`, and `#FFFFFF`.
- **Performance:** Sub-200ms UI state transitions; lazy per-ticket comment listeners; Vite production code-splitting.
- **Reliability:** React `ErrorBoundary`, structured Firestore permission diagnostics (`handleFirestoreError`), and `/api/health` readiness probe.

---

## 4. Phase 3 — System & UX Design

- **Architecture Blueprint:** Detailed component boundaries, Express BFF middleware, RS256 JWT verification, and Firestore collections are specified in [ARCHITECTURE.md](./ARCHITECTURE.md).
- **Schema Governance:** `firebase-blueprint.json` is the single canonical schema contract. Every string length, regex pattern, and enum value is mirrored in `src/types.ts` (`BLUEPRINT_LIMITS`) and enforced server-side in `firestore.rules`.
- **Fiscal Year Calendar Standard:** All 5 configured fiscal years (`FY 2026–2027`, `FY 2027–2028`, `FY 2028–2029`, `FY 2029–2030`, `FY 2030–2031`) begin **July 1**:
  - **Q1:** July 1 – September 30
  - **Q2:** October 1 – December 31
  - **Q3:** January 1 – March 31
  - **Q4:** April 1 – June 30
- **UI Design Constitution:** Single-elevation card layout with hairline borders, consistent `#E36821` / `#F68D1F` / `#FFFFFF` hierarchy, semantic status/priority indicators paired with text + icons (never color-only), and full Tailwind v4 `@custom-variant dark` support.

---

## 5. Phase 4 — Implementation & Coding Standards

### 5.1 Branching & Git Workflow (GitHub Flow)
1. `main` is always deployable and protected by build + lint checks.
2. Create short-lived feature branches from `main`:
   - `feat/<short-description>` (e.g., `feat/fy27-28-reports`)
   - `fix/<short-description>` (e.g., `fix/csv-bom-encoding`)
   - `sec/<short-description>` (e.g., `sec/auditor-readonly-rules`)
   - `docs/<short-description>` (e.g., `docs/sdlc-architecture`)
3. Open a Pull Request into `main` using Conventional Commits (`feat:`, `fix:`, `security:`, `docs:`, `chore:`).

### 5.2 Engineering Standards & PR Review Checklist
Before merging any Pull Request, verify:
- [ ] **Type Safety:** Zero TypeScript errors (`npm run lint`).
- [ ] **Build Integrity:** Production bundle compiles cleanly (`npm run build`).
- [ ] **Schema Synchronicity:** Any new Firestore field is updated simultaneously across `firebase-blueprint.json`, `firestore.rules`, `src/types.ts`, and `src/hooks/useTicketingStore.ts`.
- [ ] **Security Rules Lint:** `npx eslint firestore.rules` exits with `0` errors and `0` warnings.
- [ ] **Secret Hygiene:** No API keys, `.env` files, or credentials in staged diffs.
- [ ] **Theme Parity:** Every modified UI surface renders cleanly in both Light and Dark modes.

---

## 6. Phase 5 — Verification, Testing & Security Auditing

### 6.1 Automated Verification Gate

| Check | Command | Purpose |
| --- | --- | --- |
| **TypeScript Static Check** | `npm run lint` | Catches missing imports, type mismatches, and invalid props. |
| **Production Bundle Build** | `npm run build` | Verifies Vite bundling, Tailwind CSS compilation, and asset copying. |
| **Firestore Security Rules Audit** | `npx eslint firestore.rules` | Static analysis via `@firebase/eslint-plugin-security-rules` for privilege escalation, missing field constraints, and PII leaks. |
| **API Health Smoke Test** | `curl http://localhost:3000/api/health` | Confirms Express server boot and routing readiness. |

### 6.2 User Acceptance Testing (UAT) Matrix

| Scenario | Role | Expected Outcome |
| --- | --- | --- |
| Dashboard FY Switch | Admin / Auditor | Toggling across `FY26–27` – `FY30–31` updates Q1–Q4 chart counts and drills into the selected FY + quarter in Quarterly Reports. |
| Ticket Assignment | Admin | Clicking **Assign** / **Reassign** from Dashboard, Kanban, List, or Drawer updates assignee across all views immediately. |
| Add User & Assign Role | Admin | Adding a new `admin` user in **Users & Roles** immediately makes them selectable in the Assign Ticket modal. |
| Auditor Write Restriction | Auditor | Queue is read-only (no drag-drop or Assign buttons), ticket drawer hides reply/edit controls, and Firestore rejects any direct write attempt. |
| Client Isolation | Client | Client only sees own tickets, cannot view internal notes (`isInternal == true`), and cannot edit status/priority/assignee directly. |
| AI Triage & Draft Reply | Client / Admin | Entering ticket details classifies category/priority; clicking **AI Draft Reply** summarizes thread without leaking internal notes. |
| CSV Export | Admin / Auditor | Exported CSV for any fiscal year (`FY26–27` – `FY30–31`) opens cleanly in Excel with UTF-8 BOM and accurate quarter totals. |

### 6.3 Security & Red-Team Verification
All Firestore security test cases and threat scenarios (self-role escalation, cross-user ticket read, internal note enumeration, forged `ticketRequesterId`, PII enumeration) are tracked in [security_spec.md](./security_spec.md) and [firestore.rules.test.ts](./firestore.rules.test.ts).

---

## 7. Phase 6 — Deployment & Release Management

### 7.1 Environment Promotion Pipeline
1. **Local Development (`http://localhost:3000`):** `npm run dev` with `.env` and preview/dev Firestore database.
2. **Staging / AI Studio Preview:** Verified via `npm run build`, `npm run lint`, and `firestore.rules` deployment.
3. **Production (Google Cloud Run / Container Host):** Multi-stage `Dockerfile` build with `NODE_ENV=production` and Secret Manager (`GEMINI_API_KEY`).

### 7.2 Release Checklist
1. Confirm all tests and security rule lint checks pass on `main`.
2. Deploy Firestore rules **before** rolling out frontend code that writes new fields:
   ```bash
   npx eslint firestore.rules
   firebase deploy --only firestore:rules
   ```
3. Build and publish the application container (e.g., `gcloud run deploy deskline-app --source .`).
4. Verify `/api/health` returns `{"status":"ok"}`.
5. Confirm production hostname is listed in Firebase Auth → **Authorized domains**.
6. Tag the release in GitHub (`git tag -a v1.1.0 -m "Release v1.1.0: Dashboard, FY27-28, SDLC" && git push origin --tags`).

### 7.3 Rollback Strategy
- **Application Rollback:** Route 100% of Cloud Run traffic back to the previous healthy revision (`gcloud run services update-traffic deskline-app --to-revisions <prev-rev>=100`).
- **Firestore Rules Rollback:** Re-deploy the previous tagged `firestore.rules` commit or restore the prior ruleset version directly in the Firebase Console → Firestore → Rules → Version History.

---

## 8. Phase 7 — Operations, Maintenance & Continuous Improvement

### 8.1 Monitoring & Health Governance
- **Uptime & Liveness:** Poll `GET /api/health` every 60 seconds via Cloud Monitoring or external uptime monitor.
- **Firestore Quotas:** Monitor daily read/write unit consumption in the Firebase Console to anticipate Spark-to-Blaze scaling needs.
- **API Abuse Protection:** Monitor HTTP `429` responses on `/api/ai/*` and `/api/attachments`; migrate `rateBuckets` to Redis if running multiple Cloud Run instances.

### 8.2 Secret Rotation & Security Maintenance
- Rotate `GEMINI_API_KEY` every 90 days via Google Cloud Secret Manager and update the active Cloud Run revision.
- Review `/roles` assignments quarterly with an **Auditor** to remove departed staff and verify least-privilege access.
- Run `npm audit` monthly and apply non-breaking security patches.

### 8.3 Annual Fiscal Year Rollover Procedure (Adding Future Fiscal Years)
To onboard a new fiscal year (e.g., `FY 2031–2032`) before July 1:
1. Add `'2031-2032'` to `FISCAL_YEARS` and `FISCAL_YEAR_CONFIGS` (`buildFiscalYearMeta(2031)`) in `src/types.ts` and update the upper clamp in `deriveFiscalYearFromDate()`.
2. All UI components (`DashboardView`, `QuarterlyReportView`, `NewTicketForm`, `TicketDetailDrawer`, `Badges`, and Queue filters) automatically inherit the new fiscal year from `FISCAL_YEARS` and `FISCAL_YEAR_CONFIGS`.
3. Confirm `firestore.rules` validates the `fiscalYear` string length (`4–16` chars — already compatible without rule changes).
4. Export and archive the prior fiscal year's Q1–Q4 CSV audit register via **Quarterly Reports** for compliance retention.
