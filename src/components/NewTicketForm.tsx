import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { requestAiTriage, uploadAttachmentFile } from '../lib/api';
import { PriorityBadge } from './Badges';
import {
  BLUEPRINT_LIMITS,
  deriveFiscalQuarterFromDate,
  deriveFiscalYearFromDate,
  FISCAL_YEAR_CONFIGS,
  FISCAL_YEARS,
  getQuartersForFiscalYear,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type FiscalQuarter,
  type FiscalYear,
  type TicketCategory,
  type TicketPriority,
  type TriageSuggestion,
} from '../types';
import type { CreateTicketInput } from '../hooks/useTicketingStore';

interface NewTicketFormProps {
  isAuthenticated: boolean;
  onSubmitTicket: (input: CreateTicketInput) => Promise<void>;
  onCancel?: () => void;
}

const ALLOWED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
]);

export function NewTicketForm({
  isAuthenticated,
  onSubmitTicket,
  onCancel,
}: NewTicketFormProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('General');
  const [priority, setPriority] = useState<TicketPriority>('Medium');
  const [fiscalYear, setFiscalYear] = useState<FiscalYear>(() =>
    deriveFiscalYearFromDate()
  );
  const [fiscalQuarter, setFiscalQuarter] = useState<FiscalQuarter>(() =>
    deriveFiscalQuarterFromDate()
  );
  const activeQuarters = getQuartersForFiscalYear(fiscalYear);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [priorityTouched, setPriorityTouched] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string>('');
  const [fileError, setFileError] = useState<string | null>(null);

  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<TriageSuggestion | null>(null);
  const [appliedSuggestion, setAppliedSuggestion] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastTriagedTextRef = useRef<string>('');

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  useEffect(() => {
    const combined = `${title.trim()}::${description.trim()}`;
    if (description.trim().length < 35 || combined === lastTriagedTextRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      void runTriage(true);
    }, 1100);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description]);

  const runTriage = async (isAuto = false) => {
    if (title.trim().length < 2 && description.trim().length < 10) {
      if (!isAuto) {
        setTriageError('Enter a brief title or description first so AI can classify your ticket.');
      }
      return;
    }

    setTriageError(null);
    setTriageLoading(true);
    const snapshotKey = `${title.trim()}::${description.trim()}`;

    try {
      const result = await requestAiTriage(title, description);
      lastTriagedTextRef.current = snapshotKey;
      setSuggestion(result);

      if (!categoryTouched) {
        setCategory(result.category);
      }
      if (!priorityTouched) {
        setPriority(result.priority);
      }
      setAppliedSuggestion(!categoryTouched && !priorityTouched);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Unable to run AI classification.');
    } finally {
      setTriageLoading(false);
    }
  };

  const applySuggestion = () => {
    if (!suggestion) return;
    setCategory(suggestion.category);
    setPriority(suggestion.priority);
    setAppliedSuggestion(true);
  };

  const handleFileChange = (file: File | null) => {
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      setFilePreviewUrl('');
      return;
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      setFileError('Unsupported format. Please attach PNG, JPG, WebP, GIF, PDF, or TXT.');
      return;
    }
    if (file.size > BLUEPRINT_LIMITS.ATTACHMENT_MAX_BYTES) {
      setFileError('File exceeds the 5 MB attachment limit.');
      return;
    }
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setFilePreviewUrl('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    if (trimmedTitle.length < BLUEPRINT_LIMITS.TITLE_MIN) {
      setSubmitError(`Title must be at least ${BLUEPRINT_LIMITS.TITLE_MIN} characters.`);
      return;
    }
    if (trimmedDesc.length < BLUEPRINT_LIMITS.DESCRIPTION_MIN) {
      setSubmitError(`Description must be at least ${BLUEPRINT_LIMITS.DESCRIPTION_MIN} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      let uploaded = null;
      if (selectedFile) {
        uploaded = await uploadAttachmentFile(selectedFile, isAuthenticated);
      }

      await onSubmitTicket({
        title: trimmedTitle,
        description: trimmedDesc,
        category,
        priority,
        fiscalQuarter,
        fiscalYear,
        attachment: uploaded,
        aiSuggestedCategory: suggestion?.category || '',
        aiSuggestedPriority: suggestion?.priority || '',
      });

      setTitle('');
      setDescription('');
      setCategory('General');
      setPriority('Medium');
      setFiscalYear(deriveFiscalYearFromDate());
      setFiscalQuarter(deriveFiscalQuarterFromDate());
      setCategoryTouched(false);
      setPriorityTouched(false);
      setSelectedFile(null);
      setFilePreviewUrl('');
      setSuggestion(null);
      setAppliedSuggestion(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          Submit a Support Request
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Describe your issue below. Deskline automatically analyzes your description to recommend
          the right category and priority level.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
      >
        {/* Title */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="ticket-title"
              className="text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Subject
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {title.length}/{BLUEPRINT_LIMITS.TITLE_MAX}
            </span>
          </div>
          <input
            id="ticket-title"
            type="text"
            required
            maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Unable to sign in via Okta SSO after certificate update"
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821] transition-colors"
          />
        </div>

        {/* Description */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="ticket-description"
              className="text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Description
            </label>
            <button
              type="button"
              onClick={() => void runTriage(false)}
              disabled={triageLoading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E36821] hover:text-[#c75616] dark:text-[#F68D1F] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {triageLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {triageLoading ? 'Analyzing...' : 'Auto-classify with AI'}
            </button>
          </div>
          <textarea
            id="ticket-description"
            required
            rows={5}
            maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Include steps to reproduce, affected users or invoices, error codes, and any deadlines..."
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821] transition-colors resize-y"
          />
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
            <span>AI suggests category and priority automatically after 35 characters.</span>
            <span className="font-mono tabular-nums">
              {description.length}/{BLUEPRINT_LIMITS.DESCRIPTION_MAX}
            </span>
          </div>
        </div>

        {/* AI Triage Banner */}
        {(triageLoading || suggestion || triageError) && (
          <div className="rounded-lg border border-[#E36821]/25 bg-[#FFF9F5] dark:bg-[#E36821]/10 p-4">
            {triageLoading ? (
              <div className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                <Loader2 className="w-4 h-4 animate-spin text-[#E36821] shrink-0" />
                <span>Analyzing ticket text for category and urgency...</span>
              </div>
            ) : triageError ? (
              <div className="text-sm text-red-600 dark:text-red-400">{triageError}</div>
            ) : suggestion ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <Sparkles className="w-3.5 h-3.5 text-[#E36821] shrink-0" />
                    <span>AI Triage Suggestion:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {suggestion.category}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <PriorityBadge priority={suggestion.priority} />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {suggestion.reasoning}
                  </p>
                </div>
                {appliedSuggestion &&
                category === suggestion.category &&
                priority === suggestion.priority ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Applied
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={applySuggestion}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#E36821] text-white hover:bg-[#cc5918] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Apply suggestion
                  </button>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* Category, Priority, Fiscal Year & Quarter Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="ticket-category"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Category
            </label>
            <select
              id="ticket-category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as TicketCategory);
                setCategoryTouched(true);
              }}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
            >
              {TICKET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ticket-priority"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Priority
            </label>
            <select
              id="ticket-priority"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value as TicketPriority);
                setPriorityTouched(true);
              }}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
            >
              {TICKET_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ticket-fiscal-year"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Fiscal Year
            </label>
            <select
              id="ticket-fiscal-year"
              value={fiscalYear}
              onChange={(e) => setFiscalYear(e.target.value as FiscalYear)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
            >
              {FISCAL_YEARS.map((fy) => (
                <option key={fy} value={fy}>
                  {FISCAL_YEAR_CONFIGS[fy].fullLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ticket-quarter"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Quarter (Jul–Jun)
            </label>
            <select
              id="ticket-quarter"
              value={fiscalQuarter}
              onChange={(e) => setFiscalQuarter(e.target.value as FiscalQuarter)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
            >
              {activeQuarters.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.id} ({q.shortRange})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* File / Screenshot Attachment */}
        <div>
          <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
            Screenshot or File Attachment{' '}
            <span className="font-normal text-slate-400">(optional, max 5 MB)</span>
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt"
            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
            className="hidden"
          />

          {!selectedFile ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files?.[0] || null);
              }}
              className="w-full border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-5 text-center hover:border-[#E36821] hover:bg-[#FFF9F5] dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
            >
              <Paperclip className="w-5 h-5 text-[#E36821] mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Click to attach or drag a file here
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                PNG, JPG, WebP, GIF, PDF, or TXT logs up to 5 MB
              </div>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60">
              <div className="flex items-center gap-3 min-w-0">
                {filePreviewUrl ? (
                  <img
                    src={filePreviewUrl}
                    alt={selectedFile.name}
                    className="w-12 h-12 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : selectedFile.type.startsWith('image/') ? (
                  <ImageIcon className="w-8 h-8 text-slate-400 shrink-0" />
                ) : (
                  <FileText className="w-8 h-8 text-slate-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {selectedFile.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {(selectedFile.size / 1024).toFixed(1)} KB · {selectedFile.type}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleFileChange(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                aria-label="Remove attachment"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {fileError && (
            <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{fileError}</p>
          )}
        </div>

        {submitError && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
            {submitError}
          </div>
        )}

        {/* Actions */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#cc5918] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </div>
      </form>
    </div>
  );
}
