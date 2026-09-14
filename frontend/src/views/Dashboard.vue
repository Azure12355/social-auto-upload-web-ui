<template>
  <div class="dashboard" v-loading="loading">
    <div class="dashboard-main">
      <section class="welcome-panel">
        <span class="workspace-avatar"><el-icon><User /></el-icon></span>
        <div><h1>我的创作工作台</h1><p>管理内容，把每一次创作发布到更多平台</p><div class="account-summary"><span><strong>{{ accountStats.total }}</strong> 个账号</span><span><strong>{{ platformStats.total }}</strong> 个已接入平台</span><router-link to="/account-management">管理账号 <el-icon><ArrowRight /></el-icon></router-link></div></div>
      </section>
      <section class="panel create-panel">
        <div class="section-heading"><h2>新的创作</h2><router-link to="/drafts">查看草稿箱 <el-icon><ArrowRight /></el-icon></router-link></div>
        <div class="creation-actions">
          <button @click="navigateTo('/image-publish')"><span class="creation-icon"><el-icon><Picture /></el-icon></span><span><strong>发布图文</strong><small>选择图片，记录灵感</small></span><el-icon class="action-arrow"><ArrowRight /></el-icon></button>
          <button @click="navigateTo('/publish-center')"><span class="creation-icon"><el-icon><Upload /></el-icon></span><span><strong>发布视频</strong><small>上传视频，分享创作</small></span><el-icon class="action-arrow"><ArrowRight /></el-icon></button>
          <button @click="navigateTo('/material-management')"><span class="creation-icon"><el-icon><Document /></el-icon></span><span><strong>上传素材</strong><small>整理图片与视频文件</small></span><el-icon class="action-arrow"><ArrowRight /></el-icon></button>
        </div>
      </section>
      <section class="panel overview-panel">
        <div class="section-heading"><h2>工作台概览</h2><span class="muted">当前账号与素材数据</span></div>
        <div class="overview-grid">
          <div><span>账号总数</span><strong>{{ accountStats.total }}</strong><small>正常 {{ accountStats.normal }} · 异常 {{ accountStats.abnormal }}</small></div>
          <div><span>接入平台</span><strong>{{ platformStats.total }}</strong><small>已添加账号的平台</small></div>
          <div><span>视频素材</span><strong>{{ contentStats.videos }}</strong><small>素材库中的视频文件</small></div>
          <div><span>图片素材</span><strong>{{ contentStats.images }}</strong><small>素材总数 {{ contentStats.total }}</small></div>
        </div>
      </section>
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
    <aside class="dashboard-aside">
      <section class="panel account-panel"><div class="section-heading"><h2>账号状态</h2></div><p>发布前确认账号登录状态，避免上传中断。</p><div class="account-status"><span>当前异常账号</span><strong>{{ accountStats.abnormal }}</strong></div><el-button :loading="isChecking" :disabled="accountStats.total === 0" @click="handleBatchCheck">检查账号状态</el-button></section>
      <section class="panel platform-panel"><div class="section-heading"><h2>发布平台</h2><span class="muted">{{ platformList.length }} 个平台</span></div><div class="platform-list"><router-link v-for="platform in sortedPlatforms" :key="platform.id" to="/account-management"><img v-if="getPlatformLogo(platform.key)" :src="getPlatformLogo(platform.key)" :alt="platform.name" /><span>{{ platform.name }}</span><small :class="{ connected: platform.count > 0 }">{{ platform.count > 0 ? `${platform.count} 个账号` : '未添加' }}</small></router-link></div></section>
    </aside>
  </div>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { User, Picture, Upload, Document, ArrowRight } from '@/icons'
import { ElMessage } from 'element-plus'
import { accountApi } from '@/api/account'
import { materialsApi } from '@/api/materials'
import { useAccountStore } from '@/stores/account'
import { useAppStore } from '@/stores/app'
import {
  platformList, getPlatformByKey,
} from '@/config/platforms'

const router = useRouter()
const accountStore = useAccountStore()
const appStore = useAppStore()
const loading = ref(false)
const isChecking = ref(false)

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

// 平台统计数据 - 从真实数据计算
const platformStats = computed(() => {
  const accounts = accountStore.accounts
  const counts = {}
  platformList.forEach(p => {
    counts[p.cssClass] = accounts.filter(a => a.platform === p.name).length
  })
  // 统计有账号的平台数量
  const total = platformList.filter(p => counts[p.cssClass] > 0).length
  return { total, ...counts }
})

// 已接入平台列表 — 参考 DraftBox.channels 风格:
// 有账号的平台排前面 + count 降序,展示全部 15 个平台
const sortedPlatforms = computed(() => {
  return platformList
    .map(p => ({
      id: p.id,
      key: p.key,
      name: p.name,
      count: accountStore.accounts.filter(a => a.platform === p.name).length,
    }))
    .sort((a, b) => b.count - a.count || a.id - b.id)
})

onMounted(() => fetchDashboardData())

// 复用 platforms.js 的 getPlatformLogo (按 key 查 logo)
function getPlatformLogo(platformKey) {
  return getPlatformByKey(platformKey)?.logo || null
}

// 素材统计数据 - 从 file_type 字段直接统计
const contentStats = computed(() => {
  const materials = appStore.materials
  const videos = materials.filter(m => m.file_type === 'video').length
  const images = materials.filter(m => m.file_type === 'image').length
  return {
    total: materials.length,
    videos,
    images,
    others: materials.length - videos - images
  }
})

// 最近上传的素材（最多显示5条）
const recentMaterials = computed(() => {
  return [...appStore.materials]
    .sort((a, b) => new Date(b.upload_time) - new Date(a.upload_time))
    .slice(0, 5)
})

// 获取文件类型
const FILE_TYPE_MAP = { video: '视频', image: '图片' }
const getFileType = (fileType) => FILE_TYPE_MAP[fileType] || '其他'

// 导航到指定路由
const navigateTo = (path) => {
  router.push(path)
}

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
.panel, .welcome-panel { background: white; border-radius: 20px; padding: 26px; }
.welcome-panel { display: flex; align-items: center; gap: 22px; min-height: 156px; }
.workspace-avatar { width: 72px; height: 72px; background: #eff5ff; border-radius: 24px; color: #2563eb; display: grid; place-items: center; font-size: 34px; flex-shrink: 0; }
h1 { font-size: 22px; font-weight: 600; margin: 0 0 8px; } h2 { font-size: 17px; font-weight: 600; margin: 0; }
p { color: var(--text-secondary); line-height: 1.7; margin: 0; }
.account-summary { display: flex; flex-wrap: wrap; gap: 22px; margin-top: 16px; color: var(--text-secondary); font-size: 13px; }
.account-summary strong { color: var(--text-primary); font-weight: 600; }
a { color: #2563eb; } .section-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 24px; } .section-heading a, .account-summary a { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; }
.muted { color: var(--text-muted); font-size: 12px; }
.creation-actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.creation-actions button { border: 1px solid #eef1f5; background: #f8faff; border-radius: 12px; padding: 20px 14px; text-align: left; display: flex; align-items: center; gap: 12px; cursor: pointer; color: var(--text-primary); }
.creation-actions button:hover { border-color: #c4d5fa; background: #eff5ff; }
.creation-icon { display: grid; place-items: center; width: 42px; height: 46px; color: #2563eb; font-size: 26px; flex-shrink: 0; }
.creation-actions strong { display: block; font-size: 15px; font-weight: 600; }
.creation-actions small { display: block; margin-top: 8px; font-size: 12px; color: var(--text-secondary); line-height: 1.5; }.action-arrow { margin-left: auto; color: #9298a1; }
.overview-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 6px 0 12px; }.overview-grid > div { display: flex; flex-direction: column; gap: 12px; padding: 0 22px; border-right: 1px solid #edf0f3; }.overview-grid > div:first-child { padding-left: 0; }.overview-grid > div:last-child { border: 0; padding-right: 0; }.overview-grid span { color: var(--text-secondary); font-size: 13px; }.overview-grid strong { font-size: 30px; font-weight: 600; font-variant-numeric: tabular-nums; }.overview-grid small { font-size: 12px; color: var(--text-muted); }
.account-panel p { font-size: 13px; }.account-status { display: flex; align-items: center; justify-content: space-between; margin: 22px 0; font-size: 13px; }.account-status strong { font-size: 22px; font-weight: 600; }.account-panel .el-button { width: 100%; }.platform-list { display: flex; flex-direction: column; gap: 6px; max-height: 500px; overflow: auto; }.platform-list a { display: flex; align-items: center; gap: 12px; padding: 10px 0; color: var(--text-primary); font-size: 13px; }.platform-list img { width: 28px; height: 28px; border-radius: 8px; object-fit: contain; }.platform-list small { margin-left: auto; color: var(--text-muted); font-size: 12px; }.platform-list .connected { color: #2563eb; }.size-cell,.time-cell { font-size: 12px; color: var(--text-secondary); }.type-tag { padding: 4px 8px; background: #f2f4f7; border-radius: 5px; font-size: 12px; }
@media(max-width: 1200px) { .dashboard { grid-template-columns: minmax(0, 1fr); }.dashboard-aside { display: grid; grid-template-columns: 1fr 1fr; }.platform-list { max-height: 260px; } }
@media(max-width: 760px) { .creation-actions, .dashboard-aside { grid-template-columns: 1fr; }.overview-grid { grid-template-columns: 1fr 1fr; gap: 24px 0; }.overview-grid > div:nth-child(3) { padding-left: 0; }.overview-grid > div:nth-child(2) { border: 0; }.panel,.welcome-panel { padding: 20px; }.welcome-panel { align-items: flex-start; }.workspace-avatar { display: none; }.muted { display: none; } }
</style>
