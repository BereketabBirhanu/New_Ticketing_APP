import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Clock,
  Inbox,
  Plus,
  Ticket as TicketIcon,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  formatDurationMinutes,
  formatRelativeTime,
  PriorityBadge,
  StatusBadge,
  UserAvatar,
} from './Badges';
import {
  FISCAL_YEAR_CONFIGS,
  FISCAL_YEAR_LABEL,
  FISCAL_YEARS,
  getShortFiscalYearLabel,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  type FiscalQuarter,
  type FiscalYear,
  type ManagedUser,
  type SupportAgent,
  type Ticket,
  type UserRole,
} from '../types';

interface DashboardViewProps {
  tickets: Ticket[];
  myTickets: Ticket[];
  agents: SupportAgent[];
  managedUsers: ManagedUser[];
  viewerRole: UserRole;
  viewerName: string;
  viewerUid: string;
  onSelectTicket: (ticket: Ticket) => void;
  onAssignTicket?: (ticket: Ticket) => void;
  onOpenQueue: (preset?: {
    status?: string;
    priority?: string;
    quarter?: string;
    fiscalYear?: string;
    assignee?: string;
  }) => void;
  onOpenReports: (quarter?: FiscalQuarter, fiscalYear?: FiscalYear) => void;
  onOpenTeam: () => void;
  onOpenNewTicket: () => void;
  onOpenMyTickets: () => void;
}

const PRIORITY_RANK: Record<string, number> = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

export function DashboardView({
  tickets,
  myTickets,
  agents,
  managedUsers,
  viewerRole,
  viewerName,
  viewerUid,
  onSelectTicket,
  onAssignTicket,
  onOpenQueue,
  onOpenReports,
  onOpenTeam,
  onOpenNewTicket,
  onOpenMyTickets,
}: DashboardViewProps) {
  const isAdmin = viewerRole === 'admin';
  const isAssigner = viewerRole === 'assigner';
  const isOfficer = viewerRole === 'officer';
  const isAuditor = viewerRole === 'auditor';
  const isClient = viewerRole === 'client';
  const canAssign = isAdmin || isAssigner;
  const canCreate = isAdmin || isAssigner || isClient;
  const canViewReports = isAdmin || isAssigner || isAuditor;
  const canViewTeam = isAdmin || isAuditor;
  const [selectedFiscalYear, setSelectedFiscalYear] =
    useState<FiscalYear>(FISCAL_YEAR_LABEL);
  const activeFyMeta = FISCAL_YEAR_CONFIGS[selectedFiscalYear];

  // Operational Metrics (Admin & Auditor)
  const opsMetrics = useMemo(() => {
    const total = tickets.length;
    const activeTickets = tickets.filter((t) => t.status !== 'Resolved');
    const resolvedTickets = tickets.filter((t) => t.status === 'Resolved');
    const highUrgentActive = activeTickets.filter(
      (t) => t.priority === 'High' || t.priority === 'Urgent'
    );
    const unassignedActive = activeTickets.filter((t) => !t.assigneeId);

    const resolvedWithTime = resolvedTickets.filter((t) => t.resolutionMinutes > 0);
    const avgResolutionMin =
      resolvedWithTime.length > 0
        ? Math.round(
            resolvedWithTime.reduce((sum, t) => sum + t.resolutionMinutes, 0) /
              resolvedWithTime.length
          )
        : 0;
    const resolutionRate = total > 0 ? Math.round((resolvedTickets.length / total) * 100) : 0;

    return {
      total,
      activeCount: activeTickets.length,
      resolvedCount: resolvedTickets.length,
      highUrgentCount: highUrgentActive.length,
      unassignedCount: unassignedActive.length,
      avgResolutionMin,
      resolutionRate,
    };
  }, [tickets]);

  // Quarterly Pulse for Selected Fiscal Year (FY26-27 through FY30-31, Q1 starting July)
  const quarterBars = useMemo(() => {
    const fyTickets = tickets.filter((t) => t.fiscalYear === selectedFiscalYear);
    const data = activeFyMeta.quarters.map((q) => {
      const qTickets = fyTickets.filter((t) => t.fiscalQuarter === q.id);
      const resolved = qTickets.filter((t) => t.status === 'Resolved').length;
      const active = qTickets.length - resolved;
      return {
        ...q,
        total: qTickets.length,
        active,
        resolved,
      };
    });
    const maxTotal = Math.max(1, ...data.map((d) => d.total));
    return { data, maxTotal };
  }, [tickets, selectedFiscalYear, activeFyMeta]);

  // Status Distribution
  const statusBreakdown = useMemo(() => {
    const total = Math.max(1, tickets.length);
    return TICKET_STATUSES.map((status) => {
      const count = tickets.filter((t) => t.status === status).length;
      return {
        status,
        count,
        pct: Math.round((count / total) * 100),
      };
    });
  }, [tickets]);

  // Category Distribution
  const categoryBreakdown = useMemo(() => {
    const total = Math.max(1, tickets.length);
    return TICKET_CATEGORIES.map((category) => {
      const count = tickets.filter((t) => t.category === category).length;
      return {
        category,
        count,
        pct: Math.round((count / total) * 100),
      };
    }).sort((a, b) => b.count - a.count);
  }, [tickets]);

  // Admin Workload
  const workloadRows = useMemo(() => {
    const rows = agents.map((agent) => {
      const active = tickets.filter(
        (t) => t.assigneeId === agent.uid && t.status !== 'Resolved'
      ).length;
      const resolved = tickets.filter(
        (t) => t.assigneeId === agent.uid && t.status === 'Resolved'
      ).length;
      return { agent, active, resolved };
    });
    const maxActive = Math.max(1, ...rows.map((r) => r.active));
    return { rows, maxActive };
  }, [agents, tickets]);

  // Role Counts
  const roleCounts = useMemo(() => {
    return {
      admin: managedUsers.filter((u) => u.role === 'admin').length,
      assigner: managedUsers.filter((u) => u.role === 'assigner').length,
      officer: managedUsers.filter((u) => u.role === 'officer').length,
      client: managedUsers.filter((u) => u.role === 'client').length,
      auditor: managedUsers.filter((u) => u.role === 'auditor').length,
    };
  }, [managedUsers]);

  // Priority / Needs Attention Queue (Top 6 active tickets ranked by priority & unassigned)
  const attentionTickets = useMemo(() => {
    return [...tickets]
      .filter((t) => t.status !== 'Resolved')
      .sort((a, b) => {
        const prioDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
        if (prioDiff !== 0) return prioDiff;
        const unassignedDiff = Number(!b.assigneeId) - Number(!a.assigneeId);
        if (unassignedDiff !== 0) return unassignedDiff;
        return b.updatedAtMs - a.updatedAtMs;
      })
      .slice(0, 6);
  }, [tickets]);

  // --------------------------------------------------------------------------
  // Client Dashboard View
  // --------------------------------------------------------------------------
  if (isClient) {
    const clientOpen = myTickets.filter(
      (t) => t.status === 'Open' || t.status === 'In Progress'
    ).length;
    const clientWaiting = myTickets.filter(
      (t) => t.status === 'Waiting on Customer'
    ).length;
    const clientResolved = myTickets.filter((t) => t.status === 'Resolved').length;
    const recentClientTickets = [...myTickets]
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, 6);

    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Welcome back, {viewerName.split(' ')[0]}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Track your open support requests, reply to support admins, or open a new ticket.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenMyTickets}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#E36821] dark:text-[#F68D1F] hover:underline cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            View all my tickets
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Client KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Requests
              </span>
              <TicketIcon className="w-4 h-4 text-[#E36821]" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {myTickets.length}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              FY26–27 to FY30–31
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active &amp; In Progress
              </span>
              <Inbox className="w-4 h-4 text-[#F68D1F]" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {clientOpen}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Being handled by support
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Waiting on You
              </span>
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {clientWaiting}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Reply needed to proceed
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Resolved
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {clientResolved}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Completed requests
            </div>
          </div>
        </div>

        {/* Recent Client Tickets */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Support Requests
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any ticket to view status updates or reply to your assigned admin.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewTicket}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#E36821] text-white hover:bg-[#CC5A19] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Submit Ticket
            </button>
          </div>

          {recentClientTickets.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                You have not submitted any support tickets yet.
              </p>
              <button
                type="button"
                onClick={onOpenNewTicket}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#E36821] text-white hover:bg-[#CC5A19] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Submit First Ticket
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">Ticket</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Priority</th>
                    <th className="py-2.5 px-5 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {recentClientTickets.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => onSelectTicket(t)}
                      className="hover:bg-[#FFF5EE]/60 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {t.ticketKey}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-md">
                          {t.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {t.category} · {t.fiscalQuarter} {getShortFiscalYearLabel(t.fiscalYear)}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatRelativeTime(t.updatedAtMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Executive Operations Dashboard (Admin & Auditor)
  // --------------------------------------------------------------------------
  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isAuditor
              ? 'Audit & Operations Dashboard'
              : isAssigner
                ? 'Ticket Assignment Dashboard'
                : isOfficer
                  ? 'Officer Task Dashboard'
                  : 'Operations Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Multi-year (FY26–27 through FY30–31) ticket health, admin capacity, and priority queue overview.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() =>
              onOpenQueue(isOfficer ? { assignee: viewerUid, status: 'Active' } : undefined)
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#E36821]/50 hover:text-[#E36821] dark:hover:text-[#F68D1F] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Inbox className="w-3.5 h-3.5" />
            {isOfficer ? 'My Assigned Tasks' : 'Open Queue'}
          </button>
          {canViewReports && (
            <button
              type="button"
              onClick={() => onOpenReports(undefined, selectedFiscalYear)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#E36821] text-white hover:bg-[#CC5A19] transition-colors cursor-pointer whitespace-nowrap"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              Quarterly Report
            </button>
          )}
        </div>
      </div>

      {/* 4-Card KPI Strip (Single Elevation) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onOpenQueue({ status: 'All', priority: 'All' })}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#E36821]/50 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Tickets
            </span>
            <TicketIcon className="w-4 h-4 text-[#E36821]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {opsMetrics.total}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {opsMetrics.resolvedCount} resolved · {opsMetrics.resolutionRate}% closure rate
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenQueue({ status: 'Active', priority: 'All' })}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#E36821]/50 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Queue
            </span>
            <Inbox className="w-4 h-4 text-[#F68D1F]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {opsMetrics.activeCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {opsMetrics.unassignedCount} unassigned awaiting owner
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenQueue({ status: 'Active', priority: 'HighUrgent' })}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#E36821]/50 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              High &amp; Urgent Alerts
            </span>
            <AlertTriangle className="w-4 h-4 text-[#E36821]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#E36821] dark:text-[#F68D1F]">
            {opsMetrics.highUrgentCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active escalated incidents
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            canViewReports
              ? onOpenReports(undefined, selectedFiscalYear)
              : onOpenQueue({ status: 'Resolved', assignee: isOfficer ? viewerUid : 'All' })
          }
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#E36821]/50 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Avg Resolution Time
            </span>
            <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {opsMetrics.avgResolutionMin > 0
              ? formatDurationMinutes(opsMetrics.avgResolutionMin)
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across all closed tickets
          </div>
        </button>
      </div>

      {/* Middle 12-Col Row: Multi-Year Quarterly Pulse + Team Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Quarterly Pulse with 5-Year Toggle (7 cols) */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {activeFyMeta.fullLabel} Quarterly Volume (Q1 Starts July)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {canViewReports
                      ? 'Click any quarter to inspect full audit metrics and export CSV.'
                      : 'Click any quarter to filter tickets in that fiscal period.'}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#E36821]" />
                    Active
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#F68D1F]/70" />
                    Resolved
                  </span>
                </div>
              </div>

              <div
                role="group"
                aria-label="Toggle dashboard fiscal year"
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#FAF8F6] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full self-start"
              >
                {FISCAL_YEARS.map((fy) => (
                  <button
                    key={fy}
                    type="button"
                    onClick={() => setSelectedFiscalYear(fy)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedFiscalYear === fy
                        ? 'bg-[#E36821] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {FISCAL_YEAR_CONFIGS[fy].shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Quarterly Columns */}
            <div className="mt-6 grid grid-cols-4 gap-3 sm:gap-4 items-end h-44">
              {quarterBars.data.map((q) => {
                const totalHeightPct = Math.max(12, Math.round((q.total / quarterBars.maxTotal) * 100));
                const activeSharePct = q.total > 0 ? Math.round((q.active / q.total) * 100) : 0;
                const resolvedSharePct = 100 - activeSharePct;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() =>
                      canViewReports
                        ? onOpenReports(q.id, selectedFiscalYear)
                        : onOpenQueue({
                            quarter: q.id,
                            fiscalYear: selectedFiscalYear,
                            assignee: isOfficer ? viewerUid : 'All',
                          })
                    }
                    className="group flex flex-col items-center h-full justify-end cursor-pointer focus:outline-none"
                  >
                    <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 mb-1.5">
                      {q.total}
                    </div>
                    <div
                      className="w-full max-w-[72px] rounded-t-lg overflow-hidden flex flex-col justify-end transition-transform group-hover:-translate-y-0.5"
                      style={{ height: `${totalHeightPct}%` }}
                    >
                      {q.resolved > 0 && (
                        <div
                          className="w-full bg-[#F68D1F]/70 dark:bg-[#F68D1F]/60"
                          style={{ height: `${resolvedSharePct}%` }}
                        />
                      )}
                      {q.active > 0 && (
                        <div
                          className="w-full bg-[#E36821]"
                          style={{ height: `${activeSharePct}%` }}
                        />
                      )}
                      {q.total === 0 && (
                        <div className="w-full h-full bg-slate-100 dark:bg-slate-800" />
                      )}
                    </div>
                    <div className="mt-2.5 text-center">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#E36821] dark:group-hover:text-[#F68D1F] transition-colors">
                        {q.id}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {q.shortRange}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Status Strip */}
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {statusBreakdown.map((item) => (
              <button
                key={item.status}
                type="button"
                onClick={() => onOpenQueue({ status: item.status })}
                className="text-left group cursor-pointer"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400 group-hover:text-[#E36821] dark:group-hover:text-[#F68D1F] transition-colors truncate">
                  {item.status}
                </div>
                <div className="mt-0.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.count}
                  </span>
                  <span className="text-[11px] text-slate-400">{item.pct}%</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Team Workload & Role Directory Summary (5 cols) */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Support Admin Workload
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Active assignments across team members
                </p>
              </div>
              {canViewTeam && (
                <button
                  type="button"
                  onClick={onOpenTeam}
                  className="text-xs font-medium text-[#E36821] dark:text-[#F68D1F] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {isAuditor ? 'View directory' : 'Manage roles'}
                </button>
              )}
            </div>

            <div className="mt-5 space-y-3.5">
              {workloadRows.rows.map(({ agent, active, resolved }) => {
                const widthPct = Math.max(
                  active > 0 ? 12 : 0,
                  Math.round((active / workloadRows.maxActive) * 100)
                );
                return (
                  <button
                    key={agent.uid}
                    type="button"
                    onClick={() => onOpenQueue({ assignee: agent.uid })}
                    className="w-full text-left group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          name={agent.displayName}
                          avatarUrl={agent.avatarUrl}
                          size="xs"
                        />
                        <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-[#E36821] dark:group-hover:text-[#F68D1F] truncate transition-colors">
                          {agent.displayName}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                        {active} active · {resolved} closed
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#E36821] to-[#F68D1F]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}

              {opsMetrics.unassignedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenQueue({ assignee: 'Unassigned', status: 'Active' })}
                  className="w-full flex items-center justify-between pt-2 text-xs text-[#E36821] dark:text-[#F68D1F] hover:underline cursor-pointer"
                >
                  <span>Unassigned active tickets</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {opsMetrics.unassignedCount}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Workspace Role Summary */}
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Users className="w-3.5 h-3.5 text-[#E36821]" />
              <span>Workspace Roles</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
              <span>{roleCounts.admin} Admin</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>{roleCounts.assigner} Assigner</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>{roleCounts.officer} Officer</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>{roleCounts.client} Client</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>{roleCounts.auditor} Auditor</span>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 12-Col Row: Priority Attention Table + Category Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Priority & Needs Attention Table (8 cols) */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Priority Queue &amp; Fast Assignment
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Highest-priority active tickets ordered by urgency and unassigned status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenQueue({ status: 'Active' })}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#E36821] dark:text-[#F68D1F] hover:underline cursor-pointer whitespace-nowrap"
            >
              View full queue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {attentionTickets.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              All tickets are currently resolved.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">ID</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Priority</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Assignee</th>
                    {canAssign && <th className="py-2.5 px-5 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {attentionTickets.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => onSelectTicket(t)}
                      className="hover:bg-[#FFF5EE]/60 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {t.ticketKey}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                          {t.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {t.requesterName} · {t.fiscalQuarter} {getShortFiscalYearLabel(t.fiscalYear)}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {t.assigneeName ? (
                          t.assigneeName
                        ) : (
                          <span className="text-[#E36821] dark:text-[#F68D1F] font-medium">
                            Unassigned
                          </span>
                        )}
                      </td>
                      {canAssign && (
                        <td
                          className="py-3 px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onAssignTicket?.(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-[#E36821]/40 text-[#E36821] dark:text-[#F68D1F] hover:bg-[#E36821] hover:text-white transition-colors cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            {t.assigneeId ? 'Reassign' : 'Assign'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Category Mix (4 cols) */}
        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Volume by Category
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Distribution across IT &amp; customer support lines
          </p>

          <div className="mt-5 space-y-4">
            {categoryBreakdown.map((item) => (
              <div key={item.category}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {item.category}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.count} ({item.pct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#E36821]"
                    style={{ width: `${Math.max(item.count > 0 ? 8 : 0, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            {canViewTeam && (
              <button
                type="button"
                onClick={onOpenTeam}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#E36821]/50 hover:text-[#E36821] dark:hover:text-[#F68D1F] transition-colors cursor-pointer"
              >
                <span>{isAuditor ? 'View Users & Roles Directory' : 'Add User or Update Roles'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {isOfficer && (
              <button
                type="button"
                onClick={() => onOpenQueue({ assignee: viewerUid, status: 'Active' })}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#E36821]/50 hover:text-[#E36821] dark:hover:text-[#F68D1F] transition-colors cursor-pointer"
              >
                <span>Open My Assigned Tasks</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={onOpenNewTicket}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#E36821]/50 hover:text-[#E36821] dark:hover:text-[#F68D1F] transition-colors cursor-pointer"
              >
                <span>Create Ticket with AI Triage</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
