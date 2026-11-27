export const TICKET_CATEGORIES = [
  'Billing',
  'Technical Issue',
  'Account Access',
  'General',
] as const;

export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = [
  'Open',
  'In Progress',
  'Waiting on Customer',
  'Resolved',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const USER_ROLES = [
  'admin',
  'assigner',
  'officer',
  'client',
  'auditor',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  assigner: 'Ticket Assigner',
  officer: 'Officer',
  client: 'Client',
  auditor: 'Auditor',
};

export const FISCAL_QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
export type FiscalQuarter = (typeof FISCAL_QUARTERS)[number];

export const FISCAL_YEARS = [
  '2026-2027',
  '2027-2028',
  '2028-2029',
  '2029-2030',
  '2030-2031',
] as const;
export type FiscalYear = (typeof FISCAL_YEARS)[number];

export const FISCAL_YEAR_LABEL: FiscalYear = '2026-2027';

export interface FiscalQuarterMeta {
  id: FiscalQuarter;
  label: string;
  shortRange: string;
  fullRange: string;
  startMonth: number; // 0-indexed JS month
  endMonth: number;
  calendarYear: number;
}

export interface FiscalYearMeta {
  id: FiscalYear;
  shortLabel: string;
  fullLabel: string;
  fullPeriod: string;
  startDateLabel: string;
  quarters: FiscalQuarterMeta[];
}

function buildFiscalYearMeta(startYear: number): FiscalYearMeta {
  const endYear = startYear + 1;
  const id = `${startYear}-${endYear}` as FiscalYear;
  const shortStart = String(startYear).slice(-2);
  const shortEnd = String(endYear).slice(-2);
  const shortLabel = `FY${shortStart}–${shortEnd}`;

  return {
    id,
    shortLabel,
    fullLabel: `FY ${startYear}–${endYear}`,
    fullPeriod: `July 1, ${startYear} – June 30, ${endYear}`,
    startDateLabel: `July 1, ${startYear}`,
    quarters: [
      {
        id: 'Q1',
        label: `Q1 ${shortLabel}`,
        shortRange: `Jul – Sep ${startYear}`,
        fullRange: `July 1, ${startYear} – September 30, ${startYear}`,
        startMonth: 6,
        endMonth: 8,
        calendarYear: startYear,
      },
      {
        id: 'Q2',
        label: `Q2 ${shortLabel}`,
        shortRange: `Oct – Dec ${startYear}`,
        fullRange: `October 1, ${startYear} – December 31, ${startYear}`,
        startMonth: 9,
        endMonth: 11,
        calendarYear: startYear,
      },
      {
        id: 'Q3',
        label: `Q3 ${shortLabel}`,
        shortRange: `Jan – Mar ${endYear}`,
        fullRange: `January 1, ${endYear} – March 31, ${endYear}`,
        startMonth: 0,
        endMonth: 2,
        calendarYear: endYear,
      },
      {
        id: 'Q4',
        label: `Q4 ${shortLabel}`,
        shortRange: `Apr – Jun ${endYear}`,
        fullRange: `April 1, ${endYear} – June 30, ${endYear}`,
        startMonth: 3,
        endMonth: 5,
        calendarYear: endYear,
      },
    ],
  };
}

export const FISCAL_YEAR_CONFIGS: Record<FiscalYear, FiscalYearMeta> = {
  '2026-2027': buildFiscalYearMeta(2026),
  '2027-2028': buildFiscalYearMeta(2027),
  '2028-2029': buildFiscalYearMeta(2028),
  '2029-2030': buildFiscalYearMeta(2029),
  '2030-2031': buildFiscalYearMeta(2030),
};

export const FY_2026_2027_QUARTERS: FiscalQuarterMeta[] =
  FISCAL_YEAR_CONFIGS['2026-2027'].quarters;
export const FY_2027_2028_QUARTERS: FiscalQuarterMeta[] =
  FISCAL_YEAR_CONFIGS['2027-2028'].quarters;
export const FY_2028_2029_QUARTERS: FiscalQuarterMeta[] =
  FISCAL_YEAR_CONFIGS['2028-2029'].quarters;
export const FY_2029_2030_QUARTERS: FiscalQuarterMeta[] =
  FISCAL_YEAR_CONFIGS['2029-2030'].quarters;
export const FY_2030_2031_QUARTERS: FiscalQuarterMeta[] =
  FISCAL_YEAR_CONFIGS['2030-2031'].quarters;

export function normalizeFiscalYear(raw: unknown): FiscalYear {
  if (typeof raw === 'string' && (FISCAL_YEARS as readonly string[]).includes(raw)) {
    return raw as FiscalYear;
  }
  return FISCAL_YEAR_LABEL;
}

export function getFiscalYearMeta(fy: string): FiscalYearMeta {
  return FISCAL_YEAR_CONFIGS[normalizeFiscalYear(fy)];
}

export function getQuartersForFiscalYear(fy: string): FiscalQuarterMeta[] {
  return getFiscalYearMeta(fy).quarters;
}

export function getShortFiscalYearLabel(fy: string): string {
  return getFiscalYearMeta(fy).shortLabel;
}

export function deriveFiscalQuarterFromDate(date: Date = new Date()): FiscalQuarter {
  const month = date.getMonth(); // 0 = Jan ... 6 = Jul
  if (month >= 6 && month <= 8) return 'Q1'; // Jul - Sep
  if (month >= 9 && month <= 11) return 'Q2'; // Oct - Dec
  if (month >= 0 && month <= 2) return 'Q3'; // Jan - Mar
  return 'Q4'; // Apr - Jun
}

export function deriveFiscalYearFromDate(date: Date = new Date()): FiscalYear {
  const year = date.getFullYear();
  const month = date.getMonth();
  const startYear = month >= 6 ? year : year - 1;
  const clampedStart = Math.min(Math.max(startYear, 2026), 2030);
  return `${clampedStart}-${clampedStart + 1}` as FiscalYear;
}

// Validation constants synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  TICKET_KEY_REGEX: /^[A-Z]{2,6}-[0-9]{1,8}$/,
  TITLE_MIN: 3,
  TITLE_MAX: 160,
  DESCRIPTION_MIN: 5,
  DESCRIPTION_MAX: 5000,
  COMMENT_MIN: 1,
  COMMENT_MAX: 4000,
  NAME_MAX: 100,
  ATTACHMENT_NAME_MAX: 200,
  ATTACHMENT_URL_MAX: 500,
  ATTACHMENT_MAX_BYTES: 5 * 1024 * 1024,
} as const;

export interface SupportAgent {
  uid: string;
  displayName: string;
  title: string;
  avatarUrl: string;
  role?: UserRole;
  isSystemAgent?: boolean;
}

export interface ManagedUser {
  uid: string;
  displayName: string;
  title: string;
  department: string;
  avatarUrl: string;
  role: UserRole;
  isSystem?: boolean;
  updatedAtMs: number;
}

export interface DirectoryUser {
  uid: string;
  displayName: string;
  avatarUrl: string;
  department: string;
  updatedAtMs: number;
}

export interface Ticket {
  id: string;
  ticketKey: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  requesterId: string;
  requesterName: string;
  assigneeId: string;
  assigneeName: string;
  attachmentName: string;
  attachmentUrl: string;
  attachmentMimeType: string;
  attachmentSize: number;
  aiSuggestedCategory: string;
  aiSuggestedPriority: string;
  commentCount: number;
  resolutionMinutes: number;
  fiscalQuarter: FiscalQuarter;
  fiscalYear: FiscalYear;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TicketComment {
  id: string;
  ticketId: string;
  ticketRequesterId: string;
  authorId: string;
  authorName: string;
  authorRole: 'user' | 'agent' | UserRole;
  body: string;
  isInternal: boolean;
  createdAtMs: number;
}

export interface TriageSuggestion {
  category: TicketCategory;
  priority: TicketPriority;
  reasoning: string;
}

export interface DraftReplyResult {
  summary: string;
  keyPoints: string[];
  draftReply: string;
}

export interface UploadedAttachment {
  attachmentName: string;
  attachmentUrl: string;
  attachmentMimeType: string;
  attachmentSize: number;
}
