import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  buildSeedDataset,
  DEFAULT_MANAGED_USERS,
  DEMO_END_USER,
  seedInitialTicketsToFirestore,
} from '../data/seedTickets';
import {
  BLUEPRINT_LIMITS,
  deriveFiscalQuarterFromDate,
  deriveFiscalYearFromDate,
  normalizeFiscalYear,
  USER_ROLES,
  type DirectoryUser,
  type FiscalQuarter,
  type FiscalYear,
  type ManagedUser,
  type SupportAgent,
  type Ticket,
  type TicketCategory,
  type TicketComment,
  type TicketPriority,
  type TicketStatus,
  type UploadedAttachment,
  type UserRole,
} from '../types';

function toMillis(val: unknown, fallback: number): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

export interface CreateTicketInput {
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  fiscalQuarter?: FiscalQuarter;
  fiscalYear?: FiscalYear;
  attachment?: UploadedAttachment | null;
  aiSuggestedCategory?: string;
  aiSuggestedPriority?: string;
}

export interface AddUserInput {
  displayName: string;
  title: string;
  department: string;
  role: UserRole;
}

export function useTicketingStore() {
  const { firebaseUser, sessionUser, authReady } = useAuth();
  const activeRole: UserRole = sessionUser?.role ?? 'client';
  const activeUid = sessionUser?.uid ?? '';
  const activeDisplayName = sessionUser?.displayName ?? 'Deskline User';
  const activeAvatarUrl = sessionUser?.avatarUrl ?? '';

  const isLive = Boolean(firebaseUser);
  const isStaff =
    activeRole === 'admin' ||
    activeRole === 'assigner' ||
    activeRole === 'officer';
  const canReadAll = isStaff || activeRole === 'auditor';

  const initialDemo = useMemo(
    () => buildSeedDataset(DEMO_END_USER.uid, DEMO_END_USER.displayName),
    []
  );

  const [demoTickets, setDemoTickets] = useState<Ticket[]>(initialDemo.tickets);
  const [demoCommentsByTicket, setDemoCommentsByTicket] = useState<
    Record<string, TicketComment[]>
  >(initialDemo.commentsByTicket);
  const [demoManagedUsers, setDemoManagedUsers] = useState<ManagedUser[]>(
    DEFAULT_MANAGED_USERS
  );

  const [liveTickets, setLiveTickets] = useState<Ticket[]>([]);
  const [liveCommentsByTicket, setLiveCommentsByTicket] = useState<
    Record<string, TicketComment[]>
  >({});
  const [liveRoles, setLiveRoles] = useState<ManagedUser[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);
  const seededOnceRef = useRef(false);

  // Subscribe to Firestore tickets ONLY when authReady && firebaseUser
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setLiveTickets([]);
      setLiveCommentsByTicket({});
      setLoadingTickets(false);
      return;
    }

    setLoadingTickets(true);
    setStoreError(null);

    const ticketsRef = collection(db, 'tickets');
    const q = canReadAll
      ? query(ticketsRef)
      : query(ticketsRef, where('requesterId', '==', firebaseUser.uid));

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const docs: Ticket[] = snapshot.docs.map((snap) => {
          const d = snap.data();
          const now = Date.now();
          const createdMs = toMillis(d.createdAt, now);
          const rawQ = d.fiscalQuarter;
          const quarter: FiscalQuarter =
            rawQ === 'Q1' || rawQ === 'Q2' || rawQ === 'Q3' || rawQ === 'Q4'
              ? rawQ
              : deriveFiscalQuarterFromDate(new Date(createdMs));

          return {
            id: snap.id,
            ticketKey: String(d.ticketKey || 'DSK-0000'),
            title: String(d.title || ''),
            description: String(d.description || ''),
            category: d.category as TicketCategory,
            priority: d.priority as TicketPriority,
            status: d.status as TicketStatus,
            requesterId: String(d.requesterId || ''),
            requesterName: String(d.requesterName || 'Customer'),
            assigneeId: String(d.assigneeId || ''),
            assigneeName: String(d.assigneeName || ''),
            attachmentName: String(d.attachmentName || ''),
            attachmentUrl: String(d.attachmentUrl || ''),
            attachmentMimeType: String(d.attachmentMimeType || ''),
            attachmentSize: Number(d.attachmentSize || 0),
            aiSuggestedCategory: String(d.aiSuggestedCategory || ''),
            aiSuggestedPriority: String(d.aiSuggestedPriority || ''),
            commentCount: Number(d.commentCount || 0),
            resolutionMinutes: Number(d.resolutionMinutes || 0),
            fiscalQuarter: quarter,
            fiscalYear: normalizeFiscalYear(d.fiscalYear),
            createdAtMs: createdMs,
            updatedAtMs: toMillis(d.updatedAt, now),
          };
        });

        docs.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setLiveTickets(docs);
        setLoadingTickets(false);

        if (
          snapshot.empty &&
          activeRole === 'admin' &&
          !seededOnceRef.current
        ) {
          seededOnceRef.current = true;
          setSeeding(true);
          try {
            await seedInitialTicketsToFirestore(
              firebaseUser.uid,
              activeDisplayName
            );
          } catch (err) {
            setStoreError(
              err instanceof Error ? err.message : 'Failed to seed initial tickets.'
            );
          } finally {
            setSeeding(false);
          }
        }
      },
      (error) => {
        setLoadingTickets(false);
        setStoreError('Unable to load tickets due to a permission or network issue.');
        handleFirestoreError(error, OperationType.LIST, 'tickets');
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser, canReadAll, activeRole, activeDisplayName]);

  // Subscribe to /roles & /directory when signed in as Admin or Auditor
  useEffect(() => {
    if (!authReady || !firebaseUser || !canReadAll) {
      setLiveRoles([]);
      setDirectoryUsers([]);
      return;
    }

    const unsubRoles = onSnapshot(
      collection(db, 'roles'),
      (snap) => {
        const list: ManagedUser[] = snap.docs.map((d) => {
          const data = d.data();
          const r = data.role;
          const role: UserRole =
            typeof r === 'string' && (USER_ROLES as readonly string[]).includes(r)
              ? (r as UserRole)
              : 'client';
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'User'),
            title: String(data.title || ''),
            department: String(data.department || ''),
            avatarUrl: String(data.avatarUrl || ''),
            role,
            updatedAtMs: toMillis(data.updatedAt, Date.now()),
          };
        });
        list.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setLiveRoles(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'roles');
      }
    );

    const unsubDir = onSnapshot(
      collection(db, 'directory'),
      (snap) => {
        const list: DirectoryUser[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'User'),
            avatarUrl: String(data.avatarUrl || ''),
            department: String(data.department || 'Client'),
            updatedAtMs: toMillis(data.updatedAt, Date.now()),
          };
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setDirectoryUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'directory');
      }
    );

    return () => {
      unsubRoles();
      unsubDir();
    };
  }, [authReady, firebaseUser, canReadAll]);

  // Subscribe to comments for the currently open ticket
  const subscribeToComments = useCallback(
    (ticketId: string | null) => {
      if (!ticketId || !isLive || !firebaseUser) {
        return () => {};
      }

      const commentsRef = collection(db, 'tickets', ticketId, 'comments');
      const q = canReadAll
        ? query(commentsRef)
        : query(
            commentsRef,
            where('ticketRequesterId', '==', firebaseUser.uid),
            where('isInternal', '==', false)
          );

      const unsubscribe = onSnapshot(
        q,
        (snap) => {
          const list: TicketComment[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ticketId: String(data.ticketId || ticketId),
              ticketRequesterId: String(data.ticketRequesterId || ''),
              authorId: String(data.authorId || ''),
              authorName: String(data.authorName || 'User'),
              authorRole:
                data.authorRole === 'agent' || data.authorRole === 'admin'
                  ? 'admin'
                  : data.authorRole === 'assigner'
                    ? 'assigner'
                    : data.authorRole === 'officer'
                      ? 'officer'
                      : data.authorRole === 'auditor'
                        ? 'auditor'
                        : 'client',
              body: String(data.body || ''),
              isInternal: data.isInternal === true,
              createdAtMs: toMillis(data.createdAt, Date.now()),
            };
          });
          list.sort((a, b) => a.createdAtMs - b.createdAtMs);
          setLiveCommentsByTicket((prev) => ({ ...prev, [ticketId]: list }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `tickets/${ticketId}/comments`);
        }
      );

      return unsubscribe;
    },
    [isLive, firebaseUser, canReadAll]
  );

  // Unified managed users roster (roles + signed-in directory users + defaults)
  const managedUsers: ManagedUser[] = useMemo(() => {
    if (!isLive) return demoManagedUsers;
    const map = new Map<string, ManagedUser>();
    for (const def of DEFAULT_MANAGED_USERS) {
      map.set(def.uid, def);
    }
    for (const d of directoryUsers) {
      if (!map.has(d.uid)) {
        map.set(d.uid, {
          uid: d.uid,
          displayName: d.displayName,
          title: 'Workspace Member',
          department: d.department || 'Client',
          avatarUrl: d.avatarUrl,
          role: 'client',
          updatedAtMs: d.updatedAtMs,
        });
      }
    }
    for (const r of liveRoles) {
      map.set(r.uid, r);
    }
    if (firebaseUser && !map.has(firebaseUser.uid)) {
      map.set(firebaseUser.uid, {
        uid: firebaseUser.uid,
        displayName: activeDisplayName,
        title:
          activeRole === 'admin'
            ? 'Administrator'
            : activeRole === 'assigner'
              ? 'Ticket Assigner'
              : activeRole === 'officer'
                ? 'Task Execution Officer'
                : 'Workspace Member',
        department:
          activeRole === 'admin'
            ? 'System Administration'
            : activeRole === 'assigner'
              ? 'Triage & Dispatch'
              : activeRole === 'officer'
                ? 'Support Operations'
                : activeRole === 'auditor'
                  ? 'Risk & Governance'
                  : 'Client',
        avatarUrl: activeAvatarUrl,
        role: activeRole,
        updatedAtMs: Date.now(),
      });
    } else if (firebaseUser && activeRole === 'admin') {
      const existingSelf = map.get(firebaseUser.uid);
      if (existingSelf && existingSelf.role !== 'admin') {
        map.set(firebaseUser.uid, { ...existingSelf, role: 'admin' });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName)
    );
  }, [
    isLive,
    demoManagedUsers,
    liveRoles,
    directoryUsers,
    firebaseUser,
    activeDisplayName,
    activeAvatarUrl,
    activeRole,
  ]);

  // Assignable task performers (Officers & Administrators) derived live from managedUsers
  const agents: SupportAgent[] = useMemo(() => {
    return managedUsers
      .filter((u) => u.role === 'officer' || u.role === 'admin')
      .sort((a, b) => {
        // List Officers first (primary task performers), then Administrators
        if (a.role !== b.role) return a.role === 'officer' ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      })
      .map((u) => ({
        uid: u.uid,
        displayName: u.displayName,
        title: u.title || (u.role === 'officer' ? 'Task Execution Officer' : 'Administrator'),
        avatarUrl: u.avatarUrl,
        role: u.role,
        isSystemAgent: u.isSystem,
      }));
  }, [managedUsers]);

  const tickets = isLive ? liveTickets : demoTickets;
  const commentsByTicket = isLive ? liveCommentsByTicket : demoCommentsByTicket;

  const nextTicketKey = useMemo(() => {
    let maxNum = 1050;
    for (const t of tickets) {
      const m = t.ticketKey.match(/DSK-(\d+)/);
      if (m) {
        const n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    }
    return `DSK-${maxNum + 1}`;
  }, [tickets]);

  // Create Ticket
  const createTicket = useCallback(
    async (input: CreateTicketInput): Promise<Ticket> => {
      const id = generateId('tkt');
      const ticketKey = nextTicketKey;
      const now = Date.now();
      const title = input.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
      const description = input.description.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX);
      const requesterId = activeUid;
      const requesterName = activeDisplayName.slice(0, BLUEPRINT_LIMITS.NAME_MAX);
      const fiscalQuarter = input.fiscalQuarter || deriveFiscalQuarterFromDate(new Date(now));
      const fiscalYear = input.fiscalYear || deriveFiscalYearFromDate(new Date(now));

      const attachmentName = (input.attachment?.attachmentName || '').slice(
        0,
        BLUEPRINT_LIMITS.ATTACHMENT_NAME_MAX
      );
      const attachmentUrl = (input.attachment?.attachmentUrl || '').slice(
        0,
        BLUEPRINT_LIMITS.ATTACHMENT_URL_MAX
      );
      const attachmentMimeType = (input.attachment?.attachmentMimeType || '').slice(0, 100);
      const attachmentSize = Math.min(
        Math.max(0, Math.trunc(input.attachment?.attachmentSize || 0)),
        BLUEPRINT_LIMITS.ATTACHMENT_MAX_BYTES
      );

      const newTicket: Ticket = {
        id,
        ticketKey,
        title,
        description,
        category: input.category,
        priority: input.priority,
        status: 'Open',
        requesterId,
        requesterName,
        assigneeId: '',
        assigneeName: '',
        attachmentName,
        attachmentUrl,
        attachmentMimeType,
        attachmentSize,
        aiSuggestedCategory: (input.aiSuggestedCategory || '').slice(0, 40),
        aiSuggestedPriority: (input.aiSuggestedPriority || '').slice(0, 20),
        commentCount: 0,
        resolutionMinutes: 0,
        fiscalQuarter,
        fiscalYear,
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (!isLive) {
        setDemoTickets((prev) => [newTicket, ...prev]);
        setDemoCommentsByTicket((prev) => ({ ...prev, [id]: [] }));
        return newTicket;
      }

      const path = `tickets/${id}`;
      try {
        await setDoc(doc(db, 'tickets', id), {
          ticketKey: newTicket.ticketKey,
          title: newTicket.title,
          description: newTicket.description,
          category: newTicket.category,
          priority: newTicket.priority,
          status: 'Open',
          requesterId: newTicket.requesterId,
          requesterName: newTicket.requesterName,
          assigneeId: '',
          assigneeName: '',
          attachmentName: newTicket.attachmentName,
          attachmentUrl: newTicket.attachmentUrl,
          attachmentMimeType: newTicket.attachmentMimeType,
          attachmentSize: newTicket.attachmentSize,
          aiSuggestedCategory: newTicket.aiSuggestedCategory,
          aiSuggestedPriority: newTicket.aiSuggestedPriority,
          commentCount: 0,
          resolutionMinutes: 0,
          fiscalQuarter: newTicket.fiscalQuarter,
          fiscalYear: newTicket.fiscalYear,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return newTicket;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [isLive, nextTicketKey, activeUid, activeDisplayName]
  );

  // Update Ticket (Admin action: status, priority, category, assignee, quarter, fiscal year)
  const updateTicketFields = useCallback(
    async (
      ticket: Ticket,
      changes: Partial<
        Pick<
          Ticket,
          | 'status'
          | 'priority'
          | 'category'
          | 'assigneeId'
          | 'assigneeName'
          | 'fiscalQuarter'
          | 'fiscalYear'
        >
      >
    ) => {
      const nextStatus = changes.status ?? ticket.status;
      let nextResolutionMinutes = ticket.resolutionMinutes;
      if (nextStatus === 'Resolved' && ticket.status !== 'Resolved') {
        const elapsedMin = Math.max(
          5,
          Math.round((Date.now() - ticket.createdAtMs) / 60000)
        );
        nextResolutionMinutes = Math.min(elapsedMin, 100000);
      } else if (nextStatus !== 'Resolved' && ticket.status === 'Resolved') {
        nextResolutionMinutes = 0;
      }

      if (!isLive) {
        setDemoTickets((prev) =>
          prev.map((t) =>
            t.id === ticket.id
              ? {
                  ...t,
                  ...changes,
                  resolutionMinutes: nextResolutionMinutes,
                  updatedAtMs: Date.now(),
                }
              : t
          )
        );
        return;
      }

      const path = `tickets/${ticket.id}`;
      try {
        const payload: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (changes.status !== undefined) {
          payload.status = changes.status;
          payload.resolutionMinutes = Math.trunc(nextResolutionMinutes);
        }
        if (changes.priority !== undefined) payload.priority = changes.priority;
        if (changes.category !== undefined) payload.category = changes.category;
        if (changes.assigneeId !== undefined) {
          payload.assigneeId = changes.assigneeId.slice(0, 128);
        }
        if (changes.assigneeName !== undefined) {
          payload.assigneeName = changes.assigneeName.slice(0, BLUEPRINT_LIMITS.NAME_MAX);
        }
        if (changes.fiscalQuarter !== undefined) {
          payload.fiscalQuarter = changes.fiscalQuarter;
        }
        if (changes.fiscalYear !== undefined) {
          payload.fiscalYear = normalizeFiscalYear(changes.fiscalYear);
        }
        await updateDoc(doc(db, 'tickets', ticket.id), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isLive]
  );

  // Add Comment (Public reply or Admin Internal Note; Auditors are read-only)
  const addComment = useCallback(
    async (ticket: Ticket, bodyText: string, isInternal: boolean) => {
      if (!sessionUser || activeRole === 'auditor') return;
      const cleanedBody = bodyText.trim().slice(0, BLUEPRINT_LIMITS.COMMENT_MAX);
      if (!cleanedBody) return;

      const commentId = generateId('cmt');
      const effectiveInternal = isStaff ? isInternal : false;
      const now = Date.now();
      const newComment: TicketComment = {
        id: commentId,
        ticketId: ticket.id,
        ticketRequesterId: ticket.requesterId,
        authorId: activeUid,
        authorName: activeDisplayName.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
        authorRole: activeRole,
        body: cleanedBody,
        isInternal: effectiveInternal,
        createdAtMs: now,
      };

      const nextStatus: TicketStatus =
        activeRole === 'client' && ticket.status === 'Waiting on Customer'
          ? 'Open'
          : ticket.status;

      if (!isLive) {
        setDemoCommentsByTicket((prev) => ({
          ...prev,
          [ticket.id]: [...(prev[ticket.id] || []), newComment],
        }));
        setDemoTickets((prev) =>
          prev.map((t) =>
            t.id === ticket.id
              ? {
                  ...t,
                  commentCount: t.commentCount + 1,
                  status: nextStatus,
                  updatedAtMs: now,
                }
              : t
          )
        );
        return;
      }

      const commentPath = `tickets/${ticket.id}/comments/${commentId}`;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'tickets', ticket.id, 'comments', commentId), {
          ticketId: ticket.id,
          ticketRequesterId: ticket.requesterId,
          authorId: activeUid,
          authorName: newComment.authorName,
          authorRole: activeRole,
          body: cleanedBody,
          isInternal: effectiveInternal,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'tickets', ticket.id), {
          commentCount: Math.trunc(ticket.commentCount + 1),
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, commentPath);
      }
    },
    [isLive, sessionUser, isStaff, activeUid, activeDisplayName, activeRole]
  );

  // Add a New User & Assign Role (admin, client, auditor)
  const addManagedUser = useCallback(
    async (input: AddUserInput): Promise<ManagedUser> => {
      const uid = generateId('usr');
      const displayName = input.displayName.trim().slice(0, 100);
      const title =
        input.title.trim().slice(0, 100) ||
        (input.role === 'admin'
          ? 'Administrator'
          : input.role === 'assigner'
            ? 'Ticket Assigner'
            : input.role === 'officer'
              ? 'Task Execution Officer'
              : input.role === 'auditor'
                ? 'Compliance Auditor'
                : 'Client User');
      const department =
        input.department.trim().slice(0, 80) ||
        (input.role === 'admin'
          ? 'System Administration'
          : input.role === 'assigner'
            ? 'Triage & Dispatch'
            : input.role === 'officer'
              ? 'Support Operations'
              : input.role === 'auditor'
                ? 'Risk & Governance'
                : 'Client Account');

      const created: ManagedUser = {
        uid,
        displayName,
        title,
        department,
        avatarUrl: '',
        role: input.role,
        updatedAtMs: Date.now(),
      };

      if (!isLive || !firebaseUser) {
        setDemoManagedUsers((prev) => [created, ...prev]);
        return created;
      }

      const path = `roles/${uid}`;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'roles', uid), {
          uid,
          displayName,
          title,
          department,
          avatarUrl: '',
          role: input.role,
          grantedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (input.role === 'admin') {
          batch.set(doc(db, 'admins', uid), {
            uid,
            displayName,
            title,
            avatarUrl: '',
            grantedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
        return created;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [isLive, firebaseUser]
  );

  // Change an Existing User's Role (admin, client, auditor)
  const updateUserRole = useCallback(
    async (member: ManagedUser, nextRole: UserRole) => {
      if (!isLive || !firebaseUser) {
        setDemoManagedUsers((prev) =>
          prev.map((u) =>
            u.uid === member.uid ? { ...u, role: nextRole, updatedAtMs: Date.now() } : u
          )
        );
        return;
      }

      const path = `roles/${member.uid}`;
      const existsInLiveRoles = liveRoles.some((r) => r.uid === member.uid);
      try {
        const batch = writeBatch(db);
        if (existsInLiveRoles) {
          batch.update(doc(db, 'roles', member.uid), {
            displayName: member.displayName.slice(0, 100),
            title: member.title.slice(0, 100),
            department: member.department.slice(0, 80),
            avatarUrl: member.avatarUrl.slice(0, 500),
            role: nextRole,
            grantedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'roles', member.uid), {
            uid: member.uid,
            displayName: member.displayName.slice(0, 100),
            title: member.title.slice(0, 100),
            department: member.department.slice(0, 80),
            avatarUrl: member.avatarUrl.slice(0, 500),
            role: nextRole,
            grantedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (nextRole === 'admin') {
          batch.set(doc(db, 'admins', member.uid), {
            uid: member.uid,
            displayName: member.displayName.slice(0, 100),
            title: member.title.slice(0, 100),
            avatarUrl: member.avatarUrl.slice(0, 500),
            grantedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          batch.delete(doc(db, 'admins', member.uid));
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [isLive, firebaseUser, liveRoles]
  );

  // Remove a manually created user entry
  const removeManagedUser = useCallback(
    async (uid: string) => {
      if (!isLive || !firebaseUser) {
        setDemoManagedUsers((prev) => prev.filter((u) => u.uid !== uid));
        return;
      }
      const path = `roles/${uid}`;
      try {
        await deleteDoc(doc(db, 'roles', uid));
        try {
          await deleteDoc(doc(db, 'admins', uid));
        } catch {
          // Ignore if no matching admin doc
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isLive, firebaseUser]
  );

  const loadStarterTicketsForUser = useCallback(async () => {
    if (!isLive || !firebaseUser) return;
    const starter = buildSeedDataset(firebaseUser.uid, activeDisplayName).tickets.filter(
      (t) => t.requesterId === firebaseUser.uid
    );
    for (const s of starter) {
      await createTicket({
        title: s.title,
        description: s.description,
        category: s.category,
        priority: s.priority,
        fiscalQuarter: s.fiscalQuarter,
        fiscalYear: s.fiscalYear,
        aiSuggestedCategory: s.aiSuggestedCategory,
        aiSuggestedPriority: s.aiSuggestedPriority,
      });
    }
  }, [isLive, firebaseUser, activeDisplayName, createTicket]);

  return {
    tickets,
    commentsByTicket,
    agents,
    managedUsers,
    directoryUsers,
    loadingTickets,
    seeding,
    storeError,
    isLive,
    subscribeToComments,
    createTicket,
    updateTicketFields,
    addComment,
    addManagedUser,
    updateUserRole,
    removeManagedUser,
    loadStarterTicketsForUser,
  };
}
