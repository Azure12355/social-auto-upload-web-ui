<template>
  <div class="profile-creation-row" :class="{ 'has-creation': !!$slots.creation }">
  <section class="profile-card" aria-label="当前账号名片">
    <el-avatar class="profile-avatar" :size="56" :src="avatarUrl" :key="avatarUrl">
      <UserRound :size="26" />
    </el-avatar>
    <div class="profile-content">
      <div class="profile-heading">
        <h1>{{ currentAccount ? currentAccount.name || '未命名账号' : '我的创作台' }}</h1>
        <template v-if="currentAccount">
          <img v-if="platformLogo" class="profile-platform-logo" :src="platformLogo" alt="" aria-hidden="true" />
          <span class="platform-label" :style="{ '--platform-color': platformColor }">{{ currentAccount.platform }}</span>
          <span class="status-label" :class="statusClass" title="展示最近一次记录的登录状态"><CircleCheck v-if="statusClass === 'normal'" :size="14" aria-hidden="true" /><CircleAlert v-else-if="statusClass === 'expired'" :size="14" aria-hidden="true" />{{ statusText }}</span>
        </template>
      </div>
      <button v-if="currentAccount?.platformAccountId" class="account-id text-button" @click="copyAccountId"><Copy :size="13" />账号 ID：{{ currentAccount.platformAccountId }}</button>
    </div>
    <el-popover v-if="accounts.length" v-model:visible="switcherVisible" placement="bottom-end" :width="300" trigger="click">
      <template #reference><button class="switch-button" aria-label="切换首页展示账号" :aria-expanded="switcherVisible"><ArrowLeftRight :size="15" />切换账号</button></template>
      <div class="account-switcher">
        <p class="switcher-hint">仅切换首页展示，不影响发布账号</p>
        <section v-for="group in groups" :key="group.platform" class="account-group">
          <h2>{{ group.platform }}</h2>
          <button v-for="account in group.accounts" :key="account.id" class="account-option" :class="{ selected: account.id === currentAccount?.id }" :aria-pressed="account.id === currentAccount?.id" @click="selectAccount(account.id)">
            <el-avatar :size="32" :src="proxyAvatar(account.avatar)"><UserRound :size="16" /></el-avatar>
            <span class="option-text"><strong>{{ account.name || '未命名账号' }}</strong><small>{{ account.status === '正常' ? '登录状态正常' : account.status === '验证中' ? '待验证' : '登录已失效' }}</small></span>
            <Check v-if="account.id === currentAccount?.id" :size="16" />
          </button>
        </section>
      </div>
    </el-popover>
    <div class="profile-details">
      <p class="profile-description" :class="{ expanded: descriptionExpanded }">{{ description }}</p>
      <button v-if="description.length > 48" class="text-button expand-button" @click="descriptionExpanded = !descriptionExpanded" :aria-expanded="descriptionExpanded">{{ descriptionExpanded ? '收起' : '展开简介' }}</button>
      <div v-if="profileStats.length" class="profile-stats" aria-label="最近同步的账号数据" title="来自最近一次账号资料同步，并非实时数据">
        <span v-for="(stat, index) in profileStats" :key="`${stat.NAME}-${index}`"><strong>{{ stat.COUNT }}</strong>{{ stat.NAME }}</span>
      </div>
      <p v-if="Number(currentAccount?.type) === 2 && !currentAccount?.syncedAt" class="sync-caption">展示本地已保存的账号数据，采集时间未记录；暂未接入近期播放及互动统计。</p>
      <div class="profile-footer">
        <span>共 <strong>{{ accounts.length }}</strong> 个账号</span>
        <span>已接入 <strong>{{ platformCount }}</strong> 个平台</span>
        <router-link to="/account-management">{{ currentAccount ? '管理账号' : '添加账号' }}<ChevronRight :size="14" /></router-link>
        <el-button v-if="currentAccount && statusClass === 'expired'" type="primary" size="small" round @click="openRelogin">重新登录</el-button>
      </div>
    </div>
  </section>
  <slot name="creation" :account="currentAccount" />
  </div>
  <section v-if="currentAccount && [1, 3, 4, 5].includes(Number(currentAccount.type))" class="analytics-panel">
    <div class="analytics-heading">
      <div class="analytics-title"><h2>账号数据概览</h2><span v-if="syncing" class="sync-indicator sync-running" role="status" aria-live="polite"><LoaderCircle :size="16" aria-hidden="true" />正在同步数据</span><span v-else-if="syncFailureLabel" class="sync-indicator sync-failed" role="alert"><CircleAlert :size="16" aria-hidden="true" />{{ syncFailureLabel }}</span><span v-else-if="overview?.syncedAt && overview?.metrics?.length" class="sync-indicator sync-success" role="status"><CircleCheck :size="16" aria-hidden="true" />同步成功</span></div>
      <div class="analytics-actions">
        <button v-for="days in (Number(currentAccount.type) === 4 ? [] : [7, 30])" :key="days" :aria-pressed="selectedDays === days" @click="selectedDays = days">近 {{ days }} 日</button>
        <el-button :loading="syncing" :disabled="syncing" @click="refreshProfile">{{ syncing ? '同步中…' : '更新数据' }}</el-button>
      </div>
    </div>
    <div class="sync-details">
      <p class="sync-caption"><template v-if="overview?.period">统计周期 <span class="sync-period">{{ overview.period }}</span><span class="sync-separator">·</span></template>上次同步 <span class="sync-time">{{ currentAccount.syncedAt ? new Date(overview?.syncedAt || currentAccount.syncedAt).toLocaleString('zh-CN') : '尚未同步' }}</span></p>
      <p class="sync-caption"><span class="sync-note-label">更新说明</span>{{ overview?.updateNote || '平台统计存在延迟，以平台实际更新为准。' }}</p>
      <p v-if="syncNotice" class="sync-caption sync-warning" role="status"><CircleAlert :size="13" aria-hidden="true" /><span>{{ syncNotice }}</span></p>
    </div>
    <div v-if="overview?.metrics?.length" class="analytics-grid">
      <div v-for="metric in overview.metrics" :key="metric.name"><span>{{ metric.name }}</span><strong>{{ metric.value }}</strong><small v-if="metric.change != null" :class="changeTone(metric)">环比 {{ metric.change }}</small></div>
    </div>
    <p v-else class="sync-caption">{{ syncing ? '正在读取账号资料和核心统计…' : Number(currentAccount.type) === 4 ? '已接入账号资料与累计统计；近期统计尚未接入。' : '暂无该时段数据，点击“更新数据”同步。' }}</p>
  </section>
  <LoginDialog v-model="reloginVisible" mode="relogin" :account="reloginAccount" @success="onReloginSuccess" />
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { UserRound, Copy, ChevronRight, ArrowLeftRight, Check, CircleCheck, CircleAlert, LoaderCircle } from '@lucide/vue'
import { ElMessage } from 'element-plus'
import { getPlatformById } from '@/config/platforms'
import { proxyAvatar } from '@/utils/avatar'
import { selectProfileAccount } from '@/utils/accountProfile'
import { useAccountStore } from '@/stores/account'
import LoginDialog from '@/components/LoginDialog.vue'

const props = defineProps({ accounts: { type: Array, default: () => [] } })
const emit = defineEmits(['login-success'])
const reloginVisible = ref(false)
const reloginAccount = ref(null)
function openRelogin() {
  if (!currentAccount.value) return
  reloginAccount.value = { ...currentAccount.value }
  reloginVisible.value = true
}
function onReloginSuccess({ accountId }) {
  if (accountId) accountStore.updateAccount(accountId, { status: '正常' })
  emit('login-success', { accountId })
}
const storageKey = 'dashboard_profile_account_id'
const selectedId = ref(localStorage.getItem(storageKey))
const switcherVisible = ref(false)
const descriptionExpanded = ref(false)
const currentAccount = computed(() => selectProfileAccount(props.accounts, selectedId.value))
const accountStore = useAccountStore()
const selectedDays = ref(7)
function changeTone(metric) {
  const value = Number.parseFloat(metric.change)
  if (!Number.isFinite(value) || value === 0) return 'change-neutral'
  const improving = metric.name === '取消关注' ? value < 0 : value > 0
  return improving ? 'change-positive' : 'change-negative'
}
const overview = computed(() => currentAccount.value?.analytics?.[selectedDays.value])
const syncing = computed(() => accountStore.syncingIds.has(currentAccount.value?.id))
const syncError = computed(() => accountStore.syncErrors[currentAccount.value?.id])
const syncFailureLabel = computed(() => {
  if (syncError.value) return '同步失败'
  const warnings = currentAccount.value?.warnings || []
  if (warnings.some(message => /统计未完整取得|数据中心暂不可用/.test(message))) return '统计同步失败'
  return warnings.some(message => /未取得|失败|未完成/.test(message)) ? '部分同步失败' : ''
})
const syncNotice = computed(() => {
  const grouped = new Map()
  for (const warning of currentAccount.value?.warnings || []) {
    const match = warning.match(/^近\s*(7|30)\s*日(.*)$/)
    const key = match ? match[2].trim() : warning
    if (!grouped.has(key)) grouped.set(key, [])
    if (match && !grouped.get(key).includes(match[1])) grouped.get(key).push(match[1])
  }
  const notices = [...grouped].map(([message, days]) => days.length
    ? `${days.sort((a, b) => Number(a) - Number(b)).map(day => `近 ${day} 日`).join('、')}${message}`
    : message)
  if (syncError.value) notices.unshift(syncError.value)
  return [...new Set(notices)].join('；')
})
async function refreshProfile() {
  if (!currentAccount.value || syncing.value) return
  try { await accountStore.syncAccount(currentAccount.value.id) } catch { /* error shown above cached metrics */ }
}
const avatarUrl = computed(() => proxyAvatar(currentAccount.value?.avatar || ''))
const platformLogo = computed(() => getPlatformById(Number(currentAccount.value?.type))?.logo || '')
const platformColor = computed(() => getPlatformById(Number(currentAccount.value?.type))?.color || '#626872')
const platformCount = computed(() => new Set(props.accounts.map(account => account.type)).size)
const description = computed(() => currentAccount.value
  ? currentAccount.value.description?.trim() || '账号简介暂未同步'
  : '添加账号，开始管理你的创作')
const profileStats = computed(() => {
  const stats = currentAccount.value?.stats
  return Array.isArray(stats)
    ? stats.filter(stat => stat && stat.NAME && stat.COUNT !== null && stat.COUNT !== undefined)
      .slice().sort((a, b) => (a.SORT ?? 999) - (b.SORT ?? 999))
    : []
})
const statusText = computed(() => currentAccount.value?.status === '正常' ? '登录状态正常' : currentAccount.value?.status === '验证中' ? '待验证' : '登录已失效')
const statusClass = computed(() => currentAccount.value?.status === '正常' ? 'normal' : currentAccount.value?.status === '验证中' ? 'pending' : 'expired')
const groups = computed(() => {
  const result = new Map()
  for (const account of props.accounts) {
    if (!result.has(account.platform)) result.set(account.platform, { platform: account.platform, accounts: [] })
    result.get(account.platform).accounts.push(account)
  }
  return [...result.values()].sort((a, b) => Number(b.platform === '抖音') - Number(a.platform === '抖音'))
})
watch(() => currentAccount.value?.id, () => { descriptionExpanded.value = false })
function selectAccount(id) {
  selectedId.value = String(id)
  localStorage.setItem(storageKey, String(id))
  switcherVisible.value = false
}
async function copyAccountId() {
  try {
    await navigator.clipboard.writeText(String(currentAccount.value.platformAccountId))
    ElMessage.success('账号 ID 已复制')
  } catch {
    ElMessage.error('复制失败，请手动复制')
  }
}
</script>

<style scoped>
.analytics-panel { background: var(--bg-elevated); border: 1px solid var(--border-light); border-radius: 20px; padding: 24px; min-width: 0; }
.analytics-heading, .analytics-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.analytics-heading { justify-content: space-between; }
.analytics-title { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.sync-indicator { display: inline-flex; align-items: center; gap: 7px; padding: 6px 10px; border-radius: 999px; color: #2563eb; background: #edf3ff; font-size: 13px; font-weight: 600; }
.sync-indicator.sync-failed { color: #dc2626; background: #fff1f2; border: 1px solid #fecdd3; }
.sync-indicator.sync-success { color: #15803d; background: #ecfdf3; border: 1px solid #bbf7d0; }
.sync-indicator.sync-running svg { animation: profile-sync-spin 1s linear infinite; }
@keyframes profile-sync-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .sync-indicator svg { animation: none; } }
.analytics-heading h2 { font-size: 17px; margin: 0; }
.analytics-actions > button:not(.el-button) { border: 0; background: transparent; color: #626872; padding: 6px 8px; cursor: pointer; font: inherit; }
.analytics-actions > button[aria-pressed="true"] { background: #edf1f6; border-radius: 6px; color: #171717; }
.sync-caption { color: var(--text-muted); font-size: 12px; font-weight: 500; line-height: 1.8; margin: 14px 0 0; }
.sync-details { display: grid; gap: 5px; margin-top: 14px; }
.sync-details .sync-caption { margin: 0; line-height: 1.65; }
.sync-period { color: #2563eb; font-weight: 600; }
.sync-time { color: var(--text-primary); font-weight: 650; font-variant-numeric: tabular-nums; }
.sync-separator { margin: 0 8px; color: var(--text-muted); }
.sync-note-label { color: var(--text-secondary); font-weight: 600; margin-right: 8px; }
.sync-details .sync-warning { display: flex; align-items: baseline; gap: 5px; color: #b65b12; }
.sync-warning svg { flex-shrink: 0; align-self: start; margin-top: 3px; }
.analytics-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px 20px; margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--border-light); }
.analytics-grid > div { display: flex; flex-direction: column; gap: 10px; }
.analytics-grid span { color: var(--text-secondary); font-size: 13px; }
.analytics-grid small { color: var(--text-muted); font-size: 12px; font-weight: 500; }
.analytics-grid .change-positive { color: var(--data-positive); }
.analytics-grid .change-negative { color: var(--data-negative); }
.analytics-grid strong { font-size: 26px; font-weight: 800; line-height: 1.2; letter-spacing: -0.4px; font-variant-numeric: tabular-nums; color: var(--data-primary); }
@media (max-width: 700px) { .analytics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.profile-creation-row { min-width: 0; }
.profile-creation-row.has-creation { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 3fr); gap: 16px; align-items: stretch; }
.profile-creation-row > .profile-card { min-width: 0; }
@container profile-workspace (max-width: 680px) {
  .profile-creation-row.has-creation { grid-template-columns: minmax(0, 1fr); }
}
.profile-card { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; align-items: center; gap: 16px 18px; background: var(--bg-elevated); border: 1px solid var(--border-light); border-radius: 20px; padding: 24px; }
.profile-avatar { flex-shrink: 0; background: #eff5ff; color: #2563eb; border-radius: 50%; }
.profile-content { min-width: 0; }
.profile-details { grid-column: 1 / -1; min-width: 0; }
.profile-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 6px; }
h1 { margin: 0; font-size: 21px; font-weight: 700; line-height: 1.4; overflow-wrap: anywhere; }
.profile-platform-logo { width: 22px; height: 22px; object-fit: contain; border-radius: 5px; flex-shrink: 0; }
.platform-label, .status-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  box-sizing: border-box;
}
.platform-label { background: color-mix(in srgb, var(--platform-color) 9%, white); color: var(--platform-color); }
.status-label { gap: 5px; }
.status-label svg { flex-shrink: 0; }
.normal { color: #079447; background: #e8faef; }
.pending { color: #777; background: #f3f4f5; }
.expired { color: #b45309; background: #fff7ed; }
.profile-stats { display: flex; flex-wrap: wrap; gap: 12px 24px; margin-top: 16px; color: var(--text-secondary); font-size: 12px; }
.profile-stats span { display: inline-flex; align-items: baseline; gap: 5px; }
.profile-stats strong { color: var(--data-primary); font-size: 18px; font-weight: 800; font-variant-numeric: tabular-nums; }
.profile-description { margin-top: 0; font-weight: 500; color: var(--text-secondary); font-size: 13px; line-height: 1.7; white-space: pre-line; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.profile-description.expanded { display: block; }
.text-button { color: #2563eb; font-size: 12px; }.expand-button { margin-top: 4px; }
.account-id { display: flex; gap: 6px; align-items: center; margin-top: 0; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.profile-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--border-light); font-size: 12px; color: var(--text-secondary); }
.profile-footer strong { font-weight: 600; color: var(--text-primary); }.profile-footer a { display: inline-flex; align-items: center; gap: 4px; color: #2563eb; }
.switch-button { align-self: center; display: flex; align-items: center; gap: 6px; padding: 8px 10px; border: 1px solid #e8eaee; border-radius: 8px; font-size: 12px; color: #525861; white-space: nowrap; }.switch-button:hover { background: #f8f8f8; }
.account-switcher { max-height: 340px; overflow-y: auto; }.switcher-hint { color: #9298a1; font-size: 12px; margin-bottom: 14px; }.account-group h2 { font-size: 12px; font-weight: 600; color: #737982; margin: 12px 8px 6px; }
.account-option { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px; border-radius: 8px; text-align: left; }.account-option:hover,.account-option.selected { background: #f3f4f5; }.option-text { min-width: 0; flex: 1; }.option-text strong { display: block; font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.option-text small { display: block; margin-top: 3px; font-size: 11px; color: #9298a1; }
@media(max-width: 760px) {
  .profile-card { padding: 16px; gap: 10px; }
  .profile-avatar { width: 48px !important; height: 48px !important; }
  h1 { font-size: 19px; }
  .analytics-panel { padding: 20px; }
  .profile-stats { gap: 8px 16px; }
  .analytics-grid strong { font-size: 24px; }
}
.profile-creation-row .profile-card { grid-template-columns: 48px minmax(0, 1fr) auto; align-content: start; gap: 12px; padding: 18px; }
.profile-creation-row .profile-avatar { width: 48px !important; height: 48px !important; }
.profile-creation-row .profile-card > .switch-button { grid-column: 3; grid-row: 1; align-self: start; justify-self: end; padding: 6px 8px; gap: 4px; }
.profile-creation-row .profile-heading { gap: 6px; margin-bottom: 4px; }
.profile-creation-row h1 { font-size: 18px; }
.profile-creation-row .profile-stats { margin-top: 10px; }
.profile-creation-row .profile-footer { margin-top: 12px; padding-top: 10px; }
@media(max-width: 480px) {
  .profile-creation-row .profile-card { grid-template-columns: 40px minmax(0, 1fr) auto; padding: 14px; gap: 8px; }
  .profile-creation-row .profile-avatar { width: 40px !important; height: 40px !important; }
  .profile-creation-row .switch-button { font-size: 11px; }
  .profile-creation-row h1 { font-size: 16px; }
  .profile-creation-row .account-id { overflow-wrap: anywhere; text-align: left; }
}
</style>
