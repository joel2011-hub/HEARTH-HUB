import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  KeyRound,
  Lock,
  MailPlus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { extractReadableError, useHomeBase } from '../../context/HomeBaseContext';
import {
  DEFAULT_PERMISSIONS_BY_ROLE,
  type ActivityLog,
  type HouseholdInvite,
  type HouseholdMember,
  type MemberPermissions,
  type UserRole,
} from '../../types/homebase';
import { canRemoveHouseholdMember } from '../../utils/family';
import { formatDisplayDate } from '../../utils/finance';
import { Button } from '../ui/Button';
import { AnimatedNumber, SegmentedControl } from '../ui/GlassPrimitives';
import { Modal } from '../ui/Modal';

const PERMISSION_LABELS: Array<{ key: keyof MemberPermissions; label: string; desc: string }> = [
  { key: 'viewInventory', label: 'View Kitchen Inventory', desc: 'See stock counts, expiry dates, and pantry items' },
  { key: 'editInventory', label: 'Edit Kitchen Inventory', desc: 'Add products, adjust quantities, or update stock' },
  { key: 'useScanner', label: 'Use Photo Kitchen Scanner', desc: 'Capture shelf photos and confirm missing items' },
  { key: 'manageShopping', label: 'Manage Shopping List', desc: 'Add, remove, and mark shopping items purchased' },
  { key: 'recordExpenses', label: 'Record Household Expenses', desc: 'Log grocery and household transactions' },
  { key: 'viewBudgets', label: 'View Budgets & Reports', desc: 'Access spending charts, budgets, and savings' },
  { key: 'manageSavings', label: 'Manage Savings Goals', desc: 'Create savings targets and record contributions' },
];

type LogCategoryFilter = 'all' | ActivityLog['category'];

export const FamilyView: React.FC = () => {
  const {
    members,
    invites,
    pendingInvites,
    activityLogs,
    household,
    currentMember,
    isAdmin,
    isStaff,
    inviteHouseholdUser,
    acceptInvite,
    joinHouseholdByCode,
    refreshPendingInvites,
    updateMemberAccess,
    removeMember,
    revokeInvite,
    pushToast,
  } = useHomeBase();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'staff'>('member');
  const [invitePerms, setInvitePerms] = useState<MemberPermissions>(DEFAULT_PERMISSIONS_BY_ROLE.member);
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [createdInvite, setCreatedInvite] = useState<HouseholdInvite | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningFamily, setJoiningFamily] = useState(false);
  const [joinError, setJoinError] = useState('');

  const [editingMember, setEditingMember] = useState<HouseholdMember | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('member');
  const [editPerms, setEditPerms] = useState<MemberPermissions>(DEFAULT_PERMISSIONS_BY_ROLE.member);
  const [editStatus, setEditStatus] = useState<'active' | 'invited' | 'suspended'>('active');
  const [savingAccess, setSavingAccess] = useState(false);
  const [accessError, setAccessError] = useState('');

  const [memberToRemove, setMemberToRemove] = useState<HouseholdMember | null>(null);
  const [removingMember, setRemovingMember] = useState(false);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);

  const [logFilter, setLogFilter] = useState<LogCategoryFilter>('all');

  if (isStaff) {
    return null;
  }

  const buildJoinLink = (inviteId: string) =>
    `${window.location.origin}/?invite=${encodeURIComponent(inviteId)}`;

  const handleCopy = async (text: string, marker: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(marker);
      pushToast(`${label} copied to clipboard.`, 'success');
      setTimeout(() => setCopiedId((prev) => (prev === marker ? null : prev)), 2200);
    } catch {
      pushToast(`Copy failed — highlight and copy manually: ${text}`, 'info');
    }
  };

  const openInviteModal = () => {
    setInviteName('');
    setInviteEmail('');
    setInviteError('');
    setInviteRole('member');
    setInvitePerms(DEFAULT_PERMISSIONS_BY_ROLE.member);
    setCreatedInvite(null);
    setInviteOpen(true);
  };

  const handleRoleSwitchOnInvite = (role: 'member' | 'staff') => {
    setInviteRole(role);
    setInvitePerms(DEFAULT_PERMISSIONS_BY_ROLE[role]);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    if (!inviteEmail.trim()) {
      setInviteError('Please enter an email address to send an invitation.');
      return;
    }
    setInviting(true);
    try {
      const inv = await inviteHouseholdUser({
        email: inviteEmail.trim(),
        displayName: inviteName.trim() || inviteEmail.split('@')[0],
        role: inviteRole,
        permissions: inviteRole === 'staff' ? DEFAULT_PERMISSIONS_BY_ROLE.staff : invitePerms,
      });
      if (inv) {
        setCreatedInvite(inv);
      } else {
        setInviteOpen(false);
      }
    } catch (err) {
      const msg = extractReadableError(err, 'Could not save member invitation.');
      setInviteError(msg);
      pushToast(msg, 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setJoiningFamily(true);
    try {
      await joinHouseholdByCode(joinCodeInput);
      setJoinCodeInput('');
      setJoinOpen(false);
    } catch (err) {
      setJoinError(extractReadableError(err, 'Could not join household with that invite code.'));
    } finally {
      setJoiningFamily(false);
    }
  };

  const openEditMember = (member: HouseholdMember) => {
    setAccessError('');
    setEditingMember(member);
    setEditRole(member.role);
    setEditPerms(member.permissions);
    setEditStatus(member.status);
  };

  const handleRoleChangeInEdit = (nextRole: UserRole) => {
    setEditRole(nextRole);
    setEditPerms(DEFAULT_PERMISSIONS_BY_ROLE[nextRole]);
  };

  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setAccessError('');
    setSavingAccess(true);
    try {
      const finalPerms = editRole === 'staff' ? DEFAULT_PERMISSIONS_BY_ROLE.staff : editPerms;
      await updateMemberAccess(editingMember.uid, editRole, finalPerms, editStatus);
      setEditingMember(null);
    } catch (err) {
      const msg = extractReadableError(err, 'Could not update member permissions.');
      setAccessError(msg);
      pushToast(msg, 'error');
    } finally {
      setSavingAccess(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return;
    setRemovingMember(true);
    try {
      await removeMember(memberToRemove.uid);
      if (editingMember?.uid === memberToRemove.uid) {
        setEditingMember(null);
      }
      setMemberToRemove(null);
    } catch (err) {
      pushToast(extractReadableError(err, 'Could not remove household member.'), 'error');
    } finally {
      setRemovingMember(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    setRevokingInviteId(inviteId);
    try {
      await revokeInvite(inviteId);
    } catch (err) {
      pushToast(extractReadableError(err, 'Could not revoke invitation.'), 'error');
    } finally {
      setRevokingInviteId(null);
    }
  };

  const filteredLogs = useMemo(() => {
    return activityLogs
      .filter((log) => (logFilter === 'all' ? true : log.category === logFilter))
      .slice(0, 40);
  }, [activityLogs, logFilter]);

  const activeCount = members.filter((m) => m.status === 'active').length;
  const staffCount = members.filter((m) => m.role === 'staff').length;
  const pendingInviteCount = Math.max(
    invites.filter((i) => i.status === 'pending').length,
    members.filter((m) => m.status === 'invited').length
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
            Access & Accountability
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
            Family & Household Staff
          </h2>
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] mt-1">
            Manage who can inspect the kitchen, confirm missing items, or view family finances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setJoinError('');
              refreshPendingInvites();
              setJoinOpen(true);
            }}
            icon={<KeyRound className="h-4 w-4" />}
          >
            Join a Family{pendingInvites.length > 0 ? ` (${pendingInvites.length})` : ''}
          </Button>
          {isAdmin && (
            <Button size="sm" onClick={openInviteModal} icon={<UserPlus className="h-4 w-4" />}>
              Invite Member / Add Staff
            </Button>
          )}
        </div>
      </div>

      {pendingInvites.length > 0 && (
        <section className="rounded-[26px] glass-panel p-5 space-y-3 border border-[var(--hb-accent)]/30">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[var(--hb-accent)] flex items-center gap-2">
              <MailPlus className="h-4 w-4" />
              Family Invitations Waiting for You
            </h3>
            <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3]">
              {pendingInvites.length} pending
            </span>
          </div>
          <div className="divide-y glass-divider">
            {pendingInvites.map((inv) => (
              <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <p className="font-semibold text-sm text-[#0E131B] dark:text-[#F4F6FA]">
                    Join {inv.householdName}
                  </p>
                  <p className="text-[#556070] dark:text-[#98A3B3]">
                    Role: {inv.role === 'staff' ? 'Household Staff' : 'Family Member'} · Invite code{' '}
                    <span className="font-mono">{inv.id}</span>
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await acceptInvite(inv);
                    } catch (err) {
                      pushToast(extractReadableError(err, 'Could not accept invitation.'), 'error');
                    }
                  }}
                >
                  Accept & Join Family
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Unified Glass Summary Strip */}
      <div className="rounded-[26px] glass-panel p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x glass-divider">
        <div className="pt-1 sm:pt-0 sm:pr-4">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Active Household Users</p>
          <p className="font-display text-2xl font-bold text-[#0E131B] dark:text-[#F4F6FA] mt-1">
            <AnimatedNumber value={activeCount} formatter={(v) => String(v)} />
          </p>
        </div>
        <div className="pt-4 sm:pt-0 sm:px-4">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Household Staff Accounts</p>
          <p className="font-display text-2xl font-bold text-[#0E131B] dark:text-[#F4F6FA] mt-1">
            <AnimatedNumber value={staffCount} formatter={(v) => String(v)} />
          </p>
        </div>
        <div className="pt-4 sm:pt-0 sm:pl-4">
          <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Pending Invitations</p>
          <p className="font-display text-2xl font-bold text-[#0E131B] dark:text-[#F4F6FA] mt-1">
            <AnimatedNumber value={pendingInviteCount} formatter={(v) => String(v)} />
          </p>
        </div>
      </div>

      {/* Members Directory */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA] flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--hb-accent)]" />
            Household Directory
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {members.map((member) => {
            const isSelf = currentMember?.uid === member.uid;
            const activePerms = PERMISSION_LABELS.filter((p) => member.permissions[p.key]);
            return (
              <article
                key={member.uid}
                className="rounded-[26px] glass-panel p-5 flex flex-col gap-4 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`h-11 w-11 rounded-2xl shrink-0 flex items-center justify-center font-display font-semibold text-base ${
                        member.role === 'admin'
                          ? 'bg-[var(--hb-accent)] text-white shadow-[0_6px_16px_-6px_var(--hb-accent)]'
                          : member.role === 'staff'
                            ? 'bg-amber-500/15 text-[#9A5B13] dark:text-[#FCD34D]'
                            : 'glass-subtle text-[#0E131B] dark:text-[#F4F6FA]'
                      }`}
                    >
                      {member.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] truncate">
                          {member.displayName}
                        </h4>
                        {isSelf && (
                          <span className="text-[11px] font-semibold text-[var(--hb-accent)]">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#556070] dark:text-[#98A3B3] truncate">{member.email}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                        <span className="inline-flex items-center gap-1 font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                          {member.role === 'admin' ? (
                            <Shield className="h-3.5 w-3.5 text-[var(--hb-accent)]" />
                          ) : member.role === 'staff' ? (
                            <Lock className="h-3.5 w-3.5 text-[#D97706]" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-[#556070] dark:text-[#98A3B3]" />
                          )}
                          {member.role === 'admin'
                            ? 'Family Admin'
                            : member.role === 'staff'
                              ? 'Household Staff'
                              : 'Family Member'}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            member.status === 'active'
                              ? 'text-[var(--hb-accent)]'
                              : member.status === 'invited'
                                ? 'text-[#9A5B13] dark:text-[#FCD34D]'
                                : 'text-[#C6382B] dark:text-[#FCA5A5]'
                          }`}
                        >
                          {member.status === 'active'
                            ? 'Active'
                            : member.status === 'invited'
                              ? 'Invited · Awaiting Sign-In'
                              : 'Suspended'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button variant="outline" size="sm" onClick={() => openEditMember(member)}>
                        Manage
                      </Button>
                      {canRemoveHouseholdMember(member, currentMember?.uid, isAdmin) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${member.displayName}`}
                          onClick={() => setMemberToRemove(member)}
                          className="text-[#C6382B] dark:text-[#FCA5A5] hover:bg-red-500/12"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {member.status === 'invited' && (member.invitedBy || member.id) && (
                  <div className="rounded-2xl glass-subtle px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#556070] dark:text-[#98A3B3]">
                      Saved permanently · Waiting for {member.displayName} to sign in with {member.email}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(buildJoinLink(member.invitedBy || member.id), `mem-${member.id}`, 'Join Family link')
                      }
                      className="font-semibold text-[var(--hb-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedId === `mem-${member.id}` ? (
                        <>
                          <Check className="h-3 w-3" /> Copied Link
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy Join Link
                        </>
                      )}
                    </button>
                  </div>
                )}

                {member.role === 'staff' ? (
                  <div className="rounded-2xl glass-subtle p-3 text-xs text-[#556070] dark:text-[#98A3B3] flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
                    <span>
                      Strictly isolated to Photo Kitchen Scanner, confirming missing items, shopping additions, and personal scan history. Zero financial visibility.
                    </span>
                  </div>
                ) : (
                  <div className="border-t glass-divider pt-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[#556070] dark:text-[#98A3B3] mb-1.5">
                      Granted Permissions ({activePerms.length}/{PERMISSION_LABELS.length})
                    </p>
                    <p className="text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
                      {activePerms.map((p) => p.label).join(' · ')}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Sent Invitations */}
      {invites.length > 0 && (
        <section className="rounded-[26px] glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA] flex items-center gap-2">
              <MailPlus className="h-4 w-4 text-[var(--hb-accent)]" />
              Sent Invitations
            </h3>
            <span className="text-xs text-[#556070] dark:text-[#98A3B3]">
              Share the Join Link or code so invited users see the Join Family screen
            </span>
          </div>
          <div className="divide-y glass-divider">
            {invites.map((inv) => (
              <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA]">
                    {inv.displayName || inv.email}{' '}
                    <span className="text-xs text-[#556070] dark:text-[#98A3B3]">({inv.email})</span>
                  </p>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
                    Role: {inv.role === 'staff' ? 'Household Staff' : 'Family Member'} · Code{' '}
                    <span className="font-mono">{inv.id}</span> · Sent{' '}
                    {formatDisplayDate(inv.createdAt, household?.dateFormat)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {inv.status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopy(buildJoinLink(inv.id), inv.id, 'Join Family link')}
                        icon={copiedId === inv.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      >
                        {copiedId === inv.id ? 'Copied Link' : 'Copy Join Link'}
                      </Button>
                      {isAdmin && (
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={revokingInviteId === inv.id}
                          aria-label={`Revoke invitation for ${inv.displayName || inv.email}`}
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="text-[#C6382B] dark:text-[#FCA5A5] hover:bg-red-500/12"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        >
                          Revoke
                        </Button>
                      )}
                    </>
                  )}
                  <span
                    className={`text-xs font-medium capitalize ${
                      inv.status === 'accepted' ? 'text-[var(--hb-accent)]' : 'text-[#556070] dark:text-[#98A3B3]'
                    }`}
                  >
                    {inv.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Family Activity Log */}
      <section className="rounded-[26px] glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#0E131B] dark:text-[#F4F6FA] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--hb-accent)]" />
              Family Activity Audit Log
            </h3>
            <p className="text-xs text-[#556070] dark:text-[#98A3B3]">
              Every inventory change, kitchen scan, purchase, and financial record attributed by member.
            </p>
          </div>
          <SegmentedControl
            layoutId="family-log-filter"
            value={logFilter}
            onChange={setLogFilter}
            options={[
              { id: 'all', label: 'All' },
              { id: 'inventory', label: 'Inventory' },
              { id: 'scanner', label: 'Scanner' },
              { id: 'shopping', label: 'Shopping' },
              { id: 'finance', label: 'Finance' },
              { id: 'family', label: 'Family' },
            ]}
          />
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-sm text-[#556070] dark:text-[#98A3B3] py-6 text-center">
            No activity entries recorded in this category yet.
          </p>
        ) : (
          <div className="divide-y glass-divider">
            {filteredLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm text-[#0E131B] dark:text-[#F4F6FA]">
                    <span className="font-semibold">{log.actorName}</span>{' '}
                    <span className="text-[#556070] dark:text-[#98A3B3]">({log.actorRole})</span> · {log.action}
                  </p>
                  <p className="text-xs text-[#556070] dark:text-[#98A3B3] mt-0.5">{log.summary}</p>
                </div>
                <span className="text-xs font-mono text-[#556070] dark:text-[#98A3B3] shrink-0">
                  {formatDisplayDate(log.createdAt, household?.dateFormat)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Invite Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={createdInvite ? 'Invitation Created — Share Join Link' : 'Invite Member or Add Staff'}
        subtitle={
          createdInvite
            ? `Send this link or invite code to ${createdInvite.email} so they can join ${household?.name}.`
            : 'Send an invitation linked to their Google email and assign exact permissions.'
        }
      >
        {createdInvite ? (
          <div className="space-y-4">
            <div className="rounded-2xl glass-subtle p-4 space-y-2 text-xs">
              <p className="text-sm font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                {createdInvite.displayName} ({createdInvite.email})
              </p>
              <p className="text-[#556070] dark:text-[#98A3B3]">
                Role: {createdInvite.role === 'staff' ? 'Household Staff' : 'Family Member'}
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="created-join-link" className="block text-xs font-medium">
                Join Family Link
              </label>
              <div className="flex gap-2">
                <input
                  id="created-join-link"
                  type="text"
                  readOnly
                  value={buildJoinLink(createdInvite.id)}
                  className="flex-1 rounded-2xl glass-input px-3.5 py-2 text-xs font-mono"
                />
                <Button
                  size="sm"
                  onClick={() => handleCopy(buildJoinLink(createdInvite.id), 'modal-link', 'Join Family link')}
                  icon={copiedId === 'modal-link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                >
                  {copiedId === 'modal-link' ? 'Copied' : 'Copy Link'}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="created-invite-code" className="block text-xs font-medium">
                Invite Code
              </label>
              <div className="flex gap-2">
                <input
                  id="created-invite-code"
                  type="text"
                  readOnly
                  value={createdInvite.id}
                  className="flex-1 rounded-2xl glass-input px-3.5 py-2 text-xs font-mono"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopy(createdInvite.id, 'modal-code', 'Invite code')}
                  icon={copiedId === 'modal-code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                >
                  {copiedId === 'modal-code' ? 'Copied' : 'Copy Code'}
                </Button>
              </div>
            </div>

            <p className="text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
              When {createdInvite.displayName} signs in with Google using <strong>{createdInvite.email}</strong>, HomeBase will automatically display the <strong>Join a Family</strong> prompt, or they can paste this code into <strong>Join a Family</strong>.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={openInviteModal}>
                Invite Another
              </Button>
              <Button onClick={() => setInviteOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleCreateInvite} className="space-y-4">
          <div>
            <label htmlFor="invite-name" className="block text-xs font-medium mb-1">
              Full Name
            </label>
            <input
              id="invite-name"
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="e.g. Chinedu Adeyemi or Grace Okafor"
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="invite-email" className="block text-xs font-medium mb-1">
              Email Address
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <p className="text-xs font-medium mb-2">Role Assignment</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleRoleSwitchOnInvite('member')}
                className={`rounded-2xl p-3 text-left transition-all cursor-pointer ${
                  inviteRole === 'member'
                    ? 'glass-panel ring-2 ring-[var(--hb-accent)]'
                    : 'glass-subtle'
                }`}
              >
                <p className="text-sm font-semibold text-[#0E131B] dark:text-[#F4F6FA]">Family Member</p>
                <p className="text-xs text-[#556070] dark:text-[#98A3B3] mt-0.5">
                  Configurable pantry & budget permissions
                </p>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitchOnInvite('staff')}
                className={`rounded-2xl p-3 text-left transition-all cursor-pointer ${
                  inviteRole === 'staff'
                    ? 'glass-panel ring-2 ring-[#D97706]'
                    : 'glass-subtle'
                }`}
              >
                <p className="text-sm font-semibold text-[#0E131B] dark:text-[#F4F6FA]">Household Staff</p>
                <p className="text-xs text-[#556070] dark:text-[#98A3B3] mt-0.5">
                  Photo Scanner & missing item alerts only
                </p>
              </button>
            </div>
          </div>

          {inviteRole === 'staff' ? (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-[#9A5B13] dark:text-[#FCD34D]">
              Household Staff are strictly blocked from budgets, transactions, reports, savings, and inventory deletion.
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium">Custom Member Permissions</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PERMISSION_LABELS.map((p) => (
                  <label
                    key={p.key}
                    className="flex items-center gap-2 rounded-2xl glass-subtle px-3 py-2 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={invitePerms[p.key]}
                      onChange={() =>
                        setInvitePerms((prev) => ({ ...prev, [p.key]: !prev[p.key] }))
                      }
                      className="h-3.5 w-3.5 accent-[var(--hb-accent)]"
                    />
                    <span className="text-[#0E131B] dark:text-[#F4F6FA]">{p.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {inviteError && (
            <div className="rounded-2xl bg-[#FCEAE8] dark:bg-[#381815] border border-[#C6382B]/25 p-3 text-xs text-[#9E2A1F] dark:text-[#FCA5A5]">
              {inviteError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={inviting}>
              Send Invitation
            </Button>
          </div>
        </form>
        )}
      </Modal>

      {/* Join Another Family Modal */}
      <Modal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Join a Family Household"
        subtitle="Accept a pending invitation or paste a Join Family link / invite code."
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#556070] dark:text-[#98A3B3]">
              Pending invitations for {currentMember?.email || 'your account'}
            </p>
            <Button
              size="sm"
              variant="ghost"
              onClick={refreshPendingInvites}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Check Invites
            </Button>
          </div>

          {pendingInvites.length === 0 ? (
            <div className="rounded-2xl glass-subtle p-4 text-xs text-[#556070] dark:text-[#98A3B3]">
              No automatic invitations found for your email yet. Ask the household admin to invite{' '}
              <strong>{currentMember?.email}</strong>, or paste the invite link/code below.
            </div>
          ) : (
            <div className="divide-y glass-divider rounded-2xl glass-subtle px-4">
              {pendingInvites.map((inv) => (
                <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <p className="font-semibold text-[#0E131B] dark:text-[#F4F6FA]">{inv.householdName}</p>
                    <p className="text-[#556070] dark:text-[#98A3B3]">
                      Role: {inv.role === 'staff' ? 'Household Staff' : 'Family Member'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={async () => {
                      setJoinError('');
                      try {
                        await acceptInvite(inv);
                        setJoinOpen(false);
                      } catch (err) {
                        setJoinError(extractReadableError(err, 'Could not accept invitation.'));
                      }
                    }}
                  >
                    Accept & Join
                  </Button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleJoinByCode} className="space-y-3 pt-3 border-t glass-divider">
            <label htmlFor="join-code-input" className="block text-xs font-medium">
              Or Enter Invite Code / Paste Join Link
            </label>
            <div className="flex gap-2">
              <input
                id="join-code-input"
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="Paste https://.../?invite=inv-... or inv-..."
                className="flex-1 rounded-2xl glass-input px-3.5 py-2 text-sm font-mono"
              />
              <Button type="submit" loading={joiningFamily}>
                Join Family
              </Button>
            </div>
            {joinError && (
              <p className="text-xs text-[#C6382B] dark:text-[#FCA5A5]">{joinError}</p>
            )}
          </form>
        </div>
      </Modal>

      {/* Edit Existing Member Access Modal */}
      <Modal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={`Manage Access: ${editingMember?.displayName || ''}`}
        subtitle={editingMember?.email}
      >
        {editingMember && (
          <form onSubmit={handleSaveAccess} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-member-role" className="block text-xs font-medium mb-1">
                  Role
                </label>
                <select
                  id="edit-member-role"
                  value={editRole}
                  onChange={(e) => handleRoleChangeInEdit(e.target.value as UserRole)}
                  disabled={editingMember.uid === currentMember?.uid}
                  className="w-full rounded-2xl glass-input px-3 py-2 text-sm"
                >
                  <option value="admin">Family Admin</option>
                  <option value="member">Family Member</option>
                  <option value="staff">Household Staff</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-member-status" className="block text-xs font-medium mb-1">
                  Account Status
                </label>
                <select
                  id="edit-member-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'active' | 'invited' | 'suspended')}
                  disabled={editingMember.uid === currentMember?.uid}
                  className="w-full rounded-2xl glass-input px-3 py-2 text-sm"
                >
                  {editingMember.status === 'invited' ? (
                    <option value="invited">Invited (Awaiting Sign-In)</option>
                  ) : (
                    <option value="active">Active</option>
                  )}
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>

            {editRole === 'staff' ? (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-[#9A5B13] dark:text-[#FCD34D]">
                Staff permissions are locked to Photo Kitchen Scanner and missing-item confirmation only. Financial data stays completely hidden.
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-medium">Granular Permissions</p>
                {PERMISSION_LABELS.map((p) => (
                  <label
                    key={p.key}
                    className="flex items-start gap-2.5 rounded-2xl glass-subtle p-2.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={editRole === 'admin' ? true : editPerms[p.key]}
                      disabled={editRole === 'admin'}
                      onChange={() =>
                        setEditPerms((prev) => ({ ...prev, [p.key]: !prev[p.key] }))
                      }
                      className="mt-0.5 h-3.5 w-3.5 accent-[var(--hb-accent)]"
                    />
                    <div>
                      <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA]">{p.label}</p>
                      <p className="text-[#556070] dark:text-[#98A3B3]">{p.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}

            {accessError && (
              <div className="rounded-2xl bg-[#FCEAE8] dark:bg-[#381815] border border-[#C6382B]/25 p-3 text-xs text-[#9E2A1F] dark:text-[#FCA5A5]">
                {accessError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t glass-divider">
              <div>
                {canRemoveHouseholdMember(editingMember, currentMember?.uid, isAdmin) && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => setMemberToRemove(editingMember)}
                    icon={<UserMinus className="h-3.5 w-3.5" />}
                  >
                    Remove Member
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => setEditingMember(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={savingAccess}>
                  Save Access Changes
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Confirm Member Removal Modal */}
      <Modal
        open={Boolean(memberToRemove)}
        onClose={() => !removingMember && setMemberToRemove(null)}
        title={`Remove ${memberToRemove?.displayName || 'Member'}?`}
        subtitle={memberToRemove?.email}
      >
        {memberToRemove && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#FCEAE8] dark:bg-[#381815] border border-[#C6382B]/25 p-4 text-xs text-[#9E2A1F] dark:text-[#FCA5A5] leading-relaxed">
              Removing <strong>{memberToRemove.displayName}</strong> will permanently delete them from{' '}
              <strong>{household?.name}</strong> and revoke any pending invitation for{' '}
              <strong>{memberToRemove.email}</strong>. You can re-invite them later anytime.
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                disabled={removingMember}
                onClick={() => setMemberToRemove(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={removingMember}
                onClick={handleConfirmRemoveMember}
                icon={<UserMinus className="h-4 w-4" />}
              >
                Confirm Remove Member
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
