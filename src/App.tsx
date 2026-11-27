import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  Eye,
  Inbox,
  Kanban,
  LayoutDashboard,
  List,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  Ticket as TicketIcon,
  Users,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { useTicketingStore } from './hooks/useTicketingStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AnalyticsOverview } from './components/AnalyticsOverview';
import { AnalyticsView } from './components/AnalyticsView';
import { AgentKanbanBoard } from './components/AgentKanbanBoard';
import { AgentListView } from './components/AgentListView';
import { AssignTicketModal } from './components/AssignTicketModal';
import { DashboardView } from './components/DashboardView';
import { QuarterlyReportView } from './components/QuarterlyReportView';
import { NewTicketForm } from './components/NewTicketForm';
import { UserTicketsView } from './components/UserTicketsView';
import { TicketDetailDrawer } from './components/TicketDetailDrawer';
import { TeamRolesView } from './components/TeamRolesView';
import { RoleBadge, UserAvatar } from './components/Badges';
import {
  FISCAL_QUARTERS,
  FISCAL_YEAR_CONFIGS,
  FISCAL_YEAR_LABEL,
  FISCAL_YEARS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type FiscalQuarter,
  type FiscalYear,
  type Ticket,
} from './types';

type ActiveTab =
  | 'dashboard'
  | 'agent-queue'
  | 'agent-reports'
  | 'agent-analytics'
  | 'agent-team'
  | 'user-tickets'
  | 'user-new';

function DesklineWorkspace() {
  const { theme, toggleTheme } = useTheme();
  const {
    sessionUser,
    authLoading,
    authError,
    signInWithGoogle,
    signOutUser,
    switchDemoRole,
    clearAuthError,
  } = useAuth();

  const store = useTicketingStore();
  const isAdmin = sessionUser.role === 'admin';
  const isAssigner = sessionUser.role === 'assigner';
  const isOfficer = sessionUser.role === 'officer';
  const isAuditor = sessionUser.role === 'auditor';
  const isStaff = isAdmin || isAssigner || isOfficer;
  const canAssign = isAdmin || isAssigner;
  const canAccessOperations = isStaff || isAuditor;

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [queueLayout, setQueueLayout] = useState<'kanban' | 'list'>('kanban');
  const [reportInitialFiscalYear, setReportInitialFiscalYear] =
    useState<FiscalYear>(FISCAL_YEAR_LABEL);
  const [reportInitialQuarter, setReportInitialQuarter] = useState<'ALL' | FiscalQuarter>('ALL');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Queue filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [fiscalYearFilter, setFiscalYearFilter] = useState<string>('All');
  const [quarterFilter, setQuarterFilter] = useState<string>('All');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('All');

  // Selected ticket drawer & Assign Ticket modal
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [assigningTicketId, setAssigningTicketId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Keep active tab valid when switching roles (Admin / Client / Auditor)
  useEffect(() => {
    if (!canAccessOperations && activeTab.startsWith('agent-')) {
      setActiveTab('dashboard');
      setSelectedTicketId(null);
      setAssigningTicketId(null);
    } else if (isAuditor && activeTab.startsWith('user-')) {
      setActiveTab('dashboard');
      setSelectedTicketId(null);
      setAssigningTicketId(null);
    } else if (isStaff && activeTab === 'user-tickets' && sessionUser.isDemo) {
      setActiveTab('dashboard');
      setSelectedTicketId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUser.role]);

  // Subscribe to comments of the currently open ticket in live Firestore mode
  useEffect(() => {
    return store.subscribeToComments(selectedTicketId);
  }, [selectedTicketId, store.subscribeToComments]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Filtered tickets for Support Queue
  const filteredAgentTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.tickets.filter((t) => {
      if (statusFilter === 'Active' && t.status === 'Resolved') return false;
      if (
        statusFilter !== 'All' &&
        statusFilter !== 'Active' &&
        t.status !== statusFilter
      ) {
        return false;
      }
      if (priorityFilter === 'HighUrgent') {
        if (t.priority !== 'High' && t.priority !== 'Urgent') return false;
      } else if (priorityFilter !== 'All' && t.priority !== priorityFilter) {
        return false;
      }
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (fiscalYearFilter !== 'All' && t.fiscalYear !== fiscalYearFilter) return false;
      if (quarterFilter !== 'All' && t.fiscalQuarter !== quarterFilter) return false;
      if (assigneeFilter === 'Unassigned') {
        if (t.assigneeId !== '') return false;
      } else if (assigneeFilter !== 'All' && t.assigneeId !== assigneeFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${t.ticketKey} ${t.title} ${t.requesterName} ${t.category} ${t.assigneeName} ${t.fiscalQuarter} ${t.fiscalYear}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    store.tickets,
    searchQuery,
    statusFilter,
    priorityFilter,
    categoryFilter,
    fiscalYearFilter,
    quarterFilter,
    assigneeFilter,
  ]);

  // Tickets visible in Client "My Tickets" view
  const myTickets = useMemo(
    () => store.tickets.filter((t) => t.requesterId === sessionUser.uid),
    [store.tickets, sessionUser.uid]
  );

  const selectedTicket: Ticket | null = useMemo(
    () => store.tickets.find((t) => t.id === selectedTicketId) || null,
    [store.tickets, selectedTicketId]
  );

  const assigningTicket: Ticket | null = useMemo(
    () => store.tickets.find((t) => t.id === assigningTicketId) || null,
    [store.tickets, assigningTicketId]
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'All' ||
    priorityFilter !== 'All' ||
    categoryFilter !== 'All' ||
    fiscalYearFilter !== 'All' ||
    quarterFilter !== 'All' ||
    assigneeFilter !== 'All';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setPriorityFilter('All');
    setCategoryFilter('All');
    setFiscalYearFilter('All');
    setQuarterFilter('All');
    setAssigneeFilter('All');
  };

  const breadcrumb = (() => {
    const opsRoot = isAuditor
      ? 'Audit & Governance'
      : isAssigner
        ? 'Ticket Assignment'
        : isOfficer
          ? 'Officer Operations'
          : isAdmin
            ? 'Administration'
            : 'Client Portal';
    switch (activeTab) {
      case 'dashboard':
        return [opsRoot, 'Dashboard'];
      case 'agent-queue':
        return [opsRoot, 'Ticket Queue'];
      case 'agent-reports':
        return [opsRoot, 'Quarterly Reports'];
      case 'agent-analytics':
        return [opsRoot, 'Analytics'];
      case 'agent-team':
        return [opsRoot, 'Users & Roles'];
      case 'user-tickets':
        return ['Client Portal', 'My Tickets'];
      case 'user-new':
        return ['Client Portal', 'New Request'];
    }
  })();

  const navLinkClass = (tab: ActiveTab) =>
    `w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
      activeTab === tab
        ? 'bg-[#E36821] text-white shadow-xs'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-[#FFF5EE] dark:hover:bg-slate-800/70'
    }`;

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Wordmark */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#E36821] to-[#F68D1F] flex items-center justify-center text-white font-display font-bold text-sm shrink-0 shadow-xs">
            D
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Deskline
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {canAccessOperations && (
          <div className="space-y-1">
            <div className="px-3 pb-1.5 text-xs font-medium text-slate-400 dark:text-slate-500">
              {isAuditor
                ? 'Audit Console'
                : isAssigner
                  ? 'Assigner Console'
                  : isOfficer
                    ? 'Officer Console'
                    : 'Admin Console'}
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('dashboard');
                setMobileNavOpen(false);
              }}
              className={navLinkClass('dashboard')}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('agent-queue');
                setMobileNavOpen(false);
              }}
              className={navLinkClass('agent-queue')}
            >
              <Inbox className="w-4 h-4 shrink-0" />
              <span>Ticket Queue</span>
              <span
                className={`ml-auto text-xs font-mono tabular-nums ${
                  activeTab === 'agent-queue' ? 'text-white/90' : 'opacity-75'
                }`}
              >
                {store.tickets.filter((t) => t.status !== 'Resolved').length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReportInitialQuarter('ALL');
                setActiveTab('agent-reports');
                setMobileNavOpen(false);
              }}
              className={navLinkClass('agent-reports')}
            >
              <CalendarRange className="w-4 h-4 shrink-0" />
              <span>Quarterly Reports</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('agent-analytics');
                setMobileNavOpen(false);
              }}
              className={navLinkClass('agent-analytics')}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Analytics</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('agent-team');
                setMobileNavOpen(false);
              }}
              className={navLinkClass('agent-team')}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Users &amp; Roles</span>
              <span
                className={`ml-auto text-xs font-mono tabular-nums ${
                  activeTab === 'agent-team' ? 'text-white/90' : 'opacity-75'
                }`}
              >
                {store.managedUsers.length}
              </span>
            </button>
          </div>
        )}

        {!isAuditor && (
          <div className="space-y-1">
            <div className="px-3 pb-1.5 text-xs font-medium text-slate-400 dark:text-slate-500">
              Client Portal
            </div>
            {!canAccessOperations && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('dashboard');
                  setMobileNavOpen(false);
                }}
                className={navLinkClass('dashboard')}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span>Dashboard</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('user-tickets');
                setMobileNavOpen(false);
              }}
              className={navLinkClass('user-tickets')}
            >
              <TicketIcon className="w-4 h-4 shrink-0" />
              <span>My Tickets</span>
              <span
                className={`ml-auto text-xs font-mono tabular-nums ${
                  activeTab === 'user-tickets' ? 'text-white/90' : 'opacity-75'
                }`}
              >
                {myTickets.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('user-new');
                setMobileNavOpen(false);
              }}
              className={navLinkClass('user-new')}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Submit Ticket</span>
            </button>
          </div>
        )}
      </nav>

      {/* Bottom Controls: Theme, 3-Role Preview / Auth */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[#FFF5EE] dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-[#F68D1F]" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-slate-500" />
            )}
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </span>
          <span className="text-[11px] text-slate-400">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>

        {/* Demo Preview Role Switcher (Administrator | Assigner | Officer | Client | Auditor) */}
        {sessionUser.isDemo && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1">
              Preview Role
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#FAF8F6] dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'admin', label: 'Admin' },
                  { id: 'assigner', label: 'Assigner' },
                  { id: 'officer', label: 'Officer' },
                  { id: 'client', label: 'Client' },
                  { id: 'auditor', label: 'Auditor' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    switchDemoRole(r.id);
                    setActiveTab('dashboard');
                  }}
                  className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    sessionUser.role === r.id
                      ? 'bg-[#E36821] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Account Card & Google Auth */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
          <div className="flex items-center gap-2.5 px-1">
            <UserAvatar
              name={sessionUser.displayName}
              avatarUrl={sessionUser.avatarUrl}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {sessionUser.displayName}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <RoleBadge role={sessionUser.role} />
                <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  {sessionUser.isDemo ? 'Preview' : 'Google'}
                </span>
              </div>
            </div>
          </div>

          {sessionUser.isDemo ? (
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-[#E36821] text-white hover:bg-[#CC5A19] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              {authLoading ? 'Signing in...' : 'Sign in with Google'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF8F6] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="w-64 h-full bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar: Breadcrumb Left + Single Primary Action Right */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-sm min-w-0"
            >
              <span className="text-slate-500 dark:text-slate-400 truncate">
                {breadcrumb[0]}
              </span>
              <span
                className="text-slate-300 dark:text-slate-700"
                aria-hidden="true"
              >
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {breadcrumb[1]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isAuditor ? (
              activeTab !== 'agent-reports' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('agent-reports')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#E36821] text-white hover:bg-[#CC5A19] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CalendarRange className="w-4 h-4" />
                  Quarterly Reports
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#FFF4EB] text-[#B84D12] border border-[#F68D1F]/40 dark:bg-[#E36821]/15 dark:text-[#FBB052] dark:border-[#F68D1F]/30 whitespace-nowrap">
                  <Eye className="w-3.5 h-3.5" />
                  Auditor Read-Only
                </span>
              )
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('user-new')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#E36821] text-white hover:bg-[#CC5A19] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                New Ticket
              </button>
            )}
          </div>
        </header>

        {/* Auth or Store Error Banner */}
        {(authError || store.storeError) && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              <span>{authError || store.storeError}</span>
              {authError && (
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-xs font-medium underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#E36821] text-white text-sm font-medium shadow-lg">
            {toastMessage}
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {store.seeding ? (
            <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
              Populating workspace with initial support tickets...
            </div>
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              tickets={store.tickets}
              myTickets={myTickets}
              agents={store.agents}
              managedUsers={store.managedUsers}
              viewerRole={sessionUser.role}
              viewerName={sessionUser.displayName}
              onSelectTicket={(t) => setSelectedTicketId(t.id)}
              onAssignTicket={
                canAssign ? (t) => setAssigningTicketId(t.id) : undefined
              }
              onOpenQueue={(preset) => {
                setSearchQuery('');
                setStatusFilter(preset?.status ?? 'All');
                setPriorityFilter(preset?.priority ?? 'All');
                setCategoryFilter('All');
                setFiscalYearFilter(preset?.fiscalYear ?? 'All');
                setQuarterFilter(preset?.quarter ?? 'All');
                setAssigneeFilter(preset?.assignee ?? 'All');
                setActiveTab('agent-queue');
              }}
              onOpenReports={(quarter, fiscalYear) => {
                if (fiscalYear) setReportInitialFiscalYear(fiscalYear);
                setReportInitialQuarter(quarter ?? 'ALL');
                setActiveTab('agent-reports');
              }}
              onOpenTeam={() => setActiveTab('agent-team')}
              onOpenNewTicket={() => setActiveTab('user-new')}
              onOpenMyTickets={() => setActiveTab('user-tickets')}
            />
          ) : activeTab === 'agent-queue' && canAccessOperations ? (
            <div className="space-y-6">
              {/* Analytics KPI Strip */}
              <AnalyticsOverview
                tickets={store.tickets}
                onFilterOpen={() => {
                  setStatusFilter('Active');
                  setPriorityFilter('All');
                }}
                onFilterHighPriority={() => {
                  setStatusFilter('Active');
                  setPriorityFilter('HighUrgent');
                }}
              />

              {/* Queue Filter Toolbar + Kanban/List Toggle */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  {/* Search */}
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search ID, subject, requester..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAF8F6] dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
                    />
                  </div>

                  {/* Status Filter */}
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#E36821]"
                  >
                    <option value="All">Status: All</option>
                    <option value="Active">Status: Open &amp; Active</option>
                    {TICKET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  {/* Priority Filter */}
                  <select
                    aria-label="Filter by priority"
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#E36821]"
                  >
                    <option value="All">Priority: All</option>
                    <option value="HighUrgent">High &amp; Urgent</option>
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>

                  {/* Category Filter */}
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#E36821]"
                  >
                    <option value="All">Category: All</option>
                    {TICKET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  {/* Fiscal Year Filter (FY26-27 & FY27-28) */}
                  <select
                    aria-label="Filter by fiscal year"
                    value={fiscalYearFilter}
                    onChange={(e) => setFiscalYearFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#E36821]"
                  >
                    <option value="All">FY: All</option>
                    {FISCAL_YEARS.map((fy) => (
                      <option key={fy} value={fy}>
                        {FISCAL_YEAR_CONFIGS[fy].shortLabel}
                      </option>
                    ))}
                  </select>

                  {/* Quarter Filter */}
                  <select
                    aria-label="Filter by fiscal quarter"
                    value={quarterFilter}
                    onChange={(e) => setQuarterFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#E36821]"
                  >
                    <option value="All">Quarter: All</option>
                    {FISCAL_QUARTERS.map((q) => (
                      <option key={q} value={q}>
                        {q} (Jul–Jun)
                      </option>
                    ))}
                  </select>

                  {/* Assigned Admin Filter */}
                  <select
                    aria-label="Filter by assignee"
                    value={assigneeFilter}
                    onChange={(e) => setAssigneeFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#E36821]"
                  >
                    <option value="All">Assignee: All</option>
                    <option value="Unassigned">Unassigned</option>
                    {store.agents.map((a) => (
                      <option key={a.uid} value={a.uid}>
                        {a.displayName}
                      </option>
                    ))}
                  </select>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-xs font-medium text-[#E36821] dark:text-[#F68D1F] hover:underline px-1 cursor-pointer whitespace-nowrap"
                    >
                      Reset
                    </button>
                  )}
                </div>

                {/* View Mode Toggle (Kanban | List) */}
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#FAF8F6] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 self-start xl:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setQueueLayout('kanban')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      queueLayout === 'kanban'
                        ? 'bg-[#E36821] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Kanban className="w-3.5 h-3.5" />
                    Kanban
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueLayout('list')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      queueLayout === 'list'
                        ? 'bg-[#E36821] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    List
                  </button>
                </div>
              </div>

              {/* Ticket Queue View */}
              {store.loadingTickets ? (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                    />
                  ))}
                </div>
              ) : queueLayout === 'kanban' ? (
                <AgentKanbanBoard
                  tickets={filteredAgentTickets}
                  agents={store.agents}
                  readOnly={isAuditor}
                  onSelectTicket={(t) => setSelectedTicketId(t.id)}
                  onAssignTicket={
                    canAssign ? (t) => setAssigningTicketId(t.id) : undefined
                  }
                  onMoveTicketStatus={async (ticket, nextStatus) => {
                    if (!isStaff) return;
                    await store.updateTicketFields(ticket, { status: nextStatus });
                    showToast(`${ticket.ticketKey} moved to ${nextStatus}`);
                  }}
                />
              ) : (
                <AgentListView
                  tickets={filteredAgentTickets}
                  agents={store.agents}
                  readOnly={isAuditor}
                  onSelectTicket={(t) => setSelectedTicketId(t.id)}
                  onAssignTicket={
                    canAssign ? (t) => setAssigningTicketId(t.id) : undefined
                  }
                />
              )}
            </div>
          ) : activeTab === 'agent-reports' && canAccessOperations ? (
            <QuarterlyReportView
              tickets={store.tickets}
              initialFiscalYear={reportInitialFiscalYear}
              initialQuarter={reportInitialQuarter}
              onSelectTicket={(t) => setSelectedTicketId(t.id)}
            />
          ) : activeTab === 'agent-analytics' && canAccessOperations ? (
            <AnalyticsView tickets={store.tickets} agents={store.agents} />
          ) : activeTab === 'agent-team' && canAccessOperations ? (
            <TeamRolesView
              managedUsers={store.managedUsers}
              tickets={store.tickets}
              currentUserUid={sessionUser.uid}
              viewerRole={sessionUser.role}
              onAddUser={async (input) => {
                const created = await store.addManagedUser(input);
                showToast(
                  `${created.displayName} added as ${created.role.toUpperCase()}`
                );
              }}
              onUpdateRole={async (member, nextRole) => {
                await store.updateUserRole(member, nextRole);
                showToast(
                  `${member.displayName} role updated to ${nextRole.toUpperCase()}`
                );
              }}
              onRemoveUser={async (uid) => {
                await store.removeManagedUser(uid);
                showToast('User removed from workspace');
              }}
            />
          ) : activeTab === 'user-new' && !isAuditor ? (
            <NewTicketForm
              isAuthenticated={store.isLive}
              onCancel={() =>
                setActiveTab(isStaff ? 'agent-queue' : 'user-tickets')
              }
              onSubmitTicket={async (input) => {
                const created = await store.createTicket(input);
                showToast(`Ticket ${created.ticketKey} submitted`);
                setActiveTab(isStaff ? 'agent-queue' : 'user-tickets');
                setSelectedTicketId(created.id);
              }}
            />
          ) : (
            <UserTicketsView
              tickets={myTickets}
              loading={store.loadingTickets}
              isLive={store.isLive}
              onSelectTicket={(t) => setSelectedTicketId(t.id)}
              onCreateNew={() => setActiveTab('user-new')}
              onLoadStarterTickets={
                store.isLive ? store.loadStarterTicketsForUser : undefined
              }
            />
          )}
        </main>
      </div>

      {/* Ticket Detail Slide-Over Drawer */}
      {selectedTicket && (
        <TicketDetailDrawer
          ticket={selectedTicket}
          comments={store.commentsByTicket[selectedTicket.id] || []}
          agents={store.agents}
          viewerRole={
            isStaff && activeTab === 'user-tickets' ? 'client' : sessionUser.role
          }
          viewerName={sessionUser.displayName}
          onClose={() => setSelectedTicketId(null)}
          onOpenAssignModal={
            canAssign && activeTab !== 'user-tickets'
              ? (t) => setAssigningTicketId(t.id)
              : undefined
          }
          onUpdateTicket={async (ticket, changes) => {
            if (!isStaff) return;
            await store.updateTicketFields(ticket, changes);
            showToast(`Updated ${ticket.ticketKey}`);
          }}
          onAddComment={async (ticket, body, isInternal) => {
            if (isAuditor) return;
            await store.addComment(ticket, body, isInternal);
            showToast(isInternal ? 'Internal note added' : 'Reply posted');
          }}
        />
      )}

      {/* Assign / Reassign Ticket Modal (Administrator & Ticket Assigner) */}
      {assigningTicket && canAssign && (
        <AssignTicketModal
          ticket={assigningTicket}
          agents={store.agents}
          allTickets={store.tickets}
          onClose={() => setAssigningTicketId(null)}
          onAssign={async (assigneeId, assigneeName) => {
            await store.updateTicketFields(assigningTicket, {
              assigneeId,
              assigneeName,
            });
            showToast(
              assigneeName
                ? `${assigningTicket.ticketKey} assigned to ${assigneeName}`
                : `${assigningTicket.ticketKey} unassigned`
            );
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <DesklineWorkspace />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
