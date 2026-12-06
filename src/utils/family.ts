import type { HouseholdInvite, HouseholdMember } from '../types/homebase';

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
  const uniqueInvited = pendingInvited.filter((m) => {
    const emailLower = m.email.trim().toLowerCase();
    if (seenInvitedEmails.has(emailLower)) return false;
    seenInvitedEmails.add(emailLower);
    return true;
  });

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
