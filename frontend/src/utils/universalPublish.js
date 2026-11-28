export const emptyUniversalContent = () => ({ title: '', description: '', tags: [], isOriginal: false, scheduleTime: '' })

// Apply common content last so stale per-account overrides cannot hide a user's edits.
export function applyUniversalContent(snapshot, content, platformNameToKey, accounts) {
  const fields = { ...emptyUniversalContent(), ...content, tags: [...(content.tags || [])] }
  snapshot.universalContent = structuredClone(fields)
  snapshot.platformOverrides ||= {}
  for (const id of snapshot.publishAccountIds || []) {
    const account = accounts.find(item => item.id === id)
    const key = account && platformNameToKey[account.platform]
    if (!key) continue
    snapshot.platformOverrides[key] = { ...snapshot.platformOverrides[key], ...structuredClone(fields) }
    snapshot.platformConfigs[key] = { ...snapshot.platformConfigs[key], ...structuredClone(fields) }
    snapshot.accountOverrides[id] = { ...snapshot.accountOverrides[id], ...structuredClone(fields) }
    // Media is shared too; keep the platform's additional fields untouched.
    for (const name of ['videoLandscape', 'videoPortrait', 'coverLandscape', 'coverPortrait', 'coverLandscape169', 'coverPortrait916', 'coverLandscape235']) {
      snapshot.accountOverrides[id][name] = snapshot.commonConfig[name] ?? null
      snapshot.platformOverrides[key][name] = snapshot.commonConfig[name] ?? null
    }
  }
  return snapshot
}
