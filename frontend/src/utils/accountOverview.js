const labels = {
  fans: ['粉丝', '粉丝数', '总粉丝量', '关注者'],
  likes: ['获赞', '获赞数', '点赞数'],
  likesAndSaves: ['获赞与收藏'],
}

function countValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  if (typeof value !== 'string') return null
  const match = value.replace(/[,\s]/g, '').match(/^(\d+(?:\.\d+)?)(万|亿)?$/)
  return match ? Number(match[1]) * (match[2] === '亿' ? 1e8 : match[2] === '万' ? 1e4 : 1) : null
}

export function summarizeAccounts(accounts) {
  const groups = new Map()
  const emptyMetric = () => ({ total: 0, known: 0 })
  const totals = { fans: emptyMetric(), likes: emptyMetric(), likesAndSaves: emptyMetric() }
  for (const account of accounts) {
    const type = String(account.type)
    if (!groups.has(type)) groups.set(type, { type, name: account.platform || '未知平台', accounts: 0, fans: emptyMetric(), likes: emptyMetric(), likesAndSaves: emptyMetric() })
    const group = groups.get(type)
    group.accounts++
    for (const [key, names] of Object.entries(labels)) {
      const stats = Array.isArray(account.stats) ? account.stats : []
      const stat = stats.find(stat => names.includes(stat?.NAME) && countValue(stat.COUNT) !== null)
      if (!stat) continue
      const value = countValue(stat.COUNT)
      totals[key].total += value
      totals[key].known++
      group[key].total += value
      group[key].known++
    }
  }
  return { accounts: accounts.length, platforms: groups.size, totals, groups: [...groups.values()] }
}
