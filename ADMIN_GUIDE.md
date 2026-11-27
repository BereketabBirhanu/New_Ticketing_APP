# Deskline — Administrator & Operations Guide

This guide explains how **Administrators**, **Ticket Assigners**, **Officers**, and **Auditors** operate Deskline day to day, manage users and roles, dispatch and resolve tickets, use AI assistance safely, and generate multi-year quarterly reports.

---

## 1. Roles & Permissions Overview

Deskline enforces role-based access control (RBAC) in both the user interface and Cloud Firestore security rules (`firestore.rules`).

### Default Operations Team
| Name | Role | Primary Responsibility |
| --- | --- | --- |
| **Bereketab Birhanu** | **Administrator (`admin`)** | Full system administration, user/role management, ticket triage, assignment, reporting, and ticket lifecycle control. |
| **Mulualem** | **Ticket Assigner (`assigner`)** | Reviews incoming tickets, validates priority/category/fiscal period, and assigns or reassigns tickets to Officers and Administrators. |
| **Officer** | **Officer (`officer`)** | Performs the assigned support/IT task, updates ticket status through resolution, adds internal work notes, and replies to clients. |
| **Sophia Ramirez** | **Auditor (`auditor`)** | Read-only compliance inspection across all tickets, internal notes, team roles, and multi-year quarterly reports. |

### Complete Role Permission Matrix
| Capability | Administrator | Ticket Assigner | Officer | Client | Auditor |
| --- | :---: | :---: | :---: | :---: | :---: |
| View Operations Dashboard & Full Queue | Yes | Yes | Yes | Own tickets only | Yes (Read-Only) |
| Create New Ticket | Yes | Yes | Yes | Yes | No |
| Assign / Reassign Tickets | **Yes** | **Yes** | No | No | No |
| Edit Priority, Category, Fiscal Year & Quarter | **Yes** | **Yes** | No | No | No |
| Update Ticket Status (Perform Task) | **Yes** | **Yes** | **Yes** | Reopen from Waiting | No |
| Post Public Replies & Internal Private Notes | **Yes** | **Yes** | **Yes** | Public only | No |
| Use **AI Draft Reply** | **Yes** | **Yes** | **Yes** | No | No |
| View Quarterly Reports & Export CSV | **Yes** | **Yes** | **Yes** | No | **Yes** |
| Add Users, Change Roles & Remove Users | **Yes** | View only | View only | No | View only |

---

## 2. Signing In & Role Preview Mode

### Live Workspace (Google Sign-In)
1. Click **Sign in with Google** at the bottom of the left sidebar.
2. Select your authorized Google account.
3. Deskline automatically resolves your role from the Firestore `/roles/{uid}` directory (or bootstrapped Administrator email) and opens your role-specific **Dashboard**.

### Interactive 5-Role Preview Mode
Before signing in, you can explore every workflow using the **Preview Role** switcher in the sidebar:
- **Admin** (*Bereketab Birhanu*)
- **Assigner** (*Mulualem*)
- **Officer** (*Officer*)
- **Client** (*Jordan Mercer*)
- **Auditor** (*Sophia Ramirez*)

> Note: Preview mode uses in-memory sample data. Sign in with Google to save changes persistently to Cloud Firestore.

---

## 3. Operations Dashboard Walkthrough

The **Dashboard** is your default landing screen and adapts its title and actions to your role:

1. **KPI Metric Strip (Top Row):**
   - **Open & Active Tickets:** Click to jump straight to active tickets in the Ticket Queue.
   - **High / Urgent Priority:** Click to filter the queue to High and Urgent items requiring immediate attention.
   - **Resolution Rate:** Percentage of tickets currently resolved.
   - **Avg Resolution Time:** Mean turnaround duration across resolved tickets.
2. **Multi-Year Quarterly Volume Chart (`FY26–27` through `FY30–31`):**
   - Switch between any of the 5 configured fiscal years (`FY26–27`, `FY27–28`, `FY28–29`, `FY29–30`, `FY30–31`).
   - Stacked orange bars show **Active** (`#E36821`) vs. **Resolved** (`#F68D1F`) volume per quarter (`Q1–Q4`, starting July 1).
   - Click any quarter bar to drill directly into that fiscal year and quarter in **Quarterly Reports**.
3. **Workload & Capacity Card:**
   - Displays active and closed ticket counts for every assignable **Officer** and **Administrator**, plus a direct link to **Unassigned active tickets** and **Manage roles**.
4. **Priority Queue & Fast Assignment Table:**
   - Lists the top active tickets sorted by urgency and unassigned status.
   - Administrators and Ticket Assigners can click **Assign** or **Reassign** directly from any row.

---

## 4. Ticket Triage, Assignment & Execution Workflow

### Step 1 — Intake & Triage (Ticket Assigner / Administrator)
1. Open **Ticket Queue** from the sidebar.
2. Switch between **Kanban** (status columns) and **List** (dense sortable table) views.
3. Use the filter toolbar to narrow tickets by:
   - **Search** (Ticket ID, Subject, Requester, Assignee, Quarter, or Fiscal Year)
   - **Status** (`Open`, `In Progress`, `Waiting on Customer`, `Resolved`)
   - **Priority** (`Low`, `Medium`, `High`, `Urgent`)
   - **Category** (`Billing`, `Technical Issue`, `Account Access`, `General`)
   - **Fiscal Year** (`FY26–27` – `FY30–31`) and **Quarter** (`Q1–Q4`)
   - **Assignee** (Unassigned or any Officer/Administrator)

### Step 2 — Fast Ticket Assignment (Mulualem / Bereketab Birhanu)
You can assign or reassign a ticket from four places: **Dashboard**, **Kanban card**, **List row**, or the **Ticket Detail Drawer**.
1. Click **Assign** (or **Reassign**).
2. In the **Assign Ticket** modal, search for an **Officer** or **Administrator**.
   - Each person shows their role badge (`Officer` / `Administrator`), title, and live count of active tickets so you can balance workloads.
3. Select the assignee (or **Unassigned** to return to the triage pool) and click **Save Assignment**.

### Step 3 — Performing the Task (Officer / Administrator)
1. Click any ticket to open the **Ticket Detail Drawer** (or drag cards across Kanban columns).
2. Review the client's description, uploaded screenshot/file attachment, and prior thread messages.
3. Move the **Status** from `Open` → `In Progress` while working, `Waiting on Customer` if you need clarification, and `Resolved` once completed.
   - When marked **Resolved**, Deskline automatically records the resolution duration for SLA reporting.

---

## 5. Client Replies, Internal Notes & AI Draft Reply

Inside the **Ticket Detail Drawer**, Administrators, Ticket Assigners, and Officers have two messaging modes:

- **Public Reply:** Visible to the client and all operations staff. Use this for status updates, troubleshooting steps, and resolution confirmations.
- **Internal Note (Lock icon):** Highlighted in warm amber and strictly hidden from clients (enforced by Firestore security rules). Use internal notes for root-cause diagnostics, handoffs between Mulualem and Officers, and compliance context.

### Using AI Draft Reply
1. Select your desired tone (**Empathetic**, **Concise**, or **Technical**).
2. Click **AI Draft Reply**.
3. Deskline summarizes the ticket thread, extracts key action points, and inserts a draft into the **Public Reply** box.
4. **Always review and edit** the suggested draft before clicking **Send Reply**.
   - *Privacy Safeguard:* The AI prompt explicitly instructs the model not to reveal internal private note contents verbatim in customer-facing replies.

---

## 6. Managing Users & Roles (Administrator Only)

Navigate to **Users & Roles** in the sidebar.

### Adding a New User
1. Click **Add User & Assign Role**.
2. Enter:
   - **Full Name** (required, 2–100 characters)
   - **Assigned Role** (`Administrator`, `Ticket Assigner`, `Officer`, `Client`, or `Auditor`)
   - **Job Title** (optional; sensible defaults apply)
   - **Department / Organization** (optional)
3. Click **Add User**.
   - Users added as **Officer** or **Administrator** immediately appear in the **Assign Ticket** modal and workload charts.

### Updating or Removing a User
- Use the **Assign Role** dropdown on any user's row to promote or change their role immediately (you cannot demote your own currently signed-in account).
- Click the **Trash** icon on non-system user records to remove them from the workspace directory.

---

## 7. Multi-Year Quarterly Reports & CSV Exports

Navigate to **Quarterly Reports** in the sidebar. Deskline follows a **July 1 – June 30** fiscal calendar across **5 fiscal years**:

| Fiscal Year | Short Code | Q1 | Q2 | Q3 | Q4 |
| --- | --- | --- | --- | --- | --- |
| **FY 2026–2027** | `FY26–27` | Jul–Sep 2026 | Oct–Dec 2026 | Jan–Mar 2027 | Apr–Jun 2027 |
| **FY 2027–2028** | `FY27–28` | Jul–Sep 2027 | Oct–Dec 2027 | Jan–Mar 2028 | Apr–Jun 2028 |
| **FY 2028–2029** | `FY28–29` | Jul–Sep 2028 | Oct–Dec 2028 | Jan–Mar 2029 | Apr–Jun 2029 |
| **FY 2029–2030** | `FY29–30` | Jul–Sep 2029 | Oct–Dec 2029 | Jan–Mar 2030 | Apr–Jun 2030 |
| **FY 2030–2031** | `FY30–31` | Jul–Sep 2030 | Oct–Dec 2030 | Jan–Mar 2031 | Apr–Jun 2031 |

### Generating & Exporting Reports
1. Select a **Fiscal Year** from the top switcher bar (`FY26–27` through `FY30–31`).
2. Select **Full FY** or drill into a specific quarter (**Q1**, **Q2**, **Q3**, or **Q4**).
3. Review the KPI summary, Q1–Q4 volume comparison chart, category & priority breakdowns, quarterly SLA summary table, and full ticket audit register.
4. Click **Export CSV** to download an Excel-ready (UTF-8 BOM) CSV file containing both the quarterly SLA summary and the full ticket register, or click **Print** for a formatted print/PDF snapshot.

---

## 8. Governance, Security & Troubleshooting

- **Security Rules Review:** Periodically audit `firestore.rules` (using `npx eslint firestore.rules`) and review the **Users & Roles** roster with an Auditor to revoke access for departed personnel.
- **Attachments:** Supported formats are PNG, JPG, WEBP, GIF, PDF, TXT, and CSV up to **5 MB** per ticket. All uploads require a verified Firebase ID token and server-side magic-byte validation.
- **Permission Denied Errors:** Confirm the user's Google account is signed in with a verified email and has the expected role assigned under `/roles/{uid}`.
- **AI Feature Unavailable:** Verify `GEMINI_API_KEY` is configured on the backend server environment (never exposed to the browser).
- **Adding Future Fiscal Years:** Follow Section 8.3 of [SDLC.md](./SDLC.md) before July 1 of any new fiscal cycle.
