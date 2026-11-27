import React, { useState } from 'react';
import { MessageSquare, Paperclip, UserPlus } from 'lucide-react';
import { formatRelativeTime, PriorityBadge, UserAvatar } from './Badges';
import {
  getShortFiscalYearLabel,
  TICKET_STATUSES,
  type SupportAgent,
  type Ticket,
  type TicketStatus,
} from '../types';

interface AgentKanbanBoardProps {
  tickets: Ticket[];
  agents: SupportAgent[];
  readOnly?: boolean;
  onSelectTicket: (ticket: Ticket) => void;
  onAssignTicket?: (ticket: Ticket) => void;
  onMoveTicketStatus: (ticket: Ticket, nextStatus: TicketStatus) => Promise<void>;
}

const COLUMN_ACCENTS: Record<TicketStatus, string> = {
  Open: 'text-[#E36821] dark:text-[#F68D1F]',
  'In Progress': 'text-[#D67814] dark:text-[#FBB052]',
  'Waiting on Customer': 'text-slate-700 dark:text-slate-300',
  Resolved: 'text-emerald-700 dark:text-emerald-400',
};

export function AgentKanbanBoard({
  tickets,
  agents,
  readOnly = false,
  onSelectTicket,
  onAssignTicket,
  onMoveTicketStatus,
}: AgentKanbanBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TicketStatus | null>(null);

  const agentById = new Map(agents.map((a) => [a.uid, a]));

  const handleDrop = async (e: React.DragEvent, targetStatus: TicketStatus) => {
    if (readOnly) return;
    e.preventDefault();
    const ticketId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverStatus(null);
    if (!ticketId) return;
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket || ticket.status === targetStatus) return;
    await onMoveTicketStatus(ticket, targetStatus);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
      {TICKET_STATUSES.map((status) => {
        const colTickets = tickets.filter((t) => t.status === status);
        const isOver = !readOnly && dragOverStatus === status;

        return (
          <div
            key={status}
            onDragOver={(e) => {
              if (readOnly) return;
              e.preventDefault();
              if (dragOverStatus !== status) setDragOverStatus(status);
            }}
            onDragLeave={() => {
              if (dragOverStatus === status) setDragOverStatus(null);
            }}
            onDrop={(e) => void handleDrop(e, status)}
            className={`rounded-xl border transition-colors min-h-[340px] flex flex-col ${
              isOver
                ? 'bg-[#FFF4EC] dark:bg-[#E36821]/15 border-[#E36821]'
                : 'bg-slate-100/70 dark:bg-slate-900/50 border-slate-200/90 dark:border-slate-800'
            }`}
          >
            {/* Column Header */}
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className={`text-xs font-semibold tracking-tight ${COLUMN_ACCENTS[status]}`}>
                {status}
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {colTickets.length}
              </span>
            </div>

            {/* Cards */}
            <div className="p-3 space-y-2.5 flex-1">
              {colTickets.length === 0 ? (
                <div className="py-10 px-3 text-center text-xs text-slate-400 dark:text-slate-500">
                  No tickets in {status.toLowerCase()}
                </div>
              ) : (
                colTickets.map((ticket) => {
                  const assignee = ticket.assigneeId
                    ? agentById.get(ticket.assigneeId)
                    : undefined;
                  const isDragging = draggingId === ticket.id;

                  return (
                    <article
                      key={ticket.id}
                      draggable={!readOnly}
                      onDragStart={(e) => {
                        if (readOnly) return;
                        setDraggingId(ticket.id);
                        e.dataTransfer.setData('text/plain', ticket.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverStatus(null);
                      }}
                      onClick={() => onSelectTicket(ticket)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectTicket(ticket);
                        }
                      }}
                      className={`group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 hover:border-[#E36821]/50 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E36821] ${
                        isDragging ? 'opacity-45' : 'opacity-100'
                      }`}
                    >
                      {/* Clean unboxed top metadata line */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
                          <span className="font-mono font-medium text-slate-700 dark:text-slate-300 shrink-0">
                            {ticket.ticketKey}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#E36821] shrink-0">
                            {ticket.fiscalQuarter} {getShortFiscalYearLabel(ticket.fiscalYear)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{ticket.category}</span>
                        </div>
                        <PriorityBadge priority={ticket.priority} />
                      </div>

                      {/* Title */}
                      <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 group-hover:text-[#E36821] dark:group-hover:text-[#F68D1F] transition-colors">
                        {ticket.title}
                      </h4>

                      {/* Requester & Time */}
                      <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {ticket.requesterName} · {formatRelativeTime(ticket.updatedAtMs)}
                      </div>

                      {/* Bottom Footer: Assignee / Quick Assign + Counts */}
                      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {ticket.assigneeName ? (
                            <button
                              type="button"
                              disabled={readOnly || !onAssignTicket}
                              onClick={(e) => {
                                e.stopPropagation();
                                onAssignTicket?.(ticket);
                              }}
                              title={readOnly ? ticket.assigneeName : 'Reassign ticket'}
                              className={`flex items-center gap-1.5 min-w-0 text-left rounded-md px-1 -ml-1 py-0.5 ${
                                readOnly
                                  ? 'cursor-default'
                                  : 'hover:bg-[#FFF4EC] dark:hover:bg-[#E36821]/15 cursor-pointer'
                              }`}
                            >
                              <UserAvatar
                                name={ticket.assigneeName}
                                avatarUrl={assignee?.avatarUrl}
                                size="xs"
                              />
                              <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                                {ticket.assigneeName}
                              </span>
                            </button>
                          ) : !readOnly && onAssignTicket ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onAssignTicket(ticket);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#E36821] hover:text-[#c75616] cursor-pointer whitespace-nowrap"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Assign
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              Unassigned
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 text-xs text-slate-400 dark:text-slate-500 shrink-0 font-mono tabular-nums">
                          {ticket.attachmentUrl && (
                            <Paperclip className="w-3.5 h-3.5" aria-label="Has attachment" />
                          )}
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                            {ticket.commentCount}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
