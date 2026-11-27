import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  Send,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { requestAiDraftReply } from '../lib/api';
import {
  formatDurationMinutes,
  formatQuarterLabel,
  formatRelativeTime,
  PriorityBadge,
  StatusBadge,
  UserAvatar,
} from './Badges';
import {
  BLUEPRINT_LIMITS,
  FISCAL_YEAR_CONFIGS,
  FISCAL_YEARS,
  getQuartersForFiscalYear,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type DraftReplyResult,
  type FiscalQuarter,
  type FiscalYear,
  type SupportAgent,
  type Ticket,
  type TicketCategory,
  type TicketComment,
  type TicketPriority,
  type TicketStatus,
  type UserRole,
} from '../types';

interface TicketDetailDrawerProps {
  ticket: Ticket;
  comments: TicketComment[];
  agents: SupportAgent[];
  viewerRole: UserRole;
  viewerName: string;
  onClose: () => void;
  onOpenAssignModal?: (ticket: Ticket) => void;
  onUpdateTicket: (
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
  ) => Promise<void>;
  onAddComment: (ticket: Ticket, body: string, isInternal: boolean) => Promise<void>;
}

function isSafeAttachmentUrl(url: string): boolean {
  return (
    url.startsWith('/api/attachments/') ||
    url.startsWith('/src/assets/images/') ||
    url.startsWith('blob:')
  );
}

export function TicketDetailDrawer({
  ticket,
  comments,
  agents,
  viewerRole,
  viewerName,
  onClose,
  onOpenAssignModal,
  onUpdateTicket,
  onAddComment,
}: TicketDetailDrawerProps) {
  const isAdmin = viewerRole === 'admin';
  const isAssigner = viewerRole === 'assigner';
  const isOfficer = viewerRole === 'officer';
  const isAuditor = viewerRole === 'auditor';
  const isStaff = isAdmin || isAssigner || isOfficer;
  const canAssignOrTriage = isAdmin || isAssigner;
  const canUpdateStatus = isAdmin || isAssigner || isOfficer;
  const canSeeInternal = isStaff || isAuditor;

  const [replyMode, setReplyMode] = useState<'public' | 'internal'>('public');
  const [replyBody, setReplyBody] = useState('');
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [updatingField, setUpdatingField] = useState(false);

  const [aiTone, setAiTone] = useState<'empathetic' | 'concise' | 'technical'>('empathetic');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDraft, setAiDraft] = useState<DraftReplyResult | null>(null);
  const [imageZoomed, setImageZoomed] = useState(false);

  useEffect(() => {
    setAiDraft(null);
    setAiError(null);
    setReplyBody('');
    setReplyMode('public');
    setImageZoomed(false);
  }, [ticket.id]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (imageZoomed) {
          setImageZoomed(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, imageZoomed]);

  const visibleComments = canSeeInternal
    ? comments
    : comments.filter((c) => !c.isInternal);

  const agentAvatarByName = new Map(agents.map((a) => [a.displayName, a.avatarUrl]));

  const handleFieldUpdate = async (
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
    if (!canUpdateStatus) return;
    if (!canAssignOrTriage) {
      // Officers perform tasks: restrict updates strictly to status
      if (changes.status === undefined) return;
      changes = { status: changes.status };
    }
    setUpdatingField(true);
    try {
      await onUpdateTicket(ticket, changes);
    } finally {
      setUpdatingField(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuditor) return;
    setReplyError(null);
    const trimmed = replyBody.trim();
    if (!trimmed) return;

    setSending(true);
    try {
      await onAddComment(ticket, trimmed, isStaff && replyMode === 'internal');
      setReplyBody('');
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to post message.');
    } finally {
      setSending(false);
    }
  };

  const handleGenerateAiDraft = async () => {
    setAiError(null);
    setAiLoading(true);
    try {
      const result = await requestAiDraftReply({
        ticket,
        comments,
        tone: aiTone,
        agentName: viewerName,
      });
      setAiDraft(result);
      setReplyMode('public');
      if (result.draftReply) {
        setReplyBody(result.draftReply);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI draft reply.');
    } finally {
      setAiLoading(false);
    }
  };

  const hasValidAttachment =
    Boolean(ticket.attachmentUrl) && isSafeAttachmentUrl(ticket.attachmentUrl);
  const isImageAttachment =
    hasValidAttachment && ticket.attachmentMimeType.startsWith('image/');
  const isUserLocked = viewerRole === 'client' && ticket.status === 'Resolved';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Ticket ${ticket.ticketKey} details`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl h-full bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0 bg-white dark:bg-slate-950">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {ticket.ticketKey}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium text-[#E36821]">
                {formatQuarterLabel(ticket.fiscalQuarter, ticket.fiscalYear)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{ticket.category}</span>
              <span aria-hidden="true">·</span>
              <span>Reported by {ticket.requesterName}</span>
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {ticket.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canAssignOrTriage && onOpenAssignModal && (
              <button
                type="button"
                onClick={() => onOpenAssignModal(ticket)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#FFF4EC] text-[#E36821] border border-[#E36821]/30 hover:bg-[#FDE6D6] dark:bg-[#E36821]/20 dark:text-[#F68D1F] transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {ticket.assigneeName ? 'Reassign' : 'Assign'}
              </button>
            )}
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ticket details"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Description, Attachment, Thread & Composer */}
          <div
            className={`${
              canSeeInternal
                ? 'lg:col-span-8 lg:border-r lg:border-slate-200 dark:lg:border-slate-800'
                : 'lg:col-span-12'
            } flex flex-col`}
          >
            {/* Original Ticket Description */}
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-[#FAF8F6] dark:bg-slate-900/30">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <UserAvatar name={ticket.requesterName} size="sm" />
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {ticket.requesterName}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    opened this request
                  </span>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {formatRelativeTime(ticket.createdAtMs)}
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                {ticket.description}
              </p>

              {/* Attachment Block */}
              {hasValidAttachment && (
                <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                      <Paperclip className="w-3.5 h-3.5" />
                      Attachment: {ticket.attachmentName}
                    </span>
                    <a
                      href={ticket.attachmentUrl}
                      download={ticket.attachmentName}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#E36821] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </a>
                  </div>

                  {isImageAttachment ? (
                    <button
                      type="button"
                      onClick={() => setImageZoomed(true)}
                      className="group relative block rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 max-w-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E36821]"
                    >
                      <img
                        src={ticket.attachmentUrl}
                        alt={ticket.attachmentName}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-56 object-cover group-hover:opacity-95 transition-opacity"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/75 text-white text-[11px] font-medium">
                        <ExternalLink className="w-3 h-3" />
                        Inspect screenshot
                      </span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300">
                      <FileText className="w-4 h-4 text-slate-400" />
                      <span>{ticket.attachmentName}</span>
                      <span className="font-mono text-slate-400">
                        ({(ticket.attachmentSize / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Threaded Conversation */}
            <div className="p-6 space-y-4 flex-1">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Conversation Thread ({visibleComments.length})
                </h3>
                {canSeeInternal && (
                  <span className="text-xs text-slate-400">
                    Internal notes are hidden from clients
                  </span>
                )}
              </div>

              {visibleComments.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">
                  No replies yet.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {visibleComments.map((comment) => {
                    const avatar = agentAvatarByName.get(comment.authorName);
                    const isStaff =
                      comment.authorRole === 'agent' || comment.authorRole === 'admin';
                    return (
                      <div
                        key={comment.id}
                        className={`rounded-xl p-4 border ${
                          comment.isInternal
                            ? 'bg-[#FFF8EB] dark:bg-[#F68D1F]/10 border-[#F68D1F]/40'
                            : isStaff
                              ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                              : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              name={comment.authorName}
                              avatarUrl={avatar}
                              size="xs"
                            />
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {comment.authorName}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {isStaff ? 'Support Admin' : 'Client'}
                            </span>
                            {comment.isInternal && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-[#F68D1F]/20 text-[#9B5208] border border-[#F68D1F]/40 dark:text-[#FBB052]">
                                <Lock className="w-3 h-3" />
                                Internal Note
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                            {formatRelativeTime(comment.createdAtMs)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {comment.body}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* AI Thread Summary + Draft Reply Result (Operations Staff) */}
            {isStaff && (aiDraft || aiError) && (
              <div className="mx-6 mb-4 rounded-xl border border-[#E36821]/30 bg-[#FFF9F5] dark:bg-[#E36821]/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C25313] dark:text-[#F68D1F]">
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Thread Summary &amp; Suggested Reply
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAiDraft(null);
                      setAiError(null);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>

                {aiError ? (
                  <p className="text-xs text-red-600 dark:text-red-400">{aiError}</p>
                ) : aiDraft ? (
                  <>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {aiDraft.summary}
                    </p>
                    {aiDraft.keyPoints.length > 0 && (
                      <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                        {aiDraft.keyPoints.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    )}
                    <div className="pt-1 flex items-center justify-between text-[11px] text-[#C25313] dark:text-[#F68D1F]">
                      <span>Draft inserted into your public reply composer below. Review before sending.</span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyMode('public');
                          setReplyBody(aiDraft.draftReply);
                        }}
                        className="font-medium underline cursor-pointer shrink-0 ml-2"
                      >
                        Re-insert draft
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* Reply Composer */}
            <div className="p-6 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              {isAuditor ? (
                <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-[#FFF8EB] dark:bg-[#F68D1F]/10 border border-[#F68D1F]/35 text-sm text-[#9B5208] dark:text-[#FBB052]">
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>
                    Auditor read-only mode is active. You can inspect all tickets, internal notes,
                    and FY 2026–2027 quarterly reports without modifying records.
                  </span>
                </div>
              ) : isUserLocked ? (
                <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    This ticket has been marked Resolved. Submit a new ticket if you need further assistance.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleSendReply} className="space-y-3">
                  {/* Staff Reply Mode + AI Draft Reply Bar */}
                  {isStaff && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setReplyMode('public')}
                          className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            replyMode === 'public'
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          Public Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => setReplyMode('internal')}
                          className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            replyMode === 'internal'
                              ? 'bg-[#F68D1F]/25 text-[#9B5208] dark:text-[#FBB052]'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          <Lock className="w-3 h-3" />
                          Internal Note
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label="AI reply tone"
                          value={aiTone}
                          onChange={(e) =>
                            setAiTone(e.target.value as 'empathetic' | 'concise' | 'technical')
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                        >
                          <option value="empathetic">Tone: Empathetic</option>
                          <option value="concise">Tone: Concise</option>
                          <option value="technical">Tone: Technical</option>
                        </select>
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() => void handleGenerateAiDraft()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E36821]/35 bg-[#FFF4EC] dark:bg-[#E36821]/20 text-[#E36821] dark:text-[#F68D1F] hover:bg-[#FDE6D6] dark:hover:bg-[#E36821]/30 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {aiLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          {aiLoading ? 'Drafting...' : 'AI Draft Reply'}
                        </button>
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={4}
                    maxLength={BLUEPRINT_LIMITS.COMMENT_MAX}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder={
                      isStaff && replyMode === 'internal'
                        ? 'Write a private internal note visible only to staff and auditors...'
                        : isStaff
                          ? 'Write a public reply to the client...'
                          : 'Reply to the support team...'
                    }
                    className={`w-full px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none focus:ring-2 transition-colors resize-y ${
                      isStaff && replyMode === 'internal'
                        ? 'border-[#F68D1F]/60 bg-[#FFF8EB]/50 dark:bg-[#F68D1F]/10 text-slate-900 dark:text-slate-100 placeholder:text-[#9B5208]/60 dark:placeholder:text-[#FBB052]/50 focus:ring-[#F68D1F]/30 focus:border-[#F68D1F]'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-[#E36821]/30 focus:border-[#E36821]'
                    }`}
                  />

                  {replyError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{replyError}</p>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {replyBody.length}/{BLUEPRINT_LIMITS.COMMENT_MAX}
                    </span>
                    <button
                      type="submit"
                      disabled={sending || !replyBody.trim()}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                        isStaff && replyMode === 'internal'
                          ? 'bg-[#F68D1F] text-white hover:bg-[#dc7a14]'
                          : 'bg-[#E36821] text-white hover:bg-[#cc5918]'
                      }`}
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isStaff && replyMode === 'internal' ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      {sending
                        ? 'Posting...'
                        : isStaff && replyMode === 'internal'
                          ? 'Add Internal Note'
                          : 'Send Reply'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Right Rail: Admin Controls / Auditor Metadata */}
          {canSeeInternal && (
            <aside className="lg:col-span-4 p-6 bg-[#FAF8F6] dark:bg-slate-900/40 space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-4">
                  {isAdmin
                    ? 'Administrator Controls'
                    : isAssigner
                      ? 'Ticket Assigner Controls'
                      : isOfficer
                        ? 'Officer Task Controls'
                        : 'Ticket Audit Properties'}
                </h3>

                <div className="space-y-4">
                  {/* Status */}
                  <div>
                    <label
                      htmlFor="agent-status-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Status
                    </label>
                    <select
                      id="agent-status-select"
                      disabled={updatingField || !canUpdateStatus}
                      value={ticket.status}
                      onChange={(e) =>
                        void handleFieldUpdate({ status: e.target.value as TicketStatus })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 disabled:opacity-65"
                    >
                      {TICKET_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Assigned Officer / Admin */}
                  <div>
                    <label
                      htmlFor="agent-assignee-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Assigned Officer / Admin
                    </label>
                    <select
                      id="agent-assignee-select"
                      disabled={updatingField || !canAssignOrTriage}
                      value={ticket.assigneeId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const found = agents.find((a) => a.uid === nextId);
                        void handleFieldUpdate({
                          assigneeId: nextId,
                          assigneeName: found ? found.displayName : '',
                        });
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 disabled:opacity-65"
                    >
                      <option value="">Unassigned</option>
                      {agents.map((a) => (
                        <option key={a.uid} value={a.uid}>
                          {a.displayName} ({a.title})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Priority */}
                  <div>
                    <label
                      htmlFor="agent-priority-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Priority
                    </label>
                    <select
                      id="agent-priority-select"
                      disabled={updatingField || !canAssignOrTriage}
                      value={ticket.priority}
                      onChange={(e) =>
                        void handleFieldUpdate({ priority: e.target.value as TicketPriority })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 disabled:opacity-65"
                    >
                      {TICKET_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Category */}
                  <div>
                    <label
                      htmlFor="agent-category-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Category
                    </label>
                    <select
                      id="agent-category-select"
                      disabled={updatingField || !canAssignOrTriage}
                      value={ticket.category}
                      onChange={(e) =>
                        void handleFieldUpdate({ category: e.target.value as TicketCategory })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 disabled:opacity-65"
                    >
                      {TICKET_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Fiscal Year */}
                  <div>
                    <label
                      htmlFor="agent-fy-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Fiscal Year
                    </label>
                    <select
                      id="agent-fy-select"
                      disabled={updatingField || !canAssignOrTriage}
                      value={ticket.fiscalYear}
                      onChange={(e) =>
                        void handleFieldUpdate({
                          fiscalYear: e.target.value as FiscalYear,
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 disabled:opacity-65"
                    >
                      {FISCAL_YEARS.map((fy) => (
                        <option key={fy} value={fy}>
                          {FISCAL_YEAR_CONFIGS[fy].fullLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Fiscal Quarter */}
                  <div>
                    <label
                      htmlFor="agent-quarter-select"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Fiscal Quarter
                    </label>
                    <select
                      id="agent-quarter-select"
                      disabled={updatingField || !canAssignOrTriage}
                      value={ticket.fiscalQuarter}
                      onChange={(e) =>
                        void handleFieldUpdate({
                          fiscalQuarter: e.target.value as FiscalQuarter,
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 disabled:opacity-65"
                    >
                      {getQuartersForFiscalYear(ticket.fiscalYear).map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.label} ({q.shortRange})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Ticket Metadata Summary */}
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <h4 className="font-semibold text-slate-500 dark:text-slate-400">
                  Details
                </h4>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Requester</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {ticket.requesterName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Fiscal Period</span>
                  <span className="font-mono font-medium text-[#E36821]">
                    {ticket.fiscalQuarter} FY{ticket.fiscalYear}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Created</span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatRelativeTime(ticket.createdAtMs)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Last updated</span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatRelativeTime(ticket.updatedAtMs)}
                  </span>
                </div>
                {ticket.resolutionMinutes > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Resolution time</span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatDurationMinutes(ticket.resolutionMinutes)}
                    </span>
                  </div>
                )}
                {(ticket.aiSuggestedCategory || ticket.aiSuggestedPriority) && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                    <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 mb-1">
                      <Sparkles className="w-3 h-3 text-[#E36821]" />
                      <span>AI Intake Classification</span>
                    </div>
                    <div className="text-slate-700 dark:text-slate-300">
                      {ticket.aiSuggestedCategory || ticket.category} ·{' '}
                      {ticket.aiSuggestedPriority || ticket.priority}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Image Lightbox Modal */}
      {imageZoomed && isImageAttachment && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/85 flex items-center justify-center p-6"
          onClick={() => setImageZoomed(false)}
        >
          <div className="max-w-4xl w-full relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setImageZoomed(false)}
              aria-label="Close screenshot preview"
              className="absolute -top-11 right-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-slate-100 text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
              Close
            </button>
            <img
              src={ticket.attachmentUrl}
              alt={ticket.attachmentName}
              referrerPolicy="no-referrer"
              className="w-full max-h-[82vh] object-contain rounded-xl border border-slate-700 bg-slate-900"
            />
          </div>
        </div>
      )}
    </div>
  );
}
