import React, { useMemo, useState } from 'react';
import { Loader2, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { RoleBadge, UserAvatar } from './Badges';
import {
  ROLE_LABELS,
  USER_ROLES,
  type ManagedUser,
  type Ticket,
  type UserRole,
} from '../types';
import type { AddUserInput } from '../hooks/useTicketingStore';

interface TeamRolesViewProps {
  managedUsers: ManagedUser[];
  tickets: Ticket[];
  currentUserUid: string;
  viewerRole: UserRole;
  onAddUser: (input: AddUserInput) => Promise<void>;
  onUpdateRole: (member: ManagedUser, nextRole: UserRole) => Promise<void>;
  onRemoveUser: (uid: string) => Promise<void>;
}

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Full administration: queue triage, assignment, internal notes, reports & user management.',
  assigner: 'Triage and assign/reassign incoming tickets to Officers and track queue dispatch.',
  officer: 'Perform assigned tasks: work tickets, update status/resolution, and reply to clients.',
  client: 'Submit new support requests and view or reply strictly to own tickets.',
  auditor: 'Read-only compliance access across all tickets, audit logs, and multi-year quarterly reports.',
};

export function TeamRolesView({
  managedUsers,
  tickets,
  currentUserUid,
  viewerRole,
  onAddUser,
  onUpdateRole,
  onRemoveUser,
}: TeamRolesViewProps) {
  const isAdmin = viewerRole === 'admin';
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [role, setRole] = useState<UserRole>('admin');
  const [savingNew, setSavingNew] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      all: managedUsers.length,
      admin: managedUsers.filter((u) => u.role === 'admin').length,
      assigner: managedUsers.filter((u) => u.role === 'assigner').length,
      officer: managedUsers.filter((u) => u.role === 'officer').length,
      client: managedUsers.filter((u) => u.role === 'client').length,
      auditor: managedUsers.filter((u) => u.role === 'auditor').length,
    };
  }, [managedUsers]);

  const filteredUsers = useMemo(() => {
    if (roleFilter === 'all') return managedUsers;
    return managedUsers.filter((u) => u.role === roleFilter);
  }, [managedUsers, roleFilter]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (displayName.trim().length < 2) {
      setFormError('Please enter a full name (at least 2 characters).');
      return;
    }

    setSavingNew(true);
    try {
      await onAddUser({
        displayName: displayName.trim(),
        title: title.trim(),
        department: department.trim(),
        role,
      });
      setDisplayName('');
      setTitle('');
      setDepartment('');
      setRole('admin');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add user.');
    } finally {
      setSavingNew(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Users &amp; Role Management
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Add users and assign access levels across Administrator, Ticket Assigner, Officer, Client, and Auditor roles.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#cc5918] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            {showAddForm ? 'Close Form' : 'Add User & Assign Role'}
          </button>
        )}
      </div>

      {/* Add User & Assign Role Form */}
      {isAdmin && showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="bg-white dark:bg-slate-900 border border-[#E36821]/35 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Add New User
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Officers and Administrators appear in the ticket assignment pool. Ticket Assigners
                dispatch tickets, and Auditors receive read-only access across all reports.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="new-user-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="new-user-name"
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Daniel Okafor"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
              />
            </div>

            <div>
              <label
                htmlFor="new-user-role"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Assigned Role
              </label>
              <select
                id="new-user-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
              >
                <option value="admin">Administrator (Full Access)</option>
                <option value="assigner">Ticket Assigner (Triage &amp; Dispatch)</option>
                <option value="officer">Officer (Perform Tasks)</option>
                <option value="client">Client (End User)</option>
                <option value="auditor">Auditor (Read-Only Reports)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-user-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Job Title
              </label>
              <input
                id="new-user-title"
                type="text"
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Tier 2 Engineer"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
              />
            </div>

            <div>
              <label
                htmlFor="new-user-dept"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Department / Organization
              </label>
              <input
                id="new-user-dept"
                type="text"
                maxLength={80}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., IT Infrastructure"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 focus:border-[#E36821]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {ROLE_LABELS[role]} permissions:
              </span>{' '}
              {ROLE_DESCRIPTIONS[role]}
            </p>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E36821] text-white hover:bg-[#cc5918] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {savingNew ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Add User
              </button>
            </div>
          </div>

          {formError && (
            <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>
          )}
        </form>
      )}

      {/* Role Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {USER_ROLES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRoleFilter(roleFilter === r ? 'all' : r)}
            className={`text-left bg-white dark:bg-slate-900 border rounded-xl p-4 transition-colors cursor-pointer ${
              roleFilter === r
                ? 'border-[#E36821] ring-1 ring-[#E36821]/25'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <RoleBadge role={r} />
              <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {counts[r]}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {ROLE_DESCRIPTIONS[r]}
            </p>
          </button>
        ))}
      </div>

      {/* Directory Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
            {(['all', ...USER_ROLES] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRoleFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  roleFilter === tab
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab === 'all' ? 'All' : ROLE_LABELS[tab]} ({counts[tab]})
              </button>
            ))}
          </div>
          {!isAdmin && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Read-only directory view
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">User</th>
                <th className="py-3 px-4">Title &amp; Department</th>
                <th className="py-3 px-4 text-right">Assigned Queue</th>
                <th className="py-3 px-4">Role</th>
                {isAdmin && <th className="py-3 px-6 text-right">Assign Role</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredUsers.map((member) => {
                const activeCount = tickets.filter(
                  (t) => t.assigneeId === member.uid && t.status !== 'Resolved'
                ).length;
                const isSelf = member.uid === currentUserUid;
                const isBusy = busyUid === member.uid;

                return (
                  <tr
                    key={member.uid}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          name={member.displayName}
                          avatarUrl={member.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <span className="truncate">{member.displayName}</span>
                            {isSelf && (
                              <span className="text-xs font-normal text-[#E36821]">
                                (You)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            {member.uid}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm text-slate-800 dark:text-slate-200">
                        {member.title || '—'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {member.department || 'General'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                      {member.role === 'officer' || member.role === 'admin'
                        ? `${activeCount} active`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <RoleBadge role={member.role} />
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <select
                            aria-label={`Assign role for ${member.displayName}`}
                            disabled={isBusy || isSelf}
                            value={member.role}
                            onChange={async (e) => {
                              setBusyUid(member.uid);
                              try {
                                await onUpdateRole(member, e.target.value as UserRole);
                              } finally {
                                setBusyUid(null);
                              }
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#E36821]/30 disabled:opacity-50"
                          >
                            <option value="admin">Administrator</option>
                            <option value="assigner">Ticket Assigner</option>
                            <option value="officer">Officer</option>
                            <option value="client">Client</option>
                            <option value="auditor">Auditor</option>
                          </select>
                          {!member.isSystem && !isSelf && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyUid(member.uid);
                                try {
                                  await onRemoveUser(member.uid);
                                } finally {
                                  setBusyUid(null);
                                }
                              }}
                              aria-label={`Remove ${member.displayName}`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
