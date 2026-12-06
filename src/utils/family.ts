import { DEFAULT_PERMISSIONS_BY_ROLE, type HouseholdInvite, type HouseholdMember, type MemberPermissions, type UserRole } from '../types/homebase';

export function sanitizeMemberPermissions(
  perms: Partial<MemberPermissions> | undefined,
  role: UserRole
): MemberPermissions {
  const base = DEFAULT_PERMISSIONS_BY_ROLE[role];
  if (role === 'staff') {
    return { ...DEFAULT_PERMISSIONS_BY_ROLE.staff };
  }
  return {
    viewInventory: Boolean(perms?.viewInventory ?? base.viewInventory),
    editInventory: Boolean(perms?.editInventory ?? base.editInventory),
    useScanner: Boolean(perms?.useScanner ?? base.useScanner),
    manageShopping: Boolean(perms?.manageShopping ?? base.manageShopping),
    recordExpenses: Boolean(perms?.recordExpenses ?? base.recordExpenses),
    viewBudgets: Boolean(perms?.viewBudgets ?? base.viewBudgets),
    manageSavings: Boolean(perms?.manageSavings ?? base.manageSavings),
  };
}

export function deduplicateHouseholdMembers(
  members: HouseholdMember[],
  invites: HouseholdInvite[]
): HouseholdMember[] {
  const realMembers = members.filter((m) => m.status !== 'invited');
  const realEmails = new Set(realMembers.map((m) => m.email.trim().toLowerCase()));
  const acceptedInviteIds = new Set(
    realMembers.map((m) => m.invitedBy).filter((id): id is string => Boolean(id))
  );

  for (const inv of invites) {
    if (inv.status === 'accepted') {
      acceptedInviteIds.add(inv.id);
    }
  }

  const pendingInvited = members.filter((m) => {
    if (m.status !== 'invited') return false;
    const emailLower = m.email.trim().toLowerCase();
    if (realEmails.has(emailLower)) return false;
    if (acceptedInviteIds.has(m.id) || (m.invitedBy && acceptedInviteIds.has(m.invitedBy))) {
      return false;
    }
    const matchingInvite = invites.find(
      (i) => i.id === m.id || i.id === m.invitedBy || i.email.trim().toLowerCase() === emailLower
    );
    if (matchingInvite && matchingInvite.status === 'revoked') {
      return false;
    }
    return true;
  });

  // Deduplicate placeholder docs by email if admin invited same email twice
  const seenInvitedEmails = new Set<string>();
  const seenInviteIds = new Set<string>();
  const uniqueInvited = pendingInvited.filter((m) => {
    const emailLower = m.email.trim().toLowerCase();
    if (seenInvitedEmails.has(emailLower)) return false;
    seenInvitedEmails.add(emailLower);
    seenInviteIds.add(m.id);
    if (m.invitedBy) seenInviteIds.add(m.invitedBy);
    return true;
  });

  // Fallback synthesis: if a pending invite exists in /invites without a placeholder member doc,
  // still display it permanently in the directory until accepted or revoked/removed.
  for (const inv of invites) {
    if (inv.status !== 'pending') continue;
    const emailLower = inv.email.trim().toLowerCase();
    if (realEmails.has(emailLower)) continue;
    if (seenInviteIds.has(inv.id) || seenInvitedEmails.has(emailLower)) continue;

    seenInvitedEmails.add(emailLower);
    seenInviteIds.add(inv.id);
    uniqueInvited.push({
      id: inv.id,
      uid: inv.id,
      email: emailLower,
      displayName: (inv.displayName || emailLower.split('@')[0] || 'Invited Member').trim(),
      role: inv.role,
      permissions: inv.permissions,
      status: 'invited',
      invitedBy: inv.id,
      createdAt: inv.createdAt,
    });
  }

  return [...realMembers, ...uniqueInvited];
}

export function findLinkedInviteIds(
  member: HouseholdMember,
  invites: HouseholdInvite[]
): string[] {
  const ids = new Set<string>();
  const memberEmail = member.email.trim().toLowerCase();

  if (member.status === 'invited') {
    ids.add(member.id);
  }
  if (member.invitedBy && member.invitedBy.startsWith('inv-')) {
    ids.add(member.invitedBy);
  }
  for (const inv of invites) {
    if (
      inv.id === member.id ||
      inv.id === member.invitedBy ||
      inv.email.trim().toLowerCase() === memberEmail
    ) {
      ids.add(inv.id);
    }
  }
  return Array.from(ids);
}

export function canRemoveHouseholdMember(
  member: HouseholdMember,
  currentUid: string | undefined,
  isAdmin: boolean
): boolean {
  if (!isAdmin || !currentUid) return false;
  return member.uid !== currentUid && member.id !== currentUid;
}
