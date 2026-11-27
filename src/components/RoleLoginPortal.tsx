import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  Info,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  UserCircle2,
  Wrench,
} from 'lucide-react';
import {
  ROLE_LABELS,
  useAuth,
  WORKSPACE_ACCOUNTS,
} from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { UserAvatar } from './Badges';
import { USER_ROLES, type UserRole } from '../types';

interface RolePortalMeta {
  role: UserRole;
  title: string;
  shortTitle: string;
  subtitle: string;
  portalPath: string;
  icon: React.ComponentType<{ className?: string }>;
  pages: string[];
}

const ROLE_PORTALS: RolePortalMeta[] = [
  {
    role: 'admin',
    title: 'Administrator Portal',
    shortTitle: 'Admin',
    subtitle: 'Full system governance, ticket assignment, 5-year reports, and user role control.',
    portalPath: '?portal=admin',
    icon: ShieldCheck,
    pages: [
      'Operations Dashboard',
      'Ticket Queue (Kanban, List & Assignment)',
      'Quarterly Reports (FY26–27 to FY30–31)',
      'Performance Analytics',
      'Users & Roles Administration',
      'Submit New Ticket',
    ],
  },
  {
    role: 'assigner',
    title: 'Ticket Assigner Portal',
    shortTitle: 'Assigner',
    subtitle: 'Triage incoming requests, balance workload, and dispatch tickets to Officers.',
    portalPath: '?portal=assigner',
    icon: UserCheck,
    pages: [
      'Ticket Assignment Dashboard',
      'Ticket Queue (Triage & Assign/Reassign)',
      'Quarterly Reports (FY26–27 to FY30–31)',
      'Submit New Ticket',
    ],
  },
  {
    role: 'officer',
    title: 'Officer Portal',
    shortTitle: 'Officer',
    subtitle: 'Execute assigned tasks, update ticket progress, post internal notes, and resolve issues.',
    portalPath: '?portal=officer',
    icon: Wrench,
    pages: [
      'Officer Task Dashboard',
      'My Assigned Tasks Queue (Kanban & List)',
      'Ticket Resolution & Internal Notes',
    ],
  },
  {
    role: 'client',
    title: 'Client Portal',
    shortTitle: 'Client',
    subtitle: 'Submit new support requests, attach evidence, and track your own ticket status.',
    portalPath: '?portal=client',
    icon: UserCircle2,
    pages: [
      'Client Dashboard',
      'My Tickets (Personal Requests Only)',
      'Submit Ticket with AI Triage',
    ],
  },
  {
    role: 'auditor',
    title: 'Auditor Portal',
    shortTitle: 'Auditor',
    subtitle: 'Read-only compliance review across tickets, SLA trends, 5-year quarterly reports, and roles.',
    portalPath: '?portal=auditor',
    icon: Eye,
    pages: [
      'Audit & Operations Dashboard',
      'Ticket Register (Read-Only)',
      'Quarterly Reports & CSV / Print Export',
      'SLA & Resolution Analytics',
      'Users & Roles Directory (Read-Only)',
    ],
  },
];

function MicrosoftEmblem({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 21 21"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

function getInitialPortalRole(): UserRole {
  try {
    const params = new URLSearchParams(window.location.search);
    const param = params.get('portal')?.toLowerCase();
    if (param && (USER_ROLES as readonly string[]).includes(param)) {
      return param as UserRole;
    }
  } catch {
    // Ignore URL parse errors
  }
  return 'admin';
}

export function RoleLoginPortal() {
  const { theme, toggleTheme } = useTheme();
  const {
    authLoading,
    adLoading,
    adConfigured,
    adCallbackUrl,
    authError,
    signInWithGoogle,
    signInWithActiveDirectory,
    signInWithWorkspaceAccount,
    clearAuthError,
  } = useAuth();

  const [selectedRole, setSelectedRole] = useState<UserRole>(() => getInitialPortalRole());
  const [submittingWorkspace, setSubmittingWorkspace] = useState(false);
  const [showAdSetupDetails, setShowAdSetupDetails] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  const accountsForRole = useMemo(
    () => WORKSPACE_ACCOUNTS.filter((a) => a.role === selectedRole),
    [selectedRole]
  );

  const [selectedAccountUid, setSelectedAccountUid] = useState<string>(
    () => WORKSPACE_ACCOUNTS.find((a) => a.role === getInitialPortalRole())?.uid || ''
  );

  const activePortal = useMemo(
    () => ROLE_PORTALS.find((p) => p.role === selectedRole) || ROLE_PORTALS[0],
    [selectedRole]
  );

  const displayCallbackUrl =
    adCallbackUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}/auth/ad/callback` : '/auth/ad/callback');

  useEffect(() => {
    const first = accountsForRole[0]?.uid || '';
    setSelectedAccountUid(first);
  }, [accountsForRole]);

  const handleSelectRole = (role: UserRole) => {
    setSelectedRole(role);
    clearAuthError();
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('portal', role);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history update failures in restricted frames
    }
  };

  const handleWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountUid) return;
    setSubmittingWorkspace(true);
    try {
      await signInWithWorkspaceAccount(selectedRole, selectedAccountUid);
    } finally {
      setSubmittingWorkspace(false);
    }
  };

  const handleActiveDirectoryClick = () => {
    if (!adConfigured) {
      setShowAdSetupDetails(true);
    }
    void signInWithActiveDirectory(selectedRole);
  };

  const handleCopyCallbackUrl = async () => {
    try {
      await navigator.clipboard.writeText(displayCallbackUrl);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const ActiveIcon = activePortal.icon;

  return (
    <div className="min-h-screen bg-[#FAF8F6] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#E36821] to-[#F68D1F] flex items-center justify-center text-white font-display font-bold text-sm shadow-xs">
            D
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Deskline
            </span>
            <span className="hidden sm:inline-block ml-2.5 pl-2.5 border-l border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              Role-Based Access Portal
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[#FFF5EE] dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="w-3.5 h-3.5 text-[#F68D1F]" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-slate-500" />
          )}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </header>

      {/* Main Centered Split Portal */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="w-full max-w-5xl space-y-6">
          {/* Page Intro */}
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Sign in to your role workspace
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Each Deskline role signs in separately via Microsoft Active Directory (Entra ID), Google, or a role workspace account and accesses only its authorized pages.
            </p>
          </div>

          {/* 5 Separate Role Portal Selector Tabs */}
          <div
            role="tablist"
            aria-label="Select role login portal"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5"
          >
            {ROLE_PORTALS.map((portal) => {
              const Icon = portal.icon;
              const active = portal.role === selectedRole;
              return (
                <button
                  key={portal.role}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => handleSelectRole(portal.role)}
                  className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E36821] border-[#E36821] text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#E36821]/50 hover:bg-[#FFF5EE]/60 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-white' : 'text-[#E36821] dark:text-[#F68D1F]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {ROLE_LABELS[portal.role]}
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        active ? 'text-white/85' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {portal.portalPath}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Two-Column Portal Content */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Column: Selected Role Access Scope (5 cols) */}
            <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#FFF4EB] dark:bg-[#E36821]/15 border border-[#F68D1F]/30 flex items-center justify-center text-[#E36821] dark:text-[#F68D1F] shrink-0">
                    <ActiveIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      {activePortal.title}
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Direct link: {activePortal.portalPath}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activePortal.subtitle}
                </p>

                <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    Authorized Pages for {ROLE_LABELS[selectedRole]}
                  </div>
                  <ul className="space-y-2.5">
                    {activePortal.pages.map((page) => (
                      <li
                        key={page}
                        className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#E36821] dark:text-[#F68D1F] shrink-0 mt-0.5" />
                        <span>{page}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <ClipboardCheck className="w-4 h-4 text-[#F68D1F] shrink-0" />
                <span>
                  To switch roles later, sign out from the sidebar and log in through the target role portal.
                </span>
              </div>
            </section>

            {/* Right Column: Login Card for Selected Role (7 cols) */}
            <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    Sign in as {ROLE_LABELS[selectedRole]}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Authenticate with enterprise Active Directory (Microsoft Entra ID), Google, or an authorized workspace account.
                  </p>
                </div>

                {/* Error Alert */}
                {authError && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start justify-between gap-3"
                  >
                    <span>{authError}</span>
                    <button
                      type="button"
                      onClick={clearAuthError}
                      className="text-xs font-medium underline shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Enterprise SSO: Active Directory (Microsoft Entra ID) + Google */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={adLoading || authLoading}
                    onClick={handleActiveDirectoryClick}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 hover:border-[#E36821] hover:bg-[#FFF5EE]/60 dark:hover:bg-slate-800/80 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <MicrosoftEmblem className="w-4 h-4 shrink-0" />
                    <span>
                      {adLoading
                        ? 'Signing in with Active Directory...'
                        : `Sign in with Active Directory as ${ROLE_LABELS[selectedRole]}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={authLoading || adLoading}
                    onClick={() => void signInWithGoogle(selectedRole)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-[#E36821]/60 hover:bg-[#FFF5EE]/40 dark:hover:bg-slate-800/70 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 text-[#E36821] dark:text-[#F68D1F]" />
                    <span>
                      {authLoading
                        ? 'Verifying Google account...'
                        : `Continue with Google as ${ROLE_LABELS[selectedRole]}`}
                    </span>
                  </button>

                  {/* Active Directory Integration Setup Info Toggle (Read-Only Reference) */}
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowAdSetupDetails((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#E36821] dark:hover:text-[#F68D1F] cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                      <span>
                        {showAdSetupDetails
                          ? 'Hide Active Directory (Entra ID) setup details'
                          : 'Active Directory (Entra ID) redirect URI & role mapping'}
                      </span>
                    </button>

                    {showAdSetupDetails && (
                      <div className="mt-2.5 p-3.5 rounded-lg bg-[#FAF8F6] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Entra ID Web Redirect URI
                          </div>
                          <div className="flex items-center gap-2">
                            <code className="flex-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                              {displayCallbackUrl}
                            </code>
                            <button
                              type="button"
                              onClick={() => void handleCopyCallbackUrl()}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#E36821] cursor-pointer shrink-0"
                            >
                              {copiedUri ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                        <p className="leading-relaxed">
                          Configure <code className="font-mono text-slate-800 dark:text-slate-200">AD_TENANT_ID</code>,{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">AD_CLIENT_ID</code>, and{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">AD_CLIENT_SECRET</code> in server environment secrets. Map AD security groups or UPNs to roles using{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">AD_ROLE_*_GROUPS</code> /{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">AD_ROLE_*_USERS</code> or Azure App Roles.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Divider */}
                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="mx-3 text-xs text-slate-400 dark:text-slate-500 shrink-0">
                    or sign in with role workspace account
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>

                {/* Workspace Role Account Sign-In Form */}
                <form onSubmit={handleWorkspaceSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Select {ROLE_LABELS[selectedRole]} Account
                    </label>
                    <div className="space-y-2">
                      {accountsForRole.map((account) => {
                        const checked = selectedAccountUid === account.uid;
                        return (
                          <label
                            key={account.uid}
                            className={`flex items-center gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                              checked
                                ? 'border-[#E36821] bg-[#FFF5EE]/70 dark:bg-[#E36821]/10'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name="workspaceAccount"
                              value={account.uid}
                              checked={checked}
                              onChange={() => setSelectedAccountUid(account.uid)}
                              className="accent-[#E36821] w-4 h-4 shrink-0 cursor-pointer"
                            />
                            <UserAvatar
                              name={account.displayName}
                              avatarUrl={account.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {account.displayName}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {account.title} · {account.email}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!selectedAccountUid || submittingWorkspace || authLoading || adLoading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#CC5A19] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <span>
                      {submittingWorkspace
                        ? 'Entering workspace...'
                        : `Sign in to ${activePortal.title}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
