# Deskline — End User (Client) Guide

Welcome to **Deskline**, your self-service portal for submitting customer support and IT requests, tracking real-time ticket progress, sharing screenshots or documents, and communicating directly with our support team.

---

## 1. Getting Started

### Signing In
1. Open the Deskline web portal in your browser (or go directly to `?portal=client`).
2. Select the **Client** login portal tab.
3. Choose one of the available Client sign-in methods:
   - **Sign in with Active Directory as Client:** Sign in using your organization's Microsoft Active Directory (Entra ID) work or school account via popup.
   - **Continue with Google as Client:** Sign in with your verified Google account for live cloud sync.
   - **Client Workspace Account:** Select your listed Client workspace account and click **Sign in to Client Portal**.
4. Once signed in, Deskline opens your **Client Dashboard**, displaying only your own support requests (`Dashboard`, `My Tickets`, and `Submit Ticket`).
5. Click **Sign out** at the bottom of the left sidebar whenever you finish your session.

> **Note:** Each role logs in separately. If your Active Directory or Google account is assigned a staff role (such as Officer, Ticket Assigner, Administrator, or Auditor), Deskline will direct you to sign in on that role's dedicated portal.

### Switching Light & Dark Mode
Click the **Dark Mode / Light Mode** button at the bottom of the sidebar at any time to switch themes for comfortable viewing.

---

## 2. Understanding Your Client Dashboard

Your Dashboard gives you an instant summary of all your requests:

- **Total Requests:** All tickets you have submitted across supported fiscal years (`FY26–27` to `FY30–31`).
- **Active & In Progress:** Tickets currently queued or actively being worked on by an Officer or Administrator.
- **Waiting on You:** Tickets where support asked a follow-up question or requested confirmation—open these and reply so work can continue.
- **Resolved:** Completed requests you can review anytime for reference.
- **Recent Requests:** Click any row to open the full conversation thread, or click **Submit New Ticket** to open a new request.

---

## 3. Submitting a New Support Ticket

Click **New Ticket** in the top-right header (or **Submit Ticket** in the sidebar) to open the request form.

### Step-by-Step Instructions
1. **Subject (Required):** Write a clear, concise summary of your issue (e.g., *"SSO login error after password reset"* or *"Duplicate Q2 invoice charge"*).
2. **Description (Required):** Include helpful details such as:
   - What happened and any exact error messages
   - When the issue started and which systems or accounts are affected
   - Steps you have already tried
3. **Auto-Classify with AI (Optional):**
   - After typing your Subject and Description, click **Auto-Classify with AI**.
   - Deskline automatically recommends the most accurate **Category** and **Priority** with a brief explanation so your ticket routes faster to the right Officer.
   - You can accept or adjust the suggested Category and Priority before submitting.
4. **Category & Priority:**
   - **Categories:** `Billing`, `Technical Issue`, `Account Access`, `General`
   - **Priorities:**
     - `Low` — General question or non-urgent request
     - `Medium` — Standard issue with an available workaround
     - `High` — Important business workflow disrupted
     - `Urgent` — Critical outage, security lockout, or production blocker
5. **Fiscal Year & Quarter:**
   - Select the applicable **Fiscal Year** (`FY 2026–2027` through `FY 2030–2031`) and **Quarter** (`Q1: Jul–Sep`, `Q2: Oct–Dec`, `Q3: Jan–Mar`, `Q4: Apr–Jun`). Defaults automatically to the current period.
6. **Attach a Screenshot or File (Optional):**
   - Drag and drop or click to upload a file (up to **5 MB**).
   - **Allowed formats:** Images (`PNG`, `JPG`, `WEBP`, `GIF`) and documents (`PDF`, `TXT`, `CSV`).
   - *Tip:* Attaching a screenshot of an error message significantly reduces resolution time.
7. Click **Submit Ticket**. You will receive a unique Ticket ID (e.g., `DSK-1061`), and your request is immediately visible to the Ticket Assigner and support team.

---

## 4. Tracking Your Tickets (**My Tickets**)

Click **My Tickets** in the sidebar to view all of your submitted requests in one place.

### Ticket Statuses Explained
| Status | What It Means |
| --- | --- |
| **Open** | Your ticket has been received and is queued for assignment or next action. |
| **In Progress** | An assigned Officer or Administrator is actively investigating and working on your request. |
| **Waiting on Customer** | The support team needs additional details or confirmation from you before proceeding. |
| **Resolved** | Your request has been completed and closed. |

### Filtering Your Tickets
Use the status filter tabs at the top of **My Tickets** (`All`, `Open`, `In Progress`, `Waiting on Customer`, `Resolved`) or the search box to quickly find any past or active request by ID or keyword.

---

## 5. Viewing Details & Replying to Support

1. Click any ticket in your **Dashboard** or **My Tickets** list to open the **Ticket Detail Drawer**.
2. Review the ticket header (Ticket ID, Fiscal Period, Category, Priority, Status), your original description, and any attached file or screenshot (click an image attachment to zoom in, or click **Download**).
3. Scroll down to the **Conversation Thread** to read all updates from the support team.
4. To reply:
   - Type your response in the reply box at the bottom of the drawer.
   - Click **Send Reply**.
   - If the ticket status was **Waiting on Customer**, posting a reply automatically reopens the status to **Open** so the assigned Officer is notified to resume work.

> **Resolved Tickets:** Once a ticket is marked **Resolved**, its conversation thread is locked to preserve an accurate support record. If a new issue arises or you need further assistance, simply click **New Ticket** to open a fresh request and reference the earlier Ticket ID.

---

## 6. Privacy & Best Practices

- **Your Data Is Private:** You can only see your own tickets and public support replies. Other clients cannot view your requests, and your email address is stored securely outside public directories.
- **Avoid Sharing Passwords:** Never paste account passwords, full credit card numbers, or private API keys into ticket descriptions or screenshots.
- **One Issue per Ticket:** Submitting separate tickets for unrelated issues allows our Ticket Assigner to route each task to the right specialist Officer in parallel.

---

## 7. Frequently Asked Questions (FAQ)

**Q: Can I sign in with my company Microsoft Active Directory (Entra ID) account?**  
Yes. On the **Client** login portal (`?portal=client`), click **Sign in with Active Directory as Client** and allow the Microsoft sign-in popup. Once verified, you will land directly on your Client Dashboard.

**Q: Can I upload a screenshot directly from my computer?**  
Yes. When signed in with **Active Directory** or **Google**, you can upload any `PNG`, `JPG`, `WEBP`, `GIF`, `PDF`, `TXT`, or `CSV` file up to 5 MB when submitting a new ticket.

**Q: Why can't I edit my ticket's status or assignee?**  
Ticket assignment and status transitions are managed by our Ticket Assigner, Officers, and Administrators to maintain accurate SLA tracking. If your priority changes or you have extra details, post a reply in the ticket thread.

**Q: How do I know when support needs my input?**  
Check the **Waiting on You** counter on your Client Dashboard or look for the **Waiting on Customer** status badge in **My Tickets**. Replying automatically moves the ticket back to **Open**.
