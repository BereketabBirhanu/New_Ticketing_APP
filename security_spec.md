# Deskline Firestore Security Specification

## 1. Data Invariants

1. **Trusted Role Isolation**: A user can never self-assign admin/agent privileges. Only the bootstrapped verified admin (`metasebya11@gmail.com`) or an existing entry in `/admins/{uid}` grants Support Agent access.
2. **PII Segregation**: User email addresses are strictly isolated inside `/users/{userId}/private/info` and are readable only by the owning user or a verified admin. Ticket documents never store requester email addresses.
3. **Strict Ticket Ownership**: End users can only create tickets where `requesterId == request.auth.uid`, `status == "Open"`, and `assigneeId == ""`, and can only read/list tickets where `resource.data.requesterId == request.auth.uid`.
4. **Internal Note Confidentiality**: Comments with `isInternal == true` can only be created, read, or listed by verified Support Agents (Admins). End users can never query or read internal notes, even on their own tickets.
5. **Master Gate Relational Sync**: Every comment in `/tickets/{ticketId}/comments/{commentId}` must reference an existing parent ticket in `/tickets/{ticketId}` and match its `requesterId`.
6. **Terminal State Locking**: Once a ticket reaches `status == "Resolved"`, non-admin users cannot update the ticket or append new comments; only admins can reopen or modify resolved tickets.
7. **Temporal & Volumetric Integrity**: All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`. All strings, IDs, and integers are strictly bounded in size and validated against blueprint regexes and enums.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Privilege Escalation (Self-Admin Write)**: Regular user attempts `setDoc('/admins/user123', { uid: 'user123', ... })` -> `PERMISSION_DENIED`.
2. **Ghost / Shadow Field Injection**: Authenticated user creates a ticket with an extra unallowed field `{ ..., isVerified: true, role: 'admin' }` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Ticket Create**: Regular user attempts to create a ticket with `requesterId: 'victim_uid'` -> `PERMISSION_DENIED`.
4. **Unverified Email Admin Spoof**: Attacker signs in with `email: 'metasebya11@gmail.com'` and `email_verified: false` attempting admin list -> `PERMISSION_DENIED`.
5. **PII Cross-User Read**: Regular user A attempts `getDoc('/users/userB/private/info')` -> `PERMISSION_DENIED`.
6. **Blanket Ticket Scraping**: Regular user runs unfiltered `getDocs(collection(db, 'tickets'))` without `where('requesterId', '==', uid)` -> `PERMISSION_DENIED`.
7. **Internal Note Exfiltration**: Regular user queries `/tickets/{ownTicketId}/comments` without `where('isInternal', '==', false)` or calls `getDoc` on an internal note -> `PERMISSION_DENIED`.
8. **End User Forging Agent Reply**: Regular user attempts to create a comment with `authorRole: 'agent'` or `isInternal: true` -> `PERMISSION_DENIED`.
9. **Orphaned Comment Creation**: Authenticated user writes to `/tickets/nonexistent_id/comments/c1` -> `PERMISSION_DENIED`.
10. **Terminal State Bypass**: Regular user updates or comments on a ticket whose `status` is `'Resolved'` -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Authenticated user submits a ticket with client-forged `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
12. **Resource / ID Poisoning**: Authenticated user submits a ticket with a 2,000-character document ID or invalid type (`priority: 999` or `description` > 5,000 chars) -> `PERMISSION_DENIED`.
