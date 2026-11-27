import React, { useMemo, useState } from 'react';
import { ArrowUpDown, MessageSquare, Paperclip, UserPlus } from 'lucide-react';
import {
  formatRelativeTime,
  PriorityBadge,
  StatusBadge,
  UserAvatar,
} from './Badges';
import { getShortFiscalYearLabel, type SupportAgent, type Ticket } from '../types';

interface AgentListViewProps {
  tickets: Ticket[];
  agents: SupportAgent[];
  readOnly?: boolean;
  onSelectTicket: (ticket: Ticket) => void;
  onAssignTicket?: (ticket: Ticket) => void;
}

const PRIORITY_WEIGHT: Record<string, number> = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

type SortField = 'updated' | 'priority' | 'key';

export function AgentListView({
  tickets,
  agents,
  readOnly = false,
  onSelectTicket,
  onAssignTicket,
}: AgentListViewProps) {
  const [sortField, setSortField] = useState<SortField>('updated');
  const [sortAsc, setSortAsc] = useState(false);

  const agentById = useMemo(
    () => new Map(agents.map((a) => [a.uid, a])),
    [agents]
  );

  const sortedTickets = useMemo(() => {
    const copy = [...tickets];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'priority') {
        cmp = (PRIORITY_WEIGHT[a.priority] || 0) - (PRIORITY_WEIGHT[b.priority] || 0);
      } else if (sortField === 'key') {
        cmp = a.ticketKey.localeCompare(b.ticketKey);
      } else {
        cmp = a.updatedAtMs - b.updatedAtMs;
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [tickets, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  if (sortedTickets.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          No matching tickets
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Adjust your search query or filter criteria to see more support tickets.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
              <th className="py-3 pl-5 pr-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('key')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                >
                  ID
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3">Ticket</th>
              <th className="py-3 px-3 whitespace-nowrap">FY Quarter</th>
              <th className="py-3 px-3 whitespace-nowrap">Status</th>
              <th className="py-3 px-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('priority')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                >
                  Priority
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3 whitespace-nowrap">Assignee</th>
              <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('updated')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                >
                  Updated
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
            {sortedTickets.map((ticket) => {
              const assignee = ticket.assigneeId
                ? agentById.get(ticket.assigneeId)
                : undefined;

              return (
                <tr
                  key={ticket.id}
                  onClick={() => onSelectTicket(ticket)}
                  className="hover:bg-[#FFF9F5] dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <td className="py-3 pl-5 pr-3 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {ticket.ticketKey}
                  </td>
                  <td className="py-3 px-3 max-w-md">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {ticket.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className="truncate">{ticket.requesterName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ticket.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <MessageSquare className="w-3 h-3" />
                        {ticket.commentCount}
                      </span>
                      {ticket.attachmentUrl && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="w-3 h-3" />
                            File
                          </span>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs font-medium text-[#E36821] whitespace-nowrap">
                    {ticket.fiscalQuarter} {getShortFiscalYearLabel(ticket.fiscalYear)}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <StatusBadge status={ticket.status} />
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <PriorityBadge priority={ticket.priority} />
                  </td>
                  <td
                    className="py-3 px-3 whitespace-nowrap"
                    onClick={(e) => {
                      if (!readOnly && onAssignTicket) {
                        e.stopPropagation();
                        onAssignTicket(ticket);
                      }
                    }}
                  >
                    {ticket.assigneeName ? (
                      <button
                        type="button"
                        disabled={readOnly || !onAssignTicket}
                        className={`flex items-center gap-2 rounded-md px-1.5 py-1 -ml-1.5 ${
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
                        <span className="text-xs text-slate-700 dark:text-slate-300">
                          {ticket.assigneeName}
                        </span>
                      </button>
                    ) : !readOnly && onAssignTicket ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-[#E36821]/30 text-[#E36821] bg-[#FFF4EC] hover:bg-[#FDE6D6] dark:bg-[#E36821]/15 dark:text-[#F68D1F] transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Assign
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        Unassigned
                      </span>
                    )}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatRelativeTime(ticket.updatedAtMs)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
