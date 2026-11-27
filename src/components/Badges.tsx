import React, { useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CircleDot,
  Clock,
  Eye,
  Loader2,
  Minus,
  Shield,
  User,
  UserCheck,
  Wrench,
} from 'lucide-react';
import {
  getQuartersForFiscalYear,
  type FiscalQuarter,
  type TicketPriority,
  type TicketStatus,
  type UserRole,
} from '../types';

const STATUS_STYLES: Record<
  TicketStatus,
  { classes: string; icon: React.ComponentType<{ className?: string }> }
> = {
  Open: {
    classes:
      'bg-[#FFF4EC] text-[#C25313] border-[#E36821]/30 dark:bg-[#E36821]/20 dark:text-[#F68D1F] dark:border-[#E36821]/40',
    icon: CircleDot,
  },
  'In Progress': {
    classes:
      'bg-[#FFF8EB] text-[#B8630B] border-[#F68D1F]/35 dark:bg-[#F68D1F]/20 dark:text-[#FBB052] dark:border-[#F68D1F]/40',
    icon: Loader2,
  },
  'Waiting on Customer': {
    classes:
      'bg-slate-100 text-slate-700 border-slate-300/80 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    icon: Clock,
  },
  Resolved: {
    classes:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
    icon: CheckCircle2,
  },
};

const PRIORITY_STYLES: Record<
  TicketPriority,
  { classes: string; icon: React.ComponentType<{ className?: string }> }
> = {
  Low: {
    classes:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    icon: ArrowDown,
  },
  Medium: {
    classes:
      'bg-[#FFF8EB] text-[#B8630B] border-[#F68D1F]/30 dark:bg-[#F68D1F]/15 dark:text-[#F68D1F] dark:border-[#F68D1F]/35',
    icon: Minus,
  },
  High: {
    classes:
      'bg-[#FFF1E8] text-[#C95414] border-[#E36821]/35 dark:bg-[#E36821]/20 dark:text-[#F68D1F] dark:border-[#E36821]/45',
    icon: ArrowUp,
  },
  Urgent: {
    classes:
      'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
    icon: AlertOctagon,
  },
};

const ROLE_STYLES: Record<
  UserRole,
  { label: string; classes: string; icon: React.ComponentType<{ className?: string }> }
> = {
  admin: {
    label: 'Administrator',
    classes:
      'bg-[#FFF4EC] text-[#C25313] border-[#E36821]/30 dark:bg-[#E36821]/20 dark:text-[#F68D1F] dark:border-[#E36821]/40',
    icon: Shield,
  },
  assigner: {
    label: 'Ticket Assigner',
    classes:
      'bg-[#FFF6E5] text-[#B35D06] border-[#F68D1F]/40 dark:bg-[#F68D1F]/20 dark:text-[#FBB052] dark:border-[#F68D1F]/45',
    icon: UserCheck,
  },
  officer: {
    label: 'Officer',
    classes:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
    icon: Wrench,
  },
  auditor: {
    label: 'Auditor',
    classes:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70',
    icon: Eye,
  },
  client: {
    label: 'Client',
    classes:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    icon: User,
  },
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.Open;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${cfg.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const cfg = PRIORITY_STYLES[priority] || PRIORITY_STYLES.Medium;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${cfg.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {priority}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const cfg = ROLE_STYLES[role] || ROLE_STYLES.client;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${cfg.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

export function formatQuarterLabel(q: FiscalQuarter, fiscalYear = '2026-2027'): string {
  const meta = getQuartersForFiscalYear(fiscalYear).find((item) => item.id === q);
  if (!meta) return q;
  return `${q} (${meta.shortRange.replace(' – ', '–')})`;
}

export function UserAvatar({
  name,
  avatarUrl,
  size = 'sm',
}: {
  name: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sizeCls =
    size === 'xs'
      ? 'w-5 h-5 text-[10px]'
      : size === 'md'
        ? 'w-9 h-9 text-xs'
        : 'w-6 h-6 text-[11px]';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeCls} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`${sizeCls} rounded-full inline-flex items-center justify-center font-semibold bg-[#FFF4EC] text-[#C25313] dark:bg-[#E36821]/25 dark:text-[#F68D1F] border border-[#E36821]/25 shrink-0`}
    >
      {initials || <AlertCircle className="w-3 h-3" />}
    </span>
  );
}

export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestampMs).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDurationMinutes(minutes: number): string {
  if (!minutes || minutes <= 0) return '—';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}
