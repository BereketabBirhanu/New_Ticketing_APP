import React from 'react';
import { AnalyticsOverview } from './AnalyticsOverview';
import { formatDurationMinutes, UserAvatar } from './Badges';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type SupportAgent,
  type Ticket,
} from '../types';

interface AnalyticsViewProps {
  tickets: Ticket[];
  agents: SupportAgent[];
}

export function AnalyticsView({ tickets, agents }: AnalyticsViewProps) {
  const total = Math.max(tickets.length, 1);

  const byCategory = TICKET_CATEGORIES.map((category) => {
    const list = tickets.filter((t) => t.category === category);
    return {
      category,
      count: list.length,
      open: list.filter((t) => t.status !== 'Resolved').length,
      pct: Math.round((list.length / total) * 100),
    };
  });

  const byPriority = TICKET_PRIORITIES.map((priority) => {
    const count = tickets.filter((t) => t.priority === priority).length;
    return {
      priority,
      count,
      pct: Math.round((count / total) * 100),
    };
  });

  const byStatus = TICKET_STATUSES.map((status) => {
    const count = tickets.filter((t) => t.status === status).length;
    return {
      status,
      count,
      pct: Math.round((count / total) * 100),
    };
  });

  const agentMetrics = agents.map((agent) => {
    const assigned = tickets.filter((t) => t.assigneeId === agent.uid);
    const active = assigned.filter((t) => t.status !== 'Resolved').length;
    const resolved = assigned.filter((t) => t.status === 'Resolved');
    const avgMin =
      resolved.length > 0
        ? Math.round(
            resolved.reduce((acc, t) => acc + t.resolutionMinutes, 0) / resolved.length
          )
        : 0;
    return { agent, total: assigned.length, active, resolved: resolved.length, avgMin };
  });

  const priorityBarColors: Record<string, string> = {
    Urgent: 'bg-red-600 dark:bg-red-500',
    High: 'bg-[#E36821]',
    Medium: 'bg-[#F68D1F]',
    Low: 'bg-slate-400 dark:bg-slate-500',
  };

  const statusBarColors: Record<string, string> = {
    Open: 'bg-[#E36821]',
    'In Progress': 'bg-[#F68D1F]',
    'Waiting on Customer': 'bg-slate-500 dark:bg-slate-400',
    Resolved: 'bg-emerald-600 dark:bg-emerald-500',
  };

  return (
    <div className="space-y-6">
      <AnalyticsOverview tickets={tickets} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Queue Distribution by Status
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Current lifecycle breakdown across all tracked tickets
          </p>
          <div className="space-y-4">
            {byStatus.map((row) => (
              <div key={row.status}>
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    {row.status}
                  </span>
                  <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                    {row.count} ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${statusBarColors[row.status]}`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Priority & Category Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Priority &amp; Category Mix
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Severity distribution and open volume by support domain
          </p>
          <div className="space-y-3.5 mb-6">
            {byPriority.map((row) => (
              <div key={row.priority} className="flex items-center gap-3">
                <span className="w-16 text-xs font-medium text-slate-600 dark:text-slate-400">
                  {row.priority}
                </span>
                <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${priorityBarColors[row.priority]}`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                  {row.count}
                </span>
              </div>
            ))}
          </div>
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {byCategory.map((c) => (
              <div key={c.category}>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {c.category}
                </div>
                <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {c.count}
                </div>
                <div className="text-[11px] text-[#E36821] tabular-nums">
                  {c.open} open
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Agent Workload Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Admin Workload &amp; Resolution Velocity
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">Admin</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4 text-right">Active Queue</th>
                <th className="py-3 px-4 text-right">Resolved</th>
                <th className="py-3 px-6 text-right">Avg Resolution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {agentMetrics.map((m) => (
                <tr
                  key={m.agent.uid}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3 px-6">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={m.agent.displayName}
                        avatarUrl={m.agent.avatarUrl}
                        size="sm"
                      />
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {m.agent.displayName}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {m.agent.title}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {m.active}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {m.resolved}
                  </td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {formatDurationMinutes(m.avgMin)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
