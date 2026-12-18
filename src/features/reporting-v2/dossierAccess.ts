// GET members without history already checks the Vietnam business day and role match.
export function hasProjectDossierAccess(
  members: readonly { userId?: string; status?: string }[],
  actorId?: string,
) {
  return !!actorId && members.some(member =>
    member.status === 'ACTIVE' && member.userId?.toLowerCase() === actorId.toLowerCase())
}
