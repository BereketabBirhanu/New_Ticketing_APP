import React, { useEffect, useState } from 'react';
import { Check, Loader2, Search, UserMinus, UserPlus, X } from 'lucide-react';
import { PriorityBadge, RoleBadge, StatusBadge, UserAvatar } from './Badges';
import {
  getShortFiscalYearLabel,
  type SupportAgent,
  type Ticket,
} from '../types';

interface AssignTicketModalProps {
  ticket: Ticket;
  agents: SupportAgent[];
  allTickets: Ticket[];
  onClose: () => void;
  onAssign: (assigneeId: string, assigneeName: string) => Promise<void>;
}

export function AssignTicketModal({
  ticket,
  agents,
  allTickets,
  onClose,
  onAssign,
}: AssignTicketModalProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(ticket.assigneeId);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeCountByUid = new Map<string, number>();
  for (const t of allTickets) {
    if (t.assigneeId && t.status !== 'Resolved') {
      activeCountByUid.set(t.assigneeId, (activeCountByUid.get(t.assigneeId) || 0) + 1);
    }
  }

  const filteredAgents = agents.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.displayName.toLowerCase().includes(q) || a.title.toLowerCase().includes(q)
    );
  });

  const handleConfirm = async () => {
    setSaving(true);
    try {
      const found = agents.find((a) => a.uid === selectedId);
      await onAssign(found ? found.uid : '', found ? found.displayName : '');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Assign ticket ${ticket.ticketKey}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#E36821]" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Assign Ticket
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ticket Summary */}
        <div className="px-5 py-3.5 bg-[#FFF9F5] dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-mono font-semibold text-[#E36821]">
              {ticket.ticketKey} · {ticket.fiscalQuarter}{' '}
              {getShortFiscalYearLabel(ticket.fiscalYear)}
            </span>
            <div className="flex items-center gap-1.5">
              <PriorityBadge priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
            </div>
          </div>
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
            {ticket.title}
          </p>
        </div>

        {/* Search & Agent List */}
        <div className="p-5 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search officers or administrators by name or title..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
            />
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-lg">
            {/* Unassigned Option */}
            <button
              type="button"
              onClick={() => setSelectedId('')}
              className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                selectedId === ''
                  ? 'bg-[#FFF4EC] dark:bg-[#E36821]/15'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                  <UserMinus className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Unassigned
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Return ticket to open triage pool
                  </div>
                </div>
              </div>
              {selectedId === '' && <Check className="w-4 h-4 text-[#E36821]" />}
            </button>

            {filteredAgents.map((agent) => {
              const active = activeCountByUid.get(agent.uid) || 0;
              const isSelected = selectedId === agent.uid;
              return (
                <button
                  key={agent.uid}
                  type="button"
                  onClick={() => setSelectedId(agent.uid)}
                  className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#FFF4EC] dark:bg-[#E36821]/15'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      name={agent.displayName}
                      avatarUrl={agent.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {agent.displayName}
                        </span>
                        {agent.role && <RoleBadge role={agent.role} />}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {agent.title} ·{' '}
                        <span className="font-mono tabular-nums">{active}</span> active
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[#E36821] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#cc5918] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Assignment
          </button>
        </div>
      </div>
    </div>
  );
}
