import { auth } from './firebase';
import type {
  DraftReplyResult,
  Ticket,
  TicketComment,
  TriageSuggestion,
  UploadedAttachment,
} from '../types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Proceed without token if unavailable
    }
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
    // Local preview session: generate an ephemeral object URL without writing unauthenticated files to disk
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
