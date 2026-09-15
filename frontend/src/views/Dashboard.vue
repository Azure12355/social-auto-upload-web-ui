<template>
  <div class="dashboard" v-loading="loading">
    <WorkspaceOverview :accounts="accountStore.accounts" />
    <div class="dashboard-main">
      <AccountProfileCard :accounts="accountStore.accounts">
        <template #creation="{ account }">
          <section class="panel create-panel">
            <div class="section-heading"><h2>新的创作</h2><router-link to="/drafts" aria-label="查看草稿箱">草稿箱 <el-icon><ArrowRight /></el-icon></router-link></div>
            <div class="creation-actions">
              <router-link class="creation-card creation-card-image" to="/image-publish"><img src="/creation/image-note.png" alt="" /><span><strong>发布图文</strong><small>png、jpg、jpeg</small></span></router-link>
              <router-link class="creation-card creation-card-video" :to="{ path: '/publish-center', query: { platform: account?.platform === '抖音' ? 'douyin' : account?.platform === '小红书' ? 'xiaohongshu' : undefined, account: account?.id, mode: account && !['抖音', '小红书'].includes(account.platform) ? 'multi' : undefined } }"><img src="/creation/video-note.png" alt="" /><span><strong>发布视频</strong><small>支持 mp4、mov</small></span></router-link>
              <router-link class="creation-card creation-card-live" to="/material-management"><img src="/creation/live.png" alt="" /><span><strong>上传素材</strong><small>图片与视频</small></span></router-link>
            </div>
          </section>
        </template>
      </AccountProfileCard>
      <section class="panel materials-panel">
        <div class="section-heading"><h2>最近素材</h2><router-link to="/material-management">查看全部 <el-icon><ArrowRight /></el-icon></router-link></div>
      <el-table
        :data="recentMaterials"
        style="width: 100%"
        v-loading="loading"
        class="materials-table"
      >
        <el-table-column prop="original_filename" label="文件名" min-width="180">
          <template #default="scope">
            <span class="filename-cell">{{ scope.row.original_filename }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="file_size" label="大小" width="120">
          <template #default="scope">
            <span class="size-cell">{{ (scope.row.file_size / 1024 / 1024).toFixed(2) }} MB</span>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="100">
          <template #default="scope">
            <span
              class="type-tag"
              :class="{
                'type-video': getFileType(scope.row.file_type) === '视频',
                'type-image': getFileType(scope.row.file_type) === '图片',
                'type-other': getFileType(scope.row.file_type) === '其他'
              }"
            >
              {{ getFileType(scope.row.file_type) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="upload_time" label="上传时间" min-width="150">
          <template #default="scope">
            <span class="time-cell">{{ scope.row.upload_time }}</span>
          </template>
        </el-table-column>
      </el-table>
      </section>
    </div>
    <aside class="dashboard-aside" aria-label="账号状态与发布平台">
      <section class="panel account-panel">
        <div class="section-heading"><h2>账号状态</h2><span class="muted">共 {{ accountStats.total }} 个</span></div>
        <div class="account-status-grid" aria-label="最近记录的账号状态">
          <div class="account-status-item status-normal"><span><CircleCheck :size="14" aria-hidden="true" />正常账号</span><strong>{{ accountStats.normal }}</strong></div>
          <div class="account-status-item status-abnormal"><span><CircleAlert :size="14" aria-hidden="true" />异常账号</span><strong>{{ accountStats.abnormal }}</strong></div>
        </div>
        <p v-if="accountStats.total > accountStats.normal + accountStats.abnormal" class="pending-accounts">另有 {{ accountStats.total - accountStats.normal - accountStats.abnormal }} 个账号待验证</p>
        <p class="account-status-hint">发布前检查登录状态，避免上传中断。</p>
        <el-button :loading="isChecking" :disabled="accountStats.total === 0" @click="handleBatchCheck">{{ isChecking ? '正在检查' : '检查账号状态' }}</el-button>
      </section>
      <section class="panel platform-panel">
        <div class="section-heading"><h2>发布平台</h2><span class="muted">{{ platformList.length }} 个平台</span></div>
        <div class="platform-list">
          <div v-for="platform in sortedPlatforms" :key="platform.id" class="platform-entry" :style="{ '--platform-accent': platform.color || '#2563eb' }">
            <router-link class="platform-entry-link" to="/account-management" :aria-label="`${platform.name}，${platform.count} 个账号，管理账号`">
              <img v-if="getPlatformLogo(platform.key)" :src="getPlatformLogo(platform.key)" :alt="platform.name" />
              <span>{{ platform.name }}</span>
              <small class="platform-count" :class="{ connected: platform.count > 0 }">{{ platform.count > 0 ? `${platform.count} 个账号` : '未添加' }}</small>
            </router-link>
            <button class="platform-add-button" :disabled="appStore.isPlatformDisabled(platform.key)" :aria-label="`添加${platform.name}账号`" :title="appStore.isPlatformDisabled(platform.key) ? '该平台已加入黑名单' : `添加${platform.name}账号`" @click="openPlatformLogin(platform.key)"><Plus :size="13" aria-hidden="true" />添加账号</button>
          </div>
        </div>
      </section>
    </aside>
    <LoginDialog v-model="platformLoginVisible" :platform-key="loginPlatformKey" @success="fetchDashboardData" />
  </div>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import AccountProfileCard from '@/components/AccountProfileCard.vue'
import WorkspaceOverview from '@/components/WorkspaceOverview.vue'
import LoginDialog from '@/components/LoginDialog.vue'
import { ArrowRight } from '@/icons'
import { CircleCheck, CircleAlert, Plus } from '@lucide/vue'
import { ElMessage } from 'element-plus'
import { accountApi } from '@/api/account'
import { materialsApi } from '@/api/materials'
import { useAccountStore } from '@/stores/account'
import { useAppStore } from '@/stores/app'
import {
  platformList, getPlatformByKey,
} from '@/config/platforms'

const accountStore = useAccountStore()
const appStore = useAppStore()
const loading = ref(false)
const isChecking = ref(false)
const platformLoginVisible = ref(false)
const loginPlatformKey = ref('')
const openPlatformLogin = key => {
  loginPlatformKey.value = key
  platformLoginVisible.value = true
}
// 批量检查账号
const handleBatchCheck = async () => {
  if (isChecking.value) return
  isChecking.value = true
  try {
    const res = await accountApi.getValidAccounts()
    if (res.code === 200 && res.data) {
      accountStore.setAccounts(res.data)
      ElMessage.success('账号检查完成')
    } else {
      ElMessage.error(res.msg || '检查失败')
    }
  } catch (error) {
    console.error('批量检查失败:', error)
    ElMessage.error('批量检查失败')
  } finally {
    isChecking.value = false
  }
}

// 账号统计数据 - 从真实数据计算
const accountStats = computed(() => {
  const accounts = accountStore.accounts
  const normal = accounts.filter(a => a.status === '正常').length
  const abnormal = accounts.filter(a => a.status !== '正常' && a.status !== '验证中').length
  return {
    total: accounts.length,
    normal,
    abnormal
  }
})

// 已接入平台列表 — 参考 DraftBox.channels 风格:
// 有账号的平台排前面 + count 降序,展示全部 15 个平台
const sortedPlatforms = computed(() => {
  return platformList
    .map(p => ({
      id: p.id,
      key: p.key,
      name: p.name,
      color: p.color,
      count: accountStore.accounts.filter(a => a.platform === p.name).length,
    }))
    .sort((a, b) => b.count - a.count || a.id - b.id)
})

onMounted(() => fetchDashboardData())

// 复用 platforms.js 的 getPlatformLogo (按 key 查 logo)
function getPlatformLogo(platformKey) {
  return getPlatformByKey(platformKey)?.logo || null
}

// 最近上传的素材（最多显示5条）
const recentMaterials = computed(() => {
  return [...appStore.materials]
    .sort((a, b) => new Date(b.upload_time) - new Date(a.upload_time))
    .slice(0, 5)
})

// 获取文件类型
const FILE_TYPE_MAP = { video: '视频', image: '图片' }
const getFileType = (fileType) => FILE_TYPE_MAP[fileType] || '其他'

// 加载数据
const fetchDashboardData = async () => {
  loading.value = true
  try {
    // 并行获取账号和素材数据
    const [accountRes, materialRes] = await Promise.allSettled([
      accountApi.getAccounts(),
      materialsApi.list({ page_size: 200 })
    ])

    if (accountRes.status === 'fulfilled' && accountRes.value.code === 200) {
      accountStore.setAccounts(accountRes.value.data)
    }
    if (materialRes.status === 'fulfilled' && materialRes.value.code === 200) {
      appStore.setMaterials(materialRes.value.data.items || [])
    }
  } catch (error) {
    console.error('获取仪表盘数据失败:', error)
  } finally {
    loading.value = false
  }
}

</script>
<style scoped>
.dashboard { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 22px; max-width: 1680px; margin: 0 auto; }
.dashboard-main, .dashboard-aside { display: flex; flex-direction: column; gap: 22px; min-width: 0; }
.panel { background: var(--bg-elevated); border: 1px solid var(--border-light); border-radius: 20px; padding: 24px; min-width: 0; } h2 { font-size: 17px; font-weight: 600; margin: 0; }
p { color: var(--text-secondary); line-height: 1.7; margin: 0; }
a { color: #2563eb; } .section-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 24px; } .section-heading a { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; }
.muted { color: var(--text-muted); font-size: 12px; }
.dashboard-main { container-type: inline-size; container-name: profile-workspace; }
.create-panel { display: flex; flex-direction: column; padding: 14px; border: 0; border-radius: 20px; }
.create-panel .section-heading { gap: 6px; margin-bottom: 8px; }
.create-panel h2 { font-size: 14px; font-weight: 600; white-space: nowrap; }
.create-panel .section-heading a { font-size: 11px; gap: 2px; white-space: nowrap; }
.creation-actions { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: minmax(72px, 1fr) minmax(88px, 1fr); gap: 8px; }
.creation-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-width: 0; min-height: 80px; padding: 8px 6px; border: 0; border-radius: 10px; color: #333; text-align: center; transition: transform .2s ease, filter .2s ease; }
.creation-card-image { background: #fff3e8; grid-column: 1; grid-row: 2; }
.creation-card-video { background: #edf4ff; grid-column: 1 / -1; grid-row: 1; flex-direction: row; gap: 12px; text-align: left; }
.creation-card-live { background: #ffedf1; grid-column: 2; grid-row: 2; }
.creation-card > img { display: block; width: 32px; height: 32px; flex-shrink: 0; object-fit: contain; }
.creation-card-video > img { width: 40px; height: 40px; }
.creation-card > span { min-width: 0; }
.creation-card strong { display: block; font-size: 13px; font-weight: 600; line-height: 1.5; }
.creation-card-video strong { font-size: 15px; }
.creation-card small { display: block; margin-top: 4px; font-size: 10px; font-weight: 400; color: #8a8580; line-height: 1.5; }
.creation-card:hover { transform: translateY(-2px); filter: brightness(.985); }
@container profile-workspace (max-width: 680px) {
  .create-panel { padding: 16px; }
  .creation-card { min-height: 90px; }
}
.account-panel { padding: 20px; align-self: start; width: 100%; }
.account-panel .section-heading { margin-bottom: 12px; }
.account-status-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.account-status-item { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 6px; border: 1px solid; border-radius: 8px; padding: 10px 8px; }
.account-status-item > span { display: flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.account-status-item svg { flex-shrink: 0; }
.account-status-item strong { color: #171717; font-size: 20px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
.status-normal { background: #ecfdf3; border-color: #bbebcf; color: #078443; }
.status-abnormal { background: #fff1f2; border-color: #ffc9ce; color: #df3045; }
.account-panel .account-status-hint { margin: 10px 0; font-size: 12px; color: var(--text-secondary); }
.account-panel .pending-accounts { margin-top: 10px; color: var(--text-muted); font-size: 12px; }
.account-panel .el-button { width: 100%; }
.platform-list { display: flex; flex-direction: column; gap: 6px; max-height: 500px; overflow: auto; }.platform-list a { display: flex; align-items: center; gap: 12px; padding: 10px 0; color: var(--text-primary); font-size: 13px; }.platform-list img { width: 28px; height: 28px; border-radius: 8px; object-fit: contain; }.platform-list small { margin-left: auto; color: var(--text-muted); font-size: 12px; }.platform-list .connected { color: #2563eb; }.size-cell,.time-cell { font-size: 12px; color: var(--text-secondary); }.type-tag { padding: 4px 8px; background: #f2f4f7; border-radius: 5px; font-size: 12px; }
.platform-entry { position: relative; flex-shrink: 0; border-radius: 8px; }
.platform-list .platform-entry-link { position: relative; padding-right: 84px; min-height: 48px; }
.platform-entry-link > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.platform-entry-link > img { flex-shrink: 0; }
.platform-list .platform-count { position: absolute; right: 0; transition: opacity .2s ease, transform .3s ease; }
.platform-add-button { position: absolute; right: 0; top: 50%; display: inline-flex; align-items: center; justify-content: center; gap: 3px; padding: 7px 8px; border: 1px solid var(--platform-accent); border-radius: 7px; background: var(--platform-accent); color: #fff; font-size: 11px; font-weight: 700; white-space: nowrap; cursor: pointer; opacity: 0; pointer-events: none; transform: translate(12px, -50%); transition: opacity .3s ease, transform .35s cubic-bezier(.22, 1, .36, 1), background-color .2s ease; }
.platform-entry:hover .platform-add-button, .platform-entry:focus-within .platform-add-button { opacity: 1; pointer-events: auto; transform: translate(0, -50%); }
.platform-entry:hover .platform-count, .platform-entry:focus-within .platform-count { opacity: 0; transform: translateX(-8px); }
.platform-add-button:hover { background: color-mix(in srgb, var(--platform-accent) 88%, black); border-color: color-mix(in srgb, var(--platform-accent) 88%, black); }
.platform-add-button:disabled { cursor: not-allowed; filter: grayscale(1); }
.platform-add-button:focus-visible { outline: 2px solid var(--platform-accent); outline-offset: 2px; }
@media (hover: none) { .platform-add-button { opacity: 1; pointer-events: auto; transform: translate(0, -50%); } .platform-count { display: none; } }
/* Park both right-hand cards below the header and fill the available viewport. */
@media(min-width: 1201px) {
  .dashboard-aside { position: sticky; top: 68px; align-self: start; height: calc(100dvh - 96px); min-height: 0; }
  .dashboard-main { align-self: start; }
  .dashboard-aside .account-panel { flex: 0 0 auto; }
  .dashboard-aside .platform-panel { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; }
  .dashboard-aside .platform-panel .section-heading { flex-shrink: 0; }
  .dashboard-aside .platform-list { flex: 1; min-height: 0; max-height: none; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #cbd0d6 transparent; }
  .dashboard-aside .platform-list a { flex-shrink: 0; }
}
@media(max-width: 1200px) { .dashboard { grid-template-columns: minmax(0, 1fr); }.dashboard-aside { display: grid; grid-template-columns: 1fr 1fr; }.platform-list { max-height: 260px; } }
@media(max-width: 760px) { .dashboard-aside { grid-template-columns: 1fr; }.panel { padding: 20px; }.muted { display: none; } }
</style>
