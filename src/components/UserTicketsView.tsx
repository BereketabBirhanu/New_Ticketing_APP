import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
} from 'lucide-react';
import { formatRelativeTime, PriorityBadge, StatusBadge } from './Badges';
import {
  getShortFiscalYearLabel,
  TICKET_STATUSES,
  type Ticket,
  type TicketStatus,
} from '../types';

interface UserTicketsViewProps {
  tickets: Ticket[];
  loading: boolean;
  isLive: boolean;
  onSelectTicket: (ticket: Ticket) => void;
  onCreateNew: () => void;
  onLoadStarterTickets?: () => Promise<void>;
}

export function UserTicketsView({
  tickets,
  loading,
  isLive,
  onSelectTicket,
  onCreateNew,
  onLoadStarterTickets,
}: UserTicketsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | TicketStatus>('All');
  const [search, setSearch] = useState('');
  const [loadingStarter, setLoadingStarter] = useState(false);

  const counts = useMemo(() => {
    const map: Record<string, number> = { All: tickets.length };
    for (const s of TICKET_STATUSES) {
      map[s] = tickets.filter((t) => t.status === s).length;
    }
    return map;
  }, [tickets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.ticketKey.toLowerCase().includes(q) &&
        !t.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tickets, statusFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header & Quick Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            My Support Tickets
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track status updates, view agent responses, and reply to open requests.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#cc5918] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Ticket
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          {(['All', ...TICKET_STATUSES] as const).map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#E36821] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab}{' '}
                <span className="ml-1 font-mono tabular-nums text-[11px] opacity-80">
                  {counts[tab] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, subject, category..."
            className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
          />
        </div>
      </div>

      {/* Tickets List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {tickets.length === 0
              ? 'You have not submitted any tickets yet'
              : 'No tickets match your filter'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            {tickets.length === 0
              ? 'Open a new support request to get help with billing, technical issues, or account access.'
              : 'Try clearing your search or selecting a different status filter.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#cc5918] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Submit First Ticket
            </button>
            {tickets.length === 0 && isLive && onLoadStarterTickets && (
              <button
                type="button"
                disabled={loadingStarter}
                onClick={async () => {
                  setLoadingStarter(true);
                  try {
                    await onLoadStarterTickets();
                  } finally {
                    setLoadingStarter(false);
                  }
                }}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {loadingStarter ? 'Creating samples...' : 'Create Sample Tickets'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
          {filtered.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              onClick={() => onSelectTicket(ticket)}
              className="w-full text-left p-5 hover:bg-[#FFF9F5] dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E36821]"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                    {ticket.ticketKey}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#E36821]">
                    {ticket.fiscalQuarter} {getShortFiscalYearLabel(ticket.fiscalYear)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{ticket.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Updated {formatRelativeTime(ticket.updatedAtMs)}
                  </span>
                  {ticket.attachmentUrl && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="w-3 h-3" />
                        Attachment
                      </span>
                    </>
                  )}
                </div>

                <h3 className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 truncate">
                  {ticket.title}
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                  {ticket.description}
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <PriorityBadge priority={ticket.priority} />
                <StatusBadge status={ticket.status} />
                <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-400 ml-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {ticket.commentCount}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
