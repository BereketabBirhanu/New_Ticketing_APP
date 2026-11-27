import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CalendarRange,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import {
  formatDurationMinutes,
  PriorityBadge,
  StatusBadge,
} from './Badges';
import {
  FISCAL_YEAR_CONFIGS,
  FISCAL_YEAR_LABEL,
  FISCAL_YEARS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type FiscalQuarter,
  type FiscalYear,
  type Ticket,
} from '../types';

interface QuarterlyReportViewProps {
  tickets: Ticket[];
  initialFiscalYear?: FiscalYear;
  initialQuarter?: 'ALL' | FiscalQuarter;
  onSelectTicket: (ticket: Ticket) => void;
}

export function QuarterlyReportView({
  tickets,
  initialFiscalYear = FISCAL_YEAR_LABEL,
  initialQuarter = 'ALL',
  onSelectTicket,
}: QuarterlyReportViewProps) {
  const [selectedFiscalYear, setSelectedFiscalYear] =
    useState<FiscalYear>(initialFiscalYear);
  const [selectedQuarter, setSelectedQuarter] = useState<'ALL' | FiscalQuarter>(
    initialQuarter
  );

  useEffect(() => {
    setSelectedFiscalYear(initialFiscalYear);
  }, [initialFiscalYear]);

  useEffect(() => {
    setSelectedQuarter(initialQuarter);
  }, [initialQuarter]);

  const fyMeta = FISCAL_YEAR_CONFIGS[selectedFiscalYear];

  const fiscalYearTickets = useMemo(
    () => tickets.filter((t) => t.fiscalYear === selectedFiscalYear),
    [tickets, selectedFiscalYear]
  );

  // Metrics per quarter for the active Fiscal Year (Q1 starting July 1)
  const quarterlyStats = useMemo(() => {
    return fyMeta.quarters.map((qMeta) => {
      const qTickets = fiscalYearTickets.filter((t) => t.fiscalQuarter === qMeta.id);
      const resolved = qTickets.filter((t) => t.status === 'Resolved');
      const openActive = qTickets.length - resolved.length;
      const highUrgent = qTickets.filter(
        (t) => t.priority === 'High' || t.priority === 'Urgent'
      ).length;
      const resolutionRate =
        qTickets.length > 0 ? Math.round((resolved.length / qTickets.length) * 100) : 0;
      const resolvedWithDur = resolved.filter((t) => t.resolutionMinutes > 0);
      const avgResolutionMin =
        resolvedWithDur.length > 0
          ? Math.round(
              resolvedWithDur.reduce((acc, t) => acc + t.resolutionMinutes, 0) /
                resolvedWithDur.length
            )
          : 0;

      return {
        meta: qMeta,
        total: qTickets.length,
        openActive,
        resolved: resolved.length,
        highUrgent,
        resolutionRate,
        avgResolutionMin,
      };
    });
  }, [fyMeta, fiscalYearTickets]);

  const scopedTickets = useMemo(() => {
    if (selectedQuarter === 'ALL') return fiscalYearTickets;
    return fiscalYearTickets.filter((t) => t.fiscalQuarter === selectedQuarter);
  }, [fiscalYearTickets, selectedQuarter]);

  const scopedSummary = useMemo(() => {
    const total = scopedTickets.length;
    const resolved = scopedTickets.filter((t) => t.status === 'Resolved');
    const rate = total > 0 ? Math.round((resolved.length / total) * 100) : 0;
    const highUrgent = scopedTickets.filter(
      (t) => t.priority === 'High' || t.priority === 'Urgent'
    ).length;
    const withDur = resolved.filter((t) => t.resolutionMinutes > 0);
    const avgMin =
      withDur.length > 0
        ? Math.round(
            withDur.reduce((sum, t) => sum + t.resolutionMinutes, 0) / withDur.length
          )
        : 0;
    return { total, resolvedCount: resolved.length, rate, highUrgent, avgMin };
  }, [scopedTickets]);

  const categoryBreakdown = useMemo(() => {
    const denom = Math.max(scopedTickets.length, 1);
    return TICKET_CATEGORIES.map((category) => {
      const count = scopedTickets.filter((t) => t.category === category).length;
      return { category, count, pct: Math.round((count / denom) * 100) };
    });
  }, [scopedTickets]);

  const priorityBreakdown = useMemo(() => {
    const denom = Math.max(scopedTickets.length, 1);
    return TICKET_PRIORITIES.map((priority) => {
      const count = scopedTickets.filter((t) => t.priority === priority).length;
      return { priority, count, pct: Math.round((count / denom) * 100) };
    });
  }, [scopedTickets]);

  const maxQuarterTotal = Math.max(...quarterlyStats.map((q) => q.total), 1);

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows: string[] = [
      `Deskline Support & IT Ticketing Report — ${fyMeta.fullLabel} (Q1 Starting ${fyMeta.startDateLabel})`,
      `Scope,${selectedQuarter === 'ALL' ? 'All Quarters (Q1–Q4)' : `${selectedQuarter} ${fyMeta.shortLabel}`}`,
      '',
      'Quarterly Summary',
      [
        'Quarter',
        'Fiscal Period',
        'Total Tickets',
        'Open/Active',
        'Resolved',
        'Resolution Rate %',
        'High/Urgent',
        'Avg Resolution (min)',
      ]
        .map(esc)
        .join(','),
      ...quarterlyStats.map((q) =>
        [
          q.meta.label,
          q.meta.fullRange,
          q.total,
          q.openActive,
          q.resolved,
          `${q.resolutionRate}%`,
          q.highUrgent,
          q.avgResolutionMin,
        ]
          .map(esc)
          .join(',')
      ),
      '',
      'Ticket Register',
      [
        'Ticket ID',
        'Fiscal Period',
        'Subject',
        'Category',
        'Priority',
        'Status',
        'Requester',
        'Assignee',
        'Resolution Minutes',
      ]
        .map(esc)
        .join(','),
      ...scopedTickets.map((t) =>
        [
          t.ticketKey,
          `${t.fiscalQuarter} FY${t.fiscalYear}`,
          t.title,
          t.category,
          t.priority,
          t.status,
          t.requesterName,
          t.assigneeName || 'Unassigned',
          t.resolutionMinutes,
        ]
          .map(esc)
          .join(',')
      ),
    ];

    // UTF-8 BOM ensures Excel opens accented names cleanly
    const blob = new Blob(['\uFEFF' + rows.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deskline-fy${selectedFiscalYear}-${selectedQuarter.toLowerCase()}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeQuarterMeta =
    selectedQuarter === 'ALL'
      ? null
      : fyMeta.quarters.find((q) => q.id === selectedQuarter) || null;

  return (
    <div className="space-y-6">
      {/* Header + Fiscal Year Switcher + Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#E36821] mb-1">
            <CalendarRange className="w-3.5 h-3.5" />
            <span>
              {fyMeta.fullLabel} · Q1 Begins {fyMeta.startDateLabel}
            </span>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Quarterly Support &amp; SLA Report
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {activeQuarterMeta
              ? `${activeQuarterMeta.label}: ${activeQuarterMeta.fullRange}`
              : `Full Fiscal Year Coverage: ${fyMeta.fullPeriod} (Q1–Q4)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#cc5918] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Fiscal Year Switcher Strip (5 Fiscal Years: FY26–27 through FY30–31) */}
      <div
        role="group"
        aria-label="Select fiscal year"
        className="flex items-center gap-1.5 p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto"
      >
        <span className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
          Fiscal Year
        </span>
        {FISCAL_YEARS.map((fy) => {
          const cfg = FISCAL_YEAR_CONFIGS[fy];
          const count = tickets.filter((t) => t.fiscalYear === fy).length;
          const active = selectedFiscalYear === fy;
          return (
            <button
              key={fy}
              type="button"
              onClick={() => {
                setSelectedFiscalYear(fy);
                setSelectedQuarter('ALL');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#E36821] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {cfg.shortLabel}
              <span className="ml-1 font-mono tabular-nums opacity-85">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Interactive Quarter Selector Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setSelectedQuarter('ALL')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedQuarter === 'ALL'
              ? 'bg-[#E36821] text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Full {fyMeta.shortLabel}
          <span className="ml-1.5 font-mono tabular-nums opacity-85">
            ({fiscalYearTickets.length})
          </span>
        </button>
        {quarterlyStats.map((q) => {
          const active = selectedQuarter === q.meta.id;
          return (
            <button
              key={q.meta.id}
              type="button"
              onClick={() => setSelectedQuarter(q.meta.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#E36821] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>{q.meta.id}</span>
              <span className="ml-1 opacity-75">· {q.meta.shortRange}</span>
              <span className="ml-1.5 font-mono tabular-nums opacity-85">({q.total})</span>
            </button>
          );
        })}
      </div>

      {/* KPI Strip for Selected Scope */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Total Tickets</span>
            <FileSpreadsheet className="w-4 h-4 text-[#E36821]" />
          </div>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {scopedSummary.total}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {selectedQuarter === 'ALL'
              ? `Across Q1–Q4 ${fyMeta.shortLabel}`
              : `${selectedQuarter} ${fyMeta.shortLabel}`}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Resolution Rate</span>
            <CheckCircle2 className="w-4 h-4 text-[#F68D1F]" />
          </div>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {scopedSummary.rate}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {scopedSummary.resolvedCount} of {scopedSummary.total} resolved
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Avg Resolution Time</span>
            <Clock className="w-4 h-4 text-[#E36821]" />
          </div>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatDurationMinutes(scopedSummary.avgMin)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            SLA benchmark: 4h 00m
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>High &amp; Urgent Cases</span>
            <AlertOctagon className="w-4 h-4 text-red-600 dark:text-red-400" />
          </div>
          <div className="text-3xl font-semibold font-mono tabular-nums text-[#E36821]">
            {scopedSummary.highUrgent}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Escalation-tier volume
          </div>
        </div>
      </div>

      {/* Visual Q1–Q4 Chart + Category/Priority Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Q1-Q4 Comparison Bar Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {fyMeta.fullLabel} Quarterly Volume (Q1–Q4)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any quarter to focus the report breakdown
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#E36821]" />
                Total
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#F68D1F]" />
                Resolved
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-4 items-end h-52 pt-4">
            {quarterlyStats.map((q) => {
              const totalH =
                q.total > 0
                  ? Math.max(10, Math.round((q.total / maxQuarterTotal) * 100))
                  : 4;
              const resolvedH =
                q.resolved > 0
                  ? Math.max(10, Math.round((q.resolved / maxQuarterTotal) * 100))
                  : 0;
              const isSelected = selectedQuarter === q.meta.id;

              return (
                <button
                  key={q.meta.id}
                  type="button"
                  onClick={() =>
                    setSelectedQuarter(isSelected ? 'ALL' : q.meta.id)
                  }
                  className={`flex flex-col items-center h-full justify-end p-2 rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#FFF4EC] dark:bg-[#E36821]/15 ring-1 ring-[#E36821]/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-end justify-center gap-2 w-full flex-1 pb-2">
                    <div className="flex flex-col items-center justify-end h-full w-7">
                      <span className="text-[11px] font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {q.total}
                      </span>
                      <div
                        className={`w-full rounded-t-md transition-all duration-300 ${
                          q.total > 0 ? 'bg-[#E36821]' : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                        style={{ height: `${totalH}%` }}
                      />
                    </div>
                    <div className="flex flex-col items-center justify-end h-full w-7">
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mb-1">
                        {q.resolved}
                      </span>
                      <div
                        className="w-full rounded-t-md bg-[#F68D1F] transition-all duration-300"
                        style={{ height: `${resolvedH}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {q.meta.id}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {q.meta.shortRange}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category & Priority Mix */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Domain &amp; Severity Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribution for{' '}
              {selectedQuarter === 'ALL'
                ? fyMeta.fullLabel
                : `${selectedQuarter} ${fyMeta.shortLabel}`}
            </p>
          </div>

          <div className="space-y-3">
            {categoryBreakdown.map((c) => (
              <div key={c.category}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {c.category}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {c.count} ({c.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#E36821]"
                    style={{ width: `${c.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-4 gap-2">
            {priorityBreakdown.map((p) => (
              <div key={p.priority} className="text-center">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {p.priority}
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {p.count}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#E36821]">
                  {p.pct}%
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quarter-by-Quarter Summary Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {fyMeta.fullLabel} Quarterly Performance Summary
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">Quarter</th>
                <th className="py-3 px-4">Fiscal Period</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Active</th>
                <th className="py-3 px-4 text-right">Resolved</th>
                <th className="py-3 px-4 text-right">Resolution %</th>
                <th className="py-3 px-4 text-right">High / Urgent</th>
                <th className="py-3 px-6 text-right">Avg Resolution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {quarterlyStats.map((q) => (
                <tr
                  key={q.meta.id}
                  onClick={() =>
                    setSelectedQuarter(selectedQuarter === q.meta.id ? 'ALL' : q.meta.id)
                  }
                  className={`cursor-pointer transition-colors ${
                    selectedQuarter === q.meta.id
                      ? 'bg-[#FFF4EC]/80 dark:bg-[#E36821]/15'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-3 px-6 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {q.meta.label}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {q.meta.fullRange}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {q.total}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {q.openActive}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {q.resolved}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E36821] font-medium">
                    {q.resolutionRate}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {q.highUrgent}
                  </td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {formatDurationMinutes(q.avgResolutionMin)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ticket Audit Register for Selected Scope */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Ticket Audit Register ({scopedTickets.length})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click any ticket to inspect full audit history
          </span>
        </div>
        {scopedTickets.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No tickets recorded for{' '}
            {selectedQuarter === 'ALL'
              ? fyMeta.fullLabel
              : `${selectedQuarter} ${fyMeta.shortLabel}`}
            .
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-6 pr-3">ID</th>
                  <th className="py-3 px-3">Quarter</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Assignee</th>
                  <th className="py-3 pl-3 pr-6 text-right">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {scopedTickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onSelectTicket(t)}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3 pl-6 pr-3 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {t.ticketKey}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs font-medium text-[#E36821] whitespace-nowrap">
                      {t.fiscalQuarter} {fyMeta.shortLabel}
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {t.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t.category} · {t.requesterName}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {t.assigneeName || 'Unassigned'}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDurationMinutes(t.resolutionMinutes)}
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
