import { auth } from './firebase';
import type {
  DraftReplyResult,
  Ticket,
  TicketComment,
  TriageSuggestion,
  UploadedAttachment,
  UserRole,
} from '../types';

// In-memory Active Directory Bearer token (never persisted to localStorage/sessionStorage)
let adSessionToken: string | null = null;

export function setAdSessionToken(token: string | null): void {
  adSessionToken = token;
}

export function getAdSessionToken(): string | null {
  return adSessionToken;
}

export interface AdConfigResponse {
  configured: boolean;
  callbackUrl: string;
  tenantConfigured: boolean;
  hasGroupMapping: boolean;
}

export interface AdAuthenticatedUser {
  uid: string;
  displayName: string;
  email: string;
  upn: string;
  department: string;
  jobTitle: string;
  role: UserRole;
  tenantId: string;
  groups: string[];
}

export async function fetchAdConfig(): Promise<AdConfigResponse> {
  const res = await fetch('/api/auth/ad/config');
  if (!res.ok) {
    throw new Error('Unable to check Active Directory integration status.');
  }
  return (await res.json()) as AdConfigResponse;
}

export async function requestAdAuthUrl(
  role: UserRole
): Promise<{ url: string; callbackUrl: string }> {
  const res = await fetch(`/api/auth/ad/url?role=${encodeURIComponent(role)}`);
  const data = (await res.json()) as {
    url?: string;
    callbackUrl?: string;
    error?: string;
  };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Unable to start Active Directory sign-in.');
  }
  return { url: data.url, callbackUrl: data.callbackUrl || '' };
}

export async function exchangeAdAuthCode(
  code: string
): Promise<{ token: string; user: AdAuthenticatedUser }> {
  const res = await fetch('/api/auth/ad/exchange', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = (await res.json()) as {
    token?: string;
    user?: AdAuthenticatedUser;
    error?: string;
  };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Could not complete Active Directory sign-in.');
  }
  return { token: data.token, user: data.user };
}

export async function logoutAdSession(): Promise<void> {
  const token = adSessionToken;
  adSessionToken = null;
  if (!token) return;
  try {
    await fetch('/api/auth/ad/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Ignore network cleanup failure on sign-out
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
      return headers;
    } catch {
      // Proceed to check AD token
    }
  }
  if (adSessionToken) {
    headers.Authorization = `Bearer ${adSessionToken}`;
  }
  return headers;
}

export async function requestAiTriage(
  title: string,
  description: string
): Promise<TriageSuggestion> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/triage', {
    method: 'POST',
    headers,
    body: JSON.stringify({ title, description }),
  });

  const data = (await res.json()) as TriageSuggestion & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'AI classification failed.');
  }
  return data;
}

export async function requestAiDraftReply(params: {
  ticket: Ticket;
  comments: TicketComment[];
  tone: 'empathetic' | 'concise' | 'technical';
  agentName: string;
}): Promise<DraftReplyResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/draft-reply', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ticket: {
        ticketKey: params.ticket.ticketKey,
        title: params.ticket.title,
        category: params.ticket.category,
        priority: params.ticket.priority,
        status: params.ticket.status,
        description: params.ticket.description,
        requesterName: params.ticket.requesterName,
      },
      comments: params.comments.map((c) => ({
        authorName: c.authorName,
        authorRole: c.authorRole,
        body: c.body,
        isInternal: c.isInternal,
      })),
      tone: params.tone,
      agentName: params.agentName,
    }),
  });

  const data = (await res.json()) as DraftReplyResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'AI draft reply failed.');
  }
  return data;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadAttachmentFile(
  file: File,
  isAuthenticated: boolean
): Promise<UploadedAttachment> {
  if (!isAuthenticated) {
    // Local workspace session: generate an ephemeral object URL without writing unauthenticated files to disk
    const localUrl = URL.createObjectURL(file);
    return {
      attachmentName: file.name.slice(0, 180),
      attachmentUrl: localUrl,
      attachmentMimeType: file.type || 'application/octet-stream',
      attachmentSize: Math.trunc(file.size),
    };
  }

  const headers = await getAuthHeaders();
  const dataBase64 = await fileToBase64(file);
  const res = await fetch('/api/attachments', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type,
      dataBase64,
    }),
  });

  const data = (await res.json()) as UploadedAttachment & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Attachment upload failed.');
  }
  return data;
}
