import { defineStore } from 'pinia'
import { ref } from 'vue'
import { platformIdToName } from '@/config/platforms'
import { accountApi } from '@/api/account'

export const useAccountStore = defineStore('account', () => {
  // 存储所有账号信息
  const accounts = ref([])
  
  // 设置账号列表
  const setAccounts = (accountsData) => {
    // 后端 SELECT * 列顺序:id/type/filePath/userName/status/avatar/fans/likes/follows/stats,
    // 然后 row.append(tags) → tags 为最后一列。stats 是 JSON 字符串,需要解析。
    accounts.value = accountsData.map(item => {
      let stats = []
      const rawStats = item[9]
      if (typeof rawStats === 'string' && rawStats) {
        try { stats = JSON.parse(rawStats) } catch { stats = [] }
      } else if (Array.isArray(rawStats)) {
        stats = rawStats
      }
      return {
        ...(item[11] || {}),
        id: item[0],
        type: item[1],
        filePath: item[2],
        name: item[3],
        status: item[4] === -1 ? '验证中' : (item[4] === 1 ? '正常' : '异常'),
        platform: platformIdToName[item[1]] || '未知',
        avatar: item[5] || '',
        fans: item[6] || 0,
        likes: item[7] || 0,
        follows: item[8] || 0,
        stats,
        tags: item[10] || [],
        snapshotSupported: item.length > 11
      }
    })
    // Loading an account list shows cache immediately; collectors run sequentially.
    refreshStaleProfiles()
  }
  
  // 添加账号
  const addAccount = (account) => {
    accounts.value.push(account)
  }
  
  // 更新账号
  const updateAccount = (id, updatedAccount) => {
    const index = accounts.value.findIndex(acc => acc.id === id)
    if (index !== -1) {
      accounts.value[index] = { ...accounts.value[index], ...updatedAccount }
    }
  }
  
  // 删除账号
  const deleteAccount = (id) => {
    accounts.value = accounts.value.filter(acc => acc.id !== id)
  }
  
  // 根据平台获取账号
  const getAccountsByPlatform = (platform) => {
    return accounts.value.filter(acc => acc.platform === platform)
  }

  const syncingIds = ref(new Set())
  const syncErrors = ref({})
  const attempts = new Map()
  let refreshing = false

  const syncAccount = async (id, force = true) => {
    if (syncingIds.value.has(id)) return
    syncingIds.value.add(id)
    attempts.set(id, Date.now())
    syncErrors.value[id] = ''
    try {
      const res = await accountApi.syncProfile(id, force)
      if (res.busy) {
        syncErrors.value[id] = res.msg
        return res
      }
      if (res.data) updateAccount(id, res.data)
      if (res.cached && !res.data?.syncedAt) syncErrors.value[id] = '暂未取得数据，请稍后再试'
      return res
    } catch (error) {
      syncErrors.value[id] = error.response?.data?.msg || error.message || '同步失败，已保留上次数据；请稍后重试'
      throw error
    } finally {
      syncingIds.value.delete(id)
    }
  }

  const refreshStaleProfiles = async () => {
    if (refreshing) return
    refreshing = true
    try {
      for (const account of accounts.value) {
        // Core profile collection supports Xiaohongshu and Douyin.
        if (![1, 3, 4, 5].includes(Number(account.type)) || account.status !== '正常' || !account.snapshotSupported) continue
        const last = Math.max(Date.parse(account.syncedAt || '') || 0, attempts.get(account.id) || 0)
        if (Date.now() - last < 300000) continue
        try { await syncAccount(account.id, false) } catch { /* shown beside cached data */ }
      }
    } finally { refreshing = false }
  }

  const allTags = ref([])

  const loadTags = async () => {
    try {
      const res = await accountApi.getTags()
      if (res.code === 200 && res.data) {
        allTags.value = res.data
      }
    } catch (e) {
      console.error('加载标签失败:', e)
    }
  }
  
  return {
    accounts,
    syncingIds,
    syncErrors,
    syncAccount,
    setAccounts,
    addAccount,
    updateAccount,
    deleteAccount,
    getAccountsByPlatform,
    allTags,
    loadTags
  }
})