import React from 'react';
import { AlertOctagon, Clock, Inbox } from 'lucide-react';
import { formatDurationMinutes } from './Badges';
import type { Ticket } from '../types';

interface AnalyticsOverviewProps {
  tickets: Ticket[];
  onFilterHighPriority?: () => void;
  onFilterOpen?: () => void;
}

export function AnalyticsOverview({
  tickets,
  onFilterHighPriority,
  onFilterOpen,
}: AnalyticsOverviewProps) {
  const openTickets = tickets.filter((t) => t.status !== 'Resolved');
  const waitingCount = tickets.filter((t) => t.status === 'Waiting on Customer').length;
  const inProgressCount = tickets.filter((t) => t.status === 'In Progress').length;
  const unassignedCount = openTickets.filter((t) => !t.assigneeId).length;

  const resolvedWithTime = tickets.filter(
    (t) => t.status === 'Resolved' && t.resolutionMinutes > 0
  );
  const avgResolutionMinutes =
    resolvedWithTime.length > 0
      ? Math.round(
          resolvedWithTime.reduce((sum, t) => sum + t.resolutionMinutes, 0) /
            resolvedWithTime.length
        )
      : 0;

  const highPriorityOpen = openTickets.filter(
    (t) => t.priority === 'Urgent' || t.priority === 'High'
  );
  const urgentCount = openTickets.filter((t) => t.priority === 'Urgent').length;

  return (
    <section
      aria-label="Support operations overview"
      className="grid grid-cols-1 md:grid-cols-3 gap-4"
    >
      {/* Card 1: Open Tickets */}
      <button
        type="button"
        onClick={onFilterOpen}
        className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-[#E36821]/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E36821]"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Open Tickets
          </span>
          <Inbox className="w-4 h-4 text-[#E36821]" aria-hidden="true" />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="text-3xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {openTickets.length}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            of {tickets.length} total
          </span>
        </div>
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">{inProgressCount} in progress</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{waitingCount} waiting</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{unassignedCount} unassigned</span>
        </div>
      </button>

      {/* Card 2: Average Resolution Time */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Average Resolution Time
          </span>
          <Clock className="w-4 h-4 text-[#F68D1F]" aria-hidden="true" />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="text-3xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatDurationMinutes(avgResolutionMinutes)}
          </span>
          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            Target &lt; 4h
          </span>
        </div>
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">{resolvedWithTime.length} resolved tickets</span>
          <span aria-hidden="true">·</span>
          <span>SLA compliant</span>
        </div>
      </div>

      {/* Card 3: High-Priority Alerts */}
      <button
        type="button"
        onClick={onFilterHighPriority}
        className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-[#E36821]/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E36821]"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
            High-Priority Alerts
          </span>
          <AlertOctagon className="w-4 h-4 text-[#E36821]" aria-hidden="true" />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="text-3xl font-semibold tracking-tight font-mono tabular-nums text-[#E36821]">
            {highPriorityOpen.length}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {urgentCount} urgent
          </span>
        </div>
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Active High &amp; Urgent queue</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#E36821] font-medium">Filter queue</span>
        </div>
      </button>
    </section>
  );
}
